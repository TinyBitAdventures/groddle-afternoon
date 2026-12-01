/**
 * HELDKEY (Austin 2026-12-01: "pressing and holding 'M' flickers the map on and off continuously").
 * A held key auto-repeats its keydown, and M, Q, N, K, G, I, L, X, F, the backquote, Escape and the
 * other window keys toggle: each repeat closed the window the last one opened. Glitch listened for
 * the first press only on those keys (KeyBeacon KEY_DOWN_, tinyspeck/glitch-client TSMainView.as
 * startListeningtoKeys 637-661); only the keys that move kept a repeat listener (KEY_DOWN_REPEAT_,
 * QuestConversationUI.as 362-367 for the arrows and A/D).
 *
 * One guard for every key handler on the page (the game's, the features', Classic's): installed on
 * window in the capture phase before any of them, it drops a repeat of any key except the ones a
 * repeat is wanted for: walking and climbing (the arrows, W A S D), Space (the jump is edge-triggered
 * anyway), the zoom keys (= + - _), list keys (Page Up/Down, Home, End, Tab), and anything typed in a
 * field or pressed with Ctrl, Cmd or Alt (the browser's own shortcuts). Enter is dropped too: one press
 * is one choice (a held Enter used to press a card's button, then the next card's).
 */

/** Keys whose auto-repeat still reaches the game. */
export const REPEAT_KEYS = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'w', 'a', 's', 'd', 'W', 'A', 'S', 'D',
  ' ', 'Spacebar',
  '=', '+', '-', '_',
  'PageUp', 'PageDown', 'Home', 'End', 'Tab',
  'Backspace', 'Delete',
  'Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph',
]);

function typingIn(target) {
  return Boolean(target?.isContentEditable || target?.matches?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])'));
}

/** True when this keydown is a held key's repeat that no handler should see. */
export function dropKeyRepeat(event) {
  if (!event?.repeat) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  if (REPEAT_KEYS.has(event.key)) return false;
  if (typingIn(event.target)) return false;
  return true;
}

const INSTALLED = Symbol.for('groddle.keyRepeatGuard');

/** Installs the guard on `target` once (whichever ?v= copy loads first). Returns true when it installed. */
export function installKeyRepeatGuard(target = globalThis.window) {
  if (!target?.addEventListener || target[INSTALLED]) return false;
  const guard = (event) => {
    if (!dropKeyRepeat(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  target.addEventListener('keydown', guard, true);
  target[INSTALLED] = guard;
  return true;
}

// game.js imports this module first, before any feature registers a key handler.
installKeyRepeatGuard();
