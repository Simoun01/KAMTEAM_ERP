<?php
// KAM ERP shared library - tasks_tb1, the ONLY hand-off between systems.
declare(strict_types=1);

const TASK_TYPES = [
    'ACTIVATION', 'DISCOUNT', 'QA_EXCEPTION', 'SECURITY', 'COLLECTION', 'ACCESS_GRANT', 'ACCESS_REVOKE',
    'FINAL_PAY', 'ONBOARD', 'OFFBOARD', 'SCOPE', 'CONTRACT_REVIEW', 'WORKFORCE', 'CLIENT_ONBOARD', 'PAYROLL',
    'COE', 'ISSUE', 'CORRECTIVE', 'ACCESS_REVIEW', 'CLIENT_NOTICE', 'CHECKIN', 'TOOL_COST', 'CEO_APPROVAL',
    'SERVICE_INTEREST', // client portal SERVICES tab: client asks about another package -> CGO (Account Manager)
    'PROPOSAL_REPLY', // client portal PROPOSALS tab: client accepted or declined -> CGO (deal owner)
    'REFERRAL', // Growth Partner referral from the Partner portal -> CGO (Sales creates the deal with PTRid1 + Referred1)
    'KYC_CHECK', // Growth Partner sent (or re-sent after a rejection) a government ID -> CGO (cgo.partners.verify) approves or rejects
];
const TASK_STATUSES = ['Open', 'Approved', 'Rejected', 'Done', 'Cancelled'];
const SYSTEMS = ['ceo', 'cgo', 'coo', 'cfo', 'chro', 'cto'];

/** Escalation ladder: level => [label, role assigned]. L1 is the raiser's supervisor when known. */
const ESCALATION_LEVELS = [
    1 => ['L1 IMMEDIATE SUPERVISOR', 'DIVMGR'],
    2 => ['L2 DIVISION MANAGER', 'DIVMGR'],
    3 => ['L3 DEPARTMENT HEAD', null],      // the chief of the receiving system
    4 => ['L4 CEO / PRESIDENT', 'CEO'],
    5 => ['L5 BOARD / OWNERS (CEO RECORDS)', 'CEO'],
];
const SYSTEM_CHIEF = ['ceo' => 'CEO', 'cgo' => 'CGO', 'coo' => 'COO', 'cfo' => 'CFO', 'chro' => 'CHRO', 'cto' => 'CTO'];

/** Inserts into tasks_tb1 and audits it. Uid1 comes from the session. */
function task_create(string $type, string $toSys, string $ref, string $title, ?int $assignUid, ?string $assignType, ?string $due, ?int $level = null, ?string $note = null): int
{
    if (!in_array($type, TASK_TYPES, true) || !in_array($toSys, SYSTEMS, true)) {
        throw new InvalidArgumentException('Bad task type or system');
    }
    $row = [
        'Uid1'        => (int) ($_SESSION['uid'] ?? 0),
        'Type1'       => $type,
        'FromSys1'    => defined('APP_SYSTEM') ? APP_SYSTEM : 'auth',
        'ToSys1'      => $toSys,
        'Ref1'        => substr($ref, 0, 60),
        'Title1'      => mb_substr($title, 0, 200),
        'AssignUid1'  => $assignUid,
        'AssignType1' => $assignType,
        'Due1'        => $due,
        'Level1'      => $level,
        'Status1'     => 'Open',
        'Note1'       => $note,
    ];
    $id = db_insert('tasks_tb1', $row);
    audit('CREATE', "tasks_tb1:$id", null, $row);
    return $id;
}

function task_get(int $id): ?array
{
    return db_one('SELECT * FROM tasks_tb1 WHERE TSKid1 = ?', [$id]);
}

/** Latest task of a type for a Ref1 (e.g. the ACTIVATION task of a contract). */
function task_latest(string $type, string $ref): ?array
{
    return db_one('SELECT * FROM tasks_tb1 WHERE Type1 = ? AND Ref1 = ? ORDER BY TSKid1 DESC LIMIT 1', [$type, $ref]);
}

function task_open_exists(string $type, string $ref, ?string $toSys = null): bool
{
    if ($toSys !== null) {
        return (bool) db_val("SELECT 1 FROM tasks_tb1 WHERE Type1 = ? AND Ref1 = ? AND ToSys1 = ? AND Status1 = 'Open' LIMIT 1", [$type, $ref, $toSys]);
    }
    return (bool) db_val("SELECT 1 FROM tasks_tb1 WHERE Type1 = ? AND Ref1 = ? AND Status1 = 'Open' LIMIT 1", [$type, $ref]);
}

/**
 * Decides/closes a task. Only the ToSys1 system may update a task; only an Open task can move.
 * A decision is final; a correction is a new task.
 */
function task_set_status(int $id, string $status, ?string $note = null): array
{
    if (!in_array($status, TASK_STATUSES, true) || $status === 'Open') {
        json_error('INVALID TASK STATUS', 422);
    }
    $t = task_get($id);
    if (!$t) {
        json_error('TASK NOT FOUND', 404);
    }
    if ($t['ToSys1'] !== APP_SYSTEM) {
        json_error('THIS TASK BELONGS TO THE ' . strtoupper($t['ToSys1']) . ' SYSTEM', 403);
    }
    if ($t['Status1'] !== 'Open') {
        json_error('TASK ALREADY ' . strtoupper($t['Status1']) . ' // A CORRECTION IS A NEW TASK', 409);
    }
    $upd = ['Status1' => $status, 'DoneUid1' => (int) $_SESSION['uid'], 'Done1' => date('Y-m-d H:i:s')];
    if ($note !== null && $note !== '') {
        $upd['Note1'] = trim(($t['Note1'] ? $t['Note1'] . "\n" : '') . $note);
    }
    db_update('tasks_tb1', 'TSKid1', $id, $upd);
    audit($status === 'Approved' ? 'APPROVE' : ($status === 'Rejected' ? 'REJECT' : 'STATUS'), "tasks_tb1:$id", ['Status1' => $t['Status1']], $upd);
    return array_merge($t, $upd);
}

/** Business-day arithmetic (Mon-Fri) for SLAs. */
function add_business_days(string $from, int $days, string $time = '18:00:00'): string
{
    $d = new DateTime($from);
    $added = 0;
    while ($added < $days) {
        $d->modify('+1 day');
        if ((int) $d->format('N') <= 5) {
            $added++;
        }
    }
    return $d->format('Y-m-d') . ' ' . $time;
}

function sub_business_days(string $from, int $days): string
{
    $d = new DateTime($from);
    $n = 0;
    while ($n < $days) {
        $d->modify('-1 day');
        if ((int) $d->format('N') <= 5) {
            $n++;
        }
    }
    return $d->format('Y-m-d');
}
