<?php
// KAM ERP shared library - settings_tb1 (every adjustable rule in one place).
declare(strict_types=1);

/** Which system may write which setting prefixes. */
const SETTING_OWNERS = [
    'cgo'  => ['cgo.'],
    'coo'  => ['coo.', 'qa.'],
    'cfo'  => ['cfo.'],
    'chro' => ['chro.'],
    'cto'  => ['cto.', 'it.', 'privacy.', 'auth.'],
    'ceo'  => ['ceo.'],
];

function setting(string $key, $default = null)
{
    static $cache = [];
    if (!array_key_exists($key, $cache)) {
        $cache[$key] = db_val('SELECT Value1 FROM settings_tb1 WHERE Key1 = ?', [$key]);
    }
    return $cache[$key] ?? $default;
}

function setting_json(string $key, $default = null)
{
    $v = setting($key);
    if ($v === null || $v === '') {
        return $default;
    }
    $d = json_decode((string) $v, true);
    return $d === null ? $default : $d;
}

/** Upsert a setting; only the owning system may write its prefix. Audited. */
function setting_set(string $key, ?string $value): void
{
    $owned = SETTING_OWNERS[APP_SYSTEM] ?? [];
    $ok = false;
    foreach ($owned as $p) {
        if (str_starts_with($key, $p)) {
            $ok = true;
        }
    }
    if (!$ok || !preg_match('/^[a-z0-9_.\-]{3,100}$/i', $key)) {
        json_error('THIS SYSTEM CANNOT CHANGE ' . $key, 403);
    }
    $before = db_one('SELECT * FROM settings_tb1 WHERE Key1 = ?', [$key]);
    if ($before) {
        db_update('settings_tb1', 'SETid1', (int) $before['SETid1'], ['Value1' => $value]);
    } else {
        db_insert('settings_tb1', ['Uid1' => (int) $_SESSION['uid'], 'Key1' => $key, 'Value1' => $value]);
    }
    audit('UPDATE', "settings_tb1:$key", $before ? ['Value1' => $before['Value1']] : null, ['Value1' => $value]);
}
