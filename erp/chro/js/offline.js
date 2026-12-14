// CHRO People Desk - A9 offline preview handlers: every GET the CHRO screens use, answered from data/mock.json
// with the same shapes as the PHP API (approximations of the server rules; nothing is ever saved).
// mock.json carries no private data (government IDs, bank, address) and no password hashes.
import { mockList, userName } from '../../shared/ui/core.js';

const T = (db, t) => db[t] || [];
const today = () => new Date().toISOString().slice(0, 10);
const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const addDays = (d, n) => { const x = new Date(String(d).slice(0, 10) + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const workDay = () => (new Date().getHours() < 12 ? addDays(today(), -1) : today());
const isWeekday = (d) => { const w = new Date(d + 'T00:00:00Z').getUTCDay(); return w > 0 && w < 6; };
const bounds = (p) => { const [y, m] = String(p).split('-').map(Number); return [`${p}-01`, new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)]; };
const CURRENT = ['Pre-boarding', 'Onboarding', 'Active', 'On Leave', 'Offboarding'];
const STAGES = { 1: 'Coaching', 2: 'Written warning', 3: 'Corrective action / PIP', 4: 'Final warning', 5: 'Termination' };

function emps(db) {
  return T(db, 'chro_employees_tb1').map((e) => { const u = T(db, 'users_tb1').find((x) => x.Uid1 === e.AccountUid1) || {}; return { ...e, Unamefull1: u.Unamefull1, Uemail1: u.Uemail1, Uname1: u.Uname1, AccountStatus1: u.Ustats1 }; });
}
const empById = (db, id) => emps(db).find((e) => e.EMPid1 === Number(id));
const myEmp = (db, app) => emps(db).find((e) => e.AccountUid1 === app.me.Uid1);
const join = (db, r) => { const e = empById(db, r.EMPid1) || {}; return { ...r, Code1: e.Code1, Division1: r.Division1 ?? e.Division1, Title1: r.Title1 ?? e.Title1, AccountUid1: e.AccountUid1, Unamefull1: e.Unamefull1 }; };
const hrWide = (app) => ['CHRO', 'HR', 'CEO'].includes(app.me.Utype1);
function scope(db, app) { if (hrWide(app)) return null; const me = myEmp(db, app); return new Set(T(db, 'chro_employees_tb1').filter((e) => me && e.ManagerEMPid1 === me.EMPid1).map((e) => e.EMPid1)); }
const inScope = (s, id) => !s || s.has(id);
const tasksFor = (db, ref, types) => T(db, 'tasks_tb1').filter((t) => t.Ref1 === ref && (!types || types.includes(t.Type1)));
const leaveOn = (db, id, d) => T(db, 'chro_leave_tb1').find((l) => l.EMPid1 === id && l.Status1 === 'Approved' && d >= l.Start1 && d <= l.End1) || null;

function summary(db, from, to, ids) {
  to = to > today() ? today() : to;
  const att = {}; for (const a of T(db, 'chro_attendance_tb1')) if (a.Work1 >= from && a.Work1 <= to) (att[a.EMPid1] ||= {})[a.Work1] = a;
  return emps(db).filter((e) => e.Status1 !== 'Pre-boarding' && e.Start1 <= to && (!e.Exit1 || e.Exit1 >= from) && (!ids || ids.includes(e.EMPid1))).map((e) => {
    const s = { EMPid1: e.EMPid1, Code1: e.Code1, Unamefull1: e.Unamefull1, Title1: e.Title1, Division1: e.Division1, Type1: e.Type1, scheduled: 0, present: 0, late: 0, lateMin: 0, halfDay: 0, absent: 0, leave: 0, unpaidLeave: 0, restDay: 0, holiday: 0, hours: 0, missing: [], noClockOut: [], otWeeks: [] };
    for (let d = from > e.Start1 ? from : e.Start1; d <= (e.Exit1 && e.Exit1 < to ? e.Exit1 : to); d = addDays(d, 1)) {
      if (!isWeekday(d)) continue;
      const r = att[e.EMPid1]?.[d]; const lv = leaveOn(db, e.EMPid1, d);
      const st = r?.Status1 || (lv ? 'Leave' : null);
      if (!st) { if (d < workDay()) s.missing.push(d); continue; }
      const k = { Present: 'present', Late: 'late', 'Half Day': 'halfDay', Absent: 'absent', Leave: 'leave', 'Rest Day': 'restDay', Holiday: 'holiday' }[st]; s[k]++;
      if (st === 'Leave' && lv?.Type1 === 'Unpaid') s.unpaidLeave++;
      if (r) { s.lateMin += Number(r.LateMin1 || 0); s.hours += Math.round(Number(r.Hours1 || 0) * 100); if (r.In1 && !r.Out1 && d < workDay()) s.noClockOut.push(d); }
    }
    s.scheduled = s.present + s.late + s.halfDay + s.absent + s.missing.length;
    s.hours = (s.hours / 100).toFixed(2);
    s.attendancePct = s.scheduled ? ((s.present + s.late + s.halfDay * 0.5) * 100 / s.scheduled).toFixed(2) : null;
    return s;
  });
}
function balances(db, empId, year) {
  const pol = (db.settings_tb1 || []).find((s) => s.Key1 === 'chro.leave_policy'); let p = {}; try { p = JSON.parse(pol?.Value1 || '{}'); } catch (e) { /* default */ }
  return ['Vacation', 'Sick', 'Emergency', 'Unpaid', 'Holiday'].map((t) => {
    const mine = T(db, 'chro_leave_tb1').filter((l) => l.EMPid1 === empId && l.Type1 === t && String(l.Start1).startsWith(String(year)));
    const days = (l) => { let n = 0; for (let d = l.Start1; d <= l.End1; d = addDays(d, 1)) if (isWeekday(d)) n++; return n; };
    const approved = mine.filter((l) => l.Status1 === 'Approved').reduce((a, l) => a + days(l), 0); const requested = mine.filter((l) => l.Status1 === 'Requested').reduce((a, l) => a + days(l), 0);
    const allowance = p[t]?.daysPerYear ?? null;
    return { Type1: t, allowance, approved, requested, left: allowance === null ? null : allowance - approved, status: p[t]?.status || 'proposed' };
  });
}
function availability(db, div) {
  const from = (() => { const d = new Date(today() + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); })(); const to = addDays(from, 27);
  const rows = emps(db).filter((e) => ['Active', 'Onboarding', 'On Leave'].includes(e.Status1) && (!div || e.Division1 === div)).map((e) => {
    const alloc = T(db, 'coo_allocations_tb1').filter((a) => a.WorkerUid1 === e.AccountUid1 && a.Week1 >= from && a.Week1 <= to).reduce((s, a) => s + Math.round(Number(a.Hours1 || 0) * 100), 0);
    let leaveDays = 0; for (let d = from; d <= to; d = addDays(d, 1)) if (isWeekday(d) && leaveOn(db, e.EMPid1, d)) leaveDays++;
    const cap = Math.round(Number(e.WeeklyHrs1 || 40) * 100) * 4 - Math.round(Number(e.WeeklyHrs1 || 40) * 100 / 5) * leaveDays;
    return { ...e, allocated: (alloc / 100).toFixed(2), capacity: (cap / 100).toFixed(2), leaveDays, free: (Math.max(0, cap - alloc) / 100).toFixed(2), utilPct: cap ? Math.round(alloc * 100 / cap) : 0 };
  });
  return { from, to, rows };
}
function autofill(db, empId, s, e) {
  const sum = summary(db, s, e, [Number(empId)])[0];
  const pct = sum?.attendancePct ? Number(sum.attendancePct) : null;
  return { Quality: { score: 4, detail: 'OFFLINE PREVIEW // computed by PHP from round-1 QA' }, Productivity: { score: 3, detail: 'OFFLINE PREVIEW // computed by PHP from completed deliverables' },
    Reliability: { score: pct === null ? null : pct >= 98 ? 5 : pct >= 95 ? 4 : pct >= 90 ? 3 : pct >= 85 ? 2 : 1, detail: `Attendance ${pct ?? 'N/A'}% (offline estimate)` } };
}
const enpsScore = (sc) => Math.round((sc.filter((x) => x >= 9).length - sc.filter((x) => x <= 6).length) * 100 / sc.length);

export const OFFLINE = {
  // ---------- overview ----------
  'overview.daily': (db, p, app) => {
    const day = p.date || workDay(); const sc = scope(db, app);
    const live = emps(db).filter((e) => ['Onboarding', 'Active', 'On Leave', 'Offboarding'].includes(e.Status1) && e.Start1 <= day && inScope(sc, e.EMPid1));
    const counts = {}; const notIn = [];
    for (const e of live) {
      const a = T(db, 'chro_attendance_tb1').find((x) => x.EMPid1 === e.EMPid1 && x.Work1 === day);
      const s = a?.Status1 || (leaveOn(db, e.EMPid1, day) ? 'Leave' : isWeekday(day) ? 'Not clocked in' : 'Rest Day');
      counts[s] = (counts[s] || 0) + 1;
      if (s === 'Not clocked in' && `${day} ${e.ShiftStart1 || '00:00:00'}` <= now()) notIn.push(e);
    }
    return { date: day, attendance: counts, notClockedIn: notIn.slice(0, 100),
      late: T(db, 'chro_attendance_tb1').filter((a) => a.Work1 === day && a.Status1 === 'Late' && inScope(sc, a.EMPid1)).map((a) => join(db, a)),
      leaveStarting: T(db, 'chro_leave_tb1').filter((l) => l.Status1 === 'Approved' && l.Start1 === day && inScope(sc, l.EMPid1)).map((l) => join(db, l)),
      leavePending: T(db, 'chro_leave_tb1').filter((l) => l.Status1 === 'Requested' && inScope(sc, l.EMPid1)).length,
      onboardingDue: T(db, 'tasks_tb1').filter((t) => ['ONBOARD', 'OFFBOARD'].includes(t.Type1) && t.Status1 === 'Open' && t.Due1 <= addDays(day, 2) + ' 23:59:59').map((t) => ({ ...t, late: t.Due1 < now() ? 1 : 0 })),
      probation: emps(db).filter((e) => e.Type1 === 'Probationary' && e.Probation1 && e.Probation1 >= addDays(day, -7) && e.Probation1 <= addDays(day, 30) && !['Exited', 'Pre-boarding'].includes(e.Status1)),
      expiring: T(db, 'files_tb1').filter((f) => f.Expires1 && f.Expires1 <= addDays(day, 30) && String(f.Ref1).startsWith('chro_employees_tb1:')).length,
      caseDeadlines: T(db, 'chro_cases_tb1').filter((c) => !['Decided', 'Closed'].includes(c.Status1) && ((c.Status1 === 'Notice Served' && c.Response1 <= addDays(day, 7)) || (c.Hearing1 && c.Hearing1 >= day && c.Hearing1 <= addDays(day, 7)))).map((c) => join(db, c)) };
  },
  'overview.weekly': (db, p, app) => {
    const d = new Date((p.date || today()) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const from = d.toISOString().slice(0, 10); const to = addDays(from, 6);
    const live = emps(db).filter((e) => ['Active', 'Onboarding', 'On Leave', 'Offboarding'].includes(e.Status1));
    const divs = [...new Set(live.map((e) => e.Division1))].sort();
    const utilization = divs.map((dv) => {
      const people = live.filter((e) => e.Division1 === dv); const uids = people.map((e) => e.AccountUid1);
      const cap = people.reduce((a, e) => a + Number(e.WeeklyHrs1 || 40), 0);
      const planned = T(db, 'coo_allocations_tb1').filter((a) => uids.includes(a.WorkerUid1) && a.Week1 >= from && a.Week1 <= to).reduce((a, x) => a + Number(x.Hours1 || 0), 0);
      const logged = T(db, 'coo_timesheets_tb1').filter((t) => uids.includes(t.Uid1) && t.Work1 >= from && t.Work1 <= to).reduce((a, x) => a + Number(x.Hours1 || 0), 0);
      return { Division1: dv, people: people.length, capacity: cap.toFixed(2), planned: planned.toFixed(2), logged: logged.toFixed(2), plannedPct: cap ? Math.round(planned * 100 / cap) : null };
    });
    const sum = summary(db, from, to);
    const tot = sum.reduce((a, s) => { for (const k of ['scheduled', 'present', 'late', 'halfDay', 'absent', 'leave', 'lateMin']) a[k] += s[k]; a.missing += s.missing.length; return a; }, { scheduled: 0, present: 0, late: 0, halfDay: 0, absent: 0, leave: 0, lateMin: 0, missing: 0 });
    tot.attendancePct = tot.scheduled ? ((tot.present + tot.late + tot.halfDay * 0.5) * 100 / tot.scheduled).toFixed(1) : null;
    const reqs = T(db, 'chro_requisitions_tb1').filter((r) => ['Draft', 'Open', 'On Hold'].includes(r.Status1)).map((r) => {
      const c = T(db, 'chro_candidates_tb1').filter((x) => x.REQid1 === r.REQid1); const n = (s) => c.filter((x) => x.Stage1 === s).length || null;
      return { ...r, daysOpen: r.Opened1 ? Math.round((new Date(today()) - new Date(r.Opened1)) / 864e5) : null, Applied: n('Applied'), Screen: n('Screen'), SkillsTest: n('Skills Test'), Interview: n('Interview'), Offer: n('Offer') };
    });
    return { from, to, utilization, bands: { greenMin: 70, greenMax: 85, amberLow: 60, amberHigh: 90, hiringWeeks: 3 },
      workforce: T(db, 'tasks_tb1').filter((t) => t.Type1 === 'WORKFORCE' && t.Status1 === 'Open'), pipeline: reqs, attendance: tot,
      topLate: sum.filter((s) => s.late || s.absent).sort((a, b) => b.lateMin - a.lateMin).slice(0, 10),
      leaveNextWeek: T(db, 'chro_leave_tb1').filter((l) => l.Status1 === 'Approved' && l.End1 >= addDays(from, 7) && l.Start1 <= addDays(to, 7)).map((l) => join(db, l)),
      joiners: emps(db).filter((e) => e.Start1 >= from && e.Start1 <= addDays(to, 7)), leavers: emps(db).filter((e) => e.Exit1 && e.Exit1 >= from && e.Exit1 <= addDays(to, 7)) };
  },
  // ---------- my HR ----------
  'me.profile': (db, p, app) => {
    const e = myEmp(db, app); if (!e) throw new Error('NO EMPLOYEE RECORD FOR THIS ACCOUNT');
    const m = empById(db, e.ManagerEMPid1);
    return { employee: e, manager: m ? { Code1: m.Code1, Title1: m.Title1, Unamefull1: m.Unamefull1 } : null,
      documents: T(db, 'files_tb1').filter((f) => f.Ref1 === 'chro_employees_tb1:' + e.EMPid1 && f.Class1 !== 'Restricted'),
      coe: T(db, 'tasks_tb1').filter((t) => t.Type1 === 'COE' && t.Ref1 === 'chro_employees_tb1:' + e.EMPid1),
      reports: T(db, 'chro_employees_tb1').filter((x) => x.ManagerEMPid1 === e.EMPid1 && x.Status1 !== 'Exited').length };
  },
  'me.team': (db, p, app) => {
    const me = myEmp(db, app); const d = workDay();
    return emps(db).filter((e) => me && e.ManagerEMPid1 === me.EMPid1 && e.Status1 !== 'Exited').map((e) => {
      const a = T(db, 'chro_attendance_tb1').find((x) => x.EMPid1 === e.EMPid1 && x.Work1 === d);
      return { ...e, Today: a?.Status1 || null, In1: a?.In1 || null, LateMin1: a?.LateMin1 || null, OnLeave: leaveOn(db, e.EMPid1, d)?.Type1 || null, PendingLeave: T(db, 'chro_leave_tb1').filter((l) => l.EMPid1 === e.EMPid1 && l.Status1 === 'Requested').length };
    });
  },
  // ---------- attendance ----------
  'attendance.today': (db, p, app) => {
    const e = myEmp(db, app); const w = workDay();
    return { now: now(), tz: 'Asia/Manila (offline: browser clock)', Work1: w, shiftStart: `${w} ${e?.ShiftStart1 || '00:00:00'}`, ShiftStart1: e?.ShiftStart1, ShiftEnd1: e?.ShiftEnd1,
      row: T(db, 'chro_attendance_tb1').find((a) => a.EMPid1 === e?.EMPid1 && a.Work1 === w) || null, leave: e ? leaveOn(db, e.EMPid1, w) : null, Status1: e?.Status1 };
  },
  'attendance.mine': (db, p, app) => {
    const e = myEmp(db, app); const [f, t] = bounds(p.period || today().slice(0, 7));
    return { rows: T(db, 'chro_attendance_tb1').filter((a) => a.EMPid1 === e?.EMPid1 && a.Work1 >= f && a.Work1 <= t).sort((a, b) => b.Work1.localeCompare(a.Work1)), summary: e ? summary(db, f, t, [e.EMPid1])[0] || {} : {} };
  },
  'attendance.board': (db, p, app) => {
    const day = p.date || workDay(); const sc = scope(db, app); const wk = isWeekday(day);
    const counts = { Present: 0, Late: 0, 'Half Day': 0, Absent: 0, Leave: 0, 'Rest Day': 0, Holiday: 0, 'Not clocked in': 0 };
    const rows = emps(db).filter((e) => ['Onboarding', 'Active', 'On Leave', 'Offboarding'].includes(e.Status1) && e.Start1 <= day && inScope(sc, e.EMPid1)).map((e) => {
      const a = T(db, 'chro_attendance_tb1').find((x) => x.EMPid1 === e.EMPid1 && x.Work1 === day) || {}; const lv = leaveOn(db, e.EMPid1, day);
      const shown = a.Status1 || (lv ? 'Leave' : wk ? 'Not clocked in' : 'Rest Day'); counts[shown]++;
      return { ...e, EmpStatus1: e.Status1, ATTid1: a.ATTid1 || null, In1: a.In1 || null, Out1: a.Out1 || null, Hours1: a.Hours1 ?? null, LateMin1: a.LateMin1 ?? null, Status1: a.Status1 || null, Notes1: a.Notes1 || null, LeaveType: lv?.Type1 || null, shown,
        pending: shown === 'Not clocked in' && `${day} ${e.ShiftStart1 || '00:00:00'}` > now() ? 1 : 0 };
    });
    return { date: day, weekday: wk, counts, rows };
  },
  'attendance.list': (db, p, app) => { const sc = scope(db, app); return mockList(T(db, 'chro_attendance_tb1').filter((a) => inScope(sc, a.EMPid1)).map((a) => ({ ...join(db, a), RecordedBy: userName(db, a.Uid1) })).sort((a, b) => b.Work1.localeCompare(a.Work1)), p, { search: ['Unamefull1', 'Code1'], filters: { Status1: 'Status1' } }); },
  'attendance.summary': (db, p, app) => { const [f, t] = bounds(p.period); const sc = scope(db, app); return { from: f, to: t, rows: summary(db, f, t).filter((s) => inScope(sc, s.EMPid1)) }; },
  // ---------- leave ----------
  'leave.mine': (db, p, app) => { const e = myEmp(db, app); return { rows: T(db, 'chro_leave_tb1').filter((l) => l.EMPid1 === e?.EMPid1).map((l) => ({ ...l, ApproverName: userName(db, l.ApproveUid1) })).reverse(), balances: e ? balances(db, e.EMPid1, new Date().getFullYear()) : [] }; },
  'leave.policy': () => ({ Vacation: { daysPerYear: 15, status: 'proposed' }, Sick: { daysPerYear: 15, status: 'proposed' }, Emergency: { daysPerYear: 3, status: 'proposed' }, Unpaid: { daysPerYear: null }, Holiday: { daysPerYear: null } }),
  'leave.list': (db, p, app) => { const sc = scope(db, app); return mockList(T(db, 'chro_leave_tb1').filter((l) => inScope(sc, l.EMPid1)).map((l) => ({ ...join(db, l), ApproverName: userName(db, l.ApproveUid1) })).reverse(), p, { search: ['Unamefull1', 'Code1'], filters: { Status1: 'Status1', Type1: 'Type1', Division1: 'Division1' } }); },
  'leave.calendar': (db, p, app) => { const [f, t] = bounds(p.period); const sc = scope(db, app); return { from: f, to: t, rows: T(db, 'chro_leave_tb1').filter((l) => ['Requested', 'Approved'].includes(l.Status1) && l.End1 >= f && l.Start1 <= t && inScope(sc, l.EMPid1)).map((l) => join(db, l)) }; },
  'leave.balances': (db, p) => balances(db, Number(p.EMPid1), p.year || new Date().getFullYear()),
  // ---------- employees ----------
  'employees.list': (db, p, app) => {
    const st = p.Status1 || 'current';
    let rows = emps(db).filter((e) => (st === 'current' ? CURRENT.includes(e.Status1) : st === 'all' ? true : e.Status1 === st));
    if (p.flag === 'probation') rows = rows.filter((e) => e.Type1 === 'Probationary' && e.Probation1 && e.Probation1 <= addDays(today(), 30));
    if (p.flag === 'nosuccessor') rows = rows.filter((e) => Number(e.KeyRole1) && !e.SuccessorEMPid1);
    rows = rows.map((e) => ({ ...e, ManagerName: empById(db, e.ManagerEMPid1)?.Unamefull1 || null })).sort((a, b) => String(a.Unamefull1).localeCompare(b.Unamefull1));
    return mockList(rows, { ...p, Status1: '' }, { search: ['Unamefull1', 'Code1', 'Title1', 'Uemail1'], filters: { Division1: 'Division1', Type1: 'Type1' }, sortable: { code: 'Code1', name: 'Unamefull1', title: 'Title1', division: 'Division1', start: 'Start1', status: 'Status1' } });
  },
  'employees.pick': (db) => emps(db).filter((e) => e.Status1 !== 'Exited').map(({ EMPid1, Code1, Title1, Division1, Status1, AccountUid1, Unamefull1 }) => ({ EMPid1, Code1, Title1, Division1, Status1, AccountUid1, Unamefull1 })).sort((a, b) => a.Unamefull1.localeCompare(b.Unamefull1)),
  'employees.orgchart': (db) => emps(db).filter((e) => e.Status1 !== 'Exited'),
  'employees.alerts': (db) => ({
    expiring: T(db, 'files_tb1').filter((f) => f.Expires1 && f.Expires1 <= addDays(today(), 30) && String(f.Ref1).startsWith('chro_employees_tb1:')).map((f) => ({ ...f, ...join(db, { EMPid1: Number(f.Ref1.split(':')[1]) }) })),
    probation: emps(db).filter((e) => e.Type1 === 'Probationary' && e.Probation1 && e.Probation1 <= addDays(today(), 30) && !['Exited', 'Pre-boarding'].includes(e.Status1)),
    noSuccessor: emps(db).filter((e) => Number(e.KeyRole1) && !e.SuccessorEMPid1 && e.Status1 !== 'Exited'),
    noItAck: emps(db).filter((e) => ['Pre-boarding', 'Onboarding', 'Active', 'On Leave'].includes(e.Status1) && !T(db, 'files_tb1').some((f) => f.Ref1 === 'chro_employees_tb1:' + e.EMPid1 && f.Kind1 === 'IT Acknowledgment')),
  }),
  'employees.get': (db, p) => {
    const e = empById(db, p.id); if (!e) throw new Error('EMPLOYEE NOT FOUND');
    const ref = 'chro_employees_tb1:' + e.EMPid1; const files = T(db, 'files_tb1').filter((f) => f.Ref1 === ref);
    return { ...e, ManagerName: empById(db, e.ManagerEMPid1)?.Unamefull1 || null, SuccessorName: empById(db, e.SuccessorEMPid1)?.Unamefull1 || null,
      reports: emps(db).filter((x) => x.ManagerEMPid1 === e.EMPid1 && x.Status1 !== 'Exited'), expiring: files.filter((f) => f.Expires1 && f.Expires1 <= addDays(today(), 30)),
      probationDue: e.Type1 === 'Probationary' && !!e.Probation1 && e.Probation1 <= addDays(today(), 30), hasItAck: files.some((f) => f.Kind1 === 'IT Acknowledgment'), hasManualAck: files.some((f) => f.Kind1 === 'Acknowledgment'),
      hasPrivate: T(db, 'chro_private_tb1').some((x) => x.EMPid1 === e.EMPid1), openTasks: tasksFor(db, ref).filter((t) => t.Status1 === 'Open'), caseCount: T(db, 'chro_cases_tb1').filter((c) => c.EMPid1 === e.EMPid1).length,
      extraPositions: e.Title1 === 'Accountant' ? [{ title: 'Collection Officer', since: today(), until: addDays(today(), 20), task: 9100, active: true }] : [],
      positionRequests: [], positionOptions: ['Billing Officer', 'Collection Officer', 'Commission Officer', 'Payroll Officer', 'Recruitment Specialist', 'Training Officer', 'QA Reviewer', 'Reporting Specialist'] };
  },
  'employees.pay': (db, p) => { const r = T(db, 'chro_private_tb1').find((x) => x.EMPid1 === Number(p.id)) || {}; return { MonthlyRate1: r.MonthlyRate1 ?? null, PayBasis1: r.PayBasis1 ?? null, PRVid1: r.PRVid1 ?? null, history: [] }; },
  'employees.reveal': () => ({ fields: { SSS1: 'NOT IN OFFLINE PREVIEW', PhilHealth1: null, PagIbig1: null, TIN1: null, Bank1: null, BankAcct1: null, Birth1: null, Address1: null, Emergency1: null }, seconds: 10 }),
  // ---------- recruitment ----------
  'hiring.notice': () => ({ text: 'KAM TEAM uses your application data only to assess you for this role. It is kept 1 year after the hiring decision, then disposed of by the DPO. Hiring is based on qualifications and conduct, never church membership or religious activity.' }),
  'hiring.reqs': (db, p) => {
    const st = p.Status1 || 'active';
    const rows = T(db, 'chro_requisitions_tb1').filter((r) => (st === 'active' ? ['Draft', 'Open', 'On Hold'].includes(r.Status1) : st === 'all' ? true : r.Status1 === st)).map((r) => {
      const c = T(db, 'chro_candidates_tb1').filter((x) => x.REQid1 === r.REQid1);
      return { ...r, ApproverName: userName(db, r.ApproveUid1), candidates: c.length, active: c.filter((x) => !['Rejected', 'Withdrew', 'Hired'].includes(x.Stage1)).length, daysOpen: r.Opened1 ? Math.round((new Date(r.Filled1 || today()) - new Date(r.Opened1)) / 864e5) : null };
    });
    return mockList(rows, { ...p, Status1: '' }, { search: ['Title1'], filters: { Division1: 'Division1' } });
  },
  'hiring.req': (db, p) => {
    const r = T(db, 'chro_requisitions_tb1').find((x) => x.REQid1 === Number(p.id)); if (!r) throw new Error('REQUISITION NOT FOUND');
    const b = empById(db, r.BackfillEMPid1);
    return { ...r, ApproverName: userName(db, r.ApproveUid1), CreatorName: userName(db, r.Uid1), BackfillName: b ? `${b.Code1} ${b.Unamefull1}` : null, candidates: T(db, 'chro_candidates_tb1').filter((c) => c.REQid1 === r.REQid1) };
  },
  'hiring.candidates': (db, p) => {
    const st = p.Stage1;
    const rows = T(db, 'chro_candidates_tb1').map((c) => { const r = T(db, 'chro_requisitions_tb1').find((x) => x.REQid1 === c.REQid1) || {}; return { ...c, ReqTitle: r.Title1, Division1: r.Division1, ReqStatus: r.Status1, disposeAfter: ['Rejected', 'Withdrew'].includes(c.Stage1) && c.StageOn1 ? addDays(c.StageOn1, 365) : null }; })
      .filter((c) => (!st ? true : st === 'active' ? ['Applied', 'Screen', 'Skills Test', 'Interview', 'Offer'].includes(c.Stage1) : st === 'retention' ? c.disposeAfter && c.disposeAfter <= today() : c.Stage1 === st));
    return mockList(rows.reverse(), { ...p, Stage1: '' }, { search: ['Name1', 'Email1'] });
  },
  'hiring.candidate': (db, p) => {
    const c = T(db, 'chro_candidates_tb1').find((x) => x.CANid1 === Number(p.id)); if (!c) throw new Error('CANDIDATE NOT FOUND');
    const r = T(db, 'chro_requisitions_tb1').find((x) => x.REQid1 === c.REQid1) || {};
    return { ...c, ReqTitle: r.Title1, Division1: r.Division1, ReqStatus: r.Status1, disposeAfter: ['Rejected', 'Withdrew'].includes(c.Stage1) && c.StageOn1 ? addDays(c.StageOn1, 365) : null };
  },
  // ---------- onboarding ----------
  'onboarding.board': (db) => emps(db).filter((e) => ['Pre-boarding', 'Onboarding', 'Offboarding'].includes(e.Status1) || (e.Status1 === 'Active' && e.Start1 >= addDays(today(), -90))).map((e) => {
    const t = tasksFor(db, 'chro_employees_tb1:' + e.EMPid1); const items = t.filter((x) => ['ONBOARD', 'OFFBOARD'].includes(x.Type1));
    const acc = (type) => { const x = t.filter((y) => y.Type1 === type).pop(); return x ? { Status1: x.Status1, late: String(x.Title1).includes('LATE NOTICE') ? 1 : 0, urgent: String(x.Title1).includes('URGENT') ? 1 : 0 } : null; };
    const days = Math.floor((new Date(today()) - new Date(e.Start1)) / 864e5);
    return { ...e, openItems: items.filter((x) => x.Status1 === 'Open').length, doneItems: items.filter((x) => x.Status1 === 'Done').length, lateItems: items.filter((x) => x.Status1 === 'Open' && x.Due1 < now()).length,
      accessGrant: acc('ACCESS_GRANT'), accessRevoke: acc('ACCESS_REVOKE'), itAck: T(db, 'files_tb1').some((f) => f.Ref1 === 'chro_employees_tb1:' + e.EMPid1 && f.Kind1 === 'IT Acknowledgment') ? 1 : 0,
      checkin: ['Active', 'Onboarding'].includes(e.Status1) ? (days >= 90 ? 90 : days >= 60 ? 60 : days >= 30 ? 30 : null) : null };
  }),
  'onboarding.checklist': (db, p, app) => {
    const e = empById(db, p.EMPid1); const ref = 'chro_employees_tb1:' + e.EMPid1;
    const kind = (t) => (/agreement|NDA/i.test(t.Title1) ? 'Contract' : /Government ID/i.test(t.Title1) ? 'Government ID' : /IT policy acknowledgment/i.test(t.Title1) ? 'IT Acknowledgment' : /Manual acknowledgment/i.test(t.Title1) ? 'Acknowledgment' : null);
    return { employee: e, tasks: tasksFor(db, ref, ['ONBOARD', 'OFFBOARD', 'ACCESS_GRANT', 'ACCESS_REVOKE', 'FINAL_PAY', 'COE']).map((t) => {
      const k = ['ONBOARD', 'OFFBOARD'].includes(t.Type1) ? kind(t) : null;
      return { ...t, DoneName: userName(db, t.DoneUid1), needsKind: k, hasFile: k ? T(db, 'files_tb1').some((f) => f.Ref1 === ref && f.Kind1 === k) : null, mine: t.AssignUid1 === app.me.Uid1 || t.AssignType1 === app.me.Utype1 ? 1 : 0 };
    }) };
  },
  'onboarding.training': (db) => T(db, 'files_tb1').filter((f) => f.Kind1 === 'Certificate' && String(f.Ref1).startsWith('chro_employees_tb1:')).map((f) => ({ ...f, ...join(db, { EMPid1: Number(f.Ref1.split(':')[1]) }) })),
  // ---------- workforce ----------
  'workforce.list': (db, p) => {
    const st = p.Status1 || 'Open';
    const rows = T(db, 'tasks_tb1').filter((t) => t.Type1 === 'WORKFORCE' && t.ToSys1 === 'chro' && (st === 'all' || t.Status1 === st)).map((t) => {
      const pr = T(db, 'coo_projects_tb1').find((x) => 'coo_projects_tb1:' + x.PRJid1 === t.Ref1) || {};
      return { ...t, PrjCode: pr.Code1, PrjName: pr.Name1, Package1: pr.Package1, PrjStart: pr.Start1, PrjStatus: pr.Status1, FromName: userName(db, t.Uid1), DoneName: userName(db, t.DoneUid1), proposals: T(db, 'notes_tb1').filter((n) => n.Ref1 === 'tasks_tb1:' + t.TSKid1 && String(n.Body1).startsWith('PROPOSED:')).length };
    }).reverse();
    return mockList(rows, { ...p, Status1: '' });
  },
  'workforce.get': (db, p) => {
    const t = T(db, 'tasks_tb1').find((x) => x.TSKid1 === Number(p.id));
    const pr = T(db, 'coo_projects_tb1').find((x) => 'coo_projects_tb1:' + x.PRJid1 === t.Ref1);
    const div = (String(t.Note1 || '').match(/\b(SEARCH|DIGMKT|BIZSYS|SOFTWARE|INTSYS|TECHSUP|OPS|GROWTH|FIN|HR|EXEC)\b/) || [])[1] || null;
    return { task: t, project: pr ? { ...pr, PmName: userName(db, pr.PmUid1), PackageName: T(db, 'cgo_services_tb1').find((s) => s.Code1 === pr.Package1)?.Name1 } : null, division: div, availability: availability(db, div),
      proposals: T(db, 'notes_tb1').filter((n) => n.Ref1 === 'tasks_tb1:' + t.TSKid1 && String(n.Body1).startsWith('PROPOSED:')).map((n) => ({ ...n, Author: userName(db, n.Uid1), EMPids: ((n.Body1.match(/\[EMP:([\d,]+)\]/) || [])[1] || '').split(',').filter(Boolean).map(Number) })) };
  },
  'workforce.availability': (db, p) => availability(db, p.Division1 || null),
  // ---------- performance ----------
  'performance.list': (db, p, app) => { const sc = scope(db, app); return mockList(T(db, 'chro_reviews_tb1').filter((r) => inScope(sc, r.EMPid1)).map((r) => ({ ...join(db, r), ReviewerName: userName(db, r.Uid1) })).reverse(), p, { search: ['Unamefull1', 'Code1'], filters: { Type1: 'Type1', Status1: 'Status1' } }); },
  'performance.get': (db, p) => { const r = T(db, 'chro_reviews_tb1').find((x) => x.REVid1 === Number(p.id)); return { ...join(db, r), ReviewerName: userName(db, r.Uid1) }; },
  'performance.autofill': (db, p) => autofill(db, p.EMPid1, p.Start1, p.End1),
  'performance.mine': (db, p, app) => { const e = myEmp(db, app); return T(db, 'chro_reviews_tb1').filter((r) => r.EMPid1 === e?.EMPid1 && r.Status1 !== 'Draft').map((r) => ({ ...r, ReviewerName: userName(db, r.Uid1) })).reverse(); },
  'performance.enps_status': (db, p, app) => { const o = (db.settings_tb1 || []).find((s) => s.Key1 === 'chro.enps.open')?.Value1 || null; return { open: o, answered: !!o && myEmp(db, app)?.EnpsLast1 === o }; },
  'performance.enps': (db) => {
    const per = [...new Set(T(db, 'chro_enps_tb1').map((x) => x.Period1))].sort().reverse().slice(0, 8);
    return { open: null, periods: per.map((pp) => {
      const rows = T(db, 'chro_enps_tb1').filter((x) => x.Period1 === pp); const by = {}; for (const r of rows) (by[r.Division1] ||= []).push(Number(r.Score1));
      return { Period1: pp, n: rows.length, score: rows.length >= 5 ? enpsScore(rows.map((r) => Number(r.Score1))) : null,
        divisions: Object.entries(by).map(([d, s]) => (s.length >= 5 ? { Division1: d, n: s.length, score: enpsScore(s) } : { Division1: d, n: null, score: null, hidden: 1 })),
        comments: rows.length >= 5 ? rows.map((r) => r.Comment1).filter(Boolean).sort(() => Math.random() - 0.5).slice(0, 20) : [] };
    }) };
  },
  // ---------- cases ----------
  'cases.stages': (db) => ({ stages: STAGES, policyApproved: (db.settings_tb1 || []).find((s) => s.Key1 === 'chro.policy_approved')?.Value1 === '1' }),
  'cases.list': (db, p, app) => {
    const me = myEmp(db, app); const team = new Set(T(db, 'chro_employees_tb1').filter((e) => me && e.ManagerEMPid1 === me.EMPid1).map((e) => e.EMPid1));
    const st = p.Status1 || 'open';
    const rows = T(db, 'chro_cases_tb1').filter((c) => c.EMPid1 !== me?.EMPid1 && !(c.Type1 !== 'Discipline' && team.has(c.EMPid1)) && (st === 'open' ? c.Status1 !== 'Closed' : st === 'all' ? true : c.Status1 === st))
      .map(({ Allegation1, Decision1, ...c }) => join(db, c)).reverse();
    return { ...mockList(rows, { ...p, Status1: '' }, { filters: { Type1: 'Type1' } }), policyApproved: false };
  },
  'cases.get': (db, p) => {
    const c = T(db, 'chro_cases_tb1').find((x) => x.CASid1 === Number(p.id)); const e = empById(db, c.EMPid1);
    return { ...c, Code1: e.Code1, Title1: e.Title1, Division1: e.Division1, EmpStatus1: e.Status1, Unamefull1: e.Unamefull1, OpenedBy: userName(db, c.Uid1), DecidedBy: userName(db, c.DecideUid1),
      files: T(db, 'files_tb1').filter((f) => f.Ref1 === 'chro_cases_tb1:' + c.CASid1).length, minResponse: c.Notice1 ? addDays(c.Notice1, 5) : null,
      responseOverdue: c.Status1 === 'Notice Served' && c.Response1 < today(), policyApproved: false, priorCases: T(db, 'chro_cases_tb1').filter((x) => x.EMPid1 === c.EMPid1 && x.CASid1 !== c.CASid1) };
  },
  // ---------- separation ----------
  'separation.list': (db, p) => emps(db).filter((e) => e.Status1 === 'Offboarding' || (e.Exit1 && e.Exit1.startsWith(String(p.year || new Date().getFullYear())))).map((e) => {
    const t = tasksFor(db, 'chro_employees_tb1:' + e.EMPid1); const last = (ty) => { const x = t.filter((y) => y.Type1 === ty).pop(); return x ? { TSKid1: x.TSKid1, Status1: x.Status1, Due1: x.Due1, urgent: String(x.Title1).includes('URGENT') ? 1 : 0, late: 0 } : null; };
    return { ...e, revoke1: last('ACCESS_REVOKE'), finalpay1: last('FINAL_PAY'), openItems: t.filter((x) => x.Type1 === 'OFFBOARD' && x.Status1 === 'Open').length };
  }),
  'separation.coe': (db) => T(db, 'tasks_tb1').filter((t) => t.Type1 === 'COE').map((t) => { const e = empById(db, Number(String(t.Ref1).split(':')[1])) || {}; return { ...t, FromName: userName(db, t.Uid1), EMPid1: e.EMPid1, Code1: e.Code1, EmpName: e.Unamefull1 }; }),
  // ---------- payroll / plan ----------
  'payroll.summary': (db, p) => {
    const [f, t] = bounds(p.period); const rows = summary(db, f, t);
    return { period: p.period, from: f, to: t > today() ? today() : t, rows,
      pendingLeave: T(db, 'chro_leave_tb1').filter((l) => l.Status1 === 'Requested' && l.Start1 <= t && l.End1 >= f).map((l) => join(db, l)),
      discrepancies: rows.filter((r) => r.missing.length || r.noClockOut.length).length,
      joiners: emps(db).filter((e) => e.Start1 >= f && e.Start1 <= t), leavers: emps(db).filter((e) => e.Exit1 && e.Exit1 >= f && e.Exit1 <= t),
      task: T(db, 'tasks_tb1').filter((x) => x.Type1 === 'PAYROLL' && x.Ref1 === 'period:' + p.period).pop() || null, overtimeLimit: '45' };
  },
  'plan.grid': (db, p, app) => {
    const start = new Date(); start.setUTCDate(1); start.setUTCMonth(start.getUTCMonth() - 2);
    const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(start); d.setUTCMonth(d.getUTCMonth() + i); return d.toISOString().slice(0, 7); });
    const divisions = ['SEARCH', 'DIGMKT', 'BIZSYS', 'SOFTWARE', 'INTSYS', 'TECHSUP', 'OPS', 'GROWTH', 'FIN', 'HR', 'EXEC'];
    const plan = {}; for (const r of T(db, 'chro_plan_tb1')) if (months.includes(r.Period1)) (plan[r.Division1] ||= {})[r.Period1] = Number(r.Planned1);
    const actual = {}; for (const d of divisions) { actual[d] = {}; for (const m of months) { const at = bounds(m)[1] > today() ? today() : bounds(m)[1]; actual[d][m] = m > today().slice(0, 7) ? null : T(db, 'chro_employees_tb1').filter((e) => e.Division1 === d && e.Type1 !== 'Contractor' && e.Start1 <= at && (!e.Exit1 || e.Exit1 > at)).length; } }
    return { months, divisions, plan, actual, canEdit: app.can('chro.plan.manage') };
  },
};
