# KAM ERP — Growth Partner Portal (`/erp/partner/`)

The Growth Partner Program (Manual v1.7) as its own part of the ERP. Partners sign in at the same page as staff (`/erp/auth/`) and land here. They:
- see their **term** (Basic / Standard / Unlimited), their referral code and their earnings;
- **refer** a business to KAM Sales;
- request a **payout** of their approved commissions;
- pay for the **Standard plan** (US$100);
- send their **ID** for verification (KYC);
- watch the **KAM Partner Playbook** and the **KAM Package Training** videos.

**The time limit keeps the original kt_refferal logic exactly.** It was checked against the original PHP functions in 80,000 random cases, with 0 differences. The contract process is the normal ERP process; the portal never signs anything itself:

```
Partner REFER → REFERRAL task to CGO Sales → Sales creates the deal (PTRid1 set, Referred1 = date)
  → proposal → contract → signing → CFO deposit invoice → RECORD PAYMENT
  → on_deposit_paid: Outright commission (Pending) + Qualified Client (+3 months) + Uni-Level for the active upline
  → CFO CHECK ELIGIBILITY → APPROVE → partner requests a payout → CFO PAY →
```

Staff still manage partners in **CGO → 05 Partners**. Plan payments are verified in **CFO → 03 Payments → PARTNER PLANS**. Payouts are paid in **CFO → 04 Commissions & SDT → PAYOUTS**.

**Build order:** CTO → CHRO → CGO → CFO → COO (+ client portal) → **partner portal**. This folder only works after the migration in §1.

---

## 1. Before you deploy

1. **Back up the database first.** Then run `erp/sql/migrations/2026-12-11_growth_partner_program.sql` once, as the DBA. It:
   - adds the term, KYC and portal-login columns to `cgo_partners_tb1` (`PortalUid1`, `Tier1`, `Activated1`, `Expires1`, `Kyc1`, `KycUid1`, `KycDate1`);
   - creates `cgo_partner_terms_tb1` (the term ledger: every activation, Qualified Client, plan payment and Unlimited change);
   - creates `cfo_payouts_tb1` (payout requests) and adds `POUid1` to `cfo_commissions_tb1`;
   - adds `Includes1` (what each package includes) to `cgo_services_tb1` and fills it for P01–P06;
   - gives every **Active** partner a **Basic** term that starts **at migration time** (3 months), recorded as `migration:v1.3` in the ledger;
   - adds the settings `cgo.standard_plan_fee` = 100.00 and `cfo.payout_min` = 100.00;
   - gives the permission `cfo.payouts.manage` to existing CFO accounts.

   A new install imports `erp/sql/ERP_num2020_Full_Schema.sql` **v1.3** instead (54 tables), which already contains all of this.

   Then run `erp/sql/migrations/2026-12-12_partner_quick_onboarding.sql`. It gives existing CTO and IT accounts the new permission `cto.partners.approve`, and is safe to run more than once. The CTO seed already includes it.

   Then run `erp/sql/migrations/2026-12-12_partner_main_account.sql`. It creates **KAM-PTR-000 "KAM TEAM - Main Account (Internal)"** (Active, Unlimited, ID approved, no login) and puts every Growth Partner and Agency PTR that has no sponsor under it. It is safe to run more than once. The CGO seed already includes it. If you already ran the GRANT scripts, run the `erp_partner` line in §4 and the `erp_cfo` partner line in the CFO README again: they now include `Type1` (a partner who rolls up to the main account becomes a Growth Partner).
2. **Add the PARTNER role's DB user** to `config.php → db_users` (§4).
3. **`files_dir` must be outside the web root.** Partner IDs are stored there as **Restricted** files. Only `cto.partners.approve` holders (online applications) and `cgo.partners.verify` holders (staff-registered partners) can open them, and every view is logged.
4. **Payout window settings** (CFO-owned): `cfo.payout_opened_at` and `cfo.payout_closed_at` are written by **RE-OPEN / CLOSE PAYOUTS →** in the CFO. Requests close every **Wednesday 11:59 PM US Eastern**.

## 2. Upload

Upload `erp/partner/` to `public_html/erp/partner/`:

```
partner/index.html          the single page (CSP allows media from 'self' only)
partner/apply.html          the PUBLIC application form (no sign-in) + js/apply.js → api/apply.php
partner/js/app.js           modules 01–06
partner/js/m_partner.js     every screen
partner/js/offline.js       offline preview handlers
partner/data/mock.json      invented sample partner KAM-PTR-901 (no real people, no credentials)
partner/api/*.php           endpoints (files starting with _ are blocked by api/.htaccess)
partner/assets/vids/*.mp4   the Educational videos (~44 MB, see §6)
```

Do not upload README files to the web server.

## 3. How a partner gets a login (quick onboarding: the ID + one approval)

**Partners apply online. The CTO or IT staff approve once. That is all.**

1. **The partner applies** at `/erp/partner/apply.html` (linked from the sign-in page: *Become a Growth Partner →*). They enter:
   - their name, email and mobile number;
   - a sponsor code (optional; an invite link `apply.html?ref=KAM-PTR-004` fills it in);
   - a username and their own password (14+ characters, the same rules as staff);
   - their **government ID** (PDF, PNG or JPG, at most 10 MB);
   - two consents: the program terms, and the ID check.

   In one step the ERP creates:
   - the partner record: Pending, ID Submitted, **Co-Growth Partner** when a sponsor code was given;
   - the ID as a **Restricted** file;
   - a **PARTNER login that stays locked (Pending)**;
   - a `PARTNER APPLICATION` task for the CTO system.

   If the applicant tries to sign in before the decision, they are told that the application is still being checked.
2. **The CTO or IT staff decide** in **CTO → 01 Users & Access → JOINERS / MOVERS / LEAVERS**. They open the `PARTNER APPLICATION` task, press **VIEW ID →** and check the name, photo and validity. The drawer also flags the same email or phone on another partner or login. Then:
   - **APPROVE →** does everything at once: unlocks the login, sets the partner to Verified + Active, approves the ID, and starts the **3-month Basic term**.
   - **REJECT →** needs a reason. The login is disabled, the partner becomes Inactive, and the ID is marked Rejected. The applicant sees the reason when they sign in (only after a correct password) and may apply again with a new username.

   Nobody decides their own application. Every step is audited.

**Abuse limits on the public form:**
- a hidden honeypot field;
- 3 applications per network per day, and 30 per hour in total;
- CSRF protection;
- one open application per email address.

The form can only ever create a **PARTNER** account, and that account stays **Pending**.

**Staff-registered partners (the old route) still work.** CGO registers, verifies and activates the partner, then presses **REQUEST PARTNER PORTAL ACCESS →**. The CTO creates a PARTNER user with the partner's email and presses **LINK PARTNER LOGIN →**. The partner uploads their ID in **05 Verify ID**, and the CGO approves it. While an online application is waiting, the CGO's VERIFY / ID / LINK buttons refuse it and point to the CTO.

Once the partner has a portal login, their commissions are paid **only** through their own payout request. The CFO's direct **PAY** is refused for them.

**Seed passwords.** The sample seeds share the temporary passphrase `kam-sample-ONLY-change-me-2026`. **Change every seed password immediately**, and never load the seeds on a server that holds real data. The seeds contain no PARTNER users. Give each new partner login its own strong temporary password, sent separately from the email address.

## 4. GRANT script (least privilege)

Add `erp_partner` to the shared-tables list in the CTO README §4 (tasks, notes, files, audit, settings, users, targets, commentary). Map `config.php → db_users['partner'] = ['erp_partner', '…']`.

```sql
CREATE USER 'erp_partner'@'localhost' IDENTIFIED BY '…';
-- partner's own record: KYC status, and the sweep that rolls Co-Growth Partners up when a sponsor is terminated
GRANT SELECT, INSERT, UPDATE (Kyc1, KycUid1, KycDate1, ParentPTRid1, Type1) ON ERP_num2020.cgo_partners_tb1 TO 'erp_partner'@'localhost';  -- INSERT: online application; ParentPTRid1 + Type1: roll-up of a terminated sponsor's partners
GRANT INSERT ON ERP_num2020.users_tb1 TO 'erp_partner'@'localhost';  -- online application: a Pending PARTNER login (the PHP fixes Utype1 and Ustats1)
GRANT SELECT, INSERT, UPDATE ON ERP_num2020.cgo_partner_terms_tb1 TO 'erp_partner'@'localhost';  -- Pending plan payment (I'VE PAID)
GRANT SELECT, INSERT         ON ERP_num2020.cfo_payouts_tb1       TO 'erp_partner'@'localhost';  -- payout request
-- payout request reserves lines (POUid1); the sweep forfeits a terminated partner's open lines (Status1, Reason1)
GRANT SELECT, UPDATE (POUid1, Status1, Reason1) ON ERP_num2020.cfo_commissions_tb1 TO 'erp_partner'@'localhost';
GRANT SELECT ON ERP_num2020.cgo_deals_tb1     TO 'erp_partner'@'localhost';  -- my referrals' stage
GRANT SELECT ON ERP_num2020.cgo_clients_tb1   TO 'erp_partner'@'localhost';  -- "first submission wins" check
GRANT SELECT ON ERP_num2020.cgo_contacts_tb1  TO 'erp_partner'@'localhost';  -- "first submission wins" check
GRANT SELECT ON ERP_num2020.cfo_invoices_tb1  TO 'erp_partner'@'localhost';  -- which client paid (no amounts shown)
GRANT SELECT ON ERP_num2020.vw_contracts1     TO 'erp_partner'@'localhost';
```

The PHP only ever shows a partner **their own** rows (found through `PortalUid1`). A partner sees other businesses' names only for deals that they referred.

## 5. Permission keys

| Key | Default roles | What it allows |
|---|---|---|
| `partner.access` | PARTNER | the whole partner portal (own data only) |
| `cto.partners.approve` | CTO, IT | approve or reject an **online application** (the ID check + the login + activation in one decision) |
| `cgo.partners.verify` | CGO | approve or reject the ID of a staff-registered partner; never your own login |
| `cfo.payments.verify` | Collection Officer position (no account type has it by default) | verify or reject a Standard plan payment |
| `cfo.payouts.manage` | CFO | open / close the payout window, PAY → or REJECT → a payout |
| `cgo.partners.manage` | CGO (+ partnership positions) | request portal access; activate a partner (starts the Basic term) |

Set Unlimited (staff partners) is CGO only. It is allowed only when the partner's email matches an active staff account.

## 6. Modules

| # | Module | What the partner sees | API |
|---|---|---|---|
| 01 | OVERVIEW | term chip and days left, notices (≤7 days left, in grace), referral code, earnings summary | `overview.php` |
| 02 | REFERRALS | REFER A BUSINESS → (consent required, first submission wins), list of referrals and their stage, days left in the 90-day attribution window; **MY TREE** (you at the top, your Co-Growth Partners as L1, L2 …, your sponsor, invite link with COPY LINK →) | `referrals.php` (`list`, `tree`) |
| 03 | EARNINGS & PAYOUTS | lines by status, withdrawable balance, Basic Uni-Level lock, REQUEST PAYOUT → (bank name + last 4 digits only, PayPal email or USDT network + address) | `earnings.php` |
| 04 | PLAN | Basic / Standard / Unlimited, what Standard would change, payment QR, I'VE PAID → | `plan.php` |
| 05 | VERIFY ID | ID status, upload (PDF/PNG/JPG, 10 MB) | `kyc.php` |
| 06 | EDUCATIONAL | **KAM Partner Playbook** EP00–EP07, then **KAM Package Training** EP01–EP06 | — |

**Videos.** The Educational tab plays the files that are in `docs/`:
- `docs/Growth Partners Sales_Promotional Guide/KAM_Partner_Playbook_EP00–07.mp4` → `assets/vids/kam-partner-playbook-ep00–07.mp4`.
- `docs/Client Dashboard(Services Section)/KAM_Package_Training_EP01–06.mp4` → `assets/vids/kam-package-training-ep01–06.mp4`.

The same Package Training files are also in the client portal's **07 Services** tab (`erp/portal/assets/vids/`). To replace a video, keep the file name and copy it over. Download buttons are hidden, and only one video plays at a time.

## 7. The rules the server enforces

**The tree (as in kt_refferal):**
- **KAM-PTR-000** is KAM TEAM's internal main account, at the top of the tree. It is always Active and Unlimited, has no login, never earns (no Outright, no Uni-Level) and cannot be edited, deactivated or picked as a referrer.
- An applicant types only the **number** of the person who invited them (`4`, `004` and `KAM-PTR-004` all mean KAM-PTR-004). No number, or `000`, means a **Growth Partner** directly under the main account.
- With a number they join as a **Co-Growth Partner** under that partner. The sponsor must be **Active** with an **approved ID** (as in kt_refferal); otherwise the form says so and they can leave the number empty.
- Uni-Level goes to the **direct** Active upline only (L1), never to the main account.
- When a partner is terminated, the partners under them move up to the next Active partner above. If none is left, they move to the main account and become Growth Partners.
- The CGO sees the whole tree with **MAIN ACCOUNT TREE →**, and any partner's downline with **VIEW TREE →**. A partner cannot be placed in its own downline.

**Term (kept exactly from kt_refferal):**
- **Basic** runs 3 months from activation. Each Qualified Client adds 3 months: `max(expiry, now) + 3 months`. Grace is 7 days.
- **Standard** (US$100): the first payment or an upgrade sets `now + 27 months`. A renewal while on Standard sets `max(expiry, now) + 2 years`. Grace is 30 days.
- **Unlimited** never expires (KAM staff only).
- After grace the partner is **terminated**:
  - Pending and Eligible lines are forfeited (`FORFEITED // …`);
  - their Co-Growth Partners roll up to the next active upline;
  - new deposits earn them nothing (`NO COMMISSION // PARTNER TERM ENDED`).

**Payouts:**
- Only **Approved** cash Outright and Uni-Level lines count. The whole balance is requested; the minimum is **US$100 gross**.
- Basic partners: Uni-Level stays locked until they have ≥1 new Qualified Client since their last paid payout.
- The ID must be **Approved** (Unlimited excepted). Standard partners may still withdraw in grace.
- The window is open only after the CFO re-opens it following the Wednesday 11:59 PM ET cutoff.
- Net = gross − fee − tax, computed in SQL with DECIMAL values.

**Data:**
- Card numbers and full bank account numbers are never stored; a reference that looks like one is refused.
- No credentials in any free-text field. No religious data.
- No hard deletes: a rejected payout returns its lines to the balance.

## 8. Offline preview

Open `/erp/partner/` while PHP cannot be reached (for example `python -m http.server` in `erp/`). The top bar shows `● PARTNER // OFFLINE` and `SAMPLE DATA`, and writes show `NOT SAVED // OFFLINE PREVIEW`. The sample partner `KAM-PTR-901` is invented.

**Never paste real client data, real partner data or any credential into AI Studio.** Use the mock data only.

## 9. Test checklist

- [ ] Online application with a weak password, no consent, a DOCX, an unknown sponsor or no CSRF → refused. A good one → Pending login, Pending partner (ID Submitted), Restricted ID file, PARTNER APPLICATION task. Signing in → "being checked".
- [ ] IT staff APPROVE → login Active, partner Verified + Active, ID Approved, Basic term (3 months), task Done; the partner signs in. A second decision → 409. CGO VERIFY on a waiting application → 409.
- [ ] REJECT without a reason → refused. With a reason → the applicant sees it at sign-in (a wrong password shows nothing); the same email may apply again. A 4th application from one network in a day → 429.
- [ ] Staff user opens `/erp/partner/` → 403. A PARTNER user opens CGO, CFO or the client portal → 403.
- [ ] A PARTNER login with no linked record → 403 `THIS LOGIN IS NOT LINKED TO A GROWTH PARTNER`.
- [ ] CGO activates a partner → Basic term, expiry = now + 3 months, ledger row `Activation`.
- [ ] REFER a business that is already a client → refused. A new one → REFERRAL task for CGO Sales.
- [ ] Deposit paid on a referred deal → Outright Pending + `QUALIFIED CLIENT // … TERM +3 MONTHS`, applied once per deposit.
- [ ] Payout request with KYC not approved, or with the window closed → refused with the reason. With a full account number → refused.
- [ ] CFO PAY → with fee + tax over gross → refused. A valid PAY → net in SQL, lines Paid.
- [ ] I'VE PAID → COLLECTION task. The Collection Officer VERIFY → Standard, + 27 months. A renewal stacks 2 years.
- [ ] A partner past grace → open lines forfeited, children rolled up, a new deposit gives no commission.
- [ ] Apply with sponsor number `4` while KAM-PTR-004 has no approved ID → refused; `11` (not Active) → refused; `999` → does not exist. With an approved sponsor → Co-Growth Partner under it. Empty or `000` → Growth Partner under KAM-PTR-000.
- [ ] MY TREE shows the partner at the top with its L1 / L2; COPY LINK → copies `apply.html?ref=…`. CGO MAIN ACCOUNT TREE → shows KAM-PTR-000 at the top.
- [ ] CGO EDIT / DEACTIVATE / portal request on KAM-PTR-000 → 409. A deal with KAM-PTR-000 as partner → 422. A partner placed under its own downline → refused.
- [ ] Sponsor terminated → its partners move to the next Active upline (still Co-Growth); with none left → under KAM-PTR-000 as Growth Partners. No Uni-Level line is ever made for KAM-PTR-000.
