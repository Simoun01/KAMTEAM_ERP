<?php
// CHRO People Desk - MY HR (every staff user): own profile, own documents list, and for managers their
// direct reports (no private data, no cases). Clock in/out, leave, reviews, eNPS and COE use their own APIs.
declare(strict_types=1);
const APP_SYSTEM = 'chro';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_chro.php';

$user = require_login();

try {
    $a = action(['profile', 'team'], []);
    require_any(['chro.attendance.clock', 'chro.leave.request']);

    switch ($a) {
        case 'profile':
            $id = my_emp_id();
            if (!$id) {
                json_out(['employee' => null]);
            }
            $e = emp_get($id);
            $mgr = $e['ManagerEMPid1'] ? db_one('SELECT m.Code1, m.Title1, u.Unamefull1 FROM chro_employees_tb1 m JOIN users_tb1 u ON u.Uid1 = m.AccountUid1 WHERE m.EMPid1 = ?', [$e['ManagerEMPid1']]) : null;
            json_out([
                'employee' => array_intersect_key($e, array_flip(['EMPid1', 'Code1', 'Title1', 'Division1', 'Type1', 'WeeklyHrs1', 'ShiftStart1', 'ShiftEnd1', 'Start1', 'Probation1', 'Status1', 'Exit1', 'Unamefull1', 'Uemail1'])),
                'manager' => $mgr,
                // own documents: names and kinds only (downloads go through HR)
                'documents' => db_all('SELECT FILid1, Kind1, Name1, Class1, Expires1, FILdate1 FROM files_tb1 WHERE Ref1 = ? ORDER BY FILdate1 DESC', ["chro_employees_tb1:$id"]),
                'coe' => db_all("SELECT TSKid1, Title1, Due1, Status1, Done1 FROM tasks_tb1 WHERE Type1 = 'COE' AND Ref1 = ? ORDER BY TSKid1 DESC LIMIT 5", ["chro_employees_tb1:$id"]),
                'reports' => (int) db_val("SELECT COUNT(*) FROM chro_employees_tb1 WHERE ManagerEMPid1 = ? AND Status1 <> 'Exited'", [$id]),
            ]);

        case 'team':
            $id = my_emp_id();
            if (!$id) {
                json_out([]);
            }
            $today = date('Y-m-d');
            json_out(db_all("SELECT e.EMPid1, e.Code1, e.Title1, e.Status1, e.ShiftStart1, e.Probation1, e.Type1, u.Unamefull1,
                                    a.Status1 AS Today, a.In1, a.LateMin1,
                                    (SELECT l.Type1 FROM chro_leave_tb1 l WHERE l.EMPid1 = e.EMPid1 AND l.Status1 = 'Approved' AND ? BETWEEN l.Start1 AND l.End1 LIMIT 1) AS OnLeave,
                                    (SELECT COUNT(*) FROM chro_leave_tb1 l WHERE l.EMPid1 = e.EMPid1 AND l.Status1 = 'Requested') AS PendingLeave
                               FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
                               LEFT JOIN chro_attendance_tb1 a ON a.EMPid1 = e.EMPid1 AND a.Work1 = ?
                              WHERE e.ManagerEMPid1 = ? AND e.Status1 <> 'Exited' ORDER BY u.Unamefull1", [$today, $today, $id]));
    }
} catch (Throwable $e) {
    fail_server($e);
}
