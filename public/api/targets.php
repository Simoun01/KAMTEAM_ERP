<?php
declare(strict_types=1);

const APP_SYSTEM = 'ceo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_ceo.php';

ceo_guard();
$period = validate_period($_GET['period'] ?? null);

try {
    $pdo = db();
    $stmt = $pdo->prepare('SELECT Metric1 AS MetricKey1, Target1 FROM targets_tb1 WHERE Period1 = :period');
    $stmt->execute([':period' => $period]);
    $rows = $stmt->fetchAll();
    $targets = [];
    foreach ($rows as $r) {
        $targets[$r['MetricKey1']] = (float) $r['Target1'];
    }
    json_out($targets);
} catch (Throwable $e) {
    fail_server($e);
}
