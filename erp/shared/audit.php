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

/**
 * When the client opened a record in the portal (audit CLIENT_VIEW, written by portal/api/_portal.php client_viewed).
 * Staff only: the SEEN BY CLIENT mark. null = never opened.
 */
function client_seen(string $ref): ?array
{
    $r = db_one("SELECT MIN(a.AUDdate1) AS first, MAX(a.AUDdate1) AS last, COUNT(*) AS n, MAX(a.AUDid1) AS lastId FROM audit_tb1 a WHERE a.Ref1 = ? AND a.Action1 = 'CLIENT_VIEW'", [$ref]);
    if (!$r || !(int) $r['n']) {
        return null;
    }
    $by = db_val('SELECT u.Unamefull1 FROM audit_tb1 a JOIN users_tb1 u ON u.Uid1 = a.Uid1 WHERE a.AUDid1 = ?', [$r['lastId']]);
    return ['first' => $r['first'], 'last' => $r['last'], 'times' => (int) $r['n'], 'by' => $by];
}
