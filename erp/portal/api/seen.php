<?php
// Client Portal - seen: the client clicked a product link (it opens in a new tab, so the server never sees it).
// link: ref = coo_deliverables_tb1:<id> of this client -> audit CLIENT_VIEW (what = link). Only staff see it (bell, SEEN BY CLIENT).
declare(strict_types=1);
const APP_SYSTEM = 'portal';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_portal.php';

try {
    action([], ['link']);
    portal_client();
    $ref = (string) (input()['ref'] ?? '');
    if (!client_owns_ref($ref)) {
        json_error('NOT FOUND', 404);
    }
    client_viewed($ref, 'link');
    json_out(['ok' => true]);
} catch (Throwable $e) {
    fail_server($e);
}
