# KAM ERP — System Patches, Version 1.7.1

To **Kyle Austin Manalese, CEO** · From the **CTO** · 15 December 2026 · Internal

The KAM ERP has been online since 14 December 2026. This note lists every change since then, what each one means for the company, and the decisions that need you.

## In one page

| Item | Status |
| --- | --- |
| **Newest patch** | Version 1.7.1: contracts **with no end date**, and the deal sets the price of a custom package. |
| **Patches since going online** | 12 |
| **Live at** | `kamteamerp-taupe.vercel.app/erp/auth/` |
| **Still to do before version 1.7.1 works online** | Run the biweekly database file in Supabase (version 1.7), then upload the last changes. About 10 minutes, done by the CTO. Version 1.7.1 needs no database change. |
| **Needs you** | 5 decisions (see the end of this note). |

## Version 1.7.1 — Ongoing contracts and custom prices (15 December)

**Contracts with no end date.** When a contract is sent, Sales now chooses the **Contract length**:

| Choice | What it means |
| --- | --- |
| Fixed | The contract ends after 1 to 60 months. Before the end, Sales opens a renewal. |
| Ongoing | No end date. It runs until the client or KAM TEAM cancels with 30 days written notice. No renewal is needed. |

The contract says this in plain words. For an ongoing contract, the total shows the **first 12 months**. Monthly billing continues until someone ends the contract.

**The deal sets the price of a custom package.** On a deal with a custom package, **MRR** is now the monthly fee that is billed, and **VALUE** is the setup fee + 12 × MRR. Before, these two boxes were only a forecast, so a new price typed there was never billed. Draft proposals take the new price at once. An approved or sent proposal stays locked and takes it with **NEW VERSION**.

**How staff use it, step by step:**

1. On the proposal, click **SEND TO CLIENT TO SIGN →**.
2. In **Contract length**, choose **Fixed** or **Ongoing**.
3. Fill in the dates and click **SEND TO CLIENT TO SIGN →**.
4. To change a custom price: **02 PIPELINE** → the deal → **EDIT** → type the new **MRR** (monthly fee) → **SAVE**.
5. If the message says the proposal **IS LOCKED**: open the proposal → **NEW VERSION** → approve and send it again.
6. To end an ongoing contract after notice: **04 CONTRACTS** → the contract → **END CONTRACT**.

**Why it matters.** Most monthly clients stay for years: they no longer need a new contract every year. And a price agreed with a client is typed once, on the deal, and is the price that is billed.

**Also in 1.7.1:** a clear message when the contract length is left empty. The PDF guides are named **ver 1.7.1**.

## Version 1.7 — Biweekly payments (15 December)

**What changed.** On a proposal, Sales now chooses **How the client pays**:

| Choice | What the client pays |
| --- | --- |
| 50% setup deposit, then one invoice a month | The normal way. Nothing changes. |
| Biweekly, NO setup deposit | Nothing before work starts. Two invoices a month, 15 days apart. The setup fee is split over the first invoices. |
| Biweekly, with the 50% setup deposit | The deposit first, then half of the monthly fee twice a month. |

**Example.** Setup $1,000 split over 4 invoices, monthly fee $600: the client pays $250 or $550 on each of the first 4 invoices, then $300 twice a month. The total per year stays the same.

**Why it matters.** It makes it easier for small clients to say yes, because they don't need a large amount on day one.

**What stays safe:**
- Biweekly invoices are made by the ERP on their own day. A person still approves each one before it is sent.
- An invoice is never billed twice.
- With no deposit, commissions and client tokens are paid when the client has paid **half of the setup fee**. That is the same amount as with a deposit, only later.
- The contract text changes **only** for clients without a deposit: it says that no deposit is paid and how the setup fee is split.

**Also in 1.7:**
- If the proposal summary is left empty, the ERP writes it from the packages, with the **marketing** that is included named in it. If a summary leaves the marketing out, Sales sees a warning and an **ADD IT →** button.
- The PDF guides are updated and named **ver 1.7**.

## All patches since going online

| Date | Patch | What it means for KAM |
| --- | --- | --- |
| 14 Dec | **Whole ERP online with Supabase** | Everyone works on the same live system from any browser. |
| 14 Dec | **Custom package and live client portal** | A client can get their own price and scope. Clients follow their project live. |
| 14 Dec | **One CEO only** | K. Manalese is the only CEO account. |
| 14 Dec | **Service Discount Tokens and work assets** | Clients who refer clients get a discount on another service. Clients get their finished work in their portal. |
| 14 Dec | **Health Center, pictures and requests** | Clients ask for help, complain or ask for changes with pictures, in one place. |
| 15 Dec | **Employee tutorial and All Access reviewers** | Staff have a guide for handing in work. Any other All Access account can check the quality of a person's work. |
| 15 Dec | **Whole-department access and team accounts** | One person can act for a whole department. The 13 team accounts are set up. |
| 15 Dec | **KAM TEAM logo** | The same logo on every screen and printout. |
| 15 Dec | **Wise, Remitly and client payments** | Clients pay from the invoice by Wise, Remitly or a bank QR, then press **I'VE PAID**. Finance checks the money and records it. Part payments are allowed. |
| 15 Dec | **Client login fix** | If a client has no email, or the email is already used, staff type it once and the login is made in the same step. |
| 15 Dec | **Version 1.7: biweekly payments** | See above. |
| 15 Dec | **Version 1.7.1: ongoing contracts and custom prices** | See above. |

## What was checked

| Check | Result |
| --- | --- |
| Full test from lead to paid invoices, on a copy of the system with a made-up client | Passed |
| The normal 50% deposit plan still works the same | Passed |
| Biweekly with a deposit, and with no deposit | Passed |
| Never billed twice; no deposit invoice for a no-deposit client | Passed |
| The new database file runs safely twice, on MariaDB and on Postgres | Passed |
| If the new code goes online before the database file, normal proposals still work | Passed |
| Ongoing contract from sending to signing; changing the end date on a draft contract | Passed |
| Deal price changes reach Draft proposals, and NEW VERSION of a locked one | Passed |
| The live Supabase database | Not yet: after the database file is run |

## Known limits

- Client referral tokens can't be used on biweekly invoices yet.
- The ERP does not email clients. Staff tell clients by phone or message when something is ready.
- The CTO's monthly report has no fixed date and no reminder in the ERP. The report reaches you only when the CTO clicks **PUBLISH TO CEO**.

## Decisions for the CEO

| # | Decision | Recommendation |
| --- | --- | --- |
| 1 | **Read the new contract wording** for clients without a deposit (payment clause and the part above the signature). | Approve it, or send changes, before the first no-deposit client signs. |
| 2 | **Who may offer "no setup deposit"?** Today anyone in Sales can choose it, without approval. | Allow it only with CFO or CEO approval, or only below a setup amount you set. |
| 3 | **Ongoing contracts**: should they be the default for monthly clients? | Keep Fixed as the default; use Ongoing when the client asks for no end date. |
| 4 | **Day of the monthly KPI report** from every chief to you. | The 5th of each month, with a reminder in the ERP. |
| 5 | **Security before real client data**: make the code on GitHub private, make everyone change their starting password, turn the sign-in phone code (MFA) back on for staff, and replace the shared testing password. | Approve all four for this week. |
