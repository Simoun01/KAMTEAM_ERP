-- ============================================================================
-- Database: ERP_num2020 (MariaDB 10.6+ / MySQL 8.0+ Compatible)
-- Description: KAM Team ERP - Master Schema (single source of truth)
--              v1.1 - aligned with KAM TEAM Organizational Structure, Work
--              Delegation Framework, Business Process Architecture, QA Reviewer
--              Manual, SOP-OPS-001 v1.1, Client Onboarding SOP and Contract Pack,
--              Corporate Policies and Employee Manual
--              v1.2 - aligned with IT policies KT-IT-001 to KT-IT-006 (security, acceptable
--              use & approved software/AI, access control, privacy & retention, incident
--              response, backup/DR/continuity). No external password manager: credentials live in
--              the ERP credential vault (encrypted Secret1 columns, MFA + audited reveal).
--              v1.3 - Growth Partner Program (Manual v1.7): partner term / time limit,
--              Standard plan payments, KYC, payout withdrawals, PARTNER role + Partner portal,
--              service package inclusions (client portal SERVICES tab).
--              Migration from v1.2: sql/migrations/2026-12-11_growth_partner_program.sql
--              Then (no table changes): 2026-12-12_partner_quick_onboarding.sql (permission)
--              and 2026-12-12_partner_main_account.sql (KAM-PTR-000, the top of the partner tree).
--              v1.4 - Client referral code: RefCLIid1 on deals and commissions.
--              Migration: sql/migrations/2026-12-12_client_referral.sql
--              v1.6 - Custom package: PkgName1 and Includes1 on proposal lines.
--              Migration (also adds the CUSTOM catalog entry): sql/migrations/2026-12-14_custom_package.sql
--              Users + 5 Chief Pillars -> 1 CEO Funnel + 5 Pillar Systems
-- ============================================================================
--
-- PATTERN RULES (every new table or edit MUST follow these)
--   1. Table name ........ <system>_<thing>_tb1   (shared tables: <thing>_tb1)
--   2. Primary key ....... <CODE>id1  INT NOT NULL AUTO_INCREMENT PRIMARY KEY
--   3. Owner column ...... `Uid1` INT NOT NULL -> users_tb1 (who created the row)
--   4. Timestamp ......... <CODE>date1 DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
--                          (always the last column)
--   5. Columns ........... PascalCase + 1 (e.g. `NetNewRev1`)
--   6. Foreign key column  same name as the PK it points to (e.g. `CLIid1`)
--      Other user links .. <Role>Uid1 (e.g. `PmUid1`, `AssignUid1`)
--   7. Constraint names .. fk_<code>_<column>, ix_<code>_<column>, uq_<code>_<column>
--   8. Types ............. money DECIMAL(18, 2) · percent DECIMAL(5, 2)
--                          yes/no TINYINT(1) · status VARCHAR(20) · Period1 VARCHAR(20) 'YYYY-MM'
--   9. Engine ............ ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
--  10. No hard deletes ... change Status1; every change is written to audit_tb1.
--                          ONLY exception: the DPO retention disposal (KT-IT-004 sec 4),
--                          approved and logged in cto_security_tb1 (Kind1 = 'Disposal')
--  13. Credential vault .. passwords / API keys of other systems live ONLY in the encrypted
--                          Secret1 columns of cto_assets_tb1 and cto_systems_tb1 (libsodium,
--                          key outside the web root). Revealed only with MFA; every reveal is
--                          audited. Nowhere else: no notes, files, tasks or chats.
--  14. Classification .... Restricted / Confidential / Internal / Public (KT-IT-004 sec 3)
--  11. No duplicate data . a fact lives in ONE table; others point to it by id
--  12. Cross-system links  Ref1 = '<table>:<id>' (e.g. 'coo_deliverables_tb1:12')
--                          or 'period:<YYYY-MM>' for period-level work (e.g. payroll)
--
-- OWNERSHIP: each system writes only its own tables (its prefix + its pillar
-- KPI table). Shared tables: tasks_tb1, files_tb1, notes_tb1, audit_tb1 (any
-- system may insert; a task is updated only by its ToSys1 system).
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `ERP_num2020`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `ERP_num2020`;

-- ============================================================================
-- 1. Users Table (users_tb1) - Primary Table  [owner: CTO]
--    Utype1    : CEO, CGO, COO, CFO, CHRO, CTO, ACCTMGR, SALES, PM, DIVMGR,
--                STAFF, QA, QAENG, FIN, HR, IT, CLIENT, PARTNER
--                (CLIENT = client portal only; PARTNER = Partner portal only, v1.3)
--                (job positions such as 'Billing Officer' live in chro_employees_tb1.Title1;
--                 they add permission keys on top of the role - see CTO POSITION_PRESETS)
--    Ustats1   : Pending (no login yet), Active, Suspended, Disabled
--    Upermission1 : JSON array of permission keys, e.g. ["coo.qa.review"]
--    Upass1       : password HASH only (password_hash). KT-IT-003 sec 2: at least 14
--                   characters (passphrases welcome), no forced expiry, change at once if exposed.
--    Umfa1        : MFA required for every staff account (KT-IT-003); optional for CLIENT
-- ============================================================================
CREATE TABLE IF NOT EXISTS `users_tb1` (
    `Uid1`         INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uname1`       VARCHAR(50)  NOT NULL UNIQUE,
    `Upass1`       VARCHAR(255) NOT NULL,
    `Unamefull1`   VARCHAR(150) NOT NULL,
    `Utype1`       VARCHAR(50)  NOT NULL,
    `Ustats1`      VARCHAR(20)  NOT NULL DEFAULT 'Active',
    `Uemail1`      VARCHAR(100) NULL,
    `Ulocation1`   VARCHAR(100) NULL,
    `Upermission1` TEXT         NULL,
    `Umfa1`        VARCHAR(255) NULL,                    -- encrypted TOTP secret; NULL = off
    `Ufails1`      INT          NOT NULL DEFAULT 0,      -- failed logins in a row
    `Ulock1`       DATETIME     NULL,                    -- locked until
    `Umust1`       TINYINT(1)   NOT NULL DEFAULT 1,      -- must change password (temporary / exposed)
    `Usess1`       INT          NOT NULL DEFAULT 0,      -- session version; +1 = log out everywhere
    `Ulast1`       DATETIME     NULL,                    -- last login
    `Udate1`       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- UPGRADE ONLY: if ERP_num2020 already exists from the earlier
-- ERP_num2020_CEO_Dashboard.sql, run these 7 statements ONCE, then run this file.
-- (A fresh install does not need them.)
-- ALTER TABLE `users_tb1`
--   ADD COLUMN `Umfa1`   VARCHAR(255) NULL                 AFTER `Upermission1`,
--   ADD COLUMN `Ufails1` INT          NOT NULL DEFAULT 0   AFTER `Umfa1`,
--   ADD COLUMN `Ulock1`  DATETIME     NULL                 AFTER `Ufails1`,
--   ADD COLUMN `Umust1`  TINYINT(1)   NOT NULL DEFAULT 1   AFTER `Ulock1`,
--   ADD COLUMN `Usess1`  INT          NOT NULL DEFAULT 0   AFTER `Umust1`,
--   ADD COLUMN `Ulast1`  DATETIME     NULL                 AFTER `Usess1`;
-- ALTER TABLE `cgo_tb1`  ADD KEY `ix_cgo_period`  (`Period1`);
-- ALTER TABLE `coo_tb1`  ADD KEY `ix_coo_period`  (`Period1`);
-- ALTER TABLE `cfo_tb1`  ADD KEY `ix_cfo_period`  (`Period1`);
-- ALTER TABLE `chro_tb1` ADD KEY `ix_chro_period` (`Period1`);
-- ALTER TABLE `cto_tb1`  ADD KEY `ix_cto_period` (`Period1`);
-- ALTER TABLE `chro_tb1` ADD COLUMN `AttendancePct1` DECIMAL(5, 2) NOT NULL DEFAULT 0.00 AFTER `SuccessionCovPct1`;

-- ============================================================================
-- PILLAR 1: CGO (Chief Growth Officer) -> cgo_tb1   [KPI rows for CEO]
-- ============================================================================
CREATE TABLE IF NOT EXISTS `cgo_tb1` (
    `CGOid1`            INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`              INT NOT NULL,
    `Period1`           VARCHAR(20)    NOT NULL,
    `NetNewRev1`        DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `PipelineRatio1`    DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `WinRatePct1`       DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `AvgDealCycleDays1` INT            NOT NULL DEFAULT 0,
    `CAC1`              DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `LtvCacRatio1`      DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `CacPaybackMonths1` INT            NOT NULL DEFAULT 0,
    `NRRPct1`           DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `GrossChurnPct1`    DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `ExpansionRev1`     DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `TopSegment1`       VARCHAR(100)   NULL,
    `InboundPct1`       DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `OutboundPct1`      DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `CGOdate1`          DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_cgo_period` (`Period1`),
    CONSTRAINT `fk_cgo_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- PILLAR 2: COO (Chief Operating Officer) -> coo_tb1   [KPI rows for CEO]
-- ============================================================================
CREATE TABLE IF NOT EXISTS `coo_tb1` (
    `COOid1`            INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`              INT NOT NULL,
    `Period1`           VARCHAR(20)    NOT NULL,
    `OTDPct1`           DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `OrderCycleDays1`   DECIMAL(6, 2)  NOT NULL DEFAULT 0.00,
    `BacklogAgingDays1` INT            NOT NULL DEFAULT 0,
    `UtilizationPct1`   DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `OutputPerEmp1`     DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `CapacityVsDemand1` DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `DefectRatePct1`    DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `TicketVolume1`     INT            NOT NULL DEFAULT 0,
    `FCRPct1`           DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `CSATScore1`        DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `InventoryTurn1`    DECIMAL(6, 2)  NOT NULL DEFAULT 0.00,
    `LeadTimeVarDays1`  DECIMAL(6, 2)  NOT NULL DEFAULT 0.00,
    `VendorRiskAlerts1` INT            NOT NULL DEFAULT 0,
    `COOdate1`          DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_coo_period` (`Period1`),
    CONSTRAINT `fk_coo_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- PILLAR 3: CFO (Chief Financial Officer) -> cfo_tb1   [KPI rows for CEO]
-- ============================================================================
CREATE TABLE IF NOT EXISTS `cfo_tb1` (
    `CFOid1`            INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`              INT NOT NULL,
    `Period1`           VARCHAR(20)    NOT NULL,
    `CashOnHand1`       DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `MonthlyNetBurn1`   DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `RunwayMonths1`     DECIMAL(5, 1)  NOT NULL DEFAULT 0.0,
    `FreeCashFlow1`     DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `GrossMarginPct1`   DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `OpMarginPct1`      DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `EBITDA1`           DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `BudgetVarPct1`     DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `ARAgingTotal1`     DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `DSODays1`          INT            NOT NULL DEFAULT 0,
    `APScheduleTotal1`  DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `ForecastBest1`     DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `ForecastBase1`     DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `ForecastWorst1`    DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `CFOdate1`          DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_cfo_period` (`Period1`),
    CONSTRAINT `fk_cfo_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- PILLAR 4: CHRO (Chief Human Resources Officer) -> chro_tb1   [KPI rows for CEO]
-- ============================================================================
CREATE TABLE IF NOT EXISTS `chro_tb1` (
    `CHROid1`            INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`               INT NOT NULL,
    `Period1`            VARCHAR(20)    NOT NULL,
    `ActualHeadcount1`   INT            NOT NULL DEFAULT 0,
    `PlannedHeadcount1`  INT            NOT NULL DEFAULT 0,
    `TimeToFillDays1`    INT            NOT NULL DEFAULT 0,
    `OfferAcceptPct1`    DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `RegretTurnoverPct1` DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `Attrition90DayPct1` DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `DeptTurnoverPct1`   DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `RevPerEmployee1`    DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `PayrollToRevPct1`   DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `OvertimeAlertCnt1`  INT            NOT NULL DEFAULT 0,
    `ENPSScore1`         INT            NOT NULL DEFAULT 0,
    `SuccessionCovPct1`  DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `AttendancePct1`     DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,   -- v1.1: CHRO reports attendance
    `CHROdate1`          DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_chro_period` (`Period1`),
    CONSTRAINT `fk_chro_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- PILLAR 5: CTO (Chief Technology Officer) -> cto_tb1   [KPI rows for CEO]
-- ============================================================================
CREATE TABLE IF NOT EXISTS `cto_tb1` (
    `CTOid1`             INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`               INT NOT NULL,
    `Period1`            VARCHAR(20)    NOT NULL,
    `AvailabilityPct1`   DECIMAL(6, 3)  NOT NULL DEFAULT 99.900,
    `CriticalIncidents1` INT            NOT NULL DEFAULT 0,
    `MTTRMinutes1`       INT            NOT NULL DEFAULT 0,
    `SprintVelocity1`    INT            NOT NULL DEFAULT 0,
    `OnTimeFeaturePct1`  DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `TechDebtRatioPct1`  DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `OpenCritVulns1`     INT            NOT NULL DEFAULT 0,
    `AuditPassPct1`      DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `ComplianceStats1`   VARCHAR(50)    NOT NULL DEFAULT 'Compliant',
    `CloudSpend1`        DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `CloudBudgetVarPct1` DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `CostPerUser1`       DECIMAL(10, 4) NOT NULL DEFAULT 0.0000,
    `AIComputeSpend1`    DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `CTOdate1`           DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_cto_period` (`Period1`),
    CONSTRAINT `fk_cto_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ############################################################################
-- SHARED PLATFORM TABLES  [owner: CTO]
-- ############################################################################

-- ----------------------------------------------------------------------------
-- targets_tb1 - CEO targets per KPI per period (edited by CEO only)
--   Pillar1 : cgo, coo, cfo, chro, cto      Metric1 : KPI column, e.g. 'NetNewRev1'
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `targets_tb1` (
    `TGTid1`    INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`      INT NOT NULL,
    `Period1`   VARCHAR(20)    NOT NULL,
    `Pillar1`   VARCHAR(10)    NOT NULL,
    `Metric1`   VARCHAR(50)    NOT NULL,
    `Target1`   DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `TGTdate1`  DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_tgt_metric` (`Period1`, `Pillar1`, `Metric1`),
    CONSTRAINT `fk_tgt_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- commentary_tb1 - the 2-sentence note each chief publishes with their KPIs
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `commentary_tb1` (
    `CMTid1`    INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`      INT NOT NULL,
    `Period1`   VARCHAR(20)  NOT NULL,
    `Pillar1`   VARCHAR(10)  NOT NULL,
    `Why1`      VARCHAR(400) NOT NULL,                   -- why the numbers moved
    `Action1`   VARCHAR(400) NOT NULL,                   -- what we are doing about it
    `CMTdate1`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_cmt_period` (`Period1`, `Pillar1`),
    CONSTRAINT `fk_cmt_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- settings_tb1 - every adjustable rule in one place (no settings tables per system)
--   examples: 'cgo.discount_approval_pct' = '15'   'cfo.locked_through' = '2026-10'
--             'cfo.staff_commission_pct' = '5'      'coo.sla_urgent_hours' = '1'
--             'cfo.forecast' = '{"Best":{...},"Base":{...},"Worst":{...}}'
--             'chro.checklist.onboard' = '[{"title":"...","role":"IT"}]'
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `settings_tb1` (
    `SETid1`    INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`      INT NOT NULL,
    `Key1`      VARCHAR(100) NOT NULL,
    `Value1`    TEXT         NULL,
    `SETdate1`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_set_key` (`Key1`),
    CONSTRAINT `fk_set_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- audit_tb1 - append-only log of every change and every login (no update/delete)
--   Uid1 is NULL only for failed logins with an unknown username
--   Action1 : CREATE, UPDATE, STATUS, APPROVE, REJECT, VOID, PUBLISH, REVEAL,
--             LOGIN, LOGIN_FAIL, LOGOUT, ...
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `audit_tb1` (
    `AUDid1`    INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`      INT          NULL,
    `System1`   VARCHAR(10)  NOT NULL,                   -- ceo, cgo, coo, cfo, chro, cto, portal, auth
    `Action1`   VARCHAR(30)  NOT NULL,
    `Ref1`      VARCHAR(60)  NULL,                       -- '<table>:<id>'
    `Before1`   TEXT         NULL,                       -- JSON
    `After1`    TEXT         NULL,                       -- JSON
    `Ip1`       VARCHAR(45)  NULL,
    `AUDdate1`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_aud_ref` (`Ref1`),
    KEY `ix_aud_date` (`AUDdate1`),
    KEY `ix_aud_ip` (`Ip1`, `Action1`),
    CONSTRAINT `fk_aud_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- tasks_tb1 - ALL hand-offs and approvals between systems (one queue, no copies)
--   Type1 (FromSys1 -> ToSys1, Ref1):
--     ACTIVATION     cgo -> cfo   cgo_contracts_tb1    Approved/Rejected
--     DISCOUNT       cgo -> cfo   cgo_proposals_tb1    Approved/Rejected
--     QA_EXCEPTION   coo -> coo|cto coo_deliverables_tb1 Approved/Rejected (+ Note1 = arrangement)
--     SECURITY       coo -> cto   coo_defects_tb1      Done
--     COLLECTION     cfo -> cgo   cfo_invoices_tb1     Done
--     ACCESS_GRANT   chro -> cto  chro_employees_tb1   Done
--     ACCESS_REVOKE  chro|cgo -> cto  chro_employees_tb1 | cgo_clients_tb1  Done
--     FINAL_PAY      chro -> cfo  chro_employees_tb1   Done
--     ONBOARD / OFFBOARD  chro -> chro (checklist items, AssignType1 = HR, IT, PM...)
--     SCOPE          cgo -> coo AND cgo -> cto  cgo_proposals_tb1  Approved/Rejected (COO + CTO validate scope)
--     CONTRACT_REVIEW cgo -> cfo  cgo_contracts_tb1   Approved/Rejected (Compliance Officer, CFO approves)
--     WORKFORCE      coo -> chro  coo_projects_tb1    Approved (Note1 = assigned people; CHRO approves)
--     CLIENT_ONBOARD coo -> coo   coo_projects_tb1    Done (client onboarding checklist items)
--     PAYROLL        chro -> cfo  'period:YYYY-MM'    Done (HR-verified inputs; CFO authorizes)
--     COE            chro -> chro chro_employees_tb1  Done (Certificate of Employment, due in 3 days)
--     ISSUE          any -> any   '<table>:<id>'      Done (escalation ladder, Level1 = L1..L5)
--     CORRECTIVE     ceo -> pillar 'period:YYYY-MM'   Done (CEO monthly review action)
--     ACCESS_REVIEW  cto -> cto   'period:YYYY-Qn'    Done (quarterly review, one per department head)
--     CLIENT_NOTICE  cto -> coo   cto_security_tb1    Done (Account Manager tells the client; Note1 = notice)
--     CHECKIN        coo -> coo   'period:YYYY-MM'    Done (continuity check-in, one per employee)
--     TOOL_COST      cto -> cfo   cto_systems_tb1     Approved/Rejected (CFO approves paid software)
--     CEO_APPROVAL   any -> ceo   '<table>:<id>'      Approved/Rejected (high-risk exception, regulator notice)
--   Status1 : Open, Approved, Rejected, Done, Cancelled
--   Level1  : escalation level 1-5 (L1 Supervisor, L2 Division Manager, L3 Department Head,
--             L4 CEO, L5 Board). Critical security never climbs: SECURITY goes straight to CTO.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `tasks_tb1` (
    `TSKid1`      INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`        INT NOT NULL,
    `Type1`       VARCHAR(20)  NOT NULL,
    `FromSys1`    VARCHAR(10)  NOT NULL,
    `ToSys1`      VARCHAR(10)  NOT NULL,
    `Ref1`        VARCHAR(60)  NOT NULL,
    `Title1`      VARCHAR(200) NOT NULL,
    `AssignUid1`  INT          NULL,                     -- a person, or ...
    `AssignType1` VARCHAR(50)  NULL,                     -- ... a role (Utype1)
    `Due1`        DATETIME     NULL,                     -- datetime: some SLAs are in hours
    `Level1`      TINYINT      NULL,                     -- escalation level (ISSUE)
    `Status1`     VARCHAR(20)  NOT NULL DEFAULT 'Open',
    `Note1`       TEXT         NULL,                     -- reason / decision / arrangement
    `DoneUid1`    INT          NULL,
    `Done1`       DATETIME     NULL,
    `TSKdate1`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_tsk_queue` (`ToSys1`, `Status1`),
    KEY `ix_tsk_ref` (`Ref1`),
    KEY `ix_tsk_type` (`Type1`, `Status1`),
    CONSTRAINT `fk_tsk_user`   FOREIGN KEY (`Uid1`)       REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_tsk_assign` FOREIGN KEY (`AssignUid1`) REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_tsk_done`   FOREIGN KEY (`DoneUid1`)   REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- files_tb1 - every upload or link (evidence, signed contracts, HR documents...)
--   Kind1 : Evidence, Contract, Order Form, NDA, DPA, PIA, Government ID, Resume,
--           Certificate, Acknowledgment, IT Acknowledgment, Payroll Register, Report,
--           Brand Asset, Offboarding Sign-off, Incident Evidence, Other
--   Class1: Restricted, Confidential (default), Internal, Public - never upload passwords
--   Evidence naming : ClientID_TaskID_EvidenceType_YYYY-MM-DD_v01
--   Files are stored OUTSIDE the web root; Path1 = random stored name
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `files_tb1` (
    `FILid1`    INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`      INT NOT NULL,
    `Ref1`      VARCHAR(60)  NOT NULL,
    `Kind1`     VARCHAR(30)  NOT NULL DEFAULT 'Other',
    `Name1`     VARCHAR(200) NOT NULL,
    `Path1`     VARCHAR(255) NULL,                       -- uploaded file, or ...
    `Url1`      VARCHAR(500) NULL,                       -- ... a link
    `Mime1`     VARCHAR(100) NULL,
    `Size1`     INT          NULL,
    `Expires1`  DATE         NULL,
    `Visible1`  TINYINT(1)   NOT NULL DEFAULT 0,         -- 1 = client can see it in the portal
    `Class1`    VARCHAR(15)  NOT NULL DEFAULT 'Confidential',
    `FILdate1`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_fil_ref` (`Ref1`),
    CONSTRAINT `fk_fil_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- notes_tb1 - every comment thread (ticket replies, collection reminders,
--             project health notes, HR notes)
--   Type1 : Comment, Reply, Internal, Reminder, Health, Blocker, Kickoff, Review, Timeline
--   Due1  : follow-up / promise-to-pay date (Reminder)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `notes_tb1` (
    `NOTid1`    INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`      INT NOT NULL,
    `Ref1`      VARCHAR(60)  NOT NULL,
    `Type1`     VARCHAR(20)  NOT NULL DEFAULT 'Comment',
    `Body1`     TEXT         NOT NULL,
    `Due1`      DATE         NULL,
    `Visible1`  TINYINT(1)   NOT NULL DEFAULT 0,         -- 1 = client can see it in the portal
    `NOTdate1`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_not_ref` (`Ref1`),
    CONSTRAINT `fk_not_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ############################################################################
-- CGO SYSTEM - Growth Desk  [owner: CGO]
-- ############################################################################

-- Service PACKAGES (official catalog, USD). Code1 : P01 ... P06
--   P01 Complete Google SEO Setup & Optimization ............ 1,000 / 600   SEARCH
--   P02 Complete AI SEO, AEO & GEO Optimization ............. 1,500 / 750   SEARCH
--   P03 GHL Business Systems Development & Automation ...... 2,000 / 1,000 BIZSYS
--   P04 Full-Service Digital Marketing Package .............. 3,000 / 1,500 DIGMKT
--   P05 Custom Business Operations Management System ........ 4,000 / 1,500 SOFTWARE
--   P06 Customized Integrated Digital & Network Marketing ... 4,500 / 2,000 INTSYS
CREATE TABLE IF NOT EXISTS `cgo_services_tb1` (
    `SRVid1`    INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`      INT NOT NULL,
    `Code1`     VARCHAR(10)    NOT NULL,
    `Name1`     VARCHAR(100)   NOT NULL,
    `Setup1`    DECIMAL(18, 2) NOT NULL DEFAULT 0.00,    -- one-time setup fee
    `Monthly1`  DECIMAL(18, 2) NOT NULL DEFAULT 0.00,    -- monthly management fee
    `Division1` VARCHAR(10)    NOT NULL,                 -- lead division
    `Includes1` TEXT           NULL,                     -- JSON {"setup":[...],"monthly":[...]} (v1.3)
    `Active1`   TINYINT(1)     NOT NULL DEFAULT 1,
    `SRVdate1`  DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_srv_code` (`Code1`),
    CONSTRAINT `fk_srv_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Growth Partnership Program partners (external, not employees).
--   Type1   : Growth Partner, Co-Growth Partner, Agency PTR (white-label)
--   Status1 : Pending, Verified, Active, Inactive
--   Commission rules are program-wide (settings_tb1), not per partner:
--     Outright 10% of the qualifying 50% setup deposit; Uni-Level 5% of the direct
--     Co-Growth Partner's Outright; no enrollment, Level 2+ or monthly-fee commission.
--   ParentPTRid1 : the partner above this one in the tree. Growth Partners and Agency PTRs sit
--                  under KAM-PTR-000 (KAM TEAM's internal main account: Unlimited, no login, never
--                  earns); a Co-Growth Partner sits under the partner whose number it typed (Uni-Level).
--   CLIid1       : set when the partner is also a KAM client (commissions -> SDT tokens).
--                  No FK here because cgo_clients_tb1 is created after this table.
CREATE TABLE IF NOT EXISTS `cgo_partners_tb1` (
    `PTRid1`       INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`         INT NOT NULL,
    `Code1`        VARCHAR(30)    NOT NULL,              -- Partner ID / referral code
    `Name1`        VARCHAR(150)   NOT NULL,
    `Type1`        VARCHAR(20)    NOT NULL DEFAULT 'Growth Partner',
    `ParentPTRid1` INT            NULL,
    `CLIid1`       INT            NULL,
    `Contact1`     VARCHAR(150)   NULL,
    `Email1`       VARCHAR(100)   NULL,
    `Phone1`       VARCHAR(30)    NULL,
    `PortalUid1`   INT            NULL,                  -- PARTNER login (Partner portal), v1.3
    `Tier1`        VARCHAR(20)    NULL,                  -- NULL, Basic, Standard, Unlimited (staff only)
    `Activated1`   DATETIME       NULL,
    `Expires1`     DATETIME       NULL,                  -- term end; grace Basic 7 d / Standard 30 d
    `Kyc1`         VARCHAR(20)    NOT NULL DEFAULT 'None', -- None, Submitted, Approved, Rejected
    `KycUid1`      INT            NULL,
    `KycDate1`     DATETIME       NULL,
    `Verified1`    DATE           NULL,                  -- registration verified
    `Status1`      VARCHAR(20)    NOT NULL DEFAULT 'Pending',
    `PTRdate1`     DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_ptr_code` (`Code1`),
    UNIQUE KEY `uq_ptr_portal` (`PortalUid1`),
    KEY `ix_ptr_expires` (`Expires1`),
    CONSTRAINT `fk_ptr_user`   FOREIGN KEY (`Uid1`)         REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_ptr_parent` FOREIGN KEY (`ParentPTRid1`) REFERENCES `cgo_partners_tb1`(`PTRid1`),
    CONSTRAINT `fk_ptr_portal` FOREIGN KEY (`PortalUid1`)   REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_ptr_kyc`    FOREIGN KEY (`KycUid1`)      REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Growth Partner term ledger (v1.3): every change to a partner's term, and every Standard plan payment.
--    Written only through erp/shared/partner_term.php (CGO activation, CFO deposit and
--    plan-payment verification, the daily sweep).
--    Kind1   : Activation (Basic, +3 months), Plan Payment (Standard US$100: first = +27 months,
--              renewal = +2 years stacked), Qualified Client (+3 months), Unlimited, Adjustment
--    Status1 : Pending (plan payment waiting for Finance), Applied, Rejected
--    Ref1    : what caused it, e.g. 'cfo_invoices_tb1:12' (the paid deposit of a Qualified Client)
--    Method1 / Reference1 : plan payments only - how it was paid and the receipt / transfer
--              reference. Never a card number or a full bank account number.
CREATE TABLE IF NOT EXISTS `cgo_partner_terms_tb1` (
    `PTMid1`      INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`        INT NOT NULL,
    `PTRid1`      INT NOT NULL,
    `Kind1`       VARCHAR(20)    NOT NULL,
    `Tier1`       VARCHAR(20)    NULL,                   -- tier after this entry
    `Ref1`        VARCHAR(60)    NULL,
    `Amount1`     DECIMAL(18, 2) NOT NULL DEFAULT 0.00,  -- plan payments only
    `Method1`     VARCHAR(20)    NULL,                   -- Bank, PayPal, USDT, GCash, Cash, QR
    `Reference1`  VARCHAR(60)    NULL,
    `Paid1`       DATE           NULL,
    `Before1`     DATETIME       NULL,                   -- expiry before
    `After1`      DATETIME       NULL,                   -- expiry after
    `Status1`     VARCHAR(20)    NOT NULL DEFAULT 'Applied',
    `ApproveUid1` INT            NULL,
    `Note1`       VARCHAR(300)   NULL,
    `PTMdate1`    DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_ptm_ptr` (`PTRid1`),
    KEY `ix_ptm_status` (`Status1`),
    UNIQUE KEY `uq_ptm_kind_ref` (`PTRid1`, `Kind1`, `Ref1`),
    CONSTRAINT `fk_ptm_user`    FOREIGN KEY (`Uid1`)        REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_ptm_ptr`     FOREIGN KEY (`PTRid1`)      REFERENCES `cgo_partners_tb1`(`PTRid1`),
    CONSTRAINT `fk_ptm_approve` FOREIGN KEY (`ApproveUid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- MASTER CLIENT RECORD (used by every system) - KT-ONB-001 Client Information Form
--   Industry1 : Real Estate, Healthcare & Senior Care, E-commerce, Retail,
--               Professional Services, Construction & Engineering, Hospitality,
--               Network Marketing, Other
--   Size1     : Sole proprietor, 2-10, 11-50, 51-100, 100+
--   Status1   : Prospect, Onboarding, Active, Paused, Former
CREATE TABLE IF NOT EXISTS `cgo_clients_tb1` (
    `CLIid1`    INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`      INT NOT NULL,
    `Code1`     VARCHAR(20)  NOT NULL,                   -- CL-0107
    `Company1`  VARCHAR(150) NOT NULL,                   -- trading name
    `Legal1`    VARCHAR(150) NULL,                       -- legal business name
    `RegNo1`    VARCHAR(60)  NULL,                       -- business registration no.
    `Industry1` VARCHAR(40)  NOT NULL DEFAULT 'Other',
    `Size1`     VARCHAR(20)  NULL,
    `Website1`  VARCHAR(200) NULL,
    `Address1`  VARCHAR(300) NULL,
    `Country1`  VARCHAR(60)  NULL,
    `Timezone1` VARCHAR(50)  NULL,
    `Currency1` CHAR(3)      NOT NULL DEFAULT 'USD',     -- invoice currency
    `Tax1`      VARCHAR(100) NULL,                       -- tax details, if applicable
    `Regulated1` TINYINT(1)  NOT NULL DEFAULT 0,         -- e.g. healthcare: DPA/BAA + PIA required
    `AiLimit1`  VARCHAR(300) NULL,                       -- AI-use restriction from contract / industry
    `AcctUid1`  INT          NULL,                       -- Account Manager
    `PTRid1`    INT          NULL,                       -- referred by partner
    `Status1`   VARCHAR(20)  NOT NULL DEFAULT 'Prospect',
    `CLIdate1`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_cli_code` (`Code1`),
    KEY `ix_cli_status` (`Status1`),
    CONSTRAINT `fk_cli_user` FOREIGN KEY (`Uid1`)     REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_cli_acct` FOREIGN KEY (`AcctUid1`) REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_cli_ptr`  FOREIGN KEY (`PTRid1`)   REFERENCES `cgo_partners_tb1`(`PTRid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Client contacts. PortalUid1 = the contact's portal login (created by CTO)
CREATE TABLE IF NOT EXISTS `cgo_contacts_tb1` (
    `CNTid1`     INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`       INT NOT NULL,
    `CLIid1`     INT NOT NULL,
    `Name1`      VARCHAR(150) NOT NULL,
    `Title1`     VARCHAR(100) NULL,
    `Email1`     VARCHAR(100) NULL,
    `Phone1`     VARCHAR(30)  NULL,
    `Channel1`   VARCHAR(20)  NULL,                      -- preferred: Email, Phone, Zoom, WhatsApp, Other
    `Timezone1`  VARCHAR(50)  NULL,
    `Primary1`   TINYINT(1)   NOT NULL DEFAULT 0,
    `Decision1`  TINYINT(1)   NOT NULL DEFAULT 0,        -- authorized decision maker
    `Billing1`   TINYINT(1)   NOT NULL DEFAULT 0,
    `PortalUid1` INT          NULL,
    `CNTdate1`   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_cnt_user`   FOREIGN KEY (`Uid1`)       REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_cnt_cli`    FOREIGN KEY (`CLIid1`)     REFERENCES `cgo_clients_tb1`(`CLIid1`),
    CONSTRAINT `fk_cnt_portal` FOREIGN KEY (`PortalUid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Deals (pipeline, mirrors GHL 'P1 Client Acquisition'). A partner referral = a deal with PTRid1.
--   Type1   : New, Expansion, Renewal
--   Source1 : Website, Inbound, Outbound, Referral, Partner, Social, Search, Email, Other
--   Stage1  : New, Contacted, Qualified, Discovery, Proposal Sent, Negotiation,
--             Closed Won, Closed Lost
--   Referred1 : referral date; attribution expires after settings 'cgo.attribution_days' (90)
--   Intake1   : JSON answers of the Client Service Request + KT-ONB-002 Discovery form
CREATE TABLE IF NOT EXISTS `cgo_deals_tb1` (
    `DEALid1`     INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`        INT NOT NULL,
    `CLIid1`      INT NOT NULL,
    `PTRid1`      INT            NULL,
    `RefCLIid1`   INT            NULL,                   -- existing client whose code brought this new client (v1.4)
    `OwnerUid1`   INT            NOT NULL,               -- sales owner (commission)
    `Title1`      VARCHAR(200)   NOT NULL,
    `Type1`       VARCHAR(20)    NOT NULL DEFAULT 'New',
    `Source1`     VARCHAR(20)    NOT NULL DEFAULT 'Website',
    `Stage1`      VARCHAR(20)    NOT NULL DEFAULT 'New',
    `Value1`      DECIMAL(18, 2) NOT NULL DEFAULT 0.00,  -- first-year value
    `MRR1`        DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `Prob1`       INT            NOT NULL DEFAULT 10,    -- %
    `Expected1`   DATE           NULL,
    `Closed1`     DATE           NULL,
    `LostReason1` VARCHAR(200)   NULL,
    `Referred1`   DATE           NULL,
    `WhiteLabel1` TINYINT(1)     NOT NULL DEFAULT 0,     -- delivered under an agency's brand
    `Intake1`     TEXT           NULL,
    `GhlRef1`     VARCHAR(100)   NULL,                   -- GHL opportunity id (CSV import)
    `DEALdate1`   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_deal_stage` (`Stage1`),
    CONSTRAINT `fk_deal_user`  FOREIGN KEY (`Uid1`)      REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_deal_cli`   FOREIGN KEY (`CLIid1`)    REFERENCES `cgo_clients_tb1`(`CLIid1`),
    CONSTRAINT `fk_deal_ptr`   FOREIGN KEY (`PTRid1`)    REFERENCES `cgo_partners_tb1`(`PTRid1`),
    CONSTRAINT `fk_deal_refcli` FOREIGN KEY (`RefCLIid1`) REFERENCES `cgo_clients_tb1`(`CLIid1`),
    CONSTRAINT `fk_deal_owner` FOREIGN KEY (`OwnerUid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Proposals. Status1 : Draft, Scope Review, Pending Discount, Ready, Sent, Accepted, Declined, Expired
--   Scope Review = waiting for SCOPE tasks (COO + CTO) to be Approved
CREATE TABLE IF NOT EXISTS `cgo_proposals_tb1` (
    `PROid1`       INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`         INT NOT NULL,
    `DEALid1`      INT NOT NULL,
    `Version1`     INT            NOT NULL DEFAULT 1,
    `Title1`       VARCHAR(200)   NOT NULL,
    `Summary1`     TEXT           NULL,
    `Valid1`       DATE           NULL,
    `DiscountPct1` DECIMAL(5, 2)  NOT NULL DEFAULT 0.00,
    `Subtotal1`    DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `Total1`       DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `Status1`      VARCHAR(20)    NOT NULL DEFAULT 'Draft',
    `Sent1`        DATE           NULL,
    `Decided1`     DATE           NULL,
    `Frequency1`   VARCHAR(20)    NULL,                   -- Monthly (or NULL), Biweekly = 2 invoices a month (v1.7)
    `SetupParts1`  INT            NULL,                   -- no setup deposit: setup fee over the first N biweekly invoices (v1.7)
    `PROdate1`     DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_pro_user` FOREIGN KEY (`Uid1`)    REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_pro_deal` FOREIGN KEY (`DEALid1`) REFERENCES `cgo_deals_tb1`(`DEALid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Proposal lines (also the contract's scope; contracts do NOT copy lines)
--   One package = 2 lines: Setup (SRVid1.Setup1) + Monthly (SRVid1.Monthly1)
--   Billing1 : Setup, Monthly, Hourly, Milestone, One-time (change orders)
--   PkgName1, Includes1 : only for a custom package (service CUSTOM): its name and, as a JSON list, what the line includes
CREATE TABLE IF NOT EXISTS `cgo_prolines_tb1` (
    `PLIid1`       INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`         INT NOT NULL,
    `PROid1`       INT NOT NULL,
    `SRVid1`       INT NOT NULL,
    `Description1` VARCHAR(300)   NULL,
    `PkgName1`     VARCHAR(100)   NULL,
    `Includes1`    TEXT           NULL,
    `Qty1`         DECIMAL(10, 2) NOT NULL DEFAULT 1.00,
    `Rate1`        DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `Amount1`      DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `Billing1`     VARCHAR(20)    NOT NULL DEFAULT 'Setup',
    `PLIdate1`     DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_pli_user` FOREIGN KEY (`Uid1`)   REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_pli_pro`  FOREIGN KEY (`PROid1`) REFERENCES `cgo_proposals_tb1`(`PROid1`),
    CONSTRAINT `fk_pli_srv`  FOREIGN KEY (`SRVid1`) REFERENCES `cgo_services_tb1`(`SRVid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Contracts = Master Service Agreement + Order Form. Client comes from the proposal's deal.
--   Frequency1 : Monthly, Biweekly, Quarterly, Milestone, One-time
--   Biweekly with DownPct1 = 0 : no setup deposit; BalanceDue1 = first biweekly invoice, Order1.setupParts = over how many
--   Cadence1   : client reporting cadence from the order form: Weekly, Monthly, Milestone
--   Order1     : JSON of the order-form terms (acceptance criteria, review period, revision
--                limits, support hours, response targets, renewal, cancellation, refund,
--                ownership, liability, governing law)
--   Status1    : Draft, Compliance Review, Sent, Signed, Ended, Cancelled
--   EndReason1 : Completed, Churned, Replaced
--   Activation is a tasks_tb1 row (Type1 = 'ACTIVATION'), decided by the CFO.
CREATE TABLE IF NOT EXISTS `cgo_contracts_tb1` (
    `CTRid1`      INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`        INT NOT NULL,
    `PROid1`      INT NOT NULL,
    `No1`         VARCHAR(30)    NOT NULL,               -- KAM-C-2026-031
    `Start1`      DATE           NOT NULL,
    `End1`        DATE           NULL,
    `AutoRenew1`  TINYINT(1)     NOT NULL DEFAULT 0,
    `NoticeDays1` INT            NOT NULL DEFAULT 30,
    `Setup1`      DECIMAL(18, 2) NOT NULL DEFAULT 0.00,  -- total setup fee
    `DownPct1`    DECIMAL(5, 2)  NOT NULL DEFAULT 50.00, -- required down payment %
    `BalanceDue1` DATE           NULL,                   -- remaining setup balance due
    `MRR1`        DECIMAL(18, 2) NOT NULL DEFAULT 0.00,  -- total monthly fee
    `MonthlyStart1` DATE         NULL,                   -- monthly billing start
    `Total1`      DECIMAL(18, 2) NOT NULL DEFAULT 0.00,  -- first-year value
    `Frequency1`  VARCHAR(20)    NOT NULL DEFAULT 'Monthly',
    `Terms1`      INT            NOT NULL DEFAULT 15,    -- payment terms, days
    `Cadence1`    VARCHAR(20)    NOT NULL DEFAULT 'Monthly',
    `Order1`      TEXT           NULL,
    `Signed1`     DATE           NULL,
    `Status1`     VARCHAR(20)    NOT NULL DEFAULT 'Draft',
    `EndReason1`  VARCHAR(20)    NULL,
    `CTRdate1`    DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_ctr_no` (`No1`),
    KEY `ix_ctr_status` (`Status1`),
    CONSTRAINT `fk_ctr_user` FOREIGN KEY (`Uid1`)   REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_ctr_pro`  FOREIGN KEY (`PROid1`) REFERENCES `cgo_proposals_tb1`(`PROid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ############################################################################
-- CHRO SYSTEM - People Desk  [owner: CHRO]
-- ############################################################################

-- MASTER EMPLOYEE RECORD. Name and email live in users_tb1 (AccountUid1).
-- CHRO creates the users_tb1 row with Ustats1 = 'Pending'; CTO activates it.
--   Division1 : SEARCH (P01/P02), DIGMKT (P04), BIZSYS (P03), SOFTWARE (P05),
--               INTSYS (P06), TECHSUP, OPS (PM & Client Success), GROWTH (Sales &
--               Partnerships), FIN, HR, EXEC
--   Title1    : position from the Organizational Structure (e.g. 'Billing Officer')
--   Type1     : Probationary, Regular, Part-time, Contractor
--   Status1   : Pre-boarding, Onboarding, Active, On Leave, Offboarding, Exited
--   ExitReason1 : Resignation, Just Cause, Authorized Cause, Disease, Probation Not Met,
--                 End of Contract, Other  (details + DOLE notices in chro_cases_tb1)
--   No religious participation, church or spiritual data is ever stored (Corporate Policy 8, 19, 54).
CREATE TABLE IF NOT EXISTS `chro_employees_tb1` (
    `EMPid1`         INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`           INT NOT NULL,
    `AccountUid1`    INT NOT NULL,
    `Code1`          VARCHAR(20)   NOT NULL,             -- KAM-0042
    `Title1`         VARCHAR(100)  NOT NULL,             -- job title
    `Division1`      VARCHAR(10)   NOT NULL,
    `ManagerEMPid1`  INT           NULL,
    `Type1`          VARCHAR(20)   NOT NULL DEFAULT 'Probationary',
    `WeeklyHrs1`     DECIMAL(5, 2) NOT NULL DEFAULT 40.00,
    `ShiftStart1`    TIME          NULL,
    `ShiftEnd1`      TIME          NULL,
    `Start1`         DATE          NOT NULL,
    `Probation1`     DATE          NULL,
    `Status1`        VARCHAR(20)   NOT NULL DEFAULT 'Pre-boarding',
    `Exit1`          DATE          NULL,
    `ExitReason1`    VARCHAR(30)   NULL,
    `Regret1`        TINYINT(1)    NOT NULL DEFAULT 0,   -- regrettable exit
    `HighPerf1`      TINYINT(1)    NOT NULL DEFAULT 0,
    `KeyRole1`       TINYINT(1)    NOT NULL DEFAULT 0,
    `SuccessorEMPid1` INT          NULL,
    `EnpsLast1`      VARCHAR(20)   NULL,                 -- last eNPS period answered (keeps answers anonymous)
    `EMPdate1`       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_emp_code` (`Code1`),
    UNIQUE KEY `uq_emp_account` (`AccountUid1`),
    KEY `ix_emp_status` (`Status1`, `Division1`),
    CONSTRAINT `fk_emp_user`      FOREIGN KEY (`Uid1`)            REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_emp_account`   FOREIGN KEY (`AccountUid1`)     REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_emp_manager`   FOREIGN KEY (`ManagerEMPid1`)   REFERENCES `chro_employees_tb1`(`EMPid1`),
    CONSTRAINT `fk_emp_successor` FOREIGN KEY (`SuccessorEMPid1`) REFERENCES `chro_employees_tb1`(`EMPid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Private data, 1 row per employee. Text fields are ENCRYPTED by PHP.
-- Pay history = audit_tb1 (no separate compensation table).
CREATE TABLE IF NOT EXISTS `chro_private_tb1` (
    `PRVid1`       INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`         INT NOT NULL,
    `EMPid1`       INT NOT NULL,
    `SSS1`         VARCHAR(255)   NULL,
    `PhilHealth1`  VARCHAR(255)   NULL,
    `PagIbig1`     VARCHAR(255)   NULL,
    `TIN1`         VARCHAR(255)   NULL,
    `Bank1`        VARCHAR(255)   NULL,
    `BankAcct1`    VARCHAR(255)   NULL,
    `Address1`     VARCHAR(500)   NULL,
    `Emergency1`   VARCHAR(500)   NULL,
    `Birth1`       VARCHAR(255)   NULL,
    `MonthlyRate1` DECIMAL(18, 2) NOT NULL DEFAULT 0.00, -- USD
    `PayBasis1`    VARCHAR(20)    NOT NULL DEFAULT 'Monthly',
    `PRVdate1`     DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_prv_emp` (`EMPid1`),
    CONSTRAINT `fk_prv_user` FOREIGN KEY (`Uid1`)   REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_prv_emp`  FOREIGN KEY (`EMPid1`) REFERENCES `chro_employees_tb1`(`EMPid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Headcount plan per division per month
CREATE TABLE IF NOT EXISTS `chro_plan_tb1` (
    `HCPid1`     INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`       INT NOT NULL,
    `Period1`    VARCHAR(20) NOT NULL,
    `Division1`  VARCHAR(10) NOT NULL,
    `Planned1`   INT         NOT NULL DEFAULT 0,
    `HCPdate1`   DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_hcp_period` (`Period1`, `Division1`),
    CONSTRAINT `fk_hcp_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Requisitions. Reason1 : New, Backfill   Status1 : Draft, Open, On Hold, Filled, Cancelled
CREATE TABLE IF NOT EXISTS `chro_requisitions_tb1` (
    `REQid1`         INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`           INT NOT NULL,
    `Title1`         VARCHAR(100) NOT NULL,
    `Division1`      VARCHAR(10)  NOT NULL,
    `Reason1`        VARCHAR(20)  NOT NULL DEFAULT 'New',
    `BackfillEMPid1` INT          NULL,
    `ApproveUid1`    INT          NULL,
    `Opened1`        DATE         NULL,
    `TargetStart1`   DATE         NULL,
    `Filled1`        DATE         NULL,
    `Status1`        VARCHAR(20)  NOT NULL DEFAULT 'Draft',
    `REQdate1`       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_req_user`     FOREIGN KEY (`Uid1`)           REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_req_backfill` FOREIGN KEY (`BackfillEMPid1`) REFERENCES `chro_employees_tb1`(`EMPid1`),
    CONSTRAINT `fk_req_approve`  FOREIGN KEY (`ApproveUid1`)    REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Candidates + their offer (one offer per candidate; no separate offers table)
--   Stage1       : Applied, Screen, Skills Test, Interview, Offer, Hired, Rejected, Withdrew
--   OfferStatus1 : Sent, Accepted, Declined, Expired
CREATE TABLE IF NOT EXISTS `chro_candidates_tb1` (
    `CANid1`        INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`          INT NOT NULL,
    `REQid1`        INT NOT NULL,
    `Name1`         VARCHAR(150)   NOT NULL,
    `Email1`        VARCHAR(100)   NULL,
    `Phone1`        VARCHAR(30)    NULL,
    `Source1`       VARCHAR(20)    NOT NULL DEFAULT 'Job Board',
    `Stage1`        VARCHAR(20)    NOT NULL DEFAULT 'Applied',
    `StageOn1`      DATE           NULL,
    `Rating1`       TINYINT        NULL,                 -- 1-5
    `Notes1`        TEXT           NULL,
    `OfferRate1`    DECIMAL(18, 2) NULL,
    `OfferStart1`   DATE           NULL,
    `OfferStatus1`  VARCHAR(20)    NULL,
    `OfferSent1`    DATE           NULL,
    `OfferDecided1` DATE           NULL,
    `EMPid1`        INT            NULL,                 -- set when hired
    `CANdate1`      DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_can_stage` (`Stage1`),
    CONSTRAINT `fk_can_user` FOREIGN KEY (`Uid1`)   REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_can_req`  FOREIGN KEY (`REQid1`) REFERENCES `chro_requisitions_tb1`(`REQid1`),
    CONSTRAINT `fk_can_emp`  FOREIGN KEY (`EMPid1`) REFERENCES `chro_employees_tb1`(`EMPid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Leave. Type1 : Vacation, Sick, Emergency, Unpaid, Holiday
--        Status1 : Requested, Approved, Rejected, Cancelled
CREATE TABLE IF NOT EXISTS `chro_leave_tb1` (
    `LVEid1`      INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`        INT NOT NULL,
    `EMPid1`      INT NOT NULL,
    `Type1`       VARCHAR(20)   NOT NULL DEFAULT 'Vacation',
    `Start1`      DATE          NOT NULL,
    `End1`        DATE          NOT NULL,
    `Hours1`      DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
    `Status1`     VARCHAR(20)   NOT NULL DEFAULT 'Requested',
    `ApproveUid1` INT           NULL,
    `LVEdate1`    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_lve_dates` (`EMPid1`, `Start1`),
    CONSTRAINT `fk_lve_user`    FOREIGN KEY (`Uid1`)        REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_lve_emp`     FOREIGN KEY (`EMPid1`)      REFERENCES `chro_employees_tb1`(`EMPid1`),
    CONSTRAINT `fk_lve_approve` FOREIGN KEY (`ApproveUid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Performance reviews and PIPs in one table. Uid1 = reviewer.
--   Type1 : Review, PIP     Status1 : Draft, Submitted, Acknowledged (PIP: Active, Passed, Exited)
CREATE TABLE IF NOT EXISTS `chro_reviews_tb1` (
    `REVid1`      INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`        INT NOT NULL,
    `EMPid1`      INT NOT NULL,
    `Type1`       VARCHAR(10)  NOT NULL DEFAULT 'Review',
    `Cycle1`      VARCHAR(20)  NOT NULL,                 -- 2026-Q4
    `Rating1`     TINYINT      NULL,                     -- 1-5
    `Goals1`      TEXT         NULL,
    `Strengths1`  TEXT         NULL,
    `Improve1`    TEXT         NULL,
    `Start1`      DATE         NULL,
    `End1`        DATE         NULL,
    `Status1`     VARCHAR(20)  NOT NULL DEFAULT 'Draft',
    `REVdate1`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_rev_user` FOREIGN KEY (`Uid1`)   REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_rev_emp`  FOREIGN KEY (`EMPid1`) REFERENCES `chro_employees_tb1`(`EMPid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- eNPS answers. ANONYMOUS BY DESIGN: the only table with no Uid1.
CREATE TABLE IF NOT EXISTS `chro_enps_tb1` (
    `ENPid1`     INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Period1`    VARCHAR(20)  NOT NULL,
    `Division1`  VARCHAR(10)  NOT NULL,
    `Score1`     TINYINT      NOT NULL,                  -- 0-10
    `Comment1`   VARCHAR(500) NULL,
    `ENPdate1`   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_enp_period` (`Period1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Daily attendance (Corporate Policy 16; reported daily by HR). One row per person per day.
-- Falsification is prohibited: every edit is audited; corrections need HR (chro.attendance.manage).
--   Status1 : Present, Late, Half Day, Absent, Leave, Rest Day, Holiday
CREATE TABLE IF NOT EXISTS `chro_attendance_tb1` (
    `ATTid1`     INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`       INT NOT NULL,                           -- who recorded it (self clock-in or HR)
    `EMPid1`     INT NOT NULL,
    `Work1`      DATE          NOT NULL,
    `In1`        DATETIME      NULL,
    `Out1`       DATETIME      NULL,
    `Hours1`     DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    `LateMin1`   INT           NOT NULL DEFAULT 0,
    `Status1`    VARCHAR(20)   NOT NULL DEFAULT 'Present',
    `Notes1`     VARCHAR(300)  NULL,
    `ATTdate1`   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_att_day` (`EMPid1`, `Work1`),
    KEY `ix_att_work` (`Work1`),
    CONSTRAINT `fk_att_user` FOREIGN KEY (`Uid1`)   REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_att_emp`  FOREIGN KEY (`EMPid1`) REFERENCES `chro_employees_tb1`(`EMPid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- HR cases: discipline (5 stages + DOLE twin-notice due process), grievances, employee relations.
-- CONFIDENTIAL: chro.cases.view only. Evidence, notices and proof of service = files_tb1.
--   Type1   : Discipline, Grievance, Relations
--   Stage1  : 1 Coaching, 2 Written warning, 3 Corrective action / PIP, 4 Final warning,
--             5 Termination (not automatic; set by severity and evidence)
--   Notice1 : first written notice served; Response1 >= Notice1 + 5 calendar days
--   Status1 : Open, Investigating, Notice Served, Response Received, Hearing, Decided, Closed
CREATE TABLE IF NOT EXISTS `chro_cases_tb1` (
    `CASid1`       INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`         INT NOT NULL,                         -- who opened the case
    `EMPid1`       INT NOT NULL,                         -- employee concerned
    `Type1`        VARCHAR(20)   NOT NULL DEFAULT 'Discipline',
    `Stage1`       TINYINT       NULL,
    `Incident1`    DATE          NULL,
    `Allegation1`  TEXT          NULL,                   -- facts + policy / legal ground
    `Notice1`      DATE          NULL,
    `Response1`    DATE          NULL,                   -- response due
    `Hearing1`     DATE          NULL,
    `Decision1`    TEXT          NULL,                   -- findings, mitigation, decision
    `DecideUid1`   INT           NULL,
    `Decided1`     DATE          NULL,
    `Status1`      VARCHAR(20)   NOT NULL DEFAULT 'Open',
    `CASdate1`     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_cas_emp` (`EMPid1`, `Status1`),
    CONSTRAINT `fk_cas_user`   FOREIGN KEY (`Uid1`)       REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_cas_emp`    FOREIGN KEY (`EMPid1`)     REFERENCES `chro_employees_tb1`(`EMPid1`),
    CONSTRAINT `fk_cas_decide` FOREIGN KEY (`DecideUid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ############################################################################
-- COO SYSTEM - Delivery Ops + Client Portal  [owner: COO]
-- ############################################################################

-- Projects. Client comes from the contract (not stored twice). One project per package.
--   Package1 : P01 ... P06
--   Status1  : Onboarding (activated, collecting info), Active (implementation),
--              On Hold, Handover, Recurring (monthly management), Closed, Cancelled
--   Health1  : G, A, R (weekly PM update; the note goes to notes_tb1 Type1 = 'Health')
--   RecurringUid1 : recurring service owner, assigned before implementation
CREATE TABLE IF NOT EXISTS `coo_projects_tb1` (
    `PRJid1`      INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`        INT NOT NULL,
    `CTRid1`      INT NOT NULL,
    `Code1`       VARCHAR(20)   NOT NULL,                -- PRJ-2026-044
    `Name1`       VARCHAR(200)  NOT NULL,
    `Package1`    VARCHAR(10)   NOT NULL,
    `PmUid1`      INT           NOT NULL,
    `DivUid1`     INT           NULL,                    -- Division Manager
    `RecurringUid1` INT         NULL,                    -- recurring service owner
    `Onboarded1`  DATETIME      NULL,                    -- client onboarding complete
    `Kickoff1`    DATE          NULL,
    `Start1`      DATE          NOT NULL,
    `Due1`        DATE          NULL,
    `Delivered1`  DATE          NULL,
    `BudgetHrs1`  DECIMAL(8, 2) NOT NULL DEFAULT 0.00,
    `Status1`     VARCHAR(20)   NOT NULL DEFAULT 'Onboarding',
    `Health1`     CHAR(1)       NOT NULL DEFAULT 'G',
    `PRJdate1`    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_prj_code` (`Code1`),
    KEY `ix_prj_status` (`Status1`),
    CONSTRAINT `fk_prj_user` FOREIGN KEY (`Uid1`)   REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_prj_ctr`  FOREIGN KEY (`CTRid1`) REFERENCES `cgo_contracts_tb1`(`CTRid1`),
    CONSTRAINT `fk_prj_pm`   FOREIGN KEY (`PmUid1`) REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_prj_div`  FOREIGN KEY (`DivUid1`) REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_prj_rec`  FOREIGN KEY (`RecurringUid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Deliverables = the TASK RECORD of the Central Management System (SOP-OPS-001 sec 5,
-- Work Delegation sec 17). Evidence = files_tb1. Blockers / next action = notes_tb1.
--   Status1 (the SEVEN standard statuses, no others):
--             Not Started, In Progress, For Review, Completed, Blocked, On Hold, Cancelled
--   For Review sub-step is derived: no QA round yet -> awaiting reviewer; QA open -> in QA;
--             QA Hold -> held; QA Pass + ClientReq1 -> client review.
--   Phase1    : Setup, Monthly        Priority1 : Urgent, High, Normal, Low
--   Completed1: VERIFIED completion date (only Completed tasks are accomplishments)
CREATE TABLE IF NOT EXISTS `coo_deliverables_tb1` (
    `DLVid1`          INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`            INT NOT NULL,
    `PRJid1`          INT NOT NULL,
    `Title1`          VARCHAR(200)   NOT NULL,
    `Workstream1`     VARCHAR(100)   NULL,               -- e.g. On-page SEO, Meta Ads, CRM
    `Phase1`          VARCHAR(10)    NOT NULL DEFAULT 'Setup',
    `Scope1`          TEXT           NULL,               -- scope reference (contract item, brief, change request)
    `Criteria1`       TEXT           NULL,               -- acceptance criteria
    `ProducerUid1`    INT            NOT NULL,           -- assigned to
    `Technical1`      TINYINT(1)     NOT NULL DEFAULT 0, -- needs Software QA tests
    `ClientReq1`      TINYINT(1)     NOT NULL DEFAULT 0, -- client acceptance required
    `Milestone1`      TINYINT(1)     NOT NULL DEFAULT 0,
    `Amount1`         DECIMAL(18, 2) NOT NULL DEFAULT 0.00, -- milestone amount
    `Priority1`       VARCHAR(10)    NOT NULL DEFAULT 'Normal',
    `Start1`          DATE           NULL,
    `Due1`            DATE           NULL,
    `Url1`            VARCHAR(500)   NULL,               -- deliverable link
    `Version1`        VARCHAR(20)    NULL,
    `Submitted1`      DATETIME       NULL,
    `Completed1`      DATETIME       NULL,
    `ClientDecision1` VARCHAR(20)    NULL,               -- Accepted, Changes Requested
    `ClientComment1`  TEXT           NULL,
    `Status1`         VARCHAR(20)    NOT NULL DEFAULT 'Not Started',
    `DLVdate1`        DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_dlv_status` (`Status1`),
    CONSTRAINT `fk_dlv_user`     FOREIGN KEY (`Uid1`)         REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_dlv_prj`      FOREIGN KEY (`PRJid1`)       REFERENCES `coo_projects_tb1`(`PRJid1`),
    CONSTRAINT `fk_dlv_producer` FOREIGN KEY (`ProducerUid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- QA reviews, one row per round (QA Reviewer Manual sec 02, 15). Uid1 = PM who assigned.
--   Checklist1 : JSON [{check, result: PASS|FAIL|N/A|HOLD|RETEST, note}] from the
--                universal + package checklist in settings_tb1 ('qa.checklist.P01' ...)
--   Software QA tests are 4 columns (no separate tests table): Pass / Fail / N/A / NULL
--   Result1    : Pass, Fail, Hold (Hold = missing information, access or evidence)
CREATE TABLE IF NOT EXISTS `coo_qa_tb1` (
    `QAid1`        INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`         INT NOT NULL,
    `DLVid1`       INT NOT NULL,
    `Round1`       INT          NOT NULL DEFAULT 1,
    `ReviewerUid1` INT          NOT NULL,
    `Version1`     VARCHAR(20)  NULL,                    -- deliverable version reviewed
    `Checklist1`   TEXT         NULL,                    -- JSON
    `TestFunc1`    VARCHAR(4)   NULL,
    `TestInteg1`   VARCHAR(4)   NULL,
    `TestSec1`     VARCHAR(4)   NULL,
    `TestRel1`     VARCHAR(4)   NULL,
    `Result1`      VARCHAR(4)   NULL,                    -- Pass, Fail
    `Notes1`       TEXT         NULL,
    `Completed1`   DATETIME     NULL,
    `QAdate1`      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_qa_round` (`DLVid1`, `Round1`),
    CONSTRAINT `fk_qa_user`     FOREIGN KEY (`Uid1`)         REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_qa_dlv`      FOREIGN KEY (`DLVid1`)       REFERENCES `coo_deliverables_tb1`(`DLVid1`),
    CONSTRAINT `fk_qa_reviewer` FOREIGN KEY (`ReviewerUid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- QA defects (QA Reviewer Manual sec 03, 16). Uid1 = reviewer who logged it.
--   Severity1 : Critical (hold + escalate), Major (correct + retest), Minor (correct or
--               documented exception), Observation (record only, never blocks)
--   Status1   : Open, Fixed, Verified, Reopened, Waived (Minor only, with approval)
--   Security1 = 1 -> a SECURITY task goes to the CTO and blocks delivery
CREATE TABLE IF NOT EXISTS `coo_defects_tb1` (
    `DEFid1`       INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`         INT NOT NULL,
    `QAid1`        INT NOT NULL,
    `Severity1`    VARCHAR(12)  NOT NULL DEFAULT 'Minor',
    `Title1`       VARCHAR(200) NOT NULL,
    `Expected1`    TEXT         NULL,                    -- expected behaviour / requirement
    `Actual1`      TEXT         NULL,                    -- actual result
    `Description1` TEXT         NULL,                    -- reproduction steps
    `Version1`     VARCHAR(20)  NULL,                    -- affected version
    `AssignUid1`   INT          NOT NULL,                -- producer who fixes it
    `Due1`         DATE         NULL,
    `Security1`    TINYINT(1)   NOT NULL DEFAULT 0,
    `Status1`      VARCHAR(20)  NOT NULL DEFAULT 'Open',
    `Fixed1`       DATETIME     NULL,
    `VerifyUid1`   INT          NULL,
    `Verified1`    DATETIME     NULL,
    `DEFdate1`     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_def_status` (`Status1`),
    CONSTRAINT `fk_def_user`   FOREIGN KEY (`Uid1`)       REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_def_qa`     FOREIGN KEY (`QAid1`)      REFERENCES `coo_qa_tb1`(`QAid1`),
    CONSTRAINT `fk_def_assign` FOREIGN KEY (`AssignUid1`) REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_def_verify` FOREIGN KEY (`VerifyUid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Timesheets. Uid1 = the person who did the work.
--   Status1 : Draft, Submitted, Approved, Rejected
CREATE TABLE IF NOT EXISTS `coo_timesheets_tb1` (
    `TIMid1`      INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`        INT NOT NULL,
    `PRJid1`      INT NOT NULL,
    `DLVid1`      INT           NULL,
    `Work1`       DATE          NOT NULL,
    `Hours1`      DECIMAL(4, 2) NOT NULL DEFAULT 0.00,   -- 0.25 steps, max 16
    `Billable1`   TINYINT(1)    NOT NULL DEFAULT 1,
    `Notes1`      VARCHAR(300)  NULL,
    `Status1`     VARCHAR(20)   NOT NULL DEFAULT 'Draft',
    `ApproveUid1` INT           NULL,
    `Approved1`   DATETIME      NULL,
    `TIMdate1`    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_tim_work` (`Uid1`, `Work1`),
    KEY `ix_tim_prj` (`PRJid1`, `Status1`),
    CONSTRAINT `fk_tim_user`    FOREIGN KEY (`Uid1`)        REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_tim_prj`     FOREIGN KEY (`PRJid1`)      REFERENCES `coo_projects_tb1`(`PRJid1`),
    CONSTRAINT `fk_tim_dlv`     FOREIGN KEY (`DLVid1`)      REFERENCES `coo_deliverables_tb1`(`DLVid1`),
    CONSTRAINT `fk_tim_approve` FOREIGN KEY (`ApproveUid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Planned hours per person per project per week (capacity forecast)
CREATE TABLE IF NOT EXISTS `coo_allocations_tb1` (
    `ALCid1`      INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`        INT NOT NULL,
    `WorkerUid1`  INT NOT NULL,
    `PRJid1`      INT NOT NULL,
    `Week1`       DATE          NOT NULL,                -- Monday
    `Hours1`      DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    `ALCdate1`    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_alc_week` (`WorkerUid1`, `PRJid1`, `Week1`),
    CONSTRAINT `fk_alc_user`   FOREIGN KEY (`Uid1`)       REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_alc_worker` FOREIGN KEY (`WorkerUid1`) REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_alc_prj`    FOREIGN KEY (`PRJid1`)     REFERENCES `coo_projects_tb1`(`PRJid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Support tickets. Replies = notes_tb1. Uid1 = who opened it (client or staff).
--   Type1     : Support, Complaint, Change Request (a change request needs a written
--               change order: new proposal + contract before work begins)
--   Priority1 : Urgent, High, Normal, Low     Channel1 : Portal, Email, Phone, Chat
--   Status1   : New, Open, Waiting on Client, Resolved, Closed
CREATE TABLE IF NOT EXISTS `coo_tickets_tb1` (
    `TKTid1`      INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`        INT NOT NULL,
    `CLIid1`      INT NOT NULL,
    `PRJid1`      INT          NULL,
    `No1`         VARCHAR(20)  NOT NULL,
    `Subject1`    VARCHAR(200) NOT NULL,
    `Type1`       VARCHAR(20)  NOT NULL DEFAULT 'Support',
    `Priority1`   VARCHAR(10)  NOT NULL DEFAULT 'Normal',
    `Channel1`    VARCHAR(10)  NOT NULL DEFAULT 'Portal',
    `AssignUid1`  INT          NULL,
    `Status1`     VARCHAR(20)  NOT NULL DEFAULT 'New',
    `FirstResp1`  DATETIME     NULL,
    `Resolved1`   DATETIME     NULL,
    `FCR1`        TINYINT(1)   NOT NULL DEFAULT 0,       -- resolved on first contact
    `Csat1`       TINYINT      NULL,                     -- 1-5
    `TKTdate1`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_tkt_no` (`No1`),
    KEY `ix_tkt_status` (`Status1`),
    CONSTRAINT `fk_tkt_user`   FOREIGN KEY (`Uid1`)       REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_tkt_cli`    FOREIGN KEY (`CLIid1`)     REFERENCES `cgo_clients_tb1`(`CLIid1`),
    CONSTRAINT `fk_tkt_prj`    FOREIGN KEY (`PRJid1`)     REFERENCES `coo_projects_tb1`(`PRJid1`),
    CONSTRAINT `fk_tkt_assign` FOREIGN KEY (`AssignUid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Client reports (SOP-OPS-001: weekly / monthly / milestone / incident). Uid1 = preparer.
-- Accomplishments are NOT typed in: they are the project's Completed deliverables whose
-- Completed1 falls in the period. Snapshot1 freezes them at approval (issued versions are
-- read-only; a correction is a NEW row with PrevREPid1 = the corrected report).
--   Kpis1   : JSON [{metric, definition, source, from, to, current, prior, changePct, limitation}]
--             changePct = (current - prior) / prior x 100; prior 0 or missing -> "N/A" + reason
--   Status1 : Draft, For QA, Returned, Approved, Sent, Superseded
--   File    : files_tb1 Kind1 'Report', named KAMTEAM_Client_Package_ReportType_YYYY-MM-DD_v01.pdf
CREATE TABLE IF NOT EXISTS `coo_reports_tb1` (
    `REPid1`      INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`        INT NOT NULL,
    `PRJid1`      INT NOT NULL,
    `Type1`       VARCHAR(20)  NOT NULL DEFAULT 'Monthly', -- Weekly, Monthly, Milestone, Incident
    `From1`       DATE         NOT NULL,
    `To1`         DATE         NOT NULL,
    `Timezone1`   VARCHAR(50)  NULL,
    `Version1`    INT          NOT NULL DEFAULT 1,
    `Summary1`    TEXT         NULL,                     -- executive summary (verified highlights)
    `Kpis1`       TEXT         NULL,
    `Decisions1`  TEXT         NULL,                     -- client decisions needed / next-period plan
    `Snapshot1`   TEXT         NULL,                     -- frozen accomplishments + pending (JSON)
    `QaUid1`      INT          NULL,                     -- reviewer (never the preparer)
    `QaResult1`   VARCHAR(10)  NULL,                     -- Pass, Return
    `Qa1`         DATETIME     NULL,
    `ApproveUid1` INT          NULL,                     -- Account Manager
    `Approved1`   DATETIME     NULL,
    `Recipients1` VARCHAR(500) NULL,
    `Channel1`    VARCHAR(30)  NULL,
    `Sent1`       DATETIME     NULL,
    `Outcome1`    VARCHAR(200) NULL,                     -- delivered / receipt / failed + retry
    `PrevREPid1`  INT          NULL,                     -- this row corrects that report
    `Status1`     VARCHAR(20)  NOT NULL DEFAULT 'Draft',
    `REPdate1`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_rep_prj` (`PRJid1`, `To1`),
    CONSTRAINT `fk_rep_user`    FOREIGN KEY (`Uid1`)        REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_rep_prj`     FOREIGN KEY (`PRJid1`)      REFERENCES `coo_projects_tb1`(`PRJid1`),
    CONSTRAINT `fk_rep_qa`      FOREIGN KEY (`QaUid1`)      REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_rep_approve` FOREIGN KEY (`ApproveUid1`) REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_rep_prev`    FOREIGN KEY (`PrevREPid1`)  REFERENCES `coo_reports_tb1`(`REPid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ############################################################################
-- CFO SYSTEM - Finance Desk  [owner: CFO]
-- ############################################################################

-- Invoices. Client comes from the contract (not stored twice).
--   Type1   : Setup Deposit (50% - required before activation), Setup Balance, Monthly,
--             Milestone, Change Order
--   Status1 : Draft, Approved, Sent, Partially Paid, Paid, Void
--   Paid1 / Balance1 are kept in sync by PHP when a payment is recorded
CREATE TABLE IF NOT EXISTS `cfo_invoices_tb1` (
    `INVid1`      INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`        INT NOT NULL,
    `CTRid1`      INT NOT NULL,
    `No1`         VARCHAR(30)    NOT NULL,               -- KAM-INV-2026-0001
    `Type1`       VARCHAR(20)    NOT NULL DEFAULT 'Monthly',
    `Period1`     VARCHAR(20)    NOT NULL,
    `Issue1`      DATE           NOT NULL,
    `Due1`        DATE           NOT NULL,
    `Total1`      DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `Paid1`       DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `Balance1`    DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `Status1`     VARCHAR(20)    NOT NULL DEFAULT 'Draft',
    `VoidReason1` VARCHAR(200)   NULL,
    `ApproveUid1` INT            NULL,
    `Sent1`       DATE           NULL,
    `INVdate1`    DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_inv_no` (`No1`),
    KEY `ix_inv_period` (`Period1`, `Status1`),
    CONSTRAINT `fk_inv_user`    FOREIGN KEY (`Uid1`)        REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_inv_ctr`     FOREIGN KEY (`CTRid1`)      REFERENCES `cgo_contracts_tb1`(`CTRid1`),
    CONSTRAINT `fk_inv_approve` FOREIGN KEY (`ApproveUid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Invoice lines. Source1 : Retainer, Hours, Milestone, One-time
--   Ref1 : what was billed ('cgo_prolines_tb1:7', 'coo_deliverables_tb1:51', 'coo_timesheets_tb1:...')
--   Source1 : Setup, Monthly, Hours, Milestone, Change Order
CREATE TABLE IF NOT EXISTS `cfo_invlines_tb1` (
    `ILNid1`       INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`         INT NOT NULL,
    `INVid1`       INT NOT NULL,
    `SRVid1`       INT            NULL,
    `Description1` VARCHAR(300)   NOT NULL,
    `Qty1`         DECIMAL(10, 2) NOT NULL DEFAULT 1.00,
    `Rate1`        DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `Amount1`      DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `Source1`      VARCHAR(20)    NOT NULL DEFAULT 'Monthly',
    `Ref1`         VARCHAR(60)    NULL,
    `ILNdate1`     DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_iln_ref` (`Ref1`),
    CONSTRAINT `fk_iln_user` FOREIGN KEY (`Uid1`)   REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_iln_inv`  FOREIGN KEY (`INVid1`) REFERENCES `cfo_invoices_tb1`(`INVid1`),
    CONSTRAINT `fk_iln_srv`  FOREIGN KEY (`SRVid1`) REFERENCES `cgo_services_tb1`(`SRVid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Payments. Method1 : Bank Transfer, Card, ACH, Wise, PayPal, SDT (Service Discount Token), Other
--   Verified = recorded by a Collection Officer (Uid1) after checking the bank/processor
CREATE TABLE IF NOT EXISTS `cfo_payments_tb1` (
    `PAYid1`      INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`        INT NOT NULL,
    `INVid1`      INT NOT NULL,
    `Paid1`       DATE           NOT NULL,
    `Amount1`     DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `Method1`     VARCHAR(20)    NOT NULL DEFAULT 'Bank Transfer',
    `Reference1`  VARCHAR(100)   NULL,
    `PAYdate1`    DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_pay_paid` (`Paid1`),
    CONSTRAINT `fk_pay_user` FOREIGN KEY (`Uid1`)   REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_pay_inv`  FOREIGN KEY (`INVid1`) REFERENCES `cfo_invoices_tb1`(`INVid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Growth Partner payout withdrawals (v1.3) (owner: CFO). One request bundles every withdrawable commission.
--    Status1 : Requested, Paid, Rejected (rejected commissions go back to the balance)
--    Method1 : Bank (Country1 PH, US, CA, AU), PayPal, USDT (Country1 = network TRC20 / ERC20 / BEP20)
--    Hint1   : bank name + LAST 4 DIGITS only, the PayPal email, or the USDT wallet address.
--              Full bank account numbers and card numbers are NEVER stored: Finance
--              confirms the full account details with the partner directly.
--    Net1 = Gross1 - Fee1 - Tax1 (Manual sec 5.6). Cutoff: Wednesday 11:59 PM US Eastern.
CREATE TABLE IF NOT EXISTS `cfo_payouts_tb1` (
    `POUid1`      INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`        INT NOT NULL,
    `PTRid1`      INT NOT NULL,
    `Gross1`      DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `Fee1`        DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `Tax1`        DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `Net1`        DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `Method1`     VARCHAR(10)    NOT NULL,
    `Country1`    VARCHAR(10)    NULL,
    `Hint1`       VARCHAR(120)   NULL,
    `Cutoff1`     DATETIME       NULL,                   -- the batch (Wednesday cutoff) it belongs to
    `Status1`     VARCHAR(20)    NOT NULL DEFAULT 'Requested',
    `ApproveUid1` INT            NULL,
    `PaidOn1`     DATETIME       NULL,                   -- when Finance paid it (Basic batch rule)
    `Reference1`  VARCHAR(60)    NULL,
    `Reason1`     VARCHAR(200)   NULL,
    `POUdate1`    DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_pou_status` (`Status1`),
    CONSTRAINT `fk_pou_user`    FOREIGN KEY (`Uid1`)        REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_pou_ptr`     FOREIGN KEY (`PTRid1`)      REFERENCES `cgo_partners_tb1`(`PTRid1`),
    CONSTRAINT `fk_pou_approve` FOREIGN KEY (`ApproveUid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Commissions AND the marketing allocation (Finance & Payment Controls).
--   Type1  : Marketing Allocation (10% of every verified setup deposit, no payee)
--            Outright   (partner: 10% of the qualifying setup deposit)
--            Uni-Level  (sponsor: 5% of the direct Co-Growth Partner's Outright)
--            Client Referral (RefCLIid1 = an existing client: 5% of the new client's first setup deposit,
--                        SDT only, spent on the setup invoices of another package; settings 'cfo.client_referral_pct')
--            Staff      (sales owner, rate in settings 'cfo.staff_commission_pct')
--   Only Setup Deposit invoices create partner commissions (none on monthly fees).
--   PayAs1 : Cash, SDT (1 SDT = US$1; partners who are also clients; never both)
--   Status1: Pending, Eligible (deposit paid + attribution valid), Approved, Paid, Rejected
--   SDT balance = Paid SDT commissions - payments with Method1 = 'SDT' (no token table)
CREATE TABLE IF NOT EXISTS `cfo_commissions_tb1` (
    `COMid1`      INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`        INT NOT NULL,
    `INVid1`      INT NOT NULL,
    `Type1`       VARCHAR(25)    NOT NULL DEFAULT 'Outright',
    `PayeeUid1`   INT            NULL,
    `PTRid1`      INT            NULL,
    `RefCLIid1`   INT            NULL,                   -- client receiving a Client Referral credit (v1.4)
    `Amount1`     DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `PayAs1`      VARCHAR(10)    NOT NULL DEFAULT 'Cash',
    `Status1`     VARCHAR(20)    NOT NULL DEFAULT 'Pending',
    `Reason1`     VARCHAR(200)   NULL,
    `ApproveUid1` INT            NULL,
    `PaidOn1`     DATE           NULL,
    `POUid1`      INT            NULL,                   -- payout withdrawal it was paid in (v1.3)
    `COMdate1`    DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_com_status` (`Status1`),
    CONSTRAINT `fk_com_user`    FOREIGN KEY (`Uid1`)        REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_com_inv`     FOREIGN KEY (`INVid1`)      REFERENCES `cfo_invoices_tb1`(`INVid1`),
    CONSTRAINT `fk_com_payee`   FOREIGN KEY (`PayeeUid1`)   REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_com_ptr`     FOREIGN KEY (`PTRid1`)      REFERENCES `cgo_partners_tb1`(`PTRid1`),
    CONSTRAINT `fk_com_refcli`  FOREIGN KEY (`RefCLIid1`)   REFERENCES `cgo_clients_tb1`(`CLIid1`),
    CONSTRAINT `fk_com_approve` FOREIGN KEY (`ApproveUid1`) REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_com_payout`  FOREIGN KEY (`POUid1`)      REFERENCES `cfo_payouts_tb1`(`POUid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Expenses AND payables in one table (a bill = an expense with Status1 'Unpaid').
--   Category1 : Delivery Payroll, Admin Payroll, Sales & Marketing, Tools & Software,
--               Cloud & AI, Rent & Utilities, Contractors, Client Third-Party Costs,
--               Corporate Giving, Taxes & Fees, Other
--   Every expense needs a business purpose (Notes1) + supporting file (files_tb1)
--   Status1   : Unpaid, Scheduled, Paid
CREATE TABLE IF NOT EXISTS `cfo_expenses_tb1` (
    `EXPid1`      INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`        INT NOT NULL,
    `Period1`     VARCHAR(20)    NOT NULL,
    `Date1`       DATE           NOT NULL,
    `Category1`   VARCHAR(30)    NOT NULL DEFAULT 'Other',
    `Delivery1`   TINYINT(1)     NOT NULL DEFAULT 0,     -- cost of delivery (gross margin)
    `Vendor1`     VARCHAR(150)   NULL,
    `Amount1`     DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `Due1`        DATE           NULL,
    `Status1`     VARCHAR(20)    NOT NULL DEFAULT 'Paid',
    `Notes1`      VARCHAR(300)   NULL,
    `EXPdate1`    DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_exp_period` (`Period1`, `Category1`),
    KEY `ix_exp_due` (`Status1`, `Due1`),
    CONSTRAINT `fk_exp_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bank balances (latest row per account = current cash)
CREATE TABLE IF NOT EXISTS `cfo_bank_tb1` (
    `BNKid1`     INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`       INT NOT NULL,
    `Account1`   VARCHAR(100)   NOT NULL,
    `AsOf1`      DATE           NOT NULL,
    `Balance1`   DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `BNKdate1`   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_bnk_asof` (`Account1`, `AsOf1`),
    CONSTRAINT `fk_bnk_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Budget per expense category per month
CREATE TABLE IF NOT EXISTS `cfo_budget_tb1` (
    `BUDid1`     INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`       INT NOT NULL,
    `Period1`    VARCHAR(20)    NOT NULL,
    `Category1`  VARCHAR(30)    NOT NULL,
    `Amount1`    DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `BUDdate1`   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_bud_period` (`Period1`, `Category1`),
    CONSTRAINT `fk_bud_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Blended hourly cost per division (project margin without exposing salaries)
CREATE TABLE IF NOT EXISTS `cfo_rates_tb1` (
    `RATid1`       INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`         INT NOT NULL,
    `Division1`    VARCHAR(10)    NOT NULL,
    `HourlyCost1`  DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `Effective1`   DATE           NOT NULL,
    `RATdate1`     DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_rat_div` (`Division1`, `Effective1`),
    CONSTRAINT `fk_rat_user` FOREIGN KEY (`Uid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ############################################################################
-- CTO SYSTEM - System Control  [owner: CTO]
-- ############################################################################

-- SYSTEMS REGISTER - one table for three registers (no duplicates):
--   * Approved Software & AI List ............ KT-IT-002 sec 2-3 (reviewed every 3 months)
--   * Record of systems holding personal data  KT-IT-004 sec 2 (DPO)
--   * Critical systems, tiers, RTO/RPO, backup KT-IT-006 sec 1-2
--   Category1 : Software, AI, Platform, Internal System, Client System
--   Status1   : Proposed, Approved, In Use, Degraded, Down, Retired, Rejected
--   DataClass1: highest data class allowed (Restricted, Confidential, Internal, Public)
--   Login1 / Secret1 : admin login or API key of the tool - Secret1 ENCRYPTED (vault)
--   BackupUid1: second person who can run and restore it (key-person rule, Tier 1)
CREATE TABLE IF NOT EXISTS `cto_systems_tb1` (
    `SYSid1`      INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`        INT NOT NULL,
    `Name1`       VARCHAR(100)   NOT NULL,               -- GoHighLevel, Whop, Claude...
    `Category1`   VARCHAR(20)    NOT NULL DEFAULT 'Software',
    `Purpose1`    VARCHAR(200)   NULL,
    `Plan1`       VARCHAR(100)   NULL,                   -- approved plan, e.g. 'Team / Enterprise'
    `CLIid1`      INT            NULL,                   -- client system (P05/P06) if any
    `OwnerUid1`   INT            NULL,                   -- business / system owner
    `BackupUid1`  INT            NULL,
    `DataClass1`  VARCHAR(15)    NOT NULL DEFAULT 'Internal',
    `PersonalData1` TINYINT(1)   NOT NULL DEFAULT 0,
    `Location1`   VARCHAR(100)   NULL,                   -- where data is stored (provider / region)
    `Retention1`  VARCHAR(100)   NULL,
    `Tier1`       TINYINT        NULL,                   -- 1 or 2 (KT-IT-006)
    `Rto1`        VARCHAR(30)    NULL,                   -- e.g. '4 hours'
    `Rpo1`        VARCHAR(30)    NULL,                   -- e.g. '24 hours'
    `Backup1`     VARCHAR(200)   NULL,                   -- method + frequency + kept for
    `RestoreRef1` VARCHAR(300)   NULL,                   -- link to restore steps
    `Mfa1`        TINYINT(1)     NOT NULL DEFAULT 0,
    `Login1`      VARCHAR(150)   NULL,                   -- admin username / key name (not secret)
    `Secret1`     VARCHAR(1000)  NULL,                   -- ENCRYPTED password / API key
    `Rotated1`    DATE           NULL,                   -- last rotation (yearly / holder leaves)
    `Checked1`    DATETIME       NULL,
    `CheckOk1`    TINYINT(1)     NULL,
    `Review1`     DATE           NULL,                   -- next review date
    `Renewal1`    DATE           NULL,
    `Cost1`       DECIMAL(18, 2) NOT NULL DEFAULT 0.00,  -- monthly
    `Status1`     VARCHAR(20)    NOT NULL DEFAULT 'Proposed',
    `SYSdate1`    DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_sys_cat` (`Category1`, `Status1`),
    CONSTRAINT `fk_sys_user`   FOREIGN KEY (`Uid1`)       REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_sys_cli`    FOREIGN KEY (`CLIid1`)     REFERENCES `cgo_clients_tb1`(`CLIid1`),
    CONSTRAINT `fk_sys_owner`  FOREIGN KEY (`OwnerUid1`)  REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_sys_backup` FOREIGN KEY (`BackupUid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- GHL sub-accounts. Status1 : Setup, Live, Paused, Closed
CREATE TABLE IF NOT EXISTS `cto_ghl_tb1` (
    `GHLid1`     INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`       INT NOT NULL,
    `CLIid1`     INT NOT NULL,
    `Location1`  VARCHAR(50)    NOT NULL,                -- GHL location id
    `Name1`      VARCHAR(150)   NOT NULL,
    `Snapshot1`  VARCHAR(100)   NULL,
    `Plan1`      VARCHAR(50)    NULL,
    `Checklist1` TEXT           NULL,                    -- JSON setup checklist
    `Live1`      DATE           NULL,
    `Closed1`    DATE           NULL,
    `Cost1`      DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `Status1`    VARCHAR(20)    NOT NULL DEFAULT 'Setup',
    `GHLdate1`   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_ghl_location` (`Location1`),
    CONSTRAINT `fk_ghl_user` FOREIGN KEY (`Uid1`)   REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_ghl_cli`  FOREIGN KEY (`CLIid1`) REFERENCES `cgo_clients_tb1`(`CLIid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Assets = KT-ONB-005 Digital Asset & Access Inventory + KAM devices.
--   Type1    : Domain, Hosting, DNS, Website, Email, Social, Ad Account, Analytics, CRM,
--              Software, Laptop, Phone, Security Key, Other
--   OwnedBy1 : Client, KAM     Status1 : Active, Expiring, Expired, Lost, Wiped, Retired
--   Access1  : Invitation (preferred) or Shared Login (client cannot invite; kept in vault)
--   Mfa1     : On, Off, Client Phone (process agreed with client), N/A
--   Login1 / Secret1 : shared login username + ENCRYPTED password / recovery codes (ERP vault).
--              Reveal: CTO/IT, or staff allocated to an active project of that client; MFA + audit.
--              Wiped (Secret1 = NULL) 30 days after the contract ends (Disposal).
--   Checklist1 (devices): JSON {encryption, screenLock5min, autoUpdates, antivirus, wipedOn}
CREATE TABLE IF NOT EXISTS `cto_assets_tb1` (
    `ASTid1`      INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`        INT NOT NULL,
    `CLIid1`      INT            NULL,                   -- NULL = KAM's own asset
    `Type1`       VARCHAR(20)    NOT NULL DEFAULT 'Other',
    `Name1`       VARCHAR(150)   NOT NULL,
    `Provider1`   VARCHAR(100)   NULL,
    `OwnedBy1`    VARCHAR(10)    NOT NULL DEFAULT 'Client',
    `Url1`        VARCHAR(300)   NULL,
    `Renewal1`    DATE           NULL,
    `AutoRenew1`  TINYINT(1)     NOT NULL DEFAULT 0,
    `Cost1`       DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `Access1`     VARCHAR(15)    NULL,
    `Mfa1`        VARCHAR(15)    NULL,
    `Login1`      VARCHAR(150)   NULL,
    `Secret1`     VARCHAR(1000)  NULL,                   -- ENCRYPTED
    `Rotated1`    DATE           NULL,
    `Checklist1`  TEXT           NULL,
    `Status1`     VARCHAR(20)    NOT NULL DEFAULT 'Active',
    `ASTdate1`    DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_ast_renewal` (`Renewal1`),
    CONSTRAINT `fk_ast_user` FOREIGN KEY (`Uid1`)   REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_ast_cli`  FOREIGN KEY (`CLIid1`) REFERENCES `cgo_clients_tb1`(`CLIid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ACCESS REGISTER (KT-IT-003): who has access to what outside the ERP, incl. devices issued.
-- Drives offboarding (revoke every Active row) and the quarterly access review.
--   Ref1    : 'cto_ghl_tb1:4', 'cto_assets_tb1:9', 'cto_systems_tb1:2'
--   Level1  : Owner, Admin, Manager, Editor, Advertiser, User, Read-only, Assigned (device)
--   Expires1: extra access granted for a set period
--   Status1 : Active, Revoked      Records kept 3 years (KT-IT-003 sec 4)
CREATE TABLE IF NOT EXISTS `cto_access_tb1` (
    `ACCid1`       INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`         INT NOT NULL,
    `HolderUid1`   INT          NULL,                    -- staff user, or ...
    `HolderEmail1` VARCHAR(100) NULL,                    -- ... an outside email
    `Ref1`         VARCHAR(60)  NOT NULL,
    `Level1`       VARCHAR(30)  NULL,
    `Expires1`     DATE         NULL,
    `Status1`      VARCHAR(20)  NOT NULL DEFAULT 'Active',
    `Revoked1`     DATETIME     NULL,
    `ACCdate1`     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_acc_holder` (`HolderUid1`, `Status1`),
    KEY `ix_acc_ref` (`Ref1`),
    CONSTRAINT `fk_acc_user`   FOREIGN KEY (`Uid1`)       REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_acc_holder` FOREIGN KEY (`HolderUid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- SECURITY, PRIVACY & CONTINUITY REGISTER - one table (KT-IT-001/003/004/005/006):
--   Kind1     : Incident, Vulnerability, Control, Maintenance, Exception, DSR, Disposal
--   Code1     : INC-YYYY-### (incidents), EXC-, DSR-, DSP- prefixes for the others
--   Severity1 : Incident S1 Critical, S2 High, S3 Medium, S4 Low (stored as Critical/High/
--               Medium/Low); Exception risk Low/Medium/High (High needs CEO)
--   Type1     : Incident -> Outage, Security, Data Breach, Integration, Lost Device
--               Maintenance -> Monitoring, Patch, Backup Check, Restore Test, Vault Key Recovery
--                 Test, DR Exercise, Tabletop, Continuity Drill, Bug Fix
--               DSR -> Access, Correct, Delete, Object, Forwarded to Client
--   PersonalData1 : Yes, No, Unknown (Yes -> DPO; NPC 72-hour clock starts at Opened1)
--   Severity1 : Critical, High, Medium, Low
--   Status1   : Incident/Vulnerability -> Open, Investigating, Contained, Resolved, Closed
--               Control -> Pass, Fail, Pending      Maintenance -> Done, Failed
--               Exception -> Requested, Approved, Rejected, Expired
--               DSR -> Received, Verified, Answered, Forwarded      Disposal -> Approved, Done
--   Opened1   : opened / found / last checked      Resolved1 : resolved / fixed
CREATE TABLE IF NOT EXISTS `cto_security_tb1` (
    `SECid1`      INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `Uid1`        INT NOT NULL,
    `Kind1`       VARCHAR(20)  NOT NULL DEFAULT 'Incident',
    `Code1`       VARCHAR(20)  NULL,
    `Title1`      VARCHAR(200) NOT NULL,
    `Severity1`   VARCHAR(10)  NULL,
    `Type1`       VARCHAR(20)  NULL,                     -- Outage, Security, Data, Integration
    `Source1`     VARCHAR(20)  NULL,                     -- Monitoring, QA Escalation, Staff, Client
    `Ref1`        VARCHAR(60)  NULL,                     -- e.g. 'coo_defects_tb1:88'
    `CLIid1`      INT          NULL,
    `OwnerUid1`   INT          NULL,
    `ApproveUid1` INT          NULL,                     -- exception / disposal approver
    `PersonalData1` VARCHAR(10) NULL,
    `Opened1`     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,  -- reported / learned of / due from
    `Contained1`  DATETIME     NULL,
    `Resolved1`   DATETIME     NULL,
    `ClientNotified1`   DATETIME NULL,
    `NpcNotified1`      DATETIME NULL,
    `SubjectsNotified1` DATETIME NULL,
    `Reviewed1`   DATETIME     NULL,                     -- post-incident review held
    `Due1`        DATE         NULL,                     -- DSR reply / exception end / next test
    `Status1`     VARCHAR(20)  NOT NULL DEFAULT 'Open',
    `Notes1`      TEXT         NULL,                     -- root cause / actions / details
    `SECdate1`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY `ix_sec_kind` (`Kind1`, `Status1`),
    UNIQUE KEY `uq_sec_code` (`Code1`),
    CONSTRAINT `fk_sec_user`  FOREIGN KEY (`Uid1`)      REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_sec_cli`   FOREIGN KEY (`CLIid1`)    REFERENCES `cgo_clients_tb1`(`CLIid1`),
    CONSTRAINT `fk_sec_owner` FOREIGN KEY (`OwnerUid1`) REFERENCES `users_tb1`(`Uid1`),
    CONSTRAINT `fk_sec_approve` FOREIGN KEY (`ApproveUid1`) REFERENCES `users_tb1`(`Uid1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ============================================================================
-- CEO EXECUTIVE FUNNEL VIEW (Combines all 5 Pillars by Period1)
--   Fixed: (1) only the LATEST row per pillar per period is used, so two
--   submissions can never double the numbers; (2) periods come from all five
--   pillars, so a period still shows before the CFO submits.
-- ============================================================================
CREATE OR REPLACE VIEW `vw_ceo_dashboard1` AS
SELECT
    p.`Period1`,
    -- Growth Funnel (CGO)
    g.`NetNewRev1`,
    g.`PipelineRatio1`,
    g.`WinRatePct1`,
    g.`LtvCacRatio1`,
    g.`NRRPct1`,
    -- Operations Funnel (COO)
    o.`OTDPct1`,
    o.`UtilizationPct1`,
    o.`CSATScore1`,
    o.`VendorRiskAlerts1`,
    -- Finance Funnel (CFO)
    f.`CashOnHand1`,
    f.`RunwayMonths1`,
    f.`GrossMarginPct1`,
    f.`EBITDA1`,
    f.`ForecastBase1`,
    -- People Funnel (CHRO)
    h.`ActualHeadcount1`,
    h.`PlannedHeadcount1`,
    h.`RegretTurnoverPct1`,
    h.`RevPerEmployee1`,
    h.`ENPSScore1`,
    -- Tech Funnel (CTO)
    t.`AvailabilityPct1`,
    t.`CriticalIncidents1`,
    t.`OnTimeFeaturePct1`,
    t.`OpenCritVulns1`,
    t.`CloudSpend1`
FROM (
          SELECT `Period1` FROM `cgo_tb1`
    UNION SELECT `Period1` FROM `coo_tb1`
    UNION SELECT `Period1` FROM `cfo_tb1`
    UNION SELECT `Period1` FROM `chro_tb1`
    UNION SELECT `Period1` FROM `cto_tb1`
) p
LEFT JOIN (SELECT x.* FROM (SELECT c.*, ROW_NUMBER() OVER (PARTITION BY c.`Period1` ORDER BY c.`CGOdate1` DESC, c.`CGOid1` DESC) AS rn FROM `cgo_tb1` c) x WHERE x.rn = 1) g
       ON g.`Period1` = p.`Period1`
LEFT JOIN (SELECT x.* FROM (SELECT c.*, ROW_NUMBER() OVER (PARTITION BY c.`Period1` ORDER BY c.`COOdate1` DESC, c.`COOid1` DESC) AS rn FROM `coo_tb1` c) x WHERE x.rn = 1) o
       ON o.`Period1` = p.`Period1`
LEFT JOIN (SELECT x.* FROM (SELECT c.*, ROW_NUMBER() OVER (PARTITION BY c.`Period1` ORDER BY c.`CFOdate1` DESC, c.`CFOid1` DESC) AS rn FROM `cfo_tb1` c) x WHERE x.rn = 1) f
       ON f.`Period1` = p.`Period1`
LEFT JOIN (SELECT x.* FROM (SELECT c.*, ROW_NUMBER() OVER (PARTITION BY c.`Period1` ORDER BY c.`CHROdate1` DESC, c.`CHROid1` DESC) AS rn FROM `chro_tb1` c) x WHERE x.rn = 1) h
       ON h.`Period1` = p.`Period1`
LEFT JOIN (SELECT x.* FROM (SELECT c.*, ROW_NUMBER() OVER (PARTITION BY c.`Period1` ORDER BY c.`CTOdate1` DESC, c.`CTOid1` DESC) AS rn FROM `cto_tb1` c) x WHERE x.rn = 1) t
       ON t.`Period1` = p.`Period1`;

-- ============================================================================
-- CONTRACT LOOKUP VIEW - a contract with its client, owner and CFO activation
--   (read-only helper so no system copies CLIid1 onto contracts, projects or invoices)
--   Activation1 : status of the latest ACTIVATION task (NULL = not requested yet)
-- ============================================================================
CREATE OR REPLACE VIEW `vw_contracts1` AS
SELECT
    ct.`CTRid1`,
    ct.`No1`,
    ct.`PROid1`,
    d.`DEALid1`,
    c.`CLIid1`,
    c.`Company1`,
    c.`AcctUid1`,
    d.`OwnerUid1`,
    d.`PTRid1`,
    ct.`Start1`,
    ct.`End1`,
    ct.`Setup1`,
    ct.`DownPct1`,
    ct.`BalanceDue1`,
    ct.`MRR1`,
    ct.`MonthlyStart1`,
    ct.`Total1`,
    ct.`Cadence1`,
    ct.`Frequency1`,
    ct.`Terms1`,
    ct.`Signed1`,
    ct.`Status1`,
    ct.`EndReason1`,
    (SELECT t.`Status1` FROM `tasks_tb1` t
      WHERE t.`Type1` = 'ACTIVATION'
        AND t.`Ref1` = CONCAT('cgo_contracts_tb1:', ct.`CTRid1`)
      ORDER BY t.`TSKid1` DESC LIMIT 1) AS `Activation1`
FROM `cgo_contracts_tb1` ct
JOIN `cgo_proposals_tb1` p ON p.`PROid1`  = ct.`PROid1`
JOIN `cgo_deals_tb1`     d ON d.`DEALid1` = p.`DEALid1`
JOIN `cgo_clients_tb1`   c ON c.`CLIid1`  = d.`CLIid1`;

-- ============================================================================
-- END. Tables: 1 users + 5 pillar KPI + 7 shared + 9 CGO + 10 CHRO + 8 COO
--              + 9 CFO + 5 CTO = 54 tables, 2 views  (v1.4)
-- ============================================================================
