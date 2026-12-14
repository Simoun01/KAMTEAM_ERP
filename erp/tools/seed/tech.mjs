// Sample world part 5: CTO registers (systems, GHL, assets/devices, access, security/privacy/continuity, audit log).
// Secret1 is ALWAYS NULL here: secrets are never generated into seed files or mock data.
// tools/seed-secrets.php can encrypt clearly fake test secrets with the install's key.
import { T, ins, task, note, file, audit, ri, pick, chance, pad, addDays, addDaysT, addMonths, TODAY, NOW, MONTHS, uidOf, activeIn } from './world.mjs';
import { C } from './business.mjs';
import { P } from './delivery.mjs';

export function buildTech() {
  const cto = uidOf('Chief Technology Officer'); const sa = uidOf('System Administrator'); const cyb = uidOf('Cybersecurity Specialist'); const tss = uidOf('Technical Support Specialist');
  const ghlSp = uidOf('GHL Specialist'); const tsm = uidOf('Technical Support Manager'); const arch = uidOf('Systems Architect'); const ceo = uidOf('Chief Executive Officer');
  const S = (row) => ins('cto_systems_tb1', { Uid1: cto, Category1: 'Software', Purpose1: null, Plan1: null, CLIid1: null, OwnerUid1: cto, BackupUid1: sa, DataClass1: 'Internal', PersonalData1: 0, Location1: null, Retention1: null,
    Tier1: null, Rto1: null, Rpo1: null, Backup1: null, RestoreRef1: null, Mfa1: 1, Login1: null, Secret1: null, Rotated1: '2026-03-02', Checked1: addDaysT(TODAY, 0, '08:00:00'), CheckOk1: 1, Review1: '2027-02-01', Renewal1: null, Cost1: '0.00',
    Status1: 'In Use', SYSdate1: '2026-01-10 10:00:00', ...row });
  // KT-IT-002 sec 2-3 approved list + KT-IT-006 critical systems (ERP replaces Bitwarden as the vault)
  const erp = S({ Name1: 'KAM ERP (Central Management System + credential vault)', Category1: 'Internal System', Purpose1: 'Single source of truth for growth, delivery, finance, people and tech; the only credential vault', Plan1: 'Self-hosted (PHP host via KT-IT-002 sec 4)', DataClass1: 'Restricted', PersonalData1: 1,
    Location1: 'Approved PHP host, Singapore region', Retention1: 'Per privacy.retention setting', Tier1: 1, Rto1: '4 hours', Rpo1: 'Real-time DB', Backup1: 'Real-time DB replication + daily encrypted export kept 30 days off-site (3-2-1)', RestoreRef1: 'https://docs.example.invalid/kt-it-006/erp-restore',
    Login1: 'svc: erp-db-admin', Rotated1: '2026-06-01', Cost1: '40.00', Review1: '2027-01-15' });
  const ws = S({ Name1: 'Company workspace (TBD)', Category1: 'Software', Purpose1: 'Email, documents, calendar', Plan1: 'Business plan (TBD)', DataClass1: 'Confidential', PersonalData1: 1, Location1: 'Provider cloud (TBD)', Tier1: 1, Rto1: '8 hours', Rpo1: '24 hours', Backup1: 'Vendor-managed + retention policy', Login1: 'super-admin@kam-team.example', Cost1: '936.00', Renewal1: '2027-03-01', Review1: addDays(TODAY, 20) });
  const ghl = S({ Name1: 'GoHighLevel (KAM agency)', Category1: 'Platform', Purpose1: 'KAM CRM, funnels and automations + client sub-accounts', Plan1: 'Agency Unlimited', DataClass1: 'Confidential', PersonalData1: 1, Location1: 'GHL cloud (US)',
    Retention1: 'Client sub-accounts closed 30 days after contract end', Tier1: 1, Rto1: '8 hours', Rpo1: '24 hours', Backup1: 'Monthly export of contacts, opportunities and custom fields', RestoreRef1: 'https://docs.example.invalid/kt-it-006/ghl-restore', OwnerUid1: ghlSp, BackupUid1: null,
    Login1: 'agency-owner@kam-team.example', Rotated1: '2026-02-10', Cost1: '497.00', Renewal1: '2027-01-10' });
  S({ Name1: 'Whop', Category1: 'Platform', Purpose1: 'Memberships and payments (KAM + P06 builds)', Plan1: 'Standard', DataClass1: 'Confidential', PersonalData1: 1, Location1: 'Whop (US)', Tier1: 2, Rto1: '1 business day', Rpo1: '24 hours', Login1: 'owner@kam-team.example', Cost1: '0.00' });
  const gh = S({ Name1: 'GitHub organization', Purpose1: 'Source code for the ERP and P05/P06 builds', Plan1: 'Team', DataClass1: 'Confidential', Tier1: 2, Rto1: '1 business day', Rpo1: '1 hour', Backup1: 'Weekly mirror to off-site storage', OwnerUid1: arch, Login1: 'org-owner (CTO)', Cost1: '84.00', Renewal1: '2027-06-01' });
  S({ Name1: 'Vercel', Purpose1: 'Static front ends (does not run PHP/MySQL)', Plan1: 'Pro', DataClass1: 'Internal', Cost1: '20.00', Login1: 'team-owner (CTO)' });
  S({ Name1: 'Google Search Console & GA4', Purpose1: 'Search and analytics (client access by invitation)', Plan1: 'Free', DataClass1: 'Confidential', PersonalData1: 0, Cost1: '0.00', Mfa1: 1 });
  S({ Name1: 'Google Ads & Meta Business Suite', Purpose1: 'Paid campaigns (client ad accounts by partner access)', Plan1: 'Business', DataClass1: 'Confidential', Cost1: '0.00' });
  S({ Name1: 'Company chat (TBD)', Purpose1: 'Team chat and client channels (no credentials in chat)', Plan1: 'Paid plan (TBD)', DataClass1: 'Confidential', Tier1: 2, Rto1: '1 business day', Cost1: '570.00', Renewal1: '2027-05-01' });
  S({ Name1: 'Ticketing (ERP COO support module)', Category1: 'Internal System', Purpose1: 'Client support tickets inside the ERP', Plan1: 'Part of the ERP', DataClass1: 'Confidential', PersonalData1: 1, Cost1: '0.00', Mfa1: 1 });
  S({ Name1: 'kam-team.com website', Category1: 'Platform', Purpose1: 'Company website and lead forms', Plan1: 'Hosting plan', DataClass1: 'Public', Tier1: 1, Rto1: '4 hours', Rpo1: '24 hours', Backup1: 'Daily host snapshot kept 14 days', OwnerUid1: uidOf('Web Developer'), BackupUid1: sa, Cost1: '25.00' });
  S({ Name1: 'Finance records (accounting files)', Category1: 'Internal System', Purpose1: 'Ledger, receipts, payroll registers', Plan1: 'n/a', DataClass1: 'Restricted', PersonalData1: 1, Tier1: 2, Rto1: '2 business days', Rpo1: '24 hours', Backup1: 'Daily encrypted export', OwnerUid1: uidOf('Accountant'), BackupUid1: uidOf('Finance Manager'), Cost1: '0.00' });
  // AI tools (business plans only)
  S({ Name1: 'Claude', Category1: 'AI', Purpose1: 'Drafting and analysis; human review before client use', Plan1: 'Team / Enterprise', DataClass1: 'Internal', Location1: 'Anthropic (US)', Cost1: '300.00', Review1: '2027-01-05' });
  S({ Name1: 'ChatGPT', Category1: 'AI', Purpose1: 'Drafting and research', Plan1: 'Team', DataClass1: 'Internal', Location1: 'OpenAI (US)', Cost1: '150.00', Review1: '2027-01-05' });
  S({ Name1: 'Gemini / AI Studio', Category1: 'AI', Purpose1: 'Prototyping (Workspace-licensed or paid API only; mock data only)', Plan1: 'Workspace / paid API', DataClass1: 'Internal', Cost1: '60.00', Review1: '2027-01-05' });
  S({ Name1: 'Microsoft Copilot', Category1: 'AI', Purpose1: 'Office drafting', Plan1: 'Business', DataClass1: 'Internal', Cost1: '30.00', Review1: addDays(TODAY, -3) });
  // service accounts and API keys
  S({ Name1: 'Website to GHL webhook', Category1: 'Software', Purpose1: 'Service account: lead form to KAM GHL', Plan1: 'n/a', DataClass1: 'Confidential', PersonalData1: 1, Login1: 'svc: web-to-ghl-webhook', Rotated1: '2026-01-20', OwnerUid1: uidOf('Web Developer'), Cost1: '0.00' }); // 11+ months: Amber
  S({ Name1: 'Whop webhook', Category1: 'Software', Purpose1: 'Service account: Whop purchase to GHL WF-05B', Plan1: 'n/a', Login1: 'svc: whop-webhook', Rotated1: '2026-05-12', OwnerUid1: ghlSp, Cost1: '0.00' });
  const sem = S({ Name1: 'SEO suite API', Purpose1: 'Rank tracking and audits', Plan1: 'Business', Login1: 'api-key: kam-seo-prod', Rotated1: '2025-09-15', OwnerUid1: uidOf('SEO Manager'), Cost1: '450.00', Renewal1: '2027-09-15' }); // key > 12 months
  S({ Name1: 'Uptime monitor', Purpose1: 'Monitoring for the ERP and client sites', Plan1: 'Team', Tier1: 2, Cost1: '29.00', Status1: 'Degraded', CheckOk1: 0, Checked1: addDaysT(TODAY, 0, '07:45:00') });
  const prop = S({ Name1: 'Screen recording tool', Purpose1: 'Evidence recordings for QA', Plan1: 'Business', Cost1: '60.00', Status1: 'Proposed', Mfa1: 0, Rotated1: null, Checked1: null, CheckOk1: null, OwnerUid1: uidOf('Quality Assurance Officer') });
  S({ Name1: 'Free AI image generator (unvetted)', Category1: 'AI', Purpose1: 'Requested for ad creatives (free plan trains on inputs)', Status1: 'Rejected', Mfa1: 0, Rotated1: null, Checked1: null, CheckOk1: null, Cost1: '0.00', DataClass1: 'Public' });
  S({ Name1: 'Bitwarden (replaced by the ERP vault)', Purpose1: 'Former password manager; all secrets moved to the ERP vault', Status1: 'Retired', Tier1: null, Cost1: '0.00', Rotated1: null });
  task('cto', { Uid1: cto, Type1: 'TOOL_COST', ToSys1: 'cfo', Ref1: `cto_systems_tb1:${prop.SYSid1}`, Title1: 'TOOL COST // Screen recording tool $60/month (Business plan)', AssignType1: 'CFO', Due1: addDaysT(TODAY, 3, '18:00:00'),
    Note1: 'Needed for QA evidence. Approved data class Internal; MFA supported.', TSKdate1: addDaysT(TODAY, -2) });
  // KAM GHL CRM build: open items are ISSUE tasks on the GHL systems-register row
  ['Turn off the old Pipeline 1-4 workflows', 'Fill the 9 blank custom values', 'Publish WF-05B after a Whop test purchase', 'Add the onb:kickoff-scheduled tag', 'Replace the SMS consent placeholder', 'Run the end-to-end test', 'Name a second person for the GHL workflows (KT-IT-006)']
    .forEach((t, k) => task('cto', { Uid1: cto, Type1: 'ISSUE', ToSys1: 'cto', Ref1: 'cto_systems_tb1:' + ghl.SYSid1, Title1: 'KAM GHL // ' + t, AssignUid1: k === 6 ? cto : ghlSp, Level1: 1, Due1: addDaysT(TODAY, k - 2, '18:00:00'), Status1: k === 0 ? 'Done' : 'Open', DoneUid1: k === 0 ? ghlSp : null, Done1: k === 0 ? addDaysT(TODAY, -4, '15:00:00') : null, TSKdate1: '2026-11-16 10:00:00' }));
  note('cto', { Uid1: cto, Ref1: 'cto_systems_tb1:' + ghl.SYSid1, Type1: 'Internal', Body1: 'KEY-PERSON RISK: no backup person who can run and restore the GHL agency account. Assign and train a backup (Tier 1 rule).', NOTdate1: addDaysT(TODAY, -5) });
  note('cto', { Uid1: cto, Ref1: `cto_systems_tb1:${sem.SYSid1}`, Type1: 'Reminder', Body1: 'API key last rotated 2025-09-15 (> 12 months). Rotate and update the vault.', Due1: addDays(TODAY, 5), NOTdate1: addDaysT(TODAY, -1) });
  // client systems (P05 / P06)
  for (const x of P.projects.filter((y) => ['P05', 'P06'].includes(y.r.code) && y.prj.Status1 !== 'Onboarding')) {
    S({ Name1: `${x.r.client.Company1} — ${x.r.code === 'P05' ? 'Operations system' : 'Member & commission system'}`, Category1: 'Client System', Purpose1: `Built under ${x.prj.Code1}`, CLIid1: x.r.client.CLIid1, OwnerUid1: x.divMgr, BackupUid1: arch,
      DataClass1: 'Confidential', PersonalData1: 1, Location1: 'Client cloud account (US)', Tier1: 1, Rto1: '4 hours', Rpo1: x.r.code === 'P06' ? '1 hour (transactional DB)' : '24 hours', Backup1: 'Daily DB snapshot kept 14 days', Login1: 'kam-support (client-issued)', Cost1: '0.00', SYSdate1: x.prj.PRJdate1 });
  }

  // ---------------- GHL sub-accounts (12) ----------------
  const ghlClients = P.projects.filter((x) => ['P03', 'P04', 'P06'].includes(x.r.code)).slice(0, 12);
  const checklist = (n) => JSON.stringify(['Snapshot loaded', 'Domain connected', 'Email sending verified (SPF/DKIM)', 'Phone number A2P registered', 'Pipelines set', 'Users invited (least privilege)', 'Test lead end-to-end', 'Client owner access'].map((t, k) => ({ item: t, done: k < n })));
  ghlClients.forEach((x, k) => {
    const closed = x.prj.Status1 === 'Closed'; const setup = x.prj.Status1 === 'Onboarding' || (x.prj.Status1 === 'Active' && k % 3 === 0);
    const g = ins('cto_ghl_tb1', { Uid1: ghlSp, CLIid1: x.r.client.CLIid1, Location1: 'loc_' + (100000 + k * 7919).toString(36), Name1: x.r.client.Company1, Snapshot1: x.r.code === 'P06' ? 'KAM Membership v2' : 'KAM Local Business v3', Plan1: 'Agency sub-account',
      Checklist1: checklist(setup ? 4 : 8), Live1: setup ? null : addDays(x.prj.Start1, 20), Closed1: closed ? (x.r.ctr.End1 || addDays(TODAY, -40)) : null, Cost1: setup || closed ? '0.00' : '0.00', Status1: closed ? 'Closed' : setup ? 'Setup' : (k === 5 ? 'Paused' : 'Live'), GHLdate1: x.prj.PRJdate1 });
    if (k === 2 || k === 7) task('cto', { Uid1: ghlSp, Type1: 'ISSUE', ToSys1: 'cto', Ref1: `cto_ghl_tb1:${g.GHLid1}`, Title1: k === 2 ? `GHL // ${g.Name1}: workflow sending duplicate emails` : `GHL // ${g.Name1}: A2P registration rejected`, AssignUid1: ghlSp, Level1: k === 2 ? 2 : 1,
      Due1: addDaysT(TODAY, k === 2 ? -1 : 2, '18:00:00'), Note1: k === 2 ? 'Escalated L2: duplicate-check condition missing after snapshot update.' : null, TSKdate1: addDaysT(TODAY, -3) });
  });

  // ---------------- client assets (30) ----------------
  const assetClients = P.projects.filter((x) => x.prj.Status1 !== 'Onboarding').slice(0, 15);
  const TYPES = [['Domain', 'Registrar Co'], ['Hosting', 'Cloud Host'], ['Analytics', 'Google Analytics'], ['Social', 'Meta Business'], ['Ad Account', 'Google Ads'], ['CRM', 'GoHighLevel'], ['Website', 'WordPress'], ['Email', 'Google Workspace']];
  let ac = 0;
  for (const x of assetClients) {
    for (let j = 0; j < 2; j++) {
      const [type, prov] = TYPES[(ac + j) % TYPES.length]; ac++;
      const shared = type === 'Hosting' || (type === 'Website' && ac % 2 === 0);
      const renewal = type === 'Domain' ? addDays(TODAY, ac % 4 === 0 ? 12 : ri(40, 300)) : type === 'Hosting' ? addDays(TODAY, ri(20, 320)) : null;
      const closed = x.prj.Status1 === 'Closed';
      const a = ins('cto_assets_tb1', { Uid1: sa, CLIid1: x.r.client.CLIid1, Type1: type, Name1: `${x.r.client.Company1} ${type.toLowerCase()}`, Provider1: prov, OwnedBy1: 'Client', Url1: type === 'Domain' || type === 'Website' ? x.r.client.Website1 : null,
        Renewal1: renewal, AutoRenew1: type === 'Domain' && ac % 4 !== 0 ? 1 : 0, Cost1: '0.00', Access1: shared ? 'Shared Login' : 'Invitation', Mfa1: shared ? pick(['On', 'Client Phone']) : 'N/A', Login1: shared ? `kam-${type.toLowerCase()}@${x.r.client.Website1.replace('https://', '')}` : null,
        Secret1: null, Rotated1: shared ? addDays(x.prj.Start1, 6) : null, Checklist1: null, Status1: closed && shared ? 'Wiped' : renewal && renewal <= addDays(TODAY, 30) ? 'Expiring' : 'Active', ASTdate1: addDaysT(x.prj.Start1, 3) });
      if (closed && shared) note('cto', { Uid1: sa, Ref1: `cto_assets_tb1:${a.ASTid1}`, Type1: 'Comment', Body1: 'Shared login wiped 30 days after contract end (disposal record DSP-2026-001).', NOTdate1: addDaysT(TODAY, -20) });
    }
  }
  // KAM devices (16): 1 non-compliant, 1 lost
  const staff = T.chro_employees_tb1.filter((e) => ['Active', 'Offboarding'].includes(e.Status1)).slice(20, 36);
  const devices = staff.map((e, k) => {
    const ck = { encryption: true, screenLock5min: true, autoUpdates: true, antivirus: true, wipedOn: null };
    if (k === 4) { ck.encryption = false; ck.autoUpdates = false; }
    const lost = k === 9;
    const a = ins('cto_assets_tb1', { Uid1: sa, CLIid1: null, Type1: k % 5 === 4 ? 'Phone' : 'Laptop', Name1: `KAM-${k % 5 === 4 ? 'PH' : 'LT'}-${pad(k + 1, 3)}`, Provider1: k % 5 === 4 ? 'Android' : pick(['Lenovo', 'Dell', 'HP']), OwnedBy1: 'KAM', Url1: null,
      Renewal1: null, AutoRenew1: 0, Cost1: k % 5 === 4 ? '320.00' : '850.00', Access1: null, Mfa1: null, Login1: null, Secret1: null, Rotated1: null, Checklist1: JSON.stringify(ck), Status1: lost ? 'Lost' : 'Active', ASTdate1: addDaysT(e.Start1 > '2026-01-01' ? e.Start1 : '2026-01-12', 0) });
    ins('cto_access_tb1', { Uid1: sa, HolderUid1: e.AccountUid1, HolderEmail1: null, Ref1: `cto_assets_tb1:${a.ASTid1}`, Level1: 'Assigned', Expires1: null, Status1: 'Active', Revoked1: null, ACCdate1: a.ASTdate1 });
    return a;
  });
  const lostDev = devices[9];

  // ---------------- access register (to ~60 rows) ----------------
  const sysRows = T.cto_systems_tb1.filter((s) => s.Status1 === 'In Use' && s.Category1 !== 'Client System');
  const ghlRows = T.cto_ghl_tb1;
  const holders = T.chro_employees_tb1.filter((e) => e.Status1 !== 'Pre-boarding');
  let n = 0;
  for (const e of holders) {
    if (T.cto_access_tb1.length >= 60) break;
    const isGhl = ['BIZSYS', 'INTSYS'].includes(e.Division1) && ghlRows.length;
    const ref = isGhl ? `cto_ghl_tb1:${ghlRows[n % ghlRows.length].GHLid1}` : `cto_systems_tb1:${sysRows[n % sysRows.length].SYSid1}`; n++;
    const exited = e.Status1 === 'Exited';
    ins('cto_access_tb1', { Uid1: sa, HolderUid1: e.AccountUid1, HolderEmail1: null, Ref1: ref, Level1: e.Title1.startsWith('Chief') ? 'Admin' : isGhl ? 'User' : pick(['Editor', 'User', 'Read-only']), Expires1: null,
      Status1: exited ? 'Revoked' : 'Active', Revoked1: exited ? addDaysT(e.Exit1, 0, '19:00:00') : null, ACCdate1: addDaysT(e.Start1 > '2026-01-01' ? e.Start1 : '2026-01-12', 1) });
  }
  // offboarding person still has active access (drives the open ACCESS_REVOKE)
  const off = T.chro_employees_tb1.find((e) => e.Status1 === 'Offboarding');
  ins('cto_access_tb1', { Uid1: sa, HolderUid1: off.AccountUid1, HolderEmail1: null, Ref1: `cto_systems_tb1:${sysRows[6 % sysRows.length].SYSid1}`, Level1: 'Editor', Expires1: null, Status1: 'Active', Revoked1: null, ACCdate1: '2026-02-02 10:00:00' });
  // a leaver whose access was never revoked (flag) + a staff extra-access grant expiring
  const leaver = T.chro_employees_tb1.find((e) => e.Exit1 === '2026-10-30');
  ins('cto_access_tb1', { Uid1: sa, HolderUid1: leaver.AccountUid1, HolderEmail1: null, Ref1: 'cto_systems_tb1:' + ws.SYSid1, Level1: 'Editor', Expires1: null, Status1: 'Active', Revoked1: null, ACCdate1: '2026-03-02 10:00:00' });
  ins('cto_access_tb1', { Uid1: sa, HolderUid1: uidOf('Ads Specialist'), HolderEmail1: null, Ref1: 'cto_ghl_tb1:' + T.cto_ghl_tb1[0].GHLid1, Level1: 'Admin', Expires1: addDays(TODAY, 2), Status1: 'Active', Revoked1: null, ACCdate1: addDaysT(TODAY, -12) });
  // outside contractor with expiring access + client-side email holder
  ins('cto_access_tb1', { Uid1: cto, HolderUid1: null, HolderEmail1: 'pentest@security-vendor.example', Ref1: `cto_systems_tb1:${erp.SYSid1}`, Level1: 'Read-only', Expires1: addDays(TODAY, 6), Status1: 'Active', Revoked1: null, ACCdate1: addDaysT(TODAY, -8) });
  ins('cto_access_tb1', { Uid1: cto, HolderUid1: null, HolderEmail1: 'freelance.dev@mail.example', Ref1: `cto_systems_tb1:${gh.SYSid1}`, Level1: 'Editor', Expires1: addDays(TODAY, -3), Status1: 'Active', Revoked1: null, ACCdate1: '2026-10-01 10:00:00' }); // expired but active!

  // ---------------- security register ----------------
  let incN = 1; let excN = 1; let dsrN = 1;
  const Sx = (row) => ins('cto_security_tb1', { Uid1: cto, Code1: null, Severity1: null, Type1: null, Source1: null, Ref1: null, CLIid1: null, OwnerUid1: cto, ApproveUid1: null, PersonalData1: null, Contained1: null, Resolved1: null,
    ClientNotified1: null, NpcNotified1: null, SubjectsNotified1: null, Reviewed1: null, Due1: null, Notes1: null, SECdate1: row.Opened1, ...row });
  const regClient = C.clients[0];
  // S1 personal-data breach (open; 72h clock running from 2026-12-06 22:15)
  const s1 = Sx({ Kind1: 'Incident', Code1: `INC-2026-${pad(incN++, 3)}`, Title1: 'Client form submissions exposed via misconfigured public sheet link', Severity1: 'Critical', Type1: 'Data Breach', Source1: 'Staff', CLIid1: regClient.CLIid1, OwnerUid1: cyb,
    PersonalData1: 'Yes', Opened1: '2026-12-06 22:15:00', Contained1: '2026-12-06 23:40:00', Status1: 'Contained', Notes1: 'Link sharing disabled at 23:40. Scope: 212 form rows (names, emails, phone). Assessing whether NPC notification is required (72 h from discovery).' });
  task('cto', { Uid1: cto, Type1: 'CLIENT_NOTICE', ToSys1: 'coo', Ref1: `cto_security_tb1:${s1.SECid1}`, Title1: `CLIENT NOTICE // ${regClient.Company1}: ${s1.Code1}`, AssignUid1: regClient.AcctUid1, Due1: '2026-12-08 18:00:00',
    Note1: 'NOTICE: We found and closed a sharing setting that exposed some contact-form entries. What happened, what we did, what you should do, and who to contact. CTO approved wording.', TSKdate1: '2026-12-07 09:00:00' });
  task('cto', { Uid1: cto, Type1: 'CEO_APPROVAL', ToSys1: 'ceo', Ref1: `cto_security_tb1:${s1.SECid1}`, Title1: `REGULATOR NOTICE // ${s1.Code1}: approve NPC notification`, AssignType1: 'CEO', Due1: '2026-12-09 22:00:00',
    Note1: 'DPO recommends notifying the NPC within 72 h (deadline 2026-12-09 22:15).', TSKdate1: '2026-12-07 10:00:00' });
  file('cto', { Uid1: cyb, Ref1: `cto_security_tb1:${s1.SECid1}`, Kind1: 'Incident Evidence', Name1: `${s1.Code1} sharing-settings screenshot (before and after)`, Mime1: 'image/png', Class1: 'Restricted', FILdate1: '2026-12-06 23:45:00' });
  note('cto', { Uid1: cyb, Ref1: `cto_security_tb1:${s1.SECid1}`, Type1: 'Timeline', Body1: '22:15 reported by QA officer; 22:30 CTO informed; 23:40 link disabled; 23:55 access log exported (Restricted).', NOTdate1: '2026-12-07 00:05:00' });
  // security defect from QA
  const sd = T.coo_defects_tb1.find((x) => x.Security1 === 1);
  Sx({ Kind1: 'Incident', Code1: `INC-2026-${pad(incN++, 3)}`, Title1: 'QA escalation: export endpoint missing role check (client build)', Severity1: 'High', Type1: 'Security', Source1: 'QA Escalation', Ref1: `coo_defects_tb1:${sd.DEFid1}`, OwnerUid1: arch, PersonalData1: 'Unknown',
    Opened1: addDaysT(TODAY, -5, '11:10:00'), Status1: 'Investigating', Notes1: 'Staging only; no production exposure confirmed yet.' });
  // failed restore -> S3
  const restoreFail = Sx({ Kind1: 'Incident', Code1: `INC-2026-${pad(incN++, 3)}`, Title1: 'Monthly restore test of the ERP failed (dump missing files folder)', Severity1: 'Medium', Type1: 'Outage', Source1: 'Monitoring', OwnerUid1: sa, PersonalData1: 'No',
    Opened1: '2026-11-28 10:00:00', Status1: 'Investigating', Notes1: 'Backup job excluded the files directory after path change. Fix the job and re-test within 7 days.' });
  // lost device (S2)
  Sx({ Kind1: 'Incident', Code1: `INC-2026-${pad(incN++, 3)}`, Title1: `Lost device ${lostDev.Name1}`, Severity1: 'High', Type1: 'Lost Device', Source1: 'Staff', Ref1: `cto_assets_tb1:${lostDev.ASTid1}`, OwnerUid1: sa, PersonalData1: 'Unknown',
    Opened1: '2026-11-19 08:20:00', Contained1: '2026-11-19 09:05:00', Resolved1: '2026-11-21 12:00:00', Reviewed1: '2026-11-25 10:00:00', Status1: 'Closed', Notes1: 'Remote wipe confirmed; disk encrypted; sessions revoked; shared secrets the holder could reveal rotated.' });
  // older incidents
  const old = [['Outage', 'Critical', 'ERP unavailable after host maintenance', '2026-06-14 03:10:00', 95], ['Integration', 'Medium', 'GHL to Slack notifications stopped', '2026-07-08 22:40:00', 300], ['Outage', 'High', 'Client site down after plugin update', '2026-08-21 01:30:00', 140],
    ['Security', 'Low', 'Phishing email reported by staff (no click)', '2026-09-03 23:05:00', 30], ['Integration', 'Low', 'Report PDF export timeout', '2026-10-12 21:50:00', 60], ['Outage', 'Medium', 'Email sending delayed (provider incident)', '2026-11-04 20:15:00', 180]];
  for (const [type, sev, title, opened, mins] of old) {
    const res = new Date(opened.replace(' ', 'T') + 'Z'); res.setUTCMinutes(res.getUTCMinutes() + mins); const resolved = res.toISOString().slice(0, 19).replace('T', ' ');
    Sx({ Kind1: 'Incident', Code1: `INC-2026-${pad(incN++, 3)}`, Title1: title, Severity1: sev, Type1: type, Source1: pick(['Monitoring', 'Staff', 'Client']), OwnerUid1: pick([sa, cyb, tss]), PersonalData1: 'No', Opened1: opened, Contained1: resolved, Resolved1: resolved,
      Reviewed1: sev === 'Critical' || sev === 'High' ? addDaysT(opened, 3, '10:00:00') : null, Status1: 'Closed', Notes1: 'Root cause found and fixed; post-incident actions tracked.' });
  }
  // vulnerabilities
  const vulns = [['Critical', 'Outdated CMS plugin with known RCE on a client site', 'Open', 5], ['High', 'TLS 1.0 still enabled on legacy subdomain', 'Investigating', 12], ['Medium', 'Missing security headers on client landing page', 'Resolved', 30], ['Low', 'Verbose server banner', 'Closed', 60]];
  vulns.forEach(([sev, title, st, ago]) => Sx({ Kind1: 'Vulnerability', Title1: title, Severity1: sev, Source1: 'Monitoring', OwnerUid1: cyb, Opened1: addDaysT(TODAY, -ago, '10:00:00'), Due1: addDays(TODAY, sev === 'Critical' ? -2 : 14), Status1: st, Resolved1: ['Resolved', 'Closed'].includes(st) ? addDaysT(TODAY, -ago + 4) : null }));
  // controls (11)
  const controls = [['MFA on for every staff account (TOTP)', 'Pass'], ['Quarterly access review done', 'Pending'], ['Backups run nightly and are kept 30 days', 'Pass'], ['Restore test passed this month', 'Fail'], ['Devices: encryption, screen lock, updates, antivirus', 'Fail'],
    ['No credentials outside the ERP vault (spot check)', 'Pass'], ['Approved software list reviewed in last 3 months', 'Pass'], ['Offboarding access removed same day', 'Pass'], ['Privacy notices published', 'Pass'], ['Security training done by all staff', 'Pending'], ['Admin accounts separate from daily accounts', 'Pass']];
  controls.forEach(([title, st], k) => Sx({ Kind1: 'Control', Code1: `CTL-${pad(k + 1, 2)}`, Title1: title, OwnerUid1: k % 2 ? sa : cyb, Opened1: addDaysT(TODAY, -ri(1, 20), '10:00:00'), Due1: addDays(TODAY, 30 + k), Status1: st,
    Notes1: st === 'Fail' ? (k === 3 ? `See ${restoreFail.Code1}.` : `1 device non-compliant: ${devices[4].Name1} (no disk encryption, updates off).`) : null }));
  // maintenance (3 months)
  for (const per of ['2026-09', '2026-10', '2026-11']) {
    const items = [['Monitoring', 'Weekly uptime and error review'], ['Patch', 'OS and CMS patches applied'], ['Backup Check', 'Backup job logs checked'], ['Restore Test', 'Monthly ERP restore test']];
    if (per === '2026-10') items.push(['Vault Key Recovery', 'Vault key recovery from sealed backup'], ['Tabletop', 'Ransomware tabletop exercise']);
    for (const [type, title] of items) {
      const failed = per === '2026-11' && type === 'Restore Test';
      Sx({ Kind1: 'Maintenance', Title1: `${title} (${per})`, Type1: type, OwnerUid1: sa, Opened1: `${per}-2${ri(0, 7)} 10:00:00`, Resolved1: `${per}-28 12:00:00`, Status1: failed ? 'Failed' : 'Done', Due1: addDays(addMonths(per + '-01', 1), 27), Notes1: failed ? 'Restore incomplete: files folder missing.' : null });
    }
  }
  Sx({ Kind1: 'Maintenance', Title1: 'Yearly continuity drill (check-in) before typhoon season', Type1: 'Continuity Drill', OwnerUid1: uidOf('Chief Operating Officer'), Opened1: '2026-05-20 09:00:00', Resolved1: '2026-05-20 13:00:00', Status1: 'Done', Due1: '2027-05-15' });
  // exceptions (2)
  const ex1 = Sx({ Kind1: 'Exception', Code1: `EXC-2026-${pad(excN++, 3)}`, Title1: 'Client requires shared admin login for legacy hosting (cannot invite users)', Severity1: 'Medium', Uid1: sa, OwnerUid1: sa, ApproveUid1: cto, CLIid1: C.clients[3].CLIid1, Opened1: '2026-09-10 10:00:00',
    Due1: '2027-03-10', Status1: 'Approved', Notes1: 'Compensating: stored in vault only; rotated on every holder change; MFA on client phone.' });
  const ex2 = Sx({ Kind1: 'Exception', Code1: `EXC-2026-${pad(excN++, 3)}`, Title1: 'Allow one developer to use a personal laptop for 30 days (device on order)', Severity1: 'High', Uid1: arch, OwnerUid1: arch, Opened1: addDaysT(TODAY, -1, '10:00:00'), Due1: addDays(TODAY, 30), Status1: 'Requested',
    Notes1: 'Compensating: full-disk encryption verified, separate OS user, no client shared logins revealed on it.' });
  task('cto', { Uid1: cto, Type1: 'CEO_APPROVAL', ToSys1: 'ceo', Ref1: `cto_security_tb1:${ex2.SECid1}`, Title1: `HIGH-RISK EXCEPTION // ${ex2.Code1}: personal laptop 30 days`, AssignType1: 'CEO', Due1: addDaysT(TODAY, 2, '18:00:00'), TSKdate1: addDaysT(TODAY, -1, '10:05:00') });
  // DSRs (2; 1 forwarded to client)
  Sx({ Kind1: 'DSR', Code1: `DSR-2026-${pad(dsrN++, 3)}`, Title1: 'Former applicant asks for a copy of their data', Type1: 'Access', OwnerUid1: cyb, PersonalData1: 'Yes', Opened1: addDaysT(TODAY, -9, '10:00:00'), Due1: addDays(TODAY, 6), Status1: 'Verified', Notes1: 'Identity verified by reply from the email on file.' });
  Sx({ Kind1: 'DSR', Code1: `DSR-2026-${pad(dsrN++, 3)}`, Title1: 'End customer of a client asks to delete their record from a client CRM', Type1: 'Forwarded to Client', OwnerUid1: cyb, CLIid1: C.clients[1].CLIid1, PersonalData1: 'Yes', Opened1: addDaysT(TODAY, -15, '10:00:00'), Due1: addDays(TODAY, 0),
    Status1: 'Forwarded', Notes1: 'KAM is the processor; forwarded to the client (controller) within 2 business days.' });
  // disposal (1)
  const churned = C.contracts.find((r) => r.state === 'churned');
  Sx({ Kind1: 'Disposal', Code1: 'DSP-2026-001', Title1: `Wipe shared logins and close GHL sub-account: ${churned.client.Company1}`, CLIid1: churned.client.CLIid1, OwnerUid1: sa, ApproveUid1: cto, Opened1: addDaysT(TODAY, -25, '10:00:00'), Resolved1: addDaysT(TODAY, -20, '15:00:00'), Status1: 'Done', Due1: addDays(TODAY, -20),
    Notes1: 'Contract ended; 30-day wipe rule applied. Evidence of deletion attached.' });

  Sx({ Kind1: 'Disposal', Code1: 'DSP-2026-002', Title1: 'Dispose: Unsuccessful job applications', Type1: 'applications', OwnerUid1: cyb, ApproveUid1: null, Opened1: addDaysT(TODAY, -2, '10:00:00'), Status1: 'Requested',
    Notes1: JSON.stringify({ what: 'Unsuccessful job applications', count: 4, rule: '1 year after the decision', action: 'anonymize candidates' }) });
  // ---------------- access review 2026-Q4 (one per department head) ----------------
  ['Chief Executive Officer', 'Chief Growth Officer', 'Chief Operating Officer', 'Chief Financial Officer', 'Chief Human Resources Officer', 'Chief Technology Officer'].forEach((t, k) => {
    task('cto', { Uid1: cto, Type1: 'ACCESS_REVIEW', ToSys1: 'cto', Ref1: 'period:2026-Q4', Title1: `ACCESS REVIEW 2026-Q4 // ${t}: confirm or remove each holder`, AssignUid1: uidOf(t), Due1: '2026-12-15 18:00:00',
      Status1: k < 2 ? 'Done' : 'Open', Note1: k < 2 ? 'Reviewed: all holders confirmed; 1 removal requested.' : null, DoneUid1: k < 2 ? uidOf(t) : null, Done1: k < 2 ? addDaysT(TODAY, -k - 1, '15:00:00') : null, TSKdate1: '2026-12-01 09:00:00' });
  });

  // ---------------- audit log (~150 rows) ----------------
  const users = T.users_tb1.filter((u) => u.Utype1 !== 'CLIENT' && u.Ustats1 === 'Active');
  const sysList = ['cgo', 'coo', 'cfo', 'chro', 'cto'];
  for (let k = 0; k < 150; k++) {
    const u = users[(k * 7) % users.length]; const when = addDaysT(TODAY, -Math.floor(k / 12), pad(ri(0, 23)) + ':' + pad(ri(0, 59)) + ':00');
    const kind = k % 10;
    if (kind < 4) audit('cto', { Uid1: u.Uid1, System1: 'auth', Action1: 'LOGIN', AUDdate1: when });
    else if (kind === 4) audit('cto', { Uid1: u.Uid1, System1: 'auth', Action1: 'LOGIN_FAIL', After1: JSON.stringify({ reason: 'bad password' }), AUDdate1: when });
    else if (kind === 5) audit('cto', { Uid1: u.Uid1, System1: 'auth', Action1: 'LOGOUT', AUDdate1: when });
    else if (kind === 6) { const t = T.tasks_tb1[(k * 13) % T.tasks_tb1.length]; audit('cto', { Uid1: u.Uid1, System1: t.ToSys1 === 'ceo' ? 'cto' : t.ToSys1, Action1: 'STATUS', Ref1: `tasks_tb1:${t.TSKid1}`, Before1: JSON.stringify({ Status1: 'Open' }), After1: JSON.stringify({ Status1: t.Status1 }), AUDdate1: when }); }
    else if (kind === 7) audit('cto', { Uid1: u.Uid1, System1: sysList[k % 5], Action1: 'CREATE', Ref1: `notes_tb1:${(k % T.notes_tb1.length) + 1}`, AUDdate1: when });
    else if (kind === 8) audit('cto', { Uid1: u.Uid1, System1: sysList[k % 5], Action1: 'DOWNLOAD', Ref1: `files_tb1:${(k % T.files_tb1.length) + 1}`, AUDdate1: when });
    else audit('cto', { Uid1: u.Uid1, System1: sysList[k % 5], Action1: 'UPDATE', Ref1: `notes_tb1:${(k % T.notes_tb1.length) + 1}`, Before1: '{}', After1: '{}', AUDdate1: when });
  }
  // vault reveals (with MFA) and a burst of failed logins from one IP
  const reveal = T.cto_assets_tb1.find((a) => a.Access1 === 'Shared Login' && a.Status1 === 'Active');
  if (reveal) audit('cto', { Uid1: sa, System1: 'cto', Action1: 'REVEAL', Ref1: `cto_assets_tb1:${reveal.ASTid1}`, After1: JSON.stringify({ mfa: true }), AUDdate1: addDaysT(TODAY, -1, '22:14:00') });
  for (let k = 0; k < 6; k++) audit('cto', { Uid1: null, System1: 'auth', Action1: 'LOGIN_FAIL', After1: JSON.stringify({ username: 'admin' }), Ip1: '203.0.113.77', AUDdate1: addDaysT(TODAY, 0, '04:0' + k + ':00') });
  // SoD warning (Billing Officer holds billing.manage + billing.approve) is computed live from users_tb1; record when granted
  const billing = T.users_tb1.find((u) => (u.Upermission1 || '').includes('cfo.billing.approve') && (u.Upermission1 || '').includes('cfo.billing.manage') && u.Utype1 === 'FIN');
  if (billing) audit('cto', { Uid1: cto, System1: 'cto', Action1: 'UPDATE', Ref1: `users_tb1:${billing.Uid1}`, Before1: JSON.stringify({ added: [] }), After1: JSON.stringify({ added: ['cfo.billing.approve'], note: 'temporary cover during Finance Manager leave' }), AUDdate1: '2026-11-30 10:00:00' });
}
