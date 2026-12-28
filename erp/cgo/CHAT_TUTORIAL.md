# CGO // 07 // CHAT ROOMS — Install & Usage Tutorial

A step-by-step guide to add the chatbox feature to the CGO Growth Desk, then designate which clients and employees can see and talk to each other.

The feature is additive: no existing CGO table, API, module, or flow is modified.

---

## Part A — One-time install (admin)

**Do this once per database** (your local XAMPP DB *and* your Supabase DB count as two separate installs).

### A1. Run the migration

Pick the file that matches the database you're installing into:

| Database | Migration file | How to run it |
| --- | --- | --- |
| Supabase / Postgres | [`erp/cgo/sql/chat_rooms.postgres.sql`](sql/chat_rooms.postgres.sql) | Open the Supabase SQL editor → paste the file → **RUN**. |
| XAMPP / MariaDB / MySQL | [`erp/cgo/sql/chat_rooms.sql`](sql/chat_rooms.sql) | phpMyAdmin → select `ERP_num2020` → **Import** → upload the file → **Go**. |

> ⚠️ **Running the MySQL file in Supabase fails** with `ERROR: 42601: syntax error at or near "utf8mb4"`. The two files are not interchangeable.

It creates three tables and nothing else:

- `cgo_chatrooms_tb1` — one row per chat room (group chat)
- `cgo_chatmembers_tb1` — who belongs to each room (staff + clients)
- `cgo_chatmessages_tb1` — the actual messages

**Rollback** (if ever needed):
```sql
DROP TABLE cgo_chatmessages_tb1;
DROP TABLE cgo_chatmembers_tb1;
DROP TABLE cgo_chatrooms_tb1;
```

### A2. Confirm the permissions registered

The file [`erp/shared/perms.php`](../shared/perms.php) now contains three new keys (added in the CGO block, right after `cgo.kpi.targets`):

```php
'cgo.chat.view'   => ['View chat rooms they belong to', [...]],
'cgo.chat.manage' => ['Create chat rooms and assign members', ['CGO', 'CEO']],
'cgo.chat.send'   => ['Send messages in chat rooms', [...]],
```

Nothing else to configure — anyone with the default CGO/CEO/staff roles picks them up automatically on next login.

### A3. Reload the Growth Desk

Hard-reload `/erp/cgo/` in the browser (Ctrl+Shift+R). You should now see a seventh tab:

```
00 OVERVIEW · 01 CLIENTS · 02 PIPELINE · 03 PROPOSALS · 04 CONTRACTS · 05 GROWTH PARTNERSHIP · 06 KPI CLOSE · 07 CHAT ROOMS
```

If the tab is missing, check:

1. Browser cache — hard reload.
2. The user has `cgo.chat.view` — try with the CGO login.
3. `app.js` imports `chat` from `./m_chat.js` and lists `{ id: 'chat', code: '07', ... }` in `modules` ([erp/cgo/js/app.js:10,23](js/app.js#L10)).

---

## Part B — Day-to-day use (CGO / manager)

### B1. Create a room

1. Open **07 CHAT ROOMS**.
2. Click **NEW ROOM →**.
3. Fill in:
   - **Room name** — e.g. *"Acme Corp — onboarding"*.
   - **Kind** — pick one:
     - **MIXED** — staff + clients in the same room (default for client-facing work).
     - **INTERNAL** — staff only (no client picker inside).
     - **CLIENT** — one client's room with its account team.
   - **Purpose** — short line shown in the rooms list (optional).
4. **CREATE →**. The room opens in a drawer with two tabs: **MEMBERS** and **CHAT PREVIEW**.

> The creator is auto-joined as **Owner**.

### B2. Add staff

In the drawer → **MEMBERS** tab → scroll to **STAFF // N** → **ADD STAFF →**.

1. Pick the **ROOM ROLE** at the top:
   - **Owner** — same control as the creator (future: delete the room).
   - **Moderator** — reserved (future: hide messages).
   - **Member** — read + send (default).
   - **ReadOnly** — can read but cannot post.
2. Tick one or more staff from the list.
3. **ADD →**. Toast confirms how many were added.

### B3. Add clients

Same panel → **CLIENTS // N** → **ADD CLIENT →**.

- The client picker is **hidden for INTERNAL rooms** (staff-only).
- A client you add here only sees this room *from the client portal* (portal-side view is not shipped yet — see [Known limits](#part-d--known-limits)).

### B4. Preview the chat

Drawer → **CHAT PREVIEW** tab.

- Type in the textarea → **Enter** sends, **Shift+Enter** inserts a newline.
- New messages poll every 3.5 seconds (automatic; stops the moment you close the drawer).
- Staff messages carry a dark **STAFF** chip; client messages (once the portal side is live) will carry an orange **CLIENT** chip.
- If you don't have `cgo.chat.send`, the textarea is greyed out and labeled `READ-ONLY (NO cgo.chat.send PERMISSION)`.

### B5. Archive or reactivate a room

In the drawer header → **ARCHIVE →** (or **REACTIVATE →** on an archived room). Archived rooms stay in the list with a greyed-out `Archived` chip and are hidden from members who don't manage this tab.

---

## Part C — Permission model at a glance

| Role | `cgo.chat.view` | `cgo.chat.manage` | `cgo.chat.send` | What they can do |
| --- | --- | --- | --- | --- |
| CGO, CEO | ✅ | ✅ | ✅ | See every room; create / edit / archive; add / remove members; chat. |
| SALES, ACCTMGR, COO, CFO, CTO, CHRO, PM, DIVMGR, STAFF | ✅ | — | ✅ | See **only rooms they're a member of**; chat in those rooms. |
| CLIENT, PARTNER (portal) | — | — | — | Not yet wired — see [Known limits](#part-d--known-limits). |

The server enforces this in [`erp/cgo/api/chat.php`](api/chat.php) via `chat_can_see()` and `require_perm()`. Per-row scope (member-of-this-room) is checked on every API call; nothing is trusted from the client.

---

## Part D — Known limits (today)

These are deliberate scope cuts, not bugs:

1. **Client portal view not built.** The API (`AuthorKind1 = 'CLIENT'`, `CLIid1` columns) is ready, but `/portal/` has no chat module yet. A client added to a room cannot see or post from the portal until that module exists. **Workaround until then**: use the CGO preview as an internal-only chat.
2. **Polling, not websockets.** Chat preview refreshes every 3.5s. Fine for admin preview; too chatty for 50+ live users. Swap for Supabase Realtime (or a websocket) before heavy production use.
3. **No message delete / edit / react.** `Status1 = 'Hidden'` exists on `cgo_chatmessages_tb1` for a future moderator hide — no UI yet.
4. **No unread counter / notifications.** Users must open the tab to see new messages.
5. **No attachments.** Plain text only, 4000 chars max per message (enforced server-side).

---

## Part E — How to extend (for the next developer)

- **Add a column** — write an ALTER migration in `erp/cgo/sql/` (two files: one for MySQL, one for Postgres). Never edit the table live.
- **Add a new API action** — open a new `case` in `chat.php`. Follow the existing pattern: `require_perm()`, then validate with `input()`, then `db_insert`/`db_update`, then `json_out()`.
- **Add a UI button** — drop it inside `renderMembers()` or `renderChat()` in [`m_chat.js`](js/m_chat.js). Call `get`/`post` from `shared/ui/core.js`. Don't import anything new — the existing imports cover `h`, `drawer`, `modal`, `simpleTable`, `toast`.
- **Enforce a new rule** — add it to `chat_can_see()` (visibility) or create a new server-side check beside `require_perm()` (writes).
- **Hook it into the portal** — build a new module in `/portal/js/` that reuses the same `chat.list_messages` / `chat.send_message` endpoints. The server already distinguishes `STAFF` vs `CLIENT` callers from the session; the only thing to wire is the client-session check in `chat_can_see()` for `Kind1 = 'CLIENT'` membership.

---

## File map

| Layer | File |
| --- | --- |
| Postgres schema (Supabase) | [`erp/cgo/sql/chat_rooms.postgres.sql`](sql/chat_rooms.postgres.sql) |
| MySQL schema (XAMPP) | [`erp/cgo/sql/chat_rooms.sql`](sql/chat_rooms.sql) |
| API | [`erp/cgo/api/chat.php`](api/chat.php) |
| UI module | [`erp/cgo/js/m_chat.js`](js/m_chat.js) |
| Tab registration | [`erp/cgo/js/app.js`](js/app.js) (two lines) |
| Permissions | [`erp/shared/perms.php`](../shared/perms.php) (three keys in the CGO block) |
