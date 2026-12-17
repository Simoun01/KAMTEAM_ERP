<?php
// KAM ERP shared library - field encryption for chro_private_tb1, Umfa1 and the credential vault.
// libsodium (XSalsa20-Poly1305 secretbox) when the sodium extension is loaded; otherwise
// AES-256-GCM via OpenSSL. Both are authenticated; the prefix records which one sealed a value.
// The key is APP_KEY from config.php OUTSIDE the web root.
declare(strict_types=1);

function app_key(): string
{
    static $k = null;
    if ($k === null) {
        $raw = base64_decode((string) erp_config('app_key', ''), true);
        if ($raw === false || strlen($raw) !== 32) {
            throw new RuntimeException('APP_KEY missing or not 32 bytes (base64)');
        }
        $k = $raw;
    }
    return $k;
}

function encrypt_field(?string $plain): ?string
{
    if ($plain === null || $plain === '') {
        return $plain === '' ? '' : null;
    }
    $key = app_key();
    if (function_exists('sodium_crypto_secretbox')) {
        $nonce = random_bytes(SODIUM_CRYPTO_SECRETBOX_NONCEBYTES);
        return 's1:' . base64_encode($nonce . sodium_crypto_secretbox($plain, $nonce, $key));
    }
    $iv = random_bytes(12);
    $tag = '';
    $c = openssl_encrypt($plain, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag, '', 16);
    if ($c === false) {
        throw new RuntimeException('Encryption failed');
    }
    return 'g1:' . base64_encode($iv . $tag . $c);
}

function decrypt_field(?string $sealed): ?string
{
    if ($sealed === null || $sealed === '') {
        return $sealed;
    }
    $key = app_key();
    $prefix = substr($sealed, 0, 3);
    $raw = base64_decode(substr($sealed, 3), true);
    if ($raw === false) {
        throw new RuntimeException('Corrupt sealed value');
    }
    if ($prefix === 's1:') {
        if (!function_exists('sodium_crypto_secretbox_open')) {
            throw new RuntimeException('sodium extension required to open this value');
        }
        $n = substr($raw, 0, SODIUM_CRYPTO_SECRETBOX_NONCEBYTES);
        $p = sodium_crypto_secretbox_open(substr($raw, SODIUM_CRYPTO_SECRETBOX_NONCEBYTES), $n, $key);
    } elseif ($prefix === 'g1:') {
        $p = openssl_decrypt(substr($raw, 28), 'aes-256-gcm', $key, OPENSSL_RAW_DATA, substr($raw, 0, 12), substr($raw, 12, 16));
    } else {
        throw new RuntimeException('Unknown sealed format');
    }
    if ($p === false) {
        throw new RuntimeException('Decryption failed (wrong APP_KEY or tampered value)');
    }
    return $p;
}

/** Masked display for lists: never returns the secret itself. */
function secret_mask(?string $sealed): ?string
{
    return ($sealed === null || $sealed === '') ? null : '••••••••';
}

/**
 * password_verify that also works where PHP was built without argon2 (some hosts, e.g. Vercel's PHP runtime):
 * an $argon2id$ hash is then checked with libsodium, which PHP ships by default. Exact password, capitals included.
 */
function pass_verify(string $pass, string $hash): bool
{
    if (password_verify($pass, $hash)) {
        return true;
    }
    if (str_starts_with($hash, '$argon2id$') && !defined('PASSWORD_ARGON2ID') && function_exists('sodium_crypto_pwhash_str_verify')) {
        try {
            return sodium_crypto_pwhash_str_verify($hash, $pass);
        } catch (Throwable $e) {
            return false;
        }
    }
    return false;
}

/**
 * A password as the ERP keeps it, the same on every device: Unicode NFC (an accented letter has two internal forms,
 * phones and computers pick different ones), invisible characters removed, non-breaking spaces and curly quotes
 * from copy-paste made plain, spaces at both ends removed. Capitals and spaces inside are never touched.
 */
function pass_clean(string $p): string
{
    if (class_exists('Normalizer')) {
        $p = Normalizer::normalize($p, Normalizer::FORM_C) ?: $p;
    }
    $p = str_replace(["\u{200B}", "\u{200C}", "\u{200D}", "\u{2060}", "\u{FEFF}"], '', $p);
    $p = str_replace(["\u{00A0}", "\u{2007}", "\u{202F}"], ' ', $p);
    $p = str_replace(["\u{2018}", "\u{2019}", "\u{201B}", "\u{2032}"], "'", $p);
    $p = str_replace(["\u{201C}", "\u{201D}", "\u{2033}"], '"', $p);
    return trim($p);
}

/**
 * Checks a typed password against the stored hash: exactly as typed first, then cleaned (pass_clean), so a password
 * saved from one device also works from another. Returns the form that matched (to re-save it cleaned), or null.
 */
function pass_check(string $typed, string $hash): ?string
{
    foreach (array_unique([$typed, pass_clean($typed)]) as $try) {
        if ($try !== '' && pass_verify($try, $hash)) {
            return $try;
        }
    }
    return null;
}
