<?php
// KAM ERP shared library - files_tb1 uploads and links.
// PDF, PNG, JPG, DOCX, XLSX, CSV; at most 10 MB; stored OUTSIDE the web root under a random name.
declare(strict_types=1);

const FILE_KINDS = ['Evidence', 'Contract', 'Order Form', 'NDA', 'DPA', 'PIA', 'Government ID', 'Resume', 'Certificate',
    'Acknowledgment', 'IT Acknowledgment', 'Payroll Register', 'Report', 'Brand Asset', 'Offboarding Sign-off',
    'Incident Evidence', 'Other'];
const FILE_CLASSES = ['Restricted', 'Confidential', 'Internal', 'Public'];
const FILE_TYPES = [
    'pdf'  => ['application/pdf'],
    'png'  => ['image/png'],
    'jpg'  => ['image/jpeg'],
    'jpeg' => ['image/jpeg'],
    'docx' => ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip', 'application/octet-stream'],
    'xlsx' => ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/zip', 'application/octet-stream'],
    'csv'  => ['text/csv', 'text/plain', 'application/csv', 'application/vnd.ms-excel'],
];
const FILE_MAX_BYTES = 10 * 1024 * 1024;

function files_dir(): string
{
    $dir = (string) erp_config('files_dir', '');
    if ($dir === '') {
        throw new RuntimeException('files_dir not configured');
    }
    return rtrim($dir, '/\\');
}

/** Validates common file metadata (Kind, Class, Visible, Expires, Name). */
function file_meta(array $in, string $defaultName = ''): array
{
    $v = validate($in, [
        'Kind1'    => ['enum', FILE_KINDS, true],
        'Class1'   => ['enum', FILE_CLASSES, true],
        'Name1'    => ['str', 200, false],
        'Visible1' => ['bool'],
        'Expires1' => ['date', false],
    ]);
    $v['Name1'] = ($v['Name1'] ?? '') !== '' ? $v['Name1'] : $defaultName;
    if ($v['Name1'] === '') {
        json_error('NAME1 IS REQUIRED', 422);
    }
    $v['Visible1'] = (int) ($v['Visible1'] ?? 0);
    if ($v['Class1'] === 'Restricted' && $v['Visible1']) {
        json_error('RESTRICTED FILES NEVER APPEAR IN THE PORTAL', 422);
    }
    return $v;
}

/** Stores $_FILES['file'] for $ref and inserts files_tb1. Returns FILid1. $uid = uploader when nobody is signed in (public application). */
function file_upload(string $ref, array $meta, ?int $uid = null): int
{
    if (!valid_ref($ref)) {
        json_error('INVALID REF', 422);
    }
    $f = $_FILES['file'] ?? null;
    if (!$f || ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        json_error('NO FILE RECEIVED', 422);
    }
    if ($f['size'] > FILE_MAX_BYTES) {
        json_error('FILE IS LARGER THAN 10 MB', 413);
    }
    $ext = strtolower(pathinfo((string) $f['name'], PATHINFO_EXTENSION));
    if (!isset(FILE_TYPES[$ext])) {
        json_error('ALLOWED: PDF, PNG, JPG, DOCX, XLSX, CSV', 415);
    }
    $mime = function_exists('finfo_open') ? (string) finfo_file(finfo_open(FILEINFO_MIME_TYPE), $f['tmp_name']) : 'application/octet-stream';
    if (!in_array($mime, FILE_TYPES[$ext], true)) {
        json_error('FILE CONTENT DOES NOT MATCH ITS EXTENSION', 415);
    }
    $sub = date('Y/m');
    $dir = files_dir() . '/' . $sub;
    if (!is_dir($dir) && !mkdir($dir, 0750, true) && !is_dir($dir)) {
        throw new RuntimeException('Cannot create files dir');
    }
    $stored = $sub . '/' . bin2hex(random_bytes(16)) . '.bin';
    if (!move_uploaded_file($f['tmp_name'], files_dir() . '/' . $stored)) {
        throw new RuntimeException('Cannot store upload');
    }
    $row = [
        'Uid1'     => $uid ?? me_id(),
        'Ref1'     => $ref,
        'Kind1'    => $meta['Kind1'],
        'Name1'    => mb_substr($meta['Name1'] ?: (string) $f['name'], 0, 200),
        'Path1'    => $stored,
        'Url1'     => null,
        'Mime1'    => $mime,
        'Size1'    => (int) $f['size'],
        'Expires1' => $meta['Expires1'] ?? null,
        'Visible1' => (int) $meta['Visible1'],
        'Class1'   => $meta['Class1'],
    ];
    $id = db_insert('files_tb1', $row);
    audit('CREATE', "files_tb1:$id", null, $row + ['for' => $ref], $uid);
    return $id;
}

/** Stores a PDF the ERP made itself (the client contract). Returns FILid1. */
function file_store(string $ref, string $kind, string $name, string $bytes, bool $visible): int
{
    $sub = date('Y/m');
    $dir = files_dir() . '/' . $sub;
    if (!is_dir($dir) && !mkdir($dir, 0750, true) && !is_dir($dir)) {
        throw new RuntimeException('Cannot create files dir');
    }
    $stored = $sub . '/' . bin2hex(random_bytes(16)) . '.bin';
    if (file_put_contents(files_dir() . '/' . $stored, $bytes) !== strlen($bytes)) {
        throw new RuntimeException('Cannot store file');
    }
    $row = ['Uid1' => me_id(), 'Ref1' => $ref, 'Kind1' => $kind, 'Name1' => mb_substr($name, 0, 200), 'Path1' => $stored, 'Url1' => null, 'Mime1' => 'application/pdf', 'Size1' => strlen($bytes),
        'Expires1' => null, 'Visible1' => (int) $visible, 'Class1' => 'Confidential', 'FILdate1' => date('Y-m-d H:i:s')];
    $id = db_insert('files_tb1', $row);
    audit('CREATE', "files_tb1:$id", null, $row);
    return $id;
}

/** A link instead of an upload (e.g. a deliverable on Drive). */
function file_link(string $ref, array $meta, string $url): int
{
    if (!valid_ref($ref)) {
        json_error('INVALID REF', 422);
    }
    $url = validate(['Url1' => $url], ['Url1' => ['url', true]])['Url1'];
    $row = ['Uid1' => me_id(), 'Ref1' => $ref, 'Kind1' => $meta['Kind1'], 'Name1' => $meta['Name1'], 'Url1' => $url,
        'Expires1' => $meta['Expires1'] ?? null, 'Visible1' => (int) $meta['Visible1'], 'Class1' => $meta['Class1']];
    $id = db_insert('files_tb1', $row);
    audit('CREATE', "files_tb1:$id", null, $row);
    return $id;
}

/** Streams a stored file AFTER the caller has checked permission. Audits the download. */
function file_send(array $file): never
{
    audit('DOWNLOAD', 'files_tb1:' . $file['FILid1'], null, ['Class1' => $file['Class1']]);
    if (!empty($file['Url1'])) {
        json_out(['url' => $file['Url1']]);
    }
    $path = files_dir() . '/' . $file['Path1'];
    $real = realpath($path);
    if (!$real || !str_starts_with($real, realpath(files_dir()))) {
        json_error('FILE NOT FOUND', 404);
    }
    send_security_headers(false);
    header('Content-Type: ' . ($file['Mime1'] ?: 'application/octet-stream'));
    header('Content-Length: ' . filesize($real));
    $safe = preg_replace('/[^A-Za-z0-9._\-]+/', '_', $file['Name1']);
    header('Content-Disposition: attachment; filename="' . $safe . '"');
    header('Cache-Control: private, no-store');
    readfile($real);
    exit;
}
