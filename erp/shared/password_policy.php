<?php
// KAM ERP shared library - password policy (KT-IT-003 sec 2), used by password change and the
// public Growth Partner application: at least 14 characters (passphrases welcome), up to 128,
// must not contain the username, not on the common / breached list, not predictable.
declare(strict_types=1);

function password_problem(string $new, string $username): ?string
{
    $len = mb_strlen($new);
    if ($len < 14) {
        return 'USE AT LEAST 14 CHARACTERS (A PASSPHRASE OF 3-4 WORDS WORKS WELL)';
    }
    if ($len > 128) {
        return 'USE AT MOST 128 CHARACTERS';
    }
    if ($username !== '' && stripos($new, $username) !== false) {
        return 'THE PASSWORD MUST NOT CONTAIN YOUR USERNAME';
    }
    $list = __DIR__ . '/data/common-passwords.txt';
    if (is_file($list)) {
        $needle = mb_strtolower($new);
        $fh = fopen($list, 'r');
        while (($line = fgets($fh)) !== false) {
            if (trim($line) !== '' && mb_strtolower(trim($line)) === $needle) {
                fclose($fh);
                return 'THIS PASSWORD IS ON THE COMMON / BREACHED LIST';
            }
        }
        fclose($fh);
    }
    if (preg_match('/^(.)\1+$/', $new) || preg_match('/^(0123456789|1234567890|abcdefghij|qwertyuiop)/i', $new)) {
        return 'THIS PASSWORD IS TOO PREDICTABLE';
    }
    return null;
}
