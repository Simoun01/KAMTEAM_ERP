// CGO Growth Desk - small helpers shared by the CGO modules.
import { h, toast, confirmModal, formModal, fmt } from '../../shared/ui/ui.js';
import { app, post, postTo, rerender } from '../../shared/ui/core.js';
import { showClientLogin } from '../../shared/ui/panels.js';

export const INDUSTRIES = ['Real Estate', 'Healthcare & Senior Care', 'E-commerce', 'Retail', 'Professional Services', 'Construction & Engineering', 'Hospitality', 'Network Marketing', 'Other'];
export const SIZES = ['Sole proprietor', '2-10', '11-50', '51-100', '100+'];
export const CLIENT_STATUSES = ['Prospect', 'Onboarding', 'Active', 'Paused', 'Former'];
export const CHANNELS = ['Email', 'Phone', 'Zoom', 'WhatsApp', 'Other'];
export const DEAL_TYPES = ['New', 'Expansion', 'Renewal'];
export const SOURCES = ['Website', 'Inbound', 'Outbound', 'Referral', 'Partner', 'Social', 'Search', 'Email', 'Other'];
export const STAGES = ['New', 'Contacted', 'Qualified', 'Discovery', 'Proposal Sent', 'Negotiation', 'Closed Won', 'Closed Lost'];
export const OPEN_STAGES = STAGES.slice(0, 6);
export const LOST_REASONS = ['Budget', 'Timing', 'Chose competitor', 'No decision', 'Scope mismatch', 'Unqualified', 'Duplicate', 'Other'];
export const PRO_STATUSES = ['Draft', 'Scope Review', 'Pending Discount', 'Ready', 'Sent', 'Accepted', 'Declined', 'Expired', 'Deleted'];
export const CUSTOM_BILLING = ['One-time', 'Hourly', 'Milestone'];
export const FREQUENCIES = ['Monthly', 'Biweekly', 'Quarterly', 'Milestone', 'One-time'];
export const CADENCES = ['Weekly', 'Monthly', 'Milestone'];
export const CTR_STATUSES = ['Draft', 'Compliance Review', 'Sent', 'Signed', 'Ended', 'Cancelled'];
export const END_REASONS = ['Completed', 'Churned', 'Replaced'];
export const PTR_TYPES = ['Growth Partner', 'Co-Growth Partner', 'Agency PTR'];
export const PTR_STATUSES = ['Pending', 'Verified', 'Active', 'Inactive'];
export const CURRENCIES = ['USD', 'PHP', 'AUD', 'CAD', 'GBP', 'EUR', 'SGD'];
export const PACKAGES = [['P01', 'Complete Google SEO Setup & Optimization'], ['P02', 'Complete AI SEO, AEO & GEO Optimization'], ['P03', 'GHL Business Systems Development & Automation'],
  ['P04', 'Full-Service Digital Marketing Package'], ['P05', 'Custom Business Operations Management System'], ['P06', 'Customized Integrated Digital & Network Marketing Business System'], ['CUSTOM', 'Custom Package']];
export const NO_GUARANTEE = 'KAM TEAM does not guarantee search rankings, AI citations, leads, sales or revenue.';
/** Shown under proposal / partner free text (Corporate Policy 47). The server rejects such text as well. */
export const CLAIMS_HINT = 'NO GUARANTEES, FALSE CLAIMS OR EARNINGS PROMISES // POLICY 47';
export const CONFIDENTIAL = 'CONFIDENTIAL // LEADS AND CONTACTS STAY IN COMPANY SYSTEMS: NEVER PERSONAL EMAIL, PERSONAL CLOUD OR USB';
export const ORDER_FIELDS = [
  ['acceptance', 'Acceptance criteria and review period'], ['revisions', 'Deliverable quantities and revision limits'], ['supportHours', 'Support hours'], ['responseTarget', 'Response targets'],
  ['initialTerm', 'Initial term'], ['renewal', 'Renewal'], ['cancellation', 'Cancellation notice'], ['refund', 'Refund'], ['suspension', 'Suspension'], ['exit', 'Exit and handover'],
  ['ownership', 'Ownership and licenses'], ['liability', 'Liability limits'], ['law', 'Governing law and venue'], ['thirdPartyCosts', 'Third-party costs'],
];
export const INTAKE_FIELDS = [
  ['businessProfile', 'Business profile'], ['challenges', 'Challenges'], ['goals', 'Goals'], ['currentPlatforms', 'Current platforms (comma separated)'], ['budgetRange', 'Budget range'],
  ['timeline', 'Timeline'], ['decisionMaker', 'Decision maker'], ['consultation', 'Consultation preference'], ['discovery', 'Discovery notes (KT-ONB-002)'],
];

/** The client portal login for a contact (`refresh` runs before the login is shown, so it stays on top). Whoever may make it gets it at once; others send the request to the CTO. */
export async function giveLogin(contact, title = 'GIVE THE CLIENT THIS LOGIN', refresh = async () => {}) {
  if (!contact) { toast('ADD A CONTACT TO THIS CLIENT FIRST (01 CLIENTS)', 'err'); return false; }
  if (contact.linked) return true;
  const direct = app.can('cgo.oneperson') || (app.can('cto.users.manage') && app.can('cto.access.manage'));
  const make = () => (direct ? postTo('cto', 'users', 'client_login', { id: contact.CNTid1 }) : post('clients', 'portal_request', { id: contact.CNTid1 }));
  // saves the email and makes the login in one step; a refused email stays on screen with the reason
  const ask = (intro) => formModal({ title: `EMAIL OF ${contact.Name1}`, intro, submitLabel: direct ? 'MAKE CLIENT LOGIN →' : 'SEND REQUEST →', fields: [{ name: 'Email1', label: 'Email', type: 'email', required: true, full: true }],
    onSubmit: async (v) => { await post('clients', 'contact_update', { id: contact.CNTid1, Email1: v.Email1 }); return make(); } });
  try {
    let r;
    if (!contact.hasEmail) r = await ask('This client has no email yet. Type it once, and the login shows next.');
    else {
      try { r = await make(); } catch (e) {
        if (!/LOGIN WITH THIS EMAIL/.test(e.message)) throw e;
        r = await ask('Another login already uses this client\'s email. Type a different one, and the login shows next.');
      }
    }
    await refresh();
    if (!r) return false;
    if (direct) showClientLogin(r, title); else toast(r.message);
    return true;
  } catch (e) { toast(e.message, 'err'); await refresh(); return false; }
}

/** POST, toast, then re-render (or run `after`). Errors become a red toast. */
export async function act(mod, action, body = {}, msg = 'SAVED', after) {
  try {
    const r = await post(mod, action, body);
    if (r && r.needsConfirm) return r;
    toast(r?.message || msg);
    if (after) await after(r); else rerender();
    return r;
  } catch (e) { toast(e.message, 'err'); return null; }
}

/** Asks for a reason first (Note1), then acts. */
export async function withReason(title, mod, action, body = {}, { label = 'Reason (kept in the audit log)', confirmLabel = 'CONFIRM →', danger = false, msg, after, text, required = true } = {}) {
  const note = await confirmModal({ title, body: text || '', reason: label, confirmLabel, danger, reasonRequired: required });
  if (note === null) return null;
  return act(mod, action, { ...body, Note1: note || undefined }, msg || 'SAVED', after);
}

/** Two-step POST for server warnings (duplicates): { needsConfirm, warnings } -> confirm -> repeat with Confirm = 1. */
export async function withConfirm(mod, action, body, { title = 'CONFIRM', msg = 'SAVED', after } = {}) {
  let r;
  try { r = await post(mod, action, body); } catch (e) { toast(e.message, 'err'); return null; }
  if (r && r.needsConfirm) {
    const ok = await confirmModal({ title, body: h('div', { class: 'stack' }, (r.warnings || []).map((w) => h('div', { class: 'banner warn' }, '▲ ' + w))), confirmLabel: 'CONTINUE ANYWAY (RECORDED) →' });
    if (!ok) return null;
    try { r = await post(mod, action, { ...body, Confirm: 1 }); } catch (e) { toast(e.message, 'err'); return null; }
  }
  toast(r?.message || msg);
  if (after) await after(r); else rerender();
  return r;
}

export const money = (v) => fmt.money(v);
export const banner = (text, kind = 'warn') => h('div', { class: 'banner ' + kind, role: 'note' }, text);
export const yn = (v) => (Number(v) ? 'YES' : 'NO');
export const idTag = (p, id) => h('span', { class: 'mono' }, `${p}-${id}`);
export function flag(level, text) { return h('span', { class: 'chip ' + (level === 'R' ? 'r' : level === 'G' ? 'g' : 'a'), style: { marginRight: '4px' } }, (level === 'R' ? '■ ' : level === 'G' ? '● ' : '▲ ') + text); }
/** CUSTOM: a package with its own name, prices and inclusions for one client. The boxes appear only when CUSTOM is picked (showCustom). */
export const CUSTOM = 'CUSTOM';
export const pkgLabel = (s) => (s.Code1 === CUSTOM ? 'CUSTOM Custom Package · you type the name and prices for this client' : `${s.Code1} ${s.Name1} · setup ${money(s.Setup1)} · monthly ${money(s.Monthly1)}`);
export function customFields(c = {}, full = false) {
  const later = full ? ' // PRINTED IN THE CONTRACT' : ' // CAN WAIT UNTIL THE PROPOSAL';
  return [
    { name: 'cuName', label: 'Custom package name *', full: true, value: c.name || '', hint: 'THE CLIENT SEES THIS NAME ON THE PROPOSAL, CONTRACT AND INVOICES' },
    { name: 'cuSetup', label: 'Custom setup price (USD)', type: 'money', value: c.setup || '', hint: 'ONE TIME // NUMBERS ONLY, LIKE 1600 // EMPTY OR 0 = MONTHLY FEE ONLY, NO SETUP FEE AND NO DEPOSIT' },
    { name: 'cuMonthly', label: 'Custom monthly price (USD)', type: 'money', value: c.monthly || '', hint: 'EMPTY OR 0 = NO MONTHLY FEE' },
    { name: 'cuSetupItems', label: 'Included in the setup' + (full ? ' (needed when there is a setup price)' : ''), type: 'textarea', value: (c.setupItems || []).join('\n'), hint: 'ONE ITEM PER LINE' + later },
    { name: 'cuMonthlyItems', label: 'Included every month' + (full ? ' (needed when there is a monthly price)' : ''), type: 'textarea', value: (c.monthlyItems || []).join('\n'), hint: 'ONE ITEM PER LINE' + later },
  ];
}
/** Shows the custom boxes of the open form only while `box` (a select, or the CUSTOM checkbox) says CUSTOM. Call right after formModal(). */
export function showCustom(boxName) {
  const at = (n) => [...document.querySelectorAll(`.modal [name="${n}"]`)].pop();
  const box = at(boxName); if (!box) return;
  const draw = () => { const on = box.type === 'checkbox' ? box.checked : box.value === CUSTOM;
    for (const n of ['cuName', 'cuSetup', 'cuMonthly', 'cuSetupItems', 'cuMonthlyItems']) { const f = at(n)?.closest('.field'); if (f) f.style.display = on ? '' : 'none'; } };
  box.addEventListener('change', draw); draw();
}
/** Splits form values into [the rest, the custom package]. The server checks and cleans it. */
export function takeCustom(x) {
  const { cuName, cuSetup, cuMonthly, cuSetupItems, cuMonthlyItems, ...rest } = x;
  const num = (v) => (v || '').replace(/[\s,$]/g, '');
  return [rest, { name: cuName, setup: num(cuSetup), monthly: num(cuMonthly), setupItems: cuSetupItems, monthlyItems: cuMonthlyItems }];
}
/** The package of a deal in words: the client's own name for a custom one. */
export const intakePackage = (i) => (!i?.recommendedPackage ? null : i.recommendedPackage === CUSTOM && i.custom ? `CUSTOM ${i.custom.name} · setup ${money(i.custom.setup)} · monthly ${money(i.custom.monthly)}` : pkgName(i.recommendedPackage));
/** HOW THE CLIENT PAYS: the two fields of the proposal forms. v = the proposal being edited. Call showPlan() right after formModal(). */
export const planFields = (v = {}) => [
  { name: 'Plan1', label: 'How the client pays', type: 'select', required: true, full: true, value: v.Frequency1 === 'Biweekly' ? (Number(v.SetupParts1) ? 'nodeposit' : 'biweekly') : 'normal', options: [
    { value: 'normal', label: '50% setup deposit, then one invoice a month (normal)' }, { value: 'nodeposit', label: 'Biweekly, NO setup deposit: 2 invoices a month, the setup fee is split over the first ones' },
    { value: 'biweekly', label: 'Biweekly, with the 50% setup deposit: 2 invoices a month' }], hint: 'BIWEEKLY = HALF OF THE MONTHLY FEE, TWICE A MONTH // SAME TOTAL PER YEAR' },
  { name: 'SetupParts1', label: 'Split the setup fee over how many biweekly invoices *', type: 'number', value: v.SetupParts1 || 4, hint: '4 INVOICES = THE FIRST 2 MONTHS // 1 TO 24' }];
export function showPlan() {
  const at = (n) => [...document.querySelectorAll(`.modal [name="${n}"]`)].pop(); const box = at('Plan1'); if (!box) return;
  const draw = () => { at('SetupParts1').closest('.field').style.display = box.value === 'nodeposit' ? '' : 'none'; };
  box.addEventListener('change', draw); draw();
}
/** Send form: the months box is only for a fixed-length contract. */
export function showTerm() {
  const at = (n) => [...document.querySelectorAll(`.modal [name="${n}"]`)].pop(); const box = at('Term1'); if (!box) return;
  const draw = () => { at('Months1').closest('.field').style.display = box.value === 'Ongoing' ? 'none' : ''; };
  box.addEventListener('change', draw); draw();
}
/** No-deposit plan: when the monthly fee starts. 'after' = the setup fee is paid first, then the monthly fee on every invoice after it. */
export const whenField = (parts, plan, value = 'after') => ({ name: 'MonthlyWhen1', label: 'Monthly fee starts', type: 'select', required: true, full: true, value, options: [
  { value: 'after', label: `After the setup fee is paid: invoices 1${parts > 1 ? `–${parts}` : ''} = setup ${money(plan.part)}, then ${money(plan.half)} monthly fee from invoice ${parts + 1}` },
  { value: 'together', label: `Together with the setup: ${money(plan.together)} on the first ${parts} invoice${parts > 1 ? 's' : ''}, then ${money(plan.half)}` },
  { value: 'date', label: 'On a date I pick' }], hint: 'THE MONTHLY FEE THEN CONTINUES ON EVERY BIWEEKLY INVOICE' });
/** Shows the monthly start date only when "On a date I pick" is chosen. */
export function showWhen() {
  const at = (n) => [...document.querySelectorAll(`.modal [name="${n}"]`)].pop(); const box = at('MonthlyWhen1'); if (!box) return;
  const draw = () => { at('MonthlyStart1').closest('.field').style.display = box.value === 'date' ? '' : 'none'; };
  box.addEventListener('change', draw); draw();
}
/** The end of a contract, or ONGOING when it has no end date. */
export const endText = (c) => (c.End1 ? fmt.date(c.End1) : 'ONGOING');
export const takePlan = (x) => ({ Frequency1: x.Plan1 === 'normal' ? 'Monthly' : 'Biweekly', SetupParts1: x.Plan1 === 'nodeposit' ? Number(x.SetupParts1) || 0 : null });
/** The setup fee of a no-deposit plan in words: "4 x $350.00". */
export const partsText = (parts, plan) => (plan.lastPart === plan.part ? `${parts} x ${money(plan.part)}` : `${parts - 1} x ${money(plan.part)} + ${money(plan.lastPart)}`);
export function pkgName(code) { const p = PACKAGES.find((x) => x[0] === code); return p ? `${code} ${p[1]}` : code || '—'; }
/** Days idle as a RAG chip: 7+ days without an update is stale. */
export function idle(days) { const d = Number(days || 0); return flag(d >= 14 ? 'R' : d >= 7 ? 'A' : 'G', d + 'D IDLE'); }
/** ATTRIBUTION VALID / FAILED chip. */
export function attChip(a) { return a ? flag(a.valid ? 'G' : 'R', a.label) : h('span', { class: 'chip grey' }, 'NO PARTNER'); }
/** Builds a CSV download in the browser from server-made CSV text (no data leaves company systems). */
export function saveCsv(name, csv) {
  const a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: name });
  document.body.append(a); a.click(); a.remove();
}
/** Minimal CSV parser (quotes, commas, CRLF) for the GHL import preview. */
export function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; continue; }
    if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}
