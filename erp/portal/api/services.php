<?php
// Client Portal - 07 // SERVICES: the client's active service packages (from their Signed contracts) and what each
// includes (cgo_services_tb1.Includes1, the Contract Pack service schedules), plus the other KAM packages they could add.
//  POST interest -> SERVICE_INTEREST task to CGO for the client's Account Manager (no price promise, no auto-order).
declare(strict_types=1);
const APP_SYSTEM = 'portal';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_portal.php';

/** Includes1 JSON -> {setup:[], monthly:[]} */
function includes(?string $j): array
{
    $d = json_decode((string) $j, true);
    return ['setup' => array_values(array_filter((array) ($d['setup'] ?? []), 'is_string')), 'monthly' => array_values(array_filter((array) ($d['monthly'] ?? []), 'is_string'))];
}

/** Date of the client's next monthly invoice (same rules as CFO monthly_plan), or null when no more are due. */
function next_monthly(array $r): ?string
{
    if ($r['Frequency1'] === BIWEEKLY) { // the first biweekly invoice that was not sent yet
        $sent = array_map(fn ($x) => (string) strrchr($x, '#'), array_column(db_all("SELECT l.Ref1 FROM cfo_invlines_tb1 l JOIN cfo_invoices_tb1 i ON i.INVid1 = l.INVid1 WHERE i.CTRid1 = ? AND i.Type1 = 'Biweekly' AND i.Status1 IN ('Sent','Partially Paid','Paid')", [$r['CTRid1']]), 'Ref1'));
        foreach (biweekly_slots($r, (string) ($r['End1'] ?: date('Y-m-d', strtotime('+2 months')))) as $s) {
            if (!in_array($s['setup'] ? "#s{$s['setup']}" : "#b{$s['half']}", $sent, true)) {
                return $s['day'];
            }
        }
        return null;
    }
    $step = ['Monthly' => 1, 'Quarterly' => 3][$r['Frequency1']] ?? 0;
    if (!$step || !$r['MonthlyStart1']) {
        return null;
    }
    $start = new DateTime(substr($r['MonthlyStart1'], 0, 7) . '-01');
    $now = new DateTime('first day of this month');
    $k = max(0, ((int) $now->format('Y') - (int) $start->format('Y')) * 12 + (int) $now->format('n') - (int) $start->format('n'));
    $k = (int) (ceil($k / $step) * $step);
    $sent = array_column(db_all("SELECT Period1 FROM cfo_invoices_tb1 WHERE CTRid1 = ? AND Type1 = 'Monthly' AND Status1 IN ('Sent','Partially Paid','Paid')", [$r['CTRid1']]), 'Period1');
    while (in_array((clone $start)->modify("+$k months")->format('Y-m'), $sent, true)) {
        $k += $step;
    }
    $date = $k === 0 ? (string) $r['MonthlyStart1'] : (clone $start)->modify("+$k months")->format('Y-m-d');
    return $r['End1'] && $r['End1'] < $date ? null : $date;
}

try {
    $a = action(['list'], ['interest']);
    $in = input();
    $c = portal_client();

    if ($a === 'interest') {
        $v = validate($in, ['SRVid1' => ['int', 1, null, true], 'Note1' => ['text', 500, false]]);
        $s = db_one('SELECT SRVid1, Code1, Name1 FROM cgo_services_tb1 WHERE SRVid1 = ? AND Active1 = 1 AND Code1 <> \'CUSTOM\'', [$v['SRVid1']]) ?? json_error('NOT FOUND', 404);
        $ref = 'cgo_clients_tb1:' . $c['CLIid1'];
        if (db_val("SELECT 1 FROM tasks_tb1 WHERE Type1 = 'SERVICE_INTEREST' AND Ref1 = ? AND Status1 = 'Open' AND Title1 LIKE ?", [$ref, '%' . $s['Code1'] . '%'])) {
            json_error('WE ALREADY HAVE YOUR REQUEST FOR THIS SERVICE // YOUR ACCOUNT MANAGER WILL CONTACT YOU', 409);
        }
        $tid = db_tx(fn () => task_create('SERVICE_INTEREST', 'cgo', $ref, "CLIENT INTERESTED // {$c['Code1']} {$c['Company1']} · {$s['Code1']} {$s['Name1']}", $c['AcctUid1'] ? (int) $c['AcctUid1'] : null, $c['AcctUid1'] ? null : 'ACCTMGR',
            add_business_days(date('Y-m-d H:i:s'), 2), null, "Sent from the client portal SERVICES tab by {$c['ContactName']}." . (empty($v['Note1']) ? '' : "\nClient note: {$v['Note1']}") . ((float) ($cb = sdt_balance((int) $c['CLIid1'])['referral']) > 0 ? "\nThis client has US\$$cb in Service Discount Tokens (SDT) to use on this service's setup invoice." : '') . "\nContact the client, then open a New deal (Type Upsell / Cross-sell) in CGO 02 if they want a proposal."));
        json_out(['TSKid1' => $tid, 'message' => 'THANK YOU // YOUR ACCOUNT MANAGER WILL CONTACT YOU ABOUT ' . strtoupper($s['Name1'])]);
    }

    $active = db_all("SELECT s.SRVid1, s.Code1, COALESCE(MAX(l.PkgName1), s.Name1) AS Name1, s.Division1, s.Includes1, MAX(l.Billing1 = 'Monthly') AS hasMonthly, SUM(IF(l.Billing1 = 'Monthly', l.Amount1, 0)) AS MonthlyFee,
                             SUM(IF(l.Billing1 = 'Monthly', l.Amount1, 0)) * IF(ct.Frequency1 = 'Quarterly', 3, IF(ct.Frequency1 = 'Biweekly', 0.5, 1)) AS InvoiceFee,
                             MAX(IF(l.Billing1 = 'Setup', l.Includes1, NULL)) AS ownSetup, MAX(IF(l.Billing1 = 'Monthly', l.Includes1, NULL)) AS ownMonthly, ct.CTRid1, ct.Frequency1, ct.MonthlyStart1, ct.BalanceDue1, ct.Setup1, ct.MRR1, ct.DownPct1, ct.Order1, v.Activation1, ct.No1 AS ContractNo, ct.Start1, ct.End1,
                             (SELECT p.Status1 FROM coo_projects_tb1 p WHERE p.CTRid1 = ct.CTRid1 AND p.Package1 = s.Code1 ORDER BY p.PRJid1 DESC LIMIT 1) AS ProjectStatus
                        FROM cgo_contracts_tb1 ct JOIN vw_contracts1 v ON v.CTRid1 = ct.CTRid1 JOIN cgo_prolines_tb1 l ON l.PROid1 = ct.PROid1 JOIN cgo_services_tb1 s ON s.SRVid1 = l.SRVid1
                       WHERE v.CLIid1 = ? AND ct.Status1 = 'Signed' AND l.Qty1 > 0
                       GROUP BY s.SRVid1, s.Code1, s.Name1, s.Division1, s.Includes1, ct.CTRid1, ct.No1, ct.Start1, ct.End1, ct.Frequency1, ct.MonthlyStart1, ct.BalanceDue1, ct.Setup1, ct.MRR1, ct.DownPct1, ct.Order1, v.Activation1 ORDER BY s.Code1", [$c['CLIid1']]);
    $have = array_map('intval', array_column($active, 'SRVid1'));
    foreach ($active as &$r) {
        $r['includes'] = $r['Code1'] === CUSTOM_PKG ? ['setup' => line_includes($r['ownSetup']), 'monthly' => line_includes($r['ownMonthly'])] : includes($r['Includes1']);
        $r['biweekly'] = $r['Frequency1'] === BIWEEKLY;
        $next = (int) $r['hasMonthly'] || $r['biweekly'] ? next_monthly($r) : null;
        $r['NextMonthly'] = $next;
        $r['nextState'] = !$next ? 'none' : ($next > date('Y-m-d') ? 'date' : ($r['Activation1'] === 'Approved' ? 'preparing' : 'activation'));
        unset($r['Includes1'], $r['ownSetup'], $r['ownMonthly'], $r['CTRid1'], $r['Activation1'], $r['MonthlyStart1'], $r['BalanceDue1'], $r['Setup1'], $r['MRR1'], $r['DownPct1'], $r['Order1']);
    }
    unset($r);
    $bal = sdt_balance((int) $c['CLIid1']); // Service Discount Tokens
    $others = [];
    foreach (db_all('SELECT SRVid1, Code1, Name1, Division1, Setup1, Monthly1, Includes1 FROM cgo_services_tb1 WHERE Active1 = 1 AND Code1 <> \'CUSTOM\' ORDER BY Code1') as $s) {
        if (in_array((int) $s['SRVid1'], $have, true)) {
            continue;
        }
        $s['includes'] = includes($s['Includes1']);
        unset($s['Includes1']);
        $s['asked'] = (bool) db_val("SELECT 1 FROM tasks_tb1 WHERE Type1 = 'SERVICE_INTEREST' AND Ref1 = ? AND Status1 = 'Open' AND Title1 LIKE ?", ['cgo_clients_tb1:' . $c['CLIid1'], '%' . $s['Code1'] . '%']);
        $s['setupAfter'] = (float) $bal['balance'] > 0 ? (string) db_val('SELECT GREATEST(0, CAST(? AS DECIMAL(18,2)) - CAST(? AS DECIMAL(18,2)))', [$s['Setup1'], (string) $bal['balance']]) : null;
        $others[] = $s;
    }
    // SERVICE DISCOUNT TOKENS: the lines show date, amount and status only, never who the new client is.
    json_out(['active' => $active, 'others' => $others, 'referral' => ['code' => $c['Code1'], 'number' => ltrim(substr((string) $c['Code1'], 3), '0'), 'pct' => cref_pct(), 'canRefer' => cref_can_refer($c), 'available' => $bal['balance'], 'used' => $bal['redeemed'],
        'rows' => db_all("SELECT COMdate1, Amount1, CASE WHEN Status1 = 'Paid' THEN 'Added' WHEN Status1 = 'Rejected' THEN 'Not approved' ELSE 'Being checked' END AS Status1 FROM cfo_commissions_tb1 WHERE RefCLIid1 = ? AND Type1 = ? ORDER BY COMid1 DESC", [$c['CLIid1'], CREF_TYPE])]]);
} catch (Throwable $e) {
    fail_server($e);
}
