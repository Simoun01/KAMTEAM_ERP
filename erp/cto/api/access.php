<?php
// CTO System Control - 02 // ACCESS REGISTER & QUARTERLY REVIEW (cto_access_tb1, KT-IT-003).
declare(strict_types=1);
const APP_SYSTEM = 'cto';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cto.php';

$user = require_login();

/** Auto-revoke expired extra access (Expires1 in the past). Runs on every access-register call. */
function expire_sweep(): int
{
    $rows = db_all("SELECT ACCid1, Expires1 FROM cto_access_tb1 WHERE Status1 = 'Active' AND Expires1 IS NOT NULL AND Expires1 < CURDATE()");
    foreach ($rows as $r) {
        db_update('cto_access_tb1', 'ACCid1', (int) $r['ACCid1'], ['Status1' => 'Revoked', 'Revoked1' => date('Y-m-d H:i:s')]);
        audit('STATUS', 'cto_access_tb1:' . $r['ACCid1'], ['Status1' => 'Active'], ['Status1' => 'Revoked', 'reason' => 'Expired ' . $r['Expires1'] . ' (auto-revoke)']);
    }
    return count($rows);
}

const TARGET_SQL = "COALESCE(s.Name1, g.Name1, t.Name1, a.Ref1)";
const TARGET_JOIN = "LEFT JOIN cto_systems_tb1 s ON a.Ref1 = CONCAT('cto_systems_tb1:', s.SYSid1)
                     LEFT JOIN cto_ghl_tb1 g ON a.Ref1 = CONCAT('cto_ghl_tb1:', g.GHLid1)
                     LEFT JOIN cto_assets_tb1 t ON a.Ref1 = CONCAT('cto_assets_tb1:', t.ASTid1)
                     LEFT JOIN users_tb1 u ON u.Uid1 = a.HolderUid1
                     LEFT JOIN chro_employees_tb1 e ON e.AccountUid1 = a.HolderUid1";

function quarter_of(string $date): string
{
    return substr($date, 0, 4) . '-Q' . (intdiv((int) substr($date, 5, 2) - 1, 3) + 1);
}

/** The team a department head reviews: chief -> divisions they lead; DIVMGR -> their division. */
function review_team(int $headUid): array
{
    $head = db_one('SELECT e.EMPid1, e.Division1, u.Utype1 FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 WHERE e.AccountUid1 = ?', [$headUid]);
    if (!$head) {
        return [];
    }
    // direct + indirect reports (two levels covers chief -> manager -> staff)
    return db_all("SELECT DISTINCT x.EMPid1, x.AccountUid1, x.Title1, x.Division1, u.Unamefull1, u.Utype1, u.Ustats1, u.Upermission1
                     FROM chro_employees_tb1 x JOIN users_tb1 u ON u.Uid1 = x.AccountUid1
                     LEFT JOIN chro_employees_tb1 m ON m.EMPid1 = x.ManagerEMPid1
                    WHERE (x.ManagerEMPid1 = ? OR m.ManagerEMPid1 = ?) AND x.Status1 <> 'Exited' ORDER BY x.Division1, u.Unamefull1", [(int) $head['EMPid1'], (int) $head['EMPid1']]);
}

try {
    $a = action(['list', 'privileged', 'reviews', 'review_get', 'client_access', 'standard'], ['grant', 'revoke', 'review_start', 'review_confirm', 'signoff_request']);
    $in = input();
    if (can('cto.access.manage')) {
        expire_sweep();
    }

    switch ($a) {
        case 'list':
            require_perm('cto.access.view');
            $p = list_paging(['holder' => 'Holder', 'target' => 'Target', 'level' => 'a.Level1', 'expires' => 'a.Expires1', 'status' => 'a.Status1', 'date' => 'a.ACCdate1'], 'a.Status1 ASC, a.ACCdate1 DESC');
            $w = ['1=1'];
            $pr = [];
            if (($q = trim((string) q('q', ''))) !== '') {
                $w[] = '(u.Unamefull1 LIKE ? OR a.HolderEmail1 LIKE ? OR ' . TARGET_SQL . ' LIKE ?)';
                array_push($pr, "%$q%", "%$q%", "%$q%");
            }
            foreach (['status' => 'a.Status1', 'level' => 'a.Level1'] as $k => $col) {
                if (($v = (string) q($k, '')) !== '') {
                    $w[] = "$col = ?";
                    $pr[] = $v;
                }
            }
            if (($h = q_int('holder')) !== null) {
                $w[] = 'a.HolderUid1 = ?';
                $pr[] = $h;
            }
            if (($c = q_int('client')) !== null) {
                $w[] = '(t.CLIid1 = ? OR g.CLIid1 = ? OR s.CLIid1 = ?)';
                array_push($pr, $c, $c, $c);
            }
            $kind = (string) q('kind', '');
            if (in_array($kind, ['cto_systems_tb1', 'cto_ghl_tb1', 'cto_assets_tb1'], true)) {
                $w[] = 'a.Ref1 LIKE ?';
                $pr[] = "$kind:%";
            }
            $flag = (string) q('flag', '');
            if ($flag === 'expiring') {
                $w[] = "a.Status1 = 'Active' AND a.Expires1 IS NOT NULL AND a.Expires1 <= DATE_ADD(CURDATE(), INTERVAL 14 DAY)";
            } elseif ($flag === 'leavers') {
                $w[] = "a.Status1 = 'Active' AND (u.Ustats1 IN ('Disabled','Suspended') OR e.Status1 = 'Exited')";
            }
            $res = paged("a.*, u.Unamefull1 AS Holder, u.Ustats1 AS HolderStatus, e.Status1 AS EmpStatus1, e.Division1, " . TARGET_SQL . " AS Target,
                          COALESCE(t.CLIid1, g.CLIid1, s.CLIid1) AS CLIid1",
                'FROM cto_access_tb1 a ' . TARGET_JOIN . ' WHERE ' . implode(' AND ', $w), $pr, $p);
            foreach ($res['rows'] as &$r) {
                $r['leaver'] = $r['Status1'] === 'Active' && (in_array($r['HolderStatus'], ['Disabled', 'Suspended'], true) || $r['EmpStatus1'] === 'Exited') ? 1 : 0;
            }
            json_out($res);

        case 'standard':
            require_perm('cto.access.view');
            json_out(['standard' => STANDARD_ACCESS, 'levels' => ACCESS_LEVELS]);

        case 'privileged':
            require_perm('cto.access.view');
            json_out(privileged_accounts());

        case 'reviews':
            require_any(['cto.access.view', 'cto.review.respond']);
            $qtr = (string) q('quarter', quarter_of(date('Y-m-d')));
            if (!preg_match('/^\d{4}-Q[1-4]$/', $qtr)) {
                json_error('QUARTER MUST BE YYYY-Qn', 422);
            }
            $sql = "SELECT t.*, a.Unamefull1 AS AssignName FROM tasks_tb1 t LEFT JOIN users_tb1 a ON a.Uid1 = t.AssignUid1 WHERE t.Type1 = 'ACCESS_REVIEW' AND t.Ref1 = ?";
            $pr = ["period:$qtr"];
            if (!can('cto.access.view')) {
                $sql .= ' AND t.AssignUid1 = ?';
                $pr[] = me_id();
            }
            $rows = db_all($sql . ' ORDER BY t.TSKid1', $pr);
            foreach ($rows as &$r) {
                $r['late'] = $r['Status1'] === 'Open' && $r['Due1'] < date('Y-m-d H:i:s') ? 1 : 0;
            }
            json_out(['quarter' => $qtr, 'rows' => $rows, 'canStart' => can('cto.access.manage')]);

        case 'review_get':
            require_any(['cto.access.view', 'cto.review.respond']);
            $t = task_get(req_id());
            if (!$t || $t['Type1'] !== 'ACCESS_REVIEW') {
                json_error('NOT AN ACCESS REVIEW', 422);
            }
            if ((int) $t['AssignUid1'] !== me_id() && !can('cto.access.view')) {
                json_error('NOT YOUR REVIEW', 403);
            }
            $team = review_team((int) $t['AssignUid1']);
            foreach ($team as &$m) {
                $m['perms'] = json_decode((string) $m['Upermission1'], true) ?: [];
                unset($m['Upermission1']);
                $m['access'] = db_all('SELECT a.ACCid1, a.Ref1, a.Level1, a.Expires1, ' . TARGET_SQL . " AS Target FROM cto_access_tb1 a " . TARGET_JOIN . " WHERE a.HolderUid1 = ? AND a.Status1 = 'Active'", [(int) $m['AccountUid1']]);
            }
            json_out(['task' => $t, 'team' => $team]);

        case 'client_access':
            require_perm('cto.access.view');
            $cli = q_int('client', 0);
            $client = db_one('SELECT CLIid1, Company1, Status1, AiLimit1 FROM cgo_clients_tb1 WHERE CLIid1 = ?', [$cli]);
            if (!$client) {
                json_error('CLIENT NOT FOUND', 404);
            }
            $rows = db_all('SELECT a.*, u.Unamefull1 AS Holder, ' . TARGET_SQL . ' AS Target FROM cto_access_tb1 a ' . TARGET_JOIN . " WHERE a.Status1 = 'Active' AND (t.CLIid1 = ? OR g.CLIid1 = ? OR s.CLIid1 = ?)", [$cli, $cli, $cli]);
            $assets = db_all("SELECT ASTid1, Type1, Name1, Access1, Mfa1, Login1, Status1, (Secret1 IS NOT NULL) AS HasSecret FROM cto_assets_tb1 WHERE CLIid1 = ? AND Status1 NOT IN ('Retired')", [$cli]);
            $ended = db_val("SELECT MAX(End1) FROM vw_contracts1 WHERE CLIid1 = ? AND Status1 IN ('Ended','Cancelled')", [$cli]);
            json_out(['client' => $client, 'access' => $rows, 'assets' => $assets, 'contractEnded' => $ended,
                'signoff' => db_all("SELECT FILid1, Name1, FILdate1 FROM files_tb1 WHERE Ref1 = ? AND Kind1 = 'Offboarding Sign-off'", ["cgo_clients_tb1:$cli"])]);

        // ------------------------------------------------------------------ writes
        case 'grant':
            require_perm('cto.access.manage');
            $v = validate($in, [
                'HolderUid1' => ['int', 1, null, false], 'HolderEmail1' => ['email', false], 'Ref1' => ['str', 60, true],
                'Level1' => ['enum', ACCESS_LEVELS, true], 'Expires1' => ['date', false], 'Extra1' => ['bool'], 'Note1' => ['text', 500, false],
            ]);
            if (empty($v['HolderUid1']) === empty($v['HolderEmail1'])) {
                json_error('CHOOSE A STAFF HOLDER OR AN OUTSIDE EMAIL', 422);
            }
            if (!preg_match('/^(cto_systems_tb1|cto_ghl_tb1|cto_assets_tb1):(\d+)$/', $v['Ref1'], $m)) {
                json_error('REF MUST BE A SYSTEM, GHL SUB-ACCOUNT OR ASSET', 422);
            }
            $pk = ['cto_systems_tb1' => 'SYSid1', 'cto_ghl_tb1' => 'GHLid1', 'cto_assets_tb1' => 'ASTid1'][$m[1]];
            if (!db_val("SELECT 1 FROM {$m[1]} WHERE $pk = ?", [(int) $m[2]])) {
                json_error('TARGET NOT FOUND', 404);
            }
            if (!empty($v['HolderUid1']) && (int) $v['HolderUid1'] === me_id()) {
                json_error('NOBODY GRANTS ACCESS TO THEMSELVES', 403);
            }
            if (!empty($v['Extra1']) && empty($v['Expires1'])) {
                json_error('EXTRA ACCESS NEEDS AN EXPIRY DATE (EXPIRES1)', 422);
            }
            if (!empty($v['Expires1']) && $v['Expires1'] < date('Y-m-d')) {
                json_error('EXPIRY IS IN THE PAST', 422);
            }
            // above the standard access role for the holder's division -> a reason is required
            if (!empty($v['HolderUid1'])) {
                $div = (string) db_val('SELECT Division1 FROM chro_employees_tb1 WHERE AccountUid1 = ?', [(int) $v['HolderUid1']]);
                $std = STANDARD_ACCESS[$div] ?? ['User'];
                $max = max(array_map(fn ($l) => LEVEL_RANK[$l] ?? 1, $std));
                if ((LEVEL_RANK[$v['Level1']] ?? 1) > $max && empty($v['Note1'])) {
                    json_error('LEVEL IS ABOVE THE STANDARD ACCESS ROLE FOR ' . ($div ?: 'THIS PERSON') . ' (' . implode('/', $std) . ') // GIVE A REASON', 422);
                }
            }
            $row = ['Uid1' => me_id(), 'HolderUid1' => $v['HolderUid1'] ?? null, 'HolderEmail1' => $v['HolderEmail1'] ?? null, 'Ref1' => $v['Ref1'], 'Level1' => $v['Level1'],
                'Expires1' => $v['Expires1'] ?? null, 'Status1' => 'Active'];
            $id = db_insert('cto_access_tb1', $row);
            audit('CREATE', "cto_access_tb1:$id", null, $row + ['reason' => $v['Note1'] ?? null]);
            json_out(['ACCid1' => $id]);

        case 'revoke':
            require_perm('cto.access.manage');
            $r = db_one('SELECT * FROM cto_access_tb1 WHERE ACCid1 = ?', [req_id()]);
            if (!$r) {
                json_error('NOT FOUND', 404);
            }
            if ($r['Status1'] !== 'Active') {
                json_error('ALREADY REVOKED', 409);
            }
            $reason = validate($in, ['Note1' => ['text', 500, true]])['Note1'];
            db_update('cto_access_tb1', 'ACCid1', (int) $r['ACCid1'], ['Status1' => 'Revoked', 'Revoked1' => date('Y-m-d H:i:s')]);
            audit('STATUS', 'cto_access_tb1:' . $r['ACCid1'], ['Status1' => 'Active'], ['Status1' => 'Revoked', 'reason' => $reason]);
            json_out(['saved' => true]);

        case 'review_start':
            require_perm('cto.access.manage');
            $qtr = quarter_of(date('Y-m-d'));
            $qStartMonth = (int) substr($qtr, -1) * 3 - 2;
            $qStart = sprintf('%s-%02d-01', substr($qtr, 0, 4), $qStartMonth);
            if (date('Y-m-d') > date('Y-m-d', strtotime("$qStart +14 days")) && empty($in['late'])) {
                json_error('THE REVIEW STARTS IN THE FIRST 2 WEEKS OF THE QUARTER // CONFIRM A LATE START', 409);
            }
            if (db_val("SELECT 1 FROM tasks_tb1 WHERE Type1 = 'ACCESS_REVIEW' AND Ref1 = ?", ["period:$qtr"])) {
                json_error("ACCESS REVIEW $qtr ALREADY STARTED", 409);
            }
            $heads = db_all("SELECT u.Uid1, e.Title1 FROM users_tb1 u JOIN chro_employees_tb1 e ON e.AccountUid1 = u.Uid1 WHERE u.Ustats1 = 'Active' AND u.Utype1 IN ('CEO','CGO','COO','CFO','CHRO','CTO')");
            $due = add_business_days(date('Y-m-d'), 5);
            $ids = [];
            foreach ($heads as $hd) {
                $ids[] = task_create('ACCESS_REVIEW', 'cto', "period:$qtr", "ACCESS REVIEW $qtr // {$hd['Title1']}: confirm or remove each holder", (int) $hd['Uid1'], null, $due);
            }
            json_out(['created' => count($ids), 'quarter' => $qtr]);

        case 'review_confirm':
            require_perm('cto.review.respond');
            $t = task_get(req_id());
            if (!$t || $t['Type1'] !== 'ACCESS_REVIEW' || $t['Status1'] !== 'Open') {
                json_error('NOT AN OPEN ACCESS REVIEW', 409);
            }
            if ((int) $t['AssignUid1'] !== me_id()) {
                json_error('ONLY THE ASSIGNED DEPARTMENT HEAD SIGNS THIS REVIEW', 403);
            }
            $removals = is_array($in['removals'] ?? null) ? $in['removals'] : [];
            $clean = [];
            foreach ($removals as $r) {
                $clean[] = validate((array) $r, ['what' => ['str', 200, true], 'holder' => ['str', 150, true]]);
            }
            $note = validate($in, ['Note1' => ['text', 2000, false]])['Note1'] ?? '';
            if ($clean) {
                task_create('ISSUE', 'cto', 'tasks_tb1:' . $t['TSKid1'], 'ACCESS REVIEW REMOVALS (' . count($clean) . ') // IT to remove', null, 'IT', add_business_days(date('Y-m-d'), 2), 1,
                    implode("\n", array_map(fn ($c) => "- {$c['holder']}: {$c['what']}", $clean)));
            }
            json_out(task_set_status((int) $t['TSKid1'], 'Done', 'Reviewed and signed. Confirmed all other holders. Removals: ' . count($clean) . ($note ? ". $note" : '')));

        case 'signoff_request':
            require_perm('cto.access.manage');
            $cli = (int) ($in['CLIid1'] ?? 0);
            $client = db_one('SELECT CLIid1, Company1, AcctUid1 FROM cgo_clients_tb1 WHERE CLIid1 = ?', [$cli]);
            if (!$client) {
                json_error('CLIENT NOT FOUND', 404);
            }
            $assets = db_all("SELECT Type1, Name1, Access1 FROM cto_assets_tb1 WHERE CLIid1 = ? AND Status1 NOT IN ('Retired','Wiped')", [$cli]);
            $list = implode("\n", array_map(fn ($x) => "- {$x['Type1']}: {$x['Name1']} ({$x['Access1']})", $assets));
            $id = task_create('ISSUE', 'coo', "cgo_clients_tb1:$cli", "CLIENT ACCESS SIGN-OFF // {$client['Company1']}: confirm removal of KAM access", $client['AcctUid1'] ? (int) $client['AcctUid1'] : null,
                $client['AcctUid1'] ? null : 'ACCTMGR', add_business_days(date('Y-m-d'), 5), 1,
                "Contract ended. Ask the client to confirm KAM's access is removed and sign the final access list (upload it as Offboarding Sign-off on the client record).\n$list");
            json_out(['TSKid1' => $id]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
