<?php
// KAM ERP shared library - START NOW, BILL LATER (written exception to "50% deposit first").
// The person who decides finance approvals approves the ACTIVATION task before the deposit is paid, with a reason and a
// pay-by date. No new table: the marker is in the ACTIVATION task's Note1 and the pay-by date is its Due1.
// The deposit is still invoiced, approved by a second person and owed; commissions still wait for the real payment.
declare(strict_types=1);

const BILL_LATER_MARK = 'START NOW, BILL LATER';
const BILL_LATER_MAX_DAYS = 60;

/** Default pay-by period in days (setting cfo.bill_later_days). */
function bill_later_days(): int
{
    return max(1, min(BILL_LATER_MAX_DAYS, (int) setting('cfo.bill_later_days', '14')));
}

/** Contracts started before the deposit was paid (and not paid yet). $where filters v.* (vw_contracts1). */
function bill_later_rows(string $where = '1 = 1', array $params = []): array
{
    return db_all("SELECT v.CTRid1, v.CLIid1, v.No1, v.Company1, t.TSKid1, DATE(t.Due1) AS PayBy1, i.INVid1, i.No1 AS InvoiceNo, i.Status1 AS InvoiceStatus, i.Total1, i.Balance1,
                          (DATE(t.Due1) < CURDATE()) AS late
                     FROM vw_contracts1 v
                     JOIN tasks_tb1 t ON t.TSKid1 = (SELECT MAX(x.TSKid1) FROM tasks_tb1 x WHERE x.Type1 = 'ACTIVATION' AND x.Ref1 = CONCAT('cgo_contracts_tb1:', v.CTRid1))
                     LEFT JOIN cfo_invoices_tb1 i ON i.INVid1 = (SELECT MIN(y.INVid1) FROM cfo_invoices_tb1 y WHERE y.CTRid1 = v.CTRid1 AND y.Type1 = 'Setup Deposit' AND y.Status1 <> 'Void')
                    WHERE t.Status1 = 'Approved' AND t.Note1 LIKE ? AND v.Status1 = 'Signed' AND COALESCE(i.Status1, '') <> 'Paid' AND $where
                    ORDER BY t.Due1", array_merge(['%' . BILL_LATER_MARK . '%'], $params));
}

/** The unpaid exception of one contract, or null (normal contract, or deposit paid). */
function bill_later(int $ctrId): ?array
{
    return bill_later_rows('v.CTRid1 = ?', [$ctrId])[0] ?? null;
}
