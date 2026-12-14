<?php
// Partner portal - 04 // PLAN (Manual sec 4).
//  GET  get  -> tier, term, the Standard fee, how to pay (Finance's PAYMENT QR methods), plan payments sent.
//  POST paid -> "I'VE PAID US$100": a Pending Plan Payment in the term ledger + a COLLECTION task to Finance (Collection
//               Officer). Finance VERIFY (CFO 03 // PARTNER PLANS) applies the term: first payment or upgrade from Basic
//               = payment + 27 months; renewal while on Standard = +2 years on top of the current expiry.
//  Plan payments are never commissionable (Manual sec 3.3).
declare(strict_types=1);
const APP_SYSTEM = 'partner';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_partner.php';
require_once __DIR__ . '/../../shared/payqr.php';

try {
    $a = action(['get'], ['paid']);
    $in = input();
    $p = partner_me();
    $fee = (string) setting('cgo.standard_plan_fee', '100.00');

    if ($a === 'paid') {
        if ($p['Tier1'] === 'Unlimited') {
            json_error('YOUR ACCOUNT IS UNLIMITED // NO PLAN PAYMENT NEEDED', 409);
        }
        if ($p['Status1'] !== 'Active') {
            json_error('YOUR PARTNER ACCOUNT IS NOT ACTIVE YET', 409);
        }
        $v = validate($in, ['Paid1' => ['date', true], 'Method1' => ['enum', PLAN_METHODS, true], 'Reference1' => ['str', 60, true]]);
        safe_reference($v['Reference1']);
        if ($v['Paid1'] > date('Y-m-d') || $v['Paid1'] < date('Y-m-d', strtotime('-30 days'))) {
            json_error('PAYMENT DATE MUST BE WITHIN THE LAST 30 DAYS', 422);
        }
        if (db_val("SELECT 1 FROM cgo_partner_terms_tb1 WHERE PTRid1 = ? AND Kind1 = 'Plan Payment' AND Status1 = 'Pending'", [$p['PTRid1']])) {
            json_error('FINANCE IS STILL CHECKING YOUR LAST PLAN PAYMENT', 409);
        }
        $out = db_tx(function () use ($p, $v, $fee) {
            $id = db_insert('cgo_partner_terms_tb1', ['Uid1' => me_id(), 'PTRid1' => (int) $p['PTRid1'], 'Kind1' => 'Plan Payment', 'Tier1' => 'Standard', 'Amount1' => $fee,
                'Method1' => $v['Method1'], 'Reference1' => $v['Reference1'], 'Paid1' => $v['Paid1'], 'Before1' => $p['Expires1'], 'Status1' => 'Pending', 'Note1' => 'Sent from the Partner portal']);
            db_update('cgo_partner_terms_tb1', 'PTMid1', $id, ['Ref1' => "cgo_partner_terms_tb1:$id"]);
            audit('CREATE', "cgo_partner_terms_tb1:$id", null, ['Kind1' => 'Plan Payment', 'Amount1' => $fee, 'Method1' => $v['Method1']]);
            $first = ($p['Tier1'] ?? '') !== 'Standard';
            $tid = task_create('COLLECTION', 'cfo', "cgo_partner_terms_tb1:$id", "PARTNER PLAN PAYMENT // {$p['Code1']} · US\$$fee via {$v['Method1']}", null, 'Collection Officer',
                add_business_days(date('Y-m-d'), 1), null, "Growth Partner Standard plan: paid {$v['Paid1']} · US\$$fee · method {$v['Method1']} · reference {$v['Reference1']}. "
                . ($first ? 'First payment / upgrade: term becomes payment + 27 months. ' : 'Renewal: +2 years on top of the current expiry. ')
                . 'Check the bank, then VERIFY in CFO 03 // PAYMENTS → PARTNER PLANS. Not commissionable.');
            return ['PTMid1' => $id, 'TSKid1' => $tid];
        });
        json_out($out + ['message' => 'THANK YOU // FINANCE WILL CHECK THE PAYMENT, USUALLY WITHIN 1 BUSINESS DAY. YOUR TERM UPDATES AS SOON AS IT IS VERIFIED.']);
    }

    $preview = $p['Tier1'] === 'Unlimited' ? null : ptr_new_expiry($p, 'Standard');
    json_out([
        'term' => ptr_term_view($p), 'fee' => $fee, 'preview' => $preview, 'methods' => PLAN_METHODS, 'payQr' => payqr_list(),
        'payments' => db_all("SELECT PTMid1, Amount1, Method1, Reference1, Paid1, Status1, Before1, After1, Note1, PTMdate1 FROM cgo_partner_terms_tb1 WHERE PTRid1 = ? AND Kind1 = 'Plan Payment' ORDER BY PTMid1 DESC", [$p['PTRid1']]),
        'pending' => (bool) db_val("SELECT 1 FROM cgo_partner_terms_tb1 WHERE PTRid1 = ? AND Kind1 = 'Plan Payment' AND Status1 = 'Pending'", [$p['PTRid1']]),
    ]);
} catch (Throwable $e) {
    fail_server($e);
}
