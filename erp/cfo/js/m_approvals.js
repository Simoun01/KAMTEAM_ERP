// CFO 01 // APPROVALS: CONTRACT_REVIEW (CFO decides; a Compliance recommendation is optional), DISCOUNT (margin impact),
// TOOL_COST (system profile without vault columns + tool spend), ACTIVATION (the 5-point gate: no project starts before the
// 50% deposit is verified AND the CFO authorizes). PAYROLL / FINAL_PAY are decided in 05. Financial decisions belong to
// the CFO alone; nobody approves their own request.
import { h, fmt, chip, card, kv, pageHead, dataTable, drawer, formModal, toast, simpleTable, checklist, countdown, aiRestricted, put } from '../../shared/ui/ui.js';
import { app, get, post } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { withReason, money, flag, banner, TASK_TYPES } from './lib.js';

export async function approvals(el, params) {
  el.append(pageHead('CFO // 01 // APPROVALS', 'Approvals', 'CFO decides', []));
  const counts = h('div', { class: 'grid g5' });
  el.append(counts);
  el.append(dataTable({
    columns: [{ label: 'TASK', sort: 'created', render: (t) => h('span', { class: 'mono' }, 'TSK-' + t.TSKid1) }, { label: 'TYPE', sort: 'type', render: (t) => h('span', { class: 'chip ink' }, t.Type1) },
      { key: 'Title1', label: 'REQUEST' }, { key: 'FromName', label: 'FROM' }, { label: 'DUE', sort: 'due', render: (t) => (t.Status1 === 'Open' ? countdown(t.Due1) : fmt.dt(t.Done1)) },
      { label: 'STATUS', sort: 'status', render: (t) => chip(t.Status1) },
      { label: 'READINESS', render: (t) => (t.gate ? h('span', { class: 'mono small' }, t.gate.map((ok) => (ok ? '●' : '■')).join(' '), ' ', t.gate.every(Boolean) ? flag('G', 'GATE PASSES') : flag('R', 'BLOCKED'))
        : t.Type1 === 'CONTRACT_REVIEW' ? (t.recommended ? flag(String(t.recommended).includes('APPROVE') ? 'G' : 'R', String(t.recommended).slice(0, 18)) : flag('G', 'READY TO DECIDE')) : '—') }],
    filters: [{ name: 'Status1', label: 'STATUS', options: [{ value: 'open', label: 'OPEN' }, { value: 'decided', label: 'DECIDED' }, 'Approved', 'Rejected', 'Done'] }, { name: 'Type1', label: 'TYPE', options: TASK_TYPES }],
    initialFilters: { Status1: 'open' },
    load: async (p) => {
      const r = await get('approvals', 'list', p);
      counts.replaceChildren(...(r.counts || []).map((c) => h('div', { class: 'card stat' + (Number(c.overdue) ? ' key' : '') }, h('div', { class: 'big' }, c.n), h('div', { class: 'caption mono' }, c.Type1), Number(c.overdue) ? h('div', { class: 'small' }, c.overdue + ' OVERDUE') : null)));
      return r;
    },
    onRow: (t) => openApproval(t.TSKid1),
    empty: 'NO OPEN ITEMS // QUEUE CLEAR',
  }));
  if (params[0]) openApproval(Number(params[0]));
}

/** Written exception: work starts now, the deposit is due by a date. */
async function startNow(t, done) {
  const r = await formModal({ title: 'START NOW, BILL LATER', submitLabel: 'START NOW →',
    intro: 'An exception to "deposit first". The COO can start the project at once. The deposit is still invoiced and owed; a follow-up task stays open until it is paid.', fields: [
      { name: 'PayBy1', label: 'Deposit must be paid by', type: 'date', hint: 'Empty = 14 days from today' },
      { name: 'Note1', label: 'Reason (kept in the audit log)', type: 'textarea', required: true }],
    onSubmit: (v) => post('approvals', 'start_now', { CTRid1: Number(String(t.Ref1).split(':')[1]), ...v }) });
  if (r) { toast(r.message); done(); }
}

export async function openApproval(id) {
  let t;
  try { t = await get('approvals', 'get', { id }); } catch (e) { toast(e.message, 'err'); return; }
  const reopen = () => { d.close(); openApproval(id); };
  const open = t.Status1 === 'Open';
  const gateOk = t.gate ? t.gate.allOk : true;
  const decide = (decision) => withReason(`${decision === 'Approved' ? 'APPROVE' : 'REJECT'} // TSK-${t.TSKid1} ${t.Type1}`, 'approvals', 'decide', { id: t.TSKid1, Decision1: decision },
    { label: decision === 'Approved' ? 'Decision note (optional, kept with the task)' : 'Reason for rejection (sent back to the requester)', required: decision !== 'Approved', danger: decision !== 'Approved',
      confirmLabel: decision === 'Approved' ? (t.Type1 === 'ACTIVATION' ? 'AUTHORIZE ACTIVATION →' : 'APPROVE →') : 'REJECT →', after: reopen,
      text: t.Type1 === 'ACTIVATION' && decision === 'Approved' ? 'All checks pass. Authorizing activation lets the COO start the project.' : t.Type1 === 'ACTIVATION' ? 'The Collection Officer receives an ISSUE to follow up.' : '' });
  const actions = open ? [
    t.decideIn ? h('a', { class: 'btn sm primary', href: `#/expenses/${t.Type1 === 'PAYROLL' ? 'payroll' : 'finalpay'}/${t.TSKid1}` }, 'OPEN IN 05 // PAYROLL →') : null,
    t.canRecommend ? h('button', { class: 'sm', on: { click: () => recommend(t, reopen) } }, 'RECORD RECOMMENDATION →') : null,
    t.canDecide && !t.decideIn ? h('button', { class: 'sm primary', disabled: !gateOk, title: !gateOk ? 'Every gate check must pass' : '', on: { click: () => decide('Approved') } },
      t.Type1 === 'ACTIVATION' ? 'AUTHORIZE ACTIVATION →' : 'APPROVE →') : null,
    t.canDecide && t.Type1 === 'ACTIVATION' && !gateOk && !t.gate?.noDeposit ? h('button', { class: 'sm', on: { click: () => startNow(t, reopen) } }, 'START NOW, BILL LATER →') : null,
    t.canDecide && !t.decideIn ? h('button', { class: 'sm', on: { click: () => decide('Rejected') } }, 'REJECT →') : null,
    t.Type1 === 'ACTIVATION' && app.canAny(['cfo.approvals.decide', 'cfo.payments.verify']) ? h('button', { class: 'sm', on: { click: () => withReason(`HOLD // TSK-${t.TSKid1}`, 'approvals', 'hold', { id: t.TSKid1 }, { label: 'What is missing (the Collection Officer follows up)', confirmLabel: 'PUT ON HOLD →', after: reopen }) } }, 'HOLD →') : null,
  ] : [];
  const head = [
    !open ? banner(`${t.Status1.toUpperCase()} BY ${t.DoneName || '—'} · ${fmt.dt(t.Done1)} // A DECISION IS FINAL; A CORRECTION IS A NEW TASK`, t.Status1 === 'Rejected' ? 'red' : '') : null,
    open && !t.canDecide && app.can('cfo.approvals.decide') && Number(t.Uid1) === Number(app.me.Uid1) ? banner('NO SELF-APPROVAL // YOU CREATED THIS REQUEST', 'red') : null,
    t.samePerson ? banner('ONE-PERSON MODE // YOU CREATED THIS REQUEST. THE HISTORY WILL SHOW THE SAME PERSON APPROVED IT', 'warn') : null,
    aiRestricted(t.aiLimit),
    kv([['TYPE', t.Type1], ['FROM', `${t.FromName} (${String(t.FromSys1).toUpperCase()})`], ['REQUESTED', fmt.dt(t.TSKdate1)], ['DUE', open ? countdown(t.Due1) : fmt.dt(t.Due1)], ['REFERENCE', h('span', { class: 'mono' }, t.Ref1)]]),
    t.Note1 ? card('REQUEST NOTE', h('div', { style: { whiteSpace: 'pre-wrap' } }, t.Note1)) : null,
  ];
  const body = { CONTRACT_REVIEW: contractReview, DISCOUNT: discount, TOOL_COST: toolCost, ACTIVATION: activation }[t.Type1];
  const d = drawer({
    title: `TSK-${t.TSKid1} // ${t.Type1}`, subtitle: t.Title1, actions,
    tabs: [
      { id: 'ov', label: 'DECISION', render: (x) => put(x, ...head, body ? body(t) : h('p', {}, 'Decided in 05 // EXPENSES, PAYROLL & PAYABLES.'),
        t.notes && t.notes.length ? card('REVIEW NOTES', simpleTable([{ label: 'WHEN', render: (n) => fmt.dt(n.NOTdate1) }, { key: 'Author', label: 'BY' }, { key: 'Type1', label: 'TYPE' }, { label: 'NOTE', render: (n) => h('div', { style: { whiteSpace: 'pre-wrap' } }, n.Body1) }], t.notes)) : null) },
      { id: 'rec', label: 'FILES · NOTES · HISTORY', render: (x) => x.append(recordPanels('tasks_tb1:' + t.TSKid1, { canEdit: open, kinds: ['Evidence', 'Contract', 'Order Form', 'Other'], defaultKind: 'Evidence' })) },
    ],
  });
}

function contractReview(t) {
  const c = t.contract; const cp = t.compliance; const o = c.order || {};
  return h('div', { class: 'stack' },
    Number(c.Regulated1) ? banner('REGULATED CLIENT // SIGNED DPA / HIPAA BAA REQUIRED BEFORE SIGNATURE', 'warn') : null,
    t.recommendation ? card('COMPLIANCE RECOMMENDATION', h('div', {}, h('div', { class: 'mono small' }, `${t.recommendation.Author} · ${fmt.dt(t.recommendation.NOTdate1)}`), h('div', { style: { whiteSpace: 'pre-wrap' } }, t.recommendation.Body1)))
      : null,
    card('COMPLIANCE CHECKLIST', checklist(cp.items)),
    card('FEES VS OFFICIAL PACKAGE PRICES', simpleTable([{ label: 'PACKAGE', render: (l) => h('span', { class: 'chip ink' }, l.SrvCode || '—') }, { key: 'Description1', label: 'LINE' }, { key: 'Billing1', label: 'BILLING' },
      { label: 'RATE', num: true, render: (l) => money(l.Rate1) }, { label: 'LIST', num: true, render: (l) => (l.matches === null ? '—' : money(l.Billing1 === 'Setup' ? l.ListSetup : l.ListMonthly)) }, { label: '', render: (l) => (l.matches ? flag('G', 'MATCHES') : l.matches === null ? flag('', l.PkgName1 ? 'CUSTOM PRICE' : 'EXTRA') : flag('R', 'DIFFERS')) }], cp.lines)),
    card('CONTRACT', kv([['CONTRACT', c.No1], ['CLIENT', `${c.ClientCode} ${c.Company1}`], ['TERM', `${fmt.date(c.Start1)} → ${c.End1 ? fmt.date(c.End1) : 'ONGOING (NO END DATE)'}`], ['SETUP', money(c.Setup1)], ['DOWN PAYMENT', fmt.pct(c.DownPct1, 2)],
      ['MONTHLY', money(c.MRR1)], ['TOTAL', money(c.Total1)], ['TERMS', c.Terms1 + ' DAYS'], ['AUTO-RENEW', Number(c.AutoRenew1) ? `YES (${c.NoticeDays1} D NOTICE)` : 'NO'],
      ['CANCELLATION', o.cancellation], ['REFUND', o.refund], ['LIABILITY', o.liability], ['LAW', o.law], ['THIRD-PARTY COSTS', o.thirdPartyCosts], ['NO GUARANTEE', o.noGuarantee]])),
    card('CONTRACT FILES', simpleTable([{ key: 'Kind1', label: 'KIND' }, { key: 'Name1', label: 'FILE' }, { label: 'UPLOADED', render: (f) => fmt.dt(f.FILdate1) }], cp.files, { empty: 'NO FILES ON THE CONTRACT YET' })));
}

function discount(t) {
  const p = t.proposal; const m = p.impact;
  const over = Number(m.discountPct) > Number(m.threshold);
  return h('div', { class: 'stack' },
    over ? banner(`DISCOUNT ${fmt.pct(m.discountPct, 2)} IS ABOVE THE ${m.threshold}% THRESHOLD // CFO APPROVAL REQUIRED`, 'warn') : null,
    h('div', { class: 'grid g4' },
      h('div', { class: 'card stat' }, h('div', { class: 'big' }, money(m.discountAmount)), h('div', { class: 'caption mono' }, `DISCOUNT ${fmt.pct(m.discountPct, 2)} ON SETUP ${money(m.setup)}`)),
      h('div', { class: 'card stat' }, h('div', { class: 'big' }, money(m.setupAfter)), h('div', { class: 'caption mono' }, 'SETUP AFTER DISCOUNT')),
      h('div', { class: 'card stat key' }, h('div', { class: 'big' }, `${fmt.pct(m.grossMarginPct, 2)} → ${fmt.pct(m.grossMarginAfterPct, 2)}`), h('div', { class: 'caption mono' }, 'GROSS MARGIN ON SETUP (BEFORE → AFTER)')),
      h('div', { class: 'card stat' }, h('div', { class: 'big' }, money(m.deposit)), h('div', { class: 'caption mono' }, Number(p.SetupParts1) ? 'NO SETUP DEPOSIT // BIWEEKLY' : '50% DEPOSIT AFTER DISCOUNT'))),
    card('PROPOSAL', kv([['PROPOSAL', `PRO-${p.PROid1} v${p.Version1}`], ['CLIENT', p.Company1], ['DEAL', p.DealTitle], ['OWNER', p.OwnerName], ['SUBTOTAL', money(p.Subtotal1)], ['TOTAL', money(p.Total1)], ['VALID UNTIL', fmt.date(p.Valid1)]])),
    card('LINES', simpleTable([{ label: 'PACKAGE', render: (l) => h('span', { class: 'chip ink' }, l.SrvCode || '—') }, { key: 'Description1', label: 'LINE' }, { key: 'Billing1', label: 'BILLING' }, { label: 'AMOUNT', num: true, render: (l) => money(l.Amount1) }], p.lines)),
    h('div', { class: 'small muted' }, `GROSS PROFIT LOST ${money(m.grossProfitLost)} // MARGIN USES THE LATEST PUBLISHED GROSS MARGIN`));
}

function toolCost(t) {
  const s = t.system || {};
  return h('div', { class: 'stack' },
    s.PersonalData1 && Number(s.PersonalData1) ? banner('PROCESSES PERSONAL DATA // THE CTO REVIEWS ACCESS AND THE DPA', 'warn') : null,
    card('TOOL (FROM THE CTO SYSTEM REGISTER // NO CREDENTIALS SHOWN)', kv([['SYSTEM', `SYS-${s.SYSid1} ${s.Name1}`], ['CATEGORY', s.Category1], ['PURPOSE', s.Purpose1], ['PLAN', s.Plan1], ['DATA CLASS', s.DataClass1],
      ['DATA LOCATION', s.Location1], ['STATUS', s.Status1], ['RENEWAL', fmt.date(s.Renewal1)], ['OWNER', s.OwnerName]])),
    card('TOOLS & CLOUD SPEND // LAST 6 MONTHS', simpleTable([{ key: 'Period1', label: 'PERIOD' }, { key: 'Category1', label: 'CATEGORY' }, { label: 'AMOUNT', num: true, render: (r) => money(r.Amount1) }], t.toolSpend, { empty: 'NO SPEND RECORDED' })));
}

function activation(t) {
  const g = t.gate; const c = g.contract;
  return h('div', { class: 'stack' },
    g.allOk ? banner(`● ALL ${g.noDeposit ? '' : 'FIVE '}CHECKS PASS // THE CFO MAY AUTHORIZE ACTIVATION`, '') : banner(g.noDeposit ? '■ ACTIVATION BLOCKED // SEE THE CHECK THAT FAILS BELOW' : '■ ACTIVATION BLOCKED // NO PROJECT STARTS BEFORE THE 50% DEPOSIT IS VERIFIED AND THE CFO AUTHORIZES', 'red'),
    card('ACTIVATION GATE', checklist(g.checks)),
    card('CONTRACT', kv([['CONTRACT', c.No1], ['CLIENT', `${c.ClientCode} ${c.Company1}`], ['SIGNED', fmt.date(c.Signed1)], ['SETUP', money(c.Setup1)], ['REQUIRED DEPOSIT', g.noDeposit ? 'NONE // THE SETUP FEE IS ON THE BIWEEKLY INVOICES' : money(g.required)],
      ['DEPOSIT INVOICE', g.deposit ? h('a', { href: '#/billing/' + g.deposit.INVid1 }, `${g.deposit.No1} (${g.deposit.Status1})`) : 'NONE'], ['PAID', g.deposit ? money(g.deposit.Paid1) : '—'], ['START', fmt.date(c.Start1)]])));
}

async function recommend(t, reopen) {
  const v = await formModal({ title: `RECOMMENDATION // TSK-${t.TSKid1}`, intro: 'The Compliance Officer reviews; the CFO decides. The reviewer and the approver must be different people.',
    fields: [{ name: 'Recommendation1', label: 'Recommendation', type: 'select', required: true, options: ['Approve', 'Reject'] }, { name: 'Note1', label: 'Findings (what was checked, what is missing)', type: 'textarea', required: true }],
    submitLabel: 'RECORD →', onSubmit: (x) => post('approvals', 'recommend', { id: t.TSKid1, ...x }) });
  if (v) { toast(v.message || 'RECORDED'); reopen(); }
}


