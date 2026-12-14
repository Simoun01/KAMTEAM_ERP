<?php
// CHRO People Desk - 06 // WORKFORCE ALLOCATION (Workforce Planner proposes; the CHRO approves).
// WORKFORCE tasks come from COO projects (coo -> chro). Availability = WeeklyHrs1 minus planned hours in
// coo_allocations_tb1 minus approved leave over the next 4 weeks. Approval writes the assigned people into
// Note1 and sets the task Approved. No one free -> RECRUIT -> a Draft requisition (CHRO approves it).
declare(strict_types=1);
const APP_SYSTEM = 'chro';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_chro.php';

$user = require_login();

function wf_task(int $id): array
{
    $t = task_get($id);
    if (!$t || $t['Type1'] !== 'WORKFORCE' || $t['ToSys1'] !== 'chro') {
        json_error('NOT A WORKFORCE REQUEST', 404);
    }
    return $t;
}

/** Division named in the COO request ("roles BIZSYS specialists x3 ..."), else the package's lead division. */
function wf_division(array $t, ?array $prj): ?string
{
    foreach (DIVISIONS as $d) {
        if (preg_match('/\b' . $d . '\b/', (string) $t['Note1'] . ' ' . (string) $t['Title1'])) {
            return $d;
        }
    }
    $lead = ['P01' => 'SEARCH', 'P02' => 'SEARCH', 'P03' => 'BIZSYS', 'P04' => 'DIGMKT', 'P05' => 'SOFTWARE', 'P06' => 'INTSYS', CUSTOM_PKG => 'BIZSYS'];
    return $prj ? ($lead[$prj['Package1']] ?? null) : null;
}

/** Availability over the 4 weeks from this Monday. */
function availability(?string $division): array
{
    $mon = date('Y-m-d', strtotime('monday this week'));
    $end = date('Y-m-d', strtotime("$mon +27 days"));
    $params = [$mon, $end, $end, $mon];
    $where = "e.Status1 IN ('Active','Onboarding','Pre-boarding') AND e.Type1 <> 'Contractor'";
    if ($division) {
        $where .= ' AND e.Division1 = ?';
        $params[] = $division;
    }
    $rows = db_all("SELECT e.EMPid1, e.Code1, e.Title1, e.Division1, e.Status1, e.WeeklyHrs1, e.Start1, e.AccountUid1, u.Unamefull1,
                           COALESCE((SELECT SUM(a.Hours1) FROM coo_allocations_tb1 a WHERE a.WorkerUid1 = e.AccountUid1 AND a.Week1 BETWEEN ? AND ?), 0) AS allocated,
                           (SELECT GROUP_CONCAT(CONCAT(l.Type1, ' ', l.Start1, '..', l.End1) SEPARATOR '; ') FROM chro_leave_tb1 l WHERE l.EMPid1 = e.EMPid1 AND l.Status1 = 'Approved' AND l.Start1 <= ? AND l.End1 >= ?) AS leaveText
                      FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 WHERE $where ORDER BY e.Division1, u.Unamefull1", $params);
    foreach ($rows as &$r) {
        $leaveDays = 0;
        foreach (db_all("SELECT Start1, End1 FROM chro_leave_tb1 WHERE EMPid1 = ? AND Status1 = 'Approved' AND Start1 <= ? AND End1 >= ?", [$r['EMPid1'], $end, $mon]) as $l) {
            $leaveDays += count(working_days(max($l['Start1'], $mon), min($l['End1'], $end)));
        }
        $notYet = $r['Start1'] > $mon ? count(working_days($mon, date('Y-m-d', strtotime($r['Start1'] . ' -1 day')))) : 0;
        // hundredths of an hour (integer math, no floats)
        $cap = (int) round((float) $r['WeeklyHrs1'] * 100) * 4;
        $perDay = intdiv((int) round((float) $r['WeeklyHrs1'] * 100), 5);
        $free = $cap - (int) round((float) $r['allocated'] * 100) - ($leaveDays + $notYet) * $perDay;
        $r['capacity'] = number_format($cap / 100, 2, '.', '');
        $r['leaveDays'] = $leaveDays;
        $r['free'] = number_format($free / 100, 2, '.', '');
        $r['utilPct'] = $cap ? (int) round(((int) round((float) $r['allocated'] * 100)) * 100 / $cap) : null;
    }
    unset($r);
    usort($rows, fn ($x, $y) => (float) $y['free'] <=> (float) $x['free']);
    return ['from' => $mon, 'to' => $end, 'rows' => $rows];
}

function names_for(array $empIds): array
{
    $empIds = array_values(array_unique(array_map('intval', $empIds)));
    if (!$empIds || count($empIds) > 30) {
        json_error('PICK 1 TO 30 PEOPLE', 422);
    }
    $in = implode(',', array_fill(0, count($empIds), '?'));
    $rows = db_all("SELECT e.EMPid1, e.Code1, u.Unamefull1 FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 WHERE e.EMPid1 IN ($in) AND e.Status1 NOT IN ('Exited','Offboarding')", $empIds);
    if (count($rows) !== count($empIds)) {
        json_error('SOMEONE PICKED IS NOT A CURRENT EMPLOYEE', 422);
    }
    return $rows;
}

try {
    $a = action(['list', 'get', 'availability'], ['propose', 'approve', 'reject', 'recruit']);
    require_any(['chro.workforce.propose', 'chro.workforce.approve']);
    $in = input();

    switch ($a) {
        case 'list':
            $st = (string) q('Status1', 'Open');
            $where = "t.Type1 = 'WORKFORCE' AND t.ToSys1 = 'chro'";
            $params = [];
            if (in_array($st, TASK_STATUSES, true)) {
                $where .= ' AND t.Status1 = ?';
                $params[] = $st;
            }
            $p = list_paging(['due' => 't.Due1', 'created' => 't.TSKdate1'], 't.Due1 DESC');
            $res = paged("t.*, p.Code1 AS PrjCode, p.Name1 AS PrjName, p.Package1, p.Start1 AS PrjStart, p.Status1 AS PrjStatus, u.Unamefull1 AS FromName, d.Unamefull1 AS DoneName,
                          (SELECT COUNT(*) FROM notes_tb1 n WHERE n.Ref1 = CONCAT('tasks_tb1:', t.TSKid1) AND n.Body1 LIKE 'PROPOSED:%') AS proposals",
                "FROM tasks_tb1 t JOIN users_tb1 u ON u.Uid1 = t.Uid1 LEFT JOIN users_tb1 d ON d.Uid1 = t.DoneUid1
                 LEFT JOIN coo_projects_tb1 p ON t.Ref1 = CONCAT('coo_projects_tb1:', p.PRJid1) WHERE $where", $params, $p);
            json_out($res);

        case 'get':
            $t = wf_task(req_id());
            $prj = str_starts_with($t['Ref1'], 'coo_projects_tb1:') ? db_one('SELECT p.PRJid1, p.Code1, p.Name1, p.Package1, p.Start1, p.Due1, p.Status1, p.BudgetHrs1, pm.Unamefull1 AS PmName, ' . PROJECT_PKG_NAME . ' AS PackageName
                  FROM coo_projects_tb1 p JOIN users_tb1 pm ON pm.Uid1 = p.PmUid1 LEFT JOIN cgo_services_tb1 s ON s.Code1 = p.Package1 WHERE p.PRJid1 = ?', [(int) substr($t['Ref1'], 17)]) : null;
            $div = wf_division($t, $prj);
            $proposals = db_all("SELECT n.NOTid1, n.Body1, n.NOTdate1, u.Unamefull1 AS Author FROM notes_tb1 n JOIN users_tb1 u ON u.Uid1 = n.Uid1
                                  WHERE n.Ref1 = ? AND n.Body1 LIKE 'PROPOSED:%' ORDER BY n.NOTid1 DESC", ['tasks_tb1:' . $t['TSKid1']]);
            foreach ($proposals as &$pp) {
                $pp['EMPids'] = preg_match('/\[EMP:([\d,]+)\]/', $pp['Body1'], $m) ? array_map('intval', explode(',', $m[1])) : [];
            }
            unset($pp);
            json_out(['task' => $t, 'project' => $prj, 'division' => $div, 'availability' => availability(q('all') ? null : $div), 'proposals' => $proposals]);

        case 'availability':
            $d = q('Division1');
            json_out(availability(in_array($d, DIVISIONS, true) ? $d : null));

        case 'propose':
            require_perm('chro.workforce.propose');
            $t = wf_task(req_id());
            if ($t['Status1'] !== 'Open') {
                json_error('REQUEST ALREADY ' . strtoupper($t['Status1']), 409);
            }
            $v = validate($in, ['Note1' => ['text', 1000, false]]);
            religion_guard($v, ['Note1']);
            $people = names_for((array) ($in['EMPids'] ?? []));
            if (!$people) {
                json_error('PICK AT LEAST ONE PERSON', 422);
            }
            $body = 'PROPOSED: ' . implode(', ', array_map(fn ($r) => $r['Unamefull1'] . ' (' . $r['Code1'] . ')', $people))
                . ' [EMP:' . implode(',', array_column($people, 'EMPid1')) . ']' . (!empty($v['Note1']) ? "\n" . $v['Note1'] : '');
            $id = db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => 'tasks_tb1:' . $t['TSKid1'], 'Type1' => 'Comment', 'Body1' => $body, 'Visible1' => 0]);
            audit('CREATE', "notes_tb1:$id", null, ['Ref1' => 'tasks_tb1:' . $t['TSKid1'], 'proposal' => array_column($people, 'EMPid1')]);
            json_out(['NOTid1' => $id]);

        case 'approve':
            // Approval matrix: workforce allocation -> CHRO
            require_perm('chro.workforce.approve');
            $t = wf_task(req_id());
            $v = validate($in, ['Note1' => ['text', 1000, false]]);
            religion_guard($v, ['Note1']);
            $people = names_for((array) ($in['EMPids'] ?? []));
            if (!$people) {
                json_error('PICK AT LEAST ONE PERSON', 422);
            }
            $note = 'People: ' . implode(', ', array_map(fn ($r) => $r['Unamefull1'] . ' (' . $r['Code1'] . ')', $people)) . (!empty($v['Note1']) ? ' | ' . $v['Note1'] : '');
            json_out(task_set_status((int) $t['TSKid1'], 'Approved', $note));

        case 'reject':
            require_perm('chro.workforce.approve');
            $t = wf_task(req_id());
            $note = validate($in, ['Note1' => ['text', 1000, true]])['Note1'];
            religion_guard(['Note1' => $note], ['Note1']);
            json_out(task_set_status((int) $t['TSKid1'], 'Rejected', 'NOT ALLOCATED: ' . $note));

        case 'recruit':
            // "Staff available? No -> Recruitment": a Draft requisition the CHRO approves in 04 // RECRUITMENT
            $t = wf_task(req_id());
            $v = validate($in, ['Title1' => ['str', 100, true], 'Division1' => ['enum', DIVISIONS, true], 'TargetStart1' => ['date', false]]);
            $row = ['Uid1' => me_id(), 'Title1' => $v['Title1'], 'Division1' => $v['Division1'], 'Reason1' => 'New', 'TargetStart1' => $v['TargetStart1'] ?? null, 'Status1' => 'Draft'];
            $id = db_insert('chro_requisitions_tb1', $row);
            audit('CREATE', "chro_requisitions_tb1:$id", null, $row + ['from' => 'tasks_tb1:' . $t['TSKid1']]);
            db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => "chro_requisitions_tb1:$id", 'Type1' => 'Comment', 'Body1' => 'Raised from WORKFORCE request TSK-' . $t['TSKid1'] . ' (' . $t['Ref1'] . '): no available staff.', 'Visible1' => 0]);
            db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => 'tasks_tb1:' . $t['TSKid1'], 'Type1' => 'Blocker', 'Body1' => "RECRUIT: requisition REQ-$id drafted ({$v['Title1']}, {$v['Division1']}) for CHRO approval.", 'Visible1' => 0]);
            json_out(['REQid1' => $id]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
