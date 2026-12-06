/**
 * The Glitchmas Tree keepsake (G1375 slice 2; plan research/plans/glitchmas-tree-2026-12-05.md 2.6,
 * Austin's pick 7): Tiny Speck's felt tree_xmas, drawn in 2009 and never shipped (glitch-items
 * misc/tree_xmas, tagged deleted, groddle, no_trade; no item file), given to everyone who helped with
 * the town's Glitchmas Tree, once a season: when the tree is lit, or at the season's end if it never
 * was. Home furniture with Light up / Lights out; lit, its stitched garland glows in three colours
 * and its star shines, above the house's Dametime darkening at night.
 *
 * [CC0, our use]: the tree is Tiny Speck's; its lights are its own garland stitches recoloured (the
 * 12-04 mockup's masks.py, cut by tools/glitchmas-art/build.py). Pure: no Pixi, no DOM. The world side
 * is features/glitchmas-keepsake-feature.js; the placed piece keeps `lit` on its row (home-decor
 * normalizePlaced), saved with the house.
 */

export const KEEPSAKE_CLASS = 'glitchmas_tree';

const DIR = 'assets/sprites/made/glitchmas';
/** tools/glitchmas-art/build.py KEEPSAKE_W: 135 x 243 world px (its @3x file loads at that size), feet on the bottom edge. */
export const KEEPSAKE_ART = Object.freeze({ path: `${DIR}/glitchmas_tree@3x.webp`, w: 135, h: 243, foot: 0 });
export const KEEPSAKE_ICON = `${DIR}/glitchmas_tree_icon@3x.webp`;
/** The lit layers, each on the tree's own canvas: three groups of garland lights and the star's glow. */
export const KEEPSAKE_LIGHTS = Object.freeze([1, 2, 3].map((k) => `${DIR}/glitchmas_tree_lights_${k}@3x.webp`));
export const KEEPSAKE_STAR = `${DIR}/glitchmas_tree_star@3x.webp`;

/** Every word it shows (plain, short, no em dashes). */
export const KEEPSAKE_TEXT = Object.freeze({
  name: 'Glitchmas Tree',
  namePlural: 'Glitchmas Trees',
  desc: 'A little felt Glitchmas Tree with a stitched star, a thank you for helping raise the town tree in Groddle Forest Junction. Set it up at home and light it up.',
  lightUp: 'Light up',
  lightsOut: 'Lights out',
  lightUpTip: 'Switch on its lights.',
  lightsOutTip: 'Switch off its lights.',
  litLine: 'The little Glitchmas Tree lights up.',
  outLine: 'The little Glitchmas Tree goes dark.',
  subtitleLit: 'Lit',
  subtitleDark: 'Lights out',
  visitorLit: (name) => (name ? `${name}'s, lit` : 'Lit'),
});

/** The pack's item (inventory ensureItem): never sold, traded, auctioned, mailed or given (its own no_trade tag). */
export const KEEPSAKE_ITEM = Object.freeze({
  label: KEEPSAKE_TEXT.name,
  namePlural: KEEPSAKE_TEXT.namePlural,
  desc: KEEPSAKE_TEXT.desc,
  icon: KEEPSAKE_ICON,
  baseCost: 0,
  stackMax: 11,
  sellable: false,
  donatable: false,
  tags: Object.freeze(['no_trade', 'no_auction', 'no_rube', 'no_vendor', 'no_mail', 'no_drop']),
});

/** The keepsake as a placeable piece (js/home-decor.js furnitureDef), on the floor as a plant stands. */
export const KEEPSAKE_DECOR = Object.freeze({
  classTsid: KEEPSAKE_CLASS,
  label: KEEPSAKE_TEXT.name,
  desc: KEEPSAKE_TEXT.desc,
  baseCost: 0,
  placementSet: Object.freeze(['bookshelf', 'chair', 'front']),
  slot: 'floor',
  tabletop: false,
  canFlip: true,
  art: KEEPSAKE_ART,
  noTrade: true,
  source: 'CC0, our use (G1375): Tiny Speck tree_xmas (never shipped), lights from its own stitches; tools/glitchmas-art/build.py',
});

/** A placed row's lights (home-decor normalizePlaced keeps `lit: true` on the keepsake's rows only). */
export const keepsakeLit = (row) => row?.classTsid === KEEPSAKE_CLASS && row?.lit === true;

/**
 * The three light groups' alphas at a time (ms): each breathes on its own beat, a third apart; a
 * steady glow under reduced motion.
 */
export function keepsakeTwinkle(now, motion = true) {
  if (!motion) return [1, 1, 1];
  const t = (Number(now) || 0) / 1000;
  return [0, 1, 2].map((k) => Math.round((0.62 + 0.38 * Math.sin(t * 2.2 + k * 2.1)) * 100) / 100);
}
