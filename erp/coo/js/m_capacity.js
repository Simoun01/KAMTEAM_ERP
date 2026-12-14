// COO 06 // CAPACITY & WORKFORCE (Workforce Coordinator): people x weeks heat map (available vs allocated vs actual),
// division bands and HIRING SIGNAL (3 weeks above 90%), allocations (removing someone raises ACCESS_REVOKE the same day),
// and WORKFORCE requests to the CHRO.
import { h, fmt, chip, card, simpleTable, pageHead, tabset, formModal, toast, confirmModal } from '../../shared/ui/ui.js';
import { app, get, post, users, rerender } from '../../shared/ui/core.js';
import { act, banner, flag, DIVISIONS, mondayOf } from './lib.js';

const ctx = { users };
export async function capacity(el) {
  el.append(pageHead('COO // 06 // CAPACITY & WORKFORCE', 'Capacity &', 'workforce'));
  el.append(tabset([
    { id: 'heat', label: 'HEAT MAP', render: heat },
    { id: 'workforce', label: 'WORKFORCE REQUESTS', render: workforce },
    app.canAny(['coo.capacity.manage', 'coo.projects.manage']) ? { id: 'allocate', label: 'ALLOCATE', render: allocate } : null,
  ]));
}

const cell = (c) => h('td', { class: 'h ' + (c.band || '').toLowerCase(), title: `${c.basis === 'actual' ? 'LOGGED' : 'ALLOCATED'} ${c.basis === 'actual' ? c.actual : c.allocated} H / AVAILABLE ${c.available} H` },
  c.pct === null ? '—' : `${c.pct}%`, h('span', { class: 'sr-only' }, c.band === 'G' ? ' on track' : c.band === 'A' ? ' watch' : c.band === 'R' ? ' off track' : ''));

async function heat(el) {
  const divSel = h('select', { 'aria-label': 'Division' }, h('option', { value: '' }, 'ALL DIVISIONS'), DIVISIONS.map((d) => h('option', { value: d }, d)));
  const box = h('div', { class: 'stack' });
  const load = async () => {
    const m = await get('capacity', 'heatmap', { division: divSel.value });
    const head = h('tr', {}, h('th', {}, 'PERSON / DIVISION'), m.weeks.map((w) => h('th', { class: 'num' + (w === m.current ? ' sorted' : '') }, w.slice(5) + (w === m.current ? ' ◂' : ''))), h('th', {}, ''));
    const signals = m.divisions.filter((d) => d.hiringSignal);
    box.replaceChildren(
      ...signals.map((d) => banner(`HIRING SIGNAL // ${d.Division1} ABOVE 90% FOR ${d.over90Streak} WEEKS: RAISE A WORKFORCE REQUEST TO THE CHRO`, 'red')),
      h('p', { class: 'small muted' }, (m.note || '') + ' Bands: ● 70-85% · ▲ 60-69.9% or 85.1-90% · ■ below 60% or above 90%.'),
      card('DIVISIONS', h('div', { class: 'table-wrap heat' }, h('table', {}, h('thead', {}, head.cloneNode(true)), h('tbody', {}, m.divisions.map((d) => h('tr', {}, h('td', { class: 'mono' }, d.Division1), d.cells.map(cell),
        h('td', {}, d.hiringSignal ? flag('R', 'HIRING SIGNAL') : d.over90Streak ? flag('A', d.over90Streak + ' WK > 90%') : null))))))),
      card('PEOPLE', h('div', { class: 'table-wrap heat' }, h('table', {}, h('thead', {}, head), h('tbody', {}, m.people.map((p) => h('tr', {}, h('td', { class: 'small' }, `${p.Unamefull1} · ${p.Division1}`, h('div', { class: 'muted' }, p.Title1)), p.cells.map(cell),
        h('td', {}, p.over90Streak >= m.hiringWeeks ? flag('R', p.over90Streak + ' WK > 90%') : null))))))));
  };
  divSel.addEventListener('change', load);
  el.append(h('div', { class: 'row' }, divSel), box); await load();
}

async function workforce(el) {
  const rows = await get('capacity', 'workforce');
  el.append(h('p', { class: 'small muted' }, 'WORKFORCE requests are raised from 01 ONBOARDING; the CHRO names the people. Allocations follow the approval.'));
  el.append(simpleTable([{ label: 'TASK', render: (t) => 'TSK-' + t.TSKid1 }, { key: 'Code1', label: 'PROJECT', mono: true }, { key: 'RequestedBy', label: 'REQUESTED BY' },
    { label: 'REQUEST / PEOPLE', render: (t) => h('div', { class: 'small', style: { whiteSpace: 'pre-wrap' } }, String(t.Note1 || '').replace(/\[EMP:[\d,]+\]/, '')) },
    { label: 'STATUS', render: (t) => chip(t.Status1) }], rows, { onRow: (t) => { if (t.PRJid1) location.hash = '#/projects/' + t.PRJid1; }, empty: 'NO WORKFORCE REQUESTS' }));
}

async function allocate(el) {
  const prj = await get('projects', 'list', { per: 500, status: '' });
  const live = prj.rows.filter((p) => ['Onboarding', 'Active', 'On Hold', 'Handover', 'Recurring'].includes(p.Status1));
  const sel = h('select', { 'aria-label': 'Project' }, h('option', { value: '' }, 'CHOOSE A PROJECT…'), live.map((p) => h('option', { value: p.PRJid1 }, `${p.Code1} ${p.Company1}`)));
  const box = h('div');
  const load = async () => {
    if (!sel.value) { box.replaceChildren(); return; }
    const rows = await get('capacity', 'project', { id: sel.value });
    const people = [...new Map(rows.map((r) => [r.WorkerUid1, r])).values()];
    box.replaceChildren(
      h('div', { class: 'row no-print' }, h('button', { class: 'primary sm', on: { click: () => alloc() } }, 'SET ALLOCATION →')),
      simpleTable([{ key: 'Unamefull1', label: 'PERSON' }, { key: 'Title1', label: 'POSITION' }, { label: 'WEEKS', render: (p) => rows.filter((r) => r.WorkerUid1 === p.WorkerUid1).map((r) => `${r.Week1.slice(5)}: ${fmt.num(r.Hours1, 1)}`).join(' · ') },
        { label: '', render: (p) => h('button', { class: 'sm danger', on: { click: async () => {
          const n = await confirmModal({ title: `REMOVE ${p.Unamefull1}`, body: 'Sets their current and future allocations on this project to 0. If they no longer work for this client, the CTO gets an ACCESS_REVOKE task today.', reason: 'Reason', confirmLabel: 'REMOVE →', danger: true });
          if (n) act('capacity', 'remove', { PRJid1: Number(sel.value), WorkerUid1: p.WorkerUid1, Note1: n }, 'REMOVED', load);
        } } }, 'REMOVE →') }], people, { empty: 'NO ALLOCATIONS FROM 2 WEEKS AGO ONWARDS' }));
  };
  const alloc = async () => {
    const r = await formModal({ title: 'SET ALLOCATION', ctx, intro: 'Planned hours per person per week. The CHRO approves the WORKFORCE request first.', fields: [
      { name: 'WorkerUid1', label: 'Person', type: 'user', required: true }, { name: 'Week1', label: 'From week (Monday)', type: 'date', required: true, value: mondayOf() },
      { name: 'Weeks1', label: 'Number of weeks', type: 'number', min: 1, max: 26, value: 1 }, { name: 'Hours1', label: 'Hours per week', type: 'number', step: '0.25', required: true },
      { name: 'Note1', label: 'Note', type: 'text' }], onSubmit: (v) => post('capacity', 'allocate', { PRJid1: Number(sel.value), ...v }) });
    if (r) { toast(r.message); load(); }
  };
  sel.addEventListener('change', load);
  el.append(h('div', { class: 'row' }, sel), box);
}
