/**
 * #1209 (Austin 2026-12-11): key diagnostics for a report and a stuck press. emdot's arrow keys stopped on
 * an iPad and only a browser restart brought them back, while click-walking kept working; nothing the game
 * holds explained it. Next time the report says what the game last saw of the keys, so it is known whether
 * the page got the presses at all:
 * - the last keydown and keyup the page heard: key, how long ago, the element it went to (tag#id), and
 *   whether the browser marked it trusted (a scripted press, the phone's Act, is not);
 * - the element with the keyboard now (tag#id);
 * - the keys the game holds as down (game.js `keys`), and the last time js/held-keys.js let them all go and why
 *   (canvas data keysReleased);
 * - what holds the avatar's keys now: game.js inputBlockReason (gameplayInputBlocked's first reason), or
 *   'signpost' while a signpost held by Enter takes the arrows (signpostFocusKey).
 * Only the last keydown and keyup are kept, never a history of what was typed, and a key inside a text field
 * is named only as "typing" (a chat line's letters are not sent). One line, at most KEY_LINE_MAX characters,
 * rides in the context's errors list (js/features/bug-report-feature.js reportContext), which the site keeps
 * and shows on a report and a stuck press as it comes (BugReports::context errors), so the site needs no change.
 * Ours: Glitch's reports sent no key state.
 */

export const KEY_LINE_MAX = 600;
/** The most keys named as held (the rest counted). */
const HELD_MAX = 6;

const EDITABLE = 'input, textarea, select, [contenteditable="true"], [contenteditable=""]';

/** PURE: an element as tag#id ("CANVAS#", "TEXTAREA#local-chat-input", "BODY#"), or '-' for none. */
export function elementName(el) {
  if (!el || typeof el.tagName !== 'string') return '-';
  const id = typeof el.id === 'string' ? el.id.slice(0, 40) : '';
  return `${el.tagName.toUpperCase()}#${id}`;
}

function editable(el) {
  return Boolean(el?.matches?.(EDITABLE) || el?.isContentEditable);
}

/** The last key events and the last let-go, kept for the report's line. */
export function createKeyTrail() {
  let down = null;
  let up = null;
  let released = null;
  return {
    /** A keydown or keyup the window heard (capture phase), at `now` (ms). */
    note(e, now = Date.now()) {
      if (!e || (e.type !== 'keydown' && e.type !== 'keyup')) return;
      const typing = editable(e.target);
      const row = { key: typing ? 'typing' : String(e.key || '?').slice(0, 20), at: now, on: elementName(e.target), trusted: e.isTrusted !== false, repeat: e.repeat === true };
      if (e.type === 'keydown') down = row;
      else up = row;
    },
    /** js/held-keys.js let every held key go (`why`: blur, hidden, contextmenu, field, ...). */
    released(why, now = Date.now()) {
      released = { why: String(why || '?').slice(0, 30), at: now };
    },
    /** The line, from what game.js knows now (keyLine's `state`). */
    line(state = {}, now = Date.now()) {
      return keyLine({ down, up, released }, state, now);
    },
    /** Tests and QA: what is kept. */
    snapshot: () => ({ down, up, released }),
  };
}

const ago = (at, now) => `${Math.max(0, Math.round((now - at) / 100) / 10)}s ago`;

function eventWords(row, now) {
  if (!row) return 'none';
  return `${row.key} ${ago(row.at, now)} on ${row.on}${row.trusted ? '' : ' (scripted)'}${row.repeat ? ' (repeat)' : ''}`;
}

/**
 * PURE: "keys: down ArrowLeft 2.1s ago on CANVAS#; up ArrowLeft 1.4s ago on CANVAS#; held none; let go blur
 * 30.2s ago; focus BODY#; blocked none". `state`: { held: the keys held, focused: the active element,
 * blocked: inputBlockReason's answer ('' none) }.
 */
export function keyLine({ down = null, up = null, released = null } = {}, { held = [], focused = null, blocked = '' } = {}, now = Date.now()) {
  const keys = [...(held || [])].map((k) => String(k).slice(0, 20));
  const heldWords = keys.length ? `${keys.slice(0, HELD_MAX).join(' ')}${keys.length > HELD_MAX ? ` +${keys.length - HELD_MAX}` : ''}` : 'none';
  const parts = [
    `down ${eventWords(down, now)}`,
    `up ${eventWords(up, now)}`,
    `held ${heldWords}`,
    `let go ${released ? `${released.why} ${ago(released.at, now)}` : 'never'}`,
    `focus ${elementName(focused)}`,
    `blocked ${String(blocked || '').slice(0, 40) || 'none'}`,
  ];
  return `keys: ${parts.join('; ')}`.slice(0, KEY_LINE_MAX);
}
