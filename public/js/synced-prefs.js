/**
 * Settings that follow the character (Austin 2026-12-19): the interface and display switches in
 * Settings / Preferences, Decorate's grid and guides, and the sorts and filters of the Quests, Buddies,
 * Achievements, Projects and Make windows. Each module still keeps its choice in localStorage under its own key and
 * reads it as it always has; this module copies those keys into the character save and back.
 *
 * - Saving: syncedPrefsFeature.save() reads every key into the save slice 'synced-prefs'
 *   (playerState.systems.features), a key the player never set as null. Its tick notices a change
 *   (a click in Settings writes localStorage, not the save) and asks for a save.
 * - Loading online: js/online-boot.js calls applyBootPrefs() with the loaded save before game.js is
 *   added, so every module reads the character's choices as it loads (several read theirs once, at
 *   import: the interface skin, the Make filters, Decorate's grid).
 * - Loading solo (or a solo backup): restore() writes the slice back too; the save and these keys
 *   share one browser there, so it only matters after a backup from another device, from the next load.
 * - A save from before this has no slice: nothing is written, and the first save takes this device's
 *   choices.
 *
 * Device settings stay on the device and are not here: sound, zoom level, window size, the graphics
 * modes, the phone's thumb stick and the Social drawer's open or folded state.
 *
 * This module must stay light: online-boot.js imports it before the game, and it must not import
 * js/save-store.js (see online-boot.js).
 */

export const SYNCED_PREFS_FEATURE_ID = 'synced-prefs';

/** The localStorage keys that follow the character. Each owner module parses its own value. */
export const SYNCED_PREF_KEYS = Object.freeze([
  'groddle.ui', // Interface: Modern or Classic (js/classic/ui-mode.js); not groddle.ui.size
  'groddle.nightTint', // js/night-tint.js
  'groddle.skyOrb', // js/sky-orb-setting.js
  'groddle.needBubbles', // js/need-bubbles.js
  'groddle.streetMap', // js/ui/street-minimap.js
  'groddle.zoomKeys', // js/world-zoom.js (the switch, not the zoom level)
  'groddle.clickWalk', // js/click-walk.js
  'groddle.focusFollowsMouse', // js/ui/social-drawer.js
  'groddle.arrange', // Decorate's and Cultivate's grid and guides (js/home-arrange.js)
  'groddle.questSort', // js/ui/quest-sheet.js
  'groddle.buddySort', // js/buddies.js
  'groddle.badgeSort', // js/badge-sort.js
  'groddle.noticeTime', // js/notice-time.js
  'groddle.raceCalls', // js/race-calls.js
  'groddle.projects.filter', // js/ui/projects-sheet.js
  'groddle.projects.sort',
  'groddle.makeCanMakeNow', // js/make-filter-pref.js
  'groddle.makeShowUnknown',
]);

const KEY_SET = new Set(SYNCED_PREF_KEYS);
/** Longest value kept (groddle.arrange is a small JSON object; the rest are words). */
export const SYNCED_PREF_MAX_LEN = 400;
/** How often the tick looks for a changed setting. */
export const SYNCED_PREFS_CHECK_MS = 3000;

function pageStorage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

/** { key: value | null } for every synced key on this device. */
export function readSyncedPrefs(storage = pageStorage()) {
  const keys = {};
  for (const key of SYNCED_PREF_KEYS) {
    let v = null;
    try { v = storage?.getItem?.(key) ?? null; } catch { v = null; }
    keys[key] = typeof v === 'string' && v.length <= SYNCED_PREF_MAX_LEN ? v : null;
  }
  return keys;
}

/** A slice's keys, cleaned: known keys only, each a short string or null. Null when there is nothing usable. */
export function cleanSyncedPrefs(slice) {
  const src = slice?.keys;
  if (!src || typeof src !== 'object' || Array.isArray(src)) return null;
  const out = {};
  let any = false;
  for (const [key, v] of Object.entries(src)) {
    if (!KEY_SET.has(key)) continue;
    if (v === null) out[key] = null;
    else if (typeof v === 'string' && v.length <= SYNCED_PREF_MAX_LEN) out[key] = v;
    else continue;
    any = true;
  }
  return any ? out : null;
}

/**
 * Write a slice's choices to this device: a string is set, a null removed (the character never chose,
 * so the module's default holds). Keys the slice doesn't name are left alone. Returns how many changed.
 */
export function applySyncedPrefs(slice, storage = pageStorage()) {
  const keys = cleanSyncedPrefs(slice);
  if (!keys || !storage) return 0;
  let changed = 0;
  for (const [key, v] of Object.entries(keys)) {
    try {
      const was = storage.getItem(key);
      if (v === null) {
        if (was !== null) { storage.removeItem(key); changed += 1; }
      } else if (was !== v) {
        storage.setItem(key, v);
        changed += 1;
      }
    } catch { /* this device refuses storage: the defaults hold */ }
  }
  return changed;
}

/**
 * Online, before game.js loads: the synced settings from the loaded save (its playerState entry, a raw
 * JSON string; js/online-boot.js passes its boot data, whose entries are the save's), written to this device.
 * Never throws; returns how many changed.
 */
export function applyBootPrefs(save, storage = pageStorage()) {
  try {
    const raw = save?.entries?.playerState;
    if (typeof raw !== 'string' || !raw.includes(`"${SYNCED_PREFS_FEATURE_ID}"`)) return 0;
    const slice = JSON.parse(raw)?.systems?.features?.[SYNCED_PREFS_FEATURE_ID];
    return applySyncedPrefs(slice, storage);
  } catch {
    return 0;
  }
}

let lastSeen = null;
let lastCheck = 0;

export const syncedPrefsFeature = {
  id: SYNCED_PREFS_FEATURE_ID,

  save() {
    const keys = readSyncedPrefs();
    lastSeen = JSON.stringify(keys);
    return { keys };
  },

  restore(slice) {
    applySyncedPrefs(slice);
    lastSeen = JSON.stringify(readSyncedPrefs());
  },

  onTick(_ms, now, engine) {
    const t = Number(now) || Date.now();
    if (t - lastCheck < SYNCED_PREFS_CHECK_MS) return;
    lastCheck = t;
    const seen = JSON.stringify(readSyncedPrefs());
    if (lastSeen === null) { lastSeen = seen; return; }
    if (seen !== lastSeen) {
      lastSeen = seen;
      engine?.save?.();
    }
  },

  _reset() {
    lastSeen = null;
    lastCheck = 0;
  },
};
