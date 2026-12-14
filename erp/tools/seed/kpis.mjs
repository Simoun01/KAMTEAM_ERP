// Sample world part 6: published KPI history (2026-05..2026-11), commentary and CEO targets.
// CGO, CFO, the COO AUTO columns and part of CHRO are derived from the sample data with the PHP formulas; the rest are illustrative sample numbers.
import { ins, uidOf, MONTHS, T, addDays, monday, weekdaysBetween } from './world.mjs';

const HIST = MONTHS.slice(0, 7); // 2026-05 .. 2026-11 (December is the open period)
const f2 = (n) => Number(n).toFixed(2);

// last day of a YYYY-MM period
const monthEnd = (per) => { const [y, m] = per.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
// cents arithmetic so the history matches PHP's DECIMAL math (no float drift)
const cents = (v) => Math.round(Number(v) * 100);
function chroDerived(per) {
  const e = monthEnd(per);
  const employed = T.chro_employees_tb1.filter((x) => x.Type1 !== 'Contractor' && x.Start1 <= e && (!x.Exit1 || x.Exit1 > e));
  const actual = employed.length;
  const planned = T.chro_plan_tb1.filter((x) => x.Period1 === per).reduce((a, x) => a + Number(x.Planned1), 0);
  const rev = T.cfo_invoices_tb1.filter((x) => x.Period1 === per && x.Status1 !== 'Void').reduce((a, x) => a + cents(x.Total1), 0);
  const paid = new Set(T.chro_employees_tb1.filter((x) => x.Start1 <= e && (!x.Exit1 || x.Exit1 > e) && x.Status1 !== 'Pre-boarding').map((x) => x.EMPid1));
  const payroll = T.chro_private_tb1.filter((x) => paid.has(x.EMPid1) && x.MonthlyRate1 != null).reduce((a, x) => a + cents(x.MonthlyRate1), 0);
  const pct = rev ? Math.max(-999.99, Math.min(999.99, payroll * 100 / rev)) : 0;
  return { ActualHeadcount1: actual, PlannedHeadcount1: planned, RevPerEmployee1: actual ? (rev / 100 / actual).toFixed(2) : '0.00', PayrollToRevPct1: pct.toFixed(2) };
}

// CGO history from the sample CRM with the same formulas as cgo/api/kpi.php (B3 06)
const r2 = (x) => Math.sign(x) * Math.round(Math.abs(x) * 100 + 1e-9) / 100; // ROUND(x, 2) half away from zero, like MariaDB
const addMonthsYm = (per, n) => { const [y, m] = per.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
function cgoDerived(per, gm, targetFor) {
  const s = per + '-01'; const e = monthEnd(per);
  const cliOf = (c) => T.cgo_deals_tb1.find((d) => d.DEALid1 === T.cgo_proposals_tb1.find((p) => p.PROid1 === c.PROid1).DEALid1).CLIid1;
  const ctrs = T.cgo_contracts_tb1.filter((c) => ['Signed', 'Ended'].includes(c.Status1)).map((c) => ({ ...c, CLI: cliOf(c) }));
  const signed = ctrs.filter((c) => c.Signed1);
  const first = (c) => !signed.some((x) => x.CLI === c.CLI && (x.Signed1 < c.Signed1 || (x.Signed1 === c.Signed1 && x.CTRid1 < c.CTRid1)));
  const newCtr = signed.filter((c) => c.Signed1 >= s && c.Signed1 <= e && first(c));
  const net = newCtr.reduce((a, c) => a + cents(c.Total1), 0);
  const newClients = new Set(newCtr.map((c) => c.CLI)).size;
  const avgMrr = newCtr.length ? Math.round(newCtr.reduce((a, c) => a + cents(c.MRR1), 0) / newCtr.length) / 100 : 0;
  const ns = addMonthsYm(per, 1) + '-01'; const ne = monthEnd(addMonthsYm(per, 3));
  const open = T.cgo_deals_tb1.filter((d) => !d.Stage1.startsWith('Closed') && d.Expected1 && d.Expected1 >= ns && d.Expected1 <= ne);
  const pipe = open.reduce((a, d) => a + cents(d.Value1), 0);
  const tgt = [1, 2, 3].reduce((a, i) => a + cents(targetFor(addMonthsYm(per, i)) || 0), 0);
  const closed = T.cgo_deals_tb1.filter((d) => d.Closed1 && d.Closed1 >= s && d.Closed1 <= e);
  const won = closed.filter((d) => d.Stage1 === 'Closed Won'); const lost = closed.filter((d) => d.Stage1 === 'Closed Lost');
  const day = (x) => Date.parse(x.slice(0, 10) + 'T00:00:00Z') / 86400000;
  const cycle = won.length ? Math.round(won.reduce((a, d) => a + day(d.Closed1) - day(d.DEALdate1), 0) / won.length) : 0;
  const sm = T.cfo_expenses_tb1.filter((x) => x.Category1 === 'Sales & Marketing' && x.Period1 === per).reduce((a, x) => a + cents(x.Amount1), 0);
  const cac = newClients ? r2(sm / 100 / newClients) : 0;
  const active = (d, clis) => ctrs.filter((c) => c.Start1 <= d && (!c.End1 || c.End1 >= d) && (!clis || clis.has(c.CLI)));
  const mrr = (list) => list.reduce((a, c) => a + cents(c.MRR1), 0);
  const churnMrr = ctrs.filter((c) => c.Status1 === 'Ended' && c.EndReason1 === 'Churned' && c.End1 >= s && c.End1 <= e).reduce((a, c) => a + cents(c.MRR1), 0);
  const startMrr = mrr(active(s));
  const churn = startMrr ? r2(churnMrr * 100 / startMrr) : 0;
  const life = churn > 0 ? Math.min(60, r2(100 / churn)) : 60;
  const gp = r2(avgMrr * gm / 100); const ltv = r2(gp * life);
  const [ey, em, ed] = e.split('-').map(Number); const then = `${ey - 1}-${String(em).padStart(2, '0')}-${String(ed).padStart(2, '0')}`;
  const cohort = new Set(active(then).map((c) => c.CLI));
  const mThen = mrr(active(then, cohort)); const mNow = mrr(active(e, cohort));
  const wonV = (list) => list.reduce((a, d) => a + cents(d.Value1), 0);
  const seg = {}; won.forEach((d) => { const ind = T.cgo_clients_tb1.find((c) => c.CLIid1 === d.CLIid1).Industry1; seg[ind] = (seg[ind] || 0) + cents(d.Value1); });
  const top = Object.entries(seg).sort((a, b) => b[1] - a[1])[0];
  const total = wonV(won); const IN = ['Website', 'Inbound', 'Referral', 'Partner', 'Social', 'Search']; const OUT = ['Outbound', 'Email'];
  const share = (list) => (total ? r2(wonV(list) * 100 / total) : 0);
  return { NetNewRev1: f2(net / 100), PipelineRatio1: f2(tgt ? r2(pipe / tgt) : 0), WinRatePct1: f2(won.length + lost.length ? r2(won.length * 100 / (won.length + lost.length)) : 0), AvgDealCycleDays1: cycle,
    CAC1: f2(cac), LtvCacRatio1: f2(cac ? r2(ltv / cac) : 0), CacPaybackMonths1: gp > 0 ? Math.round(cac / gp) : 0, NRRPct1: f2(mThen ? r2(mNow * 100 / mThen) : 0), GrossChurnPct1: f2(churn),
    ExpansionRev1: f2(wonV(won.filter((d) => d.Type1 === 'Expansion')) / 100), TopSegment1: top ? top[0] : 'None', InboundPct1: f2(share(won.filter((d) => IN.includes(d.Source1)))), OutboundPct1: f2(share(won.filter((d) => OUT.includes(d.Source1)))) };
}

// CFO history from the sample ledger with the same formulas as cfo/api/_kpi.php (B3 07), in integer cents with
// MariaDB's DECIMAL rounding (division to 6 decimals, then ROUND half away from zero), so 07 KPI CLOSE recomputes these rows exactly.
const rdiv = (n, d) => { const s = Math.sign(n) * Math.sign(d); const a = Math.abs(n); const b = Math.abs(d); const q = Math.floor(a / b); return s * (2 * (a - q * b) >= b ? q + 1 : q); };
const div6 = (n, d) => rdiv(n * 1e6, d); // n / d at scale 6, in millionths
const pctOf = (n, d) => (d <= 0 ? '0.00' : (Math.max(-99999, Math.min(99999, rdiv(div6(n, d), 100))) / 100).toFixed(2));
const sumC = (rows, k) => rows.reduce((a, x) => a + cents(x[k]), 0);
function cashOnHand(asOf) {
  const latest = {};
  for (const b of T.cfo_bank_tb1) if (b.AsOf1 <= asOf && (!latest[b.Account1] || b.AsOf1 > latest[b.Account1].AsOf1)) latest[b.Account1] = b;
  return sumC(Object.values(latest), 'Balance1');
}
function agingTotal(asOf) {
  let t = 0;
  for (const i of T.cfo_invoices_tb1) {
    if (['Draft', 'Void'].includes(i.Status1) || i.Issue1 > asOf) continue;
    const open = cents(i.Total1) - sumC(T.cfo_payments_tb1.filter((p) => p.INVid1 === i.INVid1 && p.Paid1 <= asOf), 'Amount1');
    if (open > 0) t += open;
  }
  return t;
}
function forecastTotals(asOf) {
  const ctr = T.cgo_contracts_tb1;
  const mrr = sumC(ctr.filter((c) => ['Signed', 'Ended'].includes(c.Status1) && c.Start1 <= asOf && (!c.End1 || c.End1 >= asOf) && c.MonthlyStart1 && c.MonthlyStart1 <= asOf), 'MRR1');
  const setup = ctr.filter((c) => c.Status1 === 'Signed' && c.BalanceDue1 && c.BalanceDue1 > asOf && !T.cfo_invoices_tb1.some((i) => i.CTRid1 === c.CTRid1 && i.Type1 === 'Setup Balance' && i.Status1 !== 'Void'))
    .reduce((a, c) => a + cents(c.Setup1) - rdiv(cents(c.Setup1) * Math.round(Number(c.DownPct1) * 100), 10000), 0);
  const f = JSON.parse(T.settings_tb1.find((x) => x.Key1 === 'cfo.forecast')?.Value1 || '{}');
  const out = {};
  for (const k of ['Best', 'Base', 'Worst']) {
    const g = Math.round(Number(f[k]?.growthPct ?? { Best: 6, Base: 3, Worst: -2 }[k]) * 10000); // DECIMAL(9,4)
    let rev = mrr; let total = 0;
    for (let m = 0; m < 12; m++) { if (m) rev = rdiv(rev * (1000000 + g), 1000000); total += m ? rev : rev + setup; }
    out[k] = (total / 100).toFixed(2);
  }
  return out;
}
function cfoDerived(per) {
  const s = per + '-01'; const e = monthEnd(per); const days = Number(e.slice(8));
  const exp = T.cfo_expenses_tb1.filter((x) => x.Period1 === per);
  const rev = sumC(T.cfo_invoices_tb1.filter((x) => x.Period1 === per && x.Status1 !== 'Void'), 'Total1');
  const cash = cashOnHand(e);
  const paidExp = sumC(exp.filter((x) => x.Status1 === 'Paid'), 'Amount1');
  const pays = T.cfo_payments_tb1.filter((p) => p.Paid1 >= s && p.Paid1 <= e);
  const recv = sumC(pays, 'Amount1'); const recvCash = sumC(pays.filter((p) => p.Method1 !== 'SDT'), 'Amount1');
  const burn = paidExp - recv;
  const runway = burn > 0 ? (Math.min(99999, rdiv(div6(cash, burn), 100000)) / 10).toFixed(1) : '99.0';
  const delivery = sumC(exp.filter((x) => Number(x.Delivery1) === 1), 'Amount1');
  const opex = sumC(exp.filter((x) => x.Category1 !== 'Taxes & Fees'), 'Amount1');
  const all = sumC(exp, 'Amount1');
  const budget = sumC(T.cfo_budget_tb1.filter((x) => x.Period1 === per), 'Amount1');
  const ar = agingTotal(e);
  const dso = rev > 0 ? Math.min(9999, rdiv(div6(ar, rev) * days, 1e6)) : 0;
  const lim = new Date(Date.parse(e + 'T00:00:00Z') + 30 * 86400000).toISOString().slice(0, 10);
  const ap = sumC(T.cfo_expenses_tb1.filter((x) => ['Unpaid', 'Scheduled'].includes(x.Status1) && x.Due1 && x.Due1 <= lim), 'Amount1');
  const fc = forecastTotals(e);
  const c2 = (c) => (c / 100).toFixed(2);
  return { CashOnHand1: c2(cash), MonthlyNetBurn1: c2(burn), RunwayMonths1: runway, FreeCashFlow1: c2(recvCash - paidExp), GrossMarginPct1: pctOf(rev - delivery, rev), OpMarginPct1: pctOf(rev - opex, rev),
    EBITDA1: c2(rev - opex), BudgetVarPct1: pctOf(all - budget, budget), ARAgingTotal1: c2(ar), DSODays1: dso, APScheduleTotal1: c2(ap), ForecastBest1: fc.Best, ForecastBase1: fc.Base, ForecastWorst1: fc.Worst };
}

// COO AUTO columns with the same formulas as coo/api/_kpi.php (B5 11); hours in exact hundredths
const DELIV = ['SEARCH', 'DIGMKT', 'BIZSYS', 'SOFTWARE', 'INTSYS'];
const ratio2 = (a, b, mul = 1) => (b ? (rdiv(a * mul * 100, b) / 100).toFixed(2) : '0.00');
const deliveryStaff = (from, to) => T.chro_employees_tb1.filter((e) => DELIV.includes(e.Division1) && e.Status1 !== 'Pre-boarding' && e.Start1 <= to && (!e.Exit1 || e.Exit1 >= from));
const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
function availableC(staff, from, to) {
  let c = 0;
  for (const e of staff) { const a = from > e.Start1 ? from : e.Start1; const b = e.Exit1 && e.Exit1 < to ? e.Exit1 : to; c += a > b ? 0 : Math.floor(cents(e.WeeklyHrs1) * weekdaysBetween(a, b).length / 5); }
  const ids = new Set(staff.map((e) => e.EMPid1));
  for (const l of T.chro_leave_tb1.filter((x) => x.Status1 === 'Approved' && ids.has(x.EMPid1) && x.Start1 <= to && x.End1 >= from)) {
    const ov = dayDiff(l.Start1 > from ? l.Start1 : from, l.End1 < to ? l.End1 : to) + 1; const span = dayDiff(l.Start1, l.End1) + 1; c -= rdiv(cents(l.Hours1) * ov, span);
  }
  return Math.max(0, c);
}
function cooDerived(per) {
  const s = per + '-01'; const e = monthEnd(per); const inP = (dt) => dt && dt.slice(0, 10) >= s && dt.slice(0, 10) <= e;
  const comp = T.coo_deliverables_tb1.filter((d) => inP(d.Completed1));
  const ok = comp.filter((d) => d.Due1 && d.Completed1.slice(0, 10) <= d.Due1).length;
  const deliv = T.coo_projects_tb1.filter((p) => p.Delivered1 && p.Delivered1 >= s && p.Delivered1 <= e);
  const back = T.coo_deliverables_tb1.filter((d) => d.DLVdate1.slice(0, 10) <= e && d.Status1 !== 'Cancelled' && (!d.Completed1 || d.Completed1 > e + ' 23:59:59'));
  const staff = deliveryStaff(s, e); const uids = new Set(staff.map((x) => x.AccountUid1));
  const avail = availableC(staff, s, e);
  const bill = T.coo_timesheets_tb1.filter((t) => t.Status1 === 'Approved' && t.Billable1 === 1 && t.Work1 >= s && t.Work1 <= e && uids.has(t.Uid1)).reduce((a, t) => a + cents(t.Hours1), 0);
  const done = T.coo_deliverables_tb1.filter((d) => d.Status1 === 'Completed' && inP(d.Completed1)).length;
  const head = staff.filter((x) => x.Start1 <= e && (!x.Exit1 || x.Exit1 > e)).length;
  let w0 = monday(addDays(e, 1)); if (w0 <= e) w0 = addDays(w0, 7); const w4 = addDays(w0, 27);
  const nstaff = deliveryStaff(w0, w4); const nids = new Set(nstaff.map((x) => x.AccountUid1));
  const alloc = T.coo_allocations_tb1.filter((a) => a.Week1 >= w0 && a.Week1 <= w4 && nids.has(a.WorkerUid1)).reduce((a, x) => a + cents(x.Hours1), 0);
  const r1q = T.coo_qa_tb1.filter((q) => q.Round1 === 1 && ['Pass', 'Fail'].includes(q.Result1) && inP(q.Completed1));
  const res = T.coo_tickets_tb1.filter((t) => inP(t.Resolved1)); const rated = res.filter((t) => t.Csat1 != null);
  return { OTDPct1: ratio2(ok, comp.length, 100), OrderCycleDays1: deliv.length ? (rdiv(deliv.reduce((a, p) => a + dayDiff(p.Start1, p.Delivered1), 0) * 100, deliv.length) / 100).toFixed(2) : '0.00',
    BacklogAgingDays1: back.length ? rdiv(back.reduce((a, d) => a + dayDiff(d.DLVdate1.slice(0, 10), e), 0), back.length) : 0, UtilizationPct1: ratio2(bill, avail, 100), OutputPerEmp1: ratio2(done, head),
    CapacityVsDemand1: ratio2(availableC(nstaff, w0, w4), alloc), DefectRatePct1: ratio2(r1q.filter((q) => q.Result1 === 'Fail').length, r1q.length, 100),
    TicketVolume1: T.coo_tickets_tb1.filter((t) => inP(t.TKTdate1)).length, FCRPct1: ratio2(res.filter((t) => t.FCR1 === 1).length, res.length, 100),
    CSATScore1: ratio2(rated.reduce((a, t) => a + t.Csat1, 0), rated.length, 20), _late: comp.length - ok, _n: comp.length };
}

let cooNov = null;
export function buildKpis() {
  const chief = { cgo: uidOf('Chief Growth Officer'), coo: uidOf('Chief Operating Officer'), cfo: uidOf('Chief Financial Officer'), chro: uidOf('Chief Human Resources Officer'), cto: uidOf('Chief Technology Officer') };
  const ceo = uidOf('Chief Executive Officer');
  // CEO targets for 2026-11 and 2026-12 (owned by CEO; seeded with the CTO platform rows)
  const TG = {
    // NRR has no target yet: the first 12-month client cohort only exists from 2026-12
    cgo: { NetNewRev1: 40000, PipelineRatio1: 3, WinRatePct1: 35, GrossChurnPct1: 3, LtvCacRatio1: 3 },
    coo: { OTDPct1: 92, UtilizationPct1: 82, CSATScore1: 90, DefectRatePct1: 8, FCRPct1: 65 },
    cfo: { CashOnHand1: 80000, RunwayMonths1: 12, GrossMarginPct1: 58, DSODays1: 30, BudgetVarPct1: 0 },
    chro: { PlannedHeadcount1: 66, TimeToFillDays1: 30, ENPSScore1: 20, AttendancePct1: 96, SuccessionCovPct1: 70, RegretTurnoverPct1: 1 },
    cto: { AvailabilityPct1: 99.9, CriticalIncidents1: 0, OpenCritVulns1: 0, AuditPassPct1: 90, OnTimeFeaturePct1: 85 },
  };
  HIST.forEach((per, i) => {
    const pub = (d) => { const [y, m] = per.split('-').map(Number); const nm = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; return `${nm}-0${d} 10:00:00`; };
    // the CFO row first: the CGO LTV uses the same period's published gross margin (cgo/api/kpi.php)
    const cf = cfoDerived(per);
    ins('cfo_tb1', { Uid1: chief.cfo, Period1: per, ...cf, CFOdate1: pub(3) }, 'cfo');
    const cg = cgoDerived(per, Number(cf.GrossMarginPct1), () => TG.cgo.NetNewRev1); // same NetNewRev1 target in force every month (PHP falls back to the first target set)
    ins('cgo_tb1', { Uid1: chief.cgo, Period1: per, ...cg, CGOdate1: pub(3) }, 'cgo');
    const co = cooDerived(per); const { _late, _n, ...coV } = co; if (per === '2026-11') cooNov = co;
    ins('coo_tb1', { Uid1: chief.coo, Period1: per, ...coV, InventoryTurn1: '0.00', LeadTimeVarDays1: f2(3.2 - i * 0.2), VendorRiskAlerts1: i === 6 ? 2 : i % 3 === 0 ? 1 : 0, COOdate1: pub(4) }, 'coo');
    const hd = chroDerived(per);
    ins('chro_tb1', { Uid1: chief.chro, Period1: per, ActualHeadcount1: hd.ActualHeadcount1, PlannedHeadcount1: hd.PlannedHeadcount1, TimeToFillDays1: 38 - i * 2, OfferAcceptPct1: f2(i === 3 ? 50 : 80 + i * 2), RegretTurnoverPct1: f2(i === 1 ? 1.6 : 0),
      Attrition90DayPct1: f2(i === 3 ? 33.3 : 0), DeptTurnoverPct1: f2(i === 1 || i === 3 || i === 5 ? 1.6 : 0), RevPerEmployee1: hd.RevPerEmployee1, PayrollToRevPct1: hd.PayrollToRevPct1, OvertimeAlertCnt1: i === 6 ? 2 : i % 3 === 0 ? 1 : 0,
      ENPSScore1: i < 2 ? 18 : i < 5 ? 22 : 14, SuccessionCovPct1: f2(58 + i * 2), AttendancePct1: f2(95.2 + i * 0.3 - (i === 6 ? 0.9 : 0)), CHROdate1: pub(5) }, 'chro');
    ins('cto_tb1', { Uid1: chief.cto, Period1: per, AvailabilityPct1: (i === 1 ? 99.62 : 99.92 + (i % 3) * 0.02).toFixed(3), CriticalIncidents1: i === 1 ? 1 : 0, MTTRMinutes1: [0, 95, 300, 140, 30, 60, 180][i], SprintVelocity1: 28 + i * 2, OnTimeFeaturePct1: f2(78 + i * 2),
      TechDebtRatioPct1: f2(18 - i * 0.6), OpenCritVulns1: i === 6 ? 1 : 0, AuditPassPct1: f2(i === 6 ? 72.73 : 81.82 + (i % 2) * 9.09), ComplianceStats1: i === 6 ? 'At Risk' : 'Compliant', CloudSpend1: f2(3040 + i * 35), CloudBudgetVarPct1: f2(-2 + i * 0.6),
      CostPerUser1: (48.5 + i * 0.3).toFixed(4), AIComputeSpend1: f2(300 + (i > 3 ? 60 : 0)), CTOdate1: pub(4) }, 'cto');
  });
  // commentary (2 sentences each; <= 400 chars)
  const C = {
    cgo: ['Net new revenue reached 71,700 from 5 new clients, the best month so far; October was low at 22,200 after two delayed closes.', 'Weekly follow-up on stalled Negotiation deals. NRR is reported from December, when the first 12-month client cohort exists.'],
    coo: [`On-time delivery was ${cooNov.OTDPct1}% in November: ${cooNov._late} of ${cooNov._n} tasks closed late while SOFTWARE ran above 92% utilization.`, 'Workforce request sent to CHRO for one backend developer; QA hold reasons reviewed every Friday.'],
    cfo: ['PROVISIONAL: November payroll is not booked yet (PAYROLL task open), so burn, runway and margins exclude about 40k of salaries; May-Oct margins were below zero.', 'Payroll Officer to prepare the register this week, then re-close November; overdue invoices escalated to account managers.'],
    chro: ['eNPS fell in October, mainly in SOFTWARE where overtime alerts rose; attendance stayed above 95%.', 'Backend Developer requisition drafted; rest-day rotation for night shift being piloted with the division.'],
    cto: ['Controls passed 8 of 11: the November ERP restore test failed and one laptop is non-compliant.', 'Backup job fixed and restore re-test scheduled within 7 days; laptop encryption enforced before next login.'],
  };
  HIST.forEach((per, i) => {
    for (const sys of Object.keys(chief)) {
      const [why, action] = i === 6 ? C[sys] : [`${per}: numbers moved within the expected range for the period.`, 'No corrective action needed; continue the current plan and watch the amber items.'];
      ins('commentary_tb1', { Uid1: chief[sys], Period1: per, Pillar1: sys, Why1: why, Action1: action, CMTdate1: `${per === '2026-11' ? '2026-12' : HIST[i + 1] || '2026-12'}-05 10:30:00` }, sys);
    }
  });
  for (const per of ['2026-11', '2026-12']) for (const [p, m] of Object.entries(TG)) for (const [k, v] of Object.entries(m)) ins('targets_tb1', { Uid1: ceo, Period1: per, Pillar1: p, Metric1: k, Target1: f2(v), TGTdate1: `${per}-01 09:00:00` }, 'cto');
}
