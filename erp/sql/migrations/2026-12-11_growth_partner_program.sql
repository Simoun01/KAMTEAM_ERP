-- ============================================================================
-- ERP_num2020 v1.3 - Growth Partner Program (migration from v1.2)
--   Brings the KAM Growth Partnership Program (Manual v1.7) into the ERP:
--     * partner term / time limit (Basic, Standard, Unlimited) - Manual sec 4
--     * Standard plan payments (US$100) verified by Finance       - Manual sec 4.2
--     * ID verification (KYC) before the first payout             - Manual sec 5
--     * payout withdrawals (US$100 minimum, Wednesday cutoff)     - Manual sec 5
--     * the PARTNER role and its own Partner portal (/erp/partner/)
--   Run ONCE on an existing v1.2 database. A fresh install uses
--   ERP_num2020_Full_Schema.sql, which already contains all of this.
--   Back up first:  mysqldump ERP_num2020 cgo_partners_tb1 cfo_commissions_tb1 > before_v13.sql
-- ============================================================================

-- 1. Partner term, plan, portal login and KYC on the partner record (owner: CGO).
--    Tier1    : NULL (no plan yet), Basic, Standard, Unlimited (KAM staff only, never expires)
--    Expires1 : end of the current term. Grace after it: Basic 7 days, Standard 30 days.
--               The term state (none / active / grace / terminated) is computed, never stored.
--    Kyc1     : None, Submitted, Approved, Rejected (Government ID in files_tb1, Restricted)
ALTER TABLE `cgo_partners_tb1`
  ADD COLUMN `PortalUid1`   INT          NULL                  AFTER `Phone1`,
  ADD COLUMN `Tier1`        VARCHAR(20)  NULL                  AFTER `PortalUid1`,
  ADD COLUMN `Activated1`   DATETIME     NULL                  AFTER `Tier1`,
  ADD COLUMN `Expires1`     DATETIME     NULL                  AFTER `Activated1`,
  ADD COLUMN `Kyc1`         VARCHAR(20)  NOT NULL DEFAULT 'None' AFTER `Expires1`,
  ADD COLUMN `KycUid1`      INT          NULL                  AFTER `Kyc1`,
  ADD COLUMN `KycDate1`     DATETIME     NULL                  AFTER `KycUid1`,
  ADD UNIQUE KEY `uq_ptr_portal` (`PortalUid1`),
  ADD KEY `ix_ptr_expires` (`Expires1`),
  ADD CONSTRAINT `fk_ptr_portal` FOREIGN KEY (`PortalUid1`) REFERENCES `users_tb1`(`Uid1`),
  ADD CONSTRAINT `fk_ptr_kyc`    FOREIGN KEY (`KycUid1`)    REFERENCES `users_tb1`(`Uid1`);

-- 2. Term ledger: every change to a partner's term, and every Standard plan payment.
--    Written only through erp/shared/partner_program.php (CGO activation, CFO deposit and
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

-- 3. Payout withdrawals (owner: CFO). One request bundles every withdrawable commission.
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

-- 4. A commission belongs to at most one payout.
ALTER TABLE `cfo_commissions_tb1`
  ADD COLUMN `POUid1` INT NULL AFTER `PaidOn1`,
  ADD CONSTRAINT `fk_com_payout` FOREIGN KEY (`POUid1`) REFERENCES `cfo_payouts_tb1`(`POUid1`);

-- 5. What each service package includes (client portal SERVICES tab). JSON:
--    {"setup": ["..."], "monthly": ["..."]}  - from the Contract Pack service schedules.
ALTER TABLE `cgo_services_tb1`
  ADD COLUMN `Includes1` TEXT NULL AFTER `Division1`;

UPDATE `cgo_services_tb1` SET `Includes1` = '{"setup":["Google Search Console and GA4","Google Business Profile optimization, where eligible","Technical SEO audit and agreed fixes","Keyword and competitor research","On-page optimization for up to 10 pages","Sitemap, indexing, and schema configuration","Internal linking and performance improvement","Final SEO report and handover"],"monthly":["Monitoring","Reporting","Content optimization","Technical maintenance"]}' WHERE `Code1` = 'P01';
UPDATE `cgo_services_tb1` SET `Includes1` = '{"setup":["Complete technical Google SEO setup","Search Console, GA4, and tracking","Keyword research and competitor analysis","On-page optimization for up to 10 pages","Schema markup and structured data","Content optimization for AI-generated answers","Business entity and online presence optimization","AI search visibility baseline and monitoring setup","Final audit report and optimization roadmap"],"monthly":["Defined ongoing technical monitoring","Content improvement","AI visibility checks","Performance analysis","Reporting"]}' WHERE `Code1` = 'P02';
UPDATE `cgo_services_tb1` SET `Includes1` = '{"setup":["Website development","SEO / AEO / GEO","Landing page / sales funnel","Email and SMS automation","CRM setup and pipeline configuration","Lead nurturing"],"monthly":["Basic CRM maintenance","Workflow monitoring and troubleshooting","CRM and marketing automation management","Dedicated GHL system management"]}' WHERE `Code1` = 'P03';
UPDATE `cgo_services_tb1` SET `Includes1` = '{"setup":["Complete digital marketing strategy","Professional business website","Google SEO and Search Console setup","Google Business Profile optimization, if eligible","Google Ads and Meta Ads setup","Social media branding and account optimization","GHL CRM, pipelines, and lead management","Email and SMS marketing automation","AI lead qualification and automation follow-up"],"monthly":["Ongoing SEO","Google and Meta Ads management","Defined social media content production","Email marketing","CRM monitoring","Reporting","Optimization"]}' WHERE `Code1` = 'P04';
UPDATE `cgo_services_tb1` SET `Includes1` = '{"setup":["Planning, software development, testing, and deployment","Business operations dashboard","Employee and user management","Role-based permissions","Workflow and task automation","Client and customer management","Internal reporting and analytics","Database and API integration","Basic security controls","Deployment and administrator training"],"monthly":["Routine monitoring","Security patches","Bug fixes","Backup oversight","Limited technical support"]}' WHERE `Code1` = 'P05';
UPDATE `cgo_services_tb1` SET `Includes1` = '{"setup":["System planning and architecture","Digital marketing, CRM, and automation","Network marketing and commission system","Member and administrator dashboards","Database and integrations","Testing, deployment, and training"],"monthly":["Routine system monitoring","Backup oversight","Security patches","Bug fixes","Limited technical support"]}' WHERE `Code1` = 'P06';

-- 6. Existing Active partners start a Basic term today (3 months), recorded in the ledger.
--    (Partners with no plan yet keep Tier1 NULL until CGO activates them.)
UPDATE `cgo_partners_tb1` SET `Tier1` = 'Basic', `Activated1` = NOW(), `Expires1` = DATE_ADD(NOW(), INTERVAL 3 MONTH)
 WHERE `Status1` = 'Active' AND `Tier1` IS NULL;
INSERT INTO `cgo_partner_terms_tb1` (`Uid1`, `PTRid1`, `Kind1`, `Tier1`, `Ref1`, `Before1`, `After1`, `Status1`, `Note1`)
SELECT p.`Uid1`, p.`PTRid1`, 'Activation', 'Basic', 'migration:v1.3', NULL, p.`Expires1`, 'Applied', 'Basic term started by the v1.3 migration'
  FROM `cgo_partners_tb1` p
 WHERE p.`Tier1` = 'Basic' AND NOT EXISTS (SELECT 1 FROM `cgo_partner_terms_tb1` t WHERE t.`PTRid1` = p.`PTRid1`);

-- 7. Program settings (settings_tb1, owner CGO / CFO). Values are strings.
INSERT IGNORE INTO `settings_tb1` (`Key1`, `Value1`, `Uid1`)
SELECT k.`Key1`, k.`Value1`, (SELECT MIN(`Uid1`) FROM `users_tb1` WHERE `Utype1` = 'CGO')
  FROM (SELECT 'cgo.standard_plan_fee' AS `Key1`, '100.00' AS `Value1`
        UNION ALL SELECT 'cfo.payout_min', '100.00') k;

-- 8. Users: the PARTNER role (Utype1) - Partner portal only (/erp/partner/), MFA optional like CLIENT.
--    No table change: users_tb1.Utype1 is VARCHAR. Permission key: partner.access.
--    New staff key cfo.payouts.manage (pay partner payouts, open / close the payout window): CFO role default.
--    Existing CFO accounts get it here (new accounts get it from ROLE_DEFAULTS).
UPDATE `users_tb1`
   SET `Upermission1` = JSON_ARRAY_APPEND(COALESCE(NULLIF(`Upermission1`, ''), '[]'), '$', 'cfo.payouts.manage')
 WHERE `Utype1` = 'CFO' AND JSON_CONTAINS(COALESCE(NULLIF(`Upermission1`, ''), '[]'), '"cfo.payouts.manage"') = 0;
