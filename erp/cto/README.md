# KAM ERP — CTO System Control (`/erp/cto/`)

Users and access, the access register and quarterly review, the systems register and credential vault, GHL, client assets and company devices, incidents, vulnerabilities, controls and maintenance, privacy (DPO), policy exceptions, technical scope gates, and the CTO's monthly KPI close.

**Build order:** CTO → CHRO → CGO → CFO → COO (+ portal). CTO is built first because every other system depends on its users, permissions and vault.

---

> **Growth Partner Program (schema v1.3).** Run `erp/sql/migrations/2026-12-11_growth_partner_program.sql` once on a v1.2 database (back it up first), or import the v1.3 full schema on a new one. The partner portal, its rules and its grants are in `erp/partner/README.md`. In this desk:
> - Account type **PARTNER** (the Growth Partner portal only). It is created Active, may hold only `partner.*` keys, has optional MFA (like CLIENT), and needs no IT acknowledgment.
> - **Online partner applications** (`/erp/partner/apply.html`) arrive in **JOINERS / MOVERS / LEAVERS** as `PARTNER APPLICATION`. The CTO **or IT staff** (`cto.partners.approve`) press **VIEW ID →**, then **APPROVE →**: one decision unlocks the Pending PARTNER login, verifies and activates the partner, approves the ID and starts the 3-month Basic term. **REJECT →** needs a reason; the applicant sees it at sign-in. Existing CTO and IT accounts get the key from `erp/sql/migrations/2026-12-12_partner_quick_onboarding.sql`.
> - An ACCESS_GRANT task from CGO for a staff-registered partner (`Ref cgo_partners_tb1:N`) is completed with **LINK PARTNER LOGIN →**. The PARTNER user's email must match the partner's email, and neither side may already be linked.
> - CLIENT and PARTNER accounts are excluded from every staff list, count and security report.

## 1. Before you deploy

1. **The DBA imports `ERP_num2020_Full_Schema.sql` once** (v1.2: 52 tables, 2 views). This system creates no tables.
   - **Local / dev note:** the schema file starts with `CREATE DATABASE ERP_num2020; USE ERP_num2020;`, so it always imports into `ERP_num2020`, even when you meant another database. To load a scratch copy, delete those two lines first, then import into the database you chose (for example `erp_num2020_dev`).
2. **`/erp/shared/` and `/erp/auth/` must already be deployed.** They hold the PHP library, the UI kit and the sign-in page with MFA.
3. **Config lives outside the web root.**
   - Copy `/erp/shared/config.sample.php` to `config.php` one level above `public_html`, for example `/home/<account>/erp_private/config.php`. On XAMPP use `C:\xampp\erp_private\config.php`. Alternatively, point the `ERP_CONFIG` environment variable at the file.
   - Generate `app_key` with `php -r "echo base64_encode(random_bytes(32)), PHP_EOL;"`.
   - The master copy of the key is sealed **offline** with the CTO and the CEO-approved backup admin. It decrypts the vault, the MFA secrets and `chro_private_tb1`, so without it nothing encrypted can be read.
   - Set `files_dir` to a folder **outside** the web root. Uploads are served only through the permission-checked `api/file.php`.
4. **Replace `/erp/shared/data/common-passwords.txt`** with a full list of the 10,000 most common passwords. The shipped file is a short placeholder.
5. **PHP 8.1+** with PDO MySQL and OpenSSL. Sodium is used when present; otherwise AES-256-GCM through OpenSSL.

## 2. Upload

Upload the folder `erp/cto/` to `public_html/erp/cto/`:

```
cto/index.html        the single page
cto/js/*.js           ES modules (no build step)
cto/api/*.php         endpoints (files starting with _ are blocked by api/.htaccess)
cto/data/mock.json    offline preview sample data (optional in production)
cto/sql/seed.sql      sample data for the DBA (never served: /sql/ is blocked)
```

Open `https://<host>/erp/cto/`. If PHP cannot be reached (for example in an AI Studio preview), the page switches to **offline preview**:
- the top bar shows `● CTO // OFFLINE` and `SAMPLE DATA`;
- a `PREVIEW AS` role switcher appears;
- writes are kept in memory only, with the toast `NOT SAVED // OFFLINE PREVIEW`.

## 3. Sample data (optional)

`sql/seed.sql` belongs to one shared, deterministic sample world (today = 2026-12-08).

- **Import order:** the five seeds (`cto`, `chro`, `cgo`, `cfo`, `coo`) can go in any order, but **all five** must be imported, into an **empty** v1.2 schema. They use explicit IDs and `SET FOREIGN_KEY_CHECKS=0`.
- **Seed passwords:** every seed user shares the temporary passphrase `kam-sample-ONLY-change-me-2026` and must change it and enrol MFA at first login.
  - **Change all seed passwords immediately**, and never use the seed on a server that holds real data.
- **The seed holds no credentials:**
  - every `Secret1` is NULL;
  - the encrypted `chro_private_tb1` text fields are NULL;
  - `data/mock.json` never contains a password hash or a secret.
  - Optionally, run `php erp/tools/seed-secrets.php --i-understand-this-is-sample-data` (CLI only, sample databases only) to encrypt clearly fake test secrets with *your* `app_key`.
- **Regenerating:** `node erp/tools/seed/generate.mjs` rebuilds every `sql/seed.sql` and `data/mock.json` from one model.
- **Never paste real client data, real employee data or any credential into AI Studio.** Use the mock data only.

## 4. GRANT script (one MySQL user per system, least privilege)

Run this as the DBA, choosing strong passwords. Then map each user in `config.php` → `db_users` (`'cto' => ['erp_cto', '…']`, and so on).

```sql
-- shared tables every system uses
CREATE USER 'erp_cto'@'localhost'  IDENTIFIED BY '…';
CREATE USER 'erp_chro'@'localhost' IDENTIFIED BY '…';
CREATE USER 'erp_cgo'@'localhost'  IDENTIFIED BY '…';
CREATE USER 'erp_cfo'@'localhost'  IDENTIFIED BY '…';
CREATE USER 'erp_coo'@'localhost'  IDENTIFIED BY '…';
CREATE USER 'erp_auth'@'localhost' IDENTIFIED BY '…';   -- sign-in, portal, CEO
CREATE USER 'erp_partner'@'localhost' IDENTIFIED BY '…'; -- Growth Partner portal (its own grants: erp/partner/README.md §4)
-- (repeat for each user u in erp_cto, erp_chro, erp_cgo, erp_cfo, erp_coo, erp_auth, erp_partner)
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.tasks_tb1    TO u@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.notes_tb1    TO u@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.files_tb1    TO u@'localhost';
GRANT SELECT, INSERT         ON ERP_num2020.audit_tb1    TO u@'localhost';
GRANT SELECT                 ON ERP_num2020.settings_tb1 TO u@'localhost';
GRANT SELECT                 ON ERP_num2020.users_tb1    TO u@'localhost';
GRANT SELECT                 ON ERP_num2020.targets_tb1  TO u@'localhost';
GRANT SELECT, INSERT         ON ERP_num2020.commentary_tb1 TO u@'localhost';
GRANT SELECT (Code1, Kind1, Severity1, Type1, Status1, Contained1, Resolved1) ON ERP_num2020.cto_security_tb1 TO u@'localhost';  -- SECURITY REPORTS stream (status only; never notes or evidence)

-- CTO: owns users, access, systems, GHL, assets, security; reads the others it needs (B5)
GRANT SELECT, INSERT, UPDATE         ON ERP_num2020.users_tb1        TO 'erp_cto'@'localhost';
GRANT SELECT, INSERT, UPDATE         ON ERP_num2020.settings_tb1     TO 'erp_cto'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE ON ERP_num2020.cto_access_tb1   TO 'erp_cto'@'localhost'; -- DELETE: DPO retention disposal only
GRANT SELECT, INSERT, UPDATE         ON ERP_num2020.cto_systems_tb1  TO 'erp_cto'@'localhost';
GRANT SELECT, INSERT, UPDATE         ON ERP_num2020.cto_ghl_tb1      TO 'erp_cto'@'localhost';
GRANT SELECT, INSERT, UPDATE         ON ERP_num2020.cto_assets_tb1   TO 'erp_cto'@'localhost';
GRANT SELECT, INSERT, UPDATE         ON ERP_num2020.cto_security_tb1 TO 'erp_cto'@'localhost';
GRANT SELECT, INSERT                 ON ERP_num2020.cto_tb1          TO 'erp_cto'@'localhost';
GRANT DELETE                         ON ERP_num2020.audit_tb1        TO 'erp_cto'@'localhost'; -- DPO 3-year security-log disposal only
GRANT SELECT, UPDATE ON ERP_num2020.cgo_contacts_tb1    TO 'erp_cto'@'localhost';           -- anonymize leads (disposal) + LINK CLIENT LOGIN
GRANT SELECT, UPDATE ON ERP_num2020.chro_candidates_tb1 TO 'erp_cto'@'localhost';           -- anonymize applicants (disposal)
GRANT SELECT ON ERP_num2020.cgo_clients_tb1      TO 'erp_cto'@'localhost';
GRANT SELECT ON ERP_num2020.cgo_deals_tb1        TO 'erp_cto'@'localhost';
GRANT SELECT ON ERP_num2020.cgo_proposals_tb1    TO 'erp_cto'@'localhost';
GRANT SELECT ON ERP_num2020.cgo_prolines_tb1     TO 'erp_cto'@'localhost';
GRANT SELECT ON ERP_num2020.cgo_contracts_tb1    TO 'erp_cto'@'localhost';
GRANT SELECT ON ERP_num2020.cfo_commissions_tb1  TO 'erp_cto'@'localhost';
GRANT SELECT ON ERP_num2020.vw_contracts1        TO 'erp_cto'@'localhost';
GRANT SELECT ON ERP_num2020.chro_employees_tb1   TO 'erp_cto'@'localhost';
GRANT SELECT ON ERP_num2020.coo_projects_tb1     TO 'erp_cto'@'localhost';
GRANT SELECT ON ERP_num2020.coo_deliverables_tb1 TO 'erp_cto'@'localhost';
GRANT SELECT ON ERP_num2020.coo_defects_tb1      TO 'erp_cto'@'localhost';
GRANT SELECT ON ERP_num2020.coo_allocations_tb1  TO 'erp_cto'@'localhost';
GRANT SELECT ON ERP_num2020.cfo_expenses_tb1     TO 'erp_cto'@'localhost';
GRANT SELECT ON ERP_num2020.cfo_budget_tb1       TO 'erp_cto'@'localhost';
-- Growth Partner Program (schema v1.3, `erp/sql/migrations/2026-12-11_growth_partner_program.sql`): LINK PARTNER LOGIN on an ACCESS_GRANT task
GRANT SELECT, UPDATE (PortalUid1, Status1, Verified1, Kyc1, KycUid1, KycDate1, Tier1, Activated1, Expires1) ON ERP_num2020.cgo_partners_tb1 TO 'erp_cto'@'localhost';  -- + APPROVE an online application
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.cgo_partner_terms_tb1 TO 'erp_cto'@'localhost';  -- approval starts the Basic term (ledger row)
-- erp_auth needs UPDATE on users_tb1 (failed logins, lock, MFA, password change) and SELECT on cto_access_tb1.
-- The other systems' READMEs list their own grants. No user gets DROP, ALTER, CREATE or GRANT OPTION.
```

## 5. Permission keys (B6) and default roles

| Key | Default roles |
|---|---|
| cto.users.view / .manage | CTO, IT (view) / CTO (+ CEO-approved backup admin) |
| cto.access.view / .manage | CTO, IT, CEO (view) / CTO, IT |
| cto.review.respond | CEO, CGO, COO, CFO, CHRO, CTO, DIVMGR (own team only) |
| cto.audit.view | CTO, CEO |
| cto.scope.review | CTO, DIVMGR (technology divisions), STAFF (Systems Architect) |
| cto.systems.view / .manage / .request | every staff role / CTO, IT / every staff role |
| cto.ghl.view / .manage | CTO, IT, PM, ACCTMGR, CEO / CTO, IT, STAFF (GHL Specialist) |
| cto.assets.view / .manage | CTO, IT, PM, ACCTMGR, CEO / CTO, IT |
| cto.vault.reveal / .manage | CTO, IT, allocated project staff (client secrets only) / CTO, IT |
| cto.security.view / .manage | CTO, IT, CEO, COO / CTO, IT (Cybersecurity Specialist) |
| cto.privacy.manage | CTO (as DPO) or the appointed DPO |
| cto.exceptions.request / .approve | every staff role / CTO (Low/Medium); CEO via CEO_APPROVAL (High) |
| cto.maintenance.manage | CTO, IT |
| cto.kpi.view / .publish / .targets | CTO, CEO / CTO / CEO |

`erp/shared/perms.php` holds the full `PERM_CATALOG` (every system's keys), `ROLE_DEFAULTS`, `POSITION_PRESETS` and the separation-of-duties pairs. A user's `Upermission1` is set to ROLE_DEFAULTS[role] + POSITION_PRESETS[position] when the user is created or their role changes. The permission editor in 01 blocks any SoD pair unless an Approved policy exception exists with `Ref1 = users_tb1:<id>`.

**Client portal logins.** On an ACCESS_GRANT task about a client contact, CREATE + LINK LOGIN (`client_login`) makes the CLIENT user from the contact and sets `cgo_contacts_tb1.PortalUid1`; LINK AN EXISTING LOGIN does the same for a login that already exists (same email). START CLIENT in COO 01 calls `client_login` too. The portal finds the client by that link.

**One-person mode.** `cgo.oneperson` (position preset *One-Person Team*, rules in `erp/shared/one_person.php`) lets the holder decide their own SCOPE, DISCOUNT, CONTRACT_REVIEW and ACTIVATION tasks, approve their own client invoices, record payments on them, and make a signed client's portal login. Audit rows carry `samePerson: true`. It lifts three SoD pairs (4th value `true` in `SOD_PAIRS`); payroll and commission pairs stay, and QA of one's own work is still refused per record. Nobody can switch it on for their own account. `erp/sql/migrations/2026-12-13_one_person_team.sql` adds four such accounts (temporary passwords are not in the file; they must be changed at first sign-in).

**Own account.** The CTO can edit the permissions on their own account (01 → open own name → EDIT MY ACCESS). A reason is required, the audit row carries `ownAccount: true`, `cto.users.view` and `cto.users.manage` cannot be removed, and the SoD block still applies. An exception about your own account must be decided by someone else. Role, status, password reset and MFA reset on your own account still need another admin, and every other role (IT included) is refused on its own account.

## 6. Modules

| # | Module | API |
|---|---|---|
| 00 | OVERVIEW: daily security pulse, printable weekly CTO security report, monthly four reports and exceptions | `overview.php`, `kpi.php` |
| 01 | USERS & ACCESS: users, permissions with SoD, MFA reset, log out everywhere, joiner/mover/leaver SLAs, revoke checklist | `users.php` |
| 02 | ACCESS REGISTER: standard roles, auto-expiry, quarterly review, privileged accounts, client sign-off | `access.php` |
| 03 | SYSTEMS REGISTER: approved software & AI, tool requests, personal-data record, critical systems (key-person rule), service keys, vault, DECLARE DISASTER | `systems.php` |
| 04 | GHL: KAM agency account and its open build items, monthly export, client sub-accounts with the QA §08 checklist | `ghl.php` |
| 05 | ASSETS & DEVICES: client assets, renewals, AI restriction, device checklist, REPORT LOST, 30-day client wipe | `assets.php` |
| 06 | INCIDENTS: intake, S1–S4 timers, phases, timeline, evidence, client notice, NPC 72 h, post-incident review | `security.php` |
| 07 | VULNERABILITIES, CONTROLS & MAINTENANCE: calendar, client P05/P06 maintenance, restore order | `security.php` |
| 08 | PRIVACY (DPO): DSRs, PIAs, retention schedule, disposal (propose → approve → run), legal hold | `privacy.php` |
| 09 | POLICY EXCEPTIONS: CTO decides Low/Medium; High goes to the CEO | `security.php` |
| 10 | TECHNICAL SCOPE & EXCEPTIONS: SCOPE and QA_EXCEPTION tasks | `scope.php` |
| 11 | KPI CLOSE → `cto_tb1` + `commentary_tb1`; targets editable by the CEO only | `kpi.php` |

Every record has `RAISE ISSUE →` (L1–L5 ladder) plus notes, files, history and tasks. The top bar always shows `REPORT SECURITY INCIDENT →`.

**KPI availability pre-fill:** only S1/S2 outage incidents count as downtime. S3/S4 outages are "degraded" and do not count. The CTO can overwrite the value before publishing.

## 7. Proposed schema change (for the DBA; nothing is altered by this system)

Written in the schema's pattern rules (`<Name>1` columns, `_tb1` tables, InnoDB, utf8mb4):

1. **`cto_security_tb1.Type1 VARCHAR(20)` is too short** for readable retention rule keys (`unsuccessful_applications` is 25 characters). The ERP stores short codes instead (`leads`, `applications`, `reports`, `contracts`, `access`, `commissions`, `security_logs`, `hr_finance`). Proposed: `ALTER TABLE cto_security_tb1 MODIFY Type1 VARCHAR(40) NULL;`. For the same reason, the maintenance activity is called "Vault Key Recovery" rather than "Vault Key Recovery Test".
2. **Disposal "proposal" status:** the schema lists no `Proposed` status for `Kind1 = 'Disposal'`, so a proposal is stored as `Status1 = 'Requested'` (→ Approved / Rejected → Done). Proposed: document `Requested` as the proposal state in the schema comment.
3. **Per-client legal hold:** there is no column for it, so the ERP uses `settings_tb1` key `privacy.legal_hold.clients` (a JSON list of CLIid1) next to `privacy.legal_hold`. Proposed: `ALTER TABLE cgo_clients_tb1 ADD LegalHold1 TINYINT(1) NOT NULL DEFAULT 0;`.
4. **Incident ↔ several systems:** affected systems beyond one `Ref1` are kept in `Notes1`. Proposed link table: `cto_incsys_tb1 (ISYid1 PK, SECid1 FK, SYSid1 FK, Uid1, ISYdate1)`.

**The ERP's DB connection runs in strict SQL mode** (`STRICT_ALL_TABLES`). A value longer than its column is an error, never silently truncated.

## 8. Test checklist (this system's part of the A2 flow)

Sign in as each role (seed users) and check:

- [ ] **Login & MFA:** the first login forces a new password (≥ 14 characters, not common) and authenticator enrolment. SMS is never offered.
- [ ] **Scope (CGO → COO + CTO):**
  - a CGO proposal's `SCOPE` task appears in 10 // SCOPE;
  - a regulated client without a PIA shows the red banner;
  - APPROVE needs a note;
  - the person who raised the task cannot decide it;
  - a second decision returns 409.
- [ ] **P05/P06 tech gate:** the COO tech-gate SCOPE task and a technical `QA_EXCEPTION` can be decided from 10.
- [ ] **Joiner (CHRO → CTO):**
  - 01 → JOINERS shows the ACCESS_GRANT with its SLA;
  - ACTIVATE is **blocked** for the Frontend Developer (no IT Acknowledgment) and works once the file is uploaded;
  - MARK DONE needs a note, and the person who raised the task cannot close it.
- [ ] **Least privilege:**
  - GRANT ACCESS above the division's standard level demands a reason;
  - extra access demands an end date;
  - expired rows auto-revoke on the next register load.
- [ ] **SoD:** giving one user `cfo.billing.manage` + `cfo.billing.approve` is refused until a policy exception with `Ref1 users_tb1:<id>` is Approved.
- [ ] **Leaver:**
  - the open ACCESS_REVOKE (Video Editor) shows the checklist;
  - MARK DONE returns 409 until the ERP user is disabled, rows are revoked, devices are wiped, secrets are rotated and files are moved.
- [ ] **Vault:**
  - lists never contain `Secret1`;
  - REVEAL needs a fresh TOTP code and is audited;
  - the secret hides after 30 seconds;
  - staff outside a client's assigned team get 403 and a `REVEAL_DENIED` audit row;
  - typing `password: …` in any note is rejected with the vault message.
- [ ] **Tool request:**
  - staff can REQUEST NEW TOOL;
  - APPROVED is refused without a passing SECURITY CHECK and, for a paid tool, an Approved `TOOL_COST` task from the CFO.
- [ ] **Key-person rule:** KAM GHL (Tier 1, no backup person) is Red in 03 and in 04.
- [ ] **Security report:**
  - REPORT SECURITY INCIDENT → (any system) creates a SECURITY task straight to the CTO;
  - it shows `CALL OR MESSAGE THE CTO NOW // DO NOT INVESTIGATE OR DELETE ANYTHING`;
  - OPEN INCIDENT closes the task and starts the timers.
- [ ] **S1 breach (INC-2026-001):**
  - the NPC 72-hour countdown is shown;
  - the client notice is due in 24 h and creates CEO_APPROVAL;
  - CLOSED is refused while personal data is "Unknown", without a review, without an NPC decision, or with the client notice still open;
  - statuses only move forward.
- [ ] **Failed backup:** logging a failed Backup Check or Restore Test opens an S3 incident automatically.
- [ ] **Lost device:** REPORT LOST marks the device Lost, opens an S2 incident and logs the holder out everywhere.
- [ ] **Exceptions:**
  - a High exception cannot be approved by the CTO without an Approved CEO_APPROVAL;
  - nobody approves their own exception;
  - expired exceptions show Red.
- [ ] **Disposal:**
  - DSP-2026-002 (applications older than 1 year) can't be approved by its proposer;
  - the CEO approves, then RUN anonymizes 4 candidates and logs it;
  - with `privacy.legal_hold = 1`, propose and run are both refused.
- [ ] **DSR:** a new request is due in 15 working days (2 if it is a client's customer data), and ANSWERED is refused before VERIFIED.
- [ ] **KPI close:**
  - AUTO values are recomputed by PHP on publish;
  - PUBLISH TO CEO inserts a new `cto_tb1` row + commentary;
  - only the CEO sees and edits TARGETS;
  - the CEO dashboard shows the latest row.
- [ ] **Weekly report:** 00 → WEEKLY prints cleanly.
- [ ] **Offline preview:** block `api/` (or open the page from a static host). The OFFLINE / SAMPLE DATA flags and the PREVIEW AS switcher appear, and writes show `NOT SAVED // OFFLINE PREVIEW`.
