// COO 05 // TIMESHEETS: weekly grid (projects / tasks x days), SAVE (draft), SUBMIT WEEK →, approvals by the project's PM,
// Division Manager or the COO (never your own), and missing timesheets (Amber Monday, Red Wednesday). Approved weeks are locked.
import { h, fmt, chip, card, simpleTable, pageHead, tabset, toast, confirmModal, stat, clear } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { act, banner, flag, mondayOf, addDays } from './lib.js';

export async function timesheets(el, params = []) {
  el.append(pageHead('COO // 05 // TIMESHEETS', 'Time', 'sheets'));
  el.append(tabset([
    app.can('coo.timesheets.log') ? { id: 'week', label: 'MY WEEK', render: week } : null,
    app.can('coo.timesheets.approve') ? { id: 'approvals', label: 'APPROVALS', render: approvals } : null,
    app.canAny(['coo.timesheets.approve', 'coo.capacity.view']) ? { id: 'missing', label: 'MISSING', render: missing } : null,
  ], params[0]));
}

async function week(el) {
  let wk = mondayOf();
  const box = h('div', { class: 'stack' });
  const load = async () => {
    const w = await get('timesheets', 'week', { week: wk });
    const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(w.week, i));
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }); // the server's day; UTC would lock today until 8 AM
    const keyOf = (r) => `${r.PRJid1}:${r.DLVid1 || ''}`;
    const lines = new Map();
    for (const r of w.rows) { const k = keyOf(r); if (!lines.has(k)) lines.set(k, { PRJid1: r.PRJid1, DLVid1: r.DLVid1, label: `${r.Project}${r.Task ? ' · ' + r.Task : ''}`, cells: {} }); lines.get(k).cells[r.Work1] = r; }
    const inputs = [];
    const lineRow = (ln) => h('tr', {}, h('td', { class: 'small' }, ln.label), days.map((d) => {
      const r = ln.cells[d]; const locked = r && !['Draft', 'Rejected'].includes(r.Status1);
      const inp = h('input', { type: 'number', step: '0.25', min: '0', max: '16', 'aria-label': `${ln.label} ${d}`, style: { width: '64px' }, disabled: locked || d > today, value: r ? Number(r.Hours1) : '' });
      inputs.push({ inp, ln, d, r });
      return h('td', { class: 'h' }, inp, r ? h('div', { class: 'small' }, r.Status1 === 'Rejected' ? flag('R', 'RETURNED') : r.Status1 === 'Draft' ? '' : chip(r.Status1)) : null);
    }));
    const tbody = h('tbody', {}, [...lines.values()].map(lineRow));
    const prjSel = h('select', { 'aria-label': 'Project' }, h('option', { value: '' }, 'ADD A LINE: PROJECT…'), w.projects.map((p) => h('option', { value: p.PRJid1 }, `${p.Code1} ${p.Name1}`)));
    const tskSel = h('select', { 'aria-label': 'Task' }, h('option', { value: '' }, '(NO SPECIFIC TASK)'));
    prjSel.addEventListener('change', () => { const p = w.projects.find((x) => String(x.PRJid1) === prjSel.value); tskSel.replaceChildren(h('option', { value: '' }, '(NO SPECIFIC TASK)'), ...(p?.tasks || []).map((t) => h('option', { value: t.DLVid1 }, `T-${t.DLVid1} ${t.Title1}`))); });
    const addLine = () => {
      const p = w.projects.find((x) => String(x.PRJid1) === prjSel.value); if (!p) return;
      const ln = { PRJid1: p.PRJid1, DLVid1: tskSel.value ? Number(tskSel.value) : null, label: `${p.Code1}${tskSel.value ? ' · ' + tskSel.selectedOptions[0].textContent : ''}`, cells: {} };
      if (lines.has(keyOf(ln))) return; lines.set(keyOf(ln), ln); tbody.append(lineRow(ln));
    };
    const save = async () => {
      const entries = inputs.filter((x) => !x.inp.disabled && (x.inp.value !== '' || x.r)).map((x) => ({ TIMid1: x.r?.TIMid1, PRJid1: x.ln.PRJid1, DLVid1: x.ln.DLVid1 || undefined, Work1: x.d, Hours1: x.inp.value === '' ? '0' : String(x.inp.value) }))
        .filter((e) => e.TIMid1 || Number(e.Hours1) > 0);
      if (!entries.length) { toast('NOTHING TO SAVE', 'warn'); return; }
      await act('timesheets', 'save', { week: w.week, entries }, 'SAVED', load);
    };
    clear(box, h('div', { class: 'row' }, h('button', { class: 'sm', on: { click: () => { wk = addDays(wk, -7); load(); } } }, '← PREV'), h('strong', { class: 'mono' }, `WEEK ${w.week} → ${w.end}`),
        h('button', { class: 'sm', disabled: wk >= mondayOf(), on: { click: () => { wk = addDays(wk, 7); load(); } } }, 'NEXT →')),
      h('div', { class: 'grid g4' }, stat(fmt.num(w.weekTotal, 2) + ' H', 'LOGGED THIS WEEK'), stat(fmt.num(w.available, 2) + ' H', 'AVAILABLE (LEAVE DEDUCTED)'),
        stat(w.allocations.map((a) => `${a.Code1} ${fmt.num(a.Hours1, 1)}H`).join(' · ') || '—', 'ALLOCATED')),
      w.locked ? banner('PART OF THIS WEEK IS APPROVED // APPROVED TIME IS LOCKED') : null,
      h('div', { class: 'table-wrap heat' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'PROJECT / TASK'), days.map((d) => h('th', { class: 'num' }, d.slice(5) + ' ' + ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'][days.indexOf(d)])))), tbody)),
      h('div', { class: 'row no-print' }, prjSel, tskSel, h('button', { class: 'sm', on: { click: addLine } }, 'ADD LINE →'), h('span', { style: { flex: 1 } }),
        h('button', { class: 'sm', on: { click: save } }, 'SAVE DRAFT →'),
        h('button', { class: 'sm primary', on: { click: async () => { if (await confirmModal({ title: `SUBMIT WEEK ${w.week}`, body: 'Record all time actually worked. Submitted time goes to your PM or Division Manager.', confirmLabel: 'SUBMIT WEEK →' })) act('timesheets', 'submit_week', { week: w.week }, 'SUBMITTED', load); } } }, 'SUBMIT WEEK →')),
      h('p', { class: 'small muted' }, 'Hours in 0.25 steps, at most 16 a day, never in the future. Save before submitting.'));
  };
  el.append(box); await load();
}

async function approvals(el) {
  const rows = await get('timesheets', 'approvals');
  if (!rows.length) { el.append(h('div', { class: 'empty' }, 'NO OPEN ITEMS // QUEUE CLEAR')); return; }
  for (const r of rows) {
    const ids = r.detail.map((x) => x.TIMid1);
    el.append(card(`${r.Unamefull1} · ${r.Title1 || ''} · ${r.Project} · WEEK ${r.week}`,
      simpleTable([{ label: 'DAY', render: (x) => fmt.date(x.Work1) }, { label: 'HOURS', num: true, render: (x) => fmt.num(x.Hours1, 2) }, { label: 'BILLABLE', render: (x) => (Number(x.Billable1) ? 'YES' : 'NO') }, { key: 'Task', label: 'TASK' }, { key: 'Notes1', label: 'NOTES' }], r.detail),
      h('div', { class: 'row' }, h('strong', {}, `${fmt.num(r.hours, 2)} H (${fmt.num(r.billable, 2)} BILLABLE)`), h('span', { style: { flex: 1 } }),
        h('button', { class: 'sm primary', on: { click: () => act('timesheets', 'approve', { ids }) } }, 'APPROVE →'),
        h('button', { class: 'sm', on: { click: async () => { const n = await confirmModal({ title: 'RETURN TIME', reason: 'What to correct', confirmLabel: 'RETURN →' }); if (n) act('timesheets', 'reject', { ids, Note1: n }); } } }, 'RETURN →'))));
  }
}

async function missing(el) {
  const m = await get('timesheets', 'missing');
  el.append(h('p', { class: 'small muted' }, `WEEK OF ${m.week}: people with allocated hours and no submitted time. ${m.rule}.`));
  el.append(simpleTable([{ key: 'Unamefull1', label: 'PERSON' }, { key: 'Title1', label: 'POSITION' }, { key: 'Division1', label: 'DIVISION' }, { label: 'DRAFT HOURS', render: (x) => fmt.num(x.draft, 2) },
    { label: 'FLAG', render: () => flag(m.level, m.level === 'R' ? 'MISSING (WED+)' : 'MISSING (MON)') }], m.rows, { empty: 'EVERYONE SUBMITTED' }));
}
