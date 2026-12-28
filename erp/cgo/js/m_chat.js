// CGO 07 // CHAT ROOMS — Messenger-style split layout with KAMTEAM theme.
// Isolated module: no other m_*.js file is touched. The admin manages rooms,
// picks members, and messages inline. Polls every 1.5s while the tab is
// visible (document.hidden pauses it); true realtime (SSE/WebSockets) is a
// FOLLOW-UP. Client-portal view: FOLLOW-UP (not built here).
import { h, pageHead, formModal, toast, simpleTable, modal } from '../../shared/ui/ui.js';
import { app, get, post } from '../../shared/ui/core.js';

// ── KAMTEAM palette ──
const T = {
  ink:    '#1A1917',
  orange: '#F2651F',
  stone:  '#625E57',
  sand:   '#EFE8DB',
  sandLt: '#F7F2E6',
  line:   '#D8D2C4',
  hilit:  '#E8DFC8',
  white:  '#FFFFFF',
  green:  '#34A853',
};

const ROOM_KINDS = [
  { value: 'Mixed',    label: 'MIXED (STAFF + CLIENTS)' },
  { value: 'Internal', label: 'INTERNAL (STAFF ONLY)'   },
  { value: 'Client',   label: 'CLIENT (ONE CLIENT + STAFF)' },
];
const MEMBER_ROLES = ['Owner', 'Moderator', 'Member', 'ReadOnly'];
const POLL_MS = 1500;
const POLL_HIDDEN_MS = 10000;

export async function chat(el, params) {
  const manage = app.can('cgo.chat.manage');

  el.append(pageHead('CGO // 07 // CHAT ROOMS', 'Messages', 'inbox', [
    manage ? h('button', { class: 'primary', on: { click: () => createRoom(refreshList) } }, '+ NEW ROOM') : null,
  ]));

  // ── Two-pane shell ──
  const aside = h('aside', {
    style: panelStyle({
      width: '340px', background: T.sandLt, borderRight: `1px solid ${T.line}`,
    }),
  });
  const main = h('section', {
    style: panelStyle({ flex: '1', background: T.sand, minWidth: '0' }),
  });
  const shell = h('div', {
    style: {
      display: 'flex', height: 'calc(100vh - 230px)', minHeight: '520px',
      border: `1px solid ${T.line}`, borderRadius: '10px', overflow: 'hidden',
      background: T.white, marginTop: '12px', boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
    },
  }, aside, main);
  el.append(shell);

  // ── State ──
  let rooms = [];
  let activeId = params[0] ? Number(params[0]) : null;
  let pollHandle = null;

  const refreshList = async () => {
    try {
      const r = await get('chat', 'list_rooms', {});
      rooms = r.rows || [];
    } catch (e) { toast(e.message, 'err'); return; }
    if (activeId && !rooms.find((x) => Number(x.CRMid1) === activeId)) activeId = null;
    if (!activeId && rooms.length) activeId = Number(rooms[0].CRMid1);
    renderList();
    renderMain();
  };

  const renderList = () => {
    aside.replaceChildren();
    const search = h('input', {
      placeholder: 'Search rooms…',
      style: {
        border: 'none', background: T.white, padding: '10px 14px',
        margin: '12px', borderRadius: '20px', outline: 'none', fontSize: '13px',
        color: T.ink, boxShadow: `inset 0 0 0 1px ${T.line}`,
      },
    });
    aside.append(search);

    const list = h('div', { style: { overflowY: 'auto', flex: '1' } });
    aside.append(list);

    const draw = (q = '') => {
      list.replaceChildren();
      const ql = q.toLowerCase();
      const filtered = rooms.filter((r) => !ql || (r.Name1 || '').toLowerCase().includes(ql));
      if (!filtered.length) {
        list.append(h('div', {
          style: { padding: '24px', textAlign: 'center', color: T.stone, fontSize: '13px' },
        }, rooms.length ? 'NO MATCHES' : 'NO ROOMS YET'));
        return;
      }
      for (const r of filtered) {
        const isActive = Number(r.CRMid1) === activeId;
        const row = h('div', {
          style: {
            display: 'flex', gap: '12px', padding: '12px 16px', cursor: 'pointer',
            borderBottom: `1px solid ${T.line}`, alignItems: 'center',
            background: isActive ? T.hilit : 'transparent',
            opacity: r.Status1 === 'Archived' ? '0.55' : '1',
          },
          on: {
            click: () => { activeId = Number(r.CRMid1); renderList(); renderMain(); },
            mouseenter: (e) => { if (!isActive) e.currentTarget.style.background = T.sand; },
            mouseleave: (e) => { if (!isActive) e.currentTarget.style.background = 'transparent'; },
          },
        },
          avatar(r.Name1 || '?'),
          h('div', { style: { flex: '1', minWidth: '0' } },
            h('div', {
              style: {
                fontWeight: '600', color: T.ink, fontSize: '14px',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              },
            }, r.Name1),
            h('div', {
              style: { fontSize: '11px', color: T.stone, marginTop: '3px', letterSpacing: '0.3px' },
            }, `${r.Kind1.toUpperCase()} · ${r.members || 0} MEMBERS · ${r.messages || 0} MSG`),
          ),
          r.Status1 === 'Archived'
            ? h('span', { style: { fontSize: '9px', color: T.stone, letterSpacing: '0.5px' } }, 'ARCH')
            : null,
        );
        list.append(row);
      }
    };
    draw();
    search.addEventListener('input', () => draw(search.value));
  };

  const renderMain = () => {
    main.replaceChildren();
    if (pollHandle) { clearTimeout(pollHandle); pollHandle = null; }

    if (!activeId) {
      main.append(h('div', {
        style: {
          flex: '1', display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: T.stone, fontSize: '14px', flexDirection: 'column', gap: '10px',
        },
      },
        h('div', { style: { fontSize: '48px', opacity: '0.4' } }, '💬'),
        h('div', {}, 'Pick a room on the left — or create one.'),
      ));
      return;
    }
    const room = rooms.find((r) => Number(r.CRMid1) === activeId);
    if (!room) return;

    const canManage = app.can('cgo.chat.manage');
    const canSend = app.can('cgo.chat.send') && room.Status1 === 'Active';

    // ── Header ──
    const liveDot = h('span', {
      style: {
        display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%',
        background: T.green, marginRight: '6px', verticalAlign: 'middle',
      },
    });
    const liveLbl = h('span', {
      style: { fontSize: '11px', color: T.stone, letterSpacing: '0.3px' },
    }, `LIVE · polling ${POLL_MS}ms`);

    const header = h('div', {
      style: {
        display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 18px',
        background: T.white, borderBottom: `1px solid ${T.line}`, flexShrink: '0',
      },
    },
      avatar(room.Name1 || '?'),
      h('div', { style: { flex: '1', minWidth: '0' } },
        h('div', { style: { fontWeight: '600', color: T.ink, fontSize: '15px' } }, room.Name1),
        h('div', { style: { fontSize: '12px', color: T.stone, marginTop: '2px' } },
          `${room.Kind1} · ${room.members || 0} members · `, liveDot, liveLbl,
        ),
      ),
      canManage ? headBtn('MEMBERS', () => openMembers(room, refreshList)) : null,
      canManage ? headBtn('EDIT', () => editRoom(room, refreshList)) : null,
      canManage ? headBtn(room.Status1 === 'Active' ? 'ARCHIVE' : 'REACTIVATE', async () => {
        await post('chat', 'update_room', { CRMid1: room.CRMid1, Status1: room.Status1 === 'Active' ? 'Archived' : 'Active' });
        toast(room.Status1 === 'Active' ? 'ARCHIVED' : 'REACTIVATED');
        refreshList();
      }) : null,
    );
    main.append(header);

    // ── Stream ──
    const stream = h('div', {
      style: {
        flex: '1', overflowY: 'auto', padding: '18px 20px', display: 'flex',
        flexDirection: 'column', gap: '2px', background: T.sand,
      },
    });
    main.append(stream);

    // ── Compose ──
    const ta = h('textarea', {
      placeholder: canSend ? 'Type a message… (Enter sends, Shift+Enter newline)' : 'READ-ONLY',
      disabled: !canSend || null,
      rows: 1,
      style: {
        flex: '1', border: `1px solid ${T.line}`, borderRadius: '20px',
        padding: '10px 14px', resize: 'none', outline: 'none', fontFamily: 'inherit',
        fontSize: '14px', background: canSend ? T.white : T.sandLt, color: T.ink,
        maxHeight: '120px', lineHeight: '1.4',
      },
    });
    const sendBtn = h('button', {
      disabled: !canSend || null,
      title: 'Send (Enter)',
      style: {
        background: canSend ? T.orange : T.line, color: canSend ? T.white : T.stone,
        border: 'none', borderRadius: '50%', width: '42px', height: '42px',
        cursor: canSend ? 'pointer' : 'not-allowed', fontSize: '18px', fontWeight: 'bold',
        flexShrink: '0', display: 'flex', alignItems: 'center', justifyContent: 'center',
      },
      on: { click: () => doSend() },
    }, '➤');
    const compose = h('div', {
      style: {
        display: 'flex', gap: '10px', padding: '12px 16px',
        background: T.white, borderTop: `1px solid ${T.line}`, alignItems: 'flex-end',
        flexShrink: '0',
      },
    }, ta, sendBtn);
    main.append(compose);

    // ── Polling + render ──
    let lastId = 0;
    let dead = false;
    let lastKey = null;
    const myUid = Number(app.me?.Uid1 || 0);
    const atBottom = () => (stream.scrollHeight - stream.scrollTop - stream.clientHeight) < 80;

    const paintMsg = (m) => {
      const mine = m.AuthorKind1 === 'STAFF' && Number(m.Uid1) === myUid;
      const who = m.AuthorKind1 === 'STAFF' ? (m.StaffName || '—') : (m.ClientName || '—');
      const key = `${m.AuthorKind1}:${m.Uid1 || m.CLIid1 || ''}`;
      const showName = !mine && key !== lastKey;
      lastKey = key;

      const bubble = h('div', {
        style: {
          maxWidth: '72%', padding: '8px 12px',
          background: mine ? T.orange : T.white,
          color: mine ? T.white : T.ink,
          border: mine ? 'none' : `1px solid ${T.line}`,
          borderRadius: mine ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
          fontSize: '14px', lineHeight: '1.4', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
          boxShadow: '0 1px 1px rgba(0,0,0,0.04)',
        },
      }, m.Body1);

      const time = (m.CMSdate1 || '').slice(11, 16);
      const meta = h('div', {
        style: {
          fontSize: '10px', color: T.stone, marginTop: '3px',
          padding: mine ? '0 6px 0 0' : '0 0 0 6px',
        },
      }, time);

      const col = h('div', {
        style: {
          display: 'flex', flexDirection: 'column',
          alignItems: mine ? 'flex-end' : 'flex-start',
          marginTop: showName ? '10px' : '2px',
        },
      },
        showName
          ? h('div', {
              style: {
                fontSize: '11px', color: T.stone, marginBottom: '3px',
                padding: '0 6px', fontWeight: '500',
              },
            }, who)
          : null,
        bubble, meta,
      );
      stream.append(col);
    };

    const poll = async () => {
      if (dead) return;
      if (document.hidden) {
        pollHandle = setTimeout(poll, POLL_HIDDEN_MS);
        return;
      }
      try {
        const r = await get('chat', 'list_messages', { CRMid1: room.CRMid1, after: lastId });
        if ((r.rows || []).length) {
          const stick = atBottom() || lastId === 0;
          for (const m of r.rows) { paintMsg(m); lastId = Math.max(lastId, Number(m.CMSid1)); }
          if (stick) stream.scrollTop = stream.scrollHeight;
        }
      } catch (e) { /* silent; next tick retries */ }
      pollHandle = setTimeout(poll, POLL_MS);
    };

    const doSend = async () => {
      const body = (ta.value || '').trim();
      if (!body || !canSend) return;
      try {
        await post('chat', 'send_message', { CRMid1: room.CRMid1, Body1: body });
        ta.value = '';
        ta.style.height = 'auto';
        poll();
      } catch (e) { toast(e.message, 'err'); }
    };

    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); doSend(); }
    });
    ta.addEventListener('input', () => {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 120) + 'px';
    });

    // Stop polling when `main` leaves the DOM (tab change, drawer close).
    const obs = new MutationObserver(() => {
      if (!document.body.contains(main)) {
        dead = true;
        if (pollHandle) clearTimeout(pollHandle);
        obs.disconnect();
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });

    poll();
    setTimeout(() => ta.focus(), 50);
  };

  refreshList();
}

// ── Helpers ──
function panelStyle(extra) {
  return { display: 'flex', flexDirection: 'column', overflow: 'hidden', ...extra };
}

function headBtn(label, onClick) {
  return h('button', {
    class: 'small',
    style: {
      background: 'transparent', border: `1px solid ${T.line}`, color: T.stone,
      padding: '6px 10px', borderRadius: '6px', fontSize: '11px', letterSpacing: '0.3px',
      cursor: 'pointer',
    },
    on: { click: onClick },
  }, label);
}

function avatar(name) {
  const letter = (name || '?').trim().charAt(0).toUpperCase() || '?';
  const palette = ['#F2651F', '#625E57', '#8A9A5B', '#2E7E8E', '#B88A3B', '#9A5C9F'];
  const hash = Array.from(name || '').reduce((a, c) => a + c.charCodeAt(0), 0);
  return h('div', {
    style: {
      width: '40px', height: '40px', borderRadius: '50%',
      background: palette[hash % palette.length], color: '#FFFFFF',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontWeight: '600', fontSize: '16px', flexShrink: '0',
    },
  }, letter);
}

// ── Room create / edit ──
async function createRoom(onDone) {
  formModal({
    title: 'NEW CHAT ROOM',
    fields: [
      { name: 'Name1',    label: 'Room name', required: true, full: true },
      { name: 'Kind1',    label: 'Kind', type: 'select', options: ROOM_KINDS, value: 'Mixed' },
      { name: 'Purpose1', label: 'Purpose (optional)', type: 'textarea', full: true },
    ],
    submitLabel: 'CREATE →',
    onSubmit: async (v) => {
      await post('chat', 'create_room', v);
      toast('ROOM CREATED');
      onDone && onDone();
    },
  });
}

function editRoom(room, onDone) {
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
      onDone && onDone();
    },
  });
}

// ── Members modal ──
function openMembers(room, onDone) {
  const body = h('div', {});
  const render = async () => {
    body.replaceChildren();
    let data;
    try { data = await get('chat', 'list_members', { CRMid1: room.CRMid1 }); }
    catch (e) { body.append(h('div', { class: 'banner red' }, e.message)); return; }
    const manage = app.can('cgo.chat.manage');
    const refresh = () => { render(); onDone && onDone(); };

    body.append(h('h4', {}, `STAFF // ${data.staff.length}`));
    body.append(simpleTable(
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
      data.staff, { empty: 'NO STAFF ASSIGNED' }
    ));
    if (manage) body.append(h('button', { on: { click: () => pickStaff(room.CRMid1, refresh) } }, 'ADD STAFF →'));

    body.append(h('h4', { style: { marginTop: '16px' } }, `CLIENTS // ${data.clients.length}`));
    body.append(simpleTable(
      [
        { key: 'Code1', label: 'CODE', mono: true },
        { key: 'Name', label: 'COMPANY' },
        { key: 'Role1', label: 'ROOM ROLE' },
        ...(manage ? [{ label: '', render: (m) => h('button', {
          class: 'small',
          on: { click: async () => { await post('chat', 'remove_member', { CMBid1: m.CMBid1 }); toast('REMOVED'); refresh(); } },
        }, 'REMOVE') }] : []),
      ],
      data.clients, { empty: 'NO CLIENTS ASSIGNED' }
    ));
    if (manage && room.Kind1 !== 'Internal') {
      body.append(h('button', { on: { click: () => pickClients(room.CRMid1, refresh) } }, 'ADD CLIENT →'));
    }
  };
  render();
  modal({ title: `MEMBERS // ${room.Name1}`, wide: true, body });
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
      h('span', { class: 'chip ink', style: { fontFamily: 'monospace' } }, c.Code1),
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
