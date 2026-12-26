/**
 * Deleting a character on the loading screen, and bringing one back (Austin 2026-12-26: "Maybe a right click menu
 * option to delete other characters? [...] That should have a strong and annoying confirm. Like one that makes you
 * type in their name to remove"). Ours: the menu, the window that asks for the name, and the deleted characters'
 * window, for js/character-select.js. The site keeps a deleted character's things (characters/{id}/retire,
 * CharacterRoutes.php), so the window can promise they may come back.
 */
export const MANAGE_COPY = Object.freeze({
  more: (name) => `More for ${name}`,
  menu: (name) => name,
  play: (name) => `Play as ${name}`,
  remove: (name) => `Delete ${name}…`,
  first: 'Your first character holds your account, so they can\'t be deleted.',
  title: (name) => `Delete ${name}?`,
  gone: (name, level) => `${name}${level ? ` is level ${level}. They` : ''} will leave the game with their home, their pack, their skills and their friends.`,
  hold: (limit) => `You can bring them back from Deleted characters on this screen. Their name is kept for 30 days, and until then they still count as one of your ${limit} characters.`,
  type: (name) => `Type ${name} to delete them`,
  yes: (name) => `Delete ${name}`,
  no: 'Keep them',
  deleting: (name) => `Deleting ${name}…`,
  deleted: 'Deleted characters',
  back: (name) => `Bring back ${name}`,
  bringing: (name) => `Bringing back ${name}…`,
  newName: (name) => `A new name for ${name}`,
  close: 'Close',
  failed: 'That didn\'t work. Try again in a moment.',
});

/** PURE: whether what was typed is the character's name, letter for letter (spaces around it don't count). */
export function namesThem(typed, name) {
  const plain = (s) => String(s ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
  return plain(name) !== '' && plain(typed) === plain(name);
}

/** PURE: where a menu of this size goes for a press at x, y, whole inside the window. */
export function menuPlace(x, y, { width, height, viewW, viewH, edge = 8 }) {
  return { left: Math.round(Math.max(edge, Math.min(x, viewW - width - edge))), top: Math.round(Math.max(edge, y + height + edge > viewH ? y - height : y)) };
}

function el(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (typeof v === 'function') node.addEventListener(k, v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  node.append(...kids.filter((x) => x !== null && x !== undefined && x !== false));
  return node;
}

/** The menu for one character at x, y. Answers its close(). `onClose(chosen)` when it goes. */
export function openCharacterMenu({ host, row, x, y, onPlay, onDelete, onClose }) {
  let open = true;
  const close = (chosen = false) => {
    if (!open) return;
    open = false;
    document.removeEventListener('pointerdown', outside, true);
    removeEventListener('resize', away);
    menu.remove();
    onClose?.(chosen);
  };
  const away = () => close();
  const outside = (e) => { if (!menu.contains(e.target)) close(); };
  const item = (words, attrs, act) => el('button', { type: 'button', role: 'menuitem', ...attrs, click: () => { close(true); act(); } }, words);
  const menu = el('div', { class: 'boot-menu', role: 'menu', 'aria-label': MANAGE_COPY.menu(row.name), 'data-character-menu': row.id },
    item(MANAGE_COPY.play(row.name), { 'data-character-menu-play': '' }, onPlay),
    row.retirable ? item(MANAGE_COPY.remove(row.name), { class: 'is-danger', 'data-character-menu-delete': '' }, onDelete) : el('p', {}, MANAGE_COPY.first));
  menu.addEventListener('keydown', (e) => {
    const items = [...menu.querySelectorAll('button')];
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) items[(items.indexOf(document.activeElement) + step + items.length) % items.length].focus();
    else if (e.key === 'Escape' || e.key === 'Tab') close();
    else if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    e.stopPropagation();
  });
  menu.addEventListener('contextmenu', (e) => e.preventDefault());
  host.append(menu);
  const at = menuPlace(x, y, { width: menu.offsetWidth, height: menu.offsetHeight, viewW: innerWidth, viewH: innerHeight });
  menu.style.left = `${at.left}px`;
  menu.style.top = `${at.top}px`;
  menu.querySelector('button').focus({ preventScroll: true });
  document.addEventListener('pointerdown', outside, true);
  addEventListener('resize', away);
  return close;
}

/** A window over the loading screen: the browser's own dialog, so nothing behind it can be pressed. */
function openWindow({ host, title, attrs, onClose }) {
  const box = el('dialog', { class: 'boot-ask', 'aria-labelledby': 'boot-ask-title', ...attrs }, el('h2', { id: 'boot-ask-title' }, title));
  let busy = false;
  box.addEventListener('cancel', (e) => { if (busy) e.preventDefault(); });
  box.addEventListener('close', () => { box.remove(); onClose?.(); });
  // The screen behind has keys of its own.
  box.addEventListener('keydown', (e) => e.stopPropagation());
  host.append(box);
  const note = el('p', { class: 'boot-ask-note', role: 'status', 'aria-live': 'polite' });
  return {
    box,
    note,
    say(words, bad = false) { note.textContent = words; note.classList.toggle('is-bad', bad); },
    busy(on) { busy = on; for (const c of box.querySelectorAll('button, input')) c.disabled = on; },
    show() { box.showModal(); },
  };
}

/** Asks for their name before they go. `remove(row)` answers '' once they are deleted, or the words of a refusal. */
export function askDelete({ host, row, limit = 3, remove, onClose }) {
  const w = openWindow({ host, title: MANAGE_COPY.title(row.name), attrs: { 'data-character-delete': row.id }, onClose });
  const input = el('input', { id: 'boot-ask-name', type: 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', 'data-character-delete-name': '' });
  const yes = el('button', { type: 'submit', class: 'boot-ask-danger', disabled: true, 'data-character-delete-yes': '' }, MANAGE_COPY.yes(row.name));
  const no = el('button', { type: 'button', click: () => w.box.close() }, MANAGE_COPY.no);
  const form = el('form', {}, el('label', { for: 'boot-ask-name' }, MANAGE_COPY.type(row.name)), input, el('div', { class: 'boot-ask-actions' }, no, yes), w.note);
  input.addEventListener('input', () => { yes.disabled = !namesThem(input.value, row.name); w.say(''); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (yes.disabled || !namesThem(input.value, row.name)) return;
    w.busy(true);
    w.say(MANAGE_COPY.deleting(row.name));
    const refused = await remove(row).catch(() => MANAGE_COPY.failed);
    if (!refused) { w.box.close(); return; }
    w.busy(false);
    w.say(refused, true);
  });
  w.box.append(el('p', {}, MANAGE_COPY.gone(row.name, row.level)), el('p', {}, MANAGE_COPY.hold(limit)), form);
  w.show();
  input.focus();
}

/** Those who were deleted, each to bring back. `restore(row, name)` answers { ok } or { message, needsName }. */
export function askRestore({ host, rows, restore, onClose }) {
  const w = openWindow({ host, title: MANAGE_COPY.deleted, attrs: { 'data-characters-deleted': '' }, onClose });
  for (const row of rows) {
    const id = `boot-ask-back-${row.id}`;
    const name = el('input', { id, type: 'text', autocomplete: 'off', spellcheck: 'false', maxlength: 19 });
    const again = el('div', { class: 'boot-ask-again' }, el('label', { for: id }, MANAGE_COPY.newName(row.name)), name);
    again.hidden = true;
    const form = el('form', { 'data-character-back': row.id }, again, el('button', { type: 'submit' }, MANAGE_COPY.back(row.name)));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      w.busy(true);
      w.say(MANAGE_COPY.bringing(row.name));
      const r = await restore(row, again.hidden ? '' : name.value.trim()).catch(() => null);
      if (r?.ok) { w.box.close(); return; }
      w.busy(false);
      w.say(r?.message || MANAGE_COPY.failed, true);
      // Somebody took their name after the 30 days: they need a new one.
      if (r?.needsName) { again.hidden = false; name.focus(); }
    });
    w.box.append(form);
  }
  w.box.append(w.note, el('div', { class: 'boot-ask-actions' }, el('button', { type: 'button', click: () => w.box.close() }, MANAGE_COPY.close)));
  w.show();
}
