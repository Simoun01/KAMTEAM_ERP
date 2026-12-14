// CFO Finance Desk - small helpers shared by the CFO modules. Money is shown as the server sends it (DECIMAL strings);
// nothing here does money arithmetic.
import { h, toast, confirmModal, fmt } from '../../shared/ui/ui.js';
import { post, rerender } from '../../shared/ui/core.js';

export const INV_TYPES = ['Setup Deposit', 'Setup Balance', 'Monthly', 'Biweekly', 'Milestone', 'Change Order'];
export const INV_STATUSES = ['Draft', 'Approved', 'Sent', 'Partially Paid', 'Paid', 'Void'];
export const LINE_SOURCES = ['Setup', 'Monthly', 'Hours', 'Milestone', 'Change Order'];
/** The QR text or link of one payment method, with the amount and the invoice number filled in on links. */
export const payText = (m, amount, no) => (m.kind === 'link' ? m.payload.replaceAll('{amount}', encodeURIComponent(amount)).replaceAll('{invoice}', encodeURIComponent(no)) : m.payload);
export const PAY_METHODS = ['Bank Transfer', 'Card', 'ACH', 'Wise', 'Remitly', 'PayPal', 'SDT', 'Other'];
export const COM_TYPES = ['Marketing Allocation', 'Outright', 'Uni-Level', 'Client Referral', 'Staff'];
export const COM_STATUSES = ['Pending', 'Eligible', 'Approved', 'Paid', 'Rejected'];
export const EXP_CATEGORIES = ['Delivery Payroll', 'Admin Payroll', 'Sales & Marketing', 'Tools & Software', 'Cloud & AI', 'Rent & Utilities', 'Contractors', 'Client Third-Party Costs', 'Corporate Giving', 'Taxes & Fees', 'Other'];
export const EXP_INPUT_CATEGORIES = EXP_CATEGORIES.filter((c) => !c.endsWith('Payroll'));
export const EXP_STATUSES = ['Unpaid', 'Scheduled', 'Paid'];
export const DIVISIONS = ['SEARCH', 'DIGMKT', 'BIZSYS', 'SOFTWARE', 'INTSYS', 'TECHSUP', 'OPS', 'GROWTH', 'FIN', 'HR', 'EXEC'];
export const TASK_TYPES = ['CONTRACT_REVIEW', 'DISCOUNT', 'TOOL_COST', 'ACTIVATION', 'PAYROLL', 'FINAL_PAY'];
export const NO_PROFIT = 'REMAINING COLLECTED FUNDS ARE BEFORE EXPENSES // NOT NET PROFIT';
export const NO_CARDS = 'METHOD + REFERENCE ONLY // NEVER A CARD NUMBER OR A FULL BANK ACCOUNT NUMBER (LAST 4 DIGITS AT MOST)';
export const CONFIDENTIAL = 'CONFIDENTIAL // FINANCE DATA STAYS IN COMPANY SYSTEMS';

/** POST, toast, then re-render (or run `after`). Errors become a red toast. */
export async function act(mod, action, body = {}, msg = 'SAVED', after) {
  try {
    const r = await post(mod, action, body);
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

/** Plain confirmation, then acts. */
export async function confirmAct(title, text, mod, action, body = {}, { confirmLabel = 'CONFIRM →', danger = false, msg, after } = {}) {
  const ok = await confirmModal({ title, body: text, confirmLabel, danger });
  if (!ok) return null;
  return act(mod, action, body, msg, after);
}

export const money = (v) => fmt.money(v);
export const banner = (text, kind = 'warn') => h('div', { class: 'banner ' + kind, role: 'note' }, text);
export const idTag = (p, id) => h('span', { class: 'mono' }, `${p}-${id}`);
export function flag(level, text) { return h('span', { class: 'chip ' + (level === 'R' ? 'r' : level === 'G' ? 'g' : 'a'), style: { marginRight: '4px' } }, (level === 'R' ? '■ ' : level === 'G' ? '● ' : '▲ ') + text); }
/** Days late as a RAG chip: 1-30 WATCH, 31+ OFF TRACK. */
export function late(days) { const d = Number(days || 0); return d <= 0 ? flag('G', 'CURRENT') : flag(d > 30 ? 'R' : 'A', d + ' D LATE'); }
/** RAG word from a G/A/R code. */
export function ragFlag(code, text) { return flag(code, text || (code === 'G' ? 'ON TRACK' : code === 'A' ? 'WATCH' : 'OFF TRACK')); }
/** Signed money: negative in rust (never orange text on light). */
export function signed(v) { return h('span', { style: Number(v) < 0 ? { color: 'var(--rust, #B8420F)' } : {} }, money(v)); }
export const AGING = [['current', 'CURRENT'], ['d1_30', '1-30 D'], ['d31_60', '31-60 D'], ['d61_90', '61-90 D'], ['d90', '90+ D']];
export const thisMonth = () => new Date().toISOString().slice(0, 7);
export const lastMonth = () => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };
export const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });

/** Builds a CSV download in the browser from rows (no data leaves company systems). Formula injection guarded. */
export function saveCsv(name, header, rows) {
  const esc = (c) => { let s = String(c ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const csv = [header, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
  const a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: name });
  document.body.append(a); a.click(); a.remove();
}
/** Minimal CSV parser (quotes, commas, CRLF). */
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
