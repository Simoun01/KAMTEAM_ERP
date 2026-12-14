// CFO 06 // CASH, BUDGET & MARGIN: bank balances (account name + last 4 digits at most), the 13-week cash view, the
// rolling 12-month forecast (Best / Base / Worst assumptions), budget vs actual by category, client / package margin
// (revenue - approved hours x division hourly cost; salaries are never shown) and the period lock (never unlocked).
// All figures are computed in SQL / PHP DECIMAL; the charts only draw them.
import { h, fmt, card, pageHead, tabset, formModal, toast, simpleTable, stat, chart, PALETTE, put, clear } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { confirmAct, money, flag, ragFlag, signed, banner, EXP_CATEGORIES, DIVISIONS, NO_PROFIT, thisMonth, lastMonth, todayIso } from './lib.js';

export async function cash(el, params) {
  el.append(pageHead('CFO // 06 // CASH, BUDGET & MARGIN', 'Cash', 'budget and margin', []));
  const tabs = [
    app.canAny(['cfo.forecast.view', 'cfo.bank.manage']) ? { id: 'bank', label: 'BANK BALANCES', render: bank } : null,
    app.canAny(['cfo.forecast.view', 'cfo.bank.manage']) ? { id: 'cash13', label: '13-WEEK CASH', render: cash13 } : null,
    app.can('cfo.forecast.view') ? { id: 'forecast', label: '12-MONTH FORECAST', render: forecast } : null,
    app.canAny(['cfo.expenses.view', 'cfo.budget.manage']) ? { id: 'budget', label: 'BUDGET VS ACTUAL', render: budget } : null,
    app.can('cfo.margin.view') ? { id: 'margin', label: 'MARGIN', render: margin } : null,
    app.canAny(['cfo.margin.view', 'cfo.budget.manage']) ? { id: 'rates', label: 'HOURLY COST RATES', render: rates } : null,
    app.can('cfo.approvals.view') ? { id: 'lock', label: 'PERIOD LOCK', render: lock } : null,
  ].filter(Boolean);
  el.append(tabset(tabs, tabs.find((t) => t.id === params[0]) ? params[0] : undefined));
}

async function bank(x) {
  const b = await get('cash', 'bank');
  const cv = h('canvas', { height: 100, 'aria-label': 'Cash on hand history' });
  put(x, b.stale ? banner('▲ A BANK BALANCE IS OLDER THAN 7 DAYS // UPDATE IT SO PAYMENTS CAN BE MATCHED TO THE LEDGER', 'warn') : null,
    h('div', { class: 'grid g4' }, stat(money(b.cash), 'CASH ON HAND', { key: true }), ...b.accounts.map((a) => stat(money(a.Balance1), a.Account1, { sub: 'AS OF ' + fmt.date(a.AsOf1) }))),
    h('div', { class: 'row' }, app.can('cfo.bank.manage') ? h('button', { class: 'sm primary', on: { click: () => addBalance(b.accounts) } }, 'RECORD BALANCE →') : null,
      h('span', { class: 'small muted' }, 'ACCOUNT NAME + LAST 4 DIGITS AT MOST // NEVER A FULL ACCOUNT NUMBER')),
    card('CASH ON HAND // HISTORY', cv),
    card('BALANCE ENTRIES', simpleTable([{ label: 'AS OF', render: (r) => fmt.date(r.AsOf1) }, { key: 'Account1', label: 'ACCOUNT' }, { label: 'BALANCE', num: true, render: (r) => money(r.Balance1) }, { key: 'RecordedBy', label: 'RECORDED BY' }, { label: 'ENTERED', render: (r) => fmt.dt(r.BNKdate1) }], b.rows)));
  chart(cv, { type: 'line', data: { labels: b.history.map((r) => r.AsOf1), datasets: [{ label: 'CASH', data: b.history.map((r) => Number(r.Balance1)), borderColor: PALETTE.ink, backgroundColor: PALETTE.orange, tension: 0.2 }] }, options: { plugins: { legend: { display: false } } } });
}

async function addBalance(accounts) {
  const v = await formModal({ title: 'RECORD BANK BALANCE', intro: 'One balance per account per date, from the bank portal (never a password here).',
    fields: [{ name: 'Account1', label: 'Account (name + last 4 digits)', required: true, value: accounts[0]?.Account1, hint: 'e.g. BPI Operating ••1234' }, { name: 'AsOf1', label: 'As of', type: 'date', required: true, value: todayIso() },
      { name: 'Balance1', label: 'Balance', type: 'money', required: true }], submitLabel: 'RECORD →', onSubmit: (x) => post('cash', 'bank_add', x) });
  if (v) { toast(v.message || 'RECORDED'); rerender(); }
}

async function cash13(x) {
  const c = await get('cash', 'cash13');
  const cv = h('canvas', { height: 110, 'aria-label': '13-week closing cash' });
  x.append(h('p', { class: 'small muted' }, `Opening cash ${money(c.opening)} on ${c.today}. Inflows: open invoices by due date + setup balances + monthly fees at the ${c.collectionPct}% collection rate. Outflows: scheduled payables + payroll (3-month average ${money(c.avgPayroll)} where not prepared yet).`),
    card('CLOSING CASH BY WEEK', cv),
    simpleTable([{ label: 'WEEK', render: (w) => `${w.from.slice(5)} → ${w.to.slice(5)}` }, { label: 'OPENING', num: true, render: (w) => money(w.opening) }, { label: 'INVOICES', num: true, render: (w) => money(w.invoices) },
      { label: 'SETUP', num: true, render: (w) => money(w.setup) }, { label: 'MONTHLY', num: true, render: (w) => money(w.monthly) }, { label: 'PAYABLES', num: true, render: (w) => money(w.expenses) }, { label: 'PAYROLL', num: true, render: (w) => money(w.payroll) },
      { label: 'IN', num: true, render: (w) => money(w.inflow) }, { label: 'OUT', num: true, render: (w) => money(w.outflow) }, { label: 'CLOSING', num: true, render: (w) => (w.low ? flag('R', money(w.closing)) : money(w.closing)) }], c.weeks));
  chart(cv, { type: 'bar', data: { labels: c.weeks.map((w) => w.from.slice(5)), datasets: [{ label: 'CLOSING', data: c.weeks.map((w) => Number(w.closing)), backgroundColor: c.weeks.map((w) => (w.low ? PALETTE.rust : PALETTE.ink)) }] }, options: { plugins: { legend: { display: false } } } });
}

async function forecast(x) {
  const f = await get('cash', 'forecast');
  const cv = h('canvas', { height: 110, 'aria-label': '12-month revenue forecast' });
  const sc = ['Best', 'Base', 'Worst'];
  x.append(h('div', { class: 'grid g3' }, sc.map((k) => stat(money(f.scenarios[k].total), `${k.toUpperCase()} // 12-MONTH REVENUE`, { key: k === 'Base', sub: `GROWTH ${f.scenarios[k].growthPct}%/MO · COLLECTED ${f.scenarios[k].collectionPct}% = ${money(f.scenarios[k].collected)}` }))),
    h('div', { class: 'row' }, h('span', { class: 'small muted' }, `FROM MRR ${money(f.mrr)} AT ${f.asOf} + SETUP BALANCES ${money(f.setupBalances)} IN MONTH 1 · EXPENSE RUN RATE ${money(f.expenseRunRate)}/MO (3-MONTH AVERAGE)`),
      f.canEdit ? h('button', { class: 'sm', on: { click: () => editAssumptions(f) } }, 'EDIT ASSUMPTIONS →') : null),
    card('REVENUE BY MONTH', cv),
    simpleTable([{ key: 'month', label: 'MONTH' }, ...sc.map((k) => ({ label: k.toUpperCase(), num: true, render: (r) => money(f.scenarios[k].rows.find((x2) => x2.month === r.month).revenue) }))], f.months.map((m) => ({ month: m }))),
    h('div', { class: 'small muted' }, 'REVENUE, NOT CASH AND NOT PROFIT // ' + NO_PROFIT));
  chart(cv, { type: 'line', data: { labels: f.months, datasets: [['Best', PALETTE.green], ['Base', PALETTE.ink], ['Worst', PALETTE.rust]].map(([k, col]) => ({ label: k.toUpperCase(), data: f.scenarios[k].rows.map((r) => Number(r.revenue)), borderColor: col, backgroundColor: col, tension: 0.2 })) }, options: { plugins: { legend: { position: 'bottom' } } } });
}

async function editAssumptions(f) {
  const v = await formModal({ title: 'FORECAST ASSUMPTIONS', intro: 'Monthly growth % (−99 to 99) and the share collected (0 to 100) for each scenario. Saved as a setting and audited.',
    fields: ['Best', 'Base', 'Worst'].flatMap((k) => [{ name: k + '_g', label: `${k}: monthly growth %`, type: 'money', required: true, value: f.scenarios[k].growthPct }, { name: k + '_c', label: `${k}: collected %`, type: 'money', required: true, value: f.scenarios[k].collectionPct }]),
    onSubmit: (x) => post('cash', 'forecast_set', Object.fromEntries(['Best', 'Base', 'Worst'].map((k) => [k, { growthPct: x[k + '_g'], collectionPct: x[k + '_c'] }]))) });
  if (v) { toast('SAVED'); rerender(); }
}

async function budget(x) {
  const perIn = h('input', { type: 'month', value: thisMonth(), 'aria-label': 'Budget period' });
  const box = h('div', { class: 'stack' });
  const load = async () => {
    const b = await get('cash', 'budget', { period: perIn.value });
    clear(box, b.locked ? banner('PERIOD LOCKED // THE BUDGET CAN NO LONGER CHANGE', 'warn') : null,
      h('div', { class: 'grid g3' }, stat(money(b.total.budget), 'BUDGET'), stat(money(b.total.actual), 'ACTUAL (ALL STATUSES)'), h('div', { class: 'card stat' }, h('div', { class: 'big' }, ragFlag(b.total.rag, b.total.variancePct === null ? 'NO BUDGET' : fmt.pct(b.total.variancePct, 2))), h('div', { class: 'caption mono' }, 'VARIANCE // ±5% ON TRACK · ±10% WATCH'))),
      simpleTable([{ key: 'Category1', label: 'CATEGORY' }, { label: 'BUDGET', num: true, render: (r) => money(r.budget) }, { label: 'ACTUAL', num: true, render: (r) => money(r.actual) }, { label: 'VARIANCE', num: true, render: (r) => signed(r.variance) },
        { label: '', render: (r) => ragFlag(r.rag, r.variancePct === null ? 'NO BUDGET' : fmt.pct(r.variancePct, 1)) },
        { label: '', render: (r) => (b.canEdit && !b.locked ? h('button', { class: 'sm', on: { click: (e) => { e.stopPropagation(); setBudget(b.period, r.Category1, r.budget, load); } } }, 'SET →') : '') }], b.rows, { empty: 'NO BUDGET OR SPEND FOR THIS PERIOD' }),
      b.canEdit && !b.locked ? h('button', { class: 'sm primary', on: { click: () => setBudget(b.period, null, '', load) } }, 'SET A CATEGORY BUDGET →') : null);
  };
  perIn.addEventListener('change', load);
  x.append(h('div', { class: 'row' }, h('label', { class: 'mono small' }, 'PERIOD ', perIn)), box);
  await load();
}

async function setBudget(period, cat, amount, after) {
  const v = await formModal({ title: `BUDGET // ${period}`, fields: [{ name: 'Category1', label: 'Category', type: 'select', required: true, options: EXP_CATEGORIES, value: cat }, { name: 'Amount1', label: 'Budget', type: 'money', required: true, value: amount }],
    onSubmit: (x) => post('cash', 'budget_set', { Period1: period, ...x }) });
  if (v) { toast('BUDGET SAVED'); after(); }
}

async function margin(x) {
  const from = h('input', { type: 'date', 'aria-label': 'From', value: lastMonth() + '-01' });
  const to = h('input', { type: 'date', 'aria-label': 'To', value: todayIso() });
  const box = h('div', { class: 'stack' });
  const cols = (k, l) => [k, { label: 'REVENUE', num: true, render: (r) => money(r.revenue) }, { label: 'HOURS', num: true, render: (r) => fmt.num(r.hours, 2) }, { label: 'COST', num: true, render: (r) => money(r.cost) },
    { label: 'MARGIN', num: true, render: (r) => signed(r.margin) }, { label: l, render: (r) => ragFlag(r.rag, r.marginPct === null ? 'NO REVENUE' : fmt.pct(r.marginPct, 1)) }, { label: '', render: (r) => (Number(r.unrated) ? flag('A', 'NO RATE FOR SOME HOURS') : '') }];
  const load = async () => {
    const m = await get('cash', 'margin', { from: from.value, to: to.value });
    box.replaceChildren(h('div', { class: 'small muted' }, m.note),
      card('BY PACKAGE', simpleTable(cols({ label: 'PACKAGE', render: (r) => (r.Package ? `${r.Package} ${r.PackageName || ''}` : 'OTHER') }, 'MARGIN %'), m.packages, { empty: 'NO REVENUE OR HOURS' })),
      card('BY CLIENT', simpleTable(cols({ key: 'Company1', label: 'CLIENT' }, 'MARGIN %'), m.clients, { empty: 'NO REVENUE OR HOURS' })));
  };
  from.addEventListener('change', load); to.addEventListener('change', load);
  x.append(h('div', { class: 'row' }, h('label', { class: 'mono small' }, 'FROM ', from), h('label', { class: 'mono small' }, 'TO ', to)), box);
  await load();
}

async function rates(x) {
  const rows = await get('cash', 'rates');
  put(x, h('p', { class: 'small muted' }, 'Average fully loaded hourly cost per division, effective from a date. Used for margin only. Individual salaries are never entered or shown here.'),
    app.can('cfo.budget.manage') ? h('button', { class: 'sm primary', on: { click: async () => {
      const v = await formModal({ title: 'NEW HOURLY COST RATE', fields: [{ name: 'Division1', label: 'Division', type: 'select', required: true, options: DIVISIONS }, { name: 'HourlyCost1', label: 'Hourly cost', type: 'money', required: true },
        { name: 'Effective1', label: 'Effective from', type: 'date', required: true, value: todayIso() }], onSubmit: (v2) => post('cash', 'rate_add', v2) });
      if (v) { toast('RATE ADDED'); rerender(); }
    } } }, 'ADD RATE →') : null,
    simpleTable([{ key: 'Division1', label: 'DIVISION' }, { label: 'HOURLY COST', num: true, render: (r) => money(r.HourlyCost1) }, { label: 'EFFECTIVE', render: (r) => fmt.date(r.Effective1) }, { key: 'SetBy', label: 'SET BY' }], rows, { empty: 'NO RATES' }));
}

async function lock(x) {
  const s = await get('cash', 'lock_status');
  const next = (() => { const [y, m] = s.lockedThrough.split('-').map(Number); const d = new Date(Date.UTC(y, m, 1)); return d.toISOString().slice(0, 7); })();
  const finished = next < thisMonth();
  const blocking = s.drafts.filter((d) => d.Period1 <= next);
  const nDrafts = blocking.reduce((a, d) => a + Number(d.n), 0);
  put(x, h('div', { class: 'grid g3' }, stat(s.lockedThrough, 'LOCKED THROUGH', { key: true }), stat(next, 'NEXT TO LOCK'), stat(nDrafts, 'DRAFT INVOICES ON OR BEFORE IT', { key: nDrafts > 0 })),
    h('p', { class: 'small' }, 'Locking a month freezes its invoices, payments, expenses and budget. A lock is never undone; a later correction is dated in an open period. Only finished months with no draft invoices can be locked.'),
    blocking.length ? simpleTable([{ key: 'Period1', label: 'PERIOD' }, { key: 'n', label: 'DRAFTS', num: true }], blocking, { onRow: () => { location.hash = '#/billing'; } }) : null,
    s.canLock ? h('button', { class: 'primary', disabled: !finished || nDrafts > 0, title: !finished ? 'Only finished months' : nDrafts ? 'Approve or void the drafts first' : '',
      on: { click: () => confirmAct(`LOCK ${next}`, `Locks every record dated in ${next} and before. This cannot be undone.`, 'cash', 'lock', { Period1: next }, { confirmLabel: `LOCK ${next} →`, danger: true }) } }, `LOCK ${next} →`) : null);
}
