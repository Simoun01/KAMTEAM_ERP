<?php
// COO Delivery Ops - 09b // INCIDENT NOTICES & CONTINUITY (COO = operations lead in KT-IT-005; co-owner of KT-IT-006 sec 4).
//  * CLIENT_NOTICE tasks from the CTO reach the Account Manager with a countdown: 24 h for personal-data exposure
//    (CEO-approved), 2 h for a client system down (then an update every 2 hours, each update a note), 1 business day
//    for an affected service. The notice follows the template; no guessing, no downplaying. Done records the send time.
//  * START CHECK-IN → creates a CHECKIN task for every employed person (due in 4 hours). Each answers in MY QUEUE:
//    safe / need help and backup internet yes / no. The live board shows reached %, who needs help, who has no backup.
declare(strict_types=1);
const APP_SYSTEM = 'coo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_coo.php';

$user = require_login();
const EVENTS = ['Typhoon', 'Flood', 'Earthquake', 'Power outage', 'Internet outage', 'Yearly drill', 'Other'];
const NOTICE_PARTS = ['what' => 'WHAT HAPPENED', 'when' => 'WHEN', 'affected' => 'WHAT WAS AFFECTED', 'done' => 'WHAT KAM HAS DONE', 'clientShould' => 'WHAT YOU SHOULD DO', 'contact' => 'CONTACT', 'unknown' => 'STILL UNKNOWN'];

function notice_get(int $id): array
{
    $t = db_one("SELECT t.*, s.Code1 AS Incident, s.CLIid1, c.Company1, c.AcctUid1, a.Unamefull1 AS AssignName FROM tasks_tb1 t
                   LEFT JOIN cto_security_tb1 s ON t.Ref1 = CONCAT('cto_security_tb1:', s.SECid1) LEFT JOIN cgo_clients_tb1 c ON c.CLIid1 = s.CLIid1
                   LEFT JOIN users_tb1 a ON a.Uid1 = t.AssignUid1 WHERE t.TSKid1 = ? AND t.Type1 = 'CLIENT_NOTICE' AND t.ToSys1 = 'coo'", [$id]) ?? json_error('NOTICE NOT FOUND', 404);
    if (!is_role('COO') && (int) $t['AssignUid1'] !== me_id() && !($t['AssignUid1'] === null && is_role('ACCTMGR'))) {
        json_error('NOTICE NOT FOUND', 404);
    }
    return $t;
}

/** Splits the CTO's notice text into the template parts (WHAT HAPPENED: ... lines). */
function notice_parts(?string $note): array
{
    $out = array_fill_keys(array_keys(NOTICE_PARTS), '');
    foreach (NOTICE_PARTS as $k => $label) {
        if (preg_match('/^' . preg_quote($label, '/') . ':\s*(.*)$/mi', (string) $note, $m)) {
            $out[$k] = trim($m[1]);
        }
    }
    if (!array_filter($out)) {
        $out['what'] = trim(preg_replace('/^NOTICE:\s*/i', '', (string) $note));
    }
    return $out;
}

try {
    $a = action(['notices', 'notice', 'checkins', 'mine', 'playbook'], ['notice_send', 'notice_update', 'checkin_start', 'checkin_answer', 'checkin_close']);
    $in = input();

    switch ($a) {
        case 'notices':
            require_perm('coo.notices.send');
            $w = is_role('COO') ? '1 = 1' : '(t.AssignUid1 = ? OR (t.AssignUid1 IS NULL AND t.AssignType1 = \'ACCTMGR\'))';
            $rows = db_all("SELECT t.TSKid1, t.Title1, t.Status1, t.Due1, t.Done1, t.TSKdate1, t.Ref1, s.Code1 AS Incident, c.Company1, a.Unamefull1 AS AssignName,
                                   (SELECT COUNT(*) FROM notes_tb1 n WHERE n.Ref1 = CONCAT('tasks_tb1:', t.TSKid1) AND n.Body1 LIKE 'UPDATE%') AS updates,
                                   (SELECT MAX(n.NOTdate1) FROM notes_tb1 n WHERE n.Ref1 = CONCAT('tasks_tb1:', t.TSKid1) AND n.Body1 LIKE 'UPDATE%') AS lastUpdate
                              FROM tasks_tb1 t LEFT JOIN cto_security_tb1 s ON t.Ref1 = CONCAT('cto_security_tb1:', s.SECid1) LEFT JOIN cgo_clients_tb1 c ON c.CLIid1 = s.CLIid1
                              LEFT JOIN users_tb1 a ON a.Uid1 = t.AssignUid1
                             WHERE t.Type1 = 'CLIENT_NOTICE' AND t.ToSys1 = 'coo' AND $w AND (t.Status1 = 'Open' OR t.Done1 >= DATE_SUB(NOW(), INTERVAL 30 DAY))
                             ORDER BY t.Status1 = 'Open' DESC, t.Due1", is_role('COO') ? [] : [me_id()]);
            foreach ($rows as &$r) {
                $r['every2h'] = (bool) preg_match('/updates every 2 hours/i', (string) $r['Title1']);
                $r['nextUpdate'] = $r['every2h'] && $r['Status1'] === 'Done' ? date('Y-m-d H:i:s', strtotime((string) ($r['lastUpdate'] ?: $r['Done1'])) + 7200) : null;
            }
            unset($r);
            json_out($rows);

        case 'notice':
            require_perm('coo.notices.send');
            $t = notice_get(req_id());
            $t['parts'] = notice_parts($t['Note1']);
            $t['labels'] = NOTICE_PARTS;
            $t['updates'] = db_all("SELECT n.Body1, n.NOTdate1, u.Unamefull1 AS Author FROM notes_tb1 n JOIN users_tb1 u ON u.Uid1 = n.Uid1 WHERE n.Ref1 = ? ORDER BY n.NOTid1", ['tasks_tb1:' . $t['TSKid1']]);
            $t['ceo'] = task_latest('CEO_APPROVAL', (string) $t['Ref1']);
            json_out($t);

        case 'notice_send':
            require_perm('coo.notices.send');
            $t = notice_get(req_id());
            if ($t['Status1'] !== 'Open') {
                json_error('NOTICE ALREADY ' . strtoupper($t['Status1']), 409);
            }
            $ceo = task_latest('CEO_APPROVAL', (string) $t['Ref1']);
            if ($ceo && $ceo['Status1'] !== 'Approved') {
                json_error('PERSONAL-DATA NOTICE // WAITING ON THE CEO\'S APPROVAL OF THE WORDING (TSK-' . $ceo['TSKid1'] . ')', 409);
            }
            $rules = array_map(fn () => ['text', 1500, true], NOTICE_PARTS);
            $rules['contact'] = ['str', 200, true];
            $v = validate($in, $rules + ['Channel1' => ['enum', ['Email', 'Phone + Email', 'Portal + Email', 'Meeting'], true], 'Recipients1' => ['str', 300, true]]);
            foreach (['what', 'done'] as $k) {
                if (preg_match('/\b(probably|maybe|might have|nothing serious|minor issue|no big deal|we think)\b/i', $v[$k])) {
                    json_error(strtoupper(NOTICE_PARTS[$k]) . ': STATE FACTS // NO GUESSING, NO DOWNPLAYING (PUT WHAT IS NOT KNOWN UNDER STILL UNKNOWN)', 422);
                }
            }
            $text = implode("\n", array_map(fn ($k, $l) => "$l: " . $v[$k], array_keys(NOTICE_PARTS), NOTICE_PARTS));
            $sent = date('Y-m-d H:i:s T P');
            task_set_status((int) $t['TSKid1'], 'Done', "SENT $sent via {$v['Channel1']} to " . mask_personal($v['Recipients1']) . "\n---\n" . $text);
            json_out(['message' => 'NOTICE SENT // SEND TIME RECORDED' . (preg_match('/updates every 2 hours/i', (string) $t['Title1']) ? '. NEXT UPDATE DUE IN 2 HOURS' : '')]);

        case 'notice_update':
            require_perm('coo.notices.send');
            $t = notice_get(req_id());
            $body = validate($in, ['Body1' => ['text', 2000, true]])['Body1'];
            $row = ['Uid1' => me_id(), 'Ref1' => 'tasks_tb1:' . $t['TSKid1'], 'Type1' => 'Timeline', 'Body1' => 'UPDATE ' . date('Y-m-d H:i T') . ': ' . $body, 'Due1' => null, 'Visible1' => 0];
            audit('CREATE', 'notes_tb1:' . db_insert('notes_tb1', $row), null, $row);
            json_out(['message' => 'UPDATE RECORDED // NEXT ONE IN 2 HOURS WHILE THE SYSTEM IS DOWN']);

        case 'checkins':
            require_any(['coo.continuity.manage', 'coo.continuity.checkin']);
            $events = db_all("SELECT Ref1, Title1, MIN(TSKdate1) AS started, MAX(Due1) AS due, COUNT(*) AS total, SUM(Status1 = 'Done') AS answered, SUM(Status1 = 'Open') AS open
                                FROM tasks_tb1 WHERE Type1 = 'CHECKIN' GROUP BY Ref1, Title1 ORDER BY started DESC LIMIT 12");
            if (!can('coo.continuity.manage')) {
                json_out(['events' => array_map(fn ($e) => array_intersect_key($e, array_flip(['Title1', 'started', 'due', 'total', 'answered', 'open'])), $events)]);
            }
            foreach ($events as &$e) {
                $rows = db_all("SELECT t.TSKid1, t.Status1, t.Note1, t.Done1, u.Unamefull1, e.Division1, e.Title1 AS Position FROM tasks_tb1 t JOIN users_tb1 u ON u.Uid1 = t.AssignUid1
                                  LEFT JOIN chro_employees_tb1 e ON e.AccountUid1 = t.AssignUid1 WHERE t.Type1 = 'CHECKIN' AND t.Ref1 = ? AND t.Title1 = ? ORDER BY u.Unamefull1", [$e['Ref1'], $e['Title1']]);
                $e['needHelp'] = [];
                $e['noBackup'] = [];
                $e['unreached'] = [];
                foreach ($rows as $r) {
                    $ans = json_decode((string) $r['Note1'], true);
                    if ($r['Status1'] === 'Done' && is_array($ans)) {
                        if (($ans['safe'] ?? '') === 'need help') {
                            $e['needHelp'][] = ['name' => $r['Unamefull1'], 'division' => $r['Division1'], 'note' => $ans['note'] ?? null, 'at' => $r['Done1']];
                        }
                        if (($ans['backupInternet'] ?? '') === 'no') {
                            $e['noBackup'][] = ['name' => $r['Unamefull1'], 'division' => $r['Division1']];
                        }
                    } elseif ($r['Status1'] !== 'Done') {
                        $e['unreached'][] = ['name' => $r['Unamefull1'], 'division' => $r['Division1'], 'status' => $r['Status1']];
                    }
                }
                $e['reachedPct'] = (int) $e['total'] ? round((int) $e['answered'] * 100 / (int) $e['total'], 1) : 0;
            }
            unset($e);
            json_out(['events' => $events, 'playbook' => setting_json('coo.playbook', [])]);

        case 'mine':
            require_perm('coo.continuity.checkin');
            json_out(db_all("SELECT TSKid1, Title1, Due1, TSKdate1 FROM tasks_tb1 WHERE Type1 = 'CHECKIN' AND AssignUid1 = ? AND Status1 = 'Open' ORDER BY TSKid1 DESC", [me_id()]));

        case 'playbook':
            require_any(['coo.continuity.manage', 'coo.continuity.checkin', 'coo.projects.manage']);
            json_out(setting_json('coo.playbook', []));

        case 'checkin_start':
            require_perm('coo.continuity.manage');
            $v = validate($in, ['Event1' => ['enum', EVENTS, true], 'Note1' => ['text', 500, false]]);
            if (db_val("SELECT 1 FROM tasks_tb1 WHERE Type1 = 'CHECKIN' AND Status1 = 'Open' LIMIT 1")) {
                json_error('A CHECK-IN IS STILL OPEN // CLOSE IT BEFORE STARTING ANOTHER', 409);
            }
            $title = mb_substr('CONTINUITY CHECK-IN // ' . strtoupper($v['Event1']) . ' ' . date('Y-m-d H:i'), 0, 200);
            $people = db_all("SELECT e.AccountUid1 FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 WHERE e.Status1 IN ('Active','Onboarding','Offboarding') AND u.Ustats1 = 'Active'");
            $due = date('Y-m-d H:i:s', time() + 4 * 3600);
            $n = db_tx(function () use ($people, $title, $due, $v) {
                foreach ($people as $p) {
                    task_create('CHECKIN', 'coo', 'period:' . date('Y-m'), $title, (int) $p['AccountUid1'], null, $due);
                }
                // the event note lives on the period, so each person's answer stays clean JSON in its task
                $row = ['Uid1' => me_id(), 'Ref1' => 'period:' . date('Y-m'), 'Type1' => 'Timeline', 'Body1' => $title . (!empty($v['Note1']) ? ' // ' . $v['Note1'] : ''), 'Due1' => null, 'Visible1' => 0];
                audit('CREATE', 'notes_tb1:' . db_insert('notes_tb1', $row), null, $row);
                return count($people);
            });
            json_out(['message' => "CHECK-IN STARTED // $n PEOPLE ASKED: SAFE OR NEED HELP, BACKUP INTERNET YES OR NO (DUE IN 4 HOURS)"]);

        case 'checkin_answer':
            require_perm('coo.continuity.checkin');
            $t = task_get(req_id());
            if (!$t || $t['Type1'] !== 'CHECKIN' || (int) $t['AssignUid1'] !== me_id()) {
                json_error('CHECK-IN NOT FOUND', 404);
            }
            if ($t['Status1'] !== 'Open') {
                json_error('ALREADY ANSWERED', 409);
            }
            $v = validate($in, ['safe' => ['enum', ['safe', 'need help'], true], 'backupInternet' => ['enum', ['yes', 'no'], true], 'note' => ['text', 500, false]]);
            task_set_status((int) $t['TSKid1'], 'Done', json_encode(['safe' => $v['safe'], 'backupInternet' => $v['backupInternet'], 'note' => $v['note'] ?? null, 'answered' => date('Y-m-d H:i:s')], JSON_UNESCAPED_UNICODE));
            json_out(['message' => $v['safe'] === 'need help' ? 'ANSWER SENT // THE COO TEAM WILL CONTACT YOU NOW' : 'THANK YOU // ANSWER RECORDED']);

        case 'checkin_close':
            require_perm('coo.continuity.manage');
            $v = validate($in, ['Title1' => ['str', 200, true]]);
            $open = db_all("SELECT TSKid1 FROM tasks_tb1 WHERE Type1 = 'CHECKIN' AND Status1 = 'Open' AND Title1 = ?", [$v['Title1']]);
            if (!$open) {
                json_error('NOTHING OPEN FOR THIS CHECK-IN', 409);
            }
            db_tx(function () use ($open) {
                foreach ($open as $o) {
                    task_set_status((int) $o['TSKid1'], 'Cancelled', 'Not reached before the check-in was closed // follow up by phone');
                }
            });
            json_out(['message' => count($open) . ' UNANSWERED // FOLLOW UP BY PHONE']);
    }
} catch (Throwable $e) {
    fail_server($e);
}
