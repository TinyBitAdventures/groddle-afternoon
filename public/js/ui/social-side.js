/**
 * The list of chats down the side of the Social drawer (I1317, Austin 2026-12-30: "Yes, on computers, in place of the
 * tabs"). Each chat by its name with its own unread number: Activity, Local, Global, Live Help and the other channels,
 * then your groups, then who you talk to alone, then Buddies, and a way to find more. The order is fixed, so a chat is
 * always where you left it. The client did the same with its contact list (view/ui/chat/ContactList.as 120-307), one
 * row a chat beside the pane.
 *
 * Off unless the player turns it on in Settings, Display (Austin 2026-12-30: "I'm very concerned about increasing the
 * width of the social panel"): the drawer grows by the list, half as wide again. Then Modern, online, in a window wide
 * and tall enough (sideListFits); the street keeps about two thirds of the narrowest such window. A phone, a narrow window and Classic (whose contact strip is
 * this list already) keep the tabs and Chats. The drawer (js/ui/social-drawer.js) owns the chats; this draws them.
 *
 * Mouse: a click opens a chat and leaves the keyboard with the game; the cross closes a chat you added (Live Help
 * has none, so it stays in sight: its own Close button and its menu close it). Keys: Tab reaches the row you are on,
 * Up and Down (Home, End) move, Enter opens it with the keyboard in its box, Delete closes it, Shift+F10 is its menu.
 */

/** The window from which the list takes the place of the tabs, in CSS px. */
export const SIDE_MIN_WIDTH = 1240;
export const SIDE_MIN_HEIGHT = 500;

/** The switch: this browser's own (a wide screen here says nothing about the next one), off until chosen. */
export const SIDE_STORAGE_KEY = 'groddle.chatList';
export const SIDE_LABEL = 'Chats down the side of Social';
export const SIDE_HINT = 'Every chat in a list, in place of the tabs. Social gets wider.';

/** The switch over `storage`: { get, set, onChange }, as js/ui/settings-window.js switches take. */
export function createSideSetting(storage) {
  let on = false;
  try { on = storage?.getItem(SIDE_STORAGE_KEY) === 'on'; } catch { /* blocked storage: off */ }
  const listeners = new Set();
  return {
    get: () => on,
    set(v) {
      if (Boolean(v) === on) return on;
      on = Boolean(v);
      try { storage?.setItem(SIDE_STORAGE_KEY, on ? 'on' : 'off'); } catch { /* this page only */ }
      for (const fn of [...listeners]) fn(on);
      return on;
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

export const SIDE_TEXT = Object.freeze({
  label: 'Chats',
  groups: 'Groups',
  private: 'Private',
  find: 'Find a chat',
  findTip: 'Open a channel or a group',
  buddies: 'Chat with buddies',
  buddiesTip: 'Start a private chat with up to nine of your buddies',
  close: (name) => `Close ${name}`,
});

/** PURE: whether a window this big has the list (a size it does not know has the tabs). */
export function sideListFits(width, height) {
  return Number(width) >= SIDE_MIN_WIDTH && Number(height) >= SIDE_MIN_HEIGHT;
}

/**
 * PURE: the list's parts, in order: [{ id, title, rows }], only those with rows. `chats` come in the drawer's
 * own order ([{ id, section }]); Live Help is first of the channels.
 */
export function sideParts(chats) {
  const all = chats || [];
  const one = (id) => all.filter((c) => c.id === id);
  const fixed = new Set(['activity', 'local', 'global', 'help', 'buddies']);
  const rest = (test) => all.filter((c) => !fixed.has(c.id) && test(c.section));
  return [
    { id: 'main', title: '', rows: [...one('activity'), ...one('local'), ...one('global'), ...one('help'), ...rest((s) => s !== 'groups' && s !== 'private')] },
    { id: 'groups', title: SIDE_TEXT.groups, rows: rest((s) => s === 'groups') },
    { id: 'private', title: SIDE_TEXT.private, rows: rest((s) => s === 'private') },
    { id: 'more', title: '', rows: one('buddies') },
  ].filter((p) => p.rows.length);
}

/**
 * The list in `doc`: { node, render(chats) }. A chat: { id, label, section, n (unread), quiet (unread of a muted one),
 * muted, current, closable, menu }. `el` makes an element; `pick(id, { keyed })`, `close(id)`, `find()` and `leave()`
 * (Escape: the keys back to the game) are the drawer's.
 */
export function createSideList({ el, badge, mutedIcon, pick, close, find, buddies, leave }) {
  const node = el('nav', { class: 'sd-side', 'aria-label': SIDE_TEXT.label, 'data-social-side-list': '' });
  const findBtn = el('button', { type: 'button', class: 'sd-side-find', 'data-social-side-find': '', title: SIDE_TEXT.findTip });
  findBtn.append(el('span', { 'aria-hidden': 'true' }, '+'), el('span', {}, SIDE_TEXT.find));
  const holdKeys = (e) => {
    if (e.button === 0 && !e.ctrlKey) e.preventDefault?.();
  };
  findBtn.addEventListener('pointerdown', holdKeys);
  // I1344: a private chat with a few buddies.
  const buddyBtn = buddies ? el('button', { type: 'button', class: 'sd-side-find', 'data-social-side-buddies': '', title: SIDE_TEXT.buddiesTip }) : null;
  buddyBtn?.append(el('span', { 'aria-hidden': 'true' }, '+'), el('span', {}, SIDE_TEXT.buddies));
  buddyBtn?.addEventListener('click', () => buddies(buddyBtn));
  findBtn.addEventListener('click', () => find());
  let drawn = '';

  function rowOf(c) {
    const item = el('div', { class: `sd-side-item${c.current ? ' is-current' : ''}${c.muted ? ' is-muted' : ''}${c.n || c.quiet ? ' has-count' : ''}` });
    const b = el('button', {
      type: 'button',
      class: 'sd-side-row',
      'data-social-side': c.id,
      'aria-current': c.current ? 'true' : false,
      'aria-label': [c.label, c.muted ? 'muted' : '', c.n || c.quiet ? `${c.n || c.quiet} new` : ''].filter(Boolean).join(', '),
      'aria-keyshortcuts': c.menu ? (c.closable ? 'Shift+F10 Delete' : 'Shift+F10') : false,
      'aria-haspopup': c.menu ? 'menu' : false,
      'data-ctx': c.menu ? 'chat' : false,
      tabindex: c.current ? '0' : '-1',
      title: c.label,
    });
    b.append(el('span', { class: 'sd-side-name' }, c.label));
    if (c.muted) {
      const mark = el('span', { class: 'sd-side-muted', 'aria-hidden': 'true' });
      mark.innerHTML = mutedIcon;
      b.append(mark);
    }
    if (c.n || c.quiet) b.append(el('span', { class: c.n ? 'sd-badge' : 'sd-badge is-quiet', 'aria-hidden': 'true' }, badge(c.n || c.quiet)));
    b.addEventListener('pointerdown', holdKeys);
    b.addEventListener('click', () => pick(c.id, { keyed: globalThis.document?.activeElement === b }));
    item.append(b);
    if (c.closable) {
      const x = el('button', { type: 'button', class: 'sd-side-x', 'data-social-side-x': c.id, 'aria-label': SIDE_TEXT.close(c.label), title: SIDE_TEXT.close(c.label), tabindex: '-1' }, '×');
      x.addEventListener('pointerdown', holdKeys);
      x.addEventListener('click', () => close(c.id));
      item.append(x);
    }
    return item;
  }

  node.addEventListener('keydown', (e) => {
    const at = e.target?.getAttribute?.('data-social-side');
    if (e.key === 'Escape') {
      e.target?.blur?.();
      leave?.();
      return;
    }
    if (at === null || at === undefined) return;
    const rows = [...node.querySelectorAll('[data-social-side]')];
    const i = rows.indexOf(e.target);
    if (e.key === 'Delete') {
      const next = rows[i + 1] || rows[i - 1];
      if (!node.querySelector(`[data-social-side-x="${at}"]`)) return;
      e.preventDefault();
      const to = next?.getAttribute('data-social-side');
      close(at);
      node.querySelector(`[data-social-side="${to}"]`)?.focus?.();
      return;
    }
    const to = e.key === 'ArrowDown' ? Math.min(rows.length - 1, i + 1) : e.key === 'ArrowUp' ? Math.max(0, i - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    rows[to]?.focus?.();
  });

  return {
    node,
    /** Draws the chats; the same ones again keep their buttons (a press is never lost to a new line). */
    render(chats) {
      const now = JSON.stringify(chats);
      if (now === drawn) return false;
      drawn = now;
      const top = node.scrollTop;
      const out = [];
      for (const part of sideParts(chats)) {
        const box = el('div', { class: 'sd-side-part', role: 'group', 'aria-label': part.title || false, 'data-social-side-part': part.id });
        if (part.title) box.append(el('div', { class: 'sd-side-title', 'aria-hidden': 'true' }, part.title));
        box.append(...part.rows.map(rowOf));
        out.push(box);
      }
      node.replaceChildren(...out, findBtn, ...(buddyBtn ? [buddyBtn] : []));
      node.scrollTop = top;
      return true;
    },
  };
}
