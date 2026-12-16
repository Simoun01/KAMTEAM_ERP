# KAM ERP — How Each Workflow Works · Part 6: Systems and Security (CTO)

Version 1.7.1 · For the CTO, IT Admin, System Administrator, Cybersecurity, Technical Support, Systems Architect, GHL Specialist and the DPO · Part 6 of 7

The Systems system controls **who can log in and what they can reach**, the tools KAM uses, devices and client assets, and the handling of **security incidents and personal data**.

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

## Level 1: Systems in the whole ERP

![Level 1: Systems](img/flow/cto-l1.svg)

## Every component: who and when

| Tab | What it does | Who uses it | When |
| --- | --- | --- | --- |
| **Overview** | DAILY, WEEKLY, MONTHLY, SECURITY REPORTS | CTO and IT | Start of every day |
| **Users & Access** | Logins, roles, permissions, MFA, joiners / movers / leavers, extra positions, client and partner logins | CTO and IT Admin (logins and positions need user-management permission); IT staff decide partner applications | When HR or Sales asks; before day 1; on the last day |
| **Access register** | Who can reach which system; quarterly review | CTO; department heads sign | Grant / revoke as needed; review every quarter |
| **Systems** | Approved software & AI, service accounts and keys (vault), disaster recovery | CTO; anyone can request a tool | When a tool is requested; DR drills on schedule |
| **GHL** | GoHighLevel agency and client sub-accounts, access, exports | CTO and the GHL team | Per new client; every export is logged |
| **Assets** | Company devices, client assets (domains, hosting), renewals, offboarding wipe | CTO and IT | When issued; RENEWS ≤ 30 D warning; when a contract ends |
| **Incidents** | Security and service incidents, personal-data breaches | CTO (owner) and DPO | Pick up within 1 hour |
| **Controls** | Vulnerabilities, controls, maintenance and test calendar | CTO and IT | Fix by the fix-by date; on the calendar |
| **Privacy** | Data subject requests, retention and disposal, impact assessments | DPO and CTO | By each request's due date |
| **Exceptions** | Time-limited exceptions to a security policy | Anyone requests; CTO decides | Each has an end date; quarterly review |
| **Scope** | Technical scope reviews of proposals and QA exceptions | CTO | When they reach the OPEN list |
| **KPI** | Month close for Systems | CTO | Month end |

## Workflow A: joiners, movers and leavers

![Level 2: joiners, movers, leavers](img/flow/cto-jml-l2.svg)

| # | Who | What they press | When |
| --- | --- | --- | --- |
| 1 | HR | **ADD EMPLOYEE →** / **ADD POSITION →** / **START SEPARATION →** | Joiner, mover or leaver |
| 2 | CTO / IT Admin | JOINERS / MOVERS / LEAVERS: **CREATE USER →** (record how identity was confirmed), or **APPROVE POSITION →** / **REJECT →** | Before day 1, or when the request arrives |
| 3 | Employee | Sets their own password and MFA, signs the IT acknowledgment | Day 1 |
| 4 | CTO / IT | **GRANT ACCESS →** with level and reason; extra access gets an expiry | When needed |
| 5 | CTO / IT | Leaver: **SUSPEND →**, **DISABLE →**, **LOG OUT EVERYWHERE →**, **REVOKE →** | On the last day |
| 6 | CTO + department heads | **START QUARTERLY REVIEW →**; each head **CONFIRM & SIGN →** | Every quarter |

**Client portal login:** a PORTAL ACCESS request arrives. **CREATE + LINK LOGIN →** makes the login from the contact record. Give the temporary password by phone, never in chat.

**Partner application:** **VIEW ID →**, check the name and photo, then **APPROVE →** or **REJECT →** with a reason. Approving unlocks the login, verifies the partner, approves the ID and starts the 3-month Basic term.

![Level 3: one login](img/flow/cto-user-l3.svg)

## Workflow B: security incidents

![Level 2: security incident](img/flow/cto-inc-l2.svg)

![Level 3: incident statuses](img/flow/cto-inc-l3.svg)

| Clock | Rule |
| --- | --- |
| **1 hour** | Pick up every report. The reporter's department sees when it is late. |
| **72 hours** | If personal data is involved: **RECORD NPC DECISION →**. |
| Always | **ADD TIMELINE UPDATE →** for every action. Never delete or hide evidence. |

## Workflow C: a new tool or AI service

![Level 2: new tool](img/flow/cto-tool-l2.svg)

Only use approved tools for client data. Never paste real client data into an AI tool that is not approved.

## Workflow D: data privacy

![Level 2: data subject request and disposal](img/flow/cto-priv-l2.svg)

Disposal **anonymizes** data. Records are never hard-deleted, and another person approves the disposal.

## Workflow E: policy exceptions and scope reviews

![Level 2: exceptions and scope](img/flow/cto-exc-l2.svg)

## Rules for Systems

- Least privilege: give only what the role needs.
- Credentials live **only in the vault** (SAVE SECRET →, ROTATE SECRET →). REVEAL LOGIN → opens without a code, hides after 30 seconds and is logged. Outside CTO / IT, only the client's project team can open a client's login.
- IT staff cannot edit their own access. The CTO's own role, status, password and MFA need another admin.
- A partner's ID is Restricted: view it in the ERP only; never download or forward it.
- A lost device: **REPORT LOST →** at once, then **WIPE →**.
