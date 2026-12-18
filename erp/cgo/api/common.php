<?php
// CGO Growth Desk - shared record panels (notes, files, history, tasks, queue, issues, security report).
// Leads and client contacts are Confidential (KT-IT-004): a panel shows a record only inside the user's scope
// (SALES: own deals; ACCTMGR: own clients; CGO, deputies and CEO: all).
declare(strict_types=1);
const APP_SYSTEM = 'cgo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cgo.php';

$REF_RULES = [
    'cgo_clients_tb1'   => ['view' => ['cgo.clients.view'], 'edit' => ['cgo.clients.manage']],
    'cgo_contacts_tb1'  => ['view' => ['cgo.clients.view'], 'edit' => ['cgo.clients.manage']],
    'cgo_deals_tb1'     => ['view' => ['cgo.pipeline.view'], 'edit' => ['cgo.pipeline.manage']],
    'cgo_proposals_tb1' => ['view' => ['cgo.proposals.view'], 'edit' => ['cgo.proposals.manage']],
    'cgo_contracts_tb1' => ['view' => ['cgo.contracts.view'], 'edit' => ['cgo.contracts.manage', 'cgo.contracts.sign']],
    'cgo_partners_tb1'  => ['view' => ['cgo.partners.view'], 'edit' => ['cgo.partners.manage', 'cgo.partners.verify']],
    'cfo_invoices_tb1'  => ['view' => ['cgo.clients.manage', 'cgo.contracts.view'], 'edit' => ['cgo.clients.manage']],
    'period'            => ['view' => ['cgo.kpi.view'], 'edit' => ['cgo.kpi.publish']],
];
$GENERIC_DONE = ['ISSUE', 'CORRECTIVE', 'COLLECTION', 'REFERRAL', 'SERVICE_INTEREST', 'PROPOSAL_REPLY', 'KYC_CHECK'];
// cgo.* settings (attribution days, discount threshold, duplicate months, stage probabilities): the CGO
$SETTINGS_PERM = 'cgo.kpi.publish';

$scopeRef = (string) ($_GET['ref'] ?? input()['ref'] ?? '');
if (preg_match('/^(cgo_[a-z]+_tb1):(\d+)$/', $scopeRef, $m)) {
    require_login();
    if (!cgo_ref_in_scope($m[1], (int) $m[2])) {
        json_error('NOT ALLOWED FOR THIS RECORD', 403);
    }
}
if (preg_match('/^cfo_invoices_tb1:(\d+)$/', $scopeRef, $m)) {
    require_login();
    [$ds, $dp] = deal_scope('v', 'v');
    if (!db_val("SELECT 1 FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 WHERE i.INVid1 = ? AND $ds", array_merge([(int) $m[1]], $dp))) {
        json_error('NOT ALLOWED FOR THIS RECORD', 403);
    }
}

require __DIR__ . '/../../shared/common_api.php';
