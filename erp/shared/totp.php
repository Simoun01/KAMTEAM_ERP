<?php
// KAM ERP shared library - TOTP (RFC 6238) for authenticator apps. SMS is never offered.
declare(strict_types=1);

function base32_encode_bytes(string $bin): string
{
    $alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $bits = '';
    foreach (str_split($bin) as $c) {
        $bits .= str_pad(decbin(ord($c)), 8, '0', STR_PAD_LEFT);
    }
    $out = '';
    foreach (str_split($bits, 5) as $chunk) {
        $out .= $alpha[bindec(str_pad($chunk, 5, '0'))];
    }
    return $out;
}

function base32_decode_str(string $b32): string
{
    $alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $b32 = strtoupper(preg_replace('/[^A-Z2-7]/i', '', $b32));
    $bits = '';
    foreach (str_split($b32) as $c) {
        $bits .= str_pad(decbin(strpos($alpha, $c)), 5, '0', STR_PAD_LEFT);
    }
    $out = '';
    foreach (str_split($bits, 8) as $byte) {
        if (strlen($byte) === 8) {
            $out .= chr(bindec($byte));
        }
    }
    return $out;
}

function totp_new_secret(): string
{
    return base32_encode_bytes(random_bytes(20));
}

function totp_code(string $secretB32, int $step): string
{
    $key = base32_decode_str($secretB32);
    $h = hash_hmac('sha1', pack('N*', 0) . pack('N*', $step), $key, true);
    $o = ord($h[19]) & 0xf;
    $n = ((ord($h[$o]) & 0x7f) << 24) | (ord($h[$o + 1]) << 16) | (ord($h[$o + 2]) << 8) | ord($h[$o + 3]);
    return str_pad((string) ($n % 1000000), 6, '0', STR_PAD_LEFT);
}

/** Verifies a 6-digit code within ±1 step and refuses a step already used (replay). */
function totp_verify(string $secretB32, string $code, int $uid): bool
{
    $code = preg_replace('/\D/', '', $code);
    if (strlen($code) !== 6) {
        return false;
    }
    $now = intdiv(time(), 30);
    foreach ([0, -1, 1] as $w) {
        $step = $now + $w;
        if (hash_equals(totp_code($secretB32, $step), $code)) {
            $last = $_SESSION['totp_last'][$uid] ?? 0;
            if ($step <= $last) {
                return false;
            }
            $_SESSION['totp_last'][$uid] = $step;
            return true;
        }
    }
    return false;
}

function totp_uri(string $secretB32, string $account): string
{
    return 'otpauth://totp/' . rawurlencode('KAM ERP:' . $account) . '?secret=' . $secretB32 . '&issuer=' . rawurlencode('KAM ERP') . '&digits=6&period=30';
}

/** Checks a fresh MFA code for the logged-in user (vault reveal, admin actions). */
function require_fresh_mfa(string $code): void
{
    $uid = (int) ($_SESSION['uid'] ?? 0);
    $sealed = db_val('SELECT Umfa1 FROM users_tb1 WHERE Uid1 = ?', [$uid]);
    if (!$sealed) {
        json_error('SET UP MFA FIRST', 403);
    }
    if (!totp_verify(decrypt_field($sealed), $code, $uid)) {
        audit('MFA_FAIL', "users_tb1:$uid", null, null);
        json_error('MFA CODE INVALID OR ALREADY USED', 403);
    }
}
