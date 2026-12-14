<?php
// CTO System Control - 04 // GHL: KAM's own GHL account (a systems-register row + its CRM-build ISSUE
// tasks) and client sub-accounts (cto_ghl_tb1) with the QA §08 setup checklist.
declare(strict_types=1);
const APP_SYSTEM = 'cto';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cto.php';

$user = require_login();
const GHL_STATUSES = ['Setup', 'Live', 'Paused', 'Closed'];
const GHL_MOVES = ['Setup' => ['Live', 'Closed'], 'Live' => ['Paused', 'Closed'], 'Paused' => ['Live', 'Closed'], 'Closed' => []];
const GHL_CHECKLIST = ['Snapshot loaded', 'Domain connected', 'Email sending verified (SPF/DKIM)', 'Phone number A2P registered', 'Pipelines set', 'Users invited (least privilege)', 'Test lead end-to-end', 'Client owner access'];

try {
    $a = action(['list', 'get', 'kam'], ['save', 'status', 'check']);
    $in = input();

    switch ($a) {
        case 'list':
            require_perm('cto.ghl.view');
            $p = list_paging(['name' => 'g.Name1', 'status' => 'g.Status1', 'live' => 'g.Live1', 'client' => 'c.Company1'], 'g.Status1, g.Name1');
            $w = ['1=1'];
            $pr = [];
            if (($q = trim((string) q('q', ''))) !== '') {
                $w[] = '(g.Name1 LIKE ? OR g.Location1 LIKE ? OR c.Company1 LIKE ?)';
                array_push($pr, "%$q%", "%$q%", "%$q%");
            }
            if (($s = (string) q('status', '')) !== '') {
                $w[] = 'g.Status1 = ?';
                $pr[] = $s;
            }
            $res = paged("g.*, c.Company1, c.AiLimit1, (SELECT COUNT(*) FROM cto_access_tb1 x WHERE x.Ref1 = CONCAT('cto_ghl_tb1:', g.GHLid1) AND x.Status1 = 'Active') AS Holders",
                'FROM cto_ghl_tb1 g JOIN cgo_clients_tb1 c ON c.CLIid1 = g.CLIid1 WHERE ' . implode(' AND ', $w), $pr, $p);
            foreach ($res['rows'] as &$r) {
                $ck = json_decode((string) $r['Checklist1'], true) ?: [];
                $r['checkDone'] = count(array_filter($ck, fn ($x) => !empty($x['done'])));
                $r['checkTotal'] = count($ck) ?: count(GHL_CHECKLIST);
            }
            json_out($res);

        case 'get':
            require_perm('cto.ghl.view');
            $r = db_one('SELECT g.*, c.Company1, c.AiLimit1 FROM cto_ghl_tb1 g JOIN cgo_clients_tb1 c ON c.CLIid1 = g.CLIid1 WHERE g.GHLid1 = ?', [req_id()]);
            if (!$r) {
                json_error('NOT FOUND', 404);
            }
            $r['checklist'] = json_decode((string) $r['Checklist1'], true) ?: array_map(fn ($t) => ['item' => $t, 'done' => false], GHL_CHECKLIST);
            $r['access'] = db_all("SELECT a.ACCid1, a.Level1, a.Expires1, COALESCE(u.Unamefull1, a.HolderEmail1) AS Holder FROM cto_access_tb1 a LEFT JOIN users_tb1 u ON u.Uid1 = a.HolderUid1 WHERE a.Ref1 = ? AND a.Status1 = 'Active'", ['cto_ghl_tb1:' . $r['GHLid1']]);
            json_out($r);

        case 'kam':
            require_perm('cto.ghl.view');
            $sys = db_one("SELECT SYSid1, Name1, OwnerUid1, BackupUid1, Tier1, Status1, Rotated1 FROM cto_systems_tb1 WHERE Name1 LIKE 'GoHighLevel%' AND CLIid1 IS NULL ORDER BY SYSid1 LIMIT 1");
            if (!$sys) {
                json_out(['system' => null, 'issues' => [], 'exports' => []]);
            }
            $issues = db_all("SELECT t.*, a.Unamefull1 AS AssignName FROM tasks_tb1 t LEFT JOIN users_tb1 a ON a.Uid1 = t.AssignUid1 WHERE t.Type1 = 'ISSUE' AND t.Ref1 = ? ORDER BY t.Status1 = 'Open' DESC, t.Due1", ['cto_systems_tb1:' . $sys['SYSid1']]);
            $exports = db_all("SELECT SECid1, Title1, Status1, COALESCE(Resolved1, Opened1) AS At1 FROM cto_security_tb1 WHERE Kind1 = 'Maintenance' AND Type1 = 'Backup Check' AND Title1 LIKE '%GHL%' ORDER BY SECid1 DESC LIMIT 12");
            $sys['keyPerson'] = (!$sys['BackupUid1'] || $sys['BackupUid1'] === $sys['OwnerUid1']) ? 1 : 0;
            json_out(['system' => $sys, 'issues' => $issues, 'exports' => $exports]);

        case 'save':
            require_perm('cto.ghl.manage');
            $id = isset($in['GHLid1']) && $in['GHLid1'] !== '' ? (int) $in['GHLid1'] : null;
            $v = validate($in, ['CLIid1' => ['int', 1, null, true], 'Location1' => ['str', 50, true], 'Name1' => ['str', 150, true], 'Snapshot1' => ['str', 100, false],
                'Plan1' => ['str', 50, false], 'Cost1' => ['money', false]], $id !== null);
            if (isset($v['Location1']) && db_val('SELECT 1 FROM cto_ghl_tb1 WHERE Location1 = ? AND GHLid1 <> ?', [$v['Location1'], $id ?? 0])) {
                json_error('THIS GHL LOCATION ID IS ALREADY REGISTERED', 409);
            }
            if ($id === null) {
                $row = ['Uid1' => me_id(), 'Status1' => 'Setup', 'Cost1' => $v['Cost1'] ?? '0.00', 'Checklist1' => json_encode(array_map(fn ($t) => ['item' => $t, 'done' => false], GHL_CHECKLIST))] + $v;
                $new = db_insert('cto_ghl_tb1', $row);
                audit('CREATE', "cto_ghl_tb1:$new", null, $row);
                json_out(['GHLid1' => $new]);
            }
            $before = db_one('SELECT * FROM cto_ghl_tb1 WHERE GHLid1 = ?', [$id]) ?? json_error('NOT FOUND', 404);
            db_update('cto_ghl_tb1', 'GHLid1', $id, $v);
            [$b, $af] = audit_diff($before, $v);
            audit('UPDATE', "cto_ghl_tb1:$id", $b, $af);
            json_out(['GHLid1' => $id]);

        case 'check':
            require_perm('cto.ghl.manage');
            $r = db_one('SELECT * FROM cto_ghl_tb1 WHERE GHLid1 = ?', [req_id()]) ?? json_error('NOT FOUND', 404);
            $ck = json_decode((string) $r['Checklist1'], true) ?: array_map(fn ($t) => ['item' => $t, 'done' => false], GHL_CHECKLIST);
            $i = (int) ($in['index'] ?? -1);
            if (!isset($ck[$i])) {
                json_error('UNKNOWN CHECKLIST ITEM', 422);
            }
            $ck[$i]['done'] = !empty($in['done']);
            db_update('cto_ghl_tb1', 'GHLid1', (int) $r['GHLid1'], ['Checklist1' => json_encode($ck)]);
            audit('UPDATE', 'cto_ghl_tb1:' . $r['GHLid1'], null, ['checklist' => $ck[$i]]);
            json_out(['checklist' => $ck]);

        case 'status':
            require_perm('cto.ghl.manage');
            $r = db_one('SELECT * FROM cto_ghl_tb1 WHERE GHLid1 = ?', [req_id()]) ?? json_error('NOT FOUND', 404);
            $to = validate($in, ['Status1' => ['enum', GHL_STATUSES, true]])['Status1'];
            if (!in_array($to, GHL_MOVES[$r['Status1']], true)) {
                json_error("CANNOT MOVE FROM {$r['Status1']} TO $to", 409);
            }
            $upd = ['Status1' => $to];
            if ($to === 'Live') {
                $ck = json_decode((string) $r['Checklist1'], true) ?: [];
                if (!$ck || array_filter($ck, fn ($x) => empty($x['done']))) {
                    json_error('FINISH THE SETUP CHECKLIST BEFORE GOING LIVE', 409);
                }
                $upd['Live1'] = $r['Live1'] ?: date('Y-m-d');
            }
            if ($to === 'Closed') {
                $upd['Closed1'] = date('Y-m-d');
            }
            db_update('cto_ghl_tb1', 'GHLid1', (int) $r['GHLid1'], $upd);
            audit('STATUS', 'cto_ghl_tb1:' . $r['GHLid1'], ['Status1' => $r['Status1']], $upd);
            json_out($upd);
    }
} catch (Throwable $e) {
    fail_server($e);
}
