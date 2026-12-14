<?php
// ============================================================================
// KAM ERP shared library - PostgreSQL (Supabase) support.
// The ERP's original SQL stays as it is in every API file. Online, each statement passes through pg_sql()
// below, which rewrites it for PostgreSQL:
//   * names keep their exact capitals:  Uid1 -> "Uid1"
//   * date, text and JSON functions  -> PostgreSQL, or the kam.* functions of sql/postgres/03_online_support.sql
//   * LIKE ignores capitals; codes, usernames and emails compare without capitals; empty values sort first
// Placeholders stay placeholders: values are always sent separately from the SQL text.
// ============================================================================
declare(strict_types=1);

final class PgStatement extends PDOStatement
{
    protected function __construct()
    {
    }

    /** The ERP expects 1 / 0 from a comparison, PostgreSQL answers true / false. */
    private static function fix($v)
    {
        if (is_array($v)) {
            return array_map([self::class, 'fix'], $v);
        }
        return is_bool($v) ? (int) $v : $v;
    }

    public function fetch(int $mode = PDO::FETCH_DEFAULT, int $cursorOrientation = PDO::FETCH_ORI_NEXT, int $cursorOffset = 0): mixed
    {
        $r = parent::fetch($mode, $cursorOrientation, $cursorOffset);
        return $r === false ? false : self::fix($r);
    }

    public function fetchAll(int $mode = PDO::FETCH_DEFAULT, mixed ...$args): array
    {
        return self::fix(parent::fetchAll($mode, ...$args));
    }

    public function fetchColumn(int $column = 0): mixed
    {
        $r = parent::fetch(PDO::FETCH_NUM);
        return $r === false ? false : self::fix($r[$column]);
    }
}

final class PgPdo extends PDO
{
    public function prepare(string $query, array $options = []): PDOStatement|false
    {
        return parent::prepare(pg_sql($query), $options);
    }

    /** For statements already written for PostgreSQL. */
    public function raw(string $sql): PDOStatement
    {
        return parent::prepare($sql);
    }

    public function query(string $query, ?int $fetchMode = null, mixed ...$fetchModeArgs): PDOStatement|false
    {
        $st = $this->prepare($query);
        $st->execute();
        return $st;
    }
}

/** postgresql://user:password@host:port/database (Supabase -> Connect -> Transaction pooler). */
function pg_connect_url(string $url): PgPdo
{
    $u = parse_url(trim($url));
    if (!is_array($u) || !in_array($u['scheme'] ?? '', ['postgres', 'postgresql'], true) || empty($u['host']) || empty($u['pass']) || str_contains($u['pass'], '[')) {
        throw new RuntimeException('DATABASE_URL is not complete: copy the Transaction pooler address and put the password in it');
    }
    $local = in_array($u['host'], ['localhost', '127.0.0.1'], true);
    $dsn = sprintf('pgsql:host=%s;port=%d;dbname=%s;sslmode=%s;connect_timeout=10', $u['host'], $u['port'] ?? 5432, ltrim($u['path'] ?? '', '/') ?: 'postgres', $local ? 'disable' : 'require');
    // the transaction pooler shares connections, so nothing may be prepared under a name
    $noPrepare = defined('Pdo\Pgsql::ATTR_DISABLE_PREPARES') ? constant('Pdo\Pgsql::ATTR_DISABLE_PREPARES') : constant('PDO::PGSQL_ATTR_DISABLE_PREPARES');
    $pdo = new PgPdo($dsn, rawurldecode($u['user'] ?? 'postgres'), rawurldecode($u['pass']), [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
        PDO::ATTR_STRINGIFY_FETCHES  => false,
        $noPrepare                   => true,
    ]);
    $pdo->setAttribute(PDO::ATTR_STATEMENT_CLASS, [PgStatement::class, []]);
    return $pdo;
}

/** The ERP's SQL text -> PostgreSQL SQL text. */
function pg_sql(string $sql): string
{
    static $done = [];
    return $done[$sql] ??= (new PgTranslator())->run($sql);
}

final class PgTranslator
{
    private const WORDS = ['SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'NOT', 'IN', 'IS', 'NULL', 'LIKE', 'BETWEEN', 'EXISTS', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END',
        'AS', 'ON', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'CROSS', 'UNION', 'ALL', 'DISTINCT', 'GROUP', 'BY', 'ORDER', 'HAVING', 'LIMIT', 'OFFSET', 'ASC', 'DESC',
        'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'FOR', 'INTERVAL', 'TRUE', 'FALSE', 'PARTITION', 'OVER', 'ROWS', 'UNBOUNDED', 'PRECEDING', 'CURRENT', 'ROW',
        'WITH', 'RECURSIVE', 'USING', 'SEPARATOR', 'ANY', 'DUAL', 'RETURNING'];
    /** Compared without capitals: codes, numbers, usernames and emails. */
    private const CI = ['Uname1', 'Uemail1', 'Email1', 'Code1', 'No1', 'Key1'];
    /** Columns with two decimals. */
    private const MONEY = 'Amount1|Balance1|BudgetHrs1|Cost1|Fee1|Gross1|HourlyCost1|Hours1|MRR1|Monthly1|MonthlyRate1|Net1|Setup1|Subtotal1|Target1|Tax1|Total1|Value1|WeeklyHrs1';
    private const BOOL_OPS = ['=', '<', '>', '<=', '>=', '<>', '!=', 'AND', 'OR', 'NOT', 'IS', 'IN', 'LIKE', 'BETWEEN', 'EXISTS'];
    private const NOW = "(now() AT TIME ZONE 'Asia/Manila')::timestamp(0)";

    public function run(string $sql): string
    {
        $t = $this->tokens($sql);
        $i = 0;
        return $this->emit($this->updateTargets($this->having($this->tree($t, $i))));
    }

    /** Tokens: [type, text]. s string, i name, b `name`, n number, p placeholder, o operator. Spaces and comments are dropped. */
    private function tokens(string $sql): array
    {
        $re = '/(?:\s+|--[^\n]*|\/\*.*?\*\/'
            . "|(?<s>'(?:[^'\\\\]|\\\\.|'')*'|\"(?:[^\"\\\\]|\\\\.|\"\")*\")"
            . '|(?<b>`[^`]+`)|(?<p>\?|:[A-Za-z_]\w*)|(?<n>\d+(?:\.\d+)?)|(?<i>[A-Za-z_]\w*)|(?<o><=>|<=|>=|<>|!=|[-+*\/%=<>(),.;]))/As';
        $out = [];
        for ($at = 0, $len = strlen($sql); $at < $len; $at += strlen($m[0])) {
            if (!preg_match($re, $sql, $m, PREG_UNMATCHED_AS_NULL, $at)) {
                throw new RuntimeException('SQL not understood near: ' . substr($sql, $at, 40));
            }
            foreach (['s', 'p', 'n', 'i', 'o'] as $k) {
                if ($m[$k] !== null) {
                    $out[] = [$k, $k === 's' ? $this->text($m[$k]) : $m[$k]];
                }
            }
            if ($m['b'] !== null) {
                $out[] = ['b', trim($m['b'], '`')];
            }
        }
        return $out;
    }

    private function text(string $s): string
    {
        $q = $s[0];
        $body = str_replace($q . $q, $q, substr($s, 1, -1));
        $body = preg_replace_callback('/\\\\(.)/s', static fn ($m) => ['n' => "\n", 't' => "\t", 'r' => "\r", '%' => '\\%', '_' => '\\_'][$m[1]] ?? $m[1], $body);
        return "'" . str_replace("'", "''", $body) . "'";
    }

    /** Nests "( ... )" as ['g', [tokens]]. */
    private function tree(array $t, int &$i): array
    {
        $out = [];
        for ($n = count($t); $i < $n; $i++) {
            if ($t[$i] === ['o', '(']) {
                $i++;
                $out[] = ['g', $this->tree($t, $i)];
            } elseif ($t[$i] === ['o', ')']) {
                return $out;
            } elseif ($t[$i] !== ['o', ';']) {
                $out[] = $t[$i];
            }
        }
        return $out;
    }

    private function word(?array $t): string
    {
        return $t === null ? '' : ($t[0] === 'i' ? strtoupper($t[1]) : ($t[0] === 'o' ? $t[1] : ''));
    }

    private function split(array $t): array
    {
        $out = [[]];
        foreach ($t as $x) {
            if ($x === ['o', ',']) {
                $out[] = [];
            } else {
                $out[array_key_last($out)][] = $x;
            }
        }
        return $out;
    }

    /** UPDATE t i SET i.Total1 = ... -> SET Total1 = ... */
    private function updateTargets(array $t): array
    {
        if ($this->word($t[0] ?? null) !== 'UPDATE') {
            return $t;
        }
        $out = [];
        $inSet = $start = false;
        for ($i = 0, $n = count($t); $i < $n; $i++) {
            $w = $this->word($t[$i]);
            if ($w === 'SET') {
                $inSet = $start = true;
                $out[] = $t[$i];
                continue;
            }
            $inSet = $inSet && $w !== 'WHERE';
            if ($inSet && $start && ($t[$i + 1] ?? null) === ['o', '.']) {
                $i += 2;
            }
            $start = $inSet && $t[$i] === ['o', ','];
            $out[] = $t[$i];
        }
        return $out;
    }

    /**
     * HAVING may use the names given in the SELECT list. Without GROUP BY the whole SELECT becomes
     * SELECT * FROM (...) WHERE test, so every value keeps its place.
     */
    private function having(array $t): array
    {
        $t = array_map(fn ($x) => $x[0] === 'g' ? ['g', $this->having($x[1])] : $x, $t);
        $words = array_map($this->word(...), $t);
        $h = array_search('HAVING', $words, true);
        if ($h === false || $words[0] !== 'SELECT' || in_array('UNION', $words, true)) {
            return $t;
        }
        for ($end = $h + 1; isset($t[$end]) && !in_array($words[$end], ['ORDER', 'LIMIT'], true); $end++) {
        }
        $test = array_slice($t, $h + 1, $end - $h - 1);
        if (!in_array('GROUP', $words, true)) {
            $limit = array_search('LIMIT', $words, true) ?: count($t);
            $inner = [...array_slice($t, 0, $h), ...array_slice($t, $end, $limit - $end)];
            return [['i', 'SELECT'], ['o', '*'], ['i', 'FROM'], ['g', $inner], ['i', 'AS'], ['i', 'kam_q'], ['i', 'WHERE'], ...$test, ...array_slice($t, $limit)];
        }
        $named = [];
        foreach ($this->split(array_slice($t, 1, array_search('FROM', $words, true) - 1)) as $col) {
            $n = count($col);
            if ($n > 2 && $this->word($col[$n - 2]) === 'AS') {
                $named[$col[$n - 1][1]] = ['g', array_slice($col, 0, $n - 2)];
            }
        }
        foreach ($test as $i => $x) {
            if ($x[0] === 'i' && isset($named[$x[1]]) && $words[$h + $i] !== '.' && ($words[$h + $i + 2] ?? '') !== '.') {
                if (str_contains((string) json_encode($named[$x[1]]), '["p",')) {
                    throw new RuntimeException('SQL HAVING on a value with placeholders is not supported');
                }
                $test[$i] = $named[$x[1]];
            }
        }
        return [...array_slice($t, 0, $h + 1), ...$test, ...array_slice($t, $end)];
    }

    /** Amounts and hours have two decimals, also when the sum is an empty 0.00. */
    private function zero(string $value, string $zero): string
    {
        return $zero === '0' && !str_contains($value, ')::int)') && preg_match('/"(' . self::MONEY . ')"/', $value) ? '0.00' : $zero;
    }

    private function name(string $n): string
    {
        return '"' . str_replace('"', '""', $n) . '"';
    }

    private function emit(array $t): string
    {
        $out = [];
        $n = count($t);
        $aggregate = false;
        foreach ($t as $k => $x) {
            $aggregate = $aggregate || ($x[0] === 'i' && in_array(strtoupper($x[1]), ['MAX', 'MIN', 'SUM', 'COUNT'], true) && ($t[$k + 1][0] ?? '') === 'g')
                || ($x[0] === 'g' && ($t[$k - 1][0] ?? '') === 'i' && strtoupper($t[$k - 1][1]) === 'COALESCE');
        }
        for ($i = 0; $i < $n; $i++) {
            $x = $t[$i];
            $next = $t[$i + 1] ?? null;
            $prev = $this->word($t[$i - 1] ?? null);
            $w = $this->word($x);

            // a division always gives decimals, and dividing by zero gives an empty value
            if ($x === ['o', '/']) {
                [$right, $i] = $this->operand($t, $i + 1);
                $out[] = '/ NULLIF((' . $this->emit($right) . ')::numeric, 0)';
                continue;
            }
            if ($w === 'ORDER' && $this->word($next) === 'BY') {
                [$s, $i] = $this->orderBy($t, $i + 2);
                $out[] = $s;
                continue;
            }
            if ($w === 'FOR' && $this->word($next) === 'UPDATE' && $aggregate) { // not possible together; the unique index decides
                $i++;
                continue;
            }
            if ($w === 'FROM' && $this->word($next) === 'DUAL') {
                $i++;
                continue;
            }
            if ($w === 'INTERVAL') { // date + INTERVAL 1 DAY
                [$s, $i] = $this->interval($t, $i + 1);
                $out[] = $s;
                continue;
            }
            // code / username / email = value: without capitals
            if (in_array($x[0], ['i', 'b'], true) && in_array($x[1], self::CI, true) && $next === ['o', '='] && ($t[$i + 2][0] ?? '') === 'p'
                && ($this->word($t[0]) !== 'UPDATE' || $this->afterWhere($t, $i))) {
                $col = $this->name($x[1]);
                if ($prev === '.') {
                    array_pop($out);
                    $col = array_pop($out) . '.' . $col;
                }
                $out[] = "lower($col) = lower({$t[$i + 2][1]}::text)";
                $i += 2;
                continue;
            }
            if ($x[0] === 'g') {
                $out[] = '(' . $this->emit($x[1]) . ')';
                continue;
            }
            if ($x[0] === 'b') {
                $out[] = $this->name($x[1]);
                continue;
            }
            if ($x[0] === 'i') {
                $isName = $prev === '.' || $next === ['o', '.'];
                $intoTable = $this->word($t[$i - 1] ?? null) === 'INTO';
                if (!$isName && !$intoTable && $next !== null && $next[0] === 'g' && ($w === 'LEFT' || !in_array($w, self::WORDS, true))) {
                    $out[] = $this->call($w, $next[1]) . ($w === 'SUM' && $this->word($t[$i + 2] ?? null) !== 'OVER' ? '::numeric' : '');
                    $i++;
                    continue;
                }
                if (!$isName && $prev !== 'AS' && in_array($w, self::WORDS, true)) {
                    $out[] = $w === 'LIKE' ? 'ILIKE' : $w;
                    continue;
                }
                $out[] = $this->name($x[1]);
                continue;
            }
            if ($prev === 'ELSE' && $x[1] === '0') {
                $x[1] = $this->zero(implode(' ', array_slice($out, (int) array_search('CASE', $out, true))), '0');
            }
            $out[] = $x[1];
        }
        return str_replace([' . ', ' ,'], ['.', ','], implode(' ', $out));
    }

    private function afterWhere(array $t, int $i): bool
    {
        for ($k = 0; $k < $i; $k++) {
            if ($this->word($t[$k]) === 'WHERE') {
                return true;
            }
        }
        return false;
    }

    /** One value to the right of "/": name, a.name, number, ?, f(...) or (...). Returns [tokens, last index]. */
    private function operand(array $t, int $i): array
    {
        $o = [$t[$i]];
        while (($t[$i + 1] ?? null) === ['o', '.']) {
            array_push($o, $t[$i + 1], $t[$i + 2]);
            $i += 2;
        }
        if ($t[$i][0] === 'i' && ($t[$i + 1][0] ?? '') === 'g') {
            $o[] = $t[++$i];
        }
        return [$o, $i];
    }

    /** INTERVAL <n> <unit> starting at $i. Returns [sql, last index]. */
    private function interval(array $t, int $i): array
    {
        $e = [];
        while (!in_array($this->word($t[$i] ?? null), ['SECOND', 'MINUTE', 'HOUR', 'DAY', 'WEEK', 'MONTH', 'QUARTER', 'YEAR'], true)) {
            $e[] = $t[$i++] ?? throw new RuntimeException('SQL interval not understood');
        }
        $u = strtolower($t[$i][1]);
        $n = '(' . $this->emit($e) . ')::int';
        return [$u === 'quarter' ? "($n * interval '3 month')" : "($n * interval '1 $u')", $i];
    }

    private function orderBy(array $t, int $i): array
    {
        $items = [[]];
        for ($n = count($t); $i < $n; $i++) {
            if (in_array($this->word($t[$i]), ['LIMIT', 'OFFSET', 'FOR', 'UNION', 'ROWS', 'SEPARATOR'], true)) {
                break;
            }
            if ($t[$i] === ['o', ',']) {
                $items[] = [];
            } else {
                $items[array_key_last($items)][] = $t[$i];
            }
        }
        $s = [];
        foreach ($items as $it) {
            $desc = $this->word(end($it) ?: null) === 'DESC';
            $s[] = $this->emit($it) . ($desc ? ' NULLS LAST' : ' NULLS FIRST');
        }
        return ['ORDER BY ' . implode(', ', $s), $i - 1];
    }

    /** True when the expression is a yes / no test at its top level. */
    private function isTest(array $t): bool
    {
        if (in_array($this->word($t[0] ?? null), ['CASE', 'SELECT'], true)) {
            return false;
        }
        foreach ($t as $x) {
            if (in_array($this->word($x), self::BOOL_OPS, true)) {
                return true;
            }
        }
        return count($t) === 1 && $t[0][0] === 'g' && $this->isTest($t[0][1]);
    }

    private function call(string $f, array $args): string
    {
        $a = $args ? $this->split($args) : [];
        // these three read their own arguments; all others get them translated here
        $e = in_array($f, ['CAST', 'GROUP_CONCAT', 'DATE_ADD', 'DATE_SUB'], true) ? [] : array_map(fn ($x) => $this->emit($x), $a);
        $isValue = static fn (int $k): bool => count($a[$k]) === 1 && in_array($a[$k][0][0], ['p', 's'], true);
        switch ($f) {
            case 'NOW':
                return self::NOW;
            case 'CURDATE':
                return '(' . self::NOW . ')::date';
            case 'DATABASE':
                return 'current_database()';
            case 'DATE':
                return "({$e[0]})::date";
            case 'DATE_ADD':
            case 'DATE_SUB':
                [$iv, $at] = $this->interval($a[1], 1);
                $d = $this->emit($a[0]);
                if (in_array($this->word($a[1][$at]), ['SECOND', 'MINUTE', 'HOUR'], true)) {
                    $d = "($d)::timestamp";
                } elseif ($isValue(0)) { // a bare value has no type yet: it is a date here
                    $d = "($d)::date";
                }
                return "kam.date_add($d, " . ($f === 'DATE_SUB' ? '-' : '') . "$iv)";
            case 'DATEDIFF':
                return "(({$e[0]})::date - ({$e[1]})::date)";
            case 'TIMESTAMPDIFF':
                return "kam.timestampdiff('" . strtolower($a[0][0][1]) . "', ({$e[1]})::timestamp, ({$e[2]})::timestamp)";
            case 'DATE_FORMAT':
                $map = ['%Y' => 'YYYY', '%m' => 'MM', '%d' => 'DD', '%H' => 'HH24', '%i' => 'MI', '%s' => 'SS'];
                return "to_char(({$e[0]})::timestamp, " . strtr($e[1], $map) . ')';
            case 'YEARWEEK':
                return "kam.yearweek(({$e[0]})::date)";
            case 'WEEKDAY':
                return "(extract(isodow FROM ({$e[0]})::date)::int - 1)";
            case 'DAYOFWEEK':
                return "(extract(dow FROM ({$e[0]})::date)::int + 1)";
            case 'YEAR':
            case 'MONTH':
            case 'DAY':
                return "extract($f FROM ({$e[0]})::timestamp)::int";
            case 'PERIOD_DIFF':
                return "kam.period_diff(({$e[0]})::text, ({$e[1]})::text)";
            case 'IF':
                $test = $this->isTest($a[0]) ? $e[0] : "({$e[0]})::int <> 0";
                return "CASE WHEN $test THEN {$e[1]} ELSE " . $this->zero($e[1], $e[2]) . ' END';
            case 'IFNULL':
            case 'COALESCE':
                if (end($e) === "''") { // any value, or an empty text
                    $e = array_map(static fn ($x) => "($x)::text", $e);
                } elseif (preg_match("/^'\d{4}-\d\d-\d\d/", end($e))) {
                    $e = array_map(static fn ($x) => "($x)::timestamp", $e);
                }
                $e[] = $this->zero($e[0], array_pop($e));
                return 'COALESCE(' . implode(', ', $e) . ')';
            case 'CONCAT':
                $text = '(' . implode(' || ', array_map(static fn ($x) => "($x)::text", $e)) . ')';
                return end($e) === "' 23:59:59'" ? "{$text}::timestamp" : $text; // the end of a day
            case 'FIELD':
                return 'COALESCE(array_position(ARRAY[' . implode(', ', array_map(static fn ($x) => "($x)::text", array_slice($e, 1))) . "], ({$e[0]})::text), 0)";
            case 'GREATEST':
            case 'LEAST':
                $dates = (bool) preg_match('/"(Start1|End1|Opened1|Resolved1|Due1|Work1)"/', implode(' ', $e));
                return "$f(" . implode(', ', array_map(static fn ($k) => $dates && $isValue($k) ? "({$e[$k]})::timestamp" : $e[$k], array_keys($e))) . ')';
            case 'SUBSTRING':
                return "substr(({$e[0]})::text, " . implode(', ', array_map(static fn ($x) => "($x)::int", array_slice($e, 1))) . ')';
            case 'SUBSTRING_INDEX':
                return "split_part(({$e[0]})::text, {$e[1]}, ({$e[2]})::int)";
            case 'JSON_EXTRACT': // only '$.key' is used
                return "kam.json_key(({$e[0]})::text, " . str_replace('$.', '', $e[1]) . ')';
            case 'JSON_UNQUOTE':
            case 'JSON_QUOTE':
                return $e[0];
            case 'JSON_CONTAINS':
                return "kam.json_has(({$e[0]})::text, ({$e[1]})::text)";
            case 'CAST':
                return $this->cast($args);
            case 'GROUP_CONCAT':
                return $this->groupConcat($args);
            case 'COUNT':
                return $this->word($args[0] ?? null) === 'DISTINCT' && count($a) > 1
                    ? 'count(DISTINCT (' . $this->emit(array_slice($args, 1)) . '))' : 'count(' . $this->emit($args) . ')';
            case 'SUM':
            case 'MAX':
            case 'MIN':
            case 'AVG':
                return $this->isTest($args) ? "$f(({$e[0]})::int)" : "$f(" . $this->emit($args) . ')';
        }
        return strtolower($f) . '(' . $this->emit($args) . ')';
    }

    private function cast(array $args): string
    {
        foreach ($args as $k => $x) {
            if ($this->word($x) === 'AS') {
                $v = $this->emit(array_slice($args, 0, $k));
                $type = strtoupper($args[$k + 1][1]);
                $size = isset($args[$k + 2]) ? '(' . $this->emit($args[$k + 2][1]) . ')' : '';
                return match ($type) {
                    'UNSIGNED', 'SIGNED' => "kam.to_int(($v)::text)",
                    'CHAR' => "($v)::text",
                    'DATETIME' => "($v)::timestamp(0)",
                    'DATE' => "($v)::date",
                    'DECIMAL' => "($v)::numeric$size",
                    default => throw new RuntimeException("SQL cast $type not understood"),
                };
            }
        }
        throw new RuntimeException('SQL cast not understood');
    }

    private function groupConcat(array $t): string
    {
        $distinct = $this->word($t[0]) === 'DISTINCT';
        $val = $order = [];
        $sep = "','";
        for ($i = $distinct ? 1 : 0, $n = count($t); $i < $n; $i++) {
            if ($this->word($t[$i]) === 'ORDER') {
                [, $last] = $this->orderBy($t, $i + 2);
                $order = array_slice($t, $i + 2, $last - $i - 1);
                $i = $last;
            } elseif ($this->word($t[$i]) === 'SEPARATOR') {
                $sep = $t[++$i][1];
            } else {
                $val[] = $t[$i];
            }
        }
        $v = implode(' || ', array_map(fn ($x) => '(' . $this->emit($x) . ')::text', $this->split($val)));
        // with DISTINCT, PostgreSQL only sorts by the value itself (that is also what the ERP asks for)
        $by = !$order ? '' : ' ORDER BY ' . ($distinct ? $v : $this->emit($order));
        return 'string_agg(' . ($distinct ? 'DISTINCT ' : '') . "$v, $sep$by)";
    }
}
