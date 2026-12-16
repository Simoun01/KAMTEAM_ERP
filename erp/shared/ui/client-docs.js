// Printable proposal, shown in CGO 03 and in the client portal 08.
// Built only from values the server computed; no money maths here.
import { h, fmt } from './ui.js';


/** Payment rows: the 50% deposit and monthly fee, or the biweekly plan (p.plan) chosen on the proposal. */
function payRows(p) {
  const row = (text, amount, total) => h('tr', { class: total ? 'total' : '' }, h('td', {}, text), h('td', { class: 'num' }, amount)); const { plan } = p;
  if (Number(p.setupAfterDiscount) === 0 && Number(p.money.mrr) > 0) { // custom package, monthly fee only
    return [row('Setup fee (nothing is paid before work starts)', 'None'), row('Monthly fee, from the monthly billing start', fmt.money(p.money.mrr), true),
      plan ? row('Monthly fee on each biweekly invoice (two invoices a month)', fmt.money(plan.half), true) : null];
  }
  const deposit = [row('50% setup deposit, due on signing (work starts after it is received)', fmt.money(p.deposit), true), row('Remaining setup balance', 'per the order form')];
  if (!plan) return [...deposit, row('Monthly management fee, from the monthly billing start', fmt.money(p.money.mrr))];
  const even = plan.part === plan.lastPart;
  return [...(plan.parts ? [row('Setup deposit (nothing is paid before work starts)', 'None'), row(`Setup fee on each of the first ${plan.parts} biweekly invoices${even ? '' : ` (the last part is ${fmt.money(plan.lastPart)})`}`, fmt.money(plan.part), true)] : deposit),
    ...(Number(p.money.mrr) ? [row('Monthly management fee', fmt.money(p.money.mrr)), row('Monthly fee on each biweekly invoice (two invoices a month, from the monthly billing start)', fmt.money(plan.half), true)] : [])];
}

/** Packages, each schedule's setup and monthly items, totals, how the client pays, no-guarantee line. */
export function proposalDoc(p) {
  return h('article', { class: 'doc' },
    h('div', { class: 'meta' }, `KAM TEAM // PROPOSAL PRO-${p.PROid1} v${p.Version1} // ${p.Status1.toUpperCase()} // CONFIDENTIAL`),
    h('h1', {}, p.Title1),
    h('div', { class: 'meta' }, `PREPARED FOR ${p.Legal1 || p.Company1}${p.Country1 ? ' · ' + p.Country1 : ''} · VALID UNTIL ${fmt.date(p.Valid1)} · PREPARED BY ${p.preparedBy || ''}`),
    p.Summary1 ? [h('h2', {}, 'Summary'), h('p', { style: { whiteSpace: 'pre-wrap' } }, p.Summary1)] : null,
    h('h2', {}, 'Packages and schedules'),
    p.schedules.map((s) => h('div', {}, h('strong', {}, `${s.code} ${s.name}`),
      s.setup.length ? [h('div', { class: 'meta' }, s.code === 'CUSTOM' ? 'Setup' : 'One-time setup'), h('ul', {}, s.setup.map((i) => h('li', {}, i)))] : null,
      s.monthly.length ? [h('div', { class: 'meta' }, 'Monthly management'), h('ul', {}, s.monthly.map((i) => h('li', {}, i)))] : null)),
    h('h2', {}, 'Fees'),
    h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Item'), h('th', {}, 'Billing'), h('th', { class: 'num' }, 'Qty'), h('th', { class: 'num' }, 'Rate'), h('th', { class: 'num' }, 'Amount'))),
      h('tbody', {}, p.lines.map((l) => h('tr', {}, h('td', {}, l.Description1), h('td', {}, l.Billing1), h('td', { class: 'num' }, fmt.num(l.Qty1, 2)), h('td', { class: 'num' }, fmt.money(l.Rate1)), h('td', { class: 'num' }, fmt.money(l.Amount1)))),
        Number(p.DiscountPct1) ? h('tr', {}, h('td', { colspan: 4 }, `Discount on setup (${fmt.num(p.DiscountPct1, 2)}%)`), h('td', { class: 'num' }, '− ' + fmt.money(p.discountAmount))) : null,
        h('tr', { class: 'total' }, h('td', { colspan: 4 }, Number(p.setupAfterDiscount) === 0 && Number(p.money.mrr) > 0 ? 'Total due in the first month (first monthly fee + extras)' : p.plan?.parts ? 'Total (setup + first monthly fee + extras)' : 'Total due in the first month (setup + first monthly fee + extras)'), h('td', { class: 'num' }, fmt.money(p.Total1))))),
    h('table', {}, h('tbody', {},
      Number(p.setupAfterDiscount) === 0 && Number(p.money.mrr) > 0 ? null : h('tr', {}, h('td', {}, 'Setup after discount'), h('td', { class: 'num' }, fmt.money(p.setupAfterDiscount))),
      payRows(p))),
    p.AiLimit1 ? h('div', { class: 'legal' }, 'AI use limit agreed with the client: ' + p.AiLimit1) : null,
    h('div', { class: 'legal' }, 'Third-party costs (ad spend, hosting, subscriptions) are billed only when listed in the order form.'),
    // Account ownership + milestones and deliverables: the server's wording (account_terms), the same text the contract carries.
    (p.accountTerms || []).map(([head, rows]) => [h('h2', {}, head),
      rows.map(([label, text]) => h('p', { style: { margin: '0 0 10px' } }, h('strong', {}, label + '. '), text))]),
    h('div', { class: 'meta', style: { marginTop: '18px' } }, `Printed ${new Date().toISOString().slice(0, 10)} · Prices in ${p.Currency1 || 'USD'}`));
}

/** The contract, from the same blocks as its PDF. `signature` = the node placed where the client signs. */
export function contractDoc(c, signature) {
  const block = ([t, x]) => {
    if (t === 'h') return h('h2', {}, x);
    if (t === 'sub') return h('p', { style: { margin: '10px 0 2px' } }, h('strong', {}, x));
    if (t === 'p') return h('p', { style: { margin: '0 0 8px' } }, x);
    if (t === 'ul') return h('ul', {}, x.map((i) => h('li', {}, i)));
    if (t === 'kv') return h('table', {}, h('tbody', {}, x.map(([l, v]) => h('tr', {}, h('td', { style: { width: '34%' } }, h('strong', {}, l)), h('td', { style: { whiteSpace: 'pre-wrap' } }, v)))));
    return h('div', {},
      h('div', { class: 'sign-party' }, h('strong', {}, 'For KAM TEAM'), h('div', { class: 'sig-typed' }, c.issuedBy), h('div', { class: 'small' }, `Approved and issued electronically by ${c.issuedBy} on ${fmt.date(c.issuedOn)}`)),
      h('div', { class: 'sign-party', id: 'sign-here' }, h('strong', {}, `For ${c.client}`), signature));
  };
  return h('article', { class: 'doc' }, h('div', { class: 'meta' }, 'KAM TEAM // CLIENT CONTRACT // CONFIDENTIAL'), h('h1', {}, `Service agreement ${c.no}`), h('div', { class: 'meta' }, `PREPARED FOR ${c.client}`), c.blocks.map(block));
}
