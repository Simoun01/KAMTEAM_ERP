<?php
// Client Portal - 04 // INVOICES: Sent / Partially Paid / Paid invoices with payments (method and date only, never account
// or card numbers) and the SDT balance (referral credit, or partner SDT if the client is also a growth partner).
//  PAY: KAM TEAM's payment QR codes / links (set by the CFO, settings cfo.payment.qr) for open invoices, and the client's
//  "I'VE PAID" notice -> a COLLECTION task for the Collection Officer (CFO). The notice changes nothing on the invoice:
//  Finance checks the bank and records the payment. Never a card number or a full bank account number.
declare(strict_types=1);
const APP_SYSTEM = 'portal';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_portal.php';
require_once __DIR__ . '/../../shared/payqr.php';

try {
    $a = action(['list'], ['paid']);
    $in = input();
    portal_client();
    if ($a === 'paid') {
        $v = validate($in, ['INVid1' => ['int', 1, null, true], 'Paid1' => ['date', true], 'Amount1' => ['money', true], 'Method1' => ['str', 40, true], 'Reference1' => ['str', 100, true]]);
        $i = db_one("SELECT i.INVid1, i.No1, i.Issue1, i.Balance1, i.Status1, c.Company1 FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = v.CLIid1
                      WHERE i.INVid1 = ? AND v.CLIid1 = ? AND i.Status1 IN ('Sent','Partially Paid','Paid')", [$v['INVid1'], cli_id()]) ?? json_error('NOT FOUND', 404);
        if ($i['Status1'] === 'Paid' || (int) db_val('SELECT CAST(? AS DECIMAL(18,2)) > 0', [$i['Balance1']]) !== 1) {
            json_error('THIS INVOICE IS ALREADY PAID // THANK YOU', 409);
        }
        if ($v['Paid1'] > date('Y-m-d') || $v['Paid1'] < $i['Issue1']) {
            json_error('PAYMENT DATE MUST BE BETWEEN THE INVOICE DATE AND TODAY', 422);
        }
        if ((int) db_val('SELECT CAST(? AS DECIMAL(18,2)) > 0 AND CAST(? AS DECIMAL(18,2)) <= CAST(? AS DECIMAL(18,2))', [$v['Amount1'], $v['Amount1'], $i['Balance1']]) !== 1) {
            json_error("AMOUNT MUST BE ABOVE ZERO AND NOT MORE THAN THE BALANCE ({$i['Balance1']})", 422);
        }
        if (preg_match_all('/\d/', $v['Reference1']) >= 8 && preg_match('/\d[\d \-]{6,}\d/', $v['Reference1'])) {
            json_error('REFERENCE: PLEASE USE THE TRANSFER OR TRANSACTION ID, NEVER A CARD OR FULL ACCOUNT NUMBER // LAST 4 DIGITS AT MOST', 422);
        }
        $ref = 'cfo_invoices_tb1:' . $i['INVid1'];
        if (task_open_exists('COLLECTION', $ref, 'cfo')) {
            json_error('WE ALREADY HAVE YOUR PAYMENT NOTICE FOR THIS INVOICE // FINANCE IS CHECKING IT', 409);
        }
        $tid = task_create('COLLECTION', 'cfo', $ref, "CLIENT SAYS PAID // {$i['No1']} {$i['Company1']} · {$v['Amount1']} via {$v['Method1']}", null, 'Collection Officer',
            add_business_days(date('Y-m-d'), 1), null, "Client notice from the portal: paid {$v['Paid1']} · amount {$v['Amount1']} · method {$v['Method1']} · reference {$v['Reference1']}. Check the bank, then RECORD PAYMENT (CFO 03). This notice does not change the invoice.");
        json_out(['TSKid1' => $tid, 'message' => 'THANK YOU // FINANCE WILL CHECK THE PAYMENT AND UPDATE THE INVOICE, USUALLY WITHIN 1 BUSINESS DAY']);
    }
    $inv = db_all("SELECT i.INVid1, i.No1, i.Type1, i.Issue1, i.Due1, i.Total1, i.Paid1, i.Balance1, i.Status1, v.No1 AS ContractNo FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1
                    WHERE v.CLIid1 = ? AND i.Status1 IN ('Sent','Partially Paid','Paid') ORDER BY i.Issue1 DESC", [cli_id()]);
    $pays = [];
    if ($inv) {
        $ids = array_map('intval', array_column($inv, 'INVid1'));
        foreach (db_all('SELECT INVid1, Paid1, Amount1, Method1 FROM cfo_payments_tb1 WHERE INVid1 IN (' . implode(',', $ids) . ') ORDER BY Paid1', []) as $p) {
            $pays[$p['INVid1']][] = $p;
        }
    }
    $notices = [];
    if ($inv) {
        foreach (db_all("SELECT Ref1 FROM tasks_tb1 WHERE Type1 = 'COLLECTION' AND ToSys1 = 'cfo' AND FromSys1 = 'portal' AND Status1 = 'Open' AND Ref1 IN (" . implode(',', array_fill(0, count($ids), '?')) . ')', array_map(fn ($x) => "cfo_invoices_tb1:$x", $ids)) as $t) {
            $notices[$t['Ref1']] = true;
        }
    }
    foreach ($inv as &$i) {
        $i['payments'] = $pays[$i['INVid1']] ?? [];
        $i['noticeSent'] = isset($notices['cfo_invoices_tb1:' . $i['INVid1']]);
    }
    unset($i);
    $sdt = sdt_for(cli_id());
    $sdt = $sdt && (float) $sdt['issued'] > 0 ? ['issued' => $sdt['issued'], 'used' => $sdt['redeemed'], 'balance' => $sdt['balance'], 'referral' => $sdt['referral']] : null;
    $open = (string) db_val("SELECT COALESCE(SUM(i.Balance1), 0) FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 WHERE v.CLIid1 = ? AND i.Status1 IN ('Sent','Partially Paid')", [cli_id()]);
    json_out(['invoices' => $inv, 'outstanding' => $open, 'sdt' => $sdt, 'payQr' => array_map(fn ($m) => ['label' => $m['label'], 'payload' => $m['payload'], 'kind' => $m['kind'], 'note' => $m['note']], payqr_list())]);
} catch (Throwable $e) {
    fail_server($e);
}
