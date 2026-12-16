# KAM ERP — How Each Workflow Works · Part 5: People (CHRO)

Version 1.7.1 · For the CHRO, HR staff, managers and every employee · Part 5 of 7

The People system looks after **every employee from hiring to leaving**: attendance, leave, performance, cases, and the inputs Finance needs for payroll.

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

## Level 1: People in the whole ERP

![Level 1: People](img/flow/chro-l1.svg)

## Every component: who and when

| Tab | What it does | Who uses it | When |
| --- | --- | --- | --- |
| **Overview** | DAILY, WEEKLY, MONTHLY, SECURITY REPORTS | HR and the CHRO | Start of every day |
| **Me** | Clock in / out, request leave, read & acknowledge, COE, report a concern | **Every employee** | Every workday |
| **Employees** | Directory, org chart, alerts, pay changes, private data, status changes, extra positions | HR staff, CHRO | When someone joins, changes or leaves |
| **Attendance** | Daily board, TO FIX, corrections, record a day | HR staff; managers see their team | Daily |
| **Leave** | Requests, approve / reject, balances | Managers and HR | When a request arrives |
| **Recruitment (Hiring)** | Requisitions, candidates, offers, create employee, retention | Recruitment, hiring managers, CHRO | When a role is needed |
| **Onboarding** | New-hire checklist, signed documents, IT acknowledgment, training | HR and the new hire's manager | First weeks of a new hire |
| **Workforce** | Answer Delivery's requests for people | HR proposes; CHRO approves | When the COO asks |
| **Performance** | Reviews, PIPs, surveys | Managers and HR | Review cycle; when a gap appears |
| **Cases** | Complaints and discipline | HR and the CHRO | When a concern is raised |
| **Separation** | Leaver checklist, exit interview, COE, complete | HR and the CHRO | From notice to the last day |
| **Payroll** | Check attendance, leave, overtime; send to Finance | HR staff | Each pay period end |
| **Plan** | Planned headcount per division | CHRO | When plans change |
| **KPI** | Month close for People | CHRO | Month end |

## Workflow A: hiring to the first day

![Level 2: hiring to first day](img/flow/chro-hire-l2.svg)

| # | Who | What they press | When |
| --- | --- | --- | --- |
| 1 | Hiring manager / COO | **REQUEST WORKFORCE →** or asks HR | When a role is needed |
| 2 | Recruitment Officer | **NEW REQUISITION →** | Same week |
| 3 | CHRO | **APPROVE & OPEN →** | Before advertising |
| 4 | Recruitment Officer | **ADD CANDIDATE →**: Applied → Screen → Skills Test → Interview → Offer | As candidates come in |
| 5 | Recruitment Officer | **SEND OFFER →**, **RECORD OFFER ANSWER →**, **CREATE EMPLOYEE →** | After the final interview |
| 6 | CTO / IT Admin | **CREATE USER →** (identity checked). The person sets their own password and MFA | Before day 1 |
| 7 | HR + manager | Onboarding BOARD: checklist, signed contract, NDA, IT acknowledgment | First days; no system access before the IT acknowledgment is signed |

![Level 3: one candidate](img/flow/chro-hire-l3.svg)

## Workflow B: attendance and leave

![Level 2: attendance and leave](img/flow/chro-day-l2.svg)

- **Clock in** when you start and **clock out** when you finish, every workday.
- Every correction keeps the original record and the reason.
- Approved leave shows as Leave in attendance and lowers Delivery capacity by itself. You cannot approve your own leave.

## Workflow C: payroll inputs to Finance

![Level 2: payroll](img/flow/chro-pay-l2.svg)

Fix attendance **before** you press SEND TO PAYROLL →. Finance never changes HR inputs.

## Workflow D: workforce requests from Delivery

![Level 2: workforce requests](img/flow/chro-wf-l2.svg)

## Workflow E: performance reviews and PIPs

![Level 2: performance](img/flow/chro-perf-l2.svg)

## Workflow F: HR cases

![Level 2: HR case](img/flow/chro-case-l2.svg)

![Level 3: case statuses](img/flow/chro-case-l3.svg)

- After the first notice is served, the employee gets **at least 5 days** to respond.
- Retaliation against someone who raised a concern is a case of its own: **RETALIATION CONCERN →**.

## Workflow G: separation (someone leaves)

![Level 2: separation](img/flow/chro-sep-l2.svg)

| # | Who | What | When |
| --- | --- | --- | --- |
| 1 | HR | **START SEPARATION →** with the reason and last working day | When notice is given |
| 2 | CTO / IT | ACCESS_REVOKE task: suspend, disable, log out everywhere | **On the last day, not later** |
| 3 | CFO / Payroll Officer | FINAL_PAY task: **PREPARE FINAL PAY →** | Before the final pay date |
| 4 | Leaver + HR | Return devices and assets; **EXIT INTERVIEW →** (or note that the person declined) | Last week |
| 5 | HR | COE: **UPLOAD COE →**, **MARK ISSUED →**; **COMPLETE →** when everything is done | Due within 3 days of the request |

## Rules for People

- **Never record religious or spiritual data.**
- Names and emails live only in the user account (**FIX NAME / EMAIL →**).
- Private data is encrypted. **REVEAL FOR 60 SECONDS →** is logged.
- Reject candidates only for qualifications or conduct, and say which. Candidate data is kept only for the retention period.
