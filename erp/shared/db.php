<?php
// KAM ERP shared library - configuration + database connection.
declare(strict_types=1);

/** Loads config.php from outside the web root (ERP_CONFIG env, or 3/4 folders above /erp/shared). */
function erp_config(?string $key = null, $default = null)
{
    static $cfg = null;
    if ($cfg === null) {
        $candidates = array_filter([
            getenv('ERP_CONFIG') ?: null,
            dirname(__DIR__, 3) . '/erp_private/config.php',
            dirname(__DIR__, 4) . '/erp_private/config.php',
        ]);
        foreach ($candidates as $path) {
            if (is_file($path)) {
                $cfg = require $path;
                break;
            }
        }
        if (!is_array($cfg)) {
            error_log('KAM ERP: config.php not found (looked in ' . implode(', ', $candidates) . ')');
            $cfg = [];
        }
        if (!empty($cfg['timezone'])) {
            date_default_timezone_set($cfg['timezone']);
        }
    }
    if ($key === null) {
        return $cfg;
    }
    return $cfg[$key] ?? $default;
}

/** PDO connection to ERP_num2020: exceptions, assoc fetch, real prepared statements, utf8mb4. */
function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    $users = erp_config('db_users', []);
    $sys = defined('APP_SYSTEM') ? APP_SYSTEM : 'default';
    [$user, $pass] = $users[$sys] ?? $users['default'] ?? ['', ''];
    $dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', erp_config('db_host', 'localhost'), erp_config('db_name', 'ERP_num2020'));
    $pdo = new PDO($dsn, $user, $pass, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
        PDO::ATTR_STRINGIFY_FETCHES  => false,
    ]);
    $pdo->exec("SET time_zone = '" . date('P') . "'");
    // strict: an over-long value is an error, never silently truncated
    $pdo->exec("SET SESSION sql_mode = CONCAT_WS(',', NULLIF(@@SESSION.sql_mode, ''), 'STRICT_ALL_TABLES')");
    return $pdo;
}

/** Runs $fn inside a transaction; rolls back on any exception and rethrows. */
function db_tx(callable $fn)
{
    $pdo = db();
    $own = !$pdo->inTransaction();
    if ($own) {
        $pdo->beginTransaction();
    }
    try {
        $result = $fn($pdo);
        if ($own) {
            $pdo->commit();
        }
        return $result;
    } catch (Throwable $e) {
        if ($own && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

function db_one(string $sql, array $params = []): ?array
{
    $st = db()->prepare($sql);
    $st->execute($params);
    $row = $st->fetch();
    return $row === false ? null : $row;
}

function db_all(string $sql, array $params = []): array
{
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st->fetchAll();
}

function db_val(string $sql, array $params = [])
{
    $st = db()->prepare($sql);
    $st->execute($params);
    $v = $st->fetchColumn();
    return $v === false ? null : $v;
}

function db_exec(string $sql, array $params = []): int
{
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st->rowCount();
}

/** INSERT from an associative array of whitelisted columns (keys are code-controlled, never user input). */
function db_insert(string $table, array $row): int
{
    $cols = array_keys($row);
    foreach ($cols as $c) {
        if (!preg_match('/^[A-Za-z0-9_]+$/', $c)) {
            throw new InvalidArgumentException('Bad column');
        }
    }
    $sql = sprintf('INSERT INTO `%s` (`%s`) VALUES (%s)', $table, implode('`,`', $cols), implode(',', array_fill(0, count($cols), '?')));
    db()->prepare($sql)->execute(array_values($row));
    return (int) db()->lastInsertId();
}

/** UPDATE by primary key from an associative array of whitelisted columns. */
function db_update(string $table, string $pk, int $id, array $row): int
{
    if (!$row) {
        return 0;
    }
    $sets = [];
    foreach (array_keys($row) as $c) {
        if (!preg_match('/^[A-Za-z0-9_]+$/', $c)) {
            throw new InvalidArgumentException('Bad column');
        }
        $sets[] = "`$c` = ?";
    }
    $sql = sprintf('UPDATE `%s` SET %s WHERE `%s` = ?', $table, implode(', ', $sets), $pk);
    $st = db()->prepare($sql);
    $st->execute([...array_values($row), $id]);
    return $st->rowCount();
}
