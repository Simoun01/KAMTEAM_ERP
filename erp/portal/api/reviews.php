<?php
// Client Portal - 02 // REVIEWS (KT-ONB-009 Client Acceptance). Tasks the Account Manager sent for acceptance, with the
// visible evidence. ACCEPT → completes the task (verified); REQUEST CHANGES → (comment required) returns it to the team.
// picture: one reference picture (PNG/JPG) per call, sent just before REQUEST CHANGES while the item waits for the client.
// progress (in list): the client's open tasks, also those QA has not checked yet, so the client sees the work moving.
// Read only: who does it, where it stands, a draft link and the files staff made visible. Decisions stay on QA-passed items.
declare(strict_types=1);
const APP_SYSTEM = 'portal';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_portal.php';

/** Waiting on this client: For Review, acceptance required, the latest QA round passed, and sent to the portal. */
function awaiting(int $dlvId): bool
{
    return (bool) db_val("SELECT 1 FROM coo_deliverables_tb1 d WHERE d.DLVid1 = ? AND d.Status1 = 'For Review' AND d.ClientReq1 = 1
                            AND (SELECT q.Result1 FROM coo_qa_tb1 q WHERE q.DLVid1 = d.DLVid1 ORDER BY q.Round1 DESC LIMIT 1) = 'Pass'
                            AND EXISTS (SELECT 1 FROM notes_tb1 n WHERE n.Ref1 = CONCAT('coo_deliverables_tb1:', d.DLVid1) AND n.Type1 = 'Review' AND n.Visible1 = 1 AND n.Body1 LIKE 'SENT FOR CLIENT ACCEPTANCE%')", [$dlvId]);
}

/** Open tasks of this client, newest activity first, without the ones waiting for the client's decision. */
function progress_rows(): array
{
    $rows = db_all("SELECT d.DLVid1, d.PRJid1, d.Title1, d.Workstream1, d.Version1, d.Status1, d.Due1, d.Submitted1, d.DLVdate1, d.ClientReq1, d.Url1, p.Code1 AS Project, u.Unamefull1 AS ByName,
                           (SELECT q.Result1 FROM coo_qa_tb1 q WHERE q.DLVid1 = d.DLVid1 ORDER BY q.Round1 DESC LIMIT 1) AS Qa
                      FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 JOIN users_tb1 u ON u.Uid1 = d.ProducerUid1
                     WHERE v.CLIid1 = ? AND p.Status1 <> 'Cancelled' AND d.Status1 IN ('In Progress','For Review','Blocked','On Hold')
                     ORDER BY COALESCE(d.Submitted1, d.DLVdate1) DESC, d.DLVid1 DESC LIMIT 60", [cli_id()]);
    $files = [];
    if ($rows) {
        foreach (db_all("SELECT f.FILid1, f.Ref1, f.Name1, f.Url1 FROM files_tb1 f JOIN users_tb1 u ON u.Uid1 = f.Uid1
                           WHERE f.Visible1 = 1 AND f.Class1 <> 'Restricted' AND u.Utype1 <> 'CLIENT' AND f.Ref1 IN (" . implode(',', array_fill(0, count($rows), '?')) . ') ORDER BY f.FILid1',
            array_map(fn ($r) => "coo_deliverables_tb1:{$r['DLVid1']}", $rows)) as $f) {
            $files[(int) explode(':', $f['Ref1'])[1]][] = $f;
        }
    }
    $out = [];
    foreach ($rows as $r) {
        if (awaiting((int) $r['DLVid1'])) {
            continue; // already in WAITING FOR YOUR DECISION
        }
        $qa = $r['Qa'];
        $r['stage'] = match (true) {
            $r['Status1'] === 'In Progress' => $qa === 'Fail' || $qa === 'Hold' ? 'BEING FIXED AFTER THE QA CHECK' : 'IN PROGRESS',
            $r['Status1'] === 'Blocked' => 'PAUSED // WAITING ON SOMETHING',
            $r['Status1'] === 'On Hold' => 'ON HOLD',
            $qa === 'Pass' => (int) $r['ClientReq1'] ? 'PASSED QA // COMING TO YOU FOR REVIEW SOON' : 'PASSED QA // BEING FINISHED',
            $qa === 'Fail' || $qa === 'Hold' => 'QA FOUND THINGS TO FIX',
            default => 'DONE BY THE TEAM // QA IS CHECKING IT',
        };
        $parts = preg_split('/\s+/', trim((string) $r['ByName']));
        $r['By'] = $parts[0] . (count($parts) > 1 ? ' ' . mb_substr(end($parts), 0, 1) . '.' : ''); // first name + initial
        $r['updated'] = $r['Submitted1'] ?? $r['DLVdate1'];
        $own = $files[(int) $r['DLVid1']] ?? [];
        $link = $r['Url1'] && !in_array($r['Url1'], array_column($own, 'Url1'), true) ? [['url' => $r['Url1'], 'name' => 'Draft']] : [];
        $r['assets'] = [...$link, ...array_map(fn ($f) => ['FILid1' => (int) $f['FILid1'], 'name' => $f['Name1'], 'isLink' => $f['Url1'] !== null], $own)];
        unset($r['ByName'], $r['Url1'], $r['Qa'], $r['Submitted1'], $r['DLVdate1'], $r['ClientReq1']);
        $out[] = $r;
    }
    return $out;
}

try {
    $a = action(['list', 'get'], ['decide', 'picture']);
    $in = input();
    portal_client();
    switch ($a) {
        case 'list':
            $rows = db_all("SELECT d.DLVid1, d.Title1, d.Workstream1, d.Version1, d.Status1, d.ClientDecision1, d.ClientComment1, d.Completed1, p.Code1 AS Project, p.Package1
                              FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1
                             WHERE v.CLIid1 = ? AND d.ClientReq1 = 1 AND (d.Status1 = 'For Review' OR d.ClientDecision1 IS NOT NULL) ORDER BY d.DLVid1 DESC LIMIT 200", [cli_id()]);
            $out = ['waiting' => [], 'decided' => []];
            foreach ($rows as $r) {
                if (awaiting((int) $r['DLVid1'])) {
                    $out['waiting'][] = $r;
                } elseif ($r['ClientDecision1']) {
                    $out['decided'][] = $r;
                }
            }
            $out['progress'] = progress_rows();
            json_out($out);

        case 'get':
            $d = client_task(req_id());
            $d['awaiting'] = awaiting((int) $d['DLVid1']);
            $d['files'] = visible_files('coo_deliverables_tb1:' . $d['DLVid1']);
            $d['notes'] = visible_notes('coo_deliverables_tb1:' . $d['DLVid1']);
            json_out($d);

        case 'picture':
            $d = client_task(req_id());
            if (!awaiting((int) $d['DLVid1'])) {
                json_error('THIS ITEM IS NOT WAITING FOR YOUR DECISION', 409);
            }
            json_out(['FILid1' => client_picture('coo_deliverables_tb1:' . $d['DLVid1'])]);

        case 'decide':
            $d = client_task(req_id());
            if (!awaiting((int) $d['DLVid1'])) {
                json_error('THIS ITEM IS NOT WAITING FOR YOUR DECISION', 409);
            }
            if (db_val("SELECT 1 FROM coo_defects_tb1 f JOIN coo_qa_tb1 q ON q.QAid1 = f.QAid1 WHERE q.DLVid1 = ? AND f.Security1 = 1 AND f.Status1 IN ('Open','Fixed','Reopened') LIMIT 1", [$d['DLVid1']])) {
                json_error('THIS ITEM IS UNDER A SECURITY REVIEW // YOUR ACCOUNT MANAGER WILL CONTACT YOU', 409);
            }
            $v = validate($in, ['decision' => ['enum', ['Accepted', 'Changes Requested'], true], 'Comment1' => ['text', 2000, false]]);
            $comment = trim((string) ($v['Comment1'] ?? ''));
            if ($v['decision'] === 'Changes Requested' && $comment === '') {
                json_error('TELL US WHAT TO CHANGE (A COMMENT IS REQUIRED)', 422);
            }
            db_tx(function () use ($d, $v, $comment) {
                $upd = $v['decision'] === 'Accepted'
                    ? ['ClientDecision1' => 'Accepted', 'ClientComment1' => $comment ?: null, 'Status1' => 'Completed', 'Completed1' => date('Y-m-d H:i:s')]
                    : ['ClientDecision1' => 'Changes Requested', 'ClientComment1' => $comment, 'Status1' => 'In Progress'];
                db_update('coo_deliverables_tb1', 'DLVid1', (int) $d['DLVid1'], $upd);
                audit($v['decision'] === 'Accepted' ? 'CLIENT_ACCEPT' : 'CLIENT_CHANGES', 'coo_deliverables_tb1:' . $d['DLVid1'], ['Status1' => 'For Review'], $upd);
                portal_note('coo_deliverables_tb1:' . $d['DLVid1'], 'Review', 'CLIENT ' . strtoupper($v['decision']) . ($comment ? ': ' . $comment : ''));
            });
            json_out(['message' => $v['decision'] === 'Accepted' ? 'ACCEPTED // THANK YOU' : 'CHANGES REQUESTED // THE TEAM WILL UPDATE IT']);
    }
} catch (Throwable $e) {
    fail_server($e);
}
