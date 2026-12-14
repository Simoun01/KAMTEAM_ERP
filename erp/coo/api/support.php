<?php
// COO Delivery Ops - 08 // SUPPORT, COMPLAINTS & CHANGES (coo_tickets_tb1; replies = notes_tb1 Type1 'Reply').
//  * Support: SLA timers from settings coo.sla_hours; P05/P06 technical tickets go to TECHSUP staff; a resolution is tested
//    before closing. Critical security -> SECURITY task to the CTO immediately.
//  * Complaint: documented, a corrective-action owner, the resolution verified before closing (Corporate Policy 60).
//  * Change Request: never free work. SEND TO SALES → creates an ISSUE task to the CGO for a written change order.
//  * CSAT 1-5 is asked when a ticket is resolved (the client answers in the portal); FCR1 is set on resolution.
declare(strict_types=1);
const APP_SYSTEM = 'coo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_coo.php';

$user = require_login();

/** Ticket scope: managers see all (ACCTMGR their own clients); other staff see tickets assigned to them. */
function tkt_scope(string $t = 't'): array
{
    if (is_role('ACCTMGR')) {
        return ["EXISTS (SELECT 1 FROM cgo_clients_tb1 sc WHERE sc.CLIid1 = $t.CLIid1 AND sc.AcctUid1 = ?)", [me_id()]];
    }
    if (can('coo.support.manage') || can('coo.success.manage') || is_role('COO', 'CEO')) {
        return ['1 = 1', []];
    }
    return ["$t.AssignUid1 = ?", [me_id()]];
}

function ticket_get(int $id): array
{
    [$sw, $sp] = tkt_scope('t');
    $t = db_one("SELECT t.*, c.Company1, c.Code1 AS ClientCode, c.AiLimit1, c.AcctUid1, p.Code1 AS Project, p.Package1, a.Unamefull1 AS AssignName, u.Unamefull1 AS OpenedBy, u.Utype1 AS OpenedType
                   FROM coo_tickets_tb1 t JOIN cgo_clients_tb1 c ON c.CLIid1 = t.CLIid1 LEFT JOIN coo_projects_tb1 p ON p.PRJid1 = t.PRJid1
                   LEFT JOIN users_tb1 a ON a.Uid1 = t.AssignUid1 JOIN users_tb1 u ON u.Uid1 = t.Uid1 WHERE t.TKTid1 = ? AND $sw", array_merge([$id], $sp));
    return $t ?? json_error('TICKET NOT FOUND', 404);
}

/** SLA due times (first response / resolution) and breach flags. */
function sla(array $t): array
{
    $h = setting_json('coo.sla_hours', [])[$t['Priority1']] ?? ['first' => 8, 'resolve' => 72];
    $open = strtotime((string) $t['TKTdate1']);
    $first = date('Y-m-d H:i:s', $open + (int) $h['first'] * 3600);
    $res = date('Y-m-d H:i:s', $open + (int) $h['resolve'] * 3600);
    $now = date('Y-m-d H:i:s');
    return ['firstDue' => $first, 'resolveDue' => $res, 'firstHours' => (int) $h['first'], 'resolveHours' => (int) $h['resolve'],
        'firstBreach' => $t['FirstResp1'] ? $t['FirstResp1'] > $first : $now > $first,
        'resolveBreach' => $t['Resolved1'] ? $t['Resolved1'] > $res : (!in_array($t['Status1'], ['Resolved', 'Closed'], true) && $now > $res)];
}

function may_handle(array $t): bool
{
    return can('coo.support.manage') || (int) $t['AssignUid1'] === me_id();
}

/** TECHSUP staff with the fewest open tickets (P05/P06 technical support). */
function techsup_assignee(): ?int
{
    $v = db_val("SELECT e.AccountUid1 FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 WHERE e.Division1 = 'TECHSUP' AND e.Status1 IN ('Active','Onboarding','Offboarding') AND u.Ustats1 = 'Active'
                   ORDER BY (SELECT COUNT(*) FROM coo_tickets_tb1 t WHERE t.AssignUid1 = e.AccountUid1 AND t.Status1 IN ('New','Open','Waiting on Client')), e.AccountUid1 LIMIT 1");
    return $v ? (int) $v : null;
}

function ticket_note(array $t, string $type, string $body, int $visible): void
{
    $row = ['Uid1' => me_id(), 'Ref1' => 'coo_tickets_tb1:' . $t['TKTid1'], 'Type1' => $type, 'Body1' => $body, 'Due1' => null, 'Visible1' => $visible];
    audit('CREATE', 'notes_tb1:' . db_insert('notes_tb1', $row), null, $row);
}

function ticket_set(array $t, array $upd, string $action = 'STATUS'): void
{
    db_update('coo_tickets_tb1', 'TKTid1', (int) $t['TKTid1'], $upd);
    audit($action, 'coo_tickets_tb1:' . $t['TKTid1'], array_intersect_key($t, $upd), $upd);
}

try {
    $a = action(['list', 'get', 'clients'], ['create', 'assign', 'reply', 'status', 'resolve', 'close', 'reopen', 'send_to_sales', 'security']);
    $in = input();

    switch ($a) {
        case 'list':
            require_any(['coo.support.view', 'coo.support.manage']);
            [$sw, $sp] = tkt_scope('t');
            $w = [$sw];
            $params = $sp;
            foreach (['status' => 't.Status1', 'type' => 't.Type1', 'priority' => 't.Priority1', 'client' => 't.CLIid1', 'project' => 't.PRJid1'] as $k => $col) {
                if (($x = q($k)) !== null && $x !== '') {
                    $w[] = "$col = ?";
                    $params[] = $x;
                }
            }
            if (q('open')) {
                $w[] = "t.Status1 IN ('New','Open','Waiting on Client')";
            }
            if (q('mine')) {
                $w[] = 't.AssignUid1 = ?';
                $params[] = me_id();
            }
            if ($s = q('q')) {
                $w[] = '(t.No1 LIKE ? OR t.Subject1 LIKE ? OR c.Company1 LIKE ?)';
                array_push($params, "%$s%", "%$s%", "%$s%");
            }
            $pg = list_paging(['no' => 't.No1', 'opened' => 't.TKTdate1', 'priority' => "FIELD(t.Priority1, 'Urgent','High','Normal','Low')", 'status' => 't.Status1', 'client' => 'c.Company1'],
                "FIELD(t.Status1, 'New','Open','Waiting on Client','Resolved','Closed'), FIELD(t.Priority1, 'Urgent','High','Normal','Low'), t.TKTdate1");
            $r = paged('t.TKTid1, t.No1, t.Subject1, t.Type1, t.Priority1, t.Channel1, t.Status1, t.TKTdate1, t.FirstResp1, t.Resolved1, t.Csat1, t.FCR1, t.CLIid1, c.Company1, p.Code1 AS Project, a.Unamefull1 AS AssignName',
                'FROM coo_tickets_tb1 t JOIN cgo_clients_tb1 c ON c.CLIid1 = t.CLIid1 LEFT JOIN coo_projects_tb1 p ON p.PRJid1 = t.PRJid1 LEFT JOIN users_tb1 a ON a.Uid1 = t.AssignUid1 WHERE ' . implode(' AND ', $w), $params, $pg);
            foreach ($r['rows'] as &$x) {
                $x['sla'] = sla($x);
            }
            unset($x);
            json_out($r);

        case 'get':
            require_any(['coo.support.view', 'coo.support.manage']);
            $t = ticket_get(req_id());
            $t['sla'] = sla($t);
            $t['thread'] = db_all("SELECT n.NOTid1, n.Type1, n.Body1, n.Visible1, n.NOTdate1, u.Unamefull1 AS Author, u.Utype1 AS AuthorType FROM notes_tb1 n JOIN users_tb1 u ON u.Uid1 = n.Uid1
                                     WHERE n.Ref1 = ? ORDER BY n.NOTid1", ['coo_tickets_tb1:' . $t['TKTid1']]);
            $t['sales'] = task_latest('ISSUE', 'coo_tickets_tb1:' . $t['TKTid1']);
            $t['security'] = task_latest('SECURITY', 'coo_tickets_tb1:' . $t['TKTid1']);
            $t['canHandle'] = may_handle($t);
            json_out($t);

        case 'clients':
            require_perm('coo.support.manage');
            $w = is_role('ACCTMGR') ? 'AND c.AcctUid1 = ?' : '';
            $rows = db_all("SELECT c.CLIid1, c.Company1, c.Code1 FROM cgo_clients_tb1 c WHERE c.Status1 IN ('Onboarding','Active','Former') $w ORDER BY c.Company1", is_role('ACCTMGR') ? [me_id()] : []);
            $prj = [];
            foreach (db_all("SELECT v.CLIid1, p.PRJid1, p.Code1, p.Package1 FROM coo_projects_tb1 p JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 WHERE p.Status1 <> 'Cancelled' ORDER BY p.Code1") as $x) {
                $prj[$x['CLIid1']][] = ['PRJid1' => (int) $x['PRJid1'], 'Code1' => $x['Code1'], 'Package1' => $x['Package1']];
            }
            foreach ($rows as &$r) {
                $r['projects'] = $prj[$r['CLIid1']] ?? [];
            }
            unset($r);
            json_out($rows);

        case 'create':
            require_perm('coo.support.manage');
            $v = validate($in, ['CLIid1' => ['int', 1, null, true], 'PRJid1' => ['int', 1, null, false], 'Subject1' => ['text', 200, true], 'Type1' => ['enum', TKT_TYPES, true],
                'Priority1' => ['enum', PRIORITIES, true], 'Channel1' => ['enum', TKT_CHANNELS, true], 'AssignUid1' => ['int', 1, null, false], 'Body1' => ['text', 4000, true]]);
            $cli = db_one('SELECT * FROM cgo_clients_tb1 WHERE CLIid1 = ?', [$v['CLIid1']]) ?? json_error('CLIENT NOT FOUND', 404);
            if (is_role('ACCTMGR') && (int) $cli['AcctUid1'] !== me_id()) {
                json_error('NOT YOUR CLIENT', 404);
            }
            $pkg = null;
            if (!empty($v['PRJid1'])) {
                $pkg = db_val('SELECT p.Package1 FROM coo_projects_tb1 p JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 WHERE p.PRJid1 = ? AND v.CLIid1 = ?', [$v['PRJid1'], $v['CLIid1']]);
                if (!$pkg) {
                    json_error('THE PROJECT IS NOT THIS CLIENT\'S', 422);
                }
            }
            $assign = $v['AssignUid1'] ?? (($pkg && in_array($pkg, ['P05', 'P06'], true) && $v['Type1'] === 'Support') ? techsup_assignee() : ((int) db_val('SELECT PmUid1 FROM coo_projects_tb1 WHERE PRJid1 = ?', [$v['PRJid1'] ?? 0]) ?: null));
            $id = db_tx(function () use ($v, $assign) {
                $row = ['Uid1' => me_id(), 'CLIid1' => $v['CLIid1'], 'PRJid1' => $v['PRJid1'] ?? null, 'No1' => next_ticket_no(), 'Subject1' => $v['Subject1'], 'Type1' => $v['Type1'],
                    'Priority1' => $v['Priority1'], 'Channel1' => $v['Channel1'], 'AssignUid1' => $assign, 'Status1' => 'New'];
                $id = db_insert('coo_tickets_tb1', $row);
                audit('CREATE', "coo_tickets_tb1:$id", null, $row);
                $n = ['Uid1' => me_id(), 'Ref1' => "coo_tickets_tb1:$id", 'Type1' => 'Comment', 'Body1' => 'REQUEST (' . $v['Channel1'] . '): ' . $v['Body1'], 'Due1' => null, 'Visible1' => 1];
                audit('CREATE', 'notes_tb1:' . db_insert('notes_tb1', $n), null, $n);
                return $id;
            });
            json_out(['TKTid1' => $id, 'message' => 'TICKET OPENED' . ($v['Type1'] === 'Change Request' ? ' // A CHANGE REQUEST IS NEVER FREE WORK: SEND IT TO SALES' : '')]);

        case 'assign':
            require_perm('coo.support.manage');
            $t = ticket_get(req_id());
            $uid = validate($in, ['AssignUid1' => ['int', 1, null, true]])['AssignUid1'];
            if (!db_val("SELECT 1 FROM users_tb1 WHERE Uid1 = ? AND Ustats1 = 'Active' AND Utype1 NOT IN ('CLIENT','PARTNER')", [$uid])) {
                json_error('ASSIGNEE MUST BE ACTIVE STAFF', 422);
            }
            ticket_set($t, ['AssignUid1' => $uid], 'ASSIGN');
            json_out(['message' => 'ASSIGNED']);

        case 'reply':
            $t = ticket_get(req_id());
            if (!may_handle($t)) {
                json_error('ONLY THE ASSIGNEE OR A SUPPORT MANAGER REPLIES', 403);
            }
            if ($t['Status1'] === 'Closed') {
                json_error('TICKET IS CLOSED // REOPEN IT FIRST', 409);
            }
            $v = validate($in, ['Body1' => ['text', 4000, true], 'internal' => ['bool'], 'waiting' => ['bool']]);
            db_tx(function () use ($t, $v) {
                ticket_note($t, $v['internal'] ? 'Internal' : 'Reply', $v['internal'] ? $v['Body1'] : mask_personal($v['Body1']), $v['internal'] ? 0 : 1);
                $upd = [];
                if (!$v['internal'] && !$t['FirstResp1']) {
                    $upd['FirstResp1'] = date('Y-m-d H:i:s');
                }
                if (!$v['internal'] && $t['Status1'] === 'New') {
                    $upd['Status1'] = 'Open';
                }
                if (!$v['internal'] && $v['waiting']) {
                    $upd['Status1'] = 'Waiting on Client';
                }
                if ($upd) {
                    ticket_set($t, $upd, 'UPDATE');
                }
            });
            json_out(['message' => $v['internal'] ? 'INTERNAL NOTE SAVED (NEVER SHOWN TO THE CLIENT)' : 'REPLY SENT // THE CLIENT SEES IT IN THE PORTAL']);

        case 'status':
            $t = ticket_get(req_id());
            if (!may_handle($t)) {
                json_error('NOT ALLOWED', 403);
            }
            $to = validate($in, ['Status1' => ['enum', ['Open', 'Waiting on Client'], true]])['Status1'];
            if (!in_array($t['Status1'], ['New', 'Open', 'Waiting on Client'], true) || $t['Status1'] === $to) {
                json_error("TICKET IS {$t['Status1']}", 409);
            }
            ticket_set($t, ['Status1' => $to]);
            json_out(['message' => 'STATUS ' . strtoupper($to)]);

        case 'resolve':
            $t = ticket_get(req_id());
            if (!may_handle($t)) {
                json_error('ONLY THE ASSIGNEE OR A SUPPORT MANAGER RESOLVES', 403);
            }
            if (!in_array($t['Status1'], ['New', 'Open', 'Waiting on Client'], true)) {
                json_error("TICKET IS {$t['Status1']}", 409);
            }
            if ($t['Type1'] === 'Change Request' && !task_latest('ISSUE', 'coo_tickets_tb1:' . $t['TKTid1'])) {
                json_error('A CHANGE REQUEST IS NEVER DONE AS FREE WORK // SEND IT TO SALES FOR A WRITTEN CHANGE ORDER FIRST', 409);
            }
            if (($sec = task_latest('SECURITY', 'coo_tickets_tb1:' . $t['TKTid1'])) && $sec['Status1'] === 'Open') {
                json_error('THE CTO SECURITY TASK IS STILL OPEN (TSK-' . $sec['TSKid1'] . ')', 409);
            }
            $v = validate($in, ['Body1' => ['text', 3000, true], 'tested' => ['bool'], 'FCR1' => ['bool'], 'Owner1' => ['str', 150, false], 'verified' => ['bool']]);
            if ($t['Type1'] === 'Support' && empty($v['tested'])) {
                json_error('CONFIRM THE RESOLUTION WAS TESTED BEFORE IT IS RESOLVED', 422);
            }
            if ($t['Type1'] === 'Complaint' && (empty($v['Owner1']) || empty($v['verified']))) {
                json_error('A COMPLAINT NEEDS A CORRECTIVE-ACTION OWNER AND A VERIFIED RESOLUTION (POLICY 60)', 422);
            }
            db_tx(function () use ($t, $v) {
                ticket_note($t, 'Reply', 'RESOLVED: ' . mask_personal($v['Body1']) . ' // Please rate this support (1-5) in the portal.', 1);
                if ($t['Type1'] === 'Complaint') {
                    ticket_note($t, 'Internal', "CORRECTIVE ACTION OWNER: {$v['Owner1']}. Resolution verified before closing.", 0);
                }
                ticket_set($t, ['Status1' => 'Resolved', 'Resolved1' => date('Y-m-d H:i:s'), 'FCR1' => (int) ($v['FCR1'] ?? 0), 'FirstResp1' => $t['FirstResp1'] ?: date('Y-m-d H:i:s')], 'RESOLVE');
            });
            json_out(['message' => 'RESOLVED // CSAT REQUESTED IN THE PORTAL']);

        case 'close':
        case 'reopen':
            $t = ticket_get(req_id());
            if (!may_handle($t)) {
                json_error('NOT ALLOWED', 403);
            }
            if ($a === 'close' && $t['Status1'] !== 'Resolved') {
                json_error('ONLY A RESOLVED TICKET IS CLOSED', 409);
            }
            if ($a === 'reopen' && !in_array($t['Status1'], ['Resolved', 'Closed'], true)) {
                json_error("TICKET IS {$t['Status1']}", 409);
            }
            $note = validate($in, ['Note1' => ['text', 1000, $a === 'reopen']])['Note1'] ?? null;
            db_tx(function () use ($t, $a, $note) {
                if ($note) {
                    ticket_note($t, 'Internal', strtoupper($a) . ': ' . $note, 0);
                }
                ticket_set($t, $a === 'close' ? ['Status1' => 'Closed'] : ['Status1' => 'Open', 'Resolved1' => null, 'FCR1' => 0]);
            });
            json_out(['message' => $a === 'close' ? 'CLOSED' : 'REOPENED']);

        case 'send_to_sales':
            require_perm('coo.support.manage');
            $t = ticket_get(req_id());
            if ($t['Type1'] !== 'Change Request') {
                json_error('ONLY A CHANGE REQUEST GOES TO SALES', 422);
            }
            if (task_open_exists('ISSUE', 'coo_tickets_tb1:' . $t['TKTid1'])) {
                json_error('ALREADY WITH SALES', 409);
            }
            $note = validate($in, ['Note1' => ['text', 2000, true]])['Note1'];
            $id = db_tx(function () use ($t, $note) {
                $id = task_create('ISSUE', 'cgo', 'coo_tickets_tb1:' . $t['TKTid1'], mb_substr("CHANGE ORDER NEEDED // {$t['No1']} {$t['Company1']}", 0, 200), null, 'CGO', add_business_days(date('Y-m-d'), 3), 1,
                    "Not free work: needs a written change order (new proposal + contract) before work begins.\n$note");
                ticket_note($t, 'Reply', 'Thank you: this is a change to the agreed scope. Our sales team will send a written change order (proposal + contract) before any work begins.', 1);
                ticket_set($t, ['Status1' => 'Waiting on Client', 'FirstResp1' => $t['FirstResp1'] ?: date('Y-m-d H:i:s')]);
                return $id;
            });
            json_out(['TSKid1' => $id, 'message' => 'SENT TO SALES // ISSUE TO THE CGO FOR A WRITTEN CHANGE ORDER']);

        case 'security':
            require_any(['coo.support.view', 'coo.support.manage']);
            $t = ticket_get(req_id());
            if (task_open_exists('SECURITY', 'coo_tickets_tb1:' . $t['TKTid1'])) {
                json_error('A SECURITY TASK IS ALREADY OPEN', 409);
            }
            $v = validate($in, ['What1' => ['text', 2000, true], 'Personal1' => ['enum', ['Yes', 'No', 'Unknown'], true]]);
            $id = db_tx(function () use ($t, $v) {
                $id = task_create('SECURITY', 'cto', 'coo_tickets_tb1:' . $t['TKTid1'], mb_substr("SECURITY // {$t['No1']} {$t['Company1']}: " . $v['What1'], 0, 200), null, 'CTO', date('Y-m-d H:i:s', time() + 3600), null,
                    json_encode(['what' => $v['What1'], 'personalData' => $v['Personal1'], 'reportedFrom' => 'coo', 'ticket' => $t['No1']], JSON_UNESCAPED_UNICODE));
                ticket_set($t, ['Priority1' => 'Urgent', 'Status1' => $t['Status1'] === 'New' ? 'Open' : $t['Status1']]);
                return $id;
            });
            json_out(['TSKid1' => $id, 'message' => 'CALL OR MESSAGE THE CTO NOW // DO NOT INVESTIGATE OR DELETE ANYTHING']);
    }
} catch (Throwable $e) {
    fail_server($e);
}
