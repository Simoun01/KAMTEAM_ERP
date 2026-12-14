<?php
// COO Delivery Ops - 11 // KPI CLOSE -> coo_tb1 (B5 11). AUTO values are computed here in SQL; InventoryTurn1,
// LeadTimeVarDays1 and VendorRiskAlerts1 are MANUAL (entered by the COO).
declare(strict_types=1);
const APP_SYSTEM = 'coo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_coo.php';
require_once __DIR__ . '/_kpi.php';

$KPI_TABLE = 'coo_tb1';
$KPI_PK = 'COOid1';
$KPI_DATE = 'COOdate1';
$KPI_COLUMNS = [
    'OTDPct1'           => ['dec', true],
    'OrderCycleDays1'   => ['dec', true],
    'BacklogAgingDays1' => ['int', true],
    'UtilizationPct1'   => ['dec', true],
    'OutputPerEmp1'     => ['dec', true],
    'CapacityVsDemand1' => ['dec', true],
    'DefectRatePct1'    => ['dec', true],
    'TicketVolume1'     => ['int', true],
    'FCRPct1'           => ['dec', true],
    'CSATScore1'        => ['dec', true],
    'InventoryTurn1'    => ['dec', false, 0, 9999],
    'LeadTimeVarDays1'  => ['dec', false, -999, 999],
    'VendorRiskAlerts1' => ['int', false, 0, 999],
];

$KPI_COMPUTE = fn (string $p): array => coo_kpis($p);

require __DIR__ . '/../../shared/kpi_api.php';
