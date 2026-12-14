<?php
// COO Delivery Ops - 03 // QA (QA Reviewer Manual sec 01-03, 06-17).
//  * Reviewer independence: never the producer or someone who logged hours on the task, unless a QA_EXCEPTION is Approved.
//  * Intake: anything missing (scope, owner, version, deadline, evidence) means HOLD: the task stays For Review.
//  * Review form = universal + package checklist (settings qa.checklist.*); each check PASS / FAIL / N/A (reason) / HOLD / RETEST.
//    Any FAIL or RETEST -> Fail; otherwise any HOLD -> Hold; no numeric pass score.
//  * Technical work: the Software QA Engineer records the four tests; all Pass (or N/A with a reason) before a Pass.
//  * Defects: Critical = Hold + escalate (security -> SECURITY task to the CTO; otherwise ISSUE L3 to the COO);
//    Major = correct + retest; Minor = correct or Waived (PM or above, documented); Observation = never blocks.
//    Producers set Fixed; only QA sets Verified or Reopened.
//  * QA clearance is NOT client acceptance and NOT financial authorization.
declare(strict_types=1);
const APP_SYSTEM = 'coo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_coo.php';

$user = require_login();

function defect_get(int $id): array
{
    $f = db_one('SELECT f.*, q.DLVid1, q.Round1, q.ReviewerUid1 FROM coo_defects_tb1 f JOIN coo_qa_tb1 q ON q.QAid1 = f.QAid1 WHERE f.DEFid1 = ?', [$id]) ?? json_error('DEFECT NOT FOUND', 404);
    $f['task'] = dlv_get((int) $f['DLVid1']);
    return $f;
}

/** Open (blocking) defects of a task: Critical / Major / Minor not Verified or Waived. Observations never block. */
function blocking_defects(int $dlvId): int
{
    return (int) db_val("SELECT COUNT(*) FROM coo_defects_tb1 f JOIN coo_qa_tb1 q ON q.QAid1 = f.QAid1
                          WHERE q.DLVid1 = ? AND f.Severity1 <> 'Observation' AND f.Status1 IN ('Open', 'Fixed', 'Reopened')", [$dlvId]);
}

function add_defect(array $q, array $d, array $v): int
{
    $row = ['Uid1' => me_id(), 'QAid1' => (int) $q['QAid1'], 'Severity1' => $v['Severity1'], 'Title1' => $v['Title1'], 'Expected1' => $v['Expected1'] ?? null, 'Actual1' => $v['Actual1'] ?? null,
        'Description1' => $v['Description1'] ?? null, 'Version1' => $v['Version1'] ?? ($q['Version1'] ?? $d['Version1']), 'AssignUid1' => (int) ($v['AssignUid1'] ?? $d['ProducerUid1']),
        'Due1' => $v['Due1'] ?? add_business_days(date('Y-m-d'), $v['Severity1'] === 'Critical' ? 1 : 3, '18:00:00'), 'Security1' => (int) ($v['Security1'] ?? 0), 'Status1' => 'Open'];
    $row['Due1'] = substr((string) $row['Due1'], 0, 10);
    $id = db_insert('coo_defects_tb1', $row);
    audit('CREATE', "coo_defects_tb1:$id", null, $row);
    if ($row['Severity1'] === 'Critical') {
        $p = $d['project'];
        if ($row['Security1']) {
            // Security never climbs the ladder: straight to the CTO.
            task_create('SECURITY', 'cto', "coo_defects_tb1:$id", mb_substr("SECURITY DEFECT // {$p['Code1']} T-{$d['DLVid1']}: {$row['Title1']}", 0, 200), null, 'CTO', date('Y-m-d H:i:s', time() + 3600), null,
                json_encode(['what' => 'Critical security defect found in QA: ' . $row['Title1'], 'personalData' => 'Unknown', 'reportedFrom' => 'coo', 'task' => 'T-' . $d['DLVid1']], JSON_UNESCAPED_UNICODE));
        } else {
            task_create('ISSUE', 'coo', "coo_defects_tb1:$id", mb_substr("CRITICAL DEFECT // {$p['Code1']} T-{$d['DLVid1']}: {$row['Title1']}", 0, 200), null, 'COO', add_business_days(date('Y-m-d'), 1), 3,
                'Critical defect: hold + escalate immediately (QA Manual sec 03). Department head decides the corrective action.');
        }
        if ($q['Result1'] === null) {
            db_update('coo_qa_tb1', 'QAid1', (int) $q['QAid1'], ['Result1' => 'Hold']);
            audit('HOLD', 'coo_qa_tb1:' . $q['QAid1'], ['Result1' => null], ['Result1' => 'Hold', 'why' => 'Critical defect']);
        }
    }
    return $id;
}

const DEFECT_RULES = [
    'Severity1'    => ['enum', SEVERITIES, true],
    'Title1'       => ['text', 200, true],
    'Expected1'    => ['text', 2000, false],
    'Actual1'      => ['text', 2000, false],
    'Description1' => ['text', 4000, false],
    'Version1'     => ['str', 20, false],
    'AssignUid1'   => ['int', 1, null, false],
    'Due1'         => ['date', false],
    'Security1'    => ['bool'],
];

try {
    $a = action(['queue', 'get', 'defects', 'report', 'exceptions'], ['assign', 'hold', 'review', 'defect_add', 'defect_fix', 'defect_verify', 'defect_reopen', 'defect_waive', 'exception_request', 'exception_decide']);
    $in = input();

    switch ($a) {
        case 'queue':
            require_any(['coo.qa.review', 'coo.qa.assign', 'coo.qa.verify', 'coo.projects.view']);
            [$sw, $sp] = prj_scope('p');
            $rows = db_all("SELECT d.DLVid1, d.PRJid1, d.Title1, d.Workstream1, d.Version1, d.Submitted1, d.Due1, d.Status1, d.ClientReq1, d.Technical1, d.ProducerUid1, d.Url1,
                                   p.Code1 AS Project, p.Package1, v.Company1, c.AiLimit1, u.Unamefull1 AS ProducerName,
                                   TIMESTAMPDIFF(HOUR, d.Submitted1, NOW()) AS waitingHrs
                              FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1
                              JOIN cgo_clients_tb1 c ON c.CLIid1 = v.CLIid1 JOIN users_tb1 u ON u.Uid1 = d.ProducerUid1
                             WHERE d.Status1 = 'For Review' AND ($sw OR EXISTS (SELECT 1 FROM coo_qa_tb1 q WHERE q.DLVid1 = d.DLVid1 AND q.ReviewerUid1 = ?))
                             ORDER BY d.Submitted1", [...$sp, me_id()]);
            foreach ($rows as &$r) {
                $q = last_qa((int) $r['DLVid1']);
                $r['step'] = review_step($r, $q);
                $r['round'] = $q ? ['QAid1' => $q['QAid1'], 'Round1' => $q['Round1'], 'Result1' => $q['Result1'], 'ReviewerUid1' => $q['ReviewerUid1'], 'Reviewer' => $q['ReviewerName']] : null;
                $r['mine'] = $q && (int) $q['ReviewerUid1'] === me_id() && in_array($q['Result1'], [null, 'Hold'], true);
                $r['security'] = security_block((int) $r['DLVid1']);
            }
            unset($r);
            if (q('mine')) {
                $rows = array_values(array_filter($rows, fn ($r) => $r['mine']));
            }
            if ($st = q('step')) {
                $rows = array_values(array_filter($rows, fn ($r) => $r['step'] === $st));
            }
            json_out($rows);

        case 'get':
            require_any(['coo.qa.review', 'coo.qa.assign', 'coo.qa.verify', 'coo.projects.view']);
            $d = dlv_get(req_id());
            $d['rounds'] = db_all('SELECT q.*, r.Unamefull1 AS ReviewerName, a.Unamefull1 AS AssignedBy FROM coo_qa_tb1 q JOIN users_tb1 r ON r.Uid1 = q.ReviewerUid1 JOIN users_tb1 a ON a.Uid1 = q.Uid1
                                    WHERE q.DLVid1 = ? ORDER BY q.Round1', [$d['DLVid1']]);
            $d['defects'] = db_all('SELECT f.*, q.Round1, a.Unamefull1 AS AssignName, v.Unamefull1 AS VerifiedBy FROM coo_defects_tb1 f JOIN coo_qa_tb1 q ON q.QAid1 = f.QAid1
                                     JOIN users_tb1 a ON a.Uid1 = f.AssignUid1 LEFT JOIN users_tb1 v ON v.Uid1 = f.VerifyUid1 WHERE q.DLVid1 = ? ORDER BY f.DEFid1', [$d['DLVid1']]);
            $d['checklist'] = qa_checklist($d['project']['Package1']);
            $d['intake'] = [
                ['label' => 'Task ID', 'ok' => true, 'detail' => 'T-' . $d['DLVid1']],
                ['label' => 'Approved scope (Scope1)', 'ok' => trim((string) $d['Scope1']) !== ''],
                ['label' => 'Acceptance criteria', 'ok' => trim((string) $d['Criteria1']) !== ''],
                ['label' => 'Owner (producer)', 'ok' => true, 'detail' => $d['ProducerName']],
                ['label' => 'Version', 'ok' => trim((string) $d['Version1']) !== '', 'detail' => $d['Version1']],
                ['label' => 'Deadline', 'ok' => !empty($d['Due1']), 'detail' => $d['Due1']],
                ['label' => 'Evidence (link or Evidence file)', 'ok' => trim((string) $d['Url1']) !== '' || (bool) db_val("SELECT 1 FROM files_tb1 WHERE Ref1 = ? AND Kind1 = 'Evidence' LIMIT 1", ['coo_deliverables_tb1:' . $d['DLVid1']])],
            ];
            $q = last_qa((int) $d['DLVid1']);
            $d['step'] = review_step($d, $q);
            $d['security'] = security_block((int) $d['DLVid1']);
            $d['blocking'] = blocking_defects((int) $d['DLVid1']);
            $d['exception'] = task_latest('QA_EXCEPTION', 'coo_deliverables_tb1:' . $d['DLVid1']);
            $d['canReview'] = $q && (int) $q['ReviewerUid1'] === me_id() && in_array($q['Result1'], [null, 'Hold'], true) && can('coo.qa.review');
            $d['canTest'] = can('coo.qa.test');
            $d['note'] = NOT_CLIENT_ACCEPTANCE;
            json_out($d);

        case 'assign':
            require_perm('coo.qa.assign');
            $d = dlv_get(req_id());
            if ($d['Status1'] !== 'For Review') {
                json_error("TASK IS {$d['Status1']} // ONLY A TASK IN FOR REVIEW GETS A REVIEWER", 409);
            }
            $rid = validate($in, ['ReviewerUid1' => ['int', 1, null, true]])['ReviewerUid1'];
            $perms = json_decode((string) db_val("SELECT Upermission1 FROM users_tb1 WHERE Uid1 = ? AND Ustats1 = 'Active'", [$rid]), true) ?: [];
            if (!in_array('coo.qa.review', $perms, true)) {
                json_error('THE REVIEWER NEEDS coo.qa.review (QA OFFICER OR SOFTWARE QA ENGINEER)', 422);
            }
            if ((int) $d['Technical1'] && !in_array('coo.qa.test', $perms, true)) {
                json_error('TECHNICAL WORK IS REVIEWED BY A SOFTWARE QA ENGINEER (coo.qa.test)', 422);
            }
            if ($why = reviewer_conflict($d, $rid)) {
                json_error($why, 409);
            }
            $q = last_qa((int) $d['DLVid1']);
            if ($q && $q['Result1'] === 'Pass') {
                json_error('QA ALREADY PASSED THIS VERSION // IT IS IN CLIENT REVIEW', 409);
            }
            if ($q && in_array($q['Result1'], [null, 'Hold'], true)) {
                db_update('coo_qa_tb1', 'QAid1', (int) $q['QAid1'], ['ReviewerUid1' => $rid]);
                audit('REASSIGN', 'coo_qa_tb1:' . $q['QAid1'], ['ReviewerUid1' => $q['ReviewerUid1']], ['ReviewerUid1' => $rid]);
                json_out(['QAid1' => (int) $q['QAid1'], 'message' => 'REVIEWER CHANGED ON ROUND ' . $q['Round1']]);
            }
            $row = ['Uid1' => me_id(), 'DLVid1' => (int) $d['DLVid1'], 'Round1' => $q ? (int) $q['Round1'] + 1 : 1, 'ReviewerUid1' => $rid, 'Version1' => $d['Version1']];
            $id = db_insert('coo_qa_tb1', $row);
            audit('CREATE', "coo_qa_tb1:$id", null, $row);
            json_out(['QAid1' => $id, 'message' => 'REVIEWER ASSIGNED // ROUND ' . $row['Round1']]);

        case 'hold':
            require_perm('coo.qa.review');
            $d = dlv_get(req_id());
            $q = last_qa((int) $d['DLVid1']);
            if ($d['Status1'] !== 'For Review' || !$q || $q['Result1'] !== null) {
                json_error('ONLY AN OPEN QA ROUND IS PUT ON HOLD', 409);
            }
            if ((int) $q['ReviewerUid1'] !== me_id()) {
                json_error('ONLY THE ASSIGNED REVIEWER RECORDS A QA HOLD', 403);
            }
            $why = validate($in, ['Note1' => ['text', 1500, true]])['Note1'];
            db_tx(function () use ($d, $q, $why) {
                db_update('coo_qa_tb1', 'QAid1', (int) $q['QAid1'], ['Result1' => 'Hold', 'Notes1' => 'HOLD: ' . $why]);
                audit('HOLD', 'coo_qa_tb1:' . $q['QAid1'], ['Result1' => null], ['Result1' => 'Hold']);
                dlv_note((int) $d['DLVid1'], 'Review', 'QA HOLD (missing information, access or evidence): ' . $why);
            });
            json_out(['message' => 'QA HOLD // THE TASK STAYS FOR REVIEW; THE PRODUCER FIXES AND RESUBMITS']);

        case 'review':
            require_perm('coo.qa.review');
            $d = dlv_get(req_id());
            $q = last_qa((int) $d['DLVid1']);
            if ($d['Status1'] !== 'For Review' || !$q || !in_array($q['Result1'], [null, 'Hold'], true)) {
                json_error('NO OPEN QA ROUND ON THIS TASK', 409);
            }
            if ((int) $q['ReviewerUid1'] !== me_id()) {
                json_error('ONLY THE ASSIGNED REVIEWER RECORDS THE RESULT', 403);
            }
            if ($why = reviewer_conflict($d, me_id())) {
                json_error($why, 409);
            }
            $items = $in['checklist'] ?? null;
            $expected = qa_checklist($d['project']['Package1']);
            if (!is_array($items) || count($items) !== count($expected)) {
                json_error('ANSWER EVERY CHECK (' . count($expected) . ' ITEMS: UNIVERSAL + ' . $d['project']['Package1'] . ')', 422);
            }
            $clean = [];
            $fail = false;
            $hold = false;
            foreach (array_values($items) as $k => $it) {
                $res = strtoupper((string) ($it['result'] ?? ''));
                if (!in_array($res, CHECK_RESULTS, true)) {
                    json_error('CHECK ' . ($k + 1) . ': RESULT MUST BE PASS, FAIL, N/A, HOLD OR RETEST', 422);
                }
                $note = trim((string) ($it['note'] ?? ''));
                if ($res === 'N/A' && $note === '') {
                    json_error('CHECK ' . ($k + 1) . ' (' . $expected[$k] . '): N/A NEEDS A REASON', 422);
                }
                if ($note !== '' && ($s = secret_scan($note))) {
                    json_error('CHECK ' . ($k + 1) . ": $s", 422);
                }
                $fail = $fail || in_array($res, ['FAIL', 'RETEST'], true);
                $hold = $hold || $res === 'HOLD';
                $clean[] = ['check' => $expected[$k], 'result' => $res, 'note' => mb_substr($note, 0, 500)];
            }
            $v = validate($in, ['Notes1' => ['text', 4000, false], 'TestFunc1' => ['enum', TEST_RESULTS, false], 'TestInteg1' => ['enum', TEST_RESULTS, false],
                'TestSec1' => ['enum', TEST_RESULTS, false], 'TestRel1' => ['enum', TEST_RESULTS, false], 'TestNote1' => ['text', 1000, false]]);
            $tests = [];
            if ((int) $d['Technical1']) {
                if (!can('coo.qa.test')) {
                    json_error('TECHNICAL WORK: THE SOFTWARE QA ENGINEER RECORDS THE FOUR TESTS', 403);
                }
                foreach (['TestFunc1' => 'Functionality', 'TestInteg1' => 'Integration', 'TestSec1' => 'Security', 'TestRel1' => 'Reliability'] as $k => $label) {
                    if (empty($v[$k])) {
                        json_error("RECORD THE $label TEST (PASS / FAIL / N/A)", 422);
                    }
                    $tests[$k] = $v[$k];
                    $fail = $fail || $v[$k] === 'Fail';
                    if ($v[$k] === 'N/A' && trim((string) ($v['TestNote1'] ?? '')) === '') {
                        json_error("$label TEST N/A NEEDS A REASON (TESTNOTE1)", 422);
                    }
                }
            }
            $result = $fail ? 'Fail' : ($hold ? 'Hold' : 'Pass');
            $newDefects = is_array($in['defects'] ?? null) ? $in['defects'] : [];
            if ($result === 'Fail' && !$newDefects && !db_val("SELECT 1 FROM coo_defects_tb1 WHERE QAid1 = ? AND Status1 IN ('Open','Reopened') LIMIT 1", [$q['QAid1']])) {
                json_error('A FAIL RETURNS DEFECTS // LOG AT LEAST ONE DEFECT (SEVERITY, EXPECTED, ACTUAL, STEPS)', 422);
            }
            if ($result === 'Pass') {
                guard_security((int) $d['DLVid1']);
                if ($n = blocking_defects((int) $d['DLVid1'])) {
                    json_error("$n DEFECT(S) NOT VERIFIED OR WAIVED // VERIFY THE CORRECTIONS FIRST", 409);
                }
                if (in_array($d['Workstream1'], TECH_GATE_WS, true) && ($g = tech_gate($d, $d['project']))) {
                    json_error($g, 409);
                }
            }
            $msg = db_tx(function () use ($d, $q, $clean, $tests, $v, $result, $newDefects) {
                $upd = ['Checklist1' => json_encode($clean, JSON_UNESCAPED_UNICODE), 'Result1' => $result, 'Notes1' => $v['Notes1'] ?? $q['Notes1'], 'Version1' => $d['Version1']] + $tests;
                if (!empty($v['TestNote1'])) {
                    $upd['Notes1'] = trim(($upd['Notes1'] ?? '') . "\nTESTS: " . $v['TestNote1']);
                }
                if ($result !== 'Hold') {
                    $upd['Completed1'] = date('Y-m-d H:i:s');
                }
                db_update('coo_qa_tb1', 'QAid1', (int) $q['QAid1'], $upd);
                audit('REVIEW', 'coo_qa_tb1:' . $q['QAid1'], ['Result1' => $q['Result1']], ['Result1' => $result, 'Round1' => $q['Round1']] + $tests);
                $q['Result1'] = $result;
                foreach ($newDefects as $nd) {
                    add_defect($q, $d, validate(is_array($nd) ? $nd : [], DEFECT_RULES));
                }
                if ($result === 'Fail') {
                    dlv_set($d, ['Status1' => 'In Progress'], 'QA_FAIL');
                    return 'QA FAIL // DEFECTS RETURNED TO THE PRODUCER; THE TASK IS BACK IN PROGRESS';
                }
                if ($result === 'Hold') {
                    dlv_note((int) $d['DLVid1'], 'Review', 'QA HOLD on round ' . $q['Round1'] . ': ' . ($v['Notes1'] ?? 'see checklist'));
                    return 'QA HOLD // THE TASK STAYS FOR REVIEW';
                }
                dlv_note((int) $d['DLVid1'], 'Review', 'QA CLEARANCE: round ' . $q['Round1'] . ', version ' . ($d['Version1'] ?: '—') . ', reviewer ' . current_user()['Unamefull1'] . ', ' . date('Y-m-d') . '. ' . NOT_CLIENT_ACCEPTANCE);
                if ((int) $d['ClientReq1']) {
                    return 'QA PASS // CLIENT ACCEPTANCE REQUIRED: THE ACCOUNT MANAGER SENDS IT TO THE PORTAL';
                }
                dlv_complete($d);
                return 'QA PASS // TASK VERIFIED COMPLETED';
            });
            json_out(['Result1' => $result, 'message' => $msg]);

        case 'defect_add':
            require_perm('coo.qa.review');
            $d = dlv_get(req_id());
            $q = last_qa((int) $d['DLVid1']);
            if (!$q) {
                json_error('NO QA ROUND YET // DEFECTS ARE LOGGED ON A REVIEW', 409);
            }
            if ((int) $q['ReviewerUid1'] !== me_id() && !can('coo.qa.verify')) {
                json_error('ONLY QA LOGS DEFECTS', 403);
            }
            $v = validate($in, DEFECT_RULES);
            if (!empty($v['AssignUid1'])) {
                if (!db_val("SELECT 1 FROM users_tb1 WHERE Uid1 = ? AND Ustats1 = 'Active' AND Utype1 NOT IN ('CLIENT','PARTNER')", [$v['AssignUid1']])) {
                    json_error('ASSIGNUID1 MUST BE AN ACTIVE STAFF MEMBER', 422);
                }
            }
            $id = db_tx(fn () => add_defect($q, $d, $v));
            json_out(['DEFid1' => $id, 'message' => $v['Severity1'] === 'Critical' ? ((int) ($v['Security1'] ?? 0) ? 'CRITICAL SECURITY DEFECT // SECURITY TASK SENT TO THE CTO; DELIVERY BLOCKED' : 'CRITICAL DEFECT // QA HOLD + ISSUE L3 TO THE COO') : 'DEFECT LOGGED']);

        case 'defect_fix':
            $f = defect_get(req_id());
            if ((int) $f['AssignUid1'] !== me_id() && !is_lead_of($f['task']['project'])) {
                json_error('ONLY THE ASSIGNED PRODUCER (OR A PROJECT LEAD) MARKS A DEFECT FIXED', 403);
            }
            if (!in_array($f['Status1'], ['Open', 'Reopened'], true)) {
                json_error("DEFECT IS {$f['Status1']}", 409);
            }
            if ($f['Severity1'] === 'Observation') {
                json_error('AN OBSERVATION IS RECORDED ONLY // NOTHING TO FIX', 409);
            }
            $note = validate($in, ['Note1' => ['text', 2000, true]])['Note1'];
            db_tx(function () use ($f, $note) {
                $upd = ['Status1' => 'Fixed', 'Fixed1' => date('Y-m-d H:i:s')];
                db_update('coo_defects_tb1', 'DEFid1', (int) $f['DEFid1'], $upd);
                audit('FIX', 'coo_defects_tb1:' . $f['DEFid1'], ['Status1' => $f['Status1']], $upd);
                $row = ['Uid1' => me_id(), 'Ref1' => 'coo_defects_tb1:' . $f['DEFid1'], 'Type1' => 'Comment', 'Body1' => 'FIXED: ' . $note, 'Due1' => null, 'Visible1' => 0];
                audit('CREATE', 'notes_tb1:' . db_insert('notes_tb1', $row), null, $row);
            });
            json_out(['message' => 'DEFECT MARKED FIXED // QA VERIFIES IT']);

        case 'defect_verify':
        case 'defect_reopen':
            require_perm('coo.qa.verify');
            $f = defect_get(req_id());
            if ((int) $f['task']['ProducerUid1'] === me_id() || (int) $f['AssignUid1'] === me_id()) {
                json_error('THE PRODUCER NEVER VERIFIES THEIR OWN CORRECTION', 403);
            }
            if ($f['Status1'] !== 'Fixed') {
                json_error("DEFECT IS {$f['Status1']} // ONLY A FIXED DEFECT IS VERIFIED OR REOPENED", 409);
            }
            $note = validate($in, ['Note1' => ['text', 2000, $a === 'defect_reopen']])['Note1'] ?? null;
            if ($a === 'defect_verify' && (int) $f['Security1']) {
                $sec = task_latest('SECURITY', 'coo_defects_tb1:' . $f['DEFid1']);
                if ($sec && $sec['Status1'] === 'Open') {
                    json_error('BLOCKED // CTO SECURITY REVIEW STILL OPEN (TSK-' . $sec['TSKid1'] . ')', 409);
                }
            }
            $upd = $a === 'defect_verify' ? ['Status1' => 'Verified', 'VerifyUid1' => me_id(), 'Verified1' => date('Y-m-d H:i:s')] : ['Status1' => 'Reopened', 'Fixed1' => null];
            db_tx(function () use ($f, $upd, $note, $a) {
                db_update('coo_defects_tb1', 'DEFid1', (int) $f['DEFid1'], $upd);
                audit($a === 'defect_verify' ? 'VERIFY' : 'REOPEN', 'coo_defects_tb1:' . $f['DEFid1'], ['Status1' => $f['Status1']], $upd);
                if ($note) {
                    $row = ['Uid1' => me_id(), 'Ref1' => 'coo_defects_tb1:' . $f['DEFid1'], 'Type1' => 'Review', 'Body1' => ($a === 'defect_verify' ? 'VERIFIED: ' : 'REOPENED: ') . $note, 'Due1' => null, 'Visible1' => 0];
                    audit('CREATE', 'notes_tb1:' . db_insert('notes_tb1', $row), null, $row);
                }
            });
            json_out(['message' => $a === 'defect_verify' ? 'DEFECT VERIFIED' : 'DEFECT REOPENED']);

        case 'defect_waive':
            $f = defect_get(req_id());
            if (!is_pm_of($f['task']['project']) && !is_role('COO')) {
                json_error('A WAIVER NEEDS THE PM OR ABOVE', 403);
            }
            if ($f['Severity1'] !== 'Minor') {
                json_error('ONLY A MINOR DEFECT CAN BE WAIVED', 409);
            }
            if (!in_array($f['Status1'], ['Open', 'Reopened', 'Fixed'], true)) {
                json_error("DEFECT IS {$f['Status1']}", 409);
            }
            $note = validate($in, ['Note1' => ['text', 2000, true]])['Note1'];
            db_tx(function () use ($f, $note) {
                db_update('coo_defects_tb1', 'DEFid1', (int) $f['DEFid1'], ['Status1' => 'Waived']);
                audit('WAIVE', 'coo_defects_tb1:' . $f['DEFid1'], ['Status1' => $f['Status1']], ['Status1' => 'Waived']);
                $row = ['Uid1' => me_id(), 'Ref1' => 'coo_defects_tb1:' . $f['DEFid1'], 'Type1' => 'Comment', 'Body1' => 'WAIVED (documented approval by ' . current_user()['Unamefull1'] . '): ' . $note, 'Due1' => null, 'Visible1' => 0];
                audit('CREATE', 'notes_tb1:' . db_insert('notes_tb1', $row), null, $row);
            });
            json_out(['message' => 'MINOR DEFECT WAIVED // APPROVAL DOCUMENTED']);

        case 'defects':
            require_any(['coo.qa.review', 'coo.qa.verify', 'coo.projects.view', 'coo.tasks.submit']);
            [$sw, $sp] = prj_scope('p');
            $w = ["($sw OR f.AssignUid1 = ?)"];
            $params = [...$sp, me_id()];
            foreach (['status' => 'f.Status1', 'severity' => 'f.Severity1', 'project' => 'd.PRJid1'] as $k => $col) {
                if (($x = q($k)) !== null && $x !== '') {
                    $w[] = "$col = ?";
                    $params[] = $x;
                }
            }
            if (q('open')) {
                $w[] = "f.Status1 IN ('Open','Fixed','Reopened')";
            }
            if (q('mine')) {
                $w[] = 'f.AssignUid1 = ?';
                $params[] = me_id();
            }
            if ($s = q('q')) {
                $w[] = '(f.Title1 LIKE ? OR p.Code1 LIKE ?)';
                array_push($params, "%$s%", "%$s%");
            }
            $pg = list_paging(['id' => 'f.DEFid1', 'severity' => "FIELD(f.Severity1, 'Critical','Major','Minor','Observation')", 'due' => 'f.Due1', 'status' => 'f.Status1'], "FIELD(f.Severity1, 'Critical','Major','Minor','Observation'), f.Due1");
            json_out(paged('f.DEFid1, f.Severity1, f.Title1, f.Status1, f.Due1, f.Security1, f.Version1, f.DEFdate1, q.Round1, q.DLVid1, d.Title1 AS Task, p.Code1 AS Project, a.Unamefull1 AS AssignName',
                'FROM coo_defects_tb1 f JOIN coo_qa_tb1 q ON q.QAid1 = f.QAid1 JOIN coo_deliverables_tb1 d ON d.DLVid1 = q.DLVid1 JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1
                 JOIN users_tb1 a ON a.Uid1 = f.AssignUid1 WHERE ' . implode(' AND ', $w), $params, $pg));

        case 'exception_request':
            require_perm('coo.qa.exception.request');
            $d = dlv_get(req_id());
            $ref = 'coo_deliverables_tb1:' . $d['DLVid1'];
            if (task_open_exists('QA_EXCEPTION', $ref)) {
                json_error('A QA EXCEPTION IS ALREADY OPEN FOR THIS TASK', 409);
            }
            $v = validate($in, ['ReviewerUid1' => ['int', 1, null, true], 'Note1' => ['text', 2000, true]]);
            $name = people([$v['ReviewerUid1']])[$v['ReviewerUid1']] ?? null;
            if (!$name) {
                json_error('REVIEWER NOT FOUND', 422);
            }
            $to = (int) $d['Technical1'] ? 'cto' : 'coo';
            $id = task_create('QA_EXCEPTION', $to, $ref, "QA EXCEPTION // T-{$d['DLVid1']}: reviewer $name is not independent", null, $to === 'cto' ? 'CTO' : 'COO', add_business_days(date('Y-m-d'), 1), null,
                "PROPOSED REVIEWER: $name (Uid $v[ReviewerUid1])\nWHY STAFFING DOES NOT PERMIT AN INDEPENDENT REVIEW / ARRANGEMENT: {$v['Note1']}");
            json_out(['TSKid1' => $id, 'message' => 'QA EXCEPTION REQUESTED // ' . strtoupper($to) . ' DECIDES']);

        case 'exception_decide':
            require_perm('coo.qa.exception.decide');
            $t = task_get(req_id());
            if (!$t || $t['Type1'] !== 'QA_EXCEPTION') {
                json_error('NOT A QA EXCEPTION', 422);
            }
            if ((int) $t['Uid1'] === me_id()) {
                json_error('NO SELF-APPROVAL // ANOTHER PERSON DECIDES YOUR REQUEST', 403);
            }
            $v = validate($in, ['decision' => ['enum', ['Approved', 'Rejected'], true], 'Note1' => ['text', 2000, true]]);
            task_set_status((int) $t['TSKid1'], $v['decision'], 'ARRANGEMENT / DECISION: ' . $v['Note1']);
            json_out(['message' => 'QA EXCEPTION ' . strtoupper($v['decision'])]);

        case 'exceptions':
            require_any(['coo.qa.exception.request', 'coo.qa.exception.decide', 'coo.qa.assign']);
            json_out(db_all("SELECT t.*, u.Unamefull1 AS FromName, d.Title1 AS Task, p.Code1 AS Project FROM tasks_tb1 t JOIN users_tb1 u ON u.Uid1 = t.Uid1
                               LEFT JOIN coo_deliverables_tb1 d ON t.Ref1 = CONCAT('coo_deliverables_tb1:', d.DLVid1) LEFT JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1
                              WHERE t.Type1 = 'QA_EXCEPTION' ORDER BY (t.Status1 = 'Open') DESC, t.TSKid1 DESC LIMIT 100"));

        case 'report':
            require_any(['coo.qa.review', 'coo.qa.assign', 'coo.projects.manage', 'coo.kpi.view']);
            $p = (string) q('period', date('Y-m'));
            [$s, $e] = period_bounds($p);
            $sT = "$s 00:00:00";
            $eT = "$e 23:59:59";
            $r = [];
            $r['reviewed'] = (int) db_val("SELECT COUNT(DISTINCT DLVid1) FROM coo_qa_tb1 WHERE Completed1 BETWEEN ? AND ? AND Result1 IN ('Pass','Fail')", [$sT, $eT]);
            $fp = db_one("SELECT COUNT(*) n, COALESCE(SUM(Result1 = 'Pass'), 0) pass FROM coo_qa_tb1 WHERE Round1 = 1 AND Result1 IN ('Pass','Fail') AND Completed1 BETWEEN ? AND ?", [$sT, $eT]);
            $r['firstPass'] = ['pass' => (int) $fp['pass'], 'of' => (int) $fp['n'], 'pct' => (int) $fp['n'] ? round((int) $fp['pass'] * 100 / (int) $fp['n'], 1) : null];
            $r['openBySeverity'] = db_all("SELECT Severity1, COUNT(*) n, SUM(Security1) security FROM coo_defects_tb1 WHERE Status1 IN ('Open','Fixed','Reopened') GROUP BY Severity1 ORDER BY FIELD(Severity1, 'Critical','Major','Minor','Observation')");
            $r['repeat'] = db_all("SELECT p.Code1 AS Project, f.Title1, COUNT(*) n FROM coo_defects_tb1 f JOIN coo_qa_tb1 q ON q.QAid1 = f.QAid1 JOIN coo_deliverables_tb1 d ON d.DLVid1 = q.DLVid1
                                    JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 GROUP BY p.Code1, f.Title1 HAVING COUNT(*) > 1 ORDER BY n DESC LIMIT 20");
            $rt = db_one("SELECT COUNT(*) n, COALESCE(SUM(Result1 = 'Pass'), 0) pass FROM coo_qa_tb1 WHERE Round1 > 1 AND Result1 IN ('Pass','Fail') AND Completed1 BETWEEN ? AND ?", [$sT, $eT]);
            $r['retests'] = ['pass' => (int) $rt['pass'], 'fail' => (int) $rt['n'] - (int) $rt['pass'], 'of' => (int) $rt['n']];
            $ta = db_one("SELECT COUNT(*) n, ROUND(AVG(TIMESTAMPDIFF(MINUTE, d.Submitted1, q.Completed1)) / 60, 1) hrs FROM coo_qa_tb1 q JOIN coo_deliverables_tb1 d ON d.DLVid1 = q.DLVid1
                           WHERE q.Completed1 BETWEEN ? AND ? AND d.Submitted1 IS NOT NULL AND d.Submitted1 <= q.Completed1", [$sT, $eT]);
            $r['turnaround'] = ['hours' => $ta['hrs'], 'of' => (int) $ta['n']];
            $r['holds'] = (int) db_val("SELECT COUNT(*) FROM coo_qa_tb1 WHERE Result1 = 'Hold'");
            $r['exceptions'] = db_all("SELECT t.TSKid1, t.Title1, t.Status1, t.Note1, t.TSKdate1 FROM tasks_tb1 t WHERE t.Type1 = 'QA_EXCEPTION' AND t.TSKdate1 BETWEEN ? AND ? ORDER BY t.TSKid1", [$sT, $eT]);
            $r['period'] = $p;
            json_out($r);
    }
} catch (Throwable $e) {
    fail_server($e);
}
