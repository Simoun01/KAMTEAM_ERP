// CTO 12 // SYSTEM LOGS: read-only checker over the audit log every system writes (api/logs.php).
// CHECKS on top (patterns that need a look; click one to see its entries), then the log itself with filters,
// and one entry in a drawer: who, when, from where, the record, before / after, and what the person did around it.
import { h, fmt, card, kv, pageHead, dataTable, drawer, simpleTable } from '../../shared/ui/ui.js';
import { get } from '../../shared/ui/core.js';

const RANGES = [{ value: '24h', label: 'LAST 24 HOURS' }, { value: '7d', label: 'LAST 7 DAYS' }, { value: '30d', label: 'LAST 30 DAYS' }, { value: '90d', label: 'LAST 90 DAYS' }];
const KINDS = [{ value: '', label: 'KIND: ALL' }, { value: 'signin', label: 'SIGN-INS' }, { value: 'security', label: 'SECURITY' }, { value: 'money', label: 'MONEY' },
  { value: 'changes', label: 'OTHER CHANGES' }, { value: 'night', label: 'AT NIGHT (22:00–06:00)' }];
const RED = ['LOGIN_FAIL', 'MFA_FAIL', 'PASSWORD_FAIL', 'LOCK', 'REVEAL_DENIED', 'WIPE', 'VOID', 'DISPOSE'];
const AMBER = ['REVEAL', 'EXPORT', 'DOWNLOAD', 'UNLOCK', 'LOGOUT_ALL', 'MFA_RESET', 'PASSWORD_RESET', 'RESET_PASSWORD', 'ROTATE', 'WAIVE', 'FORFEIT'];
const GREEN = ['LOGIN', 'MFA_SET', 'PASSWORD_CHANGE'];

/** An action as a coloured chip: red = failed or refused, orange = sensitive, green = normal sign-in. */
function act(a) {
  return h('span', { class: 'chip ' + (RED.includes(a) ? 'r' : AMBER.includes(a) ? 'a' : GREEN.includes(a) ? 'g' : 'grey') }, a);
}
const who = (r) => (r.Uid1 ? [r.Unamefull1 || 'USER ' + r.Uid1, h('span', { class: 'small muted' }, ` ${r.Uname1 || ''}`)] : h('span', { class: 'muted' }, 'NOBODY SIGNED IN'));

export async function logs(el) {
  const st = { range: '7d', system: '', kind: '', action: '', user: '', ip: '', q: '' };
  const top = h('div', { class: 'stack' }); const bar = h('div', { class: 'table-tools no-print' }); const tableBox = h('div');
  el.append(pageHead('CTO // 12 // SYSTEM LOGS', 'System', 'logs'),
    h('p', { class: 'small muted' }, 'Every sign-in, change, payment, download and vault reveal in the ERP, read-only. Passwords and secrets are never written here. Times are Manila time.'),
    top, card('LOG', bar, tableBox));

  let sum;
  async function load() {
    top.replaceChildren(h('div', { class: 'muted mono' }, 'LOADING…'));
    sum = await get('logs', 'summary', { range: st.range });
    drawTop(); drawBar(); drawTable();
  }

  function drawTop() {
    const bad = sum.checks.filter((c) => c.level !== 'G' && c.count);
    top.replaceChildren(
      h('div', { class: 'grid g4' },
        stat(sum.total, 'LOG ENTRIES'), stat(sum.signins, 'SIGN-INS', `${sum.people} PEOPLE`),
        stat(sum.fails, 'FAILED SIGN-INS', null, sum.fails ? 'a' : null), stat(bad.length, 'CHECKS TO LOOK AT', null, bad.some((c) => c.level === 'R') ? 'r' : bad.length ? 'a' : 'g')),
      card('CHECKS // CLICK ONE TO SEE ITS ENTRIES', h('div', { class: 'stack' }, sum.checks.map((c) => {
        const row = h('div', { class: 'row', style: { alignItems: 'flex-start', gap: '10px', cursor: c.filter ? 'pointer' : 'default' } },
          h('span', { class: 'chip ' + (c.level === 'R' && c.count ? 'r' : c.level === 'A' && c.count ? 'a' : 'g'), style: { minWidth: '44px', justifyContent: 'center' } }, String(c.count)),
          h('div', {}, h('b', {}, c.label), h('div', { class: 'small muted' }, c.detail)));
        if (c.filter) { row.tabIndex = 0; const go = () => { Object.assign(st, { system: '', kind: '', action: '', user: '', ip: '', q: '' }, c.filter); drawBar(); drawTable(); tableBox.scrollIntoView({ behavior: 'smooth' }); };
          row.addEventListener('click', go); row.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); }); }
        return row;
      }))));
  }

  function sel(label, value, options, onChange) {
    const s = h('select', { 'aria-label': label }, options.map((o) => h('option', { value: o.value }, o.label)));
    s.value = value; s.addEventListener('change', () => onChange(s.value)); return s;
  }
  function drawBar() {
    const q = h('input', { type: 'search', placeholder: 'SEARCH NAME, USERNAME, RECORD, IP…', 'aria-label': 'Search', value: st.q, style: { minWidth: '240px' } });
    let t; q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { st.q = q.value.trim(); drawTable(); }, 350); });
    const ip = h('input', { type: 'search', placeholder: 'IP ADDRESS', 'aria-label': 'IP address', value: st.ip, style: { width: '140px' } });
    ip.addEventListener('change', () => { st.ip = ip.value.trim(); drawTable(); });
    const clear = h('button', { class: 'sm', type: 'button', on: { click: () => { Object.assign(st, { system: '', kind: '', action: '', user: '', ip: '', q: '' }); drawBar(); drawTable(); } } }, 'CLEAR FILTERS');
    bar.replaceChildren(q,
      sel('Period', st.range, RANGES, (v) => { st.range = v; load(); }),
      sel('System', st.system, [{ value: '', label: 'SYSTEM: ALL' }, ...sum.systems.map((s) => ({ value: s, label: s.toUpperCase() }))], (v) => { st.system = v; drawTable(); }),
      sel('Kind', st.kind, KINDS, (v) => { st.kind = v; drawTable(); }),
      sel('Action', st.action, [{ value: '', label: 'ACTION: ALL' }, ...sum.actions.map((a) => ({ value: a, label: a }))], (v) => { st.action = v; drawTable(); }),
      sel('Person', String(st.user), [{ value: '', label: 'PERSON: ALL' }, ...sum.users.map((u) => ({ value: String(u.Uid1), label: `${u.Unamefull1} · ${u.Utype1}` }))], (v) => { st.user = v; drawTable(); }),
      ip, clear);
  }

  function drawTable() {
    const params = Object.fromEntries(Object.entries(st).filter(([, v]) => v !== '' && v !== null));
    tableBox.replaceChildren(dataTable({
      search: false, sort: '-date', empty: 'NO LOG ENTRIES FOR THESE FILTERS',
      columns: [
        { label: 'WHEN', sort: 'date', render: (r) => h('span', { class: 'mono' }, fmt.dt(r.AUDdate1)) },
        { label: 'SYSTEM', sort: 'system', render: (r) => (r.System1 || '').toUpperCase() },
        { label: 'ACTION', sort: 'action', render: (r) => act(r.Action1) },
        { label: 'WHO', sort: 'who', render: who },
        { key: 'Ref1', label: 'RECORD', mono: true },
        { key: 'Ip1', label: 'IP', mono: true, sort: 'ip' },
      ],
      load: (p) => get('logs', 'list', { ...params, page: p.page, sort: p.sort, per: 50 }),
      onRow: (r) => openEntry(r.AUDid1),
    }));
  }

  await load();
}

function stat(value, caption, sub, tone) {
  return h('div', { class: 'card stat' }, h('div', { class: 'big', style: tone ? { color: tone === 'r' ? 'var(--rust)' : tone === 'a' ? 'var(--orange)' : 'var(--green)' } : {} }, String(value ?? 0)),
    h('div', { class: 'caption mono' }, caption), sub ? h('div', { class: 'small muted' }, sub) : null);
}

/** Before / after as a table of the fields that changed (or the whole value when it is not a list of fields). */
function changes(before, after) {
  const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  if (!obj(before) && !obj(after)) {
    return h('div', { class: 'stack' }, kv([['BEFORE', show(before)], ['AFTER', show(after)]]));
  }
  const keys = [...new Set([...Object.keys(before || {}), ...Object.keys(after || {})])];
  const rows = keys.map((k) => ({ k, b: (before || {})[k], a: (after || {})[k] }));
  return simpleTable([{ key: 'k', label: 'FIELD', mono: true }, { label: 'BEFORE', render: (r) => show(r.b) },
    { label: 'AFTER', render: (r) => (JSON.stringify(r.b) !== JSON.stringify(r.a) && before ? h('b', {}, show(r.a)) : show(r.a)) }], rows, { empty: 'NOTHING RECORDED' });
}
function show(v) {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'object') return h('code', { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } }, JSON.stringify(v, null, 2));
  return String(v);
}

async function openEntry(id) {
  const r = await get('logs', 'get', { id });
  drawer({
    title: `${r.Action1} // ${(r.System1 || '').toUpperCase()}`, subtitle: `LOG ${r.AUDid1} · ${fmt.dt(r.AUDdate1)}`,
    tabs: [
      { id: 's', label: 'ENTRY', render: (x) => x.append(
        kv([['WHEN', fmt.dt(r.AUDdate1) + ' (Manila)'], ['WHO', r.Uid1 ? `${r.Unamefull1} · ${r.Uname1} · ${r.Utype1} · ${r.Ustats1}` : 'Nobody signed in (for example a wrong username)'],
          ['SYSTEM', (r.System1 || '').toUpperCase()], ['ACTION', act(r.Action1)], ['RECORD', r.Ref1 ? h('span', { class: 'mono' }, r.Ref1) : '—'], ['IP ADDRESS', r.Ip1 ? h('span', { class: 'mono' }, r.Ip1) : '—']]),
        card('WHAT CHANGED', changes(r.Before1, r.After1))) },
      { id: 'a', label: 'SAME PERSON AROUND THEN', render: (x) => x.append(r.around.length
        ? simpleTable([{ label: 'WHEN', render: (e) => h('span', { class: 'mono' }, fmt.dt(e.AUDdate1)) }, { label: 'SYSTEM', render: (e) => (e.System1 || '').toUpperCase() },
          { label: 'ACTION', render: (e) => [act(e.Action1), e.AUDid1 === r.AUDid1 ? h('b', {}, ' ← THIS ONE') : null] }, { key: 'Ref1', label: 'RECORD', mono: true }, { key: 'Ip1', label: 'IP', mono: true }],
          r.around, { onRow: (e) => { if (e.AUDid1 !== r.AUDid1) openEntry(e.AUDid1); } })
        : h('div', { class: 'empty' }, 'NOBODY WAS SIGNED IN // NOTHING AROUND IT')) },
    ],
  });
}
