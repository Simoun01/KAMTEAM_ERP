<?php
// COO Delivery Ops - 09 // CLIENT SUCCESS (Client Success Manager, Account Manager).
//  * Account health per client: on-time delivery, open defects, open tickets, CSAT, overdue invoices (read-only from the CFO
//    system) and the last report sent -> G / A / R.
//  * Concerns -> corrective action (ISSUE task with an owner). Renewal review 90 days before End1 -> ISSUE to the CGO.
//  * Client offboarding (KT-IT-003 sec 3.2, KT-IT-004 sec 4): CFO reconciliation, IT + Account Manager remove every KAM
//    user from the client's systems (ACCESS_REVOKE, triggered when the CGO ends the contract), final access list and
//    handover, the client's signed sign-off, data handed over or deleted with no copy kept, backups deleted, vault wipe
//    by the CTO after 30 days.
declare(strict_types=1);
const APP_SYSTEM = 'coo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_coo.php';

$user = require_login();

const OFFBOARD_STEPS = [
    'reconciliation' => 'Contract review and final reconciliation (CFO)',
    'access'         => 'Every KAM user removed from the client\'s systems (CTO + Account Manager, ACCESS_REVOKE)',
    'accessList'     => 'Final access list and handover materials given to the client',
    'signoff'        => 'Client\'s signed offboarding sign-off on file',
    'data'           => 'Data inside client systems handed over or deleted per the exit terms // no copy kept',
    'backups'        => 'Client backups deleted (unless the client asked for them)',
    'vault'          => 'CTO wipes the client\'s vault secrets 30 days after the end',
];

function cli_scope(string $c = 'c'): array
{
    return is_role('ACCTMGR') && !can('coo.projects.manage') ? ["$c.AcctUid1 = ?", [me_id()]] : ['1 = 1', []];
}

function client_get(int $id): array
{
    [$sw, $sp] = cli_scope('c');
    return db_one("SELECT c.*, am.Unamefull1 AS AcctName FROM cgo_clients_tb1 c LEFT JOIN users_tb1 am ON am.Uid1 = c.AcctUid1 WHERE c.CLIid1 = ? AND $sw", array_merge([$id], $sp))
        ?? json_error('CLIENT NOT FOUND', 404);
}

/** Health signals for one client (last 90 days) and the G / A / R rule. */
function health(int $cli): array
{
    $since = date('Y-m-d H:i:s', strtotime('-90 days'));
    $o = db_one("SELECT COUNT(*) n, COALESCE(SUM(DATE(d.Completed1) <= d.Due1), 0) ok FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1
                  WHERE v.CLIid1 = ? AND d.Completed1 >= ?", [$cli, $since]);
    $def = db_one("SELECT COUNT(*) n, COALESCE(SUM(f.Severity1 = 'Critical'), 0) crit FROM coo_defects_tb1 f JOIN coo_qa_tb1 q ON q.QAid1 = f.QAid1 JOIN coo_deliverables_tb1 d ON d.DLVid1 = q.DLVid1
                    JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 WHERE v.CLIid1 = ? AND f.Status1 IN ('Open','Fixed','Reopened') AND f.Severity1 <> 'Observation'", [$cli]);
    $tk = db_one("SELECT COALESCE(SUM(Status1 IN ('New','Open','Waiting on Client')), 0) open, ROUND(AVG(CASE WHEN Resolved1 >= ? THEN Csat1 END), 2) csat, COUNT(CASE WHEN Resolved1 >= ? THEN Csat1 END) rated
                   FROM coo_tickets_tb1 WHERE CLIid1 = ?", [$since, $since, $cli]);
    $inv = db_one("SELECT COUNT(*) n, COALESCE(SUM(i.Balance1), 0) bal, COALESCE(MAX(DATEDIFF(CURDATE(), i.Due1)), 0) maxLate FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1
                    WHERE v.CLIid1 = ? AND i.Status1 IN ('Approved','Sent','Partially Paid') AND i.Due1 < CURDATE() AND i.Balance1 > 0", [$cli]);
    $rep = db_val("SELECT MAX(r.Sent1) FROM coo_reports_tb1 r JOIN coo_projects_tb1 p ON p.PRJid1 = r.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 WHERE v.CLIid1 = ? AND r.Status1 IN ('Sent','Superseded')", [$cli]);
    $otd = (int) $o['n'] ? round((int) $o['ok'] * 100 / (int) $o['n'], 1) : null;
    $repDays = $rep ? (int) floor((time() - strtotime((string) $rep)) / 86400) : null;
    $why = [];
    $rag = 'G';
    $flag = function (string $lvl, string $msg) use (&$rag, &$why) {
        $why[] = $msg;
        if ($lvl === 'R' || $rag === 'G') {
            $rag = $lvl === 'R' ? 'R' : ($rag === 'R' ? 'R' : 'A');
        }
    };
    if ($otd !== null && $otd < 80) {
        $flag('R', "On-time delivery $otd% (< 80%)");
    } elseif ($otd !== null && $otd < 90) {
        $flag('A', "On-time delivery $otd% (< 90%)");
    }
    if ((int) $def['crit']) {
        $flag('R', "{$def['crit']} open critical defect(s)");
    } elseif ((int) $def['n'] > 2) {
        $flag('A', "{$def['n']} open defects");
    }
    if ((int) $tk['open'] > 3) {
        $flag('A', "{$tk['open']} open tickets");
    }
    if ($tk['csat'] !== null && (float) $tk['csat'] < 3.5) {
        $flag('R', "CSAT {$tk['csat']} / 5");
    } elseif ($tk['csat'] !== null && (float) $tk['csat'] < 4) {
        $flag('A', "CSAT {$tk['csat']} / 5");
    }
    if ((int) $inv['n'] && (int) $inv['maxLate'] > 30) {
        $flag('R', "Invoice overdue {$inv['maxLate']} days (CFO)");
    } elseif ((int) $inv['n']) {
        $flag('A', "{$inv['n']} overdue invoice(s) (CFO)");
    }
    if ($repDays === null || $repDays > 45) {
        $flag($repDays === null ? 'A' : 'R', $repDays === null ? 'No report sent yet' : "Last report sent $repDays days ago");
    }
    return ['otd' => $otd, 'otdOf' => (int) $o['n'], 'defects' => (int) $def['n'], 'critical' => (int) $def['crit'], 'openTickets' => (int) $tk['open'], 'csat' => $tk['csat'], 'rated' => (int) $tk['rated'],
        'overdueInvoices' => (int) $inv['n'], 'overdueBalance' => (string) $inv['bal'], 'maxLate' => (int) $inv['maxLate'], 'lastReport' => $rep, 'rag' => $rag, 'why' => $why];
}

/** Offboarding step status: derived where the record exists, otherwise from the step note. */
function offboard_status(array $c, array $ctr): array
{
    $ref = 'cgo_clients_tb1:' . $c['CLIid1'];
    $notes = [];
    foreach (db_all("SELECT n.Body1, n.NOTdate1, u.Unamefull1 AS Author FROM notes_tb1 n JOIN users_tb1 u ON u.Uid1 = n.Uid1 WHERE n.Ref1 = ? AND n.Type1 = 'Timeline' AND n.Body1 LIKE 'OFFBOARDING [%' ORDER BY n.NOTid1", [$ref]) as $n) {
        if (preg_match('/^OFFBOARDING \[(\w+)\]/', $n['Body1'], $m)) {
            $notes[$m[1]] = $n;
        }
    }
    $revokes = db_one("SELECT COUNT(*) n, COALESCE(SUM(Status1 = 'Done'), 0) done FROM tasks_tb1 WHERE Type1 = 'ACCESS_REVOKE' AND Ref1 = ?", [$ref]);
    $signoff = db_val("SELECT FILid1 FROM files_tb1 WHERE Kind1 = 'Offboarding Sign-off' AND Ref1 IN (?, ?) LIMIT 1", [$ref, 'cgo_contracts_tb1:' . $ctr['CTRid1']]);
    $wipeDue = $ctr['End1'] ? date('Y-m-d', strtotime($ctr['End1'] . ' +' . (int) setting('cto.vault.client_wipe_days', '30') . ' days')) : null;
    $out = [];
    foreach (OFFBOARD_STEPS as $k => $label) {
        $ok = isset($notes[$k]);
        $detail = $ok ? $notes[$k]['Author'] . ' · ' . substr($notes[$k]['NOTdate1'], 0, 10) : null;
        if ($k === 'access') {
            $ok = (int) $revokes['n'] > 0 && (int) $revokes['n'] === (int) $revokes['done'];
            $detail = "{$revokes['done']} / {$revokes['n']} ACCESS_REVOKE done";
        } elseif ($k === 'signoff') {
            $ok = (bool) $signoff;
            $detail = $ok ? 'Signed sign-off on file' : 'Upload it (Kind: Offboarding Sign-off)';
        } elseif ($k === 'vault') {
            $detail = 'CTO system // due ' . ($wipeDue ?? '—') . ($ok ? ' · ' . $detail : '');
        }
        $out[] = ['key' => $k, 'label' => $label, 'ok' => $ok, 'detail' => $detail, 'recordable' => !in_array($k, ['access', 'signoff'], true)];
    }
    return $out;
}

try {
    $a = action(['health', 'client', 'renewals', 'offboarding'], ['concern', 'renewal_review', 'offboard_step']);
    $in = input();

    switch ($a) {
        case 'health':
            require_any(['coo.success.manage', 'coo.projects.manage']);
            [$sw, $sp] = cli_scope('c');
            $rows = db_all("SELECT c.CLIid1, c.Code1, c.Company1, c.Status1, c.AiLimit1, c.Regulated1, am.Unamefull1 AS AcctName,
                                   (SELECT GROUP_CONCAT(DISTINCT p.Package1 ORDER BY p.Package1) FROM coo_projects_tb1 p JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 WHERE v.CLIid1 = c.CLIid1 AND p.Status1 NOT IN ('Closed','Cancelled')) AS packages,
                                   (SELECT COUNT(*) FROM tasks_tb1 t WHERE t.Type1 = 'ISSUE' AND t.Ref1 = CONCAT('cgo_clients_tb1:', c.CLIid1) AND t.Status1 = 'Open') AS concerns
                              FROM cgo_clients_tb1 c LEFT JOIN users_tb1 am ON am.Uid1 = c.AcctUid1
                             WHERE c.Status1 IN ('Onboarding','Active') AND $sw ORDER BY c.Company1", $sp);
            foreach ($rows as &$r) {
                $r['health'] = health((int) $r['CLIid1']);
            }
            unset($r);
            usort($rows, fn ($x, $y) => [['R' => 0, 'A' => 1, 'G' => 2][$x['health']['rag']], $x['Company1']] <=> [['R' => 0, 'A' => 1, 'G' => 2][$y['health']['rag']], $y['Company1']]);
            json_out($rows);

        case 'client':
            require_any(['coo.success.manage', 'coo.projects.manage']);
            $c = client_get(req_id());
            $c['health'] = health((int) $c['CLIid1']);
            $c['projects'] = db_all("SELECT p.PRJid1, p.Code1, p.Package1, p.Status1, p.Health1, p.Start1, p.Delivered1 FROM coo_projects_tb1 p JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 WHERE v.CLIid1 = ? ORDER BY p.Start1", [$c['CLIid1']]);
            $c['contracts'] = db_all('SELECT CTRid1, No1, Start1, End1, Status1, Cadence1, MRR1 FROM vw_contracts1 WHERE CLIid1 = ? ORDER BY Start1', [$c['CLIid1']]);
            $c['concerns'] = db_all("SELECT t.*, a.Unamefull1 AS AssignName FROM tasks_tb1 t LEFT JOIN users_tb1 a ON a.Uid1 = t.AssignUid1 WHERE t.Type1 = 'ISSUE' AND t.Ref1 = ? ORDER BY t.TSKid1 DESC LIMIT 20", ['cgo_clients_tb1:' . $c['CLIid1']]);
            $c['invoices'] = db_all("SELECT i.No1, i.Type1, i.Due1, i.Total1, i.Balance1, i.Status1 FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1
                                      WHERE v.CLIid1 = ? AND i.Status1 IN ('Approved','Sent','Partially Paid') ORDER BY i.Due1", [$c['CLIid1']]);
            json_out($c);

        case 'renewals':
            require_any(['coo.success.manage', 'coo.projects.manage']);
            [$sw, $sp] = cli_scope('c');
            $rows = db_all("SELECT v.CTRid1, v.No1, v.Company1, v.CLIid1, v.End1, v.MRR1, DATEDIFF(v.End1, CURDATE()) AS daysLeft, am.Unamefull1 AS AcctName,
                                   (SELECT t.TSKid1 FROM tasks_tb1 t WHERE t.Type1 = 'ISSUE' AND t.ToSys1 = 'cgo' AND t.Ref1 = CONCAT('cgo_contracts_tb1:', v.CTRid1) AND t.Title1 LIKE 'RENEWAL REVIEW%' ORDER BY t.TSKid1 DESC LIMIT 1) AS reviewTask
                              FROM vw_contracts1 v JOIN cgo_clients_tb1 c ON c.CLIid1 = v.CLIid1 LEFT JOIN users_tb1 am ON am.Uid1 = v.AcctUid1
                             WHERE v.Status1 = 'Signed' AND v.End1 IS NOT NULL AND v.End1 <= DATE_ADD(CURDATE(), INTERVAL 90 DAY) AND $sw ORDER BY v.End1", $sp);
            foreach ($rows as &$r) {
                $r['health'] = health((int) $r['CLIid1'])['rag'];
                $r['review'] = $r['reviewTask'] ? task_get((int) $r['reviewTask']) : null;
            }
            unset($r);
            json_out($rows);

        case 'offboarding':
            require_any(['coo.success.manage', 'coo.projects.manage']);
            [$sw, $sp] = cli_scope('c');
            $rows = db_all("SELECT v.CTRid1, v.No1, v.CLIid1, v.Company1, v.End1, v.EndReason1, v.Status1, c.Status1 AS ClientStatus FROM vw_contracts1 v JOIN cgo_clients_tb1 c ON c.CLIid1 = v.CLIid1
                             WHERE v.Status1 = 'Ended' AND $sw AND NOT EXISTS (SELECT 1 FROM vw_contracts1 v2 WHERE v2.CLIid1 = v.CLIid1 AND v2.Status1 = 'Signed') ORDER BY v.End1 DESC", $sp);
            foreach ($rows as &$r) {
                $r['steps'] = offboard_status(['CLIid1' => $r['CLIid1']], $r);
                $r['done'] = count(array_filter($r['steps'], fn ($s) => $s['ok']));
            }
            unset($r);
            json_out($rows);

        case 'concern':
            require_perm('coo.success.manage');
            $c = client_get((int) ($in['CLIid1'] ?? 0));
            $v = validate($in, ['Title1' => ['text', 180, true], 'Note1' => ['text', 3000, true], 'AssignUid1' => ['int', 1, null, true], 'Due1' => ['date', true]]);
            if (!db_val("SELECT 1 FROM users_tb1 WHERE Uid1 = ? AND Ustats1 = 'Active' AND Utype1 NOT IN ('CLIENT','PARTNER')", [$v['AssignUid1']])) {
                json_error('THE CORRECTIVE-ACTION OWNER MUST BE ACTIVE STAFF', 422);
            }
            $id = task_create('ISSUE', 'coo', 'cgo_clients_tb1:' . $c['CLIid1'], mb_substr("CLIENT CONCERN // {$c['Company1']}: {$v['Title1']}", 0, 200), (int) $v['AssignUid1'], null, $v['Due1'] . ' 18:00:00', 1,
                "Corrective action owner assigned by Client Success.\n" . $v['Note1']);
            json_out(['TSKid1' => $id, 'message' => 'CORRECTIVE ACTION ASSIGNED']);

        case 'renewal_review':
            require_perm('coo.success.manage');
            $ctr = db_one('SELECT * FROM vw_contracts1 WHERE CTRid1 = ?', [(int) ($in['CTRid1'] ?? 0)]) ?? json_error('CONTRACT NOT FOUND', 404);
            client_get((int) $ctr['CLIid1']);
            if ($ctr['Status1'] !== 'Signed' || !$ctr['End1']) {
                json_error('ONLY A SIGNED CONTRACT WITH AN END DATE IS REVIEWED FOR RENEWAL', 409);
            }
            if (task_open_exists('ISSUE', 'cgo_contracts_tb1:' . $ctr['CTRid1'])) {
                json_error('A RENEWAL REVIEW IS ALREADY WITH THE CGO', 409);
            }
            $v = validate($in, ['Recommendation1' => ['enum', ['Renew', 'Renew with changes', 'Do not renew'], true], 'Note1' => ['text', 3000, true]]);
            $h = health((int) $ctr['CLIid1']);
            $id = task_create('ISSUE', 'cgo', 'cgo_contracts_tb1:' . $ctr['CTRid1'], mb_substr("RENEWAL REVIEW // {$ctr['No1']} {$ctr['Company1']}: {$v['Recommendation1']}", 0, 200), $ctr['OwnerUid1'] ? (int) $ctr['OwnerUid1'] : null,
                $ctr['OwnerUid1'] ? null : 'CGO', date('Y-m-d', strtotime($ctr['End1'] . ' -60 days')) . ' 18:00:00', 1,
                "RECOMMENDATION: {$v['Recommendation1']}\nACCOUNT HEALTH: " . ['G' => 'ON TRACK', 'A' => 'WATCH', 'R' => 'OFF TRACK'][$h['rag']] . ($h['why'] ? ' (' . implode('; ', $h['why']) . ')' : '') . "\nEND: {$ctr['End1']}\n" . $v['Note1']);
            json_out(['TSKid1' => $id, 'message' => 'RENEWAL RECOMMENDATION SENT TO THE CGO']);

        case 'offboard_step':
            require_perm('coo.success.manage');
            $c = client_get((int) ($in['CLIid1'] ?? 0));
            $v = validate($in, ['step' => ['enum', array_keys(OFFBOARD_STEPS), true], 'Note1' => ['text', 2000, true]]);
            if (in_array($v['step'], ['access', 'signoff'], true)) {
                json_error('THIS STEP IS PROVEN BY ITS RECORD (ACCESS_REVOKE TASKS DONE BY THE CTO / THE SIGNED SIGN-OFF FILE)', 422);
            }
            if ($v['step'] === 'data' && preg_match('/\b(kept a copy|keep a copy|saved a copy|backup on (my|our) (laptop|drive))\b/i', $v['Note1'])) {
                json_error('NO COPY OF CLIENT DATA IS KEPT AFTER OFFBOARDING (KT-IT-004 sec 4)', 422);
            }
            $row = ['Uid1' => me_id(), 'Ref1' => 'cgo_clients_tb1:' . $c['CLIid1'], 'Type1' => 'Timeline', 'Body1' => "OFFBOARDING [{$v['step']}]: " . OFFBOARD_STEPS[$v['step']] . ' // ' . $v['Note1'], 'Due1' => null, 'Visible1' => 0];
            audit('CREATE', 'notes_tb1:' . db_insert('notes_tb1', $row), null, $row);
            json_out(['message' => 'OFFBOARDING STEP RECORDED']);
    }
} catch (Throwable $e) {
    fail_server($e);
}
