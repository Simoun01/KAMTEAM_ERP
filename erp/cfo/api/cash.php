<?php
// CFO Finance Desk - 06 // CASH, BUDGET & MARGIN (Finance Manager; Accountant for bank balances; CFO locks periods).
//  Bank balances (latest row per account = current cash; never full account numbers).
//  13-week cash view: opening cash + open invoices by due date x collection % + contracted setup balances and monthly
//  fees not yet invoiced - unpaid expenses - payroll. 12-month rolling forecast (Best / Base / Worst).
//  Budget vs actual by category (+-5% Green, +-10% Amber, otherwise Red).
//  Margin per client and per package = invoice revenue - approved hours x cfo_rates_tb1.HourlyCost1 of the worker's
//  division (the CEO's margin view; salaries are never exposed).
//  LOCK PERIOD (CFO) blocks changes dated in locked periods. Remaining collected funds are before expenses: not profit.
declare(strict_types=1);
const APP_SYSTEM = 'cfo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cfo.php';

$user = require_login();

function week_start(string $d): string
{
    return date('Y-m-d', strtotime($d . ' -' . ((int) date('N', strtotime($d)) - 1) . ' days'));
}

/** 13-week cash view from today's Monday. */
function cash13(): array
{
    $today = date('Y-m-d');
    $start = week_start($today);
    $coll = pct_setting('cfo.collection_pct', '92');
    $open = cash_on_hand($today);
    $weeks = [];
    for ($k = 0; $k < 13; $k++) {
        $from = date('Y-m-d', strtotime("$start +" . (7 * $k) . ' days'));
        $weeks[] = ['from' => $from, 'to' => date('Y-m-d', strtotime("$from +6 days")), 'invoices' => '0.00', 'setup' => '0.00', 'monthly' => '0.00', 'expenses' => '0.00', 'payroll' => '0.00', 'items' => []];
    }
    $idx = function (string $d) use ($weeks): ?int {
        if ($d < $weeks[0]['from']) {
            return 0; // overdue: expected this week
        }
        foreach ($weeks as $k => $w) {
            if ($d <= $w['to']) {
                return $k;
            }
        }
        return null;
    };
    // open invoices (balance x collection %)
    foreach (db_all("SELECT i.No1, i.Due1, i.Balance1, v.Company1 FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 WHERE i.Status1 IN ('Approved','Sent','Partially Paid') AND i.Balance1 > 0") as $r) {
        if (($k = $idx($r['Due1'])) !== null) {
            $weeks[$k]['invoices'] = dadd($weeks[$k]['invoices'], dpct((string) $r['Balance1'], $coll));
        }
    }
    // contracted setup balances not yet invoiced
    foreach (db_all("SELECT v.CTRid1, v.Setup1, v.DownPct1, v.BalanceDue1 FROM vw_contracts1 v WHERE v.Status1 = 'Signed' AND v.BalanceDue1 IS NOT NULL AND v.Setup1 > 0 AND v.DownPct1 > 0
                       AND NOT EXISTS (SELECT 1 FROM cfo_invoices_tb1 i WHERE i.CTRid1 = v.CTRid1 AND i.Type1 = 'Setup Balance' AND i.Status1 <> 'Void')") as $r) {
        if (($k = $idx($r['BalanceDue1'])) !== null) {
            $weeks[$k]['setup'] = dadd($weeks[$k]['setup'], dpct(dsub((string) $r['Setup1'], deposit_of($r)), $coll));
        }
    }
    // monthly fees not yet invoiced: issued on the 1st, due after Terms1 days
    $last = $weeks[12]['to'];
    foreach (db_all("SELECT v.CTRid1, v.MRR1, v.MonthlyStart1, v.End1, v.Terms1 FROM vw_contracts1 v WHERE v.Status1 = 'Signed' AND v.MRR1 > 0 AND v.MonthlyStart1 IS NOT NULL AND v.Frequency1 = 'Monthly'") as $c) {
        for ($m = date('Y-m', strtotime($today)); $m <= substr($last, 0, 7); $m = date('Y-m', strtotime("$m-01 +1 month"))) {
            $issue = max("$m-01", (string) $c['MonthlyStart1']);
            if (substr($issue, 0, 7) !== $m || ($c['End1'] && $issue > $c['End1'])) {
                continue;
            }
            if (db_val("SELECT 1 FROM cfo_invoices_tb1 WHERE CTRid1 = ? AND Type1 = 'Monthly' AND Period1 = ? AND Status1 <> 'Void' LIMIT 1", [$c['CTRid1'], $m])) {
                continue;
            }
            $due = date('Y-m-d', strtotime("$issue +" . (int) $c['Terms1'] . ' days'));
            if ($due >= $today && ($k = $idx($due)) !== null) {
                $weeks[$k]['monthly'] = dadd($weeks[$k]['monthly'], dpct((string) $c['MRR1'], $coll));
            }
        }
    }
    // biweekly invoices not made yet: due Terms1 days after their day
    foreach (biweekly_contracts("v.Status1 = 'Signed'") as $c) {
        foreach (biweekly_invoices($c, date('Y-m-d', strtotime("$today -" . (int) $c['Terms1'] . ' days')), $last) as $b) {
            $k = $idx(date('Y-m-d', strtotime("{$b['day']} +" . (int) $c['Terms1'] . ' days')));
            foreach ($k === null ? [] : $b['lines'] as $l) {
                $in = $l['Source1'] === 'Setup' ? 'setup' : 'monthly';
                $weeks[$k][$in] = $l['billed'] ? $weeks[$k][$in] : dadd($weeks[$k][$in], dpct($l['Amount1'], $coll));
            }
        }
    }
    // unpaid expenses (payroll rows included as payroll)
    foreach (db_all("SELECT Category1, Amount1, COALESCE(Due1, CURDATE()) AS Due1 FROM cfo_expenses_tb1 WHERE Status1 IN ('Unpaid','Scheduled')") as $e) {
        if (($k = $idx($e['Due1'])) !== null) {
            $key = str_ends_with($e['Category1'], 'Payroll') ? 'payroll' : 'expenses';
            $weeks[$k][$key] = dadd($weeks[$k][$key], (string) $e['Amount1']);
        }
    }
    // future payroll: average of the last 3 authorized months, paid at each month end not yet prepared
    $avgPayroll = dsql("SELECT COALESCE(ROUND(SUM(Amount1) / GREATEST(COUNT(DISTINCT Period1), 1), 2), 0) FROM cfo_expenses_tb1 WHERE Category1 IN ('Delivery Payroll','Admin Payroll') AND Status1 = 'Paid'
                          AND Period1 IN (SELECT * FROM (SELECT DISTINCT Period1 FROM cfo_expenses_tb1 WHERE Category1 IN ('Delivery Payroll','Admin Payroll') AND Status1 = 'Paid' ORDER BY Period1 DESC LIMIT 3) x)");
    for ($m = date('Y-m', strtotime($today)); $m <= substr($last, 0, 7); $m = date('Y-m', strtotime("$m-01 +1 month"))) {
        $end = date('Y-m-t', strtotime("$m-01"));
        $prepared = db_val("SELECT 1 FROM cfo_expenses_tb1 WHERE Category1 IN ('Delivery Payroll','Admin Payroll') AND Period1 = ? LIMIT 1", [$m]);
        if (!$prepared && ($k = $idx($end)) !== null) {
            $weeks[$k]['payroll'] = dadd($weeks[$k]['payroll'], $avgPayroll);
        }
    }
    $bal = $open;
    foreach ($weeks as &$w) {
        unset($w['items']);
        $w['opening'] = $bal;
        $w['inflow'] = dadd(dadd($w['invoices'], $w['setup']), $w['monthly']);
        $w['outflow'] = dadd($w['expenses'], $w['payroll']);
        $bal = dsub(dadd($bal, $w['inflow']), $w['outflow']);
        $w['closing'] = $bal;
        $w['low'] = dcmp($bal, '0') < 0;
    }
    unset($w);
    return ['today' => $today, 'opening' => $open, 'collectionPct' => $coll, 'avgPayroll' => $avgPayroll, 'weeks' => $weeks, 'closing' => $bal];
}

function margin(string $from, string $to): array
{
    // revenue: non-void invoices issued in the window
    $rev = db_all("SELECT v.CLIid1, v.Company1, l.SRVid1, s.Code1 AS Package, s.Name1 AS PackageName, SUM(l.Amount1) AS revenue
                     FROM cfo_invlines_tb1 l JOIN cfo_invoices_tb1 i ON i.INVid1 = l.INVid1 JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 LEFT JOIN cgo_services_tb1 s ON s.SRVid1 = l.SRVid1
                    WHERE i.Status1 <> 'Void' AND i.Issue1 BETWEEN ? AND ? GROUP BY v.CLIid1, v.Company1, l.SRVid1, s.Code1, s.Name1", [$from, $to]);
    // cost: approved hours x the division's hourly cost effective on the work date
    $cost = db_all("SELECT v.CLIid1, p.Package1 AS Package, SUM(t.Hours1) AS hours,
                           SUM(ROUND(t.Hours1 * COALESCE((SELECT r.HourlyCost1 FROM cfo_rates_tb1 r WHERE r.Division1 = e.Division1 AND r.Effective1 <= t.Work1 ORDER BY r.Effective1 DESC LIMIT 1), 0), 2)) AS cost,
                           SUM(e.Division1 IS NULL OR NOT EXISTS (SELECT 1 FROM cfo_rates_tb1 r WHERE r.Division1 = e.Division1 AND r.Effective1 <= t.Work1)) AS unrated
                      FROM coo_timesheets_tb1 t JOIN coo_projects_tb1 p ON p.PRJid1 = t.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1
                      LEFT JOIN chro_employees_tb1 e ON e.AccountUid1 = t.Uid1
                     WHERE t.Status1 = 'Approved' AND t.Work1 BETWEEN ? AND ? GROUP BY v.CLIid1, p.Package1", [$from, $to]);
    $by = fn (array $rows, string $key) => array_reduce($rows, function ($acc, $r) use ($key) { $acc[$r[$key] ?? '—'][] = $r; return $acc; }, []);
    $clients = [];
    foreach ($by($rev, 'CLIid1') as $cli => $rows) {
        $clients[$cli] = ['CLIid1' => $cli, 'Company1' => $rows[0]['Company1'], 'revenue' => array_reduce($rows, fn ($s, $r) => dadd($s, (string) $r['revenue']), '0.00'), 'cost' => '0.00', 'hours' => '0.00', 'unrated' => 0];
    }
    $packages = [];
    foreach ($rev as $r) {
        $k = $r['Package'] ?? 'OTHER';
        $packages[$k] ??= ['Package' => $k, 'PackageName' => $r['PackageName'] ?? 'Other lines', 'revenue' => '0.00', 'cost' => '0.00', 'hours' => '0.00', 'unrated' => 0];
        $packages[$k]['revenue'] = dadd($packages[$k]['revenue'], (string) $r['revenue']);
    }
    foreach ($cost as $c) {
        $cli = $c['CLIid1'];
        $clients[$cli] ??= ['CLIid1' => $cli, 'Company1' => db_val('SELECT Company1 FROM cgo_clients_tb1 WHERE CLIid1 = ?', [$cli]), 'revenue' => '0.00', 'cost' => '0.00', 'hours' => '0.00', 'unrated' => 0];
        $clients[$cli]['cost'] = dadd($clients[$cli]['cost'], (string) $c['cost']);
        $clients[$cli]['hours'] = dadd($clients[$cli]['hours'], (string) $c['hours']);
        $clients[$cli]['unrated'] += (int) $c['unrated'];
        $k = $c['Package'];
        $packages[$k] ??= ['Package' => $k, 'PackageName' => db_val('SELECT Name1 FROM cgo_services_tb1 WHERE Code1 = ?', [$k]), 'revenue' => '0.00', 'cost' => '0.00', 'hours' => '0.00', 'unrated' => 0];
        $packages[$k]['cost'] = dadd($packages[$k]['cost'], (string) $c['cost']);
        $packages[$k]['hours'] = dadd($packages[$k]['hours'], (string) $c['hours']);
        $packages[$k]['unrated'] += (int) $c['unrated'];
    }
    $fin = function (array $x): array {
        $x['margin'] = dsub($x['revenue'], $x['cost']);
        $x['marginPct'] = dcmp($x['revenue'], '0') > 0 ? d2('CAST(? AS DECIMAL(18,2)) / CAST(? AS DECIMAL(18,2)) * 100', [$x['margin'], $x['revenue']]) : null;
        $x['rag'] = $x['marginPct'] === null ? 'A' : (dcmp($x['marginPct'], '40') >= 0 ? 'G' : (dcmp($x['marginPct'], '20') >= 0 ? 'A' : 'R'));
        return $x;
    };
    $clients = array_map($fin, array_values($clients));
    $packages = array_map($fin, array_values($packages));
    usort($clients, fn ($a, $b) => dcmp($a['margin'], $b['margin']));
    usort($packages, fn ($a, $b) => strcmp((string) $a['Package'], (string) $b['Package']));
    return ['from' => $from, 'to' => $to, 'clients' => $clients, 'packages' => $packages];
}

try {
    $a = action(['bank', 'cash13', 'forecast', 'budget', 'margin', 'rates', 'lock_status'],
        ['bank_add', 'budget_set', 'rate_add', 'forecast_set', 'lock']);
    $in = input();

    switch ($a) {
        case 'bank':
            require_any(['cfo.forecast.view', 'cfo.bank.manage']);
            $latest = db_all('SELECT b.Account1, b.AsOf1, b.Balance1 FROM cfo_bank_tb1 b WHERE b.AsOf1 = (SELECT MAX(x.AsOf1) FROM cfo_bank_tb1 x WHERE x.Account1 = b.Account1) ORDER BY b.Account1');
            $hist = db_all('SELECT AsOf1, SUM(Balance1) AS Balance1 FROM cfo_bank_tb1 b WHERE AsOf1 >= DATE_SUB(CURDATE(), INTERVAL 26 WEEK) GROUP BY AsOf1 ORDER BY AsOf1');
            json_out(['accounts' => $latest, 'cash' => cash_on_hand(date('Y-m-d')), 'history' => $hist,
                'rows' => db_all('SELECT b.*, u.Unamefull1 AS RecordedBy FROM cfo_bank_tb1 b JOIN users_tb1 u ON u.Uid1 = b.Uid1 ORDER BY b.AsOf1 DESC, b.Account1 LIMIT 60'), 'stale' => (bool) db_val('SELECT MAX(AsOf1) < DATE_SUB(CURDATE(), INTERVAL 8 DAY) FROM cfo_bank_tb1')]);

        case 'cash13':
            require_any(['cfo.forecast.view', 'cfo.bank.manage']);
            json_out(cash13());

        case 'forecast':
            require_perm('cfo.forecast.view');
            $f = forecast12(date('Y-m-d'));
            $f['expenseRunRate'] = dsql("SELECT COALESCE(ROUND(SUM(Amount1) / 3, 2), 0) FROM cfo_expenses_tb1 WHERE Period1 IN (SELECT * FROM (SELECT DISTINCT Period1 FROM cfo_expenses_tb1 WHERE Period1 < DATE_FORMAT(CURDATE(), '%Y-%m') ORDER BY Period1 DESC LIMIT 3) x)");
            $f['canEdit'] = can('cfo.forecast.manage');
            $f['note'] = NO_PROFIT_LABEL;
            json_out($f);

        case 'budget':
            require_any(['cfo.expenses.view', 'cfo.budget.manage']);
            $per = (string) q('period', date('Y-m'));
            period_bounds($per);
            $rows = [];
            $tb = '0.00';
            $ta = '0.00';
            foreach (EXP_CATEGORIES as $cat) {
                $b = (string) (db_val('SELECT Amount1 FROM cfo_budget_tb1 WHERE Period1 = ? AND Category1 = ?', [$per, $cat]) ?? '0.00');
                $act = dsql('SELECT COALESCE(SUM(Amount1), 0) FROM cfo_expenses_tb1 WHERE Period1 = ? AND Category1 = ?', [$per, $cat]);
                $var = dcmp($b, '0') > 0 ? d2('(CAST(? AS DECIMAL(18,2)) - CAST(? AS DECIMAL(18,2))) / CAST(? AS DECIMAL(18,2)) * 100', [$act, $b, $b]) : null;
                if (dcmp($b, '0') === 0 && dcmp($act, '0') === 0) {
                    continue;
                }
                $rows[] = ['Category1' => $cat, 'budget' => $b, 'actual' => $act, 'variance' => dsub($act, $b), 'variancePct' => $var, 'rag' => $var === null ? 'R' : rag_var($var)];
                $tb = dadd($tb, $b);
                $ta = dadd($ta, $act);
            }
            $tv = dcmp($tb, '0') > 0 ? d2('(CAST(? AS DECIMAL(18,2)) - CAST(? AS DECIMAL(18,2))) / CAST(? AS DECIMAL(18,2)) * 100', [$ta, $tb, $tb]) : null;
            json_out(['period' => $per, 'rows' => $rows, 'total' => ['budget' => $tb, 'actual' => $ta, 'variancePct' => $tv, 'rag' => rag_var($tv)], 'locked' => is_locked($per), 'canEdit' => can('cfo.budget.manage')]);

        case 'margin':
            require_perm('cfo.margin.view');
            $from = (string) q('from', date('Y-m-01', strtotime('-5 months')));
            $to = (string) q('to', date('Y-m-d'));
            foreach ([$from, $to] as $d) {
                if (!is_iso_date($d)) {
                    json_error('FROM / TO MUST BE DATES', 422);
                }
            }
            json_out(margin($from, $to) + ['note' => 'Margin = invoice revenue - approved hours x division hourly cost (cfo_rates_tb1). Salaries are never shown.']);

        case 'rates':
            require_any(['cfo.margin.view', 'cfo.budget.manage']);
            json_out(db_all('SELECT r.*, u.Unamefull1 AS SetBy FROM cfo_rates_tb1 r JOIN users_tb1 u ON u.Uid1 = r.Uid1 ORDER BY r.Division1, r.Effective1 DESC'));

        case 'lock_status':
            require_perm('cfo.approvals.view');
            json_out(['lockedThrough' => locked_through(), 'canLock' => can('cfo.period.lock'),
                'drafts' => db_all("SELECT Period1, COUNT(*) AS n FROM cfo_invoices_tb1 WHERE Status1 = 'Draft' GROUP BY Period1 ORDER BY Period1")]);

        case 'bank_add':
            require_perm('cfo.bank.manage');
            $v = validate($in, ['Account1' => ['str', 100, true], 'AsOf1' => ['date', true], 'Balance1' => ['money', true]]);
            if (preg_match_all('/\d/', $v['Account1']) > 6) {
                json_error('ACCOUNT1: NEVER STORE THE FULL ACCOUNT NUMBER // USE THE BANK NAME AND ****LAST 4', 422);
            }
            if ($v['AsOf1'] > date('Y-m-d')) {
                json_error('AS-OF DATE IS IN THE FUTURE', 422);
            }
            guard_period($v['AsOf1'], 'A BANK BALANCE');
            if (db_val('SELECT 1 FROM cfo_bank_tb1 WHERE Account1 = ? AND AsOf1 = ?', [$v['Account1'], $v['AsOf1']])) {
                json_error('A BALANCE FOR THIS ACCOUNT AND DATE EXISTS // RECORD A NEW DATE TO CORRECT IT', 409);
            }
            $v['Uid1'] = me_id();
            $id = db_insert('cfo_bank_tb1', $v);
            audit('CREATE', "cfo_bank_tb1:$id", null, $v);
            json_out(['BNKid1' => $id, 'message' => 'BANK BALANCE RECORDED']);

        case 'budget_set':
            require_perm('cfo.budget.manage');
            $v = validate($in, ['Period1' => ['str', 7, true], 'Category1' => ['enum', EXP_CATEGORIES, true], 'Amount1' => ['money', true]]);
            period_bounds($v['Period1']);
            guard_period($v['Period1'], 'THE BUDGET');
            if (dcmp($v['Amount1'], '0') < 0) {
                json_error('A BUDGET CANNOT BE NEGATIVE', 422);
            }
            $old = db_one('SELECT * FROM cfo_budget_tb1 WHERE Period1 = ? AND Category1 = ?', [$v['Period1'], $v['Category1']]);
            if ($old) {
                db_update('cfo_budget_tb1', 'BUDid1', (int) $old['BUDid1'], ['Amount1' => $v['Amount1']]);
                audit('UPDATE', 'cfo_budget_tb1:' . $old['BUDid1'], ['Amount1' => $old['Amount1']], ['Amount1' => $v['Amount1']]);
            } else {
                $id = db_insert('cfo_budget_tb1', $v + ['Uid1' => me_id()]);
                audit('CREATE', "cfo_budget_tb1:$id", null, $v);
            }
            json_out(['message' => 'BUDGET SAVED']);

        case 'rate_add':
            require_perm('cfo.budget.manage');
            $v = validate($in, ['Division1' => ['enum', DIVISIONS, true], 'HourlyCost1' => ['money', true], 'Effective1' => ['date', true]]);
            if (db_val('SELECT 1 FROM cfo_rates_tb1 WHERE Division1 = ? AND Effective1 = ?', [$v['Division1'], $v['Effective1']])) {
                json_error('A RATE FOR THIS DIVISION AND DATE EXISTS // USE A NEW EFFECTIVE DATE', 409);
            }
            $id = db_insert('cfo_rates_tb1', $v + ['Uid1' => me_id()]);
            audit('CREATE', "cfo_rates_tb1:$id", null, $v);
            json_out(['RATid1' => $id, 'message' => 'RATE ADDED (BLENDED COST, NO SALARIES)']);

        case 'forecast_set':
            require_perm('cfo.forecast.manage');
            $out = [];
            foreach (['Best', 'Base', 'Worst'] as $k) {
                $g = (string) ($in[$k]['growthPct'] ?? '');
                $c = (string) ($in[$k]['collectionPct'] ?? '');
                if (!preg_match('/^-?\d{1,2}(\.\d{1,2})?$/', $g) || !preg_match('/^\d{1,3}(\.\d{1,2})?$/', $c) || (float) $c > 100) {
                    json_error("$k: GROWTH % (-99..99) AND COLLECTION % (0..100) ARE REQUIRED", 422);
                }
                $out[$k] = ['growthPct' => $g, 'collectionPct' => $c];
            }
            setting_set('cfo.forecast', json_encode($out)); // audited by setting_set
            json_out(['message' => 'FORECAST ASSUMPTIONS SAVED']);

        case 'lock':
            require_perm('cfo.period.lock');
            $per = validate($in, ['Period1' => ['str', 7, true]])['Period1'];
            period_bounds($per);
            if ($per >= date('Y-m')) {
                json_error('ONLY A FINISHED MONTH CAN BE LOCKED', 409);
            }
            $cur = locked_through();
            if ($cur !== '' && $per <= $cur) {
                json_error("ALREADY LOCKED THROUGH $cur // PERIODS ARE NEVER UNLOCKED", 409);
            }
            if ($n = (int) db_val("SELECT COUNT(*) FROM cfo_invoices_tb1 WHERE Status1 = 'Draft' AND Issue1 <= ?", [date('Y-m-t', strtotime("$per-01"))])) {
                json_error("$n DRAFT INVOICE(S) DATED IN OR BEFORE $per // APPROVE OR VOID THEM FIRST", 409);
            }
            setting_set('cfo.locked_through', $per);
            audit('LOCK', "period:$per", ['cfo.locked_through' => $cur], ['cfo.locked_through' => $per]);
            json_out(['message' => "LOCKED THROUGH $per"]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
