// CTO 01 // USERS & ACCESS (KT-IT-003): users, permission editor with SoD checks, joiners / movers / leavers SLAs,
// revoke checklist. Activation of CHRO-created users is blocked until a signed IT Acknowledgment is on file.
import { h, fmt, chip, card, kv, pageHead, tabset, dataTable, simpleTable, drawer, formModal, modal, toast, countdown, empty, checklist, put } from '../../shared/ui/ui.js';
import { app, get, post, rerender, download } from '../../shared/ui/core.js';
import { recordPanels, showClientLogin } from '../../shared/ui/panels.js';
import { act, withReason, yn } from './lib.js';

const ROLES = ['CEO', 'CGO', 'COO', 'CFO', 'CHRO', 'CTO', 'DIVMGR', 'PM', 'ACCTMGR', 'IT', 'STAFF', 'PARTNER', 'CLIENT'];
const EXTERNAL = ['CLIENT', 'PARTNER']; // portal-only accounts: MFA optional, no IT acknowledgment

export async function users(el, params) {
  const manage = app.can('cto.users.manage');
  el.append(pageHead('CTO // 01 // USERS & ACCESS', 'Users &', 'access', [
    manage ? h('button', { class: 'primary', on: { click: createUser } }, 'CREATE USER →') : null]));
  const sub = params[0];
  el.append(tabset([
    { id: 'users', label: 'USERS', render: usersTab },
    app.canAny(['cto.users.manage', 'cto.access.manage']) ? { id: 'tasks', label: 'JOINERS / MOVERS / LEAVERS', render: tasksTab } : null,
    { id: 'catalog', label: 'PERMISSION CATALOG', render: catalogTab },
  ], sub === 'tasks' ? 'tasks' : 'users'));
  if (sub && /^\d+$/.test(sub)) openUser(Number(sub));
}

function usersTab(el) {
  el.append(dataTable({
    columns: [
      { key: 'Unamefull1', label: 'NAME', sort: 'name' }, { key: 'Uname1', label: 'USERNAME', mono: true },
      { key: 'Utype1', label: 'ROLE', sort: 'role' }, { key: 'Title1', label: 'POSITION' },
      { label: 'STATUS', sort: 'status', render: (u) => chip(u.Ustats1) },
      { label: 'MFA', render: (u) => (EXTERNAL.includes(u.Utype1) ? '—' : h('span', { class: 'chip ' + (Number(u.mfa) ? 'g' : 'r') }, Number(u.mfa) ? '● ON' : '■ OFF')) },
      { label: 'FLAGS', render: (u) => [Number(u.locked) ? h('span', { class: 'chip r' }, '■ LOCKED') : null, (u.sod || []).length ? h('span', { class: 'chip r', title: u.sod.map((s) => s.label).join('; ') }, '■ SOD') : null, Number(u.Umust1) ? h('span', { class: 'chip grey' }, 'TEMP PASSWORD') : null] },
      { label: 'LAST LOGIN', sort: 'last', render: (u) => fmt.dt(u.Ulast1) },
    ],
    filters: [
      { name: 'role', label: 'ROLE', options: ROLES }, { name: 'status', label: 'STATUS', options: ['Pending', 'Active', 'Suspended', 'Disabled'] },
      { name: 'flag', label: 'FLAG', options: [{ value: 'nomfa', label: 'NO MFA' }, { value: 'locked', label: 'LOCKED' }, { value: 'sod', label: 'SOD CONFLICT' }] },
    ],
    load: (p) => get('users', 'list', p), onRow: (u) => openUser(u.Uid1),
  }));
}

async function createUser() {
  const cat = await get('users', 'catalog');
  const r = await formModal({
    title: 'CREATE USER', submitLabel: 'CREATE USER →',
    intro: 'Staff users normally come from CHRO (Pending until IT activates them). Permissions = role defaults + the position preset. A temporary password is shown once.',
    fields: [
      { name: 'Unamefull1', label: 'Full name', required: true }, { name: 'Uname1', label: 'Username', required: true },
      { name: 'Utype1', label: 'Role', type: 'select', required: true, options: cat.roles },
      { name: 'Title1', label: 'Position (preset)', type: 'select', options: Object.keys(cat.presets) },
      { name: 'Uemail1', label: 'Work email', type: 'email' }, { name: 'Ulocation1', label: 'Location' },
    ],
    onSubmit: (v) => post('users', 'create', v),
  });
  if (r && r.tempPassword) {
    modal({ title: 'TEMPORARY PASSWORD // SHOWN ONCE', body: h('div', { class: 'stack' },
      h('div', { class: 'mono', style: { fontSize: '20px', background: 'var(--sand)', padding: '12px', borderRadius: '6px', textAlign: 'center' } }, r.tempPassword),
      h('div', { class: 'banner warn' }, r.note)) });
    rerender();
  }
}

async function openUser(id) {
  const u = await get('users', 'get', { id });
  const manage = app.can('cto.users.manage');
  const self = u.Uid1 === app.me.Uid1;
  const can = manage && !self;
  const ref = 'users_tb1:' + u.Uid1;
  const actions = can ? [
    u.Ustats1 === 'Pending' ? h('button', { class: 'sm primary', on: { click: () => withReason(`ACTIVATE // ${u.Unamefull1}`, 'users', 'activate', { id }, { text: u.itAck ? 'IT Acknowledgment is on file.' : 'BLOCKED: no signed IT Acknowledgment in files.', confirmLabel: 'ACTIVATE →', msg: 'ACTIVATED' }) } }, 'ACTIVATE →') : null,
    u.Ustats1 === 'Active' ? h('button', { class: 'sm', on: { click: () => withReason(`SUSPEND // ${u.Unamefull1}`, 'users', 'suspend', { id }, { danger: true, confirmLabel: 'SUSPEND →', msg: 'SUSPENDED // SESSIONS ENDED' }) } }, 'SUSPEND →') : null,
    ['Suspended', 'Disabled'].includes(u.Ustats1) ? h('button', { class: 'sm', on: { click: () => withReason(`REACTIVATE // ${u.Unamefull1}`, 'users', 'reactivate', { id }, { confirmLabel: 'REACTIVATE →', msg: 'REACTIVATED' }) } }, 'REACTIVATE →') : null,
    u.Ustats1 !== 'Disabled' ? h('button', { class: 'sm danger', on: { click: () => withReason(`DISABLE // ${u.Unamefull1}`, 'users', 'disable', { id }, { danger: true, confirmLabel: 'DISABLE →', msg: 'DISABLED' }) } }, 'DISABLE →') : null,
    h('button', { class: 'sm', on: { click: () => changeRole(u) } }, 'CHANGE ROLE →'),
    h('button', { class: 'sm', on: { click: () => editPerms(u) } }, 'PERMISSIONS →'),
    h('button', { class: 'sm', on: { click: () => withReason(`LOG OUT EVERYWHERE // ${u.Unamefull1}`, 'users', 'logout_everywhere', { id }, { text: 'Ends every session now (lost device, leaver, incident).', confirmLabel: 'LOG OUT EVERYWHERE →', msg: 'ALL SESSIONS ENDED' }) } }, 'LOG OUT EVERYWHERE →'),
    Number(u.locked) ? h('button', { class: 'sm', on: { click: () => withReason(`UNLOCK // ${u.Unamefull1}`, 'users', 'unlock', { id }, { label: 'How the identity was confirmed', msg: 'UNLOCKED' }) } }, 'UNLOCK →') : null,
    !EXTERNAL.includes(u.Utype1) ? h('button', { class: 'sm', on: { click: () => resetMfa(u) } }, 'RESET MFA →') : null,
    h('button', { class: 'sm', on: { click: () => resetPassword(u) } }, 'RESET PASSWORD →'),
    h('button', { class: 'sm danger', on: { click: () => withReason(`MARK PASSWORD EXPOSED // ${u.Unamefull1}`, 'users', 'mark_exposed', { id }, { danger: true, text: 'Forces a password change at next login and ends every session.', confirmLabel: 'MARK EXPOSED →', msg: 'MARKED EXPOSED' }) } }, 'MARK EXPOSED →'),
  ] : self && manage && (app.me.roles || [app.me.Utype1]).includes('CTO') ? [
    h('button', { class: 'sm primary', on: { click: () => editPerms(u, true) } }, 'EDIT MY ACCESS →'),
    h('div', { class: 'banner' }, 'THIS IS YOUR OWN ACCOUNT // YOU CAN EDIT YOUR PERMISSIONS. ANOTHER ADMIN MUST CHANGE YOUR ROLE, STATUS OR MFA.'),
  ] : [self ? h('div', { class: 'banner warn' }, 'THIS IS YOUR OWN ACCOUNT // ANOTHER ADMIN MUST CHANGE IT') : null];
  drawer({
    title: u.Unamefull1, subtitle: `UID ${u.Uid1} · ${u.Uname1} · ${u.Utype1}${u.Title1 ? ' · ' + u.Title1 : ''}`, actions,
    tabs: [
      { id: 'sum', label: 'SUMMARY', render: (x) => put(x, (u.extraPositions || []).length ? h('div', { class: 'banner' }, 'ADDITIONAL POSITIONS (HR + CTO): ' + u.extraPositions.map((p) => `${p.title}${p.until ? ' until ' + p.until : ''}${p.active ? '' : ' (EXPIRED)'}`).join(' · ')) : null, (u.sod || []).length ? h('div', { class: 'banner red' }, `SEPARATION OF DUTIES: ${u.sod.map((s) => s.label).join('; ')}${u.sodException ? ' // APPROVED EXCEPTION ON FILE' : ' // NO APPROVED EXCEPTION'}`) : null,
        kv([['STATUS', chip(u.Ustats1)], ['EMPLOYEE STATUS', u.EmpStatus1 ? chip(u.EmpStatus1) : '—'], ['DIVISION', u.Division1], ['EMAIL', u.Uemail1], ['LOCATION', u.Ulocation1],
          ['MFA (TOTP)', EXTERNAL.includes(u.Utype1) ? u.Utype1 + ' (OPTIONAL)' : yn(u.mfa)], ['MUST CHANGE PASSWORD', yn(u.Umust1)], ['FAILED LOGINS IN A ROW', u.Ufails1], ['LOCKED UNTIL', fmt.dt(u.Ulock1)],
          ['SESSION VERSION', u.Usess1], ['IT ACKNOWLEDGMENT', u.itAck ? h('span', { class: 'chip g' }, '● ON FILE') : h('span', { class: 'chip r' }, '■ MISSING')], ['LAST LOGIN', fmt.dt(u.Ulast1)], ['CREATED', fmt.dt(u.Udate1)]]),
        card('PERMISSIONS', h('div', { class: 'mono small' }, (u.perms || []).join(' · ') || '—'))) },
      { id: 'access', label: 'ACCESS REGISTER', render: (x) => x.append(simpleTable([{ key: 'Target', label: 'SYSTEM / ASSET' }, { key: 'Level1', label: 'LEVEL' }, { label: 'EXPIRES', render: (a) => a.Expires1 || '—' }, { label: 'STATUS', render: (a) => chip(a.Status1) }], u.access, { empty: 'NO ACCESS ROWS' })) },
      { id: 'logins', label: 'LOGINS', render: (x) => x.append(simpleTable([{ label: 'WHEN', render: (l) => fmt.dt(l.AUDdate1) }, { key: 'Action1', label: 'EVENT' }, { key: 'Ip1', label: 'IP', mono: true }], u.logins, { empty: 'NO LOGINS YET' })) },
      app.can('cto.audit.view') ? { id: 'reveals', label: 'VAULT REVEALS', render: (x) => x.append(simpleTable([{ label: 'WHEN', render: (l) => fmt.dt(l.AUDdate1) }, { key: 'Action1', label: 'EVENT' }, { key: 'Ref1', label: 'SECRET', mono: true }], u.reveals, { empty: 'NO REVEALS' })) } : null,
      { id: 'rec', label: 'NOTES / FILES / HISTORY', render: (x) => x.append(recordPanels(ref, { canEdit: manage, defaultKind: 'IT Acknowledgment' })) },
    ],
  });
}

async function changeRole(u) {
  const r = await formModal({ title: `CHANGE ROLE // ${u.Unamefull1}`, submitLabel: 'CHANGE ROLE →', intro: 'Permissions are reset to the new role defaults + the position preset. Old access is removed (mover SLA: 2 working days).',
    fields: [{ name: 'Utype1', label: 'New role', type: 'select', required: true, options: ROLES, value: u.Utype1 }, { name: 'Note1', label: 'Reason', type: 'textarea', required: true }],
    onSubmit: (v) => post('users', 'role_set', { id: u.Uid1, ...v }) });
  if (r) { toast('ROLE CHANGED'); rerender(); }
}

/** Same list as OWN_ACCESS_KEEP in api/users.php: the CTO cannot lock themselves out. */
const OWN_KEEP = ['cto.users.view', 'cto.users.manage'];

async function editPerms(u, own = false) {
  const cat = await get('users', 'catalog');
  const have = new Set(u.perms || []);
  const boxes = {};
  const warn = h('div', { 'aria-live': 'polite' });
  const check = () => {
    const sel = Object.entries(boxes).filter(([, b]) => b.checked).map(([k]) => k);
    const hits = cat.sod.filter(([a, b, , solo, whole]) => sel.includes(a) && sel.includes(b) && !(solo && sel.includes('cgo.oneperson')) && !(whole && sel.includes(whole)));
    warn.replaceChildren(...hits.map(([, , label]) => h('div', { class: 'banner red' }, `SEPARATION OF DUTIES: ${label} // NEEDS AN APPROVED POLICY EXCEPTION (Ref users_tb1:${u.Uid1})`)));
  };
  const groups = {};
  for (const p of cat.catalog) (groups[p.key.split('.')[0]] ||= []).push(p);
  const body = h('div', { class: 'stack' }, h('p', { class: 'small muted' }, 'Least privilege: grant only what the position needs. Defaults for this role are pre-marked ◆.'),
    own ? h('div', { class: 'banner warn' }, 'YOU ARE EDITING YOUR OWN ACCESS // THE CHANGE AND YOUR REASON GO TO THE AUDIT LOG. VIEW AND MANAGE USERS STAY ON SO YOU CANNOT LOCK YOURSELF OUT. YOUR OTHER DEVICES ARE SIGNED OUT.') : null, warn,
    ...Object.entries(groups).map(([sys, list]) => card(sys.toUpperCase(), h('div', { class: 'grid g2' }, list.map((p) => {
      const b = h('input', { type: 'checkbox' }); b.checked = have.has(p.key); if (own && OWN_KEEP.includes(p.key)) { b.checked = true; b.disabled = true; } boxes[p.key] = b; b.addEventListener('change', check);
      return h('label', { class: 'check small' }, b, h('span', {}, `${p.label} `, h('span', { class: 'mono muted' }, p.key), (cat.defaults[u.Utype1] || []).includes(p.key) ? ' ◆' : ''));
    })))));
  const note = h('textarea', { rows: 2, 'aria-label': 'Reason' });
  const m = modal({ title: `PERMISSIONS // ${u.Unamefull1}`, wide: true, body: h('div', {}, body, h('div', { class: 'field' }, h('label', {}, 'Reason *'), note)),
    footer: [h('button', { on: { click: () => m.close() } }, 'CANCEL'), h('button', { class: 'primary', on: { click: async () => {
      if (!note.value.trim()) { toast('A REASON IS REQUIRED', 'err'); return; }
      const perms = Object.entries(boxes).filter(([, b]) => b.checked).map(([k]) => k);
      const r = await act('users', 'perms_set', { id: u.Uid1, perms, Note1: note.value.trim() }, 'PERMISSIONS SAVED');
      if (r) { m.close(); if (own) setTimeout(() => location.reload(), 900); } // menus follow the new access
    } } }, 'SAVE PERMISSIONS →')] });
  check();
}

async function resetMfa(u) {
  const r = await formModal({ title: `RESET MFA // ${u.Unamefull1}`, submitLabel: 'RESET MFA →', intro: 'Confirm the person\'s identity first (video call or in person). They enrol a new authenticator at next login. Never SMS.',
    fields: [{ name: 'Note1', label: 'How the identity was confirmed', type: 'textarea', required: true }, { name: 'mfa', label: 'YOUR authenticator code', required: true, autocomplete: 'one-time-code' }],
    onSubmit: (v) => post('users', 'mfa_reset', { id: u.Uid1, ...v }) });
  if (r) { toast('MFA RESET // SESSIONS ENDED'); rerender(); }
}

async function resetPassword(u) {
  const r = await formModal({ title: `RESET PASSWORD // ${u.Unamefull1}`, submitLabel: 'RESET →', fields: [{ name: 'Note1', label: 'Reason / how the identity was confirmed', type: 'textarea', required: true }],
    onSubmit: (v) => post('users', 'reset_password', { id: u.Uid1, ...v }) });
  if (r && r.tempPassword) modal({ title: 'TEMPORARY PASSWORD // SHOWN ONCE', body: h('div', { class: 'stack' }, h('div', { class: 'mono', style: { fontSize: '20px', background: 'var(--sand)', padding: '12px', textAlign: 'center' } }, r.tempPassword), h('div', { class: 'banner warn' }, 'GIVE IT BY PHONE OR IN PERSON, NEVER IN CHAT')) });
}

async function tasksTab(el) {
  const rows = await get('users', 'access_tasks');
  el.append(h('p', { class: 'small muted' }, 'SLAs: new hire ready on day one · role change 2 working days · extra access 1 working day (expiry required) · planned exit by end of the last day · sudden exit within 1 hour.'));
  el.append(rows.length ? simpleTable([
    { label: 'TASK', render: (t) => h('span', { class: 'chip ink' }, t.Type1) }, { key: 'Title1', label: 'WHAT' }, { key: 'FromName', label: 'FROM' },
    { label: 'SLA', render: (t) => t.sla || '—' }, { label: 'DUE', render: (t) => (t.Status1 === 'Open' ? countdown(t.Due1) : fmt.dt(t.Done1)) }, { label: 'STATUS', render: (t) => chip(t.Status1) },
  ], rows, { onRow: (t) => (t.Type1 === 'ACCESS_REVOKE' ? revokeDrawer(t) : t.position ? positionDrawer(t) : grantDrawer(t)) }) : empty());
}

/** ADD / REMOVE POSITION requested by HR (CHRO 01 Employees > POSITIONS). */
function positionDrawer(t) {
  const p = t.position; const add = p.op === 'add';
  const can = t.Status1 === 'Open' && app.can('cto.users.manage');
  const decide = async (Decision) => {
    const r = await formModal({ title: `${Decision === 'Approve' ? 'APPROVE' : 'REJECT'} // ${add ? 'ADD' : 'REMOVE'} ${p.title}`, submitLabel: Decision === 'Approve' ? 'APPROVE →' : 'REJECT →',
      intro: Decision === 'Approve' ? (add ? 'The position\'s permissions are added now. Separation-of-duties pairs are refused unless an approved policy exception is on file.' : 'Permissions that only this position gave are removed now.') : 'HR sees your reason.',
      fields: [{ name: 'Note1', label: Decision === 'Approve' ? 'Note (what you checked)' : 'Reason', type: 'textarea', required: true }],
      onSubmit: (v) => post('users', 'position_decide', { id: t.TSKid1, Decision, ...v }) });
    if (r) { toast(r.message || 'DONE'); d.close(); rerender(); }
  };
  const d = drawer({ title: `TSK-${t.TSKid1} // ${add ? 'ADD' : 'REMOVE'} POSITION`, subtitle: t.Title1,
    actions: can ? [h('button', { class: 'primary sm', on: { click: () => decide('Approve') } }, 'APPROVE POSITION →'), h('button', { class: 'sm danger', on: { click: () => decide('Reject') } }, 'REJECT →'),
      h('button', { class: 'sm', on: { click: () => openUser(p.uid) } }, 'OPEN USER →')] : [],
    content: h('div', { class: 'stack' }, kv([['REQUEST', `${add ? 'ADD' : 'REMOVE'} ${p.title}`], ['UNTIL', add ? (p.until ? fmt.date(p.until) : 'NO END DATE') : '—'], ['REASON', p.reason], ['FROM (HR)', t.FromName], ['DUE', t.Status1 === 'Open' ? countdown(t.Due1) : fmt.dt(t.Done1)], ['STATUS', chip(t.Status1)]]),
      h('p', { class: 'small muted' }, 'HR assigns, the CTO approves. Check the person needs it, that the end date fits cover during leave, and that it does not let them check their own work. Every change is audited; an end date removes the access automatically.')) });
}

/** Partner portal access (v1.3): create a PARTNER user with the partner's email, then link it here. */
async function linkPartner(t, d) {
  const users = (await get('users', 'list', { role: 'PARTNER', per: 200 })).rows || [];
  const v = await formModal({ title: `LINK PARTNER LOGIN // TSK-${t.TSKid1}`, submitLabel: 'LINK + MARK DONE →',
    intro: 'Create the user first (role PARTNER, login email = the partner email on the CGO record). PARTNER accounts open the Partner portal only and hold partner.access only.',
    fields: [{ name: 'LinkUid1', label: 'PARTNER LOGIN', type: 'select', required: true, options: users.map((u) => ({ value: u.Uid1, label: `${u.Uname1} · ${u.Uemail1 || 'no email'}` })) },
      { name: 'Note1', label: 'What was granted (least privilege)', type: 'textarea', required: true, value: 'PARTNER role, partner.access only, Partner portal.' }],
    onSubmit: (x) => post('users', 'access_done', { id: t.TSKid1, ...x }) });
  if (v) { toast('PARTNER LOGIN LINKED'); d?.close?.(); rerender(); }
}

/** Client portal access: create a CLIENT user with the contact's email, then link it here (the portal finds the client by this link). */
async function linkClient(t, d) {
  const users = (await get('users', 'list', { role: 'CLIENT', per: 200 })).rows || [];
  const v = await formModal({ title: `LINK CLIENT LOGIN // TSK-${t.TSKid1}`, submitLabel: 'LINK + MARK DONE →',
    intro: 'Create the user first (role CLIENT, login email = the contact email on the CGO record). CLIENT accounts open the client portal only.',
    fields: [{ name: 'LinkUid1', label: 'CLIENT LOGIN', type: 'select', required: true, options: users.map((u) => ({ value: u.Uid1, label: `${u.Uname1} · ${u.Uemail1 || 'no email'}` })) },
      { name: 'Note1', label: 'What was granted (least privilege)', type: 'textarea', required: true, value: 'CLIENT role, portal.access only, client portal.' }],
    onSubmit: (x) => post('users', 'access_done', { id: t.TSKid1, ...x }) });
  if (v) { toast('CLIENT LOGIN LINKED'); d?.close?.(); rerender(); }
}

// Growth Partner online application: one decision by the CTO or IT staff (cto.partners.approve).
async function partnerAppDrawer(t) {
  let a;
  try { a = await get('users', 'partner_app', { id: t.TSKid1 }); } catch (e) { return false; }
  if (!a.pending && !(a.login && a.task.Status1 !== 'Open' && /^PARTNER APPLICATION/.test(t.Title1))) return false;
  const p = a.partner;
  const decide = async (Decision1) => {
    const v = await formModal({ title: `${Decision1 === 'Approved' ? 'APPROVE' : 'REJECT'} // ${p.Code1} ${p.Name1}`, submitLabel: Decision1 === 'Approved' ? 'APPROVE →' : 'REJECT →',
      intro: Decision1 === 'Approved' ? 'Unlocks the login, verifies the partner, approves the ID and starts the 3-month Basic term.' : 'The applicant sees this reason when they try to sign in, and may apply again.',
      fields: [{ name: 'Note1', label: Decision1 === 'Approved' ? 'What you checked (optional)' : 'Reason (required)', type: 'textarea', required: Decision1 === 'Rejected', value: Decision1 === 'Approved' ? 'ID checked: name and photo match, document valid.' : '' }],
      onSubmit: (x) => post('users', 'partner_decide', { id: t.TSKid1, Decision1, ...x }) });
    if (v) { toast(v.message || 'DONE'); d.close(); rerender(); }
  };
  const canAct = a.pending && t.Status1 === 'Open' && app.can('cto.partners.approve');
  const d = drawer({ title: `TSK-${t.TSKid1} // PARTNER APPLICATION`, subtitle: `${p.Code1} · ${p.Name1}`,
    actions: [canAct ? h('button', { class: 'primary sm', on: { click: () => decide('Approved') } }, 'APPROVE →') : null,
      canAct ? h('button', { class: 'danger sm', on: { click: () => decide('Rejected') } }, 'REJECT →') : null],
    content: h('div', { class: 'stack' },
      a.pending ? null : h('div', { class: 'banner' }, `DECIDED // PARTNER ${p.Status1} · ID ${p.Kyc1} · LOGIN ${a.login?.Ustats1 || '—'}`),
      kv([['NAME', p.Name1], ['EMAIL', p.Email1], ['PHONE', p.Phone1], ['TYPE', p.Type1], ['SPONSOR', p.sponsor ? `${p.sponsor.Code1} · ${p.sponsor.Name1} (${p.sponsor.Status1})` : 'NONE'],
        ['USERNAME', a.login?.Uname1], ['APPLIED', fmt.dt(p.PTRdate1)], ['DUE', countdown(t.Due1)]]),
      card('GOVERNMENT ID // RESTRICTED (EVERY VIEW IS LOGGED)', a.files.length ? h('div', { class: 'stack' }, a.files.map((f) => h('div', { class: 'row' },
        h('span', { class: 'small' }, `${f.Name1} · ${Math.max(1, Math.round((f.Size1 || 0) / 1024))} KB`), h('button', { class: 'sm', on: { click: () => download('common', f.FILid1) } }, 'VIEW ID →'))))
        : h('p', { class: 'small muted' }, 'NO ID ON FILE')),
      a.lookalikes.length ? card('SAME EMAIL OR PHONE ELSEWHERE // CHECK BEFORE APPROVING', simpleTable([{ key: 'Kind', label: 'WHERE' }, { key: 'Ref', label: 'REF', mono: true }, { key: 'Name', label: 'NAME' }, { label: 'STATUS', render: (x) => chip(x.Status1) }], a.lookalikes)) : null,
      h('p', { class: 'small muted' }, 'Check: the name on the ID matches the application, the photo is clear, the document is valid and not expired. Never download or forward the ID.')) });
  return true;
}

async function grantDrawer(t) {
  if (String(t.Ref1).startsWith('cgo_partners_tb1:') && app.can('cto.partners.approve') && await partnerAppDrawer(t)) return;
  if (String(t.Ref1).startsWith('cgo_partners_tb1:')) {
    const d = drawer({ title: `TSK-${t.TSKid1} // PARTNER PORTAL ACCESS`, subtitle: t.Title1,
      actions: [t.Status1 === 'Open' && app.can('cto.access.manage') ? h('button', { class: 'primary sm', on: { click: () => linkPartner(t, d) } }, 'LINK PARTNER LOGIN →') : null],
      content: h('div', { class: 'stack' }, kv([['FROM', t.FromName], ['REF', t.Ref1], ['DUE', countdown(t.Due1)], ['STATUS', chip(t.Status1)]]), t.Note1 ? h('div', { class: 'note' }, t.Note1) : null,
        h('p', { class: 'small muted' }, '1 // + NEW USER with role PARTNER and the partner email. 2 // Give the temporary password by phone, never in chat. 3 // LINK PARTNER LOGIN → (the email must match the CGO partner record).')) });
    return;
  }
  if (String(t.Ref1).startsWith('cgo_contacts_tb1:')) {
    const d = drawer({ title: `TSK-${t.TSKid1} // CLIENT PORTAL ACCESS`, subtitle: t.Title1,
      actions: t.Status1 === 'Open' && app.can('cto.access.manage') ? [
        app.can('cto.users.manage') ? h('button', { class: 'primary sm', on: { click: async () => {
          try { const r = await post('users', 'client_login', { id: Number(String(t.Ref1).split(':')[1]) }); d.close(); rerender(); showClientLogin(r); } catch (e) { toast(e.message, 'err'); }
        } } }, 'CREATE + LINK LOGIN →') : null,
        h('button', { class: 'sm', on: { click: () => linkClient(t, d) } }, 'LINK AN EXISTING LOGIN →')] : [],
      content: h('div', { class: 'stack' }, kv([['FROM', t.FromName], ['REF', t.Ref1], ['DUE', countdown(t.Due1)], ['STATUS', chip(t.Status1)]]), t.Note1 ? h('div', { class: 'note' }, t.Note1) : null,
        h('p', { class: 'small muted' }, 'CREATE + LINK LOGIN → makes the client login from the contact record and links it in one step. Give the temporary password by phone, never in chat. If the login already exists, use LINK AN EXISTING LOGIN → (same email as the contact).')) });
    return;
  }
  drawer({ title: `TSK-${t.TSKid1} // ACCESS GRANT`, subtitle: t.Title1,
    actions: [t.Status1 === 'Open' && app.can('cto.access.manage') ? h('button', { class: 'primary sm', on: { click: () => withReason(`MARK DONE // TSK-${t.TSKid1}`, 'users', 'access_done', { id: t.TSKid1 }, { label: 'What was granted (least privilege)', confirmLabel: 'MARK DONE →', msg: 'ACCESS TASK DONE' }) } }, 'MARK DONE →') : null,
      h('a', { class: 'btn sm', href: '#/access' }, 'OPEN ACCESS REGISTER →')],
    content: h('div', { class: 'stack' }, kv([['FROM', t.FromName], ['REF', t.Ref1], ['DUE', countdown(t.Due1)], ['STATUS', chip(t.Status1)]]), t.Note1 ? h('div', { class: 'note' }, t.Note1) : null,
      h('p', { class: 'small muted' }, 'Grant the standard access role for the division from 02 // ACCESS REGISTER. Above the standard level needs a reason; extra access needs an expiry date.')) });
}

async function revokeDrawer(t) {
  const plan = await get('users', 'revoke_plan', { id: t.TSKid1 });
  const step = (s, body = {}, label) => act('users', 'revoke_step', { id: t.TSKid1, step: s, ...body }, label || 'STEP DONE', async () => { d.close(); revokeDrawer(t); });
  const u = plan.user;
  const LABELS = { disabled: 'ERP user disabled (Ustats1, Usess1 + 1)', access: 'Every Active access-register row revoked', secrets: 'Shared secrets the person could reveal rotated (vault access ends automatically)', files: 'Files moved to the manager', devices: 'Laptop / devices collected and wiped' };
  const items = Object.entries(plan.checks || {}).map(([k, ok]) => ({ ok: !!ok, label: LABELS[k] || k }));
  const d = drawer({ title: `TSK-${t.TSKid1} // REVOKE ACCESS`, subtitle: t.Title1,
    actions: [t.Status1 === 'Open' && app.can('cto.access.manage') ? h('button', { class: 'primary sm', on: { click: () => withReason(`MARK DONE // TSK-${t.TSKid1}`, 'users', 'access_done', { id: t.TSKid1 }, { label: 'Summary (every item must be ticked)', confirmLabel: 'MARK DONE →', msg: 'OFFBOARDING ACCESS DONE' }) } }, 'MARK DONE →') : null],
    content: h('div', { class: 'stack' },
      kv([['PERSON', u ? `${u.Unamefull1} · ${u.Title1 || u.Utype1}` : t.Ref1], ['ERP USER', u ? chip(u.Ustats1) : '—'], ['DUE', countdown(t.Due1)]]),
      card('REVOKE CHECKLIST', checklist(items.map((c) => ({ ok: c.ok, label: c.label, detail: c.detail })))),
      t.Status1 === 'Open' ? h('div', { class: 'row' },
        u && !['Disabled', 'Suspended'].includes(u.Ustats1) ? h('button', { class: 'sm danger', on: { click: () => step('disable', {}, 'ERP USER DISABLED // SESSIONS ENDED') } }, 'DISABLE ERP USER →') : null,
        (plan.access || []).length ? h('button', { class: 'sm danger', on: { click: () => step('access', {}, 'ACCESS ROWS REVOKED') } }, `REVOKE ${plan.access.length} ACCESS ROW(S) →`) : null,
        ...(plan.devices || []).map((dv) => h('button', { class: 'sm', on: { click: () => step('device', { ASTid1: dv.ASTid1 }, 'DEVICE RETURNED & WIPED') } }, `COLLECT & WIPE ${dv.Name1} →`)),
        h('button', { class: 'sm', on: { click: async () => { const r = await formModal({ title: 'FILES MOVED TO THE MANAGER', fields: [{ name: 'Note1', label: 'Where / to whom', type: 'textarea', required: true }] }); if (r) step('files', r, 'FILES STEP RECORDED'); } } }, 'FILES MOVED →')) : null,
      (plan.secrets || []).length ? card('SECRETS THIS PERSON COULD REVEAL // ROTATE', simpleTable([{ key: 'Name1', label: 'SECRET' }, { key: 'Login1', label: 'LOGIN', mono: true }, { label: 'ROTATED', render: (s) => s.Rotated1 || 'NEVER' }], plan.secrets)) : null,
      card('ACCESS ROWS', simpleTable([{ key: 'Ref1', label: 'TARGET', mono: true }, { key: 'Level1', label: 'LEVEL' }, { label: 'STATUS', render: (a) => chip(a.Status1) }], plan.access || [], { empty: 'NO ACTIVE ACCESS' }))) });
}

async function catalogTab(el) {
  const cat = await get('users', 'catalog');
  el.append(card('SEPARATION OF DUTIES (KT-IT-003)', h('ul', {}, cat.sod.map(([a, b, l]) => h('li', {}, `${l}: `, h('span', { class: 'mono small' }, `${a} + ${b}`))))));
  el.append(simpleTable([{ key: 'key', label: 'KEY', mono: true }, { key: 'label', label: 'WHAT IT ALLOWS' }, { label: 'DEFAULT ROLES', render: (p) => (p.roles || []).join(', ') }], cat.catalog));
}
