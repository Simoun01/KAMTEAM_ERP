// ============================================================================
// KAM ERP simple icons: one plain line picture next to menu items and common buttons, so the screens can be used
// by reading the picture as well as the words. Drawn here (no icon font, no outside files; the CSP allows it).
// ============================================================================
const P = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  folder: 'M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
  check: 'M4 12l5 5L20 6',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  people: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7.5M22 21v-1a6 6 0 0 0-4-5.6',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-1a7 7 0 0 1 16 0v1',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  receipt: 'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4',
  money: 'M2 7h20v10H2zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  card: 'M2 6h20v12H2zM2 10h20M6 15h4',
  file: 'M6 2h8l5 5v15H6zM14 2v5h5',
  box: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
  pen: 'M15 4l5 5L9 20H4v-5zM13 6l5 5',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5.9z',
  key: 'M15 7a4 4 0 1 1-3.5 6L4 20.5V17h3v-3h3l1.5-1.5A4 4 0 0 1 15 7zM16 8h.01',
  shield: 'M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z',
  funnel: 'M3 4h18l-7 9v6l-4 2v-8z',
  target: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
  logout: 'M9 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4M16 17l5-5-5-5M21 12H9',
  plus: 'M12 5v14M5 12h14',
  trash: 'M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 11v6M14 11v6',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  download: 'M12 3v12M7 10l5 5 5-5M4 21h16',
  upload: 'M12 21V9M7 14l5-5 5 5M4 3h16',
  send: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
  x: 'M6 6l12 12M18 6L6 18',
  printer: 'M6 9V2h12v7M6 18H4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M6 14h12v8H6z',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
  chat: 'M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12z',
  heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z',
  calendar: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',
  alert: 'M12 3l10 18H2zM12 10v5M12 18h.01',
  link: 'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1',
  refresh: 'M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5',
  star: 'M12 2l3 7 7 .6-5.3 4.7 1.6 7.2L12 17.8 5.7 21.5l1.6-7.2L2 9.6 9 9z',
};

/** <svg> for one icon name (empty span when unknown). Hidden from screen readers: the words next to it say it. */
export function icon(name) {
  const d = P[name];
  if (!d) return null;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'ico'); svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
  const path = document.createElementNS(ns, 'path'); path.setAttribute('d', d); svg.appendChild(path);
  return svg;
}

// Menu items: first match on the module's words wins.
const NAV = [
  [/GROWTH OFFICER/, 'funnel'], [/OPERATING OFFICER/, 'folder'], [/FINANCIAL OFFICER/, 'money'], [/RESOURCES OFFICER/, 'people'], [/TECHNOLOGY OFFICER/, 'gear'], // CEO dashboard
  [/OVERVIEW|DASHBOARD|HOME/, 'home'], [/PIPELINE|LEAD/, 'funnel'], [/PROPOSAL|CONTRACT|SIGN/, 'pen'], [/PARTNER/, 'star'],
  [/CLIENT SUCCESS|HEALTH/, 'heart'], [/SUPPORT|COMPLAINT|TICKET/, 'chat'], [/CLIENT|CUSTOMER|ACCOUNT MANAGE/, 'people'],
  [/PROJECT|ONBOARD|DELIVER/, 'folder'], [/QA|REVIEW|ACCEPTANCE|APPROV/, 'check'], [/TIMESHEET|ATTENDANCE|LEAVE|SCHEDULE/, 'clock'],
  [/INVOICE|BILLING|RECEIVABLE/, 'receipt'], [/PAYROLL|PAYOUT|COMMISSION|PAYMENT|EXPENSE|BUDGET|CASH|EARNING|FINANCE/, 'money'],
  [/REPORT|KPI|ANALYTIC|METRIC/, 'chart'], [/ASSET|FILE|DOCUMENT|VAULT|LIBRARY|EDUCATION|TRAINING/, 'file'],
  [/SERVICE|PACKAGE|CATALOG/, 'box'], [/USER|ACCESS|PERMISSION|VERIFY ID/, 'key'], [/SECURITY|INCIDENT|RISK|CONTINUITY|COMPLIANCE/, 'shield'],
  [/EMPLOYEE|PEOPLE|HIRING|RECRUIT|STAFF|WORKFORCE|CAPACITY|ORG/, 'person'], [/LOG|AUDIT|HISTORY/, 'list'], [/SETTING|SYSTEM|CONFIG|TOOL/, 'gear'],
  [/REFER/, 'send'], [/TASK|QUEUE/, 'list'],
];
export function navIcon(label) {
  const t = String(label || '').toUpperCase();
  for (const [re, name] of NAV) if (re.test(t)) return icon(name);
  return icon('list');
}

// Buttons: the first word(s) of the label.
const BTN = [
  [/^(LOG OUT|SIGN OUT)/, 'logout'], [/^(\?\s*)?HELP/, 'help'], [/^REPORT SECURITY/, 'shield'], [/^NEWS/, 'bell'],
  [/^(SAVE|APPROVE|ACCEPT|CONFIRM|MARK |VERIFY|DONE|COMPLETE|TURN ON)/, 'check'],
  [/^(ADD|NEW|CREATE|\+)/, 'plus'], [/^(DELETE|REMOVE)/, 'trash'], [/^(EDIT|CHANGE|UPDATE|RENAME)/, 'pen'],
  [/^(READ AND SIGN|SIGN)/, 'pen'], [/^(OPEN|VIEW|SHOW|REVEAL|PREVIEW)/, 'eye'], [/^(DOWNLOAD|EXPORT|SAVE CSV)/, 'download'],
  [/^(UPLOAD|IMPORT|ATTACH)/, 'upload'], [/^(SEND|SUBMIT|REQUEST|ASK|REFER|INVITE|RESEND)/, 'send'], [/^PRINT/, 'printer'],
  [/^(REJECT|DECLINE|CANCEL|CLOSE|WITHDRAW|DISABLE|DEACTIVATE)/, 'x'], [/^PAY/, 'card'], [/^(SEARCH|FIND)/, 'search'],
  [/^COPY/, 'copy'], [/^(REFRESH|RELOAD|RETRY|TRY AGAIN)/, 'refresh'], [/^(RAISE ISSUE|ESCALATE)/, 'alert'], [/^LINK/, 'link'],
];
export function buttonIcon(text) {
  const t = String(text || '').trim().toUpperCase();
  if (t.length < 3) return null;
  for (const [re, name] of BTN) if (re.test(t)) return icon(name);
  return null;
}

// Guide pictures (help.js): what a function is about, from the words of its title, then of its button.
const STEP = [
  [/SECURITY|INCIDENT|DISASTER|BREACH|DANGER|RISK/, 'shield'], [/PASSWORD|LOGIN|ACCESS|PERMISSION|VAULT|\bKEYS?\b|UNLOCK|VERIFY YOUR ID/, 'key'],
  [/SIGN\b|SIGNATURE|PROPOSAL|CONTRACT|COMMENTARY|WRITE|EDIT|CHANGE|FILL|CORRECT|DRAFT|NOTE/, 'pen'],
  [/SEARCH|FIND|FILTER|LOOK UP/, 'search'], [/PRINT/, 'printer'], [/EXPORT|DOWNLOAD|CSV/, 'download'], [/IMPORT|UPLOAD|ATTACH/, 'upload'],
  [/WEEK|MONTH|PERIOD|DATE|CALENDAR|SCHEDULE|LEAVE|RENEW|DUE|EXPIR/, 'calendar'], [/TIME|CLOCK|HOURS|DAILY|LATE|HISTORY|LOOK BACK/, 'clock'],
  [/INVOICE|BILL|RECEIPT|STATEMENT|PAYSLIP/, 'receipt'], [/\bPAY|PAID|MONEY|COMMISSION|PAYOUT|CASH|BANK|EXPENSE|COST|BUDGET|PRICE|RATE|EARN|FEE|REFUND|DEPOSIT/, 'money'],
  [/ISSUE|ESCALAT|OVERDUE|BLOCK|PROBLEM|URGENT|WARN|EXCEPTION|DEFECT|START AT THE TOP/, 'alert'], [/REJECT|CANCEL|CLOSE|LOST|VOID|END\b|TERMINAT|REVOKE|REMOVE|WIPE/, 'x'],
  [/KPI|REPORT|SCORE|TREND|CHART|TARGET|MEASURE|CAPACITY|UTILI/, 'chart'], [/REPLY|ANSWER|ASK|QUESTION|TALK|SUPPORT|TICKET|CALL|COMPLAIN|FEEDBACK|NEWS/, 'chat'],
  [/APPROV|ACCEPT|REVIEW|QA\b|CHECK|CONFIRM|DECIDE|DONE|COMPLETE|RESOLVE|QUALIF|DO IT/, 'check'], [/SEND|SUBMIT|PUBLISH|REQUEST|REFER|SHARE|HAND/, 'send'],
  [/ADD|NEW|CREATE|START|REGISTER|RECORD|RAISE|OPEN A/, 'plus'], [/CLIENT|CONTACT|PARTNER|TEAM|ASSIGN|USERS|CANDIDATE|INTERVIEW/, 'people'], [/EMPLOYEE|PROFILE|PERSON|STAFF|YOUR/, 'person'],
  [/PROJECT|MILESTONE|ONBOARD/, 'folder'], [/FILE|DOCUMENT|ASSET|LIBRARY|EVIDENCE/, 'file'], [/PACKAGE|SERVICE|PLAN|TOOL/, 'box'], [/STAGE|PIPELINE|LEAD|DEAL/, 'funnel'],
  [/SYSTEM|SETTING|GHL|BACKUP/, 'gear'], [/QUEUE|LIST|TAB|TASK|BOARD|LOG/, 'list'], [/READ|SEE|VIEW|WATCH|CHOOSE/, 'eye'],
];
export function stepIcon(title, find) {
  for (const t of [title, find]) {
    const up = String(t || '').toUpperCase();
    if (up) for (const [re, name] of STEP) if (re.test(up)) return icon(name);
  }
  return icon('star');
}
