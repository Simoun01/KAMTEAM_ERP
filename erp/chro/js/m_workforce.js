// CHRO 06 // WORKFORCE: WORKFORCE requests from the COO (project staffing). Availability for the next 4 weeks
// (capacity − allocations − leave), proposals, CHRO approval (approval matrix), or RECRUIT → a Draft requisition.
import { h, fmt, chip, card, kv, pageHead, tabset, dataTable, simpleTable, drawer, formModal, toast, countdown, empty } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { act, withReason, DIVISIONS, RELIGION_HINT, person, flag } from './lib.js';

export async function workforce(el, params) {
  el.append(pageHead('CHRO // 06 // WORKFORCE', 'Workforce', 'allocation'));
  el.append(tabset([
    { id: 'requests', label: 'REQUESTS', render: requests },
    { id: 'avail', label: 'AVAILABILITY // 4 WEEKS', render: availability },
  ]));
  if (params[0] && /^\d+$/.test(params[0])) openRequest(Number(params[0]));
}

function requests(el) {
  el.append(dataTable({
    columns: [
      { label: 'TASK', render: (t) => h('span', { class: 'mono' }, 'TSK-' + t.TSKid1) }, { label: 'PROJECT', render: (t) => (t.PrjCode ? `${t.PrjCode} · ${t.PrjName}` : t.Ref1) },
      { key: 'Package1', label: 'PKG' }, { key: 'FromName', label: 'FROM' }, { label: 'DUE', sort: 'due', render: (t) => (t.Status1 === 'Open' ? countdown(t.Due1) : fmt.dt(t.Done1)) },
      { key: 'proposals', label: 'PROPOSALS', num: true }, { label: 'STATUS', render: (t) => chip(t.Status1) },
    ],
    filters: [{ name: 'Status1', label: 'STATUS', options: ['Open', 'Approved', 'Rejected', 'Done', 'all'] }],
    initialFilters: { Status1: 'Open' }, search: false,
    load: (p) => get('workforce', 'list', p), onRow: (t) => openRequest(t.TSKid1),
  }));
}

function band(p) { const v = Number(p); return v > 90 ? flag('R', v + '%') : v >= 70 ? flag('G', v + '%') : v >= 60 ? flag('A', v + '%') : h('span', { class: 'chip grey' }, v + '%'); }
function availTable(rows, pick) {
  return simpleTable([
    pick ? { label: '', render: (r) => { const cb = h('input', { type: 'checkbox', 'aria-label': 'Pick ' + r.Unamefull1, value: r.EMPid1 }); cb.checked = pick.has(r.EMPid1); cb.addEventListener('change', () => (cb.checked ? pick.add(r.EMPid1) : pick.delete(r.EMPid1))); return cb; } } : null,
    { label: 'PERSON', render: person }, { key: 'Title1', label: 'POSITION' }, { key: 'Division1', label: 'DIV' }, { label: 'STATUS', render: (r) => chip(r.Status1) },
    { label: 'CAPACITY H', num: true, render: (r) => fmt.num(r.capacity, 0) }, { label: 'ALLOCATED H', num: true, render: (r) => fmt.num(r.allocated, 0) },
    { label: 'LEAVE', render: (r) => (r.leaveDays ? `${r.leaveDays} D` : '—') }, { label: 'FREE H', num: true, render: (r) => fmt.num(r.free, 0) }, { label: 'UTIL.', render: (r) => band(r.utilPct) },
  ].filter(Boolean), rows, { empty: 'NOBODY IN THIS DIVISION' });
}

async function availability(el) {
  const sel = h('select', { 'aria-label': 'Division' }, h('option', { value: '' }, 'DIVISION: ALL'), DIVISIONS.map((d) => h('option', { value: d }, d)));
  const box = h('div');
  const load = async () => { const a = await get('workforce', 'availability', sel.value ? { Division1: sel.value } : {}); box.replaceChildren(h('div', { class: 'mono small muted' }, `${a.from} → ${a.to} · healthy 70–85% · over 90% = overloaded`), availTable(a.rows)); };
  sel.addEventListener('change', load);
  el.append(h('div', { class: 'row' }, sel), box);
  await load();
}

async function openRequest(id) {
  const w = await get('workforce', 'get', { id });
  const t = w.task; const p = w.project;
  const open = t.Status1 === 'Open';
  const pick = new Set(w.proposals[0]?.EMPids || []);
  const actions = open ? [
    app.can('chro.workforce.propose') ? h('button', { class: 'sm', on: { click: async () => {
      if (!pick.size) { toast('TICK THE PEOPLE IN AVAILABILITY FIRST', 'err'); return; }
      const r = await formModal({ title: 'PROPOSE PEOPLE', fields: [{ name: 'Note1', label: 'Note for the CHRO (optional)', type: 'textarea', hint: RELIGION_HINT }], onSubmit: (v) => post('workforce', 'propose', { id, EMPids: [...pick], ...v }) });
      if (r) { toast('PROPOSED'); d.close(); openRequest(id); }
    } } }, 'PROPOSE TICKED →') : null,
    app.can('chro.workforce.approve') ? h('button', { class: 'sm primary', on: { click: async () => {
      if (!pick.size) { toast('TICK THE PEOPLE IN AVAILABILITY FIRST', 'err'); return; }
      const r = await formModal({ title: 'APPROVE ALLOCATION', intro: 'The COO is told who is allocated; the PM then books hours in COO allocations.', fields: [{ name: 'Note1', label: 'Note (optional)', type: 'textarea', hint: RELIGION_HINT }], onSubmit: (v) => post('workforce', 'approve', { id, EMPids: [...pick], ...v }) });
      if (r) { toast('APPROVED // COO INFORMED'); d.close(); rerender(); }
    } } }, 'APPROVE TICKED →') : null,
    app.can('chro.workforce.approve') ? h('button', { class: 'sm danger', on: { click: () => withReason('NOT ALLOCATED', 'workforce', 'reject', { id }, { label: 'Why (the COO sees it)', danger: true, confirmLabel: 'REJECT →', msg: 'REJECTED' }) } }, 'REJECT →') : null,
    h('button', { class: 'sm', on: { click: async () => {
      const r = await formModal({ title: 'NO STAFF AVAILABLE // RECRUIT', submitLabel: 'DRAFT REQUISITION →', intro: 'Drafts a requisition for CHRO approval in 04 // RECRUITMENT and notes it on this request.',
        fields: [{ name: 'Title1', label: 'Role', required: true }, { name: 'Division1', label: 'Division', type: 'select', required: true, options: DIVISIONS, value: w.division || '' }, { name: 'TargetStart1', label: 'Target start', type: 'date' }],
        onSubmit: (v) => post('workforce', 'recruit', { id, ...v, TargetStart1: v.TargetStart1 || null }) });
      if (r) { toast('DRAFT REQ-' + r.REQid1 + ' CREATED'); d.close(); openRequest(id); }
    } } }, 'RECRUIT →'),
  ] : [];
  const d = drawer({
    title: `WORKFORCE // TSK-${t.TSKid1}`, subtitle: p ? `${p.Code1} · ${p.Name1}` : t.Ref1, actions,
    tabs: [
      { id: 'req', label: 'REQUEST', render: (x) => x.append(
        kv([['STATUS', chip(t.Status1)], ['DUE', open ? countdown(t.Due1) : fmt.dt(t.Done1)], ['PROJECT', p ? `${p.Code1} · ${p.Name1}` : '—'], ['PACKAGE', p ? `${p.Package1} · ${p.PackageName || ''}` : '—'],
          ['PM', p?.PmName], ['PROJECT DATES', p ? `${fmt.date(p.Start1)} → ${fmt.date(p.Due1)}` : '—'], ['BUDGET HOURS', p ? fmt.num(p.BudgetHrs1, 0) : '—'], ['DIVISION', w.division || '—']]),
        card('WHAT THE COO ASKED', h('div', { style: { whiteSpace: 'pre-wrap' } }, t.Note1 || t.Title1)),
        card('PROPOSALS', w.proposals.length ? w.proposals.map((n) => h('div', { class: 'note' }, h('div', { class: 'mono small muted' }, `${n.Author} · ${fmt.dt(n.NOTdate1)}`), h('div', { style: { whiteSpace: 'pre-wrap' } }, n.Body1.replace(/\s*\[EMP:[\d,]+\]/, '')),
          open ? h('button', { class: 'sm', on: { click: () => { pick.clear(); n.EMPids.forEach((i) => pick.add(i)); toast('TICKED IN AVAILABILITY'); } } }, 'USE THIS PROPOSAL →') : null)) : empty('NO PROPOSALS YET'))) },
      { id: 'avail', label: `AVAILABILITY${w.division ? ' // ' + w.division : ''}`, render: (x) => x.append(h('div', { class: 'mono small muted' }, `${w.availability.from} → ${w.availability.to} · tick people, then PROPOSE or APPROVE`), availTable(w.availability.rows, open ? pick : null)) },
    ],
  });
}
