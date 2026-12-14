// CTO 05 // ASSETS & DEVICES (cto_assets_tb1; KT-ONB-005 inventory + KT-IT-001 §3.2): client assets (Invitation
// preferred; Shared Login secrets only in the vault), renewals, AI restriction, company devices with the security
// checklist, REPORT LOST →, client offboarding wipe 30 days after the contract ends.
import { h, fmt, chip, card, kv, pageHead, tabset, dataTable, simpleTable, drawer, formModal, toast, empty, put } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { recordPanels } from '../../shared/ui/panels.js';
import { withReason, revealSecret, setSecret, flagChips, nowLocal } from './lib.js';

const TYPES = ['Domain', 'Hosting', 'DNS', 'Website', 'Email', 'Social', 'Ad Account', 'Analytics', 'CRM', 'Software', 'Laptop', 'Phone', 'Security Key', 'Other'];
const DEVICE_TYPES = ['Laptop', 'Phone', 'Security Key'];
const CHECKS = { encryption: 'Full-disk encryption', screenLock5min: 'Screen lock ≤ 5 minutes', autoUpdates: 'Automatic updates', antivirus: 'Approved antivirus' };

export async function assets(el) {
  const manage = app.can('cto.assets.manage');
  el.append(pageHead('CTO // 05 // ASSETS & DEVICES', 'Assets &', 'devices', [
    manage ? h('button', { class: 'primary', on: { click: () => editAsset({}, false) } }, 'ADD CLIENT ASSET →') : null,
    manage ? h('button', { on: { click: () => editAsset({}, true) } }, 'ADD DEVICE →') : null]));
  const clients = await get('assets', 'clients');
  el.append(tabset([
    { id: 'client', label: 'CLIENT ASSETS', render: (x) => table(x, 'client', clients) },
    { id: 'devices', label: 'COMPANY DEVICES', render: (x) => table(x, 'devices') },
    { id: 'kam', label: 'KAM ASSETS', render: (x) => table(x, 'kam') },
    manage ? { id: 'wipe', label: 'CLIENT OFFBOARDING WIPE', render: wipe } : null,
  ]));
}

function table(el, scope, clients = []) {
  const device = scope === 'devices';
  el.append(dataTable({
    columns: [
      { key: 'Name1', label: device ? 'DEVICE' : 'ASSET', sort: 'name' }, { key: 'Type1', label: 'TYPE', sort: 'type' },
      scope === 'client' ? { key: 'Company1', label: 'CLIENT', sort: 'client' } : { label: 'HOLDER', render: (a) => a.Holder || '—' },
      device ? { label: 'CHECKLIST', render: (a) => { const ck = JSON.parse(a.Checklist1 || '{}'); const n = Object.keys(CHECKS).filter((k) => ck[k]).length; return h('span', { class: 'chip ' + (n === 4 ? 'g' : 'r') }, `${n}/4`); } } : { key: 'Access1', label: 'ACCESS' },
      device ? null : { key: 'Mfa1', label: 'MFA' },
      device ? null : { label: 'RENEWAL', sort: 'renewal', render: (a) => a.Renewal1 || '—' },
      { label: 'VAULT', render: (a) => (Number(a.HasSecret) ? '● STORED' : '—') },
      { label: 'STATUS', sort: 'status', render: (a) => chip(a.Status1) }, { label: 'FLAGS', render: (a) => flagChips(a.flags) },
    ].filter(Boolean),
    filters: [
      scope === 'client' ? { name: 'client', label: 'CLIENT', options: clients.map((c) => ({ value: c.CLIid1, label: c.Company1 })) } : null,
      { name: 'type', label: 'TYPE', options: device ? DEVICE_TYPES : TYPES.filter((t) => !DEVICE_TYPES.includes(t)) },
      { name: 'status', label: 'STATUS', options: ['Active', 'Expiring', 'Expired', 'Lost', 'Wiped', 'Retired'] },
      device ? null : { name: 'access', label: 'ACCESS', options: ['Invitation', 'Shared Login'] },
      device ? null : { name: 'flag', label: 'FLAG', options: [{ value: 'renewal', label: 'RENEWS ≤ 30 D' }] },
    ].filter(Boolean),
    load: (p) => get('assets', 'list', { scope, ...p }), onRow: (a) => openAsset(a.ASTid1),
  }));
}

async function openAsset(id) {
  const a = await get('assets', 'get', { id });
  const manage = app.can('cto.assets.manage');
  const device = DEVICE_TYPES.includes(a.Type1) && !a.CLIid1;
  const ck = JSON.parse(a.Checklist1 || '{}');
  const live = !['Lost', 'Wiped', 'Retired'].includes(a.Status1);
  drawer({
    title: a.Name1, subtitle: `AST-${a.ASTid1} · ${a.Type1}${a.Company1 ? ' · ' + a.Company1 : ''}`,
    actions: [
      manage ? h('button', { class: 'sm', on: { click: () => editAsset(a, device) } }, 'EDIT →') : null,
      a.Access1 === 'Shared Login' && Number(a.HasSecret) && a.canReveal ? h('button', { class: 'sm', on: { click: () => revealSecret('assets', id, a.Name1) } }, 'REVEAL LOGIN →') : null,
      a.Access1 === 'Shared Login' && app.can('cto.vault.manage') ? h('button', { class: 'sm', on: { click: () => setSecret('assets', id, a.Name1) } }, Number(a.HasSecret) ? 'ROTATE SECRET →' : 'SAVE SECRET →') : null,
      device && manage && live && !a.HolderUid1 ? h('button', { class: 'sm primary', on: { click: () => issueDevice(a) } }, 'ISSUE TO →') : null,
      device && live && (manage || a.HolderUid1 === app.me.Uid1) ? h('button', { class: 'sm danger', on: { click: () => reportLost(a) } }, 'REPORT LOST →') : null,
      manage && live ? h('button', { class: 'sm', on: { click: () => setStatus(a) } }, 'SET STATUS →') : null,
    ],
    tabs: [
      { id: 's', label: 'SUMMARY', render: (x) => put(x, a.AiLimit1 ? h('div', { class: 'banner warn' }, 'AI RESTRICTED // ' + a.AiLimit1) : null, h('div', { class: 'row' }, flagChips(a.flags)),
        kv([['STATUS', chip(a.Status1)], ['OWNED BY', a.OwnedBy1], ['PROVIDER', a.Provider1], ['URL', a.Url1], ['RENEWAL', a.Renewal1], ['AUTO-RENEW', Number(a.AutoRenew1) ? 'YES' : 'NO'], ['COST', fmt.money(a.Cost1)],
          ['ACCESS', a.Access1], ['MFA', a.Mfa1], ['LOGIN (VAULT)', a.Login1], ['SECRET', Number(a.HasSecret) ? '● STORED (ENCRYPTED)' : '—'], ['ROTATED', a.Rotated1], ['HOLDER', a.Holder]]),
        device ? card('SECURITY CHECKLIST (KT-IT-001 §3.2)', h('ul', { class: 'checklist' }, Object.entries(CHECKS).map(([k, label]) => {
          const b = h('input', { type: 'checkbox', disabled: !manage || !live, 'aria-label': label }); b.checked = !!ck[k];
          b.addEventListener('change', async () => {
            ck[k] = b.checked;
            try { await post('assets', 'device_check', { id, ...Object.fromEntries(Object.keys(CHECKS).map((x) => [x, ck[x] ? 1 : 0])) }); toast('CHECKLIST SAVED'); } catch (e) { b.checked = !b.checked; toast(e.message, 'err'); }
          });
          return h('li', {}, h('label', { class: 'check' }, b, h('span', {}, label)));
        })), ck.wipedOn ? h('div', { class: 'mono small' }, 'WIPED ON ' + ck.wipedOn) : null) : null) },
      { id: 'r', label: 'NOTES / FILES / HISTORY', render: (x) => x.append(recordPanels('cto_assets_tb1:' + id, { canEdit: manage })) },
    ],
  });
}

async function editAsset(a, device) {
  const clients = device ? [] : await get('assets', 'clients');
  const r = await formModal({
    title: a.ASTid1 ? `EDIT // ${a.Name1}` : device ? 'ADD DEVICE' : 'ADD CLIENT ASSET', wide: !device,
    intro: device ? 'Issued through an access row (Level Assigned). Only compliant devices can be issued.' : 'Invitation is preferred. Shared Login only when the client cannot invite users; the password goes in the vault (SAVE SECRET →), never here.',
    fields: device ? [
      { name: 'Type1', label: 'Type', type: 'select', required: true, options: DEVICE_TYPES, value: a.Type1 }, { name: 'Name1', label: 'Asset tag', required: true, value: a.Name1 },
      { name: 'Provider1', label: 'Make / model', value: a.Provider1 }, { name: 'Cost1', label: 'Cost (USD)', type: 'money', value: a.Cost1 },
    ] : [
      { name: 'CLIid1', label: 'Client', type: 'select', required: true, options: clients.map((c) => ({ value: c.CLIid1, label: c.Company1 })), value: a.CLIid1 },
      { name: 'Type1', label: 'Type', type: 'select', required: true, options: TYPES.filter((t) => !DEVICE_TYPES.includes(t)), value: a.Type1 },
      { name: 'Name1', label: 'Name', required: true, value: a.Name1 }, { name: 'Provider1', label: 'Provider', value: a.Provider1 },
      { name: 'OwnedBy1', label: 'Owned by', type: 'select', required: true, options: ['Client', 'KAM'], value: a.OwnedBy1 || 'Client' }, { name: 'Url1', label: 'URL', type: 'url', value: a.Url1 },
      { name: 'Renewal1', label: 'Renewal', type: 'date', value: a.Renewal1 }, { name: 'AutoRenew1', label: 'Auto-renew on', type: 'checkbox', value: a.AutoRenew1 },
      { name: 'Access1', label: 'Access', type: 'select', options: ['Invitation', 'Shared Login'], value: a.Access1 || 'Invitation' },
      { name: 'Mfa1', label: 'MFA', type: 'select', options: ['On', 'Off', 'Client Phone', 'N/A'], value: a.Mfa1 }, { name: 'Login1', label: 'Login (username only)', value: a.Login1 },
      a.ASTid1 ? null : { name: 'reason', label: 'Why a shared login (required for Shared Login)', type: 'textarea' },
    ],
    onSubmit: (v) => post('assets', 'save', { ...(a.ASTid1 ? { ASTid1: a.ASTid1 } : {}), ...v, ...(device && !a.ASTid1 ? { OwnedBy1: 'KAM' } : {}) }),
  });
  if (r) { toast('SAVED'); rerender(); }
}

async function issueDevice(a) {
  const r = await formModal({ title: `ISSUE ${a.Name1}`, ctx: { users: (role) => get('common', 'users', { role }) }, submitLabel: 'ISSUE →',
    fields: [{ name: 'HolderUid1', label: 'Issue to', type: 'user', required: true }], onSubmit: (v) => post('assets', 'issue', { id: a.ASTid1, ...v }) });
  if (r) { toast('DEVICE ISSUED'); rerender(); }
}

async function reportLost(a) {
  const r = await formModal({ title: `REPORT LOST // ${a.Name1}`, submitLabel: 'REPORT LOST →',
    intro: 'Report within 1 hour. This marks the device Lost, opens an S2 incident and logs the holder out everywhere.',
    fields: [{ name: 'When1', label: 'When it was lost', type: 'datetime-local', value: nowLocal() }, { name: 'Note1', label: 'What happened', type: 'textarea', required: true }],
    onSubmit: (v) => post('assets', 'report_lost', { id: a.ASTid1, ...v }) });
  if (r) { toast(`REPORTED // INCIDENT ${r.incident || ''} OPENED`, 'warn'); rerender(); }
}

async function setStatus(a) {
  const r = await formModal({ title: `STATUS // ${a.Name1}`, fields: [{ name: 'Status1', label: 'Status', type: 'select', required: true, options: ['Active', 'Expiring', 'Expired', 'Retired', 'Wiped'], value: a.Status1 }, { name: 'Note1', label: 'Note', type: 'textarea' }],
    onSubmit: (v) => post('assets', 'status', { id: a.ASTid1, ...v }) });
  if (r) { toast('STATUS SET'); rerender(); }
}

async function wipe(el) {
  const d = await get('assets', 'wipe_due');
  put(el, h('p', { class: 'small muted' }, `${d.days} days after a client's last contract ends, its vault secrets are wiped (Secret1 = NULL), recorded as a Disposal entry.`),
    d.legalHold ? h('div', { class: 'banner red' }, '■ LEGAL HOLD IS ON // NOTHING CAN BE WIPED') : null,
    d.rows.length ? simpleTable([{ key: 'Company1', label: 'CLIENT' }, { label: 'CONTRACT ENDED', render: (r) => r.Ended }, { key: 'Secrets', label: 'SECRETS', num: true },
      { label: '', render: (r) => h('button', { class: 'sm danger', disabled: d.legalHold, on: { click: () => withReason(`WIPE VAULT SECRETS // ${r.Company1}`, 'assets', 'client_wipe', { CLIid1: r.CLIid1 }, { danger: true, confirmLabel: 'WIPE →', msg: 'SECRETS WIPED // DISPOSAL RECORDED' }) } }, 'WIPE →') }], d.rows) : empty('NO CLIENT SECRETS DUE FOR WIPE'));
}
