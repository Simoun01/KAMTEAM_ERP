# KAM ERP — Onboarding: Who Does What, Where and Why

Version 1.7.1, December 2026. A plain, step-by-step guide to onboarding a **new employee** and a **new client** in the KAM ERP: what each step is, **which positions are allowed to do it**, which side of the ERP they work in, and why the step matters. The positions come from the ERP's own permission settings: anyone not listed for a step will not see the button, or the ERP will refuse it.

## How to read this guide

The ERP has eight **sides**. Each person signs in once at the same page (`/KAMTEAM_ERP/erp/auth/`) and lands on their own side.

| Side | Who works there | Web address (local) |
| --- | --- | --- |
| **CEO dashboard** | CEO and the chiefs | `/KAMTEAM_ERP/erp/ceo/` |
| **CGO — Growth** | Sales, account managers, CGO | `/KAMTEAM_ERP/erp/cgo/` |
| **COO — Delivery** | Project managers, division managers, delivery staff, QA, COO | `/KAMTEAM_ERP/erp/coo/` |
| **CFO — Finance** | Finance staff, CFO | `/KAMTEAM_ERP/erp/cfo/` |
| **CHRO — People** | HR staff, CHRO, and every employee (MY HR) | `/KAMTEAM_ERP/erp/chro/` |
| **CTO — Systems** | IT staff, CTO | `/KAMTEAM_ERP/erp/cto/` |
| **Client portal** | Clients only | `/KAMTEAM_ERP/erp/portal/` |
| **Partner portal** | Growth Partners only | `/KAMTEAM_ERP/erp/partner/` |

Each **tab** is a numbered item in the left menu of a side, such as **04 Recruitment**. Words in **CAPITALS** are buttons.

### How access works

Access comes from two things set by the CTO in **CTO — Systems → 01 Users & Access**:

1. **The account type** (for example *HR staff* or *Project Manager*). Each type comes with standard permissions.
2. **The position** (job title on the employee record). Some positions add extra permissions on top, for example a *Recruitment Specialist* can manage hiring and a *Billing Officer* can draft invoices.

So "HR staff (Recruitment Specialist)" below means: an HR staff account whose position is Recruitment Specialist.

**One person, several positions.** In a small team, or while someone is on leave, one person can also cover other positions:
1. HR opens the person in **CHRO — People → 01 Employees** and goes to the **POSITIONS** tab.
2. HR presses **ADD POSITION →**, picks the position, gives a reason, and sets an **UNTIL** date if the cover is temporary.
3. The CTO opens the request in **CTO — Systems → 01 Users & Access → ACCESS TASKS** and presses **APPROVE POSITION →** (or **REJECT →**).

After that, the person sees the new position's tabs and gets its **MY QUEUE** tasks, on top of their own. Nothing else about their screens changes, and every change is logged. Access stops by itself on the UNTIL date. **REMOVE →** takes a position away the same way: HR asks, the CTO approves.

Wherever this guide names a position in "Who can do it", a person covering that position as an additional position can do it too. Two limits always apply:
- Pairs that let someone check their own work (for example Billing Officer + Collection Officer) need an approved policy exception first.
- Even with an exception, nobody can approve their own invoice or QA-review their own work.

**The account types used in this guide:**

| Account type | Who that is |
| --- | --- |
| CEO, CGO, COO, CFO, CHRO, CTO | The chief executive and the five department chiefs |
| Sales staff | Sales consultants, executives and coordinators |
| Account Manager | The client's main contact at KAM |
| Project Manager | Runs a client project day to day |
| Division Manager | Leads a delivery division (SEO, Digital Marketing, Software …) |
| Delivery staff | The people who do the client work |
| QA Reviewer / QA Engineer | Check work before the client sees it |
| Finance staff | Finance team members |
| HR staff | HR team members |
| IT staff | IT team members |
| Client | A client's own login: the client portal only |
| Partner | A Growth Partner's own login: the partner portal only |

Stuck on any screen? Press the orange **? HELP** button in the top bar.

## Part 1 — Onboarding a new employee

**In one line:** a recruiter opens the role → the CHRO (or CEO) approves → the recruiter hires → HR does the paperwork → the CTO switches on the login → IT hands over the device → the new hire signs in.

| # | Step | Who can do it | Side → Tab | Why this step exists |
| --- | --- | --- | --- | --- |
| 1 | **NEW REQUISITION**: the role, division and start date. A manager who needs someone asks HR, or the COO's team sends a workforce request. | HR staff (**Recruitment Specialist**), **CHRO**, **CEO** | CHRO — People → **04 Recruitment** | Nobody is hired without a written need. |
| 2 | **APPROVE & OPEN** the requisition. The person who created it cannot approve it. | **CHRO**, **CEO** | CHRO — People → **04 Recruitment** | Controls headcount and cost before anyone is contacted. |
| 3 | **ADD CANDIDATE** and move each person through Screen → Skills Test → Interview. | HR staff (**Recruitment Specialist**), **CHRO**, **CEO** | CHRO — People → **04 Recruitment** | Every applicant and decision is on record, fairly. |
| 4 | **SEND OFFER**, then **RECORD OFFER ANSWER**. | HR staff (**Recruitment Specialist**), **CHRO**, **CEO** | CHRO — People → **04 Recruitment** | The offer terms and the "yes" are documented. |
| 5 | **CREATE EMPLOYEE** (only after the offer is accepted). The ERP also makes their login, switched **off**. | HR staff (**Recruitment Specialist**), **CHRO**, **CEO** | CHRO — People → **04 Recruitment** | One record for the person; the login waits for the paperwork. |
| 6 | Upload the signed contract, NDA and **IT acknowledgment** to the employee record; tick checklist items with **MARK DONE** (an item needing a signed file is refused until the file is uploaded). | Upload and tick: **HR staff**, **CHRO**. Tick: HR **Training Officer**, or the person the item is assigned to | CHRO — People → **05 Onboarding & Training** (files on **01 Employees**) | Legal papers and the security promise are on file before any access. |
| 7 | **ACTIVATE** the login and give the new hire a temporary password. Refused until the signed IT acknowledgment is uploaded. | **CTO**, IT staff (**IT Admin (Backup)**) | CTO — Systems → **01 Users & Access** | Access is switched on only for a verified, signed-up person. |
| 8 | **ISSUE TO** the new hire: laptop or phone, with encryption and screen lock checked. | **CTO**, **IT staff** | CTO — Systems → **05 Assets & Devices** | Every company device is tracked and secured. |
| 9 | Sign in, scan the QR code with an authenticator app, choose their own password (14+ characters). | **The new hire** | Sign-in page | Only the new hire knows their password; MFA protects the account. |
| 10 | **READ & ACKNOWLEDGE** the policies, then **CLOCK IN** each workday. | **Every employee** (all staff account types) | CHRO — People → **MY HR** | Proof they read the rules; attendance feeds payroll. |
| 11 | Tick the last items (**MARK DONE**) and check training certificates. | **HR staff**, **CHRO**, HR **Training Officer** | CHRO — People → **05 Onboarding & Training** | Confirms the person is fully set up. |
| 12 | **SET ALLOCATION**: put the new hire on projects (delivery staff). | **COO**, the project's **Project Manager**, Delivery **Operations Manager** or **Workforce Coordinator** | COO — Delivery → **06 Capacity & Workforce** | The new hire's hours are planned, not guessed. |

**Who can only look:** the onboarding board (**05 Onboarding & Training**) can also be viewed by **IT staff** and **Project Managers**, so they can prepare access and work. The recruitment tab can be viewed by **Division Managers**.

**What the new hire does on day one:** sign in → set up MFA → set password → **MY HR** → acknowledge policies → **CLOCK IN**.

## Part 2 — Onboarding a new client

**In one line:** Sales wins the deal → the COO confirms the scope → the CFO checks the contract → the CGO marks it signed → Finance bills and confirms the deposit → the CFO authorizes the start → the CTO gives the client a login → the COO's team does the work → QA checks it → the client approves it in the portal.

### The fast way: START CLIENT

Use this when the client should see their account and the work right away, and the payment can follow. The normal rule stays **50% deposit first**; this is a **written exception** with a name, a reason and a pay-by date.

| # | Step | Who can do it | Side → Tab |
| --- | --- | --- | --- |
| 1 | Do steps 1 to 11 below as usual, up to **MARK SIGNED**. | Same as below | CGO — Growth |
| 2 | Press **START CLIENT →** next to the client. Give the pay-by date (14 days by default, 60 at most), the reason and the project manager. The ERP then approves the start, creates the project with its first tasks, and makes the client's login. | The **COO** once Finance has approved the start; or one person who holds both finance approval and project activation. Never the person who marked the contract signed. The login needs **CTO** rights | COO — Delivery → **01 Onboarding & Activation** → INTAKE |
| 3 | Give the client the username and temporary password **by phone**. They see their project and tasks at once. | Whoever pressed the button | Shown once on screen |
| 4 | Draft, approve and send the deposit invoice (steps 12 to 15). It is due on the pay-by date. | Same as below | CFO — Finance |
| 5 | While the work runs, finish the 24-item checklist, the workforce approval and the kickoff (steps 19 to 22). | Same as below | COO — Delivery → **01 Onboarding & Activation** → IN ONBOARDING |

- If Finance and the COO are different people, the CFO first presses **START NOW, BILL LATER →** on the activation in CFO **01 Approvals**. The COO then presses **START CLIENT →**.
- **Nothing is skipped.** Scope review, contract review and the signed contract still come first. A second person still approves every invoice (except in one-person mode).
- *Payment confirmed* on the checklist cannot be ticked until the deposit is really paid. Commissions and client tokens (SDT) are also created only then. A client **without a setup deposit** is different: see *Biweekly payments* below.
- If the pay-by date passes, a red warning shows on the project and in the client's portal. Work does **not** stop by itself: the project manager decides whether to put the project on hold.
- **Regulated clients** (for example healthcare): tick *Regulated* on the client record. They see their project at once, but work waits for the signed DPA and the approved PIA.

### One-person mode: the whole onboarding from one account

For a person who does everything alone. Their account holds the permission **One-person mode** (position **One-Person Team**).

| # | Click | Where |
| --- | --- | --- |
| 1 | **NEW LEAD**, fill in the client. | CGO — Growth → **02 Pipeline** |
| 2 | After a good call: **CALL WENT WELL: MAKE CLIENT LOGIN →**. Give the client the login by phone. | CGO → **02 Pipeline** → open the deal |
| 3 | **INTAKE →**, then move the deal to **Qualified**. | CGO → **02 Pipeline** |
| 4 | Create the proposal, check **HOW THE CLIENT PAYS**, and press **SUBMIT AND APPROVE →**. | CGO → **03 Proposals** |
| 5 | **SEND TO CLIENT TO SIGN →**: choose the **Contract length** (**Fixed** = 1 to 60 months; **Ongoing** = no end date, ends with 30 days written notice), then check the dates. The proposal and the contract PDF go to the client together. The contract locks here. Tell the client it is ready. | CGO → **03 Proposals** |
| 6 | The client reads and signs once, inside the contract. | Client portal → **08 Proposal & Contract** |
| 7 | Check the signed PDF, then **MARK SIGNED →**. | CGO → **04 Contracts** |
| 8 | **START CLIENT →**. | COO — Delivery → **01 Onboarding & Activation** |
| 9 | **DRAFT DEPOSIT →**, **APPROVE →**, **MARK SENT →**. When the money arrives, **RECORD PAYMENT →**. Without a setup deposit, skip **DRAFT DEPOSIT**: the biweekly drafts appear by themselves. | CFO — Finance → **02 Billing** → TO BILL |

- The history shows **APPROVED BY THE SAME PERSON (ONE-PERSON MODE)** on every approval of one's own work.
- **Still needs a second person:** QA of your own work, payroll, commissions, partner payouts, tool costs and staff accounts.
- **To turn it off:** CTO **01 Users & Access** → open the person → permissions → untick *One-person mode* and *Approve invoices*, *Record / verify payments* and *QA review*. Nobody can turn it on for their own account.

### Biweekly payments: an option on the proposal

The normal plan is a **50% setup deposit**, then one invoice a month. If the client agreed to it, Sales can choose **biweekly** under **HOW THE CLIENT PAYS** on the proposal: two invoices a month, 15 days apart, each for half of the monthly fee. The total per year is the same.

| | Biweekly, with the 50% deposit | Biweekly, NO setup deposit |
| --- | --- | --- |
| **Setup fee** | Deposit and balance, as usual. | Split over the first biweekly invoices (Sales types how many, 1 to 24). |
| **Contract** | The normal payment clause. | Says that no deposit is paid, and how the setup fee is split. |
| **Start of work** | After the deposit, as usual. | After the signed contract and the CFO's authorization. No payment is needed first. |
| **Invoices** | Step 12 for the deposit; the biweekly ones are drafted by themselves. | Skip step 12. All are drafted by themselves. |
| **Commissions and client tokens** | When the deposit is paid. | When the paid invoices cover half of the setup fee. |

- Who chooses it: **Sales staff** or **CGO**, in CGO **03 Proposals** (**NEW PROPOSAL** or **EDIT →**). For a proposal that was already sent, press **NEW VERSION →** first.
- Each biweekly invoice is drafted on its own day. A person with invoice approval still approves it before **MARK SENT**.

### Stage A — Winning the deal

| # | Step | Who can do it | Side → Tab | Why this step exists |
| --- | --- | --- | --- | --- |
| 1 | **NEW LEAD**: company, contact, source and consent. A lead referred by a Growth Partner is added with **NEW CLIENT (GROWTH PARTNER)**: press **CREATE** next to what the partner sent (already filled in), or type the partner's number. The partner is credited and the task closes by itself. | **Sales staff**, **CGO** | CGO — Growth → **02 Pipeline** | Every opportunity is tracked from the first contact, and the partner who brought it is credited. |
| 2 | **MOVE STAGE** (or drag the card) as talks progress. | **Sales staff**, **CGO** | CGO — Growth → **02 Pipeline** | Shows how close each deal is, for forecasting. |
| 3 | Move the deal to **Qualified** (needs the intake and a recommended package). | **CGO**, Sales **Business Development Manager** or **Sales Manager** | CGO — Growth → **02 Pipeline** | Only real, well-understood leads get a proposal. |
| 4 | **NEW PROPOSAL**, add packages, choose **HOW THE CLIENT PAYS**, then **SUBMIT FOR SCOPE REVIEW**. An empty summary is written by the ERP from the packages, with the marketing named. | **Sales staff**, **CGO** | CGO — Growth → **03 Proposals** | Prices come from the official catalog; scope is checked before the client sees it. |
| 5 | **APPROVE SCOPE** (or **REJECT** with a reason). | **COO**. For technical work also the **CTO** or a technical manager (**Business Systems**, **Software Development**, **Integrated Systems**, **Technical Support Manager**, **Systems Architect**) | COO — Delivery → **01 Onboarding & Activation**; CTO — Systems → **10 Tech Scope** | We only promise what we can deliver. |
| 6 | **SEND TO CLIENT**. The client answers in their portal (the answer arrives in MY QUEUE); if they answer by phone, press **MARK ACCEPTED**. | **Sales staff**, **CGO** send; **the client** answers | CGO — Growth → **03 Proposals**; client portal → **08 Proposal & Contract** | The client's "yes" is recorded against the exact version they saw. |

### Stage B — Contract and money

| # | Step | Who can do it | Side → Tab | Why this step exists |
| --- | --- | --- | --- | --- |
| 7 | **EDIT ORDER FORM** (term, billing, reporting; leave **End** empty for an **ongoing** contract with no end date), then **SEND FOR COMPLIANCE REVIEW**. | **CGO**; Sales staff with contract access (**Sales Executive**, **Sales Coordinator**, **Sales Manager**, **Business Development Manager**) | CGO — Growth → **04 Contracts** | The contract terms are complete before Finance checks them. |
| 8 | *Optional:* **RECORD RECOMMENDATION** on the contract review. The CFO can approve without it. | Finance **Compliance Officer** | CFO — Finance → **01 Approvals** | A second opinion for larger teams. |
| 9 | **APPROVE** the contract terms. | **CFO** | CFO — Finance → **01 Approvals** | Finance confirms the deal is sound and billable. |
| 10 | **SEND FOR SIGNATURE**. | **CGO**; Sales staff with contract access (same positions as step 7) | CGO — Growth → **04 Contracts** | The client receives the approved version. |
| 11 | The client signs inside the contract in their portal (**08 Proposal & Contract**) and the signed PDF is stored by itself; or upload a paper copy. Then **MARK SIGNED**. | **CGO** only | CGO — Growth → **04 Contracts** | Only the CGO confirms a binding signature. |
| 12 | **DRAFT DEPOSIT** invoice. Not for a client without a setup deposit. | Finance **Billing Officer** | CFO — Finance → **02 Billing** | The client is billed exactly per the contract. |
| 13 | **APPROVE** the invoice (not the person who drafted it), then **MARK SENT**. | **CFO**, Finance **Finance Manager** (approve); Billing Officer or approver (mark sent) | CFO — Finance → **02 Billing** | A second person checks every invoice. |
| 14 | The client opens the invoice in their portal and presses **PAY →**. They choose a way to pay (for example **Wise**, **Remitly** or a bank QR), scan the **QR code** or open the payment link, using the invoice number as the reference. Then they press **I'VE PAID →** and enter the date, amount and transaction ID, which sends a notice to Finance. If nothing arrives by the due date, Finance sends a **REMIND** (and records any promise-to-pay date), then **ESCALATE**s to the account manager if needed. | Pays: **the client** (portal → **04 Invoices**). Sets up the QR once: **CFO** or Finance **Finance Manager**. Follows up: **Finance staff**, Finance **Collection Officer** | Client portal → **04 Invoices** (PAY →); CFO — Finance → **03 Payments & Collections** → **PAYMENT QR** tab | Clients can pay in seconds, and nobody has to chase payments from memory. The QR is KAM's own receive-money code: the client's card or bank details never enter the ERP. |
| 15 | Check the bank, Wise or e-wallet account, then **RECORD PAYMENT** when the money has arrived. A client's "I'VE PAID" notice shows on the invoice in **02 Billing** and in **MY QUEUE**, and the payment form is already filled in from it. After a part payment the client can send the next notice. | Finance **Collection Officer** | CFO — Finance → **03 Payments & Collections** (notice: CFO **00 Overview** → MY QUEUE) | The balance is accurate and the deposit is verified. A QR scan or a client notice never marks an invoice paid on its own. On a deal referred by a Growth Partner, this payment also creates the partner's commission and adds 3 months to their term (see Part 3). |
| 16 | **AUTHORIZE ACTIVATION**. | **CFO** | CFO — Finance → **01 Approvals** | The official green light for Delivery to start. |

### Stage C — Access and setup

| # | Step | Who can do it | Side → Tab | Why this step exists |
| --- | --- | --- | --- | --- |
| 17 | **REQUEST PORTAL ACCESS** for the client's contact. The deal must be past the first call (stage **Contacted** or later) and the contact must have an email. Best done before the proposal, so the client reads and signs in the portal. | **Account Manager**, **Sales staff**, **CGO** | CGO — Growth → **01 Clients** | The client reads, answers and signs in one place, and the login is made by IT. |
| 18 | Open the **PORTAL ACCESS** request in **JOINERS / MOVERS / LEAVERS**. Press **CREATE + LINK LOGIN**: it makes the client's login from the contact record and links it in one step. Give the temporary password by phone. (If **START CLIENT** was used, the login is already made.) | **CTO**, IT staff (**IT Admin (Backup)**) | CTO — Systems → **01 Users & Access** | One controlled place where every login is made. |
| 19 | **EDIT OWNERS**: name the project manager and service owner. | **COO**, **Project Manager** | COO — Delivery → **01 Onboarding & Activation** | Everyone knows who is responsible. |
| 20 | **RECORD KICKOFF** after the kickoff call. | **COO**, **Project Manager**, Delivery **Operations Manager** or **Client Onboarding Specialist** | COO — Delivery → **01 Onboarding & Activation** | Goals and decision makers are agreed and written down. |
| 21 | **REQUEST CLIENT ACCESS** to the client's website and tools. | **COO**, **Project Manager**, Delivery **Operations Manager** or **Client Onboarding Specialist** | COO — Delivery → **01 Onboarding & Activation** | The client invites our staff with their own logins; no passwords are shared. |
| 22 | **GRANT ACCESS**: record who can access which client system. | **CTO**, **IT staff** | CTO — Systems → **02 Access Register** | We always know who holds access, and remove it at contract end. |
| 23 | **ACTIVATE PROJECT**. Refused until the CFO has authorized activation. | **COO** only | COO — Delivery → **01 Onboarding & Activation** | The project begins only after all checks pass. |
| 24 | **START IMPLEMENTATION**. | **COO**, **Project Manager** | COO — Delivery → **01 Onboarding & Activation** | Work officially begins. |

### Stage D — Doing and approving the work

| # | Step | Who can do it | Side → Tab | Why this step exists |
| --- | --- | --- | --- | --- |
| 25 | **NEW TASK** for each piece of work, with an owner and deadline. | **COO**, **Project Manager**, **Division Manager** | COO — Delivery → **02 Projects & Tasks** | Work is planned and visible. |
| 26 | **START**, do the work, then **SUBMIT FOR QA**. Log hours in **05 Timesheets**. | The assigned **Delivery staff** or **Division Manager** (hours: every staff member) | COO — Delivery → **02 Projects & Tasks** | Progress is tracked; hours feed billing and payroll. |
| 27 | **ASSIGN REVIEWER**. | **Project Manager**, **COO** | COO — Delivery → **03 QA** | A reviewer who did not produce the work is picked. |
| 28 | **RECORD REVIEW**, log defects, then **APPROVE**. | **QA Reviewer**, **QA Engineer** (never the person who produced the work) | COO — Delivery → **03 QA** | A second person checks every deliverable before the client sees it. |
| 29 | **SEND TO CLIENT**. | **Account Manager**, **Project Manager** | COO — Delivery → **04 Client Acceptance & Handover** | The client gets a formal chance to approve the work. |
| 30 | **ACCEPT**, or **REQUEST CHANGES** with a comment and, if it helps, up to 5 pictures. The team sees the pictures on the task. | **The client** | Client portal → **02 Reviews** | The client's sign-off is recorded with the date and version. |
| 31 | **START HANDOVER**, then **COMPLETE HANDOVER** (documents, training, monitoring plan). | **Project Manager**, **Division Manager**, **COO** | COO — Delivery → **04 Client Acceptance & Handover** | The client can run what we built. |
| 32 | Prepare the report (**DRAFT REPORT**), check it (**REPORT QA**), then approve and send it. | Prepare: **Project Manager**, Delivery **Reporting Specialist**. Check: **QA Reviewer**. Approve and send: **Account Manager** | COO — Delivery → **07 Client Reports** | The client sees results with evidence, on schedule. |
| 33 | Read reports; open the finished work; ask for help with **SUPPORT / COMPLAINT →**; ask for something new with **SEND A REQUEST →**. Pictures can be added. | **The client** | Client portal → **03 Reports** / **05 Assets** / **06 Health Center** / **02 Reviews** | One place for the client to follow and raise anything. |

### Client referral code — a discount, not earnings

Every client has a referral code: their own client code, for example **CL-0102**. When they send KAM a new client, they get **5% of that new client's first setup deposit** as **Service Discount Tokens (SDT)** for another service. **1 token = US$1 off.** Example: a US$2,000 setup → US$1,000 deposit → **50 tokens**.

| Step | Who can do it | Side → Tab |
| --- | --- | --- |
| Share the code. | **The client** | Client portal → **07 Services** → **MY SERVICE DISCOUNT TOKENS // MY REFERRAL CODE** |
| Ask every new client who sent them, and type the number in **NEW LEAD →** (`102` for CL-0102). | **Sales** | CGO — Growth → **02 Pipeline** |
| The new client pays the setup deposit. The ERP creates the 5% in tokens by itself. (No setup deposit: when the paid biweekly invoices cover half of the setup fee.) | Automatic, on **RECORD PAYMENT** by the **Collection Officer** | CFO — Finance → **03 Payments & Collections** |
| **APPROVE →** the tokens, then **ISSUE AS SDT →**. | Approve: **CFO**. Issue: CFO or **Commission Officer** | CFO — Finance → **04 Commissions & SDT** |
| The client buys another service and presses **USE MY TOKENS →** on its setup invoice. | **The client** | Client portal → **04 Invoices** |
| Open the invoice and press **RECORD PAYMENT →**. The method **SDT** and the amount are already filled in. | **Collection Officer** | CFO — Finance → **03 Payments & Collections** |

- Tokens are given once per new client: for that client's first package only.
- Tokens are never paid in cash and never used on monthly fees, on biweekly invoices or on the client's own first package.
- A deal has one referrer: a Growth Partner **or** a client code, not both.

## Part 3 — Onboarding a Growth Partner

**In one line:** the partner applies online with their ID → the CTO or IT staff check the ID and press **APPROVE** → the partner signs in (the 3-month Basic term has started) → the partner refers businesses → Sales runs the normal deal and contract process → each paid deposit earns the partner a commission and 3 more months.

**Getting a partner started takes two steps: the partner's ID, and one approval by IT.**

| # | Step | Who can do it | Side → Tab | Why this step exists |
| --- | --- | --- | --- | --- |
| 1 | **Apply online** at **Become a Growth Partner →** (link on the sign-in page; a partner can also share an invite link that fills in their number). Enter name, email, mobile, the **sponsor's number** (optional: the box already shows `KAM-PTR-`, so type only `4` for KAM-PTR-004; empty = under KAM TEAM's main account), username and password, and attach a **government ID**. Tick the program terms and the ID-check consent. | **The applicant** | Sign-in page → **Become a Growth Partner** (`/erp/partner/apply.html`) | The partner gives everything KAM needs at once. The ID is stored as a Restricted file, and the login stays locked until approved. |
| 2 | Open the **PARTNER APPLICATION** task, press **VIEW ID →**, and check that the name matches, the photo is clear and the ID is valid. Then press **APPROVE →**. That one press unlocks the login, verifies and activates the partner, approves the ID and starts the **3-month Basic term**. Or press **REJECT →** with a reason; the applicant sees the reason when they try to sign in, and may apply again. | **CTO**, **IT staff** | CTO — Systems → **01 Users & Access** → **JOINERS / MOVERS / LEAVERS** | One trained person checks the ID before anyone gets a login. Nobody decides their own application. |
| 3 | Sign in with the chosen username and password. | **The partner** | Sign-in page → Partner portal | The partner starts with **06 Educational** (KAM Partner Playbook). |

**Where the new partner lands (the tree).** KAM-PTR-000 is KAM TEAM's internal main account at the top of the tree; it has no login and never earns. No sponsor number → the new partner is a **Growth Partner** directly under it. A number → a **Co-Growth Partner** under that partner, who must be Active with an approved ID. Partners see their tree in **02 Referrals → MY TREE**; the CGO sees the whole tree with **MAIN ACCOUNT TREE →** in **05 Growth Partnership**.

*Partners registered by staff (the older route) still work.* The partnership team registers them and the CGO verifies them; the team then activates them. CGO requests portal access, and IT links a PARTNER login. The partner uploads their ID in **05 Verify ID**, and the CGO approves it.

**After onboarding:**

| # | Step | Who can do it | Side → Tab | Why this step exists |
| --- | --- | --- | --- | --- |
| 4 | **REFER A BUSINESS →** with the owner's consent. The first submission wins: a business already known to KAM is refused. | **The partner** | Partner portal → **02 Referrals** | Sales receives a **REFERRAL** task and runs the normal deal (Part 2, Stage A onward). |
| 5 | Deposit paid (Part 2, step 15). The ERP adds the partner's **Outright** commission. If the attribution is valid (the deal was won within 90 days of the referral, and the client is new to KAM), the commission is Eligible and the ERP also adds **3 months** to the partner's term (a *Qualified Client*). If the partner is a Co-Growth Partner, their nearest active sponsor also gets a **Uni-Level** commission (never the main account). | Automatic, on **RECORD PAYMENT** by the Finance **Collection Officer** | CFO — Finance → **03 Payments & Collections** | Partners earn only on money KAM has received, and each paying client extends their term. |
| 6 | **CHECK ELIGIBILITY**, then **APPROVE** the commission. | Check: Finance **Commission Officer**. Approve: **CFO** | CFO — Finance → **04 Commissions & SDT** | Commission is approved by Finance, never promised by Sales. |
| 7 | **REQUEST PAYOUT →**: the whole approved balance (US$100 minimum). Bank name and last 4 digits only, or a PayPal email, or a USDT network and address. | **The partner** (ID approved, payout window open) | Partner portal → **03 Earnings & Payouts** | One request per batch, with no full account numbers stored. |
| 8 | **PAY →** (fee, tax, reference, date; the ERP computes the net) or **REJECT →** with a reason. Then **RE-OPEN PAYOUTS →** after the Wednesday 11:59 PM ET cutoff. | **CFO** | CFO — Finance → **04 Commissions & SDT** → **PAYOUTS** | Payouts are paid in weekly batches, by the CFO only. |
| 9 | *(Optional)* Pay for the **Standard** plan (US$100) by the payment QR, then **I'VE PAID →**. | **The partner** | Partner portal → **04 Plan** | Standard gives a longer term (27 months, then 2 years per renewal). |
| 10 | **VERIFY →** the plan payment (the term is extended at once) or **REJECT →** with a reason. | Finance **Collection Officer** | CFO — Finance → **03 Payments & Collections** → **PARTNER PLANS** | Money is checked in the bank before the term changes. |

**The time limit.**
- **Basic:** 3 months from activation, plus 3 months for each paying client. 7 days of grace after it ends.
- **Standard:** 27 months from the first payment, then 2 more years for each renewal. 30 days of grace.
- **Unlimited:** never expires. Only for KAM staff, and set only by the **CGO**.

The partner sees a notice when 7 days or fewer are left, and again during grace. After grace the partner is **terminated**:
- their unpaid Pending and Eligible commissions are forfeited;
- the partners under them move up to the next Active partner above (or to the main account, as Growth Partners);
- new deposits earn them nothing.

**What the partner does on day one:** sign in → **01 Overview** (term and referral code) → **06 Educational** (watch the **KAM Partner Playbook**) → **02 Referrals**. Their ID is already verified by the approval.

## Part 4 — Access at a glance

Who can **open** each tab used in onboarding (to look), and who can **act** in it (press its buttons). Acting is limited further by the step tables above.

### CHRO — People (HR)

| Tab | Direct purpose | Can open | Can act |
| --- | --- | --- | --- |
| **04 Recruitment** | Ask for a hire, track applicants, make offers, create the employee. | CHRO, CEO, HR staff, Division Manager | Recruitment Specialist, CHRO, CEO (approve: CHRO, CEO) |
| **05 Onboarding & Training** | The new hire's checklist, signed documents and training certificates. | CHRO, HR staff, IT staff, Project Manager | CHRO, HR staff, Training Officer |
| **01 Employees** | The employee's record: position, pay, status, files. | CHRO, HR staff, CEO, COO, Project Manager | CHRO, HR staff |
| **MY HR** | Each employee's own page: clock in, leave, policies. | Every employee | Every employee (their own record only) |

### CTO — Systems (IT)

| Tab | Direct purpose | Can open | Can act |
| --- | --- | --- | --- |
| **01 Users & Access** | Create, switch on, reset and switch off logins; approve Growth Partner applications. | CTO, IT staff | CTO, IT Admin (Backup). Partner applications: CTO, IT staff |
| **02 Access Register** | Who can access which system, including client systems. | CTO, IT staff, CEO | CTO, IT staff |
| **05 Assets & Devices** | Company devices and client assets. | CTO, IT staff, Project Manager, Account Manager, CEO | CTO, IT staff |
| **10 Tech Scope & QA Exc.** | The technical check on proposals. | CTO, technical managers | CTO, technical managers |

### CGO — Growth (Sales)

| Tab | Direct purpose | Can open | Can act |
| --- | --- | --- | --- |
| **02 Pipeline** | Every lead and deal, first contact to won or lost. | CGO, Sales staff, CEO | CGO, Sales staff (qualify: CGO, BD Manager, Sales Manager) |
| **03 Proposals** | Priced offers from the package catalog. | CGO, Sales staff, Account Manager, CEO, CFO, COO, CTO | CGO, Sales staff |
| **04 Contracts** | Order forms, compliance review, signed contracts. | CGO, Account Manager, CEO, CFO, COO, Sales Executive, Sales Coordinator, Sales Manager, BD Manager | CGO and those Sales positions (mark signed: CGO only) |
| **01 Clients** | The client's record and contacts; portal requests. | CGO, Sales staff, Account Manager, CEO, CFO, COO, Project Manager | CGO, Sales staff, Account Manager |
| **05 Growth Partnership** | Partners, their term, ID check, portal requests and statements. | CGO, CEO, CFO, BD Manager, partnership positions | Register, activate, portal request: CGO and partnership positions. Verify partner and ID, Unlimited: CGO |

### CFO — Finance

| Tab | Direct purpose | Can open | Can act |
| --- | --- | --- | --- |
| **01 Approvals** | Contracts, activations and discounts to decide. | CFO, Finance staff, CEO | Decide: CFO. Recommend (optional): Compliance Officer |
| **02 Billing** | Create, approve and send invoices. Each month's **monthly fee** invoices are drafted automatically when the person who drafts invoices opens the ERP, and each **biweekly** invoice on its own day; a second person approves them, then **MARK SENT**. | CFO, Finance staff, CEO, Account Manager | Draft: Billing Officer. Approve: CFO, Finance Manager |
| **03 Payments & Collections** | Record payments, follow up unpaid invoices, and set the payment QR clients see. | CFO, Finance staff, Account Manager, CEO | Remind and escalate: Finance staff. Record payment: Collection Officer. Payment QR: CFO, Finance Manager. Partner plans: Collection Officer |
| **04 Commissions & SDT** | Partner and staff commissions; partner **PAYOUTS**. | CFO, Finance staff, CEO, CGO | Check: Commission Officer. Approve, pay payouts, open/close the window: CFO |

### COO — Delivery

| Tab | Direct purpose | Can open | Can act |
| --- | --- | --- | --- |
| **01 Onboarding & Activation** | Scope approval, owners, kickoff, client access, starting the project. | COO, Project Manager, Operations Manager, Client Onboarding Specialist | See steps 5 and 19–24 |
| **02 Projects & Tasks** | The day-to-day work. **ADD ASSET →** gives the client the finished work. | COO, Project Manager, Division Manager, Delivery staff, QA, Account Manager, CEO, CTO | Create tasks: COO, PM, Division Manager. Do tasks: the assigned person |
| **03 QA** | Independent checks before the client sees anything. | QA Reviewer, QA Engineer, Project Manager, COO, CTO (QA exceptions) | Review: QA Reviewer, QA Engineer. Assign: PM, COO |
| **04 Client Acceptance & Handover** | Send work for client approval; hand the project over. | Account Manager, Project Manager, Division Manager, COO | Send: Account Manager, PM. Handover: PM, Division Manager, COO |
| **05 Timesheets** | Hours worked each week. | Every staff member | Log: everyone. Approve: PM, Division Manager, COO |
| **06 Capacity & Workforce** | Who is free; putting people on projects. | COO, Project Manager, Division Manager, CHRO, CEO, Workforce Coordinator, Operations Manager | COO, the project's PM, Operations Manager, Workforce Coordinator |
| **07 Client Reports** | Prepare, check and send client reports. | Project Manager, Reporting Specialist, QA Reviewer, Account Manager | See step 32 |
| **08 Support, Complaints & Changes** | Answer what clients send from their portal, with their pictures. New work goes to Sales first. | COO, Project Manager, Account Manager, support staff | Reply: the assigned person or a support manager |

### Client portal

| Tab | Direct purpose | Can open and act |
| --- | --- | --- |
| **00 Overview** | What needs the client's attention, most urgent first, and the latest news. | The client (own company only) |
| **01 Projects** | Follow progress; see the milestones and the finished work on each. | The client |
| **02 Reviews** | Accept the work or ask for changes; **SEND A REQUEST →** for something new. Pictures can be added. | The client |
| **03 Reports** | Read the reports KAM sends. | The client |
| **04 Invoices** | Invoices, payments and the balance; **PAY →** shows the payment QR, **USE MY TOKENS →** takes tokens (SDT) off; **I'VE PAID →** tells Finance. | The client |
| **05 Assets** | Links and files of all finished work; the client's accounts and platforms. Passwords are never shown. | The client |
| **06 Health Center** | **SUPPORT / COMPLAINT →**: ask for help or complain, with up to 5 pictures; follow the answers. | The client |
| **07 Services** | The services on the client's contract, what they include, the **monthly fee** and the next monthly or biweekly invoice date, the **KAM Package Training** videos, and other services (**ASK ABOUT THIS →** tells the Account Manager). It also shows the client's referral code and tokens (SDT). | The client |
| **08 Proposal & Contract** | Read the proposal and contract, sign inside the contract, ask for changes, download the signed PDF. | The client |

No staff account can open the client portal, and no client account can open a staff side.

### Partner portal

| Tab | Direct purpose | Can open and act |
| --- | --- | --- |
| **01 Overview** | Term (Basic / Standard / Unlimited), days left, referral code, earnings summary. | The partner (own record only) |
| **02 Referrals** | Refer a business; follow each referral's stage and its 90-day attribution window. | The partner |
| **03 Earnings & Payouts** | Commission lines and the withdrawable balance; **REQUEST PAYOUT →**. | The partner |
| **04 Plan** | Basic, Standard or Unlimited; pay for Standard by QR and press **I'VE PAID →**. | The partner |
| **05 Verify ID** | Send a government ID; see the ID status. | The partner |
| **06 Educational** | The **KAM Partner Playbook** (EP00–EP07) and the **KAM Package Training** (EP01–EP06). | The partner |

No staff or client account can open the partner portal, and no partner account can open a staff side or the client portal.

### Golden rules for every side

- **Nobody approves their own request.** The requisition creator cannot approve it; the invoice creator cannot approve it; the producer cannot QA their own work.
- **No passwords, keys or card numbers** in notes, messages or text boxes. Logins are created only by the CTO's team.
- **Nothing is deleted.** Records are closed, cancelled or voided so the history stays.
- **Follow the order.** The ERP refuses steps done out of order: no login before the signed IT acknowledgment, no employee before an accepted offer, no client login before the first call, no project before the CFO authorizes it, no partner login before IT approves the partner's ID.
- **Missing a button?** Your account type or position does not include that step. Ask the CTO's team to check your position in **01 Users & Access**; they change access only with the right approval.
