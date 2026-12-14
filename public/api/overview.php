<?php
declare(strict_types=1);

const APP_SYSTEM = 'ceo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_ceo.php';

ceo_guard();
$period = validate_period($_GET['period'] ?? null);

try {
    $pdo = db();
    $stmt = $pdo->prepare('SELECT * FROM vw_ceo_dashboard1 WHERE Period1 = :period LIMIT 1');
    $stmt->execute([':period' => $period]);
    $row = $stmt->fetch();
    json_out($row ? cast_row_numbers($row) : null);
} catch (Throwable $e) {
    fail_server($e);
}
