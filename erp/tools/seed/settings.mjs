// Settings content for every system (settings_tb1). Rules are data, not code.
import { setting } from './world.mjs';

export const QA_CHECKLISTS = {
  universal: ['Scope matches the approved scope', 'Evidence is complete and opens', 'Brand is correct (Brand Pack v1.0)', 'No unsupported claims (no guarantees of rankings, leads or results)', 'No credentials or sensitive data exposed'],
  P01: ['Baseline audit recorded', 'Keyword research delivered', 'On-page SEO on the agreed page count', 'Technical SEO: schema, sitemap, indexing, internal links', 'Local SEO (if scoped)', 'GA4 and Search Console configured', 'Content accuracy', 'Handover pack complete', 'No ranking or indexing guarantee anywhere'],
  P02: ['Relevant P01 checks pass', 'AI visibility baseline: platforms, prompts, date, results', 'Entity accuracy', 'Answer optimization: no fabricated facts or citations', 'AI-oriented content', 'Roadmap delivered', 'Recurring analysis set up', 'Client report separates observed results from recommendations'],
  P03: ['Architecture traceable to scope', 'GHL configuration and user permissions', 'CRM: test lead and pipeline', 'Web and funnels: forms, links, responsive, routing', 'Automation: triggers, conditions, failure handling, duplicate prevention', 'Email/SMS: templates, consent and opt-out', 'AI integration: outputs, fallback, data handling', 'End-to-end integration test', 'Handover complete'],
  P04: ['Strategy and calendar approved', 'Copy: spelling, claims, CTA, contacts, voice', 'Graphics: dimensions, branding, legibility', 'Video: format, captions, audio rights, CTA', 'Google Ads set up as approved', 'Meta Ads set up as approved', 'Email campaigns tested', 'Integrated systems connected', 'Publishing matches the approved version', 'Analytics traceable'],
  P05: ['Requirements and acceptance criteria', 'Architecture approved by the CTO', 'UI/UX matches the approved design', 'Frontend and backend workflows', 'Database integrity', 'API success and failure handling', 'Role-based allowed and denied actions', 'Security and reliability', 'Acceptance testing', 'Deployment record'],
  P06: ['Architecture approved', 'Membership dashboards and permissions', 'Commission logic tested with known inputs and expected outputs', 'Exceptions: duplicates, reversals, rounding, eligibility', 'CRM and automation', 'Database', 'System QA', 'Acceptance and deployment', 'Client compensation system kept separate from KAM\'s Growth Partnership Program'],
};

export const WORKSTREAMS = {
  P01: { Setup: ['Search Console & GA4', 'Technical SEO audit', 'Keyword & competitor research', 'On-page (up to 10 pages)', 'Sitemap/indexing/schema', 'Internal linking', 'Final SEO report & handover'], Monthly: ['Monitoring', 'Reporting', 'Content optimization', 'Technical maintenance'] },
  P02: { Setup: ['AI visibility baseline', 'Entity & knowledge graph', 'Answer engine optimization', 'AI-oriented content', 'GEO roadmap', 'Handover'], Monthly: ['AI visibility tracking', 'Content refresh', 'Recurring analysis', 'Reporting'] },
  P03: { Setup: ['Architecture', 'GHL configuration', 'CRM & pipelines', 'Funnels & website', 'Automations', 'Email/SMS templates', 'AI integration', 'Integration testing', 'Handover & training'], Monthly: ['System maintenance', 'Automation updates', 'Reporting'] },
  P04: { Setup: ['Strategy & calendar', 'Brand assets', 'Copywriting', 'Graphics', 'Video', 'Google Ads', 'Meta Ads', 'Email campaigns', 'Analytics'], Monthly: ['Content production', 'Campaign management', 'Reporting', 'Optimization'] },
  P05: { Setup: ['Requirements', 'Architecture', 'UI/UX', 'Frontend', 'Backend', 'Database', 'API integration', 'Acceptance testing', 'Deployment'], Monthly: ['Monitoring', 'Patches', 'Backups', 'Bug fixes'] },
  P06: { Setup: ['Architecture', 'UI/UX', 'Membership system', 'Commission engine', 'CRM & automation', 'Database', 'System QA', 'Deployment'], Monthly: ['Monitoring', 'Commission run support', 'Patches', 'Reporting'] },
};

export const CLIENT_ONBOARD = [
  { group: 'Administrative', title: 'Signed agreement on file', day: 1 }, { group: 'Administrative', title: 'Approved scope confirmed', day: 1 },
  { group: 'Administrative', title: 'Payment confirmed (50% deposit verified)', day: 1 }, { group: 'Administrative', title: 'Client registered in CRM', day: 1 },
  { group: 'Administrative', title: 'Project folder created', day: 1 },
  { group: 'Business', title: 'Company profile collected', day: 2 }, { group: 'Business', title: 'Objectives collected', day: 2 }, { group: 'Business', title: 'Target market collected', day: 2 },
  { group: 'Business', title: 'Products and services collected', day: 2 }, { group: 'Business', title: 'Challenges collected', day: 2 }, { group: 'Business', title: 'Expected deliverables and KPIs agreed', day: 3 },
  { group: 'Technical & branding', title: 'Logo and brand guidelines received', day: 3 }, { group: 'Technical & branding', title: 'Website and domain access by invitation', day: 3 },
  { group: 'Technical & branding', title: 'Social permissions granted (partner access)', day: 3 }, { group: 'Technical & branding', title: 'CRM and automation access by invitation', day: 4 },
  { group: 'Technical & branding', title: 'Existing marketing materials received', day: 4 }, { group: 'Technical & branding', title: 'Integrations and data access confirmed', day: 4 },
  { group: 'Internal', title: 'PM assigned', day: 1 }, { group: 'Internal', title: 'Production team assigned', day: 4 }, { group: 'Internal', title: 'Timeline set', day: 4 },
  { group: 'Internal', title: 'Tasks delegated', day: 5 }, { group: 'Internal', title: 'QA reviewer assigned', day: 5 }, { group: 'Internal', title: 'Reporting schedule set', day: 5 },
  { group: 'Internal', title: 'Kickoff completed', day: 5 },
];

export function seedSettings() {
  // ---------- CTO / platform ----------
  setting('cto', 'it.business_hours', { days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00', tz: 'Asia/Manila', status: 'proposed' });
  setting('cto', 'auth.client_mfa', '0');
  setting('cto', 'privacy.retention', {
    leads_never_clients: { years: 2, from: 'last contact' }, unsuccessful_applications: { years: 1, from: 'hiring decision' }, client_reports_evidence: { years: 3 },
    contracts_proposals: { years: 5, from: 'contract end' }, access_records_signoffs: { years: 3, from: 'contract end' }, partner_commission_records: { years: 5, from: 'last payout' },
    security_logs_incidents: { years: 3, from: 'closure' }, employee_payroll_financial: { years: null, note: 'Per BIR/DOLE - Finance and HR to confirm (no default)' },
  });
  setting('cto', 'privacy.legal_hold', '0');
  setting('cto', 'cto.vault.client_wipe_days', '30');
  // ---------- CGO ----------
  setting('cgo', 'cgo.discount_approval_pct', '15');
  setting('cgo', 'cgo.attribution_days', '90');
  setting('cgo', 'cgo.duplicate_months', '12');
  // Contract Pack schedules: the "one-time setup" and "monthly management" items printed on proposals (no guarantees, Policy 47)
  setting('cgo', 'cgo.package_schedules', {
    P01: { setup: ['Technical SEO audit and fix list', 'Google Business Profile setup and optimization', 'Keyword and competitor research', 'On-page optimization of core pages', 'Analytics and Search Console setup'],
      monthly: ['Ongoing on-page and technical improvements', 'Local citations and profile updates', 'Content recommendations', 'Monthly ranking and traffic report'] },
    P02: { setup: ['AI search visibility audit (AEO / GEO)', 'Structured data and entity markup', 'Answer-ready content plan', 'Brand facts and citations cleanup'],
      monthly: ['AI answer and citation monitoring', 'Content updates for answer engines', 'Structured data upkeep', 'Monthly visibility report'] },
    P03: { setup: ['GHL account and pipeline setup', 'Lead capture forms and calendars', 'Automation workflows (follow-up, reminders)', 'Team training session'],
      monthly: ['Workflow maintenance and improvements', 'New automations within the agreed scope', 'Support during support hours', 'Monthly system health report'] },
    P04: { setup: ['Digital marketing audit and plan', 'Campaign and tracking setup', 'Creative templates and brand kit', 'Social media profiles setup'],
      monthly: ['Campaign management (ad spend billed separately)', 'Content calendar and posting', 'Performance optimization', 'Monthly marketing report'] },
    P05: { setup: ['Requirements and process mapping', 'Custom operations system build', 'Data migration within the agreed scope', 'User acceptance testing and training'],
      monthly: ['Hosting and maintenance', 'Bug fixes and minor changes', 'Support during support hours', 'Monthly usage and uptime report'] },
    P06: { setup: ['Integrated system design (marketing + network operations)', 'Member portal and commission rules setup (client program)', 'Integrations and data migration', 'Training and go-live support'],
      monthly: ['Platform maintenance and updates', 'Integration monitoring', 'Support during support hours', 'Monthly operations report'] },
  });
  setting('cgo', 'cgo.stage_probabilities', { New: 5, Contacted: 10, Qualified: 25, Discovery: 40, 'Proposal Sent': 60, Negotiation: 80, 'Closed Won': 100, 'Closed Lost': 0 });
  // ---------- CFO ----------
  setting('cfo', 'cfo.downpayment_pct', '50');
  setting('cfo', 'cfo.marketing_allocation_pct', '10');
  setting('cfo', 'cfo.outright_pct', '10');
  setting('cfo', 'cfo.unilevel_pct', '5');
  setting('cfo', 'cfo.staff_commission_pct', '0');
  setting('cfo', 'cfo.locked_through', '2026-10');
  setting('cfo', 'cfo.final_pay_days', '30');
  setting('cfo', 'cfo.approval_limits', '');
  setting('cfo', 'cfo.forecast', { Best: { growthPct: 6, collectionPct: 97 }, Base: { growthPct: 3, collectionPct: 92 }, Worst: { growthPct: -2, collectionPct: 80 } });
  setting('cfo', 'cfo.collection_pct', '92');
  // ---------- CHRO ----------
  setting('chro', 'chro.policy_approved', '0');
  setting('chro', 'chro.overtime_hours', '45');
  setting('chro', 'chro.count_contractors', '0');
  setting('chro', 'chro.leave_policy', { Vacation: { daysPerYear: 15, status: 'proposed' }, Sick: { daysPerYear: 15, status: 'proposed' }, Emergency: { daysPerYear: 3, status: 'proposed' }, Unpaid: { daysPerYear: null }, Holiday: { daysPerYear: null } });
  setting('chro', 'chro.checklist.onboard', [
    { title: 'Employment agreement and NDA signed', role: 'HR', kind: 'Contract' }, { title: 'Government IDs received (Restricted)', role: 'HR', kind: 'Government ID' },
    { title: 'Employee Manual acknowledgment signed', role: 'HR', kind: 'Acknowledgment' }, { title: 'IT policy acknowledgment KT-IT-001 to KT-IT-004 signed', role: 'HR', kind: 'IT Acknowledgment' },
    { title: 'Role description issued', role: 'HR' }, { title: 'Service-specific training for the division', role: 'Training Officer' }, { title: 'Privacy and security training (DPO)', role: 'CTO' },
    { title: 'Mentor assigned (professional mentoring only)', role: 'DIVMGR' }, { title: '30/60/90-day check-in scheduled', role: 'HR' },
  ]);
  setting('chro', 'chro.checklist.offboard', [
    { title: 'Handover: task status, deliverables, client handover, files', role: 'DIVMGR' }, { title: 'Company laptop and devices returned on the last working day', role: 'IT' },
    { title: 'Voluntary exit interview offered', role: 'HR' },
  ]);
  // ---------- COO ----------
  setting('coo', 'coo.checklist.client_onboard', CLIENT_ONBOARD);
  for (const [k, v] of Object.entries(WORKSTREAMS)) setting('coo', `coo.workstreams.${k}`, v);
  for (const [k, v] of Object.entries(QA_CHECKLISTS)) setting('coo', `qa.checklist.${k}`, v);
  setting('coo', 'coo.sla_hours', { Urgent: { first: 1, resolve: 8 }, High: { first: 4, resolve: 24 }, Normal: { first: 8, resolve: 72 }, Low: { first: 24, resolve: 120 } });
  setting('coo', 'coo.vague_phrases', ['seo done', 'worked on', 'worked on automation', 'did the task', 'done', 'finished', 'misc', 'various']);
  setting('coo', 'coo.timesheet_reminders', { amberDay: 'Monday', redDay: 'Wednesday' });
  setting('coo', 'coo.capacity_bands', { greenMin: 70, greenMax: 85, amberLow: 60, amberHigh: 90, hiringWeeks: 3 });
  setting('coo', 'qa.release_checklist', ['Scope', 'Defects closed or waived', 'QA clearance', 'Client acceptance (if required)', 'Release / publication', 'Records and evidence', 'Recurring owner confirmed']);
  setting('coo', 'coo.report_qa_checklist', ['Every accomplishment traces to a task and evidence', 'Completion dates are inside the period', 'Claims match the scope', 'Metrics reconcile to named sources', 'Pending work and blockers are disclosed',
    'No credentials, sensitive data or internal-only commentary', 'Personal data masked', 'Evidence links open', 'The named approver authorizes']);
  setting('coo', 'coo.playbook', {
    'Power outage': ['Flag deadlines due within 24 h to the PM', 'Move work to staff with power'],
    'Internet outage': ['Switch to hotspot', 'Hand urgent tasks to a teammate'],
    'Typhoon / flood / earthquake': ['Staff safety first (START CHECK-IN)', 'Pause client deadlines: tasks On Hold with the authorized decision', 'Tell clients within 1 business day (CLIENT_NOTICE)'],
    'Third-party outage (GHL, hosting)': ['Check the provider status page', 'Tell affected clients'],
    'Lost laptop': ['Report to the CTO within 1 hour (REPORT SECURITY INCIDENT)'],
  });
}
