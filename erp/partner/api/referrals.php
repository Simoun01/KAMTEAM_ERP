<?php
// Partner portal - 02 // REFERRALS (Manual sec 7: first submission wins; credited for the attribution window, 90 days).
//  GET  list  -> the partner's referral submissions (REFERRAL tasks) and the deals KAM created from them (company + stage
//               + window only; never the client's contacts, the deal value or internal notes).
//  POST refer -> REFERRAL task to CGO (Sales). Sales qualifies it and creates the deal in the CGO pipeline with this partner
//               and Referred1 = the submission date, the normal ERP flow: proposal -> contract -> deposit -> activation.
declare(strict_types=1);
const APP_SYSTEM = 'partner';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_partner.php';
require_once __DIR__ . '/../../cgo/api/_cgo.php';

try {
    $a = action(['list', 'tree'], ['refer']);
    $in = input();
    $p = partner_me();
    if ($a === 'tree') {
        // MY TREE (kt_refferal): me at the top, then everyone I recruited and everyone they recruited.
        // Nothing above me is shown except my sponsor's code and name.
        ptr_sweep();
        $up = $p['ParentPTRid1'] ? db_one('SELECT Code1, Name1 FROM cgo_partners_tb1 WHERE PTRid1 = ?', [(int) $p['ParentPTRid1']]) : null;
        json_out(['tree' => ptr_tree((int) $p['PTRid1']), 'sponsor' => $up ? ['code' => $up['Code1'], 'name' => $up['Code1'] === PTR_MAIN_CODE ? 'KAM TEAM (main account)' : $up['Name1']] : null,
            'invite' => 'apply.html?ref=' . rawurlencode((string) $p['Code1'])]);
    }
    $days = (int) setting('cgo.attribution_days', '90');

    if ($a === 'refer') {
        if ($p['Status1'] !== 'Active') {
            json_error('YOUR PARTNER ACCOUNT IS NOT ACTIVE YET // REFERRALS OPEN WHEN KAM ACTIVATES IT', 409);
        }
        if (ptr_state($p) === 'terminated') {
            json_error('YOUR TERM HAS ENDED // RENEW WITH THE STANDARD PLAN TO REFER AGAIN', 409);
        }
        $v = validate($in, [
            'Company1' => ['str', 150, true], 'ContactName' => ['str', 150, true], 'Email1' => ['email', true], 'Phone1' => ['str', 30, false],
            'Package1' => ['enum', ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'Not sure'], true], 'Note1' => ['text', 600, false], 'Consent1' => ['bool'],
        ]);
        if (empty($v['Consent1'])) {
            json_error('CONFIRM THAT THE PROSPECT AGREED TO BE CONTACTED BY KAM TEAM', 422);
        }
        if (religion_scan(($v['Note1'] ?? '') . ' ' . $v['Company1'])) {
            json_error('PLEASE DO NOT SEND RELIGIOUS OR SPIRITUAL INFORMATION', 422);
        }
        // First submission wins: an existing client / prospect, or another open referral for the same email or company,
        // is not credited again. The answer never says who holds it.
        $known = db_val('SELECT 1 FROM cgo_contacts_tb1 WHERE LOWER(Email1) = LOWER(?) UNION SELECT 1 FROM cgo_clients_tb1 WHERE LOWER(Company1) = LOWER(?) LIMIT 1', [$v['Email1'], $v['Company1']])
            || db_val("SELECT 1 FROM tasks_tb1 WHERE Type1 = 'REFERRAL' AND Status1 = 'Open' AND (Note1 LIKE ? OR Title1 LIKE ?) LIMIT 1",
                ['%email: ' . strtolower($v['Email1']) . "\n%", '%// ' . mb_substr($v['Company1'], 0, 120)]);
        if ($known) {
            json_error('THIS PROSPECT IS ALREADY REGISTERED WITH KAM TEAM // FIRST SUBMISSION WINS (MANUAL SEC 7.1)', 409);
        }
        $today = date('Y-m-d');
        $note = "Growth Partner referral (Partner portal) // first submission $today, credited $days days.\n"
            . "partner: {$p['Code1']} {$p['Name1']}\n"
            . "company: {$v['Company1']}\ncontact: {$v['ContactName']}\nemail: " . strtolower($v['Email1']) . "\nphone: " . ($v['Phone1'] ?? '—') . "\n"
            . "interest: {$v['Package1']}\nconsent to contact: yes\n" . (empty($v['Note1']) ? '' : "note: {$v['Note1']}\n")
            . "SALES: CGO 02 PIPELINE > NEW CLIENT (GROWTH PARTNER) > CREATE. It fills in the form, credits {$p['Code1']} and closes this task.";
        $tid = db_tx(fn () => task_create('REFERRAL', 'cgo', 'cgo_partners_tb1:' . $p['PTRid1'], "PARTNER REFERRAL // {$p['Code1']} // " . mb_substr($v['Company1'], 0, 120), null, 'SALES',
            add_business_days(date('Y-m-d H:i:s'), 1), null, $note));
        json_out(['TSKid1' => $tid, 'message' => "THANK YOU // KAM SALES WILL CONTACT THE PROSPECT. YOU ARE CREDITED FOR $days DAYS FROM TODAY IF THEY PAY THE SETUP DEPOSIT."]);
    }

    $subs = db_all("SELECT TSKid1, Title1, Status1, TSKdate1, Done1 FROM tasks_tb1 WHERE Type1 = 'REFERRAL' AND Ref1 = ? ORDER BY TSKid1 DESC", ['cgo_partners_tb1:' . $p['PTRid1']]);
    foreach ($subs as &$s) {
        $s['Company1'] = trim((string) preg_replace('~^PARTNER REFERRAL // [^/]+ // ~', '', (string) $s['Title1']));
        unset($s['Title1']);
    }
    unset($s);
    $deals = db_all('SELECT d.DEALid1, d.Stage1, d.Referred1, d.Closed1, d.CLIid1, d.Title1, d.DEALdate1, d.PTRid1, c.Company1 FROM cgo_deals_tb1 d JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE d.PTRid1 = ? ORDER BY d.DEALdate1 DESC', [$p['PTRid1']]);
    $out = [];
    foreach ($deals as $d) {
        $att = attribution($d);
        $left = $d['Referred1'] && !$d['Closed1'] ? $days - (int) db_val('SELECT DATEDIFF(CURDATE(), ?)', [$d['Referred1']]) : null;
        $out[] = ['DEALid1' => $d['DEALid1'], 'Company1' => $d['Company1'], 'Stage1' => $d['Stage1'], 'Referred1' => $d['Referred1'], 'Closed1' => $d['Closed1'],
            'windowLeft' => $left, 'credited' => $att['valid'], 'label' => $att['valid'] ? 'CREDITED TO YOU' : 'NOT CREDITED // ' . preg_replace('~^ATTRIBUTION FAILED // ~', '', $att['label'])];
    }
    json_out(['submissions' => $subs, 'deals' => $out, 'days' => $days, 'canRefer' => $p['Status1'] === 'Active' && ptr_state($p) !== 'terminated']);
} catch (Throwable $e) {
    fail_server($e);
}
