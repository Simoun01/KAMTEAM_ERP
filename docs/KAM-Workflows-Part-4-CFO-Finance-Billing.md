# KAM ERP — How Each Workflow Works · Part 4: Finance and Billing (CFO)

Version 1.7.1 · For the CFO, Finance Manager, Billing, Collection, Commission and Payroll Officers, Accountant and Compliance · Part 4 of 7

The Finance system **approves, bills, collects, pays and closes the month**. Billing is covered in the most detail: the normal plan, the biweekly plan and the plan with no setup deposit.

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

## Level 1: Finance in the whole ERP

![Level 1: Finance](img/flow/cfo-l1.svg)

## Every component: who and when

| Tab | What it does | Who uses it | When |
| --- | --- | --- | --- |
| **Overview** | MY QUEUE, DAILY (cash, receivables, payables), WEEKLY, MONTHLY | Everyone in Finance | Start of every day |
| **Approvals** | Contract reviews, discounts, activations, tool costs: APPROVE / REJECT / PUT ON HOLD | CFO decides; finance staff may recommend | Oldest first, every day |
| **Billing** | TO BILL, MONTHLY RUN, invoices: draft, approve, send, record payment, void | Billing Officer drafts; CFO (or any second person) approves | The day a contract is signed; every month; every 15 days for biweekly |
| **Payments** | COLLECTIONS, reminders, escalation, reconciliation, PAYMENT QR, partner plan payments | Collection Officer; CFO watches | Daily; reconcile after checking the bank |
| **Commissions** | Eligibility, approval, cash or SDT, partner statements, PAYOUTS | Commission Officer prepares; CFO approves | When a client pays; payouts weekly after the Wednesday cutoff |
| **Expenses** | Expenses, payables calendar, payroll, final pay | Accountant / Payroll Officer prepare; CFO approves and authorizes | When spent; each pay period; when someone leaves |
| **Cash** | Bank balances, forecast, budget vs actual, margin, hourly cost rates, period lock | Accountant (balances), Finance Manager (budget, rates), CFO | Month end |
| **KPI** | Month close for Finance | CFO | By the close date |

## The three ways a client can pay

The plan is chosen on the **proposal** (EDIT → HOW THE CLIENT PAYS). It then goes onto the contract.

| Plan | Before work starts | After that |
| --- | --- | --- |
| **Normal** | **50% setup deposit.** The other 50% is due on the balance date (BalanceDue1) | One invoice a month for the monthly fee, from the monthly start date |
| **Biweekly** | 50% setup deposit, like the normal plan | **Two invoices a month, 15 days apart**, each with **half** of the monthly fee: 24 a year, the same yearly total |
| **Biweekly, NO setup deposit** | **Nothing.** Work can start without a deposit | The setup fee is **split over the first N biweekly invoices** (N = 1 to 24). The monthly fee starts **after the setup is paid**, **together** with it, or **on a date you pick** |

### Worked example (the screen with "split over 2 invoices")

Setup fee US$1,400, monthly fee US$1,400. Plan: Biweekly, no setup deposit, split over **2** invoices. The first biweekly invoice is on 1 February.

| Invoice | Date | Monthly fee starts **after** the setup | Monthly fee **together** with the setup |
| --- | --- | --- | --- |
| 1 | 1 Feb | Setup part 1: 700.00 | 700.00 + 700.00 = 1,400.00 |
| 2 | 16 Feb | Setup part 2: 700.00 | 700.00 + 700.00 = 1,400.00 |
| 3 | 1 Mar | Half monthly fee: 700.00 | 700.00 |
| 4 | 16 Mar | Half monthly fee: 700.00 | 700.00 |
| ... | the 1st and 16th of every month | 700.00 | 700.00 |

**Rules for this plan:**
- Each setup part = setup ÷ N. The last part takes any leftover cents.
- If the contract ends early, the monthly fee stops, but the setup parts are still owed.
- The last setup invoice must fall before the contract's end date. Otherwise the ERP refuses the dates.

## Workflow A: billing on the normal plan

![Level 2: billing, normal plan](img/flow/cfo-bill-l2.svg)

| # | Who | What they press | When |
| --- | --- | --- | --- |
| 1 | CGO / Account Manager | **MARK SIGNED →** on the contract | Day 0 |
| 2 | Billing Officer | Billing → TO BILL: **DRAFT DEPOSIT →** (50% of the setup) | The same day |
| 3 | CFO (never the person who drafted it) | Open the draft, check the lines, **APPROVE →** | As soon as it is drafted |
| 4 | Billing Officer | **PRINT INVOICE →**, **MARK SENT →**. The client sees it in the portal | After approval |
| 5 | Client | **PAY →** (QR or link), then **I'VE PAID →** with the transaction ID | By the due date |
| 6 | Collection Officer | The COLLECTION task arrives. Check the bank, then **RECORD PAYMENT →** (fields already filled in; the task closes itself) | Usually within 1 business day |
| 7 | CFO | Approvals: **AUTHORIZE ACTIVATION →** when all 5 checks pass | After the payment is recorded |
| 8 | Billing Officer | On the balance date: **DRAFT BALANCE →** (the other 50%), then approve, send and collect | BalanceDue1 |
| 9 | The ERP | Makes this month's **monthly drafts by itself** when the person who creates invoices opens the ERP. **GENERATE MONTHLY DRAFTS →** is only for a missed month | Every month from the monthly start date |
| 10 | CFO, Billing Officer | **APPROVE →** each draft, send, and the same PAY / RECORD PAYMENT steps | Every month |

![Level 3: one invoice](img/flow/cfo-bill-l3.svg)

**Invoice statuses:** Draft → Approved → Sent → Partially Paid → Paid, or **Void**. A wrong invoice is **VOIDED** and a new one is issued. Invoices are never deleted.

## Workflow B: billing on the biweekly plans

![Level 2: biweekly plan](img/flow/cfo-biw-l2.svg)

| # | Who | What they press | When |
| --- | --- | --- | --- |
| 1 | Sales | Proposal **EDIT →**: HOW THE CLIENT PAYS = Biweekly, or Biweekly NO setup deposit + **SPLIT THE SETUP FEE OVER HOW MANY BIWEEKLY INVOICES** | While writing the proposal |
| 2 | Sales | **SEND TO CLIENT TO SIGN →**: date of the first biweekly invoice, and when the monthly fee starts | When the proposal is Ready |
| 3 | Client | Signs in the portal | When they read it |
| 4 | The ERP | Drafts **each invoice on its own day**: invoice 1, invoice 2 fifteen days later, then the same two days every month. Never before its day | Every 15 days |
| 5 | Billing Officer + CFO | **APPROVE →** (second person), **MARK SENT →** | On the invoice day |
| 6 | Client | **USE MY TOKENS →**, **PAY →**, **I'VE PAID →** | By the due date |
| 7 | Collection Officer | Check the bank, **RECORD PAYMENT →** | Usually within 1 business day |

![Level 3: what goes on each biweekly invoice](img/flow/cfo-biw-l3.svg)

**Activation with no deposit:** the activation check sees that the contract has no setup deposit. The CFO can authorize at once, as long as the contract and payment plan pass.

## Workflow C: approvals and the activation gate

![Level 2: approvals](img/flow/cfo-appr-l2.svg)

![Level 3: activation gate](img/flow/cfo-appr-l3.svg)

**The 5 activation checks:** the contract, the deposit invoice, the payment, the allocation and the ledger.
- **REJECT →** sends an ISSUE task to the Collection Officer.
- **PUT ON HOLD →** makes a follow-up task.

## Workflow D: collections and reconciliation

![Level 2: collections](img/flow/cfo-col-l2.svg)

| Days late | Colour | What to do |
| --- | --- | --- |
| 0–30 | Green | **REMIND →**: record what was sent and any promise-to-pay date |
| 31–60 | Amber | **ESCALATE →** when reminders fail. The account manager is told |
| Over 60, or a broken promise | Red | The CFO follows up personally; check ENDED CONTRACTS for anything left open |

Payments can only be marked **Paid** by **RECORD PAYMENT → after checking the bank**. A QR scan or a client's message never marks an invoice paid.

## Workflow E: commissions and partner payouts

![Level 2: commissions and payouts](img/flow/cfo-com-l2.svg)

![Level 3: one commission line](img/flow/cfo-com-l3.svg)

- Commission is earned only on money received.
- A terminated partner earns nothing.
- A Client Referral line is always paid as **SDT**: tokens for the client whose code was used.
- Partners with a portal login are paid only through their payout request: US$100 minimum, ID approved. The cutoff is every **Wednesday 11:59 PM US Eastern**, and payment follows within 2–3 business days.

## Workflow F: expenses, payables and payroll

![Level 2: expenses and payroll](img/flow/cfo-exp-l2.svg)

| What | Prepares | Approves | When |
| --- | --- | --- | --- |
| Expense | Accountant: **RECORD EXPENSE →** with receipt | CFO: **APPROVE →**, then **SCHEDULE →**, **MARK PAID →** | When spent; the date sets the period |
| Payroll | HR sends the inputs; Payroll Officer: **PREPARE PAYROLL TOTALS →** | CFO: **AUTHORIZE →** | Each pay period |
| Final pay | Payroll Officer: **PREPARE FINAL PAY →** | CFO | When HR sends a separation |

## Workflow G: closing the month

![Level 2: closing the month](img/flow/cfo-close-l2.svg)

## Rules for Finance

- **Nobody approves their own work.** Payroll, commissions, payouts, expenses and tool costs **always** need a second person, even in one-person mode.
- Never store card numbers or full bank account numbers: bank name and last 4 digits only.
- Delivery costs must be marked correctly, because they count in gross margin.
