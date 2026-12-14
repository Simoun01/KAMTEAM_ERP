<?php
// SERVICE DISCOUNT TOKENS (SDT): 1 token = US$1 off a KAM TEAM invoice, never cash.
//  * Every client's referral code IS its client code (CL-0101). A new client gives it to Sales, who types the number on the deal.
//  * When the NEW client's first setup deposit is fully paid, the referring client gets cfo.client_referral_pct (5%) of that
//    deposit: a cfo_commissions_tb1 line Type1 'Client Referral', PayAs1 'SDT', payee RefCLIid1. The usual control applies:
//    Eligible -> CFO APPROVE -> ISSUE SDT. One credit per referred client.
//  * It is spent only on the setup invoices of ANOTHER package (not the client's first contract, never monthly fees).
//  * 1 SDT = US$1. No token table: balance = issued lines - payments with Method1 = 'SDT'.
declare(strict_types=1);

const CREF_TYPE = 'Client Referral';

function cref_pct(): string
{
    $v = (string) setting('cfo.client_referral_pct', '5');
    return preg_match('/^\d{1,2}(\.\d{1,2})?$/', $v) ? $v : '5';
}

/** "101", "0101", "cl-0101" -> CL-0101; empty -> null. */
function cref_code(?string $raw): ?string
{
    $s = strtoupper(preg_replace('/\s+/', '', (string) $raw));
    if ($s === '') {
        return null;
    }
    if (!preg_match('/^(?:CL-?)?(\d{1,8})$/', $s, $m)) {
        json_error('CLIENT REFERRAL CODE: TYPE ONLY THE NUMBER, FOR EXAMPLE 101 FOR CL-0101', 422);
    }
    return 'CL-' . str_pad((string) (int) $m[1], 4, '0', STR_PAD_LEFT);
}

/** Can this client refer? Active or Onboarding, with a signed contract. */
function cref_can_refer(array $c): bool
{
    return in_array($c['Status1'], ['Active', 'Onboarding'], true)
        && (bool) db_val("SELECT 1 FROM vw_contracts1 WHERE CLIid1 = ? AND Status1 = 'Signed' LIMIT 1", [$c['CLIid1']]);
}

/** Sales typed a code on a deal: returns the referring client's id, or stops with the reason. $cli = 0 for a new prospect. */
function cref_resolve(?string $raw, int $cli): ?int
{
    $code = cref_code($raw);
    if ($code === null) {
        return null;
    }
    $c = db_one('SELECT CLIid1, Code1, Status1 FROM cgo_clients_tb1 WHERE Code1 = ?', [$code]) ?? json_error("CLIENT REFERRAL CODE $code DOES NOT EXIST", 422);
    if ((int) $c['CLIid1'] === $cli) {
        json_error("SELF-REFERRAL BLOCKED // $code IS THIS CLIENT'S OWN CODE", 409);
    }
    if (!cref_can_refer($c)) {
        json_error("$code CANNOT REFER // THE REFERRING CLIENT NEEDS A SIGNED CONTRACT AND AN ACTIVE ACCOUNT", 409);
    }
    if ($cli && db_val('SELECT 1 FROM vw_contracts1 WHERE CLIid1 = ? AND Signed1 IS NOT NULL LIMIT 1', [$cli])) {
        json_error('THIS IS ALREADY A KAM CLIENT // A CLIENT REFERRAL CODE IS ONLY FOR A NEW CLIENT\'S FIRST PACKAGE', 409);
    }
    return (int) $c['CLIid1'];
}

/** The rules behind one client referral (same shape as attribution()). $invId = the deposit invoice being checked. */
function cref_rules(array $deal, int $invId = 0): ?array
{
    if (empty($deal['RefCLIid1'])) {
        return null;
    }
    $c = db_one('SELECT CLIid1, Code1, Company1, Status1 FROM cgo_clients_tb1 WHERE CLIid1 = ?', [$deal['RefCLIid1']]);
    $mine = db_one('SELECT CTRid1, Signed1 FROM vw_contracts1 WHERE DEALid1 = ? AND Signed1 IS NOT NULL ORDER BY CTRid1 LIMIT 1', [$deal['DEALid1']]);
    $before = (bool) db_val('SELECT 1 FROM vw_contracts1 WHERE CLIid1 = ? AND DEALid1 <> ? AND Signed1 IS NOT NULL AND (Signed1 < ? OR (Signed1 = ? AND CTRid1 < ?)) LIMIT 1',
        [$deal['CLIid1'], $deal['DEALid1'], $mine['Signed1'] ?? date('Y-m-d'), $mine['Signed1'] ?? date('Y-m-d'), $mine['CTRid1'] ?? PHP_INT_MAX]);
    $had = (bool) db_val("SELECT 1 FROM cfo_commissions_tb1 m JOIN cfo_invoices_tb1 i ON i.INVid1 = m.INVid1 JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1
                           WHERE m.Type1 = ? AND m.Status1 <> 'Rejected' AND v.CLIid1 = ? AND m.INVid1 <> ? LIMIT 1", [CREF_TYPE, $deal['CLIid1'], $invId]);
    $can = cref_can_refer($c);
    $self = (int) $c['CLIid1'] === (int) $deal['CLIid1'];
    $rules = [
        ['rule' => 'Referring client is active with a signed contract', 'ok' => $can, 'detail' => "{$c['Code1']} is {$c['Status1']}"],
        ['rule' => 'Not a self-referral', 'ok' => !$self, 'detail' => $self ? 'Same client record' : 'OK'],
        ['rule' => "The referred client's first package", 'ok' => !$before, 'detail' => $before ? 'The client already had a signed contract' : 'No earlier signed contract'],
        ['rule' => 'One credit per referred client', 'ok' => !$had, 'detail' => $had ? 'A credit already exists for this client' : 'None yet'],
    ];
    $failed = array_values(array_filter($rules, fn ($r) => !$r['ok']));
    return ['valid' => !$failed, 'spent' => $before || $had, 'label' => $failed ? 'CLIENT REFERRAL FAILED // ' . strtoupper($failed[0]['rule']) : 'CLIENT REFERRAL VALID', 'rules' => $rules, 'client' => $c];
}

/** SQL: is invoice i (contract v) for ANOTHER package = a setup invoice on a contract after the client's first signed one? */
const CREF_NEXT_PACKAGE = "(i.Type1 IN ('Setup Deposit','Setup Balance') AND EXISTS (SELECT 1 FROM vw_contracts1 o WHERE o.CLIid1 = v.CLIid1 AND o.CTRid1 < v.CTRid1 AND o.Signed1 IS NOT NULL))";

/**
 * SDT of a client: partner SDT (any own invoice) + client referral credit (another package's setup invoices only).
 * An SDT payment on another package uses the referral credit first. $invId adds 'usable' = what may be applied to that invoice.
 */
function sdt_balance(int $cliId, int $invId = 0): array
{
    $partner = (string) db_val("SELECT COALESCE(SUM(m.Amount1), 0) FROM cfo_commissions_tb1 m JOIN cgo_partners_tb1 p ON p.PTRid1 = m.PTRid1 WHERE p.CLIid1 = ? AND m.PayAs1 = 'SDT' AND m.Status1 = 'Paid'", [$cliId]);
    $ref = (string) db_val("SELECT COALESCE(SUM(Amount1), 0) FROM cfo_commissions_tb1 WHERE RefCLIid1 = ? AND Type1 = ? AND PayAs1 = 'SDT' AND Status1 = 'Paid'", [$cliId, CREF_TYPE]);
    $used = db_one('SELECT COALESCE(SUM(p.Amount1), 0) AS allUsed, COALESCE(SUM(CASE WHEN ' . CREF_NEXT_PACKAGE . " THEN p.Amount1 ELSE 0 END), 0) AS nextUsed
                      FROM cfo_payments_tb1 p JOIN cfo_invoices_tb1 i ON i.INVid1 = p.INVid1 JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 WHERE v.CLIid1 = ? AND p.Method1 = 'SDT'", [$cliId]);
    $r = db_one('SELECT CAST(x.p + x.c AS DECIMAL(18,2)) AS issued, CAST(x.a AS DECIMAL(18,2)) AS redeemed, CAST(x.p + x.c - x.a AS DECIMAL(18,2)) AS balance,
                        CAST(GREATEST(0, x.c - x.n) AS DECIMAL(18,2)) AS referral, CAST(x.p - (x.a - x.n) - GREATEST(0, x.n - x.c) AS DECIMAL(18,2)) AS general
                   FROM (SELECT CAST(? AS DECIMAL(18,2)) AS p, CAST(? AS DECIMAL(18,2)) AS c, CAST(? AS DECIMAL(18,2)) AS a, CAST(? AS DECIMAL(18,2)) AS n) x',
        [$partner, $ref, (string) $used['allUsed'], (string) $used['nextUsed']]);
    if ($invId) {
        $next = (bool) db_val('SELECT 1 FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 WHERE i.INVid1 = ? AND ' . CREF_NEXT_PACKAGE, [$invId]);
        $r['usable'] = $next ? $r['balance'] : $r['general'];
        $r['nextPackage'] = $next;
    }
    return $r;
}

/** Same, or null when the client is neither a partner nor has any referral credit. */
function sdt_for(int $cliId, int $invId = 0): ?array
{
    $has = db_val('SELECT 1 FROM cgo_partners_tb1 WHERE CLIid1 = ? LIMIT 1', [$cliId])
        ?: db_val("SELECT 1 FROM cfo_commissions_tb1 WHERE RefCLIid1 = ? AND Status1 = 'Paid' LIMIT 1", [$cliId]);
    return $has ? sdt_balance($cliId, $invId) : null;
}

const SDT_ASK = 'CLIENT USES SDT'; // title of the portal request to use tokens on an invoice (COLLECTION task to Finance)

/** What the client already told Finance about these invoices (open portal notices): [INVid1 => ['paid' => bool, 'sdt' => '50.00'|null,
 *  'notice' => ['Paid1', 'Amount1', 'Method1', 'Reference1']|null]]: notice = the payment the client reported, for Finance to check and record. */
function invoice_requests(array $ids): array
{
    $out = [];
    if (!$ids) {
        return $out;
    }
    foreach (db_all("SELECT Ref1, Title1, Note1 FROM tasks_tb1 WHERE Type1 = 'COLLECTION' AND ToSys1 = 'cfo' AND FromSys1 = 'portal' AND Status1 = 'Open' AND Ref1 IN (" . implode(',', array_fill(0, count($ids), '?')) . ') ORDER BY TSKid1',
        array_map(fn ($x) => 'cfo_invoices_tb1:' . (int) $x, array_values($ids))) as $t) {
        $id = (int) explode(':', $t['Ref1'])[1];
        $out[$id] ??= ['paid' => false, 'sdt' => null, 'notice' => null];
        if (str_starts_with((string) $t['Title1'], SDT_ASK)) {
            $out[$id]['sdt'] = preg_match('/^SDT AMOUNT: (\d{1,16}\.\d{2})/', (string) $t['Note1'], $m) ? $m[1] : null;
        } else {
            $out[$id]['paid'] = true;
            if (preg_match('/paid (\d{4}-\d\d-\d\d) · amount (\d{1,16}(?:\.\d{1,2})?) · method (.+?) · reference (.+)\. Check the bank/su', (string) $t['Note1'], $m)) {
                $out[$id]['notice'] = ['Paid1' => $m[1], 'Amount1' => $m[2], 'Method1' => $m[3], 'Reference1' => $m[4]];
            }
        }
    }
    return $out;
}

/**
 * How tokens change one open invoice: asked = already requested, usable = what can still be asked for (never tokens asked for on another
 * invoice), toPay = balance - asked, left = balance - usable. $req = invoice_requests() of the client's open invoices.
 */
function sdt_on_invoice(int $cliId, array $i, array $req): array
{
    $id = (int) $i['INVid1'];
    $b = sdt_balance($cliId, $id);
    $others = array_values(array_filter(array_map(fn ($k) => $k === $id ? null : $req[$k]['sdt'], array_keys($req))));
    $sum = $others ? implode(' + ', array_fill(0, count($others), 'CAST(? AS DECIMAL(18,2))')) : '0';
    $r = db_one("SELECT CAST(x.a AS DECIMAL(18,2)) AS asked, CAST(GREATEST(0, LEAST(x.u, x.t - x.o, x.b)) AS DECIMAL(18,2)) AS usable, CAST(GREATEST(0, x.b - x.a) AS DECIMAL(18,2)) AS toPay1,
                        CAST(x.b - GREATEST(0, LEAST(x.u, x.t - x.o, x.b)) AS DECIMAL(18,2)) AS left1
                   FROM (SELECT CAST(? AS DECIMAL(18,2)) AS u, CAST(? AS DECIMAL(18,2)) AS t, CAST(? AS DECIMAL(18,2)) AS b, CAST(? AS DECIMAL(18,2)) AS a, $sum AS o) x",
        [(string) $b['usable'], (string) $b['balance'], (string) $i['Balance1'], $req[$id]['sdt'] ?? '0', ...$others]);
    return ['asked' => (float) $r['asked'] > 0 ? $r['asked'] : null, 'usable' => $r['usable'], 'toPay' => $r['toPay1'], 'left' => $r['left1']];
}
