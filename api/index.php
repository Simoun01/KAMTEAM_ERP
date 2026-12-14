<?php
// ============================================================================
// KAM ERP online (Vercel): every /erp/<system>/api/<name>.php request arrives here and is passed on to
// that original file. Nothing else of the PHP source can be opened. XAMPP does not use this file.
// ============================================================================
declare(strict_types=1);

$kamPath = (string) parse_url((string) ($_SERVER['REQUEST_URI'] ?? ''), PHP_URL_PATH);
$kamFile = '';
if (preg_match('~^/erp/(auth|ceo|cfo|cgo|chro|coo|cto|partner|portal)/api/([a-z][a-z0-9_]{0,40})\.php$~D', $kamPath, $kamMatch)) {
    $kamFile = dirname(__DIR__) . "/erp/{$kamMatch[1]}/api/{$kamMatch[2]}.php";
}
if ($kamFile === '' || !is_file($kamFile)) {
    http_response_code(404);
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    echo '{"ok":false,"error":"NOT FOUND"}';
    exit;
}
$_SERVER['SCRIPT_NAME'] = $_SERVER['PHP_SELF'] = $kamPath;
$_SERVER['SCRIPT_FILENAME'] = $kamFile;
unset($kamPath, $kamMatch);
require $kamFile;
