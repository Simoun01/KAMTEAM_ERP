-- KAM TEAM ERP - MySQL (XAMPP)
-- CUSTOM PACKAGE: the setup line is called "setup", not "one-time setup" (it can be paid over the biweekly invoices).
-- Renames the setup line of custom packages already made, and the summary of proposals with only a custom package.
-- Safe to run again. Prices and amounts are not changed.

UPDATE cgo_prolines_tb1 l JOIN cgo_services_tb1 s ON s.SRVid1 = l.SRVid1
   SET l.Description1 = REPLACE(l.Description1, ' — one-time setup', ' — setup')
 WHERE s.Code1 = 'CUSTOM' AND l.Billing1 = 'Setup' AND l.Description1 LIKE '% — one-time setup';

UPDATE cgo_proposals_tb1 p SET p.Summary1 = REPLACE(p.Summary1, 'One-time setup: ', 'Setup: ')
 WHERE p.Summary1 LIKE '%One-time setup: %'
   AND EXISTS (SELECT 1 FROM cgo_prolines_tb1 l JOIN cgo_services_tb1 s ON s.SRVid1 = l.SRVid1 WHERE l.PROid1 = p.PROid1 AND s.Code1 = 'CUSTOM')
   AND NOT EXISTS (SELECT 1 FROM cgo_prolines_tb1 l JOIN cgo_services_tb1 s ON s.SRVid1 = l.SRVid1
                    WHERE l.PROid1 = p.PROid1 AND s.Code1 <> 'CUSTOM' AND l.Billing1 IN ('Setup', 'Monthly') AND l.Qty1 > 0);
