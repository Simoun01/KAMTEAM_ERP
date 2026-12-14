<?php
// CFO Finance Desk - KPI formulas (B3 07), shared by kpi.php (KPI CLOSE) and overview.php (MONTHLY). Not an endpoint.
declare(strict_types=1);

/** A percentage clamped to DECIMAL(5,2). */
function pct_of(string $num, string $den): string
{
    if (dcmp($den, '0') <= 0) {
        return '0.00';
    }
    return d2('LEAST(999.99, GREATEST(-999.99, CAST(? AS DECIMAL(18,2)) / CAST(? AS DECIMAL(18,2)) * 100))', [$num, $den]);
}

/** All CFO KPIs for a period (also used by the overview's monthly reports). */
function cfo_kpis(string $p): array
{
    [$s, $e] = period_bounds($p);
    $days = (int) date('t', strtotime($s));
    $rev = dsql("SELECT COALESCE(SUM(Total1), 0) FROM cfo_invoices_tb1 WHERE Period1 = ? AND Status1 <> 'Void'", [$p]);
    $cash = cash_on_hand($e);
    $paidExp = dsql("SELECT COALESCE(SUM(Amount1), 0) FROM cfo_expenses_tb1 WHERE Period1 = ? AND Status1 = 'Paid'", [$p]);
    $recv = dsql('SELECT COALESCE(SUM(Amount1), 0) FROM cfo_payments_tb1 WHERE Paid1 BETWEEN ? AND ?', [$s, $e]);
    $recvCash = dsql("SELECT COALESCE(SUM(Amount1), 0) FROM cfo_payments_tb1 WHERE Paid1 BETWEEN ? AND ? AND Method1 <> 'SDT'", [$s, $e]);
    $burn = dsub($paidExp, $recv);
    $runway = dcmp($burn, '0') > 0 ? dsql('CAST(LEAST(9999.9, ROUND(CAST(? AS DECIMAL(18,2)) / CAST(? AS DECIMAL(18,2)), 1)) AS DECIMAL(5,1))', [$cash, $burn]) : '99.0';
    $delivery = dsql('SELECT COALESCE(SUM(Amount1), 0) FROM cfo_expenses_tb1 WHERE Period1 = ? AND Delivery1 = 1', [$p]);
    $opex = dsql("SELECT COALESCE(SUM(Amount1), 0) FROM cfo_expenses_tb1 WHERE Period1 = ? AND Category1 <> 'Taxes & Fees'", [$p]);
    $allExp = dsql('SELECT COALESCE(SUM(Amount1), 0) FROM cfo_expenses_tb1 WHERE Period1 = ?', [$p]);
    $budget = dsql('SELECT COALESCE(SUM(Amount1), 0) FROM cfo_budget_tb1 WHERE Period1 = ?', [$p]);
    $ar = aging($e)['buckets']['total'];
    $dso = dcmp($rev, '0') > 0 ? (int) db_val('SELECT LEAST(9999, ROUND(CAST(? AS DECIMAL(18,2)) / CAST(? AS DECIMAL(18,2)) * ?))', [$ar, $rev, $days]) : 0;
    $ap = dsql("SELECT COALESCE(SUM(Amount1), 0) FROM cfo_expenses_tb1 WHERE Status1 IN ('Unpaid','Scheduled') AND Due1 IS NOT NULL AND Due1 <= DATE_ADD(?, INTERVAL 30 DAY)", [$e]);
    $f = forecast12($e);
    $values = [
        'CashOnHand1'      => $cash,
        'MonthlyNetBurn1'  => $burn,
        'RunwayMonths1'    => $runway,
        'FreeCashFlow1'    => dsub($recvCash, $paidExp),
        'GrossMarginPct1'  => pct_of(dsub($rev, $delivery), $rev),
        'OpMarginPct1'     => pct_of(dsub($rev, $opex), $rev),
        'EBITDA1'          => dsub($rev, $opex),
        'BudgetVarPct1'    => pct_of(dsub($allExp, $budget), $budget),
        'ARAgingTotal1'    => $ar,
        'DSODays1'         => $dso,
        'APScheduleTotal1' => $ap,
        'ForecastBest1'    => $f['scenarios']['Best']['total'],
        'ForecastBase1'    => $f['scenarios']['Base']['total'],
        'ForecastWorst1'   => $f['scenarios']['Worst']['total'],
    ];
    $details = [
        'CashOnHand1'      => "Latest balance per account on or before $e",
        'MonthlyNetBurn1'  => "Paid expenses $paidExp - payments received $recv (negative = cash generating)",
        'RunwayMonths1'    => dcmp($burn, '0') > 0 ? "Cash $cash / burn $burn" : 'Cash generating: 99',
        'FreeCashFlow1'    => "Payments received excluding SDT $recvCash - paid expenses $paidExp",
        'GrossMarginPct1'  => "(Revenue $rev - delivery costs $delivery) / revenue",
        'OpMarginPct1'     => "(Revenue $rev - expenses except Taxes & Fees $opex) / revenue",
        'EBITDA1'          => 'Revenue - expenses except Taxes & Fees',
        'BudgetVarPct1'    => "(Expenses $allExp - budget $budget) / budget",
        'ARAgingTotal1'    => "Open balances of approved / sent / partially paid invoices at $e",
        'DSODays1'         => "AR / revenue x $days days",
        'APScheduleTotal1' => 'Unpaid / Scheduled expenses due within 30 days of the period end',
        'ForecastBest1'    => '12-month revenue, Best: MRR ' . $f['mrr'] . ' growing ' . $f['scenarios']['Best']['growthPct'] . '% a month',
        'ForecastBase1'    => '12-month revenue, Base: growing ' . $f['scenarios']['Base']['growthPct'] . '% a month',
        'ForecastWorst1'   => '12-month revenue, Worst: growing ' . $f['scenarios']['Worst']['growthPct'] . '% a month',
        'revenue'          => $rev,
        'note'             => NO_PROFIT_LABEL,
    ];
    return ['values' => $values, 'details' => $details];
}
