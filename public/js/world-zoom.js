/**
 * ZOOM (Austin 2026-10-30): how close the world is drawn, a device preference.
 *
 * 0 is "Wide", the stage's own rule (js/location-view.js stageFor: about 1:1 up
 * to a 1680 x 720 view, magnified past that). 1 is
 * "Original", what new players get (Austin 2026-10-30): a view about 1000 px wide (the 2012 client's max_vp_w x max_vp_h,
 * 1000 x 600, LayoutModel.as 12-13) magnified to fill the window, as the old
 * remake magnified its 960 px view, so the world looks big and close. Values
 * between are continuous. stageFor never goes under its 960 x 408 floor, so
 * Original is as close as it gets.
 *
 * The level lives in localStorage['groddle.zoom'] on this device only (read and
 * written in try/catch: private windows), never in a save and never sent to the
 * realtime server: it changes only how this window draws the street.
 *
 * FARTHER THAN WIDE (I1401, Austin 2026-12-31, for crowds and group pictures): on a computer the level goes on under 0, to
 * ZOOM_FAR, where the view reaches VIEW_FAR_W x VIEW_FAR_H (js/location-view.js) and the street is drawn smaller. Wide is
 * where it was, and nobody starts under it. A home street, a phone and a street that cannot show more keep their own ends.
 *
 * Controls: the Menu's Settings group and the Sound popover (js/ui/topbar.js),
 * Preferences on `,` (js/classic/classic-prefs.js), and the keys `=` (or `+`)
 * closer, `-` wider and `0` back to Original (zoomKeyAction), the 2012 client's own
 * zoom keys (TSFrontController.as startListeningToZoomKeys 3181-3192 and
 * zoomKeyHandler 3209-3227: 0 resets, minus and equal step, held keys repeat; its
 * zoom went the other way, out from 1:1, behind the Zoomability card). Ctrl or
 * Cmd with +/- stays the browser's own page zoom. The Settings switch "Zoom keys" (zoomKeys below,
 * Austin 2026-11-29) turns the keys off.
 */

export const ZOOM_STORAGE_KEY = 'groddle.zoom';
export const ZOOM_EVENT = 'groddle:zoom';
export const ZOOM_WIDE = 0;
/** FARTHER THAN WIDE: the farthest level, five `-` presses past Wide. */
export const ZOOM_FAR = -0.5;
export const ZOOM_ORIGINAL = 1;
/** Where a player who never chose starts, and where `0` goes back to. */
export const ZOOM_DEFAULT = ZOOM_ORIGINAL;
/** One `=` or `-` press: ten presses from Wide to Original. */
export const ZOOM_KEY_STEP = 0.1;

/** PURE: a zoom level `min`..1 from anything (the default when unreadable), on a 1/100 grid. */
export function clampZoom(v, min = ZOOM_WIDE) {
  const n = Number(v);
  if (v === null || v === '' || !Number.isFinite(n)) return ZOOM_DEFAULT;
  return Math.round(Math.min(1, Math.max(min, n)) * 100) / 100;
}

/** PURE: the live label: "Farthest", "Farther", "Wide", "Original", or how far from Wide to Original, in percent. */
export function zoomLabel(z) {
  const v = clampZoom(z, ZOOM_FAR);
  if (v <= ZOOM_FAR) return 'Farthest';
  if (v < 0) return 'Farther';
  if (v === 0) return 'Wide';
  if (v >= 1) return 'Original';
  return `${Math.round(v * 100)}%`;
}

/** PURE: the words a screen reader hears for a level. */
export function zoomValueText(z) {
  const v = clampZoom(z, ZOOM_FAR);
  if (v <= ZOOM_FAR) return 'Farthest';
  if (v < 0) return 'Farther than Wide';
  if (v === 0) return 'Wide';
  if (v >= 1) return 'Original, the closest';
  return `${Math.round(v * 100)}% of the way from Wide to Original`;
}

/**
 * PURE: the zoom key a keydown is, or null: 'in' for `=` or `+`, 'out' for `-`,
 * 'reset' for `0`. Ctrl, Alt and Cmd combinations are the browser's.
 */
export function zoomKeyAction(e, { on = true } = {}) {
  // Zoom keys switch (Austin 2026-11-29): off, these keys are no zoom key at all.
  if (!on) return null;
  if (!e || e.metaKey || e.ctrlKey || e.altKey) return null;
  const k = String(e.key || '');
  if (k === '=' || k === '+') return 'in';
  if (k === '-') return 'out';
  if (k === '0') return 'reset';
  return null;
}

/**
 * The keys, in plain words, under every Zoom slider (the Menu, the Sound popover and
 * Preferences), so a player who never saw the Zoomability card learns them (player
 * report on v0.7.0: 0 went back to Original and there seemed no key back out).
 */
export const ZOOM_KEYS_HINT = 'Keys: - out, = in, 0 Original';

/**
 * ZOOM KEYS SWITCH (Austin 2026-11-29, a Live Help request; ours, inventions zoom-keys-switch): a
 * Settings switch "Zoom keys", on by default. Off, `=`, `+`, `-` and `0` leave the world's zoom (and
 * the open Map's) alone; the sliders still move it. Kept in localStorage['groddle.zoomKeys'] ('on' or
 * 'off') and copied into the character save (js/synced-prefs.js); the zoom level itself stays on the device. Controls: the Menu's Settings
 * group (js/ui/topbar.js, Modern) and Preferences on `,` (js/classic/classic-prefs.js, both skins).
 */
export const ZOOM_KEYS_STORAGE_KEY = 'groddle.zoomKeys';
export const ZOOM_KEYS_EVENT = 'groddle:zoom-keys';
export const ZOOM_KEYS_DEFAULT = true;
export const ZOOM_KEYS_LABEL = 'Zoom keys';
export const ZOOM_KEYS_SWITCH_HINT = 'The - = and 0 keys zoom the world. Off, only the slider does.';
/** The line under the sliders while the keys are off. */
export const ZOOM_KEYS_OFF_HINT = 'Zoom keys are off (Settings).';

/** PURE: the line under a Zoom slider for the switch. */
export function zoomKeysHint(on) {
  return on ? ZOOM_KEYS_HINT : ZOOM_KEYS_OFF_HINT;
}

/** PURE: the stored words as on (true) or off (false); anything else is the default. */
export function parseZoomKeys(v) {
  if (v === 'off' || v === false) return false;
  if (v === 'on' || v === true) return true;
  return ZOOM_KEYS_DEFAULT;
}

/** The switch for one window (tests pass a storage and no window). */
export function createZoomKeys({ win = globalThis, storage } = {}) {
  const store = storage !== undefined ? storage : (() => { try { return win?.localStorage; } catch { return null; } })();
  let on = ZOOM_KEYS_DEFAULT;
  try { on = parseZoomKeys(store?.getItem(ZOOM_KEYS_STORAGE_KEY) ?? null); } catch { on = ZOOM_KEYS_DEFAULT; }
  const listeners = new Set();
  return {
    get: () => on,
    set(v) {
      const next = Boolean(v);
      if (next === on) return on;
      on = next;
      try { store?.setItem(ZOOM_KEYS_STORAGE_KEY, on ? 'on' : 'off'); } catch { /* not remembered */ }
      for (const fn of [...listeners]) {
        try { fn(on); } catch (err) { console.error(err); }
      }
      try {
        if (typeof win?.CustomEvent === 'function') win.dispatchEvent(new win.CustomEvent(ZOOM_KEYS_EVENT, { detail: { on } }));
      } catch { /* no window events (tests) */ }
      return on;
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

/**
 * PURE: the brief notice a zoom key shows, or '' for none. Only `0` says anything:
 * it jumps all the way, so it says where it went and the way back out.
 */
export function zoomKeyToast(action, fixed = false) {
  if (fixed && action) return `Zoom: ${ZOOM_FIXED_NOTE.charAt(0).toLowerCase()}${ZOOM_FIXED_NOTE.slice(1)}`;
  return action === 'reset' ? 'Zoom: Original (press - to zoom out)' : '';
}

/**
 * FIXED (#149, 2026-11-08): on a street whose narrowest layer is about as wide as the Original
 * view (the Heights climbs: Clamber Crag's sky is 1000 px), the view never grows wider than that
 * layer (TSMainView.as 514, lm.max_vp_w = Math.min(lm.max_vp_w, layer.w); location-view.js
 * sceneViewWidthCap), so Wide and Original draw the same picture. The game marks such a street
 * fixed (Modern only: Classic's zoom also scales its frame), and then the keys leave the level
 * alone and say why, and the sliders show this note instead of the keys.
 */
export const ZOOM_FIXED_NOTE = 'This street looks the same at every zoom.';

/** PURE: the level after a zoom key, no farther than `min`. */
export function nextZoom(z, action, min = ZOOM_WIDE) {
  const v = clampZoom(z, min);
  if (action === 'in') return clampZoom(v + ZOOM_KEY_STEP, min);
  if (action === 'out') return clampZoom(v - ZOOM_KEY_STEP, min);
  if (action === 'reset') return ZOOM_DEFAULT;
  return v;
}

export function loadZoom(storage, key = ZOOM_STORAGE_KEY, fallback = ZOOM_DEFAULT, min = ZOOM_WIDE) {
  try {
    const raw = storage?.getItem(key) ?? null;
    return raw === null || raw === '' ? fallback : clampZoom(raw, min);
  } catch {
    return fallback;
  }
}

export function saveZoom(z, storage, key = ZOOM_STORAGE_KEY, min = ZOOM_WIDE) {
  try {
    const v = clampZoom(z, min);
    // Every choice is kept, Wide too: an empty slot reads as the default (Original).
    storage?.setItem(key, String(v));
  } catch {
    /* the level just won't be remembered */
  }
}

/**
 * PHONE ZOOM (Austin 2026-11-12 on his iPhone: "It's a bit hard to hit the street signs. Maybe
 * zooming feature would be all it needs?"): an upright phone (js/location-view.js phoneStage)
 * already fits the whole street's height to the screen, so Wide and Original draw the same there.
 * Its own level goes the other way, closer: 0 is that whole-street view (where a phone starts), 1
 * the closest: PHONE_CLOSEST_SHARE (js/location-view.js) of the way, geometrically, to a 408 px
 * tall view (VIEW_FLOOR_H, the smallest any room was tuned for), about 1.5 times as big on a
 * 1000 px street (the whole way, twice as big, drew the art soft; Austin 2026-11-13). Same model as the world zoom (0 to 1, continuous, geometric), its
 * own slot on the device, never in a save; a two-finger pinch on the street moves it
 * (js/touch-pinch.js), as does the Menu's Zoom slider on a phone.
 */
export const PHONE_ZOOM_STORAGE_KEY = 'groddle.zoom.phone';
export const PHONE_ZOOM_DEFAULT = 0;
/** The phone slider's ends and the line under it (no keys on a phone). */
export const PHONE_ZOOM_ENDS = Object.freeze(['Whole street', 'Closest']);
/**
 * Sideways (js/location-view.js landscapePhoneStage, a window at least as wide as tall), level 0 is a
 * 408 px tall view, not the whole street (land1's note, 2026-11-13): its end is the farthest view.
 */
export const LANDSCAPE_PHONE_ZOOM_ENDS = Object.freeze(['Farthest', 'Closest']);
export const PHONE_ZOOM_HINT = 'Pinch the street with two fingers to zoom.';

/** PURE: the phone slider's two ends, upright or sideways. */
export function phoneZoomEnds({ landscape = false } = {}) {
  return landscape ? LANDSCAPE_PHONE_ZOOM_ENDS : PHONE_ZOOM_ENDS;
}

/** PURE: whether a phone window is sideways, as js/location-view.js stageFor decides (upright only when taller than wide). */
export function phoneSideways(width, height) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  return w > 0 && h > 0 && !(h > w);
}

/** PURE: the phone level's live label. */
export function phoneZoomLabel(z, { landscape = false } = {}) {
  const v = clampZoom(z);
  const ends = phoneZoomEnds({ landscape });
  if (v <= 0) return ends[0];
  if (v >= 1) return ends[1];
  return `${Math.round(v * 100)}%`;
}

/** PURE: the words a screen reader hears for a phone level. */
export function phoneZoomValueText(z, { landscape = false } = {}) {
  const v = clampZoom(z);
  const far = landscape ? 'Farthest' : 'Whole street';
  if (v <= 0) return far;
  if (v >= 1) return 'Closest';
  return `${Math.round(v * 100)}% of the way from the ${far.toLowerCase()} to the closest`;
}

/**
 * HOUSE ZOOM (#1854, Austin's pick 2026-12-25: "Keep whole-house fit at Wide (default), let players
 * zoom in toward Original"): home streets keep a level of their own, on this device like the others.
 * The world's level starts at Original, which on a home street would now crop every house, so there
 * the picture starts where the whole house shows (js/location-view.js houseZoomStart) until the
 * player zooms on one; then every home street keeps that choice. Other streets keep theirs.
 */
export const HOUSE_ZOOM_STORAGE_KEY = 'groddle.zoom.house';

/**
 * The zoom for one window (the module's default binds globalThis; tests pass a fake).
 * set() stores the level, tells onZoomChange listeners (the stage, the sliders) and
 * sends `groddle:zoom` on the window.
 */
export function createWorldZoom({ win = globalThis, storage, key = ZOOM_STORAGE_KEY, houseKey = '', fallback = ZOOM_DEFAULT, far = ZOOM_WIDE } = {}) {
  const store = storage !== undefined ? storage : (() => { try { return win?.localStorage; } catch { return null; } })();
  // FARTHER THAN WIDE: `far` is how far out every street but the home streets may go; `farHere` whether this one shows more there.
  let level = loadZoom(store, key, fallback, far);
  let farHere = true;
  // HOUSE ZOOM: the player's own level for home streets (null: never zoomed on one), and where the
  // home street being shown starts (null: another street is shown).
  let house = houseKey ? loadZoom(store, houseKey, null) : null;
  let houseStart = null;
  let fixed = false;
  const listeners = new Set();
  const fixedListeners = new Set();
  const min = () => (houseStart === null && farHere ? far : ZOOM_WIDE);
  const now = () => (houseStart === null ? Math.max(min(), level) : house ?? houseStart);
  return {
    get: now,
    /** HOUSE ZOOM: how far in past its start a home street is zoomed (0 to 1 at Original); 0 on any other street. */
    housePast: () => (houseStart === null || houseStart >= 1 ? 0 : Math.max(0, (now() - houseStart) / (1 - houseStart))),
    /** The farthest level here: under Wide (0) where more of the street can show. */
    min,
    /** FARTHER THAN WIDE: whether this street in this window shows more under Wide (set by the game, as setFixed). */
    setFarHere(on) {
      const v = Boolean(on);
      if (v === farHere) return;
      farHere = v;
      for (const fn of [...fixedListeners]) {
        try { fn(fixed); } catch (err) { console.error(err); }
      }
    },
    /** HOUSE ZOOM: the level every other street has. */
    street: () => level,
    /**
     * HOUSE ZOOM: a home street is shown and starts at `start` (0..1), or null for any other street.
     * The sliders draw again (onFixedChange); the stage does not, since the game asks while measuring it.
     */
    setHouse(start) {
      const before = now();
      houseStart = houseKey && Number.isFinite(start) ? Math.min(1, Math.max(0, start)) : null;
      if (now() === before) return before;
      for (const fn of [...fixedListeners]) {
        try { fn(fixed); } catch (err) { console.error(err); }
      }
      return now();
    },
    /** FIXED: true while this street draws the same at every level (set by the game per street and window). */
    fixed: () => fixed,
    setFixed(f) {
      const v = Boolean(f);
      if (v === fixed) return fixed;
      fixed = v;
      for (const fn of [...fixedListeners]) {
        try { fn(v); } catch (err) { console.error(err); }
      }
      return fixed;
    },
    onFixedChange(fn) {
      fixedListeners.add(fn);
      return () => fixedListeners.delete(fn);
    },
    set(z) {
      const v = clampZoom(z, min());
      const before = now();
      if (v === before) return before;
      if (houseStart === null) level = v;
      else house = v;
      saveZoom(v, store, houseStart === null ? key : houseKey, min());
      for (const fn of [...listeners]) {
        try { fn(v, before); } catch (err) { console.error(err); }
      }
      try {
        if (typeof win?.CustomEvent === 'function') win.dispatchEvent(new win.CustomEvent(ZOOM_EVENT, { detail: { zoom: v, before } }));
      } catch { /* no window events (tests) */ }
      return v;
    },
    step(action) {
      // FIXED: a key changes nothing on this street, so the level (this device's choice for every street) stays.
      if (fixed) return now();
      return this.set(action === 'reset' ? fallback : nextZoom(now(), action, min()));
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

const zoom = createWorldZoom({ houseKey: HOUSE_ZOOM_STORAGE_KEY, far: ZOOM_FAR });
/** This window's zoom level, ZOOM_FAR to 0 (Wide) to 1 (Original). */
export const worldZoom = () => zoom.get();
export const setWorldZoom = (z) => zoom.set(z);
export const stepWorldZoom = (action) => zoom.step(action);
export const onZoomChange = (fn) => zoom.onChange(fn);
/** FARTHER THAN WIDE: the farthest level on this street, and the game's word on whether it shows more there. */
export const worldZoomMin = () => zoom.min();
export const setZoomFarHere = (on) => zoom.setFarHere(on);
export const zoomFixed = () => zoom.fixed();
export const setZoomFixed = (f) => zoom.setFixed(f);
export const onZoomFixedChange = (fn) => zoom.onFixedChange(fn);
/** HOUSE ZOOM (#1854): the level of every street but the home streets, and which kind is shown. */
export const streetZoom = () => zoom.street();
export const setHouseZoom = (start) => zoom.setHouse(start);
export const houseZoomPast = () => zoom.housePast();

const phone = createWorldZoom({ key: PHONE_ZOOM_STORAGE_KEY, fallback: PHONE_ZOOM_DEFAULT });
/** PHONE ZOOM: this phone's close-up level, 0 (the whole street) to 1 (the closest); the same API as the world zoom. */
export const phoneZoom = Object.freeze({
  phone: true,
  get: () => phone.get(),
  set: (z) => phone.set(z),
  onChange: (fn) => phone.onChange(fn),
  fixed: () => phone.fixed(),
  setFixed: (f) => phone.setFixed(f),
  onFixedChange: (fn) => phone.onFixedChange(fn),
});

const keysSwitch = createZoomKeys();
/** ZOOM KEYS SWITCH: whether = - and 0 zoom (true by default). */
export const zoomKeysOn = () => keysSwitch.get();
export const setZoomKeys = (on) => keysSwitch.set(on);
export const onZoomKeysChange = (fn) => keysSwitch.onChange(fn);
/** The shared switch ({ get, set, onChange }) the Menu takes. */
export const zoomKeys = keysSwitch;
