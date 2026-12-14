<?php
// CFO Finance Desk - 04 // COMMISSIONS & SDT (Commission Officer prepares, CFO authorizes). Corporate Policy 49.
//  Created automatically when a Setup Deposit invoice is fully paid (payments.php): Marketing Allocation, Outright
//  (10% of the qualifying deposit), Uni-Level (5% of the Co-Growth Partner's Outright, sponsor only, never deeper),
//  Client Referral (SDT credit to the existing client whose code was used), Staff (cfo.staff_commission_pct > 0). No commission on enrollment, Level 2+ or monthly fees.
//  Pending -> CHECK (deposit paid + attribution valid) -> Eligible -> APPROVE (CFO only, never own) -> MARK PAID (Cash) / ISSUE SDT.
//  PayAs1 = SDT when the partner is also a KAM client (1 SDT = US$1, Service Discount Token, never also paid in cash).
//  The Marketing Allocation is recorded separately from commission processing (no payee, no payout here).
//  v1.3 Growth Partner Program: a TERMINATED partner's lines are never eligible; CHECK of a Pending Outright adds the Qualified
//  Client +3 months; partner cash lines are paid through PAYOUTS (partner request in the Partner portal, US$100 minimum,
//  Wednesday 11:59 PM ET cutoff, Finance pays: Net = Gross - fees - tax). Only partners with no portal login are paid line by line.
declare(strict_types=1);
const APP_SYSTEM = 'cfo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cfo.php';

$user = require_login();

function com_get(int $id): array
{
    return db_one('SELECT m.*, i.No1 AS InvoiceNo, i.Type1 AS InvoiceType, i.Status1 AS InvoiceStatus, CASE WHEN v.DownPct1 = 0 THEN ROUND(v.Setup1 / 2, 2) ELSE i.Total1 END AS Deposit, v.DownPct1, i.CTRid1, v.Company1, v.CLIid1, v.DEALid1, v.No1 AS ContractNo,
                          p.Code1 AS PartnerCode, p.Name1 AS PartnerName, p.Type1 AS PartnerType, p.Status1 AS PartnerStatus, p.CLIid1 AS PartnerClient,
                          rc.Code1 AS RefClientCode, rc.Company1 AS RefClientName,
                          pu.Unamefull1 AS PayeeName, u.Unamefull1 AS CreatedBy, a.Unamefull1 AS ApprovedBy
                     FROM cfo_commissions_tb1 m JOIN cfo_invoices_tb1 i ON i.INVid1 = m.INVid1 JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1
                     LEFT JOIN cgo_partners_tb1 p ON p.PTRid1 = m.PTRid1 LEFT JOIN cgo_clients_tb1 rc ON rc.CLIid1 = m.RefCLIid1 LEFT JOIN users_tb1 pu ON pu.Uid1 = m.PayeeUid1
                     JOIN users_tb1 u ON u.Uid1 = m.Uid1 LEFT JOIN users_tb1 a ON a.Uid1 = m.ApproveUid1 WHERE m.COMid1 = ?', [$id]) ?? json_error('COMMISSION NOT FOUND', 404);
}

function payout(array $m): void
{
    if ($m['Type1'] === 'Marketing Allocation') {
        json_error('THE MARKETING ALLOCATION IS RECORDED SEPARATELY // NO PAYOUT ACTIONS', 409);
    }
}

/** Is the commission still backed by a paid deposit and (for partner lines) a valid attribution? */
function eligibility(array $m): array
{
    $why = [];
    if ($m['InvoiceType'] !== 'Setup Deposit' && !($m['InvoiceType'] === BIWEEKLY && no_deposit($m))) { // no deposit: the invoice that completed half of the setup fee
        $why[] = 'Only Setup Deposit invoices earn commissions';
    }
    if ($m['InvoiceStatus'] !== 'Paid') {
        $why[] = "Deposit invoice {$m['InvoiceNo']} is {$m['InvoiceStatus']}";
    }
    $att = null;
    if (in_array($m['Type1'], ['Outright', 'Uni-Level'], true)) {
        $deal = db_one('SELECT * FROM cgo_deals_tb1 WHERE DEALid1 = ?', [$m['DEALid1']]);
        $att = $deal ? attribution($deal) : null;
        if (!$att || !$att['valid']) {
            $why[] = $att ? $att['label'] : 'No partner on the deal';
        }
        $pp = $m['PTRid1'] ? db_one('SELECT * FROM cgo_partners_tb1 WHERE PTRid1 = ?', [$m['PTRid1']]) : null;
        if ($pp && ptr_state($pp) === 'terminated') {
            $why[] = "Partner {$pp['Code1']} term ended (terminated after grace)";
        }
    }
    if ($m['Type1'] === CREF_TYPE) {
        $deal = db_one('SELECT * FROM cgo_deals_tb1 WHERE DEALid1 = ?', [$m['DEALid1']]);
        $att = $deal ? cref_rules($deal, (int) $m['INVid1']) : null;
        if (!$att || !$att['valid']) {
            $why[] = $att ? $att['label'] : 'No client referral on the deal';
        }
    }
    return ['ok' => !$why, 'why' => $why, 'attribution' => $att];
}

try {
    $a = action(['list', 'get', 'statement', 'partners', 'payouts'], ['check', 'approve', 'pay', 'issue_sdt', 'reject', 'generate', 'payout_pay', 'payout_reject', 'payout_window']);
    if (in_array($a, ['list', 'payouts'], true)) {
        ptr_sweep(); // forfeit lines of terminated partners, roll up their Co-Growth Partners
    }
    $in = input();

    switch ($a) {
        case 'list':
            require_perm('cfo.commissions.view');
            $p = list_paging(['date' => 'm.COMdate1', 'amount' => 'm.Amount1', 'type' => 'm.Type1', 'status' => 'm.Status1', 'partner' => 'p.Code1'], 'm.COMid1 DESC');
            $w = ['1 = 1'];
            $params = [];
            foreach (['Type1' => COM_TYPES, 'Status1' => COM_STATUSES] as $f => $ok) {
                if (in_array(q($f), $ok, true)) {
                    $w[] = "m.$f = ?";
                    $params[] = q($f);
                }
            }
            if (q('Type1') === 'payouts') {
                $w[] = "m.Type1 <> 'Marketing Allocation'";
            }
            if ($ptr = q_int('PTRid1')) {
                $w[] = 'm.PTRid1 = ?';
                $params[] = $ptr;
            }
            if ($qq = trim((string) q('q', ''))) {
                $w[] = '(i.No1 LIKE ? OR v.Company1 LIKE ? OR p.Code1 LIKE ? OR p.Name1 LIKE ? OR rc.Code1 LIKE ? OR rc.Company1 LIKE ?)';
                array_push($params, "%$qq%", "%$qq%", "%$qq%", "%$qq%", "%$qq%", "%$qq%");
            }
            $base = 'FROM cfo_commissions_tb1 m JOIN cfo_invoices_tb1 i ON i.INVid1 = m.INVid1 JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1
                     LEFT JOIN cgo_partners_tb1 p ON p.PTRid1 = m.PTRid1 LEFT JOIN cgo_clients_tb1 rc ON rc.CLIid1 = m.RefCLIid1 LEFT JOIN users_tb1 pu ON pu.Uid1 = m.PayeeUid1 WHERE ' . implode(' AND ', $w);
            $res = paged('m.*, i.No1 AS InvoiceNo, i.Status1 AS InvoiceStatus, v.Company1, p.Code1 AS PartnerCode, p.Name1 AS PartnerName, rc.Code1 AS RefClientCode, rc.Company1 AS RefClientName, pu.Unamefull1 AS PayeeName', $base, $params, $p);
            $res['summary'] = db_all("SELECT m.Type1, m.Status1, COUNT(*) AS n, SUM(m.Amount1) AS amount FROM cfo_commissions_tb1 m GROUP BY m.Type1, m.Status1 ORDER BY m.Type1, FIELD(m.Status1, 'Pending','Eligible','Approved','Paid','Rejected')");
            json_out($res);

        case 'get':
            require_perm('cfo.commissions.view');
            $m = com_get(req_id());
            $m['eligibility'] = $m['Type1'] === 'Marketing Allocation' ? null : eligibility($m);
            $m['sdt'] = ($sc = $m['PartnerClient'] ?: $m['RefCLIid1']) ? sdt_balance((int) $sc) : null;
            $mine = (int) $m['Uid1'] === me_id();
            $m['can'] = [
                'check'    => can('cfo.commissions.prepare') && $m['Status1'] === 'Pending' && $m['Type1'] !== 'Marketing Allocation',
                'approve'  => can('cfo.commissions.approve') && $m['Status1'] === 'Eligible' && !$mine,
                'pay'      => (can('cfo.commissions.prepare') || can('cfo.commissions.approve')) && $m['Status1'] === 'Approved' && $m['PayAs1'] === 'Cash' && $m['Type1'] !== 'Marketing Allocation',
                'sdt'      => (can('cfo.commissions.prepare') || can('cfo.commissions.approve')) && $m['Status1'] === 'Approved' && $m['PayAs1'] === 'SDT',
                'reject'   => can('cfo.commissions.approve') && in_array($m['Status1'], ['Pending', 'Eligible', 'Approved'], true) && $m['Type1'] !== 'Marketing Allocation',
            ];
            json_out($m);

        case 'partners':
            require_perm('cfo.commissions.view');
            json_out(db_all("SELECT p.PTRid1, p.Code1, p.Name1, p.Type1, p.Status1, (p.CLIid1 IS NOT NULL) AS isClient, COUNT(m.COMid1) AS n,
                                    COALESCE(SUM(CASE WHEN m.Status1 IN ('Pending','Eligible') THEN m.Amount1 END), 0) AS pending,
                                    COALESCE(SUM(CASE WHEN m.Status1 = 'Approved' THEN m.Amount1 END), 0) AS approved,
                                    COALESCE(SUM(CASE WHEN m.Status1 = 'Paid' THEN m.Amount1 END), 0) AS paid
                               FROM cgo_partners_tb1 p LEFT JOIN cfo_commissions_tb1 m ON m.PTRid1 = p.PTRid1 AND m.Type1 IN ('Outright', 'Uni-Level')
                              GROUP BY p.PTRid1, p.Code1, p.Name1, p.Type1, p.Status1, p.CLIid1 ORDER BY p.Code1"));

        case 'statement':
            require_perm('cfo.commissions.view');
            $ptr = db_one('SELECT p.PTRid1, p.Code1, p.Name1, p.Type1, p.Status1, p.CLIid1, s.Code1 AS SponsorCode FROM cgo_partners_tb1 p LEFT JOIN cgo_partners_tb1 s ON s.PTRid1 = p.ParentPTRid1 WHERE p.PTRid1 = ?', [req_id()])
                ?? json_error('PARTNER NOT FOUND', 404);
            $rows = db_all("SELECT m.COMid1, m.Type1, m.Amount1, m.PayAs1, m.Status1, m.PaidOn1, m.COMdate1, m.Reason1, i.No1 AS InvoiceNo, v.Company1
                              FROM cfo_commissions_tb1 m JOIN cfo_invoices_tb1 i ON i.INVid1 = m.INVid1 JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1
                             WHERE m.PTRid1 = ? AND m.Type1 IN ('Outright', 'Uni-Level') ORDER BY m.COMdate1", [$ptr['PTRid1']]);
            $tot = ['pending' => '0.00', 'approved' => '0.00', 'paidCash' => '0.00', 'paidSdt' => '0.00'];
            foreach ($rows as $r) {
                $k = match (true) { $r['Status1'] === 'Paid' && $r['PayAs1'] === 'SDT' => 'paidSdt', $r['Status1'] === 'Paid' => 'paidCash', $r['Status1'] === 'Approved' => 'approved', $r['Status1'] === 'Rejected' => null, default => 'pending' };
                if ($k) {
                    $tot[$k] = dadd($tot[$k], (string) $r['Amount1']);
                }
            }
            audit('PRINT', 'cgo_partners_tb1:' . $ptr['PTRid1'], null, ['statement' => 'cfo']);
            json_out(['partner' => $ptr, 'rows' => $rows, 'totals' => $tot, 'sdt' => $ptr['CLIid1'] ? sdt_balance((int) $ptr['CLIid1']) : null, 'printed' => date('Y-m-d')]);

        case 'check':
            require_perm('cfo.commissions.prepare');
            $m = com_get(req_id());
            payout($m);
            if ($m['Status1'] !== 'Pending') {
                json_error("COMMISSION IS {$m['Status1']}", 409);
            }
            $e = eligibility($m);
            if (!$e['ok']) {
                $upd = ['Reason1' => mb_substr('NOT ELIGIBLE: ' . implode('; ', $e['why']), 0, 200)];
                db_update('cfo_commissions_tb1', 'COMid1', (int) $m['COMid1'], $upd);
                audit('CHECK', 'cfo_commissions_tb1:' . $m['COMid1'], ['Reason1' => $m['Reason1']], $upd);
                json_error('STAYS PENDING // ' . strtoupper(implode('; ', $e['why'])), 409);
            }
            $upd = ['Status1' => 'Eligible'];
            $qc = db_tx(function () use ($m, $upd) {
                db_update('cfo_commissions_tb1', 'COMid1', (int) $m['COMid1'], $upd);
                audit('STATUS', 'cfo_commissions_tb1:' . $m['COMid1'], ['Status1' => 'Pending'], $upd + ['check' => 'deposit paid + attribution valid']);
                // the referral is now a Qualified Client: +3 months on the partner's term (once per deposit)
                return $m['Type1'] === 'Outright' && $m['PTRid1'] ? ptr_qualified_client((int) $m['PTRid1'], 'cfo_invoices_tb1:' . $m['INVid1']) : null;
            });
            json_out(['message' => 'ELIGIBLE // AWAITING CFO APPROVAL' . ($qc ? ' // QUALIFIED CLIENT: PARTNER TERM +3 MONTHS' : '')]);

        case 'approve':
            require_perm('cfo.commissions.approve');
            $m = com_get(req_id());
            payout($m);
            if ($m['Status1'] !== 'Eligible') {
                json_error("COMMISSION IS {$m['Status1']} // ONLY ELIGIBLE COMMISSIONS ARE APPROVED", 409);
            }
            if ((int) $m['Uid1'] === me_id()) {
                json_error('NO SELF-APPROVAL // YOU PREPARED THIS COMMISSION', 403);
            }
            if ((int) $m['PayeeUid1'] === me_id()) {
                json_error('NOBODY APPROVES THEIR OWN PAYMENT', 403);
            }
            $e = eligibility($m);
            if (!$e['ok']) {
                json_error('NO LONGER ELIGIBLE // ' . strtoupper(implode('; ', $e['why'])), 409);
            }
            $upd = ['Status1' => 'Approved', 'ApproveUid1' => me_id()];
            db_update('cfo_commissions_tb1', 'COMid1', (int) $m['COMid1'], $upd);
            audit('APPROVE', 'cfo_commissions_tb1:' . $m['COMid1'], ['Status1' => 'Eligible'], $upd);
            json_out(['message' => 'APPROVED // ' . ($m['PayAs1'] === 'SDT' ? 'ISSUE SDT →' : 'MARK PAID →') . ' NEXT']);

        case 'pay':
        case 'issue_sdt':
            require_any(['cfo.commissions.prepare', 'cfo.commissions.approve']);
            $m = com_get(req_id());
            payout($m);
            if ($m['Status1'] !== 'Approved') {
                json_error("COMMISSION IS {$m['Status1']} // ONLY APPROVED COMMISSIONS ARE PAID", 409);
            }
            $want = $a === 'pay' ? 'Cash' : 'SDT';
            if ($m['PayAs1'] !== $want) {
                json_error($m['PayAs1'] === 'SDT' ? ($m['Type1'] === CREF_TYPE ? 'A CLIENT REFERRAL PAYS IN SERVICE DISCOUNT TOKENS' : 'THIS PARTNER IS ALSO A CLIENT') . ' // SDT ONLY, NEVER CASH' : 'THIS COMMISSION IS PAID IN CASH // SDT ONLY FOR PARTNERS WHO ARE CLIENTS', 409);
            }
            if ((int) $m['PayeeUid1'] === me_id()) {
                json_error('NOBODY PAYS THEMSELVES', 403);
            }
            if ($a === 'pay' && $m['PTRid1'] && ($m['POUid1'] || db_val('SELECT PortalUid1 FROM cgo_partners_tb1 WHERE PTRid1 = ?', [$m['PTRid1']]))) {
                json_error('THIS PARTNER USES THE PARTNER PORTAL // CASH IS PAID THROUGH THEIR PAYOUT REQUEST (PAYOUTS TAB)', 409);
            }
            $date = validate($in, ['PaidOn1' => ['date', true]])['PaidOn1'];
            if ($date > date('Y-m-d')) {
                json_error('PAYMENT DATE IS IN THE FUTURE', 422);
            }
            guard_period($date, 'A COMMISSION PAYOUT');
            $upd = ['Status1' => 'Paid', 'PaidOn1' => $date];
            db_update('cfo_commissions_tb1', 'COMid1', (int) $m['COMid1'], $upd);
            audit($a === 'pay' ? 'PAY' : 'ISSUE_SDT', 'cfo_commissions_tb1:' . $m['COMid1'], ['Status1' => 'Approved'], $upd + ['PayAs1' => $m['PayAs1'], 'Amount1' => $m['Amount1']]);
            json_out(['message' => $a === 'pay' ? 'MARKED PAID (CASH)' : "SDT ISSUED // {$m['Amount1']} SERVICE DISCOUNT TOKENS"]);

        case 'reject':
            require_perm('cfo.commissions.approve');
            $m = com_get(req_id());
            payout($m);
            if (!in_array($m['Status1'], ['Pending', 'Eligible', 'Approved'], true)) {
                json_error("COMMISSION IS {$m['Status1']}", 409);
            }
            if ($m['POUid1']) {
                json_error('THIS LINE IS IN A PAYOUT REQUEST // REJECT THE PAYOUT FIRST', 409);
            }
            $reason = validate($in, ['Note1' => ['text', 190, true]])['Note1'];
            $upd = ['Status1' => 'Rejected', 'Reason1' => 'REJECTED: ' . $reason];
            db_update('cfo_commissions_tb1', 'COMid1', (int) $m['COMid1'], $upd);
            audit('REJECT', 'cfo_commissions_tb1:' . $m['COMid1'], ['Status1' => $m['Status1'], 'Reason1' => $m['Reason1']], $upd);
            json_out(['message' => 'REJECTED']);

        case 'payouts':
            // Growth Partner withdrawals (Manual sec 5) + the weekly window.
            require_perm('cfo.commissions.view');
            $st = in_array(q('Status1'), POU_STATUSES, true) ? q('Status1') : null;
            $rows = db_all('SELECT o.*, p.Code1 AS PartnerCode, p.Name1 AS PartnerName, p.Tier1, p.Kyc1, a.Unamefull1 AS PaidBy,
                                   (SELECT COUNT(*) FROM cfo_commissions_tb1 m WHERE m.POUid1 = o.POUid1) AS LineCount
                              FROM cfo_payouts_tb1 o JOIN cgo_partners_tb1 p ON p.PTRid1 = o.PTRid1 LEFT JOIN users_tb1 a ON a.Uid1 = o.ApproveUid1'
                . ($st ? ' WHERE o.Status1 = ?' : " WHERE o.Status1 = 'Requested' OR o.POUdate1 >= DATE_SUB(NOW(), INTERVAL 60 DAY)") . ' ORDER BY o.Status1 = \'Requested\' DESC, o.POUid1 DESC', $st ? [$st] : []);
            foreach ($rows as &$r) {
                $r['commissions'] = db_all('SELECT m.COMid1, m.Type1, m.Amount1, i.No1 AS InvoiceNo, v.Company1 FROM cfo_commissions_tb1 m JOIN cfo_invoices_tb1 i ON i.INVid1 = m.INVid1 JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 WHERE m.POUid1 = ? ORDER BY m.COMid1', [$r['POUid1']]);
            }
            unset($r);
            $win = payout_window();
            $batch = db_one("SELECT COUNT(*) AS n, COALESCE(SUM(Gross1), 0) AS total, COALESCE(SUM(Status1 <> 'Requested'), 0) AS done, COALESCE(SUM(CASE WHEN Status1 <> 'Requested' THEN Gross1 ELSE 0 END), 0) AS doneTotal
                               FROM cfo_payouts_tb1 WHERE Status1 = 'Requested' OR POUdate1 >= ?", [$win['lastCutoff']]);
            json_out(['rows' => $rows, 'window' => $win, 'batch' => $batch, 'canManage' => can('cfo.payouts.manage')]);

        case 'payout_window':
            require_perm('cfo.payouts.manage');
            $v = validate($in, ['Open1' => ['bool'], 'Note1' => ['text', 300, false]]);
            $open = (bool) ($v['Open1'] ?? false);
            $win = payout_window();
            if ($open === $win['open']) {
                json_error($open ? 'PAYOUTS ARE ALREADY OPEN' : 'PAYOUTS ARE ALREADY CLOSED', 409);
            }
            if ($open && db_val("SELECT 1 FROM cfo_payouts_tb1 WHERE Status1 = 'Requested' AND POUdate1 < ?", [$win['lastCutoff']])) {
                json_error('PAY OR REJECT EVERY REQUEST FROM THE LAST BATCH BEFORE RE-OPENING', 409);
            }
            db_tx(fn () => setting_set($open ? 'cfo.payout_opened_at' : 'cfo.payout_closed_at', date('Y-m-d H:i:s')));
            json_out(['message' => $open ? 'PAYOUTS OPEN // THEY CLOSE AUTOMATICALLY ' . strtoupper(payout_window()['nextLabel']) : 'PAYOUTS CLOSED']);

        case 'payout_pay':
            require_perm('cfo.payouts.manage');
            $o = db_one('SELECT o.*, p.Email1, p.Code1 FROM cfo_payouts_tb1 o JOIN cgo_partners_tb1 p ON p.PTRid1 = o.PTRid1 WHERE o.POUid1 = ?', [req_id()]) ?? json_error('PAYOUT NOT FOUND', 404);
            if ($o['Status1'] !== 'Requested') {
                json_error("PAYOUT IS {$o['Status1']}", 409);
            }
            if ($o['Email1'] && strtolower((string) $o['Email1']) === strtolower((string) ($user['Uemail1'] ?? ''))) {
                json_error('NOBODY PAYS THEMSELVES', 403);
            }
            $v = validate($in, ['Fee1' => ['money', false], 'Tax1' => ['money', false], 'Reference1' => ['str', 60, true], 'PaidOn1' => ['date', true]]);
            if ($v['PaidOn1'] > date('Y-m-d')) {
                json_error('PAYMENT DATE IS IN THE FUTURE', 422);
            }
            guard_period($v['PaidOn1'], 'A PARTNER PAYOUT');
            $fee = $v['Fee1'] ?? '0.00';
            $tax = $v['Tax1'] ?? '0.00';
            $net = pp_dec('CAST(? AS DECIMAL(18,2)) - CAST(? AS DECIMAL(18,2)) - CAST(? AS DECIMAL(18,2))', [$o['Gross1'], $fee, $tax]);
            if (dcmp($net, '0') < 0) {
                json_error("FEES AND TAX CAN'T BE MORE THAN THE PAYOUT", 422);
            }
            db_tx(function () use ($o, $v, $fee, $tax, $net) {
                $paidAt = $v['PaidOn1'] === date('Y-m-d') ? date('Y-m-d H:i:s') : $v['PaidOn1'] . ' 23:59:00';
                $upd = ['Status1' => 'Paid', 'Fee1' => $fee, 'Tax1' => $tax, 'Net1' => $net, 'Reference1' => $v['Reference1'], 'PaidOn1' => $paidAt, 'ApproveUid1' => me_id()];
                db_update('cfo_payouts_tb1', 'POUid1', (int) $o['POUid1'], $upd);
                foreach (db_all("SELECT COMid1 FROM cfo_commissions_tb1 WHERE POUid1 = ? AND Status1 = 'Approved' FOR UPDATE", [$o['POUid1']]) as $c) {
                    db_update('cfo_commissions_tb1', 'COMid1', (int) $c['COMid1'], ['Status1' => 'Paid', 'PaidOn1' => $v['PaidOn1']]);
                    audit('PAY', 'cfo_commissions_tb1:' . $c['COMid1'], ['Status1' => 'Approved'], ['Status1' => 'Paid', 'POUid1' => (int) $o['POUid1']]);
                }
                audit('PAY', 'cfo_payouts_tb1:' . $o['POUid1'], ['Status1' => 'Requested'], $upd);
            });
            json_out(['message' => "PAYOUT PAID // GROSS {$o['Gross1']} - FEES $fee - TAX $tax = NET $net"]);

        case 'payout_reject':
            require_perm('cfo.payouts.manage');
            $o = db_one('SELECT * FROM cfo_payouts_tb1 WHERE POUid1 = ?', [req_id()]) ?? json_error('PAYOUT NOT FOUND', 404);
            if ($o['Status1'] !== 'Requested') {
                json_error("PAYOUT IS {$o['Status1']}", 409);
            }
            $reason = validate($in, ['Note1' => ['text', 190, true]])['Note1'];
            db_tx(function () use ($o, $reason) {
                $n = db_exec('UPDATE cfo_commissions_tb1 SET POUid1 = NULL WHERE POUid1 = ?', [$o['POUid1']]); // back to the partner's balance
                $upd = ['Status1' => 'Rejected', 'Reason1' => mb_substr($reason, 0, 200), 'ApproveUid1' => me_id()];
                db_update('cfo_payouts_tb1', 'POUid1', (int) $o['POUid1'], $upd);
                audit('REJECT', 'cfo_payouts_tb1:' . $o['POUid1'], ['Status1' => 'Requested'], $upd + ['linesReturned' => $n]);
            });
            json_out(['message' => 'PAYOUT REJECTED // THE AMOUNT IS BACK IN THE PARTNER BALANCE']);

        case 'generate':
            require_perm('cfo.commissions.prepare');
            $inv = db_one('SELECT * FROM cfo_invoices_tb1 WHERE INVid1 = ?', [validate($in, ['INVid1' => ['int', 1, null, true]])['INVid1']]) ?? json_error('INVOICE NOT FOUND', 404);
            if (!in_array($inv['Type1'], ['Setup Deposit', BIWEEKLY], true) || $inv['Status1'] !== 'Paid') {
                json_error('ONLY A FULLY PAID SETUP DEPOSIT EARNS AN ALLOCATION OR COMMISSIONS', 409);
            }
            $made = db_tx(fn () => $inv['Type1'] === BIWEEKLY ? on_setup_share_paid($inv) : on_deposit_paid($inv));
            json_out(['created' => $made, 'message' => $made ? 'RECORDED // ' . implode(', ', $made) : 'NOTHING NEW // ALREADY RECORDED']);
    }
} catch (Throwable $e) {
    fail_server($e);
}
