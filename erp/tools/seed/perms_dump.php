<?php
// CLI helper for the seed generator: prints permission sets for [role, title] pairs (read as JSON
// on STDIN) and a password hash of the documented TEMPORARY sample passphrase (argv[1]).
// Never reachable from the web (/erp/tools/ is blocked in .htaccess; CLI only here).
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/../../shared/perms.php';

$pairs = json_decode((string) stream_get_contents(STDIN), true) ?: [];
$out = [];
foreach ($pairs as [$role, $title]) {
    $out[$role . '|' . ($title ?? '')] = perms_for((string) $role, $title === null ? null : (string) $title);
}
$algo = defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_DEFAULT;
$meta = ['catalog' => array_map(fn ($k, $v) => ['key' => $k, 'label' => $v[0], 'roles' => $v[1]], array_keys(PERM_CATALOG), PERM_CATALOG),
    'roles' => ALL_ROLES, 'presets' => POSITION_PRESETS, 'sod' => SOD_PAIRS, 'defaults' => ROLE_DEFAULTS];
echo json_encode(['perms' => $out, 'hash' => password_hash((string) ($argv[1] ?? ''), $algo), 'catalog' => array_keys(PERM_CATALOG), 'meta' => $meta], JSON_UNESCAPED_SLASHES);
