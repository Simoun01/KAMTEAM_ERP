<?php
// COO Delivery Ops - 04 // CLIENT ACCEPTANCE & HANDOVER (Account Manager, PM, division).
//  * QA Pass + ClientReq1 -> SEND TO CLIENT → puts the exact QA-cleared version in the portal (KT-ONB-009 Client Acceptance).
//    The CLIENT decides in the portal: Accepted -> task Completed (verified); Changes Requested -> In Progress with the comment.
//  * HANDOVER → (project): every setup task Completed, deployment / publication only after QA and client acceptance,
//    documentation, training, monitoring plan and the recurring owner -> Status1 Recurring (monthly management).
//    The CGO sees the client become Active through the project status (no cross-system write).
declare(strict_types=1);
const APP_SYSTEM = 'coo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_coo.php';

$user = require_login();

/** Handover gates for a project (B5 04 + the release checklist, QA Manual sec 17). */
function handover_checks(array $p): array
{
    $setup = db_one("SELECT COUNT(*) n, COALESCE(SUM(Status1 IN ('Completed','Cancelled')), 0) done FROM coo_deliverables_tb1 WHERE PRJid1 = ? AND Phase1 = 'Setup'", [$p['PRJid1']]);
    $acc = (int) db_val("SELECT COUNT(*) FROM coo_deliverables_tb1 WHERE PRJid1 = ? AND Phase1 = 'Setup' AND ClientReq1 = 1 AND Status1 = 'Completed' AND COALESCE(ClientDecision1, '') <> 'Accepted'", [$p['PRJid1']]);
    $defects = (int) db_val("SELECT COUNT(*) FROM coo_defects_tb1 f JOIN coo_qa_tb1 q ON q.QAid1 = f.QAid1 JOIN coo_deliverables_tb1 d ON d.DLVid1 = q.DLVid1
                              WHERE d.PRJid1 = ? AND f.Severity1 <> 'Observation' AND f.Status1 IN ('Open','Fixed','Reopened')", [$p['PRJid1']]);
    return [
        ['key' => 'setup', 'label' => 'All setup tasks Completed (verified)', 'ok' => (int) $setup['n'] > 0 && (int) $setup['n'] === (int) $setup['done'], 'detail' => "{$setup['done']} / {$setup['n']}"],
        ['key' => 'defects', 'label' => 'Defects closed (verified) or waived', 'ok' => $defects === 0, 'detail' => "$defects open"],
        ['key' => 'acceptance', 'label' => 'Client acceptance recorded where required', 'ok' => $acc === 0, 'detail' => $acc ? "$acc without client acceptance" : 'OK'],
        ['key' => 'recurring', 'label' => 'Recurring service owner confirmed', 'ok' => !empty($p['RecurringUid1']), 'detail' => $p['RecurringName'] ?? null],
    ];
}

try {
    $a = action(['list', 'handovers', 'handover'], ['send_client', 'handover_start', 'handover_complete']);
    $in = input();

    switch ($a) {
        case 'list':
            require_any(['coo.clientreview.send', 'coo.projects.view']);
            [$sw, $sp] = prj_scope('p');
            $rows = db_all("SELECT d.DLVid1, d.Title1, d.Workstream1, d.Version1, d.Url1, d.Status1, d.ClientDecision1, d.ClientComment1, d.Submitted1, d.Completed1,
                                   p.PRJid1, p.Code1 AS Project, p.Package1, v.Company1, v.AcctUid1, c.AiLimit1, am.Unamefull1 AS AcctName
                              FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1
                              JOIN cgo_clients_tb1 c ON c.CLIid1 = v.CLIid1 LEFT JOIN users_tb1 am ON am.Uid1 = v.AcctUid1
                             WHERE d.ClientReq1 = 1 AND $sw AND (d.Status1 = 'For Review' OR d.ClientDecision1 IS NOT NULL AND d.DLVdate1 >= DATE_SUB(NOW(), INTERVAL 120 DAY))
                             ORDER BY d.Submitted1 DESC", $sp);
            $out = ['toSend' => [], 'waiting' => [], 'decided' => []];
            foreach ($rows as $r) {
                $q = last_qa((int) $r['DLVid1']);
                if ($r['Status1'] === 'For Review' && $q && $q['Result1'] === 'Pass') {
                    $r['qa'] = ['Round1' => $q['Round1'], 'Reviewer' => $q['ReviewerName'], 'Completed1' => $q['Completed1']];
                    $r['sentOn'] = db_val("SELECT NOTdate1 FROM notes_tb1 WHERE Ref1 = ? AND Type1 = 'Review' AND Visible1 = 1 AND Body1 LIKE 'SENT FOR CLIENT ACCEPTANCE%' ORDER BY NOTid1 DESC LIMIT 1", ['coo_deliverables_tb1:' . $r['DLVid1']]);
                    $out[$r['sentOn'] ? 'waiting' : 'toSend'][] = $r;
                } elseif ($r['ClientDecision1']) {
                    $out['decided'][] = $r;
                }
            }
            json_out($out);

        case 'send_client':
            require_perm('coo.clientreview.send');
            $d = dlv_get(req_id());
            $q = last_qa((int) $d['DLVid1']);
            if ($d['Status1'] !== 'For Review' || !$q || $q['Result1'] !== 'Pass') {
                json_error('ONLY A QA-PASSED TASK GOES TO THE CLIENT // QA FIRST', 409);
            }
            if (!(int) $d['ClientReq1']) {
                json_error('THIS TASK DOES NOT NEED CLIENT ACCEPTANCE', 409);
            }
            if (is_role('ACCTMGR') && (int) $d['project']['AcctUid1'] !== me_id()) {
                json_error('NOT YOUR CLIENT', 403);
            }
            if (sent_for_client((int) $d['DLVid1'])) {
                json_error('ALREADY SENT // WAITING ON THE CLIENT', 409);
            }
            guard_security((int) $d['DLVid1']);
            $msg = validate($in, ['Body1' => ['text', 1500, false]])['Body1'] ?? '';
            $evid = (int) db_val("SELECT COUNT(*) FROM files_tb1 WHERE Ref1 = ? AND Kind1 = 'Evidence' AND Visible1 = 1 AND Class1 <> 'Restricted'", ['coo_deliverables_tb1:' . $d['DLVid1']]);
            dlv_note((int) $d['DLVid1'], 'Review', 'SENT FOR CLIENT ACCEPTANCE (KT-ONB-009): version ' . ($d['Version1'] ?: '—') . ', QA round ' . $q['Round1'] . " cleared. $evid evidence file(s) visible." . ($msg ? "\n" . mask_personal($msg) : ''), null, 1);
            json_out(['message' => 'SENT TO THE CLIENT PORTAL // THE CLIENT ACCEPTS OR REQUESTS CHANGES']);

        case 'handovers':
            require_any(['coo.handover.manage', 'coo.projects.view']);
            [$sw, $sp] = prj_scope('p');
            $rows = db_all("SELECT p.PRJid1, p.Code1, p.Name1, p.Package1, p.Status1, p.Start1, p.Due1, v.Company1, pm.Unamefull1 AS PmName, p.RecurringUid1,
                                   (SELECT COUNT(*) FROM coo_deliverables_tb1 d WHERE d.PRJid1 = p.PRJid1 AND d.Phase1 = 'Setup' AND d.Status1 <> 'Cancelled') AS setupN,
                                   (SELECT COUNT(*) FROM coo_deliverables_tb1 d WHERE d.PRJid1 = p.PRJid1 AND d.Phase1 = 'Setup' AND d.Status1 = 'Completed') AS setupDone
                              FROM coo_projects_tb1 p JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 LEFT JOIN users_tb1 pm ON pm.Uid1 = p.PmUid1
                             WHERE p.Status1 IN ('Active', 'Handover') AND $sw ORDER BY p.Status1 = 'Handover' DESC, p.Due1", $sp);
            json_out($rows);

        case 'handover':
            require_any(['coo.handover.manage', 'coo.projects.view']);
            $p = project_get(req_id());
            $p['checks'] = handover_checks($p);
            $p['release'] = setting_json('qa.release_checklist', []);
            $p['log'] = db_all("SELECT n.Body1, n.NOTdate1, u.Unamefull1 AS Author FROM notes_tb1 n JOIN users_tb1 u ON u.Uid1 = n.Uid1 WHERE n.Ref1 = ? AND n.Type1 = 'Timeline' ORDER BY n.NOTid1 DESC", ['coo_projects_tb1:' . $p['PRJid1']]);
            json_out($p);

        case 'handover_start':
            require_perm('coo.handover.manage');
            $p = project_get(req_id());
            if (!is_lead_of($p)) {
                json_error('THE PROJECT\'S PM, DIVISION MANAGER OR THE COO HANDS OVER', 403);
            }
            if ($p['Status1'] !== 'Active') {
                json_error("PROJECT IS {$p['Status1']} // ONLY AN ACTIVE PROJECT STARTS HANDOVER", 409);
            }
            $fails = array_filter(handover_checks($p), fn ($c) => !$c['ok'] && in_array($c['key'], ['setup', 'defects', 'acceptance'], true));
            if ($fails) {
                json_error('NOT READY FOR HANDOVER // ' . implode(' · ', array_map(fn ($c) => strtoupper($c['label']) . ' (' . $c['detail'] . ')', $fails)), 409);
            }
            db_update('coo_projects_tb1', 'PRJid1', (int) $p['PRJid1'], ['Status1' => 'Handover']);
            audit('STATUS', 'coo_projects_tb1:' . $p['PRJid1'], ['Status1' => 'Active'], ['Status1' => 'Handover']);
            json_out(['message' => 'HANDOVER STARTED']);

        case 'handover_complete':
            require_perm('coo.handover.manage');
            $p = project_get(req_id());
            if (!is_lead_of($p)) {
                json_error('THE PROJECT\'S PM, DIVISION MANAGER OR THE COO HANDS OVER', 403);
            }
            if ($p['Status1'] !== 'Handover') {
                json_error("PROJECT IS {$p['Status1']} // START HANDOVER FIRST", 409);
            }
            $fails = array_filter(handover_checks($p), fn ($c) => !$c['ok']);
            if ($fails) {
                json_error('NOT READY // ' . implode(' · ', array_map(fn ($c) => strtoupper($c['label']), $fails)), 409);
            }
            $v = validate($in, ['deployed' => ['bool'], 'documentation' => ['bool'], 'training' => ['bool'], 'monitoring' => ['bool'], 'Note1' => ['text', 2000, true]]);
            foreach (['deployed' => 'Deployment / publication done (after QA and client acceptance)', 'documentation' => 'Documentation handed over', 'training' => 'Training delivered', 'monitoring' => 'Monitoring plan in place'] as $k => $label) {
                if (empty($v[$k])) {
                    json_error('CONFIRM: ' . strtoupper($label), 422);
                }
            }
            db_tx(function () use ($p, $v) {
                $upd = ['Status1' => 'Recurring', 'Delivered1' => date('Y-m-d')];
                db_update('coo_projects_tb1', 'PRJid1', (int) $p['PRJid1'], $upd);
                audit('HANDOVER', 'coo_projects_tb1:' . $p['PRJid1'], ['Status1' => 'Handover'], $upd);
                $row = ['Uid1' => me_id(), 'Ref1' => 'coo_projects_tb1:' . $p['PRJid1'], 'Type1' => 'Timeline', 'Due1' => null, 'Visible1' => 0,
                    'Body1' => "HANDOVER COMPLETE: deployment after QA + client acceptance ✓ · documentation ✓ · training ✓ · monitoring plan ✓ · recurring owner {$p['RecurringName']} ✓\n" . $v['Note1']];
                audit('CREATE', 'notes_tb1:' . db_insert('notes_tb1', $row), null, $row);
            });
            json_out(['message' => 'HANDED OVER // PROJECT RECURRING (MONTHLY MANAGEMENT)']);
    }
} catch (Throwable $e) {
    fail_server($e);
}
