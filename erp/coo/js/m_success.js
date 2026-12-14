// COO 09 // CLIENT SUCCESS: account health (on-time delivery, defects, tickets, CSAT, overdue invoices from the CFO system,
// last report) -> G / A / R, corrective actions, renewal review 90 days before the end (to the CGO), client offboarding.
import { h, fmt, chip, card, simpleTable, pageHead, tabset, formModal, toast, drawer } from '../../shared/ui/ui.js';
import { app, get, post, users, rerender } from '../../shared/ui/core.js';
import { recordPanels, taskTable } from '../../shared/ui/panels.js';
import { withReason, banner, flag, ragFlag, aiBanner } from './lib.js';

const ctx = { users };
export async function success(el) {
  el.append(pageHead('COO // 09 // CLIENT SUCCESS', 'Client', 'success'));
  el.append(tabset([{ id: 'health', label: 'ACCOUNT HEALTH', render: healthTab }, { id: 'renewals', label: 'RENEWALS (90 DAYS)', render: renewals }, { id: 'offboarding', label: 'OFFBOARDING', render: offboarding }]));
}

async function healthTab(el) {
  const rows = await get('success', 'health');
  el.append(simpleTable([{ key: 'Company1', label: 'CLIENT' }, { key: 'packages', label: 'PACKAGES' }, { key: 'AcctName', label: 'ACCOUNT MANAGER' },
    { label: 'HEALTH', render: (c) => ragFlag(c.health.rag) },
    { label: 'ON TIME (90 D)', render: (c) => (c.health.otd !== null ? `${c.health.otd}% OF ${c.health.otdOf}` : 'N/A') }, { label: 'DEFECTS', render: (c) => c.health.defects },
    { label: 'TICKETS', render: (c) => c.health.openTickets }, { label: 'CSAT', render: (c) => (c.health.csat !== null ? `${c.health.csat} (${c.health.rated})` : 'N/A') },
    { label: 'OVERDUE INVOICES', render: (c) => (c.health.overdueInvoices ? flag(c.health.maxLate > 30 ? 'R' : 'A', `${c.health.overdueInvoices} · ${c.health.maxLate} D`) : '0') },
    { label: 'LAST REPORT', render: (c) => fmt.date(c.health.lastReport) }, { label: 'CONCERNS', render: (c) => c.concerns }],
  rows, { onRow: (c) => openClient(c.CLIid1), empty: 'NO ACTIVE CLIENTS' }));
}

async function openClient(id) {
  const c = await get('success', 'client', { id });
  drawer({ title: c.Company1, subtitle: `${c.Code1} · ${c.AcctName || ''}`, actions: [
    app.can('coo.success.manage') ? h('button', { class: 'sm primary', on: { click: () => concern(c) } }, 'RAISE CONCERN →') : null],
  content: h('div', { class: 'stack' }, aiBanner(c), ragFlag(c.health.rag), c.health.why.length ? h('ul', {}, c.health.why.map((w) => h('li', {}, w))) : h('div', { class: 'small muted' }, 'No warning signals.'),
    card('PROJECTS', simpleTable([{ key: 'Code1', label: 'PROJECT', mono: true }, { key: 'Package1', label: 'PKG' }, { label: 'STATUS', render: (p) => chip(p.Status1) }, { label: 'HEALTH', render: (p) => ragFlag(p.Health1) }], c.projects, { onRow: (p) => { location.hash = '#/projects/' + p.PRJid1; } })),
    card('OPEN INVOICES (READ-ONLY, CFO)', simpleTable([{ key: 'No1', label: 'INVOICE', mono: true }, { key: 'Type1', label: 'TYPE' }, { label: 'DUE', render: (i) => fmt.date(i.Due1) }, { label: 'BALANCE', num: true, render: (i) => fmt.money(i.Balance1) }, { label: 'STATUS', render: (i) => chip(i.Status1) }], c.invoices, { empty: 'NOTHING OPEN' })),
    card('CONCERNS / CORRECTIVE ACTIONS', c.concerns.length ? taskTable(c.concerns) : h('div', { class: 'empty' }, 'NO CONCERNS')),
    card('NOTES · FILES', recordPanels('cgo_clients_tb1:' + c.CLIid1, { kinds: ['Offboarding Sign-off', 'Other'], noteTypes: ['Health', 'Comment', 'Internal'] }))) });
}
async function concern(c) {
  const r = await formModal({ title: `CONCERN // ${c.Company1}`, ctx, intro: 'Creates a corrective action (ISSUE) with an owner.', fields: [
    { name: 'Title1', label: 'Concern', type: 'text', required: true }, { name: 'AssignUid1', label: 'Corrective-action owner', type: 'user', required: true },
    { name: 'Due1', label: 'Due', type: 'date', required: true }, { name: 'Note1', label: 'Details and the expected correction', type: 'textarea', required: true }],
  onSubmit: (v) => post('success', 'concern', { CLIid1: c.CLIid1, ...v }) });
  if (r) toast(r.message);
}

async function renewals(el) {
  const rows = await get('success', 'renewals');
  el.append(simpleTable([{ key: 'No1', label: 'CONTRACT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { label: 'ENDS', render: (r) => flag(r.daysLeft <= 30 ? 'R' : r.daysLeft <= 60 ? 'A' : 'G', `${fmt.date(r.End1)} (${r.daysLeft} D)`) },
    { label: 'HEALTH', render: (r) => ragFlag(r.health) }, { key: 'AcctName', label: 'ACCOUNT MANAGER' }, { label: 'REVIEW', render: (r) => (r.review ? h('span', {}, chip(r.review.Status1), ' TSK-' + r.review.TSKid1) : '—') },
    { label: '', render: (r) => ((!r.review || r.review.Status1 !== 'Open') && app.can('coo.success.manage') ? h('button', { class: 'sm primary', on: { click: () => review(r) } }, 'RENEWAL REVIEW →') : null) }], rows, { empty: 'NO CONTRACTS ENDING IN 90 DAYS' }));
}
async function review(r) {
  const x = await formModal({ title: `RENEWAL REVIEW // ${r.No1}`, intro: 'Goes to the CGO with the account health attached.', fields: [
    { name: 'Recommendation1', label: 'Recommendation', type: 'select', required: true, options: ['Renew', 'Renew with changes', 'Do not renew'] }, { name: 'Note1', label: 'Why', type: 'textarea', required: true }],
  onSubmit: (v) => post('success', 'renewal_review', { CTRid1: r.CTRid1, ...v }) });
  if (x) { toast(x.message); rerender(); }
}

async function offboarding(el) {
  const rows = await get('success', 'offboarding');
  el.append(banner('KT-IT-003 sec 3.2 / KT-IT-004 sec 4 // REMOVE EVERY KAM USER FROM THE CLIENT\'S SYSTEMS · KEEP NO COPY OF CLIENT DATA · THE CTO WIPES VAULT SECRETS AFTER 30 DAYS'));
  if (!rows.length) { el.append(h('div', { class: 'empty' }, 'NO CLIENTS IN OFFBOARDING')); return; }
  for (const r of rows) {
    el.append(card(`${r.Company1} · ${r.No1} · ENDED ${fmt.date(r.End1)} (${r.done} / ${r.steps.length})`, h('div', { class: 'small muted' }, r.EndReason1 || ''),
      h('ul', { class: 'checklist' }, r.steps.map((s) => h('li', {}, h('span', { class: 'chip ' + (s.ok ? 'g' : 'r') }, s.ok ? '● DONE' : '■ OPEN'), h('span', { class: 't' }, s.label), s.detail ? h('span', { class: 'small muted' }, s.detail) : null,
        !s.ok && s.recordable && app.can('coo.success.manage') ? h('button', { class: 'sm', on: { click: () => withReason(`OFFBOARDING // ${s.label}`, 'success', 'offboard_step', { CLIid1: r.CLIid1, step: s.key }, { label: 'What was done (and by whom)', confirmLabel: 'RECORD →' }) } }, 'RECORD →') : null)))));
  }
}
