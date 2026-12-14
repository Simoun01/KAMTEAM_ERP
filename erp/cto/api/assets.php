<?php
// CTO System Control - 05 // ASSETS & DEVICES (cto_assets_tb1): client digital assets (KT-ONB-005) with
// renewal alerts and the vault, company devices (KT-IT-001 §3.2), REPORT LOST, client-offboarding wipe.
declare(strict_types=1);
const APP_SYSTEM = 'cto';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cto.php';

$user = require_login();
const ASSET_TYPES = ['Domain', 'Hosting', 'DNS', 'Website', 'Email', 'Social', 'Ad Account', 'Analytics', 'CRM', 'Software', 'Laptop', 'Phone', 'Security Key', 'Other'];
const DEVICE_TYPES = ['Laptop', 'Phone', 'Security Key'];
const ASSET_STATUSES = ['Active', 'Expiring', 'Expired', 'Lost', 'Wiped', 'Retired'];
const DEVICE_CHECKS = ['encryption' => 'Full-disk encryption', 'screenLock5min' => 'Screen lock ≤ 5 minutes', 'autoUpdates' => 'Automatic updates', 'antivirus' => 'Approved antivirus'];

function asset_flags(array $r): array
{
    $f = [];
    if ($r['Renewal1'] && !in_array($r['Status1'], ['Retired', 'Wiped', 'Lost'], true)) {
        $days = (int) floor((strtotime($r['Renewal1']) - strtotime(date('Y-m-d'))) / 86400);
        if ($days < 0) {
            $f[] = ['R', 'RENEWAL PASSED ' . $r['Renewal1']];
        } elseif ($days <= 7) {
            $f[] = ['R', "RENEWS IN {$days}D"];
        } elseif ($days <= 30) {
            $f[] = ['A', "RENEWS IN {$days}D"];
        }
    }
    if (in_array($r['Type1'], DEVICE_TYPES, true) && $r['CLIid1'] === null && !in_array($r['Status1'], ['Retired', 'Wiped', 'Lost'], true)) {
        $ck = json_decode((string) $r['Checklist1'], true) ?: [];
        $bad = array_keys(array_filter(DEVICE_CHECKS, fn ($k) => empty($ck[$k]), ARRAY_FILTER_USE_KEY));
        if ($bad) {
            $f[] = ['R', 'NON-COMPLIANT: ' . strtoupper(implode(', ', $bad))];
        }
    }
    if ($r['Status1'] === 'Lost') {
        $f[] = ['R', 'LOST'];
    }
    if ($r['Access1'] === 'Shared Login' && $r['Mfa1'] === 'Off') {
        $f[] = ['A', 'SHARED LOGIN WITHOUT MFA'];
    }
    return $f;
}

const AST_SELECT = "s.*, c.Company1, c.AiLimit1, c.Status1 AS ClientStatus,
    (SELECT u.Unamefull1 FROM cto_access_tb1 a JOIN users_tb1 u ON u.Uid1 = a.HolderUid1 WHERE a.Ref1 = CONCAT('cto_assets_tb1:', s.ASTid1) AND a.Level1 = 'Assigned' AND a.Status1 = 'Active' LIMIT 1) AS Holder,
    (SELECT a.HolderUid1 FROM cto_access_tb1 a WHERE a.Ref1 = CONCAT('cto_assets_tb1:', s.ASTid1) AND a.Level1 = 'Assigned' AND a.Status1 = 'Active' LIMIT 1) AS HolderUid1";

try {
    $a = action(['list', 'get', 'wipe_due', 'clients'], ['save', 'status', 'report_lost', 'device_check', 'issue', 'reveal', 'secret_set', 'client_wipe']);
    $in = input();

    switch ($a) {
        case 'clients':
            // client picker for asset / GHL forms (names only; no contacts)
            require_any(['cto.assets.view', 'cto.ghl.view', 'cto.access.view']);
            json_out(db_all("SELECT CLIid1, Code1, Company1, Status1, AiLimit1 FROM cgo_clients_tb1 WHERE Status1 <> 'Prospect' ORDER BY Company1"));

        case 'list':
            require_perm('cto.assets.view');
            $p = list_paging(['name' => 's.Name1', 'type' => 's.Type1', 'renewal' => 's.Renewal1', 'status' => 's.Status1', 'client' => 'c.Company1'], 's.Renewal1 IS NULL, s.Renewal1, s.Name1');
            $w = ['1=1'];
            $pr = [];
            $scope = (string) q('scope', 'client');
            $w[] = $scope === 'all' ? '1=1' : ($scope === 'devices' ? 's.CLIid1 IS NULL AND s.Type1 IN (\'Laptop\',\'Phone\',\'Security Key\')' : ($scope === 'kam' ? 's.CLIid1 IS NULL' : 's.CLIid1 IS NOT NULL'));
            if (($q = trim((string) q('q', ''))) !== '') {
                $w[] = '(s.Name1 LIKE ? OR s.Provider1 LIKE ? OR c.Company1 LIKE ?)';
                array_push($pr, "%$q%", "%$q%", "%$q%");
            }
            foreach (['type' => 's.Type1', 'status' => 's.Status1', 'access' => 's.Access1'] as $k => $col) {
                if (($v = (string) q($k, '')) !== '') {
                    $w[] = "$col = ?";
                    $pr[] = $v;
                }
            }
            if (($c = q_int('client')) !== null) {
                $w[] = 's.CLIid1 = ?';
                $pr[] = $c;
            }
            if (q('flag', '') === 'renewal') {
                $w[] = "s.Renewal1 IS NOT NULL AND s.Renewal1 <= DATE_ADD(CURDATE(), INTERVAL 30 DAY) AND s.Status1 NOT IN ('Retired','Wiped','Lost')";
            }
            $res = paged(AST_SELECT, 'FROM cto_assets_tb1 s LEFT JOIN cgo_clients_tb1 c ON c.CLIid1 = s.CLIid1 WHERE ' . implode(' AND ', $w), $pr, $p);
            $res['rows'] = array_map(fn ($r) => strip_secret($r) + ['flags' => asset_flags($r)], $res['rows']);
            json_out($res);

        case 'get':
            require_perm('cto.assets.view');
            $r = db_one('SELECT ' . AST_SELECT . ' FROM cto_assets_tb1 s LEFT JOIN cgo_clients_tb1 c ON c.CLIid1 = s.CLIid1 WHERE s.ASTid1 = ?', [req_id()]) ?? json_error('NOT FOUND', 404);
            $r = strip_secret($r) + ['flags' => asset_flags($r)];
            $r['checklist'] = json_decode((string) $r['Checklist1'], true) ?: null;
            $r['access'] = db_all("SELECT a.ACCid1, a.Level1, a.Expires1, a.Status1, COALESCE(u.Unamefull1, a.HolderEmail1) AS Holder FROM cto_access_tb1 a LEFT JOIN users_tb1 u ON u.Uid1 = a.HolderUid1 WHERE a.Ref1 = ? ORDER BY a.Status1", ['cto_assets_tb1:' . $r['ASTid1']]);
            $r['canReveal'] = can('cto.vault.reveal') && $r['HasSecret'] && (in_array($user['Utype1'], ['CTO', 'IT'], true) || ($r['CLIid1'] && vault_in_client_collection(me_id(), (int) $r['CLIid1']))) ? 1 : 0;
            json_out($r);

        case 'wipe_due':
            require_perm('cto.assets.manage');
            $days = (int) setting('cto.vault.client_wipe_days', '30');
            $rows = db_all("SELECT c.CLIid1, c.Company1, MAX(v.End1) AS Ended, COUNT(DISTINCT s.ASTid1) AS Secrets
                              FROM cgo_clients_tb1 c JOIN vw_contracts1 v ON v.CLIid1 = c.CLIid1 JOIN cto_assets_tb1 s ON s.CLIid1 = c.CLIid1 AND s.Secret1 IS NOT NULL
                             WHERE NOT EXISTS (SELECT 1 FROM vw_contracts1 x WHERE x.CLIid1 = c.CLIid1 AND x.Status1 = 'Signed' AND (x.End1 IS NULL OR x.End1 >= CURDATE()))
                             GROUP BY c.CLIid1, c.Company1 HAVING Ended IS NOT NULL AND Ended <= DATE_SUB(CURDATE(), INTERVAL ? DAY)", [$days]);
            json_out(['days' => $days, 'rows' => $rows, 'legalHold' => setting('privacy.legal_hold', '0') === '1']);

        // ------------------------------------------------------------------ writes
        case 'save':
            require_perm('cto.assets.manage');
            $id = isset($in['ASTid1']) && $in['ASTid1'] !== '' ? (int) $in['ASTid1'] : null;
            $v = validate($in, [
                'CLIid1' => ['int', 1, null, false], 'Type1' => ['enum', ASSET_TYPES, true], 'Name1' => ['str', 150, true], 'Provider1' => ['str', 100, false],
                'OwnedBy1' => ['enum', ['Client', 'KAM'], true], 'Url1' => ['url', false], 'Renewal1' => ['date', false], 'AutoRenew1' => ['bool'], 'Cost1' => ['money', false],
                'Access1' => ['enum', ['Invitation', 'Shared Login'], false], 'Mfa1' => ['enum', ['On', 'Off', 'Client Phone', 'N/A'], false], 'Login1' => ['str', 150, false],
            ], $id !== null);
            if (($v['Access1'] ?? null) === 'Shared Login' && empty($in['reason']) && $id === null) {
                json_error('SHARED LOGIN ONLY WHEN THE CLIENT CANNOT INVITE // GIVE THE REASON', 422);
            }
            if ($id === null) {
                $row = ['Uid1' => me_id(), 'Status1' => 'Active', 'Cost1' => $v['Cost1'] ?? '0.00'] + $v;
                if (in_array($v['Type1'], DEVICE_TYPES, true) && empty($v['CLIid1'])) {
                    $row['Checklist1'] = json_encode(array_fill_keys(array_keys(DEVICE_CHECKS), false) + ['wipedOn' => null]);
                    $row['OwnedBy1'] = 'KAM';
                }
                $new = db_insert('cto_assets_tb1', $row);
                audit('CREATE', "cto_assets_tb1:$new", null, $row + ['reason' => $in['reason'] ?? null]);
                json_out(['ASTid1' => $new]);
            }
            $before = db_one('SELECT * FROM cto_assets_tb1 WHERE ASTid1 = ?', [$id]) ?? json_error('NOT FOUND', 404);
            db_update('cto_assets_tb1', 'ASTid1', $id, $v);
            [$b, $af] = audit_diff(strip_secret($before), $v);
            audit('UPDATE', "cto_assets_tb1:$id", $b, $af);
            json_out(['ASTid1' => $id]);

        case 'status':
            require_perm('cto.assets.manage');
            $r = db_one('SELECT * FROM cto_assets_tb1 WHERE ASTid1 = ?', [req_id()]) ?? json_error('NOT FOUND', 404);
            $v = validate($in, ['Status1' => ['enum', ['Active', 'Expiring', 'Expired', 'Retired', 'Wiped'], true], 'Note1' => ['text', 500, false]]);
            $allowed = ['Active' => ['Expiring', 'Expired', 'Retired', 'Wiped'], 'Expiring' => ['Active', 'Expired', 'Retired'], 'Expired' => ['Active', 'Retired'], 'Lost' => ['Retired'], 'Wiped' => ['Active', 'Retired'], 'Retired' => []];
            if (!in_array($v['Status1'], $allowed[$r['Status1']] ?? [], true)) {
                json_error("CANNOT MOVE FROM {$r['Status1']} TO {$v['Status1']}", 409);
            }
            $upd = ['Status1' => $v['Status1']];
            if ($v['Status1'] === 'Wiped') {
                $ck = json_decode((string) $r['Checklist1'], true) ?: [];
                $ck['wipedOn'] = date('Y-m-d');
                $upd['Checklist1'] = json_encode($ck);
                if ($r['Secret1'] !== null) {
                    $upd['Secret1'] = null;
                }
            }
            if ($v['Status1'] === 'Active' && $r['Status1'] === 'Wiped' && in_array($r['Type1'], DEVICE_TYPES, true)) {
                if (db_val("SELECT 1 FROM cto_access_tb1 WHERE Ref1 = ? AND Level1 = 'Assigned' AND Status1 = 'Active'", ['cto_assets_tb1:' . $r['ASTid1']])) {
                    json_error('DEVICE STILL ISSUED', 409);
                }
            }
            db_update('cto_assets_tb1', 'ASTid1', (int) $r['ASTid1'], $upd);
            audit('STATUS', 'cto_assets_tb1:' . $r['ASTid1'], ['Status1' => $r['Status1']], $upd + ['note' => $v['Note1'] ?? null]);
            json_out(['Status1' => $v['Status1']]);

        case 'report_lost':
            require_any(['cto.assets.manage', 'cto.security.manage']);
            $r = db_one('SELECT * FROM cto_assets_tb1 WHERE ASTid1 = ?', [req_id()]) ?? json_error('NOT FOUND', 404);
            if (in_array($r['Status1'], ['Lost', 'Retired'], true)) {
                json_error('ALREADY ' . strtoupper($r['Status1']), 409);
            }
            $v = validate($in, ['Note1' => ['text', 1000, true], 'When1' => ['datetime', false]]);
            $res = db_tx(function () use ($r, $v) {
                db_update('cto_assets_tb1', 'ASTid1', (int) $r['ASTid1'], ['Status1' => 'Lost']);
                audit('STATUS', 'cto_assets_tb1:' . $r['ASTid1'], ['Status1' => $r['Status1']], ['Status1' => 'Lost']);
                $holder = db_val("SELECT HolderUid1 FROM cto_access_tb1 WHERE Ref1 = ? AND Level1 = 'Assigned' AND Status1 = 'Active' LIMIT 1", ['cto_assets_tb1:' . $r['ASTid1']]);
                if ($holder) {
                    db_exec('UPDATE users_tb1 SET Usess1 = Usess1 + 1 WHERE Uid1 = ?', [(int) $holder]);
                    audit('LOGOUT_ALL', "users_tb1:$holder", null, ['reason' => 'Lost device ' . $r['Name1']]);
                }
                $inc = incident_open(['Title1' => 'Lost device ' . $r['Name1'], 'Severity1' => 'High', 'Type1' => 'Lost Device', 'Source1' => 'Staff', 'Ref1' => 'cto_assets_tb1:' . $r['ASTid1'],
                    'PersonalData1' => 'Unknown', 'Opened1' => $v['When1'] ?? date('Y-m-d H:i:s'), 'Notes1' => $v['Note1'] . "\nNext: remote lock/wipe, revoke sessions (done), rotate secrets the holder could reveal."]);
                return ['incident' => $inc, 'holderLoggedOut' => (bool) $holder];
            });
            json_out($res);

        case 'device_check':
            require_perm('cto.assets.manage');
            $r = db_one('SELECT * FROM cto_assets_tb1 WHERE ASTid1 = ?', [req_id()]) ?? json_error('NOT FOUND', 404);
            if (!in_array($r['Type1'], DEVICE_TYPES, true) || $r['CLIid1'] !== null) {
                json_error('NOT A COMPANY DEVICE', 422);
            }
            $ck = json_decode((string) $r['Checklist1'], true) ?: [];
            foreach (array_keys(DEVICE_CHECKS) as $k) {
                if (array_key_exists($k, $in)) {
                    $ck[$k] = !empty($in[$k]);
                }
            }
            db_update('cto_assets_tb1', 'ASTid1', (int) $r['ASTid1'], ['Checklist1' => json_encode($ck)]);
            audit('UPDATE', 'cto_assets_tb1:' . $r['ASTid1'], ['Checklist1' => $r['Checklist1']], ['Checklist1' => $ck]);
            json_out(['checklist' => $ck]);

        case 'issue':
            require_perm('cto.assets.manage');
            $r = db_one('SELECT * FROM cto_assets_tb1 WHERE ASTid1 = ?', [req_id()]) ?? json_error('NOT FOUND', 404);
            $holder = (int) ($in['HolderUid1'] ?? 0);
            if (!db_val("SELECT 1 FROM users_tb1 WHERE Uid1 = ? AND Ustats1 IN ('Active','Pending') AND Utype1 NOT IN ('CLIENT','PARTNER')", [$holder])) {
                json_error('CHOOSE AN ACTIVE STAFF USER', 422);
            }
            if (db_val("SELECT 1 FROM cto_access_tb1 WHERE Ref1 = ? AND Level1 = 'Assigned' AND Status1 = 'Active'", ['cto_assets_tb1:' . $r['ASTid1']])) {
                json_error('DEVICE IS ALREADY ISSUED // RETURN AND WIPE IT FIRST', 409);
            }
            $ck = json_decode((string) $r['Checklist1'], true) ?: [];
            if (array_filter(DEVICE_CHECKS, fn ($l, $k) => empty($ck[$k]), ARRAY_FILTER_USE_BOTH)) {
                json_error('DEVICE IS NOT COMPLIANT // FIX THE CHECKLIST BEFORE ISSUING', 409);
            }
            $id = db_insert('cto_access_tb1', ['Uid1' => me_id(), 'HolderUid1' => $holder, 'Ref1' => 'cto_assets_tb1:' . $r['ASTid1'], 'Level1' => 'Assigned', 'Status1' => 'Active']);
            db_update('cto_assets_tb1', 'ASTid1', (int) $r['ASTid1'], ['Status1' => 'Active']);
            audit('CREATE', "cto_access_tb1:$id", null, ['device' => $r['Name1'], 'HolderUid1' => $holder]);
            json_out(['ACCid1' => $id]);

        case 'reveal':
            json_out(['secret' => vault_reveal('cto_assets_tb1', req_id()), 'seconds' => 30]);

        case 'secret_set':
            $id = req_id();
            $r = db_one('SELECT ASTid1, Access1 FROM cto_assets_tb1 WHERE ASTid1 = ?', [$id]) ?? json_error('NOT FOUND', 404);
            if ($r['Access1'] !== 'Shared Login') {
                json_error('ONLY SHARED-LOGIN ASSETS KEEP A SECRET // INVITATIONS NEED NONE', 409);
            }
            require_fresh_mfa((string) ($in['mfa'] ?? ''));
            vault_store('cto_assets_tb1', $id, (string) ($in['secret'] ?? ''));
            json_out(['saved' => true]);

        case 'client_wipe':
            require_perm('cto.vault.manage');
            if (setting('privacy.legal_hold', '0') === '1') {
                json_error('LEGAL HOLD IS ON // NOTHING CAN BE WIPED', 409);
            }
            $cli = (int) ($in['CLIid1'] ?? 0);
            $client = db_one('SELECT CLIid1, Company1 FROM cgo_clients_tb1 WHERE CLIid1 = ?', [$cli]) ?? json_error('CLIENT NOT FOUND', 404);
            $days = (int) setting('cto.vault.client_wipe_days', '30');
            $ended = db_val("SELECT MAX(End1) FROM vw_contracts1 WHERE CLIid1 = ?", [$cli]);
            $live = db_val("SELECT 1 FROM vw_contracts1 WHERE CLIid1 = ? AND Status1 = 'Signed' AND (End1 IS NULL OR End1 >= CURDATE())", [$cli]);
            if ($live || !$ended || $ended > date('Y-m-d', strtotime("-$days days"))) {
                json_error("WIPE IS ONLY DUE $days DAYS AFTER THE LAST CONTRACT ENDS", 409);
            }
            $res = db_tx(function () use ($cli, $client) {
                $ids = array_column(db_all('SELECT ASTid1 FROM cto_assets_tb1 WHERE CLIid1 = ? AND Secret1 IS NOT NULL', [$cli]), 'ASTid1');
                foreach ($ids as $aid) {
                    db_update('cto_assets_tb1', 'ASTid1', (int) $aid, ['Secret1' => null, 'Status1' => 'Wiped']);
                    audit('WIPE', "cto_assets_tb1:$aid", null, ['Secret1' => null, 'reason' => 'client offboarding']);
                }
                $sid = db_insert('cto_security_tb1', ['Uid1' => me_id(), 'Kind1' => 'Disposal', 'Code1' => next_code('DSP'), 'Title1' => "Wipe vault secrets: {$client['Company1']}", 'CLIid1' => $cli,
                    'OwnerUid1' => me_id(), 'ApproveUid1' => me_id(), 'Opened1' => date('Y-m-d H:i:s'), 'Resolved1' => date('Y-m-d H:i:s'), 'Status1' => 'Done',
                    'Notes1' => json_encode(['what' => 'client vault secrets', 'count' => count($ids), 'rule' => 'cto.vault.client_wipe_days', 'action' => 'Secret1 = NULL'])]);
                audit('CREATE', "cto_security_tb1:$sid", null, ['Kind1' => 'Disposal', 'count' => count($ids)]);
                return ['wiped' => count($ids), 'SECid1' => $sid];
            });
            json_out($res);
    }
} catch (Throwable $e) {
    fail_server($e);
}
