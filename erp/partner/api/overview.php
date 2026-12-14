<?php
// Partner portal - 01 // OVERVIEW: term countdown (Basic / Standard / Unlimited), expiry notice, referral code,
// balance summary, direct Co-Growth Partners (code, name, status only) and the term ledger.
declare(strict_types=1);
const APP_SYSTEM = 'partner';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_partner.php';

try {
    action(['get'], []);
    ptr_sweep();                       // termination housekeeping before showing the term
    $p = partner_me(true);
    $bal = payout_balance($p);
    unset($bal['comIds']);
    json_out([
        'partner' => partner_public($p),
        'term' => ptr_term_view($p),
        'balance' => $bal,
        'referrals' => db_one("SELECT COUNT(*) AS total, COALESCE(SUM(Stage1 = 'Closed Won'), 0) AS won FROM cgo_deals_tb1 WHERE PTRid1 = ?", [$p['PTRid1']]),
        'qualified' => (int) db_val("SELECT COUNT(*) FROM cgo_partner_terms_tb1 WHERE PTRid1 = ? AND Kind1 = 'Qualified Client' AND Status1 = 'Applied'", [$p['PTRid1']]),
        'team' => db_all("SELECT Code1, Name1, Status1 FROM cgo_partners_tb1 WHERE ParentPTRid1 = ? AND Status1 IN ('Verified','Active') ORDER BY Code1", [$p['PTRid1']]),
        'ledger' => db_all("SELECT Kind1, Tier1, Status1, Before1, After1, Amount1, Note1, PTMdate1 FROM cgo_partner_terms_tb1 WHERE PTRid1 = ? ORDER BY PTMid1 DESC LIMIT 30", [$p['PTRid1']]),
        'rates' => ['outright' => setting('cfo.outright_pct', '10'), 'unilevel' => setting('cfo.unilevel_pct', '5'), 'attributionDays' => setting('cgo.attribution_days', '90')],
    ]);
} catch (Throwable $e) {
    fail_server($e);
}
