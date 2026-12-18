// Partner Portal screens: 01 OVERVIEW (term countdown, referral code, balance) · 02 REFERRALS (REFER A CLIENT →, 90-day
// window) · 03 EARNINGS & PAYOUTS (REQUEST PAYOUT →) · 04 PLAN (Standard US$100: PAY → / I'VE PAID →) · 05 VERIFY ID ·
// 06 EDUCATIONAL (KAM Package Training). Plain partner language; amounts appear only after the CFO approves them.
// No earnings are promised or guaranteed.
import { h, fmt, chip, card, simpleTable, pageHead, formModal, kv, toast, stat, modal } from '../../shared/ui/ui.js';
import { qrSvg } from '../../shared/ui/qr.js';
import { partnerTree } from '../../shared/ui/tree.js';
import { app, get, post, upload, rerender } from '../../shared/ui/core.js';

const NO_PROMISE = 'No earnings are promised or guaranteed. Commission is earned only on a qualifying client\'s 50% setup deposit, never on monthly fees.';
const PKGS = [['P01', 'Complete Google SEO Setup & Optimization'], ['P02', 'Complete AI SEO, AEO & GEO Optimization'], ['P03', 'GHL Business Systems Development & Automation'],
  ['P04', 'Full-Service Digital Marketing Package'], ['P05', 'Custom Business Operations Management System'], ['P06', 'Customized Integrated Digital & Network Marketing Business System']];
const STATE = { active: ['g', '● ACTIVE'], grace: ['a', '▲ GRACE PERIOD'], terminated: ['r', '■ TERMINATED'], none: ['grey', 'NO PLAN YET'] };
const stateChip = (t) => (t.tier === 'Unlimited' ? h('span', { class: 'chip g' }, '● UNLIMITED') : h('span', { class: 'chip ' + STATE[t.state][0] }, STATE[t.state][1]));
const money = (v) => (v === null || v === undefined ? '—' : fmt.money(v));
const head = (el, code, title, accent, actions) => el.append(pageHead(`PARTNER PORTAL // ${code}`, title, accent, actions));

/** The term banner: Basic notices (7 days left / grace) and terminated. */
function termBanner(t) {
  if (t.state === 'terminated') return h('div', { class: 'banner red', role: 'alert' }, '■ YOUR GROWTH PARTNER TERM HAS ENDED. Referrals made now are not credited and Pending commissions were forfeited. A Standard plan payment (US$' + t.planFee + ') starts a new term. ', h('a', { href: '#/plan' }, 'PLAN →'));
  if (t.notice) return h('div', { class: 'banner ' + (t.notice.kind === 'grace' ? 'red' : 'warn'), role: 'alert' }, h('strong', {}, '▲ ' + t.notice.title + '. '), t.notice.body, ' ', h('a', { href: '#/plan' }, 'UPGRADE →'));
  if (t.state === 'grace') return h('div', { class: 'banner warn', role: 'alert' }, `▲ Your Standard term expired. Renew within ${t.graceLeft} day(s) (30-day grace) to keep your account and withdrawals. `, h('a', { href: '#/plan' }, 'RENEW →'));
  return null;
}

// ---------------- 01 overview ----------------
export async function overview(el) {
  const d = await get('overview', 'get');
  const p = d.partner; const t = d.term; const b = d.balance;
  head(el, '01 // OVERVIEW', `Welcome, ${p.Name1}`, '', [h('a', { class: 'btn primary', href: '#/referrals' }, 'REFER A CLIENT →')]);
  const banner = termBanner(t); if (banner) el.append(banner);
  if (p.Kyc1 === 'Rejected') el.append(h('div', { class: 'banner red', role: 'alert' }, 'Your ID was not accepted. Please send a new one. ', h('a', { href: '#/verify', style: { color: 'inherit' } }, 'SEND A NEW ID →')));
  else if (p.Kyc1 !== 'Approved' && t.tier !== 'Unlimited') el.append(h('div', { class: 'banner warn', role: 'note' }, 'Verify your ID before your first payout. ', h('a', { href: '#/verify' }, 'VERIFY ID →')));
  const countdown = t.tier === 'Unlimited' ? 'NEVER EXPIRES' : t.state === 'active' ? `${t.daysLeft} DAYS LEFT` : t.state === 'grace' ? `${t.graceLeft} GRACE DAYS LEFT` : t.state === 'none' ? 'STARTS WHEN KAM ACTIVATES YOU' : 'ENDED';
  el.append(h('div', { class: 'grid g4' },
    stat(p.Code1, 'YOUR PARTNER ID / REFERRAL CODE', { key: true, sub: p.Type1 + (p.SponsorCode ? ' · SPONSOR ' + p.SponsorCode : '') }),
    stat(countdown, `${(t.tier || 'NO').toUpperCase()} TERM`, { sub: t.expires ? 'EXPIRES ' + fmt.date(t.expires) : '' }),
    stat(money(b.available), 'AVAILABLE TO WITHDRAW', { sub: `APPROVED ${money(b.approved)} · PAID ${money(b.paid)}` }),
    stat(String(d.qualified), 'QUALIFIED CLIENTS', { sub: `${d.referrals.total} REFERRALS · ${d.referrals.won} WON` })));
  el.append(h('div', { class: 'grid g2' },
    card('YOUR TERM', kv([['TIER', t.tier || 'No plan yet'], ['STATE', stateChip(t)], ['ACTIVATED', fmt.date(t.activated)], ['EXPIRES', t.tier === 'Unlimited' ? 'Never' : fmt.dt(t.expires)],
      ['GRACE PERIOD', t.graceDays ? `${t.graceDays} days after expiry${t.graceEnds ? ' (until ' + fmt.date(t.graceEnds) + ')' : ''}` : null]]),
    h('ul', { class: 'small' },
      h('li', {}, 'Basic: 3 months from activation. Every Qualified Client you refer adds 3 months. Grace: 7 days.'),
      h('li', {}, `Standard: US$${t.planFee} = your first payment adds a 3-month bonus + 2 years; each renewal adds 2 years on top of your expiry. Every Qualified Client adds 3 months. Grace: 30 days.`),
      h('li', {}, 'A Qualified Client is a client you referred whose 50% setup deposit KAM has received.'))),
    card('HOW YOU EARN', h('ul', { class: 'small' },
      h('li', {}, `Outright: ${d.rates.outright}% of the qualifying 50% setup deposit of a client you referred.`),
      h('li', {}, `Uni-Level: ${d.rates.unilevel}% of the Outright of a Co-Growth Partner you sponsor directly.`),
      h('li', {}, `First submission wins: you are credited for ${d.rates.attributionDays} days from your referral.`),
      h('li', {}, 'Payouts: US$100 minimum; requests close every Wednesday 11:59 PM US Eastern and are paid within 2-3 business days.')),
    h('p', { class: 'small muted' }, NO_PROMISE))));
  if (d.team.length) el.append(card('YOUR CO-GROWTH PARTNERS', simpleTable([{ key: 'Code1', label: 'PARTNER ID', mono: true }, { key: 'Name1', label: 'NAME' }, { label: 'STATUS', render: (r) => chip(r.Status1) }], d.team)));
  el.append(card('TERM HISTORY', simpleTable([{ label: 'DATE', render: (r) => fmt.date(r.PTMdate1) }, { key: 'Kind1', label: 'WHAT' }, { label: 'STATUS', render: (r) => chip(r.Status1) },
    { label: 'EXPIRY BEFORE', render: (r) => fmt.date(r.Before1) }, { label: 'EXPIRY AFTER', render: (r) => fmt.date(r.After1) }], d.ledger, { empty: 'NO TERM YET' })));
}

// ---------------- 02 referrals ----------------
export async function referrals(el) {
  const d = await get('referrals', 'list');
  head(el, '02 // REFERRALS', 'Your', 'referrals', [d.canRefer ? h('button', { class: 'primary', on: { click: refer } }, 'REFER A CLIENT →') : null]);
  el.append(h('p', { class: 'small' }, `Refer a business that needs one of KAM TEAM's packages. KAM Sales contacts them, sends the proposal and the contract, and collects the 50% setup deposit. If they pay within ${d.days} days of your referral, they become your Qualified Client: you earn the Outright commission and your term gets +3 months.`));
  if (!d.canRefer) el.append(h('div', { class: 'banner warn' }, 'Referrals open when your account is Active and your term has not ended.'));
  el.append(card('DEALS KAM OPENED FROM YOUR REFERRALS', simpleTable([{ key: 'Company1', label: 'CLIENT' }, { label: 'STAGE', render: (r) => chip(r.Stage1) }, { label: 'REFERRED', render: (r) => fmt.date(r.Referred1) },
    { label: 'WINDOW', render: (r) => (r.Closed1 ? 'CLOSED ' + fmt.date(r.Closed1) : r.windowLeft === null ? '—' : r.windowLeft >= 0 ? `${r.windowLeft} DAYS LEFT` : 'ENDED') },
    { label: 'CREDIT', render: (r) => h('span', { class: 'chip ' + (r.credited ? 'g' : 'a') }, r.label) }], d.deals, { empty: 'NO DEALS YET' })));
  el.append(card('REFERRALS YOU SENT', simpleTable([{ label: 'SENT', render: (r) => fmt.date(r.TSKdate1) }, { key: 'Company1', label: 'BUSINESS' },
    { label: 'STATUS', render: (r) => chip(r.Status1 === 'Open' ? 'With KAM Sales' : r.Status1 === 'Done' ? 'Contacted' : r.Status1) }], d.submissions, { empty: 'NO REFERRALS SENT YET' })));
  el.append(h('p', { class: 'small muted' }, 'Only send people who agreed to be contacted. Never send passwords, card numbers or religious information. ' + NO_PROMISE));
  el.append(await myTree());
}

// MY TREE: you at the top, the Co-Growth Partners you invited below you (L1), theirs below them (L2) ...
async function myTree() {
  const t = await get('referrals', 'tree');
  const link = new URL(t.invite, location.href.replace(/#.*$/, '')).href;
  const copy = h('button', { type: 'button', on: { click: async () => {
    try { await navigator.clipboard.writeText(link); toast('INVITE LINK COPIED'); } catch { toast('COPY FAILED: SELECT THE LINK AND COPY IT'); }
  } } }, 'COPY LINK');
  return card('MY TREE',
    kv([['YOUR CODE', t.tree.code], ['YOUR SPONSOR', t.sponsor ? `${t.sponsor.name} (${t.sponsor.code})` : '—'], ['IN YOUR TREE', `${t.tree.below} partner${t.tree.below === 1 ? '' : 's'} below you`]]),
    h('p', { class: 'small' }, `To invite a Co-Growth Partner, send this link, or tell them to type your number ${t.tree.code.replace('KAM-PTR-', '')} in the Sponsor box when they apply. They land under you after the CTO or IT staff check their ID.`),
    h('div', { class: 'row', style: { gap: '8px', alignItems: 'center', flexWrap: 'wrap' } }, h('code', { style: { userSelect: 'all', overflowWrap: 'anywhere' } }, link), copy),
    t.tree.below ? partnerTree(t.tree) : h('p', { class: 'small muted' }, 'NO ONE BELOW YOU YET'),
    h('p', { class: 'small muted' }, 'Dashed boxes are not Active. If a partner leaves, the partners under them move up to the next Active partner above, or to KAM TEAM\'s main account.'));
}

async function refer() {
  const r = await formModal({ title: 'REFER A CLIENT', submitLabel: 'SEND TO KAM SALES →', wide: true,
    intro: 'First submission wins (Manual sec 7.1). If this business is already known to KAM, it cannot be credited again.',
    fields: [
      { name: 'Company1', label: 'BUSINESS NAME', required: true, full: true },
      { name: 'ContactName', label: 'CONTACT PERSON', required: true }, { name: 'Email1', label: 'CONTACT EMAIL', type: 'email', required: true }, { name: 'Phone1', label: 'CONTACT PHONE' },
      { name: 'Package1', label: 'INTERESTED IN', type: 'select', required: true, options: [...PKGS.map(([c, n]) => ({ value: c, label: `${c} ${n}` })), { value: 'Not sure', label: 'Not sure yet' }], value: 'Not sure' },
      { name: 'Note1', label: 'WHAT THEY NEED (OPTIONAL)', type: 'textarea' },
      { name: 'Consent1', label: 'The prospect agreed to be contacted by KAM TEAM', type: 'checkbox', required: true },
    ],
    onSubmit: (v) => post('referrals', 'refer', v) });
  if (r) { toast(r.message || 'SENT'); rerender(); }
}

// ---------------- 03 earnings & payouts ----------------
export async function earnings(el) {
  const d = await get('earnings', 'get');
  const b = d.balance; const w = d.window;
  head(el, '03 // EARNINGS & PAYOUTS', 'Earnings &', 'payouts', [!d.blocker ? h('button', { class: 'primary', on: { click: () => requestPayout(d) } }, 'REQUEST PAYOUT →') : null]);
  el.append(h('div', { class: 'grid g4' },
    stat(money(b.available), 'AVAILABLE TO WITHDRAW', { key: true, sub: Number(b.lockedUniLevel) ? `${money(b.lockedUniLevel)} UNI-LEVEL LOCKED UNTIL YOUR NEXT QUALIFIED CLIENT` : '' }),
    stat(money(b.requested), 'IN A PAYOUT BEING PROCESSED'), stat(money(b.paid), 'PAID TO YOU'), stat(w.open ? 'OPEN' : 'CLOSED', 'PAYOUT WINDOW', { sub: w.open ? 'CLOSES ' + w.nextLabel : 'FINANCE RE-OPENS IT AFTER PROCESSING' })));
  if (d.blocker) el.append(h('div', { class: 'banner warn', role: 'note' }, '▲ ' + d.blocker));
  el.append(card('COMMISSIONS', simpleTable([{ label: 'DATE', render: (r) => fmt.date(r.COMdate1) }, { key: 'Type1', label: 'TYPE' }, { key: 'Company1', label: 'CLIENT' },
    { label: 'STATUS', render: (r) => chip(r.Status1) }, { label: 'AMOUNT', num: true, render: (r) => (r.Amount1 === null ? h('span', { class: 'small muted' }, r.Status1 === 'Rejected' ? r.why : 'AFTER CFO APPROVAL') : money(r.Amount1)) },
    { key: 'PayAs1', label: 'PAID AS' }, { label: 'PAID ON', render: (r) => fmt.date(r.PaidOn1) }], d.lines, { empty: 'NO COMMISSIONS YET' })));
  el.append(card('PAYOUTS', simpleTable([{ label: 'REQUESTED', render: (r) => fmt.dt(r.POUdate1) }, { label: 'GROSS', num: true, render: (r) => money(r.Gross1) },
    { label: 'FEES', num: true, render: (r) => (r.Status1 === 'Paid' ? money(r.Fee1) : '—') }, { label: 'TAX', num: true, render: (r) => (r.Status1 === 'Paid' ? money(r.Tax1) : '—') },
    { label: 'NET', num: true, render: (r) => (r.Status1 === 'Paid' ? money(r.Net1) : '—') }, { label: 'TO', render: (r) => `${r.Method1}${r.Country1 ? ' ' + r.Country1 : ''} · ${r.Hint1 || ''}` },
    { label: 'STATUS', render: (r) => chip(r.Status1) }, { label: 'DETAIL', render: (r) => (r.Status1 === 'Paid' ? `Paid ${fmt.date(r.PaidOn1)} · ref ${r.Reference1}` : r.Reason1 || '') }], d.payouts, { empty: 'NO PAYOUTS YET' })));
  el.append(h('p', { class: 'small muted' }, 'Net = gross − transaction fees (bank / PayPal / network) − any tax withheld. A tax form is needed once you receive US$600 in a year. Basic partners withdraw Uni-Level only after a new Qualified Client since their last payout; Outright is always withdrawable. ' + NO_PROMISE));
}

async function requestPayout(d) {
  const r = await formModal({ title: `REQUEST PAYOUT // ${fmt.money(d.balance.available)}`, submitLabel: 'REQUEST PAYOUT →', wide: true,
    intro: 'Your whole available balance is requested. For a bank transfer give only the bank name and the LAST 4 DIGITS of the account: KAM Finance confirms the full details with you directly and never stores full account or card numbers.',
    fields: [
      { name: 'Method1', label: 'PAY ME BY', type: 'select', required: true, options: ['Bank', 'PayPal', 'USDT'], value: 'Bank' },
      { name: 'Country1', label: 'BANK COUNTRY / USDT NETWORK', type: 'select', required: true, options: [...d.methods.bank.map((c) => ({ value: c, label: 'Bank in ' + c })), ...d.methods.usdt.map((n) => ({ value: n, label: 'USDT on ' + n }))], value: 'PH', hint: 'PAYPAL: ANY' },
      { name: 'Bank1', label: 'BANK NAME (BANK ONLY)' }, { name: 'Last41', label: 'LAST 4 DIGITS OF THE ACCOUNT (BANK ONLY)', placeholder: '1234', validate: (v) => (v && !/^\d{4}$/.test(v) ? 'EXACTLY 4 DIGITS' : '') },
      { name: 'To1', label: 'PAYPAL EMAIL OR USDT WALLET ADDRESS', full: true },
      { name: 'Confirm1', label: 'These details are correct. KAM TEAM is not responsible for payments sent to wrong details.', type: 'checkbox', required: true },
    ],
    onSubmit: (v) => post('earnings', 'request', v) });
  if (r) { toast(r.message || 'REQUESTED'); rerender(); }
}

// ---------------- 04 plan ----------------
export async function plan(el) {
  const d = await get('plan', 'get');
  const t = d.term;
  head(el, '04 // PLAN', 'Your', 'plan', [t.tier !== 'Unlimited' && !d.pending ? h('button', { class: 'primary', on: { click: () => payModal(d) } }, t.tier === 'Standard' ? `RENEW +2 YEARS (US$${d.fee}) →` : `UPGRADE TO STANDARD (US$${d.fee}) →`) : null]);
  const banner = termBanner(t); if (banner) el.append(banner);
  if (d.pending) el.append(h('div', { class: 'banner', role: 'note' }, 'Finance is checking your plan payment. Your term updates as soon as it is verified.'));
  el.append(h('div', { class: 'grid g3' },
    card('BASIC', h('p', { class: 'small' }, 'Free. 3 months from activation, +3 months per Qualified Client. Cannot be renewed by payment: keep it with referrals or upgrade. 7-day grace after expiry.'), t.tier === 'Basic' ? chip('Active') : null),
    card(`STANDARD // US$${d.fee}`, h('p', { class: 'small' }, 'First payment: 3-month bonus + 2 years. Each renewal: +2 years on top of your current expiry (stackable, unlimited). +3 months per Qualified Client. 30-day grace; withdrawals allowed during grace.'), t.tier === 'Standard' ? chip('Active') : null),
    card('YOUR TERM', kv([['TIER', t.tier || 'No plan'], ['STATE', stateChip(t)], ['EXPIRES', t.tier === 'Unlimited' ? 'Never' : fmt.dt(t.expires)], ['AFTER ONE MORE STANDARD PAYMENT', d.preview ? fmt.date(d.preview) + ' (if paid today)' : null]]))));
  el.append(card('PLAN PAYMENTS', simpleTable([{ label: 'SENT', render: (r) => fmt.date(r.PTMdate1) }, { label: 'PAID', render: (r) => fmt.date(r.Paid1) }, { label: 'AMOUNT', num: true, render: (r) => money(r.Amount1) },
    { key: 'Method1', label: 'METHOD' }, { key: 'Reference1', label: 'REFERENCE', mono: true }, { label: 'STATUS', render: (r) => chip(r.Status1 === 'Applied' ? 'Verified' : r.Status1) },
    { label: 'NEW EXPIRY', render: (r) => fmt.date(r.After1) }, { label: 'NOTE', render: (r) => (r.Status1 === 'Rejected' ? r.Note1 : '') }], d.payments, { empty: 'NO PLAN PAYMENTS YET' })));
  el.append(h('p', { class: 'small muted' }, 'Plan payments are never commissionable and are not refunded once the term is applied. Never send card numbers or passwords through the portal.'));
}

function payModal(d) {
  const methods = d.payQr || [];
  const box = (m) => {
    const text = m.kind === 'link' ? m.payload.replaceAll('{amount}', encodeURIComponent(d.fee)).replaceAll('{invoice}', 'PLAN') : m.payload;
    let code; try { code = qrSvg(text, { label: `${m.label} payment QR code` }); } catch (e) { code = h('div', { class: 'small muted' }, 'QR could not be drawn.'); }
    return h('div', { class: 'payqr' }, h('div', { class: 'mono' }, m.label), code, m.kind === 'link' ? h('a', { href: text, target: '_blank', rel: 'noopener noreferrer', class: 'btn sm' }, 'OPEN PAYMENT LINK →') : null, m.note ? h('div', { class: 'small muted' }, m.note) : null);
  };
  const m = modal({ title: `STANDARD PLAN // US$${d.fee}`, wide: methods.length > 1,
    body: h('div', { class: 'stack' }, kv([['AMOUNT', fmt.money(d.fee)], ['REFERENCE TO USE', 'PLAN ' + (app.me.Unamefull1 || '')]]),
      methods.length ? h('div', { class: 'payqr-grid' }, methods.map(box)) : h('p', { class: 'small' }, 'Ask your KAM Partnership Coordinator for the payment details.'),
      h('p', { class: 'small muted' }, 'Scanning opens your own banking or e-wallet app: KAM TEAM never sees your card or account details. After paying, press I\'VE PAID →.')),
    footer: [h('button', { class: 'primary', on: { click: () => { m.close(); paidForm(d); } } }, 'I\'VE PAID →')] });
}

async function paidForm(d) {
  const r = await formModal({ title: `I'VE PAID US$${d.fee}`, submitLabel: 'SEND TO FINANCE →',
    intro: 'Use the transfer or transaction ID from your receipt, never a card or full account number.',
    fields: [
      { name: 'Paid1', label: 'DATE PAID', type: 'date', required: true, value: new Date().toISOString().slice(0, 10) },
      { name: 'Method1', label: 'PAID WITH', type: 'select', required: true, options: d.methods, value: d.methods[0] },
      { name: 'Reference1', label: 'TRANSFER / TRANSACTION ID', required: true, validate: (v) => ((v.match(/\d/g) || []).length >= 8 && /\d[\d \-]{6,}\d/.test(v) ? 'NOT A CARD OR ACCOUNT NUMBER // THE TRANSACTION ID, OR LAST 4 DIGITS AT MOST' : '') },
    ],
    onSubmit: (v) => post('plan', 'paid', v) });
  if (r) { toast(r.message || 'SENT'); rerender(); }
}

// ---------------- 05 verify ID ----------------
export async function verify(el) {
  const d = await get('kyc', 'get');
  head(el, '05 // VERIFY ID', 'Verify your', 'ID');
  const again = d.Kyc1 === 'Rejected';
  const msg = { None: ['warn', 'Send a photo or scan of one valid government ID (passport, driver\'s license, national ID). It is needed before your first payout.'],
    Submitted: ['', 'Thank you. The KAM team is checking your ID, usually within 2 business days.'], Approved: ['ok', '● Your ID is verified.'],
    Rejected: ['red', 'Your ID was not accepted' + (d.note ? '. Reason: ' + d.note : '') + '. Please send a new ID below.'] }[d.Kyc1];
  el.append(h('div', { class: 'banner ' + msg[0], role: again ? 'alert' : 'note' }, msg[1]));
  if (['None', 'Rejected'].includes(d.Kyc1)) {
    const input = h('input', { type: 'file', accept: '.pdf,.png,.jpg,.jpeg', 'aria-label': 'Government ID file' });
    const btn = h('button', { class: 'primary', on: { click: async () => {
      if (!input.files[0]) { toast('CHOOSE THE FILE FIRST', 'warn'); return; }
      btn.disabled = true;
      try { const r = await upload('kyc', 'upload', {}, input.files[0]); toast(r.message || 'SENT'); rerender(); } catch (e) { toast(e.message, 'err'); } finally { btn.disabled = false; }
    } } }, again ? 'SEND MY NEW ID →' : 'SEND MY ID →');
    el.append(card(again ? 'SEND A NEW ID' : 'UPLOAD', h('div', { class: 'stack' },
      again ? h('ul', { class: 'small', style: { margin: 0 } }, h('li', {}, 'Take the photo in good light, with all four corners showing and no glare.'),
        h('li', {}, 'Use an ID that has not expired.'), h('li', {}, 'The name must match your partner registration.')) : null,
      input, btn,
      h('p', { class: 'small muted' }, 'PDF, PNG or JPG, at most 10 MB. Your ID is stored as a Restricted file outside the website; only KAM partner managers can open it and every view is logged. The name must match your partner registration.'))));
  }
  const STATE = { Submitted: ['', 'BEING CHECKED'], Approved: ['g', 'ACCEPTED'], Rejected: ['r', 'NOT ACCEPTED'], Replaced: ['grey', 'REPLACED BY A NEWER ONE'] };
  el.append(card('SENT', simpleTable([{ key: 'Name1', label: 'FILE' }, { label: 'SENT', render: (f) => fmt.dt(f.FILdate1) },
    { label: 'RESULT', render: (f) => { const s = STATE[f.State1]; return s ? h('span', { class: 'chip ' + s[0] }, s[1]) : '—'; } }], d.files, { empty: 'NOTHING SENT YET' })));
  if ((d.rejections || []).length) el.append(card('WHY EARLIER IDS WERE NOT ACCEPTED', simpleTable([{ label: 'DATE', render: (r) => fmt.dt(r.at) }, { key: 'why', label: 'REASON' }], d.rejections)));
}

// ---------------- 06 educational (KAM partners playbook) ----------------
// Videos come from docs/: "Growth Partners Sales_Promotional Guide" (playbook) and
// "Client Dashboard(Services Section)" (package training, also on the client Services tab).
const SERIES = [
  { title: 'KAM Partner Playbook', file: 'kam-partner-playbook', eps: [0, 1, 2, 3, 4, 5, 6, 7], note: 'HOW TO PROMOTE AND REFER KAM · START WITH EP00' },
  { title: 'KAM Package Training', file: 'kam-package-training', eps: [1, 2, 3, 4, 5, 6], note: 'WHAT EACH PACKAGE INCLUDES' },
];
export async function learn(el) {
  head(el, '06 // EDUCATIONAL', 'Learning //', 'Educational');
  el.append(card('EDUCATIONAL', h('p', { class: 'small' }, 'Watch the KAM Partner Playbook first: how the program works and how to introduce KAM Team to people you know. Then learn the packages you refer, so you can explain them with confidence.')));
  const all = [];
  for (const s of SERIES) {
    const grid = h('div', { class: 'edu-grid' }, s.eps.map((n) => {
      const ep = String(n).padStart(2, '0');
      const v = h('video', { controls: true, preload: 'metadata', playsinline: true, controlslist: 'nodownload', src: `assets/vids/${s.file}-ep${ep}.mp4#t=0.1`, 'aria-label': `${s.title}, episode ${n}` });
      v.addEventListener('play', () => all.forEach((o) => { if (o !== v) o.pause(); })); // one episode at a time
      all.push(v);
      return h('figure', { class: 'edu-video' }, v, h('figcaption', {}, h('span', { class: 'mono small muted' }, 'EPISODE ' + ep), h('strong', {}, ` ${s.title} — EP${ep}`)));
    }));
    el.append(card(`SERIES // ${s.title.toUpperCase()} · ${s.eps.length} EPISODES · ${s.note}`, grid));
  }
  el.append(card('THE PACKAGES', simpleTable([{ label: 'CODE', render: (p) => h('span', { class: 'chip ink' }, p[0]) }, { label: 'PACKAGE', render: (p) => p[1] }], PKGS),
    h('p', { class: 'small muted' }, 'Prices and what each package includes are confirmed by KAM Sales in the proposal. Never promise rankings, leads, sales or revenue.')));
}
