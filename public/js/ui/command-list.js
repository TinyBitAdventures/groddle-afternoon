/**
 * The command list (idea I449, a player's; ours, Austin 2026-12-23: Glitch's chat had commands and no list of
 * them): type "/" in a chat box and the commands players are shown (js/slash-commands.js commandHelp) stand
 * over it, fewer as you type.
 *
 *  - Up and Down move through it, Tab fills the marked one in, Enter does it, a press on a row does it.
 *    /clothing takes a number or a name, so picking it fills it in and leaves room for that; so do /tp and
 *    /fireworks (whose show everyone there sees: picking it is never enough to set it off).
 *  - W521: an administrator's own commands stand first, and nobody else's list has them. A small key after the
 *    name marks each one that not everybody has (Austin 2027-01-01).
 *  - "/" on its own marks nothing, so Enter there still lists every command in chat, as before.
 *  - Esc puts the list away and keeps the words. A line called back with Up never opens it, so walking
 *    through what you said goes on past an old command.
 *  - Words after the command, or a command that is not on the list, and it is gone: nothing is in the way.
 *
 * Used by the drawer's chat box (js/ui/social-drawer.js) and Classic's lower pane (js/classic/classic-panes.js).
 */
import { commandHelp, staffCommandHelp } from '../slash-commands.js?v=953b66ca';

/** Commands with something to say after them: picking one fills it in instead of running it. */
export const COMMANDS_WITH_WORDS = Object.freeze(['/clothing', '/tp', '/fireworks']);
/** The list's most height, px; less when the box stands near the top of its window. */
export const COMMAND_LIST_MAX_H = 280;

/** What the list offers this player: the staff's commands they can use, then everybody's. */
export const listedCommands = () => [...staffCommandHelp(), ...commandHelp()];

/** PURE: the commands that start with what is typed ([[cmd, what], ...]); none unless it is one word starting with "/". */
export function matchCommands(text, list = commandHelp()) {
  const t = String(text ?? '').toLowerCase();
  if (!/^\/[a-z]*$/.test(t)) return [];
  return list.filter(([cmd]) => cmd.startsWith(t));
}

/** PURE: the row marked at first: none for "/" alone, else the first. */
export const firstMark = (text, rows) => (rows.length && String(text || '').length > 1 ? 0 : -1);

/** PURE: the next marked row for Up or Down, round the ends. */
export function stepMark(at, key, count) {
  if (!count) return -1;
  if (key === 'ArrowDown') return at < 0 ? 0 : (at + 1) % count;
  return at < 0 ? count - 1 : (at - 1 + count) % count;
}

/** What the key on a row says, by who has the command (js/slash-commands.js STAFF_COMMAND_HELP). */
export const KEY_WORDS = Object.freeze({ admin: 'Admins only', team: 'Team only' });
const SVG = 'http://www.w3.org/2000/svg';

/** The small key that marks a command not everybody has. */
function keyMark(doc, who) {
  const svg = doc.createElementNS(SVG, 'svg');
  for (const [k, v] of Object.entries({ class: 'command-key', viewBox: '0 0 16 16', role: 'img', 'aria-label': KEY_WORDS[who] })) svg.setAttribute(k, v);
  const title = doc.createElementNS(SVG, 'title');
  title.textContent = KEY_WORDS[who];
  const path = doc.createElementNS(SVG, 'path');
  path.setAttribute('d', 'M8.8 7.4a3.6 3.6 0 1 0-1.4 1.4L8.8 10.2h1.7v1.7h1.7V14H14.5v-2.3zM4.6 6.7a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2z');
  path.setAttribute('fill-rule', 'evenodd');
  svg.append(title, path);
  return svg;
}

let nextId = 0;

/** Binds the list to a chat box. Call before bindChatInput, so its keys are asked first. */
export function bindCommandList(field, { form = field?.form || null, commands = listedCommands, win = globalThis } = {}) {
  const doc = field?.ownerDocument;
  if (!doc?.createElement || !form?.append) return null;
  const id = `command-list-${(nextId += 1)}`;
  let box = null;
  let rows = [];
  let mark = -1;
  /** Esc put it away: it stays away until the next command is begun. */
  let shut = false;

  const isOpen = () => Boolean(box && !box.hidden);

  function close() {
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
    if (!box) {
      box = doc.createElement('div');
      box.id = id;
      box.className = 'command-list';
      box.setAttribute('role', 'listbox');
      box.setAttribute('aria-label', 'Chat commands');
      // The box keeps the keyboard while a row is pressed.
      box.addEventListener('mousedown', (e) => e.preventDefault());
      box.addEventListener('click', (e) => {
        const row = e.target?.closest?.('[data-command]');
        if (row) pick(row.dataset.command);
      });
      form.classList.add('has-command-list');
      form.append(box);
    }
    box.replaceChildren(...rows.map(([cmd, what, who], i) => {
      const row = doc.createElement('div');
      row.id = `${id}-${i}`;
      row.className = 'command-row';
      row.setAttribute('role', 'option');
      row.dataset.command = cmd;
      const name = doc.createElement('b');
      name.textContent = cmd;
      if (KEY_WORDS[who]) name.append(keyMark(doc, who));
      const words = doc.createElement('span');
      words.textContent = what;
      row.append(name, words);
      return row;
    }));
    box.hidden = false;
    // As tall as the room over the box in its own window.
    const top = form.closest('.social-drawer, #game-root')?.getBoundingClientRect?.().top ?? 0;
    const room = Math.floor(form.getBoundingClientRect().top - Math.max(0, top) - 8);
    box.style.maxHeight = `${Math.max(90, Math.min(COMMAND_LIST_MAX_H, room))}px`;
    field.setAttribute('aria-controls', id);
    drawMark();
  }

  function look() {
    const text = field.value;
    if (!/^\/./.test(text)) shut = false;
    rows = shut ? [] : matchCommands(text, commands());
    if (!rows.length) {
      close();
      return;
    }
    mark = firstMark(text, rows);
    open();
  }

  function fill(text) {
    field.value = text;
    field.setSelectionRange?.(text.length, text.length);
    field.dispatchEvent(new win.Event('input', { bubbles: true }));
  }

  function pick(cmd) {
    if (COMMANDS_WITH_WORDS.includes(cmd) && field.value.toLowerCase() !== cmd) {
      fill(`${cmd} `);
      field.focus?.({ preventScroll: true });
      return;
    }
    field.value = cmd;
    close();
    if (typeof form.requestSubmit === 'function') form.requestSubmit();
    else form.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  }

  field.addEventListener('input', look);
  field.addEventListener('blur', close);
  form.addEventListener('submit', () => {
    shut = false;
    close();
  }, true);
  field.addEventListener('keydown', (e) => {
    // W151: / again in a box that holds only a slash (Esc shut the list) opens the list again; it typed "//", no command.
    if (e.key === '/' && !isOpen() && !e.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey && field.value.trim() === '/') {
      shut = false;
      look();
      e.preventDefault();
      return;
    }
    if (!isOpen() || e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    // The box emptied or filled by the game since the list was drawn.
    if (!matchCommands(field.value, rows).length) {
      close();
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      mark = stepMark(mark, e.key, rows.length);
      drawMark();
    } else if (e.key === 'Escape') {
      shut = true;
      close();
    } else if (e.key === 'Tab') {
      const cmd = rows[Math.max(0, mark)][0];
      // Filled in already: Tab goes on to the next thing, as everywhere.
      if (field.value.toLowerCase() === cmd) return;
      fill(COMMANDS_WITH_WORDS.includes(cmd) ? `${cmd} ` : cmd);
    } else if (e.key === 'Enter' && !e.repeat && mark >= 0) {
      pick(rows[mark][0]);
    } else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  return { isOpen, close, rows: () => rows.map(([cmd]) => cmd), marked: () => (isOpen() && mark >= 0 ? rows[mark][0] : '') };
}
