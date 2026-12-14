# KAM ERP — CHRO People Desk (`/erp/chro/`)

KAM TEAM's people and administration system. It covers:
- the employee record, daily attendance, leave, recruitment, onboarding and training, and workforce allocation;
- performance, eNPS, and cases (discipline, grievances and employee relations, with Philippine due process);
- separation and offboarding, payroll inputs, the headcount plan, and the CHRO's monthly KPI close;
- **MY HR**, a self-service page for every staff user.

**Build order:** CTO → **CHRO** → CGO → CFO → COO (+ portal). CHRO depends on the CTO system: users, permissions, IT activation, and the ACCESS_GRANT / ACCESS_REVOKE tasks.

> **Legal note.** The Cases module shows `PROPOSED POLICY // LEGAL REVIEW REQUIRED` until a lawyer has reviewed the discipline, leave and separation rules and the CHRO sets `chro.policy_approved = 1`. The system records and reminds. **It never decides a dismissal**, and it never separates anyone by itself.

---

## 1. Before you deploy

1. **The CTO system must already be deployed.** That includes `/erp/shared/` and `/erp/auth/`, plus the config file outside the web root (see `erp/cto/README.md` §1).
   - CHRO creates no tables.
   - The DBA imports `ERP_num2020_Full_Schema.sql` (v1.2) once.
2. **`app_key` encrypts the private data in `chro_private_tb1`** (government IDs, bank account, address, emergency contact, birth date).
   - Back the key up offline with the CTO.
   - Lose the key and those fields cannot be read.
3. **`files_dir` must be outside the web root.** Contracts, IDs, acknowledgments, case evidence and payroll summaries are served only through the permission-checked `api/file.php`.
4. **Time zone:** the server runs on `Asia/Manila`.
   - KAM works US business hours, so most shifts start in the Manila evening (for example 21:00–06:00).
   - A shift belongs to the work day it **started** on.
   - Before noon, the "current work day" is still yesterday's shift.

## 2. Upload

Upload the folder `erp/chro/` to `public_html/erp/chro/`:

```
chro/index.html        the single page
chro/js/*.js           ES modules (no build step); m_*.js = one module each, offline.js = preview handlers
chro/api/*.php         endpoints (files starting with _ are blocked by api/.htaccess)
chro/data/mock.json    offline preview sample data (optional in production; contains no private data)
chro/sql/seed.sql      sample data for the DBA (never served)
```

Open `https://<host>/erp/chro/`.
- Staff without HR permissions land on **MY HR**.
- If PHP cannot be reached, the page switches to **offline preview**:
  - the top bar shows `● CHRO // OFFLINE` and `SAMPLE DATA`;
  - a `PREVIEW AS` switcher offers CHRO, HR, HR · Recruitment, HR · Employee Relations, DIVMGR, STAFF and CEO;
  - writes show `NOT SAVED // OFFLINE PREVIEW`.

## 3. Sample data (optional)

`sql/seed.sql` belongs to the shared sample world (today = 2026-12-08). It has 74 employee records for a 67-position roster, including joiners, a leaver and exits. Import all five system seeds into an empty v1.2 schema (see the CTO README §3).

- **Seed passwords:** every seed user shares the temporary passphrase `kam-sample-ONLY-change-me-2026`, and every user must change it and enrol MFA at first login.
  - **Change every seed password immediately.**
  - Never load the seed on a server that holds real data.
- **Private fields are NULL in the seed** and absent from `mock.json`.
  - `php erp/tools/seed-secrets.php --i-understand-this-is-sample-data` (CLI only, on sample databases only) encrypts clearly fake values with *your* `app_key`, so REVEAL can be tested.
- **Sample pay is far above sample revenue.** Pay rates are realistic Philippine remote levels (about $67k a month for the whole roster), but sample invoicing is about $32k a month. **Payroll-to-revenue therefore shows OFF TRACK**, and revenue per employee is low. The history in `chro_tb1` is computed from the same sample data, so it matches what PHP calculates.
- **Never paste real client data, real employee data or any credential into AI Studio.** Use the mock data only.

## 4. GRANT script (least privilege)

Run this together with the shared grants in the CTO README §4. Map `config.php → db_users['chro'] = ['erp_chro', '…']`.

```sql
-- CHRO owns the people tables and creates Pending users for new hires
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.chro_employees_tb1    TO 'erp_chro'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.chro_private_tb1      TO 'erp_chro'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.chro_plan_tb1         TO 'erp_chro'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.chro_requisitions_tb1 TO 'erp_chro'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.chro_candidates_tb1   TO 'erp_chro'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.chro_leave_tb1        TO 'erp_chro'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.chro_reviews_tb1      TO 'erp_chro'@'localhost';
GRANT SELECT, INSERT         ON ERP_num2020.chro_enps_tb1         TO 'erp_chro'@'localhost';  -- answers are never edited
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.chro_attendance_tb1   TO 'erp_chro'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.chro_cases_tb1        TO 'erp_chro'@'localhost';
GRANT SELECT, INSERT         ON ERP_num2020.chro_tb1              TO 'erp_chro'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.users_tb1             TO 'erp_chro'@'localhost';  -- Pending accounts for hires; name/email while Pending
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.settings_tb1          TO 'erp_chro'@'localhost';  -- chro.* keys only (enforced in PHP)
-- reads (workforce availability, performance auto-fill, KPIs)
GRANT SELECT ON ERP_num2020.coo_projects_tb1     TO 'erp_chro'@'localhost';
GRANT SELECT ON ERP_num2020.coo_allocations_tb1  TO 'erp_chro'@'localhost';
GRANT SELECT ON ERP_num2020.coo_deliverables_tb1 TO 'erp_chro'@'localhost';
GRANT SELECT ON ERP_num2020.coo_qa_tb1           TO 'erp_chro'@'localhost';
GRANT SELECT ON ERP_num2020.coo_timesheets_tb1   TO 'erp_chro'@'localhost';
GRANT SELECT ON ERP_num2020.cgo_services_tb1     TO 'erp_chro'@'localhost';
GRANT SELECT ON ERP_num2020.cfo_invoices_tb1     TO 'erp_chro'@'localhost';
-- No DELETE anywhere: nothing is hard-deleted. Candidate disposal after 1 year is run by the DPO from the CTO system.
```

## 5. Permission keys and default roles

| Key | Default roles |
|---|---|
| chro.employees.view / .manage | CHRO, HR, CEO, COO, PM / CHRO, HR |
| chro.private.view | CHRO, HR (reveal for 60 s, audited) |
| chro.pay.view / .manage | CHRO, CFO, CEO / CHRO |
| chro.attendance.clock | every staff role |
| chro.attendance.view / .manage | CHRO, HR, DIVMGR (own team) / CHRO, HR |
| chro.leave.request / .approve | every staff role / CHRO, HR, DIVMGR, PM (own team) |
| chro.hiring.view / .manage / .approve | CHRO, HR, CEO, DIVMGR / Recruitment Specialist / CHRO, CEO (never the person who raised it) |
| chro.onboarding.view / .manage | CHRO, HR, IT, PM / CHRO, HR, Training Officer |
| chro.workforce.propose / .approve | HR Manager, Workforce Planner / CHRO |
| chro.performance.view / .manage | CHRO, HR, CEO, DIVMGR / CHRO, HR, Performance Management Officer |
| chro.cases.view / .manage / .decide | CHRO, CEO, Employee Relations Officer / CHRO, Employee Relations Officer / CHRO, CEO |
| chro.payroll.send | CHRO, HR |
| chro.plan.manage | CHRO, CEO |
| chro.kpi.view / .publish / .targets | CHRO, CEO / CHRO / CEO |

**Scope.**
- CHRO, HR and the CEO see everyone.
- Managers see their **direct reports** only.
- Nobody sees a case about themselves, and a supervisor never sees a grievance or relations case about their own report.

**No self-approval:**
- nobody approves their own leave;
- nobody records or corrects their own attendance;
- nobody reviews themselves;
- nobody processes their own separation;
- nobody opens a case about themselves;
- the person who opened a discipline case does not decide it;
- nobody opens their own requisition.

## 6. Modules

| # | Module | API |
|---|---|---|
| 00 | OVERVIEW: DAILY (clock-ins, not clocked in after shift start, leave, onboarding due, probation, case deadlines, MY QUEUE) · WEEKLY people report (printable) · MONTHLY | `overview.php`, `kpi.php` |
| MY | MY HR: clock in/out, my attendance, my leave and balances, my reviews (acknowledge), anonymous eNPS, documents and COE request, REPORT A CONCERN, my team | `me.php` + the modules below |
| 01 | EMPLOYEES: directory, profile, private data (Restricted), pay (audited), status moves, regularization, org chart, alerts | `employees.php` |
| 02 | ATTENDANCE: daily board, records (record / correct with reason), month summary with gaps | `attendance.php` |
| 03 | LEAVE: decide, calendar, balances, policy (proposed) | `leave.php` |
| 04 | RECRUITMENT: requisitions (Draft → CHRO approves → Open), pipeline kanban, privacy notice, offers, accepted offer → employee | `hiring.php` |
| 05 | ONBOARDING & TRAINING: joiner / leaver board, checklists (signed file needed to close), ACCESS_GRANT, 30/60/90 check-ins, certificates | `onboarding.php` |
| 06 | WORKFORCE: COO staffing requests, 4-week availability (capacity − allocations − leave), propose, approve, RECRUIT | `workforce.php` |
| 07 | PERFORMANCE: eight Policy 19 areas (Quality, Productivity, Reliability auto-filled from COO and attendance data), PIPs, eNPS | `performance.php` |
| 08 | CASES: discipline (first notice, ≥ 5 days to respond, hearing, decision), grievances, relations, retaliation | `cases.php` |
| 09 | SEPARATION: start (OFFBOARD, ACCESS_REVOKE to the CTO, FINAL_PAY to the CFO), complete, exit interview, COE | `separation.php` |
| 10 | PAYROLL INPUTS: verify attendance and leave, then SEND TO PAYROLL → (PAYROLL task to the CFO with the summary CSV) | `payroll.php` |
| 11 | HEADCOUNT PLAN: 12 months × divisions, actual / planned | `plan.php` |
| 12 | KPI CLOSE → `chro_tb1` (all 13 KPIs are AUTO) + commentary; targets are edited by the CEO only | `kpi.php` |

Every record has `RAISE ISSUE →`, and the top bar always shows `REPORT SECURITY INCIDENT →`.

**Free-text fields:**
- Every CHRO free-text field shows `DO NOT RECORD RELIGIOUS PARTICIPATION // POLICY 8, 19, 54`.
- The server rejects religious or spiritual content (church, worship, tithes, prayer groups and so on) and anything that looks like a password or key. **Address** is the one exception, so a street name such as "Church St." is accepted.
- Leave requests collect **no reason text**, because health details are never recorded.

**Access timing (KT-IT-003):**
- a joiner's ACCESS_GRANT is due at 08:00 on the start day;
- a role change (mover) gets an ACCESS_GRANT due in 2 business days;
- a planned leaver's ACCESS_REVOKE is due at 18:00 on the last day;
- an immediate exit's ACCESS_REVOKE is marked URGENT and due within 1 hour;
- notice to IT under 3 working days is flagged `LATE NOTICE TO IT`.

**Settings (`settings_tb1`, CHRO-owned):**
- `chro.policy_approved`, `chro.leave_policy`, `chro.overtime_hours`, `chro.count_contractors`;
- `chro.checklist.onboard` / `.offboard`;
- `chro.enps.open`;
- `chro.late_grace_min` (optional, minutes of grace before "Late").

## 7. Proposed schema change (for the DBA; nothing is altered by this system)

1. **Review scores:** the eight area scores are stored as JSON in `chro_reviews_tb1.Goals1` (`{scores, auto, goals}`). Older records hold plain text, and the UI reads both. Proposed:
   - `ALTER TABLE chro_reviews_tb1 ADD Scores1 JSON NULL;`
2. **PIP fields:** gap, standard, support and objectives are kept in `Goals1`, `Strengths1` ("SUPPORT:") and `Improve1` ("GAP: / STANDARD:"). Proposed:
   - `ADD Gap1 TEXT NULL, ADD Standard1 TEXT NULL, ADD Support1 TEXT NULL`.
3. **Who a case is about:** for a reported concern, `chro_cases_tb1.EMPid1` is the **reporter**, and the person reported is named only in `Allegation1`. Proposed:
   - `ADD SubjectEMPid1 INT NULL` (FK chro_employees_tb1), so visibility rules can also hide a case from its subject's manager.
4. **Workforce proposals:** these are stored as notes with an `[EMP:1,2]` marker on the WORKFORCE task. Proposed link table:
   - `chro_wfprop_tb1 (WFPid1 PK, TSKid1 FK, EMPid1 FK, Uid1, Status1, WFPdate1)`.
5. **eNPS anonymity:** an answer row has no Uid1, and `ENPdate1` is stored to the day only. The audit row "EnpsLast1 answered" is written in the same request, however, so the row order could hint at who answered. Proposed:
   - stop auditing `EnpsLast1`, or write answers in a nightly shuffled batch.
6. **Requisition headcount:** one requisition fills one position. When it fills, other candidates in the pipeline are closed as Rejected (their 1-year retention starts), and open offers are left for the recruiter. Proposed:
   - `ADD Headcount1 SMALLINT NOT NULL DEFAULT 1`.

## 8. Test checklist (this system's part of the A2 flow)

Sign in with the seed users. In this list, "CHRO" means `e.lim5`; the other users are:

| User | Position |
|---|---|
| `n.torres14` | HR Manager |
| `p.mercado16` | Recruitment Specialist |
| `r.samonte18` | Employee Relations Officer |
| `m.samonte58` | Software Development Manager |
| `p.soriano61` | Backend Developer |
| `k.manalese` | CEO (the only one; `a.delacruz1` is disabled) |

- [ ] **Clock in / out:** `p.soriano61` → MY HR → CLOCK IN →.
  - After the shift start plus grace, the status is Late with the minutes.
  - CLOCK OUT gives the hours, with 1 unpaid hour deducted on shifts over 6 hours.
  - A second CLOCK IN for the same shift returns 409.
- [ ] **Attendance corrections:** HR can RECORD or CORRECT another person's day only with a reason; the audit log shows before and after. Correcting your own day returns 403.
- [ ] **Leave:**
  - a request that overlaps another returns 409;
  - the requester cannot approve their own request (403);
  - `m.samonte58` approves a request from their own team, and past days become Leave in attendance;
  - approving the same request twice returns 409.
- [ ] **Hire:** in 04, the CHRO approves the Backend Developer Draft. Adding a candidate is refused until the privacy-notice box is ticked. Then:
  - the candidate goes Screen → Interview → SEND OFFER → Accepted → CREATE EMPLOYEE;
  - this creates a Pending account, the ONBOARD checklist and an ACCESS_GRANT to the CTO (due at 08:00 on the start day);
  - the requisition becomes Filled, and the rest of its pipeline is closed.
- [ ] **Onboarding:**
  - an item that needs a signed document stays blocked until the file is uploaded;
  - MARK ACTIVE is refused while ONBOARD or ACCESS_GRANT items are open, or while there is no IT Acknowledgment;
  - the CTO cannot activate the account without the IT Acknowledgment.
- [ ] **Mover:** changing a person's position, division or manager creates an `ACCESS GRANT // role change` task to the CTO.
- [ ] **Private data:**
  - REVEAL shows the values for 60 seconds and writes a `REVEAL` audit row;
  - saving "after church" in Emergency contact is rejected with the Policy 8/19/54 message;
  - the pay history is visible only with `chro.pay.view`, and viewing it is audited.
- [ ] **Free text:** typing `password: …` or an API key in any CHRO note, allegation or comment is rejected with the vault message.
- [ ] **Case due process (CASE-1, Discipline stage 2):**
  - RECORD DECISION before a response returns 409;
  - the first notice needs ≥ 5 calendar days to respond and at least 1 file;
  - the decision needs the response (or its lapse), the hearing when needed, and 2 files;
  - the opener (`r.samonte18`) cannot decide;
  - HR without `chro.cases.decide` gets 403;
  - the banner `PROPOSED POLICY // LEGAL REVIEW REQUIRED` is visible.
- [ ] **Report a concern:**
  - `p.soriano61` → REPORT A CONCERN → Harassment;
  - an ISSUE (L3) goes to the CHRO;
  - the reporter's manager (`m.samonte58`) does not see the case.
- [ ] **Separation (Video Editor, KAM-0050):**
  - COMPLETE is blocked until the CTO's ACCESS_REVOKE is Done and the last day has passed;
  - Just Cause without a decided discipline case returns 409;
  - a 10-day resignation notice asks for confirmation;
  - an immediate exit creates `URGENT // ACCESS REVOKE` due within 1 hour.
- [ ] **Payroll:**
  - SEND TO PAYROLL → for a month still running returns 409;
  - gaps or undecided leave ask for confirmation;
  - sending creates a PAYROLL task to the CFO (`Ref1 period:YYYY-MM`) with the Confidential CSV;
  - a second send for the same period returns 409.
- [ ] **eNPS:**
  - the CHRO opens the survey; `p.soriano61` answers in MY HR, and a second answer returns 409;
  - the answer row has no Uid1 and a day-only date;
  - divisions with fewer than 5 answers show no score.
- [ ] **Workforce:** a COO WORKFORCE request shows availability; APPROVE with nobody ticked returns 422; RECRUIT drafts a requisition.
- [ ] **KPI close:**
  - all 13 values compute in PHP (for 2026-11: headcount 67, planned 69);
  - PUBLISH inserts `chro_tb1` + commentary;
  - only the CEO edits TARGETS.
- [ ] **Weekly report:** 00 → WEEKLY prints cleanly.
- [ ] **Offline preview:** block `api/`. OFFLINE / SAMPLE DATA and the PREVIEW AS switcher appear, every module loads for all 7 preview roles, and writes show `NOT SAVED // OFFLINE PREVIEW`.
