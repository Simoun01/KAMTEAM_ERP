<?php
// CGO // CHAT ROOMS — group chat configuration for clients and employees.
// Isolated endpoint: does not touch existing CGO flows. CGO (cgo.chat.manage) creates rooms and
// assigns members (clients + staff). Members (cgo.chat.view) read messages in rooms they belong
// to; portal/client-side send flows are future work (see FOLLOW-UP note in m_chat.js).
declare(strict_types=1);
const APP_SYSTEM = 'cgo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cgo.php';

$user   = require_login();
$action = (string) ($_GET['action'] ?? input()['action'] ?? '');

/** The caller sees this room if they have cgo.chat.manage OR are an active STAFF member of it. */
function chat_can_see(int $uid, int $crm): bool
{
    if (can('cgo.chat.manage')) {
        return true;
    }
    return (bool) db_val(
        "SELECT 1 FROM cgo_chatmembers_tb1
          WHERE CRMid1 = ? AND Kind1 = 'STAFF' AND MemberUid1 = ? AND Status1 = 'Active'",
        [$crm, $uid]
    );
}

switch ($action) {

    // ----------- ROOMS -----------
    case 'list_rooms':
        require_perm('cgo.chat.view');
        $uid = (int) $user['Uid1'];
        $sql = can('cgo.chat.manage')
            ? "SELECT r.*,
                      (SELECT COUNT(*) FROM cgo_chatmembers_tb1 m WHERE m.CRMid1 = r.CRMid1 AND m.Status1 = 'Active') AS members,
                      (SELECT COUNT(*) FROM cgo_chatmessages_tb1 x WHERE x.CRMid1 = r.CRMid1 AND x.Status1 = 'Sent') AS messages
                 FROM cgo_chatrooms_tb1 r
                 ORDER BY r.Status1 ASC, r.CRMdate1 DESC"
            : "SELECT r.*,
                      (SELECT COUNT(*) FROM cgo_chatmembers_tb1 m2 WHERE m2.CRMid1 = r.CRMid1 AND m2.Status1 = 'Active') AS members,
                      (SELECT COUNT(*) FROM cgo_chatmessages_tb1 x WHERE x.CRMid1 = r.CRMid1 AND x.Status1 = 'Sent') AS messages
                 FROM cgo_chatrooms_tb1 r
                 JOIN cgo_chatmembers_tb1 m ON m.CRMid1 = r.CRMid1
                WHERE m.Kind1 = 'STAFF' AND m.MemberUid1 = ? AND m.Status1 = 'Active' AND r.Status1 = 'Active'
                ORDER BY r.CRMdate1 DESC";
        $rows = can('cgo.chat.manage') ? db_all($sql) : db_all($sql, [$uid]);
        json_out(['rows' => $rows]);

    case 'create_room':
        require_perm('cgo.chat.manage');
        $v = input();
        $name = trim((string) ($v['Name1'] ?? ''));
        if ($name === '' || mb_strlen($name) > 120) {
            json_error('ROOM NAME IS REQUIRED (1-120 CHARS)', 422);
        }
        $kind = in_array(($v['Kind1'] ?? 'Mixed'), ['Mixed', 'Internal', 'Client'], true) ? $v['Kind1'] : 'Mixed';
        $crm = db_insert('cgo_chatrooms_tb1', [
            'Uid1'     => (int) $user['Uid1'],
            'Name1'    => $name,
            'Purpose1' => $v['Purpose1'] ? mb_substr((string) $v['Purpose1'], 0, 300) : null,
            'Kind1'    => $kind,
        ]);
        // Creator joins as Owner automatically.
        db_insert('cgo_chatmembers_tb1', [
            'CRMid1'     => $crm,
            'Kind1'      => 'STAFF',
            'MemberUid1' => (int) $user['Uid1'],
            'Role1'      => 'Owner',
            'Uid1'       => (int) $user['Uid1'],
        ]);
        json_out(['CRMid1' => $crm]);

    case 'update_room':
        require_perm('cgo.chat.manage');
        $v = input();
        $crm = (int) ($v['CRMid1'] ?? 0);
        if (!$crm || !db_val('SELECT 1 FROM cgo_chatrooms_tb1 WHERE CRMid1 = ?', [$crm])) {
            json_error('ROOM NOT FOUND', 404);
        }
        $patch = [];
        if (isset($v['Name1']))    { $patch['Name1']    = mb_substr(trim((string) $v['Name1']), 0, 120); }
        if (isset($v['Purpose1'])) { $patch['Purpose1'] = $v['Purpose1'] === '' ? null : mb_substr((string) $v['Purpose1'], 0, 300); }
        if (isset($v['Kind1']) && in_array($v['Kind1'], ['Mixed', 'Internal', 'Client'], true)) {
            $patch['Kind1'] = $v['Kind1'];
        }
        if (isset($v['Status1']) && in_array($v['Status1'], ['Active', 'Archived'], true)) {
            $patch['Status1'] = $v['Status1'];
        }
        if ($patch) {
            db_update('cgo_chatrooms_tb1', 'CRMid1', $crm, $patch);
        }
        json_out(['ok' => true]);

    // ----------- MEMBERS -----------
    case 'list_members':
        $crm = (int) ($_GET['CRMid1'] ?? 0);
        if (!$crm || !chat_can_see((int) $user['Uid1'], $crm)) {
            json_error('ROOM NOT ALLOWED', 403);
        }
        $staff = db_all(
            "SELECT m.CMBid1, m.Kind1, m.Role1, m.Status1, m.CMBdate1,
                    u.Uid1 AS MemberUid1, u.Unamefull1 AS Name, u.Utype1 AS Role, u.Uemail1 AS Email
               FROM cgo_chatmembers_tb1 m
               JOIN users_tb1 u ON u.Uid1 = m.MemberUid1
              WHERE m.CRMid1 = ? AND m.Kind1 = 'STAFF' AND m.Status1 = 'Active'
              ORDER BY u.Unamefull1 ASC",
            [$crm]
        );
        $clients = db_all(
            "SELECT m.CMBid1, m.Kind1, m.Role1, m.Status1, m.CMBdate1,
                    c.CLIid1, c.Code1, c.Company1 AS Name
               FROM cgo_chatmembers_tb1 m
               JOIN cgo_clients_tb1 c ON c.CLIid1 = m.CLIid1
              WHERE m.CRMid1 = ? AND m.Kind1 = 'CLIENT' AND m.Status1 = 'Active'
              ORDER BY c.Company1 ASC",
            [$crm]
        );
        json_out(['staff' => $staff, 'clients' => $clients]);

    case 'add_member':
        require_perm('cgo.chat.manage');
        $v   = input();
        $crm = (int) ($v['CRMid1'] ?? 0);
        $kind = in_array(($v['Kind1'] ?? ''), ['STAFF', 'CLIENT'], true) ? $v['Kind1'] : null;
        if (!$crm || !$kind || !db_val('SELECT 1 FROM cgo_chatrooms_tb1 WHERE CRMid1 = ?', [$crm])) {
            json_error('ROOM/KIND INVALID', 422);
        }
        $role = in_array(($v['Role1'] ?? 'Member'), ['Owner', 'Moderator', 'Member', 'ReadOnly'], true) ? $v['Role1'] : 'Member';
        if ($kind === 'STAFF') {
            $muid = (int) ($v['MemberUid1'] ?? 0);
            if (!$muid || !db_val("SELECT 1 FROM users_tb1 WHERE Uid1 = ? AND Ustats1 = 'Active'", [$muid])) {
                json_error('STAFF USER NOT FOUND', 422);
            }
            if (db_val("SELECT 1 FROM cgo_chatmembers_tb1 WHERE CRMid1 = ? AND Kind1 = 'STAFF' AND MemberUid1 = ? AND Status1 = 'Active'", [$crm, $muid])) {
                json_error('ALREADY A MEMBER', 409);
            }
            $id = db_insert('cgo_chatmembers_tb1', [
                'CRMid1' => $crm, 'Kind1' => 'STAFF', 'MemberUid1' => $muid, 'Role1' => $role, 'Uid1' => (int) $user['Uid1'],
            ]);
        } else {
            $cli = (int) ($v['CLIid1'] ?? 0);
            if (!$cli || !db_val('SELECT 1 FROM cgo_clients_tb1 WHERE CLIid1 = ?', [$cli])) {
                json_error('CLIENT NOT FOUND', 422);
            }
            if (db_val("SELECT 1 FROM cgo_chatmembers_tb1 WHERE CRMid1 = ? AND Kind1 = 'CLIENT' AND CLIid1 = ? AND Status1 = 'Active'", [$crm, $cli])) {
                json_error('ALREADY A MEMBER', 409);
            }
            $id = db_insert('cgo_chatmembers_tb1', [
                'CRMid1' => $crm, 'Kind1' => 'CLIENT', 'CLIid1' => $cli, 'Role1' => $role, 'Uid1' => (int) $user['Uid1'],
            ]);
        }
        json_out(['CMBid1' => $id]);

    case 'remove_member':
        require_perm('cgo.chat.manage');
        $v   = input();
        $mb  = (int) ($v['CMBid1'] ?? 0);
        if (!$mb || !db_val('SELECT 1 FROM cgo_chatmembers_tb1 WHERE CMBid1 = ?', [$mb])) {
            json_error('MEMBER ROW NOT FOUND', 404);
        }
        db_update('cgo_chatmembers_tb1', 'CMBid1', $mb, ['Status1' => 'Removed']);
        json_out(['ok' => true]);

    // ----------- MESSAGES (preview for the admin UI) -----------
    case 'list_messages':
        $crm = (int) ($_GET['CRMid1'] ?? 0);
        $after = (int) ($_GET['after'] ?? 0); // CMSid1 to fetch after (for polling)
        if (!$crm || !chat_can_see((int) $user['Uid1'], $crm)) {
            json_error('ROOM NOT ALLOWED', 403);
        }
        $rows = db_all(
            "SELECT x.CMSid1, x.CRMid1, x.AuthorKind1, x.Uid1, x.CLIid1, x.Body1, x.CMSdate1,
                    u.Unamefull1 AS StaffName, c.Company1 AS ClientName
               FROM cgo_chatmessages_tb1 x
               LEFT JOIN users_tb1 u ON u.Uid1 = x.Uid1
               LEFT JOIN cgo_clients_tb1 c ON c.CLIid1 = x.CLIid1
              WHERE x.CRMid1 = ? AND x.Status1 = 'Sent' AND x.CMSid1 > ?
              ORDER BY x.CMSid1 ASC
              LIMIT 500",
            [$crm, $after]
        );
        json_out(['rows' => $rows]);

    case 'send_message':
        require_perm('cgo.chat.send');
        $v    = input();
        $crm  = (int) ($v['CRMid1'] ?? 0);
        $body = trim((string) ($v['Body1'] ?? ''));
        if (!$crm || !chat_can_see((int) $user['Uid1'], $crm)) {
            json_error('ROOM NOT ALLOWED', 403);
        }
        if ($body === '' || mb_strlen($body) > 4000) {
            json_error('MESSAGE 1-4000 CHARS', 422);
        }
        // Block ReadOnly members.
        $role = db_val(
            "SELECT Role1 FROM cgo_chatmembers_tb1
              WHERE CRMid1 = ? AND Kind1 = 'STAFF' AND MemberUid1 = ? AND Status1 = 'Active'",
            [$crm, (int) $user['Uid1']]
        );
        if ($role === 'ReadOnly' && !can('cgo.chat.manage')) {
            json_error('READ-ONLY IN THIS ROOM', 403);
        }
        $id = db_insert('cgo_chatmessages_tb1', [
            'CRMid1'      => $crm,
            'Uid1'        => (int) $user['Uid1'],
            'CLIid1'      => null,
            'AuthorKind1' => 'STAFF',
            'Body1'       => $body,
        ]);
        json_out(['CMSid1' => $id]);

    // ----------- Pickers for the admin UI -----------
    case 'pick_staff':
        require_perm('cgo.chat.manage');
        $q = '%' . str_replace(['%', '_'], ['\%', '\_'], (string) ($_GET['q'] ?? '')) . '%';
        $rows = db_all(
            "SELECT Uid1, Unamefull1 AS Name, Utype1 AS Role, Uemail1 AS Email
               FROM users_tb1
              WHERE Ustats1 = 'Active' AND Utype1 NOT IN ('CLIENT','PARTNER')
                AND (Unamefull1 LIKE ? OR Uemail1 LIKE ?)
              ORDER BY Unamefull1 ASC
              LIMIT 200",
            [$q, $q]
        );
        json_out(['rows' => $rows]);

    case 'pick_clients':
        require_perm('cgo.chat.manage');
        $q = '%' . str_replace(['%', '_'], ['\%', '\_'], (string) ($_GET['q'] ?? '')) . '%';
        $rows = db_all(
            "SELECT CLIid1, Code1, Company1 AS Name
               FROM cgo_clients_tb1
              WHERE Company1 LIKE ? OR Code1 LIKE ?
              ORDER BY Company1 ASC
              LIMIT 200",
            [$q, $q]
        );
        json_out(['rows' => $rows]);
}

json_error('UNKNOWN ACTION', 400);
