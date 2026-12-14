<?php
// CHRO People Desk - shared record panels (notes, files, history, tasks, queue, issues, security report).
// Free-text notes are also checked for religious data (religion_scan in shared/common_api.php for chro).
declare(strict_types=1);
const APP_SYSTEM = 'chro';
require_once __DIR__ . '/../../shared/auth.php';

// Which records this system's panels may show / write (view perm, edit perm).
$REF_RULES = [
    'chro_employees_tb1'    => ['view' => ['chro.employees.view', 'chro.onboarding.view'], 'edit' => ['chro.employees.manage', 'chro.onboarding.manage']],
    // pay history (audit PAY) and private-data reveals live under this ref: pay viewers only
    'chro_private_tb1'      => ['view' => ['chro.pay.view'], 'edit' => ['chro.pay.manage']],
    'chro_attendance_tb1'   => ['view' => ['chro.attendance.view'], 'edit' => ['chro.attendance.manage']],
    'chro_leave_tb1'        => ['view' => ['chro.leave.approve'], 'edit' => ['chro.leave.approve']],
    'chro_requisitions_tb1' => ['view' => ['chro.hiring.view'], 'edit' => ['chro.hiring.manage', 'chro.hiring.approve']],
    'chro_candidates_tb1'   => ['view' => ['chro.hiring.view'], 'edit' => ['chro.hiring.manage', 'chro.hiring.approve']],
    'chro_reviews_tb1'      => ['view' => ['chro.performance.view'], 'edit' => ['chro.performance.manage']],
    'chro_cases_tb1'        => ['view' => ['chro.cases.view'], 'edit' => ['chro.cases.manage', 'chro.cases.decide']],
    'coo_projects_tb1'      => ['view' => ['chro.workforce.propose', 'chro.workforce.approve'], 'edit' => ['chro.workforce.propose', 'chro.workforce.approve']],
    'period'                => ['view' => ['chro.payroll.send', 'chro.plan.manage', 'chro.kpi.view'], 'edit' => ['chro.payroll.send', 'chro.plan.manage', 'chro.kpi.publish']],
];
$GENERIC_DONE = ['ISSUE', 'CORRECTIVE'];
// chro.* settings (checklists, leave policy, overtime hours, policy_approved): CHRO and CEO
$SETTINGS_PERM = 'chro.plan.manage';

// Cases are confidential: only case viewers, never the employee concerned or an implicated supervisor.
$caseRef = (string) ($_GET['ref'] ?? input()['ref'] ?? '');
if (str_starts_with($caseRef, 'chro_cases_tb1:')) {
    require_once __DIR__ . '/_chro.php';
    require_login();
    $cid = (int) substr($caseRef, strlen('chro_cases_tb1:'));
    [$hid, $hp] = case_hidden_sql('c');
    if (!db_val("SELECT 1 FROM chro_cases_tb1 c WHERE c.CASid1 = ? AND $hid", array_merge([$cid], $hp))) {
        json_error('NOT ALLOWED FOR THIS RECORD', 403);
    }
}

require __DIR__ . '/../../shared/common_api.php';
