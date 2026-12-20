// CFO 00 // OVERVIEW: DAILY (payments received, deposits awaiting verification, collections due, promises due),
// MY QUEUE (tasks + finance work lists), WEEKLY (printable: AR aging trend, cash position, open approvals) and
// MONTHLY (the four reports: Cash & Runway / P&L Variance / Working Capital & Collections / Rolling 12-Month Forecast,
// plus exceptions). Every figure comes from the server in DECIMAL; nothing is labelled profit.
import { h, fmt, chip, card, stat, simpleTable, pageHead, tabset, countdown, chart, PALETTE } from '../../shared/ui/ui.js';
import { app, get, byMonth } from '../../shared/ui/core.js';
import { myQueue } from '../../shared/ui/panels.js';
import { monthlyReports } from '../../shared/ui/kpi.js';
import { money, flag, late, ragFlag, signed, banner, AGING, NO_PROFIT, CONFIDENTIAL } from './lib.js';
import { securityStream } from '../../shared/ui/security-stream.js';

export const KPI_COLS = [
  { key: 'CashOnHand1', label: 'Cash on hand', dir: 'up', auto: true, unit: '$' },
  { key: 'MonthlyNetBurn1', label: 'Monthly net burn', dir: 'down', auto: true, unit: '$' },
  { key: 'RunwayMonths1', label: 'Runway', dir: 'up', auto: true, unit: 'mo', dec: 1 },
  { key: 'FreeCashFlow1', label: 'Free cash flow', dir: 'up', auto: true, unit: '$' },
  { key: 'GrossMarginPct1', label: 'Gross margin', dir: 'up', auto: true, unit: '%', dec: 2 },
  { key: 'OpMarginPct1', label: 'Operating margin', dir: 'up', auto: true, unit: '%', dec: 2 },
  { key: 'EBITDA1', label: 'EBITDA', dir: 'up', auto: true, unit: '$' },
  { key: 'BudgetVarPct1', label: 'Budget variance (spend vs budget)', dir: 'down', auto: true, unit: '%', dec: 2 },
  { key: 'ARAgingTotal1', label: 'AR outstanding', dir: 'down', auto: true, unit: '$' },
  { key: 'DSODays1', label: 'Days sales outstanding', dir: 'down', auto: true, unit: 'd' },
  { key: 'APScheduleTotal1', label: 'Payables due in 30 days', dir: 'down', auto: true, unit: '$' },
  { key: 'ForecastBest1', label: '12-month revenue forecast: Best', dir: 'up', auto: true, unit: '$' },
  { key: 'ForecastBase1', label: '12-month revenue forecast: Base', dir: 'up', auto: true, unit: '$' },
  { key: 'ForecastWorst1', label: '12-month revenue forecast: Worst', dir: 'up', auto: true, unit: '$' },
];
const GROUPS = [
  { title: 'CASH & RUNWAY', keys: ['CashOnHand1', 'MonthlyNetBurn1', 'RunwayMonths1', 'FreeCashFlow1'] },
  { title: 'P&L VARIANCE', keys: ['GrossMarginPct1', 'OpMarginPct1', 'EBITDA1', 'BudgetVarPct1'] },
  { title: 'WORKING CAPITAL & COLLECTIONS', keys: ['ARAgingTotal1', 'DSODays1', 'APScheduleTotal1'] },
  { title: 'ROLLING 12-MONTH FORECAST', keys: ['ForecastBest1', 'ForecastBase1', 'ForecastWorst1'] },
];

const goTask = (t) => { location.hash = '#/approvals/' + t.TSKid1; };
// Every CFO task type opens its own screen; ISSUE and CORRECTIVE are closed with DONE + the resolution.
export const QUEUE_HANDLERS = {
  CONTRACT_REVIEW: goTask, DISCOUNT: goTask, TOOL_COST: goTask, ACTIVATION: goTask,
  PAYROLL: (t) => { location.hash = '#/expenses/payroll/' + t.TSKid1; },
  COLLECTION: (t) => { const [tb, id] = String(t.Ref1 || '').split(':'); location.hash = tb === 'cfo_invoices_tb1' ? '#/billing/' + id : tb === 'cgo_partner_terms_tb1' ? '#/payments/plans' : '#/payments/collections'; },
  FINAL_PAY: (t) => { location.hash = '#/expenses/finalpay/' + t.TSKid1; },
};

export async function overview(el) {
  el.append(pageHead('CFO // 00 // OVERVIEW', 'Finance', 'desk', [h('button', { class: 'sm no-print', on: { click: () => window.print() } }, 'PRINT →')]));
  el.append(tabset([
    { id: 'daily', label: 'DAILY', render: daily },
    { id: 'queue', label: 'MY QUEUE', render: queue },
    { id: 'weekly', label: 'WEEKLY // FINANCE REVIEW', render: weekly },
    { id: 'monthly', label: 'MONTHLY', render: byMonth(monthly) },
    { id: 'security', label: 'SECURITY REPORTS', render: async (x) => { const c = await securityStream(); if (c) x.append(c); } },
  ]));
}

const invCols = [{ key: 'No1', label: 'INVOICE', mono: true }, { key: 'Company1', label: 'CLIENT' }, { key: 'Type1', label: 'TYPE' }, { label: 'DUE', render: (i) => fmt.date(i.Due1) },
  { label: 'BALANCE', num: true, render: (i) => money(i.Balance1) }, { label: 'LATE', render: (i) => late(i.daysLate) }];
const openInv = (i) => { location.hash = '#/billing/' + i.INVid1; };
const taskCols = [{ label: 'TASK', render: (t) => h('span', { class: 'mono' }, 'TSK-' + t.TSKid1) }, { label: 'TYPE', render: (t) => h('span', { class: 'chip ink' }, t.Type1) }, { key: 'Title1', label: 'TITLE' },
  { label: 'DUE', render: (t) => countdown(t.Due1) }];
const expCols = [{ label: 'EXP', render: (e) => h('span', { class: 'mono' }, 'EXP-' + e.EXPid1) }, { key: 'Category1', label: 'CATEGORY' }, { key: 'Vendor1', label: 'VENDOR' },
  { label: 'DUE', render: (e) => fmt.date(e.Due1) }, { label: 'AMOUNT', num: true, render: (e) => money(e.Amount1) }, { label: 'STATUS', render: (e) => chip(e.Status1) }];
const openExp = (e) => { location.hash = '#/expenses/' + e.EXPid1; };

async function daily(el) {
  const d = await get('overview', 'daily');
  el.append(h('div', { class: 'mono small muted' }, `TODAY ${d.date} // ${CONFIDENTIAL}`));
  el.append(h('div', { class: 'grid g5' },
    d.payments ? stat(money(d.paymentsTotal), 'PAYMENTS RECEIVED TODAY', { sub: d.payments.length + ' PAYMENT(S)' }) : null,
    d.deposits ? stat(d.deposits.length, 'DEPOSITS AWAITING PAYMENT', { key: d.deposits.length > 0, sub: 'NO PROJECT STARTS BEFORE THE 50% DEPOSIT' }) : null,
    d.collectionsDue ? stat(d.collectionsDue.length, 'COLLECTIONS DUE ≤ 7 DAYS / OVERDUE', { key: d.collectionsDue.some((i) => Number(i.daysLate) > 0) }) : null,
    d.promises ? stat(d.promises.length, 'PROMISES TO PAY DUE TODAY') : null,
    d.approvals ? stat(d.approvals.length, 'OPEN APPROVALS', { key: d.approvals.some((t) => Number(t.overdue)), sub: d.approvals.filter((t) => Number(t.overdue)).length + ' OVERDUE' }) : null,
    d.cash !== undefined ? stat(money(d.cash), 'CASH ON HAND (LATEST BALANCES)') : null));
  el.append(h('div', { class: 'grid g2' },
    d.payments ? card('PAYMENTS RECEIVED TODAY', simpleTable([{ key: 'No1', label: 'INVOICE', mono: true }, { key: 'Company1', label: 'CLIENT' }, { key: 'Method1', label: 'METHOD' },
      { label: 'AMOUNT', num: true, render: (p) => money(p.Amount1) }, { key: 'RecordedBy', label: 'RECORDED BY' }], d.payments, { onRow: openInv, empty: 'NO PAYMENTS RECORDED TODAY' })) : null,
    d.deposits ? card('SETUP DEPOSITS AWAITING PAYMENT // VERIFY ON RECEIPT', simpleTable(invCols, d.deposits, { onRow: openInv, empty: 'NO DEPOSITS OUTSTANDING' })) : null,
    d.collectionsDue ? card('COLLECTIONS DUE (OVERDUE + NEXT 7 DAYS)', simpleTable(invCols, d.collectionsDue, { onRow: openInv, empty: 'NOTHING DUE' })) : null,
    d.promises ? card('PROMISES TO PAY DUE TODAY', simpleTable([{ key: 'No1', label: 'INVOICE', mono: true }, { key: 'Company1', label: 'CLIENT' }, { label: 'BALANCE', num: true, render: (n) => money(n.Balance1) },
      { label: 'NOTE', render: (n) => String(n.Body1).slice(0, 100) }], d.promises, { onRow: openInv, empty: 'NO PROMISES DUE TODAY' })) : null,
    d.approvals ? card('OPEN APPROVALS', simpleTable(taskCols, d.approvals, { onRow: goTask })) : null,
    d.expensesDue ? card('PAYABLES DUE ≤ 3 DAYS', simpleTable(expCols, d.expensesDue, { onRow: openExp, empty: 'NOTHING DUE' })) : null));
}

async function queue(el) {
  const w = await get('overview', 'worklist');
  const q = h('div'); await myQueue(q, QUEUE_HANDLERS);
  el.append(card('MY TASKS', q));
  const b = [];
  const invT = (title, rows) => card(title, simpleTable([{ key: 'No1', label: 'INVOICE', mono: true }, { key: 'Company1', label: 'CLIENT' }, { key: 'Type1', label: 'TYPE' },
    { label: 'ISSUE', render: (i) => fmt.date(i.Issue1) }, { label: 'TOTAL', num: true, render: (i) => money(i.Total1) }, i0(rows)], rows, { onRow: openInv }));
  const i0 = (rows) => (rows[0] && rows[0].CreatedBy !== undefined ? { key: 'CreatedBy', label: 'CREATED BY' } : { label: '', render: () => '' });
  if (w.toApprove) b.push(invT(app.can('cgo.oneperson') ? 'DRAFT INVOICES TO APPROVE' : 'DRAFT INVOICES TO APPROVE (CREATED BY SOMEONE ELSE)', w.toApprove));
  if (w.myDrafts && !(app.can('cgo.oneperson') && app.can('cfo.billing.approve'))) b.push(invT('MY DRAFT INVOICES // ANOTHER PERSON APPROVES', w.myDrafts));
  if (w.toSend) b.push(invT('APPROVED // MARK SENT →', w.toSend));
  if (w.deposits) b.push(card('DEPOSITS TO VERIFY ON RECEIPT', simpleTable(invCols, w.deposits, { onRow: openInv })));
  if (w.overdue) b.push(card('OVERDUE // REMIND, LOG A PROMISE OR ESCALATE', simpleTable([...invCols, { label: 'PROMISE', render: (i) => (i.promise ? flag(i.promise.broken ? 'R' : 'A', (i.promise.broken ? 'BROKEN ' : '') + fmt.date(i.promise.Due1)) : '—') },
    { label: 'ESCALATED', render: (i) => (i.escalated ? 'YES' : '—') }], w.overdue, { onRow: (i) => { location.hash = '#/payments/collections'; } })));
  if (w.commissionsToCheck) b.push(card('COMMISSIONS TO CHECK (PENDING)', simpleTable(comCols, w.commissionsToCheck, { onRow: openCom })));
  if (w.commissionsToApprove) b.push(card('COMMISSIONS TO APPROVE (ELIGIBLE)', simpleTable(comCols, w.commissionsToApprove, { onRow: openCom })));
  if (w.commissionsToPay) b.push(card('COMMISSIONS TO PAY / ISSUE AS SDT', simpleTable(comCols, w.commissionsToPay, { onRow: openCom })));
  if (w.payables) b.push(card('PAYABLES DUE ≤ 7 DAYS', simpleTable(expCols, w.payables, { onRow: openExp })));
  if (w.staleBank) b.push(card('BANK BALANCES NOT UPDATED FOR 7+ DAYS', simpleTable([{ key: 'Account1', label: 'ACCOUNT' }, { label: 'LAST', render: (x) => fmt.date(x.AsOf1) }, { label: 'AGE', render: (x) => flag('R', x.ageDays + ' D') }], w.staleBank,
    { onRow: () => { location.hash = '#/cash'; }, empty: 'ALL BALANCES CURRENT' })));
  if (w.lock) b.push(card('PERIOD LOCK', h('div', {}, h('div', { class: 'mono' }, 'LOCKED THROUGH ' + w.lock.lockedThrough),
    w.lock.suggest ? h('div', {}, flag('A', w.lock.suggest + ' IS NOT LOCKED'), h('a', { href: '#/cash/lock' }, 'REVIEW AND LOCK →')) : h('div', { class: 'small muted' }, 'LAST MONTH IS LOCKED'))));
  if (b.length) el.append(h('div', { class: 'grid g2' }, b));
}
const comCols = [{ label: 'COM', render: (c) => h('span', { class: 'mono' }, 'COM-' + c.COMid1) }, { key: 'Type1', label: 'TYPE' }, { key: 'No1', label: 'INVOICE', mono: true },
  { label: 'AMOUNT', num: true, render: (c) => money(c.Amount1) }, { label: 'PAY AS', render: (c) => c.PayAs1 || '—' }];
const openCom = (c) => { location.hash = '#/commissions/' + c.COMid1; };

async function weekly(el) {
  const dateIn = h('input', { type: 'date', 'aria-label': 'Week containing', value: new Date().toISOString().slice(0, 10) });
  const box = h('div', { class: 'stack' });
  const load = async () => {
    box.replaceChildren(h('div', { class: 'muted mono' }, 'LOADING…'));
    const w = await get('overview', 'weekly', { date: dateIn.value });
    const last = w.agingTrend ? w.agingTrend[w.agingTrend.length - 1] : null;
    const cv = h('canvas', { height: 120, 'aria-label': 'AR aging trend, 8 weeks' });
    const cv2 = h('canvas', { height: 120, 'aria-label': 'Cash position, 8 weeks' });
    box.replaceChildren(
      h('div', { class: 'print-only mono small' }, `KAM TEAM // WEEKLY FINANCE REVIEW // ${w.from} TO ${w.to} // CONFIDENTIAL`),
      h('h2', {}, `WEEK ${w.from} → ${w.to}`),
      h('div', { class: 'grid g5' },
        w.received !== undefined ? stat(money(w.received), 'COLLECTED THIS WEEK') : null,
        last ? stat(money(last.total), 'AR OUTSTANDING (WEEK END)') : null,
        w.overdue ? stat(w.overdue.length, 'OVERDUE INVOICES', { key: w.overdue.length > 0 }) : null,
        w.cashTrend ? stat(money(w.cashTrend[w.cashTrend.length - 1].cash), 'CASH POSITION (WEEK END)') : null,
        w.approvals ? stat(w.approvals.length, 'OPEN APPROVALS') : null,
        w.billed ? stat(money(w.billed.total), 'BILLED THIS WEEK', { sub: w.billed.n + ' INVOICE(S) · ' + w.drafts + ' DRAFT(S) OPEN' }) : null),
      h('div', { class: 'grid g2' },
        w.agingTrend ? card('AR AGING TREND // 8 WEEKS', cv, simpleTable([{ label: 'AS OF', render: (r) => fmt.date(r.asOf) }, ...AGING.map(([k, l]) => ({ label: l, num: true, render: (r) => money(r[k]) })), { label: 'TOTAL', num: true, render: (r) => money(r.total) }], w.agingTrend)) : null,
        w.cashTrend ? card('CASH POSITION // 8 WEEKS', cv2, simpleTable([{ key: 'Account1', label: 'ACCOUNT' }, { label: 'AS OF', render: (a) => fmt.date(a.AsOf1) }, { label: 'BALANCE', num: true, render: (a) => money(a.Balance1) },
          { label: 'AGE', render: (a) => flag(Number(a.ageDays) > 7 ? 'R' : 'G', a.ageDays + ' D') }], w.accounts), h('div', { class: 'small muted' }, `PAID OUT THIS WEEK ${money(w.paidOut)}`)) : null,
        w.approvals ? card('OPEN APPROVALS', simpleTable([...taskCols, { label: 'AGE', render: (t) => flag(Number(t.overdue) ? 'R' : 'G', t.ageDays + ' D') }], w.approvals, { onRow: goTask })) : null,
        w.overdue ? card('OVERDUE INVOICES', simpleTable(invCols, w.overdue, { onRow: openInv, empty: 'NOTHING OVERDUE' })) : null,
        w.payments ? card('PAYMENTS RECEIVED', simpleTable([{ label: 'DATE', render: (p) => fmt.date(p.Paid1) }, { key: 'No1', label: 'INVOICE', mono: true }, { key: 'Company1', label: 'CLIENT' }, { key: 'Method1', label: 'METHOD' },
          { label: 'AMOUNT', num: true, render: (p) => money(p.Amount1) }], w.payments, { empty: 'NO PAYMENTS THIS WEEK' })) : null,
        w.payablesNextWeek ? card('PAYABLES NEXT WEEK', simpleTable(expCols, w.payablesNextWeek, { onRow: openExp, empty: 'NOTHING DUE NEXT WEEK' })) : null),
      h('div', { class: 'small muted' }, NO_PROFIT));
    if (w.agingTrend) {
      chart(cv, { type: 'bar', data: { labels: w.agingTrend.map((r) => r.asOf.slice(5)), datasets: AGING.map(([k, l], i) => ({ label: l, data: w.agingTrend.map((r) => Number(r[k])), backgroundColor: [PALETTE.green, PALETTE.stone, PALETTE.orange, PALETTE.rust, PALETTE.ink][i] })) },
        options: { responsive: true, plugins: { legend: { position: 'bottom' } }, scales: { x: { stacked: true }, y: { stacked: true } } } });
    }
    if (w.cashTrend) chart(cv2, { type: 'line', data: { labels: w.cashTrend.map((r) => r.asOf.slice(5)), datasets: [{ label: 'CASH', data: w.cashTrend.map((r) => Number(r.cash)), borderColor: PALETTE.ink, backgroundColor: PALETTE.orange, tension: 0.2 }] }, options: { plugins: { legend: { display: false } } } });
  };
  dateIn.addEventListener('change', load);
  el.append(h('div', { class: 'row no-print' }, h('label', { class: 'mono small' }, 'WEEK CONTAINING ', dateIn), h('button', { class: 'sm primary', on: { click: () => window.print() } }, 'PRINT REVIEW →')), box);
  await load();
}

/** One report line: current value, previous, change. */
function line(label, cur, prev, kind = '$') {
  const show = (v) => (kind === '%' ? fmt.pct(v, 2) : kind === 'mo' ? fmt.num(v, 1) + ' MO' : kind === 'd' ? v + ' D' : money(v));
  return h('tr', {}, h('td', {}, label), h('td', { class: 'num' }, kind === '$' ? signed(cur) : show(cur)), h('td', { class: 'num muted' }, show(prev)));
}
function report(title, rows, ...extra) {
  return card(title, h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', { class: 'num' }, 'THIS PERIOD'), h('th', { class: 'num' }, 'PREVIOUS'))), h('tbody', {}, rows))), ...extra);
}

async function monthly(el) {
  const m = await get('overview', 'monthly', { period: app.period });
  const x = m.exceptions || {};
  el.append(h('div', { class: 'print-only mono small' }, `KAM TEAM // CFO MONTHLY REPORTS // ${m.period} // CONFIDENTIAL`));
  el.append(h('div', { class: 'row' }, h('h2', {}, 'PERIOD ' + m.period), m.locked ? h('span', { class: 'chip ink' }, 'LOCKED') : flag('A', 'OPEN PERIOD // FIGURES CAN STILL CHANGE')));
  if (m.kpis) {
    const c = m.kpis.current; const p = m.kpis.previous; const det = m.kpis.details;
    if (m.saved && m.saved.GrossMarginPct1 !== undefined && String(m.saved.CashOnHand1) !== String(c.CashOnHand1)) el.append(banner('THE PUBLISHED KPI ROW FOR THIS PERIOD DIFFERS FROM TODAY’S CALCULATION // RE-RUN 07 KPI CLOSE IF THE PERIOD IS NOT LOCKED', 'warn'));
    const fc = m.forecast;
    const fcv = h('canvas', { height: 110, 'aria-label': '12-month revenue forecast by scenario' });
    el.append(h('div', { class: 'grid g2' },
      report('CASH & RUNWAY', [line('Cash on hand', c.CashOnHand1, p.CashOnHand1), line('Monthly net burn (paid expenses − payments received)', c.MonthlyNetBurn1, p.MonthlyNetBurn1),
        line('Runway', c.RunwayMonths1, p.RunwayMonths1, 'mo'), line('Free cash flow (cash received excl. SDT − paid expenses)', c.FreeCashFlow1, p.FreeCashFlow1)], h('div', { class: 'small muted' }, det.RunwayMonths1)),
      report('P&L VARIANCE', [line('Revenue (non-void invoices in the period)', det.revenue, null), line('Gross margin', c.GrossMarginPct1, p.GrossMarginPct1, '%'), line('Operating margin', c.OpMarginPct1, p.OpMarginPct1, '%'),
        line('EBITDA (revenue − expenses except Taxes & Fees)', c.EBITDA1, p.EBITDA1), line('Spend vs budget', c.BudgetVarPct1, p.BudgetVarPct1, '%')],
      simpleTable([{ key: 'Category1', label: 'CATEGORY' }, { label: 'BUDGET', num: true, render: (r) => money(r.budget) }, { label: 'ACTUAL', num: true, render: (r) => money(r.actual) },
        { label: 'VARIANCE', num: true, render: (r) => signed(r.variance) }, { label: '', render: (r) => ragFlag(r.rag, r.variancePct === null ? 'NO BUDGET' : fmt.pct(r.variancePct, 1)) }], m.variance, { empty: 'NO BUDGET OR SPEND' })),
      report('WORKING CAPITAL & COLLECTIONS', [line('AR outstanding', c.ARAgingTotal1, p.ARAgingTotal1), line('Days sales outstanding', c.DSODays1, p.DSODays1, 'd'), line('Payables due in 30 days', c.APScheduleTotal1, p.APScheduleTotal1),
        line('Collected in the period', m.collected, null)],
      h('div', { class: 'grid g5' }, AGING.map(([k, l]) => stat(money(m.aging[k]), l, { key: k === 'd90' && Number(m.aging[k]) > 0 })))),
      report('ROLLING 12-MONTH FORECAST', [line('Best', c.ForecastBest1, p.ForecastBest1), line('Base', c.ForecastBase1, p.ForecastBase1), line('Worst', c.ForecastWorst1, p.ForecastWorst1)], fcv,
        h('div', { class: 'small muted' }, `FROM MRR ${money(fc.mrr)} AT ${fc.asOf} + SETUP BALANCES NOT YET INVOICED ${money(fc.setupBalances)} // REVENUE, NOT CASH; NOT PROFIT`))));
    chart(fcv, { type: 'line', data: { labels: fc.months, datasets: [['Best', PALETTE.green], ['Base', PALETTE.ink], ['Worst', PALETTE.rust]].map(([k, col]) => ({ label: k.toUpperCase(), data: fc.scenarios[k].rows.map((r) => Number(r.revenue)), borderColor: col, backgroundColor: col, tension: 0.2 })) },
      options: { plugins: { legend: { position: 'bottom' } } } });
  }
  const ex = [];
  if (x.over60) ex.push(card('EXCEPTION // INVOICES MORE THAN 60 DAYS LATE', simpleTable(invCols, x.over60, { onRow: openInv, empty: 'NONE' })));
  if (x.brokenPromises) ex.push(card('EXCEPTION // BROKEN PROMISES TO PAY', simpleTable([...invCols.slice(0, 2), { label: 'PROMISED', render: (i) => fmt.date(i.promised) }, { label: 'BALANCE', num: true, render: (i) => money(i.Balance1) }], x.brokenPromises, { onRow: openInv, empty: 'NONE' })));
  if (x.billLater?.length) ex.push(card('EXCEPTION // STARTED BEFORE THE DEPOSIT WAS PAID', simpleTable([{ key: 'No1', label: 'CONTRACT', mono: true }, { key: 'Company1', label: 'CLIENT' },
    { label: 'DEPOSIT DUE BY', render: (b) => fmt.date(b.PayBy1) }, { label: 'INVOICE', render: (b) => (b.InvoiceNo ? `${b.InvoiceNo} (${b.InvoiceStatus})` : 'NOT DRAFTED YET') }, { label: '', render: (b) => (Number(b.late) ? h('span', { class: 'chip r' }, '■ OVERDUE') : h('span', { class: 'chip a' }, '▲ WAITING')) }], x.billLater)));
  if (x.slowActivation) ex.push(card('EXCEPTION // SIGNED > 5 DAYS, NOT ACTIVATED', simpleTable([{ key: 'No1', label: 'CONTRACT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { label: 'SIGNED', render: (c) => fmt.date(c.Signed1) }, { label: 'DAYS', render: (c) => flag('R', c.days + ' D') }], x.slowActivation, { empty: 'NONE' })));
  if (x.budgetOff) ex.push(card('EXCEPTION // BUDGET OFF TRACK (> 10%)', simpleTable([{ key: 'Category1', label: 'CATEGORY' }, { label: 'BUDGET', num: true, render: (r) => money(r.budget) }, { label: 'ACTUAL', num: true, render: (r) => money(r.actual) }, { label: '', render: (r) => ragFlag('R', r.variancePct === null ? 'NO BUDGET' : fmt.pct(r.variancePct, 1)) }], x.budgetOff, { empty: 'NONE' })));
  if (x.staleBank) ex.push(card('EXCEPTION // BANK BALANCE OLDER THAN 7 DAYS', simpleTable([{ key: 'Account1', label: 'ACCOUNT' }, { label: 'LAST', render: (b) => fmt.date(b.AsOf1) }, { label: 'AGE', render: (b) => flag('R', b.ageDays + ' D') }], x.staleBank, { empty: 'NONE' })));
  if (x.pastDuePayables) ex.push(card('EXCEPTION // PAYABLES PAST DUE', simpleTable(expCols, x.pastDuePayables, { onRow: openExp, empty: 'NONE' })));
  if (x.agedCommissions) ex.push(card('EXCEPTION // COMMISSIONS WAITING 30+ DAYS', simpleTable([...comCols.slice(0, 4), { key: 'Status1', label: 'STATUS' }, { label: 'AGE', render: (c) => flag('A', c.ageDays + ' D') }], x.agedCommissions, { onRow: openCom, empty: 'NONE' })));
  if (x.overdueApprovals) ex.push(card('EXCEPTION // OVERDUE APPROVALS', simpleTable(taskCols, x.overdueApprovals, { onRow: goTask, empty: 'NONE' })));
  if (ex.length) el.append(h('div', { class: 'grid g2' }, ex));
  if (app.can('cfo.kpi.view')) { const k = h('div'); el.append(h('h2', {}, 'KPI VS TARGET')); await monthlyReports(k, { cols: KPI_COLS, groups: GROUPS }); el.append(k); }
  el.append(h('div', { class: 'small muted' }, NO_PROFIT));
}
