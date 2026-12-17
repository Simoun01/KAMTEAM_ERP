// COO 07 // CLIENT REPORTS (SOP-OPS-001, Reporting Forms). Schedule from the contract cadence, reports built from verified
// records only, KPI register (N/A with a reason, never 0), report QA by someone other than the preparer, Account Manager
// approval freezes the snapshot, delivery record, failed delivery -> retry task, correction = a new version. Printable.
import { h, fmt, chip, card, simpleTable, dataTable, pageHead, tabset, formModal, modal, kv, toast, confirmModal, printDoc, seenMark } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { REP_STATUSES, act, withReason, banner, flag, aiBanner, pkgTag } from './lib.js';

export async function reports(el, params = []) {
  if (params[0] && /^\d+$/.test(params[0])) { await reportPage(el, Number(params[0])); return; }
  el.append(pageHead('COO // 07 // CLIENT REPORTS', 'Client', 'reports'));
  el.append(banner('BUILT FROM VERIFIED RECORDS ONLY // PERSONAL DATA MASKED // NO CREDENTIALS, RESTRICTED DATA OR INTERNAL NOTES // NO GUARANTEED RESULTS'));
  el.append(tabset([{ id: 'schedule', label: 'SCHEDULE', render: schedule }, { id: 'list', label: 'REPORTS', render: list }]));
}

async function schedule(el) {
  const rows = await get('reports', 'schedule');
  el.append(simpleTable([{ key: 'Code1', label: 'PROJECT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { key: 'Cadence1', label: 'CADENCE' },
    { label: 'LAST SENT', render: (p) => (p.last ? `${fmt.date(p.last.To1)} (${p.last.Status1})` : '—') },
    { label: 'NEXT DUE', render: (p) => (p.next ? h('span', {}, flag(p.flag, fmt.date(p.next.due)), h('div', { class: 'small muted' }, `${p.next.type} ${p.next.from} → ${p.next.to}`)) : flag('G', 'UP TO DATE')) },
    { label: 'IN PROGRESS', render: (p) => (p.draft ? h('a', { href: '#/reports/' + p.draft.REPid1 }, `REP-${p.draft.REPid1} ${p.draft.Status1}`) : '—') },
    { key: 'AcctName', label: 'ACCOUNT MANAGER' },
    { label: '', render: (p) => h('div', { class: 'row' },
      p.next && !p.draft && app.can('coo.reports.prepare') ? h('button', { class: 'sm primary', on: { click: () => create(p) } }, 'DRAFT REPORT →') : null,
      p.next && p.flag !== 'G' ? h('button', { class: 'sm', on: { click: () => notify(p) } }, 'NOTIFY AM →') : null) }],
  rows, { empty: 'NO PROJECTS WITH REPORTS DUE' }));
}

async function create(p) {
  const n = p.next;
  const r = await formModal({ title: `DRAFT ${n.type.toUpperCase()} REPORT // ${p.Code1}`, intro: 'Accomplishments are not typed in: they are the Completed tasks with a verified completion date inside the period.', fields: [
    { name: 'Type1', label: 'Type', type: 'select', required: true, options: ['Weekly', 'Monthly', 'Milestone', 'Incident'], value: n.type },
    { name: 'From1', label: 'From', type: 'date', required: true, value: n.from }, { name: 'To1', label: 'To', type: 'date', required: true, value: n.to },
    { name: 'Summary1', label: 'Executive summary (verified highlights only; observed results separate from recommendations)', type: 'textarea' },
    { name: 'Decisions1', label: 'Client decisions needed / next-period plan', type: 'textarea' }], onSubmit: (v) => post('reports', 'create', { PRJid1: p.PRJid1, ...v }) });
  if (r) { toast(r.message); location.hash = '#/reports/' + r.REPid1; }
}
async function notify(p) {
  const r = await formModal({ title: `NOTIFY ACCOUNT MANAGER // ${p.Code1}`, intro: 'Tell the Account Manager BEFORE the due date is missed. Never bypass verification to make the date.', fields: [
    { name: 'due', label: 'Report due', type: 'date', required: true, value: p.next.due }, { name: 'Note1', label: 'Why it is at risk, and the new date', type: 'textarea', required: true }],
  onSubmit: (v) => post('reports', 'notify_am', { PRJid1: p.PRJid1, ...v }) });
  if (r) toast(r.message);
}

async function list(el) {
  el.append(dataTable({
    load: (p) => get('reports', 'list', p), sort: '-to',
    filters: [{ name: 'status', label: 'STATUS', options: REP_STATUSES }, { name: 'type', label: 'TYPE', options: ['Weekly', 'Monthly', 'Milestone', 'Incident'] }, { name: 'mine', label: 'MINE', options: [{ value: '1', label: 'NEEDS ME' }] }],
    columns: [{ label: 'REP', render: (r) => h('span', { class: 'mono' }, `REP-${r.REPid1} v${r.Version1}`), sort: 'id' }, { key: 'Project', label: 'PROJECT', mono: true, sort: 'project' }, { key: 'Company1', label: 'CLIENT' },
      { key: 'Type1', label: 'TYPE' }, { label: 'PERIOD', render: (r) => `${fmt.date(r.From1)} → ${fmt.date(r.To1)}`, sort: 'to' }, { key: 'PreparedBy', label: 'PREPARER' },
      { label: 'STATUS', render: (r) => h('span', {}, chip(r.Status1), r.QaResult1 && r.Status1 === 'For QA' ? chip(r.QaResult1) : null, r.PrevREPid1 ? h('span', { class: 'chip grey' }, 'CORRECTION') : null), sort: 'status' },
      { label: 'DELIVERY', render: (r) => (r.Outcome1 ? (String(r.Outcome1).startsWith('FAILED') ? flag('R', r.Outcome1) : h('span', { class: 'small' }, r.Outcome1)) : '—') }],
    onRow: (r) => { location.hash = '#/reports/' + r.REPid1; },
  }));
}

// ---------------- report page ----------------
async function reportPage(el, id) {
  const r = await get('reports', 'get', { id });
  const p = r.project; const reg = r.register;
  const mine = r.Uid1 === app.me.Uid1;
  el.append(pageHead(`COO // 07 // REP-${r.REPid1} v${r.Version1}`, p.Company1, `${r.Type1} report`, [h('a', { href: '#/reports', class: 'btn' }, '← REPORTS')]));
  { const mk = seenMark(r.clientSeen, ['Sent', 'Superseded'].includes(r.Status1)); if (mk) el.append(mk); }
  if (p.AiLimit1) el.append(aiBanner(p));
  if (r.retry && r.retry.Status1 === 'Open') el.append(banner(`DELIVERY FAILED // RETRY TASK TSK-${r.retry.TSKid1} OPEN FOR THE ACCOUNT MANAGER`, 'red'));
  el.append(h('div', { class: 'row' }, chip(r.Status1), r.QaResult1 ? h('span', {}, 'QA ', chip(r.QaResult1 === 'Return' ? 'Returned' : r.QaResult1)) : null, r.frozen ? flag('G', 'SNAPSHOT FROZEN') : flag('A', 'LIVE FROM RECORDS UNTIL APPROVED'),
    h('span', { class: 'mono small' }, `${fmt.date(r.From1)} → ${fmt.date(r.To1)} · ${r.Timezone1 || ''} · FILE: ${r.fileName}`)));
  const b = [];
  if (['Draft', 'Returned'].includes(r.Status1) && mine && app.can('coo.reports.prepare')) {
    b.push(h('button', { class: 'sm', on: { click: () => editText(r) } }, 'EDIT SUMMARY →'), h('button', { class: 'sm', on: { click: () => kpiEditor(r) } }, 'KPI REGISTER →'),
      h('button', { class: 'sm primary', on: { click: () => act('reports', 'submit_qa', { id: r.REPid1 }) } }, 'SUBMIT FOR REPORT QA →'));
  }
  if (r.Status1 === 'For QA' && !r.QaResult1 && r.canQa) b.push(h('button', { class: 'sm primary', on: { click: () => qaForm(r) } }, 'REPORT QA →'));
  if (r.Status1 === 'For QA' && r.QaResult1 === 'Pass' && r.canApprove) b.push(h('button', { class: 'sm primary', on: { click: () => confirmAct_(r) } }, 'APPROVE THIS VERSION →'));
  if (r.Status1 === 'Approved' && app.can('coo.reports.send')) b.push(h('button', { class: 'sm primary', on: { click: () => sendForm(r) } }, 'RECORD SEND →'));
  if (r.Status1 === 'Sent' && app.can('coo.reports.send')) b.push(h('button', { class: 'sm', on: { click: () => outcomeForm(r) } }, 'DELIVERY OUTCOME →'));
  if (['Approved', 'Sent'].includes(r.Status1) && app.can('coo.reports.prepare')) b.push(h('button', { class: 'sm', on: { click: () => withReason(`CORRECT REP-${r.REPid1}`, 'reports', 'correct', { id: r.REPid1 }, { label: 'Revision note (what is corrected and why)', confirmLabel: 'DRAFT CORRECTION →', after: (x) => { location.hash = '#/reports/' + x.REPid1; } }) } }, 'CORRECT (NEW VERSION) →'));
  b.push(h('button', { class: 'sm', on: { click: () => printDoc(doc(r)) } }, 'PRINT / PDF →'));
  el.append(h('div', { class: 'row no-print' }, b));
  el.append(doc(r));
  el.append(card('TRACEABILITY', simpleTable([{ key: 'task', label: 'TASK' }, { label: 'EVIDENCE', render: (x) => flag(x.evidence ? 'G' : 'R', x.evidence ? 'YES' : 'MISSING') }, { label: 'DATE IN PERIOD', render: (x) => flag(x.inPeriod ? 'G' : 'R', x.inPeriod ? 'YES' : 'NO') }], r.trace, { empty: 'NO ACCOMPLISHMENTS IN THE PERIOD' })));
  el.append(card('VERSIONS', simpleTable([{ label: 'REP', render: (v) => `REP-${v.REPid1} v${v.Version1}` }, { label: 'STATUS', render: (v) => chip(v.Status1) }, { label: 'CORRECTS', render: (v) => (v.PrevREPid1 ? 'REP-' + v.PrevREPid1 : '—') }, { label: 'SENT', render: (v) => fmt.dt(v.Sent1) }],
    r.versions, { onRow: (v) => { location.hash = '#/reports/' + v.REPid1; } })));
  el.append(card('FILES · NOTES · HISTORY', recordPanels('coo_reports_tb1:' + r.REPid1, { portalToggle: true, kinds: ['Report', 'Evidence', 'Other'], defaultKind: 'Report', noteTypes: ['Review', 'Comment', 'Internal'] })));
}

/** The printable report (SOP Appendix B). */
function doc(r) {
  const p = r.project; const reg = r.register;
  const tbl = (cols, rows, empty) => (rows.length ? h('table', {}, h('thead', {}, h('tr', {}, cols.map((c) => h('th', {}, c[0])))), h('tbody', {}, rows.map((x) => h('tr', {}, cols.map((c) => h('td', {}, String(c[1](x) ?? '—'))))))) : h('p', { class: 'muted' }, empty));
  return h('article', { class: 'doc' },
    h('div', { class: 'meta mono' }, `KAM TEAM // CLIENT ${r.Type1.toUpperCase()} REPORT // ${p.Company1} // ${p.Package1} ${p.PackageName || ''} // ${r.From1} TO ${r.To1} (${r.Timezone1 || 'client time zone'}) // VERSION ${r.Version1}`),
    h('h2', {}, `${p.Company1} — ${r.Type1} report`),
    h('h3', {}, 'Executive summary'), h('p', { style: { whiteSpace: 'pre-wrap' } }, r.Summary1 || '—'),
    h('h3', {}, 'Accomplishment register (verified completed tasks)'),
    tbl([['TASK', (x) => x.task], ['WORKSTREAM', (x) => x.workstream], ['EXACT ACTION', (x) => x.action], ['STATUS', (x) => x.status], ['COMPLETED', (x) => x.completed], ['EVIDENCE', (x) => x.evidence]], reg.accomplishments || [], 'No tasks completed in this period.'),
    h('h3', {}, 'Pending, blocked and for-review work'),
    tbl([['TASK', (x) => x.task], ['ITEM', (x) => x.item], ['STATUS', (x) => x.status], ['REASON', (x) => x.reason], ['DEPENDENCY', (x) => x.dependency], ['OWNER', (x) => x.owner], ['TARGET', (x) => x.target]], reg.pending || [], 'Nothing pending.'),
    h('h3', {}, 'KPI register'),
    tbl([['METRIC', (x) => `${x.metric} (${x.kind})`], ['DEFINITION', (x) => x.definition], ['SOURCE', (x) => x.source], ['RANGE', (x) => `${x.from} → ${x.to}`], ['CURRENT', (x) => x.current], ['PRIOR', (x) => x.prior ?? 'N/A'],
      ['CHANGE %', (x) => (x.changePct === 'N/A' ? 'N/A' : x.changePct + '%')], ['LIMITATION', (x) => x.limitation]], r.Kpis1 || [], 'No KPIs reported for this period.'),
    h('h3', {}, 'Next-period plan'), tbl([['TASK', (x) => x.task], ['ITEM', (x) => x.item], ['DUE', (x) => x.due]], reg.plan || [], 'No planned items.'),
    h('h3', {}, 'Client decisions needed'), tbl([['TASK', (x) => x.task], ['ITEM', (x) => x.item]], reg.decisions || [], 'None.'),
    r.Decisions1 ? h('p', { style: { whiteSpace: 'pre-wrap' } }, r.Decisions1) : null,
    h('p', { class: 'legal small' }, 'Observed results are reported separately from recommendations, estimates, targets and projections. KAM TEAM does not guarantee search rankings, AI citations, leads, sales or revenue. Missing data is shown as N/A with the reason.'),
    h('div', { class: 'meta mono small' }, `PREPARED BY ${r.PreparedBy || '—'} · QA ${r.QaBy || '—'} ${fmt.date(r.Qa1)} · APPROVED BY ${r.ApprovedBy || '—'} ${fmt.date(r.Approved1)}${r.Sent1 ? ' · SENT ' + fmt.dt(r.Sent1) + ' VIA ' + (r.Channel1 || '') : ''}`));
}

async function editText(r) {
  const x = await formModal({ title: `EDIT REP-${r.REPid1}`, fields: [{ name: 'Summary1', label: 'Executive summary', type: 'textarea', value: r.Summary1 }, { name: 'Decisions1', label: 'Client decisions needed / plan notes', type: 'textarea', value: r.Decisions1 },
    { name: 'Timezone1', label: 'Client time zone', type: 'text', value: r.Timezone1 }], onSubmit: (v) => post('reports', 'update', { id: r.REPid1, ...v }) });
  if (x) { toast('SAVED'); rerender(); }
}

async function kpiEditor(r) {
  const rows = [...(r.Kpis1 || [])];
  const box = h('div');
  const draw = () => box.replaceChildren(rows.length ? h('table', {}, h('thead', {}, h('tr', {}, ['METRIC', 'KIND', 'SOURCE', 'CURRENT', 'PRIOR', 'LIMITATION', ''].map((c) => h('th', {}, c)))),
    h('tbody', {}, rows.map((k, i) => h('tr', {}, h('td', {}, k.metric), h('td', {}, k.kind), h('td', {}, k.source), h('td', {}, k.current ?? 'N/A'), h('td', {}, k.prior ?? '—'), h('td', { class: 'small' }, k.limitation || ''),
      h('td', {}, h('button', { class: 'sm', on: { click: () => { rows.splice(i, 1); draw(); } } }, 'REMOVE')))))) : h('div', { class: 'empty' }, 'NO KPIS YET'));
  const add = async () => {
    const v = await formModal({ title: 'ADD METRIC', intro: 'CTR = clicks / impressions × 100 · CPC = spend / clicks · cost per lead = spend / leads. Change % is computed by the server. Missing data = N/A with a reason, never 0.', fields: [
      { name: 'metric', label: 'Metric', type: 'text', required: true }, { name: 'definition', label: 'Definition', type: 'text', required: true }, { name: 'source', label: 'Source platform', type: 'text', required: true },
      { name: 'kind', label: 'Kind', type: 'select', required: true, options: ['Actual', 'Estimate', 'Target', 'Projection'] },
      { name: 'from', label: 'From', type: 'date', required: true, value: r.From1 }, { name: 'to', label: 'To', type: 'date', required: true, value: r.To1 },
      { name: 'current', label: 'Current (number or N/A)', type: 'text' }, { name: 'prior', label: 'Prior (number or N/A)', type: 'text' }, { name: 'limitation', label: 'Limitation / reason for N/A', type: 'text' }] });
    if (v) { rows.push(v); draw(); }
  };
  draw();
  const err = h('div', { class: 'err' });
  const m = modal({ title: `KPI REGISTER // REP-${r.REPid1}`, wide: true, body: h('div', { class: 'stack' }, box, h('button', { class: 'sm', on: { click: add } }, 'ADD METRIC →'), err),
    footer: [h('button', { on: { click: () => m.close() } }, 'CANCEL'), h('button', { class: 'primary', on: { click: async () => { try { await post('reports', 'update', { id: r.REPid1, Kpis1: rows }); m.close(); toast('KPI REGISTER SAVED'); rerender(); } catch (e) { err.textContent = e.message; } } } }, 'SAVE →')] });
}

async function qaForm(r) {
  const x = await formModal({ title: `REPORT QA // REP-${r.REPid1}`, intro: 'Reporting Forms 05. You are not the preparer. Pass sends it to the Account Manager to approve this exact version; Return sends it back to fix the tracker or source record first.', fields: [
    ...r.qaChecklist.map((c, i) => ({ name: 'c' + i, label: c, type: 'checkbox' })),
    { name: 'result', label: 'Result', type: 'select', required: true, options: ['Pass', 'Return'] }, { name: 'Note1', label: 'Notes (required for a Return)', type: 'textarea' }],
  onSubmit: (v) => post('reports', 'qa', { id: r.REPid1, result: v.result, Note1: v.Note1, checks: r.qaChecklist.map((_, i) => v['c' + i]) }) });
  if (x) { toast(x.message); rerender(); }
}
async function confirmAct_(r) {
  const ok = await confirmModal({ title: `APPROVE REP-${r.REPid1} v${r.Version1}`, body: 'Approving freezes the snapshot of this exact version. Issued versions are read-only; a correction is a new version.', confirmLabel: 'APPROVE →' });
  if (ok) act('reports', 'approve', { id: r.REPid1 });
}
async function sendForm(r) {
  const x = await formModal({ title: `RECORD SEND // REP-${r.REPid1}`, intro: `Upload the PDF to FILES as ${r.fileName} (client-visible). Recipients are masked in the record.`, fields: [
    { name: 'Recipients1', label: 'Recipients (role / name)', type: 'text', required: true }, { name: 'Channel1', label: 'Channel', type: 'select', required: true, options: ['Email', 'Portal', 'Email + Portal', 'Meeting'] },
    { name: 'Outcome1', label: 'Outcome / receipt', type: 'text' }], onSubmit: (v) => post('reports', 'send', { id: r.REPid1, ...v }) });
  if (x) { toast(x.message); rerender(); }
}
async function outcomeForm(r) {
  const x = await formModal({ title: `DELIVERY OUTCOME // REP-${r.REPid1}`, fields: [{ name: 'Outcome1', label: 'Outcome', type: 'text', required: true }, { name: 'failed', label: 'Delivery FAILED (creates a retry task)', type: 'checkbox' }],
    onSubmit: (v) => post('reports', 'outcome', { id: r.REPid1, ...v }) });
  if (x) { toast(x.message); rerender(); }
}
