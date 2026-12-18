<?php
// CGO Growth Desk - 05 // GROWTH PARTNERSHIP (cgo_partners_tb1). Registration by the Partnership Coordinator
// (Code1 = Partner ID / referral code, Type1, sponsor ParentPTRid1 for Co-Growth Partners, CLIid1 if the partner is
// also a client) -> VERIFY (CGO) -> Active after onboarding. Referral attribution is checked per deal (see attribution()).
// Partner statements are read-only from cfo_commissions_tb1: an amount is shown only after the CFO approved it.
// P06 client commission systems are COO delivery work and never mixed with this internal program.
// v1.3 Growth Partner Program: going Active starts the Basic term (3 months, shared/partner_program.php);
// KYC decision (Government ID uploaded in the Partner portal, Restricted); PARTNER PORTAL ACCESS -> ACCESS_GRANT to the CTO;
// Unlimited tier for KAM staff only (CGO). Standard plan payments are verified by Finance (CFO 03 PAYMENTS).
declare(strict_types=1);
const APP_SYSTEM = 'cgo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cgo.php';

$user = require_login();

/** Partner status moves: [to => permission]. */
const PTR_MOVES = [
    'Pending' => ['Verified' => 'cgo.partners.verify', 'Inactive' => 'cgo.partners.manage'],
    'Verified' => ['Active' => 'cgo.partners.manage', 'Inactive' => 'cgo.partners.manage'],
    'Active' => ['Inactive' => 'cgo.partners.manage'],
    'Inactive' => ['Active' => 'cgo.partners.verify'],
];

function ptr_get(int $id): array
{
    return db_one('SELECT p.*, s.Code1 AS SponsorCode, s.Name1 AS SponsorName, c.Code1 AS ClientCode, c.Company1 AS ClientCompany, u.Unamefull1 AS CreatedBy
                     FROM cgo_partners_tb1 p LEFT JOIN cgo_partners_tb1 s ON s.PTRid1 = p.ParentPTRid1 LEFT JOIN cgo_clients_tb1 c ON c.CLIid1 = p.CLIid1 JOIN users_tb1 u ON u.Uid1 = p.Uid1
                    WHERE p.PTRid1 = ?', [$id]) ?? json_error('PARTNER NOT FOUND', 404);
}

function ptr_rules(): array
{
    return ['Name1' => ['str', 150, true], 'Type1' => ['enum', PTR_TYPES, true], 'ParentPTRid1' => ['int', 1, null, false], 'CLIid1' => ['int', 1, null, false],
        'Contact1' => ['str', 150, false], 'Email1' => ['email', false], 'Phone1' => ['str', 30, false]];
}

/** Every partner that is not a Co-Growth Partner (Growth Partner, Agency) hangs directly under KAM's main account. */
function ptr_place(array $v): array
{
    if (isset($v['Type1']) && $v['Type1'] !== 'Co-Growth Partner') {
        $v['ParentPTRid1'] = ptr_main() ? (int) ptr_main()['PTRid1'] : null;
    }
    return $v;
}

function not_main(array $p): void
{
    if (ptr_is_main($p)) {
        json_error('KAM-PTR-000 IS KAM TEAM\'S INTERNAL MAIN ACCOUNT (TOP OF THE TREE) // IT IS ALWAYS ACTIVE AND IS NOT EDITED', 409);
    }
}

function check_ptr(array $v, int $self = 0): void
{
    // Tree rules (kt_refferal): a Growth Partner sits directly under KAM's main account (KAM-PTR-000); a Co-Growth
    // Partner sits under the partner who recruited it - any Verified / Active partner, at any level, never itself
    // and never one of its own downline (no loops).
    $type = $v['Type1'];
    $parent = $v['ParentPTRid1'] ?? null;
    $main = ptr_main();
    if ($type === 'Co-Growth Partner') {
        if (!$parent || ($main && $parent === (int) $main['PTRid1'])) {
            json_error('A CO-GROWTH PARTNER NEEDS ITS SPONSOR (THE PARTNER WHO RECRUITED IT) // NO SPONSOR = GROWTH PARTNER UNDER THE MAIN ACCOUNT', 422);
        }
        if ($parent === $self) {
            json_error('A PARTNER CANNOT SPONSOR ITSELF', 422);
        }
        $s = db_one('SELECT Status1 FROM cgo_partners_tb1 WHERE PTRid1 = ?', [$parent]) ?? json_error('SPONSOR NOT FOUND', 404);
        if (!in_array($s['Status1'], ['Verified', 'Active'], true)) {
            json_error('THE SPONSOR MUST BE A VERIFIED OR ACTIVE PARTNER', 422);
        }
        for ($up = $parent, $n = 0; $self && $up && $n < 100; $n++) {    // the sponsor may not sit below this partner
            $up = (int) db_val('SELECT ParentPTRid1 FROM cgo_partners_tb1 WHERE PTRid1 = ?', [$up]);
            if ($up === $self) {
                json_error('THAT SPONSOR IS IN THIS PARTNER\'S OWN DOWNLINE // PICK SOMEONE ABOVE OR BESIDE IT', 422);
            }
        }
    } elseif ($parent && !($main && $parent === (int) $main['PTRid1'])) {
        json_error('A GROWTH PARTNER SITS DIRECTLY UNDER THE KAM MAIN ACCOUNT // CHOOSE CO-GROWTH PARTNER TO GIVE IT A SPONSOR', 422);
    }
    if (!empty($v['CLIid1'])) {
        if (!db_val('SELECT 1 FROM cgo_clients_tb1 WHERE CLIid1 = ?', [$v['CLIid1']])) {
            json_error('CLIENT NOT FOUND', 404);
        }
        if (db_val('SELECT 1 FROM cgo_partners_tb1 WHERE CLIid1 = ? AND PTRid1 <> ?', [$v['CLIid1'], $self])) {
            json_error('THIS CLIENT ALREADY HAS A PARTNER ACCOUNT // DUPLICATE ACCOUNTS ARE BLOCKED', 409);
        }
    }
    if (!empty($v['Email1']) && db_val('SELECT 1 FROM cgo_partners_tb1 WHERE LOWER(Email1) = LOWER(?) AND PTRid1 <> ?', [$v['Email1'], $self])) {
        json_error('ANOTHER PARTNER USES THIS EMAIL // DUPLICATE ACCOUNTS ARE BLOCKED', 409);
    }
}

/** Commission lines of a partner; amounts only once the CFO approved them. */
function statement(int $ptr): array
{
    $rows = db_all("SELECT m.COMid1, m.Type1, m.PayAs1, m.Status1, m.Amount1, m.PaidOn1, m.COMdate1, i.No1 AS InvoiceNo, i.Type1 AS InvoiceType, v.Company1, v.No1 AS ContractNo
                      FROM cfo_commissions_tb1 m JOIN cfo_invoices_tb1 i ON i.INVid1 = m.INVid1 JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1
                     WHERE m.PTRid1 = ? AND m.Type1 IN ('Outright','Uni-Level') AND m.Status1 <> 'Rejected' ORDER BY m.COMdate1", [$ptr]);
    $tot = ['approved' => '0.00', 'paid' => '0.00', 'pending' => 0];
    foreach ($rows as &$r) {
        if (in_array($r['Status1'], ['Approved', 'Paid'], true)) {
            $tot['approved'] = (string) db_val('SELECT CAST(? AS DECIMAL(18,2)) + CAST(? AS DECIMAL(18,2))', [$tot['approved'], $r['Amount1']]);
            if ($r['Status1'] === 'Paid') {
                $tot['paid'] = (string) db_val('SELECT CAST(? AS DECIMAL(18,2)) + CAST(? AS DECIMAL(18,2))', [$tot['paid'], $r['Amount1']]);
            }
        } else {
            $r['Amount1'] = null; // never show a promised amount before the CFO approves it
            $tot['pending']++;
        }
    }
    unset($r);
    return ['rows' => $rows, 'totals' => $tot];
}

try {
    $a = action(['list', 'get', 'statement', 'tree'], ['create', 'update', 'status', 'kyc_decide', 'kyc_upload', 'portal_request', 'tier_unlimited']);
    $in = input();

    switch ($a) {
        case 'list':
            require_perm('cgo.partners.view');
            $p = list_paging(['code' => 'p.Code1', 'name' => 'p.Name1', 'type' => 'p.Type1', 'status' => 'p.Status1', 'created' => 'p.PTRdate1', 'referrals' => 'referrals'], 'p.Code1');
            $w = ['1 = 1'];
            $params = [];
            if ($qq = trim((string) q('q', ''))) {
                $w[] = '(p.Code1 LIKE ? OR p.Name1 LIKE ?)';
                array_push($params, "%$qq%", "%$qq%");
            }
            foreach (['Status1' => PTR_STATUSES, 'Type1' => PTR_TYPES] as $f => $allowed) {
                if (in_array(q($f), $allowed, true)) {
                    $w[] = "p.$f = ?";
                    $params[] = q($f);
                }
            }
            ptr_sweep();
            if (in_array(q('term'), ['expiring', 'grace', 'terminated'], true)) {
                $w[] = q('term') === 'expiring' ? "p.Tier1 IN ('Basic','Standard') AND p.Expires1 BETWEEN NOW() AND DATE_ADD(NOW(), INTERVAL 7 DAY)"
                    : (q('term') === 'grace' ? "p.Tier1 IN ('Basic','Standard') AND p.Expires1 < NOW() AND NOW() <= DATE_ADD(p.Expires1, INTERVAL IF(p.Tier1 = 'Standard', 30, 7) DAY)"
                    : "p.Tier1 IN ('Basic','Standard') AND NOW() > DATE_ADD(p.Expires1, INTERVAL IF(p.Tier1 = 'Standard', 30, 7) DAY)");
            }
            if (q('kyc') === 'Submitted') {
                $w[] = "p.Kyc1 = 'Submitted'";
            }
            $out = paged("p.PTRid1, p.Code1, p.Name1, p.Type1, p.Status1, p.Verified1, p.ParentPTRid1, s.Code1 AS SponsorCode, p.CLIid1, c.Company1 AS ClientCompany, p.PTRdate1,
                            p.Tier1, p.Expires1, p.Kyc1, (p.PortalUid1 IS NOT NULL) AS portal,
                            (SELECT COUNT(*) FROM cgo_deals_tb1 d WHERE d.PTRid1 = p.PTRid1) AS referrals,
                            (SELECT COUNT(*) FROM cgo_deals_tb1 d WHERE d.PTRid1 = p.PTRid1 AND d.Stage1 = 'Closed Won') AS won",
                'FROM cgo_partners_tb1 p LEFT JOIN cgo_partners_tb1 s ON s.PTRid1 = p.ParentPTRid1 LEFT JOIN cgo_clients_tb1 c ON c.CLIid1 = p.CLIid1 WHERE ' . implode(' AND ', $w), $params, $p);
            foreach ($out['rows'] as &$r) {
                $r['term'] = ptr_state($r);
            }
            unset($r);
            $out['counts'] = db_one("SELECT SUM(Kyc1 = 'Submitted') AS kyc,
                                            SUM(Tier1 IN ('Basic','Standard') AND Expires1 BETWEEN NOW() AND DATE_ADD(NOW(), INTERVAL 7 DAY)) AS expiring,
                                            SUM(Tier1 IN ('Basic','Standard') AND Expires1 < NOW() AND NOW() <= DATE_ADD(Expires1, INTERVAL IF(Tier1 = 'Standard', 30, 7) DAY)) AS grace
                                       FROM cgo_partners_tb1");
            json_out($out);

        case 'tree':
            // VIEW TREE: a partner's downline, or (no id) the whole tree from KAM's main account.
            require_perm('cgo.partners.view');
            ptr_sweep();
            $root = q_int('id') ?: (ptr_main()['PTRid1'] ?? 0);
            $tree = $root ? ptr_tree((int) $root) : null;
            if (!$tree) {
                json_error('NO TREE // RUN sql/migrations/2026-12-12_partner_main_account.sql TO CREATE THE MAIN ACCOUNT', 404);
            }
            json_out(['tree' => $tree]);

        case 'get':
            require_perm('cgo.partners.view');
            $p = ptr_get(req_id());
            $deals = db_all('SELECT d.*, c.Company1, u.Unamefull1 AS OwnerName FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 JOIN users_tb1 u ON u.Uid1 = d.OwnerUid1 WHERE d.PTRid1 = ? ORDER BY d.DEALdate1 DESC', [$p['PTRid1']]);
            $p['referrals'] = array_map(function ($d) {
                $att = attribution($d);
                return ['DEALid1' => $d['DEALid1'], 'Title1' => $d['Title1'], 'Company1' => $d['Company1'], 'Stage1' => $d['Stage1'], 'Value1' => $d['Value1'], 'Referred1' => $d['Referred1'],
                    'Closed1' => $d['Closed1'], 'WhiteLabel1' => $d['WhiteLabel1'], 'OwnerName' => $d['OwnerName'], 'valid' => $att['valid'], 'label' => $att['label'], 'rules' => $att['rules']];
            }, $deals);
            $p['coGrowth'] = db_all('SELECT PTRid1, Code1, Name1, Status1 FROM cgo_partners_tb1 WHERE ParentPTRid1 = ? ORDER BY Code1', [$p['PTRid1']]);
            $p['statement'] = statement((int) $p['PTRid1']);
            $p['moves'] = array_keys(array_filter(PTR_MOVES[$p['Status1']] ?? [], fn ($perm) => can($perm)));
            $p['term'] = ptr_term_view($p);
            $p['ledger'] = db_all('SELECT t.PTMid1, t.Kind1, t.Tier1, t.Ref1, t.Amount1, t.Method1, t.Reference1, t.Paid1, t.Before1, t.After1, t.Status1, t.Note1, t.PTMdate1, a.Unamefull1 AS ApprovedBy
                                     FROM cgo_partner_terms_tb1 t LEFT JOIN users_tb1 a ON a.Uid1 = t.ApproveUid1 WHERE t.PTRid1 = ? ORDER BY t.PTMid1 DESC', [$p['PTRid1']]);
            $p['kycFiles'] = can('cgo.partners.verify') || can('cgo.partners.manage') ? kyc_files('cgo_partners_tb1:' . $p['PTRid1'], (string) $p['Kyc1'], true) : [];
            $p['kycRejections'] = kyc_rejections('cgo_partners_tb1:' . $p['PTRid1']);
            $p['KycBy'] = $p['KycUid1'] ? db_val('SELECT Unamefull1 FROM users_tb1 WHERE Uid1 = ?', [$p['KycUid1']]) : null;
            $p['portalTask'] = task_latest('ACCESS_GRANT', 'cgo_partners_tb1:' . $p['PTRid1'])['Status1'] ?? null;
            $p['payouts'] = db_all('SELECT POUid1, Gross1, Net1, Method1, Status1, PaidOn1, POUdate1 FROM cfo_payouts_tb1 WHERE PTRid1 = ? ORDER BY POUid1 DESC LIMIT 20', [$p['PTRid1']]);
            $p['canUnlimited'] = is_role('CGO') && $p['Tier1'] !== 'Unlimited' && $p['Email1']
                && (bool) db_val("SELECT 1 FROM users_tb1 WHERE LOWER(Uemail1) = LOWER(?) AND Ustats1 = 'Active' AND Utype1 NOT IN ('CLIENT','PARTNER')", [$p['Email1']]);
            json_out($p);

        case 'statement':
            require_perm('cgo.partners.view');
            $p = ptr_get(req_id());
            audit('PRINT', 'cgo_partners_tb1:' . $p['PTRid1'], null, ['statement' => true]);
            json_out(['partner' => array_intersect_key($p, array_flip(['PTRid1', 'Code1', 'Name1', 'Type1', 'Status1', 'Verified1', 'SponsorCode', 'SponsorName'])), 'printed' => date('Y-m-d')] + statement((int) $p['PTRid1']));

        case 'create':
            require_perm('cgo.partners.manage');
            $v = ptr_place(validate($in, ptr_rules()));
            check_ptr($v);
            claims_guard(['Name' => $v['Name1']]);
            $out = db_tx(function () use ($v) {
                $row = $v + ['Uid1' => me_id(), 'Code1' => next_code('cgo_partners_tb1', 'Code1', 'KAM-PTR-', 3), 'Status1' => 'Pending'];
                $id = db_insert('cgo_partners_tb1', $row);
                audit('CREATE', "cgo_partners_tb1:$id", null, $row);
                return ['PTRid1' => $id, 'Code1' => $row['Code1']];
            });
            json_out($out + ['message' => 'PARTNER ' . $out['Code1'] . ' REGISTERED // PENDING VERIFICATION']);

        case 'update':
            require_perm('cgo.partners.manage');
            $p = ptr_get(req_id());
            not_main($p);
            $v = validate($in, ptr_rules(), true);
            if (($v['Type1'] ?? $p['Type1']) !== 'Co-Growth Partner') {
                $v = ptr_place($v + ['Type1' => $p['Type1']]);
            }
            $merged = $v + $p;
            check_ptr(['Type1' => $merged['Type1'], 'ParentPTRid1' => $merged['ParentPTRid1'] ? (int) $merged['ParentPTRid1'] : null, 'CLIid1' => $v['CLIid1'] ?? null, 'Email1' => $v['Email1'] ?? null], (int) $p['PTRid1']);
            if ($v) {
                db_update('cgo_partners_tb1', 'PTRid1', (int) $p['PTRid1'], $v);
                audit('UPDATE', 'cgo_partners_tb1:' . $p['PTRid1'], array_intersect_key($p, $v), $v);
            }
            json_out(['changed' => count($v)]);

        case 'status':
            require_any(['cgo.partners.manage', 'cgo.partners.verify']);
            $p = ptr_get(req_id());
            not_main($p);
            $v = validate($in, ['Status1' => ['enum', PTR_STATUSES, true], 'Note1' => ['text', 500, false]]);
            ptr_not_application($p);
            $perm = PTR_MOVES[$p['Status1']][$v['Status1']] ?? null;
            if (!$perm) {
                json_error("PARTNER IS {$p['Status1']} // CANNOT MOVE TO {$v['Status1']}", 409);
            }
            require_perm($perm);
            if ($v['Status1'] === 'Verified' && (int) $p['Uid1'] === me_id() && !is_role('CGO')) {
                json_error('YOU REGISTERED THIS PARTNER // ANOTHER PERSON VERIFIES IT', 403);
            }
            if ($v['Status1'] === 'Inactive' && empty($v['Note1'])) {
                json_error('GIVE THE REASON FOR DEACTIVATING', 422);
            }
            $upd = ['Status1' => $v['Status1']] + ($v['Status1'] === 'Verified' ? ['Verified1' => date('Y-m-d')] : []);
            $term = db_tx(function () use ($p, $upd, $v) {
                db_update('cgo_partners_tb1', 'PTRid1', (int) $p['PTRid1'], $upd);
                audit($v['Status1'] === 'Verified' ? 'APPROVE' : 'STATUS', 'cgo_partners_tb1:' . $p['PTRid1'], ['Status1' => $p['Status1']], $upd + (empty($v['Note1']) ? [] : ['why' => $v['Note1']]));
                return $v['Status1'] === 'Active' ? ptr_activate_basic((int) $p['PTRid1']) : null; // first activation starts the Basic term
            });
            json_out(['Status1' => $v['Status1'], 'message' => 'PARTNER ' . strtoupper($v['Status1']) . ($term ? ' // BASIC TERM STARTED (3 MONTHS)' : '')]);

        case 'kyc_decide':
            // ID verification (Manual sec 5): the partner uploads a Government ID in the Partner portal (Restricted file);
            // the CGO team approves it before the first payout. Images stay Restricted; the decision is audited.
            require_perm('cgo.partners.verify');
            $p = ptr_get(req_id());
            ptr_not_application($p);
            $v = validate($in, ['Decision1' => ['enum', ['Approved', 'Rejected'], true], 'Note1' => ['text', 500, false]]);
            if ($p['Kyc1'] !== 'Submitted') {
                json_error("ID VERIFICATION IS {$p['Kyc1']} // NOTHING TO DECIDE", 409);
            }
            if ($p['PortalUid1'] && (int) $p['PortalUid1'] === me_id()) {
                json_error('NOBODY VERIFIES THEIR OWN ID', 403);
            }
            // Whoever uploaded the ID for the partner does not also approve it (one-person mode excepted).
            $sentBy = db_val("SELECT Uid1 FROM audit_tb1 WHERE Ref1 = ? AND Action1 = 'KYC' ORDER BY AUDid1 DESC LIMIT 1", ['cgo_partners_tb1:' . $p['PTRid1']]);
            if ($v['Decision1'] === 'Approved' && (int) $sentBy === me_id() && !one_person()) {
                json_error('YOU UPLOADED THIS ID // ANOTHER PARTNER MANAGER APPROVES IT', 403);
            }
            if ($v['Decision1'] === 'Rejected' && empty($v['Note1'])) {
                json_error('TELL THE PARTNER WHY (E.G. BLURRED, EXPIRED, NAME DOES NOT MATCH)', 422);
            }
            if (!db_val("SELECT 1 FROM files_tb1 WHERE Ref1 = ? AND Kind1 = 'Government ID'", ['cgo_partners_tb1:' . $p['PTRid1']])) {
                json_error('NO ID FILE ON THIS PARTNER', 409);
            }
            $upd = ['Kyc1' => $v['Decision1'], 'KycUid1' => me_id(), 'KycDate1' => date('Y-m-d H:i:s')];
            db_tx(function () use ($p, $upd, $v) {
                db_update('cgo_partners_tb1', 'PTRid1', (int) $p['PTRid1'], $upd);
                audit($v['Decision1'] === 'Approved' ? 'APPROVE' : 'REJECT', 'cgo_partners_tb1:' . $p['PTRid1'], ['Kyc1' => $p['Kyc1']], $upd + ['why' => $v['Note1'] ?? null]);
                if (!empty($v['Note1'])) {
                    db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => 'cgo_partners_tb1:' . $p['PTRid1'], 'Type1' => 'Comment', 'Body1' => 'ID VERIFICATION ' . strtoupper($v['Decision1']) . ': ' . $v['Note1'], 'Visible1' => 1]);
                }
                // the waiting ID check leaves the CGO queue
                foreach (db_all("SELECT TSKid1 FROM tasks_tb1 WHERE Type1 = 'KYC_CHECK' AND Ref1 = ? AND Status1 = 'Open'", ['cgo_partners_tb1:' . $p['PTRid1']]) as $t) {
                    task_set_status((int) $t['TSKid1'], 'Done', 'ID ' . strtoupper($v['Decision1']));
                }
            });
            json_out(['Kyc1' => $v['Decision1'], 'message' => 'ID VERIFICATION ' . strtoupper($v['Decision1'])]);

        case 'kyc_upload':
            // The partner sent their ID (first time or again after a rejection) by email or in person: a partner manager
            // uploads it here. It then waits for review like one sent from the Partner portal.
            if (!can('cgo.partners.manage') && !can('cgo.partners.verify')) {
                json_error('FORBIDDEN', 403);
            }
            $p = ptr_get(req_id());
            ptr_not_application($p);
            $fid = ptr_kyc_receive($p, true);
            json_out(['FILid1' => $fid, 'message' => 'ID UPLOADED // WAITING FOR REVIEW' . (one_person() ? '' : ' BY ANOTHER PARTNER MANAGER')]);

        case 'portal_request':
            // Same route as client portal access: CGO asks, the CTO creates the PARTNER login and links it.
            require_perm('cgo.partners.manage');
            $p = ptr_get(req_id());
            not_main($p);
            $ref = 'cgo_partners_tb1:' . $p['PTRid1'];
            if ($p['PortalUid1']) {
                json_error('THIS PARTNER ALREADY HAS PARTNER PORTAL ACCESS', 409);
            }
            if (!$p['Email1']) {
                json_error('ADD THE PARTNER EMAIL FIRST // THE PORTAL LOGIN IS THE EMAIL', 422);
            }
            if (!in_array($p['Status1'], ['Verified', 'Active'], true)) {
                json_error("PARTNER IS {$p['Status1']} // PORTAL ACCESS IS FOR VERIFIED OR ACTIVE PARTNERS", 409);
            }
            if (task_open_exists('ACCESS_GRANT', $ref)) {
                json_error('A PARTNER PORTAL REQUEST IS ALREADY OPEN', 409);
            }
            $tid = db_tx(fn () => task_create('ACCESS_GRANT', 'cto', $ref, "PARTNER PORTAL ACCESS // {$p['Code1']} {$p['Name1']}", null, 'CTO',
                add_business_days(date('Y-m-d H:i:s'), 2), null, 'PARTNER role, Partner portal only. Login email is on the partner record (cgo_partners_tb1). Create the user, then LINK PARTNER LOGIN → on this task. Requested by ' . $user['Unamefull1'] . '.'));
            json_out(['TSKid1' => $tid, 'message' => 'PARTNER PORTAL ACCESS REQUESTED // ACCESS_GRANT SENT TO THE CTO']);

        case 'tier_unlimited':
            // Unlimited never expires and belongs to KAM staff alone (Manual sec 4 / referral app TIER_UNLIMITED).
            if (!is_role('CGO')) {
                json_error('ONLY THE CGO GRANTS THE UNLIMITED TIER', 403);
            }
            $p = ptr_get(req_id());
            $v = validate($in, ['Note1' => ['text', 500, true]]);
            if ($p['Tier1'] === 'Unlimited') {
                json_error('ALREADY UNLIMITED', 409);
            }
            if (!$p['Email1'] || !db_val("SELECT 1 FROM users_tb1 WHERE LOWER(Uemail1) = LOWER(?) AND Ustats1 = 'Active' AND Utype1 NOT IN ('CLIENT','PARTNER')", [$p['Email1']])) {
                json_error('UNLIMITED IS FOR KAM STAFF ONLY // THE PARTNER EMAIL MUST BE AN ACTIVE STAFF ACCOUNT EMAIL', 409);
            }
            if ($p['Status1'] !== 'Active') {
                json_error('ACTIVATE THE PARTNER FIRST', 409);
            }
            db_tx(function () use ($p, $v) {
                $locked = ptr_lock((int) $p['PTRid1']);
                ptr_term_write($locked, 'Unlimited', 'Unlimited', null, null, 'Unlimited (KAM staff): ' . $v['Note1']);
            });
            json_out(['Tier1' => 'Unlimited', 'message' => 'UNLIMITED TIER SET // NEVER EXPIRES']);
    }
} catch (Throwable $e) {
    fail_server($e);
}
