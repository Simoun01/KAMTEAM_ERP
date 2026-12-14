<?php
// CHRO People Desk - 04 // RECRUITMENT: requisitions (the CHRO approves), candidate kanban, assessment,
// offers on the candidate, and CREATE EMPLOYEE -> one transaction (Pending user + employee Pre-boarding
// + candidate.EMPid1 + requisition Filled + onboarding checklist + ACCESS_GRANT).
// Unsuccessful applications are kept 1 year after the hiring decision, then disposed of by the DPO
// (CTO system, KT-IT-004 §4). Hiring is based on qualifications and conduct, never religious participation.
declare(strict_types=1);
const APP_SYSTEM = 'chro';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_chro.php';

$user = require_login();

const REQ_STATUSES = ['Draft', 'Open', 'On Hold', 'Filled', 'Cancelled'];
/** Pipeline moves a recruiter makes by hand (Offer via offer_send, Hired via create_employee). */
const STAGE_MOVES = [
    'Applied' => ['Screen', 'Rejected', 'Withdrew'],
    'Screen' => ['Skills Test', 'Interview', 'Rejected', 'Withdrew'],
    'Skills Test' => ['Interview', 'Rejected', 'Withdrew'],
    'Interview' => ['Rejected', 'Withdrew'],
    'Offer' => ['Rejected', 'Withdrew'],
];

function req_get(int $id): array
{
    $r = db_one('SELECT r.*, a.Unamefull1 AS ApproverName, c.Unamefull1 AS CreatorName FROM chro_requisitions_tb1 r LEFT JOIN users_tb1 a ON a.Uid1 = r.ApproveUid1 JOIN users_tb1 c ON c.Uid1 = r.Uid1 WHERE r.REQid1 = ?', [$id]);
    if (!$r) {
        json_error('REQUISITION NOT FOUND', 404);
    }
    return $r;
}

function cand_get(int $id): array
{
    $c = db_one('SELECT c.*, r.Title1 AS ReqTitle, r.Division1, r.Status1 AS ReqStatus FROM chro_candidates_tb1 c JOIN chro_requisitions_tb1 r ON r.REQid1 = c.REQid1 WHERE c.CANid1 = ?', [$id]);
    if (!$c) {
        json_error('CANDIDATE NOT FOUND', 404);
    }
    return $c;
}

function require_recruiter(): void
{
    require_any(['chro.hiring.manage', 'chro.hiring.approve']);
}

function with_retention(array $c): array
{
    $c['disposeAfter'] = in_array($c['Stage1'], ['Rejected', 'Withdrew'], true) && $c['StageOn1'] ? date('Y-m-d', strtotime($c['StageOn1'] . ' +1 year')) : null;
    return $c;
}

try {
    $a = action(
        ['reqs', 'req', 'candidates', 'candidate', 'notice'],
        ['req_create', 'req_update', 'req_approve', 'req_status', 'cand_create', 'cand_update', 'cand_stage', 'offer_send', 'offer_decide', 'create_employee']
    );
    $in = input();

    switch ($a) {
        case 'notice':
            require_perm('chro.hiring.view');
            json_out(['text' => PRIVACY_NOTICE]);

        case 'reqs':
            require_perm('chro.hiring.view');
            $p = list_paging(['opened' => 'r.Opened1', 'title' => 'r.Title1', 'status' => 'r.Status1', 'target' => 'r.TargetStart1'], "FIELD(r.Status1,'Draft','Open','On Hold','Filled','Cancelled'), r.REQid1 DESC");
            $where = ['1 = 1'];
            $params = [];
            $st = (string) q('Status1', 'active');
            if ($st === 'active') {
                $where[] = "r.Status1 IN ('Draft','Open','On Hold')";
            } elseif (in_array($st, REQ_STATUSES, true)) {
                $where[] = 'r.Status1 = ?';
                $params[] = $st;
            }
            if (in_array(q('Division1'), DIVISIONS, true)) {
                $where[] = 'r.Division1 = ?';
                $params[] = q('Division1');
            }
            if (($s = trim((string) q('q', ''))) !== '') {
                $where[] = 'r.Title1 LIKE ?';
                $params[] = "%$s%";
            }
            json_out(paged("r.*, a.Unamefull1 AS ApproverName,
                (SELECT COUNT(*) FROM chro_candidates_tb1 c WHERE c.REQid1 = r.REQid1) AS candidates,
                (SELECT COUNT(*) FROM chro_candidates_tb1 c WHERE c.REQid1 = r.REQid1 AND c.Stage1 NOT IN ('Rejected','Withdrew','Hired')) AS active,
                DATEDIFF(COALESCE(r.Filled1, CURDATE()), r.Opened1) AS daysOpen",
                'FROM chro_requisitions_tb1 r LEFT JOIN users_tb1 a ON a.Uid1 = r.ApproveUid1 WHERE ' . implode(' AND ', $where), $params, $p));

        case 'req':
            require_perm('chro.hiring.view');
            $r = req_get(req_id());
            $r['BackfillName'] = $r['BackfillEMPid1'] ? db_val('SELECT CONCAT(e.Code1, " ", u.Unamefull1) FROM chro_employees_tb1 e JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 WHERE e.EMPid1 = ?', [$r['BackfillEMPid1']]) : null;
            $r['candidates'] = array_map('with_retention', db_all('SELECT * FROM chro_candidates_tb1 WHERE REQid1 = ? ORDER BY FIELD(Stage1,' . "'" . implode("','", CAND_STAGES) . "'" . '), Rating1 DESC, CANid1', [$r['REQid1']]));
            json_out($r);

        case 'candidates':
            require_perm('chro.hiring.view');
            $p = list_paging(['name' => 'c.Name1', 'stage' => 'c.Stage1', 'rating' => 'c.Rating1', 'applied' => 'c.CANdate1'], 'c.CANid1 DESC');
            $where = ['1 = 1'];
            $params = [];
            if ($rid = q_int('REQid1')) {
                $where[] = 'c.REQid1 = ?';
                $params[] = $rid;
            }
            if (in_array(q('Stage1'), CAND_STAGES, true)) {
                $where[] = 'c.Stage1 = ?';
                $params[] = q('Stage1');
            } elseif (q('Stage1') === 'active') {
                $where[] = "c.Stage1 NOT IN ('Rejected','Withdrew','Hired')";
            } elseif (q('Stage1') === 'retention') {
                // unsuccessful applications past their 1-year retention (the DPO disposes of them in the CTO system)
                $where[] = "c.Stage1 IN ('Rejected','Withdrew') AND c.StageOn1 < DATE_SUB(CURDATE(), INTERVAL 1 YEAR)";
            }
            if (($s = trim((string) q('q', ''))) !== '') {
                $where[] = '(c.Name1 LIKE ? OR c.Email1 LIKE ?)';
                array_push($params, "%$s%", "%$s%");
            }
            $res = paged('c.*, r.Title1 AS ReqTitle, r.Division1, r.Status1 AS ReqStatus', 'FROM chro_candidates_tb1 c JOIN chro_requisitions_tb1 r ON r.REQid1 = c.REQid1 WHERE ' . implode(' AND ', $where), $params, $p);
            $res['rows'] = array_map('with_retention', $res['rows']);
            json_out($res);

        case 'candidate':
            require_perm('chro.hiring.view');
            json_out(with_retention(cand_get(req_id())));

        case 'req_create':
            require_recruiter();
            $v = validate($in, [
                'Title1' => ['str', 100, true], 'Division1' => ['enum', DIVISIONS, true], 'Reason1' => ['enum', ['New', 'Backfill'], true],
                'BackfillEMPid1' => ['int', 1, null, false], 'TargetStart1' => ['date', false], 'ref' => ['str', 60, false],
            ]);
            if ($v['Reason1'] === 'Backfill' && empty($v['BackfillEMPid1'])) {
                json_error('A BACKFILL NAMES THE EMPLOYEE BEING REPLACED', 422);
            }
            $row = ['Uid1' => me_id(), 'Title1' => $v['Title1'], 'Division1' => $v['Division1'], 'Reason1' => $v['Reason1'],
                'BackfillEMPid1' => $v['Reason1'] === 'Backfill' ? $v['BackfillEMPid1'] : null, 'TargetStart1' => $v['TargetStart1'] ?? null, 'Status1' => 'Draft'];
            $id = db_insert('chro_requisitions_tb1', $row);
            audit('CREATE', "chro_requisitions_tb1:$id", null, $row);
            if (!empty($v['ref']) && valid_ref($v['ref'])) {
                // RECRUIT -> from a WORKFORCE request ("Staff available? No -> Recruitment")
                db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => "chro_requisitions_tb1:$id", 'Type1' => 'Comment', 'Body1' => 'Raised from ' . $v['ref'] . ': no available staff for the request.', 'Visible1' => 0]);
            }
            json_out(['REQid1' => $id]);

        case 'req_update':
            require_recruiter();
            $r = req_get(req_id());
            if (!in_array($r['Status1'], ['Draft', 'On Hold'], true)) {
                json_error('ONLY DRAFT OR ON HOLD REQUISITIONS CAN BE EDITED', 409);
            }
            $v = validate($in, ['Title1' => ['str', 100, true], 'Division1' => ['enum', DIVISIONS, true], 'TargetStart1' => ['date', false]], true);
            db_update('chro_requisitions_tb1', 'REQid1', (int) $r['REQid1'], $v);
            audit('UPDATE', 'chro_requisitions_tb1:' . $r['REQid1'], array_intersect_key($r, $v), $v);
            json_out(['saved' => true]);

        case 'req_approve':
            // Approval matrix: hiring requirement -> CHRO
            require_perm('chro.hiring.approve');
            $r = req_get(req_id());
            if ($r['Status1'] !== 'Draft') {
                json_error('ONLY DRAFT REQUISITIONS ARE APPROVED', 409);
            }
            if ((int) $r['Uid1'] === me_id()) {
                json_error('YOU RAISED THIS REQUISITION // ANOTHER APPROVER (CHRO OR CEO) OPENS IT', 403);
            }
            $upd = ['Status1' => 'Open', 'ApproveUid1' => me_id(), 'Opened1' => date('Y-m-d')];
            db_update('chro_requisitions_tb1', 'REQid1', (int) $r['REQid1'], $upd);
            audit('APPROVE', 'chro_requisitions_tb1:' . $r['REQid1'], ['Status1' => 'Draft'], $upd);
            json_out($upd);

        case 'req_status':
            require_recruiter();
            $r = req_get(req_id());
            $v = validate($in, ['Status1' => ['enum', ['Open', 'On Hold', 'Cancelled'], true], 'Note1' => ['text', 1000, true]]);
            $ok = ['Open' => ['On Hold', 'Cancelled'], 'On Hold' => ['Open', 'Cancelled'], 'Draft' => ['Cancelled']][$r['Status1']] ?? [];
            if (!in_array($v['Status1'], $ok, true)) {
                json_error('CANNOT MOVE FROM ' . strtoupper($r['Status1']) . ' TO ' . strtoupper($v['Status1']), 409);
            }
            db_update('chro_requisitions_tb1', 'REQid1', (int) $r['REQid1'], ['Status1' => $v['Status1']]);
            audit('STATUS', 'chro_requisitions_tb1:' . $r['REQid1'], ['Status1' => $r['Status1']], ['Status1' => $v['Status1'], 'reason' => $v['Note1']]);
            if ($v['Status1'] === 'Cancelled') {
                // the hiring decision for everyone still in the pipeline: their 1-year retention starts today
                $open = db_all("SELECT CANid1, Stage1 FROM chro_candidates_tb1 WHERE REQid1 = ? AND Stage1 NOT IN ('Rejected','Withdrew','Hired')", [$r['REQid1']]);
                foreach ($open as $c) {
                    db_update('chro_candidates_tb1', 'CANid1', (int) $c['CANid1'], ['Stage1' => 'Rejected', 'StageOn1' => date('Y-m-d')]);
                    audit('STATUS', 'chro_candidates_tb1:' . $c['CANid1'], ['Stage1' => $c['Stage1']], ['Stage1' => 'Rejected', 'reason' => 'Requisition cancelled']);
                }
            }
            json_out(['Status1' => $v['Status1']]);

        case 'cand_create':
            require_recruiter();
            $v = validate($in, [
                'REQid1' => ['int', 1, null, true], 'Name1' => ['str', 150, true], 'Email1' => ['email', false], 'Phone1' => ['str', 30, false],
                'Source1' => ['enum', CAND_SOURCES, true], 'Notes1' => ['text', 4000, false], 'NoticeGiven' => ['bool'],
            ]);
            religion_guard($v, ['Notes1']);
            if (empty($v['NoticeGiven'])) {
                json_error('CONFIRM THE CANDIDATE RECEIVED THE PRIVACY NOTICE', 422);
            }
            $r = req_get((int) $v['REQid1']);
            if ($r['Status1'] !== 'Open') {
                json_error('CANDIDATES ARE ADDED TO OPEN (APPROVED) REQUISITIONS ONLY', 409);
            }
            if (!empty($v['Phone1']) && !preg_match('/^[0-9+()\-\s]{6,30}$/', $v['Phone1'])) {
                json_error('PHONE1 LOOKS WRONG', 422);
            }
            $row = ['Uid1' => me_id(), 'REQid1' => (int) $v['REQid1'], 'Name1' => $v['Name1'], 'Email1' => $v['Email1'] ?? null, 'Phone1' => $v['Phone1'] ?? null,
                'Source1' => $v['Source1'], 'Stage1' => 'Applied', 'StageOn1' => date('Y-m-d'), 'Notes1' => $v['Notes1'] ?? null];
            $id = db_insert('chro_candidates_tb1', $row);
            audit('CREATE', "chro_candidates_tb1:$id", null, $row + ['privacyNotice' => 'given']);
            json_out(['CANid1' => $id]);

        case 'cand_update':
            require_recruiter();
            $c = cand_get(req_id());
            $v = validate($in, ['Name1' => ['str', 150, true], 'Email1' => ['email', false], 'Phone1' => ['str', 30, false], 'Source1' => ['enum', CAND_SOURCES, true],
                'Rating1' => ['int', 1, 5, false], 'Notes1' => ['text', 4000, false]], true);
            religion_guard($v, ['Notes1']);
            if (!$v) {
                json_error('NOTHING TO SAVE', 422);
            }
            db_update('chro_candidates_tb1', 'CANid1', (int) $c['CANid1'], $v);
            audit('UPDATE', 'chro_candidates_tb1:' . $c['CANid1'], array_intersect_key($c, $v), $v);
            json_out(['saved' => true]);

        case 'cand_stage':
            require_recruiter();
            $c = cand_get(req_id());
            $v = validate($in, ['Stage1' => ['enum', CAND_STAGES, true], 'Note1' => ['text', 1000, false]]);
            religion_guard($v, ['Note1']);
            $ok = STAGE_MOVES[$c['Stage1']] ?? [];
            if (!in_array($v['Stage1'], $ok, true)) {
                json_error('CANNOT MOVE FROM ' . strtoupper($c['Stage1']) . ' TO ' . strtoupper($v['Stage1']) . (in_array($v['Stage1'], ['Offer', 'Hired'], true) ? ' // USE ' . ($v['Stage1'] === 'Offer' ? 'SEND OFFER' : 'CREATE EMPLOYEE') : ''), 409);
            }
            if (in_array($v['Stage1'], ['Rejected', 'Withdrew'], true) && empty($v['Note1'])) {
                json_error('GIVE THE REASON (QUALIFICATIONS OR CONDUCT ONLY)', 422);
            }
            $upd = ['Stage1' => $v['Stage1'], 'StageOn1' => date('Y-m-d')];
            if ($c['Stage1'] === 'Offer' && $c['OfferStatus1'] === 'Sent') {
                $upd['OfferStatus1'] = $v['Stage1'] === 'Withdrew' ? 'Declined' : 'Expired';
                $upd['OfferDecided1'] = date('Y-m-d');
            }
            db_update('chro_candidates_tb1', 'CANid1', (int) $c['CANid1'], $upd);
            audit('STATUS', 'chro_candidates_tb1:' . $c['CANid1'], ['Stage1' => $c['Stage1']], $upd + ['reason' => $v['Note1'] ?? null]);
            json_out($upd);

        case 'offer_send':
            require_recruiter();
            $c = cand_get(req_id());
            if (!in_array($c['Stage1'], ['Interview', 'Skills Test', 'Screen'], true)) {
                json_error('OFFERS FOLLOW THE ASSESSMENT (STAGE NOW ' . strtoupper($c['Stage1']) . ')', 409);
            }
            if ($c['ReqStatus'] !== 'Open') {
                json_error('THE REQUISITION IS NOT OPEN', 409);
            }
            $v = validate($in, ['OfferRate1' => ['money', true], 'OfferStart1' => ['date', true]]);
            if ((float) $v['OfferRate1'] <= 0) {
                json_error('OFFERRATE1 MUST BE POSITIVE', 422);
            }
            if ($v['OfferStart1'] < date('Y-m-d')) {
                json_error('THE START DATE IS IN THE PAST', 422);
            }
            $upd = ['Stage1' => 'Offer', 'StageOn1' => date('Y-m-d'), 'OfferRate1' => $v['OfferRate1'], 'OfferStart1' => $v['OfferStart1'], 'OfferStatus1' => 'Sent', 'OfferSent1' => date('Y-m-d'), 'OfferDecided1' => null];
            db_update('chro_candidates_tb1', 'CANid1', (int) $c['CANid1'], $upd);
            audit('UPDATE', 'chro_candidates_tb1:' . $c['CANid1'], ['Stage1' => $c['Stage1']], $upd);
            json_out($upd);

        case 'offer_decide':
            require_recruiter();
            $c = cand_get(req_id());
            if ($c['Stage1'] !== 'Offer' || $c['OfferStatus1'] !== 'Sent') {
                json_error('NO OPEN OFFER', 409);
            }
            $st = validate($in, ['OfferStatus1' => ['enum', ['Accepted', 'Declined', 'Expired'], true]])['OfferStatus1'];
            $upd = ['OfferStatus1' => $st, 'OfferDecided1' => date('Y-m-d')];
            if ($st !== 'Accepted') {
                $upd['Stage1'] = 'Withdrew';
                $upd['StageOn1'] = date('Y-m-d');
            }
            db_update('chro_candidates_tb1', 'CANid1', (int) $c['CANid1'], $upd);
            audit('STATUS', 'chro_candidates_tb1:' . $c['CANid1'], ['OfferStatus1' => 'Sent'], $upd);
            json_out($upd);

        case 'create_employee':
            require_recruiter();
            $c = cand_get(req_id());
            if ($c['Stage1'] !== 'Offer' || $c['OfferStatus1'] !== 'Accepted' || $c['EMPid1']) {
                json_error('ONLY AN ACCEPTED OFFER BECOMES AN EMPLOYEE', 409);
            }
            if ($c['ReqStatus'] !== 'Open') {
                json_error('THE REQUISITION IS NOT OPEN', 409);
            }
            $v = validate($in, [
                'Uname1' => ['str', 50, true], 'Uemail1' => ['email', true], 'ManagerEMPid1' => ['int', 1, null, false],
                'WeeklyHrs1' => ['dec', 1, 60, false], 'ShiftStart1' => ['str', 8, false], 'ShiftEnd1' => ['str', 8, false],
            ]);
            foreach (['ShiftStart1', 'ShiftEnd1'] as $f) {
                if (!empty($v[$f]) && !preg_match('/^([01]\d|2[0-3]):[0-5]\d(:00)?$/', $v[$f])) {
                    json_error("$f MUST BE HH:MM", 422);
                }
            }
            $out = db_tx(function () use ($c, $v) {
                $hire = create_hire($v + ['Unamefull1' => $c['Name1'], 'Title1' => $c['ReqTitle'], 'Division1' => $c['Division1'], 'Type1' => 'Probationary',
                    'Start1' => $c['OfferStart1'], 'MonthlyRate1' => $c['OfferRate1']]);
                db_update('chro_candidates_tb1', 'CANid1', (int) $c['CANid1'], ['Stage1' => 'Hired', 'StageOn1' => date('Y-m-d'), 'EMPid1' => $hire['EMPid1']]);
                audit('STATUS', 'chro_candidates_tb1:' . $c['CANid1'], ['Stage1' => 'Offer'], ['Stage1' => 'Hired', 'EMPid1' => $hire['EMPid1']]);
                db_update('chro_requisitions_tb1', 'REQid1', (int) $c['REQid1'], ['Status1' => 'Filled', 'Filled1' => date('Y-m-d')]);
                audit('STATUS', 'chro_requisitions_tb1:' . $c['REQid1'], ['Status1' => 'Open'], ['Status1' => 'Filled', 'Filled1' => date('Y-m-d')]);
                // position filled = the hiring decision for the rest of the pipeline (their 1-year retention starts today);
                // a candidate holding a sent offer is left for the recruiter to withdraw with a human message
                $rest = db_all("SELECT CANid1, Stage1 FROM chro_candidates_tb1 WHERE REQid1 = ? AND CANid1 <> ? AND Stage1 NOT IN ('Rejected','Withdrew','Hired','Offer')", [$c['REQid1'], $c['CANid1']]);
                foreach ($rest as $o) {
                    db_update('chro_candidates_tb1', 'CANid1', (int) $o['CANid1'], ['Stage1' => 'Rejected', 'StageOn1' => date('Y-m-d')]);
                    audit('STATUS', 'chro_candidates_tb1:' . $o['CANid1'], ['Stage1' => $o['Stage1']], ['Stage1' => 'Rejected', 'reason' => 'Position filled']);
                }
                $hire['closedCandidates'] = count($rest);
                $hire['openOffers'] = (int) db_val("SELECT COUNT(*) FROM chro_candidates_tb1 WHERE REQid1 = ? AND CANid1 <> ? AND Stage1 = 'Offer'", [$c['REQid1'], $c['CANid1']]);
                return $hire;
            });
            json_out($out + ['note' => 'PENDING ACCOUNT CREATED // THE CTO ACTIVATES IT AFTER THE SIGNED IT ACKNOWLEDGMENT'
                . ($out['openOffers'] ? " // {$out['openOffers']} OTHER OFFER(S) STILL OPEN: WITHDRAW THEM WITH A PERSONAL MESSAGE" : '')]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
