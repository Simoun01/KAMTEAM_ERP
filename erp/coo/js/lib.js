// COO Delivery Ops - helpers shared by the COO modules. Statuses, hours and percentages are shown as the server sends them.
import { h, toast, confirmModal, fmt, chip, aiRestricted } from '../../shared/ui/ui.js';
import { post, rerender } from '../../shared/ui/core.js';

export const DLV_STATUSES = ['Not Started', 'In Progress', 'For Review', 'Completed', 'Blocked', 'On Hold', 'Cancelled'];
export const PRJ_STATUSES = ['Onboarding', 'Active', 'On Hold', 'Handover', 'Recurring', 'Closed', 'Cancelled'];
export const PRIORITIES = ['Urgent', 'High', 'Normal', 'Low'];
export const PACKAGES = ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'CUSTOM'];
export const PKG_NAMES = { P01: 'Complete Google SEO Setup & Optimization', P02: 'Complete AI SEO, AEO & GEO Optimization', P03: 'GHL Business Systems Development & Automation',
  P04: 'Full-Service Digital Marketing Package', P05: 'Custom Business Operations Management System', P06: 'Customized Integrated Digital & Network Marketing Business System', CUSTOM: 'Custom Package' };
export const SEVERITIES = ['Critical', 'Major', 'Minor', 'Observation'];
export const CHECK_RESULTS = ['PASS', 'FAIL', 'N/A', 'HOLD', 'RETEST'];
export const TKT_TYPES = ['Support', 'Complaint', 'Change Request'];
export const TKT_STATUSES = ['New', 'Open', 'Waiting on Client', 'Resolved', 'Closed'];
export const REP_STATUSES = ['Draft', 'For QA', 'Returned', 'Approved', 'Sent', 'Superseded'];
export const DIVISIONS = ['SEARCH', 'DIGMKT', 'BIZSYS', 'SOFTWARE', 'INTSYS', 'TECHSUP', 'OPS'];
export const NOT_ACCEPTANCE = 'QA CLEARANCE IS NOT CLIENT ACCEPTANCE AND NOT FINANCIAL AUTHORIZATION';
export const NO_PASSWORDS = 'THIS SYSTEM HAS NO PASSWORD FIELDS // CLIENT ACCESS IS BY INVITATION, OR THE CTO VAULT FORM';

/** POST, toast, then re-render (or run `after`). Errors become a red toast. */
export async function act(mod, action, body = {}, msg = 'SAVED', after) {
  try {
    const r = await post(mod, action, body);
    toast(r?.message || msg);
    if (after) await after(r); else rerender();
    return r;
  } catch (e) { toast(e.message, 'err'); return null; }
}
export async function withReason(title, mod, action, body = {}, { label = 'Reason (kept in the audit log)', confirmLabel = 'CONFIRM →', danger = false, msg, after, text, required = true } = {}) {
  const note = await confirmModal({ title, body: text || '', reason: label, confirmLabel, danger, reasonRequired: required });
  if (note === null) return null;
  return act(mod, action, { ...body, Note1: note || undefined }, msg || 'SAVED', after);
}
export async function confirmAct(title, text, mod, action, body = {}, { confirmLabel = 'CONFIRM →', danger = false, msg, after } = {}) {
  const ok = await confirmModal({ title, body: text, confirmLabel, danger });
  if (!ok) return null;
  return act(mod, action, body, msg, after);
}

export const tid = (id) => h('span', { class: 'mono' }, 'T-' + id);
export const banner = (text, kind = 'warn') => h('div', { class: 'banner ' + kind, role: 'note' }, text);
export function flag(level, text) { return h('span', { class: 'chip ' + (level === 'R' ? 'r' : level === 'G' ? 'g' : level === 'A' ? 'a' : 'grey'), style: { marginRight: '4px' } }, (level === 'R' ? '■ ' : level === 'G' ? '● ' : level === 'A' ? '▲ ' : '— ') + text); }
export function ragFlag(code, text) { return flag(code, text || (code === 'G' ? 'ON TRACK' : code === 'A' ? 'WATCH' : code === 'R' ? 'OFF TRACK' : 'NO DATA')); }
export const health = (g) => ragFlag(g, g === 'G' ? 'GREEN' : g === 'A' ? 'AMBER' : g === 'R' ? 'RED' : '—');
export const pkgTag = (code, name) => h('span', {}, h('span', { class: 'chip ink' }, code), ' ', name || PKG_NAMES[code] || '');
/** Task status chip + the For Review sub-step + overdue / security markers. */
export function taskStatus(t) {
  return h('span', {}, chip(t.Status1), t.step ? h('span', { class: 'chip grey', style: { marginLeft: '4px' } }, t.step) : null,
    t.security ? h('span', { class: 'chip r', style: { marginLeft: '4px' } }, '■ CTO SECURITY REVIEW') : null,
    t.overdue ? h('span', { class: 'chip r', style: { marginLeft: '4px' } }, '■ OVERDUE') : null);
}
export const aiBanner = (x) => (x && x.AiLimit1 ? aiRestricted(x.AiLimit1) : null);
export const late = (due, status) => (due && due < todayIso() && !['Completed', 'Cancelled'].includes(status) ? flag('R', fmt.date(due)) : h('span', { class: 'mono' }, fmt.date(due)));
export const todayIso = () => new Date().toISOString().slice(0, 10);
export const mondayOf = (d = new Date()) => { const x = new Date(typeof d === 'string' ? d + 'T00:00:00Z' : Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const n = (x.getUTCDay() + 6) % 7; x.setUTCDate(x.getUTCDate() - n); return x.toISOString().slice(0, 10); };
export const addDays = (d, n) => { const x = new Date(String(d).slice(0, 10) + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const pct = (num, den) => (den ? `${num} / ${den} = ${(num * 100 / den).toFixed(1)}%` : `${num} / 0 = N/A`);
export function checksList(items) {
  return h('ul', { class: 'checklist' }, items.map((c) => h('li', {}, h('span', { class: 'chip ' + (c.ok ? 'g' : 'r') }, c.ok ? '● DONE' : '■ OPEN'), h('span', { class: 't' }, c.label), c.detail ? h('span', { class: 'small muted' }, c.detail) : null)));
}
