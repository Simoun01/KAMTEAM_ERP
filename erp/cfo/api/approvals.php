<?php
// CFO Finance Desk - 01 // APPROVALS: open tasks_tb1 rows with ToSys1 = 'cfo'.
//  CONTRACT_REVIEW: the CFO approves or rejects (never the person who sent it). A Compliance Officer's recommendation is optional.
//  DISCOUNT: discount %, totals and margin impact; the CFO decides.
//  TOOL_COST (KT-IT-002 sec 4): paid software / AI tool request from the CTO; the CFO decides.
//  ACTIVATION: the mandatory pre-work gate - AUTHORIZE only when all five checks pass; REJECT / HOLD need a reason and
//  send a follow-up to the Collection Officer. The COO cannot start a project until this task is Approved.
//  PAYROLL and FINAL_PAY are listed here and decided in 05 (they need the register / calculation file first).
// A decision is final; a correction is a new task. Nobody decides a task they created.
declare(strict_types=1);
const APP_SYSTEM = 'cfo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cfo.php';

$user = require_login();

const DECIDE_PERM = ['CONTRACT_REVIEW' => 'cfo.approvals.decide', 'DISCOUNT' => 'cfo.approvals.decide', 'ACTIVATION' => 'cfo.approvals.decide', 'TOOL_COST' => 'cfo.tools.approve'];

function task_notes(int $tid): array
{
    return db_all('SELECT n.NOTid1, n.Type1, n.Body1, n.NOTdate1, u.Unamefull1 AS Author, n.Uid1 FROM notes_tb1 n JOIN users_tb1 u ON u.Uid1 = n.Uid1 WHERE n.Ref1 = ? ORDER BY n.NOTid1', ["tasks_tb1:$tid"]);
}

/** Compliance checklist for a contract review (Client Onboarding & Contracts clause 3, Order Form). */
function compliance(array $c): array
{
    $lines = db_all("SELECT l.PLIid1, l.Description1, l.Qty1, l.Rate1, l.Amount1, l.Billing1, s.Code1 AS SrvCode, l.PkgName1, COALESCE(l.PkgName1, s.Name1) AS SrvName, s.Setup1 AS ListSetup, s.Monthly1 AS ListMonthly
                       FROM cgo_prolines_tb1 l LEFT JOIN cgo_services_tb1 s ON s.SRVid1 = l.SRVid1 WHERE l.PROid1 = ? AND l.Qty1 > 0 ORDER BY l.PLIid1", [$c['PROid1']]);
    $mismatch = [];
    $custom = '';
    foreach ($lines as &$l) {
        if ($l['PkgName1'] !== null) { // priced for this client: there is no list price to compare
            $l['ListSetup'] = $l['ListMonthly'] = null;
            $custom = " · custom package \"{$l['PkgName1']}\" at the price agreed with this client";
        }
        $list = $l['Billing1'] === 'Setup' ? $l['ListSetup'] : ($l['Billing1'] === 'Monthly' ? $l['ListMonthly'] : null);
        $l['matches'] = $list === null ? null : dcmp((string) $l['Rate1'], (string) $list) === 0;
        if ($l['matches'] === false) {
            $mismatch[] = "{$l['SrvCode']} {$l['Billing1']} {$l['Rate1']} vs list $list";
        }
    }
    unset($l);
    $disc = (string) db_val('SELECT DiscountPct1 FROM cgo_proposals_tb1 WHERE PROid1 = ?', [$c['PROid1']]);
    $o = $c['order'];
    $has = fn ($k) => trim((string) ($o[$k] ?? '')) !== '';
    $dp = pct_setting('cfo.downpayment_pct', '50');
    $none = no_deposit($c); // agreed on the proposal: the setup fee is on the first biweekly invoices
    $gap = $none ? (plan_gap($c) ?? ($c['Frequency1'] !== BIWEEKLY ? 'Billing must be Biweekly' : null)) : null;
    $items = [
        ['label' => 'Fees match the official packages (or an approved discount)', 'ok' => !$mismatch, 'detail' => $mismatch ? implode('; ', $mismatch) : ('All catalog package rates at list price' . $custom . (dcmp($disc, '0') > 0 ? " · discount $disc% on setup" : ''))],
        no_setup_fee($c) ? ['label' => 'Monthly fee only: no setup fee and no deposit', 'ok' => true, 'detail' => "Monthly fee {$c['MRR1']} · {$c['Frequency1']}"]
        : ($none ? ['label' => 'No setup deposit: the setup fee is on the first biweekly invoices', 'ok' => !$gap, 'detail' => $gap ?? "Setup {$c['Setup1']} over " . setup_parts($c) . ' biweekly invoice(s)']
            : ['label' => "$dp% setup deposit (DownPct1) and the deposit amount", 'ok' => dcmp((string) $c['DownPct1'], $dp) === 0, 'detail' => "DownPct1 {$c['DownPct1']}% · deposit " . deposit_of($c) . ' · marketing allocation ' . pct_setting('cfo.marketing_allocation_pct', '10') . '% of the deposit']),
        ['label' => $none ? 'First biweekly invoice (BalanceDue1)' : 'Balance due date (BalanceDue1)', 'ok' => dcmp((string) $c['Setup1'], '0') === 0 || (bool) $c['BalanceDue1'], 'detail' => $c['BalanceDue1'] ?: 'missing'],
        ['label' => 'Monthly start date (MonthlyStart1)', 'ok' => dcmp((string) $c['MRR1'], '0') === 0 || (bool) $c['MonthlyStart1'], 'detail' => $c['MonthlyStart1'] ?: 'missing'],
        ['label' => 'Payment terms (Terms1 days)', 'ok' => (int) $c['Terms1'] > 0, 'detail' => $c['Terms1'] . ' days'],
        ['label' => 'Renewal', 'ok' => $has('renewal'), 'detail' => ($o['renewal'] ?? 'missing') . ' · auto-renew ' . ($c['AutoRenew1'] ? 'yes' : 'no') . ', notice ' . $c['NoticeDays1'] . ' days'],
        ['label' => 'Cancellation', 'ok' => $has('cancellation'), 'detail' => $o['cancellation'] ?? 'missing'],
        ['label' => 'Governing law and venue', 'ok' => $has('law'), 'detail' => $o['law'] ?? 'missing'],
        ['label' => 'Third-party costs billed only as the order form says', 'ok' => $has('thirdPartyCosts'), 'detail' => $o['thirdPartyCosts'] ?? 'missing'],
        ['label' => 'No-guarantee clause (Policy 47)', 'ok' => !empty($o['noGuarantee']), 'detail' => !empty($o['noGuarantee']) ? 'present' : 'missing'],
    ];
    $missing = [];
    foreach (ORDER_KEYS as $k => $label) {
        if (!$has($k)) {
            $missing[] = $label;
        }
    }
    $items[] = ['label' => 'Order form complete', 'ok' => !$missing, 'detail' => $missing ? 'Missing: ' . implode(', ', $missing) : 'All 14 items present'];
    return ['lines' => $lines, 'items' => $items, 'files' => db_all('SELECT FILid1, Kind1, Name1, Class1, FILdate1 FROM files_tb1 WHERE Ref1 = ? ORDER BY FILid1', ['cgo_contracts_tb1:' . $c['CTRid1']])];
}

/** Discount request: totals and the effect on gross margin (latest published gross margin as the cost basis). */
function discount_view(int $proId): array
{
    $p = db_one('SELECT p.*, d.Title1 AS DealTitle, c.Company1, c.CLIid1, u.Unamefull1 AS OwnerName FROM cgo_proposals_tb1 p JOIN cgo_deals_tb1 d ON d.DEALid1 = p.DEALid1
                   JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 JOIN users_tb1 u ON u.Uid1 = d.OwnerUid1 WHERE p.PROid1 = ?', [$proId]) ?? json_error('PROPOSAL NOT FOUND', 404);
    $p['lines'] = db_all('SELECT l.Description1, l.Qty1, l.Rate1, l.Amount1, l.Billing1, s.Code1 AS SrvCode FROM cgo_prolines_tb1 l LEFT JOIN cgo_services_tb1 s ON s.SRVid1 = l.SRVid1 WHERE l.PROid1 = ? AND l.Qty1 > 0', [$proId]);
    $setup = dsql("SELECT COALESCE(SUM(Amount1), 0) FROM cgo_prolines_tb1 WHERE PROid1 = ? AND Billing1 = 'Setup' AND Qty1 > 0", [$proId]);
    $gm = (string) (db_val('SELECT GrossMarginPct1 FROM cfo_tb1 ORDER BY Period1 DESC, CFOid1 DESC LIMIT 1') ?? '0');
    $discAmt = dpct($setup, (string) $p['DiscountPct1']);
    $cost = dsub($setup, dpct($setup, $gm));                 // setup cost at the current gross margin
    $after = dsub($setup, $discAmt);
    $gmAfter = dcmp($after, '0') > 0 ? d2('(CAST(? AS DECIMAL(18,2)) - CAST(? AS DECIMAL(18,2))) / CAST(? AS DECIMAL(18,2)) * 100', [$after, $cost, $after]) : '0.00';
    $p['impact'] = ['setup' => $setup, 'discountPct' => $p['DiscountPct1'], 'discountAmount' => $discAmt, 'setupAfter' => $after, 'grossMarginPct' => $gm, 'grossMarginAfterPct' => $gmAfter,
        'grossProfitLost' => $discAmt, 'threshold' => (string) setting('cgo.discount_approval_pct', '15'), 'deposit' => empty($p['SetupParts1']) ? dpct($after, pct_setting('cfo.downpayment_pct', '50')) : '0.00'];
    return $p;
}

try {
    $a = action(['list', 'get'], ['recommend', 'decide', 'start_now', 'hold']);
    $in = input();

    switch ($a) {
        case 'list':
            require_perm('cfo.approvals.view');
            $p = list_paging(['due' => 't.Due1', 'type' => 't.Type1', 'created' => 't.TSKdate1', 'status' => 't.Status1'], '(t.Due1 IS NULL), t.Due1, t.TSKid1');
            $types = "'" . implode("','", CFO_TASK_TYPES) . "'";
            $w = ["t.ToSys1 = 'cfo'", "t.Type1 IN ($types)"];
            $params = [];
            $st = (string) q('Status1', 'open');
            if ($st === 'open') {
                $w[] = "t.Status1 = 'Open'";
            } elseif ($st === 'decided') {
                $w[] = "t.Status1 <> 'Open'";
            } elseif (in_array($st, TASK_STATUSES, true)) {
                $w[] = 't.Status1 = ?';
                $params[] = $st;
            }
            if (in_array(q('Type1'), CFO_TASK_TYPES, true)) {
                $w[] = 't.Type1 = ?';
                $params[] = q('Type1');
            }
            if ($qq = trim((string) q('q', ''))) {
                $w[] = 't.Title1 LIKE ?';
                $params[] = "%$qq%";
            }
            $res = paged("t.*, u.Unamefull1 AS FromName, a.Unamefull1 AS AssignName, d.Unamefull1 AS DoneName, (t.Status1 = 'Open' AND t.Due1 < NOW()) AS overdue",
                'FROM tasks_tb1 t JOIN users_tb1 u ON u.Uid1 = t.Uid1 LEFT JOIN users_tb1 a ON a.Uid1 = t.AssignUid1 LEFT JOIN users_tb1 d ON d.Uid1 = t.DoneUid1 WHERE ' . implode(' AND ', $w), $params, $p);
            foreach ($res['rows'] as &$r) {
                if ($r['Type1'] === 'ACTIVATION' && $r['Status1'] === 'Open') {
                    $r['gate'] = array_map(fn ($c) => $c['ok'], activation_checks(ref_id($r['Ref1']))['checks']);
                }
                $r['recommended'] = $r['Type1'] === 'CONTRACT_REVIEW' ? db_val("SELECT Body1 FROM notes_tb1 WHERE Ref1 = ? AND Type1 = 'Review' AND Body1 LIKE 'RECOMMEND%' ORDER BY NOTid1 DESC LIMIT 1", ['tasks_tb1:' . $r['TSKid1']]) : null;
            }
            unset($r);
            $res['counts'] = db_all("SELECT Type1, COUNT(*) AS n, SUM(Due1 < NOW()) AS overdue FROM tasks_tb1 WHERE ToSys1 = 'cfo' AND Status1 = 'Open' AND Type1 IN ($types) GROUP BY Type1");
            json_out($res);

        case 'get':
            require_perm('cfo.approvals.view');
            $t = cfo_task(req_id());
            if (!in_array($t['Type1'], CFO_TASK_TYPES, true)) {
                json_error('NOT AN APPROVAL', 404);
            }
            $t['FromName'] = db_val('SELECT Unamefull1 FROM users_tb1 WHERE Uid1 = ?', [$t['Uid1']]);
            $t['DoneName'] = $t['DoneUid1'] ? db_val('SELECT Unamefull1 FROM users_tb1 WHERE Uid1 = ?', [$t['DoneUid1']]) : null;
            $t['notes'] = task_notes((int) $t['TSKid1']);
            $perm = DECIDE_PERM[$t['Type1']] ?? null;
            $t['canDecide'] = $perm && can($perm) && $t['Status1'] === 'Open' && ((int) $t['Uid1'] !== me_id() || one_person_task($t));
            $t['samePerson'] = $t['canDecide'] && (int) $t['Uid1'] === me_id();
            $t['canRecommend'] = $t['Type1'] === 'CONTRACT_REVIEW' && can('cfo.contracts.review') && $t['Status1'] === 'Open';
            $t['decideIn'] = in_array($t['Type1'], ['PAYROLL', 'FINAL_PAY'], true) ? 'expenses' : null;
            $id = ref_id($t['Ref1']);
            switch ($t['Type1']) {
                case 'CONTRACT_REVIEW':
                    $c = contract_get($id);
                    $t['contract'] = $c;
                    $t['compliance'] = compliance($c);
                    $t['recommendation'] = db_one("SELECT n.Body1, n.NOTdate1, n.Uid1, u.Unamefull1 AS Author FROM notes_tb1 n JOIN users_tb1 u ON u.Uid1 = n.Uid1 WHERE n.Ref1 = ? AND n.Type1 = 'Review' AND n.Body1 LIKE 'RECOMMEND%' ORDER BY n.NOTid1 DESC LIMIT 1", ['tasks_tb1:' . $t['TSKid1']]);
                    break;
                case 'DISCOUNT':
                    $t['proposal'] = discount_view($id);
                    break;
                case 'TOOL_COST':
                    // never the vault columns (Login1 / Secret1)
                    $t['system'] = db_one('SELECT s.SYSid1, s.Name1, s.Category1, s.Purpose1, s.Plan1, s.DataClass1, s.PersonalData1, s.Location1, s.Status1, s.Renewal1, u.Unamefull1 AS OwnerName
                                             FROM cto_systems_tb1 s LEFT JOIN users_tb1 u ON u.Uid1 = s.OwnerUid1 WHERE s.SYSid1 = ?', [$id]);
                    $t['toolSpend'] = db_all("SELECT Period1, Category1, SUM(Amount1) AS Amount1 FROM cfo_expenses_tb1 WHERE Category1 IN ('Tools & Software', 'Cloud & AI') AND Date1 >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH) GROUP BY Period1, Category1 ORDER BY Period1");
                    break;
                case 'ACTIVATION':
                    $t['gate'] = activation_checks($id);
                    break;
            }
            if (isset($t['contract']) || isset($t['gate'])) {
                $c = $t['contract'] ?? $t['gate']['contract'];
                $t['aiLimit'] = $c['AiLimit1'];
            }
            json_out($t);

        case 'recommend':
            require_perm('cfo.contracts.review');
            $t = cfo_task(req_id());
            if ($t['Type1'] !== 'CONTRACT_REVIEW') {
                json_error('ONLY CONTRACT REVIEWS TAKE A COMPLIANCE RECOMMENDATION', 422);
            }
            if ($t['Status1'] !== 'Open') {
                json_error('REVIEW ALREADY ' . strtoupper($t['Status1']), 409);
            }
            $v = validate($in, ['Recommendation1' => ['enum', ['Approve', 'Reject'], true], 'Note1' => ['text', 3000, true]]);
            $body = 'RECOMMEND ' . strtoupper($v['Recommendation1']) . ' // ' . $v['Note1'];
            $nid = db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => 'tasks_tb1:' . $t['TSKid1'], 'Type1' => 'Review', 'Body1' => $body]);
            audit('RECOMMEND', 'tasks_tb1:' . $t['TSKid1'], null, ['NOTid1' => $nid, 'Recommendation1' => $v['Recommendation1']]);
            json_out(['NOTid1' => $nid, 'message' => 'RECOMMENDATION RECORDED // THE CFO DECIDES']);

        case 'decide':
            $t = cfo_task(req_id());
            $perm = DECIDE_PERM[$t['Type1']] ?? null;
            if (!$perm) {
                json_error($t['Type1'] . ' IS DECIDED IN 05 // EXPENSES, PAYROLL & PAYABLES', 422);
            }
            require_perm($perm);
            if ($t['Status1'] !== 'Open') {
                json_error('TASK ALREADY ' . strtoupper($t['Status1']) . ' // A DECISION IS FINAL; A CORRECTION IS A NEW TASK', 409);
            }
            if ((int) $t['Uid1'] === me_id() && !one_person_task($t)) {
                json_error('NO SELF-APPROVAL // YOU CREATED THIS REQUEST', 403);
            }
            $v = validate($in, ['Decision1' => ['enum', ['Approved', 'Rejected'], true], 'Note1' => ['text', 3000, false]]);
            if ($v['Decision1'] === 'Rejected' && empty($v['Note1'])) {
                json_error('A REJECTION NEEDS A REASON', 422);
            }
            $note = same_person_note($t, $v['Note1'] ?? '');
            if ($t['Type1'] === 'CONTRACT_REVIEW' && $v['Decision1'] === 'Approved') {
                $rec = db_one("SELECT Uid1, Body1 FROM notes_tb1 WHERE Ref1 = ? AND Type1 = 'Review' AND Body1 LIKE 'RECOMMEND%' ORDER BY NOTid1 DESC LIMIT 1", ['tasks_tb1:' . $t['TSKid1']]);
                if ($rec && (int) $rec['Uid1'] === me_id() && !one_person()) {
                    json_error('THE REVIEWER AND THE APPROVER MUST BE DIFFERENT PEOPLE', 403);
                }
            }
            $out = db_tx(function () use ($t, $v, $note) {
                if ($t['Type1'] === 'ACTIVATION' && $v['Decision1'] === 'Approved') {
                    $g = activation_checks(ref_id($t['Ref1']));
                    if (!$g['allOk']) {
                        $fail = array_values(array_filter($g['checks'], fn ($c) => !$c['ok']));
                        json_error('ACTIVATION BLOCKED // ' . strtoupper(substr($fail[0]['label'], 0, 60)) . ' FAILS', 409);
                    }
                    $note = trim(!empty($g['noDeposit']) ? 'ACTIVATION AUTHORIZED: contract and payment plan PASS (no setup deposit on this contract). ' . $note
                        : 'ACTIVATION AUTHORIZED: all 5 checks PASS (contract, deposit invoice ' . $g['deposit']['No1'] . ', payment, allocation, ledger). ' . $note);
                }
                $r = task_set_status((int) $t['TSKid1'], $v['Decision1'], ($v['Decision1'] === 'Approved' ? 'APPROVED BY THE CFO' : 'REJECTED BY THE CFO') . ($note !== '' ? ": $note" : ''));
                if ($t['Type1'] === 'ACTIVATION' && $v['Decision1'] === 'Rejected') {
                    task_create('ISSUE', 'cfo', $t['Ref1'], 'ACTIVATION REJECTED // follow up: ' . mb_substr($t['Title1'], 0, 140), null, 'Collection Officer', add_business_days(date('Y-m-d'), 2), 1, $note);
                }
                return $r;
            });
            json_out(['Status1' => $out['Status1'], 'message' => $t['Type1'] . ' ' . strtoupper($v['Decision1'])]);

        case 'start_now':
            // Written exception to "deposit first": work starts after signing, the deposit is due by a date.
            require_perm('cfo.approvals.decide');
            $v = validate($in, ['CTRid1' => ['int', 1, null, true], 'PayBy1' => ['date', false], 'Note1' => ['text', 500, false]]);
            $c = contract_get((int) $v['CTRid1']);
            if (empty($v['Note1']) && !no_deposit($c) && !no_setup_fee($c)) {
                json_error('GIVE THE REASON TO START BEFORE PAYMENT', 422);
            }
            $v['Note1'] = (string) ($v['Note1'] ?? '');
            $ref = 'cgo_contracts_tb1:' . $c['CTRid1'];
            $t = task_latest('ACTIVATION', $ref);
            if ($c['Status1'] !== 'Signed' || !$t) {
                json_error("CONTRACT IS {$c['Status1']} // ONLY A SIGNED CONTRACT STARTS", 409);
            }
            if ($t['Status1'] !== 'Open') {
                json_error('ACTIVATION ALREADY ' . strtoupper($t['Status1']), 409);
            }
            if ((int) $t['Uid1'] === me_id() && !one_person_task($t)) {
                json_error('NO SELF-APPROVAL // YOU MARKED THIS CONTRACT SIGNED, SOMEONE ELSE STARTS IT', 403);
            }
            $g = activation_checks((int) $c['CTRid1']);
            if (!$g['checks'][0]['ok']) {
                json_error('THE CONTRACT REVIEW MUST BE APPROVED AND THE SIGNED CONTRACT UPLOADED FIRST', 409);
            }
            if ((no_deposit($c) || no_setup_fee($c)) && !$g['allOk']) {
                json_error('CHECK THE PAYMENT PLAN OF THIS CONTRACT // ' . strtoupper($g['checks'][1]['detail']), 409);
            }
            $v['Note1'] = same_person_note($t, $v['Note1']);
            $payBy = $v['PayBy1'] ?? date('Y-m-d', strtotime('+' . bill_later_days() . ' days'));
            if ($payBy < date('Y-m-d') || $payBy > date('Y-m-d', strtotime('+' . BILL_LATER_MAX_DAYS . ' days'))) {
                json_error('PAY-BY DATE MUST BE FROM TODAY UP TO ' . BILL_LATER_MAX_DAYS . ' DAYS AHEAD', 422);
            }
            db_tx(function () use ($t, $c, $ref, $g, $payBy, $v) {
                if ($g['allOk']) { // deposit already verified: an ordinary authorization
                    task_set_status((int) $t['TSKid1'], 'Approved', trim('ACTIVATION AUTHORIZED: ' . (!empty($g['noSetup']) ? 'monthly fee only, no setup fee, all checks PASS. ' : (!empty($g['noDeposit']) ? 'no setup deposit on this contract, all checks PASS. ' : 'all 5 checks PASS. ')) . $v['Note1']));
                    return;
                }
                db_update('tasks_tb1', 'TSKid1', (int) $t['TSKid1'], ['Due1' => "$payBy 18:00:00"]);
                task_set_status((int) $t['TSKid1'], 'Approved', BILL_LATER_MARK . " // DEPOSIT {$g['required']} DUE BY $payBy. REASON: " . $v['Note1']);
                audit('EXCEPTION', $ref, ['Due1' => $t['Due1']], ['billLater' => true, 'payBy' => $payBy, 'deposit' => $g['required'], 'reason' => $v['Note1']]);
                if (!$g['deposit'] || $g['deposit']['Status1'] !== 'Paid') {
                    task_create('COLLECTION', 'cfo', $ref, "DEPOSIT DUE BY $payBy // {$c['No1']} {$c['Company1']} (work already started)", (int) $t['Uid1'], null, "$payBy 18:00:00", null,
                        "Work started before the deposit was paid. Draft the deposit invoice ({$g['required']}) if it is not drafted yet, have it approved, send it, and collect it by $payBy. This task closes itself when the deposit is paid in full.");
                }
            });
            json_out(['PayBy1' => $g['allOk'] ? null : $payBy, 'message' => $g['allOk'] ? (!empty($g['noSetup']) ? 'ACTIVATION AUTHORIZED // MONTHLY FEE ONLY, NO SETUP FEE' : (!empty($g['noDeposit']) ? 'ACTIVATION AUTHORIZED // NO SETUP DEPOSIT ON THIS CONTRACT' : 'DEPOSIT ALREADY VERIFIED // ACTIVATION AUTHORIZED')) : "STARTED // DEPOSIT {$g['required']} DUE BY $payBy"]);

        case 'hold':
            require_perm('cfo.approvals.decide');
            $t = cfo_task(req_id());
            if ($t['Type1'] !== 'ACTIVATION') {
                json_error('HOLD APPLIES TO ACTIVATION ONLY', 422);
            }
            if ($t['Status1'] !== 'Open') {
                json_error('TASK ALREADY ' . strtoupper($t['Status1']), 409);
            }
            $reason = validate($in, ['Note1' => ['text', 2000, true]])['Note1'];
            $id = db_tx(function () use ($t, $reason) {
                $nid = db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => 'tasks_tb1:' . $t['TSKid1'], 'Type1' => 'Blocker', 'Body1' => "HOLD // $reason"]);
                audit('HOLD', 'tasks_tb1:' . $t['TSKid1'], null, ['NOTid1' => $nid, 'reason' => $reason]);
                if (!db_val("SELECT 1 FROM tasks_tb1 WHERE Type1 = 'ISSUE' AND ToSys1 = 'cfo' AND Ref1 = ? AND Status1 = 'Open' LIMIT 1", [$t['Ref1']])) {
                    return task_create('ISSUE', 'cfo', $t['Ref1'], 'ACTIVATION ON HOLD // follow up: ' . mb_substr($t['Title1'], 0, 140), null, 'Collection Officer', add_business_days(date('Y-m-d'), 1), 1, $reason);
                }
                return null;
            });
            json_out(['TSKid1' => $id, 'message' => 'ON HOLD // THE COLLECTION OFFICER FOLLOWS UP']);
    }
} catch (Throwable $e) {
    fail_server($e);
}
