// COO 03 // QA (QA Reviewer Manual). Queue by sub-step, the review page (intake, assignment, checklist PASS / FAIL / N/A /
// HOLD / RETEST, the four Software QA tests, defect log, clearance), defects, QA exceptions and the QA report with denominators.
import { h, fmt, chip, card, simpleTable, dataTable, pageHead, tabset, formModal, modal, kv, toast, checklist, stat } from '../../shared/ui/ui.js';
import { app, get, post, users, rerender, byMonth } from '../../shared/ui/core.js';
import { recordPanels, userOptions } from '../../shared/ui/panels.js';
import { SEVERITIES, CHECK_RESULTS, act, withReason, tid, banner, flag, taskStatus, aiBanner, late, pkgTag, NOT_ACCEPTANCE } from './lib.js';

export async function qa(el, params = []) {
  if (params[0] && /^\d+$/.test(params[0])) { await reviewPage(el, Number(params[0])); return; }
  el.append(pageHead('COO // 03 // QA', 'Quality', 'assurance'));
  el.append(banner(NOT_ACCEPTANCE));
  el.append(tabset([
    { id: 'queue', label: 'QUEUE', render: queue },
    { id: 'defects', label: 'DEFECTS', render: defects },
    app.canAny(['coo.qa.exception.request', 'coo.qa.exception.decide', 'coo.qa.assign']) ? { id: 'exceptions', label: 'QA EXCEPTIONS', render: exceptions } : null,
    app.canAny(['coo.qa.review', 'coo.qa.assign', 'coo.projects.manage', 'coo.kpi.view']) ? { id: 'report', label: 'QA REPORT', render: byMonth(report) } : null,
  ], params[0] === 'exceptions' ? 'exceptions' : undefined));
}

async function queue(el) {
  const st = { mine: app.can('coo.qa.review') && !app.can('coo.qa.assign') ? '1' : '', step: '' };
  const box = h('div');
  const mine = h('select', { 'aria-label': 'Reviewer' }, h('option', { value: '' }, 'ALL FOR REVIEW'), h('option', { value: '1' }, 'ASSIGNED TO ME'));
  const step = h('select', { 'aria-label': 'Step' }, ['', 'AWAITING REVIEWER', 'IN QA', 'QA HOLD', 'QA PASS // SEND TO CLIENT', 'CLIENT REVIEW'].map((s) => h('option', { value: s }, s || 'ALL STEPS')));
  mine.value = st.mine;
  const load = async () => {
    const rows = await get('qa', 'queue', { mine: mine.value, step: step.value });
    box.replaceChildren(simpleTable([{ label: 'TASK', render: (t) => tid(t.DLVid1) }, { key: 'Project', label: 'PROJECT', mono: true }, { key: 'Title1', label: 'TITLE' }, { key: 'ProducerName', label: 'PRODUCER' },
      { label: 'STEP', render: (t) => h('span', {}, h('span', { class: 'chip grey' }, t.step), t.security ? flag('R', 'CTO REVIEW') : null, Number(t.Technical1) ? h('span', { class: 'chip grey' }, 'TECH') : null) },
      { label: 'REVIEWER', render: (t) => (t.round ? `${t.round.Reviewer} (R${t.round.Round1})` : '—') }, { label: 'WAITING', render: (t) => flag(t.waitingHrs > 24 ? 'R' : 'A', t.waitingHrs + ' H') }],
    rows, { onRow: (t) => { location.hash = '#/qa/' + t.DLVid1; }, empty: 'NO OPEN ITEMS // QUEUE CLEAR' }));
  };
  mine.addEventListener('change', load); step.addEventListener('change', load);
  el.append(h('div', { class: 'row' }, mine, step), box);
  await load();
}

async function defects(el) {
  el.append(dataTable({
    load: (p) => get('qa', 'defects', p), initialFilters: { open: '1' },
    filters: [{ name: 'open', label: 'OPEN', options: [{ value: '1', label: 'OPEN / FIXED / REOPENED' }] }, { name: 'severity', label: 'SEVERITY', options: SEVERITIES },
      { name: 'status', label: 'STATUS', options: ['Open', 'Fixed', 'Verified', 'Reopened', 'Waived'] }, { name: 'mine', label: 'MINE', options: [{ value: '1', label: 'ASSIGNED TO ME' }] }],
    columns: [{ label: 'DEF', render: (f) => h('span', { class: 'mono' }, 'DEF-' + f.DEFid1), sort: 'id' }, { label: 'SEVERITY', render: (f) => h('span', {}, chip(f.Severity1), Number(f.Security1) ? flag('R', 'SECURITY') : null), sort: 'severity' },
      { key: 'Title1', label: 'DEFECT' }, { label: 'TASK', render: (f) => `T-${f.DLVid1} R${f.Round1}` }, { key: 'Project', label: 'PROJECT', mono: true }, { key: 'AssignName', label: 'OWNER' },
      { label: 'DUE', render: (f) => late(f.Due1, f.Status1), sort: 'due' }, { label: 'STATUS', render: (f) => chip(f.Status1), sort: 'status' }],
    onRow: (f) => { location.hash = '#/qa/' + f.DLVid1; },
  }));
}

async function exceptions(el) {
  const rows = await get('qa', 'exceptions');
  el.append(h('p', { class: 'small muted' }, 'A QA_EXCEPTION lets a non-independent reviewer check a task when staffing does not permit, with the arrangement recorded. Technical tasks go to the CTO, who decides in the CTO system.'));
  el.append(simpleTable([{ label: 'TASK', render: (t) => h('span', { class: 'mono' }, 'TSK-' + t.TSKid1) }, { key: 'Title1', label: 'REQUEST' }, { key: 'FromName', label: 'REQUESTED BY' },
    { label: 'TO', render: (t) => t.ToSys1.toUpperCase() }, { label: 'STATUS', render: (t) => chip(t.Status1) }, { label: 'ARRANGEMENT', render: (t) => h('div', { class: 'small', style: { whiteSpace: 'pre-wrap' } }, t.Note1 || '') },
    { label: '', render: (t) => (t.Status1 === 'Open' && t.ToSys1 === 'coo' && app.can('coo.qa.exception.decide') && t.Uid1 !== app.me.Uid1 ? h('div', { class: 'row' },
      h('button', { class: 'sm primary', on: { click: () => withReason(`APPROVE // ${t.Title1}`, 'qa', 'exception_decide', { id: t.TSKid1, decision: 'Approved' }, { label: 'Arrangement (who checks what)', confirmLabel: 'APPROVE →' }) } }, 'APPROVE →'),
      h('button', { class: 'sm danger', on: { click: () => withReason(`REJECT // ${t.Title1}`, 'qa', 'exception_decide', { id: t.TSKid1, decision: 'Rejected' }, { confirmLabel: 'REJECT →', danger: true }) } }, 'REJECT →')) : null) }],
  rows, { empty: 'NO QA EXCEPTIONS' }));
}

async function report(el) {
  const r = await get('qa', 'report', { period: app.period });
  const p = (n, d) => (d ? `${(n * 100 / d).toFixed(1)}% (${n} / ${d})` : `N/A (0 / 0)`);
  el.append(h('div', { class: 'print-only mono small' }, `KAM TEAM // QA REPORT // ${r.period}`));
  el.append(h('div', { class: 'grid g4' }, stat(r.reviewed, 'TASKS REVIEWED'), stat(p(r.firstPass.pass, r.firstPass.of), 'FIRST-PASS RATE'),
    stat(`${r.retests.pass} PASS / ${r.retests.fail} FAIL`, 'RETEST OUTCOMES', { sub: `OF ${r.retests.of} RETEST ROUNDS` }), stat(r.turnaround.hours !== null ? r.turnaround.hours + ' H' : 'N/A', 'REVIEW TURNAROUND', { sub: `AVG OF ${r.turnaround.of} ROUNDS (SUBMITTED → COMPLETED)` })));
  el.append(h('div', { class: 'grid g2' },
    card('OPEN DEFECTS BY SEVERITY', simpleTable([{ label: 'SEVERITY', render: (x) => chip(x.Severity1) }, { key: 'n', label: 'OPEN', num: true }, { key: 'security', label: 'SECURITY', num: true }], r.openBySeverity, { empty: 'NO OPEN DEFECTS' })),
    card('REPEAT DEFECTS (SAME TITLE, SAME PROJECT)', simpleTable([{ key: 'Project', label: 'PROJECT', mono: true }, { key: 'Title1', label: 'DEFECT' }, { key: 'n', label: 'TIMES', num: true }], r.repeat, { empty: 'NO REPEATS' }))));
  el.append(card(`EXCEPTIONS (${r.exceptions.length}) · QA HOLDS NOW: ${r.holds}`, simpleTable([{ label: 'TASK', render: (t) => 'TSK-' + t.TSKid1 }, { key: 'Title1', label: 'EXCEPTION' }, { label: 'STATUS', render: (t) => chip(t.Status1) }], r.exceptions, { empty: 'NO QA EXCEPTIONS THIS PERIOD' })));
  el.append(h('button', { class: 'sm no-print', on: { click: () => window.print() } }, 'PRINT QA REPORT →'));
}

// ---------------- review page ----------------
async function reviewPage(el, id) {
  const d = await get('qa', 'get', { id });
  const p = d.project;
  const last = d.rounds[d.rounds.length - 1];
  el.append(pageHead(`COO // 03 // QA // T-${d.DLVid1}`, d.Title1, '', [h('a', { href: '#/qa', class: 'btn' }, '← QA'), h('a', { href: '#/projects/task/' + d.DLVid1, class: 'btn' }, 'TASK RECORD →')]));
  if (p.AiLimit1) el.append(aiBanner(p));
  if (d.security) el.append(banner(d.security, 'red'));
  el.append(banner(d.note));
  el.append(h('div', { class: 'row' }, taskStatus({ ...d, step: d.step }), h('span', { class: 'mono small' }, `${p.Code1} · `), pkgTag(p.Package1, p.PackageName), Number(d.Technical1) ? h('span', { class: 'chip ink' }, 'TECHNICAL // SOFTWARE QA') : null));
  const btns = [];
  if (d.Status1 === 'For Review' && app.can('coo.qa.assign') && (!last || ['Fail', 'Hold', null].includes(last.Result1))) btns.push(h('button', { class: 'sm primary', on: { click: () => assign(d) } }, last && last.Result1 !== 'Fail' ? 'CHANGE REVIEWER →' : 'ASSIGN REVIEWER →'));
  if (d.canReview) {
    if (last.Result1 === null) btns.push(h('button', { class: 'sm', on: { click: () => withReason(`QA HOLD // T-${d.DLVid1}`, 'qa', 'hold', { id: d.DLVid1 }, { label: 'What is missing (information, access or evidence)', confirmLabel: 'HOLD →' }) } }, 'INTAKE HOLD →'));
    btns.push(h('button', { class: 'sm primary', on: { click: () => reviewForm(d) } }, 'RECORD REVIEW →'));
    btns.push(h('button', { class: 'sm', on: { click: () => defectForm(d) } }, 'LOG DEFECT →'));
  }
  if (app.can('coo.qa.exception.request') && !['Completed', 'Cancelled'].includes(d.Status1) && (!d.exception || d.exception.Status1 !== 'Open')) btns.push(h('button', { class: 'sm', on: { click: () => exceptionForm(d) } }, 'REQUEST QA EXCEPTION →'));
  el.append(h('div', { class: 'row no-print' }, btns));
  el.append(h('div', { class: 'grid g2' },
    card('INTAKE (MANUAL sec 06)', checklist(d.intake.map((i) => ({ ok: i.ok, label: i.label, detail: i.detail }))),
      d.Url1 ? h('div', {}, 'DELIVERABLE: ', h('a', { href: d.Url1, target: '_blank', rel: 'noopener' }, d.Url1)) : null),
    card('SCOPE & CRITERIA', kv([['SCOPE', d.Scope1], ['ACCEPTANCE CRITERIA', d.Criteria1], ['PRODUCER', d.ProducerName], ['VERSION', d.Version1], ['DEADLINE', late(d.Due1, d.Status1)],
      ['CLIENT ACCEPTANCE', Number(d.ClientReq1) ? 'REQUIRED AFTER QA' : 'NOT REQUIRED'], ['QA EXCEPTION', d.exception ? `${d.exception.Status1} (TSK-${d.exception.TSKid1})` : '—']]))));
  for (const q of [...d.rounds].reverse()) {
    const items = (() => { try { return JSON.parse(q.Checklist1 || '[]'); } catch (e) { return []; } })();
    el.append(card(`ROUND ${q.Round1} // ${q.ReviewerName} // ${q.Result1 || 'IN QA'}`, kv([['VERSION', q.Version1], ['ASSIGNED BY', q.AssignedBy], ['COMPLETED', fmt.dt(q.Completed1)],
      ['TESTS F / I / S / R', [q.TestFunc1, q.TestInteg1, q.TestSec1, q.TestRel1].map((x) => x || '—').join(' / ')], ['NOTES', q.Notes1]]),
    items.length ? simpleTable([{ key: 'check', label: 'CHECK' }, { label: 'RESULT', render: (c) => chip({ PASS: 'Pass', FAIL: 'Fail', HOLD: 'Hold', RETEST: 'Reopened', 'N/A': 'N/A' }[c.result] || c.result) }, { key: 'note', label: 'NOTE' }], items) : null));
  }
  el.append(card('DEFECTS', simpleTable([{ label: 'DEF', render: (f) => h('span', { class: 'mono' }, 'DEF-' + f.DEFid1) }, { label: 'R', render: (f) => 'R' + f.Round1 },
    { label: 'SEVERITY', render: (f) => h('span', {}, chip(f.Severity1), Number(f.Security1) ? flag('R', 'SECURITY') : null) }, { key: 'Title1', label: 'DEFECT' },
    { label: 'EXPECTED / ACTUAL', render: (f) => h('div', { class: 'small' }, h('div', {}, 'EXPECTED: ' + (f.Expected1 || '—')), h('div', {}, 'ACTUAL: ' + (f.Actual1 || '—'))) },
    { key: 'AssignName', label: 'OWNER' }, { label: 'STATUS', render: (f) => chip(f.Status1) }, { label: '', render: (f) => defectActions(f, d) }], d.defects, { empty: 'NO DEFECTS LOGGED' })));
  el.append(card('NOTES · EVIDENCE · HISTORY', recordPanels('coo_deliverables_tb1:' + d.DLVid1, { portalToggle: true, kinds: ['Evidence', 'Other'], defaultKind: 'Evidence', noteTypes: ['Review', 'Comment', 'Internal'] })));
}

function defectActions(f, d) {
  const b = [];
  if (f.Status1 === 'Fixed' && app.can('coo.qa.verify') && f.AssignUid1 !== app.me.Uid1 && d.ProducerUid1 !== app.me.Uid1) {
    b.push(h('button', { class: 'sm primary', on: { click: () => withReason(`VERIFY DEF-${f.DEFid1}`, 'qa', 'defect_verify', { id: f.DEFid1 }, { label: 'How it was verified (optional)', required: false, confirmLabel: 'VERIFY →' }) } }, 'VERIFY →'));
    b.push(h('button', { class: 'sm', on: { click: () => withReason(`REOPEN DEF-${f.DEFid1}`, 'qa', 'defect_reopen', { id: f.DEFid1 }, { label: 'What still fails', confirmLabel: 'REOPEN →' }) } }, 'REOPEN →'));
  }
  if (f.Severity1 === 'Minor' && ['Open', 'Reopened', 'Fixed'].includes(f.Status1) && app.can('coo.projects.manage')) {
    b.push(h('button', { class: 'sm', on: { click: () => withReason(`WAIVE DEF-${f.DEFid1} (MINOR)`, 'qa', 'defect_waive', { id: f.DEFid1 }, { label: 'Documented approval (why it is acceptable)', confirmLabel: 'WAIVE →' }) } }, 'WAIVE →'));
  }
  return b.length ? h('div', { class: 'row' }, b) : null;
}

async function assign(d) {
  // Everyone who may review (QA, Software QA and All Access people), by permission and not by job role; never the producer.
  const qaOpts = (await users('', Number(d.Technical1) ? 'coo.qa.test' : 'coo.qa.review')).filter((u) => Number(u.Uid1) !== Number(d.ProducerUid1))
    .map((u) => ({ value: u.Uid1, label: `${u.Unamefull1} · ${u.Title1 || (['QA', 'QAENG'].includes(u.Utype1) ? u.Utype1 : 'All Access')}` }));
  const r = await formModal({ title: `ASSIGN REVIEWER // T-${d.DLVid1}`, intro: 'Never the producer, never someone who logged hours on the task (unless a QA_EXCEPTION is approved).' + (Number(d.Technical1) ? ' Technical work goes to someone who may run the Software QA tests.' : ''),
    fields: [{ name: 'ReviewerUid1', label: 'Reviewer', type: 'select', required: true, options: qaOpts }], onSubmit: (v) => post('qa', 'assign', { id: d.DLVid1, ...v }) });
  if (r) { toast(r.message); rerender(); }
}

async function reviewForm(d) {
  const rows = d.checklist.map((c, i) => {
    const sel = h('select', { 'aria-label': c }, CHECK_RESULTS.map((x) => h('option', { value: x }, x)));
    const note = h('input', { type: 'text', 'aria-label': 'Note for ' + c, placeholder: 'N/A needs a reason' });
    return { c, sel, note, tr: h('tr', {}, h('td', { class: 'small' }, `${i + 1}. ${c}`), h('td', {}, sel), h('td', {}, note)) };
  });
  const tests = Number(d.Technical1) ? ['TestFunc1', 'TestInteg1', 'TestSec1', 'TestRel1'].map((k) => {
    const s = h('select', { 'aria-label': k }, h('option', { value: '' }, '—'), ['Pass', 'Fail', 'N/A'].map((x) => h('option', { value: x }, x.toUpperCase()))); return { k, s };
  }) : [];
  const testNote = h('input', { type: 'text', 'aria-label': 'Test note', placeholder: 'Reason for any N/A test' });
  const notes = h('textarea', { rows: 3, 'aria-label': 'Review notes' });
  const err = h('div', { class: 'err', role: 'alert' });
  const defs = [];
  const defBox = h('div', { class: 'small' });
  const addDef = async () => { const v = await defectFields(d, true); if (v) { defs.push(v); defBox.append(h('div', {}, chip(v.Severity1), ' ', v.Title1)); } };
  const body = h('div', { class: 'stack' },
    h('p', { class: 'small muted' }, 'Any FAIL or RETEST → Fail (defects returned). Otherwise any HOLD → Hold. There is no numeric pass score. ' + NOT_ACCEPTANCE),
    h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'CHECK (UNIVERSAL + ' + d.project.Package1 + ')'), h('th', {}, 'RESULT'), h('th', {}, 'NOTE'))), h('tbody', {}, rows.map((r) => r.tr)))),
    tests.length ? card('SOFTWARE QA TESTS (ALL PASS OR N/A WITH A REASON)', h('div', { class: 'row' }, tests.map((t) => h('label', {}, { TestFunc1: 'FUNCTIONALITY ', TestInteg1: 'INTEGRATION ', TestSec1: 'SECURITY ', TestRel1: 'RELIABILITY ' }[t.k], t.s)), testNote)) : null,
    h('div', { class: 'field' }, h('label', {}, 'Review notes'), notes),
    h('div', {}, h('button', { class: 'sm', type: 'button', on: { click: addDef } }, 'ADD DEFECT →'), defBox), err);
  const save = h('button', { class: 'primary' }, 'SAVE REVIEW →');
  const m = modal({ title: `QA REVIEW // T-${d.DLVid1} ROUND ${d.rounds[d.rounds.length - 1].Round1}`, body, wide: true, footer: [h('button', { on: { click: () => m.close() } }, 'CANCEL'), save] });
  save.addEventListener('click', async () => {
    err.textContent = '';
    const checklistV = rows.map((r) => ({ check: r.c, result: r.sel.value, note: r.note.value.trim() }));
    const miss = checklistV.find((x) => x.result === 'N/A' && !x.note);
    if (miss) { err.textContent = `N/A NEEDS A REASON: ${miss.check}`; return; }
    const body = { id: d.DLVid1, checklist: checklistV, Notes1: notes.value.trim(), defects: defs, TestNote1: testNote.value.trim() };
    for (const t of tests) body[t.k] = t.s.value;
    save.disabled = true;
    try { const r = await post('qa', 'review', body); m.close(); toast(r.message); rerender(); } catch (e) { err.textContent = e.message; } finally { save.disabled = false; }
  });
}

async function defectFields(d, collectOnly = false) {
  const users_ = await userOptions();
  return formModal({ title: collectOnly ? 'ADD DEFECT TO THIS REVIEW' : `LOG DEFECT // T-${d.DLVid1}`, wide: true,
    intro: 'Critical = hold + escalate (security → CTO now). Major = correct + retest. Minor = correct or waived by the PM. Observation = recorded only.', fields: [
      { name: 'Severity1', label: 'Severity', type: 'select', required: true, options: SEVERITIES, value: 'Major' },
      { name: 'Security1', label: 'Security defect (goes straight to the CTO, blocks delivery)', type: 'checkbox' },
      { name: 'Title1', label: 'Title', type: 'text', required: true },
      { name: 'Expected1', label: 'Expected', type: 'textarea' }, { name: 'Actual1', label: 'Actual', type: 'textarea' },
      { name: 'Description1', label: 'Reproduction steps', type: 'textarea' }, { name: 'Version1', label: 'Affected version', type: 'text', value: d.Version1 },
      { name: 'AssignUid1', label: 'Owner (default: the producer)', type: 'select', options: users_, value: d.ProducerUid1 }, { name: 'Due1', label: 'Due', type: 'date' }],
    onSubmit: collectOnly ? (v) => v : (v) => post('qa', 'defect_add', { id: d.DLVid1, ...v }) });
}
async function defectForm(d) { const r = await defectFields(d); if (r) { toast(r.message || 'DEFECT LOGGED'); rerender(); } }

async function exceptionForm(d) {
  const r = await formModal({ title: `REQUEST QA EXCEPTION // T-${d.DLVid1}`, intro: 'Only when staffing does not permit an independent reviewer. ' + (Number(d.Technical1) ? 'Technical: the CTO decides.' : 'The COO decides.'), fields: [
    { name: 'ReviewerUid1', label: 'Proposed reviewer', type: 'select', required: true, options: await userOptions() },
    { name: 'Note1', label: 'Why, and the arrangement (who double-checks what)', type: 'textarea', required: true }], onSubmit: (v) => post('qa', 'exception_request', { id: d.DLVid1, ...v }) });
  if (r) { toast(r.message); rerender(); }
}
