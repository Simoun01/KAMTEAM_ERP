// Sample world part 2: CGO (clients, partners, deals, proposals, contracts) + CFO money.
import { T, ins, task, note, file, audit, ri, pick, chance, pad, addDays, addDaysT, addMonths, monthEnd, money, TODAY, NOW, MONTHS, PACKAGES, uidOf, d, ymd, monday } from './world.mjs';

const W1 = ['Harborview', 'Northpeak', 'Bluefin', 'Cedar Ridge', 'Golden Gate', 'Summit', 'Riverstone', 'Lakeshore', 'Pinecrest', 'Brightwater', 'Ironwood', 'Silver Oak', 'Maple Grove', 'Coastal', 'Redwood', 'Evergreen',
  'Granite', 'Sunrise', 'Westfield', 'Oakmont', 'Clearview', 'Highland', 'Stonebridge', 'Willow Creek', 'Crescent', 'Bayside', 'Meridian', 'Horizon', 'Copperline', 'Fairway', 'Trident', 'Alder', 'Juniper', 'Keystone', 'Lighthouse',
  'Mesa Verde', 'Orchard', 'Prairie', 'Quarry', 'Ridgeway', 'Sapphire', 'Timberline', 'Union Square', 'Vista', 'Wavecrest'];
const INDUSTRY = [['Healthcare & Senior Care', 'Dental'], ['Real Estate', 'Realty'], ['E-commerce', 'Supply Co.'], ['Retail', 'Outfitters'], ['Professional Services', 'Advisory'], ['Construction & Engineering', 'Builders'],
  ['Hospitality', 'Hotel'], ['Network Marketing', 'Wellness Network'], ['Other', 'Group']];
export const C = { clients: [], contracts: [], partners: [] };

export function buildGrowth() {
  const cgo = uidOf('Chief Growth Officer'); const am = [uidOf('Account Manager', 0), uidOf('Account Manager', 1)];
  const sales = [uidOf('Sales Manager'), uidOf('Sales Consultant'), uidOf('Sales Executive')];
  const coord = uidOf('Sales Coordinator'); const pc = uidOf('Partnership Coordinator'); const cfo = uidOf('Chief Financial Officer');
  // ---- services ----
  PACKAGES.forEach(([code, name, setup, monthly, div]) => ins('cgo_services_tb1', { Uid1: cgo, Code1: code, Name1: name, Setup1: money(setup), Monthly1: money(monthly), Division1: div, Active1: 1, SRVdate1: '2026-01-05 08:00:00' }));
  // ---- partners (12) ----
  const ptypes = ['Growth Partner', 'Growth Partner', 'Growth Partner', 'Growth Partner', 'Growth Partner', 'Growth Partner', 'Growth Partner', 'Growth Partner', 'Co-Growth Partner', 'Co-Growth Partner', 'Co-Growth Partner', 'Agency PTR'];
  const pnames = ['Aurora Referrals', 'Bayanihan Growth', 'Coastline Connect', 'Delta Ventures', 'Eastwind Partners', 'Fiesta Media', 'Greenleaf Consults', 'Hilltop Network', 'Islandwide Co-Growth', 'Junction Co-Growth', 'Kalayaan Co-Growth', 'Lumen Agency (white-label)'];
  ptypes.forEach((t, i) => {
    const p = ins('cgo_partners_tb1', { Uid1: pc, Code1: `KAM-PTR-${pad(i + 1, 3)}`, Name1: pnames[i], Type1: t, ParentPTRid1: t === 'Co-Growth Partner' ? (i - 7) : null, CLIid1: null,
      Contact1: `Partner contact ${i + 1}`, Email1: `partner${i + 1}@partners.example`, Phone1: '+63 917 000 ' + pad(1000 + i, 4), Verified1: i < 11 ? addDays('2026-02-02', i * 9) : null,
      Status1: i < 10 ? 'Active' : i === 10 ? 'Verified' : 'Pending', PTRdate1: addDaysT('2026-01-20', i * 9) });
    C.partners.push(p);
  });
  // ---- clients (45) ----
  for (let i = 0; i < 45; i++) {
    const [ind, suffix] = i === 0 ? INDUSTRY[0] : i === 1 ? INDUSTRY[1] : INDUSTRY[i % INDUSTRY.length];
    const company = `${W1[i]} ${suffix}`;
    const c = ins('cgo_clients_tb1', { Uid1: pick(sales), Code1: `CL-${pad(101 + i, 4)}`, Company1: company, Legal1: `${company} LLC`, RegNo1: `REG-${100000 + i * 37}`, Industry1: ind,
      Size1: pick(['Sole proprietor', '2-10', '11-50', '51-100', '100+']), Website1: `https://${W1[i].toLowerCase().replace(/\s/g, '')}.example`, Address1: `${100 + i} Main St, Suite ${i + 1}`,
      Country1: i % 7 === 0 ? 'Philippines' : 'USA', Timezone1: i % 7 === 0 ? 'Asia/Manila' : pick(['America/New_York', 'America/Chicago', 'America/Los_Angeles']), Currency1: 'USD', Tax1: null,
      Regulated1: 0, AiLimit1: null, AcctUid1: am[i % 2], PTRid1: null, Status1: 'Prospect', CLIdate1: addDaysT('2025-11-03', i * 6) });
    C.clients.push(c);
  }
  // the regulated healthcare client (KT-IT-004 sec 1): Harborview Dental
  const reg = C.clients[0]; reg.Regulated1 = 1; reg.AiLimit1 = 'Health data (HIPAA BAA): no patient data in any AI tool';
  C.clients[9].AiLimit1 = 'Contract clause 9.4: no AI-generated copy without client sign-off';
  // partner that is also a client
  C.partners[2].CLIid1 = C.clients[11].CLIid1;
  // ---- contacts (90; 2 portal users) ----
  C.clients.forEach((c, i) => {
    for (let k = 0; k < 2; k++) {
      ins('cgo_contacts_tb1', { Uid1: c.Uid1, CLIid1: c.CLIid1, Name1: k === 0 ? `Owner of ${c.Company1}` : `Ops lead at ${c.Company1}`, Title1: k === 0 ? 'Owner' : 'Operations Lead',
        Email1: `${k === 0 ? 'owner' : 'ops'}@${c.Website1.replace('https://', '')}`, Phone1: '+1 555 01' + pad(i, 2) + pad(k, 2), Channel1: pick(['Email', 'Zoom', 'Phone', 'WhatsApp']), Timezone1: c.Timezone1,
        Primary1: k === 0 ? 1 : 0, Decision1: k === 0 ? 1 : 0, Billing1: k === 1 ? 1 : 0, PortalUid1: null, CNTdate1: c.CLIdate1 });
    }
  });
  const cnt = T.cgo_contacts_tb1;
  cnt[0].PortalUid1 = T.users_tb1.find((u) => u.Uname1 === 'client.harborview').Uid1; cnt[0].Name1 = 'Marisol Vega';
  cnt[2].PortalUid1 = T.users_tb1.find((u) => u.Uname1 === 'client.northpeak').Uid1; cnt[2].Name1 = 'Trent Holloway';

  // ---- contract plans (38) ----
  // [state, package, signedDate, projectStatus]
  const plans = [];
  const recurringSigned = ['2026-01-12', '2026-01-26', '2026-02-09', '2026-02-23', '2026-03-09', '2026-03-23', '2026-04-06', '2026-04-20', '2026-05-04', '2026-05-18', '2026-06-01'];
  const pk = ['P01', 'P04', 'P03', 'P02', 'P05', 'P01', 'P04', 'P06', 'P03', 'P02', 'P04'];
  // client index 1 (Northpeak, portal) recurring P04
  recurringSigned.forEach((s, i) => plans.push({ state: 'live', pkg: pk[i], signed: s, prj: 'Recurring' }));
  const activeSigned = ['2026-06-15', '2026-07-06', '2026-07-20', '2026-08-03', '2026-08-17', '2026-08-31', '2026-09-14', '2026-09-28', '2026-10-05', '2026-10-19', '2026-11-02', '2026-11-09'];
  const apk = ['P05', 'P03', 'P04', 'P06', 'P01', 'P02', 'P05', 'P04', 'P03', 'P01', 'P06', 'P02'];
  activeSigned.forEach((s, i) => plans.push({ state: 'live', pkg: apk[i], signed: s, prj: 'Active' }));
  plans.push({ state: 'live', pkg: 'P03', signed: '2026-06-22', prj: 'Handover' });
  plans.push({ state: 'live', pkg: 'P03', signed: '2026-11-23', prj: 'Onboarding', regulated: true });
  plans.push({ state: 'live', pkg: 'P01', signed: '2026-11-25', prj: 'Onboarding' });
  plans.push({ state: 'live', pkg: 'P04', signed: '2026-12-01', prj: 'Onboarding' });
  plans.push({ state: 'churned', pkg: 'P04', signed: '2025-12-08', end: '2026-08-31' }, { state: 'churned', pkg: 'P01', signed: '2026-01-05', end: '2026-09-30' }, { state: 'churned', pkg: 'P02', signed: '2026-02-02', end: '2026-10-31' });
  plans.push({ state: 'awaiting', pkg: 'P05', signed: '2026-12-02', paid: false }, { state: 'awaiting', pkg: 'P02', signed: '2026-11-30', paid: true });
  plans.push({ state: 'compliance', pkg: 'P04' }, { state: 'compliance', pkg: 'P06' }, { state: 'sent', pkg: 'P01' });
  plans.push({ state: 'draft', pkg: 'P03' }, { state: 'draft', pkg: 'P02' }, { state: 'draft', pkg: 'P01' });
  // put the regulated client first: reorder so plan for client 0 is the regulated onboarding, client 1 is Northpeak recurring P04
  const regPlan = plans.find((p) => p.regulated); plans.splice(plans.indexOf(regPlan), 1); plans.unshift(regPlan);
  const np = plans.find((p) => p.prj === 'Recurring' && p.pkg === 'P04'); plans.splice(plans.indexOf(np), 1); plans.splice(1, 0, np);

  const referredIdx = [3, 5, 8, 12, 15, 18, 20, 24, 30, 33]; // 10 partner referrals
  plans.forEach((p, i) => {
    const c = C.clients[i]; const [code, name, setup, monthly] = PACKAGES.find((x) => x[0] === p.pkg); const srv = T.cgo_services_tb1.find((s) => s.Code1 === p.pkg);
    const owner = sales[i % 3];
    const signed = p.signed || null;
    const created = signed ? addDays(signed, -ri(25, 60)) : addDays(TODAY, -ri(10, 40));
    const referred = referredIdx.includes(i);
    const ptr = referred ? C.partners[[0, 1, 2, 3, 8, 9, 4, 5, 6, 10][referredIdx.indexOf(i)]] : null;
    let referredOn = referred ? addDays(created, -ri(1, 10)) : null;
    if (i === 33) referredOn = addDays(created, -120); // attribution older than 90 days (fails the rule)
    const won = ['live', 'churned', 'awaiting'].includes(p.state);
    const deal = ins('cgo_deals_tb1', { Uid1: owner, CLIid1: c.CLIid1, PTRid1: ptr ? ptr.PTRid1 : null, OwnerUid1: owner, Title1: `${c.Company1} – ${code}`, Type1: 'New',
      Source1: ptr ? 'Partner' : pick(['Website', 'Inbound', 'Search', 'Social', 'Outbound', 'Email', 'Referral']), Stage1: won ? 'Closed Won' : p.state === 'draft' ? 'Negotiation' : 'Negotiation',
      Value1: money(setup + monthly * 12), MRR1: money(monthly), Prob1: won ? 100 : 80, Expected1: signed || addDays(TODAY, ri(10, 40)), Closed1: won ? signed : null, LostReason1: null,
      Referred1: referredOn, WhiteLabel1: ptr && ptr.Type1 === 'Agency PTR' ? 1 : 0,
      Intake1: JSON.stringify({ businessProfile: `${c.Industry1} business, ${c.Size1} staff`, challenges: 'Inconsistent lead flow; manual follow-up', goals: 'More qualified inquiries; faster response', currentPlatforms: ['Website', 'Facebook'],
        budgetRange: '$1,000–$5,000 setup', timeline: '30–60 days', decisionMaker: 'Owner', consultation: 'Zoom', consents: { marketing: true, privacy: true }, recommendedPackage: code, discovery: 'Discovery call held; scope confirmed.' }),
      GhlRef1: `ghl_opp_${10000 + i}`, DEALdate1: created + ' 10:00:00' });
    if (ptr && !c.PTRid1) c.PTRid1 = ptr.PTRid1;
    const proStatus = won ? 'Accepted' : p.state === 'compliance' || p.state === 'sent' ? 'Accepted' : 'Accepted';
    const pro = ins('cgo_proposals_tb1', { Uid1: owner, DEALid1: deal.DEALid1, Version1: 1, Title1: `${name} for ${c.Company1}`, Summary1: `${code} ${name}: one-time setup plus monthly management.`,
      Valid1: addDays(created, 30), DiscountPct1: '0.00', Subtotal1: money(setup + monthly), Total1: money(setup + monthly), Status1: proStatus, Sent1: addDays(created, 12), Decided1: signed ? addDays(signed, -3) : addDays(created, 20), PROdate1: created + ' 11:00:00' });
    const l1 = ins('cgo_prolines_tb1', { Uid1: owner, PROid1: pro.PROid1, SRVid1: srv.SRVid1, Description1: `${code} ${name} — one-time setup`, Qty1: '1.00', Rate1: money(setup), Amount1: money(setup), Billing1: 'Setup', PLIdate1: pro.PROdate1 });
    const l2 = ins('cgo_prolines_tb1', { Uid1: owner, PROid1: pro.PROid1, SRVid1: srv.SRVid1, Description1: `${code} ${name} — monthly management`, Qty1: '1.00', Rate1: money(monthly), Amount1: money(monthly), Billing1: 'Monthly', PLIdate1: pro.PROdate1 });
    // SCOPE tasks (COO + CTO) approved before sending
    for (const sys of ['coo', 'cto']) task('cgo', { Uid1: owner, Type1: 'SCOPE', ToSys1: sys, Ref1: `cgo_proposals_tb1:${pro.PROid1}`, Title1: `SCOPE REVIEW // ${code} for ${c.Company1}`, AssignType1: sys.toUpperCase(),
      Due1: addDaysT(created, 5, '18:00:00'), Status1: 'Approved', Note1: sys === 'cto' && c.Regulated1 ? 'Feasible. Regulated client: PIA required before implementation.' : 'Scope feasible as proposed.', DoneUid1: uidOf(sys === 'coo' ? 'Chief Operating Officer' : 'Chief Technology Officer'), Done1: addDaysT(created, 3, '15:00:00'), TSKdate1: addDaysT(created, 1) });
    const status = { live: 'Signed', churned: 'Ended', awaiting: 'Signed', compliance: 'Compliance Review', sent: 'Sent', draft: 'Draft' }[p.state];
    const start = signed ? addDays(signed, 3) : addDays(TODAY, 14);
    let end = p.end || addMonths(start, 12);
    if (p.prj === 'Recurring' && ['2026-01-12', '2026-01-26', '2026-02-09'].includes(signed)) end = addDays(TODAY, [22, 41, 55][['2026-01-12', '2026-01-26', '2026-02-09'].indexOf(signed)]);
    if (p.prj === 'Recurring' && signed === '2026-02-23') end = addDays(TODAY, 58);
    const ctr = ins('cgo_contracts_tb1', { Uid1: owner, PROid1: pro.PROid1, No1: `KAM-C-2026-${pad(i + 1, 3)}`, Start1: start, End1: end, AutoRenew1: i % 3 === 0 ? 1 : 0, NoticeDays1: 30,
      Setup1: money(setup), DownPct1: '50.00', BalanceDue1: signed ? addDays(signed, 30) : p.state !== 'draft' ? addDays(start, 30) : null, MRR1: money(monthly), MonthlyStart1: signed ? addDays(signed, 30) : p.state !== 'draft' ? addDays(start, 30) : null, Total1: money(setup + monthly * 12),
      Frequency1: 'Monthly', Terms1: 15, Cadence1: i % 5 === 0 ? 'Weekly' : i % 7 === 0 ? 'Milestone' : 'Monthly',
      Order1: JSON.stringify({ acceptance: 'Client reviews within 5 business days; silence is not acceptance', revisions: 2, supportHours: 'Mon–Fri 9:00–18:00 client time', responseTarget: '1 business day',
        initialTerm: '12 months', renewal: 'Renewal review 90 days before end', cancellation: '30 days written notice', refund: 'Setup deposit non-refundable once work starts', suspension: 'After 30 days overdue',
        exit: 'Handover of access list and materials; no copies kept', ownership: 'Client owns deliverables on full payment', liability: 'Capped at fees paid in prior 3 months', law: 'Philippines; venue Makati City',
        thirdPartyCosts: 'Ad spend, hosting and subscriptions billed only when listed here', noGuarantee: 'KAM TEAM does not guarantee search rankings, AI citations, leads, sales or revenue' }),
      Signed1: signed, Status1: status, EndReason1: p.state === 'churned' ? 'Churned' : null, CTRdate1: addDaysT(signed || created, -2) });
    const rec = { ...p, client: c, deal, pro, ctr, lines: [l1, l2], setup, monthly, code, name, srv, owner, ptr, referred };
    C.contracts.push(rec);
    if (signed) {
      file('cgo', { Uid1: coord, Ref1: `cgo_contracts_tb1:${ctr.CTRid1}`, Kind1: 'Contract', Name1: `${c.Code1}_MSA_OrderForm_signed_${signed}.pdf`, FILdate1: signed + ' 16:00:00' });
      if (c.Regulated1) file('cgo', { Uid1: coord, Ref1: `cgo_contracts_tb1:${ctr.CTRid1}`, Kind1: 'DPA', Name1: `${c.Code1}_HIPAA_BAA_signed_${signed}.pdf`, FILdate1: signed + ' 16:05:00' });
    }
    // CONTRACT_REVIEW
    if (p.state !== 'draft') {
      const reviewed = p.state === 'compliance' ? null : addDaysT(signed || TODAY, -4, '14:00:00');
      task('cgo', { Uid1: owner, Type1: 'CONTRACT_REVIEW', ToSys1: 'cfo', Ref1: `cgo_contracts_tb1:${ctr.CTRid1}`, Title1: `CONTRACT REVIEW // ${ctr.No1} ${c.Company1}`, AssignType1: 'Compliance Officer',
        Due1: p.state === 'compliance' ? addDaysT(TODAY, 2, '18:00:00') : reviewed, Status1: p.state === 'compliance' ? 'Open' : 'Approved',
        Note1: p.state === 'compliance' ? null : 'Compliance: fees match packages, 50% deposit + 10% allocation clause present, balance and monthly dates set. CFO: approved.',
        DoneUid1: p.state === 'compliance' ? null : cfo, Done1: reviewed, TSKdate1: p.state === 'compliance' ? addDaysT(TODAY, -1) : addDaysT(signed || created, -6) });
    }
    // client status
    c.Status1 = p.state === 'live' ? (p.prj === 'Onboarding' || p.prj === 'Active' ? (p.prj === 'Onboarding' ? 'Onboarding' : 'Active') : 'Active') : p.state === 'churned' ? 'Former' : p.state === 'awaiting' ? 'Onboarding' : 'Prospect';
  });
  // ---- other deals (82) to reach 120: pipeline, lost, expansion, renewal ----
  const stages = ['New', 'Contacted', 'Qualified', 'Discovery', 'Proposal Sent', 'Negotiation', 'Closed Lost', 'Closed Lost', 'Closed Won'];
  const probs = { New: 5, Contacted: 10, Qualified: 25, Discovery: 40, 'Proposal Sent': 60, Negotiation: 80, 'Closed Won': 100, 'Closed Lost': 0 };
  for (let k = 0; k < 82; k++) {
    const ci = 38 + (k % 7); const c = k < 60 ? C.clients[ci] : C.clients[k % 38];
    const st = k < 60 ? stages[k % stages.length] : pick(['Closed Won', 'Closed Lost', 'Negotiation', 'Qualified']);
    const type = k < 60 ? 'New' : (k % 3 === 0 ? 'Renewal' : 'Expansion');
    const [code, name, setup, monthly] = pick(PACKAGES);
    const created = addDays('2026-04-15', ri(0, 230));
    const closed = st.startsWith('Closed') ? addDays(created, ri(14, 45)) : null;
    const owner = sales[k % 3];
    ins('cgo_deals_tb1', { Uid1: owner, CLIid1: c.CLIid1, PTRid1: null, OwnerUid1: owner, Title1: `${c.Company1} – ${type} ${code}`, Type1: type, Source1: pick(['Website', 'Inbound', 'Outbound', 'Search', 'Social', 'Email', 'Referral']),
      Stage1: st, Value1: money(type === 'Expansion' ? monthly * 6 : setup + monthly * 12), MRR1: money(monthly), Prob1: probs[st], Expected1: addDays(created, 45), Closed1: closed && closed <= TODAY ? closed : null,
      LostReason1: st === 'Closed Lost' ? pick(['Budget', 'Timing', 'Chose competitor', 'No decision', 'Scope mismatch']) : null, Referred1: null, WhiteLabel1: 0, Intake1: JSON.stringify({ recommendedPackage: code, goals: 'Grow inquiries', consents: { marketing: chance(0.7), privacy: true } }),
      GhlRef1: `ghl_opp_${20000 + k}`, DEALdate1: created + ' 10:00:00' });
    if (st === 'Closed Won' && !closed) T.cgo_deals_tb1.at(-1).Stage1 = 'Negotiation';
  }
  // duplicate lead warning: same company (client 40) twice within 12 months
  const dupClient = C.clients[40];
  const dup = ins('cgo_deals_tb1', { Uid1: sales[1], CLIid1: dupClient.CLIid1, PTRid1: null, OwnerUid1: sales[1], Title1: `${dupClient.Company1} – website inquiry (duplicate)`, Type1: 'New', Source1: 'Website', Stage1: 'Contacted', Value1: '0.00', MRR1: '0.00', Prob1: 10,
    Expected1: addDays(TODAY, 30), Closed1: null, LostReason1: null, Referred1: null, WhiteLabel1: 0, Intake1: JSON.stringify({ recommendedPackage: 'P01' }), GhlRef1: 'ghl_opp_29999', DEALdate1: addDaysT(TODAY, -6) });
  note('cgo', { Uid1: sales[1], Ref1: `cgo_deals_tb1:${dup.DEALid1}`, Type1: 'Internal', Body1: `DUPLICATE LEAD WARNING: ${dupClient.Company1} already has a deal created within the last 12 months. Attribution stays with the earlier record.`, NOTdate1: addDaysT(TODAY, -6) });
  // proposals in Scope Review (2) and Pending Discount (1)
  for (const [k, status] of [[38, 'Scope Review'], [39, 'Scope Review'], [41, 'Pending Discount']]) {
    const c = C.clients[k]; const deal = T.cgo_deals_tb1.find((x) => x.CLIid1 === c.CLIid1 && !x.Stage1.startsWith('Closed'));
    const [code, name, setup, monthly] = PACKAGES[k % 6]; const srv = T.cgo_services_tb1.find((s) => s.Code1 === code);
    const disc = status === 'Pending Discount' ? 20 : 0; const sub = setup + monthly;
    const pro = ins('cgo_proposals_tb1', { Uid1: deal.OwnerUid1, DEALid1: deal.DEALid1, Version1: 1, Title1: `${name} for ${c.Company1}`, Summary1: `${code} ${name}`, Valid1: addDays(TODAY, 21), DiscountPct1: money(disc),
      Subtotal1: money(sub), Total1: money(sub - setup * disc / 100), Status1: status, Sent1: null, Decided1: null, PROdate1: addDaysT(TODAY, -3) });
    ins('cgo_prolines_tb1', { Uid1: deal.OwnerUid1, PROid1: pro.PROid1, SRVid1: srv.SRVid1, Description1: `${code} — one-time setup`, Qty1: '1.00', Rate1: money(setup), Amount1: money(setup), Billing1: 'Setup', PLIdate1: pro.PROdate1 });
    ins('cgo_prolines_tb1', { Uid1: deal.OwnerUid1, PROid1: pro.PROid1, SRVid1: srv.SRVid1, Description1: `${code} — monthly management`, Qty1: '1.00', Rate1: money(monthly), Amount1: money(monthly), Billing1: 'Monthly', PLIdate1: pro.PROdate1 });
    if (status === 'Scope Review') for (const sys of ['coo', 'cto']) task('cgo', { Uid1: deal.OwnerUid1, Type1: 'SCOPE', ToSys1: sys, Ref1: `cgo_proposals_tb1:${pro.PROid1}`, Title1: `SCOPE REVIEW // ${code} for ${c.Company1}`, AssignType1: sys.toUpperCase(), Due1: addDaysT(TODAY, 2, '18:00:00'), TSKdate1: addDaysT(TODAY, -2) });
    else {
      // scope already approved by COO + CTO; the proposal now waits for the CFO's discount decision
      for (const sys of ['coo', 'cto']) task('cgo', { Uid1: deal.OwnerUid1, Type1: 'SCOPE', ToSys1: sys, Ref1: `cgo_proposals_tb1:${pro.PROid1}`, Title1: `SCOPE REVIEW // ${code} for ${c.Company1}`, AssignType1: sys.toUpperCase(),
        Due1: addDaysT(TODAY, -1, '18:00:00'), Status1: 'Approved', Note1: 'Scope feasible as proposed.', DoneUid1: uidOf(sys === 'coo' ? 'Chief Operating Officer' : 'Chief Technology Officer'), Done1: addDaysT(TODAY, -2, '15:00:00'), TSKdate1: addDaysT(TODAY, -3) });
      task('cgo', { Uid1: deal.OwnerUid1, Type1: 'DISCOUNT', ToSys1: 'cfo', Ref1: `cgo_proposals_tb1:${pro.PROid1}`, Title1: `DISCOUNT 20% // ${c.Company1} ${code}`, AssignType1: 'CFO', Due1: addDaysT(TODAY, 1, '18:00:00'), Note1: 'Client asked 20% off setup for a 12-month commitment.', TSKdate1: addDaysT(TODAY, -1) });
    }
  }
  // ACTIVATION tasks (cgo -> cfo): Approved for live/churned, Open for the 2 awaiting
  for (const r of C.contracts.filter((x) => ['live', 'churned', 'awaiting'].includes(x.state))) {
    const open = r.state === 'awaiting';
    r.activationTask = task('cgo', { Uid1: uidOf('Chief Growth Officer'), Type1: 'ACTIVATION', ToSys1: 'cfo', Ref1: `cgo_contracts_tb1:${r.ctr.CTRid1}`, Title1: `ACTIVATION // ${r.ctr.No1} ${r.client.Company1} (${r.code})`,
      AssignType1: 'CFO', Due1: addDaysT(r.signed, 5, '18:00:00'), Status1: open ? 'Open' : 'Approved', Note1: open ? null : 'All five checks PASS: contract, deposit invoice, payment verified, allocation recorded, ledger matched.',
      DoneUid1: open ? null : uidOf('Chief Financial Officer'), Done1: open ? null : addDaysT(r.signed, ri(2, 4), '15:00:00'), TSKdate1: r.signed + ' 17:00:00' });
  }
  // renewal review notes / client status for portal clients
  C.clients[1].Status1 = 'Active';
  return C;
}

// ============================================================================
// CFO: invoices, payments, allocation, commissions/SDT, expenses, bank, budget, rates
// ============================================================================
export function buildFinance() {
  const billing = uidOf('Billing Officer'); const coll = uidOf('Collection Officer'); const fm = uidOf('Finance Manager'); const acct = uidOf('Accountant'); const comm = uidOf('Commission Officer'); const cfo = uidOf('Chief Financial Officer');
  let invNo = 1; const overdueClients = new Set([C.contracts[5].client.CLIid1, C.contracts[14].client.CLIid1, C.contracts[19].client.CLIid1]);
  const mkInv = (r, type, period, issue, due, total, lineFrom) => {
    const inv = ins('cfo_invoices_tb1', { Uid1: billing, CTRid1: r.ctr.CTRid1, No1: `KAM-INV-2026-${pad(invNo++, 4)}`, Type1: type, Period1: period, Issue1: issue, Due1: due, Total1: money(total), Paid1: '0.00', Balance1: money(total),
      Status1: issue > TODAY ? 'Draft' : 'Sent', VoidReason1: null, ApproveUid1: issue > TODAY ? null : fm, Sent1: issue > TODAY ? null : issue, INVdate1: issue + ' 09:00:00' });
    ins('cfo_invlines_tb1', { Uid1: billing, INVid1: inv.INVid1, SRVid1: r.srv.SRVid1, Description1: type === 'Setup Deposit' ? `${r.code} ${r.name} — 50% setup deposit` : type === 'Setup Balance' ? `${r.code} ${r.name} — setup balance` : `${r.code} ${r.name} — monthly management ${period}`,
      Qty1: '1.00', Rate1: money(total), Amount1: money(total), Source1: type === 'Monthly' ? 'Monthly' : 'Setup', Ref1: `cgo_prolines_tb1:${lineFrom.PLIid1}`, ILNdate1: issue + ' 09:00:00' });
    return inv;
  };
  const pay = (inv, date, amount, method = 'Bank Transfer') => {
    if (date >= TODAY) date = addDays(TODAY, -1); // never a payment dated in the future
    const p = ins('cfo_payments_tb1', { Uid1: coll, INVid1: inv.INVid1, Paid1: date, Amount1: money(amount), Method1: method, Reference1: method === 'SDT' ? 'SDT redemption' : `TRX-${ri(100000, 999999)}`, PAYdate1: date + ' 15:00:00' });
    const paid = Number(inv.Paid1) + amount; inv.Paid1 = money(paid); inv.Balance1 = money(Number(inv.Total1) - paid);
    inv.Status1 = Number(inv.Balance1) <= 0 ? 'Paid' : 'Partially Paid'; return p;
  };
  for (const r of C.contracts.filter((x) => x.signed)) {
    const deposit = r.setup * 0.5;
    const dep = mkInv(r, 'Setup Deposit', r.signed.slice(0, 7), r.signed, addDays(r.signed, 7), deposit, r.lines[0]);
    r.depositInv = dep;
    if (r.state !== 'awaiting' || r.paid) {
      const pd = addDays(r.signed, r.state === 'awaiting' ? 3 : ri(1, 4));
      pay(dep, pd, deposit);
      ins('cfo_commissions_tb1', { Uid1: comm, INVid1: dep.INVid1, Type1: 'Marketing Allocation', PayeeUid1: null, PTRid1: null, Amount1: money(deposit * 0.10), PayAs1: 'Cash', Status1: 'Approved', Reason1: '10% of verified setup deposit (5% of setup fee)', ApproveUid1: cfo, PaidOn1: null, COMdate1: pd + ' 16:00:00' });
    }
    if (r.state === 'awaiting') continue;
    // setup balance
    if (r.ctr.BalanceDue1 <= addDays(TODAY, 10)) {
      const bal = mkInv(r, 'Setup Balance', r.ctr.BalanceDue1.slice(0, 7), addDays(r.ctr.BalanceDue1, -15), r.ctr.BalanceDue1, r.setup - deposit, r.lines[0]);
      if (r.ctr.BalanceDue1 < addDays(TODAY, -5)) pay(bal, addDays(r.ctr.BalanceDue1, ri(-3, 12)), r.setup - deposit);
    }
    // monthly invoices from MonthlyStart1 to today (every month is billed, so FINAL RECONCILIATION finds no gaps)
    const perList = []; for (let m = r.ctr.MonthlyStart1.slice(0, 7); m <= TODAY.slice(0, 7); m = addMonths(m + '-01', 1).slice(0, 7)) perList.push(m);
    for (const per of perList) {
      const issue = per + '-01';
      if (issue < r.ctr.MonthlyStart1.slice(0, 7) + '-01' || (r.ctr.End1 && issue > r.ctr.End1) || issue > TODAY) continue;
      if (addMonths(r.ctr.MonthlyStart1, 0).slice(0, 7) > per) continue;
      const inv = mkInv(r, 'Monthly', per, issue, addDays(issue, 15), r.monthly, r.lines[1]);
      const due = inv.Due1;
      if (overdueClients.has(r.client.CLIid1) && per >= '2026-09') continue; // 60+ days overdue
      if (due < addDays(TODAY, -3)) pay(inv, addDays(due, ri(-5, chance(0.2) ? 25 : 8) > 0 ? ri(-5, 20) : 0), r.monthly);
      else if (due < TODAY && chance(0.4)) pay(inv, addDays(due, -1), r.monthly);
    }
  }
  // reminder notes / promise-to-pay for the 3 overdue clients (one broken promise)
  [...overdueClients].forEach((cli, k) => {
    const inv = T.cfo_invoices_tb1.filter((i) => C.contracts.find((r) => r.ctr.CTRid1 === i.CTRid1)?.client.CLIid1 === cli && Number(i.Balance1) > 0).sort((a, b) => a.Due1.localeCompare(b.Due1))[0];
    if (!inv) return;
    note('cfo', { Uid1: coll, Ref1: `cfo_invoices_tb1:${inv.INVid1}`, Type1: 'Reminder', Body1: 'Second reminder sent by email. Client promised to pay by the date below.', Due1: k === 0 ? addDays(TODAY, -9) : addDays(TODAY, 4 + k), NOTdate1: addDaysT(TODAY, -20) });
    if (k === 0) note('cfo', { Uid1: coll, Ref1: `cfo_invoices_tb1:${inv.INVid1}`, Type1: 'Reminder', Body1: 'Promise broken: no payment received. Escalating to Account Manager.', Due1: addDays(TODAY, 2), NOTdate1: addDaysT(TODAY, -7) });
    if (k === 0) task('cfo', { Uid1: coll, Type1: 'COLLECTION', ToSys1: 'cgo', Ref1: `cfo_invoices_tb1:${inv.INVid1}`, Title1: `COLLECTION // ${inv.No1} 60+ DAYS`, AssignUid1: C.clients.find((c) => c.CLIid1 === cli).AcctUid1, Due1: addDaysT(TODAY, 3, '18:00:00'), Note1: 'Broken promise to pay. Please call the billing contact.', TSKdate1: addDaysT(TODAY, -7) });
  });
  // ---- partner commissions: 6 Outright + 2 Uni-Level (1 paid as SDT) + 1 SDT payment ----
  const refs = C.contracts.filter((r) => r.referred && r.depositInv && r.depositInv.Status1 === 'Paid' && r.ptr && r.ptr.Status1 === 'Active' && r !== C.contracts[33]).slice(0, 6);
  const statuses = ['Paid', 'Paid', 'Paid', 'Approved', 'Eligible', 'Pending'];
  refs.forEach((r, k) => {
    const dep = Number(r.depositInv.Total1); const out = dep * 0.10;
    const asSdt = r.ptr.CLIid1 ? 'SDT' : 'Cash';
    const st = asSdt === 'SDT' ? 'Paid' : statuses[k];
    ins('cfo_commissions_tb1', { Uid1: comm, INVid1: r.depositInv.INVid1, Type1: 'Outright', PayeeUid1: null, PTRid1: r.ptr.PTRid1, Amount1: money(out), PayAs1: asSdt, Status1: st, Reason1: 'Outright 10% of qualifying setup deposit',
      ApproveUid1: ['Paid', 'Approved'].includes(st) ? cfo : null, PaidOn1: st === 'Paid' ? addDays(r.depositInv.Issue1, 20) : null, COMdate1: addDaysT(r.depositInv.Issue1, 5) });
    if (r.ptr.ParentPTRid1) ins('cfo_commissions_tb1', { Uid1: comm, INVid1: r.depositInv.INVid1, Type1: 'Uni-Level', PayeeUid1: null, PTRid1: r.ptr.ParentPTRid1, Amount1: money(out * 0.05), PayAs1: 'Cash', Status1: st === 'Paid' ? 'Paid' : 'Eligible',
      Reason1: 'Uni-Level 5% of the Co-Growth Partner Outright', ApproveUid1: st === 'Paid' ? cfo : null, PaidOn1: st === 'Paid' ? addDays(r.depositInv.Issue1, 20) : null, COMdate1: addDaysT(r.depositInv.Issue1, 5) });
  });
  // SDT redemption by the partner-client (client index 11)
  const pc = C.contracts[11]; const pcInv = T.cfo_invoices_tb1.find((i) => i.CTRid1 === pc.ctr.CTRid1 && i.Type1 === 'Monthly' && Number(i.Balance1) > 0) || T.cfo_invoices_tb1.find((i) => i.CTRid1 === pc.ctr.CTRid1 && i.Type1 === 'Monthly');
  const sdtIssued = T.cfo_commissions_tb1.filter((c) => c.PayAs1 === 'SDT' && c.Status1 === 'Paid').reduce((a, c) => a + Number(c.Amount1), 0);
  if (pcInv && sdtIssued > 0) {
    if (Number(pcInv.Balance1) <= 0) { pcInv.Paid1 = '0.00'; pcInv.Balance1 = pcInv.Total1; pcInv.Status1 = 'Sent'; T.cfo_payments_tb1 = T.cfo_payments_tb1.filter((p) => p.INVid1 !== pcInv.INVid1); }
    pay(pcInv, [addDays(pcInv.Due1, -2), addDays(TODAY, -1)].sort()[0], Math.min(sdtIssued, 50), 'SDT');
  }
  // ---- expenses ----
  const cats = [['Delivery Payroll', 1, 26000], ['Admin Payroll', 0, 9500], ['Sales & Marketing', 0, 3200], ['Tools & Software', 0, 1450], ['Cloud & AI', 0, 900], ['Rent & Utilities', 0, 650],
    ['Contractors', 1, 2200], ['Client Third-Party Costs', 1, 1100], ['Taxes & Fees', 0, 1300], ['Other', 0, 300]];
  for (const per of MONTHS) {
    for (const [cat, deliv, base] of cats) {
      const amt = base * (1 + (MONTHS.indexOf(per) * 0.02)) + ri(-120, 160);
      const date = per === '2026-12' ? addDays(per + '-01', ri(1, 6)) : addDays(per + '-01', ri(3, 25));
      const payroll = cat.endsWith('Payroll');
      // December is still running; November's register is waiting on PAYROLL task (Open) for the Payroll Officer to prepare
      if (payroll && (per === '2026-12' || per === '2026-11')) continue;
      const unpaid = (per === '2026-12' && ['Tools & Software', 'Rent & Utilities', 'Contractors', 'Taxes & Fees'].includes(cat));
      const e = ins('cfo_expenses_tb1', { Uid1: acct, Period1: per, Date1: date, Category1: cat, Delivery1: deliv, Vendor1: { 'Tools & Software': 'GoHighLevel / Whop / GitHub', 'Cloud & AI': 'Anthropic / OpenAI / Google Cloud', 'Rent & Utilities': 'Co-working + internet stipends', 'Delivery Payroll': 'Payroll', 'Admin Payroll': 'Payroll' }[cat] || cat + ' vendor',
        Amount1: money(amt), Due1: unpaid ? (payroll ? addDays(TODAY, 2) : addDays(TODAY, ri(3, 25))) : null, Status1: unpaid ? (cat === 'Taxes & Fees' || payroll ? 'Scheduled' : 'Unpaid') : 'Paid',
        Notes1: payroll ? `${cat} ${per}: payroll register total (HR-verified inputs)` : `${cat} for ${per}: business purpose recorded`, EXPdate1: date + ' 10:00:00' });
      if (!payroll) file('cfo', { Uid1: acct, Ref1: `cfo_expenses_tb1:${e.EXPid1}`, Kind1: 'Other', Name1: `receipt_${cat.replace(/\W+/g, '_')}_${per}.pdf`, Class1: 'Confidential', FILdate1: date + ' 10:05:00' });
    }
    if (per === '2026-09') {
      const g = ins('cfo_expenses_tb1', { Uid1: acct, Period1: per, Date1: '2026-09-20', Category1: 'Corporate Giving', Delivery1: 0, Vendor1: 'Typhoon relief fund (community)', Amount1: '500.00', Due1: null, Status1: 'Paid', Notes1: 'Community typhoon relief donation, CFO-approved', EXPdate1: '2026-09-20 10:00:00' });
      file('cfo', { Uid1: acct, Ref1: `cfo_expenses_tb1:${g.EXPid1}`, Kind1: 'Other', Name1: 'receipt_typhoon_relief_2026-09.pdf', Class1: 'Confidential', FILdate1: '2026-09-20 10:05:00' });
      audit('cfo', { Uid1: cfo, Action1: 'APPROVE', Ref1: `cfo_expenses_tb1:${g.EXPid1}`, Before1: null, After1: JSON.stringify({ CorporateGiving: 'approved by the CFO' }), AUDdate1: '2026-09-19 16:00:00' });
    }
  }
  // ---- bank (weekly, 2 accounts): opening reserves + payments received - paid expenses, so cash and burn agree.
  // Wise receipts land in the Wise account; everything else in BPI. The small random part stands for bank charges / FX.
  const flows = (w, wise) => T.cfo_payments_tb1.filter((p) => p.Method1 !== 'SDT' && p.Paid1 >= '2026-05-01' && p.Paid1 <= w && (p.Method1 === 'Wise') === wise).reduce((a, p) => a + Math.round(Number(p.Amount1) * 100), 0);
  const spent = (w) => T.cfo_expenses_tb1.filter((e) => e.Status1 === 'Paid' && e.Date1 >= '2026-05-01' && e.Date1 <= w).reduce((a, e) => a + Math.round(Number(e.Amount1) * 100), 0);
  let fx1 = 0, fx2 = 0;
  for (let w = '2026-05-04'; w <= TODAY; w = addDays(w, 7)) {
    fx1 += Math.round(ri(-2500, 4200) / 10) * 100; fx2 += Math.round(ri(-600, 900) / 10) * 100; // same random draws as before: later sample ids do not move
    const bal1 = 300000 * 100 + flows(w, false) - spent(w) + fx1; const bal2 = 20000 * 100 + flows(w, true) + fx2;
    ins('cfo_bank_tb1', { Uid1: acct, Account1: 'BPI Operating (USD) ****4821', AsOf1: w, Balance1: (bal1 / 100).toFixed(2), BNKdate1: w + ' 09:00:00' });
    ins('cfo_bank_tb1', { Uid1: acct, Account1: 'Wise Business (USD) ****0917', AsOf1: w, Balance1: (bal2 / 100).toFixed(2), BNKdate1: w + ' 09:00:00' });
  }
  // ---- budget ----
  for (const per of MONTHS) for (const [cat, , base] of cats) ins('cfo_budget_tb1', { Uid1: fm, Period1: per, Category1: cat, Amount1: money(base * (1 + MONTHS.indexOf(per) * 0.02)), BUDdate1: '2026-04-25 09:00:00' });
  // ---- rates ----
  // fully loaded hourly cost = the division's average monthly pay / 160 h x 1.3 (benefits, equipment, overhead)
  for (const [div, rate] of [['SEARCH', 5.7], ['DIGMKT', 5.3], ['BIZSYS', 6.6], ['SOFTWARE', 9.05], ['INTSYS', 8.15], ['TECHSUP', 6.85], ['OPS', 6.45], ['GROWTH', 6], ['FIN', 6], ['HR', 5.55], ['EXEC', 24.4]]) {
    ins('cfo_rates_tb1', { Uid1: fm, Division1: div, HourlyCost1: money(rate), Effective1: '2026-01-01', RATdate1: '2026-01-02 09:00:00' });
  }
  // the awaiting contract with paid deposit also needs a ledger note
  note('cfo', { Uid1: coll, Ref1: `cfo_invoices_tb1:${C.contracts.find((r) => r.state === 'awaiting' && r.paid).depositInv.INVid1}`, Type1: 'Comment', Body1: 'Deposit matched to BPI statement line 2026-12-03, ref TRX on payment row.', NOTdate1: addDaysT(TODAY, -5) });
}
