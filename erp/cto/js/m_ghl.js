// CTO 04 // GHL: KAM's own GoHighLevel account (a systems-register row + its CRM-build ISSUE tasks + monthly
// exports logged as Maintenance / Backup Check) and client sub-accounts (cto_ghl_tb1) with the QA §08 checklist.
import { h, fmt, chip, card, kv, pageHead, tabset, dataTable, simpleTable, drawer, formModal, toast, empty, put } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { recordPanels, taskTable, issueButton } from '../../shared/ui/panels.js';
import { act, nowLocal } from './lib.js';
import { grant } from './m_access.js';

const MOVES = { Setup: ['Live', 'Closed'], Live: ['Paused', 'Closed'], Paused: ['Live', 'Closed'], Closed: [] };

export async function ghl(el) {
  const manage = app.can('cto.ghl.manage');
  el.append(pageHead('CTO // 04 // GHL', 'GoHighLevel', 'accounts', [manage ? h('button', { class: 'primary', on: { click: () => editSub() } }, 'ADD SUB-ACCOUNT →') : null]));
  el.append(tabset([{ id: 'kam', label: 'KAM AGENCY ACCOUNT', render: kam }, { id: 'subs', label: 'CLIENT SUB-ACCOUNTS', render: subs }]));
}

async function kam(el) {
  const d = await get('ghl', 'kam');
  if (!d.system) { el.append(empty('KAM GHL IS NOT IN THE SYSTEMS REGISTER YET')); return; }
  const s = d.system;
  const open = d.issues.filter((t) => t.Status1 === 'Open');
  put(el, s.keyPerson ? h('div', { class: 'banner red' }, '■ KEY-PERSON RISK // ALL GHL WORKFLOWS GO TO ONE PERSON. NAME A SECOND PERSON (KT-IT-006).') : null,
    h('div', { class: 'grid g2' },
      card('SYSTEM', kv([['NAME', h('a', { href: `#/systems/${s.SYSid1}` }, s.Name1)], ['TIER', s.Tier1], ['STATUS', chip(s.Status1)], ['ADMIN KEY ROTATED', s.Rotated1 || 'NEVER']]), h('div', { class: 'row' }, issueButton('cto_systems_tb1:' + s.SYSid1, 'cto'))),
      card('MONTHLY EXPORT (CONTACTS, OPPORTUNITIES, CUSTOM FIELDS)', d.exports.length ? simpleTable([{ label: 'WHEN', render: (x) => fmt.dt(x.At1) }, { key: 'Title1', label: 'EXPORT' }, { label: 'RESULT', render: (x) => chip(x.Status1) }], d.exports) : empty('NO EXPORT LOGGED'),
        app.can('cto.maintenance.manage') ? h('button', { class: 'sm primary', on: { click: async () => {
          const r = await formModal({ title: 'LOG GHL MONTHLY EXPORT', fields: [
            { name: 'Status1', label: 'Result', type: 'select', required: true, options: ['Done', 'Failed'] }, { name: 'Opened1', label: 'When', type: 'datetime-local', required: true, value: nowLocal() },
            { name: 'Notes1', label: 'Where it is stored / what failed', type: 'textarea' }],
          onSubmit: (v) => post('security', 'maint_log', { Type1: 'Backup Check', Title1: `KAM GHL monthly export ${v.Opened1.slice(0, 7)}`, Ref1: 'cto_systems_tb1:' + s.SYSid1, ...v, Opened1: v.Opened1.replace('T', ' ') + ':00' }) });
          if (r) { toast(r.incident ? 'FAILED // S3 INCIDENT OPENED' : 'EXPORT LOGGED', r.incident ? 'warn' : 'ok'); rerender(); }
        } } }, 'LOG EXPORT →') : null)),
    card(`CRM BUILD OPEN ITEMS (${open.length})`, d.issues.length ? taskTable(d.issues) : empty()));
}

function subs(el) {
  el.append(dataTable({
    columns: [
      { key: 'Name1', label: 'SUB-ACCOUNT', sort: 'name' }, { key: 'Company1', label: 'CLIENT', sort: 'client' }, { key: 'Location1', label: 'LOCATION ID', mono: true }, { key: 'Snapshot1', label: 'SNAPSHOT' },
      { label: 'SETUP', render: (g) => h('span', { class: 'chip ' + (g.checkDone >= g.checkTotal ? 'g' : 'a') }, `${g.checkDone}/${g.checkTotal}`) }, { key: 'Holders', label: 'HOLDERS', num: true },
      { label: 'LIVE', sort: 'live', render: (g) => g.Live1 || '—' }, { label: 'STATUS', sort: 'status', render: (g) => chip(g.Status1) },
    ],
    filters: [{ name: 'status', label: 'STATUS', options: Object.keys(MOVES) }],
    load: (p) => get('ghl', 'list', p), onRow: (g) => openSub(g.GHLid1),
  }));
}

async function openSub(id) {
  const g = await get('ghl', 'get', { id });
  const manage = app.can('cto.ghl.manage');
  const list = h('ul', { class: 'checklist' });
  const draw = (ck) => list.replaceChildren(...ck.map((it, i) => {
    const b = h('input', { type: 'checkbox', disabled: !manage || g.Status1 === 'Closed', 'aria-label': it.item }); b.checked = !!it.done;
    b.addEventListener('change', async () => { try { const r = await post('ghl', 'check', { id, index: i, done: b.checked ? 1 : 0 }); g.checklist = r.checklist; toast('CHECKLIST SAVED'); } catch (e) { b.checked = !b.checked; toast(e.message, 'err'); } });
    return h('li', {}, h('label', { class: 'check' }, b, h('span', {}, it.item)));
  }));
  draw(g.checklist);
  drawer({
    title: g.Name1, subtitle: `GHL-${g.GHLid1} · ${g.Company1} · ${g.Location1}`,
    actions: manage ? [h('button', { class: 'sm', on: { click: () => editSub(g) } }, 'EDIT →'),
      ...(MOVES[g.Status1] || []).map((to) => h('button', { class: 'sm' + (to === 'Closed' ? ' danger' : to === 'Live' ? ' primary' : ''), on: { click: () => act('ghl', 'status', { id, Status1: to }, `SET ${to.toUpperCase()}`) } }, `${to.toUpperCase()} →`)),
      app.can('cto.access.manage') ? h('button', { class: 'sm', on: { click: () => grant({ Ref1: 'cto_ghl_tb1:' + id }) } }, 'GRANT ACCESS →') : null] : [],
    tabs: [
      { id: 's', label: 'SETUP (QA §08)', render: (x) => put(x, g.AiLimit1 ? h('div', { class: 'banner warn' }, 'AI RESTRICTED // ' + g.AiLimit1) : null,
        kv([['STATUS', chip(g.Status1)], ['PLAN', g.Plan1], ['SNAPSHOT', g.Snapshot1], ['COST / MO', fmt.money(g.Cost1)], ['LIVE SINCE', g.Live1], ['CLOSED', g.Closed1]]),
        card('SETUP CHECKLIST // ALL ITEMS BEFORE LIVE', list)) },
      { id: 'a', label: 'ACCESS', render: (x) => x.append(simpleTable([{ key: 'Holder', label: 'HOLDER' }, { key: 'Level1', label: 'LEVEL' }, { label: 'EXPIRES', render: (a) => a.Expires1 || '—' }], g.access, { empty: 'NOBODY' })) },
      { id: 'r', label: 'NOTES / FILES / HISTORY', render: (x) => x.append(recordPanels('cto_ghl_tb1:' + id, { canEdit: manage })) },
    ],
  });
}

async function editSub(g = {}) {
  const clients = await get('assets', 'clients');
  const r = await formModal({
    title: g.GHLid1 ? `EDIT // ${g.Name1}` : 'ADD GHL SUB-ACCOUNT', submitLabel: 'SAVE →',
    fields: [
      { name: 'CLIid1', label: 'Client', type: 'select', required: true, options: clients.map((c) => ({ value: c.CLIid1, label: `${c.Company1} (${c.Status1})` })), value: g.CLIid1 },
      { name: 'Name1', label: 'Sub-account name', required: true, value: g.Name1 }, { name: 'Location1', label: 'GHL location ID', required: true, value: g.Location1 },
      { name: 'Snapshot1', label: 'Snapshot', value: g.Snapshot1 }, { name: 'Plan1', label: 'Plan', value: g.Plan1 }, { name: 'Cost1', label: 'Cost per month (USD)', type: 'money', value: g.Cost1 },
    ],
    onSubmit: (v) => post('ghl', 'save', { ...(g.GHLid1 ? { GHLid1: g.GHLid1 } : {}), ...v }),
  });
  if (r) { toast('SUB-ACCOUNT SAVED'); rerender(); }
}
