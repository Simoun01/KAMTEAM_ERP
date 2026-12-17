<?php
// ============================================================================
// KAM ERP shared library - entry point. Every API file does:
//     const APP_SYSTEM = 'coo';
//     require_once __DIR__ . '/../../shared/auth.php';
// Session: HttpOnly, Secure, SameSite=Lax, path /erp/; 30-min idle, 12-hour maximum.
// Usess1 + 1 = log out everywhere.
// ============================================================================
declare(strict_types=1);

if (!defined('APP_SYSTEM')) {
    define('APP_SYSTEM', 'auth');
}

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/http.php';
require_once __DIR__ . '/csrf.php';
require_once __DIR__ . '/audit.php';
require_once __DIR__ . '/tasks.php';
require_once __DIR__ . '/settings.php';
require_once __DIR__ . '/crypto.php';
require_once __DIR__ . '/totp.php';
require_once __DIR__ . '/positions.php';
require_once __DIR__ . '/perms.php';
require_once __DIR__ . '/one_person.php';
require_once __DIR__ . '/custom_package.php';
require_once __DIR__ . '/client_portal.php';
require_once __DIR__ . '/partner_program.php';
require_once __DIR__ . '/client_referral.php';
require_once __DIR__ . '/bill_later.php';
require_once __DIR__ . '/biweekly.php';
require_once __DIR__ . '/validate.php';
require_once __DIR__ . '/password_policy.php';
require_once __DIR__ . '/files.php';

const SESSION_IDLE_SECONDS = 1800;
const SESSION_MAX_SECONDS = 43200;
const LOGIN_PENDING_SECONDS = 600;

set_exception_handler(static function (Throwable $e): void {
    fail_server($e);
});
erp_config(); // loads timezone

function erp_session_start(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.gc_maxlifetime', (string) SESSION_MAX_SECONDS);
    session_name('KAMERP');
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => (string) erp_config('cookie_path', '/erp/'),
        'domain'   => (string) erp_config('cookie_domain', ''),
        'secure'   => (bool) erp_config('cookie_secure', true),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    if (db_is_pg()) {
        require_once __DIR__ . '/pg_session.php';
        // a request that stopped halfway undoes its changes first, then the session is saved
        register_shutdown_function(static function (): void {
            if (db()->inTransaction()) {
                db()->rollBack();
            }
        });
        session_set_save_handler(new PgSession(), true);
    }
    session_start();
    $now = time();
    if (!empty($_SESSION['uid'])) {
        if ($now - (int) ($_SESSION['seen'] ?? 0) > SESSION_IDLE_SECONDS || $now - (int) ($_SESSION['t0'] ?? 0) > SESSION_MAX_SECONDS) {
            $uid = (int) $_SESSION['uid'];
            audit('LOGOUT', "users_tb1:$uid", null, ['reason' => 'timeout'], $uid);
            erp_session_reset();
        } else {
            // An automatic check (client portal news, the staff bell: header X-ERP-Background) is not the person using the page,
            // so an open but unattended screen still signs out after 30 minutes. (The header can only shorten a session.)
            if (!defined('APP_BACKGROUND') && ($_SERVER['HTTP_X_ERP_BACKGROUND'] ?? '') !== '1') {
                $_SESSION['seen'] = $now;
            }
        }
    } elseif (!empty($_SESSION['pending_uid']) && $now - (int) ($_SESSION['pending_t'] ?? 0) > LOGIN_PENDING_SECONDS) {
        erp_session_reset();
    }
}

function erp_session_reset(): void
{
    $_SESSION = [];
    session_regenerate_id(true);
}

/** Loads the signed-in user (fully authenticated sessions only), or null. */
function current_user(): ?array
{
    static $user = false;
    if ($user !== false) {
        return $user;
    }
    $user = null;
    $uid = (int) ($_SESSION['uid'] ?? 0);
    if ($uid <= 0 || ($_SESSION['stage'] ?? '') !== 'ok') {
        return null;
    }
    $row = db_one(
        'SELECT u.Uid1, u.Uname1, u.Unamefull1, u.Utype1, u.Uemail1, u.Ustats1, u.Usess1, u.Upermission1,
                (u.Umfa1 IS NOT NULL) AS HasMfa1, e.EMPid1, e.Title1, e.Division1
           FROM users_tb1 u LEFT JOIN chro_employees_tb1 e ON e.AccountUid1 = u.Uid1
          WHERE u.Uid1 = ?',
        [$uid]
    );
    if (!$row || $row['Ustats1'] !== 'Active' || (int) $row['Usess1'] !== (int) ($_SESSION['usess'] ?? -1)) {
        erp_session_reset();
        return null;
    }
    $perms = json_decode((string) ($row['Upermission1'] ?? '[]'), true);
    $perms = effective_perms((int) $row['Uid1'], (string) $row['Utype1'], $row['Title1'], is_array($perms) ? array_values($perms) : []);
    $user = [
        'Uid1'       => (int) $row['Uid1'],
        'Uname1'     => $row['Uname1'],
        'Unamefull1' => $row['Unamefull1'],
        'Utype1'     => $row['Utype1'],
        'Uemail1'    => $row['Uemail1'],
        'title'      => $row['Title1'],
        'division'   => $row['Division1'],
        'EMPid1'     => $row['EMPid1'] !== null ? (int) $row['EMPid1'] : null,
        'perms'      => $perms,
        'titles'     => array_values(array_unique(array_merge(user_titles((int) $row['Uid1'], $row['Title1']), whole_titles($perms)))),
        'roles'      => array_values(array_unique([$row['Utype1'], ...whole_roles($perms)])), // own role + whole departments
        'mfa'        => (bool) $row['HasMfa1'],
    ];
    return $user;
}

/** The current user or 401. CLIENT users can only reach /erp/portal/. */
function require_login(): array
{
    $u = current_user();
    if (!$u) {
        json_error('LOGIN REQUIRED', 401);
    }
    if ($u['Utype1'] === 'CLIENT' && !in_array(APP_SYSTEM, ['portal', 'auth'], true)) {
        json_error('CLIENT ACCOUNTS USE THE PORTAL ONLY', 403);
    }
    if ($u['Utype1'] !== 'CLIENT' && APP_SYSTEM === 'portal') {
        json_error('THE PORTAL IS FOR CLIENT ACCOUNTS', 403);
    }
    if ($u['Utype1'] === 'PARTNER' && !in_array(APP_SYSTEM, ['partner', 'auth'], true)) {
        json_error('PARTNER ACCOUNTS USE THE PARTNER PORTAL ONLY', 403);
    }
    if ($u['Utype1'] !== 'PARTNER' && APP_SYSTEM === 'partner') {
        json_error('THE PARTNER PORTAL IS FOR GROWTH PARTNER ACCOUNTS', 403);
    }
    return $u;
}

function can(string $perm): bool
{
    $u = current_user();
    return $u !== null && in_array($perm, $u['perms'], true);
}

function require_perm(string $perm): void
{
    if (!can($perm)) {
        json_error('NOT ALLOWED // MISSING PERMISSION ' . $perm, 403);
    }
}

function require_any(array $perms): void
{
    foreach ($perms as $p) {
        if (can($p)) {
            return;
        }
    }
    json_error('NOT ALLOWED', 403);
}

function me_id(): int
{
    return (int) ($_SESSION['uid'] ?? 0);
}

function is_role(string ...$roles): bool
{
    $u = current_user();
    return $u !== null && (bool) array_intersect($u['roles'], $roles);
}

/** Completes a login: new session id, session version, audit. */
function finalize_login(int $uid): void
{
    $u = db_one('SELECT Uid1, Usess1 FROM users_tb1 WHERE Uid1 = ?', [$uid]);
    session_regenerate_id(true);
    $_SESSION = [
        'uid'   => $uid,
        'usess' => (int) $u['Usess1'],
        'stage' => 'ok',
        't0'    => time(),
        'seen'  => time(),
        'csrf'  => bin2hex(random_bytes(32)),
    ];
    db_exec('UPDATE users_tb1 SET Ulast1 = NOW(), Ufails1 = 0, Ulock1 = NULL WHERE Uid1 = ?', [$uid]);
    audit('LOGIN', "users_tb1:$uid", null, null, $uid);
}

erp_session_start();
