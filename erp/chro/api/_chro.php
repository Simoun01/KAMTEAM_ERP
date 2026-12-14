<?php
// CHRO People Desk - helpers shared by this system's API files only (not an endpoint; api/.htaccess blocks "_" files).
declare(strict_types=1);
if (!defined('APP_SYSTEM')) {
    http_response_code(404);
    exit;
}

const DIVISIONS = ['SEARCH', 'DIGMKT', 'BIZSYS', 'SOFTWARE', 'INTSYS', 'TECHSUP', 'OPS', 'GROWTH', 'FIN', 'HR', 'EXEC'];
const EMP_TYPES = ['Probationary', 'Regular', 'Part-time', 'Contractor'];
const EMP_STATUSES = ['Pre-boarding', 'Onboarding', 'Active', 'On Leave', 'Offboarding', 'Exited'];
const EXIT_REASONS = ['Resignation', 'Just Cause', 'Authorized Cause', 'Disease', 'Probation Not Met', 'End of Contract', 'Other'];
const ATT_STATUSES = ['Present', 'Late', 'Half Day', 'Absent', 'Leave', 'Rest Day', 'Holiday'];
const LEAVE_TYPES = ['Vacation', 'Sick', 'Emergency', 'Unpaid', 'Holiday'];
const CAND_SOURCES = ['Job Board', 'LinkedIn', 'Referral', 'Website', 'Agency', 'Walk-in', 'Other'];
const CAND_STAGES = ['Applied', 'Screen', 'Skills Test', 'Interview', 'Offer', 'Hired', 'Rejected', 'Withdrew'];
const REVIEW_AREAS = ['Quality', 'Productivity', 'Reliability', 'Communication', 'Integrity', 'Teamwork', 'Development', 'Leadership'];
const AUTO_AREAS = ['Quality', 'Productivity', 'Reliability'];
const PAY_BASES = ['Monthly', 'Hourly', 'Daily', 'Project'];
const PRIVATE_FIELDS = ['SSS1', 'PhilHealth1', 'PagIbig1', 'TIN1', 'Bank1', 'BankAcct1', 'Address1', 'Emergency1', 'Birth1'];
const PRIVACY_NOTICE = 'KAM TEAM uses your application data only to assess you for this role. It is kept 1 year after the hiring decision, then disposed of by the DPO (KT-IT-004 §4). Hiring is based on qualifications and conduct, never church membership or religious participation.';

/** HR-wide viewers (all employees); everyone else with a team permission sees direct reports only. */
function hr_wide(): bool
{
    return is_role('CHRO', 'HR', 'CEO');
}

function my_emp_id(): ?int
{
    $u = current_user();
    return $u['EMPid1'] ?? null;
}

/** EMPid1 list of my direct reports. */
function team_ids(): array
{
    $me = my_emp_id();
    if (!$me) {
        return [];
    }
    return array_map('intval', array_column(db_all('SELECT EMPid1 FROM chro_employees_tb1 WHERE ManagerEMPid1 = ?', [$me]), 'EMPid1'));
}

/** SQL fragment restricting $col (an EMPid1 column) to what the viewer may see; [sql, params]. */
function emp_scope(string $col): array
{
    if (hr_wide()) {
        return ['1 = 1', []];
    }
    $ids = team_ids();
    if (!$ids) {
        return ['1 = 0', []];
    }
    return ["$col IN (" . implode(',', array_fill(0, count($ids), '?')) . ')', $ids];
}

function can_see_emp(int $empId): bool
{
    return hr_wide() || in_array($empId, team_ids(), true);
}

/** Employee row + name/email from users_tb1 (never copied). */
function emp_get(int $id): array
{
    $e = db_one('SELECT e.*, u.Unamefull1, u.Uemail1, u.Ustats1 AS AccountStatus1, u.Uname1, u.Utype1 FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 WHERE e.EMPid1 = ?', [$id]);
    if (!$e) {
        json_error('EMPLOYEE NOT FOUND', 404);
    }
    return $e;
}

function emp_label(array $e): string
{
    return $e['Code1'] . ' ' . $e['Title1'];
}

/** Open ADD / REMOVE POSITION requests for an employee (waiting for the CTO). */
function emp_position_requests(int $id): array
{
    $out = [];
    foreach (db_all("SELECT TSKid1, Note1, TSKdate1, Due1 FROM tasks_tb1 WHERE Ref1 = ? AND Type1 = 'ACCESS_GRANT' AND Status1 = 'Open' ORDER BY TSKid1", ["chro_employees_tb1:$id"]) as $t) {
        if ($r = extra_pos_request($t)) {
            $out[] = ['TSKid1' => (int) $t['TSKid1'], 'op' => $r['op'], 'title' => $r['title'], 'until' => $r['until'] ?? null, 'reason' => $r['reason'] ?? '', 'sent' => $t['TSKdate1'], 'due' => $t['Due1']];
        }
    }
    return $out;
}

/** CHRO free text: secret-scanned by validate(); religious or spiritual data is never stored (Policy 8, 19, 54). */
function religion_guard(array $v, array $fields): void
{
    foreach ($fields as $f) {
        if (isset($v[$f]) && is_string($v[$f]) && ($why = religion_scan($v[$f]))) {
            json_error(strtoupper($f) . ': ' . $why, 422);
        }
    }
}

/** Working days (Mon-Fri) between two dates inclusive. */
function working_days(string $from, string $to): array
{
    $out = [];
    $d = new DateTime($from);
    $end = new DateTime($to);
    while ($d <= $end) {
        if ((int) $d->format('N') <= 5) {
            $out[] = $d->format('Y-m-d');
        }
        $d->modify('+1 day');
    }
    return $out;
}

/**
 * The shift a clock event belongs to. Shifts follow US business hours (often overnight in Manila),
 * so 02:00 on Tuesday belongs to Monday's 21:00-06:00 shift. Returns [Work1, shift start datetime|null].
 */
function shift_for(array $e, ?string $now = null): array
{
    $now = $now ?? date('Y-m-d H:i:s');
    $today = substr($now, 0, 10);
    if (empty($e['ShiftStart1']) || empty($e['ShiftEnd1'])) {
        return [$today, null];
    }
    $ts = strtotime($now);
    foreach ([$today, date('Y-m-d', strtotime("$today -1 day"))] as $day) {
        $start = strtotime("$day {$e['ShiftStart1']}");
        $end = strtotime("$day {$e['ShiftEnd1']}");
        if ($end <= $start) {
            $end += 86400;
        }
        if ($ts >= $start - 4 * 3600 && $ts <= $end + 4 * 3600) {
            return [$day, date('Y-m-d H:i:s', $start)];
        }
    }
    return [$today, "$today {$e['ShiftStart1']}"];
}

/** Approved leave covering a date (or null). */
function leave_on(int $empId, string $day): ?array
{
    return db_one("SELECT * FROM chro_leave_tb1 WHERE EMPid1 = ? AND Status1 = 'Approved' AND ? BETWEEN Start1 AND End1 LIMIT 1", [$empId, $day]);
}

/**
 * Attendance summary for a period, per employee (B3 02 / 10). Leave days come from approved leave
 * when no attendance row exists; scheduled = weekdays employed; "missing" = past weekdays with no
 * record and no leave (returned to HR as discrepancies).
 */
function attendance_summary(string $from, string $to, ?array $empIds = null): array
{
    $to = min($to, date('Y-m-d'));
    $params = [$to, $from];
    $where = "e.Start1 <= ? AND (e.Exit1 IS NULL OR e.Exit1 >= ?) AND e.Status1 NOT IN ('Pre-boarding')";
    if ($empIds !== null) {
        if (!$empIds) {
            return [];
        }
        $where .= ' AND e.EMPid1 IN (' . implode(',', array_fill(0, count($empIds), '?')) . ')';
        $params = array_merge($params, $empIds);
    }
    $emps = db_all("SELECT e.EMPid1, e.Code1, e.Title1, e.Division1, e.Type1, e.Start1, e.Exit1, e.WeeklyHrs1, e.ShiftStart1, e.ShiftEnd1, e.AccountUid1, u.Unamefull1
                      FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 WHERE $where ORDER BY e.Division1, u.Unamefull1", $params);
    if (!$emps || $from > $to) {
        return [];
    }
    $ids = array_column($emps, 'EMPid1');
    $in = implode(',', array_fill(0, count($ids), '?'));
    $att = [];
    foreach (db_all("SELECT EMPid1, Work1, Status1, Hours1, LateMin1, In1, Out1 FROM chro_attendance_tb1 WHERE Work1 BETWEEN ? AND ? AND EMPid1 IN ($in)", array_merge([$from, $to], $ids)) as $r) {
        $att[$r['EMPid1']][$r['Work1']] = $r;
    }
    $lv = [];
    foreach (db_all("SELECT EMPid1, Type1, Start1, End1 FROM chro_leave_tb1 WHERE Status1 = 'Approved' AND End1 >= ? AND Start1 <= ? AND EMPid1 IN ($in)", array_merge([$from, $to], $ids)) as $r) {
        foreach (working_days(max($r['Start1'], $from), min($r['End1'], $to)) as $d) {
            $lv[$r['EMPid1']][$d] = $r['Type1'];
        }
    }
    $out = [];
    foreach ($emps as $e) {
        $id = (int) $e['EMPid1'];
        $s = ['EMPid1' => $id, 'Code1' => $e['Code1'], 'Unamefull1' => $e['Unamefull1'], 'Title1' => $e['Title1'], 'Division1' => $e['Division1'], 'Type1' => $e['Type1'],
            'scheduled' => 0, 'present' => 0, 'late' => 0, 'lateMin' => 0, 'halfDay' => 0, 'absent' => 0, 'leave' => 0, 'unpaidLeave' => 0, 'restDay' => 0, 'holiday' => 0,
            'hours' => '0.00', 'missing' => [], 'noClockOut' => []];
        $hours = 0;
        foreach (working_days(max($from, $e['Start1']), $e['Exit1'] ? min($to, $e['Exit1']) : $to) as $d) {
            $r = $att[$id][$d] ?? null;
            $st = $r['Status1'] ?? (isset($lv[$id][$d]) ? 'Leave' : null);
            if ($st === null) {
                // missing only once that day's shift is over (US-hours shifts run past midnight Manila time)
                if (shift_end_at($d, $e) < date('Y-m-d H:i:s')) {
                    $s['missing'][] = $d;
                }
                continue;
            }
            switch ($st) {
                case 'Present': $s['present']++; break;
                case 'Late': $s['late']++; break;
                case 'Half Day': $s['halfDay']++; break;
                case 'Absent': $s['absent']++; break;
                case 'Leave': $s['leave']++; if (($lv[$id][$d] ?? '') === 'Unpaid') { $s['unpaidLeave']++; } break;
                case 'Rest Day': $s['restDay']++; break;
                case 'Holiday': $s['holiday']++; break;
            }
            if ($r) {
                $s['lateMin'] += (int) $r['LateMin1'];
                $hours += (int) round((float) $r['Hours1'] * 100);
                if ($r['In1'] && !$r['Out1'] && shift_end_at($d, $e) < date('Y-m-d H:i:s')) {
                    $s['noClockOut'][] = $d;
                }
            }
        }
        $s['scheduled'] = $s['present'] + $s['late'] + $s['halfDay'] + $s['absent'] + count($s['missing']);
        $s['hours'] = number_format($hours / 100, 2, '.', '');
        $s['attendancePct'] = $s['scheduled'] ? number_format(($s['present'] + $s['late'] + $s['halfDay'] * 0.5) * 100 / $s['scheduled'], 2, '.', '') : null;
        $out[] = $s;
    }
    return $out;
}

/** The work day in progress: KAM works US business hours (shifts start in the Manila evening), so before noon it is still yesterday's shift. */
function work_day_now(): string
{
    return (int) date('G') < 12 ? date('Y-m-d', strtotime('-1 day')) : date('Y-m-d');
}

/** When the shift of work day $d ends: ShiftEnd1 on $d, or the next day when the shift crosses midnight. No shift set: 23:59:59 that day. */
function shift_end_at(string $d, array $e): string
{
    $st = $e['ShiftStart1'] ?? null;
    $en = $e['ShiftEnd1'] ?? null;
    if (!$st || !$en) {
        return "$d 23:59:59";
    }
    return ($en <= $st ? date('Y-m-d', strtotime("$d +1 day")) : $d) . ' ' . $en;
}

/** Onboarding checklist from settings (B3 05). */
function onboard_checklist(): array
{
    return setting_json('chro.checklist.onboard', []) ?: [];
}

/**
 * ACCESS_GRANT to the CTO (KT-IT-003 §3.1). Joiner: due Start1 08:00 and raised at least 3 working days
 * ahead, else flagged LATE NOTICE TO IT. Mover: "role change", CTO adds new access and removes old in 2 working days.
 */
function access_grant_task(array $e, ?string $roleChange = null): int
{
    $ref = 'chro_employees_tb1:' . $e['EMPid1'];
    if ($roleChange !== null) {
        return task_create('ACCESS_GRANT', 'cto', $ref, 'ACCESS GRANT // role change // ' . emp_label($e) . " ({$e['Division1']})", null, 'CTO',
            add_business_days(date('Y-m-d'), 2), null, "Role change: $roleChange. Add the new access and remove the old within 2 working days.");
    }
    $start = $e['Start1'];
    $late = date('Y-m-d') > sub_business_days($start, 3);
    $title = ($late ? 'LATE NOTICE TO IT // ' : '') . 'ACCESS GRANT // ' . emp_label($e) . " ({$e['Division1']}) starts $start";
    return task_create('ACCESS_GRANT', 'cto', $ref, $title, null, 'CTO', "$start 08:00:00", null,
        'New hire: ready on day one. The CTO activates the Pending account only after the signed IT Acknowledgment (KT-IT-001 to 004) is on file.');
}

/** Creates the ONBOARD checklist tasks + ACCESS_GRANT for a new employee. */
function create_onboarding(array $e): array
{
    $ids = [];
    $ref = 'chro_employees_tb1:' . $e['EMPid1'];
    $start = $e['Start1'];
    $before = max(date('Y-m-d'), sub_business_days($start, 1)) . ' 18:00:00';
    $after = add_business_days($start, 5);
    foreach (onboard_checklist() as $item) {
        $role = (string) ($item['role'] ?? 'HR');
        $due = in_array($role, ['HR'], true) ? $before : $after;
        $ids[] = task_create('ONBOARD', 'chro', $ref, 'ONBOARD // ' . emp_label($e) . ': ' . $item['title'], null, $role, $due, null, !empty($item['kind']) ? 'Needs a ' . $item['kind'] . ' file on the employee record.' : null);
    }
    $ids[] = access_grant_task($e);
    return $ids;
}

/**
 * One transaction: Pending user (unusable random password, must change) + employee (Pre-boarding)
 * + onboarding checklist + ACCESS_GRANT. CHRO's only write to users_tb1 (B2).
 */
function create_hire(array $v): array
{
    if (!preg_match('/^[a-z0-9._-]{3,50}$/', $v['Uname1'])) {
        json_error('USERNAME: 3-50 LOWERCASE LETTERS, DIGITS, DOT, DASH OR UNDERSCORE', 422);
    }
    if (db_val('SELECT 1 FROM users_tb1 WHERE Uname1 = ?', [$v['Uname1']])) {
        json_error('USERNAME ALREADY EXISTS', 409);
    }
    if (!empty($v['Uemail1']) && db_val('SELECT 1 FROM users_tb1 WHERE Uemail1 = ?', [$v['Uemail1']])) {
        json_error('EMAIL ALREADY BELONGS TO ANOTHER ACCOUNT', 409);
    }
    if (!empty($v['ManagerEMPid1']) && !db_val("SELECT 1 FROM chro_employees_tb1 WHERE EMPid1 = ? AND Status1 <> 'Exited'", [$v['ManagerEMPid1']])) {
        json_error('MANAGER NOT FOUND', 422);
    }
    return db_tx(function () use ($v) {
        $user = [
            'Uname1' => $v['Uname1'],
            'Upass1' => password_hash(bin2hex(random_bytes(32)), PASSWORD_DEFAULT), // unusable: the CTO sets a temporary password at activation
            'Unamefull1' => $v['Unamefull1'], 'Utype1' => 'STAFF', 'Ustats1' => 'Pending', 'Uemail1' => $v['Uemail1'] ?? null,
            'Upermission1' => json_encode(perms_for('STAFF', $v['Title1'])), 'Umust1' => 1, 'Usess1' => 0,
        ];
        $uid = db_insert('users_tb1', $user);
        audit('CREATE', "users_tb1:$uid", null, array_diff_key($user, ['Upass1' => 1]));
        $next = (int) db_val("SELECT COALESCE(MAX(CAST(SUBSTRING(Code1, 5) AS UNSIGNED)), 0) + 1 FROM chro_employees_tb1 WHERE Code1 LIKE 'KAM-%'");
        $type = $v['Type1'] ?? 'Probationary';
        $emp = [
            'Uid1' => me_id(), 'AccountUid1' => $uid, 'Code1' => sprintf('KAM-%04d', $next), 'Title1' => $v['Title1'], 'Division1' => $v['Division1'],
            'ManagerEMPid1' => $v['ManagerEMPid1'] ?? null, 'Type1' => $type, 'WeeklyHrs1' => $v['WeeklyHrs1'] ?? '40.00',
            'ShiftStart1' => $v['ShiftStart1'] ?? null, 'ShiftEnd1' => $v['ShiftEnd1'] ?? null, 'Start1' => $v['Start1'],
            'Probation1' => $type === 'Probationary' ? date('Y-m-d', strtotime($v['Start1'] . ' +6 months -1 day')) : null, 'Status1' => 'Pre-boarding',
        ];
        $eid = db_insert('chro_employees_tb1', $emp);
        audit('CREATE', "chro_employees_tb1:$eid", null, $emp);
        if (!empty($v['MonthlyRate1'])) {
            $prv = ['Uid1' => me_id(), 'EMPid1' => $eid, 'MonthlyRate1' => $v['MonthlyRate1'], 'PayBasis1' => 'Monthly'];
            $pid = db_insert('chro_private_tb1', $prv);
            // pay history = audit rows on the private record (only pay viewers see that ref)
            audit('PAY', "chro_private_tb1:$pid", null, ['MonthlyRate1' => $v['MonthlyRate1'], 'PayBasis1' => 'Monthly', 'reason' => 'Accepted offer', 'EMPid1' => $eid]);
        }
        $e = $emp + ['EMPid1' => $eid];
        $tasks = create_onboarding($e);
        return ['EMPid1' => $eid, 'AccountUid1' => $uid, 'Code1' => $emp['Code1'], 'tasks' => count($tasks)];
    });
}

/** Stores generated CSV text as a file (outside the web root) and inserts files_tb1. */
function store_generated_csv(string $ref, string $name, string $csv, string $kind = 'Report', string $class = 'Confidential'): int
{
    $sub = date('Y/m');
    $dir = files_dir() . '/' . $sub;
    if (!is_dir($dir) && !mkdir($dir, 0750, true) && !is_dir($dir)) {
        throw new RuntimeException('Cannot create files dir');
    }
    $stored = $sub . '/' . bin2hex(random_bytes(16)) . '.bin';
    if (file_put_contents(files_dir() . '/' . $stored, $csv) === false) {
        throw new RuntimeException('Cannot store generated file');
    }
    $row = ['Uid1' => me_id(), 'Ref1' => $ref, 'Kind1' => $kind, 'Name1' => $name, 'Path1' => $stored, 'Mime1' => 'text/csv', 'Size1' => strlen($csv), 'Visible1' => 0, 'Class1' => $class];
    $id = db_insert('files_tb1', $row);
    audit('CREATE', "files_tb1:$id", null, $row);
    return $id;
}

function csv_line(array $cols): string
{
    return implode(',', array_map(static function ($c) {
        $c = (string) $c;
        if ($c !== '' && in_array($c[0], ['=', '+', '-', '@'], true)) {
            $c = "'" . $c; // spreadsheet formula injection guard
        }
        return '"' . str_replace('"', '""', $c) . '"';
    }, $cols)) . "\r\n";
}

/** Files of a kind on an employee (HR documents). */
function has_emp_file(int $empId, string $kind): bool
{
    return (bool) db_val('SELECT 1 FROM files_tb1 WHERE Ref1 = ? AND Kind1 = ? LIMIT 1', ["chro_employees_tb1:$empId", $kind]);
}

/** Cases the viewer may never see: their own, and grievances/relations about their direct reports (bypass the implicated supervisor). */
function case_hidden_sql(string $alias = 'c'): array
{
    $me = my_emp_id();
    if (!$me) {
        return ['1 = 1', []];
    }
    return ["($alias.EMPid1 <> ? AND NOT ($alias.Type1 IN ('Grievance','Relations') AND $alias.EMPid1 IN (SELECT EMPid1 FROM chro_employees_tb1 WHERE ManagerEMPid1 = ?)))", [$me, $me]];
}
