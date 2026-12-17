// CGO 03 // PROPOSALS: packages add Setup + Monthly lines, custom extras, SUBMIT FOR SCOPE REVIEW (COO + CTO; CFO when
// the discount is above the threshold), status follows those reviews, printable branded proposal (50% deposit and the
// no-guarantee line), NEW VERSION, MARK ACCEPTED -> Draft contract. PACKAGES tab: the official service prices.
import { h, fmt, chip, card, kv, pageHead, tabset, dataTable, drawer, formModal, toast, simpleTable, modal, printDoc, put, seenMark } from '../../shared/ui/ui.js';
import { app, get, post } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { proposalDoc } from '../../shared/ui/client-docs.js';
import { act, withReason, giveLogin, money, banner, pkgName, CUSTOM, pkgLabel, customFields, showCustom, takeCustom, planFields, showPlan, showTerm, takePlan, partsText, whenField, showWhen, PRO_STATUSES, CUSTOM_BILLING, CLAIMS_HINT, NO_GUARANTEE } from './lib.js';

export async function proposals(el, params) {
  el.append(pageHead('CGO // 03 // PROPOSALS', 'Proposals', 'and packages', []));
  el.append(tabset([
    app.can('cgo.proposals.view') ? { id: 'list', label: 'PROPOSALS', render: (x) => x.append(dataTable({
      columns: [{ label: 'PROPOSAL', sort: 'created', render: (p) => h('span', { class: 'mono' }, `PRO-${p.PROid1} v${p.Version1}`) }, { key: 'Company1', label: 'CLIENT', sort: 'company' }, { key: 'Title1', label: 'TITLE', sort: 'title' },
        { label: 'STATUS', sort: 'status', render: (p) => chip(p.Status1) }, { label: 'DISCOUNT', num: true, render: (p) => (Number(p.DiscountPct1) ? fmt.pct(p.DiscountPct1, 2) : '—') }, { label: 'TOTAL', num: true, sort: 'total', render: (p) => money(p.Total1) },
        { label: 'VALID', sort: 'valid', render: (p) => fmt.date(p.Valid1) }, { key: 'OwnerName', label: 'OWNER' }],
      filters: [{ name: 'Status1', label: 'STATUS', options: [{ value: 'open', label: 'IN PROGRESS' }, ...PRO_STATUSES] }],
      initialFilters: { Status1: 'open' }, sort: '-created', load: (p) => get('proposals', 'list', p), onRow: (p) => openProposal(p.PROid1),
    })) } : null,
    { id: 'pkg', label: 'PACKAGES', render: packages },
  ]));
  if (params[0] === 'new' && params[1]) newProposal(Number(params[1]));
  else if (params[0]) openProposal(Number(params[0]));
}

async function newProposal(dealId) {
  const d = await get('pipeline', 'get', { id: dealId });
  const svc = (await get('services', 'list')).filter((s) => Number(s.Active1));
  const rec = d.intake?.recommendedPackage; const own = rec === CUSTOM ? d.intake.custom : null;
  const asking = formModal({ title: `NEW PROPOSAL // DEAL-${d.DEALid1} ${d.Company1}`, wide: true, intro: `Each package adds two lines at the official price: one-time setup and monthly management. ${CLAIMS_HINT}.`,
    fields: [{ name: 'Title1', label: 'Title', required: true, value: rec ? `${own ? own.name : pkgName(rec).replace(/^\S+ /, '')} for ${d.Company1}` : `Proposal for ${d.Company1}`, full: true },
      { name: 'Summary1', label: 'Summary (scope in plain words)', type: 'textarea', hint: 'LEAVE IT EMPTY: THE ERP WRITES IT FROM THE PACKAGES, WITH THE MARKETING // ' + CLAIMS_HINT },
      { name: 'Valid1', label: 'Valid until', type: 'date', value: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10) },
      { name: 'DiscountPct1', label: 'Discount on setup %', type: 'money', value: '0', hint: 'ABOVE THE THRESHOLD A CFO DISCOUNT APPROVAL IS NEEDED' },
      ...planFields(),
      ...svc.map((s) => ({ name: 'pk_' + s.Code1, label: pkgLabel(s), type: 'checkbox', value: s.Code1 === rec ? 1 : 0, full: true })), ...customFields(own || {}, true)],
    onSubmit: (x) => {
      const packages = Object.keys(x).filter((k) => k.startsWith('pk_') && x[k]).map((k) => k.slice(3));
      const body = { DEALid1: d.DEALid1, Title1: x.Title1, Summary1: x.Summary1 || null, Valid1: x.Valid1 || null, DiscountPct1: x.DiscountPct1 || '0', ...takePlan(x), packages, ...(x['pk_' + CUSTOM] ? { custom: takeCustom(x)[1] } : {}) };
      return post('proposals', 'create', body);
    } });
  showCustom('pk_' + CUSTOM); showPlan();
  const v = await asking;
  if (v) { toast(v.message || 'CREATED'); location.hash = '#/proposals/' + v.PROid1; }
}

export async function openProposal(id) {
  let p;
  try { p = await get('proposals', 'get', { id }); } catch (e) { toast(e.message, 'err'); return; }
  const edit = p.canEdit; const draft = p.Status1 === 'Draft';
  const reopen = () => { d.close(); return openProposal(id); };
  const r = p.reviews; const solo = app.can('cgo.oneperson') && app.can('cfo.approvals.decide') && app.can('cgo.contracts.manage');
  const actions = [
    edit && draft ? h('button', { class: 'sm', on: { click: () => editProposal(p, reopen) } }, 'EDIT →') : null,
    edit && draft ? h('button', { class: 'sm', on: { click: () => addPackage(p, reopen) } }, 'ADD PACKAGE →') : null,
    edit && draft ? h('button', { class: 'sm', on: { click: () => addLine(p, reopen) } }, 'ADD EXTRA LINE →') : null,
    edit && draft ? h('button', { class: 'sm primary', on: { click: () => act('proposals', 'submit_scope', { id: p.PROid1 }, 'SUBMITTED', reopen) } }, app.can('cgo.oneperson') ? 'SUBMIT AND APPROVE →' : 'SUBMIT FOR SCOPE REVIEW →') : null,
    edit && p.Status1 === 'Ready' && solo ? h('button', { class: 'sm primary', on: { click: () => sendToSign(p, reopen) } }, 'SEND TO CLIENT TO SIGN →') : null,
    edit && p.Status1 === 'Ready' && !solo ? h('button', { class: 'sm primary', on: { click: () => act('proposals', 'send', { id: p.PROid1 }, 'SENT', async (res) => { if (res.contact?.linked) reopen(); else await giveLogin(res.contact, 'PROPOSAL SENT // GIVE THE CLIENT THIS LOGIN', reopen); }) } }, 'SEND TO CLIENT →') : null,
    edit && p.Status1 === 'Sent' && p.contact && !p.contact.linked ? h('button', { class: 'sm primary', on: { click: async () => { await giveLogin(p.contact, undefined, reopen); } } }, 'GIVE CLIENT A LOGIN →') : null,
    p.contract && p.Status1 === 'Accepted' ? h('a', { class: 'btn sm primary', href: '#/contracts/' + p.contract.CTRid1 }, 'OPEN CONTRACT →') : null,
    edit && p.Status1 === 'Sent' ? h('button', { class: 'sm', on: { click: () => act('proposals', 'decide', { id: p.PROid1, decision: 'Accepted' }, 'ACCEPTED', (res) => { d.close(); location.hash = '#/contracts/' + res.CTRid1; }) } }, 'MARK ACCEPTED →') : null,
    edit && p.Status1 === 'Sent' ? h('button', { class: 'sm', on: { click: () => withReason('MARK DECLINED', 'proposals', 'decide', { id: p.PROid1, decision: 'Declined' }, { label: 'Why the client declined', after: reopen }) } }, 'MARK DECLINED →') : null,
    edit && ['Draft', 'Scope Review', 'Pending Discount', 'Ready', 'Sent', 'Declined', 'Expired'].includes(p.Status1) && ['New', 'Contacted', 'Qualified', 'Discovery', 'Proposal Sent', 'Negotiation'].includes(p.DealStage) ? h('button', { class: 'sm', on: { click: () => act('proposals', 'new_version', { id: p.PROid1 }, 'NEW VERSION', (res) => { d.close(); openProposal(res.PROid1); }) } }, 'NEW VERSION →') : null,
    h('button', { class: 'sm', on: { click: () => printProposal(p.PROid1) } }, 'PRINT PROPOSAL →'),
    p.canDelete ? h('button', { class: 'sm danger', on: { click: () => (p.deleteBlock ? toast(p.deleteBlock, 'err') : withReason('DELETE PROPOSAL', 'proposals', 'delete', { id: p.PROid1 }, {
      label: 'Why delete it (kept in the audit log)', confirmLabel: 'DELETE →', danger: true, msg: 'DELETED',
      text: (p.Sent1 ? 'The client will no longer see it in the portal. ' : '') + (p.contract && !['Cancelled', 'Ended'].includes(p.contract.Status1) ? `Its unsigned contract ${p.contract.No1} is cancelled. ` : '') + 'Open review tasks are closed. This cannot be undone.',
      after: () => { d.close(); location.hash = '#/proposals'; } })) } }, 'DELETE PROPOSAL →') : null,
  ];
  const lineCols = [{ label: 'PACKAGE', render: (l) => h('span', { class: 'chip ink' }, l.SrvCode) }, { key: 'Description1', label: 'DESCRIPTION' }, { key: 'Billing1', label: 'BILLING' },
    { label: 'QTY', num: true, render: (l) => fmt.num(l.Qty1, 2) }, { label: 'RATE', num: true, render: (l) => money(l.Rate1) }, { label: 'AMOUNT', num: true, render: (l) => money(l.Amount1) },
    edit && draft ? { label: '', render: (l) => (Number(l.Qty1) > 0 ? h('div', { class: 'row' },
      h('button', { class: 'sm', on: { click: () => (l.SrvCode === CUSTOM && ['Setup', 'Monthly'].includes(l.Billing1) ? editCustom(p, reopen) : editLine(l, reopen)) } }, 'EDIT →'),
      h('button', { class: 'sm', on: { click: () => act('proposals', 'remove_line', { id: l.PLIid1 }, 'REMOVED', reopen) } }, ['Setup', 'Monthly'].includes(l.Billing1) ? 'REMOVE PACKAGE →' : 'REMOVE →')) : h('span', { class: 'small muted' }, 'REMOVED')) } : null].filter(Boolean);
  const review = (t, who) => (t ? h('div', { class: 'row' }, chip(t.Status1), h('span', { class: 'mono small' }, `${who} · ${t.DoneBy || 'WAITING'} · ${t.Done1 ? fmt.dt(t.Done1) : 'DUE ' + fmt.dt(t.Due1)}`), t.Note1 ? h('div', { class: 'small', style: { whiteSpace: 'pre-wrap', width: '100%' } }, t.Note1) : null) : h('span', { class: 'chip grey' }, `${who} // NOT REQUESTED YET`));
  const d = drawer({
    title: `PRO-${p.PROid1} v${p.Version1} // ${p.Company1}`, subtitle: `${p.Title1} · ${p.Status1}`, actions,
    tabs: [
      { id: 'ov', label: 'OVERVIEW', render: (x) => put(x, seenMark(p.clientSeen, !!p.Sent1 && p.Status1 !== 'Deleted'), p.Status1 === 'Deleted' ? banner('THIS PROPOSAL WAS DELETED // THE CLIENT CANNOT SEE IT. THE REASON IS IN NOTES · FILES · HISTORY', 'red') : null, p.syncNote ? banner(p.syncNote.toUpperCase(), p.Status1 === 'Draft' ? 'red' : 'warn') : null,
        p.Status1 === 'Pending Discount' ? banner(`DISCOUNT ${p.DiscountPct1}% IS ABOVE ${p.discountThreshold}% // WAITING FOR THE CFO`, 'warn') : null,
        sentBanner(p),
        edit && p.marketingNote ? h('div', { class: 'banner warn' }, 'THE SUMMARY DOES NOT MENTION THE MARKETING ', h('button', { class: 'sm', style: { marginLeft: '8px' }, on: { click: () => act('proposals', 'update', { id: p.PROid1, Summary1: [p.Summary1, p.marketingNote].filter(Boolean).join('\n\n') }, 'ADDED TO THE SUMMARY', reopen) } }, 'ADD IT →')) : null,
        Number(p.Regulated1) ? banner('REGULATED CLIENT // THE CTO SCOPE REVIEW ASKS FOR A PIA', 'warn') : null,
        kv([['CLIENT', h('a', { href: '#/clients/' + p.CLIid1 }, `${p.ClientCode} ${p.Company1}`)], ['DEAL', h('a', { href: '#/pipeline/' + p.DEALid1 }, `DEAL-${p.DEALid1} ${p.DealTitle} (${p.DealStage})`)], ['STATUS', chip(p.Status1)],
          ['SUMMARY', p.Summary1 ? h('div', { style: { whiteSpace: 'pre-wrap' } }, p.Summary1) : null], ['VALID UNTIL', fmt.date(p.Valid1)], ['SETUP (BEFORE DISCOUNT)', money(p.money.setup)], ['DISCOUNT ON SETUP', fmt.pct(p.DiscountPct1, 2)], ['SETUP AFTER DISCOUNT', money(p.setupAfterDiscount)],
          ['MONTHLY', money(p.money.mrr)], ['EXTRAS', money(p.money.other)], ['SUBTOTAL', money(p.Subtotal1)], ['TOTAL (SETUP + FIRST MONTH + EXTRAS)', money(p.Total1)], ...payRows(p),
          ['SENT', fmt.date(p.Sent1)], ['DECIDED', fmt.date(p.Decided1)], ['CONTRACT', p.contract ? h('a', { href: '#/contracts/' + p.contract.CTRid1 }, `${p.contract.No1} (${p.contract.Status1})`) : null]])) },
      { id: 'lines', label: 'LINES', render: (x) => x.append(simpleTable(lineCols, p.lines, { empty: 'NO LINES // ADD A PACKAGE' }), h('p', { class: 'small muted' }, 'Package lines keep the official price; a lower price is a discount (CFO approval above the threshold). A custom package has its own name and prices: EDIT → changes them. Removed lines stay at quantity 0 for the record.')) },
      { id: 'rev', label: 'REVIEWS', render: (x) => x.append(card('SCOPE // COO', review(r.scope.coo, 'COO')), card('SCOPE // CTO', review(r.scope.cto, 'CTO')),
        card('DISCOUNT // CFO', p.needsDiscountApproval ? review(r.discount, 'CFO') : h('span', { class: 'chip grey' }, `NOT NEEDED (≤ ${p.discountThreshold}%)`)),
        h('p', { class: 'small muted' }, 'The proposal is sent only when both scope reviews are approved (and the discount, when needed). A rejection returns it to Draft with the reviewer’s note.')) },
      { id: 'ver', label: `VERSIONS (${p.versions.length})`, render: (x) => x.append(simpleTable([{ label: 'VERSION', render: (v) => h('span', { class: 'mono' }, `v${v.Version1} · PRO-${v.PROid1}`) }, { label: 'STATUS', render: (v) => chip(v.Status1) }, { label: 'TOTAL', num: true, render: (v) => money(v.Total1) }],
        p.versions, { onRow: (v) => { if (v.PROid1 !== p.PROid1) { d.close(); openProposal(v.PROid1); } } })) },
      { id: 'rec', label: 'NOTES · FILES · HISTORY', render: (x) => x.append(recordPanels('cgo_proposals_tb1:' + p.PROid1, { canEdit: edit, kinds: ['Evidence', 'Other'], hint: CLAIMS_HINT + ' // NEVER WRITE PASSWORDS OR KEYS HERE' })) },
    ],
  });
}

/** Custom package with a monthly fee only: no setup fee, no deposit. */
const noSetup = (p) => Number(p.setupAfterDiscount) === 0 && Number(p.money?.mrr) > 0;
/** How the client pays: the 50% deposit, or the biweekly plan chosen with EDIT →. */
function payRows(p) {
  if (noSetup(p)) return [['SETUP FEE', 'NONE // MONTHLY FEE ONLY, NOTHING IS PAID BEFORE WORK STARTS'], ['BILLING', p.plan ? `BIWEEKLY // 2 INVOICES A MONTH OF ${money(p.plan.half)}` : 'MONTHLY']];
  if (!p.plan) return [['50% SETUP DEPOSIT', money(p.deposit)], ['BILLING', 'MONTHLY']];
  const { parts, half, part, together } = p.plan; const monthly = Number(p.money.mrr) > 0;
  return [parts ? ['SETUP DEPOSIT', 'NONE // NOTHING IS PAID BEFORE WORK STARTS'] : ['50% SETUP DEPOSIT', money(p.deposit)],
    ['BILLING', `BIWEEKLY // 2 INVOICES A MONTH${monthly ? ` OF ${money(half)}` : ''}`],
    parts ? ['SETUP FEE IS PAID', `${partsText(parts, p.plan)} // ON THE FIRST ${parts} BIWEEKLY INVOICE${parts > 1 ? 'S' : ''}`] : null,
    parts && monthly ? ['THEN', `THE MONTHLY FEE: ${money(half)} ON EVERY BIWEEKLY INVOICE FROM INVOICE ${parts + 1} // OR, IF IT STARTS TOGETHER WITH THE SETUP: ${money(part)} + ${money(half)} = ${money(together)} ON THE FIRST ${parts} (CHOSEN WHEN SENT)`] : null];
}

/** What happens next with a sent proposal: the client answers in the portal, or staff record an answer given by phone or email. */
function sentBanner(p) {
  if (p.Status1 !== 'Sent') return null;
  if (!p.contact?.linked) return banner('THE CLIENT CANNOT SEE THIS YET // CLICK GIVE CLIENT A LOGIN →', 'warn');
  return banner(p.contract ? 'THE CLIENT CAN READ AND SIGN THIS IN THE PORTAL (08) // YOU GET A TASK IN 00 OVERVIEW → MY QUEUE WHEN THEY SIGN OR ASK FOR CHANGES' : 'THE CLIENT CAN ACCEPT THIS IN THE PORTAL (08) // MARK ACCEPTED → IS FOR A YES BY PHONE OR EMAIL');
}

/** One-person mode: one form, one send. The contract PDF goes out with the proposal and the client signs once, in the portal. */
async function sendToSign(p, reopen) {
  const day = (n) => { const d = new Date(Date.now() + n * 864e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const plan = p.plan; const none = noSetup(p); const free = none ? 0 : plan?.parts; // free = no setup deposit; none = no setup fee at all
  const asking = formModal({ title: `SEND TO ${p.Company1} TO SIGN`, wide: true, submitLabel: 'SEND TO CLIENT TO SIGN →',
    intro: `The client gets this proposal and the contract together and signs once. ${none ? 'No setup fee: monthly fee only, nothing to pay before work starts' : `Setup ${money(p.setupAfterDiscount)} (${free ? `no deposit: ${partsText(free, plan)} on the first biweekly invoices` : `${money(p.deposit)} now, the rest later`})`}, monthly ${money(p.money.mrr)}${plan ? `, billed biweekly: ${money(plan.half)} twice a month` : ''}. Check the dates: after sending, the contract is locked. By sending you approve it for KAM TEAM and your name is put on it.`,
    fields: [{ name: 'Term1', label: 'Contract length', type: 'select', required: true, full: true, value: 'Fixed', options: [{ value: 'Fixed', label: 'Fixed: ends after a number of months' }, { value: 'Ongoing', label: 'Ongoing: no end date, runs until the client or KAM TEAM cancels' }],
        hint: 'ONGOING = NO RENEWAL NEEDED // EITHER SIDE ENDS IT WITH 30 DAYS WRITTEN NOTICE // THE CONTRACT TOTAL SHOWS THE FIRST 12 MONTHS' },
      { name: 'Start1', label: 'Contract starts', type: 'date', required: true, value: day(7) }, { name: 'Months1', label: 'Length in months *', type: 'number', value: 12, hint: '1 TO 60' },
      none ? null : { name: 'BalanceDue1', label: free ? 'First biweekly invoice' : 'Rest of the setup fee is due', type: 'date', required: true, value: day(free ? 22 : 37), hint: free ? 'THE NEXT ONE IS 15 DAYS LATER, THEN THE SAME 2 DAYS EVERY MONTH' : undefined }, ...(free && Number(p.money.mrr) > 0 ? [whenField(free, plan)] : []), { name: 'MonthlyStart1', label: free ? 'Monthly fee start date' : 'Monthly fee starts', type: 'date', required: !(free && Number(p.money.mrr) > 0), value: day(37) },
      { name: 'Special1', label: 'Anything agreed only with this client (optional)', type: 'textarea', hint: 'PRINTED IN THE CONTRACT // ' + CLAIMS_HINT }],
    onSubmit: (v) => post('proposals', 'send_agreement', { id: p.PROid1, ...v, Months1: v.Term1 === 'Ongoing' ? null : Number(v.Months1) || 0, Special1: v.Special1 || null }) });
  showTerm(); showWhen();
  const r = await asking;
  if (!r) return;
  toast(r.message);
  if (r.contact?.linked) reopen(); else await giveLogin(r.contact, 'SENT // GIVE THE CLIENT THIS LOGIN TO READ AND SIGN IT', reopen);
}

async function editProposal(p, reopen) {
  const asking = formModal({ title: `EDIT PRO-${p.PROid1}`, wide: true, fields: [
    { name: 'Title1', label: 'Title', required: true, value: p.Title1, full: true }, { name: 'Summary1', label: 'Summary', type: 'textarea', value: p.Summary1, hint: 'EMPTY IT AND THE ERP WRITES IT AGAIN FROM THE PACKAGES, WITH THE MARKETING // ' + CLAIMS_HINT },
    { name: 'Valid1', label: 'Valid until', type: 'date', value: p.Valid1 }, { name: 'DiscountPct1', label: 'Discount on setup %', type: 'money', value: p.DiscountPct1, hint: `ABOVE ${p.discountThreshold}% THE CFO APPROVES (DISCOUNT TASK)` }, ...planFields(p)],
  onSubmit: (x) => post('proposals', 'update', { id: p.PROid1, Title1: x.Title1, Summary1: x.Summary1 || null, Valid1: x.Valid1 || null, DiscountPct1: x.DiscountPct1 || '0', ...takePlan(x) }) });
  showPlan();
  const v = await asking;
  if (v) { toast(v.needsDiscountApproval ? 'SAVED // THIS DISCOUNT NEEDS CFO APPROVAL AFTER SCOPE REVIEW' : 'SAVED', v.needsDiscountApproval ? 'warn' : 'ok'); reopen(); }
}

async function addPackage(p, reopen) {
  const svc = (await get('services', 'list')).filter((s) => Number(s.Active1));
  const asking = formModal({ title: 'ADD PACKAGE', fields: [{ name: 'Code1', label: 'Package', type: 'select', required: true, full: true, options: svc.map((s) => ({ value: s.Code1, label: pkgLabel(s) })) }, ...customFields({}, true)],
    onSubmit: (x) => post('proposals', 'add_package', { id: p.PROid1, Code1: x.Code1, ...(x.Code1 === CUSTOM ? { custom: takeCustom(x)[1] } : {}) }) });
  showCustom('Code1');
  const v = await asking;
  if (v) { toast(v.message || 'ADDED'); reopen(); }
}

/** A custom package is edited as a whole: name, both prices and what is included. */
async function editCustom(p, reopen) {
  const line = (b) => p.lines.find((l) => l.SrvCode === CUSTOM && l.Billing1 === b && Number(l.Qty1) > 0) || {};
  const items = (l) => { try { return JSON.parse(l.Includes1) || []; } catch { return []; } };
  const s = line('Setup'); const m = line('Monthly');
  const v = await formModal({ title: 'EDIT CUSTOM PACKAGE', wide: true, intro: 'Only for this client. ' + CLAIMS_HINT + '.',
    fields: customFields({ name: s.PkgName1, setup: s.Rate1, monthly: m.Rate1, setupItems: items(s), monthlyItems: items(m) }, true),
    onSubmit: (x) => post('proposals', 'update_custom', { id: p.PROid1, custom: takeCustom(x)[1] }) });
  if (v) { toast(v.message || 'SAVED'); reopen(); }
}

async function addLine(p, reopen) {
  const svc = await get('services', 'list');
  const v = await formModal({ title: 'ADD EXTRA LINE', intro: 'Custom lines for agreed extras (one-time, hourly or milestone). ' + CLAIMS_HINT + '.', fields: [
    { name: 'SRVid1', label: 'Belongs to package', type: 'select', required: true, options: svc.map((s) => ({ value: s.SRVid1, label: `${s.Code1} ${s.Name1}` })) },
    { name: 'Description1', label: 'Description', required: true, full: true }, { name: 'Billing1', label: 'Billing', type: 'select', required: true, options: CUSTOM_BILLING, value: 'One-time' },
    { name: 'Qty1', label: 'Quantity', type: 'money', required: true, value: '1' }, { name: 'Rate1', label: 'Rate', type: 'money', required: true }],
  onSubmit: (x) => post('proposals', 'add_line', { id: p.PROid1, ...x }) });
  if (v) { toast('LINE ADDED'); reopen(); }
}

async function editLine(l, reopen) {
  const pk = ['Setup', 'Monthly'].includes(l.Billing1);
  const v = await formModal({ title: 'EDIT LINE', intro: pk ? 'Package lines keep the official rate: only the quantity changes.' : null, fields: [
    pk ? null : { name: 'Description1', label: 'Description', value: l.Description1, full: true }, { name: 'Qty1', label: 'Quantity', type: 'money', required: true, value: l.Qty1 },
    pk ? null : { name: 'Rate1', label: 'Rate', type: 'money', value: l.Rate1 }], onSubmit: (x) => post('proposals', 'update_line', { id: l.PLIid1, ...x }) });
  if (v) { toast('SAVED'); reopen(); }
}

async function printProposal(id) {
  const p = await get('proposals', 'print', { id });
  const doc = proposalDoc(p);
  modal({ title: `PRINT PREVIEW // PRO-${p.PROid1}`, wide: true, body: doc, footer: [h('button', { class: 'primary', on: { click: () => printDoc(doc) } }, 'PRINT →')] });
}

async function packages(x) {
  const rows = await get('services', 'list');
  const manage = app.can('cgo.services.manage');
  const reload = () => { x.replaceChildren(); packages(x); };
  if (manage) x.append(h('div', { class: 'row no-print' }, h('button', { class: 'sm primary', on: { click: async () => {
    const v = await formModal({ title: 'NEW PACKAGE', fields: [{ name: 'Code1', label: 'Code (P07…)', required: true }, { name: 'Name1', label: 'Name', required: true, full: true }, { name: 'Setup1', label: 'Setup', type: 'money', required: true },
      { name: 'Monthly1', label: 'Monthly', type: 'money', required: true }, { name: 'Division1', label: 'Lead division', type: 'select', required: true, options: ['SEARCH', 'DIGMKT', 'BIZSYS', 'SOFTWARE', 'INTSYS', 'TECHSUP'] }],
    onSubmit: (y) => post('services', 'create', y) });
    if (v) { toast('PACKAGE ADDED'); reload(); }
  } } }, 'NEW PACKAGE →')));
  x.append(simpleTable([{ label: 'PACKAGE', render: (s) => h('span', {}, h('span', { class: 'chip ink' }, s.Code1), ' ', s.Name1) }, { key: 'Division1', label: 'DIVISION' },
    { label: 'SETUP', num: true, render: (s) => (s.Code1 === CUSTOM ? 'PER CLIENT' : money(s.Setup1)) }, { label: '50% DEPOSIT', num: true, render: (s) => (s.Code1 === CUSTOM ? '—' : money(s.Deposit1)) }, { label: 'MONTHLY', num: true, render: (s) => (s.Code1 === CUSTOM ? 'PER CLIENT' : money(s.Monthly1)) },
    { label: 'ACTIVE', render: (s) => (Number(s.Active1) ? chip('Active') : chip('Inactive')) }, { key: 'proposals', label: 'PROPOSALS', num: true }, { key: 'live', label: 'LIVE CONTRACTS', num: true },
    manage ? { label: '', render: (s) => s.Code1 === CUSTOM ? h('span', { class: 'small muted' }, 'TYPED ON EACH LEAD / PROPOSAL') : h('button', { class: 'sm', on: { click: async () => {
      const v = await formModal({ title: `EDIT ${s.Code1}`, intro: 'A price change never changes an existing proposal (each line keeps its own rate).', fields: [{ name: 'Name1', label: 'Name', required: true, value: s.Name1, full: true },
        { name: 'Setup1', label: 'Setup', type: 'money', required: true, value: s.Setup1 }, { name: 'Monthly1', label: 'Monthly', type: 'money', required: true, value: s.Monthly1 },
        { name: 'Active1', label: 'Active (offered in new proposals)', type: 'checkbox', value: s.Active1 }, { name: 'Note1', label: 'Reason for a price change (audit log)', type: 'textarea' }],
      onSubmit: (y) => post('services', 'update', { id: s.SRVid1, ...y, Note1: y.Note1 || null }) });
      if (v) { toast('SAVED'); reload(); }
    } } }, 'EDIT →') } : null].filter(Boolean), rows));
  x.append(h('p', { class: 'small muted' }, 'Always show the package name next to its code: some client forms number the packages differently. P06 client commission systems are COO delivery work, separate from the internal Growth Partnership program.'));
}
