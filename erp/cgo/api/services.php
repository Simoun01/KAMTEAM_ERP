<?php
// CGO Growth Desk - service packages (cgo_services_tb1): P01-P06 with official setup and monthly prices, and CUSTOM
// (no list price: its name, prices and inclusions are typed per client on the lead and the proposal).
// Changing a price never changes an existing proposal (its lines keep their own Rate1). Always show the name next to the code.
declare(strict_types=1);
const APP_SYSTEM = 'cgo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cgo.php';

$user = require_login();

try {
    $a = action(['list'], ['create', 'update']);
    $in = input();

    switch ($a) {
        case 'list':
            require_any(['cgo.clients.view', 'cgo.pipeline.view', 'cgo.proposals.view', 'cgo.services.manage']);
            json_out(db_all('SELECT s.*, ROUND(s.Setup1 * 0.5, 2) AS Deposit1, ROUND(s.Setup1 + s.Monthly1 * 12, 2) AS Year1, (SELECT COUNT(DISTINCT l.PROid1) FROM cgo_prolines_tb1 l WHERE l.SRVid1 = s.SRVid1 AND l.Qty1 > 0) AS proposals,
                                    (SELECT COUNT(*) FROM vw_contracts1 v JOIN cgo_prolines_tb1 l ON l.PROid1 = v.PROid1 AND l.Billing1 = \'Setup\' AND l.Qty1 > 0
                                      WHERE l.SRVid1 = s.SRVid1 AND v.Status1 = \'Signed\' AND (v.End1 IS NULL OR v.End1 >= CURDATE())) AS live
                               FROM cgo_services_tb1 s ORDER BY (s.Code1 = \'CUSTOM\'), s.Code1'));

        case 'create':
            require_perm('cgo.services.manage');
            $v = validate($in, ['Code1' => ['str', 10, true], 'Name1' => ['str', 100, true], 'Setup1' => ['money', true], 'Monthly1' => ['money', true], 'Division1' => ['enum', DIVISIONS_SRV, true], 'Active1' => ['bool']]);
            if (!preg_match('/^P\d{2}$/', $v['Code1'])) {
                json_error('CODE MUST LOOK LIKE P07', 422);
            }
            if (db_val('SELECT 1 FROM cgo_services_tb1 WHERE Code1 = ?', [$v['Code1']])) {
                json_error('THIS CODE EXISTS', 409);
            }
            claims_guard(['Name' => $v['Name1']]);
            $row = $v + ['Uid1' => me_id(), 'Active1' => $v['Active1'] ?? 1];
            $id = db_insert('cgo_services_tb1', $row);
            audit('CREATE', "cgo_services_tb1:$id", null, $row);
            json_out(['SRVid1' => $id]);

        case 'update':
            require_perm('cgo.services.manage');
            $s = db_one('SELECT * FROM cgo_services_tb1 WHERE SRVid1 = ?', [req_id()]) ?? json_error('SERVICE NOT FOUND', 404);
            if ($s['Code1'] === CUSTOM_PKG) {
                json_error('A CUSTOM PACKAGE IS PRICED PER CLIENT // TYPE ITS NAME AND PRICES ON THE LEAD OR THE PROPOSAL', 409);
            }
            $v = validate($in, ['Name1' => ['str', 100, false], 'Setup1' => ['money', false], 'Monthly1' => ['money', false], 'Division1' => ['enum', DIVISIONS_SRV, false], 'Active1' => ['bool'], 'Note1' => ['text', 500, false]], true);
            $why = $v['Note1'] ?? null;
            unset($v['Note1']);
            if ((isset($v['Setup1']) && $v['Setup1'] !== $s['Setup1']) || (isset($v['Monthly1']) && $v['Monthly1'] !== $s['Monthly1'])) {
                if (!$why) {
                    json_error('A PRICE CHANGE NEEDS THE REASON (KEPT IN THE AUDIT LOG)', 422);
                }
            }
            if (isset($v['Name1'])) {
                claims_guard(['Name' => $v['Name1']]);
            }
            if ($v) {
                db_update('cgo_services_tb1', 'SRVid1', (int) $s['SRVid1'], $v);
                audit('UPDATE', 'cgo_services_tb1:' . $s['SRVid1'], array_intersect_key($s, $v), $v + ($why ? ['why' => $why] : []));
            }
            json_out(['changed' => count($v)]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
