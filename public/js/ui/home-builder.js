/**
 * BUILDER: the house Decorate and yard Cultivate modes as the 2012 client drew them, over a room
 * that fills the stage. One DOM and one behaviour for both skins (style.css styles it for Modern,
 * css/classic.css for Classic); features/homes-feature.js keeps every rule and hands this module a
 * plain model to draw.
 *
 * The pieces, after Tiny Speck's client (glitch-client com/tinyspeck/engine):
 * - the banner across the top (view/ui/decorate/DecorateToolbarUI.as, view/ui/CultToolbarUI.as):
 *   "You are in Decoration Mode", "Use arrow keys to scroll • Press esc to exit", the Expand and
 *   Un-expand buttons and the close button;
 * - the tray that takes the pack's place (pack/PackTabberUI.as tabs Inventory, Furniture, Walls,
 *   Floors, Ceilings; pack/FurnitureBagUI.as tiles with their counts; pack/FurnitureBagFilterUI.as
 *   the filter row, "N furniture items" then one button per category; view/ui/TSScrollPager.as the
 *   paging arrows). In Cultivation Mode the tray is the picker (view/CultPickerUI.as): "Choose an
 *   item to see where you can add it on your street", then each choice with its iMG cost;
 * - the floating actions by a selected piece, and the Place button under what you carry
 *   (view/CultCarryUI.as: "Place (N iMG)", "Move Here"; the decorate ghost's "Place").
 *
 * Dragging: a tile pressed and moved more than DRAG_DIST (StateModel.as DRAG_DIST_REQUIRED 3, plus
 * one for touch) starts a drag the feature follows; a press that does not move is a click, so click
 * to carry still works, and so does the keyboard (each tile is a button).
 *
 * Camera: decorLook is the decorate camera's vertical range (the ceiling band under the banner, the
 * floor's front edge over the tray); edgePan is maybeScrollVPByDragging's edge test.
 */

import { mountPackClearance } from './pack-row.js?v=9b6b2ef9';
import { markOff } from './why-off.js?v=98613a13';
import { isTrophyDecor } from '../home-trophies.js?v=32b2753f';

/**
 * DecorateModel.as furniture_panesA: the furniture bag's filter categories, in the source's
 * order. `prefixes` matches class families (bag_furniture_*, trophy_*). The remake's catalog has
 * a few classes the source list predates (the small and large windows and wall decorations, the
 * painting, the plain lamp and cabinet); FAMILY puts each in the pane its family belongs to.
 */
export const FURNITURE_PANES = Object.freeze([
  { id: 'seating', label: 'seating', plural: 'seating', items: ['furniture_bench', 'furniture_loveseat', 'furniture_sofa', 'furniture_stool', 'furniture_chair', 'furniture_armchair'] },
  { id: 'beds', label: 'bed', plural: 'beds', items: ['furniture_bed'] },
  { id: 'fireplaces', label: 'fireplace', plural: 'fireplaces', items: ['furniture_fireplace'] },
  { id: 'tables', label: 'table', plural: 'tables', items: ['furniture_sidetable', 'furniture_coffeetable', 'furniture_table', 'furniture_desk', 'furniture_counter'] },
  { id: 'shelves', label: 'shelf', plural: 'shelves', items: ['furniture_shelf', 'furniture_bookcase'] },
  { id: 'storage', label: 'storage', plural: 'storage', items: [], prefixes: ['bag_furniture_'] },
  { id: 'lights', label: 'light', plural: 'lights', items: ['furniture_tablelamp', 'furniture_walllamp', 'furniture_floorlamp', 'furniture_ceilinglamp'] },
  { id: 'rugs', label: 'rug', plural: 'rugs', items: ['furniture_rug'] },
  { id: 'windows', label: 'window', plural: 'windows', items: ['furniture_window'] },
  { id: 'doors', label: 'door', plural: 'doors', items: ['furniture_door'] },
  { id: 'decorations', label: 'decoration', plural: 'decorations', items: ['furniture_walldeco', 'furniture_tabledeco', 'furniture_roomdeco', 'furniture_ceilingdeco'] },
  // #919: a trophy by its kind (js/home-trophies.js TROPHY_DECOR: Pot's Cornucopia has no trophy_ prefix).
  { id: 'trophies', label: 'trophy', plural: 'trophies', items: [], prefixes: ['trophy_'], test: isTrophyDecor },
]);

/**
 * Panes for pieces of our own that no source pane fits, after the source's: the House Radio (#782,
 * js/house-radio.js; Austin 2026-11-28, the mockup's "1 radio" filter).
 */
export const OURS_PANES = Object.freeze([
  { id: 'radios', label: 'radio', plural: 'radios', items: ['furniture_house_radio'] },
  // G1375: the Glitchmas Tree keepsake (js/glitchmas-keepsake.js).
  { id: 'keepsakes', label: 'keepsake', plural: 'keepsakes', items: ['glitchmas_tree'] },
]);

const ALL_PANES = Object.freeze([...FURNITURE_PANES, ...OURS_PANES]);

/** The remake's classes the source list does not name, by family (see FURNITURE_PANES). */
const FAMILY = Object.freeze([
  [/^furniture_\w*window$/, 'windows'],
  // #897: the Snap Frame hangs on the wall as a picture does.
  [/^furniture_\w*(deco|decor|painting|snap_frame)$/, 'decorations'],
  [/^furniture_\w*lamp$/, 'lights'],
  [/^furniture_\w*cabinet$/, 'storage'],
]);

/** The "All" filter (BagUI.as CATEGORY_ALL, FurnitureBagFilterUI "furniture item(s)"). */
export const ALL_PANE = Object.freeze({ id: 'all', label: 'furniture item', plural: 'furniture items' });

/** PURE: the filter category a furniture class belongs to, or null (shown under All only). */
export function furniturePane(classTsid) {
  const cls = String(classTsid || '');
  for (const pane of ALL_PANES) {
    if (pane.items.includes(cls) || (pane.prefixes || []).some((p) => cls.startsWith(p)) || pane.test?.(cls)) return pane.id;
  }
  for (const [re, id] of FAMILY) if (re.test(cls)) return id;
  return null;
}

/**
 * PURE: the tray's filter row for these tiles ({ classTsid, total }): All first, then each category
 * that holds something, sorted by name as BagFilterUI lays them out, labelled "N label(s)".
 * @returns {{ id: string, count: number, label: string }[]}
 */
export function trayFilters(rows = []) {
  const counts = new Map();
  let all = 0;
  for (const row of rows) {
    const n = Math.max(0, Math.floor(Number(row?.total) || 0));
    if (!n) continue;
    all += n;
    const pane = furniturePane(row.classTsid);
    if (pane) counts.set(pane, (counts.get(pane) || 0) + n);
  }
  const label = (pane, n) => `${n} ${n === 1 ? pane.label : pane.plural}`;
  const out = [{ id: ALL_PANE.id, count: all, label: label(ALL_PANE, all) }];
  const ids = [...counts.keys()].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
  for (const id of ids) {
    const pane = ALL_PANES.find((p) => p.id === id);
    out.push({ id, count: counts.get(id), label: label(pane, counts.get(id)) });
  }
  return out;
}

/**
 * PURE, ticket 53: the Walls / Floors / Ceilings filter row (SwatchBagUI.as 98-125: an All pane and
 * one pane per swatch category; BagFilterUI.as addItem / reflow 129-135: small buttons with the
 * category's name, laid out left to right, sorted by name), for swatch rows ({ category }).
 * Rows with no category go under Other (BagUI.CATEGORY_OTHER). One category alone needs no row.
 * @returns {{ id: string, label: string, count: number }[]}
 */
export function swatchFilters(rows = []) {
  const counts = new Map();
  for (const row of rows) {
    const cat = String(row?.category || '').trim() || 'Other';
    counts.set(cat, (counts.get(cat) || 0) + 1);
  }
  if (counts.size < 2) return [];
  const names = [...counts.keys()].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
  return [{ id: 'all', label: 'All', count: rows.length }, ...names.map((name) => ({ id: name, label: name, count: counts.get(name) }))];
}

/** PURE: the swatch rows a filter shows (All, or one category's). */
export function filterSwatches(rows = [], id = 'all') {
  if (!id || id === 'all') return rows.slice();
  return rows.filter((row) => (String(row?.category || '').trim() || 'Other') === id);
}

/** PURE: the tiles a filter shows (All, or a category's). */
export function filterTiles(rows = [], paneId = 'all') {
  if (!paneId || paneId === 'all') return rows.slice();
  return rows.filter((row) => furniturePane(row.classTsid) === paneId);
}

/** The words, from the client where it had them. */
export const BUILDER_TEXT = Object.freeze({
  decorateTitle: 'You are in Decoration Mode',
  decorateHint: 'Use arrow keys to scroll • Press Esc to exit',
  cultivateTitle: 'You are in Cultivation Mode',
  cultivateHint: 'Press Esc to exit',
  keys: 'Arrow keys or WASD scroll the room, Shift scrolls faster. [ and ] choose a placed piece. While you carry something, the arrow keys move it and Enter sets it down.',
  place: 'Place',
  moveHere: 'Move Here',
  dropToPickUp: 'Drop here to put it in storage',
  emptyFurniture: 'Everything is placed. Pick something up, buy furniture at the Furniture Store, or build some with a Construction Tool.',
  packNote: 'Drag things from your pack onto a shelf, a table or the floor. Drag them back onto your pack to pick them up.',
  // The remake's (the 2012 client said nothing): how a thing set down moves and comes back (Austin 2026-11-01).
  packHint: 'Drag things to set them down or move them • Drop them on your pack to pick up',
  stackHint: 'Drag it to move it, or drop it on your pack to pick it up.',
  // G1224: a stack dropped for everyone moved onto the floor in Decoration Mode (ours; the floor is anyone's, as Glitch's).
  shareNeedsRoom: 'Make room in your pack to move this onto the floor.',
  dropInPack: 'Drop here to put it in your pack',
});

/** CultPickerUI.as choose_tf, for the street or (inside the house) the back yard. */
export function cultChooseText(back = false) {
  return `Choose an item to see where you can add it ${back ? 'in your yard' : 'on your street'}.`;
}

/** CultCarryUI.as invoke_bt: "Place (N iMG)". */
export function placeCostText(cost) {
  return `Place (${Math.max(0, Math.floor(Number(cost) || 0)).toLocaleString('en-US')} iMG)`;
}

/** HandOfDecorator.maybeScrollVPByKeys: the arrows and WASD, as a direction. */
const PAN_KEYS = Object.freeze({
  ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0],
  ArrowRight: [1, 0], d: [1, 0], D: [1, 0],
  ArrowUp: [0, -1], w: [0, -1], W: [0, -1],
  ArrowDown: [0, 1], s: [0, 1], S: [0, 1],
});

/** PURE: [dx, dy] for a pan key (KeyboardEvent.key), or null. */
export function panKey(key) {
  return PAN_KEYS[key] || null;
}

/** World px the decorate camera moves a frame with a pan key held (Shift: faster, as getIncrement). */
export const PAN_SPEED = Object.freeze({ normal: 9, fast: 24 });

/** PURE: the held pan keys' direction, summed and cut to -1..1 per axis. */
export function panDirection(held = []) {
  let dx = 0;
  let dy = 0;
  for (const key of held) {
    const d = panKey(key);
    if (!d) continue;
    dx += d[0];
    dy += d[1];
  }
  return { dx: Math.sign(dx), dy: Math.sign(dy) };
}

/**
 * PURE: the camera centre x clamped to the room's span (world x), with `margin` past each end so
 * the house's frame shows; a room narrower than the view sits centred.
 */
export function clampRoomX(x, { left, right, view, margin = 40 }) {
  const lo = left - margin + view / 2;
  const hi = right + margin - view / 2;
  if (lo >= hi) return Math.round((left + right) / 2);
  return Math.round(Math.max(lo, Math.min(hi, Number(x) || 0)));
}

/**
 * PURE: the decorate camera's vertical range as look offsets (negative is up, as interiorLook),
 * for an avatar at `playerY` with the camera's `anchor` and a view `view` world px tall.
 * `top` is how much of the view the banner covers and `bottom` how much the tray covers (world px).
 * ceiling: the look that shows the ceiling band's top just under the banner; floor: the look that
 * shows the floor's front edge just over the tray. When the view holds both, both are the middle.
 * #762: with `atticTop` (a house floor: the top of the attic as the house showed it) the camera may
 * scroll on up to it, so the owner sees the attic to set things there (lo); ceiling stays the band's look.
 * @returns {{ ceiling: number, floor: number, lo: number, hi: number }}
 */
export function decorLook({ playerY, anchor = 0.75, view, top = 0, bottom = 0, ceilingTop, floorFront, margin = 10, atticTop = null }) {
  const lookFor = (camY) => Math.round(camY - playerY + view * anchor);
  const ceiling = lookFor(ceilingTop - top - margin);
  const floor = lookFor(floorFront + bottom + margin - view);
  const attic = Number.isFinite(atticTop) ? lookFor(atticTop - top - margin) : Infinity;
  if (floor <= ceiling) {
    const mid = Math.round((ceiling + floor) / 2);
    return { ceiling: mid, floor: mid, lo: Math.min(mid, attic), hi: mid };
  }
  return { ceiling, floor, lo: Math.min(ceiling, attic), hi: floor };
}

/**
 * PURE: HandOfDecorator.maybeScrollVPByDragging's edge test. A point within `edge` css px of the
 * stage's left or right side, or of the top (under the banner) or the tray's top, scrolls that way.
 * `rect` is { left, top, right, bottom } of the area the room shows in.
 */
export function edgePan(x, y, rect, edge = 48) {
  if (!rect) return { dx: 0, dy: 0 };
  let dx = 0;
  let dy = 0;
  if (x < rect.left + edge) dx = -1;
  else if (x > rect.right - edge) dx = 1;
  if (y < rect.top + edge && y >= rect.top - edge * 2) dy = -1;
  else if (y > rect.bottom - edge && y <= rect.bottom) dy = 1;
  return { dx, dy };
}

/** HandOfDecorator: hold at an edge this long before it scrolls (500 ms in the source). */
export const EDGE_DELAY_MS = 500;
/** Css px a press must move before it is a drag. */
export const DRAG_DIST = 4;
/** A finger held still this long on a tile lifts it (the pack's touchLift, drop-targets.js). */
export const TOUCH_HOLD_MS = 350;

/**
 * #628: what a finger's move on a tray tile means. The tray is a sideways row the finger swipes
 * (touch-action: pan-x), so a mostly sideways move is a scroll and lets the tile go; a pull up out
 * of the row, or any move after the tile was held still (`lifted`), is a drag. Under DRAG_DIST it
 * waits. A mouse drags in any direction (onWindowMove).
 * @param {{ dx: number, dy: number, lifted?: boolean }} move
 * @returns {'wait'|'drag'|'scroll'}
 */
export function touchTileMove({ dx, dy, lifted = false }) {
  if (Math.hypot(dx, dy) < DRAG_DIST) return 'wait';
  if (lifted) return 'drag';
  return Math.abs(dy) > Math.abs(dx) ? 'drag' : 'scroll';
}

// ---------------------------------------------------------------------------
// The DOM
// ---------------------------------------------------------------------------

function el(doc, tag, attrs = {}, children = []) {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'style') node.setAttribute('style', v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (v === true) node.setAttribute(k, '');
    else node.setAttribute(k, v);
  }
  for (const child of [].concat(children)) if (child != null && child !== false) node.append(child);
  return node;
}

/** A model button ({ label, onClick, disabled, title, primary, attrs }) as a DOM button. */
function button(doc, b, cls = '') {
  const node = el(doc, 'button', {
    type: 'button',
    class: [cls, b.primary ? 'primary' : '', b.className || ''].filter(Boolean).join(' ') || false,
    // #904 (R60): an off button with a reason stays tappable and says it (js/ui/why-off.js).
    disabled: Boolean(b.disabled) && !b.title,
    title: b.title || false,
    'aria-label': b.ariaLabel || false,
    'aria-pressed': b.pressed == null ? false : String(Boolean(b.pressed)),
    ...(b.attrs || {}),
  }, [
    // `b.art`: a Classic chrome picture (public/assets/classic/<art>.webp, drawn by the skin's CSS) over the label.
    ...(b.art ? [el(doc, 'span', { class: 'hb-btn-ic hb-btn-art', 'data-art': b.art, 'aria-hidden': 'true' })] : b.icon ? [el(doc, 'span', { class: 'hb-btn-ic', 'aria-hidden': 'true', text: b.icon })] : []),
    b.art || b.icon ? el(doc, 'span', { class: 'hb-btn-label', text: b.label }) : b.label,
    // `b.chip`: a small state chip on the button's corner (#789: a floor being built).
    ...(b.chip ? [el(doc, 'span', { class: 'hb-btn-chip', 'data-chip': '1', text: b.chip })] : []),
  ]);
  if (b.disabled && b.title) markOff(node, b.title);
  if (b.onClick) node.addEventListener('click', (e) => b.onClick(e));
  return node;
}

/**
 * TRAY GRAB (Austin's iPhone, 2026-11-13, Cultivate and Decoration Mode: "I feel a swipe down/up the
 * 'choose an item' panel would be a huge help, because it eats half the screen"): on a phone the tray
 * has a grab handle; a swipe down folds it to a slim bar (its tabs, or the handle with the tray's name),
 * a swipe up or a tap on the handle opens it again. The remake's: the 2012 client's tray was the pack's
 * place on a computer and never folded (pack/PackTabberUI.as).
 */
export const TRAY_SWIPE_MIN = 28;
/** A swipe is mostly up or down: its rise at least this many times its run. */
export const TRAY_SWIPE_RATIO = 1.4;
/** A press that moved less than this (css px) is a tap. */
export const TRAY_TAP_MAX = 8;
export const TRAY_GRAB_TEXT = Object.freeze({ fold: 'Fold the tray down', open: 'Open the tray', name: 'Choose an item' });

/**
 * PURE: what a press on the tray's grab (or its bare edges) does when it lifts: 'fold', 'open' or ''.
 * `dx`, `dy`: how far it moved (dy down is positive); `tapToggles`: a tap counts (the handle itself).
 */
export function trayGesture(dx, dy, collapsed, { tapToggles = false, min = TRAY_SWIPE_MIN, ratio = TRAY_SWIPE_RATIO, tap = TRAY_TAP_MAX } = {}) {
  const x = Math.abs(Number(dx) || 0);
  const y = Number(dy) || 0;
  if (Math.hypot(x, y) < tap) return tapToggles ? (collapsed ? 'open' : 'fold') : '';
  if (Math.abs(y) < min || Math.abs(y) < x * ratio) return '';
  if (y > 0) return collapsed ? '' : 'fold';
  return collapsed ? 'open' : '';
}

/**
 * The builder's DOM in `root` (#game-root). render(model) redraws the banner and the tray;
 * setPop / setPlace draw the floating actions and the Place button at a client point.
 * The section keeps the old bar's id (#homes-bar) and close class (.hb-close): game.js's Shift+D
 * finds the close button by them.
 */
export function createHomeBuilder({ root, doc = root?.ownerDocument }) {
  if (!root || !doc) return null;
  const bar = el(doc, 'section', { class: 'homes-bar hb-builder', id: 'homes-bar', hidden: true, 'aria-label': 'Home building' });
  const banner = el(doc, 'header', { class: 'hb-banner' });
  const tray = el(doc, 'div', { class: 'hb-tray', id: 'homes-tray', role: 'region' });
  const keysHelp = el(doc, 'p', { class: 'hb-sr', id: 'homes-keys-help', text: BUILDER_TEXT.keys });
  bar.append(banner, tray, keysHelp);
  // RIGHTCLICK (js/ui/context-guard.js): the floating actions and Place sit over the room, where a
  // right-click selects a piece and shows its actions: never the browser's menu over them.
  const pop = el(doc, 'div', { class: 'hb-pop', id: 'homes-pop', role: 'toolbar', hidden: true, 'data-ctx': 'home-edit' });
  const place = el(doc, 'button', { type: 'button', class: 'hb-place', id: 'homes-place', hidden: true, 'data-ctx': 'home-edit' });
  root.append(bar, pop, place);
  // #743: the tray steps aside for a left sheet or the Social drawer only where one reaches down past its
  // top, by the pack row's rule (js/ui/pack-row.js packRowClearance; style.css reads its --pack-clear-l
  // and -r): a Furniture Store that ends above it no longer takes its width.
  mountPackClearance({ root, band: tray, row: tray, drawer: () => doc.getElementById?.('local-chat-dock') || null });
  const html = doc.documentElement;
  // TRAY GRAB: a phone only (game.js puts html.touch-phone on from the first paint).
  const phone = Boolean(html?.classList?.contains('touch-phone'));
  let collapsed = false;
  const grab = phone ? el(doc, 'button', { type: 'button', class: 'hb-grab', id: 'homes-tray-grab', 'aria-controls': 'homes-tray', 'aria-expanded': 'true', 'data-home-grab': '1' }, [
    el(doc, 'span', { class: 'hb-grab-bar', 'aria-hidden': 'true' }),
    el(doc, 'span', { class: 'hb-grab-name' }),
  ]) : null;

  let model = null;
  let press = null; // a tile pressed, before it is a drag
  let suppressClick = false;
  // The docked row (the Pack tab): the band it lives in, the box it covers and the pager's sync.
  let docked = null; // { node, box, scroller }
  let dockPager = null;
  let dockKey = '';
  const dockScrollers = new WeakSet();

  const onWindowMove = (e) => {
    if (!press || e.pointerId !== press.pointerId) return;
    if (!press.dragging) {
      const dx = e.clientX - press.x;
      const dy = e.clientY - press.y;
      if (press.touch) {
        const step = touchTileMove({ dx, dy, lifted: press.lifted });
        if (step === 'wait') return;
        // A swipe along the row: the browser scrolls it, the tile is let go.
        if (step === 'scroll') return endPress(e, true);
      } else if (Math.hypot(dx, dy) < DRAG_DIST) return;
      press.dragging = true;
      press.node.classList.add('is-dragging');
      bar.classList.add('is-dragging');
      press.tile.onDragStart?.(e);
    }
    e.preventDefault();
    press.tile.onDragMove?.(e);
  };
  const endPress = (e, cancelled = false) => {
    if (!press || (e && e.pointerId !== press.pointerId)) return;
    const was = press;
    press = null;
    clearTimeout(was.hold);
    was.node.classList.remove('is-lifted');
    doc.defaultView?.removeEventListener('pointermove', onWindowMove, true);
    doc.defaultView?.removeEventListener('pointerup', onWindowUp, true);
    doc.defaultView?.removeEventListener('pointercancel', onWindowCancel, true);
    was.node.classList.remove('is-dragging');
    bar.classList.remove('is-dragging');
    if (!was.dragging) return;
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 0);
    was.tile.onDragEnd?.(e, { cancelled, overTray: !cancelled && e ? trayHit(e.clientX, e.clientY) : true });
  };
  const onWindowUp = (e) => endPress(e, false);
  const onWindowCancel = (e) => endPress(e, true);

  /** Classic hangs the banner in the header over the world: the world's centre, in window px. */
  function syncCentre() {
    const r = root.getBoundingClientRect();
    const cx = `${Math.round(r.left + r.width / 2)}px`;
    if (bar.style.getPropertyValue('--hb-cx') !== cx) bar.style.setProperty('--hb-cx', cx);
    syncBannerRoom();
  }

  /**
   * #789: Classic's banner keeps clear of the header's buttons (at 1710 x 1073 it covered Mail and the
   * Menu). Glitch centred its toolbar in the header's free run and hid the Current location while
   * decorating (DecorateToolbarUI.as 237-242, YouDisplayManager.as 803-809); here the banner stays on
   * the world's centre and slides right by `--hb-shift` just past the last button left of it, back left
   * if that would run it into the Current location or off the world, never back over a button.
   */
  function syncBannerRoom() {
    const classic = html.dataset.ui === 'classic' && !bar.hidden;
    if (!classic) {
      if (bar.style.getPropertyValue('--hb-shift')) bar.style.removeProperty('--hb-shift');
      return;
    }
    // The banner as it would sit unshifted (the shift now in force taken off), read once.
    const now = parseFloat(bar.style.getPropertyValue('--hb-shift')) || 0;
    const r0 = banner.getBoundingClientRect();
    if (!r0.width) return;
    const b = { left: r0.left - now, right: r0.right - now, top: r0.top, bottom: r0.bottom, width: r0.width };
    const shown = (n) => {
      if (!n || n.hidden) return null;
      const r = n.getBoundingClientRect();
      if (!r.width || r.bottom <= b.top || r.top >= b.bottom) return null;
      return doc.defaultView?.getComputedStyle(n).visibility === 'hidden' ? null : r;
    };
    const gap = 8;
    const mid = b.left + b.width / 2;
    let leftEdge = -Infinity;
    for (const n of doc.querySelectorAll('.top-actions > :is(button, .more-menu)')) {
      const r = shown(n);
      if (r && r.left + r.width / 2 < mid) leftEdge = Math.max(leftEdge, r.right + gap);
    }
    const host = root.getBoundingClientRect();
    const place = shown(doc.getElementById('street-nameplate'));
    const rightEdge = Math.min(host.right, place && place.left > mid ? place.left - gap : Infinity);
    let shift = Math.max(0, leftEdge - b.left);
    if (b.right + shift > rightEdge) shift = Math.max(leftEdge - b.left, rightEdge - b.right);
    const px = `${Number.isFinite(shift) ? Math.round(shift) : 0}px`;
    if (bar.style.getPropertyValue('--hb-shift') !== px) bar.style.setProperty('--hb-shift', px);
  }

  /**
   * The Pack tab shows the pack in the tray's panel, as the other tabs show their tiles: the pack's own
   * band (#pack-bar, game.js and js/ui/pack-row.js draw it) stays where it is, so every click, drag,
   * bag, menu and tooltip keeps working, and takes the tray's height (its top is the tray's top, so an
   * open bag, a stack's menu and everything that stops above the pack rise over the whole tray), with
   * the row laid over the panel's dock box. Css px, the band's own frame; written only when they change.
   */
  function syncDock() {
    if (!docked) return;
    const { node, box } = docked;
    if (!node.isConnected || !box.isConnected || bar.hidden) return;
    const t = tray.getBoundingClientRect();
    const d = box.getBoundingClientRect();
    if (!t.height || !d.width) return;
    const cb = node.offsetParent || root;
    const c = cb.getBoundingClientRect();
    // Not rounded: a skin in its own units (Classic's --cu) puts the tray on fractions of a px.
    const px2 = (v) => Math.round(v * 100) / 100;
    const top = px2(t.top - c.top - (cb.clientTop || 0));
    const height = px2(t.height);
    const setVar = (name, v) => {
      const px = `${v}px`;
      if (node.style.getPropertyValue(name) !== px) node.style.setProperty(name, px);
    };
    setVar('--hb-dock-top', top);
    setVar('--hb-dock-h', height);
    if (node.dataset.hbDock !== '1') node.dataset.hbDock = '1';
    // The band's left edge after its top moved (the skins place it across the stage).
    const n = node.getBoundingClientRect();
    const at = { x: px2(d.left - n.left), y: px2(d.top - t.top), w: px2(d.width), h: px2(d.height) };
    const key = `${top},${height},${at.x},${at.y},${at.w},${at.h}`;
    if (key === dockKey) return;
    dockKey = key;
    setVar('--hb-dock-x', at.x);
    setVar('--hb-dock-y', at.y);
    setVar('--hb-dock-w', at.w);
    setVar('--hb-dock-rh', at.h);
    dockPager?.();
  }

  /** Give the band its own place back (another tab, Cultivation Mode, or the builder closed). */
  function undock() {
    if (!docked) return;
    const { node, box, scroller } = docked;
    resizeDock?.unobserve(box);
    for (const child of scroller?.children || []) resizeDock?.unobserve(child);
    delete node.dataset.hbDock;
    for (const name of ['--hb-dock-top', '--hb-dock-h', '--hb-dock-x', '--hb-dock-y', '--hb-dock-w', '--hb-dock-rh']) node.style.removeProperty(name);
    docked = null;
    dockPager = null;
    dockKey = '';
  }

  // The tray and the dock box move the row; the scroller's own boxes (bags, stacks) growing or
  // shrinking only change what the arrows can reach.
  const resizeDock = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { syncDock(); dockPager?.(); syncTrayUp(); }) : null;
  resizeDock?.observe(tray);
  doc.defaultView?.addEventListener('resize', () => { syncDock(); syncTrayUp(); });

  /**
   * Report #275: how far the tray reaches up from the stage's foot (css px), as --hb-tray-up on
   * #game-root, so a phone's stick and Jump (js/touch-controls.js) stand above the tray in
   * Cultivation Mode instead of under it. Cleared when the builder closes.
   */
  function syncTrayUp() {
    if (bar.hidden || tray.hidden) {
      if (root.style.getPropertyValue('--hb-tray-up')) root.style.removeProperty('--hb-tray-up');
      return;
    }
    const t = tray.getBoundingClientRect();
    if (!t.height) return;
    const px = `${Math.max(0, Math.round(root.getBoundingClientRect().bottom - t.top))}px`;
    if (root.style.getPropertyValue('--hb-tray-up') !== px) root.style.setProperty('--hb-tray-up', px);
  }

  function trayHit(x, y) {
    if (bar.hidden || tray.hidden) return false;
    const r = tray.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  /** TRAY GRAB: fold the tray to its bar or open it; the stick, Jump and the room follow its height. */
  function setCollapsed(v) {
    const next = Boolean(v) && Boolean(grab);
    if (grab) {
      const name = grab.querySelector('.hb-grab-name');
      const label = next ? TRAY_GRAB_TEXT.open : TRAY_GRAB_TEXT.fold;
      grab.setAttribute('aria-expanded', String(!next));
      grab.setAttribute('aria-label', label);
      grab.title = label;
      if (name) name.textContent = model?.mode === 'cultivate' ? TRAY_GRAB_TEXT.name : (model?.trayLabel || TRAY_GRAB_TEXT.name);
    }
    if (next === collapsed) return collapsed;
    collapsed = next;
    if (collapsed) {
      tray.dataset.collapsed = '1';
      html.dataset.homeTrayCollapsed = '1';
    } else {
      delete tray.dataset.collapsed;
      delete html.dataset.homeTrayCollapsed;
    }
    syncTrayUp();
    syncDock();
    return collapsed;
  }

  // A swipe on the handle, or on the tray's bare parts (never a tile, the strip, the docked pack or a field).
  if (grab) {
    let swipe = null;
    let eatClick = false;
    const SKIP = '.hb-tile, .hb-strip, .hb-dock, .hb-page, input, select, textarea';
    tray.addEventListener('pointerdown', (e) => {
      // Modern only: Classic draws its 2012 tray, which never folds (style.css TRAY GRAB).
      if (swipe || (e.button != null && e.button !== 0) || html.dataset.ui === 'classic') return;
      const onGrab = Boolean(e.target?.closest?.('.hb-grab'));
      if (!onGrab && e.target?.closest?.(SKIP)) return;
      swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, onGrab };
    });
    const lift = (e) => {
      if (!swipe || e.pointerId !== swipe.id) return;
      const was = swipe;
      swipe = null;
      if (e.type === 'pointercancel') return;
      const act = trayGesture(e.clientX - was.x, e.clientY - was.y, collapsed, { tapToggles: was.onGrab });
      if (!act) return;
      setCollapsed(act === 'fold');
      // The click that follows a swipe on a tab or the handle is the swipe's, not a second toggle.
      eatClick = true;
      setTimeout(() => { eatClick = false; }, 0);
    };
    doc.defaultView?.addEventListener('pointerup', lift, true);
    doc.defaultView?.addEventListener('pointercancel', lift, true);
    tray.addEventListener('click', (e) => {
      if (!eatClick) return;
      eatClick = false;
      e.preventDefault();
      e.stopPropagation();
    }, true);
    // The keyboard (and a screen reader): the handle is a button.
    grab.addEventListener('click', (e) => {
      if (e.detail === 0) setCollapsed(!collapsed);
    });
    // A tab picked while folded opens the tray on it.
    tray.addEventListener('click', (e) => {
      if (collapsed && e.target?.closest?.('[data-home-tab]')) setCollapsed(false);
    });
  }

  /** What a tile is across redraws: its kind, name and data attributes (not its on or its cost). */
  function tileKey(t) {
    return JSON.stringify([t?.kind || '', t?.label || '', t?.attrs || {}]);
  }

  function tileNode(t) {
    const node = el(doc, 'button', {
      type: 'button',
      class: ['hb-tile', t.on ? 'on' : '', t.kind ? `hb-tile-${t.kind}` : ''].filter(Boolean).join(' '),
      disabled: Boolean(t.disabled),
      title: t.title || false,
      'aria-label': t.ariaLabel || false,
      'aria-pressed': t.on == null ? false : String(Boolean(t.on)),
      'aria-describedby': t.describedBy || false,
      ...(t.attrs || {}),
    }, [
      t.label && t.labelTop ? el(doc, 'span', { class: 'hb-tile-name', text: t.label }) : null,
      t.swatch
        ? el(doc, 'span', { class: 'hb-swatch', style: `background-image:url(${t.swatch})`, 'aria-hidden': 'true' })
        : t.img ? el(doc, 'img', { src: t.img, alt: '', draggable: 'false' }) : null,
      t.label && !t.labelTop ? el(doc, 'span', { class: 'hb-tile-name', text: t.label }) : null,
      t.count != null ? el(doc, 'span', { class: 'hb-count', text: String(t.count), 'aria-hidden': 'true' }) : null,
      t.cost != null ? el(doc, 'span', { class: 'hb-cost', text: t.cost, 'aria-hidden': t.costHidden ? 'true' : false }) : null,
    ]);
    // #1189 (R85, js/ui/why-off.js): `t.off` greys a tile that can't be used here now and says `t.reason` on a tap
    // (a piece that stays indoors while one is carried over the yard); off only for now, so it keeps its drag.
    if (t.off) {
      markOff(node, t.reason || t.title || '');
      node.setAttribute('data-off', t.offKind || 'off');
    }
    node.addEventListener('click', (e) => {
      if (suppressClick) {
        e.preventDefault();
        return;
      }
      t.onActivate?.({ keyboard: e.detail === 0 });
    });
    if (t.onDragStart && !t.disabled) {
      node.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || press) return;
        const touch = e.pointerType === 'touch';
        const p = { tile: t, node, x: e.clientX, y: e.clientY, pointerId: e.pointerId, dragging: false, touch, lifted: false, hold: 0 };
        // #628: a finger held still lifts the tile, as the pack's slots do (touchLift).
        if (touch) {
          p.hold = setTimeout(() => {
            if (press !== p || p.dragging) return;
            p.lifted = true;
            node.classList.add('is-lifted');
          }, TOUCH_HOLD_MS);
        }
        press = p;
        doc.defaultView?.addEventListener('pointermove', onWindowMove, true);
        doc.defaultView?.addEventListener('pointerup', onWindowUp, true);
        doc.defaultView?.addEventListener('pointercancel', onWindowCancel, true);
      });
      node.addEventListener('dragstart', (e) => e.preventDefault());
      // Lifted or dragging, the finger carries the piece: the row must not scroll under it.
      node.addEventListener('touchmove', (e) => {
        if (press?.node === node && (press.lifted || press.dragging)) e.preventDefault();
      }, { passive: false });
    }
    return node;
  }

  function renderBanner(m) {
    const title = el(doc, 'div', { class: 'hb-banner-text' }, [
      el(doc, 'h2', { class: 'hb-title', id: 'homes-title', text: m.title }),
      el(doc, 'p', { class: 'hb-hint', text: m.hint }),
    ]);
    const actions = el(doc, 'div', { class: 'hb-banner-actions' }, (m.bannerActions || []).map((b) => button(doc, b, 'hb-bt')));
    const close = el(doc, 'button', { type: 'button', class: 'hb-close', 'aria-label': m.closeLabel || 'Close', title: m.closeLabel || 'Close', text: '×' });
    close.addEventListener('click', () => m.onClose?.());
    // `m.bannerNote`: why a banner button is off, in words under the banner (its buttons point at it).
    const note = m.bannerNote ? el(doc, 'p', { class: ['hb-banner-note', m.bannerNoteClass || ''].filter(Boolean).join(' '), id: 'homes-banner-note', 'data-home-banner-note': '1', text: m.bannerNote }) : null;
    banner.replaceChildren(title, actions, close, ...(note ? [note] : []));
  }

  function renderTray(m) {
    tray.dataset.tab = m.tab || '';
    tray.setAttribute('aria-label', m.trayLabel || 'Furniture');
    const parts = [];
    if (m.tabs?.length) {
      const tabs = el(doc, 'div', { class: 'hb-tabs', role: 'tablist', 'aria-label': m.tabsLabel || 'Show' }, m.tabs.map((t) => {
        const node = el(doc, 'button', {
          type: 'button',
          role: 'tab',
          class: t.id === m.tab ? 'on' : false,
          'aria-selected': String(t.id === m.tab),
          'data-home-tab': t.id,
          title: t.title || false,
          id: `homes-tab-${t.id}`,
          text: t.label,
        });
        node.addEventListener('click', () => m.onTab?.(t.id));
        return node;
      }));
      // Arrow keys between tabs, as a tablist.
      tabs.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        const list = [...tabs.querySelectorAll('[role="tab"]')];
        const i = list.indexOf(doc.activeElement);
        if (i < 0) return;
        e.preventDefault();
        e.stopPropagation();
        const next = list[(i + (e.key === 'ArrowRight' ? 1 : list.length - 1)) % list.length];
        next.focus();
        next.click();
      });
      parts.push(tabs);
    }
    const panel = el(doc, 'div', { class: 'hb-panel', role: m.tabs?.length ? 'tabpanel' : false, 'aria-labelledby': m.tabs?.length ? `homes-tab-${m.tab}` : false, hidden: Boolean(m.panelHidden) });
    if (m.aside) {
      panel.append(el(doc, 'div', { class: 'hb-aside' }, [
        el(doc, 'p', { class: 'hb-note', text: m.aside.text }),
        m.aside.balance ? el(doc, 'p', { class: 'hb-balance', text: m.aside.balance }) : null,
      ]));
    }
    if (m.dock?.node) {
      renderDock(m, panel, parts);
      return;
    }
    undock();
    const strip = el(doc, 'div', { class: 'hb-strip', role: 'list', 'aria-label': m.stripLabel || 'Choices' });
    // Review 2026-11-27 (iPhone): a tile pressed or dragged keeps its own node through a redraw (beginCultivate
    // redraws the tray as the drag starts). Safari sends a finger's moves to the node it went down on; a
    // replaced node is out of the page, so they never reached the window's listeners and the drag was lost.
    const pressedKey = press ? tileKey(press.tile) : null;
    let kept = false;
    for (const group of m.groups || [{ tiles: m.tiles || [] }]) {
      if (group.heading) strip.append(el(doc, 'span', { class: 'hb-group', role: 'presentation', text: group.heading }));
      for (const t of group.tiles) {
        const reuse = !kept && pressedKey != null && tileKey(t) === pressedKey;
        const node = reuse ? press.node : tileNode(t);
        if (reuse) {
          kept = true;
          node.classList.toggle('on', Boolean(t.on));
          markOff(node, t.off ? t.reason || t.title || '' : '');
          if (t.off) node.setAttribute('data-off', t.offKind || 'off');
          else node.removeAttribute('data-off');
          if (t.on != null) node.setAttribute('aria-pressed', String(Boolean(t.on)));
        }
        node.setAttribute('role', 'listitem');
        strip.append(node);
      }
    }
    // Gone from the new tiles: it stays in the page, out of sight, until the finger or the button lets go.
    if (press && !kept) {
      press.node.hidden = true;
      strip.append(press.node);
    }
    if (m.empty) strip.append(el(doc, 'p', { class: 'hb-note hb-empty', text: m.empty }));
    const page = (dir) => {
      const step = Math.max(80, strip.clientWidth - 80);
      strip.scrollBy({ left: dir * step, behavior: doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    };
    const prev = el(doc, 'button', { type: 'button', class: 'hb-page hb-page-prev', 'aria-label': 'Scroll left', tabindex: '-1', text: '‹' });
    const next = el(doc, 'button', { type: 'button', class: 'hb-page hb-page-next', 'aria-label': 'Scroll right', tabindex: '-1', text: '›' });
    prev.addEventListener('click', () => page(-1));
    next.addEventListener('click', () => page(1));
    const syncPager = () => {
      prev.disabled = strip.scrollLeft <= 1;
      next.disabled = strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 1;
    };
    strip.addEventListener('scroll', syncPager, { passive: true });
    // A vertical wheel over the strip scrolls it sideways.
    strip.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      strip.scrollLeft += e.deltaY;
      e.preventDefault();
    }, { passive: false });
    const oldStrip = tray.querySelector('.hb-strip');
    const keepScroll = oldStrip && m.stripKey && oldStrip.dataset.key === m.stripKey ? oldStrip.scrollLeft : 0;
    strip.dataset.key = m.stripKey || '';
    panel.append(prev, strip, next);
    if (m.trayActions?.length) {
      panel.append(el(doc, 'div', { class: 'hb-tray-actions', role: 'group', 'aria-label': m.trayActionsLabel || false }, [
        m.trayActionsLabel ? el(doc, 'span', { class: 'hb-tray-actions-title', text: m.trayActionsLabel }) : null,
        el(doc, 'div', { class: 'hb-tray-actions-row' }, m.trayActions.map((b) => button(doc, b, 'hb-bt'))),
        m.trayActionsNote ? el(doc, 'span', { class: 'hb-note', text: m.trayActionsNote }) : null,
      ]));
    }
    parts.push(panel);
    if (m.filters?.length && !m.panelHidden) {
      parts.push(el(doc, 'div', { class: 'hb-filters', role: 'group', 'aria-label': m.filtersLabel || 'Show furniture' }, m.filters.map((f) => {
        const node = el(doc, 'button', {
          type: 'button',
          class: f.id === m.filter ? 'on' : false,
          'aria-pressed': String(f.id === m.filter),
          'data-home-filter': f.id,
          text: f.label,
        });
        node.addEventListener('click', () => m.onFilter?.(f.id));
        return node;
      })));
    }
    pushFoot(m, parts);
    if (grab) parts.unshift(grab);
    tray.replaceChildren(...parts);
    if (keepScroll) strip.scrollLeft = keepScroll;
    syncPager();
    // Keep the chosen tile in view.
    strip.querySelector('.hb-tile.on')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  /** The tray's footer: the note (what to do now) and its buttons (the Furniture Store). */
  function pushFoot(m, parts) {
    if (m.note || m.footActions?.length || m.bannerActions?.length) {
      parts.push(el(doc, 'div', { class: 'hb-foot' }, [
        // The note's words in its tooltip too: a phone shows it on one line.
        el(doc, 'p', { class: 'hb-note hb-tray-note', role: 'status', title: m.note || false, text: m.note || '' }),
        ...(m.footActions || []).map((b) => button(doc, b, 'hb-bt')),
        // The banner's buttons again, for a skin whose header has no room for them (Classic, narrow).
        ...(m.bannerActions || []).map((b) => button(doc, { ...b, attrs: { ...(b.attrs || {}), 'data-home-mirror': '1' } }, 'hb-bt hb-foot-mirror')),
      ]));
    }
  }

  /**
   * The Pack tab's panel: the paging arrows round a dock box the pack's row is laid over (syncDock),
   * the same size as the other tabs' strips. `m.dock`: { node: the pack's band, scroller: what the
   * arrows and the wheel scroll, owns: the row's id, which the tab panel takes into its accessibility
   * tree (the row stays elsewhere in the page) }.
   */
  function renderDock(m, panel, parts) {
    const { node, scroller = null, owns = '' } = m.dock;
    if (docked && docked.node !== node) undock();
    const box = el(doc, 'div', { class: 'hb-dock', 'aria-owns': owns || false });
    const prev = el(doc, 'button', { type: 'button', class: 'hb-page hb-page-prev', 'aria-label': 'Scroll left', tabindex: '-1', text: '‹' });
    const next = el(doc, 'button', { type: 'button', class: 'hb-page hb-page-next', 'aria-label': 'Scroll right', tabindex: '-1', text: '›' });
    const page = (dir) => {
      if (!scroller) return;
      const step = Math.max(80, scroller.clientWidth - 80);
      scroller.scrollBy?.({ left: dir * step, behavior: doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    };
    prev.addEventListener('click', () => page(-1));
    next.addEventListener('click', () => page(1));
    const syncPager = () => {
      const left = scroller?.scrollLeft || 0;
      const room = (scroller?.scrollWidth || 0) - (scroller?.clientWidth || 0);
      prev.disabled = left <= 1;
      next.disabled = left >= room - 1;
    };
    dockPager = syncPager;
    if (scroller && !dockScrollers.has(scroller)) {
      // Once per scroller: these call whichever arrows are drawn now.
      dockScrollers.add(scroller);
      scroller.addEventListener('scroll', () => { if (docked?.scroller === scroller) dockPager?.(); }, { passive: true });
      // A vertical wheel over the pack scrolls it sideways, as over the other tabs' tiles.
      scroller.addEventListener('wheel', (e) => {
        if (docked?.scroller !== scroller || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
        scroller.scrollLeft += e.deltaY;
        e.preventDefault();
      }, { passive: false });
    }
    panel.classList.add('hb-panel-dock');
    panel.append(prev, box, next);
    parts.push(panel);
    pushFoot(m, parts);
    if (grab) parts.unshift(grab);
    tray.replaceChildren(...parts);
    if (docked) resizeDock?.unobserve(docked.box);
    docked = { node, box, scroller };
    dockKey = '';
    resizeDock?.observe(box);
    for (const child of scroller?.children || []) resizeDock?.observe(child);
    syncDock();
    syncPager();
  }

  return {
    bar,
    banner,
    tray,
    pop,
    place,
    get model() {
      return model;
    },
    /**
     * Draw the banner and the tray for `m`, or hide everything when `m` is null. keepFold: a scene
     * rebuild under a builder that stays open (homes-feature onStreetClear) keeps the tray folded.
     */
    render(m, { keepFold = false } = {}) {
      model = m;
      // Keep focus where it was across a redraw (the same tile, tab or button by its data hook).
      const active = doc.activeElement;
      const hook = active && bar.contains(active) ? focusHook(active) : null;
      bar.hidden = !m;
      if (!m) {
        // TRAY GRAB: the next time the builder opens, the tray is open. Not across a scene rebuild
        // (Austin's iPhone, 2026-11-13: placing in Cultivate rebuilds the street, and the folded tray
        // popped open over what he had just placed).
        if (!keepFold) setCollapsed(false);
        undock();
        delete html.dataset.homeBuilder;
        delete html.dataset.homeTray;
        this.setPop(null);
        this.setPlace(null);
        syncTrayUp();
        return;
      }
      html.dataset.homeBuilder = m.mode;
      syncCentre();
      html.dataset.homeTray = m.tab || m.mode;
      bar.dataset.homeMode = m.mode;
      // TRAY GRAB: the handle's words for this mode (the fold itself is kept across redraws).
      setCollapsed(collapsed);
      bar.setAttribute('aria-labelledby', 'homes-title');
      bar.setAttribute('aria-describedby', 'homes-keys-help');
      renderBanner(m);
      syncBannerRoom();
      renderTray(m);
      syncTrayUp();
      if (hook) bar.querySelector(hook)?.focus({ preventScroll: true });
    },
    /**
     * The floating actions by a selected piece: { title, sub, actions: [button models],
     * extra: [nodes] } at client point { x, y } (the top centre of the piece), or null.
     */
    setPop(p, at = null) {
      if (!p) {
        pop.hidden = true;
        pop.replaceChildren();
        pop._key = '';
        return;
      }
      const key = p.key || '';
      if (pop._key !== key || pop.hidden) {
        const keep = pop.contains(doc.activeElement) ? focusHook(doc.activeElement) : null;
        pop.setAttribute('aria-label', p.title || 'Actions');
        pop.replaceChildren(
          el(doc, 'div', { class: 'hb-pop-head' }, [
            el(doc, 'strong', { text: p.title || '' }),
            p.sub ? el(doc, 'span', { class: 'hb-pop-sub', text: p.sub }) : null,
          ]),
          el(doc, 'div', { class: 'hb-actions' }, [...(p.actions || []).map((b) => (b?.nodeType ? b : button(doc, b, 'hb-bt'))), ...(p.extra || [])]),
        );
        pop._key = key;
        pop.hidden = false;
        if (keep) pop.querySelector(keep)?.focus({ preventScroll: true });
      }
      if (at) this.movePop(at);
    },
    /** Move the floating actions to a client point (top centre of the piece); flips under it near the top. */
    movePop(at) {
      if (pop.hidden || !at) return;
      const host = root.getBoundingClientRect();
      const w = pop.offsetWidth || 0;
      const h = pop.offsetHeight || 0;
      const topLimit = (banner.getBoundingClientRect().bottom || host.top) - host.top + 8;
      let x = Math.round(at.x - host.left - w / 2);
      x = Math.max(8, Math.min(host.width - w - 8, x));
      let y = Math.round(at.y - host.top - h - 12);
      let below = false;
      if (y < topLimit && at.bottom != null) {
        y = Math.round(at.bottom - host.top + 12);
        below = true;
      }
      const trayTop = (tray.getBoundingClientRect().top || host.bottom) - host.top;
      y = Math.max(topLimit, Math.min(trayTop - h - 8, y));
      const tx = `translate(${x}px, ${y}px)`;
      if (pop.style.transform !== tx) pop.style.transform = tx;
      pop.classList.toggle('is-below', below);
    },
    /**
     * The Place button under what you carry: { label, disabled, follow, onClick } at client
     * point { x, y }, or null. `follow` (the pointer carries it) lets clicks through to the room.
     */
    setPlace(p, at = null) {
      if (!p || !at) {
        place.hidden = true;
        place.onclick = null;
        return;
      }
      if (place.textContent !== p.label) place.textContent = p.label;
      // aria-disabled, not disabled: a bad spot keeps the button focused while you walk to a good one.
      place.setAttribute('aria-disabled', String(Boolean(p.disabled)));
      place.title = p.disabled ? p.badTitle || '' : '';
      place.classList.toggle('is-following', Boolean(p.follow));
      place.tabIndex = p.follow ? -1 : 0;
      place.onclick = p.onClick ? (e) => (place.getAttribute('aria-disabled') === 'true' ? p.onRefused?.(e) : p.onClick(e)) : null;
      place.hidden = false;
      const host = root.getBoundingClientRect();
      const w = place.offsetWidth || 0;
      const x = Math.round(Math.max(4, Math.min(host.width - w - 4, at.x - host.left - w / 2)));
      const trayTop = (tray.getBoundingClientRect().top || host.bottom) - host.top;
      const y = Math.round(Math.min(trayTop - (place.offsetHeight || 0) - 6, at.y - host.top + 10));
      const tx = `translate(${x}px, ${y}px)`;
      if (place.style.transform !== tx) place.style.transform = tx;
    },
    /** True when the client point is over the tray (a drop there puts a piece away). */
    trayHit,
    /** TRAY GRAB (a phone): whether the tray is folded to its bar, and fold or open it. */
    get collapsed() {
      return collapsed;
    },
    setCollapsed,
    /** The client rect the room shows in: under the banner, over the tray. */
    roomRect() {
      syncCentre();
      const host = root.getBoundingClientRect();
      const b = banner.getBoundingClientRect();
      const t = tray.getBoundingClientRect();
      return {
        left: host.left,
        right: host.right,
        top: bar.hidden || !b.height ? host.top : b.bottom,
        bottom: bar.hidden || !t.height ? host.bottom : t.top,
      };
    },
    /** Cancel a tile drag in progress (Escape). */
    cancelDrag() {
      if (press) endPress(null, true);
    },
    get dragging() {
      return Boolean(press?.dragging);
    },
  };
}

/** A selector that finds the same control after a redraw. */
function focusHook(node) {
  for (const a of ['data-furniture', 'data-swatch', 'data-cultivate', 'data-home-tab', 'data-home-filter', 'data-home-action', 'data-home-display-input', 'data-home-expand', 'data-home-unexpand', 'data-home-store', 'data-tower-expand']) {
    const v = node.getAttribute?.(a);
    if (v != null) {
      const style = a === 'data-furniture' ? node.getAttribute('data-furniture-style') : null;
      return `[${a}="${CSS.escape(v)}"]${style != null ? `[data-furniture-style="${CSS.escape(style)}"]` : ''}`;
    }
  }
  if (node.classList?.contains('hb-close')) return '.hb-close';
  if (node.classList?.contains('hb-grab')) return '.hb-grab';
  return null;
}
