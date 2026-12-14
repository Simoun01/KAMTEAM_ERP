<?php
// CHRO People Desk - 11 // HEADCOUNT PLAN: divisions x months, planned vs actual (chro_plan_tb1).
// Actual = employees employed on the month's last day (Contractors only when chro.count_contractors = 1).
declare(strict_types=1);
const APP_SYSTEM = 'chro';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_chro.php';

$user = require_login();

function headcount_at(string $day, ?string $division = null): int
{
    $sql = "SELECT COUNT(*) FROM chro_employees_tb1 WHERE Start1 <= ? AND (Exit1 IS NULL OR Exit1 > ?) AND Status1 <> 'Pre-boarding'";
    $params = [$day, $day];
    if ($day < date('Y-m-d')) {
        $sql = 'SELECT COUNT(*) FROM chro_employees_tb1 WHERE Start1 <= ? AND (Exit1 IS NULL OR Exit1 > ?)';
    }
    if (setting('chro.count_contractors', '0') !== '1') {
        $sql .= " AND Type1 <> 'Contractor'";
    }
    if ($division) {
        $sql .= ' AND Division1 = ?';
        $params[] = $division;
    }
    return (int) db_val($sql, $params);
}

try {
    $a = action(['grid'], ['set']);
    require_any(['chro.plan.manage', 'chro.kpi.view', 'chro.employees.manage']);
    $in = input();

    switch ($a) {
        case 'grid':
            $from = (string) q('from', date('Y-m', strtotime('first day of -2 months')));
            period_bounds($from);
            $months = [];
            for ($i = 0; $i < 12; $i++) {
                $months[] = date('Y-m', strtotime("$from-01 +$i months"));
            }
            $plan = [];
            foreach (db_all('SELECT Period1, Division1, Planned1 FROM chro_plan_tb1 WHERE Period1 BETWEEN ? AND ?', [$months[0], end($months)]) as $r) {
                $plan[$r['Division1']][$r['Period1']] = (int) $r['Planned1'];
            }
            $actual = [];
            foreach ($months as $m) {
                $last = date('Y-m-t', strtotime("$m-01"));
                // future months show today's headcount as the starting point
                $at = $last > date('Y-m-d') ? date('Y-m-d') : $last;
                foreach (DIVISIONS as $d) {
                    $actual[$d][$m] = $m > date('Y-m') ? null : headcount_at($at, $d);
                }
            }
            json_out(['months' => $months, 'divisions' => DIVISIONS, 'plan' => $plan, 'actual' => $actual, 'canEdit' => can('chro.plan.manage')]);

        case 'set':
            require_perm('chro.plan.manage');
            $v = validate($in, ['Period1' => ['str', 20, true], 'Division1' => ['enum', DIVISIONS, true], 'Planned1' => ['int', 0, 999, true]]);
            period_bounds($v['Period1']);
            $before = db_one('SELECT * FROM chro_plan_tb1 WHERE Period1 = ? AND Division1 = ?', [$v['Period1'], $v['Division1']]);
            if ($before) {
                db_update('chro_plan_tb1', 'HCPid1', (int) $before['HCPid1'], ['Planned1' => $v['Planned1']]);
                audit('UPDATE', 'chro_plan_tb1:' . $before['HCPid1'], ['Planned1' => $before['Planned1']], ['Planned1' => $v['Planned1']]);
            } else {
                $id = db_insert('chro_plan_tb1', ['Uid1' => me_id()] + $v);
                audit('CREATE', "chro_plan_tb1:$id", null, $v);
            }
            json_out(['saved' => true]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
