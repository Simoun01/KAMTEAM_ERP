// CTO 09 // POLICY EXCEPTIONS (Kind Exception; KT-IT-001 §4): reason, risk, end date. The CTO approves Low and
// Medium; High goes to the CEO (CEO_APPROVAL). Nobody approves their own exception. Expired exceptions turn Red.
import { h, fmt, chip, card, kv, pageHead, tabset, dataTable, drawer, formModal, toast, put } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { withReason } from './lib.js';

export async function exceptions(el) {
  el.append(pageHead('CTO // 09 // POLICY EXCEPTIONS', 'Policy', 'exceptions', [app.can('cto.exceptions.request') ? h('button', { class: 'primary', on: { click: request } }, 'REQUEST EXCEPTION →') : null]));
  el.append(tabset([
    { id: 'open', label: 'OPEN', render: (x) => list(x, { open: '1' }) },
    { id: 'review', label: 'QUARTERLY REVIEW (APPROVED)', render: (x) => list(x, { status: 'Approved' }) },
    { id: 'all', label: 'ALL', render: (x) => list(x, {}) },
  ]));
}

function list(el, base) {
  el.append(dataTable({
    columns: [
      { key: 'Code1', label: 'CODE', mono: true, sort: 'code' }, { key: 'Title1', label: 'EXCEPTION' }, { key: 'Reporter', label: 'REQUESTED BY' },
      { label: 'RISK', render: (r) => h('span', { class: 'chip ' + (r.Severity1 === 'High' ? 'r' : r.Severity1 === 'Medium' ? 'a' : 'grey') }, String(r.Severity1 || '').toUpperCase()) },
      { label: 'ENDS', sort: 'due', render: (r) => (Number(r.late) ? h('span', { class: 'chip r' }, '■ EXPIRED ' + r.Due1) : r.Due1 || '—') },
      { key: 'Approver', label: 'DECIDED BY' }, { label: 'STATUS', sort: 'status', render: (r) => chip(r.Status1) },
    ],
    load: (p) => get('security', 'list', { kind: 'Exception', ...base, ...p }), onRow: open,
  }));
}

async function request() {
  const r = await formModal({ title: 'REQUEST A POLICY EXCEPTION', submitLabel: 'SEND REQUEST →',
    intro: 'Explain why the policy cannot be followed, the risk and when the exception ends. Low/Medium: the CTO decides. High: the CEO decides.',
    fields: [{ name: 'Title1', label: 'What you need an exception for', required: true }, { name: 'Severity1', label: 'Risk', type: 'select', required: true, options: ['Low', 'Medium', 'High'] },
      { name: 'Due1', label: 'Ends on', type: 'date', required: true }, { name: 'Notes1', label: 'Reason and how the risk is reduced meanwhile', type: 'textarea', required: true },
      { name: 'Ref1', label: 'Related record (e.g. users_tb1:12 for a separation-of-duties exception)' }],
    onSubmit: (v) => post('security', 'exception_request', v) });
  if (r) { toast(r.ceoTask ? 'SENT // HIGH RISK GOES TO THE CEO' : 'SENT TO THE CTO'); rerender(); }
}

function open(r) {
  const can = app.can('cto.exceptions.approve') && r.Status1 === 'Requested' && r.Uid1 !== app.me.Uid1;
  drawer({ title: `${r.Code1} // ${r.Title1}`, subtitle: `${r.Severity1} RISK · ${r.Status1}`,
    actions: can ? ['Approved', 'Rejected'].map((d) => h('button', { class: 'sm' + (d === 'Approved' ? ' primary' : ''), on: { click: () => withReason(`${d === 'Approved' ? 'APPROVE' : 'REJECT'} ${r.Code1}`, 'security', 'exception_decide', { id: r.SECid1, decision: d }, { label: 'Decision note', text: r.Severity1 === 'High' ? 'High risk: needs an Approved CEO_APPROVAL task first.' : '', confirmLabel: d === 'Approved' ? 'APPROVE →' : 'REJECT →', msg: d.toUpperCase() }) } }, d === 'Approved' ? 'APPROVE →' : 'REJECT →')) : [],
    tabs: [{ id: 's', label: 'SUMMARY', render: (x) => put(x, kv([['STATUS', chip(r.Status1)], ['RISK', r.Severity1], ['REQUESTED BY', r.Reporter], ['ENDS', r.Due1], ['DECIDED BY', r.Approver], ['RELATED', r.Ref1], ['OPENED', fmt.dt(r.Opened1)]]),
      r.Notes1 ? card('REASON', h('div', { style: { whiteSpace: 'pre-wrap' } }, r.Notes1)) : null) },
    { id: 'r', label: 'NOTES / FILES / HISTORY', render: (x) => x.append(recordPanels('cto_security_tb1:' + r.SECid1, { canEdit: app.can('cto.security.manage') })) }] });
}
