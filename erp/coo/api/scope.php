<?php
// COO Delivery Ops - SCOPE REVIEW (approval matrix: project scope = COO + CTO). The CGO's SUBMIT FOR SCOPE REVIEW sends one
// SCOPE task to the COO and one to the CTO for each proposal; the COO checks delivery feasibility (package schedule,
// capacity of the lead division, regulated client / PIA need, AI limit) and decides Approved / Rejected with a note.
// The person who raised the request never decides it.
declare(strict_types=1);
const APP_SYSTEM = 'coo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_coo.php';

$user = require_login();

try {
    $a = action(['list', 'get'], ['decide']);
    $in = input();

    switch ($a) {
        case 'list':
            require_any(['coo.projects.activate', 'coo.onboarding.manage']);
            $st = (string) q('status', 'Open');
            $w = "t.ToSys1 = 'coo' AND t.Type1 = 'SCOPE'" . ($st !== 'all' ? ' AND t.Status1 = ?' : '');
            json_out(db_all("SELECT t.TSKid1, t.Title1, t.Status1, t.Due1, t.Done1, t.Ref1, t.TSKdate1, r.Unamefull1 AS RaisedBy, IF(t.Status1 = 'Open' AND t.Due1 < NOW(), 1, 0) AS late
                               FROM tasks_tb1 t LEFT JOIN users_tb1 r ON r.Uid1 = t.Uid1 WHERE $w ORDER BY t.Status1 = 'Open' DESC, t.Due1 LIMIT 100", $st !== 'all' ? [$st] : []));

        case 'get':
            require_any(['coo.projects.activate', 'coo.onboarding.manage']);
            $t = db_one("SELECT t.*, r.Unamefull1 AS RaisedBy FROM tasks_tb1 t LEFT JOIN users_tb1 r ON r.Uid1 = t.Uid1 WHERE t.TSKid1 = ? AND t.ToSys1 = 'coo' AND t.Type1 = 'SCOPE'", [req_id()])
                ?? json_error('NOT FOUND', 404);
            [$table, $id] = array_pad(explode(':', (string) $t['Ref1'], 2), 2, null);
            if ($table === 'cgo_proposals_tb1') {
                $t['proposal'] = db_one("SELECT p.PROid1, p.Title1, p.Version1, p.Summary1, p.Status1, d.Title1 AS Deal, c.CLIid1, c.Company1, c.Industry1, c.Regulated1, c.AiLimit1,
                                                (SELECT COUNT(*) FROM files_tb1 f WHERE f.Ref1 = CONCAT('cgo_clients_tb1:', c.CLIid1) AND f.Kind1 = 'PIA') AS Pia
                                           FROM cgo_proposals_tb1 p JOIN cgo_deals_tb1 d ON d.DEALid1 = p.DEALid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE p.PROid1 = ?", [(int) $id]);
                $t['lines'] = db_all('SELECT l.Description1, l.Qty1, l.Billing1, l.Includes1, s.Code1, COALESCE(l.PkgName1, s.Name1) AS Name1 FROM cgo_prolines_tb1 l LEFT JOIN cgo_services_tb1 s ON s.SRVid1 = l.SRVid1 WHERE l.PROid1 = ? ORDER BY l.PLIid1', [(int) $id]);
                $codes = array_values(array_unique(array_filter(array_column($t['lines'], 'Code1'), fn ($c) => in_array($c, PACKAGES, true))));
                $own = ['Setup' => [], 'Monthly' => []]; // a custom package: what was typed for this client
                foreach ($t['lines'] as $l) {
                    if ($l['Code1'] === CUSTOM_PKG && isset($own[$l['Billing1']]) && (float) $l['Qty1'] > 0) {
                        $own[$l['Billing1']] = line_includes($l['Includes1']);
                    }
                }
                $t['schedules'] = [];
                $wk = monday_of(date('Y-m-d'));
                foreach ($codes as $c) {
                    $div = PKG_DIV[$c];
                    $staff = db_all("SELECT AccountUid1 FROM chro_employees_tb1 WHERE Division1 = ? AND Status1 IN ('Active','Onboarding')", [$div]);
                    $avail = 0.0;
                    foreach ($staff as $s) {
                        $avail += (float) available_hours((int) $s['AccountUid1'], date('Y-m-d', strtotime("$wk +7 days")));
                    }
                    $alloc = (float) db_val('SELECT COALESCE(SUM(a.Hours1), 0) FROM coo_allocations_tb1 a JOIN chro_employees_tb1 e ON e.AccountUid1 = a.WorkerUid1 WHERE e.Division1 = ? AND a.Week1 = ?', [$div, date('Y-m-d', strtotime("$wk +7 days"))]);
                    $t['schedules'][] = ['Code1' => $c, 'division' => $div, 'workstreams' => $c === CUSTOM_PKG && $own['Setup'] ? $own : setting_json("coo.workstreams.$c", []), 'staff' => count($staff),
                        'nextWeekAvailable' => round($avail, 1), 'nextWeekAllocated' => round($alloc, 1), 'nextWeekPct' => $avail > 0 ? round($alloc / $avail * 100, 1) : null];
                }
                if ($t['proposal']) {
                    $t['proposal']['piaNeeded'] = (int) $t['proposal']['Regulated1'] === 1 && (int) $t['proposal']['Pia'] === 0;
                }
                $t['cto'] = db_one("SELECT TSKid1, Status1, Note1 FROM tasks_tb1 WHERE Type1 = 'SCOPE' AND ToSys1 = 'cto' AND Ref1 = ? ORDER BY TSKid1 DESC LIMIT 1", [$t['Ref1']]);
            }
            json_out($t);

        case 'decide':
            require_perm('coo.projects.activate');
            $t = db_one("SELECT * FROM tasks_tb1 WHERE TSKid1 = ? AND ToSys1 = 'coo' AND Type1 = 'SCOPE'", [req_id()]) ?? json_error('NOT FOUND', 404);
            if ((int) $t['Uid1'] === me_id() && !one_person_task($t)) {
                json_error('YOU RAISED THIS REQUEST // ANOTHER REVIEWER MUST DECIDE', 403);
            }
            $v = validate($in, ['decision' => ['enum', ['Approved', 'Rejected'], true], 'Note1' => ['text', 2000, true]]);
            $done = task_set_status((int) $t['TSKid1'], $v['decision'], same_person_note($t, strtoupper($v['decision']) . ' (COO, delivery feasibility): ' . $v['Note1']));
            json_out(['TSKid1' => (int) $t['TSKid1'], 'Status1' => $done['Status1'], 'message' => 'SCOPE ' . strtoupper($v['decision'])]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
