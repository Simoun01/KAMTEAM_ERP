// CHRO 01 // EMPLOYEES: directory, profile (record panels), private data (Restricted: reveal for 60 s, audited),
// pay (CHRO / CFO / CEO), status moves, regularization, org chart, alerts. Names and emails live in users_tb1 only.
import { h, fmt, chip, card, kv, pageHead, tabset, dataTable, simpleTable, drawer, formModal, modal, toast, empty, classBadge, countdown, put } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { recordPanels, taskTable } from '../../shared/ui/panels.js';
import { act, withReason, DIVISIONS, EMP_TYPES, EMP_STATUSES, PAY_BASES, RELIGION_HINT, yn, shift, person, flag } from './lib.js';

const HR_KINDS = ['Contract', 'NDA', 'Government ID', 'Resume', 'Certificate', 'Acknowledgment', 'IT Acknowledgment', 'Offboarding Sign-off', 'Evidence', 'Other'];
const PRIVATE_LABELS = { SSS1: 'SSS', PhilHealth1: 'PhilHealth', PagIbig1: 'Pag-IBIG', TIN1: 'TIN', Bank1: 'Bank', BankAcct1: 'Bank account', Birth1: 'Birth date', Address1: 'Address', Emergency1: 'Emergency contact' };

export async function employees(el, params) {
  const manage = app.can('chro.employees.manage');
  el.append(pageHead('CHRO // 01 // EMPLOYEES', 'Employee', 'records', [manage ? h('button', { class: 'primary', on: { click: createEmployee } }, 'ADD EMPLOYEE →') : null]));
  el.append(h('div', { class: 'row' }, classBadge('Confidential'), h('span', { class: 'small muted' }, 'Employee records are Confidential. Government IDs and bank details are Restricted: revealed on the profile only, never exported.')));
  el.append(tabset([
    { id: 'dir', label: 'DIRECTORY', render: directory },
    { id: 'org', label: 'ORG CHART', render: orgChart },
    { id: 'alerts', label: 'ALERTS', render: alerts },
  ]));
  if (params[0] && /^\d+$/.test(params[0])) openEmployee(Number(params[0]));
}

function directory(el) {
  el.append(dataTable({
    columns: [
      { key: 'Code1', label: 'CODE', mono: true, sort: 'code' }, { key: 'Unamefull1', label: 'NAME', sort: 'name' }, { key: 'Title1', label: 'POSITION', sort: 'title' },
      { key: 'Division1', label: 'DIV', sort: 'division' }, { key: 'Type1', label: 'TYPE' }, { label: 'STATUS', sort: 'status', render: (r) => chip(r.Status1) },
      { key: 'ManagerName', label: 'MANAGER' }, { label: 'STARTED', sort: 'start', render: (r) => fmt.date(r.Start1) },
      { label: 'FLAGS', render: (r) => [Number(r.KeyRole1) && !r.SuccessorEMPid1 ? flag('A', 'NO SUCCESSOR') : null, r.Type1 === 'Probationary' && r.Probation1 ? flag('A', 'PROBATION ' + r.Probation1) : null, r.AccountStatus1 === 'Pending' ? h('span', { class: 'chip grey' }, 'ACCOUNT PENDING') : null] },
    ],
    filters: [
      { name: 'Status1', label: 'STATUS', options: [{ value: 'current', label: 'CURRENT' }, { value: 'all', label: 'ALL INCL. EXITED' }, ...EMP_STATUSES] },
      { name: 'Division1', label: 'DIVISION', options: DIVISIONS }, { name: 'Type1', label: 'TYPE', options: EMP_TYPES },
      { name: 'flag', label: 'FLAG', options: [{ value: 'probation', label: 'PROBATION ≤ 30 D' }, { value: 'nosuccessor', label: 'KEY ROLE, NO SUCCESSOR' }] },
    ],
    initialFilters: { Status1: 'current' },
    load: (p) => get('employees', 'list', p), onRow: (r) => openEmployee(r.EMPid1),
  }));
}

async function orgChart(el) {
  const rows = await get('employees', 'orgchart');
  const kids = {}; for (const r of rows) (kids[r.ManagerEMPid1 || 0] ||= []).push(r);
  const ids = new Set(rows.map((r) => r.EMPid1));
  const node = (r, depth) => h('li', {}, h('a', { href: '#/employees/' + r.EMPid1, class: 'org-node' }, h('strong', {}, r.Unamefull1), ' · ', r.Title1, ' ', h('span', { class: 'mono small muted' }, r.Code1),
    Number(r.KeyRole1) ? (r.SuccessorEMPid1 ? h('span', { class: 'chip g', style: { marginLeft: '6px' } }, '● KEY ROLE') : flag('A', 'KEY ROLE · NO SUCCESSOR')) : null, r.Status1 !== 'Active' ? [' ', chip(r.Status1)] : null),
  depth < 8 && kids[r.EMPid1] ? h('ul', {}, kids[r.EMPid1].map((k) => node(k, depth + 1))) : null);
  const roots = rows.filter((r) => !r.ManagerEMPid1 || !ids.has(r.ManagerEMPid1));
  el.append(card('REPORTING LINES', h('ul', { class: 'org' }, roots.map((r) => node(r, 0)))));
}

async function alerts(el) {
  const a = await get('employees', 'alerts');
  const open = (r) => openEmployee(r.EMPid1);
  el.append(h('div', { class: 'grid g2' },
    card('DOCUMENTS EXPIRING ≤ 30 DAYS', simpleTable([{ label: 'PERSON', render: person }, { key: 'Kind1', label: 'KIND' }, { label: 'EXPIRES', render: (r) => fmt.date(r.Expires1) }], a.expiring, { empty: 'NOTHING EXPIRING', onRow: open })),
    card('PROBATION ENDING ≤ 30 DAYS', simpleTable([{ label: 'PERSON', render: person }, { key: 'Title1', label: 'POSITION' }, { label: 'ENDS', render: (r) => fmt.date(r.Probation1) }], a.probation, { empty: 'NO PROBATION ENDING', onRow: open })),
    card('KEY ROLES WITHOUT A SUCCESSOR', simpleTable([{ label: 'PERSON', render: person }, { key: 'Title1', label: 'POSITION' }], a.noSuccessor, { empty: 'EVERY KEY ROLE HAS A SUCCESSOR', onRow: open })),
    card('JOINERS WITHOUT A SIGNED IT ACKNOWLEDGMENT', h('div', { class: 'small muted' }, 'The CTO cannot activate the account until it is on file.'),
      simpleTable([{ label: 'PERSON', render: person }, { key: 'Title1', label: 'POSITION' }, { label: 'STATUS', render: (r) => chip(r.Status1) }], a.noItAck, { empty: 'ALL ON FILE', onRow: open }))));
}

async function empOptions() { return (await get('employees', 'pick')).map((e) => ({ value: e.EMPid1, label: `${e.Unamefull1} · ${e.Title1} · ${e.Code1}` })); }

async function createEmployee() {
  const mgr = await empOptions();
  const r = await formModal({
    title: 'ADD EMPLOYEE (DIRECT HIRE)', submitLabel: 'CREATE EMPLOYEE →', wide: true,
    intro: 'For transfers and direct hires. Hires from recruitment are created from the accepted offer (04 // RECRUITMENT). This creates a Pending account (the CTO activates it after the signed IT Acknowledgment), the onboarding checklist and the ACCESS_GRANT task to IT.',
    fields: [
      { name: 'Unamefull1', label: 'Full name', required: true }, { name: 'Uemail1', label: 'Work email', type: 'email', required: true },
      { name: 'Uname1', label: 'Username (lowercase, e.g. j.delacruz)', required: true }, { name: 'Title1', label: 'Position', required: true },
      { name: 'Division1', label: 'Division', type: 'select', required: true, options: DIVISIONS }, { name: 'Type1', label: 'Type', type: 'select', required: true, options: EMP_TYPES, value: 'Probationary' },
      { name: 'ManagerEMPid1', label: 'Manager', type: 'select', options: mgr }, { name: 'Start1', label: 'Start date', type: 'date', required: true },
      { name: 'WeeklyHrs1', label: 'Weekly hours', type: 'number', value: '40' },
      { name: 'ShiftStart1', label: 'Shift start (Manila, HH:MM)', type: 'time', value: '21:00' }, { name: 'ShiftEnd1', label: 'Shift end', type: 'time', value: '06:00' },
    ],
    onSubmit: (v) => post('employees', 'create', v),
  });
  if (r) { toast(`CREATED ${r.Code1} // ${r.tasks || 0} ONBOARDING TASKS`); location.hash = '#/employees/' + r.EMPid1; }
}

export async function openEmployee(id) {
  const e = await get('employees', 'get', { id });
  const manage = app.can('chro.employees.manage');
  const self = e.AccountUid1 === app.me.Uid1;
  const live = e.Status1 !== 'Exited';
  const actions = manage && !self && live ? [
    h('button', { class: 'sm primary', on: { click: () => editEmployee(e) } }, 'EDIT →'),
    e.Status1 === 'Pre-boarding' ? h('button', { class: 'sm', on: { click: () => act('employees', 'status', { id, Status1: 'Onboarding' }, 'ONBOARDING STARTED') } }, 'START ONBOARDING →') : null,
    e.Status1 === 'Onboarding' ? h('button', { class: 'sm', on: { click: () => act('employees', 'status', { id, Status1: 'Active' }, 'ACTIVE') } }, 'MARK ACTIVE →') : null,
    e.Status1 === 'Active' ? h('button', { class: 'sm', on: { click: () => act('employees', 'status', { id, Status1: 'On Leave' }, 'ON LEAVE') } }, 'MARK ON LEAVE →') : null,
    e.Status1 === 'On Leave' ? h('button', { class: 'sm', on: { click: () => act('employees', 'status', { id, Status1: 'Active' }, 'BACK TO ACTIVE') } }, 'MARK RETURNED →') : null,
    e.Type1 === 'Probationary' && ['Active', 'On Leave'].includes(e.Status1) ? h('button', { class: 'sm', on: { click: () => withReason(`REGULARIZE // ${e.Unamefull1}`, 'employees', 'regularize', { id }, { label: 'Basis (standards met, review reference)', confirmLabel: 'REGULARIZE →', msg: 'NOW REGULAR' }) } }, 'REGULARIZE →') : null,
    e.AccountStatus1 === 'Pending' ? h('button', { class: 'sm', on: { click: () => editAccount(e) } }, 'FIX NAME / EMAIL →') : null,
    !['Offboarding'].includes(e.Status1) ? h('button', { class: 'sm danger', on: { click: () => { location.hash = '#/separation/start/' + id; } } }, 'START SEPARATION →') : null,
  ] : [self ? h('div', { class: 'banner warn' }, 'THIS IS YOUR OWN RECORD // ANOTHER HR PERSON CHANGES IT') : null, !live ? h('div', { class: 'banner' }, 'EXITED // READ-ONLY') : null];
  const profile = (x) => {
    put(x, e.probationDue ? h('div', { class: 'banner warn' }, `▲ PROBATION ENDS ${e.Probation1} // DECIDE: REGULARIZE, OR SEPARATE FOR STANDARDS NOT MET (THE STANDARDS MUST HAVE BEEN GIVEN AT HIRING)`) : null,
      !e.hasItAck && ['Pre-boarding', 'Onboarding'].includes(e.Status1) ? h('div', { class: 'banner warn' }, '▲ NO SIGNED IT ACKNOWLEDGMENT ON FILE // THE CTO CANNOT ACTIVATE THE ACCOUNT') : null,
      kv([
        ['CODE', h('span', { class: 'mono' }, e.Code1)], ['NAME', e.Unamefull1], ['EMAIL', e.Uemail1], ['USERNAME', h('span', { class: 'mono' }, e.Uname1)], ['ACCOUNT', chip(e.AccountStatus1)],
        ['POSITION', e.Title1], ['DIVISION', e.Division1], ['TYPE', e.Type1], ['STATUS', chip(e.Status1)], ['MANAGER', e.ManagerName],
        ['SHIFT (MANILA)', shift(e)], ['WEEKLY HOURS', fmt.num(e.WeeklyHrs1, 0)], ['STARTED', fmt.date(e.Start1)], ['PROBATION ENDS', fmt.date(e.Probation1)],
        ['KEY ROLE', yn(e.KeyRole1)], ['SUCCESSOR', e.SuccessorName], ['HIGH PERFORMER', yn(e.HighPerf1)],
        e.Exit1 ? ['EXIT', `${e.Exit1} · ${e.ExitReason1 || ''}${Number(e.Regret1) ? ' · REGRETTABLE' : ''}`] : null,
        ['IT ACKNOWLEDGMENT', e.hasItAck ? chip('Signed') : chip('Missing')], ['EMPLOYEE MANUAL ACK.', e.hasManualAck ? chip('Signed') : h('span', { class: 'chip grey' }, 'NOT ON FILE')],
        app.can('chro.cases.view') ? ['CASES', String(e.caseCount || 0)] : null,
      ]),
      e.reports?.length ? card('DIRECT REPORTS', simpleTable([{ label: 'PERSON', render: person }, { key: 'Title1', label: 'POSITION' }, { label: 'STATUS', render: (r) => chip(r.Status1) }], e.reports, { onRow: (r) => { d.close(); openEmployee(r.EMPid1); } })) : null,
      e.expiring?.length ? card('DOCUMENTS EXPIRING', simpleTable([{ key: 'Kind1', label: 'KIND' }, { key: 'Name1', label: 'DOCUMENT' }, { label: 'EXPIRES', render: (f) => fmt.date(f.Expires1) }], e.expiring)) : null,
      e.openTasks?.length ? card('OPEN TASKS', taskTable(e.openTasks)) : null);
  };
  const d = drawer({
    title: `${e.Unamefull1} // ${e.Code1}`, subtitle: `${e.Title1} · ${e.Division1} · ${e.Status1}`, actions,
    tabs: [
      { id: 'profile', label: 'PROFILE', render: profile },
      { id: 'positions', label: `POSITIONS (${1 + (e.extraPositions || []).filter((x) => x.active).length})`, render: (x) => positionsTab(x, e, manage && !self && ['Active', 'On Leave', 'Onboarding'].includes(e.Status1), () => d.close()) },
      app.can('chro.private.view') ? { id: 'private', label: 'PRIVATE (RESTRICTED)', render: (x) => privateTab(x, e, manage && !self) } : null,
      app.can('chro.pay.view') ? { id: 'pay', label: 'PAY', render: (x) => payTab(x, e, self) } : null,
      { id: 'record', label: 'NOTES · FILES · HISTORY · TASKS', render: (x) => x.append(recordPanels('chro_employees_tb1:' + id, { canEdit: manage && !self, kinds: HR_KINDS, defaultKind: 'Contract', hint: 'NEVER WRITE PASSWORDS OR KEYS HERE // ' + RELIGION_HINT })) },
    ],
  });
}

// ---------------- POSITIONS: main + additional (HR requests, the CTO approves) ----------------
function positionsTab(x, e, canEdit, closeDrawer) {
  const extras = e.extraPositions || [];
  const pend = e.positionRequests || [];
  const rows = [{ title: e.Title1, kind: 'MAIN', until: null, active: true, main: true }, ...extras.map((p) => ({ ...p, kind: 'ADDITIONAL' }))];
  put(x,
    h('p', { class: 'small muted' }, 'One person can cover more than one position (small team, or cover during leave). Each position brings its own tabs, systems and MY QUEUE tasks. ',
      'HR requests it here; nothing changes until the CTO approves it in CTO 01 Users & Access. Pairs that let someone check their own work (e.g. Billing Officer + Collection Officer) need an approved policy exception, and nobody may approve or QA their own work even then.'),
    card('POSITIONS HELD', simpleTable([
      { label: 'POSITION', render: (p) => h('strong', {}, p.title) }, { label: 'TYPE', render: (p) => h('span', { class: 'chip ' + (p.main ? 'ink' : '') }, p.kind) },
      { label: 'SINCE', render: (p) => (p.since ? fmt.date(p.since) : '—') }, { label: 'UNTIL', render: (p) => (p.until ? fmt.date(p.until) : (p.main ? '—' : 'NO END DATE')) },
      { label: 'STATUS', render: (p) => chip(p.active ? 'Active' : 'Expired') },
      { label: '', render: (p) => (canEdit && !p.main && p.active && !pend.some((r) => r.title === p.title) ? h('button', { class: 'sm', on: { click: () => requestPosition(e, 'remove', p.title, closeDrawer) } }, 'REMOVE →') : '') },
    ], rows)),
    pend.length ? card('WAITING FOR THE CTO', simpleTable([{ label: 'TASK', render: (r) => h('span', { class: 'mono' }, 'TSK-' + r.TSKid1) }, { label: 'REQUEST', render: (r) => `${r.op === 'add' ? 'ADD' : 'REMOVE'} ${r.title}` },
      { label: 'UNTIL', render: (r) => (r.until ? fmt.date(r.until) : '—') }, { key: 'reason', label: 'REASON' }, { label: 'DUE', render: (r) => fmt.dt(r.due) }], pend)) : null,
    canEdit ? h('div', { class: 'row' }, h('button', { class: 'primary sm', on: { click: () => requestPosition(e, 'add', null, closeDrawer) } }, 'ADD POSITION →')) : null);
}

async function requestPosition(e, op, title, closeDrawer) {
  const held = new Set([e.Title1, ...(e.extraPositions || []).filter((x) => x.active).map((x) => x.title), ...(e.positionRequests || []).map((r) => r.title)]);
  const options = (e.positionOptions || []).filter((t) => !held.has(t));
  const fields = op === 'add'
    ? [{ name: 'Title1', label: 'Additional position', type: 'select', required: true, options },
      { name: 'Until1', label: 'Until (leave empty for no end date)', type: 'date', hint: 'Use an end date for cover during leave; access stops on that day.' },
      { name: 'Reason1', label: 'Why (the CTO reads this)', type: 'textarea', required: true, placeholder: 'e.g. Covers Collection Officer while Ana is on maternity leave' }]
    : [{ name: 'Reason1', label: 'Why remove it (the CTO reads this)', type: 'textarea', required: true }];
  const r = await formModal({ title: op === 'add' ? `ADD POSITION // ${e.Unamefull1}` : `REMOVE ${title} // ${e.Unamefull1}`, submitLabel: 'SEND TO CTO →',
    intro: op === 'add' ? `Main position: ${e.Title1}. The new position's tabs and tasks start only after the CTO approves.` : 'The position\'s tabs and tasks stop after the CTO approves.',
    fields, onSubmit: (v) => post('employees', 'position_request', { id: e.EMPid1, Op: op, Title1: title || v.Title1, ...v }) });
  if (r) { toast(r.message || 'SENT TO THE CTO', /WARNING/.test(r.message || '') ? 'warn' : undefined); closeDrawer(); openEmployee(e.EMPid1); }
}

function privateTab(x, e, canEdit) {
  const box = h('div', { class: 'stack' });
  const masked = () => box.replaceChildren(
    h('div', { class: 'row' }, classBadge('Restricted'), h('span', { class: 'small muted' }, e.hasPrivate ? 'Encrypted at rest. Revealing is audited and shows the values for 60 seconds on this screen only.' : 'No private data recorded yet.')),
    kv(Object.entries(PRIVATE_LABELS).map(([, l]) => [l, '••••••••'])),
    h('div', { class: 'row no-print' },
      e.hasPrivate ? h('button', { class: 'sm primary', on: { click: reveal } }, 'REVEAL FOR 60 SECONDS →') : null,
      canEdit && app.can('chro.employees.manage') ? h('button', { class: 'sm', on: { click: () => editPrivate(e) } }, 'UPDATE PRIVATE DATA →') : null));
  async function reveal() {
    let r; try { r = await post('employees', 'reveal', { id: e.EMPid1 }); } catch (ex) { toast(ex.message, 'err'); return; }
    const left = h('span', { class: 'mono small' }, '60 S');
    box.replaceChildren(h('div', { class: 'banner warn' }, 'RESTRICTED // DO NOT COPY INTO NOTES, CHAT, EMAIL OR AI TOOLS // HIDES IN ', left),
      kv(Object.entries(PRIVATE_LABELS).map(([k, l]) => [l, h('span', { class: 'mono secret' }, r.fields[k] || '—')])));
    let s = r.seconds || 60;
    const t = setInterval(() => { s--; left.textContent = s + ' S'; if (s <= 0 || !box.isConnected) { clearInterval(t); r = null; masked(); } }, 1000);
  }
  masked(); x.append(box);
}

async function editPrivate(e) {
  const r = await formModal({
    title: `UPDATE PRIVATE DATA // ${e.Code1}`, submitLabel: 'ENCRYPT & SAVE →', wide: true,
    intro: 'Fill only the fields you are changing; blank fields stay as they are. Values are encrypted; the audit log records which fields changed, never the values.',
    fields: [
      ...['SSS1', 'PhilHealth1', 'PagIbig1', 'TIN1', 'Bank1', 'BankAcct1'].map((k) => ({ name: k, label: PRIVATE_LABELS[k], autocomplete: 'off' })),
      { name: 'Birth1', label: 'Birth date', type: 'date' },
      { name: 'Address1', label: 'Address', type: 'textarea', rows: 2 },
      { name: 'Emergency1', label: 'Emergency contact (name, relationship, number)', type: 'text', hint: RELIGION_HINT },
    ],
    onSubmit: (v) => { const body = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '')); if (!Object.keys(body).length) throw new Error('NOTHING TO SAVE'); return post('employees', 'private_set', { id: e.EMPid1, ...body }); },
  });
  if (r) { toast('SAVED // ENCRYPTED'); rerender(); }
}

async function payTab(x, e, self) {
  const p = await get('employees', 'pay', { id: e.EMPid1 });
  put(x, h('div', { class: 'row' }, classBadge('Confidential'), h('span', { class: 'small muted' }, 'Viewing pay is audited.')),
    kv([['MONTHLY RATE', fmt.money(p.MonthlyRate1)], ['PAY BASIS', p.PayBasis1]]),
    app.can('chro.pay.manage') && !self ? h('div', { class: 'row no-print' }, h('button', { class: 'sm primary', on: { click: async () => {
      const r = await formModal({ title: `CHANGE PAY // ${e.Code1}`, submitLabel: 'SAVE PAY →', fields: [
        { name: 'MonthlyRate1', label: 'Monthly rate (USD)', type: 'money', required: true, value: p.MonthlyRate1 || '' },
        { name: 'PayBasis1', label: 'Pay basis', type: 'select', required: true, options: PAY_BASES, value: p.PayBasis1 || 'Monthly' },
        { name: 'Note1', label: 'Reason (kept in the audit log)', type: 'textarea', required: true, hint: 'No religious donations or unlawful deductions are ever a pay input.' },
      ], onSubmit: (v) => post('employees', 'pay_set', { id: e.EMPid1, ...v }) });
      if (r) { toast('PAY SAVED'); rerender(); }
    } } }, 'CHANGE PAY →')) : null,
    card('PAY HISTORY', simpleTable([{ label: 'WHEN', render: (a) => fmt.dt(a.AUDdate1) }, { key: 'Action1', label: 'ACTION' }, { key: 'Actor', label: 'BY' },
      { label: 'CHANGE', render: (a) => { try { const j = JSON.parse(a.After1 || '{}'); return j.MonthlyRate1 ? `${fmt.money(j.MonthlyRate1)} ${j.PayBasis1 || ''}${j.reason ? ' · ' + j.reason : ''}` : j.fields ? 'PRIVATE FIELDS: ' + j.fields.join(', ') : j.what ? 'VIEWED ' + j.what.toUpperCase() : '—'; } catch (ex) { return '—'; } } }],
    p.history, { empty: 'NO HISTORY' })));
}

async function editEmployee(e) {
  const mgr = await empOptions();
  const r = await formModal({
    title: `EDIT // ${e.Code1}`, submitLabel: 'SAVE →', wide: true,
    intro: 'A change of position, division or manager sends an ACCESS_GRANT (role change) task to IT: access follows the new role, and old access is removed.',
    fields: [
      { name: 'Title1', label: 'Position', required: true, value: e.Title1 }, { name: 'Division1', label: 'Division', type: 'select', required: true, options: DIVISIONS, value: e.Division1 },
      { name: 'ManagerEMPid1', label: 'Manager', type: 'select', options: mgr.filter((m) => m.value !== e.EMPid1), value: e.ManagerEMPid1 || '' },
      { name: 'WeeklyHrs1', label: 'Weekly hours', type: 'number', value: e.WeeklyHrs1 },
      { name: 'ShiftStart1', label: 'Shift start (Manila)', type: 'time', value: (e.ShiftStart1 || '').slice(0, 5) }, { name: 'ShiftEnd1', label: 'Shift end', type: 'time', value: (e.ShiftEnd1 || '').slice(0, 5) },
      { name: 'Probation1', label: 'Probation ends', type: 'date', value: e.Probation1 || '' },
      { name: 'KeyRole1', label: 'Key role (needs a successor)', type: 'checkbox', value: e.KeyRole1 },
      { name: 'SuccessorEMPid1', label: 'Successor', type: 'select', options: mgr.filter((m) => m.value !== e.EMPid1), value: e.SuccessorEMPid1 || '' },
      { name: 'HighPerf1', label: 'High performer (retention)', type: 'checkbox', value: e.HighPerf1 },
    ],
    onSubmit: (v) => post('employees', 'update', { id: e.EMPid1, ...v, ManagerEMPid1: v.ManagerEMPid1 || null, SuccessorEMPid1: v.SuccessorEMPid1 || null, Probation1: v.Probation1 || null }),
  });
  if (r) { toast(r.accessTask ? `SAVED // ACCESS_GRANT TSK-${r.accessTask} SENT TO IT` : 'SAVED'); rerender(); }
}

async function editAccount(e) {
  const r = await formModal({ title: `FIX PENDING ACCOUNT // ${e.Code1}`, submitLabel: 'SAVE →', intro: 'Only while the account is Pending. After activation, the CTO changes account details.',
    fields: [{ name: 'Unamefull1', label: 'Full name', required: true, value: e.Unamefull1 }, { name: 'Uemail1', label: 'Work email', type: 'email', required: true, value: e.Uemail1 }],
    onSubmit: (v) => post('employees', 'account_update', { id: e.EMPid1, ...v }) });
  if (r) { toast('SAVED'); rerender(); }
}

export { empOptions };
