// CHRO 03 // LEAVE: requests to decide (manager or HR, never your own), calendar, balances, policy.
// No reason text is collected: health details are never recorded.
import { h, fmt, chip, card, pageHead, tabset, dataTable, simpleTable, formModal, confirmModal, toast, kv, empty } from '../../shared/ui/ui.js';
import { app, get, post, rerender, byMonth } from '../../shared/ui/core.js';
import { act, withReason, LEAVE_TYPES, DIVISIONS, person } from './lib.js';

export async function leave(el) {
  const hr = (app.me.roles || [app.me.Utype1]).some((x) => ['CHRO', 'HR', 'CEO'].includes(x));
  el.append(pageHead('CHRO // 03 // LEAVE', 'Leave', 'requests', [
    hr && app.can('chro.employees.view') ? h('button', { class: 'primary', on: { click: onBehalf } }, 'RECORD LEAVE FOR SOMEONE →') : null]));
  el.append(tabset([
    { id: 'requests', label: 'REQUESTS', render: requests },
    { id: 'calendar', label: 'CALENDAR', render: byMonth(calendar) },
    hr ? { id: 'balances', label: 'BALANCES', render: balances } : null,
    { id: 'policy', label: 'POLICY', render: policy },
  ]));
}

function requests(el) {
  const today = new Date().toISOString().slice(0, 10);
  el.append(dataTable({
    columns: [
      { key: 'Unamefull1', label: 'PERSON' }, { key: 'Code1', label: 'CODE', mono: true }, { key: 'Division1', label: 'DIV' }, { key: 'Type1', label: 'TYPE' },
      { label: 'FROM', render: (r) => fmt.date(r.Start1) }, { label: 'TO', render: (r) => fmt.date(r.End1) }, { label: 'HOURS', num: true, render: (r) => fmt.num(r.Hours1, 1) },
      { label: 'ASKED', render: (r) => fmt.date(r.LVEdate1) }, { label: 'STATUS', render: (r) => chip(r.Status1) }, { key: 'ApproverName', label: 'DECIDED BY' },
      { label: '', render: (r) => (r.AccountUid1 === app.me.Uid1 ? h('span', { class: 'small muted' }, 'YOURS') : h('div', { class: 'row' },
        r.Status1 === 'Requested' ? h('button', { class: 'sm primary', on: { click: (ev) => { ev.stopPropagation(); approve(r); } } }, 'APPROVE →') : null,
        r.Status1 === 'Requested' ? h('button', { class: 'sm', on: { click: (ev) => { ev.stopPropagation(); withReason(`REJECT LEAVE // ${r.Unamefull1}`, 'leave', 'reject', { id: r.LVEid1 }, { label: 'Why (the person sees it)', confirmLabel: 'REJECT →', msg: 'REJECTED' }); } } }, 'REJECT →') : null,
        r.Status1 === 'Approved' && r.Start1 > today && (app.me.roles || [app.me.Utype1]).some((x) => ['CHRO', 'HR', 'CEO'].includes(x)) ? h('button', { class: 'sm', on: { click: async (ev) => { ev.stopPropagation(); if (await confirmModal({ title: 'CANCEL APPROVED LEAVE', body: `${r.Unamefull1}: ${r.Type1} ${r.Start1} → ${r.End1}`, confirmLabel: 'CANCEL LEAVE →' })) act('leave', 'cancel', { id: r.LVEid1 }, 'CANCELLED'); } } }, 'CANCEL →') : null)) },
    ],
    filters: [{ name: 'Status1', label: 'STATUS', options: ['Requested', 'Approved', 'Rejected', 'Cancelled'] }, { name: 'Type1', label: 'TYPE', options: LEAVE_TYPES }, { name: 'Division1', label: 'DIVISION', options: DIVISIONS }],
    initialFilters: { Status1: 'Requested' },
    load: (p) => get('leave', 'list', p),
  }));
}

async function approve(r) {
  const ok = await confirmModal({ title: `APPROVE LEAVE // ${r.Unamefull1}`, body: `${r.Type1}: ${r.Start1} → ${r.End1} (${fmt.num(r.Hours1, 1)} h). Days already past are recorded as Leave in attendance.`, confirmLabel: 'APPROVE →' });
  if (ok) act('leave', 'approve', { id: r.LVEid1 }, 'APPROVED');
}

async function calendar(el) {
  const c = await get('leave', 'calendar', { period: app.period });
  const [y, m] = app.period.split('-').map(Number);
  const days = new Date(y, m, 0).getDate();
  const cols = Array.from({ length: days }, (_, i) => `${app.period}-${String(i + 1).padStart(2, '0')}`);
  const byEmp = {};
  for (const r of c.rows) (byEmp[r.EMPid1] ||= { ...r, spans: [] }).spans.push(r);
  const wk = (d) => [0, 6].includes(new Date(d + 'T00:00:00').getDay());
  const rows = Object.values(byEmp);
  if (!rows.length) { el.append(empty('NO LEAVE THIS MONTH')); return; }
  el.append(h('div', { class: 'table-wrap' }, h('table', { class: 'cal' },
    h('thead', {}, h('tr', {}, h('th', {}, 'PERSON'), cols.map((d) => h('th', { class: 'num' + (wk(d) ? ' muted' : '') }, d.slice(8))))),
    h('tbody', {}, rows.map((r) => h('tr', {}, h('td', {}, person(r), h('div', { class: 'small muted' }, r.Division1)), cols.map((d) => {
      const s = r.spans.find((x) => d >= x.Start1 && d <= x.End1);
      return h('td', { class: 'num', title: s ? `${s.Type1} · ${s.Status1}` : '' }, s && !wk(d) ? h('span', { class: 'chip ' + (s.Status1 === 'Approved' ? 'g' : 'a') }, s.Type1[0]) : '');
    })))))),
  h('div', { class: 'small muted' }, 'Green = approved, amber = waiting. V vacation · S sick · E emergency · U unpaid · H holiday.'));
}

async function balances(el) {
  const people = await get('employees', 'pick');
  const sel = h('select', { 'aria-label': 'Employee' }, h('option', { value: '' }, 'CHOOSE A PERSON…'), people.map((p) => h('option', { value: p.EMPid1 }, `${p.Unamefull1} · ${p.Code1}`)));
  const box = h('div');
  sel.addEventListener('change', async () => {
    if (!sel.value) { box.replaceChildren(); return; }
    const b = await get('leave', 'balances', { EMPid1: sel.value });
    box.replaceChildren(simpleTable([{ key: 'Type1', label: 'TYPE' }, { label: 'ALLOWANCE', num: true, render: (x) => x.allowance ?? '—' }, { key: 'approved', label: 'APPROVED', num: true }, { key: 'requested', label: 'WAITING', num: true }, { label: 'LEFT', num: true, render: (x) => x.left ?? '—' }], b));
  });
  el.append(h('div', { class: 'row' }, sel), box);
}

async function policy(el) {
  const p = await get('leave', 'policy');
  el.append(h('div', { class: 'banner warn' }, 'PROPOSED POLICY // LEGAL REVIEW REQUIRED (setting chro.leave_policy)'),
    kv(Object.entries(p).map(([t, x]) => [t.toUpperCase(), x.daysPerYear ? `${x.daysPerYear} days per calendar year` : 'no annual allowance'])),
    h('p', { class: 'small muted' }, 'Holiday leave is recorded by HR. Requests may not overlap. Hours default to working days × weekly hours ÷ 5.'));
}

async function onBehalf() {
  const people = (await get('employees', 'pick')).map((p) => ({ value: p.EMPid1, label: `${p.Unamefull1} · ${p.Code1}` }));
  const r = await formModal({
    title: 'RECORD LEAVE FOR SOMEONE', submitLabel: 'CREATE REQUEST →', intro: 'Creates a request in their name (for example sick leave reported by phone). Another approver decides it.',
    fields: [
      { name: 'EMPid1', label: 'Employee', type: 'select', required: true, options: people }, { name: 'Type1', label: 'Type', type: 'select', required: true, options: LEAVE_TYPES },
      { name: 'Start1', label: 'First day', type: 'date', required: true }, { name: 'End1', label: 'Last day', type: 'date', required: true },
    ],
    onSubmit: (v) => post('leave', 'request', v),
  });
  if (r) { toast(`REQUEST CREATED // ${r.days} WORKING DAY(S)`); rerender(); }
}
