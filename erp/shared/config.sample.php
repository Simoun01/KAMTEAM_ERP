<?php
// ============================================================================
// KAM ERP - configuration SAMPLE (safe to commit; contains no secrets).
//
// Copy this file to config.php OUTSIDE the web root, for example:
//   /home/<account>/erp_private/config.php      (shared hosting: one level above public_html)
//   C:\xampp\erp_private\config.php              (local XAMPP)
// or point the ERP_CONFIG environment variable at it.
//
// APP_KEY decrypts the credential vault, MFA secrets and chro_private_tb1.
// Its master copy is sealed OFFLINE with the CTO and the CEO-approved backup admin.
// Generate one with:  php -r "echo base64_encode(random_bytes(32)), PHP_EOL;"
// ============================================================================
declare(strict_types=1);

return [
    'db_host'       => 'localhost',
    'db_name'       => 'ERP_num2020',
    // One MySQL user per system (least privilege). See the CTO README "GRANT script".
    // Map APP_SYSTEM => [user, password]; 'default' is used when a system has no entry.
    'db_users'      => [
        'default' => ['erp_app', 'change-me'],
        // 'cto'    => ['erp_cto', '...'],
        // 'chro'   => ['erp_chro', '...'],
    ],
    'app_key'       => 'REPLACE_WITH_BASE64_32_BYTES',
    'cookie_domain' => '',              // '' = current host
    'cookie_path'   => '/erp/',         // the ERP's URL folder (local XAMPP: '/KAMTEAM_ERP/erp/')
    'cookie_secure' => true,            // false only for http://localhost development
    'files_dir'     => '/home/<account>/erp_private/files',  // uploads, OUTSIDE the web root
    'timezone'      => 'Asia/Manila',
    'debug'         => false,           // never true in production
];
