// CTO 02 // ACCESS REGISTER & QUARTERLY REVIEW (cto_access_tb1; KT-IT-003).
import { h, fmt, chip, card, kv, pageHead, tabset, dataTable, simpleTable, drawer, formModal, confirmModal, toast, countdown, empty, clear } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { act, withReason } from './lib.js';

export async function access(el, params) {
  const manage = app.can('cto.access.manage');
  el.append(pageHead('CTO // 02 // ACCESS REGISTER', 'Who has', 'what', [manage ? h('button', { class: 'primary', on: { click: () => grant() } }, 'GRANT ACCESS →') : null]));
  el.append(tabset([
    app.can('cto.access.view') ? { id: 'register', label: 'REGISTER', render: register } : null,
    { id: 'review', label: 'QUARTERLY REVIEW', render: reviews },
    app.can('cto.access.view') ? { id: 'privileged', label: 'PRIVILEGED ACCOUNTS', render: privileged } : null,
    app.can('cto.access.view') ? { id: 'client', label: 'CLIENT ACCESS (BORROWED)', render: clientAccess } : null,
  ], params[0] === 'review' || !app.can('cto.access.view') ? 'review' : 'register'));
}

function register(el) {
  const t = dataTable({
    columns: [
      { label: 'HOLDER', sort: 'holder', render: (a) => [a.Holder || a.HolderEmail1 || '—', a.leaver ? h('span', { class: 'chip r', style: { marginLeft: '6px' } }, '■ LEFT / DISABLED') : null, !a.HolderUid1 ? h('span', { class: 'chip grey', style: { marginLeft: '6px' } }, 'OUTSIDE') : null] },
      { key: 'Division1', label: 'DIV' }, { key: 'Target', label: 'SYSTEM / ASSET', sort: 'target' }, { key: 'Level1', label: 'LEVEL', sort: 'level' },
      { label: 'EXPIRES', sort: 'expires', render: (a) => (a.Expires1 ? h('span', { class: 'chip ' + (a.Status1 === 'Active' && a.Expires1 <= new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10) ? 'a' : 'grey') }, a.Expires1) : '—') },
      { label: 'STATUS', sort: 'status', render: (a) => chip(a.Status1) }, { label: 'GRANTED', sort: 'date', render: (a) => fmt.date(a.ACCdate1) },
    ],
    filters: [
      { name: 'kind', label: 'KIND', options: [{ value: 'cto_systems_tb1', label: 'SYSTEMS' }, { value: 'cto_ghl_tb1', label: 'GHL SUB-ACCOUNTS' }, { value: 'cto_assets_tb1', label: 'ASSETS & DEVICES' }] },
      { name: 'status', label: 'STATUS', options: ['Active', 'Revoked', 'Expired'] },
      { name: 'flag', label: 'FLAG', options: [{ value: 'expiring', label: 'EXPIRING ≤ 14 D' }, { value: 'leavers', label: 'HOLDER LEFT' }] },
    ],
    initialFilters: { status: 'Active' },
    load: (p) => get('access', 'list', p), onRow: openRow,
  });
  el.append(h('p', { class: 'small muted' }, 'Records are kept 3 years. Extra access always has an end date and is revoked automatically on expiry.'), t);
}

function openRow(a) {
  drawer({
    title: `${a.Holder || a.HolderEmail1} // ${a.Target}`, subtitle: `ACC-${a.ACCid1} · ${a.Ref1}`,
    actions: [a.Status1 === 'Active' && app.can('cto.access.manage') ? h('button', { class: 'sm danger', on: { click: () => withReason(`REVOKE // ${a.Target}`, 'access', 'revoke', { id: a.ACCid1 }, { danger: true, confirmLabel: 'REVOKE →', msg: 'REVOKED' }) } }, 'REVOKE →') : null],
    tabs: [
      { id: 's', label: 'SUMMARY', render: (x) => x.append(kv([['HOLDER', a.Holder || a.HolderEmail1], ['HOLDER STATUS', a.HolderStatus ? chip(a.HolderStatus) : 'OUTSIDE PERSON'], ['TARGET', a.Target], ['LEVEL', a.Level1], ['EXPIRES', a.Expires1], ['STATUS', chip(a.Status1)], ['REVOKED', fmt.dt(a.Revoked1)], ['GRANTED', fmt.dt(a.ACCdate1)]])) },
      { id: 'r', label: 'NOTES / FILES / HISTORY', render: (x) => x.append(recordPanels('cto_access_tb1:' + a.ACCid1, { canEdit: app.can('cto.access.manage') })) },
    ],
  });
}

async function targets() {
  const [sys, ghl, ast] = await Promise.all([get('systems', 'list', { per: 500 }), get('ghl', 'list', { per: 100 }), get('assets', 'list', { scope: 'all', per: 500 })]);
  return [
    ...(sys.rows || []).filter((s) => !['Retired', 'Rejected', 'Proposed'].includes(s.Status1)).map((s) => ({ value: 'cto_systems_tb1:' + s.SYSid1, label: `SYSTEM · ${s.Name1}` })),
    ...(ghl.rows || []).map((g) => ({ value: 'cto_ghl_tb1:' + g.GHLid1, label: `GHL · ${g.Name1}` })),
    ...(ast.rows || []).filter((a) => !['Retired', 'Wiped', 'Lost'].includes(a.Status1)).map((a) => ({ value: 'cto_assets_tb1:' + a.ASTid1, label: `${a.CLIid1 ? 'CLIENT ASSET' : 'KAM ASSET'} · ${a.Name1}` })),
  ];
}

export async function grant(preset = {}) {
  const [opts, std] = await Promise.all([targets(), get('access', 'standard')]);
  const r = await formModal({
    title: 'GRANT ACCESS', submitLabel: 'GRANT →', ctx: { users: (role) => get('common', 'users', { role }) },
    intro: h('div', { class: 'small' }, h('p', { class: 'muted' }, 'Least privilege. Standard roles per division (KT-IT-003 §1):'),
      h('ul', { class: 'mono small' }, Object.entries(std.standard).map(([div, lv]) => h('li', {}, `${div}: ${lv.join(' / ')}`))),
      h('p', { class: 'muted' }, 'Above the standard level asks for a reason. Extra access needs an end date. Nobody grants access to themselves.')),
    fields: [
      { name: 'HolderUid1', label: 'Staff holder', type: 'user', value: preset.HolderUid1 },
      { name: 'HolderEmail1', label: 'OR outside person (email)', type: 'email', hint: 'Freelancer, client user or vendor' },
      { name: 'Ref1', label: 'System / asset', type: 'select', required: true, options: opts, value: preset.Ref1 },
      { name: 'Level1', label: 'Level', type: 'select', required: true, options: std.levels },
      { name: 'Extra1', label: 'Extra access (temporary, approved by the department head)', type: 'checkbox' },
      { name: 'Expires1', label: 'Expires (required for extra access)', type: 'date' },
      { name: 'Note1', label: 'Reason', type: 'textarea' },
    ],
    onSubmit: (v) => {
      if (!v.HolderUid1 && !v.HolderEmail1) throw new Error('PICK A STAFF HOLDER OR ENTER AN EMAIL');
      if (v.Extra1 && !v.Expires1) throw new Error('EXTRA ACCESS NEEDS AN END DATE');
      return post('access', 'grant', v);
    },
  });
  if (r) { toast('ACCESS GRANTED'); rerender(); }
}

async function reviews(el) {
  const qtr = h('input', { type: 'text', value: '', placeholder: 'YYYY-Qn', 'aria-label': 'Quarter', style: { maxWidth: '120px' } });
  const box = h('div');
  const load = async () => {
    const d = await get('access', 'reviews', qtr.value ? { quarter: qtr.value } : {});
    qtr.value = d.quarter;
    clear(box, d.canStart ? h('div', { class: 'row', style: { marginBottom: '10px' } }, h('button', { class: 'primary sm', on: { click: () => startReview(d.quarter) } }, 'START QUARTERLY REVIEW →')) : null,
      d.rows.length ? simpleTable([
        { key: 'Title1', label: 'REVIEW' }, { key: 'AssignName', label: 'DEPARTMENT HEAD' },
        { label: 'DUE', render: (t) => (t.Status1 === 'Open' ? countdown(t.Due1) : fmt.dt(t.Done1)) }, { label: 'STATUS', render: (t) => (t.late ? h('span', { class: 'chip r' }, '■ OVERDUE') : chip(t.Status1)) },
      ], d.rows, { onRow: (t) => openReview(t.TSKid1) }) : empty(`NO ACCESS REVIEW FOR ${d.quarter} YET`));
  };
  qtr.addEventListener('change', load);
  el.append(h('div', { class: 'row', style: { marginBottom: '10px' } }, h('label', { class: 'mono small' }, 'QUARTER ', qtr)), h('p', { class: 'small muted' }, 'In the first 2 weeks of each quarter, one review per department head (due in 5 working days). Each head confirms or removes every permission and access row of their team; IT makes the removals; the signed review is attached as a file.'), box);
  await load();
}

async function startReview(quarter) {
  const ok = await confirmModal({ title: `START ACCESS REVIEW ${quarter}`, body: 'Creates one ACCESS_REVIEW task per department head, due in 5 working days.', confirmLabel: 'START →' });
  if (!ok) return;
  try { const r = await post('access', 'review_start', { quarter }); toast(`${r.created} REVIEWS CREATED`); rerender(); }
  catch (e) {
    if (/FIRST 2 WEEKS/.test(e.message)) {
      const late = await confirmModal({ title: 'LATE START', body: e.message, confirmLabel: 'START LATE →' });
      if (late) act('access', 'review_start', { quarter, late: 1 }, 'REVIEWS CREATED (LATE)');
    } else toast(e.message, 'err');
  }
}

async function openReview(id) {
  const d = await get('access', 'review_get', { id });
  const mine = d.task.AssignUid1 === app.me.Uid1 && d.task.Status1 === 'Open';
  const marks = new Map();
  const team = h('div', { class: 'stack' }, d.team.length ? d.team.map((m) => card(`${m.Unamefull1} · ${m.Title1 || m.Utype1}`,
    h('div', { class: 'mono small muted' }, 'ERP PERMISSIONS'), h('div', { class: 'small' }, (m.perms || []).map((p) => removable(`${m.Unamefull1}`, `ERP ${p}`))),
    h('div', { class: 'mono small muted', style: { marginTop: '8px' } }, 'ACCESS REGISTER'), (m.access || []).length ? h('div', { class: 'small' }, m.access.map((a) => removable(m.Unamefull1, `${a.Target} (${a.Level1})`))) : h('div', { class: 'small muted' }, 'NONE'))) : [empty('NO TEAM MEMBERS')]);
  function removable(holder, what) {
    if (!mine) return h('span', { class: 'chip grey', style: { margin: '2px' } }, what);
    const b = h('button', { class: 'sm', style: { margin: '2px' }, title: 'Click to mark for removal' }, '● ' + what);
    b.addEventListener('click', () => { const k = holder + '|' + what; if (marks.has(k)) { marks.delete(k); b.textContent = '● ' + what; b.classList.remove('danger'); } else { marks.set(k, { holder, what }); b.textContent = '■ REMOVE ' + what; b.classList.add('danger'); } });
    return b;
  }
  drawer({ title: d.task.Title1, subtitle: `TSK-${d.task.TSKid1} · DUE ${fmt.dt(d.task.Due1)}`,
    actions: [mine ? h('button', { class: 'primary sm', on: { click: async () => {
      const note = await confirmModal({ title: 'SIGN THE REVIEW', body: `${marks.size} removal(s) go to IT as an ISSUE task. Everything else is confirmed.`, reason: 'Comment (optional)', reasonRequired: false, confirmLabel: 'CONFIRM & SIGN →' });
      if (note === null) return;
      act('access', 'review_confirm', { id, removals: [...marks.values()], Note1: note === true ? '' : note }, 'REVIEW SIGNED');
    } } }, 'CONFIRM & SIGN →') : null],
    tabs: [{ id: 't', label: 'TEAM', render: (x) => x.append(team) }, { id: 'r', label: 'SIGNED FILE / NOTES', render: (x) => x.append(recordPanels('tasks_tb1:' + d.task.TSKid1, { defaultKind: 'Acknowledgment' })) }] });
}

async function privileged(el) {
  const rows = await get('access', 'privileged');
  el.append(h('p', { class: 'small muted' }, 'Admin-level access: ERP cto.users.manage / cto.vault.manage plus Owner/Admin rows on systems. Only the CTO and CEO-approved backup admins are allowed; anyone else is Red.'),
    simpleTable([{ key: 'Unamefull1', label: 'WHO' }, { key: 'Utype1', label: 'ROLE' }, { key: 'what', label: 'ADMIN ACCESS' }, { label: 'ALLOWED', render: (r) => h('span', { class: 'chip ' + (r.allowed ? 'g' : 'r') }, r.allowed ? '● ALLOWED' : '■ NOT ALLOWED') }], rows));
}

async function clientAccess(el) {
  const all = await get('assets', 'list', { scope: 'client', per: 500 });
  const clients = [...new Map((all.rows || []).map((a) => [a.CLIid1, a.Company1])).entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  const sel = h('select', { 'aria-label': 'Client' }, h('option', { value: '' }, 'PICK A CLIENT…'), clients.map(([id, name]) => h('option', { value: id }, name)));
  const box = h('div');
  const load = async () => {
    if (!sel.value) return;
    try {
      const d = await get('access', 'client_access', { client: sel.value });
      clear(box, kv([['CLIENT', d.client.Company1], ['STATUS', chip(d.client.Status1)], ['CONTRACT ENDED', d.contractEnded ? 'YES' : 'NO']]),
        d.client.AiLimit1 ? h('div', { class: 'banner warn' }, 'AI RESTRICTED // ' + d.client.AiLimit1) : null,
        card('ACCESS WE HOLD (BORROWED)', simpleTable([{ label: 'HOLDER', render: (a) => a.Holder || a.HolderEmail1 }, { key: 'Target', label: 'WHAT' }, { key: 'Level1', label: 'LEVEL' }, { label: 'EXPIRES', render: (a) => a.Expires1 || '—' }], d.access, { empty: 'NONE' })),
        card('CLIENT ASSETS', simpleTable([{ key: 'Type1', label: 'TYPE' }, { key: 'Name1', label: 'ASSET' }, { key: 'Access1', label: 'ACCESS' }, { key: 'Mfa1', label: 'MFA' }, { label: 'VAULT', render: (a) => (Number(a.HasSecret) ? '● SECRET STORED' : '—') }, { label: 'STATUS', render: (a) => chip(a.Status1) }], d.assets, { empty: 'NONE' })),
        app.can('cto.access.manage') ? h('button', { class: 'primary sm', on: { click: () => withReason(`REQUEST CLIENT SIGN-OFF // ${d.client.Company1}`, 'access', 'signoff_request', { CLIid1: d.client.CLIid1 }, { label: 'Note to the account manager', text: 'Creates an ISSUE task to COO for the Account Manager: get the client-signed final access list and attach it here.', confirmLabel: 'REQUEST SIGN-OFF →', msg: 'SIGN-OFF REQUESTED' }) } }, 'REQUEST CLIENT SIGN-OFF →') : null);
    } catch (e) { box.replaceChildren(h('div', { class: 'banner red' }, e.message)); }
  };
  sel.addEventListener('change', load);
  el.append(h('div', { class: 'row' }, h('label', { class: 'mono small' }, 'CLIENT ', sel), h('span', { class: 'small muted' }, 'Client access is borrowed: at contract end everything is removed and the client signs the final access list.')), box);
}
