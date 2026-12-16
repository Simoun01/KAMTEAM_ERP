<?php
// CFO Finance Desk - helper library (not an endpoint; blocked by api/.htaccess).
// Every money value is a DECIMAL string computed by MariaDB (dsql); PHP never does float arithmetic on money.
declare(strict_types=1);

const INV_TYPES = ['Setup Deposit', 'Setup Balance', 'Monthly', 'Biweekly', 'Milestone', 'Change Order'];
const INV_STATUSES = ['Draft', 'Approved', 'Sent', 'Partially Paid', 'Paid', 'Void'];
const INV_OPEN = ['Approved', 'Sent', 'Partially Paid'];          // receivables (AR)
const LINE_SOURCES = ['Setup', 'Monthly', 'Hours', 'Milestone', 'Change Order'];
const PAY_METHODS = ['Bank Transfer', 'Card', 'ACH', 'Wise', 'Remitly', 'PayPal', 'SDT', 'Other'];
const COM_TYPES = ['Marketing Allocation', 'Outright', 'Uni-Level', 'Client Referral', 'Staff'];
const COM_STATUSES = ['Pending', 'Eligible', 'Approved', 'Paid', 'Rejected'];
const EXP_CATEGORIES = ['Delivery Payroll', 'Admin Payroll', 'Sales & Marketing', 'Tools & Software', 'Cloud & AI', 'Rent & Utilities', 'Contractors',
    'Client Third-Party Costs', 'Corporate Giving', 'Taxes & Fees', 'Other'];
const EXP_STATUSES = ['Unpaid', 'Scheduled', 'Paid'];
const DIVISIONS = ['SEARCH', 'DIGMKT', 'BIZSYS', 'SOFTWARE', 'INTSYS', 'TECHSUP', 'OPS', 'GROWTH', 'FIN', 'HR', 'EXEC'];
const CFO_TASK_TYPES = ['CONTRACT_REVIEW', 'DISCOUNT', 'TOOL_COST', 'ACTIVATION', 'PAYROLL', 'FINAL_PAY'];
const ORDER_KEYS = [
    'acceptance' => 'Acceptance criteria and review period', 'revisions' => 'Deliverable quantities and revision limits', 'supportHours' => 'Support hours',
    'responseTarget' => 'Response targets', 'initialTerm' => 'Initial term', 'renewal' => 'Renewal', 'cancellation' => 'Cancellation notice', 'refund' => 'Refund',
    'suspension' => 'Suspension', 'exit' => 'Exit and handover', 'ownership' => 'Ownership and licenses', 'liability' => 'Liability limits', 'law' => 'Governing law and venue',
    'thirdPartyCosts' => 'Third-party costs',
];
const NO_PROFIT_LABEL = 'REMAINING COLLECTED FUNDS ARE BEFORE EXPENSES // NOT NET PROFIT';

// ---------------------------------------------------------------- DECIMAL helpers
/** Evaluates a DECIMAL expression in MariaDB and returns it as text. */
function dsql(string $expr, array $p = []): string
{
    $v = db_val(preg_match('/^\s*SELECT\s/i', $expr) ? $expr : "SELECT $expr", $p);
    return $v === null ? '0.00' : (string) $v;
}
function d2(string $expr, array $p = []): string
{
    return dsql("CAST(ROUND($expr, 2) AS DECIMAL(18,2))", $p);
}
/** a + b, a - b, a * pct / 100 (2 decimals). */
function dadd(string $a, string $b): string { return d2('CAST(? AS DECIMAL(18,2)) + CAST(? AS DECIMAL(18,2))', [$a, $b]); }
function dsub(string $a, string $b): string { return d2('CAST(? AS DECIMAL(18,2)) - CAST(? AS DECIMAL(18,2))', [$a, $b]); }
function dpct(string $a, string $pct): string { return d2('CAST(? AS DECIMAL(18,2)) * CAST(? AS DECIMAL(9,4)) / 100', [$a, $pct]); }
function dcmp(string $a, string $b): int { return (int) db_val('SELECT SIGN(CAST(? AS DECIMAL(18,2)) - CAST(? AS DECIMAL(18,2)))', [$a, $b]); }

// ---------------------------------------------------------------- settings / period lock
function pct_setting(string $key, string $default): string
{
    $v = (string) setting($key, $default);
    return preg_match('/^\d{1,3}(\.\d{1,4})?$/', $v) ? $v : $default;
}
function locked_through(): string
{
    $v = (string) setting('cfo.locked_through', '');
    return period_ok($v) ? $v : '';
}
/** True if a date (YYYY-MM-DD) or period (YYYY-MM) falls in a locked period. */
function is_locked(?string $dateOrPeriod): bool
{
    $lt = locked_through();
    return $lt !== '' && $dateOrPeriod && substr($dateOrPeriod, 0, 7) <= $lt;
}
function guard_period(?string $dateOrPeriod, string $what = 'THIS RECORD'): void
{
    if (is_locked($dateOrPeriod)) {
        json_error("PERIOD LOCKED THROUGH " . locked_through() . " // $what CANNOT CHANGE (A CORRECTION IS DATED IN AN OPEN PERIOD)", 409);
    }
}

/** True only for a real calendar date written YYYY-MM-DD (rejects 2026-13-01, 2026-02-30). */
function is_iso_date(mixed $v): bool
{
    if (!is_string($v) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) {
        return false;
    }
    $d = DateTime::createFromFormat('!Y-m-d', $v);
    return $d !== false && $d->format('Y-m-d') === $v;
}

/** RAG of a variance %: within 5 = G, within 10 = A, else R. */
function rag_var(?string $pct): string
{
    if ($pct === null) {
        return 'A';
    }
    $abs = (float) ltrim($pct, '-'); // comparison only, not money arithmetic
    return $abs <= 5 ? 'G' : ($abs <= 10 ? 'A' : 'R');
}

// ---------------------------------------------------------------- users / scope
function user_has_perm(int $uid, string $perm): bool
{
    return (bool) db_val('SELECT JSON_CONTAINS(Upermission1, JSON_QUOTE(?)) FROM users_tb1 WHERE Uid1 = ?', [$perm, $uid]);
}
/** ACCTMGR see only their own clients' invoices; finance, CEO and the CFO see everything. */
function inv_scope(string $v = 'v'): array
{
    if (is_role('ACCTMGR')) {
        return ["$v.AcctUid1 = ?", [me_id()]];
    }
    return ['1 = 1', []];
}

// ---------------------------------------------------------------- contracts / invoices
/** Contract from vw_contracts1 plus client flags and the order form (compliance review). */
function contract_get(int $id): array
{
    $c = db_one('SELECT v.*, c.Code1 AS ClientCode, c.Regulated1, c.AiLimit1, c.Currency1, ct.Order1, ct.AutoRenew1, ct.NoticeDays1
                   FROM vw_contracts1 v JOIN cgo_clients_tb1 c ON c.CLIid1 = v.CLIid1 JOIN cgo_contracts_tb1 ct ON ct.CTRid1 = v.CTRid1
                  WHERE v.CTRid1 = ?', [$id]) ?? json_error('CONTRACT NOT FOUND', 404);
    $o = json_decode((string) ($c['Order1'] ?? ''), true);
    $c['order'] = is_array($o) ? $o : [];
    unset($c['Order1']);
    return $c;
}

function invoice_get(int $id): array
{
    [$sw, $sp] = inv_scope();
    $i = db_one("SELECT i.*, v.No1 AS ContractNo, v.CLIid1, v.Company1, v.AcctUid1, v.OwnerUid1, v.PTRid1, v.DEALid1, v.Setup1, v.DownPct1, v.Terms1, v.Status1 AS ContractStatus,
                        c.Code1 AS ClientCode, c.AiLimit1, c.Legal1, c.Address1, c.Country1, c.Currency1, u.Unamefull1 AS CreatedBy, a.Unamefull1 AS ApprovedBy
                   FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = v.CLIid1
                   JOIN users_tb1 u ON u.Uid1 = i.Uid1 LEFT JOIN users_tb1 a ON a.Uid1 = i.ApproveUid1
                  WHERE i.INVid1 = ? AND $sw", array_merge([$id], $sp));
    return $i ?? json_error('INVOICE NOT FOUND', 404);
}

function next_invoice_no(string $issue): string
{
    $prefix = 'KAM-INV-' . substr($issue, 0, 4) . '-';
    $max = db_val('SELECT MAX(CAST(SUBSTRING(No1, ?) AS UNSIGNED)) FROM cfo_invoices_tb1 WHERE No1 LIKE ?', [strlen($prefix) + 1, $prefix . '%']);
    return $prefix . str_pad((string) ((int) $max + 1), 4, '0', STR_PAD_LEFT);
}

/** Setup deposit of a contract = ROUND(Setup1 x DownPct1 / 100, 2). */
function deposit_of(array $ctr): string
{
    return dpct((string) $ctr['Setup1'], (string) ($ctr['DownPct1'] ?? pct_setting('cfo.downpayment_pct', '50')));
}

/** Total1 = SUM(lines); Balance1 = Total1 - Paid1 (Draft invoices only). */
function invoice_retotal(int $invId): void
{
    db_exec('UPDATE cfo_invoices_tb1 i SET i.Total1 = (SELECT COALESCE(SUM(l.Amount1), 0) FROM cfo_invlines_tb1 l WHERE l.INVid1 = i.INVid1),
                    i.Balance1 = (SELECT COALESCE(SUM(l.Amount1), 0) FROM cfo_invlines_tb1 l WHERE l.INVid1 = i.INVid1) - i.Paid1 WHERE i.INVid1 = ?', [$invId]);
}

/** Paid1 / Balance1 / Status1 from the payments (called inside the payment transaction). Returns the new row. */
function invoice_apply_payments(int $invId): array
{
    db_exec("UPDATE cfo_invoices_tb1 i SET i.Paid1 = (SELECT COALESCE(SUM(p.Amount1), 0) FROM cfo_payments_tb1 p WHERE p.INVid1 = i.INVid1) WHERE i.INVid1 = ?", [$invId]);
    db_exec("UPDATE cfo_invoices_tb1 SET Balance1 = Total1 - Paid1,
                    Status1 = CASE WHEN Paid1 >= Total1 AND Total1 > 0 THEN 'Paid' WHEN Paid1 > 0 THEN 'Partially Paid' ELSE Status1 END WHERE INVid1 = ?", [$invId]);
    return db_one('SELECT * FROM cfo_invoices_tb1 WHERE INVid1 = ?', [$invId]);
}

/** Creates an invoice with its lines (Draft). $lines: [Description1, Qty1, Rate1, Source1, Ref1, SRVid1]. */
function invoice_create(int $ctrId, string $type, string $period, string $issue, string $due, array $lines, array $auditExtra = []): array
{
    guard_period($issue, 'AN INVOICE');
    $no = next_invoice_no($issue);
    $id = db_insert('cfo_invoices_tb1', ['Uid1' => me_id(), 'CTRid1' => $ctrId, 'No1' => $no, 'Type1' => $type, 'Period1' => $period, 'Issue1' => $issue, 'Due1' => $due, 'Status1' => 'Draft']);
    foreach ($lines as $l) {
        line_insert($id, $l);
    }
    invoice_retotal($id);
    $row = db_one('SELECT * FROM cfo_invoices_tb1 WHERE INVid1 = ?', [$id]);
    audit('CREATE', "cfo_invoices_tb1:$id", null, $row + ['lines' => count($lines)] + $auditExtra);
    return $row;
}

function line_insert(int $invId, array $l): int
{
    $amount = d2('CAST(? AS DECIMAL(10,2)) * CAST(? AS DECIMAL(18,2))', [$l['Qty1'] ?? '1', $l['Rate1']]);
    return db_insert('cfo_invlines_tb1', ['Uid1' => me_id(), 'INVid1' => $invId, 'SRVid1' => $l['SRVid1'] ?? null, 'Description1' => mb_substr((string) $l['Description1'], 0, 300),
        'Qty1' => $l['Qty1'] ?? '1.00', 'Rate1' => $l['Rate1'], 'Amount1' => $amount, 'Source1' => $l['Source1'], 'Ref1' => $l['Ref1'] ?? null]);
}

/** Is this source row already on a non-void invoice line (optionally for one invoice period)? */
function already_billed(string $ref, ?string $period = null): ?string
{
    $sql = "SELECT i.No1 FROM cfo_invlines_tb1 l JOIN cfo_invoices_tb1 i ON i.INVid1 = l.INVid1 WHERE l.Ref1 = ? AND i.Status1 <> 'Void' AND l.Amount1 <> 0";
    $p = [$ref];
    if ($period !== null) {
        $sql .= ' AND i.Period1 = ?';
        $p[] = $period;
    }
    $v = db_val($sql . ' LIMIT 1', $p);
    return $v === null ? null : (string) $v;
}

/** The non-void invoice of a type for a contract (Setup Deposit / Setup Balance are once per contract). */
function contract_invoice(int $ctrId, string $type): ?array
{
    return db_one("SELECT * FROM cfo_invoices_tb1 WHERE CTRid1 = ? AND Type1 = ? AND Status1 <> 'Void' ORDER BY INVid1 LIMIT 1", [$ctrId, $type]);
}

function setup_line(int $proId): ?array
{
    return db_one("SELECT l.*, s.Code1 AS SrvCode, COALESCE(l.PkgName1, s.Name1) AS SrvName FROM cgo_prolines_tb1 l LEFT JOIN cgo_services_tb1 s ON s.SRVid1 = l.SRVid1
                    WHERE l.PROid1 = ? AND l.Billing1 = 'Setup' AND l.Qty1 > 0 ORDER BY l.PLIid1 LIMIT 1", [$proId]);
}

// ---------------------------------------------------------------- biweekly invoices (schedule and rules: shared/biweekly.php)
/** Contracts billed biweekly, with what biweekly_invoices() needs. $where filters v.* (vw_contracts1). */
function biweekly_contracts(string $where, array $params = []): array
{
    return db_all("SELECT v.CTRid1, v.No1, v.Company1, v.PROid1, v.Setup1, v.DownPct1, v.BalanceDue1, v.MRR1, v.MonthlyStart1, v.End1, v.Terms1, v.Frequency1, v.Status1, v.Activation1, ct.Order1
                     FROM vw_contracts1 v JOIN cgo_contracts_tb1 ct ON ct.CTRid1 = v.CTRid1 WHERE v.Frequency1 = ? AND $where ORDER BY v.Company1", array_merge([BIWEEKLY], $params));
}

/** The biweekly invoices of a contract dated $from to $until, with their lines. Each line has its own Ref1 (#s1 = setup part 1, #b1 = first half month), so nothing is billed twice. */
function biweekly_invoices(array $c, string $from, string $until): array
{
    $slots = array_values(array_filter(biweekly_slots($c, $until), fn ($s) => $s['day'] >= $from));
    if (!$slots) {
        return [];
    }
    $fees = db_all("SELECT l.PLIid1, l.SRVid1, l.Description1, l.Qty1, l.Rate1, l.PkgName1, s.Code1, s.Name1 FROM cgo_prolines_tb1 l LEFT JOIN cgo_services_tb1 s ON s.SRVid1 = l.SRVid1
                      WHERE l.PROid1 = ? AND l.Billing1 = 'Monthly' AND l.Qty1 > 0", [$c['PROid1']]);
    $sl = setup_line((int) $c['PROid1']);
    $parts = setup_parts($c);
    $pay = plan_money((string) $c['Setup1'], (string) $c['MRR1'], $parts);
    $day = fn (string $d) => date('j M Y', strtotime($d));
    foreach ($slots as &$s) {
        $s['lines'] = [];
        if ($s['setup']) {
            $s['lines'][] = ['Ref1' => 'cgo_prolines_tb1:' . ($sl['PLIid1'] ?? 'setup-' . $c['CTRid1']) . '#s' . $s['setup'], 'SRVid1' => $sl['SRVid1'] ?? null, 'Source1' => 'Setup',
                'Description1' => ($sl['PkgName1'] ?? trim(($sl['SrvCode'] ?? '') . ' ' . ($sl['SrvName'] ?? ''))) . " — setup fee, part {$s['setup']} of $parts", 'Rate1' => $s['setup'] === $parts ? $pay['lastPart'] : $pay['part']];
        }
        foreach ($s['half'] ? $fees : [] as $l) {
            $half = d2('CAST(? AS DECIMAL(10,2)) * CAST(? AS DECIMAL(18,2)) / 2', [$l['Qty1'], $l['Rate1']]);
            $s['lines'][] = ['Ref1' => "cgo_prolines_tb1:{$l['PLIid1']}#b{$s['half']}", 'SRVid1' => $l['SRVid1'], 'Source1' => 'Monthly',
                'Description1' => trim($l['PkgName1'] ?? ($l['Code1'] ? "{$l['Code1']} {$l['Name1']}" : $l['Description1'])) . ' — monthly management, half month ' . $day($s['day']) . ' to ' . $day($s['to']),
                'Rate1' => $s['half'] % 2 ? $half : d2('CAST(? AS DECIMAL(10,2)) * CAST(? AS DECIMAL(18,2)) - CAST(? AS DECIMAL(18,2))', [$l['Qty1'], $l['Rate1'], $half])];
        }
        $s['total'] = '0.00';                                    // what is not billed yet
        foreach ($s['lines'] as &$l) {
            $l += ['Qty1' => '1.00', 'Amount1' => $l['Rate1'], 'billed' => already_billed($l['Ref1'])];
            $s['total'] = $l['billed'] ? $s['total'] : dadd($s['total'], $l['Amount1']);
        }
        unset($l);
    }
    unset($s);
    return $slots;
}

// ---------------------------------------------------------------- attribution (same rules as the CGO system)
function attribution(array $deal): ?array
{
    if (!$deal['PTRid1']) {
        return null;
    }
    $ptr = db_one('SELECT PTRid1, Code1, Name1, Type1, Status1, CLIid1, ParentPTRid1 FROM cgo_partners_tb1 WHERE PTRid1 = ?', [$deal['PTRid1']]);
    $days = (int) setting('cgo.attribution_days', '90');
    $months = (int) setting('cgo.duplicate_months', '12');
    $rules = [];
    $rules[] = ['rule' => 'Partner is Active', 'ok' => $ptr && $ptr['Status1'] === 'Active', 'detail' => $ptr ? "{$ptr['Code1']} is {$ptr['Status1']}" : 'Partner not found'];
    $rules[] = ['rule' => 'Deal has a referral date (Referred1)', 'ok' => (bool) $deal['Referred1'], 'detail' => $deal['Referred1'] ?: 'No referral date recorded'];
    if ($deal['Referred1']) {
        $end = $deal['Closed1'] ?: date('Y-m-d');
        $gap = (int) db_val('SELECT DATEDIFF(?, ?)', [$end, $deal['Referred1']]);
        $rules[] = ['rule' => "Closes within $days days of the referral", 'ok' => $gap <= $days, 'detail' => "$gap days (limit $days)"];
        $earlier = db_val("SELECT MIN(DEALdate1) FROM cgo_deals_tb1 WHERE CLIid1 = ? AND DEALid1 <> ? AND DEALdate1 < ? AND DEALdate1 >= DATE_SUB(?, INTERVAL $months MONTH)",
            [$deal['CLIid1'], $deal['DEALid1'], $deal['Referred1'] . ' 00:00:00', $deal['Referred1']]);
        $rules[] = ['rule' => "No earlier CRM record for the client in the previous $months months", 'ok' => !$earlier, 'detail' => $earlier ? "Earlier deal created $earlier" : 'None found'];
    }
    $self = $ptr && $ptr['CLIid1'] && (int) $ptr['CLIid1'] === (int) $deal['CLIid1'];
    $rules[] = ['rule' => 'Not a self-referral or duplicate account', 'ok' => !$self, 'detail' => $self ? "The partner's own client record" : 'OK'];
    $failed = array_values(array_filter($rules, fn ($r) => !$r['ok']));
    return ['valid' => !$failed, 'label' => $failed ? 'ATTRIBUTION FAILED // ' . strtoupper($failed[0]['rule']) : 'ATTRIBUTION VALID', 'rules' => $rules, 'partner' => $ptr];
}

// ---------------------------------------------------------------- deposit paid -> allocation + commissions
/**
 * Runs inside the payment transaction when a Setup Deposit invoice becomes fully Paid:
 *  - Marketing Allocation = cfo.marketing_allocation_pct of the deposit (recorded separately from commissions);
 *  - Outright for the referring partner (Eligible if the attribution is valid, otherwise Pending with the failed rule);
 *  - Uni-Level for the sponsor of a Co-Growth Partner (5% of that Outright); never deeper, never on monthly fees;
 *  - Client Referral credit (SDT) for the existing client whose code brought this new client;
 *  - Staff commission for the deal owner if cfo.staff_commission_pct > 0.
 * Idempotent: a type already recorded for the invoice is not created twice.
 * $base = the amount it is calculated on when the contract has no deposit (on_setup_share_paid).
 */
function on_deposit_paid(array $inv, ?string $base = null): array
{
    $made = [];
    $of = $base === null ? 'setup deposit' : 'first half of the setup fee (no deposit)';
    $has = fn (string $type) => (bool) db_val("SELECT 1 FROM cfo_commissions_tb1 WHERE INVid1 = ? AND Type1 = ? AND Status1 <> 'Rejected'", [$inv['INVid1'], $type]);
    $deposit = $base ?? (string) $inv['Total1'];
    if (!$has('Marketing Allocation')) {
        $amt = dpct($deposit, pct_setting('cfo.marketing_allocation_pct', '10'));
        $id = db_insert('cfo_commissions_tb1', ['Uid1' => me_id(), 'INVid1' => $inv['INVid1'], 'Type1' => 'Marketing Allocation', 'Amount1' => $amt, 'PayAs1' => 'Cash', 'Status1' => 'Approved',
            'Reason1' => 'Marketing allocation ' . pct_setting('cfo.marketing_allocation_pct', '10') . '% of the verified ' . $of]);
        audit('CREATE', "cfo_commissions_tb1:$id", null, ['Type1' => 'Marketing Allocation', 'Amount1' => $amt, 'auto' => 'deposit paid']);
        $made[] = 'MARKETING ALLOCATION ' . $amt;
    }
    $deal = db_one('SELECT d.* FROM cgo_deals_tb1 d JOIN vw_contracts1 v ON v.DEALid1 = d.DEALid1 WHERE v.CTRid1 = ?', [$inv['CTRid1']]);
    if ($deal && $deal['PTRid1'] && !$has('Outright') && !ptr_is_main(db_one('SELECT Code1 FROM cgo_partners_tb1 WHERE PTRid1 = ?', [$deal['PTRid1']]))) {   // the main account never earns
        $att = attribution($deal);
        $ptr = $att['partner'];
        // Growth Partner term (Manual v1.7 sec 4, shared/partner_program.php): a TERMINATED partner earns nothing
        // and gets no Qualified Client extension. Otherwise a valid referral is a Qualified Client: +3 months.
        $full = db_one('SELECT * FROM cgo_partners_tb1 WHERE PTRid1 = ?', [$ptr['PTRid1']]);
        $terminated = ptr_state($full) === 'terminated';
        $status = $terminated ? 'Rejected' : ($att['valid'] ? 'Eligible' : 'Pending');
        $out = dpct($deposit, pct_setting('cfo.outright_pct', '10'));
        $why = $terminated ? 'NO COMMISSION // PARTNER TERM ENDED (TERMINATED AFTER GRACE)'
            : ($att['valid'] ? 'Outright ' . pct_setting('cfo.outright_pct', '10') . '% of qualifying ' . $of : mb_substr($att['label'], 0, 200));
        $id = db_insert('cfo_commissions_tb1', ['Uid1' => me_id(), 'INVid1' => $inv['INVid1'], 'Type1' => 'Outright', 'PTRid1' => $ptr['PTRid1'], 'Amount1' => $out,
            'PayAs1' => $ptr['CLIid1'] ? 'SDT' : 'Cash', 'Status1' => $status, 'Reason1' => $why]);
        audit('CREATE', "cfo_commissions_tb1:$id", null, ['Type1' => 'Outright', 'Amount1' => $out, 'Status1' => $status]);
        $made[] = "OUTRIGHT $out ($status)";
        if (!$terminated && $att['valid'] && ptr_qualified_client((int) $ptr['PTRid1'], 'cfo_invoices_tb1:' . $inv['INVid1'])) {
            $made[] = 'QUALIFIED CLIENT // ' . $ptr['Code1'] . ' TERM +3 MONTHS';
        }
        if (!$terminated && $ptr['Type1'] === 'Co-Growth Partner' && $ptr['ParentPTRid1'] && !$has('Uni-Level')) {
            // Uni-Level goes to the first ACTIVE upline (an inactive or terminated sponsor is passed over, sec 6.2).
            $sp = ptr_active_upline((int) $ptr['ParentPTRid1']);
            if ($sp && !ptr_is_main($sp)) {                    // KAM's main account (top of the tree) never earns
                $uni = dpct($out, pct_setting('cfo.unilevel_pct', '5'));
                $id = db_insert('cfo_commissions_tb1', ['Uid1' => me_id(), 'INVid1' => $inv['INVid1'], 'Type1' => 'Uni-Level', 'PTRid1' => $sp['PTRid1'], 'Amount1' => $uni,
                    'PayAs1' => $sp['CLIid1'] ? 'SDT' : 'Cash', 'Status1' => $status, 'Reason1' => 'Uni-Level ' . pct_setting('cfo.unilevel_pct', '5') . '% of the Co-Growth Partner Outright'
                        . ((int) $sp['PTRid1'] !== (int) $ptr['ParentPTRid1'] ? ' (sponsor inactive: rolled up)' : '')]);
                audit('CREATE', "cfo_commissions_tb1:$id", null, ['Type1' => 'Uni-Level', 'Amount1' => $uni, 'Status1' => $status]);
                $made[] = "UNI-LEVEL $uni ($status)";
            }
        }
    }
    // An existing client's code brought this new client: Service Discount Tokens (SDT) for that client, never cash (shared/client_referral.php)
    if ($deal && $deal['RefCLIid1'] && !$deal['PTRid1'] && !$has(CREF_TYPE)) {
        $cr = cref_rules($deal, (int) $inv['INVid1']);
    } else {
        $cr = null;
    }
    if ($cr && !$cr['spent']) {                             // first package only: a later package of the same client gives no credit
        $amt = dpct($deposit, cref_pct());
        $status = $cr['valid'] ? 'Eligible' : 'Pending';
        $id = db_insert('cfo_commissions_tb1', ['Uid1' => me_id(), 'INVid1' => $inv['INVid1'], 'Type1' => CREF_TYPE, 'RefCLIid1' => $deal['RefCLIid1'], 'Amount1' => $amt, 'PayAs1' => 'SDT', 'Status1' => $status,
            'Reason1' => $cr['valid'] ? 'Client referral tokens (SDT) ' . cref_pct() . "% of the new client's $of" : mb_substr($cr['label'], 0, 200)]);
        audit('CREATE', "cfo_commissions_tb1:$id", null, ['Type1' => CREF_TYPE, 'RefCLIid1' => $deal['RefCLIid1'], 'Amount1' => $amt, 'Status1' => $status]);
        $made[] = "CLIENT REFERRAL TOKENS (SDT) $amt ($status)";
    }
    $staffPct = pct_setting('cfo.staff_commission_pct', '0');
    if ($deal && dcmp($staffPct, '0') > 0 && !$has('Staff')) {
        $amt = dpct($deposit, $staffPct);
        $id = db_insert('cfo_commissions_tb1', ['Uid1' => me_id(), 'INVid1' => $inv['INVid1'], 'Type1' => 'Staff', 'PayeeUid1' => $deal['OwnerUid1'], 'Amount1' => $amt, 'PayAs1' => 'Cash',
            'Status1' => 'Eligible', 'Reason1' => "Staff commission $staffPct% of the $of"]);
        audit('CREATE', "cfo_commissions_tb1:$id", null, ['Type1' => 'Staff', 'Amount1' => $amt]);
        $made[] = "STAFF $amt";
    }
    return $made;
}

/**
 * No setup deposit: the same allocation and commissions, on the same amount (50% of the setup fee), once the client has paid that
 * much of the setup fee with biweekly invoices. One time per contract, on the invoice that reached it.
 */
function on_setup_share_paid(array $inv): array
{
    $c = db_one('SELECT CTRid1, Setup1, DownPct1 FROM vw_contracts1 WHERE CTRid1 = ?', [$inv['CTRid1']]);
    if ($inv['Type1'] !== BIWEEKLY || $inv['Status1'] !== 'Paid' || !no_deposit($c) || dcmp((string) $c['Setup1'], '0') <= 0) {
        return [];
    }
    $first = db_val("SELECT m.INVid1 FROM cfo_commissions_tb1 m JOIN cfo_invoices_tb1 i ON i.INVid1 = m.INVid1 WHERE i.CTRid1 = ? AND m.Type1 = 'Marketing Allocation' AND m.Status1 <> 'Rejected' LIMIT 1", [$c['CTRid1']]);
    if ($first !== null && (int) $first !== (int) $inv['INVid1']) {
        return [];
    }
    $base = dpct((string) $c['Setup1'], pct_setting('cfo.downpayment_pct', '50'));
    $paid = dsql("SELECT COALESCE(SUM(l.Amount1), 0) FROM cfo_invlines_tb1 l JOIN cfo_invoices_tb1 i ON i.INVid1 = l.INVid1 WHERE i.CTRid1 = ? AND i.Status1 = 'Paid' AND l.Source1 = 'Setup'", [$c['CTRid1']]);
    return dcmp($paid, $base) >= 0 ? on_deposit_paid($inv, $base) : [];
}

// SDT (Service Discount Tokens; 1 SDT = US$1): sdt_balance() / sdt_for() are in shared/client_referral.php

// ---------------------------------------------------------------- ACTIVATION gate (QA Reviewer Manual sec 05)
/** The five checks; AUTHORIZE ACTIVATION is enabled only when every one passes. */
function activation_checks(int $ctrId): array
{
    $c = contract_get($ctrId);
    $ref = "cgo_contracts_tb1:$ctrId";
    $review = task_latest('CONTRACT_REVIEW', $ref);
    $signed = (bool) db_val("SELECT 1 FROM files_tb1 WHERE Ref1 = ? AND Kind1 = 'Contract' LIMIT 1", [$ref]);
    $none = no_deposit($c);
    $dep = $none ? null : contract_invoice($ctrId, 'Setup Deposit');
    $need = deposit_of($c);
    $checks = [];
    $checks[] = ['key' => 'contract', 'label' => '1 CONTRACT // CONTRACT_REVIEW Approved and the signed contract file exists',
        'ok' => ($review['Status1'] ?? '') === 'Approved' && $signed && $c['Status1'] === 'Signed',
        'detail' => 'Review: ' . ($review['Status1'] ?? 'none') . ' · signed file: ' . ($signed ? 'yes' : 'NO') . ' · contract: ' . $c['Status1']];
    if (no_setup_fee($c)) { // monthly fee only: no setup fee, so no deposit; billing starts with the monthly fee
        $gap = empty($c['MonthlyStart1']) ? 'No monthly billing start date (MonthlyStart1)' : null;
        $checks[] = ['key' => 'plan', 'label' => '2 PAYMENT PLAN // monthly fee only: no setup fee and no deposit', 'ok' => !$gap,
            'detail' => $gap ?? 'Monthly fee ' . $c['MRR1'] . ' (' . $c['Frequency1'] . ') from ' . $c['MonthlyStart1']];
        return ['contract' => $c, 'deposit' => null, 'required' => '0.00', 'noDeposit' => true, 'noSetup' => true, 'checks' => $checks, 'allOk' => !array_filter($checks, fn ($x) => !$x['ok'])];
    }
    if ($none) { // the signed contract says: nothing is paid before work starts
        $gap = plan_gap($c) ?? ($c['Frequency1'] !== BIWEEKLY ? 'Billing is ' . $c['Frequency1'] : (biweekly_slots($c, (string) ($c['End1'] ?: '9999-12-31')) ? null : 'No first invoice date'));
        $checks[] = ['key' => 'plan', 'label' => '2 PAYMENT PLAN // no setup deposit: the setup fee is on the first biweekly invoices', 'ok' => !$gap,
            'detail' => $gap ?? 'Setup ' . $c['Setup1'] . ' over ' . setup_parts($c) . ' invoice(s) · first invoice ' . ((float) $c['Setup1'] > 0 ? $c['BalanceDue1'] : $c['MonthlyStart1'])];
        return ['contract' => $c, 'deposit' => null, 'required' => '0.00', 'noDeposit' => true, 'checks' => $checks, 'allOk' => !array_filter($checks, fn ($x) => !$x['ok'])];
    }
    $checks[] = ['key' => 'invoice', 'label' => '2 INVOICE // Setup Deposit invoice = Setup1 x DownPct1 / 100',
        'ok' => $dep && $dep['Status1'] !== 'Draft' && dcmp((string) $dep['Total1'], $need) === 0,
        'detail' => $dep ? "{$dep['No1']} {$dep['Status1']} · amount {$dep['Total1']} vs required $need" : "No deposit invoice (required $need)"];
    $paid = '0.00';
    $byCollector = false;
    $ledger = false;
    $payDetail = 'No payment recorded';
    if ($dep) {
        $pays = db_all('SELECT * FROM cfo_payments_tb1 WHERE INVid1 = ? ORDER BY Paid1', [$dep['INVid1']]);
        $paid = dsql('SELECT COALESCE(SUM(Amount1), 0) FROM cfo_payments_tb1 WHERE INVid1 = ?', [$dep['INVid1']]);
        $byCollector = $pays && array_reduce($pays, fn ($ok, $p) => $ok && (int) $p['Uid1'] !== (int) $dep['Uid1'] && user_has_perm((int) $p['Uid1'], 'cfo.payments.verify'), true);
        $ledger = $pays && array_reduce($pays, fn ($ok, $p) => $ok && $p['Method1'] !== 'SDT' ? ($ok && trim((string) $p['Reference1']) !== ''
            && (bool) db_val('SELECT 1 FROM cfo_bank_tb1 WHERE AsOf1 BETWEEN ? AND DATE_ADD(?, INTERVAL 7 DAY) LIMIT 1', [$p['Paid1'], $p['Paid1']])) : $ok, true);
        if ($pays) {
            $payDetail = count($pays) . " payment(s) total $paid of $need · recorded by " . implode(', ', array_map(fn ($p) => (string) db_val('SELECT Unamefull1 FROM users_tb1 WHERE Uid1 = ?', [$p['Uid1']]), $pays));
        }
    }
    $checks[] = ['key' => 'payment', 'label' => '3 PAYMENT // paid >= deposit, recorded by a Collection Officer (not the invoice creator)',
        'ok' => $dep && dcmp($paid, $need) >= 0 && $byCollector, 'detail' => $payDetail];
    $alloc = $dep ? db_one("SELECT * FROM cfo_commissions_tb1 WHERE INVid1 = ? AND Type1 = 'Marketing Allocation' AND Status1 <> 'Rejected'", [$dep['INVid1']]) : null;
    $checks[] = ['key' => 'allocation', 'label' => '4 ALLOCATION // Marketing Allocation recorded for the deposit invoice', 'ok' => (bool) $alloc,
        'detail' => $alloc ? "COM-{$alloc['COMid1']} {$alloc['Amount1']} ({$alloc['Status1']})" : 'Not recorded (created automatically when the deposit is fully paid)'];
    $checks[] = ['key' => 'ledger', 'label' => '5 LEDGER // every payment has a reference and a bank balance update within 7 days', 'ok' => $dep && $ledger,
        'detail' => $ledger ? 'Matched to bank balance updates' : 'Add the payment reference / update the bank balance (06 CASH)'];
    return ['contract' => $c, 'deposit' => $dep, 'required' => $need, 'checks' => $checks, 'allOk' => !array_filter($checks, fn ($x) => !$x['ok'])];
}

// ---------------------------------------------------------------- cash / MRR / forecast
/** Cash on hand at a date: SUM of the latest Balance1 per account with AsOf1 <= date. */
function cash_on_hand(string $asOf): string
{
    return dsql('SELECT COALESCE(SUM(b.Balance1), 0) FROM cfo_bank_tb1 b WHERE b.AsOf1 = (SELECT MAX(x.AsOf1) FROM cfo_bank_tb1 x WHERE x.Account1 = b.Account1 AND x.AsOf1 <= ?)', [$asOf]);
}
/** MRR of contracts active at a date (Signed / Ended, started, not yet ended, monthly billing started). */
function mrr_at(string $d): string
{
    return dsql("SELECT COALESCE(SUM(MRR1), 0) FROM vw_contracts1 WHERE Status1 IN ('Signed','Ended') AND Start1 <= ? AND (End1 IS NULL OR End1 >= ?) AND MonthlyStart1 IS NOT NULL AND MonthlyStart1 <= ?", [$d, $d, $d]);
}
/** Forecast scenarios (setting cfo.forecast): monthly growth % and collection %. */
function forecast_params(): array
{
    $f = setting_json('cfo.forecast', []);
    $def = ['Best' => ['growthPct' => 6, 'collectionPct' => 97], 'Base' => ['growthPct' => 3, 'collectionPct' => 92], 'Worst' => ['growthPct' => -2, 'collectionPct' => 80]];
    $out = [];
    foreach ($def as $k => $d) {
        $g = (string) ($f[$k]['growthPct'] ?? $d['growthPct']);
        $c = (string) ($f[$k]['collectionPct'] ?? $d['collectionPct']);
        $out[$k] = ['growthPct' => preg_match('/^-?\d{1,2}(\.\d{1,2})?$/', $g) ? $g : (string) $d['growthPct'], 'collectionPct' => preg_match('/^\d{1,3}(\.\d{1,2})?$/', $c) ? $c : (string) $d['collectionPct']];
    }
    return $out;
}
/**
 * 12-month rolling revenue forecast from the MRR active at $asOf (month 1 = the month after $asOf's month),
 * compounding each scenario's monthly growth in DECIMAL, plus contracted setup balances not yet invoiced in month 1.
 */
function forecast12(string $asOf): array
{
    $mrr = mrr_at($asOf);
    $setupDue = dsql("SELECT COALESCE(SUM(v.Setup1 - ROUND(v.Setup1 * v.DownPct1 / 100, 2)), 0) FROM vw_contracts1 v WHERE v.Status1 = 'Signed' AND v.DownPct1 > 0 AND v.BalanceDue1 > ?
                        AND NOT EXISTS (SELECT 1 FROM cfo_invoices_tb1 i WHERE i.CTRid1 = v.CTRid1 AND i.Type1 = 'Setup Balance' AND i.Status1 <> 'Void')", [$asOf]);
    $setupDue = dadd($setupDue, dsql("SELECT COALESCE(SUM(v.Setup1 - COALESCE((SELECT SUM(l.Amount1) FROM cfo_invlines_tb1 l JOIN cfo_invoices_tb1 i ON i.INVid1 = l.INVid1
                        WHERE i.CTRid1 = v.CTRid1 AND l.Source1 = 'Setup' AND i.Status1 <> 'Void'), 0)), 0) FROM vw_contracts1 v WHERE v.Status1 = 'Signed' AND v.DownPct1 = 0")); // no deposit: parts not billed yet
    $months = [];
    $first = date('Y-m', strtotime(substr($asOf, 0, 7) . '-01 +1 month'));
    for ($k = 0; $k < 12; $k++) {
        $months[] = date('Y-m', strtotime("$first-01 +$k month"));
    }
    $out = ['asOf' => $asOf, 'mrr' => $mrr, 'setupBalances' => $setupDue, 'months' => $months, 'scenarios' => []];
    foreach (forecast_params() as $name => $p) {
        $rev = $mrr;
        $rows = [];
        $total = '0.00';
        $coll = '0.00';
        foreach ($months as $k => $m) {
            if ($k > 0) {
                $rev = d2('CAST(? AS DECIMAL(18,2)) * (100 + CAST(? AS DECIMAL(9,4))) / 100', [$rev, $p['growthPct']]);
            }
            $r = $k === 0 ? dadd($rev, $setupDue) : $rev;
            $c = dpct($r, $p['collectionPct']);
            $rows[] = ['month' => $m, 'revenue' => $r, 'collected' => $c];
            $total = dadd($total, $r);
            $coll = dadd($coll, $c);
        }
        $out['scenarios'][$name] = $p + ['rows' => $rows, 'total' => $total, 'collected' => $coll];
    }
    return $out;
}

// ---------------------------------------------------------------- receivables
/** AR aging at a date: buckets by days past Due1 for invoices still open at that date. */
function aging(string $asOf, array $scope = ['1 = 1', []]): array
{
    [$sw, $sp] = $scope;
    $rows = db_all("SELECT i.INVid1, i.No1, i.Type1, i.Due1, i.Total1, i.Status1, v.CLIid1, v.Company1, v.AcctUid1,
                           i.Total1 - COALESCE((SELECT SUM(p.Amount1) FROM cfo_payments_tb1 p WHERE p.INVid1 = i.INVid1 AND p.Paid1 <= ?), 0) AS Open1,
                           DATEDIFF(?, i.Due1) AS daysLate
                      FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1
                     WHERE i.Status1 NOT IN ('Draft', 'Void') AND i.Issue1 <= ? AND $sw
                    HAVING Open1 > 0", array_merge([$asOf, $asOf, $asOf], $sp));
    $b = ['current' => '0.00', 'd1_30' => '0.00', 'd31_60' => '0.00', 'd61_90' => '0.00', 'd90' => '0.00', 'total' => '0.00'];
    foreach ($rows as &$r) {
        $d = (int) $r['daysLate'];
        $k = $d <= 0 ? 'current' : ($d <= 30 ? 'd1_30' : ($d <= 60 ? 'd31_60' : ($d <= 90 ? 'd61_90' : 'd90')));
        $r['bucket'] = $k;
        $b[$k] = dadd($b[$k], (string) $r['Open1']);
        $b['total'] = dadd($b['total'], (string) $r['Open1']);
    }
    unset($r);
    return ['buckets' => $b, 'rows' => $rows];
}

/** Latest promise-to-pay (Reminder note with Due1) of an invoice, and whether it is broken. */
function promise_of(int $invId, string $balance): ?array
{
    $n = db_one("SELECT NOTid1, Due1, Body1, NOTdate1 FROM notes_tb1 WHERE Ref1 = ? AND Type1 = 'Reminder' AND Due1 IS NOT NULL ORDER BY NOTid1 DESC LIMIT 1", ["cfo_invoices_tb1:$invId"]);
    if (!$n) {
        return null;
    }
    $n['broken'] = $n['Due1'] < date('Y-m-d') && dcmp($balance, '0') > 0;
    return $n;
}

/** Task of this system by id (404 if not a cfo task). */
function cfo_task(int $id): array
{
    $t = task_get($id);
    if (!$t || $t['ToSys1'] !== 'cfo') {
        json_error('TASK NOT FOUND', 404);
    }
    return $t;
}
function ref_id(string $ref): int
{
    return (int) (explode(':', $ref, 2)[1] ?? 0);
}

function csv_line(array $cols): string
{
    return implode(',', array_map(static function ($c) {
        $c = (string) $c;
        if ($c !== '' && in_array($c[0], ['=', '+', '-', '@'], true)) {
            $c = "'" . $c; // spreadsheet formula injection guard
        }
        return '"' . str_replace('"', '""', $c) . '"';
    }, $cols)) . "\r\n";
}
