<?php
// CHRO People Desk - 09 // SEPARATION & OFFBOARDING (Employee Manual §11-12, KT-IT-003 §3.1).
// START SEPARATION -> Offboarding + OFFBOARD checklist + ACCESS_REVOKE (CTO) + FINAL_PAY (CFO, Exit1 + 30 days).
// Planned exit: ACCESS_REVOKE due the last working day 18:00, raised at least 3 working days ahead.
// Sudden / for-cause exit ("Immediate"): URGENT, due now + 1 hour, and the CHRO or CEO also calls the CTO.
// Status1 cannot become Exited until ACCESS_REVOKE is Done. No waiver of rights, religious reconciliation or
// payment is ever a condition. REQUEST COE -> a COE task due in 3 days.
declare(strict_types=1);
const APP_SYSTEM = 'chro';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_chro.php';

$user = require_login();

try {
    $a = action(['list', 'coe'], ['start', 'complete', 'exit_interview', 'coe_request', 'coe_done']);
    $in = input();

    switch ($a) {
        case 'list':
            require_perm('chro.employees.view');
            $year = (string) q('year', date('Y'));
            if (!preg_match('/^\d{4}$/', $year)) {
                json_error('YEAR', 422);
            }
            $rows = db_all("SELECT e.EMPid1, e.Code1, e.Title1, e.Division1, e.Type1, e.Status1, e.Start1, e.Exit1, e.ExitReason1, e.Regret1, u.Unamefull1, u.Ustats1 AS AccountStatus1,
                                   (SELECT CONCAT(t.TSKid1, '|', t.Status1, '|', COALESCE(t.Due1, ''), '|', t.Title1) FROM tasks_tb1 t WHERE t.Type1 = 'ACCESS_REVOKE' AND t.Ref1 = CONCAT('chro_employees_tb1:', e.EMPid1) ORDER BY t.TSKid1 DESC LIMIT 1) AS revoke1,
                                   (SELECT CONCAT(t.TSKid1, '|', t.Status1, '|', COALESCE(t.Due1, '')) FROM tasks_tb1 t WHERE t.Type1 = 'FINAL_PAY' AND t.Ref1 = CONCAT('chro_employees_tb1:', e.EMPid1) ORDER BY t.TSKid1 DESC LIMIT 1) AS finalpay1,
                                   (SELECT COUNT(*) FROM tasks_tb1 t WHERE t.Type1 = 'OFFBOARD' AND t.Status1 = 'Open' AND t.Ref1 = CONCAT('chro_employees_tb1:', e.EMPid1)) AS openItems
                              FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1
                             WHERE e.Status1 = 'Offboarding' OR (e.Exit1 IS NOT NULL AND YEAR(e.Exit1) = ?)
                             ORDER BY FIELD(e.Status1, 'Offboarding') DESC, e.Exit1 DESC", [$year]);
            foreach ($rows as &$r) {
                if ($r['revoke1']) {
                    [$id, $st, $due, $title] = explode('|', $r['revoke1'], 4);
                    $r['revoke1'] = ['TSKid1' => (int) $id, 'Status1' => $st, 'Due1' => $due ?: null, 'urgent' => str_contains($title, 'URGENT') ? 1 : 0, 'late' => str_contains($title, 'LATE NOTICE') ? 1 : 0];
                }
                if ($r['finalpay1']) {
                    [$id, $st, $due] = explode('|', $r['finalpay1'], 3);
                    $r['finalpay1'] = ['TSKid1' => (int) $id, 'Status1' => $st, 'Due1' => $due ?: null];
                }
            }
            unset($r);
            json_out($rows);

        case 'coe':
            require_perm('chro.employees.manage');
            json_out(db_all("SELECT t.*, u.Unamefull1 AS FromName, e.EMPid1, e.Code1, eu.Unamefull1 AS EmpName FROM tasks_tb1 t JOIN users_tb1 u ON u.Uid1 = t.Uid1
                               LEFT JOIN chro_employees_tb1 e ON t.Ref1 = CONCAT('chro_employees_tb1:', e.EMPid1) LEFT JOIN users_tb1 eu ON eu.Uid1 = e.AccountUid1
                              WHERE t.Type1 = 'COE' AND (t.Status1 = 'Open' OR t.Done1 >= DATE_SUB(NOW(), INTERVAL 60 DAY)) ORDER BY t.Status1 = 'Open' DESC, t.Due1"));

        case 'start':
            require_perm('chro.employees.manage');
            $e = emp_get(req_id());
            $v = validate($in, [
                'Exit1' => ['date', true], 'ExitReason1' => ['enum', EXIT_REASONS, true], 'Regret1' => ['bool'], 'Immediate' => ['bool'],
                'NoticeOn' => ['date', false], 'NoticeWaived' => ['bool'], 'Confirm' => ['bool'], 'Note1' => ['text', 2000, false],
            ]);
            religion_guard($v, ['Note1']);
            if (!in_array($e['Status1'], ['Pre-boarding', 'Onboarding', 'Active', 'On Leave'], true)) {
                json_error('SEPARATION ALREADY STARTED OR DONE (' . strtoupper($e['Status1']) . ')', 409);
            }
            if ((int) $e['AccountUid1'] === me_id()) {
                json_error('ANOTHER HR PERSON PROCESSES YOUR OWN SEPARATION', 403);
            }
            $immediate = !empty($v['Immediate']);
            $today = date('Y-m-d');
            if (!$immediate && $v['Exit1'] < $today) {
                json_error('A PLANNED EXIT CANNOT BE IN THE PAST // TICK IMMEDIATE FOR A SUDDEN EXIT', 422);
            }
            $id = (int) $e['EMPid1'];
            $warn = [];
            if ($v['ExitReason1'] === 'Just Cause' && !db_val("SELECT 1 FROM chro_cases_tb1 WHERE EMPid1 = ? AND Type1 = 'Discipline' AND Status1 IN ('Decided','Closed') AND DecideUid1 IS NOT NULL", [$id])) {
                json_error('JUST CAUSE NEEDS A DECIDED DISCIPLINE CASE (TWIN NOTICE + HEARING WHEN NEEDED) // NO DISMISSAL ON ACCUSATION ALONE', 409);
            }
            if ($v['ExitReason1'] === 'Resignation' && empty($v['NoticeWaived'])) {
                $noticeOn = $v['NoticeOn'] ?? $today;
                $days = (int) round((strtotime($v['Exit1']) - strtotime($noticeOn)) / 86400);
                if ($days < 30) {
                    $warn[] = "RESIGNATION NOTICE IS $days DAYS // 30 DAYS UNLESS THE COMPANY WAIVES IT";
                }
            }
            if ($v['ExitReason1'] === 'Authorized Cause') {
                $warn[] = 'AUTHORIZED CAUSE // A 30-DAY WRITTEN NOTICE TO THE EMPLOYEE AND TO DOLE IS REQUIRED' . ($v['Exit1'] < date('Y-m-d', strtotime('+30 days')) ? ' (EXIT IS LESS THAN 30 DAYS AWAY)' : '');
            }
            if ($v['ExitReason1'] === 'Probation Not Met') {
                $warn[] = 'PROBATION NOT MET // THE STANDARDS MUST HAVE BEEN MADE KNOWN AT ENGAGEMENT, AND THE EXIT IS BEFORE THE PROBATION END ' . ($e['Probation1'] ?? '—');
            }
            if ($warn && empty($v['Confirm'])) {
                json_out(['needsConfirm' => true, 'warnings' => $warn]);
            }
            $out = db_tx(function () use ($e, $v, $id, $immediate, $today, $warn) {
                $upd = ['Status1' => 'Offboarding', 'Exit1' => $v['Exit1'], 'ExitReason1' => $v['ExitReason1'], 'Regret1' => (int) ($v['Regret1'] ?? 0)];
                db_update('chro_employees_tb1', 'EMPid1', $id, $upd);
                audit('STATUS', "chro_employees_tb1:$id", ['Status1' => $e['Status1']], $upd + ['immediate' => (int) $immediate, 'warnings' => $warn, 'note' => $v['Note1'] ?? null]);
                $ref = "chro_employees_tb1:$id";
                $label = emp_label($e);
                $lastDay = $immediate ? $today : $v['Exit1'];
                foreach (setting_json('chro.checklist.offboard', []) ?: [] as $item) {
                    task_create('OFFBOARD', 'chro', $ref, "OFFBOARD // $label: " . $item['title'], null, $item['role'] ?? 'HR', "$lastDay 18:00:00");
                }
                if ($immediate) {
                    $revoke = task_create('ACCESS_REVOKE', 'cto', $ref, "URGENT // ACCESS REVOKE // $label: sudden exit", null, 'CTO', date('Y-m-d H:i:s', time() + 3600), null,
                        'URGENT sudden / for-cause exit: disable accounts, end vault access, rotate every vault secret the person could reveal, preserve records. The CHRO or CEO is calling the CTO now.');
                } else {
                    $late = $today > sub_business_days($v['Exit1'], 3);
                    $revoke = task_create('ACCESS_REVOKE', 'cto', $ref, ($late ? 'LATE NOTICE TO IT // ' : '') . "ACCESS REVOKE // $label: last day {$v['Exit1']}", null, 'CTO', "{$v['Exit1']} 18:00:00", null,
                        'Planned exit: disable accounts at the end of the last working day, end vault access, rotate every vault secret the person could reveal, collect the laptop and devices (IT wipes them), preserve records.');
                }
                $days = (int) setting('cfo.final_pay_days', 30);
                $fp = task_create('FINAL_PAY', 'cfo', $ref, "FINAL PAY // $label: exit {$v['Exit1']}", null, 'CFO', date('Y-m-d', strtotime($v['Exit1'] . " +$days days")) . ' 18:00:00', null,
                    'HR will send verified inputs (last salary, pro-rated 13th month, unused leave conversion). No waiver, religious reconciliation or payment is a condition of release.');
                return ['revoke' => $revoke, 'finalPay' => $fp];
            });
            json_out($out + ['Status1' => 'Offboarding', 'message' => $immediate ? 'URGENT ACCESS REVOKE SENT // CALL THE CTO NOW' : 'OFFBOARDING STARTED']);

        case 'complete':
            require_perm('chro.employees.manage');
            $e = emp_get(req_id());
            if ($e['Status1'] !== 'Offboarding') {
                json_error('ONLY OFFBOARDING EMPLOYEES', 409);
            }
            $rev = task_latest('ACCESS_REVOKE', 'chro_employees_tb1:' . $e['EMPid1']);
            if (!$rev || $rev['Status1'] !== 'Done') {
                json_error('BLOCKED // THE CTO HAS NOT FINISHED ACCESS_REVOKE (TSK-' . ($rev['TSKid1'] ?? '?') . ')', 409);
            }
            if ($e['Exit1'] > date('Y-m-d')) {
                json_error('THE LAST DAY IS ' . $e['Exit1'], 409);
            }
            db_update('chro_employees_tb1', 'EMPid1', (int) $e['EMPid1'], ['Status1' => 'Exited']);
            audit('STATUS', 'chro_employees_tb1:' . $e['EMPid1'], ['Status1' => 'Offboarding'], ['Status1' => 'Exited']);
            json_out(['Status1' => 'Exited']);

        case 'exit_interview':
            require_perm('chro.employees.manage');
            $e = emp_get(req_id());
            $v = validate($in, ['Declined' => ['bool'], 'Body1' => ['text', 5000, false]]);
            religion_guard($v, ['Body1']);
            $body = !empty($v['Declined']) ? 'EXIT INTERVIEW: offered, declined by the employee (voluntary).' : 'EXIT INTERVIEW (voluntary): ' . ($v['Body1'] ?? '');
            $id = db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => 'chro_employees_tb1:' . $e['EMPid1'], 'Type1' => 'Review', 'Body1' => $body, 'Visible1' => 0]);
            audit('CREATE', "notes_tb1:$id", null, ['Ref1' => 'chro_employees_tb1:' . $e['EMPid1'], 'Type1' => 'Review', 'exitInterview' => 1]);
            json_out(['NOTid1' => $id]);

        case 'coe_request':
            // the employee themself, or HR on behalf of anyone (including former employees)
            $v = validate($in, ['EMPid1' => ['int', 1, null, false], 'Purpose' => ['text', 200, false]]);
            religion_guard($v, ['Purpose']);
            $emp = (int) ($v['EMPid1'] ?? my_emp_id());
            if (!$emp) {
                json_error('NO EMPLOYEE RECORD FOR THIS ACCOUNT', 409);
            }
            if ($emp !== my_emp_id()) {
                require_perm('chro.employees.manage');
            }
            $e = emp_get($emp);
            if (task_open_exists('COE', "chro_employees_tb1:$emp")) {
                json_error('A COE REQUEST IS ALREADY OPEN', 409);
            }
            $id = task_create('COE', 'chro', "chro_employees_tb1:$emp", 'COE REQUEST // ' . $e['Code1'] . (!empty($v['Purpose']) ? ': ' . $v['Purpose'] : ''), null, 'HR', date('Y-m-d', strtotime('+3 days')) . ' 18:00:00');
            json_out(['TSKid1' => $id, 'message' => 'COE REQUESTED // DUE IN 3 DAYS']);

        case 'coe_done':
            require_perm('chro.employees.manage');
            $t = task_get(req_id());
            if (!$t || $t['Type1'] !== 'COE') {
                json_error('NOT A COE REQUEST', 422);
            }
            $empId = (int) substr($t['Ref1'], strlen('chro_employees_tb1:'));
            if (!db_val("SELECT 1 FROM files_tb1 WHERE Ref1 = ? AND Kind1 = 'Certificate' AND FILdate1 >= ?", ["chro_employees_tb1:$empId", $t['TSKdate1']])) {
                json_error('UPLOAD THE SIGNED COE (KIND CERTIFICATE) TO THE EMPLOYEE RECORD FIRST', 409);
            }
            $note = validate($in, ['Note1' => ['text', 1000, true]])['Note1'];
            json_out(task_set_status((int) $t['TSKid1'], 'Done', $note));
    }
} catch (Throwable $e) {
    fail_server($e);
}
