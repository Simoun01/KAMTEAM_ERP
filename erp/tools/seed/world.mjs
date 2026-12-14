// ============================================================================
// KAM ERP sample-data world (part 1): helpers, people, settings, CTO registers.
// Deterministic (seeded PRNG) so seed.sql and mock.json always match.
// "Today" is fixed at 2026-12-08 so the sample tells the same story on every run.
// No real people, clients or credentials: every name is invented; no secrets are generated.
// ============================================================================
export const TODAY = '2026-12-08';
export const NOW = '2026-12-08 09:00:00';
export const MONTHS = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];

let seed = 20201208;
export function rnd() { seed = (seed + 0x6D2B79F5) | 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
export const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
export const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
export const chance = (p) => rnd() < p;
export const pad = (n, w = 2) => String(n).padStart(w, '0');

export function d(s) { return new Date(s.length === 10 ? s + 'T00:00:00Z' : s.replace(' ', 'T') + 'Z'); }
export function ymd(dt) { return dt.toISOString().slice(0, 10); }
export function ymdhms(dt) { return dt.toISOString().slice(0, 19).replace('T', ' '); }
export function addDays(s, n) { const x = d(s); x.setUTCDate(x.getUTCDate() + n); return ymd(x); }
export function addDaysT(s, n, time = '09:00:00') { return addDays(s.slice(0, 10), n) + ' ' + time; }
export function dow(s) { return d(s).getUTCDay(); } // 0 Sun..6 Sat
export function isWeekday(s) { const w = dow(s); return w >= 1 && w <= 5; }
export function monday(s) { const w = dow(s); return addDays(s, w === 0 ? -6 : 1 - w); }
export function monthEnd(p) { const x = d(p + '-01'); x.setUTCMonth(x.getUTCMonth() + 1); x.setUTCDate(0); return ymd(x); }
export function addMonths(s, n) { const x = d(s); x.setUTCMonth(x.getUTCMonth() + n); return ymd(x); }
export function weekdaysBetween(a, b) { const out = []; for (let x = a; x <= b; x = addDays(x, 1)) if (isWeekday(x)) out.push(x); return out; }
export function money(n) { return (Math.round(n * 100) / 100).toFixed(2); }

// ---------------- the table store ----------------
export const PK = {
  users_tb1: 'Uid1', cgo_tb1: 'CGOid1', coo_tb1: 'COOid1', cfo_tb1: 'CFOid1', chro_tb1: 'CHROid1', cto_tb1: 'CTOid1',
  targets_tb1: 'TGTid1', commentary_tb1: 'CMTid1', settings_tb1: 'SETid1', audit_tb1: 'AUDid1', tasks_tb1: 'TSKid1', files_tb1: 'FILid1', notes_tb1: 'NOTid1',
  cgo_services_tb1: 'SRVid1', cgo_partners_tb1: 'PTRid1', cgo_clients_tb1: 'CLIid1', cgo_contacts_tb1: 'CNTid1', cgo_deals_tb1: 'DEALid1', cgo_proposals_tb1: 'PROid1', cgo_prolines_tb1: 'PLIid1', cgo_contracts_tb1: 'CTRid1',
  chro_employees_tb1: 'EMPid1', chro_private_tb1: 'PRVid1', chro_plan_tb1: 'HCPid1', chro_requisitions_tb1: 'REQid1', chro_candidates_tb1: 'CANid1', chro_leave_tb1: 'LVEid1', chro_reviews_tb1: 'REVid1', chro_enps_tb1: 'ENPid1', chro_attendance_tb1: 'ATTid1', chro_cases_tb1: 'CASid1',
  coo_projects_tb1: 'PRJid1', coo_deliverables_tb1: 'DLVid1', coo_qa_tb1: 'QAid1', coo_defects_tb1: 'DEFid1', coo_timesheets_tb1: 'TIMid1', coo_allocations_tb1: 'ALCid1', coo_tickets_tb1: 'TKTid1', coo_reports_tb1: 'REPid1',
  cfo_invoices_tb1: 'INVid1', cfo_invlines_tb1: 'ILNid1', cfo_payments_tb1: 'PAYid1', cfo_commissions_tb1: 'COMid1', cfo_expenses_tb1: 'EXPid1', cfo_bank_tb1: 'BNKid1', cfo_budget_tb1: 'BUDid1', cfo_rates_tb1: 'RATid1',
  cto_systems_tb1: 'SYSid1', cto_ghl_tb1: 'GHLid1', cto_assets_tb1: 'ASTid1', cto_access_tb1: 'ACCid1', cto_security_tb1: 'SECid1',
};
export const T = Object.fromEntries(Object.keys(PK).map((k) => [k, []]));
/** Which system's seed.sql a row goes to (shared tables: the creating system). */
export const OWNER = {};
export function ins(table, row, owner) {
  const pk = PK[table]; const id = row[pk] ?? T[table].length + 1; const r = { [pk]: id, ...row }; r[pk] = id;
  T[table].push(r); OWNER[table + ':' + id] = owner || ownerOfTable(table); return r;
}
function ownerOfTable(t) { const p = t.split('_')[0]; return ['cgo', 'coo', 'cfo', 'chro', 'cto'].includes(p) ? p : 'cto'; }
export function find(table, pred) { return T[table].find(pred); }
export function task(owner, row) {
  return ins('tasks_tb1', { Uid1: row.Uid1, Type1: row.Type1, FromSys1: row.FromSys1 || owner, ToSys1: row.ToSys1, Ref1: row.Ref1, Title1: row.Title1,
    AssignUid1: row.AssignUid1 ?? null, AssignType1: row.AssignType1 ?? null, Due1: row.Due1 ?? null, Level1: row.Level1 ?? null, Status1: row.Status1 || 'Open',
    Note1: row.Note1 ?? null, DoneUid1: row.DoneUid1 ?? null, Done1: row.Done1 ?? null, TSKdate1: row.TSKdate1 || NOW }, owner);
}
export function note(owner, row) { return ins('notes_tb1', { Uid1: row.Uid1, Ref1: row.Ref1, Type1: row.Type1 || 'Comment', Body1: row.Body1, Due1: row.Due1 ?? null, Visible1: row.Visible1 ?? 0, NOTdate1: row.NOTdate1 || NOW }, owner); }
export function file(owner, row) {
  return ins('files_tb1', { Uid1: row.Uid1, Ref1: row.Ref1, Kind1: row.Kind1 || 'Other', Name1: row.Name1, Path1: null, Url1: row.Url1 || `https://files.example.invalid/${encodeURIComponent(row.Name1)}`,
    Mime1: row.Mime1 || 'application/pdf', Size1: row.Size1 ?? null, Expires1: row.Expires1 ?? null, Visible1: row.Visible1 ?? 0, Class1: row.Class1 || 'Confidential', FILdate1: row.FILdate1 || NOW }, owner);
}
export function audit(owner, row) { return ins('audit_tb1', { Uid1: row.Uid1 ?? null, System1: row.System1 || owner, Action1: row.Action1, Ref1: row.Ref1 ?? null, Before1: row.Before1 ?? null, After1: row.After1 ?? null, Ip1: row.Ip1 || '10.0.0.' + ri(2, 200), AUDdate1: row.AUDdate1 || NOW }, owner); }
export function setting(owner, key, value, uid = 1) { return ins('settings_tb1', { Uid1: uid, Key1: key, Value1: typeof value === 'string' ? value : JSON.stringify(value), SETdate1: '2026-05-01 08:00:00' }, owner); }

// ---------------- people ----------------
const FIRST = ['Andrea', 'Bea', 'Carlo', 'Dana', 'Enzo', 'Faye', 'Gabriel', 'Hannah', 'Ian', 'Joy', 'Kevin', 'Lara', 'Miguel', 'Nina', 'Oscar', 'Pia', 'Quino', 'Rhea', 'Sam', 'Tricia', 'Ulysses', 'Vina', 'Wendell', 'Xandra', 'Yuri', 'Zia',
  'Aldrin', 'Bianca', 'Cedric', 'Daisy', 'Elmer', 'Frances', 'Gino', 'Helena', 'Isko', 'Jasmin', 'Kristoff', 'Lea', 'Marco', 'Noemi', 'Paolo', 'Rina', 'Santi', 'Tess', 'Vince', 'Wilma', 'Arvin', 'Celine', 'Dominic', 'Erika',
  'Fritz', 'Gwen', 'Hector', 'Ivy', 'Jomar', 'Kaye', 'Lance', 'Mika', 'Nestor', 'Olive', 'Patrick', 'Rosa', 'Stephen', 'Trina', 'Victor', 'Yna', 'Zandro', 'Alyssa', 'Benjo', 'Carmela', 'Dexter', 'Ella'];
const LAST = ['Dela Cruz', 'Reyes', 'Santos', 'Garcia', 'Mendoza', 'Ramos', 'Aquino', 'Bautista', 'Villanueva', 'Castillo', 'Navarro', 'Torres', 'Flores', 'Gonzales', 'Rivera', 'Lopez', 'Domingo', 'Salazar', 'Pascual', 'Manalo',
  'Soriano', 'Valdez', 'Cruz', 'Ocampo', 'Fernandez', 'Mercado', 'Del Rosario', 'Gutierrez', 'Lim', 'Tan', 'Sy', 'Co', 'Agustin', 'Panganiban', 'Mallari', 'Dizon', 'Lacson', 'Macaraeg', 'Tolentino', 'Samonte'];

/** Roster: [Title1, Division1, Utype1, extra] - Organizational Structure positions. */
export const ROSTER = [
  ['Chief Executive Officer', 'EXEC', 'CEO'], ['Chief Growth Officer', 'EXEC', 'CGO'], ['Chief Operating Officer', 'EXEC', 'COO'], ['Chief Financial Officer', 'EXEC', 'CFO'],
  ['Chief Human Resources Officer', 'EXEC', 'CHRO'], ['Chief Technology Officer', 'EXEC', 'CTO'],
  ['Finance Manager', 'FIN', 'FIN'], ['Compliance Officer', 'FIN', 'FIN'], ['Billing Officer', 'FIN', 'FIN'], ['Collection Officer', 'FIN', 'FIN'], ['Accountant', 'FIN', 'FIN'], ['Commission Officer', 'FIN', 'FIN'], ['Payroll Officer', 'FIN', 'FIN'],
  ['HR Manager', 'HR', 'HR'], ['Workforce Planner', 'HR', 'HR'], ['Recruitment Specialist', 'HR', 'HR'], ['Training Officer', 'HR', 'HR'], ['Employee Relations Officer', 'HR', 'HR'], ['Performance Management Officer', 'HR', 'HR'],
  ['Sales Manager', 'GROWTH', 'SALES'], ['Sales Consultant', 'GROWTH', 'SALES'], ['Sales Executive', 'GROWTH', 'SALES'], ['Sales Coordinator', 'GROWTH', 'SALES'], ['Partnership Coordinator', 'GROWTH', 'SALES'],
  ['Account Manager', 'GROWTH', 'ACCTMGR'], ['Account Manager', 'GROWTH', 'ACCTMGR'],
  ['Operations Manager', 'OPS', 'PM'], ['Project Manager', 'OPS', 'PM'], ['Project Manager', 'OPS', 'PM'], ['Project Manager', 'OPS', 'PM'],
  ['Client Onboarding Specialist', 'OPS', 'STAFF'], ['Client Success Manager', 'OPS', 'STAFF'], ['Reporting Specialist', 'OPS', 'STAFF'], ['Workforce Coordinator', 'OPS', 'STAFF'],
  ['Quality Assurance Officer', 'OPS', 'QA'], ['Quality Assurance Officer', 'OPS', 'QA'],
  ['Technical Support Manager', 'TECHSUP', 'DIVMGR'], ['System Administrator', 'TECHSUP', 'IT'], ['Cybersecurity Specialist', 'TECHSUP', 'IT'], ['Technical Support Specialist', 'TECHSUP', 'IT'],
  ['SEO Manager', 'SEARCH', 'DIVMGR'], ['SEO Specialist', 'SEARCH', 'STAFF'], ['Technical SEO Specialist', 'SEARCH', 'STAFF'], ['AI SEO Specialist', 'SEARCH', 'STAFF'], ['Content Writer', 'SEARCH', 'STAFF'], ['Local SEO Specialist', 'SEARCH', 'STAFF'],
  ['Digital Marketing Manager', 'DIGMKT', 'DIVMGR'], ['Social Media Manager', 'DIGMKT', 'STAFF'], ['Graphic Designer', 'DIGMKT', 'STAFF'], ['Video Editor', 'DIGMKT', 'STAFF'], ['Ads Specialist', 'DIGMKT', 'STAFF'], ['Email Marketing Specialist', 'DIGMKT', 'STAFF'],
  ['Business Systems Manager', 'BIZSYS', 'DIVMGR'], ['GHL Specialist', 'BIZSYS', 'STAFF'], ['CRM Specialist', 'BIZSYS', 'STAFF'], ['Automation Engineer', 'BIZSYS', 'STAFF'], ['Web Developer', 'BIZSYS', 'STAFF'],
  ['Software Development Manager', 'SOFTWARE', 'DIVMGR'], ['Systems Architect', 'SOFTWARE', 'STAFF'], ['Frontend Developer', 'SOFTWARE', 'STAFF'], ['Backend Developer', 'SOFTWARE', 'STAFF'], ['UI/UX Designer', 'SOFTWARE', 'STAFF'], ['Software QA Engineer', 'SOFTWARE', 'QAENG'],
  ['Integrated Systems Manager', 'INTSYS', 'DIVMGR'], ['Membership Systems Developer', 'INTSYS', 'STAFF'], ['Commission Systems Developer', 'INTSYS', 'STAFF'], ['Implementation Specialist', 'INTSYS', 'STAFF'],
];
export const DELIVERY = ['SEARCH', 'DIGMKT', 'BIZSYS', 'SOFTWARE', 'INTSYS'];
export const PEOPLE = {}; // helper lookups

export function buildPeople(permsFor, passHash) {
  let n = 0;
  const mkName = () => { const f = FIRST[n % FIRST.length]; const l = LAST[(n * 7) % LAST.length]; n++; return [f, l]; };
  const mkUser = (role, status, extra = {}) => {
    const [f, l] = mkName(); const uname = (f[0] + '.' + l.replace(/\s/g, '')).toLowerCase() + (T.users_tb1.length + 1);
    return ins('users_tb1', { Uname1: uname, Upass1: passHash, Unamefull1: `${f} ${l}`, Utype1: role, Ustats1: status, Uemail1: `${uname}@kam-team.example`, Ulocation1: 'Philippines (remote)',
      Upermission1: null, Umfa1: null, Ufails1: 0, Ulock1: null, Umust1: 1, Usess1: 0, Ulast1: null, Udate1: '2026-01-05 08:00:00', ...extra }, 'cto');
  };
  const chiefs = {};
  ROSTER.forEach(([title, div, role], i) => {
    const u = mkUser(role, 'Active', { Ulast1: addDaysT(TODAY, -ri(0, 3), '08:' + pad(ri(0, 59)) + ':00') });
    u.Upermission1 = JSON.stringify(permsFor(role, title));
    const start = i < 6 ? '2024-01-08' : addDays('2025-01-06', ri(0, 420));
    const typ = d(start) < d('2026-06-01') ? 'Regular' : 'Probationary';
    const e = ins('chro_employees_tb1', { Uid1: 1, AccountUid1: u.Uid1, Code1: 'KAM-' + pad(i + 1, 4), Title1: title, Division1: div, ManagerEMPid1: null, Type1: typ, WeeklyHrs1: '40.00',
      ShiftStart1: '21:00:00', ShiftEnd1: '06:00:00', Start1: start, Probation1: typ === 'Probationary' ? addMonths(start, 6) : null, Status1: 'Active', Exit1: null, ExitReason1: null, Regret1: 0,
      HighPerf1: chance(0.2) ? 1 : 0, KeyRole1: (role === 'DIVMGR' || i < 6 || title === 'Operations Manager') ? 1 : 0, SuccessorEMPid1: null, EnpsLast1: '2026-10', EMPdate1: start + ' 08:00:00' }, 'chro');
    if (i < 6) chiefs[role] = { u, e };
  });
  // managers
  const emp = T.chro_employees_tb1;
  const byTitle = (t) => emp.find((x) => x.Title1 === t);
  const mgrFor = { EXEC: byTitle('Chief Executive Officer'), FIN: byTitle('Chief Financial Officer'), HR: byTitle('Chief Human Resources Officer'), GROWTH: byTitle('Chief Growth Officer'), OPS: byTitle('Chief Operating Officer'),
    TECHSUP: byTitle('Technical Support Manager'), SEARCH: byTitle('SEO Manager'), DIGMKT: byTitle('Digital Marketing Manager'), BIZSYS: byTitle('Business Systems Manager'), SOFTWARE: byTitle('Software Development Manager'), INTSYS: byTitle('Integrated Systems Manager') };
  for (const e of emp) {
    if (e.Title1 === 'Chief Executive Officer') continue;
    let m = mgrFor[e.Division1];
    if (e.Division1 === 'EXEC' || m === e) m = e.Division1 === 'TECHSUP' || ['SOFTWARE', 'BIZSYS', 'INTSYS'].includes(e.Division1) ? byTitle('Chief Technology Officer') : ['SEARCH', 'DIGMKT'].includes(e.Division1) ? byTitle('Chief Operating Officer') : byTitle('Chief Executive Officer');
    if (m === e) m = byTitle('Chief Executive Officer');
    e.ManagerEMPid1 = m.EMPid1;
  }
  // successors (Policy 20): most key roles have one, a few do not (coverage < 100%)
  for (const e of emp.filter((x) => x.KeyRole1)) {
    if (chance(0.7)) { const s = emp.find((x) => x.Division1 === e.Division1 && x !== e && !x.KeyRole1); if (s) e.SuccessorEMPid1 = s.EMPid1; }
  }
  // exits this year (4; 2 regrettable), onboarding (3, Pending users), offboarding (1)
  const exits = [['SEO Specialist', 'SEARCH', 'STAFF', 'Resignation', 1, '2026-03-13'], ['Graphic Designer', 'DIGMKT', 'STAFF', 'Resignation', 1, '2026-06-30'],
    ['Web Developer', 'BIZSYS', 'STAFF', 'Probation Not Met', 0, '2026-08-14'], ['Content Writer', 'SEARCH', 'STAFF', 'End of Contract', 0, '2026-10-30']];
  for (const [title, div, role, reason, regret, exit] of exits) {
    const u = mkUser(role, 'Disabled', { Usess1: 1 });
    u.Upermission1 = JSON.stringify(permsFor(role, title));
    const start = reason === 'Probation Not Met' ? '2026-05-04' : addDays('2025-02-03', ri(0, 200));
    ins('chro_employees_tb1', { Uid1: 1, AccountUid1: u.Uid1, Code1: 'KAM-' + pad(emp.length + 1, 4), Title1: title, Division1: div, ManagerEMPid1: mgrFor[div].EMPid1, Type1: reason === 'Probation Not Met' ? 'Probationary' : 'Regular', WeeklyHrs1: '40.00',
      ShiftStart1: '21:00:00', ShiftEnd1: '06:00:00', Start1: start, Probation1: null, Status1: 'Exited', Exit1: exit, ExitReason1: reason, Regret1: regret, HighPerf1: regret, KeyRole1: 0, SuccessorEMPid1: null, EnpsLast1: null, EMPdate1: start + ' 08:00:00' }, 'chro');
  }
  const onb = [['Frontend Developer', 'SOFTWARE', 'STAFF', '2026-12-14', 'Pre-boarding'], ['Ads Specialist', 'DIGMKT', 'STAFF', '2026-12-10', 'Pre-boarding'], ['SEO Specialist', 'SEARCH', 'STAFF', '2026-12-01', 'Onboarding']];
  for (const [title, div, role, start, st] of onb) {
    const u = mkUser(role, st === 'Onboarding' ? 'Active' : 'Pending');
    u.Upermission1 = JSON.stringify(permsFor(role, title));
    ins('chro_employees_tb1', { Uid1: 1, AccountUid1: u.Uid1, Code1: 'KAM-' + pad(emp.length + 1, 4), Title1: title, Division1: div, ManagerEMPid1: mgrFor[div].EMPid1, Type1: 'Probationary', WeeklyHrs1: '40.00',
      ShiftStart1: '21:00:00', ShiftEnd1: '06:00:00', Start1: start, Probation1: addMonths(start, 6), Status1: st, Exit1: null, ExitReason1: null, Regret1: 0, HighPerf1: 0, KeyRole1: 0, SuccessorEMPid1: null, EnpsLast1: null, EMPdate1: '2026-11-20 08:00:00' }, 'chro');
  }
  // offboarding: a Video Editor leaving on 2026-12-11 (planned resignation)
  const off = emp.find((x) => x.Title1 === 'Video Editor'); off.Status1 = 'Offboarding'; off.Exit1 = '2026-12-11'; off.ExitReason1 = 'Resignation';
  // probation ending within 30 days (reminder)
  const prob = emp.find((x) => x.Status1 === 'Active' && x.Type1 === 'Probationary'); if (prob) prob.Probation1 = addDays(TODAY, 18);

  // CLIENT portal users (2)
  const c1 = ins('users_tb1', { Uname1: 'client.harborview', Upass1: passHash, Unamefull1: 'Marisol Vega', Utype1: 'CLIENT', Ustats1: 'Active', Uemail1: 'm.vega@harborview-dental.example', Ulocation1: 'USA', Upermission1: JSON.stringify(permsFor('CLIENT', null)), Umfa1: null, Ufails1: 0, Ulock1: null, Umust1: 1, Usess1: 0, Ulast1: '2026-12-04 22:10:00', Udate1: '2026-06-01 08:00:00' }, 'cto');
  const c2 = ins('users_tb1', { Uname1: 'client.northpeak', Upass1: passHash, Unamefull1: 'Trent Holloway', Utype1: 'CLIENT', Ustats1: 'Active', Uemail1: 't.holloway@northpeak-realty.example', Ulocation1: 'USA', Upermission1: JSON.stringify(permsFor('CLIENT', null)), Umfa1: null, Ufails1: 0, Ulock1: null, Umust1: 1, Usess1: 0, Ulast1: '2026-12-07 23:41:00', Udate1: '2026-07-01 08:00:00' }, 'cto');
  // CTO special cases: 1 locked, 1 SoD warning (Billing Officer also given cfo.billing.approve)
  const locked = byUserTitle('Technical Support Specialist'); locked.Ulock1 = addDaysT(TODAY, 0, '09:12:00'); locked.Ufails1 = 0;
  const billing = byUserTitle('Billing Officer'); const bp = JSON.parse(billing.Upermission1); bp.push('cfo.billing.approve'); billing.Upermission1 = JSON.stringify([...new Set(bp)].sort());

  Object.assign(PEOPLE, { chiefs, clientUsers: [c1, c2] });
  return PEOPLE;
}
export function byTitle(title, n = 0) { return T.chro_employees_tb1.filter((e) => e.Title1 === title && e.Status1 !== 'Exited')[n]; }
export function byUserTitle(title, n = 0) { const e = byTitle(title, n); return T.users_tb1.find((u) => u.Uid1 === e.AccountUid1); }
export function uidOf(title, n = 0) { return byTitle(title, n).AccountUid1; }
export function nameOf(uid) { return T.users_tb1.find((u) => u.Uid1 === uid)?.Unamefull1; }
export function activeIn(div) { return T.chro_employees_tb1.filter((e) => e.Division1 === div && ['Active', 'Offboarding'].includes(e.Status1)); }

// ---------------- packages ----------------
export const PACKAGES = [
  ['P01', 'Complete Google SEO Setup & Optimization', 1000, 600, 'SEARCH'],
  ['P02', 'Complete AI SEO, AEO & GEO Optimization', 1500, 750, 'SEARCH'],
  ['P03', 'GHL Business Systems Development & Automation', 2000, 1000, 'BIZSYS'],
  ['P04', 'Full-Service Digital Marketing Package', 3000, 1500, 'DIGMKT'],
  ['P05', 'Custom Business Operations Management System', 4000, 1500, 'SOFTWARE'],
  ['P06', 'Customized Integrated Digital & Network Marketing Business System', 4500, 2000, 'INTSYS'],
];
