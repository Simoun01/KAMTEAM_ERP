// KAM ERP on Vercel + Supabase - shared helpers (files starting with _ are not endpoints).
// Environment variables (Vercel -> Settings -> Environment Variables, never in the code):
//   DATABASE_URL   Supabase -> Connect -> Transaction pooler
//   SESSION_SECRET long random text, at least 32 characters
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import pg from 'pg';

// PostgreSQL dates stay plain text ("2026-12-14 08:00:00"), exactly as the PHP API sends them.
for (const oid of [1082, 1083, 1114]) pg.types.setTypeParser(oid, (v) => v);

export const NOW = "(now() AT TIME ZONE 'Asia/Manila')";
export const COOKIE = '__Host-kam_session';
const MAX_HOURS = 8;

/** An error whose message is safe to show to the user. */
export class Fail extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function checkSetup() {
  if (!process.env.DATABASE_URL) throw new Fail('SETUP: ADD DATABASE_URL IN VERCEL, THEN REDEPLOY', 503);
  if ((process.env.SESSION_SECRET ?? '').length < 32) {
    throw new Fail('SETUP: ADD SESSION_SECRET (AT LEAST 32 CHARACTERS) IN VERCEL, THEN REDEPLOY', 503);
  }
}

let pool;
function db() {
  if (!pool) {
    let u;
    try {
      u = new URL(process.env.DATABASE_URL.trim());
      if (!/^postgres(ql)?:$/.test(u.protocol) || !u.hostname || u.password === '') throw new Error();
      if (/\[.*\]/.test(decodeURIComponent(u.password))) throw new Error();
    } catch {
      throw new Fail('SETUP: DATABASE_URL IS NOT COMPLETE // CHECK THE PASSWORD INSIDE IT', 503);
    }
    const local = ['localhost', '127.0.0.1'].includes(u.hostname);
    pool = new pg.Pool({
      host: u.hostname,
      port: Number(u.port || 5432),
      database: decodeURIComponent(u.pathname.slice(1)) || 'postgres',
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      // Always encrypted. With DATABASE_CA (Supabase -> Database -> SSL certificate) the server is also verified.
      ssl: local ? false : process.env.DATABASE_CA ? { ca: process.env.DATABASE_CA } : { rejectUnauthorized: false },
      max: 2,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 10000,
    });
    pool.on('error', (e) => console.error('db pool', e.code ?? e.message));
  }
  return pool;
}

export const rows = async (sql, params = []) => (await db().query(sql, params)).rows;
export const one = async (sql, params = []) => (await rows(sql, params))[0] ?? null;

export const clientIp = (req) => String(req.headers['x-real-ip'] ?? req.headers['x-forwarded-for'] ?? '').split(',')[0].trim().slice(0, 45) || null;

export async function audit(req, action, uid, after = null) {
  await rows('INSERT INTO "audit_tb1" ("Uid1", "System1", "Action1", "Ref1", "After1", "Ip1") VALUES ($1, $2, $3, $4, $5, $6)',
    [uid, 'auth', action, uid ? `users_tb1:${uid}` : null, after ? JSON.stringify(after) : null, clientIp(req)]);
}

// ---------------------------------------------------------------- signed session cookie
const sign = (body) => createHmac('sha256', process.env.SESSION_SECRET).update(body).digest('base64url');

/** stage: 'ok' = signed in, 'change' = must set a new password first (10 minutes). */
export function setSession(res, uid, usess, stage) {
  const seconds = stage === 'ok' ? MAX_HOURS * 3600 : 600;
  const body = Buffer.from(JSON.stringify({ uid, usess, stage, exp: Date.now() + seconds * 1000, n: randomBytes(8).toString('hex') })).toString('base64url');
  res.setHeader('Set-Cookie', `${COOKIE}=${body}.${sign(body)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${seconds}`);
}

export const clearSession = (res) => res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`);

function readCookie(req) {
  const raw = String(req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
  const [body, mac] = (raw ?? '').split('.');
  if (!body || !mac) return null;
  const a = Buffer.from(mac);
  const b = Buffer.from(sign(body));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, 'base64url').toString());
    return s.exp > Date.now() ? s : null;
  } catch {
    return null;
  }
}

/** The signed-in user, checked against the database on every request, or null. */
export async function currentUser(req, stage = 'ok') {
  const s = readCookie(req);
  if (!s || s.stage !== stage) return null;
  const u = await one('SELECT "Uid1", "Uname1", "Unamefull1", "Utype1", "Ustats1", "Usess1", "Umust1", "Upass1", "Upermission1" FROM "users_tb1" WHERE "Uid1" = $1', [s.uid]);
  if (!u || u.Ustats1 !== 'Active' || u.Usess1 !== s.usess) return null;
  return u;
}

/** Same rule as the PHP dashboard: staff who hold ceo.dashboard.view. */
export function canView(u) {
  if (['CLIENT', 'PARTNER'].includes(u.Utype1)) return false;
  try {
    const p = JSON.parse(u.Upermission1 || '[]');
    return Array.isArray(p) && p.includes('ceo.dashboard.view');
  } catch {
    return false;
  }
}
