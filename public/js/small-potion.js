/**
 * The Pocket-Size Potion (ours, idea I1292; not Glitch's). Glitch's De-Embiggenifying Potion keeps its
 * cloud and its ten seconds (js/potions.js PHYSICS_ITEMS). This stronger one is drunk: you are small for
 * the potion's ten seconds with its sound, and stay small to look at for the rest of 30 minutes, on every
 * street you walk to. Looks only: moves, jumps, reach and the collision box stay your own. It is a drink
 * and not a cloud, so nobody is made small for half an hour by walking into someone else's potion.
 *
 * Online the realtime server uses the drink through the site's ledger, keeps who is small and until when,
 * and tells the street (groddle-afternoon-server small_potion.go; features/small-potion-feature.js).
 */
export const POCKET_SIZE = 'potion_pocket_size';
export const SMALL_MS = 30 * 60 * 1000; // small_potion.go smallLife
export const SMALL_SCALE = 0.6; // the De-Embiggenifying cloud's own pc_scale

export const POCKET_SIZE_ITEM = Object.freeze({
  label: 'Pocket-Size Potion',
  namePlural: 'Pocket-Size Potions',
  desc: 'A stronger brew of the De-Embiggenifying Potion. One drink makes you small enough for a pocket, and you stay that way for 30 minutes. It only changes how you look.',
  baseCost: 1200,
  stackMax: 1,
  tags: Object.freeze(['potion', 'tinctures_potions', 'pm3', 'no_rube']),
});

/**
 * Twice the De-Embiggenifying Potion's inputs (catalog_recipes.js 312: 1 Essence of Purple, 5 Helium, 11 Tiny
 * Bubbles), rounded up to the source's odd numbers, for twice its iMG, one Potionmaking level on. Selling a bottle to
 * a vendor pays 990 at best; its ingredients cost 1,388 at best and sell for 1,272 (tests/i1292).
 */
export const POCKET_SIZE_RECIPE = Object.freeze({
  id: POCKET_SIZE,
  name: 'Pocket-Size Potion',
  tool: 'cauldron',
  energyCost: 60,
  xpReward: 300,
  waitMs: 4000,
  inputs: Object.freeze([
    Object.freeze({ classTsid: 'essence_of_purple', qty: 2 }),
    Object.freeze({ classTsid: 'helium', qty: 11 }),
    Object.freeze({ classTsid: 'tiny_bubble', qty: 23 }),
  ]),
  outputs: Object.freeze([Object.freeze({ classTsid: POCKET_SIZE, qty: 1 })]),
  skill: 'potionmaking_3',
  skills: Object.freeze(['potionmaking_3']),
  achievements: Object.freeze([]),
  toolWear: 2,
  taskLimit: 3,
  learnt: 1,
  source: 'ours (I1292): twice the De-Embiggenifying Potion',
});

export const SMALL_TEXT = Object.freeze({
  name: 'Pocket-size',
  desc: 'You are small to look at. Everything else about you is the same.',
  again: 'You are already pocket-size.',
  done: 'You are pocket-size for 30 minutes.',
  growLabel: 'Grow back',
  growTip: 'Go back to your own size now',
  grown: 'You are your own size again.',
});

/** ms left of a stay (0: full size), never more than one drink gives. */
export function smallLeft(until, now = Date.now()) {
  const ms = Number(until) - now;
  return ms > 0 ? Math.min(SMALL_MS, ms) : 0;
}

/** A saved { until, pass } as this page may use it: a clock set back never makes it longer. */
export function savedSmall(row, now = Date.now()) {
  const left = smallLeft(row?.until, now);
  return left ? { until: now + left, pass: typeof row.pass === 'string' ? row.pass.slice(0, 120) : '' } : { until: 0, pass: '' };
}
