<?php
// CHRO People Desk - 12 // KPI CLOSE -> chro_tb1 (B3 12). Every value is AUTO, computed here in SQL/PHP.
declare(strict_types=1);
const APP_SYSTEM = 'chro';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_chro.php';

$KPI_TABLE = 'chro_tb1';
$KPI_PK = 'CHROid1';
$KPI_DATE = 'CHROdate1';
// col => [type, auto, min, max]
$KPI_COLUMNS = [
    'ActualHeadcount1'   => ['int', true],
    'PlannedHeadcount1'  => ['int', true],
    'TimeToFillDays1'    => ['int', true],
    'OfferAcceptPct1'    => ['dec', true],
    'RegretTurnoverPct1' => ['dec', true],
    'Attrition90DayPct1' => ['dec', true],
    'DeptTurnoverPct1'   => ['dec', true],
    'RevPerEmployee1'    => ['dec', true],
    'PayrollToRevPct1'   => ['dec', true],
    'OvertimeAlertCnt1'  => ['int', true],
    'ENPSScore1'         => ['int', true],
    'SuccessionCovPct1'  => ['dec', true],
    'AttendancePct1'     => ['dec', true],
];

/** a / b x 100 as DECIMAL(5,2) text (capped to the column's range). */
function pct2($a, $b): string
{
    if ((float) $b == 0.0) {
        return '0.00';
    }
    return number_format(max(-999.99, min(999.99, (float) $a * 100 / (float) $b)), 2, '.', '');
}

$KPI_COMPUTE = function (string $p): array {
    [$s, $e] = period_bounds($p);
    $contractors = setting('chro.count_contractors', '0') === '1' ? '' : " AND Type1 <> 'Contractor'";
    $hc = fn (string $day, string $extra = '', array $xp = []) => (int) db_val("SELECT COUNT(*) FROM chro_employees_tb1 WHERE Start1 <= ? AND (Exit1 IS NULL OR Exit1 > ?) $contractors $extra", array_merge([$day, $day], $xp));
    $prevEnd = date('Y-m-d', strtotime("$s -1 day"));
    $actual = $hc($e);
    $avg = ($hc($prevEnd) + $actual) / 2;
    $planned = (int) db_val('SELECT COALESCE(SUM(Planned1), 0) FROM chro_plan_tb1 WHERE Period1 = ?', [$p]);
    $ttf = db_one('SELECT COUNT(*) n, AVG(DATEDIFF(Filled1, Opened1)) d FROM chro_requisitions_tb1 WHERE Filled1 BETWEEN ? AND ? AND Opened1 IS NOT NULL', [$s, $e]);
    $off = db_one("SELECT SUM(OfferStatus1 = 'Accepted') acc, SUM(OfferStatus1 IN ('Accepted','Declined','Expired')) n FROM chro_candidates_tb1 WHERE OfferDecided1 BETWEEN ? AND ?", [$s, $e]);
    $exits = db_one("SELECT COUNT(*) n, SUM(Regret1 = 1) regret, SUM(DATEDIFF(Exit1, Start1) <= 90) early FROM chro_employees_tb1 WHERE Exit1 BETWEEN ? AND ? $contractors", [$s, $e]);
    $hires90 = (int) db_val("SELECT COUNT(*) FROM chro_employees_tb1 WHERE Start1 BETWEEN DATE_SUB(?, INTERVAL 90 DAY) AND ? $contractors", [$e, $e]);
    $dept = ['pct' => '0.00', 'div' => null];
    foreach (db_all("SELECT Division1, COUNT(*) n FROM chro_employees_tb1 WHERE Exit1 BETWEEN ? AND ? $contractors GROUP BY Division1", [$s, $e]) as $r) {
        $base = $hc($prevEnd, 'AND Division1 = ?', [$r['Division1']]);
        $pct = pct2($r['n'], $base ?: 1);
        if ((float) $pct > (float) $dept['pct']) {
            $dept = ['pct' => $pct, 'div' => $r['Division1'] . " ({$r['n']} of $base)"];
        }
    }
    $rev = (string) db_val("SELECT COALESCE(SUM(Total1), 0) FROM cfo_invoices_tb1 WHERE Period1 = ? AND Status1 <> 'Void'", [$p]);
    $payroll = (string) db_val("SELECT COALESCE(SUM(p.MonthlyRate1), 0) FROM chro_private_tb1 p JOIN chro_employees_tb1 e ON e.EMPid1 = p.EMPid1
                                 WHERE e.Start1 <= ? AND (e.Exit1 IS NULL OR e.Exit1 > ?) AND e.Status1 <> 'Pre-boarding'", [$e, $e]);
    $limit = (string) setting('chro.overtime_hours', '45');
    $ot = (int) db_val("SELECT COUNT(DISTINCT x.Uid1) FROM (SELECT Uid1, YEARWEEK(Work1, 1) wk, SUM(Hours1) h FROM coo_timesheets_tb1 WHERE Status1 = 'Approved' AND Work1 BETWEEN ? AND ? GROUP BY Uid1, YEARWEEK(Work1, 1) HAVING SUM(Hours1) > ?) x", [$s, $e, $limit]);
    // eNPS: answers of P, else the latest survey before P (quarterly)
    $enpsPeriod = db_val('SELECT MAX(Period1) FROM chro_enps_tb1 WHERE Period1 <= ?', [$p]);
    $en = $enpsPeriod ? db_one('SELECT COUNT(*) n, SUM(Score1 >= 9) pro, SUM(Score1 <= 6) det FROM chro_enps_tb1 WHERE Period1 = ?', [$enpsPeriod]) : ['n' => 0, 'pro' => 0, 'det' => 0];
    $enps = (int) $en['n'] ? (int) round(((int) $en['pro'] - (int) $en['det']) * 100 / (int) $en['n']) : 0;
    $succ = db_one("SELECT COUNT(*) n, SUM(SuccessorEMPid1 IS NOT NULL) ok FROM chro_employees_tb1 WHERE KeyRole1 = 1 AND Status1 NOT IN ('Exited','Pre-boarding')");
    $att = attendance_summary($s, $e);
    $num = 0;
    $den = 0;
    foreach ($att as $r) {
        $num += ($r['present'] + $r['late']) * 2 + $r['halfDay'];
        $den += $r['scheduled'] * 2;
    }
    return [
        'values' => [
            'ActualHeadcount1' => $actual,
            'PlannedHeadcount1' => $planned,
            'TimeToFillDays1' => (int) round((float) ($ttf['d'] ?? 0)),
            'OfferAcceptPct1' => pct2((int) $off['acc'], (int) $off['n']),
            'RegretTurnoverPct1' => pct2((int) $exits['regret'], $avg),
            'Attrition90DayPct1' => pct2((int) $exits['early'], $hires90),
            'DeptTurnoverPct1' => $dept['pct'],
            'RevPerEmployee1' => $actual ? number_format((float) $rev / $actual, 2, '.', '') : '0.00',
            'PayrollToRevPct1' => pct2($payroll, $rev),
            'OvertimeAlertCnt1' => $ot,
            'ENPSScore1' => $enps,
            'SuccessionCovPct1' => pct2((int) $succ['ok'], (int) $succ['n']),
            'AttendancePct1' => pct2($num, $den),
        ],
        'details' => [
            'ActualHeadcount1' => "Employed on $e" . ($contractors ? ' (contractors excluded)' : ''),
            'PlannedHeadcount1' => 'SUM of chro_plan_tb1 for the period',
            'TimeToFillDays1' => ((int) $ttf['n']) . ' requisitions filled in the period',
            'OfferAcceptPct1' => ((int) $off['acc']) . ' accepted of ' . ((int) $off['n']) . ' decided offers',
            'RegretTurnoverPct1' => ((int) $exits['regret']) . ' regrettable exits / average headcount ' . number_format($avg, 1),
            'Attrition90DayPct1' => ((int) $exits['early']) . " exits within 90 days of start / $hires90 hires in the 90 days to $e",
            'DeptTurnoverPct1' => $dept['div'] ? 'Highest: ' . $dept['div'] : 'No exits in the period',
            'RevPerEmployee1' => 'Non-void invoices ' . number_format((float) $rev, 2) . " / $actual",
            'PayrollToRevPct1' => 'Monthly rates of staff employed at period end / that revenue',
            'OvertimeAlertCnt1' => "People with an approved week above $limit h",
            'ENPSScore1' => $enpsPeriod ? "Survey $enpsPeriod: " . ((int) $en['n']) . ' answers (% 9-10 minus % 0-6)' : 'No survey yet',
            'SuccessionCovPct1' => ((int) $succ['ok']) . ' of ' . ((int) $succ['n']) . ' key roles have a successor',
            'AttendancePct1' => '(Present + Late + Half Day x 0.5) / scheduled working days (Leave, Rest Day, Holiday excluded)',
        ],
    ];
};

require __DIR__ . '/../../shared/kpi_api.php';
