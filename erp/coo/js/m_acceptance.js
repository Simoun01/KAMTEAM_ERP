// COO 04 // CLIENT ACCEPTANCE & HANDOVER. QA Pass + client acceptance required -> SEND TO CLIENT → (portal, KT-ONB-009);
// the client accepts (task Completed) or requests changes (back In Progress). HANDOVER → checklist -> Recurring.
import { h, fmt, chip, card, simpleTable, pageHead, tabset, formModal, kv, toast } from '../../shared/ui/ui.js';
import { app, get, post, rerender } from '../../shared/ui/core.js';
import { act, tid, banner, checksList, flag, pkgTag, NOT_ACCEPTANCE } from './lib.js';

export async function acceptance(el, params = []) {
  if (params[0] === 'handover' && params[1]) { await handoverPage(el, Number(params[1])); return; }
  el.append(pageHead('COO // 04 // CLIENT ACCEPTANCE & HANDOVER', 'Acceptance &', 'handover'));
  el.append(banner(NOT_ACCEPTANCE));
  el.append(tabset([
    { id: 'reviews', label: 'CLIENT REVIEWS', render: reviews },
    app.canAny(['coo.handover.manage', 'coo.projects.view']) ? { id: 'handover', label: 'HANDOVER', render: handovers } : null,
  ]));
}

async function reviews(el) {
  const r = await get('acceptance', 'list');
  const cols = [{ label: 'TASK', render: (t) => tid(t.DLVid1) }, { key: 'Project', label: 'PROJECT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { key: 'Title1', label: 'DELIVERABLE' }, { key: 'Version1', label: 'VERSION' }];
  const open = (t) => { location.hash = '#/projects/task/' + t.DLVid1; };
  el.append(card('QA PASSED // SEND TO THE CLIENT', simpleTable([...cols, { label: 'QA', render: (t) => `R${t.qa.Round1} · ${t.qa.Reviewer}` }, { key: 'AcctName', label: 'ACCOUNT MANAGER' },
    { label: '', render: (t) => (app.can('coo.clientreview.send') ? h('button', { class: 'sm primary', on: { click: (e) => { e.stopPropagation(); send(t); } } }, 'SEND TO CLIENT →') : null) }], r.toSend, { onRow: open, empty: 'NOTHING WAITING TO SEND' })));
  el.append(card('WAITING ON THE CLIENT', simpleTable([...cols, { label: 'SENT', render: (t) => fmt.ago(t.sentOn) }], r.waiting, { onRow: open, empty: 'NOTHING WAITING ON CLIENTS' })));
  el.append(card('RECENT CLIENT DECISIONS', simpleTable([...cols, { label: 'DECISION', render: (t) => chip(t.ClientDecision1) }, { key: 'ClientComment1', label: 'CLIENT COMMENT' }, { label: 'STATUS', render: (t) => chip(t.Status1) }], r.decided, { onRow: open, empty: 'NO DECISIONS YET' })));
}

async function send(t) {
  const r = await formModal({ title: `SEND TO CLIENT // T-${t.DLVid1}`, intro: `The client sees version ${t.Version1 || '—'} and the evidence files marked visible in the portal, then accepts or requests changes. Personal data is masked; internal notes never show.`,
    fields: [{ name: 'Body1', label: 'Message to the client (optional)', type: 'textarea' }], submitLabel: 'SEND TO CLIENT →', onSubmit: (v) => post('acceptance', 'send_client', { id: t.DLVid1, ...v }) });
  if (r) { toast(r.message); rerender(); }
}

async function handovers(el) {
  const rows = await get('acceptance', 'handovers');
  el.append(simpleTable([{ key: 'Code1', label: 'PROJECT', mono: true }, { key: 'Company1', label: 'CLIENT' }, { label: 'PACKAGE', render: (p) => pkgTag(p.Package1, '') }, { key: 'PmName', label: 'PM' },
    { label: 'SETUP DONE', render: (p) => flag(Number(p.setupDone) === Number(p.setupN) && Number(p.setupN) > 0 ? 'G' : 'A', `${p.setupDone} / ${p.setupN}`) }, { label: 'STATUS', render: (p) => chip(p.Status1) }],
  rows, { onRow: (p) => { location.hash = '#/acceptance/handover/' + p.PRJid1; }, empty: 'NO PROJECTS IN DELIVERY' }));
}

async function handoverPage(el, id) {
  const p = await get('acceptance', 'handover', { id });
  el.append(pageHead(`COO // 04 // HANDOVER // ${p.Code1}`, p.Company1, p.Package1, [h('a', { href: '#/acceptance', class: 'btn' }, '← HANDOVER'), h('a', { href: '#/projects/' + p.PRJid1, class: 'btn' }, 'PROJECT →')]));
  const ready = p.checks.every((c) => c.ok);
  el.append(h('div', { class: 'grid g2' },
    card('HANDOVER GATES', checksList(p.checks), h('div', { class: 'row no-print' },
      p.Status1 === 'Active' && app.can('coo.handover.manage') ? h('button', { class: 'primary sm', on: { click: () => act('acceptance', 'handover_start', { id: p.PRJid1 }) } }, 'START HANDOVER →') : null,
      p.Status1 === 'Handover' && app.can('coo.handover.manage') ? h('button', { class: 'primary sm', disabled: !ready, on: { click: () => complete(p) } }, 'COMPLETE HANDOVER →') : null)),
    card('RELEASE CHECKLIST (QA MANUAL sec 17)', h('ul', {}, p.release.map((x) => h('li', {}, x))), kv([['STATUS', chip(p.Status1)], ['RECURRING OWNER', p.RecurringName], ['DELIVERED', fmt.date(p.Delivered1)]]))));
  el.append(card('HANDOVER LOG', p.log.length ? h('div', {}, p.log.map((n) => h('div', { class: 'note' }, h('div', { class: 'mono small muted' }, `${n.Author} · ${fmt.dt(n.NOTdate1)}`), h('div', { style: { whiteSpace: 'pre-wrap' } }, n.Body1)))) : h('div', { class: 'empty' }, 'NOT HANDED OVER YET')));
}

async function complete(p) {
  const r = await formModal({ title: `COMPLETE HANDOVER // ${p.Code1}`, intro: 'Deployment or publication happens only after QA and client acceptance. The project then moves to Recurring (monthly management) and the CGO sees the client as Active.', fields: [
    { name: 'deployed', label: 'Deployment / publication done after QA and client acceptance', type: 'checkbox', required: true },
    { name: 'documentation', label: 'Documentation handed over', type: 'checkbox', required: true },
    { name: 'training', label: 'Training delivered', type: 'checkbox', required: true },
    { name: 'monitoring', label: 'Monitoring plan in place', type: 'checkbox', required: true },
    { name: 'Note1', label: 'Handover notes', type: 'textarea', required: true }], submitLabel: 'COMPLETE HANDOVER →', onSubmit: (v) => post('acceptance', 'handover_complete', { id: p.PRJid1, ...v }) });
  if (r) { toast(r.message); rerender(); }
}
