// CFO 04 // COMMISSIONS & SDT: generated when a setup deposit is verified (Marketing Allocation, Outright, Uni-Level,
// Staff). Pending -> CHECK (deposit paid + attribution valid) -> Eligible -> APPROVE (the CFO; never the preparer or the
// payee) -> PAY (cash) or ISSUE SDT (partners who are also clients) -> Paid. Marketing Allocation is a budget allocation,
// never paid out. Printable partner statement.
import { h, fmt, chip, card, kv, pageHead, tabset, dataTable, drawer, formModal, toast, simpleTable, modal, printDoc, checklist, stat, put } from '../../shared/ui/ui.js';
import { app, get, post } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { act, withReason, money, flag, banner, COM_TYPES, COM_STATUSES, todayIso } from './lib.js';

export async function commissions(el, params) {
  el.append(pageHead('CFO // 04 // COMMISSIONS & SDT', 'Commissions', 'and SDT', []));
  const sum = h('div');
  el.append(tabset([
    { id: 'list', label: 'COMMISSIONS', render: (x) => x.append(sum, dataTable({
      columns: [{ label: 'COM', render: (c) => h('span', { class: 'mono' }, 'COM-' + c.COMid1) }, { label: 'DATE', sort: 'date', render: (c) => fmt.date(c.COMdate1) }, { key: 'Type1', label: 'TYPE', sort: 'type' },
        { key: 'InvoiceNo', label: 'INVOICE', mono: true }, { key: 'Company1', label: 'CLIENT' }, { label: 'PAYEE', sort: 'partner', render: (c) => (c.PartnerCode ? `${c.PartnerCode} ${c.PartnerName}` : c.RefClientCode ? `${c.RefClientCode} ${c.RefClientName}` : c.PayeeName || (c.Type1 === 'Marketing Allocation' ? 'MARKETING BUDGET' : '—')) },
        { label: 'AMOUNT', num: true, sort: 'amount', render: (c) => money(c.Amount1) }, { key: 'PayAs1', label: 'PAY AS' }, { label: 'STATUS', sort: 'status', render: (c) => chip(c.Status1) }],
      filters: [{ name: 'Status1', label: 'STATUS', options: COM_STATUSES }, { name: 'Type1', label: 'TYPE', options: [{ value: 'payouts', label: 'PAYOUTS ONLY (NO ALLOCATION)' }, ...COM_TYPES] }],
      sort: '-date', load: async (p) => { const r = await get('commissions', 'list', p); sum.replaceChildren(summary(r.summary || [])); return r; },
      onRow: (c) => openCommission(c.COMid1),
    })) },
    { id: 'partners', label: 'PARTNER STATEMENTS', render: partners },
    { id: 'payouts', label: 'PAYOUTS', render: payouts },
  ]));
  if (params[0] && /^\d+$/.test(params[0])) openCommission(Number(params[0]));
}

function summary(rows) {
  const by = (st) => rows.filter((r) => r.Status1 === st && r.Type1 !== 'Marketing Allocation');
  const n = (list) => list.reduce((a, r) => a + Number(r.n), 0);
  return h('div', { class: 'grid g5' }, ['Pending', 'Eligible', 'Approved', 'Paid'].map((st) => stat(n(by(st)), st.toUpperCase() + ' PAYOUTS', { key: st === 'Eligible' && n(by(st)) > 0 })),
    stat(n(rows.filter((r) => r.Type1 === 'Marketing Allocation')), 'MARKETING ALLOCATIONS'));
}

async function partners(x) {
  const rows = await get('commissions', 'partners');
  x.append(simpleTable([{ key: 'Code1', label: 'PARTNER', mono: true }, { key: 'Name1', label: 'NAME' }, { key: 'Type1', label: 'TYPE' }, { label: 'STATUS', render: (p) => chip(p.Status1) },
    { label: 'CLIENT TOO', render: (p) => (Number(p.isClient) ? flag('A', 'SDT ONLY') : 'NO') }, { key: 'n', label: 'COMMISSIONS', num: true }, { label: 'PENDING', num: true, render: (p) => money(p.pending) },
    { label: 'APPROVED', num: true, render: (p) => money(p.approved) }, { label: 'PAID', num: true, render: (p) => money(p.paid) }],
  rows, { onRow: (p) => printStatement(p.PTRid1), empty: 'NO PARTNERS' }));
}

export async function openCommission(id) {
  let c;
  try { c = await get('commissions', 'get', { id }); } catch (e) { toast(e.message, 'err'); return; }
  const reopen = () => { d.close(); openCommission(id); };
  const alloc = c.Type1 === 'Marketing Allocation';
  const actions = [
    c.can.check ? h('button', { class: 'sm primary', on: { click: () => act('commissions', 'check', { id: c.COMid1 }, 'CHECKED', reopen) } }, 'CHECK ELIGIBILITY →') : null,
    c.can.approve ? h('button', { class: 'sm primary', on: { click: () => act('commissions', 'approve', { id: c.COMid1 }, 'APPROVED', reopen) } }, 'APPROVE →') : null,
    c.can.pay ? h('button', { class: 'sm primary', on: { click: () => payOut(c, 'pay', reopen) } }, 'MARK PAID (CASH) →') : null,
    c.can.sdt ? h('button', { class: 'sm primary', on: { click: () => payOut(c, 'issue_sdt', reopen) } }, 'ISSUE AS SDT →') : null,
    c.can.reject ? h('button', { class: 'sm', on: { click: () => withReason(`REJECT COM-${c.COMid1}`, 'commissions', 'reject', { id: c.COMid1 }, { danger: true, confirmLabel: 'REJECT →', after: reopen }) } }, 'REJECT →') : null,
    c.PTRid1 ? h('button', { class: 'sm', on: { click: () => printStatement(c.PTRid1) } }, 'PARTNER STATEMENT →') : null,
  ];
  const e = c.eligibility;
  const d = drawer({
    title: `COM-${c.COMid1} // ${c.Type1}`, subtitle: `${c.Status1} · ${money(c.Amount1)} · ${c.Company1}`, actions,
    tabs: [
      { id: 'ov', label: 'COMMISSION', render: (x) => put(x, alloc ? banner('MARKETING ALLOCATION // A BUDGET ALLOCATION FROM THE VERIFIED DEPOSIT, NEVER PAID OUT TO A PERSON', '') : null,
        c.Type1 === 'Client Referral' ? banner(`SERVICE DISCOUNT TOKENS FOR ${c.RefClientCode} ${c.RefClientName}, WHOSE CODE BROUGHT THIS NEW CLIENT // NEVER CASH // SPENT ONLY ON THE SETUP INVOICES OF ANOTHER PACKAGE`, '') : c.PayAs1 === 'SDT' ? banner('THIS PARTNER IS ALSO A CLIENT // PAID AS SDT (SERVICE DISCOUNT TOKENS) ONLY, NEVER CASH', 'warn') : null,
        c.Status1 === 'Rejected' ? banner(String(c.Reason1 || 'REJECTED'), 'red') : null,
        kv([['TYPE', c.Type1], ['AMOUNT', money(c.Amount1)], ['PAY AS', c.PayAs1], ['STATUS', chip(c.Status1)], ['RULE', c.Reason1], ['INVOICE', h('a', { href: '#/billing/' + c.INVid1 }, `${c.InvoiceNo} (${c.InvoiceType}, ${c.InvoiceStatus})`)],
          ['VERIFIED DEPOSIT', money(c.Deposit)], ['CONTRACT', c.ContractNo], ['CLIENT', c.Company1], ['PARTNER', c.PartnerCode ? `${c.PartnerCode} ${c.PartnerName} (${c.PartnerType}, ${c.PartnerStatus})` : null],
          ['REFERRED BY CLIENT', c.RefClientCode ? `${c.RefClientCode} ${c.RefClientName}` : null],
          ['PAYEE (STAFF)', c.PayeeName], ['PREPARED BY', c.CreatedBy], ['APPROVED BY', c.ApprovedBy], ['PAID ON', fmt.date(c.PaidOn1)]]),
        e ? card('ELIGIBILITY', h('div', {}, e.ok ? flag('G', 'ELIGIBLE') : flag('R', 'NOT ELIGIBLE YET'), e.why && e.why.length ? h('ul', {}, e.why.map((w) => h('li', {}, w))) : null,
          e.attribution ? h('div', {}, h('h3', {}, e.attribution.label), checklist(e.attribution.rules.map((r) => ({ label: r.rule, ok: r.ok, detail: r.detail })))) : null)) : null,
        c.sdt ? card(c.RefClientCode ? 'REFERRING CLIENT SDT BALANCE' : 'PARTNER-CLIENT SDT BALANCE', kv([['ISSUED', money(c.sdt.issued)], ['REDEEMED', money(c.sdt.redeemed)], ['AVAILABLE', money(c.sdt.balance)]])) : null) },
      { id: 'rec', label: 'FILES · NOTES · HISTORY', render: (x) => x.append(recordPanels('cfo_commissions_tb1:' + c.COMid1, { canEdit: app.canAny(['cfo.commissions.prepare', 'cfo.commissions.approve']), kinds: ['Evidence', 'Other'], defaultKind: 'Evidence' })) },
    ],
  });
}

async function payOut(c, action, reopen) {
  const v = await formModal({ title: `${action === 'pay' ? 'MARK PAID (CASH)' : 'ISSUE AS SDT'} // COM-${c.COMid1}`,
    intro: action === 'pay' ? `Pay ${money(c.Amount1)} from the company account, then record the date. Never a card or full account number in notes.` : `Issues ${money(c.Amount1)} of Service Discount Tokens (SDT) to ${c.RefClientCode ? `${c.RefClientCode} ${c.RefClientName}, usable only on the setup invoices of another package` : "the partner-client's balance, redeemable only on that client's invoices"}.`,
    fields: [{ name: 'PaidOn1', label: action === 'pay' ? 'Paid on' : 'Issued on', type: 'date', required: true, value: todayIso() }],
    submitLabel: action === 'pay' ? 'MARK PAID →' : 'ISSUE SDT →', onSubmit: (x) => post('commissions', action, { id: c.COMid1, ...x }) });
  if (v) { toast(v.message || 'SAVED'); reopen(); }
}

/** Printable partner commission statement (Outright + Uni-Level only). */
export async function printStatement(ptrId) {
  let s;
  try { s = await get('commissions', 'statement', { id: ptrId }); } catch (e) { toast(e.message, 'err'); return; }
  const p = s.partner; const t = s.totals;
  const doc = h('article', { class: 'doc' },
    h('div', { class: 'meta' }, `KAM TEAM // GROWTH PARTNERSHIP // COMMISSION STATEMENT // ${p.Code1}`),
    h('h1', {}, p.Name1),
    h('div', { class: 'meta' }, `${p.Type1} · ${p.Status1}${p.SponsorCode ? ' · SPONSOR ' + p.SponsorCode : ''} · STATEMENT DATE ${s.printed}`),
    h('h2', {}, 'Commissions'),
    h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Date'), h('th', {}, 'Type'), h('th', {}, 'Client'), h('th', {}, 'Invoice'), h('th', {}, 'Status'), h('th', { class: 'num' }, 'Amount'))),
      h('tbody', {}, s.rows.map((r) => h('tr', {}, h('td', {}, fmt.date(r.COMdate1)), h('td', {}, r.Type1 + (r.PayAs1 === 'SDT' ? ' (SDT)' : '')), h('td', {}, r.Company1), h('td', {}, r.InvoiceNo),
        h('td', {}, r.Status1 + (r.PaidOn1 ? ' ' + fmt.date(r.PaidOn1) : '')), h('td', { class: 'num' }, money(r.Amount1)))))),
    h('h2', {}, 'Totals'),
    h('table', {}, h('tbody', {}, h('tr', {}, h('td', {}, 'Pending / eligible'), h('td', { class: 'num' }, money(t.pending))), h('tr', {}, h('td', {}, 'Approved, not yet paid'), h('td', { class: 'num' }, money(t.approved))),
      h('tr', {}, h('td', {}, 'Paid in cash'), h('td', { class: 'num' }, money(t.paidCash))), h('tr', {}, h('td', {}, 'Issued as SDT'), h('td', { class: 'num' }, money(t.paidSdt))))),
    s.sdt ? h('div', { class: 'legal' }, `SDT balance: issued ${money(s.sdt.issued)}, redeemed ${money(s.sdt.redeemed)}, available ${money(s.sdt.balance)}. SDT is redeemable only against your own KAM TEAM invoices.`) : null,
    h('div', { class: 'legal' }, 'Commissions are earned only on verified setup deposits from valid, attributed referrals. Earnings are not guaranteed.'));
  modal({ title: `PRINT PREVIEW // ${p.Code1}`, wide: true, body: doc, footer: [h('button', { class: 'primary', on: { click: () => printDoc(doc) } }, 'PRINT →')] });
}

// ---------------- PAYOUTS (Growth Partner withdrawals, Manual v1.7 sec 5) ----------------
async function payouts(x) {
  const d = await get('commissions', 'payouts');
  const w = d.window; const b = d.batch;
  const again = () => payouts(x);
  const pct = Number(b.n) ? Math.round((Number(b.done) / Number(b.n)) * 100) : 100;
  const pay = async (o) => {
    const v = await formModal({ title: `PAY ${o.PartnerCode} // GROSS ${fmt.money(o.Gross1)}`, submitLabel: 'MARK PAID →',
      intro: `Send to: ${o.Method1}${o.Country1 ? ' ' + o.Country1 : ''} · ${o.Hint1 || ''}. Bank transfers: confirm the full account details with the partner directly (only the last 4 digits are stored). Net = gross − fees − tax withheld.`,
      fields: [{ name: 'Fee1', label: 'TRANSACTION FEES (US$)', type: 'money', value: '0.00' }, { name: 'Tax1', label: 'TAX WITHHELD (US$)', type: 'money', value: '0.00' },
        { name: 'Reference1', label: 'PAYMENT REFERENCE (BANK / PAYPAL / TX HASH)', required: true }, { name: 'PaidOn1', label: 'PAID ON', type: 'date', required: true, value: todayIso() }],
      onSubmit: (f) => post('commissions', 'payout_pay', { id: o.POUid1, ...f }) });
    if (v) { toast(v.message || 'PAID'); again(); }
  };
  const to = (o) => `${o.Method1}${o.Country1 ? ' ' + o.Country1 : ''} · ${o.Hint1 || ''}`;
  put(x, h('div', { class: 'grid g3' },
    stat(w.open ? 'OPEN' : 'CLOSED', 'PAYOUT WINDOW', { key: true, sub: w.open ? 'CLOSES AUTOMATICALLY ' + w.nextLabel : 'CLOSED SINCE THE CUTOFF ' + w.lastLabel }),
    stat(`${pct}%`, 'BATCH SORTED', { sub: `${fmt.money(b.doneTotal)} OF ${fmt.money(b.total)} · ${b.done} OF ${b.n} REQUESTS` }),
    stat(fmt.money(w.min), 'MINIMUM PAYOUT (GROSS)')),
  d.canManage ? h('div', { class: 'row' }, w.open
    ? h('button', { class: 'sm', on: { click: () => act('commissions', 'payout_window', { Open1: 0 }, 'CLOSED', again) } }, 'CLOSE PAYOUTS NOW →')
    : h('button', { class: 'sm primary', on: { click: () => act('commissions', 'payout_window', { Open1: 1 }, 'OPEN', again) } }, 'RE-OPEN PAYOUTS →')) : null,
  h('p', { class: 'small muted' }, 'Partners request their whole withdrawable balance (Approved cash Outright + Uni-Level; Basic: Uni-Level only after a new Qualified Client since the last payout). Requests close every Wednesday 11:59 PM US Eastern; pay or reject the batch within 2-3 business days, then RE-OPEN. ID must be verified; Standard partners may withdraw in grace.'),
  simpleTable([{ label: 'REQUESTED', render: (o) => fmt.dt(o.POUdate1) }, { label: 'PARTNER', render: (o) => `${o.PartnerCode} ${o.PartnerName}` }, { label: 'TIER', render: (o) => o.Tier1 || '—' },
    { label: 'LINES', render: (o) => h('details', {}, h('summary', {}, `${o.LineCount} LINE(S)`), h('ul', { class: 'small' }, o.commissions.map((c) => h('li', {}, `${c.Type1} · ${c.Company1} · ${c.InvoiceNo} · ${fmt.money(c.Amount1)}`)))) },
    { label: 'GROSS', num: true, render: (o) => fmt.money(o.Gross1) }, { label: 'NET', num: true, render: (o) => (o.Status1 === 'Paid' ? fmt.money(o.Net1) : '—') },
    { label: 'TO', render: to }, { label: 'STATUS', render: (o) => chip(o.Status1) },
    { label: '', render: (o) => (o.Status1 === 'Requested' && d.canManage ? h('div', { class: 'row' }, h('button', { class: 'sm primary', on: { click: () => pay(o) } }, 'PAY →'),
      h('button', { class: 'sm danger', on: { click: () => withReason(`REJECT PAYOUT // ${o.PartnerCode}`, 'commissions', 'payout_reject', { id: o.POUid1 }, { label: 'Tell the partner why (the amount returns to their balance)', danger: true, after: again }) } }, 'REJECT →'))
      : o.Status1 === 'Paid' ? `PAID ${fmt.date(o.PaidOn1)} · ${o.Reference1} · ${o.PaidBy || ''}` : o.Reason1 || '') }],
  d.rows, { empty: 'NO PAYOUT REQUESTS' }));
}
