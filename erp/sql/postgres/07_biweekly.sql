-- ============================================================================
-- KAM TEAM ERP - PostgreSQL / Supabase
-- BIWEEKLY INVOICES and NO SETUP DEPOSIT: the payment option on a proposal.
-- Run once, BEFORE the new program files go online. Safe to run again.
-- It adds two empty columns; nothing that exists is changed. Empty = the normal plan (50% deposit, then monthly).
-- ============================================================================
BEGIN;

ALTER TABLE "cgo_proposals_tb1" ADD COLUMN IF NOT EXISTS "Frequency1" VARCHAR(20) NULL;  -- Monthly or Biweekly
ALTER TABLE "cgo_proposals_tb1" ADD COLUMN IF NOT EXISTS "SetupParts1" INTEGER NULL;     -- no setup deposit: setup fee over the first N invoices

COMMIT;

SELECT 'BIWEEKLY' AS "Option", 'READY' AS "Result";
