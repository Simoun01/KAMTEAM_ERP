<?php
// KAM ERP - payment QR methods (settings key cfo.payment.qr, JSON). Set by the CFO / Finance Manager in
// CFO 03 // PAYMENTS & COLLECTIONS > PAYMENT QR; shown to clients in Portal 04 // INVOICES on open invoices.
//  A method is KAM TEAM's own public receive-money code: a QR Ph / EMV payload (as printed on the bank's QR, with a
//  valid CRC) or an https payment link (may use {amount} and {invoice}). It is never a client's card or account,
//  never a password, API key or signed link, and never decides anything: the Collection Officer still records and
//  verifies every payment (RECORD PAYMENT) against the bank before an invoice changes.
declare(strict_types=1);

const PAYQR_KEY = 'cfo.payment.qr';
const PAYQR_MAX = 4;

/** CRC-16/CCITT-FALSE over an EMV payload ending in "6304" + 4 hex digits. */
function payqr_emv_ok(string $s): bool
{
    if (!preg_match('/^000201[\x20-\x7E]{10,500}6304[0-9A-Fa-f]{4}$/', $s)) {
        return false;
    }
    $data = substr($s, 0, -4);
    $crc = 0xFFFF;
    for ($i = 0, $n = strlen($data); $i < $n; $i++) {
        $crc ^= ord($data[$i]) << 8;
        for ($b = 0; $b < 8; $b++) {
            $crc = ($crc & 0x8000) ? (($crc << 1) ^ 0x1021) & 0xFFFF : ($crc << 1) & 0xFFFF;
        }
    }
    return sprintf('%04X', $crc) === strtoupper(substr($s, -4));
}

/** https link, no spaces, no credential-like query keys. {amount} / {invoice} allowed. */
function payqr_link_ok(string $s): bool
{
    if (strlen($s) > 500 || preg_match('/\s/', $s) || !str_starts_with(strtolower($s), 'https://')) {
        return false;
    }
    $probe = str_replace(['{amount}', '{invoice}'], ['1', 'INV-1'], $s);
    if (filter_var($probe, FILTER_VALIDATE_URL) === false) {
        return false;
    }
    $q = (string) parse_url($probe, PHP_URL_QUERY);
    return !preg_match('/(^|&)[^=&]*(key|token|secret|pass|pwd|sig|auth|session)[^=&]*=/i', $q);
}

/** Validates the CFO's list; json_error() on the first problem. Returns the clean list. */
function payqr_clean(mixed $list): array
{
    if (!is_array($list) || count($list) > PAYQR_MAX) {
        json_error('PAYMENT QR: UP TO ' . PAYQR_MAX . ' METHODS', 422);
    }
    $out = [];
    foreach (array_values($list) as $k => $m) {
        $n = $k + 1;
        $m = is_array($m) ? $m : [];
        $v = validate($m, ['label' => ['text', 40, true], 'note' => ['text', 200, false]]);
        // The payload is checked by format (EMV checksum or https link) rather than the free-text secret scan: bank QR
        // text is one long run of letters and digits (e.g. "com.p2pqrpay...") that the scan would wrongly reject.
        $p = trim((string) ($m['payload'] ?? ''));
        if ($p === '' || strlen($p) > 600) {
            json_error("METHOD $n: QR TEXT OR PAYMENT LINK IS REQUIRED (UP TO 600 CHARACTERS)", 422);
        }
        $kind = str_starts_with($p, '000201') ? 'emv' : 'link';
        if ($kind === 'emv' && !payqr_emv_ok($p)) {
            json_error("METHOD $n: THIS QR TEXT IS INCOMPLETE OR MISTYPED (CHECKSUM FAILED) // SCAN THE BANK QR AGAIN AND PASTE ALL OF IT", 422);
        }
        if ($kind === 'link' && !payqr_link_ok($p)) {
            json_error("METHOD $n: USE THE QR TEXT FROM YOUR BANK (STARTS WITH 000201) OR AN https:// PAYMENT LINK // NO KEYS, TOKENS OR PASSWORDS", 422);
        }
        $out[] = ['label' => $v['label'], 'payload' => $p, 'kind' => $kind, 'note' => $v['note'] ?? ''];
    }
    return $out;
}

/** The saved list (already validated when saved). */
function payqr_list(): array
{
    $l = setting_json(PAYQR_KEY, []);
    return is_array($l) ? array_values(array_filter($l, fn ($m) => is_array($m) && !empty($m['payload']))) : [];
}
