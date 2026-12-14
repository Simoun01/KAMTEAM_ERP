<?php
// Client Portal - 06 // HEALTH CENTER (module id: support): the client's tickets (Support, Complaint, Change Request), the visible reply thread,
// new requests and replies with reference pictures (picture: one PNG/JPG per call), and the CSAT rating (1-5) once a ticket is resolved. Internal notes never appear here.
// A change request is answered with a written change order (new proposal + contract) before any work begins.
declare(strict_types=1);
const APP_SYSTEM = 'portal';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_portal.php';

function client_ticket(int $id): array
{
    return db_one("SELECT t.TKTid1, t.No1, t.Subject1, t.Type1, t.Priority1, t.Channel1, t.Status1, t.TKTdate1, t.FirstResp1, t.Resolved1, t.Csat1, t.PRJid1, p.Code1 AS Project
                     FROM coo_tickets_tb1 t LEFT JOIN coo_projects_tb1 p ON p.PRJid1 = t.PRJid1 WHERE t.TKTid1 = ? AND t.CLIid1 = ?", [$id, cli_id()]) ?? json_error('NOT FOUND', 404);
}

try {
    $a = action(['list', 'get'], ['create', 'reply', 'picture', 'csat']);
    $in = input();
    portal_client();
    switch ($a) {
        case 'list':
            json_out(db_all("SELECT t.TKTid1, t.No1, t.Subject1, t.Type1, t.Priority1, t.Status1, t.TKTdate1, t.Resolved1, t.Csat1, p.Code1 AS Project FROM coo_tickets_tb1 t LEFT JOIN coo_projects_tb1 p ON p.PRJid1 = t.PRJid1
                               WHERE t.CLIid1 = ? ORDER BY FIELD(t.Status1, 'Waiting on Client','New','Open','Resolved','Closed'), t.TKTdate1 DESC LIMIT 200", [cli_id()]));

        case 'get':
            $t = client_ticket(req_id());
            $t['thread'] = visible_notes('coo_tickets_tb1:' . $t['TKTid1']);
            $t['files'] = visible_files('coo_tickets_tb1:' . $t['TKTid1']);
            $t['canRate'] = in_array($t['Status1'], ['Resolved', 'Closed'], true) && $t['Csat1'] === null;
            json_out($t);

        case 'create':
            $v = validate($in, ['Subject1' => ['text', 200, true], 'Type1' => ['enum', TKT_TYPES_PORTAL, true], 'Priority1' => ['enum', ['Urgent', 'High', 'Normal', 'Low'], true], 'PRJid1' => ['int', 1, null, false], 'Body1' => ['text', 4000, true]]);
            if (!empty($v['PRJid1']) && !in_array((int) $v['PRJid1'], client_projects(), true)) {
                json_error('NOT FOUND', 404);
            }
            $pm = !empty($v['PRJid1']) ? db_val('SELECT PmUid1 FROM coo_projects_tb1 WHERE PRJid1 = ?', [$v['PRJid1']]) : null;
            $id = db_tx(function () use ($v, $pm) {
                $n = (int) db_val("SELECT COALESCE(MAX(CAST(SUBSTRING(No1, 5) AS UNSIGNED)), 999) FROM coo_tickets_tb1 WHERE No1 LIKE 'TKT-%' FOR UPDATE");
                $row = ['Uid1' => me_id(), 'CLIid1' => cli_id(), 'PRJid1' => $v['PRJid1'] ?? null, 'No1' => sprintf('TKT-%05d', $n + 1), 'Subject1' => $v['Subject1'], 'Type1' => $v['Type1'],
                    'Priority1' => $v['Priority1'], 'Channel1' => 'Portal', 'AssignUid1' => $pm ? (int) $pm : null, 'Status1' => 'New'];
                $id = db_insert('coo_tickets_tb1', $row);
                audit('CREATE', "coo_tickets_tb1:$id", null, $row);
                portal_note("coo_tickets_tb1:$id", 'Comment', $v['Body1']);
                return $id;
            });
            json_out(['TKTid1' => $id, 'message' => $v['Type1'] === 'Change Request' ? 'REQUEST RECEIVED // A CHANGE TO THE AGREED SCOPE NEEDS A WRITTEN CHANGE ORDER BEFORE WORK BEGINS' : 'REQUEST RECEIVED // WE WILL REPLY HERE']);

        case 'reply':
            $t = client_ticket(req_id());
            if ($t['Status1'] === 'Closed') {
                json_error('THIS TICKET IS CLOSED // OPEN A NEW REQUEST', 409);
            }
            $body = validate($in, ['Body1' => ['text', 4000, true]])['Body1'];
            db_tx(function () use ($t, $body) {
                portal_note('coo_tickets_tb1:' . $t['TKTid1'], 'Reply', $body);
                if (in_array($t['Status1'], ['Waiting on Client', 'Resolved'], true)) {
                    $to = 'Open';
                    db_update('coo_tickets_tb1', 'TKTid1', (int) $t['TKTid1'], ['Status1' => $to] + ($t['Status1'] === 'Resolved' ? ['Resolved1' => null, 'FCR1' => 0] : []));
                    audit('STATUS', 'coo_tickets_tb1:' . $t['TKTid1'], ['Status1' => $t['Status1']], ['Status1' => $to, 'by' => 'client reply']);
                }
            });
            json_out(['message' => 'REPLY SENT']);

        case 'picture':
            $t = client_ticket(req_id());
            if ($t['Status1'] === 'Closed') {
                json_error('THIS TICKET IS CLOSED // OPEN A NEW REQUEST', 409);
            }
            json_out(['FILid1' => client_picture('coo_tickets_tb1:' . $t['TKTid1'])]);

        case 'csat':
            $t = client_ticket(req_id());
            if (!in_array($t['Status1'], ['Resolved', 'Closed'], true)) {
                json_error('RATE THE SUPPORT ONCE THE TICKET IS RESOLVED', 409);
            }
            if ($t['Csat1'] !== null) {
                json_error('ALREADY RATED // THANK YOU', 409);
            }
            $v = validate($in, ['Csat1' => ['int', 1, 5, true], 'Body1' => ['text', 1000, false]]);
            db_tx(function () use ($t, $v) {
                db_update('coo_tickets_tb1', 'TKTid1', (int) $t['TKTid1'], ['Csat1' => $v['Csat1']]);
                audit('CSAT', 'coo_tickets_tb1:' . $t['TKTid1'], null, ['Csat1' => $v['Csat1']]);
                if (!empty($v['Body1'])) {
                    portal_note('coo_tickets_tb1:' . $t['TKTid1'], 'Comment', 'FEEDBACK: ' . $v['Body1']);
                }
            });
            json_out(['message' => 'THANK YOU FOR THE RATING']);
    }
} catch (Throwable $e) {
    fail_server($e);
}
