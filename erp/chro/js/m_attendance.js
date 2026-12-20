// CHRO 02 // ATTENDANCE: daily board, records (HR records or corrects with a reason, never their own),
// monthly summary with the discrepancies HR fixes before payroll.
import { h, fmt, chip, card, stat, pageHead, tabset, dataTable, simpleTable, formModal, toast, empty, clear } from '../../shared/ui/ui.js';
import { app, get, post, rerender, byMonth } from '../../shared/ui/core.js';
import { ATT_STATUSES, DIVISIONS, RELIGION_HINT, hhmm, person, attChip, shift } from './lib.js';

export async function attendance(el) {
  el.append(pageHead('CHRO // 02 // ATTENDANCE', 'Daily', 'attendance'));
  el.append(h('div', { class: 'small muted' }, 'Times are Manila time. KAM works US business hours, so a shift that starts in the evening belongs to that work day until it ends the next morning.'));
  el.append(tabset([
    { id: 'board', label: 'DAILY BOARD', render: board },
    { id: 'records', label: 'RECORDS', render: records },
    { id: 'summary', label: 'MONTH SUMMARY', render: byMonth(summary) },
  ]));
}

async function board(el) {
  const dateIn = h('input', { type: 'date', 'aria-label': 'Work day' });
  const box = h('div', { class: 'stack' });
  const load = async () => {
    const b = await get('attendance', 'board', dateIn.value ? { date: dateIn.value } : {});
    if (!dateIn.value) dateIn.value = b.date;
    const c = b.counts;
    const gaps = b.rows.filter((r) => r.shown === 'Not clocked in' && !r.pending);
    clear(box, h('div', { class: 'grid g4' }, stat(c.Present + c.Late + c['Half Day'], 'CLOCKED IN', { sub: `${c.Late} LATE · ${c['Half Day']} HALF DAY` }), stat(gaps.length, 'SHIFT STARTED, NOT CLOCKED IN', { key: gaps.length > 0 }),
        stat(c.Leave, 'ON LEAVE'), stat(c.Absent, 'ABSENT', { key: c.Absent > 0 })),
      !b.weekday ? h('div', { class: 'banner' }, 'WEEKEND // REST DAY UNLESS RECORDED OTHERWISE') : null,
      simpleTable([
        { label: 'PERSON', render: person }, { key: 'Division1', label: 'DIV' }, { label: 'SHIFT', render: shift },
        { label: 'STATUS', render: (r) => (r.pending ? h('span', { class: 'chip grey' }, 'SHIFT NOT STARTED') : attChip(r.shown)) },
        { label: 'IN', render: (r) => fmt.dt(r.In1) }, { label: 'OUT', render: (r) => fmt.dt(r.Out1) }, { label: 'HOURS', num: true, render: (r) => (r.Hours1 === null ? '—' : fmt.num(r.Hours1, 2)) },
        { label: 'LATE', num: true, render: (r) => r.LateMin1 || '—' }, { label: 'NOTE', render: (r) => r.Notes1 || (r.LeaveType ? r.LeaveType + ' leave' : '') },
        app.can('chro.attendance.manage') ? { label: '', render: (r) => (r.ATTid1
          ? h('button', { class: 'sm', on: { click: (ev) => { ev.stopPropagation(); correct(r); } } }, 'CORRECT →')
          : !r.pending && !r.LeaveType ? h('button', { class: 'sm', on: { click: (ev) => { ev.stopPropagation(); record({ ...r, Work1: b.date }); } } }, 'RECORD →') : null) } : null,
      ].filter(Boolean), b.rows, { empty: 'NOBODY SCHEDULED' }));
  };
  dateIn.addEventListener('change', load);
  el.append(h('div', { class: 'row no-print' }, h('label', { class: 'mono small' }, 'WORK DAY ', dateIn)), box);
  await load();
}

function records(el) {
  el.append(dataTable({
    columns: [
      { label: 'DAY', sort: 'work', render: (r) => fmt.date(r.Work1) }, { key: 'Unamefull1', label: 'PERSON', sort: 'name' }, { key: 'Code1', label: 'CODE', mono: true }, { key: 'Division1', label: 'DIV' },
      { label: 'IN', render: (r) => fmt.dt(r.In1) }, { label: 'OUT', render: (r) => fmt.dt(r.Out1) }, { label: 'HOURS', num: true, render: (r) => fmt.num(r.Hours1, 2) },
      { label: 'STATUS', sort: 'status', render: (r) => attChip(r.Status1) }, { key: 'LateMin1', label: 'LATE', num: true, sort: 'late' }, { key: 'Notes1', label: 'NOTE' }, { key: 'RecordedBy', label: 'RECORDED BY' },
    ],
    filters: [{ name: 'Status1', label: 'STATUS', options: ATT_STATUSES }],
    toolbar: [app.can('chro.attendance.manage') ? h('button', { class: 'sm primary', on: { click: () => record({}) } }, 'RECORD A DAY →') : null],
    load: (p) => get('attendance', 'list', p),
    onRow: app.can('chro.attendance.manage') ? (r) => correct(r) : null,
  }));
}

async function record(r) {
  const people = r.EMPid1 ? null : (await get('employees', 'pick').catch(() => [])).map((e) => ({ value: e.EMPid1, label: `${e.Unamefull1} · ${e.Code1}` }));
  const res = await formModal({
    title: r.EMPid1 ? `RECORD // ${r.Unamefull1} // ${r.Work1}` : 'RECORD A DAY', submitLabel: 'RECORD →',
    intro: 'For a day nobody clocked: absence, rest day, holiday or a shift with times. Leave is recorded by approving a leave request (03 // LEAVE). You cannot record your own attendance.',
    fields: [
      r.EMPid1 ? null : { name: 'EMPid1', label: 'Employee', type: 'select', required: true, options: people },
      { name: 'Work1', label: 'Work day', type: 'date', required: true, value: r.Work1 || '' },
      { name: 'Status1', label: 'Status', type: 'select', required: true, options: ATT_STATUSES.filter((s) => s !== 'Leave') },
      { name: 'In1', label: 'In (if worked)', type: 'datetime-local' }, { name: 'Out1', label: 'Out (if worked)', type: 'datetime-local' },
      { name: 'LateMin1', label: 'Late minutes', type: 'number', min: 0 },
      { name: 'Notes1', label: 'Reason / source (e.g. "Clock failed; confirmed by manager on chat")', type: 'text', required: true, hint: RELIGION_HINT },
    ],
    onSubmit: (v) => post('attendance', 'record', { ...v, EMPid1: r.EMPid1 || v.EMPid1, In1: v.In1 ? v.In1.replace('T', ' ') + ':00' : null, Out1: v.Out1 ? v.Out1.replace('T', ' ') + ':00' : null, LateMin1: v.LateMin1 || null }),
  });
  if (res) { toast('RECORDED'); rerender(); }
}

async function correct(r) {
  const loc = (v) => (v ? String(v).slice(0, 16).replace(' ', 'T') : '');
  const res = await formModal({
    title: `CORRECT // ${r.Unamefull1} // ${r.Work1}`, submitLabel: 'SAVE CORRECTION →',
    intro: 'The before and after values and your reason go to the audit log; the record is marked CORRECTED. Nobody corrects their own attendance.',
    fields: [
      { name: 'Status1', label: 'Status', type: 'select', required: true, options: ATT_STATUSES.filter((s) => s !== 'Leave'), value: r.Status1 },
      { name: 'In1', label: 'In', type: 'datetime-local', value: loc(r.In1) }, { name: 'Out1', label: 'Out', type: 'datetime-local', value: loc(r.Out1) },
      { name: 'LateMin1', label: 'Late minutes', type: 'number', min: 0, value: r.LateMin1 ?? '' },
      { name: 'Note1', label: 'Reason for the correction', type: 'text', required: true, hint: RELIGION_HINT },
    ],
    onSubmit: (v) => post('attendance', 'correct', { id: r.ATTid1, ...v, In1: v.In1 ? v.In1.replace('T', ' ') + ':00' : null, Out1: v.Out1 ? v.Out1.replace('T', ' ') + ':00' : null, LateMin1: v.LateMin1 === '' ? null : v.LateMin1 }),
  });
  if (res) { toast('CORRECTED'); rerender(); }
}

async function summary(el) {
  const s = await get('attendance', 'summary', { period: app.period });
  const div = h('select', { 'aria-label': 'Division' }, h('option', { value: '' }, 'DIVISION: ALL'), DIVISIONS.map((d) => h('option', { value: d }, d)));
  const onlyGaps = h('input', { type: 'checkbox', id: 'att-gaps' });
  const box = h('div');
  const draw = () => {
    const rows = s.rows.filter((r) => (!div.value || r.Division1 === div.value) && (!onlyGaps.checked || r.missing.length || r.noClockOut.length));
    box.replaceChildren(simpleTable([
      { label: 'PERSON', render: person }, { key: 'Division1', label: 'DIV' }, { key: 'scheduled', label: 'SCHED.', num: true }, { key: 'present', label: 'PRESENT', num: true },
      { key: 'late', label: 'LATE', num: true }, { key: 'halfDay', label: 'HALF', num: true }, { key: 'absent', label: 'ABSENT', num: true }, { key: 'leave', label: 'LEAVE', num: true },
      { label: 'HOURS', num: true, render: (r) => fmt.num(r.hours, 2) }, { label: 'ATTEND.', render: (r) => (r.attendancePct === null ? 'N/A' : h('span', { class: 'chip ' + (Number(r.attendancePct) >= 95 ? 'g' : Number(r.attendancePct) >= 90 ? 'a' : 'r') }, r.attendancePct + '%')) },
      { label: 'TO FIX', render: (r) => [...r.missing.map((d) => h('span', { class: 'chip r', style: { marginRight: '3px' } }, '■ NO RECORD ' + d.slice(5))), ...r.noClockOut.map((d) => h('span', { class: 'chip a', style: { marginRight: '3px' } }, '▲ NO OUT ' + d.slice(5)))] },
    ], rows, { empty: 'NOTHING TO SHOW' }));
  };
  div.addEventListener('change', draw); onlyGaps.addEventListener('change', draw);
  const gaps = s.rows.reduce((a, r) => a + r.missing.length + r.noClockOut.length, 0);
  el.append(h('div', { class: 'grid g4' }, stat(s.rows.length, 'PEOPLE'), stat(gaps, 'DAYS TO FIX BEFORE PAYROLL', { key: gaps > 0 })),
    h('div', { class: 'row no-print' }, div, h('label', { class: 'check', for: 'att-gaps' }, onlyGaps, h('span', {}, 'ONLY PEOPLE WITH GAPS'))), box);
  draw();
}
