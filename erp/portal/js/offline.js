// Client Portal - A9 offline preview handlers (one invented client; nothing is saved). Same shapes as portal/api/*.php.
import { userName } from '../../shared/ui/core.js';

const T = (db, t) => db[t] || [];
const OPEN = ['Not Started', 'In Progress', 'For Review', 'Blocked', 'On Hold'];
const lastQa = (db, id) => T(db, 'coo_qa_tb1').filter((q) => q.DLVid1 === id).sort((a, b) => b.Round1 - a.Round1)[0];
const sent = (db, id) => T(db, 'notes_tb1').some((n) => n.Ref1 === 'coo_deliverables_tb1:' + id && n.Type1 === 'Review' && String(n.Body1).startsWith('SENT FOR CLIENT ACCEPTANCE'));
const awaiting = (db, d) => d.Status1 === 'For Review' && d.ClientReq1 && lastQa(db, d.DLVid1)?.Result1 === 'Pass' && sent(db, d.DLVid1);
const prj = (db, id) => T(db, 'coo_projects_tb1').find((p) => p.PRJid1 === Number(id)) || {};
const files = (db, ref) => T(db, 'files_tb1').filter((f) => f.Ref1 === ref).map((f) => ({ ...f, isLink: !!f.Url1 }));
const notes = (db, ref) => T(db, 'notes_tb1').filter((n) => n.Ref1 === ref && n.Type1 !== 'Internal').map((n) => ({ ...n, Author: userName(db, n.Uid1), fromClient: T(db, 'users_tb1').find((u) => u.Uid1 === n.Uid1)?.Utype1 === 'CLIENT' }));
const PKG = { P01: 'Complete Google SEO Setup & Optimization', P02: 'Complete AI SEO, AEO & GEO Optimization', P03: 'GHL Business Systems Development & Automation', P04: 'Full-Service Digital Marketing Package', P05: 'Custom Business Operations Management System', P06: 'Customized Integrated Digital & Network Marketing Business System' };
/** Links and files of finished work, as portal/api/_portal.php work_assets(). */
const withAssets = (db) => (d) => ({ ...d, Project: prj(db, d.PRJid1).Code1, assets: d.Status1 !== 'Completed' ? [] : [...(d.Url1 ? [{ url: d.Url1, name: 'Finished work' }] : []), ...files(db, 'coo_deliverables_tb1:' + d.DLVid1).filter((f) => f.Visible1).map((f) => ({ FILid1: f.FILid1, name: f.Name1, isLink: f.isLink }))] });
const parse = (s, d) => { try { return JSON.parse(s) ?? d; } catch (e) { return d; } };

const SAMPLE_PRO = { contact: 'Sample Client', contract: { No1: 'SAMPLE-CONTRACT', no: 'SAMPLE-CONTRACT', client: 'Sample Client', Status1: 'Sent', pdf: 0, signedPdf: null, canSign: true, issuedBy: 'Sample Person', issuedOn: '2026-12-10',
  blocks: [['h', 'Order form'], ['kv', [['Total setup fee', '$1,000.00'], ['Monthly fee', '$600.00']]], ['h', 'Master service agreement'], ['p', 'Sample text only. The live portal shows the full contract.'], ['h', 'Agreement and signatures'], ['sign']] },
  PROid1: 999, Version1: 1, Title1: 'Complete Google SEO for Sample Client', Summary1: 'Setup and monthly management.', Status1: 'Sent', Sent1: '2026-12-10', Valid1: '2027-01-09', Decided1: null, DiscountPct1: '0.00', Subtotal1: '1600.00', Total1: '1600.00',
  Company1: 'Sample Client', Legal1: null, Country1: 'United States', Currency1: 'USD', AiLimit1: null, money: { setup: '1000.00', mrr: '600.00', other: '0.00' }, deposit: '500.00', setupAfterDiscount: '1000.00', discountAmount: '0.00', preparedBy: 'Sample Person',
  lines: [{ SrvCode: 'P01', Description1: 'P01 one-time setup', Qty1: '1.00', Rate1: '1000.00', Amount1: '1000.00', Billing1: 'Setup' }, { SrvCode: 'P01', Description1: 'P01 monthly management', Qty1: '1.00', Rate1: '600.00', Amount1: '600.00', Billing1: 'Monthly' }],
  schedules: [{ code: 'P01', name: PKG.P01, setup: ['Technical SEO audit and agreed fixes'], monthly: ['Monitoring and reporting'] }] };

export const OFFLINE = {
  'overview.list': (db) => ({ projects: T(db, 'coo_projects_tb1').length, outstanding: OFFLINE['invoices.list'](db).outstanding,
    todo: [{ key: 's1', page: '#/invoices', text: 'INVOICE SAMPLE-001 // US$500.00 DUE 2026-12-11', at: '2026-11-27', todo: true, level: 1, action: 'PAY →', by: '2026-12-11', days: -3 },
      { key: 's2', page: '#/proposals/999', text: 'PROPOSAL AND CONTRACT READY TO READ AND SIGN // Complete Google SEO for Sample Client', at: '2026-12-10', todo: true, level: 2, action: 'READ AND SIGN →', by: '2027-01-09', days: 26 }],
    news: [{ key: 's3', page: '#/reports', text: 'NEW WEEKLY REPORT // SAMPLE', at: '2026-12-09', todo: false }] }),
  'projects.client': (db, p, app) => { const c = T(db, 'cgo_clients_tb1')[0] || {};
    return { Company1: c.Company1, ContactName: app.me.Unamefull1, AcctName: userName(db, c.AcctUid1), Timezone1: c.Timezone1, pendingReviews: T(db, 'coo_deliverables_tb1').filter((d) => awaiting(db, d)).length,
      openTickets: T(db, 'coo_tickets_tb1').filter((t) => ['New', 'Open', 'Waiting on Client'].includes(t.Status1)).length }; },
  'projects.list': (db) => T(db, 'coo_projects_tb1').map((p) => ({ ...p, PackageName: PKG[p.Package1], PmName: userName(db, p.PmUid1),
    completed: T(db, 'coo_deliverables_tb1').filter((d) => d.PRJid1 === p.PRJid1 && d.Status1 === 'Completed').length, open: T(db, 'coo_deliverables_tb1').filter((d) => d.PRJid1 === p.PRJid1 && OPEN.includes(d.Status1)).length })),
  'projects.get': (db, p) => { const x = prj(db, p.id); const dl = T(db, 'coo_deliverables_tb1').filter((d) => d.PRJid1 === x.PRJid1);
    return { ...x, PackageName: PKG[x.Package1], PmName: userName(db, x.PmUid1), milestones: dl.filter((d) => d.Milestone1).map(withAssets(db)), completed: dl.filter((d) => d.Status1 === 'Completed').map(withAssets(db)).sort((a, b) => String(b.Completed1).localeCompare(String(a.Completed1))),
      inProgress: dl.filter((d) => OPEN.includes(d.Status1)).map((d) => ({ ...d, Status1: ['Blocked', 'On Hold'].includes(d.Status1) ? 'Paused' : d.Status1 === 'For Review' ? 'In review' : d.Status1 })) }; },
  'reviews.list': (db) => { const rows = T(db, 'coo_deliverables_tb1').filter((d) => d.ClientReq1).map((d) => ({ ...d, Project: prj(db, d.PRJid1).Code1, Package1: prj(db, d.PRJid1).Package1 }));
    return { waiting: rows.filter((d) => awaiting(db, d)), decided: rows.filter((d) => d.ClientDecision1) }; },
  'reviews.get': (db, p) => { const d = T(db, 'coo_deliverables_tb1').find((x) => x.DLVid1 === Number(p.id)); const x = prj(db, d.PRJid1);
    return { ...d, Project: x.Code1, Package1: x.Package1, awaiting: awaiting(db, d), files: files(db, 'coo_deliverables_tb1:' + d.DLVid1), notes: notes(db, 'coo_deliverables_tb1:' + d.DLVid1) }; },
  'reports.list': (db) => T(db, 'coo_reports_tb1').map((r) => ({ ...r, Project: prj(db, r.PRJid1).Code1, Package1: prj(db, r.PRJid1).Package1 })).sort((a, b) => b.To1.localeCompare(a.To1)),
  'reports.get': (db, p) => { const r = T(db, 'coo_reports_tb1').find((x) => x.REPid1 === Number(p.id)); const x = prj(db, r.PRJid1);
    return { ...r, Project: x.Code1, Package1: x.Package1, PackageName: PKG[x.Package1], Kpis1: parse(r.Kpis1, []), Snapshot1: parse(r.Snapshot1, { accomplishments: [], pending: [], plan: [], decisions: [] }), files: files(db, 'coo_reports_tb1:' + r.REPid1) }; },
  'services.list': () => ({ active: [{ SRVid1: 4, Code1: 'P04', Name1: 'Full-Service Digital Marketing Package', Division1: 'DIGMKT', hasMonthly: 1, MonthlyFee: '1500.00', InvoiceFee: '1500.00', Frequency1: 'Monthly', NextMonthly: '2027-01-01', nextState: 'date', ContractNo: 'SAMPLE-CONTRACT', Start1: '2026-01-29', End1: '2027-01-18', ProjectStatus: 'Recurring',
    includes: { setup: ['Complete digital marketing strategy', 'Professional business website', 'Google SEO and Search Console setup'], monthly: ['Ongoing SEO', 'Google and Meta Ads management', 'Reporting'] } }],
    referral: { code: 'CL-0999', number: '999', pct: '5', canRefer: true, available: '50.00', used: '0.00', rows: [{ COMdate1: '2026-12-01 09:00:00', Amount1: '50.00', Status1: 'Added' }] },
    others: [{ SRVid1: 1, Code1: 'P01', Name1: 'Complete Google SEO Setup & Optimization', Division1: 'SEARCH', Setup1: '1000.00', Monthly1: '600.00', setupAfter: '950.00', asked: false,
      includes: { setup: ['Google Search Console and GA4', 'Technical SEO audit and agreed fixes', 'On-page optimization for up to 10 pages'], monthly: ['Monitoring', 'Reporting', 'Content optimization', 'Technical maintenance'] } }] }),
  'invoices.list': (db) => { const inv = T(db, 'cfo_invoices_tb1').filter((i) => ['Sent', 'Partially Paid', 'Paid'].includes(i.Status1)).sort((a, b) => b.Issue1.localeCompare(a.Issue1))
    .map((i) => ({ ...i, payments: T(db, 'cfo_payments_tb1').filter((x) => x.INVid1 === i.INVid1) }));
    const out = inv.filter((i) => i.Status1 !== 'Paid').reduce((a, i) => a + Math.round(Number(i.Balance1) * 100), 0);
    return { invoices: inv.map((i) => { const b = Math.round(Number(i.Balance1) * 100); const u = Math.min(5000, b); return { ...i, noticeSent: false, sdt: { asked: null, usable: (u / 100).toFixed(2), toPay: i.Balance1, left: ((b - u) / 100).toFixed(2) } }; }), outstanding: (out / 100).toFixed(2), sdt: { issued: '50.00', used: '0.00', balance: '50.00', referral: '50.00', general: '0.00' },
      payQr: [{ label: 'SAMPLE PAYMENT LINK', payload: 'https://pay.example.com/kamteam?amount={amount}&ref={invoice}', kind: 'link', note: 'Sample only // the CFO sets the real code in CFO 03 > PAYMENT QR.' }] }; },
  'proposals.list': () => [{ ...SAMPLE_PRO, toSign: !!SAMPLE_PRO.contract?.canSign }],
  'proposals.get': () => SAMPLE_PRO,
  'assets.list': (db) => ({ work: T(db, 'coo_deliverables_tb1').map(withAssets(db)).filter((d) => d.assets.length), assets: T(db, 'cto_assets_tb1'), ghl: T(db, 'cto_ghl_tb1'), note: 'Credentials are never shown here. KAM TEAM uses invitations to your platforms; any shared login is kept only in the encrypted ERP vault.' }),
  'support.list': (db) => T(db, 'coo_tickets_tb1').map((t) => ({ ...t, Project: prj(db, t.PRJid1).Code1 })).sort((a, b) => b.TKTdate1.localeCompare(a.TKTdate1)),
  'support.get': (db, p) => { const t = T(db, 'coo_tickets_tb1').find((x) => x.TKTid1 === Number(p.id));
    return { ...t, Project: prj(db, t.PRJid1).Code1, thread: notes(db, 'coo_tickets_tb1:' + t.TKTid1), files: files(db, 'coo_tickets_tb1:' + t.TKTid1), canRate: ['Resolved', 'Closed'].includes(t.Status1) && !t.Csat1 }; },
};
