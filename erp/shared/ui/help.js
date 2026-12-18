// ============================================================================
// KAM ERP Guided Help: a "? HELP" button in the top bar opens a side panel that walks
// the user through the current tab step by step. Each step can point at a real button
// or tab on the page (outlined and scrolled into view). Opens by itself the first time
// a user visits a tab (per browser; can be switched off). Keys: "?" opens, Esc closes.
// Content: help-content.js. Stores only UI preferences in localStorage, no personal data.
// ============================================================================
import { h, plain } from './ui.js';
import { HELP } from './help-content.js';

let app = null;
let drawer = null;
let stepIx = 0;
let showAll = false;
let lit = null;

const PREF = 'erp.help.auto';
const autoOn = () => localStorage.getItem(PREF) !== 'off';
const seenKey = () => `erp.help.seen.${app.me?.Uid1 || app.me?.previewRole || 'x'}.${app.system}.${app.current?.id}`;
const guide = () => (app.current ? HELP[`${app.system}.${app.current.id}`] : null);

/** Called once by core.js with the shared app object. */
export function initHelp(a) {
  app = a;
  document.addEventListener('keydown', (e) => {
    const modalOpen = !!document.querySelector('.modal');
    if (e.key === 'Escape' && drawer && !modalOpen) { closeHelp(); return; }
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
    if (e.key === '?' && !typing && !modalOpen) { e.preventDefault(); drawer ? closeHelp() : openHelp(); }
  });
}

/** The top-bar button. */
export function helpButton() {
  return h('button', { class: 'sm btn-ghost ghost help-btn', title: 'Guided help for this tab (?)', 'aria-haspopup': 'dialog', on: { click: () => (drawer ? closeHelp() : openHelp()) } }, 'HELP');
}

/** core.js calls this after every tab render: refreshes an open panel, or opens it on a first visit. */
export function helpAfterRoute() {
  unlight();
  if (drawer) { stepIx = 0; showAll = false; renderDrawer(); return; }
  if (autoOn() && guide() && !localStorage.getItem(seenKey())) openHelp();
}

export function openHelp() {
  stepIx = 0; showAll = false;
  if (!drawer) {
    drawer = h('aside', { class: 'help-drawer', role: 'dialog', 'aria-modal': 'false', 'aria-label': 'Guided help' });
    document.body.append(drawer);
    document.body.classList.add('help-open');
  }
  renderDrawer();
  drawer.querySelector('.help-close')?.focus();
}

export function closeHelp() {
  unlight();
  drawer?.remove(); drawer = null;
  document.body.classList.remove('help-open');
  document.querySelector('.help-btn')?.focus();
}

function renderDrawer() {
  if (!drawer) return;
  const g = guide(); const m = app.current;
  if (g && m) localStorage.setItem(seenKey(), '1');
  const head = h('div', { class: 'help-head' },
    h('div', {}, h('div', { class: 'mono help-kicker' }, `GUIDED HELP // ${app.system.toUpperCase()}${m ? ' · ' + m.code : ''}`), h('h2', {}, m ? m.label : 'Help')),
    h('button', { class: 'sm ghost help-close', 'aria-label': 'Close help', on: { click: closeHelp } }, '✕'));
  if (!g) {
    drawer.replaceChildren(head, h('div', { class: 'help-body' }, h('p', {}, 'There is no guide for this tab yet. Ask your department head, or see the staff onboarding guide.')));
    return;
  }
  const steps = g.steps || [];
  stepIx = Math.min(stepIx, Math.max(steps.length - 1, 0));
  const body = h('div', { class: 'help-body' },
    h('p', { class: 'help-purpose' }, g.purpose),
    g.who ? h('p', { class: 'help-who' }, h('span', { class: 'mono' }, 'WHO USES IT  '), g.who) : null);

  if (steps.length) {
    if (showAll) {
      body.append(h('ol', { class: 'help-all' }, steps.map((s, i) => h('li', {},
        h('strong', {}, s.t), h('div', {}, s.d),
        s.find ? h('button', { class: 'sm ghost', on: { click: () => { stepIx = i; showAll = false; renderDrawer(); } } }, 'SHOW ME →') : null))));
    } else {
      const s = steps[stepIx];
      const found = s.find ? light(s.find) : null;
      if (!s.find) unlight();
      body.append(h('div', { class: 'help-step', 'aria-live': 'polite' },
        h('div', { class: 'mono help-count' }, `STEP ${stepIx + 1} OF ${steps.length}`),
        h('div', { class: 'help-dots', 'aria-hidden': 'true' }, steps.map((_, i) => h('span', { class: i === stepIx ? 'on' : i < stepIx ? 'done' : '' }))),
        h('h3', {}, s.t),
        h('p', {}, s.d),
        s.find ? h('div', { class: 'help-where ' + (found ? 'ok' : 'miss') }, found
          ? `▸ Outlined on the page: ${s.find}`
          : `▸ "${s.find}" is not on screen right now. It may be inside a record or another sub-tab, or not part of your role.`) : null),
        h('div', { class: 'help-nav' },
          h('button', { class: 'sm ghost', disabled: stepIx === 0, on: { click: () => { stepIx--; renderDrawer(); } } }, '← BACK'),
          stepIx < steps.length - 1
            ? h('button', { class: 'sm', on: { click: () => { stepIx++; renderDrawer(); } } }, 'NEXT →')
            : h('button', { class: 'sm', on: { click: closeHelp } }, 'DONE')));
    }
    body.append(h('button', { class: 'linkish mono', on: { click: () => { showAll = !showAll; if (showAll) unlight(); renderDrawer(); } } }, showAll ? 'STEP BY STEP' : 'SHOW ALL STEPS'));
  }
  if (g.rules?.length) body.append(h('div', { class: 'help-rules' }, h('div', { class: 'mono' }, 'RULES TO REMEMBER'), h('ul', {}, g.rules.map((r) => h('li', {}, r)))));

  const auto = h('input', { type: 'checkbox', id: 'help-auto' }); auto.checked = autoOn();
  auto.addEventListener('change', () => localStorage.setItem(PREF, auto.checked ? 'on' : 'off'));
  const foot = h('div', { class: 'help-foot' },
    h('label', { for: 'help-auto', class: 'help-auto' }, auto, ' OPEN THE GUIDE ON TABS I HAVEN\'T SEEN'),
    h('div', { class: 'muted' }, 'Press ? to open or close this guide.'));
  drawer.replaceChildren(head, body, foot);
}

// ------------------------------------------------------------ pointing at the page
function light(label) {
  unlight();
  const el = findOnPage(label);
  if (!el) return null;
  el.classList.add('help-hl'); lit = el;
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  return el;
}
function unlight() { lit?.classList.remove('help-hl'); lit = null; }

function findOnPage(label) {
  const main = document.getElementById('main'); if (!main) return null;
  const want = plain(label).toUpperCase(); // the screen shows words without // and → (ui.js plain)
  const visible = (el) => el.offsetParent !== null || el.getClientRects().length > 0;
  const text = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim().toUpperCase();
  // 1) buttons, tabs and links whose label starts with it; 2) any leaf heading/caption that does.
  const strong = [...main.querySelectorAll('button, [role="tab"], a, .btn')].find((el) => visible(el) && text(el).startsWith(want));
  if (strong) return strong;
  return [...main.querySelectorAll('h2, h3, h4, .caption, .card-title, label, th, legend, .code, div, span')]
    .find((el) => el.children.length === 0 && visible(el) && text(el).startsWith(want)) || null;
}
