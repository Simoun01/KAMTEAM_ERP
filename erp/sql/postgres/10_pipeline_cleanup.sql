-- ============================================================================
-- KAM TEAM ERP - PIPELINE CLEAN-UP (2026-12-28)                       PostgreSQL / Supabase
--   Run it ONCE in Supabase: SQL Editor -> New query -> paste everything -> Run. All together or not at all.
--
--   1. REMOVES the two test deals under Closed Lost: "Sample Company1" and "dascascasdc",
--      with their proposals, proposal lines, unsigned contract, tasks, notes and files. Their client records go too,
--      unless something else still uses them (then the client is kept and a NOTICE says why).
--      It stops, and changes nothing, if it does not find exactly those 2 deals, or if a contract has a project or an invoice.
--   2. SHOWS the 8 old clients (09_old_clients.sql) under Closed Won: the board lists closed deals of the
--      last 30 days only, so their closing date becomes today (2026-12-28). Like every closed deal, they
--      leave the board after 30 days (2027-01-27); they stay in the deal list and in CGO 01 Clients.
--   The history log (audit_tb1) is kept; each change is added to it.
-- ============================================================================
BEGIN;

DO $$
DECLARE
    me    int := (SELECT "Uid1" FROM "users_tb1" WHERE lower("Uname1") = 's.cabrales');
    r     record;
    refs  text[];
    n     int;
BEGIN
    IF me IS NULL THEN RAISE EXCEPTION 'Account s.cabrales not found'; END IF;

    -- 1. the two test deals
    CREATE TEMP TABLE junk ON COMMIT DROP AS
        SELECT d."DEALid1", d."CLIid1", c."Company1"
          FROM "cgo_deals_tb1" d JOIN "cgo_clients_tb1" c ON c."CLIid1" = d."CLIid1"
         WHERE d."Stage1" = 'Closed Lost' AND lower(trim(c."Company1")) IN ('sample company1', 'dascascasdc');
    n := (SELECT COUNT(*) FROM junk);
    IF n <> 2 THEN
        RAISE EXCEPTION 'Expected the 2 test deals (Sample Company1, dascascasdc) under Closed Lost, found %. Nothing changed.', n;
    END IF;
    -- an unsigned contract with nothing attached goes with its deal; a project or an invoice stops everything
    CREATE TEMP TABLE junk_ctr ON COMMIT DROP AS
        SELECT ct."CTRid1", ct."No1" FROM "cgo_contracts_tb1" ct JOIN "cgo_proposals_tb1" p ON p."PROid1" = ct."PROid1" WHERE p."DEALid1" IN (SELECT "DEALid1" FROM junk);
    IF EXISTS (SELECT 1 FROM "coo_projects_tb1" WHERE "CTRid1" IN (SELECT "CTRid1" FROM junk_ctr))
       OR EXISTS (SELECT 1 FROM "cfo_invoices_tb1" WHERE "CTRid1" IN (SELECT "CTRid1" FROM junk_ctr)) THEN
        RAISE EXCEPTION 'A test deal has a contract with a project or an invoice: remove it by hand. Nothing changed.';
    END IF;

    refs := ARRAY(SELECT 'cgo_deals_tb1:' || "DEALid1" FROM junk
                  UNION SELECT 'cgo_proposals_tb1:' || p."PROid1" FROM "cgo_proposals_tb1" p WHERE p."DEALid1" IN (SELECT "DEALid1" FROM junk)
                  UNION SELECT 'cgo_contracts_tb1:' || "CTRid1" FROM junk_ctr);
    DELETE FROM "filedata_tb1" WHERE "Path1" IN (SELECT "Path1" FROM "files_tb1" WHERE "Ref1" = ANY (refs) AND "Path1" IS NOT NULL);
    DELETE FROM "files_tb1" WHERE "Ref1" = ANY (refs);
    DELETE FROM "notes_tb1" WHERE "Ref1" = ANY (refs);
    DELETE FROM "tasks_tb1" WHERE "Ref1" = ANY (refs);
    DELETE FROM "cgo_contracts_tb1" WHERE "CTRid1" IN (SELECT "CTRid1" FROM junk_ctr);
    INSERT INTO "audit_tb1" ("Uid1", "System1", "Action1", "Ref1", "After1")
        SELECT me, 'cgo', 'DELETE', 'cgo_contracts_tb1:' || "CTRid1", json_build_object('No1', "No1", 'reason', 'unsigned test contract removed (pipeline clean-up)')::text FROM junk_ctr;
    DELETE FROM "cgo_prolines_tb1" WHERE "PROid1" IN (SELECT "PROid1" FROM "cgo_proposals_tb1" WHERE "DEALid1" IN (SELECT "DEALid1" FROM junk));
    DELETE FROM "cgo_proposals_tb1" WHERE "DEALid1" IN (SELECT "DEALid1" FROM junk);
    DELETE FROM "cgo_deals_tb1" WHERE "DEALid1" IN (SELECT "DEALid1" FROM junk);
    INSERT INTO "audit_tb1" ("Uid1", "System1", "Action1", "Ref1", "After1")
        SELECT me, 'cgo', 'DELETE', 'cgo_deals_tb1:' || "DEALid1", json_build_object('company', "Company1", 'reason', 'test deal removed (pipeline clean-up)')::text FROM junk;

    -- their client records, only when nothing else uses them
    FOR r IN SELECT DISTINCT "CLIid1", "Company1" FROM junk LOOP
        IF EXISTS (SELECT 1 FROM "cgo_deals_tb1" WHERE "CLIid1" = r."CLIid1" OR "RefCLIid1" = r."CLIid1")
           OR EXISTS (SELECT 1 FROM "cgo_contacts_tb1" WHERE "CLIid1" = r."CLIid1" AND "PortalUid1" IS NOT NULL)
           OR EXISTS (SELECT 1 FROM "coo_tickets_tb1" WHERE "CLIid1" = r."CLIid1")
           OR EXISTS (SELECT 1 FROM "cfo_commissions_tb1" WHERE "RefCLIid1" = r."CLIid1")
           OR EXISTS (SELECT 1 FROM "cto_systems_tb1" WHERE "CLIid1" = r."CLIid1")
           OR EXISTS (SELECT 1 FROM "cto_ghl_tb1" WHERE "CLIid1" = r."CLIid1")
           OR EXISTS (SELECT 1 FROM "cto_assets_tb1" WHERE "CLIid1" = r."CLIid1")
           OR EXISTS (SELECT 1 FROM "cto_security_tb1" WHERE "CLIid1" = r."CLIid1")
           OR EXISTS (SELECT 1 FROM "cgo_partners_tb1" WHERE "CLIid1" = r."CLIid1") THEN
            RAISE NOTICE 'KEPT the client record of % (still used elsewhere, or it has a portal login)', r."Company1";
            CONTINUE;
        END IF;
        DELETE FROM "filedata_tb1" WHERE "Path1" IN (SELECT "Path1" FROM "files_tb1" WHERE "Ref1" = 'cgo_clients_tb1:' || r."CLIid1" AND "Path1" IS NOT NULL);
        DELETE FROM "files_tb1" WHERE "Ref1" = 'cgo_clients_tb1:' || r."CLIid1";
        DELETE FROM "notes_tb1" WHERE "Ref1" = 'cgo_clients_tb1:' || r."CLIid1";
        DELETE FROM "tasks_tb1" WHERE "Ref1" = 'cgo_clients_tb1:' || r."CLIid1";
        DELETE FROM "cgo_contacts_tb1" WHERE "CLIid1" = r."CLIid1";
        DELETE FROM "cgo_clients_tb1" WHERE "CLIid1" = r."CLIid1";
        INSERT INTO "audit_tb1" ("Uid1", "System1", "Action1", "Ref1", "After1")
            VALUES (me, 'cgo', 'DELETE', 'cgo_clients_tb1:' || r."CLIid1", json_build_object('company', r."Company1", 'reason', 'test client removed (pipeline clean-up)')::text);
    END LOOP;

    -- 2. the 8 old clients on the Closed Won column
    INSERT INTO "audit_tb1" ("Uid1", "System1", "Action1", "Ref1", "Before1", "After1")
        SELECT me, 'cgo', 'UPDATE', 'cgo_deals_tb1:' || d."DEALid1", json_build_object('Closed1', d."Closed1")::text,
               json_build_object('Closed1', DATE '2026-12-28', 'reason', 'old client shown under Closed Won')::text
          FROM "cgo_deals_tb1" d
         WHERE d."DEALid1" IN (SELECT p."DEALid1" FROM "cgo_contracts_tb1" ct JOIN "cgo_proposals_tb1" p ON p."PROid1" = ct."PROid1" WHERE ct."Order1" LIKE '%"oldClient"%')
           AND d."Closed1" IS DISTINCT FROM DATE '2026-12-28';
    UPDATE "cgo_deals_tb1" SET "Closed1" = DATE '2026-12-28'
     WHERE "DEALid1" IN (SELECT p."DEALid1" FROM "cgo_contracts_tb1" ct JOIN "cgo_proposals_tb1" p ON p."PROid1" = ct."PROid1" WHERE ct."Order1" LIKE '%"oldClient"%');
END $$;

COMMIT;

SELECT d."Stage1", c."Company1", d."Value1", d."Closed1"
  FROM "cgo_deals_tb1" d JOIN "cgo_clients_tb1" c ON c."CLIid1" = d."CLIid1"
 WHERE d."Stage1" IN ('Closed Won', 'Closed Lost')
 ORDER BY d."Stage1", c."Company1";
