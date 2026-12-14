<?php
// KAM ERP shared library - field validation against the schema + free-text guards.
declare(strict_types=1);

/** The evidence naming standard, ClientID_TaskID_EvidenceType_YYYY-MM-DD_v01: long and mixed, but not a key. The type is letters only. */
const EVIDENCE_NAME = '/^[A-Z]{1,5}(?:-?\d{1,6}){1,2}_T-?\d{1,7}_[A-Za-z\-]{2,40}_20\d{2}-\d{2}-\d{2}_v\d{1,3}$/';
const VAULT_HINT = 'LOOKS LIKE A PASSWORD OR KEY // CREDENTIALS GO ONLY IN THE ERP VAULT (CTO SYSTEM)';
const CARD_HINT = 'LOOKS LIKE A CARD NUMBER // CARD NUMBERS ARE NEVER STORED (METHOD + LAST 4 DIGITS AT MOST)';
const RELIGION_HINT = 'DO NOT RECORD RELIGIOUS PARTICIPATION // POLICY 8, 19, 54';

/** Returns a reason when text looks like a credential (KT-IT-003: never in notes, tasks, files or chat). */
function secret_scan(?string $text): ?string
{
    if ($text === null || $text === '') {
        return null;
    }
    $t = preg_replace('~https?://\S+~i', ' ', $text); // URLs are allowed
    $patterns = [
        '/\b(pass(word|wd|code|phrase)?|pwd|pw|pin|secret|api[_\s-]?key|token|otp)\s*[:=]\s*\S+/i',
        '/\bsk-[A-Za-z0-9_\-]{12,}/',
        '/\bAKIA[0-9A-Z]{16}\b/',
        '/-----BEGIN [A-Z ]*PRIVATE KEY-----/',
        '/\bgh[pousr]_[A-Za-z0-9]{20,}/',
        '/\bxox[abprs]-[A-Za-z0-9\-]{10,}/',
        '/\bAIza[0-9A-Za-z_\-]{30,}/',
        '/\beyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\./', // JWT
    ];
    foreach ($patterns as $p) {
        if (preg_match($p, $t)) {
            return VAULT_HINT;
        }
    }
    if (card_scan($t)) {
        return CARD_HINT;
    }
    // Long random tokens: 24+ chars mixing upper, lower and digits with no spaces.
    if (preg_match_all('/[A-Za-z0-9+\/_\-]{24,}/', $t, $m)) {
        foreach ($m[0] as $tok) {
            if (preg_match(EVIDENCE_NAME, $tok)) {
                continue;
            }
            if (preg_match('/[A-Z]/', $tok) && preg_match('/[a-z]/', $tok) && preg_match('/\d/', $tok)) {
                return VAULT_HINT;
            }
        }
    }
    return null;
}

/** True when text holds a payment card number: 13-19 digits (spaces/dashes allowed) passing the Luhn check. */
function card_scan(string $text): bool
{
    if (!preg_match_all('/(?<![\d])\d(?:[ \-]?\d){12,18}(?![\d])/', $text, $m)) {
        return false;
    }
    foreach ($m[0] as $run) {
        $d = preg_replace('/\D/', '', $run);
        $sum = 0;
        for ($i = strlen($d) - 1, $alt = false; $i >= 0; $i--, $alt = !$alt) {
            $n = (int) $d[$i];
            if ($alt && ($n *= 2) > 9) {
                $n -= 9;
            }
            $sum += $n;
        }
        if ($sum % 10 === 0 && !preg_match('/^(\d)+$/', $d)) {
            return true;
        }
    }
    return false;
}

/** CHRO free text: religious or spiritual data is never stored. */
function religion_scan(?string $text): ?string
{
    if ($text === null || $text === '') {
        return null;
    }
    if (preg_match('/\b(church|tithes?|tithing|cell[\s-]?group|prayer (meeting|group)|devotion(al)?s?|worship service|bible study|spiritual counsel(l)?ing|g12 (meeting|attendance)|sunday service|ministry attendance|parish|mosque|synagogue|religio(n|us)|worship|mass attendance|attends? mass)\b/i', $text)) {
        return RELIGION_HINT;
    }
    return null;
}

const VAGUE_PHRASES = ['seo done', 'worked on', 'did stuff', 'done', 'finished', 'completed task', 'updated stuff', 'misc', 'various', 'as discussed', 'see above', 'ok', 'fixed it', 'worked on automation', 'did the task'];

/** SOP-OPS-001 writing standard: specific and measurable. Returns an error or null. */
function vague_scan(string $text, int $min = 25): ?string
{
    $t = trim(mb_strtolower($text));
    if (mb_strlen($t) < $min) {
        return "TOO SHORT // DESCRIBE THE EXACT ACTION (MIN $min CHARACTERS), E.G. 'UPDATED TITLES AND META DESCRIPTIONS ON FOUR PAGES; URL LIST SAVED AS EVIDENCE'";
    }
    foreach (VAGUE_PHRASES as $p) {
        if ($t === $p || preg_match('/^' . preg_quote($p, '/') . '[\s.!]*$/', $t)) {
            return 'TOO VAGUE // NAME WHAT CHANGED, WHERE, HOW MANY, AND THE EVIDENCE';
        }
    }
    return null;
}

/**
 * Validates $in against $rules and returns only the provided (or required) keys, cleaned.
 * Rule forms:
 *   ['str', maxLen, required?]          ['text', maxLen, required?]   (text = secret-scanned)
 *   ['enum', [values], required?]       ['int', min, max, required?]
 *   ['dec', min, max, required?, scale] ['money', required?]          ['pct', required?]
 *   ['date', required?]                 ['datetime', required?]       ['bool']
 *   ['json', maxLen, required?]         ['email', required?]          ['url', required?]
 */
function validate(array $in, array $rules, bool $partial = false): array
{
    $out = [];
    foreach ($rules as $field => $r) {
        $type = $r[0];
        $present = array_key_exists($field, $in);
        $val = $present ? $in[$field] : null;
        if (is_string($val)) {
            $val = trim($val);
        }
        $empty = $val === null || $val === '';
        $required = match ($type) {
            'str', 'text', 'json' => (bool) ($r[2] ?? false),
            'enum' => (bool) ($r[2] ?? false),
            'int', 'dec' => (bool) ($r[3] ?? false),
            'money', 'pct', 'date', 'datetime', 'email', 'url' => (bool) ($r[1] ?? false),
            default => false,
        };
        if ($empty) {
            if ($required && (!$partial || $present)) {
                json_error(strtoupper($field) . ' IS REQUIRED', 422);
            }
            if ($present) {
                $out[$field] = $type === 'bool' ? 0 : null;
            }
            continue;
        }
        $label = strtoupper($field);
        switch ($type) {
            case 'str':
            case 'text':
                $val = (string) $val;
                if (mb_strlen($val) > $r[1]) {
                    json_error("$label IS LONGER THAN {$r[1]} CHARACTERS", 422);
                }
                if ($why = secret_scan($val)) {
                    json_error("$label: $why", 422);
                }
                break;
            case 'json':
                $val = is_string($val) ? $val : json_encode($val, JSON_UNESCAPED_UNICODE);
                if (json_decode($val) === null && $val !== 'null') {
                    json_error("$label MUST BE VALID JSON", 422);
                }
                if (mb_strlen($val) > $r[1]) {
                    json_error("$label IS TOO LONG", 422);
                }
                if ($why = secret_scan($val)) {
                    json_error("$label: $why", 422);
                }
                break;
            case 'enum':
                if (!in_array($val, $r[1], true)) {
                    json_error("$label MUST BE ONE OF: " . implode(', ', $r[1]), 422);
                }
                break;
            case 'int':
                if (!preg_match('/^-?\d+$/', (string) $val)) {
                    json_error("$label MUST BE A WHOLE NUMBER", 422);
                }
                $val = (int) $val;
                if (($r[1] !== null && $val < $r[1]) || ($r[2] !== null && $val > $r[2])) {
                    json_error("$label IS OUT OF RANGE", 422);
                }
                break;
            case 'dec':
            case 'money':
            case 'pct':
                $scale = $type === 'dec' ? ($r[4] ?? 2) : 2;
                $s = (string) $val;
                if (!preg_match('/^-?\d{1,16}(\.\d{1,' . $scale . '})?$/', $s)) {
                    json_error("$label MUST BE A NUMBER WITH AT MOST $scale DECIMALS", 422);
                }
                [$min, $max] = match ($type) {
                    'pct' => [0, 100],
                    'money' => [-1e15, 1e15],
                    default => [$r[1], $r[2]],
                };
                if (($min !== null && (float) $s < $min) || ($max !== null && (float) $s > $max)) {
                    json_error("$label IS OUT OF RANGE", 422);
                }
                $val = $s; // keep DECIMAL as string - never float math
                break;
            case 'date':
                $d = DateTime::createFromFormat('!Y-m-d', (string) $val);
                if (!$d || $d->format('Y-m-d') !== $val) {
                    json_error("$label MUST BE A DATE (YYYY-MM-DD)", 422);
                }
                break;
            case 'datetime':
                $v = str_replace('T', ' ', (string) $val);
                if (strlen($v) === 16) {
                    $v .= ':00';
                }
                $d = DateTime::createFromFormat('Y-m-d H:i:s', $v);
                if (!$d) {
                    json_error("$label MUST BE A DATE AND TIME", 422);
                }
                $val = $d->format('Y-m-d H:i:s');
                break;
            case 'bool':
                $val = in_array($val, [1, '1', true, 'true', 'on', 'yes'], true) ? 1 : 0;
                break;
            case 'email':
                if (!filter_var($val, FILTER_VALIDATE_EMAIL) || strlen($val) > 100) {
                    json_error("$label IS NOT A VALID EMAIL", 422);
                }
                break;
            case 'url':
                if (!preg_match('~^https?://~i', $val) || !filter_var($val, FILTER_VALIDATE_URL) || strlen($val) > 500) {
                    json_error("$label MUST BE AN http(s) LINK", 422);
                }
                break;
            default:
                throw new LogicException("Unknown rule $type");
        }
        $out[$field] = $val;
    }
    return $out;
}

function req_id(string $key = 'id'): int
{
    $v = input()[$key] ?? $_GET[$key] ?? null;
    if ($v === null || !preg_match('/^\d+$/', (string) $v)) {
        json_error(strtoupper($key) . ' IS REQUIRED', 422);
    }
    return (int) $v;
}

/** Validates a Ref1 of the form '<table>:<id>' or 'period:YYYY-MM' / 'period:YYYY-Qn'. */
function valid_ref(string $ref): bool
{
    return (bool) preg_match('/^([a-z0-9_]+_tb1:\d+|period:\d{4}-(0[1-9]|1[0-2]|Q[1-4]))$/', $ref);
}

function period_ok(string $p): bool
{
    return (bool) preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $p);
}

/** [first day, last day] of a YYYY-MM period. */
function period_bounds(string $p): array
{
    if (!period_ok($p)) {
        json_error('PERIOD MUST BE YYYY-MM', 422);
    }
    $start = $p . '-01';
    return [$start, date('Y-m-t', strtotime($start))];
}
