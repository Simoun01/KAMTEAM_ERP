<?php
// KAM ERP shared library - append-only audit log (audit_tb1). Logging can never be turned off.
declare(strict_types=1);

function audit(string $action, ?string $ref, ?array $before, ?array $after, ?int $uid = null): void
{
    $uid ??= $_SESSION['uid'] ?? null;
    $strip = static function (?array $a): ?string {
        if ($a === null) {
            return null;
        }
        // Never log secrets, password hashes or MFA seeds.
        foreach (['Secret1', 'Upass1', 'Umfa1', 'SSS1', 'PhilHealth1', 'PagIbig1', 'TIN1', 'Bank1', 'BankAcct1', 'Birth1', 'Address1', 'Emergency1', 'password', 'secret'] as $k) {
            if (array_key_exists($k, $a)) {
                $a[$k] = $a[$k] === null ? null : '[REDACTED]';
            }
        }
        $json = json_encode($a, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        return $json === false ? null : mb_substr($json, 0, 60000);
    };
    db_insert('audit_tb1', [
        'Uid1'    => $uid,
        'System1' => defined('APP_SYSTEM') ? APP_SYSTEM : 'auth',
        'Action1' => substr($action, 0, 30),
        'Ref1'    => $ref === null ? null : substr($ref, 0, 60),
        'Before1' => $strip($before),
        'After1'  => $strip($after),
        'Ip1'     => client_ip(),
    ]);
}

/** Only the changed keys, for compact UPDATE audits. */
function audit_diff(array $before, array $after): array
{
    $b = [];
    $a = [];
    foreach ($after as $k => $v) {
        if (!array_key_exists($k, $before) || (string) $before[$k] !== (string) $v) {
            $b[$k] = $before[$k] ?? null;
            $a[$k] = $v;
        }
    }
    return [$b, $a];
}
