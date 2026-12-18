// CGO 05 // GROWTH PARTNERSHIP: registration (Partner ID, type, sponsor for Co-Growth Partners, partner-is-client),
// VERIFY (CGO) -> Active after onboarding, referral attribution per deal, printable partner statement from the CFO
// commissions (amounts only after CFO approval). P06 client commission systems are separate (COO delivery).
import { h, fmt, chip, kv, pageHead, dataTable, drawer, formModal, toast, simpleTable, modal, printDoc, put } from '../../shared/ui/ui.js';
import { app, get, post, download, upload } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { partnerTree } from '../../shared/ui/tree.js';
import { withReason, act, money, flag, banner, PTR_TYPES, PTR_STATUSES, CLAIMS_HINT } from './lib.js';

const MOVE_LABEL = { Verified: 'VERIFY →', Active: 'ACTIVATE →', Inactive: 'DEACTIVATE →' };
// Term state of the Growth Partner Program (Manual v1.7 sec 4): computed by the server, never stored.
const TERM_FLAG = { active: 'G', grace: 'A', terminated: 'R', none: 'A' };
export const termChip = (state, tier) => (tier === 'Unlimited' ? flag('G', 'UNLIMITED') : state === 'none' || !state ? h('span', { class: 'chip grey' }, 'NO PLAN') : flag(TERM_FLAG[state], state.toUpperCase()));
const TERM_FILTER = [{ value: 'expiring', label: 'EXPIRING ≤ 7 DAYS' }, { value: 'grace', label: 'IN GRACE' }, { value: 'terminated', label: 'TERMINATED' }];

export async function partners(el, params) {
  const manage = app.can('cgo.partners.manage');
  el.append(pageHead('CGO // 05 // GROWTH PARTNERSHIP', 'Growth', 'partners', [h('button', { on: { click: () => showTree() } }, 'MAIN ACCOUNT TREE →'), manage ? h('button', { class: 'primary', on: { click: () => register() } }, 'REGISTER PARTNER →') : null]));
  el.append(h('p', { class: 'small muted' }, 'Outright: 10% of the qualifying 50% setup deposit. Uni-Level: 5% of the direct Co-Growth Partner’s Outright. The CFO system calculates and approves every commission; this desk never promises an amount. ' + CLAIMS_HINT + '.'));
  el.append(h('p', { class: 'small muted' }, 'TERM: Basic = 3 months from activation, +3 months per Qualified Client (7-day grace). Standard = US$100: first payment +27 months, each renewal +2 years stacked, +3 months per Qualified Client (30-day grace). After grace the partner is TERMINATED: no commission, Pending commissions forfeited, Co-Growth Partners roll up.'));
  const counts = h('div', { class: 'row', style: { gap: '6px', flexWrap: 'wrap' } });
  el.append(counts);
  el.append(dataTable({
    columns: [{ key: 'Code1', label: 'PARTNER ID', mono: true, sort: 'code' }, { key: 'Name1', label: 'NAME', sort: 'name' }, { key: 'Type1', label: 'TYPE', sort: 'type' }, { label: 'STATUS', sort: 'status', render: (p) => chip(p.Status1) },
      { label: 'TIER', render: (p) => p.Tier1 || '—' }, { label: 'TERM', render: (p) => termChip(p.term, p.Tier1) }, { label: 'EXPIRES', render: (p) => (p.Tier1 === 'Unlimited' ? 'NEVER' : fmt.date(p.Expires1)) },
      { label: 'ID', render: (p) => chip(p.Kyc1 === 'None' ? null : p.Kyc1) }, { label: 'PORTAL', render: (p) => (Number(p.portal) ? chip('Active') : '—') },
      { key: 'SponsorCode', label: 'SPONSOR' }, { key: 'ClientCompany', label: 'ALSO A CLIENT' }, { key: 'referrals', label: 'REFERRALS', num: true, sort: 'referrals' }, { key: 'won', label: 'WON', num: true }],
    filters: [{ name: 'Status1', label: 'STATUS', options: PTR_STATUSES }, { name: 'Type1', label: 'TYPE', options: PTR_TYPES }, { name: 'term', label: 'TERM', options: TERM_FILTER },
      { name: 'kyc', label: 'ID CHECK', options: [{ value: 'Submitted', label: 'WAITING FOR REVIEW' }] }],
    sort: 'code', load: async (p) => { const r = await get('partners', 'list', p); const c = r.counts || {};
      counts.replaceChildren(...[Number(c.kyc) ? flag('A', `${c.kyc} ID CHECK${Number(c.kyc) > 1 ? 'S' : ''} WAITING`) : null, Number(c.expiring) ? flag('A', `${c.expiring} EXPIRING ≤ 7 DAYS`) : null,
        Number(c.grace) ? flag('R', `${c.grace} IN GRACE`) : null].filter(Boolean)); return r; }, onRow: (p) => openPartner(p.PTRid1),
  }));
  if (params[0]) openPartner(Number(params[0]));
}

export const MAIN_CODE = 'KAM-PTR-000';
const isMain = (p) => p && p.Code1 === MAIN_CODE;

// VIEW TREE (kt_refferal style): the partner (or KAM's main account) at the TOP, then L1, L2 ... below.
async function showTree(id) {
  let t;
  try { t = (await get('partners', 'tree', id ? { id } : {})).tree; } catch (e) { toast(e.message, 'err'); return; }
  modal({ title: `${isMain(t) ? 'KAM TEAM MAIN ACCOUNT' : t.code} // TREE`, wide: true, body: h('div', {},
    h('p', { class: 'small muted' }, `${t.below} partner${t.below === 1 ? '' : 's'} below ${t.code}. Growth Partners sit directly under the main account (KAM-PTR-000); Co-Growth Partners sit under the partner whose number they typed. Click "N below" to open a branch; click a box to open the partner. Dashed = not Active.`),
    partnerTree(t, { onPick: (n) => { if (!n.main) { document.querySelector('.scrim.top')?.click(); openPartner(n.id); } } })) });
}

async function partnerFields(p = {}) {
  // Any Verified or Active partner can sponsor a Co-Growth Partner (any depth). The main account is the default, not a choice.
  const sponsors = (await get('partners', 'list', { per: 500 })).rows.filter((x) => ['Verified', 'Active'].includes(x.Status1) && x.PTRid1 !== p.PTRid1 && !isMain(x));
  const cl = app.can('cgo.clients.view') ? (await get('clients', 'list', { per: 500, sort: 'company' })).rows : [];
  return [
    { name: 'Name1', label: 'Partner name', required: true, value: p.Name1, full: true }, { name: 'Type1', label: 'Type', type: 'select', required: true, options: PTR_TYPES, value: p.Type1 || 'Growth Partner' },
    { name: 'ParentPTRid1', label: 'Sponsor (Co-Growth Partners only; empty = under KAM main account)', type: 'select', options: sponsors.map((s) => ({ value: s.PTRid1, label: `${s.Code1} ${s.Name1}` })), value: p.ParentPTRid1 },
    { name: 'CLIid1', label: 'Partner is also our client', type: 'select', options: cl.map((c) => ({ value: c.CLIid1, label: `${c.Code1} ${c.Company1}` })), value: p.CLIid1, hint: 'ITS OWN CLIENT RECORD CAN NEVER BE ATTRIBUTED TO IT' },
    { name: 'Contact1', label: 'Contact person', value: p.Contact1 }, { name: 'Email1', label: 'Email', type: 'email', value: p.Email1 }, { name: 'Phone1', label: 'Phone', value: p.Phone1 },
  ];
}
const clean = (v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === '' ? null : x]));

async function register() {
  const v = await formModal({ title: 'REGISTER PARTNER', wide: true, intro: 'The Partner ID (referral code) is assigned on save. The partner starts Pending until the CGO verifies it.', fields: await partnerFields(), onSubmit: (x) => post('partners', 'create', clean(x)) });
  if (v) { toast(v.message || 'REGISTERED'); location.hash = '#/partners/' + v.PTRid1; }
}

/** A partner manager uploads the ID the partner sent by email or in person (first time or after a rejection). */
function kycUploadRow(p, after) {
  const input = h('input', { type: 'file', accept: '.pdf,.png,.jpg,.jpeg', 'aria-label': 'Government ID file' });
  const btn = h('button', { class: 'sm primary', on: { click: async () => {
    if (!input.files[0]) { toast('CHOOSE THE FILE FIRST', 'warn'); return; }
    btn.disabled = true;
    try { const r = await upload('partners', 'kyc_upload', { id: p.PTRid1 }, input.files[0]); toast(r.message || 'UPLOADED'); after(); } catch (e) { toast(e.message, 'err'); } finally { btn.disabled = false; }
  } } }, p.Kyc1 === 'Rejected' ? 'UPLOAD THE NEW ID →' : 'UPLOAD ID FOR THE PARTNER →');
  return h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap', margin: '8px 0' } }, input, btn);
}

export async function openPartner(id) {
  let p;
  try { p = await get('partners', 'get', { id }); } catch (e) { toast(e.message, 'err'); return; }
  const reopen = () => { d.close(); openPartner(id); };
  const manage = app.can('cgo.partners.manage') && !isMain(p);
  const actions = isMain(p) ? [h('button', { class: 'sm primary', on: { click: () => { d.close(); showTree(); } } }, 'VIEW TREE →')] : [
    h('button', { class: 'sm', on: { click: () => showTree(p.PTRid1) } }, 'VIEW TREE →'),
    manage ? h('button', { class: 'sm', on: { click: async () => { const v = await formModal({ title: `EDIT ${p.Code1}`, wide: true, fields: await partnerFields(p), onSubmit: (x) => post('partners', 'update', { id: p.PTRid1, ...clean(x) }) }); if (v) { toast('SAVED'); reopen(); } } } }, 'EDIT →') : null,
    ...p.moves.map((s) => h('button', { class: 'sm' + (s === 'Inactive' ? '' : ' primary'), on: { click: () => (s === 'Inactive'
      ? withReason(`DEACTIVATE ${p.Code1}`, 'partners', 'status', { id: p.PTRid1, Status1: s }, { danger: true, after: reopen })
      : act('partners', 'status', { id: p.PTRid1, Status1: s }, s.toUpperCase(), reopen)) } }, p.Status1 === 'Inactive' && s === 'Active' ? 'REACTIVATE →' : MOVE_LABEL[s])),
    h('button', { class: 'sm', on: { click: () => printStatement(p.PTRid1) } }, 'PRINT STATEMENT →'),
    manage && !p.PortalUid1 && p.portalTask !== 'Open' && ['Verified', 'Active'].includes(p.Status1)
      ? h('button', { class: 'sm', on: { click: () => act('partners', 'portal_request', { id: p.PTRid1 }, 'REQUESTED', reopen) } }, 'REQUEST PARTNER PORTAL ACCESS →') : null,
    p.canUnlimited ? h('button', { class: 'sm', on: { click: () => withReason(`UNLIMITED TIER // ${p.Code1}`, 'partners', 'tier_unlimited', { id: p.PTRid1 }, { label: 'Why (KAM staff partner account)', confirmLabel: 'SET UNLIMITED →', after: reopen }) } }, 'SET UNLIMITED (STAFF) →') : null,
  ];
  const t = p.term;
  const kycDecide = (Decision1) => (Decision1 === 'Approved'
    ? act('partners', 'kyc_decide', { id: p.PTRid1, Decision1 }, 'ID APPROVED', reopen)
    : withReason(`REJECT ID // ${p.Code1}`, 'partners', 'kyc_decide', { id: p.PTRid1, Decision1 }, { label: 'Tell the partner why (shown in the Partner portal)', danger: true, confirmLabel: 'REJECT →', after: reopen }));
  const st = p.statement;
  const d = drawer({
    title: `${p.Code1} // ${p.Name1}`, subtitle: isMain(p) ? 'KAM TEAM INTERNAL MAIN ACCOUNT · TOP OF THE TREE' : `${p.Type1} · ${p.Status1}`, actions,
    tabs: [
      { id: 'ov', label: 'OVERVIEW', render: (x) => put(x, isMain(p) ? banner('KAM TEAM\'S INTERNAL MAIN ACCOUNT // TOP OF THE PARTNER TREE. NEW PARTNERS WITH NO SPONSOR NUMBER JOIN HERE. IT HAS NO LOGIN, NEVER EARNS (NO UNI-LEVEL FROM ITS DIRECT PARTNERS) AND CANNOT BE EDITED OR DEACTIVATED.', 'warn') : null, p.ClientCompany ? banner(`ALSO OUR CLIENT ${p.ClientCode} ${p.ClientCompany} // SELF-REFERRALS ARE BLOCKED`, 'warn') : null,
        kv([['PARTNER ID / REFERRAL CODE', p.Code1], ['TYPE', p.Type1], ['STATUS', chip(p.Status1)], ['TIER / TERM', h('span', {}, (p.Tier1 || 'NO PLAN') + ' ', termChip(t.state, t.tier))], ['SPONSOR', p.SponsorCode ? `${p.SponsorCode} ${p.SponsorName}` : null], ['CONTACT', p.Contact1], ['EMAIL', p.Email1], ['PHONE', p.Phone1],
          ['VERIFIED', fmt.date(p.Verified1)], ['REGISTERED', `${fmt.date(p.PTRdate1)} by ${p.CreatedBy}`], ['CO-GROWTH PARTNERS', p.coGrowth.map((c) => c.Code1).join(', ') || null]])) },
      { id: 'term', label: 'TERM · PLAN', render: (x) => put(x,
        t.notice ? banner('▲ ' + t.notice.title.toUpperCase() + ' // ' + t.notice.body, t.notice.kind === 'grace' ? 'red' : 'warn') : null,
        t.state === 'terminated' ? banner('■ TERMINATED // NO COMMISSION OR QUALIFIED CLIENT EXTENSION. A STANDARD PAYMENT (US$' + t.planFee + ') STARTS A NEW TERM.', 'red') : null,
        kv([['TIER', t.tier || 'NO PLAN (STARTS BASIC WHEN ACTIVATED)'], ['STATE', termChip(t.state, t.tier)], ['ACTIVATED', fmt.dt(t.activated)], ['EXPIRES', t.tier === 'Unlimited' ? 'NEVER' : fmt.dt(t.expires)],
          ['DAYS LEFT', t.daysLeft ?? null], ['GRACE ENDS', t.graceEnds ? `${fmt.dt(t.graceEnds)} (${t.graceDays} days)` : null], ['PORTAL LOGIN', p.PortalUid1 ? 'LINKED' : p.portalTask ? 'REQUEST ' + p.portalTask.toUpperCase() : 'NONE']]),
        h('h4', {}, 'TERM LEDGER'),
        simpleTable([{ label: 'DATE', render: (r) => fmt.dt(r.PTMdate1) }, { key: 'Kind1', label: 'KIND' }, { label: 'TIER', render: (r) => r.Tier1 || '—' }, { label: 'STATUS', render: (r) => chip(r.Status1) },
          { label: 'BEFORE', render: (r) => fmt.date(r.Before1) }, { label: 'AFTER', render: (r) => fmt.date(r.After1) }, { label: 'AMOUNT', num: true, render: (r) => (Number(r.Amount1) ? money(r.Amount1) : '—') },
          { label: 'NOTE', render: (r) => [r.Note1, r.Reference1 ? 'REF ' + r.Reference1 : null, r.ApprovedBy ? 'BY ' + r.ApprovedBy : null].filter(Boolean).join(' · ') }], p.ledger, { empty: 'NO TERM YET' }),
        h('p', { class: 'small muted' }, 'Standard plan payments are sent from the Partner portal and verified by Finance (CFO 03 // PAYMENTS → PARTNER PLANS). Qualified Clients are added automatically when the referred client\'s Setup Deposit is recorded as paid.')) },
      { id: 'kyc', label: 'ID CHECK', render: (x) => put(x,
        kv([['STATUS', chip(p.Kyc1)], ['DECIDED', p.KycDate1 ? `${fmt.dt(p.KycDate1)} by ${p.KycBy}` : null]]),
        p.Kyc1 === 'Submitted' && app.can('cgo.partners.verify') ? h('div', { class: 'row' }, h('button', { class: 'primary sm', on: { click: () => kycDecide('Approved') } }, 'APPROVE ID →'),
          h('button', { class: 'sm danger', on: { click: () => kycDecide('Rejected') } }, 'REJECT →')) : null,
        p.Kyc1 === 'Rejected' ? banner('ID REJECTED // WAITING FOR A NEW ID FROM THE PARTNER (PARTNER PORTAL → VERIFY ID). IF THEY SENT IT BY EMAIL, UPLOAD IT BELOW.', 'red') : null,
        ['None', 'Rejected'].includes(p.Kyc1) && (manage || app.can('cgo.partners.verify')) ? kycUploadRow(p, reopen) : null,
        p.kycFiles.length ? simpleTable([{ key: 'Name1', label: 'FILE' }, { label: 'UPLOADED', render: (f) => fmt.dt(f.FILdate1) },
          { label: 'RESULT', render: (f) => (f.State1 === 'Replaced' ? h('span', { class: 'chip grey' }, 'REPLACED') : chip(f.State1)) },
          { label: '', render: (f) => h('button', { class: 'sm', on: { click: () => download('common', f.FILid1) } }, 'VIEW →') }], p.kycFiles) : h('p', { class: 'small muted' }, 'NO ID UPLOADED YET'),
        (p.kycRejections || []).length ? [h('h4', {}, `EARLIER REJECTIONS (${p.kycRejections.length})`), simpleTable([{ label: 'DATE', render: (r) => fmt.dt(r.at) }, { key: 'why', label: 'REASON GIVEN' }], p.kycRejections)] : null,
        h('p', { class: 'small muted' }, 'The partner uploads a government ID in the Partner portal (Restricted file; only CGO partner managers can open it). Check that the name matches the partner record and the ID is valid. Payouts stay blocked until the ID is approved. Every view is audited.')) },
      { id: 'pay', label: `PAYOUTS (${p.payouts.length})`, render: (x) => x.append(simpleTable([{ label: 'REQUESTED', render: (r) => fmt.dt(r.POUdate1) }, { label: 'GROSS', num: true, render: (r) => money(r.Gross1) },
        { label: 'NET', num: true, render: (r) => (r.Status1 === 'Paid' ? money(r.Net1) : '—') }, { key: 'Method1', label: 'METHOD' }, { label: 'STATUS', render: (r) => chip(r.Status1) }, { label: 'PAID', render: (r) => fmt.dt(r.PaidOn1) }],
        p.payouts, { empty: 'NO PAYOUT REQUESTS' }), h('p', { class: 'small muted' }, 'Finance pays withdrawals in CFO 06 // COMMISSIONS → PAYOUTS.')) },
      { id: 'ref', label: `REFERRALS (${p.referrals.length})`, render: (x) => x.append(h('p', { class: 'small muted' }, 'Valid only if the partner is Active, the deal has a referral date, it closes within the attribution window, there is no earlier CRM record for the client in 12 months, and it is not the partner’s own client record.'),
        simpleTable([{ label: 'DEAL', render: (r) => h('span', { class: 'mono' }, 'DEAL-' + r.DEALid1) }, { key: 'Company1', label: 'CLIENT' }, { label: 'STAGE', render: (r) => chip(r.Stage1) }, { label: 'REFERRED', render: (r) => fmt.date(r.Referred1) },
          { label: 'ATTRIBUTION', render: (r) => h('details', {}, h('summary', {}, flag(r.valid ? 'G' : 'R', r.label)), h('ul', { class: 'small' }, r.rules.map((u) => h('li', {}, (u.ok ? '● ' : '■ ') + u.rule + ' — ' + u.detail)))) }],
        p.referrals, { empty: 'NO REFERRALS YET', onRow: app.can('cgo.pipeline.view') ? (r) => { d.close(); location.hash = '#/pipeline/' + r.DEALid1; } : null })) },
      { id: 'stmt', label: 'STATEMENT', render: (x) => x.append(h('div', { class: 'grid g3' },
        h('div', { class: 'card stat' }, h('div', { class: 'big' }, money(st.totals.approved)), h('div', { class: 'caption mono' }, 'APPROVED BY THE CFO')),
        h('div', { class: 'card stat' }, h('div', { class: 'big' }, money(st.totals.paid)), h('div', { class: 'caption mono' }, 'PAID')),
        h('div', { class: 'card stat' }, h('div', { class: 'big' }, String(st.totals.pending)), h('div', { class: 'caption mono' }, 'AWAITING CFO APPROVAL'))), stmtTable(st.rows)) },
      { id: 'rec', label: 'NOTES · FILES · HISTORY', render: (x) => x.append(recordPanels('cgo_partners_tb1:' + p.PTRid1, { canEdit: manage, kinds: ['Contract', 'NDA', 'Government ID', 'Evidence', 'Other'], hint: CLAIMS_HINT + ' // NEVER WRITE PASSWORDS OR KEYS HERE' })) },
    ],
  });
}

function stmtTable(rows) {
  return simpleTable([{ label: 'DATE', render: (r) => fmt.date(r.COMdate1) }, { key: 'Type1', label: 'TYPE' }, { key: 'Company1', label: 'CLIENT' }, { key: 'InvoiceNo', label: 'DEPOSIT INVOICE', mono: true },
    { label: 'STATUS', render: (r) => chip(r.Status1) }, { key: 'PayAs1', label: 'PAID AS' }, { label: 'AMOUNT', num: true, render: (r) => (r.Amount1 === null ? h('span', { class: 'small muted' }, 'AFTER CFO APPROVAL') : money(r.Amount1)) },
    { label: 'PAID ON', render: (r) => fmt.date(r.PaidOn1) }], rows, { empty: 'NO COMMISSIONS YET' });
}

async function printStatement(id) {
  const s = await get('partners', 'statement', { id });
  const p = s.partner;
  const doc = h('article', { class: 'doc' },
    h('div', { class: 'meta' }, `KAM TEAM // GROWTH PARTNERSHIP STATEMENT // ${p.Code1} // PRINTED ${s.printed}`),
    h('h1', {}, p.Name1), h('div', { class: 'meta' }, `${p.Type1} · ${p.Status1}${p.SponsorCode ? ' · SPONSOR ' + p.SponsorCode : ''}`),
    h('h2', {}, 'Commissions'),
    h('table', {}, h('thead', {}, h('tr', {}, ['Date', 'Type', 'Client', 'Status', 'Paid as', 'Amount'].map((t, i) => h('th', { class: i === 5 ? 'num' : '' }, t)))),
      h('tbody', {}, s.rows.map((r) => h('tr', {}, h('td', {}, fmt.date(r.COMdate1)), h('td', {}, r.Type1), h('td', {}, r.Company1), h('td', {}, r.Status1), h('td', {}, r.PayAs1), h('td', { class: 'num' }, r.Amount1 === null ? 'After CFO approval' : money(r.Amount1)))),
        h('tr', { class: 'total' }, h('td', { colspan: 5 }, 'Approved by the CFO'), h('td', { class: 'num' }, money(s.totals.approved))), h('tr', {}, h('td', { colspan: 5 }, 'Paid'), h('td', { class: 'num' }, money(s.totals.paid))))),
    h('div', { class: 'legal' }, 'Outright: 10% of the qualifying 50% setup deposit. Uni-Level: 5% of the direct Co-Growth Partner’s Outright. Commissions apply to setup deposits only, never to monthly fees, and are payable only after the client’s deposit is verified and the CFO approves. SDT is paid only to partners who are also clients (1 SDT = US$1), never both cash and SDT for the same line. No earnings are promised or guaranteed.'));
  modal({ title: `PRINT PREVIEW // ${p.Code1}`, wide: true, body: doc, footer: [h('button', { class: 'primary', on: { click: () => printDoc(doc) } }, 'PRINT →')] });
}
