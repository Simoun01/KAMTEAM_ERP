<?php
// CGO Growth Desk - 00 // OVERVIEW. DAILY: today's sales pipeline and referral updates (new leads, stage moves,
// follow-ups due, referrals received). WEEKLY: the departmental review (leads by source, qualified, proposals, wins,
// partner referrals). MONTHLY: the CGO reporting accountability (qualified leads, valid referrals, partner-converted
// clients, conversion rate) and exceptions; the four KPI reports come from kpi.php. WORKLIST: the MY QUEUE work lists.
declare(strict_types=1);
const APP_SYSTEM = 'cgo';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_cgo.php';

$user = require_login();

/** Deal rows (alias d, client c) in my scope with extra conditions. */
function deals_where(string $extra, array $params, string $select = 'd.DEALid1, d.Title1, d.Stage1, d.Source1, d.Type1, d.Value1, d.Prob1, d.Expected1, d.Closed1, d.Referred1, d.PTRid1, c.Company1, u.Unamefull1 AS OwnerName', string $tail = 'ORDER BY d.DEALid1 DESC LIMIT 100'): array
{
    [$ds, $dp] = deal_scope('d', 'c');
    return db_all("SELECT $select FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 JOIN users_tb1 u ON u.Uid1 = d.OwnerUid1 WHERE $ds AND $extra $tail", array_merge($dp, $params));
}

/** Stage moves recorded in the audit log between two datetimes (scoped). */
function stage_moves(string $from, string $to): array
{
    [$ds, $dp] = deal_scope('d', 'c');
    return db_all("SELECT a.AUDdate1, a.Before1, a.After1, d.DEALid1, d.Title1, c.Company1, x.Unamefull1 AS Actor
                     FROM audit_tb1 a JOIN cgo_deals_tb1 d ON a.Ref1 = CONCAT('cgo_deals_tb1:', d.DEALid1) JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 LEFT JOIN users_tb1 x ON x.Uid1 = a.Uid1
                    WHERE a.System1 = 'cgo' AND a.Action1 = 'STAGE' AND a.AUDdate1 BETWEEN ? AND ? AND $ds ORDER BY a.AUDid1 DESC LIMIT 200", array_merge([$from, $to], $dp));
}

try {
    $a = action(['daily', 'weekly', 'monthly', 'worklist'], []);
    require_any(['cgo.clients.view', 'cgo.pipeline.view', 'cgo.proposals.view', 'cgo.contracts.view', 'cgo.partners.view', 'cgo.kpi.view']);
    $pipe = can('cgo.pipeline.view');

    switch ($a) {
        case 'daily':
            $day = (string) q('date', date('Y-m-d'));
            validate(['d' => $day], ['d' => ['date', true]]);
            $out = ['date' => $day];
            if ($pipe) {
                $out['newLeads'] = deals_where('DATE(d.DEALdate1) = ?', [$day]);
                $out['moves'] = array_map(function ($m) {
                    $b = json_decode((string) $m['Before1'], true) ?: [];
                    $af = json_decode((string) $m['After1'], true) ?: [];
                    return ['DEALid1' => $m['DEALid1'], 'Title1' => $m['Title1'], 'Company1' => $m['Company1'], 'from' => $b['Stage1'] ?? null, 'to' => $af['Stage1'] ?? null, 'at' => $m['AUDdate1'], 'Actor' => $m['Actor']];
                }, stage_moves("$day 00:00:00", "$day 23:59:59"));
                [$ds, $dp] = deal_scope('d', 'c');
                $out['followUps'] = db_all("SELECT n.NOTid1, n.Body1, n.Due1, n.Ref1, d.DEALid1, d.Title1, c.Company1 FROM notes_tb1 n JOIN cgo_deals_tb1 d ON n.Ref1 = CONCAT('cgo_deals_tb1:', d.DEALid1) JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1
                                             WHERE n.Due1 IS NOT NULL AND n.Due1 <= ? AND n.Due1 >= DATE_SUB(?, INTERVAL 7 DAY) AND d.Stage1 NOT IN ('Closed Won','Closed Lost') AND $ds ORDER BY n.Due1", array_merge([$day, $day], $dp));
                $out['closingThisWeek'] = deals_where("d.Stage1 NOT IN ('Closed Won','Closed Lost') AND d.Expected1 BETWEEN ? AND DATE_ADD(?, INTERVAL 7 DAY)", [$day, $day], tail: 'ORDER BY d.Expected1 LIMIT 50');
                $out['overdueExpected'] = (int) count(deals_where("d.Stage1 NOT IN ('Closed Won','Closed Lost') AND d.Expected1 < ?", [$day], 'd.DEALid1', 'LIMIT 500'));
                $out['referrals'] = deals_where('d.PTRid1 IS NOT NULL AND (d.Referred1 BETWEEN DATE_SUB(?, INTERVAL 7 DAY) AND ? OR DATE(d.DEALdate1) = ?)', [$day, $day, $day],
                    'd.DEALid1, d.Title1, d.Stage1, d.Referred1, c.Company1, u.Unamefull1 AS OwnerName, (SELECT p.Code1 FROM cgo_partners_tb1 p WHERE p.PTRid1 = d.PTRid1) AS PartnerCode');
            }
            if (can('cgo.contracts.view')) {
                [$cs, $cp] = deal_scope('v', 'v');
                $out['signedToday'] = db_all("SELECT v.CTRid1, v.No1, v.Company1, v.Total1 FROM vw_contracts1 v WHERE v.Signed1 = ? AND $cs", array_merge([$day], $cp));
                $out['awaitingActivation'] = db_all("SELECT v.CTRid1, v.No1, v.Company1, v.Signed1, DATEDIFF(?, v.Signed1) AS days FROM vw_contracts1 v WHERE v.Status1 = 'Signed' AND COALESCE(v.Activation1, '') <> 'Approved' AND $cs ORDER BY v.Signed1", array_merge([$day], $cp));
            }
            json_out($out);

        case 'weekly':
            $d = (string) q('date', date('Y-m-d'));
            validate(['d' => $d], ['d' => ['date', true]]);
            $mon = date('Y-m-d', strtotime($d . ' -' . ((int) date('N', strtotime($d)) - 1) . ' days'));
            $sun = date('Y-m-d', strtotime("$mon +6 days"));
            $out = ['from' => $mon, 'to' => $sun];
            if ($pipe) {
                [$ds, $dp] = deal_scope('d', 'c');
                $q = fn (string $sql, array $p = []) => db_all($sql, array_merge($p, $dp));
                $out['bySource'] = $q("SELECT d.Source1, COUNT(*) AS n FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE DATE(d.DEALdate1) BETWEEN ? AND ? AND $ds GROUP BY d.Source1 ORDER BY n DESC", [$mon, $sun]);
                $moves = stage_moves("$mon 00:00:00", "$sun 23:59:59");
                $out['qualified'] = count(array_filter($moves, fn ($m) => (json_decode((string) $m['After1'], true)['Stage1'] ?? '') === 'Qualified'));
                $out['proposals'] = db_all("SELECT p.PROid1, p.Title1, p.Status1, p.Total1, p.Sent1, c.Company1 FROM cgo_proposals_tb1 p JOIN cgo_deals_tb1 d ON d.DEALid1 = p.DEALid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1
                                             WHERE (p.Sent1 BETWEEN ? AND ? OR DATE(p.PROdate1) BETWEEN ? AND ?) AND p.Status1 <> 'Deleted' AND $ds ORDER BY p.PROid1 DESC", array_merge([$mon, $sun, $mon, $sun], $dp));
                $out['wins'] = deals_where("d.Stage1 = 'Closed Won' AND d.Closed1 BETWEEN ? AND ?", [$mon, $sun]);
                $out['losses'] = deals_where("d.Stage1 = 'Closed Lost' AND d.Closed1 BETWEEN ? AND ?", [$mon, $sun], 'd.DEALid1, d.Title1, d.LostReason1, d.Value1, c.Company1, u.Unamefull1 AS OwnerName');
                $out['referrals'] = deals_where('d.PTRid1 IS NOT NULL AND d.Referred1 BETWEEN ? AND ?', [$mon, $sun]);
                $out['pipeline'] = $q("SELECT d.Stage1, COUNT(*) AS n, COALESCE(SUM(d.Value1), 0) AS value, COALESCE(SUM(ROUND(d.Value1 * d.Prob1 / 100, 2)), 0) AS weighted
                                         FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE d.Stage1 NOT IN ('Closed Won','Closed Lost') AND $ds GROUP BY d.Stage1
                                        ORDER BY FIELD(d.Stage1,'New','Contacted','Qualified','Discovery','Proposal Sent','Negotiation')");
                $out['byOwner'] = $q("SELECT u.Unamefull1 AS OwnerName, SUM(DATE(d.DEALdate1) BETWEEN ? AND ?) AS leads, SUM(d.Stage1 = 'Closed Won' AND d.Closed1 BETWEEN ? AND ?) AS won,
                                             SUM(d.Stage1 NOT IN ('Closed Won','Closed Lost')) AS open FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 JOIN users_tb1 u ON u.Uid1 = d.OwnerUid1
                                       WHERE $ds GROUP BY u.Uid1, u.Unamefull1 ORDER BY won DESC, open DESC", [$mon, $sun, $mon, $sun]);
            }
            json_out($out);

        case 'monthly':
            $p = (string) q('period', date('Y-m', strtotime('first day of last month')));
            if (!period_ok($p)) {
                json_error('PERIOD MUST BE YYYY-MM', 422);
            }
            [$s, $e] = period_bounds($p);
            $out = ['period' => $p];
            if ($pipe) {
                [$ds, $dp] = deal_scope('d', 'c');
                $created = db_one("SELECT COUNT(*) AS leads, SUM(d.Stage1 IN ('Qualified','Discovery','Proposal Sent','Negotiation','Closed Won')) AS qualified
                                     FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE d.Type1 = 'New' AND DATE(d.DEALdate1) BETWEEN ? AND ? AND $ds", array_merge([$s, $e], $dp));
                $closed = db_one("SELECT SUM(d.Stage1 = 'Closed Won') AS won, SUM(d.Stage1 = 'Closed Lost') AS lost FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE d.Closed1 BETWEEN ? AND ? AND $ds", array_merge([$s, $e], $dp));
                $partnerWon = db_all("SELECT d.* FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE d.PTRid1 IS NOT NULL AND d.Stage1 = 'Closed Won' AND d.Closed1 BETWEEN ? AND ? AND $ds", array_merge([$s, $e], $dp));
                $valid = array_filter($partnerWon, fn ($d) => attribution($d)['valid']);
                $referrals = db_all("SELECT d.* FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE d.PTRid1 IS NOT NULL AND d.Referred1 BETWEEN ? AND ? AND $ds", array_merge([$s, $e], $dp));
                $won = (int) $closed['won'];
                $lost = (int) $closed['lost'];
                $out['accountability'] = [
                    'leads' => (int) $created['leads'], 'qualified' => (int) $created['qualified'],
                    'referrals' => count($referrals), 'validReferrals' => count(array_filter($referrals, fn ($d) => attribution($d)['valid'])),
                    'partnerConverted' => count(array_unique(array_column($valid, 'CLIid1'))), 'won' => $won, 'lost' => $lost,
                    'conversionPct' => $won + $lost ? number_format($won * 100 / ($won + $lost), 2, '.', '') : '0.00',
                ];
                $out['exceptions'] = [
                    'stale' => deals_where("d.Stage1 NOT IN ('Closed Won','Closed Lost') AND DATEDIFF(NOW(), " . DEAL_LAST_TOUCH . ') >= 7', [], 'd.DEALid1, d.Title1, d.Stage1, c.Company1, u.Unamefull1 AS OwnerName, DATEDIFF(NOW(), ' . DEAL_LAST_TOUCH . ') AS idleDays', 'ORDER BY idleDays DESC LIMIT 50'),
                    'attributionFailed' => array_values(array_map(fn ($d) => ['DEALid1' => $d['DEALid1'], 'Title1' => $d['Title1'], 'Stage1' => $d['Stage1'], 'label' => attribution($d)['label']],
                        array_filter(db_all("SELECT d.* FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE d.PTRid1 IS NOT NULL AND d.Stage1 <> 'Closed Lost' AND $ds", $dp), fn ($d) => !attribution($d)['valid']))),
                ];
            }
            if (can('cgo.contracts.view')) {
                [$cs, $cp] = deal_scope('v', 'v');
                $out['exceptions']['slowActivation'] = db_all("SELECT v.CTRid1, v.No1, v.Company1, v.Signed1, DATEDIFF(CURDATE(), v.Signed1) AS days FROM vw_contracts1 v
                                                                WHERE v.Status1 = 'Signed' AND COALESCE(v.Activation1, '') <> 'Approved' AND v.Signed1 <= DATE_SUB(CURDATE(), INTERVAL 5 DAY) AND $cs", $cp);
                $out['exceptions']['renewalsNoDeal'] = db_all("SELECT v.CTRid1, v.No1, v.Company1, v.End1, DATEDIFF(v.End1, CURDATE()) AS daysLeft FROM vw_contracts1 v
                                                                WHERE v.Status1 = 'Signed' AND v.End1 BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 30 DAY) AND $cs
                                                                  AND NOT EXISTS (SELECT 1 FROM cgo_deals_tb1 r WHERE r.CLIid1 = v.CLIid1 AND r.Type1 = 'Renewal' AND r.DEALdate1 >= DATE_SUB(v.End1, INTERVAL 120 DAY))", $cp);
                $out['churned'] = db_all("SELECT v.CTRid1, v.No1, v.Company1, v.End1, v.MRR1 FROM vw_contracts1 v WHERE v.Status1 = 'Ended' AND v.EndReason1 = 'Churned' AND v.End1 BETWEEN ? AND ? AND $cs", array_merge([$s, $e], $cp));
            }
            json_out($out);

        case 'worklist':
            $out = [];
            if ($pipe) {
                // deputies (Sales Manager, BDM) see their own stale deals here; the CGO and CEO see all
                $mine = cgo_sees_all() && !is_role('CGO', 'CEO') && !q('all') ? ['d.OwnerUid1 = ?', [me_id()]] : ['1 = 1', []];
                $out['staleDeals'] = deals_where("d.Stage1 NOT IN ('Closed Won','Closed Lost') AND DATEDIFF(NOW(), " . DEAL_LAST_TOUCH . ") >= 7 AND {$mine[0]}", $mine[1],
                    'd.DEALid1, d.Title1, d.Stage1, d.Value1, c.Company1, u.Unamefull1 AS OwnerName, DATEDIFF(NOW(), ' . DEAL_LAST_TOUCH . ') AS idleDays', 'ORDER BY idleDays DESC LIMIT 30');
            }
            if (can('cgo.proposals.view')) {
                [$ds, $dp] = deal_scope('d', 'c');
                foreach (db_all("SELECT p.* FROM cgo_proposals_tb1 p WHERE p.Status1 IN ('Scope Review','Pending Discount','Sent')") as $op) {
                    sync_proposal($op);
                }
                $rows = db_all("SELECT p.PROid1, p.Title1, p.Status1, p.Version1, p.Total1, p.Valid1, c.Company1 FROM cgo_proposals_tb1 p JOIN cgo_deals_tb1 d ON d.DEALid1 = p.DEALid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1
                                 WHERE p.Status1 IN ('Scope Review','Pending Discount','Ready') AND $ds ORDER BY p.PROid1", $dp);
                foreach ($rows as &$r) {
                    $rv = proposal_reviews((int) $r['PROid1']);
                    $r['waitingOn'] = $r['Status1'] === 'Ready' ? 'SEND TO CLIENT' : implode(' + ', array_filter([
                        ($rv['scope']['coo']['Status1'] ?? '') === 'Open' ? 'COO SCOPE' : null, ($rv['scope']['cto']['Status1'] ?? '') === 'Open' ? 'CTO SCOPE' : null,
                        ($rv['discount']['Status1'] ?? '') === 'Open' ? 'CFO DISCOUNT' : null]));
                }
                unset($r);
                $out['proposals'] = $rows;
            }
            if (can('cgo.contracts.view')) {
                [$cs, $cp] = deal_scope('v', 'v');
                foreach (db_all("SELECT * FROM vw_contracts1 WHERE Status1 = 'Compliance Review'") as $cr) {
                    sync_contract($cr);
                }
                $out['contracts'] = db_all("SELECT v.CTRid1, v.No1, v.Company1, v.Status1, v.Signed1, v.Activation1, v.DownPct1,
                                                   (SELECT t.Status1 FROM tasks_tb1 t WHERE t.Type1 = 'CONTRACT_REVIEW' AND t.Ref1 = CONCAT('cgo_contracts_tb1:', v.CTRid1) ORDER BY t.TSKid1 DESC LIMIT 1) AS Review
                                              FROM vw_contracts1 v WHERE (v.Status1 IN ('Draft','Compliance Review','Sent') OR (v.Status1 = 'Signed' AND COALESCE(v.Activation1, '') <> 'Approved')) AND $cs ORDER BY v.CTRid1", $cp);
                $out['renewals'] = db_all("SELECT v.CTRid1, v.No1, v.Company1, v.End1, v.MRR1, DATEDIFF(v.End1, CURDATE()) AS daysLeft,
                                                  (SELECT r.DEALid1 FROM cgo_deals_tb1 r WHERE r.CLIid1 = v.CLIid1 AND r.Type1 = 'Renewal' AND r.DEALdate1 >= DATE_SUB(v.End1, INTERVAL 120 DAY) LIMIT 1) AS renewalDeal
                                             FROM vw_contracts1 v WHERE v.Status1 = 'Signed' AND v.End1 BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 60 DAY) AND $cs ORDER BY v.End1", $cp);
            }
            if (can('cgo.partners.verify') || can('cgo.partners.manage')) {
                $out['partners'] = db_all("SELECT PTRid1, Code1, Name1, Type1, Status1, PTRdate1 FROM cgo_partners_tb1 WHERE Status1 IN ('Pending','Verified') ORDER BY PTRdate1");
            }
            $out['collections'] = db_all("SELECT t.TSKid1, t.Title1, t.Due1, t.Note1, t.Ref1, i.No1, i.Balance1, i.Due1 AS InvDue, v.Company1, DATEDIFF(CURDATE(), i.Due1) AS daysLate
                                            FROM tasks_tb1 t JOIN cfo_invoices_tb1 i ON t.Ref1 = CONCAT('cfo_invoices_tb1:', i.INVid1) JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1
                                           WHERE t.Type1 = 'COLLECTION' AND t.ToSys1 = 'cgo' AND t.Status1 = 'Open' AND (t.AssignUid1 = ? OR v.AcctUid1 = ? OR ? = 1) ORDER BY t.Due1",
                [me_id(), me_id(), is_role('CGO', 'CEO') ? 1 : 0]);
            json_out($out);
    }
} catch (Throwable $e) {
    fail_server($e);
}
