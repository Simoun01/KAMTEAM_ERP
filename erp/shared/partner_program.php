<?php
// KAM ERP shared library - Growth Partner Program (Manual v1.7), used by CGO, CFO and the Partner portal.
//
// TERM / TIME LIMIT (Manual sec 4) - ported unchanged from the referral app (kt_refferal api/lib/supabase.php):
//   Basic    : 3 months from activation, +3 months per Qualified Client. No paid renewal: it is extended
//              only by Qualified Clients or by upgrading to Standard.
//   Standard : US$100 per payment. The FIRST payment (or an upgrade from Basic) restarts the clock at
//              payment + 27 months (3-month activation bonus + 2 years). Each further payment while on
//              Standard adds 2 years on top of max(current expiry, now) (stackable). +3 months per QC.
//   Unlimited: KAM staff only, never expires.
//   Grace    : Basic 7 days, Standard 30 days after expiry. After grace the partner is TERMINATED:
//              no commission, no Qualified Client extension, Pending / Eligible commissions are forfeited,
//              and direct Co-Growth Partners roll up to the next active upline (sec 2.7, 6.1, 6.2).
//   Qualified Client (QC): a referred client whose Setup Deposit is verified through the normal ERP flow
//              (CGO contract signed -> Billing deposit invoice -> RECORD PAYMENT). +3 months on
//              max(expiry, now) for the referring partner, unless terminated.
//   Notices  : Basic only, at 7 days or less left and again in grace, once per term.
//
// PAYOUTS (Manual sec 5): Approved Outright + Uni-Level cash commissions; US$100 gross minimum;
//   Basic batch rule (Uni-Level needs >= 1 new QC since the last paid withdrawal; Outright exempt);
//   Standard may withdraw while active OR in grace; ID verified first; cutoff Wednesday 11:59 PM US Eastern,
//   then closed until Finance re-opens (2-3 business days). Net = Gross - fees - tax.
//
// Money is DECIMAL math in MariaDB (pp_dec), never PHP floats.
declare(strict_types=1);

const PTR_TIERS = ['Basic', 'Standard', 'Unlimited'];
const PTR_GRACE_DAYS = ['Basic' => 7, 'Standard' => 30];
const PTR_NOTICE_DAYS = 7;
const PTR_KYC = ['None', 'Submitted', 'Approved', 'Rejected'];

/**
 * A government ID for a Growth Partner: first time, or again after a rejection (None / Rejected only).
 * Stored Restricted, status -> Submitted, and one KYC_CHECK task to the CGO queue so a new ID never waits unseen.
 * $byStaff: a partner manager uploads an ID the partner sent by email or in person.
 */
/** Every ID sent, newest first, with what became of it: the newest has the partner's status, older ones were replaced. */
function kyc_files(string $ref, string $status, bool $withId = false): array
{
    $rows = db_all("SELECT FILid1, Name1, FILdate1 FROM files_tb1 WHERE Ref1 = ? AND Kind1 = 'Government ID' ORDER BY FILid1 DESC", [$ref]);
    foreach ($rows as $i => &$r) {
        $r['State1'] = $i === 0 ? $status : 'Replaced';
        if (!$withId) {
            unset($r['FILid1']);
        }
    }
    return $rows;
}

/** Every rejection reason, newest first (notes written by kyc_decide). */
function kyc_rejections(string $ref): array
{
    $rows = db_all("SELECT Body1, NOTdate1 FROM notes_tb1 WHERE Ref1 = ? AND Body1 LIKE 'ID VERIFICATION REJECTED:%' ORDER BY NOTid1 DESC", [$ref]);
    return array_map(fn ($r) => ['why' => trim(substr((string) $r['Body1'], strlen('ID VERIFICATION REJECTED:'))), 'at' => $r['NOTdate1']], $rows);
}

function ptr_kyc_receive(array $p, bool $byStaff = false): int
{
    if (in_array($p['Kyc1'], ['Submitted', 'Approved'], true)) {
        json_error($p['Kyc1'] === 'Approved' ? 'THE ID IS ALREADY VERIFIED' : 'AN ID IS ALREADY WAITING FOR REVIEW // NO NEED TO SEND IT AGAIN', 409);
    }
    $ext = strtolower(pathinfo((string) ($_FILES['file']['name'] ?? ''), PATHINFO_EXTENSION));
    if (!in_array($ext, ['pdf', 'png', 'jpg', 'jpeg'], true)) {
        json_error('SEND A PDF, PNG OR JPG OF THE ID', 415);
    }
    $ref = 'cgo_partners_tb1:' . $p['PTRid1'];
    $again = $p['Kyc1'] === 'Rejected';
    return db_tx(function () use ($p, $ref, $again, $byStaff) {
        $fid = file_upload($ref, ['Kind1' => 'Government ID', 'Class1' => 'Restricted', 'Name1' => 'Government ID ' . $p['Code1'] . ' ' . date('Y-m-d') . ($again ? ' (new)' : ''), 'Visible1' => 0, 'Expires1' => null]);
        db_update('cgo_partners_tb1', 'PTRid1', (int) $p['PTRid1'], ['Kyc1' => 'Submitted', 'KycUid1' => null, 'KycDate1' => null]);
        audit('KYC', $ref, ['Kyc1' => $p['Kyc1']], ['Kyc1' => 'Submitted', 'FILid1' => $fid, 'resent' => $again, 'byStaff' => $byStaff]);
        if (!task_open_exists('KYC_CHECK', $ref, 'cgo')) {
            task_create('KYC_CHECK', 'cgo', $ref, ($again ? 'NEW ID AFTER A REJECTION' : 'ID TO CHECK') . " // {$p['Code1']} {$p['Name1']}", null, 'CGO',
                add_business_days(date('Y-m-d'), 2), null, $byStaff ? 'Uploaded by KAM staff for the partner' : null);
        }
        return $fid;
    });
}
const PTM_KINDS = ['Activation', 'Plan Payment', 'Qualified Client', 'Unlimited', 'Adjustment'];
const PLAN_METHODS = ['Bank', 'PayPal', 'USDT', 'GCash', 'QR', 'Cash'];
const PAYOUT_TZ = 'America/New_York';
const PAYOUT_METHODS = ['Bank', 'PayPal', 'USDT'];
const PAYOUT_BANK_COUNTRIES = ['PH', 'US', 'CA', 'AU'];
const PAYOUT_NETWORKS = ['TRC20', 'ERC20', 'BEP20'];
const POU_STATUSES = ['Requested', 'Paid', 'Rejected'];

/** DECIMAL(18,2) expression evaluated by MariaDB. */
function pp_dec(string $expr, array $p = []): string
{
    return (string) db_val('SELECT CAST(' . $expr . ' AS DECIMAL(18,2))', $p);
}

function ptr_ts(?string $dt): ?int
{
    return $dt ? (int) strtotime($dt) : null;
}

function ptr_dt(int $ts): string
{
    return date('Y-m-d H:i:s', $ts);
}

// ---------------------------------------------------------------- term state (affiliate_state)
/** none (no plan yet) | active | grace | terminated */
function ptr_state(array $p, ?int $now = null): string
{
    $now ??= time();
    if (($p['Tier1'] ?? '') === 'Unlimited') {
        return 'active';                                   // never expires
    }
    if (empty($p['Tier1']) || empty($p['Expires1'])) {
        return 'none';
    }
    $exp = ptr_ts($p['Expires1']);
    if ($exp >= $now) {
        return 'active';
    }
    $grace = PTR_GRACE_DAYS[$p['Tier1']] ?? 7;
    return $now <= $exp + $grace * 86400 ? 'grace' : 'terminated';
}

function ptr_grace_ends(array $p): ?int
{
    if (($p['Tier1'] ?? '') === 'Unlimited' || empty($p['Tier1']) || empty($p['Expires1'])) {
        return null;
    }
    return ptr_ts($p['Expires1']) + (PTR_GRACE_DAYS[$p['Tier1']] ?? 7) * 86400;
}

/** New expiry after an approved Basic activation or Standard plan payment (affiliate_new_expiry). */
function ptr_new_expiry(array $p, string $tier, ?int $now = null): string
{
    $now ??= time();
    if ($tier === 'Standard' && ($p['Tier1'] ?? '') === 'Standard' && !empty($p['Expires1'])) {
        // Renewal: +2 years on top of the current expiry (stackable).
        $base = max(ptr_ts($p['Expires1']), $now);
        return ptr_dt((int) strtotime('+2 years', $base));
    }
    return ptr_dt((int) strtotime($tier === 'Standard' ? '+27 months' : '+3 months', $now));
}

/** Basic expiry notice (remind_basic_expiry): null, or [kind, key, title, body]. Shown once per term (key). */
function ptr_notice(array $p, ?int $now = null): ?array
{
    $now ??= time();
    if (($p['Tier1'] ?? '') !== 'Basic' || empty($p['Expires1'])) {
        return null;
    }
    $exp = ptr_ts($p['Expires1']);
    $state = ptr_state($p, $now);
    $left = (int) ceil(($exp - $now) / 86400);
    $fee = setting('cgo.standard_plan_fee', '100.00');
    if ($state === 'active' && $left <= PTR_NOTICE_DAYS) {
        return ['kind' => 'expiring', 'key' => 'expiring-' . date('Ymd', $exp),
            'title' => 'Only ' . $left . ' day' . ($left === 1 ? '' : 's') . ' left on your Basic account',
            'body' => 'Your Basic Growth Partner term ends on ' . date('M j, Y', $exp) . '. To keep it, find a client — when a client you referred pays their deposit you get +3 months — or upgrade to Standard for US$' . $fee . ' (+2 years).'];
    }
    if ($state === 'grace') {
        $g = ptr_grace_ends($p);
        return ['kind' => 'grace', 'key' => 'grace-' . date('Ymd', $exp),
            'title' => 'Your Basic account has expired — save it by ' . date('M j', $g),
            'body' => 'Find a client who pays their deposit, or upgrade to Standard for US$' . $fee . ', before ' . date('M j, Y', $g) . '. After that the account is terminated and Pending commissions are forfeited.'];
    }
    return null;
}

/** Everything a screen needs about the term. */
function ptr_term_view(array $p): array
{
    $state = ptr_state($p);
    $exp = ptr_ts($p['Expires1'] ?? null);
    $g = ptr_grace_ends($p);
    return [
        'tier' => $p['Tier1'] ?? null, 'state' => $state, 'activated' => $p['Activated1'] ?? null, 'expires' => $p['Expires1'] ?? null,
        'graceEnds' => $g ? ptr_dt($g) : null, 'graceDays' => PTR_GRACE_DAYS[$p['Tier1'] ?? ''] ?? null,
        'daysLeft' => $exp && $state === 'active' ? (int) ceil(($exp - time()) / 86400) : null,
        'graceLeft' => $g && $state === 'grace' ? (int) ceil(($g - time()) / 86400) : null,
        'notice' => ptr_notice($p), 'planFee' => setting('cgo.standard_plan_fee', '100.00'),
    ];
}

// ---------------------------------------------------------------- term changes (always through the ledger)
function ptr_lock(int $ptrId): array
{
    return db_one('SELECT * FROM cgo_partners_tb1 WHERE PTRid1 = ? FOR UPDATE', [$ptrId]) ?? throw new RuntimeException("partner $ptrId not found");
}

/** Writes the partner's new tier / expiry and an Applied ledger row. Call inside db_tx. Returns PTMid1. */
function ptr_term_write(array $p, string $kind, ?string $tier, ?string $after, ?string $ref, string $note, array $extra = []): int
{
    $upd = ['Tier1' => $tier, 'Expires1' => $after];
    if (!$p['Activated1'] && $tier) {
        $upd['Activated1'] = date('Y-m-d H:i:s');
    }
    db_update('cgo_partners_tb1', 'PTRid1', (int) $p['PTRid1'], $upd);
    $row = $extra + ['Uid1' => me_id(), 'PTRid1' => (int) $p['PTRid1'], 'Kind1' => $kind, 'Tier1' => $tier, 'Ref1' => $ref,
        'Before1' => $p['Expires1'], 'After1' => $after, 'Status1' => 'Applied', 'Note1' => mb_substr($note, 0, 300)];
    if (isset($extra['PTMid1'])) {
        $id = (int) $extra['PTMid1'];
        unset($row['PTMid1'], $row['Uid1']);
        db_update('cgo_partner_terms_tb1', 'PTMid1', $id, $row);
    } else {
        $id = db_insert('cgo_partner_terms_tb1', $row);
    }
    audit('TERM', 'cgo_partners_tb1:' . $p['PTRid1'], ['Tier1' => $p['Tier1'], 'Expires1' => $p['Expires1']], $upd + ['Kind1' => $kind, 'PTMid1' => $id]);
    return $id;
}

/** CGO activation: a partner with no plan starts Basic (+3 months). No-op if it already has a tier. */
function ptr_activate_basic(int $ptrId): ?int
{
    $p = ptr_lock($ptrId);
    if ($p['Tier1']) {
        return null;
    }
    return ptr_term_write($p, 'Activation', 'Basic', ptr_new_expiry($p, 'Basic'), null, 'Basic term: 3 months from activation');
}

/** Qualified Client: +3 months on max(expiry, now) unless terminated. $ref = the paid deposit invoice. */
function ptr_qualified_client(int $ptrId, string $ref): ?int
{
    $p = ptr_lock($ptrId);
    if (ptr_state($p) === 'terminated' || empty($p['Expires1'])) {
        return null;                                       // terminated earns nothing; Unlimited has no expiry
    }
    if (db_val("SELECT 1 FROM cgo_partner_terms_tb1 WHERE PTRid1 = ? AND Kind1 = 'Qualified Client' AND Ref1 = ?", [$ptrId, $ref])) {
        return null;                                       // once per deposit
    }
    $base = max(ptr_ts($p['Expires1']), time());
    return ptr_term_write($p, 'Qualified Client', $p['Tier1'], ptr_dt((int) strtotime('+3 months', $base)), $ref, 'Qualified Client: +3 months');
}

/** Finance verified a Standard plan payment (Pending ledger row): first/upgrade +27 months, renewal +2 years stacked. */
function ptr_plan_apply(array $ptm, int $approverUid): string
{
    $p = ptr_lock((int) $ptm['PTRid1']);
    $after = ptr_new_expiry($p, 'Standard');
    $first = ($p['Tier1'] ?? '') !== 'Standard' || empty($p['Expires1']);
    ptr_term_write($p, 'Plan Payment', 'Standard', $after, $ptm['Ref1'], $first ? 'Standard: payment + 3-month bonus + 2 years' : 'Standard renewal: +2 years (stacked)',
        ['PTMid1' => (int) $ptm['PTMid1'], 'ApproveUid1' => $approverUid]);
    return $after;
}

// ---------------------------------------------------------------- uplines, roll-up, forfeit
/** Inactive upline: not Active in the ERP, or its term is terminated (upline_inactive). */
function ptr_inactive(array $p): bool
{
    return $p['Status1'] !== 'Active' || ptr_state($p) === 'terminated';
}

/** First active partner at or above $ptrId's sponsor (active_upline). Null if none. */
function ptr_active_upline(?int $parentId): ?array
{
    $seen = [];
    while ($parentId && !isset($seen[$parentId])) {
        $seen[$parentId] = true;
        $up = db_one('SELECT * FROM cgo_partners_tb1 WHERE PTRid1 = ?', [$parentId]);
        if (!$up) {
            return null;
        }
        if (!ptr_inactive($up)) {
            return $up;
        }
        $parentId = $up['ParentPTRid1'] ? (int) $up['ParentPTRid1'] : null;
    }
    return null;
}

/**
 * Daily housekeeping (idempotent, cheap): for every TERMINATED partner
 *  - forfeit its Pending / Eligible commissions (Rejected, reason kept),
 *  - roll its direct Co-Growth Partners up to the next active upline.
 * Returns counts. Runs from the CGO partner list, the CFO commission list and the Partner portal.
 */
function ptr_sweep(): array
{
    static $done = null;
    if ($done !== null) {
        return $done;
    }
    $forfeit = 0;
    $moved = 0;
    $rows = db_all("SELECT * FROM cgo_partners_tb1 WHERE Tier1 IN ('Basic','Standard') AND Expires1 IS NOT NULL AND Expires1 < NOW()");
    foreach ($rows as $p) {
        if (ptr_state($p) !== 'terminated') {
            continue;
        }
        db_tx(function () use ($p, &$forfeit, &$moved) {
            foreach (db_all("SELECT COMid1, Status1 FROM cfo_commissions_tb1 WHERE PTRid1 = ? AND Status1 IN ('Pending','Eligible') FOR UPDATE", [$p['PTRid1']]) as $c) {
                db_update('cfo_commissions_tb1', 'COMid1', (int) $c['COMid1'], ['Status1' => 'Rejected', 'Reason1' => 'FORFEITED // partner term ended (terminated after grace)']);
                audit('FORFEIT', 'cfo_commissions_tb1:' . $c['COMid1'], ['Status1' => $c['Status1']], ['Status1' => 'Rejected', 'why' => 'partner terminated']);
                $forfeit++;
            }
            $up = ptr_active_upline($p['ParentPTRid1'] ? (int) $p['ParentPTRid1'] : null) ?? ptr_main();
            foreach (db_all('SELECT PTRid1, ParentPTRid1, Type1 FROM cgo_partners_tb1 WHERE ParentPTRid1 = ? FOR UPDATE', [$p['PTRid1']]) as $child) {
                $to = $up ? (int) $up['PTRid1'] : null;
                if ($to === (int) $child['PTRid1']) {
                    continue;
                }
                $upd = ['ParentPTRid1' => $to] + ($up && ptr_is_main($up) ? ['Type1' => 'Growth Partner'] : []);
                db_update('cgo_partners_tb1', 'PTRid1', (int) $child['PTRid1'], $upd);
                audit('ROLLUP', 'cgo_partners_tb1:' . $child['PTRid1'], ['ParentPTRid1' => $child['ParentPTRid1'], 'Type1' => $child['Type1']], $upd + ['why' => 'sponsor ' . $p['Code1'] . ' terminated']);
                $moved++;
            }
        });
    }
    return $done = ['forfeited' => $forfeit, 'rolledUp' => $moved];
}

// ---------------------------------------------------------------- payouts
/** [last cutoff <= now, next cutoff > now] as Unix times - Wednesdays 11:59 PM US Eastern. */
function payout_cutoffs(?int $now = null): array
{
    $d = (new DateTimeImmutable('@' . ($now ?? time())))->setTimezone(new DateTimeZone(PAYOUT_TZ));
    $wed = $d->modify('wednesday this week')->setTime(23, 59);
    if ($wed > $d) {
        $wed = $wed->modify('-7 days');
    }
    return [$wed->getTimestamp(), $wed->modify('+7 days')->getTimestamp()];
}

function payout_label(int $ts): string
{
    $et = (new DateTimeImmutable('@' . $ts))->setTimezone(new DateTimeZone(PAYOUT_TZ))->format('D M j · g:i A');
    $ph = (new DateTimeImmutable('@' . $ts))->setTimezone(new DateTimeZone('Asia/Manila'))->format('D g:i A');
    return "$et ET ($ph Philippines)";
}

/** Window state: open only if Finance re-opened it after the last Wednesday cutoff. */
function payout_window(): array
{
    [$last, $next] = payout_cutoffs();
    $opened = ptr_ts(setting('cfo.payout_opened_at')) ?? 0;
    $closed = ptr_ts(setting('cfo.payout_closed_at')) ?? 0;
    $open = $opened >= $last && $opened > $closed;
    return ['open' => $open, 'reason' => $open ? null : (($closed > $opened && $closed >= $last) ? 'manual' : 'cutoff'),
        'lastCutoff' => ptr_dt($last), 'nextCutoff' => ptr_dt($next), 'nextLabel' => payout_label($next), 'lastLabel' => payout_label($last),
        'openedAt' => $opened ? ptr_dt($opened) : null, 'min' => setting('cfo.payout_min', '100.00')];
}

/** Withdrawable commissions of a partner + the Basic batch rule. */
function payout_balance(array $p): array
{
    $id = (int) $p['PTRid1'];
    $base = "FROM cfo_commissions_tb1 WHERE PTRid1 = ? AND PayAs1 = 'Cash' AND Type1 IN ('Outright','Uni-Level')";
    $sum = fn (string $where) => pp_dec("(SELECT COALESCE(SUM(Amount1), 0) $base AND $where)", [$id]);
    $approved = db_all("SELECT COMid1, Type1, Amount1 $base AND Status1 = 'Approved' AND POUid1 IS NULL ORDER BY COMid1", [$id]);
    $locked = '0.00';
    $newQc = null;
    if (($p['Tier1'] ?? '') === 'Basic') {
        $last = db_val("SELECT MAX(PaidOn1) FROM cfo_payouts_tb1 WHERE PTRid1 = ? AND Status1 = 'Paid'", [$id]);
        $newQc = (int) db_val("SELECT COUNT(*) FROM cgo_partner_terms_tb1 WHERE PTRid1 = ? AND Kind1 = 'Qualified Client' AND Status1 = 'Applied'" . ($last ? ' AND PTMdate1 > ?' : ''), $last ? [$id, $last] : [$id]);
        if ($newQc === 0) {
            $locked = $sum("Status1 = 'Approved' AND POUid1 IS NULL AND Type1 = 'Uni-Level'");
        }
    }
    $usable = array_values(array_filter($approved, fn ($c) => !($c['Type1'] === 'Uni-Level' && $locked !== '0.00')));
    $ids = array_map(fn ($c) => (int) $c['COMid1'], $usable);
    $available = $ids ? pp_dec('(SELECT COALESCE(SUM(Amount1), 0) FROM cfo_commissions_tb1 WHERE COMid1 IN (' . implode(',', $ids) . '))') : '0.00';
    return [
        'pending' => $sum("Status1 IN ('Pending','Eligible')"),
        'approved' => $sum("Status1 = 'Approved' AND POUid1 IS NULL"),
        'requested' => $sum("Status1 = 'Approved' AND POUid1 IS NOT NULL"),
        'paid' => $sum("Status1 = 'Paid'"),
        'lockedUniLevel' => $locked, 'newQcSincePayout' => $newQc,
        'available' => $available, 'comIds' => $ids,
    ];
}

/** Why this partner cannot request a payout now (null = can). */
function payout_blocker(array $p, array $win, array $bal): ?string
{
    if (!$win['open']) {
        return 'PAYOUTS ARE CLOSED UNTIL FINANCE RE-OPENS THEM (CUTOFF EVERY WEDNESDAY 11:59 PM US EASTERN, PROCESSING 2-3 BUSINESS DAYS)';
    }
    if (db_val("SELECT 1 FROM cfo_payouts_tb1 WHERE PTRid1 = ? AND Status1 = 'Requested'", [$p['PTRid1']])) {
        return 'YOU ALREADY HAVE A PAYOUT BEING PROCESSED';
    }
    $unl = ($p['Tier1'] ?? '') === 'Unlimited';
    if (!$unl) {
        $st = ptr_state($p);
        $isStd = ($p['Tier1'] ?? '') === 'Standard';
        if (!($st === 'active' || ($isStd && $st === 'grace'))) {
            return $isStd ? 'PAYOUTS NEED AN ACTIVE STANDARD TERM OR ITS 30-DAY GRACE PERIOD' : 'PAYOUTS NEED AN ACTIVE GROWTH PARTNER TERM';
        }
        if ($p['Kyc1'] !== 'Approved') {
            return 'VERIFY YOUR ID BEFORE YOUR FIRST PAYOUT';
        }
    }
    if ((int) db_val('SELECT SIGN(CAST(? AS DECIMAL(18,2)) - CAST(? AS DECIMAL(18,2)))', [$bal['available'], $win['min']]) < 0) {
        return 'THE MINIMUM PAYOUT IS US$' . $win['min'] . ' // YOU HAVE US$' . $bal['available'] . ' AVAILABLE'
            . ($bal['lockedUniLevel'] !== '0.00' ? ' (US$' . $bal['lockedUniLevel'] . ' UNI-LEVEL UNLOCKS WHEN YOU REFER A NEW QUALIFIED CLIENT, SEC 5.2)' : '');
    }
    return null;
}

/** Safe description of where to pay: never a full account or card number. */
function payout_hint(array $in): array
{
    $m = (string) ($in['Method1'] ?? '');
    if (!in_array($m, PAYOUT_METHODS, true)) {
        json_error('CHOOSE HOW YOU WANT TO BE PAID: BANK, PAYPAL OR USDT', 422);
    }
    if ($m === 'Bank') {
        $c = (string) ($in['Country1'] ?? '');
        $bank = trim((string) ($in['Bank1'] ?? ''));
        $last4 = (string) ($in['Last41'] ?? '');
        if (!in_array($c, PAYOUT_BANK_COUNTRIES, true)) {
            json_error('BANK TRANSFERS ARE AVAILABLE FOR PH, US, CA AND AU', 422);
        }
        if (mb_strlen($bank) < 2 || mb_strlen($bank) > 60 || preg_match('/\d{5,}/', $bank)) {
            json_error("ENTER YOUR BANK'S NAME (NO ACCOUNT NUMBERS)", 422);
        }
        if (!preg_match('/^\d{4}$/', $last4)) {
            json_error('ENTER ONLY THE LAST 4 DIGITS OF THE ACCOUNT // FINANCE CONFIRMS THE FULL DETAILS WITH YOU DIRECTLY', 422);
        }
        return ['Method1' => 'Bank', 'Country1' => $c, 'Hint1' => $bank . ' ····' . $last4];
    }
    if ($m === 'PayPal') {
        $e = strtolower(trim((string) ($in['To1'] ?? '')));
        if (!filter_var($e, FILTER_VALIDATE_EMAIL) || strlen($e) > 120) {
            json_error('ENTER THE EMAIL ADDRESS OF YOUR PAYPAL ACCOUNT', 422);
        }
        return ['Method1' => 'PayPal', 'Country1' => null, 'Hint1' => $e];
    }
    $net = (string) ($in['Country1'] ?? '');
    $to = trim((string) ($in['To1'] ?? ''));
    if (!in_array($net, PAYOUT_NETWORKS, true)) {
        json_error('CHOOSE THE USDT NETWORK FOR YOUR WALLET', 422);
    }
    if (!preg_match('/^[A-Za-z0-9]{20,100}$/', $to)) {
        json_error('ENTER A VALID WALLET ADDRESS (LETTERS AND NUMBERS ONLY)', 422);
    }
    return ['Method1' => 'USDT', 'Country1' => $net, 'Hint1' => $to];
}

// ---------------------------------------------------------------- quick onboarding (online application)
// A partner applies on /erp/partner/apply.html: the application creates the partner record, the Government ID
// (Restricted) and a PARTNER login that stays Pending. The CTO or IT staff approve it in CTO 01 USERS & ACCESS
// (cto.partners.approve); that one decision unlocks the login, verifies the partner, approves the ID and starts Basic.

/** Next referral code KAM-PTR-NNN. Call inside db_tx (the FOR UPDATE read serialises concurrent applications). */
function ptr_next_code(): string
{
    $max = db_val("SELECT MAX(CAST(SUBSTRING(Code1, 9) AS UNSIGNED)) FROM cgo_partners_tb1 WHERE Code1 LIKE 'KAM-PTR-%' FOR UPDATE");
    return 'KAM-PTR-' . str_pad((string) ((int) $max + 1), 3, '0', STR_PAD_LEFT);
}

/** The online application waiting for the CTO / IT (login Pending), or null. */
function ptr_application(array $p): ?array
{
    if (empty($p['PortalUid1'])) {
        return null;
    }
    $u = db_one('SELECT Uid1, Uname1, Ustats1 FROM users_tb1 WHERE Uid1 = ?', [(int) $p['PortalUid1']]);
    return $u && $u['Ustats1'] === 'Pending' ? $u : null;
}

/** 409 for CGO actions on a partner whose online application is still waiting for the CTO / IT. */
function ptr_not_application(array $p): void
{
    if (ptr_application($p)) {
        json_error('ONLINE APPLICATION // THE CTO OR IT STAFF APPROVE IT IN CTO 01 USERS & ACCESS (ACCESS TASKS)', 409);
    }
}

// ---------------------------------------------------------------- main account + tree (as in kt_refferal)
// KAM-PTR-000 is KAM TEAM's internal MAIN ACCOUNT: an Active, Unlimited Growth Partner at the top of the tree
// (created by sql/migrations/2026-12-12_partner_main_account.sql). A partner who joins without a sponsor code
// is placed directly under it as a Growth Partner; a partner with a sponsor code is that partner's Co-Growth
// Partner. When a sponsor is terminated, its downline rolls up to the next active upline, ending at the main
// account. The main account never earns: KAM does not pay itself Uni-Level, and it has no portal login.
const PTR_MAIN_CODE = 'KAM-PTR-000';

function ptr_main(): ?array
{
    static $m = false;
    if ($m === false) {
        $m = db_one('SELECT * FROM cgo_partners_tb1 WHERE Code1 = ?', [PTR_MAIN_CODE]);
    }
    return $m;
}

function ptr_is_main(?array $p): bool
{
    return $p !== null && ($p['Code1'] ?? '') === PTR_MAIN_CODE;
}

/** "4", "004", "kam-ptr-004" or "KAM-PTR-004" -> "KAM-PTR-004"; empty -> null. Partners type only the number. */
function ptr_code_normalize(?string $in): ?string
{
    $t = strtoupper(trim((string) $in));
    if ($t === '') {
        return null;
    }
    if (preg_match('/^(?:KAM-?PTR-?)?(\d{1,7})$/', $t, $m)) {
        return 'KAM-PTR-' . str_pad(ltrim($m[1], '0') === '' ? '0' : ltrim($m[1], '0'), 3, '0', STR_PAD_LEFT);
    }
    return $t;
}

/**
 * The downline tree under $rootId (kt_refferal "VIEW TREE"): nested nodes with level, tier, state and how many
 * partners are below each one. One query; depth-limited; never follows a loop.
 */
function ptr_tree(int $rootId, int $maxDepth = 10): ?array
{
    $all = db_all('SELECT PTRid1, Code1, Name1, Type1, Status1, ParentPTRid1, Tier1, Expires1, Kyc1 FROM cgo_partners_tb1');
    $by = [];
    $kids = [];
    foreach ($all as $r) {
        $by[(int) $r['PTRid1']] = $r;
        if ($r['ParentPTRid1']) {
            $kids[(int) $r['ParentPTRid1']][] = (int) $r['PTRid1'];
        }
    }
    if (!isset($by[$rootId])) {
        return null;
    }
    $seen = [];
    $build = function (int $id, int $lvl) use (&$build, &$seen, $by, $kids, $maxDepth): array {
        $seen[$id] = true;
        $r = $by[$id];
        $children = [];
        $below = 0;
        foreach ($kids[$id] ?? [] as $c) {
            if (isset($seen[$c])) {
                continue;
            }
            $n = $lvl < $maxDepth ? $build($c, $lvl + 1) : null;
            if ($n) {
                $children[] = $n;
                $below += 1 + $n['below'];
            } else {
                $below++;
            }
        }
        usort($children, fn ($a, $b) => strcmp($a['code'], $b['code']));
        return ['id' => $id, 'code' => $r['Code1'], 'name' => $r['Name1'], 'type' => $r['Type1'], 'status' => $r['Status1'], 'tier' => $r['Tier1'],
            'state' => ptr_state($r), 'main' => $r['Code1'] === PTR_MAIN_CODE, 'level' => $lvl, 'below' => $below, 'children' => $children];
    };
    return $build($rootId, 0);
}
