<?php
// POST login (username + password) -> next step: change (first sign-in) | done. The authenticator code (mfa | mfa_setup) only when switched on (mfa_on).
// Brute force: 10 failures -> Ulock1 = NOW() + 15 min; max 100 failures per IP per 15 minutes (a whole office shares one IP).
declare(strict_types=1);
const APP_SYSTEM = 'auth';
require_once __DIR__ . '/../../shared/auth.php';

const DUMMY_HASH = '$2y$10$usesomesillystringfore7hnbRJHxXVLeakoG8K30oukPsA.ztMG';

/**
 * LOCAL DEVELOPMENT ONLY: 'dev_skip_mfa' => true in the (never uploaded) config.php skips MFA,
 * and only for requests from this machine (127.0.0.1 / ::1). Production never sets it.
 */
function dev_skip_mfa(): bool
{
    if (erp_online()) {
        return erp_config('test_skip_mfa', false) === true; // TEST_SKIP_MFA=1 in Vercel: for testing only, remove it before real use
    }
    return erp_config('dev_skip_mfa', false) === true && in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true);
}

/** Is the 6-digit authenticator code asked at sign-in? Staff: setting auth.staff_mfa ('1' = on; off by default since
 *  2026-12-18, owner decision: sign in with username + password only). Clients and partners: auth.client_mfa, as before. */
function mfa_on(array $u): bool
{
    $client = in_array($u['Utype1'], ['CLIENT', 'PARTNER'], true);
    return setting($client ? 'auth.client_mfa' : 'auth.staff_mfa', '0') === '1';
}

function next_stage(array $u): string
{
    if (dev_skip_mfa() || !mfa_on($u)) {
        return (int) $u['Umust1'] === 1 ? 'change' : 'done';
    }
    if ($u['Umfa1'] === null) {
        return 'mfa_setup';
    }
    return 'mfa';
}

try {
    $a = action(['csrf'], ['login']);
    if ($a === 'csrf') {
        json_out(['csrf' => csrf_token()]);
    }

    $in = input();
    // Usernames are always lowercase (users.php / _chro.php rule), but phones capitalize the first letter by themselves.
    $name = strtolower(trim((string) ($in['username'] ?? '')));
    $pass = (string) ($in['password'] ?? '');
    if ($name === '' || $pass === '' || strlen($name) > 50 || strlen($pass) > 256) {
        json_error('ENTER YOUR USERNAME AND PASSWORD', 422);
    }

    $ipFails = (int) db_val("SELECT COUNT(*) FROM audit_tb1 WHERE Ip1 = ? AND Action1 = 'LOGIN_FAIL' AND AUDdate1 > DATE_SUB(NOW(), INTERVAL 15 MINUTE)", [client_ip()]);
    if ($ipFails >= 100) { // one office shares one internet address: 100 wrong tries in 15 minutes before it waits
        json_error('TOO MANY ATTEMPTS FROM THIS NETWORK // WAIT 15 MINUTES', 429);
    }

    // Username: capitals never matter (MySQL ignores them, Supabase/Postgres does not, so compare in lowercase on both).
    // Password: always exact, capitals included.
    $u = db_one('SELECT * FROM users_tb1 WHERE LOWER(Uname1) = ? ORDER BY Uid1 LIMIT 1', [$name]);
    if (!$u && str_contains($name, '@')) { // typed their email instead of the username: accepted when exactly one account has it
        $byMail = db_all('SELECT * FROM users_tb1 WHERE LOWER(Uemail1) = ? ORDER BY Uid1 LIMIT 2', [$name]);
        $u = count($byMail) === 1 ? $byMail[0] : null;
    }
    if (!$u) {
        password_verify($pass, DUMMY_HASH); // equal timing
        audit('LOGIN_FAIL', null, null, ['username' => mb_substr($name, 0, 50)], null);
        json_error('USERNAME OR PASSWORD IS INCORRECT', 401);
    }
    $uid = (int) $u['Uid1'];
    // Lock compared on the database clock, the same clock that set it.
    $lockLeft = $u['Ulock1'] === null ? 0 : (int) db_val('SELECT TIMESTAMPDIFF(SECOND, NOW(), Ulock1) FROM users_tb1 WHERE Uid1 = ?', [$uid]);
    if ($lockLeft > 0) {
        audit('LOGIN_FAIL', "users_tb1:$uid", null, ['reason' => 'locked'], $uid);
        json_error('ACCOUNT LOCKED FOR ' . max(1, (int) ceil($lockLeft / 60)) . ' MORE MINUTES // OR ASK THE CTO TO UNLOCK IT', 423);
    }
    // A password copied from notes often carries a space or line break at the end. The exact password is tried first;
    // the one without spaces at both ends only when they differ (spaces inside a passphrase always count).
    // Exactly as typed first, then the same password cleaned of what devices add by themselves (pass_clean: spaces at the
    // ends, invisible characters, curly quotes, accent forms). Capitals always count.
    $hit = pass_check($pass, (string) $u['Upass1']);
    $ok = $hit !== null;
    $pass = $hit ?? $pass;
    if (!$ok) {
        $fails = (int) $u['Ufails1'] + 1;
        if ($fails >= 10) { // 10 wrong tries in a row lock the account for 15 minutes
            db_exec('UPDATE users_tb1 SET Ufails1 = 0, Ulock1 = DATE_ADD(NOW(), INTERVAL 15 MINUTE) WHERE Uid1 = ?', [$uid]);
            audit('LOCK', "users_tb1:$uid", null, ['minutes' => 15], $uid);
        } else {
            db_exec('UPDATE users_tb1 SET Ufails1 = ? WHERE Uid1 = ?', [$fails, $uid]);
        }
        audit('LOGIN_FAIL', "users_tb1:$uid", null, ['fails' => $fails], $uid);
        json_error('USERNAME OR PASSWORD IS INCORRECT', 401);
    }
    if ($u['Ustats1'] !== 'Active') {
        audit('LOGIN_FAIL', "users_tb1:$uid", null, ['reason' => 'status ' . $u['Ustats1']], $uid);
        if ($u['Utype1'] === 'PARTNER') {  // online Growth Partner application (shown only after a correct password)
            if ($u['Ustats1'] === 'Pending') {
                json_error('YOUR GROWTH PARTNER APPLICATION IS BEING CHECKED // YOU CAN SIGN IN ONCE KAM APPROVES IT (USUALLY WITHIN 2 BUSINESS DAYS)', 403);
            }
            $why = db_val("SELECT Body1 FROM notes_tb1 WHERE Ref1 = ? AND Body1 LIKE 'APPLICATION NOT APPROVED:%' ORDER BY NOTid1 DESC LIMIT 1", ["users_tb1:$uid"]);
            if ($why) {
                json_error(mb_strtoupper((string) $why) . ' // YOU MAY APPLY AGAIN WITH A NEW USERNAME', 403);
            }
        }
        json_error('THIS ACCOUNT IS NOT ACTIVE // CONTACT IT', 403);
    }

    $algo = defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_BCRYPT;
    if (pass_clean($pass) !== $pass) { // saved with extra characters from a device: keep it cleaned from now on
        db_exec('UPDATE users_tb1 SET Upass1 = ? WHERE Uid1 = ?', [password_hash(pass_clean($pass), $algo), $uid]);
    } elseif (password_needs_rehash($u['Upass1'], $algo)) {
        db_exec('UPDATE users_tb1 SET Upass1 = ? WHERE Uid1 = ?', [password_hash($pass, $algo), $uid]);
    }
    db_exec('UPDATE users_tb1 SET Ufails1 = 0 WHERE Uid1 = ?', [$uid]);

    $stage = next_stage($u);
    if ($stage === 'done') {
        finalize_login($uid);
        json_out(['next' => 'done', 'csrf' => $_SESSION['csrf'], 'role' => $u['Utype1']]);
    }
    session_regenerate_id(true);
    $_SESSION = ['pending_uid' => $uid, 'pending_t' => time(), 'stage' => $stage, 'csrf' => bin2hex(random_bytes(32))];
    json_out(['next' => $stage, 'csrf' => $_SESSION['csrf']]);
} catch (Throwable $e) {
    fail_server($e);
}
