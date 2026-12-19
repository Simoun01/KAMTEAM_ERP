// Client portal news: the bell, the messages and the automatic refresh. The page asks api/updates.php every 15 seconds while it is
// open and visible (every minute in the background, only when desktop messages are on). A page that would show something different
// redraws itself, except while the client is typing, signing or has a window open: then it waits.
import { h, notice } from '../../shared/ui/ui.js';
import { app, refresh, rerender } from '../../shared/ui/core.js';

const VISIBLE_MS = 15000; const HIDDEN_MS = 60000;
let news = []; let stamps = null; let known = null; let stale = false; let stopped = false; let timer = 0; let running = false; let panel = null;
let bell; const baseTitle = document.title;

const store = () => `erp.portal.read.${app.me.Uid1}`;
const readKeys = () => { try { return new Set(JSON.parse(localStorage.getItem(store()) || '[]')); } catch { return new Set(); } };
const saveRead = (set) => { try { localStorage.setItem(store(), JSON.stringify([...set].slice(-300))); } catch { /* private window: the bell still works, it only forgets */ } };
const unread = () => { const r = readKeys(); return news.filter((n) => !r.has(n.key)); };
const desktop = () => 'Notification' in window && Notification.permission === 'granted';

/** Typing, signing or an open window: never redraw under the client's hands. */
function busy() {
  if (document.querySelector('.modal, .drawer, .sig-box, .help-modal, .help-pointer')) return true;
  return [...document.querySelectorAll('#main input:not([type=checkbox]):not([type=radio]), #main textarea')].some((x) => x === document.activeElement || x.value !== x.defaultValue);
}
const moduleId = () => app.current?.id;

function open(n) {
  const r = readKeys(); r.add(n.key); saveRead(r); closePanel(); draw();
  if (location.hash === n.page) rerender(); else location.hash = n.page;
}

function draw() {
  const count = unread().length;
  bell.replaceChildren('🔔 ', h('span', { class: 'bell-word' }, 'NEWS'), count ? h('span', { class: 'bell-n' }, String(count)) : '');
  bell.setAttribute('aria-label', count ? `${count} new message(s)` : 'No new messages');
  document.title = (count ? `(${count}) ` : '') + baseTitle;
  const todo = { overview: news.filter((n) => n.todo).length };
  for (const n of news) if (n.todo) { const m = n.page.split('/')[1]; todo[m] = (todo[m] || 0) + 1; }
  document.querySelectorAll('.nav a').forEach((a) => {
    a.querySelector('.nav-n')?.remove();
    if (todo[a.dataset.id]) a.append(h('span', { class: 'nav-n', title: 'Waiting for you' }, String(todo[a.dataset.id])));
  });
  if (panel) panel.replaceChildren(...panelBody());
}

function panelBody() {
  const r = readKeys();
  const can = 'Notification' in window && Notification.permission === 'default';
  return [
    h('div', { class: 'row' }, h('strong', { style: { flex: 1 } }, 'NEWS'),
      unread().length ? h('button', { class: 'sm', on: { click: () => { saveRead(new Set([...r, ...news.map((n) => n.key)])); draw(); } } }, 'MARK ALL READ') : null, h('button', { class: 'sm ghost', 'aria-label': 'Close news', on: { click: closePanel } }, '✕')),
    news.length ? h('div', {}, news.map((n) => h('button', { class: 'bell-item' + (r.has(n.key) ? '' : ' new'), type: 'button', on: { click: () => open(n) } }, h('span', {}, n.text), h('span', { class: 'mono small muted' }, (n.at || '').slice(0, 10) + (n.todo ? ' · WAITING FOR YOU' : '')))))
      : h('p', { class: 'small muted' }, 'Nothing new. Proposals, reviews, reports, invoices and replies show up here by themselves.'),
    can ? h('button', { class: 'sm', on: { click: async () => { await Notification.requestPermission(); draw(); schedule(); } } }, 'ALSO SHOW MESSAGES ON MY DESKTOP →') : null,
  ].filter(Boolean);
}
function closePanel() { panel?.remove(); panel = null; bell?.setAttribute('aria-expanded', 'false'); }
function togglePanel() {
  if (panel) { closePanel(); return; }
  panel = h('div', { class: 'bell-panel', role: 'dialog', 'aria-label': 'News' }, panelBody());
  document.body.append(panel); bell.setAttribute('aria-expanded', 'true');
}

function announce(fresh) {
  for (const n of fresh.slice(0, 3)) {
    notice(n.text, 'OPEN →', () => open(n));
    if (document.hidden && desktop()) { try { const d = new Notification('KAM TEAM', { body: n.text, tag: n.key, icon: '../shared/kam-team-mark.png' }); d.onclick = () => { window.focus(); open(n); d.close(); }; } catch { /* some phones allow this only for installed apps */ } }
  }
  if (fresh.length > 3) notice(`${fresh.length - 3} MORE // SEE NEWS AT THE TOP`);
}

async function check() {
  if (stopped || running) return;
  running = true;
  try {
    const res = await fetch('api/updates.php?action=list', { credentials: 'same-origin' });
    if (res.status === 401) { stopped = true; if (!busy()) rerender(); return; } // signed out after the idle time: the page sends them to the login
    const j = await res.json();
    if (!j.ok) return;
    news = j.data.news;
    const fresh = known ? news.filter((n) => !known.has(n.key)) : [];
    known = new Set([...(known || []), ...news.map((n) => n.key)]);
    const id = moduleId();
    if (stamps && id && stamps[id] !== j.data.stamps[id]) stale = true;
    stamps = j.data.stamps;
    if (stale && !busy()) { stale = false; await refresh(); }
    draw(); if (fresh.length) announce(fresh);
  } catch { /* offline for a moment: the next check tries again */ } finally { running = false; }
}

function schedule() {
  clearTimeout(timer);
  if (stopped || (document.hidden && !desktop())) return;
  timer = setTimeout(async () => { await check(); schedule(); }, document.hidden ? HIDDEN_MS : VISIBLE_MS);
}

export function startUpdates() {
  bell = h('button', { class: 'sm btn-ghost ghost bell', type: 'button', 'aria-expanded': 'false', on: { click: togglePanel } });
  document.querySelector('.topbar .spacer').after(bell); draw();
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && panel) closePanel(); });
  document.addEventListener('click', (e) => { if (panel && !panel.contains(e.target) && !bell.contains(e.target) && e.target.isConnected) closePanel(); });
  if (app.offline) return;
  window.addEventListener('hashchange', () => { stale = false; }); // a new page is read fresh
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); schedule(); });
  check().then(schedule);
}
