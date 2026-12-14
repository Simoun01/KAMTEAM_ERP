<?php
// CTO System Control - 10 // TECHNICAL SCOPE & EXCEPTIONS: SCOPE tasks (CGO proposals, COO P05/P06 tech gates)
// and technical QA_EXCEPTION tasks addressed to the CTO system. Decision = Approved / Rejected with a note.
declare(strict_types=1);
const APP_SYSTEM = 'cto';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cto.php';

$user = require_login();

try {
    $a = action(['list', 'get'], ['decide']);
    $in = input();
    require_perm('cto.scope.review');

    switch ($a) {
        case 'list':
            $p = list_paging(['due' => 't.Due1', 'type' => 't.Type1', 'created' => 't.TSKdate1', 'status' => 't.Status1'], 't.Status1 = \'Open\' DESC, t.Due1');
            $w = ["t.ToSys1 = 'cto'", "t.Type1 IN ('SCOPE','QA_EXCEPTION')"];
            $pr = [];
            if (($s = (string) q('status', 'Open')) !== '' && $s !== 'all') {
                $w[] = 't.Status1 = ?';
                $pr[] = $s;
            }
            if (($t = (string) q('type', '')) !== '') {
                $w[] = 't.Type1 = ?';
                $pr[] = $t;
            }
            if (($qq = trim((string) q('q', ''))) !== '') {
                $w[] = 't.Title1 LIKE ?';
                $pr[] = "%$qq%";
            }
            $res = paged("t.*, r.Unamefull1 AS RaisedBy, d.Unamefull1 AS DoneBy, IF(t.Status1 = 'Open' AND t.Due1 < NOW(), 1, 0) AS late",
                'FROM tasks_tb1 t LEFT JOIN users_tb1 r ON r.Uid1 = t.Uid1 LEFT JOIN users_tb1 d ON d.Uid1 = t.DoneUid1 WHERE ' . implode(' AND ', $w), $pr, $p);
            json_out($res);

        case 'get':
            $t = db_one("SELECT t.*, r.Unamefull1 AS RaisedBy FROM tasks_tb1 t LEFT JOIN users_tb1 r ON r.Uid1 = t.Uid1 WHERE t.TSKid1 = ? AND t.ToSys1 = 'cto' AND t.Type1 IN ('SCOPE','QA_EXCEPTION')", [req_id()])
                ?? json_error('NOT FOUND', 404);
            [$table, $id] = array_pad(explode(':', (string) $t['Ref1'], 2), 2, null);
            $ctx = null;
            if ($table === 'cgo_proposals_tb1') {
                // feasibility context: client, package, regulated flag (PIA need), AI limit
                $ctx = db_one("SELECT p.PROid1, p.Title1, p.Version1, p.Summary1, p.Status1, d.Title1 AS Deal, d.Type1 AS DealType, c.CLIid1, c.Company1, c.Industry1, c.Regulated1, c.AiLimit1,
                                      (SELECT COUNT(*) FROM files_tb1 f WHERE f.Ref1 = CONCAT('cgo_clients_tb1:', c.CLIid1) AND f.Kind1 = 'PIA') AS Pia
                                 FROM cgo_proposals_tb1 p JOIN cgo_deals_tb1 d ON d.DEALid1 = p.DEALid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE p.PROid1 = ?", [(int) $id]);
                if ($ctx) {
                    $ctx['piaNeeded'] = (int) $ctx['Regulated1'] === 1 && (int) $ctx['Pia'] === 0 ? 1 : 0;
                }
            } elseif ($table === 'coo_deliverables_tb1') {
                $ctx = db_one('SELECT d.DLVid1, d.Title1, d.Workstream1, d.Status1, d.PRJid1, p.Code1 AS Project, p.Package1 FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 WHERE d.DLVid1 = ?', [(int) $id]);
            }
            $t['context'] = $ctx;
            $t['notes'] = db_all("SELECT n.NOTid1, n.Body1, n.Type1, n.NOTdate1, u.Unamefull1 FROM notes_tb1 n LEFT JOIN users_tb1 u ON u.Uid1 = n.Uid1 WHERE n.Ref1 = ? ORDER BY n.NOTid1 DESC LIMIT 20", ['tasks_tb1:' . $t['TSKid1']]);
            json_out($t);

        case 'decide':
            $t = db_one("SELECT * FROM tasks_tb1 WHERE TSKid1 = ? AND ToSys1 = 'cto' AND Type1 IN ('SCOPE','QA_EXCEPTION')", [req_id()]) ?? json_error('NOT FOUND', 404);
            if ((int) $t['Uid1'] === me_id() && !one_person_task($t)) {
                json_error('YOU RAISED THIS REQUEST // ANOTHER REVIEWER MUST DECIDE', 403);
            }
            $v = validate($in, ['decision' => ['enum', ['Approved', 'Rejected'], true], 'Note1' => ['text', 2000, true]]);
            $done = task_set_status((int) $t['TSKid1'], $v['decision'], same_person_note($t, strtoupper($v['decision']) . ' (CTO): ' . $v['Note1']));
            json_out(['TSKid1' => (int) $t['TSKid1'], 'Status1' => $done['Status1']]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
