// CHRO // MY HR: every staff user's own page. Clock in / out, my attendance, my leave, my reviews,
// eNPS (anonymous), documents and COE, report a concern (bypasses the supervisor), my team, MY QUEUE.
import { h, fmt, chip, card, kv, stat, simpleTable, pageHead, formModal, confirmModal, toast, empty, modal } from '../../shared/ui/ui.js';
import { app, get, post, rerender, byMonth } from '../../shared/ui/core.js';
import { myQueue } from '../../shared/ui/panels.js';
import { act, RELIGION_HINT, LEAVE_TYPES, REPORT_KINDS, REVIEW_AREAS, shift, hhmm, scoreChip, parseGoals, person, attChip } from './lib.js';
import { QUEUE_HANDLERS } from './m_overview.js';

export async function me(el) {
  el.append(pageHead('CHRO // MY HR', 'My', 'HR', [
    h('button', { class: 'sm', on: { click: reportConcern } }, 'REPORT A CONCERN →')]));
  let prof;
  try { prof = await get('me', 'profile'); } catch (e) { el.append(h('div', { class: 'banner warn' }, e.message)); return; }
  const e = prof.employee;
  el.append(h('div', { class: 'grid g2' }, await clockCard(), card('MY RECORD', kv([
    ['NAME', e.Unamefull1], ['CODE', h('span', { class: 'mono' }, e.Code1)], ['POSITION', `${e.Title1} · ${e.Division1}`], ['TYPE', e.Type1],
    ['MANAGER', prof.manager ? `${prof.manager.Unamefull1} · ${prof.manager.Title1}` : '—'], ['SHIFT (MANILA)', `${shift(e)} · ${fmt.num(e.WeeklyHrs1, 0)} H / WEEK`],
    ['STARTED', fmt.date(e.Start1)], e.Probation1 ? ['PROBATION ENDS', fmt.date(e.Probation1)] : null, ['STATUS', chip(e.Status1)],
  ]), h('div', { class: 'small muted' }, 'Name, email or bank details wrong? Ask HR. Private data (government IDs, bank, address) is kept encrypted and only HR can reveal it.'))));
  const q = h('div'); await myQueue(q, QUEUE_HANDLERS);
  el.append(card('MY QUEUE', q));
  const att = h('div'); await byMonth(async (x) => { x.append(await myAttendance()); })(att);
  el.append(att, await myLeave(), await myReviews(), await enpsCard(), docsCard(prof));
  if (prof.reports > 0) el.append(await teamCard());
}

async function clockCard() {
  const t = await get('attendance', 'today');
  const row = t.row;
  const box = h('div', { class: 'stack' });
  box.append(h('div', { class: 'mono small muted' }, `NOW ${fmt.dt(t.now)} ${t.tz} · WORK DAY ${t.Work1} · SHIFT ${hhmm(t.ShiftStart1)}–${hhmm(t.ShiftEnd1)}`));
  if (t.leave) box.append(h('div', { class: 'banner' }, `ON ${String(t.leave.Type1).toUpperCase()} LEAVE TODAY (${t.leave.Start1} → ${t.leave.End1}) // NO CLOCK-IN NEEDED`));
  else if (!row) {
    box.append(h('div', { class: 'big mono' }, 'NOT CLOCKED IN'),
      h('button', { class: 'primary', on: { click: () => act('attendance', 'clock_in', {}, 'CLOCKED IN') } }, 'CLOCK IN →'));
  } else if (!row.Out1) {
    box.append(h('div', {}, 'IN ', h('strong', { class: 'mono' }, fmt.dt(row.In1)), ' ', chip(row.Status1), Number(row.LateMin1) ? h('span', { class: 'mono small' }, ` ${row.LateMin1} MIN LATE`) : null),
      h('button', { class: 'primary', on: { click: async () => { if (await confirmModal({ title: 'CLOCK OUT', body: 'End your shift now?', confirmLabel: 'CLOCK OUT →' })) act('attendance', 'clock_out', {}, 'CLOCKED OUT'); } } }, 'CLOCK OUT →'));
  } else {
    box.append(h('div', {}, 'SHIFT DONE · IN ', h('span', { class: 'mono' }, fmt.dt(row.In1)), ' · OUT ', h('span', { class: 'mono' }, fmt.dt(row.Out1)), ' · ', h('strong', {}, fmt.num(row.Hours1, 2) + ' H'), ' ', chip(row.Status1)));
  }
  box.append(h('div', { class: 'small muted' }, 'Forgot to clock in or out? Ask HR to record it with a reason. Nobody corrects their own attendance.'));
  return card('CLOCK', box);
}

async function myAttendance() {
  const m = await get('attendance', 'mine', { period: app.period });
  const s = m.summary || {};
  return card(`MY ATTENDANCE // ${app.period}`,
    h('div', { class: 'grid g4' }, stat(s.attendancePct === null || s.attendancePct === undefined ? 'N/A' : s.attendancePct + '%', 'ATTENDANCE'), stat(s.late || 0, 'LATE DAYS', { sub: `${s.lateMin || 0} MIN` }),
      stat(s.leave || 0, 'LEAVE DAYS'), stat((s.missing || []).length + (s.noClockOut || []).length, 'DAYS TO FIX WITH HR', { key: (s.missing || []).length + (s.noClockOut || []).length > 0, sub: [...(s.missing || []), ...(s.noClockOut || [])].join(' · ') })),
    simpleTable([{ label: 'DAY', render: (r) => fmt.date(r.Work1) }, { label: 'IN', render: (r) => fmt.dt(r.In1) }, { label: 'OUT', render: (r) => fmt.dt(r.Out1) },
      { label: 'HOURS', num: true, render: (r) => fmt.num(r.Hours1, 2) }, { label: 'STATUS', render: (r) => attChip(r.Status1) }, { key: 'LateMin1', label: 'LATE MIN', num: true }, { key: 'Notes1', label: 'NOTE' }], m.rows, { empty: 'NO RECORDS THIS MONTH' }));
}

async function myLeave() {
  const m = await get('leave', 'mine');
  const today = new Date().toISOString().slice(0, 10);
  return card('MY LEAVE',
    h('div', { class: 'row no-print' }, h('button', { class: 'primary sm', on: { click: requestLeave } }, 'REQUEST LEAVE →')),
    simpleTable([{ key: 'Type1', label: 'TYPE' }, { label: 'ALLOWANCE', num: true, render: (b) => b.allowance ?? '—' }, { key: 'approved', label: 'TAKEN / APPROVED', num: true }, { key: 'requested', label: 'WAITING', num: true },
      { label: 'LEFT', num: true, render: (b) => (b.left === null || b.left === undefined ? '—' : b.left) }, { label: 'POLICY', render: (b) => (b.status === 'proposed' ? h('span', { class: 'chip grey' }, 'PROPOSED') : '—') }], m.balances),
    simpleTable([{ key: 'Type1', label: 'TYPE' }, { label: 'FROM', render: (r) => fmt.date(r.Start1) }, { label: 'TO', render: (r) => fmt.date(r.End1) }, { label: 'HOURS', num: true, render: (r) => fmt.num(r.Hours1, 1) },
      { label: 'STATUS', render: (r) => chip(r.Status1) }, { key: 'ApproverName', label: 'DECIDED BY' },
      { label: '', render: (r) => (r.Status1 === 'Requested' || (r.Status1 === 'Approved' && r.Start1 > today)
        ? h('button', { class: 'sm', on: { click: async (ev) => { ev.stopPropagation(); if (await confirmModal({ title: 'CANCEL LEAVE', body: `${r.Type1} ${r.Start1} → ${r.End1}`, confirmLabel: 'CANCEL LEAVE →' })) act('leave', 'cancel', { id: r.LVEid1 }, 'LEAVE CANCELLED'); } } }, 'CANCEL →') : null) }],
    m.rows, { empty: 'NO LEAVE REQUESTS' }));
}

async function requestLeave() {
  const r = await formModal({
    title: 'REQUEST LEAVE', submitLabel: 'SEND REQUEST →',
    intro: 'Your manager (or HR) approves. No reason is asked: health details are never recorded here.',
    fields: [
      { name: 'Type1', label: 'Type', type: 'select', required: true, options: LEAVE_TYPES.filter((t) => t !== 'Holiday') },
      { name: 'Start1', label: 'First day', type: 'date', required: true }, { name: 'End1', label: 'Last day', type: 'date', required: true, validate: (v, all) => (all.Start1 && v < all.Start1 ? 'ENDS BEFORE IT STARTS' : null) },
    ],
    onSubmit: (v) => post('leave', 'request', v),
  });
  if (r) { toast(`REQUESTED // ${r.days} WORKING DAY(S)`); rerender(); }
}

async function myReviews() {
  const rows = await get('performance', 'mine');
  return card('MY REVIEWS & PLANS', rows.length ? simpleTable([
    { key: 'Type1', label: 'TYPE' }, { key: 'Cycle1', label: 'CYCLE' }, { label: 'PERIOD', render: (r) => `${fmt.date(r.Start1)} → ${fmt.date(r.End1)}` },
    { label: 'RATING', render: (r) => scoreChip(r.Rating1) }, { key: 'ReviewerName', label: 'REVIEWER' }, { label: 'STATUS', render: (r) => chip(r.Status1) },
    { label: '', render: (r) => h('button', { class: 'sm' + (r.Status1 === 'Submitted' ? ' primary' : ''), on: { click: (ev) => { ev.stopPropagation(); showReview(r); } } }, r.Status1 === 'Submitted' ? 'READ & ACKNOWLEDGE →' : 'OPEN →') },
  ], rows) : empty('NO REVIEWS YET'));
}

function showReview(r) {
  const g = parseGoals(r.Goals1);
  const body = h('div', { class: 'stack' },
    kv([['TYPE', r.Type1], ['CYCLE', r.Cycle1], ['REVIEWER', r.ReviewerName], ['RATING', scoreChip(r.Rating1)], ['STATUS', chip(r.Status1)]]),
    Object.keys(g.scores).length ? simpleTable([{ key: 'a', label: 'AREA' }, { label: 'SCORE', render: (x) => scoreChip(x.s) }, { key: 'd', label: 'BASIS' }],
      REVIEW_AREAS.filter((a) => g.scores[a] !== undefined).map((a) => ({ a, s: g.scores[a], d: typeof g.auto[a] === 'string' ? g.auto[a] : (g.auto[a]?.detail || '') }))) : null,
    r.Type1 === 'PIP' ? h('div', { class: 'banner' }, 'A PERFORMANCE IMPROVEMENT PLAN IS SUPPORT TO REACH THE STANDARD. IT IS NOT A DISMISSAL.') : null,
    card(r.Type1 === 'PIP' ? 'OBJECTIVES' : 'GOALS', h('div', { style: { whiteSpace: 'pre-wrap' } }, g.goals || '—')),
    card(r.Type1 === 'PIP' ? 'SUPPORT' : 'STRENGTHS', h('div', { style: { whiteSpace: 'pre-wrap' } }, r.Strengths1 || '—')),
    card(r.Type1 === 'PIP' ? 'GAP AND STANDARD' : 'TO IMPROVE', h('div', { style: { whiteSpace: 'pre-wrap' } }, r.Improve1 || '—')));
  const m = modal({ title: `${r.Type1.toUpperCase()} // ${r.Cycle1}`, wide: true, body,
    footer: r.Status1 === 'Submitted' ? [h('button', { class: 'primary', on: { click: async () => {
      const note = await confirmModal({ title: 'ACKNOWLEDGE', body: 'Acknowledging means you have read it, not that you agree. Add your comments if you want them on record.', reason: 'Your comments (optional)', reasonRequired: false, confirmLabel: 'ACKNOWLEDGE →' });
      if (note === null) return; m.close(); act('performance', 'acknowledge', { id: r.REVid1, Note1: note || undefined }, 'ACKNOWLEDGED');
    } } }, 'ACKNOWLEDGE →')] : null });
}

async function enpsCard() {
  const s = await get('performance', 'enps_status');
  if (!s.open) return card('eNPS SURVEY', empty('NO SURVEY OPEN'));
  if (s.answered) return card(`eNPS SURVEY // ${s.open}`, h('div', { class: 'banner' }, '● THANK YOU // YOUR ANSWER IS RECORDED WITHOUT YOUR NAME'));
  return card(`eNPS SURVEY // ${s.open}`, h('p', {}, 'How likely are you to recommend KAM TEAM as a place to work? Anonymous: your answer is stored with your division only, never your name; divisions with fewer than 5 answers are not shown.'),
    h('button', { class: 'primary', on: { click: async () => {
      const r = await formModal({ title: `eNPS // ${s.open}`, submitLabel: 'SEND ANONYMOUSLY →', fields: [
        { name: 'Score1', label: '0 (not at all) to 10 (extremely likely)', type: 'select', required: true, options: Array.from({ length: 11 }, (_, i) => String(i)) },
        { name: 'Comment1', label: 'What would make it a better place to work? (optional)', type: 'textarea', hint: 'Do not write names. ' + RELIGION_HINT },
      ], onSubmit: (v) => post('performance', 'enps_answer', v) });
      if (r) { toast('THANK YOU // RECORDED ANONYMOUSLY'); rerender(); }
    } } }, 'ANSWER THE SURVEY →'));
}

function docsCard(prof) {
  return card('MY DOCUMENTS & CERTIFICATES',
    simpleTable([{ key: 'Kind1', label: 'KIND' }, { key: 'Name1', label: 'DOCUMENT' }, { label: 'CLASS', render: (f) => chip(f.Class1) }, { label: 'EXPIRES', render: (f) => fmt.date(f.Expires1) }, { label: 'ADDED', render: (f) => fmt.date(f.FILdate1) }], prof.documents, { empty: 'NO DOCUMENTS ON FILE' }),
    h('h4', {}, 'CERTIFICATE OF EMPLOYMENT'),
    simpleTable([{ label: 'REQUEST', render: (t) => h('span', { class: 'mono' }, 'TSK-' + t.TSKid1) }, { label: 'ASKED', render: (t) => fmt.date(t.TSKdate1) }, { label: 'DUE', render: (t) => fmt.date(t.Due1) }, { label: 'STATUS', render: (t) => chip(t.Status1) }], prof.coe, { empty: 'NO COE REQUESTS' }),
    h('div', { class: 'row no-print' }, h('button', { class: 'sm', on: { click: async () => {
      const r = await formModal({ title: 'REQUEST A CERTIFICATE OF EMPLOYMENT', submitLabel: 'REQUEST COE →', intro: 'HR issues it within 3 working days.',
        fields: [{ name: 'Purpose', label: 'Purpose (optional, e.g. bank loan, visa)', type: 'text' }], onSubmit: (v) => post('separation', 'coe_request', v) });
      if (r) { toast('COE REQUESTED'); rerender(); }
    } } }, 'REQUEST COE →')));
}

async function teamCard() {
  const rows = await get('me', 'team');
  return card('MY TEAM // TODAY', simpleTable([
    { label: 'PERSON', render: person }, { key: 'Title1', label: 'POSITION' }, { label: 'STATUS', render: (r) => chip(r.Status1) },
    { label: 'TODAY', render: (r) => (r.OnLeave ? chip('Leave') : r.Today ? attChip(r.Today) : h('span', { class: 'chip grey' }, `SHIFT ${hhmm(r.ShiftStart1)}`)) },
    { label: 'LATE MIN', num: true, render: (r) => r.LateMin1 || '—' }, { label: 'LEAVE WAITING', num: true, render: (r) => Number(r.PendingLeave) || '—' },
    { label: 'PROBATION ENDS', render: (r) => (r.Type1 === 'Probationary' ? fmt.date(r.Probation1) : '—') },
  ], rows, { empty: 'NO DIRECT REPORTS', onRow: app.can('chro.employees.view') ? (r) => { location.hash = '#/employees/' + r.EMPid1; } : null }),
  app.can('chro.leave.approve') ? h('div', { class: 'row no-print' }, h('button', { class: 'sm', on: { click: () => { location.hash = '#/leave'; } } }, 'DECIDE LEAVE →')) : null);
}

export async function reportConcern() {
  const r = await formModal({
    title: 'REPORT A CONCERN', submitLabel: 'SEND TO HR →', wide: true,
    intro: h('div', { class: 'stack' }, h('p', { class: 'small' }, 'Goes to HR, not to your supervisor. Harassment, fraud, safety and retaliation reports go straight to the CHRO. Retaliation against anyone who reports in good faith is itself a disciplinary offence.'),
      h('p', { class: 'small muted' }, 'A security problem (hacked account, lost laptop, leaked password)? Use REPORT SECURITY INCIDENT → instead.')),
    fields: [
      { name: 'Kind', label: 'What kind of concern', type: 'select', required: true, options: REPORT_KINDS },
      { name: 'Incident1', label: 'When it happened (if one date)', type: 'date' },
      { name: 'Allegation1', label: 'What happened', type: 'textarea', required: true, rows: 6, hint: 'Facts: what, when, where, who saw it. Never paste passwords. ' + RELIGION_HINT },
    ],
    onSubmit: (v) => post('cases', 'report', v),
  });
  if (r) modal({ title: 'RECEIVED', body: h('div', { class: 'banner' }, r.message || 'RECEIVED BY HR') });
}
