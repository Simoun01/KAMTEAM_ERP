<?php
// CHRO People Desk - 02 // ATTENDANCE (chro_attendance_tb1; reported daily, Corporate Policy 16).
// Staff CLOCK IN / CLOCK OUT once per shift (In1/Out1 in the shift time zone, LateMin1 vs ShiftStart1).
// Employees can never edit past days; corrections are HR-only (chro.attendance.manage) with a reason,
// audited before/after, and nobody corrects their own attendance. Approved leave shows as Leave.
declare(strict_types=1);
const APP_SYSTEM = 'chro';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_chro.php';

$user = require_login();

function my_employee(): array
{
    $id = my_emp_id();
    if (!$id) {
        json_error('NO EMPLOYEE RECORD FOR THIS ACCOUNT // ASK HR', 409);
    }
    return emp_get($id);
}

/** Paid hours from In/Out: one unpaid hour break on shifts over 6 hours, max 16. */
function hours_between(string $in, string $out): string
{
    $mins = max(0, (int) floor((strtotime($out) - strtotime($in)) / 60));
    if ($mins > 360) {
        $mins -= 60;
    }
    return number_format(min(16 * 60, $mins) / 60, 2, '.', '');
}

function att_get(int $id): array
{
    $r = db_one('SELECT * FROM chro_attendance_tb1 WHERE ATTid1 = ?', [$id]);
    if (!$r) {
        json_error('ATTENDANCE ROW NOT FOUND', 404);
    }
    return $r;
}

try {
    $a = action(['today', 'board', 'list', 'summary', 'mine'], ['clock_in', 'clock_out', 'record', 'correct']);
    $in = input();

    switch ($a) {
        case 'today':
            require_perm('chro.attendance.clock');
            $e = my_employee();
            [$work, $shiftStart] = shift_for($e);
            $row = db_one('SELECT * FROM chro_attendance_tb1 WHERE EMPid1 = ? AND Work1 = ?', [$e['EMPid1'], $work]);
            json_out(['now' => date('Y-m-d H:i:s'), 'tz' => date_default_timezone_get(), 'Work1' => $work, 'shiftStart' => $shiftStart, 'ShiftStart1' => $e['ShiftStart1'], 'ShiftEnd1' => $e['ShiftEnd1'],
                'row' => $row, 'leave' => leave_on((int) $e['EMPid1'], $work), 'Status1' => $e['Status1']]);

        case 'mine':
            require_perm('chro.attendance.clock');
            $e = my_employee();
            [$from, $to] = period_bounds((string) q('period', date('Y-m')));
            json_out([
                'rows' => db_all('SELECT ATTid1, Work1, In1, Out1, Hours1, LateMin1, Status1, Notes1 FROM chro_attendance_tb1 WHERE EMPid1 = ? AND Work1 BETWEEN ? AND ? ORDER BY Work1 DESC', [$e['EMPid1'], $from, $to]),
                'summary' => attendance_summary($from, $to, [(int) $e['EMPid1']])[0] ?? null,
            ]);

        case 'board':
            require_perm('chro.attendance.view');
            $day = (string) q('date', work_day_now());
            validate(['d' => $day], ['d' => ['date', true]]);
            [$sc, $sp] = emp_scope('e.EMPid1');
            $rows = db_all("SELECT e.EMPid1, e.Code1, e.Title1, e.Division1, e.ShiftStart1, e.ShiftEnd1, e.Status1 AS EmpStatus1, u.Unamefull1,
                                   a.ATTid1, a.In1, a.Out1, a.Hours1, a.LateMin1, a.Status1, a.Notes1,
                                   (SELECT l.Type1 FROM chro_leave_tb1 l WHERE l.EMPid1 = e.EMPid1 AND l.Status1 = 'Approved' AND ? BETWEEN l.Start1 AND l.End1 LIMIT 1) AS LeaveType
                              FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
                              LEFT JOIN chro_attendance_tb1 a ON a.EMPid1 = e.EMPid1 AND a.Work1 = ?
                             WHERE e.Status1 IN ('Onboarding','Active','On Leave','Offboarding') AND e.Start1 <= ? AND $sc
                             ORDER BY e.Division1, u.Unamefull1", array_merge([$day, $day, $day], $sp));
            $weekday = (int) date('N', strtotime($day)) <= 5;
            $counts = ['Present' => 0, 'Late' => 0, 'Half Day' => 0, 'Absent' => 0, 'Leave' => 0, 'Rest Day' => 0, 'Holiday' => 0, 'Not clocked in' => 0];
            foreach ($rows as &$r) {
                $r['shown'] = $r['Status1'] ?? ($r['LeaveType'] ? 'Leave' : ($weekday ? 'Not clocked in' : 'Rest Day'));
                if ($r['shown'] === 'Not clocked in') {
                    // before the shift starts it is not yet a gap
                    $r['pending'] = "$day " . ($r['ShiftStart1'] ?: '00:00:00') > date('Y-m-d H:i:s') ? 1 : 0;
                }
                $counts[$r['shown']] = ($counts[$r['shown']] ?? 0) + 1;
            }
            unset($r);
            json_out(['date' => $day, 'weekday' => $weekday, 'counts' => $counts, 'rows' => $rows]);

        case 'list':
            require_perm('chro.attendance.view');
            $p = list_paging(['work' => 'a.Work1', 'name' => 'u.Unamefull1', 'late' => 'a.LateMin1', 'status' => 'a.Status1'], 'a.Work1 DESC, u.Unamefull1');
            [$sc, $sp] = emp_scope('a.EMPid1');
            $where = [$sc];
            $params = $sp;
            if ($id = q_int('EMPid1')) {
                $where[] = 'a.EMPid1 = ?';
                $params[] = $id;
            }
            if (in_array(q('Status1'), ATT_STATUSES, true)) {
                $where[] = 'a.Status1 = ?';
                $params[] = q('Status1');
            }
            if (($f = (string) q('from', '')) !== '') {
                validate(['from' => $f], ['from' => ['date', true]]);
                $where[] = 'a.Work1 >= ?';
                $params[] = $f;
            }
            if (($t = (string) q('to', '')) !== '') {
                validate(['to' => $t], ['to' => ['date', true]]);
                $where[] = 'a.Work1 <= ?';
                $params[] = $t;
            }
            if (($s = trim((string) q('q', ''))) !== '') {
                $where[] = '(u.Unamefull1 LIKE ? OR e.Code1 LIKE ?)';
                array_push($params, "%$s%", "%$s%");
            }
            json_out(paged('a.*, e.Code1, e.Division1, u.Unamefull1, r.Unamefull1 AS RecordedBy',
                'FROM chro_attendance_tb1 a JOIN chro_employees_tb1 e ON e.EMPid1 = a.EMPid1 JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 JOIN users_tb1 r ON r.Uid1 = a.Uid1 WHERE ' . implode(' AND ', $where), $params, $p));

        case 'summary':
            require_perm('chro.attendance.view');
            [$from, $to] = period_bounds((string) q('period', date('Y-m')));
            $ids = hr_wide() ? null : team_ids();
            json_out(['from' => $from, 'to' => min($to, date('Y-m-d')), 'rows' => attendance_summary($from, $to, $ids)]);

        case 'clock_in':
            require_perm('chro.attendance.clock');
            $e = my_employee();
            if (!in_array($e['Status1'], ['Onboarding', 'Active', 'Offboarding'], true)) {
                json_error('CLOCK-IN IS FOR CURRENT EMPLOYEES (STATUS ' . strtoupper($e['Status1']) . ')', 409);
            }
            $now = date('Y-m-d H:i:s');
            [$work, $shiftStart] = shift_for($e, $now);
            $row = db_one('SELECT * FROM chro_attendance_tb1 WHERE EMPid1 = ? AND Work1 = ?', [$e['EMPid1'], $work]);
            if ($row && $row['In1']) {
                json_error('ALREADY CLOCKED IN FOR ' . $work . ' AT ' . substr((string) $row['In1'], 11, 5), 409);
            }
            if ($row) {
                json_error('THIS DAY IS RECORDED AS ' . strtoupper($row['Status1']) . ' // ASK HR TO CORRECT IT', 409);
            }
            if ($lv = leave_on((int) $e['EMPid1'], $work)) {
                json_error('YOU ARE ON APPROVED ' . strtoupper($lv['Type1']) . ' LEAVE ON ' . $work . ' // CANCEL THE LEAVE FIRST', 409);
            }
            $grace = (int) setting('chro.late_grace_min', 0);
            $late = $shiftStart ? max(0, (int) floor((strtotime($now) - strtotime($shiftStart)) / 60) - $grace) : 0;
            $r = ['Uid1' => me_id(), 'EMPid1' => (int) $e['EMPid1'], 'Work1' => $work, 'In1' => $now, 'Out1' => null, 'Hours1' => '0.00', 'LateMin1' => $late, 'Status1' => $late > 0 ? 'Late' : 'Present'];
            $id = db_insert('chro_attendance_tb1', $r);
            audit('CREATE', "chro_attendance_tb1:$id", null, $r + ['by' => 'self clock-in']);
            json_out(['ATTid1' => $id, 'Work1' => $work, 'LateMin1' => $late, 'Status1' => $r['Status1']]);

        case 'clock_out':
            require_perm('chro.attendance.clock');
            $e = my_employee();
            $now = date('Y-m-d H:i:s');
            $row = db_one('SELECT * FROM chro_attendance_tb1 WHERE EMPid1 = ? AND In1 IS NOT NULL AND Out1 IS NULL AND In1 >= ? ORDER BY In1 DESC LIMIT 1', [$e['EMPid1'], date('Y-m-d H:i:s', time() - 20 * 3600)]);
            if (!$row) {
                json_error('NO OPEN CLOCK-IN IN THE LAST 20 HOURS // ASK HR TO RECORD THE SHIFT', 409);
            }
            $upd = ['Out1' => $now, 'Hours1' => hours_between($row['In1'], $now)];
            db_update('chro_attendance_tb1', 'ATTid1', (int) $row['ATTid1'], $upd);
            audit('UPDATE', 'chro_attendance_tb1:' . $row['ATTid1'], ['Out1' => null, 'Hours1' => $row['Hours1']], $upd + ['by' => 'self clock-out']);
            json_out($upd + ['Work1' => $row['Work1']]);

        case 'record':
            // HR records a day nobody clocked: absence, rest day, holiday, or a shift with times (reason required)
            require_perm('chro.attendance.manage');
            $v = validate($in, [
                'EMPid1' => ['int', 1, null, true], 'Work1' => ['date', true], 'Status1' => ['enum', ATT_STATUSES, true],
                'In1' => ['datetime', false], 'Out1' => ['datetime', false], 'LateMin1' => ['int', 0, 1440, false], 'Notes1' => ['str', 300, true],
            ]);
            religion_guard($v, ['Notes1']);
            $e = emp_get((int) $v['EMPid1']);
            if ((int) $e['AccountUid1'] === me_id()) {
                json_error('ANOTHER HR PERSON RECORDS YOUR OWN ATTENDANCE', 403);
            }
            if ($v['Work1'] > date('Y-m-d') && !in_array($v['Status1'], ['Rest Day', 'Holiday'], true)) {
                json_error('ONLY REST DAYS AND HOLIDAYS CAN BE RECORDED IN ADVANCE', 422);
            }
            if ($v['Status1'] === 'Leave') {
                json_error('LEAVE COMES FROM AN APPROVED LEAVE REQUEST (03 // LEAVE)', 422);
            }
            if (db_val('SELECT 1 FROM chro_attendance_tb1 WHERE EMPid1 = ? AND Work1 = ?', [$v['EMPid1'], $v['Work1']])) {
                json_error('THIS DAY ALREADY HAS A ROW // USE CORRECT →', 409);
            }
            $hasTimes = in_array($v['Status1'], ['Present', 'Late', 'Half Day'], true);
            if ($hasTimes && (empty($v['In1']) || empty($v['Out1']) || $v['Out1'] <= $v['In1'])) {
                json_error('PRESENT / LATE / HALF DAY NEED CLOCK-IN AND CLOCK-OUT TIMES', 422);
            }
            $r = ['Uid1' => me_id(), 'EMPid1' => (int) $v['EMPid1'], 'Work1' => $v['Work1'], 'In1' => $hasTimes ? $v['In1'] : null, 'Out1' => $hasTimes ? $v['Out1'] : null,
                'Hours1' => $hasTimes ? hours_between($v['In1'], $v['Out1']) : '0.00', 'LateMin1' => $v['Status1'] === 'Late' ? (int) ($v['LateMin1'] ?? 0) : 0, 'Status1' => $v['Status1'], 'Notes1' => $v['Notes1']];
            $id = db_insert('chro_attendance_tb1', $r);
            audit('CREATE', "chro_attendance_tb1:$id", null, $r + ['by' => 'HR record']);
            json_out(['ATTid1' => $id]);

        case 'correct':
            // Corrections are new audited actions, never silent overwrites (A7).
            require_perm('chro.attendance.manage');
            $r = att_get(req_id());
            $e = emp_get((int) $r['EMPid1']);
            if ((int) $e['AccountUid1'] === me_id()) {
                json_error('NOBODY CORRECTS THEIR OWN ATTENDANCE // ASK ANOTHER HR PERSON', 403);
            }
            $v = validate($in, [
                'Status1' => ['enum', ATT_STATUSES, false], 'In1' => ['datetime', false], 'Out1' => ['datetime', false], 'LateMin1' => ['int', 0, 1440, false], 'Note1' => ['str', 300, true],
            ], true);
            religion_guard($v, ['Note1']);
            $reason = $v['Note1'];
            unset($v['Note1']);
            if (($v['Status1'] ?? null) === 'Leave') {
                json_error('LEAVE COMES FROM AN APPROVED LEAVE REQUEST (03 // LEAVE)', 422);
            }
            $new = array_merge($r, $v);
            if (in_array($new['Status1'], ['Present', 'Late', 'Half Day'], true)) {
                if (!$new['In1']) {
                    json_error('A CLOCK-IN TIME IS NEEDED FOR ' . strtoupper($new['Status1']), 422);
                }
                if ($new['Out1'] && $new['Out1'] <= $new['In1']) {
                    json_error('CLOCK-OUT MUST BE AFTER CLOCK-IN', 422);
                }
                $v['Hours1'] = $new['Out1'] ? hours_between($new['In1'], $new['Out1']) : '0.00';
            } else {
                $v['In1'] = null;
                $v['Out1'] = null;
                $v['Hours1'] = '0.00';
                $v['LateMin1'] = 0;
            }
            if ($new['Status1'] !== 'Late') {
                $v['LateMin1'] = 0;
            }
            $v['Notes1'] = mb_substr('CORRECTED: ' . $reason, 0, 300);
            $before = array_intersect_key($r, $v);
            db_update('chro_attendance_tb1', 'ATTid1', (int) $r['ATTid1'], $v);
            audit('UPDATE', 'chro_attendance_tb1:' . $r['ATTid1'], $before, $v + ['reason' => $reason]);
            json_out(['saved' => true]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
