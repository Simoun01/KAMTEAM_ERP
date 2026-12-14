// COO 09b // INCIDENT NOTICES & CONTINUITY. CLIENT_NOTICE tasks from the CTO with their countdown and the notice template
// (no guessing, no downplaying), 2-hourly updates for a system down, continuity check-ins with a live board, and the
// scenario playbook (KT-IT-005, KT-IT-006 sec 4).
import { h, fmt, chip, card, simpleTable, pageHead, tabset, formModal, kv, toast, countdown, stat } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { act, banner } from './lib.js';
import { answerCheckin } from './m_overview.js';

export async function continuity(el, params = []) {
  if (params[0] === 'notice' && params[1]) { await noticePage(el, Number(params[1])); return; }
  el.append(pageHead('COO // 09B // INCIDENT NOTICES & CONTINUITY', 'Notices &', 'continuity'));
  el.append(tabset([
    app.can('coo.notices.send') ? { id: 'notices', label: 'CLIENT NOTICES', render: notices } : null,
    { id: 'checkin', label: 'CHECK-IN', render: checkins },
    { id: 'playbook', label: 'SCENARIO PLAYBOOK', render: playbook },
  ]));
}

async function notices(el) {
  const rows = await get('continuity', 'notices');
  el.append(h('p', { class: 'small muted' }, 'Deadlines: 24 h for personal-data exposure (CEO-approved wording) · 2 h for a client system down, then an update every 2 hours · 1 business day for an affected service.'));
  el.append(simpleTable([{ label: 'TASK', render: (t) => 'TSK-' + t.TSKid1 }, { key: 'Incident', label: 'INCIDENT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { key: 'Title1', label: 'NOTICE' }, { key: 'AssignName', label: 'ACCOUNT MANAGER' },
    { label: 'DEADLINE', render: (t) => (t.Status1 === 'Open' ? countdown(t.Due1) : `SENT ${fmt.dt(t.Done1)}`) },
    { label: 'UPDATES', render: (t) => (t.every2h && t.nextUpdate ? h('span', {}, `${t.updates} · NEXT `, countdown(t.nextUpdate)) : String(t.updates)) }, { label: 'STATUS', render: (t) => chip(t.Status1) }],
  rows, { onRow: (t) => { location.hash = '#/continuity/notice/' + t.TSKid1; }, empty: 'NO CLIENT NOTICES // QUEUE CLEAR' }));
}

async function noticePage(el, id) {
  const t = await get('continuity', 'notice', { id });
  el.append(pageHead(`COO // 09B // NOTICE TSK-${t.TSKid1}`, t.Company1 || 'Client notice', '', [h('a', { href: '#/continuity', class: 'btn' }, '← NOTICES')]));
  if (t.Status1 === 'Open') el.append(h('div', { class: 'row' }, 'DEADLINE ', countdown(t.Due1)));
  if (t.ceo) el.append(banner(`PERSONAL DATA // CEO APPROVAL OF THE WORDING: ${t.ceo.Status1.toUpperCase()} (TSK-${t.ceo.TSKid1})`, t.ceo.Status1 === 'Approved' ? 'warn' : 'red'));
  el.append(h('div', { class: 'row no-print' },
    t.Status1 === 'Open' ? h('button', { class: 'primary sm', on: { click: () => send(t) } }, 'SEND NOTICE →') : null,
    h('button', { class: 'sm', on: { click: () => update(t) } }, 'RECORD UPDATE →')));
  el.append(card('NOTICE FROM THE CTO', kv(Object.entries(t.labels).map(([k, l]) => [l, t.parts[k]])), h('pre', { class: 'small', style: { whiteSpace: 'pre-wrap' } }, t.Note1 || '')));
  el.append(card('UPDATES', t.updates.length ? h('div', {}, t.updates.map((n) => h('div', { class: 'note' }, h('div', { class: 'mono small muted' }, `${n.Author} · ${fmt.dt(n.NOTdate1)}`), h('div', {}, n.Body1)))) : h('div', { class: 'empty' }, 'NO UPDATES YET')));
}
async function send(t) {
  const fields = Object.entries(t.labels).map(([k, l]) => ({ name: k, label: l, type: k === 'contact' ? 'text' : 'textarea', required: true, value: t.parts[k] }));
  const r = await formModal({ title: `SEND CLIENT NOTICE // ${t.Company1 || ''}`, wide: true, intro: 'Facts only. Put what is not known under STILL UNKNOWN. No guessing, no downplaying.', fields: [...fields,
    { name: 'Channel1', label: 'Channel', type: 'select', required: true, options: ['Email', 'Phone + Email', 'Portal + Email', 'Meeting'] }, { name: 'Recipients1', label: 'Recipients (role / name)', type: 'text', required: true }],
  submitLabel: 'SEND NOTICE →', onSubmit: (v) => post('continuity', 'notice_send', { id: t.TSKid1, ...v }) });
  if (r) { toast(r.message); rerender(); }
}
async function update(t) {
  const r = await formModal({ title: `UPDATE // TSK-${t.TSKid1}`, fields: [{ name: 'Body1', label: 'Update sent to the client', type: 'textarea', required: true }], onSubmit: (v) => post('continuity', 'notice_update', { id: t.TSKid1, ...v }) });
  if (r) { toast(r.message); rerender(); }
}

async function checkins(el) {
  const mine = await get('continuity', 'mine');
  for (const t of mine) el.append(h('div', { class: 'banner red', role: 'alert' }, t.Title1, ' ', h('button', { class: 'sm primary', on: { click: () => answerCheckin(t) } }, 'ANSWER NOW →')));
  const d = await get('continuity', 'checkins');
  if (app.can('coo.continuity.manage')) {
    const open = d.events.find((e) => Number(e.open) > 0);
    el.append(h('div', { class: 'row no-print' }, !open ? h('button', { class: 'primary sm', on: { click: start } }, 'START CHECK-IN →') : h('button', { class: 'sm', on: { click: () => act('continuity', 'checkin_close', { Title1: open.Title1 }) } }, 'CLOSE CHECK-IN →')));
  }
  for (const e of d.events) {
    const reached = e.reachedPct ?? (Number(e.total) ? Math.round(Number(e.answered) * 1000 / Number(e.total)) / 10 : 0);
    el.append(card(e.Title1, h('div', { class: 'grid g4' }, stat(`${reached}%`, 'REACHED', { key: true, sub: `${e.answered} / ${e.total}` }),
      e.needHelp ? stat(e.needHelp.length, 'NEED HELP', { key: e.needHelp.length > 0 }) : null, e.noBackup ? stat(e.noBackup.length, 'NO BACKUP INTERNET') : null, stat(e.open, 'NOT ANSWERED YET')),
    e.needHelp?.length ? card('NEED HELP // CALL NOW', simpleTable([{ key: 'name', label: 'PERSON' }, { key: 'division', label: 'DIVISION' }, { key: 'note', label: 'NOTE' }, { label: 'ANSWERED', render: (x) => fmt.dt(x.at) }], e.needHelp)) : null,
    e.noBackup?.length ? card('NO BACKUP INTERNET', h('div', { class: 'small' }, e.noBackup.map((x) => `${x.name} (${x.division})`).join(' · '))) : null,
    e.unreached?.length ? card('NOT REACHED', h('div', { class: 'small' }, e.unreached.map((x) => `${x.name} (${x.division}, ${x.status})`).join(' · '))) : null));
  }
  if (!d.events.length) el.append(h('div', { class: 'empty' }, 'NO CHECK-INS YET'));
}
async function start() {
  const r = await formModal({ title: 'START CONTINUITY CHECK-IN', intro: 'Every employed person gets a CHECKIN task due in 4 hours: safe / need help, backup internet yes / no.', submitLabel: 'START CHECK-IN →', fields: [
    { name: 'Event1', label: 'Event', type: 'select', required: true, options: ['Typhoon', 'Flood', 'Earthquake', 'Power outage', 'Internet outage', 'Yearly drill', 'Other'] }, { name: 'Note1', label: 'Message', type: 'textarea' }],
  onSubmit: (v) => post('continuity', 'checkin_start', v) });
  if (r) { toast(r.message); rerender(); }
}

async function playbook(el) {
  const p = await get('continuity', 'playbook');
  el.append(h('div', { class: 'grid g2' }, Object.entries(p).map(([k, steps]) => card(k.toUpperCase(), h('ol', {}, steps.map((s) => h('li', {}, s)))))));
  el.append(banner('LOST LAPTOP OR ANY SUSPECTED INCIDENT: USE REPORT SECURITY INCIDENT → IN THE TOP BAR (CTO WITHIN 1 HOUR)'));
}
