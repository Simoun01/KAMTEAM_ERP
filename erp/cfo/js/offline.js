// CFO Finance Desk - A9 offline preview handlers: every GET the CFO screens use, answered from data/mock.json with the
// same shapes as the PHP API (approximations of the server rules; nothing is ever saved). Money here is summed in
// integer cents for the preview only; the real figures are computed in SQL / PHP DECIMAL.
import { mockList, userName } from '../../shared/ui/core.js';

const T = (db, t) => db[t] || [];
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (d, n) => { const x = new Date(String(d).slice(0, 10) + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const addMonths = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const endOf = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((Date.parse(String(b).slice(0, 10)) - Date.parse(String(a).slice(0, 10))) / 86400000);
const cents = (v) => Math.round(Number(v || 0) * 100);
const dec = (c) => (c / 100).toFixed(2);
const sumC = (rows, k) => rows.reduce((a, r) => a + cents(r[k]), 0);
const sum = (rows, k) => dec(sumC(rows, k));
const pctC = (c, pct) => Math.round(c * Number(pct) / 100);
const setting = (db, k) => T(db, 'settings_tb1').find((s) => s.Key1 === k)?.Value1 ?? null;
const sjson = (db, k, d) => { try { return JSON.parse(setting(db, k)) ?? d; } catch (e) { return d; } };
const OPEN = ['Approved', 'Sent', 'Partially Paid'];
const TYPES = ['CONTRACT_REVIEW', 'DISCOUNT', 'TOOL_COST', 'ACTIVATION', 'PAYROLL', 'FINAL_PAY'];
const CATS = ['Delivery Payroll', 'Admin Payroll', 'Sales & Marketing', 'Tools & Software', 'Cloud & AI', 'Rent & Utilities', 'Contractors', 'Client Third-Party Costs', 'Corporate Giving', 'Taxes & Fees', 'Other'];
const NO_PROFIT = 'REMAINING COLLECTED FUNDS ARE BEFORE EXPENSES // NOT NET PROFIT';
const can = (app, p) => app.can(p);
const lockedThrough = (db) => setting(db, 'cfo.locked_through') || '2000-01';
const isLocked = (db, d) => !!d && String(d).slice(0, 7) <= lockedThrough(db);
const ragVar = (pct) => (pct === null ? 'A' : Math.abs(Number(pct)) <= 5 ? 'G' : Math.abs(Number(pct)) <= 10 ? 'A' : 'R');

// ---------- scope: account managers see their own clients only ----------
const ctrOk = (app, v) => app.me.Utype1 !== 'ACCTMGR' || v.AcctUid1 === app.me.Uid1;
const ctr = (db, id) => T(db, 'vw_contracts1').find((v) => v.CTRid1 === Number(id)) || {};
const cli = (db, id) => T(db, 'cgo_clients_tb1').find((c) => c.CLIid1 === Number(id)) || {};
const ptr = (db, id) => T(db, 'cgo_partners_tb1').find((p) => p.PTRid1 === Number(id)) || null;
const pays = (db, invId, upTo) => T(db, 'cfo_payments_tb1').filter((p) => p.INVid1 === invId && (!upTo || p.Paid1 <= upTo));
const invRow = (db, i) => { const v = ctr(db, i.CTRid1); const late = OPEN.includes(i.Status1) && i.Due1 < today() ? daysBetween(i.Due1, today()) : 0;
  return { ...i, Company1: v.Company1, CLIid1: v.CLIid1, AcctUid1: v.AcctUid1, ContractNo: v.No1, daysLate: late, CreatedBy: userName(db, i.Uid1) }; };
const invoices = (db, app) => T(db, 'cfo_invoices_tb1').filter((i) => ctrOk(app, ctr(db, i.CTRid1))).map((i) => invRow(db, i));
const openInv = (db, app) => invoices(db, app).filter((i) => OPEN.includes(i.Status1) && cents(i.Balance1) > 0).sort((a, b) => a.Due1.localeCompare(b.Due1));

function aging(db, app, asOf) {
  const b = { current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90: 0, total: 0 };
  const rows = [];
  for (const i of invoices(db, app)) {
    if (['Draft', 'Void'].includes(i.Status1) || i.Issue1 > asOf) continue;
    const open = cents(i.Total1) - sumC(pays(db, i.INVid1, asOf), 'Amount1');
    if (open <= 0) continue;
    const d = daysBetween(i.Due1, asOf); const k = d <= 0 ? 'current' : d <= 30 ? 'd1_30' : d <= 60 ? 'd31_60' : d <= 90 ? 'd61_90' : 'd90';
    b[k] += open; b.total += open; rows.push({ ...i, Open1: dec(open), daysLate: d, bucket: k });
  }
  return { buckets: Object.fromEntries(Object.entries(b).map(([k, v]) => [k, dec(v)])), rows };
}
function promiseOf(db, inv) {
  const n = T(db, 'notes_tb1').filter((x) => x.Ref1 === 'cfo_invoices_tb1:' + inv.INVid1 && x.Type1 === 'Reminder' && x.Due1).pop();
  return n ? { NOTid1: n.NOTid1, Due1: n.Due1, Body1: n.Body1, NOTdate1: n.NOTdate1, broken: n.Due1 < today() && cents(inv.Balance1) > 0 } : null;
}
function cashAt(db, asOf) {
  const latest = {};
  for (const b of T(db, 'cfo_bank_tb1')) if (b.AsOf1 <= asOf && (!latest[b.Account1] || b.AsOf1 > latest[b.Account1].AsOf1)) latest[b.Account1] = b;
  return { accounts: Object.values(latest), cash: sum(Object.values(latest), 'Balance1') };
}
const mrrAt = (db, d) => sumC(T(db, 'vw_contracts1').filter((v) => ['Signed', 'Ended'].includes(v.Status1) && v.Start1 <= d && (!v.End1 || v.End1 >= d) && v.MonthlyStart1 && v.MonthlyStart1 <= d), 'MRR1');
function forecast12(db, asOf) {
  const f = sjson(db, 'cfo.forecast', {});
  const def = { Best: { growthPct: '6', collectionPct: '97' }, Base: { growthPct: '3', collectionPct: '92' }, Worst: { growthPct: '-2', collectionPct: '80' } };
  const mrr = mrrAt(db, asOf);
  const setup = T(db, 'vw_contracts1').filter((v) => v.Status1 === 'Signed' && v.BalanceDue1 > asOf && !T(db, 'cfo_invoices_tb1').some((i) => i.CTRid1 === v.CTRid1 && i.Type1 === 'Setup Balance' && i.Status1 !== 'Void'))
    .reduce((a, v) => a + cents(v.Setup1) - pctC(cents(v.Setup1), v.DownPct1), 0);
  const first = addMonths(asOf.slice(0, 7), 1); const months = Array.from({ length: 12 }, (_, k) => addMonths(first, k));
  const scenarios = {};
  for (const k of ['Best', 'Base', 'Worst']) {
    const p = { growthPct: String(f[k]?.growthPct ?? def[k].growthPct), collectionPct: String(f[k]?.collectionPct ?? def[k].collectionPct) };
    let rev = mrr; let total = 0; let coll = 0; const rows = [];
    months.forEach((m, i) => { if (i) rev = Math.round(rev * (100 + Number(p.growthPct)) / 100); const r = i ? rev : rev + setup; const c = pctC(r, p.collectionPct); total += r; coll += c; rows.push({ month: m, revenue: dec(r), collected: dec(c) }); });
    scenarios[k] = { ...p, rows, total: dec(total), collected: dec(coll) };
  }
  return { asOf, mrr: dec(mrr), setupBalances: dec(setup), months, scenarios };
}
const taskRow = (db, t) => ({ ...t, FromName: userName(db, t.Uid1), AssignName: userName(db, t.AssignUid1), DoneName: userName(db, t.DoneUid1), overdue: t.Status1 === 'Open' && t.Due1 && t.Due1.slice(0, 10) < today() ? 1 : 0,
  ageDays: daysBetween(String(t.TSKdate1).slice(0, 10), today()) });
const approvalsOpen = (db) => T(db, 'tasks_tb1').filter((t) => t.ToSys1 === 'cfo' && t.Status1 === 'Open' && TYPES.includes(t.Type1)).map((t) => taskRow(db, t)).sort((a, b) => String(a.Due1).localeCompare(String(b.Due1)));
const filesOf = (db, ref, kind) => T(db, 'files_tb1').filter((f) => f.Ref1 === ref && (!kind || f.Kind1 === kind)).map((f) => ({ FILid1: f.FILid1, Kind1: f.Kind1, Name1: f.Name1, Class1: f.Class1, FILdate1: f.FILdate1, Uid1: f.Uid1, Author: userName(db, f.Uid1) }));
const taskRows = (db, tid) => T(db, 'cfo_expenses_tb1').filter((e) => String(e.Notes1 || '').includes(`[TSK:${tid}]`));
const refId = (ref) => Number(String(ref).split(':')[1] || 0);

function activation(db, ctrId) {
  const c = ctr(db, ctrId); const ref = 'cgo_contracts_tb1:' + ctrId;
  const review = T(db, 'tasks_tb1').filter((t) => t.Ref1 === ref && t.Type1 === 'CONTRACT_REVIEW').pop();
  const signed = T(db, 'files_tb1').some((f) => f.Ref1 === ref && f.Kind1 === 'Contract');
  const dep = T(db, 'cfo_invoices_tb1').find((i) => i.CTRid1 === c.CTRid1 && i.Type1 === 'Setup Deposit' && i.Status1 !== 'Void');
  const need = pctC(cents(c.Setup1), c.DownPct1);
  const ps = dep ? pays(db, dep.INVid1) : []; const paid = sumC(ps, 'Amount1');
  const alloc = dep ? T(db, 'cfo_commissions_tb1').find((m) => m.INVid1 === dep.INVid1 && m.Type1 === 'Marketing Allocation' && m.Status1 !== 'Rejected') : null;
  const ledger = ps.length > 0 && ps.every((p) => p.Method1 === 'SDT' || (p.Reference1 && T(db, 'cfo_bank_tb1').some((b) => b.AsOf1 >= p.Paid1 && b.AsOf1 <= addDays(p.Paid1, 7))));
  const checks = [
    { key: 'contract', label: '1 CONTRACT // CONTRACT_REVIEW Approved and the signed contract file exists', ok: review?.Status1 === 'Approved' && signed && c.Status1 === 'Signed', detail: `Review: ${review?.Status1 || 'none'} · signed file: ${signed ? 'yes' : 'NO'} · contract: ${c.Status1}` },
    { key: 'invoice', label: '2 INVOICE // Setup Deposit invoice = Setup1 x DownPct1 / 100', ok: !!dep && dep.Status1 !== 'Draft' && cents(dep.Total1) === need, detail: dep ? `${dep.No1} ${dep.Status1} · amount ${dep.Total1} vs required ${dec(need)}` : `No deposit invoice (required ${dec(need)})` },
    { key: 'payment', label: '3 PAYMENT // paid >= deposit, recorded by a Collection Officer (not the invoice creator)', ok: !!dep && paid >= need && ps.every((p) => p.Uid1 !== dep.Uid1), detail: ps.length ? `${ps.length} payment(s) total ${dec(paid)} of ${dec(need)}` : 'No payment recorded' },
    { key: 'allocation', label: '4 ALLOCATION // Marketing Allocation recorded for the deposit invoice', ok: !!alloc, detail: alloc ? `COM-${alloc.COMid1} ${alloc.Amount1} (${alloc.Status1})` : 'Not recorded (created automatically when the deposit is fully paid)' },
    { key: 'ledger', label: '5 LEDGER // every payment has a reference and a bank balance update within 7 days', ok: !!dep && ledger, detail: ledger ? 'Matched to bank balance updates' : 'Add the payment reference / update the bank balance (06 CASH)' },
  ];
  return { contract: { ...c, ClientCode: cli(db, c.CLIid1).Code1, AiLimit1: cli(db, c.CLIid1).AiLimit1 ?? null }, deposit: dep || null, required: dec(need), checks, allOk: checks.every((x) => x.ok) };
}

function monthlyPlan(db, per) {
  return T(db, 'vw_contracts1').filter((v) => v.Status1 === 'Signed' && v.MonthlyStart1 && v.MonthlyStart1.slice(0, 7) <= per && (!v.End1 || v.End1.slice(0, 7) >= per)).map((v) => {
    const lines = T(db, 'cgo_prolines_tb1').filter((l) => l.PROid1 === v.PROid1 && l.Billing1 === 'Monthly' && Number(l.Qty1) > 0).map((l) => {
      const billed = T(db, 'cfo_invlines_tb1').find((x) => x.Ref1 === 'cgo_prolines_tb1:' + l.PLIid1 && T(db, 'cfo_invoices_tb1').some((i) => i.INVid1 === x.INVid1 && i.Period1 === per && i.Status1 !== 'Void'));
      return { Description1: l.Description1, Qty1: l.Qty1, Rate1: l.Rate1, Amount1: l.Amount1, billed: billed ? T(db, 'cfo_invoices_tb1').find((i) => i.INVid1 === billed.INVid1).No1 : null };
    });
    const skip = v.Activation1 !== 'Approved' ? `Activation not authorized (${v.Activation1 || 'none'})` : !lines.some((l) => !l.billed) ? (lines.length ? `Already billed for ${per}` : 'No monthly lines on the proposal') : null;
    return { CTRid1: v.CTRid1, No1: v.No1, Company1: v.Company1, Frequency1: v.Frequency1, lines, skip, total: sum(lines.filter((l) => !l.billed), 'Amount1'), issue: endOf(per), due: addDays(endOf(per), Number(v.Terms1 || 15)) };
  });
}

function expRow(db, e) {
  const task = (String(e.Notes1 || '').match(/\[TSK:(\d+)\]/) || [])[1];
  const files = T(db, 'files_tb1').filter((f) => f.Ref1 === 'cfo_expenses_tb1:' + e.EXPid1).length;
  const given = T(db, 'audit_tb1').some((a) => a.Ref1 === 'cfo_expenses_tb1:' + e.EXPid1 && a.Action1 === 'APPROVE');
  let blocker = null;
  if (task) { const t = T(db, 'tasks_tb1').find((x) => x.TSKid1 === Number(task)); if (!t || t.Status1 !== 'Done') blocker = `THE CFO AUTHORIZES ${t?.Type1 || 'PAYROLL'} FIRST (TSK-${task})`; }
  else if (!files) blocker = 'ATTACH THE SUPPORTING FILE FIRST (RECEIPT / BILL)';
  else if (e.Category1 === 'Corporate Giving' && !given) blocker = 'CORPORATE GIVING NEEDS CFO APPROVAL FIRST';
  return { ...e, task: task ? Number(task) : null, files, payroll: task ? 1 : 0, givingApproved: e.Category1 === 'Corporate Giving' ? given : null, blocker, overdue: e.Status1 !== 'Paid' && e.Due1 && e.Due1 < today() ? 1 : 0 };
}

function kpis(db, per) {
  const row = T(db, 'cfo_tb1').filter((r) => r.Period1 === per).pop() || {};
  return Object.fromEntries(Object.entries(row).filter(([k]) => !['CFOid1', 'Uid1', 'Period1', 'CFOdate1'].includes(k)));
}

export const OFFLINE = {
  // ---------------- 00 overview ----------------
  'overview.daily': (db, p, app) => {
    const d = today(); const out = { date: d, note: NO_PROFIT };
    if (can(app, 'cfo.collections.view') || can(app, 'cfo.billing.view')) {
      out.payments = T(db, 'cfo_payments_tb1').filter((x) => x.Paid1 === d).map((x) => { const i = invRow(db, T(db, 'cfo_invoices_tb1').find((y) => y.INVid1 === x.INVid1)); return { ...x, No1: i.No1, Type1: i.Type1, Company1: i.Company1, RecordedBy: userName(db, x.Uid1), _ok: ctrOk(app, i) }; }).filter((x) => x._ok);
      out.paymentsTotal = sum(out.payments, 'Amount1');
      out.deposits = openInv(db, app).filter((i) => i.Type1 === 'Setup Deposit');
      out.collectionsDue = openInv(db, app).filter((i) => i.Due1 <= addDays(d, 7));
      out.promises = openInv(db, app).map((i) => ({ i, pr: promiseOf(db, i) })).filter((x) => x.pr && x.pr.Due1 === d).map(({ i, pr }) => ({ ...pr, INVid1: i.INVid1, No1: i.No1, Balance1: i.Balance1, Company1: i.Company1 }));
    }
    if (can(app, 'cfo.approvals.view')) out.approvals = approvalsOpen(db);
    if (can(app, 'cfo.expenses.view')) {
      out.cash = cashAt(db, d).cash;
      out.expensesDue = T(db, 'cfo_expenses_tb1').filter((e) => ['Unpaid', 'Scheduled'].includes(e.Status1) && e.Due1 && e.Due1 <= addDays(d, 3));
    }
    return out;
  },
  'overview.weekly': (db, p, app) => {
    const d = p.date || today(); const dow = (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7; const mon = addDays(d, -dow); const sun = addDays(mon, 6);
    const out = { from: mon, to: sun, note: NO_PROFIT };
    if (can(app, 'cfo.collections.view') || can(app, 'cfo.billing.view')) {
      out.agingTrend = Array.from({ length: 8 }, (_, k) => { const at = addDays(sun, -7 * (7 - k)); return { asOf: at, ...aging(db, app, at).buckets }; });
      out.payments = T(db, 'cfo_payments_tb1').filter((x) => x.Paid1 >= mon && x.Paid1 <= sun).map((x) => { const i = invRow(db, T(db, 'cfo_invoices_tb1').find((y) => y.INVid1 === x.INVid1)); return { ...x, No1: i.No1, Type1: i.Type1, Company1: i.Company1, _ok: ctrOk(app, i) }; }).filter((x) => x._ok);
      out.received = sum(out.payments, 'Amount1');
      out.overdue = openInv(db, app).filter((i) => i.Due1 < sun);
    }
    if (can(app, 'cfo.billing.view') && app.me.Utype1 !== 'ACCTMGR') {
      const b = T(db, 'cfo_invoices_tb1').filter((i) => !['Draft', 'Void'].includes(i.Status1) && i.Issue1 >= mon && i.Issue1 <= sun);
      out.billed = { n: b.length, total: sum(b, 'Total1') }; out.drafts = T(db, 'cfo_invoices_tb1').filter((i) => i.Status1 === 'Draft').length;
    }
    if (can(app, 'cfo.approvals.view')) out.approvals = approvalsOpen(db);
    if (can(app, 'cfo.expenses.view')) {
      out.cashTrend = Array.from({ length: 8 }, (_, k) => { const at = addDays(sun, -7 * (7 - k)); return { asOf: at, cash: cashAt(db, at).cash }; });
      out.accounts = cashAt(db, sun).accounts.map((a) => ({ Account1: a.Account1, AsOf1: a.AsOf1, Balance1: a.Balance1, ageDays: daysBetween(a.AsOf1, sun) }));
      out.paidOut = sum(T(db, 'cfo_expenses_tb1').filter((e) => e.Status1 === 'Paid' && e.Date1 >= mon && e.Date1 <= sun), 'Amount1');
      out.payablesNextWeek = T(db, 'cfo_expenses_tb1').filter((e) => ['Unpaid', 'Scheduled'].includes(e.Status1) && e.Due1 > sun && e.Due1 <= addDays(sun, 7));
    }
    return out;
  },
  'overview.monthly': (db, p, app) => {
    const per = p.period; const prev = addMonths(per, -1); const e = endOf(per);
    const out = { period: per, previous: prev, locked: isLocked(db, per), note: NO_PROFIT };
    if (can(app, 'cfo.expenses.view') && can(app, 'cfo.kpi.view')) {
      const rev = sum(T(db, 'cfo_invoices_tb1').filter((i) => i.Period1 === per && i.Status1 !== 'Void'), 'Total1');
      out.kpis = { current: kpis(db, per), previous: kpis(db, prev), details: { revenue: rev, RunwayMonths1: 'OFFLINE PREVIEW // VALUES FROM THE SAMPLE KPI ROWS', note: NO_PROFIT } };
      out.saved = T(db, 'cfo_tb1').filter((r) => r.Period1 === per).pop() || null;
      out.variance = budgetRows(db, per).rows;
      out.revenueByType = [];
      out.aging = aging(db, app, e).buckets;
      out.collected = sum(T(db, 'cfo_payments_tb1').filter((x) => x.Paid1 >= per + '-01' && x.Paid1 <= e), 'Amount1');
      out.forecast = forecast12(db, e);
    }
    const ex = {};
    if (can(app, 'cfo.collections.view') || can(app, 'cfo.billing.view')) {
      ex.over60 = openInv(db, app).filter((i) => i.daysLate > 60);
      ex.brokenPromises = openInv(db, app).filter((i) => i.Due1 < today()).map((i) => ({ i, pr: promiseOf(db, i) })).filter((x) => x.pr && x.pr.broken).map(({ i, pr }) => ({ ...i, promised: pr.Due1 }));
      ex.slowActivation = T(db, 'vw_contracts1').filter((v) => ctrOk(app, v) && v.Status1 === 'Signed' && v.Activation1 !== 'Approved' && daysBetween(v.Signed1, today()) >= 5).map((v) => ({ ...v, days: daysBetween(v.Signed1, today()) }));
    }
    if (can(app, 'cfo.expenses.view')) {
      ex.budgetOff = (out.variance || []).filter((r) => r.rag === 'R' && cents(r.actual) > 0);
      ex.staleBank = cashAt(db, today()).accounts.map((a) => ({ Account1: a.Account1, AsOf1: a.AsOf1, ageDays: daysBetween(a.AsOf1, today()) })).filter((a) => a.ageDays > 7);
      ex.pastDuePayables = T(db, 'cfo_expenses_tb1').filter((x) => ['Unpaid', 'Scheduled'].includes(x.Status1) && x.Due1 && x.Due1 < today());
    }
    if (can(app, 'cfo.commissions.view')) ex.agedCommissions = T(db, 'cfo_commissions_tb1').filter((c) => ['Pending', 'Eligible'].includes(c.Status1) && c.Type1 !== 'Marketing Allocation' && daysBetween(String(c.COMdate1).slice(0, 10), today()) > 30)
      .map((c) => ({ ...c, No1: T(db, 'cfo_invoices_tb1').find((i) => i.INVid1 === c.INVid1)?.No1, ageDays: daysBetween(String(c.COMdate1).slice(0, 10), today()) }));
    if (can(app, 'cfo.approvals.view')) ex.overdueApprovals = approvalsOpen(db).filter((t) => t.overdue);
    out.exceptions = ex;
    return out;
  },
  'overview.worklist': (db, p, app) => {
    const me = app.me.Uid1; const out = {};
    const inv = (i) => invRow(db, i);
    if (can(app, 'cfo.billing.approve')) out.toApprove = T(db, 'cfo_invoices_tb1').filter((i) => i.Status1 === 'Draft' && i.Uid1 !== me && cents(i.Total1) > 0).map(inv);
    if (can(app, 'cfo.billing.manage')) { out.myDrafts = T(db, 'cfo_invoices_tb1').filter((i) => i.Status1 === 'Draft' && i.Uid1 === me).map(inv); out.toSend = T(db, 'cfo_invoices_tb1').filter((i) => i.Status1 === 'Approved').map(inv); }
    if (can(app, 'cfo.payments.verify')) out.deposits = openInv(db, app).filter((i) => i.Type1 === 'Setup Deposit');
    if (can(app, 'cfo.collections.manage')) out.overdue = openInv(db, app).filter((i) => i.Due1 < today()).map((i) => ({ ...i, promise: promiseOf(db, i), escalated: T(db, 'tasks_tb1').some((t) => t.Type1 === 'COLLECTION' && t.Status1 === 'Open' && t.Ref1 === 'cfo_invoices_tb1:' + i.INVid1) }));
    const com = (c) => ({ ...c, No1: T(db, 'cfo_invoices_tb1').find((i) => i.INVid1 === c.INVid1)?.No1 });
    if (can(app, 'cfo.commissions.prepare')) {
      out.commissionsToCheck = T(db, 'cfo_commissions_tb1').filter((c) => c.Status1 === 'Pending' && c.Type1 !== 'Marketing Allocation').map(com);
      out.commissionsToPay = T(db, 'cfo_commissions_tb1').filter((c) => c.Status1 === 'Approved' && c.Type1 !== 'Marketing Allocation').map(com);
    }
    if (can(app, 'cfo.commissions.approve')) out.commissionsToApprove = T(db, 'cfo_commissions_tb1').filter((c) => c.Status1 === 'Eligible' && c.Type1 !== 'Marketing Allocation' && c.Uid1 !== me && c.PayeeUid1 !== me).map(com);
    if (can(app, 'cfo.expenses.manage')) out.payables = T(db, 'cfo_expenses_tb1').filter((e) => ['Unpaid', 'Scheduled'].includes(e.Status1) && e.Due1 && e.Due1 <= addDays(today(), 7) && !e.Category1.endsWith('Payroll'));
    if (can(app, 'cfo.bank.manage')) out.staleBank = cashAt(db, today()).accounts.map((a) => ({ Account1: a.Account1, AsOf1: a.AsOf1, ageDays: daysBetween(a.AsOf1, today()) })).filter((a) => a.ageDays > 7);
    if (can(app, 'cfo.period.lock')) { const last = addMonths(today().slice(0, 7), -1); out.lock = { lockedThrough: lockedThrough(db), suggest: isLocked(db, last) ? null : last }; }
    return out;
  },

  // ---------------- 01 approvals ----------------
  'approvals.list': (db, p) => {
    const st = p.Status1 || 'open';
    let rows = T(db, 'tasks_tb1').filter((t) => t.ToSys1 === 'cfo' && TYPES.includes(t.Type1)).filter((t) => (st === 'open' ? t.Status1 === 'Open' : st === 'decided' ? t.Status1 !== 'Open' : t.Status1 === st));
    rows = rows.map((t) => ({ ...taskRow(db, t), gate: t.Type1 === 'ACTIVATION' && t.Status1 === 'Open' ? activation(db, refId(t.Ref1)).checks.map((c) => c.ok) : undefined,
      recommended: t.Type1 === 'CONTRACT_REVIEW' ? (T(db, 'notes_tb1').filter((n) => n.Ref1 === 'tasks_tb1:' + t.TSKid1 && String(n.Body1).startsWith('RECOMMEND')).pop()?.Body1 ?? null) : null }));
    const res = mockList(rows, { ...p, Status1: undefined }, { search: ['Title1'], filters: { Type1: 'Type1' }, sortable: { due: 'Due1', type: 'Type1', created: 'TSKdate1', status: 'Status1' } });
    const open = T(db, 'tasks_tb1').filter((t) => t.ToSys1 === 'cfo' && t.Status1 === 'Open' && TYPES.includes(t.Type1));
    res.counts = TYPES.map((k) => ({ Type1: k, n: open.filter((t) => t.Type1 === k).length, overdue: String(open.filter((t) => t.Type1 === k && t.Due1 && t.Due1.slice(0, 10) < today()).length) })).filter((c) => c.n);
    return res;
  },
  'approvals.get': (db, p, app) => {
    const t = taskRow(db, T(db, 'tasks_tb1').find((x) => x.TSKid1 === Number(p.id)));
    const perm = { CONTRACT_REVIEW: 'cfo.approvals.decide', DISCOUNT: 'cfo.approvals.decide', TOOL_COST: 'cfo.tools.approve', ACTIVATION: 'cfo.approvals.decide', PAYROLL: 'cfo.payroll.approve', FINAL_PAY: 'cfo.payroll.approve' }[t.Type1];
    const out = { ...t, notes: T(db, 'notes_tb1').filter((n) => n.Ref1 === 'tasks_tb1:' + t.TSKid1).map((n) => ({ ...n, Author: userName(db, n.Uid1) })),
      canDecide: can(app, perm) && t.Status1 === 'Open' && t.Uid1 !== app.me.Uid1, canRecommend: t.Type1 === 'CONTRACT_REVIEW' && can(app, 'cfo.contracts.review') && t.Status1 === 'Open',
      decideIn: ['PAYROLL', 'FINAL_PAY'].includes(t.Type1) ? 'expenses' : null };
    const id = refId(t.Ref1);
    if (t.Type1 === 'ACTIVATION') { out.gate = activation(db, id); out.aiLimit = out.gate.contract.AiLimit1; }
    if (t.Type1 === 'CONTRACT_REVIEW') {
      const c = ctr(db, id); const raw = T(db, 'cgo_contracts_tb1').find((x) => x.CTRid1 === id) || {}; let order = {}; try { order = JSON.parse(raw.Order1 || '{}'); } catch (e) { /* none */ }
      const k = cli(db, c.CLIid1);
      out.contract = { ...c, ClientCode: k.Code1, Regulated1: k.Regulated1, AiLimit1: k.AiLimit1 ?? null, AutoRenew1: raw.AutoRenew1, NoticeDays1: raw.NoticeDays1, order };
      const svc = (sid) => T(db, 'cgo_services_tb1').find((s) => s.SRVid1 === sid) || {};
      const lines = T(db, 'cgo_prolines_tb1').filter((l) => l.PROid1 === c.PROid1 && Number(l.Qty1) > 0).map((l) => { const s = svc(l.SRVid1); const list = l.Billing1 === 'Setup' ? s.Setup1 : s.Monthly1;
        return { ...l, SrvCode: s.Code1 ?? null, SrvName: s.Name1 ?? null, ListSetup: s.Setup1 ?? null, ListMonthly: s.Monthly1 ?? null, matches: !l.SRVid1 || !['Setup', 'Monthly'].includes(l.Billing1) || cents(l.Rate1) === cents(list) }; });
      const keys = ['acceptance', 'revisions', 'supportHours', 'responseTarget', 'initialTerm', 'renewal', 'cancellation', 'refund', 'suspension', 'exit', 'ownership', 'liability', 'law', 'thirdPartyCosts'];
      const has = (k) => String(order[k] ?? '').trim() !== '';
      out.compliance = { lines, files: filesOf(db, 'cgo_contracts_tb1:' + id), items: [
        { label: 'Fees match the official packages (or an approved discount)', ok: lines.every((l) => l.matches), detail: lines.every((l) => l.matches) ? 'All package rates at list price' : 'A rate differs from the list price' },
        { label: 'Payment terms (Terms1 days)', ok: Number(c.Terms1) > 0, detail: c.Terms1 + ' days' },
        { label: 'Renewal', ok: has('renewal'), detail: order.renewal || 'missing' }, { label: 'Cancellation', ok: has('cancellation'), detail: order.cancellation || 'missing' },
        { label: 'Governing law and venue', ok: has('law'), detail: order.law || 'missing' }, { label: 'Third-party costs billed only as the order form says', ok: has('thirdPartyCosts'), detail: order.thirdPartyCosts || 'missing' },
        { label: 'No-guarantee clause (Policy 47)', ok: !!order.noGuarantee, detail: order.noGuarantee ? 'present' : 'missing' },
        { label: 'Order form complete', ok: keys.every(has), detail: keys.every(has) ? 'All 14 items present' : 'Missing: ' + keys.filter((k2) => !has(k2)).join(', ') }] };
      const rec = T(db, 'notes_tb1').filter((n) => n.Ref1 === 'tasks_tb1:' + t.TSKid1 && String(n.Body1).startsWith('RECOMMEND')).pop();
      out.recommendation = rec ? { ...rec, Author: userName(db, rec.Uid1) } : null; out.aiLimit = out.contract.AiLimit1;
    }
    if (t.Type1 === 'DISCOUNT') {
      const pr = T(db, 'cgo_proposals_tb1').find((x) => x.PROid1 === id) || {}; const d = T(db, 'cgo_deals_tb1').find((x) => x.DEALid1 === pr.DEALid1) || {};
      const lines = T(db, 'cgo_prolines_tb1').filter((l) => l.PROid1 === id && Number(l.Qty1) > 0).map((l) => ({ ...l, SrvCode: T(db, 'cgo_services_tb1').find((s) => s.SRVid1 === l.SRVid1)?.Code1 ?? null }));
      const setup = sumC(lines.filter((l) => l.Billing1 === 'Setup'), 'Amount1'); const disc = pctC(setup, pr.DiscountPct1 || 0);
      const gm = Number(T(db, 'cfo_tb1').slice(-1)[0]?.GrossMarginPct1 || 0); const cost = Math.round(setup * (100 - gm) / 100);
      out.proposal = { ...pr, DealTitle: d.Title1, Company1: cli(db, d.CLIid1).Company1, CLIid1: d.CLIid1, OwnerName: userName(db, d.OwnerUid1), lines,
        impact: { setup: dec(setup), discountPct: pr.DiscountPct1, discountAmount: dec(disc), setupAfter: dec(setup - disc), grossMarginPct: gm.toFixed(2), grossMarginAfterPct: setup - disc > 0 ? ((setup - disc - cost) * 100 / (setup - disc)).toFixed(2) : '0.00',
          grossProfitLost: dec(disc), threshold: '15', deposit: dec(Math.round((setup - disc) / 2)) } };
    }
    if (t.Type1 === 'TOOL_COST') {
      const s = T(db, 'cto_systems_tb1').find((x) => x.SYSid1 === id) || {};
      out.system = { SYSid1: s.SYSid1, Name1: s.Name1, Category1: s.Category1, Purpose1: s.Purpose1, Plan1: s.Plan1, DataClass1: s.DataClass1, PersonalData1: s.PersonalData1, Location1: s.Location1, Status1: s.Status1, Renewal1: s.Renewal1, OwnerName: userName(db, s.OwnerUid1) };
      const since = addMonths(today().slice(0, 7), -6); const g = {};
      for (const e of T(db, 'cfo_expenses_tb1').filter((x) => ['Tools & Software', 'Cloud & AI'].includes(x.Category1) && x.Period1 >= since)) { const k = e.Period1 + '|' + e.Category1; g[k] = (g[k] || 0) + cents(e.Amount1); }
      out.toolSpend = Object.entries(g).sort().map(([k, v]) => ({ Period1: k.split('|')[0], Category1: k.split('|')[1], Amount1: dec(v) }));
    }
    return out;
  },

  // ---------------- 02 billing ----------------
  'billing.list': (db, p, app) => {
    let rows = invoices(db, app).reverse();
    if (p.Status1 === 'open') rows = rows.filter((i) => OPEN.includes(i.Status1));
    const res = mockList(rows, { ...p, Status1: p.Status1 === 'open' ? undefined : p.Status1 }, { search: ['No1', 'Company1', 'ContractNo'], filters: { Status1: 'Status1', Type1: 'Type1', Period1: 'Period1' },
      sortable: { no: 'No1', company: 'Company1', type: 'Type1', period: 'Period1', issue: 'Issue1', due: 'Due1', total: 'Total1', balance: 'Balance1', status: 'Status1' } });
    const all = rows.filter((i) => (!p.Status1 || p.Status1 === 'open' || i.Status1 === p.Status1) && (!p.Type1 || i.Type1 === p.Type1) && i.Status1 !== 'Void');
    res.totals = { total: sum(all, 'Total1'), balance: sum(all, 'Balance1') };
    return res;
  },
  'billing.get': (db, p, app) => {
    const i = invRow(db, T(db, 'cfo_invoices_tb1').find((x) => x.INVid1 === Number(p.id))); const v = ctr(db, i.CTRid1); const c = cli(db, v.CLIid1);
    const raw = T(db, 'cgo_contracts_tb1').find((x) => x.CTRid1 === v.CTRid1) || {}; let order = {}; try { order = JSON.parse(raw.Order1 || '{}'); } catch (e) { /* none */ }
    const isPartner = T(db, 'cgo_partners_tb1').some((x) => x.CLIid1 === v.CLIid1); const locked = isLocked(db, i.Issue1);
    return { ...i, ...{ Setup1: v.Setup1, DownPct1: v.DownPct1, Terms1: v.Terms1, ContractStatus: v.Status1, OwnerUid1: v.OwnerUid1, PTRid1: v.PTRid1, DEALid1: v.DEALid1 }, ClientCode: c.Code1, AiLimit1: c.AiLimit1 ?? null, Legal1: c.Legal1, Address1: c.Address1, Country1: c.Country1, Currency1: c.Currency1,
      ApprovedBy: userName(db, i.ApproveUid1),
      lines: T(db, 'cfo_invlines_tb1').filter((l) => l.INVid1 === i.INVid1).map((l) => ({ ...l, SrvCode: T(db, 'cgo_services_tb1').find((s) => s.SRVid1 === l.SRVid1)?.Code1 ?? null })),
      payments: pays(db, i.INVid1).map((x) => ({ ...x, RecordedBy: userName(db, x.Uid1) })), promise: promiseOf(db, i),
      commissions: can(app, 'cfo.commissions.view') ? T(db, 'cfo_commissions_tb1').filter((m) => m.INVid1 === i.INVid1) : [], sdt: isPartner ? sdtOf(db, v.CLIid1) : null, locked,
      canEdit: can(app, 'cfo.billing.manage') && i.Status1 === 'Draft' && !locked, canApprove: can(app, 'cfo.billing.approve') && i.Status1 === 'Draft' && i.Uid1 !== app.me.Uid1 && !locked,
      canSend: (can(app, 'cfo.billing.manage') || can(app, 'cfo.billing.approve')) && i.Status1 === 'Approved', canVoid: can(app, 'cfo.billing.void') && i.Status1 !== 'Void' && cents(i.Paid1) === 0 && !locked,
      canPay: can(app, 'cfo.payments.verify') && OPEN.includes(i.Status1), thirdParty: order.thirdPartyCosts || '' };
  },
  'billing.print': (db, p, app) => { const g = OFFLINE['billing.get'](db, p, app); return { ...g, lines: g.lines.map(({ Description1, Qty1, Rate1, Amount1, Source1 }) => ({ Description1, Qty1, Rate1, Amount1, Source1 })), payments: g.payments.map(({ Paid1, Amount1, Method1 }) => ({ Paid1, Amount1, Method1 })) }; },
  'billing.tobill': (db) => {
    const inv = T(db, 'cfo_invoices_tb1'); const has = (id, type) => inv.some((i) => i.CTRid1 === id && i.Type1 === type && i.Status1 !== 'Void');
    const per = today().slice(0, 7); const plan = monthlyPlan(db, per).filter((r) => !r.skip);
    const row = (i) => ({ ...invRow(db, i) });
    return {
      deposits: T(db, 'vw_contracts1').filter((v) => v.Status1 === 'Signed' && cents(v.Setup1) > 0 && !has(v.CTRid1, 'Setup Deposit')).map((v) => ({ ...v, days: daysBetween(v.Signed1, today()), amount: dec(pctC(cents(v.Setup1), v.DownPct1)) })),
      balances: T(db, 'vw_contracts1').filter((v) => ['Signed', 'Ended'].includes(v.Status1) && v.Activation1 === 'Approved' && cents(v.Setup1) > 0 && v.BalanceDue1 && v.BalanceDue1 <= addDays(today(), 30) && has(v.CTRid1, 'Setup Deposit') && !has(v.CTRid1, 'Setup Balance'))
        .map((v) => ({ ...v, amount: dec(cents(v.Setup1) - pctC(cents(v.Setup1), v.DownPct1)) })),
      milestones: [], changes: [],
      monthly: { period: per, contracts: plan.length, total: dec(plan.reduce((a, r) => a + cents(r.total), 0)) },
      drafts: inv.filter((i) => i.Status1 === 'Draft').map(row), toSend: inv.filter((i) => i.Status1 === 'Approved').map(row), today: today(),
    };
  },
  'billing.monthly_preview': (db, p) => ({ period: p.period, locked: isLocked(db, p.period), rows: monthlyPlan(db, p.period) }),

  // ---------------- 03 payments & collections ----------------
  'payments.list': (db, p, app) => mockList(T(db, 'cfo_payments_tb1').map((x) => { const i = invRow(db, T(db, 'cfo_invoices_tb1').find((y) => y.INVid1 === x.INVid1));
    return { ...x, InvoiceNo: i.No1, InvoiceType: i.Type1, InvoiceStatus: i.Status1, Company1: i.Company1, CLIid1: i.CLIid1, RecordedBy: userName(db, x.Uid1), _ok: ctrOk(app, i) }; }).filter((x) => x._ok).reverse(),
  p, { search: ['InvoiceNo', 'Company1', 'Reference1'], filters: { Method1: 'Method1' }, sortable: { paid: 'Paid1', amount: 'Amount1', method: 'Method1', company: 'Company1' } }),
  'payments.collections': (db, p, app) => {
    const d = today(); const ag = aging(db, app, d);
    const rev90 = sumC(invoices(db, app).filter((i) => i.Status1 !== 'Void' && i.Status1 !== 'Draft' && i.Issue1 > addDays(d, -90) && i.Issue1 <= d), 'Total1');
    const overdue = ag.rows.filter((r) => r.daysLate > 0).sort((a, b) => b.daysLate - a.daysLate).map((r) => {
      const esc = T(db, 'tasks_tb1').filter((t) => t.Type1 === 'COLLECTION' && t.Ref1 === 'cfo_invoices_tb1:' + r.INVid1).pop();
      return { ...r, promise: promiseOf(db, r), reminders: T(db, 'notes_tb1').filter((n) => n.Ref1 === 'cfo_invoices_tb1:' + r.INVid1 && n.Type1 === 'Reminder').length,
        escalated: esc ? { TSKid1: esc.TSKid1, Status1: esc.Status1, Due1: esc.Due1 } : null, AcctName: userName(db, r.AcctUid1), rag: r.daysLate > 30 ? 'R' : 'A' };
    });
    return { asOf: d, buckets: ag.buckets, dso: rev90 ? Math.round(cents(ag.buckets.total) / rev90 * 90) : 0, revenue90: dec(rev90), overdue: overdue.slice(0, 50),
      trend: Array.from({ length: 8 }, (_, k) => { const at = addDays(d, -7 * (7 - k)); return { asOf: at, ...aging(db, app, at).buckets }; }),
      promisesDue: openInv(db, app).map((i) => ({ i, pr: promiseOf(db, i) })).filter((x) => x.pr && x.pr.Due1 >= d && x.pr.Due1 <= addDays(d, 3)).map(({ i, pr }) => ({ ...pr, INVid1: i.INVid1, No1: i.No1, Balance1: i.Balance1, Company1: i.Company1 })) };
  },
  'payments.reminders': (db, p, app) => T(db, 'notes_tb1').filter((n) => n.Type1 === 'Reminder' && String(n.Ref1).startsWith('cfo_invoices_tb1:')).map((n) => {
    const i = invRow(db, T(db, 'cfo_invoices_tb1').find((x) => x.INVid1 === refId(n.Ref1)) || {}); return { ...n, Author: userName(db, n.Uid1), INVid1: i.INVid1, No1: i.No1, Balance1: i.Balance1, Company1: i.Company1, _ok: ctrOk(app, i) };
  }).filter((x) => x._ok).reverse(),
  'payments.plans': (db, p, app) => ({ rows: [{ PTMid1: 1, PTRid1: 4, Amount1: '100.00', Method1: 'GCash', Reference1: 'SAMPLE-TX-1', Paid1: '2026-12-11', Status1: 'Pending', Before1: null, After1: null, Note1: null, PTMdate1: '2026-12-11 10:00:00',
    PartnerCode: 'KAM-PTR-004', PartnerName: 'Sample partner', Tier1: 'Basic', Expires1: '2027-03-11 09:00:00', VerifiedBy: null, state: 'active', wouldExpire: '2029-03-11 10:00:00' }], fee: '100.00', canVerify: app.can('cfo.payments.verify') }),
  'payments.payqr': (db, p, app) => ({ methods: sjson(db, 'cfo.payment.qr', null) || [{ label: 'SAMPLE PAYMENT LINK', payload: 'https://pay.example.com/kamteam?amount={amount}&ref={invoice}', kind: 'link', note: 'Sample only // not a real payment code.' }], canEdit: app.can('cfo.billing.approve') }),
  'payments.sdt': (db) => T(db, 'cgo_partners_tb1').filter((x) => x.CLIid1).map((x) => { const c = cli(db, x.CLIid1); const s = sdtOf(db, x.CLIid1); return { PTRid1: x.PTRid1, Code1: x.Code1, Name1: x.Name1, CLIid1: x.CLIid1, Company1: c.Company1, ClientCode: c.Code1, ...s }; }),
  'payments.ended': (db) => T(db, 'vw_contracts1').filter((v) => ['Ended', 'Cancelled'].includes(v.Status1)).map((v) => { const r = reconcile(db, v.CTRid1); return { CTRid1: v.CTRid1, No1: v.No1, Company1: v.Company1, End1: v.End1, Status1: v.Status1, EndReason1: v.EndReason1, openTotal: r.openTotal, unbilledTotal: r.unbilledTotal, sdtBalance: r.sdt ? r.sdt.balance : null, clear: r.clear, recorded: r.lastRecorded }; }),
  'payments.reconcile': (db, p) => reconcile(db, Number(p.id)),

  // ---------------- 04 commissions ----------------
  'commissions.list': (db, p) => {
    let rows = T(db, 'cfo_commissions_tb1').map((m) => { const i = T(db, 'cfo_invoices_tb1').find((x) => x.INVid1 === m.INVid1) || {}; const x = ptr(db, m.PTRid1);
      return { ...m, InvoiceNo: i.No1, InvoiceStatus: i.Status1, Company1: ctr(db, i.CTRid1).Company1, PartnerCode: x?.Code1 ?? null, PartnerName: x?.Name1 ?? null, PayeeName: userName(db, m.PayeeUid1) }; }).reverse();
    if (p.Type1 === 'payouts') rows = rows.filter((m) => m.Type1 !== 'Marketing Allocation');
    const res = mockList(rows, { ...p, Type1: p.Type1 === 'payouts' ? undefined : p.Type1 }, { search: ['InvoiceNo', 'Company1', 'PartnerCode'], filters: { Status1: 'Status1', Type1: 'Type1' }, sortable: { date: 'COMdate1', amount: 'Amount1', type: 'Type1', status: 'Status1', partner: 'PartnerCode' } });
    const g = {}; for (const m of T(db, 'cfo_commissions_tb1')) { const k = m.Type1 + '|' + m.Status1; g[k] = g[k] || { Type1: m.Type1, Status1: m.Status1, n: 0, c: 0 }; g[k].n++; g[k].c += cents(m.Amount1); }
    res.summary = Object.values(g).map((x) => ({ Type1: x.Type1, Status1: x.Status1, n: x.n, amount: dec(x.c) }));
    return res;
  },
  'commissions.get': (db, p, app) => {
    const m = T(db, 'cfo_commissions_tb1').find((x) => x.COMid1 === Number(p.id)); const i = T(db, 'cfo_invoices_tb1').find((x) => x.INVid1 === m.INVid1) || {}; const v = ctr(db, i.CTRid1); const x = ptr(db, m.PTRid1);
    const me = app.me.Uid1; const alloc = m.Type1 === 'Marketing Allocation';
    return { ...m, InvoiceNo: i.No1, InvoiceType: i.Type1, InvoiceStatus: i.Status1, Deposit: i.Total1, CTRid1: v.CTRid1, Company1: v.Company1, CLIid1: v.CLIid1, DEALid1: v.DEALid1, ContractNo: v.No1,
      PartnerCode: x?.Code1 ?? null, PartnerName: x?.Name1 ?? null, PartnerType: x?.Type1 ?? null, PartnerStatus: x?.Status1 ?? null, PartnerClient: x?.CLIid1 ?? null, PayeeName: userName(db, m.PayeeUid1), CreatedBy: userName(db, m.Uid1), ApprovedBy: userName(db, m.ApproveUid1),
      eligibility: m.Status1 === 'Pending' ? { ok: i.Status1 === 'Paid', why: i.Status1 === 'Paid' ? [] : ['Deposit invoice not fully paid'], attribution: null } : null, sdt: x?.CLIid1 ? sdtOf(db, x.CLIid1) : null,
      can: { check: !alloc && m.Status1 === 'Pending' && can(app, 'cfo.commissions.prepare'), approve: !alloc && m.Status1 === 'Eligible' && can(app, 'cfo.commissions.approve') && m.Uid1 !== me && m.PayeeUid1 !== me,
        pay: !alloc && m.Status1 === 'Approved' && m.PayAs1 === 'Cash' && can(app, 'cfo.commissions.prepare') && m.PayeeUid1 !== me, sdt: !alloc && m.Status1 === 'Approved' && m.PayAs1 === 'SDT' && can(app, 'cfo.commissions.prepare'),
        reject: !alloc && ['Pending', 'Eligible'].includes(m.Status1) && can(app, 'cfo.commissions.approve') } };
  },
  'commissions.payouts': (db, p, app) => ({ rows: [{ POUid1: 1, PTRid1: 4, Gross1: '200.00', Fee1: '0.00', Tax1: '0.00', Net1: '200.00', Method1: 'Bank', Country1: 'PH', Hint1: 'Sample Bank ····1234', Status1: 'Requested', PaidOn1: null, Reference1: null, Reason1: null,
    POUdate1: '2026-12-11 10:00:00', PartnerCode: 'KAM-PTR-004', PartnerName: 'Sample partner', Tier1: 'Basic', Kyc1: 'Approved', PaidBy: null, LineCount: 1, commissions: [{ COMid1: 1, Type1: 'Outright', Amount1: '200.00', InvoiceNo: 'SAMPLE-INV', Company1: 'Sample client' }] }],
    window: { open: false, reason: 'cutoff', lastCutoff: '2026-12-10 12:59:00', nextCutoff: '2026-12-17 12:59:00', nextLabel: 'Wed Dec 16 · 11:59 PM ET', lastLabel: 'Wed Dec 9 · 11:59 PM ET', openedAt: null, min: '100.00' },
    batch: { n: 1, total: '200.00', done: 0, doneTotal: '0.00' }, canManage: app.can('cfo.payouts.manage') }),
  'commissions.partners': (db) => T(db, 'cgo_partners_tb1').map((x) => { const ms = T(db, 'cfo_commissions_tb1').filter((m) => m.PTRid1 === x.PTRid1 && ['Outright', 'Uni-Level'].includes(m.Type1));
    return { PTRid1: x.PTRid1, Code1: x.Code1, Name1: x.Name1, Type1: x.Type1, Status1: x.Status1, isClient: x.CLIid1 ? 1 : 0, n: ms.length, pending: sum(ms.filter((m) => ['Pending', 'Eligible'].includes(m.Status1)), 'Amount1'),
      approved: sum(ms.filter((m) => m.Status1 === 'Approved'), 'Amount1'), paid: sum(ms.filter((m) => m.Status1 === 'Paid'), 'Amount1') }; }),
  'commissions.statement': (db, p) => {
    const x = ptr(db, p.id); const rows = T(db, 'cfo_commissions_tb1').filter((m) => m.PTRid1 === x.PTRid1 && ['Outright', 'Uni-Level'].includes(m.Type1)).map((m) => { const i = T(db, 'cfo_invoices_tb1').find((y) => y.INVid1 === m.INVid1) || {}; return { ...m, InvoiceNo: i.No1, Company1: ctr(db, i.CTRid1).Company1 }; });
    const t = (f) => sum(rows.filter(f), 'Amount1');
    return { partner: { ...x, SponsorCode: ptr(db, x.ParentPTRid1)?.Code1 ?? null }, rows, totals: { pending: t((r) => ['Pending', 'Eligible'].includes(r.Status1)), approved: t((r) => r.Status1 === 'Approved'), paidCash: t((r) => r.Status1 === 'Paid' && r.PayAs1 !== 'SDT'), paidSdt: t((r) => r.Status1 === 'Paid' && r.PayAs1 === 'SDT') },
      sdt: x.CLIid1 ? sdtOf(db, x.CLIid1) : null, printed: today() };
  },

  // ---------------- 05 expenses, payroll & payables ----------------
  'expenses.list': (db, p) => {
    let rows = T(db, 'cfo_expenses_tb1').map((e) => expRow(db, e)).sort((a, b) => b.Date1.localeCompare(a.Date1));
    if (p.Status1 === 'payable') rows = rows.filter((e) => ['Unpaid', 'Scheduled'].includes(e.Status1));
    if (p.Delivery1 === '0' || p.Delivery1 === '1') rows = rows.filter((e) => String(e.Delivery1) === p.Delivery1);
    const res = mockList(rows, { ...p, Status1: p.Status1 === 'payable' ? undefined : p.Status1, Delivery1: undefined }, { search: ['Vendor1', 'Notes1'], filters: { Status1: 'Status1', Category1: 'Category1', Period1: 'Period1' }, sortable: { date: 'Date1', amount: 'Amount1', category: 'Category1', status: 'Status1', due: 'Due1', period: 'Period1' } });
    res.sum = sum(rows.filter((e) => (!p.Status1 || p.Status1 === 'payable' || e.Status1 === p.Status1) && (!p.Category1 || e.Category1 === p.Category1)), 'Amount1'); res.locked = lockedThrough(db);
    return res;
  },
  'expenses.get': (db, p, app) => { const e = expRow(db, T(db, 'cfo_expenses_tb1').find((x) => x.EXPid1 === Number(p.id))); const locked = isLocked(db, e.Date1);
    return { ...e, CreatedBy: userName(db, e.Uid1), locked, canEdit: can(app, 'cfo.expenses.manage') && e.Status1 !== 'Paid' && !e.task && !locked, canPay: e.task ? can(app, 'cfo.payroll.prepare') : can(app, 'cfo.expenses.manage'),
      canApproveGiving: e.Category1 === 'Corporate Giving' && !e.givingApproved && can(app, 'cfo.approvals.decide') && e.Status1 !== 'Paid' }; },
  'expenses.calendar': (db) => { const rows = T(db, 'cfo_expenses_tb1').filter((e) => ['Unpaid', 'Scheduled'].includes(e.Status1)).map((e) => expRow(db, e)).sort((a, b) => String(a.Due1).localeCompare(String(b.Due1)));
    return { rows, next30: sum(rows.filter((e) => e.Due1 && e.Due1 >= today() && e.Due1 <= addDays(today(), 30)), 'Amount1'), overdue: sum(rows.filter((e) => e.overdue), 'Amount1') }; },
  'expenses.payroll': (db) => T(db, 'tasks_tb1').filter((t) => t.Type1 === 'PAYROLL' && t.ToSys1 === 'cfo').sort((a, b) => b.Ref1.localeCompare(a.Ref1)).map((t) => { const tr = taskRows(db, t.TSKid1);
    return { ...taskRow(db, t), register: filesOf(db, 'tasks_tb1:' + t.TSKid1, 'Payroll Register').length, prepared: tr.length, total: sum(tr, 'Amount1'), paid: tr.length > 0 && tr.every((x) => x.Status1 === 'Paid') }; }),
  'expenses.payroll_get': (db, p, app) => {
    const t = taskRow(db, T(db, 'tasks_tb1').find((x) => x.TSKid1 === Number(p.id))); const rows = taskRows(db, t.TSKid1).map(({ EXPid1, Uid1, Category1, Amount1, Status1, Due1, Date1, Period1 }) => ({ EXPid1, Uid1, Category1, Amount1, Status1, Due1, Date1, Period1 }));
    const files = filesOf(db, 'tasks_tb1:' + t.TSKid1); const emp = t.Type1 === 'FINAL_PAY' ? T(db, 'chro_employees_tb1').find((e) => e.EMPid1 === refId(t.Ref1)) : null;
    const preparers = new Set([...rows.map((r) => r.Uid1), ...files.filter((f) => t.Type1 !== 'PAYROLL' || f.Kind1 === 'Payroll Register').map((f) => f.Uid1)]);
    return { ...t, files, hrFiles: t.Type1 === 'PAYROLL' ? filesOf(db, t.Ref1) : [], rows, total: sum(rows, 'Amount1'),
      employee: emp ? { EMPid1: emp.EMPid1, Code1: emp.Code1, Title1: emp.Title1, Division1: emp.Division1, Exit1: emp.Exit1, Status1: emp.Status1 } : null, payDue: emp?.Exit1 ? addDays(emp.Exit1, Number(setting(db, 'cfo.final_pay_days') || 30)) : null,
      canPrepare: can(app, 'cfo.payroll.prepare') && t.Status1 === 'Open' && !rows.length, canAuthorize: can(app, 'cfo.payroll.approve') && t.Status1 === 'Open' && rows.length > 0 && !preparers.has(app.me.Uid1) };
  },
  'expenses.finalpay': (db) => { const days = Number(setting(db, 'cfo.final_pay_days') || 30);
    return { days, rows: T(db, 'tasks_tb1').filter((t) => t.Type1 === 'FINAL_PAY' && t.ToSys1 === 'cfo').map((t) => { const e = T(db, 'chro_employees_tb1').find((x) => x.EMPid1 === refId(t.Ref1)) || {}; const due = e.Exit1 ? addDays(e.Exit1, days) : null;
      return { TSKid1: t.TSKid1, Ref1: t.Ref1, Title1: t.Title1, Status1: t.Status1, Done1: t.Done1, Code1: e.Code1, Position: e.Title1, Division1: e.Division1, Exit1: e.Exit1, payDue: due, overdue: t.Status1 === 'Open' && due && due < today() ? 1 : 0,
        files: filesOf(db, 'tasks_tb1:' + t.TSKid1).length, prepared: taskRows(db, t.TSKid1).length }; }) }; },

  // ---------------- 06 cash, budget & margin ----------------
  'cash.bank': (db) => { const c = cashAt(db, today()); const hist = [...new Set(T(db, 'cfo_bank_tb1').map((b) => b.AsOf1))].sort().map((d) => ({ AsOf1: d, Balance1: cashAt(db, d).cash }));
    return { accounts: c.accounts.map(({ Account1, AsOf1, Balance1 }) => ({ Account1, AsOf1, Balance1 })), cash: c.cash, history: hist, rows: T(db, 'cfo_bank_tb1').map((b) => ({ ...b, RecordedBy: userName(db, b.Uid1) })).reverse(),
      stale: c.accounts.some((a) => daysBetween(a.AsOf1, today()) > 7) }; },
  'cash.cash13': (db, p, app) => {
    const d = today(); const dow = (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7; const start = addDays(d, -dow); const coll = setting(db, 'cfo.collection_pct') || '92';
    const opening = cents(cashAt(db, d).cash); const open = openInv(db, app);
    const payrollAvg = Math.round(['Delivery Payroll', 'Admin Payroll'].reduce((a, k) => a + sumC(T(db, 'cfo_expenses_tb1').filter((e) => e.Category1 === k && e.Period1 >= addMonths(d.slice(0, 7), -3) && e.Period1 < d.slice(0, 7)), 'Amount1'), 0) / 3);
    let bal = opening; const weeks = [];
    for (let k = 0; k < 13; k++) {
      const from = addDays(start, 7 * k); const to = addDays(from, 6);
      const invC = pctC(open.filter((i) => (k === 0 ? i.Due1 <= to : i.Due1 >= from && i.Due1 <= to)).reduce((a, i) => a + cents(i.Balance1), 0), coll);
      const exp = sumC(T(db, 'cfo_expenses_tb1').filter((e) => ['Unpaid', 'Scheduled'].includes(e.Status1) && !e.Category1.endsWith('Payroll') && e.Due1 && (k === 0 ? e.Due1 <= to : e.Due1 >= from && e.Due1 <= to)), 'Amount1');
      const pay = sumC(T(db, 'cfo_expenses_tb1').filter((e) => ['Unpaid', 'Scheduled'].includes(e.Status1) && e.Category1.endsWith('Payroll') && e.Due1 && e.Due1 >= from && e.Due1 <= to), 'Amount1');
      const inflow = invC; const outflow = exp + pay; const close = bal + inflow - outflow;
      weeks.push({ from, to, invoices: dec(invC), setup: '0.00', monthly: '0.00', expenses: dec(exp), payroll: dec(pay), opening: dec(bal), inflow: dec(inflow), outflow: dec(outflow), closing: dec(close), low: close < payrollAvg });
      bal = close;
    }
    return { today: d, opening: dec(opening), collectionPct: coll, avgPayroll: dec(payrollAvg), weeks, closing: dec(bal) };
  },
  'cash.forecast': (db, p, app) => { const f = forecast12(db, today()); const m0 = today().slice(0, 7);
    const run = Math.round(sumC(T(db, 'cfo_expenses_tb1').filter((e) => e.Period1 >= addMonths(m0, -3) && e.Period1 < m0), 'Amount1') / 3);
    return { ...f, expenseRunRate: dec(run), canEdit: can(app, 'cfo.forecast.manage'), note: NO_PROFIT }; },
  'cash.budget': (db, p, app) => ({ ...budgetRows(db, p.period), locked: isLocked(db, p.period), canEdit: can(app, 'cfo.budget.manage') }),
  'cash.margin': (db, p) => margin(db, p.from || addDays(today(), -150), p.to || today()),
  'cash.rates': (db) => T(db, 'cfo_rates_tb1').map((r) => ({ ...r, SetBy: userName(db, r.Uid1) })).sort((a, b) => b.Effective1.localeCompare(a.Effective1)),
  'cash.lock_status': (db, p, app) => { const g = {}; for (const i of T(db, 'cfo_invoices_tb1').filter((x) => x.Status1 === 'Draft')) g[i.Period1] = (g[i.Period1] || 0) + 1;
    return { lockedThrough: lockedThrough(db), canLock: can(app, 'cfo.period.lock'), drafts: Object.entries(g).sort().map(([Period1, n]) => ({ Period1, n })) }; },
};

function sdtOf(db, cliId) {
  const ptrIds = T(db, 'cgo_partners_tb1').filter((x) => x.CLIid1 === Number(cliId)).map((x) => x.PTRid1);
  const issued = T(db, 'cfo_commissions_tb1').filter((m) => ptrIds.includes(m.PTRid1) && m.PayAs1 === 'SDT' && m.Status1 === 'Paid');
  const invIds = T(db, 'cfo_invoices_tb1').filter((i) => ctr(db, i.CTRid1).CLIid1 === Number(cliId)).map((i) => i.INVid1);
  const red = T(db, 'cfo_payments_tb1').filter((x) => x.Method1 === 'SDT' && invIds.includes(x.INVid1));
  const ledger = [...issued.map((m) => ({ kind: 'ISSUED', Date1: m.PaidOn1, Amount1: m.Amount1, Ref: `COM-${m.COMid1} ${m.Type1}` })),
    ...red.map((x) => ({ kind: 'REDEEMED', Date1: x.Paid1, Amount1: x.Amount1, Ref: T(db, 'cfo_invoices_tb1').find((i) => i.INVid1 === x.INVid1)?.No1 }))].sort((a, b) => String(a.Date1).localeCompare(String(b.Date1)));
  return { issued: sum(issued, 'Amount1'), redeemed: sum(red, 'Amount1'), balance: dec(sumC(issued, 'Amount1') - sumC(red, 'Amount1')), ledger };
}

function reconcile(db, id) {
  const v = ctr(db, id); const inv = T(db, 'cfo_invoices_tb1').filter((i) => i.CTRid1 === id);
  const openI = inv.filter((i) => OPEN.includes(i.Status1) && cents(i.Balance1) > 0);
  const unbilled = [];
  if (cents(v.Setup1) > 0 && !inv.some((i) => i.Type1 === 'Setup Deposit' && i.Status1 !== 'Void')) unbilled.push({ item: 'Setup deposit', amount: dec(pctC(cents(v.Setup1), v.DownPct1)) });
  if (cents(v.Setup1) > 0 && v.Status1 === 'Ended' && !inv.some((i) => i.Type1 === 'Setup Balance' && i.Status1 !== 'Void')) unbilled.push({ item: 'Setup balance', amount: dec(cents(v.Setup1) - pctC(cents(v.Setup1), v.DownPct1)) });
  if (v.Status1 === 'Ended' && v.MonthlyStart1 && cents(v.MRR1) > 0) {
    for (let m = v.MonthlyStart1.slice(0, 7); m <= String(v.End1).slice(0, 7) && m < today().slice(0, 7); m = addMonths(m, 1)) if (!inv.some((i) => i.Type1 === 'Monthly' && i.Period1 === m && i.Status1 !== 'Void')) unbilled.push({ item: 'Monthly fee ' + m, amount: v.MRR1 });
  }
  const isP = T(db, 'cgo_partners_tb1').some((x) => x.CLIid1 === v.CLIid1); const sdt = isP ? sdtOf(db, v.CLIid1) : null;
  const last = T(db, 'notes_tb1').filter((n) => n.Ref1 === 'cgo_contracts_tb1:' + id && n.Type1 === 'Review' && String(n.Body1).startsWith('RECONCILIATION')).pop();
  const openTotal = sum(openI, 'Balance1'); const unbilledTotal = sum(unbilled, 'amount');
  return { contract: { ...v, ClientCode: cli(db, v.CLIid1).Code1 }, openInvoices: openI, openTotal, unbilled, unbilledTotal, sdt: sdt ? { issued: sdt.issued, redeemed: sdt.redeemed, balance: sdt.balance } : null,
    commissions: T(db, 'cfo_commissions_tb1').filter((m) => inv.some((i) => i.INVid1 === m.INVid1)).map(({ COMid1, Type1, Amount1, Status1 }) => ({ COMid1, Type1, Amount1, Status1 })),
    lastRecorded: last ? last.NOTdate1 : null, clear: cents(openTotal) === 0 && cents(unbilledTotal) === 0 && (!sdt || cents(sdt.balance) === 0) };
}

function budgetRows(db, per) {
  const rows = []; let tb = 0; let ta = 0;
  for (const cat of CATS) {
    const b = cents(T(db, 'cfo_budget_tb1').find((x) => x.Period1 === per && x.Category1 === cat)?.Amount1 || 0);
    const a = sumC(T(db, 'cfo_expenses_tb1').filter((e) => e.Period1 === per && e.Category1 === cat), 'Amount1');
    if (!b && !a) continue;
    const pct = b ? ((a - b) * 100 / b).toFixed(2) : null;
    rows.push({ Category1: cat, budget: dec(b), actual: dec(a), variance: dec(a - b), variancePct: pct, rag: pct === null ? 'R' : ragVar(pct) }); tb += b; ta += a;
  }
  const tv = tb ? ((ta - tb) * 100 / tb).toFixed(2) : null;
  return { period: per, rows, total: { budget: dec(tb), actual: dec(ta), variancePct: tv, rag: ragVar(tv) } };
}

function margin(db, from, to) {
  const rateOf = (div, d) => T(db, 'cfo_rates_tb1').filter((r) => r.Division1 === div && r.Effective1 <= d).sort((a, b) => b.Effective1.localeCompare(a.Effective1))[0];
  const empOf = (uid) => T(db, 'chro_employees_tb1').find((e) => e.AccountUid1 === uid);
  const by = { c: {}, p: {} };
  const add = (key, k, name, f, v) => { const o = by[key][k] = by[key][k] || { name, revenue: 0, cost: 0, hours: 0, unrated: 0 }; o[f] += v; };
  for (const l of T(db, 'cfo_invlines_tb1')) { const i = T(db, 'cfo_invoices_tb1').find((x) => x.INVid1 === l.INVid1); if (!i || i.Status1 === 'Void' || i.Issue1 < from || i.Issue1 > to) continue;
    const v = ctr(db, i.CTRid1); const s = T(db, 'cgo_services_tb1').find((x) => x.SRVid1 === l.SRVid1); add('c', v.CLIid1, v.Company1, 'revenue', cents(l.Amount1)); add('p', s?.Code1 || '', s?.Name1 || '', 'revenue', cents(l.Amount1)); }
  for (const t of T(db, 'coo_timesheets_tb1')) { if (t.Status1 !== 'Approved' || t.Work1 < from || t.Work1 > to) continue;
    const pj = T(db, 'coo_projects_tb1').find((x) => x.PRJid1 === t.PRJid1); if (!pj) continue; const v = ctr(db, pj.CTRid1); const e = empOf(t.Uid1); const r = e ? rateOf(e.Division1, t.Work1) : null;
    const cost = Math.round(Number(t.Hours1) * cents(r?.HourlyCost1 || 0)); const h = Math.round(Number(t.Hours1) * 100);
    for (const [key, k, nm] of [['c', v.CLIid1, v.Company1], ['p', pj.Package1 || '', (T(db, 'cgo_services_tb1').find((s) => s.Code1 === pj.Package1) || {}).Name1 || '']]) { add(key, k, nm, 'cost', cost); add(key, k, nm, 'hours', h); if (!r) add(key, k, nm, 'unrated', 1); } }
  const out = (o, k, kn) => Object.entries(o).map(([id, x]) => { const mg = x.revenue - x.cost; const pct = x.revenue ? (mg * 100 / x.revenue).toFixed(2) : null;
    return { [k]: k === 'CLIid1' ? Number(id) : id, [kn]: x.name, revenue: dec(x.revenue), cost: dec(x.cost), hours: dec(x.hours), unrated: x.unrated, margin: dec(mg), marginPct: pct, rag: pct === null ? 'A' : Number(pct) >= 40 ? 'G' : Number(pct) >= 20 ? 'A' : 'R' }; })
    .sort((a, b) => Number(a.margin) - Number(b.margin));
  return { from, to, clients: out(by.c, 'CLIid1', 'Company1'), packages: out(by.p, 'Package', 'PackageName'), note: 'OFFLINE PREVIEW // Margin = invoice revenue - approved hours x division hourly cost. Salaries are never shown.' };
}
