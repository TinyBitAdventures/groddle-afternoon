/**
 * The Repair window (#1955, I872; ours): every worn tool in the pack and its bags, worst first, each with its wear, what
 * its repair takes and a Repair button; Repair all does them one after another. A side sheet beside the world, as Buffs
 * is, so you can walk, and eat from the pack, while it works. The rules and the run are js/tool-repairs.js.
 *
 * Opened from a worn tool's menu and the Tinkertool's, and from the line that says a tool broke (game.js openRepairWindow).
 * Closing it stops nothing.
 *
 * QA: [data-repair-row="<class>:<copy>"], [data-repair-go], [data-repair-all]; canvas data repairWindow
 * ("open:<rows>", "busy:<class>:<copy>" or "").
 */

import { REPAIR_TEXT as T, wearTone } from '../tool-repairs.js?v=de430105';
import { reconcileChildren } from './keyed-nodes.js?v=9ab4de5c';
import { SIDE_SHEET_IDS } from './panel-shell.js?v=a6c63bd6';

export const REPAIR_PANEL_ID = 'repair-panel';
const ICON = 'assets/sprites/icons/tinkertool.webp';
/** How often an open window looks at the pack again: a tool used, dropped or bought, or food eaten. */
const LOOK_MS = 500;

/**
 * PURE: what one row shows. `now` is the runner's now(), `waiting` whether it is in line, `finished` whether it was
 * repaired while the window was open and has nothing more to gain.
 */
export function repairRowView(row, { now = null, waiting = false, finished = false } = {}) {
  const going = Boolean(now && now.classTsid === row.classTsid && now.copy === row.copy);
  const mode = going ? 'going' : finished ? 'done' : waiting ? 'waiting' : 'ready';
  return {
    mode,
    tone: wearTone(row),
    fill: Math.round(Math.max(0, Math.min(1, row.percent)) * 100),
    meter: `${row.remaining}/${row.capacity}`,
    button: { going: T.stop, done: T.done, waiting: T.waiting, ready: T.repair }[mode],
    sub: mode === 'going' ? T.seconds(now.seconds) : mode === 'ready' && row.energy ? T.energy(row.energy) : '',
    off: mode === 'done' || (mode === 'ready' && Boolean(row.reason)),
    why: mode === 'ready' ? row.reason : mode === 'waiting' ? T.waitingTip : '',
  };
}

/** PURE: the line over the list and the footer: { lead, foot, button, primary (on), off }. */
export function repairSummary({ rows, now = null, tinkertool = null, canTinker = true, energy = 0, why = '' }) {
  const tool = tinkertool ? T.tinkertool(tinkertool.remaining, tinkertool.capacity) : '';
  if (now) {
    const more = now.total - now.index;
    return {
      lead: [more > 0 ? T.toGo(more) : '', tool].filter(Boolean).join(' '),
      foot: now.total > 1 ? T.running(now.index, now.total) : '',
      button: now.total > 1 ? T.stopAll : now.all ? T.stop : T.all,
      stops: now.total > 1 || now.all,
      off: false,
    };
  }
  if (!rows.length) return { lead: T.none, foot: '', button: T.all, stops: false, off: true };
  const broken = rows.filter((r) => r.broken).length;
  const total = rows.reduce((n, r) => n + r.energy, 0);
  const need = !canTinker ? T.noSkill : !tinkertool && rows.every((r) => r.reason) ? T.noTinkertool : '';
  const startable = rows.some((r) => !r.reason);
  return {
    lead: need || [`${T.counts(broken, rows.length - broken)}.`, tool].filter(Boolean).join(' '),
    foot: need ? '' : why || (startable ? [T.total(rows.length, total, energy), total > energy ? T.short : ''].filter(Boolean).join(' ') : rows[0].reason),
    button: T.all,
    stops: false,
    off: Boolean(need) || !startable,
  };
}

/**
 * The window. `o`: { root, rows(), tinkertool(), canTinker(), energy(), wearOf(cls, copy), runner, repair(cls, copy), repairAll(), onOpen(),
 * onClose(), setData(key, value), addSheet(sheet), hasShell() }. Returns { open, close, isOpen, render(why) }.
 */
export function createRepairWindow(o) {
  const doc = o.root?.ownerDocument || globalThis.document;
  if (!o.root || !doc) return null;
  const el = (tag, attrs = {}, text = '') => {
    const node = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) node.setAttribute(k, v === true ? '' : String(v));
    if (text) node.textContent = text;
    return node;
  };
  const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };

  const panel = el('div', { id: REPAIR_PANEL_ID, class: 'side-panel repair-panel ui-sheet', role: 'region', 'aria-labelledby': 'repair-title', hidden: true });
  const card = el('div', { class: 'side-card ui-sheet-card' });
  const head = el('div', { class: 'side-head ui-sheet-head' });
  const x = el('button', { type: 'button', class: 'verb-menu-x ui-sheet-x', 'aria-label': T.close }, '×');
  head.append(el('img', { class: 'ui-sheet-icon', src: ICON, alt: '', width: 28, height: 24 }), el('h2', { id: 'repair-title', class: 'ui-sheet-title', tabindex: '-1' }, T.title), x);
  const body = el('div', { class: 'ui-sheet-body rp-body' });
  const lead = el('p', { class: 'rp-lead', 'data-repair-lead': '' });
  const list = el('ul', { class: 'rp-list' });
  body.append(lead, list);
  // Not .ui-sheet-foot: a phone hides those, and Repair all belongs there too.
  const foot = el('div', { class: 'rp-foot' });
  const said = el('p', { class: 'rp-said', role: 'status', 'data-repair-said': '' });
  const allBtn = el('button', { type: 'button', class: 'rp-all', 'data-repair-all': '' }, T.all);
  foot.append(said, allBtn);
  card.append(head, body, foot);
  panel.append(card);
  o.root.append(panel);
  o.addSheet?.({ id: REPAIR_PANEL_ID, close: () => close() });

  /** The rows' order as they first showed, so none jumps as its wear changes; key -> its nodes and what it shows. */
  let order = [];
  const nodes = new Map();
  /** What was mended while the window is open: key -> the row as it ended. */
  const mended = new Map();
  let was = null;
  let look = 0;
  let lastWhy = '';

  function rowNodes(key) {
    if (nodes.has(key)) return nodes.get(key);
    const li = el('li', { class: 'rp-row', 'data-repair-row': key });
    const img = el('img', { alt: '', width: 40, height: 40 });
    const name = el('b', { class: 'rp-name' });
    const where = el('span', { class: 'rp-where' });
    const line = el('div', { class: 'rp-line' });
    line.append(name, where);
    const bar = el('span', { class: 'rp-bar', 'aria-hidden': 'true' });
    const fill = el('i');
    bar.append(fill);
    const meter = el('span', { class: 'rp-meter' });
    const wear = el('div', { class: 'rp-wear' });
    wear.append(bar, meter);
    const text = el('div', { class: 'rp-text' });
    text.append(line, wear);
    const btn = el('button', { type: 'button', class: 'rp-go', 'data-repair-go': '' });
    const word = el('span', { class: 'rp-word' });
    const sub = el('small');
    btn.append(word, sub);
    li.append(img, text, btn);
    const n = { li, img, name, where, fill, meter, btn, word, sub, row: null, mode: '' };
    btn.addEventListener('click', () => {
      if (btn.getAttribute('aria-disabled') === 'true' || !n.row) return;
      if (n.mode === 'going') o.runner.stop();
      else if (n.mode === 'waiting') o.runner.leave(n.row.classTsid, n.row.copy);
      else o.repair(n.row.classTsid, n.row.copy);
      render();
    });
    nodes.set(key, n);
    return n;
  }

  function drawRow(row, now) {
    const n = rowNodes(row.key);
    const v = repairRowView(row, { now, waiting: o.runner.waiting(row.classTsid, row.copy), finished: mended.get(row.key) === row });
    n.row = row;
    n.mode = v.mode;
    n.li.dataset.mode = v.mode;
    n.li.dataset.tone = v.tone;
    if (n.img.getAttribute('src') !== row.icon) n.img.setAttribute('src', row.icon);
    put(n.name, row.label);
    put(n.where, row.broken ? T.broken : row.where);
    n.where.classList.toggle('is-broken', row.broken);
    n.li.title = row.broken ? row.where : '';
    n.fill.style.width = `${v.fill}%`;
    put(n.meter, v.meter);
    put(n.word, v.button);
    put(n.sub, v.sub);
    n.btn.setAttribute('aria-disabled', String(v.off));
    n.btn.title = v.why;
    n.btn.setAttribute('aria-label', [v.mode === 'done' ? `${row.label}: ${T.done}` : `${v.button} ${row.label}`, v.sub, v.why].filter(Boolean).join(', '));
    return n.li;
  }

  /** `why`: what the last run stopped for, kept in the footer until the next. */
  function render(why = null) {
    if (panel.hidden) return;
    const now = o.runner.now();
    if (now) lastWhy = '';
    else if (why != null) lastWhy = why;
    const rows = o.rows();
    const byKey = new Map(rows.map((r) => [r.key, r]));
    // The one under way, until its last tick is done, is one of the rows; mended, it stays as it ended.
    const going = now ? `${now.classTsid}:${now.copy}` : '';
    if (was && was !== going && !byKey.has(was) && nodes.get(was)?.row) {
      const row = nodes.get(was).row;
      const end = o.wearOf(row.classTsid, row.copy);
      if (end) mended.set(was, { ...row, remaining: end.remaining, percent: end.percent, broken: end.broken, icon: row.wholeIcon });
    }
    was = going;
    for (const key of [...mended.keys()]) if (byKey.has(key)) mended.delete(key);
    order = order.filter((k) => byKey.has(k) || mended.has(k));
    for (const r of rows) if (!order.includes(r.key)) order.push(r.key);
    for (const k of [...nodes.keys()]) if (!order.includes(k)) nodes.delete(k);
    reconcileChildren(list, order.map((k) => drawRow(byKey.get(k) || mended.get(k), now)));
    const sum = repairSummary({ rows, now, tinkertool: o.tinkertool(), canTinker: o.canTinker(), energy: o.energy(), why: lastWhy });
    put(lead, sum.lead);
    put(said, sum.foot);
    put(allBtn, sum.button);
    allBtn.setAttribute('aria-disabled', String(sum.off));
    allBtn.dataset.stops = String(sum.stops);
    foot.hidden = !rows.length && !now;
    panel.classList.toggle('is-busy', Boolean(now));
    o.setData?.('repairWindow', now ? `busy:${going}` : `open:${rows.length}`);
  }

  allBtn.addEventListener('click', () => {
    if (allBtn.getAttribute('aria-disabled') === 'true') return;
    if (allBtn.dataset.stops === 'true') o.runner.stopAll();
    else o.repairAll();
    render();
  });

  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    clearInterval(look);
    o.setData?.('repairWindow', '');
    o.onClose?.();
  }

  function open() {
    if (!panel.hidden) {
      close();
      return false;
    }
    order = [];
    nodes.clear();
    mended.clear();
    was = null;
    lastWhy = '';
    panel.hidden = false;
    render();
    clearInterval(look);
    look = setInterval(() => render(), LOOK_MS);
    if (!o.hasShell?.()) panel.querySelector('.ui-sheet-title')?.focus?.({ preventScroll: true });
    o.onOpen?.();
    return true;
  }

  x.addEventListener('click', close);
  panel.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    close();
  });
  // Classic has no panel shell: one 2012 window at a time (as Projects and Choose music do).
  if (typeof MutationObserver === 'function') {
    const others = SIDE_SHEET_IDS.filter((id) => id !== REPAIR_PANEL_ID).map((id) => doc.getElementById(id)).filter(Boolean);
    const watch = new MutationObserver(() => { if (!panel.hidden && !o.hasShell?.() && others.some((n) => !n.hidden)) close(); });
    for (const n of others) watch.observe(n, { attributes: true, attributeFilter: ['hidden'] });
  }

  return { open, close, isOpen: () => !panel.hidden, render, node: panel };
}
