// CHRO 07 // PERFORMANCE: reviews on the eight Policy 19 areas (Quality, Productivity and Reliability are filled
// from COO data, never typed), PIPs (support to reach the standard, never a dismissal ground on their own), eNPS.
import { h, fmt, chip, card, kv, stat, pageHead, tabset, dataTable, simpleTable, drawer, formModal, toast, empty, put } from '../../shared/ui/ui.js';
import { app, get, post, rerender, byMonth } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { act, REVIEW_AREAS, AUTO_AREAS, RELIGION_HINT, scoreChip, parseGoals } from './lib.js';

const manage = () => app.can('chro.performance.manage');
function quarter() { const d = new Date(); const q = Math.floor(d.getMonth() / 3); const y = d.getFullYear(); return { cycle: `${y}-Q${q + 1}`, start: `${y}-${String(q * 3 + 1).padStart(2, '0')}-01`, end: new Date(Date.UTC(y, q * 3 + 3, 0)).toISOString().slice(0, 10) }; }

export async function performance(el, params) {
  el.append(pageHead('CHRO // 07 // PERFORMANCE', 'Reviews &', 'eNPS', [
    manage() ? h('button', { class: 'primary', on: { click: () => newReview('Review') } }, 'NEW REVIEW →') : null,
    manage() ? h('button', { class: 'sm', on: { click: () => newReview('PIP') } }, 'START A PIP →') : null]));
  el.append(tabset([
    { id: 'reviews', label: 'REVIEWS & PIPS', render: list },
    app.can('chro.performance.view') ? { id: 'enps', label: 'eNPS', render: byMonth(enps) } : null,
  ]));
  if (params[0] && /^\d+$/.test(params[0])) openReview(Number(params[0]));
}

function list(el) {
  el.append(dataTable({
    columns: [
      { label: 'ID', render: (r) => h('span', { class: 'mono' }, 'REV-' + r.REVid1) }, { key: 'Unamefull1', label: 'PERSON' }, { key: 'Division1', label: 'DIV' }, { key: 'Type1', label: 'TYPE' },
      { key: 'Cycle1', label: 'CYCLE' }, { label: 'PERIOD', render: (r) => `${fmt.date(r.Start1)} → ${fmt.date(r.End1)}` }, { label: 'RATING', render: (r) => scoreChip(r.Rating1) },
      { key: 'ReviewerName', label: 'REVIEWER' }, { label: 'STATUS', render: (r) => chip(r.Status1) },
    ],
    filters: [{ name: 'Type1', label: 'TYPE', options: ['Review', 'PIP'] }, { name: 'Status1', label: 'STATUS', options: ['Draft', 'Submitted', 'Acknowledged', 'Active', 'Passed', 'Exited'] }],
    load: (p) => get('performance', 'list', p), onRow: (r) => openReview(r.REVid1),
  }));
}

async function newReview(type) {
  const people = (await get('employees', 'pick')).filter((p) => p.AccountUid1 !== app.me.Uid1).map((p) => ({ value: p.EMPid1, label: `${p.Unamefull1} · ${p.Title1} · ${p.Code1}` }));
  const q = quarter();
  if (type === 'PIP') {
    const r = await formModal({
      title: 'START A PERFORMANCE IMPROVEMENT PLAN', submitLabel: 'START PIP →', wide: true,
      intro: h('div', { class: 'banner' }, 'A PIP IS SUPPORT TO REACH A STANDARD THE PERSON WAS TOLD ABOUT. IT NEEDS THE DOCUMENTED GAP, THE STANDARD, THE SUPPORT AND MEASURABLE OBJECTIVES. A FAILED PIP ALONE IS NOT A DISMISSAL GROUND.'),
      fields: [
        { name: 'EMPid1', label: 'Employee', type: 'select', required: true, options: people }, { name: 'Cycle1', label: 'Cycle', required: true, value: q.cycle },
        { name: 'Start1', label: 'Start', type: 'date', required: true, value: new Date().toISOString().slice(0, 10) }, { name: 'End1', label: 'End (usually 30-90 days)', type: 'date', required: true },
        { name: 'gap', label: 'The documented gap (facts, data)', type: 'textarea', required: true, hint: RELIGION_HINT },
        { name: 'standard', label: 'The standard expected', type: 'textarea', required: true },
        { name: 'support', label: 'The support KAM gives (coaching, training, tools)', type: 'textarea', required: true },
        { name: 'objectives', label: 'Measurable objectives', type: 'textarea', required: true },
      ],
      onSubmit: (v) => post('performance', 'create', { ...v, Type1: 'PIP' }),
    });
    if (r) { toast('PIP STARTED'); openReview(r.REVid1); }
    return;
  }
  const r = await formModal({
    title: 'NEW REVIEW', submitLabel: 'CREATE DRAFT →', intro: 'Creates a Draft. Quality, Productivity and Reliability are filled from COO and attendance data; you score the other five areas next.',
    fields: [
      { name: 'EMPid1', label: 'Employee', type: 'select', required: true, options: people }, { name: 'Cycle1', label: 'Cycle (e.g. 2026-Q4)', required: true, value: q.cycle },
      { name: 'Start1', label: 'Period start', type: 'date', required: true, value: q.start }, { name: 'End1', label: 'Period end', type: 'date', required: true, value: q.end },
    ],
    onSubmit: (v) => post('performance', 'create', { ...v, Type1: 'Review', scores: '{}' }),
  });
  if (r) { toast('DRAFT CREATED'); openReview(r.REVid1); }
}

async function openReview(id) {
  const r = await get('performance', 'get', { id });
  const g = parseGoals(r.Goals1);
  const self = r.AccountUid1 === app.me.Uid1;
  const canEdit = manage() && !self;
  const actions = [
    canEdit && r.Type1 === 'Review' && r.Status1 === 'Draft' ? h('button', { class: 'sm primary', on: { click: () => editReview(r, g) } }, 'SCORE & WRITE →') : null,
    canEdit && r.Type1 === 'Review' && r.Status1 === 'Draft' ? h('button', { class: 'sm', on: { click: () => act('performance', 'submit', { id }, 'SUBMITTED // THE EMPLOYEE CAN NOW READ AND ACKNOWLEDGE IT') } }, 'SUBMIT TO EMPLOYEE →') : null,
    canEdit && r.Type1 === 'PIP' && r.Status1 === 'Active' ? h('button', { class: 'sm primary', on: { click: () => closePip(r) } }, 'CLOSE PIP →') : null,
    self && r.Status1 === 'Submitted' ? h('span', { class: 'small muted' }, 'ACKNOWLEDGE IT IN MY HR') : null,
  ];
  drawer({
    title: `${r.Type1.toUpperCase()} // ${r.Unamefull1}`, subtitle: `${r.Code1} · ${r.Title1} · ${r.Cycle1} · ${r.Status1}`, actions,
    tabs: [
      { id: 'review', label: r.Type1 === 'PIP' ? 'PLAN' : 'REVIEW', render: (x) => put(x, kv([['PERSON', `${r.Unamefull1} · ${r.Code1}`], ['REVIEWER', r.ReviewerName], ['PERIOD', `${fmt.date(r.Start1)} → ${fmt.date(r.End1)}`], ['RATING', scoreChip(r.Rating1)], ['STATUS', chip(r.Status1)]]),
        r.Type1 === 'PIP' ? h('div', { class: 'banner' }, 'SUPPORT TO REACH THE STANDARD // A FAILED PIP ALONE IS NOT A DISMISSAL GROUND') : null,
        r.Type1 === 'Review' ? card('EIGHT AREAS (POLICY 19)', simpleTable([{ key: 'a', label: 'AREA' }, { label: 'SCORE', render: (z) => scoreChip(z.s) }, { label: 'SOURCE', render: (z) => (AUTO_AREAS.includes(z.a) ? h('span', { class: 'chip ink' }, 'AUTO') : 'REVIEWER') }, { key: 'd', label: 'BASIS' }],
          REVIEW_AREAS.map((a) => ({ a, s: g.scores[a], d: g.auto[a] || '' })))) : null,
        card(r.Type1 === 'PIP' ? 'OBJECTIVES' : 'GOALS NEXT PERIOD', h('div', { style: { whiteSpace: 'pre-wrap' } }, g.goals || '—')),
        card(r.Type1 === 'PIP' ? 'SUPPORT' : 'STRENGTHS', h('div', { style: { whiteSpace: 'pre-wrap' } }, r.Strengths1 || '—')),
        card(r.Type1 === 'PIP' ? 'GAP AND STANDARD' : 'TO IMPROVE', h('div', { style: { whiteSpace: 'pre-wrap' } }, r.Improve1 || '—'))) },
      { id: 'record', label: 'NOTES · FILES · HISTORY', render: (x) => x.append(recordPanels('chro_reviews_tb1:' + id, { canEdit, kinds: ['Evidence', 'Acknowledgment', 'Other'], hint: RELIGION_HINT })) },
    ],
  });
}

async function editReview(r, g) {
  const auto = await get('performance', 'autofill', { EMPid1: r.EMPid1, Start1: r.Start1, End1: r.End1 });
  const opts = ['', '1', '2', '3', '4', '5'].map((v) => ({ value: v, label: v ? `${v} — ${['', 'Unacceptable', 'Below standard', 'Meets standard', 'Above standard', 'Outstanding'][v]}` : '—' }));
  const res = await formModal({
    title: `SCORE // ${r.Unamefull1} // ${r.Cycle1}`, submitLabel: 'SAVE DRAFT →', wide: true,
    intro: h('div', { class: 'stack' }, h('div', { class: 'small' }, 'AUTO (from COO and attendance data, recalculated on save):'),
      simpleTable([{ key: 'a', label: 'AREA' }, { label: 'SCORE', render: (z) => scoreChip(z.s) }, { key: 'd', label: 'BASIS' }], AUTO_AREAS.map((a) => ({ a, s: auto[a]?.score, d: auto[a]?.detail })))),
    fields: [
      ...REVIEW_AREAS.filter((a) => !AUTO_AREAS.includes(a)).map((a) => ({ name: 's_' + a, label: a, type: 'select', options: opts, value: g.scores[a] ? String(g.scores[a]) : '' })),
      { name: 'goals', label: 'Goals for next period', type: 'textarea', value: g.goals, hint: RELIGION_HINT },
      { name: 'Strengths1', label: 'Strengths (examples)', type: 'textarea', value: r.Strengths1 || '' },
      { name: 'Improve1', label: 'To improve (examples, support offered)', type: 'textarea', value: r.Improve1 || '' },
    ],
    onSubmit: (v) => {
      const scores = {}; for (const a of REVIEW_AREAS) if (v['s_' + a]) scores[a] = Number(v['s_' + a]);
      return post('performance', 'update', { id: r.REVid1, scores: JSON.stringify(scores), goals: v.goals, Strengths1: v.Strengths1, Improve1: v.Improve1 });
    },
  });
  if (res) { toast('SAVED'); rerender(); }
}

async function closePip(r) {
  const res = await formModal({ title: `CLOSE PIP // ${r.Unamefull1}`, submitLabel: 'CLOSE PIP →',
    intro: 'Passed: the standard is met. Exited: the person left. A failed PIP alone is not a ground for dismissal; any separation follows due process in 08 // CASES and 09 // SEPARATION.',
    fields: [{ name: 'Status1', label: 'Outcome', type: 'select', required: true, options: ['Passed', 'Exited'] }, { name: 'Note1', label: 'Outcome against each objective', type: 'textarea', required: true, hint: RELIGION_HINT }],
    onSubmit: (v) => post('performance', 'pip_close', { id: r.REVid1, ...v }) });
  if (res) { toast('PIP CLOSED'); rerender(); }
}

async function enps(el) {
  const e = await get('performance', 'enps');
  const per = app.period;
  el.append(card('SURVEY', h('div', { class: 'row' }, e.open ? h('span', { class: 'chip a' }, `▲ OPEN // ${e.open}`) : h('span', { class: 'chip grey' }, 'NO SURVEY OPEN'),
    manage() && !e.open ? h('button', { class: 'sm primary', on: { click: () => act('performance', 'enps_open', { Period1: per }, `SURVEY ${per} OPEN // STAFF ANSWER IN MY HR`) } }, `OPEN SURVEY ${per} →`) : null,
    manage() && e.open ? h('button', { class: 'sm', on: { click: () => act('performance', 'enps_open', { Period1: '' }, 'SURVEY CLOSED') } }, 'CLOSE SURVEY →') : null),
  h('div', { class: 'small muted' }, 'Anonymous: answers carry the division and the day only, never a name. Divisions with fewer than 5 answers and periods with fewer than 5 answers show no score or comments.')));
  if (!e.periods.length) { el.append(empty('NO ANSWERS YET')); return; }
  for (const p of e.periods) {
    el.append(card(`eNPS // ${p.Period1}`, h('div', { class: 'grid g4' }, stat(p.score === null ? '—' : p.score, 'eNPS (% 9-10 − % 0-6)'), stat(p.n, 'ANSWERS')),
      simpleTable([{ key: 'Division1', label: 'DIVISION' }, { label: 'ANSWERS', num: true, render: (d) => (d.hidden ? 'FEWER THAN 5' : d.n) }, { label: 'eNPS', num: true, render: (d) => (d.hidden ? '—' : d.score) }], p.divisions),
      p.comments.length ? h('ul', {}, p.comments.map((c) => h('li', {}, c))) : null));
  }
}
