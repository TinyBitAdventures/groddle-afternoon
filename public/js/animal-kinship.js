/**
 * Official Animal Kinship action packages used by the street animals.
 *
 * Source: Tiny Speck GameServerJS items/catalog_skill_packages.js
 *   - ak_butterfly_massage
 *   - ak_butterfly_milk
 *   - ak_piggy_pet
 *   - ak_piggy_nibble
 *   - ak_chicken_squeeze
 *
 * Higher ranks intentionally have a zero duration where the source package
 * omits `duration`: the original server completed those packages immediately.
 */

import {
  canUseTool,
  setToolRemaining,
  takeToolCopy,
  useToolCondition,
} from './tools.js?v=0ee68ad3';
import { SKILL_PACKAGES, getSkillPackageOverride, skillPackageDetails } from './skill-packages.js?v=bfb87281';
import { loseEnergy, shiftMetabolic } from './metabolics.js?v=48f784bf';
import { grantMoodXp } from './mood-xp.js?v=ef83f02b';
import { petPiggy, piggyNibbleRefusal } from './animal-mood.js?v=c8cc8797';

export const ANIMAL_KINSHIP_RANK_IDS = Object.freeze(
  Array.from({ length: 7 }, (_, index) => `animalkinship_${index + 1}`)
);

const profile = (
  rank,
  intervalLimit,
  durationMs,
  successRate,
  energyCost,
  moodBonus = 0,
  xpBonus = 0,
  bonusAmount = 0,
  bonusMultiplier = 0,
  bonusChance = 0,
  dropClassId = '',
  dropChance = 0,
  toolWear = 0
) => Object.freeze({
  rank,
  intervalLimit,
  durationMs,
  successRate,
  energyCost,
  moodBonus,
  xpBonus,
  bonusAmount,
  bonusMultiplier,
  bonusChance,
  dropClassId,
  dropChance,
  toolWear,
});

export const ANIMAL_KINSHIP_PACKAGES = Object.freeze({
  'npc_butterfly:massage': Object.freeze([
    profile(0, 1, 3000, 100, 10, 1, 1, 1, 0, 0, '', 0, 1),
    profile(1, 1, 1000, 100, 10, 1, 2, 1, 0, 0, '', 0, 1),
    profile(2, 1, 1000, 100, 5, 2, 2, 1, 0, 0, '', 0, 1),
    profile(3, 1, 1000, 100, 5, 2, 2, 1, 0, 0, '', 0, 1),
    profile(4, 2, 1000, 100, 5, 2, 5, 1, 5, 0.20, '', 0, 1),
    profile(5, 2, 1000, 100, 5, 2, 5, 0, 5, 0.20),
    profile(6, 2, 1000, 100, 5, 5, 10, 0, 5, 0.30),
    profile(7, 2, 1000, 100, 5, 5, 10, 0, 5, 0.30),
  ]),
  'npc_butterfly:milk': Object.freeze([
    profile(0, 1, 5000, 100, 10, 1, 1, 1),
    profile(1, 1, 3000, 100, 5, 1, 1, 1),
    profile(2, 1, 3000, 100, 5, 1, 1, 2),
    profile(3, 1, 2000, 100, 5, 1, 2, 2, 2, 0.08),
    profile(4, 1, 0, 100, 5, 1, 2, 3, 2, 0.09),
    profile(5, 1, 0, 100, 5, 2, 2, 3, 3, 0.10),
    profile(6, 2, 0, 100, 5, 2, 5, 4, 3, 0.12),
    profile(7, 2, 0, 100, 5, 5, 10, 5, 3, 0.15),
  ]),
  'npc_piggy:pet': Object.freeze([
    profile(0, 1, 4000, 90, 4, 1),
    profile(1, 1, 3000, 100, 4, 1, 1),
    profile(2, 1, 2000, 100, 4, 1, 1),
    profile(3, 1, 0, 100, 2, 2, 2),
    profile(4, 2, 0, 100, 2, 2, 2),
    profile(5, 2, 0, 100, 2, 2, 5),
    profile(6, 2, 0, 100, 2, 4, 10),
    profile(7, 2, 0, 100, 2, 4, 10),
  ]),
  'npc_piggy:nibble': Object.freeze([
    profile(0, 1, 5000, 90, 5, 0, 0, 1),
    profile(1, 1, 4000, 100, 2, 0, 0, 1),
    profile(2, 1, 3000, 100, 2, 0, 1, 2),
    profile(3, 1, 2000, 100, 2, 0, 2, 2, 2, 0.06),
    profile(4, 1, 2000, 100, 2, 0, 2, 3, 2, 0.06),
    profile(5, 1, 0, 100, 2, 2, 5, 3, 2, 0.09, 'bacon', 15),
    profile(6, 2, 0, 100, 2, 2, 5, 3, 3, 0.10, 'bacon', 20),
    profile(7, 2, 0, 100, 2, 5, 10, 4, 3, 0.12, 'bacon', 25),
  ]),
  'npc_chicken:squeeze': Object.freeze([
    profile(0, 1, 3000, 60, 1, 0, 0, 1),
    profile(1, 2, 2000, 100, 1, 0, 0, 1),
    profile(2, 3, 2000, 100, 1, 0, 0, 1),
    profile(3, 3, 0, 100, 2, 1, 1, 2, 3, 0.04),
    profile(4, 4, 0, 100, 2, 1, 1, 3, 2, 0.05),
    profile(5, 4, 0, 100, 2, 1, 2, 4, 2, 0.06, 'ak_chicken_squeeze', 3),
    profile(6, 5, 0, 100, 2, 1, 2, 4, 2, 0.08, 'ak_chicken_squeeze', 4),
    profile(7, 5, 0, 100, 2, 1, 3, 5, 2, 0.10, 'ak_chicken_squeeze', 6),
  ]),
});

const ACTION_STATE = Object.freeze({
  'npc_butterfly:massage': Object.freeze({ daily: 'massageUsesToday', total: 'massageCount', legacy: 'massaged' }),
  'npc_butterfly:milk': Object.freeze({ daily: 'milkUsesToday', total: 'milkCount', legacy: 'milked' }),
  'npc_piggy:pet': Object.freeze({ daily: 'petUsesToday', total: 'petCount', legacy: 'petted' }),
  'npc_piggy:nibble': Object.freeze({ daily: 'nibbleUsesToday', total: 'nibbleCount', legacy: 'nibbled' }),
  'npc_chicken:squeeze': Object.freeze({ daily: 'squeezeUsesToday', total: 'squeezed', legacy: 'squeezedToday' }),
});

function integer(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : fallback;
}

export function highestAnimalKinshipRank(learned = []) {
  const known = new Set(Array.isArray(learned) ? learned : []);
  let rank = 0;
  for (let i = 1; i <= 7; i += 1) {
    if (known.has(`animalkinship_${i}`)) rank = i;
  }
  return rank;
}

/** Source skill package behind each action, for the imagination overlays. */
const AK_SOURCE_PACKAGES = Object.freeze({
  'npc_piggy:pet': 'ak_piggy_pet',
  'npc_piggy:nibble': 'ak_piggy_nibble',
  'npc_chicken:squeeze': 'ak_chicken_squeeze',
  'npc_butterfly:massage': 'ak_butterfly_massage',
  'npc_butterfly:milk': 'ak_butterfly_milk',
});

export function resolveAnimalKinshipPackage(classId, verbId, learned = [], upgrades = []) {
  const key = `${classId}:${verbId}`;
  const table = ANIMAL_KINSHIP_PACKAGES[key];
  if (!table) return null;
  const rank = highestAnimalKinshipRank(learned);
  const row = table[rank] || table[0];
  // Super Animal Harvest I-III and Grain Attraction overlay the package's
  // bonus fields (getSkillPackageDetails img_upgrades).
  const pkgId = AK_SOURCE_PACKAGES[key];
  // addSkillPackageOverride energy_cost (Easy Animalia: 0 for these five).
  const override = pkgId ? getSkillPackageOverride(pkgId) : null;
  const energy = Number.isFinite(override?.energy_cost) ? { energyCost: override.energy_cost } : null;
  const owned = new Set(Array.isArray(upgrades) ? upgrades : []);
  const img = pkgId ? SKILL_PACKAGES[pkgId]?.img_upgrades || {} : {};
  if (!Object.keys(img).some((id) => owned.has(id))) return energy ? { ...row, ...energy } : row;
  const details = skillPackageDetails(pkgId, learned, [...owned]);
  if (!details) return energy ? { ...row, ...energy } : row;
  return {
    ...row,
    bonusMultiplier: Number(details.bonus_multiplier) || row.bonusMultiplier,
    bonusChance: Number(details.bonus_chance) || row.bonusChance,
    bonusAmount: Number(details.bonus_amount) || row.bonusAmount,
    // inc_skill_packages.js 632-638: the overlay's drop too (Super Animal Harvest: Bacon at 25%,
    // catalog_skill_packages.js 425-446), even at a rank with no drop of its own.
    dropClassId: details.drop_class_id || row.dropClassId,
    dropChance: Number(details.drop_chance) || row.dropChance,
    ...energy,
  };
}

/** Normalize new daily counters while preserving the older boolean save shape. */
export function ensureAnimalKinshipState(classId, state = {}) {
  if (classId === 'npc_butterfly') {
    if (state.massageUsesToday === undefined) state.massageUsesToday = state.massaged ? 1 : 0;
    if (state.milkUsesToday === undefined) state.milkUsesToday = state.milked ? 1 : 0;
    state.massageUsesToday = integer(state.massageUsesToday);
    state.milkUsesToday = integer(state.milkUsesToday);
    state.massageCount = integer(state.massageCount);
    state.milkCount = integer(state.milkCount);
    state.massaged = state.massageUsesToday > 0;
    state.milked = state.milkUsesToday > 0;
  }
  if (classId === 'npc_piggy') {
    if (state.petUsesToday === undefined) state.petUsesToday = state.petted ? 1 : 0;
    if (state.nibbleUsesToday === undefined) state.nibbleUsesToday = state.nibbled ? 1 : 0;
    state.petUsesToday = integer(state.petUsesToday);
    state.nibbleUsesToday = integer(state.nibbleUsesToday);
    state.petted = state.petUsesToday > 0;
    state.nibbled = state.nibbleUsesToday > 0;
  }
  if (classId === 'npc_chicken') {
    if (state.squeezeUsesToday === undefined) state.squeezeUsesToday = integer(state.squeezedToday);
    state.squeezeUsesToday = integer(state.squeezeUsesToday);
    state.squeezedToday = state.squeezeUsesToday;
  }
  return state;
}

/**
 * #1721: a verb's uses today on this page, never fewer than the realtime server counted for this
 * player (its snapshot's "used", an answer's "uses"): a reload from a save that is behind, or
 * another device, leaves the page's own count low, and the menu asks that count.
 */
export function applyKinshipUses(state, classId, verbId, n) {
  const row = ACTION_STATE[`${classId}:${verbId}`];
  if (!state || !row) return state;
  const s = ensureAnimalKinshipState(classId, state);
  const server = integer(n);
  if (server > integer(s[row.daily])) s[row.daily] = server;
  return ensureAnimalKinshipState(classId, s);
}

function quoteFailure(reason, msg, profileData, rank, usesToday = 0) {
  return { ok: false, reason, msg, profile: profileData, rank, usesToday };
}

export function quoteAnimalKinship(state, classId, verbId, ctx = {}) {
  const key = `${classId}:${verbId}`;
  const actionState = ACTION_STATE[key];
  const rank = highestAnimalKinshipRank(ctx.learned || []);
  const selected = resolveAnimalKinshipPackage(
    classId,
    verbId,
    ctx.learned || [],
    ctx.upgrades || ctx.imaginationUpgrades || ctx.pc?.imaginationUpgrades || []
  );
  if (!actionState || !selected) {
    return quoteFailure('unsupported', 'That animal does not understand this interaction.', null, rank);
  }
  const s = ensureAnimalKinshipState(classId, state || {});
  const usesToday = integer(s[actionState.daily]);
  // npc_chicken.js 755-757: the first check, before sad and the daily limit.
  if (classId === 'npc_chicken' && verbId === 'squeeze' && s.incubatingEgg) {
    return quoteFailure('incubating', 'What kind of weirdo squeezes an incubating chicken?', selected, rank, usesToday);
  }
  if (usesToday >= selected.intervalLimit) {
    const noun = verbId;
    const animalLabel = classId === 'npc_piggy'
      ? 'Piggy'
      : classId === 'npc_chicken'
        ? 'Chicken'
        : 'Butterfly';
    return quoteFailure(
      'daily_limit',
      `You can only ${noun} this ${animalLabel} ${selected.intervalLimit} ${selected.intervalLimit === 1 ? 'time' : 'times'} per game day.`,
      selected,
      rank,
      usesToday
    );
  }
  if (classId === 'npc_piggy' && verbId === 'nibble' && rank < 6 && s.petUsesToday < 1) {
    return quoteFailure('needs_pet', 'Give that Piggy some love first!', selected, rank, usesToday);
  }
  if (classId === 'npc_butterfly' && verbId === 'massage' && selected.toolWear > 0) {
    if ((Number(ctx.inv?.butterfly_lotion) || 0) < 1) {
      return quoteFailure(
        'needs_lotion',
        "Massaging a butterfly without lotion? That's not nice. It's too dry. Go find some lotion.",
        selected,
        rank,
        usesToday
      );
    }
    if (ctx.tools) {
      const lotion = canUseTool(ctx.tools, 'butterfly_lotion', selected.toolWear);
      if (!lotion.ok) {
        return quoteFailure('lotion_empty', 'That tube of Butterfly Lotion is empty.', selected, rank, usesToday);
      }
    }
  }
  if (classId === 'npc_butterfly' && verbId === 'milk' && rank < 6 && s.massageUsesToday < 1) {
    // npc_butterfly.js 743: the milk handler's line (Milk stays clickable: ANIMAL_KINSHIP_CLICK_REFUSALS).
    return quoteFailure(
      'needs_massage',
      'What? No warmup? No preamble? You just walk up to a butterfly with your clammy hands and try to milk it? You have a lot to learn about charming butterflies.',
      selected,
      rank,
      usesToday
    );
  }
  const energy = Math.max(0, Number(ctx.pc?.energy) || 0);
  // inc_skill_packages.js 176-179 runSkillPackage: energy <= cost x count.
  if (energy <= selected.energyCost) {
    return quoteFailure('energy', "You're too tired to do that.", selected, rank, usesToday);
  }
  return { ok: true, reason: 'ready', msg: '', profile: selected, rank, usesToday };
}

/**
 * Refusals the source makes in the verb's handler, not its conditions: the verb stays
 * clickable and says why when chosen (no timed action). Energy (inc_skill_packages.js
 * 176-179), a nibble before a pet (npc_piggy.js 892-900, the Piggy scoffs) and a milk with
 * no massage (npc_butterfly.js 743).
 */
export const ANIMAL_KINSHIP_CLICK_REFUSALS = Object.freeze(['energy', 'needs_pet', 'needs_massage']);

/**
 * The activity line a missed success roll adds: npc_piggy.js 1779, 1672; npc_butterfly.js 1195 (onMassageComplete) and
 * 1363 (onMilkComplete); the squeeze has none (npc_chicken.js 1565-1572).
 */
const MISSED_ROLL_LINES = Object.freeze({
  'npc_piggy:pet': 'Maybe you would have more luck if you felt some kinship with the Piggy.',
  'npc_piggy:nibble': "That didn't work!",
  'npc_butterfly:massage': "Oh no, that didn't work!",
  'npc_butterfly:milk': "Oh no, that didn't work. Try again?",
  'npc_chicken:squeeze': '',
});

function awardMetabolics(pc, selected, moodBonus = selected.moodBonus) {
  const effects = { energy: 0, mood: 0, xp: 0, items: {} };
  // inc_skill_packages.js 487-488: slugs.energy is what metabolics_lose_energy took (0 while dead).
  const lost = loseEnergy(pc, selected.energyCost);
  effects.energy = lost ? -lost : 0;
  // G259: mood_bonus is metabolics_add_mood (inc_skill_packages.js 524), refused while dead.
  if (moodBonus) effects.mood = shiftMetabolic(pc, 'mood', moodBonus);
  // inc_skill_packages.js 532: xp_bonus takes the mood bonus (after the mood gain).
  if (selected.xpBonus) effects.xp = grantMoodXp(pc, selected.xpBonus);
  return effects;
}

/**
 * Atomically perform one official Animal Kinship package.
 * Success-rate misses occur before costs and do not consume a daily use, as in
 * GameServerJS finishSkillPackage().
 */
export function performAnimalKinship(state, classId, verbId, ctx = {}) {
  const quote = quoteAnimalKinship(state, classId, verbId, ctx);
  // npc_piggy.js 875-880: a petted Piggy not in the mood refuses before runSkillPackage's energy check.
  if (!quote.ok && !(quote.reason === 'energy' && classId === 'npc_piggy' && verbId === 'nibble' && piggyNibbleRefusal(state || {}))) {
    return { ...quote, attempted: false, effects: { energy: 0, mood: 0, xp: 0, items: {} } };
  }
  // npc_piggy.js nibble handler 875-880: petted (or AK VI) but mood 0 or
  // hunger > 2 refuses before the package runs, so nothing is spent.
  if (classId === 'npc_piggy' && verbId === 'nibble') {
    const refusal = piggyNibbleRefusal(state || {});
    if (refusal) {
      return {
        ...quote,
        ok: false,
        attempted: false,
        reason: 'not_in_mood',
        refusal,
        msg: refusal.msg,
        effects: { energy: 0, mood: 0, xp: 0, items: {} },
      };
    }
  }
  const selected = quote.profile;
  const rng = typeof ctx.rng === 'function' ? ctx.rng : Math.random;
  if (selected.successRate < 100 && rng() >= selected.successRate / 100) {
    return {
      ...quote,
      ok: false,
      attempted: true,
      reason: 'success_rate',
      msg: MISSED_ROLL_LINES[`${classId}:${verbId}`] ?? `That ${verbId} did not work.`,
      effects: { energy: 0, mood: 0, xp: 0, items: {} },
    };
  }

  const s = ensureAnimalKinshipState(classId, state || {});
  const actionState = ACTION_STATE[`${classId}:${verbId}`];
  const bonusTriggered = selected.bonusMultiplier > 1
    && selected.bonusChance > 0
    && rng() < selected.bonusChance;
  // npc_butterfly.onMassageComplete adds the base mood, then its historic
  // `mood * multiplier - multiplier` bonus expression.
  const massageMood = classId === 'npc_butterfly' && verbId === 'massage' && bonusTriggered
    ? selected.moodBonus + Math.max(0, selected.moodBonus * selected.bonusMultiplier - selected.bonusMultiplier)
    : selected.moodBonus;
  const effects = awardMetabolics(ctx.pc, selected, massageMood);
  let itemClassTsid = '';
  let itemCount = 0;
  let superHarvest = false;
  let superBonus = 0;
  if (selected.bonusAmount > 0 && !['pet', 'massage'].includes(verbId)) {
    itemClassTsid = verbId === 'nibble'
      ? 'meat'
      : verbId === 'squeeze'
        ? 'grain'
        : 'milk_butterfly';
    itemCount = selected.bonusAmount;
    if (bonusTriggered) {
      itemCount *= selected.bonusMultiplier;
      superHarvest = true;
      // G953 (#436): the bonus is the Super Harvest's own grant and line (npc_piggy.js 1590-1601:
      // bonus_items = meat * (bonus_multiplier - 1)); the verb's line counts the ordinary yield.
      superBonus = itemCount - selected.bonusAmount;
      effects.superItems = { [itemClassTsid]: superBonus };
    }
    ctx.inv[itemClassTsid] = (Number(ctx.inv[itemClassTsid]) || 0) + itemCount;
    effects.items[itemClassTsid] = itemCount;
  }

  let toolUse = null;
  if (classId === 'npc_butterfly' && verbId === 'massage' && selected.toolWear > 0 && ctx.tools) {
    toolUse = useToolCondition(ctx.tools, 'butterfly_lotion', selected.toolWear);
    if (toolUse.ok && toolUse.broke) {
      // That tube is empty and leaves the pack; any other tube keeps its own uses (js/tools.js copies).
      takeToolCopy(ctx.tools, 'butterfly_lotion', { copy: toolUse.copy });
      ctx.inv.butterfly_lotion = Math.max(0, (Number(ctx.inv.butterfly_lotion) || 0) - 1);
      effects.items.butterfly_lotion = -1;
      if (ctx.inv.butterfly_lotion > 0) {
        // Not bound to this pack (a pure caller): the one row stands for the next tube, a full one.
        if (ctx.tools.inv !== ctx.inv) setToolRemaining(ctx.tools, 'butterfly_lotion', toolUse.capacity);
        toolUse.replacementLoaded = true;
      }
    }
  } else if (classId === 'npc_butterfly' && verbId === 'massage' && selected.toolWear > 0) {
    // Compatibility for pure callers without the persistent tool system: one
    // legacy inventory unit represents the unavailable tube state.
    ctx.inv.butterfly_lotion = Math.max(0, (Number(ctx.inv.butterfly_lotion) || 0) - 1);
    effects.items.butterfly_lotion = -1;
    toolUse = { ok: true, wear: selected.toolWear, legacyConsumption: true };
  }

  s[actionState.daily] = integer(s[actionState.daily]) + 1;
  s[actionState.total] = integer(s[actionState.total]) + 1;
  // onPetComplete: incMood(1), capped at 2 (npc_piggy.js 1717, 1352-1362),
  // and the has_been_petted flag the source never set (G63b: the next daily
  // tick keeps this piggy's mood; js/animal-mood.js PIGGY_PET_PROTECTS_MOOD).
  if (classId === 'npc_piggy' && verbId === 'pet') petPiggy(s);
  if (actionState.legacy === 'squeezedToday') s.squeezedToday = s[actionState.daily];
  else s[actionState.legacy] = true;

  const label = classId === 'npc_piggy' ? 'Piggy' : classId === 'npc_chicken' ? 'Chicken' : 'Butterfly';
  const itemLabel = itemClassTsid === 'meat'
    ? 'Meat'
    : itemClassTsid === 'grain'
      ? 'Grain'
      : 'Butterfly Milk';
  const itemText = itemCount ? ` You receive ${itemCount - superBonus} ${itemLabel}.` : '';
  return {
    ...quote,
    ok: true,
    attempted: true,
    reason: 'success',
    msg: `${superHarvest ? 'Super Harvest! ' : ''}You ${verbId} the ${label}.${itemText}`,
    effects,
    itemClassTsid,
    itemCount,
    superBonus,
    superHarvest,
    bonusTriggered,
    toolUse,
    usesToday: s[actionState.daily],
  };
}

export function resetAnimalKinshipDay(classId, state = {}) {
  const s = ensureAnimalKinshipState(classId, state);
  if (classId === 'npc_butterfly') {
    s.massageUsesToday = 0;
    s.milkUsesToday = 0;
    s.massaged = false;
    s.milked = false;
  }
  if (classId === 'npc_piggy') {
    s.petUsesToday = 0;
    s.nibbleUsesToday = 0;
    s.petted = false;
    s.nibbled = false;
  }
  if (classId === 'npc_chicken') {
    s.squeezeUsesToday = 0;
    s.squeezedToday = 0;
  }
  return s;
}
