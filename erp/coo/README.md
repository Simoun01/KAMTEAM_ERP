# KAM ERP — COO Delivery Ops (`/erp/coo/`) + Client Portal (`/erp/portal/`)

KAM TEAM's service-delivery system and the home of the **Central Management System task record**. It covers:
- client onboarding and project activation (only after the CFO authorizes it), plus the COO's scope review of proposals;
- projects and tasks with the **seven SOP statuses**;
- Quality Assurance: reviewer independence, checklists, Software QA tests, defects and QA exceptions;
- client acceptance and handover;
- timesheets, capacity and workforce;
- client reports (SOP-OPS-001);
- support, complaints and change requests;
- client success, renewals and offboarding;
- incident notices and business continuity;
- the **client portal**;
- the COO's monthly KPI close.

**Build order:** CTO → CHRO → CGO → CFO → **COO (+ portal)**.
- COO depends on the CTO system for users, portal accounts, the vault, SECURITY, CLIENT_NOTICE and ACCESS_GRANT / ACCESS_REVOKE.
- It depends on CHRO for employees, leave and WORKFORCE approvals.
- It depends on CGO for clients, proposals, contracts and SCOPE tasks.
- It depends on CFO for ACTIVATION, plus read-only invoices, payments and SDT.

> **Mandatory control.** No project and no setup work before the 50% deposit is verified **and** the CFO authorizes activation.
>
> **Written exception: START CLIENT (start now, bill later).** One form in 01 INTAKE, three calls, each in the system that owns the data:
> 1. `cfo/approvals start_now` (`cfo.approvals.decide`, never the person who marked the contract signed) approves ACTIVATION with a reason and a pay-by date, stored in that task's `Note1` / `Due1`, writes an `EXCEPTION` audit row and opens a COLLECTION follow-up that closes when the deposit is paid.
> 2. `coo/onboarding activate` with `Fast1` creates the project as Active, plans the first tasks from `coo.workstreams.<package>` and opens the WORKFORCE request. Checklist, workforce and kickoff are finished while work runs. A client marked Regulated stays in Onboarding until the DPA and PIA are on file.
> 3. `cto/users client_login` creates and links the client login.
>
> No schema change and no new grant. Shared code: `erp/shared/bill_later.php`.
> - The intake list shows `WAITING ON 50% DEPOSIT / CFO`, and the server refuses to activate a project or create a task until then.
> - Projects stay in Onboarding, where no task can start, until START IMPLEMENTATION passes every gate.

> **QA clearance is not client acceptance and not financial authorization.** Only verified Completed tasks count as accomplishments.

---

## 1. Before you deploy

1. **The CTO, CHRO, CGO and CFO systems must already be deployed.** That includes `/erp/shared/` and `/erp/auth/`, plus the config file outside the web root (see `erp/cto/README.md` §1).
   - COO creates no tables. The DBA imports `ERP_num2020_Full_Schema.sql` (v1.2) once, including `vw_contracts1`.
2. **`files_dir` must be outside the web root.**
   - Evidence, PIAs, report PDFs and offboarding sign-offs are served only through the permission-checked `coo/api/file.php`.
   - The portal serves only client-visible, non-Restricted files of the client's own records, through `portal/api/file.php`.
3. **Settings** (`settings_tb1`; the COO owns `coo.*` and `qa.*`; the seed creates them all):

| Key | Meaning |
|---|---|
| `coo.checklist.client_onboard` | Client onboarding checklist (group, title, due day 1–5) → CLIENT_ONBOARD tasks |
| `coo.workstreams.P01` … `P06` | Setup / Monthly workstream templates from the service schedules |
| `qa.checklist.universal`, `qa.checklist.P01` … `P06` | QA Manual checkpoints (universal + package) |
| `qa.release_checklist` | Release checklist (QA Manual §17), shown at handover |
| `coo.report_qa_checklist` | Report QA (Reporting Forms 05); every item must be confirmed for a Pass |
| `coo.sla_hours` | First-response / resolution hours per ticket priority |
| `coo.capacity_bands` | 70–85 green, 60–69.9 / 85.1–90 amber, otherwise red; hiring signal after 3 weeks above 90% |
| `coo.timesheet_reminders` | Missing timesheets: Amber Monday, Red Wednesday |
| `coo.vague_phrases` | Extra phrases rejected as work-performed notes |
| `coo.playbook` | KT-IT-006 §4 scenario checklists |

4. **Database:** the code avoids `JSON_ARRAYAGG` and runs on MariaDB 10.4 (the dev server) as well as 10.6+ / MySQL 8.

## 2. Upload

```
coo/index.html, coo/js/*.js       COO single page (ES modules, no build step); offline.js = preview handlers
coo/api/*.php                     endpoints (files starting with _ are blocked by api/.htaccess)
coo/data/mock.json                offline preview sample data (no credentials, no salaries, no card numbers)
coo/sql/seed.sql                  sample data for the DBA (never served)
portal/index.html, portal/js/*.js client portal (mobile-friendly)
portal/api/*.php                  portal endpoints (APP_SYSTEM = 'portal')
portal/data/mock.json             offline preview: one invented client, client-visible rows only
```

**Do not upload the `README.md` files.**

Open `https://<host>/erp/coo/` (staff) and `https://<host>/erp/portal/` (clients). Both sign in through `/erp/auth/`.
- CLIENT accounts are refused by every staff system (`CLIENT ACCOUNTS USE THE PORTAL ONLY`), and staff are refused by the portal.
- **Offline preview:**
  - **COO:** `PREVIEW AS` offers 13 roles: COO, PM, Operations Manager, QA, Software QA, a producer, Reporting Specialist, Onboarding Specialist, Client Success, Workforce Coordinator, Account Manager, Division Manager and CEO.
  - **Portal:** shows one invented client.
  - In both, writes show `NOT SAVED // OFFLINE PREVIEW`.

## 3. Sample data (optional)

`coo/sql/seed.sql` belongs to the shared sample world (today = 2026-12-08). It contains:
- 30 projects across P01–P06 and 410 tasks across all seven statuses;
- 362 QA rounds and 42 defects;
- about 6,000 timesheet entries, 1,038 allocations, 180 tickets and 60 client reports;
- the checklists and templates above.

Import all five system seeds into an empty v1.2 schema (see the CTO README §3). The portal has no seed of its own.

- **Seed passwords:** every seed user, the two portal users included, shares the temporary passphrase `kam-sample-ONLY-change-me-2026`.
  - **Change every seed password immediately.**
  - Never load the seed on a server that holds real data.
- **Scenarios in the data:**
  - **Contracts waiting:** KAM-C-2026-031 Trident Outfitters and KAM-C-2026-032 Alder Advisory are signed and still WAITING ON 50% DEPOSIT / CFO.
  - **Onboarding projects:** three are in Onboarding with open checklist items. One is **Harborview Dental (regulated)**: its DPA is on file but no DPO-approved PIA, so START IMPLEMENTATION stays blocked.
  - **Security:** one P05 task has an open **security-critical defect** with an open SECURITY task to the CTO, so the task is blocked.
  - **QA cases:** three multi-round QA cycles, one approved QA_EXCEPTION, one waived minor defect, observations and QA holds.
  - **Capacity:** SOFTWARE runs above 92% for three weeks, which raises the hiring signal.
  - **Reports:** one report is corrected (PrevREPid1) and one has a failed delivery with a retry task.
  - **Notices and continuity:** the open CLIENT_NOTICE for Harborview involves personal data, so sending waits on the CEO's approval (TSK-415). One past check-in drill (2026-05) is included.
  - **Portal users:** `client.harborview` (Harborview Dental) and `client.northpeak` (Northpeak Realty).
- **KPI history:** the `coo_tb1` history is computed from the sample data with the same formulas as `api/_kpi.php`, so re-closing 2026-05 to 2026-11 gives the same AUTO values. The three manual columns are illustrative.
  - CSAT is stored as average × 20 (5 stars = 100), so the CEO target is 90.
- **Never paste real client data, real employee data or any credential into AI Studio.** Use the mock data only.

## 4. GRANT script (least privilege)

Map `config.php → db_users['coo'] = ['erp_coo', '…']` and `db_users['portal'] = ['erp_portal', '…']`. Run this together with the shared grants in the CTO README §4.

```sql
-- COO owns the delivery tables (no DELETE anywhere: nothing is hard-deleted; allocations are set to 0)
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.coo_projects_tb1     TO 'erp_coo'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.coo_deliverables_tb1 TO 'erp_coo'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.coo_qa_tb1           TO 'erp_coo'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.coo_defects_tb1      TO 'erp_coo'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.coo_timesheets_tb1   TO 'erp_coo'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.coo_allocations_tb1  TO 'erp_coo'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.coo_tickets_tb1      TO 'erp_coo'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.coo_reports_tb1      TO 'erp_coo'@'localhost';
GRANT SELECT, INSERT         ON ERP_num2020.coo_tb1              TO 'erp_coo'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.settings_tb1         TO 'erp_coo'@'localhost';  -- coo.* / qa.* keys only (enforced in PHP)
-- reads
GRANT SELECT ON ERP_num2020.vw_contracts1         TO 'erp_coo'@'localhost';
GRANT SELECT ON ERP_num2020.cgo_contracts_tb1     TO 'erp_coo'@'localhost';
GRANT SELECT ON ERP_num2020.cgo_clients_tb1       TO 'erp_coo'@'localhost';
GRANT SELECT ON ERP_num2020.cgo_contacts_tb1      TO 'erp_coo'@'localhost';
GRANT SELECT ON ERP_num2020.cgo_deals_tb1         TO 'erp_coo'@'localhost';  -- scope review context
GRANT SELECT ON ERP_num2020.cgo_proposals_tb1     TO 'erp_coo'@'localhost';
GRANT SELECT ON ERP_num2020.cgo_prolines_tb1      TO 'erp_coo'@'localhost';
GRANT SELECT ON ERP_num2020.cgo_services_tb1      TO 'erp_coo'@'localhost';
GRANT SELECT ON ERP_num2020.chro_employees_tb1    TO 'erp_coo'@'localhost';
GRANT SELECT ON ERP_num2020.chro_leave_tb1        TO 'erp_coo'@'localhost';
GRANT SELECT ON ERP_num2020.cfo_invoices_tb1      TO 'erp_coo'@'localhost';  -- client success: overdue invoices (read-only)
GRANT SELECT (SECid1, Code1, CLIid1, Status1) ON ERP_num2020.cto_security_tb1 TO 'erp_coo'@'localhost';  -- incident code for CLIENT_NOTICE

-- Client portal: own-client reads, ticket and acceptance writes
GRANT SELECT ON ERP_num2020.vw_contracts1         TO 'erp_portal'@'localhost';
GRANT SELECT ON ERP_num2020.cgo_contacts_tb1      TO 'erp_portal'@'localhost';
GRANT SELECT ON ERP_num2020.cgo_clients_tb1       TO 'erp_portal'@'localhost';
GRANT SELECT ON ERP_num2020.cgo_services_tb1      TO 'erp_portal'@'localhost';
GRANT SELECT, INSERT, UPDATE (Status1) ON ERP_num2020.cgo_contracts_tb1 TO 'erp_portal'@'localhost';  -- 07 SERVICES; 08: an accepted proposal makes the draft contract, a declined one cancels it
GRANT SELECT, UPDATE (Status1, Decided1) ON ERP_num2020.cgo_proposals_tb1 TO 'erp_portal'@'localhost';  -- 08: the client's answer
GRANT SELECT, UPDATE (Stage1, Prob1) ON ERP_num2020.cgo_deals_tb1 TO 'erp_portal'@'localhost';  -- 08: the deal moves to Negotiation
GRANT SELECT, INSERT ON ERP_num2020.files_tb1 TO 'erp_portal'@'localhost';  -- 08: the signed PDF
GRANT SELECT, INSERT ON ERP_num2020.notes_tb1 TO 'erp_portal'@'localhost';
GRANT SELECT ON ERP_num2020.cgo_prolines_tb1      TO 'erp_portal'@'localhost';  -- 07 SERVICES (own contracts only, enforced in PHP)
GRANT SELECT ON ERP_num2020.cgo_partners_tb1      TO 'erp_portal'@'localhost';  -- SDT balance
GRANT SELECT ON ERP_num2020.coo_projects_tb1      TO 'erp_portal'@'localhost';
GRANT SELECT, UPDATE ON ERP_num2020.coo_deliverables_tb1 TO 'erp_portal'@'localhost';  -- client decision only
GRANT SELECT ON ERP_num2020.coo_qa_tb1            TO 'erp_portal'@'localhost';
GRANT SELECT ON ERP_num2020.coo_defects_tb1       TO 'erp_portal'@'localhost';
GRANT SELECT ON ERP_num2020.coo_reports_tb1       TO 'erp_portal'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.coo_tickets_tb1 TO 'erp_portal'@'localhost';
GRANT SELECT ON ERP_num2020.cfo_invoices_tb1      TO 'erp_portal'@'localhost';
GRANT SELECT (PAYid1, INVid1, Paid1, Amount1, Method1) ON ERP_num2020.cfo_payments_tb1 TO 'erp_portal'@'localhost';
GRANT SELECT ON ERP_num2020.cfo_commissions_tb1   TO 'erp_portal'@'localhost';  -- SDT balance
GRANT SELECT (ASTid1, CLIid1, Type1, Name1, Provider1, OwnedBy1, Url1, Renewal1, AutoRenew1, Access1, Mfa1, Status1) ON ERP_num2020.cto_assets_tb1 TO 'erp_portal'@'localhost';
GRANT SELECT (GHLid1, CLIid1, Name1, Snapshot1, Plan1, Live1, Status1) ON ERP_num2020.cto_ghl_tb1 TO 'erp_portal'@'localhost';
GRANT SELECT (Key1, Value1) ON ERP_num2020.settings_tb1 TO 'erp_portal'@'localhost';  -- cfo.payment.qr (PAY →) and portal settings
GRANT SELECT, INSERT ON ERP_num2020.tasks_tb1         TO 'erp_portal'@'localhost';  -- I'VE PAID → notice (COLLECTION task to CFO)
GRANT INSERT ON ERP_num2020.audit_tb1                 TO 'erp_portal'@'localhost';  -- every portal write is audited
-- Login1 / Secret1 are never granted to COO or the portal.
```

## 5. Permission keys and default roles

| Key | Default roles (+ CHRO position) |
|---|---|
| coo.projects.view / .manage / .activate | COO, PM, DIVMGR, STAFF (own), QA, QAENG, ACCTMGR, CEO, CTO / COO, PM / COO |
| coo.onboarding.manage | COO, PM (+ Operations Manager, Client Onboarding Specialist) |
| coo.tasks.submit / .assign | DIVMGR, STAFF / PM, DIVMGR, COO |
| coo.qa.assign / .review / .test / .verify | PM, COO / QA, QAENG / QAENG / QA, QAENG |
| coo.qa.exception.request / .decide | PM / COO, CTO |
| coo.clientreview.send | ACCTMGR, PM |
| coo.handover.manage | PM, DIVMGR, COO |
| coo.timesheets.log / .approve | every staff role / PM, DIVMGR, COO |
| coo.capacity.view / .manage | COO, PM, DIVMGR, CHRO, CEO / COO (+ Operations Manager, Workforce Coordinator) |
| coo.reports.prepare / .qa / .approve / .send | PM (+ Reporting Specialist) / QA / ACCTMGR / ACCTMGR |
| coo.support.view / .manage | COO, PM, ACCTMGR, STAFF (assigned), IT / COO, PM, ACCTMGR |
| coo.success.manage | COO, ACCTMGR (+ Client Success Manager) |
| coo.notices.send | ACCTMGR, COO |
| coo.continuity.manage / .checkin | COO, CHRO / every staff role |
| portal.access | CLIENT |
| coo.kpi.view / .publish / .targets | COO, CEO / COO / CEO |

**Scope:**
- STAFF see the projects they work on (a task, an allocation, a ticket, or as recurring owner).
- Division Managers see their division's projects.
- Account Managers see their own clients.
- Anything outside your scope answers 404.

**Separation of duties:**
- `coo.tasks.submit` + `coo.qa.review` is a conflicting pair in the CTO system.
- In code:
  - The reviewer is never the producer, nor someone who logged hours on the task, unless a QA_EXCEPTION is Approved.
  - The producer never verifies their own correction.
  - Timesheets are approved by the project's PM, its Division Manager or the COO, never by the person who logged them.
  - Report QA is never done by the preparer, and the preparer never approves the report.
  - Nobody decides their own SCOPE or QA_EXCEPTION request.

## 6. Modules

| # | Module | API |
|---|---|---|
| 00 | OVERVIEW: DAILY (due today, overdue, blocked with owner and target, For Review > 1 business day) · MY QUEUE (tasks + role work lists + CHECKIN answers) · WEEKLY departmental review (printable) · MONTHLY (four COO reports, accountability, exceptions) | `overview.php`, `kpi.php` |
| 01 | ONBOARDING: intake (CFO-authorized only), ACTIVATE PROJECT → (one per package + checklist), workforce request, kickoff, client access by invitation (ACCESS_GRANT), START IMPLEMENTATION → gates (checklist, WORKFORCE approved, recurring owner, a task, kickoff, DPA + DPO-approved PIA for regulated clients); SCOPE REVIEW of proposals | `onboarding.php`, `scope.php` |
| 02 | PROJECTS & TASKS: project page (tasks, templates, milestones, team, hours vs budget, weekly health), task board by the seven statuses, task record with START → / SUBMIT FOR QA → / BLOCK → / HOLD → / RESUME → / CANCEL →; P05/P06 technical gate (SCOPE to the CTO) | `projects.php` |
| 03 | QA: queue by sub-step, intake + HOLD, checklist PASS / FAIL / N/A / HOLD / RETEST, the four Software QA tests, defects (critical → hold + escalate; security → CTO), verify / reopen / waive, QA exceptions, QA report with denominators | `qa.php` |
| 04 | CLIENT ACCEPTANCE & HANDOVER: SEND TO CLIENT → (portal), decisions, handover gates + release checklist → Recurring | `acceptance.php` |
| 05 | TIMESHEETS: weekly grid, SUBMIT WEEK →, approvals, missing (Amber Mon / Red Wed) | `timesheets.php` |
| 06 | CAPACITY & WORKFORCE: people × weeks heat map, division bands, hiring signal, allocations (removal → ACCESS_REVOKE the same day) | `capacity.php` |
| 07 | CLIENT REPORTS: schedule from the contract cadence, register built from verified records, KPI register, report QA, AM approval freezes the snapshot, delivery record, failed delivery → retry task, correction = new version, printable (SOP Appendix B) | `reports.php` |
| 08 | SUPPORT: SLA timers, client-visible replies vs internal notes, tested resolutions, complaint owner, SEND TO SALES → for change requests, SECURITY → CTO | `support.php` |
| 09 | CLIENT SUCCESS: account health G / A / R with reasons, concerns → corrective action, renewal review (90 days) → CGO, offboarding checklist | `success.php` |
| 09B | NOTICES & CONTINUITY: CLIENT_NOTICE with countdown and template (no guessing or downplaying; personal-data notices wait on the CEO), 2-hourly updates, START CHECK-IN → with a live board, scenario playbook | `continuity.php` |
| 10 | CLIENT PORTAL (`/erp/portal/`): PROJECTS · REVIEWS (ACCEPT → / REQUEST CHANGES →) · REPORTS (sent only) · INVOICES (+ SDT) · ASSETS (never credentials) · SUPPORT (tickets, replies, CSAT) | `portal/api/*.php` |
| 11 | KPI CLOSE → `coo_tb1` + commentary (10 AUTO, 3 MANUAL); targets CEO only | `kpi.php` |

Every staff screen has `RAISE ISSUE →`, and the top bar shows `REPORT SECURITY INCIDENT →`. Clients with `AiLimit1` show `AI RESTRICTED // <reason>` on every screen for that client.

**Data rules:**
- This system has no password fields.
- Free text rejects passwords, keys and card numbers.
- Report summaries, recipients and client replies mask emails and phone numbers.
- The portal shows only `Visible1 = 1` notes and files, never Restricted files, internal notes, producer hours or credentials.

## 7. Proposed schema change (for the DBA; nothing is altered by this system)

1. **Pause origin:** RESUME restores the status saved as a `[FROM:<status>]` tag in the Blocked / On Hold note. Proposed:
   - `ALTER TABLE coo_deliverables_tb1 ADD PausedFrom1 VARCHAR(20) NULL`.
2. **Sent for client acceptance:** recorded as a client-visible `Review` note starting `SENT FOR CLIENT ACCEPTANCE`. Proposed:
   - `ALTER TABLE coo_deliverables_tb1 ADD ClientSent1 DATETIME NULL`.
3. **Client offboarding steps:** recorded as `Timeline` notes `OFFBOARDING [step]` on the client. Proposed:
   - reuse `tasks_tb1` Type `OFFBOARD` with `Ref1 = 'cgo_clients_tb1:<id>'` (one task per step), documented in the schema's task list.
4. **DPO approval of a PIA:** inferred from the uploader holding `cto.privacy.manage`. Proposed:
   - `ALTER TABLE files_tb1 ADD ApproveUid1 INT NULL, ADD Approved1 DATETIME NULL` (FK users_tb1).
5. **Contract packages:** one project per package is derived from the proposal lines (`cgo_prolines_tb1.SRVid1`). Proposed:
   - add the package codes to `vw_contracts1`.
6. **Ticket numbers:** `TKT-#####` is the next number under a row lock. Proposed:
   - a UNIQUE generated sequence, so concurrent portal and staff tickets never race.
7. **Check-in event:** the event text is a `Timeline` note on `period:YYYY-MM`, and the board groups tasks by title. Proposed:
   - `ALTER TABLE tasks_tb1 ADD Batch1 VARCHAR(40) NULL`.

## 8. Test checklist (this system's part of the A2 flow)

Sign in with the seed users. In this list, "COO" means `c.rivera3`; the other users are:

| User | Role / position |
|---|---|
| `b.tan28` | PM |
| `a.cruz27` | Operations Manager |
| `e.navarro31` | Client Onboarding Specialist |
| `f.salazar32` | Client Success Manager |
| `g.fernandez33` | Reporting Specialist |
| `h.co34` | Workforce Coordinator |
| `i.tolentino35`, `j.ramos36` | QA Officer |
| `s.mallari63` | Software QA Engineer |
| `d.domingo49`, `f.sy51` | producers (DIGMKT) |
| `p.delacruz41` | SEO Manager (DIVMGR) |
| `y.villanueva25`, `z.lopez26` | Account Managers |
| `o.pascual15`, `e.lim5` | Workforce Planner, CHRO |
| `client.northpeak`, `client.harborview` | portal |

- [ ] **Activation gate:**
  - ACTIVATE PROJECT for KAM-C-2026-031 returns 409 `WAITING ON 50% DEPOSIT / CFO`;
  - the CFO verifies the deposit, records a bank balance and authorizes activation;
  - `b.tan28` cannot activate (403); without a recurring owner it returns 422;
  - the COO activates: one project in Onboarding with 23 checklist items; activating again returns 409.
- [ ] **Onboarding:**
  - START IMPLEMENTATION lists the missing gates (409);
  - an access request with `password: …` is rejected; by invitation it creates ACCESS_GRANT to the CTO;
  - `e.navarro31` completes the checklist;
  - REQUEST WORKFORCE → once (a second one returns 409); allocating before the CHRO approves returns 409;
  - after `o.pascual15` proposes and `e.lim5` approves, allocations save;
  - a kickoff dated in the future is refused;
  - a task can be created, but START is refused while the project is in Onboarding;
  - START IMPLEMENTATION then works.
- [ ] **Task record:**
  - another staff member cannot start the task;
  - SUBMIT FOR QA rejects vague text ("done") and a missing link or evidence;
  - with a link it moves to For Review.
- [ ] **QA (P05 is technical):**
  - the producer and a QA Officer cannot be assigned (independence / Software QA); `s.mallari63` can;
  - a reviewer who logged hours on the task is refused unless a QA_EXCEPTION is approved;
  - a review without the four tests returns 422, and a FAIL without a defect returns 422;
  - FAIL with a defect returns the task to In Progress;
  - the producer marks it fixed but cannot verify it; QA verifies;
  - resubmitting opens round 2 with the same reviewer;
  - PASS keeps the task in For Review for client acceptance.
- [ ] **Security defect:** a critical security defect creates a SECURITY task to the CTO, and PASS is refused with `BLOCKED // CTO SECURITY REVIEW`.
- [ ] **Client acceptance and portal:**
  - another client's Account Manager cannot send the item; the right one can;
  - `client.northpeak` gets 404 on another client's task and ticket, and staff are refused by the portal (403);
  - deciding before the item is sent returns 409; REQUEST CHANGES needs a comment;
  - ACCEPT completes the task with ClientDecision1 = Accepted.
- [ ] **Support:**
  - a portal change request cannot be resolved before SEND TO SALES (ISSUE to the CGO);
  - a reply with a card number is rejected;
  - after it is resolved the client rates it once (a second rating returns 409).
- [ ] **Timesheets:**
  - future time, more than 16 hours a day and unassigned projects are refused;
  - SUBMIT WEEK works; a Division Manager outside the project cannot approve, the PM can;
  - approved time is locked (409).
- [ ] **Capacity:**
  - removing a person with open tasks returns 409;
  - removing someone with no other work for that client creates ACCESS_REVOKE to the CTO the same day;
  - SOFTWARE shows the HIRING SIGNAL.
- [ ] **Reports:**
  - the summary is stored with emails masked; a KPI with missing data and no reason returns 422; a prior of 0 gives N/A;
  - the preparer cannot do report QA, and a Pass needs every checklist item;
  - another client's Account Manager cannot approve; approval freezes the snapshot and edits then return 409;
  - SEND records the delivery; FAILED creates a retry task;
  - CORRECT drafts version 2 and the client sees only Sent reports.
- [ ] **Continuity and notices:**
  - only the COO starts a check-in, and a second one while open returns 409;
  - people answer only their own check-in, and the board shows need help / no backup internet;
  - the Harborview notice cannot be sent until the CEO approves the wording;
  - wording such as "probably nothing serious" is refused.
- [ ] **KPI close:**
  - AUTO values for 2026-05 to 2026-11 match the saved `coo_tb1` rows;
  - PUBLISH needs the three manual values;
  - only the CEO edits TARGETS.
- [ ] **Offline preview:** block `api/`. Every COO module loads for all 13 preview roles and the portal for its client, and writes show `NOT SAVED // OFFLINE PREVIEW`.
- [ ] **HTTP:**
  - `coo/api/*.php` and `portal/api/*.php` without a session answer 401, and `_coo.php` / `_portal.php` answer 403;
  - `coo/sql/seed.sql` answers 404;
  - a CLIENT session calling any staff API gets `CLIENT ACCOUNTS USE THE PORTAL ONLY`.
