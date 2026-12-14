-- ============================================================================
-- ERP_num2020 v1.4 - Client referral code and service credit
--   Run after the other 2026-12-11 / 2026-12-12 scripts. Back up first. Safe to run more than once.
--   * A client's referral code is its client code (CL-0101): no new code column.
--   * cgo_deals_tb1.RefCLIid1       : the existing client who referred this new client
--   * cfo_commissions_tb1.RefCLIid1 : the client who receives a 'Client Referral' credit (SDT, never cash)
--   * cfo.client_referral_pct = 5   : % of the new client's paid setup deposit
-- ============================================================================
ALTER TABLE `cgo_deals_tb1` ADD COLUMN IF NOT EXISTS `RefCLIid1` INT NULL AFTER `PTRid1`;
ALTER TABLE `cgo_deals_tb1` ADD CONSTRAINT `fk_deal_refcli` FOREIGN KEY IF NOT EXISTS `fk_deal_refcli` (`RefCLIid1`) REFERENCES `cgo_clients_tb1`(`CLIid1`);

ALTER TABLE `cfo_commissions_tb1` ADD COLUMN IF NOT EXISTS `RefCLIid1` INT NULL AFTER `PTRid1`;
ALTER TABLE `cfo_commissions_tb1` ADD CONSTRAINT `fk_com_refcli` FOREIGN KEY IF NOT EXISTS `fk_com_refcli` (`RefCLIid1`) REFERENCES `cgo_clients_tb1`(`CLIid1`);

INSERT INTO `settings_tb1` (`Uid1`, `Key1`, `Value1`)
SELECT COALESCE((SELECT MIN(`Uid1`) FROM `users_tb1` WHERE `Utype1` = 'CFO'), (SELECT MIN(`Uid1`) FROM `users_tb1`)), 'cfo.client_referral_pct', '5'
  FROM DUAL
 WHERE NOT EXISTS (SELECT 1 FROM `settings_tb1` WHERE `Key1` = 'cfo.client_referral_pct');
