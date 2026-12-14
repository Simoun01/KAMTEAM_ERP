<?php
// CTO System Control - 08 // PRIVACY (DPO, KT-IT-004): data subject requests, privacy impact assessments,
// retention & disposal (the only hard deletes in the ERP, after approval, logged as Kind = Disposal).
declare(strict_types=1);
const APP_SYSTEM = 'cto';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cto.php';

$user = require_login();
const DSR_TYPES = ['Access', 'Correct', 'Delete', 'Object', 'Forwarded to Client'];
const DSR_MOVES = ['Received' => ['Verified', 'Forwarded'], 'Verified' => ['Answered', 'Forwarded'], 'Answered' => [], 'Forwarded' => []];

/**
 * Retention rules the ERP can act on, keyed by a short code (cto_security_tb1.Type1 is VARCHAR(20));
 * $y() reads the matching privacy.retention setting key. 'run' = what RUN does (anonymize/delete) or null = record only.
 * Counts are computed live; nothing is touched until a Disposal entry is Approved.
 */
function retention_rules(): array
{
    $ret = setting_json('privacy.retention', []) ?: [];
    $y = fn (string $k, int $d) => (int) ($ret[$k]['years'] ?? $d);
    $heldClients = array_map('intval', json_decode((string) setting('privacy.legal_hold.clients', '[]'), true) ?: []);
    $notHeld = $heldClients ? ' AND c.CLIid1 NOT IN (' . implode(',', $heldClients) . ')' : '';
    return [
        'leads' => ['label' => 'Leads that never became clients', 'keep' => $y('leads_never_clients', 2) . ' years after last contact', 'run' => 'anonymize contacts',
            'sql' => "FROM cgo_contacts_tb1 n JOIN cgo_clients_tb1 c ON c.CLIid1 = n.CLIid1 WHERE c.Status1 = 'Prospect' AND n.Name1 <> 'ANONYMIZED'$notHeld
                      AND GREATEST(c.CLIdate1, COALESCE((SELECT MAX(d.DEALdate1) FROM cgo_deals_tb1 d WHERE d.CLIid1 = c.CLIid1), c.CLIdate1)) < DATE_SUB(NOW(), INTERVAL " . $y('leads_never_clients', 2) . ' YEAR)',
            'key' => 'n.CNTid1'],
        'applications' => ['label' => 'Unsuccessful job applications', 'keep' => $y('unsuccessful_applications', 1) . ' year after the decision', 'run' => 'anonymize candidates',
            'sql' => "FROM chro_candidates_tb1 n WHERE n.Stage1 IN ('Rejected','Withdrew') AND n.Name1 <> 'ANONYMIZED' AND n.StageOn1 < DATE_SUB(CURDATE(), INTERVAL " . $y('unsuccessful_applications', 1) . ' YEAR)', 'key' => 'n.CANid1'],
        'reports' => ['label' => 'Client reports and evidence', 'keep' => $y('client_reports_evidence', 3) . ' years', 'run' => null,
            'sql' => "FROM files_tb1 n WHERE n.Kind1 IN ('Evidence','Report') AND n.FILdate1 < DATE_SUB(NOW(), INTERVAL " . $y('client_reports_evidence', 3) . ' YEAR)', 'key' => 'n.FILid1'],
        'contracts' => ['label' => 'Contracts and proposals', 'keep' => $y('contracts_proposals', 5) . ' years after the contract ends', 'run' => null,
            'sql' => "FROM cgo_contracts_tb1 n WHERE n.End1 < DATE_SUB(CURDATE(), INTERVAL " . $y('contracts_proposals', 5) . ' YEAR)', 'key' => 'n.CTRid1'],
        'access' => ['label' => 'Access records and offboarding sign-offs', 'keep' => $y('access_records_signoffs', 3) . ' years after the contract ends', 'run' => 'delete revoked access rows',
            'sql' => "FROM cto_access_tb1 n WHERE n.Status1 = 'Revoked' AND n.Revoked1 < DATE_SUB(NOW(), INTERVAL " . $y('access_records_signoffs', 3) . ' YEAR)', 'key' => 'n.ACCid1'],
        'commissions' => ['label' => 'Partner and commission records', 'keep' => $y('partner_commission_records', 5) . ' years after the last payout', 'run' => null,
            'sql' => "FROM cfo_commissions_tb1 n WHERE n.COMdate1 < DATE_SUB(NOW(), INTERVAL " . $y('partner_commission_records', 5) . ' YEAR)', 'key' => 'n.COMid1'],
        'security_logs' => ['label' => 'Security logs and incidents', 'keep' => $y('security_logs_incidents', 3) . ' years after closure', 'run' => 'delete login audit rows',
            'sql' => "FROM audit_tb1 n WHERE n.System1 = 'auth' AND n.AUDdate1 < DATE_SUB(NOW(), INTERVAL " . $y('security_logs_incidents', 3) . ' YEAR)', 'key' => 'n.AUDid1'],
        'hr_finance' => ['label' => 'Employee, payroll and financial records', 'keep' => 'Per BIR/DOLE // FINANCE AND HR TO CONFIRM (NO DEFAULT)', 'run' => null, 'sql' => null, 'key' => null],
    ];
}

function legal_hold(): bool
{
    return setting('privacy.legal_hold', '0') === '1';
}

try {
    $a = action(['dsr_list', 'pia', 'retention', 'disposals'], ['dsr_create', 'dsr_status', 'disposal_propose', 'disposal_approve', 'disposal_run']);
    $in = input();
    require_any(['cto.privacy.manage', 'cto.security.view']);

    switch ($a) {
        case 'dsr_list':
            $rows = db_all("SELECT s.*, c.Company1, o.Unamefull1 AS OwnerName FROM cto_security_tb1 s LEFT JOIN cgo_clients_tb1 c ON c.CLIid1 = s.CLIid1 LEFT JOIN users_tb1 o ON o.Uid1 = s.OwnerUid1
                              WHERE s.Kind1 = 'DSR' ORDER BY s.Status1 IN ('Answered','Forwarded'), s.Due1");
            foreach ($rows as &$r) {
                $r['late'] = $r['Due1'] && $r['Due1'] < date('Y-m-d') && !in_array($r['Status1'], ['Answered', 'Forwarded'], true) ? 1 : 0;
            }
            json_out($rows);

        case 'pia':
            $clients = db_all("SELECT c.CLIid1, c.Code1, c.Company1, c.Industry1, c.AiLimit1, c.Status1,
                                      (SELECT COUNT(*) FROM files_tb1 f WHERE f.Ref1 = CONCAT('cgo_clients_tb1:', c.CLIid1) AND f.Kind1 = 'PIA') AS Pia,
                                      (SELECT COUNT(*) FROM files_tb1 f WHERE f.Ref1 = CONCAT('cgo_clients_tb1:', c.CLIid1) AND f.Kind1 = 'DPA') AS Dpa,
                                      (SELECT GROUP_CONCAT(p.Code1, ' ', p.Status1 SEPARATOR ', ') FROM coo_projects_tb1 p JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 WHERE v.CLIid1 = c.CLIid1) AS Projects
                                 FROM cgo_clients_tb1 c WHERE c.Regulated1 = 1 ORDER BY c.Company1");
            $systems = db_all("SELECT s.SYSid1, s.Name1, s.Category1, s.DataClass1, s.Status1,
                                      (SELECT COUNT(*) FROM files_tb1 f WHERE f.Ref1 = CONCAT('cto_systems_tb1:', s.SYSid1) AND f.Kind1 = 'PIA') AS Pia
                                 FROM cto_systems_tb1 s WHERE s.PersonalData1 = 1 AND s.DataClass1 = 'Restricted' AND s.Status1 NOT IN ('Retired','Rejected') ORDER BY s.Name1");
            json_out(['clients' => $clients, 'systems' => $systems]);

        case 'retention':
            $out = [];
            foreach (retention_rules() as $k => $r) {
                $out[] = ['key' => $k, 'label' => $r['label'], 'keep' => $r['keep'], 'run' => $r['run'], 'due' => $r['sql'] ? (int) db_val("SELECT COUNT(*) {$r['sql']}") : null,
                    'open' => (int) db_val("SELECT COUNT(*) FROM cto_security_tb1 WHERE Kind1 = 'Disposal' AND Type1 = ? AND Status1 IN ('Requested','Approved')", [$k])];
            }
            json_out(['rules' => $out, 'legalHold' => legal_hold(), 'heldClients' => json_decode((string) setting('privacy.legal_hold.clients', '[]'), true) ?: []]);

        case 'disposals':
            $rows = db_all("SELECT s.*, o.Unamefull1 AS OwnerName, ap.Unamefull1 AS Approver, c.Company1 FROM cto_security_tb1 s LEFT JOIN users_tb1 o ON o.Uid1 = s.OwnerUid1
                              LEFT JOIN users_tb1 ap ON ap.Uid1 = s.ApproveUid1 LEFT JOIN cgo_clients_tb1 c ON c.CLIid1 = s.CLIid1 WHERE s.Kind1 = 'Disposal' ORDER BY s.SECid1 DESC");
            json_out($rows);

        // ------------------------------------------------------------------ writes
        case 'dsr_create':
            require_perm('cto.privacy.manage');
            $v = validate($in, ['Title1' => ['str', 200, true], 'Type1' => ['enum', DSR_TYPES, true], 'CLIid1' => ['int', 1, null, false], 'Opened1' => ['datetime', true], 'Notes1' => ['text', 4000, false]]);
            $clientData = $v['Type1'] === 'Forwarded to Client' || !empty($v['CLIid1']);
            $row = ['Uid1' => me_id(), 'Kind1' => 'DSR', 'Code1' => next_code('DSR'), 'OwnerUid1' => me_id(), 'PersonalData1' => 'Yes', 'Status1' => 'Received',
                // proposed SLA: reply within 15 working days; client-customer data: forward within 2 working days
                'Due1' => substr(add_business_days(substr($v['Opened1'], 0, 10), $clientData ? 2 : 15), 0, 10)] + $v;
            $id = db_insert('cto_security_tb1', $row);
            audit('CREATE', "cto_security_tb1:$id", null, $row);
            json_out(['SECid1' => $id, 'Due1' => $row['Due1']]);

        case 'dsr_status':
            require_perm('cto.privacy.manage');
            $r = db_one("SELECT * FROM cto_security_tb1 WHERE SECid1 = ? AND Kind1 = 'DSR'", [req_id()]) ?? json_error('NOT FOUND', 404);
            $v = validate($in, ['Status1' => ['enum', ['Verified', 'Answered', 'Forwarded'], true], 'Note1' => ['text', 2000, true]]);
            if (!in_array($v['Status1'], DSR_MOVES[$r['Status1']] ?? [], true)) {
                json_error("CANNOT MOVE FROM {$r['Status1']} TO {$v['Status1']}", 409);
            }
            if ($v['Status1'] === 'Forwarded' && !$r['CLIid1']) {
                json_error('SET THE CLIENT (CONTROLLER) BEFORE FORWARDING', 422);
            }
            if ($v['Status1'] === 'Answered' && $r['Status1'] !== 'Verified') {
                json_error('VERIFY THE IDENTITY FIRST', 409);
            }
            $upd = ['Status1' => $v['Status1']] + (in_array($v['Status1'], ['Answered', 'Forwarded'], true) ? ['Resolved1' => date('Y-m-d H:i:s')] : []);
            db_update('cto_security_tb1', 'SECid1', (int) $r['SECid1'], $upd);
            db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => 'cto_security_tb1:' . $r['SECid1'], 'Type1' => 'Comment', 'Body1' => strtoupper($v['Status1']) . ': ' . $v['Note1'], 'Visible1' => 0]);
            audit('STATUS', 'cto_security_tb1:' . $r['SECid1'], ['Status1' => $r['Status1']], $upd);
            json_out($upd);

        case 'disposal_propose':
            require_perm('cto.privacy.manage');
            if (legal_hold()) {
                json_error('LEGAL HOLD IS ON // NO DISPOSAL CAN BE PROPOSED', 409);
            }
            $rules = retention_rules();
            $k = (string) ($in['rule'] ?? '');
            if (!isset($rules[$k]) || !$rules[$k]['sql']) {
                json_error('NO DEFAULT RULE FOR THIS RECORD TYPE // FINANCE AND HR TO CONFIRM', 422);
            }
            if (db_val("SELECT 1 FROM cto_security_tb1 WHERE Kind1 = 'Disposal' AND Type1 = ? AND Status1 IN ('Requested','Approved')", [$k])) {
                json_error('A DISPOSAL FOR THIS RULE IS ALREADY OPEN', 409);
            }
            $count = (int) db_val("SELECT COUNT(*) {$rules[$k]['sql']}");
            if ($count === 0) {
                json_error('NOTHING IS DUE FOR DISPOSAL UNDER THIS RULE', 409);
            }
            $row = ['Uid1' => me_id(), 'Kind1' => 'Disposal', 'Code1' => next_code('DSP'), 'Title1' => 'Dispose: ' . $rules[$k]['label'], 'Type1' => $k, 'OwnerUid1' => me_id(),
                'Opened1' => date('Y-m-d H:i:s'), 'Status1' => 'Requested', 'Notes1' => json_encode(['what' => $rules[$k]['label'], 'count' => $count, 'rule' => $rules[$k]['keep'], 'action' => $rules[$k]['run'] ?? 'record only'])];
            $id = db_insert('cto_security_tb1', $row);
            audit('CREATE', "cto_security_tb1:$id", null, $row);
            json_out(['SECid1' => $id, 'count' => $count]);

        case 'disposal_approve':
            if (!is_role('CEO', 'CTO')) {
                json_error('ONLY THE CEO OR CTO APPROVES A DISPOSAL', 403);
            }
            $r = db_one("SELECT * FROM cto_security_tb1 WHERE SECid1 = ? AND Kind1 = 'Disposal'", [req_id()]) ?? json_error('NOT FOUND', 404);
            if ($r['Status1'] !== 'Requested') {
                json_error('ONLY A PROPOSED DISPOSAL CAN BE APPROVED', 409);
            }
            if ((int) $r['Uid1'] === me_id()) {
                json_error('THE PROPOSER CANNOT APPROVE // ASK THE CEO', 403);
            }
            $v = validate($in, ['decision' => ['enum', ['Approved', 'Rejected'], true], 'Note1' => ['text', 1000, true]]);
            $upd = ['Status1' => $v['decision'], 'ApproveUid1' => me_id()];
            db_update('cto_security_tb1', 'SECid1', (int) $r['SECid1'], $upd);
            audit($v['decision'] === 'Approved' ? 'APPROVE' : 'REJECT', 'cto_security_tb1:' . $r['SECid1'], ['Status1' => 'Requested'], $upd + ['note' => $v['Note1']]);
            json_out($upd);

        case 'disposal_run':
            require_perm('cto.privacy.manage');
            if (legal_hold()) {
                json_error('LEGAL HOLD IS ON // NOTHING RUNS', 409);
            }
            $r = db_one("SELECT * FROM cto_security_tb1 WHERE SECid1 = ? AND Kind1 = 'Disposal'", [req_id()]) ?? json_error('NOT FOUND', 404);
            if ($r['Status1'] !== 'Approved' || !$r['ApproveUid1']) {
                json_error('RUN ONLY AFTER APPROVAL', 409);
            }
            $rules = retention_rules();
            $rule = $rules[$r['Type1']] ?? null;
            $done = db_tx(function () use ($r, $rule) {
                $n = 0;
                if ($rule && $rule['sql'] && $rule['run']) {
                    $ids = array_column(db_all("SELECT {$rule['key']} AS id {$rule['sql']}"), 'id');
                    foreach ($ids as $id) {
                        $id = (int) $id;
                        switch ($r['Type1']) {
                            case 'leads':
                                $n += db_exec("UPDATE cgo_contacts_tb1 SET Name1 = 'ANONYMIZED', Title1 = NULL, Email1 = NULL, Phone1 = NULL WHERE CNTid1 = ?", [$id]);
                                break;
                            case 'applications':
                                $n += db_exec("UPDATE chro_candidates_tb1 SET Name1 = 'ANONYMIZED', Email1 = NULL, Phone1 = NULL, Notes1 = NULL WHERE CANid1 = ?", [$id]);
                                break;
                            case 'access':
                                $n += db_exec('DELETE FROM cto_access_tb1 WHERE ACCid1 = ?', [$id]);
                                break;
                            case 'security_logs':
                                $n += db_exec('DELETE FROM audit_tb1 WHERE AUDid1 = ?', [$id]); // the DPO's 3-year security-log disposal
                                break;
                        }
                    }
                }
                $notes = json_decode((string) $r['Notes1'], true) ?: [];
                $notes['processed'] = $n;
                $notes['ranBy'] = me_id();
                $notes['ranAt'] = date('Y-m-d H:i:s');
                db_update('cto_security_tb1', 'SECid1', (int) $r['SECid1'], ['Status1' => 'Done', 'Resolved1' => date('Y-m-d H:i:s'), 'Notes1' => json_encode($notes)]);
                audit('DISPOSE', 'cto_security_tb1:' . $r['SECid1'], ['Status1' => 'Approved'], ['Status1' => 'Done', 'processed' => $n, 'rule' => $r['Type1']]);
                return $n;
            });
            json_out(['processed' => $done]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
