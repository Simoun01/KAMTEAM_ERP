<?php
declare(strict_types=1);

const APP_SYSTEM = 'ceo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_ceo.php';

ceo_guard();

try {
    $pdo = db();
    $stmt = $pdo->query('SELECT Period1 FROM vw_ceo_dashboard1 ORDER BY Period1 DESC');
    $periods = $stmt->fetchAll(PDO::FETCH_COLUMN);
    json_out(array_values($periods));
} catch (Throwable $e) {
    fail_server($e);
}
