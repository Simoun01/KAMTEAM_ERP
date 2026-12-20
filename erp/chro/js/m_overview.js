// CHRO 00 // OVERVIEW: DAILY people pulse, WEEKLY people report (printable), MONTHLY (KPI reports).
import { h, fmt, chip, card, stat, simpleTable, pageHead, tabset, countdown, empty } from '../../shared/ui/ui.js';
import { app, get, byMonth } from '../../shared/ui/core.js';
import { myQueue } from '../../shared/ui/panels.js';
import { monthlyReports } from '../../shared/ui/kpi.js';
import { person, attChip, hhmm, flag } from './lib.js';
import { securityStream } from '../../shared/ui/security-stream.js';

export const KPI_COLS = [
  { key: 'ActualHeadcount1', label: 'Actual headcount', dir: 'up', auto: true, unit: '#' },
  { key: 'PlannedHeadcount1', label: 'Planned headcount', dir: 'up', auto: true, unit: '#' },
  { key: 'TimeToFillDays1', label: 'Time to fill', dir: 'down', auto: true, unit: 'd' },
  { key: 'OfferAcceptPct1', label: 'Offer acceptance', dir: 'up', auto: true, unit: '%' },
  { key: 'RegretTurnoverPct1', label: 'Regrettable turnover', dir: 'down', auto: true, unit: '%' },
  { key: 'Attrition90DayPct1', label: '90-day attrition', dir: 'down', auto: true, unit: '%' },
  { key: 'DeptTurnoverPct1', label: 'Highest division turnover', dir: 'down', auto: true, unit: '%' },
  { key: 'RevPerEmployee1', label: 'Revenue per employee', dir: 'up', auto: true, unit: '$' },
  { key: 'PayrollToRevPct1', label: 'Payroll to revenue', dir: 'down', auto: true, unit: '%' },
  { key: 'OvertimeAlertCnt1', label: 'Overtime alerts', dir: 'down', auto: true, unit: '#' },
  { key: 'ENPSScore1', label: 'eNPS', dir: 'up', auto: true, unit: '#' },
  { key: 'SuccessionCovPct1', label: 'Succession coverage', dir: 'up', auto: true, unit: '%' },
  { key: 'AttendancePct1', label: 'Attendance', dir: 'up', auto: true, unit: '%' },
];
const GROUPS = [
  { title: 'HEADCOUNT & HIRING', keys: ['ActualHeadcount1', 'PlannedHeadcount1', 'TimeToFillDays1', 'OfferAcceptPct1'] },
  { title: 'RETENTION', keys: ['RegretTurnoverPct1', 'Attrition90DayPct1', 'DeptTurnoverPct1', 'SuccessionCovPct1'] },
  { title: 'PEOPLE COST', keys: ['RevPerEmployee1', 'PayrollToRevPct1', 'OvertimeAlertCnt1'] },
  { title: 'ENGAGEMENT & ATTENDANCE', keys: ['ENPSScore1', 'AttendancePct1'] },
];

export const QUEUE_HANDLERS = {
  WORKFORCE: (t) => { location.hash = '#/workforce/' + t.TSKid1; },
  ONBOARD: (t) => { location.hash = '#/onboarding/' + String(t.Ref1).split(':')[1]; },
  OFFBOARD: (t) => { location.hash = '#/onboarding/' + String(t.Ref1).split(':')[1]; },
  COE: () => { location.hash = '#/separation/coe'; },
};

export async function overview(el) {
  el.append(pageHead('CHRO // 00 // OVERVIEW', 'People', 'desk', [h('button', { class: 'sm no-print', on: { click: () => window.print() } }, 'PRINT →')]));
  el.append(tabset([
    { id: 'daily', label: 'DAILY', render: daily },
    { id: 'weekly', label: 'WEEKLY // PEOPLE REPORT', render: weekly },
    app.can('chro.kpi.view') ? { id: 'monthly', label: 'MONTHLY', render: byMonth((x) => monthlyReports(x, { cols: KPI_COLS, groups: GROUPS })) } : null,
    { id: 'security', label: 'SECURITY REPORTS', render: async (x) => { const c = await securityStream(); if (c) x.append(c); } },
  ]));
}

async function daily(el) {
  const d = await get('overview', 'daily');
  d.probation ||= []; d.caseDeadlines ||= []; d.onboardingDue ||= []; d.expiring ||= 0;
  const a = d.attendance || {};
  el.append(h('div', { class: 'mono small muted' }, `WORK DAY ${d.date} // US-HOURS SHIFTS RUN PAST MIDNIGHT MANILA TIME`));
  el.append(h('div', { class: 'grid g4' },
    stat((a.Present || 0) + (a.Late || 0) + (a['Half Day'] || 0), 'CLOCKED IN', { sub: `${a.Late || 0} LATE · ${a['Half Day'] || 0} HALF DAY` }),
    stat(d.notClockedIn.length, 'SHIFT STARTED // NOT CLOCKED IN', { key: d.notClockedIn.length > 0 }),
    stat((a.Leave || 0), 'ON LEAVE TODAY', { sub: `${d.leavePending} REQUEST(S) WAITING` }),
    app.can('chro.onboarding.view') ? stat(d.onboardingDue.filter((t) => Number(t.late)).length, 'ONBOARDING ITEMS LATE', { key: d.onboardingDue.some((t) => Number(t.late)), sub: `${d.onboardingDue.length} DUE` }) : null,
    app.can('chro.employees.view') ? stat(d.probation.length, 'PROBATION ENDS ≤ 30 D', { key: d.probation.length > 0 }) : null,
    app.can('chro.employees.view') ? stat(d.expiring, 'DOCUMENTS EXPIRING ≤ 30 D', { key: d.expiring > 0 }) : null,
    app.can('chro.cases.view') ? stat(d.caseDeadlines.length, 'CASE DEADLINES ≤ 7 D', { key: d.caseDeadlines.length > 0 }) : null));
  const q = h('div'); await myQueue(q, QUEUE_HANDLERS);
  el.append(card('MY QUEUE', q));
  el.append(h('div', { class: 'grid g2' },
    card('SHIFT STARTED // NOT CLOCKED IN', d.notClockedIn.length ? simpleTable([{ label: 'PERSON', render: person }, { key: 'Division1', label: 'DIVISION' }, { label: 'SHIFT', render: (r) => hhmm(r.ShiftStart1) }], d.notClockedIn,
      { onRow: () => { location.hash = '#/attendance'; } }) : empty('EVERYONE ON SHIFT HAS CLOCKED IN')),
    card('LATE TODAY', d.late.length ? simpleTable([{ label: 'PERSON', render: person }, { label: 'IN', render: (r) => fmt.dt(r.In1) }, { key: 'LateMin1', label: 'MINUTES', num: true }], d.late) : empty('NOBODY LATE')),
    card('LEAVE STARTING TODAY', d.leaveStarting.length ? simpleTable([{ label: 'PERSON', render: person }, { key: 'Type1', label: 'TYPE' }, { label: 'FROM', render: (r) => fmt.date(r.Start1) }, { label: 'TO', render: (r) => fmt.date(r.End1) }], d.leaveStarting) : empty('NO LEAVE STARTING')),
    !app.can('chro.onboarding.view') ? null : card('ONBOARDING / OFFBOARDING ITEMS DUE', d.onboardingDue.length ? simpleTable([{ label: 'TASK', render: (t) => h('span', { class: 'chip ink' }, t.Type1) }, { key: 'Title1', label: 'ITEM' }, { key: 'AssignType1', label: 'OWNER' }, { label: 'DUE', render: (t) => countdown(t.Due1) }], d.onboardingDue,
      { onRow: (t) => QUEUE_HANDLERS.ONBOARD(t) }) : empty()),
    !app.can('chro.employees.view') ? null : card('PROBATION ENDING ≤ 30 DAYS', d.probation.length ? simpleTable([{ label: 'PERSON', render: person }, { key: 'Title1', label: 'POSITION' }, { label: 'ENDS', render: (r) => fmt.date(r.Probation1) }], d.probation,
      { onRow: (r) => { location.hash = '#/employees/' + r.EMPid1; } }) : empty('NO PROBATION ENDING')),
    app.can('chro.cases.view') ? card('CASE DEADLINES ≤ 7 DAYS', d.caseDeadlines.length ? simpleTable([{ label: 'CASE', render: (c) => h('span', { class: 'mono' }, 'CASE-' + c.CASid1) }, { key: 'Type1', label: 'TYPE' }, { label: 'STATUS', render: (c) => chip(c.Status1) }, { label: 'DEADLINE', render: (c) => (c.Status1 === 'Notice Served' ? 'RESPONSE DUE ' + fmt.date(c.Response1) : 'HEARING ' + fmt.date(c.Hearing1)) }], d.caseDeadlines,
      { onRow: (c) => { location.hash = '#/cases/' + c.CASid1; } }) : empty('NO CASE DEADLINES')) : null));
}

async function weekly(el) {
  const dateIn = h('input', { type: 'date', 'aria-label': 'Week containing', value: new Date().toISOString().slice(0, 10) });
  const box = h('div', { class: 'stack' });
  const load = async () => {
    box.replaceChildren(h('div', { class: 'muted mono' }, 'LOADING…'));
    const w = await get('overview', 'weekly', { date: dateIn.value });
    const b = w.bands;
    const band = (p) => (p === null || p === undefined ? chip(null) : p > b.amberHigh || p < b.amberLow ? flag('R', p + '%') : p >= b.greenMin && p <= b.greenMax ? flag('G', p + '%') : flag('A', p + '%'));
    const att = w.attendance;
    box.replaceChildren(
      h('div', { class: 'print-only mono small' }, `KAM TEAM // WEEKLY PEOPLE REPORT // ${w.from} TO ${w.to} // CONFIDENTIAL`),
      h('h2', {}, `WEEK ${w.from} → ${w.to}`),
      card('UTILIZATION BY DIVISION', h('div', { class: 'small muted' }, `● ${b.greenMin}–${b.greenMax}% healthy · ▲ outside it · ■ under ${b.amberLow}% or over ${b.amberHigh}% (over ${b.amberHigh}% for ${b.hiringWeeks} weeks = hiring signal)`),
        simpleTable([{ key: 'Division1', label: 'DIVISION' }, { key: 'people', label: 'PEOPLE', num: true }, { label: 'CAPACITY H', num: true, render: (r) => fmt.num(r.capacity, 0) },
          { label: 'ALLOCATED H', num: true, render: (r) => fmt.num(r.planned, 0) }, { label: 'LOGGED H', num: true, render: (r) => fmt.num(r.logged, 0) }, { label: 'PLANNED %', render: (r) => band(r.plannedPct) }], w.utilization)),
      h('div', { class: 'grid g2' },
        card('ATTENDANCE THIS WEEK', h('div', { class: 'grid g4' }, stat(att.attendancePct === null ? 'N/A' : att.attendancePct + '%', 'ATTENDANCE'), stat(att.late, 'LATE DAYS', { sub: `${att.lateMin} MIN` }), stat(att.absent, 'ABSENT DAYS'), stat(att.missing, 'DAYS WITH NO RECORD', { key: att.missing > 0 })),
          simpleTable([{ label: 'PERSON', render: person }, { key: 'late', label: 'LATE', num: true }, { key: 'lateMin', label: 'MIN', num: true }, { key: 'absent', label: 'ABSENT', num: true }], w.topLate, { empty: 'NO LATENESS' })),
        card('OPEN WORKFORCE REQUESTS', simpleTable([{ label: 'TASK', render: (t) => h('span', { class: 'mono' }, 'TSK-' + t.TSKid1) }, { key: 'Title1', label: 'REQUEST' }, { label: 'DUE', render: (t) => countdown(t.Due1) }], w.workforce,
          { empty: 'NO OPEN REQUESTS', onRow: (t) => { location.hash = '#/workforce/' + t.TSKid1; } })),
        card('RECRUITMENT PIPELINE', simpleTable([{ key: 'Title1', label: 'ROLE' }, { key: 'Division1', label: 'DIV' }, { label: 'STATUS', render: (r) => chip(r.Status1) },
          ...['Applied', 'Screen', 'SkillsTest', 'Interview', 'Offer'].map((s) => ({ label: s === 'SkillsTest' ? 'TEST' : s.toUpperCase(), num: true, render: (r) => r[s] || 0 })),
          { label: 'DAYS OPEN', num: true, render: (r) => r.daysOpen ?? '—' }], w.pipeline, { empty: 'NO OPEN REQUISITIONS', onRow: (r) => { location.hash = '#/hiring/req/' + r.REQid1; } })),
        card('LEAVE NEXT WEEK', simpleTable([{ label: 'PERSON', render: person }, { key: 'Type1', label: 'TYPE' }, { label: 'FROM', render: (r) => fmt.date(r.Start1) }, { label: 'TO', render: (r) => fmt.date(r.End1) }], w.leaveNextWeek, { empty: 'NO LEAVE NEXT WEEK' })),
        card('JOINERS', simpleTable([{ label: 'PERSON', render: person }, { key: 'Title1', label: 'POSITION' }, { key: 'Division1', label: 'DIV' }, { label: 'STARTS', render: (r) => fmt.date(r.Start1) }], w.joiners, { empty: 'NO JOINERS' })),
        card('LEAVERS', simpleTable([{ label: 'PERSON', render: person }, { key: 'Title1', label: 'POSITION' }, { label: 'LAST DAY', render: (r) => fmt.date(r.Exit1) }, { key: 'ExitReason1', label: 'REASON' }], w.leavers, { empty: 'NO LEAVERS' }))));
  };
  dateIn.addEventListener('change', load);
  el.append(h('div', { class: 'row no-print' }, h('label', { class: 'mono small' }, 'WEEK CONTAINING ', dateIn), h('button', { class: 'sm primary', on: { click: () => window.print() } }, 'PRINT REPORT →')), box);
  await load();
}
