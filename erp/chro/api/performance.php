<?php
// CHRO People Desk - 07 // PERFORMANCE (Performance Management Officer).
// Reviews score the eight areas of Policy 19 (1-5, JSON in Goals1). Quality, Productivity and Reliability
// are AUTO-FILLED from COO (first-pass QA rate, verified Completed tasks, attendance + deadlines).
// Religious participation is never an evaluation area. PIP = gap, standard, support, measurable objectives,
// review date and outcome; a failed PIP alone is not a dismissal ground.
// eNPS is anonymous: chro_enps_tb1 has no Uid1, EnpsLast1 only guards one answer per period, and the
// audit row records that a period was answered, never the answer.
declare(strict_types=1);
const APP_SYSTEM = 'chro';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_chro.php';

$user = require_login();

function rev_get(int $id): array
{
    $r = db_one('SELECT r.*, e.Code1, e.Title1, e.Division1, e.AccountUid1, u.Unamefull1, w.Unamefull1 AS ReviewerName FROM chro_reviews_tb1 r JOIN chro_employees_tb1 e ON e.EMPid1 = r.EMPid1
                  JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 JOIN users_tb1 w ON w.Uid1 = r.Uid1 WHERE r.REVid1 = ?', [$id]);
    if (!$r) {
        json_error('REVIEW NOT FOUND', 404);
    }
    return $r;
}

function band(?float $v, array $cuts): ?int
{
    if ($v === null) {
        return null;
    }
    foreach ($cuts as $score => $min) {
        if ($v >= $min) {
            return $score;
        }
    }
    return 1;
}

/** AUTO areas from COO data for the review window. */
function autofill(int $empId, string $from, string $to): array
{
    $uid = (int) db_val('SELECT AccountUid1 FROM chro_employees_tb1 WHERE EMPid1 = ?', [$empId]);
    $qa = db_one("SELECT COUNT(*) n, SUM(q.Result1 = 'Pass') pass FROM coo_qa_tb1 q JOIN coo_deliverables_tb1 d ON d.DLVid1 = q.DLVid1
                   WHERE q.Round1 = 1 AND q.Result1 IS NOT NULL AND d.ProducerUid1 = ? AND q.Completed1 BETWEEN ? AND ?", [$uid, "$from 00:00:00", "$to 23:59:59"]);
    $done = db_one("SELECT COUNT(*) n, SUM(d.Due1 IS NOT NULL) withDue, SUM(d.Due1 IS NOT NULL AND DATE(d.Completed1) <= d.Due1) onTime FROM coo_deliverables_tb1 d
                     WHERE d.ProducerUid1 = ? AND d.Status1 = 'Completed' AND d.Completed1 BETWEEN ? AND ?", [$uid, "$from 00:00:00", "$to 23:59:59"]);
    $att = attendance_summary($from, $to, [$empId])[0] ?? null;
    $months = max(1, (int) round((strtotime($to) - strtotime($from)) / (30.44 * 86400)));
    $fp = (int) $qa['n'] ? (int) $qa['pass'] * 100 / (int) $qa['n'] : null;
    $perMonth = (int) $done['n'] / $months;
    $ontime = (int) $done['withDue'] ? (int) $done['onTime'] * 100 / (int) $done['withDue'] : null;
    $attPct = $att && $att['attendancePct'] !== null ? (float) $att['attendancePct'] : null;
    $a = band($attPct, [5 => 98, 4 => 95, 3 => 90, 2 => 85]);
    $d = band($ontime, [5 => 95, 4 => 85, 3 => 75, 2 => 60]);
    $rel = $a === null ? $d : ($d === null ? $a : (int) round(($a + $d) / 2));
    return [
        'Quality' => ['score' => band($fp, [5 => 90, 4 => 80, 3 => 70, 2 => 60]), 'detail' => $fp === null ? 'No first-round QA in the window' : sprintf('First-pass QA %d of %d (%.0f%%)', (int) $qa['pass'], (int) $qa['n'], $fp)],
        'Productivity' => ['score' => (int) $done['n'] ? band($perMonth, [5 => 8, 4 => 6, 3 => 4, 2 => 2]) : null, 'detail' => sprintf('%d verified Completed tasks (%.1f / month)', (int) $done['n'], $perMonth)],
        'Reliability' => ['score' => $rel, 'detail' => sprintf('Attendance %s; deadlines %s', $attPct === null ? 'n/a' : number_format($attPct, 1) . '%', $ontime === null ? 'n/a' : sprintf('%d of %d on time', (int) $done['onTime'], (int) $done['withDue']))],
    ];
}

function enps_score(array $scores): ?int
{
    $n = count($scores);
    if (!$n) {
        return null;
    }
    $pro = count(array_filter($scores, fn ($s) => $s >= 9));
    $det = count(array_filter($scores, fn ($s) => $s <= 6));
    return (int) round(($pro - $det) * 100 / $n);
}

try {
    $a = action(['list', 'get', 'autofill', 'mine', 'enps', 'enps_status'], ['create', 'update', 'submit', 'acknowledge', 'pip_close', 'enps_answer', 'enps_open']);
    $in = input();

    switch ($a) {
        case 'list':
            require_perm('chro.performance.view');
            [$sc, $sp] = emp_scope('r.EMPid1');
            $where = [$sc];
            $params = $sp;
            foreach (['Type1' => ['Review', 'PIP'], 'Status1' => ['Draft', 'Submitted', 'Acknowledged', 'Active', 'Passed', 'Exited']] as $f => $ok) {
                if (in_array(q($f), $ok, true)) {
                    $where[] = "r.$f = ?";
                    $params[] = q($f);
                }
            }
            if (($c = (string) q('Cycle1', '')) !== '' && preg_match('/^\d{4}-(Q[1-4]|H[12]|\d{2}|FY)$/', $c)) {
                $where[] = 'r.Cycle1 = ?';
                $params[] = $c;
            }
            if (($s = trim((string) q('q', ''))) !== '') {
                $where[] = '(u.Unamefull1 LIKE ? OR e.Code1 LIKE ?)';
                array_push($params, "%$s%", "%$s%");
            }
            $p = list_paging(['cycle' => 'r.Cycle1', 'name' => 'u.Unamefull1', 'rating' => 'r.Rating1', 'status' => 'r.Status1'], 'r.REVid1 DESC');
            json_out(paged('r.REVid1, r.EMPid1, r.Type1, r.Cycle1, r.Rating1, r.Start1, r.End1, r.Status1, r.REVdate1, e.Code1, e.Title1, e.Division1, u.Unamefull1, w.Unamefull1 AS ReviewerName',
                'FROM chro_reviews_tb1 r JOIN chro_employees_tb1 e ON e.EMPid1 = r.EMPid1 JOIN users_tb1 u ON u.Uid1 = e.AccountUid1 JOIN users_tb1 w ON w.Uid1 = r.Uid1 WHERE ' . implode(' AND ', $where),
                $params, $p));

        case 'get':
            $r = rev_get(req_id());
            if ((int) $r['AccountUid1'] !== me_id()) {
                require_perm('chro.performance.view');
                if (!can_see_emp((int) $r['EMPid1'])) {
                    json_error('NOT YOUR TEAM', 403);
                }
            } elseif (in_array($r['Status1'], ['Draft'], true)) {
                json_error('NOT SUBMITTED YET', 403);
            }
            json_out($r);

        case 'autofill':
            require_perm('chro.performance.manage');
            $id = req_id('EMPid1');
            $v = validate(['Start1' => q('Start1'), 'End1' => q('End1')], ['Start1' => ['date', true], 'End1' => ['date', true]]);
            json_out(autofill($id, $v['Start1'], $v['End1']));

        case 'mine':
            $emp = my_emp_id() ?? json_error('NO EMPLOYEE RECORD FOR THIS ACCOUNT', 409);
            json_out(db_all("SELECT r.*, w.Unamefull1 AS ReviewerName FROM chro_reviews_tb1 r JOIN users_tb1 w ON w.Uid1 = r.Uid1 WHERE r.EMPid1 = ? AND r.Status1 <> 'Draft' ORDER BY r.REVid1 DESC", [$emp]));

        case 'enps_status':
            $open = (string) setting('chro.enps.open', '');
            $emp = my_emp_id();
            $last = $emp ? db_val('SELECT EnpsLast1 FROM chro_employees_tb1 WHERE EMPid1 = ?', [$emp]) : null;
            json_out(['open' => $open ?: null, 'answered' => $open !== '' && $last === $open]);

        case 'enps':
            require_perm('chro.performance.view');
            $periods = array_column(db_all('SELECT DISTINCT Period1 FROM chro_enps_tb1 ORDER BY Period1 DESC LIMIT 8'), 'Period1');
            $out = [];
            foreach ($periods as $per) {
                $rows = db_all('SELECT Division1, Score1, Comment1 FROM chro_enps_tb1 WHERE Period1 = ?', [$per]);
                $byDiv = [];
                foreach ($rows as $r) {
                    $byDiv[$r['Division1']][] = (int) $r['Score1'];
                }
                $divs = [];
                foreach ($byDiv as $d => $scores) {
                    // a division is shown only with 5+ answers (anonymity)
                    $divs[] = count($scores) >= 5 ? ['Division1' => $d, 'n' => count($scores), 'score' => enps_score($scores)] : ['Division1' => $d, 'n' => null, 'score' => null, 'hidden' => 1];
                }
                $all = array_map('intval', array_column($rows, 'Score1'));
                $comments = count($all) >= 5 ? array_values(array_filter(array_column($rows, 'Comment1'))) : [];
                shuffle($comments);
                $out[] = ['Period1' => $per, 'n' => count($all), 'score' => count($all) >= 5 ? enps_score($all) : null, 'divisions' => $divs, 'comments' => array_slice($comments, 0, 20)];
            }
            json_out(['open' => setting('chro.enps.open', '') ?: null, 'periods' => $out]);

        case 'create':
            require_perm('chro.performance.manage');
            $v = validate($in, [
                'EMPid1' => ['int', 1, null, true], 'Type1' => ['enum', ['Review', 'PIP'], true], 'Cycle1' => ['str', 20, true],
                'Start1' => ['date', true], 'End1' => ['date', true],
                'scores' => ['json', 2000, false], 'goals' => ['text', 4000, false], 'Strengths1' => ['text', 4000, false], 'Improve1' => ['text', 4000, false],
                'gap' => ['text', 2000, false], 'standard' => ['text', 2000, false], 'support' => ['text', 2000, false], 'objectives' => ['text', 2000, false],
            ]);
            religion_guard($v, ['goals', 'Strengths1', 'Improve1', 'gap', 'standard', 'support', 'objectives', 'scores']);
            $e = emp_get((int) $v['EMPid1']);
            if ((int) $e['AccountUid1'] === me_id()) {
                json_error('NOBODY REVIEWS THEMSELVES', 403);
            }
            if ($v['End1'] < $v['Start1']) {
                json_error('END1 IS BEFORE START1', 422);
            }
            if (!preg_match('/^\d{4}-(Q[1-4]|H[12]|\d{2}|FY)$/', $v['Cycle1'])) {
                json_error('CYCLE1 LOOKS LIKE 2026-Q4', 422);
            }
            if ($v['Type1'] === 'PIP') {
                foreach (['gap', 'standard', 'support', 'objectives'] as $k) {
                    if (empty($v[$k])) {
                        json_error('A PIP NEEDS THE DOCUMENTED GAP, THE STANDARD, THE SUPPORT AND MEASURABLE OBJECTIVES', 422);
                    }
                }
                if (db_val("SELECT 1 FROM chro_reviews_tb1 WHERE EMPid1 = ? AND Type1 = 'PIP' AND Status1 = 'Active'", [$v['EMPid1']])) {
                    json_error('THIS EMPLOYEE ALREADY HAS AN ACTIVE PIP', 409);
                }
                $row = ['Uid1' => me_id(), 'EMPid1' => (int) $v['EMPid1'], 'Type1' => 'PIP', 'Cycle1' => $v['Cycle1'], 'Rating1' => null, 'Goals1' => $v['objectives'],
                    'Strengths1' => 'SUPPORT: ' . $v['support'], 'Improve1' => 'GAP: ' . $v['gap'] . "\nSTANDARD: " . $v['standard'], 'Start1' => $v['Start1'], 'End1' => $v['End1'], 'Status1' => 'Active'];
            } else {
                $scores = json_decode($v['scores'] ?? '{}', true) ?: [];
                $clean = [];
                foreach (REVIEW_AREAS as $area) {
                    if (isset($scores[$area]) && $scores[$area] !== '' && $scores[$area] !== null) {
                        $s = (int) $scores[$area];
                        if ($s < 1 || $s > 5) {
                            json_error("$area MUST BE 1-5", 422);
                        }
                        $clean[$area] = $s;
                    }
                }
                foreach (array_keys($scores) as $k) {
                    if (!in_array($k, REVIEW_AREAS, true)) {
                        json_error('UNKNOWN EVALUATION AREA ' . strtoupper((string) $k) . ' // ONLY THE EIGHT POLICY 19 AREAS', 422);
                    }
                }
                $auto = autofill((int) $v['EMPid1'], $v['Start1'], $v['End1']);
                foreach (AUTO_AREAS as $area) {
                    // AUTO areas come from COO data, never typed in
                    if ($auto[$area]['score'] !== null) {
                        $clean[$area] = $auto[$area]['score'];
                    }
                }
                $rating = $clean ? (int) round(array_sum($clean) / count($clean)) : null;
                $row = ['Uid1' => me_id(), 'EMPid1' => (int) $v['EMPid1'], 'Type1' => 'Review', 'Cycle1' => $v['Cycle1'], 'Rating1' => $rating,
                    'Goals1' => json_encode(['scores' => $clean, 'auto' => array_map(fn ($x) => $x['detail'], $auto), 'goals' => $v['goals'] ?? ''], JSON_UNESCAPED_UNICODE),
                    'Strengths1' => $v['Strengths1'] ?? null, 'Improve1' => $v['Improve1'] ?? null, 'Start1' => $v['Start1'], 'End1' => $v['End1'], 'Status1' => 'Draft'];
            }
            $id = db_insert('chro_reviews_tb1', $row);
            audit('CREATE', "chro_reviews_tb1:$id", null, $row);
            json_out(['REVid1' => $id]);

        case 'update':
            require_perm('chro.performance.manage');
            $r = rev_get(req_id());
            if ($r['Type1'] !== 'Review' || $r['Status1'] !== 'Draft') {
                json_error('ONLY DRAFT REVIEWS CAN BE EDITED', 409);
            }
            $v = validate($in, ['scores' => ['json', 2000, false], 'goals' => ['text', 4000, false], 'Strengths1' => ['text', 4000, false], 'Improve1' => ['text', 4000, false]], true);
            religion_guard($v, ['goals', 'Strengths1', 'Improve1', 'scores']);
            $old = json_decode((string) $r['Goals1'], true);
            $old = is_array($old) ? $old : ['scores' => [], 'goals' => (string) $r['Goals1']];
            $scores = array_key_exists('scores', $v) ? (json_decode((string) $v['scores'], true) ?: []) : ($old['scores'] ?? []);
            $clean = [];
            foreach ($scores as $k => $s) {
                if (!in_array($k, REVIEW_AREAS, true)) {
                    json_error('UNKNOWN EVALUATION AREA ' . strtoupper((string) $k), 422);
                }
                if ($s === '' || $s === null) {
                    continue;
                }
                if ((int) $s < 1 || (int) $s > 5) {
                    json_error("$k MUST BE 1-5", 422);
                }
                $clean[$k] = (int) $s;
            }
            $auto = autofill((int) $r['EMPid1'], (string) $r['Start1'], (string) $r['End1']);
            foreach (AUTO_AREAS as $area) {
                if ($auto[$area]['score'] !== null) {
                    $clean[$area] = $auto[$area]['score'];
                }
            }
            $upd = ['Goals1' => json_encode(['scores' => $clean, 'auto' => array_map(fn ($x) => $x['detail'], $auto), 'goals' => $v['goals'] ?? ($old['goals'] ?? '')], JSON_UNESCAPED_UNICODE),
                'Rating1' => $clean ? (int) round(array_sum($clean) / count($clean)) : null];
            foreach (['Strengths1', 'Improve1'] as $k) {
                if (array_key_exists($k, $v)) {
                    $upd[$k] = $v[$k];
                }
            }
            db_update('chro_reviews_tb1', 'REVid1', (int) $r['REVid1'], $upd);
            audit('UPDATE', 'chro_reviews_tb1:' . $r['REVid1'], array_intersect_key($r, $upd), $upd);
            json_out(['saved' => true]);

        case 'submit':
            require_perm('chro.performance.manage');
            $r = rev_get(req_id());
            if ($r['Type1'] !== 'Review' || $r['Status1'] !== 'Draft') {
                json_error('ONLY DRAFT REVIEWS ARE SUBMITTED', 409);
            }
            if (!$r['Rating1']) {
                json_error('SCORE THE AREAS FIRST', 422);
            }
            db_update('chro_reviews_tb1', 'REVid1', (int) $r['REVid1'], ['Status1' => 'Submitted']);
            audit('STATUS', 'chro_reviews_tb1:' . $r['REVid1'], ['Status1' => 'Draft'], ['Status1' => 'Submitted']);
            json_out(['Status1' => 'Submitted']);

        case 'acknowledge':
            $r = rev_get(req_id());
            if ((int) $r['AccountUid1'] !== me_id()) {
                json_error('ONLY THE EMPLOYEE ACKNOWLEDGES THEIR REVIEW', 403);
            }
            if ($r['Status1'] !== 'Submitted') {
                json_error('NOTHING TO ACKNOWLEDGE', 409);
            }
            $note = validate($in, ['Note1' => ['text', 2000, false]])['Note1'] ?? null;
            religion_guard(['Note1' => $note], ['Note1']);
            db_update('chro_reviews_tb1', 'REVid1', (int) $r['REVid1'], ['Status1' => 'Acknowledged']);
            audit('STATUS', 'chro_reviews_tb1:' . $r['REVid1'], ['Status1' => 'Submitted'], ['Status1' => 'Acknowledged']);
            if ($note) {
                db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => 'chro_reviews_tb1:' . $r['REVid1'], 'Type1' => 'Review', 'Body1' => 'EMPLOYEE COMMENT: ' . $note, 'Visible1' => 0]);
            }
            json_out(['Status1' => 'Acknowledged']);

        case 'pip_close':
            require_perm('chro.performance.manage');
            $r = rev_get(req_id());
            if ($r['Type1'] !== 'PIP' || $r['Status1'] !== 'Active') {
                json_error('ONLY ACTIVE PIPS ARE CLOSED', 409);
            }
            $v = validate($in, ['Status1' => ['enum', ['Passed', 'Exited'], true], 'Note1' => ['text', 4000, true]]);
            religion_guard($v, ['Note1']);
            db_update('chro_reviews_tb1', 'REVid1', (int) $r['REVid1'], ['Status1' => $v['Status1']]);
            audit('STATUS', 'chro_reviews_tb1:' . $r['REVid1'], ['Status1' => 'Active'], ['Status1' => $v['Status1'], 'outcome' => $v['Note1']]);
            db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => 'chro_reviews_tb1:' . $r['REVid1'], 'Type1' => 'Review', 'Body1' => 'OUTCOME (' . strtoupper($v['Status1']) . '): ' . $v['Note1'], 'Visible1' => 0]);
            json_out(['Status1' => $v['Status1'], 'note' => 'A FAILED PIP ALONE IS NOT A DISMISSAL GROUND // ANY DISCIPLINE GOES THROUGH 08 // CASES WITH DUE PROCESS']);

        case 'enps_open':
            require_perm('chro.performance.manage');
            $per = (string) ($in['Period1'] ?? '');
            if ($per !== '') {
                period_bounds($per);
            }
            setting_set('chro.enps.open', $per === '' ? null : $per);
            json_out(['open' => $per ?: null]);

        case 'enps_answer':
            $emp = my_emp_id() ?? json_error('NO EMPLOYEE RECORD FOR THIS ACCOUNT', 409);
            $open = (string) setting('chro.enps.open', '');
            if ($open === '') {
                json_error('NO eNPS SURVEY IS OPEN', 409);
            }
            $v = validate($in, ['Score1' => ['int', 0, 10, true], 'Comment1' => ['text', 500, false]]);
            religion_guard($v, ['Comment1']);
            $e = emp_get($emp);
            if ($e['EnpsLast1'] === $open) {
                json_error('YOU ALREADY ANSWERED THE ' . $open . ' SURVEY', 409);
            }
            db_tx(function () use ($v, $e, $open, $emp) {
                // no Uid1, a day-only timestamp, and no ENPid1 in the audit row: the answer cannot be traced to a person
                db_insert('chro_enps_tb1', ['Period1' => $open, 'Division1' => $e['Division1'], 'Score1' => $v['Score1'], 'Comment1' => $v['Comment1'] ?? null, 'ENPdate1' => date('Y-m-d') . ' 00:00:00']);
                db_update('chro_employees_tb1', 'EMPid1', $emp, ['EnpsLast1' => $open]);
                audit('ENPS', "chro_employees_tb1:$emp", ['EnpsLast1' => $e['EnpsLast1']], ['EnpsLast1' => $open]);
            });
            json_out(['answered' => true]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
