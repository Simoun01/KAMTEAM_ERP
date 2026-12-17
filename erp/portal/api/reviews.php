<?php
// Client Portal - 02 // REVIEWS (KT-ONB-009 Client Acceptance). Tasks the Account Manager sent for acceptance, with the
// visible evidence. ACCEPT → completes the task (verified); REQUEST CHANGES → (comment required) returns it to the team.
// picture: one reference picture (PNG/JPG) per call, sent just before REQUEST CHANGES while the item waits for the client.
// progress (in list): the client's open tasks, also those QA has not checked yet, so the client sees the work moving.
// Read only: who does it, where it stands, the product (draft link + files staff made visible) and the team's work report. Decisions stay on QA-passed items.
declare(strict_types=1);
const APP_SYSTEM = 'portal';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_portal.php';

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
            client_viewed('coo_deliverables_tb1:' . $d['DLVid1'], 'opened');
            $d['awaiting'] = awaiting((int) $d['DLVid1']);
            $d['files'] = visible_files('coo_deliverables_tb1:' . $d['DLVid1']);
            $d['notes'] = visible_notes('coo_deliverables_tb1:' . $d['DLVid1']);
            $d['reports'] = work_reports((int) $d['DLVid1']);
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
