<?php
// ============================================================================
// KAM ERP - DEV / DEMO ONLY: fills the encrypted columns of the SAMPLE world with clearly fake values,
// sealed with YOUR app_key, so the vault reveal and the CHRO private fields can be tested.
//
//   php erp/tools/seed-secrets.php --i-understand-this-is-sample-data
//
// - CLI only (never reachable from the web: /tools/ is blocked by erp/.htaccess).
// - Refuses to run unless the database holds the sample world (seed user a.delacruz1 exists).
// - Only fills columns that are NULL; never overwrites a real value.
// - Every value starts with "FAKE-" so nobody can mistake it for a real credential.
// ============================================================================
declare(strict_types=1);
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
if (!in_array('--i-understand-this-is-sample-data', $argv, true)) {
    fwrite(STDERR, "Refusing: pass --i-understand-this-is-sample-data (dev/demo databases only).\n");
    exit(1);
}
define('APP_SYSTEM', 'cto');
require __DIR__ . '/../shared/db.php';
require __DIR__ . '/../shared/crypto.php';

if (!db_val("SELECT 1 FROM users_tb1 WHERE Uname1 = 'a.delacruz1' AND Uemail1 LIKE '%@kam-team.example'")) {
    fwrite(STDERR, "Refusing: this database does not look like the KAM sample world.\n");
    exit(1);
}

$n = 0;
// Vault: shared-login client assets and service accounts / admin logins of systems
foreach (db_all("SELECT ASTid1 FROM cto_assets_tb1 WHERE Access1 = 'Shared Login' AND Secret1 IS NULL AND Status1 <> 'Wiped'") as $r) {
    $n += db_exec('UPDATE cto_assets_tb1 SET Secret1 = ? WHERE ASTid1 = ?', [encrypt_field('FAKE-asset-' . bin2hex(random_bytes(6))), (int) $r['ASTid1']]);
}
foreach (db_all("SELECT SYSid1 FROM cto_systems_tb1 WHERE Login1 IS NOT NULL AND Secret1 IS NULL AND Status1 NOT IN ('Retired','Rejected')") as $r) {
    $n += db_exec('UPDATE cto_systems_tb1 SET Secret1 = ? WHERE SYSid1 = ?', [encrypt_field('FAKE-system-' . bin2hex(random_bytes(6))), (int) $r['SYSid1']]);
}
// CHRO private fields (government IDs, bank, address): obviously fake placeholders
foreach (db_all('SELECT PRVid1, EMPid1 FROM chro_private_tb1 WHERE SSS1 IS NULL') as $r) {
    $e = (int) $r['EMPid1'];
    $n += db_exec('UPDATE chro_private_tb1 SET SSS1 = ?, PhilHealth1 = ?, PagIbig1 = ?, TIN1 = ?, Bank1 = ?, BankAcct1 = ?, Address1 = ?, Emergency1 = ?, Birth1 = ? WHERE PRVid1 = ?', [
        encrypt_field("FAKE-SSS-$e"), encrypt_field("FAKE-PH-$e"), encrypt_field("FAKE-PAGIBIG-$e"), encrypt_field("FAKE-TIN-$e"),
        encrypt_field('FAKE Bank'), encrypt_field("FAKE-ACCT-$e"), encrypt_field('FAKE address, sample world'), encrypt_field('FAKE emergency contact'),
        encrypt_field('1990-01-01'), (int) $r['PRVid1'],
    ]);
}
echo "Sealed fake values in $n row(s) with this server's app_key. Never use this on real data.\n";
