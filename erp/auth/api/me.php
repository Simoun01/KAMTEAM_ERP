<?php
// GET me -> { Uid1, Uname1, Unamefull1, Utype1, title, perms, csrf } or 401 (front end redirects to /erp/auth/).
declare(strict_types=1);
const APP_SYSTEM = 'auth';
require_once __DIR__ . '/../../shared/auth.php';

try {
    $u = current_user();
    if (!$u) {
        json_error('LOGIN REQUIRED', 401);
    }
    $systems = [];
    foreach (['ceo' => 'ceo.dashboard.view', 'cgo' => 'cgo.', 'coo' => 'coo.', 'cfo' => 'cfo.', 'chro' => 'chro.', 'cto' => 'cto.', 'portal' => 'portal.access', 'partner' => 'partner.access'] as $sys => $prefix) {
        foreach ($u['perms'] as $p) {
            if (str_starts_with($p, $prefix)) {
                $systems[] = $sys;
                break;
            }
        }
    }
    // Every staff member has cto.systems.view and coo.timesheets.log; list only systems with real work.
    json_out([
        'Uid1'       => $u['Uid1'],
        'Uname1'     => $u['Uname1'],
        'Unamefull1' => $u['Unamefull1'],
        'Utype1'     => $u['Utype1'],
        'title'      => $u['title'],
        'titles'     => $u['titles'] ?? [],
        'roles'      => $u['roles'],
        'division'   => $u['division'],
        'perms'      => $u['perms'],
        'systems'    => $systems,
        'mfa'        => $u['mfa'],
        'csrf'       => csrf_token(),
    ]);
} catch (Throwable $e) {
    fail_server($e);
}
