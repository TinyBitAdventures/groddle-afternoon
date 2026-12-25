/**
 * The chat box that wraps (Austin 2026-11-04: "the message just keeps going on a single line"). The
 * chat inputs (#local-chat-input in the Social drawer, the Classic skin's Local Chat / Activity field)
 * are text areas that grow with what you type, from one line up to MAX_ROWS, then scroll.
 *
 * A message is still one line: Enter sends it (as the one-line box did; Glitch's chat field was one
 * line, InputField.as), Shift+Enter adds no new line, and a pasted line break becomes a space. The
 * server makes every chat line one line anyway (groddle-afternoon-server hub.go cleanChat: all
 * whitespace runs are one space), so a new line typed here could never reach anyone, and one shown
 * only to you would look like two messages. Up and Down still walk back through what you said while
 * the caret is on the box's first (Up) or last (Down) line; elsewhere they move the caret.
 *
 * G563: a walking key that is down when the box takes the keyboard (D held, then / or a click on the
 * box) must not type into it. The window's keys are watched in the capture phase (keyWatch); when the
 * box takes the keyboard it notes which keys are already down, and those keys type nothing in it
 * (keydown, keypress and the text they would insert) until they come up, whether or not the browser
 * marks their events as repeats (remote desktops and some keyboards send a held key's repeats
 * unmarked). A key pressed in the box types and repeats as usual, so a real "a" typed after the
 * walking A came up is kept (heldAtFocus). Repeats of a key that never went down in the box are
 * dropped too (strayRepeat), for a box with no window to watch. Cmd or Ctrl coming up forgets the held
 * keys, as js/held-keys.js does (their own key-ups can go missing). A single press that lands in the
 * box after it opened is ordinary typing here; slash-commands-feature runs "d/home" as /home.
 *
 * #399 (iPhone): held, Backspace deleted one character and stopped. The on-screen keyboard sends a
 * key-up after each delete and marks the next ones as repeats (or names the key differently on the
 * way up), so its repeats looked stray and were dropped. Backspace and Delete never walk the avatar,
 * so neither rule touches them (editKey): a held one deletes on, as in any text box.
 *
 * bindChatInput(field, { form }) wires one; the pure parts (oneLine, fitHeight, historyKey, strayRepeat,
 * heldAtFocus, editKey) are tested in tests/chat-input.test.js.
 */

import { plainGameLinks } from '../chat-game-links.js?v=de87fe7b';

export const MAX_ROWS = 5;
/**
 * The most a chat line holds, as the original's chat box did (InputField.as 32 MAX_CHARS 1000). The
 * realtime server cuts a line at the same length (hub.go maxChat, js/realtime-client.js MAX_CHAT) and
 * the site's chat history keeps as much (ChatHistory::TEXT_MAX). It was 180 here and 200 on the
 * server, too short to explain anything in (Austin 2026-11-09).
 */
export const CHAT_MAX_CHARS = 1000;
/**
 * The most of a chat line the bubble over its speaker shows (Austin 2026-11-10). The original's
 * bubble showed the whole line (ChatBubble.as), but a 1,000-character one fills the view for as
 * long as it stays, over everyone on the street. The chat keeps every word; the bubble shows the
 * start and "…". OUR OWN number, not the original's.
 */
export const CHAT_BUBBLE_CHARS = 240;

/** PURE: a chat line as its bubble shows it: whole when short, else cut at a word with "…". */
export function chatBubbleText(text, max = CHAT_BUBBLE_CHARS) {
  // A link to an item or a place shows its name (AvaChatBubbleManager.as 120 parseClientLink; js/chat-game-links.js).
  const line = plainGameLinks(String(text || '')).trim();
  if (line.length <= max) return line;
  const head = line.slice(0, max);
  const cut = head.lastIndexOf(' ');
  // A word break in the last third keeps whole words; one long word is cut where it stands.
  return `${(cut > max * 0.66 ? head.slice(0, cut) : head).replace(/[\s,;:.!?-]+$/, '')}…`;
}

/** PURE: the words as one line: each line break (and the spaces round it) is one space. */
export function oneLine(text) {
  return String(text ?? '').replace(/[ \t]*[\r\n\u2028\u2029]+[ \t]*/g, ' ');
}

/**
 * #1197: the / key's slash, typed into the chat box it opened (the client's key landed in the
 * focused box: RightSideView.as 129-132). It goes at the end of anything already there, the caret
 * after it, and the box hears an input as if typed (it grows, the send button wakes).
 * W151: a box that already holds only a slash (pressed, left with Esc, pressed again) keeps the one.
 */
export function putSlash(box) {
  if (!box) return false;
  if (String(box.value || '').trim() !== '/') box.value = `${box.value || ''}/`;
  const end = box.value.length;
  box.setSelectionRange?.(end, end);
  if (typeof box.dispatchEvent === 'function' && typeof Event === 'function') box.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

/**
 * PURE: the box's height for its content: { height, scroll } (px; scroll when the words need more than
 * MAX_ROWS lines). `scrollHeight` is the content's height with its padding, `lineHeight` one line's,
 * `extra` the padding and border round the lines.
 */
export function fitHeight({ scrollHeight = 0, lineHeight = 18, extra = 0, border = 0, maxRows = MAX_ROWS, minRows = 1 } = {}) {
  const lh = Math.max(1, Number(lineHeight) || 18);
  const min = Math.ceil(lh * minRows + extra);
  const max = Math.ceil(lh * maxRows + extra);
  const want = Math.ceil((Number(scrollHeight) || 0) + border);
  return { height: Math.max(min, Math.min(max, want)), scroll: want > max + 1 };
}

/**
 * PURE: whether Up or Down is for the history of what you said (else the caret moves): no text
 * selected, and the caret on the first line (Up) or the last (Down) of the box. `rows` is how many
 * lines the box shows now, `caretRow` the line the caret is on (0 first); a box of one line is always both.
 */
export function historyKey(key, { start = 0, end = 0, length = 0, rows = 1, caretRow = 0 } = {}) {
  if (key !== 'ArrowUp' && key !== 'ArrowDown') return false;
  if (start !== end) return false;
  if (rows <= 1) return true;
  if (key === 'ArrowUp') return start === 0 || caretRow <= 0;
  return end >= length || caretRow >= rows - 1;
}

/** PURE: Enter (without Shift, Alt, Ctrl or Cmd, not while an input method is composing) sends. */
export function sendKey(e) {
  return Boolean(e && e.key === 'Enter' && !e.isComposing && e.keyCode !== 229 && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey);
}

/** The physical key of a keyboard event (Shift changes the letter, not the key). */
export const keyOf = (e) => String(e?.code || e?.key || '').toLowerCase();

/**
 * PURE (G563): an auto-repeat of a key that was not pressed while this box had the keyboard: a
 * walking key held from before, whose repeats must not type. `pressedHere` holds keyOf() of the
 * keys that went down in the box.
 */
export function strayRepeat(e, pressedHere) {
  return Boolean(e?.repeat && !e.isComposing && !editKey(e) && !pressedHere?.has(keyOf(e)));
}

/** The keys that only edit the words (#399): never a walking key, so never held back. */
export const EDIT_KEYS = new Set(['Backspace', 'Delete']);

/** PURE (#399): Backspace or Delete, by the key's name (an on-screen keyboard sends no code). */
export function editKey(e) {
  return EDIT_KEYS.has(String(e?.key || '')) || EDIT_KEYS.has(String(e?.code || ''));
}

/**
 * PURE (G563): a key event for a key that was already down when the box took the keyboard and has not
 * come up since: the walking key, which types nothing (repeat or not). `held` holds keyOf() of those keys.
 */
export function heldAtFocus(e, held) {
  return Boolean(e && !e.isComposing && !editKey(e) && held?.size && held.has(keyOf(e)));
}

/** KeyBeacon._keyUpFire 257 (js/held-keys.js RESET_ON_UP): their own key-ups can go missing. */
const RESET_ON_UP = new Set(['Meta', 'OS', 'Control']);

const watches = new WeakMap();

/**
 * G563: the keys down on the page right now (keyOf), seen on the window in the capture phase, so a
 * key held before any chat box had the keyboard is known. One watch a window; null without one.
 */
export function keyWatch(win) {
  if (!win?.addEventListener) return null;
  let watch = watches.get(win);
  if (watch) return watch;
  const down = new Set();
  watch = {
    down,
    keydown(e) {
      if (e && !e.isComposing) down.add(keyOf(e));
    },
    keyup(e) {
      if (RESET_ON_UP.has(String(e?.key || ''))) down.clear();
      else down.delete(keyOf(e));
    },
    clear() {
      down.clear();
    },
  };
  win.addEventListener('keydown', watch.keydown, true);
  win.addEventListener('keyup', watch.keyup, true);
  win.addEventListener('blur', watch.clear);
  watches.set(win, watch);
  return watch;
}

function px(v) {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

/** The field's line height and the room round its lines (px), from its computed style. */
function metrics(field, win) {
  try {
    const cs = win.getComputedStyle(field);
    let lh = px(cs.lineHeight);
    if (!lh) lh = px(cs.fontSize) * 1.3 || 18;
    const pad = px(cs.paddingTop) + px(cs.paddingBottom);
    const border = px(cs.borderTopWidth) + px(cs.borderBottomWidth);
    return { lineHeight: lh, pad, border, boxSizing: cs.boxSizing, minHeight: px(cs.minHeight) };
  } catch {
    return { lineHeight: 18, pad: 0, border: 0, boxSizing: 'content-box', minHeight: 0 };
  }
}

/**
 * Makes `field` (a textarea) the chat box: it grows with its words up to MAX_ROWS, Enter submits
 * `form`, line breaks become spaces, and the history keys are left to `onHistory(key)` (true when it
 * took the key) only where historyKey allows them. Setting field.value or field.placeholder from code
 * fits it again; an empty box is as tall as its placeholder.
 * Returns { fit } (fits the height now).
 */
export function bindChatInput(field, { form = field?.form || null, onHistory = null, maxRows = MAX_ROWS, win = globalThis } = {}) {
  if (!field?.addEventListener) return { fit() {} };
  let fitting = false;
  let rows = 1;
  let lineH = 18;
  function fit() {
    if (fitting || typeof win.getComputedStyle !== 'function') return;
    fitting = true;
    try {
      const m = metrics(field, win);
      lineH = m.lineHeight;
      // border-box: the height holds the padding and border; content-box: only the lines.
      const bb = m.boxSizing === 'border-box';
      const border = bb ? m.border : -m.pad;
      const extra = bb ? m.pad + m.border : 0;
      field.style.height = 'auto';
      const sh = Math.max(field.scrollHeight || 0, placeholderHeight());
      const fitted = fitHeight({ scrollHeight: sh, lineHeight: m.lineHeight, extra, border, maxRows });
      const scroll = fitted.scroll;
      const height = Math.max(fitted.height, m.minHeight);
      field.style.height = `${height}px`;
      field.style.overflowY = scroll ? 'auto' : 'hidden';
      rows = Math.max(1, Math.round((sh - m.pad) / Math.max(1, m.lineHeight)));
      field.dataset.chatRows = String(Math.min(rows, maxRows));
    } finally {
      fitting = false;
    }
  }

  // The native value setter (the box's own words), so measuring the placeholder fits nothing again.
  const proto = Object.getPrototypeOf(field);
  const desc = proto && Object.getOwnPropertyDescriptor(proto, 'value');
  /**
   * An empty box is as tall as its placeholder ("Say something on Groddle Forest Junction" is two
   * lines in the drawer): measured with the placeholder put in as the words for a moment, as
   * Chrome counts it in scrollHeight and Firefox does not. 0 when the box has words or no hint.
   */
  function placeholderHeight() {
    const hint = String(field.placeholder || '');
    if (!hint || !desc?.get || !desc?.set || desc.get.call(field) !== '') return 0;
    try {
      desc.set.call(field, hint);
      return field.scrollHeight || 0;
    } finally {
      desc.set.call(field, '');
    }
  }

  /** The line of the box the caret is on (0 first), measured with a hidden copy of the words before it. */
  function caretRow() {
    const doc = field.ownerDocument;
    if (!doc?.createElement || rows <= 1) return 0;
    const at = field.selectionStart ?? 0;
    const probe = doc.createElement('div');
    try {
      const cs = win.getComputedStyle(field);
      for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'letterSpacing', 'lineHeight', 'paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth', 'boxSizing', 'wordSpacing', 'textIndent']) probe.style[p] = cs[p];
      probe.style.width = `${field.clientWidth + px(cs.borderLeftWidth) + px(cs.borderRightWidth)}px`;
    } catch { /* no styles: one line */ }
    Object.assign(probe.style, { position: 'absolute', visibility: 'hidden', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', wordBreak: 'normal', top: '0', left: '-9999px', paddingTop: '0', paddingBottom: '0', borderTopWidth: '0', borderBottomWidth: '0', height: 'auto' });
    probe.textContent = `${field.value.slice(0, at)}\u200b`;
    doc.body.append(probe);
    const h = probe.scrollHeight;
    probe.remove();
    return Math.max(0, Math.round(h / Math.max(1, lineH)) - 1);
  }

  // Setting the value from code (the history, a command clearing it, the Feat panel filling it in) fits it too.
  if (desc?.get && desc?.set && !Object.prototype.hasOwnProperty.call(field, 'value')) {
    Object.defineProperty(field, 'value', {
      configurable: true,
      enumerable: true,
      get() { return desc.get.call(this); },
      set(v) {
        desc.set.call(this, v);
        fit();
      },
    });
  }

  // A new placeholder fits it too (Austin 2026-11-19: walking from Switchback onto Groddle Forest
  // Junction left the drawer's box one line tall, its two-line "Say something on ..." cut in half).
  const hintDesc = proto && Object.getOwnPropertyDescriptor(proto, 'placeholder');
  if (hintDesc?.get && hintDesc?.set && !Object.prototype.hasOwnProperty.call(field, 'placeholder')) {
    Object.defineProperty(field, 'placeholder', {
      configurable: true,
      enumerable: true,
      get() { return hintDesc.get.call(this); },
      set(v) {
        const was = hintDesc.get.call(this);
        hintDesc.set.call(this, v);
        if (hintDesc.get.call(this) !== was) fit();
      },
    });
  }
  // The game's font arriving changes where the words wrap.
  win.document?.fonts?.addEventListener?.('loadingdone', () => fit());

  field.addEventListener('input', () => {
    const v = field.value;
    const one = oneLine(v);
    if (one !== v) {
      const at = field.selectionStart ?? one.length;
      field.value = one;
      const pos = Math.min(one.length, at);
      field.setSelectionRange?.(pos, pos);
    }
    fit();
  });
  // G563: the keys that went down while the box had the keyboard (strayRepeat), and the keys that were
  // already down when it took the keyboard (heldAtFocus), from the window's watch.
  const watch = keyWatch(win);
  const pressedHere = new Set();
  const heldHere = new Set();
  // The last key down was a held one: the text it would insert is dropped too (beforeinput).
  let swallowing = false;
  field.addEventListener('keydown', (e) => {
    if (heldAtFocus(e, heldHere) || strayRepeat(e, pressedHere)) {
      e.preventDefault();
      swallowing = true;
      return;
    }
    swallowing = false;
    if (!e.repeat) pressedHere.add(keyOf(e));
    if (e.key === 'Enter') {
      // No new lines: Enter sends, Shift+Enter (and the rest) adds nothing.
      if (e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      if (sendKey(e) && form) {
        if (typeof form.requestSubmit === 'function') form.requestSubmit();
        else form.dispatchEvent?.(new win.Event('submit', { bubbles: true, cancelable: true }));
      }
      return;
    }
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && onHistory) {
      const ok = historyKey(e.key, {
        start: field.selectionStart ?? 0,
        end: field.selectionEnd ?? 0,
        length: field.value.length,
        rows,
        caretRow: rows > 1 ? caretRow() : 0,
      });
      if (ok && onHistory(e.key)) e.preventDefault();
    }
  });
  field.addEventListener('keypress', (e) => {
    if (heldAtFocus(e, heldHere)) e.preventDefault();
  });
  field.addEventListener('beforeinput', (e) => {
    if (swallowing && e.inputType === 'insertText' && !e.isComposing) e.preventDefault();
  });
  field.addEventListener('keyup', (e) => {
    swallowing = false;
    if (RESET_ON_UP.has(String(e.key || ''))) heldHere.clear();
    pressedHere.delete(keyOf(e));
    heldHere.delete(keyOf(e));
  });
  field.addEventListener('blur', () => {
    pressedHere.clear();
    heldHere.clear();
    swallowing = false;
  });
  // Shown again (a tab with the box, the other skin): fit it when it takes the keyboard. The keys down
  // at this moment (the walking key, the / that opened the box) type nothing here until they come up.
  field.addEventListener('focus', () => {
    heldHere.clear();
    for (const k of watch?.down || []) heldHere.add(k);
    fit();
  });
  // The box's width changes (the drawer opens, the window resizes): fit the lines again.
  if (typeof win.ResizeObserver === 'function') {
    let w = -1;
    new win.ResizeObserver(() => {
      const now = field.clientWidth || 0;
      if (now === w) return;
      w = now;
      fit();
    }).observe(field);
  }
  fit();
  return { fit };
}
