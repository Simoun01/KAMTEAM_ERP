// CHRO 11 // HEADCOUNT PLAN: 12 months × divisions, planned (chro_plan_tb1) vs actual (employed at month end).
import { h, card, pageHead, formModal, toast, rag } from '../../shared/ui/ui.js';
import { get, post, rerender } from '../../shared/ui/core.js';

export async function plan(el) {
  const g = await get('plan', 'grid');
  el.append(pageHead('CHRO // 11 // HEADCOUNT PLAN', 'Headcount', 'plan'));
  el.append(h('div', { class: 'small muted' }, 'Each cell: actual / planned. Actual = people employed at month end (today for the current month). ' + (g.canEdit ? 'Click a cell to change the plan.' : '')));
  const tot = (m, k) => g.divisions.reduce((a, d) => a + (k === 'plan' ? (g.plan[d]?.[m] ?? 0) : (g.actual[d]?.[m] ?? 0)), 0);
  const cell = (d, m) => {
    const p = g.plan[d]?.[m]; const a = g.actual[d]?.[m];
    const gap = p !== undefined && a !== null && a !== undefined ? a - p : null;
    const cls = gap === null ? '' : gap === 0 ? 'g' : Math.abs(gap) === 1 ? 'a' : 'r';
    const td = h('td', { class: 'h ' + cls, title: gap === null ? '' : `gap ${gap > 0 ? '+' : ''}${gap}` }, `${a ?? '·'} / ${p ?? '—'}`);
    if (g.canEdit) { td.tabIndex = 0; td.style.cursor = 'pointer'; const go = () => edit(d, m, p); td.addEventListener('click', go); td.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); }); }
    return td;
  };
  el.append(card('ACTUAL / PLANNED', h('div', { class: 'table-wrap' }, h('table', { class: 'heat' },
    h('thead', {}, h('tr', {}, h('th', {}, 'DIVISION'), g.months.map((m) => h('th', { class: 'num' }, m)))),
    h('tbody', {}, g.divisions.map((d) => h('tr', {}, h('td', { class: 'mono' }, d), g.months.map((m) => cell(d, m)))),
      h('tr', {}, h('td', { class: 'mono' }, h('strong', {}, 'TOTAL')), g.months.map((m) => h('td', { class: 'h' }, h('strong', {}, `${g.actual[g.divisions[0]]?.[m] === null ? '·' : tot(m, 'actual')} / ${tot(m, 'plan')}`)))))))),
  h('div', { class: 'row small' }, rag('G'), ' on plan ', rag('A'), ' ±1 ', rag('R'), ' 2 or more off'));
}

async function edit(d, m, p) {
  const r = await formModal({ title: `PLAN // ${d} // ${m}`, submitLabel: 'SAVE PLAN →', fields: [{ name: 'Planned1', label: 'Planned headcount', type: 'number', min: 0, required: true, value: p ?? '' }],
    onSubmit: (v) => post('plan', 'set', { Period1: m, Division1: d, Planned1: v.Planned1 }) });
  if (r) { toast('PLAN SAVED'); rerender(); }
}
