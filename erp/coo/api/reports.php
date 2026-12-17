<?php
// COO Delivery Ops - 07 // CLIENT REPORTS (Reporting Specialist; SOP-OPS-001, Reporting Forms).
//  * Built from VERIFIED records only: the accomplishment register = Completed tasks with Completed1 inside the period
//    (each unique task once) + pending / blocked / for-review work with reasons, owners and target dates + the next-period
//    plan + client decisions needed. Nothing is typed in as an accomplishment.
//  * KPI register: metric, definition, source, date range, current, prior, change %, limitation; prior 0 or missing -> N/A
//    with a reason, never 0. Actuals are labelled separately from estimates, targets and projections.
//  * Report QA by a reviewer who is NOT the preparer; Pass -> the Account Manager approves the exact version, which freezes
//    Snapshot1. Issued versions are read-only; a correction is a NEW row (PrevREPid1) with a revision note.
//  * Reports mask personal data and never include Restricted data, credentials, internal-only notes or raw customer records.
declare(strict_types=1);
const APP_SYSTEM = 'coo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_coo.php';

$user = require_login();
const KPI_KINDS = ['Actual', 'Estimate', 'Target', 'Projection'];

function report_get(int $id): array
{
    $r = db_one('SELECT r.*, u.Unamefull1 AS PreparedBy, qa.Unamefull1 AS QaBy, ap.Unamefull1 AS ApprovedBy FROM coo_reports_tb1 r JOIN users_tb1 u ON u.Uid1 = r.Uid1
                   LEFT JOIN users_tb1 qa ON qa.Uid1 = r.QaUid1 LEFT JOIN users_tb1 ap ON ap.Uid1 = r.ApproveUid1 WHERE r.REPid1 = ?', [$id]) ?? json_error('REPORT NOT FOUND', 404);
    $r['project'] = project_get((int) $r['PRJid1']);
    return $r;
}

/** The verified register for a project and date range (never typed in). */
function build_register(int $prjId, string $from, string $to): array
{
    $acc = db_all("SELECT d.DLVid1, d.Workstream1, d.Title1, d.Completed1, d.Url1, d.Version1, d.ClientDecision1,
                          (SELECT GROUP_CONCAT(f.Name1 SEPARATOR ' | ') FROM files_tb1 f WHERE f.Ref1 = CONCAT('coo_deliverables_tb1:', d.DLVid1) AND f.Kind1 = 'Evidence' AND f.Class1 <> 'Restricted') AS evidence,
                          (SELECT n.Body1 FROM notes_tb1 n WHERE n.Ref1 = CONCAT('coo_deliverables_tb1:', d.DLVid1) AND n.Body1 LIKE 'WORK PERFORMED:%' ORDER BY n.NOTid1 DESC LIMIT 1) AS work
                     FROM coo_deliverables_tb1 d WHERE d.PRJid1 = ? AND d.Status1 = 'Completed' AND d.Completed1 BETWEEN ? AND ? ORDER BY d.Completed1, d.DLVid1", [$prjId, "$from 00:00:00", "$to 23:59:59"]);
    $register = [];
    $seen = [];
    foreach ($acc as $a) {
        if (isset($seen[$a['DLVid1']])) {
            continue;
        }
        $seen[$a['DLVid1']] = 1;
        $register[] = ['task' => 'T-' . $a['DLVid1'], 'workstream' => $a['Workstream1'], 'action' => mask_personal(trim(preg_replace('/^WORK PERFORMED:\s*/', '', (string) ($a['work'] ?: $a['Title1'])))),
            'status' => 'Completed', 'completed' => substr((string) $a['Completed1'], 0, 10), 'evidence' => $a['evidence'] ?: ($a['Url1'] ? 'Deliverable link (' . ($a['Version1'] ?: 'v?') . ')' : null),
            'clientAccepted' => $a['ClientDecision1'] === 'Accepted'];
    }
    $pend = db_all("SELECT d.DLVid1, d.Workstream1, d.Title1, d.Status1, d.Due1, u.Unamefull1 AS Owner,
                           (SELECT n.Body1 FROM notes_tb1 n WHERE n.Ref1 = CONCAT('coo_deliverables_tb1:', d.DLVid1) AND n.Type1 IN ('Blocker','Comment') AND (n.Body1 LIKE 'BLOCKED:%' OR n.Body1 LIKE 'ON HOLD:%') ORDER BY n.NOTid1 DESC LIMIT 1) AS reason,
                           (SELECT n.Due1 FROM notes_tb1 n WHERE n.Ref1 = CONCAT('coo_deliverables_tb1:', d.DLVid1) AND n.Type1 = 'Blocker' ORDER BY n.NOTid1 DESC LIMIT 1) AS target
                      FROM coo_deliverables_tb1 d JOIN users_tb1 u ON u.Uid1 = d.ProducerUid1
                     WHERE d.PRJid1 = ? AND d.Status1 IN ('In Progress','For Review','Blocked','On Hold') AND DATE(d.DLVdate1) <= ? ORDER BY FIELD(d.Status1, 'Blocked','On Hold','For Review','In Progress'), d.Due1", [$prjId, $to]);
    $pending = array_map(fn ($p) => ['task' => 'T-' . $p['DLVid1'], 'workstream' => $p['Workstream1'], 'item' => $p['Title1'], 'status' => $p['Status1'],
        'reason' => $p['reason'] ? mask_personal(strtok((string) $p['reason'], "\n")) : ($p['Status1'] === 'For Review' ? 'In QA / client review' : 'In progress'),
        'dependency' => $p['reason'] && preg_match('/DEPENDENCY OWNER: ([^\n]+)/', (string) $p['reason'], $m) ? $m[1] : null, 'owner' => $p['Owner'], 'target' => $p['target'] ?: $p['Due1']], $pend);
    $next = date('Y-m-d', strtotime("$to +1 day"));
    $nextEnd = date('Y-m-t', strtotime($next));
    $plan = db_all("SELECT CONCAT('T-', DLVid1) AS task, Workstream1 AS workstream, Title1 AS item, Due1 AS due FROM coo_deliverables_tb1
                     WHERE PRJid1 = ? AND Status1 IN ('Not Started','In Progress') AND (Due1 IS NULL OR Due1 <= ?) ORDER BY Due1 LIMIT 30", [$prjId, $nextEnd]);
    $decisions = db_all("SELECT CONCAT('T-', d.DLVid1) AS task, d.Title1 AS item FROM coo_deliverables_tb1 d
                          WHERE d.PRJid1 = ? AND d.Status1 = 'For Review' AND d.ClientReq1 = 1 AND EXISTS (SELECT 1 FROM coo_qa_tb1 q WHERE q.DLVid1 = d.DLVid1 AND q.Result1 = 'Pass'
                            AND q.Round1 = (SELECT MAX(q2.Round1) FROM coo_qa_tb1 q2 WHERE q2.DLVid1 = d.DLVid1))", [$prjId]);
    return ['accomplishments' => $register, 'pending' => $pending, 'plan' => $plan, 'decisions' => $decisions];
}

/** Validates the KPI register; change % is computed here; missing data is N/A with a reason, never 0. */
function clean_kpis($rows): array
{
    if ($rows === null || $rows === '') {
        return [];
    }
    if (!is_array($rows) || count($rows) > 40) {
        json_error('KPIS1 MUST BE A LIST (AT MOST 40 METRICS)', 422);
    }
    $out = [];
    foreach (array_values($rows) as $i => $k) {
        $n = $i + 1;
        $v = validate(is_array($k) ? $k : [], ['metric' => ['str', 100, true], 'definition' => ['str', 300, true], 'source' => ['str', 150, true], 'from' => ['date', true], 'to' => ['date', true],
            'current' => ['str', 30, false], 'prior' => ['str', 30, false], 'limitation' => ['text', 300, false], 'kind' => ['enum', KPI_KINDS, true]]);
        foreach (['current', 'prior'] as $c) {
            $x = $v[$c] ?? null;
            if ($x !== null && $x !== '' && strtoupper($x) !== 'N/A' && !is_numeric($x)) {
                json_error("KPI $n: " . strtoupper($c) . ' MUST BE A NUMBER OR N/A', 422);
            }
        }
        $cur = $v['current'] ?? null;
        if ($cur === null || $cur === '' || strtoupper((string) $cur) === 'N/A') {
            if (trim((string) ($v['limitation'] ?? '')) === '') {
                json_error("KPI $n ({$v['metric']}): MISSING DATA IS N/A WITH A REASON (LIMITATION), NEVER 0", 422);
            }
            $v['current'] = 'N/A';
        }
        $v['changePct'] = change_pct($v['current'], $v['prior'] ?? null);
        if ($v['changePct'] === 'N/A' && ($v['prior'] ?? '') !== '' && (string) $v['prior'] !== 'N/A' && (float) $v['prior'] == 0.0 && trim((string) ($v['limitation'] ?? '')) === '') {
            $v['limitation'] = 'Prior period is 0: change % not meaningful (N/A)';
        }
        $out[] = $v;
    }
    return $out;
}

/** Next due report date for a project from the contract's cadence. */
function next_due(array $p, ?array $last): ?array
{
    $cad = $p['Cadence1'] ?: 'Monthly';
    $today = date('Y-m-d');
    if ($cad === 'Weekly') {
        $from = date('Y-m-d', strtotime(monday_of($today) . ' -7 days'));
        $to = date('Y-m-d', strtotime("$from +6 days"));
        $due = date('Y-m-d', strtotime("$to +2 days"));
    } elseif ($cad === 'Milestone') {
        $m = db_one("SELECT DLVid1, Title1, Completed1 FROM coo_deliverables_tb1 WHERE PRJid1 = ? AND Milestone1 = 1 AND Status1 = 'Completed' AND Completed1 > COALESCE(?, '2000-01-01') ORDER BY Completed1 LIMIT 1",
            [$p['PRJid1'], $last['To1'] ?? null]);
        if (!$m) {
            return null;
        }
        $from = $last ? date('Y-m-d', strtotime($last['To1'] . ' +1 day')) : $p['Start1'];
        $to = substr((string) $m['Completed1'], 0, 10);
        $due = date('Y-m-d', strtotime("$to +5 days"));
    } else {
        $from = date('Y-m-01', strtotime('first day of last month'));
        $to = date('Y-m-t', strtotime($from));
        $due = substr(add_business_days($to, 5), 0, 10);
    }
    if ($last && $last['To1'] >= $to) {
        return null;
    }
    return ['type' => $cad, 'from' => $from, 'to' => $to, 'due' => $due];
}

function report_name(array $r): string
{
    $client = preg_replace('/\W+/', '', (string) $r['project']['Company1']);
    return sprintf('KAMTEAM_%s_%s_%s_%s_v%02d.pdf', $client, $r['project']['Package1'], $r['Type1'], $r['To1'], (int) $r['Version1']);
}

try {
    $a = action(['schedule', 'list', 'get', 'build'], ['create', 'update', 'submit_qa', 'qa', 'approve', 'send', 'outcome', 'correct', 'notify_am']);
    $in = input();

    switch ($a) {
        case 'schedule':
            require_any(['coo.reports.prepare', 'coo.reports.qa', 'coo.reports.approve', 'coo.reports.send', 'coo.projects.manage']);
            [$sw, $sp] = prj_scope('p');
            $prjs = db_all("SELECT p.PRJid1, p.Code1, p.Name1, p.Package1, p.Status1, p.Start1, v.Cadence1, v.Company1, v.AcctUid1, am.Unamefull1 AS AcctName
                              FROM coo_projects_tb1 p JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 LEFT JOIN users_tb1 am ON am.Uid1 = v.AcctUid1
                             WHERE p.Status1 IN ('Active','Handover','Recurring','On Hold') AND $sw ORDER BY p.Code1", $sp);
            $out = [];
            foreach ($prjs as $p) {
                $last = db_one("SELECT REPid1, To1, Status1, Sent1 FROM coo_reports_tb1 WHERE PRJid1 = ? AND Status1 <> 'Superseded' AND Type1 <> 'Incident' ORDER BY To1 DESC, REPid1 DESC LIMIT 1", [$p['PRJid1']]);
                $n = next_due($p, $last && $last['Status1'] === 'Sent' ? $last : ($last ? ['To1' => date('Y-m-d', strtotime($last['To1'] . ' -1 day'))] + $last : null));
                $inProgress = $last && $last['Status1'] !== 'Sent' ? $last : null;
                $days = $n ? (int) ((strtotime($n['due']) - strtotime(date('Y-m-d'))) / 86400) : null;
                $out[] = $p + ['last' => $last, 'next' => $n, 'draft' => $inProgress, 'daysLeft' => $days,
                    'flag' => $n === null ? 'G' : ($days < 0 ? 'R' : ($days <= 2 ? 'A' : 'G'))];
            }
            usort($out, fn ($x, $y) => [$x['next'] === null, $x['next']['due'] ?? ''] <=> [$y['next'] === null, $y['next']['due'] ?? '']);
            json_out($out);

        case 'list':
            require_any(['coo.reports.prepare', 'coo.reports.qa', 'coo.reports.approve', 'coo.reports.send', 'coo.projects.manage']);
            [$sw, $sp] = prj_scope('p');
            $w = [$sw];
            $params = $sp;
            foreach (['status' => 'r.Status1', 'type' => 'r.Type1', 'project' => 'r.PRJid1'] as $k => $col) {
                if (($x = q($k)) !== null && $x !== '') {
                    $w[] = "$col = ?";
                    $params[] = $x;
                }
            }
            if ($s = q('q')) {
                $w[] = '(p.Code1 LIKE ? OR v.Company1 LIKE ?)';
                array_push($params, "%$s%", "%$s%");
            }
            if (q('mine')) {
                $w[] = "((r.Status1 IN ('Draft','Returned') AND r.Uid1 = ?) OR (r.Status1 = 'For QA' AND r.QaResult1 IS NULL AND r.Uid1 <> ?) OR (r.Status1 = 'For QA' AND r.QaResult1 = 'Pass' AND v.AcctUid1 = ?) OR (r.Status1 = 'Approved' AND v.AcctUid1 = ?))";
                array_push($params, me_id(), me_id(), me_id(), me_id());
            }
            $pg = list_paging(['id' => 'r.REPid1', 'to' => 'r.To1', 'status' => 'r.Status1', 'project' => 'p.Code1'], 'r.To1 DESC, r.REPid1 DESC');
            json_out(paged('r.REPid1, r.PRJid1, r.Type1, r.From1, r.To1, r.Version1, r.Status1, r.QaResult1, r.Sent1, r.Outcome1, r.PrevREPid1, p.Code1 AS Project, p.Package1, v.Company1, u.Unamefull1 AS PreparedBy',
                'FROM coo_reports_tb1 r JOIN coo_projects_tb1 p ON p.PRJid1 = r.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 JOIN users_tb1 u ON u.Uid1 = r.Uid1 WHERE ' . implode(' AND ', $w), $params, $pg));

        case 'build':
            require_perm('coo.reports.prepare');
            $p = project_get(q_int('project', 0) ?? 0);
            $from = (string) q('from', '');
            $to = (string) q('to', '');
            validate(['f' => $from, 't' => $to], ['f' => ['date', true], 't' => ['date', true]]);
            json_out(build_register((int) $p['PRJid1'], $from, $to));

        case 'get':
            require_any(['coo.reports.prepare', 'coo.reports.qa', 'coo.reports.approve', 'coo.reports.send', 'coo.projects.manage']);
            $r = report_get(req_id());
            $r['Kpis1'] = json_decode((string) $r['Kpis1'], true) ?: [];
            $frozen = json_decode((string) $r['Snapshot1'], true);
            $r['register'] = $frozen ?: build_register((int) $r['PRJid1'], $r['From1'], $r['To1']);
            $r['frozen'] = (bool) $frozen;
            $r['qaChecklist'] = setting_json('coo.report_qa_checklist', []);
            $r['fileName'] = report_name($r);
            $r['trace'] = array_map(fn ($x) => ['task' => $x['task'], 'evidence' => (bool) $x['evidence'], 'inPeriod' => $x['completed'] >= $r['From1'] && $x['completed'] <= $r['To1']], $r['register']['accomplishments'] ?? []);
            $r['versions'] = db_all('SELECT REPid1, Version1, Status1, PrevREPid1, Sent1 FROM coo_reports_tb1 WHERE PRJid1 = ? AND From1 = ? AND To1 = ? AND Type1 = ? ORDER BY Version1', [$r['PRJid1'], $r['From1'], $r['To1'], $r['Type1']]);
            $r['retry'] = task_latest('ISSUE', 'coo_reports_tb1:' . $r['REPid1']);
            $r['clientSeen'] = client_seen('coo_reports_tb1:' . $r['REPid1']); // staff only: when the client opened it in the portal
            $r['canQa'] = can('coo.reports.qa') && (int) $r['Uid1'] !== me_id();
            $r['canApprove'] = can('coo.reports.approve') && (int) $r['Uid1'] !== me_id() && ((int) $r['project']['AcctUid1'] === me_id() || is_role('COO'));
            json_out($r);

        case 'create':
            require_perm('coo.reports.prepare');
            $p = project_get((int) ($in['PRJid1'] ?? 0));
            $v = validate($in, ['Type1' => ['enum', REP_TYPES, true], 'From1' => ['date', true], 'To1' => ['date', true], 'Timezone1' => ['str', 50, false],
                'Summary1' => ['text', 4000, false], 'Decisions1' => ['text', 4000, false]]);
            if ($v['To1'] < $v['From1']) {
                json_error('TO1 IS BEFORE FROM1', 422);
            }
            if ($v['To1'] > date('Y-m-d')) {
                json_error('A REPORT COVERS A PERIOD THAT HAS ENDED', 422);
            }
            if (db_val("SELECT 1 FROM coo_reports_tb1 WHERE PRJid1 = ? AND Type1 = ? AND From1 = ? AND To1 = ? AND Status1 <> 'Superseded' LIMIT 1", [$p['PRJid1'], $v['Type1'], $v['From1'], $v['To1']])) {
                json_error('A REPORT FOR THIS PERIOD EXISTS // OPEN IT (A CORRECTION IS A NEW VERSION)', 409);
            }
            $kpis = clean_kpis($in['Kpis1'] ?? null);
            $row = ['Uid1' => me_id(), 'PRJid1' => (int) $p['PRJid1'], 'Version1' => 1, 'Status1' => 'Draft', 'Timezone1' => $v['Timezone1'] ?? $p['Timezone1'],
                'Type1' => $v['Type1'], 'From1' => $v['From1'], 'To1' => $v['To1'], 'Summary1' => isset($v['Summary1']) ? mask_personal($v['Summary1']) : null,
                'Decisions1' => isset($v['Decisions1']) ? mask_personal($v['Decisions1']) : null, 'Kpis1' => json_encode($kpis, JSON_UNESCAPED_UNICODE)];
            $id = db_insert('coo_reports_tb1', $row);
            audit('CREATE', "coo_reports_tb1:$id", null, $row);
            json_out(['REPid1' => $id, 'message' => 'REPORT DRAFTED FROM VERIFIED RECORDS']);

        case 'update':
            require_perm('coo.reports.prepare');
            $r = report_get(req_id());
            if (!in_array($r['Status1'], ['Draft', 'Returned'], true)) {
                json_error("REPORT IS {$r['Status1']} // ISSUED VERSIONS ARE READ-ONLY (A CORRECTION IS A NEW VERSION)", 409);
            }
            if ((int) $r['Uid1'] !== me_id()) {
                json_error('ONLY THE PREPARER EDITS THE DRAFT', 403);
            }
            $v = validate($in, ['Summary1' => ['text', 4000, false], 'Decisions1' => ['text', 4000, false], 'Timezone1' => ['str', 50, false]], true);
            foreach (['Summary1', 'Decisions1'] as $k) {
                if (isset($v[$k])) {
                    $v[$k] = mask_personal($v[$k]);
                }
            }
            if (array_key_exists('Kpis1', $in)) {
                $v['Kpis1'] = json_encode(clean_kpis($in['Kpis1']), JSON_UNESCAPED_UNICODE);
            }
            [$b, $af] = audit_diff($r, $v);
            if ($af) {
                db_update('coo_reports_tb1', 'REPid1', (int) $r['REPid1'], $af);
                audit('UPDATE', 'coo_reports_tb1:' . $r['REPid1'], $b, $af);
            }
            json_out(['message' => 'DRAFT SAVED']);

        case 'submit_qa':
            require_perm('coo.reports.prepare');
            $r = report_get(req_id());
            if (!in_array($r['Status1'], ['Draft', 'Returned'], true)) {
                json_error("REPORT IS {$r['Status1']}", 409);
            }
            if (trim((string) $r['Summary1']) === '') {
                json_error('WRITE THE EXECUTIVE SUMMARY (VERIFIED HIGHLIGHTS ONLY) FIRST', 422);
            }
            $upd = ['Status1' => 'For QA', 'QaResult1' => null, 'QaUid1' => null, 'Qa1' => null];
            db_update('coo_reports_tb1', 'REPid1', (int) $r['REPid1'], $upd);
            audit('SUBMIT', 'coo_reports_tb1:' . $r['REPid1'], ['Status1' => $r['Status1']], $upd);
            json_out(['message' => 'SENT FOR REPORT QA // A REVIEWER WHO IS NOT THE PREPARER CHECKS IT']);

        case 'qa':
            require_perm('coo.reports.qa');
            $r = report_get(req_id());
            if ($r['Status1'] !== 'For QA' || $r['QaResult1'] !== null) {
                json_error("REPORT IS {$r['Status1']}" . ($r['QaResult1'] ? " (QA {$r['QaResult1']})" : ''), 409);
            }
            if ((int) $r['Uid1'] === me_id()) {
                json_error('THE REVIEWER IS NEVER THE PREPARER', 403);
            }
            $v = validate($in, ['result' => ['enum', ['Pass', 'Return'], true], 'Note1' => ['text', 2000, false]]);
            $checks = (array) ($in['checks'] ?? []);
            $list = setting_json('coo.report_qa_checklist', []);
            if ($v['result'] === 'Pass') {
                foreach ($list as $i => $c) {
                    if (empty($checks[$i])) {
                        json_error('REPORT QA: CONFIRM "' . strtoupper((string) $c) . '"', 422);
                    }
                }
                $reg = build_register((int) $r['PRJid1'], $r['From1'], $r['To1']);
                $noEv = array_filter($reg['accomplishments'], fn ($x) => !$x['evidence']);
                if ($noEv) {
                    json_error('NOT TRACEABLE // NO EVIDENCE ON ' . implode(', ', array_column($noEv, 'task')) . ' (FIX THE TRACKER OR SOURCE RECORD FIRST)', 409);
                }
            } elseif (trim((string) ($v['Note1'] ?? '')) === '') {
                json_error('A RETURN NEEDS THE REASON (WHAT TO FIX IN THE TRACKER OR SOURCE RECORD)', 422);
            }
            db_tx(function () use ($r, $v) {
                $upd = ['QaUid1' => me_id(), 'QaResult1' => $v['result'], 'Qa1' => date('Y-m-d H:i:s')] + ($v['result'] === 'Return' ? ['Status1' => 'Returned'] : []);
                db_update('coo_reports_tb1', 'REPid1', (int) $r['REPid1'], $upd);
                audit('QA', 'coo_reports_tb1:' . $r['REPid1'], ['QaResult1' => null], $upd);
                if (!empty($v['Note1'])) {
                    $row = ['Uid1' => me_id(), 'Ref1' => 'coo_reports_tb1:' . $r['REPid1'], 'Type1' => 'Review', 'Body1' => 'REPORT QA ' . strtoupper($v['result']) . ': ' . $v['Note1'], 'Due1' => null, 'Visible1' => 0];
                    audit('CREATE', 'notes_tb1:' . db_insert('notes_tb1', $row), null, $row);
                }
            });
            json_out(['message' => $v['result'] === 'Pass' ? 'REPORT QA PASS // THE ACCOUNT MANAGER APPROVES THIS EXACT VERSION' : 'RETURNED TO THE PREPARER']);

        case 'approve':
            require_perm('coo.reports.approve');
            $r = report_get(req_id());
            if ($r['Status1'] !== 'For QA' || $r['QaResult1'] !== 'Pass') {
                json_error('REPORT QA MUST PASS FIRST', 409);
            }
            if ((int) $r['Uid1'] === me_id()) {
                json_error('NO SELF-APPROVAL // THE PREPARER DOES NOT APPROVE', 403);
            }
            if ((int) $r['project']['AcctUid1'] !== me_id() && !is_role('COO')) {
                json_error('THE CLIENT\'S ACCOUNT MANAGER APPROVES THE REPORT', 403);
            }
            $snap = build_register((int) $r['PRJid1'], $r['From1'], $r['To1']);
            $upd = ['Status1' => 'Approved', 'ApproveUid1' => me_id(), 'Approved1' => date('Y-m-d H:i:s'), 'Snapshot1' => json_encode($snap, JSON_UNESCAPED_UNICODE)];
            db_update('coo_reports_tb1', 'REPid1', (int) $r['REPid1'], $upd);
            audit('APPROVE', 'coo_reports_tb1:' . $r['REPid1'], ['Status1' => 'For QA'], ['Status1' => 'Approved', 'accomplishments' => count($snap['accomplishments'])]);
            json_out(['message' => 'APPROVED // SNAPSHOT FROZEN: THIS VERSION IS NOW READ-ONLY']);

        case 'send':
            require_perm('coo.reports.send');
            $r = report_get(req_id());
            if ($r['Status1'] !== 'Approved') {
                json_error("REPORT IS {$r['Status1']} // ONLY AN APPROVED REPORT IS SENT", 409);
            }
            $v = validate($in, ['Recipients1' => ['str', 500, true], 'Channel1' => ['enum', ['Email', 'Portal', 'Email + Portal', 'Meeting'], true], 'Outcome1' => ['str', 200, false]]);
            db_tx(function () use ($r, $v) {
                $upd = ['Status1' => 'Sent', 'Recipients1' => mask_personal($v['Recipients1']), 'Channel1' => $v['Channel1'], 'Sent1' => date('Y-m-d H:i:s'),
                    'Outcome1' => ($v['Outcome1'] ?? 'Sent') . ' (' . date('T P') . ')'];
                db_update('coo_reports_tb1', 'REPid1', (int) $r['REPid1'], $upd);
                audit('SEND', 'coo_reports_tb1:' . $r['REPid1'], ['Status1' => 'Approved'], $upd);
                if ($r['PrevREPid1']) {
                    db_update('coo_reports_tb1', 'REPid1', (int) $r['PrevREPid1'], ['Status1' => 'Superseded']);
                    audit('STATUS', 'coo_reports_tb1:' . $r['PrevREPid1'], null, ['Status1' => 'Superseded', 'by' => $r['REPid1']]);
                }
            });
            json_out(['message' => 'SENT // DELIVERY RECORDED. UPLOAD THE PDF AS ' . report_name($r)]);

        case 'outcome':
            require_perm('coo.reports.send');
            $r = report_get(req_id());
            if ($r['Status1'] !== 'Sent') {
                json_error('ONLY A SENT REPORT HAS A DELIVERY OUTCOME', 409);
            }
            $v = validate($in, ['Outcome1' => ['str', 180, true], 'failed' => ['bool']]);
            $retry = db_tx(function () use ($r, $v) {
                $out = ($v['failed'] ? 'FAILED: ' : '') . $v['Outcome1'];
                db_update('coo_reports_tb1', 'REPid1', (int) $r['REPid1'], ['Outcome1' => $out]);
                audit('UPDATE', 'coo_reports_tb1:' . $r['REPid1'], ['Outcome1' => $r['Outcome1']], ['Outcome1' => $out]);
                if ($v['failed']) {
                    return task_create('ISSUE', 'coo', 'coo_reports_tb1:' . $r['REPid1'], "RETRY REPORT DELIVERY // {$r['project']['Code1']} {$r['To1']}", (int) $r['project']['AcctUid1'] ?: null,
                        $r['project']['AcctUid1'] ? null : 'ACCTMGR', add_business_days(date('Y-m-d'), 1), 1, 'Delivery failed: ' . $v['Outcome1'] . '. Resend (e.g. via the portal) and confirm receipt.');
                }
                return null;
            });
            json_out(['message' => $retry ? "DELIVERY FAILED // RETRY TASK TSK-$retry FOR THE ACCOUNT MANAGER" : 'OUTCOME RECORDED']);

        case 'correct':
            require_perm('coo.reports.prepare');
            $r = report_get(req_id());
            if (!in_array($r['Status1'], ['Approved', 'Sent'], true)) {
                json_error('ONLY AN ISSUED REPORT IS CORRECTED // EDIT THE DRAFT INSTEAD', 409);
            }
            if (db_val("SELECT 1 FROM coo_reports_tb1 WHERE PrevREPid1 = ? LIMIT 1", [$r['REPid1']])) {
                json_error('A CORRECTION ALREADY EXISTS FOR THIS VERSION', 409);
            }
            $why = validate($in, ['Note1' => ['text', 1000, true]])['Note1'];
            $row = ['Uid1' => me_id(), 'PRJid1' => (int) $r['PRJid1'], 'Type1' => $r['Type1'], 'From1' => $r['From1'], 'To1' => $r['To1'], 'Timezone1' => $r['Timezone1'],
                'Version1' => (int) $r['Version1'] + 1, 'Summary1' => trim((string) $r['Summary1'] . "\nREVISION v" . ((int) $r['Version1'] + 1) . ': ' . mask_personal($why)), 'Kpis1' => $r['Kpis1'],
                'Decisions1' => $r['Decisions1'], 'PrevREPid1' => (int) $r['REPid1'], 'Status1' => 'Draft'];
            $id = db_insert('coo_reports_tb1', $row);
            audit('CORRECT', "coo_reports_tb1:$id", null, $row);
            json_out(['REPid1' => $id, 'message' => 'CORRECTION DRAFTED AS VERSION ' . $row['Version1'] . ' // THE ISSUED VERSION STAYS READ-ONLY']);

        case 'notify_am':
            require_any(['coo.reports.prepare', 'coo.projects.manage']);
            $p = project_get((int) ($in['PRJid1'] ?? 0));
            $v = validate($in, ['Note1' => ['text', 1000, true], 'due' => ['date', true]]);
            $id = task_create('ISSUE', 'coo', 'coo_projects_tb1:' . $p['PRJid1'], mb_substr("REPORT AT RISK // {$p['Code1']} due {$v['due']}", 0, 200), $p['AcctUid1'] ? (int) $p['AcctUid1'] : null,
                $p['AcctUid1'] ? null : 'ACCTMGR', $v['due'] . ' 12:00:00', 1, 'Tell the client before the due date is missed (never bypass verification): ' . $v['Note1']);
            json_out(['TSKid1' => $id, 'message' => 'ACCOUNT MANAGER NOTIFIED BEFORE THE DUE DATE']);
    }
} catch (Throwable $e) {
    fail_server($e);
}
