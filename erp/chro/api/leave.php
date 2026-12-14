<?php
// CHRO People Desk - 03 // LEAVE: requests, manager or HR approval (never your own), team calendar, balances.
// Balances come from setting('chro.leave_policy') (JSON per type, "proposed" until policy approval).
// Approved leave shows as Leave in attendance and reduces COO capacity (COO reads chro_leave_tb1).
// No reason text is collected: a sick-leave reason would be health data (Restricted, KT-IT-004).
declare(strict_types=1);
const APP_SYSTEM = 'chro';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_chro.php';

$user = require_login();

function lve_get(int $id): array
{
    $r = db_one('SELECT l.*, e.AccountUid1, e.ManagerEMPid1, e.Code1, e.WeeklyHrs1, u.Unamefull1 FROM chro_leave_tb1 l JOIN chro_employees_tb1 e ON e.EMPid1 = l.EMPid1 JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 WHERE l.LVEid1 = ?', [$id]);
    if (!$r) {
        json_error('LEAVE REQUEST NOT FOUND', 404);
    }
    return $r;
}

/** Days used (Approved + Requested) per type in a calendar year. */
function leave_used(int $empId, int $year, ?int $exclude = null): array
{
    $out = [];
    $rows = db_all("SELECT LVEid1, Type1, Start1, End1, Status1 FROM chro_leave_tb1 WHERE EMPid1 = ? AND Status1 IN ('Approved','Requested') AND End1 >= ? AND Start1 <= ?",
        [$empId, "$year-01-01", "$year-12-31"]);
    foreach ($rows as $r) {
        if ($exclude && (int) $r['LVEid1'] === $exclude) {
            continue;
        }
        $n = count(working_days(max($r['Start1'], "$year-01-01"), min($r['End1'], "$year-12-31")));
        $out[$r['Type1']][$r['Status1']] = ($out[$r['Type1']][$r['Status1']] ?? 0) + $n;
    }
    return $out;
}

function balances(int $empId, int $year): array
{
    $policy = setting_json('chro.leave_policy', []) ?: [];
    $used = leave_used($empId, $year);
    $out = [];
    foreach (LEAVE_TYPES as $t) {
        $allow = $policy[$t]['daysPerYear'] ?? null;
        $u = $used[$t] ?? [];
        $out[] = ['Type1' => $t, 'allowance' => $allow, 'approved' => $u['Approved'] ?? 0, 'requested' => $u['Requested'] ?? 0,
            'left' => $allow === null ? null : $allow - ($u['Approved'] ?? 0) - ($u['Requested'] ?? 0), 'status' => $policy[$t]['status'] ?? null];
    }
    return $out;
}

function may_decide(array $l): void
{
    if ((int) $l['AccountUid1'] === me_id()) {
        json_error('NOBODY APPROVES THEIR OWN LEAVE', 403);
    }
    if (!hr_wide() && (int) $l['ManagerEMPid1'] !== (int) my_emp_id()) {
        json_error('ONLY THE EMPLOYEE\'S MANAGER OR HR DECIDES THIS LEAVE', 403);
    }
}

try {
    $a = action(['list', 'calendar', 'balances', 'mine', 'policy'], ['request', 'approve', 'reject', 'cancel']);
    $in = input();

    switch ($a) {
        case 'mine':
            require_perm('chro.leave.request');
            $emp = my_emp_id() ?? json_error('NO EMPLOYEE RECORD FOR THIS ACCOUNT // ASK HR', 409);
            $year = (int) q('year', date('Y'));
            json_out([
                'rows' => db_all('SELECT l.*, a.Unamefull1 AS ApproverName FROM chro_leave_tb1 l LEFT JOIN users_tb1 a ON a.Uid1 = l.ApproveUid1 WHERE l.EMPid1 = ? ORDER BY l.Start1 DESC LIMIT 100', [$emp]),
                'balances' => balances($emp, $year),
            ]);

        case 'policy':
            require_any(['chro.leave.request', 'chro.leave.approve']);
            json_out(setting_json('chro.leave_policy', []) ?: []);

        case 'list':
            require_perm('chro.leave.approve');
            $p = list_paging(['start' => 'l.Start1', 'name' => 'u.Unamefull1', 'status' => 'l.Status1', 'type' => 'l.Type1', 'filed' => 'l.LVEdate1'], "FIELD(l.Status1,'Requested') DESC, l.Start1 DESC");
            [$sc, $sp] = emp_scope('l.EMPid1');
            $where = [$sc];
            $params = $sp;
            if (in_array(q('Status1'), ['Requested', 'Approved', 'Rejected', 'Cancelled'], true)) {
                $where[] = 'l.Status1 = ?';
                $params[] = q('Status1');
            }
            if (in_array(q('Type1'), LEAVE_TYPES, true)) {
                $where[] = 'l.Type1 = ?';
                $params[] = q('Type1');
            }
            if (in_array(q('Division1'), DIVISIONS, true)) {
                $where[] = 'e.Division1 = ?';
                $params[] = q('Division1');
            }
            if (($s = trim((string) q('q', ''))) !== '') {
                $where[] = '(u.Unamefull1 LIKE ? OR e.Code1 LIKE ?)';
                array_push($params, "%$s%", "%$s%");
            }
            json_out(paged('l.*, e.Code1, e.Division1, e.AccountUid1, u.Unamefull1, a.Unamefull1 AS ApproverName',
                'FROM chro_leave_tb1 l JOIN chro_employees_tb1 e ON e.EMPid1 = l.EMPid1 JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 LEFT JOIN users_tb1 a ON a.Uid1 = l.ApproveUid1 WHERE ' . implode(' AND ', $where),
                $params, $p));

        case 'calendar':
            require_perm('chro.leave.approve');
            [$from, $to] = period_bounds((string) q('period', date('Y-m')));
            [$sc, $sp] = emp_scope('l.EMPid1');
            json_out(['from' => $from, 'to' => $to, 'rows' => db_all("SELECT l.LVEid1, l.EMPid1, l.Type1, l.Start1, l.End1, l.Status1, e.Code1, e.Division1, u.Unamefull1
                FROM chro_leave_tb1 l JOIN chro_employees_tb1 e ON e.EMPid1 = l.EMPid1 JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
               WHERE l.Status1 IN ('Approved','Requested') AND l.End1 >= ? AND l.Start1 <= ? AND $sc ORDER BY l.Start1, u.Unamefull1", array_merge([$from, $to], $sp))]);

        case 'balances':
            require_perm('chro.leave.approve');
            $id = req_id('EMPid1');
            if (!can_see_emp($id)) {
                json_error('NOT YOUR TEAM', 403);
            }
            json_out(balances($id, (int) q('year', date('Y'))));

        case 'request':
            require_perm('chro.leave.request');
            $v = validate($in, ['EMPid1' => ['int', 1, null, false], 'Type1' => ['enum', LEAVE_TYPES, true], 'Start1' => ['date', true], 'End1' => ['date', true], 'Hours1' => ['dec', 0, 999, false]]);
            $mine = my_emp_id();
            $emp = (int) ($v['EMPid1'] ?? $mine);
            if (!$emp) {
                json_error('NO EMPLOYEE RECORD FOR THIS ACCOUNT // ASK HR', 409);
            }
            if ($emp !== $mine && !(hr_wide() && can('chro.leave.approve'))) {
                json_error('YOU CAN ONLY REQUEST YOUR OWN LEAVE', 403);
            }
            if ($v['Type1'] === 'Holiday' && !hr_wide()) {
                json_error('HOLIDAYS ARE RECORDED BY HR', 403);
            }
            if ($v['End1'] < $v['Start1']) {
                json_error('END1 IS BEFORE START1', 422);
            }
            $days = working_days($v['Start1'], $v['End1']);
            if (!$days) {
                json_error('NO WORKING DAYS IN THAT RANGE', 422);
            }
            $e = emp_get($emp);
            if (in_array($e['Status1'], ['Exited', 'Pre-boarding'], true)) {
                json_error('NOT A CURRENT EMPLOYEE', 409);
            }
            if (db_val("SELECT 1 FROM chro_leave_tb1 WHERE EMPid1 = ? AND Status1 IN ('Requested','Approved') AND Start1 <= ? AND End1 >= ?", [$emp, $v['End1'], $v['Start1']])) {
                json_error('OVERLAPS ANOTHER LEAVE REQUEST', 409);
            }
            // balances per calendar year (a request across New Year counts in both)
            $policy = setting_json('chro.leave_policy', []) ?: [];
            $allow = $policy[$v['Type1']]['daysPerYear'] ?? null;
            if ($allow !== null) {
                foreach (array_unique(array_map(fn ($d) => (int) substr($d, 0, 4), $days)) as $y) {
                    $u = leave_used($emp, $y)[$v['Type1']] ?? [];
                    $want = count(array_filter($days, fn ($d) => (int) substr($d, 0, 4) === $y));
                    $left = $allow - ($u['Approved'] ?? 0) - ($u['Requested'] ?? 0);
                    if ($want > $left) {
                        json_error(strtoupper($v['Type1']) . " BALANCE $y: $left DAY(S) LEFT, $want REQUESTED // FILE THE REST AS UNPAID", 422);
                    }
                }
            }
            $perDay = (float) $e['WeeklyHrs1'] / 5;
            $max = number_format(count($days) * $perDay, 2, '.', '');
            $hours = $v['Hours1'] ?? $max;
            if ((float) $hours <= 0 || (float) $hours > (float) $max) {
                json_error("HOURS1 MUST BE BETWEEN 0 AND $max", 422);
            }
            $row = ['Uid1' => me_id(), 'EMPid1' => $emp, 'Type1' => $v['Type1'], 'Start1' => $v['Start1'], 'End1' => $v['End1'], 'Hours1' => $hours, 'Status1' => 'Requested'];
            $id = db_insert('chro_leave_tb1', $row);
            audit('CREATE', "chro_leave_tb1:$id", null, $row);
            json_out(['LVEid1' => $id, 'days' => count($days)]);

        case 'approve':
            require_perm('chro.leave.approve');
            $l = lve_get(req_id());
            may_decide($l);
            if ($l['Status1'] !== 'Requested') {
                json_error('ONLY REQUESTED LEAVE CAN BE APPROVED (NOW ' . strtoupper($l['Status1']) . ')', 409);
            }
            $created = db_tx(function () use ($l) {
                db_update('chro_leave_tb1', 'LVEid1', (int) $l['LVEid1'], ['Status1' => 'Approved', 'ApproveUid1' => me_id()]);
                audit('APPROVE', 'chro_leave_tb1:' . $l['LVEid1'], ['Status1' => 'Requested'], ['Status1' => 'Approved', 'ApproveUid1' => me_id()]);
                // past and today's days: attendance shows Leave (future days are shown from the approved request)
                $n = 0;
                foreach (working_days($l['Start1'], min($l['End1'], date('Y-m-d'))) as $d) {
                    $att = db_one('SELECT * FROM chro_attendance_tb1 WHERE EMPid1 = ? AND Work1 = ?', [$l['EMPid1'], $d]);
                    $note = $l['Type1'] . ' leave (approved, LVE-' . $l['LVEid1'] . ')';
                    if (!$att) {
                        $r = ['Uid1' => me_id(), 'EMPid1' => (int) $l['EMPid1'], 'Work1' => $d, 'Hours1' => '0.00', 'LateMin1' => 0, 'Status1' => 'Leave', 'Notes1' => $note];
                        $aid = db_insert('chro_attendance_tb1', $r);
                        audit('CREATE', "chro_attendance_tb1:$aid", null, $r);
                        $n++;
                    } elseif ($att['Status1'] === 'Absent') {
                        db_update('chro_attendance_tb1', 'ATTid1', (int) $att['ATTid1'], ['Status1' => 'Leave', 'Notes1' => $note]);
                        audit('UPDATE', 'chro_attendance_tb1:' . $att['ATTid1'], ['Status1' => 'Absent', 'Notes1' => $att['Notes1']], ['Status1' => 'Leave', 'Notes1' => $note]);
                        $n++;
                    }
                }
                return $n;
            });
            json_out(['Status1' => 'Approved', 'attendanceRows' => $created]);

        case 'reject':
            require_perm('chro.leave.approve');
            $l = lve_get(req_id());
            may_decide($l);
            if ($l['Status1'] !== 'Requested') {
                json_error('ONLY REQUESTED LEAVE CAN BE REJECTED', 409);
            }
            $note = validate($in, ['Note1' => ['text', 1000, true]])['Note1'];
            religion_guard(['Note1' => $note], ['Note1']);
            db_update('chro_leave_tb1', 'LVEid1', (int) $l['LVEid1'], ['Status1' => 'Rejected', 'ApproveUid1' => me_id()]);
            audit('REJECT', 'chro_leave_tb1:' . $l['LVEid1'], ['Status1' => 'Requested'], ['Status1' => 'Rejected', 'reason' => $note]);
            db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => 'chro_leave_tb1:' . $l['LVEid1'], 'Type1' => 'Comment', 'Body1' => 'REJECTED: ' . $note, 'Visible1' => 0]);
            json_out(['Status1' => 'Rejected']);

        case 'cancel':
            $l = lve_get(req_id());
            $own = (int) $l['AccountUid1'] === me_id();
            if (!$own && !(hr_wide() && can('chro.leave.approve'))) {
                json_error('ONLY THE EMPLOYEE OR HR CAN CANCEL', 403);
            }
            if ($l['Status1'] === 'Approved' && $l['Start1'] <= date('Y-m-d')) {
                json_error('LEAVE ALREADY STARTED // HR CORRECTS ATTENDANCE INSTEAD', 409);
            }
            if (!in_array($l['Status1'], ['Requested', 'Approved'], true)) {
                json_error('NOTHING TO CANCEL', 409);
            }
            db_update('chro_leave_tb1', 'LVEid1', (int) $l['LVEid1'], ['Status1' => 'Cancelled']);
            audit('STATUS', 'chro_leave_tb1:' . $l['LVEid1'], ['Status1' => $l['Status1']], ['Status1' => 'Cancelled']);
            json_out(['Status1' => 'Cancelled']);
    }
} catch (Throwable $e) {
    fail_server($e);
}
