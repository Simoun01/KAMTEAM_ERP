# KAM ERP — How Each Workflow Works · Part 1: The Whole ERP

Version 1.7.1 · For every KAM employee · Part 1 of 7 · Parts: 1 Whole ERP · 2 Growth (CGO) · 3 Delivery (COO) · 4 Finance and Billing (CFO) · 5 People (CHRO) · 6 Systems (CTO) · 7 Client and Partner Portals

This guide shows **how the work moves** through the KAM ERP: what each part does, **who** does each step and **when**. Every workflow has flowcharts at three levels. The button names are the same as on the screen.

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

## The systems of the ERP

| System | Run by | What it is for |
| --- | --- | --- |
| **CEO dashboard** | CEO (K. Manalese) | Read-only. Sets the KPI targets and reads every chief's monthly numbers and comments. |
| **Growth (CGO)** | Chief Growth Officer | Leads, deals, proposals, contracts, clients, Growth Partners. |
| **Delivery (COO)** | Chief Operating Officer | Onboarding, projects and tasks, QA, client acceptance, reports, support, timesheets, capacity. |
| **Finance (CFO)** | Chief Financial Officer | Approvals, billing (invoices), payments and collections, commissions, expenses, payroll, cash and month close. |
| **People (CHRO)** | Chief Human Resources Officer | Employees, attendance, leave, hiring, onboarding, performance, cases, separation, payroll inputs. |
| **Systems (CTO)** | Chief Technology Officer | Logins and access, tools, GoHighLevel, devices and client assets, security incidents, data privacy. |
| **Client portal** | The client | Sign, review work, read reports, pay invoices, ask for help. |
| **Partner portal** | Growth Partners | Refer clients, see commissions, request payouts. |

## Level 1: one client through the whole ERP

![Level 1: one client through the whole ERP](img/flow/erp-l1.svg)

| Step | Who | When | Where |
| --- | --- | --- | --- |
| 1 Lead and deal | Sales rep, CGO | The day the lead comes in | Growth: Pipeline |
| 2 Proposal | Sales; scope check by Delivery (and CTO for technical work) | After the good call | Growth: Proposals; Delivery: Onboarding (Scope Review) |
| 3 Contract | CGO / Account Manager; CFO checks it | After the proposal is accepted | Growth: Contracts; Finance: Approvals |
| 4 Signature | Client | When the contract is sent | Client portal: Proposal & Contract |
| 5 Deposit | Billing Officer drafts, CFO approves, Collection Officer records the payment | The day it is signed | Finance: Billing, Payments |
| 6 Activation | CFO | When the deposit is paid (or at once if there is no deposit) | Finance: Approvals |
| 7 Delivery | COO, Project Manager, producers, QA | After activation | Delivery: Onboarding, Projects, QA |
| 8 Acceptance | Client | When a deliverable passes QA | Client portal: Reviews |
| 9 Monthly billing | ERP makes the drafts; Finance approves and sends | Every month, or every 15 days on the biweekly plan | Finance: Billing |
| 10 Health and renewal | Account Manager, COO, CGO | Weekly health check; renewals 90 / 60 / 30 days before the end | Delivery: Success; Growth: Contracts |

**People, Systems, the CEO and the Partner portal support every step.** People provides staff and hours, Systems provides logins and keeps data safe, the CEO reads the results, and partners bring in new clients.

## How work moves between people: MY QUEUE tasks

Systems never change each other's records. When one person needs another team, the ERP creates a **task**. It shows up in the other person's **MY QUEUE**, with the soonest due first.

![Level 2: how work moves between systems](img/flow/erp-task-l2.svg)

| Task | Sent by | Goes to | When it is made |
| --- | --- | --- | --- |
| SCOPE | Sales (proposal) | Delivery division manager; CTO for technical work | SUBMIT FOR SCOPE REVIEW → |
| DISCOUNT | Sales (proposal) | CFO | Discount above the threshold |
| CONTRACT_REVIEW | CGO / Account Manager | CFO | SEND FOR COMPLIANCE REVIEW → |
| PROPOSAL_REPLY | Client portal | Deal owner (Sales) | Client accepts or declines |
| ACTIVATION | Contract MARK SIGNED → | CFO | At once |
| COLLECTION | Client portal | Collection Officer | Client presses I'VE PAID → or USE MY TOKENS → |
| ACCESS_GRANT / ACCESS_REVOKE | Sales, Delivery, HR | CTO / IT Admin | Login request, new client access, joiner, leaver |
| WORKFORCE | Delivery | CHRO | REQUEST WORKFORCE → |
| PAYROLL / FINAL_PAY | HR | CFO | SEND TO PAYROLL →, START SEPARATION → |
| SECURITY | Anyone | CTO | REPORT SECURITY INCIDENT → |
| TOOL_COST | CTO | CFO | A new tool costs money |
| CEO_APPROVAL | CTO | CEO | A client notice about personal data |
| REFERRAL / SERVICE_INTEREST | Partner or client portal | Sales / Account Manager | Partner refers a client; client presses ASK ABOUT THIS → |

![Level 3: one task](img/flow/erp-task-l3.svg)

**Rules for every task:**
- You cannot decide a task you asked for yourself. A second person must decide it.
- **One-person mode** is the only exception. It covers only scope, discount, contract review and activation for your own clients.
- A closed task never changes. A correction is a **new** task.

## Every month: closing the month for the CEO

![Level 2: closing the month](img/flow/erp-kpi-l2.svg)

| Step | Who | When |
| --- | --- | --- |
| Set the targets (green / amber / red) | CEO only, TARGETS tab | Before the period |
| Work out the automatic KPIs | The ERP, from real records | All month |
| CLOSE PERIOD: check the AUTO values, type the manual ones, write 2 sentences of commentary | Each chief (CGO, COO, CFO, CHRO, CTO), KPI tab | Month end |
| PUBLISH TO CEO → | Each chief | By the agreed close date |
| Read the dashboard | CEO | After publishing |

If an automatic number looks wrong, **fix the record it comes from** (a missing invoice or timesheet), not the number.

## Any day: a security problem

![Level 2: someone sees a security problem](img/flow/erp-sec-l2.svg)

- Anyone who sees something wrong presses **REPORT SECURITY INCIDENT →** at once. They do not investigate, delete or hide anything.
- The CTO team picks it up **within 1 hour**.
- If personal data is involved, the NPC decision is made **within 72 hours**.
- The reporter can follow it under **SECURITY REPORTS** on Overview.

## Rules that apply everywhere

- **Nothing is deleted.** Records are ended, cancelled, voided or closed, so the history stays.
- **No self-approval.** A second person approves. One-person mode covers only your own client proposals, contracts, activation and client invoices.
- **No passwords, keys or card numbers in any text box.** The ERP refuses them. Credentials live only in the CTO vault.
- **Money is worked out by the server**, never in the browser.
- **The audit log (HISTORY)** records who did what and when. It cannot be edited.

The other six Parts show each system in detail.
