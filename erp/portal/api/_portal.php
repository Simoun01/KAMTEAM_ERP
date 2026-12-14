<?php
// Client Portal - library (blocked from direct calls by api/.htaccess).
//  * The client is ALWAYS found from cgo_contacts_tb1.PortalUid1 = the session's Uid1. Every query is filtered by that
//    CLIid1, never by a request parameter. Another client's record answers 404.
//  * The portal shows only client-visible data: Visible1 = 1 notes and files, never Restricted files, never internal notes,
//    never credentials (no Login1 / Secret1), never producer hours or internal scope notes.
declare(strict_types=1);

const TKT_TYPES_PORTAL = ['Support', 'Complaint', 'Change Request'];

/** The signed-in client contact: [CLIid1, Company1, ...] or 403. */
function portal_client(): array
{
    static $c = null;
    if ($c !== null) {
        return $c;
    }
    $u = require_login();
    require_perm('portal.access');
    $c = db_one("SELECT n.CNTid1, n.Name1 AS ContactName, n.Decision1, c.CLIid1, c.Code1, c.Company1, c.Timezone1, c.Status1, c.AcctUid1, am.Unamefull1 AS AcctName
                   FROM cgo_contacts_tb1 n JOIN cgo_clients_tb1 c ON c.CLIid1 = n.CLIid1 LEFT JOIN users_tb1 am ON am.Uid1 = c.AcctUid1
                  WHERE n.PortalUid1 = ? LIMIT 1", [$u['Uid1']]);
    if (!$c) {
        json_error('THIS LOGIN IS NOT LINKED TO A CLIENT CONTACT // ASK YOUR ACCOUNT MANAGER', 403);
    }
    return $c;
}

function cli_id(): int
{
    return (int) portal_client()['CLIid1'];
}

/** IDs of the client's projects. */
function client_projects(): array
{
    return array_map('intval', array_column(db_all('SELECT p.PRJid1 FROM coo_projects_tb1 p JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 WHERE v.CLIid1 = ? AND p.Status1 <> \'Cancelled\'', [cli_id()]), 'PRJid1'));
}

/** A deliverable of this client (client-facing fields only) or 404. */
function client_task(int $id): array
{
    $d = db_one("SELECT d.DLVid1, d.PRJid1, d.Title1, d.Workstream1, d.Phase1, d.Milestone1, d.ClientReq1, d.Due1, d.Completed1, d.Status1, d.Version1, d.Url1, d.ClientDecision1, d.ClientComment1, d.Submitted1,
                        p.Code1 AS Project, p.Package1, p.Name1 AS ProjectName
                   FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1
                  WHERE d.DLVid1 = ? AND v.CLIid1 = ?", [$id, cli_id()]);
    return $d ?? json_error('NOT FOUND', 404);
}

/** Is a ref one of this client's records (deliverable, sent report, ticket, own client record)? */
function client_owns_ref(string $ref): bool
{
    if (!preg_match('/^(coo_deliverables_tb1|coo_reports_tb1|coo_tickets_tb1|coo_projects_tb1|cgo_contracts_tb1):(\d+)$/', $ref, $m)) {
        return false;
    }
    $id = (int) $m[2];
    return (bool) match ($m[1]) {
        'coo_deliverables_tb1' => db_val('SELECT 1 FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 WHERE d.DLVid1 = ? AND v.CLIid1 = ?', [$id, cli_id()]),
        'coo_reports_tb1'      => db_val("SELECT 1 FROM coo_reports_tb1 r JOIN coo_projects_tb1 p ON p.PRJid1 = r.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 WHERE r.REPid1 = ? AND v.CLIid1 = ? AND r.Status1 IN ('Sent','Superseded')", [$id, cli_id()]),
        'coo_tickets_tb1'      => db_val('SELECT 1 FROM coo_tickets_tb1 WHERE TKTid1 = ? AND CLIid1 = ?', [$id, cli_id()]),
        'cgo_contracts_tb1'    => db_val('SELECT 1 FROM vw_contracts1 WHERE CTRid1 = ? AND CLIid1 = ?', [$id, cli_id()]),
        'coo_projects_tb1'     => db_val('SELECT 1 FROM coo_projects_tb1 p JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1 WHERE p.PRJid1 = ? AND v.CLIid1 = ?', [$id, cli_id()]),
    };
}

/** Client-visible files of a record (never Restricted). */
function visible_files(string $ref): array
{
    return db_all("SELECT FILid1, Kind1, Name1, Mime1, Size1, FILdate1, (Url1 IS NOT NULL) AS isLink FROM files_tb1 WHERE Ref1 = ? AND Visible1 = 1 AND Class1 <> 'Restricted' ORDER BY FILid1", [$ref]);
}

/** Client-visible notes of a record (never Internal), with the author's display name only. */
function visible_notes(string $ref): array
{
    return db_all("SELECT n.NOTid1, n.Type1, n.Body1, n.NOTdate1, u.Unamefull1 AS Author, (u.Utype1 = 'CLIENT') AS fromClient FROM notes_tb1 n JOIN users_tb1 u ON u.Uid1 = n.Uid1
                    WHERE n.Ref1 = ? AND n.Visible1 = 1 AND n.Type1 <> 'Internal' ORDER BY n.NOTid1", [$ref]);
}

function portal_note(string $ref, string $type, string $body): void
{
    $row = ['Uid1' => me_id(), 'Ref1' => $ref, 'Type1' => $type, 'Body1' => $body, 'Due1' => null, 'Visible1' => 1];
    audit('CREATE', 'notes_tb1:' . db_insert('notes_tb1', $row), null, $row);
}

/**
 * Assets of finished work: the deliverable link and the client-visible files of each task, by DLVid1. Only work that is verified
 * (Completed) or that was sent to the client for review: never a draft, never Restricted files.
 */
function work_assets(?int $prj = null): array
{
    $rows = db_all("SELECT d.DLVid1, d.PRJid1, d.Title1, d.Workstream1, d.Milestone1, d.Status1, d.Completed1, d.Url1, p.Code1 AS Project
                      FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1
                     WHERE v.CLIid1 = ? AND p.Status1 <> 'Cancelled' AND (d.Status1 = 'Completed' OR (d.Status1 = 'For Review' AND d.ClientReq1 = 1 AND EXISTS (SELECT 1 FROM notes_tb1 n
                           WHERE n.Ref1 = CONCAT('coo_deliverables_tb1:', d.DLVid1) AND n.Type1 = 'Review' AND n.Visible1 = 1 AND n.Body1 LIKE 'SENT FOR CLIENT ACCEPTANCE%')))" . ($prj ? ' AND p.PRJid1 = ?' : '') . '
                     ORDER BY d.Completed1 DESC, d.DLVid1 DESC LIMIT 300', $prj ? [cli_id(), $prj] : [cli_id()]);
    if (!$rows) {
        return [];
    }
    $files = [];
    foreach (db_all("SELECT FILid1, Ref1, Name1, FILdate1, Url1 FROM files_tb1 WHERE Visible1 = 1 AND Class1 <> 'Restricted' AND Ref1 IN (" . implode(',', array_fill(0, count($rows), '?')) . ') ORDER BY FILid1',
        array_map(fn ($r) => "coo_deliverables_tb1:{$r['DLVid1']}", $rows)) as $f) {
        $files[(int) explode(':', $f['Ref1'])[1]][] = $f;
    }
    $out = [];
    foreach ($rows as $r) {
        $id = (int) $r['DLVid1'];
        $own = $files[$id] ?? [];
        $links = $r['Url1'] && !in_array($r['Url1'], array_column($own, 'Url1'), true) ? [['url' => $r['Url1'], 'name' => 'Finished work']] : [];
        $r['assets'] = [...$links, ...array_map(fn ($f) => ['FILid1' => (int) $f['FILid1'], 'name' => $f['Name1'], 'isLink' => $f['Url1'] !== null], $own)];
        $r['added'] = max([(string) $r['Completed1'], ...array_map('strval', array_column($own, 'FILdate1'))]) ?: null;
        unset($r['Url1']);
        if ($r['assets']) {
            $out[$id] = $r;
        }
    }
    return $out;
}
