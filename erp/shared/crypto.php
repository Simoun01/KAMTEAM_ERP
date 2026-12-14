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
