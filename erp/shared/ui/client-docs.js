// Printable proposal, shown in CGO 03 and in the client portal 08.
// Built only from values the server computed; no money maths here.
import { h, fmt } from './ui.js';

const NO_GUARANTEE = 'KAM TEAM does not guarantee search rankings, AI citations, leads, sales or revenue.';

/** Packages, each schedule's setup and monthly items, totals, 50% deposit, no-guarantee line. */
export function proposalDoc(p) {
  return h('article', { class: 'doc' },
    h('div', { class: 'meta' }, `KAM TEAM // PROPOSAL PRO-${p.PROid1} v${p.Version1} // ${p.Status1.toUpperCase()} // CONFIDENTIAL`),
    h('h1', {}, p.Title1),
    h('div', { class: 'meta' }, `PREPARED FOR ${p.Legal1 || p.Company1}${p.Country1 ? ' · ' + p.Country1 : ''} · VALID UNTIL ${fmt.date(p.Valid1)} · PREPARED BY ${p.preparedBy || ''}`),
    p.Summary1 ? [h('h2', {}, 'Summary'), h('p', {}, p.Summary1)] : null,
    h('h2', {}, 'Packages and schedules'),
    p.schedules.map((s) => h('div', {}, h('strong', {}, `${s.code} ${s.name}`),
      h('div', { class: 'meta' }, 'One-time setup'), h('ul', {}, s.setup.map((i) => h('li', {}, i))),
      h('div', { class: 'meta' }, 'Monthly management'), h('ul', {}, s.monthly.map((i) => h('li', {}, i))))),
    h('h2', {}, 'Fees'),
    h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Item'), h('th', {}, 'Billing'), h('th', { class: 'num' }, 'Qty'), h('th', { class: 'num' }, 'Rate'), h('th', { class: 'num' }, 'Amount'))),
      h('tbody', {}, p.lines.map((l) => h('tr', {}, h('td', {}, l.Description1), h('td', {}, l.Billing1), h('td', { class: 'num' }, fmt.num(l.Qty1, 2)), h('td', { class: 'num' }, fmt.money(l.Rate1)), h('td', { class: 'num' }, fmt.money(l.Amount1)))),
        Number(p.DiscountPct1) ? h('tr', {}, h('td', { colspan: 4 }, `Discount on setup (${fmt.num(p.DiscountPct1, 2)}%)`), h('td', { class: 'num' }, '− ' + fmt.money(p.discountAmount))) : null,
        h('tr', { class: 'total' }, h('td', { colspan: 4 }, 'Total due in the first month (setup + first monthly fee + extras)'), h('td', { class: 'num' }, fmt.money(p.Total1))))),
    h('table', {}, h('tbody', {},
      h('tr', {}, h('td', {}, 'Setup after discount'), h('td', { class: 'num' }, fmt.money(p.setupAfterDiscount))),
      h('tr', { class: 'total' }, h('td', {}, '50% setup deposit, due on signing (work starts after it is received)'), h('td', { class: 'num' }, fmt.money(p.deposit))),
      h('tr', {}, h('td', {}, 'Remaining setup balance'), h('td', { class: 'num' }, 'per the order form')),
      h('tr', {}, h('td', {}, 'Monthly management fee, from the monthly billing start'), h('td', { class: 'num' }, fmt.money(p.money.mrr))))),
    p.AiLimit1 ? h('div', { class: 'legal' }, 'AI use limit agreed with the client: ' + p.AiLimit1) : null,
    h('div', { class: 'legal' }, h('strong', {}, p.noGuarantee || NO_GUARANTEE), ' Third-party costs (ad spend, hosting, subscriptions) are billed only when listed in the order form.'),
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
