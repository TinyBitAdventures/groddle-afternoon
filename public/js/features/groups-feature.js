/**
 * Groups and chat channels in multiplayer (register G326): the game-wide
 * channels of the original (Global Chat, Live Help, the Trade Channel) and
 * player groups (find, join, make, leave, invite, and each group's chat).
 * The groups live on the site (groddle-afternoon-site src/Groups.php,
 * groddle/v1/groups, through js/minn-account.js); the chat runs on the
 * realtime server (groddle-afternoon-server/channels.go), which opens a
 * group's chat only for the groups the site signed for this player
 * (groups_watch), never a list this game makes up. The rules and copy are
 * js/groups.js; the original is GameServerJS groups/group.js and
 * players/inc_groups.js.
 *
 * Multiplayer only (engine.mode and engine.query('realtimeClient')). In solo
 * this feature does nothing: no UI, no hooks answer.
 *
 * - Chat tabs over the chat dock's input: Street (the street's chat, as
 *   before), Party while you are in one (it opens the Party pane and what
 *   you type goes to the party, as /p does), then each chat you have open:
 *   Live Help, Global Chat, Trade Channel, then your groups by name
 *   (BaseContacts.as:163-177). A tab not in front counts its new lines (the
 *   contact list's activity counter, ContactElement.as:317-322). The tab in
 *   front is remembered on this browser for next time.
 * - The chats a character keeps (Austin 2026-12-02, idea I334): the channels
 *   open, the chats muted and the group chats closed are kept on the site
 *   (groddle/v1/groups/chats; every groups list carries them), so a phone and
 *   a computer show the same chats; the first list from a site that keeps none
 *   takes this browser's (once). A group's chat opens by itself for its
 *   members unless they closed it. Mute keeps a chat open and its lines and
 *   count, quietly (not on the Chats button or the rail); Close still closes.
 *   The list is asked for again on a new connection after a minute or after
 *   playing somewhere else, so the device in hand takes the other's changes.
 *   Ours: Glitch's client kept its open chat panes itself and had no mute.
 * - An invitation (the server's group_invited, told by the site as it stores
 *   it): the list comes again at once, with a toast, an Activity line, and a
 *   count on the Menu button (and on its Groups row) while invitations wait.
 * - A group by request (I804; Glitch's public_apply): Ask to join in place of Join, Take back while it waits; its
 *   administrator and officers find who asks at the top of the tab, and on a card as it comes (the server's group_request).
 * - Menu, Groups: the People window's Groups tab (SOCIALUI, Austin 2026-11-30,
 *   js/ui/social-window.js; Buddies is its other tab): Find Groups as the search box at the top
 *   (those anyone can join or ask to join, by name) with Make a group beside it (name, description, who can join, as a
 *   card at the top), then the chat channels (Open / Close; Live Help and the Trade Channel show
 *   the original's first-time dialog), your groups (Chat filled, Invite quiet; Members, Edit for
 *   the group's administrator, its name and description, group.js:494-499 admin_edit, and Leave
 *   group in red in the row's ... menu, Leave still asking first), invitations (Join / Decline)
 *   and the public groups found. At most 20 groups (config_prod.js:39 max_groups).
 * - The modern skin's Social drawer (engine.social): Global Chat is its Global
 *   tab (picking it joins Global Chat), every other open chat a row in its
 *   Chats list (groups with their member count, Live Help and the Trade
 *   Channel under Channels), each with Who is here and Close over its lines;
 *   the drawer's Local and Party stand for Street and Party.
 * - In a chat tab, /who names who is in it (main.js:5573-5582); other
 *   commands (emotes, /p, ...) go where they always did.
 * - Blocking: a blocked player's lines are dropped here, as the original's
 *   client dropped an ignored player's (RightSideManager.as:218-223),
 *   through buddies-feature's realtimeHidden.
 * - A deleted channel line (Delete line here or on the website;
 *   groddle-afternoon-server chatdelete.go chat_deleted) goes from its chat at
 *   once; a deleted thread reply is chat-threads-feature's. The remake's own:
 *   Glitch's channels had no deletion.
 * - An administrator (the boot data's admin, from the site's groddle/v1/me;
 *   register G567) gets Delete line on Global Chat, Live Help and Trade
 *   Channel lines and their thread replies in the drawer (js/chat-delete.js,
 *   the drawer's moderation): confirmed, it asks the site
 *   (account.deleteChannelLine), whose route checks manage_options again, and
 *   the server's chat_deleted takes the line away for everyone.
 * - A player gets it on their own lines for ten minutes after saying them
 *   (js/chat-edit.js mayDeleteOwn), in their groups' chats too
 *   (account.deleteOwnChannelLine: the site and the server check both again).
 *
 * QA: canvas data groupsCount, groupsTab, groupsOpen (chats open),
 * groupsUnread (chat:n,...), groupsLastSaid (chat|name|text), groupsPanel, groupsDeleted (chat:lid),
 * groupsDeleteAsked (chat:lid:ok|refused, an administrator's Delete line answered);
 * window.groddleGroups.
 */

import { openSitePage, sitePageWhere } from '../site-pages.js?v=639cc988';
import { purgeOf, withoutPurged } from '../chat-purge.js?v=6c41f62d';
import { GROUP_MODES, PRIVACY_TEXT, foundAfter, privacyLine, publicAsk } from '../group-privacy.js?v=fc87e4ae';
import { createMinnAccount } from '../minn-account.js?v=ff61d470';
import { askWithTick } from '../ui/ask-tick.js?v=787e4448';
import { BUDDY_CHAT_TEXT, buddyChatLabel, isBuddyChat, openBuddyChat } from '../buddy-chats.js?v=74ceb18c';
import { saveStore } from '../save-store.js?v=26cb01ad';
import {
  CHANNELS,
  CHANNEL_INTRO,
  CHANNEL_WELCOME,
  DESCRIPTION_MAX,
  GROUP_TEXT,
  JOINED_MS,
  inviteCardParts,
  CHATS_SYNC_MS,
  WATCH_MARGIN_MS,
  WATCH_REFRESH_MS,
  chatLabel,
  lineMark,
  newerThan,
  retryDelay,
  chatLine,
  chatPlaceholder,
  dropLid,
  groupChannel,
  groupIdOf,
  groupManageHref,
  groupBoardHref,
  groupNameProblem,
  isChannel,
  knownChat,
  mayOpen,
  normalizeGroup,
  normalizeGroups,
  pushLine,
  readMemory,
  drawerChat,
  tabCommand,
  EARLIER_MAX,
  EARLIER_PAGE,
  EARLIER_TEXT,
  historyKey,
  mergeEarlier,
  keepEarlier,
  oldestLid,
  tabOrder,
  writeMemory,
} from '../groups.js?v=e27abd07';
import { webMark } from '../name-marks.js?v=67512463';
import { OWNED_TEXT, hallFeatures, hallStreetOpen } from '../group-hall-lot.js?v=69600f67';
import { appendLinkedText } from '../chat-links.js?v=f75aaa2a';
import { lineKey as reactKey, normalReactions } from '../chat-reactions.js?v=e2534d9c';
import { DELETE_TEXT, deletableChannel, lineLidOf, mayDelete } from '../chat-delete.js?v=c13de035';
import { chatSwears } from '../chat-swears.js?v=962f0bb4';
import { EDIT_TEXT, applyLineEdit, deleteOwnUntil, editableChannel, mayDeleteOwn, mayEdit } from '../chat-edit.js?v=be7d9768';
import { HELPER_TEXT, dressSlow, mayHide, slowOf, slowUntil } from '../chat-helpers.js?v=531880be';
import { createPlaces } from '../chat-places.js?v=529a564d';
import { UNNAMED_PLAYER } from '../player-names.js?v=f9b78094';
import { avatarOf } from '../ui/buddy-face.js?v=21ab86ac';

/** hallux #8: the empty list's way to the Group Halls guide (only while halls are on). */
function hallGuideLink() {
  if (!hallFeatures() || typeof document === 'undefined') return null;
  const p = document.createElement('p');
  p.append(`${GROUP_TEXT.emptyHalls} `);
  const a = document.createElement('a');
  a.href = '/encyclopedia/how/build-a-group-hall/';
  a.target = '_blank';
  a.rel = 'noopener';
  a.dataset.groupsHallGuide = '';
  a.textContent = GROUP_TEXT.hallGuide;
  p.append(a);
  return p;
}
import { SW_ICON, peopleWindow, swBtn, swChip, swEmpty, swIcon, swRow, swSearch, swSection, swSeg } from '../ui/social-window.js?v=71429057';

export const GROUPS_FEATURE_ID = 'groups';

/** groupjoin: how long an invitation's card waits for the list (to say what the group is) before it shows anyway. */
const INVITE_CARD_WAIT_MS = 4000;

const STYLE = `
.grp-tabs { display: flex; flex-wrap: wrap; gap: var(--sp-2); margin: 0 0 0.3rem; pointer-events: auto; font: 600 var(--fs-xs)/var(--lh-snug) var(--font-system); }
.grp-tabs[hidden] { display: none; }
.grp-tab { display: inline-flex; align-items: center; gap: 0.3rem; border: 0; border-radius: var(--radius-pill); padding: 0.2rem var(--sp-5); cursor: pointer; color: var(--text-heading);
  background: color-mix(in srgb, var(--surface-card) 92%, transparent); box-shadow: var(--shadow-1); font: inherit; }
.grp-tab[aria-selected="true"] { color: var(--text-inverse); background: var(--c-violet-50); }
.grp-tab .grp-unread { min-width: 1.1rem; padding: 0 0.3rem; border-radius: var(--radius-pill); font-size: var(--fs-2xs); line-height: var(--lh-normal); text-align: center; color: var(--text-inverse); background: var(--c-orange-68); }
.grp-tab .grp-x { margin-left: var(--sp-1); opacity: 0.7; font-weight: 700; }
.grp-tab .grp-x:hover { opacity: 1; }
.grp-box { pointer-events: auto; margin: 0 0 0.3rem; padding: var(--sp-3) 0.55rem var(--sp-3); border-radius: var(--radius-md); background: color-mix(in srgb, var(--surface-card) 96%, transparent);
  box-shadow: var(--shadow-2); color: var(--text); font: var(--fs-sm)/var(--lh-normal) var(--font-system); }
.grp-box[hidden] { display: none; }
.grp-box-head { display: flex; align-items: center; gap: var(--sp-3); }
.grp-box-head b { color: var(--c-violet-50); font-size: var(--fs-sm); flex: 1 1 auto; }
.grp-box-head button { font: 600 var(--fs-xs)/var(--lh-snug) var(--font-system); border: 0; border-radius: var(--radius-pill); padding: var(--sp-1) var(--sp-4); cursor: pointer; color: var(--text-heading); background: var(--surface-lilac); box-shadow: inset 0 0 0 1px var(--c-mauve-85); }
.grp-lines { list-style: none; margin: 0.3rem 0 0; padding: 0; max-height: 9rem; overflow-y: auto; }
.grp-lines li { margin: var(--sp-1) 0; overflow-wrap: anywhere; }
.grp-lines li b { color: var(--c-violet-50); }
.grp-lines li.is-note { color: var(--text-muted); font-style: italic; }
/* A member's chip with its buttons (Make officer, Make administrator) wraps in a narrow window (I602) or on a phone. */
.grp-panel .grp-people span.sw-pchip { box-sizing: border-box; max-width: 100%; height: auto; min-height: 28px; flex-wrap: wrap; padding-block: var(--sp-1); border-radius: var(--radius-lg); }
:root:not([data-ui="classic"]) .grp-panel .grp-people .sw-pchip .sw-btn { height: 28px; min-height: 0; padding: 0 var(--sp-4); background: var(--surface-bright); }
.grp-panel .grp-edit { display: grid; gap: var(--sp-2); }
.grp-panel .grp-edit :is(.sw-field, .grp-who-line) { margin: var(--sp-1) 0; }
.grp-panel .grp-who .sw-seg button { padding: 0 var(--sp-3); }
.grp-panel .grp-picks { display: flex; flex-wrap: wrap; gap: var(--sp-3); margin-top: var(--sp-3); }
.grp-panel .grp-picks-head + .grp-picks { margin-top: 0; }
.grp-panel .grp-hall-req { grid-column: 1 / -1; display: grid; gap: 2px; margin: var(--sp-2) 0 0; padding: var(--sp-3) var(--sp-4); border-left: 4px solid var(--accent); border-radius: var(--radius-md); background: color-mix(in srgb, var(--accent) 10%, var(--surface-bright)); color: var(--text); font-size: var(--fs-sm); line-height: var(--lh-snug); overflow-wrap: anywhere; }
.grp-panel .grp-hall-req-bar { display: block; height: 6px; margin-top: var(--sp-2); border-radius: var(--radius-pill); background: linear-gradient(90deg, var(--accent) calc(var(--share, 0) * 100%), color-mix(in srgb, var(--accent) 22%, var(--surface-bright)) 0); }
.grp-panel .grp-none { margin: 0; font-style: italic; }
.grp-panel .grp-desc { display: block; margin-bottom: 1px; }
:root:not([data-ui="classic"]) .grp-panel .grp-desc { color: var(--text); }
.grp-officer-line { margin: 0 0 var(--sp-2); color: var(--text-muted); font-size: var(--fs-xs); line-height: var(--lh-snug); }
#groups-btn .menu-row-count { margin-left: auto; }
[data-ui="classic"] .more-list #groups-btn .menu-row-count { display: inline-grid; place-items: center; min-width: 16px; height: 16px; padding: 0 4px; border-radius: var(--radius-pill); background: var(--danger); color: var(--c-white); font-size: var(--fs-2xs); font-weight: 700; line-height: 1; }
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

function storage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

function createSession(engine, client) {
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  const account = createMinnAccount({ baseUri: document.baseURI, nonce: boot.nonce || '' });
  const userId = () => Number(client.me?.id || boot.player?.id) || 0;
  let list = null;
  let tokenAt = 0;
  let loading = null;
  let busy = false;
  let note = '';
  let noteTone = 'good';
  let inParty = false;
  let lastSaid = '';
  /** The server's word: chats open on this socket, and the ones it may open. */
  let allowed = null;
  /** chat -> { lines, unread, mark, joined } for each chat open (or asked for). */
  const chats = new Map();
  /**
   * #910: channels the player opened that the latest list does not allow now (Trade before the save
   * with the upgrade lands, Greeters while barred): kept in this browser's memory, off the tabs, opened
   * again when a list allows them. Only closing a chat or leaving a group forgets it.
   */
  const parked = new Set();
  /** #910: the groups list asked for again after a failed ask (a phone waking with no network yet). */
  let retryTimer = null;
  let retryAttempt = 0;
  let rememberTimer = null;
  let memory = readMemory(storage(), userId());
  let tab = memory.tab;
  /**
   * The chats this character keeps (Austin 2026-12-02; the site's `chats`, groups.js keptChats): the
   * channels open, the chats muted, the groups whose chat was closed. Until the list comes, this
   * browser's copy.
   */
  let kept = { channels: new Set(memory.open.filter(isChannel)), muted: new Set(memory.muted), closed: new Set(memory.closed), quiet: new Set(memory.quiet || []) };
  /** Whether the site keeps them: undefined before the first list (and from a site that does not), then true. */
  let keeps;
  /** Changes not yet stored on the site: a list that comes meanwhile does not undo them. */
  let dirty = false;
  let pushing = null;
  let pushAgain = false;
  /** When the list last came, and whether this character was playing somewhere else (the next hello asks again). */
  let listAt = 0;
  let replaced = false;
  let search = { q: '', groups: null, busy: false };
  /** group id -> people (from groddle/v1/groups/{id}), shown under the group. */
  const people = new Map();
  /** group id: the invite picker is open. */
  let inviting = 0;
  let revealInvite = 0;
  /** groupadmin: the group manage() scrolls to once its members are drawn. */
  let revealGroup = 0;
  /** The edit form open under one of the administrator's groups: { id, name, description } (the words typed so far). */
  let editing = null;

  // —— The dock: tabs and the chat box ——
  const style = el('style', { id: 'groups-css' });
  style.textContent = STYLE;
  document.head.append(style);
  const dock = document.getElementById?.('local-chat-dock');
  const form = document.getElementById?.('local-chat-form');
  const input = document.getElementById?.('local-chat-input');
  const streetPlaceholder = input?.placeholder || '';
  const tabs = el('div', { class: 'grp-tabs', role: 'tablist', 'aria-label': 'Chats', 'data-groups-tabs': '' });
  const box = el('section', { class: 'grp-box', hidden: true, 'aria-live': 'polite', 'data-groups-box': '' });
  const boxHead = el('div', { class: 'grp-box-head' });
  const boxTitle = el('b', {});
  const whoBtn = el('button', { type: 'button', 'data-groups-who': '' }, 'Who is here');
  const closeBtn = el('button', { type: 'button', 'data-groups-close-chat': '' }, 'Close');
  const muteBtn = el('button', { type: 'button', 'data-groups-mute': '' }, GROUP_TEXT.mute);
  boxHead.append(boxTitle, whoBtn, muteBtn, closeBtn);
  const lines = el('ol', { class: 'grp-lines', 'data-groups-lines': '' });
  box.append(boxHead, lines);
  const social = engine.social || null;
  if (dock && form) {
    if (!social) {
      dock.insertBefore(box, form);
      dock.insertBefore(tabs, form);
    }
    // Before the game's own submit handler (game.js local-chat-form): a line typed in a chat tab goes there.
    dock.addEventListener('submit', onSubmit, true);
  }
  /** The drawer's tabs for the open chats: channel -> 'label|order' last handed over. */
  const handed = new Map();
  /** channel -> its head in the drawer (Who is here, Close). */
  const heads = new Map();
  // RIGHTCLICK: the sender's id goes with the line, so their name opens their menu (js/ui/player-menu.js).
  // REACTIONS: a line's reaction key from its id (js/chat-reactions.js).
  const drawerLine = (line) => (line.note
    ? { note: true, text: line.text, ...(line.event ? { event: line.event } : {}) }
    : { name: line.name, web: line.web === true, text: line.text, mine: line.id === userId(), at: line.at, playerId: line.id, rk: reactKey(line.lid), edited: line.edited || 0, revisions: line.revisions || null });
  async function slowPress(channel, btn) {
    const on = !slowUntil(list?.chatHelp, channel);
    btn.disabled = true;
    try {
      const out = await account.slowChannel(channel, on);
      if (list?.chatHelp) list.chatHelp.slow = slowOf(out?.slow);
      engine.toast?.(on ? HELPER_TEXT.slowOn : HELPER_TEXT.slowOff, 2400);
    } catch (err) {
      engine.toast?.(err?.message || HELPER_TEXT.failed, 3600);
    }
    btn.disabled = false;
    dressSlow(btn, list?.chatHelp, channel);
  }
  function headFor(channel) {
    let h = heads.get(channel);
    if (!h) {
      h = el('div', { class: 'social-chan-head', 'data-groups-box': channel });
      const w = el('button', { type: 'button', 'data-groups-who': channel }, 'Who is here');
      const c = el('button', { type: 'button', 'data-groups-close-chat': channel }, 'Close');
      // groupadmin: a group's chat has Manage (its row menu in the drawer too): Menu > Groups, at this group.
      const gid = groupIdOf(channel);
      // I1344: a private chat of buddies has its people there instead.
      const mg = isBuddyChat(gid) ? el('button', { type: 'button', 'data-buddy-chat-people': channel, title: BUDDY_CHAT_TEXT.peopleTip }, BUDDY_CHAT_TEXT.people) : gid ? el('button', { type: 'button', 'data-groups-manage': channel, title: GROUP_TEXT.manageTip }, GROUP_TEXT.manage) : null;
      mg?.addEventListener('click', () => (isBuddyChat(gid) ? buddyChat(gid, mg) : manage(gid)));
      // Mute (Austin 2026-12-02): stays open, keeps its lines and count, quietly.
      const mu = el('button', { type: 'button', 'data-groups-mute': channel }, GROUP_TEXT.mute);
      w.addEventListener('click', () => who(channel));
      mu.addEventListener('click', () => mute(channel, !kept.muted.has(channel)));
      c.addEventListener('click', () => closeChat(channel));
      // #910: Connecting / Reconnecting while the server has not opened this chat on this connection.
      const st = el('small', { class: 'social-chat-note', 'data-groups-state': channel, hidden: true });
      h.append(st, ...(isBuddyChat(gid) ? [] : [w]), ...(mg ? [mg] : []), mu, c);
      // Austin 2026-12-30: the row over the lines keeps one line; what is pressed now and then is in the "…" (social.headMenu).
      if (social?.headMenu) {
        if (mg && !isBuddyChat(gid)) mg.setAttribute('data-head-more', 'manage');
        mu.setAttribute('data-head-more', 'mute');
        c.setAttribute('data-head-more', 'close');
        const more = el('button', { type: 'button', class: 'social-head-more', 'data-groups-more': channel, 'aria-haspopup': 'menu', 'aria-label': GROUP_TEXT.more, title: GROUP_TEXT.more });
        more.innerHTML = SW_ICON.more;
        // A press never takes the keyboard from the world, and the press that shuts the menu doesn't open it again.
        let shut = false;
        more.addEventListener('pointerdown', (e) => {
          if (e.button === 0) e.preventDefault?.();
          shut = social.menuShutBy?.(e.timeStamp) === true;
        });
        more.addEventListener('click', (e) => {
          const keys = e.detail === 0;
          if (keys || !shut) social.headMenu(channel, more, { keys });
          shut = false;
        });
        h.append(more);
      }
      // I922: slow mode, for the team and its chat helpers.
      if (deletableChannel(channel)) {
        const sl = el('button', { type: 'button', 'data-groups-slow': channel, hidden: true }, HELPER_TEXT.slow);
        if (social?.headMenu) sl.setAttribute('data-head-more', 'slow');
        sl.addEventListener('click', () => slowPress(channel, sl));
        h.insertBefore(sl, mu);
      }
      heads.set(channel, h);
    }
    return h;
  }
  // G567: an administrator's drawer has Delete line on channel lines (the site's route checks manage_options again).
  /**
   * The server's clock less this computer's (ms), from the lines as they come in live (channel_said): the
   * most any came ahead, so a slow one does not count; 0 until one has.
   */
  let clockOff = null;
  const serverNow = () => Date.now() + (clockOff ?? 0);
  if (social?.moderation) {
    const admin = boot.admin === true;
    const ownNow = (chatId, line) => mayDeleteOwn({ chatId, line, now: serverNow(), thread: social.threads?.get?.(line?.rk), me: userId() });
    // I922: a chat helper hides a line until the team has looked, where an administrator deletes it.
    const hides = (chatId, line) => !admin && Boolean(lineLidOf(line?.rk)) && !line?.note && mayHide(list?.chatHelp, chatId, Boolean(line?.mine));
    social.moderation.connect({
      can: (chatId, line) => ownNow(chatId, line) || mayDelete({ admin, chatId, line }) || hides(chatId, line),
      words: (chatId, line) => (hides(chatId, line) ? HELPER_TEXT : null),
      until: (chatId, line) => (ownNow(chatId, line) ? deleteOwnUntil({ chatId, line }) - (clockOff ?? 0) : 0),
      async remove(chatId, line) {
        // Your own line just said is yours to delete (an administrator's too); the rest needs the administrators' route.
        const hide = !ownNow(chatId, line) && hides(chatId, line);
        const own = !hide && (ownNow(chatId, line) || !mayDelete({ admin, chatId, line }));
        const key = own ? editableChannel(chatId) : deletableChannel(chatId);
        const lid = lineLidOf(line?.rk);
        if (!key || !lid) return false;
        try {
          await (hide ? account.hideChannelLine(key, lid) : own ? account.deleteOwnChannelLine(key, lid) : account.deleteChannelLine(key, lid));
        } catch (err) {
          engine.setData?.('groupsDeleteAsked', `${chatId}:${lid}:refused`);
          engine.toast?.(err?.message || DELETE_TEXT.failed, 3600);
          return false;
        }
        engine.setData?.('groupsDeleteAsked', `${chatId}:${lid}:ok`);
        engine.toast?.(hide ? HELPER_TEXT.hidden : DELETE_TEXT.deleted, 2400);
        // The server's chat_deleted takes it away for everyone; this game drops it now too (the site may have found the server down).
        const chat = chats.get(chatId);
        const kept = chat && !line.reply ? dropLid(chat.lines, lid) : null;
        if (kept && kept !== chat.lines) {
          chat.lines = kept;
          if (chatId === tab) renderBox();
          social.setLines(chatId, chat.lines.map(drawerLine));
        }
        return true;
      },
    });
  }
  // Live chat editability with revision history viewable by all viewers.
  if (social?.editing) {
    social.editing.connect({
      key: 'channels',
      owns: (chatId) => editableChannel(chatId) !== '',
      can: (chatId, line) => mayEdit({ chatId, line }),
      async save(chatId, line, text) {
        const key = editableChannel(chatId);
        const lid = lineLidOf(line?.rk);
        if (!key || !lid) return { ok: false, message: EDIT_TEXT.failed };
        let r;
        try {
          r = await account.editChannelLine(key, lid, text);
        } catch (err) {
          engine.setData?.('groupsEditAsked', `${chatId}:${lid}:refused`);
          return { ok: false, message: err?.message || EDIT_TEXT.failed };
        }
        engine.setData?.('groupsEditAsked', `${chatId}:${lid}:ok`);
        const patch = {
          lid,
          text: String(r?.text || text),
          edited: Number(r?.edited) || Date.now(),
          revisions: Array.isArray(r?.revisions) ? r.revisions : null,
        };
        const parent = Math.floor(Number(r?.parent)) || 0;
        if (parent > 0) {
          const tk = reactKey(parent);
          const st = social.threads?.get?.(tk);
          if (st) {
            const next = applyLineEdit(st.replies, patch);
            if (next !== st.replies) social.threads.setReplies(tk, next, { loaded: st.loaded });
          }
        } else {
          const chat = chats.get(chatId);
          const next = chat ? applyLineEdit(chat.lines, patch) : null;
          if (next && next !== chat.lines) {
            chat.lines = next;
            if (chatId === tab) renderBox();
            social.setLines(chatId, chat.lines.map(drawerLine));
          }
        }
        return { ok: true, ...patch };
      },
      async revisions(chatId, line) {
        const key = editableChannel(chatId);
        const lid = lineLidOf(line?.rk);
        if (!key || !lid) return null;
        return account.chatLineRevisions(key, lid);
      },
    });
  }
  /**
   * The button over a chat's oldest line: the site keeps every line (ChatHistory), so scrolling up to it brings in the
   * ones before (social-drawer.js `top`), all the way to the chat's first.
   */
  const tops = new Map(); // channel -> its button
  function topFor(channel) {
    if (!historyKey(channel)) return null;
    let b = tops.get(channel);
    if (!b) {
      b = el('button', { type: 'button', 'data-groups-earlier': channel }, EARLIER_TEXT.more);
      b.addEventListener('click', () => earlier(channel, b));
      tops.set(channel, b);
    }
    return b;
  }
  /** Only the newest lines are held again: the earlier ones can be asked for once more. */
  function forgetEarlier(channel, chat) {
    chat.earlier = false;
    const b = tops.get(channel);
    if (!b) return;
    b.disabled = false;
    b.textContent = EARLIER_TEXT.more;
    delete b.dataset.failed;
  }
  /** Brings in the lines before the oldest one shown, from the site's kept history. */
  async function earlier(channel, button) {
    const chat = chats.get(channel);
    if (!chat || button.disabled) return;
    button.disabled = true;
    button.textContent = EARLIER_TEXT.loading;
    let r = null;
    try {
      r = await account.chatEarlier(historyKey(channel), oldestLid(chat.lines) || Number.MAX_SAFE_INTEGER, EARLIER_PAGE);
    } catch {
      // Said on the button itself, which then waits for a click: scrolling does not ask again by itself.
      button.disabled = false;
      button.dataset.failed = '1';
      button.textContent = EARLIER_TEXT.failed;
      return;
    }
    if (chats.get(channel) !== chat) return;
    delete button.dataset.failed;
    chat.earlier = true;
    const hidden = (id) => id !== userId() && Boolean(engine.query?.('realtimeHidden', id));
    for (const raw of Array.isArray(r?.lines) ? r.lines : []) {
      // THREADS: the site's lines say how many replies each has; REACTIONS: and who reacted.
      if (raw?.th) social?.threads?.summary(reactKey(raw.lid), raw.th);
      if (raw?.r?.length) social?.reactions?.set(reactKey(raw.lid), normalReactions(raw.r, { hidden }));
    }
    chat.lines = mergeEarlier(chat.lines, r?.lines, { hidden });
    button.disabled = !r?.more;
    button.textContent = r?.more ? EARLIER_TEXT.more : EARLIER_TEXT.none;
    engine.setData?.('groupsEarlier', `${channel}:${chat.lines.length}`);
    if (channel === tab) renderBox();
    social?.setLines(channel, chat.lines.map(drawerLine), { all: true });
  }
  /** A group's member count, for the note by its name in the drawer's Chats list. */
  function membersNote(ch) {
    const few = list?.buddyChats?.find((c) => c.id === groupIdOf(ch));
    if (few) return BUDDY_CHAT_TEXT.note(few.people.length);
    const n = list?.groups.find((g) => g.id === groupIdOf(ch))?.members || 0;
    return n ? `${n} ${n === 1 ? 'member' : 'members'}` : '';
  }
  /**
   * The drawer shows the open chats: Global Chat as its Global tab, the rest in its Chats list
   * (groups under Groups, Live Help and the Trade Channel under Channels). Local and Party are the drawer's.
   */
  function handOver() {
    const order = tabOrder(shownChats(), list, { inParty }).filter((t) => t !== 'street' && t !== 'party' && knownChat(t));
    order.forEach((ch, i) => {
      const label = chatLabel(ch, list);
      const state = stateOf(ch);
      const muted = kept.muted.has(ch);
      const note = state || (muted ? GROUP_TEXT.muted : isChannel(ch) ? '' : membersNote(ch));
      const sig = `${label}|${i}|${note}|${muted}`;
      const head = headFor(ch);
      const st = head.querySelector?.('[data-groups-state]');
      if (st) {
        st.textContent = state;
        st.hidden = !state;
      }
      const mu = head.querySelector?.('[data-groups-mute]');
      if (mu) {
        mu.textContent = muted ? GROUP_TEXT.unmute : GROUP_TEXT.mute;
        mu.setAttribute('aria-pressed', String(muted));
      }
      head.querySelector?.('[data-groups-more]')?.setAttribute('data-muted', muted ? '1' : '0');
      const sl = head.querySelector?.('[data-groups-slow]');
      if (sl) dressSlow(sl, list?.chatHelp, ch);
      if (handed.get(ch) === sig && social.has(ch)) return;
      handed.set(ch, sig);
      // THREADS: every channel and group line takes replies (features/chat-threads-feature.js).
      social.channel(ch, { label, header: head, top: topFor(ch), placeholder: state ? `${state} to ${label}` : chatPlaceholder(ch, label), inputLabel: label, order: 30 + i, empty: 'Nobody has said anything here yet.', note, threads: true, muted, ...(isBuddyChat(groupIdOf(ch)) ? { section: 'private' } : {}), ...(ch === 'help' ? { initial: '?' } : {}) });
      social.setLines(ch, (chats.get(ch)?.lines || []).map(drawerLine));
    });
    for (const ch of [...handed.keys()]) {
      if (order.includes(ch)) continue;
      handed.delete(ch);
      heads.delete(ch);
      social.drop(ch);
    }
  }
  /** The drawer's Global tab picked before Global Chat is open: join it (no first-time dialog: Global has none). */
  function joinGlobalTab() {
    if (!social || social.showing !== 'global' || chats.has('global') || !mayOpen('global', list)) return false;
    openChat('global', { focus: false, intro: false });
    return chats.has('global');
  }
  // The drawer's tab in front is this feature's tab (what a typed line is for).
  social?.onTab((t) => {
    if (t === 'global') joinGlobalTab();
    const want = drawerChat(t, chats);
    if (want === tab) return;
    tab = want;
    const chat = chats.get(tab);
    if (chat) chat.unread = 0;
    unquiet(tab);
    remember();
    publish();
  });
  whoBtn.addEventListener('click', () => who(tab));
  muteBtn.addEventListener('click', () => mute(tab, !kept.muted.has(tab)));
  closeBtn.addEventListener('click', () => closeChat(tab));

  // —— The panel: the People window's Groups tab (SOCIALUI, js/ui/social-window.js) ——
  const pw = peopleWindow({ setData: (k, v) => engine.setData?.(k, v), shell: () => engine.panelShell });
  const tools = pw.panels.groups.tools;
  const body = pw.panels.groups.body;
  /** The Make a group card at the top of the tab is open. */
  let making = false;
  /** What is typed in it, kept through a redraw. */
  let draft = { name: '', description: '', mode: 'public' };
  const folded = new Set();
  // The tool bar: Find Groups as the tab's search box, then Make a group.
  const findForm = el('form', { class: 'sw-find', 'data-groups-find': '' });
  const finder = swSearch(GROUP_TEXT.findPlaceholder, { maxlength: 32, attrs: { 'data-groups-q': '', 'aria-label': GROUP_TEXT.find } });
  findForm.append(finder.el);
  let findTimer = 0;
  finder.input.addEventListener('input', () => {
    clearTimeout(findTimer);
    findTimer = setTimeout(() => find(String(finder.input.value || '').trim()), 350);
  });
  findForm.addEventListener('submit', (e) => {
    e.preventDefault?.();
    clearTimeout(findTimer);
    find(String(finder.input.value || '').trim());
  });
  const makeBtn = swBtn(GROUP_TEXT.make, { icon: 'plus', attrs: { 'data-groups-make-open': '' }, run: () => toggleMake() });
  tools.append(findForm, makeBtn);
  pw.onShow((t) => {
    engine.setData?.('groupsPanel', t === 'groups' ? 'open' : 'closed');
    if (t === 'groups') {
      render();
      refresh();
      if (!search.groups && !search.busy) find('');
    }
  });
  pw.onHide(() => engine.setData?.('groupsPanel', 'closed'));
  const menu = document.getElementById?.('more-list');
  let menuBtn = null;
  let menuCount = null;
  if (menu) {
    menuBtn = el('button', { id: 'groups-btn', type: 'button', class: 'chrome-btn', title: 'Groups and chat channels' });
    menuBtn.append(document.createTextNode(GROUP_TEXT.title));
    // #1406: red pill badge inside #groups-btn matching #menu-mail-btn's .menu-row-count pattern.
    menuCount = el('span', { class: 'menu-row-count', hidden: true, 'aria-hidden': 'true', 'data-groups-menu-count': '' });
    menuBtn.append(menuCount);
    menuBtn.addEventListener('click', () => openPanel());
    const before = document.getElementById?.('signout-btn');
    if (before && before.parentElement === menu) menu.insertBefore(menuBtn, before);
    else menu.append(menuBtn);
  }
  const shown = () => pw.isOpen && pw.tab === 'groups';
  // Austin 2026-12-02: invitations waiting, counted on the Menu button itself (either skin).
  const moreBtn = document.getElementById?.('more-btn');
  const moreLabel = moreBtn?.getAttribute?.('aria-label') || 'Menu';
  let moreCount = null;
  if (moreBtn) {
    moreCount = el('span', { class: 'more-invites', hidden: true, 'aria-hidden': 'true', 'data-groups-invites-count': '' });
    moreBtn.append(moreCount);
  }

  function toggleMake(on = !making) {
    making = on;
    if (!on) draft = { name: '', description: '', mode: 'public' };
    render();
    if (making) {
      body.scrollTop = 0;
      body.querySelector?.('[data-groups-name]')?.focus?.({ preventScroll: true });
    }
  }

  function remember() {
    clearTimeout(rememberTimer);
    rememberTimer = null;
    // #910: the newest line held in each chat, so lines said while away count as new next time.
    const seen = {};
    for (const ch of parked) if (memory.seen?.[ch]) seen[ch] = memory.seen[ch];
    for (const [ch, chat] of chats) if (chat.mark) seen[ch] = [chat.mark.lid, chat.mark.at];
    memory = { ...memory, open: [...chats.keys(), ...parked], tab, seen, muted: [...kept.muted], closed: [...kept.closed], quiet: [...kept.quiet] };
    writeMemory(storage(), userId(), memory);
  }

  /** A busy chat moves its mark often: write it a few seconds later, once. */
  function rememberSoon() {
    if (rememberTimer) return;
    rememberTimer = setTimeout(remember, 5000);
    rememberTimer?.unref?.();
  }

  // —— I1341: how far you have read, kept on the account (js/chat-places.js) ——
  const places = createPlaces({ send: (channel, lid) => client.send('channel_read', { channel, lid }) });
  /** Until the site's places are in (or would not come), what is on screen is not told as read. */
  let placesIn = false;
  const newestLid = (chat) => chat.lines.reduce((n, l) => Math.max(n, Number(l.lid) || 0), 0);

  /** The site's counts, for more new lines than the chat holds here: each used once. */
  const counted = new Map();
  const placeOf = (ch) => (places.live ? places.of(ch) : 0);

  /** A chat's new lines, counted from its place. */
  function countFrom(ch) {
    const chat = chats.get(ch);
    const lid = placeOf(ch);
    if (!placesIn || !chat?.joined || !lid) return;
    const fresh = Math.max(newerThan(chat.lines, { lid }, userId()), counted.get(ch) || 0);
    counted.delete(ch);
    chat.unread = ch === tab ? 0 : fresh;
    social?.newSince?.(ch, fresh);
  }

  function countAll() {
    for (const ch of chats.keys()) countFrom(ch);
    renderTabs();
  }

  let placesAsked = false;
  async function loadPlaces() {
    if (placesAsked) return;
    placesAsked = true;
    try {
      const answer = (await account.chatPlaces?.())?.places || {};
      places.take(answer);
      for (const [ch, p] of Object.entries(answer)) if (p?.n > 0) counted.set(ch, p.n);
    } catch {
      // An older site, or none: each chat counts from the lines this browser held.
    }
    placesIn = true;
    countAll();
  }
  social?.onSeen?.((ch) => {
    const chat = chats.get(ch);
    if (!placesIn || !places.live || !chat?.joined) return;
    chat.unread = 0;
    places.read(ch, newestLid(chat));
  });
  client.on('msg:channel_places', (msg) => {
    places.start(msg.places);
    countAll();
  });
  client.on('msg:channel_read', (msg) => {
    const ch = String(msg.channel || '');
    if (!places.heard(ch, msg.lid) || social?.showsNow?.(ch)) return;
    counted.delete(ch);
    countFrom(ch);
    renderTabs();
  });

  /** #910: whether the server has this chat open on this connection. */
  const joined = (ch) => Boolean(allowed?.open.has(ch));

  /** #910: '' for a chat that is open, else Connecting (never opened on this page) or Reconnecting. */
  function stateOf(ch) {
    if (joined(ch)) return '';
    return chats.get(ch)?.joined ? GROUP_TEXT.reconnecting : GROUP_TEXT.connecting;
  }

  /** #910: a channel the list does not allow now: off the tabs, still remembered. */
  function park(ch) {
    chats.delete(ch);
    parked.add(ch);
    if (tab === ch) tab = 'street';
  }

  function publish() {
    engine.setData?.('groupsCount', String(list?.groups.length || 0));
    engine.setData?.('groupsTab', tab);
    engine.setData?.('groupsOpen', [...chats.keys()].filter((c) => allowed?.open.has(c)).join(','));
    engine.setData?.('groupsUnread', [...chats.entries()].filter(([, c]) => c.unread).map(([k, c]) => `${k}:${c.unread}`).join(','));
    engine.setData?.('groupsLastSaid', lastSaid);
    // I804: people asking to join your groups count with the invitations: both wait for you.
    const asks = (list?.groups || []).reduce((n, g) => n + g.requests.length, 0);
    const invites = (list?.invites.length || 0) + asks;
    const invitesNote = invites ? GROUP_TEXT.invitesWaiting(invites - asks, asks) : '';
    if (menuBtn && menuCount) {
      menuCount.hidden = !invites;
      menuCount.textContent = invites ? String(Math.min(invites, 99)) : '';
      menuBtn.setAttribute?.('aria-label', invites ? `${GROUP_TEXT.title}, ${invitesNote}` : GROUP_TEXT.title);
    }
    if (moreCount) {
      moreCount.hidden = !invites;
      moreCount.textContent = invites ? String(Math.min(invites, 99)) : '';
      if (moreBtn.dataset) {
        if (invitesNote) moreBtn.dataset.invitesLabel = invitesNote;
        else delete moreBtn.dataset.invitesLabel;
      }
      const baseLabel = moreBtn.dataset?.menuBaseLabel || moreLabel;
      moreBtn.setAttribute?.('aria-label', invitesNote ? `${baseLabel}, ${invitesNote}` : baseLabel);
    }
    engine.setData?.('groupsInvites', String(invites));
    engine.setData?.('groupsMuted', [...kept.muted].filter((c) => chats.has(c)).join(','));
    pw.setCount('groups', list ? list.groups.length : null);
    if (list) pw.hint('groups', GROUP_TEXT.hint(list.groups.length, list.max));
  }

  // —— Tabs ——
  /** calls1203: the chats to show: every one open, except a quiet group with nothing new (and not in front). */
  function shownChats() {
    return [...chats.keys()].filter((ch) => !(kept.quiet.has(groupIdOf(ch)) && ch !== tab && !(chats.get(ch)?.unread > 0)));
  }

  /** calls1203: a quiet group chat opened (picked in the list, or Chat from its group) is open from now on. */
  function unquiet(ch) {
    const id = groupIdOf(ch);
    if (!id || !kept.quiet.has(id)) return;
    kept.quiet.delete(id);
    keepChanged();
  }

  function renderTabs() {
    const order = tabOrder(shownChats(), list, { inParty });
    if (!order.includes(tab)) tab = 'street';
    if (social) {
      handOver();
      publish();
      return;
    }
    tabs.hidden = order.length < 2;
    tabs.replaceChildren(...order.map((t) => {
      const state = t === 'street' || t === 'party' ? '' : stateOf(t);
      const name = t === 'street' ? GROUP_TEXT.street : t === 'party' ? GROUP_TEXT.party : chatLabel(t, list);
      const label = state ? `${name} (${state.toLowerCase()})` : name;
      const b = el('button', { type: 'button', role: 'tab', class: 'grp-tab', 'aria-selected': String(t === tab), 'data-groups-tab': t });
      b.append(document.createTextNode(label));
      const unread = chats.get(t)?.unread || 0;
      if (unread && t !== tab) b.append(el('span', { class: kept.muted.has(t) ? 'grp-unread is-quiet' : 'grp-unread', 'aria-label': `${unread} new` }, String(Math.min(unread, 99))));
      b.addEventListener('click', () => setTab(t));
      return b;
    }));
    renderBox();
    publish();
  }

  function renderBox() {
    // The drawer draws the lines and owns the input's hint.
    if (social) return;
    const chat = chats.get(tab);
    const show = Boolean(chat) && knownChat(tab);
    box.hidden = !show;
    if (input) input.placeholder = show ? chatPlaceholder(tab, chatLabel(tab, list)) : tab === 'party' ? 'Say something to your party' : streetPlaceholder;
    if (!show) return;
    boxTitle.textContent = chatLabel(tab, list);
    muteBtn.textContent = kept.muted.has(tab) ? GROUP_TEXT.unmute : GROUP_TEXT.mute;
    lines.replaceChildren(...chat.lines.map((line) => {
      const li = el('li', line.note ? { class: 'is-note' } : {});
      if (line.note) appendLinkedText(li, line.text, { styles: false });
      else {
        li.append(el('b', {}, line.name), ...(line.web ? [webMark()] : []), ': ');
        appendLinkedText(li, line.text);
      }
      return li;
    }));
    lines.scrollTop = lines.scrollHeight;
  }

  function setTab(t) {
    tab = t;
    const chat = chats.get(t);
    if (chat) chat.unread = 0;
    unquiet(t);
    if (social) social.select(t === 'street' ? 'local' : t);
    else if (t === 'party') {
      // The Party pane is party-feature's: open it.
      const partyBox = document.getElementById?.('party-box');
      if (partyBox?.hidden) document.querySelector?.('[data-party-btn]')?.click?.();
    }
    remember();
    renderTabs();
  }

  function chatOf(channel) {
    let chat = chats.get(channel);
    if (!chat) {
      parked.delete(channel);
      const seen = memory.seen?.[channel];
      chat = { lines: [], unread: 0, mark: seen ? { lid: seen[0], at: seen[1] } : null, joined: false };
      chats.set(channel, chat);
    }
    return chat;
  }

  function formatChannelNote(text, event = null) {
    const clean = String(text || '');
    const code = event && typeof event === 'object'
      ? String(event.code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12)
      : '';
    if (code.length < 4 || /#event=/i.test(clean)) return clean;
    const host = String(globalThis.location?.hostname || '').toLowerCase();
    const base = host === 'groddle.localhost' && globalThis.location?.origin
      ? globalThis.location.origin.replace(/\/$/, '')
      : 'https://groddleafternoon.com';
    const url = `${base}/play/online/#event=${code}`;
    return clean ? `${clean} ${url}` : url;
  }

  function addNote(channel, text, event = null) {
    const chat = chats.get(channel);
    if (!chat) return;
    const ev = event && typeof event === 'object' ? event : null;
    const entry = { note: true, text: formatChannelNote(text, ev), ...(ev ? { event: ev } : {}) };
    pushLine(chat.lines, entry);
    if (channel === tab) renderBox();
    social?.push(channel, drawerLine(entry));
  }

  // —— Sending ——
  /** The chat a typed line is for: with the drawer, what it shows this moment (never a remembered tab). */
  function front() {
    if (social) tab = drawerChat(social.showing, chats);
    return tab;
  }

  function onSubmit(e) {
    // Only intercept the drawer's main compose form, never nested forms (e.g. inline message edit forms).
    if (e?.target && e.target !== dock && (form ? e.target !== form : e.target.id !== 'local-chat-form')) return;
    if (!input) return;
    front();
    const text = String(input.value || '');
    if (tab === 'party') {
      // party-feature's /p: what you type goes to the party.
      if (text.trim() && !text.trim().startsWith('/')) input.value = `/p ${text.trim()}`;
      return;
    }
    if (!knownChat(tab) || !chats.has(tab)) return;
    const cmd = tabCommand(text);
    if (!cmd) return; // other commands: the game's (emotes, /p, ...)
    e.preventDefault?.();
    e.stopPropagation?.();
    input.value = '';
    if (cmd.who) who(tab);
    else say(tab, cmd.say);
  }

  function say(channel, text) {
    if (client.state === 'online' && !joined(channel)) {
      // #910: the server has not opened it on this connection: it would not hear the line.
      addNote(channel, GROUP_TEXT.notJoined);
      return true;
    }
    if (!client.send('channel_say', { channel, text })) addNote(channel, GROUP_TEXT.offline);
    return true;
  }

  function who(channel) {
    if (knownChat(channel)) client.send('channel_who', { channel });
  }

  function watch() {
    if (!list?.token || client.state !== 'online') return false;
    return client.send('groups_watch', { token: list.token });
  }

  /** #910: the list's token is still good on the server (Groups::WATCH_TTL), with a minute to spare. */
  const tokenGood = () => Boolean(list?.token) && Date.now() - tokenAt < list.tokenTtl * 1000 - WATCH_MARGIN_MS;

  /**
   * #910: a new connection (or a page woken up): watch with the token in hand while the server still
   * takes it, so the chats open at once, and ask the site for a fresh list when it is old. A failed
   * ask is tried again (retryDelay), not left for the 30 minute timer.
   */
  function rewatch() {
    if (list?.token && Date.now() - tokenAt < WATCH_REFRESH_MS) return watch();
    if (tokenGood()) watch();
    return refresh();
  }

  function retryLater() {
    if (retryTimer) return;
    const ms = retryDelay(retryAttempt);
    retryAttempt += 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      // Offline: the next hello asks again.
      if (client.state === 'online') rewatch();
    }, ms);
    retryTimer?.unref?.();
  }

  function retryDone() {
    clearTimeout(retryTimer);
    retryTimer = null;
    retryAttempt = 0;
  }

  /** #910: the page shows again (a phone unlocked, a tab back in front): open what is not open now. */
  function wake() {
    if (client.state !== 'online') return;
    const unjoined = [...chats.keys()].some((ch) => !joined(ch));
    const stale = !list || Date.now() - tokenAt >= WATCH_REFRESH_MS;
    if (!stale && !unjoined && !retryTimer) return;
    if (retryTimer) {
      retryDone();
      if (tokenGood()) watch();
      refresh();
      return;
    }
    rewatch();
  }

  /** Opens a chat: the server checks it against the signed list. */
  async function openChat(channel, { focus = true, intro = true } = {}) {
    if (!knownChat(channel)) return false;
    if (intro && CHANNEL_INTRO[channel] && !memory.intro?.[channel] && engine.prompt) {
      const d = CHANNEL_INTRO[channel];
      engine.prompt({
        modal: true,
        title: d.title,
        text: d.body,
        choices: [{ label: d.ok, value: true }, { label: GROUP_TEXT.no, value: false }],
        onChoice: (v) => {
          if (v !== true) return;
          memory = { ...memory, intro: { ...memory.intro, [channel]: true } };
          remember();
          openChat(channel, { focus, intro: false });
        },
      });
      return true;
    }
    if (channel === 'trade' && list && !list.channels.trade && (engine.pc?.imaginationUpgrades || []).includes('trade_channel')) {
      // Bought a moment ago: the site reads the save, so write it first and ask again.
      engine.save?.();
      try { await saveStore.flush?.(); } catch { /* the answer says */ }
      await refresh();
    }
    if (!mayOpen(channel, list)) {
      const why = channel === 'trade' ? GROUP_TEXT.needsTrade : GROUP_TEXT.notFound;
      engine.toast?.(why, 3200);
      say0(why, 'bad');
      return false;
    }
    chatOf(channel);
    if (focus) tab = channel;
    client.send('channel_join', { channel });
    keep(channel, true);
    renderTabs();
    if (focus && social) {
      social.select(channel);
      if (!social.isOpen()) social.open();
    }
    if (focus) input?.focus?.({ preventScroll: true });
    return true;
  }

  function closeChat(channel) {
    // I1344: a private chat goes out of sight until the next line in it, as an IM does.
    if (isBuddyChat(groupIdOf(channel)) && chats.has(channel)) {
      chats.get(channel).unread = 0;
      kept.quiet.add(groupIdOf(channel));
      kept.closed.delete(groupIdOf(channel));
      if (tab === channel) tab = 'street';
      keepChanged();
      renderTabs();
      return;
    }
    const was = parked.delete(channel);
    if (!chats.has(channel)) {
      if (was) keep(channel, false);
      return;
    }
    dropChat(channel);
    keep(channel, false);
    renderTabs();
    render();
  }

  /** A chat off this game (closed here or on another device): left on the server too. */
  function dropChat(channel) {
    if (!chats.delete(channel)) return;
    client.send('channel_leave', { channel });
    if (tab === channel) tab = 'street';
  }

  /** The character keeps a chat open (or not): a channel in its channels, a group out of (or in) closed. */
  function keep(channel, open) {
    const id = groupIdOf(channel);
    let changed = false;
    if (isChannel(channel)) {
      changed = open !== kept.channels.has(channel);
      if (open) kept.channels.add(channel);
      else kept.channels.delete(channel);
    } else if (id) {
      changed = open === kept.closed.has(id) || kept.quiet.has(id);
      kept.quiet.delete(id);
      if (open) kept.closed.delete(id);
      else kept.closed.add(id);
    }
    if (!open && kept.muted.delete(channel)) changed = true;
    if (changed) keepChanged();
    else remember();
  }

  /** Mute (Austin 2026-12-02): the chat stays open and keeps its lines and count, quietly. */
  function mute(channel, on = true) {
    if (!chats.has(channel) || on === kept.muted.has(channel)) return false;
    if (on) kept.muted.add(channel);
    else kept.muted.delete(channel);
    keepChanged();
    renderTabs();
    return true;
  }

  function keptBody() {
    return { channels: [...kept.channels], muted: [...kept.muted], closed: [...kept.closed], quiet: [...kept.quiet] };
  }

  function keepChanged() {
    dirty = true;
    remember();
    pushKept();
  }

  /** Stores the chats this character keeps on the site (once the site is known to keep them). */
  function pushKept() {
    if (keeps !== true) return null;
    if (pushing) {
      pushAgain = true;
      return pushing;
    }
    pushAgain = false;
    pushing = (async () => {
      try {
        await account.keepChats(keptBody());
        if (!pushAgain) dirty = false;
        engine.setData?.('groupsKept', 'stored');
      } catch (err) {
        // Kept dirty: the next list sends them again.
        console.warn('[groups]', err?.message || err);
        engine.setData?.('groupsKept', 'failed');
      } finally {
        pushing = null;
        if (pushAgain) pushKept();
      }
    })();
    return pushing;
  }

  /** The site's word on the chats this character keeps: open those, close the ones closed elsewhere. */
  function takeKept(k) {
    kept = { channels: new Set(k.channels), muted: new Set(k.muted), closed: new Set(k.closed), quiet: new Set(k.quiet || []) };
    for (const ch of k.channels) if (!chats.has(ch) && !parked.has(ch)) chatOf(ch);
    for (const ch of [...chats.keys()]) if (isChannel(ch) && !kept.channels.has(ch)) dropChat(ch);
    for (const ch of [...parked]) if (!kept.channels.has(ch)) parked.delete(ch);
  }

  /**
   * A group's chat opens by itself for its members, unless they closed it (Austin 2026-12-02). A quiet one
   * (calls1203) is joined too, so its lines come, but stays out of sight until one does (shownChats).
   */
  function openGroups() {
    for (const g of [...(list?.groups || []), ...(list?.buddyChats || [])]) {
      const ch = groupChannel(g.id);
      if (kept.closed.has(g.id)) dropChat(ch);
      else if (!chats.has(ch)) chatOf(ch);
    }
  }

  // —— The list ——
  function apply(answer) {
    list = { ...normalizeGroups(answer), me: userId() };
    loadPlaces();
    dropAskCards();
    tokenAt = Date.now();
    listAt = tokenAt;
    if (list.kept !== undefined) {
      keeps = true;
      if (list.kept === null || dirty) {
        // None on the site yet: this browser's chats go up (once). Or changes here not stored yet: they win.
        // calls1203 (Austin 2026-12-02, card groupopen): a character with no saved list starts with its group
        // chats closed but joined (quiet): no chat shows until a member says something, then it shows with its
        // count, and opening it clears the count and keeps it open. A group chat this browser already had open
        // stays open; the list goes up with the rest quiet. Global and the other channels as this browser had them.
        if (list.kept === null) {
          for (const g of list.groups) if (!chats.has(groupChannel(g.id)) && !kept.closed.has(g.id)) kept.quiet.add(g.id);
          // #2012 (Austin 2026-12-28 Option A): a new character past the tutorial (with no saved chats yet) joins Global Chat by default.
          if (chats.size === 0 && engine.query?.('inTutorial', engine) !== true) chatOf('global');
        }
        dirty = true;
        pushKept();
      } else takeKept(list.kept);
      openGroups();
      remember();
    }
    watch();
    renderTabs();
    render();
    // The Global tab was picked before the list came: join now.
    if (joinGlobalTab()) {
      tab = 'global';
      remember();
      publish();
    }
    return list;
  }

  async function refresh() {
    if (loading) return loading;
    loading = (async () => {
      try {
        const done = apply(await account.groups());
        retryDone();
        return done;
      } catch (err) {
        console.warn('[groups]', err?.message || err);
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

  /** I1344: a new private chat with buddies, or (id) an open one's people. */
  function buddyChat(id = 0, from = null) {
    if (!list || typeof document === 'undefined') return false;
    const chat = id ? list.buddyChats.find((c) => c.id === id) : null;
    if (id && !chat) return false;
    openBuddyChat({
      host: document.body, me: userId(), chat, chats: id ? [] : list.buddyChats, back: from,
      buddies: globalThis.groddleBuddies?.list?.buddies || [],
      opened: (made) => openChat(groupChannel(made)),
      async ask(what, at, body) {
        try {
          const answer = await account.buddyChat(what, at, body);
          apply(answer);
          return { ok: true, id: Number(answer?.created) || 0 };
        } catch (err) {
          return { ok: false, message: err?.message };
        }
      },
    });
    return true;
  }
  // I1344: somebody started one with you, named it, came or left (the server's buddy_chat): the list again.
  client.on('msg:buddy_chat', async (msg) => {
    const id = Math.floor(Number(msg.chat));
    await loading;
    const now = await refresh();
    const chat = now?.buddyChats.find((c) => c.id === id);
    if (msg.what !== 'new' || !chat) return;
    if (kept.quiet.has(id) || kept.closed.has(id)) {
      kept.quiet.delete(id);
      kept.closed.delete(id);
      openGroups();
      keepChanged();
      renderTabs();
    }
    const text = BUDDY_CHAT_TEXT.added(String(msg.name ?? '').slice(0, 32).trim() || UNNAMED_PLAYER, buddyChatLabel(chat, list.me));
    engine.toast?.(text, 5000);
    engine.pushActivity?.(text);
  });

  function say0(text, tone = 'good') {
    note = text;
    noteTone = tone;
    pw.say('groups', text, tone);
  }

  async function act(run, ok) {
    if (busy) return false;
    busy = true;
    render();
    try {
      const answer = await run();
      apply(answer);
      ok?.(answer);
      return true;
    } catch (err) {
      say0(err?.message || GROUP_TEXT.failed, 'bad');
      engine.toast?.(err?.message || GROUP_TEXT.failed, 3600);
      return false;
    } finally {
      busy = false;
      render();
    }
  }

  const nameOf = (id) => list?.groups.find((g) => g.id === id)?.name || list?.invites.find((g) => g.id === id)?.name || search.groups?.find((g) => g.id === id)?.name || 'the group';

  function join(id, name = nameOf(id)) {
    return act(() => account.joinGroup(id), () => {
      say0(GROUP_TEXT.joined(name));
      engine.toast?.(GROUP_TEXT.joined(name), JOINED_MS);
      if (search.groups) search.groups = search.groups.map((g) => (g.id === id ? { ...g, member: true, members: g.members + 1 } : g));
    });
  }

  /** I804: asks to join a group that is by request; invited already, or public by now, it joins. */
  function askToJoin(id, name = nameOf(id)) {
    return act(() => account.askToJoinGroup(id), (answer) => {
      const text = answer?.joined ? GROUP_TEXT.joined(name) : GROUP_TEXT.askedToast(name);
      say0(text);
      engine.toast?.(text, JOINED_MS);
      engine.setData?.('groupsAsked', String(id));
    });
  }

  function takeBack(id, name = nameOf(id)) {
    return act(() => account.takeBackGroupAsk(id), () => say0(GROUP_TEXT.tookBack(name)));
  }

  /** The cards that ask, by group and player: one goes when its request has been answered somewhere else, or taken back. */
  const askCards = new Map();
  function dropAskCards() {
    for (const [key, uid] of [...askCards]) {
      const [gid, who] = key.split(':').map(Number);
      if (list?.groups.find((g) => g.id === gid)?.requests.some((r) => r.id === who)) continue;
      askCards.delete(key);
      engine.removePrompt?.(uid);
    }
  }

  /** I804: the administrator or an officer answers somebody asking to join. */
  function answerAsk(group, who, yes) {
    return act(() => account.answerGroupAsk(group.id, who.id, yes), () => {
      const text = yes ? GROUP_TEXT.accepted(who.name, group.name) : GROUP_TEXT.turnedDown(who.name, group.name);
      people.delete(group.id);
      say0(text);
      engine.toast?.(text, 3200);
      engine.setData?.('groupsAnswered', `${group.id}:${who.id}:${yes ? 'yes' : 'no'}`);
    });
  }

  function leave(group) {
    return act(() => account.leaveGroup(group.id), () => {
      const ch = groupChannel(group.id);
      chats.delete(ch);
      if (kept.closed.delete(group.id) | kept.muted.delete(ch)) keepChanged();
      if (tab === ch) tab = 'street';
      people.delete(group.id);
      remember();
      renderTabs();
      say0(GROUP_TEXT.left(group.name));
      engine.toast?.(GROUP_TEXT.left(group.name), 3000);
    });
  }

  function decline(group) {
    return act(() => account.declineGroupInvite(group.id), () => say0(GROUP_TEXT.declined(group.name)));
  }

  function invite(group, player) {
    return act(() => account.inviteToGroup(group.id, player.id), () => {
      inviting = 0;
      say0(GROUP_TEXT.invited(player.name, group.name));
      engine.toast?.(GROUP_TEXT.invited(player.name, group.name), 3000);
    });
  }

  function create({ name, description, mode }) {
    const problem = groupNameProblem(name);
    if (problem) {
      say0(problem, 'bad');
      return Promise.resolve(false);
    }
    return act(() => account.createGroup({ name: name.replace(/\s+/g, ' ').trim(), description, mode }), (answer) => {
      const made = list.groups.find((g) => g.id === Number(answer?.created));
      say0(GROUP_TEXT.created(made?.name || name));
      engine.toast?.(GROUP_TEXT.created(made?.name || name), 3000);
    });
  }

  /** A group's new name in every list this game holds (the site's answer, or the server's group_renamed); true when one changed. */
  function renamed(id, name) {
    let changed = false;
    const patch = (g) => {
      if (g.id !== id || g.name === name) return g;
      changed = true;
      return { ...g, name };
    };
    if (list) list = { ...list, groups: list.groups.map(patch), invites: list.invites.map(patch) };
    if (search.groups) search.groups = search.groups.map(patch);
    return changed;
  }

  /** I461: who can join a group, in every list this game holds; true when one changed. */
  function modeChanged(id, mode) {
    let changed = false;
    const patch = (g) => {
      if (g.id !== id || g.mode === mode) return g;
      changed = true;
      return { ...g, mode };
    };
    if (list) list = { ...list, groups: list.groups.map(patch), invites: list.invites.map(patch) };
    search.groups = foundAfter(search.groups, id, mode);
    return changed;
  }

  /** The edit form's Save: a group going public from private or by request asks first (I461), since new members read the chat's recent lines. */
  function saveEdit(group, fields) {
    if (group.mode === 'public' || fields.mode !== 'public') return edit(group, fields);
    engine.setData?.('groupsPublicAsked', String(group.id));
    if (!engine.prompt) return Promise.resolve(false);
    engine.prompt({
      modal: true,
      text: publicAsk(group.name),
      choices: [{ label: PRIVACY_TEXT.yes, value: true }, { label: PRIVACY_TEXT.no, value: false }],
      onChoice: (v) => { if (v === true) edit(group, fields); },
    });
    return Promise.resolve(false);
  }

  /** The administrator saves the edit form (groddle/v1/groups/{id}): its name, description and who can join; the row takes the site's answer. */
  async function edit(group, { name, description, mode }) {
    if (busy) return false;
    // A name is sent only when it changed, so an old name the rules have since tightened on never blocks a description.
    const newName = name === undefined ? '' : name.replace(/\s+/g, ' ').trim();
    const rename = name !== undefined && newName !== group.name;
    if (rename) {
      const problem = groupNameProblem(newName);
      if (problem) {
        say0(problem, 'bad');
        return false;
      }
    }
    busy = true;
    render();
    try {
      const fields = { description };
      if (rename) fields.name = newName;
      const wantMode = mode !== undefined && mode !== group.mode ? mode : '';
      if (wantMode) {
        fields.mode = wantMode;
        // The site asks for the yes too (Groups::edit), so an older page can never open a group by accident.
        if (wantMode === 'public') fields.confirm = true;
      }
      const changed = normalizeGroup(await account.editGroup(group.id, fields));
      const wasName = group.name;
      renamed(changed.id, changed.name);
      const patch = (g) => (g.id === changed.id ? { ...g, description: changed.description } : g);
      if (list) list = { ...list, groups: list.groups.map(patch) };
      if (search.groups) search.groups = search.groups.map(patch);
      modeChanged(changed.id, changed.mode);
      // A site that does not know this yet answers with the mode unchanged.
      if (wantMode && changed.mode !== wantMode) throw new Error(PRIVACY_TEXT.failed);
      editing = null;
      if (wantMode === 'public') find(search.q || '');
      const said = [
        changed.name !== wasName ? GROUP_TEXT.renamed(changed.name) : '',
        wantMode ? PRIVACY_TEXT.now(changed.name, changed.mode) : '',
      ].filter(Boolean).join(' ') || GROUP_TEXT.edited(changed.name);
      say0(said);
      engine.toast?.(said, 3000);
      return true;
    } catch (err) {
      say0(err?.message || GROUP_TEXT.failed, 'bad');
      engine.toast?.(err?.message || GROUP_TEXT.failed, 3600);
      return false;
    } finally {
      busy = false;
      renderTabs();
      render();
    }
  }

  /** The edit form under a group's row: the Make a group form's Name, Description and Who can join (I461), filled with what they are now. */
  function editForm(g) {
    const f = el('form', { class: 'grp-edit sw-expand', 'data-group-edit-form': String(g.id) });
    const nameIn = el('input', { type: 'text', maxlength: '32', autocomplete: 'off', 'data-group-edit-name': String(g.id) });
    nameIn.value = editing.name;
    nameIn.addEventListener('input', () => { if (editing?.id === g.id) editing.name = String(nameIn.value || ''); });
    const nameLabel = el('label', { class: 'sw-field' }, 'Name');
    nameLabel.append(nameIn);
    const descIn = el('textarea', { maxlength: String(DESCRIPTION_MAX), 'data-group-edit-description': String(g.id) });
    descIn.value = editing.description;
    descIn.addEventListener('input', () => { if (editing?.id === g.id) editing.description = String(descIn.value || ''); });
    const descLabel = el('label', { class: 'sw-field' }, 'Description');
    descLabel.append(descIn);
    const whoBox = el('div', { class: 'sw-field grp-who' }, PRIVACY_TEXT.who);
    const line = el('p', { class: 'grp-who-line', role: 'status', 'data-group-edit-mode-line': String(g.id) });
    const say = () => {
      line.textContent = editing.mode === g.mode ? GROUP_MODES.find((m) => m.id === g.mode)?.line || '' : privacyLine(g, editing.mode);
      line.hidden = !line.textContent;
    };
    const seg = swSeg(GROUP_MODES.map((m) => ({ ...m, on: m.id === editing.mode })), {
      role: 'toggle', label: PRIVACY_TEXT.who, attr: 'data-group-edit-mode',
      pick: (mode) => {
        if (editing?.id !== g.id) return;
        editing.mode = mode;
        seg.select(mode);
        say();
        // The whole form, Save with it; never the page's own edge.
        f.scrollIntoView?.({ block: 'nearest' });
      },
    });
    say();
    whoBox.append(seg.el);
    const row = el('div', { class: 'sw-inl is-end' });
    const go = el('button', { type: 'submit', class: 'sw-btn is-primary grp-go', 'data-group-edit-save': String(g.id) }, 'Save');
    go.disabled = busy;
    row.append(button('Cancel', { 'data-group-edit-cancel': String(g.id) }, () => { editing = null; render(); }), go);
    f.append(nameLabel, descLabel, whoBox, line, ...keptBox(g), row);
    f.addEventListener('submit', (e) => {
      e.preventDefault?.();
      saveEdit(g, { name: String(nameIn.value || ''), description: String(descIn.value || ''), mode: editing?.id === g.id ? editing.mode : g.mode });
    });
    return f;
  }

  /** I960: the edit form's short list of who is kept out, each with Let back. */
  function keptBox(g) {
    const kept = keptOut.get(g.id) || [];
    if (!kept.length) return [];
    const box = el('div', { class: 'sw-field', 'data-group-kept-out': String(g.id) }, GROUP_TEXT.keptOut);
    const chips = el('div', { class: 'sw-who' });
    for (const p of kept) {
      const c = el('span', { class: 'sw-pchip' }, p.name);
      c.append(button(GROUP_TEXT.letBack, { 'data-group-let-back': `${g.id}:${p.id}`, 'aria-label': `${GROUP_TEXT.letBack}: ${p.name}` }, () => takeOut(g, () => account.letBackInGroup(g.id, p.id), () => GROUP_TEXT.isBack(p.name))));
      chips.append(c);
    }
    box.append(chips);
    return [box];
  }

  /** I960: Remove always asks first, and offers to keep them out. */
  function confirmRemove(g, p) {
    askWithTick({
      title: `${GROUP_TEXT.remove} ${p.name}?`,
      text: GROUP_TEXT.removeAsk(p.name, g.name, Boolean(g.hall)),
      tick: GROUP_TEXT.removeKeepOut,
      tickLine: GROUP_TEXT.removeKeepLine,
      yesLabel: GROUP_TEXT.remove,
      noLabel: GROUP_TEXT.neverMind,
      yes: (keep) => takeOut(g, () => account.removeFromGroup(g.id, p.id, keep), () => GROUP_TEXT.removed(p.name, keep)),
    });
    return true;
  }

  async function takeOut(g, run, words) {
    if (busy) return false;
    busy = true;
    render();
    try {
      const answer = await run();
      if (people.has(g.id)) takePeople(g.id, answer);
      else takeOutList(g.id, answer);
      say0(words());
      engine.toast?.(words(), 3200);
      return true;
    } catch (err) {
      say0(err?.message || GROUP_TEXT.failed, 'bad');
      engine.toast?.(err?.message || GROUP_TEXT.failed, 3600);
      return false;
    } finally {
      busy = false;
      render();
      refresh();
    }
  }

  async function find(q) {
    search = { ...search, q, busy: true };
    render();
    try {
      const answer = await account.searchGroups(q);
      search = { q, groups: (Array.isArray(answer?.groups) ? answer.groups : []).map(normalizeGroup).filter((g) => g.id), busy: false };
    } catch (err) {
      search = { ...search, busy: false };
      say0(err?.message || GROUP_TEXT.failed, 'bad');
    }
    render();
    return search.groups;
  }

  /** A group's people as the site lists them: Glitch's Administrator and Member, an Officer between (ours), who decorates its hall. */
  function peopleOf(answer) {
    return (Array.isArray(answer?.people) ? answer.people : []).map((p) => ({ id: Number(p.id) || 0, name: String(p.name || UNNAMED_PLAYER), role: p.role === 'admin' || p.role === 'officer' ? p.role : 'member', decorate: p.decorate === true }));
  }

  /** I960: who is kept out of a group you lead, by its id; a site from before that sends none. */
  const keptOut = new Map();
  function takePeople(groupId, answer) {
    people.set(Number(groupId), peopleOf(answer));
    takeOutList(groupId, answer);
  }
  function takeOutList(groupId, answer) {
    if (Array.isArray(answer?.keptOut)) keptOut.set(Number(groupId), answer.keptOut.map((p) => ({ id: Number(p.id) || 0, name: String(p.name || UNNAMED_PLAYER) })).filter((p) => p.id));
    else if (answer) keptOut.delete(Number(groupId));
  }

  /** Lane hallsocial1203: a person's role changed (features/group-hall-social-feature.js): the site's new list of them. */
  function peopleChanged(groupId, answer) {
    if (answer && Array.isArray(answer.people)) takePeople(groupId, answer);
    render();
  }

  async function showPeople(group) {
    if (people.has(group.id)) {
      people.delete(group.id);
      render();
      return;
    }
    try {
      const answer = await account.group(group.id);
      takePeople(group.id, answer);
    } catch (err) {
      say0(err?.message || GROUP_TEXT.failed, 'bad');
    }
    render();
  }

  /** Who you might invite: your buddies, then the others on this street (by name). */
  function invitable(group) {
    const out = new Map();
    for (const b of globalThis.groddleBuddies?.list?.buddies || []) out.set(Number(b.id), String(b.name));
    for (const p of client.players || []) if (!out.has(Number(p.id))) out.set(Number(p.id), String(p.name));
    const inIt = new Set((people.get(group.id) || []).map((p) => p.id));
    return [...out.entries()].filter(([id]) => id && id !== userId() && !inIt.has(id)).map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }

  // —— Panel ——
  /** Opens the People window on its Groups tab (the Menu's Groups). */
  function openPanel() {
    pw.open('groups');
    engine.setData?.('groupsPanel', 'open');
    render();
    refresh();
    if (!search.groups && !search.busy) find('');
  }

  /**
   * groupadmin: Menu > Groups at one group (the drawer's Manage): the window opens with that group's
   * members shown under its row, scrolled to and focused, where its administrator names officers and
   * hands over, and its row's ... menu has Edit, Manage on the website and Leave.
   */
  function manage(id) {
    const gid = Number(id) || 0;
    openPanel();
    if (!gid) return false;
    revealGroup = gid;
    engine.setData?.('groupsManage', String(gid));
    const show = () => {
      const g = list?.groups.find((x) => x.id === gid);
      if (g && !people.has(gid)) showPeople(g);
      else render();
    };
    // Before the list has come, its members are asked for once it does.
    if (list?.groups.some((x) => x.id === gid)) show();
    else Promise.resolve(loading || refresh()).then(show);
    return true;
  }

  /** The group's row in view once drawn (manage), its first control focused. */
  function showGroup() {
    const row = body.querySelector?.(`[data-group="${revealGroup}"]`);
    if (!row) return;
    revealGroup = 0;
    row.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    row.querySelector?.('[data-group-more]')?.focus?.({ preventScroll: true });
  }

  function closePanel() {
    pw.close();
  }

  /** A quiet button (primary: the row's one filled one; sec: on a phone it moves into the ... menu). */
  function button(label, attrs, run, { primary = false, sec = false } = {}) {
    return swBtn(label, { kind: primary ? 'primary' : 'quiet', sec, cls: 'grp-act', attrs, run, disabled: busy });
  }

  /** A group's picture: its initial on a tile in the hue its name gives (the drawer's head colours). */
  function tile(g) {
    // Stage 3 (features/hall-extras-feature.js): the group's crest, when it has one.
    const crest = engine.query?.('groupPic', g, engine);
    if (crest) return crest;
    const a = avatarOf(g.name);
    return el('span', { class: 'sw-tile social-av', 'data-hue': String(a.hue), 'aria-hidden': 'true' }, a.initial);
  }

  function sizeOf(g) {
    return `${g.members} ${g.members === 1 ? 'member' : 'members'}`;
  }

  function groupRow(g, actions, { extra = null, chips = [], meta = null, describe = false } = {}) {
    const bits = [sizeOf(g)];
    if (g.role === 'admin' && list?.groups.some((m) => m.id === g.id)) bits.push(GROUP_TEXT.admin);
    if (g.invitedBy) bits.unshift(GROUP_TEXT.invitedBy(g.invitedBy.name));
    // G1301 (#696): the hall the group owns, by its street.
    if (g.hall) bits.push(OWNED_TEXT.row(g.hall.street));
    const line = meta ?? [g.invitedBy || describe ? '' : g.description, bits.join(' · ')].filter(Boolean).join(' · ');
    // groupjoin (Austin 2026-12-12): an invitation's row shows the group's description whole, on its own line
    // above who sent it, so the player sees what they are joining (before, it said only who invited them).
    const shown = describe && g.description ? [el('span', { class: 'grp-desc', 'data-group-desc': String(g.id) }, g.description), line] : line;
    const li = swRow({ pic: tile(g), name: g.name, chips, meta: shown, actions, cls: describe ? 'is-full' : '', attrs: { 'data-group': String(g.id), title: describe ? false : g.description || false } });
    for (const more of [extra].flat()) if (more) li.append(more);
    return li;
  }

  function sectionOf(key, title, count, rows, listAttrs = {}) {
    const { head, list: ul } = swSection(title, count, { fold: key, folded: folded.has(key), onFold: (f) => (f ? folded.add(key) : folded.delete(key)), listAttrs });
    ul.append(...rows);
    return [head, ul];
  }

  function channelRows() {
    const rows = [];
    for (const c of CHANNELS) {
      // Greeters (Austin 2026-11-28): the greeters' channel shows to greeters only (the site's channels.greeters).
      if (c.id === 'greeters' && !list?.channels.greeters) continue;
      const open = chats.has(c.id);
      let meta = c.about || (c.id === 'greeters' ? GROUP_TEXT.greetersChat : '');
      if (c.id === 'help' && list?.channels.help === 'newbie') meta = GROUP_TEXT.newbieLine;
      if (c.id === 'trade' && list && !list.channels.trade) meta = GROUP_TEXT.needsTrade;
      const pic = swIcon('chat', 'span', { class: 'sw-tile is-chat' });
      const actions = [];
      if (open) {
        // An open channel: "In your chats" and a quiet Close.
        const ok = el('span', { class: 'sw-note-ok' });
        ok.innerHTML = SW_ICON.check;
        ok.append(document.createTextNode(` ${GROUP_TEXT.inYourChats}`));
        actions.push(ok, button('Close', { 'data-channel-close': c.id }, () => closeChat(c.id)));
      } else actions.push(button('Open', { 'data-channel-open': c.id }, () => { openChat(c.id); closePanel(); }, { primary: true }));
      rows.push(swRow({ pic, name: c.label, meta, actions, attrs: { 'data-channel': c.id } }));
    }
    // Greeters (features/greeters-feature.js): opt in or out, or why not yet; a row of the channels.
    const greeters = engine.query?.('groupsGreeterSection', engine);
    if (greeters) rows.push(greeters);
    return rows;
  }

  function makeCard() {
    const make = el('form', { class: 'sw-card', 'data-groups-make': '', hidden: !making });
    const nameIn = el('input', { type: 'text', maxlength: '32', autocomplete: 'off', placeholder: '2 to 32 letters', 'data-groups-name': '' });
    const descIn = el('textarea', { maxlength: String(DESCRIPTION_MAX), placeholder: `What is it for? (up to ${DESCRIPTION_MAX} letters)`, 'data-groups-description': '' });
    for (const [node, key] of [[nameIn, 'name'], [descIn, 'description']]) {
      node.value = draft[key];
      node.addEventListener('input', () => { draft[key] = String(node.value || ''); });
    }
    const nameLabel = el('label', { class: 'sw-field' }, 'Name');
    nameLabel.append(nameIn);
    const descLabel = el('label', { class: 'sw-field' }, 'Description');
    descLabel.append(descIn);
    const modes = el('div', { class: 'sw-radios', role: 'radiogroup', 'aria-label': 'Who can join' });
    const radios = {};
    for (const { id: mode, make: label } of GROUP_MODES) {
      const l = el('label', {});
      const r = el('input', { type: 'radio', name: 'grp-mode', value: mode, 'data-groups-mode': mode });
      if (mode === draft.mode) r.checked = true;
      r.addEventListener('change', () => { if (r.checked) draft.mode = mode; });
      radios[mode] = r;
      l.append(r, document.createTextNode(label));
      modes.append(l);
    }
    const full = list.groups.length >= list.max;
    const go = el('button', { type: 'submit', class: 'sw-btn is-primary grp-go', 'data-groups-create': '' }, GROUP_TEXT.makeGo);
    go.disabled = busy || full;
    const row = el('div', { class: 'sw-inl is-end' });
    row.append(button(GROUP_TEXT.neverMind, { 'data-groups-make-close': '' }, () => toggleMake(false)), go);
    make.append(el('h3', {}, GROUP_TEXT.make), nameLabel, descLabel, modes);
    if (full) make.append(el('p', { class: 'grp-none' }, GROUP_TEXT.limit(list.max)));
    make.append(row);
    make.addEventListener('submit', (e) => {
      e.preventDefault?.();
      create({ name: String(nameIn.value || ''), description: String(descIn.value || ''), mode: Object.keys(radios).find((m) => radios[m].checked) || 'public' }).then((ok) => { if (ok) toggleMake(false); });
    });
    return make;
  }

  /** Members and the invite picker, open under the group's row (as before). */
  function expandFor(g) {
    if (!people.has(g.id) && inviting !== g.id) return null;
    const box = el('div', { class: 'sw-expand grp-people', 'data-group-expand': String(g.id) });
    if (people.has(g.id)) {
      const who = people.get(g.id);
      const count = el('p', {}, `${who.length} ${who.length === 1 ? 'member' : 'members'}.`);
      const crest = engine.query?.('groupPic', g, engine);
      if (crest) count.prepend(crest, document.createTextNode(' '));
      box.append(count);
      // groupadmin: where Make officer is offered, what officers may do (the site's Groups::OFFICER_LINE).
      if (g.role === 'admin' && hallFeatures() && who.length > 1) box.append(el('p', { class: 'grp-officer-line', 'data-group-officer-line': '' }, GROUP_TEXT.officerLine));
      const chips = el('div', { class: 'sw-who' });
      for (const p of who) {
        const c = el('span', { class: 'sw-pchip' }, p.name);
        if (p.role === 'admin') c.append(swChip(GROUP_TEXT.admin, 'acc'));
        // Lane hallsocial1203: an officer, who decorates the hall, and what you may change about them.
        const extra = engine.query?.('groupPersonExtras', { group: g, person: p, me: userId(), changed: (answer) => peopleChanged(g.id, answer) }, engine);
        if (Array.isArray(extra)) {
          // Its buttons (Make officer, Let decorate) come plain: here they take this window's own look.
          for (const x of extra) if (x?.tagName === 'BUTTON') x.setAttribute('class', 'sw-btn is-quiet grp-act');
          c.append(...extra);
        }
        // groupadmin: the administrator hands the role to another member, asked first.
        if (g.role === 'admin' && p.role !== 'admin' && p.id !== userId()) c.append(button(GROUP_TEXT.makeAdmin, { 'data-group-handover': `${g.id}:${p.id}` }, () => confirmHandOver(g, p)));
        if (g.role === 'admin' && p.role !== 'admin' && p.id !== userId() && keptOut.has(g.id)) c.append(button(GROUP_TEXT.remove, { 'data-group-remove': `${g.id}:${p.id}`, 'aria-label': `${GROUP_TEXT.remove} ${p.name}` }, () => confirmRemove(g, p)));
        chips.append(c);
      }
      box.append(chips);
      if (g.hall) box.append(el('p', { 'data-group-hall': g.hall.job }, hallStreetOpen(g.hall.job) ? OWNED_TEXT.detailsOpen(g.hall.street) : OWNED_TEXT.details(g.hall.street)));
      // The hall's extras under its row, from every feature that has some (collect, so one never hides
      // another): lane hallgoals' Giant's Request and mystery seed, stage 2A's shrine.
      // #1634: the week's request is already on the row (groupHallRequest), so the card leaves it out.
      const hallExtras = g.hall ? engine.collect?.('groupHallExtras', { group: g, requestShown: true }, engine) : null;
      if (Array.isArray(hallExtras)) box.append(...hallExtras);
    }
    if (inviting === g.id) {
      // #1128: the chips say what they are for (a plain line, as the member count above them).
      box.append(el('p', { class: 'grp-picks-head', 'data-group-invite-head': '' }, GROUP_TEXT.inviteWho));
      const picks = el('div', { class: 'grp-picks' });
      const candidates = invitable(g);
      if (!candidates.length) picks.append(el('span', { class: 'grp-none' }, 'Add buddies, or stand near other players, to invite them.'));
      for (const p of candidates) {
        const b = el('button', { type: 'button', class: 'sw-pchip grp-act', 'data-group-invite-pick': String(p.id) }, p.name);
        b.disabled = busy;
        b.addEventListener('click', () => invite(g, p));
        picks.append(b);
      }
      box.append(picks);
    }
    return box;
  }

  function toggleInvite(g) {
    inviting = inviting === g.id ? 0 : g.id;
    revealInvite = inviting;
    if (inviting && !people.has(g.id)) showPeople(g);
    else render();
  }

  /**
   * #1128: the picker opens at the end of the group's expanded row, often below the window's fold, so
   * Invite seemed to do nothing. Once it is drawn it scrolls into view and its first name takes the focus.
   */
  function showInvitePicker() {
    const box = body.querySelector?.(`[data-group-expand="${revealInvite}"]`);
    const picks = box?.querySelector?.('.grp-picks');
    if (!picks) return;
    revealInvite = 0;
    picks.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    picks.querySelector?.('[data-group-invite-pick]')?.focus?.({ preventScroll: true });
  }

  function toggleEdit(g) {
    editing = editing?.id === g.id ? null : { id: g.id, name: g.name, description: g.description, mode: g.mode };
    render();
    if (!editing) return;
    // The form opens under the row, often below the window's fold (I602: the side window is narrow and tall).
    const form = body.querySelector?.(`[data-group-edit-form="${g.id}"]`);
    form?.scrollIntoView?.({ block: 'nearest' });
    form?.querySelector?.('[data-group-edit-name]')?.focus?.({ preventScroll: true });
    // I960: who is kept out shows in the form, once the site says.
    if (g.role === 'admin' && !keptOut.has(g.id)) {
      account.group(g.id).then((answer) => {
        takeOutList(g.id, answer);
        if (editing?.id === g.id && keptOut.get(g.id)?.length) render();
      }).catch(() => {});
    }
  }

  function myGroupRow(g) {
    const admin = g.role === 'admin';
    if (editing?.id === g.id && !admin) editing = null;
    const id = String(g.id);
    const items = () => [
      { label: 'Invite', sub: GROUP_TEXT.inviteSub, phone: true, attrs: { 'data-group-invite-more': id }, run: () => toggleInvite(g) },
      { label: GROUP_TEXT.members, sub: sizeOf(g), attrs: { 'data-group-members': id }, run: () => showPeople(g) },
      admin ? { label: GROUP_TEXT.editVerb, attrs: { 'data-group-edit': id }, run: () => toggleEdit(g) } : null,
      // I960: the group's board, on the website as the other boards are.
      list?.boards ? { label: GROUP_TEXT.board, sub: GROUP_TEXT.boardSub(sitePageWhere(groupBoardHref(g.id))), attrs: { 'data-group-board-web': id }, run: () => openSitePage(groupBoardHref(g.id)) } : null,
      // groupadmin: the group's Manage page on the website (members, roles, rename, hand over, leave).
      { label: GROUP_TEXT.manageWeb, sub: GROUP_TEXT.manageWebSub(sitePageWhere(groupManageHref(g.id))), attrs: { 'data-group-manage-web': id }, run: () => openSitePage(groupManageHref(g.id)) },
      { sep: true },
      { label: GROUP_TEXT.leaveVerb, danger: true, attrs: { 'data-group-leave': id }, run: () => confirmLeave(g), disabled: busy },
    ].filter(Boolean);
    const actions = [
      button('Chat', { 'data-group-chat': id }, () => { openChat(groupChannel(g.id)); closePanel(); }, { primary: true }),
      button('Invite', { 'data-group-invite': id }, () => toggleInvite(g), { sec: true }),
      pw.moreButton(g.name, items, { attrs: { class: 'sw-more grp-act', 'data-group-more': id } }),
    ];
    // Stage 3: the bank's balance, the crest and the ways into the bank, hopper, crest and ID card.
    const extras = engine.query?.('groupExtrasSection', { group: g, rerender: render }, engine) || null;
    // #1634 (Yen): the hall's request this week, on the row itself; it was only under Members.
    const request = g.hall ? engine.query?.('groupHallRequest', { group: g }, engine) || null : null;
    return groupRow(g, actions, { chips: [swChip(GROUP_TEXT[g.mode])], extra: [request, editing?.id === g.id ? editForm(g) : null, extras, expandFor(g)] });
  }

  /** What has the focus in the tab, by its data hook: a function that gives it back after a redraw, or null. */
  function focusMark() {
    const on = document.activeElement;
    if (!on || on === body || !body.contains?.(on)) return null;
    const hooks = [...(on.attributes || [])].filter((a) => a.name.startsWith('data-') && a.name !== 'data-sw-more');
    if (!hooks.length) return null;
    // The hook with a value names one row. Another script may have put a data- of its own on the old one, so each is tried.
    hooks.sort((a, z) => Boolean(z.value) - Boolean(a.value));
    const caret = on.matches('input, textarea') ? [on.selectionStart, on.selectionEnd] : null;
    return () => {
      let now = null;
      for (const hook of hooks) {
        const found = body.querySelector(`${on.tagName.toLowerCase()}[${hook.name}="${globalThis.CSS?.escape ? CSS.escape(hook.value) : hook.value}"]`);
        if (found) {
          now = found;
          break;
        }
      }
      now?.focus({ preventScroll: true });
      if (now && caret && caret[0] != null) now.setSelectionRange?.(caret[0], caret[1]);
    };
  }

  function render() {
    publish();
    if (!shown()) return;
    const keep = body.scrollTop;
    // I602: the window stays open while you play, so a redraw (someone joins, an answer comes) keeps the field
    // or button the player was on, and the caret where it was.
    const focused = focusMark();
    body.replaceChildren(...panelNodes());
    body.scrollTop = keep;
    focused?.();
    if (revealInvite) showInvitePicker();
    if (revealGroup && people.has(revealGroup)) showGroup();
    pw.say('groups', note, noteTone);
  }

  function panelNodes() {
    const nodes = [];
    if (list) nodes.push(makeCard());
    // #1406: pending invitations come first so Join/Decline is immediately visible without scrolling.
    if (list?.invites.length) {
      nodes.push(...sectionOf('invites', GROUP_TEXT.invitations, list.invites.length, list.invites.map((g) => groupRow(g, [
        button('Join', { 'data-group-accept': String(g.id) }, () => join(g.id), { primary: true }),
        button('Decline', { 'data-group-decline': String(g.id) }, () => decline(g)),
      ], { chips: [swChip(GROUP_TEXT[g.mode])], describe: true })), { 'data-groups-invites': '' }));
    }
    // I804: who is asking to join your groups by request, for you to answer.
    const asking = (list?.groups || []).flatMap((g) => g.requests.map((r) => ({ g, r })));
    if (asking.length) {
      nodes.push(...sectionOf('asking', GROUP_TEXT.requests, asking.length, asking.map(({ g, r }) => {
        const a = avatarOf(r.name);
        return swRow({
          pic: el('span', { class: 'sw-tile social-av', 'data-hue': String(a.hue), 'aria-hidden': 'true' }, a.initial),
          name: r.name,
          meta: GROUP_TEXT.asksFor(g.name),
          actions: [
            button(GROUP_TEXT.accept, { 'data-group-ask-yes': `${g.id}:${r.id}` }, () => answerAsk(g, r, true), { primary: true }),
            button(GROUP_TEXT.declineVerb, { 'data-group-ask-no': `${g.id}:${r.id}` }, () => answerAsk(g, r, false)),
          ],
          cls: 'is-full',
          attrs: { 'data-group-ask': `${g.id}:${r.id}` },
        });
      }), { 'data-groups-asking': '' }));
    }
    // Greeters see the new players online here (features/greeters-feature.js; the server says who); under what a search found.
    const fresh = engine.query?.('groupsNewPlayers', engine);
    const freshNodes = fresh ? sectionOf('new-players', fresh.title, fresh.count, fresh.rows, { 'data-groups-new-players': '' }) : [];
    if (!search.q) nodes.push(...freshNodes);
    // Find Groups: what the search box at the top found (groups anyone can join or ask to join, by name), under the box and any invitation (W151:
    // last in the list, they were below the window's edge and the search looked as if it did nothing).
    if (list && search.busy && !search.groups) nodes.push(swEmpty('search', 'Looking…', ''));
    else if (list && search.groups) {
      if (!search.groups.length) {
        nodes.push(...sectionOf('found', GROUP_TEXT.publicGroups, 0, []));
        nodes.push(swEmpty('search', GROUP_TEXT.emptySearch.replace(/\.$/, ''), GROUP_TEXT.emptySearchLine, swBtn(GROUP_TEXT.make, { icon: 'plus', attrs: { 'data-groups-make-open': '' }, run: () => toggleMake(true) }), { 'data-groups-found-none': '' }));
      } else {
        nodes.push(...sectionOf('found', GROUP_TEXT.publicGroups, search.groups.length, search.groups.map((g) => {
          const mine = list.groups.some((m) => m.id === g.id) || g.member;
          const asked = !mine && g.mode === 'request' && list.asking.includes(g.id);
          return groupRow(g, [mine
            ? button('Chat', { 'data-group-chat': String(g.id) }, () => { openChat(groupChannel(g.id)); closePanel(); })
            : asked ? button(GROUP_TEXT.takeBack, { 'data-group-take-back': String(g.id) }, () => takeBack(g.id))
            : g.mode === 'request' ? button(GROUP_TEXT.ask, { 'data-group-ask-join': String(g.id) }, () => askToJoin(g.id), { primary: true })
            : button('Join', { 'data-group-join': String(g.id) }, () => join(g.id), { primary: true })], { chips: [mine ? swChip(GROUP_TEXT.youAreIn, 'on') : asked ? swChip(GROUP_TEXT.asked, 'acc') : g.mode === 'request' ? swChip(GROUP_TEXT.request) : null], meta: [g.description, sizeOf(g)].filter(Boolean).join(' · ') });
        }), { 'data-groups-found': '' }));
      }
    }
    if (search.q) nodes.push(...freshNodes);
    // Chat channels: the short section (Glitch listed them with the groups).
    nodes.push(...sectionOf('channels', GROUP_TEXT.channels, null, channelRows(), { 'data-groups-channels': '' }));
    if (!list) {
      nodes.push(swEmpty('people', loading ? 'Loading…' : GROUP_TEXT.failed, ''));
      return nodes;
    }
    if (!list.groups.length) {
      nodes.push(...sectionOf('mine', GROUP_TEXT.yours, `0 of ${list.max}`, []));
      nodes.push(swEmpty('people', GROUP_TEXT.emptyMineTitle, GROUP_TEXT.emptyMineLine, hallGuideLink(), { 'data-groups-none': '' }));
    } else nodes.push(...sectionOf('mine', GROUP_TEXT.yours, `${list.groups.length} of ${list.max}`, list.groups.map(myGroupRow), { 'data-groups-mine': '' }));
    return nodes;
  }

  function confirmLeave(g) {
    const text = g.members <= 1 ? GROUP_TEXT.leaveLastConfirm(g.name, { hall: g.hall }) : GROUP_TEXT.leaveConfirm(g.name, { heir: g.heir?.name || '', hall: g.hall });
    if (!engine.prompt) return leave(g);
    engine.prompt({
      modal: true,
      text,
      choices: [{ label: GROUP_TEXT.yes, value: true }, { label: GROUP_TEXT.no, value: false }],
      onChoice: (v) => { if (v === true) leave(g); },
    });
    return true;
  }

  /**
   * groupadmin: Make administrator always asks first, naming the person (the leave confirm's dialog). Yes:
   * the site makes them the administrator and you an officer (Groups::setMember role admin); the members
   * under the row and your groups list take the site's answer.
   */
  function confirmHandOver(g, p) {
    const text = GROUP_TEXT.handOverAsk(p.name, hallFeatures());
    engine.setData?.('groupsHandOverAsked', `${g.id}:${p.id}`);
    if (!engine.prompt) return false;
    engine.prompt({
      modal: true,
      text,
      choices: [{ label: GROUP_TEXT.makeAdmin, value: true }, { label: GROUP_TEXT.neverMind, value: false }],
      onChoice: (v) => { if (v === true) handOverGroup(g, p); },
    });
    return true;
  }

  async function handOverGroup(g, p) {
    if (busy) return false;
    busy = true;
    render();
    try {
      const answer = await account.handOverGroup(g.id, p.id);
      if (Array.isArray(answer?.people)) people.set(g.id, peopleOf(answer));
      const text = GROUP_TEXT.handedOver(answer?.handedOver?.name || p.name);
      say0(text);
      engine.toast?.(text, 3200);
      engine.setData?.('groupsHandedOver', `${g.id}:${p.id}`);
      return true;
    } catch (err) {
      say0(err?.message || GROUP_TEXT.failed, 'bad');
      engine.toast?.(err?.message || GROUP_TEXT.failed, 3600);
      return false;
    } finally {
      busy = false;
      render();
      refresh();
    }
  }

  // —— Messages ——
  client.on('hello', () => {
    allowed = null;
    renderTabs();
    const ask = replaced || (listAt && Date.now() - listAt >= CHATS_SYNC_MS);
    replaced = false;
    rewatch();
    // Austin 2026-12-02: the chats kept may have changed on another device (played there meanwhile).
    if (ask && !loading) refresh();
  });
  // #910: a dropped connection has no chat open: say so on each, until the next hello opens them again.
  client.on('state', ({ state } = {}) => {
    if (state === 'replaced') replaced = true;
    if (state !== 'online') places.stop();
    if (state === 'online' || !allowed) return;
    allowed = null;
    renderTabs();
  });
  document.addEventListener?.('visibilitychange', () => {
    if (document.hidden) {
      places.flush();
      remember();
    } else wake();
  });
  globalThis.addEventListener?.('pageshow', () => wake());
  globalThis.addEventListener?.('pagehide', () => {
    places.flush();
    remember();
  });
  client.on('msg:groups_status', (msg) => {
    allowed = { open: new Set(Array.isArray(msg.open) ? msg.open : []), channels: new Set(Array.isArray(msg.channels) ? msg.channels : []) };
    // Chats remembered (or asked for before the list was in): open them on this socket.
    for (const ch of [...chats.keys(), ...parked]) {
      if (allowed.open.has(ch)) {
        chatOf(ch);
        continue;
      }
      if (isChannel(ch) ? allowed.channels.has(ch) : mayOpen(ch, list)) {
        chatOf(ch);
        client.send('channel_join', { channel: ch });
      } else if (isChannel(ch)) park(ch); // #910: not allowed by this list: kept for a list that allows it
      else chats.delete(ch); // a group the site's list does not have: left, or gone
    }
    remember();
    renderTabs();
  });
  client.on('msg:channel_joined', (msg) => {
    const ch = String(msg.channel || '');
    if (!knownChat(ch)) return;
    allowed?.open.add(ch);
    const chat = chatOf(ch);
    const before = chat.mark;
    const held = chat.earlier ? chatSwears.held(chat.lines) : [];
    chat.lines = [];
    for (const raw of Array.isArray(msg.history) ? msg.history : []) {
      // G656: the server's own notices (channels.go notice: the featured street project) are kept as notes.
      if (raw?.note === true && raw.text) {
        const ev = raw.event && typeof raw.event === 'object' ? raw.event : null;
        pushLine(chat.lines, { note: true, text: formatChannelNote(String(raw.text).slice(0, 200), ev), ...(ev ? { event: ev } : {}) });
        continue;
      }
      const line = chatLine(raw);
      if (line && !engine.query?.('realtimeHidden', line.id)) pushLine(chat.lines, line);
    }
    // A new connection keeps the earlier lines you were reading, when they still meet the newest ones.
    const kept = keepEarlier(held, chat.lines);
    if (kept === chat.lines) forgetEarlier(ch, chat);
    else chat.lines = kept;
    const all = { all: chat.earlier === true };
    // CMDHELP: Live Help's welcome, after its history (groups.js CHANNEL_WELCOME).
    if (CHANNEL_WELCOME[ch]) pushLine(chat.lines, { note: true, text: CHANNEL_WELCOME[ch] }, Infinity);
    // #910: lines said while you were away (asleep, offline, reloading) are news, as lines said now are.
    // I1341: counted from the place on the account when there is one, else from the last line held here.
    const lid = placesIn ? placeOf(ch) : 0;
    const fresh = newerThan(chat.lines, lid ? { lid } : before, userId());
    chat.mark = lineMark(chat.lines, before);
    chat.joined = true;
    if (fresh && ch !== tab && !lid) chat.unread += fresh;
    remember();
    renderTabs();
    if (lid) {
      social?.newSince?.(ch, 0);
      social?.setLines(ch, chat.lines.map(drawerLine), all);
      const n = Math.max(fresh, counted.get(ch) || 0);
      counted.delete(ch);
      chat.unread = ch === tab ? 0 : n;
      social?.newSince?.(ch, n);
      renderTabs();
      return;
    }
    social?.setLines(ch, chat.lines.map(drawerLine), all);
    if (fresh && social?.unread) social.setUnread?.(ch, social.unread(ch) + fresh);
  });
  client.on('msg:channel_left', (msg) => {
    const ch = String(msg.channel || '');
    allowed?.open.delete(ch);
    if (!chats.has(ch)) return;
    // #910: a channel the new list does not allow stays remembered; a group closed by the server is gone.
    if (isChannel(ch)) park(ch);
    else chats.delete(ch);
    if (tab === ch) tab = 'street';
    remember();
    renderTabs();
  });
  client.on('msg:channel_said', (msg) => {
    const ch = String(msg.channel || '');
    const line = chatLine(msg);
    if (line?.at > 0) clockOff = Math.max(clockOff ?? -Infinity, line.at - Date.now());
    if (!line || !chats.has(ch)) return;
    // The original's client drops an ignored player's lines (RightSideManager.as:218-223).
    if (line.id !== userId() && engine.query?.('realtimeHidden', line.id)) return;
    const chat = chats.get(ch);
    // Earlier lines brought in stay while you read back; at the newest line again, only the last EARLIER_MAX do.
    if (chat.earlier && !social?.readingBack?.(ch) && chat.lines.length >= EARLIER_MAX) forgetEarlier(ch, chat);
    pushLine(chat.lines, line, chat.earlier ? Infinity : EARLIER_MAX);
    chat.mark = lineMark([line], chat.mark);
    rememberSoon();
    lastSaid = `${ch}|${line.name}|${line.text}`;
    if (ch !== tab && line.id !== userId()) chat.unread += 1;
    if (ch === tab) renderBox();
    // calls1203: a quiet group's first news hands the chat over now, lines and count together.
    const handedBefore = Boolean(social?.has?.(ch));
    renderTabs();
    if (!social) return;
    if (handedBefore) social.push(ch, drawerLine(line));
    else if (social.has?.(ch)) social.setUnread?.(ch, chat.unread);
  });
  client.on('msg:chat_deleted', (msg) => {
    const ch = String(msg.channel || '');
    const chat = chats.get(ch);
    // A reply is its thread's (chat-threads-feature), never a line of the chat.
    if (!chat || Number(msg.parent) > 0) return;
    const kept = dropLid(chat.lines, msg.lid);
    if (kept === chat.lines) return;
    chat.lines = kept;
    engine.setData?.('groupsDeleted', `${ch}:${Math.floor(Number(msg.lid))}`);
    if (ch === tab) renderBox();
    social?.setLines(ch, chat.lines.map(drawerLine));
  });
  client.on('msg:chat_edited', (msg) => {
    const ch = String(msg.channel || '');
    const chat = chats.get(ch);
    // A thread reply is handled by chat-threads-feature.
    if (!chat || Number(msg.parent) > 0) return;
    const next = applyLineEdit(chat.lines, {
      lid: msg.lid,
      text: msg.text,
      edited: msg.edited,
      revisions: Array.isArray(msg.revisions) ? msg.revisions : null,
    });
    if (next === chat.lines) return;
    chat.lines = next;
    engine.setData?.('groupsEdited', `${ch}:${Math.floor(Number(msg.lid))}`);
    if (ch === tab) renderBox();
    social?.setLines(ch, chat.lines.map(drawerLine));
  });
  // MODERATION (js/chat-purge.js): a moderator's purge takes the player's lines out of every chat now.
  client.on('msg:chat_purged', (msg) => {
    const p = purgeOf(msg);
    if (!p) return;
    for (const [ch, chat] of chats) {
      const kept = withoutPurged(chat.lines, { ...p, me: userId() });
      if (kept === chat.lines) continue;
      chat.lines = kept;
      if (ch === tab) renderBox();
    }
    engine.setData?.('groupsPurged', `${p.player}:${p.since}`);
  });
  client.on('msg:channel_note', (msg) => addNote(String(msg.channel || ''), String(msg.text || ''), msg.event || null));
  // G1300: a group of ours renamed by its administrator (the site's call, channels.go group_rename.go): tabs and lists take the name now.
  client.on('msg:group_renamed', (msg) => {
    const id = Math.floor(Number(msg.group));
    const name = String(msg.name ?? '').slice(0, 32).trim();
    if (!(id > 0) || !name || !renamed(id, name)) return;
    engine.setData?.('groupsRenamed', `${id}:${name}`);
    renderTabs();
    if (shown()) render();
  });
  // I461: one of your groups went public or private (its administrator, group_mode.go): its chip and Find Groups follow now.
  client.on('msg:group_mode', (msg) => {
    const id = Math.floor(Number(msg.group));
    if (!(id > 0) || typeof msg.private !== 'boolean') return;
    const mode = msg.private ? 'private' : msg.request === true ? 'request' : 'public';
    if (!modeChanged(id, mode)) return;
    engine.setData?.('groupsMode', `${id}:${mode}`);
    if (shown()) render();
  });
  // I960: a group's administrator took you out of it (the site's GroupRemovals): the list again, and a word.
  client.on('msg:group_out', async (msg) => {
    const id = Math.floor(Number(msg.group));
    const name = String(msg.name ?? '').slice(0, 32).trim();
    if (!(id > 0)) return;
    await loading;
    await refresh();
    chats.delete(groupChannel(id));
    people.delete(id);
    remember();
    renderTabs();
    if (!name) return;
    engine.toast?.(GROUP_TEXT.outOf(name), 5000);
    engine.pushActivity?.(GROUP_TEXT.outOf(name));
  });
  // Austin 2026-12-02: a member invited you (the site told the server, group_invite.go): the list now, a toast,
  // an Activity line, and the count on the Menu button (publish).
  client.on('msg:group_invited', (msg) => {
    const id = Math.floor(Number(msg.group));
    const name = String(msg.name ?? '').slice(0, 32).trim();
    if (!(id > 0) || !name) return;
    const by = String(msg.by ?? '').slice(0, 32).trim() || UNNAMED_PLAYER;
    const text = GROUP_TEXT.invitedYouJoin(by, name);
    if (!engine.prompt) engine.toast?.(text, 5000);
    engine.pushActivity?.(text);
    engine.setData?.('groupsInvited', `${id}:${name}`);
    // A list on its way may have been read before the invitation was stored: ask once more after it.
    const listed = Promise.resolve(loading).then(() => refresh());
    if (!engine.prompt) return;
    // hallux: a card that waits for an answer (a toast was missed), with See invitation opening Groups.
    // groupjoin (Austin 2026-12-12): it waits for the list (INVITE_CARD_WAIT_MS at most), so it can say what
    // the group is (public or private, its description); the server's group_invited carries the name only.
    let timer = 0;
    Promise.race([listed, new Promise((r) => { timer = setTimeout(r, INVITE_CARD_WAIT_MS); })]).then(() => {
      clearTimeout(timer);
      // Joined meanwhile (another window): nothing to ask.
      if (list?.groups.some((g) => g.id === id)) return;
      const info = list?.invites.find((g) => g.id === id) || null;
      engine.setData?.('groupsInviteCard', `${id}:${info ? info.mode : 'unknown'}`);
      engine.prompt({
        text: GROUP_TEXT.invitedCard(by, name, info),
        parts: inviteCardParts(by, name, info),
        choices: [{ label: GROUP_TEXT.inviteLater, value: false }, { label: GROUP_TEXT.seeInvite, value: true }],
        timeout: 30,
        timeoutValue: false,
        onChoice: (v) => { if (v === true) openPanel(); },
      });
    });
  });
  // I804: somebody asks to join a group you may answer for, or a group let you in (group_request.go).
  client.on('msg:group_request', (msg) => {
    const id = Math.floor(Number(msg.group));
    const name = String(msg.name ?? '').slice(0, 32).trim();
    if (!(id > 0) || !name) return;
    const by = String(msg.by ?? '').slice(0, 32).trim() || UNNAMED_PLAYER;
    const listed = Promise.resolve(loading).then(() => refresh());
    engine.setData?.('groupsRequest', `${msg.what}:${id}`);
    if (msg.what === 'accepted') {
      const text = GROUP_TEXT.letIn(name);
      engine.toast?.(text, JOINED_MS);
      engine.pushActivity?.(text);
      return;
    }
    const text = GROUP_TEXT.asksYou(by, name);
    engine.pushActivity?.(text);
    if (!engine.prompt) return engine.toast?.(text, 5000);
    listed.then(() => {
      const g = list?.groups.find((x) => x.id === id);
      const r = g?.requests.findLast((x) => x.name === by);
      // Answered or taken back meanwhile: nothing to ask.
      if (!r) return;
      const uid = engine.prompt({
        text,
        parts: [{ b: by }, ' asks to join ', { b: name }, '.'],
        choices: [{ label: GROUP_TEXT.declineVerb, value: 'no' }, { label: GROUP_TEXT.accept, value: 'yes' }],
        timeout: 60,
        timeoutValue: null,
        onChoice: (v) => { if (v === 'yes' || v === 'no') answerAsk(g, r, v === 'yes'); },
      });
      if (uid) askCards.set(`${id}:${r.id}`, uid);
    });
  });
  client.on('msg:party', (msg) => {
    inParty = Boolean(msg.party);
    if (!inParty && tab === 'party') tab = 'street';
    renderTabs();
  });
  client.on('error', ({ code, message }) => {
    if (code !== 'channels') return;
    const text = String(message || GROUP_TEXT.failed);
    if (knownChat(tab) && chats.has(tab)) addNote(tab, text);
    else engine.toast?.(text, 3200);
    if (/expired|not checked/.test(text) && Date.now() - tokenAt > 5000) refresh();
  });
  const timer = setInterval(() => { if (client.state === 'online') refresh(); }, WATCH_REFRESH_MS);
  timer?.unref?.();

  // The chats open last time come back (the server opens them once the list is watched).
  for (const ch of memory.open) chatOf(ch);
  // The drawer opens on its own tab (Local online): start from what it shows, not the tab remembered.
  front();
  renderTabs();
  refresh();

  return {
    client,
    get list() { return list; },
    get tab() { return front(); },
    chats,
    refresh,
    openChat,
    closeChat,
    mute,
    get kept() { return keptBody(); },
    setTab,
    say,
    join,
    leave,
    create,
    find,
    edit,
    invite,
    decline,
    openPanel,
    closePanel,
    manage,
    handOverGroup,
    confirmHandOver,
    render,
    /**
     * R5: a line said in a channel from elsewhere (chat-threads-feature's "Send in Global instead"):
     * the channel opened first when it is not (no first-time dialog), then shown in the drawer.
     */
    sayIn(channel, text) {
      const t = String(text || '').trim();
      if (!t || !knownChat(channel) || !mayOpen(channel, list)) return false;
      if (!chats.has(channel)) openChat(channel, { focus: true, intro: false });
      else if (social) {
        tab = channel;
        social.select(channel);
      }
      if (!chats.has(channel)) return false;
      return say(channel, t);
    },
    /** G1312: your groups' ids from the site's list, or null before it has come. */
    groupIds() {
      return list ? list.groups.map((g) => g.id) : null;
    },
    /** Lane hallsocial1203: your groups from the site's list ({ id, name, role, decorate, hall }), or null before it has come. */
    groupList() {
      return list ? list.groups.map((g) => ({ ...g })) : null;
    },
    /** I1226: your place in group `id` by the site's list ({ member, admin, invited, asking, full }), or null before it has come. */
    placeIn(id) {
      if (!list) return null;
      const mine = list.groups.find((g) => g.id === id) || null;
      return { member: Boolean(mine), admin: mine?.role === 'admin', invited: list.invites.some((g) => g.id === id), asking: list.asking.includes(id), full: !mine && list.groups.length >= list.max ? list.max : 0 };
    },
    /** I1226: joining, asking and taking it back from a hall's sign, as the Groups window does. */
    joinFrom({ id, name, how }) {
      return how === 'join' ? join(id, name) : how === 'ask' ? askToJoin(id, name) : takeBack(id, name);
    },
    /** I1344: the window of a new private chat with buddies (the drawer's Chat with buddies). */
    buddyChat,
    /** Lane hallsocial1203: ask the site for the list again (a role changed). */
    reload() {
      return refresh();
    },
    /** What the dock's submit does with a line (QA and tests). */
    submit(text) {
      if (!input) return false;
      input.value = text;
      let stopped = false;
      onSubmit({ preventDefault() {}, stopPropagation() { stopped = true; } });
      return stopped;
    },
  };
}

let session = null;

function ensure(engine) {
  if (session) return session;
  if (engine?.mode !== 'multiplayer' || typeof document === 'undefined') return null;
  const client = engine.query?.('realtimeClient');
  if (!client) return null;
  session = createSession(engine, client);
  globalThis.groddleGroups = session;
  return session;
}

export const groupsFeature = {
  id: GROUPS_FEATURE_ID,

  onTick(dtMs, now, engine) {
    if (engine.mode !== 'multiplayer' || !engine.started) return;
    ensure(engine);
  },

  /** The chat a typed line is for ('street', 'party' or a channel), for realtime-feature's typing mark. */
  chatTab() {
    return session ? session.tab : null;
  },

  /**
   * G1312: the ids of the groups the site's list says you are in (a group hall's street lets in its
   * members), or null before the list has come.
   */
  myGroupIds(engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return session?.groupIds?.() ?? null;
  },

  /** Lane hallsocial1203: your groups ({ id, name, role, decorate, hall }) from the site's list, or null before it has come. */
  myGroupList(engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return session?.groupList?.() ?? null;
  },

  /** I1226 (features/hall-sign-about-feature.js): your place in a group, or null before your list has come. */
  groupPlace(id, engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return session?.placeIn?.(Number(id)) ?? null;
  },

  /** I1226: join, ask to join or take that back ({ id, name, how: 'join' | 'ask' | 'back' }); a promise, true once the site has it. */
  groupJoinFrom(what, engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.joinFrom?.(what) ?? null;
  },

  /** Greeters (greeters-feature): ask the site for the list again (a new watch token: the server learns gr). */
  groupsRefresh(engine) {
    if (engine?.mode !== 'multiplayer') return null;
    return ensure(engine)?.refresh() || null;
  },

  /** Greeters: open a channel without the first-time dialog or taking the tab; true when asked. */
  groupsOpenChat(channel, engine) {
    if (engine?.mode !== 'multiplayer') return null;
    const s = ensure(engine);
    if (!s) return null;
    s.openChat(channel, { focus: false, intro: false });
    return true;
  },

  /** hallux: the Groups window, its Find box searching for `name` (a hall lot's "About this group"). */
  groupsFind(name, engine) {
    if (engine?.mode !== 'multiplayer') return null;
    const s = ensure(engine);
    if (!s) return null;
    s.openPanel();
    s.find(String(name || '').slice(0, 40));
    return true;
  },

  /** Greeters: draw the Groups panel again when it is open. */
  groupsRender(engine) {
    if (engine?.mode !== 'multiplayer') return null;
    session?.render?.();
    return true;
  },

  /** R5: chat-threads-feature's "Send in Global instead": the words said in that channel; true when sent. */
  chatSayIn(channel, text, engine) {
    if (engine?.mode !== 'multiplayer') return false;
    return Boolean(ensure(engine)?.sayIn(channel, text));
  },
};
