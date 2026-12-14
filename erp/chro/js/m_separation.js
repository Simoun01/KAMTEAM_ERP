// CHRO 09 // SEPARATION: start (offboarding checklist, ACCESS_REVOKE to the CTO, FINAL_PAY to the CFO),
// complete only after IT revoked access and the last day passed, exit interview, certificates of employment.
import { h, fmt, chip, card, pageHead, tabset, simpleTable, formModal, toast, countdown } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { act, withConfirm, withReason, EXIT_REASONS, RELIGION_HINT, person, flag } from './lib.js';

export async function separation(el, params) {
  el.append(pageHead('CHRO // 09 // SEPARATION', 'Separation &', 'offboarding', [h('button', { class: 'primary', on: { click: () => start() } }, 'START SEPARATION →')]));
  el.append(h('div', { class: 'small muted' }, 'The system records and reminds; people decide. Just Cause needs a decided discipline case. No waiver, religious reconciliation or payment is ever a condition of release, final pay or a COE.'));
  el.append(tabset([
    { id: 'list', label: 'SEPARATIONS', render: list },
    { id: 'coe', label: 'COE REQUESTS', render: coe },
  ], params[0] === 'coe' ? 'coe' : 'list'));
  if (params[0] === 'start' && params[1]) start(Number(params[1]));
}

function taskChip(t, name) {
  if (!t) return h('span', { class: 'chip r' }, '■ NO ' + name);
  if (t.Status1 === 'Done') return chip('Done');
  return h('span', {}, countdown(t.Due1), Number(t.urgent) ? flag('R', 'URGENT') : null);
}

async function list(el) {
  const year = h('select', { 'aria-label': 'Year' }, [0, 1, 2].map((i) => { const y = new Date().getFullYear() - i; return h('option', { value: y }, 'EXITS IN ' + y); }));
  const box = h('div');
  const load = async () => {
    const rows = await get('separation', 'list', { year: year.value });
    box.replaceChildren(simpleTable([
      { label: 'PERSON', render: person }, { key: 'Title1', label: 'POSITION' }, { key: 'Division1', label: 'DIV' }, { label: 'STATUS', render: (r) => chip(r.Status1) },
      { label: 'LAST DAY', render: (r) => fmt.date(r.Exit1) }, { label: 'REASON', render: (r) => [r.ExitReason1, Number(r.Regret1) ? flag('A', 'REGRETTABLE') : null] },
      { label: 'CHECKLIST OPEN', num: true, render: (r) => r.openItems },
      { label: 'ACCESS REVOKE (CTO)', render: (r) => taskChip(r.revoke1, 'ACCESS_REVOKE') }, { label: 'FINAL PAY (CFO)', render: (r) => taskChip(r.finalpay1, 'FINAL_PAY') },
      { label: '', render: (r) => (r.Status1 === 'Offboarding' ? h('div', { class: 'row' },
        h('button', { class: 'sm', on: { click: (ev) => { ev.stopPropagation(); location.hash = '#/onboarding/' + r.EMPid1; } } }, 'CHECKLIST →'),
        h('button', { class: 'sm', on: { click: (ev) => { ev.stopPropagation(); exitInterview(r); } } }, 'EXIT INTERVIEW →'),
        h('button', { class: 'sm primary', disabled: r.revoke1?.Status1 !== 'Done', title: r.revoke1?.Status1 !== 'Done' ? 'Waiting for the CTO to finish ACCESS_REVOKE' : '', on: { click: (ev) => { ev.stopPropagation(); act('separation', 'complete', { id: r.EMPid1 }, 'EXITED // RECORD IS NOW READ-ONLY'); } } }, 'COMPLETE →')) : null) },
    ], rows, { empty: 'NO SEPARATIONS', onRow: app.can('chro.employees.view') ? (r) => { location.hash = '#/employees/' + r.EMPid1; } : null }));
  };
  year.addEventListener('change', load);
  el.append(h('div', { class: 'row no-print' }, year), box);
  await load();
}

export async function start(empId) {
  const people = (await get('employees', 'pick')).filter((p) => ['Pre-boarding', 'Onboarding', 'Active', 'On Leave'].includes(p.Status1) && p.AccountUid1 !== app.me.Uid1)
    .map((p) => ({ value: p.EMPid1, label: `${p.Unamefull1} · ${p.Title1} · ${p.Code1}` }));
  const v = await formModal({
    title: 'START SEPARATION', submitLabel: 'CONTINUE →', wide: true,
    intro: h('div', { class: 'stack' }, h('p', { class: 'small' }, 'Creates the offboarding checklist, an ACCESS_REVOKE task to the CTO (planned: end of the last day; immediate: within 1 hour, marked URGENT) and a FINAL_PAY task to the CFO.'),
      h('div', { class: 'banner warn' }, 'IMMEDIATE / FOR-CAUSE EXIT: ALSO CALL OR MESSAGE THE CTO NOW.')),
    fields: [
      { name: 'id', label: 'Employee', type: 'select', required: true, options: people, value: empId || '' },
      { name: 'ExitReason1', label: 'Reason', type: 'select', required: true, options: EXIT_REASONS },
      { name: 'Exit1', label: 'Last working day', type: 'date', required: true },
      { name: 'NoticeOn', label: 'Resignation letter received on', type: 'date' },
      { name: 'NoticeWaived', label: 'Company waives the 30-day resignation notice', type: 'checkbox' },
      { name: 'Immediate', label: 'Immediate exit (access revoked within 1 hour)', type: 'checkbox' },
      { name: 'Regret1', label: 'Regrettable loss (for turnover KPI)', type: 'checkbox' },
      { name: 'Note1', label: 'Note', type: 'textarea', hint: RELIGION_HINT },
    ],
  });
  if (!v) return;
  await withConfirm('separation', 'start', { ...v, NoticeOn: v.NoticeOn || null }, { title: 'CHECK BEFORE STARTING', msg: 'OFFBOARDING STARTED', after: () => { location.hash = '#/separation'; rerender(); } });
}

async function exitInterview(r) {
  const res = await formModal({ title: `EXIT INTERVIEW // ${r.Unamefull1}`, submitLabel: 'SAVE →', intro: 'Voluntary. Record themes that help KAM improve; nothing said here affects final pay or the COE.',
    fields: [{ name: 'Declined', label: 'The person declined the interview', type: 'checkbox' }, { name: 'Body1', label: 'Summary', type: 'textarea', rows: 6, hint: RELIGION_HINT }],
    onSubmit: (v) => post('separation', 'exit_interview', { id: r.EMPid1, ...v }) });
  if (res) { toast('SAVED'); rerender(); }
}

async function coe(el) {
  const rows = await get('separation', 'coe');
  el.append(h('div', { class: 'row no-print' }, h('button', { class: 'sm', on: { click: requestFor } }, 'REQUEST FOR SOMEONE →')),
    simpleTable([
      { label: 'TASK', render: (t) => h('span', { class: 'mono' }, 'TSK-' + t.TSKid1) }, { label: 'PERSON', render: (t) => `${t.EmpName || '—'} · ${t.Code1 || ''}` }, { label: 'ASKED BY', render: (t) => t.FromName },
      { label: 'PURPOSE', render: (t) => t.Note1 || '—' }, { label: 'DUE', render: (t) => (t.Status1 === 'Open' ? countdown(t.Due1) : fmt.dt(t.Done1)) }, { label: 'STATUS', render: (t) => chip(t.Status1) },
      { label: '', render: (t) => (t.Status1 === 'Open' ? h('div', { class: 'row' },
        h('button', { class: 'sm', on: { click: () => { location.hash = '#/employees/' + t.EMPid1; } } }, 'UPLOAD COE →'),
        h('button', { class: 'sm primary', on: { click: () => withReason('COE ISSUED', 'separation', 'coe_done', { id: t.TSKid1 }, { label: 'How it was sent', confirmLabel: 'MARK ISSUED →', text: 'Upload the signed COE (Kind = Certificate) to the employee record first.', msg: 'COE ISSUED' }) } }, 'ISSUED →')) : null) },
    ], rows, { empty: 'NO COE REQUESTS' }));
}

async function requestFor() {
  const people = (await get('employees', 'pick')).map((p) => ({ value: p.EMPid1, label: `${p.Unamefull1} · ${p.Code1}` }));
  const r = await formModal({ title: 'REQUEST A COE FOR SOMEONE', submitLabel: 'REQUEST →', fields: [{ name: 'EMPid1', label: 'Employee', type: 'select', required: true, options: people }, { name: 'Purpose', label: 'Purpose' }],
    onSubmit: (v) => post('separation', 'coe_request', v) });
  if (r) { toast('COE REQUESTED'); rerender(); }
}

