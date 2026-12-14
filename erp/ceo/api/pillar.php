<?php
declare(strict_types=1);

const APP_SYSTEM = 'ceo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_ceo.php';

ceo_guard();
$meta   = pillar_map($_GET['pillar'] ?? null);
$period = validate_period($_GET['period'] ?? null);

try {
    $pdo = db();
    $table   = $meta['table'];
    $dateCol = $meta['dateCol'];
    $sql = "SELECT * FROM {$table} WHERE Period1 = :period ORDER BY {$dateCol} DESC LIMIT 1";
    $stmt = $pdo->prepare($sql);
    $stmt->execute([':period' => $period]);
    $row = $stmt->fetch();
    json_out($row ? cast_row_numbers($row) : null);
} catch (Throwable $e) {
    fail_server($e);
}
