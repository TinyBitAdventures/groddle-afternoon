/**
 * Official living-trant and Wood Tree tending packages.
 *
 * Sources:
 * - items/catalog_skill_packages.js: light_green_thumb_pet/water,
 *   wood_tree_pet/water
 * - items/include/trants.js: Watering Can requirement and completion cadence;
 *   :117-121 waters with a working Irrigator 9000 first, then a Watering Can
 * - items/wood_tree.js: Wood Tree tending gates, each player's 5-minute clocks
 *   (canPet / canWater 614-640) and the care count (onTendComplete 955-1010,
 *   js/woodcutting.js noteWoodCare)
 */

import { TOOL_CONDITION_CATALOG, WATERING_CAN_TOOLS, canUseTool, firstWorkingTool, useToolCondition } from './tools.js?v=db30273a';
import { fruitCapacityAt, fruitProductionAt } from './trants.js?v=b9577da7';
import { scaledToolWear, toolWearMultiplier } from './imagination-effects.js?v=97efb054';
import { loseEnergy, loseMood, shiftMetabolic } from './metabolics.js?v=48f784bf';
import { grantMoodXp } from './mood-xp.js?v=ef83f02b';
import { noteWoodCare, stampWoodCare, woodCareWait } from './woodcutting.js?v=cad211fe';

const freezeRanks = (ranks) => Object.freeze(
  Object.fromEntries(Object.entries(ranks).map(([id, row]) => [id, Object.freeze(row)]))
);

export const LIGHT_GREEN_THUMB_RANK_IDS = Object.freeze([
  'light_green_thumb_1',
  'light_green_thumb_2',
  'light_green_thumb_3',
]);

export const TRANT_CARE_PACKAGES = Object.freeze({
  living_pet: freezeRanks({
    no_skill: { rank: -1, durationMs: 3000, successRate: 60, energyCost: 2, moodBonus: 2, xpBonus: 0, toolWear: 0 },
    light_green_thumb_1: { rank: 1, durationMs: 3000, successRate: 100, energyCost: 2, moodBonus: 2, xpBonus: 1, toolWear: 0 },
    light_green_thumb_2: { rank: 2, durationMs: 2000, successRate: 100, energyCost: 2, moodBonus: 2, xpBonus: 2, toolWear: 0 },
    light_green_thumb_3: { rank: 3, durationMs: 2000, successRate: 100, energyCost: 2, moodBonus: 2, xpBonus: 4, toolWear: 0 },
  }),
  living_water: freezeRanks({
    no_skill: { rank: -1, durationMs: 4000, successRate: 90, energyCost: 5, moodBonus: 1, xpBonus: 1, toolWear: 2 },
    light_green_thumb_1: { rank: 1, durationMs: 2000, successRate: 100, energyCost: 5, moodBonus: 1, xpBonus: 1, toolWear: 1 },
    light_green_thumb_2: { rank: 2, durationMs: 2000, successRate: 100, energyCost: 2, moodBonus: 2, xpBonus: 2, toolWear: 1 },
    light_green_thumb_3: { rank: 3, durationMs: 2000, successRate: 100, energyCost: 2, moodBonus: 2, xpBonus: 4, toolWear: 1 },
  }),
  wood_pet: freezeRanks({
    no_skill: { rank: -1, durationMs: 3000, successRate: 80, energyCost: 2, moodBonus: 4, xpBonus: 2, toolWear: 0 },
    light_green_thumb_1: { rank: 1, durationMs: 3000, successRate: 100, energyCost: 2, moodBonus: 6, xpBonus: 3, toolWear: 0 },
    light_green_thumb_2: { rank: 2, durationMs: 2000, successRate: 100, energyCost: 2, moodBonus: 8, xpBonus: 5, toolWear: 0, dropTable: 'light_green_thumb_small', dropChance: 6 },
    light_green_thumb_3: { rank: 3, durationMs: 2000, successRate: 100, energyCost: 2, moodBonus: 10, xpBonus: 8, toolWear: 0, dropTable: 'light_green_thumb_large', dropChance: 9 },
  }),
  wood_water: freezeRanks({
    no_skill: { rank: -1, durationMs: 4000, successRate: 90, energyCost: 3, moodBonus: 2, xpBonus: 2, toolWear: 2 },
    light_green_thumb_1: { rank: 1, durationMs: 2000, successRate: 100, energyCost: 3, moodBonus: 4, xpBonus: 2, toolWear: 1 },
    light_green_thumb_2: { rank: 2, durationMs: 2000, successRate: 100, energyCost: 2, moodBonus: 4, xpBonus: 4, toolWear: 1, dropTable: 'tree_watering_small', dropChance: 6 },
    light_green_thumb_3: { rank: 3, durationMs: 2000, successRate: 100, energyCost: 2, moodBonus: 4, xpBonus: 6, toolWear: 1, dropTable: 'tree_watering_large', dropChance: 9 },
  }),
});

function learnedList(value) {
  if (Array.isArray(value)) return value;
  return value?.learned || value?.skills || [];
}

export function highestLightGreenThumbRank(value) {
  const learned = new Set(learnedList(value));
  for (let rank = 3; rank >= 1; rank -= 1) {
    const id = `light_green_thumb_${rank}`;
    if (learned.has(id)) return id;
  }
  return 'no_skill';
}

export function resolveTrantCarePackage(classId, kind, learned = []) {
  const family = classId === 'wood_tree' ? 'wood' : 'living';
  const packageId = `${family}_${kind}`;
  const rankId = highestLightGreenThumbRank(learned);
  const row = TRANT_CARE_PACKAGES[packageId]?.[rankId];
  return row ? { ...row, packageId, rankId, kind } : null;
}

/**
 * Minutes until a street tree may be petted and watered again, by its health (include/trants.js
 * health_change_rate 9-20, "hours till tendable" x 60 one-minute ticks; the column of a tree on the way
 * up, as no tree here falls in health from neglect). The server's trees.go treeTendMinutes is the same.
 * #1720, I729 (Austin 2026-12-22): before, once a game day. A tree in a home yard keeps the day.
 */
export const TRANT_TEND_MINUTES = Object.freeze([1, 1, 1, 9, 6, 6, 6, 6, 6, 6, 6]);

export function trantTendMs(health) {
  return TRANT_TEND_MINUTES[Math.max(0, Math.min(10, Math.floor(Number(health) || 0)))] * 60_000;
}

/**
 * onTendable (include/trants.js 692-696): the window over (`tendOpenAt`, ms), both marks clear. A tree
 * with no window (a yard's, or an older server's) keeps its marks for the day. True when they cleared.
 */
export function openTrantTend(state, now = Date.now()) {
  const at = Number(state?.tendOpenAt) || 0;
  if (!at || now < at) return false;
  state.petted = false;
  state.watered = false;
  state.tendOpenAt = 0;
  return true;
}

/** When a tree tended this window takes a pet or water again (trees.go treeTendAgain). */
export function tendAgainLine(ms) {
  const n = Math.ceil(ms / 60_000);
  return n > 1 ? `Try again in ${n} minutes.` : 'Try again in a minute.';
}

/** Quote all gates without mutating player, inventory, or tool state (a tree's window that is over opens). */
export function quoteTrantCare(state, classId, kind, ctx = {}) {
  const profile = resolveTrantCarePackage(classId, kind, ctx.learned || ctx.skills || []);
  if (!state || !profile || !['pet', 'water'].includes(kind)) {
    return { ok: false, reason: 'invalid', msg: 'That tree cannot be tended this way.', profile };
  }
  const flag = kind === 'water' ? 'watered' : 'petted';
  let toolId = null;
  // trant_fruit.js 552 / 611 and wood_tree.js 525 / 564: the tree's own refusal. The water
  // verb asks for the can first (trant_fruit.js 603-609, wood_tree.js 559-562).
  // A Wood Tree takes each player's pet and water once every 5 minutes (wood_tree.js canPet
  // 614-626, canWater 628-640); a living trant once a tending window (its flags).
  const wood = classId === 'wood_tree';
  const now = Number.isFinite(ctx.now) ? ctx.now : Date.now();
  if (!wood) openTrantTend(state, now);
  const again = !wood && Number(state.tendOpenAt) > now ? tendAgainLine(state.tendOpenAt - now) : '';
  const refused = () => (wood ? woodCareWait(state, kind, now) > 0 : Boolean(state[flag]));
  const unwanted = () => ({
    ok: false,
    reason: wood || again ? 'cooldown' : 'daily',
    msg: `I don't want to be ${flag}${wood || again ? ' right now' : ''}!${again ? ` ${again}` : ''}`,
    profile,
  });
  if (kind === 'pet' && refused()) return unwanted();
  if (kind === 'water') {
    const can = firstWorkingTool(ctx.tools, ctx.inv, WATERING_CAN_TOOLS, profile.toolWear);
    if (!can.owned) {
      return { ok: false, reason: 'tool_missing', msg: 'You need a working Watering Can.', profile };
    }
    toolId = can.tool || can.fallback;
    const tool = canUseTool(ctx.tools, toolId, profile.toolWear);
    if (!tool.ok) {
      return { ok: false, reason: 'tool_broken', msg: 'Sadly, your Watering Can is too worn out.', profile, tool, toolId };
    }
    if (refused()) return unwanted();
  }
  const energy = Math.max(0, Number(ctx.pc?.energy) || 0);
  // inc_skill_packages.js 177-178 runSkillPackage refuses at energy <= cost.
  if (energy <= profile.energyCost) {
    return { ok: false, reason: 'energy', msg: "You're too tired to do that.", profile };
  }
  return { ok: true, profile, flag, toolId, toolLabel: TOOL_CONDITION_CATALOG[toolId]?.label || null };
}

/**
 * include/trants.js onFruitCycle (1043-1054), called from plusHealth (697-704):
 * refresh the capacity for the tree's maturity and health, then push the
 * fruitProdMap cell's fruit back on, never past the capacity (pushFruit 466-473).
 * This is the only way a living trant regrows fruit after initTrant fills it
 * (518); nothing in GSJS refills trees at the new game day.
 * Returns the fruit added.
 */
export function trantFruitCycle(state, classId = state?.classTsid) {
  if (!state) return 0;
  const cap = fruitCapacityAt(classId, state.maturity, state.health);
  state.fruitCapacity = cap;
  const before = Math.min(cap, Math.max(0, Number(state.fruitCount) || 0));
  const push = fruitProductionAt(classId, state.maturity, state.health);
  state.fruitCount = Math.min(cap, before + Math.max(0, push));
  return state.fruitCount - before;
}

/**
 * Commit one tending attempt. The success roll comes first, as in
 * finishSkillPackage: a failure spends no energy and no Watering Can wear; a
 * failed living-trant pet loses its mood bonus (include/trants.js onPetComplete).
 * Health rises once a period, when the tree has been both petted and watered
 * (include/trants.js performTending), and that health tick regrows the fruit.
 * A Wood Tree counts the care where it lands (js/woodcutting.js noteWoodCare,
 * result.woodCare 'grew' when it grew); ctx.woodCareShared (the server granted
 * the verb: it counts for everyone) keeps only this player's clock.
 */
export function performTrantCare(state, classId, kind, ctx = {}) {
  const quote = quoteTrantCare(state, classId, kind, ctx);
  if (!quote.ok) return quote;
  const { profile, flag, toolId } = quote;
  const rng = ctx.rng || Math.random;
  const pc = ctx.pc;
  const success = rng() * 100 < profile.successRate;
  if (!success) {
    const moodBefore = Number(pc.mood) || 0;
    if (kind === 'pet' && classId !== 'wood_tree' && profile.moodBonus) {
      // include/trants.js 97: metabolics_lose_mood(mood_bonus) (G300: nothing while dead).
      loseMood(pc, profile.moodBonus);
    }
    return {
      ok: false,
      attempted: true,
      success: false,
      reason: 'failed',
      msg: 'Oops. You failed! You probably need a bit more skill to stop that from happening.',
      profile,
      toolUse: null,
      effects: { energy: 0, mood: (Number(pc.mood) || 0) - moodBefore, xp: 0 },
    };
  }
  // G289: metabolics_lose_energy, nothing lost while dead (inc_metabolics.js 108-122).
  const energyLost = loseEnergy(pc, profile.energyCost);
  // Heavy Flow (lightgreenthumb_tool_wear): the Watering Can wears at half rate.
  const upgrades = ctx.upgrades || ctx.imaginationUpgrades || pc?.imaginationUpgrades || [];
  const wear = kind === 'water'
    ? scaledToolWear(ctx.tools, toolId, profile.toolWear, toolWearMultiplier(toolId, upgrades))
    : 0;
  const toolUse = kind === 'water' && wear > 0
    ? useToolCondition(ctx.tools, toolId, wear)
    : null;
  let fruitAdded = 0;
  let woodCare = null;
  if (classId === 'wood_tree') {
    const now = Number.isFinite(ctx.now) ? ctx.now : Date.now();
    if (ctx.woodCareShared) stampWoodCare(state, kind, now);
    else woodCare = noteWoodCare(state, kind, now);
  } else {
    state[flag] = true;
    const now = Number.isFinite(ctx.now) ? ctx.now : Date.now();
    if (state.petted && state.watered) {
      // performTending (670-684): plusHealth, which runs onFruitCycle.
      state.health = Math.max(1, Math.min(10, (Number(state.health) || 5) + 1));
      fruitAdded = trantFruitCycle(state, classId);
    } else {
      state.fruitCapacity = fruitCapacityAt(classId, state.maturity, state.health);
      state.fruitCount = Math.min(state.fruitCapacity, Math.max(0, Number(state.fruitCount) || 0));
    }
    // A street tree's window starts at a tending, and again when both are in (performTending 682).
    if (ctx.streetTree) state.tendOpenAt = now + trantTendMs(state.health);
  }
  // G259: mood_bonus is metabolics_add_mood (inc_skill_packages.js 524), refused while dead.
  const mood = shiftMetabolic(pc, 'mood', profile.moodBonus);
  // inc_skill_packages.js 532: xp_bonus takes the mood bonus (after the mood gain).
  const xp = grantMoodXp(pc, profile.xpBonus);
  return {
    ok: true,
    attempted: true,
    success: true,
    profile,
    toolUse,
    fruitAdded,
    woodCare,
    // slugs.energy is what metabolics_lose_energy took, 0 while dead (inc_skill_packages.js 487-488).
    effects: { energy: energyLost ? -energyLost : 0, mood, xp },
    msg: `Thanks for ${kind === 'water' ? 'watering' : 'petting'}!`,
  };
}
