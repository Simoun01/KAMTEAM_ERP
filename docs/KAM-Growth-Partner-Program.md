# KAM ERP — Growth Partner Program

Version 1.7.1 of this guide. How the Growth Partner Program (Manual v1.7, first built as `kt_refferal`) now runs inside the KAM ERP. It covers who does what, what the partner sees, how the time limit works, and what changed in the database. Schema version **v1.3**, December 2026.

## In one page

- **Partners have their own side of the ERP: the Partner portal** (`/erp/partner/`). They sign in on the same page as staff and see only their own record.
- **Joining takes two steps:** the partner applies online with their government ID, and the **CTO or IT staff** approve it once. That approval unlocks the login, verifies the partner, approves the ID and starts the Basic term.
- **Staff run the program from the sides they already use:**
  - CTO → **01 Users & Access** (partner applications: the ID check and the approval);
  - CGO → **05 Growth Partnership** (partners, terms, statements);
  - CFO → **03 Payments & Collections** (Standard plan payments);
  - CFO → **04 Commissions & SDT** (commissions and payouts);
  - CTO → **01 Users & Access** (partner logins).
- **KAM TEAM has a main account at the top of the tree: KAM-PTR-000.** It is internal, always Active and Unlimited, has no login and never earns. Anyone who joins without a sponsor number lands directly under it, as in `kt_refferal`.
- **The time limit is unchanged.** The Basic, Standard and Unlimited rules, the grace periods and the +3 months per paying client are the exact `kt_refferal` logic. It was checked against the original code in 80,000 random cases with no difference.
- **Contracts follow the normal ERP process.** A partner only *refers*. Sales makes the deal, and the usual proposal → contract → signature → deposit steps follow. The partner is credited only when the deposit is paid. If the client pays **biweekly without a setup deposit**, the partner is credited when the paid invoices cover half of the setup fee: the same amount, later.
- **Two video series are kept from `docs/`:**
  - the **KAM Partner Playbook** (EP00–EP07) in the partner portal's **06 Educational** tab;
  - the **KAM Package Training** (EP01–EP06) in the client portal's **07 Services** tab (partners can also watch it).

## Joining: the ID and one approval

```
APPLICANT        Become a Growth Partner →  (/erp/partner/apply.html, link on the sign-in page)
                 name · email · mobile · sponsor NUMBER (optional) · username · own password · GOVERNMENT ID
                 → partner record (Pending, ID Submitted) + Restricted ID file + LOCKED login
   ↓
CTO or IT STAFF  01 Users & Access → JOINERS / MOVERS / LEAVERS → PARTNER APPLICATION
                 VIEW ID → … APPROVE →   (one press: login unlocked · partner Verified + Active ·
                                          ID Approved · Basic term starts, 3 months)
                 or REJECT → with a reason (shown to the applicant at sign-in; they may apply again)
   ↓
PARTNER          signs in → 06 Educational (KAM Partner Playbook) → 02 Referrals
```

- **Type only the number.** The sponsor box already shows `KAM-PTR-`, so the applicant types just the number: `4` (or `004`) means KAM-PTR-004.
  - With a number, they join as that partner's **Co-Growth Partner**. The sponsor must be Active and must have an approved ID, as in `kt_refferal`. If not, the form says so and the applicant can leave the box empty.
  - With no number (or `000`), they join as a **Growth Partner** directly under KAM's main account, KAM-PTR-000.
- **Invite links.** Each partner's **02 Referrals → MY TREE** has a COPY LINK → button for `…/erp/partner/apply.html?ref=THEIR-CODE`. The link fills in the number.
- **Safeguards.** The form can only create a locked PARTNER login. Other safeguards:
  - the password follows the staff rules (14+ characters);
  - each email can have only one open application;
  - each network can send at most 3 applications a day;
  - the CTO's drawer flags the same email or phone used elsewhere.
- **Partners registered by staff (the older route) still work.** Growth Partners and Agency PTRs registered by the CGO also go under the main account; a Co-Growth Partner needs a Verified or Active sponsor.
- **Older route details.** CGO registers, verifies and activates them, and requests portal access. IT links a login. The partner uploads the ID, and the CGO approves it.

## The process, step by step

```
PARTNER          REFER A BUSINESS →  (owner's consent; first submission wins)
   ↓
CGO SALES        02 Pipeline → NEW CLIENT (GROWTH PARTNER) → CREATE (already filled in)
   ↓                         (normal ERP from here: Onboarding guide, Part 2)
CGO / COO / CFO  qualify → proposal → scope review → contract → CFO approval → MARK SIGNED
   ↓
CFO FINANCE      deposit invoice → client pays (QR) → RECORD PAYMENT
   ↓                         automatic, once per deposit:
                 • Outright commission for the partner (Eligible if the attribution is valid,
                   otherwise Pending with the rule that failed)
                 • Qualified Client: partner term + 3 months (valid attribution only)
                 • Uni-Level for the sponsor, if the partner is a Co-Growth Partner
                   (paid to the nearest ACTIVE upline)
   ↓
CFO FINANCE      CHECK ELIGIBILITY (Commission Officer) → APPROVE (CFO)
   ↓
PARTNER          REQUEST PAYOUT →  (ID approved, window open, US$100 minimum)
   ↓
CFO              PAY →  (fee, tax, reference; net computed by the ERP)
```

**The 90-day attribution window.** A referral credits the partner when all of these are true:
- the deal is **won within 90 days** of its referral date (`cgo.attribution_days`);
- KAM had no earlier record of that client in the previous 12 months;
- the partner is Active and is not referring their own business.

The partner sees the days left on each referral in **02 Referrals**. The CFO sees each rule's result when checking eligibility.

**First submission wins.** A business that KAM already knows is refused at once: an existing client, an existing contact, or an open referral from anyone. This prevents two partners from claiming the same client.

## Who does what

| Step | Who | Where |
| --- | --- | --- |
| Apply, with the government ID | The applicant | Sign-in page → **Become a Growth Partner →** |
| Check the ID and **APPROVE** (or REJECT with a reason) | **CTO, IT staff** | CTO → 01 Users & Access → JOINERS / MOVERS / LEAVERS → **PARTNER APPLICATION** |
| *(Older route)* Register, verify, activate, request portal access | CGO and the partnership positions (verify: CGO) | CGO → 05 Growth Partnership |
| *(Older route)* Create and link the PARTNER login | CTO, IT staff | CTO → 01 Users & Access → **LINK PARTNER LOGIN →** |
| *(Older route)* Approve or reject the partner's ID | CGO (never for their own login) | partner drawer → **ID CHECK** |
| Set Unlimited (KAM staff partners only) | CGO | partner drawer → **SET UNLIMITED (STAFF) →** |
| Turn a referral into a deal (set the partner and the referral date) | Sales staff, CGO | CGO → 02 Pipeline → **NEW CLIENT (GROWTH PARTNER)** (also in MY QUEUE) |
| Record the deposit (triggers commission + term) | Collection Officer | CFO → 03 Payments & Collections |
| Check, then approve commissions | Commission Officer, then CFO | CFO → 04 Commissions & SDT |
| Verify a Standard plan payment | Collection Officer | CFO → 03 Payments & Collections → **PARTNER PLANS** |
| Pay or reject payouts; open/close the window | CFO | CFO → 04 Commissions & SDT → **PAYOUTS** |

The full step-by-step table, with the reason for each step, is in **KAM-Onboarding-Who-Does-What**, Part 3.

## The tree (as in kt_refferal)

```
                    KAM-PTR-000  KAM TEAM — Main Account (Internal)        TOP
                    ┌──────────────┼──────────────┐
              KAM-PTR-001     KAM-PTR-004     KAM-PTR-005                  L1  Growth Partners (no sponsor number)
                                   │
                              KAM-PTR-013                                  L2  Co-Growth Partner (typed 4)
                                   │
                              KAM-PTR-009                                  L3  Co-Growth Partner (typed 13)
```

- **Partners** see their own tree in **02 Referrals → MY TREE**: themselves at the top, the people who joined with their number below (L1), and theirs below them (L2 …). It also shows their own sponsor and the invite link.
- **The CGO** sees the whole tree with **MAIN ACCOUNT TREE →** on 05 Growth Partnership, and any partner's tree with **VIEW TREE →** in the partner record. Each box shows the name, the code · tier and "N below". Dashed boxes are not Active.
- **Commission follows the tree one level only.** A partner earns Outright on their own clients and Uni-Level (5%) on the Outright of the partners **directly** below them. The main account never earns: nothing is paid to KAM-PTR-000.
- **The main account is protected.** It cannot be edited, deactivated, given a portal login or chosen as a deal's partner. A partner can never be placed under someone in its own downline.

## The time limit (kept exactly)

| Tier | How it starts | How it grows | Grace after the end |
| --- | --- | --- | --- |
| **Basic** (free) | 3 months from the day the partner is activated | **+3 months for each Qualified Client**: `max(expiry, today) + 3 months` | 7 days |
| **Standard** (US$100) | First payment, or upgrade from Basic: **today + 27 months** | Renewal while on Standard: `max(expiry, today) + 2 years`. Each Qualified Client also adds 3 months | 30 days |
| **Unlimited** | KAM staff only, set by the CGO | Never expires | — |

- A **Qualified Client** is a referred client with a valid attribution whose deposit has been paid. Each deposit counts once. (No setup deposit: once the paid biweekly invoices cover half of the setup fee.)
- **Notices.** A Basic partner sees a notice in their portal when 7 days or fewer are left, and again during grace. Staff see the same states in CGO (TERM filter: expiring, grace, terminated).
- **Terminated** means the grace has ended:
  - the partner's Pending and Eligible commissions are **forfeited**;
  - the partners under them **move up** to the next Active partner above. If none is left, they move under the main account and become Growth Partners;
  - new deposits give them **no commission** and no term extension.

  Approved and Paid lines are kept.
- **Every change is in the term ledger.** Each activation, Qualified Client, plan payment and Unlimited change is a row in `cgo_partner_terms_tb1`, with the expiry before and after. The CGO sees it in the **TERM · PLAN** tab.

**Worked examples**
- *Basic:* activated 2027-01-01 → ends 2027-04-01. A Qualified Client on 2027-02-10 → ends 2027-07-01. With no more clients, grace runs to 2027-07-08; after that the partner is terminated.
- *Standard:* first payment 2027-01-01 → ends 2029-04-01 (27 months). Two Qualified Clients later → ends 2029-10-01.
- *Renewal:* a Standard partner with 100 days left renews → the 2 years are added on top of the current end date, so the 100 days are not lost.

## Payouts

- **What can be withdrawn:** commission lines the CFO has **Approved** (cash Outright and Uni-Level) that are not already in a payout. The partner requests their **whole** balance, at least **US$100 gross** (`cfo.payout_min`).
- **Basic partners:** Uni-Level earnings stay locked until the partner has at least one new Qualified Client since their last paid payout. Outright earnings are never locked.
- **Before a request is accepted:**
  - the partner's **ID must be Approved** (Unlimited partners excepted);
  - the partner must be active (a Standard partner may still withdraw during grace);
  - the **payout window** must be open.
- **The weekly batch:** requests close every **Wednesday 11:59 PM US Eastern**. The CFO pays or rejects the batch within 2–3 business days, then presses **RE-OPEN PAYOUTS →**. The window cannot be reopened while requests from the previous batch are still unpaid.
- **Paying:** the CFO enters the fee, tax, transfer reference and date. The ERP computes **net = gross − fee − tax** with exact decimal amounts. **REJECT →** needs a reason and returns the lines to the partner's balance.
- **Where the money goes:**
  - Bank: the bank's name and the **last 4 digits** only;
  - PayPal: an email address;
  - USDT: a network (TRC20, ERC20 or BEP20) and an address.

  Full account numbers and card numbers are refused and never stored.
- A partner who has a portal login is paid **only** through their own payout request. The CFO's direct PAY on a single line is refused for them.

## Standard plan payments

1. In **04 Plan** the partner sees what Standard would change (the new end date), the payment QR and the fee (US$100, `cgo.standard_plan_fee`).
2. The partner pays, then presses **I'VE PAID →** with the method (Bank, PayPal, USDT, GCash, QR or Cash), the date and the transaction ID. This creates a Pending row in the term ledger and a **COLLECTION** task for the Collection Officer.
3. The Collection Officer checks the bank, then presses **VERIFY →** (the term changes at once) or **REJECT →** with a reason.

Plan payments are recorded in the partner's term ledger, not as client invoices.

## ID check (KYC)

- **Online applicants** attach their government ID (PDF, PNG or JPG, up to 10 MB) to the application. The **CTO or IT staff** check it and approve the whole application in one step.
- **Staff-registered partners** upload the ID in **05 Verify ID** after signing in; the CGO approves it.
- The file is stored outside the website as a **Restricted** file. Only the person deciding (CTO/IT for applications, the CGO for staff-registered partners) can open it, and every view is logged.
- A rejection always needs a reason, which the partner sees. Nobody decides on their own application or login.
- The name on the ID must match the partner's registration.

## The two video tabs

**Partner portal → 06 Educational (KAM Partner Playbook)**
- **KAM Partner Playbook**, 8 episodes (EP00–EP07), from `docs/Growth Partners Sales_Promotional Guide/`. It covers how the program works and how to introduce KAM to people the partner knows. Partners start with EP00.
- **KAM Package Training**, 6 episodes, below it, so partners can explain each package.

**Client portal → 07 Services**
- **Your active service packages:** each package on the client's signed contract, with what the setup and the monthly management include.
- **KAM Package Training**, 6 episodes (EP01–EP06), from `docs/Client Dashboard(Services Section)/`.
- **Other KAM packages:** **ASK ABOUT THIS →** sends a task to the client's Account Manager. Nothing is ordered or billed until the client signs a proposal.

Only one video plays at a time, and download buttons are hidden. To replace a video, copy the new file over the old one with the same name, in `erp/partner/assets/vids/` or `erp/portal/assets/vids/`.

## What changed in the database (v1.3)

The migration `erp/sql/migrations/2026-12-11_growth_partner_program.sql` was applied to the development database, and `ERP_num2020_Full_Schema.sql` is now **v1.3** (54 tables).

| Table | Change |
| --- | --- |
| `cgo_partners_tb1` | New columns: `PortalUid1` (the partner's login), `Tier1`, `Activated1`, `Expires1`, `Kyc1`, `KycUid1`, `KycDate1` |
| `cgo_partner_terms_tb1` | **New.** The term ledger: activations, Qualified Clients, plan payments, Unlimited changes |
| `cfo_payouts_tb1` | **New.** Payout requests: gross, fee, tax, net, method, bank name + last 4, status, paid on |
| `cfo_commissions_tb1` | New column `POUid1`: the payout a line belongs to |
| `cgo_services_tb1` | New column `Includes1`: what each package includes (filled for P01–P06) |
| `settings_tb1` | `cgo.standard_plan_fee` = 100.00, `cfo.payout_min` = 100.00 |
| `users_tb1` | New account type **PARTNER**. Existing CFO accounts receive the permission `cfo.payouts.manage`. A second small script, `2026-12-12_partner_quick_onboarding.sql`, gives CTO and IT accounts `cto.partners.approve` (no table changes) |
| `cgo_partners_tb1` (row) | A third script, `2026-12-12_partner_main_account.sql`, adds **KAM-PTR-000**, the main account, and puts every Growth Partner and Agency PTR without a sponsor under it (no table changes) |

- **Existing Active partners** were given a **Basic** term starting at migration time (3 months). Each has a ledger row marked `migration:v1.3`.
- **Database users:** the new least-privilege grants (`erp_partner`, plus additions for CGO, CFO, CTO and the client portal) are in the READMEs. They were tested on the development database.

## Differences from the old referral site

| In `kt_refferal` | In the ERP | Why |
| --- | --- | --- |
| The admin's Unlimited account KT-000001 was the top of the tree | KAM-PTR-000, an internal main account with no login | Same tree; nobody signs in as the top account and it never earns |
| Partners signed themselves up and could start at once | Partners still apply themselves, but the login stays locked until the CTO or IT staff check the ID and approve | Only ID-checked people get access, with no extra steps for Sales |
| The partner site handled contracts | Contracts follow the normal ERP process | One contract process for everyone |
| Partial withdrawals | The whole approved balance is requested | One clean batch per week |
| Full bank details | Bank name + last 4 digits only | Full account numbers are never stored |
| Expiry emails | Notices in the partner portal and in CGO | No email service is connected yet |
| Plan payments as a payment record | A row in the partner's term ledger, verified by Finance | The term and its payment stay together |

## Rules that apply everywhere

- **No self-approval.** Nobody approves their own application, verifies a partner they registered (unless they are the CGO), approves their own ID, or verifies their own payment.
- **No credentials, card numbers or full account numbers** in any field. The ERP refuses text that looks like one.
- **No promises.** Partners and staff never promise rankings, leads, sales or revenue.
- **Nothing is deleted.** Rejected and forfeited items stay on record with a reason.
- **Partners see only their own data.** No partner account can open a staff side or the client portal, and no staff account can open the partner portal.
