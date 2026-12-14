<?php
// CHRO People Desk - 01 // EMPLOYEES: directory, profile, org chart, document expiry + probation alerts,
// successors (Policy 20), movers (ACCESS_GRANT role change), private data (Restricted, audited REVEAL),
// pay (CHRO, CFO, CEO; history = audit rows on chro_private_tb1).
declare(strict_types=1);
const APP_SYSTEM = 'chro';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_chro.php';

$user = require_login();

// Encrypted columns grow ~1.4x + 43 chars: these limits keep the sealed value inside VARCHAR(255) / (500).
const PRIVATE_RULES = [
    'SSS1' => ['str', 40, false], 'PhilHealth1' => ['str', 40, false], 'PagIbig1' => ['str', 40, false], 'TIN1' => ['str', 40, false],
    'Bank1' => ['str', 100, false], 'BankAcct1' => ['str', 40, false], 'Birth1' => ['date', false],
    'Address1' => ['str', 300, false], 'Emergency1' => ['str', 300, false],
];

/** Would setting $mgr as manager of $id create a loop? */
function manager_loop(int $id, int $mgr): bool
{
    $seen = 0;
    while ($mgr && $seen++ < 50) {
        if ($mgr === $id) {
            return true;
        }
        $mgr = (int) db_val('SELECT ManagerEMPid1 FROM chro_employees_tb1 WHERE EMPid1 = ?', [$mgr]);
    }
    return false;
}

function prv_row(int $empId): ?array
{
    return db_one('SELECT * FROM chro_private_tb1 WHERE EMPid1 = ?', [$empId]);
}

try {
    $a = action(
        ['list', 'get', 'orgchart', 'alerts', 'pay', 'pick'],
        ['create', 'update', 'account_update', 'reveal', 'private_set', 'pay_set', 'status', 'regularize', 'position_request']
    );
    $in = input();

    switch ($a) {
        case 'list':
            require_perm('chro.employees.view');
            $p = list_paging(['code' => 'e.Code1', 'name' => 'u.Unamefull1', 'title' => 'e.Title1', 'division' => 'e.Division1', 'start' => 'e.Start1', 'status' => 'e.Status1'], 'u.Unamefull1 ASC');
            $where = ['1 = 1'];
            $params = [];
            $status = (string) q('Status1', 'current');
            if ($status === 'current') {
                $where[] = "e.Status1 <> 'Exited'";
            } elseif (in_array($status, EMP_STATUSES, true)) {
                $where[] = 'e.Status1 = ?';
                $params[] = $status;
            }
            foreach (['Division1' => DIVISIONS, 'Type1' => EMP_TYPES] as $f => $allowed) {
                if (in_array(q($f), $allowed, true)) {
                    $where[] = "e.$f = ?";
                    $params[] = q($f);
                }
            }
            if ($m = q_int('ManagerEMPid1')) {
                $where[] = 'e.ManagerEMPid1 = ?';
                $params[] = $m;
            }
            if (q('flag') === 'probation') {
                $where[] = "e.Type1 = 'Probationary' AND e.Probation1 IS NOT NULL AND e.Probation1 <= DATE_ADD(CURDATE(), INTERVAL 30 DAY) AND e.Status1 <> 'Exited'";
            } elseif (q('flag') === 'nosuccessor') {
                $where[] = "e.KeyRole1 = 1 AND e.SuccessorEMPid1 IS NULL AND e.Status1 <> 'Exited'";
            }
            if (($s = trim((string) q('q', ''))) !== '') {
                $where[] = '(u.Unamefull1 LIKE ? OR e.Code1 LIKE ? OR e.Title1 LIKE ?)';
                array_push($params, "%$s%", "%$s%", "%$s%");
            }
            json_out(paged(
                'e.EMPid1, e.Code1, e.Title1, e.Division1, e.Type1, e.Status1, e.Start1, e.Probation1, e.Exit1, e.KeyRole1, e.SuccessorEMPid1, e.ManagerEMPid1, e.WeeklyHrs1,
                 u.Unamefull1, u.Uemail1, u.Ustats1 AS AccountStatus1, mu.Unamefull1 AS ManagerName',
                'FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
                 LEFT JOIN chro_employees_tb1 m ON m.EMPid1 = e.ManagerEMPid1 LEFT JOIN users_tb1 mu ON mu.Uid1 = m.AccountUid1
                 WHERE ' . implode(' AND ', $where),
                $params,
                $p
            ));

        case 'pick':
            // small picker list (managers, successors, workforce): current employees only
            require_any(['chro.employees.view', 'chro.workforce.propose', 'chro.cases.manage', 'chro.performance.manage', 'chro.leave.approve', 'chro.attendance.manage']);
            [$sc, $sp] = can('chro.employees.view') || hr_wide() ? ['1 = 1', []] : emp_scope('e.EMPid1');
            json_out(db_all("SELECT e.EMPid1, e.Code1, e.Title1, e.Division1, e.Status1, e.AccountUid1, u.Unamefull1 FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
                              WHERE e.Status1 <> 'Exited' AND $sc ORDER BY u.Unamefull1", $sp));

        case 'get':
            $id = req_id();
            if (!can('chro.employees.view') && !(can('chro.onboarding.view') && db_val("SELECT 1 FROM chro_employees_tb1 WHERE EMPid1 = ? AND Status1 IN ('Pre-boarding','Onboarding','Offboarding')", [$id]))) {
                require_perm('chro.employees.view');
            }
            $e = emp_get($id);
            $e['ManagerName'] = $e['ManagerEMPid1'] ? db_val('SELECT u.Unamefull1 FROM chro_employees_tb1 m JOIN users_tb1 u ON u.Uid1 = m.AccountUid1 WHERE m.EMPid1 = ?', [$e['ManagerEMPid1']]) : null;
            $e['SuccessorName'] = $e['SuccessorEMPid1'] ? db_val('SELECT u.Unamefull1 FROM chro_employees_tb1 s JOIN users_tb1 u ON u.Uid1 = s.AccountUid1 WHERE s.EMPid1 = ?', [$e['SuccessorEMPid1']]) : null;
            $e['reports'] = db_all("SELECT e.EMPid1, e.Code1, e.Title1, e.Status1, u.Unamefull1 FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 WHERE e.ManagerEMPid1 = ? AND e.Status1 <> 'Exited' ORDER BY u.Unamefull1", [$id]);
            $e['expiring'] = db_all("SELECT FILid1, Kind1, Name1, Expires1 FROM files_tb1 WHERE Ref1 = ? AND Expires1 IS NOT NULL AND Expires1 <= DATE_ADD(CURDATE(), INTERVAL 30 DAY) ORDER BY Expires1", ["chro_employees_tb1:$id"]);
            $e['probationDue'] = $e['Type1'] === 'Probationary' && $e['Probation1'] && $e['Probation1'] <= date('Y-m-d', strtotime('+30 days'));
            $e['hasItAck'] = has_emp_file($id, 'IT Acknowledgment');
            $e['hasManualAck'] = has_emp_file($id, 'Acknowledgment');
            $e['hasPrivate'] = (bool) db_val('SELECT 1 FROM chro_private_tb1 WHERE EMPid1 = ?', [$id]);
            $e['openTasks'] = db_all("SELECT TSKid1, Type1, Title1, AssignType1, Due1, Status1 FROM tasks_tb1 WHERE Ref1 = ? AND Status1 = 'Open' ORDER BY Due1", ["chro_employees_tb1:$id"]);
            $e['caseCount'] = can('chro.cases.view') ? (int) db_val('SELECT COUNT(*) FROM chro_cases_tb1 WHERE EMPid1 = ?', [$id]) : null;
            $e['extraPositions'] = array_map(fn ($x) => $x + ['active' => extra_pos_active($x)], extra_positions((int) $e['AccountUid1'], false));
            $e['positionRequests'] = emp_position_requests($id);
            $e['positionOptions'] = can('chro.employees.manage') ? array_keys(POSITION_PRESETS) : [];
            unset($e['Utype1']);
            json_out($e);

        case 'orgchart':
            require_perm('chro.employees.view');
            json_out(db_all("SELECT e.EMPid1, e.Code1, e.Title1, e.Division1, e.Status1, e.ManagerEMPid1, e.KeyRole1, e.SuccessorEMPid1, u.Unamefull1
                               FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 WHERE e.Status1 <> 'Exited' ORDER BY e.Division1, u.Unamefull1"));

        case 'alerts':
            require_perm('chro.employees.view');
            json_out([
                'expiring' => db_all("SELECT f.FILid1, f.Kind1, f.Name1, f.Expires1, e.EMPid1, e.Code1, u.Unamefull1 FROM files_tb1 f
                                        JOIN chro_employees_tb1 e ON f.Ref1 = CONCAT('chro_employees_tb1:', e.EMPid1) JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
                                       WHERE f.Expires1 IS NOT NULL AND f.Expires1 <= DATE_ADD(CURDATE(), INTERVAL 30 DAY) AND e.Status1 <> 'Exited' ORDER BY f.Expires1"),
                'probation' => db_all("SELECT e.EMPid1, e.Code1, e.Title1, e.Probation1, u.Unamefull1, DATEDIFF(e.Probation1, CURDATE()) AS daysLeft FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
                                        WHERE e.Type1 = 'Probationary' AND e.Probation1 IS NOT NULL AND e.Probation1 <= DATE_ADD(CURDATE(), INTERVAL 30 DAY) AND e.Status1 NOT IN ('Exited','Pre-boarding') ORDER BY e.Probation1"),
                'noSuccessor' => db_all("SELECT e.EMPid1, e.Code1, e.Title1, u.Unamefull1 FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
                                          WHERE e.KeyRole1 = 1 AND e.SuccessorEMPid1 IS NULL AND e.Status1 <> 'Exited' ORDER BY e.Code1"),
                'noItAck' => db_all("SELECT e.EMPid1, e.Code1, e.Title1, e.Status1, u.Unamefull1 FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
                                      WHERE e.Status1 IN ('Pre-boarding','Onboarding','Active','On Leave')
                                        AND NOT EXISTS (SELECT 1 FROM files_tb1 f WHERE f.Ref1 = CONCAT('chro_employees_tb1:', e.EMPid1) AND f.Kind1 = 'IT Acknowledgment') ORDER BY e.Code1"),
            ]);

        case 'pay':
            require_perm('chro.pay.view');
            $e = emp_get(req_id());
            $prv = prv_row((int) $e['EMPid1']);
            $hist = $prv ? db_all("SELECT a.Action1, a.Before1, a.After1, a.AUDdate1, u.Unamefull1 AS Actor FROM audit_tb1 a LEFT JOIN users_tb1 u ON u.Uid1 = a.Uid1
                                     WHERE a.Ref1 = ? AND a.Action1 IN ('PAY','REVEAL','UPDATE','CREATE') ORDER BY a.AUDid1 DESC LIMIT 100", ['chro_private_tb1:' . $prv['PRVid1']]) : [];
            audit('VIEW', $prv ? 'chro_private_tb1:' . $prv['PRVid1'] : 'chro_employees_tb1:' . $e['EMPid1'], null, ['what' => 'pay']);
            json_out(['MonthlyRate1' => $prv['MonthlyRate1'] ?? null, 'PayBasis1' => $prv['PayBasis1'] ?? null, 'PRVid1' => $prv['PRVid1'] ?? null, 'history' => $hist]);

        case 'create':
            // direct hire without a candidate record (e.g. a transfer); recruitment uses hiring.php create_employee
            require_perm('chro.employees.manage');
            $v = validate($in, [
                'Unamefull1' => ['str', 150, true], 'Uemail1' => ['email', true], 'Uname1' => ['str', 50, true], 'Title1' => ['str', 100, true],
                'Division1' => ['enum', DIVISIONS, true], 'Type1' => ['enum', EMP_TYPES, true], 'ManagerEMPid1' => ['int', 1, null, false],
                'WeeklyHrs1' => ['dec', 1, 60, false], 'ShiftStart1' => ['str', 8, false], 'ShiftEnd1' => ['str', 8, false], 'Start1' => ['date', true],
            ]);
            foreach (['ShiftStart1', 'ShiftEnd1'] as $f) {
                if (!empty($v[$f]) && !preg_match('/^([01]\d|2[0-3]):[0-5]\d(:00)?$/', $v[$f])) {
                    json_error("$f MUST BE HH:MM", 422);
                }
            }
            json_out(create_hire($v));

        case 'update':
            require_perm('chro.employees.manage');
            $e = emp_get(req_id());
            if ($e['Status1'] === 'Exited') {
                json_error('EXITED RECORDS ARE READ-ONLY // CORRECTIONS GO THROUGH THE CHRO', 409);
            }
            $v = validate($in, [
                'Title1' => ['str', 100, true], 'Division1' => ['enum', DIVISIONS, true], 'ManagerEMPid1' => ['int', 1, null, false],
                'WeeklyHrs1' => ['dec', 1, 60, false], 'ShiftStart1' => ['str', 8, false], 'ShiftEnd1' => ['str', 8, false],
                'Probation1' => ['date', false], 'KeyRole1' => ['bool'], 'SuccessorEMPid1' => ['int', 1, null, false], 'HighPerf1' => ['bool'],
            ], true);
            foreach (['ShiftStart1', 'ShiftEnd1'] as $f) {
                if (!empty($v[$f]) && !preg_match('/^([01]\d|2[0-3]):[0-5]\d(:00)?$/', $v[$f])) {
                    json_error("$f MUST BE HH:MM", 422);
                }
            }
            $id = (int) $e['EMPid1'];
            if (!empty($v['ManagerEMPid1']) && ((int) $v['ManagerEMPid1'] === $id || manager_loop($id, (int) $v['ManagerEMPid1']))) {
                json_error('MANAGER WOULD CREATE A LOOP IN THE ORG CHART', 422);
            }
            if (!empty($v['SuccessorEMPid1'])) {
                if ((int) $v['SuccessorEMPid1'] === $id) {
                    json_error('A PERSON CANNOT BE THEIR OWN SUCCESSOR', 422);
                }
                if (!db_val("SELECT 1 FROM chro_employees_tb1 WHERE EMPid1 = ? AND Status1 IN ('Active','On Leave','Onboarding')", [$v['SuccessorEMPid1']])) {
                    json_error('SUCCESSOR MUST BE A CURRENT EMPLOYEE', 422);
                }
            }
            $keys = array_keys($v);
            $before = array_intersect_key($e, array_flip($keys));
            $changes = [];
            foreach ($v as $k => $val) {
                if ((string) ($e[$k] ?? '') !== (string) ($val ?? '')) {
                    $changes[$k] = $val;
                }
            }
            if (!$changes) {
                json_out(['changed' => 0]);
            }
            $task = db_tx(function () use ($id, $changes, $before, $e) {
                db_update('chro_employees_tb1', 'EMPid1', $id, $changes);
                audit('UPDATE', "chro_employees_tb1:$id", array_intersect_key($before, $changes), $changes);
                // Movers (KT-IT-003 §3.1): title, division or manager change -> ACCESS_GRANT "role change"
                $moved = array_intersect_key($changes, ['Title1' => 1, 'Division1' => 1, 'ManagerEMPid1' => 1]);
                if ($moved && in_array($e['Status1'], ['Active', 'On Leave', 'Onboarding'], true)) {
                    $desc = [];
                    foreach ($moved as $k => $val) {
                        $desc[] = "$k " . ($e[$k] ?? '—') . ' -> ' . ($val ?? '—');
                    }
                    return access_grant_task(array_merge($e, $changes), implode('; ', $desc));
                }
                return null;
            });
            json_out(['changed' => count($changes), 'accessTask' => $task]);

        case 'position_request':
            // ADDITIONAL POSITIONS: HR asks, the CTO approves (ACCESS_GRANT). Nothing changes until the CTO approves.
            require_perm('chro.employees.manage');
            $id = req_id();
            $e = emp_get($id);
            $v = validate($in, ['Op' => ['enum', ['add', 'remove'], true], 'Title1' => ['enum', array_keys(POSITION_PRESETS), true], 'Until1' => ['date', false], 'Reason1' => ['text', 500, true]]);
            if (!in_array($e['Status1'], ['Active', 'On Leave', 'Onboarding'], true)) {
                json_error("EMPLOYEE IS {$e['Status1']} // ONLY ACTIVE, ON LEAVE OR ONBOARDING EMPLOYEES CAN HOLD POSITIONS", 409);
            }
            if ((int) $e['AccountUid1'] === me_id()) {
                json_error('NOBODY REQUESTS ACCESS FOR THEMSELVES // ASK ANOTHER HR STAFF MEMBER', 403);
            }
            $held = array_column(extra_positions((int) $e['AccountUid1']), 'title');
            foreach (emp_position_requests($id) as $r) {
                if ($r['title'] === $v['Title1']) {
                    json_error('A REQUEST FOR THIS POSITION IS ALREADY WAITING FOR THE CTO (TSK-' . $r['TSKid1'] . ')', 409);
                }
            }
            $warn = '';
            if ($v['Op'] === 'add') {
                if ($v['Title1'] === $e['Title1']) {
                    json_error('THIS IS ALREADY THEIR MAIN POSITION', 409);
                }
                if (in_array($v['Title1'], $held, true)) {
                    json_error('THEY ALREADY HOLD THIS POSITION', 409);
                }
                if (!empty($v['Until1']) && ($v['Until1'] < date('Y-m-d') || $v['Until1'] > date('Y-m-d', strtotime('+1 year')))) {
                    json_error('UNTIL MUST BE BETWEEN TODAY AND ONE YEAR AHEAD (LEAVE IT EMPTY FOR NO END DATE)', 422);
                }
                $stored = json_decode((string) db_val('SELECT Upermission1 FROM users_tb1 WHERE Uid1 = ?', [(int) $e['AccountUid1']]), true) ?: [];
                $conf = sod_new_conflicts($stored, POSITION_PRESETS[$v['Title1']]);
                if ($conf) {
                    $warn = ' // WARNING: ' . strtoupper($conf[0]['label']) . ' IS A SEPARATION-OF-DUTIES PAIR: THE CTO CAN APPROVE ONLY WITH AN APPROVED POLICY EXCEPTION';
                }
            } elseif (!in_array($v['Title1'], $held, true)) {
                json_error('THEY DO NOT HOLD THIS AS AN ADDITIONAL POSITION', 409);
            }
            $note = json_encode(['kind' => EXTRA_POS_KIND, 'op' => $v['Op'], 'title' => $v['Title1'], 'until' => $v['Op'] === 'add' ? ($v['Until1'] ?? null) : null, 'reason' => $v['Reason1'], 'empId' => $id, 'uid' => (int) $e['AccountUid1']], JSON_UNESCAPED_UNICODE);
            $label = $v['Op'] === 'add' ? 'ADD POSITION' : 'REMOVE POSITION';
            $tid = task_create('ACCESS_GRANT', 'cto', "chro_employees_tb1:$id", "$label // " . emp_label($e) . " → {$v['Title1']}" . (!empty($v['Until1']) && $v['Op'] === 'add' ? " until {$v['Until1']}" : ''), null, 'CTO', add_business_days(date('Y-m-d'), $v['Op'] === 'add' ? 2 : 1), null, $note);
            json_out(['TSKid1' => $tid, 'message' => "$label SENT TO THE CTO FOR APPROVAL (TSK-$tid)" . $warn]);

        case 'account_update':
            // CHRO may edit only the name and email of PENDING accounts (B2); the CTO owns everything else.
            require_perm('chro.employees.manage');
            $e = emp_get(req_id());
            if ($e['AccountStatus1'] !== 'Pending') {
                json_error('ONLY PENDING ACCOUNTS // ASK THE CTO TO CHANGE AN ACTIVE ACCOUNT', 409);
            }
            $v = validate($in, ['Unamefull1' => ['str', 150, true], 'Uemail1' => ['email', true]]);
            if (db_val('SELECT 1 FROM users_tb1 WHERE Uemail1 = ? AND Uid1 <> ?', [$v['Uemail1'], $e['AccountUid1']])) {
                json_error('EMAIL ALREADY BELONGS TO ANOTHER ACCOUNT', 409);
            }
            db_update('users_tb1', 'Uid1', (int) $e['AccountUid1'], $v);
            audit('UPDATE', 'users_tb1:' . $e['AccountUid1'], ['Unamefull1' => $e['Unamefull1'], 'Uemail1' => $e['Uemail1']], $v);
            json_out(['saved' => true]);

        case 'reveal':
            // Restricted data: shown on its own screen only, never exported; every reveal is audited.
            require_perm('chro.private.view');
            $e = emp_get(req_id());
            $prv = prv_row((int) $e['EMPid1']);
            if (!$prv) {
                json_out(['fields' => array_fill_keys(PRIVATE_FIELDS, null), 'seconds' => 60]);
            }
            $out = [];
            foreach (PRIVATE_FIELDS as $f) {
                $out[$f] = decrypt_field($prv[$f]);
            }
            audit('REVEAL', 'chro_private_tb1:' . $prv['PRVid1'], null, ['EMPid1' => (int) $e['EMPid1'], 'fields' => array_keys(array_filter($out, fn ($x) => $x !== null && $x !== ''))]);
            json_out(['fields' => $out, 'seconds' => 60]);

        case 'private_set':
            require_perm('chro.private.view');
            require_perm('chro.employees.manage');
            $e = emp_get(req_id());
            $v = validate($in, PRIVATE_RULES, true);
            if (!$v) {
                json_error('NOTHING TO SAVE', 422);
            }
            religion_guard($v, ['Emergency1']); // Address1 is exempt: a street name like "Church St." is not religious data
            $sealed = [];
            foreach ($v as $k => $val) {
                $sealed[$k] = $val === null || $val === '' ? null : encrypt_field((string) $val);
            }
            $prv = prv_row((int) $e['EMPid1']);
            if ($prv) {
                db_update('chro_private_tb1', 'PRVid1', (int) $prv['PRVid1'], $sealed);
                $pid = (int) $prv['PRVid1'];
            } else {
                $pid = db_insert('chro_private_tb1', ['Uid1' => me_id(), 'EMPid1' => (int) $e['EMPid1']] + $sealed);
            }
            // the values are never logged: only which fields changed
            audit('UPDATE', "chro_private_tb1:$pid", null, ['EMPid1' => (int) $e['EMPid1'], 'fields' => array_keys($sealed)]);
            json_out(['saved' => array_keys($sealed)]);

        case 'pay_set':
            require_perm('chro.pay.manage');
            $e = emp_get(req_id());
            $v = validate($in, ['MonthlyRate1' => ['money', true], 'PayBasis1' => ['enum', PAY_BASES, true], 'Note1' => ['text', 500, true]]);
            if ((float) $v['MonthlyRate1'] < 0) {
                json_error('MONTHLYRATE1 CANNOT BE NEGATIVE', 422);
            }
            religion_guard($v, ['Note1']);
            $prv = prv_row((int) $e['EMPid1']);
            $before = $prv ? ['MonthlyRate1' => $prv['MonthlyRate1'], 'PayBasis1' => $prv['PayBasis1']] : null;
            $upd = ['MonthlyRate1' => $v['MonthlyRate1'], 'PayBasis1' => $v['PayBasis1']];
            if ($prv) {
                db_update('chro_private_tb1', 'PRVid1', (int) $prv['PRVid1'], $upd);
                $pid = (int) $prv['PRVid1'];
            } else {
                $pid = db_insert('chro_private_tb1', ['Uid1' => me_id(), 'EMPid1' => (int) $e['EMPid1']] + $upd);
            }
            audit('PAY', "chro_private_tb1:$pid", $before, $upd + ['reason' => $v['Note1'], 'EMPid1' => (int) $e['EMPid1']]);
            json_out(['saved' => true]);

        case 'status':
            require_perm('chro.employees.manage');
            $e = emp_get(req_id());
            $to = validate($in, ['Status1' => ['enum', ['Onboarding', 'Active', 'On Leave'], true]])['Status1'];
            $from = $e['Status1'];
            $ok = ['Pre-boarding' => ['Onboarding'], 'Onboarding' => ['Active'], 'Active' => ['On Leave'], 'On Leave' => ['Active']][$from] ?? [];
            if (!in_array($to, $ok, true)) {
                json_error("CANNOT MOVE FROM $from TO $to" . (in_array($from, ['Offboarding', 'Exited'], true) ? ' // USE SEPARATION' : ''), 409);
            }
            $id = (int) $e['EMPid1'];
            if ($to === 'Onboarding' && $e['Start1'] > date('Y-m-d')) {
                json_error('ONBOARDING STARTS ON THE START DATE (' . $e['Start1'] . ')', 409);
            }
            if ($to === 'Active' && $from === 'Onboarding') {
                $open = (int) db_val("SELECT COUNT(*) FROM tasks_tb1 WHERE Ref1 = ? AND Type1 IN ('ONBOARD','ACCESS_GRANT') AND Status1 = 'Open'", ["chro_employees_tb1:$id"]);
                if ($open) {
                    json_error("$open ONBOARDING ITEMS STILL OPEN (INCLUDING ACCESS_GRANT)", 409);
                }
                if (!has_emp_file($id, 'IT Acknowledgment')) {
                    json_error('NO SIGNED IT ACKNOWLEDGMENT (KT-IT-001 TO 004) ON FILE', 409);
                }
            }
            db_update('chro_employees_tb1', 'EMPid1', $id, ['Status1' => $to]);
            audit('STATUS', "chro_employees_tb1:$id", ['Status1' => $from], ['Status1' => $to]);
            json_out(['Status1' => $to]);

        case 'regularize':
            require_perm('chro.employees.manage');
            $e = emp_get(req_id());
            if ($e['Type1'] !== 'Probationary') {
                json_error('ONLY PROBATIONARY EMPLOYEES', 409);
            }
            if (!in_array($e['Status1'], ['Active', 'On Leave'], true)) {
                json_error('ONLY ACTIVE EMPLOYEES', 409);
            }
            $note = validate($in, ['Note1' => ['text', 1000, true]])['Note1'];
            religion_guard(['Note1' => $note], ['Note1']);
            db_update('chro_employees_tb1', 'EMPid1', (int) $e['EMPid1'], ['Type1' => 'Regular']);
            audit('UPDATE', 'chro_employees_tb1:' . $e['EMPid1'], ['Type1' => 'Probationary'], ['Type1' => 'Regular', 'reason' => $note]);
            json_out(['Type1' => 'Regular']);
    }
} catch (Throwable $e) {
    fail_server($e);
}
