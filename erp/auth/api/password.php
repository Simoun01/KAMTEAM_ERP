<?php
// Password change (KT-IT-003 sec 2): at least 14 characters (passphrases with spaces welcome),
// up to 128, must not contain the username, not on the common/breached list, no forced expiry.
//   GET  suggest -> a generated passphrase
//   POST change  -> {current (when signed in), new}
declare(strict_types=1);
const APP_SYSTEM = 'auth';
require_once __DIR__ . '/../../shared/auth.php';

const WORDS = ['amber', 'anchor', 'apron', 'atlas', 'bamboo', 'banner', 'basil', 'beacon', 'birch', 'bistro', 'blanket', 'bonfire',
    'breeze', 'bridge', 'bronze', 'cactus', 'canyon', 'carbon', 'cedar', 'cellar', 'chalk', 'cherry', 'cinder', 'citrus', 'clover',
    'cobalt', 'comet', 'copper', 'coral', 'cotton', 'crater', 'crimson', 'dawn', 'delta', 'denim', 'desert', 'drift', 'dune', 'eagle',
    'ember', 'falcon', 'fern', 'fiddle', 'fjord', 'flint', 'forest', 'fossil', 'galaxy', 'garnet', 'ginger', 'glacier', 'granite',
    'gravel', 'harbor', 'hazel', 'helmet', 'heron', 'hollow', 'honey', 'horizon', 'indigo', 'island', 'ivory', 'jasmine', 'jungle',
    'kayak', 'kettle', 'lagoon', 'lantern', 'lava', 'lemon', 'linen', 'lotus', 'magnet', 'mango', 'maple', 'marble', 'meadow',
    'mesa', 'meteor', 'mint', 'monsoon', 'mosaic', 'nectar', 'nickel', 'nomad', 'oasis', 'ocean', 'olive', 'onyx', 'orbit',
    'orchid', 'otter', 'paddle', 'papaya', 'pebble', 'pepper', 'pilot', 'pine', 'planet', 'plaza', 'prairie', 'quartz', 'quill',
    'radar', 'raven', 'reef', 'ribbon', 'river', 'rocket', 'saddle', 'saffron', 'salmon', 'sapphire', 'satin', 'sierra', 'signal',
    'silver', 'sketch', 'slate', 'sparrow', 'spruce', 'summit', 'tango', 'thistle', 'thunder', 'timber', 'topaz', 'tulip', 'tundra',
    'valley', 'velvet', 'violet', 'walnut', 'willow', 'window', 'yarrow', 'zephyr'];

try {
    $a = action(['suggest'], ['change']);
    if ($a === 'suggest') {
        $w = [];
        for ($i = 0; $i < 4; $i++) {
            $w[] = WORDS[random_int(0, count(WORDS) - 1)];
        }
        json_out(['passphrase' => implode(' ', $w) . ' ' . random_int(10, 99)]);
    }

    $in = input();
    $new = pass_clean((string) ($in['new'] ?? '')); // saved the same way on every device (shared/crypto.php)
    $duringLogin = ($_SESSION['stage'] ?? '') === 'change' && !empty($_SESSION['pending_uid']);
    if ($duringLogin) {
        $uid = (int) $_SESSION['pending_uid'];
    } else {
        $me = require_login();
        $uid = $me['Uid1'];
    }
    $u = db_one('SELECT Uid1, Uname1, Upass1, Usess1 FROM users_tb1 WHERE Uid1 = ?', [$uid]);
    if (!$duringLogin && pass_check((string) ($in['current'] ?? ''), (string) $u['Upass1']) === null) {
        audit('PASSWORD_FAIL', "users_tb1:$uid", null, null);
        json_error('CURRENT PASSWORD IS INCORRECT', 401);
    }
    if ($why = password_problem($new, $u['Uname1'])) {
        json_error($why, 422);
    }
    if (pass_check($new, (string) $u['Upass1']) !== null) {
        json_error('CHOOSE A DIFFERENT PASSWORD FROM THE CURRENT ONE', 422);
    }
    $algo = defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_BCRYPT;
    // Changing the password signs out every other session (Usess1 + 1).
    db_exec('UPDATE users_tb1 SET Upass1 = ?, Umust1 = 0, Usess1 = Usess1 + 1 WHERE Uid1 = ?', [password_hash($new, $algo), $uid]);
    audit('PASSWORD_CHANGE', "users_tb1:$uid", null, ['during_login' => $duringLogin], $uid);
    finalize_login($uid);
    json_out(['next' => 'done', 'csrf' => $_SESSION['csrf']]);
} catch (Throwable $e) {
    fail_server($e);
}
