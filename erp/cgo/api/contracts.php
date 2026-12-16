<?php
// CGO Growth Desk - 04 // CONTRACTS (cgo_contracts_tb1): the Master Service Agreement + Order Form.
// Draft -> SEND FOR COMPLIANCE REVIEW (CONTRACT_REVIEW task to the CFO) -> Sent (only after that task is Approved)
// -> MARK SIGNED (signed Contract file; DPA / HIPAA BAA file for regulated clients; CGO only) -> Signed: deal Closed Won,
// client Onboarding, ACTIVATION task to the CFO; "AWAITING 50% DEPOSIT + CFO AUTHORIZATION" until vw_contracts1.Activation1
// = Approved. Values never change after Signed (a change order is a new proposal + contract). Renewals at 90/60/30 days,
// END CONTRACT needs EndReason1; a client left with no active contract becomes Former + ACCESS_REVOKE to the CTO.
declare(strict_types=1);
const APP_SYSTEM = 'cgo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cgo.php';

$user = require_login();

function ctr_files(int $id): array
{
    return array_column(db_all('SELECT DISTINCT Kind1 FROM files_tb1 WHERE Ref1 = ?', ["cgo_contracts_tb1:$id"]), 'Kind1');
}

/** Order form completeness: blocking items before compliance review. */
function order_gaps(array $c): array
{
    $gaps = [];
    $o = json_decode((string) $c['Order1'], true) ?: [];
    foreach (ORDER_KEYS as $k => $label) {
        if (trim((string) ($o[$k] ?? '')) === '') {
            $gaps[] = "Order form: $label";
        }
    }
    if (empty($o['noGuarantee'])) {
        $gaps[] = 'Order form: the no-guarantee clause';
    }
    if (!$c['End1'] && !says_ongoing($o['initialTerm'] ?? null)) {
        $gaps[] = 'End date (initial term), or Initial term "' . ONGOING_TERM . '"';
    }
    if ((float) $c['Setup1'] > 0 && !$c['BalanceDue1']) {
        $gaps[] = no_deposit($c) ? 'Date of the first biweekly invoice (BalanceDue1)' : 'Remaining setup balance due date (BalanceDue1)';
    }
    if ((float) $c['MRR1'] > 0 && !$c['MonthlyStart1']) {
        $gaps[] = 'Monthly billing start (MonthlyStart1)';
    }
    if (no_deposit($c)) { // agreed on the proposal
        if ($c['Frequency1'] !== BIWEEKLY) {
            $gaps[] = 'Billing frequency must be Biweekly: this contract has no setup deposit';
        }
        if ($gap = plan_gap($c)) {
            $gaps[] = $gap;
        }
    } elseif ((string) $c['DownPct1'] !== '50.00') {
        $gaps[] = '50% setup deposit (DownPct1 must be 50)';
    }
    return $gaps;
}

/** First "<n> days|months|years" in a clause, in the given unit; null when the text names none. */
function clause_number(string $text, string $unit): ?int
{
    if ($unit === 'months' && preg_match('/(\d+)\s*\)?[\s-]*years?/i', $text, $m)) {
        return (int) $m[1] * 12;
    }
    return preg_match('/(\d+)\s*\)?[\s-]*(?:calendar\s+|business\s+)?' . substr($unit, 0, -1) . 's?/i', $text, $m) ? (int) $m[1] : null;
}

/** The last look before the order form locks: each line is what will be signed; warn = it does not match something else. */
function final_check(array $c): array
{
    $o = json_decode((string) $c['Order1'], true) ?: [];
    $months = $c['End1'] ? (int) db_val('SELECT TIMESTAMPDIFF(MONTH, ?, DATE_ADD(?, INTERVAL 1 DAY))', [$c['Start1'], $c['End1']]) : null;
    $text = clause_number((string) ($o['initialTerm'] ?? ''), 'months');
    $notice = clause_number((string) ($o['cancellation'] ?? ''), 'days');
    $late = fn (?string $d) => $d && $c['End1'] && $d > $c['End1'] ? 'This date is after the contract ends' : null;
    return [
        ['label' => 'Term', 'value' => $c['End1'] ? "{$c['Start1']} to {$c['End1']} = $months month" . ($months === 1 ? '' : 's') : "From {$c['Start1']}, ongoing (no end date)",
            'warn' => $c['End1'] ? ($text !== null && $text !== $months || says_ongoing($o['initialTerm'] ?? null) ? "The Initial term text says \"{$o['initialTerm']}\". Change the End date or the text." : ($months === 0 ? 'The term is shorter than one month' : null))
                : (says_ongoing($o['initialTerm'] ?? null) ? null : "There is no end date, but the Initial term text says \"" . ($o['initialTerm'] ?? '') . '". Set an End date or change the text.')],
        ['label' => 'Setup fee', 'value' => (string) $c['Setup1'], 'money' => true, 'warn' => null],
        ['label' => 'Monthly fee', 'value' => (string) $c['MRR1'], 'money' => true, 'warn' => null],
        ['label' => $c['End1'] ? 'Total for the whole term' : 'Total for the first ' . ONGOING_VALUE_MONTHS . ' months', 'value' => (string) $c['Total1'], 'money' => true, 'warn' => (float) $c['Total1'] <= 0 ? 'The total is zero' : null],
        ['label' => no_deposit($c) ? 'First biweekly invoice (no setup deposit)' : 'Second half of setup due', 'value' => (string) ($c['BalanceDue1'] ?? 'none'), 'warn' => $late($c['BalanceDue1'])],
        ['label' => 'Monthly billing starts', 'value' => (string) ($c['MonthlyStart1'] ?? 'none'), 'warn' => $late($c['MonthlyStart1'])],
        ['label' => 'Billing', 'value' => $c['Frequency1'] . (no_deposit($c) ? ', setup fee over the first ' . setup_parts($c) . ' invoices' : ''), 'warn' => null],
        ['label' => 'Notice days', 'value' => (string) $c['NoticeDays1'],
            'warn' => $notice !== null && $notice !== (int) $c['NoticeDays1'] ? "The Cancellation notice text says \"{$o['cancellation']}\". Change one of them." : null],
        ['label' => 'Client reports', 'value' => (string) $c['Cadence1'], 'warn' => null],
    ];
}

try {
    $a = action(['list', 'get', 'renewals'], ['update', 'send_compliance', 'send', 'refresh_terms', 'sign', 'cancel', 'end', 'renewal_deal']);
    $in = input();

    switch ($a) {
        case 'list':
            require_perm('cgo.contracts.view');
            $p = list_paging(['no' => 'v.No1', 'company' => 'v.Company1', 'status' => 'v.Status1', 'start' => 'v.Start1', 'end' => 'v.End1', 'mrr' => 'v.MRR1', 'total' => 'v.Total1', 'signed' => 'v.Signed1'], 'v.CTRid1 DESC');
            [$ds, $dp] = deal_scope('v', 'v');
            $w = [$ds];
            $params = $dp;
            if ($qq = trim((string) q('q', ''))) {
                $w[] = '(v.No1 LIKE ? OR v.Company1 LIKE ?)';
                array_push($params, "%$qq%", "%$qq%");
            }
            $st = (string) q('Status1', '');
            if ($st === 'live') {
                $w[] = "v.Status1 = 'Signed' AND (v.End1 IS NULL OR v.End1 >= CURDATE())";
            } elseif ($st === 'awaiting') {
                $w[] = "v.Status1 = 'Signed' AND COALESCE(v.Activation1, '') <> 'Approved'";
            } elseif ($st === 'pipeline') {
                $w[] = "v.Status1 IN ('Draft','Compliance Review','Sent')";
            } elseif (in_array($st, CTR_STATUSES, true)) {
                $w[] = 'v.Status1 = ?';
                $params[] = $st;
            }
            foreach (db_all("SELECT * FROM vw_contracts1 WHERE Status1 = 'Compliance Review'") as $cr) {
                sync_contract($cr);
            }
            json_out(paged("v.CTRid1, v.No1, v.PROid1, v.DEALid1, v.CLIid1, v.Company1, v.Status1, v.Start1, v.End1, v.Setup1, v.MRR1, v.Total1, v.Signed1, v.EndReason1, v.Activation1, v.Cadence1, v.DownPct1,
                            DATEDIFF(v.End1, CURDATE()) AS daysLeft, a.Unamefull1 AS AcctName",
                'FROM vw_contracts1 v LEFT JOIN users_tb1 a ON a.Uid1 = v.AcctUid1 WHERE ' . implode(' AND ', $w), $params, $p));

        case 'get':
            require_perm('cgo.contracts.view');
            $c = contract_get(req_id());
            $id = (int) $c['CTRid1'];
            $c['order'] = json_decode((string) $c['Order1'], true) ?: new stdClass();
            $c['lines'] = db_all('SELECT l.PLIid1, l.Description1, l.Qty1, l.Rate1, l.Amount1, l.Billing1, s.Code1 AS SrvCode, COALESCE(l.PkgName1, s.Name1) AS SrvName FROM cgo_prolines_tb1 l JOIN cgo_services_tb1 s ON s.SRVid1 = l.SRVid1
                                   WHERE l.PROid1 = ? AND l.Qty1 > 0 ORDER BY s.Code1, l.PLIid1', [$c['PROid1']]);
            $c['discountPct'] = db_val('SELECT DiscountPct1 FROM cgo_proposals_tb1 WHERE PROid1 = ?', [$c['PROid1']]);
            $c['deposit'] = (string) db_val('SELECT ROUND(CAST(? AS DECIMAL(18,2)) * CAST(? AS DECIMAL(5,2)) / 100, 2)', [$c['Setup1'], $c['DownPct1']]);
            $c['noDeposit'] = no_deposit($c);
            $c['noSetup'] = no_setup_fee($c); // monthly fee only
            $c['parts'] = no_deposit($c) ? setup_parts($c) : 0;
            $c['plan'] = $c['Frequency1'] === BIWEEKLY ? plan_money((string) $c['Setup1'], (string) $c['MRR1'], setup_parts($c)) : null;
            $c['review'] = task_latest('CONTRACT_REVIEW', "cgo_contracts_tb1:$id");
            $c['activation'] = task_latest('ACTIVATION', "cgo_contracts_tb1:$id");
            $c['files'] = ctr_files($id);
            $c['gaps'] = in_array($c['Status1'], ['Draft', 'Compliance Review'], true) ? order_gaps($c) : [];
            $c['finalCheck'] = $c['Status1'] === 'Draft' ? final_check($c) : [];
            $c['signGaps'] = array_values(array_filter([
                in_array('Contract', $c['files'], true) ? null : 'Upload the signed contract (Kind Contract)',
                (int) $c['Regulated1'] && !in_array('DPA', $c['files'], true) ? 'Regulated client: upload the signed DPA / HIPAA BAA (Kind DPA)' : null,
            ]));
            $c['clientSigned'] = client_signed_file($id);
            $c['inPortal'] = (bool) agreement_file($id) && !empty(client_portal_contact((int) $c['CLIid1'])['linked']);
            $c['awaiting'] = $c['Status1'] === 'Signed' && $c['Activation1'] !== 'Approved';
            $c['checklist'] = $c['Status1'] === 'Signed' || $c['Status1'] === 'Ended' ? handover_checklist($c) : [];
            if (!is_role('SALES') || cgo_sees_all()) {
                $c['invoices'] = db_all("SELECT INVid1, No1, Type1, Period1, Issue1, Due1, Total1, Paid1, Balance1, Status1 FROM cfo_invoices_tb1 WHERE CTRid1 = ? AND Status1 NOT IN ('Draft','Void') ORDER BY Issue1", [$id]);
            }
            $c['renewalDeal'] = db_one("SELECT DEALid1, Stage1 FROM cgo_deals_tb1 WHERE CLIid1 = ? AND Type1 = 'Renewal' AND DEALdate1 >= DATE_SUB(?, INTERVAL 120 DAY) ORDER BY DEALid1 DESC LIMIT 1", [$c['CLIid1'], $c['End1'] ?? date('Y-m-d')]);
            $c['daysLeft'] = $c['End1'] ? (int) db_val('SELECT DATEDIFF(?, CURDATE())', [$c['End1']]) : null;
            $c['canSign'] = can('cgo.contracts.sign');
            $c['canManage'] = can('cgo.contracts.manage');
            json_out($c);

        case 'renewals':
            require_perm('cgo.contracts.view');
            [$ds, $dp] = deal_scope('v', 'v');
            json_out(db_all("SELECT v.CTRid1, v.No1, v.CLIid1, v.Company1, v.End1, v.MRR1, v.Total1, ct.AutoRenew1, ct.NoticeDays1, a.Unamefull1 AS AcctName, DATEDIFF(v.End1, CURDATE()) AS daysLeft,
                                    CASE WHEN DATEDIFF(v.End1, CURDATE()) <= 30 THEN 30 WHEN DATEDIFF(v.End1, CURDATE()) <= 60 THEN 60 ELSE 90 END AS bucket,
                                    (SELECT d.DEALid1 FROM cgo_deals_tb1 d WHERE d.CLIid1 = v.CLIid1 AND d.Type1 = 'Renewal' AND d.DEALdate1 >= DATE_SUB(v.End1, INTERVAL 120 DAY) ORDER BY d.DEALid1 DESC LIMIT 1) AS renewalDeal
                               FROM vw_contracts1 v JOIN cgo_contracts_tb1 ct ON ct.CTRid1 = v.CTRid1 LEFT JOIN users_tb1 a ON a.Uid1 = v.AcctUid1
                              WHERE v.Status1 = 'Signed' AND v.End1 BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 90 DAY) AND $ds ORDER BY v.End1", $dp));

        case 'update':
            require_perm('cgo.contracts.manage');
            $c = contract_get(req_id());
            if ($c['Status1'] !== 'Draft') {
                json_error("CONTRACT IS {$c['Status1']} // THE ORDER FORM CHANGES ONLY IN DRAFT (AFTER SIGNING: A CHANGE ORDER)", 409);
            }
            if (no_deposit($c) && (float) $c['Setup1'] > 0) { // 'after' = setup first, then the monthly fee
                $in = monthly_when($in, (string) (($in['BalanceDue1'] ?? null) ?: ($c['BalanceDue1'] ?? '')), setup_parts($c));
            }
            $v = validate($in, [
                'Start1' => ['date', false], 'End1' => ['date', false], 'AutoRenew1' => ['bool'], 'NoticeDays1' => ['int', 0, 365, false], 'BalanceDue1' => ['date', false],
                'MonthlyStart1' => ['date', false], 'Frequency1' => ['enum', FREQUENCIES, false], 'Terms1' => ['int', 0, 90, false], 'Cadence1' => ['enum', CADENCES, false], 'Order1' => ['json', 20000, false],
            ], true);
            if (no_deposit($c) && isset($v['Frequency1']) && $v['Frequency1'] !== BIWEEKLY) {
                json_error('THIS CONTRACT HAS NO SETUP DEPOSIT, SO IT IS BILLED BIWEEKLY // TO CHANGE IT, MAKE A NEW VERSION OF THE PROPOSAL', 409);
            }
            if (isset($v['Order1'])) {
                $o = json_decode($v['Order1'], true);
                if (!is_array($o)) {
                    json_error('ORDER FORM MUST BE AN OBJECT', 422);
                }
                $o = array_intersect_key($o, ORDER_KEYS + ['noGuarantee' => 1]);
                foreach ($o as $k => $txt) {
                    $o[$k] = mb_substr(trim((string) $txt), 0, 1000);
                }
                $o['noGuarantee'] = rtrim(NO_GUARANTEE, '.'); // always present, never edited
                claims_guard(array_diff_key($o, ['noGuarantee' => 1]));
                $v['Order1'] = json_encode($o + array_intersect_key(json_decode((string) $c['Order1'], true) ?: [], ['setupParts' => 1, 'special' => 1, 'accountTerms' => 1]), JSON_UNESCAPED_UNICODE);
            }
            $start = $v['Start1'] ?? $c['Start1'];
            $end = array_key_exists('End1', $v) ? $v['End1'] : $c['End1'];
            if ($end && $end < $start) {
                json_error('END DATE IS BEFORE THE START DATE', 422);
            }
            foreach (['BalanceDue1', 'MonthlyStart1'] as $f) {
                if (!empty($v[$f]) && $v[$f] < $start) {
                    json_error(strtoupper($f) . ' IS BEFORE THE START DATE', 422);
                }
            }
            if (array_key_exists('End1', $v) && ($v['End1'] === null) !== ($c['End1'] === null)) { // fixed <-> ongoing: keep the term text in step, unless it was just edited
                $old = json_decode((string) $c['Order1'], true) ?: [];
                $o = json_decode((string) ($v['Order1'] ?? $c['Order1']), true) ?: [];
                if (($o['initialTerm'] ?? '') === ($old['initialTerm'] ?? '')) {
                    if ($end === null) {
                        $o = ['initialTerm' => ONGOING_TERM, 'renewal' => ONGOING_RENEWAL] + $o;
                    } else {
                        $n = (int) db_val('SELECT TIMESTAMPDIFF(MONTH, ?, DATE_ADD(?, INTERVAL 1 DAY))', [$start, $end]);
                        $o = ['initialTerm' => "$n month" . ($n === 1 ? '' : 's')] + (($o['renewal'] ?? '') === ONGOING_RENEWAL ? ['renewal' => order_defaults()['renewal']] : []) + $o;
                    }
                    $v['Order1'] = json_encode($o, JSON_UNESCAPED_UNICODE);
                }
            }
            $m = contract_total((int) $c['PROid1'], $start, $end);
            $v += ['Setup1' => $m['setup'], 'MRR1' => $m['mrr'], 'Total1' => $m['total']];
            db_update('cgo_contracts_tb1', 'CTRid1', (int) $c['CTRid1'], $v);
            audit('UPDATE', 'cgo_contracts_tb1:' . $c['CTRid1'], array_intersect_key($c, $v), $v);
            json_out(['changed' => count($v), 'Total1' => $v['Total1'] ?? $c['Total1']]);

        case 'send_compliance':
            require_perm('cgo.contracts.manage');
            $c = contract_get(req_id());
            if ($c['Status1'] !== 'Draft') {
                json_error("CONTRACT IS {$c['Status1']} // ONLY A DRAFT GOES TO COMPLIANCE REVIEW", 409);
            }
            if ($c['ProStatus'] !== 'Accepted') {
                json_error('THE PROPOSAL IS NOT ACCEPTED // A CONTRACT FOLLOWS AN ACCEPTED PROPOSAL', 409);
            }
            if ($gaps = order_gaps($c)) {
                json_error('ORDER FORM INCOMPLETE // ' . implode(' · ', $gaps), 422);
            }
            $warn = array_values(array_filter(array_column(final_check($c), 'warn')));
            if ($warn && empty($in['Checked1'])) {
                json_error('CHECK THE ORDER FORM FIRST // ' . implode(' ', $warn), 422);
            }
            $ref = 'cgo_contracts_tb1:' . $c['CTRid1'];
            if (task_open_exists('CONTRACT_REVIEW', $ref)) {
                json_error('A CONTRACT REVIEW IS ALREADY OPEN', 409);
            }
            $tid = db_tx(function () use ($c, $ref, $warn) {
                close_reply((int) $c['PROid1'], 'Order form checked; contract sent on');
                $tid = task_create('CONTRACT_REVIEW', 'cfo', $ref, "CONTRACT REVIEW // {$c['No1']} {$c['Company1']}", null, 'Compliance Officer', add_business_days(date('Y-m-d H:i:s'), 2), null,
                    (no_setup_fee($c) ? 'No setup fee (monthly fee only, no deposit)' : "Setup {$c['Setup1']} (" . (no_deposit($c) ? 'no deposit, over the first ' . setup_parts($c) . ' biweekly invoices' : '50% deposit') . ')') . ", MRR {$c['MRR1']}, total {$c['Total1']}, {$c['Start1']} to " . ($c['End1'] ?? 'no end date (ongoing)') . '.' . ((int) $c['Regulated1'] ? ' REGULATED CLIENT: DPA / HIPAA BAA required at signing.' : ''));
                db_update('cgo_contracts_tb1', 'CTRid1', (int) $c['CTRid1'], ['Status1' => 'Compliance Review']);
                audit('STATUS', $ref, ['Status1' => 'Draft'], ['Status1' => 'Compliance Review', 'task' => $tid] + ($warn ? ['sentWithWarnings' => $warn] : []));
                if (one_person_approve($tid, 'CONTRACT CHECKED AND APPROVED WHEN SENT')) { // one-person mode: straight to signature
                    db_update('cgo_contracts_tb1', 'CTRid1', (int) $c['CTRid1'], ['Status1' => 'Sent']);
                    audit('STATUS', $ref, ['Status1' => 'Compliance Review'], ['Status1' => 'Sent'] + same_person_mark(me_id()));
                    publish_agreement((int) $c['CTRid1']);
                }
                return $tid;
            });
            if (contract_get((int) $c['CTRid1'])['Status1'] === 'Sent') {
                json_out(['TSKid1' => $tid, 'message' => 'SENT // THE CLIENT CAN SIGN IT IN THE PORTAL NOW']);
            }
            json_out(['TSKid1' => $tid, 'message' => 'SENT FOR COMPLIANCE REVIEW // CONTRACT_REVIEW TO THE CFO']);

        case 'send':
            require_perm('cgo.contracts.manage');
            $c = contract_get(req_id());
            if ($c['Status1'] !== 'Compliance Review') {
                json_error("CONTRACT IS {$c['Status1']} // ONLY A REVIEWED CONTRACT IS SENT FOR SIGNATURE", 409);
            }
            $t = task_latest('CONTRACT_REVIEW', 'cgo_contracts_tb1:' . $c['CTRid1']);
            if (($t['Status1'] ?? '') !== 'Approved') {
                json_error('WAITING FOR THE CFO // THE CONTRACT REVIEW IS NOT APPROVED YET', 409);
            }
            db_tx(function () use ($c) {
                // every contract sent from now on carries the account ownership + milestones sections
                $o = json_decode((string) $c['Order1'], true) ?: [];
                if (empty($o['accountTerms'])) {
                    db_update('cgo_contracts_tb1', 'CTRid1', (int) $c['CTRid1'], ['Order1' => json_encode($o + ['accountTerms' => 1], JSON_UNESCAPED_UNICODE)]);
                }
                db_update('cgo_contracts_tb1', 'CTRid1', (int) $c['CTRid1'], ['Status1' => 'Sent']);
                audit('STATUS', 'cgo_contracts_tb1:' . $c['CTRid1'], ['Status1' => 'Compliance Review'], ['Status1' => 'Sent']);
                publish_agreement((int) $c['CTRid1']);
            });
            json_out(['message' => 'SENT // THE CLIENT CAN SIGN IT IN THE PORTAL NOW']);

        case 'refresh_terms':
            // A contract sent before the account ownership + milestones sections existed: add them and send the new PDF.
            // Only while the client has not signed; a signed contract never changes.
            require_perm('cgo.contracts.manage');
            $c = contract_get(req_id());
            $o = json_decode((string) $c['Order1'], true) ?: [];
            if ($c['Status1'] !== 'Sent' || client_signed_file((int) $c['CTRid1'])) {
                json_error("CONTRACT IS {$c['Status1']} // ONLY A SENT, UNSIGNED CONTRACT CAN BE UPDATED (AFTER SIGNING: A CHANGE ORDER)", 409);
            }
            if (!empty($o['accountTerms'])) {
                json_error('THIS CONTRACT ALREADY HAS THE NEW TERMS', 409);
            }
            db_tx(function () use ($c, $o) {
                db_update('cgo_contracts_tb1', 'CTRid1', (int) $c['CTRid1'], ['Order1' => json_encode($o + ['accountTerms' => 1], JSON_UNESCAPED_UNICODE)]);
                audit('UPDATE', 'cgo_contracts_tb1:' . $c['CTRid1'], ['accountTerms' => 0], ['accountTerms' => 1, 'reason' => 'Account ownership and milestones sections added; PDF sent again']);
                publish_agreement((int) $c['CTRid1']);
            });
            json_out(['message' => 'UPDATED // THE CLIENT NOW SIGNS THE NEW VERSION IN THE PORTAL']);

        case 'sign':
            require_perm('cgo.contracts.sign');
            $c = contract_get(req_id());
            $v = validate($in, ['Signed1' => ['date', false]]);
            $signed = $v['Signed1'] ?? date('Y-m-d');
            if ($c['Status1'] !== 'Sent') {
                json_error("CONTRACT IS {$c['Status1']} // ONLY A CONTRACT SENT FOR SIGNATURE IS MARKED SIGNED", 409);
            }
            if ($signed > date('Y-m-d')) {
                json_error('SIGNED DATE CANNOT BE IN THE FUTURE', 422);
            }
            if ($c['ProStatus'] !== 'Accepted') {
                json_error('THE PROPOSAL IS NOT ACCEPTED YET // THE CLIENT SIGNS IN THE PORTAL, OR CLICK MARK ACCEPTED ON THE PROPOSAL', 409);
            }
            $files = ctr_files((int) $c['CTRid1']);
            if (!in_array('Contract', $files, true)) {
                json_error('UPLOAD THE SIGNED CONTRACT FIRST (FILES TAB, KIND CONTRACT)', 422);
            }
            if ((int) $c['Regulated1'] && !in_array('DPA', $files, true)) {
                json_error('REGULATED CLIENT // UPLOAD THE SIGNED DPA / HIPAA BAA FIRST (KIND DPA)', 422);
            }
            $out = db_tx(function () use ($c, $signed) {
                $ref = 'cgo_contracts_tb1:' . $c['CTRid1'];
                db_update('cgo_contracts_tb1', 'CTRid1', (int) $c['CTRid1'], ['Status1' => 'Signed', 'Signed1' => $signed]);
                close_reply((int) $c['PROid1'], 'Contract marked signed');
                audit('SIGN', $ref, ['Status1' => 'Sent'], ['Status1' => 'Signed', 'Signed1' => $signed]);
                $d = db_one('SELECT Stage1, Prob1 FROM cgo_deals_tb1 WHERE DEALid1 = ?', [$c['DEALid1']]);
                if ($d['Stage1'] !== 'Closed Won') {
                    $upd = ['Stage1' => 'Closed Won', 'Prob1' => 100, 'Closed1' => $signed];
                    db_update('cgo_deals_tb1', 'DEALid1', (int) $c['DEALid1'], $upd);
                    audit('STAGE', 'cgo_deals_tb1:' . $c['DEALid1'], $d, $upd + ['why' => 'Contract ' . $c['No1'] . ' signed']);
                }
                if (in_array($c['ClientStatus'], ['Prospect', 'Former'], true)) {
                    db_update('cgo_clients_tb1', 'CLIid1', (int) $c['CLIid1'], ['Status1' => 'Onboarding']);
                    audit('STATUS', 'cgo_clients_tb1:' . $c['CLIid1'], ['Status1' => $c['ClientStatus']], ['Status1' => 'Onboarding', 'why' => 'Contract ' . $c['No1'] . ' signed']);
                }
                if (one_person() && !$c['AcctUid1']) { // one-person mode: the same person also looks after the client
                    db_update('cgo_clients_tb1', 'CLIid1', (int) $c['CLIid1'], ['AcctUid1' => me_id()]);
                    audit('UPDATE', 'cgo_clients_tb1:' . $c['CLIid1'], ['AcctUid1' => null], ['AcctUid1' => me_id(), 'mode' => 'one-person']);
                }
                $pk = implode(', ', array_column(db_all("SELECT DISTINCT s.Code1 FROM cgo_prolines_tb1 l JOIN cgo_services_tb1 s ON s.SRVid1 = l.SRVid1 WHERE l.PROid1 = ? AND l.Qty1 > 0", [$c['PROid1']]), 'Code1'));
                $tid = task_create('ACTIVATION', 'cfo', $ref, "ACTIVATION // {$c['No1']} {$c['Company1']} ($pk)", null, 'CFO', add_business_days(date('Y-m-d H:i:s'), 5), null,
                    "Signed $signed. " . (no_setup_fee($c) ? 'No setup fee: monthly fee only, nothing to pay before work starts' : "Setup {$c['Setup1']}: " . (no_deposit($c) ? 'no deposit, over the first ' . setup_parts($c) . ' biweekly invoices' : '50% deposit ' . db_val('SELECT ROUND(CAST(? AS DECIMAL(18,2)) * CAST(? AS DECIMAL(5,2)) / 100, 2)', [$c['Setup1'], $c['DownPct1']]) . ' before activation')) . ". MRR {$c['MRR1']} from " . ($c['MonthlyStart1'] ?? '—') . '.');
                return ['TSKid1' => $tid];
            });
            json_out($out + ['message' => one_person() ? 'SIGNED // NEXT: CLICK START CLIENT' : 'SIGNED // DEAL CLOSED WON // ACTIVATION SENT TO THE CFO: AWAITING ' . (no_deposit($c) || no_setup_fee($c) ? '' : '50% DEPOSIT + ') . 'CFO AUTHORIZATION']);

        case 'cancel':
            require_perm('cgo.contracts.manage');
            $c = contract_get(req_id());
            $v = validate($in, ['Note1' => ['text', 500, true]]);
            if (!in_array($c['Status1'], ['Draft', 'Compliance Review', 'Sent'], true)) {
                json_error("CONTRACT IS {$c['Status1']} // A SIGNED CONTRACT IS ENDED, NOT CANCELLED", 409);
            }
            db_update('cgo_contracts_tb1', 'CTRid1', (int) $c['CTRid1'], ['Status1' => 'Cancelled']);
            audit('STATUS', 'cgo_contracts_tb1:' . $c['CTRid1'], ['Status1' => $c['Status1']], ['Status1' => 'Cancelled', 'why' => $v['Note1']]);
            json_out(['message' => 'CONTRACT CANCELLED']);

        case 'end':
            require_perm('cgo.contracts.sign');
            $c = contract_get(req_id());
            $v = validate($in, ['EndReason1' => ['enum', END_REASONS, true], 'End1' => ['date', false], 'Note1' => ['text', 1000, true]]);
            if ($c['Status1'] !== 'Signed') {
                json_error("CONTRACT IS {$c['Status1']} // ONLY A SIGNED CONTRACT IS ENDED", 409);
            }
            $end = $v['End1'] ?? date('Y-m-d');
            if ($end < $c['Start1']) {
                json_error('END DATE IS BEFORE THE START DATE', 422);
            }
            $out = db_tx(function () use ($c, $v, $end) {
                $upd = ['Status1' => 'Ended', 'EndReason1' => $v['EndReason1'], 'End1' => $end];
                db_update('cgo_contracts_tb1', 'CTRid1', (int) $c['CTRid1'], $upd);
                audit('STATUS', 'cgo_contracts_tb1:' . $c['CTRid1'], ['Status1' => 'Signed', 'End1' => $c['End1']], $upd + ['why' => $v['Note1']]);
                return ['revokeTask' => client_after_end((int) $c['CLIid1'])];
            });
            json_out($out + ['message' => 'CONTRACT ENDED (' . strtoupper($v['EndReason1']) . ')' . ($out['revokeTask'] ? ' // CLIENT NOW FORMER: ACCESS_REVOKE SENT TO THE CTO' : '')]);

        case 'renewal_deal':
            require_perm('cgo.pipeline.manage');
            $c = contract_get(req_id());
            if ($c['Status1'] !== 'Signed') {
                json_error("CONTRACT IS {$c['Status1']} // RENEWALS ARE FOR SIGNED CONTRACTS", 409);
            }
            if (db_val("SELECT 1 FROM cgo_deals_tb1 WHERE CLIid1 = ? AND Type1 = 'Renewal' AND Stage1 NOT IN ('Closed Won','Closed Lost')", [$c['CLIid1']])) {
                json_error('AN OPEN RENEWAL DEAL ALREADY EXISTS FOR THIS CLIENT', 409);
            }
            $owner = cgo_sees_all() ? (int) $c['OwnerUid1'] : me_id();
            $id = db_tx(function () use ($c, $owner) {
                $value = (string) db_val('SELECT ROUND(CAST(? AS DECIMAL(18,2)) * 12, 2)', [$c['MRR1']]);
                $intake = json_decode((string) db_val('SELECT Intake1 FROM cgo_deals_tb1 WHERE DEALid1 = ?', [$c['DEALid1']]), true) ?: [];
                $row = ['Uid1' => me_id(), 'CLIid1' => (int) $c['CLIid1'], 'PTRid1' => null, 'OwnerUid1' => $owner, 'Title1' => "{$c['Company1']} – Renewal of {$c['No1']}", 'Type1' => 'Renewal', 'Source1' => 'Other',
                    'Stage1' => 'Qualified', 'Value1' => $value, 'MRR1' => $c['MRR1'], 'Prob1' => stage_prob('Qualified'), 'Expected1' => $c['End1'] ? date('Y-m-d', strtotime($c['End1'] . ' -30 days')) : null,
                    'Intake1' => json_encode(array_intersect_key($intake, array_flip(['recommendedPackage', 'consents', 'businessProfile'])) + ['discovery' => "Renewal review of {$c['No1']} (" . ($c['End1'] ? "ends {$c['End1']}" : 'ongoing, no end date') . ').'], JSON_UNESCAPED_UNICODE)];
                $id = db_insert('cgo_deals_tb1', $row);
                audit('CREATE', "cgo_deals_tb1:$id", null, $row + ['renewalOf' => (int) $c['CTRid1']]);
                return $id;
            });
            json_out(['DEALid1' => $id, 'message' => 'RENEWAL DEAL CREATED (QUALIFIED: AN EXISTING CLIENT)']);
    }
} catch (Throwable $e) {
    fail_server($e);
}
