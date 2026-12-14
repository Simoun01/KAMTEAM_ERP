<?php
// Partner portal - 03 // EARNINGS & PAYOUTS (Manual sec 3 and 5).
//  GET  get     -> commission lines (amounts only after CFO approval), balance, payout window, why a payout is blocked, history.
//  POST request -> one payout of every withdrawable line (Approved cash Outright + Uni-Level, Basic batch rule applied).
//                  US$100 minimum, ID verified, active term (Standard: or grace), window open (cutoff Wednesday 11:59 PM ET).
//                  Bank details: bank name + LAST 4 DIGITS only; Finance confirms the full details with the partner directly.
declare(strict_types=1);
const APP_SYSTEM = 'partner';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_partner.php';

try {
    $a = action(['get'], ['request']);
    $in = input();
    $p = partner_me();

    if ($a === 'request') {
        $out = db_tx(function () use ($in) {
            $p = db_one('SELECT * FROM cgo_partners_tb1 WHERE PTRid1 = ? FOR UPDATE', [ptr_me_id()]);
            $win = payout_window();
            $bal = payout_balance($p);
            if ($why = payout_blocker($p, $win, $bal)) {
                json_error($why, 409);
            }
            $to = payout_hint($in);
            if (empty($in['Confirm1'])) {
                json_error('CONFIRM THAT THE PAYOUT DETAILS ARE CORRECT // KAM TEAM IS NOT RESPONSIBLE FOR PAYMENTS SENT TO WRONG DETAILS', 422);
            }
            $ids = $bal['comIds'];
            $gross = pp_dec('(SELECT COALESCE(SUM(Amount1), 0) FROM cfo_commissions_tb1 WHERE COMid1 IN (' . implode(',', $ids) . ") AND Status1 = 'Approved' AND POUid1 IS NULL)");
            $row = $to + ['Uid1' => me_id(), 'PTRid1' => (int) $p['PTRid1'], 'Gross1' => $gross, 'Net1' => $gross, 'Cutoff1' => $win['nextCutoff'], 'Status1' => 'Requested'];
            $id = db_insert('cfo_payouts_tb1', $row);
            $n = db_exec('UPDATE cfo_commissions_tb1 SET POUid1 = ? WHERE COMid1 IN (' . implode(',', $ids) . ") AND Status1 = 'Approved' AND POUid1 IS NULL", [$id]);
            audit('CREATE', "cfo_payouts_tb1:$id", null, $row + ['lines' => $n]);
            return ['POUid1' => $id, 'gross' => $gross];
        });
        json_out($out + ['message' => 'PAYOUT REQUESTED // US$' . $out['gross'] . ' GROSS. FINANCE PROCESSES IT AFTER THE WEDNESDAY CUTOFF, WITHIN 2-3 BUSINESS DAYS. NET = GROSS - FEES - TAX WITHHELD.']);
    }

    $rows = db_all("SELECT m.COMid1, m.Type1, m.PayAs1, m.Status1, m.Amount1, m.PaidOn1, m.POUid1, m.COMdate1, i.No1 AS InvoiceNo, v.Company1
                      FROM cfo_commissions_tb1 m JOIN cfo_invoices_tb1 i ON i.INVid1 = m.INVid1 JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1
                     WHERE m.PTRid1 = ? AND m.Type1 IN ('Outright','Uni-Level') ORDER BY m.COMdate1 DESC", [$p['PTRid1']]);
    foreach ($rows as &$r) {
        if (!in_array($r['Status1'], ['Approved', 'Paid'], true)) {
            $r['Amount1'] = null; // never show a promised amount before the CFO approves it
        }
        if ($r['Status1'] === 'Rejected') {
            $r['why'] = (string) db_val('SELECT Reason1 FROM cfo_commissions_tb1 WHERE COMid1 = ?', [$r['COMid1']]);
            $r['why'] = str_starts_with($r['why'], 'FORFEITED') || str_starts_with($r['why'], 'NO COMMISSION') ? $r['why'] : 'Not eligible';
        }
    }
    unset($r);
    $win = payout_window();
    $bal = payout_balance($p);
    $blocker = payout_blocker($p, $win, $bal);
    unset($bal['comIds']);
    json_out([
        'lines' => $rows, 'balance' => $bal, 'window' => $win, 'blocker' => $blocker, 'tier' => $p['Tier1'], 'kyc' => $p['Kyc1'],
        'payouts' => db_all('SELECT POUid1, Gross1, Fee1, Tax1, Net1, Method1, Country1, Hint1, Status1, PaidOn1, Reference1, Reason1, POUdate1 FROM cfo_payouts_tb1 WHERE PTRid1 = ? ORDER BY POUid1 DESC', [$p['PTRid1']]),
        'methods' => ['bank' => PAYOUT_BANK_COUNTRIES, 'usdt' => PAYOUT_NETWORKS],
    ]);
} catch (Throwable $e) {
    fail_server($e);
}
