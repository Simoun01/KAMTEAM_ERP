<?php
// CTO System Control - shared record panels (notes, files, history, tasks, queue, issues, security report).
declare(strict_types=1);
const APP_SYSTEM = 'cto';
require_once __DIR__ . '/../../shared/auth.php';

// Which records this system's panels may show / write (view perm, edit perm).
$REF_RULES = [
    'users_tb1'          => ['view' => ['cto.users.view'], 'edit' => ['cto.users.manage']],
    'cto_systems_tb1'    => ['view' => ['cto.systems.view'], 'edit' => ['cto.systems.manage']],
    'cto_ghl_tb1'        => ['view' => ['cto.ghl.view'], 'edit' => ['cto.ghl.manage']],
    'cto_assets_tb1'     => ['view' => ['cto.assets.view'], 'edit' => ['cto.assets.manage']],
    'cto_access_tb1'     => ['view' => ['cto.access.view'], 'edit' => ['cto.access.manage']],
    'cto_security_tb1'   => ['view' => ['cto.security.view', 'cto.privacy.manage', 'cto.exceptions.approve'], 'edit' => ['cto.security.manage', 'cto.privacy.manage', 'cto.exceptions.approve']],
    'chro_employees_tb1' => ['view' => ['cto.users.view'], 'edit' => ['cto.users.manage']],
    'cgo_clients_tb1'    => ['view' => ['cto.access.view', 'cto.privacy.manage'], 'edit' => ['cto.access.manage', 'cto.privacy.manage']],
    'cgo_partners_tb1'   => ['view' => ['cto.partners.approve'], 'edit' => ['cto.partners.approve']],  // the applicant's Government ID (Restricted)
    'cgo_proposals_tb1'  => ['view' => ['cto.scope.review'], 'edit' => ['cto.scope.review']],
    'coo_deliverables_tb1' => ['view' => ['cto.scope.review'], 'edit' => ['cto.scope.review']],
    'coo_defects_tb1'    => ['view' => ['cto.security.view'], 'edit' => ['cto.security.manage']],
    'coo_projects_tb1'   => ['view' => ['cto.maintenance.manage'], 'edit' => ['cto.maintenance.manage']],
    'period'             => ['view' => ['cto.review.respond', 'cto.access.view'], 'edit' => ['cto.review.respond', 'cto.access.manage']],
];
$GENERIC_DONE = ['ISSUE', 'CORRECTIVE'];
$SETTINGS_PERM = 'cto.users.manage';

require __DIR__ . '/../../shared/common_api.php';
