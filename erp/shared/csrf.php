<?php
// KAM ERP shared library - CSRF token (per session, sent as X-CSRF-Token).
declare(strict_types=1);

function csrf_token(): string
{
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

/** 403 unless X-CSRF-Token matches. Call it on every POST. */
function verify_csrf(): void
{
    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($sent) || $sent === '' || empty($_SESSION['csrf']) || !hash_equals($_SESSION['csrf'], $sent)) {
        json_error('CSRF CHECK FAILED // RELOAD THE PAGE', 403);
    }
}
