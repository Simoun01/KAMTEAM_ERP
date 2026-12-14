// COO 00 // OVERVIEW: DAILY (task progress and blockers), MY QUEUE (tasks + role work lists + continuity check-in),
// WEEKLY (division managers' departmental review, printable) and MONTHLY (the four COO reports, accountability, exceptions).
import { h, fmt, chip, card, stat, simpleTable, pageHead, tabset, countdown, chart, PALETTE, formModal, toast } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { myQueue } from '../../shared/ui/panels.js';
import { monthlyReports } from '../../shared/ui/kpi.js';
import { tid, flag, ragFlag, banner, taskStatus, late, pct } from './lib.js';
import { securityStream } from '../../shared/ui/security-stream.js';

export const KPI_COLS = [
  { key: 'OTDPct1', label: 'On-time delivery', dir: 'up', auto: true, unit: '%', dec: 2 },
  { key: 'OrderCycleDays1', label: 'Order cycle (start → delivered)', dir: 'down', auto: true, unit: 'd', dec: 2 },
  { key: 'BacklogAgingDays1', label: 'Backlog aging', dir: 'down', auto: true, unit: 'd' },
  { key: 'UtilizationPct1', label: 'Utilization (billable / available)', dir: 'up', auto: true, unit: '%', dec: 2 },
  { key: 'OutputPerEmp1', label: 'Output per delivery employee (tasks)', dir: 'up', auto: true, unit: '', dec: 2 },
  { key: 'CapacityVsDemand1', label: 'Capacity vs demand (next 4 weeks)', dir: 'up', auto: true, unit: '', dec: 2 },
  { key: 'DefectRatePct1', label: 'Defect rate (first-round fails)', dir: 'down', auto: true, unit: '%', dec: 2 },
  { key: 'TicketVolume1', label: 'Ticket volume', dir: 'down', auto: true, unit: '' },
  { key: 'FCRPct1', label: 'First-contact resolution', dir: 'up', auto: true, unit: '%', dec: 2 },
  { key: 'CSATScore1', label: 'CSAT (avg × 20)', dir: 'up', auto: true, unit: '', dec: 2 },
  { key: 'InventoryTurn1', label: 'Inventory turn', dir: 'up', auto: false, unit: '', dec: 2 },
  { key: 'LeadTimeVarDays1', label: 'Vendor lead-time variance', dir: 'down', auto: false, unit: 'd', dec: 2 },
  { key: 'VendorRiskAlerts1', label: 'Vendor / tool risk alerts', dir: 'down', auto: false, unit: '' },
];
const GROUPS = [
  { title: 'SLA & DELIVERY', keys: ['OTDPct1', 'OrderCycleDays1', 'BacklogAgingDays1'] },
  { title: 'CAPACITY & UTILIZATION', keys: ['UtilizationPct1', 'OutputPerEmp1', 'CapacityVsDemand1'] },
  { title: 'QUALITY & CLIENT FRICTION', keys: ['DefectRatePct1', 'TicketVolume1', 'FCRPct1', 'CSATScore1'] },
  { title: 'VENDOR & TOOL HEALTH', keys: ['VendorRiskAlerts1', 'LeadTimeVarDays1', 'InventoryTurn1'] },
];

const refId = (t) => String(t.Ref1 || '').split(':')[1];
/** CHECKIN: each person answers safe / need help and backup internet yes / no (KT-IT-006). */
export async function answerCheckin(t) {
  const r = await formModal({ title: 'CONTINUITY CHECK-IN', intro: t.Title1, submitLabel: 'SEND ANSWER →', fields: [
    { name: 'safe', label: 'Are you safe?', type: 'select', required: true, options: [{ value: 'safe', label: 'SAFE' }, { value: 'need help', label: 'NEED HELP' }] },
    { name: 'backupInternet', label: 'Backup internet available?', type: 'select', required: true, options: [{ value: 'yes', label: 'YES' }, { value: 'no', label: 'NO' }] },
    { name: 'note', label: 'Anything we should know (optional)', type: 'textarea' },
  ], onSubmit: (v) => post('continuity', 'checkin_answer', { id: t.TSKid1, ...v }) });
  if (r) { toast(r.message || 'ANSWER SENT'); rerender(); }
}
export const QUEUE_HANDLERS = {
  CLIENT_ONBOARD: (t) => { location.hash = '#/onboarding/' + refId(t); },
  SCOPE: (t) => { location.hash = '#/onboarding/scope/' + t.TSKid1; },
  QA_EXCEPTION: () => { location.hash = '#/qa/exceptions'; },
  CLIENT_NOTICE: (t) => { location.hash = '#/continuity/notice/' + t.TSKid1; },
  CHECKIN: answerCheckin,
};

export async function overview(el) {
  el.append(pageHead('COO // 00 // OVERVIEW', 'Delivery', 'ops', [h('button', { class: 'sm no-print', on: { click: () => window.print() } }, 'PRINT →')]));
  el.append(tabset([
    { id: 'daily', label: 'DAILY', render: daily },
    { id: 'queue', label: 'MY QUEUE', render: queue },
    app.canAny(['coo.projects.view', 'coo.capacity.view']) ? { id: 'weekly', label: 'WEEKLY // DEPARTMENT REVIEW', render: weekly } : null,
    app.canAny(['coo.kpi.view', 'coo.projects.manage']) ? { id: 'monthly', label: 'MONTHLY', render: monthly } : null,
    { id: 'security', label: 'SECURITY REPORTS', render: async (x) => { const c = await securityStream(); if (c) x.append(c); } },
  ]));
}

const openTask = (t) => { location.hash = '#/projects/task/' + t.DLVid1; };
const taskCols = [{ label: 'TASK', render: (t) => tid(t.DLVid1) }, { key: 'Project', label: 'PROJECT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { key: 'Title1', label: 'TITLE' },
  { key: 'ProducerName', label: 'ASSIGNED TO' }, { label: 'DUE', render: (t) => late(t.Due1, t.Status1) }, { label: 'STATUS', render: taskStatus }];

async function daily(el) {
  const d = await get('overview', 'daily');
  if (d.checkin?.length) el.append(h('div', { class: 'banner red', role: 'alert' }, 'CONTINUITY CHECK-IN // ANSWER NOW: ', ...d.checkin.map((t) => h('button', { class: 'sm primary', on: { click: () => answerCheckin(t) } }, 'ANSWER →'))));
  if (d.security) el.append(banner(`${d.security} SECURITY DEFECT(S) OPEN // AFFECTED TASKS ARE BLOCKED UNTIL THE CTO REVIEW CLOSES`, 'red'));
  el.append(h('div', { class: 'grid g5' },
    stat(d.dueToday.length, 'TASKS DUE TODAY'),
    stat(d.overdue.length, 'OVERDUE TASKS', { key: d.overdue.length > 0 }),
    stat(d.blocked.length, 'BLOCKED'),
    stat(d.waitingReview.length, 'FOR REVIEW > 1 BUSINESS DAY', { key: d.waitingReview.length > 0 }),
    d.notices !== null ? stat(d.notices, 'CLIENT NOTICES OPEN', { key: d.notices > 0 }) : null));
  el.append(card('BLOCKERS // REASON, DEPENDENCY OWNER, TARGET DATE', simpleTable([...taskCols.slice(0, 4), { label: 'BLOCKER', render: (t) => t.blocker || '—' },
    { key: 'owner', label: 'DEPENDENCY OWNER' }, { label: 'TARGET', render: (t) => late(t.target, 'Blocked') }], d.blocked, { onRow: openTask, empty: 'NO BLOCKED TASKS' })));
  el.append(h('div', { class: 'grid g2' },
    card('DUE TODAY', simpleTable(taskCols, d.dueToday, { onRow: openTask, empty: 'NOTHING DUE TODAY' })),
    card('FOR REVIEW > 1 BUSINESS DAY', simpleTable([...taskCols.slice(0, 4), { label: 'SUBMITTED', render: (t) => fmt.ago(t.Submitted1) }, { label: 'STEP', render: (t) => h('span', { class: 'chip grey' }, t.step) }],
      d.waitingReview, { onRow: openTask, empty: 'REVIEW QUEUE CURRENT' }))));
  el.append(card(`OVERDUE (${d.overdue.length})`, simpleTable([...taskCols, { label: 'LATE', render: (t) => flag(t.daysLate > 7 ? 'R' : 'A', t.daysLate + ' D') }], d.overdue, { onRow: openTask, empty: 'NOTHING OVERDUE' })));
}

async function queue(el) {
  const q = h('div'); await myQueue(q, QUEUE_HANDLERS, { genericDone: ['ISSUE', 'CORRECTIVE', 'CLIENT_ONBOARD'] });
  el.append(card('MY TASKS (TASK QUEUE)', q));
  const w = await get('overview', 'worklist');
  const b = [];
  if (w.myTasks) b.push(card('MY WORK // TASKS ASSIGNED TO ME', simpleTable([{ label: 'TASK', render: (t) => tid(t.DLVid1) }, { key: 'Project', label: 'PROJECT', mono: true }, { key: 'Title1', label: 'TITLE' },
    { label: 'DUE', render: (t) => late(t.Due1, t.Status1) }, { label: 'STATUS', render: (t) => chip(t.Status1) }], w.myTasks, { onRow: openTask, empty: 'NO OPEN TASKS ASSIGNED TO YOU' })));
  if (w.myDefects?.length) b.push(card('DEFECTS TO FIX', simpleTable([{ label: 'DEF', render: (f) => h('span', { class: 'mono' }, 'DEF-' + f.DEFid1) }, { label: 'SEVERITY', render: (f) => chip(f.Severity1) }, { key: 'Title1', label: 'DEFECT' },
    { label: 'DUE', render: (f) => late(f.Due1, f.Status1) }], w.myDefects, { onRow: (f) => { location.hash = '#/projects/task/' + f.DLVid1; } })));
  if (w.myReviews) b.push(card('MY QA REVIEWS', simpleTable([{ label: 'TASK', render: (r) => tid(r.DLVid1) }, { key: 'Project', label: 'PROJECT', mono: true }, { key: 'Title1', label: 'TITLE' },
    { label: 'ROUND', render: (r) => 'R' + r.Round1 }, { label: 'STATE', render: (r) => chip(r.Result1 || 'In QA') }], w.myReviews, { onRow: (r) => { location.hash = '#/qa/' + r.DLVid1; }, empty: 'NO REVIEWS ASSIGNED' })));
  if (w.toVerify?.length) b.push(card('FIXED DEFECTS TO VERIFY', simpleTable([{ label: 'DEF', render: (f) => h('span', { class: 'mono' }, 'DEF-' + f.DEFid1) }, { label: 'SEVERITY', render: (f) => chip(f.Severity1) }, { key: 'Title1', label: 'DEFECT' }, { key: 'Project', label: 'PROJECT' }],
    w.toVerify, { onRow: (f) => { location.hash = '#/qa/' + f.DLVid1; } })));
  if (w.needReviewer) b.push(card('FOR REVIEW // ASSIGN A QA REVIEWER', simpleTable([{ label: 'TASK', render: (t) => tid(t.DLVid1) }, { key: 'Project', label: 'PROJECT', mono: true }, { key: 'Title1', label: 'TITLE' },
    { label: 'TECHNICAL', render: (t) => (Number(t.Technical1) ? 'SOFTWARE QA' : '—') }, { label: 'SUBMITTED', render: (t) => fmt.ago(t.Submitted1) }], w.needReviewer, { onRow: (t) => { location.hash = '#/qa/' + t.DLVid1; }, empty: 'EVERY TASK HAS A REVIEWER' })));
  if (w.timesheets !== undefined) b.push(card('TIMESHEETS TO APPROVE', h('div', {}, h('div', { class: 'big mono' }, String(w.timesheets)), h('a', { href: '#/timesheets/approvals' }, 'OPEN APPROVALS →'))));
  if (w.toClient) b.push(card('QA PASSED // SEND TO THE CLIENT PORTAL', simpleTable([{ label: 'TASK', render: (t) => tid(t.DLVid1) }, { key: 'Company1', label: 'CLIENT' }, { key: 'Title1', label: 'TITLE' }],
    w.toClient, { onRow: () => { location.hash = '#/acceptance'; }, empty: 'NOTHING WAITING TO SEND' })));
  if (w.reports) b.push(card('CLIENT REPORTS NEEDING ME', simpleTable([{ label: 'REP', render: (r) => h('span', { class: 'mono' }, 'REP-' + r.REPid1) }, { key: 'Project', label: 'PROJECT', mono: true }, { key: 'Type1', label: 'TYPE' },
    { label: 'PERIOD END', render: (r) => fmt.date(r.To1) }, { label: 'STATUS', render: (r) => h('span', {}, chip(r.Status1), r.QaResult1 ? chip(r.QaResult1) : null) }], w.reports, { onRow: (r) => { location.hash = '#/reports/' + r.REPid1; }, empty: 'NO REPORTS WAITING ON YOU' })));
  if (w.intake?.length) b.push(card('READY TO ACTIVATE (CFO AUTHORIZED)', simpleTable([{ key: 'No1', label: 'CONTRACT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { label: 'SIGNED', render: (c) => fmt.date(c.Signed1) }],
    w.intake, { onRow: () => { location.hash = '#/onboarding'; } })));
  if (w.staleHealth?.length) b.push(card('WEEKLY HEALTH NOT UPDATED (7+ DAYS)', simpleTable([{ key: 'Code1', label: 'PROJECT', mono: true }, { label: 'HEALTH', render: (p) => ragFlag(p.Health1) }, { label: 'LAST', render: (p) => fmt.date(p.lastHealth) }],
    w.staleHealth, { onRow: (p) => { location.hash = '#/projects/' + p.PRJid1; } })));
  if (b.length) el.append(h('div', { class: 'grid g2' }, b));
}

async function weekly(el) {
  const dateIn = h('input', { type: 'date', 'aria-label': 'Week containing', value: new Date().toISOString().slice(0, 10) });
  const box = h('div', { class: 'stack' });
  const load = async () => {
    box.replaceChildren(h('div', { class: 'muted mono' }, 'LOADING…'));
    const w = await get('overview', 'weekly', { date: dateIn.value });
    const cv = h('canvas', { height: 110, 'aria-label': 'Tasks completed and on time, 8 weeks' });
    box.replaceChildren(
      h('div', { class: 'print-only mono small' }, `KAM TEAM // WEEKLY DEPARTMENTAL REVIEW // ${w.from} TO ${w.to} // INTERNAL`),
      h('h2', {}, `Week ${w.from} → ${w.to}`),
      h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['DIVISION', 'COMPLETED', 'ON TIME', 'QA FIRST-PASS', 'DEFECTS (C / MJ / MN / OBS)', 'UTILIZATION', 'OPEN', 'OVERDUE', 'BLOCKED'].map((x) => h('th', {}, x)))),
        h('tbody', {}, w.divisions.map((x) => h('tr', {}, h('td', { class: 'mono' }, x.Division1), h('td', { class: 'num' }, x.completed), h('td', { class: 'num small' }, pct(x.onTime, x.completed)),
          h('td', { class: 'num small' }, pct(x.firstPass, x.firstOf)),
          h('td', { class: 'mono' }, ['Critical', 'Major', 'Minor', 'Observation'].map((s) => x.defects[s] || 0).join(' / ')),
          h('td', {}, x.utilization !== null ? ragFlag(x.band, x.utilization + '%') : '—', h('div', { class: 'small muted' }, `${x.loggedH} / ${x.availableH} H · ${x.staff} STAFF`)),
          h('td', { class: 'num' }, x.open), h('td', { class: 'num' }, x.overdue ? flag('R', x.overdue) : '0'), h('td', { class: 'num' }, x.blocked)))))),
      card('COMPLETED VS ON TIME // 8 WEEKS', cv),
      h('div', { class: 'small muted' }, `TICKETS THIS WEEK: ${w.tickets.opened} OPENED · ${w.tickets.resolved} RESOLVED. Utilization = logged time / available hours (approved leave deducted). Bands: green 70-85%, amber 60-69.9% or 85.1-90%, red below 60% or above 90%.`));
    setTimeout(() => chart(cv, { type: 'bar', data: { labels: w.trend.map((t) => t.week), datasets: [
      { label: 'Completed', data: w.trend.map((t) => t.completed), backgroundColor: PALETTE.stone },
      { label: 'On time', data: w.trend.map((t) => t.onTime), backgroundColor: PALETTE.ink }] }, options: { plugins: { legend: { position: 'bottom' } }, scales: { x: { grid: { display: false } } } } }), 0);
  };
  dateIn.addEventListener('change', load);
  el.append(h('div', { class: 'row no-print' }, h('label', {}, 'WEEK CONTAINING ', dateIn), h('button', { class: 'sm primary', on: { click: () => window.print() } }, 'PRINT WEEKLY REVIEW →')), box);
  await load();
}

async function monthly(el) {
  const per = app.period;
  el.append(h('p', { class: 'muted small' }, `PERIOD ${per} (change it in the top bar). The four COO reports compare the computed KPIs with the CEO's targets; every red item is listed under EXCEPTIONS.`));
  await monthlyReports(el, { cols: KPI_COLS, groups: GROUPS });
  const m = await get('overview', 'monthly', { period: per });
  el.append(card('COO ACCOUNTABILITY MEASURES', simpleTable([{ key: 'label', label: 'MEASURE' }, { label: 'RESULT', render: (x) => pct(x.num, x.den) }, { label: 'RAG', render: (x) => ragFlag(x.rag) }], m.accountability)));
  el.append(card('OPERATIONAL EXCEPTIONS', m.exceptions.length ? h('ul', {}, m.exceptions.map((x) => h('li', {}, h('span', { class: 'chip r' }, '■ ' + x.kind), ' ', h('a', { href: x.ref }, x.text)))) : h('div', { class: 'empty' }, 'NO OPEN ITEMS // QUEUE CLEAR')));
}
