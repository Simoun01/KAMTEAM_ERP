-- ============================================================================
-- KAM TEAM ERP - CHECK ONLY: what is attached to the two test deals' contract.   PostgreSQL / Supabase
--   It only reads: nothing is changed or deleted. Paste it into a NEW, EMPTY query and Run.
-- ============================================================================
SELECT c."Company1", d."Title1", ct."No1" AS "Contract", ct."Status1" AS "Contract status",
       (SELECT COUNT(*) FROM "coo_projects_tb1" p WHERE p."CTRid1" = ct."CTRid1") AS "Projects",
       (SELECT COUNT(*) FROM "coo_deliverables_tb1" x JOIN "coo_projects_tb1" p ON p."PRJid1" = x."PRJid1" WHERE p."CTRid1" = ct."CTRid1") AS "Project tasks",
       (SELECT COUNT(*) FROM "coo_timesheets_tb1" x JOIN "coo_projects_tb1" p ON p."PRJid1" = x."PRJid1" WHERE p."CTRid1" = ct."CTRid1") AS "Timesheets",
       (SELECT COUNT(*) FROM "coo_tickets_tb1" x JOIN "coo_projects_tb1" p ON p."PRJid1" = x."PRJid1" WHERE p."CTRid1" = ct."CTRid1") AS "Tickets",
       (SELECT COUNT(*) FROM "coo_reports_tb1" x JOIN "coo_projects_tb1" p ON p."PRJid1" = x."PRJid1" WHERE p."CTRid1" = ct."CTRid1") AS "Reports",
       (SELECT COUNT(*) FROM "cfo_invoices_tb1" i WHERE i."CTRid1" = ct."CTRid1") AS "Invoices",
       (SELECT STRING_AGG(i."No1" || ' ' || i."Status1" || ' ' || i."Total1", ', ') FROM "cfo_invoices_tb1" i WHERE i."CTRid1" = ct."CTRid1") AS "Invoice list",
       (SELECT COUNT(*) FROM "cfo_payments_tb1" y JOIN "cfo_invoices_tb1" i ON i."INVid1" = y."INVid1" WHERE i."CTRid1" = ct."CTRid1") AS "Payments",
       (SELECT COUNT(*) FROM "cfo_commissions_tb1" y JOIN "cfo_invoices_tb1" i ON i."INVid1" = y."INVid1" WHERE i."CTRid1" = ct."CTRid1") AS "Commissions"
  FROM "cgo_deals_tb1" d
  JOIN "cgo_clients_tb1" c ON c."CLIid1" = d."CLIid1"
  JOIN "cgo_proposals_tb1" pr ON pr."DEALid1" = d."DEALid1"
  JOIN "cgo_contracts_tb1" ct ON ct."PROid1" = pr."PROid1"
 WHERE d."Stage1" = 'Closed Lost' AND lower(trim(c."Company1")) IN ('sample company1', 'dascascasdc');
