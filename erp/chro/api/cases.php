<?php
// CHRO People Desk - 08 // CASES: DISCIPLINE, GRIEVANCES & RELATIONS (chro_cases_tb1; confidential).
// Visible only to case viewers (CHRO, Employee Relations Officer, CEO when a decision is needed); never to
// the employee concerned, and grievances/relations bypass the implicated supervisor. Every view is audited.
// Discipline stages are never automatic. Due process for a proposed just-cause dismissal is the status flow:
//   Investigating -> Notice Served (Response1 >= Notice1 + 5 calendar days) -> Response Received
//   -> Hearing (when requested in writing, facts disputed, or rules require) -> Decided (second notice) -> Closed.
// No dismissal on accusation alone. The system records and reminds; it never decides a dismissal.
// PROPOSED POLICY // LEGAL REVIEW REQUIRED until setting('chro.policy_approved') = '1'.
declare(strict_types=1);
const APP_SYSTEM = 'chro';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_chro.php';

$user = require_login();

const CASE_TYPES = ['Discipline', 'Grievance', 'Relations'];
const CASE_STATUSES = ['Open', 'Investigating', 'Notice Served', 'Response Received', 'Hearing', 'Decided', 'Closed'];
const STAGES = [1 => 'Coaching', 2 => 'Written warning', 3 => 'Corrective action / PIP', 4 => 'Final warning', 5 => 'Termination'];

function case_get(int $id): array
{
    [$hid, $hp] = case_hidden_sql('c');
    $c = db_one("SELECT c.*, e.Code1, e.Title1, e.Division1, e.Status1 AS EmpStatus1, u.Unamefull1, o.Unamefull1 AS OpenedBy, d.Unamefull1 AS DecidedBy
                   FROM chro_cases_tb1 c JOIN chro_employees_tb1 e ON e.EMPid1 = c.EMPid1 JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
                   JOIN users_tb1 o ON o.Uid1 = c.Uid1 LEFT JOIN users_tb1 d ON d.Uid1 = c.DecideUid1
                  WHERE c.CASid1 = ? AND $hid", array_merge([$id], $hp));
    if (!$c) {
        json_error('CASE NOT FOUND', 404);
    }
    return $c;
}

function case_files(int $id): int
{
    return (int) db_val('SELECT COUNT(*) FROM files_tb1 WHERE Ref1 = ?', ["chro_cases_tb1:$id"]);
}

function set_case(array $c, array $upd, string $action = 'STATUS', array $extra = []): void
{
    db_update('chro_cases_tb1', 'CASid1', (int) $c['CASid1'], $upd);
    audit($action, 'chro_cases_tb1:' . $c['CASid1'], array_intersect_key($c, $upd), $upd + $extra);
}

try {
    $a = action(['list', 'get', 'stages'], ['create', 'report', 'stage_set', 'investigate', 'notice', 'response', 'hearing', 'decide', 'close', 'retaliation']);
    $in = input();

    switch ($a) {
        case 'stages':
            json_out(['stages' => STAGES, 'policyApproved' => setting('chro.policy_approved', '0') === '1']);

        case 'list':
            require_perm('chro.cases.view');
            [$hid, $hp] = case_hidden_sql('c');
            $where = [$hid];
            $params = $hp;
            $st = (string) q('Status1', 'open');
            if ($st === 'open') {
                $where[] = "c.Status1 <> 'Closed'";
            } elseif (in_array($st, CASE_STATUSES, true)) {
                $where[] = 'c.Status1 = ?';
                $params[] = $st;
            }
            if (in_array(q('Type1'), CASE_TYPES, true)) {
                $where[] = 'c.Type1 = ?';
                $params[] = q('Type1');
            }
            $p = list_paging(['opened' => 'c.CASdate1', 'status' => 'c.Status1', 'response' => 'c.Response1'], 'c.CASid1 DESC');
            // the list shows no allegation text; opening a case is the audited view
            $res = paged('c.CASid1, c.EMPid1, c.Type1, c.Stage1, c.Incident1, c.Notice1, c.Response1, c.Hearing1, c.Decided1, c.Status1, c.CASdate1, e.Code1, e.Division1, u.Unamefull1',
                'FROM chro_cases_tb1 c JOIN chro_employees_tb1 e ON e.EMPid1 = c.EMPid1 JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 WHERE ' . implode(' AND ', $where), $params, $p);
            json_out($res + ['policyApproved' => setting('chro.policy_approved', '0') === '1']);

        case 'get':
            require_perm('chro.cases.view');
            $c = case_get(req_id());
            audit('VIEW', 'chro_cases_tb1:' . $c['CASid1'], null, ['by' => $user['Utype1']]);
            $c['files'] = case_files((int) $c['CASid1']);
            $c['minResponse'] = $c['Notice1'] ? date('Y-m-d', strtotime($c['Notice1'] . ' +5 days')) : null;
            $c['responseOverdue'] = $c['Status1'] === 'Notice Served' && $c['Response1'] && $c['Response1'] < date('Y-m-d');
            $c['policyApproved'] = setting('chro.policy_approved', '0') === '1';
            $c['priorCases'] = db_all('SELECT CASid1, Type1, Stage1, Status1, Decided1 FROM chro_cases_tb1 WHERE EMPid1 = ? AND CASid1 <> ? ORDER BY CASid1 DESC', [$c['EMPid1'], $c['CASid1']]);
            json_out($c);

        case 'create':
            require_perm('chro.cases.manage');
            $v = validate($in, [
                'EMPid1' => ['int', 1, null, true], 'Type1' => ['enum', CASE_TYPES, true], 'Stage1' => ['int', 1, 5, false],
                'Incident1' => ['date', false], 'Allegation1' => ['text', 8000, true], 'Investigate' => ['bool'],
            ]);
            religion_guard($v, ['Allegation1']);
            $e = emp_get((int) $v['EMPid1']);
            if ((int) $e['AccountUid1'] === me_id()) {
                json_error('A CASE ABOUT YOURSELF IS OPENED BY ANOTHER CASE HANDLER', 403);
            }
            if (!empty($v['Incident1']) && $v['Incident1'] > date('Y-m-d')) {
                json_error('INCIDENT1 IS IN THE FUTURE', 422);
            }
            $row = ['Uid1' => me_id(), 'EMPid1' => (int) $v['EMPid1'], 'Type1' => $v['Type1'], 'Stage1' => $v['Type1'] === 'Discipline' ? ($v['Stage1'] ?? null) : null,
                'Incident1' => $v['Incident1'] ?? null, 'Allegation1' => $v['Allegation1'], 'Status1' => !empty($v['Investigate']) ? 'Investigating' : 'Open'];
            $id = db_insert('chro_cases_tb1', $row);
            audit('CREATE', "chro_cases_tb1:$id", null, $row);
            json_out(['CASid1' => $id]);

        case 'report':
            // any employee: a concern to HR. Harassment, fraud and safety reports bypass the supervisor.
            $emp = my_emp_id() ?? json_error('NO EMPLOYEE RECORD FOR THIS ACCOUNT // EMAIL THE CHRO', 409);
            $v = validate($in, ['Kind' => ['enum', ['Harassment', 'Fraud', 'Safety', 'Workload', 'Conflict', 'Retaliation', 'Other'], true], 'Allegation1' => ['text', 8000, true], 'Incident1' => ['date', false]]);
            religion_guard($v, ['Allegation1']);
            $row = ['Uid1' => me_id(), 'EMPid1' => $emp, 'Type1' => in_array($v['Kind'], ['Conflict', 'Workload'], true) ? 'Relations' : 'Grievance', 'Stage1' => null,
                'Incident1' => $v['Incident1'] ?? null, 'Allegation1' => strtoupper($v['Kind']) . ': ' . $v['Allegation1'], 'Status1' => 'Open'];
            $id = db_insert('chro_cases_tb1', $row);
            audit('CREATE', "chro_cases_tb1:$id", null, ['Type1' => $row['Type1'], 'Status1' => 'Open', 'via' => 'employee report']);
            if (in_array($v['Kind'], ['Retaliation', 'Harassment', 'Fraud', 'Safety'], true)) {
                task_create('ISSUE', 'chro', "chro_cases_tb1:$id", strtoupper($v['Kind']) . ' REPORT // CASE-' . $id . ' (bypasses the supervisor)', null, 'CHRO', add_business_days(date('Y-m-d'), 1), 3);
            }
            json_out(['CASid1' => $id, 'message' => 'RECEIVED BY HR // YOUR SUPERVISOR CANNOT SEE THIS REPORT']);

        case 'stage_set':
            require_perm('chro.cases.manage');
            $c = case_get(req_id());
            if ($c['Type1'] !== 'Discipline' || in_array($c['Status1'], ['Decided', 'Closed'], true)) {
                json_error('STAGE APPLIES TO OPEN DISCIPLINE CASES', 409);
            }
            $v = validate($in, ['Stage1' => ['int', 1, 5, true], 'Note1' => ['text', 2000, true]]);
            religion_guard($v, ['Note1']);
            set_case($c, ['Stage1' => $v['Stage1']], 'UPDATE', ['reason' => $v['Note1'], 'note' => 'Stages are not automatic: severity, evidence, history and the law decide']);
            json_out(['Stage1' => $v['Stage1']]);

        case 'investigate':
            require_perm('chro.cases.manage');
            $c = case_get(req_id());
            if ($c['Status1'] !== 'Open') {
                json_error('ONLY OPEN CASES MOVE TO INVESTIGATING', 409);
            }
            set_case($c, ['Status1' => 'Investigating']);
            json_out(['Status1' => 'Investigating']);

        case 'notice':
            // first written notice (NTE): the employee gets at least 5 calendar days to respond
            require_perm('chro.cases.manage');
            $c = case_get(req_id());
            if ($c['Type1'] !== 'Discipline' || $c['Status1'] !== 'Investigating') {
                json_error('THE FIRST NOTICE IS SERVED ON A DISCIPLINE CASE UNDER INVESTIGATION', 409);
            }
            $v = validate($in, ['Notice1' => ['date', true], 'Response1' => ['date', true]]);
            if ($v['Notice1'] > date('Y-m-d')) {
                json_error('RECORD THE NOTICE WHEN IT IS SERVED (NOTICE1 IS IN THE FUTURE)', 422);
            }
            $min = date('Y-m-d', strtotime($v['Notice1'] . ' +5 days'));
            if ($v['Response1'] < $min) {
                json_error("RESPONSE DUE MUST BE AT LEAST 5 CALENDAR DAYS AFTER THE NOTICE ($min OR LATER)", 422);
            }
            if (case_files((int) $c['CASid1']) < 1) {
                json_error('UPLOAD THE INCIDENT REPORT / EVIDENCE AND THE FIRST WRITTEN NOTICE FIRST', 409);
            }
            set_case($c, ['Status1' => 'Notice Served', 'Notice1' => $v['Notice1'], 'Response1' => $v['Response1']]);
            json_out(['Status1' => 'Notice Served']);

        case 'response':
            require_perm('chro.cases.manage');
            $c = case_get(req_id());
            if ($c['Status1'] !== 'Notice Served') {
                json_error('NO NOTICE IS WAITING FOR A RESPONSE', 409);
            }
            $v = validate($in, ['Received' => ['bool'], 'Note1' => ['text', 4000, true]]);
            religion_guard($v, ['Note1']);
            if (empty($v['Received']) && $c['Response1'] >= date('Y-m-d')) {
                json_error('THE RESPONSE PERIOD RUNS UNTIL ' . $c['Response1'] . ' // WAIT BEFORE RECORDING NO RESPONSE', 409);
            }
            set_case($c, ['Status1' => 'Response Received'], 'STATUS', ['received' => (int) !empty($v['Received']), 'summary' => $v['Note1']]);
            db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => 'chro_cases_tb1:' . $c['CASid1'], 'Type1' => 'Timeline', 'Body1' => (empty($v['Received']) ? 'NO RESPONSE BY ' . $c['Response1'] . ': ' : 'RESPONSE RECEIVED: ') . $v['Note1'], 'Visible1' => 0]);
            json_out(['Status1' => 'Response Received']);

        case 'hearing':
            require_perm('chro.cases.manage');
            $c = case_get(req_id());
            if ($c['Status1'] !== 'Response Received') {
                json_error('A HEARING FOLLOWS THE RESPONSE', 409);
            }
            $v = validate($in, ['Hearing1' => ['date', true], 'Note1' => ['text', 2000, true]]);
            religion_guard($v, ['Note1']);
            set_case($c, ['Status1' => 'Hearing', 'Hearing1' => $v['Hearing1']], 'STATUS', ['why' => $v['Note1']]);
            json_out(['Status1' => 'Hearing']);

        case 'decide':
            require_any(['chro.cases.decide', 'chro.cases.manage']);
            $c = case_get(req_id());
            $disc = $c['Type1'] === 'Discipline';
            if ($disc) {
                require_perm('chro.cases.decide');
            }
            if ((int) $c['Uid1'] === me_id() && $disc) {
                json_error('THE PERSON WHO OPENED THE CASE DOES NOT DECIDE IT', 403);
            }
            if ((int) db_val('SELECT AccountUid1 FROM chro_employees_tb1 WHERE EMPid1 = ?', [$c['EMPid1']]) === me_id()) {
                json_error('NOT ALLOWED', 403);
            }
            $v = validate($in, ['Decision1' => ['text', 8000, true], 'HearingNeeded' => ['bool']]);
            religion_guard($v, ['Decision1']);
            if ($disc && (int) $c['Stage1'] !== 1) {
                // no decision on accusation alone: notice, response (or its lapse), hearing when needed
                if (!in_array($c['Status1'], ['Response Received', 'Hearing'], true)) {
                    json_error('DUE PROCESS: SERVE THE FIRST NOTICE AND RECORD THE RESPONSE (OR ITS LAPSE) BEFORE A DECISION', 409);
                }
                if (!empty($v['HearingNeeded']) && $c['Status1'] !== 'Hearing') {
                    json_error('A HEARING IS NEEDED (REQUESTED IN WRITING, FACTS DISPUTED OR RULES REQUIRE IT) // SCHEDULE IT FIRST', 409);
                }
                if ($c['Status1'] === 'Hearing' && $c['Hearing1'] > date('Y-m-d')) {
                    json_error('THE HEARING IS ON ' . $c['Hearing1'] . ' // DECIDE AFTER IT', 409);
                }
                if (case_files((int) $c['CASid1']) < 2) {
                    json_error('UPLOAD THE SECOND WRITTEN NOTICE (FINDINGS AND DECISION) TO THE CASE FILES FIRST', 409);
                }
            } elseif (!in_array($c['Status1'], ['Open', 'Investigating', 'Response Received', 'Hearing'], true)) {
                json_error('CASE IS ' . strtoupper($c['Status1']), 409);
            }
            set_case($c, ['Status1' => 'Decided', 'Decision1' => $v['Decision1'], 'DecideUid1' => me_id(), 'Decided1' => date('Y-m-d')], 'APPROVE', ['hearingNeeded' => (int) !empty($v['HearingNeeded'])]);
            $msg = $disc && (int) $c['Stage1'] === 5
                ? 'DECIDED // IF THE DECISION IS DISMISSAL, START SEPARATION (JUST CAUSE) IN 09 // SEPARATION; THE SYSTEM NEVER SEPARATES ANYONE BY ITSELF'
                : 'DECIDED';
            json_out(['Status1' => 'Decided', 'message' => $msg]);

        case 'close':
            require_perm('chro.cases.manage');
            $c = case_get(req_id());
            if ($c['Status1'] !== 'Decided') {
                json_error('ONLY DECIDED CASES ARE CLOSED', 409);
            }
            $note = validate($in, ['Note1' => ['text', 2000, true]])['Note1'];
            religion_guard(['Note1' => $note], ['Note1']);
            set_case($c, ['Status1' => 'Closed'], 'STATUS', ['note' => $note]);
            json_out(['Status1' => 'Closed']);

        case 'retaliation':
            // retaliation concerns go to the CHRO (L3), whatever the case status
            require_perm('chro.cases.manage');
            $c = case_get(req_id());
            $note = validate($in, ['Note1' => ['text', 2000, true]])['Note1'];
            religion_guard(['Note1' => $note], ['Note1']);
            $id = task_create('ISSUE', 'chro', 'chro_cases_tb1:' . $c['CASid1'], 'RETALIATION CONCERN // CASE-' . $c['CASid1'], null, 'CHRO', add_business_days(date('Y-m-d'), 1), 3, $note);
            json_out(['TSKid1' => $id]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
