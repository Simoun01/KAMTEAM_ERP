// CHRO 08 // CASES: discipline (Philippine due process: first notice, 5+ days to respond, hearing when needed,
// second notice with the decision), grievances and employee relations. Confidential. The system records and
// reminds; it never decides a dismissal. Banner until setting chro.policy_approved = 1.
import { h, fmt, chip, card, kv, pageHead, dataTable, drawer, formModal, toast, countdown, classBadge, checklist, simpleTable, put } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { act, withReason, STAGES, RELIGION_HINT, policyBanner } from './lib.js';

const CASE_STATUSES = ['Open', 'Investigating', 'Notice Served', 'Response Received', 'Hearing', 'Decided', 'Closed'];

export async function cases(el, params) {
  const st = await get('cases', 'stages');
  el.append(pageHead('CHRO // 08 // CASES', 'Employee', 'relations', [app.can('chro.cases.manage') ? h('button', { class: 'primary', on: { click: newCase } }, 'OPEN A CASE →') : null]));
  el.append(policyBanner(st.policyApproved));
  el.append(h('div', { class: 'row' }, classBadge('Confidential'), h('span', { class: 'small muted' }, 'Only case handlers see cases. You never see a case about yourself or a grievance about your direct report. Opening a case is logged.')));
  el.append(dataTable({
    columns: [
      { label: 'CASE', render: (c) => h('span', { class: 'mono' }, 'CASE-' + c.CASid1) }, { key: 'Type1', label: 'TYPE' }, { label: 'STAGE', render: (c) => (c.Stage1 ? `${c.Stage1} · ${STAGES[c.Stage1]}` : '—') },
      { key: 'Unamefull1', label: 'EMPLOYEE' }, { key: 'Division1', label: 'DIV' }, { label: 'STATUS', sort: 'status', render: (c) => chip(c.Status1) },
      { label: 'RESPONSE DUE', sort: 'response', render: (c) => (c.Status1 === 'Notice Served' ? countdown(c.Response1 + ' 23:59:59') : fmt.date(c.Response1)) },
      { label: 'HEARING', render: (c) => fmt.date(c.Hearing1) }, { label: 'OPENED', sort: 'opened', render: (c) => fmt.date(c.CASdate1) },
    ],
    filters: [{ name: 'Status1', label: 'STATUS', options: [{ value: 'open', label: 'NOT CLOSED' }, { value: 'all', label: 'ALL' }, ...CASE_STATUSES] }, { name: 'Type1', label: 'TYPE', options: ['Discipline', 'Grievance', 'Relations'] }],
    initialFilters: { Status1: 'open' }, search: false,
    load: (p) => get('cases', 'list', p), onRow: (c) => openCase(c.CASid1),
  }));
  if (params[0] && /^\d+$/.test(params[0])) openCase(Number(params[0]));
}

async function newCase() {
  const people = (await get('employees', 'pick').catch(() => [])).filter((p) => p.AccountUid1 !== app.me.Uid1).map((p) => ({ value: p.EMPid1, label: `${p.Unamefull1} · ${p.Title1} · ${p.Code1}` }));
  const r = await formModal({
    title: 'OPEN A CASE', submitLabel: 'OPEN CASE →', wide: true,
    intro: 'Record facts, not conclusions. Discipline follows the stages of the Employee Manual; nobody is sanctioned on an accusation alone.',
    fields: [
      { name: 'EMPid1', label: 'Employee concerned', type: 'select', required: true, options: people },
      { name: 'Type1', label: 'Type', type: 'select', required: true, options: ['Discipline', 'Grievance', 'Relations'] },
      { name: 'Stage1', label: 'Discipline stage', type: 'select', options: Object.entries(STAGES).map(([k, v]) => ({ value: k, label: `${k} · ${v}` })) },
      { name: 'Incident1', label: 'Incident date', type: 'date' },
      { name: 'Allegation1', label: 'What happened (facts, rule concerned, evidence)', type: 'textarea', required: true, rows: 6, hint: 'Never paste passwords. ' + RELIGION_HINT },
      { name: 'Investigate', label: 'Start the investigation now', type: 'checkbox' },
    ],
    onSubmit: (v) => post('cases', 'create', { ...v, Stage1: v.Stage1 || null }),
  });
  if (r) { toast('CASE-' + r.CASid1 + ' OPENED'); location.hash = '#/cases/' + r.CASid1; rerender(); }
}

async function openCase(id) {
  const c = await get('cases', 'get', { id });
  const mg = app.can('chro.cases.manage');
  const disc = c.Type1 === 'Discipline';
  const due = disc && Number(c.Stage1) > 1;
  const actions = mg ? [
    c.Status1 === 'Open' ? h('button', { class: 'sm primary', on: { click: () => act('cases', 'investigate', { id }, 'INVESTIGATING') } }, 'START INVESTIGATION →') : null,
    disc && c.Status1 === 'Investigating' ? h('button', { class: 'sm primary', on: { click: () => serveNotice(c) } }, 'RECORD FIRST NOTICE SERVED →') : null,
    c.Status1 === 'Notice Served' ? h('button', { class: 'sm primary', on: { click: () => recordResponse(c) } }, 'RECORD RESPONSE →') : null,
    ['Response Received', 'Investigating'].includes(c.Status1) && disc ? h('button', { class: 'sm', on: { click: () => hearing(c) } }, 'SCHEDULE HEARING →') : null,
    disc && ['Open', 'Investigating'].includes(c.Status1) ? h('button', { class: 'sm', on: { click: () => stage(c) } }, 'SET STAGE →') : null,
    app.canAny(['chro.cases.decide', 'chro.cases.manage']) && ['Open', 'Investigating', 'Response Received', 'Hearing'].includes(c.Status1) ? h('button', { class: 'sm', on: { click: () => decide(c) } }, 'RECORD DECISION →') : null,
    c.Status1 === 'Decided' ? h('button', { class: 'sm', on: { click: () => withReason(`CLOSE CASE-${id}`, 'cases', 'close', { id }, { label: 'Closing note (follow-up done)', confirmLabel: 'CLOSE CASE →', msg: 'CLOSED' }) } }, 'CLOSE →') : null,
    h('button', { class: 'sm danger', on: { click: () => withReason('RETALIATION CONCERN', 'cases', 'retaliation', { id }, { label: 'What happened to the reporter or a witness', danger: true, confirmLabel: 'SEND TO CHRO →', msg: 'SENT TO THE CHRO' }) } }, 'RETALIATION CONCERN →'),
  ] : [];
  const steps = due ? checklist([
    { label: 'Incident report and evidence on file', ok: c.files >= 1 },
    { label: `First written notice served${c.Notice1 ? ' ' + c.Notice1 : ''}`, ok: !!c.Notice1 },
    { label: `At least 5 calendar days to respond (from ${c.minResponse || '—'})`, ok: c.Response1 ? c.Response1 >= (c.minResponse || '') : null },
    { label: 'Response received, or the deadline lapsed', ok: ['Response Received', 'Hearing', 'Decided', 'Closed'].includes(c.Status1) },
    { label: 'Hearing held when requested, facts disputed or rules require it', ok: c.Hearing1 ? c.Hearing1 <= new Date().toISOString().slice(0, 10) : null },
    { label: 'Second written notice (findings and decision) on file', ok: c.files >= 2 && !!c.Decided1 },
  ]) : null;
  drawer({
    title: `CASE-${c.CASid1} // ${c.Type1.toUpperCase()}`, subtitle: `${c.Unamefull1} · ${c.Code1} · ${c.Title1} · ${c.Status1}`, actions,
    tabs: [
      { id: 'case', label: 'CASE', render: (x) => put(x, policyBanner(c.policyApproved),
        c.responseOverdue ? h('div', { class: 'banner warn' }, '▲ THE RESPONSE DEADLINE HAS PASSED // RECORD THE RESPONSE OR ITS LAPSE') : null,
        kv([['TYPE', c.Type1], ['STAGE', c.Stage1 ? `${c.Stage1} · ${STAGES[c.Stage1]}` : '—'], ['EMPLOYEE', `${c.Unamefull1} · ${c.Code1} · ${c.Division1}`], ['STATUS', chip(c.Status1)], ['INCIDENT', fmt.date(c.Incident1)],
          ['OPENED BY', `${c.OpenedBy} · ${fmt.dt(c.CASdate1)}`], ['FIRST NOTICE', fmt.date(c.Notice1)], ['RESPONSE DUE', fmt.date(c.Response1)], ['HEARING', fmt.date(c.Hearing1)], ['FILES', String(c.files)],
          ['DECIDED', c.Decided1 ? `${c.Decided1} · ${c.DecidedBy}` : '—']]),
        card('ALLEGATION / CONCERN', h('div', { style: { whiteSpace: 'pre-wrap' } }, c.Allegation1)),
        c.Decision1 ? card('DECISION', h('div', { style: { whiteSpace: 'pre-wrap' } }, c.Decision1)) : null,
        steps ? card('DUE PROCESS', steps) : null,
        c.priorCases?.length ? card('PRIOR CASES (SAME EMPLOYEE)', simpleTable([{ label: 'CASE', render: (p) => 'CASE-' + p.CASid1 }, { key: 'Type1', label: 'TYPE' }, { label: 'STAGE', render: (p) => p.Stage1 || '—' }, { label: 'STATUS', render: (p) => chip(p.Status1) }, { label: 'DECIDED', render: (p) => fmt.date(p.Decided1) }], c.priorCases)) : null) },
      { id: 'record', label: 'NOTES · FILES · HISTORY · TASKS', render: (x) => x.append(recordPanels('chro_cases_tb1:' + id, { canEdit: mg, kinds: ['Evidence', 'Acknowledgment', 'Other'], defaultKind: 'Evidence', hint: RELIGION_HINT })) },
    ],
  });
}

async function serveNotice(c) {
  const today = new Date().toISOString().slice(0, 10);
  const r = await formModal({ title: `FIRST WRITTEN NOTICE // CASE-${c.CASid1}`, submitLabel: 'RECORD NOTICE →',
    intro: 'Upload the incident report / evidence and the signed notice to FILES first. The notice states the facts and the rule, and gives at least 5 calendar days to answer in writing.',
    fields: [{ name: 'Notice1', label: 'Served on', type: 'date', required: true, value: today }, { name: 'Response1', label: 'Response due (≥ 5 days later)', type: 'date', required: true, validate: (v, all) => (all.Notice1 && v < new Date(new Date(all.Notice1).getTime() + 5 * 864e5).toISOString().slice(0, 10) ? 'AT LEAST 5 CALENDAR DAYS' : null) }],
    onSubmit: (v) => post('cases', 'notice', { id: c.CASid1, ...v }) });
  if (r) { toast('NOTICE SERVED'); rerender(); }
}
async function recordResponse(c) {
  const r = await formModal({ title: `RESPONSE // CASE-${c.CASid1}`, submitLabel: 'SAVE →', intro: `Response due ${c.Response1}. A lapse can be recorded only after that date.`,
    fields: [{ name: 'Received', label: 'A written response was received', type: 'checkbox', value: 1 }, { name: 'Note1', label: 'Summary of the response (or: no response by the deadline)', type: 'textarea', required: true, hint: RELIGION_HINT }],
    onSubmit: (v) => post('cases', 'response', { id: c.CASid1, ...v }) });
  if (r) { toast('RECORDED'); rerender(); }
}
async function hearing(c) {
  const r = await formModal({ title: `HEARING // CASE-${c.CASid1}`, submitLabel: 'SCHEDULE →', intro: 'Needed when the employee asks in writing, facts are disputed, or company rules require it. The employee may bring a representative.',
    fields: [{ name: 'Hearing1', label: 'Hearing date', type: 'date', required: true }, { name: 'Note1', label: 'Why a hearing / who attends', type: 'textarea', required: true }],
    onSubmit: (v) => post('cases', 'hearing', { id: c.CASid1, ...v }) });
  if (r) { toast('HEARING SCHEDULED'); rerender(); }
}
async function stage(c) {
  const r = await formModal({ title: `STAGE // CASE-${c.CASid1}`, fields: [{ name: 'Stage1', label: 'Stage', type: 'select', required: true, options: Object.entries(STAGES).map(([k, v]) => ({ value: k, label: `${k} · ${v}` })), value: c.Stage1 ? String(c.Stage1) : '' },
    { name: 'Note1', label: 'Why this stage (prior cases, gravity)', type: 'textarea', required: true }], onSubmit: (v) => post('cases', 'stage_set', { id: c.CASid1, ...v }) });
  if (r) { toast('STAGE SET'); rerender(); }
}
async function decide(c) {
  const disc = c.Type1 === 'Discipline' && Number(c.Stage1) > 1;
  const r = await formModal({ title: `DECISION // CASE-${c.CASid1}`, submitLabel: 'RECORD DECISION →', wide: true,
    intro: h('div', { class: 'stack' }, policyBanner(c.policyApproved), disc ? h('p', { class: 'small' }, 'Decide only after the response (or its lapse) and the hearing if one was needed. Upload the second written notice (findings and decision) to FILES first. The person who opened the case does not decide it.') : null,
      Number(c.Stage1) === 5 ? h('div', { class: 'banner warn' }, 'A DISMISSAL IS A HUMAN DECISION. THE SYSTEM ONLY RECORDS IT; SEPARATION IS STARTED SEPARATELY IN 09 // SEPARATION.') : null),
    fields: [
      disc ? { name: 'HearingNeeded', label: 'A hearing was required (requested in writing, facts disputed, or rules require it)', type: 'checkbox' } : null,
      { name: 'Decision1', label: 'Findings and decision', type: 'textarea', required: true, rows: 6, hint: RELIGION_HINT },
    ],
    onSubmit: (v) => post('cases', 'decide', { id: c.CASid1, ...v }) });
  if (r) { toast(r.message || 'DECIDED'); rerender(); }
}
