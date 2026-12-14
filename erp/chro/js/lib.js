// CHRO People Desk - small helpers shared by the CHRO modules.
import { h, toast, confirmModal, chip } from '../../shared/ui/ui.js';
import { post, rerender } from '../../shared/ui/core.js';

/** Shown under every CHRO free-text field (Policy 8, 19, 54). The server rejects such text as well. */
export const RELIGION_HINT = 'DO NOT RECORD RELIGIOUS PARTICIPATION // POLICY 8, 19, 54';
export const DIVISIONS = ['SEARCH', 'DIGMKT', 'BIZSYS', 'SOFTWARE', 'INTSYS', 'TECHSUP', 'OPS', 'GROWTH', 'FIN', 'HR', 'EXEC'];
export const EMP_TYPES = ['Probationary', 'Regular', 'Part-time', 'Contractor'];
export const EMP_STATUSES = ['Pre-boarding', 'Onboarding', 'Active', 'On Leave', 'Offboarding', 'Exited'];
export const EXIT_REASONS = ['Resignation', 'Just Cause', 'Authorized Cause', 'Disease', 'Probation Not Met', 'End of Contract', 'Other'];
export const ATT_STATUSES = ['Present', 'Late', 'Half Day', 'Absent', 'Leave', 'Rest Day', 'Holiday'];
export const LEAVE_TYPES = ['Vacation', 'Sick', 'Emergency', 'Unpaid', 'Holiday'];
export const CAND_SOURCES = ['Job Board', 'LinkedIn', 'Referral', 'Website', 'Agency', 'Walk-in', 'Other'];
export const CAND_STAGES = ['Applied', 'Screen', 'Skills Test', 'Interview', 'Offer', 'Hired', 'Rejected', 'Withdrew'];
export const REVIEW_AREAS = ['Quality', 'Productivity', 'Reliability', 'Communication', 'Integrity', 'Teamwork', 'Development', 'Leadership'];
export const AUTO_AREAS = ['Quality', 'Productivity', 'Reliability'];
export const PAY_BASES = ['Monthly', 'Hourly', 'Daily', 'Project'];
export const STAGES = { 1: 'Coaching', 2: 'Written warning', 3: 'Corrective action / PIP', 4: 'Final warning', 5: 'Termination' };
export const REPORT_KINDS = ['Harassment', 'Fraud', 'Safety', 'Workload', 'Conflict', 'Retaliation', 'Other'];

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

/**
 * Two-step POST for server warnings: the first call may answer { needsConfirm, warnings }; the user then
 * confirms with the warnings in front of them and the call is repeated with Confirm = 1.
 */
export async function withConfirm(mod, action, body, { title = 'CONFIRM', msg = 'SAVED', after } = {}) {
  let r;
  try { r = await post(mod, action, body); } catch (e) { toast(e.message, 'err'); return null; }
  if (r && r.needsConfirm) {
    const ok = await confirmModal({ title, body: h('div', { class: 'stack' }, (r.warnings || []).map((w) => h('div', { class: 'banner warn' }, '▲ ' + w))), confirmLabel: 'CONFIRM AND CONTINUE →' });
    if (!ok) return null;
    try { r = await post(mod, action, { ...body, Confirm: 1 }); } catch (e) { toast(e.message, 'err'); return null; }
  }
  toast(r?.message || msg);
  if (after) await after(r); else rerender();
  return r;
}

export const yn = (v) => (Number(v) ? 'YES' : 'NO');
export const hhmm = (t) => (t ? String(t).slice(0, 5) : '—');
export const shift = (e) => (e.ShiftStart1 ? `${hhmm(e.ShiftStart1)}–${hhmm(e.ShiftEnd1)}` : '—');
export const person = (r) => h('span', {}, r.Unamefull1 || '—', r.Code1 ? h('span', { class: 'mono small muted' }, ' ' + r.Code1) : null);
export function flag(level, text) { return h('span', { class: 'chip ' + (level === 'R' ? 'r' : level === 'G' ? 'g' : 'a'), style: { marginRight: '4px' } }, (level === 'R' ? '■ ' : level === 'G' ? '● ' : '▲ ') + text); }
export function attChip(s) { return s === 'Not clocked in' ? h('span', { class: 'chip grey' }, 'NOT CLOCKED IN') : chip(s); }
export function scoreChip(n) { if (n === null || n === undefined || n === '') return chip(null); const v = Number(n); return h('span', { class: 'chip ' + (v >= 4 ? 'g' : v >= 3 ? 'grey' : v >= 2 ? 'a' : 'r') }, `${v} / 5`); }
export const nowLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
/** Banner for the Cases module (legal note). */
export function policyBanner(approved) {
  return approved ? null : h('div', { class: 'banner warn', role: 'note' }, 'PROPOSED POLICY // LEGAL REVIEW REQUIRED');
}
/** Parses review Goals1: {scores, auto, goals} JSON (new reviews) or plain text (older records). */
export function parseGoals(g) {
  if (!g) return { scores: {}, auto: {}, goals: '' };
  try { const j = JSON.parse(g); if (j && typeof j === 'object') return { scores: j.scores || {}, auto: j.auto || {}, goals: j.goals || '' }; } catch (e) { /* plain text */ }
  return { scores: {}, auto: {}, goals: String(g) };
}
