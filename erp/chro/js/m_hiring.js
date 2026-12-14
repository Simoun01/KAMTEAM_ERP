// CHRO 04 // RECRUITMENT: requisitions (Draft → CHRO approves → Open → Filled), candidate pipeline (kanban),
// offers, accepted offer → employee. Privacy notice before any candidate data; 1-year retention, then the DPO disposes.
import { h, fmt, chip, card, kv, pageHead, tabset, dataTable, drawer, formModal, toast, empty, classBadge, put } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { act, withReason, DIVISIONS, CAND_SOURCES, CAND_STAGES, RELIGION_HINT } from './lib.js';

const MOVES = { Applied: ['Screen', 'Rejected', 'Withdrew'], Screen: ['Skills Test', 'Interview', 'Rejected', 'Withdrew'], 'Skills Test': ['Interview', 'Rejected', 'Withdrew'], Interview: ['Rejected', 'Withdrew'], Offer: ['Rejected', 'Withdrew'] };
const PIPE = ['Applied', 'Screen', 'Skills Test', 'Interview', 'Offer'];
const canRecruit = () => app.canAny(['chro.hiring.manage', 'chro.hiring.approve']);

export async function hiring(el, params) {
  el.append(pageHead('CHRO // 04 // RECRUITMENT', 'Hiring', 'pipeline', [canRecruit() ? h('button', { class: 'primary', on: { click: () => newReq() } }, 'NEW REQUISITION →') : null]));
  el.append(h('div', { class: 'small muted' }, 'Hiring is based on qualifications and conduct only. Never ask about or record religion, church membership or spiritual activity.'));
  el.append(tabset([
    { id: 'reqs', label: 'REQUISITIONS', render: reqList },
    { id: 'cands', label: 'CANDIDATES', render: candList },
  ]));
  if (params[0] === 'req' && params[1]) openReq(Number(params[1]));
  if (params[0] === 'cand' && params[1]) openCand(Number(params[1]));
}

function reqList(el) {
  el.append(dataTable({
    columns: [
      { label: 'REQ', render: (r) => h('span', { class: 'mono' }, 'REQ-' + r.REQid1) }, { key: 'Title1', label: 'ROLE', sort: 'title' }, { key: 'Division1', label: 'DIV' },
      { key: 'Reason1', label: 'REASON' }, { label: 'STATUS', sort: 'status', render: (r) => chip(r.Status1) }, { label: 'OPENED', sort: 'opened', render: (r) => fmt.date(r.Opened1) },
      { label: 'TARGET START', sort: 'target', render: (r) => fmt.date(r.TargetStart1) }, { key: 'active', label: 'ACTIVE', num: true }, { key: 'candidates', label: 'ALL', num: true },
      { label: 'DAYS OPEN', num: true, render: (r) => r.daysOpen ?? '—' },
    ],
    filters: [{ name: 'Status1', label: 'STATUS', options: [{ value: 'active', label: 'ACTIVE (DRAFT, OPEN, ON HOLD)' }, { value: 'all', label: 'ALL' }, 'Draft', 'Open', 'On Hold', 'Filled', 'Cancelled'] }, { name: 'Division1', label: 'DIVISION', options: DIVISIONS }],
    initialFilters: { Status1: 'active' },
    load: (p) => get('hiring', 'reqs', p), onRow: (r) => openReq(r.REQid1),
  }));
}

function candList(el) {
  el.append(dataTable({
    columns: [
      { label: 'CAND', render: (c) => h('span', { class: 'mono' }, 'CAN-' + c.CANid1) }, { key: 'Name1', label: 'NAME' }, { key: 'ReqTitle', label: 'ROLE' }, { key: 'Source1', label: 'SOURCE' },
      { label: 'STAGE', render: (c) => chip(c.Stage1) }, { label: 'SINCE', render: (c) => fmt.date(c.StageOn1) }, { label: 'RATING', render: (c) => (c.Rating1 ? '★'.repeat(c.Rating1) : '—') },
      { label: 'OFFER', render: (c) => (c.OfferStatus1 ? chip(c.OfferStatus1) : '—') }, { label: 'DISPOSE AFTER', render: (c) => (c.disposeAfter ? h('span', { class: 'chip ' + (c.disposeAfter <= new Date().toISOString().slice(0, 10) ? 'r' : 'grey') }, c.disposeAfter) : '—') },
    ],
    filters: [{ name: 'Stage1', label: 'STAGE', options: [{ value: 'active', label: 'ACTIVE PIPELINE' }, { value: 'retention', label: 'RETENTION DUE (DPO DISPOSES)' }, ...CAND_STAGES] }],
    initialFilters: { Stage1: 'active' },
    load: (p) => get('hiring', 'candidates', p), onRow: (c) => openCand(c.CANid1),
  }));
}

async function newReq(prefill = {}) {
  const people = prefill.noBackfill ? [] : await get('employees', 'pick').catch(() => []);
  const r = await formModal({
    title: 'NEW REQUISITION', submitLabel: 'CREATE DRAFT →', intro: 'Starts as Draft. The CHRO approves it before candidates are added.',
    fields: [
      { name: 'Title1', label: 'Role', required: true, value: prefill.Title1 || '' }, { name: 'Division1', label: 'Division', type: 'select', required: true, options: DIVISIONS, value: prefill.Division1 || '' },
      { name: 'Reason1', label: 'Reason', type: 'select', required: true, options: ['New', 'Backfill'] },
      { name: 'BackfillEMPid1', label: 'Replaces (backfill only)', type: 'select', options: people.map((p) => ({ value: p.EMPid1, label: `${p.Unamefull1} · ${p.Title1} · ${p.Code1}` })) },
      { name: 'TargetStart1', label: 'Target start date', type: 'date' },
    ],
    onSubmit: (v) => post('hiring', 'req_create', { ...v, BackfillEMPid1: v.BackfillEMPid1 || null, ref: prefill.ref }),
  });
  if (r) { toast('DRAFT REQ-' + r.REQid1 + ' CREATED // WAITING FOR CHRO APPROVAL'); location.hash = '#/hiring/req/' + r.REQid1; }
  return r;
}
export { newReq };

async function openReq(id) {
  const r = await get('hiring', 'req', { id });
  const rec = canRecruit();
  const actions = [
    r.Status1 === 'Draft' && app.can('chro.hiring.approve') && r.Uid1 !== app.me.Uid1 ? h('button', { class: 'sm primary', on: { click: () => act('hiring', 'req_approve', { id }, 'APPROVED // OPEN') } }, 'APPROVE & OPEN →') : null,
    r.Status1 === 'Draft' && app.can('chro.hiring.approve') && r.Uid1 === app.me.Uid1 ? h('span', { class: 'small muted' }, 'YOU RAISED IT // ANOTHER APPROVER OPENS IT') : null,
    rec && ['Draft', 'On Hold'].includes(r.Status1) ? h('button', { class: 'sm', on: { click: () => editReq(r) } }, 'EDIT →') : null,
    rec && r.Status1 === 'Open' ? h('button', { class: 'sm primary', on: { click: () => addCandidate(r) } }, 'ADD CANDIDATE →') : null,
    rec && r.Status1 === 'Open' ? h('button', { class: 'sm', on: { click: () => withReason('PUT ON HOLD', 'hiring', 'req_status', { id, Status1: 'On Hold' }, { confirmLabel: 'HOLD →' }) } }, 'HOLD →') : null,
    rec && r.Status1 === 'On Hold' ? h('button', { class: 'sm', on: { click: () => withReason('REOPEN', 'hiring', 'req_status', { id, Status1: 'Open' }, { confirmLabel: 'REOPEN →' }) } }, 'REOPEN →') : null,
    rec && ['Draft', 'Open', 'On Hold'].includes(r.Status1) ? h('button', { class: 'sm danger', on: { click: () => withReason('CANCEL REQUISITION', 'hiring', 'req_status', { id, Status1: 'Cancelled' }, { danger: true, text: 'Everyone still in the pipeline is closed as Rejected; their 1-year retention starts today.', confirmLabel: 'CANCEL REQUISITION →' }) } }, 'CANCEL →') : null,
  ];
  const kanban = (x) => {
    const live = r.candidates.filter((c) => PIPE.includes(c.Stage1));
    const closed = r.candidates.filter((c) => !PIPE.includes(c.Stage1));
    put(x, h('div', { class: 'kanban' }, PIPE.map((s) => h('div', { class: 'col' }, h('h4', {}, `${s.toUpperCase()} (${live.filter((c) => c.Stage1 === s).length})`),
      live.filter((c) => c.Stage1 === s).map((c) => h('button', { class: 'item', style: { display: 'block', width: '100%', textAlign: 'left' }, on: { click: () => { d.close(); openCand(c.CANid1); } } },
        h('strong', {}, c.Name1), h('div', { class: 'small muted' }, `${c.Source1} · since ${fmt.date(c.StageOn1)}`), c.Rating1 ? h('div', {}, '★'.repeat(c.Rating1)) : null, c.OfferStatus1 ? chip(c.OfferStatus1) : null))))),
    closed.length ? card('CLOSED', h('div', { class: 'row' }, closed.map((c) => h('button', { class: 'sm', on: { click: () => { d.close(); openCand(c.CANid1); } } }, `${c.Name1} · `, chip(c.Stage1))))) : null);
  };
  const d = drawer({
    title: `REQ-${r.REQid1} // ${r.Title1}`, subtitle: `${r.Division1} · ${r.Status1}`, actions,
    tabs: [
      { id: 'pipe', label: 'PIPELINE', render: kanban },
      { id: 'info', label: 'DETAILS', render: (x) => x.append(kv([['ROLE', r.Title1], ['DIVISION', r.Division1], ['REASON', r.Reason1], ['REPLACES', r.BackfillName], ['STATUS', chip(r.Status1)], ['RAISED BY', r.CreatorName], ['APPROVED BY', r.ApproverName], ['OPENED', fmt.date(r.Opened1)], ['TARGET START', fmt.date(r.TargetStart1)], ['FILLED', fmt.date(r.Filled1)]])) },
      { id: 'record', label: 'NOTES · FILES · HISTORY · TASKS', render: (x) => x.append(recordPanels('chro_requisitions_tb1:' + id, { canEdit: rec, kinds: ['Evidence', 'Other'], hint: RELIGION_HINT })) },
    ],
  });
}

async function editReq(r) {
  const res = await formModal({ title: `EDIT REQ-${r.REQid1}`, fields: [
    { name: 'Title1', label: 'Role', required: true, value: r.Title1 }, { name: 'Division1', label: 'Division', type: 'select', required: true, options: DIVISIONS, value: r.Division1 },
    { name: 'TargetStart1', label: 'Target start', type: 'date', value: r.TargetStart1 || '' }], onSubmit: (v) => post('hiring', 'req_update', { id: r.REQid1, ...v, TargetStart1: v.TargetStart1 || null }) });
  if (res) { toast('SAVED'); rerender(); }
}

async function addCandidate(r) {
  const notice = (await get('hiring', 'notice')).text;
  const res = await formModal({
    title: `ADD CANDIDATE // REQ-${r.REQid1} ${r.Title1}`, submitLabel: 'ADD CANDIDATE →', wide: true,
    intro: h('div', { class: 'stack' }, classBadge('Confidential'), h('div', { class: 'banner' }, 'PRIVACY NOTICE // GIVE THIS TO THE CANDIDATE BEFORE COLLECTING THEIR DATA'), h('p', { class: 'small' }, notice)),
    fields: [
      { name: 'NoticeGiven', label: 'The candidate received the privacy notice above', type: 'checkbox', required: true },
      { name: 'Name1', label: 'Name', required: true }, { name: 'Email1', label: 'Email', type: 'email' }, { name: 'Phone1', label: 'Phone' },
      { name: 'Source1', label: 'Source', type: 'select', required: true, options: CAND_SOURCES },
      { name: 'Notes1', label: 'Notes (qualifications and experience only)', type: 'textarea', hint: RELIGION_HINT },
    ],
    onSubmit: (v) => post('hiring', 'cand_create', { REQid1: r.REQid1, ...v }),
  });
  if (res) { toast('CANDIDATE ADDED'); location.hash = '#/hiring/cand/' + res.CANid1; rerender(); }
}

async function openCand(id) {
  const c = await get('hiring', 'candidate', { id });
  const rec = canRecruit();
  const moves = MOVES[c.Stage1] || [];
  const actions = rec ? [
    ...moves.filter((m) => !['Rejected', 'Withdrew'].includes(m)).map((m) => h('button', { class: 'sm', on: { click: () => act('hiring', 'cand_stage', { id, Stage1: m }, 'MOVED TO ' + m.toUpperCase()) } }, `MOVE TO ${m.toUpperCase()} →`)),
    ['Screen', 'Skills Test', 'Interview'].includes(c.Stage1) && c.ReqStatus === 'Open' ? h('button', { class: 'sm primary', on: { click: () => sendOffer(c) } }, 'SEND OFFER →') : null,
    c.Stage1 === 'Offer' && c.OfferStatus1 === 'Sent' ? h('button', { class: 'sm primary', on: { click: () => decideOffer(c) } }, 'RECORD OFFER ANSWER →') : null,
    c.Stage1 === 'Offer' && c.OfferStatus1 === 'Accepted' && !c.EMPid1 ? h('button', { class: 'sm primary', on: { click: () => createEmployee(c) } }, 'CREATE EMPLOYEE →') : null,
    moves.includes('Rejected') ? h('button', { class: 'sm danger', on: { click: () => withReason(`REJECT // ${c.Name1}`, 'hiring', 'cand_stage', { id, Stage1: 'Rejected' }, { label: 'Reason (qualifications or conduct only)', danger: true, confirmLabel: 'REJECT →', msg: 'REJECTED' }) } }, 'REJECT →') : null,
    moves.includes('Withdrew') ? h('button', { class: 'sm', on: { click: () => withReason(`WITHDREW // ${c.Name1}`, 'hiring', 'cand_stage', { id, Stage1: 'Withdrew' }, { label: 'What the candidate said', confirmLabel: 'MARK WITHDREW →', msg: 'WITHDREW' }) } }, 'CANDIDATE WITHDREW →') : null,
    rec && !['Hired'].includes(c.Stage1) ? h('button', { class: 'sm', on: { click: () => editCand(c) } }, 'EDIT →') : null,
  ] : [];
  drawer({
    title: `CAN-${c.CANid1} // ${c.Name1}`, subtitle: `${c.ReqTitle} · ${c.Division1} · ${c.Stage1}`, actions,
    tabs: [
      { id: 'info', label: 'CANDIDATE', render: (x) => x.append(classBadge('Confidential'), kv([
        ['NAME', c.Name1], ['EMAIL', c.Email1], ['PHONE', c.Phone1], ['SOURCE', c.Source1], ['STAGE', chip(c.Stage1)], ['SINCE', fmt.date(c.StageOn1)], ['RATING', c.Rating1 ? '★'.repeat(c.Rating1) : '—'],
        ['OFFER', c.OfferStatus1 ? h('span', {}, chip(c.OfferStatus1), ` ${fmt.money(c.OfferRate1)} / month · start ${fmt.date(c.OfferStart1)} · sent ${fmt.date(c.OfferSent1)}`) : '—'],
        ['EMPLOYEE', c.EMPid1 ? h('a', { href: '#/employees/' + c.EMPid1 }, 'OPEN EMPLOYEE RECORD →') : '—'],
        ['RETENTION', c.disposeAfter ? `Dispose after ${c.disposeAfter} (DPO, KT-IT-004 §4)` : 'While in the pipeline'], ['NOTES', h('div', { style: { whiteSpace: 'pre-wrap' } }, c.Notes1 || '—')],
      ])) },
      { id: 'record', label: 'NOTES · FILES · HISTORY · TASKS', render: (x) => x.append(recordPanels('chro_candidates_tb1:' + id, { canEdit: rec, kinds: ['Resume', 'Evidence', 'Other'], defaultKind: 'Resume', hint: RELIGION_HINT })) },
    ],
  });
}

async function editCand(c) {
  const r = await formModal({ title: `EDIT // ${c.Name1}`, wide: true, fields: [
    { name: 'Name1', label: 'Name', required: true, value: c.Name1 }, { name: 'Email1', label: 'Email', type: 'email', value: c.Email1 || '' }, { name: 'Phone1', label: 'Phone', value: c.Phone1 || '' },
    { name: 'Source1', label: 'Source', type: 'select', required: true, options: CAND_SOURCES, value: c.Source1 },
    { name: 'Rating1', label: 'Rating (1-5)', type: 'select', options: ['1', '2', '3', '4', '5'], value: c.Rating1 ? String(c.Rating1) : '' },
    { name: 'Notes1', label: 'Notes (qualifications and experience only)', type: 'textarea', value: c.Notes1 || '', hint: RELIGION_HINT },
  ], onSubmit: (v) => post('hiring', 'cand_update', { id: c.CANid1, ...v, Rating1: v.Rating1 || null }) });
  if (r) { toast('SAVED'); rerender(); }
}

async function sendOffer(c) {
  const r = await formModal({ title: `SEND OFFER // ${c.Name1}`, submitLabel: 'RECORD OFFER SENT →', intro: 'Send the written offer outside the ERP (email), then record it here. The offered rate becomes the monthly rate when the employee is created.',
    fields: [{ name: 'OfferRate1', label: 'Monthly rate (USD)', type: 'money', required: true }, { name: 'OfferStart1', label: 'Start date', type: 'date', required: true }],
    onSubmit: (v) => post('hiring', 'offer_send', { id: c.CANid1, ...v }) });
  if (r) { toast('OFFER SENT'); rerender(); }
}

async function decideOffer(c) {
  const r = await formModal({ title: `OFFER ANSWER // ${c.Name1}`, submitLabel: 'SAVE →', fields: [{ name: 'OfferStatus1', label: 'Answer', type: 'select', required: true, options: ['Accepted', 'Declined', 'Expired'] }],
    onSubmit: (v) => post('hiring', 'offer_decide', { id: c.CANid1, ...v }) });
  if (r) { toast('OFFER ' + r.OfferStatus1.toUpperCase()); rerender(); }
}

async function createEmployee(c) {
  const people = await get('employees', 'pick').catch(() => []);
  const r = await formModal({
    title: `CREATE EMPLOYEE // ${c.Name1}`, submitLabel: 'CREATE EMPLOYEE →', wide: true,
    intro: `${c.ReqTitle} · ${c.Division1} · starts ${c.OfferStart1} · ${fmt.money(c.OfferRate1)} / month · Probationary (6 months). Creates a Pending account, the onboarding checklist and the ACCESS_GRANT task to IT, and fills the requisition.`,
    fields: [
      { name: 'Uname1', label: 'Username (lowercase, e.g. j.delacruz)', required: true }, { name: 'Uemail1', label: 'Work email', type: 'email', required: true },
      { name: 'ManagerEMPid1', label: 'Manager', type: 'select', options: people.map((p) => ({ value: p.EMPid1, label: `${p.Unamefull1} · ${p.Title1}` })) },
      { name: 'WeeklyHrs1', label: 'Weekly hours', type: 'number', value: '40' },
      { name: 'ShiftStart1', label: 'Shift start (Manila)', type: 'time', value: '21:00' }, { name: 'ShiftEnd1', label: 'Shift end', type: 'time', value: '06:00' },
    ],
    onSubmit: (v) => post('hiring', 'create_employee', { id: c.CANid1, ...v, ManagerEMPid1: v.ManagerEMPid1 || null }),
  });
  if (r) { toast(`${r.Code1} CREATED // ${r.note}`); location.hash = '#/employees/' + r.EMPid1; }
}
