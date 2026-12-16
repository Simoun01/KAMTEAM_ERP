<?php
// CGO Growth Desk - 01 // CLIENTS. The client record is the KT-ONB-001 Client Information Form; contacts carry the
// preferred channel, time zone, decision maker and billing contact. Duplicate check (Company1, Legal1, email domain)
// before a client is created. REQUEST PORTAL ACCESS -> ACCESS_GRANT task to the CTO (Ref cgo_contacts_tb1:<id>).
// Delivery (coo_projects_tb1) and Billing (cfo_invoices_tb1) tabs are read-only summaries.
declare(strict_types=1);
const APP_SYSTEM = 'cgo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cgo.php';

$user = require_login();

/** Manual client status moves (Former is set when the last contract ends; Onboarding when a contract is signed). */
const CLIENT_MOVES = ['Onboarding' => ['Active'], 'Active' => ['Paused'], 'Paused' => ['Active']];

function client_rules(): array
{
    return [
        'Company1' => ['str', 150, true], 'Legal1' => ['str', 150, false], 'RegNo1' => ['str', 60, false], 'Industry1' => ['enum', INDUSTRIES, true],
        'Size1' => ['enum', SIZES, false], 'Website1' => ['url', false], 'Address1' => ['text', 300, false], 'Country1' => ['str', 60, false],
        'Timezone1' => ['str', 50, false], 'Currency1' => ['enum', ['USD', 'PHP', 'AUD', 'CAD', 'GBP', 'EUR', 'SGD'], false], 'Tax1' => ['str', 100, false],
        'Regulated1' => ['bool'], 'AiLimit1' => ['text', 300, false], 'AcctUid1' => ['int', 1, null, false],
    ];
}

function contact_rules(): array
{
    return [
        'Name1' => ['str', 150, true], 'Title1' => ['str', 100, false], 'Email1' => ['email', false], 'Phone1' => ['str', 30, false],
        'Channel1' => ['enum', CHANNELS, false], 'Timezone1' => ['str', 50, false], 'Primary1' => ['bool'], 'Decision1' => ['bool'], 'Billing1' => ['bool'],
    ];
}

function check_acct(?int $uid): void
{
    if ($uid && !db_val("SELECT 1 FROM users_tb1 WHERE Uid1 = ? AND (Utype1 IN ('ACCTMGR','CGO') OR (Utype1 = 'CEO' AND Upermission1 LIKE '%\"cgo.oneperson\"%')) AND Ustats1 = 'Active'", [$uid])) {
        json_error('ACCOUNT MANAGER MUST BE AN ACTIVE ACCTMGR USER', 422);
    }
}

/** One primary / one billing contact per client: setting a flag clears it on the others. */
function exclusive_flags(int $cli, int $cnt, array $v): void
{
    foreach (['Primary1', 'Billing1'] as $f) {
        if (!empty($v[$f])) {
            db_exec("UPDATE cgo_contacts_tb1 SET $f = 0 WHERE CLIid1 = ? AND CNTid1 <> ?", [$cli, $cnt]);
        }
    }
}

try {
    $a = action(['list', 'get', 'dupcheck', 'options'], ['create', 'update', 'status', 'contact_create', 'contact_update', 'portal_request']);
    $in = input();

    switch ($a) {
        case 'options':
            require_any(['cgo.clients.view', 'cgo.pipeline.view', 'cgo.proposals.view', 'cgo.partners.view']);
            json_out([
                'industries' => INDUSTRIES, 'sizes' => SIZES, 'statuses' => CLIENT_STATUSES, 'channels' => CHANNELS, 'sources' => SOURCES, 'stages' => STAGES,
                'dealTypes' => DEAL_TYPES, 'lostReasons' => LOST_REASONS,
                'acctMgrs' => db_all("SELECT Uid1, Unamefull1 FROM users_tb1 WHERE Utype1 = 'ACCTMGR' AND Ustats1 = 'Active' ORDER BY Unamefull1"),
                'owners' => db_all("SELECT Uid1, Unamefull1 FROM users_tb1 WHERE (Utype1 IN ('SALES','CGO') OR (Utype1 = 'CEO' AND Upermission1 LIKE '%\"cgo.oneperson\"%')) AND Ustats1 = 'Active' ORDER BY Unamefull1"),
                'services' => db_all('SELECT SRVid1, Code1, Name1, Setup1, Monthly1, Division1, Active1 FROM cgo_services_tb1 ORDER BY Code1'),
                'partners' => db_all("SELECT PTRid1, Code1, Name1, Type1, Status1 FROM cgo_partners_tb1 WHERE Status1 IN ('Verified','Active') AND Code1 <> '" . PTR_MAIN_CODE . "' ORDER BY Code1"),
                'probabilities' => array_combine(STAGES, array_map('stage_prob', STAGES)),
            ]);

        case 'list':
            require_perm('cgo.clients.view');
            $p = list_paging(['code' => 'c.Code1', 'company' => 'c.Company1', 'industry' => 'c.Industry1', 'status' => 'c.Status1', 'mrr' => 'mrr', 'created' => 'c.CLIdate1'], 'c.Company1');
            [$sc, $sp] = client_scope('c');
            $w = [$sc];
            $params = $sp;
            if ($qq = trim((string) q('q', ''))) {
                $w[] = '(c.Company1 LIKE ? OR c.Legal1 LIKE ? OR c.Code1 LIKE ?)';
                array_push($params, "%$qq%", "%$qq%", "%$qq%");
            }
            foreach (['Status1' => CLIENT_STATUSES, 'Industry1' => INDUSTRIES] as $f => $allowed) {
                if (in_array(q($f), $allowed, true)) {
                    $w[] = "c.$f = ?";
                    $params[] = q($f);
                }
            }
            if ($acct = q_int('AcctUid1')) {
                $w[] = 'c.AcctUid1 = ?';
                $params[] = $acct;
            }
            if (q('Regulated1') === '1') {
                $w[] = 'c.Regulated1 = 1';
            }
            json_out(paged(
                "c.CLIid1, c.Code1, c.Company1, c.Industry1, c.Country1, c.Status1, c.Regulated1, c.AcctUid1, a.Unamefull1 AS AcctName, p.Code1 AS PartnerCode,
                 (SELECT COALESCE(SUM(v.MRR1), 0) FROM vw_contracts1 v WHERE v.CLIid1 = c.CLIid1 AND v.Status1 = 'Signed' AND (v.End1 IS NULL OR v.End1 >= CURDATE())) AS mrr,
                 (SELECT COUNT(*) FROM cgo_deals_tb1 d WHERE d.CLIid1 = c.CLIid1 AND d.Stage1 NOT IN ('Closed Won','Closed Lost')) AS openDeals",
                'FROM cgo_clients_tb1 c LEFT JOIN users_tb1 a ON a.Uid1 = c.AcctUid1 LEFT JOIN cgo_partners_tb1 p ON p.PTRid1 = c.PTRid1 WHERE ' . implode(' AND ', $w),
                $params,
                $p
            ));

        case 'get':
            require_perm('cgo.clients.view');
            $c = client_get(req_id());
            $id = (int) $c['CLIid1'];
            [$ds, $dp] = deal_scope('d', 'c');
            $c['contacts'] = db_all('SELECT n.*, pu.Uname1 AS PortalLogin, (SELECT t.Status1 FROM tasks_tb1 t WHERE t.Type1 = \'ACCESS_GRANT\' AND t.Ref1 = CONCAT(\'cgo_contacts_tb1:\', n.CNTid1) ORDER BY t.TSKid1 DESC LIMIT 1) AS PortalTask
                                      FROM cgo_contacts_tb1 n LEFT JOIN users_tb1 pu ON pu.Uid1 = n.PortalUid1 WHERE n.CLIid1 = ? ORDER BY n.Primary1 DESC, n.Name1', [$id]);
            $c['deals'] = db_all("SELECT d.DEALid1, d.Title1, d.Type1, d.Source1, d.Stage1, d.Value1, d.MRR1, d.Prob1, d.Expected1, d.Closed1, d.PTRid1, u.Unamefull1 AS OwnerName
                                    FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 JOIN users_tb1 u ON u.Uid1 = d.OwnerUid1 WHERE d.CLIid1 = ? AND $ds ORDER BY d.DEALdate1 DESC", array_merge([$id], $dp));
            if (can('cgo.proposals.view')) {
                $c['proposals'] = db_all("SELECT p.PROid1, p.DEALid1, p.Version1, p.Title1, p.Status1, p.Total1, p.Valid1, p.Sent1, p.Decided1 FROM cgo_proposals_tb1 p
                                            JOIN cgo_deals_tb1 d ON d.DEALid1 = p.DEALid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE d.CLIid1 = ? AND p.Status1 <> 'Deleted' AND $ds ORDER BY p.PROid1 DESC", array_merge([$id], $dp));
            }
            if (can('cgo.contracts.view')) {
                $c['contracts'] = db_all('SELECT v.CTRid1, v.No1, v.Status1, v.Start1, v.End1, v.Setup1, v.MRR1, v.Total1, v.Signed1, v.EndReason1, v.Activation1 FROM vw_contracts1 v WHERE v.CLIid1 = ? ORDER BY v.CTRid1 DESC', [$id]);
            }
            $c['partner'] = $c['PTRid1'] ? db_one('SELECT PTRid1, Code1, Name1, Type1, Status1, Verified1 FROM cgo_partners_tb1 WHERE PTRid1 = ?', [$c['PTRid1']]) : null;
            $c['isPartner'] = db_one('SELECT PTRid1, Code1, Name1, Type1, Status1 FROM cgo_partners_tb1 WHERE CLIid1 = ?', [$id]);
            // Delivery and billing are read-only; Sales users never see client delivery systems (KT-IT-003)
            if (!is_role('SALES') || cgo_sees_all()) {
                $c['delivery'] = db_all('SELECT pr.PRJid1, pr.Code1, pr.Name1, pr.Package1, pr.Status1, pr.Health1, pr.Start1, pr.Due1, pr.Delivered1, u.Unamefull1 AS PmName
                                           FROM coo_projects_tb1 pr JOIN vw_contracts1 v ON v.CTRid1 = pr.CTRid1 LEFT JOIN users_tb1 u ON u.Uid1 = pr.PmUid1 WHERE v.CLIid1 = ? ORDER BY pr.PRJid1 DESC', [$id]);
                $c['billing'] = [
                    'summary' => db_one("SELECT COUNT(*) AS invoices, COALESCE(SUM(i.Total1), 0) AS billed, COALESCE(SUM(i.Paid1), 0) AS paid, COALESCE(SUM(i.Balance1), 0) AS balance,
                                                COALESCE(SUM(IF(i.Balance1 > 0 AND i.Due1 < CURDATE(), i.Balance1, 0)), 0) AS overdue
                                           FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 WHERE v.CLIid1 = ? AND i.Status1 NOT IN ('Draft','Void')", [$id]),
                    'invoices' => db_all("SELECT i.INVid1, i.No1, i.Type1, i.Period1, i.Issue1, i.Due1, i.Total1, i.Paid1, i.Balance1, i.Status1, DATEDIFF(CURDATE(), i.Due1) AS daysLate
                                            FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 WHERE v.CLIid1 = ? AND i.Status1 NOT IN ('Draft','Void') ORDER BY i.Issue1 DESC LIMIT 36", [$id]),
                ];
            }
            $c['portalReady'] = client_portal_allowed((int) $c['CLIid1'], (string) $c['Status1']);
            json_out($c);

        case 'dupcheck':
            require_perm('cgo.clients.view');
            json_out(['matches' => client_duplicates(q('Company1'), q('Legal1'), q('Email1'), q_int('exclude', 0) ?? 0)]);

        case 'create':
            require_perm('cgo.clients.manage');
            $v = validate($in, client_rules());
            check_acct($v['AcctUid1'] ?? null);
            $contact = is_array($in['contact'] ?? null) && trim((string) ($in['contact']['Name1'] ?? '')) !== '' ? validate($in['contact'], contact_rules()) : null;
            $dups = client_duplicates($v['Company1'], $v['Legal1'] ?? null, $contact['Email1'] ?? null);
            if ($dups && empty($in['Confirm'])) {
                json_out(['needsConfirm' => true, 'warnings' => array_map(fn ($d) => "POSSIBLE DUPLICATE // {$d['Code1']} {$d['Company1']}" . ($d['Legal1'] ? " ({$d['Legal1']})" : '') . " is {$d['Status1']}, created " . substr($d['CLIdate1'], 0, 10) . " by {$d['CreatedBy']}. Attribution stays with the earlier record.", $dups)]);
            }
            $out = db_tx(function () use ($v, $contact, $dups) {
                $row = $v + ['Uid1' => me_id(), 'Code1' => next_code('cgo_clients_tb1', 'Code1', 'CL-', 4), 'Status1' => 'Prospect'];
                if (is_role('ACCTMGR') && empty($row['AcctUid1'])) {
                    $row['AcctUid1'] = me_id();
                }
                $id = db_insert('cgo_clients_tb1', $row);
                audit('CREATE', "cgo_clients_tb1:$id", null, $row);
                if ($contact) {
                    $cr = $contact + ['Uid1' => me_id(), 'CLIid1' => $id, 'Primary1' => 1, 'Timezone1' => $contact['Timezone1'] ?? ($v['Timezone1'] ?? null)];
                    $cid = db_insert('cgo_contacts_tb1', $cr);
                    audit('CREATE', "cgo_contacts_tb1:$cid", null, $cr);
                }
                if ($dups) {
                    $body = 'DUPLICATE CLIENT WARNING: created after the warning. Possible duplicates: ' . implode(', ', array_map(fn ($d) => "{$d['Code1']} {$d['Company1']}", $dups)) . '. Attribution stays with the earlier record.';
                    db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => "cgo_clients_tb1:$id", 'Type1' => 'Internal', 'Body1' => $body, 'Visible1' => 0]);
                }
                return ['CLIid1' => $id, 'Code1' => $row['Code1']];
            });
            json_out($out + ['message' => 'CLIENT ' . $out['Code1'] . ' CREATED']);

        case 'update':
            require_perm('cgo.clients.manage');
            $c = client_get(req_id());
            $v = validate($in, client_rules(), true);
            unset($v['Status1']);
            if (array_key_exists('AcctUid1', $v)) {
                if (!cgo_sees_all()) {
                    json_error('ONLY THE CGO REASSIGNS THE ACCOUNT MANAGER', 403);
                }
                check_acct($v['AcctUid1']);
            }
            if (isset($v['Company1']) || isset($v['Legal1'])) {
                $dups = client_duplicates($v['Company1'] ?? null, $v['Legal1'] ?? null, null, (int) $c['CLIid1']);
                if ($dups && empty($in['Confirm'])) {
                    json_out(['needsConfirm' => true, 'warnings' => array_map(fn ($d) => "POSSIBLE DUPLICATE // {$d['Code1']} {$d['Company1']} ({$d['Status1']})", $dups)]);
                }
            }
            $before = array_intersect_key($c, $v);
            if ($v) {
                db_update('cgo_clients_tb1', 'CLIid1', (int) $c['CLIid1'], $v);
                audit('UPDATE', 'cgo_clients_tb1:' . $c['CLIid1'], $before, $v);
            }
            json_out(['changed' => count($v)]);

        case 'status':
            require_perm('cgo.clients.manage');
            $c = client_get(req_id());
            $v = validate($in, ['Status1' => ['enum', CLIENT_STATUSES, true], 'Note1' => ['text', 500, true]]);
            if (!in_array($v['Status1'], CLIENT_MOVES[$c['Status1']] ?? [], true)) {
                json_error("CLIENT IS {$c['Status1']} // CANNOT MOVE TO {$v['Status1']}", 409);
            }
            db_update('cgo_clients_tb1', 'CLIid1', (int) $c['CLIid1'], ['Status1' => $v['Status1']]);
            audit('STATUS', 'cgo_clients_tb1:' . $c['CLIid1'], ['Status1' => $c['Status1']], ['Status1' => $v['Status1'], 'why' => $v['Note1']]);
            json_out(['Status1' => $v['Status1']]);

        case 'contact_create':
            require_perm('cgo.clients.manage');
            $c = client_get((int) ($in['CLIid1'] ?? 0));
            $v = validate($in, contact_rules());
            $id = db_tx(function () use ($v, $c) {
                $row = $v + ['Uid1' => me_id(), 'CLIid1' => (int) $c['CLIid1']];
                $id = db_insert('cgo_contacts_tb1', $row);
                exclusive_flags((int) $c['CLIid1'], $id, $v);
                audit('CREATE', "cgo_contacts_tb1:$id", null, $row);
                return $id;
            });
            json_out(['CNTid1' => $id]);

        case 'contact_update':
            require_perm('cgo.clients.manage');
            $n = db_one('SELECT * FROM cgo_contacts_tb1 WHERE CNTid1 = ?', [req_id()]) ?? json_error('CONTACT NOT FOUND', 404);
            client_get((int) $n['CLIid1']);
            $v = validate($in, contact_rules(), true);
            if ($n['PortalUid1'] && isset($v['Email1']) && $v['Email1'] !== $n['Email1']) {
                json_error('THIS CONTACT HAS A PORTAL ACCOUNT // ASK THE CTO TO CHANGE THE LOGIN EMAIL FIRST', 409);
            }
            db_tx(function () use ($v, $n) {
                db_update('cgo_contacts_tb1', 'CNTid1', (int) $n['CNTid1'], $v);
                exclusive_flags((int) $n['CLIid1'], (int) $n['CNTid1'], $v);
                audit('UPDATE', 'cgo_contacts_tb1:' . $n['CNTid1'], array_intersect_key($n, $v), $v);
            });
            json_out(['changed' => count($v)]);

        case 'portal_request':
            require_perm('cgo.clients.manage');
            $n = db_one('SELECT * FROM cgo_contacts_tb1 WHERE CNTid1 = ?', [req_id()]) ?? json_error('CONTACT NOT FOUND', 404);
            $c = client_get((int) $n['CLIid1']);
            if ($n['PortalUid1']) {
                json_error('THIS CONTACT ALREADY HAS PORTAL ACCESS', 409);
            }
            if (!$n['Email1']) {
                json_error('ADD THE CONTACT EMAIL FIRST // THE PORTAL LOGIN IS THE EMAIL', 422);
            }
            if (!client_portal_allowed((int) $c['CLIid1'], (string) $c['Status1'])) {
                json_error("CLIENT IS {$c['Status1']} // THE PORTAL OPENS AFTER THE FIRST CALL: MOVE THE DEAL TO CONTACTED FIRST", 409);
            }
            $ref = 'cgo_contacts_tb1:' . $n['CNTid1'];
            if (task_open_exists('ACCESS_GRANT', $ref)) {
                json_error('A PORTAL ACCESS REQUEST IS ALREADY OPEN FOR THIS CONTACT', 409);
            }
            $tid = db_tx(fn () => task_create('ACCESS_GRANT', 'cto', $ref, "PORTAL ACCESS // {$c['Code1']} {$c['Company1']} contact #{$n['CNTid1']} ({$n['Title1']})", null, 'CTO',
                add_business_days(date('Y-m-d H:i:s'), 2), null, 'CLIENT role, client portal only, MFA on. Login email is on the contact record (cgo_contacts_tb1). Requested by ' . $user['Unamefull1'] . '.'));
            json_out(['TSKid1' => $tid, 'message' => 'PORTAL ACCESS REQUESTED // ACCESS_GRANT SENT TO THE CTO']);
    }
} catch (Throwable $e) {
    fail_server($e);
}
