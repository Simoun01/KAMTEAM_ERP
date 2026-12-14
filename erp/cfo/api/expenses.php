<?php
// CFO Finance Desk - 05 // EXPENSES, PAYROLL & PAYABLES (Accountant, Payroll Officer; CFO authorizes).
//  Expenses and payables are one table (a bill = Status1 Unpaid / Scheduled). Every expense needs a business purpose
//  (Notes1) and a supporting file before it is marked Paid. Delivery1 = cost of delivery. Corporate Giving needs CFO approval.
//  PAYROLL (from CHRO, Ref1 period:YYYY-MM): the Payroll Officer attaches the Payroll Register to the task and prepares the
//  payroll expense rows (totals only, tagged [TSK:id]); the CFO authorizes (task Done) before anything is marked Paid.
//  Individual pay is never shown outside the register file. FINAL_PAY: due cfo.final_pay_days after the exit date,
//  itemized calculation attached as a file; overdue turns Red.
declare(strict_types=1);
const APP_SYSTEM = 'cfo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cfo.php';

$user = require_login();

const DELIVERY_DIVS = ['SEARCH', 'DIGMKT', 'BIZSYS', 'SOFTWARE', 'INTSYS', 'TECHSUP'];

function exp_get(int $id): array
{
    $e = db_one('SELECT e.*, u.Unamefull1 AS CreatedBy FROM cfo_expenses_tb1 e JOIN users_tb1 u ON u.Uid1 = e.Uid1 WHERE e.EXPid1 = ?', [$id]) ?? json_error('EXPENSE NOT FOUND', 404);
    $e['task'] = preg_match('/\[TSK:(\d+)\]/', (string) $e['Notes1'], $m) ? (int) $m[1] : null;
    return $e;
}
function exp_files(int $id): int
{
    return (int) db_val('SELECT COUNT(*) FROM files_tb1 WHERE Ref1 = ?', ["cfo_expenses_tb1:$id"]);
}
function giving_approved(int $id): bool
{
    return (bool) db_val("SELECT 1 FROM audit_tb1 WHERE Ref1 = ? AND Action1 = 'APPROVE' LIMIT 1", ["cfo_expenses_tb1:$id"]);
}
function task_files(int $tid, ?string $kind = null): array
{
    $sql = 'SELECT f.FILid1, f.Kind1, f.Name1, f.Class1, f.FILdate1, f.Uid1, u.Unamefull1 AS Author FROM files_tb1 f JOIN users_tb1 u ON u.Uid1 = f.Uid1 WHERE f.Ref1 = ?';
    $p = ["tasks_tb1:$tid"];
    if ($kind) {
        $sql .= ' AND f.Kind1 = ?';
        $p[] = $kind;
    }
    return db_all($sql . ' ORDER BY f.FILid1', $p);
}
function task_rows(int $tid): array
{
    return db_all('SELECT EXPid1, Uid1, Category1, Amount1, Status1, Due1, Date1, Period1 FROM cfo_expenses_tb1 WHERE Notes1 LIKE ? ORDER BY EXPid1', ["%[TSK:$tid]%"]);
}
/** Why an expense cannot be marked Paid yet (null = it can). */
function pay_blocker(array $e): ?string
{
    if ($e['task']) {
        $t = task_get($e['task']);
        if (!$t || $t['Status1'] !== 'Done') {
            return 'THE CFO AUTHORIZES ' . ($t['Type1'] ?? 'PAYROLL') . ' FIRST (TSK-' . $e['task'] . ')';
        }
        return null;
    }
    if (exp_files((int) $e['EXPid1']) === 0) {
        return 'ATTACH THE SUPPORTING FILE FIRST (RECEIPT / BILL)';
    }
    if ($e['Category1'] === 'Corporate Giving' && !giving_approved((int) $e['EXPid1'])) {
        return 'CORPORATE GIVING NEEDS CFO APPROVAL FIRST';
    }
    return null;
}
function emp_of_task(array $t): ?array
{
    return db_one('SELECT e.EMPid1, e.Code1, e.Title1, e.Division1, e.Exit1, e.Status1 FROM chro_employees_tb1 e WHERE e.EMPid1 = ?', [ref_id($t['Ref1'])]);
}
/** Validates one expense row (create / import). */
function exp_rules(): array
{
    return ['Date1' => ['date', true], 'Category1' => ['enum', EXP_CATEGORIES, true], 'Delivery1' => ['bool'], 'Vendor1' => ['str', 150, false], 'Amount1' => ['money', true],
        'Due1' => ['date', false], 'Status1' => ['enum', ['Unpaid', 'Scheduled', 'Paid'], false], 'Notes1' => ['text', 300, true]];
}

try {
    $a = action(['list', 'get', 'calendar', 'payroll', 'payroll_get', 'finalpay'],
        ['create', 'update', 'schedule', 'mark_paid', 'approve_giving', 'import_preview', 'import_commit', 'payroll_prepare', 'finalpay_prepare', 'authorize']);
    $in = input();

    switch ($a) {
        case 'list':
            require_perm('cfo.expenses.view');
            $p = list_paging(['date' => 'e.Date1', 'amount' => 'e.Amount1', 'category' => 'e.Category1', 'status' => 'e.Status1', 'due' => 'e.Due1', 'period' => 'e.Period1'], 'e.Date1 DESC, e.EXPid1 DESC');
            $w = ['1 = 1'];
            $params = [];
            foreach (['Category1' => EXP_CATEGORIES, 'Status1' => EXP_STATUSES] as $f => $ok) {
                if (in_array(q($f), $ok, true)) {
                    $w[] = "e.$f = ?";
                    $params[] = q($f);
                }
            }
            if (q('Status1') === 'payable') {
                $w[] = "e.Status1 IN ('Unpaid','Scheduled')";
            }
            if (period_ok((string) q('Period1', ''))) {
                $w[] = 'e.Period1 = ?';
                $params[] = q('Period1');
            }
            if (q('Delivery1') === '1' || q('Delivery1') === '0') {
                $w[] = 'e.Delivery1 = ?';
                $params[] = (int) q('Delivery1');
            }
            if ($qq = trim((string) q('q', ''))) {
                $w[] = '(e.Vendor1 LIKE ? OR e.Notes1 LIKE ?)';
                array_push($params, "%$qq%", "%$qq%");
            }
            $base = 'FROM cfo_expenses_tb1 e WHERE ' . implode(' AND ', $w);
            $res = paged("e.*, (SELECT COUNT(*) FROM files_tb1 f WHERE f.Ref1 = CONCAT('cfo_expenses_tb1:', e.EXPid1)) AS files,
                          (e.Notes1 LIKE '%[TSK:%') AS payroll, (e.Status1 <> 'Paid' AND e.Due1 < CURDATE()) AS overdue", $base, $params, $p);
            $res['total'] = (int) $res['total'];
            $res['sum'] = dsql("SELECT COALESCE(SUM(e.Amount1), 0) $base", $params);
            $res['locked'] = locked_through();
            json_out($res);

        case 'get':
            require_perm('cfo.expenses.view');
            $e = exp_get(req_id());
            $e['files'] = exp_files((int) $e['EXPid1']);
            $e['givingApproved'] = $e['Category1'] === 'Corporate Giving' ? giving_approved((int) $e['EXPid1']) : null;
            $e['blocker'] = $e['Status1'] === 'Paid' ? null : pay_blocker($e);
            $e['locked'] = is_locked($e['Date1']);
            $e['canEdit'] = can('cfo.expenses.manage') && $e['Status1'] !== 'Paid' && !$e['locked'] && !$e['task'];
            $e['canPay'] = (can('cfo.expenses.manage') || can('cfo.payroll.prepare')) && $e['Status1'] !== 'Paid' && !$e['blocker'];
            $e['canApproveGiving'] = $e['Category1'] === 'Corporate Giving' && !$e['givingApproved'] && can('cfo.approvals.decide') && (int) $e['Uid1'] !== me_id();
            json_out($e);

        case 'calendar':
            require_perm('cfo.expenses.view');
            $rows = db_all("SELECT e.EXPid1, e.Category1, e.Vendor1, e.Amount1, e.Due1, e.Status1, e.Notes1, (e.Due1 < CURDATE()) AS overdue,
                                   (SELECT COUNT(*) FROM files_tb1 f WHERE f.Ref1 = CONCAT('cfo_expenses_tb1:', e.EXPid1)) AS files
                              FROM cfo_expenses_tb1 e WHERE e.Status1 IN ('Unpaid','Scheduled') ORDER BY (e.Due1 IS NULL), e.Due1");
            foreach ($rows as &$r) {
                $r['blocker'] = pay_blocker(exp_get((int) $r['EXPid1']));
            }
            unset($r);
            json_out(['rows' => $rows, 'next30' => dsql("SELECT COALESCE(SUM(Amount1), 0) FROM cfo_expenses_tb1 WHERE Status1 IN ('Unpaid','Scheduled') AND Due1 <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)"),
                'overdue' => dsql("SELECT COALESCE(SUM(Amount1), 0) FROM cfo_expenses_tb1 WHERE Status1 IN ('Unpaid','Scheduled') AND Due1 < CURDATE()")]);

        case 'payroll':
            require_any(['cfo.payroll.prepare', 'cfo.payroll.approve']);
            $rows = db_all("SELECT t.TSKid1, t.Ref1, t.Title1, t.Status1, t.Due1, t.TSKdate1, t.Done1, t.DoneUid1, d.Unamefull1 AS DoneName, (t.Status1 = 'Open' AND t.Due1 < NOW()) AS overdue
                              FROM tasks_tb1 t LEFT JOIN users_tb1 d ON d.Uid1 = t.DoneUid1 WHERE t.Type1 = 'PAYROLL' AND t.ToSys1 = 'cfo' ORDER BY t.Ref1 DESC LIMIT 24");
            foreach ($rows as &$r) {
                $r['register'] = count(task_files((int) $r['TSKid1'], 'Payroll Register'));
                $tr = task_rows((int) $r['TSKid1']);
                $r['prepared'] = count($tr);
                $r['total'] = array_reduce($tr, fn ($s, $x) => dadd($s, (string) $x['Amount1']), '0.00');
                $r['paid'] = $tr && !array_filter($tr, fn ($x) => $x['Status1'] !== 'Paid');
            }
            unset($r);
            json_out($rows);

        case 'payroll_get':
            require_any(['cfo.payroll.prepare', 'cfo.payroll.approve']);
            $t = cfo_task(req_id());
            if (!in_array($t['Type1'], ['PAYROLL', 'FINAL_PAY'], true)) {
                json_error('NOT A PAYROLL TASK', 404);
            }
            $t['FromName'] = db_val('SELECT Unamefull1 FROM users_tb1 WHERE Uid1 = ?', [$t['Uid1']]);
            $t['files'] = task_files((int) $t['TSKid1']);
            $t['hrFiles'] = $t['Type1'] === 'PAYROLL' ? db_all('SELECT FILid1, Kind1, Name1, Class1, FILdate1 FROM files_tb1 WHERE Ref1 = ? ORDER BY FILid1', [$t['Ref1']]) : [];
            $t['rows'] = task_rows((int) $t['TSKid1']);
            $t['total'] = array_reduce($t['rows'], fn ($s, $x) => dadd($s, (string) $x['Amount1']), '0.00');
            $t['employee'] = $t['Type1'] === 'FINAL_PAY' ? emp_of_task($t) : null;
            if ($t['employee']) {
                $t['payDue'] = $t['employee']['Exit1'] ? date('Y-m-d', strtotime($t['employee']['Exit1'] . ' +' . (int) setting('cfo.final_pay_days', '30') . ' days')) : null;
            }
            $kind = $t['Type1'] === 'PAYROLL' ? 'Payroll Register' : null;
            $preparers = array_unique(array_merge(array_column($t['rows'], 'Uid1'), array_column(task_files((int) $t['TSKid1'], $kind), 'Uid1')));
            $t['canPrepare'] = can('cfo.payroll.prepare') && $t['Status1'] === 'Open' && !$t['rows'];
            $t['canAuthorize'] = can('cfo.payroll.approve') && $t['Status1'] === 'Open' && $t['rows'] && !in_array(me_id(), array_map('intval', $preparers), true);
            json_out($t);

        case 'finalpay':
            require_any(['cfo.payroll.prepare', 'cfo.payroll.approve']);
            $days = (int) setting('cfo.final_pay_days', '30');
            $rows = db_all("SELECT t.TSKid1, t.Ref1, t.Title1, t.Status1, t.Done1, e.Code1, e.Title1 AS Position, e.Division1, e.Exit1,
                                   DATE_ADD(e.Exit1, INTERVAL $days DAY) AS payDue, (t.Status1 = 'Open' AND DATE_ADD(e.Exit1, INTERVAL $days DAY) < CURDATE()) AS overdue
                              FROM tasks_tb1 t JOIN chro_employees_tb1 e ON t.Ref1 = CONCAT('chro_employees_tb1:', e.EMPid1)
                             WHERE t.Type1 = 'FINAL_PAY' AND t.ToSys1 = 'cfo' ORDER BY t.Status1 = 'Open' DESC, payDue");
            foreach ($rows as &$r) {
                $r['files'] = count(task_files((int) $r['TSKid1']));
                $r['prepared'] = count(task_rows((int) $r['TSKid1']));
            }
            unset($r);
            json_out(['days' => $days, 'rows' => $rows]);

        case 'create':
            require_perm('cfo.expenses.manage');
            $v = validate($in, exp_rules());
            $v['Status1'] ??= 'Unpaid';
            if ($v['Category1'] === 'Corporate Giving' && $v['Status1'] === 'Paid') {
                json_error('CORPORATE GIVING NEEDS CFO APPROVAL BEFORE IT IS PAID // RECORD IT UNPAID', 409);
            }
            if (str_ends_with($v['Category1'], 'Payroll')) {
                json_error('PAYROLL EXPENSES ARE PREPARED FROM THE PAYROLL TASK (05 // PAYROLL)', 409);
            }
            if ($v['Status1'] === 'Paid') {
                json_error('RECORD IT UNPAID, ATTACH THE SUPPORTING FILE, THEN MARK PAID →', 409);
            }
            guard_period($v['Date1'], 'AN EXPENSE');
            $v['Period1'] = substr($v['Date1'], 0, 7);
            $v['Uid1'] = me_id();
            $v['Delivery1'] = (int) ($v['Delivery1'] ?? (in_array($v['Category1'], ['Delivery Payroll', 'Contractors', 'Client Third-Party Costs'], true) ? 1 : 0));
            $id = db_insert('cfo_expenses_tb1', $v);
            audit('CREATE', "cfo_expenses_tb1:$id", null, $v);
            json_out(['EXPid1' => $id, 'message' => 'EXPENSE RECORDED // ATTACH THE SUPPORTING FILE']);

        case 'update':
            require_perm('cfo.expenses.manage');
            $e = exp_get(req_id());
            if ($e['Status1'] === 'Paid' || $e['task']) {
                json_error($e['task'] ? 'PAYROLL ROWS CHANGE ONLY THROUGH THEIR TASK' : 'A PAID EXPENSE IS LOCKED // A CORRECTION IS A NEW ENTRY', 409);
            }
            guard_period($e['Date1'], 'THIS EXPENSE');
            $v = validate($in, array_diff_key(exp_rules(), ['Status1' => 1]));
            guard_period($v['Date1'], 'THE NEW DATE');
            if (str_ends_with($v['Category1'], 'Payroll')) {
                json_error('PAYROLL EXPENSES ARE PREPARED FROM THE PAYROLL TASK', 409);
            }
            $v['Period1'] = substr($v['Date1'], 0, 7);
            $v['Delivery1'] = (int) ($v['Delivery1'] ?? 0);
            db_update('cfo_expenses_tb1', 'EXPid1', (int) $e['EXPid1'], $v);
            audit('UPDATE', 'cfo_expenses_tb1:' . $e['EXPid1'], array_intersect_key($e, $v), $v);
            json_out(['message' => 'SAVED']);

        case 'schedule':
            require_any(['cfo.expenses.manage', 'cfo.payroll.prepare']);
            $e = exp_get(req_id());
            if ($e['Status1'] === 'Paid') {
                json_error('ALREADY PAID', 409);
            }
            $v = validate($in, ['Due1' => ['date', true]]);
            $upd = ['Status1' => 'Scheduled', 'Due1' => $v['Due1']];
            db_update('cfo_expenses_tb1', 'EXPid1', (int) $e['EXPid1'], $upd);
            audit('UPDATE', 'cfo_expenses_tb1:' . $e['EXPid1'], ['Status1' => $e['Status1'], 'Due1' => $e['Due1']], $upd);
            json_out(['message' => 'SCHEDULED FOR ' . $v['Due1']]);

        case 'mark_paid':
            require_any(['cfo.expenses.manage', 'cfo.payroll.prepare']);
            $e = exp_get(req_id());
            if ($e['Status1'] === 'Paid') {
                json_error('ALREADY PAID', 409);
            }
            if ($e['task'] && !can('cfo.payroll.prepare')) {
                json_error('PAYROLL ROWS ARE MARKED PAID BY THE PAYROLL OFFICER', 403);
            }
            if ($why = pay_blocker($e)) {
                json_error($why, 409);
            }
            guard_period($e['Date1'], 'THIS EXPENSE');
            $upd = ['Status1' => 'Paid'];
            db_update('cfo_expenses_tb1', 'EXPid1', (int) $e['EXPid1'], $upd);
            audit('PAY', 'cfo_expenses_tb1:' . $e['EXPid1'], ['Status1' => $e['Status1']], $upd + ['paidOn' => date('Y-m-d')]);
            json_out(['message' => 'MARKED PAID']);

        case 'approve_giving':
            require_perm('cfo.approvals.decide');
            $e = exp_get(req_id());
            if ($e['Category1'] !== 'Corporate Giving') {
                json_error('ONLY CORPORATE GIVING NEEDS THIS APPROVAL', 422);
            }
            if ((int) $e['Uid1'] === me_id()) {
                json_error('NO SELF-APPROVAL', 403);
            }
            if (giving_approved((int) $e['EXPid1'])) {
                json_error('ALREADY APPROVED', 409);
            }
            audit('APPROVE', 'cfo_expenses_tb1:' . $e['EXPid1'], null, ['CorporateGiving' => 'approved by the CFO', 'Amount1' => $e['Amount1']]);
            json_out(['message' => 'CORPORATE GIVING APPROVED']);

        case 'import_preview':
        case 'import_commit':
            require_perm('cfo.expenses.manage');
            $rows = $in['rows'] ?? null;
            if (!is_array($rows) || !$rows) {
                json_error('NO ROWS // UPLOAD A CSV WITH: Date, Category, Vendor, Amount, Status, Due, Notes, Delivery', 422);
            }
            if (count($rows) > 500) {
                json_error('AT MOST 500 ROWS PER IMPORT', 422);
            }
            $plan = [];
            foreach (array_values($rows) as $n => $r) {
                if (!is_array($r)) { $plan[] = ['row' => $n + 2, 'issues' => ['Row is not a record'], 'data' => []]; continue; }
                $row = ['row' => $n + 2, 'issues' => []];
                $x = ['Date1' => $r['Date'] ?? $r['Date1'] ?? '', 'Category1' => $r['Category'] ?? $r['Category1'] ?? '', 'Vendor1' => $r['Vendor'] ?? $r['Vendor1'] ?? null,
                    'Amount1' => str_replace([',', '$'], '', (string) ($r['Amount'] ?? $r['Amount1'] ?? '')), 'Status1' => ($r['Status'] ?? $r['Status1'] ?? '') ?: 'Unpaid',
                    'Due1' => ($r['Due'] ?? $r['Due1'] ?? '') ?: null, 'Notes1' => $r['Notes'] ?? $r['Notes1'] ?? '', 'Delivery1' => $r['Delivery'] ?? $r['Delivery1'] ?? null];
                // validate() stops at the first error; check row by row the same way, but collect the message
                if (!is_iso_date($x['Date1'])) $row['issues'][] = 'Date must be YYYY-MM-DD';
                if (!in_array($x['Category1'], EXP_CATEGORIES, true)) $row['issues'][] = 'Unknown category';
                if (str_ends_with((string) $x['Category1'], 'Payroll')) $row['issues'][] = 'Payroll is prepared from its task, not imported';
                if (!preg_match('/^\d{1,16}(\.\d{1,2})?$/', $x['Amount1'])) $row['issues'][] = 'Amount must be a number with at most 2 decimals';
                if (!in_array($x['Status1'], ['Unpaid', 'Scheduled'], true)) $row['issues'][] = 'Status must be Unpaid or Scheduled (Paid needs the file first)';
                if ($x['Due1'] && !is_iso_date($x['Due1'])) $row['issues'][] = 'Due must be YYYY-MM-DD';
                if (trim((string) $x['Notes1']) === '') $row['issues'][] = 'Business purpose (Notes) is required';
                if (mb_strlen((string) $x['Notes1']) > 300 || mb_strlen((string) $x['Vendor1']) > 150) $row['issues'][] = 'Text too long';
                if (($s = secret_scan((string) $x['Notes1'] . ' ' . (string) $x['Vendor1']))) $row['issues'][] = $s;
                if (!$row['issues'] && is_locked($x['Date1'])) $row['issues'][] = 'Date is in a locked period';
                $row['data'] = $x;
                $plan[] = $row;
            }
            $ok = array_values(array_filter($plan, fn ($r) => !$r['issues']));
            if ($a === 'import_preview') {
                json_out(['rows' => $plan, 'valid' => count($ok), 'invalid' => count($plan) - count($ok)]);
            }
            if (count($ok) !== count($plan)) {
                json_error('FIX THE ROWS WITH ISSUES FIRST (' . (count($plan) - count($ok)) . ')', 422);
            }
            $ids = db_tx(function () use ($ok) {
                $ids = [];
                foreach ($ok as $r) {
                    $x = $r['data'];
                    $row = ['Uid1' => me_id(), 'Period1' => substr($x['Date1'], 0, 7), 'Date1' => $x['Date1'], 'Category1' => $x['Category1'],
                        'Delivery1' => in_array((string) $x['Delivery1'], ['1', 'yes', 'Yes', 'true'], true) ? 1 : 0, 'Vendor1' => $x['Vendor1'] ?: null, 'Amount1' => $x['Amount1'],
                        'Due1' => $x['Due1'], 'Status1' => $x['Status1'], 'Notes1' => $x['Notes1']];
                    $ids[] = $id = db_insert('cfo_expenses_tb1', $row);
                    audit('IMPORT', "cfo_expenses_tb1:$id", null, $row);
                }
                return $ids;
            });
            json_out(['created' => count($ids), 'message' => count($ids) . ' EXPENSES IMPORTED // ATTACH A SUPPORTING FILE TO EACH BEFORE PAYMENT']);

        case 'payroll_prepare':
            require_perm('cfo.payroll.prepare');
            $t = cfo_task(req_id());
            if ($t['Type1'] !== 'PAYROLL' || $t['Status1'] !== 'Open') {
                json_error('ONLY AN OPEN PAYROLL TASK IS PREPARED', 409);
            }
            if (task_rows((int) $t['TSKid1'])) {
                json_error('ALREADY PREPARED // A CORRECTION IS A NOTE TO THE CFO BEFORE AUTHORIZATION', 409);
            }
            if (!task_files((int) $t['TSKid1'], 'Payroll Register')) {
                json_error('ATTACH THE PAYROLL REGISTER TO THIS TASK FIRST (KIND: PAYROLL REGISTER)', 409);
            }
            $v = validate($in, ['Delivery1' => ['money', true], 'Admin1' => ['money', true], 'Due1' => ['date', true]]);
            $per = substr($t['Ref1'], 7);
            guard_period($per, 'THIS PAYROLL');
            $ids = db_tx(function () use ($t, $v, $per) {
                $ids = [];
                foreach ([['Delivery Payroll', $v['Delivery1'], 1], ['Admin Payroll', $v['Admin1'], 0]] as [$cat, $amt, $deliv]) {
                    if (dcmp($amt, '0') <= 0) {
                        continue;
                    }
                    $row = ['Uid1' => me_id(), 'Period1' => $per, 'Date1' => min(date('Y-m-t', strtotime("$per-01")), date('Y-m-d')), 'Category1' => $cat, 'Delivery1' => $deliv, 'Vendor1' => 'Payroll',
                        'Amount1' => $amt, 'Due1' => $v['Due1'], 'Status1' => 'Scheduled', 'Notes1' => "$cat $per: payroll register total (HR-verified inputs) [TSK:{$t['TSKid1']}]"];
                    $ids[] = $id = db_insert('cfo_expenses_tb1', $row);
                    audit('CREATE', "cfo_expenses_tb1:$id", null, $row);
                }
                return $ids;
            });
            json_out(['EXPids' => $ids, 'message' => 'PAYROLL PREPARED // THE CFO AUTHORIZES BEFORE ANYTHING IS MARKED PAID']);

        case 'finalpay_prepare':
            require_perm('cfo.payroll.prepare');
            $t = cfo_task(req_id());
            if ($t['Type1'] !== 'FINAL_PAY' || $t['Status1'] !== 'Open') {
                json_error('ONLY AN OPEN FINAL_PAY TASK IS PREPARED', 409);
            }
            if (task_rows((int) $t['TSKid1'])) {
                json_error('ALREADY PREPARED', 409);
            }
            if (!task_files((int) $t['TSKid1'])) {
                json_error('ATTACH THE ITEMIZED FINAL PAY CALCULATION TO THIS TASK FIRST', 409);
            }
            $emp = emp_of_task($t) ?? json_error('EMPLOYEE NOT FOUND', 404);
            $v = validate($in, ['Amount1' => ['money', true], 'Due1' => ['date', true]]);
            $cat = in_array($emp['Division1'], DELIVERY_DIVS, true) ? 'Delivery Payroll' : 'Admin Payroll';
            $date = date('Y-m-d');
            guard_period($date, 'THIS FINAL PAY');
            $row = ['Uid1' => me_id(), 'Period1' => substr($date, 0, 7), 'Date1' => $date, 'Category1' => $cat, 'Delivery1' => $cat === 'Delivery Payroll' ? 1 : 0, 'Vendor1' => 'Payroll',
                'Amount1' => $v['Amount1'], 'Due1' => $v['Due1'], 'Status1' => 'Scheduled', 'Notes1' => "FINAL PAY {$emp['Code1']} (itemized calculation on the task) [TSK:{$t['TSKid1']}]"];
            $id = db_insert('cfo_expenses_tb1', $row);
            audit('CREATE', "cfo_expenses_tb1:$id", null, $row);
            json_out(['EXPid1' => $id, 'message' => 'FINAL PAY PREPARED // THE CFO AUTHORIZES']);

        case 'authorize':
            require_perm('cfo.payroll.approve');
            $t = cfo_task(req_id());
            if (!in_array($t['Type1'], ['PAYROLL', 'FINAL_PAY'], true)) {
                json_error('NOT A PAYROLL TASK', 422);
            }
            if ($t['Status1'] !== 'Open') {
                json_error('TASK ALREADY ' . strtoupper($t['Status1']), 409);
            }
            $rows = task_rows((int) $t['TSKid1']);
            $files = task_files((int) $t['TSKid1'], $t['Type1'] === 'PAYROLL' ? 'Payroll Register' : null);
            if (!$rows || !$files) {
                json_error('THE PAYROLL OFFICER PREPARES IT FIRST (' . ($t['Type1'] === 'PAYROLL' ? 'REGISTER FILE + EXPENSE ROWS' : 'CALCULATION FILE + EXPENSE ROW') . ')', 409);
            }
            $preparers = array_map('intval', array_unique(array_merge(array_column($rows, 'Uid1'), array_column($files, 'Uid1'))));
            if (in_array(me_id(), $preparers, true) || (int) $t['Uid1'] === me_id()) {
                json_error('NO SELF-APPROVAL // YOU PREPARED THIS PAYROLL', 403);
            }
            $total = array_reduce($rows, fn ($s, $x) => dadd($s, (string) $x['Amount1']), '0.00');
            $note = validate($in, ['Note1' => ['text', 1000, false]])['Note1'] ?? '';
            task_set_status((int) $t['TSKid1'], 'Done', "AUTHORIZED BY THE CFO: total $total" . ($note !== '' ? " // $note" : ''));
            json_out(['message' => "{$t['Type1']} AUTHORIZED ($total) // THE PAYROLL OFFICER MARKS THE ROWS PAID"]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
