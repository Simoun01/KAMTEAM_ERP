-- ============================================================================
-- ERP_num2020 v1.3.1 - Growth Partner quick onboarding (run after 2026-12-11_growth_partner_program.sql)
--   Partners apply online (/erp/partner/apply.html) with their government ID. The CTO or IT staff approve
--   the application once in CTO 01 USERS & ACCESS -> ACCESS TASKS; that single decision unlocks the
--   PARTNER login, verifies the partner, approves the ID and starts the 3-month Basic term.
--   No table changes. New permission key cto.partners.approve (default roles: CTO, IT) for the
--   accounts that already exist (new accounts get it from ROLE_DEFAULTS). Safe to run more than once.
-- ============================================================================
UPDATE `users_tb1`
   SET `Upermission1` = JSON_ARRAY_APPEND(COALESCE(NULLIF(`Upermission1`, ''), '[]'), '$', 'cto.partners.approve')
 WHERE `Utype1` IN ('CTO', 'IT')
   AND JSON_CONTAINS(COALESCE(NULLIF(`Upermission1`, ''), '[]'), '"cto.partners.approve"') = 0;
