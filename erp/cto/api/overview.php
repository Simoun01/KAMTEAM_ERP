<?php
// CTO System Control - 00 // OVERVIEW: DAILY security pulse, WEEKLY CTO security report (KT-IT-001 §2,
// KT-IT-005 §5). MONTHLY uses kpi.php (the four reports vs targets) on the front end.
declare(strict_types=1);
const APP_SYSTEM = 'cto';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cto.php';

$user = require_login();

try {
    $a = action(['daily', 'weekly'], []);
    require_any(['cto.security.view', 'cto.users.manage']);

    switch ($a) {
        case 'daily':
            $since = date('Y-m-d H:i:s', time() - 86400);
            $incidents = db_all("SELECT s.SECid1, s.Code1, s.Title1, s.Severity1, s.Status1, s.Opened1, s.Contained1, s.Resolved1, s.Reviewed1, s.PersonalData1, s.NpcNotified1
                                   FROM cto_security_tb1 s WHERE s.Kind1 = 'Incident' AND s.Status1 NOT IN ('Closed') ORDER BY FIELD(s.Severity1,'Critical','High','Medium','Low'), s.Opened1");
            foreach ($incidents as &$r) {
                $r['timers'] = incident_timers($r, last_timeline('cto_security_tb1:' . $r['SECid1']));
            }
            unset($r);
            $maint = maintenance_calendar();
            json_out([
                'loginFails' => (int) db_val("SELECT COUNT(*) FROM audit_tb1 WHERE Action1 IN ('LOGIN_FAIL','MFA_FAIL') AND AUDdate1 >= ?", [$since]),
                'loginFailTop' => db_all("SELECT Ip1, COUNT(*) AS n FROM audit_tb1 WHERE Action1 IN ('LOGIN_FAIL','MFA_FAIL') AND AUDdate1 >= ? GROUP BY Ip1 ORDER BY n DESC LIMIT 5", [$since]),
                'locked' => db_all('SELECT Uid1, Unamefull1, Utype1, Ulock1 FROM users_tb1 WHERE Ulock1 > NOW()'),
                'noMfa' => setting('auth.staff_mfa', '0') !== '1' ? [] // the code is switched off for staff: nothing to warn about
                    : db_all("SELECT Uid1, Unamefull1, Utype1, Ustats1 FROM users_tb1 WHERE Umfa1 IS NULL AND Utype1 NOT IN ('CLIENT','PARTNER') AND Ustats1 IN ('Active','Pending') ORDER BY Unamefull1"),
                'openTasks' => db_all("SELECT t.TSKid1, t.Type1, t.Title1, t.Due1, t.Ref1, IF(t.Due1 < NOW(), 1, 0) AS late FROM tasks_tb1 t
                                        WHERE t.ToSys1 = 'cto' AND t.Status1 = 'Open' AND t.Type1 IN ('SECURITY','ACCESS_GRANT','ACCESS_REVOKE','CLIENT_NOTICE') ORDER BY t.Due1"),
                'incidents' => $incidents,
                'down' => db_all("SELECT SYSid1, Name1, Tier1, Status1, Rto1 FROM cto_systems_tb1 WHERE Status1 IN ('Down','Degraded') ORDER BY Tier1, Name1"),
                'failedBackups' => db_all("SELECT SECid1, Type1, Title1, Opened1 FROM cto_security_tb1 WHERE Kind1 = 'Maintenance' AND Status1 = 'Failed' AND Opened1 >= DATE_SUB(NOW(), INTERVAL 7 DAY) ORDER BY Opened1 DESC"),
                'maintDue' => array_values(array_filter($maint, fn ($m) => $m['dueToday'] || $m['overdue'])),
            ]);

        case 'weekly':
            // week = Monday..Sunday containing ?date (default today)
            $d = (string) q('date', date('Y-m-d'));
            if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $d)) {
                json_error('BAD DATE', 422);
            }
            $from = date('Y-m-d', strtotime("$d -" . ((int) date('N', strtotime($d)) - 1) . ' days'));
            $to = date('Y-m-d', strtotime("$from +6 days"));
            $f = "$from 00:00:00";
            $t = "$to 23:59:59";
            $bySev = db_all("SELECT COALESCE(Severity1,'Medium') AS Severity1,
                                    SUM(Opened1 BETWEEN ? AND ?) AS opened, SUM(Resolved1 BETWEEN ? AND ?) AS closed,
                                    SUM(Status1 NOT IN ('Resolved','Closed')) AS stillOpen
                               FROM cto_security_tb1 WHERE Kind1 = 'Incident' GROUP BY COALESCE(Severity1,'Medium') ORDER BY FIELD(COALESCE(Severity1, 'Medium'),'Critical','High','Medium','Low')", [$f, $t, $f, $t]);
            json_out([
                'from' => $from, 'to' => $to,
                'incidentsBySeverity' => $bySev,
                'incidents' => db_all("SELECT SECid1, Code1, Title1, Severity1, Type1, Status1, Opened1, Resolved1 FROM cto_security_tb1 WHERE Kind1 = 'Incident'
                                       AND (Opened1 BETWEEN ? AND ? OR Resolved1 BETWEEN ? AND ? OR Status1 NOT IN ('Resolved','Closed')) ORDER BY Opened1 DESC", [$f, $t, $f, $t]),
                'vulns' => db_all("SELECT Severity1, Status1, COUNT(*) AS n FROM cto_security_tb1 WHERE Kind1 = 'Vulnerability' AND (Status1 NOT IN ('Resolved','Closed') OR Resolved1 BETWEEN ? AND ?)
                                   GROUP BY Severity1, Status1 ORDER BY FIELD(Severity1,'Critical','High','Medium','Low')", [$f, $t]),
                'backups' => db_all("SELECT SECid1, Type1, Title1, Status1, Opened1 FROM cto_security_tb1 WHERE Kind1 = 'Maintenance' AND Type1 = 'Backup Check' AND Opened1 BETWEEN ? AND ? ORDER BY Opened1", [$f, $t]),
                'tests' => maintenance_calendar(),
                'accessChanges' => db_all("SELECT Action1, COUNT(*) AS n FROM audit_tb1 WHERE Ref1 LIKE 'cto_access_tb1:%' AND AUDdate1 BETWEEN ? AND ? GROUP BY Action1", [$f, $t]),
                'accessTasks' => db_all("SELECT Type1, Status1, COUNT(*) AS n, SUM(Status1 <> 'Open' AND Done1 > Due1) AS late FROM tasks_tb1 WHERE Type1 IN ('ACCESS_GRANT','ACCESS_REVOKE') AND (TSKdate1 BETWEEN ? AND ? OR Done1 BETWEEN ? AND ?) GROUP BY Type1, Status1", [$f, $t, $f, $t]),
                'exceptions' => db_all("SELECT SECid1, Code1, Title1, Severity1, Status1, Due1, IF(Due1 < CURDATE() AND Status1 = 'Approved', 1, 0) AS expired FROM cto_security_tb1 WHERE Kind1 = 'Exception' AND Status1 IN ('Requested','Approved') ORDER BY Due1"),
                'systemsDown' => db_all("SELECT SYSid1, Name1, Tier1, Status1 FROM cto_systems_tb1 WHERE Status1 IN ('Down','Degraded')"),
            ]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
