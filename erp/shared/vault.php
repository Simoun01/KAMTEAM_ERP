<?php
// KAM ERP - CTO library only: the ERP credential vault (replaces any external password manager).
// Included only by /erp/cto/api files. A secret is never sent in a list, exported, logged or mocked.
declare(strict_types=1);

const VAULT_TABLES = [
    'cto_assets_tb1'  => 'ASTid1',
    'cto_systems_tb1' => 'SYSid1',
];
const ACTIVE_PROJECT_STATUSES = ['Onboarding', 'Active', 'On Hold', 'Handover', 'Recurring'];

/**
 * True when the user works on an active project of the client (the vault "collection"):
 * anyone who manages every project (All Access, COO), the project's PM / Division Manager / recurring owner,
 * a producer with an open task on it, or someone with hours planned on it (last 30 days or ahead).
 */
function vault_in_client_collection(int $uid, int $cliId): bool
{
    if ($uid === me_id() && can('coo.projects.manage')) {
        return true;
    }
    $active = "p.Status1 IN ('Onboarding','Active','On Hold','Handover','Recurring')";
    return (bool) db_val(
        "SELECT 1 FROM coo_projects_tb1 p JOIN vw_contracts1 c ON c.CTRid1 = p.CTRid1
          WHERE c.CLIid1 = ? AND $active AND (
                ? IN (p.PmUid1, p.DivUid1, p.RecurringUid1)
             OR EXISTS (SELECT 1 FROM coo_deliverables_tb1 d WHERE d.PRJid1 = p.PRJid1 AND d.ProducerUid1 = ?
                          AND d.Status1 IN ('Not Started','In Progress','For Review','Blocked','On Hold'))
             OR EXISTS (SELECT 1 FROM coo_allocations_tb1 a WHERE a.PRJid1 = p.PRJid1 AND a.WorkerUid1 = ?
                          AND a.Hours1 > 0 AND a.Week1 >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)))
          LIMIT 1",
        [$cliId, $uid, $uid, $uid]
    );
}

/** Checks permission + assigned team, decrypts Secret1, audits REVEAL (no MFA code asked). */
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
            json_error($table === 'cto_systems_tb1' ? 'COMPANY TOOL PASSWORDS ARE FOR CTO / IT ONLY' : 'ONLY THIS CLIENT\'S PROJECT TEAM CAN OPEN IT // ASK THE PM TO ADD YOU', 403);
        }
    }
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
