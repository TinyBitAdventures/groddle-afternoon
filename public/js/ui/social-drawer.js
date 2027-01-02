/**
 * The Social drawer (phase 2 modern skin; the HUD mock's right-hand drawer, Warm paper).
 *
 * One place on the right for what the game says and what players say. Its tab row is always the
 * same five (Austin's option A, 2026-11-02, after ticket 37: with many chats open the row ran off
 * the drawer and Local went out of sight): Activity (the notifier's log, js/notify.js: the same
 * entries, no second log), Local (the street's chat), Global (Global Chat: features/groups-feature.js
 * joins it when you pick the tab), Buddies (who is online and where: features/buddies-feature.js),
 * and Chats, a list of every other conversation: Private (your party, your Butler's IMs), Groups
 * (your groups' chats) and Channels (Live Help, the Trade Channel), each row with its avatar, name,
 * a short note, its last line and its unread count, unread and newest first. Picking a row opens
 * that conversation under a "‹ Chats" bar (the Chats tab stays selected); back goes to the list.
 * The client kept Local on screen and picked the other chats from its contact list
 * (RightSideView.as 195-199, ContactList.as 120-307), which is what the list is. Solo has Activity
 * only, with the chat input under it (solo's Local chat: Feat lines, hi, slash commands).
 *
 * - Open it is 300 px wide at the default font (--drawer-w, 18.75rem), at most 600 px tall, top right under the top bar.
 *   Collapsed it is a 44 px rail (--rail-w) of the same tabs with unread badges (Chats with the
 *   total of its conversations). It opens by default at 1440 px wide and up and starts as the rail
 *   below; the player's own choice is kept (localStorage SOCIAL_STORE_KEY, every access in
 *   try/catch: a private window just gets the default again).
 * - A phone (report #100: the window's short side under PHONE_SIDE, portrait or landscape) always
 *   starts as the rail, whatever was chosen before: open, the drawer covers most of a phone's screen.
 *   There the close arrow is a full finger-sized target, clear of the "X online, X here" row under it
 *   (style.css SOCIAL phone rules): a tap near the small arrow had gone to that row, which opens Buddies.
 * - The drawer is #local-chat-dock (so the tutorial's rule hiding Local chat,
 *   body.nx-hide-chat #local-chat-dock in newxp-feature, hides it too) and holds
 *   #local-chat-form and #local-chat-input as they were, so the game's submit
 *   handler, the slash commands and every feature reading the input work as before.
 * - The input keeps what you said: Up and Down walk back through it. "/" opens the
 *   drawer on Local with the slash typed in its box, ready for a command (#1197, as the
 *   client did), unless something else has the keyboard.
 * - Keys (ticket 37): a click never takes the keyboard (the arrow keys keep walking the avatar).
 *   With a tab focused (Tab to it) the arrow keys move along the row, with a ring round it; in the
 *   Chats list Up and Down move between rows and Enter opens one; Escape in a conversation goes
 *   back to the list, and Escape again (or on the row) gives the keys back to the game.
 * - Tab (#2014, restored: RightSideView.as focusCycle 134-168) goes from the game to the chat in front, then to the other
 *   one, then back to the game (chatCycle). Anywhere else (a window, a button, a menu) it is the browser's own Tab, and
 *   Shift+Tab from the game reaches the buttons, from the chat box the drawer's.
 * - The world canvas is not resized: the drawer sits over the world. inset() says how
 *   much of the right edge it covers, so the notices (js/notify-view.js) centre in what
 *   is left.
 *
 * Features hand their lines and views over (engine.social): channel(id, opts) makes or
 * changes a conversation, push(id, line) adds a line, setLines(id, lines) replaces them,
 * drop(id) takes one away, select(id) brings one to the front (in Chats unless it is a tab),
 * refresh() redraws after their data changed, statusSlot holds the realtime state pill.
 *
 * RIGHTCLICK (Austin 2026-11-03, right-click audit later batch item 2): in every chat a speaker's
 * name is a button (Local, Global, the groups, the party, IMs, Live Help, the Trade Channel); a
 * left click, a right-click, Enter or Shift+F10 on it opens that player's menu from a list
 * (playerMenu: game.js openPlayerListMenu, js/ui/player-menu.js), as Glitch's name links did
 * (glitch-client port/RightSideManager.as 305-307, view/ui/TSLinkedTextField.as 105-106). The rest
 * of the line stays plain text: selecting it and the browser's Copy work as before, and a
 * right-click on a name inside selected text keeps the browser's menu too. Your own lines ("You")
 * and lines with no player behind them (notes, the Butler, Feat lines) have no button. A Buddies
 * row opens the same menu (item 3): a click on the row, a right-click, a long press on touch, Enter
 * or Shift+F10 on its name; its IM and Visit chips act as before (Glitch's contact rows,
 * view/ui/chat/ContactElement.as 267-271). A Chats row (item 5) has a menu of its own, by a
 * right-click, a long press, Shift+F10 or the Menu key: Open (what a click does), then that
 * conversation's head buttons (Who is here, Manage for a group, and Close for a group or a channel, Leave for the
 * party, Close for an IM), and for an IM the other player's menu from a list (without IM: Open is
 * the IM). The menu closes when the drawer collapses or the tab changes.
 *
 * REACTIONS (js/chat-reactions.js, js/ui/reaction-strip.js; Austin 2026-11-04): online, a line handed over
 * with a reaction key (`rk`: a Local, party, channel or group line's id from the server, or an IM line's)
 * has an add-reaction button and its chips under the words; features/chat-reactions-feature.js connects
 * the sender (reactions.connect) and hands each line's reactions over (reactions.set). A change redraws
 * only that line's chips, in place: the rows and their words stay, so a selection survives it too.
 *
 * THREADS (js/chat-threads.js; Austin 2026-11-04): a conversation handed over with `threads: true` (Global
 * Chat, Live Help, the Trade Channel, the groups, IMs; never Local or the party) gives each line with a key a
 * "Reply in thread" button beside its reaction button and, once it has replies, a "3 replies · Ada" button
 * under it (redrawn in place, keyed by the line's `rk`). Either opens the thread in place: a "‹ Back" head,
 * the line, its replies (names, links, reactions as in the log) and the input sending there; Escape or Back
 * goes back to the conversation. Replies never show in the conversation's own log.
 * features/chat-threads-feature.js connects the sender (threads.connect) and hands the replies over.
 *
 * MODERATION (js/chat-delete.js; register G567, Austin 2026-11-07): once a feature connects a moderator
 * (features/groups-feature.js), a line it says yes to (an administrator: Global Chat, Live Help and the
 * Trade Channel, their threads' replies too; a player: their own line for ten minutes after saying it,
 * js/chat-edit.js mayDeleteOwn) has a small Delete line button after its reply and edit
 * buttons, shown as that one is. It opens the game's menu (context-menu.js) to confirm: "Delete this line
 * for everyone?", Delete for everyone or Cancel, Cancel focused. Delete for everyone hands the line to the
 * moderator; the line leaves when the realtime server says it was deleted (chat_deleted).
 *
 * PURGE (js/chat-purge.js; Austin 2026-11-09): purge(test) takes every line `test` says yes to out of
 * every conversation and thread (a moderator's purge: chat_purged, features/chat-purge-feature.js).
 * Nothing in the drawer reports an IM: no IM's words go to moderation (Austin 2026-11-09).
 *
 * FIND (#223, a player 2026-11-12): the Activity tab has a magnifying glass in the drawer's head. It opens a
 * search box over the log ([data-social-find-bar], #social-find-input) that shows only the entries whose
 * words hold every word typed (any case, accents folded: activityMatches); Esc in the box clears it and
 * closes it, and the keys go back to the game. Leaving Activity clears it too. Only the drawer's own
 * Activity log is searched (Modern, and Classic where the drawer's Activity view is the pane).
 *
 * WHO'S HERE (#415, register G884; Austin 2026-11-16): online, the Local tab's head has a "Who's here"
 * button beside the emotes. It opens a list over the lines (js/whos-here.js): "People here (N)", you
 * first, then everyone on the street in the order they came, each row a name over the site's face where
 * it has one (the lettered circle otherwise); a row opens that player's menu as their Glitch does (a
 * click, a right-click, a long press, Enter or Shift+F10 on the name; yours has none), and the line under
 * it says how many other players are online (the presence line's count). Glitch showed the same people
 * as the Local pane title's tip, "People here (N): You, A and B" (ChatArea.as getTip 795-801,
 * RightSideManager.as localTooltip 1212-1255). Someone you block is left out, of the list and of the
 * presence line's "here", as their lines are elsewhere. A tap on the presence line (the drawer's top line,
 * "N buddies online · N here · N online") opens Local with the list open. QA: canvas data socialWhoNames
 * (the names listed, '' while shut).
 *
 * LARGE (I1392, js/ui/social-big.js; Austin 2026-12-31): Social as big as the window, the street in it, a second chat
 * open beside the one in front. That module lays it out; the drawer stays the one owner of the chats, the box and
 * the keys: beside(id, box) names the second chat (its lines count as read, / and Tab go to its box), sayIn(id, text)
 * says words there without leaving the chat in front.
 *
 * QA: canvas data socialThread (chat|key of the thread open, or ''), socialThreadReplies (how many it
 * shows), socialOpen (open|rail), socialTab (the tab selected: activity, local, global,
 * buddies or chats), socialChat (the conversation open in Chats, or ''), socialTabs (the row),
 * socialChats (the list's ids in order), socialUnread (id:n,... for every tab and conversation with
 * news, chats:n the Chats total); window.groddleSocial.
 */
import { colorizeAmounts } from '../notify-view.js?v=8c23c09e';
import { bindContextTrigger, MORE_KEYS_LABEL } from './context-menu.js?v=9d937dd7';
import { IM_VERB_ID } from '../player-im.js?v=594fe9d6';
import { selectionCovers } from './context-guard.js?v=0f71ac17';
import { expandChatLinks, gameLinkWords, plainGameLinks, rememberChatLink } from '../chat-game-links.js?v=f6935cd8';
import { appendLinkedText, linkifyTextNodes, quoteOf, spoilerCommand, withoutBoldMarks } from '../chat-links.js?v=b227b1a5';
import { EXTRAS_TEXT } from '../chat-extras.js?v=7918266b';
import { isTeam, onNameMarks, statusControl, statusNode, teamMark, webMark } from '../name-marks.js?v=67512463';
import { NAME_COLOUR_TEXT, nameColourOfRow, nameColourRows, onNamePicks, playerNameSlot } from '../name-colours.js?v=c625f294';
import { bindChatInput, newLineButton, putSlash } from './chat-input.js?v=f9d7e0d3';
import { bindCommandList } from './command-list.js?v=d3ab68ba';
import { bindChatPicker } from './chat-picker.js?v=3d4b04e5';
import { callsMe, knownNames, myName, noteName, setMyName } from '../chat-mentions.js?v=3adc784d';
import { WORLD_SELECTOR } from './focus-return.js?v=da190597';
import { createNodeCache, pressLeavesKeys, reconcileChildren, uniqueKeys } from './keyed-nodes.js?v=9ab4de5c';
import { createReactionUI } from './reaction-strip.js?v=4653a6c3';
import { sameWords } from '../chat-reactions.js?v=e2534d9c';
import { THREAD_TEXT, mergeReplies, normalSummary, summaryText } from '../chat-threads.js?v=6357fce1';
import { buddyFaceUrl } from '../buddy-list.js?v=cf1b1f9d';
import { avatarOf, createBuddyFaces } from './buddy-face.js?v=21ab86ac';
import { WHOS_HERE_TEXT, streetOthers, whosHereView } from '../whos-here.js?v=82e3aca7';
import { DELETE_CONFIRM_FOCUS, DELETE_TEXT, deleteConfirmRows } from '../chat-delete.js?v=c13de035';
import { EDIT_TEXT, cleanEditText, formatRevisionTime } from '../chat-edit.js?v=ce8451ec';
import { htmlToText } from '../html-text.js?v=4835aba1';
import { BUDDY_SORTS, BUDDY_SORT_TEXT } from '../buddies.js?v=b2348885';
import { APPEAR_OFFLINE_TEXT, appearOfflineSwitch } from '../appear-offline.js?v=0da37e0c';
import { PLACE_TEXT } from '../chat-places.js?v=529a564d';
import { NEW_PLAYERS_TEXT } from '../greeters.js?v=4c58034f';
import { isBuddyChat } from '../buddy-chats.js?v=74ceb18c';
import { SNAP_PICK_ICON, SNAP_PICK_TEXT, backToBox, openSnapPick, putInBox } from '../chat-snap-pick.js?v=fb406842';
import { PUBLIC_CHATS, TRANSLATE_TEXT, createChatTranslator } from '../chat-translate.js?v=4d6e5c91';
import { followEnd } from './follow-end.js?v=eab8cf24';

export const SOCIAL_STORE_KEY = 'groddle-social-drawer';
/** #1361 Option A: optional Focus follows mouse (Chat <-> Game) preference, off by default; it follows the character (js/synced-prefs.js). */
export const FOCUS_FOLLOWS_MOUSE_STORAGE_KEY = 'groddle.focusFollowsMouse';
export const FOCUS_FOLLOWS_MOUSE_EVENT = 'groddle:focus-follows-mouse';
export const FOCUS_FOLLOWS_MOUSE_DEFAULT = false;
export const FOCUS_FOLLOWS_MOUSE_LABEL = 'Focus follows mouse';
export const FOCUS_FOLLOWS_MOUSE_HINT = 'Move the pointer over chat to type, or over the game to walk, without clicking.';
export const FOCUS_FOLLOWS_MOUSE_SHORT_HINT = 'Point over chat to type, or over the game to walk.';
/** The drawer opens by default at this window width and up (the mock's 1440 rule). */
export const OPEN_MIN_WIDTH = 1440;
/** A time line goes into the scrollback when this long has passed since the line before. */
export const TIME_GAP_MS = 5 * 60 * 1000;
export const LINE_LIMIT = 200;
/**
 * A Local note and an Activity notice with the same words this close together are one event said
 * twice (a toast and its Local line): the Classic Local Chat / Activity pane shows it once.
 */
export const SAID_TWICE_MS = 2000;
export const HISTORY_LIMIT = 50;
/** The Global tab before groups-feature has joined Global Chat. */
export const GLOBAL_WAIT = 'Joining Global Chat…';
/** The Chats list with nothing in it. */
export const CHATS_EMPTY = 'Your party, your Butler, your groups, Live Help and the Trade Channel show here. Open a channel or a group from Menu, Groups.';

const ORDER = { activity: 0, local: 10, global: 15, party: 20, channel: 30, buddies: 90 };

/** The tabs that are always in the row (online), in order; every other conversation is in Chats. */
export const FIXED_TABS = Object.freeze(['activity', 'local', 'global', 'buddies']);
/** I1344: the button over the Chats list. */
const BUDDY_CHAT_TEXT = Object.freeze({ button: 'Chat with buddies', tip: 'Start a private chat with up to nine of your buddies' });
/** The row's last tab: the list of the other conversations. */
export const CHATS_TAB = 'chats';
/** A tab's label when its conversation's own name is too long for the row. */
export const TAB_LABELS = Object.freeze({ global: 'Global' });
/** The Chats list's sections, in order. */
export const CHAT_SECTIONS = Object.freeze([
  // I1317: Live Help first, where a new player looks (it was last, and questions there went unseen).
  Object.freeze({ id: 'help', title: 'Help' }),
  Object.freeze({ id: 'private', title: 'Private' }),
  Object.freeze({ id: 'groups', title: 'Groups' }),
  Object.freeze({ id: 'channels', title: 'Channels' }),
]);

/** PURE: a conversation's section: its own word, else by its id (help its own; party, butler and im:* private, group:* a group, the rest channels). */
export function sectionOf(id, section = '') {
  if (CHAT_SECTIONS.some((s) => s.id === section)) return section;
  const v = String(id || '');
  if (v === 'help') return 'help';
  if (v === 'party' || v === 'butler' || v.startsWith('im:')) return 'private';
  if (v.startsWith('group:')) return 'groups';
  return 'channels';
}

/** PURE: the row of tabs: the fixed ones there are, then Chats (online, or once there is a conversation). */
export function tabRow(ids, { online = false } = {}) {
  const have = new Set(ids || []);
  const row = FIXED_TABS.filter((id) => have.has(id));
  const others = [...have].filter((id) => !FIXED_TABS.includes(id));
  if (online || others.length) row.push(CHATS_TAB);
  return row;
}

/**
 * PURE: the Chats list: [{ id, title, rows }] for the sections with conversations, each section's
 * rows unread first, then newest (by the last line's time), then by name.
 * `convs`: [{ id, label, section, unread, lastAt }].
 */
export function chatSections(convs) {
  const out = [];
  for (const s of CHAT_SECTIONS) {
    const rows = (convs || []).filter((c) => sectionOf(c.id, c.section) === s.id).sort((a, b) =>
      Number((b.unread || 0) > 0) - Number((a.unread || 0) > 0)
      || (Number(b.lastAt) || 0) - (Number(a.lastAt) || 0)
      || String(a.label).localeCompare(String(b.label)));
    if (rows.length) out.push({ id: s.id, title: s.title, rows });
  }
  return out;
}

/** PURE: a list row's last line: "You: …" or "Name: …", only the words in a private chat with that one person; '' for none. */
export function lastLineText(lines, { label = '', section = '' } = {}) {
  const l = (lines || []).at(-1);
  if (!l) return '';
  if (l.note) return plainGameLinks(l.text || '');
  const who = l.mine ? 'You' : String(l.name || 'Someone');
  const said = withoutBoldMarks(l.text || '');
  return section === 'private' && !l.mine && who === label ? said : `${who}: ${said}`;
}

const QUOTE_TEXT = Object.freeze({ button: 'Quote', label: (name) => (name ? `Quote ${name}` : 'Quote your line') });

const ICONS = {
  translate: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 5h9M7 3v2M9.5 5c-.6 3-2.9 5.6-6 6.8M4.6 7.4c1 2 2.7 3.5 4.9 4.4M10.5 17l3.4-8 3.4 8M11.7 14.4h4.4"/></svg>',
  poll: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 5h9M4 10h12M4 15h6"/></svg>',
  pin: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M5 1h6v1.6L10 4v3.4l2.6 2.4V11H8.8v3.4L8 16l-.8-1.6V11H3.4V9.8L6 7.4V4L5 2.6z"/></svg>',
  quote: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M4 11.2C4 7.6 5.9 5.3 8.6 4.6l.5 1.2c-1.6.6-2.5 1.7-2.6 3h2.4v5H4zm7 0c0-3.6 1.9-5.9 4.6-6.6l.5 1.2c-1.6.6-2.5 1.7-2.6 3h2.4v5H11z"/></svg>',
  // #1656: a muted tab's mark (a bell, struck through), beside its quiet count.
  muted: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4.5 10.5V7a3.5 3.5 0 0 1 6-2.45M11.5 7v3.5l1 1.5h-9"/><path d="M6.5 13.5a1.6 1.6 0 0 0 3 0"/><path d="m2.5 2.5 11 11"/></svg>',
  expand: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="m12 5-5 5 5 5"/></svg>',
  collapse: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="m6 4 4 4-4 4"/></svg>',
  chev: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="m4.5 3 3 3-3 3"/></svg>',
  activity: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2.5 10h3l2-5 3.5 10 2-5h4.5"/></svg>',
  local: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3.5 4.5h13v9h-7l-4 3v-3h-2z"/></svg>',
  party: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="7" cy="7.5" r="2.5"/><circle cx="13.5" cy="8" r="2"/><path d="M2.5 16c.5-2.8 2.3-4.2 4.5-4.2s4 1.4 4.5 4.2M12 12.2c2.2-.4 4.4.8 5 3.8"/></svg>',
  channel: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2.5 3.5h10v7h-5l-3 2.5v-2.5h-2z"/><path d="M14.5 7.5h3v7h-1.5v2.5l-3-2.5h-4v-2"/></svg>',
  chats: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M2.5 4h11M2.5 8h11M2.5 12h7"/></svg>',
  thread: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 4.5h10v6.5H8l-3 2.5V11H3z"/><path d="M15 8h2v6.5h-1.5V17l-3-2.5H10"/></svg>',
  edit: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M13.8 3.6a1.8 1.8 0 0 1 2.6 2.6l-9 9-3.6.9.9-3.6 9.1-8.9z"/><path d="m11.8 5.6 2.6 2.6"/></svg>',
  hide: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2.5 10S5.3 5 10 5s7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5zM4 16.5 16 3.5"/></svg>',
  trash: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 6h12M8 6V4.5h4V6M5.5 6l.8 10h7.4l.8-10M8.5 9v4.5M11.5 9v4.5"/></svg>',
  back: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="m7.5 3-3 3 3 3"/></svg>',
  buddies: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="9" cy="7" r="3"/><path d="M3.5 16.5c.6-3 2.8-4.7 5.5-4.7 1.2 0 2.3.3 3.2 1M15 11.5v5M12.5 14h5"/></svg>',
  find: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="8.5" cy="8.5" r="5"/><path d="m12.3 12.3 4.2 4.2"/></svg>',
  send: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3.5 10 16.5 4l-4 12-2.5-5z"/></svg>',
};

/** #223: the Activity search's words. */
export const FIND_TEXT = Object.freeze({
  open: 'Search Activity',
  label: 'Search Activity',
  placeholder: 'Search Activity',
  none: (q) => `Nothing in Activity matches “${q}”.`,
});

/** The search of a channel or a group (I1342): asked of the site when Enter is pressed. */
export const CHAT_FIND_TEXT = Object.freeze({
  open: (name) => `Search ${name}`,
  hint: 'Type a word and press Enter.',
  wait: 'Looking…',
  failed: 'That search did not work. Try again in a moment.',
  found: (n, more) => (more ? `The newest ${n} lines` : n === 1 ? '1 line' : `${n} lines`),
  since: (day) => `Chat is kept from ${day}.`,
  more: 'Search by player or day',
});

/** PURE: the site's word for a tab whose lines can be searched ('' for every other: Local, your party, the Greeters, an IM). */
export function chatSearchKey(id) {
  if (id === 'global' || id === 'help' || id === 'trade') return id;
  const g = /^group:([1-9]\d*)$/.exec(String(id || ''));
  // I1344: a private chat of buddies is not searched, as an IM is not.
  return g && !isBuddyChat(g[1]) ? `group-${g[1]}` : '';
}

/** Lower case, accents folded, tags and runs of space taken out: what the Activity search compares. */
export function foldFind(s) {
  return htmlToText(String(s ?? '').replace(/<[^>]*>/g, ' '), { collapse: true })
    .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
}

/** #223: whether an Activity entry holds every word of the query (its words, or its markup's text). An empty query matches all. */
export function activityMatches(entry, query) {
  const words = foldFind(query).split(' ').filter(Boolean);
  if (!words.length) return true;
  if (!entry || entry.sep) return false;
  const hay = foldFind(`${entry.text ?? ''} ${entry.html ?? ''} ${entry.more ?? ''}`);
  return words.every((w) => hay.includes(w));
}

/** "9:31 AM": the scrollback's time lines and the Activity entries' times. */
export function clockLabel(ms) {
  const d = new Date(ms);
  const h = d.getHours();
  return `${((h + 11) % 12) + 1}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** W590: a line that reaches you this long after it was written says when that was. */
export const LATE_MS = 5 * 60 * 1000;
const CAME_LATE = 1;
const SAYS_LATE = 2;

const dayKeyOf = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** "Today", "Yesterday", "Wednesday, Nov 11" (and the year when it isn't this one). */
export function dayLabel(ms, now = Date.now()) {
  if (dayKeyOf(ms) === dayKeyOf(now)) return 'Today';
  if (dayKeyOf(ms) === dayKeyOf(now - 86400000)) return 'Yesterday';
  const o = { weekday: 'long', month: 'short', day: 'numeric' };
  if (new Date(ms).getFullYear() !== new Date(now).getFullYear()) o.year = 'numeric';
  return new Date(ms).toLocaleDateString([], o);
}

/** W590: "Saturday, January 2, 2027 at 9:31 AM": a line's own time, in its tooltip. '' for none. */
export function fullTime(ms) {
  if (!(ms > 0)) return '';
  const day = new Date(ms).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  return `${day} at ${clockLabel(ms)}`;
}

/** W590: "sent 9:31 AM" (with the day when it was another one), on a line that came late. */
export function sentLabel(ms, now = Date.now()) {
  const day = dayLabel(ms, now);
  return `sent ${day === 'Today' ? '' : `${day === 'Yesterday' ? 'yesterday' : day}, `}${clockLabel(ms)}`;
}

/**
 * Items with a time line before the first and before each that comes TIME_GAP_MS
 * or more after the one before: [{ sep: 'Today · 9:31 AM' }, item, item, { sep: '9:40 AM' }, ...].
 * Austin 2026-11-12: the first time line of each day names the day, so a log that runs past
 * midnight says which day its lines are from.
 */
export function withTimeLines(items, atOf = (x) => x.at, gap = TIME_GAP_MS, now = Date.now()) {
  const out = [];
  let last = null;
  let lastDay = '';
  for (const it of items) {
    const at = Number(atOf(it)) || 0;
    const day = dayKeyOf(at);
    if (day !== lastDay) {
      out.push({ sep: `${dayLabel(at, now)} · ${clockLabel(at)}` });
      lastDay = day;
    } else if (last === null || at - last >= gap) out.push({ sep: clockLabel(at) });
    last = at;
    out.push(it);
  }
  return out;
}

/** The badge's words: up to 99, then 99+. */
export function badgeText(n) {
  return n > 99 ? '99+' : String(n);
}

/** Open or rail when the player has not chosen: open from OPEN_MIN_WIDTH up. */
export function defaultOpen(width) {
  return Number(width) >= OPEN_MIN_WIDTH;
}

/** A window whose short side is under this is a phone's (report #100): the drawer starts as the rail there. */
export const PHONE_SIDE = 500;

/** PURE: a phone-sized window (its shorter known side under PHONE_SIDE; an unknown size is not). */
export function phoneSized(width, height) {
  const sides = [Number(width), Number(height)].filter((n) => Number.isFinite(n) && n > 0);
  return sides.length > 0 && Math.min(...sides) < PHONE_SIDE;
}

/**
 * PURE: open or the rail when the game starts: the rail on a phone (report #100), else the player's
 * choice (true, false or null), else the window's default.
 */
export function startsOpen(width, height, choice = null) {
  if (phoneSized(width, height)) return false;
  return choice ?? defaultOpen(width);
}

/** The player's choice: true (open), false (rail) or null (none yet). */
export function readChoice(storage) {
  try {
    const v = storage?.getItem(SOCIAL_STORE_KEY);
    return v === 'open' ? true : v === 'rail' ? false : null;
  } catch {
    return null;
  }
}

export function writeChoice(storage, open) {
  try {
    storage?.setItem(SOCIAL_STORE_KEY, open ? 'open' : 'rail');
    return true;
  } catch {
    return false;
  }
}

/** What you said, for Up and Down in the input (newest last, no repeats in a row). */
export function createHistory(limit = HISTORY_LIMIT) {
  const said = [];
  let at = -1;
  return {
    push(text) {
      const t = String(text || '').trim();
      at = -1;
      if (!t || said[said.length - 1] === t) return;
      said.push(t);
      while (said.length > limit) said.shift();
    },
    /** The line before the one showing (Up); null when there is none. */
    up() {
      if (!said.length) return null;
      at = at < 0 ? said.length - 1 : Math.max(0, at - 1);
      return said[at];
    },
    /** The line after (Down); '' past the newest; null when not walking. */
    down() {
      if (at < 0) return null;
      at += 1;
      if (at >= said.length) {
        at = -1;
        return '';
      }
      return said[at];
    },
    reset() {
      at = -1;
    },
    /**
     * Whether Up and Down may change what the box holds: nothing, or a line you said, as it was. Words of
     * your own stay: "if they have typed something that isn't in the history, then don't change the
     * textfield" (glitch-client ChatArea.as handleHistory 611-614, RightSideManager.as stringInHistory).
     */
    may(text) {
      const t = String(text || '');
      return t === '' || said.includes(t);
    },
    get lines() {
      return [...said];
    },
  };
}

/** A name's initial and a colour slot (0-7) for the round avatar (js/ui/buddy-face.js). */
export { avatarOf };

/** "Ada: hi" (a solo chat line in the Activity log) as name and words, or null. */
export function splitChat(text) {
  const m = /^([^:]{1,40}):\s(.+)$/s.exec(String(text || ''));
  return m ? { name: m[1], text: m[2] } : null;
}

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

function storageOf() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

/** PURE (#1361): stored Focus follows mouse value as boolean; anything else is the default (false). */
export function parseFocusFollowsMouse(v) {
  if (v === 'on' || v === true || v === '1' || v === 'true') return true;
  if (v === 'off' || v === false || v === '0' || v === 'false') return false;
  return FOCUS_FOLLOWS_MOUSE_DEFAULT;
}

export function loadFocusFollowsMouse(storage) {
  try {
    return parseFocusFollowsMouse(storage?.getItem(FOCUS_FOLLOWS_MOUSE_STORAGE_KEY) ?? null);
  } catch {
    return FOCUS_FOLLOWS_MOUSE_DEFAULT;
  }
}

export function saveFocusFollowsMouse(on, storage) {
  try {
    storage?.setItem(FOCUS_FOLLOWS_MOUSE_STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    /* private window or blocked storage */
  }
}

/**
 * #1361: Focus follows mouse setting for one window (tests pass a fake storage).
 * Off by default; set() persists to localStorage, notifies onChange listeners, and dispatches
 * `groddle:focus-follows-mouse`.
 */
export function createFocusFollowsMouse({ win = globalThis, storage } = {}) {
  const store = storage !== undefined ? storage : storageOf();
  let on = loadFocusFollowsMouse(store);
  const listeners = new Set();
  return {
    get: () => on,
    set(v) {
      const next = Boolean(v);
      if (next === on) return on;
      on = next;
      saveFocusFollowsMouse(on, store);
      for (const fn of [...listeners]) {
        try { fn(on); } catch (err) { console.error(err); }
      }
      try {
        if (typeof win?.CustomEvent === 'function') {
          win.dispatchEvent(new win.CustomEvent(FOCUS_FOLLOWS_MOUSE_EVENT, { detail: { on } }));
        }
      } catch { /* no window events in tests */ }
      return on;
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

const focusFollowsSetting = createFocusFollowsMouse();
export const focusFollowsMouseOn = () => focusFollowsSetting.get();
export const setFocusFollowsMouse = (on) => focusFollowsSetting.set(on);
export const onFocusFollowsMouseChange = (fn) => focusFollowsSetting.onChange(fn);
export const focusFollowsMouse = focusFollowsSetting;

const CHAT_INPUT_SELECTOR = '#local-chat-input, .classic-lower-input, .big-side-input';
const OTHER_EDITABLE_SELECTOR = 'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]):not([type="reset"]), textarea, select, [contenteditable="true"], [contenteditable=""]';
const BLOCKING_OVERLAY_SELECTOR = 'dialog[open], [aria-modal="true"], [role="dialog"], .glitch-modal:not([hidden]), .ctx-menu:not([hidden]), #verb-menu:not([hidden]), #pack-popover:not([hidden]), .count-pop:not([hidden]), .player-menu:not([hidden])';

/** PURE (#1361): whether `el` is a primary chat input (#local-chat-input, Classic's .classic-lower-input or large Social's .big-side-input). */
export function isChatInputElement(el) {
  if (!el) return false;
  if (typeof el.matches === 'function') return el.matches(CHAT_INPUT_SELECTOR);
  return el.id === 'local-chat-input' || ['classic-lower-input', 'big-side-input'].some((c) => Boolean(el.classList?.contains?.(c)));
}

function isNodeHidden(node, win = globalThis) {
  let cur = node;
  while (cur) {
    if (cur.hidden) return true;
    if (cur.style?.display === 'none' || cur.style?.visibility === 'hidden') return true;
    if (cur.classList?.contains?.('hidden')) return true;
    cur = cur.parentElement || null;
  }
  if (typeof win?.getComputedStyle === 'function' && node?.nodeType === 1) {
    try {
      const cs = win.getComputedStyle(node);
      if (cs?.display === 'none' || cs?.visibility === 'hidden') return true;
    } catch { /* ignore in tests */ }
  }
  return false;
}

/** #1361: true when any modal, dialog, context menu, or start/loading overlay is open in `doc`. */
export function hasBlockingOverlay(doc = globalThis.document, win = doc?.defaultView || globalThis) {
  if (!doc) return false;
  if (doc.body?.classList?.contains?.('is-booting')) return true;
  const start = doc.getElementById?.('overlay');
  if (start && !start.hidden && !start.classList?.contains?.('hidden') && !isNodeHidden(start, win)) return true;
  const nodes = doc.querySelectorAll?.(BLOCKING_OVERLAY_SELECTOR) || [];
  for (const n of nodes) {
    if (!isNodeHidden(n, win)) return true;
  }
  return false;
}

/** Where the mouse last was, by window: { x, y } on the screen. */
const mouseAt = new WeakMap();
/** Keeps mouseAt for `win` from the first hover that asks. */
function watchMouse(win) {
  if (!win || typeof win.addEventListener !== 'function' || mouseAt.has(win)) return;
  mouseAt.set(win, null);
  const note = (e) => { if (e.pointerType !== 'touch') mouseAt.set(win, { x: e.screenX, y: e.screenY }); };
  for (const type of ['pointermove', 'pointerdown', 'pointerup']) win.addEventListener(type, note, { capture: true, passive: true });
}
/**
 * Whether the page moved under a mouse that lies still: the browser says it "entered" what is there now, at the place
 * it already was. A mouse that comes in says so before its move is told, so its place is a new one.
 */
function pageMovedUnder(e, win) {
  const at = win && mouseAt.get(win);
  return Boolean(at) && Number.isFinite(e?.screenX) && e.screenX === at.x && e.screenY === at.y;
}

/**
 * #1361: true when a pointerenter event must be ignored (touch input, an active drag, or, as large Social opens
 * and closes, a page that moved under a still mouse: the chat took the keys as you went back to the game).
 */
export function isIgnoredHoverEvent(e, { isDragging = null, win = null } = {}) {
  if (pageMovedUnder(e, win)) return true;
  if (e?.pointerType === 'touch') return true;
  if (e && typeof e.buttons === 'number' && e.buttons !== 0) return true;
  if (typeof isDragging === 'function' && isDragging()) return true;
  return false;
}

/**
 * #1361: pointer entered the game canvas. When Focus follows mouse is enabled (not touch/dragging,
 * no modal/dialog/overlay open, and focus is currently in a chat input or body/root), blur an active
 * chat input and focus `canvas`.
 */
export function handleCanvasHoverFocus(e, {
  canvas,
  doc = canvas?.ownerDocument || globalThis.document,
  win = doc?.defaultView || globalThis,
  enabled = focusFollowsMouseOn,
  isBlocked = null,
  isDragging = null,
} = {}) {
  if (!canvas || !enabled?.()) return false;
  if (isIgnoredHoverEvent(e, { isDragging, win })) return false;
  if (isBlocked?.() || hasBlockingOverlay(doc, win)) return false;
  const active = doc?.activeElement || null;
  if (active === canvas) return false;
  const inChat = isChatInputElement(active);
  const inBody = !active || active === doc?.body || active === doc?.documentElement;
  if (!inChat && !inBody) return false;
  if (inChat) active.blur?.();
  canvas.focus?.({ preventScroll: true });
  return true;
}

/**
 * #1361: pointer entered a chat input container/pane. When Focus follows mouse is enabled (not
 * touch/dragging, no modal/dialog/overlay open, chat input is visible and enabled, and focus is not
 * in another non-chat editable field), focus `input` (preserving G563 heldAtFocus in bindChatInput).
 */
export function handleChatHoverFocus(e, {
  input,
  doc = input?.ownerDocument || globalThis.document,
  win = doc?.defaultView || globalThis,
  enabled = focusFollowsMouseOn,
  isBlocked = null,
  isDragging = null,
  canFocus = null,
} = {}) {
  if (!input || !enabled?.()) return false;
  if (isIgnoredHoverEvent(e, { isDragging, win })) return false;
  if (isBlocked?.() || hasBlockingOverlay(doc, win)) return false;
  if (canFocus && !canFocus()) return false;
  if (input.disabled || isNodeHidden(input, win)) return false;
  const active = doc?.activeElement || null;
  if (active === input) return false;
  if (active && !isChatInputElement(active) && typeof active.matches === 'function' && active.matches(OTHER_EDITABLE_SELECTOR)) return false;
  input.focus?.({ preventScroll: true });
  return true;
}

/**
 * Mounts the drawer on `dock` (#local-chat-dock) inside `root` (#game-root).
 * `notifier` is js/notify.js's; `mode` 'solo' or 'online'; `canChat()` says whether "/"
 * may take the keyboard now; `streetName()` names the street for the input's hint.
 */
/**
 * PURE (#596): a length token in CSS px: "300px" as is, "18.75rem" times the root font size (16 px by
 * default, more with a larger browser font). The open drawer is --drawer-w: 18.75rem, so it grows with
 * the text in it; the inset it publishes (--inset-r) must grow with it.
 */
export function cssLengthPx(value, remPx = 16) {
  const m = /^\s*(-?[\d.]+)\s*(px|rem)?\s*$/.exec(String(value ?? ''));
  if (!m) return NaN;
  const n = parseFloat(m[1]);
  return m[2] === 'rem' ? n * (Number(remPx) || 16) : n;
}

/** Stage 3 (features/hall-extras-feature.js): a chat's own circle (a group's crest), or null for the initial. */
let chatAvatarHook = null;
export function setChatAvatarHook(fn) {
  chatAvatarHook = typeof fn === 'function' ? fn : null;
}

export function mountSocialDrawer({
  root,
  dock,
  notifier,
  mode = 'solo',
  canChat = () => true,
  // #2014: false while Tab from the game is somebody else's (Decoration Mode's tray).
  tabToChat = () => true,
  streetName = () => '',
  setData = () => {},
  storage = storageOf(),
  width = () => globalThis.innerWidth || 0,
  height = () => globalThis.innerHeight || 0,
  playerMenu = null,
  contextMenu = () => null,
  isDragging = null,
  // I1340: a line called you by name (js/chat-mentions.js) while its chat was not showing: { name, where, text }.
  onCall = null,
} = {}) {
  if (typeof document === 'undefined' || !root || !dock || !notifier) return null;
  const online = mode === 'online';
  const form = dock.querySelector('#local-chat-form');
  const input = dock.querySelector('#local-chat-input');
  const inputLabel = dock.querySelector('label[for="local-chat-input"]');
  const sendBtn = form?.querySelector('button[type="submit"]');
  const history = createHistory();

  /** id -> { id, kind, label, order, lines, unread, header, prefix, placeholder, inputLabel, compose, empty, section, note, initial, live, since } */
  const tabs = new Map();
  let tab = 'activity';
  /** #2014: the last chat you had in front beside Local, for Tab. */
  let otherChat = 'global';
  let choice = readChoice(storage);
  let open = startsOpen(width(), height(), choice);
  const listeners = new Set();
  /** fn() after each redraw, so a second view of a log keeps up (the Classic skin's lower pane). */
  const renderListeners = new Set();
  const rendered = () => {
    for (const fn of renderListeners) {
      try { fn(); } catch (e) { console.warn('social', e); }
    }
  };
  /** How many players are online (the server's presence_count), null until it says. */
  let onlineCount = null;
  /** Ids of buddies' "added you" already seen on the Buddies tab. */
  const seenAdds = new Set();
  let addsUnread = 0;

  // REACTIONS: rk -> the line's reactions ([{ key, by }]); the sender once a feature connects one.
  const reactStore = new Map();
  let reactor = null;
  const reactUI = online
    ? createReactionUI({
      doc: document,
      reactions: (rk) => reactStore.get(rk) || [],
      me: () => Number(reactor?.me?.()) || 0,
      send: (rk, key, on) => Boolean(reactor?.send?.(rk, key, on)),
      enabled: () => Boolean(reactor),
      host: () => root,
    })
    : null;
  // THREADS: tk (the line's rk) -> { n, last, replies, loaded, loading, note, parent, sending, offer }; the sender once a
  // feature connects one. sending: the words of a reply the server has not taken yet; offer: the words of one it refused
  // because its line is not there to reply to (R5), with the "Send in Global instead" button under the refusal.
  const threadStore = new Map();
  let threader = null;
  /** The thread open in place of its conversation: { chat, tk }, or null. */
  let thread = null;
  const threadParts = new WeakMap();
  const threadRows = new Map();
  function storeOf(tk) {
    let st = threadStore.get(tk);
    if (!st) threadStore.set(tk, (st = { n: 0, last: null, replies: [], loaded: false, loading: false, note: '', parent: null, sending: '', offer: '' }));
    return st;
  }
  const threadable = (chatId, line) => Boolean(online && threader && line?.rk && !line.note && !line.sep && !line.reply && tabs.get(chatId)?.threads);
  function paintThread(row) {
    const p = threadParts.get(row);
    if (!p) return;
    const st = threadStore.get(p.tk);
    const text = summaryText(st);
    if (p.drawn === text) return;
    p.drawn = text;
    p.bar.hidden = !text;
    p.bar.textContent = text;
    p.bar.setAttribute('aria-label', text ? `${text}. Open the thread` : THREAD_TEXT.reply);
    row.classList.toggle('has-thread', Boolean(text));
  }
  /** A line's thread controls: the reply button (after the reaction button) and the count under it. */
  function decorateThread(row, line, chatId) {
    if (!threadable(chatId, line)) return;
    const tk = String(line.rk);
    let p = threadParts.get(row);
    if (!p || p.tk !== tk) {
      const reply = el('button', { type: 'button', class: 'thread-reply', 'data-thread-reply': tk, 'aria-label': THREAD_TEXT.replyLabel(line.mine ? '' : line.name), title: THREAD_TEXT.reply });
      reply.innerHTML = ICONS.thread;
      const bar = el('button', { type: 'button', class: 'thread-open', 'data-thread-open': tk });
      bar.hidden = true;
      for (const b of [reply, bar]) {
        b.addEventListener('pointerdown', (e) => {
          if (e.button === 0) e.preventDefault?.();
        });
        b.addEventListener('click', (e) => openThread(chatId, tk, { focus: e.detail === 0 || b === reply }));
      }
      row.append(reply, bar);
      row.classList.add('can-thread');
      p = { tk, reply, bar, drawn: null };
      threadParts.set(row, p);
    }
    // The count is last, under the chips.
    if (p.bar.nextSibling) row.append(p.bar);
    if (!threadRows.has(tk)) threadRows.set(tk, new Set());
    threadRows.get(tk).add(row);
    paintThread(row);
  }
  /** Austin 2026-12-30: the quote button: their words go over yours in the box (js/chat-style.js quoteOf). */
  const quoteRows = new WeakSet();
  function decorateQuote(row, line, chatId) {
    if (!online || !form || quoteRows.has(row) || line.note || line.sep || !line.text || chatId === 'party' || tabs.get(chatId)?.compose === false) return;
    quoteRows.add(row);
    const b = el('button', { type: 'button', class: 'line-quote', 'data-line-quote': '', 'aria-label': QUOTE_TEXT.label(line.mine ? '' : line.name), title: QUOTE_TEXT.button });
    b.innerHTML = ICONS.quote;
    b.addEventListener('pointerdown', (e) => {
      if (e.button === 0) e.preventDefault?.();
    });
    b.addEventListener('click', () => {
      whoAmI();
      for (const link of gameLinkWords(line.text).links) rememberChatLink(link);
      input.value = quoteOf(line.mine ? myName() : line.name, line.text) + String(input.value || '');
      input.focus?.({ preventScroll: true });
      input.setSelectionRange?.(input.value.length, input.value.length);
      input.dispatchEvent?.(new Event('input', { bubbles: true }));
    });
    row.append(b);
    row.classList.add('can-quote');
  }
  /**
   * I888: the Translate button, on another player's line in a chat everybody reads, when the browser can translate and the
   * line is in another language (js/chat-translate.js). Its words stand under the line until the button is pressed again;
   * they are kept by the line, so a redraw shows them still.
   */
  let chatTranslator;
  const translateParts = new WeakMap();
  /** chat|key|words -> { open, busy, ok, text, note, rows }, the newest 200. */
  const translations = new Map();
  function paintTranslation(st) {
    for (const row of st.rows) {
      const p = translateParts.get(row);
      if (!p) continue;
      p.btn.setAttribute('aria-pressed', String(st.open));
      p.btn.title = st.open ? TRANSLATE_TEXT.hide : TRANSLATE_TEXT.button;
      if (!st.open) {
        p.box.remove();
        continue;
      }
      p.box.setAttribute('aria-busy', String(st.busy));
      p.box.replaceChildren(...(st.ok ? [el('span', { class: 'line-translation-words' }, st.text)] : []), el('small', {}, st.note));
      if (p.box.parentElement !== row) row.insertBefore(p.box, toolBars.get(row)?.nextSibling || null);
    }
  }
  /** The words under the line that was pressed are brought into view (the last line's would open below the log). */
  const showTranslation = (st, row) => {
    paintTranslation(st);
    if (st.open) translateParts.get(row)?.box.scrollIntoView?.({ block: 'nearest' });
  };
  async function pressTranslate(st, text, row) {
    // One that did not work is tried again by the next press, not put away.
    st.open = !st.open || st.retry;
    if (!st.open || st.ok || st.busy) return showTranslation(st, row);
    st.retry = false;
    st.busy = true;
    st.note = TRANSLATE_TEXT.busy;
    showTranslation(st, row);
    const got = await chatTranslator.translate(text, (note) => { st.note = note; showTranslation(st, row); });
    Object.assign(st, got, { busy: false });
    showTranslation(st, row);
    setData('socialTranslate', got.ok ? 'ok' : 'no');
    return undefined;
  }
  function decorateTranslate(row, line, chatId) {
    if (!online || translateParts.has(row) || !PUBLIC_CHATS.includes(chatId) || !(line.playerId > 0) || !line.text || line.mine || line.own || line.feat || line.note || line.sep || extras?.isPoll(line.rk)) return;
    if (chatTranslator === undefined) chatTranslator = createChatTranslator();
    if (!chatTranslator) return;
    const yes = chatTranslator.foreign(line.text);
    if (yes?.then) {
      yes.then((ok) => { if (ok && !translateParts.has(row)) { decorateTranslate(row, line, chatId); gatherTools(row, line); } });
      return;
    }
    if (!yes) return;
    const key = `${chatId}|${line.rk || line.at}|${line.text}`;
    let st = translations.get(key);
    if (!st) {
      translations.set(key, (st = { open: false, busy: false, ok: false, text: '', note: '', rows: new Set() }));
      if (translations.size > 200) translations.delete(translations.keys().next().value);
    }
    for (const old of st.rows) if (old.isConnected === false) st.rows.delete(old);
    const btn = el('button', { type: 'button', class: 'line-quote line-translate', 'data-line-translate': '', 'aria-pressed': 'false', 'aria-label': TRANSLATE_TEXT.label(line.name), title: TRANSLATE_TEXT.button });
    btn.innerHTML = ICONS.translate;
    btn.addEventListener('pointerdown', (e) => {
      if (e.button === 0) e.preventDefault?.();
    });
    btn.addEventListener('click', () => pressTranslate(st, line.text, row));
    translateParts.set(row, { btn, box: el('span', { class: 'line-translation', 'data-line-translation': '', role: 'status' }) });
    st.rows.add(row);
    row.append(btn);
  }
  /** I1345: the pin button, for who looks after the chat; pressed for a line that is pinned. */
  const pinParts = new WeakMap();
  function decoratePin(row, line, chatId) {
    const lid = Number(/^l:(\d+)$/.exec(String(line.rk || ''))?.[1]) || 0;
    let b = pinParts.get(row);
    if (!lid || !extras?.can(chatId).pin) {
      b?.remove();
      pinParts.delete(row);
      return;
    }
    if (!b) {
      b = el('button', { type: 'button', class: 'line-quote line-pin', 'data-line-pin': String(lid) });
      b.innerHTML = ICONS.pin;
      b.addEventListener('pointerdown', (e) => {
        if (e.button === 0) e.preventDefault?.();
      });
      b.addEventListener('click', () => extras.setPin(chatId, lid, !extras.isPinned(chatId, lid)));
      row.append(b);
      row.classList.add('can-quote');
      pinParts.set(row, b);
    }
    const on = extras.isPinned(chatId, lid);
    const label = on ? EXTRAS_TEXT.unpin : EXTRAS_TEXT.pin;
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', label);
    b.title = label;
  }
  function drawPins(t, th) {
    extras?.show(t.id);
    const is = extras && !th ? `${t.id}|${extras.rev(t.id)}` : '';
    if (pinsFor !== is) {
      pinsFor = is;
      const node = is ? extras.pinsNode(t.id) : null;
      pinsBox.replaceChildren(...(node ? [node] : []));
      pinsBox.hidden = !node;
    }
    pollBtn.hidden = !(extras && !th && extras.can(t.id).poll);
    if (pollFor && (pollFor !== t.id || pollBtn.hidden)) shutPoll();
    pollBtn.setAttribute('aria-expanded', String(Boolean(pollFor)));
  }
  function shutPoll() {
    pollFor = '';
    pollBox.replaceChildren();
    pollBox.hidden = true;
    if (form) form.hidden = false;
  }
  function togglePoll() {
    if (pollFor) {
      shutPoll();
      render();
      return;
    }
    const id = tab;
    const f = extras?.pollForm(id, (sent) => {
      shutPoll();
      render();
      if (!sent) pollBtn.focus?.();
    });
    if (!f || !form) return;
    pollFor = id;
    pollBox.replaceChildren(f.node);
    pollBox.hidden = false;
    form.hidden = true;
    render();
    f.focus();
  }

  function updateThread(tk) {
    const set = threadRows.get(tk);
    if (!set) return 0;
    let n = 0;
    for (const row of [...set]) {
      if (row.isConnected === false) {
        set.delete(row);
        continue;
      }
      paintThread(row);
      // Somebody has replied: a line of yours is not yours to delete any more.
      const d = deleteParts.get(row);
      if (d) decorateDelete(row, d.line, d.chatId);
      n += 1;
    }
    if (!set.size) threadRows.delete(tk);
    return n;
  }
  // EDITING: live chat & IM editability (author edits own lines; readers inspect revision history).
  const editors = new Map();
  const editParts = new WeakMap();
  const revParts = new WeakMap();
  const editorFor = (chatId, line) => {
    let fallback = null;
    for (const ed of editors.values()) {
      if (typeof ed.owns === 'function') {
        if (ed.owns(chatId, line)) return ed;
      } else if (!fallback) fallback = ed;
    }
    return fallback;
  };
  const editable = (chatId, line) => {
    const ed = online && chatId && line?.rk && !line.note && !line.sep ? editorFor(chatId, line) : null;
    return Boolean(ed && ed.can?.(chatId, line) && !extras?.isPoll(line.rk)); // a poll stays as it was asked
  };
  function decorateEdit(row, line, chatId) {
    // 1. "(edited)" revision history trigger: available to ALL viewers on any edited line.
    const revBtn = row.querySelector?.('[data-line-revisions]');
    const revEd = online ? editorFor(chatId, line) : null;
    if (revBtn && revEd?.revisions) {
      let rp = revParts.get(row);
      if (!rp || rp.btn !== revBtn) {
        revBtn.addEventListener('pointerdown', (e) => {
          if (e.button === 0) e.preventDefault?.();
        });
        revBtn.addEventListener('click', () => {
          const cur = revParts.get(row);
          if (cur) toggleRevisions(row, cur.btn, cur.chatId, cur.line);
        });
        rp = { btn: revBtn };
        revParts.set(row, rp);
      }
      rp.chatId = chatId;
      rp.line = line;
    }
    // 2. Edit pencil button: only on the author's own editable lines.
    let p = editParts.get(row);
    if (!editable(chatId, line)) {
      if (p) {
        p.btn.remove();
        editParts.delete(row);
        row.classList.toggle('can-edit', false);
      }
      return;
    }
    if (!p || p.rk !== String(line.rk)) {
      p?.btn.remove();
      const btn = el('button', { type: 'button', class: 'line-edit', 'data-line-edit': String(line.rk), 'aria-label': EDIT_TEXT.buttonLabel, title: EDIT_TEXT.button });
      btn.innerHTML = ICONS.edit;
      btn.addEventListener('pointerdown', (e) => {
        if (e.button === 0) e.preventDefault?.();
      });
      btn.addEventListener('click', () => openEdit(row));
      p = { rk: String(line.rk), btn };
      editParts.set(row, p);
      row.classList.add('can-edit');
    }
    p.chatId = chatId;
    p.line = line;
    if (!p.btn.parentElement) row.append(p.btn);
  }
  function openEdit(row) {
    const p = editParts.get(row);
    const ed = p ? editorFor(p.chatId, p.line) : null;
    if (!p || !ed?.save) return false;
    if (row.querySelector?.('[data-line-edit-form]')) return true;
    const { chatId, line } = p;
    const formEl = el('form', { class: 'line-edit-form', 'data-line-edit-form': String(line.rk) });
    // The words in a box that grows as the chat's own does (I899): Enter saves, Shift+Enter is a new line.
    const field = el('textarea', { class: 'line-edit-input', rows: '1', maxlength: '1000', 'aria-label': EDIT_TEXT.inputLabel });
    // W526: a link to a place or an item reads "[label]" here, and goes back as its link.
    const linked = gameLinkWords(line.text);
    field.value = linked.text;
    const acts = el('div', { class: 'line-edit-acts' });
    const saveBtn = el('button', { type: 'submit', class: 'social-chip line-edit-save' }, EDIT_TEXT.save);
    const cancelBtn = el('button', { type: 'button', class: 'social-chip line-edit-cancel' }, EDIT_TEXT.cancel);
    const errEl = el('span', { class: 'line-edit-err', role: 'alert', hidden: true });
    const close = () => {
      formEl.remove();
      row.classList.toggle('is-editing', false);
    };
    cancelBtn.addEventListener('click', close);
    field.addEventListener('keydown', (e) => {
      e.stopPropagation?.();
      if (e.key === 'Escape') {
        e.preventDefault?.();
        close();
      }
    });
    field.addEventListener('keyup', (e) => e.stopPropagation?.());
    formEl.addEventListener('submit', async (e) => {
      e.preventDefault?.();
      const next = cleanEditText(expandChatLinks(field.value, linked.links).text);
      if (!next) {
        errEl.textContent = EDIT_TEXT.blank;
        errEl.hidden = false;
        return;
      }
      if (next === cleanEditText(line.text)) {
        close();
        return;
      }
      errEl.hidden = true;
      saveBtn.disabled = true;
      field.disabled = true;
      let res;
      try {
        res = await ed.save(chatId, line, next);
      } catch (err) {
        res = { ok: false, message: err?.message || EDIT_TEXT.failed };
      }
      if (formEl.isConnected === false) return;
      if (!res?.ok) {
        saveBtn.disabled = false;
        field.disabled = false;
        errEl.textContent = res?.message || EDIT_TEXT.failed;
        errEl.hidden = false;
        return;
      }
      close();
    });
    acts.append(saveBtn, cancelBtn, errEl);
    formEl.append(field, acts);
    row.classList.add('is-editing');
    row.append(formEl);
    bindChatPicker(field, { form: formEl, names: callable });
    bindChatInput(field, { form: formEl });
    newLineButton(field, { before: saveBtn });
    field.focus?.();
    field.setSelectionRange?.(field.value.length, field.value.length);
    return true;
  }
  async function toggleRevisions(row, btn, chatId, line) {
    const ed = editorFor(chatId, line);
    if (!row || !ed?.revisions) return false;
    const existing = row.querySelector?.('[data-line-revisions-box]');
    if (existing) {
      existing.remove();
      btn?.setAttribute('aria-expanded', 'false');
      return false;
    }
    const box = el('div', { class: 'line-revisions', 'data-line-revisions-box': String(line.rk) });
    const head = el('div', { class: 'line-revisions-head' });
    head.append(el('strong', {}, EDIT_TEXT.revisionsTitle));
    const closeBtn = el('button', { type: 'button', class: 'line-revisions-close', 'aria-label': EDIT_TEXT.closeRevisions }, '×');
    closeBtn.addEventListener('click', () => {
      box.remove();
      btn?.setAttribute('aria-expanded', 'false');
    });
    head.append(closeBtn);
    const listEl = el('ol', { class: 'line-revisions-list' });
    listEl.append(el('li', { class: 'line-revisions-note' }, EDIT_TEXT.loading));
    box.append(head, listEl);
    row.append(box);
    btn?.setAttribute('aria-expanded', 'true');
    const paint = (revs, currentText, currentAt) => {
      listEl.replaceChildren();
      if (!revs.length) {
        listEl.append(el('li', { class: 'line-revisions-note' }, EDIT_TEXT.empty));
        return;
      }
      revs.forEach((rev, i) => {
        const item = el('li', { class: 'line-rev-item' });
        const when = formatRevisionTime(rev.at);
        item.append(
          el('div', { class: 'line-rev-meta' }, `${i === 0 ? EDIT_TEXT.original : EDIT_TEXT.editStep(i)}${when ? ` · ${when}` : ''}`),
          el('div', { class: 'line-rev-text' }, plainGameLinks(rev.text || '')),
        );
        listEl.append(item);
      });
      const curItem = el('li', { class: 'line-rev-item is-current' });
      const curWhen = formatRevisionTime(currentAt);
      curItem.append(
        el('div', { class: 'line-rev-meta' }, `${EDIT_TEXT.current}${curWhen ? ` · ${curWhen}` : ''}`),
        el('div', { class: 'line-rev-text' }, plainGameLinks(currentText || '')),
      );
      listEl.append(curItem);
    };
    let res = null;
    let failedMsg = '';
    try {
      res = await ed.revisions(chatId, line);
    } catch (err) {
      failedMsg = err?.message || EDIT_TEXT.failed;
    }
    if (box.isConnected === false) return true;
    if (Array.isArray(res?.revisions) && res.revisions.length > 0) {
      paint(res.revisions, res.current?.text ?? line.text, res.current?.at ?? line.edited);
    } else if (Array.isArray(line?.revisions) && line.revisions.length > 0) {
      paint(line.revisions, line.text, line.edited);
    } else if (failedMsg) {
      listEl.replaceChildren(el('li', { class: 'line-revisions-note' }, failedMsg));
    } else {
      paint([], line.text, line.edited);
    }
    return true;
  }

  // MODERATION: the moderator once a feature connects one; row -> its Delete line button.
  let moderator = null;
  const deleteParts = new WeakMap();
  /** The rows whose button goes by itself (moderator.until: a player's own line, ten minutes), and the timer for the next. */
  const deleteEnds = new Map();
  let deleteTimer = null;
  let deleteNext = Infinity;
  /** Looks again at `at`, unless it already will sooner. */
  function deletesDue(at) {
    if (at >= deleteNext) return;
    clearTimeout(deleteTimer);
    deleteNext = at;
    deleteTimer = setTimeout(endDeletes, Math.max(250, at - Date.now()));
    deleteTimer?.unref?.();
  }
  function endDeletes() {
    deleteNext = Infinity;
    const now = Date.now();
    for (const [row, until] of [...deleteEnds]) {
      const p = deleteParts.get(row);
      if (!p || row.isConnected === false) deleteEnds.delete(row); // drawn again, it is looked at again
      else if (until <= now) {
        deleteEnds.delete(row);
        decorateDelete(row, p.line, p.chatId);
      }
    }
    if (deleteEnds.size) deletesDue(Math.min(...deleteEnds.values()));
  }
  const deletable = (chatId, line) => Boolean(online && moderator && chatId && line?.rk && !line.note && !line.sep && moderator.can?.(chatId, line));
  /** A line's Delete line button (after its reply button), or none when the moderator says no. */
  function decorateDelete(row, line, chatId) {
    let p = deleteParts.get(row);
    if (!deletable(chatId, line)) {
      if (p) {
        p.btn.remove();
        deleteParts.delete(row);
        deleteEnds.delete(row);
        row.classList.toggle('can-delete', false);
      }
      return;
    }
    if (!p || p.rk !== String(line.rk)) {
      p?.btn.remove();
      const says = moderator.words?.(chatId, line) || null;
      const btn = el('button', { type: 'button', class: 'line-delete', 'data-line-delete': String(line.rk), 'aria-haspopup': 'menu', 'aria-label': says ? says.hideLabel(line.name) : DELETE_TEXT.buttonLabel(line.mine ? '' : line.name), title: says ? says.hide : DELETE_TEXT.button });
      btn.innerHTML = says ? ICONS.hide : ICONS.trash;
      // As the reply button: a click never takes the keyboard from the world.
      btn.addEventListener('pointerdown', (e) => {
        if (e.button === 0) e.preventDefault?.();
      });
      btn.addEventListener('click', (e) => {
        const keys = e.detail === 0;
        confirmDelete(row, btn, { keys, at: keys ? null : { x: e.clientX, y: e.clientY } });
      });
      p = { rk: String(line.rk), btn };
      deleteParts.set(row, p);
      row.classList.add('can-delete');
    }
    p.chatId = chatId;
    p.line = line;
    const until = Number(moderator.until?.(chatId, line)) || 0;
    if (until > 0) {
      deleteEnds.set(row, until);
      deletesDue(until);
    } else deleteEnds.delete(row);
    if (!p.btn.parentElement) row.append(p.btn);
  }
  /** Delete line's confirm step: the game's menu by the button, Cancel focused; Delete for everyone asks the moderator. */
  function confirmDelete(row, btn, { keys = false, at = null } = {}) {
    const p = deleteParts.get(row);
    const m = contextMenu?.();
    if (!p || !m || !moderator) return false;
    const { chatId, line } = p;
    const says = moderator.words?.(chatId, line) || null; // I922: a chat helper hides, in their own words
    const owner = `delete:${chatId}#${p.rk}`;
    const opened = m.open({
      title: says ? says.hideTitle : DELETE_TEXT.title,
      rows: says ? [{ id: 'confirm', label: says.hideConfirm, tip: says.hideConfirmTip }, deleteConfirmRows()[1]] : deleteConfirmRows({ own: Boolean(line.mine) }),
      at,
      anchor: btn,
      keys,
      opener: btn,
      findOpener: () => (btn.isConnected ? btn : null),
      owner,
      focusIndex: DELETE_CONFIRM_FOCUS,
      onPick: (id) => {
        if (id !== 'confirm' || !moderator) return;
        setData('socialDelete', owner);
        Promise.resolve(moderator.remove?.(chatId, line)).catch((e) => console.warn('social', e));
      },
    });
    if (opened) drawerMenu = owner;
    return opened;
  }
  /**
   * A drawn row of a line: its reaction button and chips (once), as they are now; in a conversation with
   * threads, its thread controls; where the moderator says so, its Delete line button (`modChat`: the
   * conversation it is in, also for a thread's line and replies, which take no thread controls).
   */
  const decorateRow = (node, line, chatId = '', modChat = chatId) => {
    if (reactUI && line?.rk && !line.note && !line.sep) reactUI.decorate(node, line);
    if (chatId) decorateThread(node, line, chatId);
    if (modChat) decorateQuote(node, line, modChat);
    if (chatId && (extras || pinParts.has(node))) decoratePin(node, line, chatId);
    if (modChat || editParts.has(node) || revParts.has(node)) decorateEdit(node, line, modChat);
    if (modChat || deleteParts.has(node)) decorateDelete(node, line, modChat);
    if (modChat) decorateTranslate(node, line, modChat);
    gatherTools(node, line);
    for (const st of translations.values()) if (st.open && st.rows.has(node)) paintTranslation(st);
    return node;
  };
  /**
   * W391 (Austin 2026-12-30: "it does eat up chat space"): a line's buttons are one small bar floating over its top
   * right corner (style.css .line-tools), so they take no room among the words. A mouse or the keyboard on the line
   * shows it; on a touch screen a tap on the line does (toolsRow), and a tap elsewhere puts it away.
   */
  const TOOL_ORDER = ['data-react-add', 'data-thread-reply', 'data-line-quote', 'data-line-translate', 'data-line-edit', 'data-line-pin', 'data-line-delete'];
  const toolBars = new WeakMap();
  /** W590: no tooltip on a touch screen, so the line's time stands before its buttons there ('' elsewhere). */
  const touchTimes = new WeakMap();
  function touchTime(row, line) {
    if (!(line?.at > 0) || line.note || line.sep || line.late === SAYS_LATE || !globalThis.matchMedia?.('(hover: none)')?.matches) return null;
    let t = touchTimes.get(row);
    if (!t) touchTimes.set(row, (t = el('time', { class: 'line-when', 'data-line-when': '' }, clockLabel(line.at))));
    return t;
  }
  let toolsRow = null;
  function showTools(row) {
    if (toolsRow === row) return;
    toolsRow?.classList.toggle('shows-tools', false);
    toolsRow = row;
    row?.classList.toggle('shows-tools', true);
  }
  function gatherTools(row, line = null) {
    const want = [touchTime(row, line), ...TOOL_ORDER.map((a) => row.querySelector?.(`[${a}]`))].filter(Boolean);
    let bar = toolBars.get(row);
    if (!want.length) return;
    const before = row.querySelector?.('[data-line-translation], [data-snap-cards], [data-chat-poll], [data-poll], [data-react-strip], [data-thread-open]') || null;
    const ref = before?.parentElement === row ? before : null;
    if (!bar) {
      bar = el('span', { class: 'line-tools', 'data-line-tools': '' });
      row.insertBefore(bar, ref);
      row.classList.add('has-tools');
      row.addEventListener('click', (e) => {
        if (!globalThis.matchMedia?.('(hover: none)')?.matches || e.target?.closest?.('a, button, input, textarea, form, summary')) return;
        showTools(toolsRow === row ? null : row);
      });
      toolBars.set(row, bar);
    } else if (ref && bar.nextSibling !== ref) {
      const kids = [...row.childNodes];
      if (kids.indexOf(bar) > kids.indexOf(ref)) row.insertBefore(bar, ref);
    }
    const now = [...bar.children];
    if (now.length !== want.length || now.some((n, i) => n !== want[i])) bar.replaceChildren(...want);
  }
  document.addEventListener?.('pointerdown', (e) => {
    if (toolsRow && !toolsRow.contains?.(e.target) && !e.target?.closest?.('.react-picker, [role="menu"]')) showTools(null);
  }, true);

  function addTab(id, opts) {
    const was = tabs.get(id);
    const t = {
      id,
      kind: opts.kind || was?.kind || 'chat',
      label: opts.label ?? was?.label ?? id,
      order: opts.order ?? was?.order ?? ORDER.channel,
      lines: was?.lines || [],
      unread: was?.unread || 0,
      header: opts.header === undefined ? was?.header || null : opts.header,
      /** A button over its oldest line that brings in the ones before; scrolling up to it presses it. */
      top: opts.top === undefined ? was?.top || null : opts.top,
      /** Every line is kept: you are reading back (setLines all), until a new line finds you at the end again. */
      all: was?.all || false,
      prefix: opts.prefix ?? was?.prefix ?? '',
      placeholder: opts.placeholder ?? was?.placeholder ?? '',
      inputLabel: opts.inputLabel ?? was?.inputLabel ?? opts.label ?? was?.label ?? id,
      compose: opts.compose ?? was?.compose ?? true,
      empty: opts.empty ?? was?.empty ?? '',
      icon: opts.icon || was?.icon || 'local',
      /** In the Chats list: its section, the small note by its name, the letter in its circle. */
      section: sectionOf(id, opts.section ?? was?.section),
      note: opts.note ?? was?.note ?? '',
      initial: opts.initial ?? was?.initial ?? '',
      /** A feature has handed it over (Global is in the row before groups-feature joins it). */
      live: opts.live ?? was?.live ?? true,
      since: was?.since || Date.now(),
      /** THREADS: its lines take replies in threads. */
      threads: opts.threads ?? was?.threads ?? false,
      /** Muted (Austin 2026-12-02): it keeps its lines and count, without counting toward the tabs or the rail. */
      muted: opts.muted ?? was?.muted ?? false,
    };
    tabs.set(id, t);
    return t;
  }

  addTab('activity', {
    kind: 'activity',
    label: 'Activity',
    order: ORDER.activity,
    icon: 'activity',
    compose: !online,
    inputLabel: 'Local chat',
    empty: 'Pet, gather, make, or explore to begin your afternoon.',
  });
  if (online) {
    addTab('local', { label: 'Local', order: ORDER.local, icon: 'local', inputLabel: 'Local chat', empty: 'Nobody has said anything on this street yet.' });
    // Global Chat is always a tab: groups-feature joins it when it is picked (onTab).
    addTab('global', { label: 'Global Chat', order: ORDER.global, icon: 'channel', live: false, placeholder: 'Say something to everyone in Global Chat', inputLabel: 'Global Chat', empty: GLOBAL_WAIT });
    addTab('buddies', { kind: 'buddies', label: 'Buddies', order: ORDER.buddies, icon: 'buddies', compose: false });
    tab = 'local';
  }

  // —— DOM ——
  dock.classList.add('social-drawer');
  dock.dataset.socialMode = online ? 'online' : 'solo';
  dock.setAttribute('aria-label', online ? 'Social' : 'Activity');
  const rail = el('div', { class: 'social-rail', 'data-social-rail': '' });
  const panel = el('div', { id: 'social-body', class: 'social-body', 'data-social-panel': '' });
  const head = el('div', { class: 'sd-head' });
  const title = el('h2', { id: 'social-title', class: 'social-title' }, online ? 'Social' : 'Activity');
  const collapseBtn = el('button', { type: 'button', class: 'social-x', 'data-social-collapse': '', 'aria-controls': 'social-body', 'aria-expanded': 'true' });
  collapseBtn.innerHTML = ICONS.collapse;
  // #223: the Activity search's magnifying glass (shown on Activity only) and its box, over the log.
  const findBtn = el('button', { type: 'button', class: 'social-x social-find-btn', 'data-social-find': '', 'aria-controls': 'social-find', 'aria-expanded': 'false', 'aria-label': FIND_TEXT.open, title: FIND_TEXT.open });
  findBtn.innerHTML = ICONS.find;
  // I1345: a question to the chat that shows (js/chat-extras.js), where you may ask one.
  const pollBtn = el('button', { type: 'button', class: 'social-x social-find-btn', 'data-social-poll': '', 'aria-expanded': 'false', 'aria-label': `${EXTRAS_TEXT.poll}. ${EXTRAS_TEXT.pollTip}`, title: `${EXTRAS_TEXT.poll}. ${EXTRAS_TEXT.pollTip}`, hidden: true });
  pollBtn.innerHTML = ICONS.poll;
  const findBar = el('div', { id: 'social-find', class: 'social-find', role: 'search', 'data-social-find-bar': '' });
  const findInput = el('input', { id: 'social-find-input', class: 'social-find-input', type: 'search', autocomplete: 'off', spellcheck: 'false', placeholder: FIND_TEXT.placeholder, 'aria-label': FIND_TEXT.label, 'data-social-find-input': '' });
  findBar.innerHTML = ICONS.find;
  findBar.append(findInput);
  pollBtn.addEventListener('click', togglePoll);
  head.append(title, pollBtn, findBtn, collapseBtn);
  const status = el('div', { class: 'social-status', 'data-social-status': '' });
  const presence = el('button', { type: 'button', class: 'social-presence', 'data-social-presence': '' });
  /** The realtime feature's state pill and its Play here button live here. */
  const statusSlot = el('div', { class: 'social-status-slot', 'data-social-status-slot': '' });
  // #1761 (I751): "Appearing offline" while you do, on every tab; a press opens Buddies, where the switch is.
  const offBadge = el('button', { type: 'button', class: 'social-offline-badge', 'data-social-offline-badge': '', title: APPEAR_OFFLINE_TEXT.badgeTip, hidden: true }, APPEAR_OFFLINE_TEXT.badge);
  let appear = null;
  let offRow = null;
  status.append(presence, offBadge, statusSlot);
  const tablist = el('div', { class: 'sd-tabs', role: 'tablist', 'aria-label': 'Chats', 'data-social-tabs': '' });
  const view = el('div', { id: 'sd-view', class: 'sd-view', role: 'tabpanel', 'data-social-view': '' });
  // A conversation opened from Chats: "‹ Chats", its circle and its name over its lines.
  const convHead = el('div', { class: 'social-conv-head', 'data-social-conv-head': '' });
  const backBtn = el('button', { type: 'button', class: 'social-back', 'data-social-back': '', 'aria-label': 'Back to Chats', title: 'Back to Chats (Esc)' });
  backBtn.innerHTML = ICONS.back;
  backBtn.append(el('span', { class: 'social-back-label' }, 'Chats'));
  const convWho = el('span', { class: 'social-conv-who', 'data-social-conv-who': '' });
  convHead.append(backBtn, convWho);
  convHead.hidden = true;
  const viewHead = el('div', { class: 'social-view-head', 'data-social-view-head': '' });
  // THREADS: the head over a thread open in place: "‹ Back" to its conversation, and "Thread".
  const threadHead = el('div', { class: 'social-thread-head', 'data-social-thread-head': '' });
  const threadBack = el('button', { type: 'button', class: 'social-back social-thread-back', 'data-social-thread-back': '', title: `${THREAD_TEXT.back} (Esc)` });
  threadBack.innerHTML = ICONS.back;
  threadBack.append(el('span', { class: 'social-back-label' }, THREAD_TEXT.back));
  threadHead.append(threadBack, el('span', { class: 'social-thread-title' }, THREAD_TEXT.head));
  // #415 WHO'S HERE: Local's head online: the button, then the feature's emotes, and the list under them.
  let whoOpen = false;
  let whoNames = '';
  const whoBtn = el('button', { type: 'button', class: 'social-who-btn', 'data-social-who': '', 'aria-expanded': 'false', 'aria-controls': 'social-who-list', title: WHOS_HERE_TEXT.tip }, WHOS_HERE_TEXT.button);
  const whoList = el('div', { id: 'social-who-list', class: 'social-who-list', role: 'region', 'aria-label': WHOS_HERE_TEXT.tip, 'data-social-who-list': '', hidden: true });
  const localBar = el('div', { class: 'social-local-bar' });
  localBar.append(whoBtn);
  const localHead = el('div', { class: 'social-local-head', 'data-social-local-head': '' });
  localHead.append(localBar, whoList);
  const log = el('div', { class: 'social-log', role: 'log', tabindex: '0', 'data-social-log': '' });
  // #646 / #1431: Buddies and Chats are lists read from the top, not logs read from their end; the end-keeping
  // above must leave them alone (hiding the chat box makes the log taller, which fired it and jumped the list
  // to the bottom just after it opened at the top).
  const listShown = () => {
    const k = current()?.kind;
    return k === 'buddies' || k === 'chats';
  };
  const logEnd = followEnd(log, { skip: listShown, onBack: () => askEarlier() });
  const pinsBox = el('div', { class: 'social-pins', hidden: true });
  view.append(convHead, viewHead, pinsBox, log);
  // Who is writing in the small chat that shows (js/chat-typing.js). Seen, not read out: it changes all the time.
  const typingLine = el('p', { class: 'social-typing', 'data-social-typing': '', hidden: true });
  let typing = null;
  /** I1345: the pins and polls (features/chat-extras-feature.js), the chat and state the pins drawn are of, and the chat the poll form is for. */
  let extras = null;
  let pinsFor = '';
  let pollFor = '';
  const compose = el('div', { class: 'social-compose', 'data-social-compose': '' });
  const pollBox = el('div', { class: 'social-poll-box', hidden: true });
  if (form) compose.append(pollBox, typingLine, form);
  // I1343: one of your Snaps into your line (js/chat-snap-pick.js), where a chat draws its card.
  let snapAsk = null;
  const snapBtn = el('button', { type: 'button', class: 'social-send social-snap', 'data-social-snap': '', 'aria-label': SNAP_PICK_TEXT.button, title: SNAP_PICK_TEXT.button, 'aria-haspopup': 'dialog', hidden: true });
  snapBtn.innerHTML = SNAP_PICK_ICON;
  snapBtn.addEventListener('click', () => { if (snapAsk && input) openSnapPick({ ...snapAsk, pick: (link) => putInBox(input, link), after: () => backToBox(input) }); });
  if (sendBtn) form.insertBefore?.(snapBtn, sendBtn);
  if (sendBtn) {
    sendBtn.innerHTML = ICONS.send;
    sendBtn.setAttribute('aria-label', 'Send');
    sendBtn.title = 'Send';
    sendBtn.classList.add('social-send');
  }
  panel.append(head, status, tablist, view, compose);
  dock.prepend(rail, panel);
  if (!online) status.hidden = true;
  // #1361: optional Focus follows mouse (default OFF) focuses the visible chat input when the pointer enters the chat pane.
  watchMouse(globalThis);
  const onChatPaneHover = (e) => handleChatHoverFocus(e, {
    input,
    doc: document,
    win: globalThis,
    isDragging,
    canFocus: () => canChat() && !compose.hidden && (open || Boolean(dock.closest?.('[data-ui="classic"]'))),
  });
  panel.addEventListener('pointerenter', onChatPaneHover);
  compose.addEventListener('pointerenter', onChatPaneHover);

  // —— State ——
  /** #223: the Activity search: open or not, and what it holds. */
  let findOpen = false;
  /** I1342: the tab the open search is for, what asks the site ({ search({ c, q }), url({ c, q }) }), and what it answered. */
  let findFor = '';
  let chatSearch = null;
  let chatFound = null;
  // `tab` is what the view shows: a fixed tab, CHATS_TAB (the list) or a conversation (in Chats).
  const CHATS_VIEW = Object.freeze({ id: CHATS_TAB, kind: 'chats', label: 'Chats', compose: false, header: null, lines: [] });
  function current() {
    if (tab === CHATS_TAB) return CHATS_VIEW;
    return tabs.get(tab) || tabs.get('activity');
  }

  const isFixed = (id) => FIXED_TABS.includes(id) && tabs.has(id);
  /** A conversation in the Chats list (not a tab of its own). */
  const isConversation = (id) => tabs.has(id) && !FIXED_TABS.includes(id);

  /** The tab selected in the row: Chats while a conversation is open. */
  function rowTab() {
    if (tab === CHATS_TAB || isFixed(tab)) return tab;
    return isConversation(tab) ? CHATS_TAB : 'activity';
  }

  /** The conversation open in Chats, or ''. */
  function openChat() {
    return isConversation(tab) ? tab : '';
  }

  function visible(id) {
    return open && (tab === id || beside.id === id) && !document.hidden;
  }

  /** LARGE: the second chat open beside this one ('' for none) and its own box. */
  let beside = { id: '', box: null };

  /**
   * Your own line always brings its log to the end (report #171): a line long enough to wrap the
   * input made the log shorter, so it no longer counted as at its end and stayed where it was.
   * `ownSaid` lets a second view of a log (the Classic skin's lower pane) do the same.
   */
  let ownSaid = { n: 0, id: '' };
  function saidOwn(id) {
    ownSaid = { n: ownSaid.n + 1, id };
    if (open && tab === id) log.dataset.jump = '1';
  }

  function sorted() {
    return [...tabs.values()].sort((a, b) => a.order - b.order || String(a.label).localeCompare(String(b.label)));
  }

  /** The tab row's ids (js: FIXED_TABS then Chats). */
  function row() {
    return tabRow(sorted().map((t) => t.id), { online });
  }

  function conversations() {
    return sorted().filter((t) => !FIXED_TABS.includes(t.id));
  }

  /** The Chats list, sectioned and in order. */
  function listed() {
    return chatSections(conversations().map((t) => ({ id: t.id, label: t.label, section: t.section, unread: t.muted ? 0 : t.unread, lastAt: t.lines.at(-1)?.at || t.since, t })));
  }

  function unreadOf(t) {
    if (t.kind === 'activity') return notifier.unread;
    if (t.kind === 'buddies') return addsUnread;
    if (t.kind === 'chats') return conversations().reduce((n, c) => n + (c.muted ? 0 : c.unread), 0);
    return t.muted ? 0 : t.unread;
  }

  function markSeen() {
    const t = current();
    if (!open || document.hidden) return;
    const other = beside.id && beside.id !== tab ? tabs.get(beside.id) : null;
    if (other?.unread > 0) {
      other.unread = 0;
      seenHook?.(other.id);
    }
    if (t.kind === 'activity') notifier.markRead();
    else if (t.kind === 'buddies') {
      for (const id of buddyData()?.newAdds || []) seenAdds.add(id);
      addsUnread = 0;
    } else if (t.kind === 'chat') {
      // I1341: coming to a chat with new lines, a line in the log says where they start.
      if (t.unread > 0) t.newFrom = firstNew(t, t.unread);
      t.unread = 0;
      seenHook?.(t.id);
    }
  }

  /** I1341: told each time a chat's lines are on screen (groups-feature: how far you have read). */
  let seenHook = null;

  /** The first of a chat's last `n` lines by others, as { rk, at } (null with none held); its first line when it holds fewer. */
  function firstNew(t, n) {
    let first = null;
    for (let i = t.lines.length - 1, left = n; i >= 0 && left > 0; i -= 1) {
      const l = t.lines[i];
      if (l.note || l.mine) continue;
      first = l;
      left -= 1;
    }
    return first && { rk: first.rk || '', at: first.at, playerId: first.playerId };
  }

  const isFirstNew = (l, f) => Boolean(f) && !l.note && (f.rk ? l.rk === f.rk : l.at === f.at && l.playerId === f.playerId);

  const newLine = el('div', { class: 'social-new', 'data-social-new': '', role: 'separator', 'aria-label': PLACE_TEXT.line }, PLACE_TEXT.line);

  // —— Rendering ——
  function iconButton(attrs, icon, n, quiet = 0) {
    const b = el('button', { type: 'button', class: 'social-rail-btn', ...attrs });
    b.innerHTML = ICONS[icon] || ICONS.local;
    if (n) b.append(el('span', { class: 'sd-badge', 'aria-hidden': 'true' }, badgeText(n)));
    else if (quiet) b.append(el('span', { class: 'sd-badge is-quiet', 'aria-hidden': 'true' }, badgeText(quiet)));
    return b;
  }

  /**
   * #1656 (Amythien): a muted tab (Global's Mute, groups-feature) counted nothing and looked like any other, so a
   * mute pressed by chance read as "Global stopped telling me". It keeps its count, quiet (grey, as a muted chat's in
   * the Chats list), and says it is muted. 0 for a tab that is not muted.
   */
  function quietOf(t) {
    return t && t.kind !== 'chats' && t.muted ? Math.max(0, Number(t.unread) || 0) : 0;
  }

  function renderRail() {
    const items = [];
    const expand = iconButton({
      'data-social-expand': '',
      'aria-controls': 'social-body',
      'aria-expanded': 'false',
      'aria-label': online ? 'Open the social drawer' : 'Open the activity log',
      'aria-keyshortcuts': '/',
      title: online ? 'Open social (/)' : 'Open activity (/)',
    }, 'expand', 0);
    // Ticket 37: a click never takes the keyboard; from the keyboard (detail 0) the keys follow.
    expand.addEventListener('click', (e) => setOpen(true, { chosen: true, focus: e.detail === 0 ? 'tab' : null }));
    items.push(expand, el('span', { class: 'social-sep', 'aria-hidden': 'true' }));
    // The same tabs as the row; Chats is one button with the total of its conversations, and it
    // opens the list (the conversation with news is at the top of its section there).
    for (const id of row()) {
      const t = id === CHATS_TAB ? CHATS_VIEW : tabs.get(id);
      const n = unreadOf(t);
      const quiet = quietOf(t);
      const label = t.label;
      const muted = t.kind !== 'chats' && t.muted;
      const b = iconButton({
        'data-social-rail-tab': id,
        'aria-label': [label, muted ? 'muted' : '', n ? `${n} new` : quiet ? `${quiet} new` : ''].filter(Boolean).join(', '),
        title: muted ? `${label} (muted)` : label,
        ...(muted ? { 'data-muted': '' } : {}),
      }, id === CHATS_TAB ? 'chats' : t.icon, n, quiet);
      b.addEventListener('click', (e) => {
        select(id);
        setOpen(true, { chosen: true, focus: e.detail === 0 ? 'log' : null });
      });
      items.push(b);
    }
    if (online) {
      const p = presenceData();
      if (p) {
        items.push(el('span', { class: 'social-sep', 'aria-hidden': 'true' }));
        const said = appear?.off === true ? `${APPEAR_OFFLINE_TEXT.badge}. ${p.title}` : p.title;
        const who = el('span', { class: 'social-who', title: said, 'aria-label': said, role: 'img', 'data-appear-off': appear?.off === true ? 'true' : false });
        who.append(el('span', { class: 'social-dot', 'aria-hidden': 'true' }), document.createTextNode(String(p.buddies ?? p.here)));
        items.push(who);
      }
    }
    rail.replaceChildren(...items);
  }

  function renderTabs() {
    const ids = row();
    tablist.hidden = ids.length < 2;
    view.setAttribute('role', 'tabpanel');
    const sel = rowTab();
    const buttons = ids.map((id) => {
      const chats = id === CHATS_TAB;
      const t = chats ? CHATS_VIEW : tabs.get(id);
      const label = TAB_LABELS[id] || t.label;
      // Chats keeps its total while selected: the list's rows are not read by showing the list.
      const n = chats ? unreadOf(t) : id === sel ? 0 : unreadOf(t);
      const muted = !chats && t.muted === true;
      const quiet = id === sel ? 0 : quietOf(t);
      const b = el('button', {
        type: 'button',
        role: 'tab',
        id: `social-tab-${id.replace(/[^\w-]/g, '-')}`,
        class: `${chats ? 'sd-tab is-chats' : 'sd-tab'}${muted ? ' is-muted' : ''}`,
        'aria-selected': String(id === sel),
        'aria-controls': 'sd-view',
        tabindex: id === sel ? '0' : '-1',
        'data-social-tab': id,
        'aria-label': [t.label, muted ? 'muted' : '', n ? `${n} new` : quiet ? `${quiet} new` : ''].filter(Boolean).join(', '),
        title: muted ? `${t.label} is muted: Unmute in its view to count new lines again` : t.label === label ? null : t.label,
      });
      if (chats) {
        const icon = el('span', { class: 'social-tab-icon', 'aria-hidden': 'true' });
        icon.innerHTML = ICONS.chats;
        b.append(icon);
      }
      b.append(el('span', { class: 'social-tab-label' }, label));
      if (muted) {
        const mark = el('span', { class: 'social-tab-muted', 'aria-hidden': 'true' });
        mark.innerHTML = ICONS.muted;
        b.append(mark);
      }
      if (n) b.append(el('span', { class: 'sd-badge', 'aria-hidden': 'true' }, badgeText(n)));
      else if (quiet) b.append(el('span', { class: 'sd-badge is-quiet', 'aria-hidden': 'true' }, badgeText(quiet)));
      // Ticket 37 follow-up: a click picks the chat and leaves the keyboard where it was, so the arrow
      // keys keep walking the avatar (Chrome would otherwise focus the tab, and its arrows would switch chats).
      b.addEventListener('pointerdown', (e) => e.preventDefault?.());
      b.addEventListener('click', () => select(id, { focus: false }));
      return b;
    });
    tablist.replaceChildren(...buttons);
    const selBtn = tablist.querySelector('[aria-selected="true"]');
    if (selBtn) view.setAttribute('aria-labelledby', selBtn.id);
    fitTabs();
  }

  /**
   * The five tabs always fit (no scrolling): when counts would cut a label, the fixed tabs' counts
   * become dots (is-tight), then Chats shows its icon and count without its word (is-tighter). The
   * numbers stay in each tab's name for screen readers, and in the rail.
   */
  function fitTabs() {
    if (tablist.hidden || !(tablist.clientWidth > 0)) return;
    const cut = () => [...tablist.querySelectorAll('.social-tab-label')].some((l) => l.scrollWidth > l.clientWidth + 0.5);
    tablist.classList.toggle('is-tight', false);
    tablist.classList.toggle('is-tighter', false);
    if (!cut()) return;
    tablist.classList.add('is-tight');
    if (cut()) tablist.classList.add('is-tighter');
  }

  /** A conversation's round avatar: its letter (or the one it was given) in its colour. */
  function chatAvatar(t, cls = 'social-chat-av') {
    const own = chatAvatarHook?.(t, cls);
    if (own) return own;
    const a = avatarOf(t.label);
    return el('span', { class: `social-av ${cls}`, 'data-hue': String(a.hue), 'aria-hidden': 'true' }, t.initial || a.initial);
  }

  /** The note by a row's name: the feature's (Buddy, 3 members, Butler), channels "Everyone". */
  function noteOf(t) {
    return t.note || (t.section === 'channels' || t.section === 'help' ? 'Everyone' : '');
  }

  function renderChats() {
    const secs = listed();
    const out = [];
    const fresh = newPlayersRow();
    if (fresh) out.push(fresh);
    if (online) {
      // I1344: a private chat with a few buddies, from the list on a phone.
      const b = el('button', { type: 'button', class: 'social-chat-new', 'data-social-buddy-chat': '', title: BUDDY_CHAT_TEXT.tip }, `+ ${BUDDY_CHAT_TEXT.button}`);
      b.addEventListener('click', () => globalThis.groddleGroups?.buddyChat?.(0, b));
      out.push(b);
    }
    if (!secs.length) return [el('p', { class: 'social-empty', 'data-social-chats-empty': '' }, CHATS_EMPTY), ...out];
    for (const sec of secs) {
      const box = el('div', { class: 'social-chat-sec', role: 'group', 'aria-labelledby': `social-chat-sec-${sec.id}`, 'data-social-chat-section': sec.id });
      box.append(el('h3', { id: `social-chat-sec-${sec.id}`, class: 'social-chat-sec-title' }, sec.title));
      for (const r of sec.rows) {
        const t = r.t;
        const n = t.unread;
        const note = noteOf(t);
        const last = lastLineText(t.lines, { label: t.label, section: t.section });
        const b = el('button', {
          type: 'button',
          class: `social-chat-row${n && !t.muted ? ' is-unread' : ''}${t.muted ? ' is-muted' : ''}`,
          'data-social-chat': t.id,
          'data-section': t.section,
          // RIGHTCLICK: its menu (Open, the conversation's head buttons).
          'data-ctx': 'chat',
          'aria-haspopup': 'menu',
          'aria-keyshortcuts': 'Shift+F10',
          'aria-label': `${[t.label, note, t.muted ? 'muted' : '', n ? `${n} new` : '', last].filter(Boolean).join(', ')}. ${MORE_KEYS_LABEL}`,
        });
        const txt = el('span', { class: 'social-chat-txt' });
        const name = el('span', { class: 'social-chat-name' });
        name.append(el('span', { class: 'social-chat-label' }, t.label));
        if (note) name.append(el('small', { class: 'social-chat-note' }, note));
        txt.append(name, el('span', { class: `social-chat-last${last ? '' : ' is-empty'}` }, last || t.empty || 'Nothing said yet.'));
        b.append(chatAvatar(t), txt);
        // A muted chat's count is quiet (grey), and it never jumps to the top of its section.
        if (n) b.append(el('span', { class: t.muted ? 'sd-badge is-quiet' : 'sd-badge', 'aria-hidden': 'true' }, badgeText(n)));
        // As the tabs: a click opens it without taking the keyboard (Enter on a focused row moves it in).
        b.addEventListener('pointerdown', (e) => e.preventDefault?.());
        b.addEventListener('click', () => {
          const keyed = document.activeElement === b;
          select(t.id);
          if (keyed) (current().compose && !compose.hidden ? input : log)?.focus?.({ preventScroll: true });
        });
        box.append(b);
      }
      out.push(box);
    }
    return out;
  }

  /** The bar over a conversation opened from Chats. */
  function renderConvHead(t) {
    const conv = isConversation(t.id);
    convHead.hidden = !conv;
    if (!conv) return;
    const name = el('span', { class: 'social-conv-name' }, t.label);
    convWho.replaceChildren(chatAvatar(t, 'social-conv-av'), name);
    convHead.dataset.socialConvHead = t.id;
  }

  /** RIGHTCLICK: the drawer's own menus (a player's, a Chats row's) close with the drawer or the tab. */
  let drawerMenu = '';
  function closeDrawerMenu() {
    if (!drawerMenu) return;
    const m = contextMenu?.();
    if (m?.isOpenFor?.(drawerMenu)) m.close({ focus: false });
    drawerMenu = '';
  }

  /**
   * Another player's menu from a name or a row: at the pointer for a click, beside `from` for the
   * keys; `find` gives the name or row as drawn now (the log redraws under it).
   */
  function openPlayer(id, name, from, { at = null, keys = false, find = null, ...more } = {}) {
    if (!playerMenu) return false;
    const opened = playerMenu({ id, name, at, keys, anchor: from, opener: from, findOpener: find, ...more });
    if (opened) drawerMenu = `player:${Number(id) || 0}`;
    return opened;
  }

  /** line -> its name button as last drawn (a keyboard-opened menu gives focus back to it). */
  const nameButtons = new WeakMap();

  /** A speaker's name as a button: a click, a right-click, Enter or Shift+F10 opens their menu. */
  function nameButton(line) {
    const id = Number(line.playerId) || 0;
    const name = line.name || 'Someone';
    const b = el('button', {
      type: 'button',
      class: 'social-name',
      'data-ctx': 'player',
      'data-player-id': String(id),
      'data-social-name': `${line.at}:${id}`,
      'aria-haspopup': 'menu',
      'aria-keyshortcuts': 'Shift+F10',
    }, name);
    nameButtons.set(line, b);
    const find = () => {
      const now = nameButtons.get(line);
      return now?.isConnected ? now : null;
    };
    // As the tabs: a click opens it without taking the keyboard from the world.
    b.addEventListener('pointerdown', (e) => {
      if (e.button === 0 && !e.ctrlKey) e.preventDefault?.();
    });
    b.addEventListener('click', (e) => {
      const keys = e.detail === 0;
      openPlayer(id, name, b, { at: keys ? null : { x: e.clientX, y: e.clientY }, keys, find });
    });
    bindContextTrigger(b, {
      // A name inside selected text keeps the browser's menu (its Copy).
      rowOf: (t) => (selectionCovers(document.getSelection?.() || null, t) ? null : b),
      isOpenFor: () => Boolean(contextMenu?.()?.isOpenFor?.(`player:${id}`)),
      open: (_, { at, keys }) => openPlayer(id, name, b, { at, keys, find }),
    });
    return b;
  }

  /** I1309: your picks for your own name (features/name-colour-feature.js: { pick, change(c) }), or null. */
  let nameColours = null;
  const OWN_NAME = 'own-name';
  // A change draws every line again: the names in the log wear the new colour at once.
  onNamePicks(() => render());
  onNameMarks(() => {
    statusOwn?.draw();
    render();
  });

  /** Your own name on a line, as a button: a click, a tap, a right-click, Enter or Shift+F10 opens its six colours. */
  function ownNameButton(line, words) {
    const b = el('button', {
      type: 'button',
      class: 'social-name',
      'data-ctx': OWN_NAME,
      'data-social-own': String(line.at),
      'aria-haspopup': 'menu',
      'aria-keyshortcuts': 'Shift+F10',
      title: NAME_COLOUR_TEXT.own,
    }, words);
    nameButtons.set(line, b);
    const open = (at, keys) => {
      const menu = contextMenu?.();
      if (!menu || !nameColours) return;
      const opened = menu.open({
        title: NAME_COLOUR_TEXT.title,
        rows: nameColourRows(nameColours.pick, { classic: document.documentElement?.dataset?.ui === 'classic' }),
        at,
        anchor: b,
        keys,
        opener: b,
        findOpener: () => (nameButtons.get(line)?.isConnected ? nameButtons.get(line) : null),
        owner: OWN_NAME,
        onPick: (row) => {
          const c = nameColourOfRow(row);
          if (c !== undefined) nameColours?.change(c);
        },
      });
      if (opened) drawerMenu = OWN_NAME;
    };
    b.addEventListener('pointerdown', (e) => {
      if (e.button === 0 && !e.ctrlKey) e.preventDefault?.();
    });
    b.addEventListener('click', (e) => open(e.detail === 0 ? null : { x: e.clientX, y: e.clientY }, e.detail === 0));
    bindContextTrigger(b, {
      rowOf: (t) => (selectionCovers(document.getSelection?.() || null, t) ? null : b),
      isOpenFor: () => Boolean(contextMenu?.()?.isOpenFor?.(OWN_NAME)),
      open: (_, { at, keys }) => open(at, keys),
      longPress: true,
    });
    return b;
  }

  function lineNode(line) {
    if (line.sep) return el('div', { class: 'social-time', 'data-social-time': '' }, line.sep);
    if (line.note) {
      // The game's own notes link their addresses too (the /help list's guide line, js/slash-commands.js).
      const note = el('p', { class: 'social-msg is-note' });
      appendLinkedText(note, String(line.text ?? ''), { doc: document, styles: false });
      return note;
    }
    const yours = line.mine || line.own;
    // W590: the time lines stand over a run of lines; the line's own time is its tooltip (a touch screen: in its buttons, gatherTools).
    const p = el('p', { class: `social-msg${yours ? ' is-mine' : ''}${line.feat ? ' is-feat' : ''}`, 'data-by': String(line.playerId || 0), title: fullTime(line.at) || null });
    // NAMES (#709, js/name-colours.js): another player's name wears their own colour, the one their bubble uses.
    // Yours wears the colour you picked, else your own (#2240).
    const ownPick = yours && !line.feat && online ? nameColours?.pick ?? null : null;
    const who = el('b', yours ? (ownPick === null ? {} : { 'data-name-colour': String(ownPick) }) : { 'data-name-colour': String(playerNameSlot(line.playerId, line.name || 'Someone')) });
    if (yours && !line.feat && online && nameColours) who.append(ownNameButton(line, line.mine ? 'You' : line.name || 'You'));
    else if (online && playerMenu && !line.mine && line.playerId > 0) who.append(nameButton(line));
    else who.textContent = line.mine ? 'You' : line.name || 'Someone';
    // I899: a message of several lines starts under the name, so its lines stand together.
    const team = online ? teamMark(line.playerId, document) : null;
    p.append(who, ...(team ? [team] : []), ...(line.web ? [webMark(document)] : []), document.createTextNode(String(line.text ?? '').includes('\n') ? '\n' : ' '));
    // LINKS (js/chat-links.js): the addresses in what was said are links (text nodes only).
    const card = extras?.lineCard(line.rk);
    if (card) p.append(card);
    else appendLinkedText(p, String(line.text ?? ''), { doc: document });
    if (line.late === SAYS_LATE) p.append(document.createTextNode(' '), el('time', { class: 'line-late', 'data-line-late': '' }, sentLabel(line.at)));
    if (line.edited > 0 && line.rk) {
      const ed = el('button', {
        type: 'button',
        class: 'line-edited',
        'data-line-revisions': String(line.rk),
        'aria-expanded': 'false',
        'aria-label': EDIT_TEXT.revisionsLabel,
        title: EDIT_TEXT.revisionsLabel,
      }, EDIT_TEXT.editedTag);
      p.append(document.createTextNode(' '), ed);
    }
    return p;
  }

  // —— Rows kept between redraws (js/ui/keyed-nodes.js): a selection in the log survives a redraw ——
  /** name -> the rows drawn into one container ('log': this drawer's own log). */
  const caches = new Map();
  function cacheFor(name) {
    let c = caches.get(name);
    if (!c) caches.set(name, (c = createNodeCache()));
    return c;
  }
  const lineKey = (id, l) => JSON.stringify(['l', id, l.at, l.playerId, l.mine, l.feat, l.note, l.name, l.text, l.edited || 0, l.late || 0, l.mine || l.own ? [Boolean(nameColours), nameColours?.pick ?? null] : playerNameSlot(l.playerId, l.name || 'Someone'), online && isTeam(l.playerId), Boolean(extras?.isPoll(l.rk))]);
  const entryKey = (e) => JSON.stringify(['a', e.id ?? 0, e.kind, e.text, e.html || '', e.more || '', e.count || 1, e.at]);

  /**
   * The rows for `items` (oldest first) with their time lines, each row the one made before for the
   * same key (`keyOf`), else `make(item)`; the cache forgets the rest.
   */
  function keyedRows(items, { atOf, keyOf, make, cache, after = null }) {
    const keys = uniqueKeys(items, keyOf);
    const nodes = [];
    let i = 0;
    let sep = null;
    for (const x of withTimeLines(items, atOf)) {
      if (x && x.sep !== undefined && Object.keys(x).length === 1) {
        sep = x.sep;
        continue;
      }
      const key = keys[i++];
      if (sep !== null) {
        const label = sep;
        nodes.push(cache.get(`sep|${label}|${key}`, () => lineNode({ sep: label })));
        sep = null;
      }
      const node = cache.get(key, () => make(x));
      nodes.push(after ? after(node, x) : node);
    }
    cache.sweep();
    return nodes;
  }

  /** A skin's own log for a tab (the Classic skin's Local Chat / Activity), or null for the drawer's. */
  let logSource = null;

  function activityNode(e) {
    if (e.sep) return lineNode(e);
    if (e.kind === 'chat') {
      const said = splitChat(e.text);
      // #709: your own line keeps your name and your colour (violet), not a palette one.
      if (said) return lineNode({ name: said.name, text: said.text, own: Boolean(e.mine), at: e.at });
      return el('p', { class: 'social-msg' }, e.text);
    }
    const row = el('div', { class: 'social-act', 'data-kind': e.kind });
    const body = el('div', { class: 'social-act-text' });
    body.innerHTML = e.html || colorizeAmounts(e.text);
    // LINKS: an entry that repeats what someone said (an IM's notice) keeps its addresses as links.
    linkifyTextNodes(body, { doc: document });
    const meta = el('div', { class: 'social-act-when' });
    meta.append(el('time', {}, clockLabel(e.at)));
    if (e.count > 1) meta.append(el('span', { class: 'sd-count' }, `×${e.count}`));
    // I1303: what the rock said of a badge, under its name.
    row.append(body, ...(e.more ? [el('div', { class: 'social-act-more' }, e.more)] : []), meta);
    return row;
  }

  /**
   * Report #178: the buddies' own looks over the lettered circles, which pictures loaded and which
   * did not, one picture node per buddy moved into each redraw (js/ui/buddy-face.js).
   */
  // Lazy-load avatar tiles so opening the Social drawer does not burst 50+ tile requests at once.
  const buddyFaces = createBuddyFaces({ lazy: true });

  function buddyData() {
    try {
      return globalThis.groddleBuddies?.drawerView?.() || null;
    } catch {
      return null;
    }
  }

  function presenceData() {
    const rt = globalThis.groddleRealtime;
    const state = rt?.client?.state;
    if (!rt || state !== 'online') return null;
    // #415: the others on the street, without anyone you block (the Who's here list counts the same).
    const others = Number(rt.client.here) > 0 ? streetOthers(rt.client.players, { meId: rt.client.me?.id, hidden: blocked }) : [];
    const here = others.length;
    const b = buddyData();
    const on = b ? b.rows.filter((r) => r.online) : null;
    const names = on?.length ? on.map((r) => r.name) : others.map((p) => p.name);
    const buddies = on ? on.length : null;
    const parts = [];
    if (buddies !== null) parts.push(`${buddies} ${buddies === 1 ? 'buddy' : 'buddies'} online`);
    // You are here too: the list this opens says "People here (11)" with you in it (js/whos-here.js).
    parts.push(`${here + 1} here`);
    // Who's around (features/presence-mp-feature.js): everyone online you would see on the website's panel.
    if (onlineCount !== null) parts.push(`${onlineCount} online`);
    return { buddies, here, names, label: parts.join(' · '), title: parts.join(', ') };
  }

  /** #415: someone you block (buddies-feature), left out of who is here as their lines are elsewhere. */
  function blocked(id) {
    try {
      return Boolean(globalThis.groddleBuddies?.isIgnoring?.(id));
    } catch {
      return false;
    }
  }

  /** #415: Local's head online: the Who's here button and the feature's emotes, the list under them. */
  function localHeadOf(t) {
    const h = t.header || null;
    if (h && h.parentElement !== localBar) localBar.append(h);
    for (const c of [...localBar.children]) if (c !== whoBtn && c !== h) c.remove();
    renderWho();
    return localHead;
  }

  /** #415: the faces in the Who's here rows (their own nodes: a buddy can be in both lists). */
  const whoFaces = new Map();

  function renderWho() {
    whoBtn.setAttribute('aria-expanded', String(whoOpen));
    whoList.hidden = !whoOpen;
    if (!whoOpen) {
      whoNames = '';
      whoList.replaceChildren();
      return;
    }
    const rt = globalThis.groddleRealtime;
    const live = rt?.client?.state === 'online';
    const me = rt?.client?.me || null;
    const v = whosHereView({ me, players: live && Number(rt.client.here) > 0 ? rt.client.players : [], hidden: blocked, online: live ? onlineCount : null });
    const ul = el('ul', { class: 'social-buddies social-who-rows', 'data-social-who-rows': '' });
    for (const r of v.rows) {
      const menu = Boolean(playerMenu && !r.you && r.id > 0);
      const li = el('li', { 'data-social-here': String(r.id), 'data-you': r.you ? 'true' : false, 'data-ctx': menu ? 'player' : false, 'data-name': r.you ? false : r.name });
      const av = buddyFaces.avatar({ id: r.id, name: r.you ? me?.name || r.name : r.name, face: r.id > 0 ? buddyFaceUrl(r.id) : '' }, { nodes: whoFaces });
      const what = menu
        ? el('button', { type: 'button', class: 'social-buddy-what', 'data-social-here-who': String(r.id), 'aria-haspopup': 'menu', 'aria-keyshortcuts': 'Shift+F10' })
        : el('span', { class: 'social-buddy-what' });
      what.append(el('span', { class: 'social-buddy-name' }, r.name), ...marksOf(r.id));
      li.append(av, what);
      ul.append(li);
    }
    const out = [el('p', { class: 'social-who-head', 'data-social-who-head': '' }, v.head), ul];
    if (v.alone) out.push(el('p', { class: 'social-empty' }, v.alone));
    // The website's /chat/ lists everyone online; a new tab, so the game keeps running. A chat link
    // home (js/chat-links.js): no confirm, and a press keeps the keys in the world.
    if (v.online) {
      const line = el('p', { class: 'social-note', 'data-social-who-online': '' });
      line.append(el('a', { class: 'chat-link', 'data-chat-link': 'home', href: v.onlineHref, target: '_blank', rel: 'noopener', 'data-social-who-chat': '' }, v.online));
      out.push(line);
    }
    // The rows scroll on their own (style.css): a redraw keeps where they were scrolled to.
    const scrolled = whoList.querySelector('[data-social-who-rows]')?.scrollTop || 0;
    whoList.replaceChildren(...out);
    if (scrolled) ul.scrollTop = scrolled;
    whoNames = v.rows.filter((r) => !r.you).map((r) => r.name).join(',');
  }

  function renderStatus() {
    if (!online) return;
    offBadge.hidden = appear?.off !== true;
    const p = presenceData();
    presence.hidden = !p;
    if (!p) return;
    const avs = el('span', { class: 'social-avs', 'aria-hidden': 'true' });
    for (const name of p.names.slice(0, 4)) {
      const a = avatarOf(name);
      avs.append(el('span', { class: 'social-av', 'data-hue': String(a.hue) }, a.initial));
    }
    const chev = el('span', { class: 'social-chev', 'aria-hidden': 'true' });
    chev.innerHTML = ICONS.chev;
    presence.replaceChildren(...(p.names.length ? [avs] : []), el('span', { class: 'social-presence-label' }, p.label), chev);
    presence.setAttribute('aria-label', `${p.title}. Show who's here`);
  }

  /** #1761: the "Appear offline" switch, first on the Buddies tab; one row, kept over redraws so the keyboard stays on it. */
  function offlineRow() {
    if (!appear?.change) return null;
    if (offRow) return offRow;
    const row = el('div', { class: 'social-offline', 'data-social-offline': '' });
    const said = el('small', { class: 'social-offline-said', role: 'status', hidden: true });
    const sw = appearOfflineSwitch(document, appear, { id: 'social-appear-offline', className: 'social-switch', say: (text) => { said.textContent = text; said.hidden = !text; } });
    row.append(el('label', { for: 'social-appear-offline' }, APPEAR_OFFLINE_TEXT.label), sw.input, el('small', {}, APPEAR_OFFLINE_TEXT.hint), said);
    offRow = row;
    return row;
  }

  /** Beside a name in the lists: the Team mark, then their few words of status (js/name-marks.js). */
  const marksOf = (id) => [teamMark(id, document), statusNode(id, document)].filter(Boolean);
  /** I1346: your own status, over the Buddies list; one node, kept over redraws. */
  let statusOwn = null;
  let statusSave = null;
  function statusRow() {
    if (!statusSave) return null;
    statusOwn ||= statusControl({ mine: () => globalThis.groddleRealtime?.client?.me?.id, save: (text, hours) => statusSave(text, hours), doc: document, className: 'social-status' });
    return statusOwn.node;
  }

  /** Greeters only (features/greeters-feature.js): who is new and online, folded to one row until it is pressed. */
  let newPlayers = null;
  let newPlayersOpen = false;
  const newPlayersHead = el('button', { type: 'button', class: 'social-fresh-head', 'aria-expanded': 'false', 'data-social-new-players': '' });
  const newPlayersBox = el('div', { class: 'social-fresh' });
  newPlayersHead.addEventListener('click', () => {
    newPlayersOpen = !newPlayersOpen;
    render();
  });
  function newPlayersRow() {
    if (!newPlayers) return null;
    const list = newPlayers.players;
    newPlayersHead.setAttribute('aria-expanded', String(newPlayersOpen));
    newPlayersHead.title = newPlayersOpen ? NEW_PLAYERS_TEXT.close : NEW_PLAYERS_TEXT.open;
    newPlayersHead.replaceChildren(el('span', { class: 'social-fresh-title' }, NEW_PLAYERS_TEXT.title), ...(list ? [el('span', { class: 'social-fresh-n', 'data-social-new-count': '' }, String(list.length))] : []));
    const body = [];
    if (newPlayersOpen && list && !list.length) body.push(el('p', { class: 'social-note' }, NEW_PLAYERS_TEXT.none));
    else if (newPlayersOpen && list) {
      const ul = el('ul', { class: 'social-buddies' });
      for (const p of list) {
        const av = avatarOf(p.name);
        const li = el('li', { 'data-social-new-player': String(p.id) });
        const what = el('span', { class: 'social-buddy-what' });
        what.append(el('span', { class: 'social-buddy-name' }, p.name), el('small', {}, p.where));
        const hi = el('button', { type: 'button', class: 'social-chip', 'aria-label': NEW_PLAYERS_TEXT.hiTo(p.name) }, NEW_PLAYERS_TEXT.hi);
        hi.addEventListener('click', () => newPlayers?.hi(p));
        li.append(el('span', { class: 'social-av', 'data-hue': String(av.hue), 'aria-hidden': 'true' }, av.initial), what, hi);
        ul.append(li);
      }
      body.push(ul);
    }
    newPlayersBox.replaceChildren(newPlayersHead, ...body);
    return newPlayersBox;
  }

  function renderBuddies() {
    const data = buddyData();
    const out = [];
    const offline = offlineRow();
    if (offline) out.push(offline);
    const status = statusRow();
    if (status) out.push(status);
    const fresh = newPlayersRow();
    if (fresh) out.push(fresh);
    if (!data) {
      out.push(el('p', { class: 'social-empty' }, 'Loading your buddies…'));
      return out;
    }
    if (!data.rows.length) out.push(el('p', { class: 'social-empty' }, data.empty || 'No buddies yet.'));
    // #646: Glitch's order (online first, each A to Z) or A to Z alone, so no row moves as people come and go.
    if (data.rows.length > 1 && typeof data.setSort === 'function') {
      const bar = el('div', { class: 'social-buddy-sort', role: 'group', 'aria-label': BUDDY_SORT_TEXT.label, 'data-social-buddy-sort': data.sort });
      for (const mode of BUDDY_SORTS) {
        const b = el('button', { type: 'button', class: 'social-chip', 'data-sort': mode, 'aria-pressed': String(data.sort === mode) }, BUDDY_SORT_TEXT[mode]);
        b.addEventListener('click', () => data.sort !== mode && data.setSort(mode));
        bar.append(b);
      }
      out.push(bar);
    }
    const list = el('ul', { class: 'social-buddies', 'data-social-buddies': '' });
    for (const r of data.rows) {
      // RIGHTCLICK: the row opens the buddy's menu (a click, a right-click, a long press; Enter or
      // Shift+F10 on the name), as Glitch's contact rows did (ContactElement.as 267-271); the chips act.
      const li = el('li', { 'data-social-buddy': String(r.id), 'data-online': String(Boolean(r.online)), 'data-afk': r.online && r.afk ? 'true' : false, 'data-pinned': r.pinned ? 'true' : false, 'data-ctx': playerMenu ? 'player' : false, 'data-name': r.name });
      // Report #178: the buddy's own look over the lettered circle, which stays when there is no
      // picture or it does not load (and is not asked for again for a while).
      const av = buddyFaces.avatar(r);
      if (r.online) av.append(el('span', { class: r.afk ? 'social-dot is-afk' : 'social-dot', title: r.afk ? 'Away from keyboard' : false }));
      const what = playerMenu
        ? el('button', { type: 'button', class: 'social-buddy-what', 'data-social-buddy-who': String(r.id), 'aria-haspopup': 'menu', 'aria-keyshortcuts': 'Shift+F10' })
        : el('span', { class: 'social-buddy-what' });
      const name = el('span', { class: 'social-buddy-name' }, r.name);
      // #1926: the pinned ones, first in the list, wear a small pin.
      if (r.pinned) name.append(el('span', { class: 'social-buddy-pin', role: 'img', 'aria-label': 'Pinned', title: 'Pinned' }));
      if (r.online && r.afk) name.append(el('span', { class: 'social-buddy-afk', title: 'Away from keyboard' }, 'AFK'));
      what.append(name, ...marksOf(r.id), el('small', {}, r.where));
      li.append(av, what);
      for (const act of r.actions || []) {
        const b = el('button', { type: 'button', class: 'social-chip', 'aria-label': `${act.label} ${r.name}` }, act.label);
        b.addEventListener('click', act.run);
        li.append(b);
      }
      list.append(li);
    }
    if (data.rows.length) out.push(list);
    if (data.addedYou?.length) out.push(el('p', { class: 'social-note' }, `Added you: ${data.addedYou.join(', ')}`));
    if (data.manage) {
      const b = el('button', { type: 'button', class: 'social-chip social-manage', 'data-social-manage-buddies': '' }, 'Manage buddies');
      b.addEventListener('click', data.manage);
      out.push(b);
    }
    return out;
  }

  /** THREADS: the rows of a thread open in place: its line, then its replies (or why there are none). */
  function threadNodes(t, th) {
    const st = storeOf(th.tk);
    const parent = t.lines.find((l) => l.rk === th.tk) || st.parent;
    const cache = cacheFor('thread');
    const nodes = [];
    const count = st.replies.length;
    const counted = () => nodes.push(cache.get(`count|${count}|${st.loading}`, () => el('div', { class: 'social-time social-thread-count', 'data-social-thread-count': String(count) }, count ? THREAD_TEXT.count(count) : st.loading ? THREAD_TEXT.loading : THREAD_TEXT.empty)));
    if (!parent) counted();
    // W590: the time lines a chat has, from the line it answers on: a reply may be days newer.
    for (const x of withTimeLines([...(parent ? [parent] : []), ...st.replies])) {
      if (x.sep !== undefined) nodes.push(cache.get(`sep|${nodes.length}|${x.sep}`, () => lineNode({ sep: x.sep })));
      else if (x === parent) {
        const node = cache.get(`parent|${lineKey(t.id, parent)}`, () => {
          const n = lineNode(parent);
          n.classList.add('is-thread-parent');
          return n;
        });
        nodes.push(decorateRow(node, parent, '', t.id));
        counted();
      } else nodes.push(decorateRow(cache.get(`reply|${lineKey(t.id, x)}|${x.rk}`, () => lineNode(x)), x, '', t.id));
    }
    if (st.note && st.offer) nodes.push(cache.get(`offer|${th.tk}|${st.note}|${st.offer}`, () => offerNode(th.tk, st.note)));
    else if (st.note) nodes.push(cache.get(`note|${st.note}`, () => lineNode({ note: true, text: st.note })));
    cache.sweep();
    return nodes;
  }

  /**
   * R5 (G1025): a reply refused because its line is not there to reply to: the refusal, and one button
   * that says the same words in Global Chat (Austin 2026-11-18: offered, one tap, never sent by itself).
   * Ours: Glitch's chat had no threads (the register's thread-reply-send-global).
   */
  function offerNode(tk, note) {
    const wrap = el('div', { class: 'social-thread-offer', 'data-social-thread-offer': tk });
    const b = el('button', { type: 'button', class: 'social-chip social-thread-global', 'data-thread-global': tk }, THREAD_TEXT.sendGlobal);
    b.addEventListener('click', () => sendInGlobal(tk));
    wrap.append(lineNode({ note: true, text: note }), b);
    return wrap;
  }
  /** The refused reply's words said in Global Chat, through the feature that speaks there. */
  function sendInGlobal(tk) {
    const st = threadStore.get(tk);
    const text = st?.offer || '';
    if (!text || !threader?.sayGlobal) return false;
    let ok = false;
    try {
      ok = Boolean(threader.sayGlobal(text));
    } catch (e) {
      console.warn('social', e);
    }
    if (!ok) return false;
    st.offer = '';
    st.note = '';
    if (input && String(input.value || '').trim() === text.trim()) input.value = '';
    if (thread?.tk === tk) closeThread();
    else render();
    return true;
  }

  /** I1342: what the search of a chat found, oldest first as the chat reads, over its own words; or what to do. */
  function chatFoundNodes(c) {
    const f = chatFound;
    const head = el('div', { class: 'social-found', 'data-social-found': f?.state || 'ask' });
    const words = !f ? CHAT_FIND_TEXT.hint : f.state === 'wait' ? CHAT_FIND_TEXT.wait : f.message || CHAT_FIND_TEXT.found(f.total, f.more);
    head.append(el('p', { role: 'status' }, words));
    if (f?.since) head.append(el('p', { class: 'social-found-since' }, CHAT_FIND_TEXT.since(new Date(f.since).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' }))));
    const url = chatSearch?.url?.({ c, q: f?.q || '' });
    if (url) head.append(el('a', { href: url, target: '_blank', rel: 'noopener' }, CHAT_FIND_TEXT.more));
    const rows = f?.lines?.length ? keyedRows(f.lines, { atOf: (l) => l.at, keyOf: (l) => lineKey('found', l), make: lineNode, cache: cacheFor('found') }) : [];
    return [head, ...rows];
  }

  async function askChat() {
    const t = current();
    const c = chatSearchKey(t.id);
    const q = findInput.value.trim();
    if (!c || !q || !chatSearch) return;
    const mine = { state: 'wait', q };
    chatFound = mine;
    render();
    let next;
    try {
      const r = await chatSearch.search({ c, q });
      const lines = (r?.lines || []).map((l) => ({ name: l.name, text: l.text, at: Number(l.at) || 0, playerId: Number(l.id) || 0, own: chatSearch.isMe?.(l.id) === true })).sort((a, b) => a.at - b.at);
      next = { state: 'done', q, lines, total: Number(r?.total) || lines.length, more: r?.more === true, since: Number(r?.since) || 0, message: r?.message || '' };
    } catch (e) {
      next = { state: 'bad', q, message: e?.message || CHAT_FIND_TEXT.failed };
    }
    // Another search, another tab or a closed box meanwhile: this answer is late.
    if (chatFound !== mine) return;
    chatFound = next;
    log.dataset.jump = '1';
    render();
  }

  function drawTyping() {
    const text = typing?.text(tab) || '';
    if (typingLine.textContent === text && typingLine.hidden === !text) return;
    typingLine.textContent = text;
    typingLine.hidden = !text;
    logEnd.keep();
  }

  /** The row a chat's own button for its earlier lines stands in, the first in the log. */
  const topRows = new WeakMap();
  function topRow(button) {
    let row = topRows.get(button);
    if (!row) {
      row = el('div', { class: 'social-earlier' });
      row.append(button);
      topRows.set(button, row);
    }
    return row;
  }
  /** The first line you can see in the log, and where it stands. */
  function firstShown() {
    if (typeof log.getBoundingClientRect !== 'function') return null;
    const edge = log.getBoundingClientRect().top;
    let lo = 0;
    const rows = log.children;
    let hi = rows.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (rows[mid].getBoundingClientRect().bottom > edge) hi = mid;
      else lo = mid + 1;
    }
    // A line somebody said: a time line over it may go when earlier ones come in, and the button moves up.
    while (rows[lo + 1] && !rows[lo].classList.contains('social-msg')) lo += 1;
    return rows[lo] ? { node: rows[lo], top: rows[lo].getBoundingClientRect().top } : null;
  }
  /** Whether a chat is on show with its newest line out of sight (or one of its threads open). */
  function readingBack(id) {
    if (!open || tab !== id) return false;
    return Boolean(thread && thread.chat === id) || log.scrollHeight - log.scrollTop - log.clientHeight >= 24;
  }
  /** Near the top of what a chat holds: bring in the lines before. A button that failed waits for a click. */
  function askEarlier() {
    const t = current();
    if (!t?.top || t.top.disabled || t.top.dataset?.failed || thread || log.scrollTop > log.clientHeight || !log.contains(t.top)) return;
    t.top.click();
  }

  function renderView() {
    const t = current();
    drawTyping();
    drawPins(t, thread && thread.chat === t.id);
    const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 24 || logEnd.held();
    renderConvHead(t);
    const th = thread && thread.chat === t.id ? thread : null;
    // #223: the search belongs to Activity: anywhere else it is cleared and its glass hidden.
    // I1342: a channel's and a group's glass asks the site for what was said there.
    const inChat = chatSearch && !th ? chatSearchKey(t.id) : '';
    const finding = (t.kind === 'activity' || inChat !== '') && !th;
    if (findOpen && (!finding || findFor !== t.id)) shutFind();
    const findLabel = inChat ? CHAT_FIND_TEXT.open(t.label) : FIND_TEXT.open;
    if (findBtn.title !== findLabel) {
      for (const [n, k] of [[findBtn, 'title'], [findBtn, 'aria-label'], [findInput, 'placeholder'], [findInput, 'aria-label']]) n.setAttribute(k, findLabel);
      findBtn.title = findLabel;
      findInput.placeholder = findLabel;
    }
    findBtn.hidden = !finding;
    findBtn.setAttribute('aria-expanded', findOpen ? 'true' : 'false');
    const headNode = th ? threadHead : finding && findOpen ? findBar : online && t.id === 'local' ? localHeadOf(t) : t.header;
    if (th) threadBack.setAttribute('aria-label', THREAD_TEXT.backLabel(t.label));
    // The same head stays put (moving it would drop the keyboard from a button in it).
    if (viewHead.firstChild !== headNode || viewHead.childNodes?.length > 1) viewHead.replaceChildren(...(headNode ? [headNode] : []));
    viewHead.hidden = !headNode;
    let nodes;
    let newAt = null;
    const own = th ? null : logSource?.(t.id) || null;
    if (th) {
      nodes = threadNodes(t, th);
      log.setAttribute('aria-live', 'polite');
    } else if (inChat && findOpen) {
      nodes = chatFoundNodes(inChat);
      log.setAttribute('aria-live', 'polite');
    } else if (own) {
      nodes = own;
      log.setAttribute('aria-live', 'polite');
    } else if (t.kind === 'activity') {
      const query = findOpen ? findInput.value.trim() : '';
      const entries = query ? notifier.entries.filter((e) => activityMatches(e, query)) : notifier.entries;
      nodes = entries.length
        ? keyedRows(entries, { atOf: (e) => e.at, keyOf: entryKey, make: activityNode, cache: cacheFor('log') })
        : [el('p', { class: 'social-empty', 'data-social-find-none': query ? '' : null }, query ? FIND_TEXT.none(query) : t.empty)];
      if (query) log.dataset.socialFind = String(entries.length);
      else delete log.dataset.socialFind;
      log.setAttribute('aria-live', 'off');
    } else if (t.kind === 'buddies') {
      nodes = renderBuddies();
      log.setAttribute('aria-live', 'off');
    } else if (t.kind === 'chats') {
      nodes = renderChats();
      log.setAttribute('aria-live', 'off');
    } else {
      nodes = t.lines.length
        ? keyedRows(t.lines, { atOf: (l) => l.at, keyOf: (l) => lineKey(t.id, l), make: lineNode, cache: cacheFor('log'), after: (node, l) => {
            const row = decorateRow(node, l, t.id);
            if (newAt === null && isFirstNew(l, t.newFrom)) newAt = row;
            return row;
          } })
        : t.empty ? [el('p', { class: 'social-empty' }, t.empty)] : [];
      if (t.top && t.lines.length) nodes.unshift(topRow(t.top));
      log.setAttribute('aria-live', 'polite');
    }
    // #646: the buddy list keeps its place while it redraws (people coming and going).
    const keepTop = log.scrollTop;
    if (newAt) {
      // Over the first new line, and over the time line it may have.
      let i = nodes.indexOf(newAt);
      if (i > 0 && nodes[i - 1].dataset?.socialTime !== undefined) i -= 1;
      nodes.splice(i, 0, newLine);
    }
    // Reading back, the line at the top of the log stays there when earlier ones come in above it.
    const hold = !atEnd && !log.dataset.jump && log.dataset.socialLog === t.id && log.firstElementChild ? firstShown() : null;
    // Only the rows that changed are touched: a selection in the others stays (Cmd+C copies it).
    reconcileChildren(log, nodes);
    if (hold?.node.isConnected) {
      const moved = hold.node.getBoundingClientRect().top - hold.top;
      if (Math.abs(moved) >= 1) log.scrollTop += moved;
    }
    log.setAttribute('aria-label', th ? `${THREAD_TEXT.head} in ${t.label}` : t.kind === 'activity' ? 'Activity log' : t.kind === 'buddies' ? 'Buddies' : t.kind === 'chats' ? 'Chats' : `${t.label} chat`);
    log.setAttribute('role', t.kind === 'chats' ? 'region' : 'log');
    // The list's rows take the keyboard themselves: Tab from the row of tabs lands on the first.
    log.setAttribute('tabindex', t.kind === 'chats' ? '-1' : '0');
    log.dataset.socialLog = t.id;
    if (th) log.dataset.socialThread = th.tk;
    else delete log.dataset.socialThread;
    if (t.kind === 'chats') log.dataset.socialList = '1';
    else delete log.dataset.socialList;
    // The input under the log: what it says and where your words go.
    // Global waits for groups-feature to join it: a line typed before then would go to Local.
    const showCompose = Boolean(form) && t.compose && t.live !== false;
    compose.hidden = !showCompose;
    snapBtn.hidden = !(snapAsk && showCompose);
    // After the input shows or hides: it changes the log's height, and the end is measured with it.
    // #646 / #1431: a list (Buddies, Chats) opens at its top and stays where you are; a log follows its newest line.
    if ((t.kind === 'buddies' || t.kind === 'chats') && !th) log.scrollTop = log.dataset.jump ? 0 : keepTop;
    else if (atEnd || log.dataset.jump) {
      log.scrollTop = log.scrollHeight;
      // I1341: more new lines than fit: start at the first of them, not the last.
      const above = newAt && log.dataset.jump ? log.getBoundingClientRect().top - newLine.getBoundingClientRect().top : 0;
      if (above > 0) log.scrollTop = Math.max(0, log.scrollTop - above - 8);
    }
    delete log.dataset.jump;
    logEnd.note();
    if (input && showCompose) {
      const street = streetName();
      const hint = th ? THREAD_TEXT.placeholder : t.placeholder || (isConversation(t.id) ? `Message ${t.label}` : street ? `Say something on ${street}` : 'Say something');
      if (input.placeholder !== hint) input.placeholder = hint;
      if (inputLabel) inputLabel.textContent = th ? THREAD_TEXT.inputLabel : t.inputLabel || t.label;
    }
    compose.dataset.socialThread = th ? th.tk : '';
  }

  function publish() {
    dock.dataset.socialOpen = open ? 'open' : 'rail';
    setData('socialOpen', open ? 'open' : 'rail');
    setData('socialTab', rowTab());
    setData('socialChat', openChat());
    setData('socialThread', thread ? `${thread.chat}|${thread.tk}` : '');
    setData('socialThreadReplies', thread ? String(storeOf(thread.tk).replies.length) : '');
    setData('socialTabs', row().join(','));
    setData('socialWhoNames', whoOpen ? whoNames : '');
    setData('socialChats', listed().flatMap((sec) => sec.rows.map((r) => r.id)).join(','));
    const counts = sorted().map((t) => [t.id, unreadOf(t)]);
    if (row().includes(CHATS_TAB)) counts.push([CHATS_TAB, unreadOf(CHATS_VIEW)]);
    setData('socialUnread', counts.filter(([, n]) => n).map(([id, n]) => `${id}:${n}`).join(','));
  }

  /** A selector for the drawer control that has the keyboard, so a redraw can give it back. */
  function focusSelector(node) {
    if (!node || node === input || node === document.body || !dock.contains?.(node)) return null;
    const esc = (v) => (globalThis.CSS?.escape ? CSS.escape(v) : String(v).replace(/"/g, '\\"'));
    for (const a of ['data-social-rail-tab', 'data-social-tab', 'data-social-chat', 'data-social-buddy-who', 'data-social-buddy', 'data-social-name', 'data-social-here-who']) {
      const v = node.getAttribute?.(a);
      if (v !== null && v !== undefined) return `[${a}="${esc(v)}"]`;
    }
    for (const a of ['data-thread-open', 'data-thread-reply', 'data-line-edit', 'data-line-revisions', 'data-line-delete']) {
      const v = node.getAttribute?.(a);
      if (v !== null && v !== undefined) return `[${a}="${esc(v)}"]`;
    }
    for (const a of ['data-social-expand', 'data-social-collapse', 'data-social-presence', 'data-social-manage-buddies', 'data-social-offline-badge', 'data-social-back', 'data-social-thread-back', 'data-social-who']) if (node.getAttribute?.(a) !== null) return `[${a}]`;
    const label = node.getAttribute?.('aria-label');
    return label ? `[aria-label="${esc(label)}"]` : null;
  }

  /** Runs a redraw; if it replaced the focused button, the keyboard goes back to its new copy. */
  function keepingFocus(draw) {
    const keep = focusSelector(document.activeElement);
    draw();
    if (keep && !dock.contains?.(document.activeElement)) dock.querySelector(keep)?.focus?.({ preventScroll: true });
  }

  /** LARGE: held while words are said in the other chat (sayIn): drawn once, after. */
  let held = false;
  function render() {
    if (held) return;
    keepingFocus(renderNow);
    rendered();
  }

  function renderNow() {
    markSeen();
    queueMicrotask?.(() => syncInset());
    dock.classList.toggle('is-open', open);
    rail.hidden = open;
    panel.hidden = !open;
    if (open) {
      renderStatus();
      renderTabs();
      renderView();
    }
    renderRail();
    publish();
  }

  // —— Actions ——
  function setOpen(next, { chosen = false, focus = null } = {}) {
    next = Boolean(next);
    if (chosen) {
      choice = next;
      writeChoice(storage, next);
    }
    if (next !== open) {
      open = next;
      if (open) log.dataset.jump = '1';
      else {
        closeDrawerMenu();
        reactUI?.closePicker();
      }
    }
    render();
    if (focus === 'tab') tablist.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true }) || log.focus({ preventScroll: true });
    else if (focus === 'log') log.focus({ preventScroll: true });
    else if (focus === 'rail') rail.querySelector('[data-social-expand]')?.focus({ preventScroll: true });
    else if (focus === 'input') input?.focus({ preventScroll: true });
  }

  /**
   * Brings a tab or a conversation to the front: a fixed tab, CHATS_TAB (the list), or any other
   * conversation, which opens in Chats. `focus` puts the keyboard on the row's tab.
   */
  function select(id, { focus = false } = {}) {
    if (id === CHATS_TAB ? !row().includes(CHATS_TAB) : !tabs.has(id)) return false;
    const changed = id !== tab;
    if (changed) {
      closeDrawerMenu();
      reactUI?.closePicker();
      thread = null;
      if (tabs.has(tab)) tabs.get(tab).newFrom = null; // I1341: read now
    }
    tab = id;
    if (id !== 'local' && typable(id)) otherChat = id;
    log.dataset.jump = '1';
    render();
    if (focus) tablist.querySelector(`[data-social-tab="${CSS.escape(rowTab())}"]`)?.focus({ preventScroll: true });
    if (changed) for (const fn of listeners) {
      try {
        fn(id);
      } catch (e) {
        console.warn('social', e);
      }
    }
    return true;
  }

  /**
   * LARGE: `fn` with `id` as the chat in front, then the one that was, drawn once after. Who takes a typed line asks
   * which chat is in front (groups-feature, player-im-feature, party), so the words go where they were typed.
   */
  function inFront(id, fn) {
    const was = { tab, thread, otherChat };
    const tell = (to) => {
      for (const l of listeners) {
        try {
          l(to);
        } catch (e) {
          console.warn('social', e);
        }
      }
    };
    held = true;
    const jump = log.dataset.jump;
    let out = false;
    try {
      tab = id;
      thread = null;
      if (id !== was.tab) tell(id);
      out = fn();
    } finally {
      // Something the words did (a command) may have opened another chat: that one stays.
      if (tab === id && (tabs.has(was.tab) || was.tab === CHATS_TAB)) {
        tab = was.tab;
        thread = was.thread;
        otherChat = was.otherChat;
        if (id !== was.tab) tell(was.tab);
        // Reading back in the chat in front, you stay where you were.
        if (!jump) delete log.dataset.jump;
      }
      held = false;
    }
    render();
    return out;
  }

  /** LARGE: says `text` in the chat `id`, open beside this one; true when somebody took the words. */
  function sayIn(id, text) {
    if (!form || !input || !canChat() || !typable(id) || !String(text || '').trim()) return false;
    const draft = input.value;
    return inFront(id, () => {
      input.value = text;
      form.requestSubmit();
      const taken = input.value !== text;
      input.value = draft;
      return taken;
    });
  }

  function trim(lines) {
    while (lines.length > LINE_LIMIT) lines.shift();
  }

  function normal(line) {
    const playerId = Number(line.playerId);
    if (online) whoAmI();
    if (playerId > 0 && !line.mine && !line.note) noteName(line.name); // I1340: a name to know after an @
    return {
      name: String(line.name || ''),
      text: String(line.text || ''),
      note: Boolean(line.note),
      mine: Boolean(line.mine),
      feat: Boolean(line.feat),
      web: line.web === true,
      at: Number(line.at) || Date.now(),
      late: line.late || 0,
      // RIGHTCLICK: who said it (their name opens their menu); 0 for a line no player said.
      playerId: Number.isFinite(playerId) && playerId > 0 ? Math.floor(playerId) : 0,
      // THREADS: a reply in a thread (it takes reactions, never a thread of its own).
      reply: Boolean(line.reply),
      // REACTIONS: the line's reaction key ('' for a line nobody can react to).
      rk: line.note ? '' : String(line.rk || ''),
      // EDITING: timestamp of last edit (ms, 0 if never edited) and any cached revisions.
      edited: Math.max(0, Math.floor(Number(line.edited)) || 0),
      revisions: Array.isArray(line.revisions) ? line.revisions : null,
    };
  }

  /**
   * W590: an IM written an hour ago and brought by a connection that had dropped looked just sent. A line that comes
   * LATE_MS or more after it was written is `late`; the first of a run of them says when (SAYS_LATE), the time lines
   * tell the rest. A computer whose clock is wrong calls every line late: the smallest of the last waits is its error.
   */
  let waits = [];
  function noteLate(l, before) {
    if (l.mine || l.own || l.note) return;
    const error = waits.length > 2 ? Math.min(...waits) : 0;
    if (Date.now() - l.at - error < LATE_MS) return;
    l.late = before?.late ? CAME_LATE : SAYS_LATE;
  }
  /** A chat's lines given again (a new connection): the ones it did not hold, newer than those it did, came now. */
  function keepLate(held, lines) {
    const had = new Map(held.filter((l) => l.rk).map((l) => [l.rk, l]));
    const newest = held.reduce((at, l) => (l.note ? at : Math.max(at, l.at)), 0);
    let before = null;
    for (const l of lines) {
      if (l.note) continue;
      const was = had.get(l.rk);
      if (was) l.late = was.late;
      else if (newest && l.at > newest) noteLate(l, before);
      before = l;
    }
  }

  /**
   * I1340: a new line that calls you by name, in a chat that is not showing and not muted, is told: at most once
   * in 20 seconds a player, so nobody can ring you all day. An IM has its own sound, and calls you anyway.
   */
  const calledAt = new Map();
  const isIm = (id) => id === 'butler' || String(id).startsWith('im:');
  function called(l, t, shown) {
    if (!onCall || !online || !t || shown || t.muted || isIm(t.id) || l.mine || l.note || !(l.playerId > 0) || !callsMe(l.text)) return;
    const now = Date.now();
    if (now - (calledAt.get(l.playerId) || 0) < 20_000) return;
    calledAt.set(l.playerId, now);
    onCall({ name: l.name, where: t.id === 'global' ? 'Global Chat' : t.id === 'local' ? 'Local' : t.label, text: withoutBoldMarks(l.text) });
  }
  /** The name an @ calls you by, once the server has said who you are (a character may be changed). */
  function whoAmI() {
    const name = globalThis.groddleRealtime?.client?.me?.name;
    if (name && name !== myName()) setMyName(name);
  }
  /** I1340: who may be called in the chat that shows: the players on this street, the buddies online, then everyone met. None solo or in an IM. */
  function callable() {
    if (!online || isIm(tab)) return [];
    whoAmI();
    const rt = globalThis.groddleRealtime;
    const near = Number(rt?.client?.here) > 0 ? streetOthers(rt.client.players, { meId: rt.client.me?.id, hidden: blocked }).map((p) => p.name) : [];
    return [...new Set([...near.filter(Boolean), ...knownNames()])];
  }

  // —— Wiring ——
  collapseBtn.setAttribute('aria-label', online ? 'Collapse the social drawer' : 'Collapse the activity log');
  collapseBtn.title = 'Collapse';
  collapseBtn.addEventListener('click', (e) => setOpen(false, { chosen: true, focus: e.detail === 0 ? 'rail' : null }));
  // G884 (#415 follow-up): the line says who is here, so it opens Local chat with Who's here open (it opened Buddies).
  presence.addEventListener('click', () => {
    whoOpen = true;
    if (!select('local', { focus: true })) render();
  });
  offBadge.addEventListener('click', () => {
    if (!select('buddies', { focus: true })) render();
    log.scrollTop = 0;
  });

  // #415 WHO'S HERE: the button opens and shuts the list (a click leaves the keyboard with the world);
  // a row opens that player's menu as a buddy row does (ContactElement.as 267-271), yours none.
  whoBtn.addEventListener('pointerdown', (e) => {
    if (e.button === 0 && !e.ctrlKey) e.preventDefault?.();
  });
  whoBtn.addEventListener('click', () => {
    whoOpen = !whoOpen;
    closeDrawerMenu();
    render();
  });
  const hereRow = (t) => {
    if (!playerMenu || whoList.hidden) return null;
    const li = t?.closest?.('[data-social-here][data-ctx]');
    return li && whoList.contains(li) ? li : null;
  };
  const openHere = (li, { at = null, keys = false } = {}) => {
    const id = Number(li.getAttribute('data-social-here')) || 0;
    const who = li.querySelector('[data-social-here-who]');
    return openPlayer(id, li.getAttribute('data-name') || '', li, {
      at,
      keys,
      opener: who || li,
      find: () => whoList.querySelector(`[data-social-here-who="${CSS.escape(String(id))}"]`),
    });
  };
  whoList.addEventListener('pointerdown', (e) => {
    if (hereRow(e.target) && e.button === 0 && !e.ctrlKey) e.preventDefault?.();
  });
  whoList.addEventListener('click', (e) => {
    const li = hereRow(e.target);
    if (!li) return;
    const keys = e.detail === 0;
    openHere(li, { at: keys ? null : { x: e.clientX, y: e.clientY }, keys });
  });
  bindContextTrigger(whoList, {
    rowOf: hereRow,
    isOpenFor: (li) => Boolean(contextMenu?.()?.isOpenFor?.(`player:${Number(li.getAttribute('data-social-here')) || 0}`)),
    open: (li, { at, keys }) => openHere(li, { at, keys }),
    longPress: true,
  });

  /** Back from a conversation to the Chats list; `focus` puts the keyboard on its row there. */
  function back({ focus = false } = {}) {
    const from = openChat();
    if (!from) return false;
    select(CHATS_TAB);
    if (focus) (log.querySelector(`[data-social-chat="${CSS.escape(from)}"]`) || log.querySelector('[data-social-chat]') || log)?.focus?.({ preventScroll: true });
    return true;
  }
  /** THREADS: opens a line's thread in place of its conversation; `focus` puts the keyboard in the input. */
  function openThread(chatId, tk, { focus = false, parent = null } = {}) {
    const t = tabs.get(chatId);
    if (!online || !t || !t.threads || !threader || !tk) return false;
    if (tab !== chatId) select(chatId);
    const st = storeOf(tk);
    if (parent) st.parent = normal(parent);
    else if (!st.parent) st.parent = t.lines.find((l) => l.rk === tk) || null;
    // R5: a refused reply's words come back into the box with its refusal and the Global button.
    if (!st.offer) st.note = '';
    else if (input && !input.value) input.value = st.offer;
    st.loading = !st.loaded;
    // I1305: where you were in the conversation, so Back returns there: the line's place in the log, or its end.
    const from = thread?.chat === chatId ? thread.from : lineTop(tk);
    thread = { chat: chatId, tk, from };
    closeDrawerMenu();
    reactUI?.closePicker();
    log.dataset.jump = '1';
    render();
    try {
      threader.load?.(chatId, tk);
    } catch (e) {
      console.warn('social', e);
    }
    if (focus) input?.focus?.({ preventScroll: true });
    return true;
  }
  /** How far under the top of the log a line with a thread shows, or null with the log at its end (or without the line). */
  function lineTop(tk) {
    if (log.scrollHeight - log.scrollTop - log.clientHeight <= 24) return null;
    const line = log.querySelector(`[data-thread-reply="${CSS.escape(tk)}"]`)?.closest('.social-msg');
    return line ? line.getBoundingClientRect().top - log.getBoundingClientRect().top : null;
  }
  /** Back from a thread to its conversation; `focus` puts the keyboard on the line's thread button. */
  function closeThread({ focus = false } = {}) {
    if (!thread) return false;
    const { tk, from } = thread;
    thread = null;
    log.dataset.jump = '1';
    render();
    if (Number.isFinite(from)) {
      log.scrollTop = 0;
      const now = lineTop(tk);
      if (Number.isFinite(now)) log.scrollTop = now - from;
      else log.scrollTop = log.scrollHeight;
      logEnd.note();
    }
    if (focus) {
      const bar = log.querySelector(`[data-thread-open="${CSS.escape(tk)}"]`);
      (bar && !bar.hidden ? bar : log.querySelector(`[data-thread-reply="${CSS.escape(tk)}"]`) || log)?.focus?.({ preventScroll: true });
    }
    return true;
  }
  threadBack.addEventListener('pointerdown', (e) => e.preventDefault?.());
  threadBack.addEventListener('click', () => closeThread({ focus: document.activeElement === threadBack }));
  backBtn.addEventListener('pointerdown', (e) => e.preventDefault?.());
  backBtn.addEventListener('click', () => back({ focus: document.activeElement === backBtn }));

  // The Chats list: Up and Down (Home, End) move between its rows; Enter opens one (a button).
  log.addEventListener('keydown', (e) => {
    if (current().kind !== 'chats' || e.target?.getAttribute?.('data-social-chat') == null) return;
    const rows = log.querySelectorAll('[data-social-chat]');
    const i = rows.indexOf ? rows.indexOf(e.target) : [...rows].indexOf(e.target);
    let to = -1;
    if (e.key === 'ArrowDown') to = Math.min(rows.length - 1, i + 1);
    else if (e.key === 'ArrowUp') to = Math.max(0, i - 1);
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = rows.length - 1;
    if (to < 0) return;
    e.preventDefault();
    rows[to]?.focus?.({ preventScroll: false });
  });

  // RIGHTCLICK: a buddy row's menu (the Buddies tab): a click on the row (not on a chip), a
  // right-click anywhere on it, a long press on touch, Enter or Shift+F10 on its name.
  const buddyRow = (t) => {
    if (!playerMenu || current().kind !== 'buddies') return null;
    const li = t?.closest?.('[data-social-buddy]');
    return li && log.contains(li) ? li : null;
  };
  const openBuddy = (li, { at = null, keys = false } = {}) => {
    const id = Number(li.getAttribute('data-social-buddy')) || 0;
    const who = li.querySelector('[data-social-buddy-who]');
    return openPlayer(id, li.getAttribute('data-name') || '', li, {
      at,
      keys,
      opener: who || li,
      find: () => log.querySelector(`[data-social-buddy-who="${CSS.escape(String(id))}"]`),
    });
  };
  // Selecting words in the log (or clicking them) leaves the arrow keys with the avatar; the selection stays.
  pressLeavesKeys(log, { doc: document });
  log.addEventListener('pointerdown', (e) => {
    // As the tabs: a press on the row does not take the keyboard (the chips are their own).
    if (buddyRow(e.target) && !e.target?.closest?.('.social-chip') && e.button === 0 && !e.ctrlKey) e.preventDefault?.();
  });
  log.addEventListener('click', (e) => {
    const li = buddyRow(e.target);
    if (!li || e.target?.closest?.('.social-chip')) return;
    const keys = e.detail === 0;
    openBuddy(li, { at: keys ? null : { x: e.clientX, y: e.clientY }, keys });
  });
  bindContextTrigger(log, {
    rowOf: buddyRow,
    isOpenFor: (li) => Boolean(contextMenu?.()?.isOpenFor?.(`player:${Number(li.getAttribute('data-social-buddy')) || 0}`)),
    open: (li, { at, keys }) => openBuddy(li, { at, keys }),
    longPress: true,
  });

  // RIGHTCLICK: a Chats row's menu (right-click, long press, Shift+F10 or the Menu key on it).
  const chatRow = (t) => {
    if (current().kind !== 'chats') return null;
    const b = t?.closest?.('[data-social-chat]');
    return b && log.contains(b) && tabs.has(b.getAttribute('data-social-chat')) ? b : null;
  };
  /** The head buttons a conversation shows over its lines, as rows (each presses its button). */
  // groupadmin: a group's Manage (Menu > Groups at that group) after Who is here.
  const HEAD_ACTIONS = ['[data-groups-who]', '[data-groups-manage]', '[data-groups-close-chat]', '[data-party-leave]', '[data-im-close]'];
  function headRows(t) {
    const out = [];
    for (const sel of HEAD_ACTIONS) {
      const btn = t.header?.querySelector?.(sel);
      if (!btn || btn.hidden || btn.disabled) continue;
      const label = String(btn.textContent || '').trim();
      if (!label) continue;
      const who = sel === '[data-groups-who]';
      out.push({
        id: sel.slice(1, -1),
        label,
        tip: btn.title || btn.getAttribute('aria-label') || '',
        focusBack: false,
        // Who is here answers in the conversation: open it first, so the answer shows.
        run: () => {
          if (who) select(t.id);
          btn.click();
        },
      });
    }
    return out;
  }
  /** The chat of a row in the Chats list. */
  const chatIdOf = (row) => row.getAttribute('data-social-chat');
  function openChatMenu(row, { at = null, keys = false } = {}) {
    const id = chatIdOf(row);
    const t = tabs.get(id);
    if (!t) return false;
    const find = () => (row.isConnected ? row : dock.querySelector(`[data-social-chat="${CSS.escape(id)}"]`));
    const openRow = {
      id: 'open',
      label: 'Open',
      tip: `Shows ${t.label} here.`,
      focusBack: false,
      run: () => {
        select(id);
        // Opened from the keys, the keys go in as Enter on the row sends them.
        if (keys) (current().compose && !compose.hidden ? input : log)?.focus?.({ preventScroll: true });
      },
    };
    const im = /^im:(\d+)$/.exec(id);
    if (im && playerMenu) {
      return openPlayer(Number(im[1]), t.label, row, { at, keys, find, before: [openRow], after: headRows(t), omit: [IM_VERB_ID] });
    }
    const menu = contextMenu?.();
    if (!menu) return false;
    const opened = menu.open({
      title: t.label,
      rows: [openRow, ...headRows(t)],
      at,
      anchor: row,
      keys,
      opener: row,
      findOpener: find,
      owner: `chat:${id}`,
      onPick: (rowId, { row: picked }) => picked?.run?.(),
    });
    if (opened) drawerMenu = `chat:${id}`;
    return opened;
  }
  /**
   * The "…" of a conversation's head (Austin 2026-12-30: Slow mode, Mute and Close took a second row over the chat): a menu of the
   * head's buttons marked data-head-more, which style.css keeps out of the row. Each row presses its button, so a button's words,
   * its tip and whether it is there at all stay the button's own.
   */
  function openHeadMenu(id, opener, { keys = false } = {}) {
    const t = tabs.get(id);
    const menu = contextMenu?.();
    if (!t || !menu) return false;
    const rows = [...(t.header?.querySelectorAll?.('[data-head-more]') || [])]
      .filter((b) => !b.hidden && !b.disabled)
      .map((b) => ({ id: b.getAttribute('data-head-more'), label: String(b.textContent || '').trim(), tip: b.title || '', focusBack: false, run: () => b.click() }));
    if (!rows.length) return false;
    // Under the button, so it and the row's other buttons stay in sight.
    const r = opener.getBoundingClientRect?.();
    const opened = menu.open({
      title: t.label,
      rows,
      anchor: r ? { right: r.left - 6, top: r.bottom + 4 } : opener,
      keys,
      opener,
      findOpener: () => (opener.isConnected ? opener : null),
      owner: `head:${id}`,
      onPick: (rowId, { row: picked }) => picked?.run?.(),
    });
    if (opened) drawerMenu = `head:${id}`;
    return opened;
  }
  const chatMenuOf = (rowOf) => ({
    rowOf,
    isOpenFor: (row) => {
      const id = chatIdOf(row);
      const im = /^im:(\d+)$/.exec(id);
      return Boolean(contextMenu?.()?.isOpenFor?.(im ? `player:${im[1]}` : `chat:${id}`));
    },
    open: (row, { at, keys }) => openChatMenu(row, { at, keys }),
    longPress: true,
  });
  bindContextTrigger(log, chatMenuOf(chatRow));

  // Tabs: arrow keys move along the row (the ARIA tabs pattern), Home and End to the ends, only
  // while a tab has the keyboard (Tab or Shift+Tab to it; a click does not take it), and the row
  // shows a ring meanwhile. Escape hands the keys back to the game, as the client's Tab cycle let go
  // of a chat (RightSideView.as focusCycle 134-168); its arrow keys were the avatar's otherwise.
  tablist.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.target?.blur?.();
      return;
    }
    const all = row();
    const i = all.indexOf(rowTab());
    let to = -1;
    if (e.key === 'ArrowRight') to = (i + 1) % all.length;
    else if (e.key === 'ArrowLeft') to = (i - 1 + all.length) % all.length;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = all.length - 1;
    if (to < 0) return;
    e.preventDefault();
    // Onto Chats from another tab: the list (a conversation you left open there is a click away).
    select(all[to], { focus: true });
  });

  // #223: the Activity search. The glass opens the box (the caret in it) or, open, clears and closes it;
  // typing filters the log; Esc clears and closes it and gives the keys back to the game.
  function shutFind() {
    findOpen = false;
    findFor = '';
    chatFound = null;
    findInput.value = '';
    delete log.dataset.socialFind;
  }
  findBtn.addEventListener('click', () => {
    if (findOpen) {
      shutFind();
      render();
      return;
    }
    findOpen = true;
    findFor = current().id;
    render();
    findInput.focus?.({ preventScroll: true });
  });
  findInput.addEventListener('input', () => {
    if (current().kind !== 'activity') return;
    log.dataset.jump = '1';
    render();
  });
  findInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing && chatSearchKey(current().id)) {
      e.preventDefault?.();
      e.stopPropagation();
      askChat();
      return;
    }
    if (e.key !== 'Escape') return;
    e.preventDefault?.();
    e.stopPropagation();
    shutFind();
    log.dataset.jump = '1';
    render();
    findInput.blur?.();
    findBtn.blur?.();
  });

  // Keys pressed in the drawer stay in it (a focused tab or button never walks the avatar),
  // except Escape, which the game's own handlers see: in a conversation opened from Chats,
  // Escape first goes back to the list (the keyboard on its row), and from there gives the keys back.
  dock.addEventListener('keydown', (e) => {
    if ((e.target === input || (round && e.target === log)) && chatTabKey(e)) return;
    if (e.key === 'Escape') {
      if (tablist.contains?.(e.target)) return;
      if (thread && panel.contains?.(e.target)) {
        e.preventDefault?.();
        e.stopPropagation();
        closeThread({ focus: true });
        return;
      }
      if (openChat() && panel.contains?.(e.target)) {
        e.preventDefault?.();
        e.stopPropagation();
        back({ focus: true });
        return;
      }
      if (e.target?.getAttribute?.('data-social-chat') != null) e.target.blur?.();
      return;
    }
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target?.matches?.('input, textarea, select, [contenteditable="true"]')) {
      e.preventDefault();
      slashKey();
    }
    e.stopPropagation();
  });

  // Report #230: a long line growing the box shrank the log above it, and the newest lines
  // slid out of sight under it. A log that was at its end (the last scroll left it there) stays there
  // whenever its height changes: the box growing or shrinking, the window or the drawer resized.
  // #400 (iPhone, upright and sideways): replying, the keyboard came up and the log jumped to its
  // oldest lines. The view shrinking for the keyboard rebuilt the log's box, its scroll went back to the
  // top, and that scroll counted as the player's, so the log no longer kept to its end. A scroll that
  // comes with a new log height is the layout's, never the player's: a log at its end goes back there.
  // The keyboard's own steps (the visual viewport) and the box taking focus keep it there too.
  globalThis.visualViewport?.addEventListener?.('resize', logEnd.keep);
  input?.addEventListener('focus', () => {
    logEnd.keep();
    globalThis.requestAnimationFrame?.(logEnd.keep);
  });

  // The box wraps and grows up to eight lines, or two fifths of the drawer (js/ui/chat-input.js); Enter
  // sends, Shift+Enter (a button on a touch keyboard) starts a new line. Up and Down walk
  // back through what you said from its first or last line, never over words you have not sent.
  if (input) {
    // I449: the commands over the box as you type "/" (its keys are asked before the box's own).
    bindCommandList(input, { form });
    // I1339, I1340: the pictures over the box after ":", the players after "@".
    bindChatPicker(input, { form, names: callable });
    bindChatInput(input, {
      form,
      room: () => (dock.clientHeight || 0) * 0.4,
      onHistory(key) {
        if (!history.may(input.value)) return false;
        if (key === 'ArrowUp') {
          const prev = history.up();
          if (prev === null) return false;
          input.value = prev;
          requestAnimationFrame?.(() => input.setSelectionRange?.(input.value.length, input.value.length));
          return true;
        }
        const next = history.down();
        if (next === null) return false;
        input.value = next;
        return true;
      },
    });
    newLineButton(input, { before: sendBtn });
    // After bindChatInput's own input listener, which has fitted the box (and so the log) by now.
    input.addEventListener('input', logEnd.keep);
    input.addEventListener('input', () => typing?.typed(tab, input.value));
  }
  // Before every other submit handler (they listen on the form or on this dock later):
  // keep the line for Up, and send a Party tab's line to the party (/p, party-feature).
  dock.addEventListener('submit', (e) => {
    if (e.target !== form || !input) return;
    let text = String(input.value || '');
    history.push(text);
    typing?.sent(tab);
    // I587: "/spoiler words" is the words covered.
    const covered = spoilerCommand(text);
    if (covered !== null) {
      if (!covered) {
        e.preventDefault?.();
        e.stopImmediatePropagation?.();
        return;
      }
      text = covered;
      input.value = covered;
    }
    // I1342: something said while a search shows: back to the chat, where it lands.
    if (findOpen && text.trim() && chatSearchKey(tab)) {
      shutFind();
      log.dataset.jump = '1';
      render();
    }
    // THREADS: a thread open in place: the words are a reply there (slash commands stay the game's).
    if (thread && threader && thread.chat === tab && text.trim() && !text.trim().startsWith('/')) {
      e.preventDefault?.();
      e.stopImmediatePropagation?.();
      e.stopPropagation?.();
      input.value = '';
      const { chat, tk } = thread;
      // R5: the words are kept until the server takes the reply; a refusal gives them back.
      const st = storeOf(tk);
      st.sending = text;
      st.offer = '';
      st.note = '';
      let sent = false;
      try {
        sent = Boolean(threader.send(chat, tk, text));
      } catch (err) {
        console.warn('social', err);
      }
      if (!sent) {
        st.sending = '';
        st.note = THREAD_TEXT.offline;
        if (!input.value) input.value = text;
        render();
      }
      return;
    }
    const t = current();
    if (t.prefix && text.trim() && !text.trim().startsWith('/')) input.value = `${t.prefix}${text.trim()}`;
  }, true);

  /** Shows the input (a tab that has one, the drawer open), for whatever is about to type in it. */
  function revealInput({ chosen = false } = {}) {
    if (!form) return false;
    if (online && (!current().compose || current().live === false)) select(tabs.has('local') ? 'local' : 'activity');
    if (!open) setOpen(true, { chosen });
    return true;
  }

  /** Opens the drawer and puts the keyboard in the input (a player's IM, the Feat panel). */
  function focusInput() {
    if (!form || !canChat()) return false;
    revealInput({ chosen: true });
    input?.focus({ preventScroll: true });
    return true;
  }

  /** A skin's own Local field for the / key (Classic's Local Chat / Activity pane under another chat), or null. */
  let skinField = () => null;
  /** LARGE: a chat's own box where it is the one beside this one, or null. */
  const besideBox = (id) => (beside.id === id && beside.box?.isConnected && !beside.box.disabled && beside.box.getClientRects?.().length ? beside.box : null);
  const slashField = () => skinField() || besideBox('local');
  /**
   * #1197: the / key opens Local with the keyboard in its box and the slash typed, ready for a
   * command, as the client did (RightSideView.as 120-133: local_chat.focus(), and the key's own
   * slash landed in the box). Solo, Local is the Activity tab's box. A thread or another chat
   * gives way to Local; a skin with its own Local field (Classic, under another chat) takes it.
   */
  function slashKey() {
    if (!form || !canChat()) return false;
    let box = slashField();
    if (!box) {
      if (online && tabs.has('local')) select('local');
      revealInput({ chosen: true });
      box = input;
    }
    if (!box) return false;
    box.focus?.({ preventScroll: true });
    putSlash(box);
    return true;
  }

  /** Where Tab's round is: { stops, at, opened } (`opened`: Tab opened the drawer, so going back to the game closes it), or null. */
  let round = null;

  /** A chat with a box to type in now. */
  function typable(id) {
    const t = tabs.get(id);
    return Boolean(t) && t.kind === 'chat' && t.compose !== false && t.live !== false;
  }

  /**
   * The chats Tab goes through, first to last: the one in front, then the other: Local, or from Local the last one you
   * had open (Glitch showed the two at once and went Local, then the open chat). A skin with a Local field of its own under
   * another chat (Classic) goes as Glitch did. Solo has the one box.
   */
  function chatStops() {
    if (!online) return ['box'];
    const front = typable(tab) ? tab : '';
    if (slashField()) return ['local-field', ...(front ? [front] : [])];
    if (front && front !== 'local') return [front, 'local'];
    // Global waits to be joined until it is picked: it is still a stop (goToStop waits for its box).
    const other = typable(otherChat) ? otherChat : tabs.has('global') ? 'global' : '';
    return ['local', ...(other ? [other] : [])];
  }

  function goToStop(id) {
    let box = id === 'local-field' ? slashField() : besideBox(id);
    if (!box) {
      if (online && tab !== id) select(tabs.has(id) ? id : 'local');
      if (!open) setOpen(true);
      box = input;
      if (id === 'global' && !typable(id)) {
        log.focus?.({ preventScroll: true });
        joinThenType(id, 30);
        return true;
      }
    }
    if (!box || box.disabled) return false;
    box.focus?.({ preventScroll: true });
    return true;
  }

  /** Picking Global joins it, a moment away: the box takes the keyboard once it can be typed in, if you are still there. */
  function joinThenType(id, tries) {
    if (!round || tab !== id || !dock.contains?.(document.activeElement)) return;
    if (typable(id) && !input.disabled) input.focus?.({ preventScroll: true });
    else if (tries > 0) setTimeout(() => joinThenType(id, tries - 1), 100);
  }

  /**
   * #2014: Tab's round, from the game (`from` 'world') or from a chat box ('box'): true when it moved the keyboard.
   * A box clicked into is the first stop of its own round.
   */
  function chatCycle(from) {
    if (!form || !canChat()) return false;
    if (from === 'world') {
      round = { stops: chatStops(), at: 0, opened: !open };
      return goToStop(round.stops[0]);
    }
    if (!round) round = { stops: chatStops(), at: 0, opened: false };
    round.at += 1;
    while (round.at < round.stops.length) {
      if (goToStop(round.stops[round.at])) return true;
      round.at += 1;
    }
    const { opened } = round;
    round = null;
    if (opened) setOpen(false);
    document.activeElement?.blur?.();
    document.querySelector?.(WORLD_SELECTOR)?.focus?.({ preventScroll: true });
    return true;
  }

  /** A plain Tab, not one a menu or a word list took. */
  const isTabKey = (e) => e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && !e.defaultPrevented && !e.isComposing;

  /** Tab in a chat box (the drawer's, or a skin's own Local field): true when it was taken. */
  function chatTabKey(e) {
    if (!isTabKey(e) || !chatCycle('box')) return false;
    e.preventDefault();
    e.stopPropagation?.();
    return true;
  }

  /** The game has the keyboard: nothing focused, or its canvas, and no window over it that keeps the keys. */
  function worldHasKeys(target) {
    if (target && target !== document.body && !target.matches?.(WORLD_SELECTOR)) return false;
    return ![...(document.querySelectorAll?.('[aria-modal="true"], dialog[open]') || [])].some((w) => !w.hidden && w.getClientRects?.().length);
  }

  globalThis.addEventListener?.('keydown', (e) => {
    if (!isTabKey(e) || !tabToChat() || !worldHasKeys(e.target) || !chatCycle('world')) return;
    e.preventDefault();
  });

  globalThis.addEventListener?.('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    if (e.target?.matches?.('input, textarea, select, [contenteditable="true"]')) return;
    if (!slashKey()) return;
    e.preventDefault();
  });

  // Clicked away, Esc, a window opened: the next Tab starts a round of its own.
  dock.addEventListener('focusout', () => {
    if (round) setTimeout(() => { if (round && !dock.contains?.(document.activeElement)) round = null; }, 0);
  });

  // Until the player chooses, the window's width decides.
  globalThis.addEventListener?.('resize', () => {
    if (document.documentElement?.dataset?.socialBig) return; // LARGE: open, whatever the window's width says
    const want = choice === null ? startsOpen(width(), height(), null) : open;
    if (want !== open) setOpen(want);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) render();
  });

  // Under the top bar: wherever it ends (a bar over the world or above it).
  let laidAt = -Infinity;
  function layout(force = false) {
    const t = performance.now();
    if (!force && t - laidAt < 500) return;
    laidAt = t;
    const bar = document.querySelector('.top-bar');
    const rr = root.getBoundingClientRect();
    const br = bar?.getBoundingClientRect();
    const top = Math.max(8, br && br.height ? Math.round(br.bottom - rr.top + 6) : 8);
    const v = `${top}px`;
    if (root.style.getPropertyValue('--social-top') !== v) root.style.setProperty('--social-top', v);
    syncInset();
  }

  /**
   * --inset-r on the root: the width the drawer takes on the right plus its gap (316 px open,
   * 60 px as the rail, 0 hidden), so things that centre in the free width (the one-row pack, as
   * in the mock) keep clear of it. The token block defaults it (and --inset-l) to 0.
   */
  function insetNow() {
    if (typeof dock.checkVisibility === 'function' && !dock.checkVisibility({ visibilityProperty: true })) return { left: 0, right: 0 };
    const r = dock.getBoundingClientRect();
    const rr = root.getBoundingClientRect();
    // Only a drawer on the right edge (a skin's stylesheet that has not loaded leaves it elsewhere),
    // and not one beside the world (the Classic skin's chat column, css/classic.css).
    if (!r.width || !r.height || r.left < rr.left + rr.width / 2 || r.left >= rr.right - 1) return { left: 0, right: 0 };
    // The width it is going to (not one caught halfway through the open or close transition).
    let w = r.width;
    try {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const css = cssLengthPx(getComputedStyle(dock).getPropertyValue(open ? '--drawer-w' : '--rail-w'), rem);
      w = css > 0 ? css : open ? 300 : 44;
    } catch {
      /* no computed style (tests): the measured width */
    }
    return { left: 0, right: Math.max(0, Math.round(rr.right - r.right + w + 8)) };
  }

  function syncInset() {
    const v = `${insetNow().right}px`;
    if (root.style.getPropertyValue('--inset-r') !== v) root.style.setProperty('--inset-r', v);
  }
  layout(true);
  globalThis.addEventListener?.('resize', () => layout(true));
  // The row's width changes as the drawer opens (it grows from the rail): fit the tabs again then.
  if (typeof globalThis.ResizeObserver === 'function') {
    let lastW = -1;
    new globalThis.ResizeObserver(() => {
      const w = tablist.clientWidth || 0;
      if (w === lastW) return;
      lastW = w;
      fitTabs();
    }).observe(tablist);
  }
  // STARTCARD: the loading card hides the drawer (body.is-booting, visibility), so the inset measured
  // under it is 0; measure again once the game is uncovered, so the start card and the pack centre
  // clear of a drawer that opens with the window.
  const body = document.body;
  if (body?.classList?.contains('is-booting') && typeof MutationObserver === 'function') {
    const uncovered = new MutationObserver(() => {
      if (body.classList.contains('is-booting')) return;
      uncovered.disconnect();
      syncInset();
    });
    uncovered.observe(body, { attributes: true, attributeFilter: ['class'] });
  }

  // The street's name in the input's hint follows the street.
  const streetEl = document.getElementById('street-name');
  if (streetEl && typeof MutationObserver === 'function') {
    new MutationObserver(() => {
      if (open && current().compose) renderView();
    }).observe(streetEl, { childList: true, characterData: true, subtree: true });
  }

  const api = {
    root: dock,
    statusSlot,
    get mode() {
      return online ? 'online' : 'solo';
    },
    /** The tab selected in the row (chats while a conversation is open there). */
    get tab() {
      return rowTab();
    },
    /** The conversation open in Chats, or ''. */
    get chat() {
      return openChat();
    },
    /** What the view shows: the open conversation, else the tab. */
    get showing() {
      return tab;
    },
    /** The tab row. */
    get tabs() {
      return row();
    },
    /** The Chats list's conversations, in its order. */
    get chats() {
      return listed().flatMap((sec) => sec.rows.map((r) => r.id));
    },
    /** The Chats list as drawn: [{ id, title, rows: [{ id, label, note, unread, last }] }]. */
    chatList: () => listed().map((sec) => ({ id: sec.id, title: sec.title, rows: sec.rows.map(({ t }) => ({ id: t.id, label: t.label, note: noteOf(t), unread: t.unread, muted: t.muted, last: lastLineText(t.lines, { label: t.label, section: t.section }) })) })),
    /** Back from a conversation to the Chats list. */
    back: (opts) => back(opts),
    isOpen: () => open,
    canChat: () => Boolean(canChat()),
    isDragging: () => Boolean(isDragging?.()),
    open: (opts = {}) => setOpen(true, { chosen: true, ...opts }),
    close: (opts = {}) => setOpen(false, { chosen: true, ...opts }),
    toggle: () => setOpen(!open, { chosen: true }),
    /** Opens or closes it without keeping that as the player's choice (the Classic skin's column). */
    present: (next) => setOpen(next),
    /** Back to the player's own choice, or the default for the window (leaving the Classic skin). */
    restore: () => setOpen(startsOpen(width(), height(), choice)),
    select,
    focusInput,
    /** #1197: what the / key does (Local, the box focused, the slash typed). */
    slashKey,
    /** #2014: Tab in a skin's own Local field (Classic's lower pane): the drawer's round goes on from it. */
    chatTabKey,
    /** A skin's own Local field for the / key while it shows one (Classic under another chat): fn() -> field or null. */
    /** I1340: who may be called after an @ in the chat that shows (a skin's own box). */
    callable,
    setSlashField: (fn) => { skinField = typeof fn === 'function' ? fn : () => null; },
    /** LARGE (js/ui/social-big.js): the chat open beside this one and its box; '' for none. */
    beside(id = '', box = null) {
      const was = beside.id;
      beside = { id: tabs.has(id) ? id : '', box };
      dock.classList.toggle('has-beside', Boolean(beside.id));
      if (beside.id !== was) render();
    },
    sayIn,
    /** LARGE: words are being said in the other chat, which stands in front only for them. */
    get saying() { return held; },
    /** LARGE: as picking the tab and coming straight back: Global Chat is joined so. */
    join: (id) => tabs.has(id) && inFront(id, () => true),
    /** LARGE: a chat you can type in now. */
    typable,
    /** LARGE: a chat's round picture, and a player's. */
    chatPicture: (id) => (tabs.has(id) ? chatAvatar(tabs.get(id)) : null),
    playerPicture: (o, opts) => buddyFaces.avatar({ ...o, face: o.id > 0 ? buddyFaceUrl(o.id) : '' }, opts),
    /** LARGE: a player's menu from a row outside the log. */
    openPlayer,
    /** LARGE: a Chats row's menu on rows drawn elsewhere (`node`), as in the Chats list. */
    bindChatRows: (node) => bindContextTrigger(node, chatMenuOf((t) => {
      const b = t?.closest?.('[data-social-chat]');
      return b && node.contains(b) && isConversation(b.getAttribute('data-social-chat')) ? b : null;
    })),
    presence: () => presenceData(),
    /** Opens the drawer on a tab with the input (the Feat panel's Gather fills it in), without keeping that as the player's choice. */
    revealInput: () => revealInput(),
    /** A tab's unread count (chats: the total of its conversations). */
    unread: (id) => (id === CHATS_TAB ? unreadOf(CHATS_VIEW) : tabs.has(id) ? unreadOf(tabs.get(id)) : 0),
    /**
     * Makes or changes a conversation: { label, header, prefix, placeholder, inputLabel, order, empty,
     * section (private|groups|channels), note (by its name in the list), initial (in its circle) }.
     * Local and Global are tabs; anything else is in Chats.
     */
    channel(id, opts = {}) {
      if (id === 'activity' || id === 'buddies' || id === CHATS_TAB) return false;
      const { label, ...rest } = opts;
      // Global's row label stays "Global" (TAB_LABELS); its name is Global Chat.
      addTab(id, { order: id === 'local' ? ORDER.local : id === 'global' ? ORDER.global : id === 'party' ? ORDER.party : ORDER.channel, icon: id === 'party' ? 'party' : id === 'global' ? 'channel' : 'local', ...rest, ...(label ? { label } : {}), live: true });
      render();
      return true;
    },
    /** Takes a conversation away (a party that ended, a chat closed); Global stays as a tab, waiting. */
    drop(id) {
      if (id === 'activity' || id === 'local' || id === 'buddies' || !tabs.has(id)) return false;
      const was = tab === id;
      if (thread?.chat === id) thread = null;
      if (id === 'global') {
        const g = tabs.get('global');
        Object.assign(g, { lines: [], unread: 0, header: null, live: false, empty: GLOBAL_WAIT });
      } else tabs.delete(id);
      // A conversation closed while open goes back to the list; Global (a tab) to Local.
      if (was) select(id === 'global' ? 'local' : online ? CHATS_TAB : 'activity');
      else render();
      return true;
    },
    has: (id) => tabs.has(id),
    /** A line for a tab: { name, text, note, mine, feat, at }. */
    push(id, line) {
      const t = tabs.get(id);
      if (!t || t.kind !== 'chat') return false;
      const l = normal(line);
      if (Number(line.at) > 0) {
        waits = [...waits.slice(-9), Date.now() - l.at];
        noteLate(l, t.lines.findLast((x) => !x.note));
      }
      t.lines.push(l);
      if (t.lines.length > LINE_LIMIT && !readingBack(id)) t.all = false;
      if (!t.all) trim(t.lines);
      // A server note (the roster line on joining, "X has joined") is not news: only a player's line counts.
      if (!l.mine && !l.note && !visible(id)) t.unread += 1;
      called(l, t, visible(id));
      if (l.mine && !l.note) {
        t.newFrom = null;
        saidOwn(id);
      }
      render();
      return true;
    },
    /**
     * THREADS: online only (null solo). connect({ send(chat, tk, text) -> bool, load(chat, tk) }) (null
     * turns them off); summary(tk, { n, last }); setReplies(tk, lines) (all of them, loaded); addReplies(tk,
     * lines) (merged in); push(tk, line, summary?) (one new reply); note(tk, text) (a refusal or a failed
     * load, shown in the thread); open(chat, tk, { focus, parent }) / close(); current ({ chat, tk } or
     * null); get(tk) ({ n, last, replies, loaded }).
     */
    threads: online ? {
      connect(t) {
        threader = t && typeof t.send === 'function' ? t : null;
        if (!threader) thread = null;
        render();
      },
      summary(tk, sum) {
        const k = String(tk || '');
        if (!k) return false;
        const st = storeOf(k);
        const s = normalSummary(sum);
        st.n = s ? Math.max(s.n, st.replies.length) : st.replies.length;
        st.last = s?.last || st.last;
        updateThread(k);
        return true;
      },
      setReplies(tk, lines = [], { loaded = true } = {}) {
        const k = String(tk || '');
        if (!k) return false;
        const st = storeOf(k);
        st.replies = mergeReplies([], (lines || []).map((l) => normal({ ...l, reply: true })));
        st.loaded = st.loaded || loaded;
        st.loading = false;
        if (st.replies.length >= st.n) {
          st.n = st.replies.length;
          const last = st.replies[st.replies.length - 1];
          st.last = last ? { id: last.playerId, name: last.name } : null;
        }
        updateThread(k);
        if (thread?.tk === k) render();
        else publish();
        return true;
      },
      addReplies(tk, lines = []) {
        const k = String(tk || '');
        if (!k) return false;
        const st = storeOf(k);
        return api.threads.setReplies(k, [...st.replies, ...(lines || [])], { loaded: st.loaded });
      },
      push(tk, line, sum = null) {
        const k = String(tk || '');
        if (!k || !line) return false;
        const st = storeOf(k);
        const had = st.replies.length;
        st.replies = mergeReplies(st.replies, [normal({ ...line, reply: true })]);
        const added = st.replies.length > had;
        const reply = normal(line);
        // line.chat: the chat the thread is in (chat-threads-feature; none for an IM's).
        if (added) called(reply, tabs.get(String(line.chat || '')), thread?.tk === k && open && !document.hidden);
        const s = normalSummary(sum);
        if (s) {
          st.n = Math.max(s.n, st.replies.length);
          st.last = s.last;
        } else if (added) {
          st.n = Math.max(st.n + 1, st.replies.length);
          const l = normal(line);
          st.last = { id: l.playerId, name: l.name };
        }
        updateThread(k);
        if (thread?.tk === k) {
          const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
          if (atEnd || (added && line.mine)) log.dataset.jump = '1';
          render();
        } else publish();
        return added;
      },
      note(tk, text) {
        const k = String(tk || '');
        if (!k) return false;
        const st = storeOf(k);
        st.note = String(text || '');
        st.loading = false;
        if (thread?.tk === k) render();
        return true;
      },
      /** R5: the server took the reply sent last in this thread (its thread_said came back). */
      accepted(tk) {
        const st = threadStore.get(String(tk || ''));
        if (!st?.sending) return false;
        st.sending = '';
        return true;
      },
      /**
       * R5: the server refused the reply sent last in this thread: its words go back in the box (the
       * thread open, the box empty), with the refusal; `old` (its line is not there to reply to) adds
       * the "Send in Global instead" button. Null message: only the words come back (slow down).
       */
      refused(tk, message, { old = false } = {}) {
        const k = String(tk || '');
        const st = threadStore.get(k);
        if (!st?.sending) return false;
        const text = st.sending;
        st.sending = '';
        if (message) st.note = String(message);
        st.offer = old ? text : '';
        st.loading = false;
        if (thread?.tk === k && input && !input.value) input.value = text;
        if (thread?.tk === k) render();
        return true;
      },
      /** R5: whether a reply's words wait on the server (the tk, or '' for none). */
      get sending() {
        for (const [k, st] of threadStore) if (st.sending) return k;
        return '';
      },
      open: (chat, tk, opts) => openThread(chat, String(tk || ''), opts),
      close: (opts) => closeThread(opts),
      get current() {
        return thread ? { ...thread } : null;
      },
      get(tk) {
        const st = threadStore.get(String(tk || ''));
        return st ? { n: st.n, last: st.last ? { ...st.last } : null, replies: st.replies.map((l) => ({ ...l })), loaded: st.loaded } : null;
      },
    } : null,
    /** A tab's lines all at once (a channel's history on joining). */
    /** The "…" of a channel's head: its less used buttons as a menu (openHeadMenu). */
    headMenu: openHeadMenu,
    /** Whether this press just shut the drawer's menu (its opener then leaves it shut). */
    menuShutBy: (at) => contextMenu?.()?.closedByPressAt?.() === at,
    setLines(id, lines = [], { all } = {}) {
      const t = tabs.get(id);
      if (!t || t.kind !== 'chat') return false;
      if (all !== undefined) t.all = all;
      const held = t.lines;
      t.lines = lines.map(normal);
      keepLate(held, t.lines);
      if (!t.all) trim(t.lines);
      render();
      return true;
    },
    readingBack,
    /** A conversation's unread count as its owner knows it (an IM's kept on the server); none while it shows. */
    setUnread(id, n) {
      const t = tabs.get(id);
      if (!t || t.kind !== 'chat') return false;
      t.unread = visible(id) ? 0 : Math.max(0, Math.floor(Number(n)) || 0);
      render();
      return true;
    },
    /** I1341: `n` of the lines a chat was just given are new to you: its count, or while it shows, the line over the first. */
    newSince(id, n) {
      const t = tabs.get(id);
      const count = Math.max(0, Math.floor(Number(n)) || 0);
      if (!t || t.kind !== 'chat') return false;
      t.unread = count;
      if (count && visible(id)) log.dataset.jump = '1';
      render();
      return true;
    },
    /** I1341: `fn(id)` each time a chat's lines are drawn while you look at them. */
    onSeen(fn) {
      seenHook = typeof fn === 'function' ? fn : null;
    },
    /** Whether a chat is on screen now. */
    showsNow: (id) => visible(id),
    lines: (id) => (tabs.get(id)?.lines || []).map((l) => ({ ...l })),
    /**
     * REACTIONS: your own line said on Local comes back from the server with its id (the drawer showed
     * it as you said it): the oldest of your last lines there without a key and with these words gets
     * `rk`, and the words `said` when they are not the same (I922). True when one did.
     */
    claimLine(id, text, rk, said = text) {
      const t = tabs.get(id);
      if (!t || t.kind !== 'chat' || !rk || t.lines.some((l) => l.rk === rk)) return false;
      const l = t.lines.slice(-20).find((x) => x.mine && !x.rk && !x.note && sameWords(x.text, text));
      if (!l) return false;
      l.rk = String(rk);
      if (said !== text) l.text = String(said);
      render();
      return true;
    },
    /** I922: every player's line in every chat and thread again through `fn` (js/chat-swears.js covers them so). */
    reword(fn) {
      const again = (l) => { if (!l.note) l.text = String(fn(l.text)); };
      for (const t of tabs.values()) if (t.kind === 'chat') t.lines.forEach(again);
      for (const st of threadStore.values()) {
        st.replies.forEach(again);
        if (st.parent) st.parent = { ...st.parent, text: String(fn(st.parent.text || '')) };
      }
      render();
    },
    /**
     * MODERATION: online only (null solo). connect({ can(chat, line) -> bool, remove(chat, line) }) (null
     * takes the buttons away): `can` says which lines get Delete line, `remove` runs once it is confirmed;
     * `until(chat, line)`, if it has one: when that button goes by itself (this computer's ms), 0 for never.
     */
    moderation: online ? {
      connect(m) {
        moderator = m && typeof m.can === 'function' && typeof m.remove === 'function' ? m : null;
        render();
      },
      get connected() {
        return Boolean(moderator);
      },
      /** Opens a drawn row's confirm menu (QA and the keys); false without its button. */
      confirm: (row, opts) => confirmDelete(row, deleteParts.get(row)?.btn, opts),
    } : null,
    /**
     * EDITING: online only (null solo). connect({ can(chat, line) -> bool, save(chat, line, text), revisions(chat, line) }):
     * author gets inline Edit button; all viewers get clickable "(edited)" revision history card.
     */
    editing: online ? {
      connect(e) {
        if (!e) {
          editors.delete('default');
        } else if (typeof e.can === 'function' && typeof e.save === 'function' && typeof e.revisions === 'function') {
          editors.set(String(e.key || 'default'), e);
        }
        render();
      },
      get connected() {
        return editors.size > 0;
      },
      openEdit: (row) => openEdit(row),
      toggleRevisions: (row) => {
        const rp = revParts.get(row);
        return rp ? toggleRevisions(row, rp.btn, rp.chatId, rp.line) : Promise.resolve(false);
      },
    } : null,
    /**
     * A moderator's purge (chat_purged): every line `test(line, chatId)` says yes to
     * leaves every conversation and every thread now. How many went.
     */
    purge(test) {
      if (typeof test !== 'function') return 0;
      let n = 0;
      for (const t of tabs.values()) {
        if (t.kind !== 'chat') continue;
        const kept = t.lines.filter((l) => !test(l, t.id));
        n += t.lines.length - kept.length;
        t.lines = kept;
      }
      for (const st of threadStore.values()) {
        const kept = st.replies.filter((l) => !test(l, ''));
        if (kept.length !== st.replies.length) {
          n += st.replies.length - kept.length;
          st.n = Math.max(0, st.n - (st.replies.length - kept.length));
          st.replies = kept;
          const last = kept[kept.length - 1];
          st.last = last ? { id: last.playerId, name: last.name } : null;
        }
      }
      if (n) {
        setData('socialPurged', String(n));
        render();
      }
      return n;
    },
    /** REACTIONS: online only (null solo). */
    reactions: reactUI ? {
      /** The sender: { send(rk, key, on) -> bool, me() -> your player id }; null turns reactions off. */
      connect(r) {
        reactor = r && typeof r.send === 'function' ? r : null;
        if (!reactor) reactUI.closePicker();
        render();
      },
      /** A line's reactions now ([{ key, by: [{ id, name }] }]): its chips are drawn again in place. */
      set(rk, list) {
        const k = String(rk || '');
        if (!k) return false;
        if (list?.length) reactStore.set(k, list);
        else reactStore.delete(k);
        const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
        const n = reactUI.update(k);
        if (n && atEnd) log.scrollTop = log.scrollHeight;
        setData('socialReactions', String(reactStore.size));
        return true;
      },
      get: (rk) => (reactStore.get(String(rk || '')) || []).map((c) => ({ key: c.key, by: c.by.map((b) => ({ ...b })) })),
      /** Opens the picker for a drawn row (QA and the keys); false without one. */
      openPicker: (row, opts) => reactUI.openPicker(row, opts),
      closePicker: (opts) => reactUI.closePicker(opts),
      get pickerOpen() {
        return reactUI.pickerOpen;
      },
    } : null,
    /**
     * A Local chat line (game.js showLocalChatBubble: the player, a companion, another
     * player). Online it goes to Local; solo it is the Activity log's chat line.
     */
    localLine(name, text, { mine = false, feat = false, playerId = 0, rk = '' } = {}) {
      if (online) return api.push('local', { name, text, mine, feat, playerId, rk });
      if (mine) saidOwn('activity');
      notifier.chat(`${name}: ${text}`, { mine });
      return true;
    },
    /** The notifier changed (game.js notify onChange). */
    update() {
      if (!open || current().kind !== 'activity') {
        keepingFocus(() => {
          renderRail();
          if (open) renderTabs();
          publish();
        });
        rendered();
        return;
      }
      render();
    },
    /** Who's around: how many players are online (null: not known), for the presence pill. */
    setOnline(n) {
      const v = n === null || n === undefined || !Number.isFinite(Number(n)) ? null : Math.max(0, Math.floor(Number(n)));
      if (v === onlineCount) return;
      onlineCount = v;
      setData('socialOnline', v === null ? '' : String(v));
      render();
    },
    /** I1342: what searches a channel or a group ({ search({ c, q }) => Promise, url({ c, q }), isMe(id) }), or null. */
    setChatSearch(state) {
      chatSearch = state || null;
      render();
    },
    /** I1346: keeps your few words of status: save(text, hours) => what went wrong, '' for nothing. */
    setStatusWords(save) {
      statusSave = save || null;
      render();
    },
    /** Greeters: the new players online ({ players: [{ id, name, where }] or null while asked for, hi(player) }), or null. */
    setNewPlayers(state) {
      if (!state && !newPlayers) return;
      newPlayers = state || null;
      if (!newPlayers) newPlayersOpen = false;
      render();
    },
    /** Is that row on the screen now? Its list is asked for again only then. */
    newPlayersShown: () => Boolean(newPlayers && newPlayersBox.isConnected && newPlayersBox.offsetParent),
    /** I1343: your Snaps for a chat line ({ album(), share(id) }), or null without an account. */
    setSnapPick(state) {
      snapAsk = state || null;
      render();
    },
    /** I1345: pins and polls (features/chat-extras-feature.js: js/chat-extras.js createExtras). */
    setExtras(state) {
      extras = state || null;
      render();
    },
    /** A chat's pins or polls changed ('': the connection is new). */
    extrasIn(id) {
      if (!id || id === tab) render();
    },
    /** The dots of the small chats (features/chat-typing-feature.js: js/chat-typing.js createTyping). */
    setTyping(state) {
      typing = state || null;
      drawTyping();
    },
    /** Who writes in a chat changed. */
    typingIn(id) {
      if (id === tab) drawTyping();
    },
    /** I1309: the colour of your own name (name-colour-feature.js: { pick, change(c) }). */
    setNameColours(state) {
      nameColours = state || null;
      render();
    },
    /** #1761: the account's "Appear offline" (presence-mp-feature.js's session: { off, change, onChange }). */
    setAppearOffline(state) {
      const was = appear?.off === true;
      if (state !== appear && offRow) offRow = null;
      const fresh = state !== appear;
      appear = state || null;
      if (fresh || was !== (appear?.off === true) || offBadge.hidden === (appear?.off === true)) render();
    },
    /** A feature's data changed (buddies, presence): redraw. */
    refresh() {
      const data = buddyData();
      if (data) {
        const fresh = (data.newAdds || []).filter((id) => !seenAdds.has(id));
        addsUnread = fresh.length;
      }
      render();
    },
    onTab(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /**
     * Some tabs' logs as one, oldest first, with the time lines, drawn as this drawer draws them (the
     * Classic skin's "Local Chat / Activity" pane: Local's lines and the Activity log together).
     * A notice that is also a note on Local (a feature's toast and its Local line, "This window was
     * asleep. Play here?") is one event: the Local note shows, its Activity copy does not.
     */
    logNodes(ids = [], { cache = 'logNodes' } = {}) {
      let items = [];
      for (const id of ids) {
        const t = tabs.get(id);
        if (!t) continue;
        if (t.kind === 'activity') for (const e of notifier.entries) items.push({ at: Number(e.at) || 0, e, act: true, id });
        else if (t.kind === 'chat') for (const l of t.lines) items.push({ at: l.at, e: l, act: false, id });
      }
      const notes = items.filter((x) => !x.act && x.e.note);
      if (notes.length) items = items.filter((x) => !(x.act && x.e.kind === 'info' && notes.some((n) => Math.abs(n.at - x.at) <= SAID_TWICE_MS && sameWords(n.e.text, x.e.text))));
      items.sort((a, b) => a.at - b.at);
      // `cache` names the container the rows go in (one row can only be in one place); each keeps its rows.
      return keyedRows(items, {
        atOf: (x) => x.at,
        keyOf: (x) => (x.act ? entryKey(x.e) : lineKey(x.id, x.e)),
        make: (x) => (x.act ? activityNode(x.e) : lineNode(x.e)),
        cache: cacheFor(cache),
        after: (node, x) => (x.act ? node : decorateRow(node, x.e)),
      });
    },
    /**
     * A skin draws the drawer's log for some tabs itself: fn(tabId) gives its rows (logNodes with
     * cache 'log'), or null for the drawer's own. The drawer redraws with it.
     */
    setLogSource(fn) {
      logSource = typeof fn === 'function' ? fn : null;
      render();
    },
    /** A tab's or conversation's name, or ''. */
    label: (id) => (id === CHATS_TAB ? CHATS_VIEW.label : tabs.get(id)?.label || ''),
    /** Your own lines so far and the tab the last went to ({ n, id }): a second view follows it to the end. */
    get ownSaid() {
      return { ...ownSaid };
    },
    onRender(fn) {
      renderListeners.add(fn);
      return () => renderListeners.delete(fn);
    },
    /** How much of the root's edges the drawer covers (px), for the notices: { left, right }. */
    inset: () => insetNow(),
    /** Once a frame from game.js: keeps it under the top bar. */
    frame() {
      layout();
    },
  };
  render();
  globalThis.groddleSocial = api;
  return api;
}
