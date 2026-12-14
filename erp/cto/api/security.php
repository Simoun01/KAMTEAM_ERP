<?php
// CTO System Control - 06 INCIDENTS · 07 VULNERABILITIES, CONTROLS & MAINTENANCE · 09 POLICY EXCEPTIONS
// (cto_security_tb1; KT-IT-001 §4, KT-IT-005, KT-IT-006 §5). Never delete evidence.
declare(strict_types=1);
const APP_SYSTEM = 'cto';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cto.php';

$user = require_login();
const KINDS = ['Incident', 'Vulnerability', 'Control', 'Maintenance', 'Exception', 'DSR', 'Disposal'];
const INC_ORDER = ['Open' => 0, 'Investigating' => 1, 'Contained' => 2, 'Resolved' => 3, 'Closed' => 4];

function sec_row(int $id): array
{
    return db_one('SELECT * FROM cto_security_tb1 WHERE SECid1 = ?', [$id]) ?? json_error('NOT FOUND', 404);
}

function view_perm_for(string $kind): void
{
    if ($kind === 'Exception') {
        require_any(['cto.security.view', 'cto.exceptions.approve', 'cto.exceptions.request']);
    } elseif (in_array($kind, ['DSR', 'Disposal'], true)) {
        require_any(['cto.privacy.manage', 'cto.security.view']);
    } elseif ($kind === 'Maintenance') {
        require_any(['cto.security.view', 'cto.maintenance.manage']);
    } else {
        require_perm('cto.security.view');
    }
}

/** Who must be told for a severity (B4 06). */
function notify_list(string $sev): array
{
    return match ($sev) {
        'Critical' => ['CTO', 'CEO', 'COO', 'DPO'],
        'High' => ['CTO', 'COO'],
        'Medium' => ['CTO'],
        default => ['Weekly report'],
    };
}

function enrich(array $r): array
{
    if ($r['Kind1'] === 'Incident') {
        $r['timers'] = incident_timers($r, last_timeline('cto_security_tb1:' . $r['SECid1']));
        $r['notify'] = notify_list((string) $r['Severity1']);
        $r['phase'] = $r['Status1'] === 'Closed' ? 7 : ($r['Resolved1'] ? 5 : ($r['Contained1'] ? 3 : ($r['Status1'] === 'Investigating' ? 2 : 1)));
    }
    if ($r['Kind1'] === 'Exception' || $r['Kind1'] === 'DSR') {
        $r['late'] = $r['Due1'] && $r['Due1'] < date('Y-m-d') && !in_array($r['Status1'], ['Expired', 'Rejected', 'Answered', 'Forwarded'], true) ? 1 : 0;
        if ($r['Kind1'] === 'Exception' && $r['Status1'] === 'Approved' && $r['Due1'] && $r['Due1'] < date('Y-m-d')) {
            $r['expired'] = 1;
        }
    }
    if ($r['Kind1'] === 'Vulnerability') {
        $r['late'] = $r['Due1'] && $r['Due1'] < date('Y-m-d') && !in_array($r['Status1'], ['Resolved', 'Closed'], true) ? 1 : 0;
    }
    return $r;
}

/** Expired exceptions turn Expired (audited) whenever the register is read. */
function expire_exceptions(): void
{
    foreach (db_all("SELECT SECid1, Due1 FROM cto_security_tb1 WHERE Kind1 = 'Exception' AND Status1 = 'Approved' AND Due1 < CURDATE()") as $x) {
        db_update('cto_security_tb1', 'SECid1', (int) $x['SECid1'], ['Status1' => 'Expired']);
        audit('STATUS', 'cto_security_tb1:' . $x['SECid1'], ['Status1' => 'Approved'], ['Status1' => 'Expired', 'reason' => 'End date ' . $x['Due1'] . ' passed']);
    }
}

try {
    $a = action(
        ['list', 'get', 'intake', 'calendar', 'restore_order'],
        ['incident_open', 'intake_dismiss', 'incident_update', 'incident_status', 'review', 'client_notice', 'notice_sync', 'npc_request', 'npc_record', 'declare_disaster',
         'vuln_save', 'vuln_status', 'control_save', 'control_set', 'maint_log', 'exception_request', 'exception_decide']
    );
    $in = input();

    switch ($a) {
        case 'list':
            $kind = (string) q('kind', 'Incident');
            if (!in_array($kind, KINDS, true)) {
                json_error('UNKNOWN KIND', 422);
            }
            view_perm_for($kind);
            if ($kind === 'Exception') {
                expire_exceptions();
            }
            $p = list_paging(['opened' => 's.Opened1', 'severity' => "FIELD(s.Severity1,'Critical','High','Medium','Low')", 'status' => 's.Status1', 'due' => 's.Due1', 'code' => 's.Code1'], 's.Opened1 DESC');
            $w = ['s.Kind1 = ?'];
            $pr = [$kind];
            if (($q = trim((string) q('q', ''))) !== '') {
                $w[] = '(s.Title1 LIKE ? OR s.Code1 LIKE ? OR s.Notes1 LIKE ?)';
                array_push($pr, "%$q%", "%$q%", "%$q%");
            }
            foreach (['status' => 's.Status1', 'severity' => 's.Severity1', 'type' => 's.Type1'] as $k => $col) {
                if (($v = (string) q($k, '')) !== '') {
                    $w[] = "$col = ?";
                    $pr[] = $v;
                }
            }
            if (q('open', '') === '1') {
                $w[] = "s.Status1 NOT IN ('Resolved','Closed','Done','Rejected','Expired','Answered','Forwarded')";
            }
            if (q('personal', '') === '1') {
                $w[] = "s.PersonalData1 = 'Yes'";
            }
            if ($kind === 'Exception' && !can('cto.security.view') && !can('cto.exceptions.approve')) {
                $w[] = 's.Uid1 = ?'; // requesters see their own requests
                $pr[] = me_id();
            }
            $res = paged('s.*, o.Unamefull1 AS OwnerName, r.Unamefull1 AS Reporter, c.Company1, ap.Unamefull1 AS Approver',
                'FROM cto_security_tb1 s LEFT JOIN users_tb1 o ON o.Uid1 = s.OwnerUid1 LEFT JOIN users_tb1 r ON r.Uid1 = s.Uid1 LEFT JOIN users_tb1 ap ON ap.Uid1 = s.ApproveUid1
                 LEFT JOIN cgo_clients_tb1 c ON c.CLIid1 = s.CLIid1 WHERE ' . implode(' AND ', $w), $pr, $p);
            $res['rows'] = array_map('enrich', $res['rows']);
            json_out($res);

        case 'get':
            $r = db_one('SELECT s.*, o.Unamefull1 AS OwnerName, r.Unamefull1 AS Reporter, c.Company1, c.AiLimit1, c.AcctUid1, ap.Unamefull1 AS Approver FROM cto_security_tb1 s
                           LEFT JOIN users_tb1 o ON o.Uid1 = s.OwnerUid1 LEFT JOIN users_tb1 r ON r.Uid1 = s.Uid1 LEFT JOIN users_tb1 ap ON ap.Uid1 = s.ApproveUid1
                           LEFT JOIN cgo_clients_tb1 c ON c.CLIid1 = s.CLIid1 WHERE s.SECid1 = ?', [req_id()]) ?? json_error('NOT FOUND', 404);
            view_perm_for($r['Kind1']);
            if ($r['Kind1'] === 'Exception' && !can('cto.security.view') && !can('cto.exceptions.approve') && (int) $r['Uid1'] !== me_id()) {
                json_error('NOT YOUR REQUEST', 403);
            }
            $r = enrich($r);
            $ref = 'cto_security_tb1:' . $r['SECid1'];
            $r['clientNotice'] = task_latest('CLIENT_NOTICE', $ref);
            $r['ceoApproval'] = task_latest('CEO_APPROVAL', $ref);
            $r['evidence'] = (int) db_val("SELECT COUNT(*) FROM files_tb1 WHERE Ref1 = ? AND Kind1 = 'Incident Evidence'", [$ref]);
            json_out($r);

        case 'intake':
            require_perm('cto.security.view');
            json_out(db_all("SELECT t.*, u.Unamefull1 AS FromName FROM tasks_tb1 t JOIN users_tb1 u ON u.Uid1 = t.Uid1 WHERE t.ToSys1 = 'cto' AND t.Type1 = 'SECURITY' AND t.Status1 = 'Open' ORDER BY t.TSKid1"));

        case 'calendar':
            require_any(['cto.security.view', 'cto.maintenance.manage']);
            $client = db_all("SELECT p.PRJid1, p.Code1, p.Name1, p.Package1, p.Status1,
                                     (SELECT MAX(COALESCE(s.Resolved1, s.Opened1)) FROM cto_security_tb1 s WHERE s.Kind1 = 'Maintenance' AND s.Ref1 = CONCAT('coo_projects_tb1:', p.PRJid1)) AS LastMaint
                                FROM coo_projects_tb1 p WHERE p.Package1 IN ('P05','P06') AND p.Status1 IN ('Recurring','Handover','Active') ORDER BY p.Code1");
            foreach ($client as &$c) {
                $c['due'] = $c['LastMaint'] ? date('Y-m-d', strtotime((string) $c['LastMaint'] . ' +30 days')) : date('Y-m-d');
                $c['overdue'] = $c['due'] < date('Y-m-d') ? 1 : 0;
            }
            json_out(['calendar' => maintenance_calendar(), 'client' => $client]);

        case 'restore_order':
            require_perm('cto.security.view');
            json_out(db_all("SELECT SYSid1, Name1, Tier1, Rto1, Rpo1, Backup1, RestoreRef1, Status1 FROM cto_systems_tb1 WHERE Tier1 IS NOT NULL AND Status1 NOT IN ('Retired','Rejected')
                              ORDER BY (Name1 LIKE 'KAM ERP%') DESC, Tier1, Name1"));

        // ------------------------------------------------------------------ incidents
        case 'incident_open':
            require_perm('cto.security.manage');
            $v = validate($in, [
                'Title1' => ['str', 200, true], 'Severity1' => ['enum', SEVERITIES, true], 'Type1' => ['enum', INCIDENT_TYPES, true], 'Source1' => ['enum', ['Monitoring', 'QA Escalation', 'Staff', 'Client'], true],
                'PersonalData1' => ['enum', ['Yes', 'No', 'Unknown'], true], 'Opened1' => ['datetime', true], 'CLIid1' => ['int', 1, null, false], 'Ref1' => ['str', 60, false],
                'OwnerUid1' => ['int', 1, null, false], 'Notes1' => ['text', 5000, false], 'TSKid1' => ['int', 1, null, false],
            ]);
            if (!empty($v['Ref1']) && !valid_ref($v['Ref1'])) {
                json_error('INVALID REF', 422);
            }
            $id = db_tx(function () use ($v) {
                $id = incident_open($v);
                if (!empty($v['TSKid1'])) {
                    $t = task_get((int) $v['TSKid1']);
                    if ($t && $t['Type1'] === 'SECURITY' && $t['Status1'] === 'Open') {
                        task_set_status((int) $t['TSKid1'], 'Done', 'Opened ' . db_val('SELECT Code1 FROM cto_security_tb1 WHERE SECid1 = ?', [$id]));
                    }
                }
                return $id;
            });
            json_out(['SECid1' => $id]);

        case 'intake_dismiss':
            // A report that is not an incident (e.g. a phishing email that was deleted unopened). The reply is shown to
            // the reporter and their department chief in the SECURITY REPORTS stream, so write it for them.
            require_perm('cto.security.manage');
            $v = validate($in, ['TSKid1' => ['int', 1, null, true], 'Reply1' => ['text', 400, true]]);
            $t = task_get((int) $v['TSKid1']);
            if (!$t || $t['Type1'] !== 'SECURITY' || $t['ToSys1'] !== 'cto') {
                json_error('NOT FOUND', 404);
            }
            if ($t['Status1'] !== 'Open') {
                json_error('THIS REPORT WAS ALREADY HANDLED', 409);
            }
            task_set_status((int) $t['TSKid1'], 'Done', 'NOT AN INCIDENT: ' . str_replace(["\r", "\n"], ' ', $v['Reply1']));
            json_out(['message' => 'MARKED NOT AN INCIDENT // THE REPORTER SEES YOUR REPLY']);

        case 'incident_update':
            require_perm('cto.security.manage');
            $r = sec_row(req_id());
            if ($r['Kind1'] !== 'Incident') {
                json_error('NOT AN INCIDENT', 422);
            }
            $v = validate($in, ['Severity1' => ['enum', SEVERITIES, false], 'Type1' => ['enum', INCIDENT_TYPES, false], 'PersonalData1' => ['enum', ['Yes', 'No', 'Unknown'], false],
                'OwnerUid1' => ['int', 1, null, false], 'CLIid1' => ['int', 1, null, false], 'Notes1' => ['text', 5000, false]], true);
            db_update('cto_security_tb1', 'SECid1', (int) $r['SECid1'], $v);
            [$b, $af] = audit_diff($r, $v);
            audit('UPDATE', 'cto_security_tb1:' . $r['SECid1'], $b, $af);
            if (isset($v['Severity1']) && $v['Severity1'] !== $r['Severity1']) {
                db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => 'cto_security_tb1:' . $r['SECid1'], 'Type1' => 'Timeline', 'Body1' => "Severity changed {$r['Severity1']} → {$v['Severity1']}.", 'Visible1' => 0]);
            }
            json_out(['saved' => true]);

        case 'incident_status':
            require_perm('cto.security.manage');
            $r = sec_row(req_id());
            if (!in_array($r['Kind1'], ['Incident'], true)) {
                json_error('NOT AN INCIDENT', 422);
            }
            $to = validate($in, ['Status1' => ['enum', array_keys(INC_ORDER), true], 'Note1' => ['text', 2000, true]]);
            if (INC_ORDER[$to['Status1']] <= INC_ORDER[$r['Status1']]) {
                json_error("CANNOT MOVE FROM {$r['Status1']} BACK TO {$to['Status1']} // ADD A TIMELINE NOTE INSTEAD", 409);
            }
            $upd = ['Status1' => $to['Status1']];
            if (INC_ORDER[$to['Status1']] >= 2 && !$r['Contained1']) {
                $upd['Contained1'] = date('Y-m-d H:i:s');
            }
            if (INC_ORDER[$to['Status1']] >= 3 && !$r['Resolved1']) {
                $upd['Resolved1'] = date('Y-m-d H:i:s');
            }
            if ($to['Status1'] === 'Closed') {
                if (($r['PersonalData1'] ?? 'Unknown') === 'Unknown' || $r['PersonalData1'] === null) {
                    json_error('SET PERSONAL DATA INVOLVED TO YES OR NO BEFORE CLOSING', 409);
                }
                if (in_array($r['Severity1'], ['Critical', 'High'], true) && !$r['Reviewed1']) {
                    json_error('S1 / S2 NEED A POST-INCIDENT REVIEW BEFORE CLOSING', 409);
                }
                if ($r['PersonalData1'] === 'Yes' && !$r['NpcNotified1'] && !db_val("SELECT 1 FROM notes_tb1 WHERE Ref1 = ? AND Body1 LIKE 'NPC DECISION%'", ['cto_security_tb1:' . $r['SECid1']])) {
                    json_error('PERSONAL DATA // RECORD THE DPO\'S NPC DECISION FIRST', 409);
                }
                if ($r['CLIid1'] && ($cn = task_latest('CLIENT_NOTICE', 'cto_security_tb1:' . $r['SECid1'])) && $cn['Status1'] === 'Open') {
                    json_error('CLIENT NOTICE STILL OPEN', 409);
                }
            }
            db_update('cto_security_tb1', 'SECid1', (int) $r['SECid1'], $upd);
            audit('STATUS', 'cto_security_tb1:' . $r['SECid1'], ['Status1' => $r['Status1']], $upd);
            db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => 'cto_security_tb1:' . $r['SECid1'], 'Type1' => 'Timeline', 'Body1' => strtoupper($to['Status1']) . ': ' . $to['Note1'], 'Visible1' => 0]);
            json_out($upd);

        case 'review':
            require_perm('cto.security.manage');
            $r = sec_row(req_id());
            if ($r['Kind1'] !== 'Incident' || !$r['Resolved1']) {
                json_error('REVIEW AFTER THE INCIDENT IS RESOLVED', 409);
            }
            $v = validate($in, ['Note1' => ['text', 4000, true]]);
            $actions = is_array($in['actions'] ?? null) ? $in['actions'] : [];
            db_tx(function () use ($r, $v, $actions) {
                db_update('cto_security_tb1', 'SECid1', (int) $r['SECid1'], ['Reviewed1' => date('Y-m-d H:i:s')]);
                db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => 'cto_security_tb1:' . $r['SECid1'], 'Type1' => 'Review', 'Body1' => "POST-INCIDENT REVIEW (blameless): " . $v['Note1'], 'Visible1' => 0]);
                foreach ($actions as $act) {
                    $x = validate((array) $act, ['Title1' => ['str', 180, true], 'AssignUid1' => ['int', 1, null, true], 'Due1' => ['date', true]]);
                    task_create('ISSUE', 'cto', 'cto_security_tb1:' . $r['SECid1'], 'PIR ACTION // ' . $x['Title1'], (int) $x['AssignUid1'], null, $x['Due1'] . ' 18:00:00', 1);
                }
                audit('REVIEW', 'cto_security_tb1:' . $r['SECid1'], null, ['Reviewed1' => date('Y-m-d H:i:s'), 'actions' => count($actions)]);
            });
            json_out(['saved' => true]);

        case 'client_notice':
            require_perm('cto.security.manage');
            $r = sec_row(req_id());
            if (!$r['CLIid1']) {
                json_error('SET THE AFFECTED CLIENT FIRST', 422);
            }
            $ref = 'cto_security_tb1:' . $r['SECid1'];
            if (task_open_exists('CLIENT_NOTICE', $ref)) {
                json_error('A CLIENT NOTICE IS ALREADY OPEN', 409);
            }
            $v = validate($in, ['what' => ['text', 1500, true], 'when' => ['text', 300, true], 'affected' => ['text', 1000, true], 'done' => ['text', 1500, true],
                'clientShould' => ['text', 1000, true], 'contact' => ['str', 200, true], 'unknown' => ['text', 1000, true], 'reason' => ['enum', ['personal', 'down', 'service'], true]]);
            $due = match ($v['reason']) {
                'personal' => add_clock(date('Y-m-d H:i:s'), 24),
                'down' => add_clock(date('Y-m-d H:i:s'), 2),
                default => add_bhours(date('Y-m-d H:i:s'), bday_hours()),
            };
            $acct = db_val('SELECT AcctUid1 FROM cgo_clients_tb1 WHERE CLIid1 = ?', [(int) $r['CLIid1']]);
            $notice = "WHAT HAPPENED: {$v['what']}\nWHEN: {$v['when']}\nWHAT WAS AFFECTED: {$v['affected']}\nWHAT KAM HAS DONE: {$v['done']}\nWHAT YOU SHOULD DO: {$v['clientShould']}\nCONTACT: {$v['contact']}\nSTILL UNKNOWN: {$v['unknown']}";
            $ids = db_tx(function () use ($r, $ref, $due, $acct, $notice, $v) {
                $out = ['notice' => task_create('CLIENT_NOTICE', 'coo', $ref, "CLIENT NOTICE // {$r['Code1']}: tell the client" . ($v['reason'] === 'down' ? ' (updates every 2 hours)' : ''), $acct ? (int) $acct : null, $acct ? null : 'ACCTMGR', $due, null, $notice)];
                if ($v['reason'] === 'personal' && !task_open_exists('CEO_APPROVAL', $ref)) {
                    $out['ceo'] = task_create('CEO_APPROVAL', 'ceo', $ref, "APPROVE CLIENT NOTICE // {$r['Code1']}: personal data exposed", null, 'CEO', $due, null, $notice);
                }
                return $out;
            });
            json_out($ids + ['due' => $due]);

        case 'notice_sync':
            require_perm('cto.security.manage');
            $r = sec_row(req_id());
            $t = task_latest('CLIENT_NOTICE', 'cto_security_tb1:' . $r['SECid1']);
            if (!$t || $t['Status1'] !== 'Done') {
                json_error('THE CLIENT NOTICE TASK IS NOT DONE YET (COO SYSTEM)', 409);
            }
            db_update('cto_security_tb1', 'SECid1', (int) $r['SECid1'], ['ClientNotified1' => $t['Done1']]);
            audit('UPDATE', 'cto_security_tb1:' . $r['SECid1'], ['ClientNotified1' => $r['ClientNotified1']], ['ClientNotified1' => $t['Done1']]);
            json_out(['ClientNotified1' => $t['Done1']]);

        case 'npc_request':
            require_perm('cto.privacy.manage');
            $r = sec_row(req_id());
            if ($r['PersonalData1'] !== 'Yes') {
                json_error('ONLY FOR PERSONAL-DATA BREACHES', 409);
            }
            $ref = 'cto_security_tb1:' . $r['SECid1'];
            if (task_open_exists('CEO_APPROVAL', $ref)) {
                json_error('A CEO APPROVAL IS ALREADY OPEN', 409);
            }
            $note = validate($in, ['Note1' => ['text', 2000, true]])['Note1'];
            json_out(['TSKid1' => task_create('CEO_APPROVAL', 'ceo', $ref, "REGULATOR NOTICE // {$r['Code1']}: approve NPC notification", null, 'CEO', add_clock((string) $r['Opened1'], 72), null, $note)]);

        case 'npc_record':
            require_perm('cto.privacy.manage');
            $r = sec_row(req_id());
            $v = validate($in, ['decision' => ['enum', ['Notify', 'Do not notify'], true], 'reason' => ['text', 2000, true], 'NpcNotified1' => ['datetime', false], 'SubjectsNotified1' => ['datetime', false]]);
            if ($v['decision'] === 'Notify' && !empty($v['NpcNotified1'])) {
                $ceo = task_latest('CEO_APPROVAL', 'cto_security_tb1:' . $r['SECid1']);
                if (!$ceo || $ceo['Status1'] !== 'Approved') {
                    json_error('NOTICES TO REGULATORS NEED AN APPROVED CEO_APPROVAL TASK', 409);
                }
            }
            $upd = array_filter(['NpcNotified1' => $v['NpcNotified1'] ?? null, 'SubjectsNotified1' => $v['SubjectsNotified1'] ?? null]);
            if ($upd) {
                db_update('cto_security_tb1', 'SECid1', (int) $r['SECid1'], $upd);
            }
            db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => 'cto_security_tb1:' . $r['SECid1'], 'Type1' => 'Review', 'Body1' => "NPC DECISION (DPO): {$v['decision']}. {$v['reason']}", 'Visible1' => 0]);
            audit('UPDATE', 'cto_security_tb1:' . $r['SECid1'], null, $upd + ['npcDecision' => $v['decision']]);
            json_out(['saved' => true]);

        case 'declare_disaster':
            require_perm('cto.security.manage');
            $s = db_one('SELECT * FROM cto_systems_tb1 WHERE SYSid1 = ?', [req_id()]) ?? json_error('SYSTEM NOT FOUND', 404);
            if ((int) $s['Tier1'] !== 1) {
                json_error('DISASTER DECLARATION IS FOR TIER 1 SYSTEMS', 409);
            }
            $note = validate($in, ['Note1' => ['text', 2000, true]])['Note1'];
            $id = db_tx(function () use ($s, $note) {
                db_update('cto_systems_tb1', 'SYSid1', (int) $s['SYSid1'], ['Status1' => 'Down', 'CheckOk1' => 0, 'Checked1' => date('Y-m-d H:i:s')]);
                audit('STATUS', 'cto_systems_tb1:' . $s['SYSid1'], ['Status1' => $s['Status1']], ['Status1' => 'Down', 'disaster' => true]);
                return incident_open(['Title1' => 'DISASTER DECLARED: ' . $s['Name1'], 'Severity1' => 'Critical', 'Type1' => 'Outage', 'Source1' => 'Monitoring', 'Ref1' => 'cto_systems_tb1:' . $s['SYSid1'],
                    'PersonalData1' => 'Unknown', 'Notes1' => $note . "\nRESTORE ORDER: 1) ERP database + APP_KEY (vault) 2) other Tier 1 3) Tier 2. VERIFY: data complete, logins, webhooks, test transaction. Then a 48-hour watch and a review."]);
            });
            json_out(['SECid1' => $id]);

        // ------------------------------------------------------------------ vulnerabilities
        case 'vuln_save':
            require_perm('cto.security.manage');
            $id = isset($in['SECid1']) && $in['SECid1'] !== '' ? (int) $in['SECid1'] : null;
            $v = validate($in, ['Title1' => ['str', 200, true], 'Severity1' => ['enum', SEVERITIES, true], 'Source1' => ['str', 20, false], 'Ref1' => ['str', 60, false], 'CLIid1' => ['int', 1, null, false],
                'OwnerUid1' => ['int', 1, null, false], 'Due1' => ['date', true], 'Notes1' => ['text', 4000, false]], $id !== null);
            if ($id === null) {
                $row = ['Uid1' => me_id(), 'Kind1' => 'Vulnerability', 'Opened1' => date('Y-m-d H:i:s'), 'Status1' => 'Open'] + $v;
                $new = db_insert('cto_security_tb1', $row);
                audit('CREATE', "cto_security_tb1:$new", null, $row);
                json_out(['SECid1' => $new]);
            }
            $r = sec_row($id);
            db_update('cto_security_tb1', 'SECid1', $id, $v);
            [$b, $af] = audit_diff($r, $v);
            audit('UPDATE', "cto_security_tb1:$id", $b, $af);
            json_out(['SECid1' => $id]);

        case 'vuln_status':
            require_perm('cto.security.manage');
            $r = sec_row(req_id());
            if ($r['Kind1'] !== 'Vulnerability') {
                json_error('NOT A VULNERABILITY', 422);
            }
            $to = validate($in, ['Status1' => ['enum', ['Investigating', 'Resolved', 'Closed'], true], 'Note1' => ['text', 1000, true]]);
            if (INC_ORDER[$to['Status1']] <= INC_ORDER[$r['Status1']]) {
                json_error("CANNOT MOVE FROM {$r['Status1']} TO {$to['Status1']}", 409);
            }
            $upd = ['Status1' => $to['Status1']] + (in_array($to['Status1'], ['Resolved', 'Closed'], true) && !$r['Resolved1'] ? ['Resolved1' => date('Y-m-d H:i:s')] : []);
            db_update('cto_security_tb1', 'SECid1', (int) $r['SECid1'], $upd);
            audit('STATUS', 'cto_security_tb1:' . $r['SECid1'], ['Status1' => $r['Status1']], $upd + ['note' => $to['Note1']]);
            json_out($upd);

        // ------------------------------------------------------------------ controls
        case 'control_save':
            require_perm('cto.security.manage');
            $v = validate($in, ['Title1' => ['str', 200, true], 'OwnerUid1' => ['int', 1, null, false], 'Due1' => ['date', false]]);
            $row = ['Uid1' => me_id(), 'Kind1' => 'Control', 'Opened1' => date('Y-m-d H:i:s'), 'Status1' => 'Pending'] + $v;
            $new = db_insert('cto_security_tb1', $row);
            audit('CREATE', "cto_security_tb1:$new", null, $row);
            json_out(['SECid1' => $new]);

        case 'control_set':
            require_perm('cto.security.manage');
            $r = sec_row(req_id());
            if ($r['Kind1'] !== 'Control') {
                json_error('NOT A CONTROL', 422);
            }
            $v = validate($in, ['Status1' => ['enum', ['Pass', 'Fail', 'Pending'], true], 'Notes1' => ['text', 2000, false], 'Due1' => ['date', false]]);
            if ($v['Status1'] === 'Fail' && empty($v['Notes1'])) {
                json_error('A FAILED CONTROL NEEDS A NOTE (WHAT FAILED, WHO FIXES IT)', 422);
            }
            $upd = $v + ['Opened1' => date('Y-m-d H:i:s')]; // Opened1 = last checked
            db_update('cto_security_tb1', 'SECid1', (int) $r['SECid1'], $upd);
            audit('STATUS', 'cto_security_tb1:' . $r['SECid1'], ['Status1' => $r['Status1']], $upd);
            json_out(['saved' => true]);

        // ------------------------------------------------------------------ maintenance
        case 'maint_log':
            require_perm('cto.maintenance.manage');
            $v = validate($in, ['Type1' => ['enum', MAINT_TYPES, true], 'Title1' => ['str', 200, true], 'Status1' => ['enum', ['Done', 'Failed'], true], 'Opened1' => ['datetime', true],
                'Ref1' => ['str', 60, false], 'Notes1' => ['text', 4000, false]]);
            if (!empty($v['Ref1']) && !preg_match('/^(coo_projects_tb1|cto_systems_tb1):\d+$/', $v['Ref1'])) {
                json_error('REF MUST BE A CLIENT PROJECT OR A SYSTEM', 422);
            }
            if ($v['Status1'] === 'Failed' && empty($v['Notes1'])) {
                json_error('A FAILED TEST NEEDS A NOTE', 422);
            }
            $res = db_tx(function () use ($v) {
                $freq = MAINT_FREQ[$v['Type1']] ?? null;
                $row = ['Uid1' => me_id(), 'Kind1' => 'Maintenance', 'OwnerUid1' => me_id(), 'Resolved1' => date('Y-m-d H:i:s'),
                    'Due1' => $freq ? date('Y-m-d', strtotime($v['Opened1'] . " +$freq days")) : null] + $v;
                $id = db_insert('cto_security_tb1', $row);
                audit('CREATE', "cto_security_tb1:$id", null, $row);
                $inc = null;
                if ($v['Status1'] === 'Failed' && in_array($v['Type1'], ['Backup Check', 'Restore Test', 'Vault Key Recovery', 'DR Exercise'], true)) {
                    $inc = incident_open(['Title1' => "Failed {$v['Type1']}: {$v['Title1']}", 'Severity1' => 'Medium', 'Type1' => 'Outage', 'Source1' => 'Monitoring', 'Ref1' => "cto_security_tb1:$id",
                        'PersonalData1' => 'No', 'Notes1' => 'Opened automatically: a failed backup or restore test is an S3 incident. ' . ($v['Notes1'] ?? '')]);
                }
                return ['SECid1' => $id, 'incident' => $inc];
            });
            json_out($res);

        // ------------------------------------------------------------------ exceptions
        case 'exception_request':
            require_perm('cto.exceptions.request');
            $v = validate($in, ['Title1' => ['str', 200, true], 'Severity1' => ['enum', ['Low', 'Medium', 'High'], true], 'Due1' => ['date', true], 'Notes1' => ['text', 4000, true], 'Ref1' => ['str', 60, false]]);
            if ($v['Due1'] <= date('Y-m-d')) {
                json_error('THE END DATE MUST BE IN THE FUTURE', 422);
            }
            if (!empty($v['Ref1']) && !valid_ref($v['Ref1'])) {
                json_error('INVALID REF', 422);
            }
            $res = db_tx(function () use ($v) {
                $row = ['Uid1' => me_id(), 'Kind1' => 'Exception', 'Code1' => next_code('EXC'), 'OwnerUid1' => me_id(), 'Opened1' => date('Y-m-d H:i:s'), 'Status1' => 'Requested'] + $v;
                $id = db_insert('cto_security_tb1', $row);
                audit('CREATE', "cto_security_tb1:$id", null, $row);
                $ceo = $v['Severity1'] === 'High' ? task_create('CEO_APPROVAL', 'ceo', "cto_security_tb1:$id", "HIGH-RISK EXCEPTION // {$row['Code1']}: {$v['Title1']}", null, 'CEO', add_business_days(date('Y-m-d'), 2), null, $v['Notes1']) : null;
                return ['SECid1' => $id, 'ceoTask' => $ceo];
            });
            json_out($res);

        case 'exception_decide':
            require_perm('cto.exceptions.approve');
            $r = sec_row(req_id());
            if ($r['Kind1'] !== 'Exception' || $r['Status1'] !== 'Requested') {
                json_error('ONLY REQUESTED EXCEPTIONS CAN BE DECIDED', 409);
            }
            if ((int) $r['Uid1'] === me_id()) {
                json_error('NOBODY APPROVES THEIR OWN EXCEPTION', 403);
            }
            if ($r['Ref1'] === 'users_tb1:' . me_id()) {
                json_error('THIS EXCEPTION IS ABOUT YOUR OWN ACCESS // SOMEONE ELSE MUST DECIDE IT', 403);
            }
            $v = validate($in, ['decision' => ['enum', ['Approved', 'Rejected'], true], 'Note1' => ['text', 2000, true]]);
            if ($r['Severity1'] === 'High' && $v['decision'] === 'Approved') {
                $ceo = task_latest('CEO_APPROVAL', 'cto_security_tb1:' . $r['SECid1']);
                if (!$ceo || $ceo['Status1'] !== 'Approved') {
                    json_error('HIGH RISK // ONLY THE CEO APPROVES (CEO_APPROVAL TASK)', 409);
                }
            }
            $upd = ['Status1' => $v['decision'], 'ApproveUid1' => me_id()];
            db_update('cto_security_tb1', 'SECid1', (int) $r['SECid1'], $upd);
            db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => 'cto_security_tb1:' . $r['SECid1'], 'Type1' => 'Review', 'Body1' => strtoupper($v['decision']) . ': ' . $v['Note1'], 'Visible1' => 0]);
            audit($v['decision'] === 'Approved' ? 'APPROVE' : 'REJECT', 'cto_security_tb1:' . $r['SECid1'], ['Status1' => 'Requested'], $upd);
            json_out($upd);
    }
} catch (Throwable $e) {
    fail_server($e);
}
