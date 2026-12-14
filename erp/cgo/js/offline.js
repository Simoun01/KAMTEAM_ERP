// CGO Growth Desk - A9 offline preview handlers: every GET the CGO screens use, answered from data/mock.json
// with the same shapes as the PHP API (approximations of the server rules; nothing is ever saved).
// Money shown here is summed in integer cents for display only; the real figures are computed in SQL/PHP DECIMAL.
import { mockList, userName } from '../../shared/ui/core.js';
import { NO_GUARANTEE } from './lib.js';

const T = (db, t) => db[t] || [];
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (d, n) => { const x = new Date(String(d).slice(0, 10) + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((Date.parse(String(b).slice(0, 10)) - Date.parse(String(a).slice(0, 10))) / 86400000);
const cents = (v) => Math.round(Number(v || 0) * 100);
const dec = (c) => (c / 100).toFixed(2);
const sum = (rows, k) => dec(rows.reduce((a, r) => a + cents(r[k]), 0));
const setting = (db, k) => T(db, 'settings_tb1').find((s) => s.Key1 === k)?.Value1 ?? null;
const sjson = (db, k, d) => { try { return JSON.parse(setting(db, k)) ?? d; } catch (e) { return d; } };
const STAGES = ['New', 'Contacted', 'Qualified', 'Discovery', 'Proposal Sent', 'Negotiation', 'Closed Won', 'Closed Lost'];
const OPEN = STAGES.slice(0, 6);
const probs = (db) => ({ New: 5, Contacted: 10, Qualified: 25, Discovery: 40, 'Proposal Sent': 60, Negotiation: 80, 'Closed Won': 100, 'Closed Lost': 0, ...sjson(db, 'cgo.stage_probabilities', {}) });

// ---------- scope (SALES: own deals; ACCTMGR: own clients; CGO/CEO/deputies: all) ----------
const seesAll = (app) => ['CGO', 'CEO'].includes(app.me.Utype1) || app.can('cgo.pipeline.qualify') || !['SALES', 'ACCTMGR'].includes(app.me.Utype1);
function clientIds(db, app) {
  if (seesAll(app)) return null;
  const me = app.me.Uid1;
  if (app.me.Utype1 === 'ACCTMGR') return new Set(T(db, 'cgo_clients_tb1').filter((c) => c.AcctUid1 === me).map((c) => c.CLIid1));
  return new Set([...T(db, 'cgo_deals_tb1').filter((d) => d.OwnerUid1 === me).map((d) => d.CLIid1), ...T(db, 'cgo_clients_tb1').filter((c) => c.Uid1 === me).map((c) => c.CLIid1)]);
}
function dealOk(db, app, d) {
  if (seesAll(app)) return true;
  if (app.me.Utype1 === 'ACCTMGR') return clientIds(db, app).has(d.CLIid1);
  return d.OwnerUid1 === app.me.Uid1;
}
const cli = (db, id) => T(db, 'cgo_clients_tb1').find((c) => c.CLIid1 === Number(id)) || {};
const ptr = (db, id) => T(db, 'cgo_partners_tb1').find((p) => p.PTRid1 === Number(id)) || null;
const srv = (db, id) => T(db, 'cgo_services_tb1').find((s) => s.SRVid1 === Number(id)) || {};
const deals = (db, app) => T(db, 'cgo_deals_tb1').filter((d) => dealOk(db, app, d));
const lastTouch = (db, d) => {
  const ref = 'cgo_deals_tb1:' + d.DEALid1;
  const ts = [d.DEALdate1, ...T(db, 'notes_tb1').filter((n) => n.Ref1 === ref).map((n) => n.NOTdate1), ...T(db, 'audit_tb1').filter((a) => a.Ref1 === ref).map((a) => a.AUDdate1)].filter(Boolean).sort();
  return ts.pop();
};
const pkgOf = (d) => { try { return JSON.parse(d.Intake1 || '{}').recommendedPackage || null; } catch (e) { return null; } };
const dealRow = (db, d) => { const c = cli(db, d.CLIid1); const p = ptr(db, d.PTRid1); return { ...d, Company1: c.Company1, ClientCode: c.Code1, OwnerName: userName(db, d.OwnerUid1), PartnerCode: p?.Code1 ?? null, Package1: pkgOf(d), idleDays: daysBetween(lastTouch(db, d), today()) }; };
const contracts = (db) => T(db, 'vw_contracts1');
const tasksOf = (db, ref, type) => T(db, 'tasks_tb1').filter((t) => t.Ref1 === ref && (!type || t.Type1 === type));
const latest = (db, ref, type) => tasksOf(db, ref, type).sort((a, b) => a.TSKid1 - b.TSKid1).pop() || null;

function attribution(db, d) {
  if (!d.PTRid1) return null;
  const p = ptr(db, d.PTRid1); const days = Number(setting(db, 'cgo.attribution_days') || 90);
  const end = d.Closed1 || today();
  const earlier = T(db, 'cgo_deals_tb1').some((x) => x.CLIid1 === d.CLIid1 && x.DEALid1 !== d.DEALid1 && x.DEALdate1 < (d.Referred1 || d.DEALdate1) && x.DEALdate1 >= addDays(d.Referred1 || d.DEALdate1, -365));
  const rules = [
    { rule: 'Partner is Active', ok: p?.Status1 === 'Active', detail: p ? `${p.Code1} is ${p.Status1}` : 'Partner not found' },
    { rule: 'Deal has a referral date (Referred1)', ok: !!d.Referred1, detail: d.Referred1 || 'No referral date recorded' },
    { rule: `Closes within ${days} days of the referral`, ok: !!d.Referred1 && daysBetween(d.Referred1, end) <= days, detail: d.Referred1 ? `${daysBetween(d.Referred1, end)} days` : 'n/a' },
    { rule: 'No earlier CRM record for the client in 12 months', ok: !earlier, detail: earlier ? 'Earlier deal found' : 'None' },
    { rule: 'Not the partner’s own client record', ok: !p || p.CLIid1 !== d.CLIid1, detail: p && p.CLIid1 === d.CLIid1 ? 'Self-referral' : 'OK' },
  ];
  const valid = rules.every((r) => r.ok);
  return { valid, label: valid ? 'ATTRIBUTED' : 'NOT ATTRIBUTED', rules };
}

function proposal(db, id) {
  const p = T(db, 'cgo_proposals_tb1').find((x) => x.PROid1 === Number(id)); const d = T(db, 'cgo_deals_tb1').find((x) => x.DEALid1 === p.DEALid1) || {}; const c = cli(db, d.CLIid1);
  const lines = T(db, 'cgo_prolines_tb1').filter((l) => l.PROid1 === p.PROid1 && Number(l.Qty1) > 0).map((l) => ({ ...l, SrvCode: srv(db, l.SRVid1).Code1 ?? null, SrvName: srv(db, l.SRVid1).Name1 ?? null }));
  const setup = lines.filter((l) => l.Billing1 === 'Setup'); const mrr = lines.filter((l) => l.Billing1 === 'Monthly'); const other = lines.filter((l) => !['Setup', 'Monthly'].includes(l.Billing1));
  const sc = cents(sum(setup, 'Amount1')); const disc = Math.round(sc * Number(p.DiscountPct1 || 0) / 100);
  return { ...p, DealTitle: d.Title1, DealStage: d.Stage1, OwnerUid1: d.OwnerUid1, CLIid1: d.CLIid1, DealType: d.Type1, Company1: c.Company1, ClientCode: c.Code1, Regulated1: c.Regulated1, AiLimit1: c.AiLimit1, Legal1: c.Legal1, Country1: c.Country1, Currency1: c.Currency1,
    lines, money: { setup: dec(sc), mrr: sum(mrr, 'Amount1'), other: sum(other, 'Amount1') }, discountAmount: dec(disc), setupAfterDiscount: dec(sc - disc), deposit: dec(Math.round((sc - disc) / 2)), noGuarantee: NO_GUARANTEE };
}

function contract(db, id, app) {
  const k = contracts(db).find((x) => x.CTRid1 === Number(id)); const raw = T(db, 'cgo_contracts_tb1').find((x) => x.CTRid1 === k.CTRid1) || {};
  const c = cli(db, k.CLIid1); const pr = T(db, 'cgo_proposals_tb1').find((x) => x.PROid1 === k.PROid1) || {};
  const ref = 'cgo_contracts_tb1:' + k.CTRid1; let order = {}; try { order = JSON.parse(raw.Order1 || '{}'); } catch (e) { /* none */ }
  const files = [...new Set(T(db, 'files_tb1').filter((f) => f.Ref1 === ref).map((f) => f.Kind1 || f.Type1))];
  const review = latest(db, ref, 'CONTRACT_REVIEW'); const activation = latest(db, ref, 'ACTIVATION');
  const signGaps = [!files.includes('Contract') ? 'Upload the signed Contract file' : null, c.Regulated1 && !files.includes('DPA') ? 'Upload the DPA (regulated client)' : null].filter(Boolean);
  const pm = proposal(db, k.PROid1);
  return { ...raw, ...k, Regulated1: c.Regulated1, AiLimit1: c.AiLimit1, ClientCode: c.Code1, ClientStatus: c.Status1, ProVersion: pr.Version1, ProTitle: pr.Title1, ProStatus: pr.Status1, OwnerName: userName(db, k.OwnerUid1),
    order, lines: pm.lines, discountPct: pr.DiscountPct1, deposit: pm.deposit, review, activation, files, gaps: [], signGaps, awaiting: k.Status1 === 'Signed' && activation?.Status1 === 'Open',
    checklist: [{ label: 'Lead record complete', ok: true }, { label: 'Proposal accepted', ok: pr.Status1 === 'Accepted' }, { label: 'Compliance review approved', ok: review?.Status1 === 'Approved' }, { label: 'Signed contract on file', ok: files.includes('Contract') }, { label: 'Deposit invoice issued', ok: T(db, 'cfo_invoices_tb1').some((i) => i.CTRid1 === k.CTRid1) }],
    invoices: T(db, 'cfo_invoices_tb1').filter((i) => i.CTRid1 === k.CTRid1).map((i) => ({ INVid1: i.INVid1, No1: i.No1, Type1: i.Type1, Period1: i.Period1, Issue1: i.Issue1, Due1: i.Due1, Total1: i.Total1, Paid1: i.Paid1, Balance1: i.Balance1, Status1: i.Status1 })),
    renewalDeal: null, daysLeft: k.End1 ? daysBetween(today(), k.End1) : null, canSign: app.can('cgo.contracts.sign'), canManage: app.can('cgo.contracts.manage') };
}

function statement(db, id) {
  const rows = T(db, 'cfo_commissions_tb1').filter((m) => m.PTRid1 === Number(id) && ['Outright', 'Uni-Level'].includes(m.Type1) && m.Status1 !== 'Rejected').map((m) => {
    const i = T(db, 'cfo_invoices_tb1').find((x) => x.INVid1 === m.INVid1) || {}; const k = contracts(db).find((x) => x.CTRid1 === i.CTRid1) || {};
    return { ...m, InvoiceNo: i.No1, Company1: k.Company1, Amount1: ['Approved', 'Paid'].includes(m.Status1) ? m.Amount1 : null };
  });
  return { rows, totals: { approved: sum(rows.filter((r) => r.Amount1 !== null), 'Amount1'), paid: sum(rows.filter((r) => r.Status1 === 'Paid'), 'Amount1'), pending: rows.filter((r) => r.Amount1 === null).length } };
}

function forecastWindow(db, app, from, to) {
  const ds = deals(db, app); const pr = probs(db);
  const won = ds.filter((d) => d.Stage1 === 'Closed Won' && String(d.Closed1).slice(0, 7) >= from && String(d.Closed1).slice(0, 7) <= to);
  const open = ds.filter((d) => OPEN.includes(d.Stage1) && String(d.Expected1).slice(0, 7) >= from && String(d.Expected1).slice(0, 7) <= to);
  const w = open.reduce((a, d) => a + Math.round(cents(d.Value1) * (pr[d.Stage1] ?? 0) / 100), 0);
  const t = T(db, 'targets_tb1').filter((x) => x.Pillar1 === 'cgo' && x.Metric1 === 'NetNewRev1' && x.Period1 >= from && x.Period1 <= to);
  return { from, to, won: sum(won, 'Value1'), target: t.length ? sum(t, 'Target1') : null, forecast: dec(cents(sum(won, 'Value1')) + w), weighted: dec(w), open: sum(open, 'Value1'), n: open.length };
}
const ym = (d, n) => { const x = new Date(d.slice(0, 7) + '-01T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() + n); return x.toISOString().slice(0, 7); };

// Growth Partner term sample (offline preview only): Active partners are Basic with 90 days left.
const sampleExp = () => new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 19).replace('T', ' ');
const sampleTerm = (x) => (x.Status1 === 'Active'
  ? { Tier1: 'Basic', Expires1: sampleExp(), Kyc1: 'None', term: { tier: 'Basic', state: 'active', activated: '2026-12-11 09:00:00', expires: sampleExp(), graceEnds: null, graceDays: 7, daysLeft: 90, graceLeft: null, notice: null, planFee: '100.00' } }
  : { Tier1: null, Expires1: null, Kyc1: 'None', term: { tier: null, state: 'none', activated: null, expires: null, graceEnds: null, graceDays: null, daysLeft: null, graceLeft: null, notice: null, planFee: '100.00' } });

export const OFFLINE = {
  // ---------- clients ----------
  'clients.options': (db) => ({
    industries: [...new Set(T(db, 'cgo_clients_tb1').map((c) => c.Industry1))], sizes: [...new Set(T(db, 'cgo_clients_tb1').map((c) => c.Size1))], statuses: ['Prospect', 'Onboarding', 'Active', 'Paused', 'Former'],
    channels: ['Email', 'Phone', 'Zoom', 'WhatsApp', 'Viber'], sources: [...new Set(T(db, 'cgo_deals_tb1').map((d) => d.Source1))], stages: STAGES, dealTypes: ['New', 'Expansion', 'Renewal'], lostReasons: ['Budget', 'Timing', 'Competitor', 'No decision', 'Scope fit', 'Unresponsive', 'Price', 'Other'],
    acctMgrs: T(db, 'users_tb1').filter((u) => u.Utype1 === 'ACCTMGR').map((u) => ({ Uid1: u.Uid1, Unamefull1: u.Unamefull1 })),
    owners: T(db, 'users_tb1').filter((u) => ['SALES', 'CGO'].includes(u.Utype1) && u.Ustats1 === 'Active').map((u) => ({ Uid1: u.Uid1, Unamefull1: u.Unamefull1 })),
    services: T(db, 'cgo_services_tb1').filter((s) => s.Active1).map(({ SRVid1, Code1, Name1, Setup1, Monthly1, Division1, Active1 }) => ({ SRVid1, Code1, Name1, Setup1, Monthly1, Division1, Active1 })),
    partners: T(db, 'cgo_partners_tb1').filter((p) => p.Status1 !== 'Inactive').map(({ PTRid1, Code1, Name1, Type1, Status1 }) => ({ PTRid1, Code1, Name1, Type1, Status1 })), probabilities: probs(db),
  }),
  'clients.list': (db, p, app) => {
    const ids = clientIds(db, app);
    const rows = T(db, 'cgo_clients_tb1').filter((c) => !ids || ids.has(c.CLIid1)).map((c) => ({ CLIid1: c.CLIid1, Code1: c.Code1, Company1: c.Company1, Industry1: c.Industry1, Country1: c.Country1, Status1: c.Status1, Regulated1: c.Regulated1, AcctUid1: c.AcctUid1,
      AcctName: userName(db, c.AcctUid1), PartnerCode: ptr(db, c.PTRid1)?.Code1 ?? null, mrr: sum(contracts(db).filter((k) => k.CLIid1 === c.CLIid1 && k.Status1 === 'Signed'), 'MRR1'), openDeals: T(db, 'cgo_deals_tb1').filter((d) => d.CLIid1 === c.CLIid1 && OPEN.includes(d.Stage1)).length })).reverse();
    return mockList(rows, p, { search: ['Company1', 'Code1'], filters: { Status1: 'Status1', Industry1: 'Industry1' }, sortable: { company: 'Company1', code: 'Code1', status: 'Status1' } });
  },
  'clients.get': (db, p, app) => {
    const c = cli(db, p.id); const pt = ptr(db, c.PTRid1); const full = app.me.Utype1 !== 'SALES' || seesAll(app);
    const inv = T(db, 'cfo_invoices_tb1').filter((i) => contracts(db).some((k) => k.CTRid1 === i.CTRid1 && k.CLIid1 === c.CLIid1));
    return { ...c, AcctName: userName(db, c.AcctUid1), PartnerName: pt?.Name1 ?? null, PartnerCode: pt?.Code1 ?? null,
      contacts: T(db, 'cgo_contacts_tb1').filter((x) => x.CLIid1 === c.CLIid1).map((x) => ({ ...x, PortalLogin: x.PortalUid1 ? T(db, 'users_tb1').find((u) => u.Uid1 === x.PortalUid1)?.Uname1 : null, PortalTask: null })),
      deals: T(db, 'cgo_deals_tb1').filter((d) => d.CLIid1 === c.CLIid1 && dealOk(db, app, d)).map((d) => ({ ...d, OwnerName: userName(db, d.OwnerUid1) })),
      proposals: T(db, 'cgo_proposals_tb1').filter((x) => T(db, 'cgo_deals_tb1').some((d) => d.DEALid1 === x.DEALid1 && d.CLIid1 === c.CLIid1)),
      contracts: contracts(db).filter((k) => k.CLIid1 === c.CLIid1), partner: pt, isPartner: T(db, 'cgo_partners_tb1').find((x) => x.CLIid1 === c.CLIid1) || null,
      delivery: full ? T(db, 'coo_projects_tb1').filter((x) => x.CLIid1 === c.CLIid1).map((x) => ({ ...x, PmName: userName(db, x.PmUid1) })) : null,
      billing: full ? { summary: { invoices: inv.length, billed: sum(inv, 'Total1'), paid: sum(inv, 'Paid1'), balance: sum(inv, 'Balance1'), overdue: sum(inv.filter((i) => i.Due1 < today() && cents(i.Balance1) > 0), 'Balance1') }, invoices: inv } : null,
      portalReady: ['Onboarding', 'Active', 'Paused'].includes(c.Status1) };
  },
  'clients.dupcheck': (db, p) => ({ matches: T(db, 'cgo_clients_tb1').filter((c) => p.Company1 && String(c.Company1).toLowerCase() === String(p.Company1).toLowerCase()).map(({ CLIid1, Code1, Company1, Status1 }) => ({ CLIid1, Code1, Company1, Status1 })) }),
  // ---------- pipeline ----------
  'pipeline.board': (db, p, app) => {
    const pr = probs(db); const all = deals(db, app).map((d) => dealRow(db, d));
    const shown = all.filter((d) => OPEN.includes(d.Stage1) || String(d.Closed1) >= addDays(today(), -30));
    const summary = Object.fromEntries(STAGES.map((s) => { const r = shown.filter((d) => d.Stage1 === s); return [s, { n: r.length, value: sum(r, 'Value1'), weighted: dec(r.reduce((a, d) => a + Math.round(cents(d.Value1) * (pr[s] ?? 0) / 100), 0)) }]; }));
    return { stages: STAGES, deals: shown, summary, probabilities: pr };
  },
  'pipeline.list': (db, p, app) => mockList(deals(db, app).map((d) => dealRow(db, d)).reverse(), p, { search: ['Title1', 'Company1'], filters: { Stage1: 'Stage1', Source1: 'Source1', Type1: 'Type1', OwnerUid1: 'OwnerUid1', Package1: 'Package1' }, sortable: { value: 'Value1', expected: 'Expected1', stage: 'Stage1', created: 'DEALdate1' } }),
  'pipeline.get': (db, p, app) => {
    const d = T(db, 'cgo_deals_tb1').find((x) => x.DEALid1 === Number(p.id)); const c = cli(db, d.CLIid1); const pt = ptr(db, d.PTRid1);
    let intake = {}; try { intake = JSON.parse(d.Intake1 || '{}'); } catch (e) { /* none */ }
    return { ...dealRow(db, d), Industry1: c.Industry1, AcctUid1: c.AcctUid1, Regulated1: c.Regulated1, ClientStatus: c.Status1, PartnerName: pt?.Name1 ?? null, PartnerStatus: pt?.Status1 ?? null, intake,
      proposals: T(db, 'cgo_proposals_tb1').filter((x) => x.DEALid1 === d.DEALid1), contracts: contracts(db).filter((k) => k.DEALid1 === d.DEALid1), attribution: attribution(db, d),
      duplicates: T(db, 'cgo_deals_tb1').filter((x) => x.CLIid1 === d.CLIid1 && x.DEALid1 !== d.DEALid1 && x.DEALdate1 >= addDays(d.DEALdate1, -365)).map((x) => ({ ...x, OwnerName: userName(db, x.OwnerUid1) })),
      contacts: T(db, 'cgo_contacts_tb1').filter((x) => x.CLIid1 === d.CLIid1), canQualify: app.can('cgo.pipeline.qualify') };
  },
  'pipeline.forecast': (db, p, app) => { const m = today().slice(0, 7); const q0 = `${m.slice(0, 4)}-${String(Math.floor((Number(m.slice(5)) - 1) / 3) * 3 + 1).padStart(2, '0')}`;
    return { thisMonth: forecastWindow(db, app, m, m), nextMonth: forecastWindow(db, app, ym(m, 1), ym(m, 1)), quarter: forecastWindow(db, app, q0, ym(q0, 2)), scoped: !seesAll(app) }; },
  // ---------- proposals ----------
  'proposals.list': (db, p, app) => mockList(T(db, 'cgo_proposals_tb1').map((x) => { const d = T(db, 'cgo_deals_tb1').find((y) => y.DEALid1 === x.DEALid1) || {}; return { ...x, _ok: dealOk(db, app, d), Company1: cli(db, d.CLIid1).Company1, CLIid1: d.CLIid1, OwnerName: userName(db, d.OwnerUid1), CTRid1: contracts(db).find((k) => k.PROid1 === x.PROid1)?.CTRid1 ?? null }; })
    .filter((x) => x._ok).reverse(), p, { search: ['Title1', 'Company1'], filters: { Status1: 'Status1' }, sortable: { created: 'PROdate1', total: 'Total1', status: 'Status1' } }),
  'proposals.get': (db, p, app) => {
    const x = proposal(db, p.id); const ref = 'cgo_proposals_tb1:' + x.PROid1;
    const scope = (sys) => tasksOf(db, ref, 'SCOPE').filter((t) => t.ToSys1 === sys).pop() || null;
    return { ...x, reviews: { scope: { coo: scope('coo'), cto: scope('cto') }, discount: latest(db, ref, 'DISCOUNT') }, discountThreshold: setting(db, 'cgo.discount_approval_pct') || '15',
      needsDiscountApproval: Number(x.DiscountPct1) > Number(setting(db, 'cgo.discount_approval_pct') || 15), contract: contracts(db).find((k) => k.PROid1 === x.PROid1) || null,
      versions: T(db, 'cgo_proposals_tb1').filter((y) => y.DEALid1 === x.DEALid1).map(({ PROid1, Version1, Status1, Total1 }) => ({ PROid1, Version1, Status1, Total1 })), canEdit: x.Status1 === 'Draft' && (x.OwnerUid1 === app.me.Uid1 || app.me.Utype1 === 'CGO') };
  },
  'proposals.print': (db, p) => {
    const x = proposal(db, p.id); const sch = sjson(db, 'cgo.package_schedules', {});
    return { ...x, Address1: null, schedules: [...new Set(x.lines.map((l) => l.SrvCode).filter(Boolean))].map((code) => ({ code, name: T(db, 'cgo_services_tb1').find((s) => s.Code1 === code)?.Name1, ...(sch[code] || { setup: [], monthly: [] }) })), preparedBy: userName(db, x.OwnerUid1) };
  },
  'services.list': (db) => T(db, 'cgo_services_tb1').map((s) => ({ ...s, Deposit1: dec(Math.round(cents(s.Setup1) / 2)), Year1: dec(cents(s.Setup1) + cents(s.Monthly1) * 12), proposals: T(db, 'cgo_prolines_tb1').filter((l) => l.SRVid1 === s.SRVid1 && l.Billing1 === 'Setup').length,
    live: T(db, 'coo_projects_tb1').filter((x) => x.Package1 === s.Code1 && !['Closed', 'Cancelled'].includes(x.Status1)).length })),
  // ---------- contracts ----------
  'contracts.list': (db, p, app) => {
    const ids = clientIds(db, app); let rows = contracts(db).filter((k) => !ids || ids.has(k.CLIid1)).map((k) => ({ ...k, Cadence1: T(db, 'cgo_contracts_tb1').find((c) => c.CTRid1 === k.CTRid1)?.Cadence1, daysLeft: k.End1 ? daysBetween(today(), k.End1) : null, AcctName: userName(db, k.AcctUid1) })).reverse();
    if (p.view === 'live') rows = rows.filter((k) => k.Status1 === 'Signed'); else if (p.view === 'awaiting') rows = rows.filter((k) => k.Status1 === 'Signed' && k.Activation1 === 'Open'); else if (p.view === 'pipeline') rows = rows.filter((k) => !['Signed', 'Ended', 'Cancelled'].includes(k.Status1));
    return mockList(rows, p, { search: ['No1', 'Company1'], filters: { Status1: 'Status1' }, sortable: { no: 'No1', end: 'End1', total: 'Total1' } });
  },
  'contracts.get': (db, p, app) => contract(db, p.id, app),
  'contracts.renewals': (db, p, app) => { const ids = clientIds(db, app); return contracts(db).filter((k) => k.Status1 === 'Signed' && k.End1 && (!ids || ids.has(k.CLIid1))).map((k) => ({ CTRid1: k.CTRid1, No1: k.No1, CLIid1: k.CLIid1, Company1: k.Company1, End1: k.End1, MRR1: k.MRR1, Total1: k.Total1, AcctName: userName(db, k.AcctUid1), daysLeft: daysBetween(today(), k.End1),
    AutoRenew1: T(db, 'cgo_contracts_tb1').find((c) => c.CTRid1 === k.CTRid1)?.AutoRenew1, NoticeDays1: T(db, 'cgo_contracts_tb1').find((c) => c.CTRid1 === k.CTRid1)?.NoticeDays1,
    renewalDeal: T(db, 'cgo_deals_tb1').find((d) => d.CLIid1 === k.CLIid1 && d.Type1 === 'Renewal' && OPEN.includes(d.Stage1))?.DEALid1 ?? null })).filter((k) => k.daysLeft >= 0 && k.daysLeft <= 90).map((k) => ({ ...k, bucket: k.daysLeft <= 30 ? 30 : k.daysLeft <= 60 ? 60 : 90 })).sort((a, b) => a.daysLeft - b.daysLeft); },
  // ---------- partners ----------
  'partners.list': (db, p) => mockList(T(db, 'cgo_partners_tb1').map((x) => ({ ...x, ...sampleTerm(x), term: x.Status1 === 'Active' ? 'active' : 'none', portal: 0, SponsorCode: ptr(db, x.ParentPTRid1)?.Code1 ?? null, ClientCompany: x.CLIid1 ? cli(db, x.CLIid1).Company1 : null,
    referrals: T(db, 'cgo_deals_tb1').filter((d) => d.PTRid1 === x.PTRid1).length, won: T(db, 'cgo_deals_tb1').filter((d) => d.PTRid1 === x.PTRid1 && d.Stage1 === 'Closed Won').length })), p, { search: ['Code1', 'Name1'], filters: { Status1: 'Status1', Type1: 'Type1' }, sortable: { code: 'Code1', name: 'Name1', type: 'Type1', status: 'Status1', referrals: 'referrals' } }),
  'partners.get': (db, p, app) => {
    const x = ptr(db, p.id); const s = ptr(db, x.ParentPTRid1); const c = x.CLIid1 ? cli(db, x.CLIid1) : {};
    const MOVES = { Pending: { Verified: 'cgo.partners.verify', Inactive: 'cgo.partners.manage' }, Verified: { Active: 'cgo.partners.manage', Inactive: 'cgo.partners.manage' }, Active: { Inactive: 'cgo.partners.manage' }, Inactive: { Active: 'cgo.partners.verify' } };
    return { ...x, SponsorCode: s?.Code1 ?? null, SponsorName: s?.Name1 ?? null, ClientCode: c.Code1 ?? null, ClientCompany: c.Company1 ?? null, CreatedBy: userName(db, x.Uid1),
      referrals: T(db, 'cgo_deals_tb1').filter((d) => d.PTRid1 === x.PTRid1).map((d) => { const a = attribution(db, d); return { DEALid1: d.DEALid1, Title1: d.Title1, Company1: cli(db, d.CLIid1).Company1, Stage1: d.Stage1, Value1: d.Value1, Referred1: d.Referred1, Closed1: d.Closed1, WhiteLabel1: d.WhiteLabel1, OwnerName: userName(db, d.OwnerUid1), ...a }; }),
      coGrowth: T(db, 'cgo_partners_tb1').filter((y) => y.ParentPTRid1 === x.PTRid1).map(({ PTRid1, Code1, Name1, Status1 }) => ({ PTRid1, Code1, Name1, Status1 })), statement: statement(db, x.PTRid1),
      moves: Object.entries(MOVES[x.Status1] || {}).filter(([, perm]) => app.can(perm)).map(([k]) => k),
      ...sampleTerm(x), ledger: x.Status1 === 'Active' ? [{ PTMid1: 1, Kind1: 'Activation', Tier1: 'Basic', Status1: 'Applied', Before1: null, After1: sampleExp(), Amount1: '0.00', Note1: 'Basic term: 3 months from activation', PTMdate1: '2026-12-11 09:00:00' }] : [],
      kycFiles: [], KycBy: null, portalTask: null, payouts: [], canUnlimited: false };
  },
  // VIEW TREE from the mock partners: no main account in mock.json, so an invented KAM-PTR-000 sits on top of the parentless ones.
  'partners.tree': (db, p) => {
    const all = T(db, 'cgo_partners_tb1');
    const node = (x, lv) => { const kids = all.filter((y) => y.ParentPTRid1 === x.PTRid1 && y !== x).sort((m, n) => String(m.Code1).localeCompare(n.Code1)).map((y) => node(y, lv + 1));
      return { id: x.PTRid1, code: x.Code1, name: x.Name1, type: x.Type1, status: x.Status1, tier: x.Tier1 || (x.Status1 === 'Active' ? 'Basic' : null), state: x.Status1 === 'Active' ? 'active' : 'none', main: !!x.main, level: lv,
        below: kids.reduce((s, k) => s + 1 + k.below, 0), children: kids }; };
    if (p.id) return { tree: node(ptr(db, p.id), 0) };
    const main = { PTRid1: 0, Code1: 'KAM-PTR-000', Name1: 'KAM TEAM - Main Account (Internal)', Type1: 'Growth Partner', Status1: 'Active', Tier1: 'Unlimited', main: true };
    const tree = node(main, 0);
    const kids = all.filter((y) => !y.ParentPTRid1).map((y) => node(y, 1));
    return { tree: { ...tree, children: kids, below: kids.reduce((s, k) => s + 1 + k.below, 0) } };
  },
  'partners.statement': (db, p) => { const x = ptr(db, p.id); const s = ptr(db, x.ParentPTRid1); return { partner: { PTRid1: x.PTRid1, Code1: x.Code1, Name1: x.Name1, Type1: x.Type1, Status1: x.Status1, Verified1: x.Verified1, SponsorCode: s?.Code1 ?? null, SponsorName: s?.Name1 ?? null }, printed: today(), ...statement(db, x.PTRid1) }; },
  // ---------- overview ----------
  'overview.daily': (db, p, app) => {
    const d0 = today(); const ds = deals(db, app); const wk = addDays(d0, 7);
    return { date: d0, newLeads: ds.filter((d) => String(d.DEALdate1).startsWith(d0)).map((d) => dealRow(db, d)), moves: [],
      followUps: T(db, 'notes_tb1').filter((n) => n.Type1 === 'Follow-up' && n.Due1 && String(n.Due1).slice(0, 10) <= d0 && String(n.Ref1).startsWith('cgo_deals_tb1:')).map((n) => ({ ...n, Author: userName(db, n.Uid1) })),
      closingThisWeek: ds.filter((d) => OPEN.includes(d.Stage1) && d.Expected1 >= d0 && d.Expected1 <= wk).map((d) => dealRow(db, d)), overdueExpected: ds.filter((d) => OPEN.includes(d.Stage1) && d.Expected1 < d0).length,
      referrals: ds.filter((d) => d.PTRid1 && d.Referred1 === d0).map((d) => dealRow(db, d)), signedToday: contracts(db).filter((k) => k.Signed1 === d0),
      awaitingActivation: contracts(db).filter((k) => k.Status1 === 'Signed' && k.Activation1 === 'Open').map((k) => ({ CTRid1: k.CTRid1, No1: k.No1, Company1: k.Company1, Signed1: k.Signed1, days: daysBetween(k.Signed1, d0) })) };
  },
  'overview.weekly': (db, p, app) => {
    const t = new Date(today() + 'T00:00:00Z'); const from = addDays(today(), -((t.getUTCDay() + 6) % 7)); const to = addDays(from, 6); const ds = deals(db, app); const pr = probs(db);
    const inW = (v) => v && String(v).slice(0, 10) >= from && String(v).slice(0, 10) <= to; const created = ds.filter((d) => inW(d.DEALdate1));
    const src = {}; for (const d of created) src[d.Source1] = (src[d.Source1] || 0) + 1;
    return { from, to, bySource: Object.entries(src).map(([Source1, n]) => ({ Source1, n })), qualified: 0,
      proposals: T(db, 'cgo_proposals_tb1').filter((x) => inW(x.Sent1)).map((x) => ({ ...x, Company1: cli(db, (T(db, 'cgo_deals_tb1').find((d) => d.DEALid1 === x.DEALid1) || {}).CLIid1).Company1 })),
      wins: ds.filter((d) => d.Stage1 === 'Closed Won' && inW(d.Closed1)).map((d) => dealRow(db, d)), losses: ds.filter((d) => d.Stage1 === 'Closed Lost' && inW(d.Closed1)).map((d) => dealRow(db, d)), referrals: created.filter((d) => d.PTRid1).map((d) => dealRow(db, d)),
      pipeline: OPEN.map((s) => { const r = ds.filter((d) => d.Stage1 === s); return { Stage1: s, n: r.length, value: sum(r, 'Value1'), weighted: dec(r.reduce((a, d) => a + Math.round(cents(d.Value1) * pr[s] / 100), 0)) }; }),
      byOwner: [...new Set(ds.map((d) => d.OwnerUid1))].map((u) => ({ OwnerName: userName(db, u), leads: String(created.filter((d) => d.OwnerUid1 === u).length), won: String(ds.filter((d) => d.OwnerUid1 === u && d.Stage1 === 'Closed Won' && inW(d.Closed1)).length), open: String(ds.filter((d) => d.OwnerUid1 === u && OPEN.includes(d.Stage1)).length) })) };
  },
  'overview.monthly': (db, p, app) => {
    const per = p.period || today().slice(0, 7); const inP = (v) => v && String(v).startsWith(per); const ds = deals(db, app);
    const leads = ds.filter((d) => inP(d.DEALdate1)); const won = ds.filter((d) => d.Stage1 === 'Closed Won' && inP(d.Closed1)); const lost = ds.filter((d) => d.Stage1 === 'Closed Lost' && inP(d.Closed1)); const refs = leads.filter((d) => d.PTRid1);
    const valid = refs.filter((d) => attribution(db, d)?.valid);
    return { period: per, accountability: { leads: leads.length, qualified: leads.filter((d) => STAGES.indexOf(d.Stage1) >= 2 && d.Stage1 !== 'Closed Lost').length, referrals: refs.length, validReferrals: valid.length, partnerConverted: valid.filter((d) => d.Stage1 === 'Closed Won').length, won: won.length, lost: lost.length,
      conversionPct: won.length + lost.length ? (won.length * 100 / (won.length + lost.length)).toFixed(2) : null },
    exceptions: { stale: ds.filter((d) => OPEN.includes(d.Stage1)).map((d) => dealRow(db, d)).filter((d) => d.idleDays > 14), attributionFailed: ds.filter((d) => d.PTRid1 && attribution(db, d) && !attribution(db, d).valid).map((d) => dealRow(db, d)),
      slowActivation: contracts(db).filter((k) => k.Status1 === 'Signed' && k.Activation1 === 'Open' && daysBetween(k.Signed1, today()) > 5), renewalsNoDeal: [] },
    churned: contracts(db).filter((k) => k.Status1 === 'Ended' && inP(k.End1)) };
  },
  'overview.worklist': (db, p, app) => {
    const ds = deals(db, app);
    return { staleDeals: ds.filter((d) => OPEN.includes(d.Stage1)).map((d) => dealRow(db, d)).filter((d) => d.idleDays > 14).sort((a, b) => b.idleDays - a.idleDays).slice(0, 30),
      proposals: T(db, 'cgo_proposals_tb1').filter((x) => ['Scope Review', 'Pending Discount'].includes(x.Status1)).map((x) => ({ ...x, Company1: cli(db, (T(db, 'cgo_deals_tb1').find((d) => d.DEALid1 === x.DEALid1) || {}).CLIid1).Company1, waitingOn: x.Status1 === 'Scope Review' ? 'COO SCOPE + CTO SCOPE' : 'CFO DISCOUNT' })),
      contracts: contracts(db).filter((k) => k.Status1 === 'Compliance Review' || (k.Status1 === 'Signed' && k.Activation1 === 'Open')).map((k) => ({ ...k, Review: latest(db, 'cgo_contracts_tb1:' + k.CTRid1, 'CONTRACT_REVIEW')?.Status1 ?? null })),
      renewals: OFFLINE['contracts.renewals'](db, p, app).filter((k) => k.daysLeft <= 60),
      partners: T(db, 'cgo_partners_tb1').filter((x) => ['Pending', 'Verified'].includes(x.Status1)),
      collections: T(db, 'tasks_tb1').filter((t) => t.Type1 === 'COLLECTION' && t.Status1 === 'Open' && t.ToSys1 === 'cgo').map((t) => { const i = T(db, 'cfo_invoices_tb1').find((x) => 'cfo_invoices_tb1:' + x.INVid1 === t.Ref1) || {};
        const k = contracts(db).find((x) => x.CTRid1 === i.CTRid1) || {}; return { ...t, No1: i.No1, Balance1: i.Balance1, InvDue: i.Due1, Company1: k.Company1, daysLate: i.Due1 ? daysBetween(i.Due1, today()) : null }; }) };
  },
};
