// KAM ERP login: username + password → MFA code (or first-time setup) → forced change when Umust1 = 1.
import { h, plain } from '../../shared/ui/ui.js';
import { qrSvg } from '../../shared/ui/qr.js';

const step = document.getElementById('step');
let csrf = '';
const SYSTEMS = {
  ceo: ['CEO // EXECUTIVE MANAGEMENT', '../ceo/'], cgo: ['CGO // BUSINESS GROWTH', '../cgo/'], coo: ['COO // SERVICE AND OPERATIONS', '../coo/'], cfo: ['CFO // FINANCE AND COMPLIANCE', '../cfo/'],
  chro: ['CHRO // PEOPLE AND ADMINISTRATION', '../chro/'], cto: ['CTO // TECHNOLOGY AND SYSTEMS', '../cto/'], portal: ['CLIENT PORTAL', '../portal/'],
  partner: ['PARTNER PORTAL', '../partner/'],
};
// Where each user type lands after login (when they hold that system). Everyone can still open
// their other systems from the SYSTEMS menu in each system's top bar, or from /erp/auth/?choose=1.
const HOME = {
  CEO: 'ceo', CGO: 'cgo', COO: 'coo', CFO: 'cfo', CHRO: 'chro', CTO: 'cto',
  FIN: 'cfo', HR: 'chro', SALES: 'cgo', IT: 'cto',
  ACCTMGR: 'coo', PM: 'coo', QA: 'coo', QAENG: 'coo', DIVMGR: 'coo', STAFF: 'coo',
  CLIENT: 'portal', PARTNER: 'partner',
};

async function call(file, action, body, method = 'POST') {
  const opts = method === 'GET' ? { credentials: 'same-origin' } : {
    method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ action, ...body }),
  };
  let res;
  try { res = await fetch(`api/${file}.php?action=${action}`, opts); } catch (e) { throw new Error('CANNOT REACH THE SERVER'); }
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('json')) throw new Error('SERVER NOT AVAILABLE // PHP IS REQUIRED FOR SIGN-IN');
  const j = await res.json();
  // The page sat open until its sign-in session ran out: get a fresh token and send the same thing once more.
  if (!j.ok && res.status === 403 && /^CSRF/.test(j.error || '') && method !== 'GET' && !body._retried) {
    csrf = (await call('login', 'csrf', {}, 'GET')).csrf;
    return call(file, action, { ...body, _retried: true }, method);
  }
  if (!j.ok) throw new Error(j.error || 'FAILED');
  if (j.data && j.data.csrf) csrf = j.data.csrf;
  return j.data;
}

function form(fields, submitLabel, onSubmit, extra = []) {
  const err = h('div', { class: 'err', role: 'alert' });
  const btn = h('button', { class: 'primary', type: 'submit', style: { width: '100%' } }, submitLabel);
  const f = h('form', {}, ...extra, ...fields, err, btn);
  f.addEventListener('submit', async (e) => {
    e.preventDefault(); err.textContent = ''; btn.disabled = true;
    try { await onSubmit(); } catch (ex) { err.textContent = plain(ex.message); } finally { btn.disabled = false; }
  });
  return f;
}
function input(id, label, type = 'text', attrs = {}) {
  const i = h('input', { id, type, required: true, ...attrs });
  if (type !== 'password') return { el: h('div', { class: 'field' }, h('label', { for: id }, label), i), i };
  // Passwords are case-sensitive: let people see what they typed, and warn when Caps Lock is on.
  const eye = h('button', { type: 'button', class: 'sm', 'aria-label': 'Show password', style: { flex: '0 0 auto' }, on: { click: () => {
    const show = i.type === 'password'; i.type = show ? 'text' : 'password'; eye.textContent = show ? 'HIDE' : 'SHOW'; i.focus();
  } } }, 'SHOW');
  const caps = h('div', { class: 'mono small', style: { color: 'var(--red, #c0392b)', marginTop: '4px' }, hidden: true }, 'CAPS LOCK IS ON // PASSWORDS ARE CASE-SENSITIVE');
  const capsCheck = (e) => { if (e.getModifierState) caps.hidden = !e.getModifierState('CapsLock'); };
  i.addEventListener('keydown', capsCheck); i.addEventListener('keyup', capsCheck);
  i.addEventListener('blur', () => { caps.hidden = true; });
  i.style.flex = '1 1 auto';
  return { el: h('div', { class: 'field' }, h('label', { for: id }, label), h('div', { style: { display: 'flex', gap: '6px', alignItems: 'center' } }, i, eye), caps), i };
}

function showLogin() {
  // No automatic capitals or corrections: phones otherwise turn k.manalese into K.manalese.
  const u = input('u', 'Username', 'text', { autocomplete: 'username', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false' });
  const p = input('p', 'Password', 'password', { autocomplete: 'current-password', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false' });
  u.i.addEventListener('input', () => { const s = u.i.selectionStart; u.i.value = u.i.value.toLowerCase(); u.i.setSelectionRange(s, s); });
  const timedOut = new URLSearchParams(location.search).has('timeout');
  // filter(Boolean): the browser's replaceChildren() would print an empty slot as the word "null"
  step.replaceChildren(...[h('h2', {}, 'Sign in'),
    timedOut ? h('div', { class: 'banner', role: 'status', style: { marginBottom: '12px' } }, 'SIGNED OUT AFTER 30 MINUTES WITHOUT USE // SIGN IN AGAIN') : null,
    form([u.el, p.el], 'SIGN IN →', async () => {
    try {
      const r = await call('login', 'login', { username: u.i.value.trim().toLowerCase(), password: p.i.value });
      next(r.next);
    } catch (ex) {
      // A browser on another computer often fills in an old saved password: empty the box so it is typed fresh.
      if (/INCORRECT/.test(ex.message)) {
        p.i.value = ''; p.i.focus();
        throw new Error(ex.message + ' // TYPE THE PASSWORD YOURSELF (A SAVED ONE MAY BE OLD) AND CHECK CAPS LOCK');
      }
      throw ex;
    }
  }), h('p', { class: 'small muted', style: { marginTop: '14px' } }, 'Want to refer businesses to KAM? ', h('a', { href: '../partner/apply.html' }, 'Become a Growth Partner →'))].filter(Boolean));
  u.i.focus();
}

async function showMfa() {
  const c = input('c', '6-digit code from your authenticator app', 'text', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, pattern: '[0-9]{6}' });
  step.replaceChildren(h('h2', {}, 'Verify it is you'), form([c.el], 'VERIFY →', async () => next((await call('mfa', 'verify', { code: c.i.value })).next)));
  c.i.focus();
}

async function showMfaSetup() {
  const s = await call('mfa', 'setup', {}, 'GET');
  const c = input('c', 'Enter the 6-digit code it shows', 'text', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6 });
  step.replaceChildren(h('h2', {}, 'Set up MFA'),
    h('p', { class: 'small' }, 'MFA is required for every staff account. Open a free authenticator app (Google Authenticator, Microsoft Authenticator, Authy…), tap + and "Scan a QR code", and scan this code. SMS is never used.'),
    h('div', { class: 'qr' }, qrSvg(s.uri, { label: 'MFA setup QR code' })),
    h('p', { class: 'small' }, 'Cannot scan? Choose "Enter a setup key" instead and type this key. Account: your username. Type: time-based.'),
    h('div', { class: 'secret', 'aria-label': 'Setup key' }, s.secret),
    h('details', { class: 'small', style: { margin: '8px 0 14px' } }, h('summary', { class: 'mono' }, 'SETUP LINK (FOR APPS THAT ACCEPT otpauth://)'), h('code', { style: { overflowWrap: 'anywhere' } }, s.uri)),
    form([c.el], 'TURN ON MFA →', async () => next((await call('mfa', 'verify', { code: c.i.value })).next)));
  c.i.focus();
}

function strength(pw) {
  let s = Math.min(pw.length / 20, 1) * 60;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s += 10; if (/\d/.test(pw)) s += 10; if (/[^A-Za-z0-9]/.test(pw)) s += 10; if (/\s/.test(pw)) s += 10;
  return Math.min(100, s);
}
function showChange() {
  const p1 = input('n1', 'New password (at least 14 characters)', 'password', { autocomplete: 'new-password', minlength: 14, maxlength: 128, autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false' });
  const p2 = input('n2', 'Repeat new password', 'password', { autocomplete: 'new-password', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false' });
  const bar = h('span'); const meterTxt = h('div', { class: 'mono small muted' }, 'STRENGTH: —');
  p1.i.addEventListener('input', () => { const s = strength(p1.i.value); bar.style.width = s + '%'; meterTxt.textContent = 'STRENGTH: ' + (p1.i.value.length < 14 ? 'TOO SHORT' : s >= 80 ? 'STRONG' : s >= 60 ? 'GOOD' : 'WEAK'); });
  const gen = h('button', { type: 'button', class: 'sm', on: { click: async () => {
    const r = await call('password', 'suggest', {}, 'GET'); p1.i.type = 'text'; p1.i.value = r.passphrase; p2.i.value = r.passphrase; p1.i.dispatchEvent(new Event('input'));
  } } }, 'SUGGEST A PASSPHRASE →');
  step.replaceChildren(h('h2', {}, 'Choose a new password'),
    h('p', { class: 'small' }, 'Passphrases are welcome (spaces allowed). Use a password you use nowhere else. It never expires; change it at once if it may have been exposed.'),
    form([p1.el, h('div', { class: 'meter' }, bar), meterTxt, h('div', { style: { margin: '8px 0 14px' } }, gen), p2.el], 'SAVE PASSWORD →', async () => {
      if (p1.i.value !== p2.i.value) throw new Error('THE TWO PASSWORDS DO NOT MATCH');
      next((await call('password', 'change', { new: p1.i.value })).next);
    }));
  p1.i.focus();
}

async function done() {
  const params = new URLSearchParams(location.search); const nxt = params.get('next');
  if (nxt && /^\/[A-Za-z0-9_\-\/.#]*$/.test(nxt) && !nxt.startsWith('//') && nxt.includes('/erp/') && !nxt.includes('/auth/')) { location.href = nxt; return; }
  const me = await call('../api/me', '', {}, 'GET').catch(() => null);
  const home = me && HOME[me.Utype1];
  if (me && !params.has('choose')) {
    if (home && me.systems.includes(home)) { location.href = SYSTEMS[home][1]; return; }
    if (me.systems.length === 1) { location.href = SYSTEMS[me.systems[0]][1]; return; }
  }
  step.replaceChildren(h('h2', {}, 'Welcome, ', h('em', { class: 'accent' }, (me?.Unamefull1 || '').split(' ')[0])),
    h('div', { class: 'sys-list' }, (me?.systems || []).map((s) => h('a', { href: SYSTEMS[s][1] }, h('span', {}, SYSTEMS[s][0]), h('span', {}, '→')))),
    h('button', { class: 'sm', on: { click: async () => { await call('logout', 'logout', {}); location.reload(); } } }, 'LOG OUT →'));
}

function next(stage) {
  ({ mfa: showMfa, mfa_setup: showMfaSetup, change: showChange, done }[stage] || showLogin)();
}

(async () => {
  try {
    const me = await fetch('api/me.php', { credentials: 'same-origin' });
    if (me.ok && (me.headers.get('content-type') || '').includes('json')) { const j = await me.json(); if (j.ok) { csrf = j.data.csrf; return done(); } }
    csrf = (await call('login', 'csrf', {}, 'GET')).csrf;
    showLogin();
  } catch (e) {
    step.replaceChildren(h('div', { class: 'banner red' }, e.message));
  }
})();
