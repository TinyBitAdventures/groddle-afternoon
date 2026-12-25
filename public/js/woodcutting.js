/**
 * Official Wood Tree harvesting loop.
 *
 * Source: Tiny Speck `items/wood_tree.js`, `items/hatchet.js`, and the
 * `wood_tree_harvest` skill package. The remake keeps the original daily
 * limit, maturity production curve, energy cost, and Hatchet wear.
 *
 * The Class Axe (items/class_axe.js, parent class hatchet, 300 points) works
 * wherever a Hatchet does: wood_tree.js:673 doHarvest takes the first working
 * stack where `class_tsid == 'hatchet' || class_tsid == 'class_axe'`.
 */

import { canUseTool, useToolCondition } from './tools.js?v=0bf4588a';
import { woodHarvestOverrides } from './imagination-effects.js?v=97efb054';
import { ENCHANTED_WOOD_TREE } from './enchanted-forests.js?v=f280df86';
import { loseEnergy } from './metabolics.js?v=48f784bf';

export const WOOD_TREE_SOURCE = 'tinyspeck/glitch-GameServerJS CC0';

/** wood_tree.js:673 is_hatchet, in the order the remake looks for them. */
export const WOOD_TOOLS = Object.freeze(['class_axe', 'hatchet']);
const WOOD_TOOL_LABELS = Object.freeze({ hatchet: 'Hatchet', class_axe: 'Class Axe' });

export function woodToolLabel(tool) {
  return WOOD_TOOL_LABELS[tool] || 'Hatchet';
}

/**
 * The tool a harvest uses: the first working Hatchet or Class Axe, else the
 * first one owned (so its broken message shows), else null.
 */
export function pickWoodTool(inv = {}, toolState = {}, wear = WOOD_TREE_HARVEST.hatchetWear) {
  const owned = WOOD_TOOLS.filter((id) => (inv?.[id] || 0) >= 1);
  return owned.find((id) => canUseTool(toolState, id, wear).ok) || owned[0] || null;
}

/**
 * wood_tree.js onLoad maturityMap (889-896): the pettings and waterings a tree at
 * maturity 1..6 needs before it grows one (onTendComplete 1006-1007).
 */
export const WOOD_TREE_MATURITY_MAP = Object.freeze([2, 3, 4, 5, 6, 0]);

export const WOOD_TREE_HARVEST = Object.freeze({
  durationMs: 4000,
  energyCost: 20,
  hatchetWear: 5,
  dailyLimit: 1,
  plankYieldByMaturity: Object.freeze([25, 30, 40, 50, 60, 80]),
});

/**
 * wood_tree.js:1303-1331 responses, picked by doHarvest (745-754) from the
 * maturity before the harvest: harvest_state_1to0 for the wee tree it fells,
 * 3to2_2to1 for 2-3, 5to4_4to3 for 4-5, 6to5 for 6.
 */
const HARVEST_LINES = Object.freeze({
  // harvest_state_1to0 (wood_tree.js:1304-1310).
  felled: Object.freeze(['Wood: felled.', 'My trunk! My mighty tru…', "I've totally lost wood.", "Aaaand I'm spent.", 'Kiss this wood goodbye.']),
  small: Object.freeze(['Donk.', 'Thonk.', "You've got wood.", 'Planks.']),
  medium: Object.freeze([
    'Never mind the quality, feel the width.',
    'Wood you like some planks?',
    'Mighty chopper you have there.',
  ]),
  mighty: Object.freeze([
    'How much wood would a Wood Tree drop if a Wood Tree could drop wood?',
    'Tiiiiimmmmberrrrr!',
    'Many planks.',
    'Planks for having me.',
  ]),
});

function whole(value, fallback = 0, min = 0, max = 999999) {
  const number = Math.floor(Number(value));
  return Math.max(min, Math.min(max, Number.isFinite(number) ? number : fallback));
}

/**
 * Wood Tree care timing (items/wood_tree.js). Each player may pet a Wood Tree, and water it, once
 * every 5 minutes (canPet 614-626, canWater 628-640: now - pet_intervals[pc] < 5*60 refuses), and
 * the tree's been-petted / been-watered marks clear 10 minutes after a tending finds both set
 * (onTendComplete 1002-1003 apiSetTimer('onNeedsReset', 10*60*1000), onNeedsReset 904-909).
 */
export const WOOD_TREE_CARE = Object.freeze({
  intervalMs: 5 * 60 * 1000,
  needsResetMs: 10 * 60 * 1000,
});

function stamp(value) {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Fill and sanitize persisted Wood Tree fields without replacing the object. The care fields:
 * petAt / waterAt (this player's last pet and water, the source's pet_intervals[pc] /
 * water_intervals[pc]), carePets / careWaters (petted_count / watered_count), petted / watered
 * (been_petted / been_watered) and needsResetAt (when those two clear). A save from the daily
 * model has no needsResetAt: a tree marked both petted and watered there had its reset long
 * since, so both clear and nothing blocks the next pet or water.
 */
export function ensureWoodTreeState(state = {}) {
  state.maturity = whole(state.maturity, 6, 0, 6);
  state.harvestCount = whole(state.harvestCount ?? state.harvest_count, 0, 0, 1);
  state.harvestedToday = state.harvestedToday === true || state.harvested === true;
  state.totalHarvests = whole(state.totalHarvests, 0);
  state.petted = state.petted === true;
  state.watered = state.watered === true;
  state.carePets = whole(state.carePets, 0);
  state.careWaters = whole(state.careWaters, 0);
  state.petAt = stamp(state.petAt);
  state.waterAt = stamp(state.waterAt);
  state.needsResetAt = stamp(state.needsResetAt);
  if (state.petted && state.watered && !state.needsResetAt) {
    state.petted = false;
    state.watered = false;
  }
  if (state.enchanted !== true) delete state.enchanted;
  delete state.harvest_count;
  delete state.harvested;
  return state;
}

/**
 * A tree grown in a Patch or a hollow kept its care counts on the plot record (woodPetted /
 * woodWatered, counted from the daily flags); they move onto the tree's state, where every Wood
 * Tree keeps them now, and the plot's daily-flag bookkeeping goes. Returns the record.
 */
export function adoptPlotWoodCounts(record) {
  if (!record || typeof record !== 'object') return record;
  if (record.state && typeof record.state === 'object' && (record.woodPetted != null || record.woodWatered != null)) {
    const s = record.state;
    s.carePets = Math.max(whole(s.carePets, 0), whole(record.woodPetted, 0));
    s.careWaters = Math.max(whole(s.careWaters, 0), whole(record.woodWatered, 0));
  }
  delete record.woodPetted;
  delete record.woodWatered;
  delete record.seenPetted;
  delete record.seenWatered;
  delete record.seenHarvests;
  return record;
}

/**
 * The ms before this player may pet (or water) the tree again: 0 when it may (wood_tree.js
 * canPet 614-626 / canWater 628-640, per player, 5 minutes).
 */
export function woodCareWait(state, kind, now = Date.now()) {
  if (!state) return 0;
  const at = stamp(kind === 'water' ? state.waterAt : state.petAt);
  if (!at) return 0;
  const left = at + WOOD_TREE_CARE.intervalMs - now;
  return left > 0 && left <= WOOD_TREE_CARE.intervalMs ? left : 0;
}

/**
 * plankProdMap[maturity - 1]. An enchanted tree (wood_tree_enchanted.js,
 * state.enchanted) has its own map, 10-60 instead of 25-80.
 */
export function plankYieldForMaturity(maturity, state = null) {
  const index = whole(maturity, 1, 1, 6) - 1;
  const map = state?.enchanted === true ? ENCHANTED_WOOD_TREE.plankYieldByMaturity : WOOD_TREE_HARVEST.plankYieldByMaturity;
  return map[index];
}

/**
 * The source names one size: maturity 1 is the "wee tree" a harvest kills
 * (wood_tree.js:451 harvest_clear tooltip, :458 maturity == 1). The other
 * words follow doHarvest's talkback tiers (745-754): 2-3, 4-5, and 6.
 */
export function woodMaturityLabel(maturity) {
  return ['Wee', 'Young', 'Young', 'Large', 'Large', 'Mighty'][whole(maturity, 1, 1, 6) - 1];
}

export function woodTreeStatusLabel(state = {}) {
  const s = ensureWoodTreeState(state);
  if (s.maturity <= 0) return 'Cleared · only a patch remains';
  const yieldCount = plankYieldForMaturity(s.maturity, s);
  // Care marks no longer show: they belong to the 5-minute clocks, not the day.
  return s.harvestedToday
    ? `${woodMaturityLabel(s.maturity)} · harvested today`
    : `${woodMaturityLabel(s.maturity)} · ${yieldCount} planks · Hatchet required`;
}

/** Read-only harvest gate used by the verb menu. */
export function quoteWoodTreeHarvest(state, inv = {}, pc = {}, toolState = {}) {
  const s = ensureWoodTreeState(state || {});
  if (s.maturity <= 0) {
    return { ok: false, reason: 'cleared', msg: 'This Wood Tree has been cleared.' };
  }
  if (s.harvestedToday) {
    // wood_tree.js harvest conditions 495 (the tree's own line; the Hatchet's pack verb has its own).
    return {
      ok: false,
      reason: 'daily_limit',
      msg: 'You can only harvest from this tree once per game day.',
    };
  }
  // Woodier Harvest (gardening_harvest_wood): 12 energy and 3 Hatchet wear.
  const woodier = woodHarvestOverrides(pc?.imaginationUpgrades);
  const hatchetWear = woodier?.toolWear ?? WOOD_TREE_HARVEST.hatchetWear;
  const woodTool = pickWoodTool(inv, toolState, hatchetWear);
  if (!woodTool) {
    return {
      ok: false,
      reason: 'hatchet',
      // wood_tree.js:678.
      msg: "You can't just pluck planks from a tree! You need something to gently extract them with. A hatchet, maybe?",
    };
  }
  const energyCost = woodier?.energyCost ?? WOOD_TREE_HARVEST.energyCost;
  const tool = canUseTool(toolState, woodTool, hatchetWear);
  if (!tool.ok) return { ...tool, reason: 'broken_hatchet', msg: tool.msg, toolId: woodTool };
  if ((pc?.energy || 0) <= energyCost) {
    return {
      ok: false,
      reason: 'energy',
      msg: `You need ${energyCost} energy to harvest this tree.`,
    };
  }
  return {
    ok: true,
    durationMs: WOOD_TREE_HARVEST.durationMs,
    energyCost,
    hatchetWear,
    tool: woodTool,
    toolLabel: woodToolLabel(woodTool),
    plankYield: plankYieldForMaturity(s.maturity, s),
    maturity: s.maturity,
    condition: tool.condition,
  };
}

function harvestLine(maturity, turn) {
  const pool = maturity >= 6
    ? HARVEST_LINES.mighty
    : maturity >= 4
      ? HARVEST_LINES.medium
      : maturity >= 2
        ? HARVEST_LINES.small
        : HARVEST_LINES.felled;
  return pool[whole(turn, 0) % pool.length];
}

/** Commit one atomic harvest after every gate succeeds. */
export function harvestWoodTree(state, inv = {}, pc = {}, toolState = {}) {
  const s = ensureWoodTreeState(state || {});
  const quote = quoteWoodTreeHarvest(s, inv, pc, toolState);
  if (!quote.ok) return quote;
  const toolUse = useToolCondition(toolState, quote.tool, quote.hatchetWear);
  if (!toolUse.ok) return { ...toolUse, reason: 'broken_hatchet' };

  const maturityBefore = s.maturity;
  // G289: metabolics_lose_energy, nothing lost while dead (inc_metabolics.js 108-122).
  loseEnergy(pc, quote.energyCost);
  inv.plank = (inv.plank || 0) + quote.plankYield;
  s.harvestedToday = true;
  s.totalHarvests += 1;

  // Production trees above maturity 2 lose one maturity every second harvest.
  // Wee trees lose one immediately, matching `wood_tree.js::endHarvest`.
  if (maturityBefore <= 2 || s.harvestCount !== 0) {
    s.maturity = Math.max(0, maturityBefore - 1);
    s.harvestCount = 0;
  } else {
    s.harvestCount = 1;
  }
  // endHarvest 783-786: a tree that lives on starts its care counts over.
  if (s.maturity > 0) {
    s.carePets = 0;
    s.careWaters = 0;
  }

  return {
    ok: true,
    plankYield: quote.plankYield,
    maturityBefore,
    maturityAfter: s.maturity,
    depleted: s.maturity <= 0,
    energyCost: quote.energyCost,
    tool: quote.tool,
    toolLabel: quote.toolLabel,
    toolUse,
    line: harvestLine(maturityBefore, s.totalHarvests - 1),
    source: WOOD_TREE_SOURCE,
  };
}

/**
 * This player's own care clock, set when a pet or water lands (wood_tree.js onTendComplete
 * 987-988 water_intervals[pc] = time(), 997-998 pet_intervals[pc]). Online the server counts a
 * shared tree's care, and the page keeps only this.
 */
export function stampWoodCare(state, kind, now = Date.now()) {
  const s = ensureWoodTreeState(state || {});
  if (kind === 'pet') s.petAt = now;
  else if (kind === 'water') s.waterAt = now;
  return s;
}

/**
 * A Wood Tree's care, at the moment a pet or water lands, wherever the tree stands (a street, a
 * Patch, a hollow): wood_tree.js onTendComplete 955-1010. Each one counts (petted_count,
 * watered_count, 981 / 992) and marks the tree (been_petted / been_watered) and this player's
 * clock; once a tending finds both marks set, they clear 10 minutes on (1002-1003, onNeedsReset
 * 904-909), and if both counts reach maturityMap[m-1] (889-896, 1005-1007) the tree grows one
 * maturity and both counts start over (plusMaturity 1091-1095). Returns 'grew', true (counted)
 * or false (a cleared tree: onDie is on its way). opts.own false: another player's care (a
 * visitor's, applied on the owner's tree), which counts but leaves this player's clock alone.
 */
export function noteWoodCare(state, kind, now = Date.now(), opts = {}) {
  const s = ensureWoodTreeState(state || {});
  if (kind !== 'pet' && kind !== 'water') return false;
  if (opts.own !== false) stampWoodCare(s, kind, now);
  if (s.maturity <= 0) return false;
  if (s.needsResetAt && now >= s.needsResetAt) {
    s.petted = false;
    s.watered = false;
    s.needsResetAt = 0;
  }
  if (kind === 'pet') {
    s.carePets += 1;
    s.petted = true;
  } else {
    s.careWaters += 1;
    s.watered = true;
  }
  if (!(s.petted && s.watered)) return true;
  s.needsResetAt = now + WOOD_TREE_CARE.needsResetMs;
  if (s.maturity < 6) {
    const need = WOOD_TREE_MATURITY_MAP[s.maturity - 1];
    if (s.carePets >= need && s.careWaters >= need) {
      s.maturity += 1;
      s.harvestCount = 0;
      s.carePets = 0;
      s.careWaters = 0;
      return 'grew';
    }
  }
  return true;
}

/**
 * A new game day: this player may harvest the tree again (canHarvest by intervals[today],
 * 592-612). Care has no day: it runs on the 5-minute clocks above.
 */
export function resetWoodTreeDay(state = {}) {
  const s = ensureWoodTreeState(state);
  s.harvestedToday = false;
  return s;
}
