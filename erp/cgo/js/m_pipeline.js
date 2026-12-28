// CGO 02 // PIPELINE: kanban by stage with probability defaults, forecast strip against targets, deal drawer
// (intake, attribution, duplicates), NEW LEAD, IMPORT FROM GHL CSV (map, preview, import) and the audited CSV export.
import { h, fmt, chip, card, kv, pageHead, tabset, dataTable, drawer, formModal, toast, simpleTable, rag, ragOf, modal, confirmModal, put } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { act, withConfirm, giveLogin, money, flag, idle, attChip, banner, saveCsv, parseCsv, pkgName, CUSTOM, pkgLabel, customFields, showCustom, takeCustom, intakePackage, STAGES, OPEN_STAGES, SOURCES, DEAL_TYPES, LOST_REASONS, INDUSTRIES, PACKAGES, INTAKE_FIELDS, CONFIDENTIAL } from './lib.js';
import { options } from './m_clients.js';

export async function pipeline(el, params) {
  const o = await options();
  const manage = app.can('cgo.pipeline.manage');
  let waiting = []; if (manage) { try { waiting = (await get('pipeline', 'referrals')).rows; } catch (e) { /* the button still works by hand */ } }
  el.append(pageHead('CGO // 02 // PIPELINE', 'Sales', 'pipeline', [
    app.can('cgo.pipeline.manage') ? h('button', { class: 'primary', on: { click: () => newDeal() } }, 'NEW LEAD →') : null,
    manage ? h('button', { class: 'primary', on: { click: () => newPartnerClient() } }, `NEW CLIENT (GROWTH PARTNER)${waiting.length ? ` · ${waiting.length} WAITING` : ''} →`) : null,
    app.can('cgo.pipeline.import') ? h('button', { on: { click: importGhl } }, 'IMPORT FROM GHL CSV →') : null,
    app.can('cgo.pipeline.export') ? h('button', { on: { click: exportCsv } }, 'EXPORT CSV →') : null,
  ]));
  el.append(banner(CONFIDENTIAL, ''));
  const strip = h('div'); el.append(strip); forecast(strip);
  const filters = { OwnerUid1: '', Source1: '', Type1: '', q: '' };
  el.append(tabset([
    { id: 'board', label: 'BOARD', render: (x) => board(x, filters, o) },
    { id: 'list', label: 'LIST', render: (x) => x.append(dataTable({
      columns: [{ label: 'DEAL', sort: 'created', render: (d) => h('span', { class: 'mono' }, 'DEAL-' + d.DEALid1) }, { key: 'Company1', label: 'CLIENT', sort: 'company' }, { key: 'Title1', label: 'TITLE', sort: 'title' },
        { label: 'PACKAGE', render: (d) => (d.Package1 ? h('span', { class: 'chip ink', title: pkgName(d.Package1) }, d.Package1) : '—') },
        { key: 'Type1', label: 'TYPE' }, { key: 'Source1', label: 'SOURCE' }, { label: 'STAGE', sort: 'stage', render: (d) => chip(d.Stage1) }, { label: 'VALUE', num: true, sort: 'value', render: (d) => money(d.Value1) },
        { label: 'PROB', num: true, render: (d) => d.Prob1 + '%' }, { label: 'EXPECTED', sort: 'expected', render: (d) => fmt.date(d.Expected1) }, { key: 'OwnerName', label: 'OWNER', sort: 'owner' }, { key: 'PartnerCode', label: 'PARTNER' }],
      filters: [{ name: 'Stage1', label: 'STAGE', options: [{ value: 'open', label: 'OPEN ONLY' }, ...STAGES] }, { name: 'Source1', label: 'SOURCE', options: SOURCES }, { name: 'Type1', label: 'TYPE', options: DEAL_TYPES }, { name: 'Package1', label: 'PACKAGE', options: PACKAGES.map(([c]) => ({ value: c, label: pkgName(c) })) },
        app.can('cgo.pipeline.qualify') ? { name: 'OwnerUid1', label: 'OWNER', options: o.owners.map((u) => ({ value: u.Uid1, label: u.Unamefull1 })) } : null, { name: 'referred', label: 'REFERRALS', options: [{ value: '1', label: 'PARTNER REFERRALS' }] }].filter(Boolean),
      initialFilters: { Stage1: 'open' }, sort: '-created', load: (p) => get('pipeline', 'list', p), onRow: (d) => openDeal(d.DEALid1),
    })) },
  ]));
  if (params[0] === 'new') newDeal(params[1] ? Number(params[1]) : null);
  else if (params[0] === 'partner') newPartnerClient(Number(params[1]) || null);
  else if (params[0]) openDeal(Number(params[0]));
}

async function forecast(box) {
  try {
    const f = await get('pipeline', 'forecast');
    const tile = (k, label) => { const r = f[k]; const g = r.target ? ragOf(r.forecast, r.target, 'up') : null;
      return h('div', { class: 'card stat' }, h('div', { class: 'big' }, money(r.forecast)), h('div', { class: 'caption mono' }, `${label} // WON + WEIGHTED`),
        h('div', { class: 'small' }, `WON ${money(r.won)} · WEIGHTED ${money(r.weighted)} (${r.n} OPEN)`), h('div', { class: 'small' }, r.target ? ['TARGET ', money(r.target), ' ', rag(g)] : rag(null))); };
    put(box, h('div', { class: 'grid g3' }, tile('thisMonth', `THIS MONTH ${f.thisMonth.from}`), tile('nextMonth', `NEXT MONTH ${f.nextMonth.from}`), tile('quarter', `QUARTER ${f.quarter.from} → ${f.quarter.to}`)),
      f.scoped ? h('div', { class: 'small muted' }, 'FORECAST OF YOUR OWN DEALS // TARGETS ARE THE COMPANY NET NEW REVENUE TARGETS') : null);
  } catch (e) { box.append(h('div', { class: 'small muted' }, 'FORECAST UNAVAILABLE // ' + e.message)); }
}

async function board(x, filters, o) {
  const tools = h('div', { class: 'table-tools no-print' });
  const qIn = h('input', { type: 'search', placeholder: 'SEARCH…', 'aria-label': 'Search deals', value: filters.q });
  const sel = (name, label, opts) => { const s = h('select', { 'aria-label': label }, h('option', { value: '' }, label + ': ALL'), opts.map((v) => h('option', { value: typeof v === 'object' ? v.value : v }, typeof v === 'object' ? v.label : v))); s.value = filters[name]; s.addEventListener('change', () => { filters[name] = s.value; load(); }); return s; };
  let t; qIn.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { filters.q = qIn.value.trim(); load(); }, 300); });
  put(tools, qIn, sel('Source1', 'SOURCE', SOURCES), sel('Type1', 'TYPE', DEAL_TYPES), app.can('cgo.pipeline.qualify') ? sel('OwnerUid1', 'OWNER', o.owners.map((u) => ({ value: u.Uid1, label: u.Unamefull1 }))) : null);
  const box = h('div');
  x.append(tools, box);
  async function load() {
    box.replaceChildren(h('div', { class: 'muted mono' }, 'LOADING…'));
    const b = await get('pipeline', 'board', filters);
    const canMove = app.can('cgo.pipeline.manage');
    // Closed Lost is not shown on the board; lost deals stay in the list view (Stage filter) and reports.
    const kanban = h('div', { class: 'kanban' }, b.stages.filter((s) => s !== 'Closed Lost').map((s) => {
      const deals = b.deals.filter((d) => d.Stage1 === s); const sum = b.summary[s];
      const col = h('div', { class: 'col', dataset: { stage: s } }, h('h4', {}, h('span', {}, `${s.toUpperCase()} (${sum.n})`), h('span', {}, b.probabilities[s] + '%')),
        h('div', { class: 'small mono muted' }, `TOTAL ${money(sum.value)}`, s.startsWith('Closed') ? ' · LAST 30 D' : ''), h('div', { class: 'small mono muted' }, `WEIGHTED ${money(sum.weighted)}`),
        deals.length ? deals.map((d) => {
          const draggable = canMove && OPEN_STAGES.includes(d.Stage1);
          const card = h('button', { class: 'item' + (draggable ? ' drag' : ''), title: `${d.Company1} — ${d.Title1}${draggable ? ' (drag to another stage to move it)' : ''}`, draggable: draggable ? 'true' : 'false', style: { display: 'block', width: '100%', textAlign: 'left' }, on: { click: () => openDeal(d.DEALid1) } },
            h('strong', {}, d.Company1), h('div', { class: 'small' }, d.Title1), h('div', { class: 'small mono muted' }, `${money(d.Value1)} · ${d.Prob1}% · ${d.OwnerName}`),
            h('div', { class: 'row', style: { marginTop: '4px', gap: '4px' } }, d.Package1 ? h('span', { class: 'chip ink', title: pkgName(d.Package1) }, d.Package1) : null, d.PTRid1 ? h('span', { class: 'chip grey' }, 'PARTNER') : null, d.Type1 !== 'New' ? h('span', { class: 'chip ink' }, d.Type1.toUpperCase()) : null,
              OPEN_STAGES.includes(d.Stage1) && Number(d.idleDays) >= 7 ? idle(d.idleDays) : null, d.LostReason1 ? h('span', { class: 'small muted' }, d.LostReason1) : null));
          if (draggable) {
            card.addEventListener('dragstart', (e) => { dragged = d; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(d.DEALid1)); card.classList.add('dragging'); kanban.classList.add('is-dragging'); });
            card.addEventListener('dragend', () => { dragged = null; card.classList.remove('dragging'); kanban.classList.remove('is-dragging'); kanban.querySelectorAll('.col.drop').forEach((c) => c.classList.remove('drop')); });
          }
          return card;
        }) : h('div', { class: 'small muted', style: { marginTop: '8px' } }, '—'));
      if (canMove) {
        col.addEventListener('dragover', (e) => { if (!dragged || dragged.Stage1 === s) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; col.classList.add('drop'); });
        col.addEventListener('dragleave', (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove('drop'); });
        col.addEventListener('drop', (e) => { e.preventDefault(); col.classList.remove('drop'); const d = dragged; dragged = null; if (d && d.Stage1 !== s) dropTo(d, s); });
      }
      return col;
    }));
    // a second scrollbar above the board, kept in step with the board's own
    const spacer = h('div', { style: { height: '1px' } });
    const top = h('div', { class: 'kanban-top-scroll', 'aria-hidden': 'true' }, spacer);
    let syncing = false;
    const sync = (from, to) => () => { if (syncing) { syncing = false; return; } syncing = true; to.scrollLeft = from.scrollLeft; };
    top.addEventListener('scroll', sync(top, kanban)); kanban.addEventListener('scroll', sync(kanban, top));
    const size = () => { spacer.style.width = kanban.scrollWidth + 'px'; top.style.display = kanban.scrollWidth > kanban.clientWidth + 1 ? '' : 'none'; };
    box.replaceChildren(); put(box, canMove ? h('div', { class: 'small muted no-print', style: { marginBottom: '6px' } }, 'Drag a card to another column to move the deal, or open it and use MOVE STAGE →.') : null, top, kanban);
    size();
    if (window.ResizeObserver) new ResizeObserver(size).observe(kanban);
  }
  let dragged = null;
  // Drop = the same server call as MOVE STAGE →; the server enforces every rule (qualify, lost reason, closed won).
  async function dropTo(d, to) {
    if (to === 'Closed Won') { toast('CLOSED WON IS SET BY MARK SIGNED ON THE CONTRACT (04 CONTRACTS)', 'warn'); return; }
    let extra = {};
    if (to === 'Closed Lost') {
      const v = await formModal({ title: `CLOSE DEAL-${d.DEALid1} AS LOST`, fields: [{ name: 'LostReason1', label: 'Lost reason', type: 'select', required: true, options: LOST_REASONS }, { name: 'Note1', label: 'Note', type: 'textarea' }], submitLabel: 'CLOSE AS LOST →', onSubmit: (x) => x });
      if (!v) return;
      extra = clean(v);
    }
    try { const r = await post('pipeline', 'stage', { id: d.DEALid1, Stage1: to, ...extra }); toast(r?.message || 'MOVED TO ' + to.toUpperCase()); }
    catch (e) { toast(e.message, 'err'); }
    await load();
  }
  await load();
}

// NEW CLIENT (GROWTH PARTNER): pick what a partner sent from their portal (already filled in), or type the partner's number.
async function newPartnerClient(taskId) {
  let rows;
  try { rows = (await get('pipeline', 'referrals')).rows; } catch (e) { toast(e.message, 'err'); return; }
  if (taskId) { const r = rows.find((x) => x.TSKid1 === taskId); if (r) partnerClientForm(r); else toast('THIS REFERRAL IS ALREADY HANDLED', 'warn'); return; }
  if (!rows.length) { partnerClientForm(null); return; }
  const go = (r) => { m.close(); partnerClientForm(r); };
  const m = modal({ title: 'NEW CLIENT (GROWTH PARTNER)', wide: true, body: h('div', { class: 'stack' },
    h('p', { class: 'small muted' }, 'Clients your Growth Partners sent from their portal. Press CREATE → and the form is already filled in.'),
    simpleTable([{ key: 'Company1', label: 'CLIENT' }, { label: 'PARTNER', render: (r) => `${r.PartnerCode} ${r.PartnerName}` }, { label: 'PACKAGE', render: (r) => r.Package1 || 'Not sure' }, { label: 'SENT', render: (r) => fmt.date(r.Referred1) },
      { label: '', render: (r) => h('button', { class: 'sm primary', on: { click: () => go(r) } }, 'CREATE →') }], rows)),
  footer: [h('button', { on: { click: () => go(null) } }, 'NOT IN THE LIST: TYPE THE PARTNER NUMBER →')] });
}

async function partnerClientForm(r) {
  const build = (x) => ({ Type1: 'New', Source1: 'Partner', Title1: `${x.Company1} // Growth Partner referral`, Company1: x.Company1, Industry1: x.Industry1, ContactName: x.ContactName, Email1: x.Email1 || null, Phone1: x.Phone1 || null,
    ...(r ? { RefTask: r.TSKid1 } : { PartnerCode: x.PartnerCode, Referred1: x.Referred1 }),
    ...(x.Package1 || r?.Note1 ? { Intake1: { recommendedPackage: x.Package1 || null, custom: x.Package1 === CUSTOM ? takeCustom(x)[1] : null, discovery: r?.Note1 ? 'From the partner: ' + r.Note1 : null } } : {}) });
  let body;
  const asking = formModal({ title: 'NEW CLIENT (GROWTH PARTNER)', wide: true, submitLabel: 'CREATE CLIENT →',
    intro: r ? `Sent by ${r.PartnerCode} ${r.PartnerName} on ${fmt.date(r.Referred1)}.${r.Note1 ? ' Their note: ' + r.Note1 : ''} Saving credits this partner and closes the referral task.`
      : 'The partner gets the commission when this client pays the first setup deposit. For a client sent by another client, use NEW LEAD and its referral code.',
    fields: [
      r ? null : { name: 'PartnerCode', label: 'Growth Partner number', required: true, hint: 'Type only the number: 4 for KAM-PTR-004' },
      r ? null : { name: 'Referred1', label: 'Date the partner sent them', type: 'date', required: true, value: new Date().toLocaleDateString('en-CA') },
      { name: 'Company1', label: 'Company', required: true, value: r?.Company1 || '' }, { name: 'Industry1', label: 'Industry', type: 'select', required: true, options: INDUSTRIES, value: 'Other' },
      { name: 'ContactName', label: 'Contact name', required: true, value: r?.ContactName || '' }, { name: 'Email1', label: 'Contact email', type: 'email', value: r?.Email1 || '' }, { name: 'Phone1', label: 'Contact phone', value: r?.Phone1 || '' },
      { name: 'Package1', label: 'Package they want', type: 'select', blankLabel: '— NOT SURE YET —', options: PACKAGES.map(([c, n]) => ({ value: c, label: `${c} ${n}` })), value: r?.Package1 || '', hint: 'You can change it later in INTAKE' }, ...customFields(),
    ], onSubmit: (x) => { body = build(x); return post('pipeline', 'create', body); } });
  showCustom('Package1');
  const res = await asking;
  if (!res) return;
  const open = (d) => showDeal(d?.DEALid1);
  if (res.needsConfirm) {
    const ok = await confirmModal({ title: 'DUPLICATE LEAD WARNING', body: h('div', { class: 'stack' }, (res.warnings || []).map((w) => h('div', { class: 'banner warn' }, '▲ ' + w))), confirmLabel: 'CONTINUE ANYWAY (RECORDED) →' });
    if (ok) await act('pipeline', 'create', { ...body, Confirm: 1 }, 'CLIENT CREATED', open);
    return;
  }
  toast(res.message || 'CLIENT CREATED'); open(res);
}

const clean = (v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === '' ? null : x]));

/** Opens a deal once: changing the address already redraws the page, so redraw by hand only when it stays the same. */
function showDeal(id) {
  const to = '#/pipeline/' + (id || '');
  if (location.hash === to) rerender(); else location.hash = to;
}

/** NEW LEAD: the package fills Value and Monthly with its catalog price (computed by the server), and the title is written from the
 * package and company. All stay editable; anything typed by hand is kept. */
function fillFromPackage(svc) {
  const at = (n) => [...document.querySelectorAll(`.modal [name="${n}"]`)].pop();
  const pk = at('Package1'); const client = at('CLIid1'); const company = at('Company1'); const filled = {};
  if (!pk || !client || !company) return;
  const put_ = (name, value) => { const box = at(name); if (box && (box.value === '' || box.value === filled[name])) { box.value = value; filled[name] = value; } };
  const fill = () => {
    const s = svc.find((x) => x.Code1 === pk.value);
    const who = client.value ? client.selectedOptions[0].textContent.replace(/^\S+ /, '') : company.value.trim();
    const own = pk.value === CUSTOM; // the server works out the value from the custom prices
    put_('Value1', s && !own ? s.Year1 : ''); put_('MRR1', s && !own ? s.Monthly1 : '');
    for (const n of ['Value1', 'MRR1']) { const box = at(n); if (box) box.closest('.field').style.display = !own && (s || box.value !== '') ? '' : 'none'; } // empty amounts stay out of the way
    put_('Title1', who ? `${own ? at('cuName').value.trim() || 'Custom package' : s ? s.Name1 : 'New inquiry'} for ${who}`.slice(0, 200) : '');
  };
  for (const box of [pk, client, company, at('cuName')]) box.addEventListener('change', fill);
  fill();
}

async function newDeal(cliId) {
  const o = await options();
  const cl = await get('clients', 'list', { per: 500, sort: 'company' });
  const svc = (await get('services', 'list')).filter((s) => Number(s.Active1));
  const asking = formModal({ title: 'NEW LEAD', wide: true, intro: 'Pick the client, or leave it empty to create a new prospect. Same company or email domain within 12 months: you will see a duplicate warning (recorded on the deal; attribution stays with the earlier record).',
    fields: [
      { name: 'CLIid1', label: 'Existing client', type: 'select', blankLabel: '— NEW CLIENT —', options: cl.rows.map((c) => ({ value: c.CLIid1, label: `${c.Code1} ${c.Company1}` })), value: cliId || '' },
      { name: 'Company1', label: 'New client: company', hint: 'Only when no existing client is picked' }, { name: 'Industry1', label: 'New client: industry', type: 'select', options: INDUSTRIES, value: 'Other' },
      { name: 'ContactName', label: 'New client: contact name' }, { name: 'Email1', label: 'New client: contact email', type: 'email' },
      { name: 'Package1', label: 'Package they want', type: 'select', full: true, blankLabel: '— NOT SURE YET —', hint: 'Optional. Pick one and its title, value and monthly fee appear below, already filled in and editable. Different price for this client? Pick CUSTOM, the last one.',
        options: svc.map((s) => ({ value: s.Code1, label: pkgLabel(s) })) },
      ...customFields(),
      { name: 'Title1', label: 'Deal title', required: true, full: true }, { name: 'Type1', label: 'Type', type: 'select', required: true, options: DEAL_TYPES, value: 'New' },
      { name: 'Source1', label: 'Source', type: 'select', required: true, options: SOURCES, value: 'Website' },
      { name: 'Value1', label: 'Value (setup + 12 × monthly)', type: 'money' }, { name: 'MRR1', label: 'Monthly (MRR)', type: 'money' }, { name: 'Expected1', label: 'Expected close', type: 'date' },
      app.canAny(['cgo.partners.manage', 'cgo.pipeline.qualify']) ? { name: 'PTRid1', label: 'Referring partner', type: 'select', options: o.partners.map((p) => ({ value: p.PTRid1, label: `${p.Code1} ${p.Name1}` })) } : null,
      app.canAny(['cgo.partners.manage', 'cgo.pipeline.qualify']) ? { name: 'Referred1', label: 'Referral date (partner lead form)', type: 'date' } : null,
      { name: 'RefCode1', label: 'Client referral code (number)', hint: 'An existing client sent them? Type only the number: 101 for CL-0101. New clients only.' },
      app.can('cgo.pipeline.qualify') ? { name: 'OwnerUid1', label: 'Owner', type: 'select', options: o.owners.map((u) => ({ value: u.Uid1, label: u.Unamefull1 })), value: app.me.Uid1 } : null,
    ], onSubmit: (x) => { if (!x.CLIid1 && !x.Company1) throw new Error('PICK A CLIENT OR TYPE THE NEW COMPANY'); if (x.Package1 === CUSTOM && !x.cuName) throw new Error('TYPE THE CUSTOM PACKAGE NAME'); return x; } });
  fillFromPackage(svc); showCustom('Package1');
  const v = await asking;
  if (!v) return;
  const [{ Package1, ...rest }, custom] = takeCustom(v);
  const body = clean(rest); if (Package1) body.Intake1 = { recommendedPackage: Package1, ...(Package1 === CUSTOM ? { custom } : {}) }; if (body.CLIid1) { delete body.Company1; delete body.Industry1; delete body.ContactName; delete body.Email1; }
  await withConfirm('pipeline', 'create', body, { title: 'DUPLICATE LEAD WARNING', after: (r) => showDeal(r?.DEALid1) });
}

/** After a good first call: the lead becomes Contacted and the client gets a portal login, before any proposal. */
async function callWentWell(d, reopen) {
  try { if (d.Stage1 === 'New') await post('pipeline', 'stage', { id: d.DEALid1, Stage1: 'Contacted', Note1: 'First call went well' }); } catch (e) { toast(e.message, 'err'); return; }
  await giveLogin(d.contact, 'CLIENT ACCOUNT READY // THE PROPOSAL AND CONTRACT WILL APPEAR IN IT', reopen);
}

export async function openDeal(id) {
  let d;
  try { d = await get('pipeline', 'get', { id }); } catch (e) { toast(e.message, 'err'); return; }
  const manage = app.can('cgo.pipeline.manage'); const open = OPEN_STAGES.includes(d.Stage1);
  const reopen = () => { dr.close(); return openDeal(id); };
  const intake = d.intake || {};
  const actions = [
    manage && open && d.contact && !d.contact.linked ? h('button', { class: 'sm primary', on: { click: () => callWentWell(d, reopen) } }, 'CALL WENT WELL: MAKE CLIENT LOGIN →') : null,
    manage && open ? h('button', { class: 'sm' + (d.contact && !d.contact.linked ? '' : ' primary'), on: { click: () => moveStage(d, reopen) } }, 'MOVE STAGE →') : null,
    manage && open ? h('button', { class: 'sm', on: { click: () => editDeal(d, reopen) } }, 'EDIT →') : null,
    manage && open ? h('button', { class: 'sm', on: { click: () => editIntake(d, reopen) } }, 'INTAKE →') : null,
    app.can('cgo.proposals.manage') && open && STAGES.indexOf(d.Stage1) >= 2 ? h('button', { class: 'sm', on: { click: () => { dr.close(); location.hash = '#/proposals/new/' + d.DEALid1; } } }, 'NEW PROPOSAL →') : null,
  ];
  const dr = drawer({
    title: `DEAL-${d.DEALid1} // ${d.Company1}`, subtitle: `${d.Title1} · ${d.Stage1} · ${d.Prob1}%`, actions,
    tabs: [
      { id: 'ov', label: 'OVERVIEW', render: (x) => put(x, d.duplicates.length ? banner(`DUPLICATE LEAD WARNING // ${d.duplicates.length} EARLIER DEAL(S) FOR THIS CLIENT IN 12 MONTHS: ATTRIBUTION STAYS WITH DEAL-${d.duplicates[0].DEALid1}`, 'warn') : null,
        open && Number(d.idleDays) >= 7 ? banner(`NO UPDATE FOR ${d.idleDays} DAYS // ADD A NOTE OR MOVE THE STAGE`, 'warn') : null,
        kv([['CLIENT', h('a', { href: '#/clients/' + d.CLIid1 }, `${d.ClientCode} ${d.Company1}`)], ['TITLE', d.Title1], ['TYPE', d.Type1], ['SOURCE', d.Source1], ['STAGE', chip(d.Stage1)], ['PROBABILITY', d.Prob1 + '%'],
          ['VALUE', money(d.Value1)], ['MRR', money(d.MRR1)], ['EXPECTED CLOSE', fmt.date(d.Expected1)], ['CLOSED', fmt.date(d.Closed1)], ['LOST REASON', d.LostReason1], ['OWNER', d.OwnerName],
          ['RECOMMENDED PACKAGE', intakePackage(intake)], ['MARKETING CONSENT', intake.consents ? (intake.consents.marketing ? 'YES // GHL MAY SEND MARKETING' : 'NO // NO MARKETING MESSAGES') : 'NOT RECORDED'],
          ['GHL REF', d.GhlRef1], ['CREATED', fmt.dt(d.DEALdate1)]]),
        d.clientReferral ? card('CLIENT REFERRAL', h('div', { class: 'row' }, flag(d.clientReferral.valid ? 'G' : 'R', d.clientReferral.label), h('span', { class: 'mono small' }, `REFERRED BY ${d.clientReferral.code} · ${fmt.date(d.Referred1)}`)),
          h('p', { class: 'small' }, `When this client's first setup deposit is paid, ${d.clientReferral.code} gets ${d.clientReferral.pct}% of it in Service Discount Tokens (SDT) for another service.`),
          h('ul', { class: 'checklist' }, d.clientReferral.rules.map((r) => h('li', {}, flag(r.ok ? 'G' : 'R', r.ok ? 'PASS' : 'FAIL'), h('span', { class: 't' }, r.rule), h('span', { class: 'small muted' }, r.detail))))) : null,
        d.attribution ? card('REFERRAL ATTRIBUTION', h('div', { class: 'row' }, attChip(d.attribution), h('span', { class: 'mono small' }, `${d.PartnerCode} ${d.PartnerName} · REFERRED ${fmt.date(d.Referred1)}${Number(d.WhiteLabel1) ? ' · WHITE-LABEL' : ''}`)),
          h('ul', { class: 'checklist' }, d.attribution.rules.map((r) => h('li', {}, flag(r.ok ? 'G' : 'R', r.ok ? 'PASS' : 'FAIL'), h('span', { class: 't' }, r.rule), h('span', { class: 'small muted' }, r.detail))))) : null) },
      { id: 'intake', label: 'INTAKE', render: (x) => x.append(kv([...INTAKE_FIELDS.map(([k, l]) => [l.toUpperCase(), Array.isArray(intake[k]) ? intake[k].join(', ') : intake[k]]),
        ['RECOMMENDED PACKAGE', intakePackage(intake)], ['CONSENTS', intake.consents ? `MARKETING ${intake.consents.marketing ? 'YES' : 'NO'} · PRIVACY NOTICE ${intake.consents.privacy ? 'YES' : 'NO'}` : null]])) },
      { id: 'pro', label: `PROPOSALS (${d.proposals.length})`, render: (x) => put(x, simpleTable([{ label: 'PROPOSAL', render: (p) => h('span', { class: 'mono' }, `PRO-${p.PROid1} v${p.Version1}`) }, { key: 'Title1', label: 'TITLE' }, { label: 'STATUS', render: (p) => chip(p.Status1) }, { label: 'TOTAL', num: true, render: (p) => money(p.Total1) }],
        d.proposals, { empty: 'NO PROPOSALS YET', onRow: (p) => { dr.close(); location.hash = '#/proposals/' + p.PROid1; } }),
        d.contracts.length ? card('CONTRACTS', simpleTable([{ key: 'No1', label: 'CONTRACT', mono: true }, { label: 'STATUS', render: (c) => chip(c.Status1) }, { label: 'SIGNED', render: (c) => fmt.date(c.Signed1) }], d.contracts, { onRow: (c) => { dr.close(); location.hash = '#/contracts/' + c.CTRid1; } })) : null) },
      { id: 'cnt', label: 'CONTACTS', render: (x) => x.append(simpleTable([{ key: 'Name1', label: 'NAME' }, { key: 'Title1', label: 'TITLE' }, { key: 'Email1', label: 'EMAIL' }, { key: 'Phone1', label: 'PHONE' }, { key: 'Channel1', label: 'CHANNEL' }], d.contacts, { empty: 'NO CONTACTS' })) },
      { id: 'rec', label: 'NOTES · FILES · HISTORY', render: (x) => x.append(recordPanels('cgo_deals_tb1:' + d.DEALid1, { canEdit: manage, kinds: ['Evidence', 'NDA', 'Other'], noteTypes: ['Comment', 'Internal', 'Reminder', 'Blocker', 'Review'] })) },
    ],
  });
}

async function moveStage(d, reopen) {
  const idx = STAGES.indexOf(d.Stage1);
  const opts = STAGES.filter((s) => s !== d.Stage1 && (idx >= 2 || ['New', 'Contacted', 'Qualified', 'Closed Lost'].includes(s)));
  const v = await formModal({ title: `MOVE DEAL-${d.DEALid1}`, intro: 'Qualified needs the CGO (or a Sales Manager) and a recommended package in the intake. Closed Won is set by MARK SIGNED on the contract.',
    fields: [{ name: 'Stage1', label: 'New stage', type: 'select', required: true, options: opts, value: STAGES[idx + 1] && opts.includes(STAGES[idx + 1]) ? STAGES[idx + 1] : opts[0] },
      { name: 'LostReason1', label: 'Lost reason (Closed Lost)', type: 'select', options: LOST_REASONS }, { name: 'Note1', label: 'Note', type: 'textarea' }],
    onSubmit: (x) => { if (x.Stage1 === 'Closed Lost' && !x.LostReason1) throw new Error('CLOSED LOST NEEDS A LOST REASON'); return x; } });
  if (v) act('pipeline', 'stage', { id: d.DEALid1, ...clean(v) }, 'MOVED', reopen);
}

async function editDeal(d, reopen) {
  const o = await options(); const att = app.canAny(['cgo.partners.manage', 'cgo.pipeline.qualify']);
  const own = d.intake?.recommendedPackage === CUSTOM && d.intake.custom; // a custom package: VALUE and MRR are its price
  const v = await formModal({ title: `EDIT DEAL-${d.DEALid1}`, wide: true, intro: own ? `CUSTOM PACKAGE // VALUE AND MRR ARE THE PRICE THAT IS BILLED: MRR = THE MONTHLY FEE, VALUE = SETUP FEE + 12 x MRR. Now: setup ${money(own.setup)}, monthly ${money(own.monthly)}. Change only MRR to keep the setup fee. Draft proposals change too.` : undefined, fields: [
    { name: 'Title1', label: 'Title', required: true, value: d.Title1, full: true }, { name: 'Type1', label: 'Type', type: 'select', required: true, options: DEAL_TYPES, value: d.Type1 },
    { name: 'Source1', label: 'Source', type: 'select', required: true, options: SOURCES, value: d.Source1 }, { name: 'Value1', label: 'Value', type: 'money', value: d.Value1, hint: own ? 'SETUP FEE + 12 x MRR' : undefined }, { name: 'MRR1', label: 'MRR', type: 'money', value: d.MRR1, hint: own ? 'THE MONTHLY FEE ON THE PROPOSAL AND INVOICES' : undefined },
    { name: 'Expected1', label: 'Expected close', type: 'date', value: d.Expected1 }, { name: 'GhlRef1', label: 'GHL opportunity ID', value: d.GhlRef1 },
    att ? { name: 'PTRid1', label: 'Referring partner', type: 'select', options: o.partners.map((p) => ({ value: p.PTRid1, label: `${p.Code1} ${p.Name1}` })), value: d.PTRid1 } : null,
    att ? { name: 'Referred1', label: 'Referral date', type: 'date', value: d.Referred1 } : null, att ? { name: 'WhiteLabel1', label: 'White-label (Agency PTR)', type: 'checkbox', value: d.WhiteLabel1 } : null,
    att ? { name: 'RefCode1', label: 'Client referral code (number)', value: d.RefClientCode ? d.RefClientCode.slice(3) : '', hint: '101 for CL-0101. A deal has a partner or a client code, not both.' } : null,
    app.can('cgo.pipeline.qualify') ? { name: 'OwnerUid1', label: 'Owner', type: 'select', required: true, options: o.owners.map((u) => ({ value: u.Uid1, label: u.Unamefull1 })), value: d.OwnerUid1 } : null,
  ], onSubmit: (x) => post('pipeline', 'update', { id: d.DEALid1, ...clean(x) }) });
  if (v) { toast(v.message || 'SAVED', /LOCKED/.test(v.message || '') ? 'warn' : 'ok'); reopen(); }
}

async function editIntake(d, reopen) {
  const i = d.intake || {};
  const asking = formModal({ title: `INTAKE // DEAL-${d.DEALid1}`, wide: true, intro: 'Client Service Request answers and discovery notes (KT-ONB-002). Never paste passwords or logins here.',
    fields: [...INTAKE_FIELDS.map(([k, l]) => ({ name: k, label: l, type: ['challenges', 'goals', 'discovery', 'businessProfile'].includes(k) ? 'textarea' : 'text', value: Array.isArray(i[k]) ? i[k].join(', ') : i[k] || '' })),
      { name: 'recommendedPackage', label: 'Recommended package', type: 'select', options: PACKAGES.map(([c, n]) => ({ value: c, label: `${c} ${n}` })), value: i.recommendedPackage || '' }, ...customFields(i.custom),
      { name: 'cMarketing', label: 'Consented to marketing messages', type: 'checkbox', value: i.consents?.marketing ? 1 : 0 }, { name: 'cPrivacy', label: 'Received the privacy notice', type: 'checkbox', value: i.consents?.privacy ? 1 : 0 }],
    onSubmit: (x) => { const [{ cMarketing, cPrivacy, ...rest }, custom] = takeCustom(x); return post('pipeline', 'intake', { id: d.DEALid1, Intake1: { ...rest, ...(rest.recommendedPackage === CUSTOM ? { custom } : {}), consents: { marketing: !!cMarketing, privacy: !!cPrivacy } } }); } });
  showCustom('recommendedPackage');
  const v = await asking;
  if (v) { toast(v.message || 'INTAKE SAVED', /LOCKED/.test(v.message || '') ? 'warn' : 'ok'); reopen(); }
}

async function exportCsv() {
  const v = await formModal({ title: 'EXPORT LEAD LIST (AUDITED)', intro: CONFIDENTIAL + '. Contact names and emails are not exported.',
    fields: [{ name: 'Stage1', label: 'Stage', type: 'select', options: [{ value: 'open', label: 'OPEN ONLY' }, ...STAGES], value: 'open' }, { name: 'Source1', label: 'Source', type: 'select', options: SOURCES },
      { name: 'Purpose1', label: 'Purpose (kept in the audit log)', type: 'textarea', required: true }, { name: 'ok', label: 'I will keep this file in company systems only', type: 'checkbox', required: true }],
    submitLabel: 'EXPORT →', onSubmit: ({ ok, ...x }) => post('pipeline', 'export', clean(x)) });
  if (v && v.csv !== undefined) { saveCsv(v.name, v.csv); toast(v.message, 'warn'); }
}

const GHL_FIELDS = [['GhlRef1', 'Opportunity ID', /opportunity.?id|^id$|ghl/i], ['Title1', 'Opportunity name', /opportunity.?name|^name$|title/i], ['Company1', 'Company', /company|business/i],
  ['ContactName', 'Contact name', /contact.?name|full.?name/i], ['Email1', 'Email', /e-?mail/i], ['Phone1', 'Phone', /phone/i], ['Stage1', 'Stage', /stage|pipeline.?stage/i],
  ['Value1', 'Value', /value|amount/i], ['Tags', 'Tags', /tag/i], ['MarketingConsent', 'Marketing consent', /consent|opt.?in/i]];

async function importGhl() {
  const file = h('input', { type: 'file', accept: '.csv', 'aria-label': 'GHL CSV file' });
  const mapBox = h('div'); const out = h('div');
  let rows = []; let head = [];
  const m = modal({ title: 'IMPORT FROM GHL CSV', wide: true, body: h('div', { class: 'stack' },
    h('p', { class: 'small muted' }, 'Deals match by GHL opportunity ID, clients by company or email domain, so nothing is duplicated. Tags: src: → source, svc: → recommended package, ind: → industry, client:<code> → referring client, partner:<code> → referring partner, partner:white-label. The GHL "partner commission owed" field is ignored (the CFO system calculates commissions).'),
    file, mapBox, out) });
  file.addEventListener('change', async () => {
    const all = parseCsv(await file.files[0].text());
    if (all.length < 2) { mapBox.replaceChildren(h('div', { class: 'banner red' }, 'NO ROWS FOUND')); return; }
    [head, ...rows] = all;
    const sels = GHL_FIELDS.map(([k, label, re]) => { const s = h('select', { 'aria-label': label }, h('option', { value: '' }, '— NOT IN FILE —'), head.map((c, i) => h('option', { value: i }, c))); const g = head.findIndex((c) => re.test(c)); if (g >= 0) s.value = g; return [k, label, s]; });
    const mapped = () => rows.map((r) => Object.fromEntries(sels.filter(([, , s]) => s.value !== '').map(([k, , s]) => [k, r[Number(s.value)] ?? ''])));
    mapBox.replaceChildren(card(`MAP COLUMNS // ${rows.length} ROWS`, h('div', { class: 'form-grid' }, sels.map(([, label, s]) => h('div', { class: 'field' }, h('label', {}, label), s))),
      h('div', { class: 'row' }, h('button', { class: 'primary', on: { click: async () => {
        let p; try { p = await post('pipeline', 'import_preview', { rows: mapped() }); } catch (e) { toast(e.message, 'err'); return; }
        out.replaceChildren(card(`PREVIEW // ${p.counts.create || 0} NEW · ${p.counts.update || 0} UPDATE · ${p.counts.skip || 0} SKIP`,
          simpleTable([{ key: 'row', label: '#', num: true }, { key: 'GhlRef1', label: 'GHL ID', mono: true }, { label: 'ACTION', render: (r) => chip(r.action === 'create' ? 'New' : r.action === 'update' ? 'Open' : 'Expired') },
            { label: 'CLIENT', render: (r) => (r.newClient ? 'NEW: ' + r.Company1 : r.Company1 || (r.CLIid1 ? 'CLIENT #' + r.CLIid1 : '—')) }, { key: 'Stage1', label: 'STAGE' }, { label: 'VALUE', num: true, render: (r) => (r.Value1 ? money(r.Value1) : '—') },
            { label: 'ISSUES', render: (r) => (r.issues || []).join(' · ') || '—' }], p.plan),
          h('div', { class: 'row' }, h('button', { class: 'primary', disabled: !(p.counts.create || p.counts.update), on: { click: async () => {
            const ok = await confirmModal({ title: 'IMPORT NOW', body: `Import ${p.counts.create || 0} new and ${p.counts.update || 0} updated deals? Every row is audited.`, confirmLabel: 'IMPORT →' });
            if (!ok) return;
            await act('pipeline', 'import_commit', { rows: mapped() }, 'IMPORTED', () => { m.close(); rerender(); });
          } } }, 'IMPORT →'))));
      } } }, 'PREVIEW →'))));
  });
}
