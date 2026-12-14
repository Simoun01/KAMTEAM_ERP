<?php
// CFO Finance Desk - shared record panels (notes, files, history, tasks, queue, issues, security report).
// Finance records are Confidential (KT-IT-004); payroll registers live only on their PAYROLL task.
// ACCTMGR (billing / collections view) reach only their own clients' invoices.
declare(strict_types=1);
const APP_SYSTEM = 'cfo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cfo.php';

$REF_RULES = [
    'cfo_invoices_tb1'    => ['view' => ['cfo.billing.view', 'cfo.collections.view'], 'edit' => ['cfo.billing.manage', 'cfo.collections.manage', 'cfo.payments.verify', 'cfo.billing.approve']],
    'cfo_payments_tb1'    => ['view' => ['cfo.collections.view'], 'edit' => ['cfo.payments.verify']],
    'cfo_commissions_tb1' => ['view' => ['cfo.commissions.view'], 'edit' => ['cfo.commissions.prepare', 'cfo.commissions.approve']],
    'cfo_expenses_tb1'    => ['view' => ['cfo.expenses.view'], 'edit' => ['cfo.expenses.manage', 'cfo.payroll.prepare']],
    'cfo_bank_tb1'        => ['view' => ['cfo.forecast.view', 'cfo.bank.manage'], 'edit' => ['cfo.bank.manage']],
    'cgo_contracts_tb1'   => ['view' => ['cfo.approvals.view', 'cfo.billing.view'], 'edit' => ['cfo.contracts.review', 'cfo.approvals.decide', 'cfo.billing.manage', 'cfo.collections.manage']],
    'cgo_proposals_tb1'   => ['view' => ['cfo.approvals.view'], 'edit' => ['cfo.approvals.decide']],
    'cto_systems_tb1'     => ['view' => ['cfo.approvals.view'], 'edit' => ['cfo.tools.approve']],
    'chro_employees_tb1'  => ['view' => ['cfo.payroll.prepare', 'cfo.payroll.approve'], 'edit' => ['cfo.payroll.prepare', 'cfo.payroll.approve']],
    'period'              => ['view' => ['cfo.kpi.view', 'cfo.payroll.prepare', 'cfo.payroll.approve'], 'edit' => ['cfo.kpi.publish']],
];
$GENERIC_DONE = ['ISSUE', 'CORRECTIVE'];
// cfo.* settings (percentages, locked period, forecast): the CFO
$SETTINGS_PERM = 'cfo.period.lock';

// ACCTMGR: only their own clients' invoices and contracts.
$scopeRef = (string) ($_GET['ref'] ?? input()['ref'] ?? '');
if (($_GET['action'] ?? '') === 'file') { // downloads are checked against the file's own record
    $scopeRef = (string) (db_val('SELECT Ref1 FROM files_tb1 WHERE FILid1 = ?', [(int) ($_GET['id'] ?? 0)]) ?? '');
}
if (preg_match('/^(cfo_invoices_tb1|cgo_contracts_tb1):(\d+)$/', $scopeRef, $m)) {
    $u = require_login();
    if ($u['Utype1'] === 'ACCTMGR') {
        $sql = $m[1] === 'cfo_invoices_tb1'
            ? 'SELECT 1 FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 WHERE i.INVid1 = ? AND v.AcctUid1 = ?'
            : 'SELECT 1 FROM vw_contracts1 v WHERE v.CTRid1 = ? AND v.AcctUid1 = ?';
        if (!db_val($sql, [(int) $m[2], me_id()])) {
            json_error('NOT ALLOWED FOR THIS RECORD', 403);
        }
    }
}
// Payroll task files (registers, final pay calculations) are visible only inside the payroll process.
if (preg_match('/^tasks_tb1:(\d+)$/', $scopeRef, $m)) {
    $t = task_get((int) $m[1]);
    if ($t && in_array($t['Type1'], ['PAYROLL', 'FINAL_PAY'], true) && $t['ToSys1'] === 'cfo') {
        require_login();
        require_any(['cfo.payroll.prepare', 'cfo.payroll.approve']);
    }
}

require __DIR__ . '/../../shared/common_api.php';
