# How Each Role Works — Part 4: CHRO, People

Version 1.7.1, December 2026. This part is for everyone in the **People** pillar: the Chief Human Resources Officer and every HR position under the CHRO. It says what each person is responsible for, and how to do each task in the KAM ERP, click by click.

**How to read it:** each side of the ERP has numbered tabs in the left menu, such as **04 RECRUITMENT**. Words in **CAPITALS** are buttons. "**CHRO — People → 04 Recruitment**" means: pick CHRO — People in the top menu, then click 04 Recruitment on the left.

## Who is in this team

| Position | Account type | Main job | Task cards |
| --- | --- | --- | --- |
| **Chief Human Resources Officer (CHRO)** | CHRO | Leads HR; approves hiring, staffing and pay changes; decides cases. | All, plus the chief's section |
| **HR Manager** | HR staff | Runs the HR team day to day; proposes staff for delivery. | A, B, C, D, G, H, J |
| **Workforce Planner** | HR staff | Answers delivery's requests for people. | G |
| **Recruitment Specialist** | HR staff | Hires: requisitions, candidates, offers. | E |
| **Training Officer** | HR staff | New-hire checklists and training certificates. | F |
| **Employee Relations Officer** | HR staff | Complaints and discipline cases. | I |
| **Performance Management Officer** | HR staff | Reviews and improvement plans; attendance. | B, H |
| **Administrative Officer** | HR staff | Employee records, attendance and documents. | A, B, D |

Every HR staff member can open employee records, fix attendance, decide leave, run onboarding checklists, write reviews and send payroll inputs.

**Private data.** Employee private data is encrypted. Only HR can reveal it, for 60 seconds, and every look is logged. Never record religious or spiritual data. Names and emails are kept only in the person's login account.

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

### A. Keep employee records right

1. **CHRO — People → 01 Employees → DIRECTORY**. Search and open a person.
2. A change of status: **REGULARIZE →**, **MARK ON LEAVE →**, **START ONBOARDING →** or **START SEPARATION →**.
3. Private data (address, ID numbers): **UPDATE PRIVATE DATA →**, then **ENCRYPT & SAVE →**. To read it: **REVEAL FOR 60 SECONDS →**.
4. Wrong name or email? **FIX NAME / EMAIL →**.
5. Someone covers another position (small team, or during leave): **POSITIONS → ADD POSITION →**, pick the position, give a reason, and an **UNTIL** date for temporary cover. The CTO approves it.
6. **ALERTS** shows probation ending within 30 days and key roles with no successor.

### B. Attendance

1. **CHRO — People → 02 Attendance → DAILY BOARD**: who is present, late, absent or on leave today.
2. **TO FIX**: missing clock-outs and odd records. Click **CORRECT →** and give the reason. The original is kept.
3. Someone could not clock in? **RECORD A DAY →** for them.

### C. Leave

1. **CHRO — People → 03 Leave → REQUESTS**: **APPROVE →** or **REJECT →**. The person sees your reason.
2. Someone called in sick? **RECORD LEAVE FOR SOMEONE →**.
3. **BALANCES**: each person's allowance, used and left.
4. You cannot approve your own leave.

### D. Send payroll inputs (every pay period)

1. **CHRO — People → 10 Payroll Inputs**. Check each person's present, absent, late, leave and overtime.
2. **TO FIX** lists problems. Fix them in attendance (card B) first.
3. Click **SEND TO PAYROLL →**. Finance prepares the totals and does not change your inputs.

### E. Hire someone (Recruitment Specialist)

1. **CHRO — People → 04 Recruitment → NEW REQUISITION →**: the role, division and start date. The CHRO (or CEO) approves with **APPROVE & OPEN →**. You cannot approve your own.
2. **ADD CANDIDATE →**. Move each person through **Applied → Screen → Skills Test → Interview → Offer**.
3. Reject only for qualifications or conduct, and say which.
4. **SEND OFFER →** (or **RECORD OFFER SENT →**), then **RECORD OFFER ANSWER →**.
5. The offer was accepted? **CREATE EMPLOYEE →**. The employee record and their login are made; the login stays **off** until the paperwork is done (card F).
6. **RETENTION DUE**: candidate data past its keep-for period. The DPO disposes of it.

### F. Onboard a new hire (Training Officer)

1. **CHRO — People → 05 Onboarding & Training → BOARD**: everyone onboarding, and how far along.
2. Upload the signed contract, NDA and **IT acknowledgment** to the person in **01 Employees** (files).
3. **CHECKLIST**: **MARK DONE →** on each item as it is finished. An item that needs a signed file is refused until the file is uploaded.
4. The CTO switches on the login only after the IT acknowledgment is on file.
5. **TRAINING CERTIFICATES**: record each certificate and its expiry.
6. On day one the new hire signs in, sets up the authenticator app, chooses a password, reads and acknowledges the policies in **MY HR**, and clocks in.

### G. Answer a request for people (Workforce Planner, HR Manager)

1. **CHRO — People → 06 Workforce → REQUESTS**: what the COO's team asked for.
2. **AVAILABILITY // 4 WEEKS**: free hours per person.
3. Tick the people who fit and click **PROPOSE TICKED →**. The CHRO approves with **APPROVE TICKED →**. The COO sees the reason you give.
4. Nobody free? **RECRUIT →** or **DRAFT REQUISITION →**, then card E.

### H. Performance reviews (Performance Management Officer, HR Manager)

1. **CHRO — People → 07 Performance → NEW REVIEW → CREATE DRAFT →**.
2. **SCORE & WRITE →**: scores with real examples. Stick to facts.
3. **SUBMIT TO EMPLOYEE →** so they can read and acknowledge it.
4. Performance below standard? **START A PIP →**: the standard, the gap (facts), and goals that can be measured. **CLOSE PIP →** with the outcome.

### I. Complaints and discipline (Employee Relations Officer)

1. **CHRO — People → 08 Cases → OPEN A CASE →**: the employee, the type and the date of the incident. Cases are confidential.
2. **START INVESTIGATION →**. Add evidence in **FILES**.
3. **RECORD FIRST NOTICE SERVED →**. The employee has at least 5 days to answer. Then **RECORD RESPONSE →**.
4. **SCHEDULE HEARING →** if needed.
5. The CHRO (or CEO) decides: **RECORD DECISION →**, then **CLOSE CASE →**.
6. Someone fears retaliation? **RETALIATION CONCERN →**. Retaliation is a case of its own.

### J. Someone is leaving

1. **CHRO — People → 09 Separation → START SEPARATION →**: the reason and the last working day.
2. **CHECKLIST →**: access removed (CTO), final pay (CFO), company devices returned.
3. **EXIT INTERVIEW →**, or note that the person declined.
4. **COMPLETE →** when every item is done. Access is removed on the last day, not later.
5. **COE REQUESTS**: someone asked for a certificate of employment. **UPLOAD COE →**, then **MARK ISSUED →**.

## Position by position

### HR Manager

- **Your job:** the HR team's work is done on time (cards A–D, G, H, J). You can also propose staff for delivery and see recruitment.
- **Every morning:** **00 Overview → MY QUEUE**, **02 Attendance → TO FIX**, **03 Leave → REQUESTS**.

### Workforce Planner

- **Your job:** card G. Answer each request from delivery within the week.

### Recruitment Specialist

- **Your job:** card E, from requisition to employee record.
- **Hand off to:** the Training Officer after **CREATE EMPLOYEE →**.

### Training Officer

- **Your job:** card F until the person is fully set up.
- **Hand off to:** the CTO to switch on the login; IT to hand over the laptop or phone.

### Employee Relations Officer

- **Your job:** card I. Fair, documented, confidential.
- **Hand off to:** the CHRO for the decision.

### Performance Management Officer

- **Your job:** card H, and attendance (card B) so reviews use real data.

### Administrative Officer

- **Your job:** cards A, B and D: records, attendance and payroll inputs are right.

## The CHRO

The CHRO can do every card above, plus these.

### K. Approvals

1. **04 Recruitment**: **APPROVE & OPEN →** on requisitions others made.
2. **06 Workforce**: **APPROVE TICKED →** on proposed staff.
3. **01 Employees**: **CHANGE PAY →** with the reason (logged). Only the CHRO changes pay.
4. **08 Cases**: decide and close cases.

### L. Headcount plan

1. **CHRO — People → 11 Headcount Plan**: type the planned headcount per division.
2. **SAVE PLAN →**. The actual headcount comes from the employee records.

### M. Close the month

1. **12 KPI Close**: pick the month, check the numbers, type the hand-entered KPIs and two sentences of commentary.
2. **PUBLISH TO CEO →** by the agreed monthly close date.

**The CHRO's week:**

| When | What | Where |
| --- | --- | --- |
| Every day | MY QUEUE; requisitions and staff proposals to approve | 00 Overview, 04 Recruitment, 06 Workforce |
| Every week | Weekly review (print for the meeting); open cases; onboarding progress | 00 Overview → WEEKLY → PRINT →; 08 Cases; 05 Onboarding & Training |
| Every pay period | Payroll inputs sent to Finance | 10 Payroll Inputs |
| Every month | KPI close and publish to the CEO | 12 KPI Close |
