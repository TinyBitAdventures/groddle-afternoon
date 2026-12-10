/**
 * Trophy case styles and extra trophy cases (report #960; Austin 2026-12-04, the "Trophy Case Styles"
 * mockup, its recommendations as the ruling). Rules only: no Pixi, no DOM.
 *
 * What Glitch had (tinyspeck/glitch-GameServerJS, CC0): eight trophy cases, one per 2011 house type
 * (items/bag_trophycase_{crap,ok,nice,fancy,alakol,bottletree,heights,treehouse}.js), all 5 trophies
 * wide (classProps width 5, height 1). Each house came with one (locations/inc_upgrades.js 397, 645);
 * none was ever sold or made (base_cost 0, tags no_trade), and a case never changed its style. The
 * remake gives the first claim's case to a character (js/old-house-storage.js HOUSE_FURNISHINGS).
 *
 * Ours (inventions trophy-case-styles, trophy-case-recipe):
 * - Change Style for a trophy case, through the same picker and rules as every furniture style
 *   (js/furniture-upgrades.js): the eight cases are the styles, by their GSJS names. A case's own look
 *   is its free base style; the rest are priced by the Shelf styles' credits (furniture-upgrades-data
 *   furniture_shelf: 0, 10, 15 or 25) at CURRANTS_PER_CREDIT. A style bought once is the case's for good.
 *   Every style shows the same 5 slots, so the trophies stay where they are.
 * - A trophy case made with a Construction Tool (TROPHY_CASE_RECIPE), between Tiny Speck's Shelf (265)
 *   and Wall Cabinet (264) recipes: it looks like the Ok Trophy Case until its style is changed, and
 *   unlike the claim's case it may be traded and sold at auction.
 * - At most MAX_CASES_PER_HOME trophy cases stand in one home, the claim's included (4 x 5 = 20 slots,
 *   room for every trophy). More may wait in storage.
 */

import { OLD_TROPHY_CASES } from './old-house-storage-data.js?v=fa3e6097';

/** The made trophy case's class (ours: Glitch had no made case). */
export const MADE_CASE = 'bag_trophycase_made';

/** The look a made case starts with (the mockup: "It comes out as an Ok Trophy Case"). */
export const MADE_CASE_LOOK = 'bag_trophycase_ok';

/**
 * The made case as an item (ours). Base cost the Wall Cabinet's (items/bag_furniture_wallcabinet.js
 * base_cost 1350); one to a pack slot as every piece of furniture (stackmax 1).
 */
export const MADE_CASE_ITEM = Object.freeze({
  label: 'Trophy Case',
  namePlural: 'Trophy Cases',
  desc: 'A wall case that shows off 5 trophies. It starts out plain, and Change Style dresses it as any of the old trophy cases. Unlike the case a home comes with, this one can be traded.',
  baseCost: 1350,
  stackMax: 1,
  tags: Object.freeze(['no_rube', 'furniture']),
});

/**
 * The styles, cheapest first: each style is one of the eight cases, by its GSJS label. `id` is the
 * upgrade id the piece saves (ours: numbers past the catalog's, js/furniture-upgrades.js cleans ids
 * to digits); `credits` the Shelf style each matches (furniture_shelf in furniture-upgrades-data.js:
 * Basic Wooden 94 = 0, Small Wooden = 10, Firebog / Uralia / Wooden = 15, Vintage Black / Glass 95 = 25).
 */
export const TROPHY_CASE_STYLES = Object.freeze([
  Object.freeze({ id: '9001', cls: 'bag_trophycase_crap', credits: 0 }),
  Object.freeze({ id: '9002', cls: 'bag_trophycase_ok', credits: 0 }),
  Object.freeze({ id: '9003', cls: 'bag_trophycase_nice', credits: 10 }),
  Object.freeze({ id: '9006', cls: 'bag_trophycase_bottletree', credits: 15 }),
  Object.freeze({ id: '9007', cls: 'bag_trophycase_heights', credits: 15 }),
  Object.freeze({ id: '9008', cls: 'bag_trophycase_treehouse', credits: 15 }),
  Object.freeze({ id: '9004', cls: 'bag_trophycase_fancy', credits: 25 }),
  Object.freeze({ id: '9005', cls: 'bag_trophycase_alakol', credits: 25 }),
]);

/** Every class that is a trophy case: the eight old ones and the made one. */
export const TROPHY_CASE_CLASSES = Object.freeze([...Object.keys(OLD_TROPHY_CASES), MADE_CASE]);

/** The look (an old case class) a class shows before any style. */
export function caseBaseLook(cls) {
  return cls === MADE_CASE ? MADE_CASE_LOOK : cls;
}

/**
 * Upgrade rows in js/furniture-upgrades-data.js's shape, one per trophy case class: every style but
 * the case's own look (that is the base, upgrade 0, always free). Each row's art is that style's case
 * frame (js/old-house-storage-data.js: the OGA x1 frame, its sharp 3x twin in js/sprite-hires.js, and
 * its own SWF's foot), so the trophies stand on whichever case is drawn (caseTrophySpot reads its size).
 */
export const TROPHY_CASE_UPGRADES = Object.freeze(Object.fromEntries(TROPHY_CASE_CLASSES.map((cls) => {
  const look = caseBaseLook(cls);
  const upgrades = {};
  for (const s of TROPHY_CASE_STYLES) {
    if (s.cls === look) continue;
    const d = OLD_TROPHY_CASES[s.cls];
    upgrades[s.id] = Object.freeze({ name: d.label, credits: s.credits, visible: true, art: Object.freeze({ ...d.art }) });
  }
  return [cls, Object.freeze({ canRevert: true, upgrades: Object.freeze(upgrades) })];
})));

/** The case class whose look a piece shows: its style's, else its base look. */
export function caseLookOf(cls, upgradeId = '') {
  const style = TROPHY_CASE_STYLES.find((s) => s.id === String(upgradeId || ''));
  return style && TROPHY_CASE_UPGRADES[cls]?.upgrades?.[style.id] ? style.cls : caseBaseLook(cls);
}

// —— The made case's recipe ——

/**
 * The Construction Tool recipe (ours), shaped as Tiny Speck's neighbours (items/catalog_recipes.js 264
 * Wall Cabinet: 1 Metal Bar, 2 Metal Rods, 10 Boards, 12 Snails, 180 energy, 44 iMG; 265 Shelf: 2 Metal
 * Rods, 6 Boards, 12 Snails, 150 energy, 30 iMG; both Engineering I and Furnituremaking II, 3 s, tool
 * wear 2): between the two. Up to 10 at once, as the two neighbours (Austin 2026-12-04; the mockup said 5).
 */
export const TROPHY_CASE_RECIPE = Object.freeze({
  id: 'trophy_case',
  name: 'Trophy Case',
  tool: 'construction_tool',
  energyCost: 165,
  xpReward: 37,
  waitMs: 3000,
  inputs: Object.freeze([
    Object.freeze({ classTsid: 'metal_post', qty: 1 }),
    Object.freeze({ classTsid: 'metal_rod', qty: 2 }),
    Object.freeze({ classTsid: 'board', qty: 8 }),
    Object.freeze({ classTsid: 'snail', qty: 12 }),
  ]),
  outputs: Object.freeze([Object.freeze({ classTsid: MADE_CASE, qty: 1 })]),
  skill: 'engineering_1',
  skills: Object.freeze(['engineering_1', 'furnituremaking_2']),
  achievements: Object.freeze([]),
  toolWear: 2,
  taskLimit: 10,
  learnt: 1,
  source: "ours (#960, inventions trophy-case-recipe): shaped as Tiny Speck's Wall Cabinet (264) and Shelf (265) recipes",
});

// —— How many cases a home shows ——

/** Trophy cases standing in one home at most, the claim's included (ours, the mockup's cap). */
export const MAX_CASES_PER_HOME = 4;

export const CASE_CAP_TEXT = 'Your home already has four trophy cases.';

export function isTrophyCaseClassAny(cls) {
  return TROPHY_CASE_CLASSES.includes(String(cls || ''));
}

/** Trophy cases standing in these rooms (each a js/home-decor.js state with `placed`). */
export function casesStanding(rooms = []) {
  let n = 0;
  for (const room of rooms) {
    for (const row of Array.isArray(room?.placed) ? room.placed : []) if (isTrophyCaseClassAny(row?.classTsid)) n += 1;
  }
  return n;
}

/**
 * Why `cls` may not be set down in a home whose rooms are `rooms` ('' when it may): a fifth trophy case.
 * `moving` a case already standing there is no new one.
 */
export function caseCapRefusal(rooms, cls, { moving = false } = {}) {
  if (moving || !isTrophyCaseClassAny(cls)) return '';
  return casesStanding(rooms) >= MAX_CASES_PER_HOME ? CASE_CAP_TEXT : '';
}
