// CHRO 05 // ONBOARDING & TRAINING: joiners and leavers board, checklist per person (items needing a signed
// document close only once the file is on the employee record), IT access tasks, 30/60/90-day check-ins, certificates.
import { h, fmt, chip, card, pageHead, tabset, simpleTable, drawer, confirmModal, toast, countdown, empty } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { filesPanel } from '../../shared/ui/panels.js';
import { act, flag, person, RELIGION_HINT } from './lib.js';

const HR_KINDS = ['Contract', 'NDA', 'Government ID', 'Certificate', 'Acknowledgment', 'IT Acknowledgment', 'Offboarding Sign-off', 'Evidence', 'Other'];

export async function onboarding(el, params) {
  el.append(pageHead('CHRO // 05 // ONBOARDING & TRAINING', 'Joiners &', 'leavers'));
  el.append(tabset([
    { id: 'board', label: 'BOARD', render: board },
    { id: 'training', label: 'TRAINING CERTIFICATES', render: training },
  ]));
  if (params[0] && /^\d+$/.test(params[0])) openChecklist(Number(params[0]));
}

function accessChip(a, kind) {
  if (!a) return h('span', { class: 'chip r' }, `■ NO ${kind}`);
  if (a.Status1 === 'Done') return chip('Done');
  return h('span', {}, chip(a.Status1), a.urgent ? flag('R', 'URGENT') : null, a.late ? flag('A', 'LATE NOTICE TO IT') : null);
}

async function board(el) {
  const rows = await get('onboarding', 'board');
  const group = (title, list) => card(title, list.length ? simpleTable([
    { label: 'PERSON', render: person }, { key: 'Title1', label: 'POSITION' }, { key: 'Division1', label: 'DIV' }, { label: 'STATUS', render: (r) => chip(r.Status1) },
    { label: r0(list) === 'Offboarding' ? 'LAST DAY' : 'START', render: (r) => fmt.date(r.Status1 === 'Offboarding' ? r.Exit1 : r.Start1) },
    { label: 'CHECKLIST', render: (r) => h('span', {}, `${Number(r.doneItems) || 0} / ${(Number(r.doneItems) || 0) + (Number(r.openItems) || 0)}`, Number(r.lateItems) ? flag('R', `${r.lateItems} LATE`) : null) },
    { label: 'IT ACCESS', render: (r) => (r.Status1 === 'Offboarding' ? accessChip(r.accessRevoke, 'ACCESS_REVOKE') : r.Status1 === 'Active' ? chip(r.AccountStatus1) : accessChip(r.accessGrant, 'ACCESS_GRANT')) },
    { label: 'IT ACK.', render: (r) => (Number(r.itAck) ? chip('Signed') : h('span', { class: 'chip r' }, '■ MISSING')) },
    { label: 'CHECK-IN', render: (r) => (r.checkin ? h('span', { class: 'chip grey' }, `${r.checkin}-DAY`) : '—') },
  ], list, { onRow: (r) => openChecklist(r.EMPid1) }) : empty());
  const r0 = (l) => l[0]?.Status1;
  el.append(
    group('PRE-BOARDING (BEFORE DAY 1)', rows.filter((r) => r.Status1 === 'Pre-boarding')),
    group('ONBOARDING', rows.filter((r) => r.Status1 === 'Onboarding')),
    group('OFFBOARDING', rows.filter((r) => r.Status1 === 'Offboarding')),
    group('RECENT JOINERS // 30 / 60 / 90-DAY CHECK-INS', rows.filter((r) => r.Status1 === 'Active')));
}

async function training(el) {
  const rows = await get('onboarding', 'training');
  el.append(h('div', { class: 'small muted' }, 'Certificates are uploaded to the employee record (Kind = Certificate). Privacy and security training is run by the DPO (CTO).'),
    simpleTable([{ label: 'PERSON', render: person }, { key: 'Division1', label: 'DIV' }, { key: 'Name1', label: 'CERTIFICATE' }, { label: 'ADDED', render: (f) => fmt.date(f.FILdate1) },
      { label: 'EXPIRES', render: (f) => (f.Expires1 ? h('span', { class: 'chip ' + (f.Expires1 < new Date().toISOString().slice(0, 10) ? 'r' : 'grey') }, f.Expires1) : '—') }], rows,
    { empty: 'NO CERTIFICATES YET', onRow: app.can('chro.employees.view') ? (f) => { location.hash = '#/employees/' + f.EMPid1; } : null }));
}

export async function openChecklist(empId) {
  const c = await get('onboarding', 'checklist', { EMPid1: empId });
  const e = c.employee;
  const manage = app.can('chro.onboarding.manage');
  const joiner = ['Pre-boarding', 'Onboarding'].includes(e.Status1);
  const hasGrant = c.tasks.some((t) => t.Type1 === 'ACCESS_GRANT' && t.Status1 !== 'Rejected');
  const actions = [
    manage && joiner && !hasGrant ? h('button', { class: 'sm primary', on: { click: () => act('onboarding', 'access_grant', { EMPid1: empId }, 'ACCESS_GRANT SENT TO IT') } }, 'SEND ACCESS_GRANT TO IT →') : null,
    app.can('chro.employees.view') ? h('button', { class: 'sm', on: { click: () => { location.hash = '#/employees/' + empId; } } }, 'OPEN EMPLOYEE →') : null,
  ];
  const list = (x) => x.append(simpleTable([
    { label: 'TASK', render: (t) => h('span', { class: 'chip ink' }, t.Type1) }, { label: 'ITEM', render: (t) => String(t.Title1).replace(/^[A-Z_ ]+\/\/ [^:]+: /, '') },
    { key: 'AssignType1', label: 'OWNER' }, { label: 'DUE', render: (t) => (t.Status1 === 'Open' ? countdown(t.Due1) : fmt.dt(t.Done1)) }, { label: 'STATUS', render: (t) => chip(t.Status1) },
    { label: 'DOCUMENT', render: (t) => (t.needsKind ? (t.hasFile ? chip('Received') : flag('A', 'NEEDS ' + t.needsKind.toUpperCase())) : '—') },
    { key: 'DoneName', label: 'DONE BY' },
    { label: '', render: (t) => (['ONBOARD', 'OFFBOARD'].includes(t.Type1) && t.Status1 === 'Open' && (manage || Number(t.mine))
      ? h('button', { class: 'sm primary', disabled: t.needsKind && !t.hasFile, title: t.needsKind && !t.hasFile ? 'Upload the signed file in FILES first' : '', on: { click: async (ev) => {
        ev.stopPropagation();
        const note = await confirmModal({ title: 'MARK DONE', body: t.Title1, reason: 'Note (optional)', reasonRequired: false, confirmLabel: 'MARK DONE →' });
        if (note !== null) act('onboarding', 'item_done', { id: t.TSKid1, Note1: note || undefined }, 'DONE', () => { d.close(); openChecklist(empId); });
      } } }, 'DONE →') : null) },
  ], c.tasks, { empty: 'NO CHECKLIST ITEMS' }));
  const d = drawer({
    title: `${e.Unamefull1} // ${e.Code1}`, subtitle: `${e.Title1} · ${e.Division1} · ${e.Status1} · ${e.Status1 === 'Offboarding' ? 'last day ' + e.Exit1 : 'start ' + e.Start1}`, actions,
    tabs: [
      { id: 'list', label: 'CHECKLIST', render: list },
      manage ? { id: 'files', label: 'SIGNED DOCUMENTS', render: (x) => { x.append(h('div', { class: 'small muted' }, 'Upload signed contracts, acknowledgments and IDs here (Government IDs are Restricted). ' + RELIGION_HINT)); return filesPanel(x, 'chro_employees_tb1:' + empId, { canEdit: true, kinds: HR_KINDS, defaultKind: 'Acknowledgment' }); } } : null,
    ],
  });
}
