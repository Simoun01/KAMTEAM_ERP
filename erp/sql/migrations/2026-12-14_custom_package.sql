-- ============================================================================
-- ERP_num2020 v1.6 - CUSTOM PACKAGE: a package with its own name, prices and inclusions for one client
--   Back up first. Safe to run more than once.
--   * cgo_prolines_tb1.PkgName1  : the name of the custom package on this proposal (NULL = catalog package)
--   * cgo_prolines_tb1.Includes1 : what this line includes, JSON list (Setup line = setup, Monthly line = monthly)
--   * cgo_services_tb1 'CUSTOM'  : the catalog entry every custom package uses. It has no list price.
--   * coo.workstreams.CUSTOM     : first tasks when the proposal lists no inclusions
-- ============================================================================
ALTER TABLE `cgo_prolines_tb1` ADD COLUMN IF NOT EXISTS `PkgName1` VARCHAR(100) NULL AFTER `Description1`;
ALTER TABLE `cgo_prolines_tb1` ADD COLUMN IF NOT EXISTS `Includes1` TEXT NULL AFTER `PkgName1`;

SET @uid := COALESCE((SELECT MIN(`Uid1`) FROM `users_tb1` WHERE `Utype1` = 'CGO'), (SELECT MIN(`Uid1`) FROM `users_tb1`));

INSERT INTO `cgo_services_tb1` (`Uid1`, `Code1`, `Name1`, `Setup1`, `Monthly1`, `Division1`, `Includes1`, `Active1`)
SELECT @uid, 'CUSTOM', 'Custom Package', 0.00, 0.00, 'BIZSYS', NULL, 1
  FROM DUAL
 WHERE NOT EXISTS (SELECT 1 FROM `cgo_services_tb1` WHERE `Code1` = 'CUSTOM');

INSERT INTO `settings_tb1` (`Uid1`, `Key1`, `Value1`)
SELECT @uid, 'coo.workstreams.CUSTOM', '{"Setup":["Requirements","Build and setup","Testing","Handover"],"Monthly":["Maintenance","Reporting"]}'
  FROM DUAL
 WHERE NOT EXISTS (SELECT 1 FROM `settings_tb1` WHERE `Key1` = 'coo.workstreams.CUSTOM');
