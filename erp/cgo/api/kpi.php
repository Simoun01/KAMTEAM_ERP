<?php
// CGO Growth Desk - 06 // KPI CLOSE -> cgo_tb1 (B3 06). Every value is AUTO, computed here in SQL (DECIMAL).
// "Active at d" = contract Status1 in (Signed, Ended), Start1 <= d and (End1 IS NULL or End1 >= d).
declare(strict_types=1);
const APP_SYSTEM = 'cgo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cgo.php';

$KPI_TABLE = 'cgo_tb1';
$KPI_PK = 'CGOid1';
$KPI_DATE = 'CGOdate1';
$KPI_COLUMNS = [
    'NetNewRev1'        => ['dec', true],
    'PipelineRatio1'    => ['dec', true],
    'WinRatePct1'       => ['dec', true],
    'AvgDealCycleDays1' => ['int', true],
    'CAC1'              => ['dec', true],
    'LtvCacRatio1'      => ['dec', true],
    'CacPaybackMonths1' => ['int', true],
    'NRRPct1'           => ['dec', true],
    'GrossChurnPct1'    => ['dec', true],
    'ExpansionRev1'     => ['dec', true],
    'TopSegment1'       => ['str', true],
    'InboundPct1'       => ['dec', true],
    'OutboundPct1'      => ['dec', true],
];

/** SQL helper: a DECIMAL expression evaluated by MariaDB, returned as text (never float maths). */
function dsql(string $expr, array $p = []): string
{
    return (string) db_val("SELECT $expr", $p);
}

/** MRR of contracts active at $d (optionally only these clients). */
function mrr_active(string $d, ?array $clients = null): string
{
    $in = '';
    $p = [$d, $d];
    if ($clients !== null) {
        if (!$clients) {
            return '0.00';
        }
        $in = ' AND v.CLIid1 IN (' . implode(',', array_fill(0, count($clients), '?')) . ')';
        $p = array_merge($p, $clients);
    }
    return (string) db_val("SELECT COALESCE(SUM(v.MRR1), 0) FROM vw_contracts1 v WHERE v.Status1 IN ('Signed','Ended') AND v.Start1 <= ? AND (v.End1 IS NULL OR v.End1 >= ?)$in", $p);
}

$KPI_COMPUTE = function (string $p): array {
    [$s, $e] = period_bounds($p);
    // contracts signed in P whose client had no earlier signed contract (new clients)
    $newCtr = db_all("SELECT v.CTRid1, v.CLIid1, v.Total1, v.MRR1 FROM vw_contracts1 v WHERE v.Signed1 BETWEEN ? AND ? AND v.Status1 IN ('Signed','Ended')
                        AND NOT EXISTS (SELECT 1 FROM vw_contracts1 x WHERE x.CLIid1 = v.CLIid1 AND x.Signed1 IS NOT NULL AND x.Status1 IN ('Signed','Ended') AND (x.Signed1 < v.Signed1 OR (x.Signed1 = v.Signed1 AND x.CTRid1 < v.CTRid1)))", [$s, $e]);
    $net = (string) db_val("SELECT COALESCE(SUM(v.Total1), 0) FROM vw_contracts1 v WHERE v.Signed1 BETWEEN ? AND ? AND v.Status1 IN ('Signed','Ended')
                              AND NOT EXISTS (SELECT 1 FROM vw_contracts1 x WHERE x.CLIid1 = v.CLIid1 AND x.Signed1 IS NOT NULL AND x.Status1 IN ('Signed','Ended') AND (x.Signed1 < v.Signed1 OR (x.Signed1 = v.Signed1 AND x.CTRid1 < v.CTRid1)))", [$s, $e]);
    $newClients = count(array_unique(array_column($newCtr, 'CLIid1')));
    $ids = implode(',', array_map('intval', array_column($newCtr, 'CTRid1')));
    $avgMrr = $newCtr ? dsql("ROUND(COALESCE((SELECT SUM(MRR1) FROM cgo_contracts_tb1 WHERE CTRid1 IN ($ids)), 0) / ?, 2)", [count($newCtr)]) : '0.00';

    // pipeline ratio: open deals expected in the 3 months after P / those months' NetNewRev1 targets
    $ns = date('Y-m-01', strtotime("$s +1 month"));
    $ne = date('Y-m-t', strtotime("$s +3 months"));
    $pipe = (string) db_val("SELECT COALESCE(SUM(Value1), 0) FROM cgo_deals_tb1 WHERE Stage1 NOT IN ('Closed Won','Closed Lost') AND Expected1 BETWEEN ? AND ?", [$ns, $ne]);
    $tgtSum = '0';
    $tgtNote = [];
    for ($i = 1; $i <= 3; $i++) {
        $per = date('Y-m', strtotime("$s +$i month"));
        // the target in force for that month (latest set on or before it; before the first target: the first one set)
        $t = db_val("SELECT Target1 FROM targets_tb1 WHERE Pillar1 = 'cgo' AND Metric1 = 'NetNewRev1' ORDER BY (Period1 > ?), IF(Period1 <= ?, Period1, NULL) DESC, Period1, TGTid1 DESC LIMIT 1", [$per, $per]);
        $tgtSum = dsql('CAST(? AS DECIMAL(18,2)) + CAST(? AS DECIMAL(18,2))', [$tgtSum, $t ?? '0']);
        $tgtNote[] = "$per " . ($t ?? 'none');
    }
    $ratio = (float) $tgtSum > 0 ? dsql('ROUND(CAST(? AS DECIMAL(18,2)) / CAST(? AS DECIMAL(18,2)), 2)', [$pipe, $tgtSum]) : '0.00';

    $wl = db_one("SELECT SUM(Stage1 = 'Closed Won') AS won, SUM(Stage1 = 'Closed Lost') AS lost, AVG(IF(Stage1 = 'Closed Won', DATEDIFF(Closed1, DATE(DEALdate1)), NULL)) AS cycle
                    FROM cgo_deals_tb1 WHERE Closed1 BETWEEN ? AND ?", [$s, $e]);
    $won = (int) $wl['won'];
    $lost = (int) $wl['lost'];
    $win = $won + $lost ? dsql('ROUND(? * 100 / ?, 2)', [$won, $won + $lost]) : '0.00';

    $sm = (string) db_val("SELECT COALESCE(SUM(Amount1), 0) FROM cfo_expenses_tb1 WHERE Category1 = 'Sales & Marketing' AND Period1 = ? AND Status1 <> 'Void'", [$p]);
    $cac = $newClients ? dsql('ROUND(CAST(? AS DECIMAL(18,2)) / ?, 2)', [$sm, $newClients]) : '0.00';

    $gmRow = db_one('SELECT Period1, GrossMarginPct1 FROM cfo_tb1 WHERE Period1 <= ? ORDER BY Period1 DESC, CFOid1 DESC LIMIT 1', [$p]);
    $gm = (string) ($gmRow['GrossMarginPct1'] ?? '0');

    // gross churn: MRR of contracts ended Churned in P / MRR active at P start
    $churnMrr = (string) db_val("SELECT COALESCE(SUM(MRR1), 0) FROM vw_contracts1 WHERE Status1 = 'Ended' AND EndReason1 = 'Churned' AND End1 BETWEEN ? AND ?", [$s, $e]);
    $startMrr = mrr_active($s);
    $churn = (float) $startMrr > 0 ? dsql('ROUND(CAST(? AS DECIMAL(18,2)) * 100 / CAST(? AS DECIMAL(18,2)), 2)', [$churnMrr, $startMrr]) : '0.00';
    $life = (float) $churn > 0 ? dsql('LEAST(60, ROUND(100 / CAST(? AS DECIMAL(9,2)), 2))', [$churn]) : '60';
    $monthlyGp = dsql('ROUND(CAST(? AS DECIMAL(18,2)) * CAST(? AS DECIMAL(9,2)) / 100, 2)', [$avgMrr, $gm]);
    $ltv = dsql('ROUND(CAST(? AS DECIMAL(18,2)) * CAST(? AS DECIMAL(9,2)), 2)', [$monthlyGp, $life]);
    $ltvCac = (float) $cac > 0 ? dsql('ROUND(CAST(? AS DECIMAL(18,2)) / CAST(? AS DECIMAL(18,2)), 2)', [$ltv, $cac]) : '0.00';
    $payback = (float) $monthlyGp > 0 ? (int) round((float) dsql('CAST(? AS DECIMAL(18,2)) / CAST(? AS DECIMAL(18,2))', [$cac, $monthlyGp])) : 0;

    // NRR: clients active 12 months before P end; their MRR at P end / their MRR then
    $then = date('Y-m-d', strtotime("$e -12 months"));
    $cohort = array_map('intval', array_column(db_all("SELECT DISTINCT CLIid1 FROM vw_contracts1 WHERE Status1 IN ('Signed','Ended') AND Start1 <= ? AND (End1 IS NULL OR End1 >= ?)", [$then, $then]), 'CLIid1'));
    $mrrThen = mrr_active($then, $cohort);
    $mrrNow = mrr_active($e, $cohort);
    $nrr = (float) $mrrThen > 0 ? dsql('ROUND(CAST(? AS DECIMAL(18,2)) * 100 / CAST(? AS DECIMAL(18,2)), 2)', [$mrrNow, $mrrThen]) : '0.00';

    $exp = (string) db_val("SELECT COALESCE(SUM(Value1), 0) FROM cgo_deals_tb1 WHERE Type1 = 'Expansion' AND Stage1 = 'Closed Won' AND Closed1 BETWEEN ? AND ?", [$s, $e]);
    $seg = db_one("SELECT c.Industry1, SUM(d.Value1) AS v FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE d.Stage1 = 'Closed Won' AND d.Closed1 BETWEEN ? AND ? GROUP BY c.Industry1 ORDER BY v DESC LIMIT 1", [$s, $e]);
    $ib = "'" . implode("','", INBOUND) . "'";
    $ob = "'" . implode("','", OUTBOUND) . "'";
    $mix = db_one("SELECT COALESCE(SUM(Value1), 0) AS total, COALESCE(SUM(IF(Source1 IN ($ib), Value1, 0)), 0) AS inb, COALESCE(SUM(IF(Source1 IN ($ob), Value1, 0)), 0) AS outb
                     FROM cgo_deals_tb1 WHERE Stage1 = 'Closed Won' AND Closed1 BETWEEN ? AND ?", [$s, $e]);
    $share = fn ($x) => (float) $mix['total'] > 0 ? dsql('ROUND(CAST(? AS DECIMAL(18,2)) * 100 / CAST(? AS DECIMAL(18,2)), 2)', [$x, $mix['total']]) : '0.00';

    return [
        'values' => [
            'NetNewRev1' => $net,
            'PipelineRatio1' => $ratio,
            'WinRatePct1' => $win,
            'AvgDealCycleDays1' => (int) round((float) ($wl['cycle'] ?? 0)),
            'CAC1' => $cac,
            'LtvCacRatio1' => $ltvCac,
            'CacPaybackMonths1' => $payback,
            'NRRPct1' => $nrr,
            'GrossChurnPct1' => $churn,
            'ExpansionRev1' => $exp,
            'TopSegment1' => $seg['Industry1'] ?? 'None',
            'InboundPct1' => $share($mix['inb']),
            'OutboundPct1' => $share($mix['outb']),
        ],
        'details' => [
            'NetNewRev1' => count($newCtr) . " first contracts of new clients signed in $p (SUM Total1)",
            'PipelineRatio1' => "Open deals expected $ns to $ne: $pipe / NetNewRev1 targets " . implode(', ', $tgtNote),
            'WinRatePct1' => "$won won / " . ($won + $lost) . " closed in $p",
            'AvgDealCycleDays1' => 'Created to Closed Won, deals won in the period',
            'CAC1' => "Sales & Marketing expenses $sm / $newClients new clients",
            'LtvCacRatio1' => "Avg new-client MRR $avgMrr x gross margin $gm% (" . ($gmRow['Period1'] ?? 'none') . ") x lifetime $life months (100 / churn, cap 60) = $ltv / CAC",
            'CacPaybackMonths1' => "CAC / monthly gross profit per new client ($monthlyGp)",
            'NRRPct1' => count($cohort) . " clients active on $then: MRR $mrrNow now / $mrrThen then",
            'GrossChurnPct1' => "Churned MRR $churnMrr / MRR active on $s ($startMrr)",
            'ExpansionRev1' => 'Expansion deals Closed Won in the period (SUM Value1)',
            'TopSegment1' => $seg ? "Highest won value: {$seg['v']}" : 'No wins in the period',
            'InboundPct1' => 'Won value from ' . implode(', ', INBOUND),
            'OutboundPct1' => 'Won value from ' . implode(', ', OUTBOUND),
        ],
    ];
};

require __DIR__ . '/../../shared/kpi_api.php';
