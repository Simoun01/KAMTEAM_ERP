<?php
declare(strict_types=1);

const APP_SYSTEM = 'ceo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_ceo.php';

ceo_guard();
$meta = pillar_map($_GET['pillar'] ?? null);

try {
    $pdo = db();
    $table   = $meta['table'];
    $dateCol = $meta['dateCol'];
    $sql = "SELECT * FROM (
                SELECT t.*, ROW_NUMBER() OVER (PARTITION BY t.Period1 ORDER BY t.{$dateCol} DESC) AS rn
                FROM {$table} t
            ) x
            WHERE x.rn = 1
            ORDER BY x.Period1 ASC";
    $stmt = $pdo->query($sql);
    $rows = $stmt->fetchAll();
    $out = array_map(static function (array $r): array {
        unset($r['rn']);
        return cast_row_numbers($r);
    }, $rows);
    json_out($out);
} catch (Throwable $e) {
    fail_server($e);
}
