// CGO 04 // CONTRACTS: Master Service Agreement + Order Form. Draft -> compliance review (CFO) -> sent -> MARK SIGNED
// (signed Contract file; DPA for regulated clients) -> ACTIVATION to the CFO ("AWAITING 50% DEPOSIT + CFO AUTHORIZATION").
// Sales handover checklist, renewals at 90 / 60 / 30 days, END CONTRACT (EndReason1), values locked after signing.
import { h, fmt, confirmModal, chip, card, kv, pageHead, tabset, dataTable, drawer, formModal, toast, simpleTable, checklist, put } from '../../shared/ui/ui.js';
import { app, get, post } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { act, withReason, money, flag, banner, CTR_STATUSES, FREQUENCIES, CADENCES, END_REASONS, ORDER_FIELDS, NO_GUARANTEE, partsText, endText, whenField, showWhen } from './lib.js';

export async function contracts(el, params) {
  el.append(pageHead('CGO // 04 // CONTRACTS', 'Contracts', 'and renewals', []));
  el.append(tabset([
    { id: 'list', label: 'CONTRACTS', render: (x) => x.append(dataTable({
      columns: [{ key: 'No1', label: 'CONTRACT', mono: true, sort: 'no' }, { key: 'Company1', label: 'CLIENT', sort: 'company' }, { label: 'STATUS', sort: 'status', render: (c) => chip(c.Status1) },
        { label: 'TERM', sort: 'start', render: (c) => `${fmt.date(c.Start1)} → ${endText(c)}` }, { label: 'SETUP', num: true, render: (c) => money(c.Setup1) }, { label: 'MRR', num: true, sort: 'mrr', render: (c) => money(c.MRR1) },
        { label: 'TOTAL', num: true, sort: 'total', render: (c) => money(c.Total1) }, { label: 'ACTIVATION', render: (c) => (c.Status1 === 'Signed' ? (c.Activation1 === 'Approved' ? chip('Approved') : flag('A', Number(c.DownPct1) === 0 ? 'AWAITING CFO' : 'AWAITING DEPOSIT + CFO')) : '—') }, { key: 'AcctName', label: 'ACCOUNT MANAGER' }],
      filters: [{ name: 'Status1', label: 'STATUS', options: [{ value: 'live', label: 'LIVE (SIGNED, NOT ENDED)' }, { value: 'pipeline', label: 'BEFORE SIGNATURE' }, { value: 'awaiting', label: 'AWAITING ACTIVATION' }, ...CTR_STATUSES] }],
      sort: '-no', load: (p) => get('contracts', 'list', p), onRow: (c) => openContract(c.CTRid1),
    })) },
    { id: 'renew', label: 'RENEWALS 90 / 60 / 30', render: renewals },
  ]));
  if (params[0]) openContract(Number(params[0]));
}

async function renewals(x) {
  const rows = await get('contracts', 'renewals');
  x.append(h('p', { class: 'small muted' }, 'Client Success + CFO renewal review: contracts ending in the next 90 days. Create the renewal deal early; a contract that ends with no active contract left makes the client Former and sends ACCESS_REVOKE to the CTO.'));
  for (const b of [30, 60, 90]) {
    x.append(card(`ENDING IN ≤ ${b} DAYS`, simpleTable([{ key: 'No1', label: 'CONTRACT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { label: 'ENDS', render: (c) => fmt.date(c.End1) },
      { label: 'DAYS', num: true, render: (c) => flag(b === 30 ? 'R' : 'A', c.daysLeft + ' D') }, { label: 'MRR', num: true, render: (c) => money(c.MRR1) }, { label: 'AUTO-RENEW', render: (c) => (Number(c.AutoRenew1) ? `YES (${c.NoticeDays1} D NOTICE)` : 'NO') },
      { key: 'AcctName', label: 'ACCOUNT MANAGER' }, { label: 'RENEWAL DEAL', render: (c) => (c.renewalDeal ? h('a', { href: '#/pipeline/' + c.renewalDeal }, 'DEAL-' + c.renewalDeal) : app.can('cgo.pipeline.manage') ? h('button', { class: 'sm', on: { click: (e) => { e.stopPropagation(); act('contracts', 'renewal_deal', { id: c.CTRid1 }, 'CREATED', (r) => { location.hash = '#/pipeline/' + r.DEALid1; }); } } }, 'CREATE RENEWAL DEAL →') : 'NONE') }],
    rows.filter((c) => Number(c.bucket) === b), { empty: 'NONE', onRow: (c) => openContract(c.CTRid1) })));
  }
}

export async function openContract(id) {
  let c;
  try { c = await get('contracts', 'get', { id }); } catch (e) { toast(e.message, 'err'); return; }
  const reopen = () => { d.close(); openContract(id); };
  const o = c.order || {}; const solo = app.can('cgo.oneperson') && app.can('cfo.approvals.decide');
  const reviewOk = c.review && c.review.Status1 === 'Approved';
  const actions = [
    c.canManage && c.Status1 === 'Draft' ? h('button', { class: 'sm', on: { click: () => editOrder(c, reopen) } }, 'EDIT ORDER FORM →') : null,
    c.canManage && c.Status1 === 'Draft' ? h('button', { class: 'sm primary', disabled: c.gaps.length > 0, title: c.gaps.join(' · '), on: { click: () => finalCheck(c, reopen) } }, solo ? 'CHECK AND APPROVE CONTRACT →' : 'SEND FOR COMPLIANCE REVIEW →') : null,
    c.canManage && c.Status1 === 'Compliance Review' && reviewOk ? h('button', { class: 'sm primary', on: { click: () => act('contracts', 'send', { id: c.CTRid1 }, 'SENT', reopen) } }, 'SEND FOR SIGNATURE →') : null,
    c.canManage && c.Status1 === 'Sent' && !c.clientSigned && !Number(o.accountTerms) ? h('button', { class: 'sm', title: 'Adds Account ownership and admin access + Milestones and deliverables, then sends the new PDF to the client portal', on: { click: () => act('contracts', 'refresh_terms', { id: c.CTRid1 }, 'UPDATED', reopen) } }, 'UPDATE TO NEW TERMS →') : null,
    c.canSign && c.Status1 === 'Sent' ? h('button', { class: 'sm primary', disabled: c.signGaps.length > 0, title: c.signGaps.join(' · '), on: { click: () => signContract(c, reopen) } }, 'MARK SIGNED →') : null,
    solo && c.awaiting && app.can('coo.projects.activate') ? h('a', { class: 'btn sm primary', href: '../coo/#/onboarding' }, 'START CLIENT →') : null,
    c.canManage && ['Draft', 'Compliance Review', 'Sent'].includes(c.Status1) ? h('button', { class: 'sm', on: { click: () => withReason(`CANCEL ${c.No1}`, 'contracts', 'cancel', { id: c.CTRid1 }, { danger: true, after: reopen }) } }, 'CANCEL CONTRACT →') : null,
    app.can('cgo.pipeline.manage') && c.Status1 === 'Signed' && !c.renewalDeal ? h('button', { class: 'sm', on: { click: () => act('contracts', 'renewal_deal', { id: c.CTRid1 }, 'CREATED', (r) => { d.close(); location.hash = '#/pipeline/' + r.DEALid1; }) } }, 'CREATE RENEWAL DEAL →') : null,
    c.canSign && c.Status1 === 'Signed' ? h('button', { class: 'sm', on: { click: () => endContract(c, reopen) } }, 'END CONTRACT →') : null,
  ];
  const d = drawer({
    title: `${c.No1} // ${c.Company1}`, subtitle: `${c.Status1} · ${fmt.date(c.Start1)} → ${endText(c)}`, actions,
    tabs: [
      { id: 'ov', label: 'ORDER FORM', render: (x) => put(x, c.awaiting ? banner(c.noSetup ? 'AWAITING CFO AUTHORIZATION // MONTHLY FEE ONLY, NO SETUP FEE' : c.noDeposit ? 'AWAITING CFO AUTHORIZATION // NO SETUP DEPOSIT ON THIS CONTRACT' : 'AWAITING 50% DEPOSIT + CFO AUTHORIZATION', 'warn') : null,
        c.syncNote ? banner(c.syncNote.toUpperCase(), 'red') : null,
        c.clientSigned && c.Status1 === 'Sent' ? banner(`THE CLIENT SIGNED IN THE PORTAL ON ${fmt.date(c.clientSigned.FILdate1)} // THE SIGNED PDF IS IN FILES. CLICK MARK SIGNED →`) : null,
        c.Status1 === 'Sent' && !c.files.includes('Contract') ? banner(c.inPortal ? 'WAITING FOR THE CLIENT TO SIGN IN THE PORTAL (08) // SIGNED ON PAPER INSTEAD? UPLOAD THE COPY IN FILES · NOTES · HISTORY' : 'THE CLIENT HAS NO LOGIN OR NO PORTAL COPY OF THIS CONTRACT // UPLOAD THE SIGNED COPY IN FILES · NOTES · HISTORY', 'warn') : null,
        Number(c.Regulated1) ? banner('REGULATED CLIENT // SIGNED DPA / HIPAA BAA REQUIRED TO SIGN (KT-IT-004 §1)', 'warn') : null,
        c.AiLimit1 ? banner('AI LIMIT // ' + c.AiLimit1, '') : null,
        ['Signed', 'Ended'].includes(c.Status1) ? h('p', { class: 'small muted' }, 'VALUES ARE LOCKED AFTER SIGNING // A CHANGE IS A CHANGE ORDER: A NEW PROPOSAL AND CONTRACT') : null,
        kv([['CLIENT', h('a', { href: '#/clients/' + c.CLIid1 }, `${c.ClientCode} ${c.Company1}`)], ['PROPOSAL', h('a', { href: '#/proposals/' + c.PROid1 }, `PRO-${c.PROid1} v${c.ProVersion} (${c.ProStatus})`)], ['OWNER', c.OwnerName],
          ['SETUP', c.noSetup ? 'NONE // MONTHLY FEE ONLY' : money(c.Setup1)], ...(c.noSetup ? [['DEPOSIT', 'NONE // NOTHING IS PAID BEFORE WORK STARTS']] : c.noDeposit ? [['SETUP DEPOSIT', 'NONE'], ['SETUP FEE IS PAID', `${partsText(c.parts, c.plan)} // ON THE FIRST ${c.parts} BIWEEKLY INVOICES`], ['FIRST BIWEEKLY INVOICE', fmt.date(c.BalanceDue1)]] : [['DOWN PAYMENT', `${fmt.num(c.DownPct1, 2)}% = ${money(c.deposit)}`], ['SETUP BALANCE DUE', fmt.date(c.BalanceDue1)]]), ['MONTHLY FEE', money(c.MRR1)], ['MONTHLY BILLING START', fmt.date(c.MonthlyStart1)],
          [c.End1 ? 'CONTRACT TOTAL' : 'TOTAL, FIRST 12 MONTHS', money(c.Total1)], ['BILLING FREQUENCY', c.plan && Number(c.MRR1) ? `${c.Frequency1} // ${money(c.plan.half)} TWICE A MONTH` : c.Frequency1], ['PAYMENT TERMS', c.Terms1 + ' DAYS'], ['REPORTING CADENCE', c.Cadence1], ['TERM', c.End1 ? 'FIXED' : `ONGOING // NO END DATE, ${c.NoticeDays1} DAYS NOTICE TO END IT`], ['AUTO-RENEW', !c.End1 ? 'NOT NEEDED' : Number(c.AutoRenew1) ? `YES (${c.NoticeDays1} DAYS NOTICE)` : 'NO'],
          ['SIGNED', fmt.date(c.Signed1)], ['END REASON', c.EndReason1], ['DAYS LEFT', c.daysLeft ?? '—']]),
        card('PACKAGES (FROM THE PROPOSAL LINES)', simpleTable([{ label: 'PACKAGE', render: (l) => h('span', { class: 'chip ink' }, l.SrvCode) }, { key: 'Description1', label: 'ITEM' }, { key: 'Billing1', label: 'BILLING' }, { label: 'AMOUNT', num: true, render: (l) => money(l.Amount1) }], c.lines)),
        card('TERMS (ORDER1)', kv([...ORDER_FIELDS.map(([k, l]) => [l.toUpperCase(), o[k]]), ['NO GUARANTEE', o.noGuarantee || NO_GUARANTEE]]))) },
      { id: 'st', label: 'STATUS', render: (x) => put(x, c.gaps.length ? card('ORDER FORM GAPS (BLOCK COMPLIANCE REVIEW)', checklist(c.gaps.map((g) => ({ label: g, ok: false })))) : null,
        ['Sent', 'Compliance Review', 'Draft'].includes(c.Status1) ? card('BEFORE SIGNING', checklist([{ label: 'Signed contract uploaded (Kind Contract)', ok: c.files.includes('Contract') },
          Number(c.Regulated1) ? { label: 'Signed DPA / HIPAA BAA uploaded (Kind DPA)', ok: c.files.includes('DPA') } : null, { label: 'Compliance review approved by the CFO', ok: !!reviewOk }].filter(Boolean))) : null,
        card('COMPLIANCE REVIEW // CFO', c.review ? h('div', {}, chip(c.review.Status1), h('span', { class: 'mono small' }, ' TSK-' + c.review.TSKid1 + ' · ' + (c.review.Done1 ? fmt.dt(c.review.Done1) : 'DUE ' + fmt.dt(c.review.Due1))), c.review.Note1 ? h('div', { class: 'small', style: { whiteSpace: 'pre-wrap' } }, c.review.Note1) : null) : h('span', { class: 'chip grey' }, 'NOT REQUESTED YET')),
        card('ACTIVATION // CFO', c.activation ? h('div', {}, chip(c.activation.Status1), h('span', { class: 'mono small' }, ' TSK-' + c.activation.TSKid1), c.activation.Note1 ? h('div', { class: 'small', style: { whiteSpace: 'pre-wrap' } }, c.activation.Note1) : null) : h('span', { class: 'chip grey' }, 'CREATED WHEN THE CONTRACT IS MARKED SIGNED'))) },
      c.checklist.length ? { id: 'hand', label: 'SALES HANDOVER', render: (x) => x.append(h('p', { class: 'small muted' }, 'QA Reviewer Manual §04, completed by the Sales Coordinator. Each item is checked from the data.'), checklist(c.checklist)) } : null,
      c.invoices ? { id: 'bill', label: 'BILLING', render: (x) => x.append(h('div', { class: 'small muted' }, 'READ-ONLY // FROM THE CFO SYSTEM'), simpleTable([{ key: 'No1', label: 'INVOICE', mono: true }, { key: 'Type1', label: 'TYPE' }, { key: 'Period1', label: 'PERIOD' },
        { label: 'DUE', render: (i) => fmt.date(i.Due1) }, { label: 'TOTAL', num: true, render: (i) => money(i.Total1) }, { label: 'BALANCE', num: true, render: (i) => money(i.Balance1) }, { label: 'STATUS', render: (i) => chip(i.Status1) }], c.invoices, { empty: 'NO INVOICES YET' })) } : null,
      { id: 'rec', label: 'FILES · NOTES · HISTORY', render: (x) => x.append(recordPanels('cgo_contracts_tb1:' + c.CTRid1, { canEdit: c.canManage || c.canSign, kinds: ['Contract', 'Order Form', 'NDA', 'DPA', 'Other'], defaultKind: 'Contract' })) },
    ],
  });
}

/** The last look before the order form locks. Warnings do not block, but they must be seen. */
async function finalCheck(c, reopen) {
  const list = c.finalCheck || []; const bad = list.filter((x) => x.warn);
  const show = (x) => (x.money ? money(x.value) : String(x.value).replace(/\d{4}-\d\d-\d\d/g, (d) => fmt.date(d)));
  const ok = await confirmModal({ title: `FINAL CHECK // ${c.No1}`, danger: bad.length > 0, confirmLabel: bad.length ? 'SEND IT ANYWAY →' : 'ALL CORRECT, CONTINUE →',
    body: h('div', { class: 'stack' }, bad.length ? banner(`${bad.length} THING${bad.length > 1 ? 'S DO' : ' DOES'} NOT MATCH // CLICK CANCEL, THEN EDIT ORDER FORM TO FIX`, 'red') : h('p', {}, 'After this the order form is locked. Read it once more.'),
      simpleTable([{ key: 'label', label: 'ITEM' }, { label: 'ON THE CONTRACT', render: show }, { label: 'CHECK', render: (x) => (x.warn ? h('div', {}, flag('R', 'LOOK'), ' ' + x.warn) : flag('G', 'OK')) }], list)) });
  if (ok) act('contracts', 'send_compliance', { id: c.CTRid1, Checked1: 1 }, 'SENT', reopen);
}

async function editOrder(c, reopen) {
  const o = c.order || {};
  const asking = formModal({ title: `ORDER FORM // ${c.No1}`, wide: true, intro: 'Setup, monthly fee and total come from the proposal lines and the term (computed by the server). The no-guarantee clause is always included.',
    fields: [
      { name: 'Start1', label: 'Start', type: 'date', required: true, value: c.Start1 }, { name: 'End1', label: 'End (initial term)', type: 'date', value: c.End1, hint: 'EMPTY = ONGOING, NO END DATE // THE TERM TEXT FOLLOWS' },
      c.noSetup ? null : { name: 'BalanceDue1', label: c.noDeposit ? 'First biweekly invoice' : 'Remaining setup balance due', type: 'date', value: c.BalanceDue1 }, ...(c.noDeposit && c.plan && Number(c.MRR1) > 0 ? [whenField(c.parts, c.plan, 'date')] : []), { name: 'MonthlyStart1', label: 'Monthly billing start', type: 'date', value: c.MonthlyStart1 },
      { name: 'Frequency1', label: 'Billing frequency', type: 'select', required: true, options: c.noDeposit ? ['Biweekly'] : FREQUENCIES, value: c.Frequency1, hint: c.noDeposit ? 'NO SETUP DEPOSIT: AGREED ON THE PROPOSAL' : 'BIWEEKLY = 2 INVOICES A MONTH, HALF OF THE MONTHLY FEE EACH' }, { name: 'Terms1', label: 'Payment terms (days)', type: 'number', required: true, value: c.Terms1 },
      { name: 'Cadence1', label: 'Reporting cadence', type: 'select', required: true, options: CADENCES, value: c.Cadence1 }, { name: 'NoticeDays1', label: 'Notice days', type: 'number', value: c.NoticeDays1 },
      { name: 'AutoRenew1', label: 'Auto-renew', type: 'checkbox', value: c.AutoRenew1 },
      ...ORDER_FIELDS.map(([k, l]) => ({ name: 'o_' + k, label: l, type: 'textarea', rows: 2, value: o[k] || '', required: true })),
    ], onSubmit: (x) => {
      const order = {}; const body = { id: c.CTRid1 };
      for (const [k, val] of Object.entries(x)) { if (k.startsWith('o_')) order[k.slice(2)] = val; else body[k] = val === '' ? null : val; }
      return post('contracts', 'update', { ...body, Order1: JSON.stringify(order) });
    } });
  showWhen();
  const v = await asking;
  if (v) { toast('ORDER FORM SAVED'); reopen(); }
}

async function signContract(c, reopen) {
  const v = await formModal({ title: `MARK SIGNED // ${c.No1}`, intro: 'Sets the deal to Closed Won, the client to Onboarding and sends ACTIVATION to the CFO. Values are locked from now on.',
    fields: [{ name: 'Signed1', label: 'Signed on', type: 'date', required: true, value: c.clientSigned ? c.clientSigned.FILdate1.slice(0, 10) : new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10) }], submitLabel: 'MARK SIGNED →', onSubmit: (x) => post('contracts', 'sign', { id: c.CTRid1, ...x }) });
  if (v) { toast(v.message || 'SIGNED', 'warn'); reopen(); }
}

async function endContract(c, reopen) {
  const v = await formModal({ title: `END CONTRACT // ${c.No1}`, intro: 'If the client has no active contract left, it becomes Former and the CTO receives ACCESS_REVOKE (access removal and handover).',
    fields: [{ name: 'EndReason1', label: 'End reason', type: 'select', required: true, options: END_REASONS }, { name: 'End1', label: 'End date', type: 'date', required: true, value: new Date().toISOString().slice(0, 10) },
      { name: 'Note1', label: 'What happened (audit log)', type: 'textarea', required: true }], submitLabel: 'END CONTRACT →', onSubmit: (x) => post('contracts', 'end', { id: c.CTRid1, ...x }) });
  if (v) { toast(v.message || 'ENDED', 'warn'); reopen(); }
}
