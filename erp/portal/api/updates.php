<?php
// Client Portal - UPDATES: what is new for the signed-in client (_updates.php), so every page refreshes itself and the bell shows a message.
// The browser asks every few seconds while the page is open. This check never keeps a session alive (APP_BACKGROUND): an unattended
// screen still signs out after the idle time. The browser remembers which news keys were read.
declare(strict_types=1);
const APP_SYSTEM = 'portal';
const APP_BACKGROUND = true;
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_portal.php';
require_once __DIR__ . '/_updates.php';

try {
    action(['list'], []);
    $u = portal_updates(portal_client());
    json_out(['news' => $u['news'], 'stamps' => $u['stamps']]);
} catch (Throwable $e) {
    fail_server($e);
}
