// CHRO 10 // PAYROLL INPUTS: HR verifies attendance and approved leave for the period, then SEND TO PAYROLL →
// creates a PAYROLL task to the CFO with the attendance summary file. No religious donations or unlawful deductions.
import { h, fmt, chip, card, stat, pageHead, simpleTable, formModal, toast, countdown, classBadge } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { withConfirm, person, flag, RELIGION_HINT } from './lib.js';

export async function payroll(el) {
  const s = await get('payroll', 'summary', { period: app.period });
  const sent = s.task && ['Open', 'Done'].includes(s.task.Status1);
  el.append(pageHead(`CHRO // 10 // PAYROLL INPUTS // ${s.period}`, 'Payroll', 'inputs', [
    !sent ? h('button', { class: 'primary', on: { click: () => send(s) } }, 'SEND TO PAYROLL →') : null]));
  el.append(h('div', { class: 'row' }, classBadge('Confidential'), h('span', { class: 'small muted' }, 'Inputs only: the CFO processes and authorizes payroll. No religious donations or unlawful deductions are ever an input. Pick the period in the top bar.')));
  if (s.task) el.append(h('div', { class: 'banner' + (s.task.Status1 === 'Done' ? '' : ' warn') }, `TSK-${s.task.TSKid1} // ${s.task.Title1} // ${s.task.Status1.toUpperCase()}${s.task.Status1 === 'Open' ? ' WITH THE CFO' : ''} // A CORRECTION IS A NEW NOTE TO THE CFO`));
  const ot = s.rows.filter((r) => r.otWeeks.length);
  el.append(h('div', { class: 'grid g4' },
    stat(s.rows.length, 'PEOPLE', { sub: `${s.from} → ${s.to}` }), stat(s.discrepancies, 'PEOPLE WITH DAYS TO FIX', { key: s.discrepancies > 0, sub: 'No record or no clock-out: fix in 02 // ATTENDANCE' }),
    stat(s.pendingLeave.length, 'LEAVE NOT YET DECIDED', { key: s.pendingLeave.length > 0 }), stat(ot.length, `OVERTIME WEEKS > ${s.overtimeLimit} H`, { key: ot.length > 0 })));
  el.append(h('div', { class: 'grid g2' },
    card('JOINERS IN THE PERIOD', simpleTable([{ label: 'PERSON', render: person }, { key: 'Title1', label: 'POSITION' }, { label: 'START', render: (r) => fmt.date(r.Start1) }], s.joiners, { empty: 'NO JOINERS' })),
    card('LEAVERS IN THE PERIOD', simpleTable([{ label: 'PERSON', render: person }, { key: 'Title1', label: 'POSITION' }, { label: 'LAST DAY', render: (r) => fmt.date(r.Exit1) }, { key: 'ExitReason1', label: 'REASON' }], s.leavers, { empty: 'NO LEAVERS' })),
    s.pendingLeave.length ? card('LEAVE WAITING FOR A DECISION', simpleTable([{ label: 'PERSON', render: person }, { key: 'Type1', label: 'TYPE' }, { label: 'FROM', render: (r) => fmt.date(r.Start1) }, { label: 'TO', render: (r) => fmt.date(r.End1) }], s.pendingLeave, { onRow: () => { location.hash = '#/leave'; } })) : null));
  el.append(card('ATTENDANCE SUMMARY', simpleTable([
    { label: 'PERSON', render: person }, { key: 'Division1', label: 'DIV' }, { key: 'Type1', label: 'TYPE' }, { key: 'scheduled', label: 'SCHED.', num: true }, { key: 'present', label: 'PRES.', num: true },
    { key: 'late', label: 'LATE', num: true }, { key: 'lateMin', label: 'MIN', num: true }, { key: 'halfDay', label: 'HALF', num: true }, { key: 'absent', label: 'ABS.', num: true },
    { key: 'leave', label: 'LEAVE', num: true }, { key: 'unpaidLeave', label: 'UNPAID', num: true }, { label: 'HOURS', num: true, render: (r) => fmt.num(r.hours, 2) },
    { label: 'OVERTIME', render: (r) => r.otWeeks.map((w) => flag('A', `${w.week}: ${w.hours} H`)) },
    { label: 'TO FIX', render: (r) => (r.missing.length || r.noClockOut.length ? flag('R', `${r.missing.length + r.noClockOut.length} DAY(S)`) : chip('Verified')) },
  ], s.rows)));
}

async function send(s) {
  const v = await formModal({ title: `SEND PAYROLL INPUTS // ${s.period}`, submitLabel: 'CONTINUE →',
    intro: 'Writes the attendance summary file (Confidential) and creates a PAYROLL task for the CFO. Possible once the month is over or within its last 5 days.',
    fields: [{ name: 'Note1', label: 'Note for the CFO (optional: adjustments, joiners pro-rated, final pay)', type: 'textarea', hint: 'No religious donations or unlawful deductions. ' + RELIGION_HINT }] });
  if (!v) return;
  await withConfirm('payroll', 'send', { Period1: s.period, Note1: v.Note1 || undefined }, { title: 'SEND ANYWAY?', msg: 'SENT TO THE CFO' });
}
