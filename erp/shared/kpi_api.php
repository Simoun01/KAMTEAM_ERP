<?php
// ============================================================================
// KAM ERP shared library - KPI CLOSE -> CEO dashboard (A11), used by every pillar system.
// The including file (api/kpi.php) defines BEFORE including:
//   $KPI_TABLE    e.g. 'coo_tb1'          $KPI_PK  e.g. 'COOid1'   $KPI_DATE e.g. 'COOdate1'
//   $KPI_COLUMNS  [col => ['dec'|'int'|'str', auto(bool), min, max]]
//   $KPI_COMPUTE  callable(string $period): array{values: array, details: array}
// AUTO values are always recomputed here on publish; only MANUAL values come from the browser.
// Republishing inserts a new row; the CEO view (vw_ceo_dashboard1) uses the latest.
// ============================================================================
declare(strict_types=1);

$user = require_login();
$sys = APP_SYSTEM;

try {
    $a = action(['history', 'compute', 'targets', 'commentary'], ['publish', 'target_set']);
    $in = input();

    switch ($a) {
        case 'history':
            require_perm("$sys.kpi.view");
            $rows = db_all("SELECT x.* FROM (SELECT k.*, ROW_NUMBER() OVER (PARTITION BY k.Period1 ORDER BY k.$KPI_DATE DESC, k.$KPI_PK DESC) rn FROM $KPI_TABLE k) x WHERE x.rn = 1 ORDER BY x.Period1 DESC LIMIT 24");
            json_out($rows);

        case 'compute':
            require_perm("$sys.kpi.view");
            $p = (string) q('period', date('Y-m'));
            period_bounds($p);
            json_out($KPI_COMPUTE($p));

        case 'targets':
            require_perm("$sys.kpi.view");
            $p = (string) q('period', date('Y-m'));
            json_out(db_all('SELECT * FROM targets_tb1 WHERE Pillar1 = ? AND Period1 = ?', [$sys, $p]));

        case 'commentary':
            require_perm("$sys.kpi.view");
            json_out(db_all('SELECT c.*, u.Unamefull1 AS Author FROM commentary_tb1 c JOIN users_tb1 u ON u.Uid1 = c.Uid1 WHERE c.Pillar1 = ? ORDER BY c.CMTid1 DESC LIMIT 24', [$sys]));

        case 'publish':
            require_perm("$sys.kpi.publish");
            $p = (string) ($in['Period1'] ?? '');
            period_bounds($p);
            $c = validate($in, ['Why1' => ['text', 400, true], 'Action1' => ['text', 400, true]]);
            $calc = $KPI_COMPUTE($p);
            $manualIn = is_array($in['manual'] ?? null) ? $in['manual'] : [];
            $row = ['Uid1' => me_id(), 'Period1' => $p];
            foreach ($KPI_COLUMNS as $col => $spec) {
                [$type, $auto] = $spec;
                if ($auto) {
                    $row[$col] = $calc['values'][$col] ?? null;
                    continue;
                }
                $v = $manualIn[$col] ?? null;
                if ($v === null || $v === '') {
                    json_error("ENTER THE MANUAL KPI $col", 422);
                }
                $rule = match ($type) {
                    'int' => ['int', $spec[2] ?? null, $spec[3] ?? null, true],
                    'str' => ['str', $spec[2] ?? 100, true],
                    default => ['dec', $spec[2] ?? null, $spec[3] ?? null, true, $spec[4] ?? 2],
                };
                $row[$col] = validate([$col => $v], [$col => $rule])[$col];
            }
            $id = db_tx(function () use ($row, $c, $p, $sys) {
                $id = db_insert($GLOBALS['KPI_TABLE'], $row);
                $cid = db_insert('commentary_tb1', ['Uid1' => me_id(), 'Period1' => $p, 'Pillar1' => $sys, 'Why1' => $c['Why1'], 'Action1' => $c['Action1']]);
                audit('PUBLISH', $GLOBALS['KPI_TABLE'] . ":$id", null, $row + ['commentary' => $cid]);
                return $id;
            });
            json_out([$KPI_PK => $id]);

        case 'target_set':
            require_perm("$sys.kpi.targets");
            $v = validate($in, ['Period1' => ['str', 20, true], 'Metric1' => ['str', 50, true], 'Target1' => ['dec', null, null, true]]);
            period_bounds($v['Period1']);
            if (!isset($KPI_COLUMNS[$v['Metric1']])) {
                json_error('UNKNOWN METRIC', 422);
            }
            $before = db_one('SELECT * FROM targets_tb1 WHERE Period1 = ? AND Pillar1 = ? AND Metric1 = ?', [$v['Period1'], $sys, $v['Metric1']]);
            if ($before) {
                db_update('targets_tb1', 'TGTid1', (int) $before['TGTid1'], ['Target1' => $v['Target1'], 'Uid1' => me_id()]);
                audit('UPDATE', 'targets_tb1:' . $before['TGTid1'], ['Target1' => $before['Target1']], ['Target1' => $v['Target1']]);
            } else {
                $id = db_insert('targets_tb1', ['Uid1' => me_id(), 'Period1' => $v['Period1'], 'Pillar1' => $sys, 'Metric1' => $v['Metric1'], 'Target1' => $v['Target1']]);
                audit('CREATE', "targets_tb1:$id", null, $v);
            }
            json_out(['saved' => true]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
