// CTO 10 // TECHNICAL SCOPE & EXCEPTIONS: SCOPE tasks (CGO proposals: feasibility, data access, platform limits,
// PIA need for regulated clients; COO P05/P06 architecture and UI/UX gates) and technical QA_EXCEPTION tasks.
import { h, fmt, chip, card, kv, pageHead, dataTable, drawer, countdown, put } from '../../shared/ui/ui.js';
import { app, get } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { withReason } from './lib.js';

export async function scope(el) {
  el.append(pageHead('CTO // 10 // TECHNICAL SCOPE & EXCEPTIONS', 'Technical', 'gate'));
  el.append(dataTable({
    columns: [
      { label: 'TASK', render: (t) => 'TSK-' + t.TSKid1, mono: true }, { label: 'TYPE', sort: 'type', render: (t) => h('span', { class: 'chip ink' }, t.Type1) },
      { key: 'Title1', label: 'REQUEST' }, { label: 'FROM', render: (t) => `${t.FromSys1.toUpperCase()} · ${t.RaisedBy || ''}` },
      { label: 'DUE', sort: 'due', render: (t) => (t.Status1 === 'Open' ? countdown(t.Due1) : fmt.dt(t.Done1)) }, { label: 'STATUS', sort: 'status', render: (t) => chip(t.Status1) },
    ],
    filters: [{ name: 'type', label: 'TYPE', options: ['SCOPE', 'QA_EXCEPTION'] }, { name: 'status', label: 'STATUS', options: [{ value: 'Open', label: 'OPEN' }, { value: 'Approved', label: 'APPROVED' }, { value: 'Rejected', label: 'REJECTED' }, { value: 'all', label: 'EVERYTHING' }] }],
    initialFilters: { status: 'Open' },
    load: (p) => get('scope', 'list', p), onRow: (t) => open(t.TSKid1),
  }));
}

async function open(id) {
  const t = await get('scope', 'get', { id });
  const c = t.context || {};
  const can = t.Status1 === 'Open' && t.Uid1 !== app.me.Uid1;
  drawer({ title: `TSK-${t.TSKid1} // ${t.Type1}`, subtitle: t.Title1,
    actions: can ? ['Approved', 'Rejected'].map((d) => h('button', { class: 'sm' + (d === 'Approved' ? ' primary' : ''), on: { click: () => withReason(`${d === 'Approved' ? 'APPROVE' : 'REJECT'} TSK-${t.TSKid1}`, 'scope', 'decide', { id: t.TSKid1, decision: d }, { label: d === 'Approved' ? 'Feasibility / conditions (data access, platform limits, PIA)' : 'Why not feasible / what must change', confirmLabel: d === 'Approved' ? 'APPROVE →' : 'REJECT →', msg: d.toUpperCase() }) } }, d === 'Approved' ? 'APPROVE →' : 'REJECT →')) : [],
    tabs: [
      { id: 's', label: 'CONTEXT', render: (x) => put(x, c.piaNeeded ? h('div', { class: 'banner red' }, '■ REGULATED CLIENT WITHOUT A PIA // A PIA FILE IS REQUIRED BEFORE IMPLEMENTATION') : null,
        c.AiLimit1 ? h('div', { class: 'banner warn' }, 'AI RESTRICTED // ' + c.AiLimit1) : null,
        kv([['STATUS', chip(t.Status1)], ['RAISED BY', t.RaisedBy], ['FROM', t.FromSys1?.toUpperCase()], ['DUE', fmt.dt(t.Due1)], ['REF', t.Ref1],
          c.Company1 ? ['CLIENT', `${c.Company1} (${c.Industry1 || '—'})${Number(c.Regulated1) ? ' · REGULATED' : ''}`] : null,
          c.Deal ? ['DEAL', `${c.Deal} · ${c.DealType || ''}`] : null, c.Title1 && c.PROid1 ? ['PROPOSAL', `v${c.Version1} ${c.Title1}`] : null,
          c.Project ? ['PROJECT', `${c.Project} · ${c.Package1}`] : null, c.Workstream1 ? ['DELIVERABLE', `${c.Title1} (${c.Workstream1})`] : null]),
        c.Summary1 ? card('PROPOSAL SUMMARY', h('div', { style: { whiteSpace: 'pre-wrap' } }, c.Summary1)) : null,
        t.Note1 ? card('REQUEST NOTE', h('div', { style: { whiteSpace: 'pre-wrap' } }, t.Note1)) : null) },
      { id: 'r', label: 'NOTES / FILES', render: (x) => x.append(recordPanels('tasks_tb1:' + t.TSKid1, { canEdit: app.can('cto.scope.review') })) },
    ] });
}
