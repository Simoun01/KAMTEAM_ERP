<?php
// KAM ERP shared library - ONE-PERSON MODE (permission cgo.oneperson, given per account).
// The holder can take a client from lead to started project alone: they may decide their OWN scope, discount, contract and
// activation requests, approve their OWN client invoices and record payments on them. Submitting a proposal and sending a
// contract approve themselves in the same click. Every such decision carries ONE_PERSON_MARK in the audit log and on the task.
// It never covers payroll, final pay, partner payouts, commissions, expenses, tool costs, access, security, privacy or QA of
// one's own work: those keep their second person. Turn it off by removing the permission (CTO 01 USERS & ACCESS).
declare(strict_types=1);

const ONE_PERSON_KEY = 'cgo.oneperson';
const ONE_PERSON_MARK = 'APPROVED BY THE SAME PERSON (ONE-PERSON MODE)';
/** Task type + receiving system => permission that decides it. Nothing outside this list can be self-approved. */
const ONE_PERSON_TASKS = [
    'SCOPE:coo' => 'coo.projects.activate', 'SCOPE:cto' => 'cto.scope.review', 'DISCOUNT:cfo' => 'cfo.approvals.decide',
    'CONTRACT_REVIEW:cfo' => 'cfo.approvals.decide', 'ACTIVATION:cfo' => 'cfo.approvals.decide',
];

function one_person(): bool
{
    return can(ONE_PERSON_KEY);
}

/** May the current user decide this task although they raised it? */
function one_person_task(array $t): bool
{
    return one_person() && isset(ONE_PERSON_TASKS[$t['Type1'] . ':' . $t['ToSys1']]);
}

/** True when the maker is someone else, or is me with one-person mode on (client invoices and their payments only). */
function other_or_one_person(int $makerUid): bool
{
    return $makerUid !== me_id() || one_person();
}

/** Audit fields for a decision on one's own record; empty when the maker was someone else. */
function same_person_mark(int $makerUid): array
{
    return $makerUid === me_id() ? ['samePerson' => true, 'mode' => ONE_PERSON_MARK] : [];
}

/** Decision note with the mark added when the person decides their own request. */
function same_person_note(array $t, string $note): string
{
    return (int) $t['Uid1'] === me_id() ? trim($note . ' // ' . ONE_PERSON_MARK, ' /') : $note;
}

/**
 * Approves the holder's own task right after creating it, also when it belongs to another system (the only case where a system
 * decides a task that is not its own). Leaves the task Open, for a normal reviewer, when the holder lacks the deciding permission.
 */
function one_person_approve(int $taskId, string $what): bool
{
    $t = task_get($taskId);
    if (!$t || $t['Status1'] !== 'Open' || (int) $t['Uid1'] !== me_id() || !one_person_task($t) || !can(ONE_PERSON_TASKS[$t['Type1'] . ':' . $t['ToSys1']])) {
        return false;
    }
    $upd = ['Status1' => 'Approved', 'DoneUid1' => me_id(), 'Done1' => date('Y-m-d H:i:s'),
        'Note1' => trim(($t['Note1'] ? $t['Note1'] . "\n" : '') . "$what // " . ONE_PERSON_MARK)];
    db_update('tasks_tb1', 'TSKid1', $taskId, $upd);
    audit('APPROVE', "tasks_tb1:$taskId", ['Status1' => 'Open'], $upd + same_person_mark((int) $t['Uid1']));
    return true;
}
