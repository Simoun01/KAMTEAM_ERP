<?php
// POST logout            -> ends this session
// POST logout_everywhere -> Usess1 + 1 (lost device, leaver, incident): every session ends
declare(strict_types=1);
const APP_SYSTEM = 'auth';
require_once __DIR__ . '/../../shared/auth.php';

try {
    $a = action([], ['logout', 'logout_everywhere']);
    $uid = (int) ($_SESSION['uid'] ?? 0);
    if ($uid > 0) {
        if ($a === 'logout_everywhere') {
            db_exec('UPDATE users_tb1 SET Usess1 = Usess1 + 1 WHERE Uid1 = ?', [$uid]);
            audit('LOGOUT_ALL', "users_tb1:$uid", null, null, $uid);
        } else {
            audit('LOGOUT', "users_tb1:$uid", null, null, $uid);
        }
    }
    $_SESSION = [];
    $p = session_get_cookie_params();
    setcookie(session_name(), '', ['expires' => time() - 3600, 'path' => $p['path'], 'domain' => $p['domain'], 'secure' => $p['secure'], 'httponly' => true, 'samesite' => 'Lax']);
    session_destroy();
    // The browser drops its saved copies of the ERP pages and scripts, so the next person on this computer
    // (or the same person after an update) always gets the current version. Cookies and saved settings stay.
    header('Clear-Site-Data: "cache"');
    json_out(['done' => true]);
} catch (Throwable $e) {
    fail_server($e);
}
