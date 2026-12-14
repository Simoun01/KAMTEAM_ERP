<?php
// KAM ERP shared library - who may have a client portal login. A prospect gets one after the first good
// call (the deal moved on from New), to read and sign the proposal and contract there; a signed client keeps it. Used by CGO (request) and CTO (create the login).
declare(strict_types=1);

const CLIENT_LIVE = ['Onboarding', 'Active', 'Paused'];

function client_portal_allowed(int $cliId, string $status): bool
{
    return in_array($status, CLIENT_LIVE, true)
        || (bool) db_val("SELECT 1 FROM cgo_deals_tb1 WHERE CLIid1 = ? AND Stage1 NOT IN ('New','Closed Lost') LIMIT 1", [$cliId]);
}

/** The contact who uses the portal: one with a login, else the primary contact with an email. */
function client_portal_contact(int $cliId): ?array
{
    $n = db_one('SELECT CNTid1, Name1, Email1, PortalUid1 FROM cgo_contacts_tb1 WHERE CLIid1 = ? ORDER BY (PortalUid1 IS NULL), (Email1 IS NULL), Primary1 DESC, CNTid1 LIMIT 1', [$cliId]);
    return $n ? ['CNTid1' => (int) $n['CNTid1'], 'Name1' => $n['Name1'], 'hasEmail' => !empty($n['Email1']), 'linked' => !empty($n['PortalUid1'])] : null;
}
