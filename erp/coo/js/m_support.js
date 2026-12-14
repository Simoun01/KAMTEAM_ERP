// COO 08 // SUPPORT, COMPLAINTS & CHANGES. SLA timers, replies the client sees, internal notes it never sees, tested
// resolutions, complaint corrective-action owner, change requests to Sales (never free work), security to the CTO now.
import { h, fmt, chip, card, dataTable, pageHead, formModal, kv, toast, countdown, modal } from '../../shared/ui/ui.js';
import { app, get, post, users, rerender } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { clientPictures } from '../../shared/ui/pictures.js';
import { TKT_TYPES, TKT_STATUSES, PRIORITIES, act, withReason, banner, flag, aiBanner } from './lib.js';

const ctx = { users };
export async function support(el, params = []) {
  if (params[0] && /^\d+$/.test(params[0])) { await ticketPage(el, Number(params[0])); return; }
  el.append(pageHead('COO // 08 // SUPPORT, COMPLAINTS & CHANGES', 'Support', 'desk', [app.can('coo.support.manage') ? h('button', { class: 'primary sm', on: { click: newTicket } }, 'NEW TICKET →') : null]));
  el.append(dataTable({
    load: (p) => get('support', 'list', p), initialFilters: { open: '1' },
    filters: [{ name: 'open', label: 'OPEN', options: [{ value: '1', label: 'OPEN ONLY' }] }, { name: 'status', label: 'STATUS', options: TKT_STATUSES }, { name: 'type', label: 'TYPE', options: TKT_TYPES },
      { name: 'priority', label: 'PRIORITY', options: PRIORITIES }, { name: 'mine', label: 'MINE', options: [{ value: '1', label: 'ASSIGNED TO ME' }] }],
    columns: [{ key: 'No1', label: 'TICKET', mono: true, sort: 'no' }, { key: 'Company1', label: 'CLIENT', sort: 'client' }, { key: 'Subject1', label: 'SUBJECT' }, { label: 'TYPE', render: (t) => h('span', { class: 'chip ink' }, t.Type1) },
      { key: 'Priority1', label: 'PRIORITY', sort: 'priority' }, { key: 'AssignName', label: 'ASSIGNED' }, { label: 'STATUS', render: (t) => chip(t.Status1), sort: 'status' },
      { label: 'SLA', render: (t) => (['Resolved', 'Closed'].includes(t.Status1) ? (t.sla.resolveBreach ? flag('R', 'RESOLVED LATE') : flag('G', 'MET')) : !t.FirstResp1 ? countdown(t.sla.firstDue) : countdown(t.sla.resolveDue)) },
      { label: 'CSAT', render: (t) => (t.Csat1 ? `${t.Csat1}/5` : '—') }, { label: 'OPENED', render: (t) => fmt.dt(t.TKTdate1), sort: 'opened' }],
    onRow: (t) => { location.hash = '#/support/' + t.TKTid1; },
  }));
}

async function newTicket() {
  const clients = await get('support', 'clients');
  const r = await formModal({ title: 'NEW TICKET', ctx, wide: true, fields: [
    { name: 'CLIid1', label: 'Client', type: 'select', required: true, options: clients.map((c) => ({ value: c.CLIid1, label: `${c.Code1} ${c.Company1}` })) },
    { name: 'PRJid1', label: 'Project (optional; P05/P06 support goes to TECHSUP)', type: 'select', options: clients.flatMap((c) => (c.projects || []).map((p) => ({ value: p.PRJid1, label: `${p.Code1} ${p.Package1} · ${c.Company1}` }))) },
    { name: 'Type1', label: 'Type', type: 'select', required: true, options: TKT_TYPES }, { name: 'Priority1', label: 'Priority', type: 'select', required: true, options: PRIORITIES, value: 'Normal' },
    { name: 'Channel1', label: 'Channel', type: 'select', required: true, options: ['Portal', 'Email', 'Phone', 'Chat'], value: 'Email' },
    { name: 'Subject1', label: 'Subject', type: 'text', required: true }, { name: 'AssignUid1', label: 'Assign to (optional)', type: 'user' },
    { name: 'Body1', label: 'What the client asked (never paste passwords)', type: 'textarea', required: true }], onSubmit: (v) => post('support', 'create', v) });
  if (r) { toast(r.message); location.hash = '#/support/' + r.TKTid1; }
}

async function ticketPage(el, id) {
  const t = await get('support', 'get', { id });
  el.append(pageHead(`COO // 08 // ${t.No1}`, t.Subject1, '', [h('a', { href: '#/support', class: 'btn' }, '← TICKETS')]));
  if (t.AiLimit1) el.append(aiBanner(t));
  if (t.Type1 === 'Change Request') el.append(banner('CHANGE REQUEST // NEVER DONE AS FREE WORK: SEND TO SALES FOR A WRITTEN CHANGE ORDER (NEW PROPOSAL + CONTRACT) BEFORE WORK BEGINS'));
  if (t.security && t.security.Status1 === 'Open') el.append(banner(`SECURITY TASK TSK-${t.security.TSKid1} OPEN WITH THE CTO`, 'red'));
  const open = ['New', 'Open', 'Waiting on Client'].includes(t.Status1);
  const b = [];
  if (t.canHandle && t.Status1 !== 'Closed') b.push(h('button', { class: 'sm primary', on: { click: () => reply(t, false) } }, 'REPLY TO CLIENT →'), h('button', { class: 'sm', on: { click: () => reply(t, true) } }, 'INTERNAL NOTE →'));
  if (t.canHandle && open) b.push(h('button', { class: 'sm', on: { click: () => resolve(t) } }, 'RESOLVE →'));
  if (t.canHandle && open && t.Status1 !== 'Waiting on Client') b.push(h('button', { class: 'sm', on: { click: () => act('support', 'status', { id: t.TKTid1, Status1: 'Waiting on Client' }) } }, 'WAITING ON CLIENT →'));
  if (t.canHandle && t.Status1 === 'Resolved') b.push(h('button', { class: 'sm', on: { click: () => act('support', 'close', { id: t.TKTid1 }) } }, 'CLOSE →'));
  if (t.canHandle && ['Resolved', 'Closed'].includes(t.Status1)) b.push(h('button', { class: 'sm', on: { click: () => withReason(`REOPEN ${t.No1}`, 'support', 'reopen', { id: t.TKTid1 }, { confirmLabel: 'REOPEN →' }) } }, 'REOPEN →'));
  if (t.Type1 === 'Change Request' && app.can('coo.support.manage') && open && !t.sales) b.push(h('button', { class: 'sm primary', on: { click: () => withReason(`SEND TO SALES // ${t.No1}`, 'support', 'send_to_sales', { id: t.TKTid1 }, { label: 'What the client wants changed', confirmLabel: 'SEND TO SALES →' }) } }, 'SEND TO SALES →'));
  if (app.can('coo.support.manage') && open) b.push(h('button', { class: 'sm', on: { click: () => assign(t) } }, 'ASSIGN →'));
  if (open && !(t.security && t.security.Status1 === 'Open')) b.push(h('button', { class: 'sm danger', on: { click: () => security(t) } }, 'SECURITY → CTO'));
  el.append(h('div', { class: 'row no-print' }, b));
  el.append(h('div', { class: 'grid g2' },
    card('TICKET', kv([['CLIENT', t.Company1], ['PROJECT', t.Project ? `${t.Project} ${t.Package1}` : '—'], ['TYPE', t.Type1], ['PRIORITY', t.Priority1], ['CHANNEL', t.Channel1], ['STATUS', chip(t.Status1)], ['ASSIGNED', t.AssignName],
      ['OPENED', `${fmt.dt(t.TKTdate1)} by ${t.OpenedBy} (${t.OpenedType})`], ['FIRST RESPONSE', t.FirstResp1 ? fmt.dt(t.FirstResp1) + (t.sla.firstBreach ? ' (LATE)' : '') : countdown(t.sla.firstDue)],
      ['RESOLVED', t.Resolved1 ? fmt.dt(t.Resolved1) + (t.sla.resolveBreach ? ' (LATE)' : '') : countdown(t.sla.resolveDue)], ['FCR', Number(t.FCR1) ? 'YES' : 'NO'], ['CSAT', t.Csat1 ? `${t.Csat1} / 5` : 'NOT RATED YET'],
      ['SLA', `${t.sla.firstHours} H FIRST RESPONSE · ${t.sla.resolveHours} H RESOLUTION`], ['CHANGE ORDER', t.sales ? `TSK-${t.sales.TSKid1} ${t.sales.Status1}` : '—']])),
    card('THREAD', ...t.thread.map((n) => h('div', { class: 'note ' + n.Type1 }, h('div', { class: 'row' }, chip(n.Type1), h('span', { class: 'chip grey' }, n.Visible1 ? 'CLIENT CAN SEE' : 'INTERNAL'),
      h('span', { class: 'mono small muted' }, `${n.Author} (${n.AuthorType}) · ${fmt.dt(n.NOTdate1)}`)), h('div', { style: { whiteSpace: 'pre-wrap', marginTop: '6px' } }, n.Body1))))));
  const pics = await clientPictures('coo_tickets_tb1:' + t.TKTid1); if (pics) el.append(pics);
  el.append(card('FILES · HISTORY', recordPanels('coo_tickets_tb1:' + t.TKTid1, { portalToggle: true, kinds: ['Evidence', 'Other'], noteTypes: ['Internal', 'Comment'] })));
}

async function reply(t, internal) {
  const r = await formModal({ title: internal ? `INTERNAL NOTE // ${t.No1}` : `REPLY // ${t.No1}`, intro: internal ? 'Never shown to the client.' : 'The client sees this in the portal. Personal data is masked. Never ask for or send passwords.', fields: [
    { name: 'Body1', label: internal ? 'Note' : 'Reply', type: 'textarea', required: true }, internal ? null : { name: 'waiting', label: 'Now waiting on the client', type: 'checkbox' }],
  onSubmit: (v) => post('support', 'reply', { id: t.TKTid1, internal: internal ? 1 : 0, ...v }) });
  if (r) { toast(r.message); rerender(); }
}
async function resolve(t) {
  const r = await formModal({ title: `RESOLVE // ${t.No1}`, intro: t.Type1 === 'Complaint' ? 'Corporate Policy 60: a corrective-action owner and a verified resolution before closing.' : 'Test the resolution before resolving. The client is asked for a CSAT rating (1-5).', fields: [
    { name: 'Body1', label: 'Resolution (the client sees it)', type: 'textarea', required: true },
    t.Type1 === 'Support' ? { name: 'tested', label: 'The resolution was tested', type: 'checkbox', required: true } : null,
    t.Type1 === 'Complaint' ? { name: 'Owner1', label: 'Corrective-action owner', type: 'text', required: true } : null,
    t.Type1 === 'Complaint' ? { name: 'verified', label: 'Resolution verified', type: 'checkbox', required: true } : null,
    { name: 'FCR1', label: 'Resolved on first contact (FCR)', type: 'checkbox' }], onSubmit: (v) => post('support', 'resolve', { id: t.TKTid1, ...v }) });
  if (r) { toast(r.message); rerender(); }
}
async function assign(t) {
  const r = await formModal({ title: `ASSIGN // ${t.No1}`, ctx, fields: [{ name: 'AssignUid1', label: 'Assign to', type: 'user', required: true, value: t.AssignUid1 }], onSubmit: (v) => post('support', 'assign', { id: t.TKTid1, ...v }) });
  if (r) { toast('ASSIGNED'); rerender(); }
}
async function security(t) {
  const r = await formModal({ title: `SECURITY // ${t.No1}`, intro: 'Critical security goes straight to the CTO. Do not investigate, delete or hide anything.', submitLabel: 'SEND TO CTO NOW →', fields: [
    { name: 'What1', label: 'What happened', type: 'textarea', required: true }, { name: 'Personal1', label: 'Personal data involved?', type: 'select', required: true, options: ['Yes', 'No', 'Unknown'], value: 'Unknown' }],
  onSubmit: (v) => post('support', 'security', { id: t.TKTid1, ...v }) });
  if (r) { modal({ title: 'SENT TO THE CTO', body: h('div', { class: 'banner red', role: 'alert' }, r.message) }); }
}
