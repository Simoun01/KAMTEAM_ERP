// CFO 03 // PAYMENTS & COLLECTIONS: record payments (the Collection Officer, never the invoice creator; method +
// reference only, never card numbers or full account numbers), AR aging with DSO, reminders and promises to pay,
// ESCALATE → (COLLECTION task to the account manager in the CGO system), the partner-client SDT ledger and the
// reconciliation of ended / cancelled contracts. PAYMENT QR: KAM TEAM's receive-money QR codes / payment links that clients
// see on open invoices in Portal 04 (CFO / Finance Manager edit; a client's I'VE PAID notice lands in MY QUEUE).
import { h, fmt, chip, card, kv, pageHead, tabset, dataTable, formModal, toast, simpleTable, stat, chart, PALETTE, modal, checklist, put } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { qrSvg } from '../../shared/ui/qr.js';
import { withReason, money, flag, late, ragFlag, banner, AGING, PAY_METHODS, payText, NO_CARDS, todayIso } from './lib.js';

export async function payments(el, params) {
  el.append(pageHead('CFO // 03 // PAYMENTS & COLLECTIONS', 'Payments', 'and collections', []));
  el.append(tabset([
    { id: 'collections', label: 'COLLECTIONS', render: collections },
    { id: 'list', label: 'PAYMENTS RECEIVED', render: (x) => x.append(dataTable({
      columns: [{ label: 'PAID', sort: 'paid', render: (p) => fmt.date(p.Paid1) }, { key: 'InvoiceNo', label: 'INVOICE', mono: true }, { key: 'Company1', label: 'CLIENT', sort: 'company' }, { key: 'InvoiceType', label: 'TYPE' },
        { label: 'AMOUNT', num: true, sort: 'amount', render: (p) => money(p.Amount1) }, { key: 'Method1', label: 'METHOD', sort: 'method' }, { key: 'Reference1', label: 'REFERENCE' }, { key: 'RecordedBy', label: 'RECORDED BY' }],
      filters: [{ name: 'Method1', label: 'METHOD', options: PAY_METHODS }], sort: '-paid',
      load: (p) => get('payments', 'list', p), onRow: (p) => { location.hash = '#/billing/' + p.INVid1; },
    })) },
    { id: 'reminders', label: 'REMINDERS & PROMISES', render: reminders },
    { id: 'sdt', label: 'SDT LEDGER', render: sdt },
    { id: 'ended', label: 'ENDED CONTRACTS', render: ended },
    { id: 'payqr', label: 'PAYMENT QR', render: payQr },
    { id: 'plans', label: 'PARTNER PLANS', render: partnerPlans },
  ], ['collections', 'list', 'reminders', 'sdt', 'ended', 'payqr'].includes(params[0]) ? params[0] : undefined));
}

async function collections(x) {
  const c = await get('payments', 'collections');
  const mg = app.can('cfo.collections.manage');
  const cv = h('canvas', { height: 110, 'aria-label': 'AR aging trend, 8 weeks' });
  put(x, h('div', { class: 'grid g5' }, ...AGING.map(([k, l]) => stat(money(c.buckets[k]), l, { key: (k === 'd61_90' || k === 'd90') && Number(c.buckets[k]) > 0 }))),
    h('div', { class: 'grid g3' }, stat(money(c.buckets.total), 'AR OUTSTANDING'), stat(c.dso + ' D', 'DSO (90 DAYS)', { sub: `REVENUE 90 D ${money(c.revenue90)}` }), stat(c.promisesDue.length, 'PROMISES DUE ≤ 3 DAYS')),
    card('AGING TREND // 8 WEEKS', cv),
    card('OVERDUE // REMIND → · LOG PROMISE → · ESCALATE →', simpleTable([{ key: 'No1', label: 'INVOICE', mono: true }, { key: 'Company1', label: 'CLIENT' }, { key: 'Type1', label: 'TYPE' },
      { label: 'DUE', render: (i) => fmt.date(i.Due1) }, { label: 'OPEN', num: true, render: (i) => money(i.Open1) }, { label: 'LATE', render: (i) => late(i.daysLate) }, { key: 'AcctName', label: 'ACCOUNT MGR' },
      { label: 'PROMISE', render: (i) => (i.promise ? flag(i.promise.broken ? 'R' : 'A', (i.promise.broken ? 'BROKEN ' : '') + fmt.date(i.promise.Due1)) : '—') }, { label: 'REMINDERS', num: true, render: (i) => i.reminders },
      { label: 'ESCALATED', render: (i) => (i.escalated ? h('span', { class: 'mono small' }, `TSK-${i.escalated.TSKid1} ${i.escalated.Status1}`) : '—') },
      { label: '', render: (i) => (mg ? h('div', { class: 'row' },
        h('button', { class: 'sm', on: { click: (e) => { e.stopPropagation(); reminder(i); } } }, 'REMIND →'),
        !i.escalated ? h('button', { class: 'sm', on: { click: (e) => { e.stopPropagation(); withReason(`ESCALATE ${i.No1}`, 'payments', 'escalate', { INVid1: i.INVid1 }, { label: 'What was tried and what the account manager should do', confirmLabel: 'ESCALATE →' }); } } }, 'ESCALATE →') : null) : '') }],
    c.overdue, { onRow: (i) => { location.hash = '#/billing/' + i.INVid1; }, empty: 'NOTHING OVERDUE' })),
    c.promisesDue.length ? card('PROMISES TO PAY DUE ≤ 3 DAYS', simpleTable([{ key: 'No1', label: 'INVOICE', mono: true }, { key: 'Company1', label: 'CLIENT' }, { label: 'PROMISED', render: (n) => fmt.date(n.Due1) }, { label: 'BALANCE', num: true, render: (n) => money(n.Balance1) }], c.promisesDue)) : null);
  chart(cv, { type: 'bar', data: { labels: c.trend.map((r) => r.asOf.slice(5)), datasets: AGING.map(([k, l], n) => ({ label: l, data: c.trend.map((r) => Number(r[k])), backgroundColor: [PALETTE.green, PALETTE.stone, PALETTE.orange, PALETTE.rust, PALETTE.ink][n] })) },
    options: { plugins: { legend: { position: 'bottom' } }, scales: { x: { stacked: true }, y: { stacked: true } } } });
}

async function reminder(i) {
  const v = await formModal({ title: `REMINDER // ${i.No1}`, intro: 'Log the reminder sent from the company billing mailbox. A promise date makes it a promise to pay (checked daily).',
    fields: [{ name: 'Body1', label: 'What was sent / what the client said', type: 'textarea', required: true }, { name: 'Due1', label: 'Promise-to-pay date (optional)', type: 'date' }],
    submitLabel: 'LOG →', onSubmit: (x) => post('payments', 'reminder', { INVid1: i.INVid1, ...x, Due1: x.Due1 || undefined }) });
  if (v) { toast(v.message || 'LOGGED'); }
}

async function reminders(x) {
  const rows = await get('payments', 'reminders');
  x.append(simpleTable([{ label: 'LOGGED', render: (n) => fmt.dt(n.NOTdate1) }, { key: 'No1', label: 'INVOICE', mono: true }, { key: 'Company1', label: 'CLIENT' }, { label: 'BALANCE', num: true, render: (n) => money(n.Balance1) },
    { label: 'PROMISE', render: (n) => (n.Due1 ? flag(n.Due1 < todayIso() && Number(n.Balance1) > 0 ? 'R' : 'A', fmt.date(n.Due1)) : '—') }, { label: 'NOTE', render: (n) => String(n.Body1).slice(0, 140) }, { key: 'Author', label: 'BY' }],
  rows, { onRow: (n) => { location.hash = '#/billing/' + n.INVid1; }, empty: 'NO REMINDERS LOGGED' }));
}

async function sdt(x) {
  const rows = await get('payments', 'sdt');
  x.append(h('p', { class: 'small muted' }, 'SDT (service discount tokens) are issued from approved commissions of partners who are also clients, and from Client Referrals. They are redeemed only against that client’s own invoices, up to the balance; Client Referral tokens only on the setup invoices of another package.'));
  for (const r of rows) {
    x.append(card(`${r.Code1 ? `${r.Code1} ${r.Name1} // ` : ''}CLIENT ${r.ClientCode} ${r.Company1}`, h('div', { class: 'grid g3' }, stat(money(r.issued), 'ISSUED'), stat(money(r.redeemed), 'REDEEMED'), stat(money(r.balance), 'AVAILABLE', { key: true })),
      simpleTable([{ label: 'DATE', render: (l) => fmt.date(l.Date1) }, { label: 'ENTRY', render: (l) => h('span', { class: 'chip ' + (l.kind === 'ISSUED' ? 'g' : 'ink') }, l.kind) }, { key: 'Ref', label: 'REFERENCE', mono: true },
        { label: 'AMOUNT', num: true, render: (l) => (l.kind === 'ISSUED' ? '+ ' : '− ') + money(l.Amount1) }], r.ledger, { empty: 'NO SDT MOVEMENTS' })));
  }
  if (!rows.length) x.append(h('div', { class: 'empty' }, 'NO CLIENTS WITH SDT'));
}

async function ended(x) {
  const rows = await get('payments', 'ended');
  x.append(h('p', { class: 'small muted' }, 'Before an ended or cancelled account is closed: no open invoices, no unbilled fees, SDT settled, commissions final. RECONCILE → records the check.'),
    simpleTable([{ key: 'No1', label: 'CONTRACT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { label: 'STATUS', render: (c) => chip(c.Status1) }, { label: 'ENDED', render: (c) => fmt.date(c.End1) }, { key: 'EndReason1', label: 'REASON' },
      { label: 'OPEN', num: true, render: (c) => money(c.openTotal) }, { label: 'UNBILLED', num: true, render: (c) => money(c.unbilledTotal) }, { label: 'SDT', num: true, render: (c) => (c.sdtBalance === null ? '—' : money(c.sdtBalance)) },
      { label: '', render: (c) => (c.clear ? ragFlag('G', 'CLEAR') : ragFlag('A', 'ITEMS OPEN')) }, { label: 'RECORDED', render: (c) => (c.recorded ? fmt.dt(c.recorded) : '—') }],
    rows, { onRow: (c) => reconcile(c.CTRid1), empty: 'NO ENDED CONTRACTS' }));
}

async function reconcile(id) {
  let r;
  try { r = await get('payments', 'reconcile', { id }); } catch (e) { toast(e.message, 'err'); return; }
  const c = r.contract;
  const body = h('div', { class: 'stack' },
    r.clear ? banner('● CLEAR TO CLOSE', '') : banner('▲ ITEMS STILL OPEN // RESOLVE OR RECORD WHY', 'warn'),
    checklist([{ label: 'No open invoices', ok: Number(r.openTotal) === 0, detail: money(r.openTotal) }, { label: 'No unbilled fees', ok: Number(r.unbilledTotal) === 0, detail: money(r.unbilledTotal) },
      { label: 'SDT settled', ok: r.sdt === null ? null : Number(r.sdt.balance) === 0, detail: r.sdt ? money(r.sdt.balance) : 'No SDT' }]),
    card('OPEN INVOICES', simpleTable([{ key: 'No1', label: 'INVOICE', mono: true }, { label: 'BALANCE', num: true, render: (i) => money(i.Balance1) }, { label: 'STATUS', render: (i) => chip(i.Status1) }], r.openInvoices, { empty: 'NONE' })),
    card('UNBILLED', simpleTable([{ key: 'item', label: 'ITEM' }, { label: 'AMOUNT', num: true, render: (u) => money(u.amount) }], r.unbilled, { empty: 'NONE' })),
    card('COMMISSIONS', simpleTable([{ label: 'COM', render: (m) => 'COM-' + m.COMid1 }, { key: 'Type1', label: 'TYPE' }, { label: 'AMOUNT', num: true, render: (m) => money(m.Amount1) }, { label: 'STATUS', render: (m) => chip(m.Status1) }], r.commissions, { empty: 'NONE' })),
    r.lastRecorded ? h('div', { class: 'small muted' }, 'LAST RECORDED ' + fmt.dt(r.lastRecorded)) : null);
  const m = modal({ title: `RECONCILE // ${c.No1} ${c.Company1}`, wide: true, body,
    footer: app.can('cfo.collections.manage') ? [ h('button', { class: 'primary', on: { click: async () => { m.close(); await withReason(`RECORD RECONCILIATION // ${c.No1}`, 'payments', 'reconcile_record', { id: c.CTRid1 }, { label: 'Notes (what was checked, what remains)', required: false, confirmLabel: 'RECORD →' }); } } }, 'RECORD RECONCILIATION →')] : null });
}

/** RECORD PAYMENT → on an invoice (the Collection Officer; never the invoice's creator). */
export async function recordPayment(i, after) {
  const n = i.sdtAsked ? null : i.notice; // what the client reported with I'VE PAID → : filled in, Finance only checks the bank
  const m = n ? PAY_METHODS.find((x) => n.Method1.toLowerCase().includes(x.toLowerCase())) || 'Other' : undefined;
  const v = await formModal({ title: `RECORD PAYMENT // ${i.No1}`, intro: h('div', {}, banner(NO_CARDS, 'warn'), h('p', { class: 'small' }, `Open balance ${money(i.Balance1)}. No overpayments; the bank balance is updated in 06 within 7 days.`),
    i.sdt ? h('p', { class: 'small' }, `Service Discount Tokens (SDT) usable on this invoice: ${money(i.sdt.usable ?? i.sdt.balance)} of ${money(i.sdt.balance)} available. To apply them, record a payment with the method SDT.`) : null,
    i.sdtAsked ? banner(`THE CLIENT ASKED TO USE ${i.sdtAsked} TOKENS ON THIS INVOICE // ALREADY FILLED IN BELOW. RECORD MONEY RECEIVED AS A SEPARATE PAYMENT`, 'warn') : null,
    n ? banner(`FILLED IN FROM THE CLIENT'S NOTICE (${money(n.Amount1)} VIA ${n.Method1.toUpperCase()}) // RECORD IT ONLY AFTER THE MONEY SHOWS IN YOUR ACCOUNT. CHANGE THE AMOUNT IF A DIFFERENT ONE ARRIVED`, 'warn') : null),
  fields: [{ name: 'Paid1', label: 'Date received', type: 'date', required: true, value: n ? n.Paid1 : todayIso() }, { name: 'Amount1', label: 'Amount', type: 'money', required: true, value: i.sdtAsked || n?.Amount1 || i.Balance1 },
    { name: 'Method1', label: 'Method', type: 'select', required: true, value: i.sdtAsked ? 'SDT' : m, options: PAY_METHODS.filter((m) => m !== 'SDT' || (i.sdt && Number(i.sdt.usable ?? i.sdt.balance) > 0)) }, { name: 'Reference1', label: 'Reference (transfer ID; required unless SDT)', value: n ? n.Reference1 : '', hint: 'Never a card number or full account number' }],
  submitLabel: 'RECORD →', onSubmit: (x) => post('payments', 'record', { INVid1: i.INVid1, ...x }) });
  if (v) { toast(v.message || 'RECORDED', v.created && v.created.length ? 'warn' : 'ok'); if (after) after(v); }
}

// ---------------- PAYMENT QR (shown to clients in Portal 04 // INVOICES) ----------------
const sampleFill = (m) => payText(m, '1000.00', 'INV-SAMPLE');
const qrTile = (m) => {
  let code;
  try { code = qrSvg(sampleFill(m), { label: `${m.label} payment QR preview` }); } catch (e) { code = h('div', { class: 'small err' }, 'TOO LONG TO DRAW AS A QR CODE'); }
  return h('div', { class: 'payqr' }, h('div', { class: 'mono' }, m.label), code, h('div', { class: 'small muted' }, m.kind === 'emv' ? 'BANK / E-WALLET QR (QR PH)' : 'PAYMENT LINK'), m.note ? h('div', { class: 'small' }, m.note) : null);
};

async function payQr(x) {
  const d = await get('payments', 'payqr');
  put(x, h('p', { class: 'small muted' }, 'Clients see these codes when they press PAY → on an open invoice in the portal (04 INVOICES), with the invoice number as the reference. ',
    'A code only tells the client where to send money: nothing is marked paid until the Collection Officer checks the bank and does RECORD PAYMENT. ',
    'When a client presses I\'VE PAID →, a COLLECTION task arrives in the Collection Officer\'s MY QUEUE and the payment shows on the invoice in 02 BILLING, already filled in.'),
  card('WHAT CLIENTS SEE', d.methods.length ? h('div', { class: 'payqr-grid' }, d.methods.map(qrTile)) : h('div', { class: 'small muted' }, 'NO PAYMENT QR YET // CLIENTS ARE TOLD TO PAY BY BANK TRANSFER TO THE ACCOUNT ON THE INVOICE')),
  d.canEdit ? h('div', { class: 'row' }, h('button', { class: 'primary', on: { click: () => editPayQr(d.methods) } }, d.methods.length ? 'EDIT PAYMENT QR →' : 'SET UP PAYMENT QR →')) : h('p', { class: 'small muted' }, 'ONLY THE CFO OR THE FINANCE MANAGER CAN CHANGE THE PAYMENT QR.'));
}

async function editPayQr(current) {
  const rows = [0, 1, 2, 3].map((k) => current[k] || { label: '', payload: '', note: '' });
  const fields = rows.flatMap((m, k) => [
    { name: `label${k}`, label: `METHOD ${k + 1} // NAME (E.G. GCASH, BPI, PAYPAL)`, value: m.label },
    { name: `payload${k}`, label: `METHOD ${k + 1} // QR TEXT OR https:// PAYMENT LINK`, type: 'textarea', rows: 2, value: m.payload, placeholder: 'Scan your bank QR with a phone QR reader and paste the text (starts with 000201), or paste a payment link. {amount} and {invoice} fill in on links.' },
    { name: `note${k}`, label: `METHOD ${k + 1} // NOTE FOR CLIENTS (OPTIONAL)`, value: m.note, placeholder: 'e.g. Account name KAM TEAM' },
  ]);
  const r = await formModal({ title: 'PAYMENT QR', wide: true, submitLabel: 'SAVE →',
    intro: 'Up to 4 ways to pay. Leave a method blank to remove it. Only KAM TEAM\'s own receive-money codes: never a password, API key or a client\'s card or account. Every change is audited.',
    fields,
    onSubmit: (v) => {
      const methods = [0, 1, 2, 3].map((k) => ({ label: (v[`label${k}`] || '').trim(), payload: (v[`payload${k}`] || '').trim(), note: (v[`note${k}`] || '').trim() }))
        .filter((m) => m.label || m.payload);
      return post('payments', 'payqr_set', { methods });
    } });
  if (r) { toast(r.message || 'SAVED'); if (location.hash !== '#/payments/payqr') location.hash = '#/payments/payqr'; else rerender(); }
}

// ---------------- PARTNER PLANS (Growth Partner Standard plan, US$100, Manual v1.7 sec 4.2) ----------------
async function partnerPlans(x) {
  const d = await get('payments', 'plans');
  const again = () => partnerPlans(x);
  const verify = async (r) => { try { const res = await post('payments', 'plan_verify', { id: r.PTMid1, Decision1: 'Approved' }); toast(res.message || 'VERIFIED'); again(); } catch (e) { toast(e.message, 'err'); } };
  const reject = async (r) => {
    const v = await formModal({ title: `REJECT PLAN PAYMENT // ${r.PartnerCode}`, submitLabel: 'REJECT →', fields: [{ name: 'Note1', label: 'Tell the partner why', type: 'textarea', required: true }],
      onSubmit: (f) => post('payments', 'plan_verify', { id: r.PTMid1, Decision1: 'Rejected', ...f }) });
    if (v) { toast(v.message || 'REJECTED'); again(); }
  };
  put(x, h('p', { class: 'small muted' }, `A Growth Partner presses I'VE PAID US$${d.fee} in the Partner portal; a COLLECTION task reaches the Collection Officer. Check the bank, then VERIFY →. `,
    'Verified: first payment or upgrade from Basic = payment date + 27 months (3-month bonus + 2 years); renewal while on Standard = +2 years on top of the current expiry. Plan payments are never commissionable.'),
  simpleTable([{ label: 'SENT', render: (r) => fmt.dt(r.PTMdate1) }, { label: 'PARTNER', render: (r) => `${r.PartnerCode} ${r.PartnerName}` }, { label: 'TIER NOW', render: (r) => `${r.Tier1 || 'No plan'} · ${String(r.state).toUpperCase()}` },
    { label: 'AMOUNT', num: true, render: (r) => fmt.money(r.Amount1) }, { key: 'Method1', label: 'METHOD' }, { key: 'Reference1', label: 'REFERENCE', mono: true }, { label: 'PAID', render: (r) => fmt.date(r.Paid1) },
    { label: 'STATUS', render: (r) => chip(r.Status1 === 'Applied' ? 'Verified' : r.Status1) },
    { label: 'TERM', render: (r) => (r.Status1 === 'Pending' ? 'WOULD END ' + fmt.date(r.wouldExpire) : r.After1 ? 'ENDS ' + fmt.date(r.After1) : r.Note1 || '—') },
    { label: '', render: (r) => (r.Status1 === 'Pending' && d.canVerify ? h('div', { class: 'row' }, h('button', { class: 'sm primary', on: { click: () => verify(r) } }, 'VERIFY →'), h('button', { class: 'sm danger', on: { click: () => reject(r) } }, 'REJECT →')) : r.VerifiedBy || '') }],
  d.rows, { empty: 'NO PARTNER PLAN PAYMENTS' }));
}
