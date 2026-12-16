# How Each Role Works — Part 5: CTO, Systems

Version 1.7.1, December 2026. This part is for everyone in the **Systems** pillar: the Chief Technology Officer, IT and technical support, and the technical specialists who look after KAM's systems and security. It says what each person is responsible for, and how to do each task in the KAM ERP, click by click.

**How to read it:** each side of the ERP has numbered tabs in the left menu, such as **01 USERS & ACCESS**. Words in **CAPITALS** are buttons. "**CTO — Systems → 01 Users & Access**" means: pick CTO — Systems in the top menu, then click 01 Users & Access on the left.

## Who is in this team

| Position | Account type | Main job | Task cards |
| --- | --- | --- | --- |
| **Chief Technology Officer (CTO)** | CTO | Owns logins, security, incidents and privacy (also the Data Protection Officer, DPO). | All, plus the chief's section |
| **IT Admin (Backup)** | IT staff | Stands in for the CTO on logins and the vault. | A, B, C, D, E, F |
| **System Administrator** | IT staff | Keeps systems patched, backed up and tested. | B (step 2), C, D, E, H |
| **Cybersecurity Specialist** | IT staff | Finds and tracks security weaknesses and controls. | B, G, H |
| **Technical Support Specialist** | IT staff | Helps staff and clients with technical problems; devices. | B (step 2), D, E, J |
| **Technical Support Manager** (TECHSUP) | Division Manager | Leads technical support; technical scope reviews. | I, J |
| **Systems Architect** (Software division) | Delivery staff | Technical scope reviews. | I |
| **GHL Specialist** (Business Systems division) | Delivery staff | KAM's GoHighLevel account and client sub-accounts. | F |

Every IT staff member can open users, the access register, systems, GHL, assets and the security pages, and approve Growth Partner applications.

**Logins and passwords.** Passwords and keys live **only** in the CTO vault. Usernames can be written in the ERP; passwords never. Every time someone reveals a secret, it is logged.

## Every day, for everyone in this team

These steps are the same for every employee, from the chief to the newest hire.

**Start of the day**

1. Open the ERP: **https://kamteamerp-taupe.vercel.app/erp/auth/**
2. Type your username and password, then click **SIGN IN →**.
3. Open the authenticator app on your phone and type the 6-digit code it shows for KAM ERP.
4. The first menu in the black bar at the top switches between the sides of the ERP. Pick **CHRO — People**, open **MY HR** and click **CLOCK IN →**.
5. Switch to your own side and open **00 OVERVIEW**. Look at **MY QUEUE**: these are the tasks sent to you, soonest due first. Click a task and the ERP takes you to the record it is about.
6. Work your queue from the top. Red items first.

**During the day**

- Stuck on a screen? Click the orange **? HELP** button in the top bar. It walks you through the tab you are on.
- Something looks wrong with security (a strange email, a lost phone, a file sent to the wrong person, a login you did not make)? Click **REPORT SECURITY INCIDENT →** in the top bar at once. Do not try to fix it, delete it or hide it.
- Need a day off? **CHRO — People → MY HR → REQUEST LEAVE →**, pick the type and the dates, then send. Your manager decides.

**End of the day**

1. Log your hours: **COO — Delivery → 05 TIMESHEETS → MY WEEK**. Click **ADD LINE →** for each task you worked on, type the hours under today, then **SAVE DRAFT →**.
2. On the last workday of the week, click **SUBMIT WEEK →**. **MISSING** shows days you forgot.
3. **CHRO — People → MY HR → CLOCK OUT →**.

**Golden rules**

| Rule | Why |
| --- | --- |
| Never type a password, key or card number into a note or text box. Logins live only in the CTO vault. | The ERP refuses text that looks like a secret, and a leaked password is a breach. |
| You never approve your own work, request or invoice. A second person does. | It is the main protection against mistakes and fraud. |
| Nothing is deleted. Records are ended, cancelled, voided or closed. | The history must stay complete for audits. |
| Never paste real client or employee data into an AI tool that is not on the approved list (**CTO — Systems → 03 Systems Register**). | Client data must stay where KAM controls it. |
| Never share your login, not even with a colleague who covers for you. HR can give them your position for a while instead. | Every action is logged under the person who did it. |

## Task cards

Each card is one task, step by step. Your position above lists the cards that are yours.

### A. Switch on a new employee's login (CTO, IT Admin (Backup))

1. **CTO — Systems → 01 Users & Access → JOINERS / MOVERS / LEAVERS**: HR's new hires are listed here.
2. Open the person. The ERP refuses to activate until HR has uploaded the signed IT acknowledgment.
3. Click **ACTIVATE →** and give the new hire a temporary password **by phone**, never in chat.
4. On first sign-in they set up the authenticator app and choose their own password.

**Other user tasks:**
- Locked out? **UNLOCK →**. Forgot the password? **RESET PASSWORD →**. New phone? **RESET MFA →** (needs **your** authenticator code).
- **CHANGE ROLE →** or **PERMISSIONS → SAVE PERMISSIONS →**. A red **SOD CONFLICT** means the person could check their own work: do not save it without an approved exception.
- Someone leaves or must be stopped: **SUSPEND →**, **DISABLE →**, **LOG OUT EVERYWHERE →**.
- IT staff can never change their own access.

### B. Logins for clients and partners

1. **Client login** (CTO, IT Admin (Backup)): a **PORTAL ACCESS** request arrives in **JOINERS / MOVERS / LEAVERS**. Open it and click **CREATE + LINK LOGIN →**. Give the temporary password by phone.
2. **Growth Partner application** (every IT staff member): it arrives as **PARTNER APPLICATION**. Click **VIEW ID →**, check the name and photo, then **APPROVE →** or **REJECT →** with a reason the applicant sees. Never download or forward the ID.
3. **Extra position from HR** (CTO, IT Admin (Backup)): open the access task, then **APPROVE POSITION →** or **REJECT →** with a note. Pairs that let someone check their own work are refused unless an approved policy exception is on file.

### C. Who can access what

1. **CTO — Systems → 02 Access Register → REGISTER**: every access, by system, holder, level and expiry.
2. **GRANT ACCESS →** with the level and the reason. Extra access needs an expiry date.
3. **REVOKE →** when it is no longer needed. **EXPIRING ≤ 14 D** and **HOLDER LEFT** need action now.
4. Every quarter, **START QUARTERLY REVIEW →**. Each department head confirms their people with **CONFIRM & SIGN →**.

### D. Company devices

1. **CTO — Systems → 05 Assets & Devices → COMPANY DEVICES → ADD DEVICE →**.
2. **ISSUE TO →** the person. Check encryption, screen lock, updates and antivirus.
3. A device is lost? **REPORT LOST →** at once, then **WIPE →**.

### E. Client assets and logins

1. **05 Assets & Devices → CLIENT ASSETS → ADD CLIENT ASSET →**: domains, hosting, accounts. **RENEWS ≤ 30 D** warns before something expires.
2. The username goes on the asset. The password goes in the vault: **SAVE SECRET →**.
3. **REVEAL LOGIN →** shows it at once (no code is asked) for 30 seconds, with a **COPY →** button. Every reveal is logged. CTO and IT can open every login. Anyone else with reveal rights, All Access included, can open a client's login only if they are on that client's project team: PM, Division Manager, recurring owner, producer of an open deliverable, or given hours in the last 30 days. Company tool passwords are for CTO / IT only.
4. A contract ends: complete the **CLIENT OFFBOARDING WIPE** list.

### F. GoHighLevel (GHL Specialist)

1. **CTO — Systems → 04 GHL → CLIENT SUB-ACCOUNTS → ADD SUB-ACCOUNT →**: the location ID, plan and snapshot.
2. **GRANT ACCESS →** for each person, with an expiry.
3. **LOG EXPORT →** every time data leaves GHL.

### G. Security weaknesses and controls (Cybersecurity Specialist)

1. **CTO — Systems → 07 Vulns, Controls & Maint. → ADD VULNERABILITY →**: how serious, and the fix-by date.
2. **NOT YET FIXED** is the to-do list. Critical ones are a monthly KPI: fix them by the date.
3. **CONTROLS**: each security control, its owner and its last result.

### H. Maintenance and tests (System Administrator, Cybersecurity Specialist)

1. **07 Vulns, Controls & Maint. → LOG MAINTENANCE / TEST →** for every patch, backup check, restore test and drill.
2. **CTO — Systems → 03 Systems Register → CRITICAL SYSTEMS (DR)**: the restore steps for each critical system. Keep them current.
3. Service accounts and keys: **SERVICE ACCOUNTS & KEYS → SAVE SECRET →** and **ROTATE SECRET →**. They go into the vault.

### I. Technical scope review (Technical Support Manager, Systems Architect)

1. **CTO — Systems → 10 Tech Scope & QA Exc. → OPEN**: proposals and QA exceptions waiting for a technical check.
2. Read what is promised. Can it be built safely, in that time?
3. **APPROVE →**, or **REJECT →** with what must change. The requester is told.

### J. Technical support

1. **COO — Delivery → 08 Support, Complaints & Changes**: tickets you can see. Answer the technical ones.
2. A ticket looks like a security problem? Tell the CTO at once: **REPORT SECURITY INCIDENT →**.
3. Staff need a new tool? They ask with **03 Systems Register → REQUEST NEW TOOL →**. Only approved tools may hold client data.

## Position by position

### IT Admin (Backup)

- **Your job:** cards A–F: new logins, client logins and extra positions every day, and the CTO's login work when the CTO is away.
- **You cannot:** change your own access, or approve your own request.

### System Administrator

- **Your job:** systems stay up, patched and backed up (card H); devices (card D).
- **Every week:** log the backup check. **Every quarter:** a restore test.

### Cybersecurity Specialist

- **Your job:** cards G and H. You find weaknesses and make sure they are fixed on time.

### Technical Support Specialist

- **Your job:** cards J, D and E, and Growth Partner applications (card B, step 2).

### Technical Support Manager

- **Your job:** lead technical support (card J) and do technical scope reviews (card I). Approve your team's timesheets and leave (see Part 2, card D).

### Systems Architect and GHL Specialist

- They work in delivery divisions (Part 2) and also do the technical tasks here: scope reviews (card I) for the Systems Architect, GoHighLevel (card F) for the GHL Specialist.

## The CTO

The CTO can do every card above, plus these.

### K. Incidents

1. **CTO — Systems → 06 Incidents → INTAKE**: reports from **REPORT SECURITY INCIDENT →** in every side. Pick each one up **within 1 hour**.
2. **OPEN INCIDENT →** with how serious it is, or **NOT AN INCIDENT →** with a short reply. The reporter sees it in their **SECURITY REPORTS** tab.
3. **ADD TIMELINE UPDATE →** for everything done. Keep the evidence; never delete or hide it.
4. Tell people: **SEND TO CEO →**, **SEND TO ACCOUNT MANAGER →**, **CLIENT NOTICE →**.
5. Personal data involved? **RECORD NPC DECISION →** within 72 hours.
6. Close with **POST-INCIDENT REVIEW →**: what caused it and what will change.

### L. Privacy (the CTO is the DPO)

1. **08 Privacy (DPO) → LOG DATA SUBJECT REQUEST →**: someone asks to see, correct or delete their data. Answer by the due date.
2. **RETENTION & DISPOSAL → PROPOSE DISPOSAL →**: data past its keep-for period is anonymized. Another person approves.
3. **PRIVACY IMPACT ASSESSMENTS** for each project that handles personal data.

### M. Policy exceptions and the CTO's own access

1. **09 Policy Exceptions**: anyone can **REQUEST EXCEPTION →**. Decide with **APPROVE →** or **REJECT →** and a note. Every exception has an end date; **QUARTERLY REVIEW** re-checks the live ones.
2. The CTO's own access: open your own name, **EDIT MY ACCESS →**, give a reason, **SAVE PERMISSIONS →**. Your role, status, password and MFA still need another admin.

### N. Reports to the CEO

1. **Weekly security report:** **00 Overview → WEEKLY // SECURITY REPORT**, Monday to Sunday. Print it and give it to the CEO.
2. **Monthly:** **11 KPI Close**: pick the month, check the numbers, type the hand-entered KPIs and two sentences of commentary, then **PUBLISH TO CEO →** by the agreed monthly close date.
3. **Critical incidents:** at once, to the CEO, COO and DPO (card K).

**The CTO's week:**

| When | What | Where |
| --- | --- | --- |
| Every day | Security reports within 1 hour; logins to activate; MY QUEUE | 06 Incidents, 01 Users & Access |
| Every week | Weekly security report to the CEO; vulnerabilities not yet fixed | 00 Overview → WEEKLY; 07 Vulns, Controls & Maint. |
| Every month | KPI close and publish to the CEO | 11 KPI Close |
| Every quarter | Access review; policy exception review; restore test | 02 Access Register, 09 Policy Exceptions, 07 Vulns, Controls & Maint. |
