<?php
// Client Portal - file download: only Visible1 = 1, never Restricted, and only for this client's own records.
declare(strict_types=1);
const APP_SYSTEM = 'portal';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_portal.php';

try {
    portal_client();
    $f = db_one('SELECT * FROM files_tb1 WHERE FILid1 = ?', [q_int('id', 0)]);
    if (!$f || !(int) $f['Visible1'] || $f['Class1'] === 'Restricted' || !client_owns_ref((string) $f['Ref1'])) {
        json_error('NOT FOUND', 404);
    }
    client_viewed((string) $f['Ref1'], 'file:' . $f['FILid1'], ['name' => $f['Name1']]);
    file_send($f);
} catch (Throwable $e) {
    fail_server($e);
}
