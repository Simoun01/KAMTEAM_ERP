// CTO 00 // OVERVIEW: DAILY security pulse, WEEKLY CTO security report (printable), MONTHLY (four reports + exceptions).
import { h, fmt, chip, card, stat, simpleTable, pageHead, tabset, countdown, empty } from '../../shared/ui/ui.js';
import { get, byMonth } from '../../shared/ui/core.js';
import { myQueue } from '../../shared/ui/panels.js';
import { monthlyReports } from '../../shared/ui/kpi.js';
import { sevChip } from './lib.js';
import { securityStream } from '../../shared/ui/security-stream.js';

export const KPI_COLS = [
  { key: 'AvailabilityPct1', label: 'Availability', dir: 'up', unit: '%', dec: 3 },
  { key: 'CriticalIncidents1', label: 'S1 incidents', dir: 'down', auto: true, unit: '#' },
  { key: 'MTTRMinutes1', label: 'MTTR (minutes)', dir: 'down', auto: true, unit: '#' },
  { key: 'SprintVelocity1', label: 'Sprint velocity', dir: 'up', unit: '#' },
  { key: 'OnTimeFeaturePct1', label: 'On-time P05/P06 tasks', dir: 'up', auto: true, unit: '%' },
  { key: 'TechDebtRatioPct1', label: 'Tech debt ratio', dir: 'down', unit: '%' },
  { key: 'OpenCritVulns1', label: 'Open critical vulns', dir: 'down', auto: true, unit: '#' },
  { key: 'AuditPassPct1', label: 'Controls passing', dir: 'up', auto: true, unit: '%' },
  { key: 'ComplianceStats1', label: 'Compliance status', auto: true, unit: 'str' },
  { key: 'CloudSpend1', label: 'Cloud & tools spend', dir: 'down', unit: '$' },
  { key: 'CloudBudgetVarPct1', label: 'Cloud budget variance', dir: 'down', unit: '%' },
  { key: 'CostPerUser1', label: 'Cost per user', dir: 'down', unit: '$' },
  { key: 'AIComputeSpend1', label: 'AI compute spend', dir: 'down', unit: '$' },
];
const GROUPS = [
  { title: 'RELIABILITY', keys: ['AvailabilityPct1', 'CriticalIncidents1', 'MTTRMinutes1'] },
  { title: 'DELIVERY (P05/P06 BUILDS)', keys: ['SprintVelocity1', 'OnTimeFeaturePct1', 'TechDebtRatioPct1'] },
  { title: 'SECURITY & COMPLIANCE', keys: ['OpenCritVulns1', 'AuditPassPct1', 'ComplianceStats1'] },
  { title: 'TECH COST', keys: ['CloudSpend1', 'CloudBudgetVarPct1', 'CostPerUser1', 'AIComputeSpend1'] },
];

export async function overview(el) {
  el.append(pageHead('CTO // 00 // OVERVIEW', 'System', 'control', [h('button', { class: 'sm no-print', on: { click: () => window.print() } }, 'PRINT →')]));
  el.append(tabset([
    { id: 'daily', label: 'DAILY', render: daily },
    { id: 'weekly', label: 'WEEKLY // SECURITY REPORT', render: weekly },
    { id: 'monthly', label: 'MONTHLY', render: byMonth((x) => monthlyReports(x, { cols: KPI_COLS, groups: GROUPS })) },
    { id: 'security', label: 'SECURITY REPORTS', render: async (x) => { const c = await securityStream(); if (c) x.append(c); } },
  ]));
}

async function daily(el) {
  const d = await get('overview', 'daily');
  const running = d.incidents.filter((i) => !['Resolved', 'Closed'].includes(i.Status1));
  el.append(h('div', { class: 'grid g4' },
    stat(d.loginFails, 'FAILED LOGINS / MFA // 24 H', { key: d.loginFails >= 5, sub: d.loginFailTop.map((x) => `${x.Ip1}: ${x.n}`).join(' · ') }),
    stat(d.locked.length, 'LOCKED USERS'),
    stat(d.noMfa.length, 'STAFF WITHOUT MFA', { key: d.noMfa.length > 0 }),
    stat(running.length, 'INCIDENTS WITH RUNNING TIMERS', { key: running.some((i) => i.timers?.late) }),
    stat(d.openTasks.length, 'OPEN SECURITY / ACCESS TASKS', { sub: `${d.openTasks.filter((t) => Number(t.late)).length} LATE` }),
    stat(d.down.length, 'SYSTEMS DOWN / DEGRADED', { key: d.down.some((s) => s.Status1 === 'Down') }),
    stat(d.failedBackups.length, 'FAILED BACKUPS / TESTS // 7 D', { key: d.failedBackups.length > 0 }),
    stat(d.maintDue.length, 'MAINTENANCE DUE OR OVERDUE')));
  const q = h('div'); await myQueue(q, {
    SECURITY: () => { location.hash = '#/incidents/intake'; }, ACCESS_GRANT: () => { location.hash = '#/users/tasks'; }, ACCESS_REVOKE: () => { location.hash = '#/users/tasks'; },
    ACCESS_REVIEW: () => { location.hash = '#/access/review'; }, SCOPE: () => { location.hash = '#/scope'; }, QA_EXCEPTION: () => { location.hash = '#/scope'; },
  });
  el.append(card('MY QUEUE', q));
  el.append(card('INCIDENTS // TIMERS', running.length ? simpleTable([
    { key: 'Code1', label: 'CODE', mono: true }, { label: 'SEV', render: (r) => sevChip(r.Severity1) }, { key: 'Title1', label: 'TITLE' }, { label: 'STATUS', render: (r) => chip(r.Status1) },
    { label: 'NEXT UPDATE', render: (r) => countdown(r.timers?.nextUpdateBy) }, { label: 'CONTAIN BY', render: (r) => (r.Contained1 ? chip('Contained') : countdown(r.timers?.containBy)) },
    { label: 'NPC 72 H', render: (r) => (r.timers?.npcBy && !r.NpcNotified1 ? countdown(r.timers.npcBy) : '—') },
  ], running, { onRow: (r) => { location.hash = '#/incidents/' + r.SECid1; } }) : empty('NO OPEN INCIDENTS')));
  el.append(h('div', { class: 'grid g2' },
    card('OPEN SECURITY / ACCESS TASKS', d.openTasks.length ? simpleTable([{ label: 'TASK', render: (t) => h('span', { class: 'chip ink' }, t.Type1) }, { key: 'Title1', label: 'TITLE' }, { label: 'DUE', render: (t) => countdown(t.Due1) }], d.openTasks) : empty()),
    card('STAFF WITHOUT MFA', d.noMfa.length ? simpleTable([{ key: 'Unamefull1', label: 'NAME' }, { key: 'Utype1', label: 'ROLE' }, { label: 'STATUS', render: (u) => chip(u.Ustats1) }], d.noMfa, { onRow: (u) => { location.hash = '#/users/' + u.Uid1; } }) : empty('ALL STAFF ENROLLED')),
    card('SYSTEMS DOWN / DEGRADED', d.down.length ? simpleTable([{ key: 'Name1', label: 'SYSTEM' }, { label: 'TIER', render: (s) => s.Tier1 ? 'TIER ' + s.Tier1 : '—' }, { label: 'STATUS', render: (s) => chip(s.Status1) }, { key: 'Rto1', label: 'RTO' }], d.down) : empty('ALL SYSTEMS UP')),
    card('MAINTENANCE DUE TODAY / OVERDUE', d.maintDue.length ? simpleTable([{ key: 'Type1', label: 'ACTIVITY' }, { label: 'DUE', render: (m) => h('span', { class: 'chip ' + (m.overdue ? 'r' : 'a') }, (m.overdue ? '■ OVERDUE ' : '▲ TODAY ') + m.due) }, { label: 'LAST', render: (m) => fmt.date(m.last) }, { label: 'LAST RESULT', render: (m) => chip(m.lastStatus) }], d.maintDue) : empty('NOTHING DUE TODAY')),
    card('FAILED BACKUPS / TESTS // 7 D', d.failedBackups.length ? simpleTable([{ key: 'Type1', label: 'TYPE' }, { key: 'Title1', label: 'WHAT' }, { label: 'WHEN', render: (r) => fmt.dt(r.Opened1) }], d.failedBackups) : empty('NO FAILURES'))));
}

async function weekly(el) {
  const dateIn = h('input', { type: 'date', 'aria-label': 'Week containing', value: new Date().toISOString().slice(0, 10) });
  const box = h('div', { class: 'stack' });
  const load = async () => {
    box.replaceChildren(h('div', { class: 'muted mono' }, 'LOADING…'));
    const w = await get('overview', 'weekly', { date: dateIn.value });
    const testsDue = w.tests.filter((t) => t.overdue);
    box.replaceChildren(
      h('div', { class: 'print-only mono small' }, `KAM TEAM // WEEKLY CTO SECURITY REPORT // ${w.from} TO ${w.to} // CONFIDENTIAL`),
      h('h2', {}, `WEEK ${w.from} → ${w.to}`),
      card('INCIDENTS BY SEVERITY', simpleTable([{ label: 'SEVERITY', render: (r) => sevChip(r.Severity1) }, { key: 'opened', label: 'OPENED', num: true }, { key: 'closed', label: 'RESOLVED', num: true }, { key: 'stillOpen', label: 'STILL OPEN', num: true }], w.incidentsBySeverity, { empty: 'NO INCIDENTS' }),
        w.incidents.length ? simpleTable([{ key: 'Code1', label: 'CODE', mono: true }, { label: 'SEV', render: (r) => sevChip(r.Severity1) }, { key: 'Type1', label: 'TYPE' }, { key: 'Title1', label: 'TITLE' }, { label: 'STATUS', render: (r) => chip(r.Status1) }, { label: 'OPENED', render: (r) => fmt.dt(r.Opened1) }, { label: 'RESOLVED', render: (r) => fmt.dt(r.Resolved1) }], w.incidents) : null),
      h('div', { class: 'grid g2' },
        card('VULNERABILITIES (OPEN OR FIXED THIS WEEK)', simpleTable([{ label: 'SEVERITY', render: (r) => sevChip(r.Severity1) }, { label: 'STATUS', render: (r) => chip(r.Status1) }, { key: 'n', label: 'COUNT', num: true }], w.vulns, { empty: 'NONE' })),
        card('BACKUP JOB CHECKS', simpleTable([{ label: 'WHEN', render: (r) => fmt.dt(r.Opened1) }, { key: 'Title1', label: 'CHECK' }, { label: 'RESULT', render: (r) => chip(r.Status1) }], w.backups, { empty: '■ NO BACKUP CHECK LOGGED THIS WEEK' })),
        card('TESTS DONE VS DUE', simpleTable([{ key: 'Type1', label: 'ACTIVITY' }, { label: 'EVERY', render: (t) => t.everyDays + ' D' }, { label: 'LAST OK', render: (t) => fmt.date(t.lastOk) }, { label: 'NEXT DUE', render: (t) => h('span', { class: 'chip ' + (t.overdue ? 'r' : 'g') }, (t.overdue ? '■ ' : '● ') + t.due) }], w.tests),
          testsDue.length ? h('div', { class: 'banner red' }, `${testsDue.length} TEST(S) OVERDUE`) : null),
        card('ACCESS CHANGES', simpleTable([{ key: 'Action1', label: 'AUDIT ACTION' }, { key: 'n', label: 'COUNT', num: true }], w.accessChanges, { empty: 'NO ACCESS CHANGES' }),
          simpleTable([{ key: 'Type1', label: 'TASK' }, { label: 'STATUS', render: (r) => chip(r.Status1) }, { key: 'n', label: 'COUNT', num: true }, { key: 'late', label: 'LATE', num: true }], w.accessTasks, { empty: 'NO JOINER / LEAVER TASKS' })),
        card('POLICY EXCEPTIONS (OPEN)', simpleTable([{ key: 'Code1', label: 'CODE', mono: true }, { key: 'Title1', label: 'EXCEPTION' }, { label: 'RISK', render: (r) => chip(r.Severity1 === 'High' ? 'Critical' : r.Severity1) }, { label: 'ENDS', render: (r) => h('span', { class: 'chip ' + (Number(r.expired) ? 'r' : 'grey') }, (Number(r.expired) ? '■ EXPIRED ' : '') + (r.Due1 || '—')) }, { label: 'STATUS', render: (r) => chip(r.Status1) }], w.exceptions, { empty: 'NO OPEN EXCEPTIONS' })),
        card('SYSTEMS DOWN OR DEGRADED', simpleTable([{ key: 'Name1', label: 'SYSTEM' }, { label: 'TIER', render: (s) => s.Tier1 || '—' }, { label: 'STATUS', render: (s) => chip(s.Status1) }], w.systemsDown, { empty: 'ALL SYSTEMS UP' }))));
  };
  dateIn.addEventListener('change', load);
  el.append(h('div', { class: 'row no-print' }, h('label', { class: 'mono small' }, 'WEEK CONTAINING ', dateIn), h('button', { class: 'sm primary', on: { click: () => window.print() } }, 'PRINT REPORT →')), box);
  await load();
}
