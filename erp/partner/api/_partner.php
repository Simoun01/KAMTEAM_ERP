<?php
// Partner portal - library (blocked from direct calls by api/.htaccess).
//  * The partner is ALWAYS found from cgo_partners_tb1.PortalUid1 = the session's Uid1. Every query is filtered by that
//    PTRid1, never by a request parameter. Another partner's record answers 404.
//  * Partners see their own term, referrals (client company and stage only), approved commission amounts, payouts and
//    plan payments. Never other partners' data (except the code / name / status of their own direct Co-Growth Partners),
//    never internal notes, never client contacts, never the attribution rule details of another partner.
declare(strict_types=1);

/** The signed-in partner record or 403. */
function partner_me(bool $fresh = false): array
{
    static $p = null;
    if ($p !== null && !$fresh) {
        return $p;
    }
    $u = require_login();
    require_perm('partner.access');
    $p = db_one('SELECT p.*, s.Code1 AS SponsorCode, s.Name1 AS SponsorName FROM cgo_partners_tb1 p LEFT JOIN cgo_partners_tb1 s ON s.PTRid1 = p.ParentPTRid1 WHERE p.PortalUid1 = ? LIMIT 1', [$u['Uid1']]);
    if (!$p) {
        json_error('THIS LOGIN IS NOT LINKED TO A GROWTH PARTNER // ASK YOUR KAM PARTNERSHIP COORDINATOR', 403);
    }
    if ($p['Status1'] === 'Inactive') {
        json_error('YOUR GROWTH PARTNER ACCOUNT IS INACTIVE // CONTACT YOUR KAM PARTNERSHIP COORDINATOR', 403);
    }
    return $p;
}

function ptr_me_id(): int
{
    return (int) partner_me()['PTRid1'];
}

/** Partner-facing fields only. */
function partner_public(array $p): array
{
    return array_intersect_key($p, array_flip(['PTRid1', 'Code1', 'Name1', 'Type1', 'Status1', 'Tier1', 'Activated1', 'Expires1', 'Kyc1', 'KycDate1', 'Verified1', 'SponsorCode', 'SponsorName']));
}

/** Reference text from a partner: a receipt / transfer id, never a card or full account number. */
function safe_reference(string $ref): void
{
    if (preg_match_all('/\d/', $ref) >= 8 && preg_match('/\d[\d \-]{6,}\d/', $ref)) {
        json_error('REFERENCE: USE THE TRANSFER OR TRANSACTION ID, NEVER A CARD OR FULL ACCOUNT NUMBER // LAST 4 DIGITS AT MOST', 422);
    }
    if (card_scan($ref) || secret_scan($ref)) {
        json_error('REFERENCE LOOKS LIKE A CARD NUMBER OR A PASSWORD // NEVER SEND THOSE', 422);
    }
}
