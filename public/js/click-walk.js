/**
 * I1179: with a mouse, a click on empty ground walks there and a double click jumps too, as in Glitch
 * (LocationInputHandler.as onLocationRendererClicked 250-266, _locDblClickHandler 405-409:
 * triggerJump, then startUserInitiatedPath). The walk is the one a phone's tap starts (js/user-path.js,
 * game.js touchTapStreet); this holds what a mouse adds: when a press may walk, the double click, the
 * small mark (ours: the released client drew none) and the switch in Settings and Preferences.
 *
 * The switch is on unless the player turns it off, and stays in this browser.
 */

export const CLICK_WALK_STORAGE_KEY = 'groddle.clickWalk';
export const CLICK_WALK_LABEL = 'Click to walk';
export const CLICK_WALK_HINT = 'Click the ground to walk there. Double click to jump too.';

/** PURE: a stored value as the setting; anything but off is on. */
export const parseClickWalk = (v) => v !== 'off' && v !== false;

function pageStorage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

/** The setting for one window (tests pass their own storage): { get, set, onChange }. */
export function createClickWalkSetting({ storage = pageStorage() } = {}) {
  let on = true;
  try { on = parseClickWalk(storage?.getItem(CLICK_WALK_STORAGE_KEY) ?? null); } catch { /* blocked storage: on */ }
  const listeners = new Set();
  return {
    get: () => on,
    set(v) {
      const next = Boolean(v);
      if (next === on) return on;
      on = next;
      try { storage?.setItem(CLICK_WALK_STORAGE_KEY, on ? 'on' : 'off'); } catch { /* blocked storage: this visit only */ }
      for (const fn of [...listeners]) {
        try { fn(on); } catch (err) { console.error(err); }
      }
      return on;
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
export const clickWalk = createClickWalkSetting();

/** What a press outside it may close: a menu, a list, a window, a card. */
const OPEN_THINGS = [
  '[role="menu"]', '[role="listbox"]', '[role="dialog"]', '[role="alertdialog"]', '[aria-modal="true"]', 'dialog[open]',
  '.glitch-modal', '[id$="-panel"]', '[id$="-popover"]', '[aria-haspopup][aria-expanded="true"]',
].join(', ');

/** Parts of the screen that are always there and answer to those names, or sit beside the street like one. */
const ALWAYS_THERE = '#local-chat-dock, #social-drawer, .street-minimap';

function onScreen(node) {
  if (typeof node.checkVisibility === 'function') return node.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  return !node.hidden && !node.closest?.('[hidden]');
}

/** Whether something is open that this press would close, or that has the player's attention. */
export function somethingOpen(doc = globalThis.document) {
  for (const node of doc?.querySelectorAll?.(OPEN_THINGS) || []) {
    if (!node.closest?.(ALWAYS_THERE) && onScreen(node)) return true;
  }
  return false;
}

/** PURE: whether the keys are in a text field (a press on the street only takes them back). */
export function typingInField(active) {
  if (!active?.matches) return false;
  return active.matches('textarea, select, [contenteditable=""], [contenteditable="true"], input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"])');
}

export const DOUBLE_CLICK_MS = 400;
export const DOUBLE_CLICK_PX = 24;

/**
 * PURE (but for its own memory): the second of two presses close together in time and place, each of
 * which walked. press({ at, x, y }) is true for the second; forget() after a press that did not walk.
 */
export function createDoubleClick({ ms = DOUBLE_CLICK_MS, px = DOUBLE_CLICK_PX } = {}) {
  let last = null;
  return {
    press(p) {
      const twice = Boolean(last) && p.at - last.at <= ms && Math.hypot(p.x - last.x, p.y - last.y) <= px;
      last = twice ? null : p;
      return twice;
    },
    forget() { last = null; },
  };
}

export const MARK_FADE_MS = 260;

/** PURE: how the mark looks `age` ms after the click and `over` ms after its walk ended (null: still going). */
export function markPose({ age, over = null, still = false }) {
  const alpha = over == null ? 1 : still ? 0 : Math.max(0, 1 - over / MARK_FADE_MS);
  // It lands a little wide and settles; with less motion asked for it is simply there.
  const scale = still ? 1 : 1 + 0.35 * Math.max(0, 1 - age / 160);
  return { alpha, scale, done: alpha <= 0 };
}

/**
 * The mark: a small flat ring on the ground, in the street's own layer and under everything that stands there.
 * show(x, y, going) draws it until going() is false, then it fades. `place(node)` puts it on the street.
 */
export function createWalkMark({ PIXI, ticker, place, still = () => false, now = () => performance.now() }) {
  let node = null;
  let bornAt = 0;
  let overAt = 0;
  let going = null;
  const clear = () => {
    ticker.remove(tick);
    if (node && !node.destroyed) node.destroy();
    node = null;
    going = null;
  };
  function tick() {
    if (!node || node.destroyed) { clear(); return; }
    const t = now();
    if (!overAt && !going()) overAt = t;
    const pose = markPose({ age: t - bornAt, over: overAt ? t - overAt : null, still: still() });
    if (pose.done) { clear(); return; }
    node.alpha = pose.alpha;
    node.scale.set(pose.scale);
  }
  return {
    show(x, y, isGoing) {
      clear();
      node = new PIXI.Graphics();
      // A dark edge under a light line, so it reads on grass, snow and cave floors alike.
      for (const [rx, ry] of [[18, 7.5], [8.5, 3.4]]) {
        node.ellipse(0, 0, rx, ry).stroke({ width: 4, color: 0x2b2116, alpha: 0.75 });
        node.ellipse(0, 0, rx, ry).stroke({ width: 2, color: 0xffe27a });
      }
      node.eventMode = 'none';
      node.position.set(x, y);
      going = isGoing;
      bornAt = now();
      overAt = 0;
      place(node);
      ticker.add(tick);
      tick();
    },
    clear,
    shown: () => (node && !node.destroyed ? { x: node.x, y: node.y, alpha: node.alpha } : null),
  };
}
