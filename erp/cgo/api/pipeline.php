<?php
// CGO Growth Desk - 02 // PIPELINE (cgo_deals_tb1). Kanban by Stage1 with Prob1 defaults from settings.
// Qualified needs cgo.pipeline.qualify and a recommended package in Intake1; Closed Lost needs LostReason1;
// Closed Won needs an Accepted proposal and a Signed contract (MARK SIGNED in 04 sets it). Duplicate lead
// verification (same client / company / email domain within 12 months: warning + note; attribution stays with the
// earlier record). GHL CSV import (match by GhlRef1, clients by company or email domain). Audited CSV export
// (cgo.pipeline.export; never to personal email, personal cloud or USB). Forecast strip against targets_tb1.
declare(strict_types=1);
const APP_SYSTEM = 'cgo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cgo.php';

$user = require_login();

/** The package the client wants, from the deal's intake (alias d). */
const DEAL_PACKAGE = "NULLIF(JSON_UNQUOTE(JSON_EXTRACT(d.Intake1, '\$.recommendedPackage')), 'null') AS Package1";
const INTAKE_KEYS = ['businessProfile', 'challenges', 'goals', 'currentPlatforms', 'budgetRange', 'timeline', 'decisionMaker', 'consultation', 'consents', 'recommendedPackage', 'custom', 'discovery'];
/** Cleans the Client Service Request / discovery JSON (known keys only). */
function clean_intake($raw): string
{
    $j = is_string($raw) ? json_decode($raw, true) : $raw;
    if (!is_array($j)) {
        json_error('INTAKE MUST BE AN OBJECT', 422);
    }
    $out = [];
    foreach (INTAKE_KEYS as $k) {
        if (!array_key_exists($k, $j) || $j[$k] === '' || $j[$k] === null) {
            continue;
        }
        $val = $j[$k];
        if ($k === 'consents') {
            $val = ['marketing' => !empty($val['marketing']), 'privacy' => !empty($val['privacy'])];
        } elseif ($k === 'currentPlatforms') {
            $val = array_values(array_slice(array_filter(array_map(fn ($x) => mb_substr(trim((string) $x), 0, 60), is_array($val) ? $val : explode(',', (string) $val))), 0, 20));
        } elseif ($k === 'recommendedPackage') {
            $val = (string) $val;
            if (!db_val('SELECT 1 FROM cgo_services_tb1 WHERE Code1 = ?', [$val])) {
                json_error('RECOMMENDED PACKAGE MUST BE A SERVICE CODE (P01-P06 OR CUSTOM)', 422);
            }
            if ($val === CUSTOM_PKG) {
                clean_custom($j['custom'] ?? null, false);
            }
        } elseif ($k === 'custom') {
            if (($j['recommendedPackage'] ?? '') !== CUSTOM_PKG) {
                continue;
            }
            $val = clean_custom($val, false);
        } else {
            $val = mb_substr(trim((string) $val), 0, 2000);
        }
        $out[$k] = $val;
    }
    $json = json_encode($out, JSON_UNESCAPED_UNICODE);
    validate(['Intake1' => $json], ['Intake1' => ['json', 20000, false]]); // secret scan
    return $json;
}

/** Deal value (setup + 12 x monthly) and MRR of the custom package in an intake, computed in SQL DECIMAL; null when there is none. */
function custom_value(?string $intake): ?array
{
    $c = json_decode((string) $intake, true)['custom'] ?? null;
    return is_array($c) ? db_one('SELECT CAST(? AS DECIMAL(18,2)) + CAST(? AS DECIMAL(18,2)) * 12 AS Value1, CAST(? AS DECIMAL(18,2)) AS MRR1', [$c['setup'], $c['monthly'], $c['monthly']]) : null;
}

/**
 * A custom-package deal: VALUE and MRR are its price (VALUE = setup fee + 12 x MRR). Changing MRR keeps the setup fee;
 * changing VALUE sets the setup fee to VALUE - 12 x MRR. -> the deal fields with the new Intake1, or [] when the price is the same.
 */
function custom_from_deal(array $d, array $v): array
{
    $intake = json_decode((string) $d['Intake1'], true) ?: [];
    $c = $intake['custom'] ?? null;
    if (($intake['recommendedPackage'] ?? '') !== CUSTOM_PKG || !is_array($c)) {
        return [];
    }
    $diff = fn (string $f) => array_key_exists($f, $v) && (bool) db_val('SELECT CAST(? AS DECIMAL(18,2)) <> CAST(? AS DECIMAL(18,2))', [$v[$f], $d[$f]]);
    if (!$diff('Value1') && !$diff('MRR1')) {
        return [];
    }
    $mrr = (string) db_val('SELECT CAST(? AS DECIMAL(18,2))', [$v['MRR1'] ?? $d['MRR1']]);
    $setup = $diff('Value1') ? (string) db_val('SELECT CAST(? AS DECIMAL(18,2)) - CAST(? AS DECIMAL(18,2)) * 12', [$v['Value1'], $mrr]) : (string) $c['setup'];
    // VALUE = 12 x MRR exactly: no setup fee (monthly fee only). Below it the setup fee would be negative.
    if ((float) $setup < 0 || ((float) $setup === 0.0 && (float) $mrr <= 0)) {
        json_error('CUSTOM PACKAGE // VALUE = SETUP FEE + 12 x MRR. WITH AN MRR OF ' . $mrr . ' THE VALUE MUST BE AT LEAST ' . db_val('SELECT CAST(? AS DECIMAL(18,2)) * 12', [$mrr]) . ' (= NO SETUP FEE, MONTHLY FEE ONLY) // OR CHANGE ONLY THE MRR', 422);
    }
    $intake['custom'] = ['setup' => $setup, 'monthly' => $mrr] + $c;
    $json = json_encode($intake, JSON_UNESCAPED_UNICODE);
    return ['Intake1' => $json] + custom_value($json);
}

/** After a new custom price: Draft proposals take it now; a locked one takes it with NEW VERSION (Intake1.repriced). -> the deal fields and a message. */
function custom_reprice(int $dealId, string $intake): array
{
    $i = json_decode($intake, true);
    [$done, $locked] = reprice_deal_proposals($dealId, $i['custom']);
    $i['repriced'] = $locked ? date('Y-m-d H:i:s') : null;
    $i = array_filter($i, fn ($x) => $x !== null);
    return [['Intake1' => json_encode($i, JSON_UNESCAPED_UNICODE)], 'PRICE: SETUP ' . $i['custom']['setup'] . ' + MONTHLY ' . $i['custom']['monthly']
        . ($done ? ' // UPDATED ' . implode(', ', $done) : '') . ($locked ? ' // ' . implode(', ', $locked) . ' IS LOCKED: CLICK NEW VERSION → ON IT TO USE THE NEW PRICE' : '')];
}

function deal_rules(): array
{
    return [
        'Title1' => ['str', 200, true], 'Type1' => ['enum', DEAL_TYPES, false], 'Source1' => ['enum', SOURCES, false],
        'Value1' => ['money', false], 'MRR1' => ['money', false], 'Expected1' => ['date', false], 'PTRid1' => ['int', 1, null, false],
        'Referred1' => ['date', false], 'WhiteLabel1' => ['bool'], 'GhlRef1' => ['str', 100, false], 'OwnerUid1' => ['int', 1, null, false],
    ];
}

/** A partner referral: partner Verified/Active, a referral date, never the partner's own client record. */
function check_partner(?int $ptr, ?string $referred, int $cli): void
{
    if (!$ptr) {
        return;
    }
    $p = db_one('SELECT * FROM cgo_partners_tb1 WHERE PTRid1 = ?', [$ptr]) ?? json_error('PARTNER NOT FOUND', 404);
    if (ptr_is_main($p)) {
        json_error('KAM-PTR-000 IS KAM TEAM\'S INTERNAL MAIN ACCOUNT // IT DOES NOT REFER CLIENTS: LEAVE THE PARTNER EMPTY', 422);
    }
    if (!in_array($p['Status1'], ['Verified', 'Active'], true)) {
        json_error("PARTNER {$p['Code1']} IS {$p['Status1']} // ONLY VERIFIED OR ACTIVE PARTNERS REFER", 409);
    }
    if (!$referred) {
        json_error('A PARTNER REFERRAL NEEDS THE REFERRAL DATE (Referred1)', 422);
    }
    if ($referred > date('Y-m-d')) {
        json_error('REFERRAL DATE CANNOT BE IN THE FUTURE', 422);
    }
    if ($p['CLIid1'] && (int) $p['CLIid1'] === $cli) {
        json_error("SELF-REFERRAL BLOCKED // {$p['Code1']} IS THIS CLIENT'S OWN PARTNER ACCOUNT", 409);
    }
}

/** One referrer per deal: a Growth Partner (cash commission) or a client's code (Service Discount Tokens), never both. */
function one_referrer(mixed $ptr, mixed $ref): void
{
    if ($ptr && $ref) {
        json_error('ONE REFERRER PER DEAL // EITHER A GROWTH PARTNER OR A CLIENT REFERRAL CODE', 422);
    }
}

/** An open REFERRAL task (sent by a Growth Partner from the Partner portal) as ready-to-use lead fields, or null. */
function referral_fields(array $t): ?array
{
    if ($t['Type1'] !== 'REFERRAL' || $t['ToSys1'] !== 'cgo' || $t['Status1'] !== 'Open' || !preg_match('/^cgo_partners_tb1:(\d+)$/', (string) $t['Ref1'], $m)) {
        return null;
    }
    $f = fn (string $k) => preg_match('/^' . $k . ': (.*)$/m', (string) $t['Note1'], $x) && trim($x[1]) !== '—' ? trim($x[1]) : '';
    $pkg = $f('interest');
    $note = preg_match('/^note: (.*?)\nSALES: /ms', (string) $t['Note1'], $x) ? trim($x[1]) : '';
    return ['TSKid1' => (int) $t['TSKid1'], 'PTRid1' => (int) $m[1], 'Referred1' => substr((string) $t['TSKdate1'], 0, 10), 'Due1' => $t['Due1'], 'Company1' => $f('company'), 'ContactName' => $f('contact'),
        'Email1' => $f('email'), 'Phone1' => $f('phone'), 'Package1' => preg_match('/^P\d\d$/', $pkg) ? $pkg : '', 'Note1' => $note];
}

function check_owner(?int $uid): int
{
    if (!$uid || !cgo_sees_all()) {
        return me_id();
    }
    if (!db_val("SELECT 1 FROM users_tb1 WHERE Uid1 = ? AND (Utype1 IN ('SALES','CGO') OR (Utype1 = 'CEO' AND Upermission1 LIKE '%\"cgo.oneperson\"%')) AND Ustats1 = 'Active'", [$uid])) {
        json_error('OWNER MUST BE AN ACTIVE SALES USER', 422);
    }
    return $uid;
}

function dup_warnings(int $cli, int $exclude = 0): array
{
    return array_map(fn ($d) => "DUPLICATE LEAD // deal #{$d['DEALid1']} {$d['Title1']} ({$d['Stage1']}) was created " . substr($d['DEALdate1'], 0, 10) . " by {$d['OwnerName']}. Attribution stays with the earlier record.", recent_deals($cli, $exclude));
}

/** Parses GHL tags: src:, svc:, ind:, client:<referring client code>, partner:<code>, partner:white-label. The GHL "partner commission owed" field is ignored. */
function ghl_tags(string $tags): array
{
    $o = ['Source1' => null, 'package' => null, 'Industry1' => null, 'partnerCode' => null, 'clientCode' => null, 'WhiteLabel1' => 0, 'unknown' => []];
    foreach (preg_split('/[,;|]/', $tags) as $t) {
        $t = trim($t);
        if ($t === '') {
            continue;
        }
        [$k, $val] = array_pad(explode(':', $t, 2), 2, '');
        $k = strtolower(trim($k));
        $val = trim($val);
        $match = fn (array $list) => current(array_filter($list, fn ($x) => strcasecmp($x, $val) === 0)) ?: null;
        if ($k === 'src') {
            $o['Source1'] = $match(SOURCES);
        } elseif ($k === 'svc') {
            $o['package'] = strtoupper($val);
        } elseif ($k === 'ind') {
            $o['Industry1'] = $match(INDUSTRIES);
        } elseif ($k === 'partner' && strtolower($val) === 'white-label') {
            $o['WhiteLabel1'] = 1;
        } elseif ($k === 'partner') {
            $o['partnerCode'] = $val;
        } elseif ($k === 'client') {
            $o['clientCode'] = $val;
        } else {
            $o['unknown'][] = $t;
        }
    }
    return $o;
}

/** Plans one GHL row: what the import will do, with the issues found. Never writes. */
function plan_row(array $r): array
{
    $issues = [];
    $ref = trim((string) ($r['GhlRef1'] ?? ''));
    $company = trim((string) ($r['Company1'] ?? ''));
    $email = trim((string) ($r['Email1'] ?? ''));
    if ($ref === '' || mb_strlen($ref) > 100) {
        return ['action' => 'skip', 'issues' => ['NO GHL OPPORTUNITY ID']];
    }
    if ($company === '' && !email_domain($email)) {
        return ['action' => 'skip', 'issues' => ['NO COMPANY AND NO COMPANY EMAIL']];
    }
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $issues[] = 'EMAIL IGNORED (NOT VALID)';
        $email = '';
    }
    foreach (['Title1', 'Company1', 'ContactName', 'Notes'] as $f) {
        if (($why = secret_scan((string) ($r[$f] ?? ''))) !== null) {
            return ['action' => 'skip', 'issues' => ["$f: $why"]];
        }
    }
    $tags = ghl_tags((string) ($r['Tags'] ?? ''));
    if ($tags['unknown']) {
        $issues[] = 'TAGS IGNORED: ' . implode(', ', $tags['unknown']);
    }
    $deal = db_one('SELECT DEALid1, Stage1, CLIid1 FROM cgo_deals_tb1 WHERE GhlRef1 = ?', [$ref]);
    $cli = null;
    if ($deal) {
        $cli = (int) $deal['CLIid1'];
    } else {
        $m = client_duplicates($company ?: null, null, $email ?: null);
        $cli = $m ? (int) $m[0]['CLIid1'] : null;
        if (count($m) > 1) {
            $issues[] = 'SEVERAL CLIENTS MATCH; USING ' . $m[0]['Code1'];
        }
    }
    $stage = 'New';
    $rawStage = trim((string) ($r['Stage1'] ?? ''));
    if ($rawStage !== '') {
        $hit = current(array_filter(STAGES, fn ($s) => strcasecmp($s, $rawStage) === 0)) ?: null;
        if ($hit === 'Closed Won') {
            $issues[] = 'CLOSED WON IS SET BY MARK SIGNED // IMPORTED AS NEGOTIATION';
            $stage = 'Negotiation';
        } elseif ($hit) {
            $stage = $hit;
        } else {
            $issues[] = "UNKNOWN STAGE \"$rawStage\" // IMPORTED AS NEW";
        }
    }
    $value = preg_replace('/[^0-9.]/', '', (string) ($r['Value1'] ?? '')) ?: '0';
    if (!preg_match('/^\d{1,15}(\.\d{1,2})?$/', $value)) {
        $issues[] = 'VALUE IGNORED';
        $value = '0';
    }
    $partner = null;
    if ($tags['partnerCode']) {
        $partner = db_one('SELECT PTRid1, Code1, Status1, CLIid1 FROM cgo_partners_tb1 WHERE Code1 = ?', [$tags['partnerCode']]);
        if (!$partner || ptr_is_main($partner) || !in_array($partner['Status1'], ['Verified', 'Active'], true)) {
            $issues[] = "PARTNER {$tags['partnerCode']} NOT FOUND OR NOT VERIFIED // NO ATTRIBUTION";
            $partner = null;
        } elseif ($cli && (int) $partner['CLIid1'] === $cli) {
            $issues[] = 'SELF-REFERRAL BLOCKED // NO ATTRIBUTION';
            $partner = null;
        }
    }
    $refCli = null;
    if ($tags['clientCode'] && !$deal) {
        $rc = preg_match('/^(?:CL-?)?(\d{1,8})$/i', $tags['clientCode'], $mm) ? db_one('SELECT CLIid1, Code1, Status1 FROM cgo_clients_tb1 WHERE Code1 = ?', [cref_code($mm[1])]) : null;
        if ($partner) {
            $issues[] = 'CLIENT REFERRAL IGNORED // THE DEAL ALREADY HAS A GROWTH PARTNER';
        } elseif (!$rc || !cref_can_refer($rc)) {
            $issues[] = "CLIENT CODE {$tags['clientCode']} NOT FOUND OR NOT ACTIVE // NO REFERRAL TOKENS";
        } elseif ($cli && ((int) $rc['CLIid1'] === $cli || db_val('SELECT 1 FROM vw_contracts1 WHERE CLIid1 = ? AND Signed1 IS NOT NULL LIMIT 1', [$cli]))) {
            $issues[] = 'CLIENT REFERRAL IGNORED // ONLY FOR A NEW CLIENT';
        } else {
            $refCli = (int) $rc['CLIid1'];
        }
    }
    if ($tags['package'] && !db_val('SELECT 1 FROM cgo_services_tb1 WHERE Code1 = ?', [$tags['package']])) {
        $issues[] = "PACKAGE {$tags['package']} UNKNOWN";
        $tags['package'] = null;
    }
    if (!$deal && $cli && recent_deals($cli)) {
        $issues[] = 'DUPLICATE LEAD // CLIENT HAS A DEAL IN THE LAST 12 MONTHS (NOTE ADDED; ATTRIBUTION STAYS WITH THE EARLIER RECORD)';
    }
    if ($deal && !in_array($deal['Stage1'], OPEN_STAGES, true)) {
        return ['action' => 'skip', 'DEALid1' => (int) $deal['DEALid1'], 'issues' => ["DEAL #{$deal['DEALid1']} IS {$deal['Stage1']} // NOT CHANGED"]];
    }
    return [
        'action' => $deal ? 'update' : 'create', 'DEALid1' => $deal ? (int) $deal['DEALid1'] : null, 'CLIid1' => $cli, 'newClient' => !$cli,
        'Stage1' => $deal ? $deal['Stage1'] : $stage, 'Value1' => number_format((float) $value, 2, '.', ''), 'Source1' => $partner ? 'Partner' : ($refCli ? 'Referral' : ($tags['Source1'] ?? 'Other')), 'RefCLIid1' => $refCli,
        'Industry1' => $tags['Industry1'] ?? 'Other', 'package' => $tags['package'], 'PTRid1' => $partner['PTRid1'] ?? null, 'WhiteLabel1' => $tags['WhiteLabel1'],
        'Title1' => mb_substr(trim((string) ($r['Title1'] ?? '')) ?: ($company ?: $email) . ' – GHL lead', 0, 200), 'Company1' => mb_substr($company ?: (string) email_domain($email), 0, 150),
        'ContactName' => mb_substr(trim((string) ($r['ContactName'] ?? '')), 0, 150), 'Email1' => $email, 'Phone1' => mb_substr(trim((string) ($r['Phone1'] ?? '')), 0, 30),
        'issues' => $issues,
    ];
}

try {
    $a = action(['board', 'list', 'get', 'forecast', 'referrals'], ['create', 'update', 'intake', 'stage', 'export', 'import_preview', 'import_commit']);
    $in = input();

    switch ($a) {
        case 'referrals':
            // NEW CLIENT (GROWTH PARTNER): what partners sent and nobody has turned into a deal yet
            require_perm('cgo.pipeline.manage');
            $out = [];
            foreach (db_all("SELECT t.*, p.Code1 AS PartnerCode, p.Name1 AS PartnerName FROM tasks_tb1 t JOIN cgo_partners_tb1 p ON t.Ref1 = CONCAT('cgo_partners_tb1:', p.PTRid1)
                              WHERE t.Type1 = 'REFERRAL' AND t.ToSys1 = 'cgo' AND t.Status1 = 'Open' ORDER BY t.TSKid1 LIMIT 200") as $t) {
                if ($r = referral_fields($t)) {
                    $out[] = $r + ['PartnerCode' => $t['PartnerCode'], 'PartnerName' => $t['PartnerName']];
                }
            }
            json_out(['rows' => $out]);

        case 'board':
            require_perm('cgo.pipeline.view');
            [$ds, $dp] = deal_scope('d', 'c');
            $w = [$ds, "(d.Stage1 NOT IN ('Closed Won','Closed Lost') OR d.Closed1 >= DATE_SUB(CURDATE(), INTERVAL 30 DAY))"];
            $params = $dp;
            if ($o = q_int('OwnerUid1')) {
                $w[] = 'd.OwnerUid1 = ?';
                $params[] = $o;
            }
            if (in_array(q('Source1'), SOURCES, true)) {
                $w[] = 'd.Source1 = ?';
                $params[] = q('Source1');
            }
            if (in_array(q('Type1'), DEAL_TYPES, true)) {
                $w[] = 'd.Type1 = ?';
                $params[] = q('Type1');
            }
            if ($qq = trim((string) q('q', ''))) {
                $w[] = '(d.Title1 LIKE ? OR c.Company1 LIKE ?)';
                array_push($params, "%$qq%", "%$qq%");
            }
            $rows = db_all('SELECT ' . DEAL_PACKAGE . ', d.DEALid1, d.Title1, d.Type1, d.Source1, d.Stage1, d.Value1, d.MRR1, d.Prob1, d.Expected1, d.Closed1, d.PTRid1, d.OwnerUid1, d.LostReason1,
                                   c.Company1, c.Code1 AS ClientCode, u.Unamefull1 AS OwnerName, DATEDIFF(NOW(), ' . DEAL_LAST_TOUCH . ') AS idleDays
                              FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 JOIN users_tb1 u ON u.Uid1 = d.OwnerUid1
                             WHERE ' . implode(' AND ', $w) . ' ORDER BY d.Expected1 IS NULL, d.Expected1, d.DEALid1 LIMIT 600', $params);
            $sum = [];
            foreach (STAGES as $s) {
                $sum[$s] = db_one("SELECT COUNT(*) AS n, COALESCE(SUM(d.Value1), 0) AS value, COALESCE(SUM(ROUND(d.Value1 * d.Prob1 / 100, 2)), 0) AS weighted
                                     FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE d.Stage1 = ? AND " . implode(' AND ', $w), array_merge([$s], $params));
            }
            json_out(['stages' => STAGES, 'deals' => $rows, 'summary' => $sum, 'probabilities' => array_combine(STAGES, array_map('stage_prob', STAGES))]);

        case 'list':
            require_perm('cgo.pipeline.view');
            $p = list_paging(['created' => 'd.DEALdate1', 'title' => 'd.Title1', 'company' => 'c.Company1', 'stage' => "FIELD(d.Stage1,'New','Contacted','Qualified','Discovery','Proposal Sent','Negotiation','Closed Won','Closed Lost')",
                'value' => 'd.Value1', 'expected' => 'd.Expected1', 'owner' => 'u.Unamefull1'], 'd.DEALdate1 DESC');
            [$ds, $dp] = deal_scope('d', 'c');
            $w = [$ds];
            $params = $dp;
            if ($qq = trim((string) q('q', ''))) {
                $w[] = '(d.Title1 LIKE ? OR c.Company1 LIKE ? OR d.GhlRef1 = ?)';
                array_push($params, "%$qq%", "%$qq%", $qq);
            }
            $st = (string) q('Stage1', '');
            if ($st === 'open') {
                $w[] = "d.Stage1 NOT IN ('Closed Won','Closed Lost')";
            } elseif (in_array($st, STAGES, true)) {
                $w[] = 'd.Stage1 = ?';
                $params[] = $st;
            }
            foreach (['Source1' => SOURCES, 'Type1' => DEAL_TYPES] as $f => $allowed) {
                if (in_array(q($f), $allowed, true)) {
                    $w[] = "d.$f = ?";
                    $params[] = q($f);
                }
            }
            if ($o = q_int('OwnerUid1')) {
                $w[] = 'd.OwnerUid1 = ?';
                $params[] = $o;
            }
            if ($pt = q_int('PTRid1')) {
                $w[] = 'd.PTRid1 = ?';
                $params[] = $pt;
            }
            if (q('referred') === '1') {
                $w[] = 'd.PTRid1 IS NOT NULL';
            }
            if (preg_match('/^(P\d{2}|CUSTOM)$/', (string) q('Package1', ''))) {
                $w[] = "JSON_UNQUOTE(JSON_EXTRACT(d.Intake1, '$.recommendedPackage')) = ?";
                $params[] = q('Package1');
            }
            json_out(paged(DEAL_PACKAGE . ', d.DEALid1, d.Title1, d.Type1, d.Source1, d.Stage1, d.Value1, d.MRR1, d.Prob1, d.Expected1, d.Closed1, d.PTRid1, d.Referred1, d.DEALdate1, c.Company1, c.Code1 AS ClientCode, u.Unamefull1 AS OwnerName, p.Code1 AS PartnerCode',
                'FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 JOIN users_tb1 u ON u.Uid1 = d.OwnerUid1 LEFT JOIN cgo_partners_tb1 p ON p.PTRid1 = d.PTRid1 WHERE ' . implode(' AND ', $w), $params, $p));

        case 'get':
            require_perm('cgo.pipeline.view');
            $d = deal_get(req_id());
            $d['intake'] = json_decode((string) $d['Intake1'], true) ?: new stdClass();
            $d['proposals'] = db_all('SELECT PROid1, Version1, Title1, Status1, Total1, Valid1, Sent1, Decided1 FROM cgo_proposals_tb1 WHERE DEALid1 = ? AND Status1 <> \'Deleted\' ORDER BY Version1 DESC', [$d['DEALid1']]);
            foreach ($d['proposals'] as &$pp) {
                $pp = sync_proposal($pp + ['DiscountPct1' => db_val('SELECT DiscountPct1 FROM cgo_proposals_tb1 WHERE PROid1 = ?', [$pp['PROid1']])]);
            }
            unset($pp);
            $d['contracts'] = db_all('SELECT CTRid1, No1, Status1, Signed1, Start1, End1, Activation1 FROM vw_contracts1 WHERE DEALid1 = ? ORDER BY CTRid1 DESC', [$d['DEALid1']]);
            $d['attribution'] = attribution($d);
            $d['clientReferral'] = ($cr = cref_rules($d, (int) db_val("SELECT i.INVid1 FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1 WHERE v.DEALid1 = ? AND (i.Type1 = 'Setup Deposit' OR EXISTS (SELECT 1 FROM cfo_commissions_tb1 m WHERE m.INVid1 = i.INVid1 AND m.Type1 = 'Client Referral')) ORDER BY i.INVid1 LIMIT 1", [$d['DEALid1']])))
                ? array_diff_key($cr, ['client' => 1]) + ['code' => $d['RefClientCode'], 'pct' => cref_pct()] : null;
            $d['duplicates'] = recent_deals((int) $d['CLIid1'], (int) $d['DEALid1'], $d['DEALdate1']);
            $d['contacts'] = db_all('SELECT CNTid1, Name1, Title1, Email1, Phone1, Channel1, Primary1, Decision1, Billing1 FROM cgo_contacts_tb1 WHERE CLIid1 = ? ORDER BY Primary1 DESC', [$d['CLIid1']]);
            $d['idleDays'] = (int) db_val('SELECT DATEDIFF(NOW(), ' . DEAL_LAST_TOUCH . ') FROM cgo_deals_tb1 d WHERE d.DEALid1 = ?', [$d['DEALid1']]);
            $d['canQualify'] = can('cgo.pipeline.qualify');
            $d['contact'] = client_portal_contact((int) $d['CLIid1']);
            json_out($d);

        case 'forecast':
            require_perm('cgo.pipeline.view');
            [$ds, $dp] = deal_scope('d', 'c');
            $m0 = date('Y-m');
            $m1 = date('Y-m', strtotime('first day of next month'));
            $qs = date('Y') . '-' . str_pad((string) (intdiv((int) date('n') - 1, 3) * 3 + 1), 2, '0', STR_PAD_LEFT);
            $ranges = [
                'thisMonth' => [$m0, $m0], 'nextMonth' => [$m1, $m1],
                'quarter' => [$qs, date('Y-m', strtotime("$qs-01 +2 months"))],
            ];
            $out = [];
            foreach ($ranges as $k => [$from, $to]) {
                $start = "$from-01";
                $end = date('Y-m-t', strtotime("$to-01"));
                $row = db_one("SELECT COALESCE(SUM(ROUND(d.Value1 * d.Prob1 / 100, 2)), 0) AS weighted, COALESCE(SUM(d.Value1), 0) AS open, COUNT(*) AS n
                                 FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE d.Stage1 NOT IN ('Closed Won','Closed Lost') AND d.Expected1 BETWEEN ? AND ? AND $ds", array_merge([$start, $end], $dp));
                $won = (string) db_val("SELECT COALESCE(SUM(d.Value1), 0) FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE d.Stage1 = 'Closed Won' AND d.Closed1 BETWEEN ? AND ? AND $ds", array_merge([$start, $end], $dp));
                $target = db_val("SELECT SUM(Target1) FROM targets_tb1 t WHERE t.Pillar1 = 'cgo' AND t.Metric1 = 'NetNewRev1' AND t.Period1 BETWEEN ? AND ?
                                     AND t.TGTid1 = (SELECT MAX(x.TGTid1) FROM targets_tb1 x WHERE x.Pillar1 = 'cgo' AND x.Metric1 = 'NetNewRev1' AND x.Period1 = t.Period1)", [$from, $to]);
                $out[$k] = ['from' => $from, 'to' => $to, 'won' => $won, 'target' => $target, 'forecast' => (string) db_val('SELECT CAST(? AS DECIMAL(18,2)) + CAST(? AS DECIMAL(18,2))', [$won, $row['weighted']])] + $row;
            }
            json_out($out + ['scoped' => !cgo_sees_all()]);

        case 'create':
            require_perm('cgo.pipeline.manage');
            $v = validate($in, deal_rules());
            $task = null;
            if (!empty($in['RefTask'])) { // partner and date come from what the partner sent, never from the browser
                $task = referral_fields(task_get((int) $in['RefTask']) ?? json_error('REFERRAL NOT FOUND', 404)) ?? json_error('THIS REFERRAL IS ALREADY HANDLED // REFRESH THE PAGE', 409);
                $v['PTRid1'] = $task['PTRid1'];
                $v['Referred1'] = $task['Referred1'];
            } elseif (trim((string) ($in['PartnerCode'] ?? '')) !== '') {
                $code = ptr_code_normalize((string) $in['PartnerCode']);
                $v['PTRid1'] = (int) (db_val('SELECT PTRid1 FROM cgo_partners_tb1 WHERE Code1 = ?', [$code]) ?? json_error("NO GROWTH PARTNER WITH THE NUMBER $code", 404));
            }
            $cliId = (int) ($in['CLIid1'] ?? 0);
            $newClient = null;
            $contact = [];
            if ($cliId) {
                $cli = client_get($cliId);
                if ($cli['Status1'] === 'Former' && ($v['Type1'] ?? 'New') !== 'New') {
                    json_error('CLIENT IS FORMER // A RETURNING CLIENT IS A NEW DEAL', 409);
                }
            } else {
                require_perm('cgo.clients.manage');
                $newClient = validate($in, ['Company1' => ['str', 150, true], 'Industry1' => ['enum', INDUSTRIES, true], 'Country1' => ['str', 60, false], 'Website1' => ['url', false]]);
                $contact = validate($in, ['ContactName' => ['str', 150, false], 'Email1' => ['email', false], 'Phone1' => ['str', 30, false]]);
            }
            check_partner($v['PTRid1'] ?? null, $v['Referred1'] ?? null, $cliId);
            if (!empty($v['PTRid1'])) {
                $v['Source1'] = 'Partner';
            }
            if ($ref = cref_resolve(isset($in['RefCode1']) ? (string) $in['RefCode1'] : null, $cliId)) {
                one_referrer($v['PTRid1'] ?? null, $ref);
                $v = ['RefCLIid1' => $ref, 'Source1' => 'Referral', 'Referred1' => $v['Referred1'] ?? date('Y-m-d')] + $v;
            }
            $intake = isset($in['Intake1']) ? clean_intake($in['Intake1']) : null;
            $v = (custom_value($intake) ?? []) + $v;
            $warn = $cliId ? dup_warnings($cliId) : array_map(fn ($d) => "POSSIBLE DUPLICATE CLIENT // {$d['Code1']} {$d['Company1']} ({$d['Status1']}). Pick it instead of creating a new one; attribution stays with the earlier record.",
                client_duplicates($newClient['Company1'], null, $contact['Email1'] ?? null));
            if ($warn && empty($in['Confirm'])) {
                json_out(['needsConfirm' => true, 'warnings' => $warn]);
            }
            $out = db_tx(function () use ($v, $cliId, $newClient, $contact, $intake, $warn, $task) {
                if ($task && db_val("SELECT Status1 FROM tasks_tb1 WHERE TSKid1 = ? FOR UPDATE", [$task['TSKid1']]) !== 'Open') {
                    json_error('THIS REFERRAL IS ALREADY HANDLED // REFRESH THE PAGE', 409);
                }
                if (!$cliId) {
                    $crow = $newClient + ['Uid1' => me_id(), 'Code1' => next_code('cgo_clients_tb1', 'Code1', 'CL-', 4), 'Status1' => 'Prospect', 'Legal1' => null];
                    $cliId = db_insert('cgo_clients_tb1', $crow);
                    audit('CREATE', "cgo_clients_tb1:$cliId", null, $crow);
                    if (!empty($contact['ContactName'])) {
                        $n = ['Uid1' => me_id(), 'CLIid1' => $cliId, 'Name1' => $contact['ContactName'], 'Email1' => $contact['Email1'] ?? null, 'Phone1' => $contact['Phone1'] ?? null, 'Primary1' => 1, 'Decision1' => 1];
                        $nid = db_insert('cgo_contacts_tb1', $n);
                        audit('CREATE', "cgo_contacts_tb1:$nid", null, $n);
                    }
                }
                // an empty amount arrives as null: it means 0
                $row = ['Value1' => $v['Value1'] ?? '0.00', 'MRR1' => $v['MRR1'] ?? '0.00'] + $v + ['Uid1' => me_id(), 'CLIid1' => $cliId, 'Stage1' => 'New', 'Prob1' => stage_prob('New'), 'Intake1' => $intake];
                $row['OwnerUid1'] = check_owner($v['OwnerUid1'] ?? null);
                if (!empty($row['GhlRef1']) && db_val('SELECT 1 FROM cgo_deals_tb1 WHERE GhlRef1 = ?', [$row['GhlRef1']])) {
                    json_error('GHL REFERENCE ALREADY USED BY ANOTHER DEAL', 409);
                }
                $id = db_insert('cgo_deals_tb1', $row);
                audit('CREATE', "cgo_deals_tb1:$id", null, $row);
                if ($warn) {
                    db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => "cgo_deals_tb1:$id", 'Type1' => 'Internal', 'Visible1' => 0,
                        'Body1' => 'DUPLICATE LEAD WARNING: ' . implode(' ', $warn)]);
                }
                if ($row['PTRid1'] ?? null) {
                    $cur = db_val('SELECT PTRid1 FROM cgo_clients_tb1 WHERE CLIid1 = ?', [$cliId]);
                    if (!$cur) {
                        db_update('cgo_clients_tb1', 'CLIid1', $cliId, ['PTRid1' => $row['PTRid1']]);
                    }
                }
                if ($task) {
                    task_set_status($task['TSKid1'], 'Done', "DEAL-$id created.");
                }
                return ['DEALid1' => $id, 'CLIid1' => $cliId];
            });
            json_out($out + ['message' => 'DEAL CREATED' . ($warn ? ' // DUPLICATE WARNING RECORDED' : '')]);

        case 'update':
            require_perm('cgo.pipeline.manage');
            $d = deal_get(req_id());
            if (!in_array($d['Stage1'], OPEN_STAGES, true)) {
                json_error("DEAL IS {$d['Stage1']} // VALUES ARE LOCKED (A CHANGE NEEDS A NEW DEAL)", 409);
            }
            $v = validate($in, deal_rules(), true);
            foreach (['Value1', 'MRR1'] as $f) { // an emptied amount means 0
                if (array_key_exists($f, $v)) {
                    $v[$f] ??= '0.00';
                }
            }
            if (array_key_exists('OwnerUid1', $v)) {
                if (!cgo_sees_all()) {
                    json_error('ONLY THE CGO REASSIGNS A DEAL', 403);
                }
                $v['OwnerUid1'] = check_owner($v['OwnerUid1']);
            }
            if (array_intersect_key($v, ['PTRid1' => 1, 'Referred1' => 1, 'WhiteLabel1' => 1])) {
                if (!cgo_sees_all() && !can('cgo.partners.manage')) {
                    json_error('PARTNER ATTRIBUTION IS RECORDED BY THE PARTNERSHIP TEAM OR THE CGO', 403);
                }
                $ptr = array_key_exists('PTRid1', $v) ? $v['PTRid1'] : $d['PTRid1'];
                check_partner($ptr ? (int) $ptr : null, $v['Referred1'] ?? $d['Referred1'], (int) $d['CLIid1']);
                if ($ptr) {
                    $v['Source1'] = 'Partner';
                }
            }
            if (array_key_exists('RefCode1', $in) && cref_code((string) $in['RefCode1']) !== $d['RefClientCode']) {
                if (!cgo_sees_all() && !can('cgo.partners.manage')) {
                    json_error('REFERRALS ARE CHANGED BY THE PARTNERSHIP TEAM OR THE CGO', 403);
                }
                $v['RefCLIid1'] = cref_resolve((string) $in['RefCode1'], (int) $d['CLIid1']);
                if ($v['RefCLIid1']) {
                    $v['Source1'] = 'Referral';
                    $v['Referred1'] = $v['Referred1'] ?? $d['Referred1'] ?? date('Y-m-d');
                }
            }
            one_referrer(array_key_exists('PTRid1', $v) ? $v['PTRid1'] : $d['PTRid1'], array_key_exists('RefCLIid1', $v) ? $v['RefCLIid1'] : $d['RefCLIid1']);
            if (!empty($v['GhlRef1']) && db_val('SELECT 1 FROM cgo_deals_tb1 WHERE GhlRef1 = ? AND DEALid1 <> ?', [$v['GhlRef1'], $d['DEALid1']])) {
                json_error('GHL REFERENCE ALREADY USED BY ANOTHER DEAL', 409);
            }
            $v = custom_from_deal($d, $v) + $v; // a custom package: VALUE and MRR are the price that is billed
            $msg = db_tx(function () use ($d, $v) {
                $msg = null;
                if (isset($v['Intake1'])) {
                    [$i, $msg] = custom_reprice((int) $d['DEALid1'], $v['Intake1']);
                    $v = $i + $v;
                }
                if ($v) {
                    db_update('cgo_deals_tb1', 'DEALid1', (int) $d['DEALid1'], $v);
                    audit('UPDATE', 'cgo_deals_tb1:' . $d['DEALid1'], array_intersect_key($d, $v), $v);
                }
                return $msg;
            });
            json_out(['changed' => count($v), 'message' => $msg ? 'SAVED // ' . $msg : 'SAVED']);

        case 'intake':
            require_perm('cgo.pipeline.manage');
            $d = deal_get(req_id());
            if (!in_array($d['Stage1'], OPEN_STAGES, true)) {
                json_error("DEAL IS {$d['Stage1']} // INTAKE IS LOCKED", 409);
            }
            $json = clean_intake($in['Intake1'] ?? []);
            if ($flag = json_decode((string) $d['Intake1'], true)['repriced'] ?? null) { // a new price still waiting for NEW VERSION
                $json = json_encode(json_decode($json, true) + ['repriced' => $flag], JSON_UNESCAPED_UNICODE);
            }
            $new = custom_value($json);
            $upd = ['Intake1' => $json] + ($new && $new != custom_value($d['Intake1']) ? $new : []); // a new custom price also sets the deal's value
            $msg = db_tx(function () use ($d, $upd) {
                $msg = null;
                if (isset($upd['Value1'])) { // and the price of its proposals
                    [$i, $msg] = custom_reprice((int) $d['DEALid1'], $upd['Intake1']);
                    $upd = $i + $upd;
                }
                db_update('cgo_deals_tb1', 'DEALid1', (int) $d['DEALid1'], $upd);
                audit('UPDATE', 'cgo_deals_tb1:' . $d['DEALid1'], array_intersect_key($d, $upd), $upd);
                return $msg;
            });
            json_out(['message' => 'INTAKE SAVED' . ($msg ? ' // ' . $msg : '')]);

        case 'stage':
            require_perm('cgo.pipeline.manage');
            $d = deal_get(req_id());
            $v = validate($in, ['Stage1' => ['enum', STAGES, true], 'LostReason1' => ['str', 200, false], 'Prob1' => ['int', 0, 100, false], 'Note1' => ['text', 1000, false]]);
            $to = $v['Stage1'];
            $from = $d['Stage1'];
            if (!in_array($from, OPEN_STAGES, true)) {
                json_error("DEAL IS $from // A CLOSED DEAL DOES NOT MOVE (OPEN A NEW DEAL)", 409);
            }
            if ($to === $from) {
                json_error("DEAL IS ALREADY $to", 409);
            }
            $qi = stage_index('Qualified');
            if ($to !== 'Closed Lost' && stage_index($to) >= $qi && stage_index($from) < $qi) {
                if ($to !== 'Qualified') {
                    json_error('QUALIFY FIRST // A LEAD MOVES TO QUALIFIED BEFORE ' . strtoupper($to), 409);
                }
                if (!can('cgo.pipeline.qualify')) {
                    json_error('QUALIFIED NEEDS THE CGO (APPROVAL MATRIX) // ASK THE CGO OR A SALES MANAGER', 403);
                }
                $intake = json_decode((string) $d['Intake1'], true) ?: [];
                if (empty($intake['recommendedPackage'])) {
                    json_error('FILL THE INTAKE AND THE RECOMMENDED PACKAGE BEFORE QUALIFYING', 422);
                }
            }
            if ($to === 'Closed Lost' && empty($v['LostReason1'])) {
                json_error('CLOSED LOST NEEDS A LOST REASON', 422);
            }
            if ($to === 'Closed Won') {
                $ok = db_val("SELECT 1 FROM cgo_proposals_tb1 p JOIN cgo_contracts_tb1 t ON t.PROid1 = p.PROid1 WHERE p.DEALid1 = ? AND p.Status1 = 'Accepted' AND t.Status1 = 'Signed' LIMIT 1", [$d['DEALid1']]);
                if (!$ok) {
                    json_error('CLOSED WON NEEDS AN ACCEPTED PROPOSAL AND A SIGNED CONTRACT // MARK THE CONTRACT SIGNED IN 04 CONTRACTS', 409);
                }
            }
            $upd = ['Stage1' => $to, 'Prob1' => $v['Prob1'] ?? stage_prob($to)];
            if (in_array($to, ['Closed Won', 'Closed Lost'], true)) {
                $upd['Closed1'] = date('Y-m-d');
                $upd['Prob1'] = stage_prob($to);
            }
            if ($to === 'Closed Lost') {
                $upd['LostReason1'] = $v['LostReason1'];
            }
            db_update('cgo_deals_tb1', 'DEALid1', (int) $d['DEALid1'], $upd);
            audit('STAGE', 'cgo_deals_tb1:' . $d['DEALid1'], ['Stage1' => $from, 'Prob1' => $d['Prob1']], $upd + (empty($v['Note1']) ? [] : ['why' => $v['Note1']]));
            json_out(['Stage1' => $to, 'Prob1' => $upd['Prob1'], 'message' => "MOVED TO " . strtoupper($to)]);

        case 'export':
            // Lead list CSV: cgo.pipeline.export only, audited. Contact names and emails are not exported.
            require_perm('cgo.pipeline.export');
            $v = validate($in, ['Stage1' => ['str', 20, false], 'Source1' => ['enum', SOURCES, false], 'Purpose1' => ['text', 200, true]]);
            $w = ['1 = 1'];
            $params = [];
            if (($v['Stage1'] ?? '') === 'open') {
                $w[] = "d.Stage1 NOT IN ('Closed Won','Closed Lost')";
            } elseif (in_array($v['Stage1'] ?? '', STAGES, true)) {
                $w[] = 'd.Stage1 = ?';
                $params[] = $v['Stage1'];
            }
            if (!empty($v['Source1'])) {
                $w[] = 'd.Source1 = ?';
                $params[] = $v['Source1'];
            }
            $rows = db_all('SELECT d.DEALid1, d.GhlRef1, c.Code1, c.Company1, c.Industry1, c.Country1, d.Title1, d.Type1, d.Source1, d.Stage1, d.Value1, d.MRR1, d.Prob1, d.Expected1, d.Closed1, p.Code1 AS Partner, u.Unamefull1 AS Owner, DATE(d.DEALdate1) AS Created
                              FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 JOIN users_tb1 u ON u.Uid1 = d.OwnerUid1 LEFT JOIN cgo_partners_tb1 p ON p.PTRid1 = d.PTRid1
                             WHERE ' . implode(' AND ', $w) . ' ORDER BY d.DEALid1 LIMIT 5000', $params);
            $csv = csv_line(['Deal', 'GHL ref', 'Client code', 'Company', 'Industry', 'Country', 'Title', 'Type', 'Source', 'Stage', 'Value', 'MRR', 'Prob %', 'Expected', 'Closed', 'Partner', 'Owner', 'Created']);
            foreach ($rows as $r) {
                $csv .= csv_line(array_values($r));
            }
            audit('EXPORT', 'cgo_deals_tb1:0', null, ['rows' => count($rows), 'filters' => array_diff_key($v, ['Purpose1' => 1]), 'purpose' => $v['Purpose1'], 'ip' => client_ip()]);
            json_out(['name' => 'KAM_leads_' . date('Y-m-d') . '.csv', 'csv' => $csv, 'rows' => count($rows),
                'message' => 'EXPORT LOGGED // CONFIDENTIAL: COMPANY SYSTEMS ONLY. NEVER PERSONAL EMAIL, PERSONAL CLOUD OR USB']);

        case 'import_preview':
        case 'import_commit':
            require_perm('cgo.pipeline.import');
            $rows = $in['rows'] ?? null;
            if (!is_array($rows) || !$rows) {
                json_error('NO ROWS TO IMPORT', 422);
            }
            if (count($rows) > 500) {
                json_error('AT MOST 500 ROWS PER IMPORT', 422);
            }
            $plan = [];
            $seen = [];
            foreach (array_values($rows) as $i => $r) {
                $pl = plan_row(is_array($r) ? $r : []);
                $ref = trim((string) ($r['GhlRef1'] ?? ''));
                if ($ref !== '' && isset($seen[$ref])) {
                    $pl = ['action' => 'skip', 'issues' => ['SAME GHL ID TWICE IN THE FILE']];
                }
                $seen[$ref] = true;
                $plan[] = ['row' => $i + 1, 'GhlRef1' => $ref] + $pl;
            }
            $counts = array_count_values(array_column($plan, 'action'));
            if ($a === 'import_preview') {
                json_out(['plan' => $plan, 'counts' => $counts]);
            }
            $res = db_tx(function () use ($plan, $rows) {
                $made = ['create' => 0, 'update' => 0, 'skip' => 0, 'clients' => 0];
                $newClients = [];
                foreach ($plan as $p) {
                    if ($p['action'] === 'skip') {
                        $made['skip']++;
                        continue;
                    }
                    $raw = $rows[$p['row'] - 1];
                    if ($p['action'] === 'update') {
                        $upd = ['Value1' => $p['Value1'], 'Title1' => $p['Title1']];
                        $old = db_one('SELECT Value1, Title1, Intake1 FROM cgo_deals_tb1 WHERE DEALid1 = ?', [$p['DEALid1']]);
                        if ($p['package']) {
                            $intake = json_decode((string) $old['Intake1'], true) ?: [];
                            $intake['recommendedPackage'] = $p['package'];
                            $upd['Intake1'] = json_encode($intake, JSON_UNESCAPED_UNICODE);
                        }
                        db_update('cgo_deals_tb1', 'DEALid1', $p['DEALid1'], $upd);
                        audit('IMPORT', 'cgo_deals_tb1:' . $p['DEALid1'], $old, $upd + ['source' => 'GHL CSV']);
                        $made['update']++;
                        continue;
                    }
                    $cli = $p['CLIid1'];
                    $key = strtolower($p['Company1']);
                    if (!$cli && isset($newClients[$key])) {
                        $cli = $newClients[$key];
                    }
                    if (!$cli) {
                        $crow = ['Uid1' => me_id(), 'Code1' => next_code('cgo_clients_tb1', 'Code1', 'CL-', 4), 'Company1' => $p['Company1'], 'Industry1' => $p['Industry1'], 'Status1' => 'Prospect', 'PTRid1' => $p['PTRid1']];
                        $cli = db_insert('cgo_clients_tb1', $crow);
                        audit('IMPORT', "cgo_clients_tb1:$cli", null, $crow + ['source' => 'GHL CSV']);
                        $newClients[$key] = $cli;
                        $made['clients']++;
                        if ($p['ContactName'] !== '' || $p['Email1'] !== '') {
                            $n = ['Uid1' => me_id(), 'CLIid1' => $cli, 'Name1' => $p['ContactName'] ?: 'Contact from GHL', 'Email1' => $p['Email1'] ?: null, 'Phone1' => $p['Phone1'] ?: null, 'Primary1' => 1];
                            $nid = db_insert('cgo_contacts_tb1', $n);
                            audit('IMPORT', "cgo_contacts_tb1:$nid", null, $n + ['source' => 'GHL CSV']);
                        }
                    }
                    $dups = recent_deals((int) $cli);
                    $intake = array_filter(['recommendedPackage' => $p['package'], 'consents' => ['marketing' => !empty($raw['MarketingConsent']), 'privacy' => true]]);
                    $row = ['Uid1' => me_id(), 'CLIid1' => $cli, 'PTRid1' => $p['PTRid1'], 'RefCLIid1' => $p['RefCLIid1'], 'OwnerUid1' => me_id(), 'Title1' => $p['Title1'], 'Type1' => 'New', 'Source1' => $p['Source1'], 'Stage1' => $p['Stage1'],
                        'Value1' => $p['Value1'], 'MRR1' => '0.00', 'Prob1' => stage_prob($p['Stage1']), 'Referred1' => $p['PTRid1'] || $p['RefCLIid1'] ? date('Y-m-d') : null, 'WhiteLabel1' => $p['WhiteLabel1'],
                        'Intake1' => json_encode($intake, JSON_UNESCAPED_UNICODE), 'GhlRef1' => $p['GhlRef1'], 'LostReason1' => $p['Stage1'] === 'Closed Lost' ? 'Other' : null, 'Closed1' => $p['Stage1'] === 'Closed Lost' ? date('Y-m-d') : null];
                    $id = db_insert('cgo_deals_tb1', $row);
                    audit('IMPORT', "cgo_deals_tb1:$id", null, $row + ['source' => 'GHL CSV']);
                    if ($dups) {
                        db_insert('notes_tb1', ['Uid1' => me_id(), 'Ref1' => "cgo_deals_tb1:$id", 'Type1' => 'Internal', 'Visible1' => 0,
                            'Body1' => 'DUPLICATE LEAD WARNING (GHL import): the client already has deal #' . $dups[0]['DEALid1'] . ' from ' . substr($dups[0]['DEALdate1'], 0, 10) . '. Attribution stays with the earlier record.']);
                    }
                    $made['create']++;
                }
                audit('IMPORT', 'cgo_deals_tb1:0', null, $made + ['rows' => count($plan), 'source' => 'GHL CSV']);
                return $made;
            });
            json_out($res + ['message' => "IMPORTED // {$res['create']} NEW, {$res['update']} UPDATED, {$res['skip']} SKIPPED, {$res['clients']} NEW CLIENTS"]);
    }
} catch (Throwable $e) {
    fail_server($e);
}
