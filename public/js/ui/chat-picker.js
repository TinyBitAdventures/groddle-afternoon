/**
 * The list over a chat box as you type (I1339, I1340, Austin 2026-12-30): a colon lists the little pictures
 * (js/chat-emojis.js), an @ the players to call (js/chat-mentions.js). Up and Down move, Enter or Tab puts the marked
 * one in, a press does too, Esc puts the list away and keeps the words. The game's chat boxes and the website's.
 *
 * It must never be in the way of a face: players type ":)" and ":D" all day. So a colon alone opens the list only
 * after a short pause, and until two letters are typed no row is marked, which leaves Enter to send.
 */
import { CHAT_EMOJIS, chatEmojiElement, matchEmojis } from '../chat-emojis.js?v=aacc333b';
import { callAt, callsOf, knownNames, matchNames } from '../chat-mentions.js?v=3adc784d';

/** How long after a colon alone the list opens, ms. */
export const PICKER_WAIT_MS = 450;
/** The list's most height, px; less when the box stands near the top of its window. */
export const PICKER_MAX_H = 264;
export const NAMES_SHOWN = 12;
export const PICKER_TEXT = Object.freeze({ emoji: 'Pictures', name: 'Players' });

/** PURE: the word being typed after a colon before the caret ({ from, typed }), or null. A colon inside a word ("5:30", "https:") is none. */
export function colonAt(text, caret) {
  const m = /(?:^|[\s("'])(:([a-z0-9_]{0,20}))$/i.exec(String(text ?? '').slice(0, caret));
  return m ? { from: caret - m[1].length, typed: m[2] } : null;
}

/**
 * PURE: what the list shows for the words before the caret: { kind, from, rows, mark, wait }, or null for none.
 * `mark`: the row marked at first (-1: none, Enter sends); `wait`: open only after a pause.
 */
export function pickerFor(text, caret, { names = knownNames(), emojis = CHAT_EMOJIS } = {}) {
  const colon = colonAt(text, caret);
  if (colon) {
    const rows = matchEmojis(colon.typed, emojis);
    return rows.length ? { kind: 'emoji', from: colon.from, rows, mark: colon.typed.length > 1 ? 0 : -1, wait: colon.typed.length < 2 } : null;
  }
  const call = callAt(text, caret);
  if (!call) return null;
  const rows = matchNames(call.typed, names).slice(0, NAMES_SHOWN);
  // The whole name is there already: Enter sends it.
  if (!rows.length || (call.typed && rows.length === 1 && callsOf(rows[0]).includes(call.typed.toLowerCase()))) return null;
  return { kind: 'name', from: call.from, rows, mark: call.typed ? 0 : -1, wait: false };
}

/** PURE: the box's words with a row put in, and where the caret goes: a space after it unless one is there. */
export function putIn(text, { from, caret, word }) {
  const s = String(text ?? '');
  const after = s.slice(caret);
  const gap = /^\s/.test(after) ? '' : ' ';
  return { text: `${s.slice(0, from)}${word}${gap}${after}`, caret: from + word.length + 1 };
}

let nextId = 0;

/**
 * Binds the list to a chat box. Call before the box's own keys are bound, so its keys are asked first.
 * `names()`: who may be called here, the likeliest first ([] for none, as in an IM).
 */
export function bindChatPicker(field, { form = field?.form || null, names = knownNames, win = globalThis } = {}) {
  const doc = field?.ownerDocument;
  if (!doc?.createElement || !form?.append) return null;
  const id = `chat-picker-${(nextId += 1)}`;
  let box = null;
  let now = null;
  let mark = -1;
  let timer = 0;
  /** Where Esc put the list away: it stays away while that word is typed. */
  let shut = -1;

  const isOpen = () => Boolean(box && !box.hidden);
  const wordOf = (row) => (now.kind === 'emoji' ? row.code : `@${row}`);

  function close() {
    win.clearTimeout?.(timer);
    timer = 0;
    if (!isOpen()) return;
    box.hidden = true;
    field.removeAttribute('aria-activedescendant');
    field.removeAttribute('aria-controls');
  }

  function drawMark() {
    [...box.children].forEach((row, i) => {
      row.setAttribute('aria-selected', String(i === mark));
      if (i === mark) row.scrollIntoView?.({ block: 'nearest' });
    });
    if (mark >= 0) field.setAttribute('aria-activedescendant', `${id}-${mark}`);
    else field.removeAttribute('aria-activedescendant');
  }

  function open() {
    timer = 0;
    if (!box) {
      box = doc.createElement('div');
      box.id = id;
      box.className = 'chat-picker';
      box.setAttribute('role', 'listbox');
      // The box keeps the keyboard while a row is pressed.
      box.addEventListener('mousedown', (e) => e.preventDefault());
      box.addEventListener('click', (e) => {
        const row = e.target?.closest?.('[data-pick]');
        if (row) pick(Number(row.dataset.pick));
      });
      form.classList.add('has-chat-picker');
      form.append(box);
    }
    box.setAttribute('aria-label', PICKER_TEXT[now.kind]);
    box.dataset.kind = now.kind;
    box.replaceChildren(...now.rows.map((r, i) => {
      const row = doc.createElement('div');
      row.id = `${id}-${i}`;
      row.className = 'chat-pick';
      row.setAttribute('role', 'option');
      row.dataset.pick = String(i);
      const words = doc.createElement('span');
      words.textContent = wordOf(r);
      if (now.kind === 'emoji') {
        const pic = chatEmojiElement(doc, r);
        pic.setAttribute('aria-hidden', 'true');
        row.append(pic);
        row.title = r.label;
      }
      row.append(words);
      return row;
    }));
    box.hidden = false;
    box.scrollTop = 0;
    // As tall as the room over the box in its own window.
    const top = form.closest('.social-drawer, #game-root')?.getBoundingClientRect?.().top ?? 0;
    const room = Math.floor(form.getBoundingClientRect().top - Math.max(0, top) - 8);
    box.style.maxHeight = `${Math.max(90, Math.min(PICKER_MAX_H, room))}px`;
    field.setAttribute('aria-controls', id);
    drawMark();
  }

  const read = () => {
    const at = field.selectionStart;
    return at === field.selectionEnd ? pickerFor(field.value, at, { names: names() }) : null;
  };

  function look() {
    const next = read();
    if (!next || next.from === shut) {
      if (!next) shut = -1;
      close();
      return;
    }
    shut = -1;
    now = next;
    mark = next.mark;
    if (next.wait && !isOpen()) {
      win.clearTimeout?.(timer);
      timer = win.setTimeout(open, PICKER_WAIT_MS);
    } else {
      win.clearTimeout?.(timer);
      open();
    }
  }

  function pick(i) {
    const row = now?.rows[i];
    if (!row) return;
    const put = putIn(field.value, { from: now.from, caret: field.selectionStart, word: wordOf(row) });
    close();
    if (field.maxLength > 0 && put.text.length > field.maxLength) return;
    field.value = put.text;
    field.focus?.({ preventScroll: true });
    field.setSelectionRange?.(put.caret, put.caret);
    field.dispatchEvent(new win.Event('input', { bubbles: true }));
  }

  field.addEventListener('input', look);
  field.addEventListener('blur', close);
  // The caret moved off the word (an arrow, a press).
  field.addEventListener('click', () => { if (isOpen() && read()?.from !== now.from) close(); });
  field.addEventListener('keyup', (e) => { if (/^(?:Arrow(?:Left|Right)|Home|End)$/.test(e.key) && isOpen() && read()?.from !== now.from) close(); });
  form.addEventListener('submit', close, true);
  field.addEventListener('keydown', (e) => {
    if (!isOpen()) {
      // Sent before the pause was over: no list opens over the empty box.
      if (e.key === 'Enter') close();
      return;
    }
    if (e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    // The box emptied or filled by the game since the list was drawn.
    if (read()?.from !== now.from) {
      close();
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const n = now.rows.length;
      mark = e.key === 'ArrowDown' ? (mark + 1) % n : (mark <= 0 ? n : mark) - 1;
      drawMark();
    } else if (e.key === 'Escape') {
      shut = now.from;
      close();
    } else if (e.key === 'Tab' && (mark >= 0 || now.kind === 'name')) pick(Math.max(0, mark));
    else if (e.key === 'Enter' && !e.repeat && mark >= 0) pick(mark);
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  return { isOpen, close, rows: () => (isOpen() ? now.rows.map(wordOf) : []), marked: () => (isOpen() && mark >= 0 ? wordOf(now.rows[mark]) : '') };
}
