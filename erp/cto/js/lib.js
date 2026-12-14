// CTO System Control - small helpers shared by the CTO modules.
import { h, toast, confirmModal, formModal, modal, chip } from '../../shared/ui/ui.js';
import { post, rerender } from '../../shared/ui/core.js';

/** POST, toast, then re-render (or run `after`). Errors become a red toast. */
export async function act(mod, action, body = {}, msg = 'SAVED', after) {
  try {
    const r = await post(mod, action, body);
    toast(msg);
    if (after) await after(r); else rerender();
    return r;
  } catch (e) { toast(e.message, 'err'); return null; }
}

/** Asks for a reason first (Note1), then acts. */
export async function withReason(title, mod, action, body = {}, { label = 'Reason (kept in the audit log)', confirmLabel = 'CONFIRM →', danger = false, msg, after, text } = {}) {
  const note = await confirmModal({ title, body: text || '', reason: label, confirmLabel, danger });
  if (!note) return null;
  return act(mod, action, { ...body, Note1: note }, msg || 'SAVED', after);
}

/** Vault reveal: fresh MFA code → secret shown for 30 seconds, never copied into the page state. */
export async function revealSecret(mod, id, name) {
  const r = await formModal({
    title: `REVEAL // ${name}`, submitLabel: 'REVEAL FOR 30 SECONDS →',
    intro: 'Every reveal is audited. Never paste it into notes, tasks, chat or AI tools.',
    fields: [{ name: 'mfa', label: 'Authenticator code (6 digits)', type: 'text', required: true, autocomplete: 'one-time-code' }],
    onSubmit: (v) => post(mod, 'reveal', { id, mfa: v.mfa }),
  });
  if (!r || !r.secret) return;
  const box = h('div', { class: 'secret mono', style: { fontSize: '18px', background: 'var(--sand)', padding: '12px', borderRadius: '6px', overflowWrap: 'anywhere' } }, r.secret);
  const left = h('div', { class: 'mono small muted' }, '30 S');
  const m = modal({ title: 'SECRET // HIDES IN 30 SECONDS', body: h('div', { class: 'stack' }, box, left) });
  let s = r.seconds || 30;
  const t = setInterval(() => { s--; left.textContent = s + ' S'; if (s <= 0) { clearInterval(t); box.textContent = '••••••••'; m.close(); } }, 1000);
}

/** Vault store (rotate): fresh MFA + new secret. */
export async function setSecret(mod, id, name) {
  return formModal({
    title: `SAVE / ROTATE SECRET // ${name}`, submitLabel: 'ENCRYPT & SAVE →',
    intro: 'Stored encrypted in the ERP vault (Secret1). It is never shown in lists, exports or logs. Rotating records today as Rotated1.',
    fields: [
      { name: 'secret', label: 'New secret', type: 'password', required: true, autocomplete: 'new-password' },
      { name: 'mfa', label: 'Your authenticator code', type: 'text', required: true, autocomplete: 'one-time-code' },
    ],
    onSubmit: (v) => post(mod, 'secret_set', { id, secret: v.secret, mfa: v.mfa }),
  }).then((r) => { if (r) { toast('SECRET SAVED // ENCRYPTED'); rerender(); } });
}

export const SEV = { Critical: 'S1', High: 'S2', Medium: 'S3', Low: 'S4' };
export function sevChip(s) { return s ? h('span', { class: 'chip ' + (s === 'Critical' ? 'r' : s === 'High' ? 'a' : 'grey') }, `${SEV[s] || ''} ${String(s).toUpperCase()}`) : chip(null); }
/** API flags are [level 'R'|'A', text] pairs. */
export function flagChips(flags) {
  return (flags || []).map(([lvl, text]) => h('span', { class: 'chip ' + (lvl === 'R' ? 'r' : 'a'), style: { marginRight: '4px' } }, (lvl === 'R' ? '■ ' : '▲ ') + text));
}
export const yn = (v) => (Number(v) ? 'YES' : 'NO');
export const nowLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
