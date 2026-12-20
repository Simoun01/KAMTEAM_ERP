// ============================================================================
// KAM ERP Guided Help content: one guide per tab, keyed "<system>.<module id>".
// Each guide: { purpose, who, steps:[{ t, d, find? }], rules:[...] }
//   d    = short sentences: the help window shows each sentence on its own line, and a button name
//          written as 'SAVE →' looks like a button.
//   find = the start of a button or tab label on the page (e.g. 'NEW CLIENT'). The guide
//   scrolls to it and outlines it. If the user's role does not show it, the guide says so.
// Plain help text only: never put real client data, employee data or credentials here.
// ============================================================================

/** Short forms explained in the help window ("Words to know"), only when the open guide uses them. */
export const WORDS = {
  KPI: 'Key numbers that show how well the work is going.',
  QA: 'Quality check: another person checks the work before the client gets it.',
  RAG: 'Red, amber, green: red is a problem, amber needs watching, green is good.',
  SLA: 'The time in which we promised to answer or finish.',
  CSV: 'A simple table file that opens in Excel or Google Sheets.',
  GHL: 'GoHighLevel, the marketing and sales tool we use for clients.',
  PM: 'Project manager: the person who runs the project.',
  SDT: 'Service Discount Tokens: credit a client can use on our services.',
  COE: 'Certificate of Employment.',
  PIP: 'Performance Improvement Plan: clear goals and a date to reach them.',
  NDA: 'A signed promise to keep information secret.',
  MFA: 'An extra 6-digit code at sign-in, from a phone app.',
  CSAT: 'Client satisfaction score.',
  FCR: 'Solved the first time the client asked.',
  DPO: 'Data Protection Officer: the person in charge of personal data.',
  NPC: 'National Privacy Commission, the privacy office of the Philippines.',
  SOD: 'Two-person rule: the one who asks is not the one who approves.',
  RTO: 'How fast a system must work again after a failure.',
  RPO: 'How much recent data we can afford to lose after a failure.',
  USDT: 'A digital currency that follows the US dollar.',
  CEO: 'Chief Executive: leads the company.',
  CGO: 'Chief Growth Officer: sales, proposals and partners.',
  COO: 'Chief Operating Officer: projects and delivery.',
  CFO: 'Chief Financial Officer: invoices, payments and money.',
  CHRO: 'Chief HR Officer: employees, leave and payroll.',
  CTO: 'Chief Technology Officer: logins, systems and security.',
};

const ROW_TABS = { t: 'Use the record tabs', d: 'Inside a record, NOTES · FILES · HISTORY keeps everything in one place. Notes and files stay with the record; HISTORY is the audit log and cannot be edited.', find: 'NOTES' };
const NO_SECRETS = 'Never type passwords, keys or card numbers into notes or text boxes. The ERP rejects anything that looks like a secret; credentials live only in the CTO vault.';
const NO_DELETE = 'Nothing is hard-deleted. Records are ended, cancelled, voided or closed so the history stays.';
const NO_SELF = 'You cannot approve your own request. A second person must approve. (One-person mode: you may approve your own client proposals, contracts and client invoices.)';

function overview(dept, what, queue = 'MY QUEUE lists tasks sent to you or your role, soonest due first. Open a task to jump to the record it is about.') {
  return {
    purpose: `Your daily start screen for ${dept}: what needs you today, ${what}, and the weekly and monthly review.`,
    who: 'Everyone with access to this system. You only see the cards and queues your role allows.',
    steps: [
      queue ? { t: 'Start with MY QUEUE', d: queue, find: 'MY QUEUE' } : null,
      { t: 'Read the DAILY view', d: 'The DAILY tab shows what is late, waiting or at risk today. Clear red items first.', find: 'DAILY' },
      { t: 'Weekly review', d: 'The WEEKLY tab is the department review. Use PRINT → to bring it to the weekly meeting.', find: 'WEEKLY' },
      { t: 'Monthly KPIs', d: 'The MONTHLY tab shows this period\'s KPIs against target (green / amber / red). MONTH above the numbers changes the month.', find: 'MONTHLY' },
      { t: 'Security reports', d: 'SECURITY REPORTS shows every report sent with REPORT SECURITY INCIDENT → and how far the CTO team has taken it: Received, Investigating, Contained, Resolved, Closed, or No incident with the CTO\'s reply. You see your own reports; the department head sees the whole department.', find: 'SECURITY REPORTS' },
    ].filter(Boolean),
    rules: ['Overview is read-only: the work itself is done in the other pages of the left menu.', 'Pages that show one month have their own MONTH choice above the numbers.', 'Suspect a security problem? Press REPORT SECURITY INCIDENT → at once. Do not investigate, delete or hide anything.'],
  };
}

function kpi(dept) {
  return {
    purpose: `Close the month for ${dept}: check the automatic KPIs, enter the manual ones, add commentary and publish to the CEO dashboard.`,
    who: `${dept} chief (publish). Others with KPI access can view HISTORY.`,
    steps: [
      { t: 'Pick the period', d: 'Choose the month to close in the MONTH box above the numbers.', find: 'MONTH' },
      { t: 'Check AUTO values', d: 'CLOSE PERIOD shows the KPIs the ERP computes from real records. If one looks wrong, fix the source record (for example a missing invoice or timesheet), not the KPI.', find: 'CLOSE PERIOD' },
      { t: 'Enter manual KPIs', d: 'Fill the boxes for KPIs that are not computed. The RAG column previews green / amber / red against the CEO\'s targets as you type.' },
      { t: 'Write the commentary', d: 'Two sentences: what happened and what you will do about it. The CEO reads this next to your numbers.' },
      { t: 'Publish', d: 'PUBLISH TO CEO → sends the period to the CEO dashboard. Publishing again later adds a new row; the newest one wins.', find: 'PUBLISH' },
      { t: 'Look back', d: 'HISTORY charts past periods so you can see the trend.', find: 'HISTORY' },
    ],
    rules: ['Targets are set by the CEO only (TARGETS tab, CEO role).', 'Money is computed on the server, never in the browser.', 'Publish by the agreed monthly close date.'],
  };
}

/** The welcome: shown once per person, the first time they open a system. pages: one short line per menu item (optional). */
export const INTRO = {
  portal: {
    what: 'This is your own place to follow everything KAM does for you: the work, the reports and the bills.',
    start: ['Start with OVERVIEW. Anything that needs you is at the top.', 'Questions? Open HEALTH CENTER and send us a message.', 'You only see your own company here.'],
    pages: { overview: 'What needs you today', projects: 'How far the work is', reviews: 'Check and accept our work', reports: 'What was done and the results', invoices: 'What to pay and how',
      assets: 'Your files, links and accounts', support: 'Ask for help', services: 'What you have with us', proposals: 'Read and sign' },
  },
  partner: {
    what: 'This is your place as a KAM Growth Partner: send us businesses, follow them, and see what you earned.',
    start: ['First, open VERIFY ID and send your ID. You need it before your first payout.', 'Then open EDUCATIONAL and watch the first video.', 'Ready? Open REFERRALS and send your first client.'],
    pages: { overview: 'Your code and your term', referrals: 'Send us a business', earnings: 'What you earned, and payouts', plan: 'Keep or renew your account', verify: 'Send your ID', learn: 'Short videos to learn' },
  },
  cgo: { what: 'This is the sales desk: new leads, clients, proposals, contracts and growth partners.', start: ['Start with OVERVIEW: MY QUEUE shows what waits for you.', 'A new client goes from PIPELINE to PROPOSALS to CONTRACTS.'] },
  coo: { what: 'This is the delivery desk: projects, tasks, quality checks, reports and client support.', start: ['Start with OVERVIEW: MY QUEUE shows what waits for you.', 'Your own work is in PROJECTS & TASKS.'] },
  cfo: { what: 'This is the finance desk: approvals, invoices, payments, commissions and expenses.', start: ['Start with OVERVIEW: MY QUEUE shows what waits for you.', 'One person prepares, another person approves.'] },
  chro: { what: 'This is the people desk: your own time, leave and payslips, and everything about employees.', start: ['Look for your own page first: your time, leave and requests are there.', 'You only see the pages your role needs.'] },
  cto: { what: 'This is the systems desk: logins, access, tools, security and the log of everything that happened.', start: ['Start with OVERVIEW: MY QUEUE shows what waits for you.', 'Somebody cannot sign in? Open USERS & ACCESS.'] },
  ceo: { what: 'This is the whole company on one page: how each department did this month, against your targets.', start: ['You cannot break anything here: this dashboard is only for reading.', 'Green is good, amber needs watching, red needs you.'] },
};

const CEO_WHO = 'The CEO and the other chiefs (read-only).';
function ceoPillar(dept, about) {
  return {
    purpose: `How ${dept} did this month: ${about}. The department chief publishes these numbers.`, who: CEO_WHO,
    steps: [
      { t: 'Check the period', d: 'Make sure PERIOD shows the month you want to talk about.', find: 'PERIOD', sel: '#period-selector' },
      { t: 'Read the commentary first', d: 'This is the chief\'s own explanation. It says why the numbers moved and what the plan is.', find: 'EXECUTIVE COMMENTARY', sel: 'section[aria-label="Executive Commentary"]' },
      { t: 'Compare with the target', d: 'Numbers are grouped, with a line on why each group matters. Green is on target, amber is close, red is off target.' },
      { t: 'Open one number', d: 'Click any number to see its chart over the past months. Close it with the X or the Esc key.' },
    ],
    rules: ['Ask the chief who published a number; corrections are made in their system, not here.', 'A target looks wrong? Change it in that system: KPI CLOSE, then TARGETS (CEO).'],
  };
}

export const HELP = {
  // -------------------------------------------------------------- CEO (src/components/HelpPanel.tsx)
  'ceo.overview': {
    purpose: 'The health of the whole company on one page: every department against your targets, and what needs you.', who: CEO_WHO,
    steps: [
      { t: 'Pick the period', d: 'PERIOD changes the month for every card and chart. Numbers are compared with the month before.', find: 'PERIOD', sel: '#period-selector' },
      { t: 'Look at the departments', d: 'Each card is one department with its green, amber and red counts. Click a card to open that department.', find: 'DEPARTMENT CARDS', sel: 'section[aria-label="Department Health Pillars"]' },
      { t: 'See what is off target', d: 'THRESHOLD EXCEPTIONS lists every number that missed its target. Open the department to read why.', find: 'THRESHOLD EXCEPTIONS', sel: '#exceptions-section' },
      { t: 'Jump to the red alerts', d: 'When something is red, REVIEW ALERTS → takes you straight to the list.', find: 'REVIEW ALERTS' },
    ],
    rules: ['This dashboard is only for reading. The numbers come from each chief\'s monthly KPI CLOSE.', 'A missing number means that department has not published the month yet.'],
  },
  'ceo.cgo': ceoPillar('Growth', 'sales, clients and partners'),
  'ceo.coo': ceoPillar('Delivery', 'projects, quality and client support'),
  'ceo.cfo': ceoPillar('Finance', 'income, cash and unpaid invoices'),
  'ceo.chro': ceoPillar('People', 'hiring, attendance and staff leaving'),
  'ceo.cto': ceoPillar('Systems', 'uptime, security and access'),
  // -------------------------------------------------------------- CGO
  'cgo.overview': overview('Growth', 'pipeline health, renewals and partner referrals'),
  'cgo.clients': {
    purpose: 'The client directory: every company, its contacts, deals, contracts, invoices and health in one record.',
    who: 'Sales, account managers and the CGO. Finance and delivery see the same client from their own systems.',
    steps: [
      { t: 'Find a client', d: 'Search by company or code. Use the filters (STATUS, REGULATED ONLY) to narrow the list. Click a row to open the record.' },
      { t: 'Add a new client', d: 'NEW CLIENT → opens the form. Legal name, primary contact, industry and invoice currency are the minimum. Prospects start as "Prospect".', find: 'NEW CLIENT' },
      { t: 'Add contacts', d: 'In the record, ADD CONTACT → stores the decision maker, billing contact and others. Names and emails are kept only here.', find: 'ADD CONTACT' },
      { t: 'Start a deal', d: 'NEW DEAL → creates a pipeline deal already linked to this client.', find: 'NEW DEAL' },
      { t: 'Give the client portal access', d: 'REQUEST PORTAL ACCESS → asks the CTO to create the client\'s login. You never create logins yourself.', find: 'REQUEST PORTAL' },
      ROW_TABS,
    ],
    rules: ['Client statuses: Prospect → Onboarding → Active → Paused → Former. New clients start as Prospect.', 'Never store card numbers or full bank account numbers.', NO_DELETE],
  },
  'cgo.pipeline': {
    purpose: 'Track every lead and deal from first contact to Closed Won or Closed Lost.',
    who: 'Sales reps (their own deals), account managers (expansions and renewals) and the CGO (everything).',
    steps: [
      { t: 'Choose a view', d: 'BOARD shows deals by stage; LIST is a sortable table with OPEN ONLY and owner filters.', find: 'BOARD' },
      { t: 'Add a lead', d: 'NEW LEAD → records a new company or a deal for an existing client. Pick the Package they want and the value and monthly fee fill in; the package then shows on the BOARD and LIST. A different price for this client? Pick CUSTOM, the last one in the list, and type its name, setup price and monthly price. Tick the privacy-notice and marketing-consent boxes only if the person really agreed.', find: 'NEW LEAD' },
      { t: 'The call went well', d: 'Open the deal and press CALL WENT WELL: MAKE CLIENT LOGIN →. The client gets a login before the proposal, and will read and sign in their portal. The password is shown once: give it by phone or video call.', find: 'CALL WENT WELL' },
      { t: 'Qualify in INTAKE', d: 'The INTAKE tab holds leads waiting for a first call. INTAKE → records the recommended package.', find: 'INTAKE' },
      { t: 'Move the stage', d: 'Drag a card to another column on the BOARD, or open the deal and use MOVE STAGE →. Both follow the same rules: Qualified needs the CGO and a recommended package, Closed Lost needs a reason, Closed Won comes from the signed contract. Value = setup + 12 × monthly.', find: 'BOARD' },
      { t: 'Write the proposal', d: 'NEW PROPOSAL → starts a proposal linked to the deal (continue in 03 PROPOSALS).', find: 'NEW PROPOSAL' },
      { t: 'GHL import / export', d: 'IMPORT FROM GHL CSV → loads opportunities from GoHighLevel; PREVIEW first, then IMPORT. EXPORT CSV → asks for a purpose, which is logged.', find: 'IMPORT FROM GHL' },
      { t: 'Client from a Growth Partner', d: 'NEW CLIENT (GROWTH PARTNER) → lists the clients partners sent from their portal. Press CREATE → and the form is already filled in, or type the partner number. The partner is credited automatically.', find: 'NEW CLIENT (GROWTH PARTNER)' },
      { t: 'Partner referrals', d: 'PARTNER REFERRALS lists leads that came from growth partners so attribution and commission stay correct.', find: 'PARTNER REFERRALS' },
      { t: 'Client referral code', d: 'Ask every new client who sent them. If it was an existing client, type the number of that client code in NEW LEAD (101 for CL-0101). The existing client gets 5% of the first setup deposit in Service Discount Tokens (SDT).', find: 'NEW LEAD' },
    ],
    rules: ['Every export is logged with its purpose.', 'Only market to people who consented.', NO_SECRETS],
  },
  'cgo.proposals': {
    purpose: 'Build priced proposals from the package catalog, get them scope-reviewed, send them and record the answer.',
    who: 'Sales and account managers write proposals; the CGO manages PACKAGES; division leads and the CTO do scope review.',
    steps: [
      { t: 'Open or create', d: 'PROPOSALS lists every proposal with its status. Open one from the list, or start one from a deal in 02 PIPELINE.', find: 'PROPOSALS' },
      { t: 'Add packages and lines', d: 'ADD PACKAGE → adds a catalog package (P01…) or a CUSTOM one with its own name, prices and list of what is included (EDIT → on its line changes it); ADD EXTRA LINE → adds custom work. A price change needs a reason, which is logged.', find: 'ADD PACKAGE' },
      { t: 'How the client pays', d: 'EDIT → has HOW THE CLIENT PAYS. Normal: 50% setup deposit, then one invoice a month. Biweekly: two invoices a month, 15 days apart, each with half of the monthly fee. Biweekly with NO setup deposit: nothing is paid before work starts and the setup fee is split over the first invoices.', find: 'EDIT' },
      { t: 'The summary', d: 'Leave SUMMARY empty and the ERP writes it from the packages, with the marketing named. If your own text does not mention the marketing, the proposal shows a warning with ADD IT →.', find: 'SUMMARY' },
      { t: 'Scope review', d: 'SUBMIT FOR SCOPE REVIEW → sends it to delivery and, for technical work, the CTO. A big discount also needs approval (Pending Discount). In one-person mode the button is SUBMIT AND APPROVE → and the proposal is Ready at once.', find: 'SUBMIT' },
      { t: 'Send it to the client', d: 'When the status is Ready, SEND TO CLIENT → puts it in the client portal, tab 08 PROPOSAL & CONTRACT. In one-person mode the button is SEND TO CLIENT TO SIGN →: fill in the dates and the contract PDF goes with it, so the client reads and signs once. The ERP does not email the client: tell them it is there.', find: 'SEND TO CLIENT' },
      { t: 'The answer', d: 'The client answers in their portal and you get a task in MY QUEUE. If they answer by phone, press MARK ACCEPTED → or MARK DECLINED → (with the reason). Accepted proposals feed 04 CONTRACTS. Need changes? NEW VERSION → keeps the old one.', find: 'MARK ACCEPTED' },
      { t: 'Package catalog', d: 'The PACKAGES tab (CGO) maintains packages and their setup / monthly prices.', find: 'PACKAGES' },
    ],
    rules: ['Flow: Draft → Scope Review → (Pending Discount) → Ready → Sent → Accepted / Declined / Expired.', 'You cannot approve your own discount, unless you are in one-person mode.', 'Never promise scope that was not reviewed.'],
  },
  'cgo.contracts': {
    purpose: 'Turn an accepted proposal into a signed contract, track renewals and end contracts properly.',
    who: 'CGO and account managers; the CFO does the compliance review.',
    steps: [
      { t: 'Check the order form', d: 'EDIT ORDER FORM → sets term, billing frequency, payment terms, notice days and reporting cadence.', find: 'EDIT ORDER FORM' },
      { t: 'Compliance review', d: 'SEND FOR COMPLIANCE REVIEW → sends it to the CFO. A FINAL CHECK lists the dates, fees and notice days first and marks what does not match: the order form locks after this. In one-person mode the button is CHECK AND APPROVE CONTRACT → and the next step is the signature.', find: 'COMPLIANCE' },
      { t: 'Signature', d: 'SEND FOR SIGNATURE →, then the client signs inside the contract in their portal and the signed PDF is stored by itself. Check it, then press MARK SIGNED →. If they sign on paper, upload the signed file first (file kind "Contract").', find: 'MARK SIGNED' },
      { t: 'Hand over', d: 'A signed contract shows AWAITING ACTIVATION until finance and delivery activate it (COO 01 ONBOARDING).', find: 'AWAITING ACTIVATION' },
      { t: 'Watch renewals', d: 'RENEWALS 90 / 60 / 30 lists contracts nearing their end. CREATE RENEWAL DEAL → puts the renewal in the pipeline.', find: 'RENEWALS' },
      { t: 'End or cancel', d: 'END CONTRACT → (Completed / Churned / Replaced) or CANCEL CONTRACT → before signature. Both keep the record.', find: 'END CONTRACT' },
    ],
    rules: ['Flow: Draft → Compliance Review → Sent → Signed → Ended (or Cancelled).', 'A contract is not live until the signed copy is stored and you pressed MARK SIGNED.', NO_DELETE],
  },
  'cgo.partners': {
    purpose: 'Register and manage growth partners who refer clients, and print their statements.',
    who: 'The CGO and the partnership team. Commission payouts are handled by the CFO (04 COMMISSIONS).',
    steps: [
      { t: 'Register a partner', d: 'REGISTER PARTNER → records a Growth Partner, Co-Growth Partner (needs a sponsor) or Agency PTR. Growth Partners and Agency PTRs go straight under KAM TEAM\'s main account (KAM-PTR-000).', find: 'REGISTER PARTNER' },
      { t: 'See the tree', d: 'MAIN ACCOUNT TREE → shows every partner under KAM-PTR-000: L1, L2 and below. In a partner record, VIEW TREE → shows that partner\'s own downline. Click "N below" to open a branch.', find: 'MAIN ACCOUNT TREE' },
      { t: 'Verify, then activate', d: 'New partners are Pending. VERIFY → after checking their details, then ACTIVATE →.', find: 'VERIFY' },
      { t: 'Follow referrals', d: 'In a partner record, REFERRALS shows the deals they brought and which ones were won.', find: 'REFERRALS' },
      { t: 'Statement', d: 'PRINT STATEMENT → gives the partner a record of referrals and payouts.', find: 'PRINT STATEMENT' },
      { t: 'Pause a partner', d: 'DEACTIVATE → stops new referrals; REACTIVATE → brings them back.', find: 'DEACTIVATE' },
      { t: 'Term and plan', d: 'TERM · PLAN shows the tier (Basic, Standard, Unlimited), the expiry, the grace period and every change. ACTIVATE → starts Basic (3 months); each Qualified Client adds 3 months automatically when the client\'s deposit is recorded as paid.', find: 'TERM · PLAN' },
      { t: 'ID check', d: 'When a partner sends an ID from the Partner portal, open ID CHECK, VIEW → the file and APPROVE ID → or REJECT → with the reason. Payouts stay blocked until the ID is approved.', find: 'ID CHECK' },
      { t: 'Partner portal access', d: 'REQUEST PARTNER PORTAL ACCESS → sends an ACCESS_GRANT to the CTO, who creates the PARTNER login and links it.', find: 'REQUEST PARTNER PORTAL ACCESS' },
    ],
    rules: ['Flow: Pending → Verified → Active ⇄ Inactive.', 'Partner bank details are never stored in full.', 'Grace: Basic 7 days, Standard 30 days. After grace the partner is TERMINATED: no commission, Pending lines are forfeited, Co-Growth Partners roll up to the next active upline.', 'Unlimited (never expires) is for KAM staff only and only the CGO sets it.', 'KAM-PTR-000 is KAM TEAM\'s internal main account: always Active, no login, never earns, cannot be edited or picked as a referrer.'],
  },
  'cgo.kpi': kpi('Growth (CGO)'),

  // -------------------------------------------------------------- COO
  'coo.overview': overview('Delivery', 'blocked work, QA load and project health'),
  'coo.onboarding': {
    purpose: 'Take a signed contract to a running project: scope approval, owners, kickoff, client access and activation.',
    who: 'The COO and division managers; project managers complete the checklist.',
    steps: [
      { t: 'Scope reviews', d: 'SCOPE REVIEW (PROPOSALS) shows proposals waiting for delivery sign-off. APPROVE SCOPE → or REJECT → with a reason.', find: 'SCOPE REVIEW' },
      { t: 'Pick up the new client', d: 'IN ONBOARDING lists signed contracts. Open one to see its checklist and flags.', find: 'IN ONBOARDING' },
      { t: 'Set owners', d: 'EDIT OWNERS → names the division manager, project manager and the recurring service owner (required).', find: 'EDIT OWNERS' },
      { t: 'Kickoff and access', d: 'RECORD KICKOFF → logs the meeting. REQUEST CLIENT ACCESS → asks the CTO to register access to the client\'s systems.', find: 'RECORD KICKOFF' },
      { t: 'Workforce', d: 'Short on people? REQUEST WORKFORCE → sends the roles and hours to the CHRO.', find: 'REQUEST WORKFORCE' },
      { t: 'The fast way', d: 'INTAKE → START CLIENT → starts a signed client now and bills later. Give the pay-by date and the reason. The project, its first tasks and the client login are made at once; finish the checklist, workforce and kickoff while work runs.', find: 'INTAKE' },
      { t: 'The normal way', d: 'After the deposit is paid and finance has authorized it, ACTIVATE PROJECT →, finish the checklist, then START IMPLEMENTATION →.' },
    ],
    rules: ['Deposit first is the normal rule. START CLIENT is a written exception: the deposit is still billed and due by a date. A contract with no setup deposit starts without one.', 'Client logins go in the CTO vault, never in notes.'],
  },
  'coo.projects': {
    purpose: 'Run projects and their tasks day to day: assign, start, block, submit for QA and track health.',
    who: 'Project managers, producers (staff doing the work) and the COO.',
    steps: [
      { t: 'Your work first', d: 'MY TASKS and MY PROJECTS show only what is yours. OVERDUE ONLY is a quick filter.', find: 'MY TASKS' },
      { t: 'Create a task', d: 'In a project, NEW TASK → sets title, producer, milestone, priority and deadline. Tick "Client acceptance required" for deliverables the client must sign off.', find: 'NEW TASK' },
      { t: 'Add a milestone', d: 'A milestone is a task the client sees under MILESTONES in the portal. Open a task, EDIT →, tick Milestone, SAVE →; or tick it in NEW TASK →. The deadline is the target date the client sees.', find: 'MILESTONES' },
      { t: 'Add assets for the client', d: 'ADD ASSET FOR CLIENT → on a task, or ADD ASSET → on the MILESTONES tab: a link or a file of the finished work. The client sees it in 05 ASSETS and on the milestone once the work is verified.', find: 'ADD ASSET' },
      { t: 'Work the task', d: 'START → when you begin. BLOCK → with the dependency owner if you are stuck.', find: 'START' },
      { t: 'Submit for QA', d: 'SUBMIT FOR QA → sends it to a reviewer. You cannot review your own work.', find: 'SUBMIT FOR QA' },
      { t: 'Fix defects', d: 'If QA fails, fix the defects and MARK FIXED → so QA can verify.', find: 'MARK FIXED' },
      { t: 'Weekly health', d: 'WEEKLY HEALTH → records Green / Amber / Red with notes and the next action.', find: 'WEEKLY HEALTH' },
      { t: 'Hold or hand over', d: 'HOLD PROJECT → / RESUME PROJECT → pause work with a reason; HANDOVER → moves to 04 when delivery is done.', find: 'HOLD PROJECT' },
    ],
    rules: ['Task flow: Not Started → In Progress → For Review → Completed (or Blocked / On Hold / Cancelled).', 'Only QA can mark work Completed.', NO_SELF],
  },
  'coo.qa': {
    purpose: 'Independent quality checks on every deliverable before the client sees it.',
    who: 'QA reviewers and QA engineers; the COO assigns and decides exceptions.',
    steps: [
      { t: 'Your queue', d: 'QUEUE / ASSIGNED TO ME lists work waiting for review.', find: 'QUEUE' },
      { t: 'Assign a reviewer', d: 'ASSIGN REVIEWER → picks someone who did not produce the work.', find: 'ASSIGN REVIEWER' },
      { t: 'Review', d: 'RECORD REVIEW → fill each check with PASS / FAIL / N/A / HOLD / RETEST, then SAVE REVIEW →.', find: 'RECORD REVIEW' },
      { t: 'Log defects', d: 'LOG DEFECT → records severity, expected vs actual and reproduction steps. The producer fixes it.', find: 'LOG DEFECT' },
      { t: 'Verify fixes', d: 'VERIFY → closes a fixed defect; REOPEN → if it still fails.', find: 'VERIFY' },
      { t: 'Approve or report', d: 'APPROVE → passes the deliverable. PRINT QA REPORT → for the record.', find: 'APPROVE' },
      { t: 'Exceptions', d: 'If a check cannot be met, REQUEST QA EXCEPTION →. Technical exceptions go to the CTO.', find: 'REQUEST QA EXCEPTION' },
    ],
    rules: ['The producer can never review their own work.', 'Security defects go to the CTO straight away.'],
  },
  'coo.acceptance': {
    purpose: 'Get the client\'s formal acceptance of deliverables and hand the finished project over.',
    who: 'Account managers and project managers.',
    steps: [
      { t: 'Send for client review', d: 'QA-approved deliverables that need acceptance appear in CLIENT REVIEWS. SEND TO CLIENT → puts them in the client portal.', find: 'SEND TO CLIENT' },
      { t: 'Watch the answer', d: 'The DECISION and CLIENT COMMENT columns show Accepted or Changes Requested from the portal.', find: 'CLIENT REVIEWS' },
      { t: 'Start the handover', d: 'START HANDOVER → when all deliverables are accepted.', find: 'START HANDOVER' },
      { t: 'Complete it', d: 'COMPLETE HANDOVER → needs documentation handed over, training delivered and a monitoring plan.', find: 'COMPLETE HANDOVER' },
    ],
    rules: ['Only the client can accept in the portal; staff cannot accept on the client\'s behalf.'],
  },
  'coo.timesheets': {
    purpose: 'Log hours each week, and approve your team\'s timesheets.',
    who: 'Everyone in delivery logs time; managers approve.',
    steps: [
      { t: 'Fill your week', d: 'MY WEEK: ADD LINE → per task, then enter hours per day. SAVE DRAFT → keeps it.', find: 'MY WEEK' },
      { t: 'Submit', d: 'SUBMIT WEEK → by the end of the week. MISSING shows days with no hours.', find: 'SUBMIT WEEK' },
      { t: 'Approve (managers)', d: 'APPROVALS lists submitted weeks. APPROVE → or RETURN → with a note.', find: 'APPROVALS' },
    ],
    rules: ['Approved hours feed billing, margin and payroll, so be accurate.', 'You cannot approve your own timesheet.'],
  },
  'coo.capacity': {
    purpose: 'See who is free and allocate people to projects for the coming weeks.',
    who: 'The COO and division managers.',
    steps: [
      { t: 'Read the heat map', d: 'HEAT MAP shows each person\'s allocated hours per week. Red is over capacity.', find: 'HEAT MAP' },
      { t: 'Allocate', d: 'SET ALLOCATION → person, project, hours per week, from week and number of weeks.', find: 'SET ALLOCATION' },
      { t: 'Ask for people', d: 'WORKFORCE REQUESTS shows what was sent to the CHRO and its status.', find: 'WORKFORCE REQUESTS' },
    ],
    rules: ['Approved leave reduces capacity automatically.'],
  },
  'coo.reports': {
    purpose: 'Prepare, check, approve and send the client reports on each client\'s schedule.',
    who: 'Report preparers, report QA, the account manager (approve) and the sender.',
    steps: [
      { t: 'See what is due', d: 'SCHEDULE lists each client\'s cadence and NEXT DUE. NEEDS ME shows reports waiting on you.', find: 'SCHEDULE' },
      { t: 'Draft', d: 'DRAFT REPORT → then ADD METRIC → for each KPI (current and prior, or N/A with the reason). EDIT SUMMARY → for the executive summary.', find: 'DRAFT REPORT' },
      { t: 'Report QA', d: 'SUBMIT FOR REPORT QA →; a different person checks it with REPORT QA →.', find: 'SUBMIT FOR REPORT QA' },
      { t: 'Approve and send', d: 'APPROVE THIS VERSION →, then PRINT / PDF → and RECORD SEND →. A failed delivery creates a retry task.', find: 'APPROVE THIS VERSION' },
      { t: 'Corrections', d: 'Found a mistake after sending? CORRECT (NEW VERSION) → with a revision note. The old version stays.', find: 'CORRECT' },
    ],
    rules: ['Never put numbers you cannot evidence in a report.', NO_SELF],
  },
  'coo.support': {
    purpose: 'Handle client tickets, complaints and change requests within the SLA.',
    who: 'Support staff, account managers and project managers.',
    steps: [
      { t: 'Your tickets', d: 'MINE / OPEN ONLY filters; the SLA column shows time left.', find: 'MINE' },
      { t: 'Log a ticket', d: 'NEW TICKET → for anything that came by email, phone or chat. Portal requests arrive by themselves.', find: 'NEW TICKET' },
      { t: 'Work it', d: 'ASSIGN →, REPLY TO CLIENT →, INTERNAL NOTE → (staff only), WAITING ON CLIENT → pauses the clock.', find: 'REPLY TO CLIENT' },
      { t: 'Resolve', d: 'RESOLVE → with a resolution the client can read. Tick "tested" and FCR where true.', find: 'RESOLVE' },
      { t: 'Route it', d: 'New scope → SEND TO SALES →. Possible security or data issue → SEND TO CTO NOW →.', find: 'SEND TO CTO' },
    ],
    rules: ['Security issues never wait in the support queue.', NO_SECRETS],
  },
  'coo.success': {
    purpose: 'Watch each client\'s health and act before they churn.',
    who: 'Account managers and the COO.',
    steps: [
      { t: 'Account health', d: 'ACCOUNT HEALTH combines on-time delivery, defects, tickets, CSAT and overdue invoices.', find: 'ACCOUNT HEALTH' },
      { t: 'Raise a concern', d: 'RAISE CONCERN → names a corrective-action owner and a due date.', find: 'RAISE CONCERN' },
      { t: 'Renewals', d: 'RENEWALS (90 DAYS): RENEWAL REVIEW → records a recommendation for sales.', find: 'RENEWALS' },
      { t: 'Offboarding', d: 'OFFBOARDING tracks clients that are leaving so access and assets are returned.', find: 'OFFBOARDING' },
    ],
    rules: ['Overdue invoices are shown for context; collections stay with the CFO.'],
  },
  'coo.continuity': {
    purpose: 'Tell clients about incidents that affect them, and check staff are safe during disruptions.',
    who: 'The COO and account managers (notices); every staff member (check-ins).',
    steps: [
      { t: 'Client notices', d: 'CLIENT NOTICES lists incidents that need a client message. SEND NOTICE →, then RECORD UPDATE → for each follow-up.', find: 'CLIENT NOTICES' },
      { t: 'Staff check-in', d: 'START CHECK-IN → during a typhoon, outage or other event. Staff answer with ANSWER NOW →.', find: 'START CHECK-IN' },
      { t: 'Close', d: 'CLOSE CHECK-IN → when everyone is accounted for.', find: 'CLOSE CHECK-IN' },
      { t: 'Playbook', d: 'SCENARIO PLAYBOOK holds the steps for each scenario.', find: 'SCENARIO PLAYBOOK' },
    ],
    rules: ['Notices about security incidents are coordinated with the CTO.'],
  },
  'coo.kpi': kpi('Delivery (COO)'),

  // -------------------------------------------------------------- CFO
  'cfo.overview': overview('Finance', 'cash, receivables, payables and approvals'),
  'cfo.approvals': {
    purpose: 'One place for everything finance must decide: activations, discounts, payroll, expenses and compliance reviews.',
    who: 'The CFO (decides); finance staff (prepare and recommend).',
    steps: [
      { t: 'Open items', d: 'OPEN lists requests waiting for a decision, oldest first.', find: 'OPEN' },
      { t: 'Recommend (optional)', d: 'Finance staff may use RECORD RECOMMENDATION → so the CFO sees their view. The CFO can decide without it.', find: 'RECORD RECOMMENDATION' },
      { t: 'Decide', d: 'APPROVE →, REJECT → or PUT ON HOLD →, with a note.', find: 'APPROVE' },
      { t: 'Activation', d: 'For a new contract, check READINESS, then AUTHORIZE ACTIVATION → so delivery can start.', find: 'AUTHORIZE ACTIVATION' },
    ],
    rules: [NO_SELF, 'Every decision is in the audit log.'],
  },
  'cfo.billing': {
    purpose: 'Create, approve and send invoices: deposits, balances, monthly runs, milestones and change orders.',
    who: 'Finance staff draft; the CFO approves.',
    steps: [
      { t: 'What to bill', d: 'TO BILL shows signed contracts and finished milestones without an invoice. DRAFT DEPOSIT → / DRAFT BALANCE → create setup invoices.', find: 'TO BILL' },
      { t: 'Monthly run', d: 'This month\'s monthly invoices are drafted automatically when the person who creates invoices opens the ERP. MONTHLY RUN shows them; GENERATE MONTHLY DRAFTS → is for a missed month. A biweekly client gets two drafts a month, each on its own day.', find: 'MONTHLY RUN' },
      { t: 'Check the lines', d: 'Open a draft: ADD LINE → or REMOVE →, EDIT DATES →. Totals are computed on the server.', find: 'ADD LINE' },
      { t: 'Approve and send', d: 'APPROVE → (not by the person who drafted it), PRINT INVOICE →, then MARK SENT →.', find: 'APPROVE' },
      { t: 'Payments', d: 'RECORD PAYMENT → when money arrives; partial payments are fine.', find: 'RECORD PAYMENT' },
      { t: 'Mistakes', d: 'VOID → a wrong invoice and issue a new one. Invoices are never deleted.', find: 'VOID' },
    ],
    rules: ['Flow: Draft → Approved → Sent → Partially Paid → Paid (or Void).', NO_SELF, 'Money math is done in SQL/PHP, never in the browser.'],
  },
  'cfo.payments': {
    purpose: 'Collect what clients owe: reminders, promises to pay, escalations and reconciliation.',
    who: 'Finance staff and the CFO; account managers are copied on escalations.',
    steps: [
      { t: 'Collections list', d: 'COLLECTIONS shows open invoices by days late.', find: 'COLLECTIONS' },
      { t: 'Remind', d: 'REMIND → records what was sent and any promise-to-pay date.', find: 'REMIND' },
      { t: 'Escalate', d: 'ESCALATE → when reminders fail; the account manager is told.', find: 'ESCALATE' },
      { t: 'Reconcile', d: 'RECORD RECONCILIATION → after checking the bank: what matched and what remains.', find: 'RECORD RECONCILIATION' },
      { t: 'Ended contracts', d: 'ENDED CONTRACTS checks nothing is left unbilled or unpaid after a client leaves.', find: 'ENDED CONTRACTS' },
      { t: 'Payment QR', d: 'PAYMENT QR holds the QR codes or payment links clients see when they press PAY → in the portal. The CFO or Finance Manager sets them up: scan your bank QR with a phone QR reader and paste the text, or paste a payment link.', find: 'PAYMENT QR' },
      { t: 'Client says paid', d: 'When a client presses I\'VE PAID →, a COLLECTION task reaches the Collection Officer\'s MY QUEUE. The payment also shows on the invoice in 02 BILLING. Check the bank, then RECORD PAYMENT →: date, amount, method and reference are already filled in. The task closes itself.' },
      { t: 'Client uses tokens', d: 'When a client presses USE MY TOKENS →, the same queue gets a CLIENT USES SDT task. Open the invoice, RECORD PAYMENT: method SDT and the amount are filled in. Money received is a separate payment.' },
      { t: 'Partner plans', d: 'PARTNER PLANS lists Growth Partner Standard payments (US$100). Check the bank, then VERIFY → (the term is extended at once) or REJECT → with the reason.', find: 'PARTNER PLANS' },
    ],
    rules: ['Never store card numbers or full bank account numbers.', 'A QR code or a client notice never marks an invoice paid: only RECORD PAYMENT after checking the bank does.'],
  },
  'cfo.commissions': {
    purpose: 'Work out, approve and pay partner and staff commissions, including SDT payouts.',
    who: 'Finance staff prepare; the CFO approves.',
    steps: [
      { t: 'Check eligibility', d: 'COMMISSIONS lists pending items. CHECK ELIGIBILITY → confirms the client has paid.', find: 'CHECK ELIGIBILITY' },
      { t: 'Approve', d: 'APPROVE → or REJECT → with a reason.', find: 'APPROVE' },
      { t: 'Pay', d: 'MARK PAID (CASH) → or ISSUE AS SDT →. A Client Referral line is always SDT: Service Discount Tokens for the client whose code was used.', find: 'MARK PAID' },
      { t: 'Statements', d: 'PARTNER STATEMENTS → PRINT → gives the partner their record.', find: 'PARTNER STATEMENT' },
      { t: 'Partner payouts', d: 'PAYOUTS lists partner withdrawal requests. PAY → with the fees, tax withheld and the payment reference (net is worked out for you), or REJECT →. After the Wednesday cutoff, pay the batch, then RE-OPEN PAYOUTS →.', find: 'PAYOUTS' },
    ],
    rules: ['Flow: Pending → Eligible → Approved → Paid (or Rejected).', 'Commission is only earned on money received.', 'Partners with a portal login are paid only through their payout request (US$100 minimum).', 'A terminated partner earns nothing.'],
  },
  'cfo.expenses': {
    purpose: 'Record expenses, prepare payroll totals and final pay, and schedule payables.',
    who: 'Finance staff record and prepare; the CFO authorizes payroll and approves.',
    steps: [
      { t: 'Record an expense', d: 'RECORD EXPENSE → with category, vendor, business purpose and the receipt. The date sets the period. IMPORT CSV → for many.', find: 'RECORD EXPENSE' },
      { t: 'Approve and schedule', d: 'APPROVE →, then SCHEDULE → a pay date. PAYABLES CALENDAR shows what is due.', find: 'PAYABLES CALENDAR' },
      { t: 'Payroll', d: 'PAYROLL: PREPARE PAYROLL TOTALS → from HR\'s inputs; the CFO AUTHORIZE →s; then MARK PAID →.', find: 'PREPARE PAYROLL' },
      { t: 'Final pay', d: 'FINAL PAY lists leavers. PREPARE FINAL PAY → when HR sends the separation.', find: 'FINAL PAY' },
    ],
    rules: ['Mark delivery costs correctly: they count in gross margin.', NO_SELF],
  },
  'cfo.cash': {
    purpose: 'Bank balances, budgets, margins, hourly cost rates and the period lock.',
    who: 'The CFO and senior finance staff.',
    steps: [
      { t: 'Bank balances', d: 'BANK BALANCES: RECORD BALANCE → per account (name + last 4 digits only).', find: 'BANK BALANCES' },
      { t: 'Budget vs actual', d: 'SET A CATEGORY BUDGET →, then watch VARIANCE.', find: 'BUDGET VS ACTUAL' },
      { t: 'Margins', d: 'MARGIN shows revenue minus delivery cost by client and package.', find: 'MARGIN' },
      { t: 'Cost rates', d: 'HOURLY COST RATES: ADD RATE → with an effective date. Used for margin.', find: 'HOURLY COST' },
      { t: 'Lock the period', d: 'PERIOD LOCK stops changes to a closed month.', find: 'PERIOD LOCK' },
    ],
    rules: ['Never store full bank account numbers: name and last 4 digits only.'],
  },
  'cfo.kpi': kpi('Finance (CFO)'),

  // -------------------------------------------------------------- CHRO
  'chro.overview': overview('People', 'attendance, open roles, probation and HR cases', null),
  'chro.me': {
    purpose: 'Your own HR page: clock in and out, request leave, see documents and raise concerns.',
    who: 'Every employee.',
    steps: [
      { t: 'Your queue', d: 'MY QUEUE lists HR tasks waiting for you (acknowledgments, surveys, leave to decide).', find: 'MY QUEUE' },
      { t: 'Clock in', d: 'CLOCK IN → when you start, CLOCK OUT → when you finish. TODAY shows your status.', find: 'CLOCK IN' },
      { t: 'Request leave', d: 'REQUEST LEAVE → with type and dates. Your balance shows what is LEFT.', find: 'REQUEST LEAVE' },
      { t: 'Read and acknowledge', d: 'READ & ACKNOWLEDGE → for new policies and documents.', find: 'READ' },
      { t: 'Certificate of employment', d: 'REQUEST COE → with the purpose (for example a bank loan).', find: 'REQUEST COE' },
      { t: 'Raise a concern', d: 'REPORT A CONCERN → goes to HR. SEND ANONYMOUSLY → if you prefer.', find: 'REPORT A CONCERN' },
    ],
    rules: ['Your private data is encrypted; only HR can see it.', 'Retaliation for raising a concern is itself a case.'],
  },
  'chro.employees': {
    purpose: 'The employee directory and each person\'s record: position, pay, status and private data.',
    who: 'HR staff and the CHRO.',
    steps: [
      { t: 'Find someone', d: 'DIRECTORY, ORG CHART and ALERTS (probation ≤ 30 days, key role with no successor).', find: 'DIRECTORY' },
      { t: 'Add an employee', d: 'ADD EMPLOYEE → creates the employee record. The ERP login itself is created by the CTO (01 USERS & ACCESS).', find: 'ADD EMPLOYEE' },
      { t: 'Change pay', d: 'CHANGE PAY → with the reason (logged).', find: 'CHANGE PAY' },
      { t: 'Private data', d: 'UPDATE PRIVATE DATA → ENCRYPT & SAVE →. REVEAL FOR 60 SECONDS → shows it briefly and logs who looked.', find: 'UPDATE PRIVATE' },
      { t: 'Status changes', d: 'REGULARIZE →, MARK ON LEAVE →, START ONBOARDING →, START SEPARATION →.', find: 'REGULARIZE' },
      { t: 'Extra positions', d: 'Open a person, then the POSITIONS tab → ADD POSITION → to let one person cover another position too (small team, or cover during leave; set UNTIL for temporary cover). The CTO approves it; then that position\'s tabs and MY QUEUE tasks appear for them. REMOVE → takes it away the same way.', find: 'POSITIONS' },
    ],
    rules: ['Never record religious or spiritual data.', 'Names and emails live only in the user account (FIX NAME / EMAIL →).', NO_DELETE],
  },
  'chro.attendance': {
    purpose: 'Daily attendance board and corrections.',
    who: 'HR staff; managers can view their team.',
    steps: [
      { t: 'Daily board', d: 'DAILY BOARD shows present, late, absent and on leave today.', find: 'DAILY BOARD' },
      { t: 'Fix gaps', d: 'TO FIX lists missing clock-outs and odd records. CORRECT → with a reason.', find: 'TO FIX' },
      { t: 'Record a day', d: 'RECORD A DAY → for someone who could not clock in.', find: 'RECORD A DAY' },
    ],
    rules: ['Every correction keeps the original and the reason.'],
  },
  'chro.leave': {
    purpose: 'Approve leave requests and keep balances right.',
    who: 'Managers and HR.',
    steps: [
      { t: 'Waiting requests', d: 'REQUESTS / WAITING lists leave to decide.', find: 'REQUESTS' },
      { t: 'Decide', d: 'APPROVE → or REJECT → (the person sees your reason).', find: 'APPROVE' },
      { t: 'Balances', d: 'BALANCES shows allowance, used and left per person.', find: 'BALANCES' },
      { t: 'Record for someone', d: 'RECORD LEAVE FOR SOMEONE → for sick or emergency leave reported by phone.', find: 'RECORD LEAVE' },
    ],
    rules: [NO_SELF],
  },
  'chro.hiring': {
    purpose: 'Open requisitions, move candidates through the pipeline and make offers.',
    who: 'HR (recruitment), hiring managers and the CHRO (approval).',
    steps: [
      { t: 'Requisition', d: 'NEW REQUISITION → creates a draft; the CHRO uses APPROVE & OPEN →.', find: 'NEW REQUISITION' },
      { t: 'Candidates', d: 'ADD CANDIDATE → and move them through PIPELINE: Applied → Screen → Skills Test → Interview → Offer.', find: 'ADD CANDIDATE' },
      { t: 'Offer', d: 'SEND OFFER → / RECORD OFFER SENT →, then RECORD OFFER ANSWER →.', find: 'SEND OFFER' },
      { t: 'Hire', d: 'CREATE EMPLOYEE → turns the hired candidate into an employee record.', find: 'CREATE EMPLOYEE' },
      { t: 'Retention', d: 'RETENTION DUE lists candidate data the DPO must dispose of.', find: 'RETENTION' },
    ],
    rules: ['Reject only for qualifications or conduct, and say which.', 'Candidate data is kept only for the retention period.'],
  },
  'chro.onboarding': {
    purpose: 'New-hire checklists, signed documents, IT acknowledgment and training certificates.',
    who: 'HR and the new hire\'s manager.',
    steps: [
      { t: 'Board', d: 'BOARD lists everyone onboarding and how far along they are.', find: 'BOARD' },
      { t: 'Checklist', d: 'CHECKLIST: MARK DONE → each item as it is finished.', find: 'CHECKLIST' },
      { t: 'Documents', d: 'SIGNED DOCUMENTS and IT ACCESS confirm contract, NDA and IT acknowledgment are on file.', find: 'SIGNED DOCUMENTS' },
      { t: 'Training', d: 'TRAINING CERTIFICATES tracks certificates and their expiry.', find: 'TRAINING' },
    ],
    rules: ['No system access before the IT acknowledgment is signed.'],
  },
  'chro.workforce': {
    purpose: 'Answer delivery\'s requests for people: propose staff or recruit.',
    who: 'HR proposes; the CHRO approves.',
    steps: [
      { t: 'Requests', d: 'REQUESTS lists what the COO asked for.', find: 'REQUESTS' },
      { t: 'Check availability', d: 'AVAILABILITY // 4 WEEKS shows free hours per person.', find: 'AVAILABILITY' },
      { t: 'Propose', d: 'Tick people and PROPOSE TICKED →; the CHRO uses APPROVE TICKED →.', find: 'PROPOSE TICKED' },
      { t: 'Recruit', d: 'Nobody free? RECRUIT → / DRAFT REQUISITION → opens hiring.', find: 'RECRUIT' },
    ],
    rules: ['The COO sees the reason you give.'],
  },
  'chro.performance': {
    purpose: 'Performance reviews, improvement plans (PIPs) and surveys.',
    who: 'Managers and HR.',
    steps: [
      { t: 'New review', d: 'NEW REVIEW → CREATE DRAFT →, then SCORE & WRITE → with examples.', find: 'NEW REVIEW' },
      { t: 'Share', d: 'SUBMIT TO EMPLOYEE → so they can read and acknowledge it.', find: 'SUBMIT TO EMPLOYEE' },
      { t: 'Improvement plan', d: 'START A PIP → states the standard, the gap (facts) and measurable objectives. CLOSE PIP → with the outcome.', find: 'START A PIP' },
    ],
    rules: ['Stick to facts and examples.'],
  },
  'chro.cases': {
    purpose: 'Handle complaints and discipline fairly: investigation, notice, response, hearing and decision.',
    who: 'HR and the CHRO.',
    steps: [
      { t: 'Open a case', d: 'OPEN A CASE → with the employee, type and incident date.', find: 'OPEN A CASE' },
      { t: 'Investigate', d: 'START INVESTIGATION → and add evidence in FILES.', find: 'START INVESTIGATION' },
      { t: 'Notice', d: 'RECORD FIRST NOTICE SERVED → (response due at least 5 days later), then RECORD RESPONSE →.', find: 'RECORD FIRST NOTICE' },
      { t: 'Hearing and decision', d: 'SCHEDULE HEARING → if needed, then RECORD DECISION → and CLOSE CASE →.', find: 'RECORD DECISION' },
    ],
    rules: ['Flow: Open → Investigating → Notice Served → Response Received → Hearing → Decided → Closed.', 'Retaliation concerns are taken seriously: RETALIATION CONCERN →.'],
  },
  'chro.separation': {
    purpose: 'Manage leavers: checklist, exit interview, access removal, final pay and COE.',
    who: 'HR and the CHRO.',
    steps: [
      { t: 'Start', d: 'START SEPARATION → with the reason and last working day.', find: 'START SEPARATION' },
      { t: 'Checklist', d: 'CHECKLIST → covers access revoke (CTO), final pay (CFO) and returned assets.', find: 'CHECKLIST' },
      { t: 'Exit interview', d: 'EXIT INTERVIEW → (or note that the person declined).', find: 'EXIT INTERVIEW' },
      { t: 'COE requests', d: 'COE REQUESTS: UPLOAD COE → then MARK ISSUED →.', find: 'COE REQUESTS' },
      { t: 'Complete', d: 'COMPLETE → when every item is done.', find: 'COMPLETE' },
    ],
    rules: ['Access is removed on the last day, not later.'],
  },
  'chro.payroll': {
    purpose: 'Check attendance, leave and overtime for the period and send payroll inputs to finance.',
    who: 'HR staff.',
    steps: [
      { t: 'Review', d: 'Check each person\'s present, absent, late, leave and overtime. TO FIX lists problems.', find: 'TO FIX' },
      { t: 'Send', d: 'SEND TO PAYROLL → hands the inputs to the CFO.', find: 'SEND TO PAYROLL' },
    ],
    rules: ['Fix attendance before sending; finance does not change HR inputs.'],
  },
  'chro.plan': {
    purpose: 'Planned headcount per division, used for the people KPIs.',
    who: 'The CHRO.',
    steps: [{ t: 'Set the plan', d: 'Enter planned headcount per division and SAVE PLAN →.', find: 'SAVE PLAN' }],
    rules: ['Actual headcount comes from employee records.'],
  },
  'chro.kpi': kpi('People (CHRO)'),

  // -------------------------------------------------------------- CTO
  'cto.overview': overview('Systems & Security', 'incidents, vulnerabilities, controls and access', null),
  'cto.users': {
    purpose: 'Create and manage ERP logins, roles and permissions.',
    who: 'The CTO and IT.',
    steps: [
      { t: 'Users', d: 'USERS lists every login with role, MFA and last login. Filters show NO MFA and LOCKED.', find: 'USERS' },
      { t: 'Create', d: 'CREATE USER → (record how identity was confirmed). The person sets their own password and MFA.', find: 'CREATE USER' },
      { t: 'Role and permissions', d: 'CHANGE ROLE → or PERMISSIONS → SAVE PERMISSIONS →. SOD CONFLICT flags risky combinations.', find: 'PERMISSIONS' },
      { t: 'Your own access (CTO only)', d: 'Open your own name, press EDIT MY ACCESS →, tick or untick, give a reason, then SAVE PERMISSIONS →. Your role, status, password and MFA still need another admin. IT staff cannot edit their own access.' },
      { t: 'Help a user', d: 'UNLOCK →, RESET PASSWORD →, RESET MFA → (needs YOUR authenticator code).', find: 'RESET' },
      { t: 'Joiners / movers / leavers', d: 'JOINERS / MOVERS / LEAVERS shows HR events that need access changes.', find: 'JOINERS' },
      { t: 'Additional positions', d: 'HR\'s ADD POSITION / REMOVE POSITION requests arrive as access tasks. Open one, then APPROVE POSITION → or REJECT → with a note. Pairs that let someone check their own work are refused unless an approved policy exception is on file. Positions with an end date switch off by themselves.' },
      { t: 'Client portal logins', d: 'A PORTAL ACCESS request arrives in JOINERS / MOVERS / LEAVERS. Open it and press CREATE + LINK LOGIN →: the login is made from the contact record and linked in one step. Give the temporary password by phone, never in chat.' },
      { t: 'Growth Partner applications', d: 'Partners apply online with their government ID. Each application arrives in JOINERS / MOVERS / LEAVERS as PARTNER APPLICATION. Open it, press VIEW ID →, check the name and photo, then APPROVE → (unlocks the login, verifies the partner, approves the ID, starts the 3-month Basic term) or REJECT → with a reason the applicant sees at sign-in. The CTO and IT staff can decide.' },
      { t: 'Stop access', d: 'SUSPEND →, DISABLE →, LOG OUT EVERYWHERE →.', find: 'SUSPEND' },
    ],
    rules: ['Least privilege: give only what the role needs.', NO_DELETE, NO_SELF, 'A partner\'s ID is Restricted: view it in the ERP only; never download or forward it.'],
  },
  'cto.access': {
    purpose: 'Register of who can access which system, and the quarterly access review.',
    who: 'The CTO; department heads sign off reviews.',
    steps: [
      { t: 'Register', d: 'REGISTER lists access by system, holder, level and expiry. EXPIRING ≤ 14 D and HOLDER LEFT need action.', find: 'REGISTER' },
      { t: 'Grant', d: 'GRANT ACCESS → with level and reason. Extra access needs an expiry.', find: 'GRANT ACCESS' },
      { t: 'Revoke', d: 'REVOKE → when it is no longer needed.', find: 'REVOKE' },
      { t: 'Quarterly review', d: 'START QUARTERLY REVIEW →; each department head uses CONFIRM & SIGN →.', find: 'QUARTERLY REVIEW' },
    ],
    rules: [NO_SECRETS],
  },
  'cto.systems': {
    purpose: 'Every software, AI tool and platform KAM uses: owner, cost, data allowed, backups and disaster recovery.',
    who: 'The CTO; anyone can request a new tool.',
    steps: [
      { t: 'Request a tool', d: 'REQUEST NEW TOOL → with purpose, data it would hold and cost.', find: 'REQUEST NEW TOOL' },
      { t: 'Approved list', d: 'APPROVED SOFTWARE & AI shows what you may use and with which data class.', find: 'APPROVED SOFTWARE' },
      { t: 'Service accounts', d: 'SERVICE ACCOUNTS & KEYS: SAVE SECRET → and ROTATE SECRET → go into the vault.', find: 'SERVICE ACCOUNTS' },
      { t: 'Disaster recovery', d: 'CRITICAL SYSTEMS (DR) lists RTO, RPO and restore steps. DECLARE DISASTER → starts the plan.', find: 'CRITICAL SYSTEMS' },
    ],
    rules: ['Only use approved tools for client data.', 'Never paste real client data into unapproved AI tools.'],
  },
  'cto.ghl': {
    purpose: 'KAM\'s GoHighLevel agency account and every client sub-account.',
    who: 'The CTO and the GHL team.',
    steps: [
      { t: 'Sub-accounts', d: 'CLIENT SUB-ACCOUNTS: ADD SUB-ACCOUNT → with location ID, plan and snapshot.', find: 'ADD SUB-ACCOUNT' },
      { t: 'Access', d: 'GRANT ACCESS → per holder with an expiry.', find: 'GRANT ACCESS' },
      { t: 'Exports', d: 'LOG EXPORT → every time data leaves GHL.', find: 'LOG EXPORT' },
    ],
    rules: [NO_SECRETS],
  },
  'cto.assets': {
    purpose: 'Company devices and client assets (domains, hosting, accounts) with their renewals.',
    who: 'The CTO and IT.',
    steps: [
      { t: 'Devices', d: 'COMPANY DEVICES: ADD DEVICE →, ISSUE TO →, and check encryption / screen lock / updates / antivirus.', find: 'COMPANY DEVICES' },
      { t: 'Lost device', d: 'REPORT LOST → at once, then WIPE →.', find: 'REPORT LOST' },
      { t: 'Client assets', d: 'CLIENT ASSETS: ADD CLIENT ASSET →. RENEWS ≤ 30 D warns before expiry.', find: 'CLIENT ASSETS' },
      { t: 'Logins', d: 'Usernames only here. SAVE SECRET → puts the password in the vault; REVEAL LOGIN → is logged.', find: 'SAVE SECRET' },
    ],
    rules: [NO_SECRETS, 'When a contract ends, the CLIENT OFFBOARDING WIPE list must be completed.'],
  },
  'cto.incidents': {
    purpose: 'Run security and service incidents from report to post-incident review, including personal-data breaches.',
    who: 'The CTO (incident owner) and the DPO.',
    steps: [
      { t: 'Intake', d: 'INTAKE (SECURITY TASKS) collects reports from REPORT SECURITY INCIDENT → in every system.', find: 'INTAKE' },
      { t: 'Open or answer', d: 'OPEN INCIDENT → with severity, or NOT AN INCIDENT → with a short reply to the reporter (they see it in their SECURITY REPORTS tab). SEVERITY TIMERS show start, contain and update deadlines.', find: 'OPEN INCIDENT' },
      { t: 'Timeline', d: 'ADD TIMELINE UPDATE → for everything done; keep evidence.', find: 'ADD TIMELINE' },
      { t: 'Tell people', d: 'SEND TO CEO →, SEND TO ACCOUNT MANAGER →, CLIENT NOTICE →.', find: 'SEND TO CEO' },
      { t: 'Personal data', d: 'If personal data is involved, RECORD NPC DECISION → within 72 hours.', find: 'RECORD NPC' },
      { t: 'Close', d: 'POST-INCIDENT REVIEW → with root cause and actions.', find: 'POST-INCIDENT' },
    ],
    rules: ['Flow: Open → Investigating → Contained → Resolved → Closed.', 'Pick up every report within 1 hour: the reporter\'s department sees when it is late.', 'Do not delete or hide evidence.'],
  },
  'cto.controls': {
    purpose: 'Vulnerabilities, security controls, and the maintenance and test calendar.',
    who: 'The CTO and IT.',
    steps: [
      { t: 'Vulnerabilities', d: 'ADD VULNERABILITY → with severity and a fix-by date. NOT YET FIXED is your to-do list.', find: 'ADD VULNERABILITY' },
      { t: 'Controls', d: 'CONTROLS lists each control, its owner and last result.', find: 'CONTROLS' },
      { t: 'Maintenance', d: 'LOG MAINTENANCE / TEST → for patches, backup checks, restore tests and drills.', find: 'LOG MAINTENANCE' },
    ],
    rules: ['Critical vulnerabilities are a KPI: fix them by the date.'],
  },
  'cto.privacy': {
    purpose: 'Data-privacy work for the DPO: data subject requests, retention, impact assessments and breach records.',
    who: 'The DPO and the CTO.',
    steps: [
      { t: 'Requests', d: 'LOG DATA SUBJECT REQUEST → (access, correct, delete, object) and answer by the due date.', find: 'LOG DATA SUBJECT' },
      { t: 'Retention', d: 'RETENTION & DISPOSAL: PROPOSE DISPOSAL → anonymizes data past its keep-for period; another person approves.', find: 'RETENTION' },
      { t: 'Assessments', d: 'PRIVACY IMPACT ASSESSMENTS per project.', find: 'PRIVACY IMPACT' },
    ],
    rules: [NO_SELF, 'Disposal anonymizes; records are not hard-deleted.'],
  },
  'cto.exceptions': {
    purpose: 'Ask for, and decide, time-limited exceptions to a security policy.',
    who: 'Anyone can request; the CTO decides.',
    steps: [
      { t: 'Request', d: 'REQUEST EXCEPTION → says what, why, the risk and the end date.', find: 'REQUEST EXCEPTION' },
      { t: 'Decide', d: 'APPROVE → or REJECT → with a decision note.', find: 'APPROVE' },
      { t: 'Review', d: 'QUARTERLY REVIEW (APPROVED) re-checks live exceptions.', find: 'QUARTERLY' },
    ],
    rules: ['Every exception has an end date.'],
  },
  'cto.scope': {
    purpose: 'Technical scope reviews of proposals and QA exceptions sent to the CTO.',
    who: 'The CTO.',
    steps: [
      { t: 'Open requests', d: 'OPEN lists proposals and QA exceptions waiting for you.', find: 'OPEN' },
      { t: 'Decide', d: 'APPROVE → or REJECT → with a note; the requester is told.', find: 'APPROVE' },
    ],
    rules: [NO_SELF],
  },
  'cto.logs': {
    purpose: 'See who did what, and when, in every system. Read-only.',
    who: 'The CTO and IT staff with access to logs.',
    steps: [
      { t: 'Look at the checks first', d: 'CHECKS counts things worth a look, such as many failed sign-ins. Red and orange need attention. Click one to see its entries.', find: 'CHECKS' },
      { t: 'Find an entry', d: 'In LOG, type a name, username or record in the search box. Use the filters for the dates, the system or the kind of action.', find: 'LOG' },
      { t: 'Open one entry', d: 'Click a row to see who did it, from where, and what changed.' },
      { t: 'Someone cannot sign in?', d: 'Search their username and look for LOGIN_FAIL. Then help them in USERS & ACCESS.' },
    ],
    rules: ['Nobody can change or delete a log entry here.', 'Passwords and secrets are never written in the log.'],
  },
  'cto.kpi': kpi('Systems (CTO)'),

  // -------------------------------------------------------------- PORTAL (clients)
  'portal.overview': {
    purpose: 'Your start page: what needs you, and the latest news from KAM.',
    who: 'You, the client.',
    steps: [
      { t: 'Start at the top', d: 'NEEDS ATTENTION lists what waits for you. URGENT is late or almost due. IMPORTANT means our work waits for you. WHEN YOU CAN has no hurry.', find: 'NEEDS ATTENTION' },
      { t: 'Do it', d: 'Press the button on a line to open the right page. When it is done, the line goes away by itself.' },
      { t: 'Click the coloured boxes', d: 'Each box opens its page: what needs you, your projects, your balance and your account manager.', find: 'YOUR PROJECTS' },
      { t: 'Read the news', d: 'LATEST NEWS shows new files, reports, replies and payments. Press OPEN to see one. The bell at the top shows the same news on every page.', find: 'LATEST NEWS' },
    ],
    rules: ['You only see your own company here.'],
  },
  'portal.projects': {
    purpose: 'See how far your projects are.',
    who: 'You, the client.',
    steps: [
      { t: 'See your projects', d: 'Each line is one project: its status, how many items are done or still open, and its project manager.' },
      { t: 'Open a project', d: 'Click a project. You see its milestones, what we are working on now, and the finished work with its links and files.' },
      { t: 'Need a change?', d: 'Open REVIEWS and press SEND A REQUEST →. For a question or a problem, use HEALTH CENTER.' },
    ],
    rules: ['You only see your own company\'s projects.'],
  },
  'portal.reviews': {
    purpose: 'Check the work we deliver and tell us if it is right.',
    who: 'You, the client (the person who may decide).',
    steps: [
      { t: 'Open the work', d: 'WAITING FOR YOUR DECISION lists the work that is ready for you. Click a line to open it.', find: 'WAITING FOR YOUR DECISION' },
      { t: 'Decide', d: 'Press ACCEPT → if it is right. Press REQUEST CHANGES → if not, and say what to change. You can add pictures, for example a screenshot.', find: 'ACCEPT' },
      { t: 'Follow the work in progress', d: 'WORK IN PROGRESS shows what the team is doing now, with the latest report and the product so far. It may still change.', find: 'WORK IN PROGRESS' },
      { t: 'Ask for something else', d: 'Press SEND A REQUEST → for a change or an addition. Your requests are listed under REQUESTS YOU SENT. New work needs a written change order first.', find: 'SEND A REQUEST' },
    ],
    rules: ['Your decision is saved with the date and the version.'],
  },
  'portal.reports': {
    purpose: 'Read what we did and what it brought you.',
    who: 'You, the client.',
    steps: [
      { t: 'Read a report', d: 'The REPORTS tab has the reports we send you. Click one to open it.', find: 'REPORTS' },
      { t: 'Print or save it', d: 'In an open report, press PRINT →. Choose "Save as PDF" to keep a copy.', find: 'PRINT' },
      { t: 'See the daily work', d: 'The WORK REPORTS tab shows what the team did on each piece of work, newest first.', find: 'WORK REPORTS' },
    ],
    rules: [],
  },
  'portal.invoices': {
    purpose: 'Your invoices, what is paid, the balance, and how to pay.',
    who: 'You, the client (billing contact).',
    steps: [
      { t: 'Check your balance', d: 'OUTSTANDING BALANCE is what is still open. Each row shows the total, what is paid and the balance.', find: 'OUTSTANDING BALANCE' },
      { t: 'Pay', d: 'Press PAY → on an open invoice. Scan the QR code with your banking or e-wallet app (or open the payment link) and use the invoice number as the payment reference.', find: 'PAY →' },
      { t: 'Use your tokens', d: 'SERVICE DISCOUNT TOKENS (SDT): 1 token = US$1 off. USE MY TOKENS → takes them off an invoice and shows what is left to pay. Use them first, then pay the rest.', find: 'SERVICE DISCOUNT TOKENS' },
      { t: 'Tell us you paid', d: 'Press I\'VE PAID → and enter the date, amount and the transaction ID from your receipt. Finance checks it and updates the invoice, usually within 1 business day.' },
    ],
    rules: ['KAM never asks for card numbers or passwords in the portal.', 'The invoice shows Paid only after Finance confirms the money arrived.'],
  },
  'portal.assets': {
    purpose: 'All your files and links, and the accounts KAM takes care of for you.',
    who: 'You, the client.',
    steps: [
      { t: 'Your finished work', d: 'FINISHED WORK lists every finished piece of work with its links and files. Click a button to open or download it.', find: 'FINISHED WORK' },
      { t: 'Your work in progress', d: 'WORK IN PROGRESS shows the product so far. It is not finished and may still change.', find: 'WORK IN PROGRESS' },
      { t: 'Check your renewals', d: 'ACCOUNTS & PLATFORMS shows each account, who owns it and when it renews. Your GoHighLevel accounts are in the GOHIGHLEVEL tab.', find: 'ACCOUNTS & PLATFORMS' },
    ],
    rules: ['Passwords are never shown here.'],
  },
  'portal.support': {
    purpose: 'Ask KAM for help, report a problem or request a change.',
    who: 'You, the client.',
    steps: [
      { t: 'New request', d: 'SUPPORT / COMPLAINT → with a type, priority, subject and details. Add up to 5 pictures (PNG or JPG), then SEND REQUEST →.', find: 'SUPPORT / COMPLAINT' },
      { t: 'Follow up', d: 'Open a request to REPLY →. When it is resolved, RATE → our help.', find: 'REPLY' },
    ],
    rules: ['Never send passwords in a request, also not in a picture.'],
  },
  'portal.services': {
    purpose: 'See the KAM services you have, what each one includes, and other services you could add.',
    who: 'You, the client.',
    steps: [
      { t: 'Your services', d: 'YOUR ACTIVE SERVICES lists each service on your signed contract, with what the setup and the monthly management include, your monthly fee and the date of your next monthly invoice.', find: 'YOUR ACTIVE SERVICES' },
      { t: 'Watch the training', d: 'KAM PACKAGE TRAINING is 6 short videos on what each package includes. Starting one pauses the others.', find: 'SERIES // KAM PACKAGE TRAINING' },
      { t: 'Other services', d: 'OTHER KAM SERVICES shows what else KAM offers. ASK ABOUT THIS → sends a note to your Account Manager.', find: 'ASK ABOUT THIS' },
      { t: 'Your discount tokens', d: 'MY REFERRAL CODE is your client code. When a new client gives it to KAM and pays the setup deposit of their first service, you get 5% of that deposit in Service Discount Tokens (SDT). Use them on an invoice in 04 INVOICES.', find: 'MY REFERRAL CODE' },
    ],
    rules: ['Tokens are a discount, never cash. Referral tokens are only for the setup fee of another service.', 'Nothing is ordered or billed until you sign a contract.'],
  },
  'portal.proposals': {
    purpose: 'Read the proposal and contract KAM sends you, and sign in the same place.',
    who: 'You, the client (the person allowed to sign for your company).',
    steps: [
      { t: 'Read it', d: 'READ AND SIGN → opens the packages, prices, dates and all contract terms. You can also open the contract as a PDF.', find: 'READ AND SIGN' },
      { t: 'Sign', d: 'GO TO SIGNATURE → jumps to the signature box in the contract. Draw your signature with a finger or mouse, or type your name. Add your full name and title, tick that you agree, then SIGN CONTRACT →.', find: 'GO TO SIGNATURE' },
      { t: 'Something is wrong?', d: 'Do not sign. Press ASK FOR CHANGES →, say what to change, and KAM sends a new version.', find: 'ASK FOR CHANGES' },
      { t: 'Not going ahead?', d: 'Press DECLINE PROPOSAL → and tell us why. You can do this until you sign the contract.', find: 'DECLINE PROPOSAL' },
      { t: 'Your copy', d: 'After signing, the signed PDF stays in this tab.' },
    ],
    rules: ['Your name, the date and time, and a fingerprint of the exact document are stored with your signature.', 'KAM cannot change a contract after you signed it.'],
  },
  'partner.overview': {
    purpose: 'See your Growth Partner term, your referral code and your earnings at a glance.',
    who: 'You, the Growth Partner.',
    steps: [
      { t: 'Your term', d: 'YOUR TERM shows your tier, when it expires and the grace period. Each Qualified Client adds 3 months.', find: 'YOUR TERM' },
      { t: 'Refer', d: 'REFER A CLIENT → sends a business to KAM Sales.', find: 'REFER A CLIENT' },
    ],
    rules: ['No earnings are promised or guaranteed.'],
  },
  'partner.referrals': {
    purpose: 'Send businesses to KAM and follow what happened to them.',
    who: 'You, the Growth Partner.',
    steps: [
      { t: 'Refer a client', d: 'REFER A CLIENT → with the business, a contact who agreed to be contacted, and the package they want.', find: 'REFER A CLIENT' },
      { t: 'Follow up', d: 'DEALS KAM OPENED shows the stage, the days left in your 90-day window and whether it is credited to you.', find: 'DEALS KAM OPENED' },
      { t: 'Your tree', d: 'MY TREE shows you at the top and the Co-Growth Partners who joined with your number below you. COPY LINK → gives your invite link; or tell them to type your number in the Sponsor box.', find: 'MY TREE' },
    ],
    rules: ['First submission wins.', 'Never send passwords, card numbers or religious information.', 'You earn Uni-Level only from the partners directly below you (L1).'],
  },
  'partner.earnings': {
    purpose: 'See your commissions and withdraw what is approved.',
    who: 'You, the Growth Partner.',
    steps: [
      { t: 'Commissions', d: 'COMMISSIONS shows each line; the amount appears once KAM Finance approves it.', find: 'COMMISSIONS' },
      { t: 'Withdraw', d: 'REQUEST PAYOUT → (US$100 minimum) by bank, PayPal or USDT. For a bank give only the bank name and the last 4 digits.', find: 'REQUEST PAYOUT' },
    ],
    rules: ['Payouts close every Wednesday 11:59 PM US Eastern and are paid within 2-3 business days.', 'Verify your ID first.'],
  },
  'partner.plan': {
    purpose: 'Keep your Growth Partner account: upgrade to Standard or renew it.',
    who: 'You, the Growth Partner.',
    steps: [
      { t: 'Pay', d: 'UPGRADE TO STANDARD → or RENEW → shows how to pay US$100.', find: 'UPGRADE TO STANDARD' },
      { t: 'Tell Finance', d: 'After paying, I\'VE PAID → with the transaction ID. Your term updates when Finance verifies it.' },
    ],
    rules: ['Never send card numbers or full account numbers.', 'Plan payments are not commissionable.'],
  },
  'partner.verify': {
    purpose: 'Verify your ID once, before your first payout.',
    who: 'You, the Growth Partner.',
    steps: [{ t: 'Send your ID', d: 'Choose a PDF, PNG or JPG of one government ID, then SEND MY ID →.', find: 'SEND MY ID' },
      { t: 'Wait for the answer', d: 'We usually check it within 2 business days. The SENT list shows if it is being checked, accepted or not accepted.', find: 'SENT' },
      { t: 'Not accepted?', d: 'This page shows the reason. Take a new photo in good light with all four corners showing, then press SEND MY NEW ID →.', find: 'SEND MY NEW ID' }],
    rules: ['Your ID is a Restricted file; only KAM partner managers can open it.'],
  },
  'partner.learn': {
    purpose: 'Learn how the Growth Partner program works, how to promote KAM, and what each package includes.',
    who: 'You, the Growth Partner.',
    steps: [
      { t: 'Watch the playbook', d: 'KAM PARTNER PLAYBOOK has 8 episodes (EP00 to EP07). Start with EP00; starting one pauses the others.', find: 'SERIES // KAM PARTNER PLAYBOOK' },
      { t: 'Learn the packages', d: 'KAM PACKAGE TRAINING has 6 episodes on what each package includes.', find: 'SERIES // KAM PACKAGE TRAINING' },
    ],
    rules: ['Never promise rankings, leads, sales or revenue.'],
  },
};
