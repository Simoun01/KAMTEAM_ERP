<?php
// ============================================================================
// KAM ERP shared library - record panels used by every staff system:
// notes thread, files panel, history timeline, MY QUEUE, RAISE ISSUE / ESCALATE,
// REPORT SECURITY INCIDENT, user picker.
//
// The including file (each system's api/common.php) defines BEFORE including:
//   $REF_RULES      ['table_tb1' => ['view' => perm, 'edit' => perm], 'period' => [...]]
//   $GENERIC_DONE   task types this system may close with a plain DONE (e.g. ['ISSUE','CORRECTIVE'])
//   $SETTINGS_PERM  permission needed to change this system's settings (or null)
// ============================================================================
declare(strict_types=1);

$REF_RULES ??= [];
$GENERIC_DONE ??= ['ISSUE', 'CORRECTIVE'];
// Messages from outside (partner, client) go to a position. In a small company nobody may hold it, so they are also
// shown to whoever holds the permission that handles them; otherwise they would wait unseen.
const QUEUE_COVER = ['cgo:REFERRAL' => 'cgo.pipeline.qualify', 'cgo:SERVICE_INTEREST' => 'cgo.pipeline.qualify', 'cfo:COLLECTION' => 'cfo.payments.verify', 'cgo:KYC_CHECK' => 'cgo.partners.verify'];
$SETTINGS_PERM ??= null;

$user = require_login();

function ref_parts(string $ref): array
{
    if (!valid_ref($ref)) {
        json_error('INVALID REF', 422);
    }
    [$table, $id] = explode(':', $ref, 2);
    return [$table, $id];
}

/** May the current user see / write records under this ref? */
function ref_allowed(string $ref, string $mode = 'view'): bool
{
    global $REF_RULES;
    [$table, $id] = ref_parts($ref);
    if ($table === 'tasks_tb1') {
        $t = task_get((int) $id);
        return $t && ($t['ToSys1'] === APP_SYSTEM || $t['FromSys1'] === APP_SYSTEM || (int) $t['AssignUid1'] === me_id() || (int) $t['Uid1'] === me_id());
    }
    $rule = $REF_RULES[$table] ?? null;
    if (!$rule) {
        return false;
    }
    $perm = $rule[$mode] ?? $rule['view'];
    foreach ((array) $perm as $p) {
        if (can($p)) {
            return true;
        }
    }
    return false;
}

function require_ref(string $ref, string $mode = 'view'): void
{
    if (!ref_allowed($ref, $mode)) {
        json_error('NOT ALLOWED FOR THIS RECORD', 403);
    }
}

function issue_assignee(int $level, string $toSys): array
{
    if ($level === 1) {
        $mgr = db_val('SELECT m.AccountUid1 FROM chro_employees_tb1 e JOIN chro_employees_tb1 m ON m.EMPid1 = e.ManagerEMPid1 WHERE e.AccountUid1 = ?', [me_id()]);
        if ($mgr) {
            return [(int) $mgr, null];
        }
        return [null, 'DIVMGR'];
    }
    if ($level === 3) {
        return [null, SYSTEM_CHIEF[$toSys] ?? 'CEO'];
    }
    return [null, ESCALATION_LEVELS[$level][1]];
}

try {
    $a = action(
        ['notes', 'files', 'file', 'history', 'queue', 'tasks', 'users', 'settings', 'security_reports', 'signings', 'client_activity'],
        ['note_add', 'file_upload', 'file_link', 'issue_raise', 'issue_escalate', 'task_done', 'security_report', 'setting_set']
    );
    $in = input();

    switch ($a) {
        case 'notes':
            $ref = (string) q('ref', '');
            require_ref($ref);
            json_out(db_all(
                'SELECT n.NOTid1, n.Ref1, n.Type1, n.Body1, n.Due1, n.Visible1, n.NOTdate1, n.Uid1, u.Unamefull1 AS Author
                   FROM notes_tb1 n JOIN users_tb1 u ON u.Uid1 = n.Uid1 WHERE n.Ref1 = ? ORDER BY n.NOTid1 DESC LIMIT 200',
                [$ref]
            ));

        case 'files':
            $ref = (string) q('ref', '');
            require_ref($ref);
            json_out(db_all(
                'SELECT f.FILid1, f.Ref1, f.Kind1, f.Name1, f.Url1, f.Mime1, f.Size1, f.Expires1, f.Visible1, f.Class1, f.FILdate1, u.Unamefull1 AS Author, (u.Utype1 = \'CLIENT\') AS fromClient
                   FROM files_tb1 f JOIN users_tb1 u ON u.Uid1 = f.Uid1 WHERE f.Ref1 = ? ORDER BY f.FILid1 DESC',
                [$ref]
            ));

        case 'file':
            $f = db_one('SELECT * FROM files_tb1 WHERE FILid1 = ?', [q_int('id', 0)]);
            if (!$f) {
                json_error('FILE NOT FOUND', 404);
            }
            require_ref($f['Ref1'], $f['Class1'] === 'Restricted' ? 'edit' : 'view');
            file_send($f);

        case 'history':
            $ref = (string) q('ref', '');
            require_ref($ref);
            json_out(db_all(
                'SELECT a.AUDid1, a.System1, a.Action1, a.Before1, a.After1, a.AUDdate1, u.Unamefull1 AS Actor
                   FROM audit_tb1 a LEFT JOIN users_tb1 u ON u.Uid1 = a.Uid1 WHERE a.Ref1 = ? ORDER BY a.AUDid1 DESC LIMIT 200',
                [$ref]
            ));

        case 'tasks':
            $ref = (string) q('ref', '');
            require_ref($ref);
            json_out(db_all(
                'SELECT t.*, u.Unamefull1 AS FromName, a.Unamefull1 AS AssignName FROM tasks_tb1 t
                   JOIN users_tb1 u ON u.Uid1 = t.Uid1 LEFT JOIN users_tb1 a ON a.Uid1 = t.AssignUid1
                  WHERE t.Ref1 = ? ORDER BY t.TSKid1 DESC',
                [$ref]
            ));

        case 'queue':
            $cover = [];
            foreach (QUEUE_COVER as $k => $perm) {
                [$sys, $type] = explode(':', $k);
                if ($sys === APP_SYSTEM && can($perm)) {
                    $cover[] = $type;
                }
            }
            $cin = $cover ? "'" . implode("','", $cover) . "'" : "''"; // fixed constants, no user input
            $isChief = is_role(SYSTEM_CHIEF[APP_SYSTEM] ?? '-') ? 1 : 0;
            $types = array_values(array_unique(array_merge([$user['Utype1']], $user['titles'] ?? [])));   // role + every position held
            $tin = implode(',', array_fill(0, count($types), '?'));
            json_out(db_all(
                "SELECT t.*, u.Unamefull1 AS FromName, a.Unamefull1 AS AssignName
                   FROM tasks_tb1 t JOIN users_tb1 u ON u.Uid1 = t.Uid1 LEFT JOIN users_tb1 a ON a.Uid1 = t.AssignUid1
                  WHERE t.Status1 = 'Open' AND (
                        (t.ToSys1 = ? AND (t.AssignUid1 = ? OR (t.AssignUid1 IS NULL AND (t.AssignType1 IN ($tin) OR (t.AssignType1 IS NULL AND ? = 1) OR t.Type1 IN ($cin)))))
                        OR t.AssignUid1 = ?)
                  ORDER BY (t.Due1 IS NULL), t.Due1, t.TSKid1 LIMIT 300",
                array_merge([APP_SYSTEM, me_id()], $types, [$isChief, me_id()])
            ));

        case 'users':
            $qq = '%' . (string) q('q', '') . '%';
            $role = (string) q('role', '');
            $params = [$qq];
            $sql = "SELECT u.Uid1, u.Unamefull1, u.Utype1, e.Title1, e.Division1 FROM users_tb1 u
                      LEFT JOIN chro_employees_tb1 e ON e.AccountUid1 = u.Uid1
                     WHERE u.Ustats1 = 'Active' AND u.Utype1 NOT IN ('CLIENT','PARTNER') AND u.Unamefull1 LIKE ?";
            if ($role !== '' && in_array($role, STAFF_ROLES, true)) {
                $sql .= ' AND u.Utype1 = ?';
                $params[] = $role;
            }
            $perm = (string) q('perm', '');   // people who hold a permission, whatever their role
            if ($perm !== '' && isset(PERM_CATALOG[$perm])) {
                $sql .= ' AND u.Upermission1 LIKE ?';
                $params[] = '%"' . $perm . '"%';
            }
            json_out(db_all($sql . ' ORDER BY u.Unamefull1 LIMIT 500', $params));

        case 'settings':
            $prefix = (string) q('prefix', APP_SYSTEM . '.');
            $owned = SETTING_OWNERS[APP_SYSTEM] ?? [];
            if (!in_array($prefix, $owned, true)) {
                json_error('NOT THIS SYSTEM\'S SETTINGS', 403);
            }
            json_out(db_all('SELECT Key1, Value1, SETdate1 FROM settings_tb1 WHERE Key1 LIKE ? ORDER BY Key1', [$prefix . '%']));

        case 'note_add':
            $ref = (string) ($in['ref'] ?? '');
            require_ref($ref, 'edit');
            $v = validate($in, [
                'Type1'    => ['enum', ['Comment', 'Reply', 'Internal', 'Reminder', 'Health', 'Blocker', 'Kickoff', 'Review', 'Timeline'], true],
                'Body1'    => ['text', 5000, true],
                'Due1'     => ['date', false],
                'Visible1' => ['bool'],
            ]);
            if (APP_SYSTEM === 'chro' && ($why = religion_scan($v['Body1']))) {
                json_error($why, 422);
            }
            if ($v['Type1'] === 'Internal') {
                $v['Visible1'] = 0; // internal-only notes never reach the client
            }
            $row = ['Uid1' => me_id(), 'Ref1' => $ref] + $v;
            $id = db_insert('notes_tb1', $row);
            audit('CREATE', "notes_tb1:$id", null, $row);
            json_out(['NOTid1' => $id]);

        case 'file_upload':
            $ref = (string) ($in['ref'] ?? '');
            require_ref($ref, 'edit');
            json_out(['FILid1' => file_upload($ref, file_meta($in, (string) ($_FILES['file']['name'] ?? '')))]);

        case 'file_link':
            $ref = (string) ($in['ref'] ?? '');
            require_ref($ref, 'edit');
            json_out(['FILid1' => file_link($ref, file_meta($in), (string) ($in['Url1'] ?? ''))]);

        case 'issue_raise':
            $ref = (string) ($in['ref'] ?? '');
            require_ref($ref);
            $v = validate($in, [
                'Title1' => ['text', 200, true],
                'Note1'  => ['text', 4000, true],
                'ToSys1' => ['enum', SYSTEMS, false],
                'Due1'   => ['datetime', false],
            ]);
            $to = $v['ToSys1'] ?? APP_SYSTEM;
            [$au, $at] = issue_assignee(1, $to);
            $id = task_create('ISSUE', $to, $ref, $v['Title1'], $au, $at, $v['Due1'] ?? add_business_days(date('Y-m-d'), 2), 1, $v['Note1']);
            json_out(['TSKid1' => $id]);

        case 'issue_escalate':
            $t = task_get(req_id());
            if (!$t || $t['Type1'] !== 'ISSUE') {
                json_error('NOT AN ISSUE', 422);
            }
            if ($t['ToSys1'] !== APP_SYSTEM) {
                json_error('ESCALATE IT FROM THE ' . strtoupper($t['ToSys1']) . ' SYSTEM', 403);
            }
            if ($t['Status1'] !== 'Open') {
                json_error('ONLY OPEN ISSUES CAN BE ESCALATED', 409);
            }
            $lvl = (int) ($t['Level1'] ?? 1);
            if ($lvl >= 5) {
                json_error('ALREADY AT L5 BOARD / OWNERS', 409);
            }
            $reason = validate($in, ['Note1' => ['text', 2000, true]])['Note1'];
            $new = $lvl + 1;
            [$au, $at] = issue_assignee($new, $t['ToSys1']);
            $upd = ['Level1' => $new, 'AssignUid1' => $au, 'AssignType1' => $at,
                'Note1' => trim(($t['Note1'] ?? '') . "\n[ESCALATED TO " . ESCALATION_LEVELS[$new][0] . '] ' . $reason)];
            db_update('tasks_tb1', 'TSKid1', (int) $t['TSKid1'], $upd);
            audit('ESCALATE', 'tasks_tb1:' . $t['TSKid1'], ['Level1' => $lvl, 'AssignUid1' => $t['AssignUid1'], 'AssignType1' => $t['AssignType1']], $upd);
            json_out(['Level1' => $new]);

        case 'task_done':
            $t = task_get(req_id());
            if (!$t || !in_array($t['Type1'], $GENERIC_DONE, true)) {
                json_error('THIS TASK TYPE IS CLOSED FROM ITS OWN SCREEN', 422);
            }
            $mine = (int) $t['AssignUid1'] === me_id() || $t['AssignType1'] === $user['Utype1'] || in_array($t['AssignType1'], $user['titles'] ?? [], true)
                || ($t['AssignUid1'] === null && $t['AssignType1'] === null) || is_role(SYSTEM_CHIEF[APP_SYSTEM] ?? '-')
                || ($t['AssignUid1'] === null && isset(QUEUE_COVER[APP_SYSTEM . ':' . $t['Type1']]) && can(QUEUE_COVER[APP_SYSTEM . ':' . $t['Type1']]));
            if (!$mine) {
                json_error('NOT ASSIGNED TO YOU', 403);
            }
            $note = validate($in, ['Note1' => ['text', 4000, true]])['Note1'];
            json_out(task_set_status((int) $t['TSKid1'], 'Done', $note));

        case 'signings':
            // The staff bell: contracts a client signed in the portal (audit CLIENT_SIGN) in the last 30 days, newest first.
            // Only what the bell shows: company, contract number, who signed and when. ?after=<AUDid1> returns only newer ones.
            $after = max(0, (int) q('after', '0'));
            $rows = db_all("SELECT AUDid1, Ref1, After1, AUDdate1 FROM audit_tb1 WHERE Action1 = 'CLIENT_SIGN' AND AUDid1 > ? AND AUDdate1 >= ? ORDER BY AUDid1 DESC LIMIT 20",
                [$after, date('Y-m-d H:i:s', strtotime('-30 days'))]);
            $out = [];
            foreach ($rows as $r) {
                if (!preg_match('/^cgo_contracts_tb1:(\d+)$/', (string) $r['Ref1'], $m)) {
                    continue;
                }
                $c = db_one('SELECT CTRid1, No1, Company1, Status1 FROM vw_contracts1 WHERE CTRid1 = ?', [(int) $m[1]]);
                if (!$c) {
                    continue;
                }
                $a = json_decode((string) $r['After1'], true) ?: [];
                $out[] = ['id' => (int) $r['AUDid1'], 'at' => $r['AUDdate1'], 'CTRid1' => (int) $c['CTRid1'], 'No1' => $c['No1'], 'Company1' => $c['Company1'],
                    'Status1' => $c['Status1'], 'name' => $a['name'] ?? null, 'title' => $a['title'] ?? null];
            }
            json_out($out);

        case 'client_activity':
            // The staff bell: what clients did in the portal in the last 30 days, newest first. kind sign = signed a contract
            // (audit CLIENT_SIGN); kind view = opened a proposal, a task or a report, its product link or a file (CLIENT_VIEW).
            // sys + hash = where staff open it; the page shows only the items of systems the person can open.
            if (in_array($user['Utype1'], ['CLIENT', 'PARTNER'], true)) {
                json_error('NOT ALLOWED', 403);
            }
            $after = max(0, (int) q('after', '0'));
            $rows = db_all("SELECT a.AUDid1, a.Action1, a.Ref1, a.After1, a.AUDdate1, u.Unamefull1 AS ByName FROM audit_tb1 a LEFT JOIN users_tb1 u ON u.Uid1 = a.Uid1
                             WHERE a.Action1 IN ('CLIENT_SIGN','CLIENT_VIEW') AND a.AUDid1 > ? AND a.AUDdate1 >= ? ORDER BY a.AUDid1 DESC LIMIT 40",
                [$after, date('Y-m-d H:i:s', strtotime('-30 days'))]);
            $out = [];
            foreach ($rows as $r) {
                if (!preg_match('/^([a-z0-9_]+):(\d+)$/', (string) $r['Ref1'], $m)) {
                    continue;
                }
                $id = (int) $m[2];
                $a = json_decode((string) $r['After1'], true) ?: [];
                $base = ['id' => (int) $r['AUDid1'], 'at' => $r['AUDdate1'], 'who' => $r['ByName']];
                if ($r['Action1'] === 'CLIENT_SIGN') {
                    $c = $m[1] === 'cgo_contracts_tb1' ? db_one('SELECT CTRid1, No1, Company1, Status1 FROM vw_contracts1 WHERE CTRid1 = ?', [$id]) : null;
                    if ($c) {
                        $out[] = $base + ['kind' => 'sign', 'sys' => 'cgo', 'hash' => '#/contracts/' . $c['CTRid1'], 'CTRid1' => (int) $c['CTRid1'], 'No1' => $c['No1'], 'Company1' => $c['Company1'],
                            'Status1' => $c['Status1'], 'name' => $a['name'] ?? null, 'title' => $a['title'] ?? null, 'what' => 'signed contract ' . $c['No1']];
                    }
                    continue;
                }
                $item = match ($m[1]) {
                    'cgo_proposals_tb1' => db_one("SELECT c.Company1, CONCAT('proposal PRO-', p.PROid1, ' v', p.Version1) AS label, 'cgo' AS sys, CONCAT('#/proposals/', p.PROid1) AS hash
                                                     FROM cgo_proposals_tb1 p JOIN cgo_deals_tb1 d ON d.DEALid1 = p.DEALid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE p.PROid1 = ?", [$id]),
                    'coo_deliverables_tb1' => db_one("SELECT v.Company1, CONCAT('task \"', d.Title1, '\"') AS label, 'coo' AS sys, CONCAT('#/projects/task/', d.DLVid1) AS hash
                                                     FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 WHERE d.DLVid1 = ?", [$id]),
                    'coo_reports_tb1' => db_one("SELECT v.Company1, CONCAT(r.Type1, ' report REP-', r.REPid1) AS label, 'coo' AS sys, CONCAT('#/reports/', r.REPid1) AS hash
                                                     FROM coo_reports_tb1 r JOIN coo_projects_tb1 p ON p.PRJid1 = r.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 WHERE r.REPid1 = ?", [$id]),
                    default => null,
                };
                if (!$item) {
                    continue;
                }
                $w = (string) ($a['what'] ?? 'opened');
                $verb = $w === 'link' ? 'opened the product link of the' : (str_starts_with($w, 'file:') ? 'downloaded "' . ($a['name'] ?? 'a file') . '" from the' : 'opened the');
                $out[] = $base + ['kind' => 'view', 'sys' => $item['sys'], 'hash' => $item['hash'], 'Company1' => $item['Company1'], 'what' => "$verb {$item['label']}"];
            }
            json_out($out);

        case 'security_reports':
            // The department's SECURITY REPORT stream: reports sent from this system and how far the CTO team has taken
            // them. Staff see their own reports; the system's chief (and the CEO) see the whole department. Only the
            // report title, the CTO's reply and the incident's code / severity / status are shown: never the full
            // report, the timeline, evidence or internal notes.
            if (in_array($user['Utype1'], ['CLIENT', 'PARTNER'], true)) {
                json_error('NOT ALLOWED', 403);
            }
            $all = is_role(SYSTEM_CHIEF[APP_SYSTEM] ?? '-', 'CEO');
            $rows = db_all("SELECT t.TSKid1, t.Uid1, t.Title1, t.Status1, t.Due1, t.TSKdate1, t.Done1, t.Note1, u.Unamefull1 AS FromName
                              FROM tasks_tb1 t JOIN users_tb1 u ON u.Uid1 = t.Uid1
                             WHERE t.Type1 = 'SECURITY' AND t.ToSys1 = 'cto' AND t.FromSys1 = ? AND t.TSKdate1 >= DATE_SUB(NOW(), INTERVAL 180 DAY)"
                . ($all ? '' : ' AND t.Uid1 = ?') . ' ORDER BY t.TSKid1 DESC LIMIT 100', $all ? [APP_SYSTEM] : [APP_SYSTEM, me_id()]);
            $codes = [];
            foreach ($rows as &$r) {
                $note = (string) $r['Note1'];
                $r['incident'] = preg_match('/\nOpened (INC-[A-Za-z0-9-]+)/', $note, $m) ? $m[1] : null;
                $r['reply'] = preg_match('/\nNOT AN INCIDENT: ([^\n]+)/', $note, $m) ? $m[1] : null;
                $r['mine'] = (int) $r['Uid1'] === me_id();
                unset($r['Note1'], $r['Uid1']);
                if ($r['incident']) {
                    $codes[] = $r['incident'];
                }
            }
            unset($r);
            $inc = [];
            if ($codes) {
                foreach (db_all("SELECT Code1, Severity1, Type1, Status1, Contained1, Resolved1 FROM cto_security_tb1 WHERE Kind1 = 'Incident' AND Code1 IN (" . implode(',', array_fill(0, count($codes), '?')) . ')', $codes) as $i) {
                    $inc[$i['Code1']] = $i;
                }
            }
            foreach ($rows as &$r) {
                $i = $r['incident'] ? ($inc[$r['incident']] ?? null) : null;
                $r['inc'] = $i;
                $r['stage'] = match (true) {
                    $r['Status1'] === 'Open' => 'Received',
                    $i !== null => $i['Status1'] === 'Open' ? 'Investigating' : $i['Status1'],
                    $r['reply'] !== null => 'No incident',
                    default => 'Reviewed',
                };
            }
            unset($r);
            json_out(['rows' => $rows, 'scope' => $all ? 'department' : 'mine', 'system' => APP_SYSTEM]);

        case 'security_report':
            if (in_array($user['Utype1'], ['CLIENT', 'PARTNER'], true)) {
                json_error('NOT ALLOWED', 403);
            }
            $v = validate($in, [
                'What1'     => ['text', 3000, true],
                'When1'     => ['datetime', true],
                'Affected1' => ['text', 1000, false],
                'Personal1' => ['enum', ['Yes', 'No', 'Unknown'], true],
                'ref'       => ['str', 60, false],
            ]);
            $ref = (isset($v['ref']) && valid_ref($v['ref'])) ? $v['ref'] : 'users_tb1:' . me_id();
            $note = json_encode([
                'what' => $v['What1'], 'when' => $v['When1'], 'affected' => $v['Affected1'] ?? '', 'personalData' => $v['Personal1'],
                'reportedFrom' => APP_SYSTEM,
            ], JSON_UNESCAPED_UNICODE);
            // Security never climbs the ladder: Level1 is not used, straight to the CTO.
            $id = task_create('SECURITY', 'cto', $ref, 'SECURITY REPORT: ' . mb_substr($v['What1'], 0, 160), null, 'CTO', date('Y-m-d H:i:s', time() + 3600), null, $note);
            json_out(['TSKid1' => $id, 'message' => 'CALL OR MESSAGE THE CTO NOW // DO NOT INVESTIGATE OR DELETE ANYTHING']);

        case 'setting_set':
            if (!$SETTINGS_PERM || !can($SETTINGS_PERM)) {
                json_error('NOT ALLOWED', 403);
            }
            $v = validate($in, ['Key1' => ['str', 100, true], 'Value1' => ['text', 20000, false]]);
            setting_set($v['Key1'], $v['Value1'] ?? null);
            json_out(['saved' => true]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
