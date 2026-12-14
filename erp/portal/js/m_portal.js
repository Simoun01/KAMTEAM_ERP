// Client Portal screens: 01 PROJECTS · 02 REVIEWS (ACCEPT → / REQUEST CHANGES →) · 03 REPORTS (sent only, printable) ·
// 04 INVOICES (+ SDT balance) · 05 ASSETS (never credentials) · 06 SUPPORT (tickets, replies, CSAT) ·
// 07 SERVICES (active packages + what each includes; other KAM packages: ASK ABOUT THIS →) ·
// 08 PROPOSAL & CONTRACT (read, e-sign inside the contract, signed PDF; ASK FOR CHANGES →).
// Plain client language; no internal notes, producer hours or guarantees of results.
import { h, fmt, chip, card, simpleTable, pageHead, formModal, kv, toast, stat, printDoc, confirmModal, put, modal } from '../../shared/ui/ui.js';
import { qrSvg } from '../../shared/ui/qr.js';
import { proposalDoc, contractDoc } from '../../shared/ui/client-docs.js';
import { signaturePad } from './sign.js';
import { app, get, post, download, rerender } from '../../shared/ui/core.js';

const NO_GUARANTEE = 'KAM TEAM does not guarantee search rankings, AI citations, leads, sales or revenue.';
const pkg = (code, name) => h('span', {}, h('span', { class: 'chip ink' }, code), ' ', name || '');
const fileList = (files) => (files.length ? h('ul', {}, files.map((f) => h('li', {}, h('button', { class: 'link sm', on: { click: () => download('file', f.FILid1) } }, (f.isLink ? 'OPEN ' : 'DOWNLOAD ') + f.Name1)))) : h('div', { class: 'small muted' }, 'No files shared yet.'));
const thread = (notes) => (notes.length ? h('div', { class: 'stack' }, notes.map((n) => h('div', { class: 'note' }, h('div', { class: 'mono small muted' }, `${n.fromClient ? 'YOU' : n.Author} · ${fmt.dt(n.NOTdate1)}`), h('div', { style: { whiteSpace: 'pre-wrap' } }, n.Body1)))) : h('div', { class: 'small muted' }, 'No messages yet.'));

async function header(el, code, title, accent) {
  const c = await get('projects', 'client');
  el.append(pageHead(`${c.Company1} // ${code}`, title, accent));
  return c;
}

// ---------------- 01 projects ----------------
export async function projects(el, params = []) {
  if (params[0]) { await projectPage(el, Number(params[0])); return; }
  const c = await header(el, '01 // PROJECTS', 'Your', 'projects');
  el.append(h('div', { class: 'grid g4' }, stat(c.pendingReviews, 'ITEMS WAITING FOR YOUR REVIEW', { key: c.pendingReviews > 0 }), stat(c.openTickets, 'OPEN SUPPORT REQUESTS'), stat(c.AcctName || '—', 'YOUR ACCOUNT MANAGER')));
  if (c.pendingReviews) el.append(h('div', { class: 'banner warn' }, `${c.pendingReviews} ITEM(S) NEED YOUR DECISION `, h('a', { href: '#/reviews' }, 'REVIEW NOW →')));
  if (c.proposals) el.append(h('div', { class: 'banner warn' }, c.proposals > 1 ? `${c.proposals} PROPOSALS ARE WAITING FOR YOUR ANSWER // ` : 'YOUR PROPOSAL AND CONTRACT ARE READY // ', h('a', { style: { marginLeft: '8px' }, href: c.proposals > 1 ? '#/proposals' : '#/proposals/' + c.proposalId }, 'READ AND SIGN →')));
  else if (c.newClient) el.append(h('div', { class: 'banner' }, 'WELCOME // WE ARE PREPARING YOUR PROPOSAL AND CONTRACT. YOU WILL READ AND SIGN THEM HERE, UNDER 08 PROPOSAL & CONTRACT'));
  if (c.deposit) {
    const b = c.deposit;
    el.append(h('div', { class: 'banner ' + (b.late ? 'red' : 'warn') }, b.late ? `YOUR DEPOSIT WAS DUE ON ${fmt.date(b.payBy)}. PLEASE PAY IT SO YOUR PROJECT CAN CONTINUE. ` : `WE HAVE STARTED YOUR PROJECT. YOUR DEPOSIT IS DUE BY ${fmt.date(b.payBy)}. `,
      b.invoice ? h('a', { href: '#/invoices' }, `PAY ${fmt.money(b.balance)} →`) : 'YOUR INVOICE WILL APPEAR UNDER 04 INVOICES.'));
  }
  const rows = await get('projects', 'list');
  el.append(simpleTable([{ key: 'Code1', label: 'PROJECT', mono: true }, { label: 'PACKAGE', render: (p) => pkg(p.Package1, p.PackageName) }, { label: 'STATUS', render: (p) => chip(p.Status1) },
    { label: 'STARTED', render: (p) => fmt.date(p.Start1) }, { label: 'COMPLETED / OPEN ITEMS', render: (p) => `${p.completed} / ${p.open}` }, { key: 'PmName', label: 'PROJECT MANAGER' }],
  rows, { onRow: (p) => { location.hash = '#/projects/' + p.PRJid1; }, empty: 'NO PROJECTS YET' }));
  el.append(h('p', { class: 'small muted' }, NO_GUARANTEE));
}
async function projectPage(el, id) {
  const p = await get('projects', 'get', { id });
  el.append(pageHead(`01 // ${p.Code1}`, p.PackageName || p.Name1, '', [h('a', { href: '#/projects', class: 'btn' }, '← PROJECTS')]));
  el.append(card('PROJECT', kv([['PACKAGE', pkg(p.Package1, p.PackageName)], ['STATUS', chip(p.Status1)], ['STARTED', fmt.date(p.Start1)], ['TARGET', fmt.date(p.Due1)], ['DELIVERED', fmt.date(p.Delivered1)], ['PROJECT MANAGER', p.PmName]])));
  el.append(card('MILESTONES', simpleTable([{ key: 'Title1', label: 'MILESTONE' }, { label: 'TARGET', render: (m) => fmt.date(m.Due1) }, { label: 'STATUS', render: (m) => chip(m.Status1) }, { label: 'COMPLETED', render: (m) => fmt.date(m.Completed1) }], p.milestones, { empty: 'NO MILESTONES' })));
  el.append(card('IN PROGRESS', simpleTable([{ key: 'Title1', label: 'ITEM' }, { key: 'Workstream1', label: 'AREA' }, { label: 'TARGET', render: (t) => fmt.date(t.Due1) }, { label: 'STATUS', render: (t) => chip(t.Status1) }], p.inProgress, { empty: 'NOTHING IN PROGRESS' })));
  el.append(card('COMPLETED WORK (VERIFIED)', simpleTable([{ key: 'Title1', label: 'ITEM' }, { key: 'Workstream1', label: 'AREA' }, { key: 'Phase1', label: 'PHASE' }, { label: 'COMPLETED', render: (t) => fmt.date(t.Completed1) },
    { label: 'YOUR DECISION', render: (t) => (t.ClientDecision1 ? chip(t.ClientDecision1) : '—') }], p.completed, { empty: 'NOTHING COMPLETED YET' })));
}

// ---------------- 02 reviews ----------------
export async function reviews(el, params = []) {
  if (params[0]) { await reviewPage(el, Number(params[0])); return; }
  await header(el, '02 // REVIEWS', 'Waiting for your', 'review');
  const r = await get('reviews', 'list');
  el.append(h('p', { class: 'small muted' }, 'Each item passed KAM TEAM quality assurance before it was sent to you. Accept it, or request changes with a comment.'));
  el.append(card('WAITING FOR YOUR DECISION', simpleTable([{ key: 'Project', label: 'PROJECT', mono: true }, { key: 'Title1', label: 'ITEM' }, { key: 'Version1', label: 'VERSION' },
    { label: '', render: () => h('span', { class: 'chip a' }, '▲ YOUR REVIEW') }], r.waiting, { onRow: (d) => { location.hash = '#/reviews/' + d.DLVid1; }, empty: 'NOTHING WAITING // ALL CAUGHT UP' })));
  el.append(card('YOUR PAST DECISIONS', simpleTable([{ key: 'Project', label: 'PROJECT', mono: true }, { key: 'Title1', label: 'ITEM' }, { label: 'DECISION', render: (d) => chip(d.ClientDecision1) }, { key: 'ClientComment1', label: 'YOUR COMMENT' }],
    r.decided, { onRow: (d) => { location.hash = '#/reviews/' + d.DLVid1; }, empty: 'NO DECISIONS YET' })));
}
async function reviewPage(el, id) {
  const d = await get('reviews', 'get', { id });
  el.append(pageHead(`02 // ${d.Project}`, d.Title1, '', [h('a', { href: '#/reviews', class: 'btn' }, '← REVIEWS')]));
  el.append(card('ITEM', kv([['PROJECT', `${d.Project} (${d.Package1})`], ['AREA', d.Workstream1], ['VERSION', d.Version1], ['LINK', d.Url1 ? h('a', { href: d.Url1, target: '_blank', rel: 'noopener' }, 'OPEN THE DELIVERABLE →') : '—'],
    ['STATUS', d.awaiting ? h('span', { class: 'chip a' }, '▲ WAITING FOR YOUR DECISION') : chip(d.ClientDecision1 || d.Status1)], ['YOUR COMMENT', d.ClientComment1]])));
  el.append(card('EVIDENCE', fileList(d.files)), card('MESSAGES', thread(d.notes)));
  if (d.awaiting) {
    el.append(h('div', { class: 'row' },
      h('button', { class: 'primary', on: { click: async () => {
        const c = await confirmModal({ title: 'ACCEPT THIS ITEM', body: 'You confirm this item meets what was agreed. You can still raise a support request later.', reason: 'Comment (optional)', reasonRequired: false, confirmLabel: 'ACCEPT →' });
        if (c !== null) { try { const r = await post('reviews', 'decide', { id: d.DLVid1, decision: 'Accepted', Comment1: c || undefined }); toast(r.message); rerender(); } catch (e) { toast(e.message, 'err'); } }
      } } }, 'ACCEPT →'),
      h('button', { on: { click: async () => {
        const c = await confirmModal({ title: 'REQUEST CHANGES', body: 'Tell the team exactly what to change.', reason: 'What should change (required)', confirmLabel: 'REQUEST CHANGES →' });
        if (c) { try { const r = await post('reviews', 'decide', { id: d.DLVid1, decision: 'Changes Requested', Comment1: c }); toast(r.message); rerender(); } catch (e) { toast(e.message, 'err'); } }
      } } }, 'REQUEST CHANGES →')));
  }
}

// ---------------- 03 reports ----------------
export async function reports(el, params = []) {
  if (params[0]) { await reportPage(el, Number(params[0])); return; }
  await header(el, '03 // REPORTS', 'Your', 'reports');
  const rows = await get('reports', 'list');
  el.append(simpleTable([{ key: 'Project', label: 'PROJECT', mono: true }, { key: 'Type1', label: 'TYPE' }, { label: 'PERIOD', render: (r) => `${fmt.date(r.From1)} → ${fmt.date(r.To1)}` },
    { label: 'VERSION', render: (r) => 'v' + r.Version1 + (r.PrevREPid1 ? ' (CORRECTED)' : '') }, { label: 'SENT', render: (r) => fmt.date(r.Sent1) }], rows, { onRow: (r) => { location.hash = '#/reports/' + r.REPid1; }, empty: 'NO REPORTS YET' }));
}
async function reportPage(el, id) {
  const r = await get('reports', 'get', { id });
  const s = r.Snapshot1;
  const tbl = (cols, rows, empty) => (rows && rows.length ? h('table', {}, h('thead', {}, h('tr', {}, cols.map((c) => h('th', {}, c[0])))), h('tbody', {}, rows.map((x) => h('tr', {}, cols.map((c) => h('td', {}, String(c[1](x) ?? '—'))))))) : h('p', { class: 'muted' }, empty));
  const doc = h('article', { class: 'doc' },
    h('div', { class: 'meta mono' }, `KAM TEAM // ${r.Type1.toUpperCase()} REPORT // ${r.Project} ${r.Package1} ${r.PackageName || ''} // ${r.From1} TO ${r.To1} (${r.Timezone1 || ''}) // VERSION ${r.Version1}`),
    h('h3', {}, 'Summary'), h('p', { style: { whiteSpace: 'pre-wrap' } }, r.Summary1 || '—'),
    h('h3', {}, 'Completed work'), tbl([['ITEM', (x) => x.task], ['AREA', (x) => x.workstream], ['WHAT WAS DONE', (x) => x.action], ['COMPLETED', (x) => x.completed], ['EVIDENCE', (x) => x.evidence]], s.accomplishments, 'No items completed in this period.'),
    h('h3', {}, 'Pending and in review'), tbl([['ITEM', (x) => x.item], ['STATUS', (x) => x.status], ['REASON', (x) => x.reason], ['TARGET', (x) => x.target]], s.pending, 'Nothing pending.'),
    h('h3', {}, 'Measurements'), tbl([['METRIC', (x) => `${x.metric} (${x.kind})`], ['SOURCE', (x) => x.source], ['RANGE', (x) => `${x.from} → ${x.to}`], ['CURRENT', (x) => x.current], ['PRIOR', (x) => x.prior ?? 'N/A'],
      ['CHANGE', (x) => (x.changePct === 'N/A' ? 'N/A' : x.changePct + '%')], ['NOTE', (x) => x.limitation]], r.Kpis1, 'No measurements in this report.'),
    h('h3', {}, 'Next period'), tbl([['ITEM', (x) => x.item], ['DUE', (x) => x.due]], s.plan, 'No planned items listed.'),
    h('h3', {}, 'Decisions needed from you'), tbl([['ITEM', (x) => x.item]], s.decisions, 'None.'), r.Decisions1 ? h('p', { style: { whiteSpace: 'pre-wrap' } }, r.Decisions1) : null,
    h('p', { class: 'legal small' }, 'Observed results are shown separately from recommendations, estimates, targets and projections. Missing data is shown as N/A with the reason. ' + NO_GUARANTEE));
  el.append(pageHead(`03 // ${r.Project}`, `${r.Type1} report`, '', [h('a', { href: '#/reports', class: 'btn' }, '← REPORTS'), h('button', { class: 'sm', on: { click: () => printDoc(doc) } }, 'PRINT →')]));
  el.append(card('REPORT FILES', fileList(r.files)), doc);
}

// ---------------- 04 invoices ----------------
const payable = (i) => ['Sent', 'Partially Paid'].includes(i.Status1) && Number(i.Balance1) > 0;

export async function invoices(el) {
  await header(el, '04 // INVOICES', 'Invoices &', 'payments');
  const d = await get('invoices', 'list');
  const methods = d.payQr || [];
  const open = d.invoices.filter(payable);
  el.append(h('div', { class: 'grid g4' }, stat(fmt.money(d.outstanding), 'OUTSTANDING BALANCE', { key: Number(d.outstanding) > 0 }), d.sdt ? stat(fmt.money(d.sdt.balance), 'SDT SERVICE CREDIT AVAILABLE', { sub: `ISSUED ${fmt.money(d.sdt.issued)} · USED ${fmt.money(d.sdt.used)}${Number(d.sdt.referral) > 0 ? ` · ${fmt.money(d.sdt.referral)} IS REFERRAL CREDIT, FOR ANOTHER PACKAGE` : ''}` }) : null));
  if (open.length) {
    el.append(card('HOW TO PAY', h('p', { class: 'small' }, methods.length
      ? `Press PAY → to see our payment QR code${methods.length > 1 ? 's' : ''} (${methods.map((m) => m.label).join(', ')}). Scan it with your banking or e-wallet app, put the invoice number in the payment reference, then press I'VE PAID → so our Finance team can check it.`
      : 'Pay by bank transfer to the account on your invoice, with the invoice number as the reference. Then press PAY → and I\'VE PAID → so our Finance team can check it.'),
    h('div', { class: 'stack' }, open.map((i) => h('div', { class: 'row pay-row' },
      h('span', { class: 'mono' }, i.No1), h('span', {}, `${fmt.money(i.Balance1)} · due ${fmt.date(i.Due1)}`), chip(i.Status1),
      h('button', { class: 'sm primary', on: { click: () => payModal(i, methods) } }, 'PAY →'),
      i.noticeSent ? h('span', { class: 'chip', title: 'Finance is checking your payment' }, 'NOTICE SENT // FINANCE IS CHECKING') : null)))));
  }
  el.append(simpleTable([{ key: 'No1', label: 'INVOICE', mono: true }, { key: 'Type1', label: 'TYPE' }, { label: 'ISSUED', render: (i) => fmt.date(i.Issue1) }, { label: 'DUE', render: (i) => fmt.date(i.Due1) },
    { label: 'TOTAL', num: true, render: (i) => fmt.money(i.Total1) }, { label: 'PAID', num: true, render: (i) => fmt.money(i.Paid1) }, { label: 'BALANCE', num: true, render: (i) => fmt.money(i.Balance1) }, { label: 'STATUS', render: (i) => chip(i.Status1) },
    { label: 'PAYMENTS', render: (i) => (i.payments.length ? i.payments.map((p) => `${fmt.date(p.Paid1)} ${p.Method1} ${fmt.money(p.Amount1)}`).join(' · ') : '—') }],
  d.invoices, { empty: 'NO INVOICES YET' }));
  el.append(h('p', { class: 'small muted' }, 'Questions about an invoice? Open a support request. Never send card numbers or passwords through the portal or by email.'));
}

/** Link payloads may carry {amount} / {invoice}; a bank QR (EMV) is shown exactly as Finance saved it. */
const payPayload = (m, i) => (m.kind === 'link' ? m.payload.replaceAll('{amount}', encodeURIComponent(i.Balance1)).replaceAll('{invoice}', encodeURIComponent(i.No1)) : m.payload);

function payModal(i, methods) {
  const qrBox = (m) => {
    const text = payPayload(m, i);
    let code;
    try { code = qrSvg(text, { label: `${m.label} payment QR code for ${i.No1}` }); } catch (e) { code = h('div', { class: 'small muted' }, 'QR could not be drawn // use the link or contact us.'); }
    return h('div', { class: 'payqr' }, h('div', { class: 'mono' }, m.label), code,
      m.kind === 'link' ? h('a', { href: text, target: '_blank', rel: 'noopener noreferrer', class: 'btn sm' }, 'OPEN PAYMENT LINK →') : null,
      m.note ? h('div', { class: 'small muted' }, m.note) : null);
  };
  const body = h('div', { class: 'stack' },
    kv([['INVOICE', i.No1], ['AMOUNT TO PAY', fmt.money(i.Balance1)], ['DUE', fmt.date(i.Due1)]]),
    methods.length
      ? h('div', { class: 'payqr-grid' }, methods.map(qrBox))
      : h('p', { class: 'small' }, 'No QR code has been set up yet. Please pay by bank transfer to the account on your invoice.'),
    h('p', { class: 'small' }, h('strong', {}, `Use ${i.No1} as the payment reference. `), methods.some((m) => m.kind === 'emv') ? 'Enter the amount yourself in your banking app if it does not fill in. ' : '', 'After paying, press I\'VE PAID → so we can match it.'),
    h('p', { class: 'small muted' }, 'Scanning opens your own banking or e-wallet app: KAM TEAM never sees your card or account details. Your invoice updates once Finance has confirmed the money arrived.'));
  const m = modal({ title: `PAY ${i.No1}`, body, wide: methods.length > 1,
    footer: [h('button', { type: 'button', on: { click: () => m.close() } }, 'CLOSE'),
      i.noticeSent ? h('span', { class: 'chip' }, 'NOTICE ALREADY SENT // FINANCE IS CHECKING') : h('button', { class: 'primary', on: { click: () => { m.close(); paidNotice(i, methods); } } }, 'I\'VE PAID →')] });
}

async function paidNotice(i, methods) {
  const opts = [...new Set([...methods.map((x) => x.label), 'Bank Transfer', 'Other'])];
  const r = await formModal({ title: `I'VE PAID ${i.No1}`, submitLabel: 'SEND TO FINANCE →',
    intro: 'Tell us about the payment so Finance can find it. Use the transfer or transaction ID from your receipt, never a card or full account number.',
    fields: [
      { name: 'Paid1', label: 'DATE PAID', type: 'date', required: true, value: new Date().toISOString().slice(0, 10) },
      { name: 'Amount1', label: 'AMOUNT PAID', type: 'money', required: true, value: i.Balance1, validate: (v) => (/^\d{1,16}(\.\d{1,2})?$/.test(v) ? '' : 'A NUMBER WITH AT MOST 2 DECIMALS') },
      { name: 'Method1', label: 'PAID WITH', type: 'select', required: true, options: opts, value: opts[0] },
      { name: 'Reference1', label: 'TRANSFER / TRANSACTION ID', required: true, placeholder: 'From your receipt', validate: (v) => ((v.match(/\d/g) || []).length >= 8 && /\d[\d \-]{6,}\d/.test(v) ? 'NOT A CARD OR ACCOUNT NUMBER // THE TRANSACTION ID, OR LAST 4 DIGITS AT MOST' : '') },
    ],
    onSubmit: (v) => post('invoices', 'paid', { INVid1: i.INVid1, ...v }) });
  if (r) { toast(r.message || 'SENT'); rerender(); }
}

// ---------------- 05 assets ----------------
export async function assets(el) {
  await header(el, '05 // ASSETS', 'Your digital', 'assets');
  const d = await get('assets', 'list');
  el.append(h('div', { class: 'banner warn', role: 'note' }, d.note));
  el.append(card('ASSETS', simpleTable([{ key: 'Type1', label: 'TYPE' }, { key: 'Name1', label: 'ASSET' }, { key: 'Provider1', label: 'PROVIDER' }, { key: 'OwnedBy1', label: 'OWNED BY' },
    { label: 'KAM ACCESS', render: (a) => a.Access1 || '—' }, { label: 'MFA', render: (a) => a.Mfa1 || '—' }, { label: 'RENEWAL', render: (a) => fmt.date(a.Renewal1) }, { label: 'STATUS', render: (a) => chip(a.Status1) }], d.assets, { empty: 'NO ASSETS RECORDED' })));
  el.append(card('GOHIGHLEVEL ACCOUNTS', simpleTable([{ key: 'Name1', label: 'ACCOUNT' }, { key: 'Plan1', label: 'PLAN' }, { key: 'Snapshot1', label: 'SNAPSHOT' }, { label: 'LIVE', render: (g) => fmt.date(g.Live1) }, { label: 'STATUS', render: (g) => chip(g.Status1) }], d.ghl, { empty: 'NO GHL ACCOUNTS' })));
}

// ---------------- 06 support ----------------
export async function support(el, params = []) {
  if (params[0]) { await ticketPage(el, Number(params[0])); return; }
  await header(el, '06 // SUPPORT', 'Support', 'requests');
  el.append(h('div', { class: 'row' }, h('button', { class: 'primary', on: { click: newTicket } }, 'NEW REQUEST →')));
  const rows = await get('support', 'list');
  el.append(simpleTable([{ key: 'No1', label: 'REQUEST', mono: true }, { key: 'Subject1', label: 'SUBJECT' }, { key: 'Type1', label: 'TYPE' }, { key: 'Priority1', label: 'PRIORITY' },
    { label: 'STATUS', render: (t) => chip(t.Status1) }, { label: 'OPENED', render: (t) => fmt.date(t.TKTdate1) }, { label: 'RATING', render: (t) => (t.Csat1 ? `${t.Csat1} / 5` : ['Resolved', 'Closed'].includes(t.Status1) ? h('span', { class: 'chip a' }, '▲ PLEASE RATE') : '—') }],
  rows, { onRow: (t) => { location.hash = '#/support/' + t.TKTid1; }, empty: 'NO REQUESTS YET' }));
}
async function newTicket() {
  const prj = await get('projects', 'list');
  const r = await formModal({ title: 'NEW REQUEST', intro: 'A change to the agreed scope (Change Request) is answered with a written change order before any work begins. Never include passwords or card numbers.', fields: [
    { name: 'Type1', label: 'Type', type: 'select', required: true, options: ['Support', 'Complaint', 'Change Request'] },
    { name: 'Priority1', label: 'Priority', type: 'select', required: true, options: ['Low', 'Normal', 'High', 'Urgent'], value: 'Normal' },
    { name: 'PRJid1', label: 'Project (optional)', type: 'select', options: prj.map((p) => ({ value: p.PRJid1, label: `${p.Code1} ${p.Package1}` })) },
    { name: 'Subject1', label: 'Subject', type: 'text', required: true }, { name: 'Body1', label: 'Details', type: 'textarea', required: true }], submitLabel: 'SEND REQUEST →', onSubmit: (v) => post('support', 'create', v) });
  if (r) { toast(r.message); location.hash = '#/support/' + r.TKTid1; }
}
async function ticketPage(el, id) {
  const t = await get('support', 'get', { id });
  el.append(pageHead(`06 // ${t.No1}`, t.Subject1, '', [h('a', { href: '#/support', class: 'btn' }, '← SUPPORT')]));
  el.append(card('REQUEST', kv([['TYPE', t.Type1], ['PRIORITY', t.Priority1], ['PROJECT', t.Project], ['STATUS', chip(t.Status1)], ['OPENED', fmt.dt(t.TKTdate1)], ['FIRST REPLY', fmt.dt(t.FirstResp1)], ['RESOLVED', fmt.dt(t.Resolved1)], ['YOUR RATING', t.Csat1 ? `${t.Csat1} / 5` : '—']])));
  put(el, card('MESSAGES', thread(t.thread)), t.files.length ? card('FILES', fileList(t.files)) : null);
  el.append(h('div', { class: 'row' },
    t.Status1 !== 'Closed' ? h('button', { class: 'primary', on: { click: async () => {
      const r = await formModal({ title: `REPLY // ${t.No1}`, fields: [{ name: 'Body1', label: 'Message', type: 'textarea', required: true }], submitLabel: 'SEND →', onSubmit: (v) => post('support', 'reply', { id: t.TKTid1, ...v }) });
      if (r) { toast(r.message); rerender(); }
    } } }, 'REPLY →') : null,
    t.canRate ? h('button', { on: { click: async () => {
      const r = await formModal({ title: 'RATE THIS SUPPORT', fields: [{ name: 'Csat1', label: 'Rating (1 = poor, 5 = excellent)', type: 'select', required: true, options: ['5', '4', '3', '2', '1'] }, { name: 'Body1', label: 'Feedback (optional)', type: 'textarea' }],
        submitLabel: 'SEND RATING →', onSubmit: (v) => post('support', 'csat', { id: t.TKTid1, ...v }) });
      if (r) { toast(r.message); rerender(); }
    } } }, 'RATE →') : null));
}

// ---------------- 07 services ----------------
const TRAINING = [1, 2, 3, 4, 5, 6]; // KAM Package Training, docs/Client Dashboard(Services Section)
function trainingCard() {
  const grid = h('div', { class: 'edu-grid' }, TRAINING.map((n) => {
    const ep = String(n).padStart(2, '0');
    const v = h('video', { controls: true, preload: 'metadata', playsinline: true, controlslist: 'nodownload', src: `assets/vids/kam-package-training-ep${ep}.mp4#t=0.1`, 'aria-label': `KAM Package Training, episode ${n}` });
    v.addEventListener('play', () => grid.querySelectorAll('video').forEach((o) => { if (o !== v) o.pause(); })); // one episode at a time
    return h('figure', { class: 'edu-video' }, v, h('figcaption', {}, h('span', { class: 'mono small muted' }, 'EPISODE ' + ep), h('strong', {}, ` KAM Package Training — EP${ep}`)));
  }));
  return card(`SERIES // KAM PACKAGE TRAINING · ${TRAINING.length} SHORT EPISODES · WHAT EACH PACKAGE INCLUDES`, grid);
}
const incl = (title, items) => (items.length ? h('div', {}, h('div', { class: 'mono small muted' }, title), h('ul', { class: 'small' }, items.map((x) => h('li', {}, x)))) : null);

// MY REFERRAL CODE: a new client gives this code to KAM; you get service credit for another package, never cash.
function referralCard(r) {
  const copy = h('button', { class: 'sm', type: 'button', on: { click: async () => {
    try { await navigator.clipboard.writeText(r.code); toast('CODE COPIED'); } catch (e) { toast('COPY FAILED: SELECT THE CODE AND COPY IT'); }
  } } }, 'COPY CODE');
  return card('MY REFERRAL CODE',
    h('div', { class: 'grid g2' }, stat(h('span', { style: { userSelect: 'all' } }, r.code), 'YOUR CODE'), stat(fmt.money(r.available), 'REFERRAL CREDIT TO USE', { key: Number(r.available) > 0 })),
    r.canRefer ? h('div', { class: 'row' }, copy) : h('div', { class: 'banner warn' }, 'YOUR CODE WORKS WHILE YOU HAVE A SIGNED, ACTIVE CONTRACT'),
    h('p', { class: 'small' }, `Know a business that needs KAM TEAM? Ask them to tell us your code, or just the number ${r.number}, when they talk to us. When they pay the setup deposit of their first package, you get ${r.pct}% of that deposit as credit.`),
    h('p', { class: 'small' }, 'Use the credit on the setup fee of another package: press ASK ABOUT THIS → below and our Finance team takes it off your invoice. It is a discount, not cash, and it is not for monthly fees.'),
    r.rows.length ? simpleTable([{ label: 'DATE', render: (x) => fmt.date(x.COMdate1) }, { label: 'CREDIT', num: true, render: (x) => fmt.money(x.Amount1) }, { label: 'STATUS', render: (x) => chip(x.Status1) }], r.rows) : null);
}

// The recurring fee of an active package, apart from the one-time setup.
function monthlyRows(s) {
  if (!Number(s.hasMonthly)) return [['MONTHLY FEE', 'Not on this contract']];
  const fee = s.Frequency1 === 'Quarterly' ? `${fmt.money(s.MonthlyFee)} / month, billed ${fmt.money(s.InvoiceFee)} every 3 months` : `${fmt.money(s.MonthlyFee)} / month`;
  const next = { date: fmt.date(s.NextMonthly), preparing: 'Being prepared now', activation: 'After your project is activated' }[s.nextState] || (['Monthly', 'Quarterly'].includes(s.Frequency1) ? 'No more on this contract' : 'As agreed in your contract');
  return [['MONTHLY FEE', h('strong', {}, fee)], ['NEXT MONTHLY INVOICE', next]];
}

export async function services(el) {
  await header(el, '07 // SERVICES', 'Your', 'services');
  const d = await get('services', 'list');
  el.append(card('YOUR ACTIVE SERVICE PACKAGES', d.active.length ? h('div', { class: 'svc-grid' }, d.active.map((s) => h('section', { class: 'card' },
    h('h3', {}, pkg(s.Code1, s.Name1)),
    kv([['CONTRACT', s.ContractNo], ['TERM', `${fmt.date(s.Start1)} → ${fmt.date(s.End1)}`], ['PROJECT', s.ProjectStatus ? chip(s.ProjectStatus) : '—'], ...monthlyRows(s)]),
    incl('ONE-TIME SETUP INCLUDES', s.includes.setup), Number(s.hasMonthly) ? incl('MONTHLY MANAGEMENT INCLUDES', s.includes.monthly) : null))) : h('p', { class: 'small muted' }, 'No active service package yet.')));
  if (d.referral) el.append(referralCard(d.referral));
  el.append(trainingCard());
  el.append(card('OTHER KAM PACKAGES YOU COULD ADD', h('div', { class: 'svc-grid' }, d.others.map((s) => h('section', { class: 'card' },
    h('h3', {}, pkg(s.Code1, s.Name1)),
    h('div', { class: 'small' }, `From ${fmt.money(s.Setup1)} one-time setup · ${fmt.money(s.Monthly1)} / month management`),
    incl('SETUP INCLUDES', s.includes.setup), incl('MONTHLY INCLUDES', s.includes.monthly),
    s.asked ? h('span', { class: 'chip' }, 'REQUEST SENT // YOUR ACCOUNT MANAGER WILL CONTACT YOU') : h('button', { class: 'sm primary', on: { click: () => askAbout(s) } }, 'ASK ABOUT THIS →'))))));
  el.append(h('p', { class: 'small muted' }, 'Prices are list prices before any agreed discount; your Account Manager confirms the scope and price in a proposal. ' + NO_GUARANTEE));
}

// ---------------- 08 proposal & contract ----------------
export async function proposals(el, params = []) {
  if (params[0]) { await proposalPage(el, Number(params[0])); return; }
  await header(el, '08 // PROPOSAL & CONTRACT', 'Your', 'proposal & contract');
  const rows = await get('proposals', 'list');
  el.append(h('p', { class: 'small muted' }, 'Open it to read the proposal and the contract, and sign once at the end.'));
  el.append(simpleTable([{ label: 'PROPOSAL', render: (p) => h('span', { class: 'mono' }, `PRO-${p.PROid1} v${p.Version1}`) }, { key: 'Title1', label: 'TITLE' }, { label: 'FIRST MONTH TOTAL', num: true, render: (p) => fmt.money(p.Total1) },
    { label: 'SENT', render: (p) => fmt.date(p.Sent1) }, { label: 'VALID UNTIL', render: (p) => fmt.date(p.Valid1) }, { label: 'STATUS', render: (p) => (p.Status1 === 'Sent' ? h('span', { class: 'chip a' }, '▲ WAITING FOR YOUR ANSWER') : chip(p.Status1)) },
    { label: '', render: (p) => h('a', { class: 'btn sm' + (p.toSign || p.Status1 === 'Sent' ? ' primary' : ''), href: '#/proposals/' + p.PROid1 }, p.toSign ? 'READ AND SIGN →' : 'OPEN →') }],
  rows, { onRow: (p) => { location.hash = '#/proposals/' + p.PROid1; }, empty: 'NOTHING HERE YET // WE ARE PREPARING YOUR PROPOSAL' }));
}
async function proposalPage(el, id) {
  const p = await get('proposals', 'get', { id });
  const c = p.contract; const doc = proposalDoc(p);
  const pdf = (f, label) => h('button', { class: 'sm', on: { click: () => download('file', f) } }, label);
  el.append(pageHead(`08 // PRO-${p.PROid1} v${p.Version1}`, 'Your', c ? 'proposal & contract' : 'proposal', [h('a', { href: '#/proposals', class: 'btn' }, '← BACK'),
    c?.signedPdf ? pdf(c.signedPdf, 'SIGNED CONTRACT (PDF) →') : c ? pdf(c.pdf, 'CONTRACT (PDF) →') : null, h('button', { class: 'sm', on: { click: () => printDoc(doc) } }, 'PRINT PROPOSAL →')].filter(Boolean)));
  const answer = async (decision, opts) => {
    const n = await confirmModal(opts);
    if (n === null) return;
    try { const r = await post('proposals', 'decide', { id: p.PROid1, decision, Note1: n || undefined }); toast(r.message); rerender(); } catch (e) { toast(e.message, 'err'); }
  };
  const changes = () => h('button', { on: { click: () => answer('Declined', { title: 'ASK FOR CHANGES OR DECLINE', body: 'Tell us everything you want different in one message. We send you a new version to sign.', reason: 'What to change, or why not (required)', confirmLabel: 'SEND →' }) } }, 'ASK FOR CHANGES →');
  const toSign = () => h('button', { class: 'primary', on: { click: () => document.getElementById('sign-here').scrollIntoView({ behavior: 'smooth', block: 'start' }) } }, 'GO TO SIGNATURE ↓');
  const accept = () => h('button', { class: 'primary', on: { click: () => answer('Accepted', { title: 'ACCEPT THIS PROPOSAL', body: 'You agree to the packages and prices in this proposal. The contract to sign then appears on this page. Nothing is billed before you sign it.', reason: 'Comment (optional)', reasonRequired: false, confirmLabel: 'ACCEPT →' }) } }, 'ACCEPT PROPOSAL →');
  const open = p.Status1 === 'Sent'; const signing = !!c?.canSign;
  const note = signing ? `READ THE PROPOSAL AND THE CONTRACT BELOW, THEN SIGN ONCE AT THE END${open ? ' // VALID UNTIL ' + fmt.date(p.Valid1) : ''}`
    : c?.signedPdf ? `YOU SIGNED THIS CONTRACT ON ${fmt.date(c.signedOn)} // THANK YOU. DOWNLOAD YOUR SIGNED COPY ABOVE`
      : { Sent: `WAITING FOR YOUR ANSWER // VALID UNTIL ${fmt.date(p.Valid1)}`, Accepted: `YOU ACCEPTED THIS PROPOSAL ON ${fmt.date(p.Decided1)} // THE CONTRACT TO SIGN WILL APPEAR HERE`, Declined: `YOU ANSWERED ON ${fmt.date(p.Decided1)} // WE WILL SEND YOU A NEW VERSION OR CONTACT YOU`, Expired: 'THIS VERSION IS NO LONGER OPEN // A NEWER ONE MAY BE IN YOUR LIST' }[p.Status1];
  const buttons = () => h('div', { class: 'row no-print' }, signing ? toSign() : open ? accept() : null, open ? changes() : null);
  el.append(h('div', { class: 'banner' + (signing || open ? ' warn' : '') }, note));
  if (signing || open) el.append(buttons());
  el.append(h('div', { style: { marginTop: '16px' } }, doc));
  if (c) {
    const box = signing ? signaturePad({ name: p.contact || '', onSign: async (v) => { const r = await post('proposals', 'sign', { id: p.PROid1, ...v }); toast(r.message); window.scrollTo(0, 0); rerender(); } })
      : h('p', {}, c.signedPdf ? `Signed on ${fmt.dt(c.signedOn)}. Your signature is in the signed PDF.` : 'Signed outside the portal, or no longer open.');
    el.append(h('div', { style: { height: '22px' } }), contractDoc(c, box));
  }
  if (open && !signing) el.append(buttons());
}

async function askAbout(s) {
  const r = await formModal({ title: `ASK ABOUT ${s.Code1}`, submitLabel: 'SEND TO MY ACCOUNT MANAGER →', intro: `Your Account Manager contacts you about ${s.Name1}. Nothing is ordered or billed until you sign a proposal.`,
    fields: [{ name: 'Note1', label: 'WHAT WOULD YOU LIKE TO KNOW? (OPTIONAL)', type: 'textarea' }],
    onSubmit: (v) => post('services', 'interest', { SRVid1: s.SRVid1, ...v }) });
  if (r) { toast(r.message || 'SENT'); rerender(); }
}
