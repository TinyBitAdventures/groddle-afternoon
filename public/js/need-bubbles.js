/**
 * NEED BUBBLES NEARBY (#963, Austin's pick 2026-12-04, "setting"): whether a computer shows the
 * need bubbles (Feed, Pet, Water, Massage, Milk...) over the nearest animal or tree of each kind
 * without pointing at it, a device preference like the night tint (js/night-tint.js).
 *
 * The 2012 client showed a thing's bubble only under the mouse; the 2011 client showed the nearest
 * of each kind on screen by itself (the rule kept commented out in glitch-client
 * LocationRenderer.as 1201-1227, limitRenderingOfPcsAndStacks). Phones already use the 2011 rule
 * (js/features/tend-bubbles-feature.js, a phone has no mouse-over); this lets a computer have it too.
 * Off is the default and keeps the 2012 look.
 *
 * The choice lives in localStorage['groddle.needBubbles'] on this device only ('on' or 'off', read
 * and written in try/catch: private windows), never in a save and never sent to the realtime server.
 *
 * Controls: Settings' Display tab in Modern (js/ui/settings-window.js) and Preferences on `,` in
 * Classic (js/classic/classic-prefs.js).
 */

export const NEED_BUBBLES_STORAGE_KEY = 'groddle.needBubbles';
export const NEED_BUBBLES_EVENT = 'groddle:need-bubbles';
export const NEED_BUBBLES_DEFAULT = false;
export const NEED_BUBBLES_LABEL = 'Need bubbles nearby';
export const NEED_BUBBLES_HINT = 'Show what the nearest animals and trees need without pointing at them, as in 2011.';

/** PURE: the stored words as on (true) or off (false); anything else is the default. */
export function parseNeedBubbles(v) {
  if (v === 'on' || v === true || v === '1' || v === 'true') return true;
  if (v === 'off' || v === false || v === '0' || v === 'false') return false;
  return NEED_BUBBLES_DEFAULT;
}

export function loadNeedBubbles(storage) {
  try {
    return parseNeedBubbles(storage?.getItem(NEED_BUBBLES_STORAGE_KEY) ?? null);
  } catch {
    return NEED_BUBBLES_DEFAULT;
  }
}

export function saveNeedBubbles(on, storage) {
  try {
    storage?.setItem(NEED_BUBBLES_STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    /* the choice just won't be remembered */
  }
}

/**
 * The setting for one window (the module's default binds globalThis; tests pass a fake). set()
 * stores it, tells onChange listeners and sends `groddle:need-bubbles`.
 */
export function createNeedBubbles({ win = globalThis, storage } = {}) {
  const store = storage !== undefined ? storage : (() => { try { return win?.localStorage; } catch { return null; } })();
  let on = loadNeedBubbles(store);
  const listeners = new Set();
  return {
    get: () => on,
    set(v) {
      const next = Boolean(v);
      if (next === on) return on;
      on = next;
      saveNeedBubbles(on, store);
      for (const fn of [...listeners]) {
        try { fn(on); } catch (err) { console.error(err); }
      }
      try {
        if (typeof win?.CustomEvent === 'function') win.dispatchEvent(new win.CustomEvent(NEED_BUBBLES_EVENT, { detail: { on } }));
      } catch { /* no window events (tests) */ }
      return on;
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

const setting = createNeedBubbles();
/** This window's choice: true shows the nearest of each kind's bubble without pointing. */
export const needBubblesOn = () => setting.get();
export const setNeedBubbles = (on) => setting.set(on);
export const onNeedBubblesChange = (fn) => setting.onChange(fn);
/** The shared setting object ({ get, set, onChange }). */
export const needBubbles = setting;
