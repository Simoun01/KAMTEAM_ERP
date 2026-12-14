// Sign-in page of the dashboard on Vercel (talks to /api/auth).
const box = document.getElementById('step');
const open = () => { location.href = '/'; };

async function call(body) {
  let j;
  try {
    const r = await fetch('/api/auth', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
    j = await r.json();
  } catch { throw new Error('NO CONNECTION // TRY AGAIN'); }
  if (!j.ok) throw new Error(j.error);
  return j.data;
}

/** Draws one step; html is fixed text from this file only. */
function step(html, submit) {
  box.innerHTML = `<form>${html}<div class="err" role="alert"></div></form>`;
  const form = box.firstChild;
  const err = form.querySelector('.err');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button');
    err.textContent = ''; btn.disabled = true;
    try { await submit(Object.fromEntries(new FormData(form))); } catch (x) { err.textContent = x.message; }
    btn.disabled = false;
  });
  form.querySelector('input')?.focus();
  return err;
}

const signIn = () => step(`<h1>Sign in</h1>
  <label for="u">USERNAME</label><input id="u" name="username" autocomplete="username" autocapitalize="none" required maxlength="50">
  <label for="p">PASSWORD</label><input id="p" name="password" type="password" autocomplete="current-password" required maxlength="256">
  <button>SIGN IN →</button>`, async (f) => {
  const r = await call({ action: 'login', ...f });
  if (r.next === 'change') newPassword(); else open();
});

const newPassword = () => step(`<h1>Choose your own password</h1>
  <p>At least 14 characters. Three or four random words work well.</p>
  <label for="n">NEW PASSWORD</label><input id="n" name="new" type="password" autocomplete="new-password" required maxlength="128">
  <label for="r">TYPE IT AGAIN</label><input id="r" name="again" type="password" autocomplete="new-password" required maxlength="128">
  <button>SAVE PASSWORD →</button>`, async (f) => {
  if (f.new !== f.again) throw new Error('THE TWO PASSWORDS ARE NOT THE SAME');
  await call({ action: 'change', new: f.new });
  open();
});

function signedIn(name) {
  step(`<h1>You are signed in</h1><p id="who"></p><button>OPEN THE DASHBOARD →</button><button type="button" class="plain">LOG OUT</button>`, open);
  document.getElementById('who').textContent = name;
  box.querySelector('.plain').addEventListener('click', async () => { await call({ action: 'logout' }); signIn(); });
}

try {
  const me = await call();
  if (me) signedIn(me.name); else signIn();
} catch (x) {
  signIn().textContent = x.message;
}
