<?php
// CTO System Control - 12 // SYSTEM LOGS: a read-only checker over audit_tb1, the log every system already writes
// (sign-ins, changes, money, downloads, reveals). Search and filter it, open one entry (before / after), and see the
// CHECKS: patterns that need a look (failed sign-ins from one network, locked accounts, refused reveals, work at night).
// Read-only: nothing here changes or deletes a log entry (disposal after 3 years is the DPO's, 08 PRIVACY).
// Secrets never reach this table: audit() redacts them before writing.
declare(strict_types=1);
const APP_SYSTEM = 'cto';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cto.php';

$user = require_login();

const LOG_RANGES = ['24h' => '-24 hours', '7d' => '-7 days', '30d' => '-30 days', '90d' => '-90 days'];
const LOG_SYSTEMS = ['auth', 'ceo', 'cgo', 'coo', 'cfo', 'chro', 'cto', 'portal', 'partner'];
/** What each kind of entry is, for the KIND filter and the colours. */
const LOG_KINDS = [
    'signin'   => ['LOGIN', 'LOGIN_FAIL', 'LOGOUT', 'LOGOUT_ALL', 'LOCK', 'UNLOCK', 'MFA_FAIL', 'MFA_SET', 'MFA_RESET', 'PASSWORD_CHANGE', 'PASSWORD_RESET', 'PASSWORD_FAIL', 'RESET_PASSWORD'],
    'security' => ['LOGIN_FAIL', 'MFA_FAIL', 'PASSWORD_FAIL', 'LOCK', 'UNLOCK', 'LOGOUT_ALL', 'MFA_RESET', 'PASSWORD_RESET', 'RESET_PASSWORD', 'REVEAL', 'REVEAL_DENIED', 'ROTATE', 'WIPE', 'EXPORT', 'DOWNLOAD', 'DISPOSE'],
    'money'    => ['PAY', 'PAYMENT', 'VOID', 'WAIVE', 'RECONCILE', 'FORFEIT'],
];
/** Night hours (Manila): work then is shown in the checks, not blocked. */
const NIGHT_FROM = 22;
const NIGHT_TO = 6;

/** Start of the chosen range (default 7 days). */
function log_since(): string
{
    return date('Y-m-d H:i:s', strtotime(LOG_RANGES[(string) q('range', '7d')] ?? LOG_RANGES['7d']));
}

/** "?, ?, ?" for a list. */
function marks(array $list): string
{
    return implode(', ', array_fill(0, count($list), '?'));
}

/** WHERE for the list, from the filters. */
function log_where(): array
{
    $w = ['a.AUDdate1 >= ?'];
    $p = [log_since()];
    if (in_array($s = (string) q('system', ''), LOG_SYSTEMS, true)) {
        $w[] = 'a.System1 = ?';
        $p[] = $s;
    }
    if (isset(LOG_KINDS[$k = (string) q('kind', '')])) {
        $w[] = 'a.Action1 IN (' . marks(LOG_KINDS[$k]) . ')';
        array_push($p, ...LOG_KINDS[$k]);
    } elseif ($k === 'changes') {
        $all = array_values(array_unique(array_merge(...array_values(LOG_KINDS))));
        $w[] = 'a.Action1 NOT IN (' . marks($all) . ')';
        array_push($p, ...$all);
    } elseif ($k === 'night') {
        $w[] = '(EXTRACT(HOUR FROM a.AUDdate1) >= ? OR EXTRACT(HOUR FROM a.AUDdate1) < ?) AND a.Uid1 IS NOT NULL';
        array_push($p, NIGHT_FROM, NIGHT_TO);
    }
    if (preg_match('/^[A-Z_]{2,30}$/', $act = (string) q('action', ''))) {
        $w[] = 'a.Action1 = ?';
        $p[] = $act;
    }
    if (($uid = q_int('user')) !== null) {
        $w[] = 'a.Uid1 = ?';
        $p[] = $uid;
    }
    if (($ip = trim((string) q('ip', ''))) !== '') {
        $w[] = 'a.Ip1 = ?';
        $p[] = mb_substr($ip, 0, 45);
    }
    if (($q = trim((string) q('q', ''))) !== '') {
        $like = '%' . mb_strtolower(mb_substr($q, 0, 100)) . '%';
        $w[] = '(LOWER(u.Unamefull1) LIKE ? OR LOWER(u.Uname1) LIKE ? OR LOWER(a.Ref1) LIKE ? OR a.Ip1 LIKE ? OR LOWER(a.Action1) LIKE ? OR LOWER(a.After1) LIKE ?)';
        array_push($p, $like, $like, $like, $like, $like, $like);
    }
    return ['FROM audit_tb1 a LEFT JOIN users_tb1 u ON u.Uid1 = a.Uid1 WHERE ' . implode(' AND ', $w), $p];
}

/** The checks: each is a pattern that needs a look, with the filter that shows its entries. */
function log_checks(string $since): array
{
    $fails = ['LOGIN_FAIL', 'MFA_FAIL', 'PASSWORD_FAIL'];
    $ips = db_all('SELECT Ip1, COUNT(*) AS n FROM audit_tb1 WHERE Action1 IN (' . marks($fails) . ') AND AUDdate1 >= ? AND Ip1 IS NOT NULL GROUP BY Ip1 HAVING COUNT(*) >= 5 ORDER BY n DESC LIMIT 5',
        [...$fails, $since]);
    $locks = db_all("SELECT a.Uid1, u.Unamefull1, u.Uname1, COUNT(*) AS n FROM audit_tb1 a LEFT JOIN users_tb1 u ON u.Uid1 = a.Uid1 WHERE a.Action1 = 'LOCK' AND a.AUDdate1 >= ? GROUP BY a.Uid1, u.Unamefull1, u.Uname1 ORDER BY n DESC LIMIT 5", [$since]);
    $unknown = (int) db_val("SELECT COUNT(*) FROM audit_tb1 WHERE Action1 = 'LOGIN_FAIL' AND Uid1 IS NULL AND AUDdate1 >= ?", [$since]);
    $inactive = (int) db_val("SELECT COUNT(*) FROM audit_tb1 WHERE Action1 = 'LOGIN_FAIL' AND After1 LIKE ? AND AUDdate1 >= ?", ['%"reason":"status %', $since]);
    $denied = (int) db_val("SELECT COUNT(*) FROM audit_tb1 WHERE Action1 = 'REVEAL_DENIED' AND AUDdate1 >= ?", [$since]);
    $reveals = (int) db_val("SELECT COUNT(*) FROM audit_tb1 WHERE Action1 = 'REVEAL' AND AUDdate1 >= ?", [$since]);
    $manyIps = db_all("SELECT a.Uid1, u.Unamefull1, COUNT(DISTINCT a.Ip1) AS n FROM audit_tb1 a JOIN users_tb1 u ON u.Uid1 = a.Uid1 WHERE a.Action1 = 'LOGIN' AND a.AUDdate1 >= ? GROUP BY a.Uid1, u.Unamefull1 HAVING COUNT(DISTINCT a.Ip1) >= 4 ORDER BY n DESC LIMIT 5", [$since]);
    $night = (int) db_val('SELECT COUNT(*) FROM audit_tb1 WHERE AUDdate1 >= ? AND Uid1 IS NOT NULL AND (EXTRACT(HOUR FROM AUDdate1) >= ? OR EXTRACT(HOUR FROM AUDdate1) < ?)', [$since, NIGHT_FROM, NIGHT_TO]);
    $bulk = (int) db_val("SELECT COUNT(*) FROM audit_tb1 WHERE Action1 IN ('EXPORT', 'DOWNLOAD', 'WIPE', 'DISPOSE') AND AUDdate1 >= ?", [$since]);
    $names = fn (array $rows, string $k) => implode(' · ', array_map(fn ($r) => ($r[$k] ?? 'unknown') . ' (' . $r['n'] . ')', $rows));
    return [
        ['key' => 'ips', 'level' => $ips ? 'R' : 'G', 'label' => '5+ failed sign-ins from one network', 'count' => count($ips),
            'detail' => $ips ? $names($ips, 'Ip1') . ' // block it or ask who it is' : 'None', 'filter' => $ips ? ['kind' => 'signin', 'ip' => $ips[0]['Ip1']] : null],
        ['key' => 'locks', 'level' => $locks ? 'A' : 'G', 'label' => 'Accounts locked after 5 wrong passwords', 'count' => array_sum(array_column($locks, 'n')),
            'detail' => $locks ? $names($locks, 'Unamefull1') . ' // call the person before unlocking' : 'None', 'filter' => $locks ? ['action' => 'LOCK'] : null],
        ['key' => 'unknown', 'level' => $unknown >= 10 ? 'A' : 'G', 'label' => 'Sign-ins with a username that does not exist', 'count' => $unknown,
            'detail' => $unknown ? 'A typo, or someone guessing usernames. Many from one network is the red check above.' : 'None', 'filter' => $unknown ? ['action' => 'LOGIN_FAIL', 'q' => 'username'] : null],
        ['key' => 'inactive', 'level' => $inactive ? 'A' : 'G', 'label' => 'Sign-ins to a suspended, disabled or pending account', 'count' => $inactive,
            'detail' => $inactive ? 'The password was right but the account is not active: a leaver, or a stolen password' : 'None', 'filter' => $inactive ? ['action' => 'LOGIN_FAIL', 'q' => 'status'] : null],
        ['key' => 'denied', 'level' => $denied ? 'R' : 'G', 'label' => 'Refused vault reveals (REVEAL_DENIED)', 'count' => $denied,
            'detail' => $denied ? 'Someone tried to open a stored login without the right' : 'None', 'filter' => $denied ? ['action' => 'REVEAL_DENIED'] : null],
        ['key' => 'reveals', 'level' => 'G', 'label' => 'Vault logins opened (REVEAL)', 'count' => $reveals,
            'detail' => $reveals ? 'Allowed, recorded for the access review' : 'None', 'filter' => $reveals ? ['action' => 'REVEAL'] : null],
        ['key' => 'manyips', 'level' => $manyIps ? 'A' : 'G', 'label' => 'One person signing in from 4+ networks', 'count' => count($manyIps),
            'detail' => $manyIps ? $names($manyIps, 'Unamefull1') . ' // travel or a shared password?' : 'None', 'filter' => $manyIps ? ['kind' => 'signin', 'user' => (int) $manyIps[0]['Uid1']] : null],
        ['key' => 'night', 'level' => 'G', 'label' => 'Work between ' . NIGHT_FROM . ':00 and 0' . NIGHT_TO . ':00 (Manila)', 'count' => $night,
            'detail' => $night ? 'Not wrong by itself; look if it is someone who never works then' : 'None', 'filter' => $night ? ['kind' => 'night'] : null],
        ['key' => 'bulk', 'level' => 'G', 'label' => 'Downloads, exports and data disposal', 'count' => $bulk,
            'detail' => $bulk ? 'Files and data that left the ERP or were deleted' : 'None', 'filter' => $bulk ? ['kind' => 'security'] : null],
    ];
}

try {
    $a = action(['summary', 'list', 'get'], []);
    require_perm('cto.audit.view');

    switch ($a) {
        case 'summary':
            $since = log_since();
            $count = fn (array $acts) => (int) db_val('SELECT COUNT(*) FROM audit_tb1 WHERE AUDdate1 >= ? AND Action1 IN (' . marks($acts) . ')', [$since, ...$acts]);
            json_out([
                'since' => $since,
                'total' => (int) db_val('SELECT COUNT(*) FROM audit_tb1 WHERE AUDdate1 >= ?', [$since]),
                'signins' => $count(['LOGIN']),
                'fails' => $count(['LOGIN_FAIL', 'MFA_FAIL', 'PASSWORD_FAIL']),
                'people' => (int) db_val("SELECT COUNT(DISTINCT Uid1) FROM audit_tb1 WHERE AUDdate1 >= ? AND Action1 = 'LOGIN'", [$since]),
                'checks' => log_checks($since),
                'actions' => array_column(db_all('SELECT DISTINCT Action1 FROM audit_tb1 WHERE AUDdate1 >= ? ORDER BY Action1', [$since]), 'Action1'),
                'users' => db_all("SELECT DISTINCT u.Uid1, u.Unamefull1, u.Utype1 FROM audit_tb1 a JOIN users_tb1 u ON u.Uid1 = a.Uid1 WHERE a.AUDdate1 >= ? ORDER BY u.Unamefull1", [$since]),
                'kinds' => LOG_KINDS, 'systems' => LOG_SYSTEMS,
            ]);

        case 'list':
            $p = list_paging(['date' => 'a.AUDid1', 'system' => 'a.System1', 'action' => 'a.Action1', 'who' => 'u.Unamefull1', 'ip' => 'a.Ip1'], 'a.AUDid1 DESC');
            [$base, $pr] = log_where();
            json_out(paged('a.AUDid1, a.AUDdate1, a.System1, a.Action1, a.Ref1, a.Ip1, a.Uid1, u.Unamefull1, u.Uname1, u.Utype1', $base, $pr, $p));

        case 'get':
            $r = db_one('SELECT a.*, u.Unamefull1, u.Uname1, u.Utype1, u.Ustats1 FROM audit_tb1 a LEFT JOIN users_tb1 u ON u.Uid1 = a.Uid1 WHERE a.AUDid1 = ?', [req_id()])
                ?? json_error('LOG ENTRY NOT FOUND', 404);
            $r['Before1'] = json_decode((string) $r['Before1'], true) ?? $r['Before1'];
            $r['After1'] = json_decode((string) $r['After1'], true) ?? $r['After1'];
            // The same person's entries just before and after, to see what they were doing.
            $cols = 'SELECT AUDid1, AUDdate1, System1, Action1, Ref1, Ip1 FROM audit_tb1 WHERE Uid1 = ? AND AUDid1 ';
            $r['around'] = $r['Uid1'] ? array_merge(
                array_reverse(db_all($cols . '> ? ORDER BY AUDid1 ASC LIMIT 7', [(int) $r['Uid1'], (int) $r['AUDid1']])),
                db_all($cols . '<= ? ORDER BY AUDid1 DESC LIMIT 8', [(int) $r['Uid1'], (int) $r['AUDid1']])) : [];
            json_out($r);
    }
} catch (Throwable $e) {
    fail_server($e);
}
