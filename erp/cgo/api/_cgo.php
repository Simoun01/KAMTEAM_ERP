<?php
// CGO Growth Desk - helpers shared by this system's API files only (not an endpoint; api/.htaccess blocks "_" files).
// Record scope (B4): SALES see their own deals (OwnerUid1), ACCTMGR their clients (AcctUid1), the CGO, its deputies
// (Sales Manager / Business Development Manager, who hold cgo.pipeline.qualify) and the CEO see everything.
// Other chiefs (CFO, COO, CTO) and PMs read with their own view permissions and never write here.
declare(strict_types=1);
if (!defined('APP_SYSTEM')) {
    http_response_code(404);
    exit;
}

const INDUSTRIES = ['Real Estate', 'Healthcare & Senior Care', 'E-commerce', 'Retail', 'Professional Services', 'Construction & Engineering', 'Hospitality', 'Network Marketing', 'Other'];
const SIZES = ['Sole proprietor', '2-10', '11-50', '51-100', '100+'];
const CLIENT_STATUSES = ['Prospect', 'Onboarding', 'Active', 'Paused', 'Former'];
const CHANNELS = ['Email', 'Phone', 'Zoom', 'WhatsApp', 'Other'];
const DEAL_TYPES = ['New', 'Expansion', 'Renewal'];
const SOURCES = ['Website', 'Inbound', 'Outbound', 'Referral', 'Partner', 'Social', 'Search', 'Email', 'Other'];
const INBOUND = ['Website', 'Inbound', 'Referral', 'Partner', 'Social', 'Search'];
const OUTBOUND = ['Outbound', 'Email'];
const STAGES = ['New', 'Contacted', 'Qualified', 'Discovery', 'Proposal Sent', 'Negotiation', 'Closed Won', 'Closed Lost'];
const OPEN_STAGES = ['New', 'Contacted', 'Qualified', 'Discovery', 'Proposal Sent', 'Negotiation'];
const LOST_REASONS = ['Budget', 'Timing', 'Chose competitor', 'No decision', 'Scope mismatch', 'Unqualified', 'Duplicate', 'Other'];
const PRO_STATUSES = ['Draft', 'Scope Review', 'Pending Discount', 'Ready', 'Sent', 'Accepted', 'Declined', 'Expired', 'Deleted'];
const LINE_BILLING = ['Setup', 'Monthly', 'Hourly', 'Milestone', 'One-time'];
const CUSTOM_BILLING = ['One-time', 'Hourly', 'Milestone'];
const FREQUENCIES = ['Monthly', 'Biweekly', 'Quarterly', 'Milestone', 'One-time'];
const CADENCES = ['Weekly', 'Monthly', 'Milestone'];
const CTR_STATUSES = ['Draft', 'Compliance Review', 'Sent', 'Signed', 'Ended', 'Cancelled'];
const END_REASONS = ['Completed', 'Churned', 'Replaced'];
const PTR_TYPES = ['Growth Partner', 'Co-Growth Partner', 'Agency PTR'];
const PTR_STATUSES = ['Pending', 'Verified', 'Active', 'Inactive'];
const DIVISIONS_SRV = ['SEARCH', 'DIGMKT', 'BIZSYS', 'SOFTWARE', 'INTSYS', 'TECHSUP'];
const NO_GUARANTEE = 'KAM TEAM does not guarantee search rankings, AI citations, leads, sales or revenue.';
/** Order form (Order1) keys that must be filled before compliance review. */
const ORDER_KEYS = [
    'acceptance' => 'Acceptance criteria and review period', 'revisions' => 'Deliverable quantities and revision limits', 'supportHours' => 'Support hours',
    'responseTarget' => 'Response targets', 'initialTerm' => 'Initial term', 'renewal' => 'Renewal', 'cancellation' => 'Cancellation notice', 'refund' => 'Refund',
    'suspension' => 'Suspension', 'exit' => 'Exit and handover', 'ownership' => 'Ownership and licenses', 'liability' => 'Liability limits', 'law' => 'Governing law and venue',
    'thirdPartyCosts' => 'Third-party costs',
];

/** Last activity on a deal (alias d): newest of its creation, audit rows and notes. */
const DEAL_LAST_TOUCH = "GREATEST(d.DEALdate1, COALESCE((SELECT MAX(a.AUDdate1) FROM audit_tb1 a WHERE a.Ref1 = CONCAT('cgo_deals_tb1:', d.DEALid1)), d.DEALdate1),
                   COALESCE((SELECT MAX(n.NOTdate1) FROM notes_tb1 n WHERE n.Ref1 = CONCAT('cgo_deals_tb1:', d.DEALid1)), d.DEALdate1))";

/** Sees every client and deal (CGO, its deputies, CEO) or reads all as another chief / PM. */
function cgo_sees_all(): bool
{
    if (is_role('CGO', 'CEO') || can('cgo.pipeline.qualify')) {
        return true;
    }
    return !is_role('SALES', 'ACCTMGR');
}

/** [sql, params] limiting clients (alias $c) to my scope. */
function client_scope(string $c = 'c'): array
{
    if (cgo_sees_all()) {
        return ['1 = 1', []];
    }
    if (is_role('ACCTMGR')) {
        return ["$c.AcctUid1 = ?", [me_id()]];
    }
    return ["($c.Uid1 = ? OR EXISTS (SELECT 1 FROM cgo_deals_tb1 sx WHERE sx.CLIid1 = $c.CLIid1 AND sx.OwnerUid1 = ?))", [me_id(), me_id()]];
}

/** [sql, params] limiting deals (alias $d, joined client alias $c) to my scope. */
function deal_scope(string $d = 'd', string $c = 'c'): array
{
    if (cgo_sees_all()) {
        return ['1 = 1', []];
    }
    if (is_role('ACCTMGR')) {
        return ["$c.AcctUid1 = ?", [me_id()]];
    }
    return ["$d.OwnerUid1 = ?", [me_id()]];
}

function client_get(int $id): array
{
    [$sc, $sp] = client_scope('c');
    $c = db_one("SELECT c.*, a.Unamefull1 AS AcctName, p.Name1 AS PartnerName, p.Code1 AS PartnerCode FROM cgo_clients_tb1 c
                   LEFT JOIN users_tb1 a ON a.Uid1 = c.AcctUid1 LEFT JOIN cgo_partners_tb1 p ON p.PTRid1 = c.PTRid1
                  WHERE c.CLIid1 = ? AND $sc", array_merge([$id], $sp));
    if (!$c) {
        json_error('CLIENT NOT FOUND', 404);
    }
    return $c;
}

function deal_get(int $id): array
{
    [$sc, $sp] = deal_scope('d', 'c');
    $d = db_one("SELECT d.*, c.Company1, c.Code1 AS ClientCode, c.Industry1, c.AcctUid1, c.Regulated1, c.Status1 AS ClientStatus, o.Unamefull1 AS OwnerName,
                        p.Name1 AS PartnerName, p.Code1 AS PartnerCode, p.Status1 AS PartnerStatus,
                        (SELECT rc.Code1 FROM cgo_clients_tb1 rc WHERE rc.CLIid1 = d.RefCLIid1) AS RefClientCode
                   FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 JOIN users_tb1 o ON o.Uid1 = d.OwnerUid1
                   LEFT JOIN cgo_partners_tb1 p ON p.PTRid1 = d.PTRid1
                  WHERE d.DEALid1 = ? AND $sc", array_merge([$id], $sp));
    if (!$d) {
        json_error('DEAL NOT FOUND', 404);
    }
    return $d;
}

function proposal_get(int $id, bool $sync = true): array
{
    [$sc, $sp] = deal_scope('d', 'c');
    $p = db_one("SELECT p.*, d.Title1 AS DealTitle, d.Stage1 AS DealStage, d.OwnerUid1, d.CLIid1, d.Type1 AS DealType, c.Company1, c.Code1 AS ClientCode, c.Regulated1, c.AiLimit1, c.Legal1, c.Address1, c.Country1, c.Currency1
                   FROM cgo_proposals_tb1 p JOIN cgo_deals_tb1 d ON d.DEALid1 = p.DEALid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1
                  WHERE p.PROid1 = ? AND $sc", array_merge([$id], $sp));
    if (!$p) {
        json_error('PROPOSAL NOT FOUND', 404);
    }
    return $sync ? sync_proposal($p) : $p;
}

function contract_get(int $id): array
{
    [$sc, $sp] = deal_scope('v', 'v');
    $c = db_one("SELECT v.*, ct.AutoRenew1, ct.NoticeDays1, ct.Order1, ct.CTRdate1, ct.Uid1, c.Regulated1, c.AiLimit1, c.Code1 AS ClientCode, c.Status1 AS ClientStatus,
                        p.Version1 AS ProVersion, p.Title1 AS ProTitle, p.Status1 AS ProStatus, o.Unamefull1 AS OwnerName
                   FROM vw_contracts1 v JOIN cgo_contracts_tb1 ct ON ct.CTRid1 = v.CTRid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = v.CLIid1
                   JOIN cgo_proposals_tb1 p ON p.PROid1 = v.PROid1 JOIN users_tb1 o ON o.Uid1 = v.OwnerUid1
                  WHERE v.CTRid1 = ? AND $sc", array_merge([$id], $sp));
    if (!$c) {
        json_error('CONTRACT NOT FOUND', 404);
    }
    return sync_contract($c);
}

/** Is this record inside my scope? Used by api/common.php for the notes / files / history panels. */
function cgo_ref_in_scope(string $table, int $id): bool
{
    [$cs, $cp] = client_scope('c');
    [$ds, $dp] = deal_scope('d', 'c');
    return (bool) match ($table) {
        'cgo_clients_tb1' => db_val("SELECT 1 FROM cgo_clients_tb1 c WHERE c.CLIid1 = ? AND $cs", array_merge([$id], $cp)),
        'cgo_contacts_tb1' => db_val("SELECT 1 FROM cgo_contacts_tb1 n JOIN cgo_clients_tb1 c ON c.CLIid1 = n.CLIid1 WHERE n.CNTid1 = ? AND $cs", array_merge([$id], $cp)),
        'cgo_deals_tb1' => db_val("SELECT 1 FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE d.DEALid1 = ? AND $ds", array_merge([$id], $dp)),
        'cgo_proposals_tb1' => db_val("SELECT 1 FROM cgo_proposals_tb1 p JOIN cgo_deals_tb1 d ON d.DEALid1 = p.DEALid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE p.PROid1 = ? AND $ds", array_merge([$id], $dp)),
        'cgo_contracts_tb1' => db_val("SELECT 1 FROM cgo_contracts_tb1 t JOIN cgo_proposals_tb1 p ON p.PROid1 = t.PROid1 JOIN cgo_deals_tb1 d ON d.DEALid1 = p.DEALid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE t.CTRid1 = ? AND $ds", array_merge([$id], $dp)),
        default => true,
    };
}

function stage_prob(string $stage): int
{
    $map = setting_json('cgo.stage_probabilities', []);
    $def = ['New' => 5, 'Contacted' => 10, 'Qualified' => 25, 'Discovery' => 40, 'Proposal Sent' => 60, 'Negotiation' => 80, 'Closed Won' => 100, 'Closed Lost' => 0];
    return (int) ($map[$stage] ?? $def[$stage] ?? 0);
}

function stage_index(string $stage): int
{
    $i = array_search($stage, STAGES, true);
    return $i === false ? -1 : (int) $i;
}

/** Moves a deal forward to $stage if it is still earlier (used by proposal and contract events). */
function deal_advance(int $dealId, string $stage, string $why): void
{
    $d = db_one('SELECT DEALid1, Stage1, Prob1 FROM cgo_deals_tb1 WHERE DEALid1 = ?', [$dealId]);
    if (!$d || !in_array($d['Stage1'], OPEN_STAGES, true) || stage_index($d['Stage1']) >= stage_index($stage)) {
        return;
    }
    $upd = ['Stage1' => $stage, 'Prob1' => stage_prob($stage)];
    db_update('cgo_deals_tb1', 'DEALid1', $dealId, $upd);
    audit('STAGE', "cgo_deals_tb1:$dealId", ['Stage1' => $d['Stage1'], 'Prob1' => $d['Prob1']], $upd + ['why' => $why]);
}

/** Discount above the approval threshold needs a CFO DISCOUNT task. */
function discount_needs_approval(string $pct): bool
{
    return bccomp_s($pct, (string) setting('cgo.discount_approval_pct', '15')) > 0;
}

/** Decimal-safe compare of two numeric strings (no float maths). */
function bccomp_s(string $a, string $b): int
{
    return (int) db_val('SELECT SIGN(CAST(? AS DECIMAL(18,2)) - CAST(? AS DECIMAL(18,2)))', [$a, $b]);
}

/** Latest SCOPE task from each reviewing system, plus the latest DISCOUNT task, for a proposal. */
function proposal_reviews(int $proId): array
{
    $ref = "cgo_proposals_tb1:$proId";
    $scope = [];
    foreach (['coo', 'cto'] as $sys) {
        $scope[$sys] = db_one("SELECT t.TSKid1, t.Status1, t.Note1, t.Due1, t.Done1, u.Unamefull1 AS DoneBy FROM tasks_tb1 t LEFT JOIN users_tb1 u ON u.Uid1 = t.DoneUid1
                                WHERE t.Type1 = 'SCOPE' AND t.ToSys1 = ? AND t.Ref1 = ? ORDER BY t.TSKid1 DESC LIMIT 1", [$sys, $ref]);
    }
    $disc = db_one("SELECT t.TSKid1, t.Title1, t.Status1, t.Note1, t.Due1, t.Done1, u.Unamefull1 AS DoneBy FROM tasks_tb1 t LEFT JOIN users_tb1 u ON u.Uid1 = t.DoneUid1
                     WHERE t.Type1 = 'DISCOUNT' AND t.Ref1 = ? ORDER BY t.TSKid1 DESC LIMIT 1", [$ref]);
    return ['scope' => $scope, 'discount' => $disc];
}

/** Is the latest DISCOUNT task an approval of exactly this percentage? */
function discount_approved(?array $task, string $pct): bool
{
    return $task && $task['Status1'] === 'Approved' && str_starts_with((string) $task['Title1'], 'DISCOUNT ' . rtrim(rtrim($pct, '0'), '.') . '%');
}

/**
 * Other systems cannot write cgo tables, so a proposal's status follows its review tasks when it is read:
 *   Scope Review / Pending Discount -> Draft (a reviewer rejected: its Note1 goes back to the owner)
 *   Scope Review -> Pending Discount (both SCOPE approved, discount above the threshold not yet approved)
 *   Scope Review / Pending Discount -> Ready (both SCOPE approved and any discount approved)
 *   Sent -> Expired (Valid1 passed)
 */
function sync_proposal(array $p): array
{
    $st = $p['Status1'];
    $to = null;
    $why = null;
    if (in_array($st, ['Scope Review', 'Pending Discount'], true)) {
        $r = proposal_reviews((int) $p['PROid1']);
        $rej = array_filter([...array_values($r['scope']), $r['discount']], fn ($t) => $t && $t['Status1'] === 'Rejected');
        $scopeOk = ($r['scope']['coo']['Status1'] ?? '') === 'Approved' && ($r['scope']['cto']['Status1'] ?? '') === 'Approved';
        $needDisc = discount_needs_approval((string) $p['DiscountPct1']);
        if ($rej) {
            $to = 'Draft';
            $why = 'Returned by review: ' . implode(' / ', array_map(fn ($t) => (string) $t['Note1'], $rej));
        } elseif ($scopeOk && $needDisc && !discount_approved($r['discount'], (string) $p['DiscountPct1'])) {
            $to = $st === 'Pending Discount' ? null : 'Pending Discount';
            $why = 'Scope approved by COO and CTO; discount waits for the CFO';
        } elseif ($scopeOk) {
            $to = 'Ready';
            $why = 'Scope approved by COO and CTO' . ($needDisc ? '; discount approved by the CFO' : '');
        }
    } elseif ($st === 'Sent' && $p['Valid1'] && $p['Valid1'] < date('Y-m-d')) {
        $to = 'Expired';
        $why = 'Valid until ' . $p['Valid1'] . ' passed without a decision';
    }
    if ($to && $to !== $st) {
        $changed = db_exec('UPDATE cgo_proposals_tb1 SET Status1 = ? WHERE PROid1 = ? AND Status1 = ?', [$to, $p['PROid1'], $st]);
        if ($changed) {
            audit('STATUS', 'cgo_proposals_tb1:' . $p['PROid1'], ['Status1' => $st], ['Status1' => $to, 'why' => 'AUTO: ' . $why]);
        }
        $p['Status1'] = $to;
        $p['syncNote'] = $why;
    }
    return $p;
}

/** Compliance Review -> Draft when the CFO / Compliance Officer rejected the CONTRACT_REVIEW task. */
function sync_contract(array $c): array
{
    if ($c['Status1'] === 'Compliance Review') {
        $t = task_latest('CONTRACT_REVIEW', 'cgo_contracts_tb1:' . $c['CTRid1']);
        if ($t && $t['Status1'] === 'Rejected') {
            if (db_exec("UPDATE cgo_contracts_tb1 SET Status1 = 'Draft' WHERE CTRid1 = ? AND Status1 = 'Compliance Review'", [$c['CTRid1']])) {
                audit('STATUS', 'cgo_contracts_tb1:' . $c['CTRid1'], ['Status1' => 'Compliance Review'], ['Status1' => 'Draft', 'why' => 'AUTO: compliance review rejected: ' . $t['Note1']]);
            }
            $c['Status1'] = 'Draft';
            $c['syncNote'] = 'Compliance review rejected: ' . $t['Note1'];
        }
    }
    return $c;
}

/** Corporate Policy 47: no guarantees, false claims or earnings promises in proposals and partner material. */
function claims_scan(?string $text): ?string
{
    if ($text === null || $text === '') {
        return null;
    }
    $t = str_ireplace(NO_GUARANTEE, '', $text);
    if (preg_match('/\b(guarantee[ds]?|guaranteeing|100\s?% (results|success)|#\s?1 (rank|ranking|on google)|first page (of|on) google|page one guaranteed|risk[- ]free results|promised? (leads|sales|revenue|rankings?)|double your (sales|revenue|income)|passive income|get rich|testimonials? from (made[- ]up|sample) clients?)\b/i', $t)) {
        return 'NO GUARANTEES OR FALSE CLAIMS // CORPORATE POLICY 47';
    }
    return null;
}

function claims_guard(array $fields): void
{
    foreach ($fields as $label => $text) {
        if ($why = claims_scan(is_string($text) ? $text : null)) {
            json_error(strtoupper($label) . ": $why", 422);
        }
    }
}

/** Subtotal = SUM(line amounts); Total = Subtotal less DiscountPct1 of the Setup lines (the discount is on setup only), in SQL DECIMAL. */
function recalc_proposal(int $proId): array
{
    db_exec("UPDATE cgo_proposals_tb1 p
                SET p.Subtotal1 = (SELECT COALESCE(SUM(l.Amount1), 0) FROM cgo_prolines_tb1 l WHERE l.PROid1 = p.PROid1),
                    p.Total1 = (SELECT COALESCE(SUM(l.Amount1), 0) FROM cgo_prolines_tb1 l WHERE l.PROid1 = p.PROid1)
                             - ROUND((SELECT COALESCE(SUM(IF(l.Billing1 = 'Setup', l.Amount1, 0)), 0) FROM cgo_prolines_tb1 l WHERE l.PROid1 = p.PROid1) * p.DiscountPct1 / 100, 2)
              WHERE p.PROid1 = ? AND EXISTS (SELECT 1 FROM cgo_prolines_tb1 x WHERE x.PROid1 = p.PROid1)", [$proId]);
    return db_one('SELECT Subtotal1, Total1, DiscountPct1 FROM cgo_proposals_tb1 WHERE PROid1 = ?', [$proId]);
}

/** Setup and monthly sums of a proposal's lines (the contract's scope and prices are its proposal's lines). */
function proposal_money(int $proId): array
{
    return db_one("SELECT COALESCE(SUM(IF(Billing1 = 'Setup', Amount1, 0)), 0) AS setup, COALESCE(SUM(IF(Billing1 = 'Monthly', Amount1, 0)), 0) AS mrr,
                          COALESCE(SUM(IF(Billing1 IN ('One-time','Hourly','Milestone'), Amount1, 0)), 0) AS other
                     FROM cgo_prolines_tb1 WHERE PROid1 = ?", [$proId]);
}

/** An ongoing contract has no end date (End1 NULL): it runs until either side ends it with notice. Its total is the first 12 months. */
const ONGOING_TERM = 'Ongoing, no end date: runs until either side cancels';
const ONGOING_RENEWAL = 'Not needed: the contract has no end date';
const ONGOING_VALUE_MONTHS = 12;

/** True when the Initial term text says the contract has no end date. */
function says_ongoing(?string $text): bool
{
    return (bool) preg_match('/ongoing|no end date|until (either side )?cancel/i', (string) $text);
}

/**
 * Contract value: setup + other one-off lines + MRR x whole months of the term (DECIMAL in SQL), less the proposal discount on setup.
 * $end null = ongoing: the value of the first 12 months.
 */
function contract_total(int $proId, string $start, ?string $end): array
{
    $end ??= date('Y-m-d', strtotime("$start +" . ONGOING_VALUE_MONTHS . ' months -1 day'));
    $m = proposal_money($proId);
    $months = max(1, (int) db_val('SELECT TIMESTAMPDIFF(MONTH, ?, DATE_ADD(?, INTERVAL 1 DAY))', [$start, $end]));
    $disc = (string) db_val('SELECT DiscountPct1 FROM cgo_proposals_tb1 WHERE PROid1 = ?', [$proId]);
    $row = db_one('SELECT ROUND(CAST(? AS DECIMAL(18,2)) * (100 - CAST(? AS DECIMAL(5,2))) / 100, 2) AS setup, CAST(? AS DECIMAL(18,2)) AS mrr,
                          ROUND(CAST(? AS DECIMAL(18,2)) * (100 - CAST(? AS DECIMAL(5,2))) / 100 + CAST(? AS DECIMAL(18,2)) + CAST(? AS DECIMAL(18,2)) * ?, 2) AS total',
        [$m['setup'], $disc, $m['mrr'], $m['setup'], $disc, $m['other'], $m['mrr'], $months]);
    return $row + ['months' => $months];
}

/** Default order form (KT Contract Pack); the no-guarantee line is always present. $p = the proposal, for its payment plan. */
function order_defaults(array $p = []): array
{
    $plan = empty($p['SetupParts1']) ? [] : ['refund' => 'Setup fee non-refundable once work starts', 'setupParts' => (int) $p['SetupParts1']]; // no setup deposit
    if (!empty($p['PROid1']) && (float) proposal_money((int) $p['PROid1'])['setup'] === 0.0) {
        $plan = ['refund' => 'Not applicable: no setup fee'] + $plan; // custom package, monthly fee only
    }
    return $plan + [
        'acceptance' => 'Client reviews each deliverable within 5 business days; silence is not acceptance',
        'revisions' => '2 revision rounds per deliverable', 'supportHours' => 'Mon–Fri 9:00–18:00 client time', 'responseTarget' => '1 business day',
        'initialTerm' => '12 months', 'renewal' => 'Renewal review 90 days before end', 'cancellation' => '30 days written notice',
        'refund' => 'Setup deposit non-refundable once work starts', 'suspension' => 'After 30 days overdue', 'exit' => 'Handover of access list and materials; no copies kept',
        'ownership' => 'Client owns deliverables on full payment', 'liability' => 'Capped at fees paid in the prior 3 months', 'law' => 'Philippines; venue Makati City',
        'thirdPartyCosts' => 'Ad spend, hosting and subscriptions billed only when listed here', 'noGuarantee' => rtrim(NO_GUARANTEE, '.'),
        'accountTerms' => 1, // account ownership + milestones and deliverables sections (account_terms)
    ];
}

/** Email domain of an address, lower case (free-mail domains are not a company match). */
function email_domain(?string $email): ?string
{
    if (!$email || !str_contains($email, '@')) {
        return null;
    }
    $d = strtolower(trim(substr($email, strrpos($email, '@') + 1)));
    return in_array($d, ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com', 'aol.com', 'proton.me', 'protonmail.com', 'live.com', 'ymail.com'], true) ? null : $d;
}

/** Duplicate check before creating a client: same Company1, Legal1 or contact email domain (all clients, any owner). */
function client_duplicates(?string $company, ?string $legal, ?string $email, int $exclude = 0): array
{
    $w = [];
    $p = [];
    if ($company) {
        $w[] = 'LOWER(TRIM(c.Company1)) = LOWER(TRIM(?))';
        $p[] = $company;
        $w[] = 'LOWER(TRIM(c.Legal1)) = LOWER(TRIM(?))';
        $p[] = $company;
    }
    if ($legal) {
        $w[] = 'LOWER(TRIM(c.Legal1)) = LOWER(TRIM(?))';
        $p[] = $legal;
        $w[] = 'LOWER(TRIM(c.Company1)) = LOWER(TRIM(?))';
        $p[] = $legal;
    }
    if ($dom = email_domain($email)) {
        $w[] = 'EXISTS (SELECT 1 FROM cgo_contacts_tb1 n WHERE n.CLIid1 = c.CLIid1 AND LOWER(n.Email1) LIKE ?)';
        $p[] = '%@' . $dom;
        $w[] = 'LOWER(c.Website1) LIKE ?';
        $p[] = '%' . $dom . '%';
    }
    if (!$w) {
        return [];
    }
    $p[] = $exclude;
    return db_all('SELECT c.CLIid1, c.Code1, c.Company1, c.Legal1, c.Status1, c.CLIdate1, u.Unamefull1 AS CreatedBy FROM cgo_clients_tb1 c JOIN users_tb1 u ON u.Uid1 = c.Uid1
                    WHERE (' . implode(' OR ', $w) . ') AND c.CLIid1 <> ? ORDER BY c.CLIid1 LIMIT 10', $p);
}

/** Deals for the same client created in the last N months (duplicate lead verification). */
function recent_deals(int $cliId, int $excludeDeal = 0, ?string $before = null): array
{
    $months = (int) setting('cgo.duplicate_months', '12');
    $before ??= date('Y-m-d H:i:s');
    return db_all("SELECT d.DEALid1, d.Title1, d.Stage1, d.DEALdate1, d.PTRid1, u.Unamefull1 AS OwnerName FROM cgo_deals_tb1 d JOIN users_tb1 u ON u.Uid1 = d.OwnerUid1
                    WHERE d.CLIid1 = ? AND d.DEALid1 <> ? AND d.DEALdate1 < ? AND d.DEALdate1 >= DATE_SUB(?, INTERVAL $months MONTH) ORDER BY d.DEALdate1", [$cliId, $excludeDeal, $before, $before]);
}

/**
 * Referral attribution (Partner Relations Officer). Valid only if: the partner is Active, the deal has Referred1,
 * the deal closes within cgo.attribution_days of Referred1, no earlier CRM record for that client in the 12 months
 * before the referral, and the partner's own client record is not the referred client (no self-referral).
 */
function attribution(array $deal): ?array
{
    if (!$deal['PTRid1']) {
        return null;
    }
    $ptr = db_one('SELECT PTRid1, Code1, Name1, Type1, Status1, CLIid1 FROM cgo_partners_tb1 WHERE PTRid1 = ?', [$deal['PTRid1']]);
    $days = (int) setting('cgo.attribution_days', '90');
    $months = (int) setting('cgo.duplicate_months', '12');
    $rules = [];
    $rules[] = ['rule' => 'Partner is Active', 'ok' => $ptr && $ptr['Status1'] === 'Active', 'detail' => $ptr ? "{$ptr['Code1']} is {$ptr['Status1']}" : 'Partner not found'];
    $rules[] = ['rule' => 'Deal has a referral date (Referred1)', 'ok' => (bool) $deal['Referred1'], 'detail' => $deal['Referred1'] ?: 'No referral date recorded'];
    if ($deal['Referred1']) {
        $end = $deal['Closed1'] ?: date('Y-m-d');
        $gap = (int) db_val('SELECT DATEDIFF(?, ?)', [$end, $deal['Referred1']]);
        $ok = $gap <= $days;
        $detail = $deal['Closed1'] ? "Closed $gap days after the referral (limit $days)" : ($ok ? 'Open: ' . ($days - $gap) . " days left in the $days-day window" : "Open and already $gap days after the referral (limit $days)");
        $rules[] = ['rule' => "Closes within $days days of the referral", 'ok' => $ok, 'detail' => $detail];
        $earlier = db_val("SELECT MIN(DEALdate1) FROM cgo_deals_tb1 WHERE CLIid1 = ? AND DEALid1 <> ? AND DEALdate1 < ? AND DEALdate1 >= DATE_SUB(?, INTERVAL $months MONTH)",
            [$deal['CLIid1'], $deal['DEALid1'], $deal['Referred1'] . ' 00:00:00', $deal['Referred1']]);
        $rules[] = ['rule' => "No earlier CRM record for the client in the previous $months months", 'ok' => !$earlier, 'detail' => $earlier ? "Earlier deal created $earlier: attribution goes to that record" : 'None found'];
    }
    $self = $ptr && $ptr['CLIid1'] && (int) $ptr['CLIid1'] === (int) $deal['CLIid1'];
    $rules[] = ['rule' => 'Not a self-referral or duplicate account', 'ok' => !$self, 'detail' => $self ? "The partner's own client record cannot be attributed to that partner" : 'OK'];
    $failed = array_values(array_filter($rules, fn ($r) => !$r['ok']));
    return ['valid' => !$failed, 'label' => $failed ? 'ATTRIBUTION FAILED // ' . strtoupper($failed[0]['rule']) : 'ATTRIBUTION VALID', 'rules' => $rules, 'partner' => $ptr];
}

/** Sales handover checklist (QA Reviewer Manual §04): PASS / FAIL from the data. */
function handover_checklist(array $ctr): array
{
    $cli = db_one('SELECT * FROM cgo_clients_tb1 WHERE CLIid1 = ?', [$ctr['CLIid1']]);
    $contacts = db_one('SELECT SUM(Primary1 = 1 AND Email1 IS NOT NULL) AS prim, SUM(Billing1 = 1) AS bill, SUM(Decision1 = 1) AS decm FROM cgo_contacts_tb1 WHERE CLIid1 = ?', [$ctr['CLIid1']]);
    $deal = db_one('SELECT Intake1 FROM cgo_deals_tb1 WHERE DEALid1 = ?', [$ctr['DEALid1']]);
    $intake = json_decode((string) ($deal['Intake1'] ?? ''), true) ?: [];
    $rev = proposal_reviews((int) $ctr['PROid1']);
    $scopeOk = ($rev['scope']['coo']['Status1'] ?? '') === 'Approved' && ($rev['scope']['cto']['Status1'] ?? '') === 'Approved';
    $pro = db_one('SELECT Status1, PROdate1 FROM cgo_proposals_tb1 WHERE PROid1 = ?', [$ctr['PROid1']]);
    $linesAfter = (int) db_val("SELECT COUNT(*) FROM audit_tb1 a WHERE a.Ref1 = ? AND a.Action1 IN ('LINE','UPDATE') AND a.AUDdate1 > COALESCE(?, '1970-01-01')", ['cgo_proposals_tb1:' . $ctr['PROid1'], $rev['scope']['cto']['Done1'] ?? null]);
    $contractFile = (bool) db_val("SELECT 1 FROM files_tb1 WHERE Ref1 = ? AND Kind1 IN ('Contract','Order Form') LIMIT 1", ['cgo_contracts_tb1:' . $ctr['CTRid1']]);
    $activation = task_latest('ACTIVATION', 'cgo_contracts_tb1:' . $ctr['CTRid1']);
    $complete = $cli && $cli['Legal1'] && $cli['Industry1'] && $cli['Address1'] && $cli['Country1'] && $cli['Currency1'] && (int) $contacts['prim'] > 0 && (int) $contacts['bill'] > 0 && (int) $contacts['decm'] > 0;
    return [
        ['label' => 'Lead record complete (legal name, industry, address, currency, primary + billing + decision contacts)', 'ok' => (bool) $complete],
        ['label' => 'Qualification and package recorded (Intake1 recommended package)', 'ok' => !empty($intake['recommendedPackage'])],
        ['label' => 'COO and CTO scope approval', 'ok' => $scopeOk],
        ['label' => 'Proposal matches the approved scope (accepted, no line change after review)', 'ok' => $scopeOk && ($pro['Status1'] ?? '') === 'Accepted' && $linesAfter === 0],
        ['label' => 'Accepted proposal + signed documents sent to the CFO (Contract file + ACTIVATION task)', 'ok' => $contractFile && (bool) $activation],
    ];
}

/** After a contract ends: a client with no active contract left becomes Former and the CTO removes access. */
function client_after_end(int $cliId): ?int
{
    $active = db_val("SELECT 1 FROM vw_contracts1 WHERE CLIid1 = ? AND Status1 = 'Signed' AND (End1 IS NULL OR End1 >= CURDATE()) LIMIT 1", [$cliId]);
    if ($active) {
        return null;
    }
    $c = db_one('SELECT CLIid1, Code1, Company1, Status1 FROM cgo_clients_tb1 WHERE CLIid1 = ?', [$cliId]);
    if ($c['Status1'] !== 'Former') {
        db_update('cgo_clients_tb1', 'CLIid1', $cliId, ['Status1' => 'Former']);
        audit('STATUS', "cgo_clients_tb1:$cliId", ['Status1' => $c['Status1']], ['Status1' => 'Former', 'why' => 'No active contract left']);
    }
    $ref = "cgo_clients_tb1:$cliId";
    if (task_open_exists('ACCESS_REVOKE', $ref)) {
        return null;
    }
    return task_create('ACCESS_REVOKE', 'cto', $ref, "CLIENT OFFBOARDING // {$c['Code1']} {$c['Company1']}: remove portal and system access, hand over materials", null, 'CTO',
        add_business_days(date('Y-m-d H:i:s'), 2), null, 'No active contract left. Remove every client portal account and shared access; confirm the handover of the access list and materials (no copies kept).');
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

/** Next code like CL-0146 / KAM-PTR-013 / KAM-C-2026-039. */
function next_code(string $table, string $col, string $prefix, int $pad): string
{
    $max = db_val("SELECT MAX(CAST(SUBSTRING($col, ?) AS UNSIGNED)) FROM $table WHERE $col LIKE ?", [strlen($prefix) + 1, $prefix . '%']);
    return $prefix . str_pad((string) ((int) $max + 1), $pad, '0', STR_PAD_LEFT);
}

// ---------------------------------------------------------------- proposals: shared by CGO 03 and the client portal (08 PROPOSALS)
function lines_of(int $proId, bool $all = false): array
{
    return db_all('SELECT l.*, s.Code1 AS SrvCode, COALESCE(l.PkgName1, s.Name1) AS SrvName FROM cgo_prolines_tb1 l JOIN cgo_services_tb1 s ON s.SRVid1 = l.SRVid1 WHERE l.PROid1 = ?' . ($all ? '' : ' AND l.Qty1 > 0') . '
                     ORDER BY s.Code1, FIELD(l.Billing1, \'Setup\', \'Monthly\', \'One-time\', \'Milestone\', \'Hourly\'), l.PLIid1', [$proId]);
}

/** Lines and money of a proposal (deposit = 50% of the setup after discount), computed in SQL DECIMAL. */
function proposal_amounts(array $p, bool $allLines = false): array
{
    $p['lines'] = lines_of((int) $p['PROid1'], $allLines);
    $p['money'] = proposal_money((int) $p['PROid1']);
    $p['deposit'] = (string) db_val('SELECT ROUND((CAST(? AS DECIMAL(18,2)) - ROUND(CAST(? AS DECIMAL(18,2)) * CAST(? AS DECIMAL(5,2)) / 100, 2)) * 0.5, 2)', [$p['money']['setup'], $p['money']['setup'], $p['DiscountPct1']]);
    $p['setupAfterDiscount'] = (string) db_val('SELECT CAST(? AS DECIMAL(18,2)) - ROUND(CAST(? AS DECIMAL(18,2)) * CAST(? AS DECIMAL(5,2)) / 100, 2)', [$p['money']['setup'], $p['money']['setup'], $p['DiscountPct1']]);
    $p['discountAmount'] = (string) db_val('SELECT CAST(? AS DECIMAL(18,2)) - CAST(? AS DECIMAL(18,2))', [$p['Subtotal1'], $p['Total1']]);
    $p['noGuarantee'] = NO_GUARANTEE;
    $p['plan'] = proposal_plan($p);
    return $p;
}

/** How the client pays, when it is not the normal plan (50% deposit, then monthly); null = the normal plan. */
function proposal_plan(array $p): ?array
{
    if (($p['Frequency1'] ?? null) !== BIWEEKLY) {
        return null;
    }
    $parts = (int) ($p['SetupParts1'] ?? 0); // 0 = with the 50% deposit
    return ['parts' => $parts] + plan_money((string) $p['setupAfterDiscount'], (string) $p['money']['mrr'], $parts);
}

/** The payment plan chosen on a proposal form -> its two columns, or [] when the database does not have them yet. */
function clean_plan(array $in): array
{
    if (!array_key_exists('Frequency1', $in)) {
        return [];
    }
    if (($in['SetupParts1'] ?? null) !== null && ((int) $in['SetupParts1'] < 1 || (int) $in['SetupParts1'] > SETUP_PARTS_MAX)) {
        json_error('SPLIT THE SETUP FEE OVER 1 TO ' . SETUP_PARTS_MAX . ' BIWEEKLY INVOICES', 422);
    }
    $v = validate($in, ['Frequency1' => ['enum', ['Monthly', BIWEEKLY], true], 'SetupParts1' => ['int', 1, SETUP_PARTS_MAX, false]]);
    $plan = ['Frequency1' => $v['Frequency1'], 'SetupParts1' => $v['Frequency1'] === BIWEEKLY && !empty($v['SetupParts1']) ? (int) $v['SetupParts1'] : null];
    try {
        db_one('SELECT SetupParts1 FROM cgo_proposals_tb1 LIMIT 1');
    } catch (PDOException $e) { // the SQL file was not run: the normal plan still works
        return $plan['Frequency1'] === 'Monthly' ? [] : json_error('BIWEEKLY IS NOT SET UP IN THE DATABASE YET // RUN THE biweekly SQL FILE FIRST', 409);
    }
    return $plan;
}

/** Is this package or included item marketing work? */
const MARKETING_WORDS = '/market|social media|campaign|advert|\bads?\b|\bSEO\b|search engine|google business|content|branding|brand kit|newsletter|email blast|influencer/iu';

/** The marketing on a proposal in one sentence, or null when nothing on it is marketing. */
function marketing_note(int $proId): ?string
{
    $division = array_column(db_all("SELECT DISTINCT s.Code1, s.Division1 FROM cgo_prolines_tb1 l JOIN cgo_services_tb1 s ON s.SRVid1 = l.SRVid1 WHERE l.PROid1 = ? AND l.Qty1 > 0", [$proId]), 'Division1', 'Code1');
    $names = [];
    $items = [];
    foreach (proposal_schedules($proId) as $s) {
        $found = array_filter(array_merge($s['setup'], $s['monthly']), fn ($x) => preg_match(MARKETING_WORDS, $x));
        if ($s['code'] !== CUSTOM_PKG && in_array($division[$s['code']] ?? '', ['SEARCH', 'DIGMKT'], true)) {
            $names[] = $s['name'];
        }
        $items = array_merge($items, $found ?: []);
    }
    $items = array_slice(array_values(array_unique($items)), 0, 8);
    if (!$names && !$items) {
        return null;
    }
    return 'Marketing is included' . ($names ? ' (' . implode(', ', $names) . ')' : '') . ($items ? ': ' . implode('; ', array_map('summary_item', $items)) : '') . '.';
}

/** An included item inside a sentence: no full stop at its end. */
function summary_item(string $x): string
{
    return rtrim(trim($x), '.;,');
}

/** A custom package's setup is just "Setup" (it can be paid over the biweekly invoices); a standard package's is "One-time setup". */
function setup_label(array $schedules): string
{
    return $schedules && !array_filter($schedules, fn ($s) => $s['code'] !== CUSTOM_PKG) ? 'Setup' : 'One-time setup';
}

/** The summary in plain words, written from the packages: what is set up, what is done every month, and the marketing. */
function auto_summary(int $proId): ?string
{
    $s = proposal_schedules($proId);
    if (!$s) {
        return null;
    }
    $join = fn (array $x) => count($x) > 1 ? implode(', ', array_slice($x, 0, -1)) . ' and ' . end($x) : ($x[0] ?? '');
    $all = fn (string $k) => array_values(array_unique(array_map('summary_item', array_merge(...array_column($s, $k)))));
    $monthly = $all('monthly');
    $text = ['KAM TEAM will provide ' . $join(array_column($s, 'name')) . ' for ' . db_val('SELECT c.Company1 FROM cgo_proposals_tb1 p JOIN cgo_deals_tb1 d ON d.DEALid1 = p.DEALid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE p.PROid1 = ?', [$proId])
        . ($monthly ? ', with monthly management.' : '.')];
    if ($x = $all('setup')) {
        $text[] = setup_label($s) . ': ' . implode('; ', $x) . '.';
    }
    if ($monthly) {
        $text[] = 'Every month: ' . implode('; ', $monthly) . '.';
    }
    if ($m = marketing_note($proId)) {
        $text[] = $m;
    }
    return mb_substr(implode("\n\n", $text), 0, 5000);
}

/** Changes the packages of a Draft, and rewrites the summary when it is empty or still the one the ERP wrote. */
function with_summary(array $p, callable $change): void
{
    $own = trim((string) $p['Summary1']) !== '' && $p['Summary1'] !== auto_summary((int) $p['PROid1']);
    $change();
    recalc_proposal((int) $p['PROid1']);
    if (!$own && ($new = auto_summary((int) $p['PROid1'])) !== $p['Summary1']) {
        db_update('cgo_proposals_tb1', 'PROid1', (int) $p['PROid1'], ['Summary1' => $new]);
        audit('UPDATE', 'cgo_proposals_tb1:' . $p['PROid1'], ['Summary1' => $p['Summary1']], ['Summary1' => $new, 'auto' => 'written from the packages']);
    }
}

/** What each package on a proposal includes: [{code, name, setup: [], monthly: []}]. */
function proposal_schedules(int $proId): array
{
    $sched = setting_json('cgo.package_schedules', []);
    $out = [];
    foreach (lines_of($proId) as $l) {
        if (!in_array($l['Billing1'], ['Setup', 'Monthly'], true)) {
            continue;
        }
        $c = $l['SrvCode'];
        $out[$c] ??= ['code' => $c, 'name' => $l['SrvName'], 'setup' => $sched[$c]['setup'] ?? [], 'monthly' => $sched[$c]['monthly'] ?? []];
        if ($c === CUSTOM_PKG) { // what was typed for this client
            $out[$c][$l['Billing1'] === 'Setup' ? 'setup' : 'monthly'] = line_includes($l['Includes1']);
        }
    }
    return array_values($out);
}

/**
 * A custom package typed for one client: name, setup and monthly price, and what each includes (a list, or one item per line).
 * On a lead only the name is needed ($full = false); a proposal needs the prices and the inclusions, because they become the contract.
 */
function clean_custom(mixed $raw, bool $full): array
{
    if (!is_array($raw)) {
        json_error('TYPE THE NAME AND PRICES OF THE CUSTOM PACKAGE', 422);
    }
    $v = validate(['Package_name' => $raw['name'] ?? null, 'Setup_price' => $raw['setup'] ?? null, 'Monthly_price' => $raw['monthly'] ?? null],
        ['Package_name' => ['str', 100, true], 'Setup_price' => ['money', $full], 'Monthly_price' => ['money', false]]);
    $price = fn (?string $x) => (string) db_val('SELECT CAST(? AS DECIMAL(18,2))', [$x ?? '0']);
    $out = ['name' => $v['Package_name'], 'setup' => $price($v['Setup_price'] ?? null), 'monthly' => $price($v['Monthly_price'] ?? null)];
    if (str_starts_with($out['setup'], '-') || str_starts_with($out['monthly'], '-')) {
        json_error('A PRICE CANNOT BE NEGATIVE', 422);
    }
    foreach (['setupItems' => 'SETUP', 'monthlyItems' => 'MONTHLY'] as $k => $label) {
        $list = is_array($raw[$k] ?? null) ? $raw[$k] : preg_split('/\R/u', is_string($raw[$k] ?? null) ? $raw[$k] : '');
        $list = array_values(array_filter(array_map(fn ($x) => is_string($x) ? trim(preg_replace('/^[\s\-*•]+/u', '', $x)) : '', $list), fn ($x) => $x !== ''));
        if (count($list) > 40) {
            json_error("INCLUDED IN $label: 40 ITEMS AT MOST", 422);
        }
        foreach ($list as $i => $x) {
            validate(['Included_in_' . strtolower($label) => $x], ['Included_in_' . strtolower($label) => ['str', 200, true]]); // also the password / key scan
        }
        $out[$k] = $list;
    }
    claims_guard(['Package name' => $out['name'], 'What is included' => implode("\n", array_merge($out['setupItems'], $out['monthlyItems']))]);
    if ($full) {
        // A setup price, a monthly price, or both. Setup 0 = monthly fee only: no setup fee and no deposit.
        if ($out['setup'] === '0.00' && $out['monthly'] === '0.00') {
            json_error('A CUSTOM PACKAGE NEEDS A SETUP PRICE, A MONTHLY PRICE, OR BOTH', 422);
        }
        if (($out['setup'] !== '0.00' && !$out['setupItems']) || ($out['monthly'] !== '0.00' && !$out['monthlyItems'])) {
            json_error('LIST WHAT IS INCLUDED IN THE ' . ($out['setup'] !== '0.00' && !$out['setupItems'] ? 'SETUP' : 'MONTHLY FEE') . ' // IT IS PRINTED IN THE CONTRACT', 422);
        }
    }
    return $out;
}

/** Puts a custom package on a Draft proposal, or changes the one that is there. Call inside a transaction, then recalc_proposal(). */
function save_custom(int $proId, array $c): void
{
    $srv = (int) (db_val('SELECT SRVid1 FROM cgo_services_tb1 WHERE Code1 = ? AND Active1 = 1', [CUSTOM_PKG]) ?? json_error('CUSTOM PACKAGES ARE NOT SET UP // RUN THE custom_package SQL FILE FIRST', 409));
    foreach ([['Setup', $c['setup'], $c['setupItems'], 'setup'], ['Monthly', $c['monthly'], $c['monthlyItems'], 'monthly management']] as [$billing, $rate, $items, $label]) {
        $old = db_one('SELECT * FROM cgo_prolines_tb1 WHERE PROid1 = ? AND SRVid1 = ? AND Billing1 = ? ORDER BY PLIid1 DESC LIMIT 1', [$proId, $srv, $billing]);
        $on = $rate !== '0.00'; // no monthly price: no monthly line; no setup price (monthly fee only): no setup line
        if (!$old && !$on) {
            continue;
        }
        $row = ['Description1' => "{$c['name']} — $label", 'PkgName1' => $c['name'], 'Includes1' => json_encode($items, JSON_UNESCAPED_UNICODE), 'Qty1' => $on ? '1.00' : '0.00', 'Rate1' => $rate, 'Amount1' => $on ? $rate : '0.00'];
        if ($old) {
            db_update('cgo_prolines_tb1', 'PLIid1', (int) $old['PLIid1'], $row);
            audit('LINE', "cgo_proposals_tb1:$proId", array_intersect_key($old, $row) + ['PLIid1' => $old['PLIid1']], $row);
        } else {
            $row += ['Uid1' => me_id(), 'PROid1' => $proId, 'SRVid1' => $srv, 'Billing1' => $billing];
            audit('LINE', "cgo_proposals_tb1:$proId", null, $row + ['PLIid1' => db_insert('cgo_prolines_tb1', $row)]);
        }
    }
}

/**
 * The deal of a custom package sets its price. Gives proposal $proId the deal's setup and monthly prices; its name and
 * inclusions stay as typed on the proposal ($deal = the deal's custom package, for the monthly list when it had no monthly line).
 */
function custom_price_to(array $p, array $deal): bool
{
    $lines = array_filter(lines_of((int) $p['PROid1'], true), fn ($l) => $l['SrvCode'] === CUSTOM_PKG && in_array($l['Billing1'], ['Setup', 'Monthly'], true));
    if (!$lines) {
        return false;
    }
    $by = array_column($lines, null, 'Billing1');
    $c = ['name' => $by['Setup']['PkgName1'] ?? $deal['name'], 'setup' => (string) $deal['setup'], 'monthly' => (string) $deal['monthly'],
        'setupItems' => isset($by['Setup']) ? line_includes($by['Setup']['Includes1']) : ($deal['setupItems'] ?? []),
        'monthlyItems' => isset($by['Monthly']) && line_includes($by['Monthly']['Includes1']) ? line_includes($by['Monthly']['Includes1']) : ($deal['monthlyItems'] ?? [])];
    if ((float) ($by['Setup']['Rate1'] ?? -1) === (float) $c['setup'] && (float) (($by['Monthly']['Qty1'] ?? 0) > 0 ? $by['Monthly']['Rate1'] : 0) === (float) $c['monthly']) {
        return false; // already the deal's price
    }
    with_summary($p, fn () => save_custom((int) $p['PROid1'], $c));
    return true;
}

/** New custom prices on a deal: its Draft proposals take them now -> [changed PRO numbers, locked open PRO numbers]. */
function reprice_deal_proposals(int $dealId, array $deal): array
{
    $done = $locked = [];
    foreach (db_all("SELECT * FROM cgo_proposals_tb1 WHERE DEALid1 = ? AND Status1 IN ('Draft','Scope Review','Pending Discount','Ready','Sent') ORDER BY PROid1", [$dealId]) as $p) {
        if ($p['Status1'] === 'Draft') {
            if (custom_price_to($p, $deal)) {
                $done[] = 'PRO-' . $p['PROid1'];
            }
        } elseif (db_val("SELECT 1 FROM cgo_prolines_tb1 l JOIN cgo_services_tb1 s ON s.SRVid1 = l.SRVid1 WHERE l.PROid1 = ? AND s.Code1 = ? LIMIT 1", [$p['PROid1'], CUSTOM_PKG])) {
            $locked[] = 'PRO-' . $p['PROid1'];
        }
    }
    return [$done, $locked];
}

/**
 * Account ownership + milestones and deliverables: one wording for the printed proposal and the contract.
 * [[heading, [[label, text], ...]], ...]. A contract carries it when its order form has accountTerms = 1
 * (new contracts, and sent ones brought up to date), so a signed contract never changes afterwards.
 */
function account_terms(string $client): array
{
    return [
        ['Account ownership and admin access', [
            ['Ownership', "$client owns all social media, Google, Yelp and website accounts that belong to it, including Facebook, TikTok, Instagram, LinkedIn, YouTube and Google Business Profiles, and its domain, hosting and website logins. This includes accounts KAM TEAM creates for it under this engagement."],
            ['Admin rights', "$client keeps primary owner and administrator rights to its accounts at all times. KAM TEAM receives only the access it needs to perform the services, and will not remove or limit the owner's access or transfer ownership of any account."],
            ['Handover', 'On request, and when this engagement ends, KAM TEAM will hand over all logins, recovery details and admin rights it holds for these accounts, and will remove its own access when asked.'],
        ]],
        ['Milestones and deliverables', [
            ['Planning', "As soon as $client's client portal account is created, KAM TEAM may set up the project's milestones and assign its deliverables to KAM TEAM staff, based on this proposal and the contract it leads to. Planning them does not wait for a payment, and does not change the payment terms."],
            ['Visibility', "$client can follow every milestone and deliverable, with its due date and progress, in the client portal from that moment."],
            ['Scope', 'Milestones and deliverables follow the packages and schedules agreed here. Anything beyond them needs a written change order first.'],
        ]],
    ];
}

/** Everything the printable proposal shows. */
function proposal_document(array $p): array
{
    $p = proposal_amounts($p);
    $p['schedules'] = proposal_schedules((int) $p['PROid1']);
    $p['preparedBy'] = db_val('SELECT Unamefull1 FROM users_tb1 WHERE Uid1 = ?', [$p['OwnerUid1']]);
    $p['accountTerms'] = account_terms((string) (($p['Legal1'] ?? '') ?: ($p['Company1'] ?? 'The client')));
    return $p;
}

/** The Draft contract of an accepted proposal; the creator is the staff member, or the deal owner when the client accepted. */
function create_contract(array $p, int $uid): array
{
    $start = date('Y-m-d', strtotime('+7 days'));
    $end = date('Y-m-d', strtotime("$start +12 months -1 day"));
    $m = contract_total((int) $p['PROid1'], $start, $end);
    $row = [
        'Uid1' => $uid, 'PROid1' => (int) $p['PROid1'], 'No1' => next_code('cgo_contracts_tb1', 'No1', 'KAM-C-' . date('Y') . '-', 3), 'Start1' => $start, 'End1' => $end,
        'AutoRenew1' => 0, 'NoticeDays1' => 30, 'Setup1' => $m['setup'], 'DownPct1' => empty($p['SetupParts1']) ? '50.00' : '0.00', 'BalanceDue1' => null, 'MRR1' => $m['mrr'], 'MonthlyStart1' => null, 'Total1' => $m['total'],
        'Frequency1' => $p['Frequency1'] ?? 'Monthly', 'Terms1' => 15, 'Cadence1' => 'Monthly', 'Order1' => json_encode(order_defaults($p), JSON_UNESCAPED_UNICODE), 'Status1' => 'Draft',
    ];
    $id = db_insert('cgo_contracts_tb1', $row);
    audit('CREATE', "cgo_contracts_tb1:$id", null, $row);
    return ['CTRid1' => $id, 'No1' => $row['No1']];
}

/**
 * Records the answer to a Sent proposal: from staff (MARK ACCEPTED) or from the client in the portal ($client = contact name).
 * Accepted -> the Draft contract. A client's answer also leaves a note and a PROPOSAL_REPLY task for the deal owner.
 */
function proposal_decide(array $p, string $decision, ?string $note, ?string $client = null, bool $tell = true): array
{
    $ref = 'cgo_proposals_tb1:' . $p['PROid1'];
    // An accepted proposal whose contract nobody signed yet can still be declined: its contract is then cancelled.
    $from = $p['Status1'];
    if ($decision === 'Declined' && $from === 'Accepted') {
        $k = live_contract((int) $p['PROid1']);
        if (db_val("SELECT 1 FROM cgo_contracts_tb1 WHERE PROid1 = ? AND Status1 IN ('Signed','Ended') LIMIT 1", [$p['PROid1']]) || ($k && client_signed_file((int) $k['CTRid1']))) {
            json_error($client ? 'THE CONTRACT IS ALREADY SIGNED // CONTACT YOUR ACCOUNT MANAGER TO END IT' : 'ITS CONTRACT IS SIGNED // END THE CONTRACT IN 04 CONTRACTS INSTEAD', 409);
        }
    } elseif ($from !== 'Sent') {
        json_error($client ? 'THIS PROPOSAL IS ' . strtoupper($p['Status1']) . ' // IT CAN NO LONGER BE ANSWERED' : "PROPOSAL IS {$p['Status1']} // ONLY A SENT PROPOSAL IS ACCEPTED OR DECLINED", 409);
    }
    if ($decision === 'Declined' && empty($note)) {
        json_error($client ? 'PLEASE TELL US WHY, OR WHAT TO CHANGE' : 'GIVE THE REASON THE CLIENT DECLINED', 422);
    }
    if ($decision === 'Accepted' && db_val("SELECT 1 FROM cgo_proposals_tb1 p JOIN cgo_contracts_tb1 t ON t.PROid1 = p.PROid1 WHERE p.DEALid1 = ? AND p.PROid1 <> ? AND p.Status1 = 'Accepted' AND t.Status1 NOT IN ('Cancelled','Ended') LIMIT 1", [$p['DEALid1'], $p['PROid1']])) {
        json_error($client ? 'YOU ALREADY ACCEPTED ANOTHER VERSION OF THIS PROPOSAL // CONTACT US FOR A CHANGE' : 'THIS DEAL ALREADY HAS AN ACCEPTED PROPOSAL WITH A LIVE CONTRACT // A CHANGE IS A NEW DEAL', 409);
    }
    return db_tx(function () use ($p, $decision, $note, $client, $ref, $tell, $from) {
        $upd = ['Status1' => $decision, 'Decided1' => date('Y-m-d')];
        // only one answer counts, also when the client and staff click at the same moment
        if (!db_exec("UPDATE cgo_proposals_tb1 SET Status1 = ?, Decided1 = ? WHERE PROid1 = ? AND Status1 = ?", [$decision, $upd['Decided1'], $p['PROid1'], $from])) {
            json_error('THIS PROPOSAL WAS JUST ANSWERED // REFRESH THE PAGE', 409);
        }
        audit($client ? ($decision === 'Accepted' ? 'CLIENT_ACCEPT' : 'CLIENT_DECLINE') : 'STATUS', $ref, ['Status1' => $from], $upd + ($note ? ['why' => $note] : []));
        $out = [];
        if ($decision === 'Accepted') {
            deal_advance((int) $p['DEALid1'], 'Negotiation', 'Proposal accepted' . ($client ? ' by the client in the portal' : ''));
            // in one-person mode the contract went out together with the proposal: keep that one
            $out = live_contract((int) $p['PROid1']) ?? create_contract($p, $client ? (int) $p['OwnerUid1'] : me_id());
        } else {
            withdraw_contract((int) $p['PROid1'], $client ? 'The client declined the proposal' : 'Marked declined');
        }
        if ($client && $tell) {
            portal_note($ref, 'Review', 'CLIENT ' . strtoupper($decision) . ($note ? ': ' . $note : ''));
            reply_task($p, 'CLIENT ' . strtoupper($decision) . ' THE PROPOSAL',
                "Answered in the client portal by $client." . ($note ? "\nClient note: $note" : '') . ($out ? "\nDraft contract {$out['No1']} is ready: fill in the order form in 04 CONTRACTS." : "\nNext: make a NEW VERSION or close the deal."));
        }
        return $out;
    });
}

/** The contract already made for this proposal, if it is not cancelled or ended. */
function live_contract(int $proId): ?array
{
    return db_one("SELECT CTRid1, No1, Status1 FROM cgo_contracts_tb1 WHERE PROid1 = ? AND Status1 NOT IN ('Cancelled','Ended') ORDER BY CTRid1 DESC LIMIT 1", [$proId]);
}

/** Cancels an unsigned contract that went out with a proposal (declined, or replaced by a new version). */
function withdraw_contract(int $proId, string $why): void
{
    $c = live_contract($proId);
    if ($c && $c['Status1'] !== 'Signed') {
        db_update('cgo_contracts_tb1', 'CTRid1', (int) $c['CTRid1'], ['Status1' => 'Cancelled']);
        audit('STATUS', 'cgo_contracts_tb1:' . $c['CTRid1'], ['Status1' => $c['Status1']], ['Status1' => 'Cancelled', 'why' => $why]);
    }
}

/** Tells the deal owner what the client did in the portal. */
function reply_task(array $p, string $what, string $note): int
{
    return task_create('PROPOSAL_REPLY', 'cgo', 'cgo_proposals_tb1:' . $p['PROid1'], "$what // {$p['Company1']} PRO-{$p['PROid1']} v{$p['Version1']}", (int) $p['OwnerUid1'], null, add_business_days(date('Y-m-d H:i:s'), 1), null, $note);
}

/** Closes the client's PROPOSAL_REPLY task once staff act on it. */
function close_reply(int $proId, string $what): void
{
    $t = task_latest('PROPOSAL_REPLY', "cgo_proposals_tb1:$proId");
    if ($t && $t['Status1'] === 'Open') {
        task_set_status((int) $t['TSKid1'], 'Done', $what);
    }
}

require_once __DIR__ . '/_agreement.php';
