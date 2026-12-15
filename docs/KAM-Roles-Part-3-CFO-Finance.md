# How Each Role Works — Part 3: CFO, Finance

Version 1.7.1, December 2026. This part is for everyone in the **Finance** pillar: the Chief Financial Officer and every finance position under the CFO. It says what each person is responsible for, and how to do each task in the KAM ERP, click by click.

**How to read it:** each side of the ERP has numbered tabs in the left menu, such as **02 BILLING**. Words in **CAPITALS** are buttons. "**CFO — Finance → 02 Billing**" means: pick CFO — Finance in the top menu, then click 02 Billing on the left.

## Who is in this team

| Position | Account type | Main job | Task cards |
| --- | --- | --- | --- |
| **Chief Financial Officer (CFO)** | CFO | Decides approvals; authorizes payroll; pays partner payouts; locks the month. | All, plus the chief's section |
| **Finance Manager** | Finance staff | Approves invoices; budget, forecast and margin; payment QR. | B, C, D, J |
| **Compliance Officer** | Finance staff | Checks contracts before the CFO decides. | A |
| **Billing Officer** | Finance staff | Makes the invoices. | B |
| **Collection Officer** | Finance staff | Records payments and follows up unpaid invoices. | D, E, F |
| **Accountant** | Finance staff | Records expenses and bank balances. | G, J |
| **Commission Officer** | Finance staff | Checks partner and staff commissions. | H |
| **Payroll Officer** | Finance staff | Prepares the payroll totals and final pay. | I |

Every finance staff member can also send payment reminders and escalate late invoices (card E).

**The two-person rule in Finance.** The person who makes an invoice never approves it. The person who prepares payroll or commissions never approves them. This is checked by the ERP on every record.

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

### A. Check a contract (Compliance Officer)

1. **CFO — Finance → 01 Approvals → OPEN**: contract reviews waiting.
2. Open one. Check the fees against the official package prices, the payment dates, the notice days, the refund and liability terms, and the no-guarantee clause.
3. Click **RECORD RECOMMENDATION →** and write what you found: approve, or what must change. The CFO decides.

### B. Make an invoice (Billing Officer)

**A new client's setup fee**

1. **CFO — Finance → 02 Billing → TO BILL**: signed contracts with nothing billed yet.
2. Click **DRAFT DEPOSIT →** (the 50% setup deposit) or, later, **DRAFT BALANCE →** (the rest of the setup fee).
3. Open the draft. Check the lines and dates. **ADD LINE →**, **REMOVE →** or **EDIT DATES →** if needed. The totals are worked out by the ERP.

**Monthly fees**

1. Each month's monthly-fee invoices are drafted by themselves when you open the ERP. A biweekly client gets two drafts a month, each on its own day.
2. **MONTHLY RUN** lists them. A month was missed? **GENERATE MONTHLY DRAFTS →**.
3. Check each draft the same way.

**Then**

- A second person (Finance Manager or CFO) approves it (card C). You cannot approve your own.
- A wrong invoice? **VOID →** it and make a new one. Invoices are never deleted.

### C. Approve and send an invoice (Finance Manager, CFO)

1. **CFO — Finance → 02 Billing**: open a **Draft** invoice someone else made.
2. Check the client, the lines and the due date against the contract.
3. Click **APPROVE →**.
4. Click **PRINT INVOICE →**, save it as PDF and send it to the client. The ways to pay are printed on it.
5. Click **MARK SENT →**.

### D. Record a payment (Collection Officer)

1. When a client presses **I'VE PAID →** in their portal, a **COLLECTION** task reaches your **MY QUEUE**.
2. Check your bank, Wise or Remitly: did the money really arrive, and how much?
3. Open the invoice in **02 Billing** and click **RECORD PAYMENT →**. The date, amount, method and reference are filled in from the client's notice. Correct them to match the bank.
4. Save. Part payments are fine; the invoice shows **Partially Paid** until all is paid. The task closes by itself.
5. A client paid with tokens (**USE MY TOKENS →**)? You get a **CLIENT USES SDT** task. Record the payment with the method **SDT**.

A client's notice or a QR code never marks an invoice paid. Only **RECORD PAYMENT →**, after checking the bank, does.

**Payment QR (Finance Manager, CFO):** **03 Payments & Collections → PAYMENT QR → SET UP PAYMENT QR →**. Paste the payment link or the text inside your bank QR. Never type a full bank account number.

### E. Follow up unpaid invoices (all finance staff)

1. **CFO — Finance → 03 Payments & Collections → COLLECTIONS**: open invoices, by days late.
2. **REMIND →**: record what you sent and any promise-to-pay date.
3. Reminders did not work? **ESCALATE →**. The Account Manager is told.
4. **ENDED CONTRACTS**: check nothing is left unbilled or unpaid after a client leaves.

### F. Bank check and partner plans (Collection Officer)

1. After checking the bank, **RECORD RECONCILIATION →**: what matched and what is still open.
2. **PARTNER PLANS**: a Growth Partner paid US$100 for the Standard plan. Check the bank, then **VERIFY →** (their term is extended at once) or **REJECT →** with the reason.

### G. Record an expense (Accountant)

1. **CFO — Finance → 05 Expenses, Payroll & Payables → RECORD EXPENSE →**.
2. Category, vendor, business purpose, amount, date, and the receipt. Mark delivery costs as delivery: they count in the margin.
3. Many expenses at once? **IMPORT CSV →**.
4. The CFO approves it. Then open it again and **SCHEDULE →** a pay date. **PAYABLES CALENDAR** shows what is due.
5. After paying it, **MARK PAID →**.

### H. Check commissions (Commission Officer)

1. **CFO — Finance → 04 Commissions & SDT → COMMISSIONS**: pending items.
2. Open one and click **CHECK ELIGIBILITY →**. It confirms the client really paid. Commission is only earned on money received.
3. The CFO approves it (you cannot approve what you checked).
4. After approval, pay it: **MARK PAID (CASH) →**, or **ISSUE AS SDT →** for tokens.
5. **PARTNER STATEMENTS → PRINT →** gives a partner their record.

### I. Prepare payroll (Payroll Officer)

1. HR sends the payroll inputs (attendance, leave, overtime) from **CHRO — People → 10 Payroll Inputs**.
2. **CFO — Finance → 05 Expenses, Payroll & Payables → PAYROLL → PREPARE PAYROLL TOTALS →**.
3. Check the totals. The CFO authorizes; you cannot authorize what you prepared.
4. After the bank transfer, **MARK PAID →**.
5. **FINAL PAY**: someone is leaving. When HR sends the separation, click **PREPARE FINAL PAY →**.

Never change HR's inputs. A number looks wrong? Ask HR to fix it at the source.

### J. Cash, budget and margin (Finance Manager, Accountant)

1. **CFO — Finance → 06 Cash, Budget & Margin**.
2. **BANK BALANCES → RECORD BALANCE →** for each account (Accountant): the account name and the last 4 digits only.
3. **BUDGET VS ACTUAL → SET A CATEGORY BUDGET →** (Finance Manager), then watch **VARIANCE**.
4. **MARGIN**: revenue minus delivery cost, by client and package.
5. **HOURLY COST RATES → ADD RATE →** (Finance Manager) with the date it starts. It is used for the margin.

## Position by position

### Finance Manager

- **Your job:** approve invoices others made (card C); budget, forecast and margin (card J); set up the payment QR (card D).
- **Every morning:** **02 Billing**: drafts waiting for approval.
- **You cannot:** approve an invoice you made.

### Compliance Officer

- **Your job:** card A for every contract. Your recommendation is optional for the CFO but makes the decision safer.

### Billing Officer

- **Your job:** card B. Every signed contract is billed exactly as it says.
- **Every morning:** **02 Billing → TO BILL** and **MONTHLY RUN**.
- **You cannot:** approve your invoices or record payments on them.

### Collection Officer

- **Your job:** cards D, E and F. Money is only "paid" after you checked the bank.
- **Every morning:** **MY QUEUE** for "client says paid" tasks, then **COLLECTIONS**.

### Accountant

- **Your job:** cards G and J: every expense with a receipt, every bank balance recorded.

### Commission Officer

- **Your job:** card H. Nothing is approved before the client's money is in.

### Payroll Officer

- **Your job:** card I, every pay period.

## The CFO

The CFO can see everything in Finance and decides. The CFO does not make and approve the same record.

### K. Decide approvals

1. **CFO — Finance → 01 Approvals → OPEN**, oldest first: contracts, activations, discounts, payroll, expenses.
2. Read the Compliance Officer's recommendation if there is one.
3. **APPROVE →**, **REJECT →** or **PUT ON HOLD →**, with a note.
4. A new client's start: check **READINESS**, then **AUTHORIZE ACTIVATION →** so delivery can begin.

### L. Pay commissions and partner payouts

1. **04 Commissions & SDT**: **APPROVE →** or **REJECT →** the commissions the Commission Officer checked. Then they are paid with **MARK PAID (CASH) →** or **ISSUE AS SDT →**. A client referral is always paid in tokens (SDT).
2. **PAYOUTS**: partner withdrawal requests. **PAY →** with the fees, tax withheld and the payment reference (the net is worked out), or **REJECT →**.
3. After the Wednesday cutoff, pay the batch, then **RE-OPEN PAYOUTS →**.

### M. Payroll

1. **05 Expenses, Payroll & Payables → PAYROLL**: check the Payroll Officer's totals.
2. **AUTHORIZE →**. The Payroll Officer marks it paid after the transfer.

### N. Close the month

1. **06 Cash, Budget & Margin → PERIOD LOCK**: lock the closed month so nothing changes after.
2. **07 KPI Close**: pick the month, check the numbers, type the hand-entered KPIs and two sentences of commentary.
3. **PUBLISH TO CEO →** by the agreed monthly close date.

**The CFO's week:**

| When | What | Where |
| --- | --- | --- |
| Every day | Approvals; activations waiting | 01 Approvals |
| Every week | Collections; payouts after the Wednesday cutoff; weekly review | 03 Payments & Collections, 04 Commissions & SDT, 00 Overview → WEEKLY |
| Every pay period | Authorize payroll | 05 Expenses, Payroll & Payables |
| Every month | Lock the period; KPI close and publish | 06 Cash, Budget & Margin, 07 KPI Close |
