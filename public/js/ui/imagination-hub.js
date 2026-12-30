/**
 * The modern skin's Imagination hub on X (phase 2, Warm paper; the HUD mock is the spec):
 * seven round tiles in an arc over the avatar, the world dimmed around it, and a pill with the
 * iMG there is to spend. It is the client's Imagination menu (ImgMenuView.as: the clouds for
 * Skills, Quests, Upgrades, Your Looks, Teleport, Home and Back to world, opened with X) drawn
 * the modern way.
 *
 * Back to world (GATESIGN; ImgMenuHome.as at home, ImgMenuBackToWorld.as in another player's
 * home): in a home it takes you back to the street you came from, its tip that street and its
 * hub ("Groddle Meadow, Groddle Forest") and its picture that street's own loading image (the
 * client masked location.mapInfo.image_full into the cloud). Out in the world it is dimmed and
 * does nothing, as the original's was. Home never repeats it: at home it opens the Home window.
 *
 * #853: out in the world Home takes you home at once (game.js teleportHome, the Home window's own
 * Teleport home: its rules and its messages), as Glitch's Go home cloud did (ImgMenuView.as
 * onHomeClick sent /home, no window between). Before you have a home street, and at home, it opens
 * the Home window; Shift+H opens the Home window from anywhere (actions.homeWindow), as does the
 * Menu's Home button. Ours (Austin 2026-12-02): with your house and an apartment, Home always opens
 * the Home window, its places picker, a key or a tap from either place (game.js homePlaceCount).
 *
 * Keys while it is open (ImgMenuView.as 498-524 listened for its own letters and the arrows):
 * S, Q, U, L, T, H and B open their tile; Shift+H the Home window; the arrows (and Tab) move between tiles; Enter or Space
 * opens the focused one; Esc and X close it. It has the keyboard while it is up, so no key
 * reaches the avatar or the game's own hotkeys.
 *
 * Each tile opens what the game opens today (game.js passes `actions`): Upgrades is what X
 * opened before the hub (the upgrade cards), the others what their own keys or buttons open.
 * The art is the game's own imagination card art (assets/imagination/cards).
 *
 * Everything here is the modern skin's; Classic has its own hub. style.css scopes the look to
 * <html data-ui="modern">. The pure helpers below are tested without a DOM
 * (tests/imagination-hub.test.js).
 */
import { focusBack } from './focus-return.js?v=da190597';
import { statAmount, statIconSvg } from '../stat-icons.js?v=bda12122';

const ART = 'assets/imagination/cards/';

/** The tiles in the arc, left to right (the mock's order). */
export const HUB_TILES = Object.freeze([
  Object.freeze({ id: 'skills', label: 'Skills', key: 'S', art: `${ART}art_brain.svg` }),
  Object.freeze({ id: 'quests', label: 'Quests', key: 'Q', art: `${ART}art_questbook.svg` }),
  Object.freeze({ id: 'upgrades', label: 'Upgrades', key: 'U', art: `${ART}art_keepable_reshuffle.svg` }),
  Object.freeze({ id: 'looks', label: 'Looks', key: 'L', art: `${ART}art_avatar_walking.svg` }),
  Object.freeze({ id: 'teleport', label: 'Teleport', key: 'T', art: `${ART}art_skill_teleportation.svg` }),
  Object.freeze({ id: 'home', label: 'Home', key: 'H', art: `${ART}art_map.svg` }),
  // ImgMenuBackToWorld.as (CLOUD7, B): its own cloud from imagination_clouds.swf on a card's blue,
  // until a street's picture shows.
  Object.freeze({ id: 'back', label: 'Back to Ur', key: 'B', art: 'assets/classic/cloud_back_to_world.svg', under: `${ART}bg_blue.svg` }),
]);

/**
 * PURE: a tile's state for where you are, from the game's answer (`tileState(id)`: { disabled,
 * tip, label, art } or null for the tile as it is). The tip is the button's title; `label` stands in for
 * the tile's word (Gentle Island while the tutorial leads there); `art` (a street's loading image)
 * replaces the tile's picture while it is set.
 */
export function hubTileState(tile, answer) {
  const a = answer && typeof answer === 'object' ? answer : {};
  const photo = typeof a.art === 'string' && Boolean(a.art);
  return {
    disabled: a.disabled === true,
    tip: typeof a.tip === 'string' ? a.tip : '',
    ...(typeof a.label === 'string' && a.label ? { label: a.label } : {}),
    art: photo ? a.art : tile.art,
    photo,
    // #749 on the card: a street strip leaves its sky out; `sky` is its own day sky (CSS gradient).
    ...(photo && typeof a.sky === 'string' && a.sky ? { sky: a.sky } : {}),
  };
}

/** PURE: a tile picture's CSS background-image (its art over its `under`, or a street picture over its day sky). */
export function hubTileBackground(tile, st = null) {
  if (st?.photo) return st.sky ? `url('${st.art}'), ${st.sky}` : `url('${st.art}')`;
  return tile.under ? `url('${tile.art}'), url('${tile.under}')` : `url('${tile.art}')`;
}

/** The mock's arc: radius 205 px, 1.3 times as wide as it is tall, tiles 92 px wide. */
export const HUB_RADIUS = 205;
export const HUB_RADIUS_MIN = 150;
export const HUB_WIDEN = 1.3;
const TILE_HALF_W = 46;
const TILE_HALF_H = 50;
const EDGE = 8;
/** #267: a window too narrow for the arc (an upright phone) draws compact tiles, 80 px wide (style.css .is-compact). */
export const HUB_TILE_HALF_W_COMPACT = 40;
/** A compact tile's half height: 54 px art, its label and padding (style.css .is-compact). */
const TILE_HALF_H_COMPACT = 44;
/** The flattest a flat arc gets (landscape audit #10). */
export const HUB_FLAT_R_MIN = 40;

const plain = (e) => Boolean(e) && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey;

/** The tile a plain letter opens, or null. */
export function hubTileForKey(e, tiles = HUB_TILES) {
  if (!plain(e) || typeof e.key !== 'string' || e.key.length !== 1) return null;
  const k = e.key.toUpperCase();
  return tiles.find((t) => t.key === k) || null;
}

/**
 * PURE (#853): what the Home tile does: 'teleport' out in the world with a home street, else 'window'.
 * Austin 2026-12-02: with two places (your house and an apartment, `places` 2) it is always the
 * window, its places picker, from anywhere; with one, out in the world, home at once as before.
 */
export function hubHomeAction({ owned = false, atHome = false, places = 1 } = {}) {
  return owned && !atHome && places < 2 ? 'teleport' : 'window';
}

/** PURE (#853): Shift+H inside the hub, the Home window (plain H goes home). */
export function hubHomeWindowKey(e) {
  if (!e || !e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return false;
  return String(e.key || '').toUpperCase() === 'H';
}

/** True for the keys that close the hub: Esc, and X (the key that opened it). */
export function isHubCloseKey(e) {
  if (!e) return false;
  if (e.key === 'Escape') return true;
  return plain(e) && (e.key === 'x' || e.key === 'X');
}

/** The focus step for an arrow or Tab key (-1, +1), or 0. */
export function hubStep(e) {
  if (!e) return 0;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') return -1;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') return 1;
  if (e.key === 'Tab') return e.shiftKey ? -1 : 1;
  return 0;
}

/**
 * Where everything sits, in #game-root px. `head` and `feet` are the avatar's on screen; `root`
 * is { w, h }; `top` is the HUD's floor at the top (the top bar), `bottom` the pack's top, and
 * `right` the Social drawer's width. The arc's centre sits halfway down the avatar (the mock:
 * head + 84 of a 165 px avatar), the radius shrinks on a short window, and the whole arc moves
 * in to stay on screen.
 * #267 (an upright phone): where the arc 1.3 times as wide as it is tall cannot fit across, it is
 * drawn compact: smaller tiles, and only as wide as the window allows (still `r` tall), so no tile
 * runs off the side.
 * Landscape audit #10 (a phone held sideways, 667 x 335): where the arc cannot fit up and down between
 * `top` and the pill, its top tiles ran over the top bar and the street's name. It is drawn flat:
 * compact tiles, only as tall as the room above the centre allows, wider instead, with the tiles evenly
 * spaced across (an even angle crowds a flat arc's ends).
 * Returns { cx, cy, r, rx, compact, flat, tiles: [{ x, y }], pill: { x, y } }.
 */
export function hubLayout({ head, feet, root, top = 56, bottom = null, right = 0, count = HUB_TILES.length } = {}) {
  const w = Math.max(0, Number(root?.w) || 0);
  const h = Math.max(0, Number(root?.h) || 0);
  const floor = Number.isFinite(bottom) ? Math.min(h, bottom) : h;
  let r = Math.round(Math.max(HUB_RADIUS_MIN, Math.min(HUB_RADIUS, (h - 120) / 3)));
  const room = (w - Math.max(0, right)) / 2 - EDGE;
  let compact = r * HUB_WIDEN + TILE_HALF_W > room;
  let tileHalf = compact ? HUB_TILE_HALF_W_COMPACT : TILE_HALF_W;
  let rx = compact ? Math.max(0, Math.min(r * HUB_WIDEN, room - tileHalf)) : r * HUB_WIDEN;
  const hx = Number.isFinite(head?.x) ? head.x : w / 2;
  const hy = Number.isFinite(head?.y) ? head.y : h / 2;
  const fy = Number.isFinite(feet?.y) ? feet.y : hy + 150;
  const centreX = (half) => {
    const minX = EDGE + half;
    const maxX = w - Math.max(0, right) - EDGE - half;
    return maxX >= minX ? Math.min(maxX, Math.max(minX, hx)) : (minX + maxX) / 2;
  };
  let cx = centreX(rx + tileHalf);
  let cy = (hy + fy) / 2;
  cy = Math.max(top + r + TILE_HALF_H, cy);
  const pillY = Math.min(floor - 44, Math.max(cy + 24, fy + 16));
  cy = Math.min(cy, pillY - 24);
  const flat = cy - r - TILE_HALF_H < top;
  if (flat) {
    compact = true;
    tileHalf = HUB_TILE_HALF_W_COMPACT;
    r = Math.round(Math.max(HUB_FLAT_R_MIN, Math.min(r, cy - top - TILE_HALF_H_COMPACT)));
    rx = Math.max(0, Math.min(room - tileHalf, Math.max(r * HUB_WIDEN, (count - 1) * (tileHalf + 2))));
    cx = centreX(rx + tileHalf);
  }
  const tiles = [];
  for (let i = 0; i < count; i++) {
    const even = count > 1 ? 1 - (2 * i) / (count - 1) : 0;
    const a = flat ? Math.acos(even) : count > 1 ? Math.PI - (i * Math.PI) / (count - 1) : Math.PI / 2;
    tiles.push({ x: Math.round(cx + (flat ? -even : Math.cos(a)) * rx), y: Math.round(cy - Math.sin(a) * r) });
  }
  return { cx: Math.round(cx), cy: Math.round(cy), r, rx: Math.round(rx), compact, flat, tiles, pill: { x: Math.round(cx), y: Math.round(pillY) } };
}

/** The pill's words for a balance of iMG. */
export function hubPillText(imagination) {
  return `${statAmount(Math.max(0, Number(imagination) || 0))} iMG to spend`;
}

function reducedMotion(win) {
  try {
    return Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

/**
 * HUBX (hubx1202, root R60/R15): what X and the Imagination button say when the menu can't open.
 * Glitch opened its menu (ImgMenuView.show) anywhere a player could stand: a street, a home, another
 * player's Tower, a quest instance or a race. It said no only while a street was loading
 * (moveModel.moving), while another window held the focus (tryAndTakeFocus) and in the tutorial's
 * rooms (locations/newxp_*.js hideUIOnLoad 'imagination' -> location.js 2592 no_imagination).
 * Being in a scene, an instance or a home is not a reason here: each tile keeps its own rules.
 */
export const HUB_REFUSAL_LINES = Object.freeze({
  tutorial: 'The Imagination menu opens after the tutorial.',
  moving: 'Wait until you arrive.',
  decorate: 'Finish decorating first.',
  cultivate: 'Finish cultivating first.',
  edit: 'Finish changing your home first.',
  dialogue: 'Finish the conversation first.',
  menu: 'Close the menu first.',
  action: "Finish what you're doing first.",
  panel: 'Close the open window first.',
});

/**
 * PURE: why the hub can't open now ({ id, line }), or null when it can. `line` is empty where the
 * reason is already on screen and holds the keys (the game not started, an award or new day screen).
 */
export function hubRefusal({ started = true, screen = false, tutorial = false, moving = false, edit = null, dialogue = false, menu = false, action = false, panel = false } = {}) {
  if (!started) return { id: 'start', line: '' };
  if (screen) return { id: 'screen', line: '' };
  if (tutorial) return { id: 'tutorial', line: HUB_REFUSAL_LINES.tutorial };
  if (moving) return { id: 'moving', line: HUB_REFUSAL_LINES.moving };
  if (edit) {
    const id = edit === 'decorate' || edit === 'cultivate' ? edit : 'edit';
    return { id, line: HUB_REFUSAL_LINES[id] };
  }
  if (dialogue) return { id: 'dialogue', line: HUB_REFUSAL_LINES.dialogue };
  if (menu) return { id: 'menu', line: HUB_REFUSAL_LINES.menu };
  if (action) return { id: 'action', line: HUB_REFUSAL_LINES.action };
  if (panel) return { id: 'panel', line: HUB_REFUSAL_LINES.panel };
  return null;
}

/**
 * Mounts the hub in `root` (#game-root). Options:
 * - actions: { skills, quests, upgrades, looks, teleport, home, back }: what each tile opens;
 *   homeWindow: what Shift+H opens (#853, the Home window).
 * - tileState(id): { disabled, tip, art } for a tile now (read on each open), or null.
 * - refusal(): why it can't open now ({ id, line }, hubRefusal), or null; a line goes to onRefused(line).
 * - canOpen(): an extra false-means-no check (default true).
 * - anchor(): { head: {x, y}, feet: {x, y} } in #game-root px, the avatar on screen.
 * - imagination(): the iMG to spend.
 * - setData(key, value): the canvas QA attributes (hubOpen, hubLast).
 * - onOpenChange(open): the top bar's button state.
 * Returns { open, close, toggle, isOpen, pick, el }.
 */
export function mountImaginationHub(doc, { root, actions = {}, tileState = () => null, refusal = () => null, onRefused = () => {}, canOpen = () => true, anchor = () => null, imagination = () => 0, setData = () => {}, onOpenChange = () => {} } = {}) {
  if (!doc || !root) return null;
  const win = doc.defaultView || globalThis.window;
  const el = doc.createElement('div');
  el.id = 'imagination-hub';
  el.className = 'imagination-hub';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'Imagination');
  el.innerHTML =
    '<div class="hub-scrim" data-hub-scrim></div>' +
    HUB_TILES.map((t, i) =>
      `<button type="button" class="hub-tile" data-hub-tile="${t.id}" style="--hub-i:${i}" aria-keyshortcuts="${t.key}">` +
      `<span class="hub-art" style="background-image:${hubTileBackground(t)}" aria-hidden="true"></span>` +
      `<span class="hub-label"><span class="kcap" aria-hidden="true">${t.key}</span><span data-hub-word>${t.label}</span></span></button>`).join('') +
    // #878: the balance wears the iMG pentagon (js/stat-icons.js), the top bar's; the cloud is the menu's button.
    `<div class="hub-pill" data-hub-pill><span class="stat-icon" data-stat-icon="imagination" aria-hidden="true">${statIconSvg('imagination')}</span>` +
    '<img src="assets/imagination/ui/imagination_button.webp" alt="" />' +
    '<span data-hub-img></span><span class="kcap" aria-hidden="true">Esc</span></div>';
  root.appendChild(el);
  const tiles = [...el.querySelectorAll('[data-hub-tile]')];
  const pillEl = el.querySelector('[data-hub-pill]');
  const imgEl = el.querySelector('[data-hub-img]');
  let opener = null;
  let last = '';

  function place() {
    const rr = root.getBoundingClientRect();
    const a = anchor() || {};
    let top = 56;
    const bar = doc.querySelector('.top-bar');
    if (bar) {
      const b = bar.getBoundingClientRect();
      if (b.height) top = b.bottom - rr.top + 8;
    }
    // Landscape audit #10: the street's name, when it drops under the bar (a narrow window), is a floor too.
    const plate = doc.getElementById('street-nameplate');
    if (plate && !plate.hidden) {
      const p = plate.getBoundingClientRect();
      if (p.height && p.bottom - rr.top + 8 > top) top = p.bottom - rr.top + 8;
    }
    const pack = doc.getElementById('pack-bar');
    const pr = pack && !pack.hidden ? pack.getBoundingClientRect() : null;
    const right = Number.parseFloat(win?.getComputedStyle?.(root).getPropertyValue('--inset-r')) || 0;
    const lay = hubLayout({ head: a.head, feet: a.feet, root: { w: rr.width, h: rr.height }, top, bottom: pr?.height ? pr.top - rr.top : null, right });
    el.classList.toggle('is-compact', lay.compact);
    el.style.setProperty('--hub-x', `${lay.cx}px`);
    el.style.setProperty('--hub-y', `${lay.cy}px`);
    lay.tiles.forEach((p, i) => {
      const t = tiles[i];
      t.style.left = `${p.x}px`;
      t.style.top = `${p.y}px`;
      // The tile flies out from the centre (the mock's --fx/--fy: 60% of the way back).
      t.style.setProperty('--hub-fx', `${Math.round((lay.cx - p.x) * 0.6)}px`);
      t.style.setProperty('--hub-fy', `${Math.round((lay.cy - p.y) * 0.6)}px`);
    });
    pillEl.style.left = `${lay.pill.x}px`;
    pillEl.style.top = `${lay.pill.y}px`;
    return lay;
  }

  function focusTile(i) {
    const n = tiles.length;
    tiles[((i % n) + n) % n].focus({ preventScroll: true });
  }

  function onKey(e) {
    if (el.hidden) return;
    const t = e.target;
    // A text field outside the hub (the online chat box) keeps its keys.
    if (t?.closest?.('input, textarea, select, [contenteditable="true"]') && !el.contains(t)) return;
    e.stopImmediatePropagation();
    if (e.type !== 'keydown') return;
    if (isHubCloseKey(e)) {
      e.preventDefault();
      if (!e.repeat) close();
      return;
    }
    if (hubHomeWindowKey(e)) {
      e.preventDefault();
      if (!e.repeat) pick('homeWindow');
      return;
    }
    const tile = hubTileForKey(e);
    if (tile) {
      e.preventDefault();
      if (!e.repeat) pick(tile.id);
      return;
    }
    const step = hubStep(e);
    if (step) {
      e.preventDefault();
      const i = tiles.indexOf(doc.activeElement);
      focusTile(i < 0 ? (step > 0 ? 0 : tiles.length - 1) : i + step);
      return;
    }
    if (plain(e) && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      if (e.repeat) return;
      const i = tiles.indexOf(doc.activeElement);
      if (i >= 0) pick(tiles[i].dataset.hubTile);
      return;
    }
    // Everything else stays away from the avatar and the hotkeys while the hub is up.
    if (e.key?.length === 1) e.preventDefault();
  }

  function publish() {
    setData('hubOpen', el.hidden ? 'no' : 'yes');
    setData('hubLast', last);
  }

  /** Each tile's state for where you are now (tileState): dimmed, its tip, its picture. */
  function refreshTiles() {
    for (const t of tiles) {
      const def = HUB_TILES.find((d) => d.id === t.dataset.hubTile);
      let answer = null;
      try { answer = tileState(def.id); } catch { answer = null; }
      const st = hubTileState(def, answer);
      if (st.disabled) t.setAttribute('aria-disabled', 'true');
      else t.removeAttribute('aria-disabled');
      if (st.tip) t.title = st.tip;
      else t.removeAttribute('title');
      const art = t.querySelector('.hub-art');
      art.style.backgroundImage = hubTileBackground(def, st);
      art.classList.toggle('is-photo', st.photo);
      t.dataset.hubTip = st.tip;
      const word = t.querySelector('[data-hub-word]');
      if (word && word.textContent !== (st.label || def.label)) word.textContent = st.label || def.label;
    }
    const back = tiles.find((t) => t.dataset.hubTile === 'back');
    setData('hubBack', back ? `${back.getAttribute('aria-disabled') === 'true' ? 'off' : 'on'}|${back.dataset.hubTip || ''}` : '');
  }

  function open() {
    if (!el.hidden) return true;
    // HUBX: never a silent no (root R60): the reason goes to a notice, and to hubRefused for QA.
    const no = refusal();
    setData('hubRefused', no?.id || '');
    if (no) {
      if (no.line) onRefused(no.line);
      return false;
    }
    if (!canOpen()) return false;
    opener = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null;
    imgEl.textContent = hubPillText(imagination());
    refreshTiles();
    el.classList.toggle('is-still', reducedMotion(win));
    el.hidden = false;
    place();
    win?.addEventListener?.('keydown', onKey, true);
    win?.addEventListener?.('keypress', onKey, true);
    focusTile(0);
    onOpenChange(true);
    publish();
    return true;
  }

  function close({ restoreFocus = true } = {}) {
    if (el.hidden) return false;
    el.hidden = true;
    win?.removeEventListener?.('keydown', onKey, true);
    win?.removeEventListener?.('keypress', onKey, true);
    const back = opener;
    opener = null;
    // Back to the opener after a keyboard open and close, to the world after a click (focus-return.js).
    if (restoreFocus && back?.isConnected) focusBack(back, { doc });
    else if (el.contains(doc.activeElement)) doc.activeElement.blur?.();
    onOpenChange(false);
    publish();
    return true;
  }

  /** Closes the hub and opens a tile's panel (what the game opens for it today). */
  function pick(id) {
    const action = actions[id];
    if (!action) return false;
    // A dimmed tile stays as it is (ImgMenuView onBackToWorldClick: CLICK_FAILURE, the menu stays).
    if (tiles.find((t) => t.dataset.hubTile === id)?.getAttribute('aria-disabled') === 'true') return false;
    last = id;
    close({ restoreFocus: false });
    action();
    return true;
  }

  for (const t of tiles) t.addEventListener('click', () => pick(t.dataset.hubTile));
  el.querySelector('[data-hub-scrim]').addEventListener('click', () => close());
  win?.addEventListener?.('resize', () => {
    if (!el.hidden) place();
  });
  publish();

  return {
    el,
    open,
    close: () => close(),
    toggle: () => (el.hidden ? open() : close()),
    isOpen: () => !el.hidden,
    pick,
    layout: () => (el.hidden ? null : place()),
  };
}
