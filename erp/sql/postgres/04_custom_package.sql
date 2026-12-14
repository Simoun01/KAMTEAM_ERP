-- ============================================================================
-- KAM TEAM ERP - PostgreSQL / Supabase
-- CUSTOM PACKAGE: a package with its own name, prices and inclusions for one client.
-- Run once, after 03_online_support.sql and BEFORE the new program files go online. Safe to run again.
-- It adds two empty columns and two rows; nothing that exists is changed.
-- ============================================================================
BEGIN;

ALTER TABLE "cgo_prolines_tb1" ADD COLUMN IF NOT EXISTS "PkgName1" VARCHAR(100) NULL;  -- name of the custom package (empty = catalog package)
ALTER TABLE "cgo_prolines_tb1" ADD COLUMN IF NOT EXISTS "Includes1" TEXT NULL;         -- what the line includes, JSON list

INSERT INTO "cgo_services_tb1" ("Uid1", "Code1", "Name1", "Setup1", "Monthly1", "Division1", "Includes1", "Active1")
SELECT COALESCE((SELECT MIN("Uid1") FROM "users_tb1" WHERE "Utype1" = 'CGO'), (SELECT MIN("Uid1") FROM "users_tb1")), 'CUSTOM', 'Custom Package', 0.00, 0.00, 'BIZSYS', NULL, 1
 WHERE NOT EXISTS (SELECT 1 FROM "cgo_services_tb1" WHERE "Code1" = 'CUSTOM');

INSERT INTO "settings_tb1" ("Uid1", "Key1", "Value1")
SELECT COALESCE((SELECT MIN("Uid1") FROM "users_tb1" WHERE "Utype1" = 'CGO'), (SELECT MIN("Uid1") FROM "users_tb1")), 'coo.workstreams.CUSTOM',
       '{"Setup":["Requirements","Build and setup","Testing","Handover"],"Monthly":["Maintenance","Reporting"]}'
 WHERE NOT EXISTS (SELECT 1 FROM "settings_tb1" WHERE "Key1" = 'coo.workstreams.CUSTOM');

COMMIT;

SELECT "Code1", "Name1", 'READY' AS "Result" FROM "cgo_services_tb1" WHERE "Code1" = 'CUSTOM';
