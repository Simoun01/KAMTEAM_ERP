<?php
// COO Delivery Ops - library shared by the COO endpoints (never called directly: api/.htaccess blocks files starting with _).
//  * Scope: STAFF see the projects they work on (a task, an allocation or logged time); ACCTMGR see their own clients;
//    a record outside your scope answers 404.
//  * The task record (coo_deliverables_tb1) uses ONLY the seven SOP statuses; every move is an explicit action.
//  * Money is never computed here; hours are summed in SQL DECIMAL.
declare(strict_types=1);

const DLV_STATUSES = ['Not Started', 'In Progress', 'For Review', 'Completed', 'Blocked', 'On Hold', 'Cancelled'];
const DLV_OPEN = ['Not Started', 'In Progress', 'For Review', 'Blocked', 'On Hold'];
const PRJ_STATUSES = ['Onboarding', 'Active', 'On Hold', 'Handover', 'Recurring', 'Closed', 'Cancelled'];
const PRIORITIES = ['Urgent', 'High', 'Normal', 'Low'];
const PHASES = ['Setup', 'Monthly'];
const PACKAGES = ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', CUSTOM_PKG];
const DELIVERY_DIVS = ['SEARCH', 'DIGMKT', 'BIZSYS', 'SOFTWARE', 'INTSYS'];
const PKG_DIV = ['P01' => 'SEARCH', 'P02' => 'SEARCH', 'P03' => 'BIZSYS', 'P04' => 'DIGMKT', 'P05' => 'SOFTWARE', 'P06' => 'INTSYS', CUSTOM_PKG => 'BIZSYS'];
const CHECK_RESULTS = ['PASS', 'FAIL', 'N/A', 'HOLD', 'RETEST'];
const TEST_RESULTS = ['Pass', 'Fail', 'N/A'];
const SEVERITIES = ['Critical', 'Major', 'Minor', 'Observation'];
const DEF_STATUSES = ['Open', 'Fixed', 'Verified', 'Reopened', 'Waived'];
const TKT_TYPES = ['Support', 'Complaint', 'Change Request'];
const TKT_STATUSES = ['New', 'Open', 'Waiting on Client', 'Resolved', 'Closed'];
const TKT_CHANNELS = ['Portal', 'Email', 'Phone', 'Chat'];
const REP_TYPES = ['Weekly', 'Monthly', 'Milestone', 'Incident'];
const REP_STATUSES = ['Draft', 'For QA', 'Returned', 'Approved', 'Sent', 'Superseded'];
const TECH_GATE_WS = ['Architecture', 'UI/UX'];
const TECH_GATED_WS = ['Frontend', 'Backend'];
const NOT_CLIENT_ACCEPTANCE = 'QA CLEARANCE IS NOT CLIENT ACCEPTANCE AND NOT FINANCIAL AUTHORIZATION';

// ---------------------------------------------------------------- scope
/** SQL condition limiting projects (alias $p) to the current user's scope, with its params. */
function prj_scope(string $p = 'p'): array
{
    $u = current_user();
    if (!$u) {
        return ['1 = 0', []];
    }
    if ($u['Utype1'] === 'ACCTMGR') {
        return ["EXISTS (SELECT 1 FROM vw_contracts1 sv WHERE sv.CTRid1 = $p.CTRid1 AND sv.AcctUid1 = ?)", [me_id()]];
    }
    if ($u['Utype1'] === 'STAFF' && !can('coo.onboarding.manage') && !can('coo.success.manage') && !can('coo.reports.prepare') && !can('coo.capacity.manage')) {
        return ["($p.RecurringUid1 = ? OR EXISTS (SELECT 1 FROM coo_deliverables_tb1 sd WHERE sd.PRJid1 = $p.PRJid1 AND sd.ProducerUid1 = ?)
                 OR EXISTS (SELECT 1 FROM coo_allocations_tb1 sa WHERE sa.PRJid1 = $p.PRJid1 AND sa.WorkerUid1 = ? AND sa.Hours1 > 0)
                 OR EXISTS (SELECT 1 FROM coo_tickets_tb1 st WHERE st.PRJid1 = $p.PRJid1 AND st.AssignUid1 = ?))", [me_id(), me_id(), me_id(), me_id()]];
    }
    if ($u['Utype1'] === 'DIVMGR' && !can('coo.projects.manage')) {
        return ["($p.DivUid1 = ? OR EXISTS (SELECT 1 FROM coo_deliverables_tb1 sd WHERE sd.PRJid1 = $p.PRJid1 AND sd.ProducerUid1 = ?))", [me_id(), me_id()]];
    }
    return ['1 = 1', []];
}

/** A project with its contract and client, or 404 when missing or out of scope. */
function project_get(int $id): array
{
    [$sw, $sp] = prj_scope('p');
    $p = db_one("SELECT p.*, v.No1 AS ContractNo, v.CLIid1, v.Company1, v.AcctUid1, v.Cadence1, v.Start1 AS CtrStart1, v.End1 AS CtrEnd1, v.Status1 AS CtrStatus1, v.Activation1,
                        c.Code1 AS ClientCode, c.Regulated1, c.AiLimit1, c.Timezone1, c.Status1 AS ClientStatus1, " . PROJECT_PKG_NAME . " AS PackageName,
                        pm.Unamefull1 AS PmName, dm.Unamefull1 AS DivName, ro.Unamefull1 AS RecurringName, am.Unamefull1 AS AcctName
                   FROM coo_projects_tb1 p JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = v.CLIid1
                   LEFT JOIN cgo_services_tb1 s ON s.Code1 = p.Package1
                   LEFT JOIN users_tb1 pm ON pm.Uid1 = p.PmUid1 LEFT JOIN users_tb1 dm ON dm.Uid1 = p.DivUid1
                   LEFT JOIN users_tb1 ro ON ro.Uid1 = p.RecurringUid1 LEFT JOIN users_tb1 am ON am.Uid1 = v.AcctUid1
                  WHERE p.PRJid1 = ? AND $sw", array_merge([$id], $sp));
    if (!$p) {
        json_error('PROJECT NOT FOUND', 404);
    }
    return $p;
}

/** A task (deliverable) with its project context, or 404. */
function dlv_get(int $id): array
{
    $d = db_one('SELECT d.*, u.Unamefull1 AS ProducerName, a.Unamefull1 AS AssignedBy FROM coo_deliverables_tb1 d
                   JOIN users_tb1 u ON u.Uid1 = d.ProducerUid1 JOIN users_tb1 a ON a.Uid1 = d.Uid1 WHERE d.DLVid1 = ?', [$id]);
    if (!$d) {
        json_error('TASK NOT FOUND', 404);
    }
    $u = current_user();
    $prj = null;
    // a producer always reaches their own task, even outside the project scope rules
    if ((int) $d['ProducerUid1'] !== me_id() || in_array($u['Utype1'], ['ACCTMGR'], true)) {
        $prj = project_get((int) $d['PRJid1']);
    }
    $d['project'] = $prj ?? db_one('SELECT p.*, v.CLIid1, v.Company1, v.AcctUid1, c.Code1 AS ClientCode, c.AiLimit1, c.Regulated1, ' . PROJECT_PKG_NAME . ' AS PackageName
                                       FROM coo_projects_tb1 p JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = v.CLIid1
                                       LEFT JOIN cgo_services_tb1 s ON s.Code1 = p.Package1 WHERE p.PRJid1 = ?', [$d['PRJid1']]);
    return $d;
}

function is_pm_of(array $prj): bool
{
    return can('coo.projects.manage') || (int) $prj['PmUid1'] === me_id();
}

function is_lead_of(array $prj): bool
{
    return is_pm_of($prj) || (int) ($prj['DivUid1'] ?? 0) === me_id() || is_role('COO');
}

// ---------------------------------------------------------------- task record rules (SOP-OPS-001 sec 5-6)
/** Open security-critical defects on a task: every forward move is blocked until the CTO review closes them. */
function security_block(int $dlvId): ?string
{
    $n = (int) db_val("SELECT COUNT(*) FROM coo_defects_tb1 df JOIN coo_qa_tb1 q ON q.QAid1 = df.QAid1
                        WHERE q.DLVid1 = ? AND df.Security1 = 1 AND df.Status1 IN ('Open', 'Reopened', 'Fixed')", [$dlvId]);
    return $n ? 'BLOCKED // CTO SECURITY REVIEW (' . $n . ' OPEN SECURITY DEFECT' . ($n > 1 ? 'S' : '') . ')' : null;
}

function guard_security(int $dlvId): void
{
    if ($b = security_block($dlvId)) {
        json_error($b, 409);
    }
}

/** P05/P06: Architecture / UI-UX tasks need the CTO's approved SCOPE task; Frontend / Backend wait for it. */
function tech_gate(array $d, array $prj): ?string
{
    if (!in_array($prj['Package1'], ['P05', 'P06'], true)) {
        return null;
    }
    $gateIds = in_array($d['Workstream1'], TECH_GATE_WS, true)
        ? [(int) $d['DLVid1']]
        : (in_array($d['Workstream1'], TECH_GATED_WS, true)
            ? array_map('intval', array_column(db_all("SELECT DLVid1 FROM coo_deliverables_tb1 WHERE PRJid1 = ? AND Workstream1 IN ('Architecture', 'UI/UX') AND Status1 <> 'Cancelled'", [$prj['PRJid1']]), 'DLVid1'))
            : []);
    foreach ($gateIds as $gid) {
        $t = task_latest('SCOPE', "coo_deliverables_tb1:$gid");
        if (!$t || $t['Status1'] !== 'Approved') {
            return "WAITING ON CTO TECHNICAL GATE (T-$gid " . ($t ? 'TSK-' . $t['TSKid1'] . ' ' . strtoupper($t['Status1']) : 'NOT REQUESTED') . ')';
        }
    }
    return null;
}

/** What still blocks SUBMIT FOR QA (B4): scope, criteria, a link or an evidence file, a work-performed note. */
function submit_gaps(array $d): array
{
    $gaps = [];
    if (trim((string) $d['Scope1']) === '') {
        $gaps[] = 'Scope reference (Scope1)';
    }
    if (trim((string) $d['Criteria1']) === '') {
        $gaps[] = 'Acceptance criteria (Criteria1)';
    }
    $ref = 'coo_deliverables_tb1:' . $d['DLVid1'];
    if (trim((string) $d['Url1']) === '' && !db_val("SELECT 1 FROM files_tb1 WHERE Ref1 = ? AND Kind1 = 'Evidence' LIMIT 1", [$ref])) {
        $gaps[] = 'Deliverable link (Url1) or at least one Evidence file';
    }
    if (!db_val("SELECT 1 FROM notes_tb1 WHERE Ref1 = ? AND Body1 LIKE 'WORK PERFORMED:%' LIMIT 1", [$ref])) {
        $gaps[] = 'Work-performed note';
    }
    return $gaps;
}

/** The sub-step of a For Review task: awaiting reviewer, in QA, QA hold, client review. */
function review_step(array $d, ?array $lastQa): string
{
    if ($d['Status1'] !== 'For Review') {
        return '';
    }
    if (!$lastQa) {
        return 'AWAITING REVIEWER';
    }
    if ($lastQa['Result1'] === 'Hold') {
        return 'QA HOLD';
    }
    if ($lastQa['Result1'] === null) {
        return 'IN QA';
    }
    if ($lastQa['Result1'] === 'Pass' && (int) $d['ClientReq1']) {
        return sent_for_client((int) $d['DLVid1']) ? 'CLIENT REVIEW' : 'QA PASS // SEND TO CLIENT';
    }
    return 'AWAITING REVIEWER';
}

function last_qa(int $dlvId): ?array
{
    return db_one('SELECT q.*, u.Unamefull1 AS ReviewerName FROM coo_qa_tb1 q JOIN users_tb1 u ON u.Uid1 = q.ReviewerUid1 WHERE q.DLVid1 = ? ORDER BY q.Round1 DESC LIMIT 1', [$dlvId]);
}

/** Was the QA-passed version sent to the portal for client acceptance (KT-ONB-009)? */
function sent_for_client(int $dlvId): bool
{
    return (bool) db_val("SELECT 1 FROM notes_tb1 WHERE Ref1 = ? AND Type1 = 'Review' AND Visible1 = 1 AND Body1 LIKE 'SENT FOR CLIENT ACCEPTANCE%' LIMIT 1", ["coo_deliverables_tb1:$dlvId"]);
}

/** Reviewer independence (QA Manual sec 01): not the producer, never someone who logged hours on it, unless an approved QA_EXCEPTION. */
function reviewer_conflict(array $d, int $reviewer): ?string
{
    $why = null;
    if ((int) $d['ProducerUid1'] === $reviewer) {
        $why = 'THE REVIEWER IS THE PRODUCER';
    } elseif (db_val('SELECT 1 FROM coo_timesheets_tb1 WHERE DLVid1 = ? AND Uid1 = ? AND Hours1 > 0 LIMIT 1', [$d['DLVid1'], $reviewer])) {
        $why = 'THE REVIEWER LOGGED HOURS ON THIS TASK';
    }
    if ($why === null) {
        return null;
    }
    $ex = task_latest('QA_EXCEPTION', 'coo_deliverables_tb1:' . $d['DLVid1']);
    return $ex && $ex['Status1'] === 'Approved' ? null : $why . ' // REQUEST A QA_EXCEPTION (PM) FIRST';
}

/** The universal + package checklist from settings (qa.checklist.*). */
function qa_checklist(string $pkg): array
{
    $u = setting_json('qa.checklist.universal', []);
    $p = setting_json('qa.checklist.' . $pkg, []);
    return array_values(array_merge($u, $p));
}

/** Previous status saved in the Blocked / On Hold note, restored on RESUME. */
function paused_from(int $dlvId): string
{
    $b = (string) db_val("SELECT Body1 FROM notes_tb1 WHERE Ref1 = ? AND Body1 LIKE '%[FROM:%' ORDER BY NOTid1 DESC LIMIT 1", ["coo_deliverables_tb1:$dlvId"]);
    return preg_match('/\[FROM:(Not Started|In Progress|For Review)\]/', $b, $m) ? $m[1] : 'In Progress';
}

function dlv_note(int $dlvId, string $type, string $body, ?string $due = null, int $visible = 0): int
{
    $row = ['Uid1' => me_id(), 'Ref1' => "coo_deliverables_tb1:$dlvId", 'Type1' => $type, 'Body1' => $body, 'Due1' => $due, 'Visible1' => $visible];
    $id = db_insert('notes_tb1', $row);
    audit('CREATE', "notes_tb1:$id", null, $row);
    return $id;
}

/** Status change with audit. */
function dlv_set(array $d, array $upd, string $action = 'STATUS'): void
{
    db_update('coo_deliverables_tb1', 'DLVid1', (int) $d['DLVid1'], $upd);
    $before = array_intersect_key($d, $upd);
    audit($action, 'coo_deliverables_tb1:' . $d['DLVid1'], $before, $upd);
}

/** Marks a task verified Completed (QA Pass and, where required, client Accepted). Never backdated. */
function dlv_complete(array $d, array $extra = []): void
{
    dlv_set($d, ['Status1' => 'Completed', 'Completed1' => date('Y-m-d H:i:s')] + $extra, 'COMPLETE');
}

// ---------------------------------------------------------------- capacity (B3 available hours)
function monday_of(string $date): string
{
    $t = strtotime($date);
    return date('Y-m-d', strtotime('-' . ((int) date('N', $t) - 1) . ' days', $t));
}

/** Available hours of a person in a week = WeeklyHrs1 minus Approved leave hours falling in that week (pro-rated by weekdays). */
function available_hours(int $uid, string $week): string
{
    $emp = db_one('SELECT EMPid1, WeeklyHrs1, Start1, Exit1, Status1 FROM chro_employees_tb1 WHERE AccountUid1 = ?', [$uid]);
    if (!$emp) {
        return '0.00';
    }
    $end = date('Y-m-d', strtotime("$week +4 days"));
    if (($emp['Exit1'] && $emp['Exit1'] < $week) || $emp['Start1'] > $end) {
        return '0.00';
    }
    $leave = (string) db_val("SELECT COALESCE(SUM(l.Hours1 * (DATEDIFF(LEAST(l.End1, ?), GREATEST(l.Start1, ?)) + 1) / (DATEDIFF(l.End1, l.Start1) + 1)), 0)
                                FROM chro_leave_tb1 l WHERE l.EMPid1 = ? AND l.Status1 = 'Approved' AND l.Start1 <= ? AND l.End1 >= ?", [$end, $week, $emp['EMPid1'], $end, $week]);
    return (string) db_val('SELECT GREATEST(0, CAST(? AS DECIMAL(8,2)) - CAST(? AS DECIMAL(8,2)))', [$emp['WeeklyHrs1'], $leave]);
}

/** RAG band of a utilization % (B5 06): Green 70-85, Amber 60-69.9 or 85.1-90, Red below 60 or above 90. */
function util_band(?float $pct): string
{
    if ($pct === null) {
        return '';
    }
    $b = setting_json('coo.capacity_bands', ['greenMin' => 70, 'greenMax' => 85, 'amberLow' => 60, 'amberHigh' => 90]);
    if ($pct >= $b['greenMin'] && $pct <= $b['greenMax']) {
        return 'G';
    }
    if (($pct >= $b['amberLow'] && $pct < $b['greenMin']) || ($pct > $b['greenMax'] && $pct <= $b['amberHigh'])) {
        return 'A';
    }
    return 'R';
}

// ---------------------------------------------------------------- misc
function next_project_code(): string
{
    $y = date('Y');
    $n = (int) db_val("SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(Code1, '-', -1) AS UNSIGNED)), 0) FROM coo_projects_tb1 WHERE Code1 LIKE ?", ["PRJ-$y-%"]);
    return sprintf('PRJ-%s-%03d', $y, $n + 1);
}

function next_ticket_no(): string
{
    $n = (int) db_val("SELECT COALESCE(MAX(CAST(SUBSTRING(No1, 5) AS UNSIGNED)), 999) FROM coo_tickets_tb1 WHERE No1 LIKE 'TKT-%'");
    return sprintf('TKT-%05d', $n + 1);
}

/** Packages on a contract (one project per package): service codes from the proposal lines. */
function contract_packages(int $ctrId): array
{
    return db_all("SELECT DISTINCT s.Code1, COALESCE(l.PkgName1, s.Name1) AS Name1, s.SRVid1 FROM cgo_contracts_tb1 ct JOIN cgo_prolines_tb1 l ON l.PROid1 = ct.PROid1
                     JOIN cgo_services_tb1 s ON s.SRVid1 = l.SRVid1 WHERE ct.CTRid1 = ? AND s.Code1 IN ('P01','P02','P03','P04','P05','P06','CUSTOM') AND (s.Code1 <> 'CUSTOM' OR (l.PkgName1 IS NOT NULL AND l.Qty1 > 0)) ORDER BY s.Code1", [$ctrId]);
}

/** Creates one task (deliverable) + the CTO technical gate for P05 / P06. Call inside a transaction. */
function dlv_create(array $p, array $v): int
{
    if (in_array($p['Package1'], ['P05', 'P06'], true)) {
        $v['Technical1'] = 1;
    }
    $row = ['Uid1' => me_id(), 'PRJid1' => (int) $p['PRJid1'], 'Status1' => 'Not Started', 'Amount1' => '0.00'] + $v;
    $id = db_insert('coo_deliverables_tb1', $row);
    audit('CREATE', "coo_deliverables_tb1:$id", null, $row);
    if (in_array($p['Package1'], ['P05', 'P06'], true) && in_array($row['Workstream1'] ?? '', TECH_GATE_WS, true)) {
        task_create('SCOPE', 'cto', "coo_deliverables_tb1:$id", "TECH GATE // {$row['Workstream1']} T-$id ({$p['Code1']})", null, 'CTO', add_business_days(date('Y-m-d'), 3), null,
            "Technical review of {$row['Workstream1']} for {$p['Code1']} {$p['Package1']}. Frontend / backend tasks wait for this approval.");
    }
    return $id;
}

const FAST_START = 'FAST START';

/** Was this project started with START CLIENT (checklist, workforce and kickoff finish while work runs)? */
function is_fast(int $prjId): bool
{
    return (bool) db_val("SELECT 1 FROM notes_tb1 WHERE Ref1 = ? AND Type1 = 'Timeline' AND Body1 LIKE ? LIMIT 1", ["coo_projects_tb1:$prjId", FAST_START . '%']);
}

/** Masks emails and phone numbers for client-facing output (KT-IT-004 sec 3). */
function mask_personal(string $s): string
{
    $s = preg_replace_callback('/([A-Za-z0-9._%+\-])[A-Za-z0-9._%+\-]*@([A-Za-z0-9.\-]+\.[A-Za-z]{2,})/', fn ($m) => $m[1] . '***@' . $m[2], $s);
    return (string) preg_replace('/\+?\d[\d \-()]{7,}\d/', '[phone masked]', $s);
}

/** Change % = (current - prior) / prior x 100; prior 0 or missing -> N/A (never 0). */
function change_pct($cur, $prior): string
{
    if ($cur === null || $cur === '' || $prior === null || $prior === '' || !is_numeric($cur) || !is_numeric($prior) || (float) $prior == 0.0) {
        return 'N/A';
    }
    return (string) db_val('SELECT ROUND((CAST(? AS DECIMAL(18,4)) - CAST(? AS DECIMAL(18,4))) / CAST(? AS DECIMAL(18,4)) * 100, 1)', [$cur, $prior, $prior]);
}

function people(array $uids): array
{
    $uids = array_values(array_unique(array_filter(array_map('intval', $uids))));
    if (!$uids) {
        return [];
    }
    $rows = db_all('SELECT Uid1, Unamefull1 FROM users_tb1 WHERE Uid1 IN (' . implode(',', array_fill(0, count($uids), '?')) . ')', $uids);
    return array_column($rows, 'Unamefull1', 'Uid1');
}
