// COO Delivery Ops - A9 offline preview handlers: every GET the COO screens use, answered from data/mock.json with the same
// shapes as the PHP API (approximations of the server rules; nothing is ever saved). Hours and percentages here are for
// the preview only; the real figures are computed in SQL / PHP.
import { mockList, userName } from '../../shared/ui/core.js';

const T = (db, t) => db[t] || [];
const today = () => new Date().toISOString().slice(0, 10);
const nowDt = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const addDays = (d, n) => { const x = new Date(String(d).slice(0, 10) + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const monday = (d) => { const x = new Date(String(d).slice(0, 10) + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
const endOf = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const lastMonth = () => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };
const r1 = (n) => Math.round(n * 10) / 10;
const sumH = (rows) => rows.reduce((a, r) => a + Number(r.Hours1 || 0), 0);
const setting = (db, k, d) => { const s = T(db, 'settings_tb1').find((x) => x.Key1 === k); if (!s) return d; try { return JSON.parse(s.Value1); } catch (e) { return s.Value1 ?? d; } };
const OPEN = ['Not Started', 'In Progress', 'For Review', 'Blocked', 'On Hold'];
const PKG_DIV = { P01: 'SEARCH', P02: 'SEARCH', P03: 'BIZSYS', P04: 'DIGMKT', P05: 'SOFTWARE', P06: 'INTSYS', CUSTOM: 'BIZSYS' };
const DELIVERY = ['SEARCH', 'DIGMKT', 'BIZSYS', 'SOFTWARE', 'INTSYS'];

// ---------- context ----------
const ctr = (db, id) => T(db, 'vw_contracts1').find((v) => v.CTRid1 === Number(id)) || {};
const cli = (db, id) => T(db, 'cgo_clients_tb1').find((c) => c.CLIid1 === Number(id)) || {};
const svc = (db, code) => T(db, 'cgo_services_tb1').find((s) => s.Code1 === code) || {};
function project(db, p) {
  if (!p) return null;
  const v = ctr(db, p.CTRid1); const c = cli(db, v.CLIid1);
  return { ...p, ContractNo: v.No1, CLIid1: v.CLIid1, Company1: v.Company1, AcctUid1: v.AcctUid1, Cadence1: v.Cadence1, Activation1: v.Activation1, CtrEnd1: v.End1,
    ClientCode: c.Code1, Regulated1: c.Regulated1, AiLimit1: c.AiLimit1, Timezone1: c.Timezone1, PackageName: svc(db, p.Package1).Name1,
    PmName: userName(db, p.PmUid1), DivName: userName(db, p.DivUid1), RecurringName: userName(db, p.RecurringUid1), AcctName: userName(db, v.AcctUid1) };
}
const prjById = (db, id) => project(db, T(db, 'coo_projects_tb1').find((p) => p.PRJid1 === Number(id)));
function inScope(db, app, p) {
  const r = app.me.Utype1; const u = app.me.Uid1;
  if (r === 'ACCTMGR') return ctr(db, p.CTRid1).AcctUid1 === u;
  if (r === 'STAFF' && !app.canAny(['coo.onboarding.manage', 'coo.success.manage', 'coo.reports.prepare', 'coo.capacity.manage'])) {
    return p.RecurringUid1 === u || T(db, 'coo_deliverables_tb1').some((d) => d.PRJid1 === p.PRJid1 && d.ProducerUid1 === u) || T(db, 'coo_allocations_tb1').some((a) => a.PRJid1 === p.PRJid1 && a.WorkerUid1 === u && Number(a.Hours1) > 0);
  }
  if (r === 'DIVMGR' && !app.can('coo.projects.manage')) return p.DivUid1 === u || T(db, 'coo_deliverables_tb1').some((d) => d.PRJid1 === p.PRJid1 && d.ProducerUid1 === u);
  return true;
}
const scoped = (db, app) => T(db, 'coo_projects_tb1').filter((p) => inScope(db, app, p));
const qas = (db, dlv) => T(db, 'coo_qa_tb1').filter((q) => q.DLVid1 === dlv).sort((a, b) => a.Round1 - b.Round1);
const lastQa = (db, dlv) => { const q = qas(db, dlv).pop(); return q ? { ...q, ReviewerName: userName(db, q.ReviewerUid1) } : null; };
const defectsOf = (db, dlv) => { const ids = qas(db, dlv).map((q) => q.QAid1); return T(db, 'coo_defects_tb1').filter((f) => ids.includes(f.QAid1)).map((f) => ({ ...f, Round1: T(db, 'coo_qa_tb1').find((q) => q.QAid1 === f.QAid1)?.Round1, DLVid1: dlv, AssignName: userName(db, f.AssignUid1) })); };
const notesOf = (db, ref) => T(db, 'notes_tb1').filter((n) => n.Ref1 === ref);
const sentForClient = (db, dlv) => notesOf(db, 'coo_deliverables_tb1:' + dlv).some((n) => n.Type1 === 'Review' && n.Visible1 && String(n.Body1).startsWith('SENT FOR CLIENT ACCEPTANCE'));
const security = (db, dlv) => { const n = defectsOf(db, dlv).filter((f) => f.Security1 && ['Open', 'Reopened', 'Fixed'].includes(f.Status1)).length; return n ? `BLOCKED // CTO SECURITY REVIEW (${n} OPEN SECURITY DEFECT${n > 1 ? 'S' : ''})` : null; };
function step(db, d) {
  if (d.Status1 !== 'For Review') return '';
  const q = lastQa(db, d.DLVid1);
  if (!q) return 'AWAITING REVIEWER'; if (q.Result1 === 'Hold') return 'QA HOLD'; if (q.Result1 === null) return 'IN QA';
  if (q.Result1 === 'Pass' && d.ClientReq1) return sentForClient(db, d.DLVid1) ? 'CLIENT REVIEW' : 'QA PASS // SEND TO CLIENT';
  return 'AWAITING REVIEWER';
}
function taskRow(db, d) {
  const p = T(db, 'coo_projects_tb1').find((x) => x.PRJid1 === d.PRJid1) || {}; const v = ctr(db, p.CTRid1); const q = lastQa(db, d.DLVid1);
  return { ...d, Project: p.Code1, Package1: p.Package1, Company1: v.Company1, AiLimit1: cli(db, v.CLIid1).AiLimit1, ProducerName: userName(db, d.ProducerUid1), step: step(db, d),
    lastQa: q ? { Round1: q.Round1, Result1: q.Result1, Reviewer: q.ReviewerName } : null, security: security(db, d.DLVid1), overdue: OPEN.includes(d.Status1) && d.Due1 && d.Due1 < today(), daysLate: d.Due1 ? Math.round((Date.parse(today()) - Date.parse(d.Due1)) / 864e5) : 0 };
}
const tasksIn = (db, app) => { const ids = new Set(scoped(db, app).map((p) => p.PRJid1)); return T(db, 'coo_deliverables_tb1').filter((d) => ids.has(d.PRJid1) || d.ProducerUid1 === app.me.Uid1); };
const taskById = (db, id) => T(db, 'coo_deliverables_tb1').find((d) => d.DLVid1 === Number(id));
function submitGaps(db, d) {
  const g = []; const ref = 'coo_deliverables_tb1:' + d.DLVid1;
  if (!d.Scope1) g.push('Scope reference (Scope1)'); if (!d.Criteria1) g.push('Acceptance criteria (Criteria1)');
  if (!d.Url1 && !T(db, 'files_tb1').some((f) => f.Ref1 === ref && f.Kind1 === 'Evidence')) g.push('Deliverable link (Url1) or at least one Evidence file');
  if (!notesOf(db, ref).some((n) => String(n.Body1).startsWith('WORK PERFORMED:'))) g.push('Work-performed note');
  return g;
}
const latestTask = (db, type, ref) => T(db, 'tasks_tb1').filter((t) => t.Type1 === type && t.Ref1 === ref).sort((a, b) => b.TSKid1 - a.TSKid1)[0] || null;
const qaChecklist = (db, pkg) => [...setting(db, 'qa.checklist.universal', []), ...setting(db, 'qa.checklist.' + pkg, [])];
const band = (pct) => (pct === null ? '' : pct >= 70 && pct <= 85 ? 'G' : (pct >= 60 && pct < 70) || (pct > 85 && pct <= 90) ? 'A' : 'R');
function availWeek(db, uid, wk) {
  const e = T(db, 'chro_employees_tb1').find((x) => x.AccountUid1 === uid); if (!e) return 0;
  const we = addDays(wk, 4); let days = 0;
  for (let d = wk > e.Start1 ? wk : e.Start1; d <= (e.Exit1 && e.Exit1 < we ? e.Exit1 : we); d = addDays(d, 1)) days++;
  let a = Number(e.WeeklyHrs1) * days / 5;
  for (const l of T(db, 'chro_leave_tb1').filter((x) => x.EMPid1 === e.EMPid1 && x.Status1 === 'Approved' && x.Start1 <= we && x.End1 >= wk)) {
    const span = (Date.parse(l.End1) - Date.parse(l.Start1)) / 864e5 + 1; const ov = (Date.parse(l.End1 < we ? l.End1 : we) - Date.parse(l.Start1 > wk ? l.Start1 : wk)) / 864e5 + 1; a -= Number(l.Hours1) * ov / span;
  }
  return Math.max(0, Math.round(a * 100) / 100);
}
function health(db, cliId) {
  const prjIds = T(db, 'coo_projects_tb1').filter((p) => ctr(db, p.CTRid1).CLIid1 === cliId).map((p) => p.PRJid1);
  const since = addDays(today(), -90);
  const done = T(db, 'coo_deliverables_tb1').filter((d) => prjIds.includes(d.PRJid1) && d.Completed1 && d.Completed1 >= since);
  const ok = done.filter((d) => d.Completed1.slice(0, 10) <= d.Due1).length; const otd = done.length ? r1(ok * 100 / done.length) : null;
  const defs = prjIds.flatMap((pid) => T(db, 'coo_deliverables_tb1').filter((d) => d.PRJid1 === pid).flatMap((d) => defectsOf(db, d.DLVid1))).filter((f) => f.Severity1 !== 'Observation' && ['Open', 'Fixed', 'Reopened'].includes(f.Status1));
  const tk = T(db, 'coo_tickets_tb1').filter((t) => t.CLIid1 === cliId); const rated = tk.filter((t) => t.Resolved1 && t.Resolved1 >= since && t.Csat1);
  const csat = rated.length ? (rated.reduce((a, t) => a + t.Csat1, 0) / rated.length).toFixed(2) : null;
  const inv = T(db, 'cfo_invoices_tb1').filter((i) => ctr(db, i.CTRid1).CLIid1 === cliId && ['Approved', 'Sent', 'Partially Paid'].includes(i.Status1) && i.Due1 < today() && Number(i.Balance1) > 0);
  const maxLate = inv.reduce((a, i) => Math.max(a, Math.round((Date.parse(today()) - Date.parse(i.Due1)) / 864e5)), 0);
  const rep = T(db, 'coo_reports_tb1').filter((r) => prjIds.includes(r.PRJid1) && r.Sent1).map((r) => r.Sent1).sort().pop() || null;
  const why = []; let rag = 'G'; const f = (l, m) => { why.push(m); rag = l === 'R' || rag === 'R' ? 'R' : 'A'; };
  if (otd !== null && otd < 80) f('R', `On-time delivery ${otd}% (< 80%)`); else if (otd !== null && otd < 90) f('A', `On-time delivery ${otd}% (< 90%)`);
  if (defs.some((x) => x.Severity1 === 'Critical')) f('R', 'Open critical defect'); else if (defs.length > 2) f('A', `${defs.length} open defects`);
  const openT = tk.filter((t) => ['New', 'Open', 'Waiting on Client'].includes(t.Status1)).length; if (openT > 3) f('A', `${openT} open tickets`);
  if (csat !== null && csat < 3.5) f('R', `CSAT ${csat} / 5`); else if (csat !== null && csat < 4) f('A', `CSAT ${csat} / 5`);
  if (inv.length && maxLate > 30) f('R', `Invoice overdue ${maxLate} days (CFO)`); else if (inv.length) f('A', `${inv.length} overdue invoice(s) (CFO)`);
  const repDays = rep ? Math.floor((Date.now() - Date.parse(rep.replace(' ', 'T'))) / 864e5) : null; if (repDays === null || repDays > 45) f(repDays === null ? 'A' : 'R', repDays === null ? 'No report sent yet' : `Last report sent ${repDays} days ago`);
  return { otd, otdOf: done.length, defects: defs.length, critical: defs.filter((x) => x.Severity1 === 'Critical').length, openTickets: openT, csat, rated: rated.length, overdueInvoices: inv.length, maxLate, lastReport: rep, rag, why };
}
function register(db, prjId, from, to) {
  const acc = T(db, 'coo_deliverables_tb1').filter((d) => d.PRJid1 === prjId && d.Status1 === 'Completed' && d.Completed1 && d.Completed1.slice(0, 10) >= from && d.Completed1.slice(0, 10) <= to)
    .map((d) => ({ task: 'T-' + d.DLVid1, workstream: d.Workstream1, action: (notesOf(db, 'coo_deliverables_tb1:' + d.DLVid1).find((n) => String(n.Body1).startsWith('WORK PERFORMED:'))?.Body1 || d.Title1).replace(/^WORK PERFORMED:\s*/, ''),
      status: 'Completed', completed: d.Completed1.slice(0, 10), evidence: T(db, 'files_tb1').filter((f) => f.Ref1 === 'coo_deliverables_tb1:' + d.DLVid1 && f.Kind1 === 'Evidence' && f.Class1 !== 'Restricted').map((f) => f.Name1).join(' | ') || (d.Url1 ? 'Deliverable link' : null) }));
  const pending = T(db, 'coo_deliverables_tb1').filter((d) => d.PRJid1 === prjId && ['In Progress', 'For Review', 'Blocked', 'On Hold'].includes(d.Status1)).map((d) => {
    const n = notesOf(db, 'coo_deliverables_tb1:' + d.DLVid1).filter((x) => /^(BLOCKED|ON HOLD):/.test(x.Body1)).pop();
    return { task: 'T-' + d.DLVid1, workstream: d.Workstream1, item: d.Title1, status: d.Status1, reason: n ? n.Body1.split('\n')[0] : d.Status1 === 'For Review' ? 'In QA / client review' : 'In progress', dependency: null, owner: userName(db, d.ProducerUid1), target: n?.Due1 || d.Due1 };
  });
  const plan = T(db, 'coo_deliverables_tb1').filter((d) => d.PRJid1 === prjId && ['Not Started', 'In Progress'].includes(d.Status1)).slice(0, 30).map((d) => ({ task: 'T-' + d.DLVid1, workstream: d.Workstream1, item: d.Title1, due: d.Due1 }));
  const decisions = T(db, 'coo_deliverables_tb1').filter((d) => d.PRJid1 === prjId && d.Status1 === 'For Review' && d.ClientReq1 && lastQa(db, d.DLVid1)?.Result1 === 'Pass').map((d) => ({ task: 'T-' + d.DLVid1, item: d.Title1 }));
  return { accomplishments: acc, pending, plan, decisions };
}
const parse = (s, d) => { try { return JSON.parse(s) ?? d; } catch (e) { return d; } };

export const OFFLINE = {
  // ---------------- 00 overview ----------------
  'overview.daily': (db, p, app) => {
    const rows = tasksIn(db, app).map((d) => taskRow(db, d)); const t = today();
    const blocked = rows.filter((d) => d.Status1 === 'Blocked').map((d) => { const n = notesOf(db, 'coo_deliverables_tb1:' + d.DLVid1).filter((x) => x.Type1 === 'Blocker').pop();
      return { ...d, blocker: n ? n.Body1.split('\n')[0] : null, target: n?.Due1 || null, owner: n && /DEPENDENCY OWNER: ([^\n]+)/.test(n.Body1) ? n.Body1.match(/DEPENDENCY OWNER: ([^\n]+)/)[1] : null }; });
    const cut = addDays(t, -1) + ' 23:59:59';
    return { date: t, dueToday: rows.filter((d) => OPEN.includes(d.Status1) && d.Due1 === t), overdue: rows.filter((d) => ['Not Started', 'In Progress', 'For Review', 'Blocked'].includes(d.Status1) && d.Due1 < t),
      blocked, waitingReview: rows.filter((d) => d.Status1 === 'For Review' && d.Submitted1 && d.Submitted1 < cut),
      security: T(db, 'coo_defects_tb1').filter((f) => f.Security1 && ['Open', 'Fixed', 'Reopened'].includes(f.Status1)).length,
      notices: app.can('coo.notices.send') ? T(db, 'tasks_tb1').filter((x) => x.Type1 === 'CLIENT_NOTICE' && x.Status1 === 'Open').length : null,
      checkin: T(db, 'tasks_tb1').filter((x) => x.Type1 === 'CHECKIN' && x.Status1 === 'Open' && x.AssignUid1 === app.me.Uid1) };
  },
  'overview.weekly': (db, p) => {
    const mon = monday(p.date || today()); const sun = addDays(mon, 6);
    const inWeek = (dt) => dt && dt.slice(0, 10) >= mon && dt.slice(0, 10) <= sun;
    const divisions = DELIVERY.map((dv) => {
      const prj = T(db, 'coo_projects_tb1').filter((x) => PKG_DIV[x.Package1] === dv).map((x) => x.PRJid1);
      const dl = T(db, 'coo_deliverables_tb1').filter((d) => prj.includes(d.PRJid1));
      const done = dl.filter((d) => d.Status1 === 'Completed' && inWeek(d.Completed1));
      const r1s = T(db, 'coo_qa_tb1').filter((q) => q.Round1 === 1 && ['Pass', 'Fail'].includes(q.Result1) && inWeek(q.Completed1) && dl.some((d) => d.DLVid1 === q.DLVid1));
      const defs = {}; for (const f of T(db, 'coo_defects_tb1').filter((x) => inWeek(x.DEFdate1) && r1s.length >= 0 && dl.some((d) => defectsOf(db, d.DLVid1).some((y) => y.DEFid1 === x.DEFid1)))) defs[f.Severity1] = (defs[f.Severity1] || 0) + 1;
      const staff = T(db, 'chro_employees_tb1').filter((e) => e.Division1 === dv && e.Status1 !== 'Pre-boarding' && e.Start1 <= sun && (!e.Exit1 || e.Exit1 >= mon));
      const avail = staff.reduce((a, e) => a + availWeek(db, e.AccountUid1, mon), 0);
      const act = sumH(T(db, 'coo_timesheets_tb1').filter((t) => t.Status1 !== 'Rejected' && t.Work1 >= mon && t.Work1 <= sun && staff.some((e) => e.AccountUid1 === t.Uid1)));
      const util = avail ? r1(act * 100 / avail) : null; const open = dl.filter((d) => OPEN.includes(d.Status1));
      return { Division1: dv, completed: done.length, onTime: done.filter((d) => d.Completed1.slice(0, 10) <= d.Due1).length, firstPass: r1s.filter((q) => q.Result1 === 'Pass').length, firstOf: r1s.length,
        defects: defs, open: open.length, overdue: open.filter((d) => d.Due1 < today()).length, blocked: open.filter((d) => d.Status1 === 'Blocked').length, utilization: util, band: band(util), staff: staff.length, loggedH: act.toFixed(2), availableH: avail.toFixed(2) };
    });
    const trend = [7, 6, 5, 4, 3, 2, 1, 0].map((k) => { const wm = addDays(mon, -7 * k); const we = addDays(wm, 6); const x = T(db, 'coo_deliverables_tb1').filter((d) => d.Status1 === 'Completed' && d.Completed1 && d.Completed1.slice(0, 10) >= wm && d.Completed1.slice(0, 10) <= we);
      return { week: wm, completed: x.length, onTime: x.filter((d) => d.Completed1.slice(0, 10) <= d.Due1).length }; });
    return { from: mon, to: sun, divisions, trend, tickets: { opened: T(db, 'coo_tickets_tb1').filter((t) => inWeek(t.TKTdate1)).length, resolved: T(db, 'coo_tickets_tb1').filter((t) => inWeek(t.Resolved1)).length } };
  },
  'overview.monthly': (db, p) => {
    const per = p.period || lastMonth(); const s = per + '-01'; const e = endOf(per);
    const done = T(db, 'coo_deliverables_tb1').filter((d) => d.Status1 === 'Completed' && d.Completed1 && d.Completed1.slice(0, 10) >= s && d.Completed1.slice(0, 10) <= e);
    const sent = T(db, 'coo_reports_tb1').filter((r) => r.Sent1 && r.Sent1.slice(0, 10) >= s && r.Sent1.slice(0, 10) <= e && r.Type1 !== 'Incident');
    const mk = (key, label, num, den) => { const pct = den ? r1(num * 100 / den) : null; return { key, label, num, den, pct, rag: pct === null ? null : pct >= 95 ? 'G' : pct >= 85 ? 'A' : 'R' }; };
    const active = (d) => new Set(T(db, 'vw_contracts1').filter((v) => ['Signed', 'Ended'].includes(v.Status1) && v.Start1 <= d && (!v.End1 || v.End1 >= d)).map((v) => v.CLIid1));
    const before = active(addDays(s, -1)); const nowA = active(e);
    const exc = T(db, 'coo_deliverables_tb1').filter((d) => ['Not Started', 'In Progress', 'For Review', 'Blocked'].includes(d.Status1) && d.Due1 < addDays(today(), -14)).slice(0, 15)
      .map((d) => ({ kind: 'Task overdue > 14 days', ref: '#/projects/task/' + d.DLVid1, text: `T-${d.DLVid1}: ${d.Title1}` }));
    return { period: per, accountability: [mk('scope', 'Scope compliance (completed without an unordered change request)', done.length, done.length), mk('reports', 'Client reports sent on time (≤ 7 days after the period)', sent.filter((r) => r.Sent1.slice(0, 10) <= addDays(r.To1, 7)).length, sent.length),
      mk('retention', 'Retention (clients still active)', [...before].filter((c) => nowA.has(c)).length, before.size), mk('concerns', 'Concerns resolved', 0, 0)], exceptions: exc };
  },
  'overview.worklist': (db, p, app) => {
    const u = app.me.Uid1; const w = {};
    w.myTasks = T(db, 'coo_deliverables_tb1').filter((d) => d.ProducerUid1 === u && ['Not Started', 'In Progress', 'Blocked'].includes(d.Status1)).map((d) => taskRow(db, d));
    if (app.can('coo.qa.review')) w.myReviews = T(db, 'coo_qa_tb1').filter((q) => q.ReviewerUid1 === u && (q.Result1 === null || q.Result1 === 'Hold') && taskById(db, q.DLVid1)?.Status1 === 'For Review').map((q) => ({ ...q, ...taskRow(db, taskById(db, q.DLVid1)) }));
    if (app.can('coo.qa.assign')) w.needReviewer = tasksIn(db, app).filter((d) => d.Status1 === 'For Review' && step(db, d) === 'AWAITING REVIEWER').map((d) => taskRow(db, d));
    if (app.can('coo.timesheets.approve')) w.timesheets = new Set(T(db, 'coo_timesheets_tb1').filter((t) => t.Status1 === 'Submitted' && t.Uid1 !== u).map((t) => t.Uid1 + ':' + t.PRJid1 + ':' + monday(t.Work1))).size;
    if (app.can('coo.clientreview.send')) w.toClient = tasksIn(db, app).filter((d) => step(db, d) === 'QA PASS // SEND TO CLIENT').map((d) => taskRow(db, d));
    return w;
  },
  // ---------------- 01 onboarding + scope ----------------
  'onboarding.intake': (db) => T(db, 'vw_contracts1').filter((v) => v.Status1 === 'Signed' && !T(db, 'coo_projects_tb1').some((p) => p.CTRid1 === v.CTRid1)).map((v) => {
    const c = cli(db, v.CLIid1); const ct = T(db, 'cgo_contracts_tb1').find((x) => x.CTRid1 === v.CTRid1) || {};
    const pk = [...new Set(T(db, 'cgo_prolines_tb1').filter((l) => l.PROid1 === ct.PROid1).map((l) => T(db, 'cgo_services_tb1').find((s) => s.SRVid1 === l.SRVid1)?.Code1).filter(Boolean))];
    return { ...v, Regulated1: c.Regulated1, AiLimit1: c.AiLimit1, AcctName: userName(db, v.AcctUid1), packages: pk.map((x) => ({ Code1: x })), ready: v.Activation1 === 'Approved', waiting: v.Activation1 === 'Approved' ? null : `WAITING ON 50% DEPOSIT / CFO (ACTIVATION ${String(v.Activation1 || 'NOT REQUESTED').toUpperCase()})` };
  }),
  'onboarding.list': (db, p, app) => scoped(db, app).filter((x) => x.Status1 === 'Onboarding').map((x) => { const pr = project(db, x); const items = T(db, 'tasks_tb1').filter((t) => t.Type1 === 'CLIENT_ONBOARD' && t.Ref1 === 'coo_projects_tb1:' + x.PRJid1);
    return { ...pr, items: items.length, done: items.filter((t) => t.Status1 === 'Done').length, Workforce: latestTask(db, 'WORKFORCE', 'coo_projects_tb1:' + x.PRJid1)?.Status1 || null }; }),
  'onboarding.get': (db, p) => {
    const pr = prjById(db, p.id); const ref = 'coo_projects_tb1:' + pr.PRJid1;
    const items = T(db, 'tasks_tb1').filter((t) => t.Type1 === 'CLIENT_ONBOARD' && t.Ref1 === ref); const wf = latestTask(db, 'WORKFORCE', ref);
    const kick = notesOf(db, ref).filter((n) => n.Type1 === 'Kickoff');
    const checks = [{ label: 'Client onboarding checklist complete', ok: items.length > 0 && items.every((t) => t.Status1 === 'Done'), detail: `${items.filter((t) => t.Status1 === 'Done').length} / ${items.length} items Done` },
      { label: 'Workforce approved by the CHRO (WORKFORCE)', ok: wf?.Status1 === 'Approved', detail: wf ? `TSK-${wf.TSKid1} ${wf.Status1}` : 'Not requested' },
      { label: 'Recurring service owner set', ok: !!pr.RecurringUid1, detail: pr.RecurringName }, { label: 'At least one task planned', ok: T(db, 'coo_deliverables_tb1').some((d) => d.PRJid1 === pr.PRJid1), detail: '' },
      { label: 'Kickoff recorded', ok: !!pr.Kickoff1 && kick.length > 0, detail: pr.Kickoff1 || 'No date' }];
    if (pr.Regulated1) { checks.push({ label: 'REGULATED // signed DPA / HIPAA BAA on the contract', ok: T(db, 'files_tb1').some((f) => f.Ref1 === 'cgo_contracts_tb1:' + pr.CTRid1 && f.Kind1 === 'DPA'), detail: '' },
      { label: 'REGULATED // PIA approved by the DPO', ok: false, detail: 'Missing (the DPO files it in the CTO system)' }); }
    return { ...pr, checks, ready: checks.every((c) => c.ok), checklist: items.map((t) => ({ ...t, DoneBy: userName(db, t.DoneUid1) })), workforce: T(db, 'tasks_tb1').filter((t) => t.Type1 === 'WORKFORCE' && t.Ref1 === ref),
      access: T(db, 'tasks_tb1').filter((t) => ['ACCESS_GRANT', 'ACCESS_REVOKE'].includes(t.Type1) && t.Ref1 === 'cgo_clients_tb1:' + pr.CLIid1), kickoff: kick.map((n) => ({ ...n, Author: userName(db, n.Uid1) })) };
  },
  'scope.list': (db) => T(db, 'tasks_tb1').filter((t) => t.ToSys1 === 'coo' && t.Type1 === 'SCOPE').map((t) => ({ ...t, RaisedBy: userName(db, t.Uid1) })).sort((a, b) => (a.Status1 === 'Open' ? -1 : 1) - (b.Status1 === 'Open' ? -1 : 1)),
  'scope.get': (db, p) => {
    const t = T(db, 'tasks_tb1').find((x) => x.TSKid1 === Number(p.id)); const pid = Number(String(t.Ref1).split(':')[1]);
    const pr = T(db, 'cgo_proposals_tb1').find((x) => x.PROid1 === pid) || {};
    const lines = T(db, 'cgo_prolines_tb1').filter((l) => l.PROid1 === pid).map((l) => ({ ...l, Code1: T(db, 'cgo_services_tb1').find((s) => s.SRVid1 === l.SRVid1)?.Code1 }));
    const c = T(db, 'cgo_clients_tb1').find((x) => x.Company1 && String(t.Title1).includes(x.Company1)) || {};
    return { ...t, RaisedBy: userName(db, t.Uid1), proposal: { ...pr, Company1: c.Company1, Industry1: c.Industry1, Regulated1: c.Regulated1, AiLimit1: c.AiLimit1, piaNeeded: !!c.Regulated1 }, lines,
      schedules: [...new Set(lines.map((l) => l.Code1).filter(Boolean))].map((code) => ({ Code1: code, division: PKG_DIV[code], workstreams: setting(db, 'coo.workstreams.' + code, {}), staff: 0, nextWeekAvailable: 0, nextWeekAllocated: 0, nextWeekPct: null })), cto: null };
  },
  // ---------------- 02 projects & tasks ----------------
  'projects.list': (db, p, app) => mockList(scoped(db, app).map((x) => { const pr = project(db, x); const dl = T(db, 'coo_deliverables_tb1').filter((d) => d.PRJid1 === x.PRJid1 && OPEN.includes(d.Status1));
    return { ...pr, openTasks: dl.length, overdue: dl.filter((d) => d.Due1 < today()).length, blocked: dl.filter((d) => d.Status1 === 'Blocked').length, actualHrs: sumH(T(db, 'coo_timesheets_tb1').filter((t) => t.PRJid1 === x.PRJid1 && t.Status1 === 'Approved')).toFixed(2) }; }),
  { ...p, per: p.per || 25 }, { search: ['Code1', 'Name1', 'Company1'], filters: { status: 'Status1', package: 'Package1', health: 'Health1' }, sortable: { code: 'Code1', client: 'Company1', status: 'Status1', due: 'Due1', start: 'Start1', health: 'Health1' } }),
  'projects.get': (db, p, app) => {
    const pr = prjById(db, p.id); const tasks = T(db, 'coo_deliverables_tb1').filter((d) => d.PRJid1 === pr.PRJid1).map((d) => taskRow(db, d));
    const ts = T(db, 'coo_timesheets_tb1').filter((t) => t.PRJid1 === pr.PRJid1); const approved = sumH(ts.filter((t) => t.Status1 === 'Approved'));
    const wk = monday(today()); const team = {};
    for (const a of T(db, 'coo_allocations_tb1').filter((x) => x.PRJid1 === pr.PRJid1 && x.Week1 >= wk && Number(x.Hours1) > 0)) { const t = team[a.WorkerUid1] ||= { WorkerUid1: a.WorkerUid1, Unamefull1: userName(db, a.WorkerUid1), Title1: T(db, 'chro_employees_tb1').find((e) => e.AccountUid1 === a.WorkerUid1)?.Title1, thisWeek: 0, planned: 0 }; t.planned += Number(a.Hours1); if (a.Week1 === wk) t.thisWeek += Number(a.Hours1); }
    return { ...pr, tasks, hours: { approved: approved.toFixed(2), pending: sumH(ts.filter((t) => ['Draft', 'Submitted'].includes(t.Status1))).toFixed(2) }, hoursPct: Number(pr.BudgetHrs1) ? r1(approved * 100 / Number(pr.BudgetHrs1)) : null,
      team: Object.values(team), health: notesOf(db, 'coo_projects_tb1:' + pr.PRJid1).filter((n) => n.Type1 === 'Health').reverse().map((n) => ({ ...n, Author: userName(db, n.Uid1) })),
      milestones: tasks.filter((t) => t.Milestone1), templates: setting(db, 'coo.workstreams.' + pr.Package1, { Setup: [], Monthly: [] }), canManage: app.can('coo.projects.manage'), canLead: app.canAny(['coo.projects.manage', 'coo.tasks.assign']) };
  },
  'projects.board': (db, p, app) => tasksIn(db, app).filter((d) => (!p.mine || d.ProducerUid1 === app.me.Uid1) && (d.Status1 !== 'Completed' || (d.Completed1 || '') >= addDays(today(), -14)) && d.Status1 !== 'Cancelled').map((d) => taskRow(db, d)),
  'projects.tasks': (db, p, app) => mockList(tasksIn(db, app).filter((d) => (!p.mine || d.ProducerUid1 === app.me.Uid1) && (!p.overdue || (OPEN.includes(d.Status1) && d.Due1 < today()))).map((d) => taskRow(db, d)), p,
    { search: ['Title1', 'Workstream1', 'Project', 'Company1'], filters: { status: 'Status1', priority: 'Priority1', phase: 'Phase1' }, sortable: { id: 'DLVid1', due: 'Due1', status: 'Status1', project: 'Project', priority: 'Priority1' } }),
  'projects.task': (db, p, app) => {
    const d = taskById(db, p.id); const row = taskRow(db, d); const pr = prjById(db, d.PRJid1);
    return { ...row, AssignedBy: userName(db, d.Uid1), project: pr, qa: qas(db, d.DLVid1).map((q) => ({ ...q, ReviewerName: userName(db, q.ReviewerUid1), AssignedBy: userName(db, q.Uid1) })), defects: defectsOf(db, d.DLVid1),
      gaps: submitGaps(db, d), gate: null, gateTask: ['Architecture', 'UI/UX'].includes(d.Workstream1) ? latestTask(db, 'SCOPE', 'coo_deliverables_tb1:' + d.DLVid1) : null, exception: latestTask(db, 'QA_EXCEPTION', 'coo_deliverables_tb1:' + d.DLVid1),
      hours: sumH(T(db, 'coo_timesheets_tb1').filter((t) => t.DLVid1 === d.DLVid1)).toFixed(2), sentForClient: sentForClient(db, d.DLVid1), canWork: d.ProducerUid1 === app.me.Uid1 || app.canAny(['coo.projects.manage', 'coo.tasks.assign']),
      canLead: app.canAny(['coo.projects.manage', 'coo.tasks.assign']) };
  },
  // ---------------- 03 QA ----------------
  'qa.queue': (db, p, app) => tasksIn(db, app).filter((d) => d.Status1 === 'For Review').map((d) => { const q = lastQa(db, d.DLVid1); const r = taskRow(db, d);
    return { ...r, round: q ? { QAid1: q.QAid1, Round1: q.Round1, Result1: q.Result1, ReviewerUid1: q.ReviewerUid1, Reviewer: q.ReviewerName } : null, mine: !!q && q.ReviewerUid1 === app.me.Uid1 && [null, 'Hold'].includes(q.Result1),
      waitingHrs: d.Submitted1 ? Math.max(0, Math.round((Date.now() - Date.parse(d.Submitted1.replace(' ', 'T'))) / 36e5)) : 0 }; })
    .filter((r) => (!p.mine || r.mine) && (!p.step || r.step === p.step)),
  'qa.get': (db, p, app) => {
    const d = taskById(db, p.id); const pr = prjById(db, d.PRJid1); const q = lastQa(db, d.DLVid1);
    return { ...taskRow(db, d), ProducerName: userName(db, d.ProducerUid1), project: pr, rounds: qas(db, d.DLVid1).map((x) => ({ ...x, ReviewerName: userName(db, x.ReviewerUid1), AssignedBy: userName(db, x.Uid1) })),
      defects: defectsOf(db, d.DLVid1).map((f) => ({ ...f, VerifiedBy: userName(db, f.VerifyUid1) })), checklist: qaChecklist(db, pr.Package1),
      intake: [{ label: 'Task ID', ok: true, detail: 'T-' + d.DLVid1 }, { label: 'Approved scope (Scope1)', ok: !!d.Scope1 }, { label: 'Acceptance criteria', ok: !!d.Criteria1 }, { label: 'Owner (producer)', ok: true, detail: userName(db, d.ProducerUid1) },
        { label: 'Version', ok: !!d.Version1, detail: d.Version1 }, { label: 'Deadline', ok: !!d.Due1, detail: d.Due1 }, { label: 'Evidence (link or Evidence file)', ok: !submitGaps(db, d).some((g) => g.startsWith('Deliverable')) }],
      blocking: defectsOf(db, d.DLVid1).filter((f) => f.Severity1 !== 'Observation' && ['Open', 'Fixed', 'Reopened'].includes(f.Status1)).length, exception: latestTask(db, 'QA_EXCEPTION', 'coo_deliverables_tb1:' + d.DLVid1),
      canReview: !!q && q.ReviewerUid1 === app.me.Uid1 && [null, 'Hold'].includes(q.Result1) && app.can('coo.qa.review'), canTest: app.can('coo.qa.test'), note: 'QA CLEARANCE IS NOT CLIENT ACCEPTANCE AND NOT FINANCIAL AUTHORIZATION' };
  },
  'qa.defects': (db, p, app) => mockList(tasksIn(db, app).flatMap((d) => defectsOf(db, d.DLVid1).map((f) => ({ ...f, Task: d.Title1, Project: T(db, 'coo_projects_tb1').find((x) => x.PRJid1 === d.PRJid1)?.Code1 })))
    .filter((f) => (!p.open || ['Open', 'Fixed', 'Reopened'].includes(f.Status1)) && (!p.mine || f.AssignUid1 === app.me.Uid1)), p, { search: ['Title1', 'Project'], filters: { status: 'Status1', severity: 'Severity1' }, sortable: { id: 'DEFid1', due: 'Due1', status: 'Status1', severity: 'Severity1' } }),
  'qa.exceptions': (db) => T(db, 'tasks_tb1').filter((t) => t.Type1 === 'QA_EXCEPTION').map((t) => ({ ...t, FromName: userName(db, t.Uid1) })),
  'qa.report': (db, p) => {
    const per = p.period || lastMonth(); const s = per + '-01'; const e = endOf(per); const inP = (x) => x && x.slice(0, 10) >= s && x.slice(0, 10) <= e;
    const done = T(db, 'coo_qa_tb1').filter((q) => ['Pass', 'Fail'].includes(q.Result1) && inP(q.Completed1)); const r1s = done.filter((q) => q.Round1 === 1); const rt = done.filter((q) => q.Round1 > 1);
    const open = {}; for (const f of T(db, 'coo_defects_tb1').filter((x) => ['Open', 'Fixed', 'Reopened'].includes(x.Status1))) { const o = open[f.Severity1] ||= { Severity1: f.Severity1, n: 0, security: 0 }; o.n++; o.security += f.Security1 ? 1 : 0; }
    return { period: per, reviewed: new Set(done.map((q) => q.DLVid1)).size, firstPass: { pass: r1s.filter((q) => q.Result1 === 'Pass').length, of: r1s.length }, openBySeverity: Object.values(open), repeat: [],
      retests: { pass: rt.filter((q) => q.Result1 === 'Pass').length, fail: rt.filter((q) => q.Result1 === 'Fail').length, of: rt.length }, turnaround: { hours: null, of: 0 }, holds: T(db, 'coo_qa_tb1').filter((q) => q.Result1 === 'Hold').length,
      exceptions: T(db, 'tasks_tb1').filter((t) => t.Type1 === 'QA_EXCEPTION' && inP(t.TSKdate1)) };
  },
  // ---------------- 04 acceptance & handover ----------------
  'acceptance.list': (db, p, app) => {
    const out = { toSend: [], waiting: [], decided: [] };
    for (const d of tasksIn(db, app).filter((x) => x.ClientReq1)) {
      const r = taskRow(db, d); const q = lastQa(db, d.DLVid1);
      if (d.Status1 === 'For Review' && q?.Result1 === 'Pass') { r.qa = { Round1: q.Round1, Reviewer: q.ReviewerName, Completed1: q.Completed1 }; r.sentOn = sentForClient(db, d.DLVid1) ? d.Submitted1 : null; out[r.sentOn ? 'waiting' : 'toSend'].push(r); }
      else if (d.ClientDecision1) out.decided.push(r);
    }
    out.decided = out.decided.slice(-40).reverse();
    return out;
  },
  'acceptance.handovers': (db, p, app) => scoped(db, app).filter((x) => ['Active', 'Handover'].includes(x.Status1)).map((x) => { const s = T(db, 'coo_deliverables_tb1').filter((d) => d.PRJid1 === x.PRJid1 && d.Phase1 === 'Setup' && d.Status1 !== 'Cancelled');
    return { ...project(db, x), setupN: s.length, setupDone: s.filter((d) => d.Status1 === 'Completed').length }; }),
  'acceptance.handover': (db, p) => {
    const pr = prjById(db, p.id); const s = T(db, 'coo_deliverables_tb1').filter((d) => d.PRJid1 === pr.PRJid1 && d.Phase1 === 'Setup');
    return { ...pr, checks: [{ label: 'All setup tasks Completed (verified)', ok: s.length > 0 && s.every((d) => ['Completed', 'Cancelled'].includes(d.Status1)), detail: `${s.filter((d) => ['Completed', 'Cancelled'].includes(d.Status1)).length} / ${s.length}` },
      { label: 'Defects closed (verified) or waived', ok: true, detail: '' }, { label: 'Client acceptance recorded where required', ok: true, detail: '' }, { label: 'Recurring service owner confirmed', ok: !!pr.RecurringUid1, detail: pr.RecurringName }],
    release: setting(db, 'qa.release_checklist', []), log: notesOf(db, 'coo_projects_tb1:' + pr.PRJid1).filter((n) => n.Type1 === 'Timeline').map((n) => ({ ...n, Author: userName(db, n.Uid1) })) };
  },
  // ---------------- 05 timesheets ----------------
  'timesheets.week': (db, p, app) => {
    const wk = monday(p.week || today()); const end = addDays(wk, 6); const u = app.me.Uid1;
    const rows = T(db, 'coo_timesheets_tb1').filter((t) => t.Uid1 === u && t.Work1 >= wk && t.Work1 <= end).map((t) => ({ ...t, Project: T(db, 'coo_projects_tb1').find((x) => x.PRJid1 === t.PRJid1)?.Code1, Task: taskById(db, t.DLVid1)?.Title1 }));
    const projects = T(db, 'coo_projects_tb1').filter((x) => ['Onboarding', 'Active', 'On Hold', 'Handover', 'Recurring'].includes(x.Status1) && (x.PmUid1 === u || x.RecurringUid1 === u
      || T(db, 'coo_allocations_tb1').some((a) => a.PRJid1 === x.PRJid1 && a.WorkerUid1 === u && Number(a.Hours1) > 0) || T(db, 'coo_deliverables_tb1').some((d) => d.PRJid1 === x.PRJid1 && d.ProducerUid1 === u)))
      .map((x) => ({ PRJid1: x.PRJid1, Code1: x.Code1, Name1: x.Name1, tasks: T(db, 'coo_deliverables_tb1').filter((d) => d.PRJid1 === x.PRJid1 && d.ProducerUid1 === u && OPEN.includes(d.Status1)) }));
    return { week: wk, end, rows, projects, allocations: T(db, 'coo_allocations_tb1').filter((a) => a.WorkerUid1 === u && a.Week1 === wk && Number(a.Hours1) > 0).map((a) => ({ ...a, Code1: T(db, 'coo_projects_tb1').find((x) => x.PRJid1 === a.PRJid1)?.Code1 })),
      weekTotal: sumH(rows).toFixed(2), available: availWeek(db, u, wk).toFixed(2), locked: rows.some((r) => r.Status1 === 'Approved') };
  },
  'timesheets.approvals': (db, p, app) => {
    const g = {};
    for (const t of T(db, 'coo_timesheets_tb1').filter((x) => x.Status1 === 'Submitted' && x.Uid1 !== app.me.Uid1)) {
      const prj = T(db, 'coo_projects_tb1').find((x) => x.PRJid1 === t.PRJid1); if (app.me.Utype1 !== 'COO' && prj.PmUid1 !== app.me.Uid1 && prj.DivUid1 !== app.me.Uid1) continue;
      const k = `${t.Uid1}:${t.PRJid1}:${monday(t.Work1)}`; const e = T(db, 'chro_employees_tb1').find((x) => x.AccountUid1 === t.Uid1) || {};
      const r = g[k] ||= { Uid1: t.Uid1, Unamefull1: userName(db, t.Uid1), Title1: e.Title1, Division1: e.Division1, PRJid1: t.PRJid1, Project: prj.Code1, week: monday(t.Work1), hours: 0, billable: 0, detail: [] };
      r.hours += Number(t.Hours1); r.billable += t.Billable1 ? Number(t.Hours1) : 0; r.detail.push({ ...t, Task: taskById(db, t.DLVid1)?.Title1 });
    }
    return Object.values(g);
  },
  'timesheets.missing': (db) => {
    const last = addDays(monday(today()), -7); const end = addDays(last, 6);
    const who = [...new Set(T(db, 'coo_allocations_tb1').filter((a) => a.Week1 === last && Number(a.Hours1) > 0).map((a) => a.WorkerUid1))];
    const rows = who.filter((u) => !T(db, 'coo_timesheets_tb1').some((t) => t.Uid1 === u && t.Work1 >= last && t.Work1 <= end && ['Submitted', 'Approved'].includes(t.Status1)))
      .map((u) => { const e = T(db, 'chro_employees_tb1').find((x) => x.AccountUid1 === u) || {}; return { Uid1: u, Unamefull1: userName(db, u), Title1: e.Title1, Division1: e.Division1, draft: sumH(T(db, 'coo_timesheets_tb1').filter((t) => t.Uid1 === u && t.Work1 >= last && t.Work1 <= end)) }; });
    return { week: last, level: new Date().getDay() >= 3 || new Date().getDay() === 0 ? 'R' : 'A', rows, rule: 'Amber on Monday, Red from Wednesday' };
  },
  // ---------------- 06 capacity ----------------
  'capacity.heatmap': (db, p) => {
    const cur = monday(today()); const start = addDays(cur, -35); const weeks = Array.from({ length: 10 }, (_, i) => addDays(start, 7 * i));
    const staff = T(db, 'chro_employees_tb1').filter((e) => [...DELIVERY, 'OPS', 'TECHSUP'].includes(e.Division1) && e.Status1 !== 'Pre-boarding' && (!p.division || e.Division1 === p.division) && (!e.Exit1 || e.Exit1 >= start));
    const div = {};
    const people = staff.map((e) => { let streak = 0;
      const cells = weeks.map((wk) => { const av = availWeek(db, e.AccountUid1, wk); const al = sumH(T(db, 'coo_allocations_tb1').filter((a) => a.WorkerUid1 === e.AccountUid1 && a.Week1 === wk));
        const ac = sumH(T(db, 'coo_timesheets_tb1').filter((t) => t.Uid1 === e.AccountUid1 && t.Work1 >= wk && t.Work1 <= addDays(wk, 6) && t.Status1 !== 'Rejected')); const past = wk < cur; const basis = past ? ac : al;
        const pct = av > 0 ? r1(basis * 100 / av) : null; if (past) streak = pct !== null && pct > 90 ? streak + 1 : 0;
        const d = (div[e.Division1] ||= {}); const x = (d[wk] ||= { avail: 0, basis: 0 }); x.avail += av; x.basis += basis;
        return { week: wk, available: av, allocated: al, actual: ac, pct, basis: past ? 'actual' : 'allocated', band: band(pct) }; });
      return { Uid1: e.AccountUid1, Unamefull1: userName(db, e.AccountUid1), Title1: e.Title1, Division1: e.Division1, cells, over90Streak: streak }; });
    const divisions = Object.entries(div).map(([dv, byW]) => { let streak = 0; const cells = weeks.map((wk) => { const x = byW[wk] || { avail: 0, basis: 0 }; const pct = x.avail ? r1(x.basis * 100 / x.avail) : null; if (wk < cur) streak = pct !== null && pct > 90 ? streak + 1 : 0; return { week: wk, pct, band: band(pct), available: x.avail, basis: x.basis }; });
      return { Division1: dv, cells, over90Streak: streak, hiringSignal: streak >= 3 }; });
    return { weeks, current: cur, people, divisions, hiringWeeks: 3, note: 'Past weeks: logged time vs available. This week and later: allocated vs available. Available = weekly hours minus approved leave.' };
  },
  'capacity.workforce': (db) => T(db, 'tasks_tb1').filter((t) => t.Type1 === 'WORKFORCE').slice(-30).reverse().map((t) => { const pr = T(db, 'coo_projects_tb1').find((x) => 'coo_projects_tb1:' + x.PRJid1 === t.Ref1) || {}; return { ...t, PRJid1: pr.PRJid1, Code1: pr.Code1, RequestedBy: userName(db, t.Uid1) }; }),
  'capacity.project': (db, p) => T(db, 'coo_allocations_tb1').filter((a) => a.PRJid1 === Number(p.id) && a.Week1 >= addDays(monday(today()), -14)).map((a) => ({ ...a, Unamefull1: userName(db, a.WorkerUid1), Title1: T(db, 'chro_employees_tb1').find((e) => e.AccountUid1 === a.WorkerUid1)?.Title1 })),
  // ---------------- 07 reports ----------------
  'reports.schedule': (db, p, app) => scoped(db, app).filter((x) => ['Active', 'Handover', 'Recurring', 'On Hold'].includes(x.Status1)).map((x) => {
    const pr = project(db, x); const reps = T(db, 'coo_reports_tb1').filter((r) => r.PRJid1 === x.PRJid1 && r.Status1 !== 'Superseded').sort((a, b) => b.To1.localeCompare(a.To1)); const last = reps[0] || null;
    const lm = lastMonth(); const next = !last || last.To1 < endOf(lm) || last.Status1 !== 'Sent' ? { type: pr.Cadence1 || 'Monthly', from: lm + '-01', to: endOf(lm), due: addDays(endOf(lm), 7) } : null;
    const days = next ? Math.round((Date.parse(next.due) - Date.parse(today())) / 864e5) : null;
    return { ...pr, last, next, draft: last && last.Status1 !== 'Sent' ? last : null, daysLeft: days, flag: next === null ? 'G' : days < 0 ? 'R' : days <= 2 ? 'A' : 'G' };
  }),
  'reports.list': (db, p, app) => { const ids = new Set(scoped(db, app).map((x) => x.PRJid1));
    return mockList(T(db, 'coo_reports_tb1').filter((r) => ids.has(r.PRJid1)).map((r) => { const pr = T(db, 'coo_projects_tb1').find((x) => x.PRJid1 === r.PRJid1); return { ...r, Project: pr.Code1, Package1: pr.Package1, Company1: ctr(db, pr.CTRid1).Company1, PreparedBy: userName(db, r.Uid1) }; }),
      { ...p, sort: p.sort || '-To1' }, { search: ['Project', 'Company1'], filters: { status: 'Status1', type: 'Type1' }, sortable: { id: 'REPid1', to: 'To1', status: 'Status1', project: 'Project' } }); },
  'reports.get': (db, p, app) => {
    const r = T(db, 'coo_reports_tb1').find((x) => x.REPid1 === Number(p.id)); const pr = prjById(db, r.PRJid1); const reg = parse(r.Snapshot1, null) || register(db, r.PRJid1, r.From1, r.To1);
    return { ...r, project: pr, Kpis1: parse(r.Kpis1, []), register: reg, frozen: !!r.Snapshot1, qaChecklist: setting(db, 'coo.report_qa_checklist', []), PreparedBy: userName(db, r.Uid1), QaBy: userName(db, r.QaUid1), ApprovedBy: userName(db, r.ApproveUid1),
      fileName: `KAMTEAM_${String(pr.Company1).replace(/\W+/g, '')}_${pr.Package1}_${r.Type1}_${r.To1}_v${String(r.Version1).padStart(2, '0')}.pdf`,
      trace: (reg.accomplishments || []).map((x) => ({ task: x.task, evidence: !!x.evidence, inPeriod: x.completed >= r.From1 && x.completed <= r.To1 })),
      versions: T(db, 'coo_reports_tb1').filter((x) => x.PRJid1 === r.PRJid1 && x.From1 === r.From1 && x.To1 === r.To1), retry: latestTask(db, 'ISSUE', 'coo_reports_tb1:' + r.REPid1),
      canQa: app.can('coo.reports.qa') && r.Uid1 !== app.me.Uid1, canApprove: app.can('coo.reports.approve') && r.Uid1 !== app.me.Uid1 };
  },
  // ---------------- 08 support ----------------
  'support.list': (db, p, app) => {
    const sla = setting(db, 'coo.sla_hours', {});
    let rows = T(db, 'coo_tickets_tb1');
    if (app.me.Utype1 === 'ACCTMGR') rows = rows.filter((t) => cli(db, t.CLIid1).AcctUid1 === app.me.Uid1); else if (!app.canAny(['coo.support.manage', 'coo.success.manage'])) rows = rows.filter((t) => t.AssignUid1 === app.me.Uid1);
    rows = rows.filter((t) => (!p.open || ['New', 'Open', 'Waiting on Client'].includes(t.Status1)) && (!p.mine || t.AssignUid1 === app.me.Uid1)).map((t) => { const h = sla[t.Priority1] || { first: 8, resolve: 72 }; const o = Date.parse(t.TKTdate1.replace(' ', 'T'));
      const fd = new Date(o + h.first * 36e5).toISOString().slice(0, 19).replace('T', ' '); const rd = new Date(o + h.resolve * 36e5).toISOString().slice(0, 19).replace('T', ' ');
      return { ...t, Company1: cli(db, t.CLIid1).Company1, Project: T(db, 'coo_projects_tb1').find((x) => x.PRJid1 === t.PRJid1)?.Code1, AssignName: userName(db, t.AssignUid1),
        sla: { firstDue: fd, resolveDue: rd, firstHours: h.first, resolveHours: h.resolve, firstBreach: t.FirstResp1 ? t.FirstResp1 > fd : nowDt() > fd, resolveBreach: t.Resolved1 ? t.Resolved1 > rd : !['Resolved', 'Closed'].includes(t.Status1) && nowDt() > rd } }; });
    return mockList(rows, { ...p, sort: p.sort || '-TKTdate1' }, { search: ['No1', 'Subject1', 'Company1'], filters: { status: 'Status1', type: 'Type1', priority: 'Priority1' }, sortable: { no: 'No1', opened: 'TKTdate1', status: 'Status1', priority: 'Priority1', client: 'Company1' } });
  },
  'support.get': (db, p, app) => {
    const t = T(db, 'coo_tickets_tb1').find((x) => x.TKTid1 === Number(p.id)); const row = OFFLINE['support.list'](db, { per: 500 }, app).rows.find((x) => x.TKTid1 === t.TKTid1) || { ...t, sla: {} };
    const c = cli(db, t.CLIid1);
    return { ...row, AiLimit1: c.AiLimit1, OpenedBy: userName(db, t.Uid1), OpenedType: T(db, 'users_tb1').find((u) => u.Uid1 === t.Uid1)?.Utype1,
      thread: notesOf(db, 'coo_tickets_tb1:' + t.TKTid1).map((n) => ({ ...n, Author: userName(db, n.Uid1), AuthorType: T(db, 'users_tb1').find((u) => u.Uid1 === n.Uid1)?.Utype1 })),
      sales: latestTask(db, 'ISSUE', 'coo_tickets_tb1:' + t.TKTid1), security: latestTask(db, 'SECURITY', 'coo_tickets_tb1:' + t.TKTid1), canHandle: app.can('coo.support.manage') || t.AssignUid1 === app.me.Uid1 };
  },
  'support.clients': (db) => T(db, 'cgo_clients_tb1').filter((c) => ['Onboarding', 'Active', 'Former'].includes(c.Status1)).map((c) => ({ CLIid1: c.CLIid1, Company1: c.Company1, Code1: c.Code1,
    projects: T(db, 'coo_projects_tb1').filter((p) => ctr(db, p.CTRid1).CLIid1 === c.CLIid1).map((p) => ({ PRJid1: p.PRJid1, Code1: p.Code1, Package1: p.Package1 })) })),
  // ---------------- 09 client success ----------------
  'success.health': (db, p, app) => T(db, 'cgo_clients_tb1').filter((c) => ['Onboarding', 'Active'].includes(c.Status1) && (app.me.Utype1 !== 'ACCTMGR' || c.AcctUid1 === app.me.Uid1)).map((c) => ({ ...c, AcctName: userName(db, c.AcctUid1),
    packages: [...new Set(T(db, 'coo_projects_tb1').filter((x) => ctr(db, x.CTRid1).CLIid1 === c.CLIid1).map((x) => x.Package1))].join(','), concerns: T(db, 'tasks_tb1').filter((t) => t.Type1 === 'ISSUE' && t.Ref1 === 'cgo_clients_tb1:' + c.CLIid1 && t.Status1 === 'Open').length,
    health: health(db, c.CLIid1) })).sort((a, b) => 'RAG'.indexOf(a.health.rag) - 'RAG'.indexOf(b.health.rag)),
  'success.client': (db, p) => { const c = cli(db, p.id);
    return { ...c, AcctName: userName(db, c.AcctUid1), health: health(db, c.CLIid1), projects: T(db, 'coo_projects_tb1').filter((x) => ctr(db, x.CTRid1).CLIid1 === c.CLIid1), contracts: T(db, 'vw_contracts1').filter((v) => v.CLIid1 === c.CLIid1),
      concerns: T(db, 'tasks_tb1').filter((t) => t.Type1 === 'ISSUE' && t.Ref1 === 'cgo_clients_tb1:' + c.CLIid1), invoices: T(db, 'cfo_invoices_tb1').filter((i) => ctr(db, i.CTRid1).CLIid1 === c.CLIid1 && ['Approved', 'Sent', 'Partially Paid'].includes(i.Status1)) }; },
  'success.renewals': (db, p, app) => T(db, 'vw_contracts1').filter((v) => v.Status1 === 'Signed' && v.End1 && v.End1 <= addDays(today(), 90) && (app.me.Utype1 !== 'ACCTMGR' || v.AcctUid1 === app.me.Uid1)).map((v) => ({ ...v, daysLeft: Math.round((Date.parse(v.End1) - Date.parse(today())) / 864e5),
    AcctName: userName(db, v.AcctUid1), health: health(db, v.CLIid1).rag, review: T(db, 'tasks_tb1').filter((t) => t.Type1 === 'ISSUE' && t.ToSys1 === 'cgo' && t.Ref1 === 'cgo_contracts_tb1:' + v.CTRid1).pop() || null })),
  'success.offboarding': (db) => T(db, 'vw_contracts1').filter((v) => v.Status1 === 'Ended' && !T(db, 'vw_contracts1').some((x) => x.CLIid1 === v.CLIid1 && x.Status1 === 'Signed')).map((v) => {
    const revs = T(db, 'tasks_tb1').filter((t) => t.Type1 === 'ACCESS_REVOKE' && t.Ref1 === 'cgo_clients_tb1:' + v.CLIid1);
    const steps = [['reconciliation', 'Contract review and final reconciliation (CFO)'], ['access', 'Every KAM user removed from the client\'s systems (ACCESS_REVOKE)'], ['accessList', 'Final access list and handover materials given to the client'],
      ['signoff', 'Client\'s signed offboarding sign-off on file'], ['data', 'Data handed over or deleted per the exit terms // no copy kept'], ['backups', 'Client backups deleted'], ['vault', 'CTO wipes the client\'s vault secrets 30 days after the end']]
      .map(([key, label]) => ({ key, label, ok: key === 'access' ? revs.length > 0 && revs.every((t) => t.Status1 === 'Done') : notesOf(db, 'cgo_clients_tb1:' + v.CLIid1).some((n) => String(n.Body1).startsWith(`OFFBOARDING [${key}]`)),
        detail: key === 'access' ? `${revs.filter((t) => t.Status1 === 'Done').length} / ${revs.length} ACCESS_REVOKE done` : key === 'vault' ? 'CTO system // due ' + addDays(v.End1, 30) : null, recordable: !['access', 'signoff'].includes(key) }));
    return { ...v, steps, done: steps.filter((s) => s.ok).length };
  }),
  // ---------------- 09b continuity ----------------
  'continuity.notices': (db) => T(db, 'tasks_tb1').filter((t) => t.Type1 === 'CLIENT_NOTICE').map((t) => { const s = T(db, 'cto_security_tb1').find((x) => 'cto_security_tb1:' + x.SECid1 === t.Ref1) || {};
    return { ...t, Incident: s.Code1, Company1: cli(db, s.CLIid1).Company1, AssignName: userName(db, t.AssignUid1), updates: 0, every2h: /updates every 2 hours/i.test(t.Title1), nextUpdate: null }; }),
  'continuity.notice': (db, p) => { const t = T(db, 'tasks_tb1').find((x) => x.TSKid1 === Number(p.id)); const s = T(db, 'cto_security_tb1').find((x) => 'cto_security_tb1:' + x.SECid1 === t.Ref1) || {};
    const labels = { what: 'WHAT HAPPENED', when: 'WHEN', affected: 'WHAT WAS AFFECTED', done: 'WHAT KAM HAS DONE', clientShould: 'WHAT YOU SHOULD DO', contact: 'CONTACT', unknown: 'STILL UNKNOWN' };
    return { ...t, Incident: s.Code1, Company1: cli(db, s.CLIid1).Company1, labels, parts: { what: String(t.Note1 || '').replace(/^NOTICE:\s*/i, ''), when: '', affected: '', done: '', clientShould: '', contact: '', unknown: '' }, updates: notesOf(db, 'tasks_tb1:' + t.TSKid1).map((n) => ({ ...n, Author: userName(db, n.Uid1) })), ceo: null }; },
  'continuity.mine': (db, p, app) => T(db, 'tasks_tb1').filter((t) => t.Type1 === 'CHECKIN' && t.Status1 === 'Open' && t.AssignUid1 === app.me.Uid1),
  'continuity.checkins': (db, p, app) => {
    const ev = {};
    for (const t of T(db, 'tasks_tb1').filter((x) => x.Type1 === 'CHECKIN')) {
      const e = ev[t.Title1] ||= { Ref1: t.Ref1, Title1: t.Title1, started: t.TSKdate1, due: t.Due1, total: 0, answered: 0, open: 0, needHelp: [], noBackup: [], unreached: [] };
      e.total++; const emp = T(db, 'chro_employees_tb1').find((x) => x.AccountUid1 === t.AssignUid1) || {};
      if (t.Status1 === 'Done') { e.answered++; const a = parse(t.Note1, {}); if (a.safe === 'need help') e.needHelp.push({ name: userName(db, t.AssignUid1), division: emp.Division1, note: a.note || null, at: t.Done1 }); if (a.backupInternet === 'no') e.noBackup.push({ name: userName(db, t.AssignUid1), division: emp.Division1 }); }
      else { if (t.Status1 === 'Open') e.open++; e.unreached.push({ name: userName(db, t.AssignUid1), division: emp.Division1, status: t.Status1 }); }
    }
    const events = Object.values(ev).map((e) => ({ ...e, reachedPct: e.total ? r1(e.answered * 100 / e.total) : 0 }));
    return { events: app.can('coo.continuity.manage') ? events : events.map(({ needHelp, noBackup, unreached, ...x }) => x), playbook: setting(db, 'coo.playbook', {}) };
  },
  'continuity.playbook': (db) => setting(db, 'coo.playbook', {}),
};
