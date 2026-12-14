# KAM TEAM Client Portal (`/erp/portal/`)

The client portal is part of the COO Delivery Ops build. Deployment, GRANTs (`erp_portal`), permissions and the test checklist are in `erp/coo/README.md`.

**07 Services** (schema v1.3, see `erp/partner/README.md` §1 for the migration):
- **Your active service packages:** each package on the client's Signed contracts, with what the setup and the monthly management include (`cgo_services_tb1.Includes1`), the client's own monthly fee and the date of the next monthly invoice.
- **KAM Package Training:** the six videos from `docs/Client Dashboard(Services Section)/`, served from `assets/vids/kam-package-training-ep01–06.mp4`. To replace a video, keep the file name.
- **Other KAM packages:** **ASK ABOUT THIS →** creates a `SERVICE_INTEREST` task for the client's Account Manager. Nothing is ordered or billed until the client signs a proposal.
- **My referral code:** the client code (`CL-0102`), the credit available, and each credit's date, amount and status. The new client's name is never sent. Rules: `erp/shared/client_referral.php` and the CFO README.
- Grants: `erp_portal` needs SELECT on `cgo_contracts_tb1` and `cgo_prolines_tb1` (COO README §4).

**08 Proposal & Contract** (no schema change):
- The login can be made once the deal is past the first call (`erp/shared/client_portal.php`). The client sees only proposals that were sent.
- The contract PDF is built in PHP (`erp/shared/pdf.php`, text and layout in `erp/cgo/api/_agreement.php`) and stored outside the web root. The client signs in the contract itself: drawn or typed signature, full name, title and a tick to agree.
- Signing stores a second, signed PDF with the signer, login, time and the SHA-256 of the document that was sent. If anything in the contract changed after sending, signing is refused. Staff then click MARK SIGNED in CGO 04.
- **Before real use:** fill in KAM TEAM's legal name, registration number and address in `AGREEMENT_PARTY` (`erp/cgo/api/_agreement.php`), and have the contract text reviewed by a lawyer.
- Grants: COO README §4.

**00 Overview** (no schema change; the first page after sign-in):
- NEEDS ATTENTION lists what waits for the client, most urgent first. **Urgent:** an invoice due today or late, or a proposal that expires within 3 days. **Important:** sign a proposal or contract, review work, answer a support request we are waiting on, an invoice due within 7 days. **When you can:** a later invoice, a rating for support resolved in the last 30 days.
- An invoice leaves the list when the client presses I'VE PAID: Finance is checking it. It comes back if Finance closes the check and the invoice is still open.
- `api/_updates.php` is the one source for this page, the NEWS bell and the menu counts. Change the rules there only.

**Service Discount Tokens (SDT)** (no schema change): 1 token = US$1 off, never cash. The name replaces "service credit" everywhere.
- 04 INVOICES shows the tokens, how they work, and for each open invoice: balance, tokens that can be used, what is left to pay. USE MY TOKENS → sends a `CLIENT USES SDT` COLLECTION task to Finance, who record a payment with the method SDT (filled in). The request changes nothing on the invoice. Tokens asked for on one invoice cannot be asked for on another.
- The spending rules are unchanged (`shared/client_referral.php`): referral tokens only on the setup invoices of another service; partner tokens on any own invoice.

**05 Assets and milestones** (no schema change): FINISHED WORK lists the link and the client-visible files of each task that is Completed, or sent to the client for review. The same assets are on the milestone and on completed work in 01 PROJECTS. Staff add them with ADD ASSET FOR CLIENT → (COO 02, task page or MILESTONES tab). Code: `work_assets()` in `api/_portal.php`.

**06 Health Center and requests in 02 Reviews** (no schema change):
- 06 was called SUPPORT; the module id and the address `#/support` stay the same. SUPPORT / COMPLAINT → opens the form. The records are the same tickets staff handle in COO 08.
- SEND A REQUEST → in 02 REVIEWS makes a Change Request ticket. It follows the existing rule: a written change order before new work.
- Up to 5 reference pictures (PNG or JPG) per message, also with REPLY → and REQUEST CHANGES →. The browser makes them smaller and removes the hidden photo data (`shared/ui/pictures.js`); the server checks the real file type (`client_picture()` in `api/_portal.php`). Staff see them under PICTURES FROM THE CLIENT on the ticket (COO 08) and the task (COO 02). They are never listed as assets or as evidence.

**News and automatic refresh** (no schema change):
- `api/updates.php` tells the open page what is new: proposals and contracts to sign, reviews, project start and delivery, reports, invoices and payments, support replies. `js/updates.js` asks every 15 seconds while the page is visible.
- The page redraws itself when its data changed, but never while the client types, signs or has a window open. New items show a message with **OPEN →**, a count on the **NEWS** bell and in the browser tab; items waiting for the client are counted in the menu. Desktop messages are optional (the client allows them in NEWS).
- This check does not count as activity: an unattended portal still signs out after the idle time.

Do not upload README files to the web server.
