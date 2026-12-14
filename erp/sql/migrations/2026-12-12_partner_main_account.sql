-- ============================================================================
-- ERP_num2020 v1.3.2 - KAM TEAM main account at the top of the Growth Partner tree (as in kt_refferal)
--   Run after 2026-12-11_growth_partner_program.sql. Safe to run more than once. No table changes.
--   KAM-PTR-000 "KAM TEAM - Main Account (Internal)": Active, Unlimited (never expires), ID approved,
--   no portal login, never earns commission (KAM does not pay itself Uni-Level).
--   * A partner who joins WITHOUT a sponsor code sits directly under it (Growth Partner).
--   * A partner who types a sponsor's number sits under that sponsor (Co-Growth Partner), at any depth.
--   * When a sponsor is terminated, its downline rolls up to the next active upline, ending here.
--   This script creates the account and moves every existing partner with no sponsor under it.
-- ============================================================================
SET @owner := COALESCE((SELECT MIN(`Uid1`) FROM `users_tb1` WHERE `Utype1` = 'CGO'), (SELECT MIN(`Uid1`) FROM `users_tb1`));

INSERT INTO `cgo_partners_tb1` (`Uid1`, `Code1`, `Name1`, `Type1`, `ParentPTRid1`, `Contact1`, `Tier1`, `Activated1`, `Expires1`,
                                `Kyc1`, `KycUid1`, `KycDate1`, `Verified1`, `Status1`)
SELECT @owner, 'KAM-PTR-000', 'KAM TEAM - Main Account (Internal)', 'Growth Partner', NULL, 'KAM TEAM', 'Unlimited', NOW(), NULL,
       'Approved', @owner, NOW(), CURDATE(), 'Active'
  FROM DUAL
 WHERE NOT EXISTS (SELECT 1 FROM `cgo_partners_tb1` WHERE `Code1` = 'KAM-PTR-000');

SET @main := (SELECT `PTRid1` FROM `cgo_partners_tb1` WHERE `Code1` = 'KAM-PTR-000');

INSERT INTO `cgo_partner_terms_tb1` (`Uid1`, `PTRid1`, `Kind1`, `Tier1`, `Ref1`, `Before1`, `After1`, `Status1`, `Note1`)
SELECT @owner, @main, 'Unlimited', 'Unlimited', 'main-account', NULL, NULL, 'Applied', 'KAM TEAM main account (internal): top of the partner tree, never expires'
  FROM DUAL
 WHERE NOT EXISTS (SELECT 1 FROM `cgo_partner_terms_tb1` WHERE `PTRid1` = @main AND `Kind1` = 'Unlimited');

-- every partner without a sponsor now hangs under the main account (Growth Partners / Agencies stay their type)
UPDATE `cgo_partners_tb1` SET `ParentPTRid1` = @main
 WHERE `ParentPTRid1` IS NULL AND `PTRid1` <> @main AND `Type1` <> 'Co-Growth Partner';

INSERT INTO `audit_tb1` (`Uid1`, `System1`, `Action1`, `Ref1`, `Before1`, `After1`)
SELECT @owner, 'cgo', 'CREATE', CONCAT('cgo_partners_tb1:', @main), NULL, '{"Code1":"KAM-PTR-000","why":"main account migration v1.3.2"}'
  FROM DUAL
 WHERE NOT EXISTS (SELECT 1 FROM `audit_tb1` WHERE `Ref1` = CONVERT(CONCAT('cgo_partners_tb1:', @main) USING utf8mb4) COLLATE utf8mb4_unicode_ci AND `Action1` = 'CREATE');
