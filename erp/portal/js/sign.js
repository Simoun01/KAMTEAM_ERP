// The signature box inside the contract: draw with mouse, finger or pen, or use the typed name (also for keyboard users).
// Strokes are kept as points in a 1000 x 300 field; the server draws the same lines into the signed PDF.
import { h } from '../../shared/ui/ui.js';

const W = 1000; const H = 300;

export function signaturePad({ name = '', onSign }) {
  const strokes = []; let line = null;
  const cv = h('canvas', { class: 'sig-pad', width: W, height: H, 'aria-label': 'Signature box. Draw your signature, or tick the box below to use your typed name.' });
  const g = cv.getContext('2d');
  const draw = () => {
    g.clearRect(0, 0, W, H); g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#111';
    if (typed.checked) { g.font = 'italic 90px "Times New Roman", serif'; g.fillStyle = '#111'; g.fillText(nm.value, 20, 200, W - 40); return; }
    for (const s of strokes) { g.beginPath(); s.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (s.length === 1) g.lineTo(s[0][0] + 2, s[0][1]); g.stroke(); }
  };
  const at = (e) => { const r = cv.getBoundingClientRect(); return [Math.round(Math.max(0, Math.min(W, (e.clientX - r.left) * W / r.width))), Math.round(Math.max(0, Math.min(H, (e.clientY - r.top) * H / r.height)))]; };
  cv.addEventListener('pointerdown', (e) => { if (typed.checked) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* drawing still works without capture */ } line = [at(e)]; strokes.push(line); err.textContent = ''; draw(); });
  cv.addEventListener('pointermove', (e) => { if (!line) return; const p = at(e); const q = line[line.length - 1]; if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) > 4) { line.push(p); draw(); } });
  const stop = () => { line = null; };
  cv.addEventListener('pointerup', stop); cv.addEventListener('pointercancel', stop);

  const nm = h('input', { type: 'text', id: 'sg-name', name: 'SignName', value: name, maxlength: 120, autocomplete: 'name', on: { input: draw } });
  const ti = h('input', { type: 'text', id: 'sg-title', name: 'SignTitle', maxlength: 100, placeholder: 'For example: Owner', autocomplete: 'organization-title' });
  const typed = h('input', { type: 'checkbox', id: 'sg-typed', on: { change: draw } });
  const agree = h('input', { type: 'checkbox', id: 'sg-agree' });
  const err = h('div', { class: 'sig-err', role: 'alert' });
  const btn = h('button', { class: 'primary', type: 'button', on: { click: async () => {
    const drawn = strokes.reduce((n, s) => n + s.length, 0) >= 8;
    const miss = !nm.value.trim() ? 'TYPE YOUR FULL NAME' : !ti.value.trim() ? 'TYPE YOUR TITLE, FOR EXAMPLE OWNER' : !typed.checked && !drawn ? 'SIGN IN THE BOX, OR TICK USE MY TYPED NAME' : !agree.checked ? 'TICK THE BOX TO CONFIRM YOU AGREE' : '';
    err.textContent = miss; if (miss) return;
    btn.disabled = true;
    try { await onSign({ Name1: nm.value.trim(), Title1: ti.value.trim(), Agree1: 1, Sig1: typed.checked ? null : strokes }); } catch (e) { err.textContent = e.message; btn.disabled = false; }
  } } }, 'SIGN CONTRACT →');
  return h('div', { class: 'sig-box no-print' },
    h('div', { class: 'grid g2' }, h('div', {}, h('label', { for: 'sg-name' }, 'YOUR FULL NAME'), nm), h('div', {}, h('label', { for: 'sg-title' }, 'YOUR TITLE'), ti)),
    h('div', { class: 'mono small' }, 'SIGN HERE WITH YOUR MOUSE OR FINGER'), cv,
    h('div', { class: 'row' }, h('button', { class: 'sm', type: 'button', on: { click: () => { strokes.length = 0; typed.checked = false; draw(); } } }, 'CLEAR'), h('label', { class: 'sig-check' }, typed, ' Use my typed name as my signature')),
    h('label', { class: 'sig-check' }, agree, ' I have read the proposal and this contract, I agree to them, and I may sign for my company.'),
    err, btn);
}
