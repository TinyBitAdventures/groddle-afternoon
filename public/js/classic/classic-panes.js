/**
 * The Classic chat column's panes (classic-spec spec §7a-§7d; RightSideView.as, ChatArea.as), on the
 * Social drawer (js/ui/social-drawer.js), which stays the one owner of the chats, the input and the
 * keys.
 *
 * - "Local Chat / Activity" is always the bottom pane, and it is Local's lines and the Activity log
 *   together, as the client's was (drawer.logNodes): solo that is the drawer's Activity tab itself;
 *   online, with Local picked, the drawer's own log shows both.
 * - Another chat picked online (Global Chat, Buddies, the Chats list or a conversation picked from
 *   it: a party, a group, Live Help, the Trade Channel, your Butler) opens as the pane above it: the
 *   drawer's view, titled with that chat's name and a close that goes back to Local; the Local
 *   Chat / Activity pane stays under it with its own field, which says its words on Local. The
 *   Chats list is the drawer's (css/classic.css draws it in the client's contact-list look), so
 *   each channel, group and IM can be picked on its own, not only the first.
 * - The divider between them drags (RightSideView.as 1195-1235): each pane keeps at least 100 px,
 *   Up and Down move it from the keyboard, and the place is kept on this device (contact_list_y).
 * - Each pane has the client's title row: the options chevron, the title, the unread pill (#b1b7ba,
 *   "∞" past 99) and, on the upper pane, the close.
 * - Names in chat lines take a colour each, in the order they first speak (RightSideManager.as
 *   125-132, 805-838: chat_element_others_N, round robin); yours is "You" in #aa322a.
 * - The contact strip opens (its 12 x 60 tab, ContactList.as 105-112, 281, 385, 786-792) to 165u:
 *   the open chats, a divider, the buddies online with their green dots, "Offline contacts (N)",
 *   Add Friends; solo, the client's empty state. The world gives up the room, as the client's did
 *   (RightSideView.as 1166). The choice is kept on this device; it is closed by default.
 * - The strip's unread counts throb to white and back every 5 s (I1422, ContactListActivityCounter.as:
 *   throb_timer 5000, .3 s each way), each from when its own count began; a muted chat's grey count
 *   stays still. A buddy who has just come online lights up pale yellow three times (I1423,
 *   ContactElement.as alert(), 320-357), on the server's word that says it aloud: so not the buddies
 *   already on when you arrive, not the rush after your own connection comes back, and nobody who
 *   appears offline (the server tells their buddies nothing). css/classic.css draws both.
 * Everything here shows only under Classic (inline display, so Modern is untouched).
 */
import { uiState, onUiModeChange, readUiCache, writeUiCache } from './ui-mode.js?v=6e491804';
import { classicArtUrl } from './classic-art.js?v=37201593';
import { CHAT_MAX_CHARS, bindChatInput } from '../ui/chat-input.js?v=d0290b56';
import { bindCommandList } from '../ui/command-list.js?v=a3b30b80';
import { bindChatPicker } from '../ui/chat-picker.js?v=3d4b04e5';
import { knownNames } from '../chat-mentions.js?v=3adc784d';
import { handleChatHoverFocus } from '../ui/social-drawer.js?v=98144298';
import { pressLeavesKeys, reconcileChildren } from '../ui/keyed-nodes.js?v=9ab4de5c';

/** The tabs that are the bottom pane, not a pane above it. */
export const LOCAL_TABS = Object.freeze(['local', 'activity']);

/** PURE: the unread pill's words (ChatArea.as: "∞" above 99), '' for none. */
export function pillText(n) {
  const v = Math.max(0, Math.floor(Number(n) || 0));
  if (!v) return '';
  return v > 99 ? '∞' : String(v);
}

export const NAME_COLOURS = 6;
/** The strip opens only where the 430u column leaves the world its 960 (classic-layout.js railFor). */
export const STRIP_OPEN_MIN_W = 1430;

/** PURE: a name's colour slot, given the names seen so far (a Map name -> slot, added to). */
export function nameSlot(seen, name, n = NAME_COLOURS) {
  const k = String(name || '');
  if (!seen.has(k)) seen.set(k, seen.size % n);
  return seen.get(k);
}

/** I1422: a contact's unread count throbs this often (ContactListActivityCounter.as throb_timer). */
export const THROB_EVERY_MS = 5000;
/** I1423: three flashes, .3 s in and .3 s out each (ContactElement.as ALERT_FLASH_COUNT, ALERT_ANIMATION_TIME). */
export const ARRIVE_MS = 1800;
/** I1423, ours: after your own connection comes back, buddies returning with you light nothing for this long. */
export const ARRIVE_QUIET_MS = 30000;

/**
 * PURE: the animation-delay of each throbbing count, so a strip drawn again (every chat line draws it
 * again) goes on where it was. `since` is a Map key -> when its count began, kept between calls; a key
 * with no count is forgotten. Returns a Map key -> ms.
 */
export function throbDelays(since, keys, now) {
  const has = new Set(keys);
  for (const k of [...since.keys()]) if (!has.has(k)) since.delete(k);
  const out = new Map();
  for (const k of has) {
    if (!since.has(k)) since.set(k, now);
    out.set(k, Math.round(THROB_EVERY_MS - (now - since.get(k))));
  }
  return out;
}

/**
 * PURE: who has just come online (I1423). hello(now) for each connection made, came(msg, now) for each
 * buddy_online, age(id, now) the ms since they lit up, or -1. `connected`: the first hello was missed.
 */
export function createArrivals({ connected = false } = {}) {
  const lit = new Map();
  let met = connected;
  let quietUntil = -Infinity;
  return {
    hello(now) {
      if (met) quietUntil = now + ARRIVE_QUIET_MS;
      met = true;
    },
    came(msg, now) {
      const id = Number(msg?.id) || 0;
      // "quiet": somebody going on and off, or un-blocked: the list changes and nothing is said (buddies.go).
      if (!id || msg.quiet === true || now < quietUntil) return false;
      lit.set(id, now);
      return true;
    },
    age(id, now) {
      const at = lit.get(Number(id));
      if (at === undefined) return -1;
      if (now - at < ARRIVE_MS) return now - at;
      lit.delete(Number(id));
      return -1;
    },
  };
}

/** The client's smallest pane (ChatArea.as 64; RightSideView.as 1195-1235). */
export const PANE_MIN_H = 100;

/** PURE: the upper pane's height for a divider at `y` in a column `h` tall (both px), each pane at least `min`. */
export function dividerHeight(y, h, min = PANE_MIN_H, grip = 13) {
  const hi = Math.max(min, h - min - grip);
  return Math.round(Math.max(min, Math.min(hi, Number(y) || 0)));
}

/** PURE: which panes show: the upper one only online, for a tab that is not Local or Activity. */
export function paneLayout({ online, tab }) {
  const upper = Boolean(online) && !LOCAL_TABS.includes(tab);
  return { upper, lowerOwn: upper, mergeLocal: Boolean(online) && tab === 'local' };
}

/**
 * The lower pane's words said on Local through the drawer's own box and form; what the chat above has typed
 * there and not sent is put back. False when nothing took the words (the game has not started).
 */
export function sayOnLocal(d, { real, form, text }) {
  const draft = real.value;
  d.select('local');
  real.value = text;
  form.requestSubmit();
  const taken = real.value !== text;
  real.value = draft;
  return taken;
}

function el(doc, tag, attrs = {}, text = '') {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

export function installClassicPanes({ doc = globalThis.document, win = globalThis } = {}) {
  const d = win.groddleSocial;
  const dock = doc.getElementById('local-chat-dock');
  if (!d || !dock) return null;
  const online = d.mode === 'online';
  const body = dock.querySelector('.social-body');
  const head = dock.querySelector('.sd-head');
  const title = dock.querySelector('.social-title');
  const log = dock.querySelector('.social-log');
  if (!body || !head || !title || !log) return null;
  const classic = () => uiState().mode === 'classic';
  const added = [];

  // The upper pane's (the drawer's) title row: chevron, the pill, the close.
  const chev = el(doc, 'img', { class: 'classic-pane-chev', src: classicArtUrl('back_arrow'), alt: '' });
  const pill = el(doc, 'span', { class: 'classic-pane-pill', 'aria-hidden': 'true' });
  const close = el(doc, 'button', { type: 'button', class: 'classic-pane-close', 'aria-label': 'Close this chat' });
  close.append(el(doc, 'img', { src: classicArtUrl('chat_close'), alt: '' }));
  close.addEventListener('click', () => d.select('local'));
  head.prepend(chev);
  title.after(pill);
  head.append(close);
  added.push(chev, pill, close);

  // The bottom pane, under another chat: Local Chat / Activity with its own field.
  const lower = el(doc, 'section', { class: 'classic-lower', 'aria-label': 'Local Chat / Activity' });
  const lowerHead = el(doc, 'div', { class: 'classic-lower-head' });
  const lowerPill = el(doc, 'span', { class: 'classic-pane-pill', 'aria-hidden': 'true' });
  lowerHead.append(el(doc, 'img', { class: 'classic-pane-chev', src: classicArtUrl('back_arrow'), alt: '' }), el(doc, 'h2', { class: 'classic-lower-title' }, 'Local Chat / Activity'), lowerPill);
  const lowerLog = el(doc, 'div', { class: 'classic-lower-log social-log', role: 'log', tabindex: '0', 'aria-live': 'polite' });
  const lowerForm = el(doc, 'form', { class: 'classic-lower-form', autocomplete: 'off' });
  // A box that wraps and grows as the drawer's does (js/ui/chat-input.js): Enter says it.
  const lowerInput = el(doc, 'textarea', { class: 'classic-lower-input', rows: '1', maxlength: String(CHAT_MAX_CHARS), 'aria-label': 'Local chat', placeholder: 'Local chat', autocomplete: 'off', 'data-1p-ignore': '', 'data-lpignore': 'true', 'data-bwignore': '', 'data-form-type': 'other' });
  lowerForm.append(lowerInput);
  bindCommandList(lowerInput, { form: lowerForm, win });
  bindChatPicker(lowerInput, { form: lowerForm, win, names: () => (online ? knownNames() : []) });
  bindChatInput(lowerInput, { form: lowerForm, win, room: () => (lower.clientHeight || 0) * 0.5 });
  // Words said here go to Local through the drawer's own field and form (the game's submit handler).
  lowerForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = lowerInput.value.trim();
    const real = doc.getElementById('local-chat-input');
    const form = doc.getElementById('local-chat-form');
    if (!text || !real || !form) return;
    const back = d.tab;
    if (sayOnLocal(d, { real, form, text })) lowerInput.value = '';
    if (back && back !== 'local') d.select(back);
    lowerInput.focus({ preventScroll: true });
  });
  lowerInput.addEventListener('keydown', (e) => {
    if (d.chatTabKey?.(e)) return; // #2014
    e.stopPropagation();
    if (e.key === 'Escape') lowerInput.blur();
  });
  // #1197: under another chat, the / key goes to this pane's field (the client's local_chat.focus()
  // left the active chat open above it, RightSideView.as 120-133); with Local picked, the drawer's own.
  d.setSlashField?.(() => (classic() && paneLayout({ online, tab: d.showing ?? d.tab }).lowerOwn && lower.style.display !== 'none' ? lowerInput : null));
  // The divider: chat_divider.png on its 13 px strip, dragged to share the column between the panes.
  const divider = el(doc, 'div', { class: 'classic-divider', role: 'separator', tabindex: '0', 'aria-orientation': 'horizontal', 'aria-label': 'Resize the chat panes', 'aria-valuemin': String(PANE_MIN_H) });
  const setUpper = (px, save = false) => {
    const h = dock.clientHeight || 0;
    if (!h) return;
    const v = dividerHeight(px, h);
    dock.style.setProperty('--classic-upper-h', `${v}px`);
    divider.setAttribute('aria-valuenow', String(v));
    divider.setAttribute('aria-valuemax', String(Math.max(PANE_MIN_H, h - PANE_MIN_H - 13)));
    if (save) writeUiCache('divider', String(Math.round((v / h) * 1000) / 1000));
  };
  const restoreUpper = () => {
    const f = Number(readUiCache('divider'));
    if (f > 0 && f < 1) setUpper(f * (dock.clientHeight || 0));
  };
  divider.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    divider.setPointerCapture?.(e.pointerId);
    const top = dock.getBoundingClientRect().top;
    const move = (ev) => setUpper(ev.clientY - top - 6);
    const up = (ev) => {
      setUpper(ev.clientY - top - 6, true);
      divider.removeEventListener('pointermove', move);
      divider.removeEventListener('pointerup', up);
      divider.removeEventListener('pointercancel', up);
    };
    divider.addEventListener('pointermove', move);
    divider.addEventListener('pointerup', up);
    divider.addEventListener('pointercancel', up);
  });
  divider.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    e.stopPropagation();
    const now = Number(divider.getAttribute('aria-valuenow')) || (body.getBoundingClientRect().height || 0);
    setUpper(now + (e.key === 'ArrowDown' ? 10 : -10), true);
  });
  // As the drawer's log: selecting words here leaves the arrow keys with the avatar.
  pressLeavesKeys(lowerLog, { doc });
  // #1361: optional Focus follows mouse focuses the Classic lower pane's chat input on hover when visible.
  const onLowerHover = (e) => handleChatHoverFocus(e, {
    input: lowerInput,
    doc,
    win,
    isDragging: () => Boolean(d.isDragging?.()),
    canFocus: () => classic() && lower.style.display !== 'none' && (typeof d.canChat === 'function' ? d.canChat() : true),
  });
  lower.addEventListener('pointerenter', onLowerHover);
  lowerForm.addEventListener('pointerenter', onLowerHover);
  lower.append(divider, lowerHead, lowerLog, lowerForm);
  dock.append(lower);
  added.push(lower);

  // Names: each player's own slot (#709, js/name-colours.js, set by the drawer as data-name-colour),
  // the one their bubble uses (yours only once you picked one, #2240); a name without one, in the order they first speak, as in the 2012 client.
  const seen = new Map();
  function colourNames(scope) {
    for (const b of scope.querySelectorAll('.social-msg:not(.is-mine) > b, .social-msg.is-mine > b[data-name-colour]')) {
      const slot = b.dataset.nameColour ?? String(nameSlot(seen, b.textContent));
      if (b.dataset.classicName !== slot) b.dataset.classicName = slot;
    }
  }

  // The contact strip, opened: the open chats (the rail's own buttons), the buddies, Add Friends.
  const root = doc.documentElement;
  const rail = dock.querySelector('.social-rail');
  const tab = el(doc, 'button', { type: 'button', class: 'classic-strip-tab', 'aria-label': 'Show your contacts', 'aria-expanded': 'false' });
  tab.append(el(doc, 'img', { src: classicArtUrl('chat_toggle_arrow'), alt: '' }));
  const list = el(doc, 'div', { class: 'classic-contacts', 'aria-label': 'Contacts' });
  dock.append(tab);
  rail?.after(list);
  added.push(tab, list);
  const wantsOpen = () => readUiCache('strip') === 'open';
  function applyStrip() {
    const open = classic() && wantsOpen() && (win.innerWidth || 0) >= STRIP_OPEN_MIN_W;
    const was = root.dataset.classicStrip === 'open';
    if (open) root.dataset.classicStrip = 'open';
    else delete root.dataset.classicStrip;
    tab.setAttribute('aria-expanded', String(open));
    tab.setAttribute('aria-label', open ? 'Hide your contacts' : 'Show your contacts');
    tab.style.display = classic() && (win.innerWidth || 0) >= STRIP_OPEN_MIN_W ? '' : 'none';
    list.style.display = open ? '' : 'none';
    if (open) renderContacts();
    // The world gives up (or takes back) the room: the stage measures again.
    if (open !== was && typeof win.Event === 'function') win.dispatchEvent(new win.Event('resize'));
  }
  tab.addEventListener('click', () => {
    writeUiCache('strip', wantsOpen() ? 'closed' : 'open');
    applyStrip();
  });
  win.addEventListener?.('resize', () => { if (classic()) applyStrip(); });
  const clock = () => win.performance?.now?.() ?? Date.now();
  let arrivals = null;
  let heard = null;
  /** I1423: hear the buddies come online, once the session is there (js/features/buddies-feature.js). */
  function hearBuddies() {
    const client = win.groddleBuddies?.client;
    if (!client?.on || client === heard) return;
    heard = client;
    arrivals = createArrivals({ connected: client.state === 'online' });
    client.on('hello', () => arrivals.hello(clock()));
    client.on('msg:buddy_online', (msg) => {
      if (arrivals.came(msg, clock()) && root.dataset.classicStrip === 'open') renderContacts();
    });
  }
  const throbSince = new Map();
  /** I1422: each unread count on the strip throbs from when it began. */
  function throb() {
    const badges = new Map();
    for (const b of rail?.querySelectorAll('.social-rail-btn[data-social-rail-tab] .sd-badge:not(.is-quiet)') || []) badges.set(b.parentElement.dataset.socialRailTab, b);
    for (const [k, ms] of throbDelays(throbSince, badges.keys(), clock())) {
      const b = badges.get(k);
      // A count already throbbing keeps its own time: only one just drawn is placed.
      if (!b.style.animationDelay) b.style.animationDelay = `${ms}ms`;
    }
  }
  function renderContacts() {
    const rows = [];
    const data = (() => { try { return win.groddleBuddies?.drawerView?.() || null; } catch { return null; } })();
    if (!online || !data) {
      // Solo (ContactList.as 199-226): the client's empty state.
      rows.push(el(doc, 'p', { class: 'classic-contacts-empty' }, 'Playing with friends is much more fun.'));
      const find = el(doc, 'a', { class: 'classic-contacts-find', href: 'play/online/' }, 'Find your friends');
      rows.push(find);
    } else {
      const on = data.rows.filter((r) => r.online);
      const off = data.rows.filter((r) => !r.online);
      const ul = el(doc, 'ul', { class: 'classic-contacts-list' });
      for (const r of on) {
        const li = el(doc, 'li', { class: r.afk ? 'is-online is-afk' : 'is-online', title: r.where });
        const age = arrivals ? arrivals.age(r.id, clock()) : -1;
        if (age >= 0) {
          li.classList.add('is-arriving');
          li.style.animationDelay = `${-Math.round(age)}ms`;
        }
        const label = r.name.length > 15 ? `${r.name.slice(0, 15)}...` : r.name;
        const b = el(doc, 'button', { type: 'button' }, r.afk ? `${label} (AFK)` : label);
        b.addEventListener('click', () => d.select('buddies'));
        li.append(b);
        ul.append(li);
      }
      rows.push(ul);
      if (off.length) rows.push(el(doc, 'p', { class: 'classic-contacts-offline' }, `Offline contacts (${off.length})`));
    }
    const add = el(doc, 'button', { type: 'button', class: 'classic-contacts-add' }, 'Add Friends');
    add.addEventListener('click', () => { if (online) d.select('buddies'); else win.location.assign('play/online/'); });
    rows.push(add);
    list.replaceChildren(...rows);
    // The list starts under the strip's own rows (the open chats).
    const h = `${Math.round(rail?.offsetHeight || 0)}px`;
    if (list.style.getPropertyValue('--classic-rail-h') !== h) list.style.setProperty('--classic-rail-h', h);
  }

  let busy = false;
  // Your own line brings this pane to its end too (report #171, the drawer's ownSaid).
  let ownSeen = d.ownSaid?.n || 0;
  function sync() {
    if (busy || !classic()) return;
    busy = true;
    try {
      // What the drawer shows: a conversation opened from its Chats list, else its tab.
      const tab = d.showing ?? d.tab;
      const layout = paneLayout({ online, tab });
      dock.dataset.classicUpper = layout.upper ? 'on' : 'off';
      // The upper pane's title is its chat's name; the bottom pane is Local Chat / Activity.
      const name = layout.upper ? d.label(tab) : 'Local Chat / Activity';
      if (title.dataset.classicTitle !== name) title.dataset.classicTitle = name;
      close.style.display = layout.upper ? '' : 'none';
      const up = layout.upper ? d.unread(tab) : d.unread('local') + d.unread('activity');
      pill.textContent = pillText(up);
      pill.style.display = pill.textContent ? '' : 'none';
      const wasShown = lower.style.display !== 'none';
      lower.style.display = layout.lowerOwn ? '' : 'none';
      if (layout.lowerOwn && !wasShown) restoreUpper();
      if (layout.lowerOwn) {
        const atEnd = lowerLog.scrollHeight - lowerLog.scrollTop - lowerLog.clientHeight < 24;
        // Only the rows that changed: a selection in this pane stays (js/ui/keyed-nodes.js).
        reconcileChildren(lowerLog, d.logNodes(LOCAL_TABS, { cache: 'classic-lower' }));
        const own = d.ownSaid || { n: 0, id: '' };
        const mine = own.n !== ownSeen && LOCAL_TABS.includes(own.id);
        ownSeen = own.n;
        if (atEnd || mine) lowerLog.scrollTop = lowerLog.scrollHeight;
        lowerPill.textContent = pillText(d.unread('local') + d.unread('activity'));
        lowerPill.style.display = lowerPill.textContent ? '' : 'none';
        const street = (doc.getElementById('street-name')?.textContent || '').split('·')[0].trim();
        lowerInput.placeholder = street && street !== '…' ? `Say something on ${street}` : 'Local chat';
      }
      // Local picked online: its pane is Local's lines and the Activity log together (the drawer draws
      // them through setLogSource below, so its log is drawn once a change, keeping a selection).
      colourNames(log);
      if (layout.lowerOwn) colourNames(lowerLog);
      hearBuddies();
      throb();
      if (root.dataset.classicStrip === 'open') renderContacts();
    } finally {
      busy = false;
    }
  }
  d.onRender(sync);
  d.onTab(sync);
  // Local picked online, under Classic: the drawer's log is Local's lines and the Activity log together.
  d.setLogSource?.((id) => (classic() && paneLayout({ online, tab: id }).mergeLocal ? d.logNodes(LOCAL_TABS, { cache: 'log' }) : null));

  const show = (state) => {
    const on = state.mode === 'classic';
    for (const n of added) n.style.display = on ? '' : 'none';
    applyStrip();
    if (on) {
      // The drawer's log follows the skin (Local alone, or Local and Activity together).
      d.refresh?.();
      sync();
    } else {
      delete dock.dataset.classicUpper;
      d.refresh?.();
    }
  };
  onUiModeChange(show);
  show(uiState());
  return { sync };
}
