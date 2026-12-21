// CGO 07 // CHAT ROOMS — designate who clients can see and talk to.
// Isolated module: new file; no other m_*.js module is modified. The admin manages rooms,
// picks the staff + clients that belong to each, and previews the conversation inline.
// FOLLOW-UP: a client-facing view inside /portal/ will reuse the chat.php API; not built here.
import { h, fmt, chip, pageHead, dataTable, drawer, formModal, toast, simpleTable, modal, empty } from '../../shared/ui/ui.js';
import { app, get, post } from '../../shared/ui/core.js';

const ROOM_KINDS = [
  { value: 'Mixed',    label: 'MIXED (STAFF + CLIENTS)' },
  { value: 'Internal', label: 'INTERNAL (STAFF ONLY)'   },
  { value: 'Client',   label: 'CLIENT (ONE CLIENT + STAFF)' },
];
const MEMBER_ROLES = ['Owner', 'Moderator', 'Member', 'ReadOnly'];

export async function chat(el, params) {
  const manage = app.can('cgo.chat.manage');
  el.append(pageHead('CGO // 07 // CHAT ROOMS', 'Chat', 'chat', [
    manage ? h('button', { class: 'primary', on: { click: () => createRoom() } }, 'NEW ROOM →') : null,
  ]));
  el.append(h('p', { class: 'small muted' },
    'Rooms decide WHO can see and talk to WHO. A client only sees rooms they are a member of. ' +
    'Staff only see rooms they are a member of, unless they manage this tab. Open a room to pick members and preview chat.'
  ));
  el.append(dataTable({
    columns: [
      { key: 'Name1',    label: 'ROOM',    sort: 'name' },
      { key: 'Kind1',    label: 'KIND',    render: (r) => chip(r.Kind1) },
      { key: 'Purpose1', label: 'PURPOSE' },
      { key: 'members',  label: 'MEMBERS', num: true },
      { key: 'messages', label: 'MESSAGES', num: true },
      { label: 'STATUS',  render: (r) => chip(r.Status1) },
      { label: 'CREATED', render: (r) => fmt.date(r.CRMdate1) },
    ],
    sort: 'name',
    load: async () => await get('chat', 'list_rooms', {}),
    onRow: (r) => openRoom(r.CRMid1),
  }));
  if (params[0]) openRoom(Number(params[0]));
}

async function createRoom() {
  formModal({
    title: 'NEW CHAT ROOM',
    fields: [
      { name: 'Name1',    label: 'Room name', required: true, full: true },
      { name: 'Kind1',    label: 'Kind', type: 'select', options: ROOM_KINDS, value: 'Mixed' },
      { name: 'Purpose1', label: 'Purpose (optional)', type: 'textarea', full: true },
    ],
    submitLabel: 'CREATE →',
    onSubmit: async (v) => {
      const r = await post('chat', 'create_room', v);
      toast('ROOM CREATED');
      openRoom(r.CRMid1);
    },
  });
}

async function openRoom(crm) {
  let rooms;
  try { rooms = (await get('chat', 'list_rooms', {})).rows; } catch (e) { toast(e.message, 'err'); return; }
  const room = (rooms || []).find((x) => Number(x.CRMid1) === Number(crm));
  if (!room) { toast('ROOM NOT FOUND', 'err'); return; }
  const manage = app.can('cgo.chat.manage');
  const tabs = [
    { id: 'members',  label: 'MEMBERS',  render: (box) => renderMembers(box, room, manage) },
    { id: 'preview',  label: 'CHAT PREVIEW', render: (box) => renderChat(box, room) },
  ];
  drawer({
    title: room.Name1,
    subtitle: `${room.Kind1} // ${room.Status1}`,
    actions: manage ? [
      h('button', { on: { click: () => editRoom(room) } }, 'EDIT →'),
      h('button', {
        class: room.Status1 === 'Active' ? 'warn' : 'primary',
        on: { click: async () => {
          await post('chat', 'update_room', { CRMid1: room.CRMid1, Status1: room.Status1 === 'Active' ? 'Archived' : 'Active' });
          document.querySelector('.scrim.top')?.click();
          chat(document.querySelector('[data-module="chat"]') || document.body, []);
        } }
      }, room.Status1 === 'Active' ? 'ARCHIVE →' : 'REACTIVATE →'),
    ] : [],
    tabs,
  });
}

function editRoom(room) {
  formModal({
    title: `EDIT // ${room.Name1}`,
    fields: [
      { name: 'Name1',    label: 'Room name', required: true, full: true, value: room.Name1 },
      { name: 'Kind1',    label: 'Kind', type: 'select', options: ROOM_KINDS, value: room.Kind1 },
      { name: 'Purpose1', label: 'Purpose', type: 'textarea', full: true, value: room.Purpose1 || '' },
    ],
    submitLabel: 'SAVE →',
    onSubmit: async (v) => {
      await post('chat', 'update_room', { CRMid1: room.CRMid1, ...v });
      toast('SAVED');
    },
  });
}

async function renderMembers(box, room, manage) {
  box.replaceChildren();
  let data;
  try { data = await get('chat', 'list_members', { CRMid1: room.CRMid1 }); } catch (e) { box.append(h('div', { class: 'banner red' }, e.message)); return; }

  const refresh = () => renderMembers(box, room, manage);

  box.append(h('h4', {}, `STAFF // ${data.staff.length}`));
  box.append(simpleTable(
    [
      { key: 'Name', label: 'NAME' },
      { key: 'Role', label: 'ROLE' },
      { key: 'Email', label: 'EMAIL' },
      { key: 'Role1', label: 'ROOM ROLE' },
      ...(manage ? [{ label: '', render: (m) => h('button', {
        class: 'small',
        on: { click: async () => { await post('chat', 'remove_member', { CMBid1: m.CMBid1 }); toast('REMOVED'); refresh(); } },
      }, 'REMOVE') }] : []),
    ],
    data.staff,
    { empty: 'NO STAFF ASSIGNED' }
  ));
  if (manage) {
    box.append(h('button', { on: { click: () => pickStaff(room.CRMid1, refresh) } }, 'ADD STAFF →'));
  }

  box.append(h('h4', { style: { marginTop: '16px' } }, `CLIENTS // ${data.clients.length}`));
  box.append(simpleTable(
    [
      { key: 'Code', label: 'CODE', mono: true },
      { key: 'Name', label: 'COMPANY' },
      { key: 'Role1', label: 'ROOM ROLE' },
      ...(manage ? [{ label: '', render: (m) => h('button', {
        class: 'small',
        on: { click: async () => { await post('chat', 'remove_member', { CMBid1: m.CMBid1 }); toast('REMOVED'); refresh(); } },
      }, 'REMOVE') }] : []),
    ],
    data.clients,
    { empty: 'NO CLIENTS ASSIGNED' }
  ));
  if (manage && room.Kind1 !== 'Internal') {
    box.append(h('button', { on: { click: () => pickClients(room.CRMid1, refresh) } }, 'ADD CLIENT →'));
  }
}

async function pickStaff(crm, done) {
  let rows;
  try { rows = (await get('chat', 'pick_staff', { q: '' })).rows; } catch (e) { toast(e.message, 'err'); return; }
  const list = h('div', { class: 'list' },
    ...rows.map((u) => h('label', { class: 'row', style: { gap: '8px', padding: '4px 0' } },
      h('input', { type: 'checkbox', value: u.Uid1, 'data-name': u.Name }),
      h('span', {}, `${u.Name} `),
      h('span', { class: 'chip grey' }, u.Role),
      u.Email ? h('span', { class: 'small muted' }, u.Email) : null,
    ))
  );
  const roleSel = h('select', {}, ...MEMBER_ROLES.map((r) => h('option', { value: r, selected: r === 'Member' || null }, r)));
  modal({
    title: 'ADD STAFF TO ROOM',
    wide: true,
    body: h('div', {},
      h('div', { class: 'row', style: { gap: '8px', marginBottom: '8px' } }, h('label', {}, 'ROOM ROLE'), roleSel),
      list,
    ),
    footer: h('button', { class: 'primary', on: { click: async () => {
      const picks = Array.from(list.querySelectorAll('input[type=checkbox]:checked')).map((c) => Number(c.value));
      if (!picks.length) { toast('PICK AT LEAST ONE', 'err'); return; }
      for (const uid of picks) {
        try { await post('chat', 'add_member', { CRMid1: crm, Kind1: 'STAFF', MemberUid1: uid, Role1: roleSel.value }); }
        catch (e) { toast(e.message, 'err'); }
      }
      document.querySelector('.scrim.top')?.click();
      toast(`${picks.length} ADDED`);
      done();
    } } }, 'ADD →'),
  });
}

async function pickClients(crm, done) {
  let rows;
  try { rows = (await get('chat', 'pick_clients', { q: '' })).rows; } catch (e) { toast(e.message, 'err'); return; }
  const list = h('div', { class: 'list' },
    ...rows.map((c) => h('label', { class: 'row', style: { gap: '8px', padding: '4px 0' } },
      h('input', { type: 'checkbox', value: c.CLIid1 }),
      h('span', { class: 'chip ink', style: { fontFamily: 'monospace' } }, c.Code),
      h('span', {}, c.Name),
    ))
  );
  const roleSel = h('select', {}, ...MEMBER_ROLES.map((r) => h('option', { value: r, selected: r === 'Member' || null }, r)));
  modal({
    title: 'ADD CLIENT TO ROOM',
    wide: true,
    body: h('div', {},
      h('div', { class: 'row', style: { gap: '8px', marginBottom: '8px' } }, h('label', {}, 'ROOM ROLE'), roleSel),
      list,
    ),
    footer: h('button', { class: 'primary', on: { click: async () => {
      const picks = Array.from(list.querySelectorAll('input[type=checkbox]:checked')).map((c) => Number(c.value));
      if (!picks.length) { toast('PICK AT LEAST ONE', 'err'); return; }
      for (const cli of picks) {
        try { await post('chat', 'add_member', { CRMid1: crm, Kind1: 'CLIENT', CLIid1: cli, Role1: roleSel.value }); }
        catch (e) { toast(e.message, 'err'); }
      }
      document.querySelector('.scrim.top')?.click();
      toast(`${picks.length} ADDED`);
      done();
    } } }, 'ADD →'),
  });
}

function renderChat(box, room) {
  box.replaceChildren();
  const log = h('div', { class: 'chat-log', style: {
    border: '1px solid var(--line,#ddd)', padding: '8px', height: '320px', overflowY: 'auto', background: 'var(--bg-sunken,#faf8f3)',
  } });
  const input = h('textarea', { placeholder: 'TYPE MESSAGE (ENTER TO SEND, SHIFT+ENTER NEWLINE)…', rows: 2, style: { width: '100%' } });
  const send = h('button', { class: 'primary', on: { click: () => sendNow() } }, 'SEND →');
  box.append(log, h('div', { class: 'row', style: { gap: '8px', marginTop: '8px' } }, input, send));

  let lastId = 0;
  let timer = null;
  let dead  = false;

  const renderOne = (m) => {
    const who = m.AuthorKind1 === 'STAFF' ? (m.StaffName || '—') : (m.ClientName || '—');
    const tag = m.AuthorKind1 === 'STAFF' ? 'chip ink' : 'chip orange';
    return h('div', { class: 'msg', style: { margin: '4px 0' } },
      h('span', { class: tag }, m.AuthorKind1),
      ' ', h('strong', {}, who), ' ',
      h('span', { class: 'small muted' }, fmt.date(m.CMSdate1) + ' ' + (m.CMSdate1 || '').slice(11, 16)),
      h('div', {}, m.Body1),
    );
  };

  const poll = async () => {
    if (dead) return;
    try {
      const r = await get('chat', 'list_messages', { CRMid1: room.CRMid1, after: lastId });
      if (r.rows.length) {
        for (const m of r.rows) { log.append(renderOne(m)); lastId = Math.max(lastId, Number(m.CMSid1)); }
        log.scrollTop = log.scrollHeight;
      }
    } catch (e) { /* silent; next tick retries */ }
    timer = setTimeout(poll, 3500);
  };

  const sendNow = async () => {
    const body = (input.value || '').trim();
    if (!body) return;
    try {
      await post('chat', 'send_message', { CRMid1: room.CRMid1, Body1: body });
      input.value = '';
      poll(); // fetch immediately
    } catch (e) { toast(e.message, 'err'); }
  };

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendNow(); }
  });

  // Stop polling when the drawer that owns `box` leaves the DOM.
  const obs = new MutationObserver(() => {
    if (!document.body.contains(box)) { dead = true; if (timer) clearTimeout(timer); obs.disconnect(); }
  });
  obs.observe(document.body, { childList: true, subtree: true });

  poll();
  if (!app.can('cgo.chat.send')) {
    send.disabled = true;
    input.disabled = true;
    input.placeholder = 'READ-ONLY (NO cgo.chat.send PERMISSION)';
  }
}
