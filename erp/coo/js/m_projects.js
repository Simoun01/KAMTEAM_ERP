// COO 02 // PROJECTS & TASKS (PM). Project page (tasks by status, milestones, budget vs actual hours, team, weekly health,
// package workstream templates) and the TASK RECORD (B4) with its explicit status moves: START → · SUBMIT FOR QA → ·
// BLOCK → · HOLD → · CANCEL → · RESUME →. Completed comes only from QA (and client acceptance where required).
import { h, fmt, chip, card, stat, simpleTable, dataTable, pageHead, tabset, formModal, kv, toast, confirmModal, countdown, seenMark } from '../../shared/ui/ui.js';
import { app, get, post, users, upload, rerender } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { clientPictures } from '../../shared/ui/pictures.js';
import { billLaterBanner } from './m_onboarding.js';
import { DLV_STATUSES, PRJ_STATUSES, PRIORITIES, PACKAGES, act, withReason, tid, banner, flag, ragFlag, health, pkgTag, taskStatus, aiBanner, late, NOT_ACCEPTANCE } from './lib.js';

const ctx = { users };

export async function projects(el, params = []) {
  if (params[0] === 'task' && params[1]) { await taskPage(el, Number(params[1])); return; }
  if (params[0] && /^\d+$/.test(params[0])) { await projectPage(el, Number(params[0])); return; }
  el.append(pageHead('COO // 02 // PROJECTS & TASKS', 'Projects &', 'tasks'));
  el.append(tabset([
    app.can('coo.projects.view') ? { id: 'list', label: 'PROJECTS', render: list } : null,
    { id: 'board', label: 'TASK BOARD', render: board },
    { id: 'tasks', label: 'TASK LIST', render: taskList },
  ], params[0] === 'board' ? 'board' : undefined));
}

async function list(el) {
  el.append(dataTable({
    load: (p) => get('projects', 'list', p), sort: '-start',
    filters: [{ name: 'status', label: 'STATUS', options: PRJ_STATUSES }, { name: 'package', label: 'PACKAGE', options: PACKAGES }, { name: 'health', label: 'HEALTH', options: [{ value: 'G', label: 'GREEN' }, { value: 'A', label: 'AMBER' }, { value: 'R', label: 'RED' }] },
      { name: 'mine', label: 'MINE', options: [{ value: '1', label: 'MY PROJECTS' }] }],
    columns: [{ key: 'Code1', label: 'PROJECT', mono: true, sort: 'code' }, { key: 'Company1', label: 'CLIENT', sort: 'client' }, { label: 'PACKAGE', render: (p) => pkgTag(p.Package1, '') },
      { key: 'PmName', label: 'PM' }, { label: 'STATUS', render: (p) => chip(p.Status1), sort: 'status' }, { label: 'HEALTH', render: (p) => health(p.Health1), sort: 'health' },
      { label: 'OPEN / OVERDUE / BLOCKED', render: (p) => `${p.openTasks} / ${p.overdue} / ${p.blocked}` }, { label: 'HOURS (APPROVED / BUDGET)', render: (p) => `${fmt.num(p.actualHrs, 1)} / ${fmt.num(p.BudgetHrs1, 0)}` },
      { label: 'DUE', render: (p) => fmt.date(p.Due1), sort: 'due' }, { label: '', render: (p) => (p.AiLimit1 ? flag('A', 'AI RESTRICTED') : null) }],
    onRow: (p) => { location.hash = '#/projects/' + p.PRJid1; },
  }));
}

async function board(el) {
  const st = { mine: app.can('coo.projects.view') ? '' : '1', project: '' };
  const box = h('div');
  const sel = h('select', { 'aria-label': 'Filter' }, h('option', { value: '' }, 'ALL TASKS IN MY SCOPE'), h('option', { value: '1' }, 'ONLY MY TASKS'));
  sel.value = st.mine;
  const load = async () => {
    const rows = await get('projects', 'board', { mine: st.mine });
    box.replaceChildren(h('div', { class: 'kanban' }, DLV_STATUSES.map((s) => {
      const items = rows.filter((t) => t.Status1 === s);
      return h('div', { class: 'col' }, h('h4', {}, h('span', {}, s), h('span', {}, String(items.length))),
        ...items.slice(0, 60).map((t) => h('div', { class: 'item', tabindex: 0, on: { click: () => { location.hash = '#/projects/task/' + t.DLVid1; }, keydown: (e) => { if (e.key === 'Enter') location.hash = '#/projects/task/' + t.DLVid1; } } },
          h('div', { class: 'mono small' }, `T-${t.DLVid1} · ${t.Project}`), h('div', {}, t.Title1),
          h('div', { class: 'small muted' }, `${t.ProducerName} · DUE ${fmt.date(t.Due1)}`),
          h('div', {}, t.step ? h('span', { class: 'chip grey' }, t.step) : null, t.overdue ? flag('R', 'OVERDUE') : null, t.security ? flag('R', 'CTO REVIEW') : null, Number(t.Technical1) ? h('span', { class: 'chip grey' }, 'TECH') : null))),
        items.length > 60 ? h('div', { class: 'small muted' }, `+${items.length - 60} MORE // USE THE TASK LIST`) : null);
    })));
  };
  sel.addEventListener('change', () => { st.mine = sel.value; load(); });
  el.append(h('div', { class: 'row' }, sel, h('span', { class: 'small muted' }, 'Completed (last 14 days) and Cancelled (last 30 days) only. Only verified Completed tasks count as accomplishments.')), box);
  await load();
}

async function taskList(el) {
  el.append(dataTable({
    load: (p) => get('projects', 'tasks', p), sort: 'due',
    filters: [{ name: 'status', label: 'STATUS', options: DLV_STATUSES }, { name: 'priority', label: 'PRIORITY', options: PRIORITIES }, { name: 'phase', label: 'PHASE', options: ['Setup', 'Monthly'] },
      { name: 'mine', label: 'MINE', options: [{ value: '1', label: 'MY TASKS' }] }, { name: 'overdue', label: 'OVERDUE', options: [{ value: '1', label: 'OVERDUE ONLY' }] }],
    columns: [{ label: 'TASK', render: (t) => tid(t.DLVid1), sort: 'id' }, { key: 'Project', label: 'PROJECT', mono: true, sort: 'project' }, { key: 'Title1', label: 'TITLE' }, { key: 'Workstream1', label: 'WORKSTREAM' },
      { key: 'ProducerName', label: 'ASSIGNED TO' }, { label: 'PRIORITY', render: (t) => t.Priority1, sort: 'priority' }, { label: 'DUE', render: (t) => late(t.Due1, t.Status1), sort: 'due' },
      { label: 'STATUS', render: taskStatus, sort: 'status' }],
    onRow: (t) => { location.hash = '#/projects/task/' + t.DLVid1; },
  }));
}

// ---------------- project page ----------------
async function projectPage(el, id) {
  const p = await get('projects', 'get', { id });
  el.append(pageHead(`COO // 02 // ${p.Code1}`, p.Company1, p.Package1, [h('a', { href: '#/projects', class: 'btn' }, '← PROJECTS'),
    p.Status1 === 'Onboarding' ? h('a', { href: '#/onboarding/' + p.PRJid1, class: 'btn' }, 'ONBOARDING →') : null]));
  if (p.AiLimit1) el.append(aiBanner(p));
  if (p.billLater) el.append(billLaterBanner(p.billLater));
  if (p.Activation1 !== 'Approved') el.append(banner('WAITING ON 50% DEPOSIT / CFO // NO TASK CAN BE CREATED OR STARTED', 'red'));
  const open = p.tasks.filter((t) => !['Completed', 'Cancelled'].includes(t.Status1));
  el.append(h('div', { class: 'grid g4' },
    stat(chip(p.Status1), 'PROJECT STATUS'), stat(health(p.Health1), 'WEEKLY HEALTH'),
    stat(`${fmt.num(p.hours.approved, 1)} / ${fmt.num(p.BudgetHrs1, 0)} H`, 'APPROVED HOURS / BUDGET', { sub: p.hoursPct !== null ? p.hoursPct + '% USED · ' + fmt.num(p.hours.pending, 1) + ' H PENDING' : '' }),
    stat(`${open.length}`, 'OPEN TASKS', { sub: `${open.filter((t) => t.overdue).length} OVERDUE · ${open.filter((t) => t.Status1 === 'Blocked').length} BLOCKED` })));
  el.append(h('div', { class: 'row no-print' },
    p.canLead && p.Activation1 === 'Approved' && !['Closed', 'Cancelled'].includes(p.Status1) ? h('button', { class: 'primary sm', on: { click: () => taskForm(p) } }, 'NEW TASK →') : null,
    p.canLead ? h('button', { class: 'sm', on: { click: () => healthForm(p) } }, 'WEEKLY HEALTH →') : null,
    app.can('coo.projects.manage') && ['Active', 'Recurring', 'Handover'].includes(p.Status1) ? h('button', { class: 'sm', on: { click: () => withReason(`HOLD ${p.Code1}`, 'projects', 'project_hold', { id: p.PRJid1 }, { label: 'Authorized decision (who approved the pause, why)' }) } }, 'HOLD PROJECT →') : null,
    app.can('coo.projects.manage') && p.Status1 === 'On Hold' ? h('button', { class: 'sm', on: { click: () => withReason(`RESUME ${p.Code1}`, 'projects', 'project_resume', { id: p.PRJid1 }, { label: 'Resolution' }) } }, 'RESUME PROJECT →') : null,
    app.can('coo.handover.manage') && ['Active', 'Handover'].includes(p.Status1) ? h('a', { href: '#/acceptance/handover/' + p.PRJid1, class: 'btn' }, 'HANDOVER →') : null));
  el.append(tabset([
    { id: 'tasks', label: 'TASKS', render: (x) => {
      for (const phase of ['Setup', 'Monthly']) {
        const rows = p.tasks.filter((t) => t.Phase1 === phase);
        if (!rows.length) continue;
        x.append(card(phase.toUpperCase() + ` (${rows.length})`, simpleTable([{ label: 'TASK', render: (t) => tid(t.DLVid1) }, { key: 'Workstream1', label: 'WORKSTREAM' }, { key: 'Title1', label: 'TITLE' },
          { key: 'ProducerName', label: 'ASSIGNED TO' }, { label: 'DUE', render: (t) => late(t.Due1, t.Status1) }, { label: 'STATUS', render: taskStatus },
          { label: 'COMPLETED (VERIFIED)', render: (t) => fmt.date(t.Completed1) }], rows, { onRow: (t) => { location.hash = '#/projects/task/' + t.DLVid1; } })));
      }
      if (!p.tasks.length) x.append(h('div', { class: 'empty' }, 'NO TASKS PLANNED YET // USE THE PACKAGE TEMPLATES'));
    } },
    { id: 'templates', label: `TEMPLATES (${p.Package1})`, render: (x) => {
      for (const phase of ['Setup', 'Monthly']) {
        x.append(card(`${p.Package1} ${phase.toUpperCase()} WORKSTREAMS`, h('div', { class: 'row', style: { flexWrap: 'wrap' } }, (p.templates[phase] || []).map((ws) => {
          const has = p.tasks.some((t) => t.Workstream1 === ws && t.Phase1 === phase && t.Status1 !== 'Cancelled');
          return h('button', { class: 'sm' + (has ? '' : ' primary'), disabled: !p.canLead || p.Activation1 !== 'Approved', title: has ? 'Already planned' : 'Create a task from this workstream',
            on: { click: () => taskForm(p, null, { Workstream1: ws, Phase1: phase, Title1: `${ws} — ${p.Company1}` }) } }, (has ? '✓ ' : '+ ') + ws);
        }))));
      }
      if (['P05', 'P06'].includes(p.Package1)) x.append(banner('TECHNICAL GATE // ARCHITECTURE AND UI/UX TASKS SEND A SCOPE TASK TO THE CTO; FRONTEND / BACKEND CANNOT START UNTIL IT IS APPROVED'));
    } },
    { id: 'milestones', label: `MILESTONES (${p.milestones.length})`, render: (x) => x.append(simpleTable([{ label: 'TASK', render: (t) => tid(t.DLVid1) }, { key: 'Title1', label: 'MILESTONE' }, { label: 'DUE', render: (t) => late(t.Due1, t.Status1) },
      { label: 'STATUS', render: taskStatus }, { label: 'COMPLETED', render: (t) => fmt.date(t.Completed1) },
      { label: 'ASSETS FOR THE CLIENT', render: (t) => h('span', { class: 'row' }, `${(t.Url1 ? 1 : 0) + Number(t.assetFiles || 0)}`, h('button', { class: 'sm', on: { click: (e) => { e.stopPropagation(); addAsset(t); } } }, 'ADD ASSET →')) }], p.milestones, { onRow: (t) => { location.hash = '#/projects/task/' + t.DLVid1; }, empty: 'NO MILESTONES' })) },
    { id: 'team', label: 'TEAM', render: (x) => x.append(kv([['PM', p.PmName], ['DIVISION MANAGER', p.DivName], ['RECURRING OWNER', p.RecurringName], ['ACCOUNT MANAGER', p.AcctName]]),
      simpleTable([{ key: 'Unamefull1', label: 'PERSON' }, { key: 'Title1', label: 'POSITION' }, { label: 'THIS WEEK', render: (a) => fmt.num(a.thisWeek, 1) + ' H' }, { label: 'PLANNED AHEAD', render: (a) => fmt.num(a.planned, 1) + ' H' }], p.team, { empty: 'NO ALLOCATIONS // SET THEM IN 06 CAPACITY' })) },
    { id: 'health', label: 'HEALTH NOTES', render: (x) => x.append(...(p.health.length ? p.health.map((n) => h('div', { class: 'note' }, h('div', { class: 'mono small muted' }, `${n.Author} · ${fmt.dt(n.NOTdate1)}`), h('div', {}, n.Body1))) : [h('div', { class: 'empty' }, 'NO HEALTH NOTES YET')])) },
    { id: 'record', label: 'NOTES · FILES · HISTORY', render: (x) => x.append(recordPanels('coo_projects_tb1:' + p.PRJid1, { noteTypes: ['Comment', 'Internal', 'Health', 'Timeline', 'Blocker'] })) },
  ]));
}

async function healthForm(p) {
  const r = await formModal({ title: `WEEKLY HEALTH // ${p.Code1}`, fields: [
    { name: 'Health1', label: 'Health', type: 'select', required: true, options: [{ value: 'G', label: 'GREEN' }, { value: 'A', label: 'AMBER' }, { value: 'R', label: 'RED' }], value: p.Health1 },
    { name: 'Body1', label: 'Why (specific: what slipped, what is blocked, what is next)', type: 'textarea', required: true }], onSubmit: (v) => post('projects', 'health', { id: p.PRJid1, ...v }) });
  if (r) { toast(r.message); rerender(); }
}

/** NEW / EDIT task (B4 fields). */
export async function taskForm(p, t = null, preset = {}) {
  const v0 = { Phase1: 'Setup', Priority1: 'Normal', ...preset, ...(t || {}) };
  const r = await formModal({ title: t ? `EDIT T-${t.DLVid1}` : `NEW TASK // ${p.Code1}`, ctx, wide: true, fields: [
    { name: 'Title1', label: 'Title', type: 'text', required: true, value: v0.Title1 },
    { name: 'Workstream1', label: 'Workstream', type: 'text', value: v0.Workstream1 },
    { name: 'Phase1', label: 'Phase', type: 'select', required: true, options: ['Setup', 'Monthly'], value: v0.Phase1 },
    { name: 'ProducerUid1', label: 'Assigned to (producer)', type: 'user', required: true, value: v0.ProducerUid1 },
    { name: 'Priority1', label: 'Priority', type: 'select', required: true, options: PRIORITIES, value: v0.Priority1 },
    { name: 'Start1', label: 'Start date', type: 'date', value: v0.Start1 },
    { name: 'Due1', label: 'Deadline', type: 'date', required: true, value: v0.Due1 },
    { name: 'Scope1', label: 'Scope reference (contract item, brief, change order)', type: 'textarea', value: v0.Scope1 ?? `Order form ${p.ContractNo || ''}, schedule ${p.Package1}: ${v0.Workstream1 || ''}` },
    { name: 'Criteria1', label: 'Acceptance criteria (specific and measurable)', type: 'textarea', value: v0.Criteria1 },
    { name: 'ClientReq1', label: 'Client acceptance required (KT-ONB-009)', type: 'checkbox', value: v0.ClientReq1 },
    { name: 'Milestone1', label: 'Milestone', type: 'checkbox', value: v0.Milestone1 },
    ['P05', 'P06'].includes(p.Package1) ? { name: 'tech', label: 'Technical work (Software QA tests) // always on for P05 / P06', type: 'static', value: 'TECHNICAL' } : { name: 'Technical1', label: 'Technical work: needs the four Software QA tests', type: 'checkbox', value: v0.Technical1 },
  ], onSubmit: (v) => (t ? post('projects', 'task_update', { id: t.DLVid1, ...v }) : post('projects', 'task_create', { PRJid1: p.PRJid1, ...v })) });
  if (r) { toast(r.message || 'SAVED'); if (r.DLVid1) location.hash = '#/projects/task/' + r.DLVid1; else rerender(); }
}

/** A link or file of the finished work that the client sees under 05 ASSETS and on the milestone (portal work_assets()). */
async function addAsset(t) {
  const r = await formModal({ title: `ADD ASSET FOR THE CLIENT // T-${t.DLVid1}`, submitLabel: 'ADD →',
    intro: `${t.Title1}. Paste a link or choose a file. ${t.Status1 === 'Completed' ? 'The client sees it at once' : 'The client sees it once the work is verified, or sent to them for review'}: in 05 ASSETS and on the project's milestone. Never add passwords or internal notes.`,
    fields: [{ name: 'Name1', label: 'Name the client sees', type: 'text', required: true, full: true, placeholder: 'SEO audit report' }, { name: 'Url1', label: 'Link (https://…)', type: 'url', full: true },
      { name: 'file', label: 'Or a file (PDF, PNG, JPG, DOCX, XLSX, CSV)', type: 'file', full: true }],
    onSubmit: (v) => {
      if (!v.Url1 === !v.file) throw new Error(v.file ? 'ADD A LINK OR A FILE, ONE AT A TIME' : 'ADD A LINK OR CHOOSE A FILE');
      const meta = { ref: 'coo_deliverables_tb1:' + t.DLVid1, Kind1: 'Other', Class1: 'Internal', Visible1: 1, Name1: v.Name1 };
      return v.file ? upload('common', 'file_upload', meta, v.file) : post('common', 'file_link', { ...meta, Url1: v.Url1 });
    } });
  if (r) { toast('ASSET ADDED'); rerender(); }
}

// ---------------- task record ----------------
async function taskPage(el, id) {
  const t = await get('projects', 'task', { id });
  const p = t.project;
  el.append(pageHead(`COO // 02 // T-${t.DLVid1} // ${p.Code1}`, t.Title1, '', [h('a', { href: '#/projects/' + t.PRJid1, class: 'btn' }, '← PROJECT'), h('a', { href: '#/projects/board', class: 'btn' }, 'BOARD')]));
  if (p.AiLimit1) el.append(aiBanner(p));
  { const mk = seenMark(t.clientSeen, !!t.clientSeen || !!t.Submitted1); if (mk) el.append(mk); }
  if (t.security) el.append(banner(t.security, 'red'));
  if (t.gate) el.append(banner(t.gate));
  el.append(h('div', { class: 'row', style: { alignItems: 'center' } }, taskStatus(t), t.lastQa ? h('span', { class: 'mono small muted' }, `LAST QA: ROUND ${t.lastQa.Round1} ${t.lastQa.Result1 || 'IN QA'} (${t.lastQa.Reviewer})`) : null,
    t.ClientDecision1 ? h('span', {}, 'CLIENT: ', chip(t.ClientDecision1)) : null));
  el.append(actionsRow(t));
  el.append(h('div', { class: 'grid g2' },
    card('TASK RECORD (SOP-OPS-001)', kv([['TASK ID', 'T-' + t.DLVid1], ['CLIENT / PROJECT', `${p.Company1} / ${p.Code1}`], ['PACKAGE', pkgTag(p.Package1, p.PackageName)], ['WORKSTREAM', t.Workstream1], ['PHASE', t.Phase1],
      ['SCOPE REFERENCE', t.Scope1], ['REQUEST DATE', fmt.date(t.DLVdate1)], ['ASSIGNED BY', t.AssignedBy], ['ASSIGNED TO', t.ProducerName], ['PRIORITY', t.Priority1], ['START', fmt.date(t.Start1)],
      ['DEADLINE', late(t.Due1, t.Status1)], ['ACCEPTANCE CRITERIA', t.Criteria1], ['DELIVERABLE', t.Url1 ? h('a', { href: t.Url1, target: '_blank', rel: 'noopener' }, t.Url1) : '—'], ['VERSION', t.Version1],
      ['SUBMITTED', fmt.dt(t.Submitted1)], ['VERIFIED COMPLETION', fmt.dt(t.Completed1)], ['CLIENT ACCEPTANCE', Number(t.ClientReq1) ? (t.ClientDecision1 || 'REQUIRED') : 'NOT REQUIRED'],
      ['CLIENT COMMENT', t.ClientComment1], ['TECHNICAL', Number(t.Technical1) ? 'YES // SOFTWARE QA TESTS' : 'NO'], ['HOURS LOGGED', fmt.num(t.hours, 2)]])),
    card('READY FOR QA?', t.gaps.length ? h('ul', {}, t.gaps.map((g) => h('li', {}, flag('R', 'MISSING'), ' ', g))) : flag('G', 'SCOPE, CRITERIA, EVIDENCE AND WORK NOTE PRESENT'),
      h('div', { class: 'small muted', style: { marginTop: '8px' } }, NOT_ACCEPTANCE),
      t.gateTask ? h('div', {}, 'CTO TECHNICAL GATE: ', chip(t.gateTask.Status1), ` TSK-${t.gateTask.TSKid1}`) : null,
      t.exception ? h('div', {}, 'QA EXCEPTION: ', chip(t.exception.Status1), ` TSK-${t.exception.TSKid1}`) : null)));
  const pics = await clientPictures('coo_deliverables_tb1:' + t.DLVid1); if (pics) el.append(pics);
  if (t.qa.length) el.append(card('QA ROUNDS', simpleTable([{ label: 'ROUND', render: (q) => 'R' + q.Round1 }, { key: 'ReviewerName', label: 'REVIEWER' }, { key: 'Version1', label: 'VERSION' },
    { label: 'RESULT', render: (q) => chip(q.Result1 || 'In QA') }, { label: 'TESTS (F/I/S/R)', render: (q) => [q.TestFunc1, q.TestInteg1, q.TestSec1, q.TestRel1].map((x) => x || '—').join(' / ') },
    { label: 'COMPLETED', render: (q) => fmt.dt(q.Completed1) }], t.qa, { onRow: () => { location.hash = '#/qa/' + t.DLVid1; } })));
  if (t.defects.length) el.append(card('DEFECTS', simpleTable([{ label: 'DEF', render: (f) => h('span', { class: 'mono' }, 'DEF-' + f.DEFid1) }, { label: 'SEVERITY', render: (f) => h('span', {}, chip(f.Severity1), Number(f.Security1) ? flag('R', 'SECURITY') : null) },
    { key: 'Title1', label: 'DEFECT' }, { key: 'AssignName', label: 'OWNER' }, { label: 'DUE', render: (f) => late(f.Due1, f.Status1) }, { label: 'STATUS', render: (f) => chip(f.Status1) },
    { label: '', render: (f) => (['Open', 'Reopened'].includes(f.Status1) && f.Severity1 !== 'Observation' && (f.AssignUid1 === app.me.Uid1 || t.canLead)
      ? h('button', { class: 'sm primary', on: { click: () => withReason(`FIXED // DEF-${f.DEFid1}`, 'qa', 'defect_fix', { id: f.DEFid1 }, { label: 'What was corrected (QA verifies it)', confirmLabel: 'MARK FIXED →' }) } }, 'MARK FIXED →') : null) }], t.defects)));
  el.append(card('WORK PERFORMED · EVIDENCE · HISTORY', recordPanels('coo_deliverables_tb1:' + t.DLVid1, { portalToggle: true, kinds: ['Evidence', 'Report', 'Other'], defaultKind: 'Evidence',
    noteTypes: ['Comment', 'Internal', 'Blocker', 'Review'], hint: 'WORK PERFORMED NOTES COME FROM SUBMIT FOR QA. NEVER WRITE PASSWORDS OR KEYS' })));
}

function actionsRow(t) {
  const b = [];
  const id = t.DLVid1;
  const lead = t.canLead; const work = t.canWork;
  if (t.Status1 === 'Not Started' && work) b.push(h('button', { class: 'primary sm', disabled: !!t.security, on: { click: () => act('projects', 'start', { id }) } }, 'START →'));
  if (t.Status1 === 'In Progress' && work) b.push(h('button', { class: 'primary sm', disabled: !!t.security, on: { click: () => submitForm(t) } }, 'SUBMIT FOR QA →'));
  if (['Not Started', 'In Progress', 'For Review'].includes(t.Status1) && work) b.push(h('button', { class: 'sm', on: { click: () => blockForm(t) } }, 'BLOCK →'));
  if (['Not Started', 'In Progress', 'For Review', 'Blocked'].includes(t.Status1) && lead) b.push(h('button', { class: 'sm', on: { click: () => holdForm(t) } }, 'HOLD →'));
  if (['Blocked', 'On Hold'].includes(t.Status1) && (work || lead)) b.push(h('button', { class: 'sm primary', on: { click: () => withReason(`RESUME T-${id}`, 'projects', 'resume', { id }, { label: 'How it was resolved', confirmLabel: 'RESUME →' }) } }, 'RESUME →'));
  if (!['Completed', 'Cancelled'].includes(t.Status1) && (lead || work)) b.push(h('button', { class: 'sm', on: { click: () => taskForm(t.project, t) } }, 'EDIT →'));
  if (!['Completed', 'Cancelled'].includes(t.Status1) && lead) b.push(h('button', { class: 'sm danger', on: { click: () => withReason(`CANCEL T-${id}`, 'projects', 'cancel', { id }, { label: 'Reason (you are recorded as the approver)', confirmLabel: 'CANCEL TASK →', danger: true }) } }, 'CANCEL →'));
  if (t.Status1 === 'For Review' && app.canAny(['coo.qa.review', 'coo.qa.assign'])) b.push(h('a', { href: '#/qa/' + id, class: 'btn' }, 'OPEN IN QA →'));
  if (t.Status1 !== 'Cancelled' && (lead || work)) b.push(h('button', { class: 'sm', on: { click: () => addAsset(t) } }, 'ADD ASSET FOR CLIENT →'));
  return h('div', { class: 'row no-print' }, b);
}

async function submitForm(t) {
  const r = await formModal({ title: `SUBMIT FOR QA // T-${t.DLVid1}`, intro: 'Specific and measurable, e.g. "Updated titles and meta descriptions on four pages; URL list saved as evidence". Vague text such as "SEO done" is rejected.', fields: [
    { name: 'Work1', label: 'Work performed and material changes', type: 'textarea', required: true, minLength: 25 },
    { name: 'Url1', label: 'Deliverable link (or upload an Evidence file first)', type: 'url', value: t.Url1 },
    { name: 'Version1', label: 'Version', type: 'text', value: t.Version1 || 'v01' }], onSubmit: (v) => post('projects', 'submit', { id: t.DLVid1, ...v }) });
  if (r) { toast(r.message); rerender(); }
}
async function blockForm(t) {
  const r = await formModal({ title: `BLOCK // T-${t.DLVid1}`, fields: [
    { name: 'Reason1', label: 'Reason', type: 'textarea', required: true }, { name: 'Impact1', label: 'Impact', type: 'textarea', required: true },
    { name: 'Owner1', label: 'Dependency owner', type: 'text', required: true }, { name: 'Next1', label: 'Next action', type: 'textarea', required: true },
    { name: 'Due1', label: 'Target date', type: 'date', required: true }], onSubmit: (v) => post('projects', 'block', { id: t.DLVid1, ...v }) });
  if (r) { toast(r.message); rerender(); }
}
async function holdForm(t) {
  const r = await formModal({ title: `HOLD // T-${t.DLVid1}`, fields: [{ name: 'Reason1', label: 'Reason', type: 'textarea', required: true },
    { name: 'Approver1', label: 'Authorized decision: who approved the pause', type: 'text', required: true }], onSubmit: (v) => post('projects', 'hold', { id: t.DLVid1, ...v }) });
  if (r) { toast(r.message); rerender(); }
}
