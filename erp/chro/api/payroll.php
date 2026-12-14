<?php
// CHRO People Desk - 10 // PAYROLL INPUTS. HR verifies attendance and approved leave for a period, then
// SEND TO PAYROLL -> a PAYROLL task (ToSys1 cfo, Ref1 'period:YYYY-MM') with the attendance summary file.
// The CFO system processes and authorizes. Inputs are attendance, leave and overtime only: no pay rates
// leave HR here, and no religious donations or unlawful deductions are ever an input.
declare(strict_types=1);
const APP_SYSTEM = 'chro';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_chro.php';

$user = require_login();

function overtime_weeks(string $from, string $to): array
{
    $limit = (string) setting('chro.overtime_hours', '45');
    $rows = db_all("SELECT t.Uid1, YEARWEEK(t.Work1, 1) AS wk, MIN(t.Work1) AS wkStart, SUM(t.Hours1) AS hrs FROM coo_timesheets_tb1 t
                     WHERE t.Status1 = 'Approved' AND t.Work1 BETWEEN ? AND ? GROUP BY t.Uid1, YEARWEEK(t.Work1, 1) HAVING SUM(t.Hours1) > ?", [$from, $to, $limit]);
    $out = [];
    foreach ($rows as $r) {
        $out[(int) $r['Uid1']][] = ['week' => $r['wkStart'], 'hours' => $r['hrs']];
    }
    return $out;
}

function payroll_rows(string $p): array
{
    [$from, $to] = period_bounds($p);
    $sum = attendance_summary($from, $to);
    $ot = overtime_weeks($from, $to);
    $uids = array_column(db_all('SELECT EMPid1, AccountUid1 FROM chro_employees_tb1'), 'AccountUid1', 'EMPid1');
    foreach ($sum as &$s) {
        $s['otWeeks'] = $ot[(int) ($uids[$s['EMPid1']] ?? 0)] ?? [];
    }
    unset($s);
    return $sum;
}

try {
    $a = action(['summary'], ['send']);
    require_perm('chro.payroll.send');
    $in = input();

    switch ($a) {
        case 'summary':
            $p = (string) q('period', date('Y-m'));
            [$from, $to] = period_bounds($p);
            $rows = payroll_rows($p);
            $pending = db_all("SELECT l.LVEid1, l.Type1, l.Start1, l.End1, e.Code1, u.Unamefull1 FROM chro_leave_tb1 l JOIN chro_employees_tb1 e ON e.EMPid1 = l.EMPid1 JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
                                WHERE l.Status1 = 'Requested' AND l.Start1 <= ? AND l.End1 >= ?", [$to, $from]);
            $task = task_latest('PAYROLL', "period:$p");
            json_out([
                'period' => $p, 'from' => $from, 'to' => min($to, date('Y-m-d')), 'rows' => $rows, 'pendingLeave' => $pending,
                'discrepancies' => count(array_filter($rows, fn ($r) => $r['missing'] || $r['noClockOut'])),
                'joiners' => db_all("SELECT e.Code1, e.Title1, e.Start1, u.Unamefull1 FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 WHERE e.Start1 BETWEEN ? AND ?", [$from, $to]),
                'leavers' => db_all("SELECT e.Code1, e.Title1, e.Exit1, e.ExitReason1, u.Unamefull1 FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 WHERE e.Exit1 BETWEEN ? AND ?", [$from, $to]),
                'task' => $task, 'overtimeLimit' => setting('chro.overtime_hours', '45'),
            ]);

        case 'send':
            $p = (string) ($in['Period1'] ?? '');
            [$from, $to] = period_bounds($p);
            // inputs go when the month is (nearly) over: at most 5 days before its last day
            if (date('Y-m-d') < date('Y-m-d', strtotime("$to -5 days"))) {
                json_error("$p IS STILL RUNNING // SEND PAYROLL INPUTS FROM " . date('Y-m-d', strtotime("$to -5 days")), 409);
            }
            $v = validate($in, ['Confirm' => ['bool'], 'Note1' => ['text', 2000, false]]);
            religion_guard($v, ['Note1']);
            $prev = task_latest('PAYROLL', "period:$p");
            if ($prev && in_array($prev['Status1'], ['Open', 'Done'], true)) {
                json_error("PAYROLL INPUTS FOR $p ARE ALREADY " . ($prev['Status1'] === 'Open' ? 'WITH THE CFO' : 'PROCESSED') . ' (TSK-' . $prev['TSKid1'] . ') // A CORRECTION IS A NEW NOTE TO THE CFO', 409);
            }
            $rows = payroll_rows($p);
            $bad = array_filter($rows, fn ($r) => $r['missing'] || $r['noClockOut']);
            $pendingLeave = (int) db_val("SELECT COUNT(*) FROM chro_leave_tb1 WHERE Status1 = 'Requested' AND Start1 <= ? AND End1 >= ?", [$to, $from]);
            if (($bad || $pendingLeave) && empty($v['Confirm'])) {
                json_out(['needsConfirm' => true, 'warnings' => array_values(array_filter([
                    $bad ? count($bad) . ' PEOPLE HAVE DAYS WITH NO RECORD OR NO CLOCK-OUT // HR SHOULD RECORD THEM FIRST' : null,
                    $pendingLeave ? "$pendingLeave LEAVE REQUESTS IN THE PERIOD ARE STILL UNDECIDED" : null,
                ]))]);
            }
            $out = db_tx(function () use ($p, $rows, $v) {
                $csv = csv_line(['Period', 'Code', 'Name', 'Division', 'Type', 'Scheduled days', 'Present', 'Late', 'Minutes late', 'Half day', 'Absent', 'Leave days', 'Unpaid leave days', 'Rest days', 'Holidays', 'Hours', 'Overtime weeks', 'Days with no record', 'Days with no clock-out']);
                foreach ($rows as $r) {
                    $csv .= csv_line([$p, $r['Code1'], $r['Unamefull1'], $r['Division1'], $r['Type1'], $r['scheduled'], $r['present'], $r['late'], $r['lateMin'], $r['halfDay'], $r['absent'], $r['leave'], $r['unpaidLeave'],
                        $r['restDay'], $r['holiday'], $r['hours'], implode(' ', array_map(fn ($w) => $w['week'] . '=' . $w['hours'] . 'h', $r['otWeeks'])), implode(' ', $r['missing']), implode(' ', $r['noClockOut'])]);
                }
                $fid = store_generated_csv("period:$p", "Attendance summary $p (HR-verified payroll inputs).csv", $csv, 'Report', 'Confidential');
                $tid = task_create('PAYROLL', 'cfo', "period:$p", "PAYROLL INPUTS // $p verified by HR", null, 'CFO', add_business_days(date('Y-m-d'), 3), null,
                    "Attendance, approved leave, overtime, joiners and leavers verified by HR. Attendance summary FIL-$fid attached. Inputs only: no deductions are sent from HR." . (!empty($v['Note1']) ? "\n" . $v['Note1'] : ''));
                return ['TSKid1' => $tid, 'FILid1' => $fid];
            });
            json_out($out);
    }
} catch (Throwable $e) {
    fail_server($e);
}
