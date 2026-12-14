<?php
declare(strict_types=1);

const APP_SYSTEM = 'ceo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_ceo.php';

ceo_guard();
pillar_map($_GET['pillar'] ?? null);
$pillar = strtolower(trim((string) $_GET['pillar']));
$period = validate_period($_GET['period'] ?? null);

try {
    $pdo = db();
    $sql = 'SELECT c.CMTid1, c.Period1, c.Pillar1, u.Utype1 AS Role1, u.Unamefull1 AS Author1, c.Why1, c.Action1, c.CMTdate1
            FROM commentary_tb1 c
            INNER JOIN users_tb1 u ON u.Uid1 = c.Uid1
            WHERE c.Pillar1 = :pillar AND c.Period1 = :period
            ORDER BY c.CMTdate1 DESC
            LIMIT 1';
    $stmt = $pdo->prepare($sql);
    $stmt->execute([':pillar' => $pillar, ':period' => $period]);
    $row = $stmt->fetch();
    json_out($row ? cast_row_numbers($row) : null);
} catch (Throwable $e) {
    fail_server($e);
}
