<?php
// CFO Finance Desk - 00 // OVERVIEW. DAILY: payments received, deposits awaiting verification, collections due and
// promises due. WEEKLY (printable): AR aging trend, cash position, open approvals, the week's billing and payables.
// MONTHLY: the four reports (Cash & Runway / P&L Variance / Working Capital & Collections / Rolling 12-Month Forecast)
// and exceptions. WORKLIST: the MY QUEUE work lists. All money is DECIMAL from SQL; nothing here is labelled profit.
declare(strict_types=1);
const APP_SYSTEM = 'cfo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cfo.php';
require_once __DIR__ . '/_kpi.php';

$user = require_login();

/** Open invoices (alias i, view v) in my scope with extra conditions. */
function open_invoices(string $extra, array $params, string $tail = 'ORDER BY i.Due1 LIMIT 100'): array
{
    [$sw, $sp] = inv_scope('v');
    return db_all("SELECT i.INVid1, i.No1, i.Type1, i.Status1, i.Issue1, i.Due1, i.Total1, i.Paid1, i.Balance1, v.CTRid1, v.No1 AS ContractNo, v.Company1, DATEDIFF(CURDATE(), i.Due1) AS daysLate
                     FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1
                    WHERE i.Status1 IN ('Approved','Sent','Partially Paid') AND i.Balance1 > 0 AND $sw AND $extra $tail", array_merge($sp, $params));
}

/** Payments received between two dates (scoped). */
function payments_between(string $from, string $to): array
{
    [$sw, $sp] = inv_scope('v');
    return db_all("SELECT p.PAYid1, p.Paid1, p.Amount1, p.Method1, p.Reference1, i.INVid1, i.No1, i.Type1, v.Company1, u.Unamefull1 AS RecordedBy
                     FROM cfo_payments_tb1 p JOIN cfo_invoices_tb1 i ON i.INVid1 = p.INVid1 JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 JOIN users_tb1 u ON u.Uid1 = p.Uid1
                    WHERE p.Paid1 BETWEEN ? AND ? AND $sw ORDER BY p.Paid1 DESC, p.PAYid1 DESC LIMIT 200", array_merge([$from, $to], $sp));
}

/** Open CFO approval tasks with their age. */
function open_approvals(): array
{
    return db_all("SELECT t.TSKid1, t.Type1, t.Title1, t.Ref1, t.Due1, t.Level1, DATEDIFF(CURDATE(), DATE(t.TSKdate1)) AS ageDays, (t.Due1 IS NOT NULL AND t.Due1 < CURDATE()) AS overdue
                     FROM tasks_tb1 t WHERE t.ToSys1 = 'cfo' AND t.Status1 = 'Open' AND t.Type1 IN ('" . implode("','", CFO_TASK_TYPES) . "') ORDER BY t.Due1 IS NULL, t.Due1, t.TSKid1");
}

/** Signed contracts whose activation is not approved yet. */
function waiting_activation(int $minDays = 0): array
{
    [$sw, $sp] = inv_scope('v');
    return db_all("SELECT v.CTRid1, v.No1, v.Company1, v.Signed1, DATEDIFF(CURDATE(), v.Signed1) AS days, v.Activation1 FROM vw_contracts1 v
                    WHERE v.Status1 = 'Signed' AND COALESCE(v.Activation1, '') <> 'Approved' AND DATEDIFF(CURDATE(), v.Signed1) >= ? AND $sw ORDER BY v.Signed1", array_merge([$minDays], $sp));
}

try {
    $a = action(['daily', 'weekly', 'monthly', 'worklist'], []);
    require_any(['cfo.billing.view', 'cfo.collections.view', 'cfo.approvals.view', 'cfo.commissions.view', 'cfo.expenses.view', 'cfo.kpi.view']);
    $coll = can('cfo.collections.view') || can('cfo.billing.view');
    $fin = can('cfo.expenses.view');           // whole-company money (not the scoped account-manager view)
    $acct = is_role('ACCTMGR');

    switch ($a) {
        case 'daily':
            $day = (string) q('date', date('Y-m-d'));
            validate(['d' => $day], ['d' => ['date', true]]);
            $out = ['date' => $day, 'note' => NO_PROFIT_LABEL];
            if ($coll) {
                $out['payments'] = payments_between($day, $day);
                $out['paymentsTotal'] = array_reduce($out['payments'], fn ($t, $p) => dadd($t, (string) $p['Amount1']), '0.00');
                $out['deposits'] = open_invoices("i.Type1 = 'Setup Deposit'", [], 'ORDER BY i.Issue1 LIMIT 100');
                $out['collectionsDue'] = open_invoices('i.Due1 <= DATE_ADD(?, INTERVAL 7 DAY)', [$day]);
                [$sw, $sp] = inv_scope('v');
                $out['promises'] = db_all("SELECT n.NOTid1, n.Due1, n.Body1, i.INVid1, i.No1, i.Balance1, v.Company1 FROM notes_tb1 n
                                             JOIN cfo_invoices_tb1 i ON n.Ref1 = CONCAT('cfo_invoices_tb1:', i.INVid1) JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1
                                            WHERE n.Type1 = 'Reminder' AND n.Due1 = ? AND i.Balance1 > 0 AND i.Status1 IN ('Approved','Sent','Partially Paid') AND $sw ORDER BY i.Due1", array_merge([$day], $sp));
            }
            if (can('cfo.approvals.view')) {
                $out['approvals'] = open_approvals();
            }
            if ($fin) {
                $out['cash'] = cash_on_hand($day);
                $out['expensesDue'] = db_all("SELECT EXPid1, Category1, Vendor1, Amount1, Due1, Status1 FROM cfo_expenses_tb1 WHERE Status1 IN ('Unpaid','Scheduled') AND Due1 <= DATE_ADD(?, INTERVAL 3 DAY) ORDER BY Due1 LIMIT 100", [$day]);
            }
            json_out($out);

        case 'weekly':
            $d = (string) q('date', date('Y-m-d'));
            validate(['d' => $d], ['d' => ['date', true]]);
            $mon = date('Y-m-d', strtotime($d . ' -' . ((int) date('N', strtotime($d)) - 1) . ' days'));
            $sun = date('Y-m-d', strtotime("$mon +6 days"));
            $out = ['from' => $mon, 'to' => $sun, 'note' => NO_PROFIT_LABEL];
            if ($coll) {
                $trend = [];
                for ($k = 7; $k >= 0; $k--) {
                    $at = date('Y-m-d', strtotime("$sun -" . (7 * $k) . ' days'));
                    $trend[] = ['asOf' => $at] + aging($at, inv_scope('v'))['buckets'];
                }
                $out['agingTrend'] = $trend;
                $out['payments'] = payments_between($mon, $sun);
                $out['received'] = array_reduce($out['payments'], fn ($s, $p) => dadd($s, (string) $p['Amount1']), '0.00');
                $out['overdue'] = open_invoices('i.Due1 < ?', [$sun], 'ORDER BY i.Due1 LIMIT 100');
            }
            if (can('cfo.billing.view') && !$acct) {
                $out['billed'] = db_one("SELECT COUNT(*) AS n, COALESCE(SUM(Total1), 0) AS total FROM cfo_invoices_tb1 WHERE Status1 NOT IN ('Draft','Void') AND Issue1 BETWEEN ? AND ?", [$mon, $sun]);
                $out['drafts'] = (int) db_val("SELECT COUNT(*) FROM cfo_invoices_tb1 WHERE Status1 = 'Draft'");
            }
            if (can('cfo.approvals.view')) {
                $out['approvals'] = open_approvals();
            }
            if ($fin) {
                $cash = [];
                for ($k = 7; $k >= 0; $k--) {
                    $at = date('Y-m-d', strtotime("$sun -" . (7 * $k) . ' days'));
                    $cash[] = ['asOf' => $at, 'cash' => cash_on_hand($at)];
                }
                $out['cashTrend'] = $cash;
                $out['accounts'] = db_all('SELECT b.Account1, b.AsOf1, b.Balance1, DATEDIFF(?, b.AsOf1) AS ageDays FROM cfo_bank_tb1 b
                                            WHERE b.AsOf1 = (SELECT MAX(x.AsOf1) FROM cfo_bank_tb1 x WHERE x.Account1 = b.Account1 AND x.AsOf1 <= ?) ORDER BY b.Account1', [$sun, $sun]);
                $out['paidOut'] = dsql("SELECT COALESCE(SUM(Amount1), 0) FROM cfo_expenses_tb1 WHERE Status1 = 'Paid' AND Date1 BETWEEN ? AND ?", [$mon, $sun]);
                $out['payablesNextWeek'] = db_all("SELECT EXPid1, Category1, Vendor1, Amount1, Due1, Status1 FROM cfo_expenses_tb1 WHERE Status1 IN ('Unpaid','Scheduled') AND Due1 BETWEEN DATE_ADD(?, INTERVAL 1 DAY) AND DATE_ADD(?, INTERVAL 7 DAY) ORDER BY Due1", [$sun, $sun]);
            }
            json_out($out);

        case 'monthly':
            $p = (string) q('period', date('Y-m', strtotime('first day of last month')));
            if (!period_ok($p)) {
                json_error('PERIOD MUST BE YYYY-MM', 422);
            }
            [$s, $e] = period_bounds($p);
            $prev = date('Y-m', strtotime("$s -1 month"));
            $out = ['period' => $p, 'previous' => $prev, 'locked' => is_locked($p), 'note' => NO_PROFIT_LABEL];
            if ($fin && can('cfo.kpi.view')) {
                // the four monthly reports read the same formulas as 07 KPI CLOSE, so the report and the KPI row agree
                $cur = cfo_kpis($p);
                $old = cfo_kpis($prev);
                $out['kpis'] = ['current' => $cur['values'], 'previous' => $old['values'], 'details' => $cur['details']];
                $out['saved'] = db_one('SELECT * FROM cfo_tb1 WHERE Period1 = ? ORDER BY CFOid1 DESC LIMIT 1', [$p]);
                $budget = [];
                foreach (db_all('SELECT Category1, Amount1 FROM cfo_budget_tb1 WHERE Period1 = ?', [$p]) as $b) {
                    $budget[$b['Category1']] = (string) $b['Amount1'];
                }
                $rows = [];
                foreach (db_all('SELECT Category1, SUM(Amount1) AS actual FROM cfo_expenses_tb1 WHERE Period1 = ? GROUP BY Category1', [$p]) as $r) {
                    $budget += [$r['Category1'] => '0.00'];
                    $rows[$r['Category1']] = (string) $r['actual'];
                }
                $out['variance'] = [];
                foreach ($budget as $cat => $b) {
                    $act = $rows[$cat] ?? '0.00';
                    $pct = dcmp($b, '0') > 0 ? d2('(CAST(? AS DECIMAL(18,2)) - CAST(? AS DECIMAL(18,2))) / CAST(? AS DECIMAL(18,2)) * 100', [$act, $b, $b]) : null;
                    $out['variance'][] = ['Category1' => $cat, 'budget' => $b, 'actual' => $act, 'variance' => dsub($act, $b), 'variancePct' => $pct, 'rag' => $pct === null ? 'R' : rag_var($pct)];
                }
                $out['revenueByType'] = db_all("SELECT Type1, COUNT(*) AS n, SUM(Total1) AS total FROM cfo_invoices_tb1 WHERE Period1 = ? AND Status1 <> 'Void' GROUP BY Type1 ORDER BY total DESC", [$p]);
                $out['aging'] = aging($e)['buckets'];
                $out['collected'] = dsql('SELECT COALESCE(SUM(Amount1), 0) FROM cfo_payments_tb1 WHERE Paid1 BETWEEN ? AND ?', [$s, $e]);
                $out['forecast'] = forecast12($e);
            }
            // exceptions: what needs the CFO's attention this month
            $ex = [];
            if ($coll) {
                $ex['over60'] = open_invoices('DATEDIFF(CURDATE(), i.Due1) > 60', [], 'ORDER BY i.Due1 LIMIT 50');
                [$sw, $sp] = inv_scope('v');
                $broken = [];
                foreach (open_invoices('i.Due1 < CURDATE()', [], 'ORDER BY i.Due1 LIMIT 200') as $r) {
                    $pr = promise_of((int) $r['INVid1'], (string) $r['Balance1']);
                    if ($pr && $pr['broken']) {
                        $broken[] = $r + ['promised' => $pr['Due1']];
                    }
                }
                $ex['brokenPromises'] = $broken;
                $ex['slowActivation'] = waiting_activation(5);
                $ex['billLater'] = bill_later_rows($sw, $sp);
            }
            if ($fin) {
                $ex['budgetOff'] = array_values(array_filter($out['variance'] ?? [], fn ($r) => $r['rag'] === 'R' && dcmp($r['actual'], '0') > 0));
                $ex['staleBank'] = db_all('SELECT b.Account1, MAX(b.AsOf1) AS AsOf1, DATEDIFF(CURDATE(), MAX(b.AsOf1)) AS ageDays FROM cfo_bank_tb1 b GROUP BY b.Account1 HAVING ageDays > 7');
                $ex['pastDuePayables'] = db_all("SELECT EXPid1, Category1, Vendor1, Amount1, Due1 FROM cfo_expenses_tb1 WHERE Status1 IN ('Unpaid','Scheduled') AND Due1 < CURDATE() ORDER BY Due1 LIMIT 50");
            }
            if (can('cfo.commissions.view')) {
                $ex['agedCommissions'] = db_all("SELECT c.COMid1, c.Type1, c.Status1, c.Amount1, c.Reason1, DATEDIFF(CURDATE(), DATE(c.COMdate1)) AS ageDays, i.No1 FROM cfo_commissions_tb1 c JOIN cfo_invoices_tb1 i ON i.INVid1 = c.INVid1
                                                  WHERE c.Status1 IN ('Pending','Eligible') AND c.Type1 <> 'Marketing Allocation' AND c.COMdate1 < DATE_SUB(NOW(), INTERVAL 30 DAY) ORDER BY c.COMdate1");
            }
            if (can('cfo.approvals.view')) {
                $ex['overdueApprovals'] = array_values(array_filter(open_approvals(), fn ($t) => (int) $t['overdue'] === 1));
            }
            $out['exceptions'] = $ex;
            json_out($out);

        case 'worklist':
            $out = [];
            $me = me_id();
            if (can('cfo.billing.approve')) {
                $out['toApprove'] = db_all("SELECT i.INVid1, i.No1, i.Type1, i.Total1, i.Issue1, v.Company1, u.Unamefull1 AS CreatedBy FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 JOIN users_tb1 u ON u.Uid1 = i.Uid1
                                             WHERE i.Status1 = 'Draft' AND i.Uid1 <> ? AND i.Total1 > 0 ORDER BY i.Issue1", [one_person() ? 0 : $me]);
            }
            if (can('cfo.billing.manage')) {
                $out['myDrafts'] = one_person() && can('cfo.billing.approve') ? [] : db_all("SELECT i.INVid1, i.No1, i.Type1, i.Total1, i.Issue1, v.Company1 FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 WHERE i.Status1 = 'Draft' AND i.Uid1 = ? ORDER BY i.Issue1", [$me]);
                $out['toSend'] = db_all("SELECT i.INVid1, i.No1, i.Type1, i.Total1, i.Issue1, v.Company1 FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 WHERE i.Status1 = 'Approved' ORDER BY i.Issue1");
            }
            if (can('cfo.payments.verify')) {
                $out['deposits'] = open_invoices("i.Type1 = 'Setup Deposit'", [], 'ORDER BY i.Issue1 LIMIT 50');
            }
            if (can('cfo.collections.manage')) {
                $rows = open_invoices('i.Due1 < CURDATE()', [], 'ORDER BY i.Due1 LIMIT 50');
                foreach ($rows as &$r) {
                    $r['promise'] = promise_of((int) $r['INVid1'], (string) $r['Balance1']);
                    $r['escalated'] = task_open_exists('COLLECTION', 'cfo_invoices_tb1:' . $r['INVid1']);
                }
                unset($r);
                $out['overdue'] = $rows;
            }
            if (can('cfo.commissions.prepare')) {
                $out['commissionsToCheck'] = db_all("SELECT c.COMid1, c.Type1, c.Amount1, c.Reason1, i.No1 FROM cfo_commissions_tb1 c JOIN cfo_invoices_tb1 i ON i.INVid1 = c.INVid1 WHERE c.Status1 = 'Pending' AND c.Type1 <> 'Marketing Allocation' ORDER BY c.COMid1");
                $out['commissionsToPay'] = db_all("SELECT c.COMid1, c.Type1, c.Amount1, c.PayAs1, i.No1 FROM cfo_commissions_tb1 c JOIN cfo_invoices_tb1 i ON i.INVid1 = c.INVid1 WHERE c.Status1 = 'Approved' AND c.Type1 <> 'Marketing Allocation' ORDER BY c.COMid1");
            }
            if (can('cfo.commissions.approve')) {
                $out['commissionsToApprove'] = db_all("SELECT c.COMid1, c.Type1, c.Amount1, c.PayAs1, i.No1 FROM cfo_commissions_tb1 c JOIN cfo_invoices_tb1 i ON i.INVid1 = c.INVid1
                                                        WHERE c.Status1 = 'Eligible' AND c.Type1 <> 'Marketing Allocation' AND c.Uid1 <> ? AND COALESCE(c.PayeeUid1, 0) <> ? ORDER BY c.COMid1", [$me, $me]);
            }
            if (can('cfo.expenses.manage')) {
                $out['payables'] = db_all("SELECT EXPid1, Category1, Vendor1, Amount1, Due1, Status1 FROM cfo_expenses_tb1 WHERE Status1 IN ('Unpaid','Scheduled') AND Due1 <= DATE_ADD(CURDATE(), INTERVAL 7 DAY)
                                              AND Category1 NOT IN ('Delivery Payroll','Admin Payroll') ORDER BY Due1");
            }
            if (can('cfo.bank.manage')) {
                $out['staleBank'] = db_all('SELECT b.Account1, MAX(b.AsOf1) AS AsOf1, DATEDIFF(CURDATE(), MAX(b.AsOf1)) AS ageDays FROM cfo_bank_tb1 b GROUP BY b.Account1 HAVING ageDays > 7');
            }
            if (can('cfo.period.lock')) {
                $last = date('Y-m', strtotime('first day of last month'));
                $out['lock'] = ['lockedThrough' => locked_through(), 'suggest' => is_locked($last) ? null : $last];
            }
            json_out($out ?: new stdClass()); // an empty worklist is still an object
    }
} catch (Throwable $e) {
    fail_server($e);
}
