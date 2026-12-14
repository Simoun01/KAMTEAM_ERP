<?php
// CTO System Control - 03 // SYSTEMS REGISTER (cto_systems_tb1): approved software & AI list, new tool
// requests (KT-IT-002 §4), personal-data processing record (KT-IT-004 §2), critical systems and the
// key-person rule (KT-IT-006 §1), service accounts and API keys. Secret1 never leaves this file.
declare(strict_types=1);
const APP_SYSTEM = 'cto';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cto.php';

$user = require_login();
const SYS_CATEGORIES = ['Software', 'AI', 'Platform', 'Internal System', 'Client System'];
const SYS_STATUSES = ['Proposed', 'Approved', 'In Use', 'Degraded', 'Down', 'Retired', 'Rejected'];
const DATA_CLASSES = ['Restricted', 'Confidential', 'Internal', 'Public'];
const SYS_MOVES = [
    'Proposed' => ['Approved', 'Rejected'], 'Approved' => ['In Use', 'Retired'], 'In Use' => ['Degraded', 'Down', 'Retired'],
    'Degraded' => ['In Use', 'Down', 'Retired'], 'Down' => ['In Use', 'Degraded'], 'Rejected' => [], 'Retired' => [],
];

function sys_flags(array $r): array
{
    $flags = [];
    if ($r['Review1'] && $r['Review1'] <= date('Y-m-d', strtotime('+14 days')) && in_array($r['Category1'], ['Software', 'AI', 'Platform'], true)) {
        $flags[] = ['A', 'REVIEW DUE ' . $r['Review1']];
    }
    if ((int) $r['Tier1'] === 1 && (!$r['BackupUid1'] || $r['BackupUid1'] === $r['OwnerUid1'])) {
        $flags[] = ['R', 'KEY-PERSON RISK: NO BACKUP PERSON'];
    }
    if ($r['Login1'] && preg_match('/^(svc:|api-key:)/i', (string) $r['Login1'])) {
        $f = key_age_flag($r['Rotated1']);
        if ($f !== 'G') {
            $flags[] = [$f, 'KEY AGE ' . ($r['Rotated1'] ? 'ROTATED ' . $r['Rotated1'] : 'NEVER ROTATED')];
        }
        if (!empty($r['OwnerStatus']) && $r['OwnerStatus'] !== 'Active') {
            $flags[] = ['R', 'KEY OWNER OFFBOARDED // ROTATE NOW'];
        }
    }
    if (in_array($r['Status1'], ['Down', 'Degraded'], true)) {
        $flags[] = [$r['Status1'] === 'Down' ? 'R' : 'A', strtoupper($r['Status1'])];
    }
    if ($r['Renewal1'] && $r['Renewal1'] <= date('Y-m-d', strtotime('+30 days')) && $r['Renewal1'] >= date('Y-m-d')) {
        $flags[] = ['A', 'RENEWAL ' . $r['Renewal1']];
    }
    return $flags;
}

const SYS_SELECT = 's.*, o.Unamefull1 AS OwnerName, o.Ustats1 AS OwnerStatus, b.Unamefull1 AS BackupName, c.Company1';
const SYS_FROM = 'FROM cto_systems_tb1 s LEFT JOIN users_tb1 o ON o.Uid1 = s.OwnerUid1 LEFT JOIN users_tb1 b ON b.Uid1 = s.BackupUid1 LEFT JOIN cgo_clients_tb1 c ON c.CLIid1 = s.CLIid1';

try {
    $a = action(['list', 'get', 'pdp', 'critical', 'keys'], ['save', 'status', 'request', 'security_check', 'tool_cost', 'reveal', 'secret_set']);
    $in = input();

    switch ($a) {
        case 'list':
            require_perm('cto.systems.view');
            $p = list_paging(['name' => 's.Name1', 'category' => 's.Category1', 'status' => 's.Status1', 'review' => 's.Review1', 'tier' => 's.Tier1', 'cost' => 's.Cost1'], 's.Category1, s.Name1');
            $w = ['1=1'];
            $pr = [];
            if (($q = trim((string) q('q', ''))) !== '') {
                $w[] = '(s.Name1 LIKE ? OR s.Purpose1 LIKE ?)';
                array_push($pr, "%$q%", "%$q%");
            }
            foreach (['category' => 's.Category1', 'status' => 's.Status1'] as $k => $col) {
                if (($v = (string) q($k, '')) !== '') {
                    $w[] = "$col = ?";
                    $pr[] = $v;
                }
            }
            if (q('list', '') === 'approved') {
                $w[] = "s.Category1 IN ('Software','AI','Platform','Internal System') AND s.Status1 IN ('Approved','In Use','Degraded','Down')";
            }
            if (!can('cto.systems.manage')) {
                $w[] = "s.Category1 <> 'Client System'"; // staff see the approved list, not client builds
            }
            $res = paged(SYS_SELECT, SYS_FROM . ' WHERE ' . implode(' AND ', $w), $pr, $p);
            $res['rows'] = array_map(fn ($r) => strip_secret($r) + ['flags' => sys_flags($r)], $res['rows']);
            json_out($res);

        case 'get':
            require_perm('cto.systems.view');
            $r = db_one('SELECT ' . SYS_SELECT . ' ' . SYS_FROM . ' WHERE s.SYSid1 = ?', [req_id()]);
            if (!$r || ($r['Category1'] === 'Client System' && !can('cto.systems.manage'))) {
                json_error('NOT FOUND', 404);
            }
            $r = strip_secret($r) + ['flags' => sys_flags($r)];
            $r['access'] = can('cto.access.view') ? db_all("SELECT a.ACCid1, a.Level1, a.Expires1, a.Status1, COALESCE(u.Unamefull1, a.HolderEmail1) AS Holder FROM cto_access_tb1 a LEFT JOIN users_tb1 u ON u.Uid1 = a.HolderUid1 WHERE a.Ref1 = ? AND a.Status1 = 'Active'", ['cto_systems_tb1:' . $r['SYSid1']]) : [];
            $r['toolCost'] = task_latest('TOOL_COST', 'cto_systems_tb1:' . $r['SYSid1']);
            $r['securityCheck'] = db_one("SELECT Body1, NOTdate1 FROM notes_tb1 WHERE Ref1 = ? AND Type1 = 'Review' AND Body1 LIKE 'SECURITY CHECK%' ORDER BY NOTid1 DESC LIMIT 1", ['cto_systems_tb1:' . $r['SYSid1']]);
            json_out($r);

        case 'pdp':
            require_any(['cto.privacy.manage', 'cto.systems.manage']);
            $rows = db_all("SELECT s.SYSid1, s.Name1, s.Category1, s.DataClass1, s.Purpose1, s.Location1, s.Retention1, s.Status1, c.Company1,
                                   (SELECT COUNT(*) FROM cto_access_tb1 a WHERE a.Ref1 = CONCAT('cto_systems_tb1:', s.SYSid1) AND a.Status1 = 'Active') AS Holders
                              FROM cto_systems_tb1 s LEFT JOIN cgo_clients_tb1 c ON c.CLIid1 = s.CLIid1
                             WHERE s.PersonalData1 = 1 AND s.Status1 NOT IN ('Retired','Rejected') ORDER BY s.Name1");
            json_out($rows);

        case 'critical':
            require_perm('cto.systems.view');
            $rows = db_all('SELECT ' . SYS_SELECT . ' ' . SYS_FROM . " WHERE s.Tier1 IS NOT NULL AND s.Status1 NOT IN ('Retired','Rejected') ORDER BY s.Tier1, s.Name1");
            json_out(array_map(fn ($r) => strip_secret($r) + ['flags' => sys_flags($r), 'keyPerson' => (int) $r['Tier1'] === 1 && (!$r['BackupUid1'] || $r['BackupUid1'] === $r['OwnerUid1']) ? 1 : 0], $rows));

        case 'keys':
            require_perm('cto.systems.manage');
            $rows = db_all('SELECT ' . SYS_SELECT . ' ' . SYS_FROM . " WHERE (s.Login1 LIKE 'svc:%' OR s.Login1 LIKE 'api-key:%') AND s.Status1 NOT IN ('Retired','Rejected') ORDER BY s.Rotated1");
            json_out(array_map(fn ($r) => strip_secret($r) + ['age' => key_age_flag($r['Rotated1']), 'flags' => sys_flags($r)], $rows));

        // ------------------------------------------------------------------ writes
        case 'save':
            require_perm('cto.systems.manage');
            $id = isset($in['SYSid1']) && $in['SYSid1'] !== '' ? (int) $in['SYSid1'] : null;
            $v = validate($in, [
                'Name1' => ['str', 100, true], 'Category1' => ['enum', SYS_CATEGORIES, true], 'Purpose1' => ['str', 200, false], 'Plan1' => ['str', 100, false],
                'CLIid1' => ['int', 1, null, false], 'OwnerUid1' => ['int', 1, null, false], 'BackupUid1' => ['int', 1, null, false], 'DataClass1' => ['enum', DATA_CLASSES, true],
                'PersonalData1' => ['bool'], 'Location1' => ['str', 100, false], 'Retention1' => ['str', 100, false], 'Tier1' => ['int', 1, 2, false],
                'Rto1' => ['str', 30, false], 'Rpo1' => ['str', 30, false], 'Backup1' => ['str', 200, false], 'RestoreRef1' => ['url', false], 'Mfa1' => ['bool'],
                'Login1' => ['str', 150, false], 'Review1' => ['date', false], 'Renewal1' => ['date', false], 'Cost1' => ['money', false], 'Checked1' => ['datetime', false], 'CheckOk1' => ['bool'],
            ], $id !== null);
            if ($id === null) {
                $row = ['Uid1' => me_id(), 'Status1' => 'Approved'] + $v;
                $row['Cost1'] = $row['Cost1'] ?? '0.00';
                $new = db_insert('cto_systems_tb1', $row);
                audit('CREATE', "cto_systems_tb1:$new", null, $row);
                json_out(['SYSid1' => $new]);
            }
            $before = db_one('SELECT * FROM cto_systems_tb1 WHERE SYSid1 = ?', [$id]);
            if (!$before) {
                json_error('NOT FOUND', 404);
            }
            unset($v['SYSid1']);
            db_update('cto_systems_tb1', 'SYSid1', $id, $v);
            [$b, $af] = audit_diff(strip_secret($before), $v);
            audit('UPDATE', "cto_systems_tb1:$id", $b, $af);
            json_out(['SYSid1' => $id]);

        case 'status':
            require_perm('cto.systems.manage');
            $r = db_one('SELECT * FROM cto_systems_tb1 WHERE SYSid1 = ?', [req_id()]);
            if (!$r) {
                json_error('NOT FOUND', 404);
            }
            $to = validate($in, ['Status1' => ['enum', SYS_STATUSES, true], 'Note1' => ['text', 1000, false]]);
            if (!in_array($to['Status1'], SYS_MOVES[$r['Status1']] ?? [], true)) {
                json_error("CANNOT MOVE FROM {$r['Status1']} TO {$to['Status1']}", 409);
            }
            if ($r['Status1'] === 'Proposed' && $to['Status1'] === 'Approved') {
                if ((int) $r['Uid1'] === me_id()) {
                    json_error('THE REQUESTER CANNOT APPROVE THEIR OWN TOOL', 403);
                }
                if (!db_val("SELECT 1 FROM notes_tb1 WHERE Ref1 = ? AND Type1 = 'Review' AND Body1 LIKE 'SECURITY CHECK%PASS%'", ['cto_systems_tb1:' . $r['SYSid1']])) {
                    json_error('RECORD A PASSING SECURITY CHECK FIRST', 409);
                }
                if ((float) $r['Cost1'] > 0) {
                    $tc = task_latest('TOOL_COST', 'cto_systems_tb1:' . $r['SYSid1']);
                    if (!$tc || $tc['Status1'] !== 'Approved') {
                        json_error('PAID TOOL // NEEDS AN APPROVED TOOL_COST TASK FROM THE CFO', 409);
                    }
                }
            }
            if ($to['Status1'] === 'Rejected' && empty($to['Note1'])) {
                json_error('GIVE A REASON (ANY DATA IN THE TOOL MUST BE DELETED OR MOVED BACK)', 422);
            }
            db_update('cto_systems_tb1', 'SYSid1', (int) $r['SYSid1'], ['Status1' => $to['Status1']]);
            audit('STATUS', 'cto_systems_tb1:' . $r['SYSid1'], ['Status1' => $r['Status1']], ['Status1' => $to['Status1'], 'note' => $to['Note1'] ?? null]);
            json_out(['Status1' => $to['Status1']]);

        case 'request':
            require_perm('cto.systems.request');
            $v = validate($in, ['Name1' => ['str', 100, true], 'Category1' => ['enum', ['Software', 'AI', 'Platform'], true], 'Purpose1' => ['str', 200, true], 'Plan1' => ['str', 100, false],
                'Cost1' => ['money', true], 'Users1' => ['str', 200, true], 'Data1' => ['enum', DATA_CLASSES, true], 'PersonalData1' => ['bool']]);
            $row = ['Uid1' => me_id(), 'Name1' => $v['Name1'], 'Category1' => $v['Category1'], 'Purpose1' => $v['Purpose1'], 'Plan1' => $v['Plan1'] ?? null, 'Cost1' => $v['Cost1'],
                'DataClass1' => $v['Data1'], 'PersonalData1' => $v['PersonalData1'] ?? 0, 'OwnerUid1' => me_id(), 'Status1' => 'Proposed', 'Mfa1' => 0];
            $id = db_insert('cto_systems_tb1', $row);
            audit('CREATE', "cto_systems_tb1:$id", null, $row + ['users' => $v['Users1']]);
            db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => "cto_systems_tb1:$id", 'Type1' => 'Comment', 'Body1' => "NEW TOOL REQUEST: users {$v['Users1']}; data {$v['Data1']}" . (!empty($v['PersonalData1']) ? ' incl. personal data' : ''), 'Visible1' => 0]);
            task_create('ISSUE', 'cto', "cto_systems_tb1:$id", "NEW TOOL REQUEST // {$v['Name1']}: security check needed", null, 'CTO', add_business_days(date('Y-m-d'), 5), 1, $v['Purpose1']);
            json_out(['SYSid1' => $id]);

        case 'security_check':
            require_perm('cto.systems.manage');
            $id = req_id();
            if (!db_val('SELECT 1 FROM cto_systems_tb1 WHERE SYSid1 = ?', [$id])) {
                json_error('NOT FOUND', 404);
            }
            $v = validate($in, ['mfa' => ['bool'], 'location' => ['str', 100, true], 'training' => ['enum', ['No training on our data', 'Trains on our data', 'Unknown'], true],
                'admin' => ['bool'], 'export' => ['bool'], 'Note1' => ['text', 1000, false]]);
            $pass = !empty($v['mfa']) && $v['training'] === 'No training on our data' && !empty($v['admin']) && !empty($v['export']);
            $body = sprintf("SECURITY CHECK %s // MFA: %s · data location: %s · training: %s · admin controls: %s · export: %s%s", $pass ? 'PASS' : 'FAIL',
                $v['mfa'] ? 'yes' : 'no', $v['location'], $v['training'], $v['admin'] ? 'yes' : 'no', $v['export'] ? 'yes' : 'no', !empty($v['Note1']) ? "\n" . $v['Note1'] : '');
            $nid = db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => "cto_systems_tb1:$id", 'Type1' => 'Review', 'Body1' => $body, 'Visible1' => 0]);
            db_update('cto_systems_tb1', 'SYSid1', $id, ['Mfa1' => !empty($v['mfa']) ? 1 : 0, 'Location1' => $v['location']]);
            audit('REVIEW', "cto_systems_tb1:$id", null, ['pass' => $pass, 'note' => $nid]);
            json_out(['pass' => $pass]);

        case 'tool_cost':
            require_perm('cto.systems.manage');
            $r = db_one('SELECT * FROM cto_systems_tb1 WHERE SYSid1 = ?', [req_id()]);
            if (!$r) {
                json_error('NOT FOUND', 404);
            }
            if ((float) $r['Cost1'] <= 0) {
                json_error('FREE TOOL // NO CFO COST APPROVAL NEEDED', 409);
            }
            if (task_open_exists('TOOL_COST', 'cto_systems_tb1:' . $r['SYSid1'])) {
                json_error('A TOOL_COST TASK IS ALREADY OPEN', 409);
            }
            $id = task_create('TOOL_COST', 'cfo', 'cto_systems_tb1:' . $r['SYSid1'], "TOOL COST // {$r['Name1']} \${$r['Cost1']}/month ({$r['Plan1']})", null, 'CFO', add_business_days(date('Y-m-d'), 3), null,
                'Purpose: ' . ($r['Purpose1'] ?? '') . '. Data class ' . $r['DataClass1'] . '.');
            json_out(['TSKid1' => $id]);

        case 'reveal':
            json_out(['secret' => vault_reveal('cto_systems_tb1', req_id()), 'seconds' => 30]);

        case 'secret_set':
            $id = req_id();
            if (!db_val('SELECT 1 FROM cto_systems_tb1 WHERE SYSid1 = ?', [$id])) {
                json_error('NOT FOUND', 404);
            }
            require_fresh_mfa((string) ($in['mfa'] ?? ''));
            vault_store('cto_systems_tb1', $id, (string) ($in['secret'] ?? ''));
            json_out(['saved' => true]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
