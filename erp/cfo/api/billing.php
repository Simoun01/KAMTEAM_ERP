<?php
// CFO Finance Desk - 02 // BILLING (Billing Officer). cfo_invoices_tb1 + cfo_invlines_tb1; the client comes from the contract.
//  Setup Deposit  : DownPct1 % of Setup1, right after MARK SIGNED.        Setup Balance : Setup1 - deposit, due BalanceDue1.
//  Monthly        : from MonthlyStart1, built from the proposal's Monthly lines (Quarterly contracts every 3rd month, x3).
//  Biweekly       : two invoices a month with half of the monthly fee each, plus a part of the setup fee when there is no deposit (shared/biweekly.php).
//                   Drafted automatically once a day when a cfo.billing.manage user opens any ERP system (auto_monthly), or by hand.
//  Milestone      : Completed milestone deliverables (coo_deliverables_tb1.Milestone1 = 1).  Change Order : One-time lines.
//  A source row already on a non-void invoice line is never billed twice (Monthly: once per period).
//  Draft -> APPROVE (never by the creator) -> MARK SENT. Approved invoices are locked. VOID: CFO only, with a reason;
//  the number is never reused. Dates inside a locked period (cfo.locked_through) cannot change.
declare(strict_types=1);
const APP_SYSTEM = 'cfo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cfo.php';
require_once __DIR__ . '/../../shared/payqr.php';

$user = require_login();

function due_after(string $issue, int $days): string
{
    return (string) db_val('SELECT DATE_ADD(?, INTERVAL ? DAY)', [$issue, max(0, $days)]);
}

function draft_invoice(int $id): array
{
    $i = invoice_get($id);
    if ($i['Status1'] !== 'Draft') {
        json_error("INVOICE IS {$i['Status1']} // APPROVED INVOICES ARE LOCKED (VOID AND RE-ISSUE TO CORRECT)", 409);
    }
    guard_period($i['Issue1'], 'THIS INVOICE');
    return $i;
}

/** Contracts / lines that would be billed for a month. */
function monthly_plan(string $period): array
{
    [$from, $to] = period_bounds($period);
    $ctrs = db_all("SELECT v.CTRid1, v.No1, v.Company1, v.PROid1, v.MonthlyStart1, v.End1, v.Terms1, v.Frequency1, v.Status1, v.Activation1, v.MRR1
                      FROM vw_contracts1 v
                     WHERE v.Status1 IN ('Signed', 'Ended') AND v.Frequency1 <> 'Biweekly' AND v.MRR1 > 0 AND v.MonthlyStart1 IS NOT NULL AND v.MonthlyStart1 <= ? AND (v.End1 IS NULL OR v.End1 >= ?)
                     ORDER BY v.Company1", [$to, $from]);
    $plan = [];
    foreach ($ctrs as $c) {
        $row = ['CTRid1' => $c['CTRid1'], 'No1' => $c['No1'], 'Company1' => $c['Company1'], 'Frequency1' => $c['Frequency1'], 'lines' => [], 'skip' => null, 'total' => '0.00'];
        $months = (int) db_val("SELECT PERIOD_DIFF(?, DATE_FORMAT(?, '%Y%m'))", [str_replace('-', '', $period), $c['MonthlyStart1']]);
        if (!in_array($c['Frequency1'], ['Monthly', 'Quarterly'], true)) {
            $row['skip'] = "Billing frequency {$c['Frequency1']}: no monthly invoice";
        } elseif ($c['Frequency1'] === 'Quarterly' && $months % 3 !== 0) {
            $row['skip'] = 'Quarterly: next invoice in ' . (3 - $months % 3) . ' month(s)';
        } elseif ($c['Activation1'] !== 'Approved') {
            $row['skip'] = 'Activation not authorized (' . ($c['Activation1'] ?: 'none') . ')';
        }
        $perInvoice = $c['Frequency1'] === 'Quarterly' ? '3' : '1'; // months on one invoice
        foreach (db_all("SELECT l.PLIid1, l.SRVid1, l.Description1, l.Qty1, l.Rate1, l.PkgName1, s.Code1, s.Name1 FROM cgo_prolines_tb1 l LEFT JOIN cgo_services_tb1 s ON s.SRVid1 = l.SRVid1
                          WHERE l.PROid1 = ? AND l.Billing1 = 'Monthly' AND l.Qty1 > 0", [$c['PROid1']]) as $l) {
            $ref = 'cgo_prolines_tb1:' . $l['PLIid1'];
            $billed = already_billed($ref, $period);
            $qty = d2('CAST(? AS DECIMAL(10,2)) * CAST(? AS DECIMAL(10,2))', [$perInvoice, $l['Qty1']]);
            $row['lines'][] = ['Ref1' => $ref, 'SRVid1' => $l['SRVid1'], 'Description1' => trim(($l['PkgName1'] ?? ($l['Code1'] ? "{$l['Code1']} {$l['Name1']}" : $l['Description1'])) . ' — monthly management ' . $period),
                'Qty1' => $qty, 'Rate1' => $l['Rate1'], 'Amount1' => d2('CAST(? AS DECIMAL(10,2)) * CAST(? AS DECIMAL(18,2))', [$qty, $l['Rate1']]), 'billed' => $billed];
        }
        $open = array_values(array_filter($row['lines'], fn ($l) => !$l['billed']));
        if (!$row['skip'] && !$open) {
            $row['skip'] = $row['lines'] ? 'Already billed for ' . $period . ' (' . $row['lines'][0]['billed'] . ')' : 'No monthly lines on the proposal';
        }
        foreach ($open as $l) {
            $row['total'] = dadd($row['total'], $l['Amount1']);
        }
        $row['issue'] = max($from, (string) $c['MonthlyStart1']);
        $row['terms'] = (int) $c['Terms1'];
        $row['due'] = due_after($row['issue'], (int) $c['Terms1']);
        $plan[] = $row;
    }
    $today = date('Y-m-d');
    foreach (biweekly_contracts("v.Status1 IN ('Signed', 'Ended')") as $c) {
        foreach (biweekly_invoices($c, $from, $to) as $b) { // an invoice is made on its day, never before
            $row = ['CTRid1' => $c['CTRid1'], 'No1' => $c['No1'], 'Company1' => $c['Company1'], 'Frequency1' => BIWEEKLY, 'Type1' => BIWEEKLY, 'lines' => $b['lines'], 'total' => $b['total'],
                'skip' => dcmp($b['total'], '0') <= 0 ? 'Already billed (' . ($b['lines'][0]['billed'] ?? '—') . ')' : ($c['Activation1'] !== 'Approved' ? 'Activation not authorized (' . ($c['Activation1'] ?: 'none') . ')'
                    : ($b['day'] > $today ? 'Not due yet: this invoice is made on ' . date('j M Y', strtotime($b['day'])) : null))];
            $plan[] = $row + ['issue' => $b['day'], 'terms' => (int) $c['Terms1'], 'due' => due_after($b['day'], (int) $c['Terms1'])];
        }
    }
    return $plan;
}

/** True if this month's line was ever put on an invoice, even one voided or a line removed since: a person decided, so the automatic run leaves it alone. */
function monthly_handled(string $ref, string $period): bool
{
    return (bool) db_val('SELECT 1 FROM cfo_invlines_tb1 l JOIN cfo_invoices_tb1 i ON i.INVid1 = l.INVid1 WHERE l.Ref1 = ? AND i.Period1 = ? LIMIT 1', [$ref, $period]);
}

/** Drafts the month's invoices (never approves or sends). One run at a time, so two open screens cannot bill a month twice. $only = one Frequency1. */
function monthly_draft(string $period, bool $auto, ?string $only = null): array
{
    $lock = 'kam_monthly_' . (db_is_pg() ? 'erp' : db_val('SELECT DATABASE()'));
    $out = db_tx_locked($lock, function () use ($period, $auto, $only) {
        $out = [];
        $today = date('Y-m-d');
        foreach (monthly_plan($period) as $r) {
            $lines = array_values(array_filter($r['lines'], fn ($l) => !$l['billed'] && dcmp($l['Amount1'], '0') > 0 && !($auto && monthly_handled($l['Ref1'], $period))));
            if ($r['skip'] || !$lines || ($only && $r['Frequency1'] !== $only)) {
                continue;
            }
            // a draft made later in the month must not reach the client already overdue
            $due = $auto && $r['due'] < $today ? due_after($today, $r['terms']) : $r['due'];
            $out[] = invoice_create((int) $r['CTRid1'], $r['Type1'] ?? 'Monthly', $period, $r['issue'], $due, array_map(fn ($l) => $l + ['Source1' => 'Monthly'], $lines), $auto ? ['auto' => true] : [])['No1'];
        }
        return $out;
    });
    return $out ?? json_error('THE MONTHLY RUN IS ALREADY IN PROGRESS // TRY AGAIN IN A MINUTE', 409);
}

try {
    $a = action(['list', 'get', 'tobill', 'monthly_preview', 'print'],
        ['create_deposit', 'create_balance', 'generate_monthly', 'auto_monthly', 'create_milestone', 'create_change_order', 'update', 'line_add', 'line_remove', 'approve', 'send', 'void']);
    $in = input();

    switch ($a) {
        case 'list':
            require_perm('cfo.billing.view');
            $p = list_paging(['no' => 'i.No1', 'company' => 'v.Company1', 'type' => 'i.Type1', 'period' => 'i.Period1', 'issue' => 'i.Issue1', 'due' => 'i.Due1', 'total' => 'i.Total1', 'balance' => 'i.Balance1', 'status' => 'i.Status1'], 'i.INVid1 DESC');
            [$sw, $sp] = inv_scope();
            $w = [$sw];
            $params = $sp;
            if ($qq = trim((string) q('q', ''))) {
                $w[] = '(i.No1 LIKE ? OR v.Company1 LIKE ? OR v.No1 LIKE ?)';
                array_push($params, "%$qq%", "%$qq%", "%$qq%");
            }
            foreach (['Type1' => INV_TYPES, 'Status1' => INV_STATUSES] as $f => $ok) {
                if (in_array(q($f), $ok, true)) {
                    $w[] = "i.$f = ?";
                    $params[] = q($f);
                }
            }
            if (q('Status1') === 'open') {
                $w[] = "i.Status1 IN ('Approved','Sent','Partially Paid')";
            }
            if (period_ok((string) q('Period1', ''))) {
                $w[] = 'i.Period1 = ?';
                $params[] = q('Period1');
            }
            if ($cli = q_int('CLIid1')) {
                $w[] = 'v.CLIid1 = ?';
                $params[] = $cli;
            }
            if ($ctr = q_int('CTRid1')) {
                $w[] = 'i.CTRid1 = ?';
                $params[] = $ctr;
            }
            $res = paged("i.INVid1, i.No1, i.Type1, i.Period1, i.Issue1, i.Due1, i.Total1, i.Paid1, i.Balance1, i.Status1, i.Uid1, i.ApproveUid1, v.Company1, v.CLIid1, v.No1 AS ContractNo,
                          CASE WHEN i.Status1 IN ('Approved','Sent','Partially Paid') AND i.Due1 < CURDATE() THEN DATEDIFF(CURDATE(), i.Due1) ELSE 0 END AS daysLate, u.Unamefull1 AS CreatedBy",
                'FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 JOIN users_tb1 u ON u.Uid1 = i.Uid1 WHERE ' . implode(' AND ', $w), $params, $p);
            $asked = invoice_requests(array_column($res['rows'], 'INVid1'));
            foreach ($res['rows'] as &$r) {
                $r['notice'] = $asked[(int) $r['INVid1']]['notice'] ?? null;
            }
            unset($r);
            $res['totals'] = db_one('SELECT COALESCE(SUM(i.Total1), 0) AS total, COALESCE(SUM(i.Balance1), 0) AS balance FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 WHERE '
                . implode(' AND ', $w) . " AND i.Status1 <> 'Void'", $params);
            json_out($res);

        case 'get':
            require_any(['cfo.billing.view', 'cfo.collections.view']);
            $i = invoice_get(req_id());
            $i['lines'] = db_all('SELECT l.*, s.Code1 AS SrvCode FROM cfo_invlines_tb1 l LEFT JOIN cgo_services_tb1 s ON s.SRVid1 = l.SRVid1 WHERE l.INVid1 = ? ORDER BY l.ILNid1', [$i['INVid1']]);
            $i['payments'] = db_all('SELECT p.*, u.Unamefull1 AS RecordedBy FROM cfo_payments_tb1 p JOIN users_tb1 u ON u.Uid1 = p.Uid1 WHERE p.INVid1 = ? ORDER BY p.Paid1, p.PAYid1', [$i['INVid1']]);
            $i['promise'] = promise_of((int) $i['INVid1'], (string) $i['Balance1']);
            $i['commissions'] = can('cfo.commissions.view') ? db_all('SELECT COMid1, Type1, Amount1, PayAs1, Status1, PTRid1 FROM cfo_commissions_tb1 WHERE INVid1 = ?', [$i['INVid1']]) : [];
            $i['sdt'] = sdt_for((int) $i['CLIid1'], (int) $i['INVid1']);
            $asked = invoice_requests([$i['INVid1']])[(int) $i['INVid1']] ?? [];
            $i['sdtAsked'] = $asked['sdt'] ?? null; // the client asked in the portal to use tokens here
            $i['notice'] = $asked['notice'] ?? null; // the client's I'VE PAID: shown on the invoice, counted only after RECORD PAYMENT
            $i['locked'] = is_locked($i['Issue1']);
            $i['canEdit'] = can('cfo.billing.manage') && $i['Status1'] === 'Draft' && !$i['locked'];
            $i['canApprove'] = can('cfo.billing.approve') && $i['Status1'] === 'Draft' && other_or_one_person((int) $i['Uid1']) && !$i['locked'];
            $i['canSend'] = (can('cfo.billing.manage') || can('cfo.billing.approve')) && $i['Status1'] === 'Approved';
            $i['canVoid'] = can('cfo.billing.void') && $i['Status1'] !== 'Void' && dcmp((string) $i['Paid1'], '0') === 0 && !$i['locked'];
            $i['canPay'] = can('cfo.payments.verify') && in_array($i['Status1'], INV_OPEN, true);
            $i['thirdParty'] = (string) (json_decode((string) db_val('SELECT Order1 FROM cgo_contracts_tb1 WHERE CTRid1 = ?', [$i['CTRid1']]), true)['thirdPartyCosts'] ?? '');
            json_out($i);

        case 'print':
            require_perm('cfo.billing.view');
            $i = invoice_get(req_id());
            if (in_array($i['Status1'], ['Draft', 'Void'], true)) {
                json_error("A {$i['Status1']} INVOICE IS NOT PRINTED FOR THE CLIENT", 409);
            }
            $i['lines'] = db_all('SELECT Description1, Qty1, Rate1, Amount1, Source1 FROM cfo_invlines_tb1 WHERE INVid1 = ? AND Amount1 <> 0 ORDER BY ILNid1', [$i['INVid1']]);
            $i['payments'] = db_all('SELECT Paid1, Amount1, Method1 FROM cfo_payments_tb1 WHERE INVid1 = ? ORDER BY Paid1', [$i['INVid1']]);
            $i['sdt'] = $i['Status1'] !== 'Paid' && sdt_for((int) $i['CLIid1']) ? sdt_on_invoice((int) $i['CLIid1'], $i, invoice_requests(array_column(db_all("SELECT x.INVid1 FROM cfo_invoices_tb1 x JOIN vw_contracts1 v ON v.CTRid1 = x.CTRid1 WHERE v.CLIid1 = ? AND x.Status1 IN ('Approved','Sent','Partially Paid')", [$i['CLIid1']]), 'INVid1'))) : null;
            $i['payQr'] = $i['Status1'] === 'Paid' ? [] : payqr_list(); // the ways to pay set in CFO 03 > PAYMENT QR
            unset($i['CreatedBy'], $i['ApprovedBy'], $i['OwnerUid1'], $i['PTRid1'], $i['AcctUid1']);
            audit('PRINT', 'cfo_invoices_tb1:' . $i['INVid1'], null, ['No1' => $i['No1']]);
            json_out($i);

        case 'tobill':
            require_perm('cfo.billing.view');
            $today = date('Y-m-d');
            $deposits = db_all("SELECT v.CTRid1, v.No1, v.Company1, v.Setup1, v.DownPct1, v.Signed1, v.Terms1, DATEDIFF(CURDATE(), v.Signed1) AS days
                                  FROM vw_contracts1 v WHERE v.Status1 = 'Signed' AND v.Setup1 > 0 AND v.DownPct1 > 0
                                   AND NOT EXISTS (SELECT 1 FROM cfo_invoices_tb1 i WHERE i.CTRid1 = v.CTRid1 AND i.Type1 = 'Setup Deposit' AND i.Status1 <> 'Void') ORDER BY v.Signed1");
            foreach ($deposits as &$d) {
                $d['amount'] = deposit_of($d);
            }
            unset($d);
            $balances = db_all("SELECT v.CTRid1, v.No1, v.Company1, v.Setup1, v.DownPct1, v.BalanceDue1, v.Activation1
                                  FROM vw_contracts1 v WHERE v.Status1 IN ('Signed', 'Ended') AND v.Activation1 = 'Approved' AND v.Setup1 > 0 AND v.BalanceDue1 IS NOT NULL AND v.BalanceDue1 <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)
                                   AND EXISTS (SELECT 1 FROM cfo_invoices_tb1 i WHERE i.CTRid1 = v.CTRid1 AND i.Type1 = 'Setup Deposit' AND i.Status1 <> 'Void')
                                   AND NOT EXISTS (SELECT 1 FROM cfo_invoices_tb1 i WHERE i.CTRid1 = v.CTRid1 AND i.Type1 = 'Setup Balance' AND i.Status1 <> 'Void') ORDER BY v.BalanceDue1");
            foreach ($balances as &$b) {
                $b['amount'] = dsub((string) $b['Setup1'], deposit_of($b));
            }
            unset($b);
            $milestones = array_values(array_filter(db_all("SELECT d.DLVid1, d.Title1, d.Amount1, d.Completed1, p.Code1 AS Project, v.CTRid1, v.No1, v.Company1
                                  FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1
                                 WHERE d.Milestone1 = 1 AND d.Status1 = 'Completed' AND d.Amount1 > 0 ORDER BY d.Completed1"), fn ($m) => !already_billed('coo_deliverables_tb1:' . $m['DLVid1'])));
            $changes = array_values(array_filter(db_all("SELECT l.PLIid1, l.Description1, l.Qty1, l.Rate1, l.Amount1, v.CTRid1, v.No1, v.Company1
                                  FROM cgo_prolines_tb1 l JOIN vw_contracts1 v ON v.PROid1 = l.PROid1 WHERE l.Billing1 = 'One-time' AND l.Qty1 > 0 AND v.Status1 = 'Signed'"),
                fn ($l) => !already_billed('cgo_prolines_tb1:' . $l['PLIid1'])));
            $per = date('Y-m');
            $monthly = array_values(array_filter(monthly_plan($per), fn ($r) => !$r['skip']));
            json_out(['deposits' => $deposits, 'balances' => $balances, 'milestones' => $milestones, 'changes' => $changes,
                'monthly' => ['period' => $per, 'contracts' => count($monthly), 'total' => array_reduce($monthly, fn ($s, $r) => dadd($s, $r['total']), '0.00')],
                'drafts' => db_all("SELECT i.INVid1, i.No1, i.Type1, i.Total1, i.Uid1, u.Unamefull1 AS CreatedBy, v.Company1 FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 JOIN users_tb1 u ON u.Uid1 = i.Uid1 WHERE i.Status1 = 'Draft' ORDER BY i.INVid1"),
                'toSend' => db_all("SELECT i.INVid1, i.No1, i.Type1, i.Total1, v.Company1 FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 WHERE i.Status1 = 'Approved' ORDER BY i.INVid1"),
                'today' => $today]);

        case 'monthly_preview':
            require_perm('cfo.billing.view');
            $per = (string) q('period', date('Y-m'));
            period_bounds($per);
            json_out(['period' => $per, 'locked' => is_locked($per), 'rows' => monthly_plan($per)]);

        case 'create_deposit':
            require_perm('cfo.billing.manage');
            $c = contract_get(validate($in, ['CTRid1' => ['int', 1, null, true]])['CTRid1']);
            if ($c['Status1'] !== 'Signed') {
                json_error("CONTRACT IS {$c['Status1']} // THE DEPOSIT INVOICE IS ISSUED RIGHT AFTER MARK SIGNED", 409);
            }
            if (no_deposit($c)) {
                json_error('THIS CONTRACT HAS NO SETUP DEPOSIT // THE SETUP FEE IS ON ITS BIWEEKLY INVOICES', 409);
            }
            if ($x = contract_invoice((int) $c['CTRid1'], 'Setup Deposit')) {
                json_error("DEPOSIT ALREADY INVOICED ({$x['No1']}) // NEVER BILLED TWICE", 409);
            }
            $sl = setup_line((int) $c['PROid1']);
            $issue = date('Y-m-d');
            $amt = deposit_of($c);
            $bl = bill_later((int) $c['CTRid1']);
            $due = $bl ? max($issue, (string) $bl['PayBy1']) : due_after($issue, (int) $c['Terms1']); // started before payment: due on the agreed date
            $inv = db_tx(fn () => invoice_create((int) $c['CTRid1'], 'Setup Deposit', substr($issue, 0, 7), $issue, $due, [[
                'Description1' => ($sl['PkgName1'] ?? trim(($sl['SrvCode'] ?? '') . ' ' . ($sl['SrvName'] ?? 'Setup'))) . " — {$c['DownPct1']}% setup deposit", 'Qty1' => '1.00', 'Rate1' => $amt,
                'Source1' => 'Setup', 'Ref1' => $sl ? 'cgo_prolines_tb1:' . $sl['PLIid1'] : null, 'SRVid1' => $sl['SRVid1'] ?? null]]));
            json_out(['INVid1' => $inv['INVid1'], 'No1' => $inv['No1'], 'message' => "DEPOSIT INVOICE {$inv['No1']} DRAFTED ($amt) // " . (one_person() ? 'NOW CLICK APPROVE, THEN MARK SENT' : 'APPROVAL BY SOMEONE ELSE NEXT')]);

        case 'create_balance':
            require_perm('cfo.billing.manage');
            $c = contract_get(validate($in, ['CTRid1' => ['int', 1, null, true]])['CTRid1']);
            if (!in_array($c['Status1'], ['Signed', 'Ended'], true)) {
                json_error("CONTRACT IS {$c['Status1']}", 409);
            }
            if (no_deposit($c)) {
                json_error('THIS CONTRACT HAS NO SETUP BALANCE // THE SETUP FEE IS ON ITS BIWEEKLY INVOICES', 409);
            }
            if (!contract_invoice((int) $c['CTRid1'], 'Setup Deposit')) {
                json_error('ISSUE THE SETUP DEPOSIT INVOICE FIRST', 409);
            }
            $act = db_val('SELECT Activation1 FROM vw_contracts1 WHERE CTRid1 = ?', [$c['CTRid1']]);
            if ($act !== 'Approved') {
                json_error('ACTIVATION NOT AUTHORIZED (' . ($act ?: 'none') . ') // THE BALANCE IS BILLED ONLY AFTER THE DEPOSIT IS VERIFIED AND THE CFO AUTHORIZES', 409);
            }
            if ($x = contract_invoice((int) $c['CTRid1'], 'Setup Balance')) {
                json_error("BALANCE ALREADY INVOICED ({$x['No1']}) // NEVER BILLED TWICE", 409);
            }
            $amt = dsub((string) $c['Setup1'], deposit_of($c));
            if (dcmp($amt, '0') <= 0) {
                json_error('NO SETUP BALANCE LEFT', 409);
            }
            $sl = setup_line((int) $c['PROid1']);
            $issue = date('Y-m-d');
            $due = $c['BalanceDue1'] && $c['BalanceDue1'] > $issue ? $c['BalanceDue1'] : due_after($issue, (int) $c['Terms1']);
            $inv = db_tx(fn () => invoice_create((int) $c['CTRid1'], 'Setup Balance', substr($issue, 0, 7), $issue, $due, [[
                'Description1' => ($sl['PkgName1'] ?? trim(($sl['SrvCode'] ?? '') . ' ' . ($sl['SrvName'] ?? 'Setup'))) . ' — setup balance', 'Qty1' => '1.00', 'Rate1' => $amt,
                'Source1' => 'Setup', 'Ref1' => $sl ? 'cgo_prolines_tb1:' . $sl['PLIid1'] : null, 'SRVid1' => $sl['SRVid1'] ?? null]]));
            json_out(['INVid1' => $inv['INVid1'], 'No1' => $inv['No1'], 'message' => "BALANCE INVOICE {$inv['No1']} DRAFTED ($amt)"]);

        case 'generate_monthly':
            require_perm('cfo.billing.manage');
            $per = validate($in, ['period' => ['str', 7, true]])['period'];
            period_bounds($per);
            guard_period($per, 'MONTHLY INVOICES');
            $made = monthly_draft($per, false);
            if (!$made) {
                json_error("NOTHING TO BILL FOR $per", 409);
            }
            json_out(['created' => $made, 'message' => count($made) . " INVOICE(S) DRAFTED FOR $per // APPROVE → THEN MARK SENT →"]);

        case 'auto_monthly':
            // Sent by the ERP screens (shared/ui/core.js) once a day for the person who drafts invoices; nothing to do is not an error.
            // This month only, plus biweekly invoices of last month whose day passed while nobody opened the ERP.
            require_perm('cfo.billing.manage');
            $per = date('Y-m');
            $before = date('Y-m', strtotime("$per-01 -1 month"));
            $made = array_merge(is_locked($before) ? [] : monthly_draft($before, true, BIWEEKLY), is_locked($per) ? [] : monthly_draft($per, true));
            json_out(['created' => $made, 'period' => $per, 'message' => count($made) . " INVOICE(S) DRAFTED FOR $per // " . (one_person() ? 'APPROVE THEM' : 'SOMEONE ELSE APPROVES THEM') . ' IN CFO 02 BILLING']);

        case 'create_milestone':
            require_perm('cfo.billing.manage');
            $id = validate($in, ['DLVid1' => ['int', 1, null, true]])['DLVid1'];
            $d = db_one("SELECT d.*, p.CTRid1 FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 WHERE d.DLVid1 = ?", [$id]) ?? json_error('DELIVERABLE NOT FOUND', 404);
            if (!(int) $d['Milestone1'] || $d['Status1'] !== 'Completed' || dcmp((string) $d['Amount1'], '0') <= 0) {
                json_error('ONLY A COMPLETED MILESTONE WITH AN AMOUNT IS BILLED', 409);
            }
            if ($x = already_billed("coo_deliverables_tb1:$id")) {
                json_error("ALREADY BILLED ON $x // NEVER BILLED TWICE", 409);
            }
            $c = contract_get((int) $d['CTRid1']);
            $issue = date('Y-m-d');
            $inv = db_tx(fn () => invoice_create((int) $c['CTRid1'], 'Milestone', substr($issue, 0, 7), $issue, due_after($issue, (int) $c['Terms1']), [[
                'Description1' => 'Milestone: ' . $d['Title1'], 'Qty1' => '1.00', 'Rate1' => (string) $d['Amount1'], 'Source1' => 'Milestone', 'Ref1' => "coo_deliverables_tb1:$id"]]));
            json_out(['INVid1' => $inv['INVid1'], 'No1' => $inv['No1'], 'message' => "MILESTONE INVOICE {$inv['No1']} DRAFTED"]);

        case 'create_change_order':
            require_perm('cfo.billing.manage');
            $id = validate($in, ['PLIid1' => ['int', 1, null, true]])['PLIid1'];
            $l = db_one("SELECT l.*, v.CTRid1 FROM cgo_prolines_tb1 l JOIN vw_contracts1 v ON v.PROid1 = l.PROid1 WHERE l.PLIid1 = ? AND v.Status1 = 'Signed'", [$id])
                ?? json_error('ONE-TIME LINE OF A SIGNED CONTRACT NOT FOUND', 404);
            if ($l['Billing1'] !== 'One-time' || dcmp((string) $l['Qty1'], '0') <= 0) {
                json_error('ONLY ONE-TIME (CHANGE ORDER) LINES ARE BILLED HERE', 409);
            }
            if ($x = already_billed("cgo_prolines_tb1:$id")) {
                json_error("ALREADY BILLED ON $x // NEVER BILLED TWICE", 409);
            }
            $c = contract_get((int) $l['CTRid1']);
            $issue = date('Y-m-d');
            $inv = db_tx(fn () => invoice_create((int) $c['CTRid1'], 'Change Order', substr($issue, 0, 7), $issue, due_after($issue, (int) $c['Terms1']), [[
                'Description1' => $l['Description1'], 'Qty1' => (string) $l['Qty1'], 'Rate1' => (string) $l['Rate1'], 'Source1' => 'Change Order', 'Ref1' => "cgo_prolines_tb1:$id", 'SRVid1' => $l['SRVid1']]]));
            json_out(['INVid1' => $inv['INVid1'], 'No1' => $inv['No1'], 'message' => "CHANGE ORDER INVOICE {$inv['No1']} DRAFTED"]);

        case 'update':
            require_perm('cfo.billing.manage');
            $i = draft_invoice(req_id());
            $v = validate($in, ['Issue1' => ['date', true], 'Due1' => ['date', true]]);
            if ($v['Due1'] < $v['Issue1']) {
                json_error('DUE DATE IS BEFORE THE ISSUE DATE', 422);
            }
            guard_period($v['Issue1'], 'THE ISSUE DATE');
            db_update('cfo_invoices_tb1', 'INVid1', (int) $i['INVid1'], $v);
            audit('UPDATE', 'cfo_invoices_tb1:' . $i['INVid1'], array_intersect_key($i, $v), $v);
            json_out(['message' => 'SAVED']);

        case 'line_add':
            require_perm('cfo.billing.manage');
            $i = draft_invoice(req_id());
            $v = validate($in, ['Description1' => ['text', 300, true], 'Qty1' => ['dec', 0.25, 9999, true, 2], 'Rate1' => ['money', true], 'Source1' => ['enum', LINE_SOURCES, true], 'ThirdParty1' => ['bool']]);
            if (!empty($v['ThirdParty1'])) {
                $tp = (string) (json_decode((string) db_val('SELECT Order1 FROM cgo_contracts_tb1 WHERE CTRid1 = ?', [$i['CTRid1']]), true)['thirdPartyCosts'] ?? '');
                if (trim($tp) === '' || preg_match('/^(none|n\/a|not billed)/i', trim($tp))) {
                    json_error('THE ORDER FORM DOES NOT ALLOW BILLING THIRD-PARTY COSTS TO THIS CLIENT', 409);
                }
                $v['Description1'] = 'Third-party cost: ' . $v['Description1'];
            }
            $lid = db_tx(function () use ($i, $v) {
                $lid = line_insert((int) $i['INVid1'], $v);
                invoice_retotal((int) $i['INVid1']);
                audit('CREATE', "cfo_invlines_tb1:$lid", null, $v + ['INVid1' => $i['INVid1']]);
                return $lid;
            });
            json_out(['ILNid1' => $lid, 'message' => 'LINE ADDED']);

        case 'line_remove':
            require_perm('cfo.billing.manage');
            $i = draft_invoice(req_id());
            $lid = validate($in, ['ILNid1' => ['int', 1, null, true]])['ILNid1'];
            $l = db_one('SELECT * FROM cfo_invlines_tb1 WHERE ILNid1 = ? AND INVid1 = ?', [$lid, $i['INVid1']]) ?? json_error('LINE NOT FOUND', 404);
            db_tx(function () use ($l, $i) {
                db_exec('UPDATE cfo_invlines_tb1 SET Qty1 = 0, Amount1 = 0 WHERE ILNid1 = ?', [$l['ILNid1']]); // no hard deletes: zeroed, kept in history
                invoice_retotal((int) $i['INVid1']);
                audit('UPDATE', 'cfo_invlines_tb1:' . $l['ILNid1'], ['Qty1' => $l['Qty1'], 'Amount1' => $l['Amount1']], ['Qty1' => '0.00', 'Amount1' => '0.00', 'removed' => true]);
            });
            json_out(['message' => 'LINE REMOVED (ZEROED)']);

        case 'approve':
            require_perm('cfo.billing.approve');
            $i = draft_invoice(req_id());
            if (!other_or_one_person((int) $i['Uid1'])) {
                json_error('NO SELF-APPROVAL // THE INVOICE CREATOR CANNOT APPROVE IT', 403);
            }
            if (dcmp((string) $i['Total1'], '0') <= 0) {
                json_error('AN INVOICE WITHOUT AN AMOUNT CANNOT BE APPROVED', 409);
            }
            $upd = ['Status1' => 'Approved', 'ApproveUid1' => me_id()];
            db_update('cfo_invoices_tb1', 'INVid1', (int) $i['INVid1'], $upd);
            audit('APPROVE', 'cfo_invoices_tb1:' . $i['INVid1'], ['Status1' => 'Draft'], $upd + same_person_mark((int) $i['Uid1']));
            json_out(['message' => "{$i['No1']} APPROVED // LOCKED"]);

        case 'send':
            require_any(['cfo.billing.manage', 'cfo.billing.approve']);
            $i = invoice_get(req_id());
            if ($i['Status1'] !== 'Approved') {
                json_error("INVOICE IS {$i['Status1']} // ONLY AN APPROVED INVOICE IS SENT", 409);
            }
            $upd = ['Status1' => 'Sent', 'Sent1' => date('Y-m-d')];
            db_update('cfo_invoices_tb1', 'INVid1', (int) $i['INVid1'], $upd);
            audit('SEND', 'cfo_invoices_tb1:' . $i['INVid1'], ['Status1' => 'Approved'], $upd);
            json_out(['message' => "{$i['No1']} MARKED SENT"]);

        case 'void':
            require_perm('cfo.billing.void');
            $i = invoice_get(req_id());
            if ($i['Status1'] === 'Void') {
                json_error('ALREADY VOID', 409);
            }
            if (dcmp((string) $i['Paid1'], '0') !== 0) {
                json_error('PAYMENTS ARE RECORDED ON THIS INVOICE // IT CANNOT BE VOIDED', 409);
            }
            guard_period($i['Issue1'], 'THIS INVOICE');
            $reason = validate($in, ['Note1' => ['text', 200, true]])['Note1'];
            $upd = ['Status1' => 'Void', 'VoidReason1' => $reason, 'Balance1' => '0.00'];
            db_update('cfo_invoices_tb1', 'INVid1', (int) $i['INVid1'], $upd);
            audit('VOID', 'cfo_invoices_tb1:' . $i['INVid1'], ['Status1' => $i['Status1'], 'Balance1' => $i['Balance1']], $upd);
            json_out(['message' => "{$i['No1']} VOID // THE NUMBER IS NEVER REUSED"]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
