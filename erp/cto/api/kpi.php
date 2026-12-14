<?php
// CTO System Control - 11 // KPI CLOSE -> cto_tb1 (B4 11). AUTO values computed here, in SQL.
declare(strict_types=1);
const APP_SYSTEM = 'cto';
require_once __DIR__ . '/../../shared/auth.php';

$KPI_TABLE = 'cto_tb1';
$KPI_PK = 'CTOid1';
$KPI_DATE = 'CTOdate1';
// col => [type, auto, min, max(, scale)]
$KPI_COLUMNS = [
    'AvailabilityPct1'   => ['dec', false, 0, 100, 3],
    'CriticalIncidents1' => ['int', true],
    'MTTRMinutes1'       => ['int', true],
    'SprintVelocity1'    => ['int', false, 0, 100000],
    'OnTimeFeaturePct1'  => ['dec', true],
    'TechDebtRatioPct1'  => ['dec', false, 0, 100],
    'OpenCritVulns1'     => ['int', true],
    'AuditPassPct1'      => ['dec', true],
    'ComplianceStats1'   => ['str', true],
    'CloudSpend1'        => ['dec', false, 0, 1e15],
    'CloudBudgetVarPct1' => ['dec', false, -999, 999],
    'CostPerUser1'       => ['dec', false, 0, 1e9, 4],
    'AIComputeSpend1'    => ['dec', false, 0, 1e15],
];

$KPI_COMPUTE = function (string $p): array {
    [$s, $e] = period_bounds($p);
    $end = "$e 23:59:59";
    $crit = (int) db_val("SELECT COUNT(*) FROM cto_security_tb1 WHERE Kind1 = 'Incident' AND Severity1 = 'Critical' AND Opened1 BETWEEN ? AND ?", ["$s 00:00:00", $end]);
    $mttr = db_one("SELECT COUNT(*) n, ROUND(AVG(TIMESTAMPDIFF(MINUTE, Opened1, Resolved1))) m FROM cto_security_tb1 WHERE Kind1 = 'Incident' AND Resolved1 BETWEEN ? AND ?", ["$s 00:00:00", $end]);
    $vulns = (int) db_val("SELECT COUNT(*) FROM cto_security_tb1 WHERE Kind1 = 'Vulnerability' AND Severity1 = 'Critical' AND Opened1 <= ? AND (Resolved1 IS NULL OR Resolved1 > ?) AND Status1 NOT IN ('Resolved','Closed')", [$end, $end]);
    $ctl = db_one("SELECT COUNT(*) n, SUM(Status1 = 'Pass') pass, SUM(Status1 = 'Pending') pend FROM cto_security_tb1 WHERE Kind1 = 'Control'");
    $n = (int) $ctl['n'];
    $pass = (int) $ctl['pass'];
    $status = $n && $pass === $n ? 'Compliant' : ((int) $ctl['pend'] > 0 ? 'In Progress' : 'Non-Compliant');
    $feat = db_one("SELECT COUNT(*) n, SUM(DATE(d.Completed1) <= d.Due1) ok FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1
                     WHERE p.Package1 IN ('P05','P06') AND d.Status1 = 'Completed' AND d.Completed1 BETWEEN ? AND ?", ["$s 00:00:00", $end]);
    // pre-fills for MANUAL values
    $mins = (int) db_val("SELECT COALESCE(SUM(TIMESTAMPDIFF(MINUTE, GREATEST(Opened1, ?), LEAST(COALESCE(Resolved1, NOW()), ?))), 0) FROM cto_security_tb1
                           WHERE Kind1 = 'Incident' AND Type1 = 'Outage' AND Severity1 IN ('Critical','High') AND Opened1 <= ? AND COALESCE(Resolved1, NOW()) >= ?", ["$s 00:00:00", $end, $end, "$s 00:00:00"]);
    $periodMin = (strtotime($end) - strtotime("$s 00:00:00") + 1) / 60;
    $cloud = db_val("SELECT COALESCE(SUM(Amount1), 0) FROM cfo_expenses_tb1 WHERE Period1 = ? AND Category1 IN ('Cloud & AI', 'Tools & Software')", [$p]);
    $ai = db_val("SELECT COALESCE(SUM(Amount1), 0) FROM cfo_expenses_tb1 WHERE Period1 = ? AND Category1 = 'Cloud & AI'", [$p]);
    $budget = db_val("SELECT COALESCE(SUM(Amount1), 0) FROM cfo_budget_tb1 WHERE Period1 = ? AND Category1 IN ('Cloud & AI', 'Tools & Software')", [$p]);
    $users = (int) db_val("SELECT COUNT(*) FROM users_tb1 WHERE Ustats1 = 'Active'");
    $prev = db_one('SELECT * FROM cto_tb1 WHERE Period1 < ? ORDER BY Period1 DESC, CTOid1 DESC LIMIT 1', [$p]);
    return [
        'values' => [
            'CriticalIncidents1' => $crit,
            'MTTRMinutes1' => (int) ($mttr['m'] ?? 0),
            'OpenCritVulns1' => $vulns,
            'AuditPassPct1' => $n ? number_format($pass * 100 / $n, 2, '.', '') : '0.00',
            'ComplianceStats1' => $status,
            'OnTimeFeaturePct1' => (int) $feat['n'] ? number_format((int) $feat['ok'] * 100 / (int) $feat['n'], 2, '.', '') : '0.00',
            'AvailabilityPct1' => number_format(max(0, 100 - $mins * 100 / $periodMin), 3, '.', ''),
            'SprintVelocity1' => $prev['SprintVelocity1'] ?? '',
            'TechDebtRatioPct1' => $prev['TechDebtRatioPct1'] ?? '',
            'CloudSpend1' => (string) $cloud,
            'CloudBudgetVarPct1' => (float) $budget > 0 ? number_format(((float) $cloud - (float) $budget) * 100 / (float) $budget, 2, '.', '') : '0.00',
            'CostPerUser1' => $users ? number_format((float) $cloud / $users, 4, '.', '') : '0.0000',
            'AIComputeSpend1' => (string) $ai,
        ],
        'details' => [
            'CriticalIncidents1' => 'S1 incidents opened in the period',
            'MTTRMinutes1' => ((int) $mttr['n']) . ' incidents resolved in the period',
            'OpenCritVulns1' => 'Critical vulnerabilities not fixed at period end',
            'AuditPassPct1' => "$pass of $n controls Pass",
            'ComplianceStats1' => 'All Pass = Compliant; any Pending = In Progress; else Non-Compliant',
            'OnTimeFeaturePct1' => ((int) $feat['ok']) . ' of ' . ((int) $feat['n']) . ' P05/P06 tasks completed by their due date',
            'AvailabilityPct1' => "Pre-filled: $mins minutes of S1/S2 outages (system down) in incidents; S3/S4 = degraded, not counted",
            'CloudSpend1' => 'Pre-filled from cfo_expenses_tb1 (Cloud & AI + Tools & Software)',
            'CostPerUser1' => "Cloud spend / $users active users",
        ],
    ];
};

require __DIR__ . '/../../shared/kpi_api.php';
