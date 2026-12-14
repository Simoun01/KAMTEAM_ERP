<?php
// CHRO People Desk - 05 // EMPLOYEE ONBOARDING & TRAINING (Training Officer) + the offboarding checklist.
// Checklist = ONBOARD / OFFBOARD tasks (ToSys1 chro) from settings; ACCESS_GRANT / ACCESS_REVOKE go to the CTO.
// An item that needs a signed document (Kind in the checklist setting) closes only when that file is on record.
// Joiners: ACCESS_GRANT at least 3 working days before Start1 (Due1 = start 08:00), else LATE NOTICE TO IT.
declare(strict_types=1);
const APP_SYSTEM = 'chro';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_chro.php';

$user = require_login();

/** The checklist item behind a task title (to know which file Kind it needs). */
function item_for(array $t): ?array
{
    $list = $t['Type1'] === 'ONBOARD' ? onboard_checklist() : (setting_json('chro.checklist.offboard', []) ?: []);
    foreach ($list as $item) {
        if (str_ends_with((string) $t['Title1'], ': ' . $item['title'])) {
            return $item;
        }
    }
    return null;
}

function assigned_to_me(array $t, array $user): bool
{
    return (int) $t['AssignUid1'] === me_id() || ($t['AssignUid1'] === null && ($t['AssignType1'] === $user['Utype1'] || in_array($t['AssignType1'], $user['titles'] ?? [], true)));
}

try {
    $a = action(['board', 'checklist', 'training'], ['item_done', 'access_grant']);
    $in = input();

    switch ($a) {
        case 'board':
            require_perm('chro.onboarding.view');
            $rows = db_all("SELECT e.EMPid1, e.Code1, e.Title1, e.Division1, e.Status1, e.Start1, e.Exit1, e.ExitReason1, u.Unamefull1, u.Ustats1 AS AccountStatus1,
                                   SUM(t.Type1 IN ('ONBOARD','OFFBOARD') AND t.Status1 = 'Open') AS openItems,
                                   SUM(t.Type1 IN ('ONBOARD','OFFBOARD') AND t.Status1 = 'Done') AS doneItems,
                                   SUM(t.Type1 IN ('ONBOARD','OFFBOARD') AND t.Status1 = 'Open' AND t.Due1 < NOW()) AS lateItems,
                                   MAX(CASE WHEN t.Type1 = 'ACCESS_GRANT' THEN CONCAT(t.Status1, '|', t.Title1) END) AS accessGrant,
                                   MAX(CASE WHEN t.Type1 = 'ACCESS_REVOKE' THEN CONCAT(t.Status1, '|', t.Title1) END) AS accessRevoke,
                                   EXISTS (SELECT 1 FROM files_tb1 f WHERE f.Ref1 = CONCAT('chro_employees_tb1:', e.EMPid1) AND f.Kind1 = 'IT Acknowledgment') AS itAck
                              FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
                              LEFT JOIN tasks_tb1 t ON t.Ref1 = CONCAT('chro_employees_tb1:', e.EMPid1) AND t.Type1 IN ('ONBOARD','OFFBOARD','ACCESS_GRANT','ACCESS_REVOKE')
                             WHERE e.Status1 IN ('Pre-boarding','Onboarding','Offboarding') OR (e.Status1 = 'Active' AND e.Start1 >= DATE_SUB(CURDATE(), INTERVAL 90 DAY))
                             GROUP BY e.EMPid1, u.Uid1 ORDER BY FIELD(e.Status1,'Offboarding','Pre-boarding','Onboarding','Active'), e.Start1");
            foreach ($rows as &$r) {
                foreach (['accessGrant', 'accessRevoke'] as $k) {
                    if ($r[$k]) {
                        [$st, $title] = explode('|', $r[$k], 2);
                        $r[$k] = ['Status1' => $st, 'late' => str_contains($title, 'LATE NOTICE') ? 1 : 0, 'urgent' => str_contains($title, 'URGENT') ? 1 : 0];
                    }
                }
                // 30/60/90-day check-ins for recent joiners
                $days = (int) floor((time() - strtotime($r['Start1'])) / 86400);
                $r['checkin'] = $r['Status1'] === 'Active' || $r['Status1'] === 'Onboarding' ? ($days >= 90 ? 90 : ($days >= 60 ? 60 : ($days >= 30 ? 30 : null))) : null;
            }
            unset($r);
            json_out($rows);

        case 'checklist':
            $id = req_id('EMPid1');
            $e = emp_get($id);
            if (!can('chro.onboarding.view') && !db_val("SELECT 1 FROM tasks_tb1 WHERE Ref1 = ? AND Status1 = 'Open' AND (AssignUid1 = ? OR AssignType1 IN (" . implode(',', array_fill(0, 1 + count($user['titles'] ?? []), '?')) . "))", array_merge(["chro_employees_tb1:$id", me_id(), $user['Utype1']], $user['titles'] ?? []))) {
                require_perm('chro.onboarding.view');
            }
            $tasks = db_all("SELECT t.*, d.Unamefull1 AS DoneName FROM tasks_tb1 t LEFT JOIN users_tb1 d ON d.Uid1 = t.DoneUid1
                              WHERE t.Ref1 = ? AND t.Type1 IN ('ONBOARD','OFFBOARD','ACCESS_GRANT','ACCESS_REVOKE','FINAL_PAY','COE') ORDER BY t.TSKid1", ["chro_employees_tb1:$id"]);
            foreach ($tasks as &$t) {
                $item = in_array($t['Type1'], ['ONBOARD', 'OFFBOARD'], true) ? item_for($t) : null;
                $t['needsKind'] = $item['kind'] ?? null;
                $t['hasFile'] = $t['needsKind'] ? has_emp_file($id, $t['needsKind']) : null;
                $t['mine'] = assigned_to_me($t, $user) ? 1 : 0;
            }
            unset($t);
            json_out(['employee' => ['EMPid1' => $id, 'Code1' => $e['Code1'], 'Title1' => $e['Title1'], 'Division1' => $e['Division1'], 'Status1' => $e['Status1'], 'Start1' => $e['Start1'],
                'Exit1' => $e['Exit1'], 'Unamefull1' => $e['Unamefull1'], 'AccountStatus1' => $e['AccountStatus1']], 'tasks' => $tasks]);

        case 'training':
            require_perm('chro.onboarding.view');
            json_out(db_all("SELECT f.FILid1, f.Name1, f.Expires1, f.FILdate1, e.EMPid1, e.Code1, e.Division1, u.Unamefull1 FROM files_tb1 f
                               JOIN chro_employees_tb1 e ON f.Ref1 = CONCAT('chro_employees_tb1:', e.EMPid1) JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
                              WHERE f.Kind1 = 'Certificate' ORDER BY f.FILdate1 DESC LIMIT 300"));

        case 'item_done':
            $t = task_get(req_id());
            if (!$t || !in_array($t['Type1'], ['ONBOARD', 'OFFBOARD'], true)) {
                json_error('NOT A CHECKLIST ITEM', 422);
            }
            if (!can('chro.onboarding.manage') && !assigned_to_me($t, $user)) {
                json_error('NOT ASSIGNED TO YOU', 403);
            }
            $note = validate($in, ['Note1' => ['text', 2000, false]])['Note1'] ?? null;
            religion_guard(['Note1' => $note], ['Note1']);
            $item = item_for($t);
            $empId = (int) substr($t['Ref1'], strlen('chro_employees_tb1:'));
            if (!empty($item['kind']) && !has_emp_file($empId, $item['kind'])) {
                json_error('UPLOAD THE SIGNED ' . strtoupper($item['kind']) . ' FILE TO THE EMPLOYEE RECORD FIRST', 409);
            }
            json_out(task_set_status((int) $t['TSKid1'], 'Done', $note));

        case 'access_grant':
            require_perm('chro.onboarding.manage');
            $e = emp_get(req_id('EMPid1'));
            if (!in_array($e['Status1'], ['Pre-boarding', 'Onboarding'], true)) {
                json_error('JOINERS ONLY // MOVERS GET A ROLE-CHANGE GRANT WHEN THE PROFILE CHANGES', 409);
            }
            if (db_val("SELECT 1 FROM tasks_tb1 WHERE Type1 = 'ACCESS_GRANT' AND Ref1 = ? AND Status1 IN ('Open','Done')", ['chro_employees_tb1:' . $e['EMPid1']])) {
                json_error('AN ACCESS_GRANT ALREADY EXISTS FOR THIS JOINER', 409);
            }
            json_out(['TSKid1' => access_grant_task($e)]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
