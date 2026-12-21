<?php
// KAM ERP shared library - permission catalogue for all six systems + the portal.
//   PERM_CATALOG     key => [label, default roles]   (copied from every system's Part B)
//   ROLE_DEFAULTS    Utype1 => keys                   (derived from PERM_CATALOG)
//   POSITION_PRESETS Title1 => extra keys             (Organizational Structure positions)
//   SOD_PAIRS        conflicting pairs (KT-IT-003 principle 4)
declare(strict_types=1);

const STAFF_ROLES = ['CEO', 'CGO', 'COO', 'CFO', 'CHRO', 'CTO', 'ACCTMGR', 'SALES', 'PM', 'DIVMGR', 'STAFF', 'QA', 'QAENG', 'FIN', 'HR', 'IT'];
const ALL_ROLES = [...STAFF_ROLES, 'CLIENT', 'PARTNER'];
const EXTERNAL_ROLES = ['CLIENT', 'PARTNER']; // portal-only accounts
const CHIEFS = ['CEO', 'CGO', 'COO', 'CFO', 'CHRO', 'CTO'];

const PERM_CATALOG = [
    // ---------------- CEO ----------------
    'ceo.dashboard.view'          => ['CEO dashboard', CHIEFS],
    'ceo.corrective.create'       => ['Send corrective actions', ['CEO']],
    'ceo.approvals.decide'        => ['Decide CEO approvals', ['CEO']],
    // ---------------- CGO (B6) ----------------
    'cgo.clients.view'            => ['View clients', ['CGO', 'SALES', 'ACCTMGR', 'CEO', 'CFO', 'COO', 'PM']],
    'cgo.clients.manage'          => ['Manage clients', ['CGO', 'SALES', 'ACCTMGR']],
    'cgo.pipeline.view'           => ['View pipeline', ['CGO', 'SALES', 'CEO']],
    'cgo.pipeline.manage'         => ['Manage deals', ['CGO', 'SALES']],
    'cgo.pipeline.qualify'        => ['Qualify leads', ['CGO']],
    'cgo.pipeline.import'         => ['Import GHL CSV', ['CGO']],
    'cgo.pipeline.export'         => ['Export lead CSV (audited)', ['CGO']],
    'cgo.proposals.view'          => ['View proposals', ['CGO', 'SALES', 'ACCTMGR', 'CEO', 'CFO', 'COO', 'CTO']],
    'cgo.proposals.manage'        => ['Manage proposals', ['CGO', 'SALES']],
    'cgo.contracts.view'          => ['View contracts', ['CGO', 'ACCTMGR', 'CEO', 'CFO', 'COO']],
    'cgo.contracts.manage'        => ['Manage contracts', ['CGO', 'SALES']],
    'cgo.contracts.sign'          => ['Mark contracts signed', ['CGO']],
    'cgo.oneperson'               => ['One-person mode: run client onboarding alone, approving your own scope, contract and client invoices', []],
    'cgo.whole'                   => ['Whole CGO department: acts as the CGO', []],
    'cgo.partners.view'           => ['View partners', ['CGO', 'CEO', 'CFO']],
    'cgo.partners.manage'         => ['Manage partners', ['CGO']],
    'cgo.partners.verify'         => ['Verify partners', ['CGO']],
    'cgo.services.manage'         => ['Manage service packages', ['CGO', 'CFO']],
    'cgo.kpi.view'                => ['View CGO KPIs', ['CGO', 'CEO']],
    'cgo.kpi.publish'             => ['Publish CGO KPIs', ['CGO']],
    'cgo.kpi.targets'             => ['Edit CGO targets', ['CEO']],
    'cgo.chat.view'               => ['View chat rooms they belong to', ['CGO', 'SALES', 'ACCTMGR', 'CEO', 'COO', 'CFO', 'CTO', 'CHRO', 'PM', 'DIVMGR', 'STAFF']],
    'cgo.chat.manage'             => ['Create chat rooms and assign members', ['CGO', 'CEO']],
    'cgo.chat.send'               => ['Send messages in chat rooms', ['CGO', 'SALES', 'ACCTMGR', 'CEO', 'COO', 'CFO', 'CTO', 'CHRO', 'PM', 'DIVMGR', 'STAFF']],
    // ---------------- COO (B7) ----------------
    'coo.whole'                   => ['Whole COO department: acts as the COO', []],
    'coo.projects.view'           => ['View projects and tasks', ['COO', 'PM', 'DIVMGR', 'STAFF', 'QA', 'QAENG', 'ACCTMGR', 'CEO', 'CTO']],
    'coo.projects.manage'         => ['Manage projects and tasks', ['COO', 'PM']],
    'coo.projects.activate'       => ['Activate projects', ['COO']],
    'coo.onboarding.manage'       => ['Client onboarding', ['COO', 'PM']],
    'coo.tasks.submit'            => ['Produce and submit tasks', ['DIVMGR', 'STAFF']],
    'coo.tasks.assign'            => ['Assign tasks', ['PM', 'DIVMGR', 'COO']],
    'coo.qa.assign'               => ['Assign QA reviewers', ['PM', 'COO']],
    'coo.qa.review'               => ['QA review', ['QA', 'QAENG']],
    'coo.qa.test'                 => ['Software QA tests', ['QAENG']],
    'coo.qa.verify'               => ['Verify defects', ['QA', 'QAENG']],
    'coo.qa.exception.request'    => ['Request QA exception', ['PM']],
    'coo.qa.exception.decide'     => ['Decide QA exception', ['COO', 'CTO']],
    'coo.clientreview.send'       => ['Send for client review', ['ACCTMGR', 'PM']],
    'coo.handover.manage'         => ['Project handover', ['PM', 'DIVMGR', 'COO']],
    'coo.timesheets.log'          => ['Log time', STAFF_ROLES],
    'coo.timesheets.approve'      => ['Approve timesheets', ['PM', 'DIVMGR', 'COO']],
    'coo.capacity.view'           => ['View capacity', ['COO', 'PM', 'DIVMGR', 'CHRO', 'CEO']],
    'coo.capacity.manage'         => ['Manage allocations', ['COO']],
    'coo.reports.prepare'         => ['Prepare client reports', ['PM']],
    'coo.reports.qa'              => ['QA client reports', ['QA']],
    'coo.reports.approve'         => ['Approve client reports', ['ACCTMGR']],
    'coo.reports.send'            => ['Send client reports', ['ACCTMGR']],
    'coo.support.view'            => ['View tickets', ['COO', 'PM', 'ACCTMGR', 'STAFF', 'IT']],
    'coo.support.manage'          => ['Manage tickets', ['COO', 'PM', 'ACCTMGR']],
    'coo.success.manage'          => ['Client success', ['COO', 'ACCTMGR']],
    'coo.notices.send'            => ['Send client incident notices', ['ACCTMGR', 'COO']],
    'coo.continuity.manage'       => ['Run continuity check-ins', ['COO', 'CHRO']],
    'coo.continuity.checkin'      => ['Answer check-ins', STAFF_ROLES],
    'portal.access'               => ['Client portal', ['CLIENT']],
    'partner.access'              => ['Partner portal (Growth Partners)', ['PARTNER']],
    'coo.kpi.view'                => ['View COO KPIs', ['COO', 'CEO']],
    'coo.kpi.publish'             => ['Publish COO KPIs', ['COO']],
    'coo.kpi.targets'             => ['Edit COO targets', ['CEO']],
    // ---------------- CFO (B5) ----------------
    'cfo.approvals.view'          => ['View finance approvals', ['CFO', 'FIN', 'CEO']],
    'cfo.approvals.decide'        => ['Decide finance approvals', ['CFO']],
    'cfo.contracts.review'        => ['Compliance review of contracts', []],
    'cfo.billing.view'            => ['View invoices', ['CFO', 'FIN', 'CEO', 'ACCTMGR']],
    'cfo.billing.manage'          => ['Create invoices', []],
    'cfo.billing.approve'         => ['Approve invoices (not own)', ['CFO']],
    'cfo.billing.void'            => ['Void invoices', ['CFO']],
    'cfo.payments.verify'         => ['Record / verify payments', []],
    'cfo.collections.view'        => ['View collections', ['CFO', 'FIN', 'ACCTMGR', 'CEO']],
    'cfo.collections.manage'      => ['Manage collections', ['FIN']],
    'cfo.commissions.view'        => ['View commissions', ['CFO', 'FIN', 'CEO', 'CGO']],
    'cfo.commissions.prepare'     => ['Prepare commissions', []],
    'cfo.commissions.approve'     => ['Approve commissions', ['CFO']],
    'cfo.payouts.manage'          => ['Pay partner payouts, open / close the payout window', ['CFO']],
    'cfo.expenses.view'           => ['View expenses', ['CFO', 'FIN', 'CEO']],
    'cfo.expenses.manage'         => ['Manage expenses', ['FIN']],
    'cfo.bank.manage'             => ['Bank balances', []],
    'cfo.payroll.prepare'         => ['Prepare payroll', []],
    'cfo.whole'                   => ['Whole CFO department: acts as the CFO', []],
    'cfo.payroll.approve'         => ['Authorize payroll', ['CFO']],
    'cfo.budget.manage'           => ['Manage budget', ['CFO']],
    'cfo.forecast.view'           => ['View forecast', ['CFO', 'CEO']],
    'cfo.forecast.manage'         => ['Manage forecast', ['CFO']],
    'cfo.margin.view'             => ['View margin', ['CFO', 'CEO', 'COO']],
    'cfo.period.lock'             => ['Lock periods', ['CFO']],
    'cfo.tools.approve'           => ['Approve tool costs', ['CFO']],
    'cfo.kpi.view'                => ['View CFO KPIs', ['CFO', 'CEO']],
    'cfo.kpi.publish'             => ['Publish CFO KPIs', ['CFO']],
    'cfo.kpi.targets'             => ['Edit CFO targets', ['CEO']],
    // ---------------- CHRO (B6) ----------------
    'chro.whole'                  => ['Whole CHRO department: acts as the CHRO', []],
    'chro.employees.view'         => ['Employee directory', ['CHRO', 'HR', 'CEO', 'COO', 'PM']],
    'chro.employees.manage'       => ['Manage employees', ['CHRO', 'HR']],
    'chro.private.view'           => ['Reveal private data', ['CHRO', 'HR']],
    'chro.pay.view'               => ['View pay', ['CHRO', 'CFO', 'CEO']],
    'chro.pay.manage'             => ['Change pay', ['CHRO']],
    'chro.attendance.clock'       => ['Clock in / out', STAFF_ROLES],
    'chro.attendance.view'        => ['View attendance', ['CHRO', 'HR', 'DIVMGR']],
    'chro.attendance.manage'      => ['Correct attendance', ['CHRO', 'HR']],
    'chro.leave.request'          => ['Request leave', STAFF_ROLES],
    'chro.leave.approve'          => ['Approve leave', ['CHRO', 'HR', 'DIVMGR', 'PM']],
    'chro.hiring.view'            => ['View recruitment', ['CHRO', 'HR', 'CEO', 'DIVMGR']],
    'chro.hiring.manage'          => ['Manage recruitment', []],
    'chro.hiring.approve'         => ['Approve requisitions and hires', ['CHRO', 'CEO']],
    'chro.onboarding.view'        => ['View employee onboarding', ['CHRO', 'HR', 'IT', 'PM']],
    'chro.onboarding.manage'      => ['Manage employee onboarding', ['CHRO', 'HR']],
    'chro.workforce.propose'      => ['Propose workforce', []],
    'chro.workforce.approve'      => ['Approve workforce', ['CHRO']],
    'chro.performance.view'       => ['View performance', ['CHRO', 'HR', 'CEO', 'DIVMGR']],
    'chro.performance.manage'     => ['Manage performance', ['CHRO', 'HR']],
    'chro.cases.view'             => ['View cases (confidential)', ['CHRO', 'CEO']],
    'chro.cases.manage'           => ['Manage cases', ['CHRO']],
    'chro.cases.decide'           => ['Decide cases', ['CEO', 'CHRO']],
    'chro.payroll.send'           => ['Send payroll inputs', ['CHRO', 'HR']],
    'chro.plan.manage'            => ['Headcount plan', ['CHRO', 'CEO']],
    'chro.kpi.view'               => ['View CHRO KPIs', ['CHRO', 'CEO']],
    'chro.kpi.publish'            => ['Publish CHRO KPIs', ['CHRO']],
    'chro.kpi.targets'            => ['Edit CHRO targets', ['CEO']],
    // ---------------- CTO (B6) ----------------
    'cto.users.view'              => ['View users', ['CTO', 'IT']],
    'cto.users.manage'            => ['Manage users (IT admin)', ['CTO']],
    'cto.access.view'             => ['View access register', ['CTO', 'IT', 'CEO']],
    'cto.access.manage'           => ['Manage access', ['CTO', 'IT']],
    'cto.partners.approve'        => ['Approve Growth Partner applications (ID check + partner login)', ['CTO', 'IT']],
    'cto.review.respond'          => ['Respond to access reviews', ['CEO', 'CGO', 'COO', 'CFO', 'CHRO', 'CTO', 'DIVMGR']],
    'cto.audit.view'              => ['View audit log', ['CTO', 'CEO']],
    'cto.scope.review'            => ['Technical scope review', ['CTO']],
    'cto.whole'                   => ['Whole CTO department: acts as the CTO', []],
    'cto.systems.view'            => ['View approved software list', STAFF_ROLES],
    'cto.systems.manage'          => ['Manage systems register', ['CTO', 'IT']],
    'cto.systems.request'         => ['Request a new tool', STAFF_ROLES],
    'cto.ghl.view'                => ['View GHL', ['CTO', 'IT', 'PM', 'ACCTMGR', 'CEO']],
    'cto.ghl.manage'              => ['Manage GHL', ['CTO', 'IT']],
    'cto.assets.view'             => ['View assets', ['CTO', 'IT', 'PM', 'ACCTMGR', 'CEO']],
    'cto.assets.manage'           => ['Manage assets', ['CTO', 'IT']],
    'cto.vault.reveal'            => ['Reveal vault secrets', ['CTO', 'IT', 'PM', 'DIVMGR', 'STAFF']],
    'cto.vault.manage'            => ['Manage vault', ['CTO', 'IT']],
    'cto.security.view'           => ['View security register', ['CTO', 'IT', 'CEO', 'COO']],
    'cto.security.manage'         => ['Manage security register', ['CTO']],
    'cto.privacy.manage'          => ['Privacy (DPO)', ['CTO']],
    'cto.exceptions.request'      => ['Request policy exception', STAFF_ROLES],
    'cto.exceptions.approve'      => ['Approve policy exception', ['CTO']],
    'cto.maintenance.manage'      => ['Maintenance and tests', ['CTO', 'IT']],
    'cto.kpi.view'                => ['View CTO KPIs', ['CTO', 'CEO']],
    'cto.kpi.publish'             => ['Publish CTO KPIs', ['CTO']],
    'cto.kpi.targets'             => ['Edit CTO targets', ['CEO']],
];

/** All Access (also named One-Person Team): what one person needs to run a client from lead to finished work. */
const ALL_ACCESS_KEYS = [
        'cgo.oneperson', 'cfo.approvals.view', 'cfo.approvals.decide', 'cfo.billing.view', 'cfo.billing.manage', 'cfo.billing.approve', 'cfo.billing.void', 'cfo.payments.verify', 'cfo.collections.view',
        'cfo.collections.manage', 'cfo.margin.view', 'cto.scope.review', 'coo.projects.view', 'coo.projects.manage', 'coo.projects.activate', 'coo.onboarding.manage', 'coo.tasks.assign', 'coo.tasks.submit',
        'coo.qa.assign', 'coo.qa.review', 'coo.qa.test', 'coo.qa.verify', 'coo.clientreview.send', 'coo.handover.manage', 'coo.timesheets.approve', 'coo.capacity.view', 'coo.reports.prepare', 'coo.reports.qa',
        'coo.reports.approve', 'coo.reports.send', 'coo.support.view', 'coo.support.manage', 'coo.success.manage', 'coo.notices.send', 'chro.workforce.approve',
        'cto.assets.view', 'cto.vault.reveal'];

/**
 * Whole department: the holder counts as that department's chief besides their own role, and its queue is theirs.
 * key => [chief role, the roles and positions whose open tasks they also see]. Given per account, never by a role.
 */
const WHOLE_DEPT = [
    'cgo.whole'  => ['CGO', ['CGO', 'SALES', 'ACCTMGR', 'Growth Partnership Manager']],
    'coo.whole'  => ['COO', ['COO', 'PM', 'DIVMGR', 'QA', 'Client Onboarding Specialist', 'Client Success Manager']],
    'cfo.whole'  => ['CFO', ['CFO', 'FIN', 'Collection Officer', 'Compliance Officer', 'Billing Officer', 'Commission Officer', 'Payroll Officer']],
    'chro.whole' => ['CHRO', ['CHRO', 'HR', 'HR Manager', 'Training Officer', 'Workforce Planner', 'Recruitment Specialist']],
    'cto.whole'  => ['CTO', ['CTO', 'IT']],
];

/** Chief roles given by the whole-department keys. */
function whole_roles(array $perms): array
{
    return array_values(array_map(static fn ($k) => WHOLE_DEPT[$k][0], array_intersect(array_keys(WHOLE_DEPT), $perms)));
}

/** Roles and positions whose tasks the whole-department keys cover. */
function whole_titles(array $perms): array
{
    return array_merge([], ...array_map(static fn ($k) => WHOLE_DEPT[$k][1], array_values(array_intersect(array_keys(WHOLE_DEPT), $perms))));
}

/** Position (chro_employees_tb1.Title1) => extra keys on top of the role. */
const POSITION_PRESETS = [
    // One person runs the client from lead to delivery (shared/one_person.php). No payroll, commission, payout or account keys.
    'One-Person Team'              => ALL_ACCESS_KEYS,
    'All Access'                   => ALL_ACCESS_KEYS,
    // CGO
    'Business Development Manager' => ['cgo.pipeline.qualify', 'cgo.pipeline.import', 'cgo.contracts.view', 'cgo.partners.view', 'cgo.kpi.view'],
    'Sales Manager'                => ['cgo.pipeline.qualify', 'cgo.pipeline.import', 'cgo.contracts.view', 'cgo.kpi.view'],
    'Lead Generation Specialist'   => [],
    'Outreach Specialist'          => [],
    'Sales Consultant'             => [],
    'Sales Executive'              => ['cgo.contracts.view'],
    'Sales Coordinator'            => ['cgo.contracts.view'],
    'Growth Partnership Manager'   => ['cgo.partners.view', 'cgo.partners.manage'],
    'Partnership Coordinator'      => ['cgo.partners.view', 'cgo.partners.manage'],
    'Partner Relations Officer'    => ['cgo.partners.view', 'cgo.partners.manage'],
    'Account Manager'              => [],
    // COO
    'Operations Manager'           => ['coo.onboarding.manage', 'coo.capacity.manage'],
    'Project Manager'              => [],
    'Client Onboarding Specialist' => ['coo.onboarding.manage', 'coo.projects.view'],
    'Client Success Manager'       => ['coo.success.manage', 'coo.support.view', 'coo.projects.view'],
    'Reporting Specialist'         => ['coo.reports.prepare', 'coo.projects.view'],
    'Workforce Coordinator'        => ['coo.capacity.manage', 'coo.capacity.view'],
    'Quality Assurance Officer'    => [],
    'Software QA Engineer'         => [],
    'SEO Manager'                  => [],
    'Digital Marketing Manager'    => [],
    'Business Systems Manager'     => ['cto.scope.review'],
    'Software Development Manager' => ['cto.scope.review'],
    'Integrated Systems Manager'   => ['cto.scope.review'],
    'Technical Support Manager'    => ['cto.scope.review'],
    // CFO
    'Finance Manager'              => ['cfo.budget.manage', 'cfo.forecast.view', 'cfo.forecast.manage', 'cfo.billing.approve', 'cfo.margin.view'],
    'Compliance Officer'           => ['cfo.contracts.review'],
    'Billing Officer'              => ['cfo.billing.manage'],
    'Collection Officer'           => ['cfo.payments.verify', 'cfo.collections.manage'],
    'Accountant'                   => ['cfo.expenses.manage', 'cfo.bank.manage'],
    'Commission Officer'           => ['cfo.commissions.prepare'],
    'Payroll Officer'              => ['cfo.payroll.prepare'],
    // CHRO
    'HR Manager'                   => ['chro.hiring.view', 'chro.workforce.propose'],
    'Workforce Planner'            => ['chro.workforce.propose'],
    'Recruitment Specialist'       => ['chro.hiring.manage'],
    'Training Officer'             => ['chro.onboarding.manage'],
    'Employee Relations Officer'   => ['chro.cases.view', 'chro.cases.manage'],
    'Administrative Officer'       => [],
    'Performance Management Officer' => ['chro.performance.manage', 'chro.attendance.view'],
    // CTO
    'GHL Specialist'               => ['cto.ghl.manage'],
    'Systems Architect'            => ['cto.scope.review'],
    'Cybersecurity Specialist'     => ['cto.security.manage'],
    'System Administrator'         => ['cto.maintenance.manage'],
    'IT Admin (Backup)'            => ['cto.users.manage', 'cto.vault.manage'],
];

/**
 * Conflicting pairs (KT-IT-003 principle 4); blocked for one user unless an Approved Exception exists.
 * 4th value true = allowed together in one-person mode (cgo.oneperson). QA of one's own work stays blocked per record.
 * 5th value = the whole-department key that allows both; nobody approves the commission or payroll they prepared (checked per record).
 */
const SOD_PAIRS = [
    ['cfo.billing.manage', 'cfo.billing.approve', 'Create and approve an invoice', true],
    ['cfo.billing.manage', 'cfo.payments.verify', 'Record and verify a payment', true],
    ['coo.tasks.submit', 'coo.qa.review', 'Produce and QA-review the same work', true],
    ['cfo.commissions.prepare', 'cfo.commissions.approve', 'Prepare and approve commissions', false, 'cfo.whole'],
    ['cfo.payroll.prepare', 'cfo.payroll.approve', 'Prepare and approve payroll', false, 'cfo.whole'],
    // "Request and approve your own access" is enforced per record: nobody can decide an
    // ACCESS_GRANT / access row / exception where they are the holder or requester.
];

function role_defaults(string $role): array
{
    $keys = [];
    foreach (PERM_CATALOG as $k => [, $roles]) {
        if (in_array($role, $roles, true)) {
            $keys[] = $k;
        }
    }
    return $keys;
}

define('ROLE_DEFAULTS', (static function () {
    $m = [];
    foreach (ALL_ROLES as $r) {
        $m[$r] = role_defaults($r);
    }
    return $m;
})());

/** Upermission1 for a new user = ROLE_DEFAULTS[Utype1] + POSITION_PRESETS[Title1]. */
function perms_for(string $role, ?string $title): array
{
    $keys = ROLE_DEFAULTS[$role] ?? [];
    if ($title && isset(POSITION_PRESETS[$title])) {
        $keys = array_merge($keys, POSITION_PRESETS[$title]);
    }
    $keys = array_values(array_unique($keys));
    sort($keys);
    return $keys;
}

/** Returns the SoD conflicts within a set of keys. */
function sod_conflicts(array $keys): array
{
    $out = [];
    $solo = in_array('cgo.oneperson', $keys, true);
    foreach (SOD_PAIRS as $pair) {
        [$a, $b, $label] = $pair;
        if (!empty($pair[4]) && in_array($pair[4], $keys, true)) {
            continue;
        }
        if (!($solo && !empty($pair[3])) && in_array($a, $keys, true) && in_array($b, $keys, true)) {
            $out[] = ['a' => $a, 'b' => $b, 'label' => $label];
        }
    }
    return $out;
}
