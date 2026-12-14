<?php
// KAM ERP shared library - HTTP responses, security headers, request input.
declare(strict_types=1);

function send_security_headers(bool $json = true): void
{
    if (headers_sent()) {
        return;
    }
    header("Content-Security-Policy: default-src 'self'; script-src 'self' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
    header('X-Frame-Options: DENY');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    if ((!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || erp_online()) {
        header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
    }
    if ($json) {
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
    }
}

/** { "ok": true, "data": ... } */
function json_out($data, int $status = 200): never
{
    http_response_code($status);
    send_security_headers();
    echo json_encode(['ok' => true, 'data' => $data], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/** { "ok": false, "error": "..." } - never leaks internals. */
function json_error(string $msg, int $code = 400): never
{
    http_response_code($code);
    send_security_headers();
    echo json_encode(['ok' => false, 'error' => $msg], JSON_UNESCAPED_UNICODE);
    exit;
}

/** Logs the real error, returns a generic 500. */
function fail_server(Throwable $e): never
{
    error_log('[KAM ERP ' . (defined('APP_SYSTEM') ? APP_SYSTEM : '?') . '] ' . get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    json_error('SERVER ERROR // TRY AGAIN OR CONTACT IT', 500);
}

function is_post(): bool
{
    return ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST';
}

/** Request body: JSON or form-encoded. */
function input(): array
{
    static $in = null;
    if ($in !== null) {
        return $in;
    }
    $in = [];
    if (is_post()) {
        $ct = $_SERVER['CONTENT_TYPE'] ?? '';
        if (stripos($ct, 'application/json') !== false) {
            $raw = file_get_contents('php://input') ?: '';
            if (strlen($raw) > 2_000_000) {
                json_error('REQUEST TOO LARGE', 413);
            }
            $decoded = json_decode($raw, true);
            $in = is_array($decoded) ? $decoded : [];
        } else {
            $in = $_POST;
        }
    }
    return $in;
}

/** The 'action' parameter: GET for list/get, POST for every change. */
function action(array $getActions, array $postActions): string
{
    $a = (string) ($_GET['action'] ?? input()['action'] ?? '');
    if (is_post()) {
        if (!in_array($a, $postActions, true)) {
            json_error('UNKNOWN ACTION', 400);
        }
        verify_csrf();
    } else {
        if (!in_array($a, $getActions, true)) {
            json_error('UNKNOWN ACTION', 400);
        }
    }
    return $a;
}

function q(string $key, $default = null)
{
    return $_GET[$key] ?? $default;
}

function q_int(string $key, ?int $default = null): ?int
{
    $v = $_GET[$key] ?? null;
    if ($v === null || $v === '') {
        return $default;
    }
    if (!preg_match('/^-?\d+$/', (string) $v)) {
        json_error("INVALID $key", 422);
    }
    return (int) $v;
}

/** Paging + whitelisted sort for list endpoints (25 rows per page). */
function list_paging(array $sortWhitelist, string $defaultSort): array
{
    $page = max(1, (int) ($_GET['page'] ?? 1));
    $per = (int) ($_GET['per'] ?? 25);
    $per = in_array($per, [25, 50, 100, 500], true) ? $per : 25;
    $sort = (string) ($_GET['sort'] ?? '');
    $dir = 'ASC';
    if (str_starts_with($sort, '-')) {
        $dir = 'DESC';
        $sort = substr($sort, 1);
    }
    $order = isset($sortWhitelist[$sort]) ? $sortWhitelist[$sort] . ' ' . $dir : $defaultSort;
    return ['limit' => $per, 'offset' => ($page - 1) * $per, 'order' => $order, 'page' => $page, 'per' => $per];
}

/** Runs a paged list query: $base is "FROM ... WHERE ..." (no ORDER/LIMIT). */
function paged(string $select, string $base, array $params, array $p): array
{
    $total = (int) db_val("SELECT COUNT(*) $base", $params);
    $rows = db_all("SELECT $select $base ORDER BY {$p['order']} LIMIT {$p['limit']} OFFSET {$p['offset']}", $params);
    return ['rows' => $rows, 'total' => $total, 'page' => $p['page'], 'per' => $p['per']];
}

function client_ip(): string
{
    // online every request reaches PHP through Vercel, which puts the visitor's own address in this header
    return substr((string) (erp_online() ? ($_SERVER['HTTP_X_REAL_IP'] ?? '') : ($_SERVER['REMOTE_ADDR'] ?? '')), 0, 45);
}
