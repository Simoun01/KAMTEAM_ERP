<?php
// ============================================================================
// CEO dashboard API - shared helpers (library, not an endpoint; .htaccess denies _ files).
// Every endpoint does:
//     const APP_SYSTEM = 'ceo';
//     require_once __DIR__ . '/../../shared/auth.php';
//     require_once __DIR__ . '/_ceo.php';
//     ceo_guard();   // GET only + ERP login + ceo.dashboard.view
// The dashboard is built into /erp/ceo/ (vite outDir), so it shares the ERP session.
// ============================================================================
declare(strict_types=1);

/** Read-only API: GET only, logged in, holds ceo.dashboard.view (the six chiefs). */
function ceo_guard(): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
        json_error('METHOD NOT ALLOWED', 405);
    }
    require_login();
    require_perm('ceo.dashboard.view');
}

function validate_period(?string $period): string
{
    if ($period === null || !preg_match('/^\d{4}-(0[1-9]|1[0-2]|Q[1-4])$/', $period)) {
        json_error('Invalid period format', 400);
    }
    return $period;
}

function pillar_map(?string $pillar): array
{
    $map = [
        'cgo'  => ['table' => 'cgo_tb1',  'dateCol' => 'CGOdate1'],
        'coo'  => ['table' => 'coo_tb1',  'dateCol' => 'COOdate1'],
        'cfo'  => ['table' => 'cfo_tb1',  'dateCol' => 'CFOdate1'],
        'chro' => ['table' => 'chro_tb1', 'dateCol' => 'CHROdate1'],
        'cto'  => ['table' => 'cto_tb1',  'dateCol' => 'CTOdate1'],
    ];
    $key = strtolower(trim((string) $pillar));
    if (!isset($map[$key])) {
        json_error('Invalid pillar', 400);
    }
    return $map[$key];
}

function cast_row_numbers(array $row): array
{
    $stringCols = [
        'Period1', 'TopSegment1', 'ComplianceStats1',
        'CGOdate1', 'COOdate1', 'CFOdate1', 'CHROdate1', 'CTOdate1',
        'TGTdate1', 'CMTdate1', 'Why1', 'Action1', 'Role1', 'Author1', 'Pillar1', 'MetricKey1',
    ];
    $intCols = [
        'CGOid1', 'COOid1', 'CFOid1', 'CHROid1', 'CTOid1', 'Uid1', 'CMTid1', 'TGTid1',
        'AvgDealCycleDays1', 'CacPaybackMonths1', 'BacklogAgingDays1', 'TicketVolume1',
        'VendorRiskAlerts1', 'DSODays1', 'ActualHeadcount1', 'PlannedHeadcount1',
        'TimeToFillDays1', 'OvertimeAlertCnt1', 'ENPSScore1', 'CriticalIncidents1',
        'MTTRMinutes1', 'SprintVelocity1', 'OpenCritVulns1',
    ];

    foreach ($row as $k => $v) {
        if ($v === null || in_array($k, $stringCols, true)) {
            continue;
        }
        if (in_array($k, $intCols, true)) {
            $row[$k] = (int) $v;
        } elseif (is_numeric($v)) {
            $row[$k] = (float) $v;
        }
    }
    return $row;
}
