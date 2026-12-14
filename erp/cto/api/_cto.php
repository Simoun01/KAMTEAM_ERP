<?php
// CTO System Control - helpers shared by this system's API files only (not an endpoint).
declare(strict_types=1);
if (!defined('APP_SYSTEM')) {
    http_response_code(404);
    exit;
}
require_once __DIR__ . '/../../shared/vault.php';

const SEVERITIES = ['Critical', 'High', 'Medium', 'Low'];
const SEV_CODE = ['Critical' => 'S1', 'High' => 'S2', 'Medium' => 'S3', 'Low' => 'S4'];
const INCIDENT_TYPES = ['Outage', 'Security', 'Data Breach', 'Integration', 'Lost Device'];
const MAINT_TYPES = ['Monitoring', 'Patch', 'Backup Check', 'Restore Test', 'Vault Key Recovery', 'DR Exercise', 'Tabletop', 'Continuity Drill', 'Bug Fix'];
/** Maintenance and test calendar (KT-IT-006 §5): type => days between runs. */
const MAINT_FREQ = ['Backup Check' => 7, 'Restore Test' => 91, 'Vault Key Recovery' => 182, 'DR Exercise' => 365, 'Tabletop' => 365, 'Continuity Drill' => 365];
const ACCESS_LEVELS = ['Owner', 'Admin', 'Manager', 'Editor', 'Advertiser', 'User', 'Read-only', 'Assigned'];
/** KT-IT-003 §1 standard access roles: highest level suggested per division without a reason. */
const STANDARD_ACCESS = [
    'SEARCH' => ['Manager', 'Editor'], 'DIGMKT' => ['Advertiser', 'Editor'], 'BIZSYS' => ['Admin', 'User'], 'INTSYS' => ['Admin', 'User'],
    'SOFTWARE' => ['Editor', 'User'], 'FIN' => ['User', 'Read-only'], 'GROWTH' => ['User', 'Read-only'], 'TECHSUP' => ['Admin', 'Owner'],
    'EXEC' => ['Admin', 'Owner'], 'OPS' => ['Manager', 'Editor', 'User'], 'HR' => ['User', 'Read-only'],
];
const LEVEL_RANK = ['Read-only' => 1, 'Assigned' => 1, 'User' => 2, 'Advertiser' => 3, 'Editor' => 3, 'Manager' => 4, 'Admin' => 5, 'Owner' => 6];

function bh(): array
{
    $b = setting_json('it.business_hours', null);
    return [
        'days' => array_map('intval', $b['days'] ?? [1, 2, 3, 4, 5]),
        'start' => (string) ($b['start'] ?? '09:00'),
        'end' => (string) ($b['end'] ?? '18:00'),
    ];
}

/** Adds business hours (Mon-Fri 09:00-18:00 by default). */
function add_bhours(string $from, float $hours): string
{
    $b = bh();
    $t = new DateTime($from);
    $left = (int) round($hours * 60);
    for ($guard = 0; $guard < 400 && $left > 0; $guard++) {
        $day = (int) $t->format('N');
        $open = (clone $t)->setTime(...array_map('intval', explode(':', $b['start'])));
        $close = (clone $t)->setTime(...array_map('intval', explode(':', $b['end'])));
        if (!in_array($day, $b['days'], true) || $t >= $close) {
            $t->modify('+1 day');
            $t->setTime(...array_map('intval', explode(':', $b['start'])));
            continue;
        }
        if ($t < $open) {
            $t = $open;
        }
        $avail = (int) (($close->getTimestamp() - $t->getTimestamp()) / 60);
        $use = min($avail, $left);
        $t->modify("+$use minutes");
        $left -= $use;
    }
    return $t->format('Y-m-d H:i:s');
}

function bday_hours(): float
{
    $b = bh();
    [$sh, $sm] = array_map('intval', explode(':', $b['start']));
    [$eh, $em] = array_map('intval', explode(':', $b['end']));
    return (($eh * 60 + $em) - ($sh * 60 + $sm)) / 60;
}

function add_clock(string $from, float $hours): string
{
    return date('Y-m-d H:i:s', strtotime($from) + (int) round($hours * 3600));
}

/** Severity timers (B4 06). S1 runs around the clock; the rest use business hours. */
function incident_timers(array $r, ?string $lastUpdate = null): array
{
    $o = (string) $r['Opened1'];
    $bd = bday_hours();
    $sev = (string) ($r['Severity1'] ?? 'Medium');
    [$start, $update, $contain] = match ($sev) {
        'Critical' => [add_clock($o, 1), 2.0, add_clock($o, 4)],
        'High' => [add_bhours($o, 4), $bd, add_bhours($o, $bd)],
        'Low' => [add_bhours($o, 2 * $bd), null, add_bhours($o, 10 * $bd)],
        default => [add_bhours($o, $bd), 2 * $bd, add_bhours($o, 5 * $bd)],
    };
    $from = $lastUpdate ?: $o;
    $next = $update === null ? null : ($sev === 'Critical' ? add_clock($from, $update) : add_bhours($from, $update));
    $open = !in_array($r['Status1'], ['Resolved', 'Closed'], true);
    $out = [
        'startBy' => $start,
        'containBy' => $contain, 'containMet' => $r['Contained1'] ? $r['Contained1'] <= $contain : null,
        'nextUpdateBy' => $open ? $next : null,
        'npcBy' => ($r['PersonalData1'] ?? '') === 'Yes' ? add_clock($o, 72) : null,
        'reviewBy' => in_array($sev, ['Critical', 'High'], true) && $r['Resolved1'] ? add_bhours((string) $r['Resolved1'], 5 * $bd) : null,
        'sev' => SEV_CODE[$sev] ?? 'S3',
    ];
    $now = date('Y-m-d H:i:s');
    $out['late'] = ($open && !$r['Contained1'] && $now > $contain) || ($open && $next && $now > $next)
        || ($out['npcBy'] && !$r['NpcNotified1'] && $now > $out['npcBy'] && $open)
        || ($out['reviewBy'] && !$r['Reviewed1'] && $now > $out['reviewBy']);
    return $out;
}

function last_timeline(string $ref): ?string
{
    $v = db_val("SELECT MAX(NOTdate1) FROM notes_tb1 WHERE Ref1 = ? AND Type1 = 'Timeline'", [$ref]);
    return $v ? (string) $v : null;
}

function next_code(string $prefix): string
{
    $y = date('Y');
    $n = (int) db_val("SELECT COUNT(*) FROM cto_security_tb1 WHERE Code1 LIKE ?", ["$prefix-$y-%"]);
    do {
        $n++;
        $code = sprintf('%s-%s-%03d', $prefix, $y, $n);
    } while (db_val('SELECT 1 FROM cto_security_tb1 WHERE Code1 = ?', [$code]));
    return $code;
}

/** Opens an incident row; returns its id. Severity defaults one level higher when unsure. */
function incident_open(array $v): int
{
    $row = [
        'Uid1' => me_id(), 'Kind1' => 'Incident', 'Code1' => next_code('INC'), 'Title1' => $v['Title1'], 'Severity1' => $v['Severity1'] ?? 'High',
        'Type1' => $v['Type1'] ?? null, 'Source1' => $v['Source1'] ?? 'Staff', 'Ref1' => $v['Ref1'] ?? null, 'CLIid1' => $v['CLIid1'] ?? null,
        'OwnerUid1' => $v['OwnerUid1'] ?? me_id(), 'PersonalData1' => $v['PersonalData1'] ?? 'Unknown', 'Opened1' => $v['Opened1'] ?? date('Y-m-d H:i:s'),
        'Status1' => 'Open', 'Notes1' => $v['Notes1'] ?? null,
    ];
    $id = db_insert('cto_security_tb1', $row);
    audit('CREATE', "cto_security_tb1:$id", null, $row);
    db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => "cto_security_tb1:$id", 'Type1' => 'Timeline', 'Body1' => 'Incident opened (' . (SEV_CODE[$row['Severity1']] ?? '') . ' ' . $row['Severity1'] . '). Reported ' . $row['Opened1'] . '.', 'Visible1' => 0]);
    return $id;
}

/** Maintenance calendar: last run, next due, overdue flag per activity type. */
function maintenance_calendar(): array
{
    $out = [];
    foreach (MAINT_FREQ as $type => $days) {
        $last = db_one("SELECT SECid1, Status1, COALESCE(Resolved1, Opened1) AS At1 FROM cto_security_tb1 WHERE Kind1 = 'Maintenance' AND Type1 = ? ORDER BY COALESCE(Resolved1, Opened1) DESC LIMIT 1", [$type]);
        $lastOk = db_val("SELECT MAX(COALESCE(Resolved1, Opened1)) FROM cto_security_tb1 WHERE Kind1 = 'Maintenance' AND Type1 = ? AND Status1 = 'Done'", [$type]);
        $due = $lastOk ? date('Y-m-d', strtotime((string) $lastOk . " +$days days")) : date('Y-m-d');
        $out[] = ['Type1' => $type, 'everyDays' => $days, 'last' => $last['At1'] ?? null, 'lastStatus' => $last['Status1'] ?? null, 'lastOk' => $lastOk, 'due' => $due,
            'overdue' => $due < date('Y-m-d'), 'dueToday' => $due === date('Y-m-d')];
    }
    return $out;
}

/** Users with admin-level access (privileged account list, B4 02). */
function privileged_accounts(): array
{
    $rows = [];
    foreach (db_all("SELECT Uid1, Unamefull1, Utype1, Ustats1, Upermission1 FROM users_tb1 WHERE Ustats1 IN ('Active','Pending') AND Utype1 NOT IN ('CLIENT','PARTNER')") as $u) {
        $p = json_decode((string) $u['Upermission1'], true) ?: [];
        $keys = array_values(array_intersect($p, ['cto.users.manage', 'cto.vault.manage']));
        if ($keys) {
            $rows[] = ['Uid1' => (int) $u['Uid1'], 'Unamefull1' => $u['Unamefull1'], 'Utype1' => $u['Utype1'], 'what' => 'ERP ' . implode(', ', $keys), 'Ref1' => null, 'whole' => in_array('cto.whole', $p, true)];
        }
    }
    $acc = db_all("SELECT a.ACCid1, a.HolderUid1, a.HolderEmail1, a.Ref1, a.Level1, u.Unamefull1, u.Utype1, s.Name1 AS SysName
                     FROM cto_access_tb1 a LEFT JOIN users_tb1 u ON u.Uid1 = a.HolderUid1
                     LEFT JOIN cto_systems_tb1 s ON a.Ref1 = CONCAT('cto_systems_tb1:', s.SYSid1)
                    WHERE a.Status1 = 'Active' AND a.Level1 IN ('Owner','Admin') AND a.Ref1 LIKE 'cto_systems_tb1:%'");
    foreach ($acc as $a) {
        $rows[] = ['Uid1' => $a['HolderUid1'] ? (int) $a['HolderUid1'] : null, 'Unamefull1' => $a['Unamefull1'] ?? $a['HolderEmail1'], 'Utype1' => $a['Utype1'] ?? 'OUTSIDE',
            'what' => $a['Level1'] . ' on ' . ($a['SysName'] ?? $a['Ref1']), 'Ref1' => 'cto_access_tb1:' . $a['ACCid1']];
    }
    $approved = array_map('intval', json_decode((string) setting('cto.backup_admins', '[]'), true) ?: []);
    foreach ($rows as &$r) {
        $r['allowed'] = $r['Utype1'] === 'CTO' || !empty($r['whole']) || ($r['Uid1'] && in_array($r['Uid1'], $approved, true));
    }
    return $rows;
}

/** Vault secrets a person could reveal (from REVEAL audit rows + client assets of their projects). */
function revealable_by(int $uid): array
{
    $refs = array_column(db_all("SELECT DISTINCT Ref1 FROM audit_tb1 WHERE Uid1 = ? AND Action1 = 'REVEAL' AND Ref1 IS NOT NULL", [$uid]), 'Ref1');
    $cli = db_all("SELECT DISTINCT c.CLIid1 FROM coo_allocations_tb1 a JOIN coo_projects_tb1 p ON p.PRJid1 = a.PRJid1 JOIN vw_contracts1 c ON c.CTRid1 = p.CTRid1 WHERE a.WorkerUid1 = ?", [$uid]);
    foreach ($cli as $c) {
        foreach (db_all("SELECT ASTid1 FROM cto_assets_tb1 WHERE CLIid1 = ? AND Access1 = 'Shared Login'", [(int) $c['CLIid1']]) as $a) {
            $refs[] = 'cto_assets_tb1:' . $a['ASTid1'];
        }
    }
    $refs = array_values(array_unique($refs));
    $out = [];
    foreach ($refs as $ref) {
        [$t, $id] = explode(':', $ref);
        if (!isset(VAULT_TABLES[$t])) {
            continue;
        }
        $pk = VAULT_TABLES[$t];
        $r = db_one("SELECT $pk AS id, Name1, Login1, Rotated1, (Secret1 IS NOT NULL) AS HasSecret FROM $t WHERE $pk = ?", [(int) $id]);
        if ($r) {
            $out[] = ['Ref1' => $ref, 'Name1' => $r['Name1'], 'Login1' => $r['Login1'], 'Rotated1' => $r['Rotated1'], 'HasSecret' => (int) $r['HasSecret']];
        }
    }
    return $out;
}

/** Safe system/asset row for lists: the encrypted Secret1 never leaves the server. */
function strip_secret(array $r): array
{
    $r['HasSecret'] = isset($r['Secret1']) && $r['Secret1'] !== null && $r['Secret1'] !== '' ? 1 : 0;
    unset($r['Secret1']);
    return $r;
}

/** Key age flag for service accounts / API keys: Amber at 11 months, Red at 12. */
function key_age_flag(?string $rotated): string
{
    if (!$rotated) {
        return 'R';
    }
    $m = (int) floor((time() - strtotime($rotated)) / (86400 * 30.44));
    return $m >= 12 ? 'R' : ($m >= 11 ? 'A' : 'G');
}
