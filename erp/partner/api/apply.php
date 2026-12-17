<?php
// Partner portal - public GROWTH PARTNER APPLICATION (quick onboarding: the ID + one approval by the CTO or IT staff).
//   GET  csrf  -> a CSRF token for this browser session (nobody is signed in yet)
//   POST apply -> multipart form + file (government ID). In ONE transaction it creates:
//        users_tb1        PARTNER login with the applicant's own password, Ustats1 = 'Pending' (cannot sign in yet)
//        cgo_partners_tb1 Pending, Kyc1 = Submitted, PortalUid1 = that login, sponsor from the referral code
//        files_tb1        the ID: Kind 'Government ID', Class Restricted, outside the web root
//        tasks_tb1        ACCESS_GRANT to the CTO system: "PARTNER APPLICATION" (CTO 01 USERS & ACCESS → ACCESS TASKS)
//   Abuse limits: honeypot field, 3 applications per network per day, 30 per hour in total.
//   Nothing here can create any other account type: Utype1 is fixed to PARTNER and Ustats1 to Pending.
declare(strict_types=1);
const APP_SYSTEM = 'partner';
require_once __DIR__ . '/../../shared/auth.php';

try {
    $a = action(['csrf'], ['apply']);
    if ($a === 'csrf') {
        json_out(['csrf' => csrf_token()]);
    }
    if (current_user()) {
        json_error('YOU ARE SIGNED IN // SIGN OUT FIRST TO APPLY AS A NEW GROWTH PARTNER', 409);
    }
    $in = input();
    if (trim((string) ($in['Website1'] ?? '')) !== '') {      // honeypot: people never see this field
        json_out(['message' => 'APPLICATION SENT']);
    }
    if ((int) db_val("SELECT COUNT(*) FROM audit_tb1 WHERE Action1 = 'APPLY' AND Ip1 = ? AND AUDdate1 > DATE_SUB(NOW(), INTERVAL 1 DAY)", [client_ip()]) >= 3
        || (int) db_val("SELECT COUNT(*) FROM audit_tb1 WHERE Action1 = 'APPLY' AND AUDdate1 > DATE_SUB(NOW(), INTERVAL 1 HOUR)") >= 30) {
        json_error('TOO MANY APPLICATIONS RIGHT NOW // PLEASE TRY AGAIN LATER', 429);
    }

    $v = validate($in, [
        'Name1'    => ['str', 150, true],
        'Email1'   => ['email', true],
        'Phone1'   => ['str', 30, true],
        'Sponsor1' => ['str', 30, false],
        'Uname1'   => ['str', 50, true],
    ]);
    $pass = pass_clean((string) ($in['Password1'] ?? '')); // saved the same way on every device (shared/crypto.php)
    $uname = strtolower($v['Uname1']);
    if (!preg_match('/^[a-z0-9._-]{3,50}$/', $uname)) {
        json_error('USERNAME: 3-50 LOWERCASE LETTERS, DIGITS, DOT, DASH OR UNDERSCORE', 422);
    }
    if (!preg_match('/^[0-9+()\-\s]{7,30}$/', $v['Phone1'])) {
        json_error('PHONE: DIGITS, SPACES, +, - AND ( ) ONLY', 422);
    }
    if (($problem = password_problem($pass, $uname)) !== null) {
        json_error('PASSWORD: ' . $problem, 422);
    }
    if (($in['Consent1'] ?? '') !== '1' || ($in['Terms1'] ?? '') !== '1') {
        json_error('TICK BOTH BOXES: THE PROGRAM TERMS AND THE ID CHECK', 422);
    }
    if (($bad = religion_scan($v['Name1'])) !== null) {
        json_error($bad, 422);
    }
    $ext = strtolower(pathinfo((string) ($_FILES['file']['name'] ?? ''), PATHINFO_EXTENSION));
    if (!in_array($ext, ['pdf', 'png', 'jpg', 'jpeg'], true)) {
        json_error('ATTACH A PDF, PNG OR JPG OF YOUR GOVERNMENT ID', 415);
    }

    $email = strtolower($v['Email1']);
    $taken = db_val('SELECT 1 FROM users_tb1 WHERE LOWER(Uname1) = ?', [strtolower($uname)]);
    // an email may apply again only after a rejected application (that login is Disabled, the partner Inactive)
    $emailUsed = db_val("SELECT 1 FROM users_tb1 WHERE LOWER(Uemail1) = ? AND Ustats1 <> 'Disabled'", [$email])
        || db_val("SELECT 1 FROM cgo_partners_tb1 WHERE LOWER(Email1) = ? AND NOT (Status1 = 'Inactive' AND Kyc1 = 'Rejected')", [$email]);
    if ($taken || $emailUsed) {
        json_error('THIS USERNAME OR EMAIL IS ALREADY REGISTERED // PICK ANOTHER USERNAME, OR SIGN IN', 409);
    }

    // Sponsor (kt_refferal rules): the partner types only the number (004 -> KAM-PTR-004). The sponsor must exist,
    // be Active, not terminated, and have a verified ID. No code -> directly under KAM's main account (KAM-PTR-000).
    $code = ptr_code_normalize($v['Sponsor1'] ?? null);
    $parent = $code ? db_one('SELECT * FROM cgo_partners_tb1 WHERE Code1 = ?', [$code]) : null;
    if ($code && !$parent) {
        json_error("SPONSOR CODE $code DOES NOT EXIST // CHECK IT, OR LEAVE IT EMPTY", 422);
    }
    if ($parent && !ptr_is_main($parent)) {
        if ($parent['Status1'] !== 'Active' || ptr_state($parent) === 'terminated') {
            json_error("SPONSOR $code IS NOT ACTIVE // ASK THEM, OR LEAVE THE SPONSOR NUMBER EMPTY", 422);
        }
        if ($parent['Kyc1'] !== 'Approved') {
            json_error("SPONSOR $code HAS NOT FINISHED ID VERIFICATION YET // ASK THEM TO VERIFY, OR LEAVE THE SPONSOR NUMBER EMPTY", 422);
        }
    }
    $parent ??= ptr_main();
    $isCo = $parent && !ptr_is_main($parent);

    $out = db_tx(function () use ($v, $uname, $email, $pass, $parent, $isCo) {
        $uid = db_insert('users_tb1', [
            'Uname1' => $uname, 'Upass1' => password_hash($pass, defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_DEFAULT),
            'Unamefull1' => $v['Name1'], 'Utype1' => 'PARTNER', 'Ustats1' => 'Pending', 'Uemail1' => $email,
            'Upermission1' => json_encode(perms_for('PARTNER', null)), 'Umust1' => 0, 'Usess1' => 0,
        ]);
        audit('CREATE', "users_tb1:$uid", null, ['Uname1' => $uname, 'Utype1' => 'PARTNER', 'Ustats1' => 'Pending', 'via' => 'online application'], $uid);

        $row = ['Uid1' => $uid, 'Code1' => ptr_next_code(), 'Name1' => $v['Name1'], 'Type1' => $isCo ? 'Co-Growth Partner' : 'Growth Partner',
            'ParentPTRid1' => $parent ? (int) $parent['PTRid1'] : null, 'Contact1' => $v['Name1'], 'Email1' => $email, 'Phone1' => $v['Phone1'],
            'PortalUid1' => $uid, 'Kyc1' => 'Submitted', 'Status1' => 'Pending'];
        $pid = db_insert('cgo_partners_tb1', $row);
        $ref = "cgo_partners_tb1:$pid";
        audit('CREATE', $ref, null, $row + ['via' => 'online application'], $uid);

        $fid = file_upload($ref, ['Kind1' => 'Government ID', 'Class1' => 'Restricted', 'Name1' => 'Government ID ' . $row['Code1'] . ' ' . date('Y-m-d'), 'Visible1' => 0, 'Expires1' => null], $uid);

        $task = ['Uid1' => $uid, 'Type1' => 'ACCESS_GRANT', 'FromSys1' => 'partner', 'ToSys1' => 'cto', 'Ref1' => $ref,
            'Title1' => mb_substr("PARTNER APPLICATION // {$row['Code1']} {$v['Name1']} // CHECK THE ID, THEN APPROVE", 0, 200),
            'AssignUid1' => null, 'AssignType1' => 'CTO', 'Due1' => date('Y-m-d H:i:s', strtotime('+2 weekdays')), 'Status1' => 'Open',
            'Note1' => 'Online application: login ' . $uname . ($isCo ? ', sponsor ' . $parent['Code1'] : ', no sponsor code: under the KAM main account') . '. One decision unlocks the login, verifies the partner, approves the ID and starts the 3-month Basic term.'];
        $tid = db_insert('tasks_tb1', $task);
        audit('CREATE', "tasks_tb1:$tid", null, $task, $uid);
        audit('APPLY', $ref, null, ['Code1' => $row['Code1'], 'FILid1' => $fid, 'TSKid1' => $tid], $uid);
        return $row['Code1'];
    });
    json_out(['Code1' => $out, 'message' => "APPLICATION SENT // YOUR PARTNER ID IS $out. KAM CHECKS YOUR ID, USUALLY WITHIN 2 BUSINESS DAYS. SIGN IN WITH YOUR USERNAME ONCE IT IS APPROVED."]);
} catch (Throwable $e) {
    fail_server($e);
}
