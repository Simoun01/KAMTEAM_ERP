<?php
// COO Delivery Ops - 05 // TIMESHEETS. Weekly grid (projects / tasks x days), SUBMIT WEEK →, approval by the project's PM,
// Division Manager or the COO (never your own). Approved weeks are locked. Record all time actually worked:
// hours in 0.25 steps, at most 16 a day, never in the future. Missing timesheets: Amber on Monday, Red on Wednesday.
declare(strict_types=1);
const APP_SYSTEM = 'coo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_coo.php';

$user = require_login();

function week_param(): string
{
    $w = (string) (q('week') ?? input()['week'] ?? monday_of(date('Y-m-d')));
    $d = DateTime::createFromFormat('!Y-m-d', $w);
    if (!$d || $d->format('Y-m-d') !== $w) {
        json_error('WEEK MUST BE A DATE (YYYY-MM-DD)', 422);
    }
    return monday_of($w);
}

/** Projects the current user may log time on: allocated, producing a task, PM / recurring owner, or assigned a ticket. */
function loggable_projects(): array
{
    return db_all("SELECT p.PRJid1, p.Code1, p.Name1, p.Package1, p.Status1 FROM coo_projects_tb1 p
                    WHERE p.Status1 IN ('Onboarding','Active','On Hold','Handover','Recurring') AND (
                          p.PmUid1 = ? OR p.DivUid1 = ? OR p.RecurringUid1 = ?
                          OR EXISTS (SELECT 1 FROM coo_allocations_tb1 a WHERE a.PRJid1 = p.PRJid1 AND a.WorkerUid1 = ? AND a.Hours1 > 0 AND a.Week1 >= DATE_SUB(CURDATE(), INTERVAL 35 DAY))
                          OR EXISTS (SELECT 1 FROM coo_deliverables_tb1 d WHERE d.PRJid1 = p.PRJid1 AND d.ProducerUid1 = ? AND d.Status1 <> 'Cancelled')
                          OR EXISTS (SELECT 1 FROM coo_tickets_tb1 t WHERE t.PRJid1 = p.PRJid1 AND t.AssignUid1 = ?))
                    ORDER BY p.Code1", array_fill(0, 6, me_id()));
}

/** May the current user approve time on this project? PM of the project, its Division Manager, or the COO. */
function approver_of(int $prjId): bool
{
    if (!can('coo.timesheets.approve')) {
        return false;
    }
    if (is_role('COO')) {
        return true;
    }
    return (bool) db_val('SELECT 1 FROM coo_projects_tb1 WHERE PRJid1 = ? AND (PmUid1 = ? OR DivUid1 = ?)', [$prjId, me_id(), me_id()]);
}

/** Missing-timesheet flag for last week: Amber from Monday, Red from Wednesday (settings coo.timesheet_reminders). */
function missing_level(): string
{
    $s = setting_json('coo.timesheet_reminders', ['amberDay' => 'Monday', 'redDay' => 'Wednesday']);
    $dow = (int) date('N');
    $red = (int) date('N', strtotime((string) ($s['redDay'] ?? 'Wednesday')));
    return $dow >= $red ? 'R' : 'A';
}

try {
    $a = action(['week', 'approvals', 'missing', 'history'], ['save', 'submit_week', 'approve', 'reject']);
    $in = input();

    switch ($a) {
        case 'week':
            require_perm('coo.timesheets.log');
            $w = week_param();
            $end = date('Y-m-d', strtotime("$w +6 days"));
            $rows = db_all('SELECT t.*, p.Code1 AS Project, d.Title1 AS Task, a.Unamefull1 AS ApprovedBy FROM coo_timesheets_tb1 t JOIN coo_projects_tb1 p ON p.PRJid1 = t.PRJid1
                              LEFT JOIN coo_deliverables_tb1 d ON d.DLVid1 = t.DLVid1 LEFT JOIN users_tb1 a ON a.Uid1 = t.ApproveUid1
                             WHERE t.Uid1 = ? AND t.Work1 BETWEEN ? AND ? ORDER BY t.PRJid1, t.DLVid1, t.Work1', [me_id(), $w, $end]);
            $projects = loggable_projects();
            foreach ($projects as &$p) {
                $p['tasks'] = db_all("SELECT DLVid1, Title1, Status1 FROM coo_deliverables_tb1 WHERE PRJid1 = ? AND ProducerUid1 = ? AND Status1 IN ('Not Started','In Progress','For Review','Blocked','On Hold') ORDER BY Due1", [$p['PRJid1'], me_id()]);
            }
            unset($p);
            $alloc = db_all('SELECT a.PRJid1, p.Code1, a.Hours1 FROM coo_allocations_tb1 a JOIN coo_projects_tb1 p ON p.PRJid1 = a.PRJid1 WHERE a.WorkerUid1 = ? AND a.Week1 = ? AND a.Hours1 > 0', [me_id(), $w]);
            $totals = db_all('SELECT Work1, SUM(Hours1) h FROM coo_timesheets_tb1 WHERE Uid1 = ? AND Work1 BETWEEN ? AND ? GROUP BY Work1', [me_id(), $w, $end]);
            json_out(['week' => $w, 'end' => $end, 'rows' => $rows, 'projects' => $projects, 'allocations' => $alloc, 'dayTotals' => array_column($totals, 'h', 'Work1'),
                'weekTotal' => (string) db_val('SELECT COALESCE(SUM(Hours1), 0) FROM coo_timesheets_tb1 WHERE Uid1 = ? AND Work1 BETWEEN ? AND ?', [me_id(), $w, $end]),
                'available' => available_hours(me_id(), $w), 'locked' => (bool) array_filter($rows, fn ($r) => $r['Status1'] === 'Approved')]);

        case 'save':
            require_perm('coo.timesheets.log');
            $w = week_param();
            $end = date('Y-m-d', strtotime("$w +6 days"));
            $entries = $in['entries'] ?? null;
            if (!is_array($entries) || !$entries || count($entries) > 200) {
                json_error('NO ENTRIES', 422);
            }
            $allowed = array_map('intval', array_column(loggable_projects(), 'PRJid1'));
            $emp = db_one('SELECT Start1, Exit1 FROM chro_employees_tb1 WHERE AccountUid1 = ?', [me_id()]);
            $n = db_tx(function () use ($entries, $w, $end, $allowed, $emp) {
                $n = 0;
                foreach ($entries as $e) {
                    $v = validate(is_array($e) ? $e : [], ['TIMid1' => ['int', 1, null, false], 'PRJid1' => ['int', 1, null, true], 'DLVid1' => ['int', 1, null, false], 'Work1' => ['date', true],
                        'Hours1' => ['dec', 0, 16, true, 2], 'Billable1' => ['bool'], 'Notes1' => ['text', 300, false]]);
                    if ($v['Work1'] < $w || $v['Work1'] > $end) {
                        json_error('EVERY ENTRY MUST FALL IN THE WEEK OF ' . $w, 422);
                    }
                    if ($v['Work1'] > date('Y-m-d')) {
                        json_error('NO TIME IN THE FUTURE // RECORD TIME ACTUALLY WORKED', 422);
                    }
                    if ($emp && ($v['Work1'] < $emp['Start1'] || ($emp['Exit1'] && $v['Work1'] > $emp['Exit1']))) {
                        json_error('THE DATE IS OUTSIDE YOUR EMPLOYMENT DATES', 422);
                    }
                    if (fmod((float) $v['Hours1'] * 4, 1.0) !== 0.0) {
                        json_error('HOURS ARE IN 0.25 STEPS', 422);
                    }
                    if (!in_array((int) $v['PRJid1'], $allowed, true)) {
                        json_error('YOU ARE NOT ASSIGNED TO PROJECT ' . $v['PRJid1'], 403);
                    }
                    if (!empty($v['DLVid1']) && !db_val('SELECT 1 FROM coo_deliverables_tb1 WHERE DLVid1 = ? AND PRJid1 = ?', [$v['DLVid1'], $v['PRJid1']])) {
                        json_error('THE TASK IS NOT ON THAT PROJECT', 422);
                    }
                    $row = ['PRJid1' => $v['PRJid1'], 'DLVid1' => $v['DLVid1'] ?? null, 'Work1' => $v['Work1'], 'Hours1' => $v['Hours1'], 'Billable1' => (int) ($v['Billable1'] ?? 1), 'Notes1' => $v['Notes1'] ?? null];
                    if (!empty($v['TIMid1'])) {
                        $old = db_one('SELECT * FROM coo_timesheets_tb1 WHERE TIMid1 = ? AND Uid1 = ?', [$v['TIMid1'], me_id()]) ?? json_error('ENTRY NOT FOUND', 404);
                        if (!in_array($old['Status1'], ['Draft', 'Rejected'], true)) {
                            json_error("ENTRY {$old['Work1']} IS {$old['Status1']} // SUBMITTED AND APPROVED TIME IS LOCKED", 409);
                        }
                        [$b, $af] = audit_diff($old, $row + ['Status1' => 'Draft']);
                        if ($af) {
                            db_update('coo_timesheets_tb1', 'TIMid1', (int) $old['TIMid1'], $af);
                            audit('UPDATE', 'coo_timesheets_tb1:' . $old['TIMid1'], $b, $af);
                            $n++;
                        }
                    } elseif ((float) $row['Hours1'] > 0) {
                        $row = ['Uid1' => me_id(), 'Status1' => 'Draft'] + $row;
                        audit('CREATE', 'coo_timesheets_tb1:' . db_insert('coo_timesheets_tb1', $row), null, $row);
                        $n++;
                    }
                }
                $over = db_val('SELECT Work1 FROM coo_timesheets_tb1 WHERE Uid1 = ? AND Work1 BETWEEN ? AND ? GROUP BY Work1 HAVING SUM(Hours1) > 16 LIMIT 1', [me_id(), $w, $end]);
                if ($over) {
                    json_error("MORE THAN 16 HOURS ON $over", 422);
                }
                return $n;
            });
            json_out(['saved' => $n, 'message' => "$n ENTR" . ($n === 1 ? 'Y' : 'IES') . ' SAVED (DRAFT)']);

        case 'submit_week':
            require_perm('coo.timesheets.log');
            $w = week_param();
            $end = date('Y-m-d', strtotime("$w +6 days"));
            if ($w > date('Y-m-d')) {
                json_error('A FUTURE WEEK CANNOT BE SUBMITTED', 422);
            }
            $ids = array_column(db_all("SELECT TIMid1 FROM coo_timesheets_tb1 WHERE Uid1 = ? AND Work1 BETWEEN ? AND ? AND Status1 IN ('Draft','Rejected') AND Hours1 > 0", [me_id(), $w, $end]), 'TIMid1');
            if (!$ids) {
                json_error('NOTHING TO SUBMIT FOR THE WEEK OF ' . $w, 409);
            }
            db_tx(function () use ($ids) {
                foreach ($ids as $id) {
                    db_update('coo_timesheets_tb1', 'TIMid1', (int) $id, ['Status1' => 'Submitted']);
                }
                audit('SUBMIT', 'users_tb1:' . me_id(), null, ['timesheets' => $ids]);
            });
            json_out(['message' => count($ids) . ' ENTRIES SUBMITTED // YOUR PM OR DIVISION MANAGER APPROVES']);

        case 'approvals':
            require_perm('coo.timesheets.approve');
            $params = [me_id()];
            $scope = is_role('COO') ? '1 = 1' : '(p.PmUid1 = ? OR p.DivUid1 = ?)';
            if (!is_role('COO')) {
                array_push($params, me_id(), me_id());
            }
            $rows = db_all("SELECT t.Uid1, u.Unamefull1, e.Title1, e.Division1, t.PRJid1, p.Code1 AS Project, DATE_SUB(t.Work1, INTERVAL WEEKDAY(t.Work1) DAY) AS week,
                                   SUM(t.Hours1) AS hours, SUM(CASE WHEN t.Billable1 = 1 THEN t.Hours1 ELSE 0 END) AS billable, COUNT(*) AS entries, GROUP_CONCAT(t.TIMid1) AS ids
                              FROM coo_timesheets_tb1 t JOIN coo_projects_tb1 p ON p.PRJid1 = t.PRJid1 JOIN users_tb1 u ON u.Uid1 = t.Uid1 LEFT JOIN chro_employees_tb1 e ON e.AccountUid1 = t.Uid1
                             WHERE t.Status1 = 'Submitted' AND t.Uid1 <> ? AND $scope
                             GROUP BY t.Uid1, u.Unamefull1, e.Title1, e.Division1, t.PRJid1, p.Code1, week ORDER BY week, u.Unamefull1", $params);
            foreach ($rows as &$r) {
                $r['detail'] = db_all('SELECT t.TIMid1, t.Work1, t.Hours1, t.Billable1, t.Notes1, d.Title1 AS Task FROM coo_timesheets_tb1 t LEFT JOIN coo_deliverables_tb1 d ON d.DLVid1 = t.DLVid1
                                        WHERE t.TIMid1 IN (' . implode(',', array_map('intval', explode(',', (string) $r['ids']))) . ') ORDER BY t.Work1');
            }
            unset($r);
            json_out($rows);

        case 'approve':
        case 'reject':
            require_perm('coo.timesheets.approve');
            $ids = array_values(array_unique(array_map('intval', (array) ($in['ids'] ?? []))));
            if (!$ids || count($ids) > 500) {
                json_error('NO ENTRIES SELECTED', 422);
            }
            $reason = $a === 'reject' ? validate($in, ['Note1' => ['text', 250, true]])['Note1'] : null;
            $rows = db_all('SELECT * FROM coo_timesheets_tb1 WHERE TIMid1 IN (' . implode(',', array_fill(0, count($ids), '?')) . ')', $ids);
            if (count($rows) !== count($ids)) {
                json_error('ENTRY NOT FOUND', 404);
            }
            foreach ($rows as $r) {
                if ((int) $r['Uid1'] === me_id()) {
                    json_error('NO SELF-APPROVAL // ANOTHER PERSON APPROVES YOUR TIME', 403);
                }
                if ($r['Status1'] !== 'Submitted') {
                    json_error("ENTRY {$r['TIMid1']} IS {$r['Status1']} // ONLY SUBMITTED TIME IS APPROVED OR REJECTED", 409);
                }
                if (!approver_of((int) $r['PRJid1'])) {
                    json_error('YOU ARE NOT THE PM OR DIVISION MANAGER OF PROJECT ' . $r['PRJid1'], 403);
                }
            }
            db_tx(function () use ($rows, $a, $reason) {
                foreach ($rows as $r) {
                    $upd = $a === 'approve' ? ['Status1' => 'Approved', 'ApproveUid1' => me_id(), 'Approved1' => date('Y-m-d H:i:s')]
                        : ['Status1' => 'Rejected', 'Notes1' => mb_substr('[RETURNED: ' . $reason . '] ' . ($r['Notes1'] ?? ''), 0, 300)];
                    db_update('coo_timesheets_tb1', 'TIMid1', (int) $r['TIMid1'], $upd);
                    audit($a === 'approve' ? 'APPROVE' : 'REJECT', 'coo_timesheets_tb1:' . $r['TIMid1'], ['Status1' => 'Submitted'], $upd);
                }
            });
            json_out(['message' => count($rows) . ' ENTRIES ' . ($a === 'approve' ? 'APPROVED // LOCKED' : 'RETURNED TO THE PERSON')]);

        case 'missing':
            require_any(['coo.timesheets.approve', 'coo.capacity.view']);
            $last = date('Y-m-d', strtotime(monday_of(date('Y-m-d')) . ' -7 days'));
            $end = date('Y-m-d', strtotime("$last +6 days"));
            $rows = db_all("SELECT DISTINCT a.WorkerUid1 AS Uid1, u.Unamefull1, e.Title1, e.Division1,
                                   (SELECT COALESCE(SUM(t.Hours1), 0) FROM coo_timesheets_tb1 t WHERE t.Uid1 = a.WorkerUid1 AND t.Work1 BETWEEN ? AND ? AND t.Status1 IN ('Submitted','Approved')) AS submitted,
                                   (SELECT COALESCE(SUM(t.Hours1), 0) FROM coo_timesheets_tb1 t WHERE t.Uid1 = a.WorkerUid1 AND t.Work1 BETWEEN ? AND ? AND t.Status1 IN ('Draft','Rejected')) AS draft
                              FROM coo_allocations_tb1 a JOIN users_tb1 u ON u.Uid1 = a.WorkerUid1 LEFT JOIN chro_employees_tb1 e ON e.AccountUid1 = a.WorkerUid1
                             WHERE a.Week1 = ? AND a.Hours1 > 0 AND u.Ustats1 = 'Active' AND (e.Exit1 IS NULL OR e.Exit1 >= ?)
                            HAVING submitted = 0 ORDER BY u.Unamefull1", [$last, $end, $last, $end, $last, $last]);
            $lvl = missing_level();
            json_out(['week' => $last, 'level' => $lvl, 'rows' => $rows, 'rule' => 'Amber on Monday, Red from Wednesday']);

        case 'history':
            require_perm('coo.timesheets.log');
            $rows = db_all("SELECT DATE_SUB(Work1, INTERVAL WEEKDAY(Work1) DAY) AS week, SUM(Hours1) AS hours, SUM(CASE WHEN Billable1 = 1 THEN Hours1 ELSE 0 END) AS billable,
                                   GROUP_CONCAT(DISTINCT Status1) AS statuses
                              FROM coo_timesheets_tb1 WHERE Uid1 = ? GROUP BY week ORDER BY week DESC LIMIT 16", [me_id()]);
            json_out($rows);
    }
} catch (Throwable $e) {
    fail_server($e);
}
