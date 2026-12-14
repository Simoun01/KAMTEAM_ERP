// CEO dashboard API on Vercel: the same read-only answers as public/api/*.php, from Supabase.
// vercel.json sends /api/periods.php, /api/overview.php ... here as ?fn=periods, ?fn=overview ...
import { Fail, canView, checkSetup, currentUser, one, rows } from './_lib.js';

const PILLARS = { cgo: 'CGOdate1', coo: 'COOdate1', cfo: 'CFOdate1', chro: 'CHROdate1', cto: 'CTOdate1' };
const TEXT = new Set(['Period1', 'TopSegment1', 'ComplianceStats1', 'Why1', 'Action1', 'Role1', 'Author1', 'Pillar1',
  'MetricKey1', 'CMTdate1', ...Object.values(PILLARS)]);

/** NUMERIC arrives as text: the dashboard expects numbers. */
const numbers = (row) => row && Object.fromEntries(Object.entries(row).filter(([k]) => k !== 'rn')
  .map(([k, v]) => [k, v === null || TEXT.has(k) ? v : Number(v)]));

const period = (q) => {
  if (!/^\d{4}-(0[1-9]|1[0-2]|Q[1-4])$/.test(String(q.period ?? ''))) throw new Fail('Invalid period format');
  return String(q.period);
};
const pillar = (q) => {
  const p = String(q.pillar ?? '').trim().toLowerCase();
  if (!Object.hasOwn(PILLARS, p)) throw new Fail('Invalid pillar');
  return p;
};

const FN = {
  periods: async () => (await rows('SELECT "Period1" FROM "vw_ceo_dashboard1" ORDER BY "Period1" DESC')).map((r) => r.Period1),
  overview: async (q) => numbers(await one('SELECT * FROM "vw_ceo_dashboard1" WHERE "Period1" = $1 LIMIT 1', [period(q)])),
  history: async (q) => {
    const p = pillar(q);
    return (await rows(`SELECT * FROM (SELECT t.*, ROW_NUMBER() OVER (PARTITION BY t."Period1" ORDER BY t."${PILLARS[p]}" DESC) AS rn FROM "${p}_tb1" t) x
                         WHERE x.rn = 1 ORDER BY x."Period1"`)).map(numbers);
  },
  pillar: async (q) => {
    const p = pillar(q);
    return numbers(await one(`SELECT * FROM "${p}_tb1" WHERE "Period1" = $1 ORDER BY "${PILLARS[p]}" DESC LIMIT 1`, [period(q)]));
  },
  commentary: async (q) => numbers(await one(
    `SELECT c."CMTid1", c."Period1", c."Pillar1", u."Utype1" AS "Role1", u."Unamefull1" AS "Author1", c."Why1", c."Action1", c."CMTdate1"
       FROM "commentary_tb1" c JOIN "users_tb1" u ON u."Uid1" = c."Uid1"
      WHERE lower(c."Pillar1") = $1 AND c."Period1" = $2 ORDER BY c."CMTdate1" DESC LIMIT 1`, [pillar(q), period(q)])),
  targets: async (q) => Object.fromEntries((await rows('SELECT "Metric1", "Target1" FROM "targets_tb1" WHERE "Period1" = $1', [period(q)]))
    .map((r) => [r.Metric1, Number(r.Target1)])),
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method !== 'GET') throw new Fail('METHOD NOT ALLOWED', 405);
    checkSetup();
    const fn = String(req.query.fn ?? '');
    if (!Object.hasOwn(FN, fn)) throw new Fail('NOT FOUND', 404);
    const u = await currentUser(req);
    if (!u) throw new Fail('LOGIN REQUIRED', 401);
    if (!canView(u)) throw new Fail('NOT ALLOWED // MISSING PERMISSION ceo.dashboard.view', 403);
    res.status(200).json({ ok: true, data: await FN[fn](req.query) });
  } catch (e) {
    if (!(e instanceof Fail)) console.error('api/ceo', e);
    res.status(e instanceof Fail ? e.status : 500).json({ ok: false, error: e instanceof Fail ? e.message : 'SERVER ERROR // TRY AGAIN' });
  }
}
