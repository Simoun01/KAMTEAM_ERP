# KAM ERP — CGO Growth Desk (`/erp/cgo/`)

KAM TEAM's growth system: everything from the first lead to a signed, activated contract. It covers:
- clients and contacts, with duplicate detection and portal access requests;
- the deal pipeline: kanban, intake, qualification, forecast, GHL CSV import and an audited lead export;
- proposals: packages P01–P06 and custom lines, COO/CTO scope review, CFO discount approval, a printable proposal and versions;
- contracts: order form, compliance review, signing, CFO activation, handover, renewals and ending;
- the Growth Partnership: partner registration, verification, referral attribution and printable statements;
- the CGO's monthly KPI close.

**Build order:** CTO → CHRO → **CGO** → CFO → COO (+ portal).
- CGO depends on the CTO system for users, permissions, portal accounts (ACCESS_GRANT) and access removal (ACCESS_REVOKE).
- It depends on the CHRO system for position titles, which give the extra permissions shown in §5.
- It hands work to CFO (DISCOUNT, CONTRACT_REVIEW, ACTIVATION), COO (SCOPE, delivery) and CTO (SCOPE).

> **Policy 47: no false claims.** Every proposal and contract carries the line **"KAM TEAM does not guarantee search rankings, AI citations, leads, sales or revenue."**
> - The server rejects proposal and contract text that promises results ("guaranteed #1", "100% more leads", "double your revenue" and so on).
> - The CGO desk never states a commission amount: the CFO system calculates and approves every commission.

> **Custom package (schema v1.6).** Run `erp/sql/migrations/2026-12-14_custom_package.sql` once (Supabase: `erp/sql/postgres/04_custom_package.sql`). In NEW LEAD, INTAKE, NEW PROPOSAL or ADD PACKAGE pick **CUSTOM**, the last package, and type the name, setup price, monthly price and what is included for that client. A setup price and its inclusions are required on the proposal; an empty monthly price means no monthly fee. There is no list price to compare, so the CFO check shows "custom package" instead. A new version keeps the client's own price. COO leads it under BIZSYS, and its first tasks are the setup inclusions. Code: `erp/shared/custom_package.php`, `clean_custom()` and `save_custom()` in `erp/cgo/api/_cgo.php`. If each system has its own database user, CHRO also needs SELECT on `cgo_contracts_tb1` and `cgo_prolines_tb1`.

> **Growth Partner Program (schema v1.3).** Run `erp/sql/migrations/2026-12-11_growth_partner_program.sql` once on a v1.2 database (back it up first), or import the v1.3 full schema on a new one. The partner portal, its rules and its grants are in `erp/partner/README.md`. In this desk:
> - **05 Partners** shows each partner's TIER, TERM (active / grace / terminated), EXPIRES, ID (KYC) and PORTAL columns. A TERM filter and counts sit above the list.
> - The partner drawer has the tabs **TERM · PLAN** (ledger), **ID CHECK** (APPROVE / REJECT, needs `cgo.partners.verify`, never your own login) and **PAYOUTS** (read-only).
> - **Most partners now apply online** and are approved by the CTO or IT staff, which verifies, activates and approves the ID in one step. Their records appear here as Active partners. While an application is waiting, VERIFY →, the ID decision and the portal request answer 409 and point to the CTO.
> - **Main account and tree.** `erp/sql/migrations/2026-12-12_partner_main_account.sql` creates **KAM-PTR-000**, KAM TEAM's internal main account at the top of the tree (always Active, Unlimited, no login, never earns; EDIT, status and portal answer 409; it cannot be a deal's partner). Growth Partners and Agency PTRs sit directly under it; a Co-Growth Partner sits under any Verified or Active partner (never in its own downline). **MAIN ACCOUNT TREE →** on the page and **VIEW TREE →** in a partner record show the tree (TOP, L1, L2 …).
> - **Client referral code (v1.4).** NEW LEAD and EDIT have a *Client referral code* field: type the number of an existing client (`102` = CL-0102) for a **new** client. The referring client gets 5% of the first setup deposit as service credit (see the CFO README). One referrer per deal, partner or client. Only the CGO or the partnership team changes it later. GHL import tag: `client:CL-0102`.
> - Activating a partner starts its Basic term (3 months). **REQUEST PARTNER PORTAL ACCESS →** sends an ACCESS_GRANT to the CTO. **SET UNLIMITED (STAFF) →** is CGO only, and only for a partner whose email matches an active staff account.
> - A partner's **REFER** arrives as a `REFERRAL` task for Sales. **NEW CLIENT (GROWTH PARTNER) →** in 02 Pipeline lists the open ones and creates the client, contact and deal from it: the server takes the partner and the referral date from the task and closes it. The task also shows in MY QUEUE of anyone with `cgo.pipeline.qualify` (`QUEUE_COVER` in `shared/common_api.php`). A client's **ASK ABOUT THIS →** in the portal's Services tab arrives as a `SERVICE_INTEREST` task for the Account Manager. Both are closed with DONE.
> - The shared `erp/shared/partner_program.php` also writes partner term fields and `cgo_partner_terms_tb1` from CFO flows (Qualified Client on a paid deposit, Standard plan VERIFY). The CFO grants cover this.

---

## 1. Before you deploy

1. **The CTO and CHRO systems must already be deployed.** That includes `/erp/shared/` and `/erp/auth/`, plus the config file outside the web root (see `erp/cto/README.md` §1).
   - CGO creates no tables. The DBA imports `ERP_num2020_Full_Schema.sql` (v1.2) once, including `vw_contracts1`.
2. **`files_dir` must be outside the web root.** Signed contracts, DPAs, NDAs and partner IDs are served only through the permission-checked `api/file.php`.
3. **Settings (`settings_tb1`, CGO-owned, edited by holders of `cgo.kpi.publish`):**
   - `cgo.stage_probabilities` (JSON, stage → %);
   - `cgo.discount_approval_pct` (default 15: a discount above it needs the CFO);
   - `cgo.attribution_days` (default 90);
   - `cgo.duplicate_months` (default 12);
   - `cgo.package_schedules` (JSON, the setup and monthly items printed for each package).

## 2. Upload

Upload the folder `erp/cgo/` to `public_html/erp/cgo/`:

```
cgo/index.html        the single page
cgo/js/*.js           ES modules (no build step); m_*.js = one module each, offline.js = preview handlers
cgo/api/*.php         endpoints (files starting with _ are blocked by api/.htaccess)
cgo/data/mock.json    offline preview sample data (optional in production; no credentials, no private data)
cgo/sql/seed.sql      sample data for the DBA (never served)
```

Open `https://<host>/erp/cgo/`.
- If PHP cannot be reached, the page switches to **offline preview**:
  - the top bar shows `● CGO // OFFLINE` and `SAMPLE DATA`;
  - a `PREVIEW AS` switcher offers CGO, SALES, SALES · Partnerships, ACCTMGR, CFO and CEO;
  - writes show `NOT SAVED // OFFLINE PREVIEW`.

## 3. Sample data (optional)

`sql/seed.sql` belongs to the shared sample world (today = 2026-12-08). It contains:
- 45 clients and 90 contacts;
- 121 deals and 41 proposals;
- 38 contracts (Draft → Signed / Ended);
- 12 partners and 6 packages.

Import all five system seeds into an empty v1.2 schema (see the CTO README §3).

- **Seed passwords:** every seed user shares the temporary passphrase `kam-sample-ONLY-change-me-2026`, and every user must change it and enrol MFA at first login.
  - **Change every seed password immediately.**
  - Never load the seed on a server that holds real data.
- **Contacts are fictional** (`owner@<company>.example` style). The sample data holds no real people.
- **NRR shows 0.** Net revenue retention compares this month's MRR from clients who were active 12 months earlier. The sample world's first clients signed in 2026, so there is no cohort yet.
  - The NRR target was deliberately left out of the sample targets.
  - The figure becomes meaningful from 2027-12 onwards.
- The `cgo_tb1` history is computed from the same sample data with the same formulas as `api/kpi.php`, so a re-close of 2026-11 gives the same values.
- **Never paste real client data, real employee data or any credential into AI Studio.** Use the mock data only.

## 4. GRANT script (least privilege)

Run this together with the shared grants in the CTO README §4. Map `config.php → db_users['cgo'] = ['erp_cgo', '…']`.

```sql
-- CGO owns the growth tables
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.cgo_clients_tb1   TO 'erp_cgo'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.cgo_contacts_tb1  TO 'erp_cgo'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.cgo_deals_tb1     TO 'erp_cgo'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.cgo_proposals_tb1 TO 'erp_cgo'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.cgo_prolines_tb1  TO 'erp_cgo'@'localhost';  -- lines are zeroed, never deleted
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.cgo_contracts_tb1 TO 'erp_cgo'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.cgo_partners_tb1  TO 'erp_cgo'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.cgo_services_tb1  TO 'erp_cgo'@'localhost';
GRANT SELECT, INSERT         ON ERP_num2020.cgo_tb1           TO 'erp_cgo'@'localhost';
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.settings_tb1      TO 'erp_cgo'@'localhost';  -- cgo.* keys only (enforced in PHP)
-- reads (billing tab, partner statements, delivery tab, KPIs)
GRANT SELECT ON ERP_num2020.vw_contracts1        TO 'erp_cgo'@'localhost';
GRANT SELECT ON ERP_num2020.cfo_invoices_tb1     TO 'erp_cgo'@'localhost';
GRANT SELECT ON ERP_num2020.cfo_payments_tb1     TO 'erp_cgo'@'localhost';
GRANT SELECT ON ERP_num2020.cfo_commissions_tb1  TO 'erp_cgo'@'localhost';
GRANT SELECT ON ERP_num2020.cfo_expenses_tb1     TO 'erp_cgo'@'localhost';
GRANT SELECT ON ERP_num2020.cfo_tb1              TO 'erp_cgo'@'localhost';
GRANT SELECT ON ERP_num2020.coo_projects_tb1     TO 'erp_cgo'@'localhost';
GRANT SELECT ON ERP_num2020.chro_employees_tb1   TO 'erp_cgo'@'localhost';
-- Growth Partner Program (schema v1.3, `erp/sql/migrations/2026-12-11_growth_partner_program.sql`)
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.cgo_partner_terms_tb1 TO 'erp_cgo'@'localhost';  -- term ledger (activation, Unlimited)
GRANT SELECT ON ERP_num2020.cfo_payouts_tb1      TO 'erp_cgo'@'localhost';                    -- partner drawer PAYOUTS tab
GRANT UPDATE (Status1, Reason1) ON ERP_num2020.cfo_commissions_tb1 TO 'erp_cgo'@'localhost';  -- the sweep forfeits a terminated partner's open lines
-- No DELETE anywhere: nothing is hard-deleted.
```

## 5. Permission keys and default roles

| Key | Default roles |
|---|---|
| cgo.clients.view / .manage | CGO, SALES, ACCTMGR, CEO, CFO, COO, PM / CGO, SALES, ACCTMGR |
| cgo.pipeline.view / .manage | CGO, SALES, CEO / CGO, SALES |
| cgo.pipeline.qualify | CGO (+ Sales Manager, Business Development Manager) |
| cgo.pipeline.import | CGO (+ Sales Manager, Business Development Manager) |
| cgo.pipeline.export | CGO only (audited as EXPORT, with a purpose) |
| cgo.proposals.view / .manage | CGO, SALES, ACCTMGR, CEO, CFO, COO, CTO / CGO, SALES |
| cgo.contracts.view / .manage / .sign | CGO, ACCTMGR, CEO, CFO, COO (+ Sales Executive / Coordinator / Manager) / CGO, SALES / CGO |
| cgo.partners.view / .manage / .verify | CGO, CEO, CFO (+ partnership positions) / CGO (+ partnership positions) / CGO |
| cgo.services.manage | CGO, CFO |
| cgo.kpi.view / .publish / .targets | CGO, CEO / CGO / CEO |

**Scope.**
- SALES see only the deals they own, plus those deals' clients, proposals and contracts.
- ACCTMGR see the clients assigned to them.
- CGO, CEO and deputies (holders of `cgo.pipeline.qualify`) see everything. Other roles with view rights read everything (read-only).
- Plain SALES do not see a client's delivery or billing tabs.
- A record outside your scope answers 404, not 403.

**No self-approval:**
- the proposal owner cannot approve their own discount (the CFO does);
- the person who registered a partner cannot verify it (unless they are the CGO);
- a partner can never be credited for its own client record (self-referral).

## 6. Modules

| # | Module | API |
|---|---|---|
| 00 | OVERVIEW: DAILY (new leads, stage moves, follow-ups, closing this week, overdue expected dates, referrals, signed today, awaiting activation) · MY QUEUE · WEEKLY growth report (printable) · MONTHLY accountability and exceptions | `overview.php`, `kpi.php` |
| 01 | CLIENTS: list, duplicate check (name, legal name, email domain), drawer with contacts, deals, proposals, contracts, partner, delivery, billing; REQUEST PORTAL ACCESS → (ACCESS_GRANT to the CTO) | `clients.php` |
| 02 | PIPELINE: forecast strip (month / next / quarter vs target), kanban and list, intake (consents, recommended package), MOVE STAGE → with the guards in §8, GHL CSV import, audited CSV export | `pipeline.php` |
| 03 | PROPOSALS: lines (packages + custom), SUBMIT FOR SCOPE → (COO + CTO), discount approval (CFO), SEND →, ACCEPTED / DECLINED, NEW VERSION →, printable proposal; PACKAGES tab (prices, 50% deposit, price changes need a reason) | `proposals.php`, `services.php` |
| 04 | CONTRACTS: order form, SEND TO COMPLIANCE → (CONTRACT_REVIEW to the CFO), SEND →, MARK SIGNED → (file + DPA for regulated clients) → ACTIVATION to the CFO, handover checklist, billing, files; RENEWALS 90 / 60 / 30 days; END → (Former client + ACCESS_REVOKE) | `contracts.php` |
| 05 | GROWTH PARTNERSHIP: register, VERIFY →, ACTIVATE →, DEACTIVATE → (reason), referrals with rule-by-rule attribution, printable statement (amounts only after CFO approval) | `partners.php` |
| 06 | KPI CLOSE → `cgo_tb1` + commentary; targets are edited by the CEO only | `kpi.php` |

Every record has `RAISE ISSUE →`, and the top bar always shows `REPORT SECURITY INCIDENT →`.

**Lead data rules.**
- Lead lists are never exported to personal email, personal cloud or USB.
- `EXPORT CSV →` needs `cgo.pipeline.export` and a purpose, is audited as `EXPORT`, and leaves out contact names and emails.
- Marketing messages go only to contacts whose intake records marketing consent.

**Money rules.**
- Values are computed in SQL / PHP with DECIMAL, never in JavaScript.
- The discount applies to **setup only**. The deposit is 50% of setup after the discount.
- Contract total = setup after discount + other lines + MRR × term months.
- After **Signed**, values cannot be edited: a change order (new proposal version) is needed.

**Free-text fields** reject anything that looks like a password or key (credentials live only in the CTO vault), and proposal and contract text that makes a guarantee (Policy 47).

## 7. Proposed schema change (for the DBA; nothing is altered by this system)

1. **Discount approval:** the CFO's approval is recognised from the DISCOUNT task title (`DISCOUNT {pct}% …`, Status Approved). If the discount changes later, the proposal returns to review. Proposed:
   - `ALTER TABLE cgo_proposals_tb1 ADD DiscountTSKid1 INT NULL` (FK tasks_tb1).
2. **Marketing consent:** consent is stored in the deal's `Intake1` JSON (`consents.marketing`), not on the contact. Proposed:
   - `ALTER TABLE cgo_contacts_tb1 ADD Consent1 DATETIME NULL, ADD ConsentSrc1 VARCHAR(50) NULL`.
3. **Change orders:** a change after signing is a new proposal version plus a new contract; the link to the earlier contract is only a note. Proposed:
   - `ALTER TABLE cgo_contracts_tb1 ADD ParentCTRid1 INT NULL` (FK cgo_contracts_tb1).
4. **Partner inactivation reason:** kept as a note on the partner record. Proposed:
   - `ALTER TABLE cgo_partners_tb1 ADD Reason1 VARCHAR(255) NULL`.
5. **Package schedules:** the printed setup and monthly items live in the `cgo.package_schedules` setting. Proposed:
   - `ALTER TABLE cgo_services_tb1 ADD Schedule1 JSON NULL`.

## 8. Test checklist (this system's part of the A2 flow)

Sign in with the seed users. In this list, "CGO" means `b.bautista2`; the other users are:

| User | Role / position |
|---|---|
| `t.gonzales20` | SALES · Sales Manager (deputy: qualify + import) |
| `u.soriano21` | SALES · Sales Consultant (own deals only) |
| `x.reyes24` | SALES · Partnership Coordinator |
| `y.villanueva25` | ACCTMGR |
| `d.valdez4` | CFO |
| `c.rivera3` / `f.dizon6` | COO / CTO (scope review) |
| `k.manalese` | CEO (the only one; `a.delacruz1` is disabled) |

- [ ] **Scope:**
  - `u.soriano21` sees only their own deals;
  - opening another owner's deal by id returns 404;
  - `y.villanueva25` sees only their own clients.
- [ ] **New lead:**
  - creating a client with an existing company name or email domain asks for confirmation (duplicate warning);
  - intake text containing `password: …` or an API key is rejected with the vault message.
- [ ] **Stage guards:**
  - moving to Qualified without `cgo.pipeline.qualify` returns 403, and without a recommended package returns 422;
  - skipping from New to Discovery returns 409;
  - Closed Lost needs a lost reason;
  - Closed Won needs an Accepted proposal and a Signed contract (409).
- [ ] **Proposal:**
  - text such as "guaranteed #1 ranking" is rejected (Policy 47);
  - SUBMIT FOR SCOPE → creates SCOPE tasks to the COO and CTO; a regulated client adds a PIA note;
  - a 20% discount also creates DISCOUNT to the CFO (PRO-41 Timberline Builders is waiting on it);
  - a rejection returns the proposal to Draft;
  - SEND → moves the deal to Proposal Sent;
  - ACCEPTED creates a Draft contract and moves the deal to Negotiation.
- [ ] **Money:** on a 20% discount, the discount and deposit come from PHP. Setup 4,500 → discount 900.00 → deposit 1,800.00.
- [ ] **Contract:**
  - SEND TO COMPLIANCE → is refused while order-form gaps remain;
  - SEND → needs the CONTRACT_REVIEW Approved;
  - MARK SIGNED → without a Contract file (or without a DPA for a regulated client such as CL-0101) returns 409;
  - signing sets the deal Closed Won and the client Onboarding, and creates ACTIVATION to the CFO;
  - editing values after Signed returns 409.
- [ ] **Renewals and end:**
  - RENEWALS lists KAM-C-2026-003 (Bluefin, ≤ 30 days);
  - CREATE RENEWAL DEAL → opens a Qualified Renewal deal;
  - END → needs a reason, sets the client Former and creates ACCESS_REVOKE to the CTO for portal users.
- [ ] **Portal:** REQUEST PORTAL ACCESS → on a contact of an Onboarding / Active client creates ACCESS_GRANT to the CTO. A second request while one is open returns 409.
- [ ] **Partners:**
  - a Co-Growth Partner needs a Verified / Active Growth Partner as sponsor;
  - the registrant cannot VERIFY their own partner (only the CGO can);
  - DEACTIVATE → needs a reason;
  - a referral from a partner's own client record shows NOT ATTRIBUTED;
  - statements show amounts only for CFO-approved commissions.
- [ ] **Export / import:**
  - EXPORT CSV → without `cgo.pipeline.export` returns 403;
  - with it, the export needs a purpose and writes an `EXPORT` audit row;
  - GHL import previews first, matches by GHL id and duplicates, and refuses more than 500 rows.
- [ ] **KPI close:**
  - all values compute in PHP from DECIMAL SQL (for 2026-11: net new revenue 71,700 from 5 new clients);
  - PUBLISH inserts `cgo_tb1` + commentary;
  - only the CEO edits TARGETS.
- [ ] **Printing:** 00 → WEEKLY, a proposal (PRINT →) and a partner statement print cleanly. Each print of a proposal or statement is audited as `PRINT`.
- [ ] **Offline preview:** block `api/`. OFFLINE / SAMPLE DATA and the PREVIEW AS switcher appear, every module loads for all 6 preview roles, and writes show `NOT SAVED // OFFLINE PREVIEW`.
