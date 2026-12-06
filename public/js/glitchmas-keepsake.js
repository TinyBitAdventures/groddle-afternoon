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
  // Slice 3: the String of Lights wound round it.
  stringOn: 'String the lights',
  stringOnTip: 'Wind your String of Lights round it.',
  stringOff: 'Take the lights down',
  stringOffTip: 'Put the String of Lights back in your pack.',
  strungLine: 'You wind the String of Lights round the little Glitchmas Tree.',
  unstrungLine: 'You take the String of Lights down and pack it away.',
  subtitleStrung: 'Lit, with its String of Lights',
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

/**
 * The String of Lights (slice 3, G1375; ours, pack 1's D icon): wound round a keepsake you have set up
 * at home, it hangs 21 little bulbs along the tree's four stitched garlands (pack 1's B bulbs). They
 * glow and twinkle when the tree is lit and show their glass by day or dark. Taken down, it goes back
 * in the pack. Given with the keepsake to every helper of a tree that got lit (glitchmas-tree-feature
 * grantKeepsake; proposed, Austin's call against a Glitchmas vendor item at a Bulb's price).
 */
export const STRING_CLASS = 'string_of_lights';
export const STRING_ICON = `${DIR}/string_of_lights_icon@3x.webp`;
export const STRING_TEXT = Object.freeze({
  name: 'String of Lights',
  namePlural: 'Strings of Lights',
  desc: 'A string of little coloured bulbs, a thank you for helping light the town Glitchmas Tree. Wind it round your felt Glitchmas Tree at home.',
});
export const STRING_ITEM = Object.freeze({
  label: STRING_TEXT.name,
  namePlural: STRING_TEXT.namePlural,
  desc: STRING_TEXT.desc,
  icon: STRING_ICON,
  baseCost: 0,
  stackMax: 11,
  sellable: false,
  donatable: false,
  tags: Object.freeze(['no_trade', 'no_auction', 'no_rube', 'no_vendor', 'no_mail', 'no_drop']),
});
/**
 * Where its bulbs hang on the keepsake, in world px from the tree's feet (bottom middle): along the
 * four garlands of glitchmas_tree_lights_* (4, 5, 6 and 6 bulbs, top garland first), measured from
 * their stitches by tools/glitchmas-art/build.py's cut.
 */
export const STRING_SPOTS = Object.freeze([
  [-35.2, -151.3], [-11.5, -146.5], [11.8, -146.9], [35.5, -153.0],
  [-47.8, -114.5], [-24.2, -109.3], [-0.2, -107.2], [23.5, -109.0], [47.2, -112.7],
  [-53.2, -77.8], [-31.8, -70.7], [-10.5, -68.7], [10.8, -68.3], [32.2, -69.7], [53.5, -76.3],
  [-51.5, -45.3], [-31.2, -39.5], [-10.8, -35.6], [9.8, -35.4], [30.2, -37.2], [50.5, -41.3],
].map(([x, y]) => Object.freeze({ x, y })));
/** Pack 1's B bulbs (90 x 108 at 3x, the socket's top at 45, 27), drawn 26 px tall (the glass about 10): one colour after another. */
export const STRING_COLOURS = Object.freeze(['red', 'gold', 'green', 'ice', 'pink']);
export const STRING_BULB = Object.freeze({ h: 26, w: 26 * 90 / 108, anchorX: 0.5, anchorY: 27 / 108 });
export const STRING_BULB_ART = (colour, on) => `${DIR}/xmas_bulb_${colour}_${on ? 'on' : 'off'}@3x.webp`;
/** A placed row's String of Lights (home-decor normalizePlaced keeps `strung: true` on the keepsake's rows only). */
export const keepsakeStrung = (row) => row?.classTsid === KEEPSAKE_CLASS && row?.strung === true;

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
