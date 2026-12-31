/**
 * The Quoin Focus window (#1710; rules and words: js/quoin-focus.js, wiring: features/quoin-focus-feature.js):
 * one row a kind of quoin, its coin (grey while ignored), Focus (collect only this kind) and a switch
 * (on: collected). Modern by default; css/classic.css restyles it in place for Classic.
 * Above the kinds, one switch leaves energy and mood quoins while that meter is full (I1356); such a kind says "full now".
 * QA hooks: [data-quoin-focus-window], [data-quoin-kind], [data-quoin-only], [data-quoin-all], [data-quoin-full].
 */
import { focusBack } from './focus-return.js?v=da190597';
import { QUOIN_SHEET, QUOIN_TYPES } from '../quoins.js?v=42ba405b';
import { FOCUS_KINDS, QUOIN_FOCUS_TEXT as T, isFocusedOn, isIgnored, kindLabel, kindWord, leftWhileFull } from '../quoin-focus.js?v=7d5916ba';

const STYLE = `
.qf-shade { position: fixed; inset: 0; z-index: calc(var(--z-dialog) + 4); background: color-mix(in srgb, var(--c-mauve-23) 28%, transparent); display: flex; align-items: center; justify-content: center; padding: calc(var(--sp-8) + var(--safe-t, 0px)) var(--sp-8) calc(var(--sp-8) + var(--safe-b, 0px)); pointer-events: auto; }
.qf-shade[hidden] { display: none; }
.qf-win { width: min(340px, 100%); max-height: 100%; box-sizing: border-box; display: flex; flex-direction: column; border-radius: var(--radius-xl); background: var(--surface-card); color: var(--text); box-shadow: var(--shadow-3), 0 0 0 1px color-mix(in srgb, var(--c-violet-50) 18%, transparent); font: var(--fs-md)/var(--lh-normal) var(--font-ui); overflow: hidden; }
.qf-head { display: flex; align-items: center; gap: var(--sp-5); padding: var(--sp-6) var(--sp-6) 0 var(--sp-7); }
.qf-head h2 { flex: 1; margin: 0; font: 700 var(--fs-lg)/var(--lh-tight) var(--font-ui); color: var(--c-violet-36); }
.qf-x { flex: none; width: 32px; height: 32px; border: 0; background: transparent; font: 700 var(--fs-xl)/var(--lh-none) var(--font-system); color: var(--text-subtle); cursor: pointer; padding: 0; border-radius: var(--radius-sm); }
.qf-x:hover { background: var(--surface-lilac); color: var(--c-violet-36); }
.qf-line { margin: 0; padding: var(--sp-1) var(--sp-7) var(--sp-4); color: var(--text-muted); font-size: var(--fs-sm); }
.qf-list { flex: 1; min-height: 0; overflow-y: auto; margin: 0; padding: 0 var(--sp-7); list-style: none; }
.qf-row { display: flex; align-items: center; gap: var(--sp-5); min-height: 46px; border-top: 1px solid var(--c-cream-93); }
.qf-coin { flex: none; width: ${QUOIN_SHEET.frameWidth}px; height: ${QUOIN_SHEET.frameHeight}px; margin: -2px 0; background-image: url("${QUOIN_SHEET.url}"); background-size: ${QUOIN_SHEET.frameWidth * QUOIN_SHEET.columns}px ${QUOIN_SHEET.frameHeight * QUOIN_SHEET.rows}px; }
.qf-row.is-off .qf-coin { filter: grayscale(1); opacity: 0.6; }
.qf-name { flex: 1; min-width: 0; font-weight: 700; color: var(--text-heading); cursor: pointer; }
.qf-row.is-off .qf-name { color: var(--text-muted); }
.qf-win :is(.qf-only, .qf-all) { border: 0; min-height: 30px; padding: 0 var(--sp-6); border-radius: var(--radius-pill); background: var(--surface-parchment); color: var(--text-heading); font: 700 var(--fs-xs)/var(--lh-tight) var(--font-ui); cursor: pointer; }
.qf-win :is(.qf-only, .qf-all):hover { background: var(--surface-lilac); }
@media (pointer: coarse) { .qf-win :is(.qf-only, .qf-all) { min-height: 38px; } .qf-x { width: 40px; height: 40px; } }
.qf-win .qf-only[aria-pressed="true"] { background: var(--accent); color: var(--text-inverse); }
.qf-full { display: flex; align-items: center; gap: var(--sp-5); margin: 0 0 var(--sp-4); padding: var(--sp-4) var(--sp-5); border-radius: var(--radius-lg); background: var(--surface-lilac); }
.qf-full label { flex: 1; min-width: 0; font-weight: 700; color: var(--text-heading); cursor: pointer; }
.qf-full small { display: block; font-size: var(--fs-sm); font-weight: 400; color: var(--text-muted); }
.qf-now { margin-left: var(--sp-2); font-weight: 400; color: var(--text-muted); }
.qf-row.is-left .qf-coin { filter: grayscale(1); opacity: 0.6; }
.qf-switch { appearance: none; -webkit-appearance: none; flex: none; position: relative; width: 40px; height: 24px; margin: 0; border-radius: var(--radius-pill); background: var(--surface-sunken); box-shadow: inset 0 0 0 1px var(--border-strong); cursor: pointer; }
.qf-switch::after { content: ""; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: var(--radius-round); background: var(--c-white); box-shadow: var(--shadow-1); }
.qf-switch:checked { background: var(--accent); box-shadow: none; }
.qf-switch:checked::after { transform: translateX(16px); }
.qf-win :is(.qf-x, .qf-only, .qf-all, .qf-switch):focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.qf-foot { padding: var(--sp-4) var(--sp-7) var(--sp-6); border-top: 1px solid var(--c-cream-93); text-align: center; }
.qf-win .qf-all:disabled { opacity: 0.5; cursor: default; }
:root[data-ui="classic"] .qf-full { border-radius: var(--radius-xs); background: var(--c-classic-well); }
:root[data-ui="classic"] .qf-full label { color: var(--c-classic-title); }
:root[data-ui="classic"] :is(.qf-full small, .qf-now) { color: var(--c-classic-text); }
`;

/**
 * createQuoinFocusWindow({ doc, get(): state, full(): { energy, mood }, here(): boolean, onSet(kind, ignored), onOnly(kind), onAll(), onFull(on) }).
 * The callbacks change the setting; the feature then calls render().
 */
export function createQuoinFocusWindow({ doc = globalThis.document, get, full = () => null, here = () => true, onSet = () => {}, onOnly = () => {}, onAll = () => {}, onFull = () => {} } = {}) {
  const el = (tag, attrs = {}, text = '') => {
    const node = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === true) node.setAttribute(k, '');
      else if (v !== false && v != null) node.setAttribute(k, String(v));
    }
    if (text) node.textContent = text;
    return node;
  };
  if (doc.head && !doc.getElementById?.('quoin-focus-css')) {
    const style = el('style', { id: 'quoin-focus-css' });
    style.textContent = STYLE;
    doc.head.append(style);
  }
  const shade = el('div', { class: 'qf-shade' });
  shade.hidden = true;
  const win = el('section', { class: 'qf-win', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'quoin-focus-title', 'aria-describedby': 'quoin-focus-line', 'data-quoin-focus-window': '' });
  const head = el('div', { class: 'qf-head' });
  const closeBtn = el('button', { type: 'button', class: 'qf-x', 'aria-label': T.close }, '×');
  head.append(el('h2', { id: 'quoin-focus-title' }, T.title), closeBtn);
  const line = el('p', { class: 'qf-line', id: 'quoin-focus-line' });
  const list = el('ul', { class: 'qf-list' });
  const fullRow = el('li', { class: 'qf-full' });
  const fullLabel = el('label', { for: 'quoin-focus-when-full' }, T.full);
  fullLabel.append(el('small', { id: 'quoin-focus-when-full-tip' }, T.fullTip));
  const fullSwitch = el('input', { type: 'checkbox', role: 'switch', class: 'qf-switch', id: 'quoin-focus-when-full', 'data-quoin-full': '', 'aria-label': T.full, 'aria-describedby': 'quoin-focus-when-full-tip' });
  fullSwitch.addEventListener('change', () => onFull(fullSwitch.checked));
  fullRow.append(fullLabel, fullSwitch);
  list.append(fullRow);
  const rows = new Map();
  for (const kind of FOCUS_KINDS) {
    const row = el('li', { class: 'qf-row', 'data-quoin-kind': kind });
    const id = `quoin-focus-${kind}`;
    const coin = el('span', { class: 'qf-coin', 'aria-hidden': 'true' });
    coin.style.backgroundPosition = `0 -${QUOIN_TYPES[kind].row * QUOIN_SHEET.frameHeight}px`;
    const only = el('button', { type: 'button', class: 'qf-only', 'data-quoin-only': kind, 'aria-label': `Focus on ${kindWord(kind)}`, title: `Collect only ${kindWord(kind)} quoins` }, T.only);
    const sw = el('input', { type: 'checkbox', role: 'switch', class: 'qf-switch', id, 'aria-label': `Collect ${kindWord(kind)}` });
    only.addEventListener('click', () => onOnly(kind));
    sw.addEventListener('change', () => onSet(kind, !sw.checked));
    const now = el('span', { class: 'qf-now', id: `${id}-now`, hidden: true }, T.fullNow);
    sw.setAttribute('aria-describedby', now.id);
    const name = el('label', { class: 'qf-name', for: id }, kindLabel(kind));
    name.append(now);
    row.append(coin, name, only, sw);
    list.append(row);
    rows.set(kind, { row, only, sw, now });
  }
  const foot = el('div', { class: 'qf-foot' });
  const all = el('button', { type: 'button', class: 'qf-all', 'data-quoin-all': '' }, T.all);
  all.addEventListener('click', () => onAll());
  foot.append(all);
  win.append(head, line, list, foot);
  shade.append(win);
  doc.body?.append(shade);

  let opener = null;

  function render() {
    const state = get();
    line.textContent = here() ? T.line : T.notHere;
    for (const [kind, r] of rows) {
      const off = isIgnored(state, kind);
      const left = !off && here() && leftWhileFull(state, kind, full());
      r.row.classList.toggle('is-off', off);
      r.row.classList.toggle('is-left', left);
      r.now.hidden = !left;
      r.sw.checked = !off;
      r.only.setAttribute('aria-pressed', String(isFocusedOn(state, kind)));
    }
    fullSwitch.checked = state.leaveFull === true;
    all.disabled = !state.ignored.length;
  }

  function open() {
    opener = doc.activeElement || null;
    shade.hidden = false;
    render();
    closeBtn.focus?.({ preventScroll: true });
  }

  function close() {
    if (shade.hidden) return;
    shade.hidden = true;
    focusBack(opener?.isConnected && !opener.closest?.('[hidden]') ? opener : null, { doc });
    opener = null;
  }

  closeBtn.addEventListener('click', close);
  shade.addEventListener('pointerdown', (e) => { if (e.target === shade) close(); });
  // Nothing pressed in the window reaches the game's keys; Tab stays inside it.
  shade.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'Tab') {
      const stops = [...win.querySelectorAll('button, input')].filter((n) => !n.disabled);
      const last = stops[stops.length - 1];
      const at = doc.activeElement;
      if (e.shiftKey ? at === stops[0] : at === last) {
        e.preventDefault();
        (e.shiftKey ? last : stops[0]).focus();
      }
    }
  });

  return { open, close, render, isOpen: () => !shade.hidden, node: shade };
}
