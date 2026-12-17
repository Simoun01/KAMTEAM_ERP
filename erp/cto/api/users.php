<?php
// CTO System Control - 01 // USERS & ACCESS (KT-IT-003): users, permission editor with SoD checks,
// MFA reset, log out everywhere, pending-staff activation, joiner / mover / leaver tasks + revoke checklist.
declare(strict_types=1);
const APP_SYSTEM = 'cto';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cto.php';

$user = require_login();
const USER_STATUSES = ['Pending', 'Active', 'Suspended', 'Disabled'];

function temp_password(): string
{
    // Small letters and digits only: it is read out by phone, so no capitals to get wrong. No look-alikes (i l o 0 1).
    // 31 characters x 20 = about 99 bits, and it must be changed at the first sign-in.
    $alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
    $parts = [];
    for ($p = 0; $p < 4; $p++) {
        $s = '';
        for ($i = 0; $i < 5; $i++) {
            $s .= $alphabet[random_int(0, strlen($alphabet) - 1)];
        }
        $parts[] = $s;
    }
    return implode('-', $parts); // 23 characters, shown once, Umust1 = 1 forces a change
}

function hash_pw(string $pw): string
{
    return password_hash($pw, defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_DEFAULT);
}

function load_user(int $id): array
{
    $u = db_one('SELECT u.*, e.EMPid1, e.Title1, e.Division1, e.Status1 AS EmpStatus1, e.Start1, e.Exit1 FROM users_tb1 u LEFT JOIN chro_employees_tb1 e ON e.AccountUid1 = u.Uid1 WHERE u.Uid1 = ?', [$id]);
    if (!$u) {
        json_error('USER NOT FOUND', 404);
    }
    return $u;
}

function public_user(array $u): array
{
    $perms = json_decode((string) $u['Upermission1'], true) ?: [];
    static $dbNow = null; // the lock time is compared on the database clock that set it
    $dbNow ??= (string) db_val("SELECT DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')");
    return [
        'Uid1' => (int) $u['Uid1'], 'Uname1' => $u['Uname1'], 'Unamefull1' => $u['Unamefull1'], 'Utype1' => $u['Utype1'], 'Ustats1' => $u['Ustats1'], 'Uemail1' => $u['Uemail1'],
        'Ulocation1' => $u['Ulocation1'], 'mfa' => $u['Umfa1'] !== null && $u['Umfa1'] !== '' ? 1 : 0, 'Ufails1' => (int) $u['Ufails1'], 'Ulock1' => $u['Ulock1'],
        'locked' => $u['Ulock1'] && substr((string) $u['Ulock1'], 0, 19) > $dbNow ? 1 : 0, 'Umust1' => (int) $u['Umust1'], 'Usess1' => (int) $u['Usess1'], 'Ulast1' => $u['Ulast1'], 'Udate1' => $u['Udate1'],
        'EMPid1' => $u['EMPid1'] ?? null, 'Title1' => $u['Title1'] ?? null, 'Division1' => $u['Division1'] ?? null, 'EmpStatus1' => $u['EmpStatus1'] ?? null,
        'perms' => $perms, 'sod' => sod_conflicts($perms),
        'extraPositions' => array_map(fn ($x) => $x + ['active' => extra_pos_active($x)], extra_positions((int) $u['Uid1'], false)),
    ];
}

function has_it_ack(array $u): bool
{
    $refs = ['users_tb1:' . $u['Uid1']];
    if (!empty($u['EMPid1'])) {
        $refs[] = 'chro_employees_tb1:' . $u['EMPid1'];
    }
    $in = implode(',', array_fill(0, count($refs), '?'));
    return (bool) db_val("SELECT 1 FROM files_tb1 WHERE Kind1 = 'IT Acknowledgment' AND Ref1 IN ($in) LIMIT 1", $refs);
}

function sod_exception(int $uid): bool
{
    return (bool) db_val("SELECT 1 FROM cto_security_tb1 WHERE Kind1 = 'Exception' AND Status1 = 'Approved' AND Ref1 = ? AND (Due1 IS NULL OR Due1 >= CURDATE())", ["users_tb1:$uid"]);
}

/** The company has one CEO: no second account may hold the role unless the current one is moved or disabled first. */
function only_one_ceo(string $role, int $exceptUid = 0): void
{
    if ($role === 'CEO' && ($n = db_val("SELECT Unamefull1 FROM users_tb1 WHERE Utype1 = 'CEO' AND Ustats1 <> 'Disabled' AND Uid1 <> ? ORDER BY Uid1 LIMIT 1", [$exceptUid]))) {
        json_error('THERE IS ONLY ONE CEO: ' . mb_strtoupper((string) $n) . ' // CHANGE THEIR ROLE OR DISABLE THAT ACCOUNT FIRST', 409);
    }
}

/** Keys the CTO cannot take off their own account, or nobody could undo it. */
const OWN_ACCESS_KEEP = ['cto.users.view', 'cto.users.manage'];

function not_self(int $id): void
{
    if ($id === me_id()) {
        json_error('NOBODY CHANGES THEIR OWN ACCESS // ASK ANOTHER ADMIN', 403);
    }
}

/** [task, partner, PARTNER login] for an ACCESS_GRANT task about a partner (online application or portal request). */
function partner_app_load(int $taskId): array
{
    $t = task_get($taskId);
    if (!$t || $t['Type1'] !== 'ACCESS_GRANT' || !preg_match('/^cgo_partners_tb1:(\d+)$/', (string) $t['Ref1'], $m)) {
        json_error('NOT A PARTNER ACCESS TASK', 404);
    }
    $ptr = db_one('SELECT * FROM cgo_partners_tb1 WHERE PTRid1 = ?', [(int) $m[1]]) ?? json_error('PARTNER NOT FOUND', 404);
    $pu = $ptr['PortalUid1'] ? db_one('SELECT Uid1, Uname1, Ustats1, Usess1, Utype1 FROM users_tb1 WHERE Uid1 = ?', [(int) $ptr['PortalUid1']]) : null;
    if ($pu && $pu['Utype1'] !== 'PARTNER') {
        json_error('LINKED LOGIN IS NOT A PARTNER ACCOUNT', 409);
    }
    return [$t, $ptr, $pu];
}

function access_sla(array $t): array
{
    $note = (string) $t['Note1'];
    $kind = $t['Type1'] === 'ACCESS_REVOKE' ? (stripos($note, 'urgent') !== false || stripos($t['Title1'], 'urgent') !== false ? 'Sudden exit (1 hour)' : 'Planned exit (end of last day)')
        : (stripos($note . $t['Title1'], 'role change') !== false ? 'Role change (2 working days)' : (stripos($note . $t['Title1'], 'extra access') !== false ? 'Extra access (1 working day)' : 'New hire (ready day one)'));
    return ['sla' => $kind];
}

try {
    $a = action(
        ['list', 'get', 'catalog', 'access_tasks', 'revoke_plan', 'partner_app'],
        ['partner_decide', 'create', 'client_login', 'role_set', 'perms_set', 'suspend', 'reactivate', 'activate', 'disable', 'mfa_reset', 'logout_everywhere', 'mark_exposed', 'unlock', 'reset_password',
         'revoke_step', 'access_done', 'position_decide']
    );
    $in = input();

    switch ($a) {
        case 'list':
            require_perm('cto.users.view');
            if (can('cto.users.manage')) {
                extra_positions_sweep(); // expired additional positions lose their keys (audited)
            }
            $p = list_paging(['name' => 'u.Unamefull1', 'role' => 'u.Utype1', 'status' => 'u.Ustats1', 'last' => 'u.Ulast1', 'id' => 'u.Uid1'], 'u.Unamefull1 ASC');
            $where = ['1=1'];
            $params = [];
            if (($q = trim((string) q('q', ''))) !== '') {
                $where[] = '(u.Unamefull1 LIKE ? OR u.Uname1 LIKE ? OR e.Title1 LIKE ?)';
                array_push($params, "%$q%", "%$q%", "%$q%");
            }
            if (($r = (string) q('role', '')) !== '' && in_array($r, ALL_ROLES, true)) {
                $where[] = 'u.Utype1 = ?';
                $params[] = $r;
            }
            if (($s = (string) q('status', '')) !== '' && in_array($s, USER_STATUSES, true)) {
                $where[] = 'u.Ustats1 = ?';
                $params[] = $s;
            }
            $flag = (string) q('flag', '');
            if ($flag === 'nomfa') {
                $where[] = "u.Umfa1 IS NULL AND u.Utype1 NOT IN ('CLIENT','PARTNER') AND u.Ustats1 = 'Active'";
            } elseif ($flag === 'locked') {
                $where[] = 'u.Ulock1 > NOW()';
            }
            $sel = 'u.*, e.EMPid1, e.Title1, e.Division1, e.Status1 AS EmpStatus1';
            $from = 'FROM users_tb1 u LEFT JOIN chro_employees_tb1 e ON e.AccountUid1 = u.Uid1 WHERE ' . implode(' AND ', $where);
            if ($flag === 'sod') {
                // SoD conflicts are computed in PHP from Upermission1, so filter first, then page
                $all = array_values(array_filter(array_map('public_user', db_all("SELECT $sel $from ORDER BY {$p['order']}", $params)), fn ($r) => $r['sod']));
                json_out(['rows' => array_slice($all, ($p['page'] - 1) * $p['per'], $p['per']), 'total' => count($all), 'page' => $p['page'], 'per' => $p['per']]);
            }
            $res = paged($sel, $from, $params, $p);
            $res['rows'] = array_map('public_user', $res['rows']);
            json_out($res);

        case 'get':
            require_perm('cto.users.view');
            $u = load_user(req_id());
            $out = public_user($u);
            $out['itAck'] = has_it_ack($u) ? 1 : 0;
            $out['sodException'] = sod_exception((int) $u['Uid1']) ? 1 : 0;
            $out['access'] = db_all("SELECT a.*, COALESCE(s.Name1, g.Name1, t.Name1) AS Target FROM cto_access_tb1 a
                LEFT JOIN cto_systems_tb1 s ON a.Ref1 = CONCAT('cto_systems_tb1:', s.SYSid1) LEFT JOIN cto_ghl_tb1 g ON a.Ref1 = CONCAT('cto_ghl_tb1:', g.GHLid1)
                LEFT JOIN cto_assets_tb1 t ON a.Ref1 = CONCAT('cto_assets_tb1:', t.ASTid1) WHERE a.HolderUid1 = ? ORDER BY a.Status1, a.ACCid1 DESC", [(int) $u['Uid1']]);
            $out['reveals'] = can('cto.audit.view') ? db_all("SELECT AUDid1, Ref1, AUDdate1, Action1 FROM audit_tb1 WHERE Uid1 = ? AND Action1 IN ('REVEAL','REVEAL_DENIED') ORDER BY AUDid1 DESC LIMIT 50", [(int) $u['Uid1']]) : [];
            $out['logins'] = db_all("SELECT Action1, Ip1, AUDdate1 FROM audit_tb1 WHERE Uid1 = ? AND System1 = 'auth' ORDER BY AUDid1 DESC LIMIT 20", [(int) $u['Uid1']]);
            json_out($out);

        case 'catalog':
            require_perm('cto.users.view');
            $cat = [];
            foreach (PERM_CATALOG as $k => [$label, $roles]) {
                $cat[] = ['key' => $k, 'label' => $label, 'roles' => $roles];
            }
            json_out(['catalog' => $cat, 'roles' => ALL_ROLES, 'presets' => POSITION_PRESETS, 'sod' => SOD_PAIRS, 'defaults' => ROLE_DEFAULTS]);

        case 'access_tasks':
            require_any(['cto.users.manage', 'cto.access.manage']);
            if (can('cto.users.manage')) {
                extra_positions_sweep();
            }
            $rows = db_all("SELECT t.*, u.Unamefull1 AS FromName, a.Unamefull1 AS AssignName FROM tasks_tb1 t JOIN users_tb1 u ON u.Uid1 = t.Uid1 LEFT JOIN users_tb1 a ON a.Uid1 = t.AssignUid1
                              WHERE t.ToSys1 = 'cto' AND t.Type1 IN ('ACCESS_GRANT','ACCESS_REVOKE') AND (t.Status1 = 'Open' OR t.Done1 >= DATE_SUB(NOW(), INTERVAL 30 DAY))
                              ORDER BY t.Status1 = 'Open' DESC, t.Due1");
            foreach ($rows as &$t) {
                $t['position'] = extra_pos_request($t);
                $t += access_sla($t);
                $t['late'] = $t['Status1'] === 'Open' && $t['Due1'] && $t['Due1'] < date('Y-m-d H:i:s') ? 1 : 0;
            }
            json_out($rows);

        case 'revoke_plan':
            require_perm('cto.access.manage');
            $t = task_get(req_id());
            if (!$t || $t['Type1'] !== 'ACCESS_REVOKE') {
                json_error('NOT AN ACCESS_REVOKE TASK', 422);
            }
            [$tbl, $rid] = explode(':', $t['Ref1']);
            $uid = $tbl === 'chro_employees_tb1' ? (int) db_val('SELECT AccountUid1 FROM chro_employees_tb1 WHERE EMPid1 = ?', [(int) $rid]) : ($tbl === 'users_tb1' ? (int) $rid : 0);
            if (!$uid) {
                // client offboarding (cgo_clients_tb1): rows held for that client
                $rows = db_all("SELECT a.* FROM cto_access_tb1 a JOIN cto_assets_tb1 s ON a.Ref1 = CONCAT('cto_assets_tb1:', s.ASTid1) WHERE s.CLIid1 = ? AND a.Status1 = 'Active'", [(int) $rid]);
                json_out(['task' => $t, 'user' => null, 'access' => $rows, 'devices' => [], 'secrets' => [], 'checks' => ['access' => !$rows]]);
            }
            $u = load_user($uid);
            $access = db_all("SELECT * FROM cto_access_tb1 WHERE HolderUid1 = ? AND Status1 = 'Active'", [$uid]);
            $devices = db_all("SELECT s.ASTid1, s.Name1, s.Type1, s.Status1, s.Checklist1, a.ACCid1, a.Status1 AS AccStatus FROM cto_access_tb1 a JOIN cto_assets_tb1 s ON a.Ref1 = CONCAT('cto_assets_tb1:', s.ASTid1)
                                WHERE a.HolderUid1 = ? AND a.Level1 = 'Assigned' AND s.CLIid1 IS NULL", [$uid]);
            $secrets = revealable_by($uid);
            $since = substr((string) $t['TSKdate1'], 0, 10);
            foreach ($secrets as &$s) {
                $s['rotatedAfter'] = $s['Rotated1'] && $s['Rotated1'] >= $since ? 1 : 0;
            }
            unset($s);
            $filesMoved = (bool) db_val("SELECT 1 FROM notes_tb1 WHERE Ref1 = ? AND Body1 LIKE 'REVOKE CHECKLIST: files moved%'", ['tasks_tb1:' . $t['TSKid1']]);
            $checks = [
                'disabled' => in_array($u['Ustats1'], ['Disabled', 'Suspended'], true),
                'access' => !array_filter($access, fn ($r) => $r['Level1'] !== 'Assigned'),
                'secrets' => !array_filter($secrets, fn ($s) => $s['HasSecret'] && !$s['rotatedAfter']),
                'files' => $filesMoved,
                'devices' => !array_filter($devices, fn ($d) => !in_array($d['Status1'], ['Wiped', 'Retired'], true) || $d['AccStatus'] === 'Active'),
            ];
            json_out(['task' => $t, 'user' => public_user($u), 'access' => $access, 'devices' => $devices, 'secrets' => $secrets, 'checks' => $checks]);

        // ------------------------------------------------------------------ writes
        case 'create':
            require_perm('cto.users.manage');
            $v = validate($in, [
                'Uname1' => ['str', 50, true], 'Unamefull1' => ['str', 150, true], 'Utype1' => ['enum', ALL_ROLES, true],
                'Uemail1' => ['email', false], 'Ulocation1' => ['str', 100, false], 'Title1' => ['str', 100, false],
            ]);
            if (!preg_match('/^[a-z0-9._-]{3,50}$/', $v['Uname1'])) {
                json_error('USERNAME: 3-50 LOWERCASE LETTERS, DIGITS, DOT, DASH OR UNDERSCORE', 422);
            }
            if (db_val('SELECT 1 FROM users_tb1 WHERE LOWER(Uname1) = ?', [strtolower($v['Uname1'])])) {
                json_error('USERNAME ALREADY EXISTS', 409);
            }
            only_one_ceo($v['Utype1']);
            $pw = temp_password();
            $row = ['Uname1' => $v['Uname1'], 'Upass1' => hash_pw($pw), 'Unamefull1' => $v['Unamefull1'], 'Utype1' => $v['Utype1'], 'Ustats1' => in_array($v['Utype1'], ['CLIENT', 'PARTNER'], true) ? 'Active' : 'Pending',
                'Uemail1' => $v['Uemail1'] ?? null, 'Ulocation1' => $v['Ulocation1'] ?? null, 'Upermission1' => json_encode(perms_for($v['Utype1'], $v['Title1'] ?? null)), 'Umust1' => 1, 'Usess1' => 0];
            $id = db_insert('users_tb1', $row);
            audit('CREATE', "users_tb1:$id", null, array_diff_key($row, ['Upass1' => 1]));
            json_out(['Uid1' => $id, 'tempPassword' => $pw, 'note' => 'SHOWN ONCE // GIVE IT TO THE PERSON BY PHONE OR IN PERSON, NEVER IN CHAT. THEY MUST CHANGE IT AND ENROL MFA AT FIRST LOGIN.']);

        case 'client_login':
            // One step for the contact of a client after the first call (or already signed): create the CLIENT login, link it, close the PORTAL ACCESS request.
            if (!one_person()) { // one-person mode may make this client login, and no other account
                require_perm('cto.users.manage');
                require_perm('cto.access.manage');
            }
            $con = db_one('SELECT n.CNTid1, n.Name1, n.Email1, n.PortalUid1, c.CLIid1, c.Code1, c.Status1 FROM cgo_contacts_tb1 n JOIN cgo_clients_tb1 c ON c.CLIid1 = n.CLIid1 WHERE n.CNTid1 = ?', [req_id()]) ?? json_error('CONTACT NOT FOUND', 404);
            if ($con['PortalUid1']) {
                json_error('THIS CONTACT ALREADY HAS A PORTAL LOGIN', 409);
            }
            if (!$con['Email1']) {
                json_error('ADD THE CONTACT EMAIL FIRST (CGO 01 CLIENTS)', 422);
            }
            if (!client_portal_allowed((int) $con['CLIid1'], (string) $con['Status1'])) {
                json_error("CLIENT IS {$con['Status1']} // THE PORTAL OPENS AFTER THE FIRST CALL: MOVE THE DEAL TO CONTACTED FIRST", 409);
            }
            $ref = 'cgo_contacts_tb1:' . $con['CNTid1'];
            $t = task_latest('ACCESS_GRANT', $ref);
            $t = $t && $t['Status1'] === 'Open' ? $t : null;
            if ($t && !other_or_one_person((int) $t['Uid1'])) {
                json_error('NOBODY APPROVES THEIR OWN ACCESS REQUEST', 403);
            }
            if (db_val('SELECT 1 FROM users_tb1 WHERE LOWER(Uemail1) = LOWER(?)', [$con['Email1']])) {
                json_error('A LOGIN WITH THIS EMAIL ALREADY EXISTS // TYPE A DIFFERENT EMAIL, OR LINK THAT LOGIN IN CTO 01', 409);
            }
            $name = trim((string) preg_replace('/[^a-z0-9]+/', '.', strtolower(explode('@', (string) $con['Email1'])[0])), '.');
            $base = strtolower((string) $con['Code1']) . '.' . substr($name !== '' ? $name : 'client', 0, 30); // e.g. cl-0102.maria
            for ($un = $base, $k = 2; db_val('SELECT 1 FROM users_tb1 WHERE LOWER(Uname1) = ?', [strtolower($un)]); $k++) {
                $un = $base . $k;
            }
            $pw = temp_password();
            $id = db_tx(function () use ($con, $un, $pw, $t, $ref) {
                $row = ['Uname1' => $un, 'Upass1' => hash_pw($pw), 'Unamefull1' => $con['Name1'], 'Utype1' => 'CLIENT', 'Ustats1' => 'Active', 'Uemail1' => $con['Email1'],
                    'Upermission1' => json_encode(perms_for('CLIENT', null)), 'Umust1' => 1, 'Usess1' => 0];
                $id = db_insert('users_tb1', $row);
                audit('CREATE', "users_tb1:$id", null, array_diff_key($row, ['Upass1' => 1]));
                db_update('cgo_contacts_tb1', 'CNTid1', (int) $con['CNTid1'], ['PortalUid1' => $id]);
                audit('LINK', $ref, ['PortalUid1' => null], ['PortalUid1' => $id] + ($t ? same_person_mark((int) $t['Uid1']) : []));
                if ($t) {
                    task_set_status((int) $t['TSKid1'], 'Done', 'CLIENT login created and linked (client portal only).');
                }
                return $id;
            });
            json_out(['Uid1' => $id, 'Uname1' => $un, 'tempPassword' => $pw, 'note' => 'SHOWN ONCE // GIVE IT TO THE CLIENT BY PHONE OR VIDEO CALL, NEVER IN CHAT OR EMAIL. THEY SET THEIR OWN PASSWORD AT FIRST SIGN-IN.']);

        case 'role_set':
            require_perm('cto.users.manage');
            $u = load_user(req_id());
            not_self((int) $u['Uid1']);
            $v = validate($in, ['Utype1' => ['enum', ALL_ROLES, true], 'Note1' => ['text', 500, true]]);
            only_one_ceo($v['Utype1'], (int) $u['Uid1']);
            $perms = base_keys($v['Utype1'], $u['Title1'] ?? null, array_column(extra_positions((int) $u['Uid1']), 'title')); // keeps approved additional positions
            if (sod_conflicts($perms) && !sod_exception((int) $u['Uid1'])) {
                json_error('SEPARATION OF DUTIES CONFLICT // NEEDS AN APPROVED POLICY EXCEPTION', 409);
            }
            $upd = ['Utype1' => $v['Utype1'], 'Upermission1' => json_encode($perms), 'Usess1' => (int) $u['Usess1'] + 1];
            db_update('users_tb1', 'Uid1', (int) $u['Uid1'], $upd);
            audit('UPDATE', 'users_tb1:' . $u['Uid1'], ['Utype1' => $u['Utype1'], 'Upermission1' => $u['Upermission1']], $upd + ['reason' => $v['Note1']]);
            json_out(['saved' => true]);

        case 'perms_set':
            require_perm('cto.users.manage');
            $u = load_user(req_id());
            // The CTO may edit the permissions on their own account. Everyone else needs another admin.
            $self = (int) $u['Uid1'] === me_id();
            if ($self && !is_role('CTO')) {
                not_self((int) $u['Uid1']);
            }
            $keys = is_array($in['perms'] ?? null) ? array_values(array_unique(array_map('strval', $in['perms']))) : null;
            if ($keys === null) {
                json_error('PERMS IS REQUIRED', 422);
            }
            foreach ($keys as $k) {
                if (!isset(PERM_CATALOG[$k])) {
                    json_error("UNKNOWN PERMISSION $k", 422);
                }
            }
            if ($u['Utype1'] === 'CLIENT' && array_filter($keys, fn ($k) => !str_starts_with($k, 'portal.'))) {
                json_error('CLIENT USERS CAN ONLY HOLD portal.* KEYS', 422);
            }
            if ($u['Utype1'] === 'PARTNER' && array_filter($keys, fn ($k) => !str_starts_with($k, 'partner.'))) {
                json_error('PARTNER USERS CAN ONLY HOLD partner.* KEYS', 422);
            }
            if ($self && array_diff(OWN_ACCESS_KEEP, $keys)) {
                json_error('YOU WOULD LOCK YOURSELF OUT // KEEP ' . implode(' AND ', OWN_ACCESS_KEEP) . ' ON YOUR OWN ACCOUNT', 409);
            }
            if ($self && in_array(ONE_PERSON_KEY, $keys, true) && !one_person()) {
                json_error('NOBODY TURNS ON ONE-PERSON MODE FOR THEIR OWN ACCOUNT // ANOTHER ADMIN DOES IT', 403);
            }
            $reason = validate($in, ['Note1' => ['text', 500, true]])['Note1'];
            sort($keys);
            $conf = sod_conflicts($keys);
            if ($conf && !sod_exception((int) $u['Uid1'])) {
                json_error('SEPARATION OF DUTIES: ' . strtoupper($conf[0]['label']) . ' // NEEDS AN APPROVED POLICY EXCEPTION (Ref users_tb1:' . $u['Uid1'] . ')', 409);
            }
            $before = json_decode((string) $u['Upermission1'], true) ?: [];
            db_update('users_tb1', 'Uid1', (int) $u['Uid1'], ['Upermission1' => json_encode($keys), 'Usess1' => (int) $u['Usess1'] + 1]);
            audit('UPDATE', 'users_tb1:' . $u['Uid1'], ['removed' => array_values(array_diff($before, $keys))], ['added' => array_values(array_diff($keys, $before)), 'reason' => $reason] + ($self ? ['ownAccount' => true] : []));
            if ($self) {
                $_SESSION['usess'] = (int) $u['Usess1'] + 1; // other devices sign out, this session stays
            }
            json_out(['saved' => true]);

        case 'suspend':
        case 'disable':
        case 'reactivate':
            require_perm('cto.users.manage');
            $u = load_user(req_id());
            not_self((int) $u['Uid1']);
            $reason = validate($in, ['Note1' => ['text', 500, true]])['Note1'];
            $to = ['suspend' => 'Suspended', 'disable' => 'Disabled', 'reactivate' => 'Active'][$a];
            $from = ['suspend' => ['Active'], 'disable' => ['Active', 'Suspended', 'Pending'], 'reactivate' => ['Suspended', 'Disabled']][$a];
            if (!in_array($u['Ustats1'], $from, true)) {
                json_error("CANNOT MOVE FROM {$u['Ustats1']} TO $to", 409);
            }
            if ($to === 'Active' && !in_array($u['Utype1'], ['CLIENT', 'PARTNER'], true) && !has_it_ack($u)) {
                json_error('NO SIGNED IT ACKNOWLEDGMENT (KT-IT-001 TO 004) ON FILE', 409);
            }
            if ($to === 'Active') {
                only_one_ceo((string) $u['Utype1'], (int) $u['Uid1']);
            }
            $upd = ['Ustats1' => $to, 'Usess1' => (int) $u['Usess1'] + 1];
            db_update('users_tb1', 'Uid1', (int) $u['Uid1'], $upd);
            audit('STATUS', 'users_tb1:' . $u['Uid1'], ['Ustats1' => $u['Ustats1']], $upd + ['reason' => $reason]);
            json_out(['Ustats1' => $to]);

        case 'activate':
            require_perm('cto.users.manage');
            $u = load_user(req_id());
            if ($u['Ustats1'] !== 'Pending') {
                json_error('ONLY PENDING USERS CAN BE ACTIVATED', 409);
            }
            if (!has_it_ack($u)) {
                json_error('BLOCKED // NO SIGNED IT ACKNOWLEDGMENT (KT-IT-001 TO 004) IN FILES', 409);
            }
            db_update('users_tb1', 'Uid1', (int) $u['Uid1'], ['Ustats1' => 'Active', 'Umust1' => 1]);
            audit('STATUS', 'users_tb1:' . $u['Uid1'], ['Ustats1' => 'Pending'], ['Ustats1' => 'Active']);
            json_out(['Ustats1' => 'Active']);

        case 'mfa_reset':
            require_perm('cto.users.manage');
            $u = load_user(req_id());
            not_self((int) $u['Uid1']);
            $v = validate($in, ['Note1' => ['text', 500, true]]);
            require_fresh_mfa((string) ($in['mfa'] ?? ''));
            db_update('users_tb1', 'Uid1', (int) $u['Uid1'], ['Umfa1' => null, 'Usess1' => (int) $u['Usess1'] + 1]);
            audit('MFA_RESET', 'users_tb1:' . $u['Uid1'], null, ['identityVerified' => $v['Note1']]);
            json_out(['reset' => true]);

        case 'logout_everywhere':
        case 'mark_exposed':
            require_perm('cto.users.manage');
            $u = load_user(req_id());
            $reason = validate($in, ['Note1' => ['text', 500, true]])['Note1'];
            $upd = ['Usess1' => (int) $u['Usess1'] + 1] + ($a === 'mark_exposed' ? ['Umust1' => 1] : []);
            db_update('users_tb1', 'Uid1', (int) $u['Uid1'], $upd);
            audit($a === 'mark_exposed' ? 'PASSWORD_EXPOSED' : 'LOGOUT_ALL', 'users_tb1:' . $u['Uid1'], null, $upd + ['reason' => $reason]);
            json_out(['saved' => true]);

        case 'unlock':
            require_perm('cto.users.manage');
            $u = load_user(req_id());
            db_update('users_tb1', 'Uid1', (int) $u['Uid1'], ['Ulock1' => null, 'Ufails1' => 0]);
            audit('UNLOCK', 'users_tb1:' . $u['Uid1'], ['Ulock1' => $u['Ulock1'], 'Ufails1' => $u['Ufails1']], ['Ulock1' => null]);
            json_out(['saved' => true]);

        case 'reset_password':
            require_perm('cto.users.manage');
            $u = load_user(req_id());
            not_self((int) $u['Uid1']);
            $reason = validate($in, ['Note1' => ['text', 500, true]])['Note1'];
            $pw = temp_password();
            db_update('users_tb1', 'Uid1', (int) $u['Uid1'], ['Upass1' => hash_pw($pw), 'Umust1' => 1, 'Usess1' => (int) $u['Usess1'] + 1, 'Ufails1' => 0, 'Ulock1' => null]);
            audit('PASSWORD_RESET', 'users_tb1:' . $u['Uid1'], null, ['reason' => $reason]);
            json_out(['tempPassword' => $pw, 'note' => 'SHOWN ONCE // GIVE IT BY PHONE OR IN PERSON, NEVER IN CHAT.']);

        case 'revoke_step':
            require_perm('cto.access.manage');
            $t = task_get(req_id());
            if (!$t || $t['Type1'] !== 'ACCESS_REVOKE' || $t['Status1'] !== 'Open') {
                json_error('NOT AN OPEN ACCESS_REVOKE TASK', 409);
            }
            [$tbl, $rid] = explode(':', $t['Ref1']);
            $uid = $tbl === 'chro_employees_tb1' ? (int) db_val('SELECT AccountUid1 FROM chro_employees_tb1 WHERE EMPid1 = ?', [(int) $rid]) : ($tbl === 'users_tb1' ? (int) $rid : 0);
            $step = (string) ($in['step'] ?? '');
            if ($uid === me_id()) {
                json_error('NOBODY PROCESSES THEIR OWN OFFBOARDING', 403);
            }
            switch ($step) {
                case 'disable':
                    $u = load_user($uid);
                    $upd = ['Ustats1' => 'Disabled', 'Usess1' => (int) $u['Usess1'] + 1];
                    db_update('users_tb1', 'Uid1', $uid, $upd);
                    audit('STATUS', "users_tb1:$uid", ['Ustats1' => $u['Ustats1']], $upd + ['task' => $t['TSKid1']]);
                    break;
                case 'access':
                    $rows = $uid ? db_all("SELECT ACCid1 FROM cto_access_tb1 WHERE HolderUid1 = ? AND Status1 = 'Active' AND Level1 <> 'Assigned'", [$uid])
                        : db_all("SELECT a.ACCid1 FROM cto_access_tb1 a JOIN cto_assets_tb1 s ON a.Ref1 = CONCAT('cto_assets_tb1:', s.ASTid1) WHERE s.CLIid1 = ? AND a.Status1 = 'Active'", [(int) $rid]);
                    foreach ($rows as $r) {
                        db_update('cto_access_tb1', 'ACCid1', (int) $r['ACCid1'], ['Status1' => 'Revoked', 'Revoked1' => date('Y-m-d H:i:s')]);
                        audit('STATUS', 'cto_access_tb1:' . $r['ACCid1'], ['Status1' => 'Active'], ['Status1' => 'Revoked', 'task' => $t['TSKid1']]);
                    }
                    break;
                case 'device':
                    $ast = (int) ($in['ASTid1'] ?? 0);
                    $d = db_one("SELECT s.*, a.ACCid1 FROM cto_assets_tb1 s JOIN cto_access_tb1 a ON a.Ref1 = CONCAT('cto_assets_tb1:', s.ASTid1) WHERE s.ASTid1 = ? AND a.HolderUid1 = ? AND a.Level1 = 'Assigned'", [$ast, $uid]);
                    if (!$d) {
                        json_error('DEVICE NOT ISSUED TO THIS PERSON', 422);
                    }
                    $ck = json_decode((string) $d['Checklist1'], true) ?: [];
                    $ck['wipedOn'] = date('Y-m-d');
                    db_update('cto_assets_tb1', 'ASTid1', $ast, ['Status1' => 'Wiped', 'Checklist1' => json_encode($ck)]);
                    db_update('cto_access_tb1', 'ACCid1', (int) $d['ACCid1'], ['Status1' => 'Revoked', 'Revoked1' => date('Y-m-d H:i:s')]);
                    audit('STATUS', "cto_assets_tb1:$ast", ['Status1' => $d['Status1']], ['Status1' => 'Wiped', 'returned' => true]);
                    break;
                case 'files':
                    $to = validate($in, ['Note1' => ['text', 500, true]])['Note1'];
                    db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => 'tasks_tb1:' . $t['TSKid1'], 'Type1' => 'Comment', 'Body1' => 'REVOKE CHECKLIST: files moved to the manager. ' . $to, 'Visible1' => 0]);
                    audit('UPDATE', 'tasks_tb1:' . $t['TSKid1'], null, ['filesMoved' => $to]);
                    break;
                default:
                    json_error('UNKNOWN STEP', 422);
            }
            json_out(['saved' => true]);

        case 'position_decide':
            // ADDITIONAL POSITIONS (HR request -> CTO decision). Approve adds / removes the position's preset keys.
            require_perm('cto.users.manage');
            $t = task_get(req_id());
            $r = $t ? extra_pos_request($t) : null;
            if (!$t || $t['Type1'] !== 'ACCESS_GRANT' || !$r) {
                json_error('NOT A POSITION REQUEST', 422);
            }
            if ($t['Status1'] !== 'Open') {
                json_error('THIS REQUEST WAS ALREADY DECIDED', 409);
            }
            if ((int) $t['Uid1'] === me_id()) {
                json_error('NOBODY APPROVES THEIR OWN ACCESS REQUEST', 403);
            }
            $u = load_user((int) $r['uid']);
            not_self((int) $u['Uid1']);
            $v = validate($in, ['Decision' => ['enum', ['Approve', 'Reject'], true], 'Note1' => ['text', 1000, true]]);
            if ($v['Decision'] === 'Reject') {
                task_set_status((int) $t['TSKid1'], 'Rejected', 'REJECTED: ' . $v['Note1']);
                json_out(['message' => 'POSITION REQUEST REJECTED // HR SEES YOUR REASON']);
            }
            if (!in_array($u['Ustats1'], ['Active', 'Pending'], true)) {
                json_error("THE ACCOUNT IS {$u['Ustats1']} // REJECT THIS REQUEST INSTEAD", 409);
            }
            $title = (string) $r['title'];
            if (!isset(POSITION_PRESETS[$title])) {
                json_error('UNKNOWN POSITION', 422);
            }
            $uid = (int) $u['Uid1'];
            $stored = json_decode((string) $u['Upermission1'], true) ?: [];
            $list = extra_positions($uid);
            $held = array_column($list, 'title');
            if ($r['op'] === 'add') {
                if (in_array($title, $held, true) || $title === ($u['Title1'] ?? null)) {
                    json_error('THEY ALREADY HOLD THIS POSITION', 409);
                }
                $list[] = ['title' => $title, 'since' => date('Y-m-d'), 'until' => $r['until'] ?? null, 'task' => (int) $t['TSKid1']];
                $perms = array_values(array_unique(array_merge($stored, POSITION_PRESETS[$title])));
                $conf = sod_new_conflicts($stored, POSITION_PRESETS[$title]);
                if ($conf && !sod_exception($uid)) {
                    json_error('SEPARATION OF DUTIES: ' . strtoupper($conf[0]['label']) . ' // NEEDS AN APPROVED POLICY EXCEPTION (Ref users_tb1:' . $uid . ') BEFORE THIS CAN BE APPROVED', 409);
                }
            } else {
                if (!in_array($title, $held, true)) {
                    json_error('THEY NO LONGER HOLD THIS POSITION', 409);
                }
                $list = array_values(array_filter($list, fn ($x) => $x['title'] !== $title));
                $keep = base_keys((string) $u['Utype1'], $u['Title1'] ?? null, array_column($list, 'title'));
                $perms = array_values(array_diff($stored, array_diff(POSITION_PRESETS[$title], $keep)));
            }
            sort($perms);
            $map = extra_positions_all();
            $map[(string) $uid] = $list;
            db_tx(function () use ($uid, $stored, $perms, $map, $t, $v, $held, $list) {
                db_update('users_tb1', 'Uid1', $uid, ['Upermission1' => json_encode($perms)]);
                extra_positions_save($map);
                audit('UPDATE', "users_tb1:$uid", ['positions' => $held, 'removed' => array_values(array_diff($stored, $perms))],
                    ['positions' => array_column($list, 'title'), 'added' => array_values(array_diff($perms, $stored)), 'task' => (int) $t['TSKid1'], 'reason' => $v['Note1']]);
                task_set_status((int) $t['TSKid1'], 'Approved', 'APPROVED: ' . $v['Note1']);
            });
            json_out(['message' => ($r['op'] === 'add' ? "POSITION ADDED // $title" : "POSITION REMOVED // $title") . ' // TABS AND MY QUEUE UPDATE ON THEIR NEXT PAGE LOAD']);

        case 'partner_app':
            // Growth Partner online application (quick onboarding): who applied, the ID to check, look-alikes.
            require_perm('cto.partners.approve');
            [$t, $ptr, $pu] = partner_app_load(req_id());
            $ref = 'cgo_partners_tb1:' . $ptr['PTRid1'];
            $sponsor = $ptr['ParentPTRid1'] ? db_one('SELECT Code1, Name1, Status1 FROM cgo_partners_tb1 WHERE PTRid1 = ?', [(int) $ptr['ParentPTRid1']]) : null;
            json_out([
                'task' => $t, 'pending' => $pu && $pu['Ustats1'] === 'Pending' && $ptr['Kyc1'] === 'Submitted',
                'partner' => ['PTRid1' => (int) $ptr['PTRid1'], 'Code1' => $ptr['Code1'], 'Name1' => $ptr['Name1'], 'Type1' => $ptr['Type1'], 'Email1' => $ptr['Email1'],
                    'Phone1' => $ptr['Phone1'], 'Status1' => $ptr['Status1'], 'Kyc1' => $ptr['Kyc1'], 'PTRdate1' => $ptr['PTRdate1'], 'sponsor' => $sponsor],
                'login' => $pu ? ['Uid1' => (int) $pu['Uid1'], 'Uname1' => $pu['Uname1'], 'Ustats1' => $pu['Ustats1']] : null,
                'files' => db_all("SELECT FILid1, Name1, Mime1, Size1, FILdate1 FROM files_tb1 WHERE Ref1 = ? AND Kind1 = 'Government ID' ORDER BY FILid1 DESC", [$ref]),
                // same email or phone on another partner or a staff login: worth a second look before approving
                'lookalikes' => db_all("SELECT 'Partner' AS Kind, Code1 AS Ref, Name1 AS Name, Status1 FROM cgo_partners_tb1 WHERE PTRid1 <> ? AND (LOWER(Email1) = LOWER(?) OR (Phone1 IS NOT NULL AND Phone1 = ?))
                                        UNION ALL SELECT 'Login', Uname1, Unamefull1, Ustats1 FROM users_tb1 WHERE Uid1 <> ? AND LOWER(Uemail1) = LOWER(?)",
                    [(int) $ptr['PTRid1'], (string) $ptr['Email1'], (string) $ptr['Phone1'], (int) ($pu['Uid1'] ?? 0), (string) $ptr['Email1']]),
            ]);

        case 'partner_decide':
            // ONE decision by the CTO or IT staff. APPROVE: login Active, partner Verified + Active, ID Approved,
            // Basic term starts (3 months). REJECT (reason required): login Disabled, partner Inactive, ID Rejected;
            // the applicant sees the reason when they try to sign in and may apply again.
            require_perm('cto.partners.approve');
            [$t, $ptr, $pu] = partner_app_load(req_id());
            $v = validate($in, ['Decision1' => ['enum', ['Approved', 'Rejected'], true], 'Note1' => ['text', 1000, false]]);
            if ($t['Status1'] !== 'Open' || !$pu || $pu['Ustats1'] !== 'Pending' || $ptr['Kyc1'] !== 'Submitted') {
                json_error('THIS APPLICATION IS ALREADY DECIDED', 409);
            }
            if ((int) $pu['Uid1'] === me_id() || (int) $ptr['Uid1'] === me_id()) {
                json_error('NOBODY APPROVES THEIR OWN APPLICATION', 403);
            }
            if ($v['Decision1'] === 'Rejected' && empty($v['Note1'])) {
                json_error('GIVE THE REASON // THE APPLICANT SEES IT WHEN THEY TRY TO SIGN IN', 422);
            }
            $ref = 'cgo_partners_tb1:' . $ptr['PTRid1'];
            if ($v['Decision1'] === 'Approved' && !db_val("SELECT 1 FROM files_tb1 WHERE Ref1 = ? AND Kind1 = 'Government ID'", [$ref])) {
                json_error('NO GOVERNMENT ID ON FILE', 409);
            }
            $res = db_tx(function () use ($t, $ptr, $pu, $v, $ref) {
                $p = ptr_lock((int) $ptr['PTRid1']);
                $now = date('Y-m-d H:i:s');
                if ($v['Decision1'] === 'Approved') {
                    db_update('users_tb1', 'Uid1', (int) $pu['Uid1'], ['Ustats1' => 'Active', 'Usess1' => (int) $pu['Usess1'] + 1]);
                    audit('STATUS', 'users_tb1:' . $pu['Uid1'], ['Ustats1' => 'Pending'], ['Ustats1' => 'Active', 'why' => 'partner application approved']);
                    $upd = ['Status1' => 'Active', 'Verified1' => date('Y-m-d'), 'Kyc1' => 'Approved', 'KycUid1' => me_id(), 'KycDate1' => $now];
                    db_update('cgo_partners_tb1', 'PTRid1', (int) $p['PTRid1'], $upd);
                    audit('APPROVE', $ref, ['Status1' => $p['Status1'], 'Kyc1' => $p['Kyc1']], $upd + ['why' => $v['Note1'] ?? 'ID checked']);
                    ptr_activate_basic((int) $p['PTRid1']);
                    $msg = "PARTNER {$p['Code1']} APPROVED // LOGIN {$pu['Uname1']} CAN SIGN IN // BASIC TERM STARTED (3 MONTHS)";
                } else {
                    db_update('users_tb1', 'Uid1', (int) $pu['Uid1'], ['Ustats1' => 'Disabled', 'Usess1' => (int) $pu['Usess1'] + 1]);
                    audit('STATUS', 'users_tb1:' . $pu['Uid1'], ['Ustats1' => 'Pending'], ['Ustats1' => 'Disabled', 'why' => 'partner application rejected']);
                    $upd = ['Status1' => 'Inactive', 'Kyc1' => 'Rejected', 'KycUid1' => me_id(), 'KycDate1' => $now];
                    db_update('cgo_partners_tb1', 'PTRid1', (int) $p['PTRid1'], $upd);
                    audit('REJECT', $ref, ['Status1' => $p['Status1'], 'Kyc1' => $p['Kyc1']], $upd + ['why' => $v['Note1']]);
                    // the sign-in page shows this to the applicant (after a correct password only)
                    db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => 'users_tb1:' . $pu['Uid1'], 'Type1' => 'Comment', 'Body1' => 'APPLICATION NOT APPROVED: ' . $v['Note1'], 'Visible1' => 0]);
                    db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => $ref, 'Type1' => 'Comment', 'Body1' => 'ID VERIFICATION REJECTED: ' . $v['Note1'], 'Visible1' => 0]);
                    $msg = "APPLICATION {$p['Code1']} REJECTED // THE APPLICANT SEES THE REASON AT SIGN-IN";
                }
                task_set_status((int) $t['TSKid1'], 'Done', ($v['Decision1'] === 'Approved' ? 'APPROVED: ' : 'REJECTED: ') . ($v['Note1'] ?? 'ID checked'));
                return $msg;
            });
            json_out(['message' => $res]);

        case 'access_done':
            require_perm('cto.access.manage');
            $t = task_get(req_id());
            if (!$t || !in_array($t['Type1'], ['ACCESS_GRANT', 'ACCESS_REVOKE'], true)) {
                json_error('NOT AN ACCESS TASK', 422);
            }
            if ($t['Status1'] !== 'Open') {
                json_error('TASK IS NOT OPEN', 409);
            }
            if ((int) $t['Uid1'] === me_id()) {
                json_error('NOBODY APPROVES THEIR OWN ACCESS REQUEST', 403);
            }
            if (extra_pos_request($t)) {
                json_error('USE APPROVE POSITION → OR REJECT → ON THIS REQUEST', 409);
            }
            $note = validate($in, ['Note1' => ['text', 2000, true]])['Note1'];
            if ($t['Type1'] === 'ACCESS_GRANT' && preg_match('/^cgo_partners_tb1:(\d+)$/', (string) $t['Ref1'], $pm)) {
                // Partner portal access (v1.3): link the PARTNER login the CTO created to the partner record.
                $link = (int) ($in['LinkUid1'] ?? 0);
                $ptr = db_one('SELECT PTRid1, Code1, Email1, PortalUid1 FROM cgo_partners_tb1 WHERE PTRid1 = ?', [(int) $pm[1]]) ?? json_error('PARTNER NOT FOUND', 404);
                if (ptr_application($ptr)) {
                    json_error('ONLINE PARTNER APPLICATION // USE APPROVE → OR REJECT → ON THIS TASK', 409);
                }
                $pu = $link ? db_one('SELECT Uid1, Utype1, Ustats1, Uemail1 FROM users_tb1 WHERE Uid1 = ?', [$link]) : null;
                if (!$pu || $pu['Utype1'] !== 'PARTNER') {
                    json_error('CREATE THE PARTNER USER FIRST (ROLE PARTNER), THEN PICK IT IN LINK PARTNER LOGIN', 422);
                }
                if (strtolower((string) $pu['Uemail1']) !== strtolower((string) $ptr['Email1'])) {
                    json_error('THE LOGIN EMAIL MUST MATCH THE PARTNER EMAIL ON THE CGO RECORD', 409);
                }
                if ($ptr['PortalUid1'] || db_val('SELECT 1 FROM cgo_partners_tb1 WHERE PortalUid1 = ?', [$link])) {
                    json_error('THIS PARTNER OR THIS LOGIN IS ALREADY LINKED', 409);
                }
                $res = db_tx(function () use ($ptr, $link, $t, $note) {
                    db_update('cgo_partners_tb1', 'PTRid1', (int) $ptr['PTRid1'], ['PortalUid1' => $link]);
                    audit('LINK', 'cgo_partners_tb1:' . $ptr['PTRid1'], ['PortalUid1' => null], ['PortalUid1' => $link]);
                    return task_set_status((int) $t['TSKid1'], 'Done', $note);
                });
                json_out($res);
            }
            if ($t['Type1'] === 'ACCESS_GRANT' && preg_match('/^cgo_contacts_tb1:(\d+)$/', (string) $t['Ref1'], $cm)) {
                // Client portal access: link the CLIENT login the CTO created to the contact (the portal finds the client by PortalUid1).
                $link = (int) ($in['LinkUid1'] ?? 0);
                $con = db_one('SELECT CNTid1, Email1, PortalUid1 FROM cgo_contacts_tb1 WHERE CNTid1 = ?', [(int) $cm[1]]) ?? json_error('CONTACT NOT FOUND', 404);
                $cu = $link ? db_one('SELECT Uid1, Utype1, Uemail1 FROM users_tb1 WHERE Uid1 = ?', [$link]) : null;
                if (!$cu || $cu['Utype1'] !== 'CLIENT') {
                    json_error('CREATE THE CLIENT USER FIRST (ROLE CLIENT), THEN PICK IT IN LINK CLIENT LOGIN', 422);
                }
                if (strtolower((string) $cu['Uemail1']) !== strtolower((string) $con['Email1'])) {
                    json_error('THE LOGIN EMAIL MUST MATCH THE CONTACT EMAIL ON THE CGO RECORD', 409);
                }
                if ($con['PortalUid1'] || db_val('SELECT 1 FROM cgo_contacts_tb1 WHERE PortalUid1 = ?', [$link])) {
                    json_error('THIS CONTACT OR THIS LOGIN IS ALREADY LINKED', 409);
                }
                json_out(db_tx(function () use ($con, $link, $t, $note) {
                    db_update('cgo_contacts_tb1', 'CNTid1', (int) $con['CNTid1'], ['PortalUid1' => $link]);
                    audit('LINK', 'cgo_contacts_tb1:' . $con['CNTid1'], ['PortalUid1' => null], ['PortalUid1' => $link]);
                    return task_set_status((int) $t['TSKid1'], 'Done', $note);
                }));
            }
            if ($t['Type1'] === 'ACCESS_REVOKE') {
                // every checklist item must be complete (verified here, not trusted from the browser)
                $_GET['id'] = (string) $t['TSKid1'];
                [$tbl, $rid] = explode(':', $t['Ref1']);
                $uid = $tbl === 'chro_employees_tb1' ? (int) db_val('SELECT AccountUid1 FROM chro_employees_tb1 WHERE EMPid1 = ?', [(int) $rid]) : ($tbl === 'users_tb1' ? (int) $rid : 0);
                if ($uid) {
                    $u = load_user($uid);
                    $left = [];
                    if (!in_array($u['Ustats1'], ['Disabled', 'Suspended'], true)) {
                        $left[] = 'DISABLE THE ERP USER';
                    }
                    if (db_val("SELECT 1 FROM cto_access_tb1 WHERE HolderUid1 = ? AND Status1 = 'Active'", [$uid])) {
                        $left[] = 'REVOKE EVERY ACTIVE ACCESS ROW / COLLECT DEVICES';
                    }
                    $since = substr((string) $t['TSKdate1'], 0, 10);
                    foreach (revealable_by($uid) as $s) {
                        if ($s['HasSecret'] && (!$s['Rotated1'] || $s['Rotated1'] < $since)) {
                            $left[] = 'ROTATE ' . $s['Name1'];
                        }
                    }
                    if (!db_val("SELECT 1 FROM notes_tb1 WHERE Ref1 = ? AND Body1 LIKE 'REVOKE CHECKLIST: files moved%'", ['tasks_tb1:' . $t['TSKid1']])) {
                        $left[] = 'MOVE FILES TO THE MANAGER';
                    }
                    if ($left) {
                        json_error('CHECKLIST NOT COMPLETE: ' . implode(' · ', $left), 409);
                    }
                }
            }
            json_out(task_set_status((int) $t['TSKid1'], 'Done', $note));
    }
} catch (Throwable $e) {
    fail_server($e);
}
