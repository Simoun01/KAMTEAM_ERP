import { buttonIcon } from './icons.js';
// ============================================================================
// KAM ERP shared UI components (vanilla ES module, no libraries).
// Every string goes through text nodes (never innerHTML with data) to prevent XSS.
// ============================================================================

/**
 * Screen words without technical symbols, for people who are not technical: "A // B" reads "A · B", the arrow at the
 * end of a button ("SAVE →") and the ▲ ● ■ marks in front of a status go. Arrows inside a sentence (a flow) stay.
 * Display only: what is saved and sent to the server is never changed.
 */
export function plain(text) {
  return String(text)
    .replace(/\s+\/\/\s+/g, ' · ')
    .replace(/^\s*\/\/\s+/, '')
    .replace(/\s*→\s*$/, '')
    .replace(/\s→(?=[.,;:)])/g, '') // "press SAVE →." in a guide reads "press SAVE."
    .replace(/\s*[✓✔]\s*$/, '')
    .replace(/^\s*←\s*/, '')
    .replace(/^[▲▼●■◆▸•]\s+/, '');
}
const KEEP_TEXT = new Set(['PRE', 'CODE', 'TEXTAREA', 'SCRIPT', 'STYLE']);

/** DOM builder: h('div', {class:'x', on:{click:fn}}, 'text', child, [more]) */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'on') { for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn); }
    else if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  append(el, children);
  // a plain picture in front of common buttons (SAVE, OPEN, DELETE, SEND, PAY…); the words stay
  if (tag === 'button' && !(attrs && (attrs['data-noicon'] || String(attrs.class || '').includes('x-btn'))) && el.firstChild?.nodeType === 3) {
    const ic = buttonIcon(el.textContent);
    if (ic) el.prepend(ic);
  }
  return el;
}
function append(el, children) {
  // passwords, keys and secrets (class secret) and anything marked raw are shown exactly as they are
  const keep = KEEP_TEXT.has(el.nodeName) || /\b(secret|raw)\b/.test(typeof el.className === 'string' ? el.className : '');
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.appendChild(c instanceof Node ? c : document.createTextNode(keep ? String(c) : plain(c)));
  }
}
export function clear(el, ...children) { el.replaceChildren(); append(el, children); return el; }
/** Like el.append(), but skips null / undefined / false (native append prints them as text) and flattens arrays. */
export function put(el, ...children) { append(el, children); return el; }

// ---------------- formatting (display only; money math is done in PHP/SQL) ----------------
export const fmt = {
  money(v, cur = 'USD') {
    if (v === null || v === undefined || v === '') return '—';
    const n = Number(v); if (Number.isNaN(n)) return String(v);
    return (cur === 'USD' ? '$' : cur + ' ') + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  },
  num(v, d = 0) { if (v === null || v === undefined || v === '') return '—'; const n = Number(v); return Number.isNaN(n) ? String(v) : n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); },
  pct(v, d = 1) { return v === null || v === undefined || v === '' ? 'N/A' : fmt.num(v, d) + '%'; },
  date(v) { if (!v) return '—'; const s = String(v); return s.slice(0, 10); },
  dt(v) { if (!v) return '—'; return String(v).slice(0, 16).replace('T', ' '); },
  ago(v) {
    if (!v) return '—'; const ms = Date.now() - new Date(String(v).replace(' ', 'T')).getTime();
    const d = Math.floor(ms / 86400000); if (d >= 1) return d + 'D AGO'; const hh = Math.floor(ms / 3600000); return hh >= 1 ? hh + 'H AGO' : 'JUST NOW';
  },
  id(prefix, v) { return v ? `${prefix}-${v}` : '—'; },
  user(name) { return name || '—'; },
};
export function today() { return new Date().toISOString().slice(0, 10); }
/** YYYY-MM on the person's own clock (toISOString is UTC: before 8:00 in Manila it gave the month before for the 1st). */
export function periodOf(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
export function daysBetween(a, b) { return Math.round((new Date(b) - new Date(a)) / 86400000); }

/** Countdown to a due datetime: "3H 12M LEFT" or "OVERDUE 2H". */
export function countdown(due) {
  if (!due) return h('span', { class: 'countdown' }, '—');
  const ms = new Date(String(due).replace(' ', 'T')).getTime() - Date.now();
  const abs = Math.abs(ms); const d = Math.floor(abs / 86400000); const hh = Math.floor((abs % 86400000) / 3600000); const mm = Math.floor((abs % 3600000) / 60000);
  const txt = (d ? `${d}D ` : '') + `${hh}H ${mm}M`;
  return h('span', { class: 'countdown' + (ms < 0 ? ' late' : ''), title: String(due) }, ms < 0 ? `■ OVERDUE ${txt}` : `${txt} LEFT`);
}

// ---------------- chips ----------------
const CHIP_MAP = {
  g: ['Approved', 'Done', 'Completed', 'Active', 'Paid', 'Pass', 'Verified', 'Signed', 'Closed Won', 'Accepted', 'Live', 'In Use', 'Resolved', 'Closed', 'Present', 'Filled', 'Hired', 'Sent', 'Recurring', 'Eligible', 'Fixed', 'Answered', 'Regular', 'Contained', 'Compliant', 'Waived'],
  a: ['Open', 'Pending', 'For Review', 'In Progress', 'Requested', 'Scope Review', 'Pending Discount', 'Compliance Review', 'Hold', 'Partially Paid', 'Onboarding', 'Late', 'Half Day', 'Submitted', 'For QA', 'Investigating', 'Expiring', 'Degraded', 'Notice Served', 'Waiting on Client', 'Proposed', 'Scheduled', 'Unpaid', 'Probationary', 'Handover', 'Draft', 'Received', 'Verified ', 'Pre-boarding', 'Offboarding', 'In Progress ', 'Forwarded', 'Response Received', 'Hearing', 'Reopened', 'New'],
  r: ['Rejected', 'Blocked', 'Fail', 'Failed', 'Void', 'Overdue', 'Down', 'Absent', 'Closed Lost', 'Lost', 'Expired', 'Churned', 'Returned', 'Critical', 'Non-Compliant', 'Suspended', 'Disabled', 'Exited', 'Cancelled'],
};
export function chip(status, extraClass = '') {
  if (status === null || status === undefined || status === '') return h('span', { class: 'chip grey' }, '—');
  const s = String(status);
  let cls = 'grey'; let glyph = '';
  if (CHIP_MAP.g.includes(s)) { cls = 'g'; glyph = '● '; }
  else if (CHIP_MAP.r.includes(s)) { cls = 'r'; glyph = '■ '; }
  else if (CHIP_MAP.a.includes(s)) { cls = 'a'; glyph = '▲ '; }
  return h('span', { class: `chip ${cls} ${extraClass}` }, glyph + s.toUpperCase());
}
export function rag(code) {
  const c = String(code || '').toLowerCase();
  if (c === 'g') return h('span', { class: 'chip g' }, '● ON TRACK');
  if (c === 'a') return h('span', { class: 'chip a' }, '▲ WATCH');
  if (c === 'r') return h('span', { class: 'chip r' }, '■ OFF TRACK');
  return h('span', { class: 'chip grey' }, '— NO TARGET');
}
/** RAG against a target: higher-better (dir 'up') or lower-better (dir 'down'). */
export function ragOf(value, target, dir = 'up', band = 0.1) {
  if (value === null || value === undefined || target === null || target === undefined || target === '') return null;
  const v = Number(value), t = Number(target);
  if (dir === 'up') return v >= t ? 'g' : v >= t * (1 - band) ? 'a' : 'r';
  return v <= t ? 'g' : v <= t * (1 + band) ? 'a' : 'r';
}
export function classBadge(cls) { return cls ? h('span', { class: `chip class-${cls}`, title: 'Data class (KT-IT-004)' }, '◆ ' + cls.toUpperCase()) : null; }
export function aiRestricted(reason) { return reason ? h('div', { class: 'banner warn', role: 'note' }, `AI RESTRICTED // ${reason}`) : null; }
export function pkg(code, name) { return code ? h('span', {}, h('span', { class: 'chip ink' }, code), ' ', name || '') : '—'; }

// ---------------- toasts ----------------
let toastBox;
export function toast(msg, kind = 'ok') {
  if (!toastBox) { toastBox = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(toastBox); }
  const t = h('div', { class: 'toast ' + (kind === 'err' ? 'err' : kind === 'warn' ? 'warn' : '') }, msg);
  toastBox.appendChild(t); setTimeout(() => t.remove(), kind === 'err' ? 7000 : 4000);
}

/** A message that stays 12 seconds and can carry one button. */
export function notice(msg, label, onClick) {
  if (!toastBox) { toastBox = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(toastBox); }
  const t = h('div', { class: 'toast warn' }, msg, label ? h('button', { class: 'sm', type: 'button', on: { click: () => { t.remove(); onClick(); } } }, label) : null);
  toastBox.appendChild(t); setTimeout(() => t.remove(), 12000);
}

// ---------------- modal / confirm / form ----------------
const focusables = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
export function trapFocus(box, onEsc) {
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); onEsc(); }
    if (e.key !== 'Tab') return;
    const f = [...box.querySelectorAll(focusables)].filter((x) => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });
}
/** The one close button of every modal and drawer: an X, with its name for screen readers and on hover. */
const closeX = (close) => h('button', { class: 'ghost x-btn', type: 'button', 'aria-label': 'Close', title: 'Close', on: { click: close } }, '✕');
export function modal({ title, body, footer, wide = false, onClose }) {
  const prev = document.activeElement;
  const scrim = h('div', { class: 'scrim top' });
  const box = h('div', { class: 'modal' + (wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
  const close = () => { scrim.remove(); box.remove(); prev && prev.focus && prev.focus(); onClose && onClose(); };
  const head = h('header', {}, h('h2', {}, title), closeX(close));
  const bodyEl = h('div', { class: 'body' }, body);
  box.append(head, bodyEl); if (footer) box.append(h('footer', {}, footer));
  scrim.addEventListener('click', close);
  document.body.append(scrim, box); trapFocus(box, close);
  setTimeout(() => { const f = box.querySelector('input, select, textarea, footer button.primary'); (f || box.querySelector('button')).focus(); }, 0);
  return { box, body: bodyEl, close };
}

export function confirmModal({ title, body = '', confirmLabel = 'CONFIRM →', danger = false, reason = null, reasonRequired = true }) {
  return new Promise((resolve) => {
    let done = false; const ta = reason ? h('textarea', { id: 'cm-reason', required: true }) : null; const err = h('div', { class: 'err' });
    const ok = h('button', { class: danger ? 'danger' : 'primary', on: { click: () => {
      if (ta && reasonRequired && !ta.value.trim()) { err.textContent = 'A REASON IS REQUIRED'; ta.focus(); return; }
      done = true; m.close(); resolve(ta ? ta.value.trim() : true);
    } } }, confirmLabel);
    const m = modal({ title, body: h('div', {}, typeof body === 'string' ? h('p', {}, body) : body, ta ? h('div', { class: 'field' }, h('label', { for: 'cm-reason' }, reason), ta, err) : null),
      footer: [h('button', { on: { click: () => m.close() } }, 'CANCEL'), ok], onClose: () => { if (!done) resolve(null); } });
  });
}

let fieldSeq = 0;
/** Builds one form control. Returns {wrap, get(), set()} */
export function field(f, ctx) {
  const id = 'f' + (++fieldSeq);
  let input;
  const val = f.value ?? '';
  switch (f.type) {
    case 'textarea': input = h('textarea', { id, name: f.name, rows: f.rows || 4, placeholder: f.placeholder }); input.value = val; break;
    case 'select': {
      input = h('select', { id, name: f.name });
      if (!f.required || f.blank) input.append(h('option', { value: '' }, f.blankLabel || '—'));
      for (const o of f.options || []) { const ov = typeof o === 'object' ? o.value : o; const ol = typeof o === 'object' ? o.label : o; input.append(h('option', { value: ov }, ol)); }
      input.value = val ?? ''; break;
    }
    case 'user': {
      input = h('select', { id, name: f.name }); input.append(h('option', { value: '' }, 'LOADING…'));
      (ctx?.users ? ctx.users(f.role, f.perm) : Promise.resolve([])).then((list) => {
        input.replaceChildren(h('option', { value: '' }, '—'));
        for (const u of list) input.append(h('option', { value: u.Uid1 }, `${u.Unamefull1} · ${u.Title1 || u.Utype1}`));
        input.value = val ?? '';
      }); break;
    }
    case 'checkbox': input = h('input', { id, name: f.name, type: 'checkbox' }); input.checked = !!Number(val) || val === true; break;
    case 'file': input = h('input', { id, name: f.name, type: 'file', accept: '.pdf,.png,.jpg,.jpeg,.docx,.xlsx,.csv' }); break;
    case 'custom': input = f.control.input; input.id = id; break; // a ready control: { input, el, get(), error() }
    case 'static': input = h('div', { id, class: 'small' }, f.value ?? ''); break;
    default: input = h('input', { id, name: f.name, type: f.type === 'money' ? 'text' : (f.type || 'text'), placeholder: f.placeholder, min: f.min, max: f.max, step: f.step, inputmode: f.type === 'money' ? 'decimal' : null, autocomplete: f.autocomplete || 'off' });
      input.value = val ?? '';
  }
  if (f.required && f.type !== 'checkbox') input.setAttribute('aria-required', 'true');
  const err = h('div', { class: 'err', 'aria-live': 'polite' });
  const wrap = f.type === 'checkbox'
    ? h('div', { class: 'field' + (f.full ? ' full' : '') }, h('label', { class: 'check', for: id }, input, h('span', {}, f.label)), f.hint ? h('div', { class: 'hint' }, f.hint) : null, err)
    : h('div', { class: 'field' + (f.full || f.type === 'textarea' ? ' full' : '') }, h('label', { for: id }, f.label + (f.required ? ' *' : '')), f.type === 'custom' ? f.control.el : input, f.hint ? h('div', { class: 'hint' }, f.hint) : null, err);
  return {
    wrap, input, err,
    get() { if (f.type === 'custom') return f.control.get(); if (f.type === 'checkbox') return input.checked ? 1 : 0; if (f.type === 'file') return input.files[0] || null; if (f.type === 'static') return undefined; return input.value.trim(); },
  };
}

/** Form modal. onSubmit(values) may throw an Error to keep the modal open and show the message. */
export function formModal({ title, fields, submitLabel = 'SAVE →', onSubmit, intro, wide = false, ctx }) {
  return new Promise((resolve) => {
    let done = false;
    const ctrls = fields.filter(Boolean).map((f) => ({ f, c: field(f, ctx) }));
    const formErr = h('div', { class: 'err', role: 'alert' });
    const btn = h('button', { class: 'primary', type: 'submit' }, submitLabel);
    const form = h('form', { novalidate: true }, intro ? (typeof intro === 'string' ? h('p', { class: 'muted small' }, intro) : intro) : null,
      h('div', { class: 'form-grid' }, ctrls.map((x) => x.c.wrap)), formErr);
    const m = modal({ title, body: form, wide, footer: [h('button', { type: 'button', on: { click: () => m.close() } }, 'CANCEL'), btn], onClose: () => { if (!done) resolve(null); } });
    btn.addEventListener('click', (e) => { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit')); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); formErr.textContent = '';
      const values = {}; let bad = false;
      for (const { f, c } of ctrls) {
        c.err.textContent = ''; const v = c.get(); if (v === undefined) continue;
        if (f.required && (v === '' || v === null || (f.type === 'checkbox' && !v))) { c.err.textContent = 'REQUIRED'; bad = true; }
        if (f.minLength && typeof v === 'string' && v.length < f.minLength) { c.err.textContent = `AT LEAST ${f.minLength} CHARACTERS`; bad = true; }
        if (f.type === 'custom' && f.control.error()) { c.err.textContent = f.control.error(); bad = true; }
        if (f.validate) { const msg = f.validate(v, values); if (msg) { c.err.textContent = msg; bad = true; } }
        values[f.name] = v;
      }
      if (bad) return;
      btn.disabled = true;
      try { const r = onSubmit ? await onSubmit(values) : values; done = true; m.close(); resolve(r ?? values); }
      catch (ex) { formErr.textContent = ex.message || String(ex); }
      finally { btn.disabled = false; }
    });
  });
}

// ---------------- drawer ----------------
export function drawer({ title, subtitle, actions = [], tabs, content, onClose }) {
  const prev = document.activeElement;
  const scrim = h('div', { class: 'scrim' });
  const box = h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
  const close = () => { scrim.remove(); box.remove(); prev && prev.focus && prev.focus(); onClose && onClose(); };
  const body = h('div', { class: 'body' });
  box.append(h('header', {}, h('div', { style: { flex: 1 } }, h('h2', {}, title), subtitle ? h('div', { class: 'mono muted' }, subtitle) : null), closeX(close)), body);
  scrim.addEventListener('click', close);
  document.body.append(scrim, box); trapFocus(box, close);
  const api = { box, body, close, setActions(a) { actionsRow.replaceChildren(...a.filter(Boolean)); } };
  const actionsRow = h('div', { class: 'row no-print', style: { marginBottom: '12px' } }, actions.filter(Boolean));
  body.append(actionsRow);
  if (tabs) body.append(tabset(tabs)); else if (content) body.append(content);
  setTimeout(() => box.querySelector('button').focus(), 0);
  return api;
}

/** Tabs: [{id, label, render(el) }] - lazy rendering. */
export function tabset(tabs, initial) {
  const wrap = h('div'); const bar = h('div', { class: 'tabs', role: 'tablist' }); const panel = h('div', { role: 'tabpanel' });
  const btns = tabs.filter(Boolean).map((t) => h('button', { role: 'tab', 'aria-selected': 'false', on: { click: () => show(t.id) } }, t.label));
  const list = tabs.filter(Boolean);
  async function show(id) {
    list.forEach((t, i) => btns[i].setAttribute('aria-selected', String(t.id === id)));
    const t = list.find((x) => x.id === id); panel.replaceChildren(h('div', { class: 'muted mono' }, 'LOADING…'));
    try { const el = h('div'); await t.render(el); panel.replaceChildren(el); } catch (e) { panel.replaceChildren(errorBox(e)); }
  }
  bar.append(...btns); wrap.append(bar, panel); show(initial || list[0].id); wrap.show = show; return wrap;
}

// ---------------- tables ----------------
/**
 * dataTable({ columns:[{key,label,render,sort,num,mono}], load(params)->{rows,total,page,per}|rows,
 *   filters:[{name,label,options}], search:true, onRow(row), empty, toolbar:[nodes], paged:true })
 */
export function dataTable(opt) {
  const st = { q: '', page: 1, sort: opt.sort || '', filters: Object.assign({}, opt.initialFilters || {}) };
  const wrap = h('div', { class: 'stack' });
  const tools = h('div', { class: 'table-tools no-print' });
  if (opt.search !== false) {
    const s = h('input', { type: 'search', placeholder: 'SEARCH…', 'aria-label': 'Search' });
    let t; s.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { st.q = s.value.trim(); st.page = 1; reload(); }, 300); });
    tools.append(s);
  }
  for (const f of opt.filters || []) {
    const sel = h('select', { 'aria-label': f.label }, h('option', { value: '' }, f.label + ': ALL'), ...(f.options || []).map((o) => h('option', { value: typeof o === 'object' ? o.value : o }, typeof o === 'object' ? o.label : o)));
    sel.value = st.filters[f.name] || '';
    sel.addEventListener('change', () => { st.filters[f.name] = sel.value; st.page = 1; reload(); }); tools.append(sel);
  }
  tools.append(h('span', { style: { flex: 1 } }), ...(opt.toolbar || []).filter(Boolean));
  const tableBox = h('div'); const pager = h('div', { class: 'pager' });
  if (opt.search !== false || (opt.filters || []).length || (opt.toolbar || []).length) wrap.append(tools);
  wrap.append(tableBox, pager);
  async function reload() {
    tableBox.replaceChildren(h('div', { class: 'muted mono', style: { padding: '10px' } }, 'LOADING…'));
    let res;
    try { res = await opt.load({ q: st.q, page: st.page, sort: st.sort, ...st.filters }); } catch (e) { tableBox.replaceChildren(errorBox(e)); return; }
    const rows = Array.isArray(res) ? res : (res?.rows || []);
    const total = Array.isArray(res) ? rows.length : (res?.total ?? rows.length);
    const per = Array.isArray(res) ? rows.length || 25 : (res?.per || 25);
    if (!rows.length) { tableBox.replaceChildren(h('div', { class: 'empty' }, opt.empty || 'NO OPEN ITEMS // QUEUE CLEAR')); pager.replaceChildren(); return; }
    const thead = h('tr', {}, opt.columns.map((c) => {
      const th = h('th', { class: (c.num ? 'num ' : '') + (c.sort ? 'sortable' : ''), scope: 'col' }, c.label);
      if (c.sort) {
        if (st.sort === c.sort || st.sort === '-' + c.sort) th.classList.add('sorted', st.sort === c.sort ? 'asc' : 'desc');
        th.tabIndex = 0; const go = () => { st.sort = st.sort === c.sort ? '-' + c.sort : c.sort; reload(); };
        th.addEventListener('click', go); th.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      }
      return th;
    }));
    const tbody = h('tbody', {}, rows.map((r) => {
      const tr = h('tr', { class: opt.onRow ? 'clickable' : '' }, opt.columns.map((c) => {
        const v = c.render ? c.render(r) : r[c.key];
        return h('td', { class: (c.num ? 'num ' : '') + (c.mono ? 'mono' : '') }, v === null || v === undefined || v === '' ? '—' : v);
      }));
      if (opt.onRow) { tr.tabIndex = 0; tr.addEventListener('click', () => opt.onRow(r)); tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') opt.onRow(r); }); }
      return tr;
    }));
    tableBox.replaceChildren(h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, thead), tbody)));
    const pages = Math.max(1, Math.ceil(total / per));
    pager.replaceChildren(h('span', {}, `${total} ROWS · PAGE ${st.page} / ${pages}`),
      h('button', { class: 'sm', disabled: st.page <= 1, on: { click: () => { st.page--; reload(); } } }, '← PREV'),
      h('button', { class: 'sm', disabled: st.page >= pages, on: { click: () => { st.page++; reload(); } } }, 'NEXT →'));
    opt.onLoaded && opt.onLoaded(rows, res);
  }
  wrap.reload = reload; reload();
  return wrap;
}

/** Simple static table from rows. */
export function simpleTable(columns, rows, { onRow, empty } = {}) {
  return dataTable({ columns, load: async () => rows, search: false, onRow, empty });
}

/**
 * A password or username shown once: exactly as stored (never in capitals like the rest of the mono text,
 * since passwords care about capitals), with COPY → that copies the real value, not what the screen shows.
 */
export function secret(value, { big = true } = {}) {
  const text = h('span', { class: 'secret' + (big ? ' big' : '') }, value);
  const btn = h('button', { class: 'sm', type: 'button', on: { click: async () => {
    try { await navigator.clipboard.writeText(value); btn.textContent = 'COPIED ✓'; }
    catch (e) { const r = document.createRange(); r.selectNodeContents(text); const s = getSelection(); s.removeAllRanges(); s.addRange(r); btn.textContent = 'PRESS CTRL+C'; }
    setTimeout(() => { btn.textContent = 'COPY →'; }, 2500);
  } } }, 'COPY →');
  return h('span', { class: 'secret-row' }, text, btn);
}

export function kv(pairs) {
  return h('dl', { class: 'kv' }, pairs.filter(Boolean).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v === null || v === undefined || v === '' ? '—' : v)]));
}
export function stat(value, caption, { key = false, sub } = {}) {
  return h('div', { class: 'card stat' + (key ? ' key' : '') }, h('div', { class: 'big' }, value), h('div', { class: 'caption mono' }, caption), sub ? h('div', { class: 'small muted' }, sub) : null);
}
export function card(title, ...children) { return h('section', { class: 'card' }, title ? h('h3', {}, title) : null, ...children); }
export function empty(msg = 'NO OPEN ITEMS // QUEUE CLEAR') { return h('div', { class: 'empty' }, msg); }
export function errorBox(e) { return h('div', { class: 'banner red', role: 'alert' }, (e && e.message) || String(e)); }
export function pageHead(code, title, accent, actions = []) {
  return h('div', { class: 'page-head' }, h('div', {}, h('span', { class: 'code mono' }, code), h('h1', {}, title, accent ? [' ', h('em', { class: 'accent' }, accent)] : null)),
    h('div', { class: 'actions no-print' }, actions.filter(Boolean)));
}
export function checklist(items) {
  return h('ul', { class: 'checklist' }, items.map((it) => h('li', {}, h('span', { class: 'chip ' + (it.ok ? 'g' : it.ok === null ? 'grey' : 'r') }, it.ok ? '● PASS' : it.ok === null ? '— N/A' : '■ FAIL'), h('span', { class: 't' }, it.label), it.detail ? h('span', { class: 'small muted' }, it.detail) : null)));
}
export function chart(canvas, config) {
  if (!window.Chart) { canvas.replaceWith(h('div', { class: 'muted mono small' }, 'CHART.JS NOT LOADED')); return null; }
  window.Chart.defaults.font.family = "'IBM Plex Mono', monospace"; window.Chart.defaults.color = '#625E57';
  return new window.Chart(canvas, config);
}
export const PALETTE = { ink: '#1A1917', orange: '#F2651F', graphite: '#625E57', stone: '#B8B3A9', rust: '#B8420F', green: '#3F6B4A', sand: '#EFE8DB' };

/** Prints one document node on its own (the rest of the page is hidden while printing). */
export function printDoc(node) {
  const box = h('div', { class: 'print-doc' }, node.cloneNode(true));
  document.body.append(box); document.body.classList.add('printing-doc');
  const done = () => { box.remove(); document.body.classList.remove('printing-doc'); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  window.print();
  setTimeout(done, 1000);
}

/** Staff only: when the client opened this in the portal (API field clientSeen). sent = it was put in the portal. */
export function seenMark(s, sent = true) {
  if (!sent) return null;
  if (!s) return h('div', { class: 'banner warn' }, '👁 NOT OPENED BY THE CLIENT YET // ONLY KAM SEES THIS');
  const d = (x) => new Date(String(x).replace(' ', 'T')).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).toUpperCase();
  return h('div', { class: 'banner' }, `👁 SEEN BY CLIENT${s.by ? ' (' + s.by + ')' : ''} // FIRST ${d(s.first)} · LAST ${d(s.last)} · ${s.times} TIME${s.times === 1 ? '' : 'S'} // ONLY KAM SEES THIS`);
}
