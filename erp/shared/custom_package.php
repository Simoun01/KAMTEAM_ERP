<?php
// KAM ERP shared library - CUSTOM PACKAGE: a package with its own name, prices and inclusions for one client.
// The catalog keeps one entry for all of them (cgo_services_tb1 'CUSTOM', no list price). The client's own name, rates and
// inclusions live on the two proposal lines (Setup + Monthly), so the proposal, contract, project, portal and invoices all read
// the same record, and another client's custom package never changes it.
declare(strict_types=1);

const CUSTOM_PKG = 'CUSTOM';

/** SQL: the package name of a project (alias p, with s = its cgo_services_tb1 row): the client's own name when it is a custom package. */
const PROJECT_PKG_NAME = "CASE WHEN p.Package1 = 'CUSTOM' THEN COALESCE((SELECT MAX(xl.PkgName1) FROM cgo_contracts_tb1 xc JOIN cgo_prolines_tb1 xl ON xl.PROid1 = xc.PROid1
                                    WHERE xc.CTRid1 = p.CTRid1 AND xl.Qty1 > 0), s.Name1) ELSE s.Name1 END";

/** The inclusions kept on a proposal line. */
function line_includes(?string $json): array
{
    $j = json_decode((string) $json, true);
    return is_array($j) ? array_values(array_filter($j, 'is_string')) : [];
}
