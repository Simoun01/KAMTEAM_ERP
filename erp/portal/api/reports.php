<?php
// Client Portal - 03 // REPORTS: Sent reports only (the frozen, approved snapshot) and their visible report files.
// work: the team's WORK PERFORMED reports on every task (also before QA), so the client follows the work between reports.
declare(strict_types=1);
const APP_SYSTEM = 'portal';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_portal.php';

try {
    $a = action(['list', 'get', 'work'], []);
    portal_client();
    switch ($a) {
        case 'list':
            json_out(db_all("SELECT r.REPid1, r.Type1, r.From1, r.To1, r.Version1, r.Sent1, r.PrevREPid1, p.Code1 AS Project, p.Package1 FROM coo_reports_tb1 r JOIN coo_projects_tb1 p ON p.PRJid1 = r.PRJid1
                               JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 WHERE v.CLIid1 = ? AND r.Status1 = 'Sent' ORDER BY r.To1 DESC, r.REPid1 DESC", [cli_id()]));

        case 'work': // the team's WORK PERFORMED reports, one per hand-in, also before QA
            json_out(client_work_reports());

        case 'get':
            $id = req_id();
            if (!client_owns_ref("coo_reports_tb1:$id")) {
                json_error('NOT FOUND', 404);
            }
            $r = db_one("SELECT r.REPid1, r.Type1, r.From1, r.To1, r.Timezone1, r.Version1, r.Summary1, r.Kpis1, r.Decisions1, r.Snapshot1, r.Sent1, r.PrevREPid1, r.Status1, p.Code1 AS Project, p.Package1, " . PROJECT_PKG_NAME . " AS PackageName
                           FROM coo_reports_tb1 r JOIN coo_projects_tb1 p ON p.PRJid1 = r.PRJid1 LEFT JOIN cgo_services_tb1 s ON s.Code1 = p.Package1 WHERE r.REPid1 = ?", [$id]);
            $r['Kpis1'] = json_decode((string) $r['Kpis1'], true) ?: [];
            $r['Snapshot1'] = json_decode((string) $r['Snapshot1'], true) ?: ['accomplishments' => [], 'pending' => [], 'plan' => [], 'decisions' => []];
            $r['files'] = visible_files("coo_reports_tb1:$id");
            client_viewed("coo_reports_tb1:$id", 'opened');
            json_out($r);
    }
} catch (Throwable $e) {
    fail_server($e);
}
