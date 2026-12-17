// ============================================================================
// KAM ERP shared record panels: notes thread, files panel (asks for Class1), history
// timeline (audit_tb1 by Ref1), linked tasks, RAISE ISSUE / ESCALATE, MY QUEUE.
// ============================================================================
import { h, fmt, chip, toast, formModal, confirmModal, tabset, empty, countdown, classBadge, errorBox, modal, kv, secret } from './ui.js';
import { app, get, post, upload, download, users, rerender } from './core.js';

const NOTE_TYPES = ['Comment', 'Internal', 'Reminder', 'Health', 'Blocker', 'Kickoff', 'Review', 'Timeline', 'Reply'];
export const FILE_KINDS = ['Evidence', 'Contract', 'Order Form', 'NDA', 'DPA', 'PIA', 'Government ID', 'Resume', 'Certificate', 'Acknowledgment', 'IT Acknowledgment', 'Payroll Register', 'Report', 'Brand Asset', 'Offboarding Sign-off', 'Incident Evidence', 'Other'];
const CLASSES = ['Confidential', 'Restricted', 'Internal', 'Public'];

/** NOTES · FILES · HISTORY · TASKS for one record ref ('table:id'). */
export function recordPanels(ref, { canEdit = true, noteTypes = NOTE_TYPES, portalToggle = false, kinds = FILE_KINDS, defaultKind = 'Other', extraTabs = [], hint } = {}) {
  return h('div', { class: 'stack' },
    h('div', { class: 'row no-print' }, issueButton(ref)),
    tabset([
      ...extraTabs,
      { id: 'notes', label: 'NOTES', render: (el) => notesPanel(el, ref, { canEdit, noteTypes, portalToggle, hint }) },
      { id: 'files', label: 'FILES', render: (el) => filesPanel(el, ref, { canEdit, kinds, defaultKind, portalToggle }) },
      { id: 'history', label: 'HISTORY', render: (el) => historyPanel(el, ref) },
      { id: 'tasks', label: 'TASKS', render: (el) => tasksPanel(el, ref) },
    ]));
}

export async function notesPanel(el, ref, { canEdit = true, noteTypes = NOTE_TYPES, portalToggle = false, hint } = {}) {
  const list = h('div', { class: 'stack' });
  async function load() {
    const rows = await get('common', 'notes', { ref });
    list.replaceChildren(...(rows.length ? rows.map((n) => h('div', { class: 'note ' + n.Type1 },
      h('div', { class: 'row' }, chip(n.Type1), n.Visible1 ? h('span', { class: 'chip grey' }, 'CLIENT CAN SEE') : null, h('span', { class: 'mono muted small' }, `${n.Author || ''} · ${fmt.dt(n.NOTdate1)}`), n.Due1 ? h('span', { class: 'mono small' }, 'DUE ' + n.Due1) : null),
      h('div', { style: { whiteSpace: 'pre-wrap', marginTop: '6px' } }, n.Body1))) : [empty('NO NOTES YET')]));
  }
  if (canEdit) {
    el.append(h('div', { class: 'row no-print', style: { marginBottom: '10px' } }, h('button', { class: 'primary sm', on: { click: async () => {
      const r = await formModal({ title: 'ADD NOTE', fields: [
        { name: 'Type1', label: 'Type', type: 'select', required: true, options: noteTypes, value: noteTypes[0] },
        { name: 'Due1', label: 'Due / target date', type: 'date' },
        portalToggle ? { name: 'Visible1', label: 'Client can see it in the portal (on by default // untick to keep it inside KAM)', type: 'checkbox', value: 1 } : null,
        { name: 'Body1', label: 'Note', type: 'textarea', required: true, hint: hint || 'NEVER WRITE PASSWORDS OR KEYS HERE // USE THE ERP VAULT' },
      ], onSubmit: (v) => post('common', 'note_add', { ref, ...v }) });
      if (r) { toast('NOTE SAVED'); load(); }
    } } }, 'ADD NOTE →')));
  }
  el.append(list); await load();
}

export async function filesPanel(el, ref, { canEdit = true, kinds = FILE_KINDS, defaultKind = 'Other', portalToggle = false } = {}) {
  const box = h('div');
  async function load() {
    const rows = await get('common', 'files', { ref });
    box.replaceChildren(rows.length ? h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['KIND', 'NAME', 'CLASS', 'PORTAL', 'EXPIRES', 'ADDED', ''].map((x) => h('th', {}, x)))),
      h('tbody', {}, rows.map((f) => h('tr', {}, h('td', {}, chip(f.Kind1)), h('td', {}, f.Name1), h('td', {}, classBadge(f.Class1)), h('td', {}, f.Visible1 ? 'YES' : 'NO'), h('td', { class: 'mono' }, f.Expires1 || '—'),
        h('td', { class: 'mono small' }, `${f.Author || ''} · ${fmt.date(f.FILdate1)}`),
        h('td', {}, h('button', { class: 'sm', on: { click: () => download('common', f.FILid1) } }, f.Url1 ? 'OPEN →' : 'DOWNLOAD →')))))))
      : empty('NO FILES YET'));
  }
  if (canEdit) {
    const fields = (withFile) => [
      { name: 'Kind1', label: 'Kind', type: 'select', required: true, options: kinds, value: defaultKind },
      { name: 'Class1', label: 'Data class', type: 'select', required: true, options: CLASSES, value: portalToggle ? 'Internal' : 'Confidential', hint: portalToggle ? 'CLIENT WORK IS SHOWN TO THE CLIENT BY DEFAULT // RESTRICTED NEVER GOES TO THE PORTAL' : 'WHEN UNSURE, CONFIDENTIAL. RESTRICTED NEVER GOES TO THE PORTAL' },
      { name: 'Name1', label: 'Name', type: 'text', required: !withFile, hint: 'EVIDENCE: ClientID_TaskID_EvidenceType_YYYY-MM-DD_v01' },
      { name: 'Expires1', label: 'Expires', type: 'date' },
      portalToggle ? { name: 'Visible1', label: 'Client can see it in the portal (on by default // untick to keep it inside KAM)', type: 'checkbox', value: 1 } : null,
      withFile ? { name: 'file', label: 'File (PDF, PNG, JPG, DOCX, XLSX, CSV · max 10 MB)', type: 'file', required: true, full: true } : { name: 'Url1', label: 'Link (https://…)', type: 'url', required: true, full: true },
    ];
    el.append(h('div', { class: 'row no-print', style: { marginBottom: '10px' } },
      h('button', { class: 'primary sm', on: { click: async () => {
        const r = await formModal({ title: 'UPLOAD FILE', fields: fields(true), submitLabel: 'UPLOAD →', onSubmit: (v) => {
          if (v.file && v.file.size > 10 * 1024 * 1024) throw new Error('FILE IS LARGER THAN 10 MB');
          const { file, ...meta } = v; return upload('common', 'file_upload', { ref, ...meta }, file);
        } });
        if (r) { toast('FILE SAVED'); load(); }
      } } }, 'UPLOAD →'),
      h('button', { class: 'sm', on: { click: async () => {
        const r = await formModal({ title: 'ADD LINK', fields: fields(false), onSubmit: (v) => post('common', 'file_link', { ref, ...v }) });
        if (r) { toast('LINK SAVED'); load(); }
      } } }, 'ADD LINK →')));
  }
  el.append(box); await load();
}

export async function historyPanel(el, ref) {
  const rows = await get('common', 'history', { ref });
  if (!rows.length) { el.append(empty('NO HISTORY YET')); return; }
  el.append(h('ul', { class: 'timeline' }, rows.map((a) => h('li', {},
    h('div', { class: 'meta' }, `${fmt.dt(a.AUDdate1)} · ${(a.Actor || 'SYSTEM').toUpperCase()} · ${a.System1?.toUpperCase()} · ${a.Action1}`),
    a.After1 ? h('details', {}, h('summary', { class: 'mono small' }, 'CHANGES'), h('pre', { class: 'small', style: { whiteSpace: 'pre-wrap' } }, (a.Before1 ? 'BEFORE ' + a.Before1 + '\n' : '') + 'AFTER ' + a.After1)) : null))));
}

export async function tasksPanel(el, ref) {
  const rows = await get('common', 'tasks', { ref });
  el.append(rows.length ? taskTable(rows) : empty('NO LINKED TASKS'));
}

export function taskTable(rows, actionsFor) {
  return h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['TASK', 'TYPE', 'TITLE', 'TO', 'ASSIGNED', 'DUE', 'STATUS', ''].map((x) => h('th', {}, x)))),
    h('tbody', {}, rows.map((t) => h('tr', {}, h('td', { class: 'mono' }, 'TSK-' + t.TSKid1), h('td', {}, h('span', { class: 'chip ink' }, t.Type1 + (t.Level1 ? ' L' + t.Level1 : ''))),
      h('td', {}, t.Title1, t.Note1 ? h('div', { class: 'small muted', style: { whiteSpace: 'pre-wrap' } }, String(t.Note1).slice(0, 400)) : null),
      h('td', { class: 'mono' }, (t.ToSys1 || '').toUpperCase()), h('td', { class: 'small' }, t.AssignName || t.AssignType1 || '—'),
      h('td', {}, t.Status1 === 'Open' ? countdown(t.Due1) : h('span', { class: 'mono small' }, fmt.dt(t.Done1))), h('td', {}, chip(t.Status1)),
      h('td', {}, actionsFor ? actionsFor(t) : null))))));
}

export function issueButton(ref, toSys) {
  return h('button', { class: 'sm', on: { click: async () => {
    const r = await formModal({ title: 'RAISE ISSUE (L1)', intro: 'Escalation ladder: L1 Supervisor → L2 Division Manager → L3 Department Head → L4 CEO → L5 Board. Security incidents go straight to the CTO instead.',
      fields: [
        { name: 'Title1', label: 'Issue', type: 'text', required: true },
        { name: 'ToSys1', label: 'Send to system', type: 'select', required: true, options: ['ceo', 'cgo', 'coo', 'cfo', 'chro', 'cto'], value: toSys || app.system },
        { name: 'Note1', label: 'What, impact, what you need', type: 'textarea', required: true },
      ], onSubmit: (v) => post('common', 'issue_raise', { ref, ...v }) });
    if (r) toast('ISSUE RAISED // TSK-' + (r.TSKid1 || ''));
  } } }, 'RAISE ISSUE →');
}

/**
 * MY QUEUE: open tasks for me / my role / my position in this system.
 * handlers: { TYPE: (task) => void } opens the system's own screen for that task type.
 */
export async function myQueue(el, handlers = {}, { genericDone = ['ISSUE', 'CORRECTIVE'] } = {}) {
  let rows;
  try { rows = await get('common', 'queue'); } catch (e) { el.append(errorBox(e)); return; }
  if (!rows.length) { el.append(empty('NO OPEN ITEMS // QUEUE CLEAR')); return; }
  el.append(taskTable(rows, (t) => h('div', { class: 'row' },
    handlers[t.Type1] ? h('button', { class: 'sm primary', on: { click: () => handlers[t.Type1](t) } }, 'OPEN →') : null,
    genericDone.includes(t.Type1) && t.ToSys1 === app.system ? h('button', { class: 'sm', on: { click: async () => {
      const note = await confirmModal({ title: `MARK DONE // TSK-${t.TSKid1}`, body: t.Title1, reason: 'What was done (resolution)', confirmLabel: 'MARK DONE →' });
      if (note) { await post('common', 'task_done', { id: t.TSKid1, Note1: note }); toast('DONE'); rerender(); }
    } } }, 'DONE →') : null,
    t.Type1 === 'ISSUE' && t.ToSys1 === app.system && (t.Level1 || 1) < 5 ? h('button', { class: 'sm', on: { click: async () => {
      const note = await confirmModal({ title: `ESCALATE // TSK-${t.TSKid1} L${t.Level1 || 1} → L${(t.Level1 || 1) + 1}`, body: t.Title1, reason: 'Why it needs the next level', confirmLabel: 'ESCALATE →' });
      if (note) { await post('common', 'issue_escalate', { id: t.TSKid1, Note1: note }); toast('ESCALATED'); rerender(); }
    } } }, 'ESCALATE →') : null)));
}

/** A user <select> prefilled from common.users (names only from users_tb1). */
export async function userOptions(role) { return (await users(role)).map((u) => ({ value: u.Uid1, label: `${u.Unamefull1} · ${u.Title1 || u.Utype1}` })); }

/** Shows a new client login once (START CLIENT → and CREATE + LINK LOGIN →). */
export function showClientLogin(r, title) {
  if (!r?.tempPassword) return;
  modal({ title: 'CLIENT LOGIN // SHOWN ONCE', body: h('div', { class: 'stack' }, title ? h('div', { class: 'banner' }, title) : null,
    kv([['USERNAME', secret(r.Uname1, { big: false })], ['TEMPORARY PASSWORD', secret(r.tempPassword)]]),
    h('div', { class: 'banner warn' }, r.note)) });
}
