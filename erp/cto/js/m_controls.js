// CTO 07 // VULNERABILITIES, CONTROLS & MAINTENANCE (KT-IT-006 §5): vulnerabilities tracked until patched, the
// control checklist (Pass / Fail / Pending), the maintenance & test calendar (Red when missed), restore order.
import { h, fmt, chip, card, pageHead, tabset, dataTable, simpleTable, drawer, formModal, toast, empty, kv, put } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { withReason, sevChip, nowLocal } from './lib.js';

const SEVS = ['Critical', 'High', 'Medium', 'Low'];
const MAINT = ['Monitoring', 'Patch', 'Backup Check', 'Restore Test', 'Vault Key Recovery', 'DR Exercise', 'Tabletop', 'Continuity Drill', 'Bug Fix'];

export async function controls(el) {
  const manage = app.can('cto.security.manage');
  const maint = app.can('cto.maintenance.manage');
  el.append(pageHead('CTO // 07 // VULNERABILITIES, CONTROLS & MAINTENANCE', 'Keep it', 'patched', [
    manage ? h('button', { on: { click: () => vulnForm() } }, 'ADD VULNERABILITY →') : null,
    maint ? h('button', { class: 'primary', on: { click: () => logMaint() } }, 'LOG MAINTENANCE / TEST →') : null]));
  el.append(tabset([
    { id: 'vulns', label: 'VULNERABILITIES', render: vulns },
    { id: 'controls', label: 'CONTROLS', render: ctrl },
    { id: 'calendar', label: 'MAINTENANCE & TEST CALENDAR', render: calendar },
    { id: 'restore', label: 'RESTORE ORDER (DR)', render: restore },
  ]));
}

function vulns(el) {
  el.append(dataTable({
    columns: [{ label: 'SEV', sort: 'severity', render: (r) => sevChip(r.Severity1) }, { key: 'Title1', label: 'VULNERABILITY' }, { key: 'Source1', label: 'SOURCE' }, { key: 'Company1', label: 'CLIENT' },
      { key: 'OwnerName', label: 'OWNER' }, { label: 'FIX BY', sort: 'due', render: (r) => (r.Due1 ? h('span', { class: 'chip ' + (r.Due1 < new Date().toISOString().slice(0, 10) && !['Resolved', 'Closed'].includes(r.Status1) ? 'r' : 'grey') }, r.Due1) : '—') },
      { label: 'STATUS', sort: 'status', render: (r) => chip(r.Status1) }],
    filters: [{ name: 'severity', label: 'SEVERITY', options: SEVS }, { name: 'open', label: 'OPEN', options: [{ value: '1', label: 'NOT YET FIXED' }] }],
    initialFilters: { open: '1' },
    load: (p) => get('security', 'list', { kind: 'Vulnerability', ...p }), onRow: (r) => openSec(r, 'Vulnerability'),
  }));
}

function ctrl(el) {
  el.append(h('p', { class: 'small muted' }, 'MFA on all staff · approved tools only · quarterly access review · privileged accounts limited · IT acknowledgements on file · API keys rotated · backups separate (3-2-1) · privacy notice naming the DPO · NPC registration check · yearly privacy training · yearly tabletop.'),
    dataTable({
      columns: [{ key: 'Title1', label: 'CONTROL' }, { key: 'OwnerName', label: 'OWNER' }, { label: 'NEXT CHECK', sort: 'due', render: (r) => r.Due1 || '—' },
        { label: 'RESULT', sort: 'status', render: (r) => chip(r.Status1) },
        { label: '', render: (r) => (app.can('cto.security.manage') ? h('div', { class: 'row' }, ['Pass', 'Fail', 'Pending'].filter((s) => s !== r.Status1).map((s) => h('button', { class: 'sm' + (s === 'Fail' ? ' danger' : ''), on: { click: (e) => { e.stopPropagation(); setControl(r, s); } } }, s.toUpperCase() + ' →'))) : null) }],
      search: false, load: (p) => get('security', 'list', { kind: 'Control', per: 100, ...p }), onRow: (r) => openSec(r, 'Control'),
      toolbar: [app.can('cto.security.manage') ? h('button', { class: 'sm', on: { click: addControl } }, 'ADD CONTROL →') : null],
    }));
}

async function setControl(r, s) {
  const v = await formModal({ title: `${r.Title1} → ${s.toUpperCase()}`, submitLabel: 'SAVE →', fields: [
    { name: 'Notes1', label: s === 'Fail' ? 'What failed and who fixes it' : 'Evidence / note', type: 'textarea', required: s === 'Fail' }, { name: 'Due1', label: 'Next check', type: 'date', value: r.Due1 }],
  onSubmit: (x) => post('security', 'control_set', { id: r.SECid1, Status1: s, ...x }) });
  if (v) { toast('CONTROL ' + s.toUpperCase()); rerender(); }
}

async function addControl() {
  const v = await formModal({ title: 'ADD CONTROL', ctx: { users: (role) => get('common', 'users', { role }) }, fields: [{ name: 'Title1', label: 'Control', required: true }, { name: 'OwnerUid1', label: 'Owner', type: 'user' }, { name: 'Due1', label: 'Next check', type: 'date' }],
    onSubmit: (x) => post('security', 'control_save', x) });
  if (v) { toast('CONTROL ADDED'); rerender(); }
}

async function vulnForm(r = {}) {
  const clients = await get('assets', 'clients').catch(() => []);
  const v = await formModal({ title: r.SECid1 ? 'EDIT VULNERABILITY' : 'ADD VULNERABILITY', ctx: { users: (role) => get('common', 'users', { role }) }, fields: [
    { name: 'Title1', label: 'What', required: true, value: r.Title1 }, { name: 'Severity1', label: 'Severity', type: 'select', required: true, options: SEVS, value: r.Severity1 },
    { name: 'Source1', label: 'Source', value: r.Source1, placeholder: 'Monitoring, scan, pentest…' }, { name: 'CLIid1', label: 'Client', type: 'select', options: clients.map((c) => ({ value: c.CLIid1, label: c.Company1 })), value: r.CLIid1 },
    { name: 'Ref1', label: 'Related record (table:id)', value: r.Ref1 }, { name: 'OwnerUid1', label: 'Owner', type: 'user', value: r.OwnerUid1 },
    { name: 'Due1', label: 'Fix by', type: 'date', required: true, value: r.Due1 }, { name: 'Notes1', label: 'Details (no credentials)', type: 'textarea', value: r.Notes1 }],
  onSubmit: (x) => post('security', 'vuln_save', { ...(r.SECid1 ? { SECid1: r.SECid1 } : {}), ...x }) });
  if (v) { toast('SAVED'); rerender(); }
}

async function logMaint(preset = {}) {
  const v = await formModal({ title: 'LOG MAINTENANCE / TEST', submitLabel: 'LOG →',
    intro: 'A failed backup check, restore test, vault key recovery test or DR exercise automatically opens an S3 incident.',
    fields: [{ name: 'Type1', label: 'Activity', type: 'select', required: true, options: MAINT, value: preset.Type1 }, { name: 'Title1', label: 'What', required: true, value: preset.Title1 },
      { name: 'Status1', label: 'Result', type: 'select', required: true, options: ['Done', 'Failed'] }, { name: 'Opened1', label: 'When', type: 'datetime-local', required: true, value: nowLocal() },
      { name: 'Ref1', label: 'For (table:id, e.g. coo_projects_tb1:12 for client maintenance)', value: preset.Ref1 }, { name: 'Notes1', label: 'Result details (RTO/RPO met? what failed?)', type: 'textarea' }],
    onSubmit: (x) => post('security', 'maint_log', x) });
  if (v) { toast(v.incident ? 'LOGGED // FAILED → S3 INCIDENT OPENED' : 'LOGGED', v.incident ? 'warn' : 'ok'); rerender(); }
}

async function calendar(el) {
  const d = await get('security', 'calendar');
  el.append(card('COMPANY CALENDAR', simpleTable([
    { key: 'Type1', label: 'ACTIVITY' }, { label: 'EVERY', render: (m) => ({ 7: 'WEEKLY', 91: 'QUARTERLY', 182: 'TWICE A YEAR', 365: 'YEARLY' }[m.everyDays] || m.everyDays + ' D') },
    { label: 'LAST', render: (m) => fmt.dt(m.last) }, { label: 'LAST RESULT', render: (m) => chip(m.lastStatus) }, { label: 'LAST OK', render: (m) => fmt.date(m.lastOk) },
    { label: 'NEXT DUE', render: (m) => h('span', { class: 'chip ' + (m.overdue ? 'r' : m.dueToday ? 'a' : 'g') }, (m.overdue ? '■ MISSED ' : m.dueToday ? '▲ TODAY ' : '● ') + m.due) },
    { label: '', render: (m) => (app.can('cto.maintenance.manage') ? h('button', { class: 'sm', on: { click: () => logMaint({ Type1: m.Type1 }) } }, 'LOG →') : null) },
  ], d.calendar)));
  el.append(card('CLIENT MAINTENANCE (P05/P06, MONTHLY)', (d.client || []).length ? simpleTable([{ key: 'Code1', label: 'PROJECT', mono: true }, { key: 'Name1', label: 'NAME' }, { key: 'Package1', label: 'PKG' }, { label: 'STATUS', render: (c) => chip(c.Status1) },
    { label: 'LAST ENTRY', render: (c) => fmt.dt(c.LastMaint) }, { label: 'NEXT DUE', render: (c) => h('span', { class: 'chip ' + (c.overdue ? 'r' : 'g') }, (c.overdue ? '■ MISSED ' : '● ') + c.due) },
    { label: '', render: (c) => (app.can('cto.maintenance.manage') ? h('button', { class: 'sm', on: { click: () => logMaint({ Type1: 'Monitoring', Ref1: 'coo_projects_tb1:' + c.PRJid1, Title1: `${c.Code1} monitoring, patches, backups` }) } }, 'LOG →') : null) }], d.client) : empty('NO P05/P06 PROJECTS IN MAINTENANCE')));
  el.append(dataTable({ columns: [{ label: 'WHEN', sort: 'opened', render: (r) => fmt.dt(r.Opened1) }, { key: 'Type1', label: 'ACTIVITY' }, { key: 'Title1', label: 'WHAT' }, { key: 'Ref1', label: 'FOR', mono: true }, { label: 'RESULT', render: (r) => chip(r.Status1) }],
    load: (p) => get('security', 'list', { kind: 'Maintenance', ...p }), filters: [{ name: 'type', label: 'ACTIVITY', options: MAINT }, { name: 'status', label: 'RESULT', options: ['Done', 'Failed'] }], onRow: (r) => openSec(r, 'Maintenance') }));
}

async function restore(el) {
  const rows = await get('security', 'restore_order');
  el.append(h('div', { class: 'banner warn' }, 'RESTORE ORDER: 1) THE ERP DATABASE + APP_KEY (VAULT) · 2) TIER 1 · 3) TIER 2. VERIFY: DATA COMPLETE, LOGINS, WEBHOOKS, A TEST TRANSACTION. THEN A 48-HOUR WATCH AND A REVIEW.'),
    simpleTable([{ label: '#', render: (r) => String(rows.indexOf(r) + 1) }, { key: 'Name1', label: 'SYSTEM' }, { label: 'TIER', render: (r) => 'TIER ' + r.Tier1 }, { key: 'Rto1', label: 'RTO' }, { key: 'Rpo1', label: 'RPO' }, { key: 'Backup1', label: 'BACKUP' },
      { label: 'STEPS', render: (r) => (r.RestoreRef1 ? h('a', { href: r.RestoreRef1, target: '_blank', rel: 'noopener' }, 'OPEN →') : '—') }, { label: 'STATUS', render: (r) => chip(r.Status1) }], rows));
}

function openSec(r, kind) {
  const manage = app.can('cto.security.manage');
  drawer({
    title: r.Title1, subtitle: `${kind.toUpperCase()} · SEC-${r.SECid1}`,
    actions: kind === 'Vulnerability' && manage ? [
      h('button', { class: 'sm', on: { click: () => vulnForm(r) } }, 'EDIT →'),
      ...['Investigating', 'Resolved', 'Closed'].filter((s) => s !== r.Status1 && r.Status1 !== 'Closed').map((s) => h('button', { class: 'sm', on: { click: () => withReason(`${r.Title1} → ${s}`, 'security', 'vuln_status', { id: r.SECid1, Status1: s }, { label: 'What was done (patch, version, evidence)', confirmLabel: `SET ${s.toUpperCase()} →` }) } }, `${s.toUpperCase()} →`)),
    ] : [],
    tabs: [
      { id: 's', label: 'SUMMARY', render: (x) => put(x, kv([['STATUS', chip(r.Status1)], ['SEVERITY', r.Severity1 ? sevChip(r.Severity1) : '—'], ['TYPE', r.Type1], ['OWNER', r.OwnerName], ['CLIENT', r.Company1], ['FOR', r.Ref1], ['OPENED', fmt.dt(r.Opened1)], ['RESOLVED', fmt.dt(r.Resolved1)], ['DUE', r.Due1]]),
        r.Notes1 ? card('DETAILS', h('div', { style: { whiteSpace: 'pre-wrap' } }, r.Notes1)) : null) },
      { id: 'r', label: 'NOTES / FILES / HISTORY', render: (x) => x.append(recordPanels('cto_security_tb1:' + r.SECid1, { canEdit: manage || app.can('cto.maintenance.manage'), defaultKind: 'Evidence' })) },
    ],
  });
}
