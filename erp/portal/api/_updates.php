<?php
// Client Portal - what is new and what waits for the client. One source for the NEWS bell, the menu counts (updates.php) and
// 00 // OVERVIEW (overview.php), so they always agree. Only facts the client already sees in 01-08 (also the team's work reports and the
// files staff made visible, as soon as they are added); never internal notes or hidden files.
//   news   : [{key, page, text, at, todo, level?, action?, by?, days?}] newest first.
//   todo   : every item waiting for the client, most urgent first. level 1 = urgent (an invoice due today or late, or a proposal about to expire),
//            2 = important (sign, review, answer, an invoice due within a week), 3 = when you can (a later invoice, a rating).
//   stamps : one short code per page; it changes when that page would show something different.
declare(strict_types=1);

const NEWS_DAYS = 30;
const SOON_DAYS = 3;
const WEEK_DAYS = 7;

/** Days from today to a date: 0 today, negative when it has passed. */
function days_to(string $date): int
{
    return (int) (new DateTime('today'))->diff(new DateTime(substr($date, 0, 10)))->format('%r%a');
}

function portal_updates(array $c): array
{
    $id = (int) $c['CLIid1'];
    $since = date('Y-m-d', strtotime('-' . NEWS_DAYS . ' days'));
    $news = [];
    $add = function (string $key, string $page, string $text, ?string $at, ?array $todo = null) use (&$news, $since): void {
        if ($at !== null && substr($at, 0, 10) >= $since || $todo) {
            $news[] = ['key' => $key, 'page' => $page, 'text' => $text, 'at' => $at, 'todo' => $todo !== null] + ($todo ?? []);
        }
    };
    // One thing the client must do: level 1 urgent, 2 important, 3 when you can. $by = last day to do it.
    $do = fn (int $level, string $action, ?string $by = null): array => ['level' => $level, 'action' => $action, 'by' => $by, 'days' => $by ? days_to($by) : null];

    $pros = db_all("SELECT p.PROid1, p.Version1, p.Title1, p.Status1, p.Sent1, p.Valid1, t.CTRid1, t.Status1 AS CtrStatus1,
                           (SELECT MAX(f.FILdate1) FROM files_tb1 f WHERE f.Ref1 = CONCAT('cgo_contracts_tb1:', t.CTRid1) AND f.Kind1 = 'Contract') AS Signed1
                      FROM cgo_proposals_tb1 p JOIN cgo_deals_tb1 d ON d.DEALid1 = p.DEALid1
                      LEFT JOIN cgo_contracts_tb1 t ON t.CTRid1 = (SELECT MAX(x.CTRid1) FROM cgo_contracts_tb1 x WHERE x.PROid1 = p.PROid1 AND x.Status1 <> 'Cancelled')
                     WHERE d.CLIid1 = ? AND p.Sent1 IS NOT NULL AND p.Status1 IN ('Sent','Accepted','Declined','Expired') ORDER BY p.PROid1 DESC LIMIT 100", [$id]);
    foreach ($pros as $p) {
        $toSign = $p['CtrStatus1'] === 'Sent' && !$p['Signed1'];
        $act = $toSign ? 'READ AND SIGN →' : 'READ AND ANSWER →';
        if ($p['Status1'] === 'Sent' && (!$p['Valid1'] || $p['Valid1'] >= date('Y-m-d'))) {
            $add("pro:{$p['PROid1']}", "#/proposals/{$p['PROid1']}", ($toSign ? 'PROPOSAL AND CONTRACT READY TO READ AND SIGN' : 'PROPOSAL READY TO READ') . " // {$p['Title1']}", $p['Sent1'],
                $do($p['Valid1'] && days_to($p['Valid1']) <= SOON_DAYS ? 1 : 2, $act, $p['Valid1']));
        } elseif ($p['Status1'] === 'Accepted' && $toSign) {
            $add("ctr:{$p['CTRid1']}", "#/proposals/{$p['PROid1']}", "CONTRACT READY TO SIGN // {$p['Title1']}", $p['Sent1'], $do(2, $act));
        }
    }

    $tasks = db_all("SELECT d.DLVid1, d.Title1, d.Status1, d.ClientReq1, d.Version1, d.Due1, d.ClientDecision1, p.Code1,
                            (SELECT MAX(n.NOTdate1) FROM notes_tb1 n WHERE n.Ref1 = CONCAT('coo_deliverables_tb1:', d.DLVid1) AND n.Type1 = 'Review' AND n.Visible1 = 1 AND n.Body1 LIKE 'SENT FOR CLIENT ACCEPTANCE%') AS Asked1
                       FROM coo_deliverables_tb1 d JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1
                      WHERE v.CLIid1 = ? AND p.Status1 <> 'Cancelled' ORDER BY d.DLVid1", [$id]);
    foreach ($tasks as $t) {
        if ($t['Status1'] === 'For Review' && (int) $t['ClientReq1'] && $t['Asked1']) {
            $add("rev:{$t['DLVid1']}:{$t['Version1']}", "#/reviews/{$t['DLVid1']}", "PLEASE REVIEW // {$t['Code1']} {$t['Title1']}", $t['Asked1'], $do(2, 'REVIEW NOW →'));
        }
    }

    $projects = db_all("SELECT p.PRJid1, p.Code1, p.Name1, p.Status1, p.Due1, p.Delivered1, p.Onboarded1 FROM coo_projects_tb1 p JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1
                         WHERE v.CLIid1 = ? AND p.Status1 <> 'Cancelled' ORDER BY p.PRJid1", [$id]);
    foreach ($projects as $p) {
        $add("prj:{$p['PRJid1']}", "#/projects/{$p['PRJid1']}", "YOUR PROJECT HAS STARTED // {$p['Code1']}", $p['Onboarded1']);
        $add("done:{$p['PRJid1']}", "#/projects/{$p['PRJid1']}", "YOUR PROJECT WAS DELIVERED // {$p['Code1']}", $p['Delivered1']);
    }

    $reports = db_all("SELECT r.REPid1, r.Type1, r.Version1, r.Sent1, p.Code1 FROM coo_reports_tb1 r JOIN coo_projects_tb1 p ON p.PRJid1 = r.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1
                        WHERE v.CLIid1 = ? AND r.Status1 = 'Sent' ORDER BY r.REPid1 DESC LIMIT 60", [$id]);
    foreach ($reports as $r) {
        $add("rep:{$r['REPid1']}", "#/reports/{$r['REPid1']}", 'NEW ' . strtoupper($r['Type1']) . " REPORT // {$r['Code1']}", $r['Sent1']);
    }

    $invoices = db_all("SELECT i.INVid1, i.No1, i.Issue1, i.Due1, i.Balance1, i.Status1, (SELECT MAX(y.PAYdate1) FROM cfo_payments_tb1 y WHERE y.INVid1 = i.INVid1) AS LastPay
                          FROM cfo_invoices_tb1 i JOIN vw_contracts1 v ON v.CTRid1 = i.CTRid1
                         WHERE v.CLIid1 = ? AND i.Status1 IN ('Sent','Partially Paid','Paid') ORDER BY i.INVid1 DESC LIMIT 60", [$id]);
    $told = invoice_requests(array_column($invoices, 'INVid1')); // I'VE PAID or tokens for the whole balance: Finance checks, nothing left for the client to do
    foreach ($invoices as $i) {
        if ($i['Status1'] === 'Paid') {
            $add("paid:{$i['INVid1']}", '#/invoices', "PAYMENT RECEIVED, THANK YOU // {$i['No1']}", $i['LastPay']);
        } else {
            $ask = $told[(int) $i['INVid1']] ?? ['paid' => false, 'sdt' => null];
            $left = $ask['sdt'] ? (string) db_val('SELECT GREATEST(0, CAST(? AS DECIMAL(18,2)) - CAST(? AS DECIMAL(18,2)))', [$i['Balance1'], $ask['sdt']]) : (string) $i['Balance1'];
            $add("inv:{$i['INVid1']}", '#/invoices', "INVOICE {$i['No1']} // US\$" . number_format((float) $left, 2) . ($ask['sdt'] ? ' AFTER YOUR TOKENS' : '') . " DUE {$i['Due1']}", $i['Issue1'],
                $ask['paid'] || (float) $left <= 0 ? null : $do(days_to($i['Due1']) <= 0 ? 1 : (days_to($i['Due1']) <= WEEK_DAYS ? 2 : 3), 'PAY →', $i['Due1']));
        }
    }

    $tokens = db_all("SELECT COMid1, Amount1, PaidOn1 FROM cfo_commissions_tb1 WHERE RefCLIid1 = ? AND PayAs1 = 'SDT' AND Status1 = 'Paid' ORDER BY COMid1 DESC LIMIT 20", [$id]);
    foreach ($tokens as $k) {
        $add("sdt:{$k['COMid1']}", '#/services', "YOU RECEIVED {$k['Amount1']} SERVICE DISCOUNT TOKENS (SDT)", $k['PaidOn1']);
    }
    $work = work_assets();
    foreach ($work as $k => $w) {
        $add("work:$k", $w['Status1'] === 'Completed' ? '#/assets' : "#/reviews/$k", "FINISHED WORK ADDED TO YOUR ASSETS // {$w['Project']} {$w['Title1']}", $w['Status1'] === 'Completed' ? $w['added'] : null);
    }

    // The team's work as it happens, also before QA (02 REVIEWS · WORK IN PROGRESS, 03 REPORTS · WORK REPORTS, 05 ASSETS).
    $workReports = client_work_reports();
    foreach ($workReports as $w) {
        $add("wrk:{$w['NOTid1']}", "#/reviews/{$w['DLVid1']}", "NEW WORK FROM YOUR TEAM // {$w['Project']} {$w['Title1']} (BY " . strtoupper($w['by']) . ')', $w['at']);
    }
    $uploads = db_all("SELECT f.FILid1, f.Name1, f.FILdate1, d.DLVid1, d.Title1, p.Code1 FROM files_tb1 f JOIN users_tb1 u ON u.Uid1 = f.Uid1
                         JOIN coo_deliverables_tb1 d ON f.Ref1 = CONCAT('coo_deliverables_tb1:', d.DLVid1) JOIN coo_projects_tb1 p ON p.PRJid1 = d.PRJid1 JOIN vw_contracts1 v ON v.CTRid1 = p.CTRid1
                        WHERE v.CLIid1 = ? AND p.Status1 <> 'Cancelled' AND f.Visible1 = 1 AND f.Class1 <> 'Restricted' AND u.Utype1 <> 'CLIENT' AND f.FILdate1 >= ?
                        ORDER BY f.FILid1 DESC LIMIT 40", [$id, $since]);
    foreach ($uploads as $f) {
        $add("upl:{$f['FILid1']}", "#/reviews/{$f['DLVid1']}", "NEW FILE FROM YOUR TEAM // {$f['Name1']} ON {$f['Code1']} {$f['Title1']}", $f['FILdate1']);
    }
    $progress = progress_rows();

    $tickets = db_all('SELECT TKTid1, No1, Subject1, Status1, Csat1, Resolved1 FROM coo_tickets_tb1 WHERE CLIid1 = ? ORDER BY TKTid1 DESC LIMIT 100', [$id]);
    $replies = db_all("SELECT n.NOTid1, n.NOTdate1, t.TKTid1, t.No1, t.Subject1 FROM coo_tickets_tb1 t JOIN notes_tb1 n ON n.Ref1 = CONCAT('coo_tickets_tb1:', t.TKTid1) JOIN users_tb1 u ON u.Uid1 = n.Uid1
                        WHERE t.CLIid1 = ? AND n.Visible1 = 1 AND n.Type1 <> 'Internal' AND u.Utype1 <> 'CLIENT' ORDER BY n.NOTid1 DESC LIMIT 20", [$id]);
    $waiting = array_column(array_filter($tickets, fn ($t) => $t['Status1'] === 'Waiting on Client'), null, 'TKTid1');
    $asked = [];
    foreach ($replies as $r) {
        if (isset($waiting[$r['TKTid1']]) && !isset($asked[$r['TKTid1']])) { // our latest message on a request that waits for the client's answer
            $asked[$r['TKTid1']] = $r;
            continue;
        }
        $add("tkt:{$r['NOTid1']}", "#/support/{$r['TKTid1']}", "NEW REPLY ON {$r['No1']} // {$r['Subject1']}", $r['NOTdate1']);
    }

    foreach ($waiting as $k => $t) {
        $add("wait:$k:" . ($asked[$k]['NOTid1'] ?? 0), "#/support/$k", "WE NEED YOUR ANSWER ON {$t['No1']} // {$t['Subject1']}", $asked[$k]['NOTdate1'] ?? null, $do(2, 'ANSWER →'));
    }
    foreach ($tickets as $t) {
        if (in_array($t['Status1'], ['Resolved', 'Closed'], true) && $t['Csat1'] === null && $t['Resolved1'] && substr($t['Resolved1'], 0, 10) >= $since) {
            $add("rate:{$t['TKTid1']}", "#/support/{$t['TKTid1']}", "PLEASE RATE OUR HELP ON {$t['No1']} // {$t['Subject1']}", $t['Resolved1'], $do(3, 'RATE →'));
        }
    }

    $assets = db_all("SELECT ASTid1, Name1, Url1, Renewal1, Access1, Status1 FROM cto_assets_tb1 WHERE CLIid1 = ? AND Status1 <> 'Retired' ORDER BY ASTid1", [$id]);

    usort($news, fn ($a, $b) => [$b['at'] ?? '', $b['key']] <=> [$a['at'] ?? '', $a['key']]);
    $stamp = fn (...$x) => substr(hash('sha256', json_encode($x)), 0, 12);
    $todo = array_values(array_filter($news, fn ($n) => $n['todo']));
    usort($todo, fn ($a, $b) => [$a['level'], $a['by'] ?? '9999', $a['at'] ?? '', $a['key']] <=> [$b['level'], $b['by'] ?? '9999', $b['at'] ?? '', $b['key']]);
    return ['news' => array_slice($news, 0, 40), 'todo' => $todo, 'stamps' => [
        'overview' => $stamp(date('Y-m-d'), $c, $todo, $news, $projects, $invoices, $tickets),
        'projects' => $stamp($work, $projects, $tasks, $pros, $invoices, $tickets), 'reviews' => $stamp($tasks, $tickets, $progress, $uploads), 'reports' => $stamp($reports, $workReports), 'invoices' => $stamp($invoices, $told, $tokens),
        'assets' => $stamp($assets, $work, $progress, $uploads), 'support' => $stamp($tickets, $replies), 'services' => $stamp($tokens, $pros, $projects, $invoices), 'proposals' => $stamp($pros),
    ]];
}
