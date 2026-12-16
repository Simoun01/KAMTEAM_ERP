<?php
// COO Delivery Ops - 01 // ONBOARDING & PROJECT ACTIVATION (Operations Manager, Client Onboarding Specialist; Client Onboarding SOP).
//  * INTAKE: signed contracts whose ACTIVATION task is Approved and that have no project yet. Anything else shows
//    WAITING ON 50% DEPOSIT / CFO and no project or task can be created for it (mandatory control, A2).
//  * ACTIVATE PROJECT -> one project per package (Status1 Onboarding) + the client onboarding checklist (CLIENT_ONBOARD tasks).
//  * Client access is BORROWED, never typed in: ACCESS_GRANT to the CTO records an invitation (or a vault entry the CTO
//    sends a form for). This system has no password fields.
//  * START IMPLEMENTATION -> Active only when every gate passes (start_checks).
declare(strict_types=1);
const APP_SYSTEM = 'coo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_coo.php';

$user = require_login();

function user_has_perm(int $uid, string $perm): bool
{
    $p = json_decode((string) db_val('SELECT Upermission1 FROM users_tb1 WHERE Uid1 = ?', [$uid]), true);
    return is_array($p) && in_array($perm, $p, true);
}

/** Gates for START IMPLEMENTATION (B5 01). */
function start_checks(array $p): array
{
    $ref = 'coo_projects_tb1:' . $p['PRJid1'];
    $ob = db_one("SELECT COUNT(*) n, COALESCE(SUM(Status1 = 'Done'), 0) done FROM tasks_tb1 WHERE Type1 = 'CLIENT_ONBOARD' AND Ref1 = ? AND Status1 <> 'Cancelled'", [$ref]);
    $wf = task_latest('WORKFORCE', $ref);
    $tasks = (int) db_val("SELECT COUNT(*) FROM coo_deliverables_tb1 WHERE PRJid1 = ? AND Status1 <> 'Cancelled'", [$p['PRJid1']]);
    $kick = (bool) db_val("SELECT 1 FROM notes_tb1 WHERE Ref1 = ? AND Type1 = 'Kickoff' LIMIT 1", [$ref]);
    $c = [
        ['key' => 'checklist', 'label' => 'Client onboarding checklist complete', 'ok' => (int) $ob['n'] > 0 && (int) $ob['done'] === (int) $ob['n'], 'detail' => "{$ob['done']} / {$ob['n']} items Done"],
        ['key' => 'workforce', 'label' => 'Workforce approved by the CHRO (WORKFORCE)', 'ok' => ($wf['Status1'] ?? '') === 'Approved', 'detail' => $wf ? 'TSK-' . $wf['TSKid1'] . ' ' . $wf['Status1'] : 'Not requested'],
        ['key' => 'recurring', 'label' => 'Recurring service owner set', 'ok' => !empty($p['RecurringUid1']), 'detail' => $p['RecurringName'] ?? null],
        ['key' => 'tasks', 'label' => 'At least one task planned', 'ok' => $tasks > 0, 'detail' => "$tasks task(s)"],
        ['key' => 'kickoff', 'label' => 'Kickoff recorded (date + Kickoff note, KT-ONB-007)', 'ok' => !empty($p['Kickoff1']) && $kick, 'detail' => $p['Kickoff1'] ?: 'No date'],
    ];
    if ((int) $p['Regulated1']) {
        $dpa = (bool) db_val("SELECT 1 FROM files_tb1 WHERE Ref1 = ? AND Kind1 = 'DPA' LIMIT 1", ['cgo_contracts_tb1:' . $p['CTRid1']]);
        $pias = db_all("SELECT FILid1, Uid1 FROM files_tb1 WHERE Kind1 = 'PIA' AND Ref1 IN (?, ?)", [$ref, 'cgo_clients_tb1:' . $p['CLIid1']]);
        $pia = (bool) array_filter($pias, fn ($f) => user_has_perm((int) $f['Uid1'], 'cto.privacy.manage'));
        $c[] = ['key' => 'dpa', 'label' => 'REGULATED // signed DPA / HIPAA BAA on the contract', 'ok' => $dpa, 'detail' => $dpa ? 'On file' : 'Missing (CGO uploads it with the contract)'];
        $c[] = ['key' => 'pia', 'label' => 'REGULATED // PIA approved by the DPO (KT-IT-004 sec 1-2)', 'ok' => $pia, 'detail' => $pia ? 'DPO-approved PIA on file' : ($pias ? 'A PIA exists but was not filed by the DPO' : 'Missing (the DPO files it in the CTO system)')];
    }
    return $c;
}

/** The gates that stop START IMPLEMENTATION. A fast start only waits for tasks, an owner and the privacy documents. */
function start_fails(array $p, array $checks): array
{
    $fast = is_fast((int) $p['PRJid1']);
    return array_values(array_filter($checks, fn ($c) => !$c['ok'] && (!$fast || !in_array($c['key'], ['checklist', 'workforce', 'kickoff'], true))));
}

/** First tasks from the package's standard list (setting coo.workstreams.<package>), spread up to the target date. */
function plan_first_tasks(array $p, int $producer, string $contractNo, ?string $target): void
{
    $list = setting_json('coo.workstreams.' . $p['Package1'], [])['Setup'] ?? [];
    $phase = 'Setup';
    if ($p['Package1'] === CUSTOM_PKG) { // the tasks are what was agreed with this client
        $own = fn (string $billing) => line_includes((string) (db_val("SELECT l.Includes1 FROM cgo_prolines_tb1 l JOIN cgo_contracts_tb1 ct ON ct.PROid1 = l.PROid1
                    WHERE ct.No1 = ? AND l.PkgName1 IS NOT NULL AND l.Billing1 = ? AND l.Qty1 > 0 LIMIT 1", [$contractNo, $billing]) ?? ''));
        if ($setup = $own('Setup')) {
            $list = $setup;
        } elseif ($monthly = $own('Monthly')) { // monthly fee only (no setup fee): the first tasks are the monthly work
            [$list, $phase] = [$monthly, 'Monthly'];
        }
    }
    $days = $target ? (int) round((strtotime($target) - strtotime(date('Y-m-d'))) / 86400) : 30;
    foreach ($list as $i => $ws) {
        $ws = (string) $ws;
        dlv_create($p, ['Title1' => mb_substr($ws, 0, 200), 'Workstream1' => mb_substr($ws, 0, 100), 'Phase1' => $phase, 'Scope1' => "Order form $contractNo, package {$p['Package1']}: $ws",
            'Criteria1' => "$ws is complete as described in the order form, with the link or evidence attached.", 'ProducerUid1' => $producer, 'ClientReq1' => 0, 'Priority1' => 'Normal',
            'Due1' => date('Y-m-d', strtotime('+' . (int) ceil(max(1, $days) * ($i + 1) / count($list)) . ' days'))]);
    }
}

try {
    $a = action(['intake', 'list', 'get'], ['activate', 'request_workforce', 'kickoff', 'access_request', 'start', 'checklist_done', 'owners']);
    $in = input();

    switch ($a) {
        case 'intake':
            require_any(['coo.onboarding.manage', 'coo.projects.activate']);
            $rows = db_all("SELECT v.CTRid1, v.No1, v.Company1, v.CLIid1, v.Signed1, v.Start1, v.Status1, v.Activation1, v.Cadence1, v.DownPct1, v.Setup1, v.MRR1, c.Regulated1, c.AiLimit1, am.Unamefull1 AS AcctName,
                                   DATEDIFF(CURDATE(), v.Signed1) AS days
                              FROM vw_contracts1 v JOIN cgo_clients_tb1 c ON c.CLIid1 = v.CLIid1 LEFT JOIN users_tb1 am ON am.Uid1 = v.AcctUid1
                             WHERE v.Status1 = 'Signed' AND NOT EXISTS (SELECT 1 FROM coo_projects_tb1 p WHERE p.CTRid1 = v.CTRid1)
                             ORDER BY (v.Activation1 = 'Approved') DESC, v.Signed1");
            foreach ($rows as &$r) {
                $r['packages'] = contract_packages((int) $r['CTRid1']);
                $r['ready'] = $r['Activation1'] === 'Approved';
                $r['noDeposit'] = no_deposit($r) || no_setup_fee($r); // nothing to pay before work starts
                $r['noSetup'] = no_setup_fee($r);
                $con = db_one('SELECT CNTid1, Name1, Email1, PortalUid1 FROM cgo_contacts_tb1 WHERE CLIid1 = ? ORDER BY (PortalUid1 IS NULL), (Email1 IS NULL), Primary1 DESC, CNTid1 LIMIT 1', [$r['CLIid1']]);
                $r['contact'] = $con ? ['CNTid1' => (int) $con['CNTid1'], 'Name1' => $con['Name1'], 'hasEmail' => !empty($con['Email1']), 'linked' => !empty($con['PortalUid1'])] : null;
                $r['waiting'] = $r['ready'] ? null : (no_setup_fee($r) ? 'WAITING ON CFO AUTHORIZATION // NO SETUP FEE' : (no_deposit($r) ? 'WAITING ON CFO AUTHORIZATION // NO SETUP DEPOSIT' : 'WAITING ON 50% DEPOSIT / CFO')) . ($r['Activation1'] ? ' (ACTIVATION ' . strtoupper((string) $r['Activation1']) . ')' : ' (ACTIVATION NOT REQUESTED)');
            }
            unset($r);
            json_out($rows);

        case 'list':
            require_any(['coo.onboarding.manage', 'coo.projects.view', 'coo.projects.manage']);
            [$sw, $sp] = prj_scope('p');
            $rows = db_all("SELECT p.PRJid1, p.Code1, p.Name1, p.Package1, p.Status1, p.Start1, p.Kickoff1, p.RecurringUid1, v.Company1, c.Regulated1, c.AiLimit1, pm.Unamefull1 AS PmName,
                                   (SELECT COUNT(*) FROM tasks_tb1 t WHERE t.Type1 = 'CLIENT_ONBOARD' AND t.Ref1 = CONCAT('coo_projects_tb1:', p.PRJid1) AND t.Status1 <> 'Cancelled') AS items,
                                   (SELECT COUNT(*) FROM tasks_tb1 t WHERE t.Type1 = 'CLIENT_ONBOARD' AND t.Ref1 = CONCAT('coo_projects_tb1:', p.PRJid1) AND t.Status1 = 'Done') AS done,
                                   (SELECT t.Status1 FROM tasks_tb1 t WHERE t.Type1 = 'WORKFORCE' AND t.Ref1 = CONCAT('coo_projects_tb1:', p.PRJid1) ORDER BY t.TSKid1 DESC LIMIT 1) AS Workforce
                              FROM coo_projects_tb1 p JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = v.CLIid1 LEFT JOIN users_tb1 pm ON pm.Uid1 = p.PmUid1
                             WHERE (p.Status1 = 'Onboarding' OR (p.Status1 = 'Active' AND EXISTS (SELECT 1 FROM notes_tb1 n WHERE n.Ref1 = CONCAT('coo_projects_tb1:', p.PRJid1) AND n.Type1 = 'Timeline' AND n.Body1 LIKE ?)
                                       AND (p.Kickoff1 IS NULL OR EXISTS (SELECT 1 FROM tasks_tb1 o WHERE o.Type1 IN ('CLIENT_ONBOARD', 'WORKFORCE') AND o.Ref1 = CONCAT('coo_projects_tb1:', p.PRJid1) AND o.Status1 = 'Open'))))
                               AND $sw ORDER BY p.Start1", array_merge([FAST_START . '%'], $sp));
            json_out($rows);

        case 'get':
            require_any(['coo.onboarding.manage', 'coo.projects.view', 'coo.projects.manage']);
            $p = project_get(req_id());
            $ref = 'coo_projects_tb1:' . $p['PRJid1'];
            $p['checks'] = start_checks($p);
            $p['fast'] = is_fast((int) $p['PRJid1']);
            $p['ready'] = !start_fails($p, $p['checks']);
            $p['billLater'] = bill_later((int) $p['CTRid1']);
            $p['checklist'] = db_all("SELECT t.TSKid1, t.Title1, t.AssignType1, t.Due1, t.Status1, t.Note1, t.Done1, d.Unamefull1 AS DoneBy FROM tasks_tb1 t LEFT JOIN users_tb1 d ON d.Uid1 = t.DoneUid1
                                       WHERE t.Type1 = 'CLIENT_ONBOARD' AND t.Ref1 = ? ORDER BY t.TSKid1", [$ref]);
            $p['workforce'] = db_all("SELECT TSKid1, Title1, Status1, Note1, Due1, Done1 FROM tasks_tb1 WHERE Type1 = 'WORKFORCE' AND Ref1 = ? ORDER BY TSKid1 DESC", [$ref]);
            $p['access'] = db_all("SELECT TSKid1, Title1, Status1, Note1, Due1, Done1 FROM tasks_tb1 WHERE Type1 IN ('ACCESS_GRANT', 'ACCESS_REVOKE') AND Ref1 = ? ORDER BY TSKid1 DESC", ['cgo_clients_tb1:' . $p['CLIid1']]);
            $p['kickoff'] = db_all("SELECT n.Body1, n.NOTdate1, u.Unamefull1 AS Author FROM notes_tb1 n JOIN users_tb1 u ON u.Uid1 = n.Uid1 WHERE n.Ref1 = ? AND n.Type1 = 'Kickoff' ORDER BY n.NOTid1 DESC", [$ref]);
            json_out($p);

        case 'activate':
            require_perm('coo.projects.activate');
            $v = validate($in, ['CTRid1' => ['int', 1, null, true], 'PmUid1' => ['int', 1, null, true], 'DivUid1' => ['int', 1, null, false], 'RecurringUid1' => ['int', 1, null, true],
                'Due1' => ['date', false], 'Fast1' => ['bool'], 'ProducerUid1' => ['int', 1, null, false]]);
            $fast = !empty($v['Fast1']); // START CLIENT: work starts now; checklist, workforce and kickoff are finished while it runs
            if (!empty($v['Due1']) && $v['Due1'] < date('Y-m-d')) {
                json_error('THE TARGET DATE IS IN THE PAST', 422);
            }
            $c = db_one('SELECT v.*, c.Code1 AS ClientCode FROM vw_contracts1 v JOIN cgo_clients_tb1 c ON c.CLIid1 = v.CLIid1 WHERE v.CTRid1 = ?', [$v['CTRid1']]) ?? json_error('CONTRACT NOT FOUND', 404);
            if ($c['Status1'] !== 'Signed') {
                json_error("CONTRACT IS {$c['Status1']} // ONLY A SIGNED CONTRACT IS ACTIVATED", 409);
            }
            if ($c['Activation1'] !== 'Approved') {
                json_error('WAITING ON 50% DEPOSIT / CFO // NO PROJECT OR TASK BEFORE THE CFO AUTHORIZES ACTIVATION', 409);
            }
            if (db_val('SELECT 1 FROM coo_projects_tb1 WHERE CTRid1 = ? LIMIT 1', [$v['CTRid1']])) {
                json_error('THIS CONTRACT ALREADY HAS ITS PROJECTS', 409);
            }
            // Small company: one person may hold several jobs, so the PM is whoever may manage projects (PM and COO do by default).
            if (!user_has_perm((int) $v['PmUid1'], 'coo.projects.manage')) {
                json_error('PMUID1 MUST BE SOMEONE WHO MANAGES PROJECTS (coo.projects.manage)', 422);
            }
            foreach (['PmUid1' => null, 'RecurringUid1' => null, 'ProducerUid1' => null, 'DivUid1' => ['DIVMGR']] as $k => $roles) {
                if (empty($v[$k])) {
                    continue;
                }
                $r = db_val("SELECT Utype1 FROM users_tb1 WHERE Uid1 = ? AND Ustats1 = 'Active'", [$v[$k]]);
                if (!$r || in_array($r, ['CLIENT', 'PARTNER'], true) || ($roles && !in_array($r, $roles, true))) {
                    json_error(strtoupper($k) . ' MUST BE AN ACTIVE ' . ($roles ? implode(' / ', $roles) : 'STAFF MEMBER'), 422);
                }
            }
            $pkgs = contract_packages((int) $v['CTRid1']);
            if (!$pkgs) {
                json_error('NO PACKAGE ON THIS CONTRACT\'S PROPOSAL', 409);
            }
            $items = setting_json('coo.checklist.client_onboard', []);
            $waitDocs = false;
            $ids = db_tx(function () use ($v, $c, $pkgs, $items, $fast, &$waitDocs) {
                $out = [];
                foreach ($pkgs as $pk) {
                    $code = next_project_code();
                    $row = ['Uid1' => me_id(), 'CTRid1' => $v['CTRid1'], 'Code1' => $code, 'Name1' => mb_substr($c['Company1'] . ' — ' . ($pk['Code1'] === CUSTOM_PKG ? $pk['Name1'] : $pk['Code1']), 0, 200), 'Package1' => $pk['Code1'],
                        'PmUid1' => $v['PmUid1'], 'DivUid1' => $v['DivUid1'] ?? null, 'RecurringUid1' => $v['RecurringUid1'], 'Start1' => date('Y-m-d'), 'Due1' => $v['Due1'] ?? null,
                        'Status1' => 'Onboarding', 'Health1' => 'G'];
                    $pid = db_insert('coo_projects_tb1', $row);
                    audit('ACTIVATE', "coo_projects_tb1:$pid", null, $row);
                    foreach ($items as $it) {
                        if (no_setup_fee($c) && str_starts_with((string) $it['title'], 'Payment confirmed')) {
                            $it['title'] = 'Payment plan confirmed (monthly fee only, no setup fee)';
                        } elseif (no_deposit($c) && str_starts_with((string) $it['title'], 'Payment confirmed')) {
                            $it['title'] = 'Payment plan confirmed (biweekly invoices, no setup deposit)';
                        }
                        $due = add_business_days(date('Y-m-d'), max(0, (int) ($it['day'] ?? 1) - 1));
                        task_create('CLIENT_ONBOARD', 'coo', "coo_projects_tb1:$pid", strtoupper((string) $it['group']) . ' // ' . $it['title'], null,
                            ($it['group'] ?? '') === 'Internal' ? 'PM' : 'Client Onboarding Specialist', $due);
                    }
                    if ($fast) {
                        $ref = "coo_projects_tb1:$pid";
                        $note = ['Uid1' => me_id(), 'Ref1' => $ref, 'Type1' => 'Timeline', 'Due1' => null, 'Visible1' => 0,
                            'Body1' => FAST_START . ' // Work runs while the onboarding checklist, workforce approval and kickoff are finished. Nothing is skipped.'];
                        audit('CREATE', 'notes_tb1:' . db_insert('notes_tb1', $note), null, $note);
                        plan_first_tasks(['PRJid1' => $pid, 'Package1' => $pk['Code1'], 'Code1' => $code], (int) ($v['ProducerUid1'] ?? $v['PmUid1']), (string) $c['No1'], $v['Due1'] ?? null);
                        task_create('WORKFORCE', 'chro', $ref, "WORKFORCE // $code {$pk['Code1']}", null, 'CHRO', add_business_days(date('Y-m-d'), 2), null,
                            'REQUEST: confirm the team for package ' . $pk['Code1'] . ' (' . (PKG_DIV[$pk['Code1']] ?? '') . '). Work has already started (fast start).');
                        $p = project_get($pid);
                        if (start_fails($p, start_checks($p))) {
                            $waitDocs = true; // e.g. a regulated client without DPA / PIA: visible in the portal, work waits
                        } else {
                            $upd = ['Status1' => 'Active', 'Onboarded1' => date('Y-m-d H:i:s')];
                            db_update('coo_projects_tb1', 'PRJid1', $pid, $upd);
                            audit('STATUS', $ref, ['Status1' => 'Onboarding'], $upd + ['fastStart' => true]);
                        }
                    }
                    $out[] = ['PRJid1' => $pid, 'Code1' => $code];
                }
                return $out;
            });
            json_out(['projects' => $ids, 'waitDocs' => $waitDocs, 'message' => $waitDocs ? 'PROJECT CREATED // WORK WAITS FOR THE PRIVACY DOCUMENTS (DPA / PIA) OR A FIRST TASK'
                : count($ids) . ($fast ? ' PROJECT(S) STARTED // FIRST TASKS PLANNED' : ' PROJECT(S) ACTIVATED // ONBOARDING CHECKLIST CREATED')]);

        case 'checklist_done':
            require_perm('coo.onboarding.manage');
            $t = task_get(req_id());
            if (!$t || $t['Type1'] !== 'CLIENT_ONBOARD' || $t['ToSys1'] !== 'coo') {
                json_error('NOT A CLIENT ONBOARDING ITEM', 422);
            }
            [, $pid] = explode(':', $t['Ref1']);
            project_get((int) $pid);
            $note = validate($in, ['Note1' => ['text', 2000, true]])['Note1'];
            if (preg_match('/access/i', $t['Title1']) && preg_match('/\b(password|passcode|login is|pwd)\b/i', $note)) {
                json_error('ACCESS IS BORROWED BY INVITATION, NEVER TYPED IN // RECORD HOW THE CLIENT INVITED KAM (OR THE CTO VAULT ENTRY), NOT THE LOGIN', 422);
            }
            if (stripos($t['Title1'], 'Payment confirmed') !== false && bill_later((int) project_get((int) $pid)['CTRid1'])) {
                json_error('THE DEPOSIT IS NOT PAID YET // TICK THIS AFTER FINANCE RECORDS THE PAYMENT', 409);
            }
            task_set_status((int) $t['TSKid1'], 'Done', $note);
            json_out(['message' => 'ITEM DONE']);

        case 'owners':
            require_any(['coo.projects.manage', 'coo.projects.activate']);
            $p = project_get(req_id());
            if (!in_array($p['Status1'], ['Onboarding', 'Active', 'On Hold', 'Handover', 'Recurring'], true)) {
                json_error("PROJECT IS {$p['Status1']}", 409);
            }
            $v = validate($in, ['PmUid1' => ['int', 1, null, false], 'DivUid1' => ['int', 1, null, false], 'RecurringUid1' => ['int', 1, null, false], 'Due1' => ['date', false], 'BudgetHrs1' => ['dec', 0, 99999, false, 2]], true);
            if (array_key_exists('RecurringUid1', $v) && !$v['RecurringUid1']) {
                json_error('THE RECURRING SERVICE OWNER IS REQUIRED', 422);
            }
            $v = array_filter($v, fn ($x) => $x !== null);
            if (!$v) {
                json_error('NOTHING TO CHANGE', 422);
            }
            db_update('coo_projects_tb1', 'PRJid1', (int) $p['PRJid1'], $v);
            [$b, $af] = audit_diff($p, $v);
            audit('UPDATE', 'coo_projects_tb1:' . $p['PRJid1'], $b, $af);
            json_out(['message' => 'PROJECT UPDATED']);

        case 'request_workforce':
            require_any(['coo.projects.manage', 'coo.onboarding.manage']);
            $p = project_get(req_id());
            if (!in_array($p['Status1'], ['Onboarding', 'Active', 'On Hold', 'Handover', 'Recurring'], true)) {
                json_error("PROJECT IS {$p['Status1']}", 409);
            }
            $ref = 'coo_projects_tb1:' . $p['PRJid1'];
            if (task_open_exists('WORKFORCE', $ref)) {
                json_error('A WORKFORCE REQUEST IS ALREADY OPEN FOR THIS PROJECT', 409);
            }
            $v = validate($in, ['Roles1' => ['text', 500, true], 'Hours1' => ['dec', 1, 9999, true, 2], 'From1' => ['date', true], 'To1' => ['date', true], 'Note1' => ['text', 1000, false]]);
            if ($v['To1'] < $v['From1']) {
                json_error('TO MUST BE AFTER FROM', 422);
            }
            $div = PKG_DIV[$p['Package1']] ?? '';
            $note = "REQUEST: roles {$v['Roles1']} ($div), {$v['Hours1']} h from {$v['From1']} to {$v['To1']}" . (!empty($v['Note1']) ? "\n" . $v['Note1'] : '');
            $id = task_create('WORKFORCE', 'chro', $ref, "WORKFORCE // {$p['Code1']} {$p['Package1']}", null, 'CHRO', add_business_days(date('Y-m-d'), 2), null, $note);
            json_out(['TSKid1' => $id, 'message' => 'WORKFORCE REQUEST SENT TO THE CHRO // THE CHRO NAMES THE PEOPLE, THEN THE PM SETS ALLOCATIONS']);

        case 'kickoff':
            require_any(['coo.projects.manage', 'coo.onboarding.manage']);
            $p = project_get(req_id());
            if (!in_array($p['Status1'], ['Onboarding', 'Active', 'On Hold', 'Handover', 'Recurring'], true)) {
                json_error("PROJECT IS {$p['Status1']}", 409);
            }
            $v = validate($in, ['Kickoff1' => ['date', true], 'Body1' => ['text', 3000, true]]);
            if ($v['Kickoff1'] > date('Y-m-d')) {
                json_error('RECORD THE KICKOFF AFTER IT HAPPENS (DATE IN THE FUTURE)', 422);
            }
            if (mb_strlen($v['Body1']) < 40) {
                json_error('THE KICKOFF NOTE COVERS EXPECTATIONS, TIMELINES AND COMMUNICATION CHANNELS (MIN 40 CHARACTERS)', 422);
            }
            db_tx(function () use ($p, $v) {
                db_update('coo_projects_tb1', 'PRJid1', (int) $p['PRJid1'], ['Kickoff1' => $v['Kickoff1']]);
                audit('UPDATE', 'coo_projects_tb1:' . $p['PRJid1'], ['Kickoff1' => $p['Kickoff1']], ['Kickoff1' => $v['Kickoff1']]);
                $row = ['Uid1' => me_id(), 'Ref1' => 'coo_projects_tb1:' . $p['PRJid1'], 'Type1' => 'Kickoff', 'Body1' => $v['Body1'], 'Due1' => null, 'Visible1' => 0];
                audit('CREATE', 'notes_tb1:' . db_insert('notes_tb1', $row), null, $row);
            });
            json_out(['message' => 'KICKOFF RECORDED']);

        case 'access_request':
            require_perm('coo.onboarding.manage');
            $p = project_get(req_id());
            if (!in_array($p['Status1'], ['Onboarding', 'Active', 'On Hold', 'Handover', 'Recurring'], true)) {
                json_error("PROJECT IS {$p['Status1']}", 409);
            }
            $v = validate($in, ['Platform1' => ['str', 100, true], 'Method1' => ['enum', ['Invitation', 'Shared Login (vault form)'], true], 'Level1' => ['str', 50, true],
                'Mfa1' => ['enum', ['On', 'Off', 'Client Phone', 'N/A'], true], 'Owner1' => ['str', 150, true], 'Note1' => ['text', 1000, false]]);
            foreach (['Platform1', 'Level1', 'Owner1', 'Note1'] as $k) {
                if (!empty($v[$k]) && preg_match('/\b(password|passcode|pwd|pass)\s*[:=]/i', $v[$k])) {
                    json_error('THIS SYSTEM HAS NO PASSWORD FIELDS // A SHARED LOGIN GOES ONLY INTO THE VAULT FORM THE CTO SENDS', 422);
                }
            }
            $note = "PLATFORM: {$v['Platform1']}\nMETHOD: {$v['Method1']}" . ($v['Method1'] === 'Invitation' ? ' (client invites KAM through the platform\'s user / partner access)' : ' (client cannot invite: the CTO sends the vault form; the client types it only there)')
                . "\nACCESS LEVEL: {$v['Level1']}\nMFA: {$v['Mfa1']}" . ($v['Mfa1'] === 'Client Phone' ? ' (agree the code process with the client)' : '') . "\nOWNER: {$v['Owner1']}\nPROJECT: {$p['Code1']}"
                . (!empty($v['Note1']) ? "\n" . $v['Note1'] : '') . "\nRecord in the KT-ONB-005 inventory (owner, access level, MFA status, vault entry).";
            $id = task_create('ACCESS_GRANT', 'cto', 'cgo_clients_tb1:' . $p['CLIid1'], mb_substr("CLIENT ACCESS // {$p['Company1']}: {$v['Platform1']}", 0, 200), null, 'CTO', add_business_days(date('Y-m-d'), 1), null, $note);
            json_out(['TSKid1' => $id, 'message' => 'ACCESS REQUEST SENT TO THE CTO // NEVER ASK THE CLIENT FOR A PASSWORD']);

        case 'start':
            require_perm('coo.projects.manage');
            $p = project_get(req_id());
            if ($p['Status1'] !== 'Onboarding') {
                json_error("PROJECT IS {$p['Status1']} // ONLY AN ONBOARDING PROJECT STARTS IMPLEMENTATION", 409);
            }
            if ($p['Activation1'] !== 'Approved') {
                json_error('WAITING ON 50% DEPOSIT / CFO', 409);
            }
            $fails = start_fails($p, start_checks($p));
            if ($fails) {
                json_error('NOT READY // ' . implode(' · ', array_map(fn ($c) => strtoupper($c['label']), $fails)), 409);
            }
            $upd = ['Status1' => 'Active', 'Onboarded1' => date('Y-m-d H:i:s')];
            db_update('coo_projects_tb1', 'PRJid1', (int) $p['PRJid1'], $upd);
            audit('STATUS', 'coo_projects_tb1:' . $p['PRJid1'], ['Status1' => 'Onboarding'], $upd);
            json_out(['message' => 'IMPLEMENTATION STARTED // PROJECT ACTIVE']);
    }
} catch (Throwable $e) {
    fail_server($e);
}
