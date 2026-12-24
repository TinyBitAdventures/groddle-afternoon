/**
 * The Big Toolbox and the quest that earns it, Every Tool in the Box (ours, I699; Austin 2026-12-24: "This
 * should be unlocked through a broad crafting quest. Maybe something that requires using 20+ unique tools in a
 * single day."). Rules only: no Pixi, no DOM.
 *
 * What Glitch had: three toolboxes (red, green and chrome, items/bag_toolbox_*.js), each 16 slots and 2,500
 * currants, tools only. No bigger one. It counted kinds of tool in its Tinkering quests (repair 7 kinds, then 11:
 * quests/tinkering_repair_more_tools.js, tinkering_repair_even_more_tools.js) and "in one game day" in A Day's
 * Work (quests/daily_mechanics.js), both given by the familiar, our Magic Rock, who gives this one too.
 *
 * The number, 20. Of the 50 tools, 46 can be used (NOT_COUNTED lists the four that can't). Twenty-two are sold
 * by vendors and need no skill or one that is quick to learn (EASY_TOOLS: about 16 hours of learning for all of
 * them together, none past level 5; the cheapest 20 cost under 4,000 currants, much less than the reward). A
 * player picks any 20 and has two to spare, and everything past them (a Fox Brush, the Smelter, the Tincturing
 * Kit, a Class Axe beside a Hatchet) counts too. No imagination is spent. A game day is four hours.
 *
 * What counts: a use the game carried out, once for each kind in the game day. Every tool that wears goes
 * through js/tools.js useToolCondition (onToolUsed below hangs there, on the player's own tools, never on the
 * copies js/making.js tries a batch on); a tool that does not wear is counted from the event its use sends
 * (toolFromEvent). A craft that fails counts nothing for those.
 *
 * Where it is kept: the quest's own place in the save (offers.distinct, which every game version keeps as it is),
 * the game day beside it. A new game day starts the count over.
 */
import { questScheduledOpen, questScheduleNow } from './quest-schedule.js?v=12be9cf7';
import { TOOL_CLASSES } from './pack-slots-data.js?v=27047263';
import { BAG_DEFS } from './pack-slots.js?v=e6d9c845';
import { GAME_DAY_MS, GAME_EPOCH_MS } from './game-day.js?v=016ec791';

export const BIG_TOOLBOX = 'bag_toolbox_big';

/** The three Tiny Speck toolboxes: holding one opens the quest. */
export const TOOLBOXES = Object.freeze(['bag_toolbox_red', 'bag_toolbox_green', 'bag_toolbox_chrome']);

/**
 * Its price. The others cost 2,500 for 16 slots; 7,500 is three of them for the room of two. You pay for the pack
 * slot it saves, and it is the dearest thing either vendor sells (the Tool Vendor's Cauldron is 3,500).
 */
export const BIG_TOOLBOX_ITEM = Object.freeze({
  label: 'Big Toolbox',
  namePlural: 'Big Toolboxes',
  desc: 'A sturdy, metal-y, blue toolbox, twice as big inside as the others. It holds 32 tools.',
  baseCost: 7500,
  stackMax: 1,
  tags: Object.freeze(['bag']),
});

/** The vendors who sell the other toolboxes, each with the markup it puts on them (2,625 and 2,800 for 2,500). */
export const BIG_TOOLBOX_STORES = Object.freeze({ tools: 7875, hardware: 8400 });

/** A Tool or Hardware Vendor's stock with the Big Toolbox after its other toolboxes; null when nothing changes. */
export function withBigToolbox(profile) {
  const cost = Object.hasOwn(BIG_TOOLBOX_STORES, profile?.key) ? BIG_TOOLBOX_STORES[profile.key] : 0;
  if (!cost || !Array.isArray(profile.offers) || profile.offers.some((o) => o?.classTsid === BIG_TOOLBOX)) return null;
  const pays = Number(profile.buyMultiplier) || 0.66;
  const offer = { classTsid: BIG_TOOLBOX, label: BIG_TOOLBOX_ITEM.label, buyPrice: cost, sellPrice: Math.max(1, Math.floor(BIG_TOOLBOX_ITEM.baseCost * pays)) };
  const after = profile.offers.findLastIndex((o) => TOOLBOXES.includes(o?.classTsid)) + 1 || profile.offers.length;
  return { ...profile, offers: [...profile.offers.slice(0, after), offer, ...profile.offers.slice(after)] };
}

// —— The quest ——

export const EVERY_TOOL_QUEST = 'every_tool_in_the_box';
/** The counter the feature sends through engine.achievement, one for each new kind of tool (quest-offers.js). */
export const EVERY_TOOL_EVENT = 'every_tool_kinds_used';
export const EVERY_TOOL_NEED = 20;
/** daily_mechanics.js prerequisites: over level 4. */
export const EVERY_TOOL_LEVEL = 5;

/** Tools a vendor sells whose skill is none, or quick to learn (tests/big-toolbox-i699.test.js checks each). */
export const EASY_TOOLS = Object.freeze([
  'hatchet', 'watering_can', 'hoe', 'shovel', 'scraper', 'firefly_jar', // no skill
  'bubble_tuner', 'fruit_changing_machine', 'spice_mill', 'gassifier', // no skill, a craft may fail
  'knife_and_board', 'frying_pan', 'blender', 'cocktail_shaker', 'saucepan', 'mike_tyson_grill', // cooking
  'pick', 'ore_grinder', // Mining, then Refining
  'test_tube', // Alchemy
  'tinkertool', 'focusing_orb', 'still',
]);

/** Tagged as tools, but never used by themselves: the bear's two parts, a tool nobody can get, an old staff one. */
export const NOT_COUNTED = Object.freeze(['lips', 'moon', 'classic_axe', 'random_kindness']);

export function countsAsTool(cls) {
  return TOOL_CLASSES.has(cls) && !NOT_COUNTED.includes(cls);
}

export const EVERY_TOOL_DEF = Object.freeze({
  classTsid: EVERY_TOOL_QUEST,
  title: 'Every Tool in the Box',
  desc: `Use ${EVERY_TOOL_NEED} different tools in one game day. Chop, dig, water, mine, cook, scrape, tune: every kind of tool counts once. A game day is four hours, and the count starts over with each new one.`,
  offer: `Hey, kid. That's a nice toolbox. Ever use everything in it?<split butt_txt="Most of it." />Most of it! There are nearly fifty kinds of tool in Ur, and each was made by somebody who thought it was the best idea they ever had. I'd like to see ${EVERY_TOOL_NEED} of them put to work in one game day.<split butt_txt="${EVERY_TOOL_NEED}? In a day?" />Four hours is plenty. Mine something, cook something, water something, catch a Firefly. Each kind counts once, and your quest log keeps the list. If the day runs out, you start again with the next one. There's a bigger box in it for you.`,
  acceptLabel: "I'll get my tools!",
  completion: `${EVERY_TOOL_NEED} tools in one day! My favorite was the one with the handle. <split butt_txt="They all have handles." />And every one of them needs somewhere to live. Here, this holds twice as many as the others. If you ever want another, the Tool Vendor and the Hardware Vendor will sell you one. They only sell it to people who know what it's for.`,
  requirements: Object.freeze([
    Object.freeze({ id: 'etb1', type: 'counter', name: EVERY_TOOL_EVENT, num: EVERY_TOOL_NEED, classId: 'bag_toolbox_red', desc: 'Use different tools in one game day' }),
  ]),
  // One Big Toolbox and nothing else. The site credits it once per character (economy.json credits.quests).
  rewards: Object.freeze({ items: Object.freeze({ 0: Object.freeze({ class_tsid: BIG_TOOLBOX, label: BIG_TOOLBOX_ITEM.label, count: 1 }) }) }),
  prereqQuests: Object.freeze([]),
  isJob: false,
  autoComplete: false,
  isRepeatable: false,
  isEmergency: false,
  isMultiplayer: false,
  hideQuestlog: false,
  familiarTurnin: false,
  silentComplete: false,
  showAlert: false,
  prerequisites: Object.freeze([Object.freeze({ condition: 'over_level', value: EVERY_TOOL_LEVEL - 1, not: 0 })]),
  endNpcs: Object.freeze([]),
  locations: Object.freeze([]),
  instanced: false,
  needsStart: false,
  hasCanOffer: false,
  offerTriggers: Object.freeze([]),
  solo: true,
  // The familiar's own offer path never offers it (quest-offers.js eligibleTrigger): the feature does.
  custom: true,
  ours: true,
  offerNote: 'ours (I699): the Magic Rock offers it on the streets to a level 5 player who has a toolbox',
});

/** Merge the quest into the quest catalog (js/content-catalogs.js), leaving quests.json Tiny Speck's. */
export function withEveryToolQuest(catalog) {
  if (!catalog || typeof catalog !== 'object' || catalog[EVERY_TOOL_QUEST]) return catalog;
  return { ...catalog, [EVERY_TOOL_QUEST]: JSON.parse(JSON.stringify(EVERY_TOOL_DEF)) };
}

export function everyToolDone(questState) {
  return (questState?.completed || []).includes(EVERY_TOOL_QUEST);
}

export function everyToolActive(questState) {
  return Boolean(questState?.active?.[EVERY_TOOL_QUEST]) && !everyToolDone(questState);
}

/** PURE: may the rock offer it now? On an open street, level 5, a toolbox in the pack, its date come, not taken or done. */
export function everyToolToOffer(questState, { onStreet = false, level = 0, inv = {}, now = questScheduleNow() } = {}) {
  if (!questState || !onStreet || Number(level) < EVERY_TOOL_LEVEL) return false;
  if (questState.active?.[EVERY_TOOL_QUEST] || everyToolDone(questState)) return false;
  if (![...TOOLBOXES, BIG_TOOLBOX].some((c) => Number(inv?.[c]) > 0)) return false;
  return questScheduledOpen(EVERY_TOOL_QUEST, now);
}

// —— The day's count ——

/** The game day `now` falls in, as a label a save keeps (offers.distinct takes letters, digits and dashes). */
export function toolDay(now) {
  return `day-${Math.floor((Number(now) - GAME_EPOCH_MS) / GAME_DAY_MS)}`;
}

const kept = (questState) => questState?.offers?.distinct?.[EVERY_TOOL_QUEST] || {};

/** PURE: the tools counted on game day `day`, in the order they were used. */
export function toolsCounted(questState, day) {
  const row = kept(questState);
  return row.day?.[0] === day && Array.isArray(row.tools) ? row.tools.filter(countsAsTool) : [];
}

/** A new game day clears the count, the quest's own number with it. True when something was cleared. */
export function rollToolDay(questState, day) {
  if (!everyToolActive(questState)) return false;
  const row = kept(questState);
  if (row.day?.[0] === day) return false;
  const progress = (questState.active[EVERY_TOOL_QUEST].progress ||= {});
  const had = Number(progress[EVERY_TOOL_EVENT]) > 0 || (row.tools || []).length > 0;
  ((questState.offers ||= {}).distinct ||= {})[EVERY_TOOL_QUEST] = { day: [day], tools: [] };
  progress[EVERY_TOOL_EVENT] = 0;
  return had;
}

/**
 * Note that `cls` was used on game day `day`. Returns true when it is a kind not counted yet today: the caller
 * then sends EVERY_TOOL_EVENT once, which takes the quest's number from the tools before it to all of them.
 */
export function noteTool(questState, cls, day) {
  if (!everyToolActive(questState) || !countsAsTool(cls)) return false;
  rollToolDay(questState, day);
  const row = kept(questState);
  if (row.tools.includes(cls)) return false;
  // The list is the truth: a number that drifted (an older game counted nothing, or a hand on it) is set right.
  questState.active[EVERY_TOOL_QUEST].progress[EVERY_TOOL_EVENT] = Math.min(row.tools.length, EVERY_TOOL_NEED);
  row.tools.push(cls);
  return true;
}

/** Tools whose recipes another tool can make (making.js TOOL_STAND_INS): which one was used shows only in its wear. */
const SHARED_RECIPES = Object.freeze(['ore_grinder', 'grand_ol_grinder', 'spindle', 'splendid_spindle']);

/** PURE: the tool a game event shows was used, or ''. Only what a carried-out use sends. */
export function toolFromEvent(counter) {
  const c = String(counter || '');
  const made = c.match(/^making_tool_output:([a-z_]+):/);
  if (made) return countsAsTool(made[1]) && !SHARED_RECIPES.includes(made[1]) ? made[1] : '';
  if (c === 'meditation_seconds') return 'focusing_orb';
  if (c === 'firefly_jar:fireflies_caught') return 'firefly_jar';
  if (c === 'still:collected_in_pol' || c === 'make_hooch') return 'still';
  if (/^(?:players_hugged|players_high_fived|players_mooned|players_garlic_kissed|kissed)(?::|$)/.test(c)) return 'emotional_bear';
  if (/^snap(?:_hub)?:/.test(c)) return 'camera';
  return '';
}

/**
 * The quest log's lines under the count (game.js drawQuestLogCard): which tools today's count has, and when it
 * starts over. `name(cls)` names a tool.
 */
export function everyToolLog(tools, name, msLeft) {
  const left = Math.max(1, Math.ceil(Number(msLeft) / 60000));
  const time = left >= 60 ? `${Math.floor(left / 60)} h ${left % 60} min` : `${left} min`;
  return [
    tools.length ? `Counted today: ${tools.map(name).join(', ')}.` : 'No tools counted yet today.',
    `The count starts over with the new game day, in ${time}.`,
  ];
}

/** The bags' own table says how much it holds; the words above must agree (tests). */
export const BIG_TOOLBOX_SLOTS = BAG_DEFS[BIG_TOOLBOX].capacity;
