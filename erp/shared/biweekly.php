<?php
// KAM ERP shared library - BIWEEKLY INVOICES and NO SETUP DEPOSIT. Both are options chosen on the proposal (CGO 03);
// the normal plan stays a 50% setup deposit and one invoice a month.
//  * Biweekly = two invoices a month, 15 days apart (a start on the 15th or 30th keeps the 15th and the 30th), each with half of the monthly fee: 24 a year, the same yearly total.
//  * No setup deposit = nothing is paid before work starts. The setup fee is divided over the first N biweekly invoices.
// No new tables: cgo_proposals_tb1.Frequency1 + SetupParts1 hold the choice. The contract then carries Frequency1 = 'Biweekly',
// DownPct1 = 0, BalanceDue1 = the first biweekly invoice and Order1.setupParts = N. Money is computed in SQL DECIMAL.
declare(strict_types=1);

const BIWEEKLY = 'Biweekly';
const SETUP_PARTS_MAX = 24;

/** Contract without a setup deposit (DownPct1 = 0). */
function no_deposit(array $c): bool
{
    return isset($c['DownPct1']) && (float) $c['DownPct1'] === 0.0;
}

/**
 * Monthly fee only: a custom package with no setup fee (Setup1 = 0). Nothing is due before work starts, so there is no deposit
 * to wait for; billing stays as chosen (monthly, or biweekly halves of the monthly fee) from MonthlyStart1.
 */
function no_setup_fee(array $c): bool
{
    return isset($c['Setup1']) && (float) $c['Setup1'] === 0.0 && (float) ($c['MRR1'] ?? 0) > 0;
}

/** Over how many biweekly invoices the setup fee of a no-deposit contract is divided. */
function setup_parts(array $c): int
{
    $o = $c['order'] ?? json_decode((string) ($c['Order1'] ?? ''), true);
    $n = (int) (is_array($o) ? ($o['setupParts'] ?? 1) : 1);
    return max(1, min(SETUP_PARTS_MAX, $n));
}

/**
 * The day of biweekly invoice number $n (1, 2, 3...): the first day, 15 days later, then the same two days every month.
 * A first day on the 15th or the 30th (or the last day of a shorter month) keeps the company billing days: the 15th and
 * the 30th of every month, the last day in February.
 */
function biweekly_day(string $first, int $n): string
{
    [$y, $m, $d] = array_map('intval', explode('-', $first));
    $last = fn (int $yy, int $mm): int => (int) date('t', strtotime(sprintf('%04d-%02d-01', $yy, $mm)));
    if ($d === 15 || $d >= min(30, $last($y, $m))) {
        $k = ($d === 15 ? 0 : 1) + $n - 1;                    // 0 = the 15th of the first month, 1 = its 30th, 2 = the next 15th...
        $m += intdiv($k, 2);
        $y += intdiv($m - 1, 12);
        $m = ($m - 1) % 12 + 1;
        return sprintf('%04d-%02d-%02d', $y, $m, $k % 2 ? min(30, $last($y, $m)) : 15);
    }
    $m += intdiv($n - 1, 2);
    $y += intdiv($m - 1, 12);
    $m = ($m - 1) % 12 + 1;
    $day = sprintf('%04d-%02d-%02d', $y, $m, min($d, (int) date('t', strtotime(sprintf('%04d-%02d-01', $y, $m)))));
    return $n % 2 ? $day : date('Y-m-d', strtotime("$day +15 days"));
}

/**
 * The biweekly invoices of a contract from its first one up to $until: [n, day, to (last day covered), setup (part number or null),
 * half (1, 2, 3... or null)]. The monthly fee stops with the contract; parts of the setup fee are still owed after an early end.
 */
function biweekly_slots(array $c, string $until): array
{
    $setup = no_deposit($c) && (float) $c['Setup1'] > 0;
    $parts = $setup ? setup_parts($c) : 0;
    $first = $setup ? $c['BalanceDue1'] : $c['MonthlyStart1'];
    if (!$first) {
        return [];
    }
    $fee = (float) $c['MRR1'] > 0 && $c['MonthlyStart1'];
    $end = $c['End1'] ?: '9999-12-31';
    $out = [];
    $half = 0;
    for ($n = 1; $n <= 480 && ($day = biweekly_day((string) $first, $n)) <= $until; $n++) {
        $m = $fee && $day >= $c['MonthlyStart1'] && $day <= $end;
        if ($m || $n <= $parts) {
            $out[] = ['n' => $n, 'day' => $day, 'to' => date('Y-m-d', strtotime(biweekly_day((string) $first, $n + 1) . ' -1 day')), 'setup' => $n <= $parts ? $n : null, 'half' => $m ? ++$half : null];
        } elseif ($day > $end) {
            break;
        }
    }
    return $out;
}

/** What one biweekly invoice costs: half of the monthly fee, one part of the setup fee, and both together (the last part takes the cents). */
function plan_money(string $setup, string $mrr, int $parts): array
{
    return db_one('SELECT CAST(ROUND(x.m / 2, 2) AS DECIMAL(18,2)) AS half, CAST(ROUND(x.s / x.n, 2) AS DECIMAL(18,2)) AS part, CAST(x.s - ROUND(x.s / x.n, 2) * (x.n - 1) AS DECIMAL(18,2)) AS lastPart,
                          CAST(ROUND(x.m / 2, 2) + ROUND(x.s / x.n, 2) AS DECIMAL(18,2)) AS together
                     FROM (SELECT CAST(? AS DECIMAL(18,2)) AS s, CAST(? AS DECIMAL(18,2)) AS m, CAST(? AS DECIMAL(10,0)) AS n) x', [$setup, $mrr, max(1, $parts)]);
}

/**
 * The monthly fee start chosen in words on a no-deposit plan: MonthlyWhen1 = 'after' (the invoice after the last setup part,
 * so the setup fee is paid first and the monthly fee follows), 'together' (the first biweekly invoice) or anything else
 * (the MonthlyStart1 date given). Fills $in['MonthlyStart1'] before validation.
 */
function monthly_when(array $in, ?string $first, int $parts): array
{
    $when = $in['MonthlyWhen1'] ?? null;
    if ($parts > 0 && in_array($when, ['after', 'together'], true) && $first && preg_match('/^\d{4}-\d{2}-\d{2}$/', $first)) {
        $in['MonthlyStart1'] = $when === 'after' ? biweekly_day($first, $parts + 1) : $first;
    }
    unset($in['MonthlyWhen1']);
    return $in;
}

/** Why the dates of a no-deposit contract do not work, or null. */
function plan_gap(array $c): ?string
{
    if (!no_deposit($c) || (float) $c['Setup1'] <= 0 || empty($c['BalanceDue1'])) {
        return null;
    }
    if ((float) $c['MRR1'] > 0 && !empty($c['MonthlyStart1']) && $c['MonthlyStart1'] < $c['BalanceDue1']) {
        return 'The monthly fee cannot start before the first biweekly invoice';
    }
    $last = biweekly_day((string) $c['BalanceDue1'], setup_parts($c));
    return !empty($c['End1']) && $last > $c['End1'] ? 'The setup fee is divided over ' . setup_parts($c) . " invoices, but the last one ($last) is after the contract ends ({$c['End1']})" : null;
}
