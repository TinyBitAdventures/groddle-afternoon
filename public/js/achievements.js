/**
 * Achievement (badge) runner over mined GSJS catalog.
 */

import { noteCurrants } from './currants-note.js?v=413baa0a';
import { getAchievementCatalog } from './content-catalogs.js?v=cf9474b6';
import { applyRewards } from './quests.js?v=912f0f5e';
import { achievementRewardModifier, scaleRewards } from './imagination-effects.js?v=97efb054';
import { ACHIEVEMENT_CONDITION_WORDS } from './achievement-words.js?v=94ce7d22';
import { BADGE_HUB_STREETS, BADGE_PART_GROUPS } from './badge-parts-data.js?v=7564461c';

export function createAchievementState() {
  return {
    /** @type {Record<string, { progress: Record<string, number> }>} */
    progress: {},
    /** @type {string[]} */
    unlocked: [],
    /** Distinct labels seen per counter group, for group_count conditions. @type {Record<string, string[]>} */
    groups: {},
  };
}

/**
 * Record a counter's label under its group and return the group's distinct
 * label count (inc_achievements.js: group_count conditions compare
 * counters_get_group_count, the number of labels in the group). A group may
 * itself contain a colon (`VERB:iconize`), so the caller passes it.
 */
export function noteGroupLabel(state, group, label) {
  if (!group || !label) return 0;
  if (!state.groups || typeof state.groups !== 'object') state.groups = {};
  const list = state.groups[group] || (state.groups[group] = []);
  if (!list.includes(label)) list.push(label);
  return list.length;
}

/** Distinct labels recorded for a group. */
export function groupLabelCount(state, group) {
  return state?.groups?.[group]?.length || 0;
}

/** Build the exact GSJS `group:label` counter key used by achievement conditions. */
export function achievementCounter(group, name) {
  const safeGroup = String(group || '').trim();
  const safeName = String(name || '').trim();
  return safeGroup && safeName ? `${safeGroup}:${safeName}` : '';
}

/**
 * The key a condition's words are written under in achievement-words.js: its counter
 * `group:name`, or the group alone when the name is just the condition's own id (a
 * group_sum or group_count condition, which has no label of its own).
 */
export function achievementConditionWordKey(condition = {}) {
  const group = String(condition.group || '').trim();
  const name = String(condition.name || '').trim();
  if (!group) return '';
  if (!name || name === String(condition.id ?? '').trim()) return group;
  return `${group}:${name}`;
}

/** Words a player may read: no counter keys, ids or code (#863, R65). */
export function isPlayerWords(text) {
  const s = String(text || '').trim();
  return Boolean(s) && !/[:_]/.test(s) && !/^\d+$/.test(s) && !/[a-z]\d|\d[a-z]/i.test(s) && !/\b[A-Z]{3,}\b/.test(s);
}

/**
 * #2288: server-tracked daily hi badges whose catalog entries have no static GSJS conditions.
 * When `hiDaily` ({ saidHi, jackpot }) is passed into browseAchievementLog / getAchievementProgress,
 * today's progress is surfaced cleanly while locked.
 */
export const HI_DAILY_BADGES = Object.freeze({
  hi_and_mighty: Object.freeze({ key: 'jackpot', num: 17, label: 'Mega-His today', group: 'hi_daily', name: 'jackpot' }),
  social_butterfly: Object.freeze({ key: 'saidHi', num: 53, label: 'Players greeted today', group: 'hi_daily', name: 'said_hi' }),
});

/**
 * One badge condition's row words. The mined data only names a counter key and an id, so the
 * words are written in achievement-words.js; an item
 * row uses the item's name. Never a key: anything unknown reads "Progress" (#863, R65).
 */
export function achievementConditionLabel(condition = {}, catalogLabel = '') {
  const name = String(condition.name || '').trim();
  if (String(condition.group || '').trim() === 'hi_daily') {
    for (const spec of Object.values(HI_DAILY_BADGES)) {
      if (spec.name === name) return spec.label;
    }
  }
  // has_currants: the currants held (Pennypincher, Moneybags, Lovable Skinflint).
  if (condition.type === 'has_currants') return 'Currants';
  // time_played counts seconds; achievementConditionText shows it in hours.
  if (String(condition.group || '').trim() === 'time_played') return 'Hours Played';

  // Hub Completists count streets seen in one hub: a `streets_visited_in_hub`
  // counter named number_<hub>, or Haraiva's group_count over
  // `streets_visited_in_hub_116`. Both read like the other exploring badges.
  if (/^streets_visited_in_hub(_\d+)?$/.test(String(condition.group || '').trim())) return 'Locations Visited';

  const musicblock = name.match(/^musicblock_(d_green|d_red|d_blue|b_brown|x_shiny)_(\d{2})$/i);
  if (musicblock) {
    const collection = { d_green: 'DG', d_red: 'DR', d_blue: 'DB', b_brown: 'BB', x_shiny: 'XS' }[musicblock[1].toLowerCase()];
    return `Musicblock ${collection}-${Number(musicblock[2])}`;
  }

  const written = ACHIEVEMENT_CONDITION_WORDS[achievementConditionWordKey(condition)];
  if (written) return written;
  const knownLabel = String(catalogLabel || '').trim();
  if (knownLabel && knownLabel !== name && isPlayerWords(knownLabel)) return knownLabel;
  return 'Progress';
}

const TRANT_FRUIT_CLASSES = Object.freeze({
  trant_fruit: 'cherry',
  trant_egg: 'egg_plain',
  trant_bean: 'bean_plain',
  trant_bubble: 'plain_bubble',
  trant_spice: 'all_spice',
  trant_gas: 'general_vapour',
});

/**
 * Translate a successful world verb into canonical GSJS achievement events.
 * Harvesting emits one per-tree action plus an item-count event, while animal
 * and care verbs emit their exact single counter.
 */
export function worldVerbAchievementCounters(classTsid, verbId, result = null) {
  const classId = String(classTsid || '').trim();
  const verb = String(verbId || '').split(':')[0].trim();
  if (/^npc_(?:piggy|chicken|butterfly)$/.test(classId)) {
    if (['pet', 'nibble', 'squeeze', 'massage', 'milk'].includes(verb)) {
      const rows = [{ counter: achievementCounter(classId, verb), amount: 1 }];
      // npc_chicken.js:1557: a successful squeeze also counts chicken:squoze (Hen Hugger).
      if (classId === 'npc_chicken' && verb === 'squeeze') rows.push({ counter: 'chicken:squoze', amount: 1 });
      // npc_butterfly.js:1124 onMassageComplete: butterflies:massaged (Butterfly Whisperer).
      if (classId === 'npc_butterfly' && verb === 'massage') rows.push({ counter: 'butterflies:massaged', amount: 1 });
      return rows;
    }
    // G282: npc_butterfly.js:679, a song sung counts butterflies:sung_to; items/item.js:738
    // notifyVerb counts npc_butterfly:sing_to (the class:verb every verb counts).
    if (classId === 'npc_butterfly' && verb === 'sing_to') {
      return [
        { counter: 'npc_butterfly:sing_to', amount: 1 },
        { counter: 'butterflies:sung_to', amount: 1 },
      ];
    }
    // I936: a starving street Piggy fed (js/bacon-saver.js; game.js keeps `starvingFed` only on one that counts).
    if (classId === 'npc_piggy' && verb === 'feed' && result?.starvingFed === true) return [{ counter: 'npc_piggy:starving_fed', amount: 1 }];
    return [];
  }
  // #859, include/mining.js 355-356: a swing that got ore counts nodes_mined:<rock_type> once (the
  // Mined for ore badges) and rocks_mined:<rock_type> by the chunks. rock_type is the ore made.
  if ((/^rock_(?:metal|dullite|beryl|sparkly)_\d+$/.test(classId) || classId === 'mineable_rock') && verb === 'mine') {
    const items = result?.effects?.items || {};
    const ore = MINED_ORES.find((id) => (Number(items[id]) || 0) > 0);
    if (!ore) return [];
    return [
      { counter: achievementCounter('nodes_mined', ore), amount: 1 },
      { counter: achievementCounter('rocks_mined', ore), amount: Math.floor(Number(items[ore])) },
    ];
  }
  // wood_tree.js:794 (and wood_tree_enchanted.js:825): every finished harvest.
  if (classId === 'wood_tree' && verb === 'harvest') {
    return [{ counter: 'completed_harvest:wood_tree', amount: 1 }];
  }
  if (/^trant_(?:fruit|egg|bean|bubble|spice|gas)$/.test(classId)) {
    if (verb === 'pet') {
      return [{ counter: achievementCounter('trants_petted', classId), amount: 1 }];
    }
    if (verb === 'water') {
      return [{ counter: achievementCounter('trants_watered', classId), amount: 1 }];
    }
    if (verb === 'harvest') {
      const harvest = result?.harvest || result || {};
      const fruitClass = String(harvest.fruitClass || TRANT_FRUIT_CLASSES[classId]);
      const baseAmount = Math.max(1, Math.floor(Number(harvest.baseAmount) || 1));
      return [
        { counter: achievementCounter('trants_harvested', classId), amount: 1 },
        { counter: achievementCounter('trants_fruit_harvested', fruitClass), amount: baseAmount },
      ];
    }
  }
  return [];
}

/**
 * I1609, wood_tree.js 983 and 993 (wood_tree_enchanted.js 973, 983): a Wood Tree petted or watered
 * counts trants_petted / trants_watered like any tree, for the twelve tree badges. Badge progress
 * only (applyAchievementProgress, never a game event): quests, Feats and hall goals already count
 * the same care as wood_tree:pet and wood_tree:water. null for anything else.
 */
export function woodTreeCareBadge(target, verbId) {
  if (target?.classId !== 'wood_tree' && target?.classId !== 'wood_tree_enchanted') return null;
  const group = { pet: 'trants_petted', water: 'trants_watered' }[String(verbId || '').split(':')[0]];
  if (!group) return null;
  const enchanted = target.classId === 'wood_tree_enchanted' || target.state?.enchanted === true;
  return achievementCounter(group, enchanted ? 'wood_tree_enchanted' : 'wood_tree');
}

/** The ores a rock gives (each rock_*.js classProps rock_type). */
const MINED_ORES = Object.freeze(['metal_rock', 'dullite', 'beryl', 'sparkly']);

/** Tools tagged cookingtool in GSJS (catalog_tags.js; tinkertool.js 363 hasTag('cookingtool')). */
export const COOKING_TOOLS = Object.freeze(['awesome_pot', 'blender', 'cocktail_shaker', 'frying_pan', 'knife_and_board', 'mike_tyson_grill', 'saucepan']);

/**
 * #860, a Tinkertool repair (tools.js repairToolCondition):
 * - tinkertool.js onTick 423: every repair tick counts tool_units_repaired:<tool> by the
 *   tick's repair (details.tool_wear, the rank's repair per second), even a last tick past full.
 * - endRepair 362-365: a cooking tool repaired to full from half its life or less (the
 *   percentage_wear taken at startRepair 508) counts cookingtools_repaired:<tool>.
 */
export function toolRepairAchievementCounters(classTsid, { ticks = 0, perTick = 0, full = false, startRemaining = 0, capacity = 0 } = {}) {
  const tool = String(classTsid || '').trim();
  const rows = [];
  const units = Math.max(0, Math.floor(Number(ticks) || 0)) * Math.max(0, Math.floor(Number(perTick) || 0));
  if (tool && units > 0) rows.push({ counter: achievementCounter('tool_units_repaired', tool), amount: units });
  const cap = Number(capacity) || 0;
  if (tool && full && COOKING_TOOLS.includes(tool) && cap > 0 && (Number(startRemaining) || 0) / cap <= 0.5) {
    rows.push({ counter: achievementCounter('cookingtools_repaired', tool), amount: 1 });
  }
  return rows;
}

/**
 * #860, player.js 269-276: time played counts under time_played:<Y-M-D> (the local day),
 * in seconds; Major Player is the group's sum (39,600 = 11 hours).
 */
export function timePlayedCounter(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return achievementCounter('time_played', `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`);
}

/** A gap longer than this between two looks at the clock is the machine asleep or the tab frozen: it counts nothing. */
export const PLAYED_GAP_MAX_S = 300;

/**
 * Seconds of logged-in time between two looks at the clock (player.js 269-276 counted every second
 * from login to logout, the game open in the background included). A wall-clock gap, so a hidden
 * tab's slowed timers lose nothing; a gap over PLAYED_GAP_MAX_S (sleep, suspend, a frozen tab) or
 * a clock that went back counts 0.
 */
export function playedGapSeconds(prevAt, now) {
  if (!(Number(prevAt) > 0)) return 0;
  const s = (Number(now) - Number(prevAt)) / 1000;
  return Number.isFinite(s) && s > 0 && s <= PLAYED_GAP_MAX_S ? s : 0;
}

/**
 * #860, inc_stats.js stats_add_currants 813-836: Pennypincher, Moneybags and Lovable Skinflint
 * (has_currants) come the moment a gain leaves the player holding that many currants. The rows
 * show the currants held (they go down as currants are spent). `before` null: the first look
 * (a load), which shows the balance and grants nothing, as Glitch checked only on a gain.
 */
export function currantsAchievementUpdates(state, currants, before = null, pc = null) {
  const held = Math.max(0, Math.floor(Number(currants) || 0));
  const gained = before != null && held > (Number(before) || 0);
  const updates = [];
  for (const [id, def] of Object.entries(getAchievementCatalog())) {
    const conds = def.conditions || [];
    if (!conds.length || !conds.every((c) => c.type === 'has_currants')) continue;
    if (state.unlocked.includes(id)) continue;
    if (gained && conds.every((c) => held >= c.num)) {
      const r = unlockAchievement(state, id, pc);
      if (r.ok) updates.push({ classTsid: id, unlocked: true, rewards: r.rewards, def });
      continue;
    }
    const prog = {};
    for (const c of conds) prog[c.name] = Math.min(c.num, held);
    if (held > 0) state.progress[id] = { progress: prog };
    else delete state.progress[id];
  }
  return updates;
}

/**
 * The labels a group_count counter already holds somewhere else in the save (street-jobs
 * phasesContributed for job_contributions, #860): record them and show the count on every
 * group_count badge of the group. Progress only: a badge still unlocks on the counter's next
 * increment (applyAchievementProgress), as Glitch checked on an increment.
 */
export function syncAchievementGroup(state, group, labels = []) {
  let n = 0;
  for (const label of labels || []) n = noteGroupLabel(state, group, String(label || '')) || n;
  n = groupLabelCount(state, group);
  if (!n) return 0;
  for (const [id, def] of Object.entries(getAchievementCatalog())) {
    if (state.unlocked.includes(id)) continue;
    const conds = (def.conditions || []).filter((c) => c.type === 'group_count' && c.group === group);
    if (!conds.length) continue;
    if (!state.progress[id]) state.progress[id] = { progress: {} };
    for (const c of conds) {
      const cur = state.progress[id].progress[c.name] || 0;
      state.progress[id].progress[c.name] = Math.min(c.num, Math.max(cur, n));
    }
  }
  return n;
}

/** One condition's row in the Achievements window: "<what>: <current> / <target>". */
export function achievementConditionText(condition = {}, catalogLabel = '') {
  const cur = Math.max(0, Number(condition.current) || 0);
  const num = Math.max(0, Number(condition.num) || 0);
  // time_played is seconds: shown in hours, to one decimal place.
  if (String(condition.group || '') === 'time_played') {
    const h = (s) => String(Math.floor((s / 3600) * 10) / 10);
    return `Hours Played: ${h(cur)} / ${h(num)}`;
  }
  const n = (v) => (condition.type === 'has_currants' ? v.toLocaleString('en-US') : String(v));
  return `${achievementConditionLabel(condition, catalogLabel)}: ${n(cur)} / ${n(num)}`;
}

/**
 * #920 (Austin 2026-12-02): a "collect them all" condition's parts, each done or not yet, from the
 * labels the save holds (state.groups, recorded by applyAchievementProgress) and every part the
 * game has (js/badge-parts-data.js, tools/badge-parts/build.mjs). null for any other condition.
 * `any` is the count that earns it when that is fewer than all of them (Domestic Completist:
 * any 27 of the 30 pieces), else 0.
 */
export function achievementConditionParts(condition = {}, state = null) {
  const hub = completistHubOf(condition);
  if (hub && BADGE_HUB_STREETS[hub]) return completistStreetParts(condition, hub, state);
  const group = String(condition.group || '');
  const rows = condition.type === 'group_count' ? BADGE_PART_GROUPS[group] : null;
  if (!rows) return null;
  const have = new Set(state?.groups?.[group] || []);
  const parts = rows.map(([label, name]) => ({ label, name, done: have.has(label) }));
  const num = Math.max(0, Number(condition.num) || 0);
  return {
    group, parts, done: parts.filter((p) => p.done).length, any: num && num < parts.length ? num : 0,
    // calls1203: more than the game has (Epic Poet asks for 3 epics; only 2 survive in the Feats data).
    short: num > parts.length ? num : 0,
  };
}

/**
 * hunt1203: the region a Completist condition counts: `streets_visited_in_hub:number_<hub>` (a
 * counter) or a group count over `streets_visited_in_hub_<hub>` (Haraiva's); null for any other.
 */
export function completistHubOf(condition = {}) {
  if (condition.type === 'group_count') return /^streets_visited_in_hub_(\d+)$/.exec(String(condition.group || ''))?.[1] || null;
  if (String(condition.group || '') !== 'streets_visited_in_hub') return null;
  return /^number_(\d+)$/.exec(String(condition.name || ''))?.[1] || null;
}

/**
 * hunt1203 (Austin 2026-12-03): a region Completist's streets (js/badge-parts-data.js
 * BADGE_HUB_STREETS), each ticked once seen (state.groups.streets_visited_in_hub_<hub>, what
 * js/exploration.js counts; Naraka's from locations_visited, as js/hell.js keeps its own count),
 * and `lost`, the region map's streets the archive lost. Only playable streets are listed and seeing
 * them all earns it (exploration.js tops the count up), so it is never "can't be earned yet".
 */
function completistStreetParts(condition, hub, state) {
  const entry = BADGE_HUB_STREETS[hub];
  const group = `streets_visited_in_hub_${hub}`;
  const have = new Set([...(state?.groups?.[group] || []), ...(hub === '40' ? state?.groups?.locations_visited || [] : [])]);
  const parts = entry.streets.map(([label, name]) => ({ label, name, done: have.has(label) }));
  const num = Math.max(0, Number(condition.num) || 0);
  return {
    group, parts, done: parts.filter((p) => p.done).length, any: num && num < parts.length ? num : 0, short: 0, lost: entry.lost,
  };
}

/**
 * calls1203 (Austin 2026-12-02, card epic): a badge that asks for more parts than the game has, so
 * nobody can earn it yet (Epic Poet 3, Epic Urian 7, Covered in Epic Win 13 epics; Glitch's archive
 * keeps only 2 epics, inc_data_feats_prod.js epic_id). Shown, marked, never hidden.
 */
export const CANT_EARN_YET_TEXT = "Can't be earned yet";

/** Whether a badge's conditions ask for more parts than the game has (CANT_EARN_YET_TEXT). */
export function achievementOutOfReach(def) {
  return (def?.conditions || []).some((c) => Boolean(achievementConditionParts(c)?.short));
}

/** The line under a parts list: how many earn it when fewer than all, or that none can yet. */
export function achievementPartsNote(parts) {
  if (parts?.short) return `${CANT_EARN_YET_TEXT}: it needs ${parts.short} of these, and only ${parts.parts.length} are in the game.`;
  if (parts?.any) return `Any ${parts.any} of these ${parts.parts.length} earn it.`;
  // hunt1203: a Completist says how many of its region map's streets the archive lost.
  if (parts?.lost) return `The archive lost ${parts.lost} other street${parts.lost === 1 ? '' : 's'} on this region's map, so seeing these ${parts.parts.length} earns it.`;
  return '';
}

/** Backward-compatible first counter for code that only expects one event. */
export function worldVerbAchievementCounter(classTsid, verbId, result = null) {
  return worldVerbAchievementCounters(classTsid, verbId, result)[0]?.counter || '';
}

/** Canonical counter for one successfully completed Making tool cycle. */
export function makingToolAchievementCounter(toolClassTsid) {
  return achievementCounter('making_tool', toolClassTsid);
}

const FURNITURE_DECOS = Object.freeze(['furniture_roomdeco', 'furniture_ceilingdeco', 'furniture_walldeco', 'furniture_tabledeco']);
const FURNITURE_CABINETS = Object.freeze(['bag_furniture_cabinet', 'bag_furniture_smallcabinet', 'bag_furniture_wallcabinet', 'bag_furniture_refrigerator']);
const FURNITURE_LAMPS = Object.freeze(['furniture_floorlamp', 'furniture_ceilinglamp', 'furniture_tablelamp', 'furniture_walllamp']);
const FURNITURE_SEATS = Object.freeze(['furniture_stool', 'furniture_bench', 'furniture_sofa', 'furniture_armchair', 'furniture_chair', 'furniture_loveseat']);

/**
 * Counters one finished Making unit adds beyond making_tool / making_known_*,
 * by tool, for the unit's recipe outputs ([{ classTsid, qty }]):
 * - ore_grinder.js / grand_ol_grinder.js:612 onCrushComplete: every output
 *   counts elements_refined:<output> by the amount made (Refiner badges).
 * - smelter.js:565, 583 onSmeltComplete: smelter:ingots_created by the ingots
 *   made, smelter:metal_smelted by the Metal Rocks used (5 per ingot).
 * - crystallizer.js crystalmalize: items/item.js:738 notifyVerb counts
 *   crystallizer:crystalmalize once per successful verb (one Plain Crystal).
 * - construction_tool.js:314-328 onMakingComplete: furniture_made:<piece> and
 *   furniture_items:made for every piece (its note_pole / wall_segment guard is
 *   always true), plus furniture_decos / furniture_cabinets / furniture_lamps /
 *   furniture_seats.
 * - loomer.js:314-316 onMakingComplete: a Rug (recipe 296) counts
 *   furniture_made:furniture_rug (Domestic Completist), nothing else.
 * - spindle.js / splendid_spindle.js:431-438 onSpinComplete, once per spin
 *   (`spin` = { unitIndex, batchQty, string }): spun:straight_to_string when
 *   the Giants turned the thread to String, spun:two_thousand_fiber when the
 *   spin used 2,051 Fiber or more (seven per Thread).
 */
export function makingOutputAchievementCounters(toolClassTsid, outputs = [], spin = null) {
  const tool = String(toolClassTsid || '');
  const rows = [];
  if ((tool === 'spindle' || tool === 'splendid_spindle') && spin) {
    const unit = Math.floor(Number(spin.unitIndex) || 0);
    const qty = Math.floor(Number(spin.batchQty) || 0);
    if (unit === 1 && spin.string) rows.push({ counter: 'spun:straight_to_string', amount: 1 });
    if (unit === qty && qty * 7 >= 2051) rows.push({ counter: 'spun:two_thousand_fiber', amount: 1 });
  }
  for (const out of outputs || []) {
    const classTsid = String(out?.classTsid || '');
    const qty = Math.max(0, Math.floor(Number(out?.qty) || 0));
    if (!classTsid || !qty) continue;
    if (tool === 'ore_grinder' || tool === 'grand_ol_grinder') {
      rows.push({ counter: achievementCounter('elements_refined', classTsid), amount: qty });
    } else if (tool === 'smelter' && classTsid === 'plain_metal') {
      rows.push({ counter: 'smelter:ingots_created', amount: qty });
      rows.push({ counter: 'smelter:metal_smelted', amount: qty * 5 });
    } else if (tool === 'crystallizer') {
      rows.push({ counter: 'crystallizer:crystalmalize', amount: 1 });
    } else if (tool === 'construction_tool') {
      // construction_tool.js:314: every piece made counts toward Domestic Completist.
      rows.push({ counter: achievementCounter('furniture_made', classTsid), amount: qty });
      rows.push({ counter: 'furniture_items:made', amount: qty });
      if (FURNITURE_DECOS.includes(classTsid)) rows.push({ counter: 'furniture_decos:made', amount: qty });
      else if (FURNITURE_CABINETS.includes(classTsid)) rows.push({ counter: 'furniture_cabinets:made', amount: qty });
      else if (FURNITURE_LAMPS.includes(classTsid)) rows.push({ counter: 'furniture_lamps:made', amount: qty });
      else if (FURNITURE_SEATS.includes(classTsid)) rows.push({ counter: 'furniture_seats:made', amount: qty });
    } else if (tool === 'loomer' && classTsid === 'furniture_rug') {
      // R62: loomer.js 314-316 onMakingComplete (recipe 296): a rug woven counts as furniture made.
      rows.push({ counter: achievementCounter('furniture_made', classTsid), amount: qty });
    }
  }
  return rows;
}

/**
 * Counters for eating or drinking `count` of an item with its own Eat / Drink
 * verb (buff herbs' Munch / Activate verbs are not food_eat):
 * - include/food.js:194-201 food_eat: meals_eaten:<class> once per eat when
 *   base_cost x count > 10 ("Do not count small things like single cherries"),
 *   and items_eaten:<class> by count.
 * - include/drink.js:123-125 drink: items_drank:<class> by count, and
 *   items_drank:alcohol when the item carries the alcohol tag.
 */
export function consumeAchievementCounters(classTsid, { kind = 'food', tags = [], baseCost = 0, count = 1 } = {}) {
  const id = String(classTsid || '').trim();
  const n = Math.max(1, Math.floor(Number(count) || 1));
  if (!id) return [];
  if (kind === 'drink') {
    const rows = [{ counter: achievementCounter('items_drank', id), amount: n }];
    if ((tags || []).includes('alcohol')) rows.push({ counter: 'items_drank:alcohol', amount: n });
    return rows;
  }
  const rows = [];
  if ((Number(baseCost) || 0) * n > 10) rows.push({ counter: achievementCounter('meals_eaten', id), amount: 1 });
  rows.push({ counter: achievementCounter('items_eaten', id), amount: n });
  return rows;
}

/**
 * GSJS achievements_set(group, label, 0): a streak counter starting over
 * (player.js:991, coin_count:days_maxed after a day under 100 quoins). Every
 * locked badge with that exact condition loses its progress on it.
 */
export function resetAchievementCounter(state, counterName) {
  const cat = getAchievementCatalog();
  let reset = 0;
  for (const [id, def] of Object.entries(cat)) {
    if (state.unlocked.includes(id)) continue;
    const prog = state.progress?.[id]?.progress;
    if (!prog) continue;
    for (const c of def.conditions || []) {
      if (`${c.group}:${c.name}` === counterName && prog[c.name]) {
        prog[c.name] = 0;
        reset += 1;
      }
    }
  }
  return reset;
}

/**
 * players/inc_stores.js:225-235 stores_buy: one vendor purchase whose total
 * cost reaches 1,009 / 2,003 / 5,003 currants grants Big Spender,
 * El Big Spenderino and Moneybags Magoo.
 */
export function purchaseAchievementUpdates(state, totalCost, pc = null) {
  const cost = Math.max(0, Number(totalCost) || 0);
  const updates = [];
  const note = (classTsid, r) => {
    if (r.ok) updates.push({ classTsid, unlocked: true, rewards: r.rewards, def: r.def });
  };
  if (cost >= 1009) note('big_spender', unlockAchievement(state, 'big_spender', pc));
  if (cost >= 2003) note('el_big_spenderino', unlockAchievement(state, 'el_big_spenderino', pc));
  if (cost >= 5003) note('moneybags_magoo', unlockAchievement(state, 'moneybags_magoo', pc));
  return updates;
}

/**
 * Deterministic QA helper: put every condition for one badge `distance` events
 * from completion without granting its rewards early.
 */
export function seedAchievementNearCompletion(state, classTsid, distance = 1) {
  const def = getAchievementCatalog()[classTsid];
  if (!def) return { ok: false, reason: 'unknown', def: null };
  const gap = Math.max(1, Math.floor(Number(distance) || 1));
  state.unlocked = state.unlocked.filter((id) => id !== classTsid);
  const progress = {};
  for (const condition of def.conditions || []) {
    progress[condition.name] = Math.max(0, (Number(condition.num) || 0) - gap);
    // #920: a group count's parts list shows as many done as the count says (the first ones).
    const parts = condition.type === 'group_count' ? BADGE_PART_GROUPS[condition.group] : null;
    if (parts) for (const [label] of parts.slice(0, progress[condition.name])) noteGroupLabel(state, condition.group, label);
    // hunt1203: a region Completist's streets too.
    const hub = completistHubOf(condition);
    const streets = hub && !parts ? BADGE_HUB_STREETS[hub]?.streets : null;
    if (streets) for (const [label] of streets.slice(0, progress[condition.name])) noteGroupLabel(state, hub === '40' ? 'locations_visited' : `streets_visited_in_hub_${hub}`, label);
  }
  state.progress[classTsid] = { progress };
  return { ok: true, reason: 'seeded', def, progress: { ...progress } };
}

export function listAchievements(filter = 'all') {
  const cat = getAchievementCatalog();
  const rows = Object.values(cat);
  if (filter === 'secret') return rows.filter((a) => a.isSecret);
  if (filter && filter !== 'all') return rows.filter((a) => a.category === filter);
  return rows;
}

export function achievementCategoryLabel(category = '') {
  const value = String(category || '').trim();
  if (!value) return 'Other';
  return value.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function achievementCategories() {
  const categories = new Set(
    Object.values(getAchievementCatalog()).map((def) => String(def.category || '').trim())
  );
  return [...categories]
    .sort((a, b) => achievementCategoryLabel(a).localeCompare(achievementCategoryLabel(b)));
}

function achievementSearchText(row) {
  if (row.redacted) return 'secret achievement';
  return [
    row.def.name,
    row.def.desc,
    row.def.statusText,
    achievementCategoryLabel(row.def.category),
    ...(row.conditions || []).flatMap((condition) => [
      achievementConditionLabel(condition),
      condition.name,
    ]),
  ]
    .filter(Boolean)
    .join(' ')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Idea I311 (a player's, Austin's OK 2026-12-02; ours: Glitch's client had no badge browser): a badge
 * not begun says "Not started" on its card, as the window's filter does, so it never reads as locked
 * or broken. A secret one not begun keeps its own words (Secret Achievement).
 */
export const NOT_STARTED_TEXT = 'Not started';
export function achievementStatusNote(row) {
  return row && !row.redacted && !row.unlocked && row.status === 'locked' ? NOT_STARTED_TEXT : '';
}

/**
 * Full catalog browser model. Locked secret badges remain anonymous until the
 * player starts or unlocks them, so search does not accidentally reveal them.
 */
export function browseAchievementLog(state, {
  status = 'all',
  category = 'all',
  query = '',
  hiDaily = null,
} = {}) {
  const safeStatus = ['all', 'unlocked', 'progress', 'locked'].includes(status)
    ? status
    : 'all';
  const selectedCategory = String(category || 'all');
  const safeCategory = selectedCategory === '__other' ? '' : selectedCategory;
  const tokens = String(query || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const unlocked = new Set(state.unlocked || []);
  const progressing = new Set(Object.keys(state.progress || {}));
  const rows = Object.values(getAchievementCatalog()).map((def) => {
    const progress = getAchievementProgress(state, def.classTsid, { hiDaily });
    const hasDailyProgress = Boolean(
      !progress?.unlocked
      && hiDaily
      && HI_DAILY_BADGES[def.classTsid]
      && (progress?.conditions || []).some((c) => c.current > 0)
    );
    const rowStatus = progress?.unlocked
      ? 'unlocked'
      : progressing.has(def.classTsid) || hasDailyProgress
        ? 'progress'
        : 'locked';
    return {
      ...progress,
      def,
      unlocked: unlocked.has(def.classTsid),
      status: rowStatus,
      redacted: Boolean(def.isSecret && rowStatus === 'locked'),
    };
  });
  const rank = { unlocked: 0, progress: 1, locked: 2 };
  return rows
    .filter((row) => safeStatus === 'all' || row.status === safeStatus)
    .filter((row) => safeCategory === 'all' || String(row.def.category || '') === safeCategory)
    .filter((row) => {
      if (!tokens.length) return true;
      const haystack = achievementSearchText(row);
      return tokens.every((token) => haystack.includes(token));
    })
    .sort((a, b) =>
      rank[a.status] - rank[b.status] ||
      String(a.def.name || '').localeCompare(String(b.def.name || ''))
    );
}

/**
 * @param {ReturnType<typeof createAchievementState>} state
 * @param {string} classTsid
 */
export function getAchievementProgress(state, classTsid, { hiDaily = null } = {}) {
  const def = getAchievementCatalog()[classTsid];
  if (!def) return null;
  const prog = state.progress[classTsid]?.progress || {};
  const unlocked = state.unlocked.includes(classTsid);
  let conditions = (def.conditions || []).map((c) => ({
    ...c,
    current: unlocked ? c.num : prog[c.name] || 0,
  }));
  const dailySpec = !unlocked && hiDaily && typeof hiDaily === 'object' ? HI_DAILY_BADGES[classTsid] : null;
  if (dailySpec && !conditions.length) {
    const current = Math.min(dailySpec.num, Math.max(0, Math.floor(Number(hiDaily[dailySpec.key]) || 0)));
    conditions = [{ type: 'daily', group: dailySpec.group, name: dailySpec.name, num: dailySpec.num, current }];
  }
  return {
    def,
    unlocked,
    conditions,
  };
}

/**
 * Progress achievement counters (group:name or flat name).
 * @param {ReturnType<typeof createAchievementState>} state
 * @param {string} counterName  e.g. knife_and_board or making_known_tool:knife_and_board
 * @param {number} [amount=1]
 * @param {object} [pc]
 */
export function applyAchievementProgress(state, counterName, amount = 1, pc = null) {
  const cat = getAchievementCatalog();
  const updates = [];
  const group = counterName.includes(':') ? counterName.split(':')[0] : null;
  const delta = Math.max(0, Math.floor(Number(amount) || 0));
  if (!delta) return updates;

  // group_count groups this counter belongs to (`VERB:iconize:ti` is label
  // `ti` of group `VERB:iconize`): record the label once per group.
  const groupCounts = new Map();
  const groupCountFor = (c) => {
    if (c.type !== 'group_count' || !c.group || !counterName.startsWith(`${c.group}:`)) return null;
    if (!groupCounts.has(c.group)) {
      groupCounts.set(c.group, noteGroupLabel(state, c.group, counterName.slice(c.group.length + 1)));
    }
    return groupCounts.get(c.group);
  };

  for (const [id, def] of Object.entries(cat)) {
    if (state.unlocked.includes(id)) continue;
    const conds = def.conditions || [];
    if (!conds.length) continue;
    const matches = conds.filter((c) => {
      if (c.type === 'group_count') return groupCountFor(c) != null;
      const exactCounter = group
        ? `${c.group}:${c.name}` === counterName
        : c.name === counterName;
      // Three-part counters such as `VERB:tend:patch` belong to group `VERB:tend`.
      const groupedTotal = group && c.type === 'group_sum'
        && (c.group === group || counterName.startsWith(`${c.group}:`));
      return exactCounter || groupedTotal;
    });
    if (!matches.length) continue;
    if (!state.progress[id]) state.progress[id] = { progress: {} };
    for (const c of matches) {
      const cur = state.progress[id].progress[c.name] || 0;
      state.progress[id].progress[c.name] = c.type === 'group_count'
        ? Math.min(c.num, Math.max(cur, groupCounts.get(c.group) || 0))
        : Math.min(c.num, cur + delta);
    }
    const done = conds.every((c) => (state.progress[id].progress[c.name] || 0) >= c.num);
    if (done) {
      const r = unlockAchievement(state, id, pc);
      updates.push({ classTsid: id, unlocked: true, rewards: r.rewards, def });
    } else {
      updates.push({ classTsid: id, unlocked: false, def });
    }
  }
  return updates;
}

/**
 * @param {ReturnType<typeof createAchievementState>} state
 * @param {string} classTsid
 * @param {object} [pc]
 */
export function unlockAchievement(state, classTsid, pc = null) {
  const def = getAchievementCatalog()[classTsid];
  if (!def) return { ok: false, reason: 'unknown' };
  if (state.unlocked.includes(classTsid)) return { ok: false, reason: 'already', rewards: null };
  state.unlocked.push(classTsid);
  delete state.progress[classTsid];
  // Overachiever I-V: +2% to +10% on every badge reward (inc_achievements.js:331).
  const bonus = achievementRewardModifier(pc?.imaginationUpgrades);
  // Every generated onComplete: /completist/i badges pay x level/4 past level 4.
  const level = Number(pc?.level) || 0;
  const factor = /completist/i.test(String(def.name || def.title || '')) && level > 4 ? level / 4 : 1;
  applyRewards(pc, { ...(def.rewards || {}) }, { bonus, factor, why: def.name || def.title ? `Badge: ${def.name || def.title}` : 'Badge' });
  const rewards = scaleRewards({ ...(def.rewards || {}) }, bonus, factor);
  return { ok: true, reason: 'unlocked', rewards, def };
}

/**
 * UI list: unlocked + in-progress + sample locked with counters.
 * @param {ReturnType<typeof createAchievementState>} state
 * @param {number} [limit=50]
 */
export function listAchievementLog(state, limit = 80) {
  const cat = getAchievementCatalog();
  const rows = [];
  for (const id of state.unlocked) {
    const p = getAchievementProgress(state, id);
    if (p) rows.push({ ...p, status: 'unlocked' });
  }
  for (const id of Object.keys(state.progress)) {
    if (state.unlocked.includes(id)) continue;
    const p = getAchievementProgress(state, id);
    if (p) rows.push({ ...p, status: 'progress' });
  }
  // Fill with browseable locked entries
  for (const def of Object.values(cat)) {
    if (rows.length >= limit) break;
    if (state.unlocked.includes(def.classTsid)) continue;
    if (state.progress[def.classTsid]) continue;
    rows.push({
      def,
      unlocked: false,
      conditions: (def.conditions || []).map((c) => ({ ...c, current: 0 })),
      status: 'locked',
    });
  }
  return rows;
}
