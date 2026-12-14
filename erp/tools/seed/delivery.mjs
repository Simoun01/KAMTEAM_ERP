// Sample world part 3: COO delivery (projects, task record, QA, defects, time, capacity, reports, tickets).
import { T, ins, task, note, file, audit, ri, pick, chance, pad, addDays, addDaysT, addMonths, monthEnd, money, TODAY, NOW, MONTHS, uidOf, activeIn, monday, isWeekday, weekdaysBetween, byTitle } from './world.mjs';
import { C } from './business.mjs';
import { WORKSTREAMS, QA_CHECKLISTS, CLIENT_ONBOARD } from './settings.mjs';

const BUDGET = { P01: 60, P02: 80, P03: 120, P04: 160, P05: 300, P06: 340 };
const DIV = { P01: 'SEARCH', P02: 'SEARCH', P03: 'BIZSYS', P04: 'DIGMKT', P05: 'SOFTWARE', P06: 'INTSYS' };
const DIVMGR = { SEARCH: 'SEO Manager', DIGMKT: 'Digital Marketing Manager', BIZSYS: 'Business Systems Manager', SOFTWARE: 'Software Development Manager', INTSYS: 'Integrated Systems Manager' };
export const P = { projects: [] };

const ACTIONS = {
  'Search Console & GA4': 'Verified Search Console property and linked GA4; 3 conversion events configured; screenshots saved as evidence',
  'Technical SEO audit': 'Crawled 214 URLs; logged 37 issues by severity in the audit sheet; audit PDF saved as evidence',
  'Keyword & competitor research': 'Mapped 120 keywords to 10 target pages and compared 4 competitors; research sheet saved as evidence',
  'On-page (up to 10 pages)': 'Updated titles and meta descriptions on ten pages; before/after URL list saved as evidence',
  'Sitemap/indexing/schema': 'Submitted XML sitemap, fixed 6 noindex pages, added LocalBusiness schema; validation screenshots saved',
  'Internal linking': 'Added 28 internal links across 10 pages per the link map; link map saved as evidence',
  'Final SEO report & handover': 'Delivered final SEO report and handover pack with access list; client walkthrough recorded',
  Automations: 'Built 6 workflows with triggers, conditions, failure branches and duplicate checks; test log saved as evidence',
  'CRM & pipelines': 'Configured 2 pipelines and 14 custom fields; created a test lead end to end; screenshots saved',
};
function actionFor(ws, n) { return ACTIONS[ws] || `${ws}: completed ${n} agreed items against the acceptance criteria; output link and screenshots saved as evidence`; }

export function buildDelivery() {
  const pms = [uidOf('Operations Manager'), uidOf('Project Manager', 0), uidOf('Project Manager', 1), uidOf('Project Manager', 2)];
  const csm = uidOf('Client Success Manager'); const qaOff = [uidOf('Quality Assurance Officer', 0), uidOf('Quality Assurance Officer', 1)]; const qaEng = uidOf('Software QA Engineer');
  const cos = uidOf('Client Onboarding Specialist'); const rep = uidOf('Reporting Specialist'); const coo = uidOf('Chief Operating Officer'); const am = [uidOf('Account Manager', 0), uidOf('Account Manager', 1)];
  let prjNo = 40;
  const live = C.contracts.filter((r) => ['live', 'churned'].includes(r.state));
  live.forEach((r, i) => {
    const pm = pms[i % 4]; const div = DIV[r.code]; const divMgr = uidOf(DIVMGR[div]);
    const actOn = r.activationTask.Done1.slice(0, 10);
    const status = r.state === 'churned' ? 'Closed' : r.prj;
    const start = actOn;
    const delivered = status === 'Recurring' || status === 'Closed' ? addDays(start, ri(45, 75)) : status === 'Handover' ? null : null;
    const prj = ins('coo_projects_tb1', { Uid1: coo, CTRid1: r.ctr.CTRid1, Code1: `PRJ-2026-${pad(prjNo++, 3)}`, Name1: `${r.client.Company1} — ${r.code}`, Package1: r.code, PmUid1: pm, DivUid1: divMgr,
      RecurringUid1: status === 'Onboarding' && i % 2 ? null : (status === 'Onboarding' ? csm : pick([csm, pm])), Onboarded1: status === 'Onboarding' ? null : addDaysT(start, 5, '17:00:00'),
      Kickoff1: status === 'Onboarding' ? null : addDays(start, 4), Start1: start, Due1: addDays(start, BUDGET[r.code] > 200 ? 120 : 60), Delivered1: delivered && delivered <= TODAY ? delivered : null,
      BudgetHrs1: money(BUDGET[r.code]), Status1: status, Health1: status === 'Active' ? pick(['G', 'G', 'A', 'R']) : 'G', PRJdate1: addDaysT(start, 0, '10:00:00') });
    if (status === 'Recurring' && delivered > TODAY) prj.Delivered1 = addDays(TODAY, -10);
    P.projects.push({ r, prj, div, pm, divMgr });
    // workforce (Approved) / open for onboarding
    const team = activeIn(div).filter((e) => e.Title1 !== DIVMGR[div]).slice(0, 3);
    const names = team.map((e) => T.users_tb1.find((u) => u.Uid1 === e.AccountUid1).Unamefull1);
    task('coo', { Uid1: pm, Type1: 'WORKFORCE', ToSys1: 'chro', Ref1: `coo_projects_tb1:${prj.PRJid1}`, Title1: `WORKFORCE // ${prj.Code1} ${r.code}`, AssignType1: 'CHRO',
      Due1: addDaysT(start, 3, '18:00:00'), Status1: status === 'Onboarding' && i % 2 === 0 ? 'Open' : 'Approved',
      Note1: (status === 'Onboarding' && i % 2 === 0 ? 'REQUEST: ' : 'ASSIGNED: ') + `roles ${div} specialists x${team.length}, ${BUDGET[r.code]} h over ${BUDGET[r.code] > 200 ? 16 : 8} weeks from ${start}` + (status === 'Onboarding' && i % 2 === 0 ? '' : ` | People: ${names.join(', ')}`),
      DoneUid1: status === 'Onboarding' && i % 2 === 0 ? null : uidOf('Chief Human Resources Officer'), Done1: status === 'Onboarding' && i % 2 === 0 ? null : addDaysT(start, 2, '16:00:00'), TSKdate1: addDaysT(start, 1) });
    if (status !== 'Onboarding') note('coo', { Uid1: pm, Ref1: `coo_projects_tb1:${prj.PRJid1}`, Type1: 'Kickoff', Body1: 'Kickoff held: expectations, timeline, weekly status on Zoom, Slack Connect channel, report cadence per order form.', NOTdate1: addDaysT(start, 4, '10:00:00') });
    // client onboarding checklist for Onboarding projects
    if (status === 'Onboarding') {
      CLIENT_ONBOARD.forEach((c, k) => {
        const done = k < 8 + (i % 3) * 5;
        task('coo', { Uid1: cos, Type1: 'CLIENT_ONBOARD', ToSys1: 'coo', Ref1: `coo_projects_tb1:${prj.PRJid1}`, Title1: `${c.group.toUpperCase()} // ${c.title}`, AssignType1: c.group === 'Internal' ? 'PM' : 'Client Onboarding Specialist',
          Due1: addDaysT(start, c.day, '18:00:00'), Status1: done ? 'Done' : 'Open', DoneUid1: done ? cos : null, Done1: done ? addDaysT(start, c.day, '15:00:00') : null, TSKdate1: addDaysT(start, 0) });
      });
      // access by invitation: ACCESS_GRANT to CTO
      task('coo', { Uid1: cos, Type1: 'ACCESS_GRANT', ToSys1: 'cto', Ref1: `cgo_clients_tb1:${r.client.CLIid1}`, Title1: `CLIENT ACCESS // ${r.client.Company1}: GA4 user + Meta partner invitation`, AssignType1: 'CTO', Due1: addDaysT(start, 3, '18:00:00'),
        Note1: 'Client invited KAM via platform user/partner access (no passwords shared). Record in KT-ONB-005 inventory.', TSKdate1: addDaysT(start, 1) });
    }
    // health notes
    if (status === 'Active') for (const w of [14, 7, 0]) note('coo', { Uid1: pm, Ref1: `coo_projects_tb1:${prj.PRJid1}`, Type1: 'Health', Body1: `Week of ${monday(addDays(TODAY, -w))}: ${prj.Health1 === 'R' ? 'RED — client access to hosting still pending; 2 tasks blocked' : prj.Health1 === 'A' ? 'AMBER — one task slipped; recovery plan agreed' : 'GREEN — on plan'}.`, NOTdate1: addDaysT(TODAY, -w, '17:00:00') });
  });

  // ---------------- tasks (deliverables) ----------------
  let dlvCount = 0;
  const qaRound = (dlv, round, reviewer, result, when, notes) => {
    const pkgList = [...QA_CHECKLISTS.universal, ...(QA_CHECKLISTS[dlv._pkg] || [])];
    const checklist = pkgList.map((c, k) => ({ check: c, result: result === 'Fail' && k === 2 ? 'FAIL' : result === 'Hold' && k === 1 ? 'HOLD' : (c.includes('Local SEO') ? 'N/A' : 'PASS'), note: c.includes('Local SEO') ? 'Not in scope' : '' }));
    return ins('coo_qa_tb1', { Uid1: dlv._pm, DLVid1: dlv.DLVid1, Round1: round, ReviewerUid1: reviewer, Version1: 'v0' + round, Checklist1: result ? JSON.stringify(checklist) : null,
      TestFunc1: dlv.Technical1 && result ? (result === 'Fail' ? 'Fail' : 'Pass') : null, TestInteg1: dlv.Technical1 && result ? 'Pass' : null, TestSec1: dlv.Technical1 && result ? 'Pass' : null, TestRel1: dlv.Technical1 && result ? 'Pass' : null,
      Result1: result, Notes1: notes || (result === 'Hold' ? 'HOLD: evidence link does not open; producer to re-share with view access.' : null), Completed1: result && result !== 'Hold' ? when : null, QAdate1: addDaysT(when.slice(0, 10), 0, '08:00:00') });
  };
  const defect = (qa, dlv, sev, title, status, opts = {}) => ins('coo_defects_tb1', { Uid1: qa.ReviewerUid1, QAid1: qa.QAid1, Severity1: sev, Title1: title, Expected1: opts.exp || 'Meets the acceptance criteria', Actual1: opts.act || 'Does not meet it (see evidence)',
    Description1: opts.steps || '1. Open the deliverable URL\n2. Follow the acceptance criteria\n3. Observe the result', Version1: qa.Version1, AssignUid1: dlv.ProducerUid1, Due1: addDays(qa.QAdate1.slice(0, 10), 3), Security1: opts.security ? 1 : 0,
    Status1: status, Fixed1: ['Fixed', 'Verified'].includes(status) ? addDaysT(qa.QAdate1.slice(0, 10), 2) : null, VerifyUid1: status === 'Verified' ? qa.ReviewerUid1 : null, Verified1: status === 'Verified' ? addDaysT(qa.QAdate1.slice(0, 10), 3) : null, DEFdate1: qa.QAdate1 });

  let multiRound = 0;
  for (const { r, prj, div, pm } of P.projects) {
    if (prj.Status1 === 'Onboarding' && prj.PRJid1 % 2) continue; // some onboarding projects have no task planned yet
    const producers = activeIn(div).filter((e) => !e.Title1.endsWith('Manager')).map((e) => e.AccountUid1);
    if (r.code === 'P04') producers.push(...activeIn('DIGMKT').map((e) => e.AccountUid1));
    const setup = WORKSTREAMS[r.code].Setup;
    const n = setup.length;
    setup.forEach((ws, k) => {
      let status;
      if (['Recurring', 'Closed', 'Handover'].includes(prj.Status1)) status = 'Completed';
      else if (prj.Status1 === 'Onboarding') status = 'Not Started';
      else { const frac = k / n; status = frac < 0.35 ? 'Completed' : frac < 0.5 ? 'For Review' : frac < 0.7 ? 'In Progress' : 'Not Started'; if (k === n - 2 && prj.Health1 === 'R') status = 'Blocked'; if (k === n - 1 && prj.PRJid1 % 5 === 0) status = 'On Hold'; if (k === n - 1 && prj.PRJid1 % 11 === 0) status = 'Cancelled'; }
      const startD = addDays(prj.Start1, 5 + k * 5); const due = addDays(startD, 7);
      const technical = ['P05', 'P06'].includes(r.code) || (r.code === 'P03' && ['Automations', 'Integration testing', 'AI integration'].includes(ws)) ? 1 : 0;
      const producer = producers[k % producers.length];
      const dlv = ins('coo_deliverables_tb1', { Uid1: pm, PRJid1: prj.PRJid1, Title1: `${ws} — ${r.client.Company1}`, Workstream1: ws, Phase1: 'Setup', Scope1: `Order form ${r.ctr.No1}, schedule ${r.code}: ${ws}`,
        Criteria1: `${ws} delivered per schedule ${r.code}; evidence attached; no guarantee language`, ProducerUid1: producer, Technical1: technical, ClientReq1: ['Final SEO report & handover', 'Handover', 'Handover & training', 'Deployment', 'Strategy & calendar', 'Acceptance testing'].includes(ws) ? 1 : 0,
        Milestone1: technical && ['Deployment', 'Acceptance testing', 'Architecture'].includes(ws) ? 1 : 0, Amount1: '0.00', Priority1: pick(['Normal', 'Normal', 'High', 'Low', 'Urgent']), Start1: status === 'Not Started' ? null : startD, Due1: due,
        Url1: ['Completed', 'For Review'].includes(status) ? `https://drive.example.invalid/${prj.Code1}/${encodeURIComponent(ws)}` : null, Version1: ['Completed', 'For Review'].includes(status) ? 'v01' : null,
        Submitted1: ['Completed', 'For Review'].includes(status) ? addDaysT(due, ri(-3, 2), '16:00:00') : null, Completed1: null, ClientDecision1: null, ClientComment1: null, Status1: status, DLVdate1: addDaysT(prj.Start1, 2) });
      dlv._pkg = r.code; dlv._pm = pm; dlvCount++;
      if (dlv.Submitted1 && dlv.Submitted1 > NOW) dlv.Submitted1 = addDaysT(TODAY, -1, '16:00:00');
      if (['Completed', 'For Review'].includes(status)) {
        note('coo', { Uid1: producer, Ref1: `coo_deliverables_tb1:${dlv.DLVid1}`, Type1: 'Comment', Body1: 'WORK PERFORMED: ' + actionFor(ws, ri(3, 12)) + '.', NOTdate1: dlv.Submitted1 });
        file('coo', { Uid1: producer, Ref1: `coo_deliverables_tb1:${dlv.DLVid1}`, Kind1: 'Evidence', Name1: `${r.client.Code1}_T-${dlv.DLVid1}_Screenshot_${dlv.Submitted1.slice(0, 10)}_v01`, Mime1: 'image/png', Visible1: dlv.ClientReq1 ? 1 : 0, FILdate1: dlv.Submitted1 });
      }
      const reviewer = technical ? qaEng : qaOff[dlv.DLVid1 % 2];
      if (status === 'Completed') {
        const fail = (dlv.DLVid1 % 7 === 0) || (multiRound < 3 && technical && k === 2);
        let when = addDaysT(dlv.Submitted1.slice(0, 10), 1, '11:00:00');
        if (fail) {
          const q1 = qaRound(dlv, 1, reviewer, 'Fail', when); defect(q1, dlv, 'Major', `${ws}: acceptance criterion not met`, 'Verified');
          if (multiRound < 3 && technical && k === 2) { multiRound++; when = addDaysT(when.slice(0, 10), 3, '11:00:00'); const q2 = qaRound(dlv, 2, reviewer, 'Fail', when); defect(q2, dlv, 'Major', `${ws}: regression after fix`, 'Verified'); when = addDaysT(when.slice(0, 10), 3, '11:00:00'); qaRound(dlv, 3, reviewer, 'Pass', when); }
          else { when = addDaysT(when.slice(0, 10), 3, '11:00:00'); qaRound(dlv, 2, reviewer, 'Pass', when); }
        } else {
          const q = qaRound(dlv, 1, reviewer, 'Pass', when);
          if (dlv.DLVid1 % 9 === 0) defect(q, dlv, 'Observation', `${ws}: consider adding alt text to two images`, 'Open', { exp: 'Suggestion only', act: 'Observation, not a defect' });
        }
        if (dlv.ClientReq1) { dlv.ClientDecision1 = 'Accepted'; dlv.ClientComment1 = 'Looks good, thank you.'; }
        dlv.Completed1 = addDaysT(when.slice(0, 10), dlv.ClientReq1 ? 2 : 0, '14:00:00');
        if (dlv.Completed1 > NOW) dlv.Completed1 = addDaysT(TODAY, -1, '14:00:00');
      } else if (status === 'For Review') {
        const sub = dlv.DLVid1 % 4; // 0 awaiting reviewer, 1 in QA, 2 hold, 3 client review
        if (sub === 1) qaRound(dlv, 1, reviewer, null, dlv.Submitted1);
        if (sub === 2) { qaRound(dlv, 1, reviewer, 'Hold', dlv.Submitted1); note('coo', { Uid1: reviewer, Ref1: `coo_deliverables_tb1:${dlv.DLVid1}`, Type1: 'Review', Body1: 'QA HOLD: evidence link does not open (no view access). Re-share and resubmit.', NOTdate1: dlv.Submitted1 }); }
        if (sub === 3) { qaRound(dlv, 1, reviewer, 'Pass', addDaysT(dlv.Submitted1.slice(0, 10), 1, '10:00:00')); dlv.ClientReq1 = 1; }
      } else if (status === 'Blocked') {
        note('coo', { Uid1: pm, Ref1: `coo_deliverables_tb1:${dlv.DLVid1}`, Type1: 'Blocker', Body1: 'BLOCKED: client has not granted hosting access by invitation. Impact: deployment slips 1 week. Dependency owner: client IT lead. Next action: Account Manager follow-up call.', Due1: addDays(TODAY, 3), NOTdate1: addDaysT(TODAY, -4) });
      } else if (status === 'On Hold') {
        note('coo', { Uid1: pm, Ref1: `coo_deliverables_tb1:${dlv.DLVid1}`, Type1: 'Comment', Body1: 'ON HOLD: paused at client request pending brand refresh. Authorized by COO (email 2026-11-28).', NOTdate1: addDaysT(TODAY, -10) });
      } else if (status === 'Cancelled') {
        note('coo', { Uid1: pm, Ref1: `coo_deliverables_tb1:${dlv.DLVid1}`, Type1: 'Comment', Body1: 'CANCELLED: removed from scope by change order discussion; approved by PM.', NOTdate1: addDaysT(TODAY, -12) });
      }
    });
    // monthly tasks for Recurring (and Closed until end)
    if (['Recurring', 'Closed'].includes(prj.Status1) && prj.Delivered1) {
      for (const per of MONTHS) {
        const from = per + '-01'; if (from < prj.Delivered1.slice(0, 7) + '-01' || (r.ctr.End1 && from > r.ctr.End1)) continue;
        for (const ws of WORKSTREAMS[r.code].Monthly.slice(0, 2)) {
          const due = addDays(monthEnd(per), -3); const cur = per === TODAY.slice(0, 7);
          const status = cur ? pick(['In Progress', 'Not Started', 'For Review']) : 'Completed';
          const producer = producers[(dlvCount++) % producers.length];
          const dlv = ins('coo_deliverables_tb1', { Uid1: pm, PRJid1: prj.PRJid1, Title1: `${ws} ${per} — ${r.client.Company1}`, Workstream1: ws, Phase1: 'Monthly', Scope1: `Order form ${r.ctr.No1}: monthly management (${ws})`, Criteria1: `${ws} for ${per} done and recorded with evidence`,
            ProducerUid1: producer, Technical1: ['P05', 'P06'].includes(r.code) ? 1 : 0, ClientReq1: 0, Milestone1: 0, Amount1: '0.00', Priority1: 'Normal', Start1: from, Due1: due,
            Url1: status !== 'Not Started' && status !== 'In Progress' ? `https://drive.example.invalid/${prj.Code1}/${per}` : null, Version1: status === 'Completed' || status === 'For Review' ? 'v01' : null,
            Submitted1: status === 'Completed' || status === 'For Review' ? addDaysT(due, -2, '16:00:00') : null, Completed1: null, ClientDecision1: null, ClientComment1: null, Status1: status, DLVdate1: from + ' 09:00:00' });
          dlv._pkg = r.code; dlv._pm = pm;
          if (dlv.Submitted1 && dlv.Submitted1 > NOW) dlv.Submitted1 = addDaysT(TODAY, -1, '16:00:00');
          if (status === 'Completed') {
            note('coo', { Uid1: producer, Ref1: `coo_deliverables_tb1:${dlv.DLVid1}`, Type1: 'Comment', Body1: `WORK PERFORMED: ${ws} for ${per}: completed the monthly checklist (${ri(4, 9)} items) and logged results in the tracker; evidence attached.`, NOTdate1: dlv.Submitted1 });
            file('coo', { Uid1: producer, Ref1: `coo_deliverables_tb1:${dlv.DLVid1}`, Kind1: 'Evidence', Name1: `${r.client.Code1}_T-${dlv.DLVid1}_Log_${dlv.Submitted1.slice(0, 10)}_v01`, Mime1: 'application/pdf', Visible1: 1, FILdate1: dlv.Submitted1 });
            const q = qaRound(dlv, 1, dlv.Technical1 ? qaEng : qaOff[dlv.DLVid1 % 2], 'Pass', addDaysT(due, -1, '11:00:00'));
            dlv.Completed1 = per === '2026-11' && dlv.DLVid1 % 6 === 0 ? addDaysT(due, 4, '10:00:00') : addDaysT(due, -1, '15:00:00'); // a few late
            if (dlv.Completed1 > NOW) dlv.Completed1 = addDaysT(TODAY, -1, '14:00:00');
          }
        }
      }
    }
  }
  // ---------------- special QA cases ----------------
  const p05 = P.projects.find((x) => x.r.code === 'P05' && x.prj.Status1 === 'Active');
  // (1) security-critical defect with an open SECURITY task
  const secTask = T.coo_deliverables_tb1.find((x) => x.PRJid1 === p05.prj.PRJid1 && x.Status1 === 'In Progress' && x.Technical1);
  secTask.Submitted1 = addDaysT(TODAY, -6, '16:00:00'); secTask.Url1 = `https://staging.example.invalid/${p05.prj.Code1}`; secTask.Version1 = 'v02';
  const sq = qaRound(Object.assign(secTask, { _pkg: 'P05', _pm: p05.pm }), 1, qaEng, 'Fail', addDaysT(TODAY, -5, '11:00:00'), 'TestSec1 failed: role check missing on /api/export.');
  sq.TestSec1 = 'Fail';
  const sd = defect(sq, secTask, 'Critical', 'Export endpoint returns other users\' records without a role check', 'Open', { security: true, exp: 'Denied for roles without export permission (403)', act: 'Returns all rows to any signed-in user', steps: '1. Sign in as STAFF\n2. GET /api/export\n3. Observe 200 with every record' });
  task('coo', { Uid1: qaEng, Type1: 'SECURITY', ToSys1: 'cto', Ref1: `coo_defects_tb1:${sd.DEFid1}`, Title1: `SECURITY DEFECT // ${p05.prj.Code1}: export endpoint missing role check`, AssignType1: 'CTO', Due1: addDaysT(TODAY, -5, '12:00:00'),
    Note1: JSON.stringify({ what: 'Critical security defect found in QA', personalData: 'Unknown', reportedFrom: 'coo' }), TSKdate1: addDaysT(TODAY, -5, '11:05:00') });
  // (2) waived minor defect (PM approval documented)
  const wd = T.coo_qa_tb1.find((q) => q.Result1 === 'Pass' && q.Round1 === 1);
  const wdl = T.coo_deliverables_tb1.find((x) => x.DLVid1 === wd.DLVid1);
  const waived = defect(wd, wdl, 'Minor', 'Footer copyright year shows 2025', 'Waived');
  note('coo', { Uid1: wdl.Uid1, Ref1: `coo_defects_tb1:${waived.DEFid1}`, Type1: 'Comment', Body1: 'WAIVED by PM: client site CMS controls the footer; client informed and will update. Documented approval.', NOTdate1: wd.QAdate1 });
  // (3) approved QA_EXCEPTION (reviewer = producer where staffing did not permit)
  const exDlv = T.coo_deliverables_tb1.find((x) => x.Technical1 && x.Status1 === 'Completed' && x.Phase1 === 'Setup');
  const exQa = T.coo_qa_tb1.find((q) => q.DLVid1 === exDlv.DLVid1);
  exDlv.ProducerUid1 = qaEng; exQa.ReviewerUid1 = qaEng;
  task('coo', { Uid1: exDlv.Uid1, Type1: 'QA_EXCEPTION', ToSys1: 'cto', Ref1: `coo_deliverables_tb1:${exDlv.DLVid1}`, Title1: `QA EXCEPTION // T-${exDlv.DLVid1}: reviewer is the producer`, AssignType1: 'CTO',
    Due1: addDaysT(exQa.QAdate1.slice(0, 10), 0, '18:00:00'), Status1: 'Approved', Note1: 'ARRANGEMENT: Software QA Engineer built the test harness; peer review by the Backend Developer plus CTO spot-check of the 4 tests.',
    DoneUid1: uidOf('Chief Technology Officer'), Done1: addDaysT(exQa.QAdate1.slice(0, 10), 0, '17:00:00'), TSKdate1: addDaysT(exQa.QAdate1.slice(0, 10), -1) });
  // P05/P06 architecture & UI/UX SCOPE tasks to CTO
  for (const x of T.coo_deliverables_tb1.filter((y) => ['P05', 'P06'].includes(y._pkg) && ['Architecture', 'UI/UX'].includes(y.Workstream1))) {
    const open = x.Status1 === 'Not Started' || x.Status1 === 'In Progress';
    task('coo', { Uid1: x.Uid1, Type1: 'SCOPE', ToSys1: 'cto', Ref1: `coo_deliverables_tb1:${x.DLVid1}`, Title1: `TECH GATE // ${x.Workstream1} T-${x.DLVid1}`, AssignType1: 'CTO', Due1: addDaysT(x.DLVdate1.slice(0, 10), 5, '18:00:00'),
      Status1: open ? 'Open' : 'Approved', Note1: open ? null : 'Architecture reviewed and approved.', DoneUid1: open ? null : uidOf('Chief Technology Officer'), Done1: open ? null : addDaysT(x.DLVdate1.slice(0, 10), 4, '15:00:00'), TSKdate1: x.DLVdate1 });
  }

  // ---------------- timesheets + allocations ----------------
  const workers = T.chro_employees_tb1.filter((e) => [...['SEARCH', 'DIGMKT', 'BIZSYS', 'SOFTWARE', 'INTSYS'], 'OPS', 'TECHSUP'].includes(e.Division1) && e.Status1 !== 'Pre-boarding' && !['Workforce Coordinator', 'Client Onboarding Specialist'].includes(e.Title1)).slice(0, 44);
  const leaveDays = new Set(T.chro_leave_tb1.filter((l) => l.Status1 === 'Approved').flatMap((l) => weekdaysBetween(l.Start1, l.End1).map((dd) => l.EMPid1 + ':' + dd)));
  const projByDiv = (div) => P.projects.filter((x) => (x.div === div || (div === 'DIGMKT' && x.r.code === 'P04')) && !['Onboarding'].includes(x.prj.Status1)).map((x) => x.prj);
  const allProj = P.projects.filter((x) => x.prj.Status1 !== 'Onboarding').map((x) => x.prj);
  const curMon = monday(TODAY); const lastMon = addDays(curMon, -7);
  const missingLastWeek = new Set(workers.slice(5, 8).map((e) => e.AccountUid1)); // missing timesheets (Amber Monday / Red Wednesday)
  for (const e of workers) {
    const uid = e.AccountUid1; const pool = (['OPS', 'TECHSUP'].includes(e.Division1) ? allProj : projByDiv(e.Division1));
    if (!pool.length) continue;
    const mine = [pool[uid % pool.length], pool[(uid + 3) % pool.length]]; if (mine[1] === mine[0]) mine[1] = pool[(uid + 1) % pool.length];
    const from = e.Start1 > '2026-05-04' ? e.Start1 : '2026-05-04'; const to = e.Exit1 && e.Exit1 < TODAY ? e.Exit1 : TODAY;
    for (const day of weekdaysBetween(from, to)) {
      if (leaveDays.has(e.EMPid1 + ':' + day)) continue;
      const wk = monday(day);
      if (missingLastWeek.has(uid) && wk >= lastMon) continue;
      const hot = e.Division1 === 'SOFTWARE' && wk >= addDays(curMon, -21) && wk < curMon; // > 92% for 3 weeks
      const total = hot ? 7.75 : [6, 6.5, 6.5, 7, 7, 7.5][ri(0, 5)];
      const split = chance(0.35) ? [total - 2, 2] : [total];
      split.forEach((hrs, k) => {
        const prj = mine[k % 2];
        if (prj.Start1 > day || (prj.Delivered1 && prj.Status1 === 'Closed' && day > addDays(prj.Delivered1, 120))) return;
        const status = wk >= curMon ? 'Draft' : wk >= lastMon ? 'Submitted' : 'Approved';
        ins('coo_timesheets_tb1', { Uid1: uid, PRJid1: prj.PRJid1, DLVid1: null, Work1: day, Hours1: hrs.toFixed(2), Billable1: chance(0.92) ? 1 : 0, Notes1: null, Status1: status,
          ApproveUid1: status === 'Approved' ? prj.PmUid1 : null, Approved1: status === 'Approved' ? addDaysT(addDays(wk, 7), 1, '10:00:00') : null, TIMdate1: day + ' 18:00:00' });
      });
    }
    for (let w = addDays(curMon, -56); w <= addDays(curMon, 28); w = addDays(w, 7)) {
      if (e.Exit1 && w > e.Exit1) continue;
      const hot = e.Division1 === 'SOFTWARE' && w >= addDays(curMon, -21);
      ins('coo_allocations_tb1', { Uid1: uidOf('Workforce Coordinator'), WorkerUid1: uid, PRJid1: mine[0].PRJid1, Week1: w, Hours1: (hot ? 30 : 22).toFixed(2), ALCdate1: addDaysT(w, -7) });
      if (mine[1] !== mine[0]) ins('coo_allocations_tb1', { Uid1: uidOf('Workforce Coordinator'), WorkerUid1: uid, PRJid1: mine[1].PRJid1, Week1: w, Hours1: (hot ? 8 : 10).toFixed(2), ALCdate1: addDaysT(w, -7) });
    }
  }

  // ---------------- tickets (180) ----------------
  const tClients = P.projects.map((x) => x); const techsup = activeIn('TECHSUP').map((e) => e.AccountUid1);
  for (let k = 0; k < 180; k++) {
    const x = tClients[k % tClients.length]; const opened = addDaysT('2026-05-04', Math.floor(k * 217 / 180), pad(ri(8, 22)) + ':' + pad(ri(0, 59)) + ':00');
    if (opened > NOW) continue;
    const type = k % 10 === 0 ? 'Complaint' : k % 5 === 0 ? 'Change Request' : 'Support';
    const pri = pick(['Normal', 'Normal', 'High', 'Low', 'Urgent']); const recent = opened > addDaysT(TODAY, -6);
    const status = recent ? pick(['New', 'Open', 'Waiting on Client']) : chance(0.85) ? 'Closed' : 'Resolved';
    const fr = addDaysT(opened.slice(0, 10), 0, pad(Math.min(23, Number(opened.slice(11, 13)) + ri(0, 3))) + ':30:00');
    const res = status === 'Closed' || status === 'Resolved' ? addDaysT(opened.slice(0, 10), ri(0, 4), '17:00:00') : null;
    const fcr = res && chance(0.62) ? 1 : 0;
    const tk = ins('coo_tickets_tb1', { Uid1: x.r.client.CLIid1 === C.clients[1].CLIid1 && k % 3 === 0 ? T.users_tb1.find((u) => u.Uname1 === 'client.northpeak').Uid1 : x.pm, CLIid1: x.r.client.CLIid1, PRJid1: x.prj.PRJid1, No1: `TKT-${pad(1000 + k, 5)}`,
      Subject1: type === 'Change Request' ? 'Request: add a new landing page for a seasonal promo' : type === 'Complaint' ? 'Monthly report arrived late' : pick(['Contact form not sending', 'Need access for a new staff member', 'Ad campaign paused unexpectedly', 'Question about last report', 'Automation sent duplicate email', 'Page loading slowly']),
      Type1: type, Priority1: pri, Channel1: pick(['Portal', 'Email', 'Phone', 'Chat']), AssignUid1: ['P05', 'P06'].includes(x.r.code) && type === 'Support' ? techsup[k % techsup.length] : x.pm, Status1: status,
      FirstResp1: status === 'New' ? null : fr, Resolved1: res, FCR1: fcr, Csat1: res ? (type === 'Complaint' ? ri(2, 4) : ri(3, 5)) : null, TKTdate1: opened });
    if (k % 6 === 0) note('coo', { Uid1: x.pm, Ref1: `coo_tickets_tb1:${tk.TKTid1}`, Type1: 'Reply', Body1: 'Thanks for flagging this. We have reproduced it and are working on a fix; next update within one business day.', Visible1: 1, NOTdate1: fr });
    if (type === 'Change Request' && status === 'Closed') task('coo', { Uid1: x.pm, Type1: 'ISSUE', ToSys1: 'cgo', Ref1: `coo_tickets_tb1:${tk.TKTid1}`, Title1: `CHANGE ORDER NEEDED // ${tk.No1} ${x.r.client.Company1}`, AssignType1: 'CGO', Level1: 1, Due1: addDaysT(opened.slice(0, 10), 5, '18:00:00'), Status1: 'Done', Note1: 'Not free work: needs a written change order (new proposal + contract).', DoneUid1: uidOf('Chief Growth Officer'), Done1: addDaysT(opened.slice(0, 10), 4, '12:00:00'), TSKdate1: opened });
    if (type === 'Complaint') note('coo', { Uid1: x.pm, Ref1: `coo_tickets_tb1:${tk.TKTid1}`, Type1: 'Internal', Body1: `Corrective action owner: ${'Reporting Specialist'}. Root cause: report QA queue backlog. Resolution verified before closing.`, NOTdate1: fr });
  }

  // ---------------- client reports (~60) ----------------
  let repCount = 0; let corrected = false; let failed = false;
  for (const x of P.projects.filter((y) => ['Recurring', 'Active', 'Closed'].includes(y.prj.Status1))) {
    for (const per of ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']) {
      if (per + '-01' < x.prj.Start1.slice(0, 7) + '-01' || (x.r.ctr.End1 && per + '-01' > x.r.ctr.End1) || repCount >= 60) continue;
      const from = per + '-01'; const to = monthEnd(per);
      const acc = T.coo_deliverables_tb1.filter((dd) => dd.PRJid1 === x.prj.PRJid1 && dd.Status1 === 'Completed' && dd.Completed1 && dd.Completed1.slice(0, 10) >= from && dd.Completed1.slice(0, 10) <= to)
        .map((dd) => ({ task: 'T-' + dd.DLVid1, workstream: dd.Workstream1, action: dd.Title1, status: 'Completed', completed: dd.Completed1.slice(0, 10), evidence: `${x.r.client.Code1}_T-${dd.DLVid1}` }));
      const isNov = per === '2026-11'; const status = isNov ? pick(['Draft', 'For QA', 'Approved', 'Sent']) : 'Sent';
      const sent = ['Sent'].includes(status) ? addDaysT(addDays(to, 1), ri(2, 6), '10:00:00') : null;
      const kpis = x.r.code === 'P04' ? [
        { metric: 'Ad spend', definition: 'Meta + Google spend', source: 'Meta Ads Manager / Google Ads', from, to, current: 1200 + ri(0, 300), prior: 1100, changePct: null, limitation: 'Actuals; excludes pending charges' },
        { metric: 'Clicks', definition: 'Link clicks', source: 'Meta Ads Manager', from, to, current: 2100 + ri(0, 500), prior: 1900, changePct: null, limitation: '' },
        { metric: 'Leads', definition: 'Form submissions', source: 'GHL', from, to, current: 40 + ri(0, 20), prior: 0, changePct: 'N/A', limitation: 'Prior period had no tracking (N/A, not 0)' }]
        : [{ metric: 'Organic clicks', definition: 'Clicks from Google Search', source: 'Search Console', from, to, current: 800 + ri(0, 400), prior: 760, changePct: null, limitation: 'Search Console data lags 2-3 days' }];
      kpis.forEach((kk) => { if (kk.changePct === null) kk.changePct = Number((((kk.current - kk.prior) / kk.prior) * 100).toFixed(1)); });
      const repRow = ins('coo_reports_tb1', { Uid1: rep, PRJid1: x.prj.PRJid1, Type1: 'Monthly', From1: from, To1: to, Timezone1: x.r.client.Timezone1, Version1: 1,
        Summary1: `${acc.length} verified tasks completed in ${per}. Observed results are reported separately from recommendations; no results are guaranteed.`, Kpis1: JSON.stringify(kpis),
        Decisions1: 'Client decision needed: approve next month content calendar. Next period plan: continue monthly workstreams.', Snapshot1: ['Approved', 'Sent'].includes(status) ? JSON.stringify({ accomplishments: acc, pending: [] }) : null,
        QaUid1: ['Approved', 'Sent'].includes(status) ? qaOff[0] : null, QaResult1: ['Approved', 'Sent'].includes(status) ? 'Pass' : null, Qa1: ['Approved', 'Sent'].includes(status) ? addDaysT(to, 2, '10:00:00') : null,
        ApproveUid1: ['Approved', 'Sent'].includes(status) ? x.r.client.AcctUid1 : null, Approved1: ['Approved', 'Sent'].includes(status) ? addDaysT(to, 3, '10:00:00') : null,
        Recipients1: sent ? 'Client owner; client ops lead' : null, Channel1: sent ? 'Email + Portal' : null, Sent1: sent, Outcome1: sent ? 'Delivered; read receipt' : null, PrevREPid1: null, Status1: status, REPdate1: addDaysT(to, 1, '09:00:00') });
      repCount++;
      if (sent) file('coo', { Uid1: rep, Ref1: `coo_reports_tb1:${repRow.REPid1}`, Kind1: 'Report', Name1: `KAMTEAM_${x.r.client.Company1.replace(/\W+/g, '')}_${x.r.code}_Monthly_${to}_v01.pdf`, Visible1: 1, FILdate1: sent });
      if (!failed && per === '2026-10' && sent) {
        failed = true; repRow.Outcome1 = 'FAILED: email bounced (recipient mailbox full)';
        task('coo', { Uid1: rep, Type1: 'ISSUE', ToSys1: 'coo', Ref1: `coo_reports_tb1:${repRow.REPid1}`, Title1: `RETRY REPORT DELIVERY // ${x.prj.Code1} ${per}`, AssignUid1: x.r.client.AcctUid1, Level1: 1, Due1: addDaysT(TODAY, 1, '18:00:00'), Note1: 'Delivery failed; resend via portal and confirm receipt.', TSKdate1: sent });
      } else if (!corrected && per === '2026-09' && sent) {
        corrected = true; repRow.Status1 = 'Superseded';
        const fix = ins('coo_reports_tb1', { ...repRow, REPid1: undefined, Version1: 2, PrevREPid1: repRow.REPid1, Summary1: repRow.Summary1 + ' REVISION: corrected the organic clicks source date range (was 1 day short).', Sent1: addDaysT(repRow.Sent1.slice(0, 10), 3, '10:00:00'), Status1: 'Sent', REPdate1: addDaysT(repRow.Sent1.slice(0, 10), 2, '09:00:00') });
        delete fix.REPid1; repCount++;
      }
    }
  }
  // ---------------- continuity: past check-in drill (period:2026-05) + client notice ----------------
  const drillStaff = T.chro_employees_tb1.filter((e) => e.Status1 === 'Active' && e.Start1 <= '2026-05-20');
  drillStaff.forEach((e, k) => {
    const needHelp = k === 7; const noBackup = k % 9 === 4; const unreached = k === 21;
    task('coo', { Uid1: coo, Type1: 'CHECKIN', ToSys1: 'coo', Ref1: 'period:2026-05', Title1: 'CONTINUITY CHECK-IN // YEARLY DRILL BEFORE TYPHOON SEASON', AssignUid1: e.AccountUid1, Due1: '2026-05-20 13:00:00',
      Status1: unreached ? 'Cancelled' : 'Done', Note1: unreached ? 'Not reached within 4 hours (drill closed)' : JSON.stringify({ safe: needHelp ? 'need help' : 'safe', backupInternet: noBackup ? 'no' : 'yes', drill: true }), DoneUid1: unreached ? coo : e.AccountUid1, Done1: unreached ? '2026-05-20 13:05:00' : '2026-05-20 1' + ri(0, 2) + ':' + pad(ri(0, 59)) + ':00', TSKdate1: '2026-05-20 09:00:00' });
  });
  return P;
}
