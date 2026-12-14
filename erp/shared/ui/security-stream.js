// ============================================================================
// KAM ERP - SECURITY REPORTS stream (every department's 00 OVERVIEW).
// Reports sent with REPORT SECURITY INCIDENT → from this system, and how far the CTO team has taken each one:
// RECEIVED → INVESTIGATING → CONTAINED → RESOLVED → CLOSED, or NO INCIDENT with the CTO's reply.
// Staff see their own reports; the department chief (and the CEO) see the whole department.
// Only the title, the CTO's reply and the incident's code / severity / status are shown (never evidence or notes).
// ============================================================================
import { h, fmt, chip, card, simpleTable } from './ui.js';
import { get, reportSecurity } from './core.js';

const STEPS = ['Received', 'Investigating', 'Contained', 'Resolved', 'Closed'];
const DONE = ['Resolved', 'Closed', 'No incident', 'Reviewed'];

/** ●●●○○ + the stage label. */
function progress(r) {
  if (r.stage === 'No incident' || r.stage === 'Reviewed') return h('span', {}, chip(r.stage === 'No incident' ? 'NO INCIDENT' : 'REVIEWED'));
  const at = STEPS.indexOf(r.stage);
  return h('span', { class: 'sec-steps', title: STEPS.join(' → ') },
    h('span', { class: 'mono', 'aria-hidden': 'true' }, STEPS.map((_, k) => (k <= at ? '●' : '○')).join('')), ' ', chip(r.stage.toUpperCase()));
}

function status(r) {
  if (r.stage === 'Received') {
    const late = r.Due1 && new Date(r.Due1.replace(' ', 'T')) < new Date();
    return h('span', { class: 'small' + (late ? ' err' : '') }, late ? 'CTO RESPONSE IS LATE // CALL THE CTO' : `CTO picks it up by ${fmt.dt(r.Due1)}`);
  }
  if (r.inc) return h('span', { class: 'small' }, h('span', { class: 'mono' }, r.incident), ` · ${r.inc.Severity1} · ${r.inc.Type1}`, r.inc.Resolved1 ? ` · resolved ${fmt.date(r.inc.Resolved1)}` : r.inc.Contained1 ? ` · contained ${fmt.date(r.inc.Contained1)}` : '');
  if (r.reply) return h('span', { class: 'small' }, 'CTO: ', r.reply);
  return h('span', { class: 'small muted' }, `Handled ${fmt.date(r.Done1)}`);
}

/** Card for a department overview; null if the stream cannot be loaded. */
export async function securityStream() {
  let d;
  try { d = await get('common', 'security_reports'); } catch (e) { return null; }
  if (!d || !Array.isArray(d.rows)) return null;
  const sys = String(d.system || '').toUpperCase();
  const dept = d.scope === 'department';
  const active = d.rows.filter((r) => !DONE.includes(r.stage)).length;
  const cols = [
    { label: 'REPORT', render: (r) => h('span', { class: 'mono' }, 'TSK-' + r.TSKid1) },
    { label: 'SENT', render: (r) => fmt.dt(r.TSKdate1) },
    { label: 'WHAT', render: (r) => String(r.Title1 || '').replace(/^SECURITY REPORT:\s*/, '') },
    dept ? { label: 'BY', render: (r) => (r.mine ? 'You' : r.FromName) } : null,
    { label: 'STAGE', render: progress },
    { label: 'CTO TEAM', render: status },
  ].filter(Boolean);
  return card(`SECURITY REPORTS // ${sys} STREAM${active ? ` // ${active} ACTIVE` : ''}`,
    h('p', { class: 'small muted' }, (dept ? `Every security report sent from the ${sys} system in the last 180 days` : 'Your security reports from the last 180 days'),
      ' and how far the CTO team has taken them. The CTO picks up every report within 1 hour. Details, evidence and notes stay with the CTO.'),
    simpleTable(cols, d.rows, { empty: 'NO SECURITY REPORTS // USE REPORT SECURITY INCIDENT → THE MOMENT YOU SUSPECT ONE' }),
    h('div', { class: 'row' }, h('button', { class: 'sm btn-sec', on: { click: async () => { await reportSecurity(); location.reload(); } } }, 'REPORT SECURITY INCIDENT →')));
}
