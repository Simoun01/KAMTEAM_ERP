<?php
// CGO Growth Desk - 03 // PROPOSALS (cgo_proposals_tb1 + cgo_prolines_tb1).
// Each package adds two lines (Setup = cgo_services_tb1.Setup1, Monthly = Monthly1); a custom package (service CUSTOM) has the
// name, prices and inclusions typed for that client (save_custom in _cgo.php); custom lines (One-time,
// Hourly, Milestone) for agreed extras. SUBMIT FOR SCOPE REVIEW -> two SCOPE tasks (coo + cto); a discount above
// cgo.discount_approval_pct -> DISCOUNT task to the CFO. Status follows those tasks (see sync_proposal). Lines and
// prices are edited only in Draft. Printable proposal with the 50% deposit and the no-guarantee line (Policy 47).
// Payment plan: 50% deposit then monthly (normal), or biweekly, with or without a setup deposit (shared/biweekly.php).
// An empty summary is written from the packages, and it names the marketing when a package includes it (auto_summary).
// SEND TO CLIENT puts it in the client portal (08 PROPOSAL & CONTRACT); the client answers there, or staff record the answer.
// SEND TO CLIENT TO SIGN (one-person mode) sends the contract PDF with it: the client signs once, in the portal.
// ACCEPTED -> the Draft contract (its scope and prices stay the proposal's lines).
// DELETE (All Access and the CGO, with a reason): Status1 = 'Deleted', its unsigned contract is cancelled and its open tasks closed.
// A deleted proposal leaves every staff list and the client portal; the row and its audit trail stay. A signed contract blocks it.
declare(strict_types=1);
const APP_SYSTEM = 'cgo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cgo.php';

$user = require_login();

/** All Access (one-person) accounts and the CGO delete proposals. */
function can_delete_proposal(): bool
{
    return can('cgo.proposals.manage') && (one_person() || is_role('CGO'));
}

/** Why this proposal cannot be deleted, or null. A signed contract (by the client or both sides) stays. */
function delete_block(int $proId): ?string
{
    if (db_val("SELECT 1 FROM cgo_contracts_tb1 WHERE PROid1 = ? AND Status1 IN ('Signed','Ended') LIMIT 1", [$proId])) {
        return 'ITS CONTRACT IS SIGNED // END THE CONTRACT IN 04 CONTRACTS INSTEAD';
    }
    $k = live_contract($proId);
    if ($k && client_signed_file((int) $k['CTRid1'])) {
        return 'THE CLIENT ALREADY SIGNED ITS CONTRACT // IT CANNOT BE DELETED';
    }
    return null;
}

function require_draft(array $p): void
{
    if ($p['Status1'] !== 'Draft') {
        json_error("PROPOSAL IS {$p['Status1']} // LINES AND PRICES CHANGE ONLY IN DRAFT (USE NEW VERSION →)", 409);
    }
    if (!cgo_sees_all() && (int) $p['OwnerUid1'] !== me_id()) {
        json_error('ONLY THE DEAL OWNER OR THE CGO EDITS THIS PROPOSAL', 403);
    }
}

/** Adds the two package lines (Setup + Monthly) at the official prices. */
function add_package(int $proId, string $code, mixed $custom = null): void
{
    if ($code === CUSTOM_PKG) {
        if (db_val("SELECT 1 FROM cgo_prolines_tb1 WHERE PROid1 = ? AND PkgName1 IS NOT NULL AND Qty1 > 0", [$proId])) {
            json_error('THIS PROPOSAL ALREADY HAS A CUSTOM PACKAGE // USE EDIT → ON ITS LINE', 409);
        }
        save_custom($proId, clean_custom($custom, true));
        return;
    }
    $s = db_one('SELECT * FROM cgo_services_tb1 WHERE Code1 = ? AND Active1 = 1', [$code]) ?? json_error("PACKAGE $code IS NOT AN ACTIVE SERVICE", 422);
    if (db_val("SELECT 1 FROM cgo_prolines_tb1 WHERE PROid1 = ? AND SRVid1 = ? AND Billing1 IN ('Setup','Monthly') AND Qty1 > 0", [$proId, $s['SRVid1']])) {
        json_error("{$s['Code1']} {$s['Name1']} IS ALREADY ON THIS PROPOSAL", 409);
    }
    foreach ([['Setup', $s['Setup1'], 'one-time setup'], ['Monthly', $s['Monthly1'], 'monthly management']] as [$billing, $rate, $label]) {
        $row = ['Uid1' => me_id(), 'PROid1' => $proId, 'SRVid1' => (int) $s['SRVid1'], 'Description1' => "{$s['Code1']} {$s['Name1']} — $label", 'Qty1' => '1.00', 'Rate1' => $rate, 'Amount1' => $rate, 'Billing1' => $billing];
        $id = db_insert('cgo_prolines_tb1', $row);
        audit('LINE', "cgo_proposals_tb1:$proId", null, $row + ['PLIid1' => $id]);
    }
}

function amount(string $qty, string $rate): string
{
    return (string) db_val('SELECT ROUND(CAST(? AS DECIMAL(10,2)) * CAST(? AS DECIMAL(18,2)), 2)', [$qty, $rate]);
}

try {
    $a = action(['list', 'get', 'print'], ['create', 'update', 'add_package', 'update_custom', 'add_line', 'update_line', 'remove_line', 'submit_scope', 'send', 'send_agreement', 'decide', 'new_version', 'delete']);
    $in = input();

    switch ($a) {
        case 'list':
            require_perm('cgo.proposals.view');
            $p = list_paging(['created' => 'p.PROdate1', 'title' => 'p.Title1', 'company' => 'c.Company1', 'status' => 'p.Status1', 'total' => 'p.Total1', 'valid' => 'p.Valid1'], 'p.PROdate1 DESC');
            [$ds, $dp] = deal_scope('d', 'c');
            $w = [$ds];
            $params = $dp;
            if ($qq = trim((string) q('q', ''))) {
                $w[] = '(p.Title1 LIKE ? OR c.Company1 LIKE ?)';
                array_push($params, "%$qq%", "%$qq%");
            }
            $st = (string) q('Status1', '');
            if ($st !== 'Deleted') {
                $w[] = "p.Status1 <> 'Deleted'";
            }
            if ($st === 'open') {
                $w[] = "p.Status1 IN ('Draft','Scope Review','Pending Discount','Ready','Sent')";
            } elseif (in_array($st, PRO_STATUSES, true)) {
                $w[] = 'p.Status1 = ?';
                $params[] = $st;
            }
            if ($deal = q_int('DEALid1')) {
                $w[] = 'p.DEALid1 = ?';
                $params[] = $deal;
            }
            // statuses follow the review tasks: sync the open ones in this list first
            foreach (db_all("SELECT p.* FROM cgo_proposals_tb1 p WHERE p.Status1 IN ('Scope Review','Pending Discount','Sent')") as $op) {
                sync_proposal($op);
            }
            json_out(paged("p.PROid1, p.DEALid1, p.Version1, p.Title1, p.Status1, p.DiscountPct1, p.Subtotal1, p.Total1, p.Valid1, p.Sent1, p.Decided1, p.PROdate1, c.Company1, c.CLIid1, u.Unamefull1 AS OwnerName,
                            (SELECT t.CTRid1 FROM cgo_contracts_tb1 t WHERE t.PROid1 = p.PROid1 ORDER BY t.CTRid1 DESC LIMIT 1) AS CTRid1",
                'FROM cgo_proposals_tb1 p JOIN cgo_deals_tb1 d ON d.DEALid1 = p.DEALid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 JOIN users_tb1 u ON u.Uid1 = d.OwnerUid1 WHERE ' . implode(' AND ', $w), $params, $p));

        case 'get':
        case 'print':
            require_perm('cgo.proposals.view');
            $p = proposal_get(req_id());
            if ($a === 'print') {
                $p = proposal_document($p);
                audit('PRINT', 'cgo_proposals_tb1:' . $p['PROid1'], null, ['Version1' => $p['Version1']]);
                json_out($p);
            }
            $p = proposal_amounts($p, true);
            $p['contact'] = client_portal_contact((int) $p['CLIid1']);
            $p['reviews'] = proposal_reviews((int) $p['PROid1']);
            $p['marketingNote'] = $p['Status1'] === 'Draft' && !preg_match('/market/i', (string) $p['Summary1']) ? marketing_note((int) $p['PROid1']) : null; // the summary does not say it yet
            $p['discountThreshold'] = setting('cgo.discount_approval_pct', '15');
            $p['needsDiscountApproval'] = discount_needs_approval((string) $p['DiscountPct1']);
            $p['contract'] = db_one('SELECT CTRid1, No1, Status1 FROM cgo_contracts_tb1 WHERE PROid1 = ? ORDER BY CTRid1 DESC LIMIT 1', [$p['PROid1']]);
            $p['versions'] = db_all("SELECT PROid1, Version1, Status1, Total1 FROM cgo_proposals_tb1 WHERE DEALid1 = ? AND Status1 <> 'Deleted' ORDER BY Version1", [$p['DEALid1']]);
            $p['canEdit'] = $p['Status1'] !== 'Deleted' && can('cgo.proposals.manage') && (cgo_sees_all() || (int) $p['OwnerUid1'] === me_id());
            $p['canDelete'] = $p['Status1'] !== 'Deleted' && can_delete_proposal();
            $p['clientSeen'] = client_seen('cgo_proposals_tb1:' . $p['PROid1']); // staff only: when the client opened it in the portal
            $p['deleteBlock'] = $p['canDelete'] ? delete_block((int) $p['PROid1']) : null;
            json_out($p);

        case 'create':
            require_perm('cgo.proposals.manage');
            $d = deal_get((int) ($in['DEALid1'] ?? 0));
            if (!in_array($d['Stage1'], OPEN_STAGES, true)) {
                json_error("DEAL IS {$d['Stage1']} // OPEN A NEW DEAL FOR A CHANGE ORDER", 409);
            }
            if (stage_index($d['Stage1']) < stage_index('Qualified')) {
                json_error('QUALIFY THE LEAD FIRST // PROPOSALS FOLLOW QUALIFICATION', 409);
            }
            $v = validate($in, ['Title1' => ['str', 200, true], 'Summary1' => ['text', 5000, false], 'Valid1' => ['date', false], 'DiscountPct1' => ['pct', false]]);
            claims_guard(['Title' => $v['Title1'], 'Summary' => $v['Summary1'] ?? null]);
            $v['Valid1'] ??= date('Y-m-d', strtotime('+30 days'));
            if ($v['Valid1'] < date('Y-m-d')) {
                json_error('VALID UNTIL CANNOT BE IN THE PAST', 422);
            }
            $v = clean_plan($in) + $v;
            $packages = array_values(array_unique(array_filter((array) ($in['packages'] ?? []), 'is_string')));
            $custom = $in['custom'] ?? null;
            $id = db_tx(function () use ($v, $d, $packages, $custom) {
                $row = $v + ['Uid1' => me_id(), 'DEALid1' => (int) $d['DEALid1'], 'Version1' => (int) db_val('SELECT COALESCE(MAX(Version1), 0) + 1 FROM cgo_proposals_tb1 WHERE DEALid1 = ?', [$d['DEALid1']]),
                    'DiscountPct1' => $v['DiscountPct1'] ?? '0.00', 'Subtotal1' => '0.00', 'Total1' => '0.00', 'Status1' => 'Draft'];
                $id = db_insert('cgo_proposals_tb1', $row);
                audit('CREATE', "cgo_proposals_tb1:$id", null, $row);
                foreach ($packages as $code) {
                    add_package($id, $code, $custom);
                }
                recalc_proposal($id);
                if (empty($v['Summary1']) && ($auto = auto_summary($id))) {
                    db_update('cgo_proposals_tb1', 'PROid1', $id, ['Summary1' => $auto]);
                    audit('UPDATE', "cgo_proposals_tb1:$id", null, ['Summary1' => $auto, 'auto' => 'written from the packages']);
                }
                return $id;
            });
            json_out(['PROid1' => $id, 'message' => 'PROPOSAL CREATED']);

        case 'update':
            require_perm('cgo.proposals.manage');
            $p = proposal_get(req_id());
            require_draft($p);
            $v = validate($in, ['Title1' => ['str', 200, true], 'Summary1' => ['text', 5000, false], 'Valid1' => ['date', false], 'DiscountPct1' => ['pct', false]], true);
            claims_guard(['Title' => $v['Title1'] ?? null, 'Summary' => $v['Summary1'] ?? null]);
            if (isset($v['Valid1']) && $v['Valid1'] < date('Y-m-d')) {
                json_error('VALID UNTIL CANNOT BE IN THE PAST', 422);
            }
            $v = clean_plan($in) + $v;
            if (array_key_exists('Summary1', $v) && trim((string) $v['Summary1']) === '') {
                $v['Summary1'] = auto_summary((int) $p['PROid1']); // emptied: the ERP writes it again from the packages
            }
            db_tx(function () use ($v, $p) {
                db_update('cgo_proposals_tb1', 'PROid1', (int) $p['PROid1'], $v);
                audit('UPDATE', 'cgo_proposals_tb1:' . $p['PROid1'], array_intersect_key($p, $v), $v);
                recalc_proposal((int) $p['PROid1']);
            });
            json_out(['changed' => count($v), 'needsDiscountApproval' => isset($v['DiscountPct1']) && discount_needs_approval($v['DiscountPct1'])]);

        case 'add_package':
            require_perm('cgo.proposals.manage');
            $p = proposal_get(req_id());
            require_draft($p);
            $code = (string) ($in['Code1'] ?? '');
            $custom = $in['custom'] ?? null;
            db_tx(fn () => with_summary($p, fn () => add_package((int) $p['PROid1'], $code, $custom)));
            json_out(['message' => "$code ADDED (SETUP + MONTHLY)"]);

        case 'update_custom':
            require_perm('cgo.proposals.manage');
            $p = proposal_get(req_id());
            require_draft($p);
            if (!db_val('SELECT 1 FROM cgo_prolines_tb1 WHERE PROid1 = ? AND PkgName1 IS NOT NULL AND Qty1 > 0', [$p['PROid1']])) {
                json_error('THIS PROPOSAL HAS NO CUSTOM PACKAGE // USE ADD PACKAGE →', 409);
            }
            $custom = clean_custom($in['custom'] ?? null, true);
            db_tx(fn () => with_summary($p, fn () => save_custom((int) $p['PROid1'], $custom)));
            json_out(['message' => 'CUSTOM PACKAGE SAVED']);

        case 'add_line':
            require_perm('cgo.proposals.manage');
            $p = proposal_get(req_id());
            require_draft($p);
            $v = validate($in, ['SRVid1' => ['int', 1, null, true], 'Description1' => ['text', 300, true], 'Qty1' => ['dec', 0.01, 9999, true], 'Rate1' => ['money', true], 'Billing1' => ['enum', CUSTOM_BILLING, true]]);
            claims_guard(['Description' => $v['Description1']]);
            if (!db_val('SELECT 1 FROM cgo_services_tb1 WHERE SRVid1 = ?', [$v['SRVid1']])) {
                json_error('PICK THE PACKAGE THIS EXTRA BELONGS TO', 422);
            }
            if ((float) $v['Rate1'] < 0) {
                json_error('A LINE RATE CANNOT BE NEGATIVE // USE THE DISCOUNT FIELD', 422);
            }
            $id = db_tx(function () use ($v, $p) {
                $row = $v + ['Uid1' => me_id(), 'PROid1' => (int) $p['PROid1'], 'Amount1' => amount($v['Qty1'], $v['Rate1'])];
                $id = db_insert('cgo_prolines_tb1', $row);
                audit('LINE', 'cgo_proposals_tb1:' . $p['PROid1'], null, $row + ['PLIid1' => $id]);
                recalc_proposal((int) $p['PROid1']);
                return $id;
            });
            json_out(['PLIid1' => $id]);

        case 'update_line':
            require_perm('cgo.proposals.manage');
            $l = db_one('SELECT * FROM cgo_prolines_tb1 WHERE PLIid1 = ?', [req_id()]) ?? json_error('LINE NOT FOUND', 404);
            $p = proposal_get((int) $l['PROid1']);
            require_draft($p);
            $package = in_array($l['Billing1'], ['Setup', 'Monthly'], true);
            // package lines keep the official rate; only quantity changes (a lower price is a discount, approved above the threshold)
            $v = validate($in, $package ? ['Qty1' => ['dec', 0.01, 9999, false]] : ['Qty1' => ['dec', 0.01, 9999, false], 'Rate1' => ['money', false], 'Description1' => ['text', 300, false]], true);
            if (isset($v['Description1'])) {
                claims_guard(['Description' => $v['Description1']]);
            }
            if (isset($v['Rate1']) && (float) $v['Rate1'] < 0) {
                json_error('A LINE RATE CANNOT BE NEGATIVE // USE THE DISCOUNT FIELD', 422);
            }
            $v['Amount1'] = amount($v['Qty1'] ?? $l['Qty1'], $v['Rate1'] ?? $l['Rate1']);
            db_tx(function () use ($v, $l, $p) {
                db_update('cgo_prolines_tb1', 'PLIid1', (int) $l['PLIid1'], $v);
                audit('LINE', 'cgo_proposals_tb1:' . $p['PROid1'], array_intersect_key($l, $v) + ['PLIid1' => $l['PLIid1']], $v);
                recalc_proposal((int) $p['PROid1']);
            });
            json_out(['Amount1' => $v['Amount1']]);

        case 'remove_line':
            // No hard deletes: a removed line is kept at quantity 0 (it no longer prints or counts).
            require_perm('cgo.proposals.manage');
            $l = db_one('SELECT * FROM cgo_prolines_tb1 WHERE PLIid1 = ?', [req_id()]) ?? json_error('LINE NOT FOUND', 404);
            $p = proposal_get((int) $l['PROid1']);
            require_draft($p);
            db_tx(fn () => with_summary($p, function () use ($l, $p) {
                $ids = [(int) $l['PLIid1']];
                if (in_array($l['Billing1'], ['Setup', 'Monthly'], true)) { // a package goes as a pair
                    $ids = array_map('intval', array_column(db_all("SELECT PLIid1 FROM cgo_prolines_tb1 WHERE PROid1 = ? AND SRVid1 = ? AND Billing1 IN ('Setup','Monthly') AND Qty1 > 0", [$p['PROid1'], $l['SRVid1']]), 'PLIid1'));
                }
                foreach ($ids as $id) {
                    db_update('cgo_prolines_tb1', 'PLIid1', $id, ['Qty1' => '0.00', 'Amount1' => '0.00']);
                    audit('LINE', 'cgo_proposals_tb1:' . $p['PROid1'], ['PLIid1' => $id], ['PLIid1' => $id, 'Qty1' => '0.00', 'removed' => true]);
                }
            }));
            json_out(['message' => 'LINE REMOVED']);

        case 'submit_scope':
            require_perm('cgo.proposals.manage');
            $p = proposal_get(req_id());
            require_draft($p);
            $lines = lines_of((int) $p['PROid1']);
            if (!$lines) {
                json_error('ADD AT LEAST ONE PACKAGE BEFORE SCOPE REVIEW', 422);
            }
            if ($p['Valid1'] && $p['Valid1'] < date('Y-m-d')) {
                json_error('VALID UNTIL HAS PASSED // SET A NEW DATE FIRST', 422);
            }
            claims_guard(['Title' => $p['Title1'], 'Summary' => $p['Summary1']] + array_combine(array_map(fn ($l) => 'Line ' . $l['PLIid1'], $lines), array_column($lines, 'Description1')));
            $ref = 'cgo_proposals_tb1:' . $p['PROid1'];
            $rev = proposal_reviews((int) $p['PROid1']);
            $made = db_tx(function () use ($p, $ref, $rev, $lines) {
                $made = [];
                $pk = implode(', ', array_unique(array_column($lines, 'SrvCode')));
                $due = add_business_days(date('Y-m-d H:i:s'), 2);
                foreach (['coo' => 'COO', 'cto' => 'CTO'] as $sys => $role) {
                    if (($rev['scope'][$sys]['Status1'] ?? '') === 'Open') {
                        continue;
                    }
                    $note = "Proposal v{$p['Version1']} for {$p['Company1']} ({$pk}). Check the scope is feasible as written.";
                    if ($sys === 'cto' && (int) $p['Regulated1']) {
                        $note .= ' REGULATED CLIENT: a PIA is required before implementation.' . ($p['AiLimit1'] ? ' AI limit: ' . $p['AiLimit1'] : '');
                    }
                    $made[] = task_create('SCOPE', $sys, $ref, "SCOPE REVIEW // $pk for {$p['Company1']} (v{$p['Version1']})", null, $role, $due, null, $note);
                }
                if (discount_needs_approval((string) $p['DiscountPct1']) && !discount_approved($rev['discount'], (string) $p['DiscountPct1']) && ($rev['discount']['Status1'] ?? '') !== 'Open') {
                    $pct = rtrim(rtrim((string) $p['DiscountPct1'], '0'), '.');
                    $made[] = task_create('DISCOUNT', 'cfo', $ref, "DISCOUNT $pct% // {$p['Company1']} v{$p['Version1']}", null, 'CFO', add_business_days(date('Y-m-d H:i:s'), 1), null,
                        "Discount $pct% on setup is above the " . setting('cgo.discount_approval_pct', '15') . '% threshold. Subtotal ' . $p['Subtotal1'] . ', total ' . $p['Total1'] . '.');
                }
                db_update('cgo_proposals_tb1', 'PROid1', (int) $p['PROid1'], ['Status1' => 'Scope Review']);
                audit('STATUS', $ref, ['Status1' => 'Draft'], ['Status1' => 'Scope Review', 'tasks' => $made]);
                foreach ($made as $tid) { // one-person mode: the same click approves what this person may decide
                    one_person_approve($tid, 'APPROVED WITH THE SUBMISSION');
                }
                return $made;
            });
            $now = sync_proposal(proposal_get((int) $p['PROid1']));
            if ($now['Status1'] === 'Ready') {
                json_out(['tasks' => $made, 'message' => 'PROPOSAL READY // NEXT: CLICK SEND TO CLIENT']);
            }
            json_out(['tasks' => $made, 'message' => 'SENT FOR SCOPE REVIEW // COO + CTO' . (count($made) > 2 ? ' + CFO DISCOUNT' : '')]);

        case 'send':
            require_perm('cgo.proposals.manage');
            $p = proposal_get(req_id());
            if ($p['Status1'] !== 'Ready') {
                json_error("PROPOSAL IS {$p['Status1']} // ONLY A READY PROPOSAL (SCOPE APPROVED BY COO + CTO, DISCOUNT APPROVED) IS SENT", 409);
            }
            if ($p['Valid1'] && $p['Valid1'] < date('Y-m-d')) {
                json_error('VALID UNTIL HAS PASSED // MAKE A NEW VERSION', 409);
            }
            db_tx(function () use ($p) {
                $upd = ['Status1' => 'Sent', 'Sent1' => date('Y-m-d')];
                db_update('cgo_proposals_tb1', 'PROid1', (int) $p['PROid1'], $upd);
                audit('STATUS', 'cgo_proposals_tb1:' . $p['PROid1'], ['Status1' => 'Ready'], $upd);
                deal_advance((int) $p['DEALid1'], 'Proposal Sent', 'Proposal v' . $p['Version1'] . ' sent');
            });
            $con = client_portal_contact((int) $p['CLIid1']);
            json_out(['contact' => $con, 'message' => !empty($con['linked']) ? 'SENT // THE CLIENT SEES IT IN THE PORTAL UNDER 08' : 'SENT // NEXT: GIVE THE CLIENT A PORTAL LOGIN']);

        case 'send_agreement':
            // One-person mode: the proposal and its contract go out together, so the client answers once, by signing.
            // The order form starts from the standard terms; the same click is the contract check and KAM TEAM's approval.
            require_perm('cgo.proposals.manage');
            require_perm('cgo.contracts.manage');
            $p = proposal_get(req_id());
            if (!one_person() || !can('cfo.approvals.decide')) {
                json_error('ONLY A ONE-PERSON TEAM SENDS THE CONTRACT WITH THE PROPOSAL // USE SEND TO CLIENT', 403);
            }
            if ($p['Status1'] !== 'Ready') {
                json_error("PROPOSAL IS {$p['Status1']} // ONLY A READY PROPOSAL IS SENT", 409);
            }
            if ($p['Valid1'] && $p['Valid1'] < date('Y-m-d')) {
                json_error('VALID UNTIL HAS PASSED // MAKE A NEW VERSION', 409);
            }
            $parts = (int) ($p['SetupParts1'] ?? 0); // no setup deposit: BalanceDue1 is the first biweekly invoice
            $in = monthly_when($in, isset($in['BalanceDue1']) ? (string) $in['BalanceDue1'] : null, $parts); // 'after' = setup first, then the monthly fee
            $pm = proposal_money((int) $p['PROid1']);
            $noSetup = (float) $pm['setup'] === 0.0 && (float) $pm['mrr'] > 0; // custom package, monthly fee only: no setup fee to schedule
            $v = validate($in, ['Term1' => ['enum', ['Fixed', 'Ongoing'], false], 'Start1' => ['date', true], 'BalanceDue1' => ['date', !$noSetup], 'MonthlyStart1' => ['date', true], 'Special1' => ['text', 1000, false]]);
            if ($noSetup) {
                $v['BalanceDue1'] = null;
            }
            $ongoing = ($v['Term1'] ?? 'Fixed') === 'Ongoing'; // no end date: runs until either side cancels
            if (!$ongoing) {
                if (!is_numeric($in['Months1'] ?? null) || (int) $in['Months1'] < 1 || (int) $in['Months1'] > 60) {
                    json_error('THE LENGTH MUST BE 1 TO 60 MONTHS // OR CHOOSE ONGOING (NO END DATE)', 422);
                }
                $v += validate($in, ['Months1' => ['int', 1, 60, true]]);
            }
            claims_guard(['Agreed with this client' => $v['Special1'] ?? null]);
            $end = $ongoing ? null : (string) db_val('SELECT DATE_SUB(DATE_ADD(?, INTERVAL ? MONTH), INTERVAL 1 DAY)', [$v['Start1'], $v['Months1']]);
            if ($v['Start1'] < date('Y-m-d')) {
                json_error('THE START DATE CANNOT BE IN THE PAST', 422);
            }
            foreach (['BalanceDue1' => $parts ? 'FIRST BIWEEKLY INVOICE' : 'REST OF THE SETUP FEE', 'MonthlyStart1' => 'MONTHLY FEE'] as $f => $l) {
                if ($v[$f] === null) {
                    continue;
                }
                if ($v[$f] < $v['Start1']) {
                    json_error("THE $l DATE CANNOT BE BEFORE THE CONTRACT STARTS ({$v['Start1']})", 422);
                }
                if ($end && $v[$f] > $end) {
                    json_error("THE $l DATE MUST BE INSIDE THE CONTRACT ({$v['Start1']} TO $end)", 422);
                }
            }
            if (db_val("SELECT 1 FROM cgo_proposals_tb1 x JOIN cgo_contracts_tb1 t ON t.PROid1 = x.PROid1 WHERE x.DEALid1 = ? AND x.Status1 = 'Accepted' AND t.Status1 NOT IN ('Cancelled','Ended') LIMIT 1", [$p['DEALid1']])) {
                json_error('THIS DEAL ALREADY HAS AN ACCEPTED PROPOSAL WITH A LIVE CONTRACT // A CHANGE IS A NEW DEAL', 409);
            }
            $out = db_tx(function () use ($p, $v, $end, $parts) {
                $c = create_contract($p, me_id());
                $ref = 'cgo_contracts_tb1:' . $c['CTRid1'];
                $m = contract_total((int) $p['PROid1'], $v['Start1'], $end);
                if ($end === null) {
                    $o = ['initialTerm' => ONGOING_TERM, 'renewal' => ONGOING_RENEWAL] + order_defaults($p);
                } else {
                    $o = ['initialTerm' => $v['Months1'] . ' month' . ((int) $v['Months1'] === 1 ? '' : 's')] + order_defaults($p);
                    if ((int) $v['Months1'] < 4) { // too short for a review 90 days before the end
                        $o['renewal'] = 'Renewal review before the end date';
                    }
                }
                if (!empty($v['Special1'])) {
                    $o['special'] = $v['Special1'];
                }
                $upd = ['Start1' => $v['Start1'], 'End1' => $end, 'BalanceDue1' => $v['BalanceDue1'], 'MonthlyStart1' => $v['MonthlyStart1'], 'Setup1' => $m['setup'], 'MRR1' => $m['mrr'], 'Total1' => $m['total'],
                    'Order1' => json_encode($o, JSON_UNESCAPED_UNICODE)];
                if ($gap = plan_gap($upd + ['DownPct1' => $parts ? '0.00' : '50.00'])) {
                    json_error(strtoupper($gap), 422);
                }
                db_update('cgo_contracts_tb1', 'CTRid1', $c['CTRid1'], $upd);
                audit('UPDATE', $ref, null, $upd);
                $tid = task_create('CONTRACT_REVIEW', 'cfo', $ref, "CONTRACT REVIEW // {$c['No1']} {$p['Company1']}", null, 'Compliance Officer', add_business_days(date('Y-m-d H:i:s'), 2), null,
                    "Sent together with the proposal. Setup {$m['setup']}, MRR {$m['mrr']}, total {$m['total']}, {$v['Start1']} to " . ($end ?? 'no end date (ongoing; total = first 12 months)') . '.');
                if (!one_person_approve($tid, 'CONTRACT CHECKED AND APPROVED WHEN SENT')) {
                    throw new RuntimeException('One-person approval failed');
                }
                db_update('cgo_contracts_tb1', 'CTRid1', $c['CTRid1'], ['Status1' => 'Sent']);
                audit('STATUS', $ref, ['Status1' => 'Draft'], ['Status1' => 'Sent'] + same_person_mark(me_id()));
                $sent = ['Status1' => 'Sent', 'Sent1' => date('Y-m-d')];
                db_update('cgo_proposals_tb1', 'PROid1', (int) $p['PROid1'], $sent);
                audit('STATUS', 'cgo_proposals_tb1:' . $p['PROid1'], ['Status1' => 'Ready'], $sent + ['contract' => $c['No1']]);
                deal_advance((int) $p['DEALid1'], 'Proposal Sent', "Proposal v{$p['Version1']} and contract {$c['No1']} sent");
                publish_agreement($c['CTRid1']);
                return $c;
            });
            $con = client_portal_contact((int) $p['CLIid1']);
            json_out($out + ['contact' => $con, 'message' => !empty($con['linked']) ? 'SENT // THE CLIENT CAN READ AND SIGN IT IN THE PORTAL NOW' : 'SENT // NEXT: GIVE THE CLIENT A PORTAL LOGIN']);

        case 'decide':
            require_perm('cgo.proposals.manage');
            $p = proposal_get(req_id());
            $v = validate($in, ['decision' => ['enum', ['Accepted', 'Declined'], true], 'Note1' => ['text', 1000, false]]);
            $out = proposal_decide($p, $v['decision'], $v['Note1'] ?? null);
            json_out($out + ['message' => $v['decision'] === 'Accepted' ? 'ACCEPTED // CONTRACT ' . $out['No1'] : 'MARKED DECLINED']);

        case 'delete':
            if (!can_delete_proposal()) {
                json_error('ONLY AN ALL ACCESS ACCOUNT OR THE CGO DELETES A PROPOSAL', 403);
            }
            $p = proposal_get(req_id());
            if ($p['Status1'] === 'Deleted') {
                json_error('THIS PROPOSAL IS ALREADY DELETED', 409);
            }
            if ($why = delete_block((int) $p['PROid1'])) {
                json_error($why, 409);
            }
            $v = validate($in, ['Note1' => ['text', 1000, true]]);
            db_tx(function () use ($p, $v) {
                $ref = 'cgo_proposals_tb1:' . $p['PROid1'];
                $k = live_contract((int) $p['PROid1']);
                withdraw_contract((int) $p['PROid1'], 'Proposal deleted: ' . $v['Note1']);
                $refs = [$ref];
                if ($k) {
                    $refs[] = 'cgo_contracts_tb1:' . $k['CTRid1'];
                }
                foreach ($refs as $r) {
                    foreach (db_all("SELECT TSKid1 FROM tasks_tb1 WHERE Ref1 = ? AND Status1 = 'Open'", [$r]) as $t) {
                        task_set_status((int) $t['TSKid1'], 'Cancelled', 'Proposal deleted');
                    }
                }
                db_update('cgo_proposals_tb1', 'PROid1', (int) $p['PROid1'], ['Status1' => 'Deleted']);
                audit('DELETE', $ref, ['Status1' => $p['Status1']], ['Status1' => 'Deleted', 'why' => $v['Note1'], 'wasSentToClient' => (bool) $p['Sent1'], 'contract' => $k['No1'] ?? null]);
            });
            json_out(['message' => $p['Sent1'] ? 'DELETED // IT IS GONE FROM THE CLIENT PORTAL TOO' : 'DELETED']);

        case 'new_version':
            require_perm('cgo.proposals.manage');
            $p = proposal_get(req_id());
            if ($p['Status1'] === 'Deleted') {
                json_error('THIS PROPOSAL IS DELETED // MAKE A NEW PROPOSAL FROM THE DEAL', 409);
            }
            if (!cgo_sees_all() && (int) $p['OwnerUid1'] !== me_id()) {
                json_error('ONLY THE DEAL OWNER OR THE CGO MAKES A NEW VERSION', 403);
            }
            $dealStage = db_val('SELECT Stage1 FROM cgo_deals_tb1 WHERE DEALid1 = ?', [$p['DEALid1']]);
            if (!in_array($dealStage, OPEN_STAGES, true)) {
                json_error("DEAL IS $dealStage // A CHANGE ORDER IS A NEW DEAL AND PROPOSAL", 409);
            }
            $out = db_tx(function () use ($p) {
                $ver = (int) db_val('SELECT MAX(Version1) + 1 FROM cgo_proposals_tb1 WHERE DEALid1 = ?', [$p['DEALid1']]);
                $row = ['Uid1' => me_id(), 'DEALid1' => (int) $p['DEALid1'], 'Version1' => $ver, 'Title1' => $p['Title1'], 'Summary1' => $p['Summary1'], 'Valid1' => date('Y-m-d', strtotime('+30 days')),
                    'DiscountPct1' => $p['DiscountPct1'], 'Subtotal1' => '0.00', 'Total1' => '0.00', 'Status1' => 'Draft']
                    + array_filter(['Frequency1' => $p['Frequency1'] ?? null, 'SetupParts1' => $p['SetupParts1'] ?? null]); // the same payment plan
                $id = db_insert('cgo_proposals_tb1', $row);
                audit('CREATE', "cgo_proposals_tb1:$id", null, $row + ['copiedFrom' => (int) $p['PROid1']]);
                close_reply((int) $p['PROid1'], "Answered with version $ver");
                withdraw_contract((int) $p['PROid1'], "Replaced by proposal v$ver");
                foreach (lines_of((int) $p['PROid1']) as $l) {
                    $lr = ['Uid1' => me_id(), 'PROid1' => $id, 'SRVid1' => (int) $l['SRVid1'], 'Description1' => $l['Description1'], 'PkgName1' => $l['PkgName1'], 'Includes1' => $l['Includes1'], 'Qty1' => $l['Qty1'], 'Rate1' => $l['Rate1'], 'Amount1' => $l['Amount1'], 'Billing1' => $l['Billing1']];
                    if ($l['SrvCode'] !== CUSTOM_PKG && in_array($l['Billing1'], ['Setup', 'Monthly'], true)) { // package lines at today's official price; a custom package keeps its own
                        $rate = db_val('SELECT IF(? = \'Setup\', Setup1, Monthly1) FROM cgo_services_tb1 WHERE SRVid1 = ?', [$l['Billing1'], $l['SRVid1']]);
                        $lr['Rate1'] = $rate;
                        $lr['Amount1'] = amount($l['Qty1'], (string) $rate);
                    }
                    db_insert('cgo_prolines_tb1', $lr);
                }
                recalc_proposal($id);
                $intake = json_decode((string) db_val('SELECT Intake1 FROM cgo_deals_tb1 WHERE DEALid1 = ?', [$p['DEALid1']]), true) ?: [];
                if (!empty($intake['repriced']) && is_array($intake['custom'] ?? null)) { // the deal's custom price changed while this proposal was locked
                    custom_price_to(['PROid1' => $id, 'Summary1' => $p['Summary1']], $intake['custom']);
                    unset($intake['repriced']);
                    $json = json_encode($intake, JSON_UNESCAPED_UNICODE);
                    db_update('cgo_deals_tb1', 'DEALid1', (int) $p['DEALid1'], ['Intake1' => $json]);
                    audit('UPDATE', 'cgo_deals_tb1:' . $p['DEALid1'], null, ['Intake1' => $json, 'why' => "New price taken by proposal v$ver"]);
                }
                if (in_array($p['Status1'], ['Draft', 'Scope Review', 'Pending Discount', 'Ready', 'Sent'], true)) {
                    db_update('cgo_proposals_tb1', 'PROid1', (int) $p['PROid1'], ['Status1' => 'Expired']);
                    audit('STATUS', 'cgo_proposals_tb1:' . $p['PROid1'], ['Status1' => $p['Status1']], ['Status1' => 'Expired', 'why' => "Replaced by v$ver"]);
                }
                return ['PROid1' => $id, 'Version1' => $ver];
            });
            json_out($out + ['message' => 'VERSION ' . $out['Version1'] . ' CREATED AS DRAFT']);
    }
} catch (Throwable $e) {
    fail_server($e);
}
