<?php
// COO Delivery Ops - shared record panels (notes, files, history, tasks, queue, issues, security report).
// Record access follows the project scope (_coo.php prj_scope): a producer reaches their own tasks, an Account Manager
// their own clients. Client-visible notes and files (Visible1 = 1) are the only ones the portal can ever show.
declare(strict_types=1);
const APP_SYSTEM = 'coo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_coo.php';

$VIEW = ['coo.projects.view', 'coo.projects.manage', 'coo.onboarding.manage'];
$REF_RULES = [
    'coo_projects_tb1'     => ['view' => [...$VIEW, 'coo.success.manage', 'coo.reports.prepare'], 'edit' => ['coo.projects.manage', 'coo.onboarding.manage', 'coo.handover.manage', 'coo.success.manage']],
    'coo_deliverables_tb1' => ['view' => [...$VIEW, 'coo.qa.review', 'coo.tasks.submit'], 'edit' => ['coo.projects.manage', 'coo.tasks.submit', 'coo.tasks.assign', 'coo.qa.review', 'coo.clientreview.send']],
    'coo_defects_tb1'      => ['view' => [...$VIEW, 'coo.qa.review', 'coo.tasks.submit'], 'edit' => ['coo.qa.review', 'coo.qa.verify', 'coo.tasks.submit', 'coo.projects.manage']],
    'coo_qa_tb1'           => ['view' => [...$VIEW, 'coo.qa.review'], 'edit' => ['coo.qa.review']],
    'coo_tickets_tb1'      => ['view' => ['coo.support.view', 'coo.support.manage'], 'edit' => ['coo.support.manage', 'coo.support.view']],
    'coo_reports_tb1'      => ['view' => ['coo.reports.prepare', 'coo.reports.qa', 'coo.reports.approve', 'coo.reports.send', 'coo.projects.manage'], 'edit' => ['coo.reports.prepare', 'coo.reports.qa', 'coo.reports.approve', 'coo.reports.send']],
    'cgo_contracts_tb1'    => ['view' => ['coo.onboarding.manage', 'coo.projects.activate'], 'edit' => ['coo.onboarding.manage', 'coo.projects.activate']],
    'cgo_clients_tb1'      => ['view' => ['coo.success.manage', 'coo.onboarding.manage'], 'edit' => ['coo.success.manage', 'coo.onboarding.manage']],
    'cto_security_tb1'     => ['view' => ['coo.notices.send'], 'edit' => ['coo.notices.send']],
    'period'               => ['view' => ['coo.kpi.view', 'coo.continuity.manage'], 'edit' => ['coo.kpi.publish', 'coo.continuity.manage']],
];
$GENERIC_DONE = ['ISSUE', 'CORRECTIVE', 'CLIENT_ONBOARD'];
// coo.* and qa.* settings (checklists, workstreams, SLAs, capacity bands): the COO
$SETTINGS_PERM = 'coo.projects.activate';

// Record scope: projects, tasks, defects, reports and tickets answer 404 outside the user's scope.
$scopeRef = (string) ($_GET['ref'] ?? input()['ref'] ?? '');
if (($_GET['action'] ?? '') === 'file') {
    $scopeRef = (string) (db_val('SELECT Ref1 FROM files_tb1 WHERE FILid1 = ?', [(int) ($_GET['id'] ?? 0)]) ?? '');
}
if (preg_match('/^(coo_projects_tb1|coo_deliverables_tb1|coo_defects_tb1|coo_qa_tb1|coo_reports_tb1|coo_tickets_tb1|cgo_clients_tb1):(\d+)$/', $scopeRef, $m)) {
    require_login();
    $id = (int) $m[2];
    $prj = match ($m[1]) {
        'coo_projects_tb1'     => $id,
        'coo_deliverables_tb1' => (int) db_val('SELECT PRJid1 FROM coo_deliverables_tb1 WHERE DLVid1 = ?', [$id]),
        'coo_qa_tb1'           => (int) db_val('SELECT d.PRJid1 FROM coo_qa_tb1 q JOIN coo_deliverables_tb1 d ON d.DLVid1 = q.DLVid1 WHERE q.QAid1 = ?', [$id]),
        'coo_defects_tb1'      => (int) db_val('SELECT d.PRJid1 FROM coo_defects_tb1 f JOIN coo_qa_tb1 q ON q.QAid1 = f.QAid1 JOIN coo_deliverables_tb1 d ON d.DLVid1 = q.DLVid1 WHERE f.DEFid1 = ?', [$id]),
        'coo_reports_tb1'      => (int) db_val('SELECT PRJid1 FROM coo_reports_tb1 WHERE REPid1 = ?', [$id]),
        default                => 0,
    };
    $mine = match ($m[1]) {
        'coo_deliverables_tb1' => (bool) db_val('SELECT 1 FROM coo_deliverables_tb1 WHERE DLVid1 = ? AND ProducerUid1 = ?', [$id, me_id()]),
        'coo_defects_tb1'      => (bool) db_val('SELECT 1 FROM coo_defects_tb1 WHERE DEFid1 = ? AND (AssignUid1 = ? OR Uid1 = ?)', [$id, me_id(), me_id()]),
        'coo_qa_tb1'           => (bool) db_val('SELECT 1 FROM coo_qa_tb1 WHERE QAid1 = ? AND ReviewerUid1 = ?', [$id, me_id()]),
        'coo_tickets_tb1'      => (bool) db_val('SELECT 1 FROM coo_tickets_tb1 WHERE TKTid1 = ? AND AssignUid1 = ?', [$id, me_id()]),
        default                => false,
    };
    if (!$mine && $prj) {
        [$sw, $sp] = prj_scope('p');
        if (!db_val("SELECT 1 FROM coo_projects_tb1 p WHERE p.PRJid1 = ? AND $sw", array_merge([$prj], $sp))) {
            json_error('NOT FOUND', 404);
        }
    }
    if (!$mine && in_array($m[1], ['coo_tickets_tb1', 'cgo_clients_tb1'], true) && is_role('ACCTMGR')) {
        $cli = $m[1] === 'cgo_clients_tb1' ? $id : (int) db_val('SELECT CLIid1 FROM coo_tickets_tb1 WHERE TKTid1 = ?', [$id]);
        if (!db_val('SELECT 1 FROM cgo_clients_tb1 WHERE CLIid1 = ? AND AcctUid1 = ?', [$cli, me_id()])) {
            json_error('NOT FOUND', 404);
        }
    }
}

require __DIR__ . '/../../shared/common_api.php';
