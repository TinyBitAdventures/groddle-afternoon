/**
 * Groups and chat channels in multiplayer (register G326): the rules and
 * copy the groups feature (js/features/groups-feature.js) draws from, kept
 * pure (no DOM, no Pixi) so tests drive them directly. The groups live on
 * the site (groddle-afternoon-site src/Groups.php, groddle/v1/groups); the
 * chat runs on the realtime server (groddle-afternoon-server/channels.go,
 * whose header lists the messages). The original is GameServerJS
 * groups/group.js and players/inc_groups.js, and the AS3 client's chat
 * panes (RightSideManager.as, BaseContacts.as, LiveHelpDialog.as,
 * TradeChannelDialog.as).
 */

import { hasBadWord, NAME_REFUSED } from './word-filter.js?v=bbb92ee0';
import { UNNAMED_PLAYER } from './player-names.js?v=f9b78094';
import { CHAT_MAX_CHARS } from './ui/chat-input.js?v=f9d7e0d3';
import { OWNED_TEXT, hallStreetName } from './group-hall-lot.js?v=12bd1d08';
import { buddyChatLabel, isBuddyChat, normalizeBuddyChats } from './buddy-chats.js?v=74ceb18c';
import { helpOf } from './chat-helpers.js?v=531880be';
import { groupMode } from './group-privacy.js?v=fc87e4ae';

/** config_prod.js:39 max_groups. */
export const GROUPS_MAX = 20;
/** Lines each chat tab keeps (the server's history ring is the same size, channels.go chanHistory). */
export const CHAT_LINES = 50;
/** Ask the site for a fresh watch token this often (it is good for an hour, Groups::WATCH_TTL). */
export const WATCH_REFRESH_MS = 30 * 60 * 1000;
/** How long a watch token is good for when the site's answer does not say (Groups::WATCH_TTL, seconds). */
export const WATCH_TTL_S = 3600;
/** A token this close to its end is not sent again (the server would refuse it on the way). */
export const WATCH_MARGIN_MS = 60 * 1000;
/**
 * A new connection asks the site for the list again when it is at least this old (Austin 2026-12-02): the
 * chats kept may have changed on another device meanwhile. Playing somewhere else always asks again.
 */
export const CHATS_SYNC_MS = 60 * 1000;

/**
 * PURE (#910): how long to wait before asking the site for the groups list again after a failed ask
 * (a phone waking up often has no network for its first fetches): 2 s, 4 s, 8 s ... up to a minute.
 */
export function retryDelay(attempt) {
  const n = Math.max(0, Math.floor(Number(attempt)) || 0);
  return Math.min(60 * 1000, 2000 * 2 ** Math.min(n, 5));
}
/** Group names (Groups::NAME): a character name's letters, up to 32. */
export const GROUP_NAME = /^[A-Za-z0-9](?:[A-Za-z0-9 _-]{1,30})[A-Za-z0-9]$/;
export const DESCRIPTION_MAX = 300;

/**
 * The game-wide channels, in the client's order (BaseContacts.as:173-177:
 * Live Help, Global, then Trade) with its labels (RightSideManager.as 1519,
 * 1545, 1573).
 */
export const CHANNELS = Object.freeze([
  Object.freeze({ id: 'help', label: 'Live Help', about: 'Ask and answer questions about the game' }),
  Object.freeze({ id: 'global', label: 'Global Chat', about: 'Everyone in the game' }),
  Object.freeze({ id: 'trade', label: 'Trade Channel', about: 'Buying and selling, nothing else' }),
  // Greeters (Austin 2026-11-28): the greeters' chat, Glitch's Greeters group (config_prod.js 1273 greeter_group,
  // main.js 5794 channel 'greeters'); here a channel the site opens to greeters only (channels.greeters).
  Object.freeze({ id: 'greeters', label: 'Greeters' }),
]);
const CHANNEL_IDS = new Set(CHANNELS.map((c) => c.id));

/** The dialog each channel opens with the first time (LiveHelpDialog.as 50-87, TradeChannelDialog.as 50-95). */
export const CHANNEL_INTRO = Object.freeze({
  help: Object.freeze({
    title: 'Hey! It\'s the Help Channel!',
    body: 'This chat channel exists for players to ask and answer questions about the game. Please use the global chat channel for anything else and keep this free for helping. Thanks!',
    ok: 'OK! I will only use this for help!',
  }),
  trade: Object.freeze({
    title: 'Hello! This is the Trade Channel!',
    body: 'This channel is for trading chat only. Other conversations should happen elsewhere! Buyers come first; sellers: no spamming. Still, be funny & creative.',
    ok: 'Got it! I am here for trading',
  }),
});

/**
 * CMDHELP (Austin 2026-11-03): the note each join of a channel ends its history with
 * (features/groups-feature.js channel_joined), the remake's own words.
 */
export const CHANNEL_WELCOME = Object.freeze({
  help: 'Ask and answer questions about the game here. Type / in chat for commands.',
});

/** groupjoin: how long the "You joined" notice stays (a usual one is 3 s; the notifier caps any at 12 s). */
export const JOINED_MS = 8000;

/** Copy from the source where it has some (file:line), else short plain words. */
export const GROUP_TEXT = Object.freeze({
  title: 'Groups',
  find: 'Find Groups', // ContactList.as:41
  street: 'Street',
  party: 'Party',
  admin: 'Administrator', // group.js:49 level 1 label_single
  member: 'Member', // group.js:53
  public: 'Public',
  private: 'Private',
  request: 'By request',
  // I804: asking to join a group by request, and answering.
  ask: 'Ask to join',
  asked: 'Asked to join',
  takeBack: 'Take back',
  askedToast: (name) => `You asked to join ${name}. Its administrator or an officer will answer.`,
  tookBack: (name) => `You no longer ask to join ${name}.`,
  requests: 'Asking to join',
  asksFor: (group) => `Asks to join ${group}`,
  asksYou: (who, group) => `${who} asks to join ${group}.`,
  accept: 'Accept',
  declineVerb: 'Decline',
  accepted: (who, group) => `${who} is in ${group} now.`,
  turnedDown: (who, group) => `You declined ${who} for ${group}.`,
  letIn: (group) => `You're in ${group} now. Its group chat is in your Chats.`,
  notFound: 'Group not found', // inc_groups.js:329
  notIn: 'You\'re not in that group', // group.js:1058
  needsTrade: 'The Trade Channel needs the Trade Channelling upgrade.', // player.js:3404 canJoinTradeChat
  limit: (n) => `You are in ${n} groups, the most you can be in. Leave one to join another.`,
  // groupjoin (Austin 2026-12-12): a player joined from an invitation and took the group's chat for another
  // group's; the line names the group, where its chat went, and how to leave, and stays up longer (JOINED_MS).
  joined: (name) => `You joined ${name}. Its group chat is in your Chats now, and you can leave the group any time from Menu, Groups.`,
  left: (name) => `You left ${name}.`,
  created: (name) => `You made ${name}.`,
  edited: (name) => `You changed the description of ${name}.`,
  renamed: (name) => `You renamed the group to ${name}.`,
  invited: (who, group) => `You invited ${who} to ${group}.`,
  invitedYou: (who, group) => `${who} invited you to ${group}.`,
  // Austin 2026-12-02: the toast and Activity line when an invitation comes (the server's group_invited).
  invitedYouJoin: (who, group) => `${who} invited you to ${group}. Join it from Menu, Groups.`,
  // hallux: the invitation asks, with a way straight to it. groupjoin (Austin 2026-12-12): and says what the
  // group is (public or private, its description) when the list has it (inviteCardParts).
  invitedCard: (who, group, info = null) => inviteCardParts(who, group, info).map((p) => (typeof p === 'string' ? p : p.b)).join(''),
  seeInvite: 'See invitation',
  inviteLater: 'Later',
  invitesWaiting: (n, asks = 0) => [n || !asks ? `${n} group ${n === 1 ? 'invitation' : 'invitations'} waiting` : '', asks ? `${asks} ${asks === 1 ? 'person asks' : 'people ask'} to join your groups` : ''].filter(Boolean).join(', '),
  // Mute (Austin 2026-12-02): a muted chat stays open and keeps its lines, without counting on the Chats button.
  mute: 'Mute',
  unmute: 'Unmute',
  more: 'More for this chat',
  muted: 'Muted',
  declined: (group) => `You declined ${group}.`,
  // hallux #3: an administrator leaving names who takes over (Groups::heirOf, group.js get_promote_candidate);
  // a group with a hall says what leaving costs there (HallSocial::memberLeft mails the shop boxes back).
  leaveConfirm: (name, { heir = '', hall = null } = {}) => [
    `Leave ${name}?`,
    heir ? `${heir} becomes its administrator.` : '',
    hall ? `You won't be able to go into its hall any more, and anything in your hall shop boxes comes back to you by mail.` : '',
  ].filter(Boolean).join(' '),
  // hallux #2, hallrules (Austin 2026-12-08): the last member's confirm says what becomes of the hall
  // (Groups::hallAfterGroupEnds; the realtime server's 7 days, group_hall_rules.go).
  leaveLastConfirm: (name, { hall = null } = {}) => [
    `Leave ${name}? You are its last member, so the group ends.`,
    hall ? `Its Group Hall on ${hall.street} will say it has no members for 7 days, then its lot is free for a new claim. Anything left in the hall comes to you by mail then.` : '',
  ].filter(Boolean).join(' '),
  yes: 'Yes',
  no: 'Never mind.',
  offline: 'You are offline, so nobody heard that.',
  // #910: a chat remembered or asked for that the server has not opened on this connection yet.
  connecting: 'Connecting',
  reconnecting: 'Reconnecting',
  notJoined: 'This chat is still reconnecting, so nobody heard that. Try again in a moment.',
  emptyMine: 'You are not in any groups yet. Find one below, or make your own.',
  emptySearch: 'No groups match that.',
  // SOCIALUI (Austin 2026-11-30): the People window's Groups tab (js/ui/social-window.js).
  channels: 'Chat channels',
  yours: 'Your groups',
  invitations: 'Invitations',
  publicGroups: 'Groups to join',
  findPlaceholder: 'Find groups',
  make: 'Make a group',
  makeGo: 'Make the group',
  neverMind: 'Never mind',
  emptyMineTitle: 'No groups yet',
  emptyMineLine: 'Find one, or make your own.',
  // hallux #8: halls start from a group, so an empty list says so, with the guide.
  emptyHalls: 'A group can build its own Group Hall together.',
  hallGuide: 'How do I build a Group Hall?',
  emptySearchLine: 'Try fewer letters, or make your own group.',
  inYourChats: 'In your chats',
  youAreIn: 'You are in it',
  members: 'Members',
  editVerb: 'Edit group',
  leaveVerb: 'Leave group',
  inviteSub: 'Buddies and players near you',
  inviteWho: 'Who to invite',
  hint: (n, max) => `You are in ${n} of ${max} groups.`,
  invitedBy: (name) => `Invited by ${name}`,
  newbieLine: 'The newbie channel, until level 11',
  greetersChat: 'The greeters\' own chat',
  failed: 'That didn\'t work. Try again in a moment.',
  // groupadmin (Austin 2026-12-10, "Managing a group should be simpler"): the hand-over, the officers' line and
  // the ways to manage a group. The site says the same (groddle-afternoon-site src/Groups.php OFFICER_LINE,
  // handOverAsk; tests/group-admin.test.js keeps them equal).
  makeAdmin: 'Make administrator',
  handOverAsk: (name, officers = true) => `Make ${name} the group's administrator? You'll become ${officers ? 'an officer.' : 'a member.'}`,
  // I960: the administrator removes a member (the site's GroupRemovals::ask says the same;
  // tests/group-removals-i960.test.js keeps them equal).
  remove: 'Remove',
  removeAsk: (name, group, hall = false) => [
    `Remove ${name} from ${group}?`,
    hall ? 'They can\'t go into its hall any more, and anything in their hall shop boxes goes back to them by mail.' : '',
    'What they gave the group stays, and they are told they are no longer in it.',
    hall ? 'A group with a hall can remove 2 people a day.' : '',
  ].filter(Boolean).join(' '),
  removeKeepOut: 'Keep them out',
  removeKeepLine: 'They can\'t join, ask to join or be invited until you let them back, in Edit group.',
  removed: (name, keptOut) => (keptOut ? `${name} is not in the group any more, and is kept out.` : `${name} is not in the group any more.`),
  keptOut: 'Kept out',
  letBack: 'Let back',
  isBack: (name) => `${name} can join the group again.`,
  outOf: (group) => `You are no longer in ${group}.`,
  handedOver: (name) => `${name} is the group's administrator now.`,
  officerLine: "Officers can take currants out of the group bank, change the crest, choose where the hopper's batches go, open the hall, start its upgrades, open a vote for its Giant, name the Library's bays, release a member's shop box, answer people who ask to join, and choose who decorates. Only the administrator renames the group, names officers and removes members.",
  manage: 'Manage',
  manageTip: 'Members, roles and settings in Menu, Groups',
  manageWeb: 'Manage on the website',
  /** where: sitePageWhere (js/site-pages.js): over the game or in a new tab. */
  manageWebSub: (where) => `Members and roles, ${where}`,
  board: 'Group board',
  boardSub: (where) => `Topics only your group reads, ${where}`,
});

/** groupjoin: the longest description the invitation card quotes whole (the Invitations row shows all of it). */
export const INVITE_CARD_DESCRIPTION_MAX = 140;

/**
 * groupjoin (Austin 2026-12-12): the invitation card's words as prompt parts (js/prompt-stack.js promptParts),
 * the group's name in bold, then what it is from the invitations list (Groups::card: mode, description):
 * "Bo invited you to join Doon-Doon-Doon, a private group: "Quoin runs on Sundays."". With no info (the list
 * did not come), the name alone, as before.
 */
export function inviteCardParts(who, group, info = null) {
  const parts = [`${who} invited you to join `, { b: group }];
  if (!info) return [...parts, '.'];
  const kind = info.mode === 'request' ? ', a group by request' : `, a ${info.mode === 'private' ? 'private' : 'public'} group`;
  let desc = String(info.description ?? '').replace(/\s+/g, ' ').trim();
  if (!desc) return [...parts, `${kind}.`];
  if (desc.length > INVITE_CARD_DESCRIPTION_MAX) desc = `${desc.slice(0, INVITE_CARD_DESCRIPTION_MAX - 1).trimEnd()}\u2026`;
  return [...parts, `${kind}: "${desc}"`];
}

/** groupadmin: a group's Manage page on the website (groddle-afternoon-site src/GroupPages.php), on the site the game is served from. */
export const groupManageHref = (id) => `/chat/groups/${Math.max(0, Math.floor(Number(id) || 0))}/`;

/** I960: a group's board on the website (groddle-afternoon-site src/GroupBoards.php). */
export const groupBoardHref = (id) => `/chat/group-${Math.max(0, Math.floor(Number(id) || 0))}/`;

const n0 = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);
const str = (v, max = 300) => String(v ?? '').slice(0, max);

/** A group card from the site (Groups::card). */
export function normalizeGroup(g) {
  return {
    id: n0(g?.id),
    name: str(g?.name, 32) || 'A group',
    description: str(g?.description),
    mode: groupMode(g?.mode),
    // I804: who is asking to join (the site sends them to a group's administrator and officers only).
    requests: (Array.isArray(g?.requests) ? g.requests : []).map((r) => ({ id: n0(r?.id), name: str(r?.name, 32) || UNNAMED_PLAYER })).filter((r) => r.id),
    members: n0(g?.members),
    // Glitch's Administrator and Member (group.js:46-50) and an Officer between (ours, lane hallsocial1203).
    role: g?.role === 'admin' || g?.role === 'officer' ? g.role : 'member',
    member: g?.member === true,
    hall: hallOf(g?.hall),
    // May decorate the group's hall (the site's word: administrators and officers, and the members they let).
    decorate: g?.decorate === true,
    founder: g?.founder === true,
    // hallux #3: who becomes the administrator if you leave (the site sends it to the administrator only).
    heir: n0(g?.heir?.id) ? { id: n0(g.heir.id), name: str(g.heir.name, 32) || UNNAMED_PLAYER } : null,
  };
}

/**
 * G1301 (#696): the group hall a group owns (Groups::card's `hall`, the site's LedgerHall row
 * once the hall is built): its job and the street its lot stands on (group-hall-lot.js
 * HALL_STREETS), or null. Glitch made the group the hall's owner (quest.js 1846-1859).
 */
export function hallOf(h) {
  const job = String(h?.job ?? '').replace(/[^0-9]/g, '').slice(0, 8);
  const street = hallStreetName(job);
  return job && street ? { job, street } : null;
}

/** The site's answer for the caller (Groups::answer), checked. */
export function normalizeGroups(answer) {
  const groups = (Array.isArray(answer?.groups) ? answer.groups : []).map(normalizeGroup).filter((g) => g.id);
  const invites = (Array.isArray(answer?.invites) ? answer.invites : []).map((g) => ({
    ...normalizeGroup(g),
    invitedBy: { id: n0(g?.invitedBy?.id), name: str(g?.invitedBy?.name, 32) || UNNAMED_PLAYER },
  })).filter((g) => g.id && !groups.some((m) => m.id === g.id));
  const ch = answer?.channels || {};
  return {
    max: n0(answer?.max) || GROUPS_MAX,
    groups,
    // I1344: your private chats with a few buddies (js/buddy-chats.js), a group's chat each to the server.
    buddyChats: normalizeBuddyChats(answer?.buddyChats),
    // I960: whether this site has a board for each group (an older one does not).
    boards: answer?.boards === true,
    // I922: what a chat helper (or the team) may do in the public channels (js/chat-helpers.js), or null.
    chatHelp: helpOf(answer?.chatHelp),
    invites,
    // I804: the groups you are asking to join.
    asking: (Array.isArray(answer?.asking) ? answer.asking : []).map(n0).filter(Boolean),
    channels: {
      global: ch.global !== false,
      help: ch.help === 'help' ? 'help' : 'newbie',
      trade: ch.trade === true,
      greeters: ch.greeters === true,
      silenced: Array.isArray(ch.silenced) ? ch.silenced.filter((s) => s === 'chat' || s === 'help') : [],
    },
    token: typeof answer?.watch?.token === 'string' ? answer.watch.token : '',
    tokenTtl: n0(answer?.watch?.expiresIn) || WATCH_TTL_S,
    // The chats this character keeps open (keptChats): undefined from a site that does not keep them yet,
    // null when it keeps none yet (the game sends this browser's, once).
    kept: answer && Object.hasOwn(answer, 'chats') ? keptChats(answer.chats) : undefined,
  };
}

/**
 * PURE (Austin 2026-12-02): the chats a character keeps open, as the site keeps them (Groups::chatsShape):
 * { channels: open channels, muted: muted chat names, closed: group ids whose chat was closed, quiet: group
 * ids kept joined but out of sight until a line comes }; null for none. A group's chat opens by itself for
 * its members unless its id is in closed or quiet. calls1203 (Austin 2026-12-02, card groupopen): a
 * character's first list keeps its groups quiet, so a first load is not a wall of chats, and a group
 * with news shows with its count; opening it takes it out of quiet. No id is both closed and quiet.
 */
export function keptChats(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const list = (v) => (Array.isArray(v) ? v : []);
  const channels = [...new Set(list(raw.channels).filter((c) => isChannel(c)))];
  const muted = [...new Set(list(raw.muted).filter((c) => knownChat(c)))].slice(0, 64);
  const closed = [...new Set(list(raw.closed).map(n0).filter(Boolean))].slice(0, 64);
  const quiet = [...new Set(list(raw.quiet).map(n0).filter((id) => id && !closed.includes(id)))].slice(0, 64);
  return { channels, muted, closed, quiet };
}

/** The chat name of a group on the realtime server (channels.go "group:<id>"). */
export const groupChannel = (id) => `group:${n0(id)}`;

/** The group id of a chat name, or 0 for a channel. */
export function groupIdOf(channel) {
  const m = /^group:([1-9]\d{0,18})$/.exec(String(channel || ''));
  return m ? Number(m[1]) : 0;
}

export function isChannel(channel) {
  return CHANNEL_IDS.has(channel);
}

/** Whether a chat name is one the game knows (a channel or a group). */
export function knownChat(channel) {
  return isChannel(channel) || groupIdOf(channel) > 0;
}

/** A tab's label: the channel's, or the group's name. */
export function chatLabel(channel, list) {
  const c = CHANNELS.find((x) => x.id === channel);
  if (c) return c.label;
  const id = groupIdOf(channel);
  if (isBuddyChat(id)) return buddyChatLabel(list?.buddyChats.find((c) => c.id === id), list?.me);
  return list?.groups.find((g) => g.id === id)?.name || 'Group';
}

/** Whether this player may open a chat now, by the site's list. */
export function mayOpen(channel, list) {
  if (!list) return false;
  if (channel === 'global') return list.channels.global;
  if (channel === 'help') return true;
  if (channel === 'trade') return list.channels.trade;
  if (channel === 'greeters') return list.channels.greeters === true;
  const id = groupIdOf(channel);
  return id > 0 && (list.groups.some((g) => g.id === id) || Boolean(list.buddyChats?.some((c) => c.id === id)));
}

/**
 * The tabs in order: Street, Party (while in one), the channels (Live
 * Help, Global, Trade), then groups by name (BaseContacts.as:163-177 sorts
 * groups by label, case aside).
 */
export function tabOrder(open, list, { inParty = false } = {}) {
  const set = new Set(open || []);
  const tabs = ['street'];
  if (inParty) tabs.push('party');
  for (const c of CHANNELS) if (set.has(c.id)) tabs.push(c.id);
  const groups = [...set].filter((ch) => groupIdOf(ch) > 0)
    .map((ch) => ({ ch, name: chatLabel(ch, list).toLowerCase() }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : groupIdOf(a.ch) - groupIdOf(b.ch)));
  for (const g of groups) tabs.push(g.ch);
  return tabs;
}

/**
 * PURE (G1185): the chat input's words while a chat shows, saying who will read the line, as
 * Local's "Say something on <street>" does: Global Chat reaches everyone online, another channel
 * or group its own members. Players kept typing in Local when they meant Global and the other way
 * round after the tab bug was fixed (G598): "Chat in Global Chat" did not say how far the line goes.
 */
export function chatPlaceholder(ch, label = '') {
  if (ch === 'global') return 'Say something to everyone in Global Chat';
  return `Say something in ${String(label || '').trim() || 'this chat'}`;
}

/**
 * PURE: the chat a line typed in the Social drawer goes to, from what the drawer shows now: its
 * Local tab is the street, its Party chat the party, an open channel or group that chat; anything
 * else (Activity, Buddies, the Chats list, an IM) the street. Never a tab remembered from an
 * earlier visit: the drawer opens on Local, so a remembered Global sent Local's lines to Global
 * (a player's report, 2026-11-08).
 */
export function drawerChat(showing, open) {
  const s = String(showing || '');
  if (s === 'party') return 'party';
  const has = open && typeof open.has === 'function' ? open.has(s) : Array.isArray(open) && open.includes(s);
  return s !== 'street' && knownChat(s) && has ? s : 'street';
}

/**
 * A chat line from the server (channel_said or a history entry), or null. #639: the whole line, as
 * long as the box lets you type and the server keeps (CHAT_MAX_CHARS, hub.go maxChat); it was cut
 * at 200 here, so a longer line went out whole and came back short.
 */
export function chatLine(m) {
  const id = n0(m?.id);
  const text = String(m?.text ?? '').slice(0, CHAT_MAX_CHARS);
  if (!id || !text) return null;
  // lid: the line's id for reactions (the server's reactions.go), 0 without one.
  // web: said on the website's /chat/ (groddle-afternoon-server webchat.go); a small globe after the name (name-marks.js webMark).
  return {
    id,
    name: str(m?.name, 32) || UNNAMED_PLAYER,
    text,
    at: Number(m?.at) || 0,
    lid: Math.max(0, Math.floor(Number(m?.lid)) || 0),
    web: m?.web === true,
    edited: Math.max(0, Math.floor(Number(m?.edited)) || 0),
    revisions: Array.isArray(m?.revisions) ? m.revisions : null,
  };
}

/**
 * PURE: a chat's lines without the one an administrator deleted (groddle-afternoon-server
 * chatdelete.go chat_delete, by its lid); the same array when it was not there.
 */
export function dropLid(lines, lid) {
  const n = Math.floor(Number(lid)) || 0;
  if (!n || !lines.some((l) => l.lid === n)) return lines;
  return lines.filter((l) => l.lid !== n);
}

/** Appends to a tab's lines, keeping the last CHAT_LINES. */
export function pushLine(lines, line, max = CHAT_LINES) {
  lines.push(line);
  while (lines.length > max) lines.shift();
  return lines;
}

/** A typed line in a chat tab: { who: true } for /who, { say } for words, null for other commands (the game's own). */
export function tabCommand(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  if (/^\/who\s*$/i.test(t)) return { who: true };
  if (t.startsWith('/')) return null;
  return { say: t };
}

/** A group name's first problem, or '' (Groups::NAME and the site's words). */
export function groupNameProblem(name) {
  const n = String(name || '').replace(/\s+/g, ' ').trim();
  if (!GROUP_NAME.test(n)) return 'Group names are 3 to 32 letters, numbers, spaces, - or _, starting and ending with a letter or number.';
  // The word filter (the remake's own addition): a name with a bad word is refused, as the site's Groups::create does.
  return hasBadWord(n) ? NAME_REFUSED : '';
}

/** What the game remembers per player: the chats open and the tab in front (a per-viewer convenience). */
export function readMemory(storage, userId) {
  const blank = { open: [], tab: 'street', intro: {}, seen: {}, muted: [], closed: [] };
  if (!storage || !n0(userId)) return blank;
  try {
    const raw = JSON.parse(storage.getItem(`groddle-chats:${n0(userId)}`) || 'null');
    if (!raw || typeof raw !== 'object') return blank;
    const open = (Array.isArray(raw.open) ? raw.open : []).filter(knownChat).slice(0, 32);
    const tab = typeof raw.tab === 'string' && (raw.tab === 'street' || raw.tab === 'party' || knownChat(raw.tab)) ? raw.tab : 'street';
    const intro = {};
    for (const k of ['help', 'trade']) if (raw.intro?.[k] === true) intro[k] = true;
    const muted = [...new Set((Array.isArray(raw.muted) ? raw.muted : []).filter(knownChat))].slice(0, 64);
    const closed = [...new Set((Array.isArray(raw.closed) ? raw.closed : []).map(n0).filter(Boolean))].slice(0, 64);
    const out = { open: [...new Set(open)], tab, intro, seen: seenOf(raw.seen), muted, closed };
    // calls1203: quiet group chats (keptChats), the copy for the next load.
    const quiet = [...new Set((Array.isArray(raw.quiet) ? raw.quiet : []).map(n0).filter(Boolean))].slice(0, 64);
    if (quiet.length) out.quiet = quiet;
    return out;
  } catch {
    return blank;
  }
}

export function writeMemory(storage, userId, memory) {
  if (!storage || !n0(userId)) return false;
  try {
    const out = { open: [...new Set(memory.open || [])].filter(knownChat), tab: memory.tab || 'street', intro: memory.intro || {}, seen: seenOf(memory.seen) };
    // The character's mutes and closed group chats (the site keeps them; this is the copy for the next load).
    if (memory.muted?.length) out.muted = [...new Set(memory.muted)].filter(knownChat);
    if (memory.closed?.length) out.closed = [...new Set(memory.closed.map(n0))].filter(Boolean);
    if (memory.quiet?.length) out.quiet = [...new Set(memory.quiet.map(n0))].filter(Boolean);
    storage.setItem(`groddle-chats:${n0(userId)}`, JSON.stringify(out));
    return true;
  } catch {
    return false;
  }
}

/** #910: the newest line held in each chat, { chat: [lid, at] }, checked (at most 32 chats). */
function seenOf(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [ch, v] of Object.entries(raw).slice(0, 32)) {
    if (!knownChat(ch) || !Array.isArray(v)) continue;
    const lid = n0(v[0]);
    const at = n0(v[1]);
    if (lid || at) out[ch] = [lid, at];
  }
  return out;
}

/**
 * PURE (#910): the newest line of a chat's lines as { lid, at } (notes aside), no older than `was`;
 * null when there is none. What "the last line you saw" is when the chat opens again.
 */
export function lineMark(lines, was = null) {
  let lid = n0(was?.lid);
  let at = n0(was?.at);
  for (const l of Array.isArray(lines) ? lines : []) {
    if (!l || l.note) continue;
    if (n0(l.lid) > lid) lid = n0(l.lid);
    if (n0(l.at) > at) at = n0(l.at);
  }
  return lid || at ? { lid, at } : null;
}

/**
 * PURE (#910): how many of a chat's lines (its history on joining) are newer than the last one held,
 * not counting notes or your own lines. Nothing counts without a mark (a chat never seen before: its
 * history is not news). By line id when both have one, else by time.
 */
export function newerThan(lines, mark, me = 0) {
  if (!mark) return 0;
  const lid = n0(mark.lid);
  const at = n0(mark.at);
  let n = 0;
  for (const l of Array.isArray(lines) ? lines : []) {
    if (!l || l.note || (me && l.id === me)) continue;
    if (lid && n0(l.lid) ? n0(l.lid) > lid : at && n0(l.at) ? n0(l.at) > at : false) n += 1;
  }
  return n;
}

/**
 * Scrolling back past the lines the realtime server keeps (Austin 2026-11-04): the site keeps every
 * channel and group line (groddle-afternoon-site src/ChatHistory.php, GET chat/channels/<key>?before=<lid>).
 */
export const EARLIER_TEXT = Object.freeze({ more: 'Earlier messages', loading: 'Loading', none: 'No earlier messages', failed: 'Earlier messages did not load. Try again.' });

/**
 * How many lines a chat holds while you follow it (the drawer's LINE_LIMIT). Scrolling back has no limit (Austin
 * 2026-12-31: "I'd like folks to have full historical access"): the earlier lines stay while you read them, and go
 * once you are back at the newest one.
 */
export const EARLIER_MAX = 200;

/** How many earlier lines one ask brings (the site's most, ChatHistory PAGE_MAX). */
export const EARLIER_PAGE = 100;

/** PURE: the site's word for a chat ('global', 'help', 'trade', 'group-12'), or '' (Local, party). */
export function historyKey(channel) {
  if (channel === 'global' || channel === 'help' || channel === 'trade') return channel;
  const g = groupIdOf(channel);
  return g > 0 ? `group-${g}` : '';
}

/**
 * PURE: older lines from the site (newest first, as it answers) put before a chat's lines, oldest
 * first: each line once (by lid), none `hidden(id)` says you block, at most max (the newest kept).
 */
export function mergeEarlier(lines, older, { max = Infinity, hidden = () => false } = {}) {
  const have = new Set(lines.filter((l) => l.lid).map((l) => l.lid));
  const add = [];
  for (const raw of Array.isArray(older) ? older : []) {
    const l = chatLine(raw);
    if (!l || !l.lid || have.has(l.lid) || hidden(l.id)) continue;
    have.add(l.lid);
    add.push(l);
  }
  add.sort((a, b) => a.lid - b.lid);
  const out = [...add, ...lines];
  return out.length > max ? out.slice(out.length - max) : out;
}

/**
 * PURE: the earlier lines still held (`held`) put back before a chat's newest ones (`lines`, as the server sends them
 * on a new connection), when the two meet: with a gap between them, only the newest ones.
 */
export function keepEarlier(held, lines) {
  const from = oldestLid(lines);
  if (!from || !held.some((l) => l.lid >= from)) return lines;
  return [...held.filter((l) => l.lid && l.lid < from), ...lines];
}

/** PURE: the lid to ask before: the oldest line's, 0 when there is none. */
export function oldestLid(lines) {
  let min = 0;
  for (const l of lines) if (l.lid && (!min || l.lid < min)) min = l.lid;
  return min;
}
