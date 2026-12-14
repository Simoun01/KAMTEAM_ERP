<?php
// CFO Finance Desk - 07 // KPI CLOSE -> cfo_tb1 (B3 07). Every value is AUTO, computed here in SQL (DECIMAL).
// P = the period; revenue = SUM(Total1) of non-void invoices with Period1 = P.
declare(strict_types=1);
const APP_SYSTEM = 'cfo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cfo.php';
require_once __DIR__ . '/_kpi.php';

$KPI_TABLE = 'cfo_tb1';
$KPI_PK = 'CFOid1';
$KPI_DATE = 'CFOdate1';
$KPI_COLUMNS = [
    'CashOnHand1'      => ['dec', true],
    'MonthlyNetBurn1'  => ['dec', true],
    'RunwayMonths1'    => ['dec', true],
    'FreeCashFlow1'    => ['dec', true],
    'GrossMarginPct1'  => ['dec', true],
    'OpMarginPct1'     => ['dec', true],
    'EBITDA1'          => ['dec', true],
    'BudgetVarPct1'    => ['dec', true],
    'ARAgingTotal1'    => ['dec', true],
    'DSODays1'         => ['int', true],
    'APScheduleTotal1' => ['dec', true],
    'ForecastBest1'    => ['dec', true],
    'ForecastBase1'    => ['dec', true],
    'ForecastWorst1'   => ['dec', true],
];

$KPI_COMPUTE = fn (string $p): array => cfo_kpis($p);

require __DIR__ . '/../../shared/kpi_api.php';
