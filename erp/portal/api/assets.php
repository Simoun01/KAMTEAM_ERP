<?php
// Client Portal - 05 // ASSETS: finished work, work in progress (the product so far, before QA), the client's digital assets (KT-ONB-005 inventory) and GHL accounts. Never credentials:
// Login1, Secret1 and device checklists are not selected; internal costs are not shown.
declare(strict_types=1);
const APP_SYSTEM = 'portal';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_portal.php';

try {
    $a = action(['list'], []);
    portal_client();
    json_out([
        'work' => array_values(work_assets()), // links and files of finished work, the same as on the milestone in 01 PROJECTS
        'progress' => array_values(array_filter(progress_rows(), fn ($r) => $r['assets'] || $r['report'])), // work in progress: the product so far (not checked by QA yet)
        'assets' => db_all("SELECT ASTid1, Type1, Name1, Provider1, OwnedBy1, Url1, Renewal1, AutoRenew1, Access1, Mfa1, Status1 FROM cto_assets_tb1 WHERE CLIid1 = ? AND Status1 <> 'Retired' ORDER BY Type1, Name1", [cli_id()]),
        'ghl' => db_all('SELECT GHLid1, Name1, Snapshot1, Plan1, Live1, Status1 FROM cto_ghl_tb1 WHERE CLIid1 = ? ORDER BY Name1', [cli_id()]),
        'note' => 'Credentials are never shown here. KAM TEAM uses invitations to your platforms; any shared login is kept only in the encrypted ERP vault.',
    ]);
} catch (Throwable $e) {
    fail_server($e);
}
