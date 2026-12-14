<?php
// KAM ERP - ADDITIONAL POSITIONS (one person covering several positions, e.g. in a small team or during leave).
//  HR requests it (CHRO 02 Employees -> ADD POSITION ->): ACCESS_GRANT task to the CTO, Note1 = JSON {kind, op, title, until, reason}.
//  The CTO approves it (CTO 01 Users & Access -> ACCESS TASKS -> APPROVE POSITION ->); only then do the position's preset keys
//  (POSITION_PRESETS) join the user's permissions. Tabs, systems and MY QUEUE follow automatically.
//  Stored in settings_tb1 key cto.extra_positions (CTO-owned, audited): {"<Uid1>": [{"title","since","until","task"}]}.
//  An entry past its "until" date stops counting at once (effective_perms on every request) and is cleaned up by the CTO
//  sweep. Separation-of-duties pairs still need an approved policy exception; per-record rules (no self-approval) still apply.
declare(strict_types=1);

const EXTRA_POS_KEY = 'cto.extra_positions';
const EXTRA_POS_KIND = 'extra_position';

function extra_positions_all(): array
{
    $d = setting_json(EXTRA_POS_KEY, []);
    return is_array($d) ? $d : [];
}

function extra_pos_active(array $x, ?string $today = null): bool
{
    return empty($x['until']) || (string) $x['until'] >= ($today ?? date('Y-m-d'));
}

/** The user's additional positions; $activeOnly drops the expired ones. */
function extra_positions(int $uid, bool $activeOnly = true): array
{
    $l = extra_positions_all()[(string) $uid] ?? [];
    $l = is_array($l) ? array_values(array_filter($l, fn ($x) => is_array($x) && !empty($x['title']))) : [];
    return $activeOnly ? array_values(array_filter($l, 'extra_pos_active')) : $l;
}

/** Titles the user holds: the HR position plus the active additional ones. */
function user_titles(int $uid, ?string $title): array
{
    $t = $title ? [$title] : [];
    foreach (extra_positions($uid) as $x) {
        $t[] = (string) $x['title'];
    }
    return array_values(array_unique($t));
}

/** Keys from the role, the HR position and the given additional titles. */
function base_keys(string $role, ?string $title, array $extraTitles): array
{
    $k = perms_for($role, $title);
    foreach ($extraTitles as $t) {
        $k = array_merge($k, POSITION_PRESETS[$t] ?? []);
    }
    $k = array_values(array_unique($k));
    sort($k);
    return $k;
}

/** Removes keys that only expired additional positions gave (read time; nothing is written). */
function effective_perms(int $uid, string $role, ?string $title, array $stored): array
{
    $all = extra_positions($uid, false);
    if (!$all) {
        return $stored;
    }
    $active = array_column(array_filter($all, 'extra_pos_active'), 'title');
    $expired = array_diff(array_column($all, 'title'), $active);
    if (!$expired) {
        return $stored;
    }
    $keep = base_keys($role, $title, $active);
    $drop = [];
    foreach ($expired as $t) {
        $drop = array_merge($drop, POSITION_PRESETS[$t] ?? []);
    }
    return array_values(array_diff($stored, array_diff($drop, $keep)));
}

/** Parses an ACCESS_GRANT task's additional-position request, or null. */
function extra_pos_request(array $t): ?array
{
    $d = json_decode(explode("\n", (string) $t['Note1'], 2)[0], true); // the CTO's decision note is appended on a new line
    return is_array($d) && ($d['kind'] ?? '') === EXTRA_POS_KIND ? $d : null;
}

/** Writes the whole map back (CTO system only; audited by setting_set). */
function extra_positions_save(array $map): void
{
    $map = array_filter($map, fn ($l) => is_array($l) && $l);
    setting_set(EXTRA_POS_KEY, $map ? json_encode($map, JSON_UNESCAPED_UNICODE) : null);
}

/** CTO sweep: removes expired additional positions and the keys only they gave. Returns how many were removed. */
function extra_positions_sweep(): int
{
    $map = extra_positions_all();
    $n = 0;
    $today = date('Y-m-d');
    foreach ($map as $uid => $list) {
        $old = is_array($list) ? $list : [];
        $keep = array_values(array_filter($old, fn ($x) => extra_pos_active($x, $today)));
        if (count($keep) === count($old)) {
            continue;
        }
        $u = db_one('SELECT u.Uid1, u.Utype1, u.Upermission1, e.Title1 FROM users_tb1 u LEFT JOIN chro_employees_tb1 e ON e.AccountUid1 = u.Uid1 WHERE u.Uid1 = ?', [(int) $uid]);
        if ($u) {
            $stored = json_decode((string) $u['Upermission1'], true) ?: [];
            $new = effective_perms((int) $uid, (string) $u['Utype1'], $u['Title1'], $stored);
            if ($new !== $stored) {
                db_update('users_tb1', 'Uid1', (int) $uid, ['Upermission1' => json_encode($new)]);
            }
            audit('EXPIRE', "users_tb1:$uid", ['positions' => array_column($old, 'title'), 'removedKeys' => array_values(array_diff($stored, $new))], ['positions' => array_column($keep, 'title')]);
        }
        $n += count($old) - count($keep);
        $map[$uid] = $keep;
    }
    if ($n) {
        extra_positions_save($map);
    }
    return $n;
}

/** SoD conflicts that adding $add to $stored would create (ones the person already had are not counted). */
function sod_new_conflicts(array $stored, array $add): array
{
    $had = array_column(sod_conflicts($stored), 'label');
    return array_values(array_filter(sod_conflicts(array_values(array_unique(array_merge($stored, $add)))), fn ($c) => !in_array($c['label'], $had, true)));
}
