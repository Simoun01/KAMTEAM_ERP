// CTO 08 // PRIVACY (DPO, KT-IT-004): data subject requests, privacy impact assessments, retention & disposal
// (propose → CEO/CTO approves → RUN; a legal hold blocks everything), breach records.
import { h, fmt, chip, card, kv, pageHead, tabset, simpleTable, drawer, formModal, toast, empty, countdown, put } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { act, withReason, nowLocal } from './lib.js';

const DSR_TYPES = ['Access', 'Correct', 'Delete', 'Object', 'Forwarded to Client'];

export async function privacy(el) {
  const dpo = app.can('cto.privacy.manage');
  el.append(pageHead('CTO // 08 // PRIVACY (DPO)', 'Privacy &', 'retention', [dpo ? h('button', { class: 'primary', on: { click: logDsr } }, 'LOG DATA SUBJECT REQUEST →') : null]));
  el.append(tabset([
    { id: 'dsr', label: 'DATA SUBJECT REQUESTS', render: dsr },
    { id: 'pia', label: 'PRIVACY IMPACT ASSESSMENTS', render: pia },
    { id: 'retention', label: 'RETENTION & DISPOSAL', render: retention },
    { id: 'breach', label: 'BREACH RECORDS', render: (x) => { x.append(h('p', { class: 'small muted' }, 'Every incident with personal data is kept, reported or not, for the NPC annual report.'), h('a', { class: 'btn sm', href: '#/incidents' }, 'OPEN 06 // INCIDENTS → BREACH RECORDS')); } },
  ]));
}

async function dsr(el) {
  const rows = await get('privacy', 'dsr_list');
  el.append(h('p', { class: 'small muted' }, 'Log → verify identity → reply within 15 working days (proposed). If the data belongs to a client\'s customers, forward to that client within 2 working days.'),
    rows.length ? simpleTable([
      { key: 'Code1', label: 'CODE', mono: true }, { key: 'Title1', label: 'REQUEST' }, { key: 'Type1', label: 'TYPE' }, { key: 'Company1', label: 'CLIENT (CONTROLLER)' },
      { label: 'RECEIVED', render: (r) => fmt.date(r.Opened1) }, { label: 'DUE', render: (r) => (['Answered', 'Forwarded'].includes(r.Status1) ? fmt.date(r.Resolved1) : r.late ? h('span', { class: 'chip r' }, '■ LATE ' + r.Due1) : countdown(r.Due1 + ' 18:00:00')) },
      { label: 'STATUS', render: (r) => chip(r.Status1) },
    ], rows, { onRow: openDsr }) : empty('NO DATA SUBJECT REQUESTS'));
}

async function logDsr() {
  const clients = await get('assets', 'clients').catch(() => []);
  const r = await formModal({ title: 'LOG DATA SUBJECT REQUEST', submitLabel: 'LOG →',
    intro: 'Record only what is needed to answer: no copies of ID documents in notes (attach as a Restricted file if needed).',
    fields: [{ name: 'Title1', label: 'Request (no personal details beyond what is needed)', required: true }, { name: 'Type1', label: 'Type', type: 'select', required: true, options: DSR_TYPES },
      { name: 'CLIid1', label: 'Client (if it is a client\'s customer data)', type: 'select', options: clients.map((c) => ({ value: c.CLIid1, label: c.Company1 })) },
      { name: 'Opened1', label: 'Received', type: 'datetime-local', required: true, value: nowLocal() }, { name: 'Notes1', label: 'Details', type: 'textarea' }],
    onSubmit: (v) => post('privacy', 'dsr_create', v) });
  if (r) { toast(`LOGGED // DUE ${r.Due1}`); rerender(); }
}

function openDsr(r) {
  const dpo = app.can('cto.privacy.manage');
  const moves = { Received: ['Verified', 'Forwarded'], Verified: ['Answered', 'Forwarded'] }[r.Status1] || [];
  drawer({ title: `${r.Code1} // ${r.Title1}`, subtitle: `${r.Type1} · ${r.Status1}`,
    actions: dpo ? moves.map((to) => h('button', { class: 'sm' + (to === 'Answered' ? ' primary' : ''), on: { click: () => withReason(`${r.Code1} → ${to}`, 'privacy', 'dsr_status', { id: r.SECid1, Status1: to }, { label: to === 'Verified' ? 'How the identity was verified' : to === 'Forwarded' ? 'Forwarded to whom, how' : 'What was answered / done', confirmLabel: `SET ${to.toUpperCase()} →` }) } }, `${to.toUpperCase()} →`)) : [],
    tabs: [{ id: 's', label: 'SUMMARY', render: (x) => put(x, kv([['STATUS', chip(r.Status1)], ['TYPE', r.Type1], ['CLIENT', r.Company1], ['OWNER', r.OwnerName], ['RECEIVED', fmt.dt(r.Opened1)], ['DUE', r.Due1], ['CLOSED', fmt.dt(r.Resolved1)]]), r.Notes1 ? card('DETAILS', h('div', { style: { whiteSpace: 'pre-wrap' } }, r.Notes1)) : null) },
      { id: 'r', label: 'NOTES / FILES / HISTORY', render: (x) => x.append(recordPanels('cto_security_tb1:' + r.SECid1, { canEdit: dpo, defaultKind: 'Evidence' })) }] });
}

async function pia(el) {
  const d = await get('privacy', 'pia');
  el.append(h('p', { class: 'small muted' }, 'A PIA file is required before implementation for regulated clients and for new systems with sensitive personal data (the COO gate checks this). Upload the PIA on the client or system record (Kind PIA).'),
    card('REGULATED CLIENTS', d.clients.length ? simpleTable([{ key: 'Code1', label: 'CODE', mono: true }, { key: 'Company1', label: 'CLIENT' }, { key: 'Industry1', label: 'INDUSTRY' }, { label: 'STATUS', render: (c) => chip(c.Status1) },
      { label: 'PIA', render: (c) => h('span', { class: 'chip ' + (Number(c.Pia) ? 'g' : 'r') }, Number(c.Pia) ? '● ON FILE' : '■ MISSING') }, { label: 'DPA', render: (c) => (Number(c.Dpa) ? '● ON FILE' : '—') }, { key: 'Projects', label: 'PROJECTS' },
      { label: 'AI LIMIT', render: (c) => c.AiLimit1 || '—' }], d.clients, { onRow: (c) => drawer({ title: c.Company1, subtitle: 'PIA / DPA FILES', content: recordPanels('cgo_clients_tb1:' + c.CLIid1, { canEdit: app.can('cto.privacy.manage'), defaultKind: 'PIA' }) }) }) : empty('NO REGULATED CLIENTS')),
    card('SYSTEMS WITH RESTRICTED PERSONAL DATA', d.systems.length ? simpleTable([{ key: 'Name1', label: 'SYSTEM' }, { key: 'Category1', label: 'CATEGORY' }, { label: 'STATUS', render: (s) => chip(s.Status1) },
      { label: 'PIA', render: (s) => h('span', { class: 'chip ' + (Number(s.Pia) ? 'g' : 'r') }, Number(s.Pia) ? '● ON FILE' : '■ MISSING') }], d.systems, { onRow: (s) => { location.hash = '#/systems/' + s.SYSid1; } }) : empty('NONE')));
}

async function retention(el) {
  const [d, disp] = await Promise.all([get('privacy', 'retention'), get('privacy', 'disposals')]);
  const dpo = app.can('cto.privacy.manage');
  const approver = (app.me.roles || [app.me.Utype1]).some((r) => ['CEO', 'CTO'].includes(r));
  put(el, d.legalHold ? h('div', { class: 'banner red' }, '■ LEGAL HOLD IS ON // NO DISPOSAL CAN BE PROPOSED OR RUN') : null,
    (d.heldClients || []).length ? h('div', { class: 'banner warn' }, `LEGAL HOLD ON CLIENT(S) ${d.heldClients.join(', ')} // THEIR RECORDS ARE EXCLUDED`) : null,
    h('p', { class: 'small muted' }, 'Schedule from setting privacy.retention (KT-IT-004 §4). A signed client agreement with a different period takes priority. Steps: PROPOSE DISPOSAL → the CEO or CTO approves (not the proposer) → RUN → anonymizes or deletes and logs who and when.'),
    card('DUE FOR DISPOSAL', simpleTable([
      { key: 'label', label: 'RECORDS' }, { key: 'keep', label: 'KEEP FOR' }, { label: 'ACTION', render: (r) => r.run || 'RECORD ONLY' },
      { label: 'DUE NOW', num: true, render: (r) => (r.due === null ? '—' : h('span', { class: 'chip ' + (r.due ? 'a' : 'g') }, String(r.due))) },
      { label: '', render: (r) => (dpo && r.due && !r.open && !d.legalHold ? h('button', { class: 'sm', on: { click: () => act('privacy', 'disposal_propose', { rule: r.key }, 'DISPOSAL PROPOSED') } }, 'PROPOSE DISPOSAL →') : r.open ? h('span', { class: 'chip a' }, '▲ OPEN PROPOSAL') : null) },
    ], d.rules)),
    card('DISPOSAL LOG', disp.length ? simpleTable([
      { key: 'Code1', label: 'CODE', mono: true }, { key: 'Title1', label: 'WHAT' }, { label: 'DETAIL', render: (r) => { try { const n = JSON.parse(r.Notes1 || '{}'); return `${n.count ?? '—'} record(s) · ${n.rule || ''}${n.processed !== undefined ? ` · processed ${n.processed}` : ''}`; } catch { return r.Notes1; } } },
      { key: 'OwnerName', label: 'PROPOSED BY' }, { key: 'Approver', label: 'APPROVED BY' }, { label: 'STATUS', render: (r) => chip(r.Status1) },
      { label: '', render: (r) => h('div', { class: 'row' },
        r.Status1 === 'Requested' && approver ? h('button', { class: 'sm primary', on: { click: () => decide(r, 'Approved') } }, 'APPROVE →') : null,
        r.Status1 === 'Requested' && approver ? h('button', { class: 'sm', on: { click: () => decide(r, 'Rejected') } }, 'REJECT →') : null,
        r.Status1 === 'Approved' && dpo ? h('button', { class: 'sm danger', disabled: d.legalHold, on: { click: () => withReason(`RUN ${r.Code1}`, 'privacy', 'disposal_run', { id: r.SECid1 }, { danger: true, label: 'Confirm what will be anonymized / deleted', confirmLabel: 'RUN →', msg: 'DISPOSAL RUN // LOGGED' }) } }, 'RUN →') : null) },
    ], disp) : empty('NO DISPOSALS YET')));
}

function decide(r, decision) {
  return withReason(`${decision === 'Approved' ? 'APPROVE' : 'REJECT'} ${r.Code1}`, 'privacy', 'disposal_approve', { id: r.SECid1, decision }, { label: 'Decision note', confirmLabel: decision === 'Approved' ? 'APPROVE →' : 'REJECT →', msg: decision.toUpperCase() });
}
