// Sample world part 4: CHRO people data (leave, attendance, hiring, reviews, cases, eNPS, plan, checklists).
// No religious or spiritual data anywhere. Government IDs / bank / address are NOT seeded (encrypted fields;
// tools/seed-secrets.php can fill clearly fake values with the install's key).
import { T, ins, task, note, file, ri, pick, chance, pad, addDays, addDaysT, addMonths, TODAY, NOW, MONTHS, uidOf, weekdaysBetween, isWeekday, monday, DELIVERY } from './world.mjs';

// USD per month, Philippine remote staff (sample levels only)
const RATE = { EXEC: [2200, 3200], FIN: [520, 900], HR: [480, 820], GROWTH: [520, 950], OPS: [520, 1000], TECHSUP: [560, 1000], SEARCH: [460, 850], DIGMKT: [430, 800], BIZSYS: [560, 1000], SOFTWARE: [700, 1400], INTSYS: [650, 1300] };
const CAND_FIRST = ['Aira', 'Bryan', 'Chloe', 'Diego', 'Elaine', 'Franco', 'Grace', 'Harold', 'Iris', 'Jules', 'Karla', 'Leo', 'Mara', 'Neil', 'Opal', 'Paulo', 'Queenie', 'Ramon', 'Sheila', 'Teo'];
const CAND_LAST = ['Abad', 'Bernal', 'Cabral', 'Diaz', 'Estrada', 'Fajardo', 'Galang', 'Herrera', 'Ignacio', 'Jimenez'];

export function buildPeopleOps() {
  const hrMgr = uidOf('HR Manager'); const chro = uidOf('Chief Human Resources Officer'); const rec = uidOf('Recruitment Specialist'); const er = uidOf('Employee Relations Officer');
  const pmo = uidOf('Performance Management Officer'); const trn = uidOf('Training Officer'); const wfp = uidOf('Workforce Planner');
  const emp = T.chro_employees_tb1;
  const empUid = (e) => e.AccountUid1;

  // ---------------- private rows (rate only; text fields encrypted -> not seeded) ----------------
  for (const e of emp) {
    const [lo, hi] = RATE[e.Division1]; const rate = Math.round((lo + (hi - lo) * (e.KeyRole1 ? 0.8 : 0.35 + (e.EMPid1 % 5) * 0.1)) / 10) * 10;
    ins('chro_private_tb1', { Uid1: hrMgr, EMPid1: e.EMPid1, SSS1: null, PhilHealth1: null, PagIbig1: null, TIN1: null, Bank1: null, BankAcct1: null, Address1: null, Emergency1: null, Birth1: null,
      MonthlyRate1: rate.toFixed(2), PayBasis1: 'Monthly', PRVdate1: e.EMPdate1 });
  }

  // ---------------- leave (May..Jan) ----------------
  const active = emp.filter((e) => ['Active', 'Offboarding', 'On Leave'].includes(e.Status1));
  active.forEach((e, k) => {
    const n = 1 + (k % 3);
    for (let j = 0; j < n; j++) {
      const start0 = addDays('2026-05-11', ((k * 37 + j * 61) % 200));
      let start = start0; while (!isWeekday(start)) start = addDays(start, 1);
      if (start < e.Start1) continue;
      const len = j === 0 ? ri(1, 4) : 1; let end = start; for (let x = 1; x < len; x++) { end = addDays(end, 1); while (!isWeekday(end)) end = addDays(end, 1); }
      const type = j === 1 ? 'Sick' : j === 2 ? 'Emergency' : 'Vacation';
      const days = weekdaysBetween(start, end).length;
      ins('chro_leave_tb1', { Uid1: empUid(e), EMPid1: e.EMPid1, Type1: type, Start1: start, End1: end, Hours1: (days * 8).toFixed(2), Status1: start > TODAY ? 'Requested' : 'Approved',
        ApproveUid1: start > TODAY ? null : (T.chro_employees_tb1.find((m) => m.EMPid1 === e.ManagerEMPid1)?.AccountUid1 ?? hrMgr), LVEdate1: addDaysT(start, -ri(3, 14)) });
    }
  });
  // two upcoming requests needing approval + one rejected
  const req1 = active[10]; const req2 = active[22];
  ins('chro_leave_tb1', { Uid1: empUid(req1), EMPid1: req1.EMPid1, Type1: 'Vacation', Start1: '2026-12-21', End1: '2026-12-23', Hours1: '24.00', Status1: 'Requested', ApproveUid1: null, LVEdate1: '2026-12-04 10:00:00' });
  ins('chro_leave_tb1', { Uid1: empUid(req2), EMPid1: req2.EMPid1, Type1: 'Vacation', Start1: '2026-12-28', End1: '2026-12-31', Hours1: '32.00', Status1: 'Requested', ApproveUid1: null, LVEdate1: '2026-12-06 10:00:00' });
  ins('chro_leave_tb1', { Uid1: empUid(active[30]), EMPid1: active[30].EMPid1, Type1: 'Vacation', Start1: '2026-11-23', End1: '2026-11-27', Hours1: '40.00', Status1: 'Rejected', ApproveUid1: hrMgr, LVEdate1: '2026-11-10 10:00:00' });

  // ---------------- attendance: last 3 months (2026-09-07 .. yesterday) ----------------
  const leaveDays = new Map();
  for (const l of T.chro_leave_tb1.filter((x) => x.Status1 === 'Approved')) for (const dd of weekdaysBetween(l.Start1, l.End1)) leaveDays.set(l.EMPid1 + ':' + dd, l.Type1);
  const habitualLate = new Set([active[5].EMPid1, active[17].EMPid1]); const absentee = active[26].EMPid1;
  for (const e of emp.filter((x) => ['Active', 'Offboarding', 'Onboarding'].includes(x.Status1) || (x.Exit1 && x.Exit1 >= '2026-09-07'))) {
    const from = e.Start1 > '2026-09-07' ? e.Start1 : '2026-09-07'; const to = e.Exit1 && e.Exit1 < TODAY ? e.Exit1 : addDays(TODAY, -1);
    for (const day of weekdaysBetween(from, to)) {
      // night shift 21:00 -> 06:00 (US hours)
      const lt = leaveDays.get(e.EMPid1 + ':' + day);
      if (lt) { ins('chro_attendance_tb1', { Uid1: hrMgr, EMPid1: e.EMPid1, Work1: day, In1: null, Out1: null, Hours1: '0.00', LateMin1: 0, Status1: 'Leave', Notes1: lt + ' leave (approved)', ATTdate1: day + ' 21:00:00' }); continue; }
      let status = 'Present'; let late = 0;
      if (habitualLate.has(e.EMPid1) && chance(0.35)) { status = 'Late'; late = ri(10, 45); } else if (chance(0.04)) { status = 'Late'; late = ri(5, 20); }
      if (e.EMPid1 === absentee && chance(0.08)) status = 'Absent';
      if (chance(0.006)) status = 'Half Day';
      if (status === 'Absent') { ins('chro_attendance_tb1', { Uid1: hrMgr, EMPid1: e.EMPid1, Work1: day, In1: null, Out1: null, Hours1: '0.00', LateMin1: 0, Status1: 'Absent', Notes1: 'No clock-in; no leave filed', ATTdate1: addDaysT(day, 1, '07:00:00') }); continue; }
      const inT = addDaysT(day, 0, '21:' + pad(Math.min(59, late + ri(0, 4))) + ':00');
      const hrs = status === 'Half Day' ? 4 : 9; const outT = addDaysT(day, 1, pad((6 + (status === 'Half Day' ? -5 : 0) + 24) % 24) + ':' + pad(ri(0, 15)) + ':00');
      ins('chro_attendance_tb1', { Uid1: empUid(e), EMPid1: e.EMPid1, Work1: day, In1: inT, Out1: outT, Hours1: (hrs - 1).toFixed(2), LateMin1: late, Status1: status, Notes1: status === 'Half Day' ? 'Power outage (approved half day)' : null, ATTdate1: inT });
    }
  }
  // overtime case: the SOFTWARE division (matches the 3-week >92 % utilization) - two people > 45 h/week
  for (const e of emp.filter((x) => x.Division1 === 'SOFTWARE' && x.Status1 === 'Active').slice(1, 3)) {
    for (const a of T.chro_attendance_tb1.filter((x) => x.EMPid1 === e.EMPid1 && x.Work1 >= addDays(monday(TODAY), -21) && x.Status1 !== 'Leave')) { a.Hours1 = '10.00'; a.Out1 = addDaysT(a.Work1, 1, '08:10:00'); }
  }

  // ---------------- headcount plan (2026-05 .. 2027-03) ----------------
  const divs = [...new Set(emp.map((e) => e.Division1))];
  const plannedFor = (div, per) => {
    const actual = emp.filter((e) => e.Division1 === div && e.Start1 <= per + '-28' && (!e.Exit1 || e.Exit1 >= per + '-01') && e.Status1 !== 'Pre-boarding').length;
    const bump = (div === 'SOFTWARE' && per >= '2026-11') ? 1 : (div === 'DIGMKT' && per >= '2026-12') ? 1 : (div === 'SEARCH' && per >= '2026-10') ? 1 : 0;
    return Math.max(1, actual + bump);
  };
  for (const per of [...MONTHS, '2027-01', '2027-02', '2027-03']) for (const div of divs) ins('chro_plan_tb1', { Uid1: wfp, Period1: per, Division1: div, Planned1: plannedFor(div, per > '2026-12' ? '2026-12' : per) + (per > '2026-12' && ['SOFTWARE', 'BIZSYS'].includes(div) ? 1 : 0), HCPdate1: '2026-04-28 10:00:00' });

  // ---------------- requisitions (6) + candidates (40) ----------------
  const exited = emp.filter((e) => e.Status1 === 'Exited');
  const reqs = [
    { Title1: 'SEO Specialist', Division1: 'SEARCH', Reason1: 'Backfill', BackfillEMPid1: exited[0].EMPid1, Opened1: '2026-03-16', TargetStart1: '2026-05-04', Filled1: '2026-04-22', Status1: 'Filled' },
    { Title1: 'Graphic Designer', Division1: 'DIGMKT', Reason1: 'Backfill', BackfillEMPid1: exited[1].EMPid1, Opened1: '2026-07-01', TargetStart1: '2026-08-17', Filled1: '2026-08-05', Status1: 'Filled' },
    { Title1: 'Frontend Developer', Division1: 'SOFTWARE', Reason1: 'New', BackfillEMPid1: null, Opened1: '2026-10-05', TargetStart1: '2026-12-14', Filled1: '2026-11-18', Status1: 'Filled' },
    { Title1: 'Ads Specialist', Division1: 'DIGMKT', Reason1: 'New', BackfillEMPid1: null, Opened1: '2026-10-12', TargetStart1: '2026-12-10', Filled1: '2026-11-20', Status1: 'Filled' },
    { Title1: 'Content Writer', Division1: 'SEARCH', Reason1: 'Backfill', BackfillEMPid1: exited[3].EMPid1, Opened1: '2026-11-02', TargetStart1: '2027-01-05', Filled1: null, Status1: 'Open' },
    { Title1: 'Backend Developer', Division1: 'SOFTWARE', Reason1: 'New', BackfillEMPid1: null, Opened1: null, TargetStart1: '2027-02-01', Filled1: null, Status1: 'Draft' },
  ].map((r) => ins('chro_requisitions_tb1', { Uid1: rec, ...r, ApproveUid1: r.Status1 === 'Draft' ? null : chro, REQdate1: (r.Opened1 || '2026-12-02') + ' 10:00:00' }));
  // Draft one waits for CHRO approval -> an ISSUE-like approval in queue (handled by chro.hiring.approve in UI)
  const hiredMap = { 0: exited.length ? null : null };
  const newHires = emp.filter((e) => ['Pre-boarding', 'Onboarding'].includes(e.Status1));
  let cn = 0;
  const cand = (req, stage, extra = {}) => {
    const f = CAND_FIRST[cn % CAND_FIRST.length]; const l = CAND_LAST[(cn * 3) % CAND_LAST.length]; cn++;
    return ins('chro_candidates_tb1', { Uid1: rec, REQid1: req.REQid1, Name1: `${f} ${l}`, Email1: `${f}.${l}${cn}@mail.example`.toLowerCase(), Phone1: '+63 900 000 ' + pad(cn, 4), Source1: pick(['Job Board', 'Referral', 'LinkedIn', 'Website']),
      Stage1: stage, StageOn1: extra.StageOn1 || addDays(req.Opened1 || '2026-12-02', ri(3, 30)), Rating1: ['Applied'].includes(stage) ? null : ri(2, 5), Notes1: stage === 'Rejected' ? 'Skills test below the bar for the role.' : null,
      OfferRate1: null, OfferStart1: null, OfferStatus1: null, OfferSent1: null, OfferDecided1: null, EMPid1: null, CANdate1: (req.Opened1 || '2026-12-02') + ' 12:00:00', ...extra });
  };
  reqs.forEach((req, i) => {
    if (req.Status1 === 'Draft') return;
    const n = i === 4 ? 10 : 6;
    for (let k = 0; k < n; k++) {
      if (req.Status1 === 'Filled') {
        if (k === 0) { // hired
          const hire = i === 2 ? newHires.find((e) => e.Title1 === 'Frontend Developer') : i === 3 ? newHires.find((e) => e.Title1 === 'Ads Specialist') : i === 0 ? newHires.find((e) => e.Title1 === 'SEO Specialist') : null;
          cand(req, 'Hired', { StageOn1: req.Filled1, OfferRate1: '1200.00', OfferStart1: req.TargetStart1, OfferStatus1: 'Accepted', OfferSent1: addDays(req.Filled1, -4), OfferDecided1: req.Filled1, EMPid1: hire ? hire.EMPid1 : null });
        } else if (k === 1 && i === 1) cand(req, 'Rejected', { OfferRate1: '1100.00', OfferStart1: req.TargetStart1, OfferStatus1: 'Declined', OfferSent1: addDays(req.Filled1, -10), OfferDecided1: addDays(req.Filled1, -7), Notes1: 'Declined offer: accepted a counter-offer.' });
        else cand(req, pick(['Rejected', 'Rejected', 'Withdrew']));
      } else {
        const stages = ['Applied', 'Applied', 'Screen', 'Screen', 'Skills Test', 'Interview', 'Interview', 'Offer', 'Rejected', 'Withdrew'];
        const st = stages[k]; const extra = st === 'Offer' ? { OfferRate1: '1000.00', OfferStart1: '2027-01-05', OfferStatus1: 'Sent', OfferSent1: '2026-12-04', StageOn1: '2026-12-04' } : {};
        if (st === 'Applied' && k === 0) extra.StageOn1 = '2026-11-10'; // stuck > 14 days
        cand(req, st, extra);
      }
    }
  });
  // a 2025 requisition cancelled before hiring: its unsuccessful applications are now past the 1-year
  // retention rule (KT-IT-004 §4) and are the subject of the DPO's disposal proposal DSP-2026-002
  const oldReq = ins('chro_requisitions_tb1', { Uid1: rec, Title1: 'Virtual Assistant', Division1: 'OPS', Reason1: 'New', BackfillEMPid1: null, ApproveUid1: chro,
    Opened1: '2025-09-08', TargetStart1: '2025-10-20', Filled1: null, Status1: 'Cancelled', REQdate1: '2025-09-08 10:00:00' });
  [['Rejected', '2025-09-26'], ['Rejected', '2025-10-03'], ['Withdrew', '2025-09-30'], ['Rejected', '2025-10-10']].forEach(([st, on]) => cand(oldReq, st, { StageOn1: on }));
  // extra pool to reach 40
  while (T.chro_candidates_tb1.length < 40) cand(reqs[4], pick(['Applied', 'Screen', 'Rejected']));

  // ---------------- reviews (2026-Q3 all, 2026-Q4 in progress) + 1 PIP ----------------
  for (const e of active.filter((x) => x.Title1 !== 'Chief Executive Officer')) {
    const mgr = emp.find((m) => m.EMPid1 === e.ManagerEMPid1); if (!mgr) continue;
    if (e.Start1 <= '2026-07-01') ins('chro_reviews_tb1', { Uid1: mgr.AccountUid1, EMPid1: e.EMPid1, Type1: 'Review', Cycle1: '2026-Q3', Rating1: e.HighPerf1 ? 5 : ri(3, 4), Goals1: 'Deliver assigned tasks on time with evidence; zero repeat QA defects.',
      Strengths1: 'Clear task records; reliable on deadlines.', Improve1: 'Raise blockers earlier.', Start1: '2026-07-01', End1: '2026-09-30', Status1: 'Acknowledged', REVdate1: '2026-10-08 10:00:00' });
    if (e.EMPid1 % 3 === 0 && e.Start1 <= '2026-10-01') ins('chro_reviews_tb1', { Uid1: mgr.AccountUid1, EMPid1: e.EMPid1, Type1: 'Review', Cycle1: '2026-Q4', Rating1: null, Goals1: 'Q4 goals set.', Strengths1: null, Improve1: null, Start1: '2026-10-01', End1: '2026-12-31', Status1: 'Draft', REVdate1: '2026-12-01 10:00:00' });
  }
  const pipEmp = active.find((e) => e.Title1 === 'Social Media Manager') || active[40];
  const pipMgr = emp.find((m) => m.EMPid1 === pipEmp.ManagerEMPid1);
  T.chro_reviews_tb1.filter((r) => r.EMPid1 === pipEmp.EMPid1 && r.Cycle1 === '2026-Q3').forEach((r) => { r.Rating1 = 2; r.Improve1 = '3 deliverables failed QA twice; 2 missed deadlines.'; });
  ins('chro_reviews_tb1', { Uid1: pipMgr.AccountUid1, EMPid1: pipEmp.EMPid1, Type1: 'PIP', Cycle1: '2026-Q4', Rating1: null, Goals1: '1) First-pass QA rate >= 80% on own deliverables. 2) Zero missed deadlines without a logged blocker. 3) Weekly check-in with the division manager.',
    Strengths1: 'Strong creative output; good client rapport.', Improve1: 'Self-QA against the checklist before submitting; flag blockers within 1 day.', Start1: '2026-11-16', End1: '2027-01-15', Status1: 'Active', REVdate1: '2026-11-16 10:00:00' });

  // ---------------- cases (2) ----------------
  const c1emp = active.find((e) => e.EMPid1 === absentee) || active[26];
  const case1 = ins('chro_cases_tb1', { Uid1: er, EMPid1: c1emp.EMPid1, Type1: 'Discipline', Stage1: 2, Incident1: '2026-11-17', Allegation1: 'Unexcused absences on 4 scheduled workdays in Oct-Nov 2026 without filing leave (Employee Manual: Attendance and Punctuality).',
    Notice1: '2026-12-03', Response1: '2026-12-08', Hearing1: null, Decision1: null, DecideUid1: null, Decided1: null, Status1: 'Notice Served', CASdate1: '2026-11-24 10:00:00' });
  file('chro', { Uid1: er, Ref1: `chro_cases_tb1:${case1.CASid1}`, Kind1: 'Other', Name1: 'First written notice (NTE) - served 2026-12-03', Class1: 'Restricted', FILdate1: '2026-12-03 10:00:00' });
  file('chro', { Uid1: er, Ref1: `chro_cases_tb1:${case1.CASid1}`, Kind1: 'Other', Name1: 'Proof of service - email read receipt', Class1: 'Restricted', FILdate1: '2026-12-03 10:30:00' });
  note('chro', { Uid1: er, Ref1: `chro_cases_tb1:${case1.CASid1}`, Type1: 'Timeline', Body1: 'NTE served by email with read receipt. Response due in at least 5 calendar days (2026-12-08). No decision before the response and a hearing if requested.', NOTdate1: '2026-12-03 10:35:00' });
  const c2emp = active[33];
  ins('chro_cases_tb1', { Uid1: er, EMPid1: c2emp.EMPid1, Type1: 'Grievance', Stage1: null, Incident1: '2026-11-25', Allegation1: 'Employee reports unequal distribution of night-shift weekend coverage in the division.', Notice1: null, Response1: null, Hearing1: null,
    Decision1: null, DecideUid1: null, Decided1: null, Status1: 'Investigating', CASdate1: '2026-11-26 10:00:00' });

  // ---------------- eNPS (anonymous; 3 periods) ----------------
  const comments = ['Clear tasks and good teammates.', 'Night shift is tiring; more rest-day flexibility would help.', 'Love the training sessions.', 'Too many tools to log into.', 'Managers listen.', null, null, null];
  for (const [per, shift] of [['2026-04', 0], ['2026-07', 1], ['2026-10', 2]]) {
    for (const e of emp.filter((x) => x.Start1 <= per + '-15' && (!x.Exit1 || x.Exit1 >= per + '-15'))) {
      if (chance(0.22)) continue; // response rate ~78 %
      const base = e.Division1 === 'SOFTWARE' && per === '2026-10' ? 6 : 8;
      const score = Math.max(0, Math.min(10, base + ri(-3, 2) + (shift === 2 && e.Division1 !== 'SOFTWARE' ? 1 : 0)));
      ins('chro_enps_tb1', { Period1: per, Division1: e.Division1, Score1: score, Comment1: pick(comments), ENPdate1: per + '-20 12:00:00' });
    }
  }

  // ---------------- onboarding / offboarding checklists + access tasks ----------------
  // every current employee signed the IT policies (KT-IT-001 to 004) when they joined (activation needs it)
  for (const e of active) file('chro', { Uid1: hrMgr, Ref1: `chro_employees_tb1:${e.EMPid1}`, Kind1: 'IT Acknowledgment', Name1: `${e.Code1} IT policy acknowledgment KT-IT-001 to KT-IT-004 (signed)`, Class1: 'Confidential', FILdate1: (e.Start1 < '2026-01-05' ? '2026-01-05' : e.Start1) + ' 10:00:00' });
  const ONB = T.settings_tb1.find((s) => s.Key1 === 'chro.checklist.onboard'); const OFF = T.settings_tb1.find((s) => s.Key1 === 'chro.checklist.offboard');
  for (const e of newHires) {
    JSON.parse(ONB.Value1).forEach((it, k) => {
      const done = e.Status1 === 'Onboarding' ? k < 7 : k < 2;
      task('chro', { Uid1: hrMgr, Type1: 'ONBOARD', ToSys1: 'chro', Ref1: `chro_employees_tb1:${e.EMPid1}`, Title1: `ONBOARD // ${e.Code1} ${e.Title1}: ${it.title}`, AssignType1: it.role,
        Due1: addDaysT(e.Start1, it.role === 'HR' ? -1 : 5, '18:00:00'), Status1: done ? 'Done' : 'Open', DoneUid1: done ? hrMgr : null, Done1: done ? addDaysT(e.Start1, -3, '15:00:00') : null, TSKdate1: '2026-11-20 10:00:00' });
    });
    const u = T.users_tb1.find((x) => x.Uid1 === e.AccountUid1);
    task('chro', { Uid1: hrMgr, Type1: 'ACCESS_GRANT', ToSys1: 'cto', Ref1: `chro_employees_tb1:${e.EMPid1}`, Title1: `ACCESS GRANT // ${e.Code1} ${e.Title1} (${e.Division1}) starts ${e.Start1}`, AssignType1: 'CTO',
      Due1: addDaysT(e.Start1, 0, '08:00:00'), Status1: e.Status1 === 'Onboarding' ? 'Done' : 'Open', Note1: `Role ${u.Utype1}; position preset ${e.Title1}; ERP + division tools only (least privilege).`,
      DoneUid1: e.Status1 === 'Onboarding' ? uidOf('System Administrator') : null, Done1: e.Status1 === 'Onboarding' ? addDaysT(e.Start1, -1, '14:00:00') : null, TSKdate1: '2026-11-20 10:05:00' });
    if (e.Title1 !== 'Frontend Developer') file('chro', { Uid1: hrMgr, Ref1: `chro_employees_tb1:${e.EMPid1}`, Kind1: 'IT Acknowledgment', Name1: `${e.Code1} IT policy acknowledgment KT-IT-001 to KT-IT-004 (signed)`, Class1: 'Confidential', FILdate1: '2026-11-24 10:00:00' });
    file('chro', { Uid1: hrMgr, Ref1: `chro_employees_tb1:${e.EMPid1}`, Kind1: 'Contract', Name1: `${e.Code1} Employment agreement + NDA (signed)`, Class1: 'Restricted', FILdate1: '2026-11-21 10:00:00' });
    // the documents behind the checklist items already Done (government IDs are Restricted)
    file('chro', { Uid1: hrMgr, Ref1: `chro_employees_tb1:${e.EMPid1}`, Kind1: 'Government ID', Name1: `${e.Code1} Government IDs (SSS, PhilHealth, Pag-IBIG, TIN)`, Class1: 'Restricted', FILdate1: '2026-11-22 10:00:00' });
    if (e.Status1 === 'Onboarding') file('chro', { Uid1: hrMgr, Ref1: `chro_employees_tb1:${e.EMPid1}`, Kind1: 'Acknowledgment', Name1: `${e.Code1} Employee Manual acknowledgment (signed)`, Class1: 'Confidential', FILdate1: '2026-11-24 10:00:00' });
  }
  // offboarding (Video Editor leaving 2026-12-11)
  const off = emp.find((e) => e.Status1 === 'Offboarding');
  JSON.parse(OFF.Value1).forEach((it, k) => task('chro', { Uid1: hrMgr, Type1: 'OFFBOARD', ToSys1: 'chro', Ref1: `chro_employees_tb1:${off.EMPid1}`, Title1: `OFFBOARD // ${off.Code1} ${off.Title1}: ${it.title}`, AssignType1: it.role,
    Due1: addDaysT(off.Exit1, 0, '18:00:00'), Status1: k === 2 ? 'Done' : 'Open', DoneUid1: k === 2 ? hrMgr : null, Done1: k === 2 ? '2026-12-04 15:00:00' : null, TSKdate1: '2026-11-27 10:00:00' }));
  task('chro', { Uid1: hrMgr, Type1: 'ACCESS_REVOKE', ToSys1: 'cto', Ref1: `chro_employees_tb1:${off.EMPid1}`, Title1: `ACCESS REVOKE // ${off.Code1} ${off.Title1}: last day ${off.Exit1}`, AssignType1: 'CTO',
    Due1: addDaysT(off.Exit1, 0, '18:00:00'), Note1: 'Planned exit: disable accounts at the end of the last working day, end vault access, rotate every vault secret the person could reveal, collect the laptop and devices (IT wipes them), preserve records.', TSKdate1: '2026-11-27 10:05:00' });
  task('chro', { Uid1: hrMgr, Type1: 'FINAL_PAY', ToSys1: 'cfo', Ref1: `chro_employees_tb1:${off.EMPid1}`, Title1: `FINAL PAY // ${off.Code1} ${off.Title1}: exit ${off.Exit1}`, AssignType1: 'CFO',
    Due1: addDaysT(off.Exit1, 30, '18:00:00'), Note1: 'HR will send verified inputs (last salary, pro-rated 13th month, unused leave conversion). No waiver, religious reconciliation or payment is a condition of release.', TSKdate1: '2026-11-27 10:06:00' });
  // FINAL_PAY: exit 2026-10-30 (Content Writer) -> due 30 days -> overdue
  const cw = exited.find((e) => e.Exit1 === '2026-10-30');
  task('chro', { Uid1: hrMgr, Type1: 'FINAL_PAY', ToSys1: 'cfo', Ref1: `chro_employees_tb1:${cw.EMPid1}`, Title1: `FINAL PAY // ${cw.Code1} ${cw.Title1} exited 2026-10-30`, AssignType1: 'CFO',
    Due1: '2026-11-29 18:00:00', Note1: 'HR-verified: last salary, pro-rated 13th month, unused leave conversion. Clearance signed.', TSKdate1: '2026-10-30 16:00:00' });
  for (const e of exited.filter((x) => x.Exit1 < '2026-10-30')) {
    task('chro', { Uid1: hrMgr, Type1: 'FINAL_PAY', ToSys1: 'cfo', Ref1: `chro_employees_tb1:${e.EMPid1}`, Title1: `FINAL PAY // ${e.Code1} ${e.Title1} exited ${e.Exit1}`, AssignType1: 'CFO', Due1: addDaysT(e.Exit1, 30, '18:00:00'), Status1: 'Done',
      DoneUid1: uidOf('Chief Financial Officer'), Done1: addDaysT(e.Exit1, 21, '15:00:00'), TSKdate1: e.Exit1 + ' 16:00:00' });
    task('chro', { Uid1: hrMgr, Type1: 'ACCESS_REVOKE', ToSys1: 'cto', Ref1: `chro_employees_tb1:${e.EMPid1}`, Title1: `ACCESS REVOKE // ${e.Code1} ${e.Title1}`, AssignType1: 'CTO', Due1: addDaysT(e.Exit1, 0, '18:00:00'), Status1: 'Done',
      DoneUid1: uidOf('System Administrator'), Done1: addDaysT(e.Exit1, 0, '19:00:00'), TSKdate1: e.Exit1 + ' 10:00:00' });
  }
  // PAYROLL inputs per month (HR verified -> CFO)
  for (const per of MONTHS.slice(0, 7)) {
    const cur = per === '2026-11';
    task('chro', { Uid1: uidOf('HR Manager'), Type1: 'PAYROLL', ToSys1: 'cfo', Ref1: `period:${per}`, Title1: `PAYROLL INPUTS // ${per} verified by HR`, AssignType1: 'CFO', Due1: addDaysT(per + '-28', 0, '18:00:00'),
      Status1: cur ? 'Open' : 'Done', Note1: 'Attendance, approved leave, overtime and new hires/exits verified by HR. Attendance summary attached. Inputs only: no deductions are sent from HR.', DoneUid1: cur ? null : uidOf('Chief Financial Officer'), Done1: cur ? null : addDaysT(per + '-29', 0, '12:00:00'), TSKdate1: per + '-25 10:00:00' });
    const pt = T.tasks_tb1[T.tasks_tb1.length - 1];
    file('chro', { Uid1: uidOf('HR Manager'), Ref1: `period:${per}`, Kind1: 'Report', Name1: `Attendance summary ${per} (HR-verified payroll inputs).csv`, Class1: 'Confidential', FILdate1: per + '-25 10:00:00' });
    // CFO side: the Payroll Officer's register on the task + the payroll expense rows tagged with the task
    if (!cur) file('cfo', { Uid1: uidOf('Payroll Officer'), Ref1: `tasks_tb1:${pt.TSKid1}`, Kind1: 'Payroll Register', Name1: `Payroll register ${per}.xlsx`, Class1: 'Confidential', FILdate1: per + '-27 15:00:00' });
    for (const e of T.cfo_expenses_tb1.filter((x) => x.Period1 === per && x.Category1.endsWith('Payroll'))) { e.Notes1 = `${e.Notes1} [TSK:${pt.TSKid1}]`; e.Uid1 = uidOf('Payroll Officer'); }
  }
  // COE request (due 3 days)
  const coeEmp = active[14];
  task('chro', { Uid1: coeEmp.AccountUid1, Type1: 'COE', ToSys1: 'chro', Ref1: `chro_employees_tb1:${coeEmp.EMPid1}`, Title1: `COE REQUEST // ${coeEmp.Code1}: bank loan application`, AssignType1: 'HR', Due1: '2026-12-09 18:00:00', TSKdate1: '2026-12-06 10:00:00' });
  // probation reminder note + training note
  const prob = emp.find((e) => e.Probation1 === addDays(TODAY, 18));
  if (prob) note('chro', { Uid1: pmo, Ref1: `chro_employees_tb1:${prob.EMPid1}`, Type1: 'Reminder', Body1: 'Probation ends in 18 days: regularization review with the division manager due before the end date.', Due1: addDays(TODAY, 7), NOTdate1: addDaysT(TODAY, -2) });
  note('chro', { Uid1: trn, Ref1: `chro_employees_tb1:${newHires[2].EMPid1}`, Type1: 'Comment', Body1: 'Week 1: completed SEO tooling training and privacy & security training; mentor assigned (professional mentoring only).', NOTdate1: '2026-12-05 17:00:00' });
  // WORKFORCE response note for the plan
  note('chro', { Uid1: wfp, Ref1: 'period:2026-12', Type1: 'Comment', Body1: 'Workforce plan: SOFTWARE above 92% utilization for 3 weeks -> Backend Developer requisition drafted (needs CHRO approval).', NOTdate1: '2026-12-03 10:00:00' });
}
