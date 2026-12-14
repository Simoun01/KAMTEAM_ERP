// CTO System Control - A9 offline preview handlers: every GET the CTO screens use, answered from data/mock.json
// with the same shapes as the PHP API (approximations of the server rules; nothing is ever saved).
import { mockList, userName } from '../../shared/ui/core.js';

const T = (db, t) => db[t] || [];
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (d, n) => { const x = new Date(String(d).slice(0, 10) + 'T00:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
const addHours = (dt, n) => new Date(new Date(String(dt).replace(' ', 'T')).getTime() + n * 3600000).toISOString().slice(0, 19).replace('T', ' ');
const SEV = { Critical: 'S1', High: 'S2', Medium: 'S3', Low: 'S4' };
const FREQ = { 'Backup Check': 7, 'Restore Test': 91, 'Vault Key Recovery': 182, 'DR Exercise': 365, Tabletop: 365, 'Continuity Drill': 365 };
const DEVICE = ['Laptop', 'Phone', 'Security Key'];
const CHECKS = ['encryption', 'screenLock5min', 'autoUpdates', 'antivirus'];
const emp = (db, uid) => T(db, 'chro_employees_tb1').find((e) => e.AccountUid1 === uid);
const client = (db, id) => T(db, 'cgo_clients_tb1').find((c) => c.CLIid1 === id);
const noSecret = ({ Secret1, ...r }) => ({ ...r, HasSecret: Secret1 ? 1 : 0 });

function target(db, ref) {
  const [t, id] = String(ref).split(':'); const n = Number(id);
  const row = t === 'cto_systems_tb1' ? T(db, t).find((x) => x.SYSid1 === n) : t === 'cto_ghl_tb1' ? T(db, t).find((x) => x.GHLid1 === n) : t === 'cto_assets_tb1' ? T(db, t).find((x) => x.ASTid1 === n) : null;
  return { name: row?.Name1 || ref, cli: row?.CLIid1 ?? null };
}
function publicUser(db, u) {
  const e = emp(db, u.Uid1); const perms = JSON.parse(u.Upermission1 || '[]');
  const sod = (db._catalog?.sod || []).filter(([a, b, , solo]) => perms.includes(a) && perms.includes(b) && !(solo && perms.includes('cgo.oneperson'))).map(([a, b, label]) => ({ a, b, label }));
  return { Uid1: u.Uid1, Uname1: u.Uname1, Unamefull1: u.Unamefull1, Utype1: u.Utype1, Ustats1: u.Ustats1, Uemail1: u.Uemail1, Ulocation1: u.Ulocation1, mfa: u.mfaEnrolled ? 1 : 0, Ufails1: u.Ufails1,
    Ulock1: u.Ulock1, locked: u.Ulock1 && u.Ulock1 > new Date().toISOString().replace('T', ' ') ? 1 : 0, Umust1: u.Umust1, Usess1: u.Usess1, Ulast1: u.Ulast1, Udate1: u.Udate1,
    EMPid1: e?.EMPid1 ?? null, Title1: e?.Title1 ?? null, Division1: e?.Division1 ?? null, EmpStatus1: e?.Status1 ?? null, perms, sod };
}
function sysFlags(db, s) {
  const f = []; const soon = addDays(today(), 14);
  if (s.Review1 && s.Review1 <= soon && ['Software', 'AI', 'Platform'].includes(s.Category1)) f.push(['A', 'REVIEW DUE ' + s.Review1]);
  if (Number(s.Tier1) === 1 && (!s.BackupUid1 || s.BackupUid1 === s.OwnerUid1)) f.push(['R', 'KEY-PERSON RISK: NO BACKUP PERSON']);
  if (s.Login1 && /^(svc:|api-key:)/i.test(s.Login1)) { const a = keyAge(s.Rotated1); if (a !== 'G') f.push([a, 'KEY AGE ' + (s.Rotated1 ? 'ROTATED ' + s.Rotated1 : 'NEVER ROTATED')]); }
  if (['Down', 'Degraded'].includes(s.Status1)) f.push([s.Status1 === 'Down' ? 'R' : 'A', s.Status1.toUpperCase()]);
  return f;
}
function keyAge(r) { if (!r) return 'R'; const m = (Date.now() - new Date(r).getTime()) / (30.44 * 864e5); return m >= 12 ? 'R' : m >= 11 ? 'A' : 'G'; }
function sysRow(db, s) { return { ...noSecret(s), OwnerName: userName(db, s.OwnerUid1), BackupName: userName(db, s.BackupUid1), Company1: client(db, s.CLIid1)?.Company1 || null, flags: sysFlags(db, s) }; }
function astFlags(a) {
  const f = [];
  if (a.Renewal1 && !['Retired', 'Wiped', 'Lost'].includes(a.Status1)) { const d = Math.floor((new Date(a.Renewal1) - new Date(today())) / 864e5); if (d < 0) f.push(['R', 'RENEWAL PASSED ' + a.Renewal1]); else if (d <= 7) f.push(['R', `RENEWS IN ${d}D`]); else if (d <= 30) f.push(['A', `RENEWS IN ${d}D`]); }
  if (DEVICE.includes(a.Type1) && !a.CLIid1 && !['Retired', 'Wiped', 'Lost'].includes(a.Status1)) { const ck = JSON.parse(a.Checklist1 || '{}'); const bad = CHECKS.filter((k) => !ck[k]); if (bad.length) f.push(['R', 'NON-COMPLIANT: ' + bad.join(', ').toUpperCase()]); }
  if (a.Status1 === 'Lost') f.push(['R', 'LOST']);
  if (a.Access1 === 'Shared Login' && a.Mfa1 === 'Off') f.push(['A', 'SHARED LOGIN WITHOUT MFA']);
  return f;
}
function astRow(db, a) {
  const acc = T(db, 'cto_access_tb1').find((x) => x.Ref1 === 'cto_assets_tb1:' + a.ASTid1 && x.Level1 === 'Assigned' && x.Status1 === 'Active');
  const c = client(db, a.CLIid1);
  return { ...noSecret(a), Company1: c?.Company1 || null, AiLimit1: c?.AiLimit1 || null, ClientStatus: c?.Status1 || null, Holder: acc ? userName(db, acc.HolderUid1) : null, HolderUid1: acc?.HolderUid1 ?? null, flags: astFlags(a) };
}
function timers(r) {
  const o = r.Opened1; const s = r.Severity1 || 'Medium';
  const [start, upd, contain] = { Critical: [1, 2, 4], High: [4, 9, 9], Medium: [9, 18, 45], Low: [18, null, 90] }[s];
  const open = !['Resolved', 'Closed'].includes(r.Status1);
  const t = { startBy: addHours(o, start), containBy: addHours(o, contain), containMet: r.Contained1 ? r.Contained1 <= addHours(o, contain) : null, nextUpdateBy: open && upd ? addHours(o, upd) : null,
    npcBy: r.PersonalData1 === 'Yes' ? addHours(o, 72) : null, reviewBy: ['Critical', 'High'].includes(s) && r.Resolved1 ? addHours(r.Resolved1, 45) : null, sev: SEV[s] };
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  t.late = (open && !r.Contained1 && now > t.containBy) || (t.npcBy && !r.NpcNotified1 && now > t.npcBy && open) || (t.reviewBy && !r.Reviewed1 && now > t.reviewBy);
  return t;
}
function secRow(db, s) {
  const r = { ...s, OwnerName: userName(db, s.OwnerUid1), Reporter: userName(db, s.Uid1), Company1: client(db, s.CLIid1)?.Company1 || null, Approver: userName(db, s.ApproveUid1) };
  if (s.Kind1 === 'Incident') {
    r.timers = timers(s); r.notify = { Critical: ['CTO', 'CEO', 'COO', 'DPO'], High: ['CTO', 'COO'], Medium: ['CTO'], Low: ['WEEKLY REPORT'] }[s.Severity1] || ['CTO'];
    r.phase = s.Status1 === 'Closed' ? 7 : s.Reviewed1 ? 6 : s.Resolved1 ? 5 : s.Contained1 ? 3 : s.Status1 === 'Investigating' ? 1 : 0;
  }
  if (s.Kind1 === 'Exception') r.late = s.Status1 === 'Approved' && s.Due1 && s.Due1 < today() ? 1 : 0;
  return r;
}
function maintCalendar(db) {
  return Object.entries(FREQ).map(([type, days]) => {
    const rows = T(db, 'cto_security_tb1').filter((s) => s.Kind1 === 'Maintenance' && s.Type1 === type).map((s) => ({ ...s, At1: s.Resolved1 || s.Opened1 })).sort((a, b) => String(b.At1).localeCompare(String(a.At1)));
    const ok = rows.find((s) => s.Status1 === 'Done'); const due = ok ? addDays(ok.At1, days) : today();
    return { Type1: type, everyDays: days, last: rows[0]?.At1 || null, lastStatus: rows[0]?.Status1 || null, lastOk: ok?.At1 || null, due, overdue: due < today(), dueToday: due === today() };
  });
}
const taskRow = (db, t) => ({ ...t, FromName: userName(db, t.Uid1), AssignName: userName(db, t.AssignUid1), RaisedBy: userName(db, t.Uid1), DoneBy: userName(db, t.DoneUid1), late: t.Status1 === 'Open' && t.Due1 && t.Due1 < new Date().toISOString().replace('T', ' ') ? 1 : 0 });
const accRow = (db, a) => { const u = T(db, 'users_tb1').find((x) => x.Uid1 === a.HolderUid1); const e = emp(db, a.HolderUid1); const tg = target(db, a.Ref1);
  return { ...a, Holder: u?.Unamefull1 || null, HolderStatus: u?.Ustats1 || null, EmpStatus1: e?.Status1 || null, Division1: e?.Division1 || null, Target: tg.name, CLIid1: tg.cli, leaver: a.Status1 === 'Active' && (['Disabled', 'Suspended'].includes(u?.Ustats1) || e?.Status1 === 'Exited') ? 1 : 0 }; };

export const OFFLINE = {
  // ---------------- 00 overview
  'overview.daily': (db) => {
    const since = addHours(new Date().toISOString().slice(0, 19).replace('T', ' '), -24);
    const fails = T(db, 'audit_tb1').filter((a) => ['LOGIN_FAIL', 'MFA_FAIL'].includes(a.Action1) && a.AUDdate1 >= since);
    const byIp = {}; fails.forEach((a) => { byIp[a.Ip1] = (byIp[a.Ip1] || 0) + 1; });
    const inc = T(db, 'cto_security_tb1').filter((s) => s.Kind1 === 'Incident' && s.Status1 !== 'Closed').map((s) => secRow(db, s));
    return {
      loginFails: fails.length, loginFailTop: Object.entries(byIp).map(([Ip1, n]) => ({ Ip1, n })).sort((a, b) => b.n - a.n).slice(0, 5),
      locked: T(db, 'users_tb1').filter((u) => u.Ulock1 && u.Ulock1 > new Date().toISOString().replace('T', ' ')),
      noMfa: T(db, 'users_tb1').filter((u) => !u.mfaEnrolled && u.Utype1 !== 'CLIENT' && ['Active', 'Pending'].includes(u.Ustats1)),
      openTasks: T(db, 'tasks_tb1').filter((t) => t.ToSys1 === 'cto' && t.Status1 === 'Open' && ['SECURITY', 'ACCESS_GRANT', 'ACCESS_REVOKE', 'CLIENT_NOTICE'].includes(t.Type1)).map((t) => taskRow(db, t)),
      incidents: inc, down: T(db, 'cto_systems_tb1').filter((s) => ['Down', 'Degraded'].includes(s.Status1)),
      failedBackups: T(db, 'cto_security_tb1').filter((s) => s.Kind1 === 'Maintenance' && s.Status1 === 'Failed' && s.Opened1 >= addDays(today(), -7)),
      maintDue: maintCalendar(db).filter((m) => m.overdue || m.dueToday),
    };
  },
  'overview.weekly': (db, p) => {
    const d = p.date || today(); const dow = (new Date(d).getDay() + 6) % 7; const from = addDays(d, -dow); const to = addDays(from, 6); const f = from + ' 00:00:00'; const t = to + ' 23:59:59';
    const sec = T(db, 'cto_security_tb1'); const inW = (x) => x && x >= f && x <= t;
    const inc = sec.filter((s) => s.Kind1 === 'Incident');
    return {
      from, to,
      incidentsBySeverity: ['Critical', 'High', 'Medium', 'Low'].map((s) => ({ Severity1: s, opened: inc.filter((i) => i.Severity1 === s && inW(i.Opened1)).length, closed: inc.filter((i) => i.Severity1 === s && inW(i.Resolved1)).length, stillOpen: inc.filter((i) => i.Severity1 === s && !['Resolved', 'Closed'].includes(i.Status1)).length })),
      incidents: inc.filter((i) => inW(i.Opened1) || inW(i.Resolved1) || !['Resolved', 'Closed'].includes(i.Status1)),
      vulns: Object.values(sec.filter((s) => s.Kind1 === 'Vulnerability' && (!['Resolved', 'Closed'].includes(s.Status1) || inW(s.Resolved1))).reduce((m, s) => { const k = s.Severity1 + s.Status1; (m[k] ||= { Severity1: s.Severity1, Status1: s.Status1, n: 0 }).n++; return m; }, {})),
      backups: sec.filter((s) => s.Kind1 === 'Maintenance' && s.Type1 === 'Backup Check' && inW(s.Opened1)), tests: maintCalendar(db),
      accessChanges: Object.values(T(db, 'audit_tb1').filter((a) => String(a.Ref1).startsWith('cto_access_tb1:') && inW(a.AUDdate1)).reduce((m, a) => { (m[a.Action1] ||= { Action1: a.Action1, n: 0 }).n++; return m; }, {})),
      accessTasks: Object.values(T(db, 'tasks_tb1').filter((x) => ['ACCESS_GRANT', 'ACCESS_REVOKE'].includes(x.Type1) && (inW(x.TSKdate1) || inW(x.Done1))).reduce((m, x) => { const k = x.Type1 + x.Status1; (m[k] ||= { Type1: x.Type1, Status1: x.Status1, n: 0, late: 0 }).n++; if (x.Done1 && x.Done1 > x.Due1) m[k].late++; return m; }, {})),
      exceptions: sec.filter((s) => s.Kind1 === 'Exception' && ['Requested', 'Approved'].includes(s.Status1)).map((s) => ({ ...s, expired: s.Status1 === 'Approved' && s.Due1 < today() ? 1 : 0 })),
      systemsDown: T(db, 'cto_systems_tb1').filter((s) => ['Down', 'Degraded'].includes(s.Status1)),
    };
  },
  // ---------------- 01 users
  'users.list': (db, p) => {
    let rows = T(db, 'users_tb1').map((u) => publicUser(db, u));
    if (p.flag === 'nomfa') rows = rows.filter((u) => !u.mfa && u.Utype1 !== 'CLIENT' && u.Ustats1 === 'Active');
    if (p.flag === 'locked') rows = rows.filter((u) => u.locked);
    if (p.flag === 'sod') rows = rows.filter((u) => u.sod.length);
    return mockList(rows, p, { search: ['Unamefull1', 'Uname1', 'Title1'], filters: { role: 'Utype1', status: 'Ustats1' }, sortable: { name: 'Unamefull1', role: 'Utype1', status: 'Ustats1', last: 'Ulast1' } });
  },
  'users.get': (db, p) => {
    const u = T(db, 'users_tb1').find((x) => x.Uid1 === Number(p.id)); const out = publicUser(db, u); const e = emp(db, u.Uid1);
    out.itAck = T(db, 'files_tb1').some((f) => f.Kind1 === 'IT Acknowledgment' && (f.Ref1 === 'users_tb1:' + u.Uid1 || (e && f.Ref1 === 'chro_employees_tb1:' + e.EMPid1))) ? 1 : 0;
    out.sodException = 0;
    out.access = T(db, 'cto_access_tb1').filter((a) => a.HolderUid1 === u.Uid1).map((a) => ({ ...a, Target: target(db, a.Ref1).name }));
    out.reveals = T(db, 'audit_tb1').filter((a) => a.Uid1 === u.Uid1 && ['REVEAL', 'REVEAL_DENIED'].includes(a.Action1));
    out.logins = T(db, 'audit_tb1').filter((a) => a.Uid1 === u.Uid1 && a.System1 === 'auth').slice(-20).reverse();
    return out;
  },
  'users.catalog': (db) => db._catalog || { catalog: [], roles: [], presets: {}, sod: [], defaults: {} },
  'users.access_tasks': (db) => T(db, 'tasks_tb1').filter((t) => t.ToSys1 === 'cto' && ['ACCESS_GRANT', 'ACCESS_REVOKE'].includes(t.Type1)).map((t) => ({ ...taskRow(db, t), position: (() => { try { const d = JSON.parse(String(t.Note1 || '').split('\n')[0]); return d && d.kind === 'extra_position' ? d : null; } catch (e) { return null; } })(),
    sla: t.Type1 === 'ACCESS_REVOKE' ? (/urgent/i.test(t.Note1 + t.Title1) ? 'Sudden exit (1 hour)' : 'Planned exit (end of last day)') : /role change/i.test(t.Note1 + t.Title1) ? 'Role change (2 working days)' : /extra access/i.test(t.Note1 + t.Title1) ? 'Extra access (1 working day)' : 'New hire (ready on day one)' }))
    .sort((a, b) => (a.Status1 === 'Open' ? 0 : 1) - (b.Status1 === 'Open' ? 0 : 1) || String(a.Due1).localeCompare(String(b.Due1))),
  'users.revoke_plan': (db, p) => {
    const t = T(db, 'tasks_tb1').find((x) => x.TSKid1 === Number(p.id)); const [tbl, rid] = String(t.Ref1).split(':');
    const e = tbl === 'chro_employees_tb1' ? T(db, 'chro_employees_tb1').find((x) => x.EMPid1 === Number(rid)) : null;
    const u = T(db, 'users_tb1').find((x) => x.Uid1 === (e ? e.AccountUid1 : Number(rid)));
    const access = T(db, 'cto_access_tb1').filter((a) => a.HolderUid1 === u?.Uid1 && a.Status1 === 'Active');
    const devices = access.filter((a) => a.Level1 === 'Assigned').map((a) => T(db, 'cto_assets_tb1').find((x) => 'cto_assets_tb1:' + x.ASTid1 === a.Ref1)).filter(Boolean);
    return { task: t, user: u ? publicUser(db, u) : null, access, devices, secrets: [],
      checks: { disabled: ['Disabled', 'Suspended'].includes(u?.Ustats1), access: !access.some((a) => a.Level1 !== 'Assigned'), secrets: true, files: false, devices: !devices.length } };
  },
  // ---------------- 02 access
  'access.list': (db, p) => {
    let rows = T(db, 'cto_access_tb1').map((a) => accRow(db, a));
    if (p.kind) rows = rows.filter((a) => a.Ref1.startsWith(p.kind + ':'));
    if (p.holder) rows = rows.filter((a) => a.HolderUid1 === Number(p.holder));
    if (p.client) rows = rows.filter((a) => a.CLIid1 === Number(p.client));
    if (p.flag === 'expiring') rows = rows.filter((a) => a.Status1 === 'Active' && a.Expires1 && a.Expires1 <= addDays(today(), 14));
    if (p.flag === 'leavers') rows = rows.filter((a) => a.leaver);
    return mockList(rows, p, { search: ['Holder', 'HolderEmail1', 'Target'], filters: { status: 'Status1', level: 'Level1' }, sortable: { holder: 'Holder', target: 'Target', level: 'Level1', expires: 'Expires1', status: 'Status1', date: 'ACCdate1' } });
  },
  'access.standard': () => ({ standard: { SEARCH: ['Manager', 'Editor'], DIGMKT: ['Advertiser', 'Editor'], BIZSYS: ['Admin', 'User'], INTSYS: ['Admin', 'User'], SOFTWARE: ['Editor', 'User'], FIN: ['User', 'Read-only'], GROWTH: ['User', 'Read-only'], TECHSUP: ['Admin', 'Owner'], EXEC: ['Admin', 'Owner'], OPS: ['Manager', 'User'] },
    levels: ['Owner', 'Admin', 'Manager', 'Editor', 'Advertiser', 'User', 'Read-only', 'Assigned'] }),
  'access.privileged': (db) => {
    const out = [];
    for (const u of T(db, 'users_tb1').filter((x) => ['Active', 'Pending'].includes(x.Ustats1) && x.Utype1 !== 'CLIENT')) {
      const k = JSON.parse(u.Upermission1 || '[]').filter((x) => ['cto.users.manage', 'cto.vault.manage'].includes(x));
      if (k.length) out.push({ Uid1: u.Uid1, Unamefull1: u.Unamefull1, Utype1: u.Utype1, what: 'ERP ' + k.join(', '), allowed: u.Utype1 === 'CTO' });
    }
    for (const a of T(db, 'cto_access_tb1').filter((x) => x.Status1 === 'Active' && ['Owner', 'Admin'].includes(x.Level1) && x.Ref1.startsWith('cto_systems_tb1:'))) {
      const u = T(db, 'users_tb1').find((x) => x.Uid1 === a.HolderUid1);
      out.push({ Uid1: a.HolderUid1, Unamefull1: u?.Unamefull1 || a.HolderEmail1, Utype1: u?.Utype1 || 'OUTSIDE', what: `${a.Level1} on ${target(db, a.Ref1).name}`, allowed: u?.Utype1 === 'CTO' });
    }
    return out;
  },
  'access.reviews': (db, p) => {
    const q = p.quarter || '2026-Q4';
    return { quarter: q, canStart: true, rows: T(db, 'tasks_tb1').filter((t) => t.Type1 === 'ACCESS_REVIEW' && t.Ref1 === 'period:' + q).map((t) => taskRow(db, t)) };
  },
  'access.review_get': (db, p) => {
    const t = T(db, 'tasks_tb1').find((x) => x.TSKid1 === Number(p.id)); const head = emp(db, t.AssignUid1);
    const E = T(db, 'chro_employees_tb1'); const mgrOf = (id) => E.find((x) => x.EMPid1 === id)?.ManagerEMPid1;
    const team = E.filter((e) => e.AccountUid1 && e.Status1 !== 'Exited' && head && (e.ManagerEMPid1 === head.EMPid1 || mgrOf(e.ManagerEMPid1) === head.EMPid1))
      .map((e) => { const u = T(db, 'users_tb1').find((x) => x.Uid1 === e.AccountUid1); return { Uid1: u?.Uid1, AccountUid1: e.AccountUid1, Unamefull1: u?.Unamefull1, Title1: e.Title1, Utype1: u?.Utype1, perms: JSON.parse(u?.Upermission1 || '[]'),
        access: T(db, 'cto_access_tb1').filter((a) => a.HolderUid1 === e.AccountUid1 && a.Status1 === 'Active').map((a) => ({ ...a, Target: target(db, a.Ref1).name })) }; });
    return { task: t, team };
  },
  'access.client_access': (db, p) => {
    const c = client(db, Number(p.client));
    return { client: c, access: T(db, 'cto_access_tb1').map((a) => accRow(db, a)).filter((a) => a.Status1 === 'Active' && a.CLIid1 === c.CLIid1),
      assets: T(db, 'cto_assets_tb1').filter((a) => a.CLIid1 === c.CLIid1 && a.Status1 !== 'Retired').map(noSecret), contractEnded: c.Status1 === 'Former' };
  },
  // ---------------- 03 systems
  'systems.list': (db, p) => {
    let rows = T(db, 'cto_systems_tb1');
    if (p.list === 'approved') rows = rows.filter((s) => ['Software', 'AI', 'Platform', 'Internal System'].includes(s.Category1) && ['Approved', 'In Use', 'Degraded', 'Down'].includes(s.Status1));
    return mockList(rows.map((s) => sysRow(db, s)), p, { search: ['Name1', 'Purpose1'], filters: { category: 'Category1', status: 'Status1' }, sortable: { name: 'Name1', category: 'Category1', status: 'Status1', cost: 'Cost1' } });
  },
  'systems.get': (db, p) => {
    const s = T(db, 'cto_systems_tb1').find((x) => x.SYSid1 === Number(p.id)); const r = sysRow(db, s); const ref = 'cto_systems_tb1:' + s.SYSid1;
    r.access = T(db, 'cto_access_tb1').filter((a) => a.Ref1 === ref).map((a) => ({ ...a, Holder: userName(db, a.HolderUid1) || a.HolderEmail1 }));
    r.toolCost = T(db, 'tasks_tb1').filter((t) => t.Type1 === 'TOOL_COST' && t.Ref1 === ref).pop() || null;
    r.securityCheck = T(db, 'notes_tb1').filter((n) => n.Ref1 === ref && n.Type1 === 'Review' && String(n.Body1).startsWith('SECURITY CHECK')).pop() || null;
    return r;
  },
  'systems.critical': (db) => T(db, 'cto_systems_tb1').filter((s) => s.Tier1 && !['Retired', 'Rejected'].includes(s.Status1)).sort((a, b) => a.Tier1 - b.Tier1).map((s) => ({ ...sysRow(db, s), keyPerson: Number(s.Tier1) === 1 && (!s.BackupUid1 || s.BackupUid1 === s.OwnerUid1) })),
  'systems.keys': (db) => T(db, 'cto_systems_tb1').filter((s) => /^(svc:|api-key:)/i.test(s.Login1 || '') && !['Retired', 'Rejected'].includes(s.Status1)).map((s) => ({ ...sysRow(db, s), age: keyAge(s.Rotated1) })),
  'systems.pdp': (db) => T(db, 'cto_systems_tb1').filter((s) => Number(s.PersonalData1) && !['Retired', 'Rejected'].includes(s.Status1)).map((s) => ({ ...sysRow(db, s), Holders: T(db, 'cto_access_tb1').filter((a) => a.Ref1 === 'cto_systems_tb1:' + s.SYSid1 && a.Status1 === 'Active').length })),
  // ---------------- 04 GHL
  'ghl.list': (db, p) => mockList(T(db, 'cto_ghl_tb1').map((g) => { const ck = JSON.parse(g.Checklist1 || '[]'); const c = client(db, g.CLIid1);
    return { ...g, Company1: c?.Company1, AiLimit1: c?.AiLimit1, Holders: T(db, 'cto_access_tb1').filter((a) => a.Ref1 === 'cto_ghl_tb1:' + g.GHLid1 && a.Status1 === 'Active').length, checkDone: ck.filter((x) => x.done).length, checkTotal: ck.length || 8 }; }),
  p, { search: ['Name1', 'Location1', 'Company1'], filters: { status: 'Status1' }, sortable: { name: 'Name1', status: 'Status1', live: 'Live1', client: 'Company1' } }),
  'ghl.get': (db, p) => { const g = T(db, 'cto_ghl_tb1').find((x) => x.GHLid1 === Number(p.id)); const c = client(db, g.CLIid1);
    return { ...g, Company1: c?.Company1, AiLimit1: c?.AiLimit1, checklist: JSON.parse(g.Checklist1 || '[]'), access: T(db, 'cto_access_tb1').filter((a) => a.Ref1 === 'cto_ghl_tb1:' + g.GHLid1 && a.Status1 === 'Active').map((a) => ({ ...a, Holder: userName(db, a.HolderUid1) || a.HolderEmail1 })) }; },
  'ghl.kam': (db) => {
    const s = T(db, 'cto_systems_tb1').find((x) => /^GoHighLevel/.test(x.Name1) && !x.CLIid1); if (!s) return { system: null, issues: [], exports: [] };
    return { system: { ...noSecret(s), keyPerson: !s.BackupUid1 || s.BackupUid1 === s.OwnerUid1 ? 1 : 0 }, issues: T(db, 'tasks_tb1').filter((t) => t.Type1 === 'ISSUE' && t.Ref1 === 'cto_systems_tb1:' + s.SYSid1).map((t) => taskRow(db, t)),
      exports: T(db, 'cto_security_tb1').filter((x) => x.Kind1 === 'Maintenance' && x.Type1 === 'Backup Check' && /GHL/.test(x.Title1)).map((x) => ({ ...x, At1: x.Resolved1 || x.Opened1 })) };
  },
  // ---------------- 05 assets
  'assets.clients': (db) => T(db, 'cgo_clients_tb1').filter((c) => c.Status1 !== 'Prospect').map(({ CLIid1, Code1, Company1, Status1, AiLimit1 }) => ({ CLIid1, Code1, Company1, Status1, AiLimit1 })).sort((a, b) => a.Company1.localeCompare(b.Company1)),
  'assets.list': (db, p) => {
    const sc = p.scope || 'client';
    let rows = T(db, 'cto_assets_tb1').filter((a) => (sc === 'all' ? true : sc === 'devices' ? !a.CLIid1 && DEVICE.includes(a.Type1) : sc === 'kam' ? !a.CLIid1 : !!a.CLIid1));
    if (p.client) rows = rows.filter((a) => a.CLIid1 === Number(p.client));
    if (p.flag === 'renewal') rows = rows.filter((a) => a.Renewal1 && a.Renewal1 <= addDays(today(), 30) && !['Retired', 'Wiped', 'Lost'].includes(a.Status1));
    return mockList(rows.map((a) => astRow(db, a)), p, { search: ['Name1', 'Provider1', 'Company1'], filters: { type: 'Type1', status: 'Status1', access: 'Access1' }, sortable: { name: 'Name1', type: 'Type1', renewal: 'Renewal1', status: 'Status1', client: 'Company1' } });
  },
  'assets.get': (db, p) => ({ ...astRow(db, T(db, 'cto_assets_tb1').find((a) => a.ASTid1 === Number(p.id))), canReveal: 0 }),
  'assets.wipe_due': () => ({ days: 30, rows: [], legalHold: false }),
  // ---------------- 06/07/09 security
  'security.list': (db, p) => {
    let rows = T(db, 'cto_security_tb1').filter((s) => s.Kind1 === (p.kind || 'Incident'));
    if (p.open === '1') rows = rows.filter((s) => !['Resolved', 'Closed', 'Done', 'Rejected', 'Expired', 'Answered', 'Forwarded'].includes(s.Status1));
    if (p.personal) rows = rows.filter((s) => s.PersonalData1 === 'Yes');
    rows = rows.sort((a, b) => String(b.Opened1).localeCompare(String(a.Opened1)));
    return mockList(rows.map((s) => secRow(db, s)), p, { search: ['Title1', 'Code1', 'Notes1'], filters: { status: 'Status1', severity: 'Severity1', type: 'Type1' }, sortable: { opened: 'Opened1', status: 'Status1', due: 'Due1', code: 'Code1', severity: 'Severity1' } });
  },
  'security.get': (db, p) => {
    const s = T(db, 'cto_security_tb1').find((x) => x.SECid1 === Number(p.id)); const r = secRow(db, s); const ref = 'cto_security_tb1:' + s.SECid1;
    const c = client(db, s.CLIid1); r.AiLimit1 = c?.AiLimit1 || null;
    r.clientNotice = T(db, 'tasks_tb1').filter((t) => t.Type1 === 'CLIENT_NOTICE' && t.Ref1 === ref).pop() || null;
    r.ceoApproval = T(db, 'tasks_tb1').filter((t) => t.Type1 === 'CEO_APPROVAL' && t.Ref1 === ref).pop() || null;
    r.evidence = T(db, 'files_tb1').filter((f) => f.Ref1 === ref && f.Kind1 === 'Incident Evidence').length;
    return r;
  },
  'security.intake': (db) => T(db, 'tasks_tb1').filter((t) => t.ToSys1 === 'cto' && t.Type1 === 'SECURITY' && t.Status1 === 'Open').map((t) => taskRow(db, t)),
  'security.calendar': (db) => ({ calendar: maintCalendar(db), client: T(db, 'coo_projects_tb1').filter((x) => ['P05', 'P06'].includes(x.Package1) && ['Recurring', 'Handover', 'Active'].includes(x.Status1)).map((x) => {
    const last = T(db, 'cto_security_tb1').filter((s) => s.Kind1 === 'Maintenance' && s.Ref1 === 'coo_projects_tb1:' + x.PRJid1).map((s) => s.Resolved1 || s.Opened1).sort().pop() || null;
    const due = last ? addDays(last, 30) : today(); return { PRJid1: x.PRJid1, Code1: x.Code1, Name1: x.Name1, Package1: x.Package1, Status1: x.Status1, LastMaint: last, due, overdue: due < today() ? 1 : 0 }; }) }),
  'security.restore_order': (db) => T(db, 'cto_systems_tb1').filter((s) => s.Tier1 && !['Retired', 'Rejected'].includes(s.Status1)).sort((a, b) => (a.Name1.startsWith('KAM ERP') ? -1 : 0) - (b.Name1.startsWith('KAM ERP') ? -1 : 0) || a.Tier1 - b.Tier1).map(noSecret),
  // ---------------- 08 privacy
  'privacy.dsr_list': (db) => T(db, 'cto_security_tb1').filter((s) => s.Kind1 === 'DSR').map((s) => ({ ...secRow(db, s), late: s.Due1 && s.Due1 < today() && !['Answered', 'Forwarded'].includes(s.Status1) ? 1 : 0 })),
  'privacy.pia': (db) => ({
    clients: T(db, 'cgo_clients_tb1').filter((c) => Number(c.Regulated1)).map((c) => ({ ...c, Pia: T(db, 'files_tb1').filter((f) => f.Ref1 === 'cgo_clients_tb1:' + c.CLIid1 && f.Kind1 === 'PIA').length, Dpa: T(db, 'files_tb1').filter((f) => f.Ref1 === 'cgo_clients_tb1:' + c.CLIid1 && f.Kind1 === 'DPA').length, Projects: '' })),
    systems: T(db, 'cto_systems_tb1').filter((s) => Number(s.PersonalData1) && s.DataClass1 === 'Restricted' && !['Retired', 'Rejected'].includes(s.Status1)).map((s) => ({ ...noSecret(s), Pia: T(db, 'files_tb1').filter((f) => f.Ref1 === 'cto_systems_tb1:' + s.SYSid1 && f.Kind1 === 'PIA').length })),
  }),
  'privacy.retention': (db) => {
    const open = (k) => T(db, 'cto_security_tb1').filter((s) => s.Kind1 === 'Disposal' && s.Type1 === k && ['Requested', 'Approved'].includes(s.Status1)).length;
    return { legalHold: false, heldClients: [], rules: [
      { key: 'leads', label: 'Leads that never became clients', keep: '2 years after last contact', run: 'anonymize contacts', due: 0 },
      { key: 'applications', label: 'Unsuccessful job applications', keep: '1 year after the decision', run: 'anonymize candidates', due: 4 },
      { key: 'reports', label: 'Client reports and evidence', keep: '3 years', run: null, due: 0 },
      { key: 'contracts', label: 'Contracts and proposals', keep: '5 years after the contract ends', run: null, due: 0 },
      { key: 'access', label: 'Access records and offboarding sign-offs', keep: '3 years after the contract ends', run: 'delete revoked access rows', due: 0 },
      { key: 'commissions', label: 'Partner and commission records', keep: '5 years after the last payout', run: null, due: 0 },
      { key: 'security_logs', label: 'Security logs and incidents', keep: '3 years after closure', run: 'delete login audit rows', due: 0 },
      { key: 'hr_finance', label: 'Employee, payroll and financial records', keep: 'Per BIR/DOLE // FINANCE AND HR TO CONFIRM (NO DEFAULT)', run: null, due: null },
    ].map((r) => ({ ...r, open: open(r.key) })) };
  },
  'privacy.disposals': (db) => T(db, 'cto_security_tb1').filter((s) => s.Kind1 === 'Disposal').map((s) => secRow(db, s)).reverse(),
  // ---------------- 10 scope
  'scope.list': (db, p) => {
    let rows = T(db, 'tasks_tb1').filter((t) => t.ToSys1 === 'cto' && ['SCOPE', 'QA_EXCEPTION'].includes(t.Type1));
    if (p.status && p.status !== 'all') rows = rows.filter((t) => t.Status1 === p.status);
    return mockList(rows.map((t) => taskRow(db, t)), { ...p, status: undefined }, { search: ['Title1'], filters: { type: 'Type1' }, sortable: { due: 'Due1', type: 'Type1', status: 'Status1' } });
  },
  'scope.get': (db, p) => ({ ...taskRow(db, T(db, 'tasks_tb1').find((t) => t.TSKid1 === Number(p.id))), context: null, notes: [] }),
};
