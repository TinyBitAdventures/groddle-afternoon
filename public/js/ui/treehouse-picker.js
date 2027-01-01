/**
 * Change your treehouse (lane treestyle, Austin 2026-12-07; ours, inventions treehouse-change-style): a window
 * docked at the side, as the house's Customize window (js/ui/house-picker.js, whose look it wears: the class
 * `house-picker` and its hp-* parts, Modern and Classic alike), with a card for each of the six hanging
 * treehouses (js/treehouse.js TREEHOUSE_PICKS: Tiny Speck's door_asset_treehouse_01..06, CC0). A click keeps the
 * pick at once and the street shows it on your lot, as the house's window does; the lot's own style says so on
 * its card. Glitch had no such window: a treehouse kept the style of its lot.
 *
 * The window keeps no state: `current()` gives the style drawn now, `own` the lot's own, `pick(style)` makes the
 * change (features/treehouse-feature.js saves it and redraws the lot); `onDock` hears where it docks on a phone.
 */

import { TREEHOUSE_STYLES, TREEHOUSE_STYLE_NAMES, TREEHOUSE_TEXT, treehousePicksFor } from '../treehouse.js?v=8ade2f1d';
import { ensureHousePickerCss, housePickerDockOf } from './house-picker.js?v=252ab433';

/** Where the cards' pictures are (the decos the street draws). */
export const TREEHOUSE_PICKER_ART = 'assets/decos/groddle/';

const CSS = `
.treehouse-picker .hp-styles{grid-template-columns:repeat(3,1fr)}
.treehouse-picker .hp-thumb{height:86px}
.treehouse-picker .hp-thumb img{position:absolute;left:0;right:0;bottom:0;margin:auto;max-width:100%;max-height:100%;width:auto;height:auto}
.treehouse-picker .hp-own{font-weight:400;color:var(--text-muted)}
:root.touch-phone .treehouse-picker .hp-thumb{height:56px}
:root.touch-phone .treehouse-picker .hp-styles{display:grid;grid-template-columns:repeat(3,1fr);overflow:visible}
:root.touch-phone .treehouse-picker .hp-style{flex:none}
:root.touch-phone[data-ui="modern"]:has(#treehouse-picker:not([hidden])) :is(.pack-bar,.touch-controls){visibility:hidden}
:root.touch-tablet:has(#treehouse-picker:not([hidden])) .touch-controls{visibility:hidden}
`;

/**
 * PURE: the window's cards: each pick with its name, picture, size (Glitch's asset_w x asset_h), whether it is
 * the one drawn now (`pressed`) and the lot's own (`own`). Lane treeq: the picks of the lot's own kind (a ground
 * lot's three Ground treehouses, a hanging lot's six; js/treehouse.js treehousePicksFor).
 */
export function treehousePickerCards(current, own) {
  return treehousePicksFor(own).map((id) => {
    const st = TREEHOUSE_STYLES[id];
    return {
      id,
      name: TREEHOUSE_STYLE_NAMES[id],
      img: `${TREEHOUSE_PICKER_ART}${st.sprite}.webp`,
      w: st.w,
      h: st.h,
      pressed: id === current,
      own: id === own,
    };
  });
}

let panel = null;
let opts = null;
let lastDock = '';

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

function ensurePanel() {
  if (panel || typeof document === 'undefined') return panel;
  ensureHousePickerCss();
  if (!document.getElementById('thp-css')) {
    const style = document.createElement('style');
    style.id = 'thp-css';
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  panel = el('div', { class: 'house-picker treehouse-picker', id: 'treehouse-picker', hidden: true });
  panel.innerHTML = `<div class="hp-card" role="dialog" aria-labelledby="thp-title">
    <div class="hp-head"><div><p class="hp-kicker" data-thp-kicker></p><h2 id="thp-title"></h2></div>
    <button type="button" class="hp-x" data-thp-close aria-label="Close">×</button></div>
    <div class="hp-body" data-thp-body></div>
  </div>`;
  (document.getElementById('make-panel')?.parentElement || document.body).appendChild(panel);
  panel.addEventListener('click', (e) => {
    if (e.target.closest('[data-thp-close]')) closeTreehousePicker();
  });
  window.addEventListener('resize', () => {
    if (panel && !panel.hidden) syncDock();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panel && !panel.hidden) {
      e.stopPropagation();
      closeTreehousePicker();
    }
  }, true);
  return panel;
}

/** The window's dock on a phone now (house-picker's housePickerDockOf), null on a computer or when it is shut. */
export function treehousePickerDock() {
  if (!panel || panel.hidden || typeof document === 'undefined') return null;
  if (!document.documentElement.classList.contains('touch-phone')) return null;
  const card = panel.querySelector('.hp-card')?.getBoundingClientRect();
  const root = (document.getElementById('game-root') || document.documentElement).getBoundingClientRect();
  const upright = Boolean(window.matchMedia?.('(orientation: portrait)')?.matches);
  return housePickerDockOf(card, root, upright);
}

function syncDock() {
  if (!opts?.onDock) return;
  const dock = treehousePickerDock();
  const key = dock ? `${dock.side}:${dock.css}` : '';
  if (key === lastDock) return;
  lastDock = key;
  opts.onDock(dock);
}

function render() {
  if (!panel || panel.hidden || !opts) return;
  panel.querySelector('[data-thp-kicker]').textContent = opts.label || '';
  panel.querySelector('#thp-title').textContent = opts.title || TREEHOUSE_TEXT.styleTitle;
  const ownText = opts.ownText || TREEHOUSE_TEXT.styleOwn;
  const body = panel.querySelector('[data-thp-body]');
  body.replaceChildren();
  const grid = el('div', { class: 'hp-styles', role: 'group', 'aria-label': opts.group || 'Treehouse styles' });
  for (const c of opts.cards?.() || treehousePickerCards(opts.current?.(), opts.own)) {
    const b = el('button', { type: 'button', class: 'hp-style', 'aria-pressed': c.pressed ? 'true' : 'false', title: c.own ? `${c.name}: ${ownText}` : c.name, dataset: { thpStyle: c.id } });
    const thumb = el('span', { class: 'hp-thumb', 'aria-hidden': 'true' });
    thumb.append(el('img', { src: c.img, alt: '', loading: 'lazy', width: String(c.w), height: String(c.h) }));
    b.append(thumb, el('span', {}, c.name));
    if (c.own) b.append(el('small', { class: 'hp-own' }, ownText));
    b.addEventListener('click', () => {
      if (c.pressed) return;
      Promise.resolve(opts?.pick?.(c.id)).finally(render);
    });
    grid.append(b);
  }
  body.append(grid, el('p', { class: 'hp-note' }, opts.note || TREEHOUSE_TEXT.styleNote));
  syncDock();
}

/**
 * Open the window: { label, own, current(), pick(style), onClose, onDock(dock) }. For homes that aren't treehouses (a snow
 * home's four houses, features/quarter-feature.js): `cards()` as treehousePickerCards gives them, with `title`, `group`,
 * `ownText` and `note` in their own words.
 */
export function openTreehousePicker(options) {
  if (!ensurePanel()) return false;
  opts = options;
  lastDock = '';
  panel.hidden = false;
  render();
  return true;
}

export function closeTreehousePicker() {
  if (!panel || panel.hidden) return;
  panel.hidden = true;
  const done = opts?.onClose;
  if (lastDock) opts?.onDock?.(null);
  lastDock = '';
  opts = null;
  done?.();
}

export function treehousePickerOpen() {
  return Boolean(panel && !panel.hidden);
}

/** Draw the window again (a change from outside it). */
export function refreshTreehousePicker() {
  render();
}
