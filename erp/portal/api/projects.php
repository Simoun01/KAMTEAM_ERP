<?php
// Client Portal - 01 // PROJECTS: status, milestones and completed (verified) work for the signed-in client only.
declare(strict_types=1);
const APP_SYSTEM = 'portal';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_portal.php';

try {
    $a = action(['client', 'list', 'get'], []);
    $c = portal_client();
    switch ($a) {
        case 'client':
            $pending = (int) db_val("SELECT COUNT(*) FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1
                                      WHERE v.CLIid1 = ? AND d.Status1 = 'For Review' AND d.ClientReq1 = 1 AND EXISTS (SELECT 1 FROM notes_tb1 n WHERE n.Ref1 = CONCAT('coo_deliverables_tb1:', d.DLVid1)
                                        AND n.Type1 = 'Review' AND n.Visible1 = 1 AND n.Body1 LIKE 'SENT FOR CLIENT ACCEPTANCE%')", [cli_id()]);
            $deposit = null; // work started before the deposit was paid: tell the client the agreed date (no internal reason)
            foreach (bill_later_rows('v.CLIid1 = ?', [cli_id()]) as $b) {
                $sent = in_array($b['InvoiceStatus'], ['Sent', 'Partially Paid'], true);
                $deposit ??= ['payBy' => $b['PayBy1'], 'late' => (int) $b['late'], 'invoice' => $sent ? $b['InvoiceNo'] : null, 'balance' => $sent ? $b['Balance1'] : null];
            }
            $pro = db_one("SELECT COUNT(*) AS n, MAX(p.PROid1) AS id FROM cgo_proposals_tb1 p JOIN cgo_deals_tb1 d ON d.DEALid1 = p.DEALid1 WHERE d.CLIid1 = ? AND (p.Status1 = 'Sent' OR (p.Status1 = 'Accepted' AND EXISTS (SELECT 1 FROM cgo_contracts_tb1 t WHERE t.PROid1 = p.PROid1 AND t.Status1 = 'Sent'
                             AND NOT EXISTS (SELECT 1 FROM files_tb1 f WHERE f.Ref1 = CONCAT('cgo_contracts_tb1:', t.CTRid1) AND f.Kind1 = 'Contract')))) AND (p.Valid1 IS NULL OR p.Valid1 >= CURDATE() OR p.Status1 = 'Accepted')", [cli_id()]);
            json_out(['newClient' => $c['Status1'] === 'Prospect', 'proposals' => (int) $pro['n'], 'proposalId' => (int) $pro['id'], 'deposit' => $deposit, 'Company1' => $c['Company1'], 'Code1' => $c['Code1'], 'ContactName' => $c['ContactName'], 'AcctName' => $c['AcctName'], 'Timezone1' => $c['Timezone1'], 'pendingReviews' => $pending,
                'openTickets' => (int) db_val("SELECT COUNT(*) FROM coo_tickets_tb1 WHERE CLIid1 = ? AND Status1 IN ('New','Open','Waiting on Client')", [cli_id()]),
                'note' => 'KAM TEAM does not guarantee search rankings, AI citations, leads, sales or revenue.']);

        case 'list':
            json_out(db_all("SELECT p.PRJid1, p.Code1, p.Name1, p.Package1, " . PROJECT_PKG_NAME . " AS PackageName, p.Status1, p.Start1, p.Due1, p.Delivered1, pm.Unamefull1 AS PmName,
                                    (SELECT COUNT(*) FROM coo_deliverables_tb1 d WHERE d.PRJid1 = p.PRJid1 AND d.Status1 = 'Completed') AS completed,
                                    (SELECT COUNT(*) FROM coo_deliverables_tb1 d WHERE d.PRJid1 = p.PRJid1 AND d.Status1 IN ('Not Started','In Progress','For Review','Blocked','On Hold')) AS open
                               FROM coo_projects_tb1 p JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 LEFT JOIN cgo_services_tb1 s ON s.Code1 = p.Package1 LEFT JOIN users_tb1 pm ON pm.Uid1 = p.PmUid1
                              WHERE v.CLIid1 = ? AND p.Status1 <> 'Cancelled' ORDER BY p.Start1 DESC", [cli_id()]));

        case 'get':
            $id = req_id();
            if (!in_array($id, client_projects(), true)) {
                json_error('NOT FOUND', 404);
            }
            $p = db_one('SELECT p.PRJid1, p.Code1, p.Name1, p.Package1, ' . PROJECT_PKG_NAME . ' AS PackageName, p.Status1, p.Start1, p.Due1, p.Delivered1, pm.Unamefull1 AS PmName
                           FROM coo_projects_tb1 p LEFT JOIN cgo_services_tb1 s ON s.Code1 = p.Package1 LEFT JOIN users_tb1 pm ON pm.Uid1 = p.PmUid1 WHERE p.PRJid1 = ?', [$id]);
            $p['milestones'] = db_all('SELECT DLVid1, Title1, Due1, Status1, Completed1 FROM coo_deliverables_tb1 WHERE PRJid1 = ? AND Milestone1 = 1 AND Status1 <> \'Cancelled\' ORDER BY Due1', [$id]);
            $p['completed'] = db_all("SELECT DLVid1, Title1, Workstream1, Phase1, Completed1, ClientDecision1 FROM coo_deliverables_tb1 WHERE PRJid1 = ? AND Status1 = 'Completed' ORDER BY Completed1 DESC LIMIT 100", [$id]);
            $p['inProgress'] = db_all("SELECT DLVid1, Title1, Workstream1, Due1, CASE WHEN Status1 IN ('Blocked','On Hold') THEN 'Paused' WHEN Status1 = 'For Review' THEN 'In review' ELSE Status1 END AS Status1
                                         FROM coo_deliverables_tb1 WHERE PRJid1 = ? AND Status1 IN ('Not Started','In Progress','For Review','Blocked','On Hold') ORDER BY Due1", [$id]);
            $work = work_assets($id);
            foreach (['milestones', 'completed'] as $k) {
                foreach ($p[$k] as &$t) {
                    $t['assets'] = $work[(int) $t['DLVid1']]['assets'] ?? [];
                }
                unset($t);
            }
            json_out($p);
    }
} catch (Throwable $e) {
    fail_server($e);
}
