# KAM ERP — Security Incident Reporting: Department Streams and the CTO Process

**For:** every KAM TEAM staff member, department heads and the CTO team.
**In one line:** anyone who suspects a problem presses **REPORT SECURITY INCIDENT →** at once. The CTO team picks it up within 1 hour, and the department follows its progress in **00 Overview → SECURITY REPORTS**.

## 1. How a report travels

| Stage | What happens | Who | Where |
| --- | --- | --- | --- |
| **Report** | Press **REPORT SECURITY INCIDENT →** in the top bar. Fill in what happened, when, what systems or clients are affected, and whether personal data is involved. Then call or message the CTO. | Anyone with a staff login | Top bar of every department system |
| **Received** | The report lands in the CTO's **INTAKE (SECURITY TASKS)** with a 1-hour pickup deadline. It goes straight to the CTO and never climbs the normal escalation ladder. | CTO team | CTO — Systems → **06 Incidents** → INTAKE |
| **Decide** | The CTO team either presses **OPEN INCIDENT →** (with a severity), or **NOT AN INCIDENT →** with a short reply to the reporter. | CTO, **Cybersecurity Specialist** | CTO → 06 Incidents → INTAKE |
| **Investigating → Contained → Resolved → Closed** | The incident moves forward only, never backwards. Every step needs a timeline note, and evidence is never deleted. | CTO, Cybersecurity Specialist | CTO → 06 Incidents |
| **Follow it** | The reporter and their department see the stage update in their stream. | Reporter (own reports), department head (whole department), CEO | Department **00 Overview → SECURITY REPORTS** |

## 2. The stream in each department

Every department system has the same **SECURITY REPORTS** tab on **00 Overview**. It covers the last 180 days.

| Stage shown | Meaning |
| --- | --- |
| ●○○○○ **RECEIVED** | Waiting for the CTO team. It shows the pickup deadline, and says **CTO RESPONSE IS LATE // CALL THE CTO** if the deadline passes. |
| ●●○○○ **INVESTIGATING** | An incident was opened. The stream shows its code (INC-YYYY-###), severity and type. |
| ●●●○○ **CONTAINED** | The damage is stopped, with the date. |
| ●●●●○ **RESOLVED** | The problem is fixed, with the date. |
| ●●●●● **CLOSED** | All checks are done, including the post-incident review for serious cases. |
| **NO INCIDENT** | The CTO checked and nothing was exposed, changed or lost. The CTO's reply is shown. |

**Who sees what:**
- Staff see their **own** reports.
- The department head (CGO, COO, CFO, CHRO, CTO) and the CEO see **every report from that department**.
- The stream shows only the report title, the stage, and the incident code, severity and type. Details, evidence, the timeline and internal notes stay with the CTO team.

### What each department typically reports

| Department (system) | Report examples | Head who sees the whole stream |
| --- | --- | --- |
| **Growth (CGO)** | A lead or client list sent to the wrong person; a suspicious "client" email asking for a login; a lost phone with CRM access | CGO |
| **Delivery (COO)** | A client website hacked or down; a client password seen in a chat or file; a lost laptop with project files; a QA finding that exposes data | COO |
| **Finance (CFO)** | An invoice or payment email that looks fake; a request to change bank details; payroll or payment data sent outside the team | CFO |
| **People (CHRO)** | Employee records or IDs shared by mistake; a leaver who still has access; a lost device with HR files | CHRO |
| **Systems (CTO)** | Monitoring alerts, failed backups, unusual logins, vendor breach notices | CTO |

**The reporter's rules:**
- Report at once, even if you are not sure.
- Do not investigate, delete or hide anything.
- Never paste passwords or keys into the report.

## 3. How the CTO team handles a report

1. **Pick it up within 1 hour.** Open the report in **06 Incidents → INTAKE (SECURITY TASKS)**. The reporting department sees when the pickup is late.
2. **Decide:**
   - **NOT AN INCIDENT →** when nothing was exposed, changed or lost. Write a short, friendly reply. The reporter and their department head see it.
   - **OPEN INCIDENT →** otherwise. The code is assigned automatically, the timers start, and the report is linked to the incident.
3. **Set the severity.** It drives the timers:

| Severity | Examples | Start work within | Update every | Contain within | Who is told |
| --- | --- | --- | --- | --- | --- |
| **S1 Critical** | Data exposed, client system down, account takeover | 1 hour, any time | 2 hours | 4 hours | CTO, CEO, COO, DPO immediately |
| **S2 High** | Exploited weakness, major feature down, lost laptop | 4 business hours | 1 business day | 1 business day | CTO, COO |
| **S3 Medium** | Limited impact | 1 business day | 2 business days | 5 business days | CTO |
| **S4 Low** | Minor | 2 business days | On closure | 10 business days | Weekly report |

4. **Work the phases:** Detect & report → Assess → Contain → Keep evidence → Eradicate & recover → Notify → Close & review.
   - Add a timeline note for every action.
   - Move the status forward: **Investigating → Contained → Resolved → Closed**.
5. **Tell the right people:**
   - **Client affected:** **CLIENT NOTICE →** sends a task to the client's account manager in the COO system. Deadlines: 2 hours if the client's system is down, 1 business day if a service is affected, 24 hours if personal data is exposed (the CEO approves first).
   - **Personal data involved:** the DPO records the **NPC decision** within **72 hours**. Any notice to the regulator needs an approved CEO task.
   - **A Tier 1 system is lost:** the CTO can **DECLARE DISASTER** and follow the restore order.
6. **Close.** The ERP refuses to close until:
   - "Personal data involved" is set to Yes or No;
   - S1 and S2 incidents have a blameless **post-incident review**, with actions assigned to people with due dates;
   - any personal-data case has its NPC decision recorded;
   - any client notice is done.

### Who does what on the CTO side

| Action | Who can do it |
| --- | --- |
| See the security register and incidents | CTO, IT staff, CEO, COO |
| Open, update, move, dismiss, client notice, review | **CTO**, **Cybersecurity Specialist** |
| NPC (regulator) decision | **CTO** as DPO |
| Approve client or regulator notices for personal data | **CEO** |
| Deliver the client notice | Client's **Account Manager** (COO system task) |

## 4. Golden rules

- Security never waits and never climbs the ladder: it goes straight to the CTO.
- Report first, investigate never: only the CTO team investigates.
- Evidence is never deleted, and status never moves backwards.
- No passwords, keys or card numbers in any report, note or reply.
