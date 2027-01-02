/**
 * Greeters (Austin 2026-11-28, report #773): players who meet new players. The words, the pack
 * verbs and the rules the greeters feature (js/features/greeters-feature.js) draws from, kept pure
 * (no DOM, no socket) so tests drive them directly. Who is a greeter is the site's
 * (groddle-afternoon-site src/Greeters.php, groddle/v1/greeters/*); who is free, the summons and
 * the move are the realtime server's (groddle-afternoon-server greeters.go).
 *
 * Sources (GameServerJS, CC0):
 * - items/greeter_twig.js: check availability (54-176: disabled "There is already a Greeter here.",
 *   the occupied prompt, the "Would you like to summon one?" prompt, Yes / Nevermind), remove
 *   (29-57, the Please Confirm prompt), modal_callback 179-212 (the Fantastic! and Very well lines;
 *   the twig is used up on Yes); the twig is soulbound (onContainerChanged 214-219), so its drop is
 *   refused with takeable.js:120 "This item is locked to you and can't be dropped."
 * - items/bag_greeter_badge.js: the description (6), reset this location (27-79, not built here),
 *   top up (81-170, what it gives and the note), mute and unmute (172-286: muted by default; a
 *   trainee's unmute was "You can't do that yet.", not here: below), teleport out (288-320), request backup (322-372,
 *   "<name> needs greeter backup in <street>. Can you help?", 30 s), canContain (374-376). No drop
 *   or give verb: the badge has no takeable include.
 * - locations/location.js summonGreeters 3937-4003 ("<name> is ready to be greeted in <street>.
 *   Can you help?" I am eager! / I am busy!, 11 s, the GREETING_NEEDED sound; the "Our Apologies"
 *   conversation), the arrival conversation 616-631 ("Your greeter has arrived!") and the
 *   training prompt 586-611 ("How did <name> do on this greet with you?" Great! / Meh.).
 * - players/inc_prompts.js prompts_choice 150-185 ("Oops, someone else beat you to it.",
 *   "Wait, where'd they go?"), players/player.js setGreeterGraduate 2809-2817 (the graduation
 *   prompt, reworded below, and the greeters chat line).
 *
 * Ours (the Inventions entry self-sufficient-greeters, Austin 2026-11-28 in chat: self-sufficient
 * greeters, level 10+ and tutorial finished): opting in and out in the game, the new player's
 * "Did <name> help?" rating, the twig coming back when nobody came, top up once a real day, the
 * offline reason and the opt-in words. Trainees are called too (Austin 2026-12-01, report #868: "New
 * players' Great ratings count, trainees get called too"): a trainee may unmute the badge (Glitch
 * refused it until graduation, bag_greeter_badge.js 248-254) and is paged after the free full
 * greeters (the realtime server); three Great! ratings graduate them, a new player's counting once
 * (the site). So the graduation prompt no longer says "You can now unmute your Greeter Badge and fly
 * solo" (player.js 2814): unmuting is not what graduating gives here.
 */

export const TWIG = 'greeter_twig';
export const BADGE = 'bag_greeter_badge';

/** bag_greeter_badge.js 6, as Tiny Speck wrote it. */
export const BADGE_DESC = 'Your genuine fondness of Glitchkind makes you uniquely qualified to greet new players as they enter the world of Glitch. And, this badge proves it. You are a unique snowflake!';

/** The prompt timeouts (seconds): raised summon ask from 11 s to 20 s (Austin 2027-01-02); backup stays 30 s. */
export const SUMMON_ASK_SECONDS = 20;
export const BACKUP_ASK_SECONDS = 30;

export const GREETER_TEXT = Object.freeze({
  // greeter_twig.js
  check: 'check availability',
  checkTip: 'Is a Greeter available?',
  remove: 'remove',
  removeTip: 'I have no more need of this thing!',
  here: 'There is already a Greeter here.',
  searching: "Ok, we're looking to see if anyone is available...",
  availTitle: 'Check Availability',
  occupied: 'Oops! Really sorry about this but it looks like all the Greeters are occupied right now. Please feel free to try again later.',
  offer: 'A Greeter is a real life human who can come and introduce you to the game. Would you like to summon one?',
  yes: 'Yes',
  nevermind: 'Nevermind',
  summoned: 'Fantastic! I have summoned a Greeter for you, who should be along shortly.',
  thanks: 'Thanks!',
  veryWell: 'Very well. If you change your mind, please use me again.',
  willDo: 'Will do!',
  ok: 'OK',
  confirmTitle: 'Please Confirm!',
  confirmRemove: "Are you sure you want to remove the Greeter Twig? You won't be able to get it back...",
  sure: "Yes, I'm sure",
  keep: "No, I'd like to keep it",
  // takeable.js:120 (takeable_drop_conditions, a soulbound stack).
  locked: "This item is locked to you and can't be dropped.",
  // location.js 3989-4001: the familiar's apology.
  apologyTitle: 'Our Apologies',
  apology: 'Oops! Really sorry about this but it looks like all the greeters are occupied right now.',
  okThanks: 'Ok, thanks',
  // location.js 616-631.
  arrivedTitle: 'Your greeter has arrived!',
  arrived: "A greeter has arrived to welcome you, and lend a hand if you need it. Here's what your greeter looks like.",
  // bag_greeter_badge.js verbs (name, tooltip).
  mute: 'mute',
  muteTip: 'Shut up, shut up, SHUT UP!',
  unmute: 'unmute',
  unmuteTip: 'Bring it on',
  notYet: "You can't do that yet.",
  teleportOut: 'teleport out',
  teleportOutTip: 'Return to where you were',
  backup: 'request backup',
  backupTip: 'Ask other greeters to help you here',
  topUp: 'top up',
  topUpTip: 'Replenish your greeting items',
  // item.js buildVerbMessage 26-68 with each verb's past word: "You <verb_past> a Greeter Badge."
  muted: 'You muted a Greeter Badge.',
  unmuted: 'You unmuted a Greeter Badge.',
  toppedUp: 'You topped up a Greeter Badge.',
  // #868: the line names what came (toppedUpText), where item.js buildVerbMessage named only the badge.
  toppedUpWith: (list) => `You topped up your Greeter Badge with ${list}.`,
  toppedUpNothing: 'Your Greeter Badge already has everything a top up gives.',
  // The source's assembled line read "You requested backup a Greeter Badge."; ours drops the badge.
  backupAsked: 'You requested backup.',
  // location.js 3953, bag_greeter_badge.js 353.
  ready: (name, street) => `${name} is ready to be greeted in ${street}. Can you help?`,
  needsBackup: (name, street) => `${name} needs greeter backup in ${street}. Can you help?`,
  eager: 'I am eager!',
  busy: 'I am busy!',
  // inc_prompts.js 160-181.
  beaten: 'Oops, someone else beat you to it.',
  gone: "Wait, where'd they go?",
  // location.js 590, 603.
  howDid: (name) => `How did ${name} do on this greet with you?`,
  great: 'Great!',
  meh: 'Meh.',
  // player.js 2814-2815; the first sentence and the thanks are Glitch's, the middle is ours (#868).
  graduated: "You did it! You're a full greeter now, called first when a new player needs one. Thank you for all you do!",
  graduatedLine: 'I just graduated from the greeter training program!',
  // inc_prompts.js 168: what the greeter who got there says in the greeters chat (the server says it).
  gotThem: (name) => `I got ${name}!`,
  // Ours.
  online: 'Greeters come when you play online.',
  didHelp: (name) => `Did ${name} help?`,
  ratedThanks: 'Thanks! That helps greeters get better.',
  twigBack: 'Your Greeter Twig is back in your pack, so you can try again later.',
  coming: (name) => `${name} is on their way to greet you!`,
  toppedToday: 'You topped up today already. Try again tomorrow.',
  topUpFull: 'Your Greeter Badge is full. Make room in it first.',
  removedLine: 'You are no longer a greeter, so your Greeter Badge is gone.',
  badgeGiven: 'You have a Greeter Badge now.',
  sectionTitle: 'Greeters',
  sectionAbout: 'Greeters are players who come and say hi to new players. A new player calls one with their Greeter Twig.',
  optIn: 'Become a greeter',
  optOut: 'Stop being a greeter',
  isTrainee: (great) => `You're a greeter in training (${great} of 3 Great! ratings). Unmute your Greeter Badge to be called when a new player needs you.`,
  isFull: 'You are a greeter. Unmute your Greeter Badge to be called when a new player needs you.',
  stateFailed: 'Greeters did not load. Try again.',
  channelLabel: 'Greeters',
  summonTip: 'Summon this player to your location.',
});

/** location.js 3954: the summons prompt's sound (GREETING_NEEDED). */
export const GREETING_SOUND = 'GREETING_NEEDED';

/** bag_greeter_badge.js 133: the twenty music blocks one is chosen from. */
export const TOP_UP_MUSIC_BLOCKS = Object.freeze([
  'musicblock_d_blue_01', 'musicblock_d_blue_02', 'musicblock_d_blue_03', 'musicblock_d_blue_04', 'musicblock_d_blue_05',
  'musicblock_d_green_01', 'musicblock_d_green_02', 'musicblock_d_green_03', 'musicblock_d_green_04', 'musicblock_d_green_05',
  'musicblock_d_red_01', 'musicblock_d_red_02', 'musicblock_d_red_03', 'musicblock_d_red_04', 'musicblock_d_red_05',
  'musicblock_x_shiny_01', 'musicblock_x_shiny_02', 'musicblock_x_shiny_03', 'musicblock_x_shiny_04', 'musicblock_x_shiny_05',
]);

/**
 * bag_greeter_badge.js top_up 98-168: each stack the badge holds, topped up to its size. Seasoned
 * beans count any seasoned bean and are made up with Fruit Tree beans (115-123); a music block is any
 * of the twenty (126-136).
 */
export const TOP_UP = Object.freeze([
  Object.freeze({ cls: 'spinach', n: 5 }),
  Object.freeze({ cls: 'fruity_juice', n: 5 }),
  Object.freeze({ cls: 'bean_fruit', n: 5, any: 'seasoned_bean' }),
  Object.freeze({ cls: 'musicblock', n: 1, any: 'musicblock' }),
  Object.freeze({ cls: 'butterfly_lotion', n: 1 }),
  Object.freeze({ cls: 'gameshow_ticket', n: 1 }),
  Object.freeze({ cls: 'awesome_stew', n: 2 }),
  Object.freeze({ cls: 'cosmapolitan', n: 2 }),
]);

/** #868: each top up item's name and plural, as items/<class>.js name_single and name_plural give them. */
export const TOP_UP_NAMES = Object.freeze({
  spinach: ['Spinach', 'Spinach'],
  fruity_juice: ['Fruity Juice', 'Fruity Juices'],
  bean_fruit: ['Fruit Tree Bean', 'Fruit Tree Beans'],
  butterfly_lotion: ['Butterfly Lotion', 'Butterfly Lotions'],
  gameshow_ticket: ['Gameshow Ticket', 'Gameshow Tickets'],
  awesome_stew: ['Awesome Stew', 'Awesome Stews'],
  cosmapolitan: ['Cosma-politan', 'Cosma-politans'],
  note: ['Note', 'Notes'],
});

/**
 * bag_greeter_badge.js 160-164: the note left for a new player who stepped away, word for word but for one
 * sentence (#1655, The Catface 2026-12-20): Glitch's "click on your Glitchy face" pointed at the old
 * client's top-left face, which neither interface has; the links and the wardrobe are under the Menu's Look (L).
 */
export const WELCOME_NOTE = Object.freeze({
  title: 'Welcome to Glitch!',
  text: "Hi!\n\nIt seems you had to step away as you joined the game, so I thought I'd leave you a note and a few things that might help you on your journey through Ur :]\n\nGlobal Chat - where you can talk with other players and ask general questions.\n\nLive Help - where you can report bugs and problems to the Staff and guides.\n\nAND you can open the Menu to get lots of helpful links, including Look (where you can change your appearance). Don't forget to try everything, explore, and experiment. You can't really do anything wrong in Glitch, so HAVE FUN!\n\nYour Greeter :-)\n\nP.S. Here are some goodies!",
});

const SEASONED_BEAN = /^bean_(?!plain$)[a-z_]+$/;

/** Whether a class counts as a seasoned bean (is_seasoned_bean: every bean_* but the plain bean). */
export function isSeasonedBean(cls) {
  return SEASONED_BEAN.test(String(cls || ''));
}

export function isMusicBlock(cls) {
  return /^musicblock_/.test(String(cls || ''));
}

/**
 * PURE: what one top up adds, from what the badge holds now ({ cls: n }): [{ cls, n }]. `pick`
 * chooses the music block (choose_one); `notes` is how many notes the badge holds (one is left
 * when it holds none, the note is added by the caller with WELCOME_NOTE).
 */
export function topUpPlan(held = {}, { pick = (list) => list[Math.floor(Math.random() * list.length)] } = {}) {
  const count = (test) => Object.entries(held || {}).reduce((sum, [cls, n]) => sum + (test(cls) ? Math.max(0, Math.floor(Number(n) || 0)) : 0), 0);
  const out = [];
  for (const row of TOP_UP) {
    let have;
    if (row.any === 'seasoned_bean') have = count(isSeasonedBean);
    else if (row.any === 'musicblock') have = count(isMusicBlock);
    else have = count((c) => c === row.cls);
    if (have >= row.n) continue;
    const cls = row.any === 'musicblock' ? pick(TOP_UP_MUSIC_BLOCKS) : row.cls;
    out.push({ cls, n: row.n - have });
  }
  return out;
}

/**
 * #868: the line a top up shows, naming what it gave ("5 Spinach, a Note"); `words(cls, n)` is the
 * item's count words (js/words.js countWords with the catalog's names). item.js buildVerbMessage
 * said only "You topped up a Greeter Badge."
 */
export function toppedUpText(given = [], words = (cls, n) => `${n} ${cls}`) {
  const parts = (given || []).filter((g) => g && g.n > 0).map((g) => words(g.cls, g.n));
  if (!parts.length) return GREETER_TEXT.toppedUpNothing;
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return GREETER_TEXT.toppedUpWith(list);
}

/** Ours: one top up a real day, by the player's local date ('YYYY-MM-DD'). */
export function dayKey(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * The site's greeter state (Greeters.php State), checked. null when the answer is not one.
 * @returns {{ opted: boolean, graduated: boolean, trainee: boolean, great: number, meh: number, eligible: boolean, why: string, text: string, level: number, need: number, barredUntil: number } | null}
 */
export function normalizeGreeterState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const n = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const opted = raw.opted === true;
  const graduated = raw.graduated === true;
  const why = ['level', 'tutorial', 'barred', 'save'].includes(raw.why) ? raw.why : '';
  return {
    opted,
    graduated,
    trainee: opted && !graduated,
    great: n(raw.great),
    meh: n(raw.meh),
    eligible: raw.eligible === true,
    why,
    text: typeof raw.text === 'string' ? raw.text.slice(0, 300) : '',
    level: n(raw.level),
    need: n(raw.need) || 10,
    barredUntil: n(raw.barredUntil),
  };
}

/** PURE: what changed between two states for this player: 'graduated', 'removed', 'joined' or ''. */
export function stateChange(prev, next) {
  if (!next) return '';
  if (prev?.opted && !next.opted) return 'removed';
  if (!prev?.opted && next.opted) return 'joined';
  if (prev?.opted && prev.trainee && next.opted && next.graduated) return 'graduated';
  return '';
}

/** The server's gr for a state: 'f' full, 't' trainee, '' none. */
export function grOf(state) {
  if (!state?.opted) return '';
  return state.graduated ? 'f' : 't';
}

/**
 * The twig's pack verbs (greeter_twig.js 29-57 remove sort_on 50, 125-176 check availability sort_on
 * 54). online: playing online with the realtime server up; here: the server said a greeter stands on
 * this street; asking: a check or a summons of yours is open.
 */
export function twigVerbs({ count = 0, online = false, here = false, asking = false } = {}) {
  if (!(Number(count) > 0)) return [];
  const why = !online ? GREETER_TEXT.online : here ? GREETER_TEXT.here : asking ? GREETER_TEXT.searching : '';
  return [
    { id: 'greeter_twig_check', label: GREETER_TEXT.check, enabled: !why, reason: why, tooltip: GREETER_TEXT.checkTip, primary: true, sort: 54 },
    { id: 'greeter_twig_remove', label: GREETER_TEXT.remove, enabled: true, reason: '', tooltip: GREETER_TEXT.removeTip, sort: 50 },
  ].sort((a, b) => a.sort - b.sort);
}

/**
 * The badge's pack verbs (bag_greeter_badge.js, sort_on order): a verb whose condition answers
 * {state: null} is left out. gr: 'f' | 't' | '' (a trainee unmutes as a full greeter does, #868;
 * '' is the site's word not in yet); muted (true until unmuted); greeting: standing in a
 * greeting location; back: where a teleport out goes, or null; online: playing online.
 */
export function badgeVerbs({ gr = '', muted = true, greeting = false, back = null, online = false, toppedToday = false } = {}) {
  const out = [];
  const offline = online ? '' : GREETER_TEXT.online;
  out.push({ id: 'greeter_badge_top_up', label: GREETER_TEXT.topUp, enabled: !toppedToday, reason: toppedToday ? GREETER_TEXT.toppedToday : '', tooltip: GREETER_TEXT.topUpTip, sort: 52 });
  if (!muted) out.push({ id: 'greeter_badge_mute', label: GREETER_TEXT.mute, enabled: !offline, reason: offline, tooltip: GREETER_TEXT.muteTip, sort: 53 });
  else {
    const why = offline || (gr !== 'f' && gr !== 't' ? GREETER_TEXT.notYet : '');
    out.push({ id: 'greeter_badge_unmute', label: GREETER_TEXT.unmute, enabled: !why, reason: why, tooltip: GREETER_TEXT.unmuteTip, sort: 54 });
  }
  if (back && online) out.push({ id: 'greeter_badge_teleport_out', label: GREETER_TEXT.teleportOut, enabled: true, reason: '', tooltip: GREETER_TEXT.teleportOutTip, sort: 55 });
  if (greeting && online) out.push({ id: 'greeter_badge_backup', label: GREETER_TEXT.backup, enabled: true, reason: '', tooltip: GREETER_TEXT.backupTip, sort: 56 });
  return out.sort((a, b) => a.sort - b.sort);
}

/** The greeter's prompt for a greeter_asked frame (location.js 3953, bag_greeter_badge.js 353). */
export function askedText(msg, street) {
  const place = String(street || 'Ur');
  if (msg?.backup) return GREETER_TEXT.needsBackup(String(msg.backup.name || 'Someone'), place);
  return GREETER_TEXT.ready(String(msg?.newbie?.name || 'Someone'), place);
}

/** The rating prompt for a greeter_rate frame: the mentor's (location.js 590) or the new player's (ours). */
export function rateText(msg) {
  const name = String(msg?.who?.name || 'Someone');
  return msg?.kind === 'mentor' ? GREETER_TEXT.howDid(name) : GREETER_TEXT.didHelp(name);
}

/**
 * The new players a Greeter may go and greet (groddle-afternoon-server greeters_new.go, which decides who is on it):
 * level 5 and under, online now. Anything that is no player is left out.
 */
export function newPlayersOf(msg) {
  return (Array.isArray(msg?.players) ? msg.players : [])
    .filter((p) => Number(p?.id) > 0 && typeof p.name === 'string' && p.name)
    .map((p) => ({ id: Number(p.id), name: p.name, level: Math.max(1, Math.floor(Number(p.level)) || 1), street: typeof p.street === 'string' ? p.street : '' }));
}

export const NEW_PLAYERS_TEXT = Object.freeze({
  title: 'New players online',
  none: 'Nobody at level 5 or under is online right now.',
  row: (level, street) => `Level ${level} · ${street || 'Not on a street right now'}`,
  hi: 'Say hi',
  /** Austin 2027-01-01 (#2278, Dr Flavius): the same list, folded, over Social's Chats and Buddies. */
  open: 'Show the new players online',
  close: 'Fold the new players away',
  hiTo: (name) => `Say hi to ${name} in an IM`,
});

/** What the Groups panel's Greeters section says for a state. */
export function sectionText(state) {
  if (!state) return GREETER_TEXT.stateFailed;
  if (state.opted) return state.graduated ? GREETER_TEXT.isFull : GREETER_TEXT.isTrainee(state.great);
  return state.eligible ? GREETER_TEXT.sectionAbout : (state.text || GREETER_TEXT.sectionAbout);
}
