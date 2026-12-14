// COO 01 // ONBOARDING & PROJECT ACTIVATION: intake (only CFO-authorized contracts), ACTIVATE PROJECT →, the client
// onboarding checklist, workforce request, kickoff, client access by invitation (ACCESS_GRANT to the CTO), the start gates,
// and the COO's SCOPE REVIEW of proposals.
import { h, fmt, chip, card, simpleTable, pageHead, tabset, countdown, formModal, drawer, kv, toast, confirmModal } from '../../shared/ui/ui.js';
import { app, get, post, postTo, users, rerender } from '../../shared/ui/core.js';
import { recordPanels, taskTable, showClientLogin } from '../../shared/ui/panels.js';
import { act, withReason, banner, checksList, pkgTag, aiBanner, flag, NO_PASSWORDS } from './lib.js';

const ctx = { users };

export async function onboarding(el, params = []) {
  if (params[0] === 'scope') { await scopeTab(el, params[1]); return; }
  if (params[0]) { await projectPage(el, Number(params[0])); return; }
  el.append(pageHead('COO // 01 // ONBOARDING', 'Client', 'onboarding'));
  el.append(banner('NORMAL RULE: 50% DEPOSIT FIRST, THEN WORK // START CLIENT → STARTS NOW AS A WRITTEN EXCEPTION: THE DEPOSIT IS STILL BILLED AND DUE BY A DATE'));
  el.append(tabset([
    { id: 'intake', label: 'INTAKE', render: intake },
    { id: 'active', label: 'IN ONBOARDING', render: inOnboarding },
    app.can('coo.projects.activate') ? { id: 'scope', label: 'SCOPE REVIEW (PROPOSALS)', render: (x) => scopeTab(x) } : null,
  ]));
}

async function intake(el) {
  const rows = await get('onboarding', 'intake');
  el.append(simpleTable([
    { key: 'No1', label: 'CONTRACT', mono: true }, { key: 'Company1', label: 'CLIENT' },
    { label: 'PACKAGES', render: (c) => h('span', {}, c.packages.map((p) => pkgTag(p.Code1, p.Code1 === 'CUSTOM' ? p.Name1 : ''))) },
    { label: 'SIGNED', render: (c) => fmt.date(c.Signed1) }, { key: 'AcctName', label: 'ACCOUNT MANAGER' },
    { label: 'FLAGS', render: (c) => h('span', {}, Number(c.Regulated1) ? flag('A', 'REGULATED // DPA + PIA') : null, c.AiLimit1 ? flag('A', 'AI RESTRICTED') : null) },
    { label: 'ACTIVATION', render: (c) => (c.ready ? chip('Approved') : h('span', { class: 'chip r' }, '■ ' + c.waiting)) },
    { label: '', render: (c) => h('div', { class: 'row' },
      app.can('coo.projects.activate') && (c.ready || (c.Activation1 === 'Open' && app.can('cfo.approvals.decide'))) ? h('button', { class: 'sm primary', on: { click: (e) => { e.stopPropagation(); startClient(c); } } }, 'START CLIENT →') : null,
      c.ready && app.can('coo.projects.activate') ? h('button', { class: 'sm', on: { click: (e) => { e.stopPropagation(); activate(c); } } }, 'ACTIVATE PROJECT →') : null) },
  ], rows, { empty: 'NO SIGNED CONTRACTS WAITING // QUEUE CLEAR' }));
}

/**
 * START CLIENT: one form, three steps, each in the system that owns it: CFO approves the start (deposit later), COO creates the
 * running project with its first tasks, CTO creates the client login. A step that fails can be done again; finished steps stay.
 */
async function startClient(c) {
  const day = (n) => { const d = new Date(Date.now() + n * 864e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const needLogin = c.contact && !c.contact.linked;
  const canLogin = needLogin && c.contact.hasEmail && (app.can('cgo.oneperson') || (app.can('cto.users.manage') && app.can('cto.access.manage')));
  let approved = c.ready;
  const r = await formModal({ title: `START CLIENT // ${c.Company1}`, ctx, submitLabel: 'START CLIENT →',
    intro: `${c.No1} · ${c.packages.map((p) => p.Code1).join(', ')}. The client sees the project right away. The checklist, workforce approval and kickoff are finished while work runs.`
      + (c.noDeposit ? ' No setup deposit on this contract: the setup fee is on the biweekly invoices.' : '') + (canLogin ? ` A portal login is made for ${c.contact.Name1}.` : ''), fields: [
      ...(c.ready || c.noDeposit ? [] : [{ name: 'PayBy1', label: 'Deposit must be paid by', type: 'date', required: true, value: day(14), hint: 'Up to 60 days. Finance still sends the deposit invoice.' },
        { name: 'Note1', label: 'Reason to start before payment', type: 'textarea', required: true }]),
      { name: 'PmUid1', label: 'Project Manager', type: 'user', perm: 'coo.projects.manage', required: true, value: app.can('coo.projects.manage') ? app.me.Uid1 : '' },
      { name: 'ProducerUid1', label: 'Who does the first tasks (empty = the Project Manager)', type: 'user' },
      { name: 'RecurringUid1', label: 'Who looks after the monthly service', type: 'user', required: true, value: app.can('coo.projects.manage') ? app.me.Uid1 : '' },
      { name: 'Due1', label: 'Target date for the setup work', type: 'date', hint: 'Empty = 30 days. The first tasks are spread up to this date.' },
    ], onSubmit: async (v) => {
      const { PayBy1, Note1, ...rest } = v;
      if (!approved) { await postTo('cfo', 'approvals', 'start_now', { CTRid1: c.CTRid1, PayBy1, Note1 }); approved = true; }
      return post('onboarding', 'activate', { CTRid1: c.CTRid1, Fast1: 1, ...rest });
    } });
  if (!r) { if (approved && !c.ready) rerender(); return; }
  toast(r.message || 'STARTED');
  if (r.projects) location.hash = '#/onboarding/' + r.projects[0].PRJid1;
  if (canLogin) {
    try { showClientLogin(await postTo('cto', 'users', 'client_login', { id: c.contact.CNTid1 }), 'PROJECT STARTED // GIVE THE CLIENT THIS LOGIN'); } catch (e) { toast('PROJECT STARTED, BUT NO LOGIN WAS MADE: ' + e.message, 'err'); }
  } else if (needLogin) toast(c.contact.hasEmail ? 'ASK THE CTO FOR THE CLIENT LOGIN' : 'NO LOGIN YET // ADD THE CONTACT EMAIL IN CGO 01 CLIENTS', 'warn');
}

/** Warning while the deposit of a started contract is unpaid. */
export function billLaterBanner(b) {
  if (!b) return null;
  const inv = b.InvoiceNo ? `${b.InvoiceNo} ${String(b.InvoiceStatus).toUpperCase()}` : 'NOT INVOICED YET';
  return Number(b.late) ? banner(`DEPOSIT OVERDUE // WAS DUE ${fmt.date(b.PayBy1)} (${inv}) // DECIDE: KEEP WORKING OR PUT THE PROJECT ON HOLD (02 PROJECTS)`, 'red')
    : banner(`STARTED BEFORE PAYMENT // DEPOSIT DUE BY ${fmt.date(b.PayBy1)} (${inv})`, 'warn');
}

async function activate(c) {
  const r = await formModal({ title: `ACTIVATE // ${c.No1} ${c.Company1}`, ctx, submitLabel: 'ACTIVATE PROJECT →',
    intro: `Creates one project per package (${c.packages.map((p) => p.Code1).join(', ')}) in Onboarding, with the client onboarding checklist.`, fields: [
      { name: 'PmUid1', label: 'Project Manager', type: 'user', perm: 'coo.projects.manage', required: true },
      { name: 'DivUid1', label: 'Division Manager', type: 'user', role: 'DIVMGR' },
      { name: 'RecurringUid1', label: 'Recurring service owner (required)', type: 'user', required: true },
      { name: 'Due1', label: 'Target delivery date', type: 'date' },
    ], onSubmit: (v) => post('onboarding', 'activate', { CTRid1: c.CTRid1, ...v }) });
  if (r) { toast(r.message); location.hash = '#/onboarding/' + r.projects[0].PRJid1; }
}

async function inOnboarding(el) {
  const rows = await get('onboarding', 'list');
  el.append(simpleTable([{ key: 'Code1', label: 'PROJECT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { label: 'PACKAGE', render: (p) => pkgTag(p.Package1, '') },
    { key: 'PmName', label: 'PM' }, { label: 'CHECKLIST', render: (p) => `${p.done} / ${p.items}` }, { label: 'WORKFORCE', render: (p) => chip(p.Workforce || 'Not requested') },
    { label: 'FLAGS', render: (p) => h('span', {}, Number(p.Regulated1) ? flag('A', 'REGULATED') : null, p.AiLimit1 ? flag('A', 'AI RESTRICTED') : null) }],
  rows, { onRow: (p) => { location.hash = '#/onboarding/' + p.PRJid1; }, empty: 'NO PROJECTS IN ONBOARDING' }));
}

async function projectPage(el, id) {
  const p = await get('onboarding', 'get', { id });
  const canOb = app.can('coo.onboarding.manage');
  const canPm = app.can('coo.projects.manage');
  el.append(pageHead(`COO // 01 // ${p.Code1}`, p.Company1, p.Package1, [h('a', { href: '#/onboarding', class: 'btn sm' }, '← ONBOARDING'), h('a', { href: '#/projects/' + p.PRJid1, class: 'btn sm' }, 'PROJECT PAGE →')]));
  if (p.billLater) el.append(billLaterBanner(p.billLater));
  if (p.AiLimit1) el.append(aiBanner(p));
  if (Number(p.Regulated1)) el.append(banner('REGULATED CLIENT // A SIGNED DPA / HIPAA BAA AND A DPO-APPROVED PIA ARE REQUIRED BEFORE IMPLEMENTATION (KT-IT-004)'));
  el.append(h('div', { class: 'grid g2' },
    card('PROJECT', kv([['STATUS', chip(p.Status1)], ['PACKAGE', pkgTag(p.Package1, p.PackageName)], ['CONTRACT', p.ContractNo], ['PM', p.PmName], ['DIVISION MANAGER', p.DivName], ['RECURRING OWNER', p.RecurringName],
      ['KICKOFF', fmt.date(p.Kickoff1)], ['CADENCE', p.Cadence1], ['ACCOUNT MANAGER', p.AcctName]])),
    card(p.fast ? 'FAST START // STILL TO FINISH WHILE WORK RUNS' : 'START IMPLEMENTATION // GATES', checksList(p.checks),
      p.Status1 === 'Onboarding' && canPm ? h('button', { class: 'primary', disabled: !p.ready, on: { click: () => act('onboarding', 'start', { id: p.PRJid1 }, 'STARTED') } }, 'START IMPLEMENTATION →') : null,
      !p.ready && !p.fast ? h('div', { class: 'small muted' }, 'Every gate must be DONE before implementation starts.') : null)));
  const actions = h('div', { class: 'row no-print' },
    (canOb || canPm) ? h('button', { class: 'sm', on: { click: () => workforce(p) } }, 'REQUEST WORKFORCE →') : null,
    (canOb || canPm) ? h('button', { class: 'sm', on: { click: () => kickoff(p) } }, 'RECORD KICKOFF →') : null,
    canOb ? h('button', { class: 'sm', on: { click: () => access(p) } }, 'REQUEST CLIENT ACCESS →') : null,
    app.canAny(['coo.projects.manage', 'coo.projects.activate']) ? h('button', { class: 'sm', on: { click: () => owners(p) } }, 'EDIT OWNERS →') : null);
  el.append(actions);
  el.append(card('CLIENT ONBOARDING CHECKLIST', taskTable(p.checklist.map((t) => ({ ...t, Type1: 'CLIENT_ONBOARD', ToSys1: 'coo' })), (t) => (t.Status1 === 'Open' && canOb
    ? h('button', { class: 'sm', on: { click: () => withReason(`DONE // ${t.Title1}`, 'onboarding', 'checklist_done', { id: t.TSKid1 }, { label: 'What was received / done (never a password)', confirmLabel: 'MARK DONE →' }) } }, 'DONE →') : null))));
  el.append(h('div', { class: 'grid g2' },
    card('WORKFORCE (CHRO)', p.workforce.length ? taskTable(p.workforce.map((t) => ({ ...t, Type1: 'WORKFORCE', ToSys1: 'chro' }))) : h('div', { class: 'empty' }, 'NOT REQUESTED YET')),
    card('CLIENT ACCESS (CTO)', h('div', { class: 'small muted' }, NO_PASSWORDS), p.access.length ? taskTable(p.access.map((t) => ({ ...t, Type1: t.Title1.startsWith('REMOVE') ? 'ACCESS_REVOKE' : 'ACCESS_GRANT', ToSys1: 'cto' }))) : h('div', { class: 'empty' }, 'NO ACCESS REQUESTS'))));
  if (p.kickoff.length) el.append(card('KICKOFF', ...p.kickoff.map((n) => h('div', { class: 'note' }, h('div', { class: 'mono small muted' }, `${n.Author} · ${fmt.dt(n.NOTdate1)}`), h('div', { style: { whiteSpace: 'pre-wrap' } }, n.Body1)))));
  el.append(card('RECORD', recordPanels('coo_projects_tb1:' + p.PRJid1, { kinds: ['PIA', 'Brand Asset', 'Evidence', 'Other'], defaultKind: 'Brand Asset', noteTypes: ['Comment', 'Internal', 'Timeline', 'Blocker'] })));
}

async function workforce(p) {
  const r = await formModal({ title: `REQUEST WORKFORCE // ${p.Code1}`, intro: 'Goes to the CHRO, who names the people. The PM then sets allocations.', fields: [
    { name: 'Roles1', label: 'Roles needed', type: 'text', required: true, placeholder: 'e.g. 2 SEO specialists, 1 content writer' },
    { name: 'Hours1', label: 'Total hours', type: 'number', required: true, step: '0.25' },
    { name: 'From1', label: 'From', type: 'date', required: true }, { name: 'To1', label: 'To', type: 'date', required: true },
    { name: 'Note1', label: 'Notes', type: 'textarea' }], onSubmit: (v) => post('onboarding', 'request_workforce', { id: p.PRJid1, ...v }) });
  if (r) { toast(r.message); rerender(); }
}
async function kickoff(p) {
  const r = await formModal({ title: `KICKOFF // ${p.Code1}`, intro: 'KT-ONB-007: expectations, timelines and communication channels.', fields: [
    { name: 'Kickoff1', label: 'Kickoff date', type: 'date', required: true, value: new Date().toISOString().slice(0, 10) },
    { name: 'Body1', label: 'Kickoff note', type: 'textarea', required: true, minLength: 40 }], onSubmit: (v) => post('onboarding', 'kickoff', { id: p.PRJid1, ...v }) });
  if (r) { toast(r.message); rerender(); }
}
async function access(p) {
  const r = await formModal({ title: `CLIENT ACCESS // ${p.Company1}`, intro: NO_PASSWORDS + '. Ask the client to invite KAM TEAM through the platform\'s user or partner access. Only if that is impossible does the CTO send the vault form.', fields: [
    { name: 'Platform1', label: 'Platform', type: 'text', required: true, placeholder: 'GA4, Meta Business, GHL, hosting…' },
    { name: 'Method1', label: 'Method', type: 'select', required: true, options: ['Invitation', 'Shared Login (vault form)'], value: 'Invitation' },
    { name: 'Level1', label: 'Access level', type: 'text', required: true, placeholder: 'Admin, Editor, Analyst…' },
    { name: 'Mfa1', label: 'MFA', type: 'select', required: true, options: ['On', 'Off', 'Client Phone', 'N/A'] },
    { name: 'Owner1', label: 'Account owner (client side)', type: 'text', required: true },
    { name: 'Note1', label: 'Notes', type: 'textarea', hint: 'NEVER A PASSWORD' }], onSubmit: (v) => post('onboarding', 'access_request', { id: p.PRJid1, ...v }) });
  if (r) { toast(r.message); rerender(); }
}
async function owners(p) {
  const r = await formModal({ title: `OWNERS // ${p.Code1}`, ctx, fields: [
    { name: 'PmUid1', label: 'Project Manager', type: 'user', perm: 'coo.projects.manage', value: p.PmUid1 },
    { name: 'DivUid1', label: 'Division Manager', type: 'user', role: 'DIVMGR', value: p.DivUid1 },
    { name: 'RecurringUid1', label: 'Recurring service owner', type: 'user', required: true, value: p.RecurringUid1 },
    { name: 'Due1', label: 'Target delivery', type: 'date', value: p.Due1 }, { name: 'BudgetHrs1', label: 'Budget hours', type: 'number', step: '0.25', value: p.BudgetHrs1 }],
  onSubmit: (v) => post('onboarding', 'owners', { id: p.PRJid1, ...v }) });
  if (r) { toast(r.message || 'SAVED'); rerender(); }
}

// ---------------- scope review (COO + CTO validate scope) ----------------
async function scopeTab(el, openId) {
  if (openId) el.append(pageHead('COO // 01 // SCOPE REVIEW', 'Scope', 'review', [h('a', { href: '#/onboarding', class: 'btn sm' }, '← ONBOARDING')]));
  const rows = await get('scope', 'list', { status: 'all' });
  el.append(simpleTable([{ label: 'TASK', render: (t) => h('span', { class: 'mono' }, 'TSK-' + t.TSKid1) }, { key: 'Title1', label: 'PROPOSAL' }, { key: 'RaisedBy', label: 'RAISED BY' },
    { label: 'DUE', render: (t) => (t.Status1 === 'Open' ? countdown(t.Due1) : fmt.dt(t.Done1)) }, { label: 'STATUS', render: (t) => chip(t.Status1) }], rows, { onRow: (t) => openScope(t.TSKid1), empty: 'NO SCOPE REVIEWS' }));
  if (openId) openScope(Number(openId));
}
async function openScope(id) {
  const t = await get('scope', 'get', { id });
  const p = t.proposal || {};
  const content = h('div', { class: 'stack' },
    aiBanner(p), p.piaNeeded ? banner('REGULATED CLIENT WITHOUT A PIA // THE DPO FILES ONE BEFORE IMPLEMENTATION') : null,
    kv([['CLIENT', p.Company1], ['INDUSTRY', p.Industry1], ['PROPOSAL', `${p.Title1 || ''} (v${p.Version1 || 1})`], ['STATUS', chip(p.Status1)], ['RAISED BY', t.RaisedBy], ['CTO REVIEW', t.cto ? chip(t.cto.Status1) : '—']]),
    card('LINES', simpleTable([{ key: 'Code1', label: 'PKG' }, { key: 'Description1', label: 'LINE' }, { key: 'Qty1', label: 'QTY', num: true }], t.lines || [])),
    ...(t.schedules || []).map((s) => card(`${s.Code1} // ${s.division} CAPACITY NEXT WEEK`, kv([['STAFF', s.staff], ['ALLOCATED / AVAILABLE', `${s.nextWeekAllocated} / ${s.nextWeekAvailable} H`], ['LOAD', s.nextWeekPct !== null ? s.nextWeekPct + '%' : 'N/A']]),
      h('div', { class: 'small muted' }, 'SETUP: ' + (s.workstreams.Setup || []).join(' · ')))));
  const d = drawer({ title: `SCOPE REVIEW // TSK-${t.TSKid1}`, subtitle: t.Title1, content, actions: t.Status1 === 'Open' && app.can('coo.projects.activate') ? [
    h('button', { class: 'primary sm', on: { click: () => decide('Approved') } }, 'APPROVE SCOPE →'), h('button', { class: 'sm danger', on: { click: () => decide('Rejected') } }, 'REJECT →')] : [chip(t.Status1)] });
  async function decide(decision) {
    const note = await confirmModal({ title: `${decision.toUpperCase()} // ${t.Title1}`, reason: 'Delivery feasibility note (capacity, schedule, risks)', confirmLabel: decision === 'Approved' ? 'APPROVE →' : 'REJECT →', danger: decision === 'Rejected' });
    if (note) { const r = await act('scope', 'decide', { id: t.TSKid1, decision, Note1: note }, 'DECIDED', () => { d.close(); rerender(); }); return r; }
  }
}
