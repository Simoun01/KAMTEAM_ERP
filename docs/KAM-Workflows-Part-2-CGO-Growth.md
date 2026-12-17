# KAM ERP — How Each Workflow Works · Part 2: Growth (CGO)

Version 1.7.1 · For the CGO and everyone in Sales, Partnerships and Account Management · Part 2 of 7

The Growth system takes a business from **first contact to a signed contract**. It also keeps the client record, the Growth Partners and the renewals.

## How to read the flowcharts

| Level | What it shows | Read it when |
| --- | --- | --- |
| **Level 1** | The big picture: which systems send work to which. | You want to know where your work comes from and where it goes. |
| **Level 2** | One workflow: each column is a person or team, each box is a step, top to bottom in time order. | You want to know who does the next step and when. |
| **Level 3** | One record (an invoice, a proposal, a task...): every status and every yes / no question. | Something is stuck and you want to know why. |

| Shape | Means |
| --- | --- |
| Black box | Start or end. |
| Cream box | A step a person does. Words in CAPITALS with → are the buttons in the ERP. |
| Six-sided box with an orange edge | A question. **yes** goes down, **no** goes to the right (unless the arrow says otherwise). |
| Grey box on the right | What happens when the answer is no. |
| Dashed box | The ERP does it by itself. Nobody presses a button. |
| Orange column or pink box | The client or partner, working in their portal. |
| Dashed arrow | Goes back to an earlier step, or repeats. |
| Small orange words at the top of a box | **When** the step happens. |

## Level 1: Growth in the whole ERP

![Level 1: Growth](img/flow/cgo-l1.svg)

## Every component: who and when

| Tab | What it does | Who uses it | When |
| --- | --- | --- | --- |
| **Overview** | MY QUEUE, DAILY, WEEKLY, MONTHLY, SECURITY REPORTS | Everyone in Growth | Start of every day; WEEKLY at the weekly meeting |
| **Clients** | Company record: contacts, deals, contracts, invoices, health. Statuses: Prospect → Onboarding → Active → Paused → Former | Sales, Account Managers, CGO | When a new company appears; whenever a contact changes |
| **Pipeline** | Leads and deals on a BOARD or LIST, INTAKE, GHL import / export, partner referrals | Sales reps (own deals), Account Managers (renewals), CGO (all) | Same day a lead arrives; stages move after every call |
| **Proposals** | Priced proposals from the packages; scope review; send; answer. PACKAGES tab (CGO only) | Sales and Account Managers; CGO keeps the packages | After a good call; within the deal's timeline |
| **Contracts** | Order form, compliance review, signature, renewals, ending | CGO and Account Managers; CFO reviews | After the proposal is accepted; renewals at 90 / 60 / 30 days |
| **Partners** | Growth Partners: register, verify, activate, tree, ID check, statements | CGO and the partnership team | When a partner applies or refers; ID check before the first payout |
| **KPI** | Month close for Growth: publish to the CEO | CGO | Month end, by the close date |

## Workflow A: lead to deal

![Level 2: lead to deal](img/flow/cgo-deal-l2.svg)

| # | Who | What they press | When |
| --- | --- | --- | --- |
| 1 | Sales rep or coordinator | Pipeline: **NEW LEAD →**. Company, contact, package (or CUSTOM with its own name and prices), consent boxes, client referral code | The day the lead comes in |
| 2 | Sales rep | First call; **INTAKE →** records goals and the recommended package | Within the first days |
| 3 | CGO | Moves the deal to **Qualified** (this needs the CGO and a recommended package) | After intake |
| 4 | Sales rep | **CALL WENT WELL: MAKE CLIENT LOGIN →**. Give the password by phone or video call, never in chat | Right after the good call |
| 5 | Sales rep | **NEW PROPOSAL →** | Same day or next day |

![Level 3: deal stages](img/flow/cgo-deal-l3.svg)

**Deal value** = setup + 12 × monthly fee. For a **CUSTOM** package, the deal's VALUE and MRR *are* the price. If you change them, the draft proposal changes too. A locked proposal needs **NEW VERSION →** to take the new price.

**Monthly fee only (no setup fee):** pick **CUSTOM** and type **0** as the setup price, so VALUE = exactly 12 × MRR. The client pays no setup fee and no deposit, the contract says so, and billing starts with the first monthly invoice. List the work only under *Included every month*.

**Account ownership and milestones:** every proposal and new contract now has an *Account ownership and admin access* section and a *Milestones and deliverables* section. They say KAM TEAM may set up milestones and assign deliverables as soon as the client's portal account exists, without waiting for a payment. A contract that was **Sent** before this change shows **UPDATE TO NEW TERMS →**; pressing it reissues the contract and the client signs the new version in the portal.

## Workflow B: proposal

![Level 2: proposal](img/flow/cgo-pro-l2.svg)

| # | Who | What they press | When |
| --- | --- | --- | --- |
| 1 | Sales / Account Manager | **ADD PACKAGE →**, **ADD EXTRA LINE →**. **EDIT →** sets HOW THE CLIENT PAYS: normal, biweekly, or biweekly with no setup deposit | While writing |
| 2 | Sales | **SUBMIT FOR SCOPE REVIEW →** (in one-person mode: SUBMIT AND APPROVE →) | When the proposal is complete |
| 3 | Delivery division manager (and the CTO for technical work) | **APPROVE SCOPE →** or **REJECT →** with a reason | As soon as it reaches MY QUEUE |
| 4 | CFO | Only for a big discount: **APPROVE →** (never your own discount) | When it is Pending Discount |
| 5 | Sales | Status **Ready** → **SEND TO CLIENT →** (or SEND TO CLIENT TO SIGN →). The ERP does not email the client, so tell them it is there | Same day it is Ready |
| 6 | Client | Accepts, signs, presses **ASK FOR CHANGES →**, or **DECLINE PROPOSAL →** (possible until they sign; the unsigned contract is then cancelled) | Usually within days |
| 7 | Sales | A PROPOSAL_REPLY task arrives. Phone answer? **MARK ACCEPTED →** / **MARK DECLINED →** | When the client answers |
| 8 | All Access or CGO | Wrong proposal, or the client walked away: **DELETE PROPOSAL →** with a reason. It leaves the lists and the client portal; the unsigned contract is cancelled and open tasks close. Blocked once the contract is signed | When needed |

![Level 3: proposal statuses](img/flow/cgo-pro-l3.svg)

## Workflow C: contract

![Level 2: contract](img/flow/cgo-ctr-l2.svg)

| # | Who | What they press | When |
| --- | --- | --- | --- |
| 1 | CGO / Account Manager | **EDIT ORDER FORM →**: term (**Fixed**: 1–60 months, or **Ongoing**: no end date), billing, payment terms, notice days, report cadence | Right after acceptance |
| 2 | CGO / Account Manager | Read the **FINAL CHECK**, then **SEND FOR COMPLIANCE REVIEW →**. The order form locks | When everything matches |
| 3 | CFO | Approvals: **APPROVE →** / **REJECT →** | When it reaches MY QUEUE |
| 4 | CGO / Account Manager | **SEND FOR SIGNATURE →** | After approval |
| 5 | Client | Signs inside the contract in the portal; the signed PDF is stored by itself | When they read it |
| 6 | CGO / Account Manager | Check the signed copy, **MARK SIGNED →**. The deal becomes Closed Won and the ACTIVATION task goes to the CFO | The day it is signed |
| 7 | Watch | **RENEWALS 90 / 60 / 30** → **CREATE RENEWAL DEAL →** | 90, 60 and 30 days before the end |
| 8 | CGO | **END CONTRACT →** (Completed / Churned / Replaced) or **CANCEL CONTRACT →** before signature | When it ends |

![Level 3: contract statuses](img/flow/cgo-ctr-l3.svg)

## Workflow D: Growth Partners

![Level 2: Growth Partners](img/flow/cgo-ptr-l2.svg)

| # | Who | What happens | When |
| --- | --- | --- | --- |
| 1 | Partner | Applies online with a government ID (or the CGO uses **REGISTER PARTNER →**) | Any time |
| 2 | CTO / IT | PARTNER APPLICATION: **VIEW ID →**, **APPROVE →** or **REJECT →** | When it arrives in JOINERS / MOVERS / LEAVERS |
| 3 | Partner | **REFER A CLIENT →** in their portal | Any time; the first submission wins |
| 4 | Sales | **NEW CLIENT (GROWTH PARTNER) → CREATE →**: the partner is credited by itself | When the referral arrives |
| 5 | Partnership team | REFERRALS, **PRINT STATEMENT →**; ID CHECK before payouts | Monthly, or when asked |
| 6 | CFO | Commission after the client pays; payout after the Wednesday cutoff | Weekly |

![Level 3: partner status and term](img/flow/cgo-ptr-l3.svg)

## Rules for Growth

- Only market to people who agreed (consent boxes).
- Never promise scope that was not reviewed, or rankings, leads or revenue.
- Every export is logged with its purpose.
- **Client referral:** the existing client gets **5% of the new client's first setup deposit** in Service Discount Tokens (SDT).
