<?php
// MFA step of login: authenticator app (TOTP) only; SMS is never offered.
//   GET  setup  -> a new secret + otpauth URI (first login, or after a CTO reset)
//   POST verify -> checks the code; stores the new secret (encrypted) when setting up.
declare(strict_types=1);
const APP_SYSTEM = 'auth';
require_once __DIR__ . '/../../shared/auth.php';

try {
    $a = action(['setup'], ['verify']);
    $uid = (int) ($_SESSION['pending_uid'] ?? 0);
    $stage = (string) ($_SESSION['stage'] ?? '');
    if ($uid <= 0 || !in_array($stage, ['mfa', 'mfa_setup'], true)) {
        json_error('START AGAIN FROM THE LOGIN SCREEN', 401);
    }
    $u = db_one('SELECT Uid1, Uname1, Umfa1, Umust1, Ustats1 FROM users_tb1 WHERE Uid1 = ?', [$uid]);
    if (!$u || $u['Ustats1'] !== 'Active') {
        json_error('START AGAIN FROM THE LOGIN SCREEN', 401);
    }

    if ($a === 'setup') {
        if ($stage !== 'mfa_setup') {
            json_error('MFA IS ALREADY SET UP', 409);
        }
        if (empty($_SESSION['mfa_new'])) {
            $_SESSION['mfa_new'] = totp_new_secret();
        }
        json_out([
            'secret' => trim(chunk_split($_SESSION['mfa_new'], 4, ' ')),
            'uri'    => totp_uri($_SESSION['mfa_new'], $u['Uname1']),
        ]);
    }

    $code = (string) (input()['code'] ?? '');
    if ($stage === 'mfa_setup') {
        $secret = (string) ($_SESSION['mfa_new'] ?? '');
        if ($secret === '' || !totp_verify($secret, $code, $uid)) {
            audit('MFA_FAIL', "users_tb1:$uid", null, ['setup' => true], $uid);
            json_error('CODE DOES NOT MATCH // CHECK THE TIME ON YOUR PHONE', 401);
        }
        db_exec('UPDATE users_tb1 SET Umfa1 = ? WHERE Uid1 = ?', [encrypt_field($secret), $uid]);
        audit('MFA_SET', "users_tb1:$uid", null, ['method' => 'TOTP'], $uid);
        unset($_SESSION['mfa_new']);
    } else {
        if (!totp_verify(decrypt_field($u['Umfa1']), $code, $uid)) {
            audit('MFA_FAIL', "users_tb1:$uid", null, null, $uid);
            $_SESSION['mfa_tries'] = (int) ($_SESSION['mfa_tries'] ?? 0) + 1;
            if ($_SESSION['mfa_tries'] >= 5) {
                erp_session_reset();
                json_error('TOO MANY WRONG CODES // LOG IN AGAIN', 401);
            }
            json_error('CODE INVALID OR ALREADY USED', 401);
        }
    }

    if ((int) $u['Umust1'] === 1) {
        $_SESSION['stage'] = 'change';
        $_SESSION['pending_t'] = time();
        json_out(['next' => 'change']);
    }
    finalize_login($uid);
    json_out(['next' => 'done', 'csrf' => $_SESSION['csrf']]);
} catch (Throwable $e) {
    fail_server($e);
}
