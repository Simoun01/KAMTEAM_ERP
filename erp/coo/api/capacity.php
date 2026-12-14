<?php
// COO Delivery Ops - 06 // CAPACITY & WORKFORCE (Workforce Coordinator).
//  * Heat map people x weeks: available (WeeklyHrs1 minus Approved leave) vs allocated vs actual (logged time).
//    Bands: Green 70-85%, Amber 60-69.9% or 85.1-90%, Red below 60% or above 90%. HIRING SIGNAL after 3 weeks above 90%.
//  * Allocations are never deleted: removing a person sets the hours to 0 (audited). When someone no longer works on any
//    project of a client, an ACCESS_REVOKE task goes to the CTO the same day (only the assigned team gets a client's access).
declare(strict_types=1);
const APP_SYSTEM = 'coo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_coo.php';

$user = require_login();

/** Creates ACCESS_REVOKE for the client when $uid no longer has current/future work on any of its projects. */
function revoke_if_off_client(int $uid, int $prjId, string $reason): ?int
{
    $cli = (int) db_val('SELECT v.CLIid1 FROM coo_projects_tb1 p JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 WHERE p.PRJid1 = ?', [$prjId]);
    $still = db_val("SELECT 1 FROM coo_allocations_tb1 a JOIN coo_projects_tb1 p ON p.PRJid1 = a.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1
                      WHERE v.CLIid1 = ? AND a.WorkerUid1 = ? AND a.Hours1 > 0 AND a.Week1 >= ? LIMIT 1", [$cli, $uid, monday_of(date('Y-m-d'))])
        ?: db_val("SELECT 1 FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1
                    WHERE v.CLIid1 = ? AND d.ProducerUid1 = ? AND d.Status1 IN ('Not Started','In Progress','For Review','Blocked','On Hold') LIMIT 1", [$cli, $uid]);
    if ($still) {
        return null;
    }
    $c = db_one('SELECT Company1 FROM cgo_clients_tb1 WHERE CLIid1 = ?', [$cli]);
    $name = people([$uid])[$uid] ?? "Uid $uid";
    return task_create('ACCESS_REVOKE', 'cto', "cgo_clients_tb1:$cli", mb_substr("REMOVE CLIENT ACCESS // $name off {$c['Company1']}", 0, 200), null, 'CTO', date('Y-m-d') . ' 18:00:00', null,
        "$name no longer works on {$c['Company1']}. End their vault access to this client and remove them from the client's systems today. Reason: $reason");
}

try {
    $a = action(['heatmap', 'workforce', 'project'], ['allocate', 'remove']);
    $in = input();

    switch ($a) {
        case 'heatmap':
            require_any(['coo.capacity.view', 'coo.capacity.manage']);
            $cur = monday_of(date('Y-m-d'));
            $start = monday_of((string) (q('from') ?: date('Y-m-d', strtotime("$cur -35 days"))));
            $weeks = [];
            for ($i = 0; $i < 10; $i++) {
                $weeks[] = date('Y-m-d', strtotime("$start +" . (7 * $i) . ' days'));
            }
            $last = date('Y-m-d', strtotime(end($weeks) . ' +6 days'));
            $div = (string) q('division', '');
            $params = [$last, $start];
            $w = '';
            if ($div !== '' && in_array($div, [...DELIVERY_DIVS, 'OPS', 'TECHSUP'], true)) {
                $w = ' AND e.Division1 = ?';
                $params[] = $div;
            }
            $staff = db_all("SELECT e.EMPid1, e.AccountUid1 AS Uid1, u.Unamefull1, e.Title1, e.Division1, e.WeeklyHrs1, e.Start1, e.Exit1 FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
                              WHERE e.Division1 IN ('SEARCH','DIGMKT','BIZSYS','SOFTWARE','INTSYS','OPS','TECHSUP') AND e.Status1 <> 'Pre-boarding' AND e.Start1 <= ? AND (e.Exit1 IS NULL OR e.Exit1 >= ?)$w
                              ORDER BY FIELD(e.Division1, 'SEARCH','DIGMKT','BIZSYS','SOFTWARE','INTSYS','TECHSUP','OPS'), u.Unamefull1", $params);
            if (!$staff) {
                json_out(['weeks' => $weeks, 'people' => [], 'divisions' => [], 'current' => $cur]);
            }
            $uids = array_map('intval', array_column($staff, 'Uid1'));
            $in_ = implode(',', $uids);
            $alloc = [];
            foreach (db_all("SELECT WorkerUid1, Week1, SUM(Hours1) h FROM coo_allocations_tb1 WHERE WorkerUid1 IN ($in_) AND Week1 BETWEEN ? AND ? GROUP BY WorkerUid1, Week1", [$start, $last]) as $r) {
                $alloc[$r['WorkerUid1']][$r['Week1']] = (float) $r['h'];
            }
            $act = [];
            foreach (db_all("SELECT Uid1, DATE_SUB(Work1, INTERVAL WEEKDAY(Work1) DAY) wk, SUM(Hours1) h FROM coo_timesheets_tb1 WHERE Uid1 IN ($in_) AND Work1 BETWEEN ? AND ? AND Status1 <> 'Rejected' GROUP BY Uid1, wk", [$start, $last]) as $r) {
                $act[$r['Uid1']][$r['wk']] = (float) $r['h'];
            }
            $leave = db_all("SELECT EMPid1, Start1, End1, Hours1 FROM chro_leave_tb1 WHERE Status1 = 'Approved' AND Start1 <= ? AND End1 >= ? AND EMPid1 IN (" . implode(',', array_map('intval', array_column($staff, 'EMPid1'))) . ')', [$last, $start]);
            $people = [];
            $divAgg = [];
            foreach ($staff as $e) {
                $cells = [];
                $streak = 0;
                $maxStreak = 0;
                foreach ($weeks as $wk) {
                    $we = date('Y-m-d', strtotime("$wk +4 days"));
                    $days = 0;
                    for ($t = strtotime(max($wk, $e['Start1'])), $z = strtotime($e['Exit1'] ? min($we, $e['Exit1']) : $we); $t <= $z; $t += 86400) {
                        $days += (int) date('N', $t) <= 5 ? 1 : 0;
                    }
                    $availH = (float) $e['WeeklyHrs1'] * $days / 5;
                    foreach ($leave as $l) {
                        if ((int) $l['EMPid1'] === (int) $e['EMPid1'] && $l['Start1'] <= $we && $l['End1'] >= $wk) {
                            $span = (strtotime($l['End1']) - strtotime($l['Start1'])) / 86400 + 1;
                            $ov = (strtotime(min($l['End1'], $we)) - strtotime(max($l['Start1'], $wk))) / 86400 + 1;
                            $availH -= (float) $l['Hours1'] * $ov / $span;
                        }
                    }
                    $availH = max(0, round($availH, 2));
                    $al = $alloc[$e['Uid1']][$wk] ?? 0.0;
                    $ac = $act[$e['Uid1']][$wk] ?? 0.0;
                    $past = $wk < $cur;
                    $basis = $past ? $ac : $al;
                    $pct = $availH > 0 ? round($basis / $availH * 100, 1) : null;
                    $cells[] = ['week' => $wk, 'available' => $availH, 'allocated' => $al, 'actual' => $ac, 'pct' => $pct, 'basis' => $past ? 'actual' : 'allocated', 'band' => util_band($pct)];
                    if ($past) {
                        $streak = $pct !== null && $pct > 90 ? $streak + 1 : 0;
                        $maxStreak = max($maxStreak, $streak);
                    }
                    $divAgg[$e['Division1']][$wk]['avail'] = ($divAgg[$e['Division1']][$wk]['avail'] ?? 0) + $availH;
                    $divAgg[$e['Division1']][$wk]['basis'] = ($divAgg[$e['Division1']][$wk]['basis'] ?? 0) + $basis;
                }
                $people[] = ['Uid1' => (int) $e['Uid1'], 'Unamefull1' => $e['Unamefull1'], 'Title1' => $e['Title1'], 'Division1' => $e['Division1'], 'cells' => $cells, 'over90Streak' => $streak];
            }
            $divisions = [];
            $hw = (int) (setting_json('coo.capacity_bands', [])['hiringWeeks'] ?? 3);
            foreach ($divAgg as $dv => $byWeek) {
                $cells = [];
                $streak = 0;
                foreach ($weeks as $wk) {
                    $x = $byWeek[$wk] ?? ['avail' => 0, 'basis' => 0];
                    $pct = $x['avail'] > 0 ? round($x['basis'] / $x['avail'] * 100, 1) : null;
                    $cells[] = ['week' => $wk, 'pct' => $pct, 'band' => util_band($pct), 'available' => round($x['avail'], 2), 'basis' => round($x['basis'], 2)];
                    if ($wk < $cur) {
                        $streak = $pct !== null && $pct > 90 ? $streak + 1 : 0;
                    }
                }
                $divisions[] = ['Division1' => $dv, 'cells' => $cells, 'over90Streak' => $streak, 'hiringSignal' => $streak >= $hw];
            }
            json_out(['weeks' => $weeks, 'current' => $cur, 'people' => $people, 'divisions' => $divisions, 'hiringWeeks' => $hw,
                'note' => 'Past weeks: logged time vs available. This week and later: allocated vs available. Available = weekly hours minus approved leave.']);

        case 'workforce':
            require_any(['coo.capacity.view', 'coo.capacity.manage', 'coo.projects.manage']);
            json_out(db_all("SELECT t.TSKid1, t.Title1, t.Status1, t.Note1, t.Due1, t.TSKdate1, t.Done1, t.Ref1, p.PRJid1, p.Code1, p.Package1, p.Status1 AS PrjStatus, u.Unamefull1 AS RequestedBy
                               FROM tasks_tb1 t JOIN users_tb1 u ON u.Uid1 = t.Uid1 LEFT JOIN coo_projects_tb1 p ON t.Ref1 = CONCAT('coo_projects_tb1:', p.PRJid1)
                              WHERE t.Type1 = 'WORKFORCE' AND (t.Status1 = 'Open' OR t.Done1 >= DATE_SUB(NOW(), INTERVAL 60 DAY)) ORDER BY t.Status1 = 'Open' DESC, t.TSKid1 DESC"));

        case 'project':
            require_any(['coo.capacity.view', 'coo.capacity.manage', 'coo.projects.view']);
            $p = project_get(req_id());
            $from = date('Y-m-d', strtotime(monday_of(date('Y-m-d')) . ' -14 days'));
            json_out(db_all('SELECT a.ALCid1, a.WorkerUid1, u.Unamefull1, e.Title1, a.Week1, a.Hours1 FROM coo_allocations_tb1 a JOIN users_tb1 u ON u.Uid1 = a.WorkerUid1
                               LEFT JOIN chro_employees_tb1 e ON e.AccountUid1 = a.WorkerUid1 WHERE a.PRJid1 = ? AND a.Week1 >= ? ORDER BY u.Unamefull1, a.Week1', [$p['PRJid1'], $from]));

        case 'allocate':
            $p = project_get((int) ($in['PRJid1'] ?? 0));
            if (!can('coo.capacity.manage') && !is_pm_of($p)) {
                json_error('ALLOCATIONS ARE SET BY THE WORKFORCE COORDINATOR, THE PROJECT\'S PM OR THE COO', 403);
            }
            if (!in_array($p['Status1'], ['Onboarding', 'Active', 'On Hold', 'Handover', 'Recurring'], true)) {
                json_error("PROJECT IS {$p['Status1']}", 409);
            }
            $v = validate($in, ['WorkerUid1' => ['int', 1, null, true], 'Week1' => ['date', true], 'Hours1' => ['dec', 0, 60, true, 2], 'Weeks1' => ['int', 1, 26, false], 'Note1' => ['text', 500, false]]);
            if (!db_val("SELECT 1 FROM users_tb1 u JOIN chro_employees_tb1 e ON e.AccountUid1 = u.Uid1 WHERE u.Uid1 = ? AND u.Ustats1 = 'Active' AND u.Utype1 NOT IN ('CLIENT','PARTNER')", [$v['WorkerUid1']])) {
                json_error('WORKERUID1 MUST BE AN ACTIVE EMPLOYEE', 422);
            }
            $wf = task_latest('WORKFORCE', 'coo_projects_tb1:' . $p['PRJid1']);
            if ((float) $v['Hours1'] > 0 && ($wf['Status1'] ?? '') !== 'Approved') {
                json_error('THE CHRO APPROVES THE WORKFORCE REQUEST FIRST // THEN THE PM SETS ALLOCATIONS', 409);
            }
            $w0 = monday_of($v['Week1']);
            if ($w0 < monday_of(date('Y-m-d'))) {
                json_error('PAST WEEKS ARE NOT RE-PLANNED // LOGGED TIME SHOWS WHAT HAPPENED', 422);
            }
            $n = (int) ($v['Weeks1'] ?? 1);
            $revoke = db_tx(function () use ($p, $v, $w0, $n) {
                for ($i = 0; $i < $n; $i++) {
                    $wk = date('Y-m-d', strtotime("$w0 +" . (7 * $i) . ' days'));
                    $old = db_one('SELECT * FROM coo_allocations_tb1 WHERE WorkerUid1 = ? AND PRJid1 = ? AND Week1 = ?', [$v['WorkerUid1'], $p['PRJid1'], $wk]);
                    if ($old) {
                        if ((string) $old['Hours1'] !== (string) $v['Hours1']) {
                            db_update('coo_allocations_tb1', 'ALCid1', (int) $old['ALCid1'], ['Hours1' => $v['Hours1']]);
                            audit('UPDATE', 'coo_allocations_tb1:' . $old['ALCid1'], ['Hours1' => $old['Hours1']], ['Hours1' => $v['Hours1']]);
                        }
                    } elseif ((float) $v['Hours1'] > 0) {
                        $row = ['Uid1' => me_id(), 'WorkerUid1' => $v['WorkerUid1'], 'PRJid1' => (int) $p['PRJid1'], 'Week1' => $wk, 'Hours1' => $v['Hours1']];
                        audit('CREATE', 'coo_allocations_tb1:' . db_insert('coo_allocations_tb1', $row), null, $row);
                    }
                }
                return (float) $v['Hours1'] == 0.0 ? revoke_if_off_client((int) $v['WorkerUid1'], (int) $p['PRJid1'], $v['Note1'] ?? 'allocation set to 0') : null;
            });
            json_out(['message' => 'ALLOCATION SAVED' . ($revoke ? " // ACCESS_REVOKE TSK-$revoke SENT TO THE CTO (SAME DAY)" : ''), 'revoke' => $revoke]);

        case 'remove':
            $p = project_get((int) ($in['PRJid1'] ?? 0));
            if (!can('coo.capacity.manage') && !is_pm_of($p)) {
                json_error('ONLY THE WORKFORCE COORDINATOR, THE PROJECT\'S PM OR THE COO REMOVES SOMEONE', 403);
            }
            $v = validate($in, ['WorkerUid1' => ['int', 1, null, true], 'Note1' => ['text', 500, true]]);
            $open = (int) db_val("SELECT COUNT(*) FROM coo_deliverables_tb1 WHERE PRJid1 = ? AND ProducerUid1 = ? AND Status1 IN ('Not Started','In Progress','For Review','Blocked','On Hold')", [$p['PRJid1'], $v['WorkerUid1']]);
            if ($open) {
                json_error("REASSIGN THEIR $open OPEN TASK(S) FIRST // CARRYOVERS KEEP THEIR TASK IDS", 409);
            }
            $revoke = db_tx(function () use ($p, $v) {
                foreach (db_all('SELECT * FROM coo_allocations_tb1 WHERE PRJid1 = ? AND WorkerUid1 = ? AND Week1 >= ? AND Hours1 > 0', [$p['PRJid1'], $v['WorkerUid1'], monday_of(date('Y-m-d'))]) as $old) {
                    db_update('coo_allocations_tb1', 'ALCid1', (int) $old['ALCid1'], ['Hours1' => '0.00']);
                    audit('UPDATE', 'coo_allocations_tb1:' . $old['ALCid1'], ['Hours1' => $old['Hours1']], ['Hours1' => '0.00', 'reason' => $v['Note1']]);
                }
                return revoke_if_off_client((int) $v['WorkerUid1'], (int) $p['PRJid1'], $v['Note1']);
            });
            json_out(['message' => 'REMOVED FROM ' . $p['Code1'] . ($revoke ? " // ACCESS_REVOKE TSK-$revoke SENT TO THE CTO (SAME DAY)" : ' // STILL ON ANOTHER PROJECT OF THIS CLIENT'), 'revoke' => $revoke]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
