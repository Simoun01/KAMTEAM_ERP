// ============================================================================
// KAM ERP shared KPI CLOSE module (A11): period → AUTO KPIs (computed in PHP) → manual KPIs →
// RAG preview vs targets_tb1 → two-sentence commentary → PUBLISH TO CEO →.
// TARGETS tab is CEO only (<sys>.kpi.targets). History chart with Chart.js.
// cols: [{ key, label, dir:'up'|'down', auto:true|false, unit:'$'|'%'|'d'|'#'|'', dec }]
// ============================================================================
import { h, fmt, toast, tabset, rag, ragOf, card, errorBox, chart, PALETTE, confirmModal, put } from './ui.js';
import { app, get, post, byMonth } from './core.js';

function show(v, c) {
  if (v === null || v === undefined || v === '') return '—';
  if (c.unit === '$') return fmt.money(v);
  if (c.unit === '%') return fmt.pct(v, c.dec ?? 1);
  if (c.unit === 'str') return String(v);
  return fmt.num(v, c.dec ?? (String(v).includes('.') ? 2 : 0)) + (c.unit === 'd' ? ' D' : c.unit === 'h' ? ' H' : c.unit === 'mo' ? ' MO' : '');
}

export async function kpiModule(el, { cols, pillar }) {
  el.append(h('div', { class: 'page-head' }, h('div', {}, h('span', { class: 'code mono' }, `${pillar.toUpperCase()} // KPI CLOSE`), h('h1', {}, 'Publish to the ', h('em', { class: 'accent' }, 'CEO')))));
  el.append(tabset([
    { id: 'close', label: 'CLOSE PERIOD', render: byMonth((x) => closeTab(x, cols, pillar)) },
    { id: 'history', label: 'HISTORY', render: (x) => historyTab(x, cols) },
    app.can(`${pillar}.kpi.targets`) ? { id: 'targets', label: 'TARGETS (CEO)', render: byMonth((x) => targetsTab(x, cols, pillar)) } : null,
  ]));
}

async function closeTab(el, cols, pillar) {
  const period = app.period;
  const [calc, targets] = await Promise.all([get('kpi', 'compute', { period }), get('kpi', 'targets', { period })]);
  const tmap = Object.fromEntries((targets || []).map((t) => [t.Metric1, t.Target1]));
  const manual = {};
  const rows = cols.map((c) => {
    const val = c.auto ? calc.values?.[c.key] : null;
    let input = null;
    if (!c.auto) {
      input = h('input', { type: c.unit === 'str' ? 'text' : 'number', step: 'any', 'aria-label': c.label, style: { maxWidth: '160px' } });
      input.value = calc.values?.[c.key] ?? '';
      manual[c.key] = input;
    }
    const ragCell = h('td', {}, rag(ragOf(val, tmap[c.key], c.dir)));
    if (input) input.addEventListener('input', () => ragCell.replaceChildren(rag(ragOf(input.value, tmap[c.key], c.dir))));
    if (input && input.value) ragCell.replaceChildren(rag(ragOf(input.value, tmap[c.key], c.dir)));
    return h('tr', {}, h('td', {}, h('div', {}, c.label), h('div', { class: 'mono small muted' }, c.key)),
      h('td', {}, h('span', { class: 'chip ' + (c.auto ? 'ink' : 'grey') }, c.auto ? 'AUTO' : 'MANUAL')),
      h('td', { class: 'num' }, c.auto ? show(val, c) : input),
      h('td', { class: 'num mono' }, tmap[c.key] !== undefined ? show(tmap[c.key], c) : '—'),
      ragCell,
      h('td', { class: 'small muted' }, calc.details?.[c.key] || ''));
  });
  const why = h('textarea', { id: 'k-why', maxlength: 400, rows: 2 }); const act = h('textarea', { id: 'k-act', maxlength: 400, rows: 2 });
  const canPublish = app.can(`${pillar}.kpi.publish`);
  put(el, h('p', { class: 'muted small' }, `PERIOD ${period}. AUTO values are recalculated by the server when you publish; only MANUAL values are taken from this form. Republishing inserts a new row and the CEO view uses the latest.`),
    calc.details?.note ? h('div', { class: 'banner warn' }, calc.details.note) : null,
    h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['KPI', 'SOURCE', 'VALUE', 'TARGET', 'RAG', 'HOW / DENOMINATOR'].map((x) => h('th', {}, x)))), h('tbody', {}, rows))),
    card('COMMENTARY (TWO SENTENCES)',
      h('div', { class: 'field' }, h('label', { for: 'k-why' }, 'Why the numbers moved *'), why),
      h('div', { class: 'field' }, h('label', { for: 'k-act' }, 'What we are doing about it *'), act),
      canPublish ? h('button', { class: 'primary', on: { click: async () => {
        if (!why.value.trim() || !act.value.trim()) { toast('WRITE BOTH SENTENCES', 'err'); return; }
        const ok = await confirmModal({ title: `PUBLISH ${pillar.toUpperCase()} ${period} TO CEO`, body: 'This inserts a new KPI row and commentary. The CEO dashboard uses the latest row.', confirmLabel: 'PUBLISH TO CEO →' });
        if (!ok) return;
        try {
          await post('kpi', 'publish', { Period1: period, Why1: why.value.trim(), Action1: act.value.trim(), manual: Object.fromEntries(Object.entries(manual).map(([k, i]) => [k, i.value.trim()])) });
          toast('PUBLISHED TO CEO');
        } catch (e) { toast(e.message, 'err'); }
      } } }, 'PUBLISH TO CEO →') : h('div', { class: 'muted mono small' }, 'ONLY THE CHIEF PUBLISHES')));
}

async function historyTab(el, cols) {
  const rows = (await get('kpi', 'history')) || [];
  if (!rows.length) { el.append(h('div', { class: 'empty' }, 'NOTHING PUBLISHED YET')); return; }
  const numeric = cols.filter((c) => c.unit !== 'str');
  const sel = h('select', { 'aria-label': 'Metric' }, numeric.map((c) => h('option', { value: c.key }, c.label)));
  const canvas = h('canvas', { height: 90 }); let ch;
  const draw = () => {
    const c = numeric.find((x) => x.key === sel.value); const data = [...rows].reverse();
    ch && ch.destroy();
    ch = chart(canvas, { type: 'line', data: { labels: data.map((r) => r.Period1), datasets: [{ label: c.label, data: data.map((r) => Number(r[c.key])), borderColor: PALETTE.ink, backgroundColor: PALETTE.orange, pointRadius: 4, tension: 0 }] },
      options: { plugins: { legend: { display: false } }, scales: { y: { grid: { color: '#e4ddd0' } }, x: { grid: { display: false } } } } });
  };
  sel.addEventListener('change', draw);
  el.append(card('TREND', sel, canvas));
  el.append(h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'PERIOD'), cols.map((c) => h('th', { class: 'num' }, c.label)))),
    h('tbody', {}, rows.map((r) => h('tr', {}, h('td', { class: 'mono' }, r.Period1), cols.map((c) => h('td', { class: 'num' }, show(r[c.key], c)))))))));
  const com = (await get('kpi', 'commentary')) || [];
  if (com.length) el.append(card('COMMENTARY', ...com.slice(0, 6).map((c) => h('div', { class: 'note' }, h('div', { class: 'mono small muted' }, `${c.Period1} · ${c.Author || ''}`), h('div', {}, c.Why1), h('div', { class: 'muted' }, c.Action1)))));
  setTimeout(draw, 0);
}

async function targetsTab(el, cols, pillar) {
  const period = app.period;
  const targets = await get('kpi', 'targets', { period });
  const tmap = Object.fromEntries((targets || []).map((t) => [t.Metric1, t.Target1]));
  el.append(h('p', { class: 'muted small' }, `TARGETS FOR ${period} (CEO ONLY). Choose another month above to edit it.`));
  el.append(h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['KPI', 'DIRECTION', 'TARGET', ''].map((x) => h('th', {}, x)))),
    h('tbody', {}, cols.filter((c) => c.unit !== 'str').map((c) => {
      const inp = h('input', { type: 'number', step: 'any', 'aria-label': 'Target ' + c.label, style: { maxWidth: '160px' } }); inp.value = tmap[c.key] ?? '';
      return h('tr', {}, h('td', {}, c.label), h('td', { class: 'mono' }, c.dir === 'down' ? 'LOWER IS BETTER' : 'HIGHER IS BETTER'), h('td', {}, inp),
        h('td', {}, h('button', { class: 'sm primary', on: { click: async () => {
          try { await post('kpi', 'target_set', { Period1: period, Metric1: c.key, Target1: inp.value }); toast('TARGET SAVED'); } catch (e) { toast(e.message, 'err'); }
        } } }, 'SAVE →')));
    })))));
}

/** MONTHLY tab helper: the four CEO reports for a pillar vs targets + EXCEPTIONS (Red items). */
export async function monthlyReports(el, { cols, groups }) {
  const period = app.period;
  let calc, targets;
  try { [calc, targets] = await Promise.all([get('kpi', 'compute', { period }), get('kpi', 'targets', { period })]); }
  catch (e) { el.append(errorBox(e)); return; }
  const hist = (await get('kpi', 'history').catch(() => [])) || [];
  const tmap = Object.fromEntries((targets || []).map((t) => [t.Metric1, t.Target1]));
  const reds = [];
  const grid = h('div', { class: 'grid g2' });
  for (const g of groups) {
    const body = h('div', { class: 'stack' });
    for (const key of g.keys) {
      const c = cols.find((x) => x.key === key); if (!c) continue;
      const v = calc.values?.[key] ?? hist[0]?.[key];
      const r = ragOf(v, tmap[key], c.dir); if (r === 'r') reds.push({ report: g.title, c, v, t: tmap[key] });
      const trend = hist.slice(0, 6).reverse().map((x) => x[key]);
      body.append(h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('div', {}, h('div', {}, c.label), h('div', { class: 'mono small muted' }, 'TREND ' + (trend.length ? trend.map((x) => show(x, c)).join(' → ') : '—'))),
        h('div', { class: 'row' }, h('strong', {}, show(v, c)), h('span', { class: 'mono small muted' }, 'TGT ' + (tmap[key] !== undefined ? show(tmap[key], c) : '—')), rag(r))));
    }
    if (g.extra) body.append(await g.extra());
    grid.append(card(g.title, body));
  }
  el.append(grid);
  el.append(card('EXCEPTIONS // EVERY RED ITEM', reds.length ? h('ul', {}, reds.map((x) => h('li', {}, `${x.report}: ${x.c.label} ${show(x.v, x.c)} vs target ${show(x.t, x.c)}`))) : h('div', { class: 'empty' }, 'NO RED ITEMS')));
}
