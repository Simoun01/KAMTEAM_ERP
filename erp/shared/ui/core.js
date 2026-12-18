// ============================================================================
// KAM ERP shared core: API client (PHP first, mock.json fallback), app shell, router.
// A9 Preview mode: if PHP is unreachable, data/mock.json is loaded, the top bar shows
// "● <SYSTEM> // OFFLINE" + "SAMPLE DATA", a PREVIEW AS role switcher appears, and
// writes stay in memory only (toast "NOT SAVED // OFFLINE PREVIEW").
// ============================================================================
import { h, clear, toast, notice, fmt, formModal, modal, periodOf, errorBox } from './ui.js';
import { initHelp, helpButton, helpAfterRoute } from './help.js';
import { navIcon } from './icons.js';

export const app = {
  system: '', label: '', me: null, offline: false, db: null, csrf: '', period: periodOf(),
  modules: [], offlineHandlers: {}, current: null, usersCache: {},
  can(p) { return !!this.me && this.me.perms.includes(p); },
  canAny(list) { return [].concat(list).some((p) => this.can(p)); },
};

export class ApiError extends Error { constructor(msg, status) { super(msg); this.status = status; } }

function qs(params) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) if (v !== undefined && v !== null && v !== '') u.set(k, v);
  return u.toString();
}

async function realFetch(url, opts) {
  const res = await fetch(url, { credentials: 'same-origin', ...opts });
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    if (res.ok && !ct.includes('json') && opts?.download) return res;
    if (res.status === 413) throw new ApiError('FILE IS TOO LARGE // USE A FILE UNDER 4 MB OR ADD A LINK', 413);
    throw Object.assign(new Error('NON_JSON'), { offline: true });
  }
  const j = await res.json();
  if (!j.ok) {
    if (res.status === 401 && !url.includes('/auth/api/login')) { goLogin(); }
    throw new ApiError(j.error || 'REQUEST FAILED', res.status);
  }
  return j.data;
}

function goLogin() {
  const next = encodeURIComponent(location.pathname + location.hash);
  location.href = `../auth/?next=${next}`;
}

/** GET api/<module>.php?action=...  (offline: app.offlineHandlers['module.action']) */
export async function get(module, action, params = {}, opt = {}) {
  if (app.offline) return offlineCall(module, action, params, false);
  // background: an automatic check (the bell), which never keeps an unattended session alive
  return realFetch(`api/${module}.php?${qs({ action, ...params })}`, opt.background ? { headers: { 'X-ERP-Background': '1' } } : undefined);
}

/** POST api/<module>.php with JSON body and the CSRF header. */
export async function post(module, action, body = {}) {
  if (app.offline) return offlineCall(module, action, body, true);
  return realFetch(`api/${module}.php?action=${encodeURIComponent(action)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': app.csrf }, body: JSON.stringify({ action, ...body }),
  });
}

/** POST to another system this user may open (same session). That system checks its own permissions. */
export async function postTo(system, module, action, body = {}) {
  if (app.offline) { toast('NOT SAVED // OFFLINE PREVIEW', 'warn'); return {}; }
  return realFetch(`../${system}/api/${module}.php?action=${encodeURIComponent(action)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': app.csrf }, body: JSON.stringify({ action, ...body }),
  });
}

/** Multipart upload (files panel). */
export async function upload(module, action, fields, file) {
  if (app.offline) { toast('NOT SAVED // OFFLINE PREVIEW', 'warn'); return {}; }
  const fd = new FormData(); fd.set('action', action);
  for (const [k, v] of Object.entries(fields)) if (v !== undefined && v !== null) fd.set(k, v);
  if (file) fd.set('file', file);
  return realFetch(`api/${module}.php?action=${encodeURIComponent(action)}`, { method: 'POST', headers: { 'X-CSRF-Token': app.csrf }, body: fd });
}

/** Opens a permission-checked download (api/<module>.php?action=file&id=). */
export async function download(module, id) {
  if (app.offline) { toast('FILES ARE NOT AVAILABLE IN OFFLINE PREVIEW', 'warn'); return; }
  const res = await fetch(`api/${module}.php?action=file&id=${id}`, { credentials: 'same-origin' });
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    const j = await res.json();
    if (!j.ok) { toast(j.error, 'err'); return; }
    if (j.data?.url) window.open(j.data.url, '_blank', 'noopener');
    return;
  }
  const blob = await res.blob(); const a = h('a', { href: URL.createObjectURL(blob), download: (res.headers.get('content-disposition') || '').split('filename="')[1]?.replace('"', '') || 'file' });
  document.body.append(a); a.click(); a.remove();
}

async function offlineCall(module, action, params, isWrite) {
  const key = `${module}.${action}`;
  const fn = app.offlineHandlers[key];
  if (isWrite) toast('NOT SAVED // OFFLINE PREVIEW', 'warn');
  if (fn) return fn(app.db, params, app);
  if (isWrite) return {};
  return { rows: [], total: 0, page: 1, per: 25, offline: true };
}

/** Active staff for pickers (names only from users_tb1). */
export async function users(role, perm) {
  const k = (role || '*') + (perm ? '|' + perm : '');
  if (!app.usersCache[k]) app.usersCache[k] = get('common', 'users', perm ? { role, perm } : { role });
  return app.usersCache[k];
}

// ---------------- boot ----------------
async function loadMe() {
  try {
    const me = await realFetch('../auth/api/me.php');
    app.me = me; app.csrf = me.csrf; return true;
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) { goLogin(); return false; }
    if (e instanceof ApiError) throw e;
    // PHP unreachable (AI Studio preview / static host) -> offline preview
    app.offline = true;
    const res = await fetch('data/mock.json');
    app.db = await res.json();
    const roles = app.db._preview?.roles || {};
    const pick = sessionStorage.getItem('erp.previewAs.' + app.system) || app.db._preview?.default || Object.keys(roles)[0];
    app.me = { ...(roles[pick] || {}), Utype1: roles[pick]?.Utype1 || pick, previewRole: pick };
    return true;
  }
}

/**
 * createApp({ system, label, modules:[{id, code, label, perm, render(el, params)}], offline:{...}, home })
 */
export async function createApp(cfg) {
  Object.assign(app, { system: cfg.system, label: cfg.label, modules: cfg.modules, offlineHandlers: { ...commonOffline(), ...(cfg.offline || {}) } });
  document.body.replaceChildren(h('div', { class: 'muted mono', style: { padding: '40px' } }, 'LOADING…'));
  try { if (!(await loadMe())) return; } catch (e) { document.body.replaceChildren(errorBox(e)); return; }
  if (cfg.beforeRender) await cfg.beforeRender(app);
  initHelp(app);
  initHelp(app);
  renderShell(cfg);
  window.addEventListener('hashchange', route);
  route();
  if (cfg.afterStart) cfg.afterStart(app);
  autoMonthly();
  idleGuard();
}

// ---------------- 30-minute sign-out ----------------
// The server ends a session after 30 minutes without use (shared/auth.php SESSION_IDLE_SECONDS). This does the same on the
// screen: after 30 minutes with no click, key or scroll in ANY open ERP tab, the page signs out and shows the login, so a
// shared or borrowed computer is never left signed in. Reading a page while moving the mouse counts as use: the server
// is told every few minutes so it does not end a session the person is still using.
const IDLE_MS = 30 * 60 * 1000;
const WARN_MS = 28 * 60 * 1000;
const ACT_KEY = 'erp.lastActive';
function idleGuard() {
  if (app.offline) return;
  const stamp = () => { try { return Number(localStorage.getItem(ACT_KEY)) || 0; } catch (e) { return 0; } };
  let lastWrite = 0; let lastPing = Date.now(); let warned = false; let ended = false;
  const mark = () => {
    const now = Date.now();
    if (now - lastWrite < 10000) return;
    lastWrite = now; warned = false;
    try { localStorage.setItem(ACT_KEY, String(now)); } catch (e) { /* private mode: this tab alone */ }
  };
  mark();
  for (const ev of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll']) window.addEventListener(ev, mark, { passive: true, capture: true });
  const tick = async () => {
    if (ended) return;
    const now = Date.now(); const last = Math.max(stamp(), lastWrite);
    if (now - last >= IDLE_MS) {
      ended = true;
      try { await post('../../auth/api/logout', 'logout'); } catch (e) { /* the server already ended it */ }
      location.href = `../auth/?timeout=1&next=${encodeURIComponent(location.pathname + location.hash)}`;
      return;
    }
    if (now - last >= WARN_MS && !warned) { warned = true; notice('NO ACTIVITY // SIGNING OUT IN 2 MINUTES', 'STAY SIGNED IN', () => { lastWrite = 0; mark(); }); }
    // used in the last 5 minutes but nothing sent to the server: tell it this person is still here
    if (now - last < 5 * 60 * 1000 && now - lastPing > 5 * 60 * 1000) {
      lastPing = now;
      try { await realFetch('../auth/api/me.php'); } catch (e) { /* 401 already sends them to the login */ }
    }
  };
  setInterval(tick, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
}

/** This month's monthly invoices draft themselves: once a day, when a person who drafts invoices opens any system. Another person still approves. */
async function autoMonthly() {
  if (app.offline || !app.can('cfo.billing.manage')) return;
  const key = `erp.autoMonthly.${app.me.Uid1}`; const day = new Date().toDateString();
  try {
    if (localStorage.getItem(key) === day) return;
    const r = await postTo('cfo', 'billing', 'auto_monthly');
    localStorage.setItem(key, day);
    if (r.created?.length) { toast(r.message); if (app.system === 'cfo') route(); }
  } catch (e) { /* nothing is lost: it runs again on the next page, and CFO 02 > MONTHLY RUN does the same by hand */ }
}

function visibleModules() { return app.modules.filter((m) => !m.perm || app.canAny(m.perm)); }

function renderShell(cfg) {
  const periods = []; const d = new Date(); d.setDate(1);
  for (let i = 0; i < 18; i++) { periods.push(periodOf(d)); d.setMonth(d.getMonth() - 1); }
  const periodSel = h('select', { class: 'period', 'aria-label': 'Period' }, periods.map((p) => h('option', { value: p }, p)));
  periodSel.value = app.period;
  periodSel.addEventListener('change', () => { app.period = periodSel.value; route(); });
  const nav = h('nav', { class: 'nav', 'aria-label': 'Modules' });
  const navToggle = h('button', { class: 'ghost sm nav-toggle', 'aria-label': 'Menu', style: { color: 'var(--paper)' }, on: { click: () => nav.classList.toggle('open') } }, '☰');
  const staff = !['CLIENT', 'PARTNER'].includes(app.me.Utype1);
  const top = h('header', { class: 'topbar' },
    navToggle,
    h('img', { class: 'logo', src: '../shared/kam-team-lockup-reversed.png', alt: 'KAM TEAM' }),
    h('span', { class: 'sys' }, h('span', { class: 'dot' }, '● '), app.offline ? `${app.system.toUpperCase()} // OFFLINE` : app.label),
    app.offline ? h('span', { class: 'offline-flag' }, 'SAMPLE DATA') : null,
    h('span', { class: 'spacer' }),
    app.offline ? previewSwitcher() : null,
    app.offline ? null : systemSwitcher(),
    cfg.hidePeriod ? null : periodSel,
    helpButton(),
    staff && !app.offline ? signBell() : null,
    h('span', { class: 'who', title: 'Signed in' }, `${app.me.Unamefull1 || ''}${app.me.title ? ' · ' + app.me.title : ' · ' + (app.me.Utype1 || '')}`),
    staff ? h('button', { class: 'sm btn-sec', on: { click: reportSecurity } }, 'REPORT SECURITY INCIDENT →') : null,
    h('button', { class: 'sm btn-ghost ghost', on: { click: logout } }, 'LOG OUT →'));
  const main = h('main', { class: 'main', id: 'main', tabindex: '-1' });
  for (const m of visibleModules()) nav.append(h('a', { href: `#/${m.id}`, dataset: { id: m.id }, title: m.label }, navIcon(m.label), h('span', { class: 'n' }, m.code), h('span', {}, m.label)));
  document.body.replaceChildren(h('a', { href: '#main', class: 'sr-only' }, 'Skip to content'), top, nav, main);
}

/**
 * Staff bell: what clients do in the portal. A client signed a contract, or opened a proposal, a task, a report,
 * a product link or a file (only staff ever see this). Checks every 20 seconds while the tab is open (Vercel has
 * no live socket), at once when the tab comes back. The count is what this person has not opened yet (kept in
 * this browser). Signatures show to every staff account; the rest only to people who can open that system.
 */
const BELL_EVERY = 20000;
function signBell() {
  const seenKey = `erp.bellSeen.${app.me.Uid1}`;
  const systems = app.me.systems || [];
  let items = []; let newest = 0; let first = true;
  const badge = h('span', { class: 'bell-n', hidden: true });
  const btn = h('button', { class: 'sm btn-ghost ghost bell', type: 'button', title: 'Client activity', 'aria-label': 'Client activity', on: { click: openList } }, '🔔', badge);
  const seen = () => Number(localStorage.getItem(seenKey) || 0);
  const paint = () => {
    const n = items.filter((x) => x.id > seen()).length;
    badge.hidden = !n; badge.textContent = n > 9 ? '9+' : String(n);
    btn.setAttribute('aria-label', n ? `Client activity, ${n} new` : 'Client activity');
  };
  const canOpen = (x) => systems.includes(x.sys);
  const goTo = (x) => { if (!canOpen(x)) return; if (app.system === x.sys) location.hash = x.hash; else location.href = `../${x.sys}/${x.hash}`; };
  const line = (x) => x.kind === 'sign'
    ? `CLIENT SIGNED // ${x.Company1} // ${x.No1}${x.name ? ' // ' + x.name : ''}`
    : `SEEN BY CLIENT // ${x.Company1} // ${String(x.what).toUpperCase()}`;
  async function check() {
    if (document.hidden) return;
    try {
      const all = await get('common', 'client_activity', newest ? { after: newest } : {}, { background: true });
      if (all.length) newest = Math.max(newest, ...all.map((x) => x.id));
      const fresh = all.filter((x) => x.kind === 'sign' || canOpen(x));
      if (fresh.length) {
        items = [...fresh, ...items].slice(0, 40);
        if (!first) for (const x of fresh.slice(0, 3)) notice(line(x), canOpen(x) ? 'OPEN →' : null, () => goTo(x));
      }
      first = false; paint();
    } catch (e) { /* signed out or offline: try again next time */ }
  }
  function openList() {
    if (newest) localStorage.setItem(seenKey, String(newest));
    const body = items.length
      ? h('div', { class: 'stack' }, items.map((x) => h('div', { class: 'note' },
          h('div', { class: 'mono small muted' }, `${fmt.dt(x.at)} · ${x.kind === 'sign' ? `${x.No1} · ${x.Status1 === 'Signed' ? 'MARKED SIGNED' : 'TO MARK SIGNED'}` : 'SEEN BY CLIENT // ONLY KAM SEES THIS'}`),
          h('div', { class: 'row' }, x.kind === 'sign'
            ? h('span', {}, h('b', {}, x.Company1), ` signed${x.name ? ' by ' + x.name : ''}${x.title ? ', ' + x.title : ''}.`)
            : h('span', {}, h('b', {}, x.Company1), ` (${x.who || 'client'}) ${x.what}.`), h('span', { class: 'spacer' }),
            canOpen(x) ? h('button', { class: 'sm' + (x.kind === 'sign' && x.Status1 !== 'Signed' ? ' primary' : ''), on: { click: () => { m.close(); goTo(x); } } }, 'OPEN →') : null))))
      : h('div', { class: 'empty' }, 'NO CLIENT ACTIVITY IN THE LAST 30 DAYS');
    const m = modal({ title: 'CLIENT ACTIVITY // LAST 30 DAYS', body });
    paint();
  }
  check(); setInterval(check, BELL_EVERY);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  return btn;
}

const SYSTEM_LABELS = { ceo: 'CEO DASHBOARD', cgo: 'CGO // GROWTH', coo: 'COO // DELIVERY', cfo: 'CFO // FINANCE', chro: 'CHRO // PEOPLE', cto: 'CTO // SYSTEMS', portal: 'CLIENT PORTAL' };

/** Jump to another system this user can open (from /auth/api/me.php "systems"); hidden with only one. */
function systemSwitcher() {
  const systems = (app.me.systems || []).filter((s) => SYSTEM_LABELS[s]);
  if (systems.length < 2) return null;
  const sel = h('select', { 'aria-label': 'Switch system' }, systems.map((s) => h('option', { value: s }, SYSTEM_LABELS[s])));
  sel.value = systems.includes(app.system) ? app.system : systems[0];
  sel.addEventListener('change', () => { location.href = `../${sel.value}/`; });
  return sel;
}

function previewSwitcher() {
  const roles = app.db._preview?.roles || {};
  const sel = h('select', { 'aria-label': 'Preview as role' }, Object.keys(roles).map((r) => h('option', { value: r }, `PREVIEW AS ${r}`)));
  sel.value = app.me.previewRole;
  sel.addEventListener('change', () => { sessionStorage.setItem('erp.previewAs.' + app.system, sel.value); location.reload(); });
  return sel;
}

export async function route() {
  const main = document.getElementById('main'); if (!main) return;
  const [, id, ...rest] = (location.hash || '#/').split('/');
  const mods = visibleModules();
  const m = mods.find((x) => x.id === id) || mods[0];
  document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.id === m?.id));
  document.querySelector('.nav')?.classList.remove('open');
  if (!m) { clear(main, h('div', { class: 'empty' }, 'NO MODULES FOR YOUR ROLE // ASK IT FOR ACCESS')); return; }
  app.current = m;
  clear(main, h('div', { class: 'muted mono' }, 'LOADING…'));
  try { const el = h('div', { class: 'stack' }); await m.render(el, rest.map(decodeURIComponent)); clear(main, el); }
  catch (e) { clear(main, errorBox(e)); }
  helpAfterRoute();
}
export function rerender() { route(); }
/** Redraws the open page with new data without the LOADING text and without moving the page. Nothing happens if the person moved on. */
export async function refresh() {
  const main = document.getElementById('main'); const m = app.current; const hash = location.hash;
  if (!main || !m) return;
  const el = h('div', { class: 'stack' });
  try { await m.render(el, hash.split('/').slice(2).map(decodeURIComponent)); } catch (e) { return; }
  if (location.hash !== hash || app.current !== m) return;
  const y = window.scrollY; clear(main, el); window.scrollTo(0, y);
}

async function logout() {
  if (app.offline) { toast('OFFLINE PREVIEW // NOTHING TO LOG OUT', 'warn'); return; }
  try { await post('../../auth/api/logout', 'logout'); } catch (e) { /* ignore */ }
  location.href = '../auth/';
}

/** KT-IT-005: anyone who suspects an incident reports it to the CTO at once. */
export async function reportSecurity(ref) {
  const r = await formModal({
    title: 'REPORT SECURITY INCIDENT', submitLabel: 'SEND TO CTO NOW →',
    intro: 'Report what you saw. Do not investigate, delete or hide anything. This goes straight to the CTO (security never climbs the escalation ladder).',
    fields: [
      { name: 'What1', label: 'What happened', type: 'textarea', required: true, hint: 'Never paste passwords or keys here' },
      { name: 'When1', label: 'When', type: 'datetime-local', required: true, value: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) },
      { name: 'Affected1', label: 'Systems or clients affected', type: 'text' },
      { name: 'Personal1', label: 'Personal data involved?', type: 'select', required: true, options: ['Yes', 'No', 'Unknown'], value: 'Unknown' },
    ],
    onSubmit: (v) => post('common', 'security_report', { ...v, ref: typeof ref === 'string' ? ref : undefined }),
  });
  if (r) modal({ title: 'REPORT SENT', body: h('div', { class: 'banner red', role: 'alert' }, 'CALL OR MESSAGE THE CTO NOW // DO NOT INVESTIGATE OR DELETE ANYTHING') });
}

// ---------------- generic offline handlers (shared tables) ----------------
export function mockList(rows, params = {}, { search = [], filters = {}, map, sortable = {} } = {}) {
  let r = [...(rows || [])];
  if (params.q && search.length) { const q = String(params.q).toLowerCase(); r = r.filter((x) => search.some((c) => String(x[c] ?? '').toLowerCase().includes(q))); }
  for (const [p, col] of Object.entries(filters)) if (params[p]) r = r.filter((x) => String(x[col]) === String(params[p]));
  if (map) r = r.map(map);
  if (params.sort) { const desc = params.sort.startsWith('-'); const k = sortable[params.sort.replace('-', '')] || params.sort.replace('-', ''); r.sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * (desc ? -1 : 1)); }
  const page = Number(params.page || 1); const per = 25;
  return { rows: r.slice((page - 1) * per, page * per), total: r.length, page, per };
}
export function userName(db, uid) { const u = (db.users_tb1 || []).find((x) => x.Uid1 === Number(uid)); return u ? u.Unamefull1 : null; }

function commonOffline() {
  const byRef = (t, ref) => (app.db[t] || []).filter((x) => x.Ref1 === ref);
  return {
    'common.notes': (db, p) => byRef('notes_tb1', p.ref).map((n) => ({ ...n, Author: userName(db, n.Uid1) })).reverse(),
    'common.files': (db, p) => byRef('files_tb1', p.ref).map((n) => ({ ...n, Author: userName(db, n.Uid1) })),
    'common.history': (db, p) => byRef('audit_tb1', p.ref).map((n) => ({ ...n, Actor: userName(db, n.Uid1) })).reverse(),
    'common.tasks': (db, p) => byRef('tasks_tb1', p.ref).map((t) => ({ ...t, FromName: userName(db, t.Uid1), AssignName: userName(db, t.AssignUid1) })),
    'common.queue': (db) => (db.tasks_tb1 || []).filter((t) => t.Status1 === 'Open' && ((t.ToSys1 === app.system && (t.AssignUid1 === app.me.Uid1 || t.AssignType1 === app.me.Utype1 || t.AssignType1 === app.me.title)) || t.AssignUid1 === app.me.Uid1))
      .map((t) => ({ ...t, FromName: userName(db, t.Uid1), AssignName: userName(db, t.AssignUid1) })).sort((a, b) => String(a.Due1 || '9').localeCompare(String(b.Due1 || '9'))),
    'common.users': (db, p) => (db.users_tb1 || []).filter((u) => !['CLIENT', 'PARTNER'].includes(u.Utype1) && u.Ustats1 === 'Active' && (!p.role || u.Utype1 === p.role))
      .map((u) => { const e = (db.chro_employees_tb1 || []).find((x) => x.AccountUid1 === u.Uid1); return { Uid1: u.Uid1, Unamefull1: u.Unamefull1, Utype1: u.Utype1, Title1: e?.Title1, Division1: e?.Division1 }; }),
    'common.settings': (db, p) => (db.settings_tb1 || []).filter((s) => s.Key1.startsWith(p.prefix || app.system + '.')),
    'common.note_add': (db, p) => { (db.notes_tb1 ||= []).push({ NOTid1: Date.now(), Uid1: app.me.Uid1, Ref1: p.ref, Type1: p.Type1, Body1: p.Body1, Due1: p.Due1 || null, Visible1: p.Visible1 || 0, NOTdate1: new Date().toISOString().slice(0, 19).replace('T', ' ') }); return {}; },
    'common.security_report': () => ({ message: 'CALL OR MESSAGE THE CTO NOW // DO NOT INVESTIGATE OR DELETE ANYTHING' }),
    'common.security_reports': () => {
      const ago = (h) => new Date(Date.now() - h * 3600e3 + 8 * 3600e3).toISOString().slice(0, 19).replace('T', ' ');
      return { system: app.system, scope: 'department', rows: [
        { TSKid1: 9003, Title1: 'SECURITY REPORT: Sample // a strange login alert on my work email', Status1: 'Open', Due1: ago(-1), TSKdate1: ago(0), Done1: null, FromName: 'Sample staff', mine: false, incident: null, reply: null, inc: null, stage: 'Received' },
        { TSKid1: 9002, Title1: 'SECURITY REPORT: Sample // company laptop left in a taxi', Status1: 'Done', Due1: ago(47), TSKdate1: ago(48), Done1: ago(47.5), FromName: 'You', mine: true, incident: 'INC-SAMPLE-002', reply: null, inc: { Severity1: 'High', Type1: 'Lost Device', Status1: 'Contained', Contained1: ago(40), Resolved1: null }, stage: 'Contained' },
        { TSKid1: 9001, Title1: 'SECURITY REPORT: Sample // email asking me to re-enter my password', Status1: 'Done', Due1: ago(119), TSKdate1: ago(120), Done1: ago(119.5), FromName: 'Sample staff', mine: false, incident: null, reply: 'Thanks! It was phishing and was blocked; nothing was exposed. Delete it if you see it again.', inc: null, stage: 'No incident' },
      ] };
    },
    'kpi.history': (db) => {
      const t = `${app.system}_tb1`; const pk = `${app.system.toUpperCase()}id1`; const latest = {};
      for (const r of db[t] || []) if (!latest[r.Period1] || r[pk] > latest[r.Period1][pk]) latest[r.Period1] = r;
      return Object.values(latest).sort((a, b) => b.Period1.localeCompare(a.Period1));
    },
    'kpi.targets': (db, p) => (db.targets_tb1 || []).filter((t) => t.Pillar1 === app.system && t.Period1 === p.period),
    'kpi.commentary': (db) => (db.commentary_tb1 || []).filter((c) => c.Pillar1 === app.system).map((c) => ({ ...c, Author: userName(db, c.Uid1) })).reverse(),
    'kpi.compute': (db, p) => {
      const t = `${app.system}_tb1`; const row = (db[t] || []).filter((r) => r.Period1 === p.period).pop() || (db[t] || []).slice(-1)[0] || {};
      return { values: row, details: { note: 'OFFLINE PREVIEW // VALUES COPIED FROM THE LATEST SAMPLE ROW' } };
    },
  };
}
