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

/**
 * W573 (Austin 2027-01-01, "others like lumps of earth don't"): the nodes that hand their yield over with
 * pc.createItemFromSource fly it too: dirt_pile.js 413 and 431, peat_1.js 268, ice_knob.js 273,
 * mortar_barnacle.js 261, jellisac.js 202, paper_tree.js 498, npc_sloth.js 425. A Dust Trap's and a Salmon's
 * never did (their items came straight to the pack), so those float as words.
 */
const NODES = new Set(['dirt_pile', 'peat_1', 'peat_2', 'peat_3', 'ice_knob', 'mortar_barnacle', 'jellisac', 'paper_tree', 'npc_sloth']);
export const nodeFlies = (classId) => NODES.has(String(classId || ''));
/** A Patch's dig (patch.js 587) and a dead tree's Planks (trant_bean_dead.js 171). */
export const plotFlies = (verbId) => verbId === 'dig' || verbId === 'clear';

/** Flies each [classTsid, qty] from `sprite`, or hands it to `float(classTsid, qty, i)` where it can't fly (i counts the floated). Call it once the pack is redrawn. */
export function flyOrFloat(engine, gains, sprite, float) {
  let i = 0;
  for (const [id, n] of gains) {
    const source = sprite && !sprite.destroyed && sprite.parent ? sprite : null;
    if (source && engine.flyToPack?.(id, n, source)) continue;
    float(id, n, i);
    i += 1;
  }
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
