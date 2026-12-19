// ============================================================================
// KAM ERP Guided Help: the HELP button in the top bar opens a window in the middle of the screen (same look as the
// sign-in card) that explains, in short lines, how each function of the open page works.
//   1. LIST   what this page is for + one picture card per function. Click one to read about it.
//   2. DETAIL three pictures (where to go, what to look for, what it does), then one short sentence per line. SHOW ME closes the window and outlines the real button.
//   0. WELCOME the very first time in a system: what it is for and its pages as pictures (help-content.js INTRO).
// Opens by itself the first time a person visits a page. The checkbox at the bottom of every screen switches that off,
// for that person only (kept in this browser). Keys: "?" opens, Esc closes.
// Content: help-content.js. Stores only UI preferences in localStorage, no personal data.
// ============================================================================
import { h, plain, trapFocus } from './ui.js';
import { HELP, WORDS, INTRO } from './help-content.js';
import { icon, navIcon, stepIcon } from './icons.js';

let app = null;
let win = null;       // { box, scrim, back } while the window is open
const WELCOME = -2, LIST = -1;
let stepIx = LIST;    // WELCOME, LIST or the number of a function
let lastPage = '';
let lit = null;       // the outlined button
let pointer = null;   // the small bar shown while a button is outlined

// Kept per person, so two people on one computer each have their own choice. v2: the picture guide (December 2026) shows
// once to everyone, also to people who had seen the old side panel.
const mine = (what) => `erp.help.v2.${what}.${app.me?.Uid1 || app.me?.previewRole || 'x'}`;
const read = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const keep = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked: nothing is remembered */ } };
const autoOn = () => read(mine('auto')) !== 'off';
const seenKey = () => `${mine('seen')}.${app.system}.${app.current?.id}`;
const introKey = () => `${mine('intro')}.${app.system}`;
const guide = () => (app.current ? HELP[`${app.system}.${app.current.id}`] : null);

/** Called once by core.js with the shared app object. */
export function initHelp(a) {
  if (app) return; // the keys below are added once
  app = a;
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pointer && !win) { unlight(); return; }
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
    if (e.key === '?' && !typing && !document.querySelector('.modal')) { e.preventDefault(); win ? closeHelp() : openHelp(); }
  });
}

/** The top-bar button. */
export function helpButton() {
  return h('button', { class: 'sm btn-ghost ghost help-btn', title: 'How this page works (?)', 'aria-haspopup': 'dialog', on: { click: () => openHelp() } }, 'HELP');
}

/** core.js calls this after every page: the welcome or the page guide opens on a first visit, unless a record or form is already on top. */
export function helpAfterRoute() {
  unlight();
  const page = `${app.system}.${app.current?.id}`; const same = page === lastPage; lastPage = page;
  if (win) { if (!same) { stepIx = LIST; render(); } return; } // the same page drawn again does not interrupt reading
  if (!autoOn() || document.querySelector('.modal, .drawer')) return;
  if (INTRO[app.system] && !read(introKey())) openHelp(WELCOME);
  else if (guide() && !read(seenKey())) openHelp();
}

export function openHelp(ix = LIST) {
  unlight();
  stepIx = ix;
  if (!win) {
    const scrim = h('div', { class: 'scrim help-scrim', on: { click: closeHelp } });
    const box = h('div', { class: 'help-modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'help-title' });
    win = { box, scrim, back: document.activeElement };
    document.body.append(scrim, box);
    trapFocus(box, closeHelp);
  }
  render();
}

export function closeHelp() {
  if (!win) return;
  const { box, scrim, back } = win;
  win = null;
  scrim.remove(); box.remove();
  (back?.isConnected && back !== document.body ? back : document.querySelector('.help-btn'))?.focus();
}

function go(ix) { stepIx = ix; render(); }

function render() {
  if (!win) return;
  const g = guide(); const m = app.current; const steps = g?.steps || [];
  if (stepIx === WELCOME && !INTRO[app.system]) stepIx = LIST;
  if (stepIx >= steps.length) stepIx = LIST;
  if (stepIx === WELCOME) keep(introKey(), '1'); else if (g && m) keep(seenKey(), '1');
  const brand = h('div', { class: 'help-brand' },
    h('img', { src: '../shared/kam-team-lockup-reversed.png', alt: 'KAM TEAM' }), h('span', {}, stepIx === WELCOME ? 'WELCOME' : 'HOW THIS PAGE WORKS'),
    h('button', { class: 'ghost x-btn', type: 'button', 'aria-label': 'Close help', title: 'Close', on: { click: closeHelp } }, '✕'));
  const [body, buttons] = stepIx === WELCOME ? welcomeView(INTRO[app.system], m) : !g ? noGuide(m) : stepIx === LIST ? listView(g, m, steps) : detailView(steps);
  win.box.replaceChildren(brand, body, h('div', { class: 'help-foot' }, buttons, autoBox()));
  win.box.querySelector('#help-title')?.focus(); // screen readers read the new title; Tab goes on from here
}

/** "Open this by itself…": on every screen of the window, so anyone can untick it at any moment. */
function autoBox() {
  const off = h('p', { class: 'help-off', role: 'status' });
  const box = h('input', { type: 'checkbox', id: 'help-auto' }); box.checked = autoOn();
  const say = () => { off.textContent = box.checked ? '' : 'OK, it will not open by itself again. Press HELP at the top whenever you need it.'; off.hidden = box.checked; };
  box.addEventListener('change', () => { keep(mine('auto'), box.checked ? 'on' : 'off'); say(); });
  say();
  return [h('label', { for: 'help-auto', class: 'help-auto' }, box, h('span', {}, 'Open this by itself the first time I visit a page')), off];
}

const title = (text) => h('h2', { id: 'help-title', tabindex: '-1' }, text);

function noGuide(m) {
  return [h('div', { class: 'help-body' }, title(m ? m.label : 'Help'), h('p', { class: 'help-purpose' }, 'There is no guide for this page yet. Ask your department head.')),
    h('button', { class: 'primary', type: 'button', on: { click: closeHelp } }, 'CLOSE')];
}

// ---------------- 0. the welcome ----------------
function welcomeView(intro, m) {
  const name = String(app.me?.Unamefull1 || '').trim().split(/\s+/)[0];
  const pages = app.modules.filter((x) => !x.perm || app.canAny(x.perm)); // only the pages this person has
  const open = (x) => { // the window stays open; once the page is there, helpAfterRoute shows its guide
    if (x.id === app.current?.id) go(LIST); else if (app.openPage) app.openPage(x.id); else location.hash = '#/' + x.id;
  };
  return [h('div', { class: 'help-body help-hello' }, title(`Welcome${name ? ', ' + name : ''}!`),
    h('p', { class: 'help-purpose' }, intro.what),
    h('ul', { class: 'help-how' }, intro.start.map((x) => h('li', {}, x))),
    h('h3', {}, 'Your pages'), h('p', { class: 'help-hint' }, 'Click a picture to open that page and see how it works.'),
    h('div', { class: 'help-list' }, pages.map((x) => h('button', { type: 'button', class: 'help-item', on: { click: () => open(x) } },
      h('span', { class: 'help-pic' }, navIcon(x.label)), h('span', { class: 'help-t' }, x.label), intro.pages?.[x.id] ? h('span', { class: 'help-d' }, intro.pages[x.id]) : null)))),
  h('div', { class: 'help-nav' }, h('button', { type: 'button', on: { click: closeHelp } }, 'SKIP'),
    h('button', { class: 'primary', type: 'button', on: { click: () => go(LIST) } }, `SHOW ME ${m?.label || 'THE FIRST PAGE'}`))];
}

// ---------------- 1. the list of functions ----------------
function listView(g, m, steps) {
  const words = wordsIn(g);
  const body = h('div', { class: 'help-body' }, title(m.label),
    h('p', { class: 'help-purpose' }, noNumbers(g.purpose)),
    steps.length ? h('h3', {}, 'What you can do here') : null,
    steps.length ? h('p', { class: 'help-hint' }, 'Click a picture to see how it works.') : null,
    h('div', { class: 'help-list' }, steps.map((s, i) => h('button', { type: 'button', class: 'help-item', on: { click: () => go(i) } },
      h('span', { class: 'help-pic' }, stepIcon(s.t, s.find), h('span', { class: 'help-n' }, i + 1)), h('span', { class: 'help-t' }, s.t)))),
    g.rules?.length ? more('Good to remember', h('ul', {}, g.rules.map((r) => h('li', {}, rich(r))))) : null,
    words.length ? more('Words to know', h('dl', {}, words.map(([w, d]) => [h('dt', {}, w), h('dd', {}, d)]))) : null,
    g.who ? more('Who uses this page', h('p', {}, g.who)) : null);
  if (INTRO[app.system]) body.append(h('button', { class: 'linkish', type: 'button', on: { click: () => go(WELCOME) } }, 'Show the welcome again'));
  return [body, h('button', { class: 'primary', type: 'button', on: { click: () => (steps.length ? go(0) : closeHelp()) } }, steps.length ? 'START THE TOUR' : 'CLOSE')];
}
const more = (label, content) => h('details', { class: 'help-more' }, h('summary', {}, label), content);

// ---------------- 2. one function ----------------
function detailView(steps) {
  const s = steps[stepIx]; const last = stepIx === steps.length - 1;
  const found = s.find ? findOnPage(s) : null;
  const body = h('div', { class: 'help-body' },
    h('button', { class: 'linkish', type: 'button', on: { click: () => go(LIST) } }, '‹ All functions'),
    h('div', { class: 'help-count' }, `${stepIx + 1} of ${steps.length}`),
    h('div', { class: 'help-dots', 'aria-hidden': 'true' }, steps.map((_, i) => h('span', { class: i === stepIx ? 'on' : i < stepIx ? 'done' : '' }))),
    title(s.t),
    pictures(s),
    h('ul', { class: 'help-how' }, sentences(s.d).map((line) => h('li', {}, rich(line)))),
    !s.find ? null : found
      ? h('button', { class: 'help-show', type: 'button', on: { click: () => showMe(s) } }, 'SHOW ME ON THE PAGE')
      : h('p', { class: 'help-miss' }, icon('eye'), h('span', {}, 'You cannot see ', h('b', { class: 'help-key' }, s.find), ' right now. Open a record or another tab first. If it is still not there, it is not part of your role.')));
  return [body, h('div', { class: 'help-nav' },
    h('button', { type: 'button', on: { click: () => go(stepIx - 1) } }, 'BACK'),
    h('button', { class: 'primary', type: 'button', 'data-noicon': '1', on: { click: () => (last ? closeHelp() : go(stepIx + 1)) } }, last ? 'DONE' : 'NEXT'))];
}

/**
 * The function as a short row of pictures, drawn here (not screenshots), so they never go out of date and never show
 * real data: the menu with this page marked > the button or tab to look for, with a hand on it > what it is about.
 */
function pictures(s) {
  const m = app.current;
  const frame = (n, words, ...pic) => h('li', { class: 'help-frame' }, h('div', { class: 'help-shot', 'aria-hidden': 'true' }, pic), h('div', { class: 'help-cap' }, h('span', { class: 'help-n' }, n), h('span', {}, words)));
  const line = (w) => h('i', { style: { width: w } });
  const list = [
    (n) => frame(n, ['Go to ', h('b', {}, m.label)], h('div', { class: 'shot-nav' }, line('60%'), h('b', {}, navIcon(m.label), h('span', {}, m.label)), line('75%'), line('50%')), h('div', { class: 'shot-page' }, line('55%'), line('90%'), line('80%'))),
    s.find ? (n) => frame(n, ['Look for ', h('b', {}, s.find)], h('div', { class: 'shot-page' }, line('55%'), line('90%'), h('b', { class: 'shot-btn' }, s.find, hand()), line('70%'))) : null,
    (n) => frame(n, h('b', {}, s.t), h('div', { class: 'shot-big' }, stepIcon(s.t, s.find))),
  ].filter(Boolean);
  return h('ol', { class: 'help-frames', style: { gridTemplateColumns: `repeat(${list.length}, 1fr)` } }, list.map((f, i) => f(i + 1)));
}
/** The mouse pointer on the pictured button. */
function hand() {
  const ns = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'shot-hand');
  const p = document.createElementNS(ns, 'path'); p.setAttribute('d', 'M4 2l15 11-7 1 4 7-3 1.500-4-7-5 5z'); svg.append(p);
  return svg;
}

/** The menu shows pictures, not numbers: "02 REVIEWS" in a guide reads "REVIEWS". */
const noNumbers = (t) => String(t || '').replace(/\b(0\d|1[0-4])B? (?:\/\/ )?(?=[A-Z]{2})/g, '');

/** One sentence per line: short lines are easier to follow than a paragraph. */
function sentences(text) { return String(text).split(/(?<=[.!?])\s+(?=[A-Z0-9"])/).filter(Boolean); }

/** A button name written as "SAVE →" is shown like a small button, so it is clear what to press. */
function rich(raw) {
  const text = noNumbers(raw);
  const out = []; let at = 0;
  for (const x of String(text).matchAll(/([A-Z][A-Z0-9 &:()'’/+-]*[A-Z0-9)])\s*→(?!\s+[A-Z]{2})/g)) {
    out.push(text.slice(at, x.index), h('b', { class: 'help-key' }, x[1])); at = x.index + x[0].length;
  }
  out.push(text.slice(at));
  return out.filter(Boolean);
}

/** The short forms this guide really uses, with a plain explanation. */
function wordsIn(g) {
  const all = [g.purpose, g.who, ...(g.steps || []).flatMap((s) => [s.t, s.d]), ...(g.rules || [])].join(' ');
  return Object.entries(WORDS).filter(([w]) => new RegExp(`\\b${w}s?\\b`).test(all));
}

// ------------------------------------------------------------ pointing at the page
function showMe(s) {
  const ix = stepIx; const el = findOnPage(s);
  if (!el) { render(); return; }
  closeHelp(); unlight();
  el.classList.add('help-hl'); lit = el;
  el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const back = h('button', { class: 'sm primary', type: 'button', on: { click: () => openHelp(ix) } }, 'BACK TO THE GUIDE');
  pointer = h('div', { class: 'help-pointer', role: 'status' }, h('span', {}, 'Look for the orange outline: ', h('b', {}, s.t)), back,
    h('button', { class: 'ghost x-btn', type: 'button', 'aria-label': 'Close', title: 'Close', on: { click: unlight } }, '✕'));
  document.body.append(pointer); back.focus({ preventScroll: true });
}
function unlight() { lit?.classList.remove('help-hl'); lit = null; pointer?.remove(); pointer = null; }

/** find = the start of a label on the page; sel = a CSS selector instead (CEO dashboard). */
function findOnPage({ find, sel }) {
  if (sel) return document.querySelector(sel);
  const want = plain(find).toUpperCase(); // the screen shows words without // and → (ui.js plain)
  const visible = (el) => el.offsetParent !== null || el.getClientRects().length > 0;
  const text = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim().toUpperCase();
  // an open record covers the page, so look there instead
  const root = [...document.querySelectorAll('.drawer')].pop() || document.getElementById('main');
  if (!root) return null;
  // 1) buttons, tabs and links whose label starts with it; 2) any leaf heading/caption that does.
  return [...root.querySelectorAll('button, [role="tab"], a, .btn')].find((el) => visible(el) && text(el).startsWith(want))
    || [...root.querySelectorAll('h2, h3, h4, .caption, .card-title, label, th, legend, .code, div, span')]
      .find((el) => el.children.length === 0 && visible(el) && text(el).startsWith(want)) || null;
}
