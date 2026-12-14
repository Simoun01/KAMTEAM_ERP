-- ============================================================================
-- ERP_num2020 v1.7 - BIWEEKLY INVOICES and NO SETUP DEPOSIT: the payment option on a proposal
--   Back up first. Safe to run more than once.
--   * cgo_proposals_tb1.Frequency1  : Monthly (or NULL) or Biweekly = two invoices a month, half of the monthly fee each
--   * cgo_proposals_tb1.SetupParts1 : no setup deposit; the setup fee is divided over the first N biweekly invoices
-- ============================================================================
ALTER TABLE `cgo_proposals_tb1` ADD COLUMN IF NOT EXISTS `Frequency1` VARCHAR(20) NULL AFTER `Decided1`;
ALTER TABLE `cgo_proposals_tb1` ADD COLUMN IF NOT EXISTS `SetupParts1` INT NULL AFTER `Frequency1`;
