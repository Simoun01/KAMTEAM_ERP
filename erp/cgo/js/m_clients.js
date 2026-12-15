// CGO 01 // CLIENTS: the KT-ONB-001 Client Information Form, contacts (channel, time zone, decision maker, billing),
// duplicate check before create, REQUEST PORTAL ACCESS (ACCESS_GRANT to the CTO), read-only Delivery and Billing tabs.
import { h, fmt, chip, card, kv, pageHead, dataTable, drawer, formModal, toast, simpleTable, aiRestricted, put } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { act, withConfirm, withReason, money, flag, banner, INDUSTRIES, SIZES, CLIENT_STATUSES, CHANNELS, CURRENCIES, CONFIDENTIAL } from './lib.js';

const MOVES = { Onboarding: ['Active'], Active: ['Paused'], Paused: ['Active'] };
let OPTS = null;
export async function options() { OPTS ||= await get('clients', 'options'); return OPTS; }

export async function clients(el, params) {
  const canManage = app.can('cgo.clients.manage');
  const o = await options();
  el.append(pageHead('CGO // 01 // CLIENTS', 'Client', 'records', [canManage ? h('button', { class: 'primary', on: { click: () => newClient() } }, 'NEW CLIENT →') : null]));
  el.append(banner(CONFIDENTIAL, ''));
  el.append(dataTable({
    columns: [
      { key: 'Code1', label: 'CODE', mono: true, sort: 'code' }, { key: 'Company1', label: 'COMPANY', sort: 'company' }, { key: 'Industry1', label: 'INDUSTRY', sort: 'industry' },
      { label: 'STATUS', sort: 'status', render: (r) => chip(r.Status1) }, { label: 'MRR', num: true, sort: 'mrr', render: (r) => money(r.mrr) }, { key: 'openDeals', label: 'OPEN DEALS', num: true },
      { key: 'AcctName', label: 'ACCOUNT MANAGER' }, { label: '', render: (r) => (Number(r.Regulated1) ? flag('A', 'REGULATED') : r.PartnerCode ? h('span', { class: 'chip grey' }, r.PartnerCode) : null) },
    ],
    filters: [{ name: 'Status1', label: 'STATUS', options: CLIENT_STATUSES }, { name: 'Industry1', label: 'INDUSTRY', options: INDUSTRIES },
      { name: 'AcctUid1', label: 'ACCOUNT MANAGER', options: o.acctMgrs.map((u) => ({ value: u.Uid1, label: u.Unamefull1 })) }, { name: 'Regulated1', label: 'REGULATED', options: [{ value: '1', label: 'REGULATED ONLY' }] }],
    sort: 'company',
    load: (p) => get('clients', 'list', p),
    onRow: (r) => openClient(r.CLIid1),
    empty: 'NO CLIENTS MATCH',
  }));
  if (params[0]) openClient(Number(params[0]));
}

function clientFields(c = {}, o) {
  return [
    { name: 'Company1', label: 'Trading name', required: true, value: c.Company1 },
    { name: 'Legal1', label: 'Legal name', value: c.Legal1 },
    { name: 'RegNo1', label: 'Registration number', value: c.RegNo1 },
    { name: 'Industry1', label: 'Industry', type: 'select', required: true, options: INDUSTRIES, value: c.Industry1 || 'Other' },
    { name: 'Size1', label: 'Company size', type: 'select', options: SIZES, value: c.Size1 },
    { name: 'Website1', label: 'Website (https://…)', value: c.Website1 },
    { name: 'Address1', label: 'Address', value: c.Address1, full: true },
    { name: 'Country1', label: 'Country', value: c.Country1 },
    { name: 'Timezone1', label: 'Time zone', value: c.Timezone1, placeholder: 'America/New_York' },
    { name: 'Currency1', label: 'Invoice currency', type: 'select', required: true, options: CURRENCIES, value: c.Currency1 || 'USD' },
    { name: 'Tax1', label: 'Tax details', value: c.Tax1 },
    { name: 'Regulated1', label: 'Regulated client (e.g. health data): DPA / HIPAA BAA needed to sign, PIA before implementation', type: 'checkbox', value: c.Regulated1, full: true },
    { name: 'AiLimit1', label: 'AI limit (contract or industry rule on AI use)', value: c.AiLimit1, full: true },
    o && (app.can('cgo.pipeline.qualify') || app.me.Utype1 === 'CGO') ? { name: 'AcctUid1', label: 'Account manager', type: 'select', options: o.acctMgrs.map((u) => ({ value: u.Uid1, label: u.Unamefull1 })), value: c.AcctUid1 } : null,
  ];
}

const clean = (v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === '' ? null : x]));

async function newClient() {
  const o = await options();
  const v = await formModal({ title: 'NEW CLIENT // KT-ONB-001', wide: true, intro: 'The system checks Company, Legal name and the contact email domain for duplicates before saving.',
    fields: [...clientFields({}, o),
      { name: 'c_Name1', label: 'Primary contact name', required: true }, { name: 'c_Title1', label: 'Contact title' }, { name: 'c_Email1', label: 'Contact email', type: 'email' },
      { name: 'c_Phone1', label: 'Contact phone' }, { name: 'c_Channel1', label: 'Preferred channel', type: 'select', options: CHANNELS }, { name: 'c_Decision1', label: 'Authorized decision maker', type: 'checkbox', value: 1 }],
    onSubmit: (x) => x });
  if (!v) return;
  const contact = {}; const body = {};
  for (const [k, x] of Object.entries(clean(v))) { if (k.startsWith('c_')) contact[k.slice(2)] = x; else body[k] = x; }
  await withConfirm('clients', 'create', { ...body, contact }, { title: 'POSSIBLE DUPLICATE CLIENT', after: (r) => { rerender(); if (r?.CLIid1) setTimeout(() => openClient(r.CLIid1), 300); } });
}

export async function openClient(id) {
  let c;
  try { c = await get('clients', 'get', { id }); } catch (e) { toast(e.message, 'err'); return; }
  const canManage = app.can('cgo.clients.manage');
  const ref = 'cgo_clients_tb1:' + c.CLIid1;
  const actions = [
    canManage ? h('button', { class: 'sm', on: { click: () => editClient(c) } }, 'EDIT →') : null,
    canManage ? (MOVES[c.Status1] || []).map((s) => h('button', { class: 'sm', on: { click: () => withReason(`MOVE ${c.Code1} TO ${s.toUpperCase()}`, 'clients', 'status', { id: c.CLIid1, Status1: s }, { after: () => { d.close(); openClient(id); } }) } }, `MARK ${s.toUpperCase()} →`)) : null,
    app.can('cgo.pipeline.manage') && c.Status1 !== 'Former' ? h('button', { class: 'sm primary', on: { click: () => { d.close(); location.hash = '#/pipeline/new/' + c.CLIid1; } } }, 'NEW DEAL →') : null,
  ].flat();
  const d = drawer({
    title: `${c.Code1} // ${c.Company1}`, subtitle: `${c.Industry1} · ${c.Status1}`, actions,
    tabs: [
      { id: 'ov', label: 'OVERVIEW', render: (x) => put(x, aiRestricted(c.AiLimit1), Number(c.Regulated1) ? banner('REGULATED CLIENT // DPA / HIPAA BAA REQUIRED TO SIGN · PIA BEFORE IMPLEMENTATION (KT-IT-004 §1)', 'warn') : null,
        c.isPartner ? banner(`THIS CLIENT IS ALSO PARTNER ${c.isPartner.Code1} (${c.isPartner.Status1}) // ITS OWN DEALS ARE NEVER ATTRIBUTED TO THAT PARTNER`, 'warn') : null,
        kv([['TRADING NAME', c.Company1], ['LEGAL NAME', c.Legal1], ['REGISTRATION', c.RegNo1], ['INDUSTRY', c.Industry1], ['SIZE', c.Size1], ['WEBSITE', c.Website1], ['ADDRESS', c.Address1],
          ['COUNTRY', c.Country1], ['TIME ZONE', c.Timezone1], ['INVOICE CURRENCY', c.Currency1], ['TAX', c.Tax1], ['STATUS', chip(c.Status1)], ['ACCOUNT MANAGER', c.AcctName], ['CREATED', fmt.date(c.CLIdate1)]])) },
      { id: 'contacts', label: `CONTACTS (${c.contacts.length})`, render: (x) => contactsTab(x, c, () => { d.close(); openClient(id); }) },
      { id: 'deals', label: `DEALS (${c.deals.length})`, render: (x) => x.append(simpleTable([{ label: 'DEAL', render: (r) => h('span', { class: 'mono' }, 'DEAL-' + r.DEALid1) }, { key: 'Title1', label: 'TITLE' }, { key: 'Type1', label: 'TYPE' },
        { label: 'STAGE', render: (r) => chip(r.Stage1) }, { label: 'VALUE', num: true, render: (r) => money(r.Value1) }, { key: 'OwnerName', label: 'OWNER' }], c.deals,
        { empty: 'NO DEALS YOU CAN SEE', onRow: app.can('cgo.pipeline.view') ? (r) => { d.close(); location.hash = '#/pipeline/' + r.DEALid1; } : null })) },
      c.proposals ? { id: 'pro', label: `PROPOSALS (${c.proposals.length})`, render: (x) => x.append(simpleTable([{ label: 'PROPOSAL', render: (r) => h('span', { class: 'mono' }, `PRO-${r.PROid1} v${r.Version1}`) }, { key: 'Title1', label: 'TITLE' },
        { label: 'STATUS', render: (r) => chip(r.Status1) }, { label: 'TOTAL', num: true, render: (r) => money(r.Total1) }, { label: 'VALID', render: (r) => fmt.date(r.Valid1) }], c.proposals,
        { empty: 'NO PROPOSALS', onRow: (r) => { d.close(); location.hash = '#/proposals/' + r.PROid1; } })) } : null,
      c.contracts ? { id: 'ctr', label: `CONTRACTS (${c.contracts.length})`, render: (x) => x.append(simpleTable([{ key: 'No1', label: 'CONTRACT', mono: true }, { label: 'STATUS', render: (r) => chip(r.Status1) },
        { label: 'TERM', render: (r) => `${fmt.date(r.Start1)} → ${r.End1 ? fmt.date(r.End1) : 'ONGOING'}` }, { label: 'MRR', num: true, render: (r) => money(r.MRR1) }, { label: 'ACTIVATION', render: (r) => (r.Status1 === 'Signed' ? chip(r.Activation1 || 'Pending') : '—') }], c.contracts,
        { empty: 'NO CONTRACTS', onRow: (r) => { d.close(); location.hash = '#/contracts/' + r.CTRid1; } })) } : null,
      { id: 'ptr', label: 'PARTNER', render: (x) => x.append(c.partner ? kv([['REFERRED BY', `${c.partner.Code1} ${c.partner.Name1}`], ['TYPE', c.partner.Type1], ['STATUS', chip(c.partner.Status1)], ['VERIFIED', fmt.date(c.partner.Verified1)]])
        : h('div', { class: 'empty' }, 'NOT A PARTNER REFERRAL'), h('p', { class: 'small muted' }, 'The client inquiry form does not establish attribution: partners submit their own lead forms.')) },
      c.delivery ? { id: 'dlv', label: 'DELIVERY', render: (x) => x.append(h('div', { class: 'small muted' }, 'READ-ONLY // FROM THE COO SYSTEM'), simpleTable([{ key: 'Code1', label: 'PROJECT', mono: true }, { key: 'Package1', label: 'PACKAGE' }, { label: 'STATUS', render: (r) => chip(r.Status1) },
        { label: 'HEALTH', render: (r) => flag(r.Health1, r.Health1 === 'G' ? 'ON TRACK' : r.Health1 === 'R' ? 'OFF TRACK' : 'WATCH') }, { key: 'PmName', label: 'PM' }, { label: 'DUE', render: (r) => fmt.date(r.Due1) }], c.delivery, { empty: 'NO PROJECTS YET' })) } : null,
      c.billing ? { id: 'bill', label: 'BILLING', render: (x) => billingTab(x, c) } : null,
      { id: 'rec', label: 'NOTES · FILES · HISTORY', render: (x) => x.append(recordPanels(ref, { canEdit: canManage, kinds: ['Contract', 'Order Form', 'NDA', 'DPA', 'PIA', 'Evidence', 'Brand Asset', 'Other'], defaultKind: 'Other' })) },
    ],
  });
}

async function editClient(c) {
  const o = await options();
  const v = await formModal({ title: `EDIT ${c.Code1}`, wide: true, fields: clientFields(c, o), onSubmit: (x) => x });
  if (!v) return;
  const body = clean(v);
  if (!(app.can('cgo.pipeline.qualify') || app.me.Utype1 === 'CGO')) delete body.AcctUid1;
  await withConfirm('clients', 'update', { id: c.CLIid1, ...body }, { title: 'POSSIBLE DUPLICATE CLIENT', after: () => { document.querySelector('.drawer header button')?.click(); openClient(c.CLIid1); } });
}

function contactFields(n = {}) {
  return [
    { name: 'Name1', label: 'Name', required: true, value: n.Name1 }, { name: 'Title1', label: 'Title', value: n.Title1 },
    { name: 'Email1', label: 'Email', type: 'email', value: n.Email1 }, { name: 'Phone1', label: 'Phone', value: n.Phone1 },
    { name: 'Channel1', label: 'Preferred channel', type: 'select', options: CHANNELS, value: n.Channel1 }, { name: 'Timezone1', label: 'Time zone', value: n.Timezone1 },
    { name: 'Primary1', label: 'Primary contact', type: 'checkbox', value: n.Primary1 }, { name: 'Decision1', label: 'Authorized decision maker', type: 'checkbox', value: n.Decision1 },
    { name: 'Billing1', label: 'Billing contact', type: 'checkbox', value: n.Billing1 },
  ];
}

function contactsTab(x, c, reopen) {
  const canManage = app.can('cgo.clients.manage');
  if (canManage) x.append(h('div', { class: 'row no-print' }, h('button', { class: 'sm primary', on: { click: async () => {
    const v = await formModal({ title: 'ADD CONTACT', fields: contactFields({ Timezone1: c.Timezone1 }), onSubmit: (y) => post('clients', 'contact_create', { CLIid1: c.CLIid1, ...clean(y) }) });
    if (v) { toast('CONTACT SAVED'); reopen(); }
  } } }, 'ADD CONTACT →')));
  x.append(simpleTable([
    { key: 'Name1', label: 'NAME' }, { key: 'Title1', label: 'TITLE' }, { key: 'Email1', label: 'EMAIL' }, { key: 'Channel1', label: 'CHANNEL' },
    { label: 'ROLES', render: (n) => [Number(n.Primary1) ? 'PRIMARY' : null, Number(n.Decision1) ? 'DECISION' : null, Number(n.Billing1) ? 'BILLING' : null].filter(Boolean).join(' · ') || '—' },
    { label: 'PORTAL', render: (n) => (n.PortalUid1 ? chip('Active') : n.PortalTask ? chip(n.PortalTask === 'Open' ? 'Requested' : n.PortalTask) : '—') },
    { label: '', render: (n) => (canManage ? h('div', { class: 'row' },
      h('button', { class: 'sm', on: { click: async (e) => { e.stopPropagation(); const v = await formModal({ title: 'EDIT CONTACT', fields: contactFields(n), onSubmit: (y) => post('clients', 'contact_update', { id: n.CNTid1, ...clean(y) }) }); if (v) { toast('SAVED'); reopen(); } } } }, 'EDIT →'),
      !n.PortalUid1 && n.PortalTask !== 'Open' && c.portalReady ? h('button', { class: 'sm', on: { click: (e) => { e.stopPropagation(); act('clients', 'portal_request', { id: n.CNTid1 }, 'REQUESTED', reopen); } } }, 'REQUEST PORTAL ACCESS →') : null) : null) },
  ], c.contacts, { empty: 'NO CONTACTS' }));
  x.append(h('p', { class: 'small muted' }, 'Portal access is a CLIENT login created by the CTO (ACCESS_GRANT). Marketing messages go only to people who consented; consents are recorded on the deal intake.'));
}

function billingTab(x, c) {
  const s = c.billing.summary;
  x.append(h('div', { class: 'small muted' }, 'READ-ONLY // FROM THE CFO SYSTEM'),
    h('div', { class: 'grid g4' }, h('div', { class: 'card stat' }, h('div', { class: 'big' }, money(s.billed)), h('div', { class: 'caption mono' }, 'BILLED')),
      h('div', { class: 'card stat' }, h('div', { class: 'big' }, money(s.paid)), h('div', { class: 'caption mono' }, 'PAID')),
      h('div', { class: 'card stat' }, h('div', { class: 'big' }, money(s.balance)), h('div', { class: 'caption mono' }, 'OPEN BALANCE')),
      h('div', { class: 'card stat' + (Number(s.overdue) > 0 ? ' key' : '') }, h('div', { class: 'big' }, money(s.overdue)), h('div', { class: 'caption mono' }, 'OVERDUE'))),
    card('INVOICES', simpleTable([{ key: 'No1', label: 'INVOICE', mono: true }, { key: 'Type1', label: 'TYPE' }, { key: 'Period1', label: 'PERIOD' }, { label: 'DUE', render: (i) => fmt.date(i.Due1) },
      { label: 'TOTAL', num: true, render: (i) => money(i.Total1) }, { label: 'BALANCE', num: true, render: (i) => money(i.Balance1) }, { label: 'STATUS', render: (i) => (Number(i.Balance1) > 0 && Number(i.daysLate) > 0 ? flag(Number(i.daysLate) > 60 ? 'R' : 'A', `${i.daysLate} D LATE`) : chip(i.Status1)) }], c.billing.invoices, { empty: 'NO INVOICES YET' })));
}
