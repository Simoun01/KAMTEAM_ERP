<?php
// Partner portal - 05 // VERIFY ID (Manual sec 5: ID verification before the first payout).
//  GET  get    -> status, decision note, the files sent (names only; the partner cannot download them back).
//  POST upload -> one government ID (again after a rejection: Rejected -> Submitted, a new KYC_CHECK task for the CGO) (PDF / PNG / JPG, max 10 MB) stored OUTSIDE the web root as a Restricted file on
//                 the partner record (Kind Government ID). Status -> Submitted; the CGO team approves or rejects in CGO 05.
declare(strict_types=1);
const APP_SYSTEM = 'partner';
require_once __DIR__ . '/../../shared/auth.php';
require_once __DIR__ . '/_partner.php';
require_once __DIR__ . '/../../shared/files.php';

try {
    $a = action(['get'], ['upload']);
    $in = input();
    $p = partner_me();
    $ref = 'cgo_partners_tb1:' . $p['PTRid1'];

    if ($a === 'upload') {
        $fid = ptr_kyc_receive($p); // first ID, or a new one after a rejection
        json_out(['FILid1' => $fid, 'message' => $p['Kyc1'] === 'Rejected'
            ? 'NEW ID RECEIVED // THE KAM TEAM CHECKS IT AGAIN, USUALLY WITHIN 2 BUSINESS DAYS'
            : 'ID RECEIVED // THE KAM TEAM CHECKS IT, USUALLY WITHIN 2 BUSINESS DAYS']);
    }

    $note = $p['Kyc1'] === 'Rejected' ? db_val("SELECT Body1 FROM notes_tb1 WHERE Ref1 = ? AND Body1 LIKE 'ID VERIFICATION REJECTED:%' ORDER BY NOTid1 DESC LIMIT 1", [$ref]) : null;
    json_out([
        'Kyc1' => $p['Kyc1'], 'KycDate1' => $p['KycDate1'], 'note' => $note ? trim(substr((string) $note, strlen('ID VERIFICATION REJECTED:'))) : null,
        'files' => kyc_files($ref, (string) $p['Kyc1']),
        'rejections' => kyc_rejections($ref),
    ]);
} catch (Throwable $e) {
    fail_server($e);
}
