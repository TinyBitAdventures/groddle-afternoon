/**
 * I1407: what you gather pops out of its giver and flies to the pack, as Glitch drew it
 * (pc.createItemFromSource: npc_piggy.js 1607, include/trants.js 303, include/garden.js 511), and a Super
 * Harvest's bonus comes about 4 s later beside you, under the rainbow (createItemFromOffsetDelayed(..,
 * {x: 0, y: -75}, false, 4000, ..), players/inc_items.js 379-445).
 *
 * Everything is in the pack and the save at once, the bonus too: only its picture and its line wait, so
 * closing the page loses nothing. This file decides what flies and when; game.js draws it (flyToPackFrom).
 */

/** The verbs whose yield flies: one flight a result, the thing gathered. What else came along floats as before. Rocks: include/mining.js 344. */
const GATHER = Object.freeze({ npc_piggy: 'nibble', npc_chicken: 'squeeze', npc_butterfly: 'milk', garden_plot: 'harvest', wood_tree: 'harvest' });

/** createItemFromOffsetDelayed's 4000 ms, and its second between two bonuses due at once (387-390). */
export const BONUS_DELAY_MS = 4000;
export const BONUS_GAP_MS = 1000;
/** At most this many flights up at once; past it a yield floats as words (fast garden picking). */
export const MAX_FLIGHTS = 4;

export function gathers(classId, verbId) {
  const c = String(classId || '');
  return (GATHER[c] || (c.startsWith('trant_') ? 'harvest' : /^rock_[a-z]+_\d$/.test(c) ? 'mine' : '')) === verbId && Boolean(verbId);
}

/** A Patch's dig (patch.js 587) and a dead tree's Planks (trant_bean_dead.js 171): a Patch's other verbs give nothing to fly. */
export const plotFlies = (verbId) => verbId === 'dig' || verbId === 'clear';

/** Flights that leave together stand this far apart, so no icon covers the next one's count (ours: Glitch drew them on one spot). */
export const FLIGHT_GAP = 120;

/**
 * W573, W574 (Austin 2027-01-01: "extend the harvest gather animation to ... anything else harvestable"): what any
 * node, animal or find gives flies to the pack from where it was, as Glitch's pc.createItemFromSource and
 * createItemFromOffset drew it (dirt_pile.js 431, peat_1.js 268, npc_salmon.js 201, dust_trap.js 76 by its drop table).
 *
 * Flies each [classTsid, qty] from `source` (a street sprite, or a point in the player's space), or hands it to
 * `float(classTsid, qty, i)` where it can't fly (i counts the floated). Call it once the pack is redrawn. `side`
 * starts them that many steps beside the source, for a find that comes with a yield already flying from it.
 */
export function flyOrFloat(engine, gains, source, float, { side = 0 } = {}) {
  const from = source && !source.destroyed && (source.parent || (typeof source.toGlobal !== 'function' && Number.isFinite(source.x))) ? source : null;
  const first = side || -(gains.length - 1) / 2;
  let i = 0;
  gains.forEach(([id, n], k) => {
    if (from && engine.flyToPack?.(id, n, from, { dx: (first + k) * FLIGHT_GAP })) return;
    float(id, n, i);
    i += 1;
  });
}

/**
 * PURE: { item: { id, n } | null, bonus: { id, n, line } | null } for a finished verb, or null when nothing
 * was gathered. `ordinary` is the yield without the bonus (content.js ordinaryItems).
 */
export function gatherPlan(classId, verbId, result, ordinary = {}) {
  if (!result?.ok || !gathers(classId, verbId)) return null;
  const main = result.animalKinship?.itemClassTsid || result.harvest?.fruitClass || result.gardenPlot?.cropId || result.rock?.chunkId || '';
  const id = Number(ordinary[main]) > 0 ? main : Object.keys(ordinary).find((k) => Number(ordinary[k]) > 0);
  const [superId, superN] = Object.entries(result.effects?.superItems || {})[0] || [];
  const line = result.effects?.superLine;
  const bonus = superId && superN > 0 && line ? { id: superId, n: superN, line } : null;
  const item = id ? { id, n: Number(ordinary[id]) } : null;
  return item || bonus ? { item, bonus } : null;
}

/** Shows each bonus BONUS_DELAY_MS after it was added, never two within BONUS_GAP_MS. */
export function createBonusQueue({ show, now = () => Date.now(), setTimer = (fn, ms) => setTimeout(fn, ms) }) {
  let lastDue = -Infinity;
  return {
    add(bonus) {
      const t = now();
      lastDue = Math.max(t + BONUS_DELAY_MS, lastDue + BONUS_GAP_MS);
      setTimer(() => show(bonus), lastDue - t);
      return lastDue - t;
    },
  };
}

/** Where a bonus appears, beside the player and not over the face; on the left when the right has no room. `screenX` is the player's x in the view. */
export function bonusPoint(player, screenX, viewW) {
  const side = screenX + 150 > viewW ? -1 : 1;
  return { x: player.x + side * 95, y: player.y - 75 };
}
