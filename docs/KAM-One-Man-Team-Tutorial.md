# All Access Tutorial

Version 1.7.1, December 2026. How to set up your account and take a client from first contact to first invoice, alone. For everyone with an All Access account. The client in the pictures, Sunrise Bakery, is made up. A pink box marks the button to click.

## Part 1 — Set up your account (once)

You need your username, the temporary password you were given, and a phone with an authenticator app (Google Authenticator, Microsoft Authenticator or Authy).

| # | Do this |
| --- | --- |
| 1 | Open `https://kamteamerp-taupe.vercel.app/erp/auth/` and sign in with your username and temporary password. |
| 2 | If **Set up MFA** appears: in the authenticator app tap **+**, choose *Scan a QR code*, and scan the code on screen. Type the 6-digit number it shows and click **TURN ON MFA →**. You need this app at every sign-in. |
| 3 | Choose your own password, at least 14 characters. Three or four random words work well. Type it twice and click **SAVE PASSWORD →**. |

![Sign in](img/omt/01-signin.png)

**Do this today.** All accounts start with the same temporary password, so your account is only yours once you have changed it. After that, never share the password or the 6-digit code.

| Username | Person |
| --- | --- |
| k.manalese | K. Manalese (CEO) |
| f.buates | F. Buates |
| s.vergara | Sandy Vergara |
| m.bolante | Michael Bolante |
| s.cabrales | Siedel Cabrales |
| r.esplana | R. Esplana |
| t.dapapac | T. Dapapac |
| a.salazar | A. Salazar |
| c.reyes | C. Reyes |
| j.lagatic | J. Lagatic |
| s.belista | S. Belista |
| r.nimo | R. Nimo |
| j.cordovilla | J. Cordovilla |

### Finding your way

The first menu in the black bar at the top switches between the parts of the ERP. You use three:

| Menu | What you do there |
| --- | --- |
| CGO // GROWTH | Leads, proposals, contracts |
| COO // DELIVERY | Start the client, run the work |
| CFO // FINANCE | Invoices and payments |

## Part 2 — Win the client (CGO // GROWTH)

**The short version:** lead → good call → client login → proposal → send once → the client signs once → start the client → bill.

### Step 1. Add the lead

Open **02 PIPELINE** and click **NEW LEAD →**.

![New lead button](img/omt/03-pipeline.png)

Fill in the company, industry, contact name, contact email and the **Package they want**, then click **SAVE →**. The deal title and amounts fill in by themselves, and you can edit them. Not sure of the package yet? Leave it empty. **Different price for this client?** Pick **CUSTOM**, the last package, and type its name, setup price and monthly price; what is included can wait until the proposal. The email matters: the client's login is made from it.

**Monthly fee only, no setup fee?** Pick **CUSTOM** and type **0** as the setup price (or leave it empty). The client then pays no setup fee and no deposit: the contract says so, work can start as soon as the contract is signed, and billing begins with the first monthly invoice on the date you choose in step 5. On the proposal, list the work only under *Included every month*.

**Changing the price of a custom package later.** The price you type on the deal is the price the client is billed.

1. Go to **02 PIPELINE** and click the client's deal.
2. Click **EDIT →**. The top of the form shows the price today: setup and monthly.
3. To change the **monthly fee**, type it in **MRR**. Leave **VALUE** as it is: the setup fee stays the same.
4. To change the **setup fee**, type a new **VALUE**. VALUE is the setup fee + 12 × the monthly fee. Example: setup $1,400 and monthly $1,400 → VALUE = 1,400 + 16,800 = **$18,200**. For a monthly fee only, VALUE = exactly 12 × the monthly fee (setup $0).
5. Click **SAVE**. The message at the bottom shows the new price and which proposals changed.
6. If the message says a proposal **IS LOCKED**, the proposal was already approved or sent. Open it in **03 PROPOSALS** and click **NEW VERSION →**. The new version has the new price. Approve it and send it again (Steps 4 and 5).

If a Growth Partner sent the client, click **NEW CLIENT (GROWTH PARTNER) →** instead, so the partner gets the credit.

![New lead form](img/omt/04-newlead.png)

### Step 2. The call went well: make the client login

The deal opens by itself. After a good call, click **CALL WENT WELL: MAKE CLIENT LOGIN →**.

![Call went well](img/omt/05-call.png)

The username and temporary password are **shown once**. Write them down before you close the window, and give them to the client by phone or video call, never by chat or email.

![Client login](img/omt/06-login.png)

### Step 3. Add the client's details

Click **INTAKE →**, write down what the client wants, tick the privacy notice if they received it, and click **SAVE →**. If you did not pick a package in step 1, pick the **Recommended package** here.

![Intake button](img/omt/07-intake.png)

Then click **MOVE STAGE →**, choose **Qualified**, and click **SAVE →**.

![Move stage](img/omt/08-stage.png)

### Step 4. Make the proposal

Click **NEW PROPOSAL →**. The package is already ticked. Leave the summary empty: the ERP writes it from the package and names the marketing that is included. Click **SAVE →**.

**Does the client want to pay twice a month, or without a setup deposit?** Choose it under **HOW THE CLIENT PAYS**. Part 6 explains it.

![New proposal](img/omt/09-newproposal.png)

Then click **SUBMIT AND APPROVE →**.

![Submit and approve](img/omt/10-approve.png)

### Step 5. Send the proposal and contract together

1. Click **SEND TO CLIENT TO SIGN →**.

![Send to client](img/omt/11-send.png)

2. A form opens. In **Contract length**, choose how long the contract runs:

| Choice | What it means |
|---|---|
| **Fixed** | The contract ends after the number of months you type (1 to 60). Before the end you open a Renewal deal. |
| **Ongoing** | No end date. It runs until the client or KAM TEAM cancels with 30 days written notice. No renewal is needed. The contract total shows the first 12 months. |

![Send form](img/omt/12-sendform.png)

3. **Contract starts**: the first day of the contract. It cannot be in the past.
4. **Length in months**: only for **Fixed**. Type the number of months, for example 12. With **Ongoing** this box is hidden.
5. **Rest of the setup fee is due**: the day the second half of the setup fee is paid. (Biweekly with no deposit: the day of the first biweekly invoice.)
6. **Monthly fee starts**: the day monthly billing begins.
7. **Anything agreed only with this client**: optional. Whatever you type is printed in the contract.
8. Check everything once more, then click **SEND TO CLIENT TO SIGN →**.

If a date is wrong, a red message tells you what to fix. Nothing is sent until it is right.

**After this the contract is locked.** The ERP makes the contract PDF and puts it in the client's portal.

The ERP does not email the client. Call or message them: "Your contract is ready, please sign in and sign it." Give them the address of the sign-in page.

**Ending an ongoing contract later.** When the client or KAM TEAM gives the 30 days written notice:

1. Go to **04 CONTRACTS** and click the contract.
2. Click **END CONTRACT →**.
3. Choose the **End reason** and the **End date**: the last day of the 30 days notice.
4. In **What happened**, write who gave notice and when. Click **END CONTRACT →**.

Monthly invoices stop after the end date.

## Part 3 — The client signs

### Step 6. What the client does

The client signs in and chooses their own password. Their first page is **00 OVERVIEW**: what needs their attention, most urgent first. They click **READ AND SIGN →** there.

![Client portal](img/omt/14-portal.png)

They read the proposal and the contract on one page. **GO TO SIGNATURE →** takes them to the signature box inside the contract.

![Agreement](img/omt/15-agreement.png)

They type their name and title, sign with a finger or the mouse (or use their typed name), tick the box, and click **SIGN CONTRACT →**. The signed PDF is stored by itself, and they can download it.

![Signature](img/omt/16-signature.png)

If something is wrong, they click **ASK FOR CHANGES →** and you get a task. Open the proposal, click **NEW VERSION →**, correct it and send it again.

**Sent the wrong proposal, or the client walked away?** Open it in **03 PROPOSALS** and click **DELETE PROPOSAL →** at the bottom. Type why, then click **DELETE →**. The proposal is gone from the client's portal at once, its unsigned contract is cancelled, and its open tasks close. You find it again with the STATUS filter set to **Deleted**. Once the client has signed the contract it cannot be deleted: end the contract in **04 CONTRACTS** instead.

### Step 7. Mark it signed

In **00 OVERVIEW → MY QUEUE** you see **CLIENT SIGNED THE CONTRACT**.

![My queue](img/omt/18-queue.png)

Open the contract in **04 CONTRACTS**. The signed PDF is under **FILES · NOTES · HISTORY**: check the name and signature. Then click **MARK SIGNED →** and confirm the date.

![Mark signed](img/omt/19-marksigned.png)

**Client signed on paper instead?** On the proposal click **MARK ACCEPTED →**. On the contract open **FILES · NOTES · HISTORY → FILES → UPLOAD →**, keep the kind as *Contract*, upload the scan, then click **MARK SIGNED →**.

## Part 4 — Start the client (COO // DELIVERY)

### Step 8. Start the client

Click **START CLIENT →** on the signed contract. It takes you to the list of signed clients. Click **START CLIENT →** again on your client's row; scroll the table to the right if you do not see it.

![Start client](img/omt/20-startlink.png)

Check the date the deposit must be paid by, type a short reason for starting before payment, and click **START CLIENT →**. The client sees the project in the same login.

![Start client form](img/omt/22-startform.png)

## Part 5 — Bill the client (CFO // FINANCE)

### Step 9. Set up how clients can pay (once)

Open **03 PAYMENTS & COLLECTIONS**, then the **PAYMENT QR** tab, and click **SET UP PAYMENT QR →** (later it says **EDIT PAYMENT QR →**). Fill in up to 4 ways to pay, then click **SAVE →**.

| Way to pay | Link to paste | Note for clients |
| --- | --- | --- |
| Wise | Your Wise link, then `?amount={amount}&currency=USD&description={invoice}` | The name the client will see in Wise |
| Remitly | `https://www.remitly.com/us/en/business/send-money-to-philippines` | The full name of the person who receives the money |
| GCash or a bank | The text inside your QR code (it starts with 000201) | The account name |

The ERP puts the right amount and invoice number in place of `{amount}` and `{invoice}`. Remitly does not know who you are: send the client your receiving details yourself. Never type a full bank account number here.

![Set up the ways to pay](img/omt/34-setuppay.png)

### Step 10. Make the deposit invoice

Open **02 BILLING**, then the **TO BILL** tab. Click **DRAFT DEPOSIT →** on your client's row.

![Draft deposit](img/omt/24-tobill.png)

### Step 11. Approve and send it

1. Click **APPROVE →** and confirm. The amount is now locked.
2. Click **PRINT INVOICE →**, save it as PDF and email it to the client. The ways to pay from step 9 are printed on it.
3. Click **MARK SENT →**. The client now also sees it in their portal under **04 INVOICES**.

![Approve invoice](img/omt/25-invoice.png)

![Ways to pay on the printed invoice](img/omt/39-print.png)

### Step 12. The client pays

In the portal, the client opens **04 INVOICES** and clicks **PAY →**. They scan the code or click **OPEN PAYMENT LINK →**, and pay with Wise, Remitly or another way you set up.

![Ways to pay](img/omt/35-pay.png)

After paying, they click **I'VE PAID →** and type the date, the amount, how they paid and the transfer ID. They can pay a part of the invoice first.

![I have paid](img/omt/36-ivepaid.png)

### Step 13. Check the money and record it

The payment now shows by itself on the invoice in **02 BILLING**, marked **CLIENT PAID // CHECK**. It is also in **00 OVERVIEW → MY QUEUE**.

![The payment on the invoice](img/omt/37-clientpaid.png)

1. Check that the money is really in your Wise, bank or e-wallet account.
2. Open the invoice and click **RECORD PAYMENT →**. The date, amount, method and transfer ID are already filled in. Change the amount if a different one arrived.
3. Click **RECORD →**. The balance goes down, for you and for the client.

![Record payment](img/omt/38-record.png)

**The balance does not change before you record it.** The client's message is not proof that the money arrived. If they paid only a part, the invoice says **PARTIALLY PAID**, and they can click **PAY →** again for the rest.

**Done.** The client is live. Monthly invoices are drafted for you after this: approve each one in **02 BILLING**, print and email it, then click **MARK SENT →**.

## Part 6 — Biweekly payments (only if you agreed on it)

**Biweekly** means two invoices a month, 15 days apart, each for half of the monthly fee. The client pays the same total per year. You choose it on the proposal, under **HOW THE CLIENT PAYS**:

| Choice | What the client pays |
| --- | --- |
| 50% setup deposit, then one invoice a month | The normal way: steps 4 to 13. |
| Biweekly, NO setup deposit | Nothing before work starts. The setup fee is split over the first biweekly invoices. |
| Biweekly, with the 50% setup deposit | The deposit first, then half of the monthly fee twice a month. |

### Choose it on the proposal

Pick it in step 4, or open the proposal and click **EDIT →**. **Already sent?** Click **NEW VERSION →** first, then **EDIT →**. For *no setup deposit*, also type how many biweekly invoices the setup fee is split over: 4 invoices are the first 2 months. Click **SAVE →**.

![How the client pays](img/omt/40-howpays.png)

The proposal now shows the amounts. Check them, then go on with **SUBMIT AND APPROVE →**.

![Biweekly on the proposal](img/omt/41-biweeklyproposal.png)

In this example the setup fee is $1,000, split over 4 invoices, and the monthly fee is $600:

| Biweekly invoice | Amount |
| --- | --- |
| Before the monthly fee starts | $250 (a part of the setup fee) |
| When the monthly fee runs too | $550 ($250 + $300) |
| After the 4 setup parts are billed | $300, twice a month |

### What is different when there is no setup deposit

| Step | What changes |
| --- | --- |
| 5. Send | The form asks for **First biweekly invoice** instead of the rest of the setup fee. Type the same date in **Monthly fee starts** to begin both together. The contract says that there is no deposit: read it before you send it. |
| 8. Start the client | No pay-by date and no reason to type. Work can start once the contract is signed. |
| 10. Deposit invoice | Skip it. There is none. |

### Bill it

You do not make biweekly invoices yourself. Each one appears as a draft in **02 BILLING** on its day, when you open the ERP. Then do steps 11 to 13 as usual: **APPROVE →**, **PRINT INVOICE →**, **MARK SENT →**, and **RECORD PAYMENT →** when the money arrives.

![Biweekly drafts](img/omt/42-biweeklydrafts.png)

The invoice says which part of the setup fee and which half month it is for.

![Biweekly invoice](img/omt/43-biweeklyprint.png)

## Part 7 — While you work with the client

### What the client sees first

**00 OVERVIEW** lists what waits for the client. Each color has one meaning: **red** is urgent (late, due today or about to expire), **orange** is important, **green** is when they can, and **blue** is news.

![Client overview](img/omt/28-overview.png)

### Plan the milestones and give tasks to employees

Your All Access account leads every project, so you can do this yourself. You do not need to be the project's PM.

1. Open **COO // DELIVERY → 02 PROJECTS & TASKS** and click the project. Starting the client (step 8) already planned its first tasks.
2. **Add a milestone:** open a task, click **EDIT →**, tick **Milestone**, and click **SAVE →**. Or click **NEW TASK →** and tick **Milestone** in the form. The client sees it at once under **01 PROJECTS → MILESTONES**, with its deadline and status.
3. **Give a task to an employee:** click **NEW TASK →**. In **Assigned to (producer)**, pick the employee, then fill in the deadline and the acceptance criteria and click **SAVE →**. The task appears in that employee's **MY TASKS**.

Full steps with pictures are in two guides: *2. KAM-Milestones-Tutorial* and *3. KAM-Employee-Deliverables-Tutorial*. Give the second guide to every employee who does the work.

**NEW TASK →** shows only after step 8 (Start the client). Before that the project does not exist yet.

### Give the client the finished work

In **COO // DELIVERY → 02 PROJECTS & TASKS**, open the project and the task, then click **ADD ASSET FOR CLIENT →**. Paste a link or choose a file. The client sees it in **05 ASSETS** and on the milestone, once the work is completed or sent for their review.

![Client assets](img/omt/32-assets.png)

### The client reviews the work

In **02 REVIEWS** the client opens the item and clicks **ACCEPT →** or **REQUEST CHANGES →**. They say what to change and can add up to 5 pictures. The work then comes back to you: the pictures are on the task in **02 PROJECTS & TASKS**.

![Request changes](img/omt/29-changes.png)

**SEND A REQUEST →** in the same tab is for something new. New work needs a written change order first: open the request and click **SEND TO SALES →**.

### The client needs help

In **06 HEALTH CENTER** the client clicks **SUPPORT / COMPLAINT →**, writes what is wrong and can add pictures.

![Support or complaint](img/omt/30-health.png)

You find it in **COO // DELIVERY → 08 SUPPORT, COMPLAINTS & CHANGES**. Click a picture to make it bigger, then answer with **REPLY TO CLIENT →**. When it is solved, click **RESOLVE →**.

![Pictures from the client](img/omt/31-pictures.png)

### The client pays with Service Discount Tokens (SDT)

A client who sends you a new client gets tokens. **1 token = US$1 off.** Tokens from referrals work only on the setup fee of *another* service, never on the first one, on monthly fees or on biweekly invoices, and are never paid in cash.

In **04 INVOICES** the client clicks **USE MY TOKENS →**.

![Use my tokens](img/omt/33-tokens.png)

The invoice in **CFO // FINANCE → 02 BILLING** then shows the request. Click **RECORD PAYMENT →**: the method *SDT* and the amount are already filled in. Record the money for the rest as a separate payment.

## What still needs a second person

| Job | Who |
| --- | --- |
| Checking the quality of your own work (COO // DELIVERY → 03 QA) | Any other All Access account |
| Commissions, partner payouts and payroll | The people who already do it |
| New staff accounts and password resets | The CTO account |

When you approve your own proposal, contract or invoice, the history says the same person approved it. That is expected.

## If something goes wrong

| You see | Do this |
| --- | --- |
| You cannot sign in | Capitals in the **username** do not matter. The **password** must match exactly, capitals included: watch for **CAPS LOCK IS ON** under the box, and press **SHOW** to check what you typed. If it still fails, ask the CTO account to reset your password. |
| FILL THE INTAKE AND THE RECOMMENDED PACKAGE BEFORE QUALIFYING | Go back to step 3 and pick a package. |
| DUPLICATE LEAD WARNING | The client may already be in the system. Click CANCEL and pick them under *Existing client*. |
| THE PORTAL OPENS AFTER THE FIRST CALL | Open the deal and click **CALL WENT WELL: MAKE CLIENT LOGIN →**. |
| The client does not see the contract | Check the proposal says **SENT**. Ask the client to refresh and open **08 PROPOSAL & CONTRACT**. |
| A DETAIL IN THIS CONTRACT CHANGED AFTER WE SENT IT | The contract the client has is no longer the one in the ERP. Click **NEW VERSION →** on the proposal and send it again. If the contract is still **Sent** and only needs the new account and milestones terms, press **UPDATE TO NEW TERMS →** on the contract instead: the client then signs the new version in the portal. |
| ITS CONTRACT IS SIGNED // END THE CONTRACT IN 04 CONTRACTS INSTEAD | A signed proposal cannot be deleted. Open the contract and click **END CONTRACT →**. |
| THE SUMMARY DOES NOT MENTION THE MARKETING | Click **ADD IT →** next to the message. |
| BIWEEKLY IS NOT SET UP IN THE DATABASE YET | Ask the CTO account to run the biweekly SQL file in Supabase once. |
| **MARK SIGNED →** is grey | The client has not signed yet. For healthcare and other regulated clients, also upload the signed DPA. |
| PROJECT STARTED, BUT NO LOGIN WAS MADE | The contact has no email, or that email already has a login. The message says which. |
| The client cannot add a picture | Only JPG and PNG pictures work, up to 5 at a time. For another kind of file, ask for a link. |
| The client does not see an asset | The task must be completed, or sent to the client for review. |
| The client says they paid, but the balance is the same | Nobody recorded it yet. Check your account, then click **RECORD PAYMENT →** on the invoice. |
| A signed client still shows in **TO BILL** | That list is only for invoices that are not made yet. Refresh the page. |
| You closed the client's login window too early | Ask the CTO account to reset the client's password. |
