-- ============================================================================
-- KAM ERP - K. Manalese (k.manalese) becomes CEO. PostgreSQL / Supabase
--   Run once. Safe to run again. His password stays as it is.
--   * Role CEO, position Chief Executive Officer: signs in to the CEO dashboard.
--   * Keeps one-person mode: can still take a client from lead to invoice (CGO / COO / CFO in the top menu).
--   * Must sign in again after this runs.
--   * He is the only CEO: any other CEO account is disabled (kept, not deleted), and the people
--     who reported to it, plus its open tasks, move to him.
-- ============================================================================
BEGIN;

INSERT INTO "audit_tb1" ("Uid1", "System1", "Action1", "Ref1", "Before1", "After1")
SELECT COALESCE((SELECT MIN(a."Uid1") FROM "users_tb1" a WHERE a."Utype1" = 'CTO' AND a."Ustats1" = 'Active'), u."Uid1"), 'cto', 'UPDATE', CONCAT('users_tb1:', u."Uid1"), json_build_object('Utype1', u."Utype1")::text, '{"Utype1":"CEO","Title1":"Chief Executive Officer","reason":"owner decision: K. Manalese is CEO"}'
  FROM "users_tb1" u WHERE u."Uname1" = 'k.manalese' AND u."Utype1" <> 'CEO';

UPDATE "chro_employees_tb1" SET "Title1" = 'Chief Executive Officer', "Division1" = 'EXEC'
 WHERE "AccountUid1" = (SELECT "Uid1" FROM "users_tb1" WHERE "Uname1" = 'k.manalese');

UPDATE "users_tb1" SET "Utype1" = 'CEO', "Upermission1" = '["ceo.approvals.decide","ceo.corrective.create","ceo.dashboard.view","cfo.approvals.decide","cfo.approvals.view","cfo.billing.approve","cfo.billing.manage","cfo.billing.view","cfo.billing.void","cfo.collections.manage","cfo.collections.view","cfo.commissions.view","cfo.expenses.view","cfo.forecast.view","cfo.kpi.targets","cfo.kpi.view","cfo.margin.view","cfo.payments.verify","cgo.clients.manage","cgo.clients.view","cgo.contracts.manage","cgo.contracts.sign","cgo.contracts.view","cgo.kpi.publish","cgo.kpi.targets","cgo.kpi.view","cgo.oneperson","cgo.partners.manage","cgo.partners.verify","cgo.partners.view","cgo.pipeline.export","cgo.pipeline.import","cgo.pipeline.manage","cgo.pipeline.qualify","cgo.pipeline.view","cgo.proposals.manage","cgo.proposals.view","cgo.services.manage","chro.attendance.clock","chro.cases.decide","chro.cases.view","chro.employees.view","chro.hiring.approve","chro.hiring.view","chro.kpi.targets","chro.kpi.view","chro.leave.request","chro.pay.view","chro.performance.view","chro.plan.manage","chro.workforce.approve","coo.capacity.view","coo.clientreview.send","coo.continuity.checkin","coo.handover.manage","coo.kpi.targets","coo.kpi.view","coo.notices.send","coo.onboarding.manage","coo.projects.activate","coo.projects.manage","coo.projects.view","coo.qa.assign","coo.qa.review","coo.qa.test","coo.qa.verify","coo.reports.approve","coo.reports.prepare","coo.reports.qa","coo.reports.send","coo.success.manage","coo.support.manage","coo.support.view","coo.tasks.assign","coo.tasks.submit","coo.timesheets.approve","coo.timesheets.log","cto.access.view","cto.assets.view","cto.audit.view","cto.exceptions.request","cto.ghl.view","cto.kpi.targets","cto.kpi.view","cto.review.respond","cto.scope.review","cto.security.view","cto.systems.request","cto.systems.view"]', "Usess1" = "Usess1" + 1 WHERE "Uname1" = 'k.manalese' AND "Utype1" <> 'CEO';

-- Only one CEO ---------------------------------------------------------------
INSERT INTO "audit_tb1" ("Uid1", "System1", "Action1", "Ref1", "Before1", "After1")
SELECT COALESCE((SELECT MIN(a."Uid1") FROM "users_tb1" a WHERE a."Utype1" = 'CTO' AND a."Ustats1" = 'Active'), u."Uid1"), 'cto', 'STATUS', CONCAT('users_tb1:', u."Uid1"), json_build_object('Ustats1', u."Ustats1")::text, '{"Ustats1":"Disabled","reason":"owner decision: K. Manalese is the only CEO"}'
  FROM "users_tb1" u WHERE u."Utype1" = 'CEO' AND u."Uid1" <> (SELECT k."Uid1" FROM "users_tb1" k WHERE k."Uname1" = 'k.manalese' AND k."Utype1" = 'CEO' AND k."Ustats1" = 'Active') AND u."Ustats1" <> 'Disabled';

UPDATE "chro_employees_tb1" SET "ManagerEMPid1" = (SELECT m."EMPid1" FROM "chro_employees_tb1" m JOIN "users_tb1" k ON k."Uid1" = m."AccountUid1" WHERE k."Uname1" = 'k.manalese' AND k."Utype1" = 'CEO' AND k."Ustats1" = 'Active')
 WHERE "ManagerEMPid1" IN (SELECT x."EMPid1" FROM (SELECT e."EMPid1" FROM "chro_employees_tb1" e JOIN "users_tb1" u ON u."Uid1" = e."AccountUid1" WHERE u."Utype1" = 'CEO' AND u."Uid1" <> (SELECT k."Uid1" FROM "users_tb1" k WHERE k."Uname1" = 'k.manalese' AND k."Utype1" = 'CEO' AND k."Ustats1" = 'Active')) x)
   AND "Status1" <> 'Exited' AND (SELECT m."EMPid1" FROM "chro_employees_tb1" m JOIN "users_tb1" k ON k."Uid1" = m."AccountUid1" WHERE k."Uname1" = 'k.manalese' AND k."Utype1" = 'CEO' AND k."Ustats1" = 'Active') IS NOT NULL AND "EMPid1" <> (SELECT m."EMPid1" FROM "chro_employees_tb1" m JOIN "users_tb1" k ON k."Uid1" = m."AccountUid1" WHERE k."Uname1" = 'k.manalese' AND k."Utype1" = 'CEO' AND k."Ustats1" = 'Active');

UPDATE "tasks_tb1" SET "AssignUid1" = (SELECT k."Uid1" FROM "users_tb1" k WHERE k."Uname1" = 'k.manalese' AND k."Utype1" = 'CEO' AND k."Ustats1" = 'Active')
 WHERE "Status1" = 'Open' AND (SELECT k."Uid1" FROM "users_tb1" k WHERE k."Uname1" = 'k.manalese' AND k."Utype1" = 'CEO' AND k."Ustats1" = 'Active') IS NOT NULL AND "AssignUid1" IN (SELECT "Uid1" FROM "users_tb1" WHERE "Utype1" = 'CEO' AND "Uid1" <> (SELECT k."Uid1" FROM "users_tb1" k WHERE k."Uname1" = 'k.manalese' AND k."Utype1" = 'CEO' AND k."Ustats1" = 'Active'));

UPDATE "chro_employees_tb1" SET "Title1" = 'Former Chief Executive Officer'
 WHERE "Title1" = 'Chief Executive Officer' AND "AccountUid1" IN (SELECT "Uid1" FROM "users_tb1" WHERE "Utype1" = 'CEO' AND "Uid1" <> (SELECT k."Uid1" FROM "users_tb1" k WHERE k."Uname1" = 'k.manalese' AND k."Utype1" = 'CEO' AND k."Ustats1" = 'Active'));

UPDATE "users_tb1" SET "Ustats1" = 'Disabled', "Usess1" = "Usess1" + 1 WHERE "Utype1" = 'CEO' AND "Uid1" <> (SELECT k."Uid1" FROM "users_tb1" k WHERE k."Uname1" = 'k.manalese' AND k."Utype1" = 'CEO' AND k."Ustats1" = 'Active') AND "Ustats1" <> 'Disabled';

COMMIT;

SELECT u."Uname1", u."Unamefull1", u."Utype1", u."Ustats1", e."Title1" FROM "users_tb1" u LEFT JOIN "chro_employees_tb1" e ON e."AccountUid1" = u."Uid1" WHERE u."Utype1" = 'CEO' ORDER BY u."Ustats1";
