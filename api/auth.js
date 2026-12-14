// Sign-in for the dashboard on Vercel. Same accounts, password rules and lockout as erp/auth/api/*.php.
//   GET  -> who is signed in
//   POST {action: 'login', username, password} | {action: 'change', new} | {action: 'logout'}
// MFA IS OFF HERE FOR TESTING (the PHP ERP asks for it online). Add it before real use.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { argon2Verify, argon2id } from 'hash-wasm';
import { Fail, NOW, audit, canView, checkSetup, clearSession, clientIp, currentUser, one, rows, setSession } from './_lib.js';

const WRONG = 'USERNAME OR PASSWORD IS INCORRECT';
const hash = (password) => argon2id({ password, salt: randomBytes(16), iterations: 4, memorySize: 65536, parallelism: 1, hashLength: 32, outputType: 'encoded' });
const verify = async (password, stored) => stored.startsWith('$argon2id$') && argon2Verify({ password, hash: stored });
let dummy; // equal timing for unknown usernames

/** Port of erp/shared/password_policy.php */
function passwordProblem(p, username) {
  const len = [...p].length;
  if (len < 14) return 'USE AT LEAST 14 CHARACTERS (A PASSPHRASE OF 3-4 WORDS WORKS WELL)';
  if (len > 128) return 'USE AT MOST 128 CHARACTERS';
  if (p.toLowerCase().includes(username.toLowerCase())) return 'THE PASSWORD MUST NOT CONTAIN YOUR USERNAME';
  const list = readFileSync(path.join(process.cwd(), 'erp/shared/data/common-passwords.txt'), 'utf8');
  if (list.split(/\r?\n/).some((l) => l.trim() && l.trim().toLowerCase() === p.toLowerCase())) return 'THIS PASSWORD IS ON THE COMMON / BREACHED LIST';
  if (/^(.)\1+$/.test(p) || /^(0123456789|1234567890|abcdefghij|qwertyuiop)/i.test(p)) return 'THIS PASSWORD IS TOO PREDICTABLE';
  return null;
}

async function finish(req, res, uid) {
  const u = await one(`UPDATE "users_tb1" SET "Ulast1" = ${NOW}, "Ufails1" = 0, "Ulock1" = NULL WHERE "Uid1" = $1 RETURNING "Usess1"`, [uid]);
  await audit(req, 'LOGIN', uid, { via: 'vercel' });
  setSession(res, uid, u.Usess1, 'ok');
  return { next: 'done' };
}

async function login(req, res, b) {
  const name = String(b.username ?? '').trim();
  const pass = String(b.password ?? '');
  if (!name || !pass || name.length > 50 || pass.length > 256) throw new Fail('ENTER YOUR USERNAME AND PASSWORD', 422);
  const tries = await one(`SELECT count(*)::int AS n FROM "audit_tb1" WHERE "Ip1" = $1 AND "Action1" = 'LOGIN_FAIL' AND "AUDdate1" > ${NOW} - interval '15 minutes'`, [clientIp(req)]);
  if (tries.n >= 20) throw new Fail('TOO MANY ATTEMPTS FROM THIS NETWORK // WAIT 15 MINUTES', 429);

  const u = await one(`SELECT *, coalesce("Ulock1" > ${NOW}, false) AS locked FROM "users_tb1" WHERE lower("Uname1") = lower($1)`, [name]);
  if (!u) {
    dummy ??= await hash(randomBytes(12).toString('hex'));
    await verify(pass, dummy);
    await audit(req, 'LOGIN_FAIL', null, { username: name });
    throw new Fail(WRONG, 401);
  }
  if (u.locked) {
    await audit(req, 'LOGIN_FAIL', u.Uid1, { reason: 'locked' });
    throw new Fail('ACCOUNT LOCKED // WAIT 15 MINUTES', 423);
  }
  if (!(await verify(pass, u.Upass1))) {
    const r = await one(`UPDATE "users_tb1" SET "Ulock1" = CASE WHEN "Ufails1" + 1 >= 5 THEN ${NOW} + interval '15 minutes' ELSE "Ulock1" END,
                                "Ufails1" = CASE WHEN "Ufails1" + 1 >= 5 THEN 0 ELSE "Ufails1" + 1 END
                          WHERE "Uid1" = $1 RETURNING "Ufails1"`, [u.Uid1]);
    if (r.Ufails1 === 0) await audit(req, 'LOCK', u.Uid1, { minutes: 15 });
    await audit(req, 'LOGIN_FAIL', u.Uid1, { fails: r.Ufails1 || 5 });
    throw new Fail(WRONG, 401);
  }
  if (u.Ustats1 !== 'Active') {
    await audit(req, 'LOGIN_FAIL', u.Uid1, { reason: `status ${u.Ustats1}` });
    throw new Fail('THIS ACCOUNT IS NOT ACTIVE // CONTACT IT', 403);
  }
  if (!canView(u)) {
    await audit(req, 'LOGIN_FAIL', u.Uid1, { reason: 'no ceo.dashboard.view' });
    throw new Fail('THIS ACCOUNT CANNOT OPEN THE CEO DASHBOARD', 403);
  }
  if (u.Umust1 === 1) {
    setSession(res, u.Uid1, u.Usess1, 'change');
    return { next: 'change' };
  }
  return finish(req, res, u.Uid1);
}

async function change(req, res, b) {
  const u = await currentUser(req, 'change');
  if (!u) throw new Fail('SIGN IN AGAIN', 401);
  const next = String(b.new ?? '');
  const why = passwordProblem(next, u.Uname1);
  if (why) throw new Fail(why, 422);
  if (await verify(next, u.Upass1)) throw new Fail('CHOOSE A DIFFERENT PASSWORD FROM THE CURRENT ONE', 422);
  const done = await rows('UPDATE "users_tb1" SET "Upass1" = $1, "Umust1" = 0, "Usess1" = "Usess1" + 1 WHERE "Uid1" = $2 AND "Usess1" = $3 RETURNING "Uid1"', [await hash(next), u.Uid1, u.Usess1]);
  if (!done.length) throw new Fail('SIGN IN AGAIN', 401);
  await audit(req, 'PASSWORD_CHANGE', u.Uid1, { during_login: true });
  return finish(req, res, u.Uid1);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    checkSetup();
    if (req.method === 'GET') {
      const u = await currentUser(req);
      return res.status(200).json({ ok: true, data: u ? { name: u.Unamefull1 } : null });
    }
    if (req.method !== 'POST') throw new Fail('METHOD NOT ALLOWED', 405);
    // only this site's own pages may post here
    let host = null;
    try { host = new URL(req.headers.origin).host; } catch { /* no origin */ }
    if (host !== req.headers.host || !String(req.headers['content-type'] ?? '').startsWith('application/json')) throw new Fail('NOT ALLOWED', 403);
    const b = req.body && typeof req.body === 'object' ? req.body : {};
    let data;
    if (b.action === 'login') data = await login(req, res, b);
    else if (b.action === 'change') data = await change(req, res, b);
    else if (b.action === 'logout') {
      const u = await currentUser(req);
      if (u) await audit(req, 'LOGOUT', u.Uid1);
      clearSession(res);
      data = { next: 'login' };
    } else throw new Fail('NOT FOUND', 404);
    return res.status(200).json({ ok: true, data });
  } catch (e) {
    if (!(e instanceof Fail)) console.error('api/auth', e);
    return res.status(e instanceof Fail ? e.status : 500).json({ ok: false, error: e instanceof Fail ? e.message : 'CANNOT REACH THE DATABASE // CHECK DATABASE_URL IN VERCEL' });
  }
}
