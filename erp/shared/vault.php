<?php
// KAM ERP - CTO library only: the ERP credential vault (replaces any external password manager).
// Included only by /erp/cto/api files. A secret is never sent in a list, exported, logged or mocked.
declare(strict_types=1);

const VAULT_TABLES = [
    'cto_assets_tb1'  => 'ASTid1',
    'cto_systems_tb1' => 'SYSid1',
];
const ACTIVE_PROJECT_STATUSES = ['Onboarding', 'Active', 'On Hold', 'Handover', 'Recurring'];

/** True when the user is allocated to an active project of the client (the vault "collection"). */
function vault_in_client_collection(int $uid, int $cliId): bool
{
    return (bool) db_val(
        "SELECT 1 FROM coo_allocations_tb1 a
           JOIN coo_projects_tb1 p ON p.PRJid1 = a.PRJid1
           JOIN vw_contracts1 c ON c.CTRid1 = p.CTRid1
          WHERE a.WorkerUid1 = ? AND c.CLIid1 = ? AND p.Status1 IN ('Onboarding','Active','On Hold','Handover','Recurring')
            AND a.Week1 >= DATE_SUB(CURDATE(), INTERVAL 7 DAY) AND a.Hours1 > 0
          LIMIT 1",
        [$uid, $cliId]
    );
}

/** Checks permission + a fresh MFA code, decrypts Secret1, audits REVEAL. */
function vault_reveal(string $table, int $id): string
{
    if (!isset(VAULT_TABLES[$table])) {
        json_error('NOT A VAULT TABLE', 422);
    }
    require_perm('cto.vault.reveal');
    $pk = VAULT_TABLES[$table];
    $row = db_one("SELECT $pk, CLIid1, Secret1 FROM $table WHERE $pk = ?", [$id]);
    if (!$row || $row['Secret1'] === null || $row['Secret1'] === '') {
        json_error('NO SECRET STORED', 404);
    }
    $u = current_user();
    $isIt = in_array($u['Utype1'], ['CTO', 'IT'], true);
    if (!$isIt) {
        // Company tool secrets: CTO/IT only. Client secrets: the client's assigned team only.
        if ($table === 'cto_systems_tb1' || $row['CLIid1'] === null || !vault_in_client_collection($u['Uid1'], (int) $row['CLIid1'])) {
            audit('REVEAL_DENIED', "$table:$id", null, null);
            json_error('NOT IN THIS CLIENT\'S ASSIGNED TEAM', 403);
        }
    }
    require_fresh_mfa((string) (input()['mfa'] ?? ''));
    audit('REVEAL', "$table:$id", null, ['shown_seconds' => 30]);
    return decrypt_field($row['Secret1']);
}

/** Saves a new secret (encrypted) and records Rotated1. */
function vault_store(string $table, int $id, string $secret): void
{
    require_perm('cto.vault.manage');
    if (!isset(VAULT_TABLES[$table])) {
        json_error('NOT A VAULT TABLE', 422);
    }
    if (mb_strlen($secret) < 1 || mb_strlen($secret) > 600) {
        json_error('SECRET LENGTH INVALID', 422);
    }
    $pk = VAULT_TABLES[$table];
    db_exec("UPDATE $table SET Secret1 = ?, Rotated1 = CURDATE() WHERE $pk = ?", [encrypt_field($secret), $id]);
    audit('ROTATE', "$table:$id", null, ['Secret1' => '[stored]', 'Rotated1' => date('Y-m-d')]);
}
