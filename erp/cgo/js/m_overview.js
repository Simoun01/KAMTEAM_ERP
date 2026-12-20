// CGO 00 // OVERVIEW: DAILY pipeline and referral updates, WEEKLY departmental review (printable),
// MONTHLY (CGO reporting accountability + the four KPI reports), MY QUEUE with the CGO work lists.
import { h, fmt, chip, card, stat, simpleTable, pageHead, tabset, countdown } from '../../shared/ui/ui.js';
import { app, get, byMonth } from '../../shared/ui/core.js';
import { myQueue } from '../../shared/ui/panels.js';
import { monthlyReports } from '../../shared/ui/kpi.js';
import { money, idle, flag } from './lib.js';
import { securityStream } from '../../shared/ui/security-stream.js';

export const KPI_COLS = [
  { key: 'NetNewRev1', label: 'Net new revenue', dir: 'up', auto: true, unit: '$' },
  { key: 'PipelineRatio1', label: 'Pipeline coverage (x target)', dir: 'up', auto: true, unit: '' },
  { key: 'WinRatePct1', label: 'Win rate', dir: 'up', auto: true, unit: '%' },
  { key: 'AvgDealCycleDays1', label: 'Average deal cycle', dir: 'down', auto: true, unit: 'd' },
  { key: 'CAC1', label: 'Customer acquisition cost', dir: 'down', auto: true, unit: '$' },
  { key: 'LtvCacRatio1', label: 'LTV : CAC', dir: 'up', auto: true, unit: '' },
  { key: 'CacPaybackMonths1', label: 'CAC payback (months)', dir: 'down', auto: true, unit: '#' },
  { key: 'NRRPct1', label: 'Net revenue retention', dir: 'up', auto: true, unit: '%' },
  { key: 'GrossChurnPct1', label: 'Gross MRR churn', dir: 'down', auto: true, unit: '%' },
  { key: 'ExpansionRev1', label: 'Expansion revenue', dir: 'up', auto: true, unit: '$' },
  { key: 'TopSegment1', label: 'Top segment (won value)', dir: 'up', auto: true, unit: '' },
  { key: 'InboundPct1', label: 'Inbound share of won value', dir: 'up', auto: true, unit: '%' },
  { key: 'OutboundPct1', label: 'Outbound share of won value', dir: 'up', auto: true, unit: '%' },
];
const GROUPS = [
  { title: 'REVENUE & PIPELINE', keys: ['NetNewRev1', 'PipelineRatio1', 'ExpansionRev1', 'TopSegment1'] },
  { title: 'CONVERSION', keys: ['WinRatePct1', 'AvgDealCycleDays1', 'InboundPct1', 'OutboundPct1'] },
  { title: 'UNIT ECONOMICS', keys: ['CAC1', 'LtvCacRatio1', 'CacPaybackMonths1'] },
  { title: 'RETENTION', keys: ['NRRPct1', 'GrossChurnPct1'] },
];

// Tasks addressed to the CGO system are ISSUE, CORRECTIVE and COLLECTION: all closed with DONE + the resolution.
export const QUEUE_HANDLERS = { REFERRAL: (t) => { location.hash = '#/pipeline/partner/' + t.TSKid1; }, PROPOSAL_REPLY: (t) => { location.hash = '#/proposals/' + String(t.Ref1).split(':')[1]; },
  KYC_CHECK: (t) => { location.hash = '#/partners/' + String(t.Ref1).split(':')[1]; } };

export async function overview(el) {
  el.append(pageHead('CGO // 00 // OVERVIEW', 'Growth', 'desk', [h('button', { class: 'sm no-print', on: { click: () => window.print() } }, 'PRINT →')]));
  el.append(tabset([
    { id: 'daily', label: 'DAILY', render: daily },
    { id: 'queue', label: 'MY QUEUE', render: queue },
    app.can('cgo.pipeline.view') ? { id: 'weekly', label: 'WEEKLY // DEPARTMENT REVIEW', render: weekly } : null,
    app.canAny(['cgo.pipeline.view', 'cgo.kpi.view']) ? { id: 'monthly', label: 'MONTHLY', render: byMonth(monthly) } : null,
    { id: 'security', label: 'SECURITY REPORTS', render: async (x) => { const c = await securityStream(); if (c) x.append(c); } },
  ]));
}

const dealCols = [{ label: 'DEAL', render: (d) => h('span', { class: 'mono' }, 'DEAL-' + d.DEALid1) }, { key: 'Company1', label: 'CLIENT' }, { label: 'STAGE', render: (d) => chip(d.Stage1) },
  { label: 'VALUE', num: true, render: (d) => money(d.Value1) }, { key: 'OwnerName', label: 'OWNER' }];
const openDeal = (d) => { location.hash = '#/pipeline/' + d.DEALid1; };

async function daily(el) {
  const d = await get('overview', 'daily');
  const pipe = app.can('cgo.pipeline.view');
  el.append(h('div', { class: 'mono small muted' }, `TODAY ${d.date} // CONFIDENTIAL: LEADS AND CONTACTS STAY IN COMPANY SYSTEMS`));
  el.append(h('div', { class: 'grid g4' },
    pipe ? stat(d.newLeads.length, 'NEW LEADS TODAY') : null,
    pipe ? stat(d.moves.length, 'STAGE MOVES TODAY') : null,
    pipe ? stat(d.followUps.length, 'FOLLOW-UPS DUE', { key: d.followUps.length > 0 }) : null,
    pipe ? stat(d.referrals.length, 'PARTNER REFERRALS (7 D)') : null,
    pipe ? stat(d.overdueExpected, 'OPEN DEALS PAST EXPECTED CLOSE', { key: d.overdueExpected > 0 }) : null,
    d.awaitingActivation ? stat(d.awaitingActivation.length, 'SIGNED // AWAITING ACTIVATION', { key: d.awaitingActivation.length > 0, sub: 'AWAITING 50% DEPOSIT + CFO AUTHORIZATION' }) : null));
  if (pipe) {
    el.append(h('div', { class: 'grid g2' },
      card('NEW LEADS TODAY', simpleTable(dealCols, d.newLeads, { onRow: openDeal, empty: 'NO NEW LEADS YET TODAY' })),
      card('STAGE MOVES TODAY', simpleTable([{ label: 'DEAL', render: (m) => h('span', { class: 'mono' }, 'DEAL-' + m.DEALid1) }, { key: 'Company1', label: 'CLIENT' }, { label: 'MOVE', render: (m) => h('span', {}, chip(m.from), ' → ', chip(m.to)) }, { key: 'Actor', label: 'BY' }], d.moves, { onRow: openDeal, empty: 'NO STAGE MOVES TODAY' })),
      card('FOLLOW-UPS DUE', simpleTable([{ label: 'DUE', render: (n) => fmt.date(n.Due1) }, { key: 'Company1', label: 'CLIENT' }, { label: 'NOTE', render: (n) => String(n.Body1).slice(0, 120) }], d.followUps, { onRow: openDeal, empty: 'NO FOLLOW-UPS DUE' })),
      card('EXPECTED TO CLOSE IN 7 DAYS', simpleTable([...dealCols, { label: 'EXPECTED', render: (x) => fmt.date(x.Expected1) }], d.closingThisWeek, { onRow: openDeal, empty: 'NOTHING EXPECTED THIS WEEK' })),
      card('PARTNER REFERRALS (LAST 7 DAYS)', simpleTable([{ label: 'DEAL', render: (x) => h('span', { class: 'mono' }, 'DEAL-' + x.DEALid1) }, { key: 'Company1', label: 'CLIENT' }, { key: 'PartnerCode', label: 'PARTNER' }, { label: 'REFERRED', render: (x) => fmt.date(x.Referred1) }, { label: 'STAGE', render: (x) => chip(x.Stage1) }], d.referrals, { onRow: openDeal, empty: 'NO REFERRALS RECEIVED' })),
      d.awaitingActivation ? card('SIGNED // AWAITING 50% DEPOSIT + CFO AUTHORIZATION', simpleTable([{ key: 'No1', label: 'CONTRACT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { label: 'SIGNED', render: (c) => fmt.date(c.Signed1) }, { label: 'DAYS', num: true, render: (c) => flag(Number(c.days) > 5 ? 'R' : 'A', c.days + ' D') }], d.awaitingActivation,
        { onRow: (c) => { location.hash = '#/contracts/' + c.CTRid1; }, empty: 'NOTHING WAITING' })) : null));
  }
}

async function queue(el) {
  const w = await get('overview', 'worklist');
  const q = h('div'); await myQueue(q, QUEUE_HANDLERS, { genericDone: ['ISSUE', 'CORRECTIVE', 'COLLECTION', 'REFERRAL', 'SERVICE_INTEREST', 'PROPOSAL_REPLY', 'KYC_CHECK'] });
  el.append(card('MY TASKS', q));
  const blocks = [];
  if (w.staleDeals) blocks.push(card('DEALS WITH NO UPDATE FOR 7+ DAYS', simpleTable([...dealCols, { label: 'IDLE', render: (x) => idle(x.idleDays) }], w.staleDeals, { onRow: openDeal })));
  if (w.proposals) blocks.push(card('PROPOSALS AWAITING SCOPE / DISCOUNT / SENDING', simpleTable([{ label: 'PROPOSAL', render: (p) => h('span', { class: 'mono' }, `PRO-${p.PROid1} v${p.Version1}`) }, { key: 'Company1', label: 'CLIENT' }, { label: 'STATUS', render: (p) => chip(p.Status1) }, { key: 'waitingOn', label: 'WAITING ON' }, { label: 'TOTAL', num: true, render: (p) => money(p.Total1) }], w.proposals,
    { onRow: (p) => { location.hash = '#/proposals/' + p.PROid1; } })));
  if (w.contracts) blocks.push(card('CONTRACTS IN COMPLIANCE, SIGNATURE OR ACTIVATION', simpleTable([{ key: 'No1', label: 'CONTRACT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { label: 'STATUS', render: (c) => chip(c.Status1) },
    { label: 'NEXT', render: (c) => (c.Status1 === 'Signed' ? (Number(c.DownPct1) === 0 ? 'AWAITING CFO AUTHORIZATION' : 'AWAITING 50% DEPOSIT + CFO AUTHORIZATION') : c.Status1 === 'Compliance Review' ? (c.Review === 'Approved' ? 'SEND FOR SIGNATURE →' : 'CFO REVIEWING') : c.Status1 === 'Sent' ? 'AWAITING CLIENT SIGNATURE' : 'COMPLETE ORDER FORM') }], w.contracts,
    { onRow: (c) => { location.hash = '#/contracts/' + c.CTRid1; } })));
  if (w.renewals) blocks.push(card('RENEWALS IN 60 DAYS', simpleTable([{ key: 'No1', label: 'CONTRACT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { label: 'ENDS', render: (c) => fmt.date(c.End1) }, { label: 'DAYS', num: true, render: (c) => flag(Number(c.daysLeft) <= 30 ? 'R' : 'A', c.daysLeft + ' D') },
    { label: 'RENEWAL DEAL', render: (c) => (c.renewalDeal ? 'DEAL-' + c.renewalDeal : 'NONE YET') }], w.renewals, { onRow: (c) => { location.hash = '#/contracts/' + c.CTRid1; } })));
  if (w.partners) blocks.push(card('PARTNER REGISTRATIONS TO VERIFY / ONBOARD', simpleTable([{ key: 'Code1', label: 'PARTNER', mono: true }, { key: 'Name1', label: 'NAME' }, { key: 'Type1', label: 'TYPE' }, { label: 'STATUS', render: (p) => chip(p.Status1) }, { label: 'REGISTERED', render: (p) => fmt.date(p.PTRdate1) }], w.partners,
    { onRow: (p) => { location.hash = '#/partners/' + p.PTRid1; } })));
  blocks.push(card('COLLECTION TASKS FOR MY CLIENTS', simpleTable([{ label: 'TASK', render: (t) => h('span', { class: 'mono' }, 'TSK-' + t.TSKid1) }, { key: 'Company1', label: 'CLIENT' }, { key: 'No1', label: 'INVOICE', mono: true },
    { label: 'BALANCE', num: true, render: (t) => money(t.Balance1) }, { label: 'DAYS LATE', num: true, render: (t) => flag(Number(t.daysLate) > 60 ? 'R' : 'A', t.daysLate + ' D') }, { label: 'DUE', render: (t) => countdown(t.Due1) }], w.collections,
    { empty: 'NO COLLECTION TASKS' })));
  el.append(h('div', { class: 'grid g2' }, blocks));
}

async function weekly(el) {
  const dateIn = h('input', { type: 'date', 'aria-label': 'Week containing', value: new Date().toISOString().slice(0, 10) });
  const box = h('div', { class: 'stack' });
  const load = async () => {
    box.replaceChildren(h('div', { class: 'muted mono' }, 'LOADING…'));
    const w = await get('overview', 'weekly', { date: dateIn.value });
    const leads = (w.bySource || []).reduce((a, r) => a + Number(r.n), 0);
    box.replaceChildren(
      h('div', { class: 'print-only mono small' }, `KAM TEAM // WEEKLY SALES & PARTNERSHIP REVIEW // ${w.from} TO ${w.to} // CONFIDENTIAL`),
      h('h2', {}, `WEEK ${w.from} → ${w.to}`),
      h('div', { class: 'grid g5' }, stat(leads, 'NEW LEADS'), stat(w.qualified, 'QUALIFIED'), stat(w.proposals.length, 'PROPOSALS'), stat(w.wins.length, 'WINS'), stat(w.referrals.length, 'PARTNER REFERRALS')),
      h('div', { class: 'grid g2' },
        card('LEADS BY SOURCE', simpleTable([{ key: 'Source1', label: 'SOURCE' }, { key: 'n', label: 'LEADS', num: true }], w.bySource, { empty: 'NO NEW LEADS THIS WEEK' })),
        card('OPEN PIPELINE BY STAGE', simpleTable([{ label: 'STAGE', render: (r) => chip(r.Stage1) }, { key: 'n', label: 'DEALS', num: true }, { label: 'VALUE', num: true, render: (r) => money(r.value) }, { label: 'WEIGHTED', num: true, render: (r) => money(r.weighted) }], w.pipeline)),
        card('PROPOSALS', simpleTable([{ label: 'PROPOSAL', render: (p) => h('span', { class: 'mono' }, 'PRO-' + p.PROid1) }, { key: 'Company1', label: 'CLIENT' }, { label: 'STATUS', render: (p) => chip(p.Status1) }, { label: 'TOTAL', num: true, render: (p) => money(p.Total1) }], w.proposals,
          { empty: 'NO PROPOSALS THIS WEEK', onRow: (p) => { location.hash = '#/proposals/' + p.PROid1; } })),
        card('WINS', simpleTable(dealCols, w.wins, { onRow: openDeal, empty: 'NO WINS THIS WEEK' })),
        card('LOSSES', simpleTable([{ key: 'Company1', label: 'CLIENT' }, { key: 'LostReason1', label: 'REASON' }, { label: 'VALUE', num: true, render: (d) => money(d.Value1) }, { key: 'OwnerName', label: 'OWNER' }], w.losses, { onRow: openDeal, empty: 'NO LOSSES THIS WEEK' })),
        card('PARTNER REFERRALS', simpleTable(dealCols, w.referrals, { onRow: openDeal, empty: 'NO REFERRALS THIS WEEK' })),
        card('BY OWNER', simpleTable([{ key: 'OwnerName', label: 'OWNER' }, { key: 'leads', label: 'NEW LEADS', num: true }, { key: 'won', label: 'WON', num: true }, { key: 'open', label: 'OPEN', num: true }], w.byOwner))));
  };
  dateIn.addEventListener('change', load);
  el.append(h('div', { class: 'row no-print' }, h('label', { class: 'mono small' }, 'WEEK CONTAINING ', dateIn), h('button', { class: 'sm primary', on: { click: () => window.print() } }, 'PRINT REVIEW →')), box);
  await load();
}

async function monthly(el) {
  if (app.can('cgo.pipeline.view')) {
    const m = await get('overview', 'monthly', { period: app.period });
    const a = m.accountability || {};
    const x = m.exceptions || {};
    el.append(card(`CGO REPORTING ACCOUNTABILITY // ${m.period}`,
      h('div', { class: 'grid g5' }, stat(a.leads ?? '—', 'NEW LEADS'), stat(a.qualified ?? '—', 'REACHED QUALIFIED'), stat(`${a.validReferrals ?? 0} / ${a.referrals ?? 0}`, 'VALID REFERRALS'),
        stat(a.partnerConverted ?? '—', 'PARTNER-CONVERTED CLIENTS'), stat(fmt.pct(a.conversionPct, 2), 'CONVERSION (WON / CLOSED)', { sub: `${a.won ?? 0} WON · ${a.lost ?? 0} LOST` }))));
    el.append(h('div', { class: 'grid g2' },
      card('EXCEPTION // STALE DEALS (7+ DAYS)', simpleTable([...dealCols.slice(0, 3), { key: 'OwnerName', label: 'OWNER' }, { label: 'IDLE', render: (d) => idle(d.idleDays) }], x.stale || [], { onRow: openDeal })),
      card('EXCEPTION // ATTRIBUTION FAILED', simpleTable([{ label: 'DEAL', render: (d) => h('span', { class: 'mono' }, 'DEAL-' + d.DEALid1) }, { key: 'Title1', label: 'TITLE' }, { label: 'RULE', render: (d) => flag('R', d.label) }], x.attributionFailed || [], { onRow: openDeal, empty: 'EVERY REFERRAL PASSES' })),
      x.slowActivation ? card('EXCEPTION // SIGNED > 5 DAYS, NOT ACTIVATED', simpleTable([{ key: 'No1', label: 'CONTRACT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { key: 'days', label: 'DAYS', num: true }], x.slowActivation, { empty: 'NONE' })) : null,
      x.renewalsNoDeal ? card('EXCEPTION // ENDING ≤ 30 DAYS WITHOUT A RENEWAL DEAL', simpleTable([{ key: 'No1', label: 'CONTRACT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { label: 'ENDS', render: (c) => fmt.date(c.End1) }], x.renewalsNoDeal, { empty: 'NONE', onRow: (c) => { location.hash = '#/contracts/' + c.CTRid1; } })) : null,
      m.churned ? card('CHURNED IN THE PERIOD', simpleTable([{ key: 'No1', label: 'CONTRACT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { label: 'ENDED', render: (c) => fmt.date(c.End1) }, { label: 'MRR', num: true, render: (c) => money(c.MRR1) }], m.churned, { empty: 'NO CHURN' })) : null));
  }
  if (app.can('cgo.kpi.view')) { const k = h('div'); await monthlyReports(k, { cols: KPI_COLS, groups: GROUPS }); el.append(k); }
}
