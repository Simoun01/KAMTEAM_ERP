// CFO 02 // BILLING: TO BILL (deposits on signing, setup balances, completed milestones, change orders), the MONTHLY RUN
// (once per period per proposal line; nothing before activation), invoice drafts -> APPROVE (someone other than the
// creator) -> MARK SENT -> paid by recorded payments. VOID is CFO only, never after a payment, and the number is never reused.
// Printable branded invoice. Third-party costs only as the order form lists them.
import { h, fmt, chip, card, kv, pageHead, tabset, dataTable, drawer, formModal, toast, simpleTable, modal, printDoc, aiRestricted, put, clear } from '../../shared/ui/ui.js';
import { app, get, post } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { act, withReason, confirmAct, money, flag, banner, late, INV_TYPES, INV_STATUSES, LINE_SOURCES, thisMonth, todayIso, payText } from './lib.js';
import { recordPayment } from './m_payments.js';
import { qrSvg } from '../../shared/ui/qr.js';

export async function billing(el, params) {
  el.append(pageHead('CFO // 02 // BILLING', 'Billing', 'and invoices', []));
  const totals = h('div', { class: 'mono small muted' });
  el.append(tabset([
    { id: 'list', label: 'INVOICES', render: (x) => x.append(totals, dataTable({
      columns: [{ key: 'No1', label: 'INVOICE', mono: true, sort: 'no' }, { key: 'Company1', label: 'CLIENT', sort: 'company' }, { key: 'Type1', label: 'TYPE', sort: 'type' }, { key: 'Period1', label: 'PERIOD', sort: 'period' },
        { label: 'ISSUED', sort: 'issue', render: (i) => fmt.date(i.Issue1) }, { label: 'DUE', sort: 'due', render: (i) => fmt.date(i.Due1) }, { label: 'TOTAL', num: true, sort: 'total', render: (i) => money(i.Total1) },
        { label: 'BALANCE', num: true, sort: 'balance', render: (i) => money(i.Balance1) }, { label: 'STATUS', sort: 'status', render: (i) => [chip(i.Status1), i.notice ? h('div', { style: { marginTop: '4px' } }, flag('A', `CLIENT PAID ${money(i.notice.Amount1)} // CHECK`)) : null] }, { label: 'LATE', render: (i) => (Number(i.daysLate) > 0 ? late(i.daysLate) : '—') }],
      filters: [{ name: 'Status1', label: 'STATUS', options: [{ value: 'open', label: 'OPEN (AR)' }, ...INV_STATUSES] }, { name: 'Type1', label: 'TYPE', options: INV_TYPES }],
      sort: '-issue', load: async (p) => { const r = await get('billing', 'list', p); totals.textContent = `FILTERED TOTAL ${money(r.totals?.total)} · OPEN BALANCE ${money(r.totals?.balance)} (VOID EXCLUDED)`; return r; },
      onRow: (i) => openInvoice(i.INVid1),
    })) },
    app.canAny(['cfo.billing.manage', 'cfo.billing.approve']) ? { id: 'tobill', label: 'TO BILL', render: toBill } : null,
    app.canAny(['cfo.billing.manage', 'cfo.billing.approve']) ? { id: 'monthly', label: 'MONTHLY RUN', render: monthlyRun } : null,
  ]));
  if (params[0] && /^\d+$/.test(params[0])) openInvoice(Number(params[0]));
}

async function toBill(x) {
  const t = await get('billing', 'tobill');
  const mg = app.can('cfo.billing.manage');
  const btn = (label, action, body) => (mg ? h('button', { class: 'sm primary', on: { click: (e) => { e.stopPropagation(); act('billing', action, body, 'DRAFTED', (r) => openInvoice(r.INVid1)); } } }, label) : '—');
  x.append(h('p', { class: 'small muted' }, (app.can('cgo.oneperson') ? 'One-person mode: you can approve your own drafts.' : 'Drafts are created here and approved by someone other than their creator.') + ' Nothing is billed twice: a source already on a non-void invoice is skipped.'),
    h('div', { class: 'grid g2' },
      card('SETUP DEPOSITS // SIGNED, NOT YET INVOICED', simpleTable([{ key: 'No1', label: 'CONTRACT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { label: 'SIGNED', render: (c) => fmt.date(c.Signed1) },
        { label: 'DEPOSIT', num: true, render: (c) => `${money(c.amount)} (${fmt.num(c.DownPct1, 0)}%)` }, { label: 'WAITING', render: (c) => flag(Number(c.days) > 1 ? 'R' : 'G', c.days + ' D') }, { label: '', render: (c) => btn('DRAFT DEPOSIT →', 'create_deposit', { CTRid1: c.CTRid1 }) }], t.deposits, { empty: 'NO DEPOSITS TO BILL' })),
      card('SETUP BALANCES DUE ≤ 30 DAYS', simpleTable([{ key: 'No1', label: 'CONTRACT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { label: 'DUE', render: (c) => fmt.date(c.BalanceDue1) },
        { label: 'BALANCE', num: true, render: (c) => money(c.amount) }, { label: 'ACTIVATION', render: (c) => chip(c.Activation1 || 'None') }, { label: '', render: (c) => btn('DRAFT BALANCE →', 'create_balance', { CTRid1: c.CTRid1 }) }], t.balances, { empty: 'NO BALANCES DUE' })),
      card('COMPLETED MILESTONES', simpleTable([{ key: 'Project', label: 'PROJECT', mono: true }, { key: 'Title1', label: 'MILESTONE' }, { key: 'Company1', label: 'CLIENT' }, { label: 'COMPLETED', render: (m) => fmt.date(m.Completed1) },
        { label: 'AMOUNT', num: true, render: (m) => money(m.Amount1) }, { label: '', render: (m) => btn('DRAFT →', 'create_milestone', { DLVid1: m.DLVid1 }) }], t.milestones, { empty: 'NO MILESTONES TO BILL' })),
      card('CHANGE ORDERS (ONE-TIME LINES ON SIGNED CONTRACTS)', simpleTable([{ key: 'No1', label: 'CONTRACT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { key: 'Description1', label: 'LINE' },
        { label: 'AMOUNT', num: true, render: (l) => money(l.Amount1) }, { label: '', render: (l) => btn('DRAFT →', 'create_change_order', { PLIid1: l.PLIid1 }) }], t.changes, { empty: 'NO CHANGE ORDERS TO BILL' })),
      card(`MONTHLY + BIWEEKLY // ${t.monthly.period}`, h('div', {}, h('div', { class: 'big mono' }, money(t.monthly.total)), h('div', { class: 'small' }, `${t.monthly.contracts} INVOICE(S) READY // DRAFTED AUTOMATICALLY, OR IN THE MONTHLY RUN TAB`))),
      card(app.can('cgo.oneperson') ? 'DRAFTS // CLICK ONE TO APPROVE IT' : 'DRAFTS // APPROVAL BY SOMEONE ELSE', simpleTable([{ key: 'No1', label: 'INVOICE', mono: true }, { key: 'Company1', label: 'CLIENT' }, { key: 'Type1', label: 'TYPE' }, { label: 'TOTAL', num: true, render: (i) => money(i.Total1) },
        { label: 'CREATED BY', render: (i) => (Number(i.Uid1) === Number(app.me.Uid1) && !app.can('cgo.oneperson') ? flag('A', 'YOU // NOT YOUR APPROVAL') : i.CreatedBy) }], t.drafts, { onRow: (i) => openInvoice(i.INVid1), empty: 'NO DRAFTS' })),
      card('APPROVED // MARK SENT', simpleTable([{ key: 'No1', label: 'INVOICE', mono: true }, { key: 'Company1', label: 'CLIENT' }, { key: 'Type1', label: 'TYPE' }, { label: 'TOTAL', num: true, render: (i) => money(i.Total1) }], t.toSend, { onRow: (i) => openInvoice(i.INVid1), empty: 'NOTHING TO SEND' }))));
}

async function monthlyRun(x) {
  const perIn = h('input', { type: 'month', value: thisMonth(), 'aria-label': 'Billing period' });
  const box = h('div', { class: 'stack' });
  const load = async () => {
    box.replaceChildren(h('div', { class: 'muted mono' }, 'LOADING…'));
    const m = await get('billing', 'monthly_preview', { period: perIn.value });
    const ready = m.rows.filter((r) => !r.skip);
    clear(box, m.locked ? banner(`PERIOD ${m.period} IS LOCKED // NO NEW INVOICES IN IT`, 'red') : null,
      h('div', { class: 'row' }, h('strong', { class: 'mono' }, `${ready.length} READY · ${m.rows.length - ready.length} SKIPPED`),
        app.can('cfo.billing.manage') && !m.locked ? h('button', { class: 'sm primary', disabled: !ready.length, on: { click: () => confirmAct(`GENERATE MONTHLY // ${m.period}`, `Drafts ${ready.length} invoice(s). Each needs approval${app.can('cgo.oneperson') ? '' : ' by someone other than you'}, then MARK SENT.`, 'billing', 'generate_monthly', { period: m.period }, { confirmLabel: 'GENERATE DRAFTS →', after: load }) } }, 'GENERATE MONTHLY DRAFTS →') : null),
      simpleTable([{ key: 'No1', label: 'CONTRACT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { key: 'Frequency1', label: 'FREQUENCY' }, { label: 'LINES', render: (r) => r.lines.map((l) => `${l.Description1}${l.billed ? ' (billed ' + l.billed + ')' : ''}`).join(' · ') },
        { label: 'ISSUE / DUE', render: (r) => (r.skip ? '—' : `${fmt.date(r.issue)} / ${fmt.date(r.due)}`) }, { label: 'TOTAL', num: true, render: (r) => money(r.total) }, { label: '', render: (r) => (r.skip ? flag('A', r.skip.toUpperCase()) : flag('G', 'READY')) }], m.rows, { empty: 'NO ACTIVE CONTRACTS' }));
  };
  perIn.addEventListener('change', load);
  x.append(h('p', { class: 'small muted' }, 'This month\'s drafts are made automatically the first time each day that the person who creates invoices opens the ERP. A biweekly client has two invoices a month, each made on its own day. ' + (app.can('cgo.oneperson') ? 'Approve them' : 'Someone else approves them') + ', then MARK SENT. Use the button for a missed month, or to bill again after a VOID.'),
    h('div', { class: 'row' }, h('label', { class: 'mono small' }, 'PERIOD ', perIn)), box);
  await load();
}

export async function openInvoice(id) {
  let i;
  try { i = await get('billing', 'get', { id }); } catch (e) { toast(e.message, 'err'); return; }
  const reopen = () => { d.close(); openInvoice(id); };
  const actions = [
    i.canEdit ? h('button', { class: 'sm', on: { click: () => editDates(i, reopen) } }, 'EDIT DATES →') : null,
    i.canEdit ? h('button', { class: 'sm', on: { click: () => addLine(i, reopen) } }, 'ADD LINE →') : null,
    i.canApprove ? h('button', { class: 'sm primary', disabled: !(Number(i.Total1) > 0), on: { click: () => confirmAct(`APPROVE ${i.No1}`, `Total ${money(i.Total1)}. Approval locks the invoice; a mistake after this is corrected by VOID + a new invoice.`, 'billing', 'approve', { id: i.INVid1 }, { confirmLabel: 'APPROVE →', after: reopen }) } }, 'APPROVE →') : null,
    i.Status1 === 'Draft' && app.can('cfo.billing.approve') && !i.canApprove && Number(i.Uid1) === Number(app.me.Uid1) ? h('span', { class: 'chip a' }, '▲ YOU CREATED IT // SOMEONE ELSE APPROVES') : null,
    i.canSend ? h('button', { class: 'sm primary', on: { click: () => confirmAct(`MARK SENT // ${i.No1}`, 'Record that the invoice was sent to the client (from the company billing mailbox).', 'billing', 'send', { id: i.INVid1 }, { confirmLabel: 'MARK SENT →', after: reopen }) } }, 'MARK SENT →') : null,
    i.canPay ? h('button', { class: 'sm primary', on: { click: () => recordPayment(i, reopen) } }, 'RECORD PAYMENT →') : null,
    i.Status1 !== 'Draft' && i.Status1 !== 'Void' ? h('button', { class: 'sm', on: { click: () => printInvoice(i.INVid1) } }, 'PRINT INVOICE →') : null,
    i.canVoid ? h('button', { class: 'sm', on: { click: () => withReason(`VOID ${i.No1}`, 'billing', 'void', { id: i.INVid1 }, { danger: true, confirmLabel: 'VOID →', text: 'The number is never reused. Allowed only with no payments recorded.', after: reopen }) } }, 'VOID →') : null,
  ];
  const d = drawer({
    title: `${i.No1} // ${i.Company1}`, subtitle: `${i.Type1} · ${i.Status1} · period ${i.Period1}`, actions,
    tabs: [
      { id: 'ov', label: 'INVOICE', render: (x) => put(x, aiRestricted(i.AiLimit1),
        i.locked ? banner('PERIOD LOCKED // THIS INVOICE CANNOT CHANGE; A CORRECTION IS DATED IN AN OPEN PERIOD', 'warn') : null,
        i.Status1 === 'Void' ? banner('VOID // ' + (i.VoidReason1 || ''), 'red') : null,
        i.promise ? banner(`PROMISE TO PAY ${fmt.date(i.promise.Due1)}${i.promise.broken ? ' // BROKEN' : ''}: ${i.promise.Body1}`, i.promise.broken ? 'red' : 'warn') : null,
        i.Type1 === 'Setup Deposit' && i.Status1 !== 'Paid' ? banner('NO PROJECT STARTS BEFORE THIS DEPOSIT IS VERIFIED AND THE CFO AUTHORIZES ACTIVATION', 'warn') : null,
        kv([['CLIENT', `${i.ClientCode} ${i.Legal1 || i.Company1}`], ['CONTRACT', i.ContractNo + ' (' + i.ContractStatus + ')'], ['ISSUED', fmt.date(i.Issue1)], ['DUE', fmt.date(i.Due1)], ['TERMS', i.Terms1 + ' DAYS'],
          ['TOTAL', money(i.Total1)], ['PAID', money(i.Paid1)], ['BALANCE', money(i.Balance1)], ['CREATED BY', i.CreatedBy], ['APPROVED BY', i.ApprovedBy], ['SENT', fmt.date(i.Sent1)], ['CURRENCY', i.Currency1]]),
        i.sdtAsked ? banner(`THE CLIENT ASKED TO USE ${i.sdtAsked} SERVICE DISCOUNT TOKENS (SDT) // RECORD PAYMENT → WITH THE METHOD SDT`, 'warn') : null,
        i.notice ? banner(`CLIENT SAYS PAID ${money(i.notice.Amount1)} // ${fmt.date(i.notice.Paid1)} · ${i.notice.Method1} · REF ${i.notice.Reference1} // CHECK YOUR ACCOUNT, THEN RECORD PAYMENT →`, 'warn') : null,
        card('LINES', simpleTable([{ label: 'PKG', render: (l) => (l.SrvCode ? h('span', { class: 'chip ink' }, l.SrvCode) : '—') }, { key: 'Description1', label: 'DESCRIPTION' }, { key: 'Source1', label: 'SOURCE' },
          { label: 'QTY', num: true, render: (l) => fmt.num(l.Qty1, 2) }, { label: 'RATE', num: true, render: (l) => money(l.Rate1) }, { label: 'AMOUNT', num: true, render: (l) => money(l.Amount1) },
          { label: '', render: (l) => (i.canEdit && Number(l.Amount1) !== 0 ? h('button', { class: 'sm', on: { click: (e) => { e.stopPropagation(); confirmAct('REMOVE LINE', 'The line is zeroed (kept for the audit trail).', 'billing', 'line_remove', { id: i.INVid1, ILNid1: l.ILNid1 }, { after: reopen, danger: true }); } } }, 'REMOVE →') : '') }], i.lines)),
        card('PAYMENTS', simpleTable([{ label: 'PAID', render: (p) => fmt.date(p.Paid1) }, { label: 'AMOUNT', num: true, render: (p) => money(p.Amount1) }, { key: 'Method1', label: 'METHOD' }, { key: 'Reference1', label: 'REFERENCE' }, { key: 'RecordedBy', label: 'RECORDED BY' }],
          [...i.payments, ...(i.notice ? [{ ...i.notice, RecordedBy: flag('A', 'CLIENT // NOT CHECKED YET') }] : [])], { empty: 'NO PAYMENTS YET' })),
        i.commissions && i.commissions.length ? card('COMMISSIONS / ALLOCATION FROM THIS INVOICE', simpleTable([{ label: 'COM', render: (c) => h('span', { class: 'mono' }, 'COM-' + c.COMid1) }, { key: 'Type1', label: 'TYPE' }, { label: 'AMOUNT', num: true, render: (c) => money(c.Amount1) }, { key: 'PayAs1', label: 'PAY AS' }, { label: 'STATUS', render: (c) => chip(c.Status1) }], i.commissions,
          { onRow: (c) => { location.hash = '#/commissions/' + c.COMid1; } })) : null,
        i.sdt ? card('CLIENT SERVICE DISCOUNT TOKENS (SDT)', kv([['ISSUED', money(i.sdt.issued)], ['REDEEMED', money(i.sdt.redeemed)], ['AVAILABLE', money(i.sdt.balance)], ['USABLE ON THIS INVOICE', money(i.sdt.usable ?? i.sdt.balance)]])) : null,
        card('THIRD-PARTY COSTS (ORDER FORM)', h('div', { class: 'small' }, i.thirdParty || 'NONE LISTED // THIRD-PARTY COSTS CANNOT BE BILLED'))) },
      { id: 'rec', label: 'FILES · NOTES · HISTORY', render: (x) => x.append(recordPanels('cfo_invoices_tb1:' + i.INVid1, { canEdit: app.canAny(['cfo.billing.manage', 'cfo.collections.manage']), kinds: ['Evidence', 'Other'], defaultKind: 'Evidence' })) },
    ],
  });
}

async function editDates(i, reopen) {
  const v = await formModal({ title: `DATES // ${i.No1}`, fields: [{ name: 'Issue1', label: 'Issue date', type: 'date', required: true, value: i.Issue1 }, { name: 'Due1', label: 'Due date', type: 'date', required: true, value: i.Due1 }],
    onSubmit: (x) => post('billing', 'update', { id: i.INVid1, ...x }) });
  if (v) { toast('SAVED'); reopen(); }
}

async function addLine(i, reopen) {
  const v = await formModal({ title: `ADD LINE // ${i.No1}`, intro: i.thirdParty ? 'Third-party costs allowed by the order form: ' + i.thirdParty : 'The order form lists no third-party costs: they cannot be billed.',
    fields: [{ name: 'Description1', label: 'Description', required: true, full: true }, { name: 'Qty1', label: 'Quantity', type: 'money', required: true, value: '1' }, { name: 'Rate1', label: 'Rate', type: 'money', required: true },
      { name: 'Source1', label: 'Source', type: 'select', required: true, options: LINE_SOURCES }, { name: 'ThirdParty1', label: 'Third-party cost (pass-through)', type: 'checkbox' }],
    submitLabel: 'ADD →', onSubmit: (x) => post('billing', 'line_add', { id: i.INVid1, ...x }) });
  if (v) { toast('LINE ADDED'); reopen(); }
}

/** HOW TO PAY on the printed invoice: the methods of CFO 03 > PAYMENT QR, with this invoice's amount and number filled in. */
function howToPay(p) {
  const due = p.sdt?.asked ? p.sdt.toPay : p.Balance1;
  return [h('h2', {}, 'How to pay'), h('div', { class: 'payqr-grid' }, p.payQr.map((m) => {
    const text = payText(m, due, p.No1);
    let code;
    try { code = qrSvg(text, { label: `${m.label} payment QR` }); } catch (e) { code = null; }
    return h('div', { class: 'payqr' }, h('div', { class: 'mono' }, m.label), code, m.kind === 'link' ? h('a', { class: 'small', href: text, style: { overflowWrap: 'anywhere' } }, text) : null, m.note ? h('div', { class: 'small' }, m.note) : null);
  }))];
}

/** Printable branded invoice (KAM TEAM header, client, lines, totals, payments, balance due). */
export async function printInvoice(id) {
  let p;
  try { p = await get('billing', 'print', { id }); } catch (e) { toast(e.message, 'err'); return; }
  const tok = p.sdt?.asked || p.sdt?.usable; const hasTok = Number(tok) > 0; // Service Discount Tokens: already asked for, or what can still be used
  const doc = h('article', { class: 'doc' },
    h('div', { class: 'meta' }, `KAM TEAM // INVOICE ${p.No1} // ${p.Status1.toUpperCase()}`),
    h('h1', {}, 'Invoice ' + p.No1),
    h('div', { class: 'meta' }, `ISSUED ${fmt.date(p.Issue1)} · DUE ${fmt.date(p.Due1)} · TERMS ${p.Terms1} DAYS · CONTRACT ${p.ContractNo} · ${p.Currency1 || 'USD'}`),
    h('h2', {}, 'Bill to'),
    h('p', {}, h('strong', {}, p.Legal1 || p.Company1), h('br'), p.Address1 || '', h('br'), p.Country1 || '', h('br'), h('span', { class: 'meta' }, 'CLIENT ' + p.ClientCode)),
    h('h2', {}, p.Type1),
    h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Description'), h('th', { class: 'num' }, 'Qty'), h('th', { class: 'num' }, 'Rate'), h('th', { class: 'num' }, 'Amount'))),
      h('tbody', {}, p.lines.filter((l) => Number(l.Amount1) !== 0).map((l) => h('tr', {}, h('td', {}, l.Description1), h('td', { class: 'num' }, fmt.num(l.Qty1, 2)), h('td', { class: 'num' }, money(l.Rate1)), h('td', { class: 'num' }, money(l.Amount1)))),
        h('tr', { class: 'total' }, h('td', { colspan: 3 }, 'Total'), h('td', { class: 'num' }, money(p.Total1))),
        p.payments.length ? h('tr', {}, h('td', { colspan: 3 }, 'Payments received'), h('td', { class: 'num' }, '− ' + money(p.Paid1))) : null,
        h('tr', { class: 'total' }, h('td', { colspan: 3 }, 'Balance due'), h('td', { class: 'num' }, money(p.Balance1))),
        hasTok ? [h('tr', {}, h('td', { colspan: 3 }, `${p.sdt.asked ? 'Service Discount Tokens (SDT) you asked to use' : 'If you use your Service Discount Tokens (SDT)'}: ${tok} tokens`), h('td', { class: 'num' }, '− ' + money(tok))),
          h('tr', { class: 'total' }, h('td', { colspan: 3 }, p.sdt.asked ? 'Left to pay after your tokens' : 'Left to pay if you use your tokens'), h('td', { class: 'num' }, money(p.sdt.asked ? p.sdt.toPay : p.sdt.left)))] : null)),
    hasTok ? h('div', { class: 'legal' }, '1 token = US$1 off. To use them, open 04 INVOICES in the client portal, press PAY →, then USE MY TOKENS →. Tokens are a discount, never cash.') : null,
    p.payments.length ? [h('h2', {}, 'Payments'), h('table', {}, h('tbody', {}, p.payments.map((x) => h('tr', {}, h('td', {}, fmt.date(x.Paid1)), h('td', {}, x.Method1 === 'SDT' ? 'Service Discount Tokens (SDT)' : x.Method1), h('td', { class: 'num' }, money(x.Amount1))))))] : null,
    p.Type1 === 'Setup Deposit' ? h('div', { class: 'legal' }, `This is the ${fmt.num(p.DownPct1, 0)}% setup deposit due on signing. Work starts after it is received.`) : null,
    p.payQr?.length ? howToPay(p) : null,
    h('div', { class: 'legal' }, 'Please quote the invoice number with your payment. KAM TEAM never asks for card numbers or passwords by email or chat.'),
    h('div', { class: 'meta', style: { marginTop: '18px' } }, `Printed ${todayIso()}`));
  modal({ title: `PRINT PREVIEW // ${p.No1}`, wide: true, body: doc, footer: [h('button', { class: 'primary', on: { click: () => printDoc(doc) } }, 'PRINT →')] });
}
