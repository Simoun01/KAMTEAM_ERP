// Public Growth Partner application (quick onboarding): the applicant sends their details, their own password and
// a government ID; the CTO or IT staff approve it once in CTO 01 USERS & ACCESS, then the applicant signs in.
// An invite link can carry the sponsor's code: apply.html?ref=KAM-PTR-004
import { h } from '../../shared/ui/ui.js';

const step = document.getElementById('step');
let csrf = '';

async function api(action, body) {
  let res;
  try {
    res = body ? await fetch(`api/apply.php?action=${action}`, { method: 'POST', credentials: 'same-origin', headers: { 'X-CSRF-Token': csrf }, body })
      : await fetch(`api/apply.php?action=${action}`, { credentials: 'same-origin' });
  } catch (e) { throw new Error('CANNOT REACH THE SERVER // TRY AGAIN'); }
  if (!(res.headers.get('content-type') || '').includes('json')) throw new Error('THE APPLICATION FORM NEEDS THE KAM SERVER (PHP) // IT IS NOT AVAILABLE IN THIS PREVIEW');
  const j = await res.json();
  if (!j.ok) throw new Error(j.error || 'FAILED');
  return j.data;
}

function field(name, label, attrs = {}, hint) {
  const i = h('input', { id: name, name, required: true, ...attrs });
  return { i, el: h('div', { class: 'field' }, h('label', { for: name }, label), i, hint ? h('div', { class: 'small muted' }, hint) : null) };
}

function form() {
  const name = field('Name1', 'Full name (as on your ID)', { autocomplete: 'name', maxlength: 150 });
  const email = field('Email1', 'Email', { type: 'email', autocomplete: 'email', maxlength: 100 });
  const phone = field('Phone1', 'Mobile number', { type: 'tel', autocomplete: 'tel', maxlength: 30 });
  // The sponsor box takes only the number: KAM-PTR- is printed in front. ?ref=KAM-PTR-004 (or ?ref=4) fills in 004.
  const refRaw = (new URLSearchParams(location.search).get('ref') || '').toUpperCase();
  const ref = (refRaw.match(/(\d{1,6})\s*$/) || [, ''])[1];
  const sp = h('input', { id: 'Sponsor1', name: 'Sponsor1', inputmode: 'numeric', pattern: '[0-9]{1,6}', maxlength: 6, value: ref, placeholder: '004', autocomplete: 'off',
    'aria-describedby': 'Sponsor1-hint', style: { border: '0', flex: '1', minWidth: '0', background: 'transparent' },
    on: { input: (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); } } });
  const sponsor = { i: sp, el: h('div', { class: 'field' }, h('label', { for: 'Sponsor1' }, 'Sponsor number (optional)'),
    h('div', { class: 'input', style: { display: 'flex', alignItems: 'center', gap: '2px', border: '1px solid var(--stone)', borderRadius: '6px', padding: '0 0 0 10px' } },
      h('span', { class: 'mono', style: { color: 'var(--graphite)' }, 'aria-hidden': 'true' }, 'KAM-PTR-'), sp),
    h('div', { class: 'small muted', id: 'Sponsor1-hint' }, 'Type only the number of the person who invited you, for example 4 for KAM-PTR-004. Leave it empty and you join under KAM TEAM\'s main account.')) };
  const uname = field('Uname1', 'Choose a username', { autocomplete: 'username', maxlength: 50, pattern: '[a-z0-9._\\-]{3,50}' }, '3–50 lowercase letters, digits, dot, dash or underscore.');
  const pw = field('Password1', 'Choose a password', { type: 'password', autocomplete: 'new-password', minlength: 14, maxlength: 128, autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false' }, 'At least 14 characters. A passphrase of 3–4 words works well.');
  const pw2 = field('Password2', 'Type the password again', { type: 'password', autocomplete: 'new-password', minlength: 14, maxlength: 128, autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false' });
  const suggest = h('button', { type: 'button', class: 'sm', on: { click: async () => {
    try {
      const r = await (await fetch('../auth/api/password.php?action=suggest', { credentials: 'same-origin' })).json();
      if (r.ok) { pw.i.type = 'text'; pw.i.value = r.data.passphrase; pw2.i.value = r.data.passphrase; pw.i.focus(); }
    } catch (e) { /* the button is a convenience only */ }
  } } }, 'SUGGEST A PASSPHRASE');
  const file = h('input', { id: 'file', name: 'file', type: 'file', required: true, accept: '.pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg' });
  const terms = h('input', { type: 'checkbox', id: 'Terms1', required: true });
  const consent = h('input', { type: 'checkbox', id: 'Consent1', required: true });
  const hp = h('input', { name: 'Website1', id: 'Website1', tabindex: '-1', autocomplete: 'off' });
  const err = h('div', { class: 'err', role: 'alert' });
  const btn = h('button', { class: 'primary', type: 'submit', style: { width: '100%' } }, 'SEND MY APPLICATION →');

  const f = h('form', { novalidate: false },
    h('h2', {}, 'Become a Growth Partner'),
    h('p', { class: 'small' }, 'Refer businesses to KAM TEAM and earn a commission when they become clients.'),
    h('ol', { class: 'small' },
      h('li', {}, 'Send this form with a photo or scan of your government ID.'),
      h('li', {}, 'KAM IT checks your ID and approves your account, usually within 2 business days.'),
      h('li', {}, 'Sign in with your username. Your free 3-month Basic term starts on approval.')),
    name.el, h('div', { class: 'two' }, email.el, phone.el), sponsor.el,
    h('div', { class: 'two' }, uname.el, h('div', {})), h('div', { class: 'two' }, pw.el, pw2.el), h('div', { style: { marginBottom: '10px' } }, suggest),
    h('div', { class: 'field' }, h('label', { for: 'file' }, 'Government ID (PDF, PNG or JPG, at most 10 MB)'), file,
      h('div', { class: 'small muted' }, 'Passport, driver’s licence, national ID or UMID. The name must match the name above.')),
    h('label', { class: 'check', for: 'Terms1' }, terms, h('span', {}, 'I agree to the Growth Partner Program terms. I will never promise rankings, leads, sales or revenue, and I refer a business only with the owner’s permission.')),
    h('label', { class: 'check', for: 'Consent1' }, consent, h('span', {}, 'I allow KAM TEAM to check my ID to verify who I am before any payout.')),
    h('div', { class: 'hp', 'aria-hidden': 'true' }, h('label', { for: 'Website1' }, 'Website'), hp),
    err, btn,
    h('p', { class: 'small muted', style: { marginTop: '12px' } }, 'Already a partner? ', h('a', { href: '../auth/' }, 'Sign in →')));

  f.addEventListener('submit', async (e) => {
    e.preventDefault(); err.textContent = '';
    if (pw.i.value !== pw2.i.value) { err.textContent = 'THE TWO PASSWORDS DO NOT MATCH'; return; }
    if (!file.files[0]) { err.textContent = 'ATTACH YOUR GOVERNMENT ID'; return; }
    if (file.files[0].size > 10 * 1024 * 1024) { err.textContent = 'THE ID FILE IS LARGER THAN 10 MB'; return; }
    const fd = new FormData();
    fd.set('action', 'apply');
    for (const x of [name, email, phone, sponsor, uname]) fd.set(x.i.name, x.i.value.trim());
    fd.set('Uname1', uname.i.value.trim().toLowerCase());
    fd.set('Password1', pw.i.value);
    fd.set('Terms1', terms.checked ? '1' : '0');
    fd.set('Consent1', consent.checked ? '1' : '0');
    fd.set('Website1', hp.value);
    fd.set('file', file.files[0]);
    btn.disabled = true;
    try {
      const r = await api('apply', fd);
      done(r, uname.i.value.trim().toLowerCase());
    } catch (ex) { err.textContent = ex.message; } finally { btn.disabled = false; }
  });
  step.replaceChildren(f);
  name.i.focus();
}

function done(r, username) {
  step.replaceChildren(
    h('h2', {}, 'Application sent'),
    h('p', {}, 'Thank you. Your Partner ID is ', h('strong', { class: 'mono' }, r.Code1 || '—'), '.'),
    h('ol', { class: 'small' },
      h('li', {}, 'KAM IT checks your ID, usually within 2 business days.'),
      h('li', {}, 'Then sign in with your username ', h('strong', { class: 'mono' }, username), ' and the password you chose.'),
      h('li', {}, 'Start with 06 Educational: the KAM Partner Playbook.')),
    h('p', { class: 'small muted' }, 'If you sign in before the check is done, the page tells you that your application is still being checked.'),
    h('a', { class: 'btn primary', href: '../auth/' }, 'GO TO SIGN IN →'));
}

(async () => {
  try { csrf = (await api('csrf')).csrf; form(); } catch (e) {
    step.replaceChildren(h('h2', {}, 'Become a Growth Partner'), h('p', { class: 'err' }, e.message));
  }
})();
