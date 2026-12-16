# KAM ERP — How Each Workflow Works · Part 3: Delivery (COO)

Version 1.7.1 · For the COO, division managers, project managers, producers, QA, account managers and support · Part 3 of 7

The Delivery system turns a **signed contract into finished work** the client accepts. It also handles reports, support, timesheets and staff capacity.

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

## Level 1: Delivery in the whole ERP

![Level 1: Delivery](img/flow/coo-l1.svg)

## Every component: who and when

| Tab | What it does | Who uses it | When |
| --- | --- | --- | --- |
| **Overview** | MY QUEUE, DAILY, WEEKLY, MONTHLY, SECURITY REPORTS | Everyone in Delivery | Start of every day |
| **Onboarding** | SCOPE REVIEW of proposals, IN ONBOARDING (signed contracts), INTAKE → START CLIENT | COO, division managers; project managers do the checklist | When a proposal or signed contract arrives |
| **Projects & Tasks** | Tasks, milestones, assets for the client, weekly health, hold, handover | Project managers, producers, COO | Every day |
| **QA** | Reviews, defects, approve, QA exceptions | QA reviewers and engineers; COO assigns | When work is SUBMITTED FOR QA |
| **Acceptance** | Send deliverables to the client, handover | Account managers, project managers | After QA approves |
| **Timesheets** | MY WEEK, SUBMIT WEEK, APPROVALS | Everyone in Delivery logs; managers approve | Daily logging; submit at the end of the week |
| **Capacity** | HEAT MAP, SET ALLOCATION, WORKFORCE REQUESTS | COO, division managers | Weekly planning |
| **Reports** | Client reports: draft, report QA, approve, send, correct | Preparers, report QA, account manager, sender | On each client's schedule (NEXT DUE) |
| **Support** | Tickets, complaints, change requests within the SLA | Support, account managers, project managers | As tickets arrive; watch the SLA column |
| **Success** | Account health, concerns, renewal reviews, offboarding | Account managers, COO | Weekly; renewals 90 days ahead |
| **Continuity** | Client notices about incidents; staff check-ins in a typhoon or outage | COO, account managers; every staff member answers | When an event happens |
| **KPI** | Month close for Delivery | COO | Month end |

## Workflow A: client onboarding

![Level 2: client onboarding](img/flow/coo-onb-l2.svg)

| # | Who | What they press | When |
| --- | --- | --- | --- |
| 1 | COO / division manager | IN ONBOARDING: open the signed contract | After MARK SIGNED |
| 2 | COO / division manager | **EDIT OWNERS →**: division manager, project manager, service owner | Same day |
| 3 | CFO | **AUTHORIZE ACTIVATION →** (deposit paid, all checks pass) | When the deposit is recorded |
| 4 | COO | **ACTIVATE PROJECT →** | After authorization |
| 5 | Project manager | **RECORD KICKOFF →**, **REQUEST CLIENT ACCESS →**, **REQUEST WORKFORCE →** if short of people | Kickoff week |
| 6 | Project manager | Finish the checklist, then **START IMPLEMENTATION →** | When all flags are green |

![Level 3: normal start or fast start](img/flow/coo-onb-l3.svg)

**Fast start:** INTAKE → **START CLIENT** starts a signed client now and bills later. You must give a pay-by date and a reason. The deposit is still billed. A contract with **no setup deposit** (biweekly plan) starts without one.

## Workflow B: one deliverable, from task to client acceptance

![Level 2: one deliverable](img/flow/coo-prj-l2.svg)

| # | Who | What they press | When |
| --- | --- | --- | --- |
| 1 | Project manager | **NEW TASK →**: producer, milestone, priority, deadline; tick "Client acceptance required" if needed | At planning |
| 2 | Producer | **START →**; **BLOCK →** with the dependency owner if stuck; log hours | By the deadline |
| 3 | Producer | **SUBMIT FOR QA →**; **ADD ASSET FOR CLIENT →** (link or file) | When finished |
| 4 | QA reviewer (never the producer) | **ASSIGN REVIEWER →**, **RECORD REVIEW →**, **LOG DEFECT →** | When it reaches the QA queue |
| 5 | Producer | Fix, **MARK FIXED →**; QA **VERIFY →** or **REOPEN →** | After each defect |
| 6 | QA | **APPROVE →** (only QA marks work Completed) | All checks pass |
| 7 | Account manager | CLIENT REVIEWS: **SEND TO CLIENT →** | Same day |
| 8 | Client | Reviews: **ACCEPT →** or **REQUEST CHANGES →** | Their decision is stored with the date and version |
| 9 | Account / project manager | **START HANDOVER →**, **COMPLETE HANDOVER →** (documents, training, monitoring plan) | When all deliverables are accepted |

![Level 3: task statuses](img/flow/coo-prj-l3.svg)

## Workflow C: client reports

![Level 2: client reports](img/flow/coo-rep-l2.svg)

![Level 3: report statuses](img/flow/coo-rep-l3.svg)

| Step | Who | When |
| --- | --- | --- |
| Draft: **DRAFT REPORT →**, **ADD METRIC →**, **EDIT SUMMARY →** | Report preparer | Before NEXT DUE |
| **SUBMIT FOR REPORT QA →** / **REPORT QA →** | Preparer / a different person | Same week |
| **APPROVE THIS VERSION →**, **PRINT / PDF →**, **RECORD SEND →** | Account manager / sender | On the due date |
| **CORRECT (NEW VERSION) →** | Account manager | When a mistake is found after sending |

## Workflow D: support tickets

![Level 2: support tickets](img/flow/coo-sup-l2.svg)

- Portal requests arrive by themselves. Requests by phone, email or chat get a **NEW TICKET →**.
- **WAITING ON CLIENT →** pauses the SLA clock.
- New scope goes to Sales. A security or data issue goes to the CTO **at once**: security issues never wait in the support queue.

## Workflow E: timesheets and capacity

![Level 2: timesheets and capacity](img/flow/coo-ts-l2.svg)

Approved hours feed **billing, margin and payroll**. You cannot approve your own week. Approved leave lowers capacity by itself.

## Rules for Delivery

- The producer never reviews their own work. Only QA marks work Completed.
- Only the client can accept in the portal. Staff cannot accept for the client.
- Never put numbers in a report that you cannot back up with evidence.
- Overdue invoices show on account health for context only. Collections stay with the CFO.
