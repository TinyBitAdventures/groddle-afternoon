/**
 * Discovering a useful new item (report #861): the first time an item class enters the pack, by
 * any path (picked up, made, bought, a reward, a trade, mail), Glitch counted it and paid a little
 * iMG, and showed the item's Get Info card with "You discover a useful new item!", a burst behind
 * the picture and the iMG slug, to the DISCOVER_USEFUL_NEW_ITEM sound.
 *
 * Source: glitch-GameServerJS players/inc_items.js items_added 602-629:
 *  - counters_increment('items_collected', class_tsid); only the first one counts (seen_count == 1).
 *  - online and has_done_intro, or on newbie_island: stats_add_xp(config.qurazy_rewards[level-1],
 *    false) (config_base.js 263-324, the Qurazy table; `false` keeps the mood bonus), context verb
 *    new_item. Before the intro is done (the clouds, the training rooms) the class is counted and
 *    pays nothing (636-639 only opened the pack).
 *  - stack.suppress_discovery or the tag no_discovery_dialog: the iMG is paid, no card.
 *  - on newbie_island without the encyclopeddling upgrade: an activity line, no card
 *    ("<label>!. You discovered a useful new item +<xp>IMG"; the stray full stop is left out here).
 *  - else get_item_info { is_new, xp, callback item_discovery_dialog_closed } and the sound.
 * glitch-client GetInfoDialog.as 277-301, 463-480: the new line, the burst (item_info_burst.swf)
 * and the iMG slug (Reward.IMAGINATION) show only for a server's is_new; a second get_item_info
 * replaces the card on show (showItemInfo adds the one before to the Get Info history, Back), so
 * new items that come together share one card, the last on top.
 *
 * No GSJS achievement watches items_collected (achievements/*.js), so it feeds no badge.
 *
 * Seeding (Austin 2026-12-01: "count what each player holds now as already seen"): a save from
 * before this record starts with every class it holds (the pack and its bags, house storage,
 * furniture and cabinets, stacks it dropped, wrapped gifts, a packed Moving Box, ...), the same
 * places the site's ledger counts (groddle-afternoon-site src/LedgerMath.php holdings), so nobody
 * gets a burst of cards. A new character holds nothing and starts empty.
 */
import { HOME_KINDS, ROOM_KINDS } from './home-kinds.js?v=c82a73fb';
import { qrazyRewardForLevel } from './quoins.js?v=42ba405b';

/** GetInfoDialog.as 279: the new item's line. */
export const DISCOVERY_TEXT = Object.freeze({
  header: 'You discover a useful new item!',
  activity: 'You discovered a useful new item',
  next: 'Next',
});

/** The sound (inc_items.js 625). */
export const DISCOVERY_SOUND = 'DISCOVER_USEFUL_NEW_ITEM';

/**
 * Tag no_discovery_dialog: items/catalog_tags.js 2082-2093, and items/bag_gift_box_wrapped.js,
 * which carries the tag in its own file.
 */
export const NO_DISCOVERY_DIALOG = Object.freeze([
  'bag_gift_box',
  'bag_gift_box_wrapped',
  'contraband',
  'faded_heart',
  'game_box',
  'glitchmas_cracker_factoid',
  'glitchmas_cracker_joke',
  'hogtied_piggy_explorer',
  'juju_trowel',
  'note_hint',
  'note_manor_mystery',
  'note_ranger_apology',
]);

/**
 * Classes the source always gave with suppress_discovery: quest-internal things (iMG paid, no
 * card). quests/help_juju_bandits.js 299-314 (note_hint, juju_paperweight), items/hell_bartender.js
 * 342 (wine_of_the_dead). The Sloth's Snails (items/npc_sloth.js 425) are suppressed only from the
 * Sloth: that path calls suppressDiscovery('snail') (see the feature).
 */
export const SUPPRESS_DISCOVERY = Object.freeze(['juju_paperweight', 'note_hint', 'wine_of_the_dead']);

const CLASS_RE = /^[a-z0-9_]{1,64}$/;

/** A clean, sorted, unique list of class ids. */
export function normalizeSeen(list) {
  const out = new Set();
  for (const c of Array.isArray(list) ? list : []) if (typeof c === 'string' && CLASS_RE.test(c)) out.add(c);
  return [...out].sort();
}

/** The feature's save slice: { stamped, itemsCollected }. */
export function normalizeDiscoveryState(seed = {}) {
  return {
    stamped: seed?.stamped === true,
    itemsCollected: normalizeSeen(seed?.itemsCollected),
  };
}

/** The iMG a discovery pays at a level (config.qurazy_rewards[level-1]), before the mood bonus. */
export function discoveryXp(level = 1) {
  return qrazyRewardForLevel(level);
}

/**
 * What a first-time class does (items_added 607-629):
 *  { pay: the base iMG (0 when nothing is paid), show: 'card' | 'activity' | 'none' }.
 * ctx: { level, introDone, onIsland, encyclopeddling, suppressed }.
 */
export function discoveryOutcome(cls, { level = 1, introDone = true, onIsland = false, encyclopeddling = false, suppressed = false } = {}) {
  if (!introDone && !onIsland) return { pay: 0, show: 'none' };
  const pay = discoveryXp(level);
  if (suppressed || SUPPRESS_DISCOVERY.includes(cls) || NO_DISCOVERY_DIALOG.includes(cls)) return { pay, show: 'none' };
  if (onIsland && !encyclopeddling) return { pay, show: 'activity' };
  return { pay, show: 'card' };
}

/** The island's activity line (inc_items.js 614) as { base, effects } for the activity feed. */
export function discoveryActivity(label, xp) {
  return { base: `${label}! ${DISCOVERY_TEXT.activity}`, effects: xp ? { xp } : {} };
}

/** Classes the pack holds now (count above 0) that are not yet seen, in the pack's own order. */
export function newClassesIn(inventory, seen) {
  const known = seen instanceof Set ? seen : new Set(seen || []);
  const out = [];
  for (const [cls, n] of Object.entries(inventory || {})) {
    if (!CLASS_RE.test(cls) || known.has(cls)) continue;
    if (Number(n) > 0) out.push(cls);
  }
  return out;
}

/**
 * Every class a player holds, from the save's two parts: playerState (js/player-save.js
 * createPlayerSave) and droppedItems (js/world-items.js). The places mirror the site's
 * LedgerMath::holdings, without its tradeable filter (anything held has been seen).
 */
export function heldItemClasses({ playerState = null, droppedItems = null } = {}) {
  const out = new Set();
  const add = (cls, n = 1) => {
    if (typeof cls === 'string' && CLASS_RE.test(cls) && Number(n) > 0) out.add(cls);
  };
  const list = (v) => (Array.isArray(v) ? v : []);
  const obj = (v) => (v && typeof v === 'object' ? v : {});
  const state = obj(playerState);
  for (const [cls, n] of Object.entries(obj(state.inventory))) add(cls, n);
  const features = obj(obj(state.systems).features);
  const hold = obj(obj(features.trade).hold);
  for (const [cls, n] of Object.entries(obj(hold.items))) add(cls, n);
  for (const box of list(obj(features.gifts).boxes)) {
    if (!box || typeof box !== 'object') continue;
    add('bag_gift_box');
    for (const it of list(box.items)) add(it?.c, it?.n);
  }
  const homes = obj(features.homes);
  // Every home there is: the house, its floors, the Tower, and each apartment, treehouse and model home (js/home-kinds.js).
  const rooms = ROOM_KINDS.flatMap((kind) => [obj(homes[HOME_KINDS[kind].saved]), ...Object.values(obj(homes[HOME_KINDS[kind].savedRooms]))]);
  const decors = [homes.decor, ...list(homes.towerDecor), ...list(obj(homes.floors).upper), ...rooms];
  for (const decor of decors) {
    if (!decor || typeof decor !== 'object') continue;
    for (const [cls, n] of Object.entries(obj(decor.storage))) add(cls, n);
    for (const row of list(decor.placed)) {
      if (!row || typeof row !== 'object') continue;
      add(row.classTsid);
      if (row.display) add(row.display.classTsid, row.display.count);
      for (const slot of list(row.contents)) {
        add(slot?.classTsid, slot?.count);
        for (const it of list(slot?.contents)) add(it?.classTsid, it?.count);
      }
    }
  }
  for (const box of list(obj(features['moving-box']).boxes)) {
    for (const it of list(box?.items)) add(it?.classTsid, it?.count);
    for (const [cls, n] of Object.entries(obj(box?.furniture))) add(cls, n);
  }
  for (const job of list(obj(features.craftybot).queue)) {
    for (const h of ['general', 'complete']) {
      for (const [cls, row] of Object.entries(obj(obj(job?.holder)[h]))) add(cls, row?.count);
    }
  }
  if (list(obj(features['garden-gnome']).placed).length) add('npc_garden_gnome');
  for (const rows of Object.values(obj(obj(features['giant-icons']).placed))) {
    for (const row of list(rows)) if (typeof row?.giant === 'string') add(row.giant === 'ti' ? 'icon_tii' : `icon_${row.giant}`);
  }
  for (const row of list(obj(features['home-street-mp']).poles)) {
    if (!row || typeof row !== 'object') continue;
    add('note_pole');
    if (row.note) add('note');
  }
  for (const row of list(obj(features.seasons).placed)) add(row?.cls);
  for (const cls of list(obj(features['cubimal-race']).out)) add(cls);
  add(obj(obj(features['cubimal-battle']).out).c);
  if (obj(features.funpickle).out === true) add('special_item_that_only_beta_testers_get');
  for (const rows of Object.values(obj(obj(droppedItems).streets))) {
    for (const row of list(rows)) {
      add(row?.classTsid, row?.count);
      for (const it of list(row?.contents)) add(it?.classTsid, it?.count);
    }
  }
  return [...out].sort();
}
