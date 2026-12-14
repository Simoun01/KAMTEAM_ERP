// Growth Partner tree (as in kt_refferal "VIEW TREE"): the root at the top (TOP), then L1, L2 ... below it.
// tree = { id, code, name, tier, state, status, main, level, below, children: [...] } from ptr_tree() in PHP.
// Deep branches start folded: "N below" opens them. Everything is built with text nodes (no innerHTML).
import { h } from './ui.js';

const STATE = { grace: 'IN GRACE', terminated: 'TERMINATED', none: 'NO PLAN YET' };

export function partnerTree(tree, { openLevels = 2, onPick } = {}) {
  const node = (n, depth) => {
    const kids = n.children || [];
    const li = h('li');
    let sub = null;
    const toggle = kids.length ? h('button', { class: 'below', type: 'button', 'aria-expanded': depth < openLevels ? 'true' : 'false', on: { click: (e) => {
      e.stopPropagation();
      if (!sub) { sub = h('ul', {}, kids.map((c) => node(c, depth + 1))); li.append(sub); toggle.setAttribute('aria-expanded', 'true'); }
      else { const open = sub.hidden; sub.hidden = !open; toggle.setAttribute('aria-expanded', open ? 'true' : 'false'); }
    } } }, `${n.below} below`) : null;
    const off = n.status !== 'Active' || n.state === 'terminated';
    const box = h('div', { class: `pnode${depth === 0 ? ' top' : ''}${off ? ' off' : ''}`, role: onPick ? 'button' : null, tabindex: onPick ? '0' : null,
      style: onPick ? { cursor: 'pointer' } : null, on: onPick ? { click: () => onPick(n), keydown: (e) => { if (e.key === 'Enter') onPick(n); } } : {} },
      h('span', { class: 'lv' }, depth === 0 ? 'TOP' : `L${depth}`),
      h('strong', {}, n.main ? 'KAM TEAM — Main Account' : n.name),
      h('span', { class: 'cd' }, [n.code, n.tier].filter(Boolean).join(' · ')),
      n.status !== 'Active' ? h('span', { class: 'st' }, String(n.status).toUpperCase()) : (STATE[n.state] && !n.main ? h('span', { class: 'st' }, STATE[n.state]) : null),
      toggle ? h('div', {}, toggle) : null);
    li.append(box);
    if (kids.length && depth < openLevels) { sub = h('ul', {}, kids.map((c) => node(c, depth + 1))); li.append(sub); }
    return li;
  };
  const box = h('div', { class: 'ptree', role: 'tree', 'aria-label': `${tree.code} tree` }, h('ul', {}, node(tree, 0)));
  // A wide tree scrolls sideways: start with the TOP box in the middle of the view.
  requestAnimationFrame(() => requestAnimationFrame(() => { box.scrollLeft = Math.max(0, (box.scrollWidth - box.clientWidth) / 2); }));
  return box;
}
