<?php
// Partner portal - 05 // VERIFY ID (Manual sec 5: ID verification before the first payout).
//  GET  get    -> status, decision note, the files sent (names only; the partner cannot download them back).
//  POST upload -> one government ID (PDF / PNG / JPG, max 10 MB) stored OUTSIDE the web root as a Restricted file on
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
        if (in_array($p['Kyc1'], ['Submitted', 'Approved'], true)) {
            json_error($p['Kyc1'] === 'Approved' ? 'YOUR ID IS ALREADY VERIFIED' : 'YOUR ID IS BEING CHECKED // NO NEED TO SEND IT AGAIN', 409);
        }
        $ext = strtolower(pathinfo((string) ($_FILES['file']['name'] ?? ''), PATHINFO_EXTENSION));
        if (!in_array($ext, ['pdf', 'png', 'jpg', 'jpeg'], true)) {
            json_error('SEND A PDF, PNG OR JPG OF YOUR ID', 415);
        }
        $fid = db_tx(function () use ($p, $ref) {
            $fid = file_upload($ref, ['Kind1' => 'Government ID', 'Class1' => 'Restricted', 'Name1' => 'Government ID ' . $p['Code1'] . ' ' . date('Y-m-d'), 'Visible1' => 0, 'Expires1' => null]);
            db_update('cgo_partners_tb1', 'PTRid1', (int) $p['PTRid1'], ['Kyc1' => 'Submitted', 'KycUid1' => null, 'KycDate1' => null]);
            audit('KYC', $ref, ['Kyc1' => $p['Kyc1']], ['Kyc1' => 'Submitted', 'FILid1' => $fid]);
            return $fid;
        });
        json_out(['FILid1' => $fid, 'message' => 'ID RECEIVED // THE KAM TEAM CHECKS IT, USUALLY WITHIN 2 BUSINESS DAYS']);
    }

    $note = $p['Kyc1'] === 'Rejected' ? db_val("SELECT Body1 FROM notes_tb1 WHERE Ref1 = ? AND Body1 LIKE 'ID VERIFICATION REJECTED:%' ORDER BY NOTid1 DESC LIMIT 1", [$ref]) : null;
    json_out([
        'Kyc1' => $p['Kyc1'], 'KycDate1' => $p['KycDate1'], 'note' => $note ? trim(substr((string) $note, strlen('ID VERIFICATION REJECTED:'))) : null,
        'files' => db_all("SELECT Name1, FILdate1 FROM files_tb1 WHERE Ref1 = ? AND Kind1 = 'Government ID' ORDER BY FILid1 DESC", [$ref]),
    ]);
} catch (Throwable $e) {
    fail_server($e);
}
