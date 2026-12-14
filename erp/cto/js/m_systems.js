// CTO 03 // SYSTEMS REGISTER (cto_systems_tb1; KT-IT-002, KT-IT-004 §2, KT-IT-006 §1): approved software & AI list,
// new tool requests (security check → TOOL_COST to CFO), personal-data processing record, critical systems (tier,
// RTO/RPO, key-person rule), service accounts & API keys (rotation age), vault secrets, disaster declaration.
import { h, fmt, chip, card, kv, pageHead, tabset, dataTable, simpleTable, drawer, formModal, toast, empty, classBadge, put } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { act, withReason, revealSecret, setSecret, flagChips, yn } from './lib.js';

const CATS = ['Software', 'AI', 'Platform', 'Internal System', 'Client System'];
const MOVES = { Proposed: ['Approved', 'Rejected'], Approved: ['In Use', 'Retired'], 'In Use': ['Degraded', 'Down', 'Retired'], Degraded: ['In Use', 'Down', 'Retired'], Down: ['In Use', 'Degraded'], Rejected: [], Retired: [] };
const CLASSES = ['Restricted', 'Confidential', 'Internal', 'Public'];

export async function systems(el, params) {
  const manage = app.can('cto.systems.manage');
  el.append(pageHead('CTO // 03 // SYSTEMS REGISTER', 'Systems', 'register', [
    app.can('cto.systems.request') ? h('button', { class: manage ? '' : 'primary', on: { click: requestTool } }, 'REQUEST NEW TOOL →') : null,
    manage ? h('button', { class: 'primary', on: { click: () => editSystem() } }, 'ADD SYSTEM →') : null]));
  el.append(tabset([
    { id: 'approved', label: 'APPROVED SOFTWARE & AI', render: (x) => list(x, { list: 'approved' }) },
    manage ? { id: 'all', label: 'FULL REGISTER', render: (x) => list(x, {}) } : null,
    manage ? { id: 'critical', label: 'CRITICAL SYSTEMS (DR)', render: critical } : null,
    manage ? { id: 'keys', label: 'SERVICE ACCOUNTS & KEYS', render: keys } : null,
    app.canAny(['cto.privacy.manage', 'cto.systems.manage']) ? { id: 'pdp', label: 'PERSONAL-DATA RECORD', render: pdp } : null,
  ]));
  if (params[0] && /^\d+$/.test(params[0])) openSystem(Number(params[0]));
}

function list(el, base) {
  el.append(dataTable({
    columns: [
      { key: 'Name1', label: 'SYSTEM', sort: 'name' }, { key: 'Category1', label: 'CATEGORY', sort: 'category' }, { key: 'Purpose1', label: 'PURPOSE' }, { key: 'Plan1', label: 'APPROVED PLAN' },
      { label: 'DATA ALLOWED', render: (s) => classBadge(s.DataClass1) }, { label: 'MFA', render: (s) => yn(s.Mfa1) }, { key: 'OwnerName', label: 'OWNER' },
      { label: 'COST / MO', num: true, sort: 'cost', render: (s) => fmt.money(s.Cost1) }, { label: 'STATUS', sort: 'status', render: (s) => chip(s.Status1) }, { label: 'FLAGS', render: (s) => flagChips(s.flags) },
    ],
    filters: [{ name: 'category', label: 'CATEGORY', options: CATS }, { name: 'status', label: 'STATUS', options: Object.keys(MOVES) }],
    load: (p) => get('systems', 'list', { ...base, ...p }), onRow: (s) => openSystem(s.SYSid1),
  }));
  if (base.list === 'approved') el.prepend(h('p', { class: 'small muted' }, 'Only tools on this list may hold company or client data. Team / Enterprise / paid API plans only for AI. The list is reviewed every 3 months. Need another tool? REQUEST NEW TOOL →.'));
}

async function openSystem(id) {
  const s = await get('systems', 'get', { id });
  const manage = app.can('cto.systems.manage');
  const ref = 'cto_systems_tb1:' + s.SYSid1;
  const isClient = s.Category1 === 'Client System';
  drawer({
    title: s.Name1, subtitle: `SYS-${s.SYSid1} · ${s.Category1}${s.Company1 ? ' · ' + s.Company1 : ''}`,
    actions: manage ? [
      h('button', { class: 'sm', on: { click: () => editSystem(s) } }, 'EDIT →'),
      ...(MOVES[s.Status1] || []).map((to) => h('button', { class: 'sm' + (['Down', 'Rejected', 'Retired'].includes(to) ? ' danger' : ''), on: { click: () => withReason(`${s.Name1}: ${s.Status1} → ${to}`, 'systems', 'status', { id, Status1: to }, { label: 'Note', confirmLabel: `SET ${to.toUpperCase()} →`, msg: 'STATUS SET' }) } }, `${to.toUpperCase()} →`)),
      s.Status1 === 'Proposed' ? h('button', { class: 'sm', on: { click: () => securityCheck(s) } }, 'SECURITY CHECK →') : null,
      s.Status1 === 'Proposed' && Number(s.Cost1) > 0 ? h('button', { class: 'sm', on: { click: () => act('systems', 'tool_cost', { id }, 'TOOL_COST SENT TO CFO') } }, 'SEND COST TO CFO →') : null,
      Number(s.HasSecret) && app.can('cto.vault.reveal') ? h('button', { class: 'sm', on: { click: () => revealSecret('systems', id, s.Name1) } }, 'REVEAL SECRET →') : null,
      app.can('cto.vault.manage') ? h('button', { class: 'sm', on: { click: () => setSecret('systems', id, s.Name1) } }, Number(s.HasSecret) ? 'ROTATE SECRET →' : 'SAVE SECRET →') : null,
      Number(s.Tier1) === 1 && app.can('cto.security.manage') && s.Status1 !== 'Down' ? h('button', { class: 'sm danger', on: { click: () => withReason(`DECLARE DISASTER // ${s.Name1}`, 'security', 'declare_disaster', { id }, { danger: true, text: 'Sets the system Down and opens an S1 incident with the restore order: ERP database + APP_KEY (vault) first, then Tier 1, then Tier 2.', label: 'What happened', confirmLabel: 'DECLARE DISASTER →', msg: 'DISASTER DECLARED // S1 OPENED' }) } }, 'DECLARE DISASTER →') : null,
    ] : [],
    tabs: [
      { id: 's', label: 'SUMMARY', render: (x) => put(x, h('div', { class: 'row' }, flagChips(s.flags)),
        kv([['STATUS', chip(s.Status1)], ['PURPOSE', s.Purpose1], ['APPROVED PLAN', s.Plan1], ['DATA CLASS ALLOWED', classBadge(s.DataClass1)], ['PERSONAL DATA', yn(s.PersonalData1)],
          ['DATA LOCATION', s.Location1], ['RETENTION', s.Retention1], ['OWNER', s.OwnerName], ['BACKUP PERSON', s.BackupName || h('span', { class: 'chip r' }, '■ NONE')], ['MFA ENFORCED', yn(s.Mfa1)],
          ['ADMIN LOGIN (VAULT)', s.Login1], ['SECRET', Number(s.HasSecret) ? '● STORED (ENCRYPTED)' : '—'], ['ROTATED', s.Rotated1], ['TIER', s.Tier1], ['RTO / RPO', s.Tier1 ? `${s.Rto1 || '—'} / ${s.Rpo1 || '—'}` : '—'],
          ['BACKUP', s.Backup1], ['RESTORE STEPS', s.RestoreRef1 ? h('a', { href: s.RestoreRef1, target: '_blank', rel: 'noopener' }, 'OPEN →') : '—'], ['LAST CHECK', s.Checked1 ? `${fmt.dt(s.Checked1)} ${Number(s.CheckOk1) ? '● OK' : '■ FAIL'}` : '—'],
          ['NEXT REVIEW', s.Review1], ['RENEWAL', s.Renewal1], ['COST / MONTH', fmt.money(s.Cost1)]]),
        s.securityCheck ? card('LAST SECURITY CHECK', h('div', { class: 'small', style: { whiteSpace: 'pre-wrap' } }, s.securityCheck.Body1), h('div', { class: 'mono small muted' }, fmt.dt(s.securityCheck.NOTdate1))) : null,
        s.toolCost ? card('TOOL COST (CFO)', kv([['TASK', 'TSK-' + s.toolCost.TSKid1], ['STATUS', chip(s.toolCost.Status1)], ['NOTE', s.toolCost.Note1]])) : null,
        isClient ? h('div', { class: 'banner warn' }, 'CLIENT SYSTEM // ACCESS IS BORROWED AND REMOVED AT CONTRACT END') : null) },
      s.access ? { id: 'a', label: 'WHO HAS ACCESS', render: (x) => x.append(simpleTable([{ key: 'Holder', label: 'HOLDER' }, { key: 'Level1', label: 'LEVEL' }, { label: 'EXPIRES', render: (a) => a.Expires1 || '—' }, { label: 'STATUS', render: (a) => chip(a.Status1) }], s.access, { empty: 'NOBODY' })) } : null,
      { id: 'r', label: 'NOTES / FILES / HISTORY', render: (x) => x.append(recordPanels(ref, { canEdit: manage, defaultKind: 'PIA' })) },
    ],
  });
}

async function editSystem(s = {}) {
  const ctx = { users: (role) => get('common', 'users', { role }) };
  const r = await formModal({
    title: s.SYSid1 ? `EDIT // ${s.Name1}` : 'ADD SYSTEM', wide: true, ctx,
    intro: 'Never type a password or key here: the admin secret goes in the vault (SAVE SECRET →).',
    fields: [
      { name: 'Name1', label: 'Name', required: true, value: s.Name1 }, { name: 'Category1', label: 'Category', type: 'select', required: true, options: CATS, value: s.Category1 },
      { name: 'Purpose1', label: 'Purpose', value: s.Purpose1 }, { name: 'Plan1', label: 'Approved plan', value: s.Plan1 },
      { name: 'OwnerUid1', label: 'Owner', type: 'user', value: s.OwnerUid1 }, { name: 'BackupUid1', label: 'Backup person (key-person rule)', type: 'user', value: s.BackupUid1 },
      { name: 'DataClass1', label: 'Data class allowed', type: 'select', required: true, options: CLASSES, value: s.DataClass1 || 'Internal' },
      { name: 'PersonalData1', label: 'Processes personal data', type: 'checkbox', value: s.PersonalData1 },
      { name: 'Location1', label: 'Data location (provider / region)', value: s.Location1 }, { name: 'Retention1', label: 'Retention', value: s.Retention1 },
      { name: 'Tier1', label: 'Tier (KT-IT-006)', type: 'select', options: [{ value: 1, label: 'Tier 1' }, { value: 2, label: 'Tier 2' }], value: s.Tier1 },
      { name: 'Rto1', label: 'RTO', value: s.Rto1, placeholder: '4 hours' }, { name: 'Rpo1', label: 'RPO', value: s.Rpo1, placeholder: '24 hours' },
      { name: 'Backup1', label: 'Backup (method + frequency + kept for)', value: s.Backup1 }, { name: 'RestoreRef1', label: 'Restore steps link', type: 'url', value: s.RestoreRef1 },
      { name: 'Mfa1', label: 'MFA enforced', type: 'checkbox', value: s.Mfa1 }, { name: 'Login1', label: 'Admin login / service account (svc:… or api-key:…)', value: s.Login1 },
      { name: 'Review1', label: 'Next review', type: 'date', value: s.Review1 }, { name: 'Renewal1', label: 'Renewal', type: 'date', value: s.Renewal1 },
      { name: 'Cost1', label: 'Cost per month (USD)', type: 'money', value: s.Cost1 },
    ],
    onSubmit: (v) => post('systems', 'save', { ...(s.SYSid1 ? { SYSid1: s.SYSid1 } : {}), ...v }),
  });
  if (r) { toast('SYSTEM SAVED'); rerender(); }
}

async function requestTool() {
  const r = await formModal({
    title: 'REQUEST NEW TOOL (KT-IT-002 §4)', submitLabel: 'SEND REQUEST →',
    intro: 'The CTO runs a security check (MFA, data location, training terms, admin controls, export). A paid tool also needs CFO approval. Do not put company or client data in it until it is Approved.',
    fields: [
      { name: 'Name1', label: 'Tool name', required: true }, { name: 'Category1', label: 'Category', type: 'select', required: true, options: ['Software', 'AI', 'Platform'] },
      { name: 'Purpose1', label: 'What it is for', required: true }, { name: 'Plan1', label: 'Plan' },
      { name: 'Cost1', label: 'Cost per month (USD, 0 if free)', type: 'money', required: true, value: '0.00' }, { name: 'Users1', label: 'Who will use it', required: true },
      { name: 'Data1', label: 'Most sensitive data it would hold', type: 'select', required: true, options: CLASSES, value: 'Internal' },
      { name: 'PersonalData1', label: 'It would hold personal data', type: 'checkbox' },
    ],
    onSubmit: (v) => post('systems', 'request', v),
  });
  if (r) { toast('REQUEST SENT TO THE CTO'); rerender(); }
}

async function securityCheck(s) {
  const r = await formModal({
    title: `SECURITY CHECK // ${s.Name1}`, submitLabel: 'RECORD CHECK →',
    fields: [
      { name: 'mfa', label: 'Supports MFA for every user', type: 'checkbox' }, { name: 'location', label: 'Where the data is stored', required: true, value: s.Location1 },
      { name: 'training', label: 'Training on our data', type: 'select', required: true, options: ['No training on our data', 'Trains on our data', 'Unknown'] },
      { name: 'admin', label: 'Admin controls (remove users, audit log)', type: 'checkbox' }, { name: 'export', label: 'We can export our data', type: 'checkbox' },
      { name: 'Note1', label: 'Notes', type: 'textarea' },
    ],
    onSubmit: (v) => post('systems', 'security_check', { id: s.SYSid1, ...v }),
  });
  if (r) { toast(r.pass ? 'SECURITY CHECK PASS' : 'SECURITY CHECK FAIL', r.pass ? 'ok' : 'warn'); rerender(); }
}

async function critical(el) {
  const rows = await get('systems', 'critical');
  el.append(h('p', { class: 'small muted' }, 'KT-IT-006 §1. Restore order in a disaster: the ERP database + APP_KEY (vault) first, then Tier 1, then Tier 2. Any Tier 1 system without a backup person different from the owner is Red.'),
    simpleTable([
      { key: 'Name1', label: 'SYSTEM' }, { label: 'TIER', render: (s) => 'TIER ' + s.Tier1 }, { key: 'Rto1', label: 'RTO' }, { key: 'Rpo1', label: 'RPO' }, { key: 'Backup1', label: 'BACKUP' },
      { key: 'OwnerName', label: 'OWNER' }, { label: 'BACKUP PERSON', render: (s) => (s.keyPerson ? h('span', { class: 'chip r' }, '■ KEY-PERSON RISK') : s.BackupName) },
      { label: 'STATUS', render: (s) => chip(s.Status1) }, { label: 'RESTORE STEPS', render: (s) => (s.RestoreRef1 ? h('a', { href: s.RestoreRef1, target: '_blank', rel: 'noopener' }, 'OPEN →') : h('span', { class: 'chip a' }, '▲ MISSING')) },
    ], rows, { onRow: (s) => openSystem(s.SYSid1) }));
}

async function keys(el) {
  const rows = await get('systems', 'keys');
  el.append(h('p', { class: 'small muted' }, 'Webhooks, API keys and service accounts. Amber at 11 months, Red at 12 months, Red immediately when the owner is offboarded. The key itself is only in the vault.'),
    rows.length ? simpleTable([
      { key: 'Name1', label: 'SERVICE' }, { key: 'Login1', label: 'ACCOUNT / KEY ID', mono: true }, { key: 'OwnerName', label: 'OWNER' },
      { label: 'ROTATED', render: (s) => s.Rotated1 || 'NEVER' }, { label: 'AGE', render: (s) => h('span', { class: 'chip ' + (s.age === 'R' ? 'r' : s.age === 'A' ? 'a' : 'g') }, s.age === 'R' ? '■ ROTATE NOW' : s.age === 'A' ? '▲ ROTATE SOON' : '● OK') },
      { label: 'FLAGS', render: (s) => flagChips(s.flags) },
    ], rows, { onRow: (s) => openSystem(s.SYSid1) }) : empty('NO SERVICE ACCOUNTS'));
}

async function pdp(el) {
  const rows = await get('systems', 'pdp');
  el.append(h('p', { class: 'small muted' }, 'Record of processing (DPO): every system with personal data, what class, why, where, who has access, how long it is kept.'),
    simpleTable([{ key: 'Name1', label: 'SYSTEM' }, { key: 'Company1', label: 'CLIENT' }, { label: 'CLASS', render: (s) => classBadge(s.DataClass1) }, { key: 'Purpose1', label: 'PURPOSE' }, { key: 'Location1', label: 'LOCATION' },
      { key: 'Holders', label: 'HOLDERS', num: true }, { label: 'RETENTION', render: (s) => s.Retention1 || h('span', { class: 'chip a' }, '▲ NOT SET') }, { label: 'STATUS', render: (s) => chip(s.Status1) }], rows, { onRow: (s) => openSystem(s.SYSid1) }));
}
