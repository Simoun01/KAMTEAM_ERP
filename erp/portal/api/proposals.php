<?php
// Client Portal - 08 // PROPOSAL & CONTRACT: the proposals KAM TEAM sent to the signed-in client. SIGN -> the client signs the
// contract on the screen and gets the signed PDF (cgo/api/_agreement.php). ACCEPT (a proposal sent without a contract) -> the same step as MARK
// ACCEPTED in CGO 03 (draft contract, deal to Negotiation); DECLINE needs a reason. The deal owner gets a PROPOSAL_REPLY task.
// Drafts, internal reviews and proposals that were never sent are never shown (404).
declare(strict_types=1);
const APP_SYSTEM = 'portal';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_portal.php';
require_once __DIR__ . '/../../cgo/api/_cgo.php';

/** A proposal that was sent to this client, or 404. */
function my_proposal(int $id): array
{
    if (!db_val("SELECT 1 FROM cgo_proposals_tb1 p JOIN cgo_deals_tb1 d ON d.DEALid1 = p.DEALid1
                  WHERE p.PROid1 = ? AND d.CLIid1 = ? AND p.Sent1 IS NOT NULL AND p.Status1 IN ('Sent','Accepted','Declined','Expired')", [$id, cli_id()])) {
        json_error('NOT FOUND', 404);
    }
    return proposal_get($id);
}

try {
    $a = action(['list', 'get'], ['decide', 'sign']);
    $in = input();
    $c = portal_client();
    switch ($a) {
        case 'list':
            $rows = db_all("SELECT p.* FROM cgo_proposals_tb1 p JOIN cgo_deals_tb1 d ON d.DEALid1 = p.DEALid1
                             WHERE d.CLIid1 = ? AND p.Sent1 IS NOT NULL AND p.Status1 IN ('Sent','Accepted','Declined','Expired') ORDER BY p.PROid1 DESC LIMIT 100", [cli_id()]);
            $keep = array_flip(['PROid1', 'Version1', 'Title1', 'Status1', 'Total1', 'Valid1', 'Sent1', 'Decided1']);
            json_out(array_map(function ($p) use ($keep) {
                $p = sync_proposal($p);
                $k = in_array($p['Status1'], ['Sent', 'Accepted'], true) ? live_contract((int) $p['PROid1']) : null;
                return array_intersect_key($p, $keep) + ['toSign' => $k && $k['Status1'] === 'Sent' && !client_signed_file((int) $k['CTRid1'])];
            }, $rows));

        case 'get':
            $p = proposal_document(my_proposal(req_id()));
            client_viewed('cgo_proposals_tb1:' . $p['PROid1'], 'opened');
            // client-facing fields only: no owner ids, deal stage or internal review notes
            $out = array_intersect_key($p, array_flip(['PROid1', 'Version1', 'Title1', 'Summary1', 'Valid1', 'Status1', 'Sent1', 'Decided1', 'DiscountPct1', 'Subtotal1', 'Total1', 'Company1', 'Legal1', 'Country1', 'Currency1', 'AiLimit1',
                'money', 'deposit', 'plan', 'setupAfterDiscount', 'discountAmount', 'noGuarantee', 'schedules', 'preparedBy', 'accountTerms']));
            $out['lines'] = array_map(fn ($l) => array_intersect_key($l, array_flip(['SrvCode', 'SrvName', 'Description1', 'Qty1', 'Rate1', 'Amount1', 'Billing1'])), $p['lines']);
            $out['contact'] = $c['ContactName'];
            $out['contract'] = null;
            $k = live_contract((int) $p['PROid1']);
            if ($k && $k['Status1'] !== 'Draft' && ($f = agreement_file((int) $k['CTRid1']))) {
                $signed = client_signed_file((int) $k['CTRid1']);
                $out['contract'] = ['No1' => $k['No1'], 'Status1' => $k['Status1'], 'pdf' => (int) $f['FILid1'], 'signedPdf' => $signed ? (int) $signed['FILid1'] : null, 'signedOn' => $signed['FILdate1'] ?? null,
                    'issuedBy' => $f['ByName'], 'issuedOn' => $f['FILdate1'], 'canSign' => $k['Status1'] === 'Sent' && !$signed && in_array($p['Status1'], ['Sent', 'Accepted'], true)] + agreement_blocks((int) $k['CTRid1']);
            }
            json_out($out);

        case 'sign':
            $p = my_proposal(req_id());
            $k = live_contract((int) $p['PROid1']) ?? json_error('THERE IS NO CONTRACT TO SIGN YET', 409);
            $v = validate($in, ['Name1' => ['str', 120, true], 'Title1' => ['str', 100, true], 'Agree1' => ['bool']]);
            if (empty($v['Agree1'])) {
                json_error('TICK THE BOX TO CONFIRM YOU AGREE', 422);
            }
            client_sign($p, (int) $k['CTRid1'], $v['Name1'], $v['Title1'], signature_strokes($in['Sig1'] ?? null));
            json_out(['message' => 'SIGNED // THANK YOU. YOUR SIGNED COPY IS READY TO DOWNLOAD']);

        case 'decide':
            $p = my_proposal(req_id());
            $k = live_contract((int) $p['PROid1']);
            if (($in['decision'] ?? '') === 'Accepted' && $k && $k['Status1'] === 'Sent') {
                json_error('SIGN THE CONTRACT TO ACCEPT', 409);
            }
            $v = validate($in, ['decision' => ['enum', ['Accepted', 'Declined'], true], 'Note1' => ['text', 1000, false]]);
            proposal_decide($p, $v['decision'], $v['Note1'] ?? null, $c['ContactName']);
            json_out(['message' => $v['decision'] === 'Accepted' ? 'ACCEPTED // THANK YOU. WE WILL SEND YOU THE CONTRACT TO SIGN' : 'THANK YOU // WE HAVE TOLD YOUR KAM TEAM CONTACT']);
    }
} catch (Throwable $e) {
    fail_server($e);
}
