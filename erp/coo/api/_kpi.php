<?php
// COO Delivery Ops - KPI formulas (B5 11 // KPI CLOSE -> coo_tb1). P = the period; delivery divisions = SEARCH, DIGMKT,
// BIZSYS, SOFTWARE, INTSYS. Hours are summed in exact hundredths; every ratio shows its denominator in details.
declare(strict_types=1);

/** Weekdays (Mon-Fri) between two dates inclusive. */
function weekdays_between(string $a, string $b): int
{
    if ($a > $b) {
        return 0;
    }
    $n = 0;
    for ($t = strtotime($a), $end = strtotime($b); $t <= $end; $t += 86400) {
        if ((int) date('N', $t) <= 5) {
            $n++;
        }
    }
    return $n;
}

/** Hundredths of an hour -> "12.50". */
function hh(int $c): string
{
    return number_format($c / 100, 2, '.', '');
}

/** Ratio a / b x mul rounded to 2 decimals (half away from zero), from exact integers; null when b = 0. */
function ratio2(int $a, int $b, int $mul = 1): ?string
{
    if ($b === 0) {
        return null;
    }
    return (string) db_val('SELECT CAST(ROUND(CAST(? AS DECIMAL(30,6)) * CAST(? AS DECIMAL(10,0)) / CAST(? AS DECIMAL(30,6)), 2) AS DECIMAL(20,2))', [$a, $mul, $b]);
}

/** Delivery staff employed at some point between $from and $to: [AccountUid1 => row]. */
function delivery_staff(string $from, string $to): array
{
    $rows = db_all("SELECT EMPid1, AccountUid1, WeeklyHrs1, Start1, Exit1, Division1 FROM chro_employees_tb1
                     WHERE Division1 IN ('SEARCH','DIGMKT','BIZSYS','SOFTWARE','INTSYS') AND Status1 <> 'Pre-boarding'
                       AND Start1 <= ? AND (Exit1 IS NULL OR Exit1 >= ?)", [$to, $from]);
    return array_column($rows, null, 'AccountUid1');
}

/** Available hours (hundredths) of the delivery staff between two dates: WeeklyHrs1 / 5 per weekday employed, minus Approved leave. */
function available_c(array $staff, string $from, string $to): int
{
    $c = 0;
    foreach ($staff as $e) {
        $a = max($from, $e['Start1']);
        $b = $e['Exit1'] ? min($to, $e['Exit1']) : $to;
        $c += intdiv((int) round((float) $e['WeeklyHrs1'] * 100) * weekdays_between($a, $b), 5);
    }
    if ($staff) {
        $ids = array_column($staff, 'EMPid1');
        $leave = (string) db_val('SELECT COALESCE(SUM(ROUND(l.Hours1 * (DATEDIFF(LEAST(l.End1, ?), GREATEST(l.Start1, ?)) + 1) / (DATEDIFF(l.End1, l.Start1) + 1), 2)), 0)
                                    FROM chro_leave_tb1 l WHERE l.Status1 = \'Approved\' AND l.Start1 <= ? AND l.End1 >= ? AND l.EMPid1 IN (' . implode(',', array_fill(0, count($ids), '?')) . ')',
            array_merge([$to, $from, $to, $from], $ids));
        $c -= (int) round((float) $leave * 100);
    }
    return max(0, $c);
}

function coo_kpis(string $p): array
{
    [$s, $e] = period_bounds($p);
    $sT = "$s 00:00:00";
    $eT = "$e 23:59:59";
    $v = [];
    $d = [];

    // OTD: tasks completed in P on or before their due date
    $o = db_one('SELECT COUNT(*) n, COALESCE(SUM(DATE(Completed1) <= Due1), 0) ok FROM coo_deliverables_tb1 WHERE Completed1 BETWEEN ? AND ?', [$sT, $eT]);
    $v['OTDPct1'] = ratio2((int) $o['ok'], (int) $o['n'], 100) ?? '0.00';
    $d['OTDPct1'] = "{$o['ok']} on time / {$o['n']} tasks completed in $p";

    $oc = db_one('SELECT COUNT(*) n, ROUND(AVG(DATEDIFF(Delivered1, Start1)), 2) avgd FROM coo_projects_tb1 WHERE Delivered1 BETWEEN ? AND ?', [$s, $e]);
    $v['OrderCycleDays1'] = $oc['avgd'] !== null ? (string) $oc['avgd'] : '0.00';
    $d['OrderCycleDays1'] = "Average start → delivery days of {$oc['n']} project(s) handed over in $p";

    $b = db_one("SELECT COUNT(*) n, ROUND(AVG(DATEDIFF(?, DATE(DLVdate1)))) avgd FROM coo_deliverables_tb1
                  WHERE DATE(DLVdate1) <= ? AND Status1 <> 'Cancelled' AND (Completed1 IS NULL OR Completed1 > ?)", [$e, $e, $eT]);
    $v['BacklogAgingDays1'] = (int) ($b['avgd'] ?? 0);
    $d['BacklogAgingDays1'] = "Average age at $e of {$b['n']} open task(s)";

    $staff = delivery_staff($s, $e);
    $avail = available_c($staff, $s, $e);
    $bill = 0;
    if ($staff) {
        $uids = array_keys($staff);
        $bill = (int) round((float) db_val("SELECT COALESCE(SUM(Hours1), 0) FROM coo_timesheets_tb1 WHERE Status1 = 'Approved' AND Billable1 = 1 AND Work1 BETWEEN ? AND ?
                                             AND Uid1 IN (" . implode(',', array_fill(0, count($uids), '?')) . ')', array_merge([$s, $e], $uids)) * 100);
    }
    $v['UtilizationPct1'] = ratio2($bill, $avail, 100) ?? '0.00';
    $d['UtilizationPct1'] = hh($bill) . ' approved billable h / ' . hh($avail) . ' available h (' . count($staff) . ' delivery staff, leave deducted)';

    $done = (int) db_val("SELECT COUNT(*) FROM coo_deliverables_tb1 WHERE Status1 = 'Completed' AND Completed1 BETWEEN ? AND ?", [$sT, $eT]);
    $head = count(array_filter($staff, fn ($x) => $x['Start1'] <= $e && (!$x['Exit1'] || $x['Exit1'] > $e)));
    $v['OutputPerEmp1'] = ratio2($done, $head) ?? '0.00';
    $d['OutputPerEmp1'] = "$done verified completed task(s) / $head active delivery staff";

    // the 4 weeks after P: from the first Monday after P's end
    $w0 = monday_of(date('Y-m-d', strtotime("$e +1 day")));
    if ($w0 <= $e) {
        $w0 = date('Y-m-d', strtotime("$w0 +7 days"));
    }
    $w4 = date('Y-m-d', strtotime("$w0 +27 days"));
    $nstaff = delivery_staff($w0, $w4);
    $navail = available_c($nstaff, $w0, $w4);
    $alloc = 0;
    if ($nstaff) {
        $uids = array_keys($nstaff);
        $alloc = (int) round((float) db_val('SELECT COALESCE(SUM(Hours1), 0) FROM coo_allocations_tb1 WHERE Week1 BETWEEN ? AND ? AND WorkerUid1 IN (' . implode(',', array_fill(0, count($uids), '?')) . ')',
            array_merge([$w0, $w4], $uids)) * 100);
    }
    $v['CapacityVsDemand1'] = ratio2($navail, $alloc) ?? '0.00';
    $d['CapacityVsDemand1'] = hh($navail) . ' available h / ' . hh($alloc) . " allocated h, 4 weeks from $w0";

    $q = db_one("SELECT COUNT(*) n, COALESCE(SUM(Result1 = 'Fail'), 0) f FROM coo_qa_tb1 WHERE Round1 = 1 AND Result1 IN ('Pass', 'Fail') AND Completed1 BETWEEN ? AND ?", [$sT, $eT]);
    $v['DefectRatePct1'] = ratio2((int) $q['f'], (int) $q['n'], 100) ?? '0.00';
    $d['DefectRatePct1'] = "{$q['f']} failed / {$q['n']} first-round reviews completed in $p";

    $v['TicketVolume1'] = (int) db_val('SELECT COUNT(*) FROM coo_tickets_tb1 WHERE TKTdate1 BETWEEN ? AND ?', [$sT, $eT]);
    $d['TicketVolume1'] = "Tickets opened in $p";

    $t = db_one('SELECT COUNT(*) n, COALESCE(SUM(FCR1 = 1), 0) f, COUNT(Csat1) nc, COALESCE(SUM(Csat1), 0) sc FROM coo_tickets_tb1 WHERE Resolved1 BETWEEN ? AND ?', [$sT, $eT]);
    $v['FCRPct1'] = ratio2((int) $t['f'], (int) $t['n'], 100) ?? '0.00';
    $d['FCRPct1'] = "{$t['f']} first-contact / {$t['n']} tickets resolved in $p";
    $v['CSATScore1'] = ratio2((int) $t['sc'], (int) $t['nc'], 20) ?? '0.00';
    $d['CSATScore1'] = "Average CSAT × 20 of {$t['nc']} rated ticket(s) resolved in $p (5 = 100)";

    $d['InventoryTurn1'] = 'MANUAL';
    $d['LeadTimeVarDays1'] = 'MANUAL';
    $d['VendorRiskAlerts1'] = 'MANUAL';
    return ['values' => $v, 'details' => $d];
}
