<?php
// COO Delivery Ops - 02 // PROJECTS & TASKS (PM). The task record of the Central Management System (B4).
//  * Status1 uses only the seven SOP statuses; each move is an explicit action that checks the current status (409).
//  * SUBMIT FOR QA needs Scope1, Criteria1, Url1 or an Evidence file, and a specific work-performed note.
//  * Completed is reached ONLY through QA (qa.php) and, when ClientReq1, client acceptance (portal).
//  * Blocked needs a Blocker note (reason, impact, dependency owner, next action, target date); On Hold needs the authorized
//    decision; Cancelled needs a reason and the PM (or above). RESUME returns to the status before the pause.
//  * A security-critical defect blocks every forward move (BLOCKED // CTO SECURITY REVIEW).
//  * P05/P06: Architecture and UI/UX tasks send a SCOPE task to the CTO; they cannot complete, and Frontend / Backend
//    cannot start, until it is Approved.
declare(strict_types=1);
const APP_SYSTEM = 'coo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_coo.php';

$user = require_login();

const TASK_FIELDS = [
    'Title1'       => ['text', 200, true],
    'Workstream1'  => ['str', 100, false],
    'Phase1'       => ['enum', PHASES, true],
    'Scope1'       => ['text', 3000, false],
    'Criteria1'    => ['text', 3000, false],
    'ProducerUid1' => ['int', 1, null, true],
    'ClientReq1'   => ['bool'],
    'Milestone1'   => ['bool'],
    'Technical1'   => ['bool'],
    'Priority1'    => ['enum', PRIORITIES, true],
    'Start1'       => ['date', false],
    'Due1'         => ['date', true],
    'Url1'         => ['url', false],
    'Version1'     => ['str', 20, false],
];

function check_producer(int $uid): void
{
    $r = db_one("SELECT u.Utype1, u.Upermission1, e.Division1 FROM users_tb1 u LEFT JOIN chro_employees_tb1 e ON e.AccountUid1 = u.Uid1 WHERE u.Uid1 = ? AND u.Ustats1 = 'Active'", [$uid]);
    if (!$r || in_array($r['Utype1'], ['CLIENT', 'PARTNER'], true) || ($r['Utype1'] === 'CEO' && !str_contains((string) $r['Upermission1'], '"' . ONE_PERSON_KEY . '"'))) {
        json_error('PRODUCERUID1 MUST BE AN ACTIVE STAFF MEMBER', 422);
    }
}

function task_row(array $d): array
{
    $q = last_qa((int) $d['DLVid1']);
    $d['step'] = review_step($d, $q);
    $d['lastQa'] = $q ? ['Round1' => $q['Round1'], 'Result1' => $q['Result1'], 'Reviewer' => $q['ReviewerName']] : null;
    $d['security'] = security_block((int) $d['DLVid1']);
    $d['overdue'] = in_array($d['Status1'], DLV_OPEN, true) && $d['Due1'] && $d['Due1'] < date('Y-m-d');
    return $d;
}

/** Who may move a task: its producer, or a lead (PM / Division Manager / COO) of the project. */
function may_work(array $d): bool
{
    return (int) $d['ProducerUid1'] === me_id() || is_lead_of($d['project']);
}

try {
    $a = action(['list', 'get', 'tasks', 'task', 'templates', 'board'], ['task_create', 'task_update', 'start', 'submit', 'block', 'hold', 'cancel', 'resume', 'health', 'project_hold', 'project_resume']);
    $in = input();

    switch ($a) {
        case 'list':
            require_perm('coo.projects.view');
            [$sw, $sp] = prj_scope('p');
            $w = [$sw];
            $params = $sp;
            if ($s = q('q')) {
                $w[] = '(p.Code1 LIKE ? OR p.Name1 LIKE ? OR v.Company1 LIKE ?)';
                array_push($params, "%$s%", "%$s%", "%$s%");
            }
            foreach (['status' => 'p.Status1', 'package' => 'p.Package1', 'health' => 'p.Health1'] as $k => $col) {
                if (($x = q($k)) !== null && $x !== '') {
                    $w[] = "$col = ?";
                    $params[] = $x;
                }
            }
            if (q('mine')) {
                $w[] = '(p.PmUid1 = ? OR p.DivUid1 = ? OR p.RecurringUid1 = ?)';
                array_push($params, me_id(), me_id(), me_id());
            }
            $pg = list_paging(['code' => 'p.Code1', 'client' => 'v.Company1', 'status' => 'p.Status1', 'due' => 'p.Due1', 'health' => 'p.Health1', 'start' => 'p.Start1'], 'p.Start1 DESC');
            json_out(paged("p.PRJid1, p.Code1, p.Name1, p.Package1, s.Name1 AS PackageName, p.Status1, p.Health1, p.Start1, p.Due1, p.Delivered1, p.BudgetHrs1, v.Company1, v.CLIid1, c.AiLimit1, c.Regulated1,
                              pm.Unamefull1 AS PmName,
                              (SELECT COUNT(*) FROM coo_deliverables_tb1 d WHERE d.PRJid1 = p.PRJid1 AND d.Status1 IN ('Not Started','In Progress','For Review','Blocked','On Hold')) AS openTasks,
                              (SELECT COUNT(*) FROM coo_deliverables_tb1 d WHERE d.PRJid1 = p.PRJid1 AND d.Status1 IN ('Not Started','In Progress','For Review','Blocked','On Hold') AND d.Due1 < CURDATE()) AS overdue,
                              (SELECT COUNT(*) FROM coo_deliverables_tb1 d WHERE d.PRJid1 = p.PRJid1 AND d.Status1 = 'Blocked') AS blocked,
                              (SELECT COALESCE(SUM(t.Hours1), 0) FROM coo_timesheets_tb1 t WHERE t.PRJid1 = p.PRJid1 AND t.Status1 = 'Approved') AS actualHrs",
                "FROM coo_projects_tb1 p JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = v.CLIid1 LEFT JOIN cgo_services_tb1 s ON s.Code1 = p.Package1
                 LEFT JOIN users_tb1 pm ON pm.Uid1 = p.PmUid1 WHERE " . implode(' AND ', $w), $params, $pg));

        case 'get':
            require_perm('coo.projects.view');
            $p = project_get(req_id());
            $p['tasks'] = array_map('task_row', db_all('SELECT d.*, u.Unamefull1 AS ProducerName,
                                                               (SELECT COUNT(*) FROM files_tb1 f WHERE f.Ref1 = CONCAT(\'coo_deliverables_tb1:\', d.DLVid1) AND f.Visible1 = 1 AND f.Class1 <> \'Restricted\' AND NOT EXISTS (SELECT 1 FROM users_tb1 x WHERE x.Uid1 = f.Uid1 AND x.Utype1 = \'CLIENT\')) AS assetFiles FROM coo_deliverables_tb1 d JOIN users_tb1 u ON u.Uid1 = d.ProducerUid1
                                                        WHERE d.PRJid1 = ? ORDER BY FIELD(d.Phase1, \'Setup\', \'Monthly\'), d.Due1, d.DLVid1', [$p['PRJid1']]));
            $p['hours'] = db_one("SELECT COALESCE(SUM(CASE WHEN Status1 = 'Approved' THEN Hours1 END), 0) AS approved, COALESCE(SUM(CASE WHEN Status1 IN ('Draft','Submitted') THEN Hours1 END), 0) AS pending
                                    FROM coo_timesheets_tb1 WHERE PRJid1 = ?", [$p['PRJid1']]);
            $p['hoursPct'] = (float) $p['BudgetHrs1'] > 0 ? (string) db_val('SELECT ROUND(CAST(? AS DECIMAL(10,2)) / CAST(? AS DECIMAL(10,2)) * 100, 1)', [$p['hours']['approved'], $p['BudgetHrs1']]) : null;
            $wk = monday_of(date('Y-m-d'));
            $p['team'] = db_all("SELECT a.WorkerUid1, u.Unamefull1, e.Title1, e.Division1, SUM(CASE WHEN a.Week1 = ? THEN a.Hours1 ELSE 0 END) AS thisWeek, SUM(a.Hours1) AS planned
                                   FROM coo_allocations_tb1 a JOIN users_tb1 u ON u.Uid1 = a.WorkerUid1 LEFT JOIN chro_employees_tb1 e ON e.AccountUid1 = a.WorkerUid1
                                  WHERE a.PRJid1 = ? AND a.Week1 >= ? AND a.Hours1 > 0 GROUP BY a.WorkerUid1, u.Unamefull1, e.Title1, e.Division1 ORDER BY u.Unamefull1", [$wk, $p['PRJid1'], $wk]);
            $p['health'] = db_all("SELECT n.Body1, n.NOTdate1, u.Unamefull1 AS Author FROM notes_tb1 n JOIN users_tb1 u ON u.Uid1 = n.Uid1 WHERE n.Ref1 = ? AND n.Type1 = 'Health' ORDER BY n.NOTid1 DESC LIMIT 8", ['coo_projects_tb1:' . $p['PRJid1']]);
            $p['milestones'] = array_values(array_filter($p['tasks'], fn ($t) => (int) $t['Milestone1']));
            $p['billLater'] = bill_later((int) $p['CTRid1']);
            $p['templates'] = setting_json('coo.workstreams.' . $p['Package1'], ['Setup' => [], 'Monthly' => []]);
            $p['canManage'] = is_pm_of($p);
            $p['canLead'] = is_lead_of($p);
            json_out($p);

        case 'templates':
            require_perm('coo.projects.view');
            $pk = (string) q('package', '');
            if (!in_array($pk, PACKAGES, true)) {
                json_error('PACKAGE MUST BE P01-P06 OR CUSTOM', 422);
            }
            json_out(setting_json("coo.workstreams.$pk", ['Setup' => [], 'Monthly' => []]));

        case 'tasks':
        case 'board':
            require_any(['coo.projects.view', 'coo.tasks.submit']);
            [$sw, $sp] = prj_scope('p');
            $w = ["($sw OR d.ProducerUid1 = ?)"];
            $params = [...$sp, me_id()];
            if ($s = q('q')) {
                $w[] = '(d.Title1 LIKE ? OR d.Workstream1 LIKE ? OR p.Code1 LIKE ? OR v.Company1 LIKE ? OR CONCAT(\'T-\', d.DLVid1) = ?)';
                array_push($params, "%$s%", "%$s%", "%$s%", "%$s%", strtoupper($s));
            }
            foreach (['status' => 'd.Status1', 'project' => 'd.PRJid1', 'phase' => 'd.Phase1', 'priority' => 'd.Priority1', 'package' => 'p.Package1'] as $k => $col) {
                if (($x = q($k)) !== null && $x !== '') {
                    $w[] = "$col = ?";
                    $params[] = $x;
                }
            }
            if (q('mine')) {
                $w[] = 'd.ProducerUid1 = ?';
                $params[] = me_id();
            }
            if (q('overdue')) {
                $w[] = "d.Status1 IN ('Not Started','In Progress','For Review','Blocked','On Hold') AND d.Due1 < CURDATE()";
            }
            if ($a === 'board' && !q('status')) {
                $w[] = "(d.Status1 <> 'Completed' OR d.Completed1 >= DATE_SUB(NOW(), INTERVAL 14 DAY)) AND (d.Status1 <> 'Cancelled' OR d.DLVdate1 >= DATE_SUB(NOW(), INTERVAL 30 DAY))";
            }
            $sel = 'd.DLVid1, d.PRJid1, d.Title1, d.Workstream1, d.Phase1, d.Priority1, d.Due1, d.Start1, d.Status1, d.ProducerUid1, d.ClientReq1, d.Technical1, d.Milestone1, d.Submitted1, d.Completed1,
                    d.ClientDecision1, p.Code1 AS Project, p.Package1, v.Company1, c.AiLimit1, u.Unamefull1 AS ProducerName';
            $base = 'FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = v.CLIid1
                     JOIN users_tb1 u ON u.Uid1 = d.ProducerUid1 WHERE ' . implode(' AND ', $w);
            if ($a === 'board') {
                $rows = db_all("SELECT $sel $base ORDER BY d.Due1, d.DLVid1 LIMIT 600", $params);
                json_out(array_map('task_row', $rows));
            }
            $pg = list_paging(['id' => 'd.DLVid1', 'due' => 'd.Due1', 'status' => 'd.Status1', 'priority' => "FIELD(d.Priority1, 'Urgent','High','Normal','Low')", 'project' => 'p.Code1', 'completed' => 'd.Completed1'], 'd.Due1, d.DLVid1');
            $r = paged($sel, $base, $params, $pg);
            $r['rows'] = array_map('task_row', $r['rows']);
            json_out($r);

        case 'task':
            require_any(['coo.projects.view', 'coo.tasks.submit']);
            $d = dlv_get(req_id());
            $d = task_row($d);
            $d['qa'] = db_all('SELECT q.*, r.Unamefull1 AS ReviewerName, a.Unamefull1 AS AssignedBy FROM coo_qa_tb1 q JOIN users_tb1 r ON r.Uid1 = q.ReviewerUid1 JOIN users_tb1 a ON a.Uid1 = q.Uid1
                                WHERE q.DLVid1 = ? ORDER BY q.Round1', [$d['DLVid1']]);
            $d['defects'] = db_all('SELECT f.*, q.Round1, a.Unamefull1 AS AssignName, r.Unamefull1 AS LoggedBy FROM coo_defects_tb1 f JOIN coo_qa_tb1 q ON q.QAid1 = f.QAid1
                                     JOIN users_tb1 a ON a.Uid1 = f.AssignUid1 JOIN users_tb1 r ON r.Uid1 = f.Uid1 WHERE q.DLVid1 = ? ORDER BY f.DEFid1', [$d['DLVid1']]);
            $d['clientSeen'] = client_seen('coo_deliverables_tb1:' . $d['DLVid1']); // staff only: when the client opened it in the portal
            $d['gaps'] = submit_gaps($d);
            $d['gate'] = tech_gate($d, $d['project']);
            $d['gateTask'] = in_array($d['Workstream1'], TECH_GATE_WS, true) ? task_latest('SCOPE', 'coo_deliverables_tb1:' . $d['DLVid1']) : null;
            $d['exception'] = task_latest('QA_EXCEPTION', 'coo_deliverables_tb1:' . $d['DLVid1']);
            $d['hours'] = (string) db_val('SELECT COALESCE(SUM(Hours1), 0) FROM coo_timesheets_tb1 WHERE DLVid1 = ?', [$d['DLVid1']]);
            $d['sentForClient'] = sent_for_client((int) $d['DLVid1']);
            $d['canWork'] = may_work($d);
            $d['canLead'] = is_lead_of($d['project']);
            $d['notInterchangeable'] = NOT_CLIENT_ACCEPTANCE;
            json_out($d);

        case 'task_create':
            require_any(['coo.projects.manage', 'coo.tasks.assign']);
            $p = project_get((int) ($in['PRJid1'] ?? 0));
            if (!is_lead_of($p)) {
                json_error('ONLY THE PROJECT\'S PM, DIVISION MANAGER OR THE COO DELEGATES TASKS', 403);
            }
            if (!in_array($p['Status1'], ['Onboarding', 'Active', 'On Hold', 'Handover', 'Recurring'], true)) {
                json_error("PROJECT IS {$p['Status1']} // NO NEW TASKS", 409);
            }
            if ($p['Activation1'] !== 'Approved') {
                json_error('WAITING ON 50% DEPOSIT / CFO // NO TASK BEFORE THE CFO AUTHORIZES ACTIVATION', 409);
            }
            $v = validate($in, TASK_FIELDS);
            check_producer((int) $v['ProducerUid1']);
            if (($v['Start1'] ?? null) && $v['Due1'] < $v['Start1']) {
                json_error('THE DEADLINE IS BEFORE THE START DATE', 422);
            }
            $id = db_tx(fn () => dlv_create($p, $v));
            json_out(['DLVid1' => $id, 'message' => "TASK T-$id CREATED"]);

        case 'task_update':
            $d = dlv_get(req_id());
            if (in_array($d['Status1'], ['Completed', 'Cancelled'], true)) {
                json_error("TASK IS {$d['Status1']} // A VERIFIED OR CANCELLED TASK IS READ-ONLY (A CORRECTION IS A NEW TASK)", 409);
            }
            $lead = is_lead_of($d['project']);
            $mine = (int) $d['ProducerUid1'] === me_id();
            if (!$lead && !$mine) {
                json_error('ONLY THE PRODUCER OR A PROJECT LEAD EDITS THIS TASK', 403);
            }
            $rules = $lead ? array_map(fn ($r) => $r, TASK_FIELDS) : array_intersect_key(TASK_FIELDS, ['Url1' => 1, 'Version1' => 1]);
            $v = validate($in, $rules, true);
            unset($v['Technical1']);
            if ($d['Status1'] === 'For Review' && (array_key_exists('Url1', $v) || array_key_exists('Version1', $v))) {
                json_error('QA REVIEWS THE SUBMITTED VERSION // A NEW VERSION IS SUBMITTED AFTER A QA FAIL OR HOLD', 409);
            }
            if (isset($v['ProducerUid1'])) {
                require_any(['coo.tasks.assign', 'coo.projects.manage']);
                check_producer((int) $v['ProducerUid1']);
            }
            foreach (['Title1', 'Phase1', 'ProducerUid1', 'Priority1', 'Due1'] as $k) {
                if (array_key_exists($k, $v) && ($v[$k] === null || $v[$k] === '')) {
                    unset($v[$k]);
                }
            }
            [$b, $af] = audit_diff($d, $v);
            if (!$af) {
                json_error('NOTHING CHANGED', 422);
            }
            db_update('coo_deliverables_tb1', 'DLVid1', (int) $d['DLVid1'], $af);
            audit('UPDATE', 'coo_deliverables_tb1:' . $d['DLVid1'], $b, $af);
            json_out(['message' => 'TASK UPDATED']);

        case 'start':
            $d = dlv_get(req_id());
            if (!may_work($d)) {
                json_error('ONLY THE PRODUCER OR A PROJECT LEAD STARTS THIS TASK', 403);
            }
            if ($d['Status1'] !== 'Not Started') {
                json_error("TASK IS {$d['Status1']} // ONLY A NOT STARTED TASK STARTS", 409);
            }
            if (!in_array($d['project']['Status1'], ['Active', 'Recurring', 'Handover'], true)) {
                json_error("PROJECT IS {$d['project']['Status1']} // WORK STARTS AFTER START IMPLEMENTATION (NO SETUP WORK BEFORE THE 50% DEPOSIT AND CFO ACTIVATION)", 409);
            }
            guard_security((int) $d['DLVid1']);
            if (in_array($d['Workstream1'], TECH_GATED_WS, true) && ($g = tech_gate($d, $d['project']))) {
                json_error($g, 409);
            }
            dlv_set($d, ['Status1' => 'In Progress', 'Start1' => $d['Start1'] ?: date('Y-m-d')]);
            json_out(['message' => 'T-' . $d['DLVid1'] . ' IN PROGRESS']);

        case 'submit':
            $d = dlv_get(req_id());
            if ((int) $d['ProducerUid1'] !== me_id() && !is_lead_of($d['project'])) {
                json_error('ONLY THE PRODUCER (OR A PROJECT LEAD) SUBMITS FOR QA', 403);
            }
            if ($d['Status1'] !== 'In Progress') {
                json_error("TASK IS {$d['Status1']} // ONLY AN IN PROGRESS TASK IS SUBMITTED FOR QA", 409);
            }
            guard_security((int) $d['DLVid1']);
            $v = validate($in, ['Work1' => ['text', 4000, true], 'Url1' => ['url', false], 'Version1' => ['str', 20, false]]);
            if ($why = vague_scan($v['Work1'])) {
                json_error('WORK PERFORMED: ' . $why, 422);
            }
            foreach ((array) setting_json('coo.vague_phrases', []) as $ph) {
                if (preg_match('/^\s*' . preg_quote((string) $ph, '/') . '\b[\s.!]*$/i', $v['Work1'])) {
                    json_error('WORK PERFORMED: TOO VAGUE // NAME WHAT CHANGED, WHERE, HOW MANY, AND THE EVIDENCE', 422);
                }
            }
            $msg = db_tx(function () use ($d, $v) {
                $upd = [];
                if (!empty($v['Url1'])) {
                    $upd['Url1'] = $v['Url1'];
                }
                if (!empty($v['Version1'])) {
                    $upd['Version1'] = $v['Version1'];
                }
                if ($upd) {
                    db_update('coo_deliverables_tb1', 'DLVid1', (int) $d['DLVid1'], $upd);
                }
                dlv_note((int) $d['DLVid1'], 'Comment', 'WORK PERFORMED: ' . $v['Work1']);
                $gaps = submit_gaps(array_merge($d, $upd));
                if ($gaps) {
                    json_error('NOT READY FOR QA // MISSING: ' . implode(' · ', $gaps), 422);
                }
                dlv_set($d, ['Status1' => 'For Review', 'Submitted1' => date('Y-m-d H:i:s')] + $upd, 'SUBMIT');
                // After a QA Fail the next round goes to the same reviewer (if still independent); otherwise the PM assigns one.
                $q = last_qa((int) $d['DLVid1']);
                if ($q && $q['Result1'] === 'Fail' && !reviewer_conflict($d, (int) $q['ReviewerUid1'])) {
                    $row = ['Uid1' => me_id(), 'DLVid1' => (int) $d['DLVid1'], 'Round1' => (int) $q['Round1'] + 1, 'ReviewerUid1' => (int) $q['ReviewerUid1'], 'Version1' => $upd['Version1'] ?? $d['Version1']];
                    $qid = db_insert('coo_qa_tb1', $row);
                    audit('CREATE', "coo_qa_tb1:$qid", null, $row);
                    return 'SUBMITTED FOR QA // RETEST ROUND ' . $row['Round1'] . ' WITH ' . strtoupper((string) $q['ReviewerName']);
                }
                if ($q && $q['Result1'] === 'Hold') {
                    db_update('coo_qa_tb1', 'QAid1', (int) $q['QAid1'], ['Result1' => null, 'Version1' => $upd['Version1'] ?? $d['Version1']]);
                    audit('UPDATE', 'coo_qa_tb1:' . $q['QAid1'], ['Result1' => 'Hold'], ['Result1' => null, 'note' => 'resubmitted after QA HOLD']);
                    return 'RESUBMITTED // QA HOLD RELEASED, SAME ROUND';
                }
                return 'SUBMITTED FOR QA // THE PM ASSIGNS A REVIEWER';
            });
            json_out(['message' => $msg]);

        case 'block':
            $d = dlv_get(req_id());
            if (!may_work($d)) {
                json_error('ONLY THE PRODUCER OR A PROJECT LEAD BLOCKS THIS TASK', 403);
            }
            if (!in_array($d['Status1'], ['Not Started', 'In Progress', 'For Review'], true)) {
                json_error("TASK IS {$d['Status1']}", 409);
            }
            $v = validate($in, ['Reason1' => ['text', 500, true], 'Impact1' => ['text', 500, true], 'Owner1' => ['str', 150, true], 'Next1' => ['text', 500, true], 'Due1' => ['date', true]]);
            db_tx(function () use ($d, $v) {
                dlv_note((int) $d['DLVid1'], 'Blocker', "BLOCKED: {$v['Reason1']}\nIMPACT: {$v['Impact1']}\nDEPENDENCY OWNER: {$v['Owner1']}\nNEXT ACTION: {$v['Next1']}\nTARGET DATE: {$v['Due1']} [FROM:{$d['Status1']}]", $v['Due1']);
                dlv_set($d, ['Status1' => 'Blocked']);
            });
            json_out(['message' => 'T-' . $d['DLVid1'] . ' BLOCKED // BLOCKER NOTE SAVED']);

        case 'hold':
            $d = dlv_get(req_id());
            if (!is_lead_of($d['project'])) {
                json_error('A PAUSE NEEDS THE PM, DIVISION MANAGER OR THE COO', 403);
            }
            if (!in_array($d['Status1'], ['Not Started', 'In Progress', 'For Review', 'Blocked'], true)) {
                json_error("TASK IS {$d['Status1']}", 409);
            }
            $v = validate($in, ['Reason1' => ['text', 500, true], 'Approver1' => ['str', 150, true]]);
            $from = $d['Status1'] === 'Blocked' ? paused_from((int) $d['DLVid1']) : $d['Status1'];
            db_tx(function () use ($d, $v, $from) {
                dlv_note((int) $d['DLVid1'], 'Comment', "ON HOLD: {$v['Reason1']}\nAUTHORIZED DECISION: {$v['Approver1']} [FROM:$from]");
                dlv_set($d, ['Status1' => 'On Hold']);
            });
            json_out(['message' => 'T-' . $d['DLVid1'] . ' ON HOLD']);

        case 'cancel':
            $d = dlv_get(req_id());
            if (!is_pm_of($d['project']) && !is_role('COO')) {
                json_error('CANCELLING A TASK NEEDS THE PM OR ABOVE', 403);
            }
            if (!in_array($d['Status1'], DLV_OPEN, true)) {
                json_error("TASK IS {$d['Status1']}", 409);
            }
            $reason = validate($in, ['Note1' => ['text', 1000, true]])['Note1'];
            db_tx(function () use ($d, $reason) {
                dlv_note((int) $d['DLVid1'], 'Comment', "CANCELLED: $reason\nAPPROVED BY: " . current_user()['Unamefull1'] . ' (' . (current_user()['title'] ?: current_user()['Utype1']) . ')');
                dlv_set($d, ['Status1' => 'Cancelled']);
            });
            json_out(['message' => 'T-' . $d['DLVid1'] . ' CANCELLED']);

        case 'resume':
            $d = dlv_get(req_id());
            if (!may_work($d)) {
                json_error('ONLY THE PRODUCER OR A PROJECT LEAD RESUMES THIS TASK', 403);
            }
            if (!in_array($d['Status1'], ['Blocked', 'On Hold'], true)) {
                json_error("TASK IS {$d['Status1']} // ONLY A BLOCKED OR ON HOLD TASK RESUMES", 409);
            }
            if ($d['Status1'] === 'On Hold' && !is_lead_of($d['project'])) {
                json_error('ENDING A PAUSE NEEDS A PROJECT LEAD', 403);
            }
            $note = validate($in, ['Note1' => ['text', 1000, true]])['Note1'];
            $to = paused_from((int) $d['DLVid1']);
            db_tx(function () use ($d, $note, $to) {
                dlv_note((int) $d['DLVid1'], 'Comment', 'RESOLVED // ' . $note);
                dlv_set($d, ['Status1' => $to]);
            });
            json_out(['message' => 'T-' . $d['DLVid1'] . ' BACK TO ' . strtoupper($to)]);

        case 'health':
            $p = project_get(req_id());
            if (!is_lead_of($p)) {
                json_error('THE PM RECORDS THE WEEKLY HEALTH', 403);
            }
            $v = validate($in, ['Health1' => ['enum', ['G', 'A', 'R'], true], 'Body1' => ['text', 2000, true]]);
            db_tx(function () use ($p, $v) {
                db_update('coo_projects_tb1', 'PRJid1', (int) $p['PRJid1'], ['Health1' => $v['Health1']]);
                audit('UPDATE', 'coo_projects_tb1:' . $p['PRJid1'], ['Health1' => $p['Health1']], ['Health1' => $v['Health1']]);
                $row = ['Uid1' => me_id(), 'Ref1' => 'coo_projects_tb1:' . $p['PRJid1'], 'Type1' => 'Health', 'Body1' => 'Week of ' . monday_of(date('Y-m-d')) . ': ' . ['G' => 'GREEN', 'A' => 'AMBER', 'R' => 'RED'][$v['Health1']] . ' — ' . $v['Body1'], 'Due1' => null, 'Visible1' => 0];
                audit('CREATE', 'notes_tb1:' . db_insert('notes_tb1', $row), null, $row);
            });
            json_out(['message' => 'HEALTH RECORDED']);

        case 'project_hold':
        case 'project_resume':
            require_perm('coo.projects.manage');
            $p = project_get(req_id());
            $note = validate($in, ['Note1' => ['text', 1000, true]])['Note1'];
            $from = $a === 'project_hold' ? ['Active', 'Recurring', 'Handover'] : ['On Hold'];
            if (!in_array($p['Status1'], $from, true)) {
                json_error("PROJECT IS {$p['Status1']}", 409);
            }
            $to = $a === 'project_hold' ? 'On Hold' : (string) (db_val("SELECT JSON_UNQUOTE(JSON_EXTRACT(Before1, '$.Status1')) FROM audit_tb1 WHERE Ref1 = ? AND Action1 = 'STATUS' AND After1 LIKE '%On Hold%' ORDER BY AUDid1 DESC LIMIT 1", ['coo_projects_tb1:' . $p['PRJid1']]) ?: 'Active');
            db_tx(function () use ($p, $to, $note, $a) {
                db_update('coo_projects_tb1', 'PRJid1', (int) $p['PRJid1'], ['Status1' => $to]);
                audit('STATUS', 'coo_projects_tb1:' . $p['PRJid1'], ['Status1' => $p['Status1']], ['Status1' => $to]);
                $row = ['Uid1' => me_id(), 'Ref1' => 'coo_projects_tb1:' . $p['PRJid1'], 'Type1' => 'Timeline', 'Body1' => ($a === 'project_hold' ? 'PROJECT ON HOLD // AUTHORIZED DECISION: ' : 'PROJECT RESUMED // ') . $note, 'Due1' => null, 'Visible1' => 0];
                audit('CREATE', 'notes_tb1:' . db_insert('notes_tb1', $row), null, $row);
            });
            json_out(['message' => 'PROJECT ' . strtoupper($to)]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
