<?php
// CGO Growth Desk - the client contract ("KAM TEAM Client Onboarding Contracts" pack): text, PDF, and the client's e-signature.
// Not an endpoint (api/.htaccess blocks "_" files). Used by CGO 03 / 04 and by the client portal (08 PROPOSAL & CONTRACT).
//  * One source (agreement_blocks) makes both the screen the client reads and the PDF, so they always say the same.
//  * publish_agreement() stores the unsigned PDF (Kind Order Form, visible to the client) when the contract is sent.
//  * client_sign() rebuilds that PDF and compares its SHA-256 with the stored one: nobody signs a text that changed after sending.
//    Then it stores the signed PDF (Kind Contract). MARK SIGNED stays a staff step (CGO 04).
declare(strict_types=1);
if (!defined('APP_SYSTEM')) {
    http_response_code(404);
    exit;
}
require_once __DIR__ . '/../../shared/pdf.php';

/** KAM TEAM as written on every contract. Put the legal contracting name, registration number and business address here. */
const AGREEMENT_PARTY = ['name' => 'KAM TEAM', 'registration' => '', 'address' => ''];

/** Master service agreement: the 14 clauses of the contract pack, word for word. */
const AGREEMENT_CLAUSES = [
    ['1. Agreement structure', 'The parties agree that this master agreement, the signed order form, the selected service schedule(s), and any signed amendments define the engagement. Only selected services are included. Specific signed order terms prevail over general terms for the relevant project.'],
    ['2. Scope of work', 'KAM TEAM will perform the selected setup and monthly management services with reasonable professional care, subject to the agreed specifications, dependencies and client approvals.'],
    ['3. Fees and payment', 'All package prices are in USD. A 50% down payment is required before starting any one-time setup service. 10% of this down payment will be allocated to KAM / Affiliate Marketing. This allocation is part of the down payment, not an additional client fee. The remaining setup balance, monthly billing commencement, invoice due dates, taxes and approved third-party costs will be specified in the order form.'],
    ['4. Delivery and acceptance', 'The parties will agree in writing on milestones, deliverables, acceptance criteria, review periods and included revisions. KAM TEAM will notify the client when work is ready for review. The client will identify any material deviation from agreed specifications in writing; KAM TEAM will address confirmed in-scope deficiencies. Changes to requirements are handled under clause 6.'],
    ['5. Client responsibilities', 'The client will provide accurate business information, lawful content, necessary account permissions, a designated approver and timely feedback. The client is responsible for verifying business claims and authorizing publication, advertising spend and outreach. Delayed dependencies may require a revised schedule agreed by the parties.'],
    ['6. Changes and exclusions', 'Work beyond the selected schedule or agreed limits requires a written change order describing the additional scope, fees and timing before work begins. Advertising spend, hosting, domains, software subscriptions, messaging usage and other external costs are not assumed included unless expressly stated in the order form.'],
    ['7. Monthly services and support', 'Monthly management covers the tasks in the selected schedule and any agreed limits. Support hours, response targets, reporting frequency and maintenance coverage will be documented in the order form. New features and major redesigns require separate approval.'],
    ['8. Performance expectations', 'KAM TEAM does not guarantee search rankings, AI citations, leads, sales, revenue, platform approvals or uninterrupted third-party services. Results depend on market conditions, client inputs, budgets and external platforms.'],
    ['9. Confidentiality', 'Each party will protect nonpublic business, technical and customer information received from the other, use it only for the engagement, and disclose it only to authorized persons with appropriate confidentiality duties or when legally required. Public or independently obtained information is excluded.'],
    ['10. Data protection and access', 'The parties will use authorized access, least-privilege permissions where feasible, and reasonable safeguards. The client confirms authority to provide data and instruct processing. KAM TEAM will notify the client without undue delay of known incidents affecting client data. Where required, the parties will execute a separate data processing agreement before processing personal data. Sensitive or regulated information must not be shared without agreed safeguards.'],
    ['11. Intellectual property and licenses', 'Each party retains its pre-existing materials. Ownership or licensing of custom deliverables, source code, reusable components and handover materials must be specified in the order form. Third-party software remains subject to its own license terms. The client grants KAM TEAM permission to use supplied materials solely to deliver the engagement.'],
    ['12. Compliance and platform rules', 'Each party will comply with applicable laws and relevant platform terms. The client is responsible for lawful business claims, marketing permissions, consent records and, where applicable, the legality of its commission or network marketing plan. KAM TEAM will not knowingly implement unlawful instructions.'],
    ['13. Liability and disputes', 'Any negotiated liability limits, exclusions and exceptions must be recorded in the order form or an addendum, subject to applicable law. The parties will first attempt to resolve disputes through good-faith discussion. Governing law and dispute venue must be agreed before execution.'],
    ['14. Term and termination', 'The service term, renewal, notice, cancellation, refund and suspension rules must be agreed in the order form. On termination, the parties will settle amounts properly due and coordinate authorized data export, access removal and handover under the agreed exit terms. Confidentiality and applicable ownership obligations survive termination.'],
];

const AGREEMENT_AUTHORIZATION = [
    'Client will provide role-based account invitations where applicable.',
    'Client authorizes agreed configuration and testing within approved accounts.',
    'Client approval is required before public launch, paid campaigns or live outreach.',
    'Client will confirm applicable consent, privacy and data handling requirements.',
];
const AGREEMENT_ACK = 'By signing below, each authorized representative agrees to the master service agreement, completed order form, selected service schedules and any expressly incorporated signed addenda. '
    . 'The parties acknowledge the 50% setup down payment requirement and the KAM / Affiliate Marketing allocation described in clause 3. Electronic signatures and counterparts may be used where permitted by applicable law.';

/** The same contract without a setup deposit: clause 3 and the acknowledgement say how the setup fee is paid instead. */
const AGREEMENT_NO_DEPOSIT = [
    '3. Fees and payment' => 'All package prices are in USD. No setup deposit is required: nothing is paid before work starts. The setup fee is divided over the first biweekly invoices, as stated in the order form. 10% of the first half of the setup fee will be allocated to KAM / Affiliate Marketing. This allocation is part of the setup fee, not an additional client fee. Two invoices are sent each month, each with half of the monthly fee. Monthly billing commencement, invoice due dates, taxes and approved third-party costs will be specified in the order form.',
    'ack' => 'By signing below, each authorized representative agrees to the master service agreement, completed order form, selected service schedules and any expressly incorporated signed addenda. '
        . 'The parties acknowledge that no setup deposit is required, the division of the setup fee over the biweekly invoices, and the KAM / Affiliate Marketing allocation described in clause 3. Electronic signatures and counterparts may be used where permitted by applicable law.',
];

/** The same contract with a monthly fee only (custom package, no setup fee): clause 3 and the acknowledgement say so. */
const AGREEMENT_NO_SETUP = [
    '3. Fees and payment' => 'All package prices are in USD. This engagement has no setup fee and no down payment: nothing is paid before work starts. The monthly fee is invoiced from the monthly billing start in the order form. Invoice due dates, taxes and approved third-party costs will be specified in the order form.',
    'ack' => 'By signing below, each authorized representative agrees to the master service agreement, completed order form, selected service schedules and any expressly incorporated signed addenda. '
        . 'The parties acknowledge that there is no setup fee and no down payment, and that the monthly fee is invoiced as stated in the order form. Electronic signatures and counterparts may be used where permitted by applicable law.',
];

/** The payment rows of the order form for a biweekly contract. $pay = deposit and balance. */
function biweekly_rows(array $c, array $pay): array
{
    $n = setup_parts($c);
    $m = plan_money((string) $c['Setup1'], (string) $c['MRR1'], $n);
    $rows = [];
    if (no_setup_fee($c)) {
        // monthly fee only: nothing about a setup fee to pay
    } elseif (no_deposit($c)) {
        $rows[] = ['Setup deposit', 'None. Nothing is paid before work starts'];
        $rows[] = ['How the setup fee is paid', $n === 1 ? doc_money((string) $m['part']) . ' on the first biweekly invoice, ' . doc_date($c['BalanceDue1'])
            : "In $n parts of " . doc_money((string) $m['part']) . ($m['lastPart'] !== $m['part'] ? ' (the last part is ' . doc_money((string) $m['lastPart']) . ')' : '') . ", one on each of the first $n biweekly invoices. First invoice: " . doc_date($c['BalanceDue1'])];
    } else {
        $rows[] = [rtrim(rtrim((string) $c['DownPct1'], '0'), '.') . '% down payment, due on signing', doc_money((string) $pay['dep'])];
        $rows[] = ['Remaining setup balance', doc_money((string) $pay['bal']) . ($c['BalanceDue1'] ? ', due ' . doc_date($c['BalanceDue1']) : '')];
    }
    if ((float) $c['MRR1'] > 0) {
        $rows[] = ['Monthly fee', doc_money((string) $c['MRR1']) . ($c['MonthlyStart1'] ? ', from ' . doc_date($c['MonthlyStart1']) : '') . ', paid as ' . doc_money((string) $m['half']) . ' on each biweekly invoice'];
    }
    $rows[] = ['Billing', "Biweekly: two invoices a month, 15 days apart, payment within {$c['Terms1']} days of the invoice"];
    return $rows;
}

/** "1234.50" -> "$1,234.50" (text only, no maths). */
function doc_money(string $v): string
{
    [$i, $d] = explode('.', $v . '.00');
    return '$' . preg_replace('/\B(?=(\d{3})+(?!\d))/', ',', $i) . '.' . substr($d . '00', 0, 2);
}

function doc_date(?string $d): string
{
    return $d ? date('j F Y', strtotime($d)) : 'Not applicable';
}

/** Everything the contract says, in reading order. Blocks: h (heading), sub, p, ul, kv, sign. */
function agreement_blocks(int $ctrId): array
{
    $c = db_one('SELECT ct.*, p.Version1 AS ProVersion, p.Title1 AS ProTitle, p.DiscountPct1, c.CLIid1, c.Company1, c.Legal1, c.Address1, c.Country1, c.AiLimit1
                   FROM cgo_contracts_tb1 ct JOIN cgo_proposals_tb1 p ON p.PROid1 = ct.PROid1 JOIN cgo_deals_tb1 d ON d.DEALid1 = p.DEALid1 JOIN cgo_clients_tb1 c ON c.CLIid1 = d.CLIid1 WHERE ct.CTRid1 = ?', [$ctrId]);
    $o = json_decode((string) $c['Order1'], true) ?: [];
    $pay = db_one('SELECT ROUND(CAST(? AS DECIMAL(18,2)) * CAST(? AS DECIMAL(5,2)) / 100, 2) AS dep, CAST(? AS DECIMAL(18,2)) - ROUND(CAST(? AS DECIMAL(18,2)) * CAST(? AS DECIMAL(5,2)) / 100, 2) AS bal',
        [$c['Setup1'], $c['DownPct1'], $c['Setup1'], $c['Setup1'], $c['DownPct1']]);
    $client = $c['Legal1'] ?: $c['Company1'];
    $party = [['KAM TEAM', implode(', ', array_filter(AGREEMENT_PARTY))], ['Client', $client]];
    if ($client !== $c['Company1']) {
        $party[] = ['Client trading name', $c['Company1']];
    }
    if ($c['Address1'] || $c['Country1']) {
        $party[] = ['Client address', implode(', ', array_filter([$c['Address1'], $c['Country1']]))];
    }
    array_push($party, ['Contract', $c['No1']], ['Proposal', "PRO-{$c['PROid1']} v{$c['ProVersion']}: {$c['ProTitle']}"], ['Effective date', doc_date($c['Start1'])]);
    $fees = [];
    foreach (lines_of((int) $c['PROid1']) as $l) {
        $qty = (string) preg_replace('/\.?0+$/', '', (string) $l['Qty1']);
        $fees[] = [$l['Billing1'], $l['Description1'] . ($l['Qty1'] !== '1.00' ? " ($qty x " . doc_money((string) $l['Rate1']) . ')' : '') . ': ' . doc_money((string) $l['Amount1'])];
    }
    $terms = [];
    foreach (ORDER_KEYS as $key => $label) {
        $terms[] = [$label, (string) ($o[$key] ?? '')];
    }
    if (!empty($o['special'])) {
        $terms[] = ['Agreed with this client', $o['special']];
    }
    if ($c['AiLimit1']) {
        $terms[] = ['AI use limit', $c['AiLimit1']];
    }
    $b = [['h', 'Parties'], ['kv', $party], ['h', 'Order form'], ['sub', 'Packages and prices (USD)'], ['kv', $fees], ['sub', 'Payment and dates'],
        ['kv', array_values(array_filter([
            $c['DiscountPct1'] !== '0.00' ? ['Discount on setup', rtrim(rtrim((string) $c['DiscountPct1'], '0'), '.') . '%'] : null,
            no_setup_fee($c) ? ['Setup fee', 'None. Monthly fee only: nothing is paid before work starts'] : ['Total setup fee', doc_money((string) $c['Setup1'])],
            ...($c['Frequency1'] === BIWEEKLY ? biweekly_rows($c, $pay) : [
            no_setup_fee($c) ? null : [rtrim(rtrim((string) $c['DownPct1'], '0'), '.') . '% down payment, due on signing', doc_money((string) $pay['dep'])],
            no_setup_fee($c) ? null : ['Remaining setup balance', doc_money((string) $pay['bal']) . ($c['BalanceDue1'] ? ', due ' . doc_date($c['BalanceDue1']) : '')],
            ['Monthly fee', doc_money((string) $c['MRR1']) . ($c['MonthlyStart1'] ? ', from ' . doc_date($c['MonthlyStart1']) : '')],
            ['Billing', "{$c['Frequency1']}, payment within {$c['Terms1']} days of the invoice"],
            ]),
            $c['End1'] ? ['Contract term', doc_date($c['Start1']) . ' to ' . doc_date($c['End1'])]
                : ['Contract term', 'From ' . doc_date($c['Start1']) . ", ongoing with no end date. Either side can end it with {$c['NoticeDays1']} days written notice"],
            ['Automatic renewal', !$c['End1'] ? 'Not needed: the contract has no end date' : ((int) $c['AutoRenew1'] ? "Yes, unless cancelled with {$c['NoticeDays1']} days notice" : 'No')],
            ['Reports', $c['Cadence1']], [$c['End1'] ? 'Total for the whole term' : 'Total for the first ' . ONGOING_VALUE_MONTHS . ' months', doc_money((string) $c['Total1'])],
        ]))], ['sub', 'Project terms'], ['kv', $terms]];
    if (!empty($o['accountTerms'])) { // contracts sent before this section existed stay word for word as signed
        foreach (account_terms($client) as [$head, $rows]) {
            $b[] = ['h', $head];
            foreach ($rows as [$label, $text]) {
                array_push($b, ['sub', $label], ['p', $text]);
            }
        }
    }
    foreach (proposal_schedules((int) $c['PROid1']) as $s) {
        $b[] = ['h', 'Service schedule: ' . $s['name']];
        foreach (['setup' => setup_label([$s]), 'monthly' => 'Monthly management'] as $part => $label) {
            if ($s[$part]) {
                array_push($b, ['sub', $label], ['ul', $s[$part]]);
            }
        }
    }
    $b[] = ['h', 'Master service agreement'];
    foreach (AGREEMENT_CLAUSES as [$title, $text]) {
        array_push($b, ['sub', $title], ['p', no_setup_fee($c) ? AGREEMENT_NO_SETUP[$title] ?? $text : (no_deposit($c) ? AGREEMENT_NO_DEPOSIT[$title] ?? $text : $text)]);
    }
    array_push($b, ['h', 'Onboarding authorization'], ['ul', AGREEMENT_AUTHORIZATION], ['h', 'Agreement and signatures'], ['p', no_setup_fee($c) ? AGREEMENT_NO_SETUP['ack'] : (no_deposit($c) ? AGREEMENT_NO_DEPOSIT['ack'] : AGREEMENT_ACK)], ['sign']);
    return ['no' => $c['No1'], 'client' => $client, 'blocks' => $b];
}

/** The PDF. $issued = ['by' => name, 'on' => Y-m-d]; $sig = null (still to sign) or ['name','title','email','at','strokes','hash']. */
function agreement_pdf(array $doc, array $issued, ?array $sig = null): string
{
    $pdf = new KamPdf("KAM TEAM // CONTRACT {$doc['no']} // CONFIDENTIAL");
    $pdf->text('KAM TEAM // CLIENT CONTRACT', 9, true, 0, 2);
    $pdf->text("Service agreement {$doc['no']}", 21, true, 0, 2);
    $pdf->text("Prepared for {$doc['client']}", 11, false, 0, 4);
    foreach ($doc['blocks'] as $b) {
        switch ($b[0]) {
            case 'h':
                $pdf->heading($b[1]);
                break;
            case 'sub':
                $pdf->text($b[1], 10.5, true, 0, 2, 32);
                break;
            case 'p':
                $pdf->text($b[1], 10, false, 0, 8);
                break;
            case 'ul':
                foreach ($b[1] as $x) {
                    $pdf->text('-  ' . $x, 10, false, 8, 1);
                }
                break;
            case 'kv':
                foreach ($b[1] as [$l, $v]) {
                    $pdf->row($l, (string) $v);
                }
                $pdf->text('', 5);
                break;
            case 'sign':
                $pdf->need(330);
                $pdf->text('For KAM TEAM', 11, true);
                $pdf->signature(null, $issued['by']);
                $pdf->text("Approved and issued electronically by {$issued['by']} on " . doc_date($issued['on']), 9, false, 0, 16);
                $pdf->text("For {$doc['client']}", 11, true);
                $pdf->signature($sig['strokes'] ?? null, $sig['name'] ?? null);
                if ($sig) {
                    $pdf->row('Signed by', $sig['name'] . ', ' . $sig['title']);
                    $pdf->row('Signed on', $sig['at']);
                    $pdf->row('Signed in', 'KAM TEAM client portal, login ' . $sig['email']);
                    $pdf->row('Document signed (SHA-256)', substr($sig['hash'], 0, 32) . ' ' . substr($sig['hash'], 32));
                } else {
                    $pdf->text('Signature, name, title and date', 9);
                }
        }
    }
    return $pdf->output();
}

/** The unsigned PDF the client received (the newest one the ERP made), with who issued it. */
function agreement_file(int $ctrId): ?array
{
    return db_one("SELECT f.*, u.Unamefull1 AS ByName FROM files_tb1 f JOIN users_tb1 u ON u.Uid1 = f.Uid1
                    WHERE f.Ref1 = ? AND f.Kind1 = 'Order Form' AND RIGHT(f.Name1, 12) = '_to_sign.pdf' AND f.Path1 IS NOT NULL AND f.Visible1 = 1 ORDER BY f.FILid1 DESC LIMIT 1", ["cgo_contracts_tb1:$ctrId"]);
}

/** Stores the contract PDF for the client to read and sign. Call it when the contract becomes Sent. */
function publish_agreement(int $ctrId): int
{
    $doc = agreement_blocks($ctrId);
    $by = (string) db_val('SELECT Unamefull1 FROM users_tb1 WHERE Uid1 = ?', [me_id()]);
    return file_store("cgo_contracts_tb1:$ctrId", 'Order Form', $doc['no'] . '_to_sign.pdf', agreement_pdf($doc, ['by' => $by, 'on' => date('Y-m-d')]), true);
}

/** Hand-drawn signature: [[[x, y], ...], ...] inside 1000 x 300. Null when the client uses the typed name. */
function signature_strokes(mixed $in): ?array
{
    if ($in === null || $in === '') {
        return null;
    }
    $out = [];
    $n = 0;
    foreach (is_array($in) ? array_slice($in, 0, 80) : [] as $s) {
        $line = [];
        foreach (is_array($s) ? array_values($s) : [] as $p) {
            if (!is_array($p) || !is_numeric($p[0] ?? null) || !is_numeric($p[1] ?? null) || ++$n > 5000) {
                json_error('THE SIGNATURE COULD NOT BE READ // CLEAR IT AND SIGN AGAIN', 422);
            }
            $line[] = [max(0, min(1000, (int) $p[0])), max(0, min(300, (int) $p[1]))];
        }
        if ($line) {
            $out[] = $line;
        }
    }
    if ($n < 8) {
        json_error('PLEASE SIGN IN THE BOX, OR CHOOSE TO USE YOUR TYPED NAME', 422);
    }
    return $out;
}

/** The signed PDF, when the client signed this contract in the portal. */
function client_signed_file(int $ctrId): ?array
{
    return db_one("SELECT f.FILid1, f.Name1, f.FILdate1 FROM files_tb1 f JOIN users_tb1 u ON u.Uid1 = f.Uid1 WHERE f.Ref1 = ? AND f.Kind1 = 'Contract' AND u.Utype1 = 'CLIENT' ORDER BY f.FILid1 DESC LIMIT 1", ["cgo_contracts_tb1:$ctrId"]);
}

/** The client signs: accepts the proposal when it still waits, stores the signed PDF and tells the deal owner. */
function client_sign(array $p, int $ctrId, string $name, string $title, ?array $strokes): void
{
    db_tx(function () use ($p, $ctrId, $name, $title, $strokes) {
        $ref = "cgo_contracts_tb1:$ctrId";
        $c = db_one('SELECT * FROM cgo_contracts_tb1 WHERE CTRid1 = ? FOR UPDATE', [$ctrId]); // one signature, also on a double click
        if (client_signed_file($ctrId)) {
            json_error('THIS CONTRACT IS ALREADY SIGNED // REFRESH THE PAGE', 409);
        }
        $file = agreement_file($ctrId);
        if (!$c || $c['Status1'] !== 'Sent' || !$file || !in_array($p['Status1'], ['Sent', 'Accepted'], true)) {
            json_error('THIS CONTRACT IS NOT OPEN FOR SIGNING // REFRESH THE PAGE', 409);
        }
        $doc = agreement_blocks($ctrId);
        $issued = ['by' => $file['ByName'], 'on' => substr((string) $file['FILdate1'], 0, 10)];
        $sent = (string) file_load_bytes((string) $file['Path1']);
        $hash = hash('sha256', $sent);
        if ($sent === '' || $hash !== hash('sha256', agreement_pdf($doc, $issued))) {
            json_error('A DETAIL IN THIS CONTRACT CHANGED AFTER WE SENT IT // PLEASE ASK US TO SEND IT AGAIN', 409);
        }
        if ($p['Status1'] === 'Sent') {
            proposal_decide($p, 'Accepted', 'Accepted by signing contract ' . $c['No1'], $name, false);
        }
        $sig = ['name' => $name, 'title' => $title, 'email' => (string) current_user()['Uemail1'], 'at' => date('j F Y, H:i') . ' (' . date_default_timezone_get() . ')', 'strokes' => $strokes, 'hash' => $hash];
        $id = file_store($ref, 'Contract', $c['No1'] . '_signed.pdf', agreement_pdf($doc, $issued, $sig), true);
        audit('CLIENT_SIGN', $ref, null, ['FILid1' => $id, 'name' => $name, 'title' => $title, 'method' => $strokes ? 'drawn' : 'typed', 'sha256Sent' => $hash]);
        reply_task($p, 'CLIENT SIGNED THE CONTRACT', "$name ($title) signed {$c['No1']} in the client portal. The signed PDF is in FILES.\nNext: open {$c['No1']} in 04 CONTRACTS and click MARK SIGNED.");
    });
}
