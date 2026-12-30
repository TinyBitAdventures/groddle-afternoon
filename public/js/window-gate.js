/**
 * #925 (root R39: a hidden button with a live key): one gate for a window's key and its button.
 * A place that keeps a window from the player (the tutorial, until it shows that window) answers
 * one question, "is this window locked?" (game.js windowLocked, the feature query 'windowLocked'),
 * and the key, the button and the Menu row all ask it. Glitch did the same from the other side:
 * a key's handler returned while its piece of the screen was hidden (TSMainView.as mKeyHandler
 * 733-741 with the minimap off; the location's hideUIOnLoad parts, location.js 2534-2660).
 *
 * PURE: which window a key or a button opens. Ids are the remake's window names; null for a key or
 * a control that opens no window (moving, Enter, the emotes, zoom).
 */

/** A button or Menu row's id -> the window it opens. */
export const WINDOW_BUTTONS = Object.freeze({
  'quest-btn': 'quests',
  'menu-quest-btn': 'quests',
  'quest-pins-btn': 'quests',
  'make-btn': 'make',
  'menu-make-btn': 'make',
  'map-btn': 'map',
  'menu-map-btn': 'map',
  'imagination-btn': 'imagination',
  'menu-imagination-btn': 'imagination',
  'img-btn': 'upgrades',
  'mail-btn': 'mail',
  'menu-mail-btn': 'mail',
  'study-chip': 'skills',
  'skills-btn': 'skills',
  'menu-study-btn': 'skills',
  'menu-update-btn': 'skills',
  'menu-featured-btn': 'projects',
  'projects-btn': 'projects',
  'feat-btn': 'feat',
  'calendar-btn': 'calendar',
  'encyclopedia-btn': 'encyclopedia',
  'stuck-btn': 'stuck',
  'player-card-btn': 'player',
  'achieve-btn': 'badges',
  'buffs-btn': 'buffs',
  'avatar-btn': 'look',
  'home-btn': 'home',
  'snaps-btn': 'snaps',
  'quoin-focus-btn': 'quoin-focus',
  'buddies-btn': 'buddies',
  'groups-btn': 'groups',
  'auctions-btn': 'auctions',
  'trade-request-btn': 'trade',
  'keys-btn': 'keyring',
  'menu-camera-btn': 'camera',
  'menu-sound-btn': 'sound',
  'sound-btn': 'sound',
  'mute-btn': 'sound',
  'bug-btn': 'report',
  'more-btn': 'menu',
  'settings-btn': 'settings',
  'interface-btn': 'settings',
  'whats-new-btn': 'whats-new',
  'support-btn': 'support',
  'multiplayer-btn': 'account',
  'account-btn': 'account',
  'switch-character-btn': 'account',
  'phone-page-btn': 'account',
  'signout-btn': 'account',
  'fullscreen-btn': 'fullscreen',
});

/**
 * Windows no place locks: Settings and the bug report (Austin 2026-12-03, #925), the Menu that holds
 * Settings, the sound, the look builder (L stays in the tutorial, Austin 2026-10-29), the account rows,
 * What's new, help, full screen and the key sheet.
 */
export const ALWAYS_OPEN_WINDOWS = Object.freeze([
  'settings', 'report', 'menu', 'sound', 'look', 'account', 'whats-new', 'support', 'fullscreen', 'hotkeys',
]);

/** Shift with a letter: the client's Shift keys and the remake's (js/client-hotkeys.js hotkeySections). */
const SHIFT_KEYS = Object.freeze({
  s: 'skills', t: 'teleport', k: 'keyring', m: 'street-map', f: 'pack-search', c: 'cultivate', d: 'decorate',
  h: 'home', l: 'look', r: 'report', '?': 'hotkeys', '/': 'hotkeys',
});

/** A letter on its own (either case: game.js reads 'q' and 'Q' alike). */
const PLAIN_KEYS = Object.freeze({
  m: 'map', g: 'map', q: 'quests', b: 'badges', h: 'feat', k: 'skills', y: 'buffs', n: 'make', p: 'projects', o: 'auctions',
  v: 'vendor', i: 'encyclopedia', u: 'upgrades', x: 'imagination', z: 'player', f: 'eat', c: 'camera',
  l: 'look', r: 'report', ',': 'settings', '`': 'pack-search',
});

/**
 * The window a keydown opens, or null. Ctrl, Alt and Cmd combinations are the browser's.
 * @param {{ key?: string, code?: string, shiftKey?: boolean, ctrlKey?: boolean, altKey?: boolean, metaKey?: boolean }} e
 */
export function windowForKey(e) {
  if (!e || e.ctrlKey || e.metaKey || e.altKey) return null;
  const k = String(e.key || '').toLowerCase();
  if (e.code === 'Backquote' && !e.shiftKey) return 'pack-search';
  if (e.shiftKey && SHIFT_KEYS[k]) return SHIFT_KEYS[k];
  return Object.hasOwn(PLAIN_KEYS, k) ? PLAIN_KEYS[k] : null;
}

/** The window a button (or anything inside one) opens, or null. */
export function windowForButton(node) {
  const btn = node?.closest?.('button, a, [role="button"]');
  if (!btn?.id) return null;
  return Object.hasOwn(WINDOW_BUTTONS, btn.id) ? WINDOW_BUTTONS[btn.id] : null;
}

/** Every button id of a window (the rows to mark while it is locked). */
export function buttonsForWindow(id) {
  return Object.keys(WINDOW_BUTTONS).filter((b) => WINDOW_BUTTONS[b] === id);
}
