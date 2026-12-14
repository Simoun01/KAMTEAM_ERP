<?php
// CFO Finance Desk - 03 // PAYMENTS & COLLECTIONS (Collection Officer, Accountant).
//  RECORD PAYMENT updates the invoice's Paid1 / Balance1 / Status1 in one transaction. Method SDT only up to the
//  client-partner's SDT balance. A fully paid Setup Deposit creates the Marketing Allocation (and partner commissions).
//  Payments keep only the method and a reference (last 4 digits at most): card and full bank numbers are never stored.
//  Collections: AR aging, DSO, top overdue, reminder / promise-to-pay log (notes_tb1 Type1 = 'Reminder', Due1 = promised
//  date; a broken promise turns Red), PARTNER PLANS (Growth Partner Standard US$100 payments: VERIFY applies the term), ESCALATE -> COLLECTION task to the client's Account Manager (CGO system).
//  PAYMENT QR (CFO / Finance Manager): KAM TEAM's receive-money QR codes or payment links shown to clients on open
//  invoices in Portal 04. A client's "I'VE PAID" notice arrives as a COLLECTION task (CFO system, Collection Officer);
//  it closes itself when RECORD PAYMENT makes the invoice Paid. The notice never changes an invoice by itself.
//  FINAL RECONCILIATION on an ended contract: open balances, unused SDT and unbilled items before the account closes.
declare(strict_types=1);
const APP_SYSTEM = 'cfo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cfo.php';
require_once __DIR__ . '/../../shared/payqr.php';

$user = require_login();

/** Rejects anything that looks like a card or full bank account number (8+ digits in a row). */
function safe_reference(?string $ref): ?string
{
    if ($ref === null || $ref === '') {
        return null;
    }
    if (preg_match('/\d[\d \-]{6,}\d/', $ref) && preg_match_all('/\d/', $ref) >= 8) {
        json_error('REFERENCE1: NEVER STORE CARD OR FULL BANK ACCOUNT NUMBERS // USE THE TRANSFER ID OR THE LAST 4 DIGITS', 422);
    }
    return $ref;
}

function reconciliation(int $ctrId): array
{
    $c = contract_get($ctrId);
    $open = db_all("SELECT INVid1, No1, Type1, Period1, Due1, Total1, Balance1, Status1 FROM cfo_invoices_tb1 WHERE CTRid1 = ? AND Status1 IN ('Draft','Approved','Sent','Partially Paid') ORDER BY Due1", [$ctrId]);
    $unbilled = [];
    if ($c['Frequency1'] === BIWEEKLY) { // half months up to today, and every part of the setup fee that is left
        foreach (biweekly_invoices($c, '2000-01-01', max(date('Y-m-d'), $c['BalanceDue1'] && no_deposit($c) ? biweekly_day((string) $c['BalanceDue1'], setup_parts($c)) : '')) as $b) {
            foreach ($b['lines'] as $l) {
                if (!$l['billed'] && ($l['Source1'] === 'Setup' || $b['day'] <= date('Y-m-d'))) {
                    $unbilled[] = ['item' => $l['Description1'], 'amount' => $l['Amount1']];
                }
            }
        }
    }
    if (dcmp((string) $c['Setup1'], '0') > 0 && !no_deposit($c)) {
        if (!contract_invoice($ctrId, 'Setup Deposit')) {
            $unbilled[] = ['item' => 'Setup deposit', 'amount' => deposit_of($c)];
        }
        if (!contract_invoice($ctrId, 'Setup Balance') && dcmp(dsub((string) $c['Setup1'], deposit_of($c)), '0') > 0) {
            $unbilled[] = ['item' => 'Setup balance', 'amount' => dsub((string) $c['Setup1'], deposit_of($c))];
        }
    }
    if ($c['MonthlyStart1'] && dcmp((string) $c['MRR1'], '0') > 0 && in_array($c['Frequency1'], ['Monthly', 'Quarterly'], true)) {
        $end = min((string) ($c['End1'] ?: date('Y-m-d')), date('Y-m-d'));
        for ($m = substr((string) $c['MonthlyStart1'], 0, 7); $m <= substr($end, 0, 7); $m = date('Y-m', strtotime("$m-01 +1 month"))) {
            $billed = db_val("SELECT 1 FROM cfo_invoices_tb1 WHERE CTRid1 = ? AND Type1 = 'Monthly' AND Period1 = ? AND Status1 <> 'Void' LIMIT 1", [$ctrId, $m]);
            $months = (int) db_val("SELECT PERIOD_DIFF(?, DATE_FORMAT(?, '%Y%m'))", [str_replace('-', '', $m), $c['MonthlyStart1']]);
            if (!$billed && ($c['Frequency1'] === 'Monthly' || $months % 3 === 0)) {
                $unbilled[] = ['item' => "Monthly fee $m", 'amount' => $c['Frequency1'] === 'Quarterly' ? dpct((string) $c['MRR1'], '300') : (string) $c['MRR1']];
            }
        }
    }
    foreach (db_all("SELECT d.DLVid1, d.Title1, d.Amount1 FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 WHERE p.CTRid1 = ? AND d.Milestone1 = 1 AND d.Status1 = 'Completed' AND d.Amount1 > 0", [$ctrId]) as $d) {
        if (!already_billed('coo_deliverables_tb1:' . $d['DLVid1'])) {
            $unbilled[] = ['item' => 'Milestone: ' . $d['Title1'], 'amount' => $d['Amount1']];
        }
    }
    $com = db_all("SELECT m.COMid1, m.Type1, m.Amount1, m.Status1 FROM cfo_commissions_tb1 m JOIN cfo_invoices_tb1 i ON i.INVid1 = m.INVid1 WHERE i.CTRid1 = ? AND m.Status1 IN ('Pending','Eligible','Approved')", [$ctrId]);
    $last = db_one("SELECT n.Body1, n.NOTdate1, u.Unamefull1 AS Author FROM notes_tb1 n JOIN users_tb1 u ON u.Uid1 = n.Uid1 WHERE n.Ref1 = ? AND n.Type1 = 'Review' AND n.Body1 LIKE 'FINAL RECONCILIATION%' ORDER BY n.NOTid1 DESC LIMIT 1", ["cgo_contracts_tb1:$ctrId"]);
    return ['contract' => $c, 'openInvoices' => $open, 'openTotal' => array_reduce($open, fn ($s, $i) => dadd($s, (string) $i['Balance1']), '0.00'), 'unbilled' => $unbilled,
        'unbilledTotal' => array_reduce($unbilled, fn ($s, $u) => dadd($s, (string) $u['amount']), '0.00'), 'sdt' => sdt_for((int) $c['CLIid1']), 'commissions' => $com, 'lastRecorded' => $last,
        'clear' => !$open && !$unbilled && !$com];
}

try {
    $a = action(['list', 'collections', 'reminders', 'sdt', 'ended', 'reconcile', 'payqr', 'plans'], ['record', 'reminder', 'escalate', 'reconcile_record', 'payqr_set', 'plan_verify']);
    $in = input();

    switch ($a) {
        case 'list':
            require_perm('cfo.collections.view');
            $p = list_paging(['paid' => 'p.Paid1', 'amount' => 'p.Amount1', 'method' => 'p.Method1', 'company' => 'v.Company1'], 'p.Paid1 DESC, p.PAYid1 DESC');
            [$sw, $sp] = inv_scope();
            $w = [$sw];
            $params = $sp;
            if ($qq = trim((string) q('q', ''))) {
                $w[] = '(i.No1 LIKE ? OR v.Company1 LIKE ? OR p.Reference1 LIKE ?)';
                array_push($params, "%$qq%", "%$qq%", "%$qq%");
            }
            if (in_array(q('Method1'), PAY_METHODS, true)) {
                $w[] = 'p.Method1 = ?';
                $params[] = q('Method1');
            }
            if (period_ok((string) q('period', ''))) {
                $w[] = "DATE_FORMAT(p.Paid1, '%Y-%m') = ?";
                $params[] = q('period');
            }
            $res = paged('p.*, i.No1 AS InvoiceNo, i.Type1 AS InvoiceType, i.Status1 AS InvoiceStatus, v.Company1, v.CLIid1, u.Unamefull1 AS RecordedBy',
                'FROM cfo_payments_tb1 p JOIN cfo_invoices_tb1 i ON i.INVid1 = p.INVid1 JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 JOIN users_tb1 u ON u.Uid1 = p.Uid1 WHERE ' . implode(' AND ', $w), $params, $p);
            json_out($res);

        case 'collections':
            require_perm('cfo.collections.view');
            $asOf = date('Y-m-d');
            $ag = aging($asOf, inv_scope());
            $rev90 = dsql("SELECT COALESCE(SUM(Total1), 0) FROM cfo_invoices_tb1 WHERE Status1 NOT IN ('Draft','Void') AND Issue1 > DATE_SUB(?, INTERVAL 90 DAY) AND Issue1 <= ?", [$asOf, $asOf]);
            $dso = dcmp($rev90, '0') > 0 ? (int) db_val('SELECT ROUND(CAST(? AS DECIMAL(18,2)) / CAST(? AS DECIMAL(18,2)) * 90)', [$ag['buckets']['total'], $rev90]) : null;
            $overdue = array_values(array_filter($ag['rows'], fn ($r) => (int) $r['daysLate'] > 0));
            usort($overdue, fn ($x, $y) => (int) $y['daysLate'] <=> (int) $x['daysLate']);
            foreach ($overdue as &$r) {
                $r['promise'] = promise_of((int) $r['INVid1'], (string) $r['Open1']);
                $r['reminders'] = (int) db_val("SELECT COUNT(*) FROM notes_tb1 WHERE Ref1 = ? AND Type1 = 'Reminder'", ['cfo_invoices_tb1:' . $r['INVid1']]);
                $r['escalated'] = db_one("SELECT TSKid1, Status1, Due1 FROM tasks_tb1 WHERE Type1 = 'COLLECTION' AND Ref1 = ? ORDER BY TSKid1 DESC LIMIT 1", ['cfo_invoices_tb1:' . $r['INVid1']]);
                $r['AcctName'] = $r['AcctUid1'] ? db_val('SELECT Unamefull1 FROM users_tb1 WHERE Uid1 = ?', [$r['AcctUid1']]) : null;
                $r['rag'] = ($r['promise']['broken'] ?? false) || (int) $r['daysLate'] > 60 ? 'R' : ((int) $r['daysLate'] > 30 ? 'A' : 'G');
            }
            unset($r);
            $trend = [];
            for ($k = 7; $k >= 0; $k--) {
                $d = date('Y-m-d', strtotime("-$k weeks"));
                $trend[] = ['asOf' => $d] + aging($d, inv_scope())['buckets'];
            }
            json_out(['asOf' => $asOf, 'buckets' => $ag['buckets'], 'dso' => $dso, 'revenue90' => $rev90, 'overdue' => array_slice($overdue, 0, 50), 'trend' => $trend,
                'promisesDue' => db_all("SELECT n.NOTid1, n.Ref1, n.Due1, n.Body1, i.No1, i.Balance1, v.Company1 FROM notes_tb1 n JOIN cfo_invoices_tb1 i ON n.Ref1 = CONCAT('cfo_invoices_tb1:', i.INVid1)
                                          JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 WHERE n.Type1 = 'Reminder' AND n.Due1 IS NOT NULL AND n.Due1 <= CURDATE() AND i.Balance1 > 0 AND i.Status1 IN ('Approved','Sent','Partially Paid')
                                            AND n.NOTid1 = (SELECT MAX(n2.NOTid1) FROM notes_tb1 n2 WHERE n2.Ref1 = n.Ref1 AND n2.Type1 = 'Reminder') ORDER BY n.Due1")]);

        case 'reminders':
            require_perm('cfo.collections.view');
            [$sw, $sp] = inv_scope();
            json_out(db_all("SELECT n.NOTid1, n.Ref1, n.Body1, n.Due1, n.NOTdate1, u.Unamefull1 AS Author, i.INVid1, i.No1, i.Balance1, v.Company1
                               FROM notes_tb1 n JOIN cfo_invoices_tb1 i ON n.Ref1 = CONCAT('cfo_invoices_tb1:', i.INVid1) JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 JOIN users_tb1 u ON u.Uid1 = n.Uid1
                              WHERE n.Type1 = 'Reminder' AND $sw ORDER BY n.NOTid1 DESC LIMIT 200", $sp));

        case 'sdt':
            require_any(['cfo.commissions.view', 'cfo.collections.view']);
            $rows = db_all('SELECT p.PTRid1, p.Code1, p.Name1, c.CLIid1, c.Company1, c.Code1 AS ClientCode FROM cgo_clients_tb1 c LEFT JOIN cgo_partners_tb1 p ON p.CLIid1 = c.CLIid1
                              WHERE p.PTRid1 IS NOT NULL OR EXISTS (SELECT 1 FROM cfo_commissions_tb1 m WHERE m.RefCLIid1 = c.CLIid1 AND m.Status1 = \'Paid\') ORDER BY p.Code1 IS NULL, p.Code1, c.Code1');
            foreach ($rows as &$r) {
                $r += sdt_balance((int) $r['CLIid1']);
                $r['ledger'] = array_merge(
                    db_all("SELECT 'ISSUED' AS kind, m.PaidOn1 AS Date1, m.Amount1, CONCAT('COM-', m.COMid1, ' ', m.Type1) AS Ref FROM cfo_commissions_tb1 m WHERE (m.PTRid1 = ? OR m.RefCLIid1 = ?) AND m.PayAs1 = 'SDT' AND m.Status1 = 'Paid'", [$r['PTRid1'], $r['CLIid1']]),
                    db_all("SELECT 'REDEEMED' AS kind, p.Paid1 AS Date1, p.Amount1, i.No1 AS Ref FROM cfo_payments_tb1 p JOIN cfo_invoices_tb1 i ON i.INVid1 = p.INVid1 JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 WHERE v.CLIid1 = ? AND p.Method1 = 'SDT'", [$r['CLIid1']]));
                usort($r['ledger'], fn ($a, $b) => strcmp((string) $a['Date1'], (string) $b['Date1']));
            }
            unset($r);
            json_out($rows);

        case 'ended':
            require_perm('cfo.collections.view');
            [$sw, $sp] = inv_scope();
            $rows = db_all("SELECT v.CTRid1, v.No1, v.Company1, v.End1, v.Status1, v.EndReason1 FROM vw_contracts1 v WHERE v.Status1 IN ('Ended', 'Cancelled') AND $sw ORDER BY v.End1 DESC", $sp);
            foreach ($rows as &$r) {
                $rc = reconciliation((int) $r['CTRid1']);
                $r += ['openTotal' => $rc['openTotal'], 'unbilledTotal' => $rc['unbilledTotal'], 'sdtBalance' => $rc['sdt']['balance'] ?? null, 'clear' => $rc['clear'], 'recorded' => $rc['lastRecorded']['NOTdate1'] ?? null];
            }
            unset($r);
            json_out($rows);

        case 'reconcile':
            require_perm('cfo.collections.view');
            json_out(reconciliation(req_id()));

        case 'record':
            require_perm('cfo.payments.verify');
            $v = validate($in, ['INVid1' => ['int', 1, null, true], 'Paid1' => ['date', true], 'Amount1' => ['money', true], 'Method1' => ['enum', PAY_METHODS, true], 'Reference1' => ['str', 100, false]]);
            $v['Reference1'] = safe_reference($v['Reference1'] ?? null);
            $i = invoice_get((int) $v['INVid1']);
            if (!in_array($i['Status1'], INV_OPEN, true)) {
                json_error("INVOICE IS {$i['Status1']} // PAYMENTS ARE RECORDED ON APPROVED, SENT OR PARTIALLY PAID INVOICES", 409);
            }
            if (!other_or_one_person((int) $i['Uid1'])) {
                json_error('THE INVOICE CREATOR CANNOT RECORD ITS PAYMENT // SEGREGATION OF DUTIES', 403);
            }
            if ($v['Paid1'] > date('Y-m-d')) {
                json_error('PAYMENT DATE IS IN THE FUTURE', 422);
            }
            guard_period($v['Paid1'], 'A PAYMENT');
            if (dcmp($v['Amount1'], '0') <= 0) {
                json_error('AMOUNT MUST BE ABOVE ZERO', 422);
            }
            if (dcmp($v['Amount1'], (string) $i['Balance1']) > 0) {
                json_error("AMOUNT IS ABOVE THE BALANCE ({$i['Balance1']}) // NO OVERPAYMENTS", 409);
            }
            if ($v['Method1'] !== 'SDT' && !$v['Reference1']) {
                json_error('REFERENCE1 IS REQUIRED (TRANSFER ID) // IT MATCHES THE PAYMENT TO THE BANK LEDGER', 422);
            }
            $out = db_tx(function () use ($v, $i) {
                if ($v['Method1'] === 'SDT') {
                    $sdt = sdt_balance((int) $i['CLIid1'], (int) $i['INVid1']);
                    if (dcmp($v['Amount1'], (string) $sdt['usable']) > 0) {
                        json_error("SDT USABLE ON THIS INVOICE IS {$sdt['usable']}" . (!$sdt['nextPackage'] && dcmp((string) $sdt['referral'], '0') > 0
                            ? " // THE CLIENT REFERRAL TOKENS ({$sdt['referral']}) ARE ONLY FOR THE SETUP INVOICES OF ANOTHER SERVICE" : " // SDT ONLY UP TO THE CLIENT'S BALANCE"), 409);
                    }
                }
                $pid = db_insert('cfo_payments_tb1', ['Uid1' => me_id(), 'INVid1' => $i['INVid1'], 'Paid1' => $v['Paid1'], 'Amount1' => $v['Amount1'], 'Method1' => $v['Method1'], 'Reference1' => $v['Reference1'] ?? ($v['Method1'] === 'SDT' ? 'SDT redemption' : null)]);
                $new = invoice_apply_payments((int) $i['INVid1']);
                audit('PAYMENT', 'cfo_invoices_tb1:' . $i['INVid1'], ['Paid1' => $i['Paid1'], 'Balance1' => $i['Balance1'], 'Status1' => $i['Status1']],
                    ['PAYid1' => $pid, 'Amount1' => $v['Amount1'], 'Method1' => $v['Method1'], 'Paid1' => $new['Paid1'], 'Balance1' => $new['Balance1'], 'Status1' => $new['Status1']] + same_person_mark((int) $i['Uid1']));
                $made = $new['Status1'] !== 'Paid' ? [] : ($i['Type1'] === 'Setup Deposit' ? on_deposit_paid($new) : on_setup_share_paid($new));
                return ['PAYid1' => $pid, 'invoice' => $new, 'created' => $made];
            });
            $msg = "PAYMENT RECORDED // {$i['No1']} " . strtoupper($out['invoice']['Status1']) . ', BALANCE ' . $out['invoice']['Balance1'];
            // the client's "I'VE PAID" notice or token request is answered by this payment; after a part payment they can send the next notice
            foreach (db_all("SELECT TSKid1, Title1 FROM tasks_tb1 WHERE Type1 = 'COLLECTION' AND ToSys1 = 'cfo' AND FromSys1 = 'portal' AND Ref1 = ? AND Status1 = 'Open'", ['cfo_invoices_tb1:' . $i['INVid1']]) as $t) {
                if ($out['invoice']['Status1'] !== 'Paid' && str_starts_with((string) $t['Title1'], SDT_ASK) !== ($v['Method1'] === 'SDT')) {
                    continue; // tokens answer a token request, money answers a payment notice
                }
                task_set_status((int) $t['TSKid1'], 'Done', 'Closed by RECORD PAYMENT (PAY-' . $out['PAYid1'] . ')');
            }
            if ($out['invoice']['Status1'] === 'Paid' && $i['Type1'] === 'Setup Deposit') { // started before payment: the follow-up is finished
                foreach (db_all("SELECT TSKid1 FROM tasks_tb1 WHERE Type1 = 'COLLECTION' AND ToSys1 = 'cfo' AND FromSys1 = 'cfo' AND Ref1 = ? AND Status1 = 'Open'", ['cgo_contracts_tb1:' . $i['CTRid1']]) as $t) {
                    task_set_status((int) $t['TSKid1'], 'Done', 'Deposit paid in full (PAY-' . $out['PAYid1'] . ')');
                }
            }
            if ($out['created']) {
                $msg .= ($i['Type1'] === BIWEEKLY ? ' // HALF OF THE SETUP FEE PAID: ' : ' // DEPOSIT VERIFIED: ') . implode(', ', $out['created']);
            }
            json_out($out + ['message' => $msg]);

        case 'reminder':
            require_perm('cfo.collections.manage');
            $v = validate($in, ['INVid1' => ['int', 1, null, true], 'Body1' => ['text', 2000, true], 'Due1' => ['date', false]]);
            $i = invoice_get((int) $v['INVid1']);
            if (!in_array($i['Status1'], INV_OPEN, true)) {
                json_error("INVOICE IS {$i['Status1']}", 409);
            }
            if (!empty($v['Due1']) && $v['Due1'] < date('Y-m-d')) {
                json_error('A PROMISE-TO-PAY DATE CANNOT BE IN THE PAST', 422);
            }
            $row = ['Uid1' => me_id(), 'Ref1' => 'cfo_invoices_tb1:' . $i['INVid1'], 'Type1' => 'Reminder', 'Body1' => $v['Body1'], 'Due1' => $v['Due1'] ?? null];
            $nid = db_insert('notes_tb1', $row);
            audit('CREATE', "notes_tb1:$nid", null, $row);
            json_out(['NOTid1' => $nid, 'message' => empty($v['Due1']) ? 'REMINDER LOGGED' : 'PROMISE TO PAY LOGGED FOR ' . $v['Due1']]);

        case 'escalate':
            require_perm('cfo.collections.manage');
            $v = validate($in, ['INVid1' => ['int', 1, null, true], 'Note1' => ['text', 2000, true]]);
            $i = invoice_get((int) $v['INVid1']);
            if (!in_array($i['Status1'], INV_OPEN, true) || dcmp((string) $i['Balance1'], '0') <= 0) {
                json_error('NOTHING TO COLLECT ON THIS INVOICE', 409);
            }
            $ref = 'cfo_invoices_tb1:' . $i['INVid1'];
            if (task_open_exists('COLLECTION', $ref, 'cgo')) {
                json_error('A COLLECTION TASK IS ALREADY OPEN FOR THIS INVOICE', 409);
            }
            $late = (int) db_val('SELECT DATEDIFF(CURDATE(), ?)', [$i['Due1']]);
            $tid = task_create('COLLECTION', 'cgo', $ref, "COLLECTION // {$i['No1']} {$i['Company1']} " . ($late > 0 ? "$late DAYS LATE" : 'DUE') . " · balance {$i['Balance1']}",
                $i['AcctUid1'] ? (int) $i['AcctUid1'] : null, $i['AcctUid1'] ? null : 'ACCTMGR', add_business_days(date('Y-m-d'), 2), null, $v['Note1']);
            json_out(['TSKid1' => $tid, 'message' => 'ESCALATED // COLLECTION TASK SENT TO THE ACCOUNT MANAGER (CGO)']);

        case 'plans':
            // Growth Partner Standard plan payments (US$100, Manual sec 4.2) sent from the Partner portal.
            // Never commissionable. VERIFY applies the term: first payment / upgrade +27 months, renewal +2 years stacked.
            require_perm('cfo.collections.view');
            $rows = db_all("SELECT t.PTMid1, t.PTRid1, t.Amount1, t.Method1, t.Reference1, t.Paid1, t.Status1, t.Before1, t.After1, t.Note1, t.PTMdate1,
                                   p.Code1 AS PartnerCode, p.Name1 AS PartnerName, p.Tier1, p.Expires1, a.Unamefull1 AS VerifiedBy
                              FROM cgo_partner_terms_tb1 t JOIN cgo_partners_tb1 p ON p.PTRid1 = t.PTRid1 LEFT JOIN users_tb1 a ON a.Uid1 = t.ApproveUid1
                             WHERE t.Kind1 = 'Plan Payment' AND (t.Status1 = 'Pending' OR t.PTMdate1 >= DATE_SUB(NOW(), INTERVAL 90 DAY))
                             ORDER BY t.Status1 = 'Pending' DESC, t.PTMid1 DESC");
            foreach ($rows as &$r) {
                $r['state'] = ptr_state($r);
                $r['wouldExpire'] = $r['Status1'] === 'Pending' ? ptr_new_expiry($r, 'Standard') : null; // preview
            }
            unset($r);
            json_out(['rows' => $rows, 'fee' => setting('cgo.standard_plan_fee', '100.00'), 'canVerify' => can('cfo.payments.verify')]);

        case 'plan_verify':
            require_perm('cfo.payments.verify');
            $v = validate($in, ['Decision1' => ['enum', ['Approved', 'Rejected'], true], 'Note1' => ['text', 300, false]]);
            $t = db_one("SELECT * FROM cgo_partner_terms_tb1 WHERE PTMid1 = ? AND Kind1 = 'Plan Payment'", [req_id()]) ?? json_error('PLAN PAYMENT NOT FOUND', 404);
            if ($t['Status1'] !== 'Pending') {
                json_error("PLAN PAYMENT IS {$t['Status1']}", 409);
            }
            if ((int) $t['Uid1'] === me_id()) {
                json_error('NO SELF-APPROVAL', 403);
            }
            if ($v['Decision1'] === 'Rejected' && empty($v['Note1'])) {
                json_error('TELL THE PARTNER WHY (E.G. NO MATCHING TRANSFER FOUND)', 422);
            }
            $out = db_tx(function () use ($t, $v) {
                $ref = 'cgo_partner_terms_tb1:' . $t['PTMid1'];
                if ($v['Decision1'] === 'Approved') {
                    $after = ptr_plan_apply($t, me_id());
                    $msg = 'PLAN PAYMENT VERIFIED // STANDARD TERM NOW ENDS ' . substr($after, 0, 10);
                } else {
                    $upd = ['Status1' => 'Rejected', 'ApproveUid1' => me_id(), 'Note1' => mb_substr('REJECTED: ' . $v['Note1'], 0, 300)];
                    db_update('cgo_partner_terms_tb1', 'PTMid1', (int) $t['PTMid1'], $upd);
                    audit('REJECT', $ref, ['Status1' => 'Pending'], $upd);
                    $msg = 'PLAN PAYMENT REJECTED // THE PARTNER SEES YOUR REASON';
                }
                foreach (db_all("SELECT TSKid1 FROM tasks_tb1 WHERE Type1 = 'COLLECTION' AND ToSys1 = 'cfo' AND Ref1 = ? AND Status1 = 'Open'", [$ref]) as $k) {
                    task_set_status((int) $k['TSKid1'], 'Done', $msg);
                }
                return $msg;
            });
            json_out(['message' => $out]);

        case 'payqr':
            require_perm('cfo.collections.view');
            json_out(['methods' => payqr_list(), 'canEdit' => can('cfo.billing.approve')]);

        case 'payqr_set':
            require_perm('cfo.billing.approve');
            $list = payqr_clean($in['methods'] ?? null);
            setting_set(PAYQR_KEY, json_encode($list, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)); // audited by setting_set
            json_out(['methods' => $list, 'message' => $list ? 'PAYMENT QR SAVED // CLIENTS SEE IT ON OPEN INVOICES (PORTAL 04)' : 'PAYMENT QR REMOVED // CLIENTS SEE BANK-TRANSFER WORDING ONLY']);

        case 'reconcile_record':
            require_perm('cfo.collections.manage');
            $id = req_id();
            $rc = reconciliation($id);
            if (!in_array($rc['contract']['Status1'], ['Ended', 'Cancelled'], true)) {
                json_error('FINAL RECONCILIATION IS FOR ENDED OR CANCELLED CONTRACTS', 409);
            }
            $note = validate($in, ['Note1' => ['text', 2000, false]])['Note1'] ?? '';
            $body = 'FINAL RECONCILIATION // open ' . $rc['openTotal'] . ' · unbilled ' . $rc['unbilledTotal'] . ' · unused SDT ' . ($rc['sdt']['balance'] ?? '0.00')
                . ' · open commissions ' . count($rc['commissions']) . ($rc['clear'] ? ' · CLEAR' : ' · ITEMS OPEN') . ($note !== '' ? " // $note" : '');
            $nid = db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => "cgo_contracts_tb1:$id", 'Type1' => 'Review', 'Body1' => $body]);
            audit('RECONCILE', "cgo_contracts_tb1:$id", null, ['NOTid1' => $nid, 'clear' => $rc['clear'], 'open' => $rc['openTotal'], 'unbilled' => $rc['unbilledTotal']]);
            json_out(['NOTid1' => $nid, 'message' => $rc['clear'] ? 'RECONCILED // ACCOUNT CLEAR TO CLOSE' : 'RECONCILIATION RECORDED // ITEMS STILL OPEN']);
    }
} catch (Throwable $e) {
    fail_server($e);
}
