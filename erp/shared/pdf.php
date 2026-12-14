<?php
// KAM ERP shared library - a small text PDF writer (A4, Helvetica, no external library). The same input always gives the same
// bytes (no timestamps inside), so a stored document can be checked later by its SHA-256.
declare(strict_types=1);

final class KamPdf
{
    private const W = 595;
    private const H = 842;
    private const M = 52;
    private const BOTTOM = 64;
    private const REG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
    private const BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];

    private array $pages = [];
    private float $y = 0;

    public function __construct(private string $footer)
    {
        $this->page();
    }

    private function page(): void
    {
        $this->pages[] = sprintf("1 0.42 0.08 rg 0 %d %d 6 re f 0 0 0 rg\n", self::H - 6, self::W);
        $this->y = self::H - 58;
    }

    private function add(string $op): void
    {
        $this->pages[count($this->pages) - 1] .= $op . "\n";
    }

    /** Starts a new page when fewer than $h points are left. */
    public function need(float $h): void
    {
        if ($this->y - $h < self::BOTTOM) {
            $this->page();
        }
    }

    private static function enc(string $s): string
    {
        $r = @iconv('UTF-8', 'CP1252//TRANSLIT//IGNORE', strtr($s, ['→' => 'to', '≤' => '<=', '≥' => '>=']));
        return $r === false ? (string) preg_replace('/[^\x20-\x7E]/', '?', $s) : $r;
    }

    private static function esc(string $raw): string
    {
        return strtr($raw, ['\\' => '\\\\', '(' => '\\(', ')' => '\\)']);
    }

    private static function width(string $s, float $size, bool $bold): float
    {
        $t = $bold ? self::BOLD : self::REG;
        $w = 0;
        foreach ($s === '' ? [] : unpack('C*', $s) as $c) {
            $w += $t[$c - 32] ?? ($c === 0x97 ? 1000 : 556);
        }
        return $w * $size / 1000;
    }

    /** Word wrap of already encoded text; a word longer than the line is cut. */
    private static function wrap(string $s, float $size, bool $bold, float $max): array
    {
        $out = [];
        foreach (explode("\n", str_replace("\r", '', $s)) as $para) {
            $line = '';
            foreach (explode(' ', $para) as $word) {
                while (strlen($word) > 1 && self::width($word, $size, $bold) > $max) {
                    $n = strlen($word);
                    while ($n > 1 && self::width(substr($word, 0, $n), $size, $bold) > $max) {
                        $n--;
                    }
                    if ($line !== '') {
                        $out[] = $line;
                        $line = '';
                    }
                    $out[] = substr($word, 0, $n);
                    $word = substr($word, $n);
                }
                $try = $line === '' ? $word : "$line $word";
                if (self::width($try, $size, $bold) > $max) {
                    $out[] = $line;
                    $line = $word;
                } else {
                    $line = $try;
                }
            }
            $out[] = $line;
        }
        return $out;
    }

    private function put(float $x, float $y, string $raw, float $size, string $font): void
    {
        $this->add(sprintf('BT /%s %.1F Tf %.2F %.2F Td (%s) Tj ET', $font, $size, $x, $y, self::esc($raw)));
    }

    /** Paragraph. $keep = points that must still fit below it (keeps a title with its text). */
    public function text(string $s, float $size = 10, bool $bold = false, float $indent = 0, float $after = 6, float $keep = 0): void
    {
        $lh = $size * 1.42;
        $lines = self::wrap(self::enc($s), $size, $bold, self::W - 2 * self::M - $indent);
        $this->need($lh * min(2, count($lines)) + $keep);
        foreach ($lines as $l) {
            $this->need($lh);
            $this->y -= $lh;
            $this->put(self::M + $indent, $this->y, $l, $size, $bold ? 'B' : 'R');
        }
        $this->y -= $after;
    }

    public function heading(string $s): void
    {
        $this->y -= 10;
        $this->text($s, 12.5, true, 0, 4, 50);
        $this->add(sprintf('0.8 w %d %.2F m %d %.2F l S', self::M, $this->y, self::W - self::M, $this->y));
        $this->y -= 6;
    }

    /** Label on the left, value in the right column; both wrap. */
    public function row(string $label, string $value): void
    {
        $lw = 170;
        $a = self::wrap(self::enc($label), 9.5, true, $lw - 10);
        $b = self::wrap(self::enc($value), 9.5, false, self::W - 2 * self::M - $lw);
        $n = max(count($a), count($b));
        $this->need(min($n, 20) * 13 + 5);
        for ($i = 0; $i < $n; $i++) {
            $this->need(13);
            $this->y -= 13;
            if (isset($a[$i])) {
                $this->put(self::M, $this->y, $a[$i], 9.5, 'B');
            }
            if (isset($b[$i])) {
                $this->put(self::M + $lw, $this->y, $b[$i], 9.5, 'R');
            }
        }
        $this->y -= 5;
        $this->add(sprintf('0.3 w 0.8 G %d %.2F m %d %.2F l S 0 G', self::M, $this->y, self::W - self::M, $this->y));
    }

    /** Signature box: hand-drawn strokes ([[x, y], ...] in a 1000 x 300 field), or a typed name in italic; null = empty line. */
    public function signature(?array $strokes, ?string $typed): void
    {
        $this->need(90);
        $w = 230;
        $h = $w * 0.3;
        $top = $this->y;
        if ($strokes) {
            $this->add('1.3 w 1 J 1 j');
            foreach ($strokes as $s) {
                $op = '';
                foreach ($s as $i => [$x, $y]) {
                    $op .= sprintf('%.2F %.2F %s ', self::M + $x * $w / 1000, $top - $y * $h / 300, $i ? 'l' : 'm');
                }
                if (count($s) === 1) { // a dot
                    $op .= sprintf('%.2F %.2F l ', self::M + $s[0][0] * $w / 1000 + 0.5, $top - $s[0][1] * $h / 300);
                }
                $this->add($op . 'S');
            }
            $this->add('0 J 0 j');
        } elseif ($typed !== null) {
            $this->put(self::M + 4, $top - $h + 14, self::enc($typed), 22, 'I');
        }
        $this->y = $top - $h - 4;
        $this->add(sprintf('0.8 w %d %.2F m %d %.2F l S', self::M, $this->y, self::M + $w, $this->y));
        $this->y -= 4;
    }

    public function output(): string
    {
        $n = count($this->pages);
        $font = fn (string $f) => "<< /Type /Font /Subtype /Type1 /BaseFont /$f /Encoding /WinAnsiEncoding >>";
        $obj = [1 => '<< /Type /Catalog /Pages 2 0 R >>', 2 => '', 3 => $font('Helvetica'), 4 => $font('Helvetica-Bold'), 5 => $font('Times-Italic')];
        $kids = [];
        foreach ($this->pages as $i => $c) {
            $c .= sprintf("BT /R 8 Tf %d 34 Td (%s) Tj ET\n", self::M, self::esc(self::enc($this->footer . ' // PAGE ' . ($i + 1) . ' OF ' . $n)));
            $id = 6 + $i * 2;
            $kids[] = "$id 0 R";
            $obj[$id] = sprintf('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %d %d] /Resources << /Font << /R 3 0 R /B 4 0 R /I 5 0 R >> >> /Contents %d 0 R >>', self::W, self::H, $id + 1);
            $obj[$id + 1] = '<< /Length ' . strlen($c) . " >>\nstream\n" . $c . 'endstream';
        }
        $obj[2] = '<< /Type /Pages /Count ' . $n . ' /Kids [' . implode(' ', $kids) . '] >>';
        $out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
        $off = [];
        foreach ($obj as $k => $o) {
            $off[] = strlen($out);
            $out .= "$k 0 obj\n$o\nendobj\n";
        }
        $x = strlen($out);
        $out .= "xref\n0 " . (count($obj) + 1) . "\n0000000000 65535 f \n";
        foreach ($off as $o) {
            $out .= sprintf("%010d 00000 n \n", $o);
        }
        return $out . 'trailer << /Size ' . (count($obj) + 1) . " /Root 1 0 R >>\nstartxref\n$x\n%%EOF\n";
    }
}
