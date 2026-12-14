<?php
// COO Delivery Ops - 00 // OVERVIEW.
//  DAILY: task progress and blockers (due today, overdue, Blocked, For Review waiting > 1 business day).
//  WEEKLY: the division managers' departmental review (completed, QA first-pass, defects, utilization, workload), printable.
//  MONTHLY: the COO's accountability measures + exceptions (the four reports come from kpi.php on the front end).
//  WORKLIST: the role-based work lists shown under MY QUEUE.
declare(strict_types=1);
const APP_SYSTEM = 'coo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_coo.php';
require_once __DIR__ . '/_kpi.php';

$user = require_login();

function tasks_where(string $extra, array $params = [], int $limit = 100): array
{
    [$sw, $sp] = prj_scope('p');
    return db_all("SELECT d.DLVid1, d.Title1, d.Workstream1, d.Status1, d.Due1, d.Priority1, d.Submitted1, d.ProducerUid1, p.PRJid1, p.Code1 AS Project, p.Package1, v.Company1, u.Unamefull1 AS ProducerName,
                          DATEDIFF(CURDATE(), d.Due1) AS daysLate
                     FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 JOIN users_tb1 u ON u.Uid1 = d.ProducerUid1
                    WHERE ($sw OR d.ProducerUid1 = ?) AND $extra ORDER BY d.Due1, d.DLVid1 LIMIT $limit", array_merge($sp, [me_id()], $params));
}

try {
    $a = action(['daily', 'weekly', 'monthly', 'worklist'], []);

    switch ($a) {
        case 'daily':
            require_any(['coo.projects.view', 'coo.tasks.submit']);
            $today = date('Y-m-d');
            $out = ['date' => $today];
            $out['dueToday'] = tasks_where("d.Status1 IN ('Not Started','In Progress','For Review','Blocked','On Hold') AND d.Due1 = ?", [$today]);
            $out['overdue'] = tasks_where("d.Status1 IN ('Not Started','In Progress','For Review','Blocked') AND d.Due1 < ?", [$today], 200);
            $out['blocked'] = tasks_where("d.Status1 = 'Blocked'");
            foreach ($out['blocked'] as &$b) {
                $n = db_one("SELECT Body1, Due1, NOTdate1 FROM notes_tb1 WHERE Ref1 = ? AND Type1 = 'Blocker' ORDER BY NOTid1 DESC LIMIT 1", ['coo_deliverables_tb1:' . $b['DLVid1']]);
                $b['blocker'] = $n ? strtok((string) $n['Body1'], "\n") : null;
                $b['target'] = $n['Due1'] ?? null;
                $b['owner'] = $n && preg_match('/DEPENDENCY OWNER: ([^\n]+)/', (string) $n['Body1'], $m) ? $m[1] : null;
            }
            unset($b);
            $cut = sub_business_days($today, 1) . ' ' . date('H:i:s');
            $out['waitingReview'] = tasks_where("d.Status1 = 'For Review' AND d.Submitted1 < ?", [$cut]);
            foreach ($out['waitingReview'] as &$w) {
                $w['step'] = review_step($w + ['ClientReq1' => (int) db_val('SELECT ClientReq1 FROM coo_deliverables_tb1 WHERE DLVid1 = ?', [$w['DLVid1']])], last_qa((int) $w['DLVid1']));
            }
            unset($w);
            $out['security'] = (int) db_val("SELECT COUNT(*) FROM coo_defects_tb1 WHERE Security1 = 1 AND Status1 IN ('Open','Fixed','Reopened')");
            $out['notices'] = can('coo.notices.send') ? (int) db_val("SELECT COUNT(*) FROM tasks_tb1 WHERE Type1 = 'CLIENT_NOTICE' AND ToSys1 = 'coo' AND Status1 = 'Open'" . (is_role('COO') ? '' : ' AND (AssignUid1 = ? OR AssignUid1 IS NULL)'), is_role('COO') ? [] : [me_id()]) : null;
            $out['checkin'] = db_all("SELECT TSKid1, Title1, Due1 FROM tasks_tb1 WHERE Type1 = 'CHECKIN' AND AssignUid1 = ? AND Status1 = 'Open'", [me_id()]);
            json_out($out);

        case 'weekly':
            require_any(['coo.projects.view', 'coo.capacity.view']);
            $d = (string) q('date', date('Y-m-d'));
            validate(['d' => $d], ['d' => ['date', true]]);
            $mon = monday_of($d);
            $sun = date('Y-m-d', strtotime("$mon +6 days"));
            $mT = "$mon 00:00:00";
            $sT = "$sun 23:59:59";
            $divs = [];
            foreach (DELIVERY_DIVS as $dv) {
                $pk = array_keys(array_filter(PKG_DIV, fn ($x) => $x === $dv));
                $in_ = "'" . implode("','", $pk) . "'";
                $c = db_one("SELECT COUNT(*) n, COALESCE(SUM(DATE(d.Completed1) <= d.Due1), 0) ok FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1
                              WHERE p.Package1 IN ($in_) AND d.Status1 = 'Completed' AND d.Completed1 BETWEEN ? AND ?", [$mT, $sT]);
                $fp = db_one("SELECT COUNT(*) n, COALESCE(SUM(q.Result1 = 'Pass'), 0) pass FROM coo_qa_tb1 q JOIN coo_deliverables_tb1 d ON d.DLVid1 = q.DLVid1 JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1
                               WHERE p.Package1 IN ($in_) AND q.Round1 = 1 AND q.Result1 IN ('Pass','Fail') AND q.Completed1 BETWEEN ? AND ?", [$mT, $sT]);
                $df = db_all("SELECT f.Severity1, COUNT(*) n FROM coo_defects_tb1 f JOIN coo_qa_tb1 q ON q.QAid1 = f.QAid1 JOIN coo_deliverables_tb1 d ON d.DLVid1 = q.DLVid1 JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1
                               WHERE p.Package1 IN ($in_) AND f.DEFdate1 BETWEEN ? AND ? GROUP BY f.Severity1", [$mT, $sT]);
                $wl = db_one("SELECT COUNT(*) open, COALESCE(SUM(d.Due1 < CURDATE()), 0) overdue, COALESCE(SUM(d.Status1 = 'Blocked'), 0) blocked FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1
                               WHERE p.Package1 IN ($in_) AND d.Status1 IN ('Not Started','In Progress','For Review','Blocked','On Hold')");
                $staff = delivery_staff($mon, $sun);
                $staff = array_filter($staff, fn ($e) => $e['Division1'] === $dv);
                $avail = available_c($staff, $mon, $sun);
                $act = 0;
                if ($staff) {
                    $act = (int) round((float) db_val("SELECT COALESCE(SUM(Hours1), 0) FROM coo_timesheets_tb1 WHERE Status1 <> 'Rejected' AND Work1 BETWEEN ? AND ? AND Uid1 IN (" . implode(',', array_map('intval', array_keys($staff))) . ')', [$mon, $sun]) * 100);
                }
                $util = ratio2($act, $avail, 100);
                $divs[] = ['Division1' => $dv, 'completed' => (int) $c['n'], 'onTime' => (int) $c['ok'], 'firstPass' => (int) $fp['pass'], 'firstOf' => (int) $fp['n'],
                    'defects' => array_column($df, 'n', 'Severity1'), 'open' => (int) $wl['open'], 'overdue' => (int) $wl['overdue'], 'blocked' => (int) $wl['blocked'],
                    'utilization' => $util, 'band' => util_band($util === null ? null : (float) $util), 'staff' => count($staff), 'loggedH' => hh($act), 'availableH' => hh($avail)];
            }
            $trend = [];
            for ($k = 7; $k >= 0; $k--) {
                $wm = date('Y-m-d', strtotime("$mon -" . (7 * $k) . ' days'));
                $we = date('Y-m-d', strtotime("$wm +6 days"));
                $x = db_one("SELECT COUNT(*) n, COALESCE(SUM(DATE(Completed1) <= Due1), 0) ok FROM coo_deliverables_tb1 WHERE Status1 = 'Completed' AND Completed1 BETWEEN ? AND ?", ["$wm 00:00:00", "$we 23:59:59"]);
                $trend[] = ['week' => $wm, 'completed' => (int) $x['n'], 'onTime' => (int) $x['ok']];
            }
            json_out(['from' => $mon, 'to' => $sun, 'divisions' => $divs, 'trend' => $trend,
                'tickets' => db_one("SELECT COUNT(*) opened, (SELECT COUNT(*) FROM coo_tickets_tb1 WHERE Resolved1 BETWEEN ? AND ?) resolved FROM coo_tickets_tb1 WHERE TKTdate1 BETWEEN ? AND ?", [$mT, $sT, $mT, $sT])]);

        case 'monthly':
            require_any(['coo.kpi.view', 'coo.projects.manage']);
            $p = (string) q('period', date('Y-m', strtotime('first day of last month')));
            [$s, $e] = period_bounds($p);
            $sT = "$s 00:00:00";
            $eT = "$e 23:59:59";
            $prevEnd = date('Y-m-t', strtotime("$s -1 day"));
            // scope compliance: Completed tasks whose scope cites a change request without a change order are out of scope
            $done = db_all("SELECT d.DLVid1, d.Scope1 FROM coo_deliverables_tb1 d WHERE d.Status1 = 'Completed' AND d.Completed1 BETWEEN ? AND ?", [$sT, $eT]);
            $out = 0;
            foreach ($done as $x) {
                if (preg_match('/\bTKT-(\d{5})\b/', (string) $x['Scope1'], $m)) {
                    $tid = db_val('SELECT TKTid1 FROM coo_tickets_tb1 WHERE No1 = ?', ['TKT-' . $m[1]]);
                    $co = $tid ? task_latest('ISSUE', "coo_tickets_tb1:$tid") : null;
                    if (!$co || $co['Status1'] !== 'Done') {
                        $out++;
                    }
                }
            }
            $rs = db_one("SELECT COUNT(*) n, COALESCE(SUM(Sent1 <= CONCAT(DATE_ADD(To1, INTERVAL 7 DAY), ' 23:59:59')), 0) ok FROM coo_reports_tb1 WHERE Sent1 BETWEEN ? AND ? AND Type1 <> 'Incident'", [$sT, $eT]);
            $activeAt = fn (string $d) => array_map('intval', array_column(db_all("SELECT DISTINCT v.CLIid1 FROM vw_contracts1 v WHERE v.Status1 IN ('Signed','Ended') AND v.Start1 <= ? AND (v.End1 IS NULL OR v.End1 >= ?)
                                                                                   AND EXISTS (SELECT 1 FROM coo_projects_tb1 p WHERE p.CTRid1 = v.CTRid1 AND p.Start1 <= ?)", [$d, $d, $d]), 'CLIid1'));
            $now = $activeAt($e);
            $before = $activeAt($prevEnd);
            $kept = count(array_intersect($before, $now));
            $cn = db_one("SELECT COALESCE(SUM(Status1 = 'Done' AND Done1 BETWEEN ? AND ?), 0) resolved, COALESCE(SUM(TSKdate1 <= ? AND (Status1 = 'Open' OR Done1 > ?)), 0) stillOpen
                           FROM tasks_tb1 WHERE Type1 = 'ISSUE' AND (Ref1 LIKE 'cgo_clients_tb1:%' OR Ref1 LIKE 'coo_tickets_tb1:%' OR Ref1 LIKE 'coo_projects_tb1:%') AND ToSys1 = 'coo'", [$sT, $eT, $eT, $eT]);
            $acc = [
                ['key' => 'scope', 'label' => 'Scope compliance (completed without an unordered change request)', 'num' => count($done) - $out, 'den' => count($done)],
                ['key' => 'reports', 'label' => 'Client reports sent on time (≤ 7 days after the period)', 'num' => (int) $rs['ok'], 'den' => (int) $rs['n']],
                ['key' => 'retention', 'label' => "Retention (clients active at $e that were active at $prevEnd)", 'num' => $kept, 'den' => count($before)],
                ['key' => 'concerns', 'label' => 'Concerns resolved (resolved / resolved + still open)', 'num' => (int) $cn['resolved'], 'den' => (int) $cn['resolved'] + (int) $cn['stillOpen']],
            ];
            foreach ($acc as &$x) {
                $x['pct'] = $x['den'] ? round($x['num'] * 100 / $x['den'], 1) : null;
                $x['rag'] = $x['pct'] === null ? null : ($x['pct'] >= 95 ? 'G' : ($x['pct'] >= 85 ? 'A' : 'R'));
            }
            unset($x);
            $exc = [];
            foreach (db_all("SELECT d.DLVid1, d.Title1, p.Code1, DATEDIFF(CURDATE(), d.Due1) late FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1
                              WHERE d.Status1 IN ('Not Started','In Progress','For Review','Blocked') AND d.Due1 < DATE_SUB(CURDATE(), INTERVAL 14 DAY) ORDER BY d.Due1 LIMIT 15") as $x) {
                $exc[] = ['kind' => 'Task overdue > 14 days', 'ref' => '#/projects/task/' . $x['DLVid1'], 'text' => "T-{$x['DLVid1']} {$x['Code1']}: {$x['Title1']} ({$x['late']} d late)"];
            }
            foreach (db_all("SELECT f.DEFid1, f.Title1, q.DLVid1 FROM coo_defects_tb1 f JOIN coo_qa_tb1 q ON q.QAid1 = f.QAid1 WHERE f.Security1 = 1 AND f.Status1 IN ('Open','Fixed','Reopened')") as $x) {
                $exc[] = ['kind' => 'Security defect open (CTO review)', 'ref' => '#/qa/' . $x['DLVid1'], 'text' => "DEF-{$x['DEFid1']}: {$x['Title1']}"];
            }
            foreach (db_all("SELECT p.PRJid1, p.Code1, v.Company1 FROM coo_projects_tb1 p JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 WHERE p.Health1 = 'R' AND p.Status1 IN ('Active','Handover','Recurring')") as $x) {
                $exc[] = ['kind' => 'Project health RED', 'ref' => '#/projects/' . $x['PRJid1'], 'text' => "{$x['Code1']} {$x['Company1']}"];
            }
            foreach (db_all("SELECT TKTid1, No1, Subject1, Priority1, TKTdate1 FROM coo_tickets_tb1 WHERE Status1 IN ('New','Open','Waiting on Client') AND TKTdate1 < DATE_SUB(NOW(), INTERVAL 5 DAY) ORDER BY TKTdate1 LIMIT 10") as $x) {
                $exc[] = ['kind' => 'Ticket open > 5 days', 'ref' => '#/support/' . $x['TKTid1'], 'text' => "{$x['No1']} {$x['Priority1']}: {$x['Subject1']}"];
            }
            json_out(['period' => $p, 'accountability' => $acc, 'exceptions' => $exc]);

        case 'worklist':
            require_any(['coo.projects.view', 'coo.tasks.submit', 'coo.timesheets.log']);
            $w = [];
            if (can('coo.tasks.submit') || db_val("SELECT 1 FROM coo_deliverables_tb1 WHERE ProducerUid1 = ? AND Status1 IN ('Not Started','In Progress','Blocked') LIMIT 1", [me_id()])) {
                $w['myTasks'] = db_all("SELECT d.DLVid1, d.Title1, d.Status1, d.Due1, d.Priority1, p.Code1 AS Project, v.Company1 FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1
                                          JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 WHERE d.ProducerUid1 = ? AND d.Status1 IN ('Not Started','In Progress','Blocked') ORDER BY d.Due1 LIMIT 50", [me_id()]);
                $w['myDefects'] = db_all("SELECT f.DEFid1, f.Severity1, f.Title1, f.Due1, f.Status1, q.DLVid1, p.Code1 AS Project FROM coo_defects_tb1 f JOIN coo_qa_tb1 q ON q.QAid1 = f.QAid1
                                           JOIN coo_deliverables_tb1 d ON d.DLVid1 = q.DLVid1 JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 WHERE f.AssignUid1 = ? AND f.Status1 IN ('Open','Reopened') ORDER BY f.Due1", [me_id()]);
            }
            if (can('coo.qa.review')) {
                $w['myReviews'] = db_all("SELECT q.QAid1, q.Round1, q.Result1, d.DLVid1, d.Title1, d.Submitted1, p.Code1 AS Project FROM coo_qa_tb1 q JOIN coo_deliverables_tb1 d ON d.DLVid1 = q.DLVid1
                                           JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 WHERE q.ReviewerUid1 = ? AND (q.Result1 IS NULL OR q.Result1 = 'Hold') AND d.Status1 = 'For Review' ORDER BY d.Submitted1", [me_id()]);
                $w['toVerify'] = db_all("SELECT f.DEFid1, f.Severity1, f.Title1, f.Fixed1, q.DLVid1, p.Code1 AS Project FROM coo_defects_tb1 f JOIN coo_qa_tb1 q ON q.QAid1 = f.QAid1 JOIN coo_deliverables_tb1 d ON d.DLVid1 = q.DLVid1
                                          JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 WHERE f.Status1 = 'Fixed' AND f.AssignUid1 <> ? AND d.ProducerUid1 <> ? ORDER BY f.Fixed1 LIMIT 50", [me_id(), me_id()]);
            }
            if (can('coo.qa.assign')) {
                [$sw, $sp] = prj_scope('p');
                $w['needReviewer'] = db_all("SELECT d.DLVid1, d.Title1, d.Submitted1, d.Technical1, p.Code1 AS Project FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1
                                              WHERE d.Status1 = 'For Review' AND $sw AND NOT EXISTS (SELECT 1 FROM coo_qa_tb1 q WHERE q.DLVid1 = d.DLVid1 AND (q.Result1 IS NULL OR q.Result1 IN ('Hold','Pass'))
                                                AND q.Round1 = (SELECT MAX(q2.Round1) FROM coo_qa_tb1 q2 WHERE q2.DLVid1 = d.DLVid1)) ORDER BY d.Submitted1", $sp);
            }
            if (can('coo.timesheets.approve')) {
                $w['timesheets'] = (int) db_val("SELECT COUNT(DISTINCT t.Uid1, t.PRJid1, YEARWEEK(t.Work1, 1)) FROM coo_timesheets_tb1 t JOIN coo_projects_tb1 p ON p.PRJid1 = t.PRJid1
                                                   WHERE t.Status1 = 'Submitted' AND t.Uid1 <> ?" . (is_role('COO') ? '' : ' AND (p.PmUid1 = ? OR p.DivUid1 = ?)'), is_role('COO') ? [me_id()] : [me_id(), me_id(), me_id()]);
            }
            if (can('coo.clientreview.send')) {
                [$sw, $sp] = prj_scope('p');
                $w['toClient'] = array_values(array_filter(db_all("SELECT d.DLVid1, d.Title1, p.Code1 AS Project, v.Company1 FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1
                                     JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 WHERE d.Status1 = 'For Review' AND d.ClientReq1 = 1 AND $sw", $sp),
                    fn ($x) => (last_qa((int) $x['DLVid1'])['Result1'] ?? null) === 'Pass' && !sent_for_client((int) $x['DLVid1'])));
            }
            if (can('coo.reports.approve') || can('coo.reports.qa') || can('coo.reports.prepare')) {
                $w['reports'] = db_all("SELECT r.REPid1, r.Type1, r.To1, r.Status1, r.QaResult1, p.Code1 AS Project, v.Company1 FROM coo_reports_tb1 r JOIN coo_projects_tb1 p ON p.PRJid1 = r.PRJid1
                                         JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1
                                        WHERE (r.Status1 IN ('Draft','Returned') AND r.Uid1 = ?) OR (r.Status1 = 'For QA' AND r.QaResult1 IS NULL AND r.Uid1 <> ? AND ?)
                                           OR (r.Status1 = 'For QA' AND r.QaResult1 = 'Pass' AND v.AcctUid1 = ?) OR (r.Status1 = 'Approved' AND v.AcctUid1 = ?) ORDER BY r.To1",
                    [me_id(), me_id(), can('coo.reports.qa') ? 1 : 0, me_id(), me_id()]);
            }
            if (can('coo.onboarding.manage') || can('coo.projects.activate')) {
                $w['intake'] = db_all("SELECT v.CTRid1, v.No1, v.Company1, v.Signed1 FROM vw_contracts1 v WHERE v.Status1 = 'Signed' AND v.Activation1 = 'Approved' AND NOT EXISTS (SELECT 1 FROM coo_projects_tb1 p WHERE p.CTRid1 = v.CTRid1)");
            }
            if (can('coo.projects.manage')) {
                [$sw, $sp] = prj_scope('p');
                $w['staleHealth'] = db_all("SELECT p.PRJid1, p.Code1, p.Health1, (SELECT MAX(n.NOTdate1) FROM notes_tb1 n WHERE n.Ref1 = CONCAT('coo_projects_tb1:', p.PRJid1) AND n.Type1 = 'Health') AS lastHealth
                                              FROM coo_projects_tb1 p WHERE p.Status1 = 'Active' AND $sw AND (p.PmUid1 = ? OR ?)
                                            HAVING lastHealth IS NULL OR lastHealth < DATE_SUB(NOW(), INTERVAL 7 DAY) ORDER BY p.Code1", array_merge($sp, [me_id(), is_role('COO') ? 1 : 0]));
            }
            json_out($w ?: new stdClass());
    }
} catch (Throwable $e) {
    fail_server($e);
}
