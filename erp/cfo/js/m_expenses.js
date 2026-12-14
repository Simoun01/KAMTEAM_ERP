// CFO 05 // EXPENSES, PAYROLL & PAYABLES: the expense register (every expense needs a supporting file before it is paid;
// Corporate Giving needs CFO approval), the payables calendar, CSV import (preview first, at most 500 rows), PAYROLL
// (HR inputs -> the Payroll Officer attaches the register and prepares the totals -> the CFO authorizes -> rows marked paid)
// and FINAL PAY within the policy days of the exit date. Individual pay is never shown here: only the totals; the
// itemized register stays in its restricted task file.
import { h, fmt, chip, card, kv, pageHead, tabset, dataTable, drawer, formModal, toast, simpleTable, modal, stat, countdown, put, clear } from '../../shared/ui/ui.js';
import { app, get, post } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { act, withReason, confirmAct, money, flag, banner, parseCsv, EXP_CATEGORIES, EXP_INPUT_CATEGORIES, todayIso } from './lib.js';

export async function expenses(el, params) {
  el.append(pageHead('CFO // 05 // EXPENSES, PAYROLL & PAYABLES', 'Expenses', 'payroll and payables', []));
  const tabs = [
    app.can('cfo.expenses.view') ? { id: 'list', label: 'EXPENSES', render: register } : null,
    app.can('cfo.expenses.view') ? { id: 'calendar', label: 'PAYABLES CALENDAR', render: calendar } : null,
    app.canAny(['cfo.payroll.prepare', 'cfo.payroll.approve']) ? { id: 'payroll', label: 'PAYROLL', render: payroll } : null,
    app.canAny(['cfo.payroll.prepare', 'cfo.payroll.approve']) ? { id: 'finalpay', label: 'FINAL PAY', render: finalPay } : null,
  ].filter(Boolean);
  const first = tabs.find((t) => t.id === params[0]) ? params[0] : undefined;
  el.append(tabset(tabs, first));
  if (/^\d+$/.test(params[0] || '')) openExpense(Number(params[0]));
  if ((params[0] === 'payroll' || params[0] === 'finalpay') && /^\d+$/.test(params[1] || '')) openPayrollTask(Number(params[1]));
}

async function register(x) {
  const sum = h('div', { class: 'mono small muted' });
  const mg = app.can('cfo.expenses.manage');
  x.append(sum, dataTable({
    columns: [{ label: 'EXP', render: (e) => h('span', { class: 'mono' }, 'EXP-' + e.EXPid1) }, { label: 'DATE', sort: 'date', render: (e) => fmt.date(e.Date1) }, { key: 'Period1', label: 'PERIOD', sort: 'period' },
      { key: 'Category1', label: 'CATEGORY', sort: 'category' }, { key: 'Vendor1', label: 'VENDOR' }, { label: 'AMOUNT', num: true, sort: 'amount', render: (e) => money(e.Amount1) },
      { label: 'DUE', sort: 'due', render: (e) => (e.Due1 ? (Number(e.overdue) ? flag('R', fmt.date(e.Due1)) : fmt.date(e.Due1)) : '—') }, { label: 'STATUS', sort: 'status', render: (e) => chip(e.Status1) },
      { label: 'FILE', render: (e) => (Number(e.payroll) ? h('span', { class: 'chip ink' }, 'PAYROLL TASK') : Number(e.files) ? '●' : flag('A', 'MISSING')) }],
    filters: [{ name: 'Status1', label: 'STATUS', options: [{ value: 'payable', label: 'PAYABLE (UNPAID + SCHEDULED)' }, 'Unpaid', 'Scheduled', 'Paid'] }, { name: 'Category1', label: 'CATEGORY', options: EXP_CATEGORIES },
      { name: 'Delivery1', label: 'COST TYPE', options: [{ value: '1', label: 'DELIVERY (COST OF SERVICE)' }, { value: '0', label: 'OPERATING' }] }],
    toolbar: [mg ? h('button', { class: 'sm primary', on: { click: () => newExpense() } }, 'RECORD EXPENSE →') : null, mg ? h('button', { class: 'sm', on: { click: () => importCsv() } }, 'IMPORT CSV →') : null],
    sort: '-date', load: async (p) => { const r = await get('expenses', 'list', p); sum.textContent = `FILTERED TOTAL ${money(r.sum)} · PERIODS LOCKED THROUGH ${r.locked}`; return r; },
    onRow: (e) => openExpense(e.EXPid1),
  }));
}

const expFields = (e = {}) => [
  { name: 'Date1', label: 'Date (sets the period)', type: 'date', required: true, value: e.Date1 || todayIso() },
  { name: 'Category1', label: 'Category', type: 'select', required: true, options: EXP_INPUT_CATEGORIES, value: e.Category1 },
  { name: 'Vendor1', label: 'Vendor', value: e.Vendor1 }, { name: 'Amount1', label: 'Amount', type: 'money', required: true, value: e.Amount1 },
  { name: 'Due1', label: 'Due date', type: 'date', value: e.Due1 }, { name: 'Delivery1', label: 'Delivery cost (counts in gross margin)', type: 'checkbox', value: e.Delivery1 },
  { name: 'Notes1', label: 'Business purpose', type: 'textarea', required: true, value: e.Notes1, hint: 'Never a card number, full account number, password or key' },
];

async function newExpense() {
  const v = await formModal({ title: 'RECORD EXPENSE', intro: 'Recorded Unpaid or Scheduled. Attach the receipt or bill, then MARK PAID →. Payroll comes from the PAYROLL tab, never here.',
    fields: [...expFields(), { name: 'Status1', label: 'Status', type: 'select', required: true, options: ['Unpaid', 'Scheduled'], value: 'Unpaid' }],
    submitLabel: 'RECORD →', onSubmit: (x) => post('expenses', 'create', x) });
  if (v) { toast(v.message || 'RECORDED'); openExpense(v.EXPid1); }
}

export async function openExpense(id) {
  let e;
  try { e = await get('expenses', 'get', { id }); } catch (ex) { toast(ex.message, 'err'); return; }
  const reopen = () => { d.close(); openExpense(id); };
  const open = e.Status1 !== 'Paid';
  const actions = [
    e.canEdit ? h('button', { class: 'sm', on: { click: () => editExpense(e, reopen) } }, 'EDIT →') : null,
    open && !e.task && app.can('cfo.expenses.manage') && !e.locked ? h('button', { class: 'sm', on: { click: () => schedule(e, reopen) } }, 'SCHEDULE →') : null,
    open && e.canPay ? h('button', { class: 'sm primary', disabled: !!e.blocker, title: e.blocker || '', on: { click: () => confirmAct(`MARK PAID // EXP-${e.EXPid1}`, `${e.Category1} ${money(e.Amount1)} to ${e.Vendor1 || '—'}.`, 'expenses', 'mark_paid', { id: e.EXPid1 }, { confirmLabel: 'MARK PAID →', after: reopen }) } }, 'MARK PAID →') : null,
    e.canApproveGiving ? h('button', { class: 'sm primary', on: { click: () => confirmAct(`APPROVE CORPORATE GIVING // EXP-${e.EXPid1}`, `${money(e.Amount1)} to ${e.Vendor1 || '—'}: ${e.Notes1}`, 'expenses', 'approve_giving', { id: e.EXPid1 }, { confirmLabel: 'APPROVE →', after: reopen }) } }, 'APPROVE GIVING →') : null,
    e.task ? h('a', { class: 'btn sm', href: '#/expenses/payroll/' + e.task, on: { click: () => d.close() } }, 'OPEN PAYROLL TASK →') : null,
  ];
  const d = drawer({
    title: `EXP-${e.EXPid1} // ${e.Category1}`, subtitle: `${e.Status1} · ${money(e.Amount1)} · period ${e.Period1}`, actions,
    tabs: [
      { id: 'ov', label: 'EXPENSE', render: (x) => put(x, e.locked ? banner('PERIOD LOCKED // A CORRECTION IS A NEW ENTRY IN AN OPEN PERIOD', 'warn') : null,
        open && e.blocker ? banner('■ ' + e.blocker, 'red') : null,
        e.Category1 === 'Corporate Giving' ? banner(e.givingApproved ? '● CORPORATE GIVING APPROVED BY THE CFO' : '▲ CORPORATE GIVING // CFO APPROVAL REQUIRED BEFORE PAYMENT', e.givingApproved ? '' : 'warn') : null,
        kv([['DATE', fmt.date(e.Date1)], ['PERIOD', e.Period1], ['CATEGORY', e.Category1], ['COST TYPE', Number(e.Delivery1) ? 'DELIVERY (COST OF SERVICE)' : 'OPERATING'], ['VENDOR', e.Vendor1], ['AMOUNT', money(e.Amount1)],
          ['DUE', e.Due1 ? (open ? countdown(e.Due1) : fmt.date(e.Due1)) : '—'], ['STATUS', chip(e.Status1)], ['SUPPORTING FILES', e.files], ['NOTES', h('div', { style: { whiteSpace: 'pre-wrap' } }, e.Notes1)], ['RECORDED BY', e.CreatedBy]])) },
      { id: 'rec', label: 'FILES · NOTES · HISTORY', render: (x) => x.append(recordPanels('cfo_expenses_tb1:' + e.EXPid1, { canEdit: app.can('cfo.expenses.manage') && !e.task, kinds: ['Evidence', 'Other'], defaultKind: 'Evidence', hint: 'Attach the receipt or bill (Evidence) before payment' })) },
    ],
  });
}

async function editExpense(e, reopen) {
  const v = await formModal({ title: `EDIT EXP-${e.EXPid1}`, fields: expFields(e), onSubmit: (x) => post('expenses', 'update', { id: e.EXPid1, ...x }) });
  if (v) { toast('SAVED'); reopen(); }
}
async function schedule(e, reopen) {
  const v = await formModal({ title: `SCHEDULE EXP-${e.EXPid1}`, fields: [{ name: 'Due1', label: 'Pay on', type: 'date', required: true, value: e.Due1 || todayIso() }], submitLabel: 'SCHEDULE →', onSubmit: (x) => post('expenses', 'schedule', { id: e.EXPid1, ...x }) });
  if (v) { toast(v.message || 'SCHEDULED'); reopen(); }
}

async function calendar(x) {
  const c = await get('expenses', 'calendar');
  x.append(h('div', { class: 'grid g3' }, stat(money(c.next30), 'DUE IN THE NEXT 30 DAYS'), stat(money(c.overdue), 'PAST DUE', { key: Number(c.overdue) > 0 }), stat(c.rows.length, 'OPEN PAYABLES')),
    simpleTable([{ label: 'DUE', render: (e) => (Number(e.overdue) ? flag('R', fmt.date(e.Due1)) : fmt.date(e.Due1)) }, { label: 'EXP', render: (e) => 'EXP-' + e.EXPid1 }, { key: 'Category1', label: 'CATEGORY' }, { key: 'Vendor1', label: 'VENDOR' },
      { label: 'AMOUNT', num: true, render: (e) => money(e.Amount1) }, { label: 'STATUS', render: (e) => chip(e.Status1) }, { label: 'READY TO PAY', render: (e) => (e.blocker ? flag('A', e.blocker) : flag('G', 'READY')) }],
    c.rows, { onRow: (e) => openExpense(e.EXPid1), empty: 'NO OPEN PAYABLES' }));
}

async function importCsv() {
  const file = h('input', { type: 'file', accept: '.csv', 'aria-label': 'CSV file' });
  const out = h('div', { class: 'stack' });
  let rows = null;
  const commit = h('button', { class: 'primary', disabled: true, on: { click: async () => {
    try { const r = await post('expenses', 'import_commit', { rows }); toast(r.message); m.close(); location.hash = '#/expenses'; } catch (e) { toast(e.message, 'err'); }
  } } }, 'IMPORT →');
  file.addEventListener('change', async () => {
    const text = await file.files[0].text();
    const grid = parseCsv(text);
    if (grid.length < 2) { out.replaceChildren(banner('THE FILE HAS NO DATA ROWS', 'red')); return; }
    const head = grid[0].map((x) => x.trim());
    rows = grid.slice(1).map((r) => Object.fromEntries(head.map((k, i) => [k, (r[i] ?? '').trim()])));
    try {
      const p = await post('expenses', 'import_preview', { rows });
      commit.disabled = p.invalid > 0 || p.valid === 0;
      clear(out, h('div', { class: 'mono' }, `${p.valid} VALID · ${p.invalid} WITH ISSUES`), p.invalid ? banner('FIX THE ROWS WITH ISSUES IN THE FILE AND UPLOAD IT AGAIN // NOTHING IS IMPORTED UNTIL ALL ROWS PASS', 'warn') : null,
        simpleTable([{ key: 'row', label: 'ROW', num: true }, { label: 'DATE', render: (r) => r.data.Date1 }, { label: 'CATEGORY', render: (r) => r.data.Category1 }, { label: 'VENDOR', render: (r) => r.data.Vendor1 },
          { label: 'AMOUNT', num: true, render: (r) => r.data.Amount1 }, { label: 'STATUS', render: (r) => r.data.Status1 }, { label: 'CHECK', render: (r) => (r.issues.length ? flag('R', r.issues.join('; ')) : flag('G', 'OK')) }], p.rows));
    } catch (e) { out.replaceChildren(banner(e.message, 'red')); }
  });
  const m = modal({ title: 'IMPORT EXPENSES (CSV)', wide: true,
    body: h('div', { class: 'stack' }, h('p', { class: 'small' }, 'Columns: Date, Category, Vendor, Amount, Status, Due, Notes, Delivery. Status is Unpaid or Scheduled; payroll is never imported. At most 500 rows. Every row still needs its supporting file before payment.'), file, out),
    footer: [h('button', { on: { click: () => m.close() } }, 'CANCEL'), commit] });
}

async function payroll(x) {
  const rows = await get('expenses', 'payroll');
  x.append(h('p', { class: 'small muted' }, 'HR sends the PAYROLL task with verified attendance. The Payroll Officer attaches the register (restricted file) and records the totals; the CFO authorizes; then the rows are marked paid. Individual pay appears only in the register file.'),
    simpleTable([{ label: 'TASK', render: (t) => h('span', { class: 'mono' }, 'TSK-' + t.TSKid1) }, { label: 'PERIOD', render: (t) => String(t.Ref1).replace('period:', '') }, { label: 'STATUS', render: (t) => chip(t.Status1) },
      { label: 'DUE', render: (t) => (t.Status1 === 'Open' ? countdown(t.Due1) : fmt.dt(t.Done1)) }, { label: 'REGISTER', render: (t) => (Number(t.register) ? '●' : flag('A', 'MISSING')) },
      { label: 'PREPARED', render: (t) => (Number(t.prepared) ? `${t.prepared} ROWS` : '—') }, { label: 'TOTAL', num: true, render: (t) => (Number(t.prepared) ? money(t.total) : '—') },
      { label: 'NEXT', render: (t) => (t.Status1 !== 'Open' ? (t.paid ? flag('G', 'PAID') : flag('A', 'MARK ROWS PAID')) : !Number(t.register) ? 'ATTACH REGISTER' : !Number(t.prepared) ? 'PREPARE TOTALS' : 'CFO AUTHORIZES') }],
    rows, { onRow: (t) => openPayrollTask(t.TSKid1), empty: 'NO PAYROLL TASKS' }));
}

async function finalPay(x) {
  const f = await get('expenses', 'finalpay');
  x.append(h('p', { class: 'small muted' }, `Final pay is due within ${f.days} days of the exit date. The itemized calculation is a restricted file on the task.`),
    simpleTable([{ label: 'TASK', render: (t) => h('span', { class: 'mono' }, 'TSK-' + t.TSKid1) }, { key: 'Code1', label: 'EMPLOYEE', mono: true }, { key: 'Position', label: 'POSITION' }, { key: 'Division1', label: 'DIVISION' },
      { label: 'EXIT', render: (t) => fmt.date(t.Exit1) }, { label: 'PAY BY', render: (t) => (Number(t.overdue) ? flag('R', fmt.date(t.payDue)) : fmt.date(t.payDue)) }, { label: 'STATUS', render: (t) => chip(t.Status1) },
      { label: 'CALCULATION', render: (t) => (Number(t.files) ? '●' : flag('A', 'MISSING')) }, { label: 'PREPARED', render: (t) => (Number(t.prepared) ? '●' : '—') }],
    f.rows, { onRow: (t) => openPayrollTask(t.TSKid1), empty: 'NO FINAL PAY TASKS' }));
}

export async function openPayrollTask(id) {
  let t;
  try { t = await get('expenses', 'payroll_get', { id }); } catch (e) { toast(e.message, 'err'); return; }
  const reopen = () => { d.close(); openPayrollTask(id); };
  const pr = t.Type1 === 'PAYROLL';
  const hasFile = pr ? t.files.some((f) => f.Kind1 === 'Payroll Register') : t.files.length > 0;
  const actions = [
    t.canPrepare ? h('button', { class: 'sm primary', disabled: !hasFile, title: hasFile ? '' : 'Attach the file first (FILES tab)', on: { click: () => (pr ? preparePayroll(t, reopen) : prepareFinal(t, reopen)) } }, pr ? 'PREPARE PAYROLL TOTALS →' : 'PREPARE FINAL PAY →') : null,
    t.canAuthorize ? h('button', { class: 'sm primary', on: { click: () => withReason(`AUTHORIZE ${t.Type1} // TSK-${t.TSKid1}`, 'expenses', 'authorize', { id: t.TSKid1 }, { label: 'Authorization note (optional)', required: false, confirmLabel: 'AUTHORIZE →', after: reopen, text: `${t.rows.length} row(s), total ${money(t.total)}. The Payroll Officer then marks the rows paid.` }) } }, 'AUTHORIZE →') : null,
    t.Status1 === 'Open' && t.rows.length && app.can('cfo.payroll.approve') && !t.canAuthorize ? h('span', { class: 'chip a' }, '▲ YOU PREPARED IT // NO SELF-APPROVAL') : null,
  ];
  const d = drawer({
    title: `TSK-${t.TSKid1} // ${t.Type1}`, subtitle: t.Title1, actions,
    tabs: [
      { id: 'ov', label: pr ? 'PAYROLL' : 'FINAL PAY', render: (x) => put(x, t.Status1 === 'Open' ? null : banner(`${t.Status1.toUpperCase()} · ${fmt.dt(t.Done1)}`, ''),
        banner('RESTRICTED // INDIVIDUAL PAY IS NEVER SHOWN OUTSIDE THE REGISTER FILE ON THIS TASK', 'warn'),
        kv([['FROM', `${t.FromName} (${String(t.FromSys1).toUpperCase()})`], ['REFERENCE', t.Ref1], ['DUE', t.Status1 === 'Open' ? countdown(t.Due1) : fmt.dt(t.Due1)], ['NOTE', t.Note1],
          t.employee ? ['EMPLOYEE', `${t.employee.Code1} · ${t.employee.Title1} · ${t.employee.Division1}`] : null, t.employee ? ['EXIT / PAY BY', `${fmt.date(t.employee.Exit1)} / ${fmt.date(t.payDue)}`] : null]),
        pr ? card('HR INPUTS (ATTENDANCE SUMMARY)', simpleTable([{ key: 'Kind1', label: 'KIND' }, { key: 'Name1', label: 'FILE' }, { label: 'CLASS', render: (f) => f.Class1 }, { label: 'UPLOADED', render: (f) => fmt.dt(f.FILdate1) }], t.hrFiles, { empty: 'NO HR FILES ON THE PERIOD' })) : null,
        card('CHECKLIST', h('ul', { class: 'checklist' },
          h('li', {}, hasFile ? flag('G', 'PASS') : flag('R', 'FAIL'), pr ? ' Payroll register attached (Kind: Payroll Register)' : ' Itemized final pay calculation attached'),
          h('li', {}, t.rows.length ? flag('G', 'PASS') : flag('R', 'FAIL'), ' Totals prepared as Scheduled expense rows'),
          h('li', {}, t.Status1 === 'Done' ? flag('G', 'PASS') : flag('A', 'OPEN'), ' CFO authorized (not the preparer)'),
          h('li', {}, t.rows.length && t.rows.every((r) => r.Status1 === 'Paid') ? flag('G', 'PASS') : flag('A', 'OPEN'), ' Rows marked paid'))),
        card('PREPARED ROWS (TOTALS ONLY)', simpleTable([{ label: 'EXP', render: (r) => h('span', { class: 'mono' }, 'EXP-' + r.EXPid1) }, { key: 'Category1', label: 'CATEGORY' }, { key: 'Period1', label: 'PERIOD' },
          { label: 'DUE', render: (r) => fmt.date(r.Due1) }, { label: 'AMOUNT', num: true, render: (r) => money(r.Amount1) }, { label: 'STATUS', render: (r) => chip(r.Status1) },
          { label: '', render: (r) => (t.Status1 === 'Done' && r.Status1 !== 'Paid' && app.can('cfo.payroll.prepare') ? h('button', { class: 'sm primary', on: { click: (e) => { e.stopPropagation(); act('expenses', 'mark_paid', { id: r.EXPid1 }, 'MARKED PAID', reopen); } } }, 'MARK PAID →') : '') }],
        t.rows, { empty: 'NOT PREPARED YET' }))) },
      { id: 'rec', label: 'FILES · NOTES · HISTORY', render: (x) => x.append(recordPanels('tasks_tb1:' + t.TSKid1, { canEdit: t.Status1 === 'Open' && app.canAny(['cfo.payroll.prepare', 'cfo.payroll.approve']), kinds: ['Payroll Register', 'Evidence', 'Other'], defaultKind: pr ? 'Payroll Register' : 'Evidence', hint: 'Restricted: visible only to payroll and the CFO' })) },
    ],
  });
}

async function preparePayroll(t, reopen) {
  const v = await formModal({ title: `PREPARE PAYROLL // ${String(t.Ref1).replace('period:', '')}`, intro: 'Enter the two totals from the register (delivery staff and admin staff). Individual pay stays in the register file.',
    fields: [{ name: 'Delivery1', label: 'Delivery payroll total', type: 'money', required: true }, { name: 'Admin1', label: 'Admin payroll total', type: 'money', required: true }, { name: 'Due1', label: 'Pay date', type: 'date', required: true }],
    submitLabel: 'PREPARE →', onSubmit: (x) => post('expenses', 'payroll_prepare', { id: t.TSKid1, ...x }) });
  if (v) { toast(v.message || 'PREPARED'); reopen(); }
}
async function prepareFinal(t, reopen) {
  const v = await formModal({ title: `PREPARE FINAL PAY // ${t.employee?.Code1 || ''}`, intro: 'The total from the itemized calculation file attached to this task.',
    fields: [{ name: 'Amount1', label: 'Final pay total', type: 'money', required: true }, { name: 'Due1', label: 'Pay date', type: 'date', required: true, value: t.payDue }],
    submitLabel: 'PREPARE →', onSubmit: (x) => post('expenses', 'finalpay_prepare', { id: t.TSKid1, ...x }) });
  if (v) { toast(v.message || 'PREPARED'); reopen(); }
}
