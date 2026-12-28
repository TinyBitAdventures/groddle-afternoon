/**
 * G663 LITE MODE (#767, an iPhone killed leaving Eastern Approach Subway Station): iOS kills a
 * Safari tab near 1.5 to 2 GB, and a phone tab carried everything a computer keeps for speed: every
 * sheet the game might draw, decoded at boot, and the street it left behind for 30 s after a trip.
 * In lite mode (phones, and tablets since 2026-12-24, js/device-rules.js; game.js LITE_MEMORY) the game
 * keeps only what the street in front of it draws:
 * - sheets few streets draw (a quest's cast, the Spinning Wheel) load on their first draw
 *   (lazySheet; js/textures.js lazy sources, installLazyWake); the features' sheet loaders do the
 *   same for theirs (js/sprite-sheets.js setLazySheets);
 * - a street trip lets go of the street left behind before the next one loads: its art leaves the
 *   GPU and the decoded images go with it (game.js freeLeftStreet, js/textures.js releaseIdleImages).
 * A computer keeps the old behaviour (nothing pops in when first drawn, a street walked back to
 * draws from memory). The 2012 client ran in Flash on a computer, with no such limit.
 */
import { deviceKind } from './device-rules.js?v=825712a6';

/**
 * LITE GRAPHICS (2026-12-06, Austin's call on #1000): the same lite mode as a setting on any device, for a computer
 * short of memory or with a weak graphics card. One switch, Off / On / Auto (Auto: on for a phone or a
 * tablet, off for a computer), in Modern's Settings (Display) and Classic's Preferences. It changes what the game keeps in
 * memory, never what happens in it. Kept in localStorage['groddle.liteGraphics'] on this device only ('auto', 'on'
 * or 'off', read and written in try/catch: private windows), never in a save and never sent to the server.
 * A change applies at once: sheets loaded from then on, and every street trip after it. On a tablet Off
 * also draws the street at the screen's own density, from the next load (js/render-density.js resolutionCap).
 */
export const LITE_GRAPHICS_STORAGE_KEY = 'groddle.liteGraphics';
export const LITE_GRAPHICS_EVENT = 'groddle:lite-graphics';
export const LITE_GRAPHICS_DEFAULT = 'auto';
export const LITE_GRAPHICS_LABEL = 'Lite graphics';
/** The choices, in the order the controls show them. */
export const LITE_GRAPHICS_CHOICES = Object.freeze([
  Object.freeze({ value: 'off', label: 'Off' }),
  Object.freeze({ value: 'on', label: 'On' }),
  Object.freeze({ value: 'auto', label: 'Auto' }),
]);
/**
 * PURE: what it does, in plain words, for a device: `long` for Classic's Preferences, `short` for Modern's
 * Settings line (one short hint per control, #822). Only a tablet's Off changes how sharp the street is.
 */
export function liteGraphicsHints(kind = 'computer') {
  const tablet = kind === 'tablet';
  return {
    long: `Uses less memory: rare pictures load when first needed and the street you leave is let go. Play is the same. Auto: on for phones and tablets.${tablet ? ' On a tablet, Off also draws the street sharper once you reload.' : ''}`,
    short: tablet ? 'Less memory. Auto is on. Off is sharper once you reload.' : 'Less memory, same play. Auto: on for phones and tablets.',
  };
}
const HINTS = liteGraphicsHints(deviceKind());
export const LITE_GRAPHICS_HINT = HINTS.long;
export const LITE_GRAPHICS_SHORT_HINT = HINTS.short;

/** PURE: the stored words as 'auto', 'on' or 'off'; anything else is the default. */
export function parseLiteGraphics(v) {
  return v === 'on' || v === 'off' || v === 'auto' ? v : LITE_GRAPHICS_DEFAULT;
}

/**
 * PURE: lite mode is on for a phone or a tablet unless `?lite=0`, and anywhere with `?lite=1` (QA); `phone`
 * is whether the device keeps a phone's memory (js/device-rules.js `lite`); `safe` (#1000
 * safe graphics mode) also keeps lite mode on; otherwise the setting (`pref`) turns it on or off on
 * any device, and 'auto' leaves it to the phone gate.
 */
export function liteMemory({ phone = false, param = null, pref = LITE_GRAPHICS_DEFAULT, safe = false } = {}) {
  if (param === '1') return true;
  if (param === '0') return false;
  if (safe) return true;
  const choice = parseLiteGraphics(pref);
  if (choice === 'on') return true;
  if (choice === 'off') return false;
  return Boolean(phone);
}

export function loadLiteGraphics(storage) {
  try {
    return parseLiteGraphics(storage?.getItem(LITE_GRAPHICS_STORAGE_KEY) ?? null);
  } catch {
    return LITE_GRAPHICS_DEFAULT;
  }
}

export function saveLiteGraphics(choice, storage) {
  try {
    storage?.setItem(LITE_GRAPHICS_STORAGE_KEY, parseLiteGraphics(choice));
  } catch {
    /* the choice just won't be remembered */
  }
}

/**
 * The setting for one window (the module's default binds globalThis; tests pass a fake). set() stores it, tells
 * onChange listeners and sends `groddle:lite-graphics`.
 */
export function createLiteGraphics({ win = globalThis, storage } = {}) {
  const store = storage !== undefined ? storage : (() => { try { return win?.localStorage; } catch { return null; } })();
  let choice = loadLiteGraphics(store);
  const listeners = new Set();
  return {
    get: () => choice,
    set(v) {
      const next = parseLiteGraphics(v);
      if (next === choice) return choice;
      choice = next;
      saveLiteGraphics(choice, store);
      for (const fn of [...listeners]) {
        try { fn(choice); } catch (err) { console.error(err); }
      }
      try {
        if (typeof win?.CustomEvent === 'function') win.dispatchEvent(new win.CustomEvent(LITE_GRAPHICS_EVENT, { detail: { choice } }));
      } catch { /* no window events (tests) */ }
      return choice;
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

const lite = createLiteGraphics();
/** This device's choice: 'auto', 'on' or 'off'. */
export const liteGraphicsChoice = () => lite.get();
export const setLiteGraphics = (choice) => lite.set(choice);
export const onLiteGraphicsChange = (fn) => lite.onChange(fn);
/** The shared setting object ({ get, set, onChange }) the Settings window takes. */
export const liteGraphics = lite;

/**
 * PURE: a game.js sheet few streets draw, loaded on its first draw in lite mode: a quest's cast
 * (the Bureaucrats, the Phantom, Mr. Block's letters, the dust bunny, Ilmenskie Jones) and the
 * Spinning Wheel's appear, spin and end sheets. Every street's critters, trees, rocks and tools stay
 * loaded ahead, so nothing common pops in.
 */
export function lazySheet(url) {
  return /(^|\/)assets\/sprites\/(spinning-wheel|quests)\//.test(String(url || ''));
}

/**
 * #1045 (R59e): how many streets' art a trip keeps decoded: the street in front and, on a computer,
 * the one walked through before it (a walk back there draws from memory). Lite mode keeps only the street
 * in front. Before, a computer kept every street's decoded art until it had been off the GPU for 30 s,
 * so a run through six streets in half a minute held all six: Firefox's page grew from 1.7 to about
 * 4 GB. Art older than these streets leaves the image cache on the trip (js/textures.js
 * releaseIdleImages askedBefore); whatever still draws it keeps it.
 */
export const STREETS_KEPT = Object.freeze({ lite: 1, computer: 2 });

/**
 * Default frame-rate caps for Pixi's ticker: 60 fps on desktop, 30 fps in Lite graphics mode
 * (phones and tablets on Auto, or Lite On). Glitch's art is 30 fps and physics is dt-integrated, so
 * 30 fps halves GPU/CPU work on older iPads and avoids thermal throttling and erratic 19-42 fps swings.
 */
export const DEFAULT_MAX_FPS = 60;
export const LITE_MAX_FPS = 30;

/** PURE: ticker maxFPS for the current lite mode and optional `?maxfps=` QA override (`0` uncaps). */
export function targetFpsFor({ lite = false, qaRaw = null } = {}) {
  if (qaRaw === '0') return 0;
  const qa = qaRaw === null || qaRaw === undefined || qaRaw === '' ? NaN : Number(qaRaw);
  if (Number.isFinite(qa) && qa > 0) return qa;
  return lite ? LITE_MAX_FPS : DEFAULT_MAX_FPS;
}

/** PURE: the oldest street generation kept when generation `gen` is built (askedBefore). */
export function keptFromGeneration(gen, kept = STREETS_KEPT.computer) {
  const n = Math.max(1, Math.floor(Number(kept) || 1));
  return Math.max(0, Math.floor(Number(gen) || 0) - (n - 1));
}
