<?php
// CHRO People Desk - 00 // OVERVIEW. DAILY: today's attendance, leave starting today, onboarding items due,
// probation endings, case deadlines. WEEKLY: workload and manpower review (utilization by division from COO,
// open WORKFORCE requests, hiring pipeline, attendance). MONTHLY uses kpi.php on the front end.
declare(strict_types=1);
const APP_SYSTEM = 'chro';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_chro.php';

$user = require_login();

try {
    $a = action(['daily', 'weekly'], []);
    require_any(['chro.employees.view', 'chro.attendance.view', 'chro.onboarding.view', 'chro.kpi.view', 'chro.leave.approve']);

    switch ($a) {
        case 'daily':
            $day = (string) q('date', work_day_now());
            validate(['d' => $day], ['d' => ['date', true]]);
            [$sc, $sp] = emp_scope('e.EMPid1');
            $att = db_all("SELECT COALESCE(a.Status1, IF((SELECT 1 FROM chro_leave_tb1 l WHERE l.EMPid1 = e.EMPid1 AND l.Status1 = 'Approved' AND ? BETWEEN l.Start1 AND l.End1 LIMIT 1), 'Leave',
                                   IF(DAYOFWEEK(?) IN (1, 7), 'Rest Day', 'Not clocked in'))) AS s, COUNT(*) AS n
                             FROM chro_employees_tb1 e LEFT JOIN chro_attendance_tb1 a ON a.EMPid1 = e.EMPid1 AND a.Work1 = ?
                            WHERE e.Status1 IN ('Onboarding','Active','On Leave','Offboarding') AND e.Start1 <= ? AND $sc GROUP BY s", array_merge([$day, $day, $day, $day], $sp));
            $notIn = db_all("SELECT e.EMPid1, e.Code1, e.Division1, e.ShiftStart1, u.Unamefull1 FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
                              WHERE e.Status1 IN ('Onboarding','Active','Offboarding') AND e.Start1 <= ? AND DAYOFWEEK(?) NOT IN (1, 7) AND $sc
                                AND NOT EXISTS (SELECT 1 FROM chro_attendance_tb1 a WHERE a.EMPid1 = e.EMPid1 AND a.Work1 = ?)
                                AND NOT EXISTS (SELECT 1 FROM chro_leave_tb1 l WHERE l.EMPid1 = e.EMPid1 AND l.Status1 = 'Approved' AND ? BETWEEN l.Start1 AND l.End1)
                                AND CONCAT(?, ' ', COALESCE(e.ShiftStart1, '00:00:00')) <= ?
                              ORDER BY e.ShiftStart1, u.Unamefull1 LIMIT 100", array_merge([$day, $day, $day, $day, $day, date('Y-m-d H:i:s')], $sp));
            $out = [
                'date' => $day,
                'attendance' => array_column($att, 'n', 's'),
                'notClockedIn' => $notIn,
                'late' => db_all("SELECT a.ATTid1, a.LateMin1, a.In1, e.Code1, u.Unamefull1 FROM chro_attendance_tb1 a JOIN chro_employees_tb1 e ON e.EMPid1 = a.EMPid1 JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
                                   WHERE a.Work1 = ? AND a.Status1 = 'Late' AND $sc ORDER BY a.LateMin1 DESC", array_merge([$day], $sp)),
                'leaveStarting' => db_all("SELECT l.LVEid1, l.Type1, l.Start1, l.End1, e.Code1, e.Division1, u.Unamefull1 FROM chro_leave_tb1 l JOIN chro_employees_tb1 e ON e.EMPid1 = l.EMPid1 JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
                                            WHERE l.Status1 = 'Approved' AND l.Start1 = ? AND $sc", array_merge([$day], $sp)),
                'leavePending' => (int) db_val("SELECT COUNT(*) FROM chro_leave_tb1 l JOIN chro_employees_tb1 e ON e.EMPid1 = l.EMPid1 WHERE l.Status1 = 'Requested' AND $sc", $sp),
            ];
            if (can('chro.onboarding.view')) {
                $out['onboardingDue'] = db_all("SELECT t.TSKid1, t.Type1, t.Title1, t.AssignType1, t.Due1, t.Ref1, IF(t.Due1 < NOW(), 1, 0) AS late FROM tasks_tb1 t
                                                 WHERE t.Status1 = 'Open' AND ((t.ToSys1 = 'chro' AND t.Type1 IN ('ONBOARD','OFFBOARD','COE')) OR (t.FromSys1 = 'chro' AND t.Type1 IN ('ACCESS_GRANT','ACCESS_REVOKE')))
                                                   AND t.Due1 <= ? ORDER BY t.Due1", ["$day 23:59:59"]);
            }
            if (can('chro.employees.view')) {
                $out['probation'] = db_all("SELECT e.EMPid1, e.Code1, e.Title1, e.Probation1, u.Unamefull1, DATEDIFF(e.Probation1, ?) AS daysLeft FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
                                             WHERE e.Type1 = 'Probationary' AND e.Probation1 BETWEEN DATE_SUB(?, INTERVAL 7 DAY) AND DATE_ADD(?, INTERVAL 30 DAY) AND e.Status1 NOT IN ('Exited','Pre-boarding') ORDER BY e.Probation1", [$day, $day, $day]);
                $out['expiring'] = (int) db_val("SELECT COUNT(*) FROM files_tb1 f JOIN chro_employees_tb1 e ON f.Ref1 = CONCAT('chro_employees_tb1:', e.EMPid1) WHERE f.Expires1 IS NOT NULL AND f.Expires1 <= DATE_ADD(?, INTERVAL 30 DAY) AND e.Status1 <> 'Exited'", [$day]);
            }
            if (can('chro.cases.view')) {
                [$hid, $hp] = case_hidden_sql('c');
                $out['caseDeadlines'] = db_all("SELECT c.CASid1, c.Type1, c.Status1, c.Response1, c.Hearing1, e.Code1 FROM chro_cases_tb1 c JOIN chro_employees_tb1 e ON e.EMPid1 = c.EMPid1
                                                 WHERE c.Status1 NOT IN ('Decided','Closed') AND $hid AND ((c.Response1 BETWEEN DATE_SUB(?, INTERVAL 3 DAY) AND DATE_ADD(?, INTERVAL 7 DAY) AND c.Status1 = 'Notice Served')
                                                   OR (c.Hearing1 BETWEEN ? AND DATE_ADD(?, INTERVAL 7 DAY)))", array_merge($hp, [$day, $day, $day, $day]));
            }
            json_out($out);

        case 'weekly':
            $d = (string) q('date', date('Y-m-d'));
            validate(['d' => $d], ['d' => ['date', true]]);
            $mon = date('Y-m-d', strtotime($d . ' -' . ((int) date('N', strtotime($d)) - 1) . ' days'));
            $sun = date('Y-m-d', strtotime("$mon +6 days"));
            $nextMon = date('Y-m-d', strtotime("$mon +7 days"));
            $util = db_all("SELECT e.Division1, COUNT(DISTINCT e.EMPid1) AS people, SUM(e.WeeklyHrs1) AS capacity,
                                   COALESCE((SELECT SUM(a.Hours1) FROM coo_allocations_tb1 a JOIN chro_employees_tb1 x ON x.AccountUid1 = a.WorkerUid1 WHERE x.Division1 = e.Division1 AND a.Week1 = ?), 0) AS planned,
                                   COALESCE((SELECT SUM(t.Hours1) FROM coo_timesheets_tb1 t JOIN chro_employees_tb1 x ON x.AccountUid1 = t.Uid1 WHERE x.Division1 = e.Division1 AND t.Work1 BETWEEN ? AND ? AND t.Status1 IN ('Submitted','Approved')), 0) AS logged
                              FROM chro_employees_tb1 e WHERE e.Status1 IN ('Active','On Leave','Onboarding','Offboarding') AND e.Type1 <> 'Contractor' GROUP BY e.Division1 ORDER BY e.Division1", [$mon, $mon, $sun]);
            foreach ($util as &$u) {
                $u['plannedPct'] = (float) $u['capacity'] > 0 ? (int) round((float) $u['planned'] * 100 / (float) $u['capacity']) : null;
            }
            unset($u);
            $att = attendance_summary($mon, $sun, hr_wide() ? null : team_ids());
            $sumKeys = ['scheduled', 'present', 'late', 'halfDay', 'absent', 'leave', 'lateMin'];
            $tot = array_fill_keys($sumKeys, 0);
            $missing = 0;
            foreach ($att as $r) {
                foreach ($sumKeys as $k) {
                    $tot[$k] += $r[$k];
                }
                $missing += count($r['missing']);
            }
            $tot['missing'] = $missing;
            $tot['attendancePct'] = $tot['scheduled'] ? number_format(($tot['present'] + $tot['late'] + $tot['halfDay'] * 0.5) * 100 / $tot['scheduled'], 1, '.', '') : null;
            json_out([
                'from' => $mon, 'to' => $sun,
                'utilization' => $util,
                'bands' => setting_json('coo.capacity_bands', ['greenMin' => 70, 'greenMax' => 85, 'amberLow' => 60, 'amberHigh' => 90]),
                'workforce' => db_all("SELECT t.TSKid1, t.Title1, t.Due1, t.Note1, t.TSKdate1 FROM tasks_tb1 t WHERE t.Type1 = 'WORKFORCE' AND t.ToSys1 = 'chro' AND t.Status1 = 'Open' ORDER BY t.Due1"),
                'pipeline' => db_all("SELECT r.REQid1, r.Title1, r.Division1, r.Status1, r.Opened1, r.TargetStart1, DATEDIFF(CURDATE(), r.Opened1) AS daysOpen,
                                             SUM(c.Stage1 = 'Applied') AS Applied, SUM(c.Stage1 = 'Screen') AS Screen, SUM(c.Stage1 = 'Skills Test') AS SkillsTest,
                                             SUM(c.Stage1 = 'Interview') AS Interview, SUM(c.Stage1 = 'Offer') AS Offer
                                        FROM chro_requisitions_tb1 r LEFT JOIN chro_candidates_tb1 c ON c.REQid1 = r.REQid1
                                       WHERE r.Status1 IN ('Draft','Open','On Hold') GROUP BY r.REQid1 ORDER BY r.Status1, r.Opened1"),
                'attendance' => $tot,
                'topLate' => array_slice(array_values(array_filter(array_map(fn ($r) => ['Code1' => $r['Code1'], 'Unamefull1' => $r['Unamefull1'], 'late' => $r['late'], 'lateMin' => $r['lateMin'], 'absent' => $r['absent']], $att), fn ($r) => $r['late'] + $r['absent'] > 0)), 0, 10),
                'leaveNextWeek' => db_all("SELECT l.Type1, l.Start1, l.End1, e.Code1, e.Division1, u.Unamefull1 FROM chro_leave_tb1 l JOIN chro_employees_tb1 e ON e.EMPid1 = l.EMPid1 JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
                                            WHERE l.Status1 = 'Approved' AND l.Start1 <= DATE_ADD(?, INTERVAL 6 DAY) AND l.End1 >= ? ORDER BY l.Start1", [$nextMon, $nextMon]),
                'joiners' => db_all("SELECT e.Code1, e.Title1, e.Division1, e.Start1, u.Unamefull1 FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 WHERE e.Start1 BETWEEN ? AND DATE_ADD(?, INTERVAL 13 DAY)", [$mon, $mon]),
                'leavers' => db_all("SELECT e.Code1, e.Title1, e.Division1, e.Exit1, e.ExitReason1, u.Unamefull1 FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 WHERE e.Exit1 BETWEEN ? AND DATE_ADD(?, INTERVAL 13 DAY)", [$mon, $mon]),
            ]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
