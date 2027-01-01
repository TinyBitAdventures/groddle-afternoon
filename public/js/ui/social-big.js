/**
 * LARGE SOCIAL (I1392, Austin 2026-12-31): Social as big as the window, with your street still in it. Some players come
 * to talk more than to play; the website's chat page has no street, so here the street stays, live, and you with it.
 *
 * The street follows the chat you pick: large across the top for Local (the people talking are on it), small in the
 * top right corner for every other chat, with Local open beside it. It always holds the top right, so it only grows
 * and shrinks and the way back never moves. A button on the street makes it smaller or bigger, kept on this device
 * once for Local and once for the other chats.
 *
 * Three shapes (bigShape): `wide` (a list of the chats, the chat, a second chat beside it), `stack` (an upright phone or
 * a narrow window: the street over the drawer as it is, tabs and all) and `side` (a phone held sideways: the drawer
 * at the left, the street at the right).
 *
 * Computers: the button in Social's head, or J; J, Esc or Back to the game leave. A phone has no button: opening Social
 * is this view (it covered the street before), and closing it, Game on the street, or the street's edge dragged down
 * goes back.
 *
 * What it is made of: #game-root (the street) takes a box, and the drawer (js/ui/social-drawer.js), which stays the one
 * owner of the chats and the keys, takes the rest of the window (style.css LARGE SOCIAL). Nothing is moved in the page
 * and the game never stops. What the game opens (a vendor, a badge, the Map, a quest) opens over it, over the whole window,
 * and nothing under it moves (Austin 2026-12-31: it bounced to the game and back); a loading screen fills the street's box.
 * Only what is played in the street itself takes the whole window (Decorate, Camera Mode, a race or a quest room: `busy`),
 * and this view comes back after.
 *
 * Your Glitch sits down as you switch (Austin 2026-12-31), so others see you are there to talk, and energy stops
 * falling while you stay put (rests); walk, jump or do something on the street and it falls as usual.
 *
 * Online and Modern only: solo has nobody to talk to, and Classic keeps its chats beside the world already.
 *
 * QA: html data-social-big (wide | stack | side), data-big-street (large | small), canvas data socialBig, socialBigRests.
 */
import { withoutBoldMarks } from '../chat-style.js?v=6bae024a';
import { CHAT_MAX_CHARS, bindChatInput } from './chat-input.js?v=230c3a36';
import { bindCommandList } from './command-list.js?v=d3ab68ba';
import { bindChatPicker } from './chat-picker.js?v=3d4b04e5';
import { pressLeavesKeys, reconcileChildren } from './keyed-nodes.js?v=9ab4de5c';
import { followEnd } from './follow-end.js?v=eab8cf24';
import { WORLD_SELECTOR } from './focus-return.js?v=da190597';
import { handleChatHoverFocus } from './social-drawer.js?v=2e0e65d7';

export const BIG_KEY = 'j';
export const STREET_SIZE_KEY = 'bigSocialStreet';
/** Standing still this long, you are here to talk again and energy rests. */
export const REST_AFTER_MS = 10_000;

export const BIG_TEXT = Object.freeze({
  open: 'Make Social large',
  openTip: 'Social fills the screen, your street stays (J)',
  back: 'Back to the game',
  backShort: 'Game',
  smaller: 'Make the street smaller',
  bigger: 'Make the street bigger',
  swap: (name) => `Make ${name} the large one`,
  rests: 'Your energy rests while you stay put.',
  here: 'Here with you',
  list: 'Chats',
  everyone: 'Everyone',
  buddies: 'Buddies online',
  more: 'Everything else',
  find: 'Find a chat',
  buddyChat: 'Chat with buddies',
  street: 'Your street',
  edge: 'Drag down to go back to the game',
});

const px = (n) => Math.round(Number(n) || 0);

/** PURE: which shape a window takes. */
export function bigShape({ width, height, phone = false }) {
  if (phone && width > height) return 'side';
  if (phone || width < 960) return 'stack';
  return height < 460 ? 'side' : 'wide';
}

/**
 * PURE: where the street goes, in CSS px of the window, and the widths of what stands round it. `large`: the street's
 * size; `keys`: what a phone's keyboard leaves over it ({ top, height }), or null; `safeTop`: its status bar (an iPad's too).
 */
export function bigLayout({ width: W, height: H, phone = false, large = true, keys = null, safeTop = 0 }) {
  const shape = bigShape({ width: W, height: H, phone });
  const top = keys ? px(keys.top) : 0;
  const room = keys ? px(keys.height) : H;
  if (shape === 'side') {
    const list = px(Math.min(400, W * 0.5));
    return { shape, street: { left: list, top: 0, width: W - list, height: H }, chat: { left: 0, top, width: list, height: room } };
  }
  if (shape === 'stack') {
    const strip = Math.min(140, px(H * 0.22));
    let h = large ? px(H * 0.4) : strip;
    // Typing, the lines and the box come first; with hardly any room there is no street at all.
    if (keys) h = room < 300 ? 0 : Math.min(116, px(room * 0.3));
    else h += px(safeTop);
    return { shape, street: { left: 0, top, width: W, height: h }, chat: { left: 0, top: top + h, width: W, height: room - h } };
  }
  const list = W <= 1180 ? 220 : 264;
  const side = W <= 1180 ? 320 : 380;
  // An iPad's status bar lies over the page's top too (#2299): the street goes up behind it, nothing to press does.
  const bar = px(safeTop);
  const band = px(Math.max(200, Math.min(430, H * 0.37))) + bar;
  const street = large
    ? { left: list, top: 0, width: W - list, height: band }
    : { left: W - side + 10, top: 10 + bar, width: side - 20, height: 210 };
  return { shape, street, chat: { left: 0, top: 0, width: W, height: H }, list, side, pad: large ? { main: band, side: band } : { main: bar, side: 230 + bar } };
}

/** PURE: what letting go of the street's edge at `y` does on a phone: 'game', 'large' or 'small'. */
export function dropOf(y, H) {
  if (y > H * 0.56) return 'game';
  return y < H * 0.3 ? 'small' : 'large';
}

/** PURE: whether energy rests in the large view: you sit, or have stood still a while, doing nothing. */
export function restsNow({ on, seated = false, busy = false, stillMs = 0 }) {
  return Boolean(on) && !busy && (seated || stillMs >= REST_AFTER_MS);
}

/** The street's size for Local and for the other chats, kept on this device: { get(local), set(local, large) }. */
export function createStreetSizes(storage) {
  let v = { local: true, other: false };
  try {
    const kept = JSON.parse(storage?.getItem(STREET_SIZE_KEY) || 'null');
    if (kept && typeof kept === 'object') v = { local: kept.local !== false, other: kept.other === true };
  } catch { /* blocked storage: as it starts */ }
  return {
    get: (local) => (local ? v.local : v.other),
    set(local, large) {
      v = { ...v, [local ? 'local' : 'other']: Boolean(large) };
      try { storage?.setItem(STREET_SIZE_KEY, JSON.stringify(v)); } catch { /* this page only */ }
    },
  };
}

/**
 * PURE: the list's parts: [{ id, title, rows: [chat id] }]. `chats` is the drawer's chatList() (its sections);
 * the public channels stand with Local and Global Chat, Activity and Buddies last.
 */
export function listParts(chats, { buddies = [] } = {}) {
  const of = (test) => (chats || []).filter(test).flatMap((s) => s.rows.map((r) => r.id));
  return [
    { id: 'everyone', title: BIG_TEXT.everyone, rows: ['local', 'global', ...of((s) => s.id !== 'groups' && s.id !== 'private')] },
    { id: 'groups', title: 'Groups', rows: of((s) => s.id === 'groups') },
    { id: 'private', title: 'Private', rows: of((s) => s.id === 'private') },
    { id: 'buddies', title: BIG_TEXT.buddies, rows: [], buddies },
    { id: 'more', title: '', rows: ['buddies', 'activity'] },
  ].filter((p) => p.rows.length || p.buddies?.length);
}

const ICON = (d) => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const GROW = ICON('M12 3.500h4.500V8M8 16.500H3.500V12M16.500 3.500l-5 5M3.500 16.500l5-5');
const LEAVE = ICON('M9 4 3 10l6 6M3.500 10H17');
const SHRINK = ICON('M16.500 3.500 12 8m0-4v4h4M3.500 16.500 8 12m0 4v-4H4');

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

/**
 * Mounts it over the drawer. `started()` the game runs and chat is there; `busy()` the street needs the whole window;
 * `windowOpen()` a window lies over it all, so J and Esc are that window's; `packWindow()` one that works with the pack;
 * `phone` a phone (html.touch-phone); `modern()` the Modern interface; `body()` your Glitch now
 * ({ x, y, seated, acting }) or null; `sit()` sits them down.
 */
export function mountSocialBig({ root, drawer, storage = null, phone = false, modern = () => true, started = () => true, busy = () => false, windowOpen = () => false, packWindow = () => false, body = () => null, sit = () => {}, safeTop = () => 0, setData = () => {}, win = globalThis }) {
  if (!root || !drawer || drawer.mode !== 'online') return null;
  const doc = document;
  const html = doc.documentElement;
  const dock = drawer.root;
  const panel = dock.querySelector('.social-body');
  const head = dock.querySelector('.sd-head');
  const title = dock.querySelector('.social-title');
  const log = dock.querySelector('[data-social-log]');
  const input = doc.getElementById('local-chat-input');
  const sizes = createStreetSizes(storage);

  /** Asked for (it waits, behind a window, until the window closes), and on the screen now. */
  let wanted = false;
  let shown = '';
  let wasOpen = true;
  let other = 'global';
  let laid = '';
  let lookedAt = -Infinity;
  let drawnAt = -Infinity;
  let joinedAt = -Infinity;
  let last = null;
  let movedAt = win.performance.now();
  let rests = false;

  const focusWorld = () => doc.querySelector(WORLD_SELECTOR)?.focus?.({ preventScroll: true });
  const front = () => drawer.showing;
  const isLocal = () => front() === 'local';
  const large = () => sizes.get(isLocal());
  const streetName = () => (doc.getElementById('street-name')?.textContent || '').split('·')[0].trim();

  // —— What the page gains ——
  const press = (b, fn) => {
    // As everywhere in the drawer: a click leaves the keyboard where it was.
    b.addEventListener('pointerdown', (e) => { if (e.button === 0) e.preventDefault(); });
    b.addEventListener('click', fn);
    return b;
  };
  const openBtn = press(el('button', { type: 'button', class: 'social-x big-open', 'data-social-big-open': '', 'aria-label': BIG_TEXT.open, title: BIG_TEXT.openTip, 'aria-keyshortcuts': 'J' }), () => set(true));
  openBtn.innerHTML = GROW;
  head.insertBefore(openBtn, head.querySelector('[data-social-collapse]'));
  const mainNote = el('span', { class: 'big-note' });
  title.after(mainNote);

  const list = el('nav', { class: 'big-list', 'aria-label': BIG_TEXT.list });
  const backBtn = press(el('button', { type: 'button', class: 'big-back', 'data-social-big-back': '', 'aria-keyshortcuts': 'J' }), () => set(false));
  backBtn.innerHTML = LEAVE;
  backBtn.append(el('span', {}, BIG_TEXT.back), el('kbd', { 'aria-hidden': 'true' }, 'J'));
  const rows = el('div', { class: 'big-rows' });
  const restNote = el('p', { class: 'big-rests', hidden: true }, BIG_TEXT.rests);
  list.append(backBtn, rows, restNote);

  const side = el('section', { class: 'big-side' });
  const sideTitle = el('h2', { class: 'big-side-title' });
  const sideNote = el('span', { class: 'big-note' });
  const swapBtn = press(el('button', { type: 'button', class: 'social-x', 'data-social-big-swap': '' }), () => pick(isLocal() ? other : 'local'));
  swapBtn.innerHTML = GROW;
  const sideHead = el('div', { class: 'big-side-head' });
  sideHead.append(sideTitle, sideNote, swapBtn);
  const sideLog = el('div', { class: 'big-side-log social-log', role: 'log', tabindex: '0', 'aria-live': 'polite', 'data-social-big-log': '' });
  const sideForm = el('form', { class: 'big-side-form', autocomplete: 'off' });
  const sideInput = el('textarea', { class: 'big-side-input', rows: '1', name: 'search-chat-2', maxlength: String(CHAT_MAX_CHARS), autocomplete: 'off', 'data-social-big-input': '', 'data-1p-ignore': '', 'data-lpignore': 'true', 'data-bwignore': '', 'data-form-type': 'other' });
  const sideSend = el('button', { type: 'submit', class: 'social-send', 'aria-label': 'Send', title: 'Send' });
  sideSend.innerHTML = ICON('M3.500 10 16.500 4l-4 12-2.500-5z');
  sideForm.append(sideInput, sideSend);
  side.append(sideHead, sideLog, sideForm);
  dock.append(list, side);

  // On the street itself: its name, the size button, and on a phone the way back and the edge to drag.
  const over = el('div', { class: 'big-street' });
  const place = el('div', { class: 'big-place' });
  const placeName = el('strong');
  const placeHere = el('span');
  place.append(placeName, placeHere);
  const gameBtn = press(el('button', { type: 'button', class: 'big-game', 'aria-label': BIG_TEXT.back }), () => set(false));
  gameBtn.innerHTML = LEAVE;
  gameBtn.append(el('span', {}, BIG_TEXT.backShort));
  const sizeBtn = press(el('button', { type: 'button', class: 'big-size', 'data-social-big-size': '' }), () => {
    sizes.set(isLocal(), !large());
    sync(true);
    // Pressed on the street with nothing half typed: the keys walk you again (Riscy 2027-01-01: "my avatar and game has frozen").
    const box = doc.activeElement;
    if (!phone && (box === input || box === sideInput) && !box.value.trim()) focusWorld();
  });
  const edge = el('div', { class: 'big-edge', title: BIG_TEXT.edge });
  over.append(place, gameBtn, sizeBtn, edge);
  root.append(over);

  // —— The second chat's box ——
  bindCommandList(sideInput, { form: sideForm, win });
  bindChatPicker(sideInput, { form: sideForm, win, names: () => drawer.callable() });
  bindChatInput(sideInput, { form: sideForm, win, room: () => (side.clientHeight || 0) * 0.4 });
  sideForm.addEventListener('submit', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const text = sideInput.value.trim();
    if (!text || !drawer.sayIn(sideId(), text)) return;
    sideInput.value = '';
    sideInput.dispatchEvent(new win.Event('input'));
    sideInput.focus({ preventScroll: true });
  });
  sideInput.addEventListener('keydown', (e) => {
    if (drawer.chatTabKey(e)) return;
    e.stopPropagation();
    if (e.key === 'Escape') sideInput.blur();
  });
  pressLeavesKeys(sideLog, { doc });
  // #1361: with Focus follows mouse on, each of the two chats takes the keys as the pointer comes to it.
  side.addEventListener('pointerenter', (e) => handleChatHoverFocus(e, { input: sideInput, doc, win, canFocus: () => shown === 'wide' && !sideForm.hidden }));
  const sideEnd = followEnd(sideLog);
  drawer.bindChatRows(rows);

  /** The chat at the side: the last other one while Local is in front, else Local. */
  const sideId = () => (isLocal() ? (drawer.has(other) ? other : 'global') : 'local');

  /** What you had begun to type stays with its chat: with two boxes on the screen a half line must never go elsewhere. */
  const drafts = new Map();
  let boxOf = { main: '', side: '' };
  function keepDrafts() {
    const now = { main: front(), side: shown === 'wide' ? sideId() : '' };
    for (const [k, box] of [['main', input], ['side', sideInput]]) if (boxOf[k] && boxOf[k] !== now[k]) drafts.set(boxOf[k], box.value);
    for (const [k, box] of [['main', input], ['side', sideInput]]) {
      if (now[k] === boxOf[k]) continue;
      // As the view opens, the box holds what was typed for the chat in front.
      if (boxOf[k] || k === 'side' || !box.value) {
        box.value = drafts.get(now[k]) || '';
        box.dispatchEvent(new win.Event('input', { bubbles: true }));
      }
      drafts.delete(now[k]);
    }
    boxOf = now;
  }

  function pick(id) {
    drawer.select(id);
    if (!phone) focusBox();
  }
  function focusBox() {
    if (input && !input.closest('[hidden]')) input.focus({ preventScroll: true });
    else if (drawer.root.contains(doc.activeElement)) doc.activeElement.blur?.();
  }

  // —— Drawing ——
  const hereWords = () => {
    const p = drawer.presence();
    return p ? `${p.here + 1} here` : '';
  };
  const lineOf = (l) => (l ? `${l.note ? '' : `${l.mine ? 'You' : l.name || 'Someone'}: `}${withoutBoldMarks(l.text || '')}`.replace(/\s+/g, ' ').slice(0, 80) : '');

  let listDrawn = '';
  function drawList() {
    const secs = drawer.chatList();
    const info = new Map(secs.flatMap((s) => s.rows).map((r) => [r.id, r]));
    const buddies = (win.groddleBuddies?.drawerView?.()?.rows || []).filter((r) => r.online).slice(0, 12);
    const word = (id) => {
      if (id === 'local') return { label: streetName() || 'Local', sub: hereWords() || 'Your street' };
      if (id === 'buddies') return { label: 'Buddies', sub: 'All of them, and where they are' };
      if (id === 'activity') return { label: 'Activity', sub: 'What happened in the game' };
      const r = info.get(id);
      return r ? { label: r.label, sub: r.last || r.note, muted: r.muted } : { label: drawer.label(id), sub: lineOf(drawer.lines(id).at(-1)) };
    };
    const now = front();
    const data = listParts(secs, { buddies }).map((p) => ({
      id: p.id,
      title: p.title,
      rows: p.rows.map((id) => ({ id, ...word(id), n: id === now ? 0 : drawer.unread(id), on: id === now, open: id === sideId() })),
      buddies: (p.buddies || []).map((b) => ({ id: b.id, name: b.name, where: b.where, afk: Boolean(b.afk) })),
    }));
    const key = JSON.stringify(data);
    if (key === listDrawn) return;
    listDrawn = key;
    const focused = rows.contains(doc.activeElement) ? doc.activeElement.dataset.socialChat : null;
    const top = rows.scrollTop;
    rows.replaceChildren(...data.map((p) => {
      const box = el('div', { class: 'big-part', role: 'group', 'aria-label': p.title || BIG_TEXT.more });
      if (p.title) box.append(el('h3', {}, p.title));
      for (const r of p.rows) {
        const b = press(el('button', { type: 'button', class: `big-row${r.on ? ' is-on' : ''}${r.muted ? ' is-muted' : ''}`, 'data-social-chat': r.id, 'aria-current': r.on ? 'true' : false, 'aria-label': [r.label, r.sub, r.n ? `${r.n} new` : ''].filter(Boolean).join(', ') }), () => pick(r.id));
        const words = el('span', { class: 'big-row-words' });
        words.append(el('b', {}, r.label), el('small', {}, r.sub));
        b.append(drawer.chatPicture(r.id) || el('span'), words);
        if (r.n) b.append(el('span', { class: r.muted ? 'sd-badge is-quiet' : 'sd-badge', 'aria-hidden': 'true' }, r.n > 99 ? '99+' : String(r.n)));
        box.append(b);
      }
      for (const r of p.buddies) {
        const b = el('button', { type: 'button', class: 'big-row', 'data-big-buddy': String(r.id), 'aria-haspopup': 'menu' });
        const words = el('span', { class: 'big-row-words' });
        words.append(el('b', {}, r.name), el('small', {}, r.afk ? `Away · ${r.where}` : r.where));
        b.append(drawer.playerPicture({ id: r.id, name: r.name }, { nodes: buddyFaceNodes }), words);
        press(b, (e) => drawer.openPlayer(r.id, r.name, b, { at: e.detail ? { x: e.clientX, y: e.clientY } : null, keys: e.detail === 0, find: () => (b.isConnected ? b : rows.querySelector(`[data-big-buddy="${Number(r.id)}"]`)) }));
        box.append(b);
      }
      if (p.id === 'more') {
        const more = el('div', { class: 'big-more' });
        const find = press(el('button', { type: 'button', class: 'social-chip' }, BIG_TEXT.find), () => win.groddleGroups?.openPanel?.());
        const chat = press(el('button', { type: 'button', class: 'social-chip' }, BIG_TEXT.buddyChat), () => win.groddleGroups?.buddyChat?.(0, chat));
        more.append(find, chat);
        box.append(more);
      }
      return box;
    }));
    rows.scrollTop = top;
    if (focused) rows.querySelector(`[data-social-chat="${win.CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }
  const buddyFaceNodes = new Map();

  let sideDrawn = '';
  let ownSeen = drawer.ownSaid.n;
  function drawSide() {
    const id = sideId();
    const local = id === 'local';
    const name = local ? BIG_TEXT.here : drawer.label(id);
    sideTitle.textContent = name;
    sideNote.textContent = local ? streetName() : '';
    side.setAttribute('aria-label', local ? 'Local chat' : name);
    const swap = BIG_TEXT.swap(local ? 'Local' : name);
    if (swapBtn.title !== swap) {
      swapBtn.title = swap;
      swapBtn.setAttribute('aria-label', swap);
    }
    const can = drawer.typable(id);
    if (sideInput.disabled === can) sideInput.disabled = !can;
    sideForm.hidden = !can;
    const hint = local ? `Say something${streetName() ? ` on ${streetName()}` : ''}` : `Message ${name}`;
    if (sideInput.placeholder !== hint) {
      sideInput.placeholder = hint;
      sideInput.setAttribute('aria-label', local ? 'Local chat' : name);
    }
    const fresh = sideDrawn !== id;
    sideDrawn = id;
    const own = drawer.ownSaid;
    const mine = own.n !== ownSeen && own.id === id;
    ownSeen = own.n;
    const atEnd = fresh || mine || sideEnd.held() || sideLog.scrollHeight - sideLog.scrollTop - sideLog.clientHeight < 24;
    const nodes = drawer.logNodes([id], { cache: 'big-side' });
    reconcileChildren(sideLog, nodes.length ? nodes : [el('p', { class: 'social-empty' }, 'Nobody has said anything here yet.')]);
    if (atEnd) sideLog.scrollTop = sideLog.scrollHeight;
    sideEnd.note();
  }

  /** In the large chat each line has its speaker's picture (kept on the row; style.css shows it only there). */
  function dressLines() {
    const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
    const me = Number(win.groddleRealtime?.client?.me?.id) || 0;
    let added = false;
    for (const p of log.querySelectorAll('.social-msg[data-by]:not(.has-face)')) {
      const id = Number(p.dataset.by) || (p.classList.contains('is-mine') ? me : 0);
      const b = p.querySelector(':scope > b');
      const face = drawer.playerPicture({ id, name: p.classList.contains('is-mine') ? win.groddleRealtime?.client?.me?.name || 'You' : b?.textContent || '?' }, { nodes: new Map(), className: 'big-face' });
      p.prepend(face);
      p.classList.add('has-face');
      added = true;
    }
    if (added && atEnd) log.scrollTop = log.scrollHeight;
  }

  function drawStreet() {
    const name = streetName();
    if (placeName.textContent !== name) placeName.textContent = name;
    const here = hereWords();
    if (placeHere.textContent !== here) placeHere.textContent = here;
    const words = large() ? BIG_TEXT.smaller : BIG_TEXT.bigger;
    if (sizeBtn.title !== words) {
      sizeBtn.innerHTML = large() ? SHRINK : GROW;
      sizeBtn.title = words;
      sizeBtn.setAttribute('aria-label', words);
    }
  }

  function draw() {
    if (!shown || drawer.saying) return;
    keepDrafts();
    drawStreet();
    const name = isLocal() ? streetName() || 'Local' : drawer.label(front());
    const wide = shown === 'wide';
    const want = wide ? name : 'Social';
    if (title.textContent !== want) title.textContent = want;
    const p = drawer.presence();
    const note = !wide ? '' : isLocal() ? hereWords() : front() === 'global' && /\d+ online$/.exec(p?.label || '')?.[0] || '';
    if (mainNote.textContent !== note) mainNote.textContent = note;
    dressLines();
    if (!wide) return;
    drawList();
    drawSide();
  }

  // —— Laying out ——
  let safe = { at: '', top: 0 };
  const VARS = ['street-l', 'street-t', 'street-w', 'street-h', 'chat-l', 'chat-t', 'chat-w', 'chat-h', 'list-w', 'side-w', 'main-pad', 'side-pad'];
  function layout() {
    const cs = html.style;
    const kbd = phone && html.classList.contains('kbd-up') && dock.contains(doc.activeElement)
      ? { top: parseFloat(cs.getPropertyValue('--kbd-top')) || 0, height: parseFloat(cs.getPropertyValue('--kbd-h')) || 0 } : null;
    const size = `${win.innerWidth} ${win.innerHeight}`;
    if (size !== safe.at) safe = { at: size, top: safeTop() };
    const at = bigLayout({ width: win.innerWidth, height: win.innerHeight, phone, large: large(), keys: kbd?.height ? kbd : null, safeTop: safe.top });
    // The street lies on the page and the chat on the window: where iOS scrolled the page for the keyboard, the chat's top is that much less.
    const v = { 'street-l': at.street.left, 'street-t': at.street.top, 'street-w': at.street.width, 'street-h': at.street.height, 'chat-l': at.chat.left, 'chat-t': at.chat.top - (kbd ? px(win.scrollY) : 0), 'chat-w': at.chat.width, 'chat-h': at.chat.height, 'list-w': at.list || 0, 'side-w': at.side || 0, 'main-pad': at.pad?.main || 0, 'side-pad': at.pad?.side || 0 };
    const key = JSON.stringify([at.shape, v, large(), Boolean(kbd)]);
    if (key === laid) return;
    laid = key;
    for (const [k, n] of Object.entries(v)) cs.setProperty(`--big-${k}`, `${n}px`);
    html.dataset.bigStreet = large() ? 'large' : 'small';
    html.toggleAttribute('data-big-typing', Boolean(kbd));
    if (shown !== at.shape) {
      shown = at.shape;
      html.dataset.socialBig = shown;
      setData('socialBig', shown);
    }
    // The canvas, the notices and the pack measure themselves again.
    win.dispatchEvent(new win.Event('resize'));
  }

  function sync(now = false) {
    const on = wanted && modern() && started() && !(busy());
    if (on) {
      if (!drawer.isOpen()) {
        // Closed by somebody else (its arrow, another sheet on a phone): that is the way back too.
        if (shown) { set(false); return; }
        drawer.present(true);
      }
      const was = shown;
      if (now) laid = '';
      layout();
      html.toggleAttribute('data-big-pack', packWindow());
      if (!was) html.dataset.socialBig = shown;
      const beside = shown === 'wide' ? sideId() : '';
      drawer.beside(beside, sideInput);
      // Global Chat is joined by picking it; at the side nobody picks it.
      const t = win.performance.now();
      if (beside === 'global' && !drawer.typable('global') && t - joinedAt > 15_000) {
        joinedAt = t;
        drawer.join('global');
      }
      // The drawer's own drawing brings ours (onRender); the rest, who is about and the street's name, once a second.
      if (now || !was || t - drawnAt > 1000) {
        drawnAt = t;
        draw();
      }
    } else if (shown) leave();
  }

  function leave() {
    if (boxOf.side) drafts.set(boxOf.side, sideInput.value);
    boxOf = { main: '', side: '' };
    shown = '';
    laid = '';
    sideDrawn = '';
    delete html.dataset.socialBig;
    delete html.dataset.bigStreet;
    delete html.dataset.bigTyping;
    delete html.dataset.bigPack;
    for (const k of VARS) html.style.removeProperty(`--big-${k}`);
    title.textContent = 'Social';
    mainNote.textContent = '';
    drawer.beside('');
    setData('socialBig', '');
    win.dispatchEvent(new win.Event('resize'));
  }

  /** On or off by the player. */
  function set(on, { keys = !phone } = {}) {
    on = Boolean(on);
    if (on === wanted) return false;
    if (on && (!modern() || !started() || busy())) return false;
    if (on) {
      wasOpen = drawer.isOpen();
      wanted = true;
      movedAt = win.performance.now();
      if (!isLocal() && drawer.typable(front())) other = front();
      sit();
      sync(true);
      if (keys) focusBox();
    } else {
      wanted = false;
      if (shown) leave();
      // A phone's Social closes; a computer's goes back to how it stood.
      if (phone) drawer.close();
      else if (!wasOpen) drawer.present(false);
      if (dock.contains(doc.activeElement)) doc.activeElement.blur?.();
      focusWorld();
    }
    return true;
  }

  // —— The street's edge, on a phone ——
  {
    let from = null;
    edge.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      from = { y: e.clientY, h: root.getBoundingClientRect().height, dy: 0 };
      edge.setPointerCapture?.(e.pointerId);
      html.toggleAttribute('data-big-drag', true);
    });
    edge.addEventListener('pointermove', (e) => {
      if (!from) return;
      // The chat follows the finger; the street is sized once, on letting go.
      from.dy = e.clientY - from.y;
      dock.style.setProperty('translate', `0 ${Math.round(from.dy)}px`);
    });
    const end = (e) => {
      if (!from) return;
      const { h, dy } = from;
      from = null;
      dock.style.removeProperty('translate');
      html.toggleAttribute('data-big-drag', false);
      if (e.type === 'pointercancel' || Math.abs(dy) < 12) return;
      const to = dropOf(h + dy, win.innerHeight);
      if (to === 'game') set(false);
      else {
        sizes.set(isLocal(), to === 'large');
        sync(true);
      }
    };
    edge.addEventListener('pointerup', end);
    edge.addEventListener('pointercancel', end);
  }

  // —— Keys ——
  win.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (e.target?.matches?.('input, textarea, select, [contenteditable="true"]')) return;
    if (String(e.key).toLowerCase() === BIG_KEY && !windowOpen()) {
      if (set(!wanted)) e.preventDefault();
    }
  });
  // Esc with nothing else to close. Asked before the game's own Esc closes a menu, so that Esc only closes the menu.
  win.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !shown || dock.contains(e.target) || drawer.threads?.current || windowOpen()) return;
    const open = [...doc.querySelectorAll('[role="menu"], [role="dialog"], [role="listbox"], .verb-menu')].some((m) => !m.hidden && m.getClientRects().length && win.getComputedStyle(m).visibility !== 'hidden');
    if (open || e.target?.matches?.('input, textarea')) return;
    e.preventDefault();
    e.stopPropagation();
    set(false);
  }, true);

  drawer.onTab((id) => {
    if (drawer.saying) return;
    if (id !== 'local' && drawer.typable(id)) other = id;
    if (shown) sync();
  });
  drawer.onRender(() => { if (shown) draw(); });
  win.addEventListener('resize', () => { if (shown) layout(); });
  for (const ev of ['focusin', 'focusout']) dock.addEventListener(ev, () => { if (shown && phone) win.setTimeout(() => shown && layout(), 0); });

  /** Moved or did something? Then energy falls as usual for a little while. */
  function watchBody(now) {
    const b = body();
    if (!b) return;
    const moved = last && (Math.abs(b.x - last.x) > 0.5 || Math.abs(b.y - last.y) > 0.5);
    last = { x: b.x, y: b.y };
    if ((moved && !b.seated) || b.acting) movedAt = now;
    const r = restsNow({ on: Boolean(shown), seated: b.seated, busy: b.acting, stillMs: now - movedAt });
    if (r === rests) return;
    rests = r;
    restNote.hidden = !r;
    setData('socialBigRests', r ? '1' : '');
  }

  return {
    /** Once a frame from game.js. */
    frame(now = win.performance.now()) {
      if (phone && !wanted && drawer.isOpen() && modern()) set(true);
      if (now - lookedAt >= 120) {
        lookedAt = now;
        if (wanted || shown) sync();
      }
      if (wanted || rests) watchBody(now);
    },
    set,
    toggle: () => set(!wanted),
    /** On the screen now ('' or its shape). */
    shape: () => shown,
    /** Energy rests: you are here to talk. */
    rests: () => rests,
    root: list,
  };
}
