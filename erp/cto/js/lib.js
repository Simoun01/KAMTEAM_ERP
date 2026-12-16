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

/** Vault reveal: opens straight away (no MFA code), shown for 30 seconds, never copied into the page state. Still audited. */
export async function revealSecret(mod, id, name) {
  let r;
  try { r = await post(mod, 'reveal', { id }); } catch (e) { toast(e.message, 'err'); return; }
  if (!r || !r.secret) return;
  const box = h('div', { class: 'secret', style: { fontSize: '18px', padding: '12px', borderRadius: '6px', overflowWrap: 'anywhere' } }, r.secret);
  const copy = h('button', { class: 'sm', on: { click: async () => {
    try { await navigator.clipboard.writeText(r.secret); copy.textContent = 'COPIED'; } catch { copy.textContent = 'SELECT IT // PRESS CTRL+C'; }
  } } }, 'COPY →');
  const left = h('div', { class: 'mono small muted' }, '30 S');
  const m = modal({ title: `${name} // HIDES IN 30 SECONDS`, body: h('div', { class: 'stack' }, box, h('div', { class: 'row' }, copy, left), h('div', { class: 'small muted' }, 'This reveal is recorded. Never paste it into notes, tasks, chat or AI tools.')) });
  let s = r.seconds || 30;
  const t = setInterval(() => { s--; left.textContent = s + ' S'; if (s <= 0) { clearInterval(t); box.textContent = '••••••••'; m.close(); } }, 1000);
}

/** Vault store (rotate): new secret (no MFA code). */
export async function setSecret(mod, id, name) {
  return formModal({
    title: `SAVE / ROTATE SECRET // ${name}`, submitLabel: 'ENCRYPT & SAVE →',
    intro: 'Stored encrypted in the ERP vault (Secret1). It is never shown in lists, exports or logs. Rotating records today as Rotated1.',
    fields: [
      { name: 'secret', label: 'New secret', type: 'password', required: true, autocomplete: 'new-password' },
    ],
    onSubmit: (v) => post(mod, 'secret_set', { id, secret: v.secret }),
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
