<?php
// Client Portal - 00 // OVERVIEW: what needs the client's attention, most urgent first, then the latest news. Read only.
declare(strict_types=1);
const APP_SYSTEM = 'portal';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_portal.php';
require_once __DIR__ . '/_updates.php';

try {
    action(['list'], []);
    $u = portal_updates(portal_client());
    json_out([
        'todo' => $u['todo'],
        'news' => array_slice(array_values(array_filter($u['news'], fn ($n) => !$n['todo'])), 0, 6),
        'projects' => count(client_projects()),
        'outstanding' => (string) db_val("SELECT COALESCE(SUM(i.Balance1), 0) FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 WHERE v.CLIid1 = ? AND i.Status1 IN ('Sent','Partially Paid')", [cli_id()]),
    ]);
} catch (Throwable $e) {
    fail_server($e);
}
