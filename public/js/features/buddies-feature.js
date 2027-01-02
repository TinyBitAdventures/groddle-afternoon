/**
 * Buddies in multiplayer (register G325): add another player as a buddy,
 * see which of your buddies are online and where, hear when one comes
 * online, goes offline or adds you, and block (ignore) a player. The list
 * lives on the site (groddle-afternoon-site src/Buddies.php, groddle/v1/buddies,
 * through js/minn-account.js); the realtime server
 * (groddle-afternoon-server/buddies.go) tells presence, from a list the site
 * signed (buddies_watch), never one this game makes up. The rules and copy
 * are js/buddies.js; the original is GameServerJS players/inc_buddies.js.
 *
 * Multiplayer only (engine.mode and engine.query('realtimeClient')). In solo
 * this feature does nothing: no UI, no verbs, no hooks answer.
 *
 * - Another player's Glitch (the player menu the party feature draws,
 *   extended through verbOverride, as trade-feature does): Add to Friends or
 *   Remove from Friends, and Block or Un-Block, as the source's player menu
 *   (main.js:3590-3646). Removing and blocking ask first (requires_confirmation).
 *   Report (G872, js/player-report.js) sits under Block, and Added you rows have Report
 *   beside Block. Glitch's Block confirm had a third choice, "No, just report abuse"
 *   (InteractionMenuController.as 869-875); the modal prompt holds two buttons (game.js
 *   prompt), so Block keeps Yes and Never mind and Report is the next row instead.
 * - Menu, Buddies: the People window's Buddies tab (SOCIALUI, Austin 2026-11-30, js/ui/social-window.js;
 *   Groups is its other tab): a search box (a whole name finds a player who is not a buddy yet, I597,
 *   js/buddy-find.js) and the order (Online first or A to Z), then your buddies
 *   online (IM filled, Visit quiet, the street they are on), who added you (Add back), offline (one
 *   line each) and who you block (Un-block, folded). Set as Destination, View Auctions, and Remove,
 *   Block and Report (red, last, each asking first) are in each row's ... menu.
 * - Toasts: a buddy online or offline (not the changes the server marks quiet, a buddy going on
 *   and off again: buddies.go), "X just added you as a contact!"
 *   live from the server (the source's activity line, inc_buddies.js:209).
 * - Adds made while you were away (the site marks those new; they may come
 *   from the website's "Add to buddy list" on your page): a prompt each,
 *   "X just added you as a contact! Add them back?" with Add back and Not now
 *   (the source's friend_add notification, inc_buddies.js:215-225); the line
 *   alone when you already hold them (friend_add_mutual). A prompt goes away
 *   when you add, block or lose them some other way first.
 * - Blocking: the blocked player's chat and emotes are hidden here
 *   (realtime-feature asks query('realtimeHidden', id)); their party invites
 *   and trade offers are refused by the server (party.go, trade.go ask
 *   buddies.go's buddies.ignoring hook, fed by your signed list).
 * - Badges: Fine Friend, Good Buddy, Jolly Good Chap, A-1 Comrade and Best
 *   Pal count real buddies (player buddies_count, set to the list's size as
 *   addToBuddyGroup and removeBuddy's achievements_set do, inc_buddies.js:196 and 276).
 *
 * - RIGHTCLICK (right-click audit later batch item 3): every row of the panel (your buddies, who
 *   added you, who you block) opens that player's menu from a list (engine.openPlayerMenu,
 *   js/ui/player-menu.js): a click on the row (not on its buttons), a right-click, a long press on
 *   touch, Enter or Shift+F10 on the name (Glitch's contact rows, ContactElement.as 267-271). The
 *   menu sits over the panel and closes with it.
 * - The modern skin's Social drawer (engine.social) has a Buddies tab: who is
 *   online (here, or the street they are on) and offline, IM (player-im-feature),
 *   Visit where homes can be visited, who added you, and Manage buddies for this panel. Its head
 *   counts the buddies online (drawerView()).
 *
 * - Report #178 (the remake's own, Austin 2026-11-10): the Buddies tab shows each buddy's own
 *   look (the site's tile picture, the lettered circle when there is none), and a buddy who is
 *   online on a public street has Set as Destination in their menu: the Map's directions to the
 *   street the list already names. Never for a private place.
 * - Report #608 (Austin 2026-11-22): the Buddies window shows each buddy's head too (the drawer's
 *   round avatar, js/ui/buddy-face.js: the lettered circle until the picture loads, and when it does
 *   not; dimmed offline), in the Modern skin only. Classic hides it (css/classic.css), as Glitch's
 *   contact rows were a name and an online dot (ContactElement.as).
 *
 * QA: canvas data buddiesDestination (id@street, the last one set), buddiesCount, buddiesOnline (name@street,...),
 * buddiesIgnoring (ids), buddiesAsking (ids with an "Add them back?" prompt),
 * buddiesLast (the last notice); window.groddleBuddies.
 */

import { createMinnAccount } from '../minn-account.js?v=d29d2312';
import { bindContextTrigger } from '../ui/context-menu.js?v=9d937dd7';
import { STREET_INDEX } from '../street-loader.js?v=59ab0eb2';
import { BUDDY_DESTINATION_TEXT, BUDDY_DESTINATION_VERB, buddyDestination, buddyFaceUrl } from '../buddy-list.js?v=cf1b1f9d';
import {
  BUDDY_COUNTER,
  BUDDY_TEXT,
  BUDDY_VERBS,
  WATCH_REFRESH_MS,
  BUDDY_SORTS,
  BUDDY_SORT_TEXT,
  addedYouKind,
  addedYouOnly,
  applyPresence,
  applyStatus,
  buddyVerbs,
  buddyWhere,
  freshReverse,
  isBuddy,
  isIgnoring,
  loadBuddySort,
  normalizeBuddySort,
  normalizeList,
  saveBuddySort,
  sortBuddies,
} from '../buddies.js?v=b2348885';
import { createBuddyTrail } from '../buddy-trail.js?v=8645fb32';
import { namedPlace } from '../named-place.js?v=af722600';
import { BUDDY_PIN_TEXT, BUDDY_PIN_VERBS, pinVerbs } from '../buddy-pins.js?v=c29bd31b';
import { AUCTION_TEXT } from '../auctions.js?v=76e890e4';
import { BUDDY_FIND_MAX, BUDDY_FIND_TEXT, createBuddyFind, nameHeld, wholeName } from '../buddy-find.js?v=c215dd65';
import { UNNAMED_PLAYER } from '../player-names.js?v=f9b78094';
import { PLAYER_REPORT_TEXT, playerReportView } from '../player-report.js?v=d52afad8';
import { openReportView } from '../note-view.js?v=2c43f4c5';
import { createBuddyFaces } from '../ui/buddy-face.js?v=21ab86ac';
import { peopleWindow, swBtn, swChip, swEl, swEmpty, swRow, swSearch, swSection, swSeg } from '../ui/social-window.js?v=71429057';

export const BUDDIES_FEATURE_ID = 'buddies';
const VERB_IDS = new Set([...Object.values(BUDDY_VERBS), ...Object.values(BUDDY_PIN_VERBS), BUDDY_DESTINATION_VERB]);

// SOCIALUI: the People window's look is js/ui/social-window.js (SW_STYLE); Classic's, css/classic.css.

// SOCIALUI (Austin 2026-11-30): the People window's Buddies tab words (js/ui/social-window.js). They live here,
// not in js/buddies.js, which the phone page loads (tests/phone-companion.test.js keeps it under 282 KB).
const PEOPLE_TEXT = Object.freeze({
  emptyTitle: 'No buddies yet',
  emptyLine: 'Click another player to add them, or type their whole name above.',
  noMatch: 'No buddies match that',
  search: 'Search buddies',
  here: 'Here with you',
  addedYouLine: 'Added you as a buddy',
  hint: 'Click a buddy for their menu.',
  sections: Object.freeze({ online: 'Online', addedYou: 'Added you', offline: 'Offline', blocked: 'Blocked', all: 'Buddies' }),
  onlineMeta: (on, n) => `${on} of ${n} ${n === 1 ? 'buddy' : 'buddies'} online`,
  visitSub: 'Go to their home street',
  imSub: 'They will see it when they come back',
  viewAuctionsSub: 'Their active auctions',
  destinationSub: (street) => `Get a guided path to ${street}`,
});

const STYLE = `
.buddies-panel .sw-row .buddy-what { cursor: pointer; }
.buddies-panel .sw-row[data-online="false"] .buddy-av { opacity: 0.55; }
.buddies-panel .sw-row[data-afk="true"] .social-dot { background: var(--warn, var(--c-gold-75b)); }
.buddies-panel .buddies-find { padding: var(--sp-5) var(--sp-4) var(--sp-3); color: var(--text-muted); font-size: var(--fs-md); }
.buddies-panel .sw-btn[data-buddies-find] { max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.buddies-panel .sw-chip.is-afk { background: color-mix(in srgb, var(--c-gold-75b) 20%, transparent); color: var(--c-umber-51); }
`;

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

/** The public name of a street tsid (party-feature's streetLabel). */
function streetLabel(engine, tsid) {
  const feature = engine.query?.('labelFor', tsid, engine);
  if (feature?.street) return feature.street;
  const s = STREET_INDEX.streets || {};
  const meta = s[tsid] || s[String(tsid).replace(/^G/, 'L')] || s[String(tsid).replace(/^L/, 'G')];
  return meta?.label || tsid;
}

/** A street the game holds (js/street-loader.js STREET_INDEX), under either of its ids. */
function knownStreet(tsid) {
  const s = STREET_INDEX.streets || {};
  const t = String(tsid || '');
  return Boolean(s[t] || s[t.replace(/^G/, 'L')] || s[t.replace(/^L/, 'G')]);
}

function createSession(engine, client) {
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  const account = createMinnAccount({ baseUri: document.baseURI, nonce: boot.nonce || '' });
  let list = null;
  let tokenAt = 0;
  let loading = null;
  let busy = false;
  let lastCount = -1;
  let last = '';
  /** id -> { name, street }: who on the watched lists the server says is online. */
  const online = new Map();
  /** #646: the list's order, Glitch's online first or A to Z (js/buddies.js sortBuddies). */
  let sortMode = loadBuddySort();
  /** Reverse entries already told ("added you"), so a refresh does not tell them twice. */
  const told = new Set();
  /** id -> prompt uid: the "Add them back?" prompts showing or queued. */
  const asking = new Map();
  /** The adds the prompts asked for, one after another. */
  let addQueue = Promise.resolve();
  let running = null;
  let note = '';
  let noteTone = 'good';

  // —— Panel: the People window's Buddies tab (SOCIALUI, js/ui/social-window.js) ——
  const style = el('style', { id: 'buddies-css' });
  style.textContent = STYLE;
  document.head.append(style);
  const people = peopleWindow({ setData: (k, v) => engine.setData?.(k, v), shell: () => engine.panelShell });
  const panel = people.panels.buddies.el;
  const tools = people.panels.buddies.tools;
  const listBox = people.panels.buddies.body;
  let query = '';
  /** I597: what is typed, as typed, and the lookup of it (asked for: Enter or the button, never by typing). */
  let typed = '';
  const finder = createBuddyFind({ find: (name) => account.findPlayer(name), me: () => Number(client.me?.id) || 0, onChange: () => { if (shown()) renderList(); } });
  /** What can be looked up now: a name none of your lists hold already ('' otherwise). */
  const lookable = () => (list && typed && [...typed].length <= BUDDY_FIND_MAX && !nameHeld(list, typed) ? typed : '');
  /** Sections folded (Blocked starts folded), kept while the page is open. */
  const folded = new Set(['blocked']);
  // The tool bar: search, then the order (the drawer's Online first or A to Z, the same saved choice).
  const search = swSearch(PEOPLE_TEXT.search, { attrs: { 'data-buddies-q': '', enterkeyhint: 'search' } });
  search.input.addEventListener('input', () => {
    typed = wholeName(search.input.value);
    query = typed.toLowerCase();
    renderList();
  });
  search.input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || !lookable()) return;
    e.preventDefault?.();
    finder.look(lookable());
  });
  const sortSeg = swSeg(BUDDY_SORTS.map((id) => ({ id, label: BUDDY_SORT_TEXT[id], on: id === sortMode })), {
    role: 'toggle', small: true, label: BUDDY_SORT_TEXT.label, attrs: { 'data-buddies-sort': '' }, attr: 'data-buddies-sort-mode',
    pick: (mode) => setSort(mode),
  });
  tools.append(search.el, sortSeg.el);
  people.hint('buddies', PEOPLE_TEXT.hint);
  people.onShow((tab) => {
    engine.setData?.('buddiesPanel', tab === 'buddies' ? 'open' : 'closed');
    if (tab === 'buddies') {
      render();
      refresh();
    }
  });
  people.onHide(() => {
    engine.setData?.('buddiesPanel', 'closed');
    if (menuFor && engine.isPlayerMenuOpen?.(menuFor)) engine.closePlayerMenu?.({ focus: false });
    menuFor = 0;
  });
  // RIGHTCLICK: a row's player menu, over the panel (layer screen); the panel redraws under it.
  const rowOf = (t) => {
    const li = t?.closest?.('li[data-buddy]');
    return li && panel.contains(li) && engine.openPlayerMenu ? li : null;
  };
  let menuFor = 0;
  const openRow = (li, { at = null, keys = false } = {}) => {
    const id = Number(li.getAttribute('data-buddy')) || 0;
    const opened = engine.openPlayerMenu?.({
      id,
      name: li.getAttribute('data-name') || '',
      at,
      keys,
      anchor: li,
      opener: li.querySelector('[data-buddy-who]') || li,
      findOpener: () => panel.querySelector(`[data-buddy-who="${id}"]`),
      layer: 'screen',
    });
    if (opened) menuFor = id;
    return opened;
  };
  panel.addEventListener('click', (e) => {
    const li = rowOf(e.target);
    if (!li || e.target?.closest?.('button.buddy-act')) return;
    const keys = e.detail === 0;
    openRow(li, { at: keys ? null : { x: e.clientX, y: e.clientY }, keys });
  });
  bindContextTrigger(panel, {
    rowOf,
    isOpenFor: (li) => Boolean(engine.isPlayerMenuOpen?.(li.getAttribute('data-buddy'))),
    open: (li, { at, keys }) => openRow(li, { at, keys }),
    longPress: true,
  });
  const menu = document.getElementById?.('more-list');
  if (menu) {
    const btn = el('button', { id: 'buddies-btn', type: 'button', class: 'chrome-btn', title: 'Your buddies: who is online and where' }, BUDDY_TEXT.title);
    btn.addEventListener('click', () => open());
    const before = document.getElementById?.('signout-btn');
    if (before && before.parentElement === menu) menu.insertBefore(btn, before);
    else menu.append(btn);
  }

  /** Opens the People window on its Buddies tab (the Menu's Buddies, the drawer's Manage buddies). */
  function open() {
    people.open('buddies');
    engine.setData?.('buddiesPanel', 'open');
    render();
    refresh();
  }

  function close() {
    people.close();
  }

  const shown = () => people.isOpen && people.tab === 'buddies';

  function setSort(mode) {
    sortMode = normalizeBuddySort(mode);
    saveBuddySort(sortMode);
    engine.setData?.('buddiesSort', sortMode);
    sortSeg.select(sortMode);
    publish();
    if (shown()) renderList();
  }

  function say(text, tone = 'good') {
    note = text;
    noteTone = tone;
    people.say('buddies', text, tone);
  }

  function where(id) {
    return buddyWhere(online.get(id), (t) => streetLabel(engine, t));
  }

  /**
   * Report #178: the public street an online buddy is on, when the Map can be pointed at it
   * ('' otherwise: offline, a private place, your own street, a street the game does not hold,
   * or the name the list would not show). Multiplayer only, as the whole feature is.
   */
  function destinationOf(id) {
    if (!isBuddy(list, id)) return '';
    const p = online.get(id);
    const street = buddyDestination(p, { here: String(engine.streetTsid || ''), isStreet: knownStreet });
    return street && buddyWhere(p, (t) => streetLabel(engine, t)) !== BUDDY_TEXT.hidden ? street : '';
  }

  /** Set as Destination: the Map's own directions (map-routes-feature mapRoute), to the street the list names. */
  function setDestination(player) {
    const street = destinationOf(player.id);
    if (!street) {
      engine.toast?.(BUDDY_DESTINATION_TEXT.gone(player.name), 2600);
      return;
    }
    const label = streetLabel(engine, street);
    const res = engine.query?.('mapRoute', 'set', { to: street, source: 'player' }, engine);
    if (!res || res.ok === false) {
      // Routes never go through a closed road (js/map-routes.js findRoute): say which street is in the way.
      const through = (Array.isArray(res?.through) ? res.through : []).map((t) => engine.query?.('streetUnderConstruction', t, engine)).find(Boolean);
      engine.toast?.(through ? `No open road leads to ${label} yet: the way runs through ${through.label}, which is still under construction. ${through.help}` : res?.error || BUDDY_DESTINATION_TEXT.none, 6000);
      return;
    }
    engine.pushActivity?.(BUDDY_DESTINATION_TEXT.set(label));
    engine.toast?.(BUDDY_DESTINATION_TEXT.set(label), 2600);
    engine.setData?.('buddiesDestination', `${player.id}@${street}`);
  }

  // Report #608: each buddy's head in the window, as in the drawer and chat (Modern only: the
  // classic skin hides it, as Glitch's contact rows had none, ContactElement.as).
  const faces = createBuddyFaces({ lazy: true });

  const canIm = () => Boolean(engine.query?.('imReady', engine));
  const canVisit = () => Boolean(engine.query?.('canVisitHomes', engine));
  const imOpen = (b) => { close(); engine.query?.('imOpen', b.id, b.name, engine); };
  const visit = (b) => { close(); engine.query?.('visitHome', b.id, b.name, engine); };
  const viewAuctions = (b) => { close(); engine.query?.('auctionsOpenSeller', b.id, b.name, engine); };
  const canViewAuctions = () => Boolean(engine.query?.('auctionsReady', engine));

  /** A row's button: the hook data-buddy-<kind> as before; buddy-act keeps the row's click for the buttons. */
  function rowBtn(label, kind, entry, run, { primary = false, sec = false } = {}) {
    return swBtn(label, { kind: primary ? 'primary' : 'quiet', sec, cls: 'buddy-act', attrs: { [`data-buddy-${kind}`]: String(entry.id) }, run, disabled: busy });
  }

  /** A row's ... menu: the main actions that moved off the row on a phone, then the red ones, last. */
  function moreFor(entry, items) {
    return people.moreButton(entry.name, items, { attrs: { class: 'sw-more buddy-act', 'data-buddy-more': String(entry.id) } });
  }

  function dangerItems(entry, { remove = true } = {}) {
    return [
      { sep: true },
      remove ? { label: BUDDY_TEXT.removeVerb, danger: true, attrs: { 'data-buddy-remove': String(entry.id) }, run: () => confirmRemove(entry), disabled: busy } : null,
      { label: BUDDY_TEXT.ignoreVerb, danger: true, attrs: { 'data-buddy-ignore': String(entry.id) }, run: () => confirmIgnore(entry), disabled: busy },
      { label: PLAYER_REPORT_TEXT.verb, danger: true, attrs: { 'data-buddy-report': String(entry.id) }, run: () => report(entry) },
    ].filter(Boolean);
  }

  /** The picture: the drawer's round head, the green dot when online (amber when AFK, dimmed offline by CSS). */
  function face(entry, on, afk = false) {
    const av = faces.avatar({ id: entry.id, name: entry.name, face: entry.face || buddyFaceUrl(entry.id) }, { className: 'buddy-av' });
    if (on) av.append(el('span', { class: afk ? 'social-dot is-afk' : 'social-dot', title: afk ? BUDDY_TEXT.afkTip : false }));
    return av;
  }

  /** The name as the row's keyboard button (RIGHTCLICK: Enter or Shift+F10 opens the player menu). */
  function whoAttrs(entry) {
    return engine.openPlayerMenu
      ? { class: 'buddy-what', 'data-buddy-who': String(entry.id), 'aria-haspopup': 'menu', 'aria-keyshortcuts': 'Shift+F10' }
      : { class: 'buddy-what' };
  }

  function rowAttrs(entry, on, afk = false) {
    return { 'data-buddy': String(entry.id), 'data-online': String(on), 'data-afk': afk ? 'true' : false, 'data-ctx': engine.openPlayerMenu ? 'player' : false, 'data-name': entry.name };
  }

  /** A buddy: online, a full row (IM filled, Visit quiet); offline, one 42 px line (both quiet). */
  function buddyRow(b) {
    const p = online.get(b.id);
    const on = Boolean(p);
    const afk = Boolean(p?.afk);
    const here = on && p.street && p.street === String(engine.streetTsid || '');
    const meta = on ? (here ? el('span', { class: 'sw-here' }, PEOPLE_TEXT.here) : where(b.id)) : null;
    const street = on ? destinationOf(b.id) : '';
    const items = () => [
      on ? null : (canIm() ? { label: 'IM', sub: PEOPLE_TEXT.imSub, phone: true, attrs: { 'data-buddy-im-more': String(b.id) }, run: () => imOpen(b) } : null),
      canVisit() ? { label: 'Visit', sub: PEOPLE_TEXT.visitSub, phone: true, attrs: { 'data-buddy-visit-more': String(b.id) }, run: () => visit(b) } : null,
      street ? { label: BUDDY_DESTINATION_TEXT.verb, sub: PEOPLE_TEXT.destinationSub(streetLabel(engine, street)), attrs: { 'data-buddy-destination': String(b.id) }, run: () => { close(); setDestination(b); } } : null,
      canViewAuctions() ? { label: AUCTION_TEXT.viewAuctions, sub: PEOPLE_TEXT.viewAuctionsSub, attrs: { 'data-buddy-auctions': String(b.id) }, run: () => viewAuctions(b) } : null,
      { label: b.pinned ? BUDDY_PIN_TEXT.unpinVerb : BUDDY_PIN_TEXT.pinVerb, sub: b.pinned ? BUDDY_PIN_TEXT.unpinSub : BUDDY_PIN_TEXT.pinSub, attrs: { 'data-buddy-pin': String(b.id) }, run: () => pin(b, !b.pinned), disabled: busy },
      ...dangerItems(b),
    ].filter(Boolean);
    const actions = [
      canIm() ? rowBtn('IM', 'im', b, () => imOpen(b), { primary: on, sec: !on }) : null,
      canVisit() ? rowBtn('Visit', 'visit', b, () => visit(b), { sec: true }) : null,
      moreFor(b, items),
    ];
    const chips = afk ? [swChip(BUDDY_TEXT.afk, 'afk', { class: 'sw-chip is-afk buddy-afk', title: BUDDY_TEXT.afkTip })] : [];
    return swRow({ pic: face(b, on, afk), name: b.name, chips, meta, actions, one: !on, attrs: rowAttrs(b, on, afk), whatTag: engine.openPlayerMenu ? 'button' : 'div', whatAttrs: whoAttrs(b), metaAttrs: { 'data-buddy-where': '' } });
  }

  function addedRow(r) {
    const on = online.has(r.id);
    const actions = [
      rowBtn(BUDDY_TEXT.addBack, 'add', r, () => add(r), { primary: true }),
      moreFor(r, () => dangerItems(r, { remove: false }).slice(1)),
    ];
    return swRow({ pic: face(r, on), name: r.name, chips: [r.isNew ? swChip('new', 'new', { class: 'sw-chip is-new buddy-new' }) : null], meta: PEOPLE_TEXT.addedYouLine, actions, attrs: rowAttrs(r, on), whatTag: engine.openPlayerMenu ? 'button' : 'div', whatAttrs: whoAttrs(r) });
  }

  function blockedRow(r) {
    // No head (#608: the blocked list has none), Un-block on the row.
    return swRow({ name: r.name, one: true, actions: [rowBtn('Un-block', 'unignore', r, () => confirmUnignore(r))], attrs: rowAttrs(r, false), whatTag: engine.openPlayerMenu ? 'button' : 'div', whatAttrs: whoAttrs(r) });
  }

  function section(key, title, rows, listAttrs = {}) {
    const { head, list: ul } = swSection(title, rows.length, { fold: key, folded: folded.has(key), onFold: (f) => (f ? folded.add(key) : folded.delete(key)), listAttrs });
    ul.append(...rows);
    return [head, ul];
  }

  function render() {
    publish();
    if (!shown()) return;
    renderList();
  }

  function renderList() {
    // #646: a presence change redraws the list where you were in it.
    const keepScroll = listBox.scrollTop;
    listBox.replaceChildren(...listNodes());
    listBox.scrollTop = keepScroll;
    people.say('buddies', note, noteTone);
  }

  /**
   * I597, under the buddies that match: Find a player named <what is typed>, then the player with exactly that
   * name and Add buddy. Only their name shows: no picture, no street, not whether they are online.
   * `line` is what the empty state says instead of its own words.
   */
  function findNodes() {
    const name = lookable();
    if (!name) return null;
    const T = BUDDY_FIND_TEXT;
    const at = finder.at(name);
    if (at?.state === 'found') {
      const p = at.player;
      const row = swRow({
        pic: faces.avatar({ id: p.id, name: p.name, face: '' }, { className: 'buddy-av' }), name: p.name, meta: T.told,
        actions: [swBtn(T.add, { kind: 'primary', cls: 'buddy-act', attrs: { 'data-buddies-find-add': String(p.id) }, run: () => add(p), disabled: busy })],
        attrs: { 'data-buddies-found': String(p.id) },
      });
      const { head, list: ul } = swSection(T.section, null);
      ul.append(row);
      return { line: T.found, nodes: [head, ul] };
    }
    if (at) return { line: { looking: T.looking, missing: T.missing, self: T.self }[at.state] || at.message || T.failed, nodes: [] };
    const go = swBtn(T.go(name), {
      attrs: { 'data-buddies-find': '' },
      // The button goes with the redraw: the keys land on what came of it.
      run: () => finder.look(name).then(() => (listBox.querySelector('[data-buddies-find-add]') || search.input).focus?.({ preventScroll: true })),
    });
    return { line: T.ask, go, nodes: [] };
  }

  function listNodes() {
    if (!list) return [swEmpty('people', loading ? 'Loading…' : BUDDY_TEXT.failed, '')];
    const hit = (e) => !query || String(e.name || '').toLowerCase().includes(query);
    const sorted = sortBuddies(list.buddies, online, sortMode);
    const back = addedYouOnly(list);
    if (!query && !sorted.length && !back.length && !list.ignoring.length) return [swEmpty('people', PEOPLE_TEXT.emptyTitle, PEOPLE_TEXT.emptyLine, null, { 'data-buddies-empty': '' })];
    const found = sorted.filter(hit);
    // #1926: the pinned ones have a section of their own over the rest, in either order.
    const pins = found.filter((b) => b.pinned);
    const mine = found.filter((b) => !b.pinned);
    const asked = back.filter(hit);
    const blocked = list.ignoring.filter(hit);
    const more = findNodes();
    if (query && !found.length && !asked.length && !blocked.length) return [swEmpty('search', PEOPLE_TEXT.noMatch, more?.line || '', more?.go || null, { role: 'status' }), ...(more?.nodes || [])];
    const nodes = [];
    const S = PEOPLE_TEXT.sections;
    if (pins.length) nodes.push(...section('pinned', BUDDY_PIN_TEXT.section, pins.map(buddyRow), { 'data-buddies-pinned': '' }));
    if (sortMode === 'az') {
      // A to Z: one list, so no row moves when people come and go.
      if (mine.length) nodes.push(...section('all', S.all, mine.map(buddyRow), { 'data-buddies-list': '' }));
    } else {
      const ons = mine.filter((b) => online.has(b.id));
      const offs = mine.filter((b) => !online.has(b.id));
      if (ons.length) nodes.push(...section('online', S.online, ons.map(buddyRow), { 'data-buddies-list': '' }));
      if (asked.length) nodes.push(...section('added', S.addedYou, asked.map(addedRow), { 'data-buddies-reverse': '' }));
      if (offs.length) nodes.push(...section('offline', S.offline, offs.map(buddyRow), { 'data-buddies-offline': '' }));
      asked.length = 0;
    }
    if (asked.length) nodes.push(...section('added', S.addedYou, asked.map(addedRow), { 'data-buddies-reverse': '' }));
    if (blocked.length) nodes.push(...section('blocked', S.blocked, blocked.map(blockedRow), { 'data-buddies-ignoring': '' }));
    // Some of your buddies match a part of it, and it may still be the whole name of someone else.
    if (more?.nodes.length) nodes.push(...more.nodes);
    else if (more) nodes.push(el('div', { class: 'buddies-find', role: 'status' }, more.line), ...(more.go ? [more.go] : []));
    return nodes;
  }

  function publish() {
    engine.social?.refresh();
    // The window's meta line and the tab's count: "5 of 17 buddies online".
    const n = list?.buddies.length || 0;
    const on = list ? list.buddies.filter((b) => online.has(b.id)).length : 0;
    people.setCount('buddies', list ? n : null);
    if (list) {
      const words = PEOPLE_TEXT.onlineMeta(on, n);
      const lead = String(on);
      people.setMeta([el('b', {}, lead), words.slice(lead.length)]);
    }
    engine.setData?.('buddiesCount', String(list?.buddies.length || 0));
    engine.setData?.('buddiesOnline', [...online.entries()].map(([id, p]) => `${p.name}@${p.street || 'secret'}`).join(','));
    engine.setData?.('buddiesIgnoring', (list?.ignoring || []).map((r) => r.id).join(','));
    engine.setData?.('buddiesLast', last);
    engine.setData?.('buddiesAsking', [...asking.keys()].join(','));
  }

  function notice(text, ms = 4200) {
    last = text;
    engine.toast?.(text, ms);
    engine.pushActivity?.(text);
    publish();
  }

  // —— The list and the watch ——
  function watch() {
    if (!list?.token || client.state !== 'online') return false;
    return client.send('buddies_watch', { token: list.token });
  }

  /** inc_buddies.js:196 and 276 achievements_set('player', 'buddies_count', n): the counter is the list's size. */
  function countBadges() {
    const n = list?.buddies.length || 0;
    if (n === lastCount) return;
    lastCount = n;
    engine.resetAchievementCounter?.(BUDDY_COUNTER);
    if (n > 0) engine.achievement?.(BUDDY_COUNTER, n);
  }

  function apply(answer) {
    list = normalizeList(answer);
    tokenAt = Date.now();
    // Someone you just blocked or stopped holding: drop them from the online map now; the server's status follows.
    for (const id of [...online.keys()]) if (!isBuddy(list, id) && !list.reverse.some((r) => r.id === id)) online.delete(id);
    for (const r of freshReverse(list, told)) {
      told.add(r.id);
      if (addedYouKind(list, r.id) === 'ask') askBack(r);
      else notice(BUDDY_TEXT.addedYou(r.name));
    }
    settleAsks();
    countBadges();
    watch();
    render();
    return list;
  }

  let retryTimer = null;
  let retryAttempt = 0;
  const WATCH_MARGIN_MS = 60_000;
  const tokenGood = () => Boolean(list?.token) && Date.now() - tokenAt < (Number(list.tokenTtl) || 3600) * 1000 - WATCH_MARGIN_MS;

  function retryDone() {
    clearTimeout(retryTimer);
    retryTimer = null;
    retryAttempt = 0;
  }

  function retryLater() {
    if (retryTimer) return;
    const ms = Math.min(60_000, 5000 * (2 ** Math.min(retryAttempt, 4)));
    retryAttempt += 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      if (client.state === 'online') rewatch();
    }, ms);
    retryTimer?.unref?.();
  }

  function rewatch() {
    if (list?.token && Date.now() - tokenAt < WATCH_REFRESH_MS) return watch();
    if (tokenGood()) watch();
    return refresh();
  }

  async function refresh() {
    if (loading) return loading;
    loading = (async () => {
      try {
        const next = apply(await account.buddies());
        retryDone();
        return next;
      } catch (err) {
        console.warn('[buddies]', err?.message || err);
        retryLater();
        return null;
      } finally {
        loading = null;
        render();
      }
    })();
    render();
    return loading;
  }

  async function act(run, ok) {
    if (busy) return false;
    busy = true;
    render();
    let done;
    running = new Promise((resolve) => { done = resolve; });
    try {
      const answer = await run();
      apply(answer);
      ok?.(answer);
      return true;
    } catch (err) {
      say(err?.message || BUDDY_TEXT.failed, 'bad');
      engine.toast?.(err?.message || BUDDY_TEXT.failed, 3600);
      return false;
    } finally {
      busy = false;
      running = null;
      done();
      render();
    }
  }

  // —— "Add them back?" (adds made while you were away) ——
  function askBack(r) {
    if (asking.has(r.id)) return;
    last = BUDDY_TEXT.addedYouAsk(r.name);
    if (!engine.prompt) {
      notice(BUDDY_TEXT.addedYou(r.name));
      return;
    }
    const uid = engine.prompt({
      text: BUDDY_TEXT.addedYouAsk(r.name),
      choices: [{ label: BUDDY_TEXT.addBack, value: 'add' }, { label: BUDDY_TEXT.notNow, value: 'later' }],
      onChoice: (v) => {
        asking.delete(r.id);
        if (v === 'add' && !isBuddy(list, r.id) && !isIgnoring(list, r.id)) queueAdd({ id: r.id, name: r.name });
        publish();
      },
    });
    asking.set(r.id, uid || '');
    publish();
  }

  /** Prompts for someone you now hold, block, or who no longer holds you: taken away unanswered. */
  function settleAsks() {
    for (const [id, uid] of [...asking]) {
      if (isBuddy(list, id) || isIgnoring(list, id) || !list.reverse.some((r) => r.id === id)) {
        asking.delete(id);
        if (uid) engine.removePrompt?.(uid);
      }
    }
  }

  /** Add back from a prompt, after whatever add or remove is running (several prompts answered quickly). */
  function queueAdd(p) {
    addQueue = addQueue.then(async () => {
      while (running) await running;
      if (!isBuddy(list, p.id)) await add(p);
    });
    return addQueue;
  }

  function add(player) {
    return act(() => account.addBuddy(player.id), (answer) => {
      // The proof that you added them, for their "added you" if they are online.
      if (typeof answer?.told === 'string' && answer.told) client.send('buddy_tell', { token: answer.told });
      say(BUDDY_TEXT.added(player.name));
      engine.toast?.(BUDDY_TEXT.added(player.name), 3200);
    });
  }

  function remove(player) {
    return act(() => account.removeBuddy(player.id), () => {
      online.delete(player.id);
      say(BUDDY_TEXT.removed(player.name));
      engine.toast?.(BUDDY_TEXT.removed(player.name), 3200);
    });
  }

  /** #1926: to the top of the list, or back in order. The site keeps it, so it holds on every device. */
  function pin(player, on) {
    return act(() => account.pinBuddy(player.id, on), () => {
      const words = (on ? BUDDY_PIN_TEXT.pinned : BUDDY_PIN_TEXT.unpinned)(player.name);
      say(words);
      engine.toast?.(words, 3200);
    });
  }

  function ignore(player) {
    return act(() => account.ignorePlayer(player.id), () => {
      online.delete(player.id);
      say(BUDDY_TEXT.blocked(player.name));
      engine.pushActivity?.(BUDDY_TEXT.blocked(player.name));
      engine.toast?.(BUDDY_TEXT.blocked(player.name), 3200);
    });
  }

  function unignore(player) {
    return act(() => account.unignorePlayer(player.id), () => {
      say(BUDDY_TEXT.unblocked(player.name));
      engine.pushActivity?.(BUDDY_TEXT.unblocked(player.name));
      engine.toast?.(BUDDY_TEXT.unblocked(player.name), 3200);
    });
  }

  function ask(text, yes) {
    if (!engine.prompt) return yes();
    engine.prompt({
      modal: true,
      text,
      choices: [{ label: BUDDY_TEXT.yes, value: true }, { label: BUDDY_TEXT.no, value: false }],
      onChoice: (v) => { if (v === true) yes(); },
    });
    return true;
  }
  const confirmRemove = (p) => ask(BUDDY_TEXT.removeConfirm(p.name), () => remove(p));
  const confirmIgnore = (p) => ask(BUDDY_TEXT.ignoreConfirm(p.name), () => ignore(p));
  /** G872: the report window (js/player-report.js); picks up active group/IM chat context if open. */
  function report(p) {
    const showing = engine.social?.isOpen?.() ? String(engine.social.showing || '') : '';
    let source = 'public';
    let groupId = 0;
    if (showing === `im:${Number(p.id) || 0}`) {
      source = 'im';
    } else if (/^group:\d+$/.test(showing)) {
      source = 'group';
      groupId = Number(showing.slice(6)) || 0;
    }
    const view = playerReportView({
      player: { id: p.id, name: p.name },
      source,
      groupId,
      send: (id, note, opts) => account.reportPlayer(id, note, opts),
      onBlocked: () => refresh(),
      engine,
    });
    return view ? openReportView(view) : null;
  }
  const confirmUnignore = (p) => ask(BUDDY_TEXT.unignoreConfirm(p.name), () => unignore(p));

  /** I1360: where a buddy who left your street went. A street is named only as the list names it now, never more. */
  const trail = createBuddyTrail({
    place: (street) => {
      const at = namedPlace(street, engine);
      return at && buddyWhere({ street }, (t) => streetLabel(engine, t)) === at.label ? at.link : '';
    },
  });
  const trailed = (id) => isBuddy(list, id) && !isIgnoring(list, id) && online.has(id);

  // —— Messages ——
  client.on('hello', () => {
    // A new socket: send the list again immediately if the token is still valid, and refresh if stale.
    rewatch();
  });
  client.on('msg:buddies_status', (msg) => {
    applyStatus(online, msg);
    render();
  });
  for (const kind of ['buddy_online', 'buddy_offline', 'buddy_moved']) {
    client.on(`msg:${kind}`, (msg) => {
      const change = applyPresence(online, msg);
      if (!change) return;
      if (kind === 'buddy_offline') trail.plain(change.id);
      else if (isBuddy(list, change.id)) trail.moved(change.id, online.get(change.id)?.street || '');
      // Toasts for your own buddies; who only added you just updates the panel, and so does a
      // change the server marks quiet (a buddy flapping on and off: buddies.go, Austin 2026-11-28).
      if (isBuddy(list, change.id) && !change.quiet) {
        if (change.kind === 'online') notice(BUDDY_TEXT.online(change.name), 3200);
        if (change.kind === 'offline') notice(BUDDY_TEXT.offline(change.name), 3200);
      }
      render();
    });
  }
  client.on('msg:buddy_added', (msg) => {
    const id = Number(msg.id) || 0;
    if (!id || isIgnoring(list, id)) return;
    told.add(id);
    notice(BUDDY_TEXT.addedYou(String(msg.name || UNNAMED_PLAYER)));
    // Your reverse list changed: a fresh list and token, so you watch them too.
    refresh();
  });
  client.on('error', ({ code, message }) => {
    if (code !== 'buddies') return;
    console.warn('[buddies]', message);
    if (/expired/.test(message) && Date.now() - tokenAt > 5000) refresh();
  });
  const timer = setInterval(() => { if (client.state === 'online') refresh(); }, WATCH_REFRESH_MS);
  timer?.unref?.();
  const wake = () => {
    if (client.state !== 'online') return;
    if (!list?.token || retryTimer || Date.now() - tokenAt >= WATCH_REFRESH_MS) {
      retryDone();
      rewatch();
    }
  };
  if (typeof document !== 'undefined') document.addEventListener?.('visibilitychange', () => { if (!document.hidden) wake(); });
  if (typeof window !== 'undefined') window.addEventListener?.('online', wake);

  refresh();

  return {
    client,
    get list() { return list; },
    online,
    refresh,
    add,
    remove,
    pin,
    ignore,
    unignore,
    open,
    close,
    isIgnoring: (id) => isIgnoring(list, Number(id)),
    trail,
    trailed,
    /**
     * The drawer's Buddies tab (js/ui/social-drawer.js): your buddies, online first or A to Z (#646),
     * each with where they are; who added you (newAdds: the ones the site marks new);
     * null until the list is in.
     */
    drawerView() {
      if (!list) return null;
      const here = String(engine.streetTsid || '');
      const canVisit = Boolean(engine.query?.('canVisitHomes', engine));
      const canIm = Boolean(engine.query?.('imReady', engine));
      // "Here on" the street's own roster, as the drawer's header counts who is here (js/ui/social-drawer.js
      // presenceData): in the server's 30 s offline grace a dropped buddy stays online (the dot) but has
      // left the street, so the row and the header's "0 here" agree.
      const onStreet = new Set(Number(client.here) > 0 && Array.isArray(client.players) ? client.players.map((p) => Number(p?.id)) : []);
      const rows = sortBuddies(list.buddies, online, sortMode)
        .map((b) => {
          const p = online.get(b.id);
          const on = Boolean(p);
          const afk = Boolean(p?.afk);
          const where = !on ? BUDDY_TEXT.offlineWhere : p.street && p.street === here && onStreet.has(Number(b.id)) ? `Here on ${streetLabel(engine, here)}` : `Online: ${buddyWhere(p, (t) => streetLabel(engine, t))}`;
          const actions = [
            ...(canIm ? [{ label: 'IM', run: () => engine.query?.('imOpen', b.id, b.name, engine) }] : []),
            ...(canVisit ? [{ label: 'Visit', run: () => engine.query?.('visitHome', b.id, b.name, engine) }] : []),
          ];
          // Report #178: the buddy's own look (the site's static/versioned tile picture; the circle when there is none).
          return { id: b.id, name: b.name, online: on, afk, where, actions, face: b.face || buddyFaceUrl(b.id), pinned: b.pinned };
        });
      const back = addedYouOnly(list);
      return {
        rows,
        empty: BUDDY_TEXT.empty,
        addedYou: back.map((r) => r.name),
        newAdds: back.filter((r) => r.isNew).map((r) => r.id),
        manage: () => open(),
        // #646: the order, and a way to change it (kept in this browser).
        sort: sortMode,
        setSort: (mode) => setSort(mode),
      };
    },
    verbs(target) {
      const out = [...pinVerbs(list, { id: target.playerId }), ...buddyVerbs(list, { id: target.playerId, name: target.label || target.name })];
      // Report #178: a buddy online on a public street (never a private place): the Map's directions there.
      const street = destinationOf(Number(target.playerId) || 0);
      if (street) out.unshift({ id: BUDDY_DESTINATION_VERB, label: BUDDY_DESTINATION_TEXT.verb, tooltip: BUDDY_DESTINATION_TEXT.tip(streetLabel(engine, street)), enabled: true, reason: '', durationMs: 0, sort: 3 });
      return out;
    },
    run(target, verbId) {
      const p = { id: target.playerId, name: target.label || target.name || 'them' };
      if (!list) {
        engine.toast?.(BUDDY_TEXT.failed, 2400);
        refresh();
        return true;
      }
      if (verbId === BUDDY_DESTINATION_VERB) setDestination(p);
      else if (verbId === BUDDY_VERBS.add) add(p);
      else if (verbId === BUDDY_VERBS.remove) confirmRemove(p);
      else if (verbId === BUDDY_PIN_VERBS.pin) pin(p, true);
      else if (verbId === BUDDY_PIN_VERBS.unpin) pin(p, false);
      else if (verbId === BUDDY_VERBS.ignore) confirmIgnore(p);
      else if (verbId === BUDDY_VERBS.unignore) confirmUnignore(p);
      else if (verbId === BUDDY_VERBS.report) report(p);
      else return false;
      return true;
    },
  };
}

let session = null;
let guard = false;

function ensure(engine) {
  if (session) return session;
  if (engine?.mode !== 'multiplayer' || typeof document === 'undefined') return null;
  const client = engine.query?.('realtimeClient');
  if (!client) return null;
  session = createSession(engine, client);
  globalThis.groddleBuddies = session;
  return session;
}

export const buddiesFeature = {
  id: BUDDIES_FEATURE_ID,

  onTick(dtMs, now, engine) {
    if (engine.mode !== 'multiplayer' || !engine.started) return;
    ensure(engine);
  },

  /** Another player's Glitch (pc_remote): its menu plus the buddy entries (main.js:3590-3646). */
  verbOverride(target, engine) {
    if (guard || !session || target?.classId !== 'pc_remote' || !target.playerId || engine?.mode !== 'multiplayer') return null;
    guard = true;
    let base;
    try {
      base = engine.targetVerbs?.(target) || [];
    } finally {
      guard = false;
    }
    return [...base.filter((v) => !VERB_IDS.has(v.id)), ...session.verbs(target)];
  },

  runVerbOverride(target, verbId) {
    if (!VERB_IDS.has(verbId) || !session || !target?.playerId) return null;
    return session.run(target, verbId);
  },

  /** G478 (player-mail-feature): your buddies' names, for the mail's To field (MailComposeUI.as:384-411). */
  buddyNames() {
    const list = session?.list;
    return list ? list.buddies.map((b) => ({ id: b.id, name: b.name })) : null;
  },

  /** The Butler's Ur-day hints (butler_hints.js 286-306, js/ur-birthday.js): your buddies, when each was made and last seen. */
  buddyUrDays() {
    const list = session?.list;
    return list ? list.buddies.map((b) => ({ name: b.name, imagined: b.imagined, seen: b.seen })) : null;
  },

  /**
   * I1253: Add <name> to Friends as a row of another menu (their Butler's, neighbours-mp-feature), the player menu's
   * own rule: null when they are a buddy already, when you block them, or while the list is not in.
   */
  buddyAddVerb(player) {
    const list = session?.list;
    const id = Number(player?.id) || 0;
    if (!list || !id || id === Number(session.client.me?.id) || isIgnoring(list, id)) return null;
    const verb = buddyVerbs(list, { id, name: player.name }).find((v) => v.id === BUDDY_VERBS.add);
    return verb ? { ...verb, label: BUDDY_TEXT.addNamed(player.name) } : null;
  },

  buddyAdd(player) {
    if (!this.buddyAddVerb(player)?.enabled) return null;
    session.add({ id: Number(player.id), name: String(player.name) });
    return true;
  },

  /** Refreshes the buddy/ignore list after an external block (e.g. reporting + blocking from an IM). */
  buddiesRefresh() {
    if (!session) return false;
    session.refresh?.();
    return true;
  },

  /**
   * realtime-feature, before it shows another player's chat line or emote:
   * true hides it (you block them).
   */
  realtimeHidden(id) {
    return session?.isIgnoring(id) ? true : null;
  },

  /** I1360, realtime-feature: `who` ({ id, name }) left your street. True for a buddy the list shows online: `say` gets the line in a moment. */
  buddyLeft(who, say) {
    if (!session?.trailed(who.id)) return null;
    session.trail.left(who.id, who.name, say);
    return true;
  },
  /** They are back on your street before that was said (or, with no id, you left it): it is said now. */
  buddyLeftSaid(id = 0) {
    if (id) session?.trail.plain(id);
    else session?.trail.flush();
    return null;
  },
};
