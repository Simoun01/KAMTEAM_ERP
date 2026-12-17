// Client Portal screens: 00 OVERVIEW (what needs the client's attention, most urgent first) · 01 PROJECTS · 02 REVIEWS (ACCEPT → / REQUEST CHANGES →) · 03 REPORTS (sent only, printable) ·
// 04 INVOICES (+ Service Discount Tokens, SDT) · 05 ASSETS (finished work + accounts, never credentials) · 06 HEALTH CENTER (support / complaint / change requests with pictures, replies, CSAT) ·
// 07 SERVICES (active services + what each includes; tokens; other KAM services: ASK ABOUT THIS →) ·
// 08 PROPOSAL & CONTRACT (read, e-sign inside the contract, signed PDF; ASK FOR CHANGES →).
// Plain client language; no internal notes, producer hours or guarantees of results.
import { h, fmt, chip, card, simpleTable, pageHead, formModal, kv, toast, stat, printDoc, confirmModal, put, modal, tabset } from '../../shared/ui/ui.js';
import { qrSvg } from '../../shared/ui/qr.js';
import { proposalDoc, contractDoc } from '../../shared/ui/client-docs.js';
import { picturePicker, sendPictures, splitPictures, pictureGrid, MAX_PICTURES } from '../../shared/ui/pictures.js';
import { signaturePad } from './sign.js';
import { app, get, post, download, rerender } from '../../shared/ui/core.js';

const NO_GUARANTEE = 'KAM TEAM does not guarantee search rankings, AI citations, leads, sales or revenue.';
const pkg = (code, name) => h('span', {}, h('span', { class: 'chip ink' }, code), ' ', name || '');
const fileList = (files) => (files.length ? h('ul', {}, files.map((f) => h('li', {}, h('button', { class: 'link sm', on: { click: () => download('file', f.FILid1) } }, (f.isLink ? 'OPEN ' : 'DOWNLOAD ') + f.Name1)))) : h('div', { class: 'small muted' }, 'No files shared yet.'));
const pictures = (files) => pictureGrid(files, (f) => `api/file.php?id=${f.FILid1}`);
const pictureField = () => ({ name: 'pictures', label: `Pictures for reference (optional, up to ${MAX_PICTURES})`, type: 'custom', full: true, control: picturePicker(), hint: 'PNG or JPG. Never send a picture of a password, a card or an ID' });
/** Links and files of one finished task (05 ASSETS, and the milestone itself in 01 PROJECTS). */
/** Tells KAM TEAM the client opened a product link (staff see it as SEEN BY CLIENT). Never blocks the link. */
const tellOpened = (dlvId) => { if (dlvId && !app.offline) post('seen', 'link', { ref: 'coo_deliverables_tb1:' + dlvId }).catch(() => {}); };
const assetLinks = (list, dlvId) => (list?.length ? h('div', { class: 'row' }, list.map((a) => (a.url ? h('a', { class: 'btn sm', href: a.url, target: '_blank', rel: 'noopener noreferrer', on: { click: (e) => { e.stopPropagation(); tellOpened(dlvId); } } }, 'OPEN THE WORK →')
  : h('button', { class: 'sm', type: 'button', on: { click: (e) => { e.stopPropagation(); download('file', a.FILid1); } } }, (a.isLink ? 'OPEN ' : 'DOWNLOAD ') + a.name)))) : '—');
const sdt = (v) => `${Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} SDT`; // display only
const thread = (notes) => (notes.length ? h('div', { class: 'stack' }, notes.map((n) => h('div', { class: 'note' }, h('div', { class: 'mono small muted' }, `${n.fromClient ? 'YOU' : n.Author} · ${fmt.dt(n.NOTdate1)}`), h('div', { style: { whiteSpace: 'pre-wrap' } }, n.Body1)))) : h('div', { class: 'small muted' }, 'No messages yet.'));

async function header(el, code, title, accent) {
  const c = await get('projects', 'client');
  el.append(pageHead(`${c.Company1} // ${code}`, title, accent));
  return c;
}

// ---------------- 00 overview ----------------
// One colour = one meaning, always next to words: red urgent, orange important, green no rush, blue information.
const LEVEL = { 1: ['red', '■ URGENT'], 2: ['orange', '▲ IMPORTANT'], 3: ['green', '● WHEN YOU CAN'] };
const BILL = { 1: 'DUE TODAY OR LATE', 2: 'DUE WITHIN 7 DAYS', 3: 'NOTHING URGENT TO PAY' };
/** When it must be done, in words: "3 DAYS LATE", "DUE TODAY", "5 DAYS LEFT". */
function timeLeft(n) {
  if (n.days === null || n.days === undefined) return n.at ? `WAITING SINCE ${fmt.date(n.at)}` : 'WAITING FOR YOU';
  const d = Math.abs(n.days); const days = `${d} DAY${d === 1 ? '' : 'S'}`;
  return `${n.days < 0 ? `${days} LATE` : n.days === 0 ? 'LAST DAY IS TODAY' : `${days} LEFT`} · ${fmt.date(n.by)}`;
}
export async function overview(el) {
  const c = await header(el, '00 // OVERVIEW', 'Your', 'overview');
  const d = await get('overview', 'list');
  if (c.newClient && !c.proposals) el.append(h('div', { class: 'banner' }, 'WELCOME // WE ARE PREPARING YOUR PROPOSAL AND CONTRACT. THEY SHOW UP HERE WHEN THEY ARE READY TO SIGN'));
  el.append(h('div', { id: 'attention' }), card('NEEDS ATTENTION // MOST URGENT FIRST', d.todo.length
    ? h('ol', { class: 'att' }, d.todo.map((n) => h('li', { class: 'ov-' + LEVEL[n.level][0] },
      h('span', { class: 'chip' }, LEVEL[n.level][1]),
      h('div', { class: 'att-text' }, h('strong', {}, n.text), h('div', { class: 'mono small muted' }, timeLeft(n))),
      h('a', { class: 'btn sm' + (n.level < 3 ? ' primary' : ''), href: n.page }, n.action))))
    : h('div', { class: 'empty' }, 'NOTHING NEEDS YOUR ATTENTION // ALL CAUGHT UP')));
  // Every box opens its page (Enter works too). The attention box jumps to the list above it.
  const tile = (colour, go, ...s) => {
    const t = stat(...s); t.classList.add('tile', 'tile-' + colour, 'tile-link');
    const open = () => (typeof go === 'function' ? go() : (location.hash = go));
    Object.assign(t, { tabIndex: 0, title: 'Open' }); t.setAttribute('role', 'link');
    t.addEventListener('click', open); t.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    t.append(h('div', { class: 'mono small tile-go' }, 'OPEN →')); return t;
  };
  const toAttention = () => (d.todo.length === 1 ? (location.hash = d.todo[0].page) : document.getElementById('attention')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  const count = [1, 2, 3].map((l) => [d.todo.filter((n) => n.level === l).length, LEVEL[l][1].slice(2)]).filter(([n]) => n).map(([n, l]) => `${n} ${l}`).join(' · ');
  const bill = Math.min(3, ...d.todo.filter((n) => n.page === '#/invoices').map((n) => n.level)); // the most urgent unpaid invoice sets the colour
  el.append(h('div', { class: 'grid g4' }, tile('ink', toAttention, d.todo.length, d.todo.length === 1 ? 'THING NEEDS YOUR ATTENTION' : 'THINGS NEED YOUR ATTENTION', { sub: count || 'ALL CAUGHT UP' }),
    tile('blue', '#/projects', d.projects, 'YOUR PROJECTS'), tile(LEVEL[bill][0], '#/invoices', fmt.money(d.outstanding), 'OUTSTANDING BALANCE', { sub: Number(d.outstanding) > 0 ? BILL[bill] : 'ALL PAID' }), tile('sand', '#/support', c.AcctName || '—', 'YOUR ACCOUNT MANAGER', { sub: 'ASK OR SEND A REQUEST' })));
  el.append(card('LATEST NEWS', d.news.length
    ? h('ul', { class: 'att' }, d.news.map((n) => h('li', { class: 'ov-blue' }, h('div', { class: 'att-text' }, n.text, h('div', { class: 'mono small muted' }, fmt.date(n.at))), h('a', { class: 'btn sm', href: n.page }, 'OPEN →'))))
    : h('p', { class: 'small muted' }, 'No news yet. Project updates, reports, payments and replies show up here by themselves.')));
}

// ---------------- 01 projects ----------------
export async function projects(el, params = []) {
  if (params[0]) { await projectPage(el, Number(params[0])); return; }
  const c = await header(el, '01 // PROJECTS', 'Your', 'projects');
  el.append(h('div', { class: 'grid g4' }, stat(c.pendingReviews, 'ITEMS WAITING FOR YOUR REVIEW', { key: c.pendingReviews > 0 }), stat(c.openTickets, 'OPEN REQUESTS'), stat(c.AcctName || '—', 'YOUR ACCOUNT MANAGER')));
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
  el.append(card('MILESTONES', simpleTable([{ key: 'Title1', label: 'MILESTONE' }, { label: 'TARGET', render: (m) => fmt.date(m.Due1) }, { label: 'STATUS', render: (m) => chip(m.Status1) }, { label: 'COMPLETED', render: (m) => fmt.date(m.Completed1) }, { label: 'ASSETS', render: (m) => assetLinks(m.assets, m.DLVid1) }], p.milestones, { empty: 'NO MILESTONES' })));
  el.append(card('IN PROGRESS', simpleTable([{ key: 'Title1', label: 'ITEM' }, { key: 'Workstream1', label: 'AREA' }, { label: 'TARGET', render: (t) => fmt.date(t.Due1) }, { label: 'STATUS', render: (t) => chip(t.Status1) }], p.inProgress, { empty: 'NOTHING IN PROGRESS' })));
  el.append(card('COMPLETED WORK (VERIFIED)', simpleTable([{ key: 'Title1', label: 'ITEM' }, { key: 'Workstream1', label: 'AREA' }, { key: 'Phase1', label: 'PHASE' }, { label: 'COMPLETED', render: (t) => fmt.date(t.Completed1) },
    { label: 'YOUR DECISION', render: (t) => (t.ClientDecision1 ? chip(t.ClientDecision1) : '—') }, { label: 'ASSETS', render: (t) => assetLinks(t.assets, t.DLVid1) }], p.completed, { empty: 'NOTHING COMPLETED YET' })));
}

// ---------------- 02 reviews ----------------
export async function reviews(el, params = []) {
  if (params[0]) { await reviewPage(el, Number(params[0])); return; }
  await header(el, '02 // REVIEWS', 'Waiting for your', 'review');
  const r = await get('reviews', 'list');
  const asked = (await get('support', 'list')).filter((t) => t.Type1 === 'Change Request');
  el.append(h('div', { class: 'row' }, h('button', { class: 'primary', on: { click: () => newTicket(CHANGE) } }, 'SEND A REQUEST →')));
  el.append(h('p', { class: 'small muted' }, 'Items waiting for your decision passed KAM TEAM quality assurance before they were sent to you. Accept them, or request changes with a comment.'));
  el.append(card('WAITING FOR YOUR DECISION', simpleTable([{ key: 'Project', label: 'PROJECT', mono: true }, { key: 'Title1', label: 'ITEM' }, { key: 'Version1', label: 'VERSION' },
    { label: '', render: () => h('span', { class: 'chip a' }, '▲ YOUR REVIEW') }], r.waiting, { onRow: (d) => { location.hash = '#/reviews/' + d.DLVid1; }, empty: 'NOTHING WAITING // ALL CAUGHT UP' })));
  el.append(card('WORK IN PROGRESS // THE LATEST WORK OF YOUR TEAM', h('p', { class: 'small muted' }, 'So you can follow the progress. Work here is not checked by QA yet and may still change: you are asked to accept it once it passed QA.'),
    simpleTable([{ key: 'Project', label: 'PROJECT', mono: true }, { key: 'Title1', label: 'WORK' }, { key: 'Workstream1', label: 'AREA' }, { key: 'By', label: 'BY' },
      { label: 'WHERE IT IS', render: (d) => h('span', { class: 'chip' + (d.Status1 === 'For Review' ? ' a' : '') }, d.stage) }, { label: 'LAST UPDATE', render: (d) => fmt.date(d.updated) }, { label: 'DUE', render: (d) => fmt.date(d.Due1) },
      { label: 'LATEST REPORT', render: (d) => (d.report ? h('span', { class: 'small', title: d.report.text }, `${fmt.date(d.report.at)} · ${d.report.text.length > 140 ? d.report.text.slice(0, 140) + '… (open it to read all)' : d.report.text}`) : '—') },
      { label: 'THE PRODUCT', render: (d) => assetLinks(d.assets, d.DLVid1) }], r.progress || [], { onRow: (d) => { location.hash = '#/reviews/' + d.DLVid1; }, empty: 'NOTHING IN PROGRESS RIGHT NOW' })));
  el.append(card('YOUR PAST DECISIONS', simpleTable([{ key: 'Project', label: 'PROJECT', mono: true }, { key: 'Title1', label: 'ITEM' }, { label: 'DECISION', render: (d) => chip(d.ClientDecision1) }, { key: 'ClientComment1', label: 'YOUR COMMENT' }],
    r.decided, { onRow: (d) => { location.hash = '#/reviews/' + d.DLVid1; }, empty: 'NO DECISIONS YET' })));
  el.append(card('REQUESTS YOU SENT', simpleTable([{ key: 'No1', label: 'REQUEST', mono: true }, { key: 'Subject1', label: 'SUBJECT' }, { key: 'Project', label: 'PROJECT', mono: true }, { label: 'STATUS', render: (t) => chip(t.Status1) }, { label: 'SENT', render: (t) => fmt.date(t.TKTdate1) }],
    asked, { onRow: (t) => { location.hash = '#/support/' + t.TKTid1; }, empty: 'NO REQUESTS YET // SEND A REQUEST → IF YOU WANT SOMETHING CHANGED OR ADDED' })));
}
async function reviewPage(el, id) {
  const d = await get('reviews', 'get', { id });
  el.append(pageHead(`02 // ${d.Project}`, d.Title1, '', [h('a', { href: '#/reviews', class: 'btn' }, '← REVIEWS')]));
  el.append(card('ITEM', kv([['PROJECT', `${d.Project} (${d.Package1})`], ['AREA', d.Workstream1], ['VERSION', d.Version1], ['LINK', d.Url1 ? h('a', { href: d.Url1, target: '_blank', rel: 'noopener', on: { click: () => tellOpened(d.DLVid1) } }, 'OPEN THE DELIVERABLE →') : '—'],
    ['STATUS', d.awaiting ? h('span', { class: 'chip a' }, '▲ WAITING FOR YOUR DECISION') : chip(d.ClientDecision1 || d.Status1)], ['YOUR COMMENT', d.ClientComment1]])));
  const mine = splitPictures(d.files.filter((f) => Number(f.fromClient))).pictures;
  put(el, card('WORK REPORT // WHAT THE TEAM DID, NEWEST FIRST', d.reports?.length ? h('div', { class: 'stack' }, d.reports.map((w) => h('div', { class: 'note' }, h('div', { class: 'mono small muted' }, `${w.by} · ${fmt.dt(w.at)}`), h('div', { style: { whiteSpace: 'pre-wrap' } }, w.text))))
    : h('div', { class: 'small muted' }, 'No work report yet. The team writes one each time they hand the work in.')),
  card('THE PRODUCT // FILES AND LINKS', fileList(d.files.filter((f) => !Number(f.fromClient)))), mine.length ? card('PICTURES YOU SENT', pictures(mine)) : null, card('MESSAGES', thread(d.notes)));
  if (d.awaiting) {
    el.append(h('div', { class: 'row' },
      h('button', { class: 'primary', on: { click: async () => {
        const c = await confirmModal({ title: 'ACCEPT THIS ITEM', body: 'You confirm this item meets what was agreed. You can still send a request later.', reason: 'Comment (optional)', reasonRequired: false, confirmLabel: 'ACCEPT →' });
        if (c !== null) { try { const r = await post('reviews', 'decide', { id: d.DLVid1, decision: 'Accepted', Comment1: c || undefined }); toast(r.message); rerender(); } catch (e) { toast(e.message, 'err'); } }
      } } }, 'ACCEPT →'),
      h('button', { on: { click: async () => {
        const r = await formModal({ title: 'REQUEST CHANGES', intro: 'Tell the team exactly what to change. A picture helps: for example a screenshot of the part you mean.', submitLabel: 'REQUEST CHANGES →',
          fields: [{ name: 'Comment1', label: 'What should change', type: 'textarea', required: true }, pictureField()],
          onSubmit: async ({ pictures: pics, ...v }) => { await sendPictures('reviews', d.DLVid1, pics); return post('reviews', 'decide', { id: d.DLVid1, decision: 'Changes Requested', ...v }); } });
        if (r) { toast(r.message); rerender(); }
      } } }, 'REQUEST CHANGES →')));
  } else {
    el.append(h('div', { class: 'row' }, h('button', { on: { click: () => newTicket({ ...CHANGE, PRJid1: d.PRJid1, Subject1: `About: ${d.Title1}`.slice(0, 200) }) } }, 'SEND A REQUEST →'), h('span', { class: 'small muted' }, 'Want something changed or added? Ask here.')));
  }
}

// ---------------- 03 reports ----------------
export async function reports(el, params = []) {
  if (params[0] && params[0] !== 'work') { await reportPage(el, Number(params[0])); return; }
  await header(el, '03 // REPORTS', 'Your', 'reports');
  const [rows, work] = await Promise.all([get('reports', 'list'), get('reports', 'work').catch(() => [])]);
  const sent = (x) => x.append(simpleTable([{ key: 'Project', label: 'PROJECT', mono: true }, { key: 'Type1', label: 'TYPE' }, { label: 'PERIOD', render: (r) => `${fmt.date(r.From1)} → ${fmt.date(r.To1)}` },
    { label: 'VERSION', render: (r) => 'v' + r.Version1 + (r.PrevREPid1 ? ' (CORRECTED)' : '') }, { label: 'SENT', render: (r) => fmt.date(r.Sent1) }], rows, { onRow: (r) => { location.hash = '#/reports/' + r.REPid1; }, empty: 'NO REPORTS YET' }));
  const done = (x) => x.append(h('p', { class: 'small muted' }, 'What the team did, written each time they hand in a piece of work, newest first. Work that QA has not checked yet may still change.'),
    work.length ? h('div', { class: 'stack' }, work.map((w) => h('div', { class: 'note' },
      h('div', { class: 'row' }, h('a', { href: '#/reviews/' + w.DLVid1 }, w.Title1), h('span', { class: 'mono small muted' }, `${w.Project} · ${w.by} · ${fmt.dt(w.at)}`), chip(w.Status1),
        w.url ? h('a', { class: 'btn sm', href: w.url, target: '_blank', rel: 'noopener noreferrer', on: { click: () => tellOpened(w.DLVid1) } }, 'OPEN THE PRODUCT →') : null),
      h('div', { style: { whiteSpace: 'pre-wrap', marginTop: '6px' } }, w.text)))) : h('div', { class: 'small muted' }, 'NO WORK REPORTS YET'));
  el.append(tabset([{ id: 'sent', label: 'REPORTS' + (rows.length ? ` (${rows.length})` : ''), render: sent }, { id: 'work', label: 'WORK REPORTS' + (work.length ? ` (${work.length})` : ''), render: done }], params[0] === 'work' ? 'work' : undefined));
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
  el.append(h('div', { class: 'grid g4' }, stat(fmt.money(d.outstanding), 'OUTSTANDING BALANCE', { key: Number(d.outstanding) > 0 }), stat(sdt(d.sdt.balance), 'SERVICE DISCOUNT TOKENS (SDT)', { sub: `RECEIVED ${sdt(d.sdt.issued)} · USED ${sdt(d.sdt.used)}` })));
  if (open.length) {
    el.append(card('HOW TO PAY', h('p', { class: 'small' }, methods.length
      ? `Press PAY → and choose how to pay: ${methods.map((m) => m.label).join(', ')}. Scan the code${methods.some((m) => m.kind === 'link') ? ' or open the payment link' : ''}, put the invoice number in the payment reference, then press I'VE PAID → so our Finance team can check it.`
      : 'Pay by bank transfer to the account on your invoice, with the invoice number as the reference. Then press PAY → and I\'VE PAID → so our Finance team can check it.'),
    h('div', { class: 'stack' }, open.map((i) => h('div', { class: 'row pay-row' },
      h('span', { class: 'mono' }, i.No1), h('span', {}, `${fmt.money(i.Balance1)} · due ${fmt.date(i.Due1)}`), chip(i.Status1),
      i.sdt.asked ? h('span', { class: 'small' }, `− ${sdt(i.sdt.asked)} = `, h('strong', {}, `${fmt.money(i.sdt.toPay)} left to pay`)) : Number(i.sdt.usable) > 0 ? h('span', { class: 'small' }, `− ${sdt(i.sdt.usable)} if you use your tokens = `, h('strong', {}, fmt.money(i.sdt.left))) : null,
      h('button', { class: 'sm primary', on: { click: () => payModal(i, methods) } }, 'PAY →'),
      i.sdt.asked ? h('span', { class: 'chip', title: 'Finance takes the tokens off your invoice' }, 'TOKENS REQUESTED // FINANCE IS CHECKING') : null,
      i.noticeSent ? h('span', { class: 'chip', title: 'Finance is checking your payment' }, `${i.noticeAmount ? fmt.money(i.noticeAmount) + ' ' : ''}NOTICE SENT // FINANCE IS CHECKING`) : null)))));
  }
  el.append(tokenGuide(d));
  el.append(simpleTable([{ key: 'No1', label: 'INVOICE', mono: true }, { key: 'Type1', label: 'TYPE' }, { label: 'ISSUED', render: (i) => fmt.date(i.Issue1) }, { label: 'DUE', render: (i) => fmt.date(i.Due1) },
    { label: 'TOTAL', num: true, render: (i) => fmt.money(i.Total1) }, { label: 'PAID', num: true, render: (i) => fmt.money(i.Paid1) }, { label: 'BALANCE', num: true, render: (i) => fmt.money(i.Balance1) }, { label: 'STATUS', render: (i) => chip(i.Status1) },
    { label: 'PAYMENTS', render: (i) => (i.payments.length ? i.payments.map((p) => (p.Method1 === 'SDT' ? `${fmt.date(p.Paid1)} Tokens ${sdt(p.Amount1)}` : `${fmt.date(p.Paid1)} ${p.Method1} ${fmt.money(p.Amount1)}`)).join(' · ') : '—') }],
  d.invoices, { empty: 'NO INVOICES YET' }));
  el.append(h('p', { class: 'small muted' }, 'Questions about an invoice? Send one in 06 HEALTH CENTER. Never send card numbers or passwords through the portal or by email.'));
}

/** How a Service Discount Token changes what the client pays. The example uses their own open invoice when tokens fit it. */
function tokenGuide(d) {
  const has = Number(d.sdt.balance) > 0;
  const fits = d.invoices.find((i) => payable(i) && !i.sdt.asked && Number(i.sdt.usable) > 0);
  return card('SERVICE DISCOUNT TOKENS (SDT) // HOW TO USE THEM',
    h('p', { class: 'small' }, h('strong', {}, '1 token = US$1 off an invoice. '), has ? `You have ${sdt(d.sdt.balance)}. ` : 'You have no tokens yet. ', 'You get tokens when a business you referred becomes a KAM TEAM client: your code is in ', h('a', { href: '#/services' }, '07 SERVICES'), '.'),
    fits ? kv([['INVOICE', fits.No1], ['BALANCE', fmt.money(fits.Balance1)], ['YOUR TOKENS', '− ' + sdt(fits.sdt.usable)], ['LEFT TO PAY', h('strong', {}, fmt.money(fits.sdt.left))]])
      : kv([['EXAMPLE SETUP INVOICE', '$500.00'], ['50 TOKENS', '− 50.00 SDT'], ['LEFT TO PAY', h('strong', {}, '$450.00')]]),
    fits ? h('div', { class: 'row', style: { margin: '10px 0' } }, h('button', { class: 'sm primary', on: { click: () => useTokens(fits) } }, 'USE MY TOKENS →')) : null,
    h('p', { class: 'small muted' }, (Number(d.sdt.referral) > 0 || !has ? 'Tokens from referrals are for the setup fee of another service, not your first one and not monthly fees. ' : '') + 'Tokens are a discount, never cash. Finance takes them off the invoice, usually within 1 business day.'));
}
async function useTokens(i) {
  const r = await formModal({ title: `USE MY TOKENS // ${i.No1}`, submitLabel: 'USE TOKENS →',
    intro: `Balance ${fmt.money(i.Balance1)}. You can use up to ${sdt(i.sdt.usable)} here; with all of them ${fmt.money(i.sdt.left)} is left to pay. Finance takes them off the invoice.`,
    fields: [{ name: 'Amount1', label: 'TOKENS TO USE (1 TOKEN = US$1)', type: 'money', required: true, value: i.sdt.usable, validate: (v) => (/^\d{1,16}(\.\d{1,2})?$/.test(v) ? '' : 'A NUMBER WITH AT MOST 2 DECIMALS') }],
    onSubmit: (v) => post('invoices', 'use_sdt', { INVid1: i.INVid1, ...v }) });
  if (r) { toast(r.message || 'SENT'); rerender(); }
}

/** Link payloads may carry {amount} / {invoice}; a bank QR (EMV) is shown exactly as Finance saved it. */
const payPayload = (m, i) => (m.kind === 'link' ? m.payload.replaceAll('{amount}', encodeURIComponent(i.sdt?.toPay ?? i.Balance1)).replaceAll('{invoice}', encodeURIComponent(i.No1)) : m.payload);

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
    kv([['INVOICE', i.No1], ['BALANCE', fmt.money(i.Balance1)], i.sdt.asked ? ['TOKENS REQUESTED', '− ' + sdt(i.sdt.asked)] : null, ['AMOUNT TO PAY', h('strong', {}, fmt.money(i.sdt.toPay))], ['DUE', fmt.date(i.Due1)]].filter(Boolean)),
    !i.sdt.asked && !i.noticeSent && Number(i.sdt.usable) > 0 ? h('div', { class: 'banner ok' }, `YOU CAN USE ${sdt(i.sdt.usable)} HERE AND PAY ${fmt.money(i.sdt.left)} INSTEAD // USE YOUR TOKENS FIRST, THEN PAY THE REST`) : null,
    methods.length
      ? h('div', { class: 'payqr-grid' }, methods.map(qrBox))
      : h('p', { class: 'small' }, 'No QR code has been set up yet. Please pay by bank transfer to the account on your invoice.'),
    h('p', { class: 'small' }, h('strong', {}, `Use ${i.No1} as the payment reference. `), methods.some((m) => m.kind === 'emv') ? 'Enter the amount yourself in your banking app if it does not fill in. ' : '', 'After paying, press I\'VE PAID → so we can match it.'),
    h('p', { class: 'small muted' }, 'You pay in your own banking, e-wallet or transfer app: KAM TEAM never sees your card or account details. Your invoice updates once Finance has confirmed the money arrived.'));
  const m = modal({ title: `PAY ${i.No1}`, body, wide: methods.length > 1,
    footer: [
      !i.sdt.asked && !i.noticeSent && Number(i.sdt.usable) > 0 ? h('button', { type: 'button', on: { click: () => { m.close(); useTokens(i); } } }, 'USE MY TOKENS →') : null,
      i.noticeSent ? h('span', { class: 'chip' }, 'NOTICE ALREADY SENT // FINANCE IS CHECKING') : h('button', { class: 'primary', on: { click: () => { m.close(); paidNotice(i, methods); } } }, 'I\'VE PAID →')] });
}

async function paidNotice(i, methods) {
  const opts = [...new Set([...methods.map((x) => x.label), 'Bank Transfer', 'Other'])];
  const r = await formModal({ title: `I'VE PAID ${i.No1}`, submitLabel: 'SEND TO FINANCE →',
    intro: 'Tell us about the payment so Finance can find it. Use the transfer or transaction ID from your receipt, never a card or full account number.',
    fields: [
      { name: 'Paid1', label: 'DATE PAID', type: 'date', required: true, value: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }) },
      { name: 'Amount1', label: 'AMOUNT PAID', type: 'money', required: true, value: Number(i.sdt?.toPay) > 0 ? i.sdt.toPay : i.Balance1, validate: (v) => (/^\d{1,16}(\.\d{1,2})?$/.test(v) ? '' : 'A NUMBER WITH AT MOST 2 DECIMALS') },
      { name: 'Method1', label: 'PAID WITH', type: 'select', required: true, options: opts, value: opts[0] },
      { name: 'Reference1', label: 'TRANSFER / TRANSACTION ID', required: true, placeholder: 'From your receipt', validate: (v) => ((v.match(/\d/g) || []).length >= 8 && /\d[\d \-]{6,}\d/.test(v) ? 'NOT A CARD OR ACCOUNT NUMBER // THE TRANSACTION ID, OR LAST 4 DIGITS AT MOST' : '') },
    ],
    onSubmit: (v) => post('invoices', 'paid', { INVid1: i.INVid1, ...v }) });
  if (r) { toast(r.message || 'SENT'); rerender(); }
}

// ---------------- 05 assets ----------------
export async function assets(el, params = []) { // #/assets/<tab>: work, progress, accounts or ghl (from the news)
  await header(el, '05 // ASSETS', 'Your digital', 'assets');
  const d = await get('assets', 'list');
  el.append(h('div', { class: 'banner warn', role: 'note' }, d.note));
  const n = (rows) => (rows.length ? ` (${rows.length})` : '');
  el.append(tabset([
    { id: 'work', label: 'FINISHED WORK' + n(d.work), render: (x) => x.append(card('FINISHED WORK // LINKS AND FILES OF EVERY PIECE OF WORK WE COMPLETED', simpleTable([{ label: 'WORK', render: (w) => h('span', {}, w.Title1, ' ', Number(w.Milestone1) ? h('span', { class: 'chip ink' }, 'MILESTONE') : null) }, { label: 'PROJECT', render: (w) => h('a', { href: '#/projects/' + w.PRJid1, class: 'mono' }, w.Project) }, { key: 'Workstream1', label: 'AREA' },
    { label: 'COMPLETED', render: (w) => (w.Status1 === 'Completed' ? fmt.date(w.Completed1) : h('a', { href: '#/reviews/' + w.DLVid1 }, 'WAITING FOR YOUR REVIEW →')) }, { label: 'ASSETS', render: (w) => assetLinks(w.assets, w.DLVid1) }], d.work, { empty: 'NO FINISHED WORK YET // IT SHOWS UP HERE BY ITSELF' }))) },
    { id: 'progress', label: 'WORK IN PROGRESS' + n(d.progress || []), render: (x) => x.append(card('WORK IN PROGRESS // THE PRODUCT SO FAR, NOT CHECKED BY QA YET (IT MAY STILL CHANGE)', simpleTable([{ key: 'Title1', label: 'WORK' },
      { key: 'Project', label: 'PROJECT', mono: true }, { key: 'Workstream1', label: 'AREA' }, { key: 'By', label: 'BY' }, { label: 'WHERE IT IS', render: (w) => h('span', { class: 'chip' }, w.stage) },
      { label: 'LAST UPDATE', render: (w) => fmt.date(w.updated) }, { label: 'THE PRODUCT', render: (w) => assetLinks(w.assets, w.DLVid1) }], d.progress || [], { onRow: (w) => { location.hash = '#/reviews/' + w.DLVid1; }, empty: 'NOTHING IN PROGRESS WITH A PRODUCT YET' }))) },
    { id: 'accounts', label: 'ACCOUNTS & PLATFORMS' + n(d.assets), render: (x) => x.append(card('YOUR ACCOUNTS AND PLATFORMS', simpleTable([{ key: 'Type1', label: 'TYPE' }, { key: 'Name1', label: 'ASSET' }, { key: 'Provider1', label: 'PROVIDER' }, { key: 'OwnedBy1', label: 'OWNED BY' },
    { label: 'KAM ACCESS', render: (a) => a.Access1 || '—' }, { label: 'MFA', render: (a) => a.Mfa1 || '—' }, { label: 'RENEWAL', render: (a) => fmt.date(a.Renewal1) }, { label: 'STATUS', render: (a) => chip(a.Status1) }], d.assets, { empty: 'NO ASSETS RECORDED' }))) },
    { id: 'ghl', label: 'GOHIGHLEVEL' + n(d.ghl), render: (x) => x.append(card('GOHIGHLEVEL ACCOUNTS', simpleTable([{ key: 'Name1', label: 'ACCOUNT' }, { key: 'Plan1', label: 'PLAN' }, { key: 'Snapshot1', label: 'SNAPSHOT' }, { label: 'LIVE', render: (g) => fmt.date(g.Live1) }, { label: 'STATUS', render: (g) => chip(g.Status1) }], d.ghl, { empty: 'NO GHL ACCOUNTS' }))) },
  ], ['work', 'progress', 'accounts', 'ghl'].includes(params[0]) ? params[0] : undefined));
}

// ---------------- 06 health center (module id: support) ----------------
export async function support(el, params = []) {
  if (params[0]) { await ticketPage(el, Number(params[0])); return; }
  await header(el, '06 // HEALTH CENTER', 'Health', 'center');
  el.append(h('div', { class: 'row' }, h('button', { class: 'primary', on: { click: () => newTicket() } }, 'SUPPORT / COMPLAINT →'), h('span', { class: 'small muted' }, 'Need help, or something is wrong? Tell us here. You can add pictures.')));
  const rows = await get('support', 'list');
  el.append(simpleTable([{ key: 'No1', label: 'REQUEST', mono: true }, { key: 'Subject1', label: 'SUBJECT' }, { key: 'Type1', label: 'TYPE' }, { key: 'Priority1', label: 'PRIORITY' },
    { label: 'STATUS', render: (t) => chip(t.Status1) }, { label: 'OPENED', render: (t) => fmt.date(t.TKTdate1) }, { label: 'RATING', render: (t) => (t.Csat1 ? `${t.Csat1} / 5` : ['Resolved', 'Closed'].includes(t.Status1) ? h('span', { class: 'chip a' }, '▲ PLEASE RATE') : '—') }],
  rows, { onRow: (t) => { location.hash = '#/support/' + t.TKTid1; }, empty: 'NO REQUESTS YET' }));
}
const CHANGE = { title: 'SEND A REQUEST', Type1: 'Change Request' }; // from 02 REVIEWS
async function newTicket(pre = {}) {
  const prj = await get('projects', 'list');
  const r = await formModal({ title: pre.title || 'SUPPORT / COMPLAINT', intro: 'A change to the agreed scope (Change Request) is answered with a written change order before any work begins. Never include passwords or card numbers.', fields: [
    { name: 'Type1', label: 'Type', type: 'select', required: true, options: ['Support', 'Complaint', 'Change Request'], value: pre.Type1 || 'Support' },
    { name: 'Priority1', label: 'Priority', type: 'select', required: true, options: ['Low', 'Normal', 'High', 'Urgent'], value: 'Normal' },
    { name: 'PRJid1', label: 'Project (optional)', type: 'select', options: prj.map((p) => ({ value: p.PRJid1, label: `${p.Code1} ${p.Package1}` })), value: pre.PRJid1 },
    { name: 'Subject1', label: 'Subject', type: 'text', required: true, value: pre.Subject1 }, { name: 'Body1', label: 'Details', type: 'textarea', required: true }, pictureField()], submitLabel: 'SEND REQUEST →',
  onSubmit: async ({ pictures: pics, ...v }) => withPictures(await post('support', 'create', v), pics) });
  if (r?.TKTid1) { toast(r.message, r.warn ? 'warn' : undefined); location.hash = '#/support/' + r.TKTid1; }
}
/** The message is already saved: if a picture fails, say so instead of sending the message twice. */
async function withPictures(r, pics, id = r.TKTid1) {
  try { if (id) await sendPictures('support', id, pics); return r; } catch (e) { return { ...r, warn: true, message: `YOUR MESSAGE WAS SENT, BUT NOT EVERY PICTURE // ${e.message} // PRESS REPLY → TO ADD THEM` }; }
}
async function ticketPage(el, id) {
  const t = await get('support', 'get', { id });
  el.append(pageHead(`06 // ${t.No1}`, t.Subject1, '', [h('a', { href: '#/support', class: 'btn' }, '← HEALTH CENTER')]));
  el.append(card('REQUEST', kv([['TYPE', t.Type1], ['PRIORITY', t.Priority1], ['PROJECT', t.Project], ['STATUS', chip(t.Status1)], ['OPENED', fmt.dt(t.TKTdate1)], ['FIRST REPLY', fmt.dt(t.FirstResp1)], ['RESOLVED', fmt.dt(t.Resolved1)], ['YOUR RATING', t.Csat1 ? `${t.Csat1} / 5` : '—']])));
  const { pictures: pics, rest } = splitPictures(t.files);
  put(el, card('MESSAGES', thread(t.thread)), pics.length ? card('PICTURES', pictures(pics)) : null, rest.length ? card('FILES', fileList(rest)) : null);
  el.append(h('div', { class: 'row' },
    t.Status1 !== 'Closed' ? h('button', { class: 'primary', on: { click: async () => {
      const r = await formModal({ title: `REPLY // ${t.No1}`, fields: [{ name: 'Body1', label: 'Message', type: 'textarea', required: true }, pictureField()], submitLabel: 'SEND →',
        onSubmit: async ({ pictures: p, ...v }) => withPictures(await post('support', 'reply', { id: t.TKTid1, ...v }), p, t.TKTid1) });
      if (r) { toast(r.message, r.warn ? 'warn' : undefined); rerender(); }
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
  return card(`SERIES // KAM PACKAGE TRAINING · ${TRAINING.length} SHORT EPISODES · WHAT EACH SERVICE INCLUDES`, grid);
}
const incl = (title, items) => (items.length ? h('div', {}, h('div', { class: 'mono small muted' }, title), h('ul', { class: 'small' }, items.map((x) => h('li', {}, x)))) : null);

// SERVICE DISCOUNT TOKENS (SDT): a new client gives your code to KAM; you get tokens for another service, never cash.
function referralCard(r) {
  const copy = h('button', { class: 'sm', type: 'button', on: { click: async () => {
    try { await navigator.clipboard.writeText(r.code); toast('CODE COPIED'); } catch (e) { toast('COPY FAILED: SELECT THE CODE AND COPY IT'); }
  } } }, 'COPY CODE');
  return card('MY SERVICE DISCOUNT TOKENS (SDT) // MY REFERRAL CODE',
    h('div', { class: 'grid g2' }, stat(h('span', { style: { userSelect: 'all' } }, r.code), 'YOUR CODE'), stat(sdt(r.available), 'TOKENS TO USE // 1 TOKEN = US$1 OFF', { key: Number(r.available) > 0, sub: Number(r.used) > 0 ? `USED SO FAR ${sdt(r.used)}` : undefined })),
    r.canRefer ? h('div', { class: 'row', style: { margin: '10px 0' } }, copy) : h('div', { class: 'banner warn' }, 'YOUR CODE WORKS WHILE YOU HAVE A SIGNED, ACTIVE CONTRACT'),
    h('p', { class: 'small' }, `Know a business that needs KAM TEAM? Ask them to tell us your code, or just the number ${r.number}, when they talk to us. When they pay the setup deposit of their first service, you get ${r.pct}% of that deposit in tokens.`),
    h('p', { class: 'small' }, 'Use tokens on the setup fee of another service: press ASK ABOUT THIS → below. When its invoice arrives, open 04 INVOICES → PAY → USE MY TOKENS →. Tokens are a discount, not cash, and referral tokens are not for monthly fees.'),
    r.rows.length ? simpleTable([{ label: 'DATE', render: (x) => fmt.date(x.COMdate1) }, { label: 'TOKENS', num: true, render: (x) => sdt(x.Amount1) }, { label: 'STATUS', render: (x) => chip(x.Status1) }], r.rows) : null);
}

// The recurring fee of an active package, apart from the one-time setup.
function monthlyRows(s) {
  if (!Number(s.hasMonthly)) return [['MONTHLY FEE', 'Not on this contract']];
  const fee = s.Frequency1 === 'Quarterly' ? `${fmt.money(s.MonthlyFee)} / month, billed ${fmt.money(s.InvoiceFee)} every 3 months` : s.biweekly ? `${fmt.money(s.MonthlyFee)} / month, billed ${fmt.money(s.InvoiceFee)} twice a month` : `${fmt.money(s.MonthlyFee)} / month`;
  const next = { date: fmt.date(s.NextMonthly), preparing: 'Being prepared now', activation: 'After your project is activated' }[s.nextState] || (['Monthly', 'Quarterly', 'Biweekly'].includes(s.Frequency1) ? 'No more on this contract' : 'As agreed in your contract');
  return [['MONTHLY FEE', h('strong', {}, fee)], [s.biweekly ? 'NEXT BIWEEKLY INVOICE' : 'NEXT MONTHLY INVOICE', next]];
}

export async function services(el) {
  await header(el, '07 // SERVICES', 'Your', 'services');
  const d = await get('services', 'list');
  el.append(card('YOUR ACTIVE SERVICES', d.active.length ? h('div', { class: 'svc-grid' }, d.active.map((s) => h('section', { class: 'card' },
    h('h3', {}, pkg(s.Code1, s.Name1)),
    kv([['CONTRACT', s.ContractNo], ['TERM', `${fmt.date(s.Start1)} → ${s.End1 ? fmt.date(s.End1) : 'ONGOING (NO END DATE)'}`], ['PROJECT', s.ProjectStatus ? chip(s.ProjectStatus) : '—'], ...monthlyRows(s)]),
    incl('ONE-TIME SETUP INCLUDES', s.includes.setup), Number(s.hasMonthly) ? incl('MONTHLY MANAGEMENT INCLUDES', s.includes.monthly) : null))) : h('p', { class: 'small muted' }, 'No active service yet.')));
  if (d.referral) el.append(referralCard(d.referral));
  el.append(trainingCard());
  el.append(card('OTHER KAM SERVICES YOU COULD ADD', h('div', { class: 'svc-grid' }, d.others.map((s) => h('section', { class: 'card' },
    h('h3', {}, pkg(s.Code1, s.Name1)),
    h('div', { class: 'small' }, `From ${fmt.money(s.Setup1)} one-time setup · ${fmt.money(s.Monthly1)} / month management`),
      s.setupAfter !== null && s.setupAfter !== undefined ? h('div', { class: 'small' }, 'With your tokens the setup is ', h('strong', {}, fmt.money(s.setupAfter))) : null,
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
  const decline = () => h('button', { class: 'danger', on: { click: () => answer('Declined', { title: 'DECLINE THIS PROPOSAL', body: 'You are not going ahead with this proposal' + (c ? ' and its contract. The contract is withdrawn and cannot be signed anymore.' : '.') + ' Your KAM TEAM contact is told at once.', reason: 'Why (required)', confirmLabel: 'DECLINE →', danger: true }) } }, 'DECLINE PROPOSAL →');
  const toSign = () => h('button', { class: 'primary', on: { click: () => document.getElementById('sign-here').scrollIntoView({ behavior: 'smooth', block: 'start' }) } }, 'GO TO SIGNATURE ↓');
  const accept = () => h('button', { class: 'primary', on: { click: () => answer('Accepted', { title: 'ACCEPT THIS PROPOSAL', body: 'You agree to the packages and prices in this proposal. The contract to sign then appears on this page. Nothing is billed before you sign it.', reason: 'Comment (optional)', reasonRequired: false, confirmLabel: 'ACCEPT →' }) } }, 'ACCEPT PROPOSAL →');
  const open = p.Status1 === 'Sent'; const signing = !!c?.canSign;
  const note = signing ? `READ THE PROPOSAL AND THE CONTRACT BELOW, THEN SIGN ONCE AT THE END${open ? ' // VALID UNTIL ' + fmt.date(p.Valid1) : ''}`
    : c?.signedPdf ? `YOU SIGNED THIS CONTRACT ON ${fmt.date(c.signedOn)} // THANK YOU. DOWNLOAD YOUR SIGNED COPY ABOVE`
      : { Sent: `WAITING FOR YOUR ANSWER // VALID UNTIL ${fmt.date(p.Valid1)}`, Accepted: `YOU ACCEPTED THIS PROPOSAL ON ${fmt.date(p.Decided1)} // THE CONTRACT TO SIGN WILL APPEAR HERE`, Declined: `YOU ANSWERED ON ${fmt.date(p.Decided1)} // WE WILL SEND YOU A NEW VERSION OR CONTACT YOU`, Expired: 'THIS VERSION IS NO LONGER OPEN // A NEWER ONE MAY BE IN YOUR LIST' }[p.Status1];
  const buttons = () => h('div', { class: 'row no-print' }, signing ? toSign() : open ? accept() : null, open || signing ? changes() : null, open || signing ? decline() : null);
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
