// CTO 06 // INCIDENTS (cto_security_tb1 Kind Incident; KT-IT-005): intake from SECURITY tasks, severity timers,
// phase stepper, timeline notes, evidence (never deleted), client notice (CLIENT_NOTICE → COO), NPC 72-hour decision
// (CEO_APPROVAL for regulator notices), post-incident review with ISSUE actions.
import { h, fmt, chip, card, kv, pageHead, tabset, dataTable, simpleTable, drawer, formModal, toast, empty, countdown, put } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { act, withReason, sevChip, nowLocal } from './lib.js';

const SEVS = ['Critical', 'High', 'Medium', 'Low'];
const TYPES = ['Outage', 'Security', 'Data Breach', 'Integration', 'Lost Device'];
const ORDER = ['Open', 'Investigating', 'Contained', 'Resolved', 'Closed'];
const PHASES = ['DETECT & REPORT', 'ASSESS', 'CONTAIN', 'KEEP EVIDENCE', 'ERADICATE & RECOVER', 'NOTIFY', 'CLOSE & REVIEW'];

export async function incidents(el, params) {
  const manage = app.can('cto.security.manage');
  el.append(pageHead('CTO // 06 // INCIDENTS', 'Incident', 'response', [manage ? h('button', { class: 'primary', on: { click: () => openIncident() } }, 'OPEN INCIDENT →') : null]));
  el.append(h('div', { class: 'banner warn' }, 'WHEN UNSURE, RATE ONE LEVEL HIGHER. NEVER DELETE EVIDENCE. NEVER GUESS OR DOWNPLAY IN A CLIENT NOTICE.'));
  el.append(tabset([
    { id: 'list', label: 'INCIDENTS', render: (x) => list(x, {}) },
    manage ? { id: 'intake', label: 'INTAKE (SECURITY TASKS)', render: intake } : null,
    { id: 'breach', label: 'BREACH RECORDS (PERSONAL DATA)', render: (x) => list(x, { personal: 1 }) },
    { id: 'timers', label: 'SEVERITY TIMERS', render: timersHelp },
  ], params[0] === 'intake' ? 'intake' : 'list'));
  if (params[0] && /^\d+$/.test(params[0])) openDrawer(Number(params[0]));
}

function list(el, base) {
  el.append(dataTable({
    columns: [
      { key: 'Code1', label: 'CODE', mono: true, sort: 'code' }, { label: 'SEV', sort: 'severity', render: (r) => sevChip(r.Severity1) }, { key: 'Type1', label: 'TYPE' }, { key: 'Title1', label: 'TITLE' },
      { key: 'Company1', label: 'CLIENT' }, { label: 'PERSONAL DATA', render: (r) => (r.PersonalData1 === 'Yes' ? h('span', { class: 'chip r' }, '■ YES') : r.PersonalData1 || '—') },
      { label: 'OPENED', sort: 'opened', render: (r) => fmt.dt(r.Opened1) }, { label: 'STATUS', sort: 'status', render: (r) => chip(r.Status1) },
      { label: 'TIMERS', render: (r) => (r.timers?.late ? h('span', { class: 'chip r' }, '■ LATE') : ['Resolved', 'Closed'].includes(r.Status1) ? '—' : h('span', { class: 'chip g' }, '● ON TIME')) },
    ],
    filters: [{ name: 'severity', label: 'SEVERITY', options: SEVS }, { name: 'status', label: 'STATUS', options: ORDER }, { name: 'type', label: 'TYPE', options: TYPES }, { name: 'open', label: 'OPEN', options: [{ value: '1', label: 'OPEN ONLY' }] }],
    load: (p) => get('security', 'list', { kind: 'Incident', ...base, ...p }), onRow: (r) => openDrawer(r.SECid1),
  }));
}

async function intake(el) {
  const rows = await get('security', 'intake');
  el.append(rows.length ? simpleTable([
    { label: 'TASK', render: (t) => 'TSK-' + t.TSKid1, mono: true }, { key: 'Title1', label: 'REPORT' }, { key: 'FromName', label: 'REPORTED BY' }, { label: 'FROM', render: (t) => t.FromSys1.toUpperCase() },
    { label: 'RECEIVED', render: (t) => fmt.dt(t.TSKdate1) },
    { label: '', render: (t) => h('div', { class: 'row' }, h('button', { class: 'sm primary', on: { click: (e) => { e.stopPropagation(); openIncident(t); } } }, 'OPEN INCIDENT →'),
      h('button', { class: 'sm', on: { click: (e) => { e.stopPropagation(); notIncident(t); } } }, 'NOT AN INCIDENT →')) },
  ], rows, { onRow: (t) => showReport(t) }) : empty('NO NEW SECURITY REPORTS'));
}

/** Close a report that is not an incident; the reply shows in the reporter's SECURITY REPORTS stream. */
async function notIncident(t) {
  const r = await formModal({ title: `TSK-${t.TSKid1} // NOT AN INCIDENT`, submitLabel: 'SEND REPLY & CLOSE →',
    intro: 'Only when nothing was exposed, changed or lost. The reporter and their department chief see this reply in their SECURITY REPORTS stream, so write it for them. Thank them for reporting.',
    fields: [{ name: 'Reply1', label: 'Reply to the reporter', type: 'textarea', rows: 3, required: true, placeholder: 'e.g. Thanks! This was a phishing email; it was blocked and nothing was exposed. Delete it if you see it again.' }],
    onSubmit: (v) => post('security', 'intake_dismiss', { TSKid1: t.TSKid1, ...v }) });
  if (r) { toast(r.message || 'CLOSED'); rerender(); }
}

function showReport(t) {
  let d = {}; try { d = JSON.parse(t.Note1 || '{}'); } catch { d = { what: t.Note1 }; }
  drawer({ title: `TSK-${t.TSKid1} // SECURITY REPORT`, subtitle: t.Title1, actions: [h('button', { class: 'primary sm', on: { click: () => openIncident(t) } }, 'OPEN INCIDENT →'), h('button', { class: 'sm', on: { click: () => notIncident(t) } }, 'NOT AN INCIDENT →')],
    content: kv([['WHAT', d.what || t.Note1], ['WHEN', d.when], ['AFFECTED', d.affected], ['PERSONAL DATA', d.personalData], ['FROM SYSTEM', d.reportedFrom || t.FromSys1], ['REF', t.Ref1], ['REPORTED BY', t.FromName]]) });
}

async function openIncident(task) {
  let d = {}; if (task) { try { d = JSON.parse(task.Note1 || '{}'); } catch { d = {}; } }
  const clients = await get('assets', 'clients').catch(() => []);
  const r = await formModal({
    title: 'OPEN INCIDENT', submitLabel: 'OPEN INCIDENT →', wide: true, ctx: { users: (role) => get('common', 'users', { role }) },
    intro: 'Opened = when KAM learned of it. The code INC-YYYY-### is assigned automatically and the timers start.',
    fields: [
      { name: 'Title1', label: 'Title', required: true, value: task ? task.Title1.replace(/^SECURITY( REPORT| DEFECT)? \/\/ /, '') : '' },
      { name: 'Severity1', label: 'Severity', type: 'select', required: true, options: SEVS.map((s, i) => ({ value: s, label: `S${i + 1} ${s}` })), value: 'High' },
      { name: 'Type1', label: 'Type', type: 'select', required: true, options: TYPES },
      { name: 'Source1', label: 'Source', type: 'select', required: true, options: ['Staff', 'Monitoring', 'QA Escalation', 'Client'], value: task?.FromSys1 === 'coo' ? 'QA Escalation' : 'Staff' },
      { name: 'PersonalData1', label: 'Personal data involved', type: 'select', required: true, options: ['Yes', 'No', 'Unknown'], value: d.personalData || 'Unknown' },
      { name: 'Opened1', label: 'When KAM learned of it', type: 'datetime-local', required: true, value: task ? String(task.TSKdate1).slice(0, 16).replace(' ', 'T') : nowLocal() },
      { name: 'CLIid1', label: 'Affected client', type: 'select', options: clients.map((c) => ({ value: c.CLIid1, label: c.Company1 })) },
      { name: 'OwnerUid1', label: 'Incident owner', type: 'user', value: app.me.Uid1 },
      { name: 'Ref1', label: 'Related record (table:id)', value: task && /_tb1:\d+$/.test(task.Ref1) && !task.Ref1.startsWith('users_tb1') ? task.Ref1 : '' },
      { name: 'Notes1', label: 'What happened / systems affected', type: 'textarea', value: d.what ? `${d.what}${d.affected ? '\nAffected: ' + d.affected : ''}` : '' },
    ],
    onSubmit: (v) => post('security', 'incident_open', { ...v, ...(task ? { TSKid1: task.TSKid1 } : {}) }),
  });
  if (r) { toast('INCIDENT OPENED'); location.hash = '#/incidents/' + r.SECid1; }
}

async function openDrawer(id) {
  const r = await get('security', 'get', { id });
  const manage = app.can('cto.security.manage');
  const dpo = app.can('cto.privacy.manage');
  const t = r.timers || {};
  const ref = 'cto_security_tb1:' + r.SECid1;
  const next = ORDER.slice(ORDER.indexOf(r.Status1) + 1);
  const stepper = h('ol', { class: 'row mono small', style: { listStyle: 'none', padding: 0, flexWrap: 'wrap', gap: '6px' } },
    PHASES.map((p, i) => h('li', { class: 'chip ' + (i < (r.phase || 0) ? 'g' : i === (r.phase || 0) ? 'a' : 'grey') }, `${i + 1} ${p}`)));
  drawer({
    title: `${r.Code1} // ${r.Title1}`, subtitle: `${t.sev || ''} ${r.Severity1} · ${r.Type1} · ${r.Status1}`,
    actions: manage ? [
      ...next.map((to) => h('button', { class: 'sm' + (to === 'Closed' ? ' danger' : to === 'Contained' ? ' primary' : ''), on: { click: () => withReason(`${r.Code1}: ${r.Status1} → ${to}`, 'security', 'incident_status', { id, Status1: to }, { label: 'Timeline note (what was done)', confirmLabel: `SET ${to.toUpperCase()} →`, msg: 'STATUS SET', after: () => reopen(id) }) } }, `${to.toUpperCase()} →`)),
      h('button', { class: 'sm', on: { click: () => timeline(id) } }, 'ADD TIMELINE UPDATE →'),
      h('button', { class: 'sm', on: { click: () => update(r) } }, 'EDIT →'),
      r.CLIid1 && !r.ClientNotified1 ? h('button', { class: 'sm', on: { click: () => clientNotice(r) } }, 'CLIENT NOTICE →') : null,
      r.clientNotice && r.clientNotice.Status1 === 'Done' && !r.ClientNotified1 ? h('button', { class: 'sm', on: { click: () => act('security', 'notice_sync', { id }, 'CLIENT NOTIFIED RECORDED', () => reopen(id)) } }, 'RECORD CLIENT NOTIFIED →') : null,
      r.PersonalData1 === 'Yes' && dpo && !r.ceoApproval ? h('button', { class: 'sm', on: { click: () => withReason(`ASK CEO TO APPROVE NPC NOTICE // ${r.Code1}`, 'security', 'npc_request', { id }, { label: 'Why notify the NPC', confirmLabel: 'SEND TO CEO →', msg: 'CEO_APPROVAL SENT', after: () => reopen(id) }) } }, 'NPC: ASK CEO →') : null,
      r.PersonalData1 === 'Yes' && dpo ? h('button', { class: 'sm', on: { click: () => npcRecord(r) } }, 'RECORD NPC DECISION →') : null,
      ['Resolved', 'Contained'].includes(r.Status1) && !r.Reviewed1 ? h('button', { class: 'sm', on: { click: () => review(r) } }, 'POST-INCIDENT REVIEW →') : null,
    ] : [],
    tabs: [
      { id: 's', label: 'SUMMARY', render: (x) => put(x, stepper,
        t.late ? h('div', { class: 'banner red' }, '■ A TIMER IS LATE') : null,
        r.AiLimit1 ? h('div', { class: 'banner warn' }, 'AI RESTRICTED // ' + r.AiLimit1) : null,
        h('div', { class: 'grid g4' },
          card('START WORK BY', countdown(t.startBy)), card('CONTAIN BY', r.Contained1 ? h('span', { class: 'chip ' + (t.containMet ? 'g' : 'r') }, (t.containMet ? '● MET ' : '■ MISSED ') + fmt.dt(r.Contained1)) : countdown(t.containBy)),
          card('NEXT UPDATE BY', t.nextUpdateBy ? countdown(t.nextUpdateBy) : '—'),
          card('NPC DECISION (72 H)', t.npcBy ? (r.NpcNotified1 ? h('span', { class: 'chip g' }, '● NOTIFIED ' + fmt.dt(r.NpcNotified1)) : countdown(t.npcBy)) : 'NOT PERSONAL DATA')),
        kv([['SEVERITY', sevChip(r.Severity1)], ['STATUS', chip(r.Status1)], ['PERSONAL DATA', r.PersonalData1], ['CLIENT', r.Company1], ['OWNER', r.OwnerName], ['REPORTER', r.Reporter],
          ['OPENED (LEARNED OF)', fmt.dt(r.Opened1)], ['CONTAINED', fmt.dt(r.Contained1)], ['RESOLVED', fmt.dt(r.Resolved1)], ['CLIENT NOTIFIED', fmt.dt(r.ClientNotified1)],
          ['NPC NOTIFIED', fmt.dt(r.NpcNotified1)], ['SUBJECTS NOTIFIED', fmt.dt(r.SubjectsNotified1)], ['POST-INCIDENT REVIEW', r.Reviewed1 ? fmt.dt(r.Reviewed1) : (t.reviewBy ? countdown(t.reviewBy) : '—')],
          ['RELATED', r.Ref1], ['EVIDENCE FILES', r.evidence]]),
        card('WHO IS TOLD', h('div', { class: 'row' }, (r.notify || []).map((n) => h('span', { class: 'chip ink' }, n)))),
        r.clientNotice ? card('CLIENT NOTICE (COO → ACCOUNT MANAGER)', kv([['TASK', 'TSK-' + r.clientNotice.TSKid1], ['DUE', r.clientNotice.Status1 === 'Open' ? countdown(r.clientNotice.Due1) : fmt.dt(r.clientNotice.Done1)], ['STATUS', chip(r.clientNotice.Status1)]])) : null,
        r.ceoApproval ? card('CEO APPROVAL (REGULATOR NOTICE)', kv([['TASK', 'TSK-' + r.ceoApproval.TSKid1], ['STATUS', chip(r.ceoApproval.Status1)]])) : null,
        r.Notes1 ? card('DETAILS', h('div', { style: { whiteSpace: 'pre-wrap' } }, r.Notes1)) : null) },
      { id: 'r', label: 'TIMELINE / EVIDENCE / HISTORY', render: (x) => x.append(recordPanels(ref, { canEdit: manage, noteTypes: ['Timeline', 'Internal', 'Review', 'Comment'], defaultKind: 'Incident Evidence', hint: 'TIMELINE: WHAT WAS DONE, WHEN, BY WHOM. NEVER PASTE CREDENTIALS OR RAW PERSONAL DATA.' })) },
    ],
  });
}

function reopen(id) { document.querySelectorAll('.drawer, .scrim').forEach((n) => n.remove()); rerender(); setTimeout(() => openDrawer(id), 50); }

async function timeline(id) {
  const r = await formModal({ title: 'TIMELINE UPDATE', fields: [{ name: 'Body1', label: 'What was done / found (no credentials)', type: 'textarea', required: true }], onSubmit: (v) => post('common', 'note_add', { ref: 'cto_security_tb1:' + id, Type1: 'Timeline', Body1: v.Body1 }) });
  if (r) { toast('TIMELINE UPDATED // NEXT UPDATE TIMER RESET'); reopen(id); }
}

async function update(r) {
  const v = await formModal({ title: `EDIT // ${r.Code1}`, ctx: { users: (role) => get('common', 'users', { role }) },
    fields: [
      { name: 'Severity1', label: 'Severity', type: 'select', options: SEVS, value: r.Severity1 }, { name: 'Type1', label: 'Type', type: 'select', options: TYPES, value: r.Type1 },
      { name: 'PersonalData1', label: 'Personal data involved', type: 'select', options: ['Yes', 'No', 'Unknown'], value: r.PersonalData1 }, { name: 'OwnerUid1', label: 'Owner', type: 'user', value: r.OwnerUid1 },
      { name: 'Notes1', label: 'Root cause / actions / details', type: 'textarea', value: r.Notes1 },
    ], onSubmit: (x) => post('security', 'incident_update', { id: r.SECid1, ...x }) });
  if (v) { toast('SAVED'); reopen(r.SECid1); }
}

async function clientNotice(r) {
  const v = await formModal({
    title: `CLIENT NOTICE // ${r.Code1} → ${r.Company1}`, wide: true, submitLabel: 'SEND TO ACCOUNT MANAGER →',
    intro: 'Creates a CLIENT_NOTICE task to the COO system for the client\'s Account Manager. Personal data: 24 hours from confirmation and the CEO approves; client system down: 2 hours then every 2 hours; service affected: 1 business day. Never guess or downplay.',
    fields: [
      { name: 'reason', label: 'Why we notify', type: 'select', required: true, options: [{ value: 'personal', label: 'Personal data exposed (24 h, CEO approves)' }, { value: 'down', label: 'Client system down (2 h)' }, { value: 'service', label: 'Service affected (1 business day)' }], value: r.PersonalData1 === 'Yes' ? 'personal' : r.Severity1 === 'Critical' ? 'down' : 'service' },
      { name: 'what', label: 'What happened', type: 'textarea', required: true }, { name: 'when', label: 'When', required: true, value: fmt.dt(r.Opened1) },
      { name: 'affected', label: 'What was affected', type: 'textarea', required: true }, { name: 'done', label: 'What KAM has done', type: 'textarea', required: true },
      { name: 'clientShould', label: 'What the client should do', type: 'textarea', required: true }, { name: 'contact', label: 'Contact', required: true },
      { name: 'unknown', label: 'What is still unknown', type: 'textarea', required: true },
    ],
    onSubmit: (x) => post('security', 'client_notice', { id: r.SECid1, ...x }),
  });
  if (v) { toast('CLIENT NOTICE TASK CREATED'); reopen(r.SECid1); }
}

async function npcRecord(r) {
  const v = await formModal({ title: `NPC DECISION // ${r.Code1}`, submitLabel: 'RECORD DECISION →',
    intro: 'KAM as controller: decide within 72 hours of Opened. Notices to the regulator need an Approved CEO_APPROVAL. Every breach is kept for the NPC annual report, reported or not. As a processor, KAM tells the client within 24 hours instead.',
    fields: [{ name: 'decision', label: 'Decision', type: 'select', required: true, options: ['Notify', 'Do not notify'] }, { name: 'reason', label: 'Reason (DPO)', type: 'textarea', required: true },
      { name: 'NpcNotified1', label: 'NPC notified at', type: 'datetime-local' }, { name: 'SubjectsNotified1', label: 'Data subjects notified at', type: 'datetime-local' }],
    onSubmit: (x) => post('security', 'npc_record', { id: r.SECid1, ...x }) });
  if (v) { toast('NPC DECISION RECORDED'); reopen(r.SECid1); }
}

async function review(r) {
  const users = await get('common', 'users');
  const rows = h('div', { class: 'stack' });
  const addRow = () => rows.append(h('div', { class: 'row action-row' },
    h('input', { type: 'text', placeholder: 'Action', 'aria-label': 'Action', style: { flex: 2 } }),
    h('select', { 'aria-label': 'Owner' }, h('option', { value: '' }, 'OWNER…'), users.map((u) => h('option', { value: u.Uid1 }, u.Unamefull1))),
    h('input', { type: 'date', 'aria-label': 'Due' })));
  addRow();
  const v = await formModal({ title: `POST-INCIDENT REVIEW // ${r.Code1}`, wide: true, submitLabel: 'RECORD REVIEW →',
    intro: h('div', {}, h('p', { class: 'small muted' }, 'Blameless and process-focused: what happened, why, what we change. Each action becomes an ISSUE task with an owner and due date.'), rows, h('button', { type: 'button', class: 'sm', on: { click: addRow } }, 'ADD ACTION →')),
    fields: [{ name: 'Note1', label: 'Summary (root cause, what worked, what to change)', type: 'textarea', required: true }],
    onSubmit: (x) => {
      const actions = [...rows.querySelectorAll('.action-row')].map((row) => { const [t, o, d] = row.querySelectorAll('input, select'); return { Title1: t.value.trim(), AssignUid1: o.value, Due1: d.value }; }).filter((a) => a.Title1);
      if (actions.some((a) => !a.AssignUid1 || !a.Due1)) throw new Error('EVERY ACTION NEEDS AN OWNER AND A DUE DATE');
      return post('security', 'review', { id: r.SECid1, Note1: x.Note1, actions });
    } });
  if (v) { toast('REVIEW RECORDED'); reopen(r.SECid1); }
}

function timersHelp(el) {
  el.append(simpleTable([{ key: 's', label: 'SEVERITY' }, { key: 'a', label: 'START WORK WITHIN' }, { key: 'b', label: 'UPDATE EVERY' }, { key: 'c', label: 'CONTAIN WITHIN' }, { key: 'd', label: 'WHO IS TOLD' }], [
    { s: 'S1 Critical (data exposed, client system down, account takeover)', a: '1 hour, any time', b: '2 hours', c: '4 hours', d: 'CTO, CEO, COO, DPO immediately' },
    { s: 'S2 High (exploited weakness, major feature down, lost laptop)', a: '4 business hours', b: '1 business day', c: '1 business day', d: 'CTO, COO' },
    { s: 'S3 Medium', a: '1 business day', b: '2 business days', c: '5 business days', d: 'CTO' },
    { s: 'S4 Low', a: '2 business days', b: 'On closure', c: '10 business days', d: 'Weekly report' },
  ]), h('p', { class: 'small muted' }, 'Business hours come from setting it.business_hours (default Mon–Fri 09:00–18:00 PHT, proposed). S1 runs around the clock. A failed backup or restore test automatically opens an S3.'));
}
