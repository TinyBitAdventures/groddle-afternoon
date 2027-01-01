/**
 * The inside of a home on the snow (js/winter-block.js), which waits with its street (pure data and rules: no Pixi, no DOM).
 *
 * All of them are one layout, `snow-home` (tools/model-home/layouts/snow-home.json): the same floors, ladders, rooms and
 * garden spots, so an owner may change their house for another of the four and nothing in it moves. What differs is the art:
 * an Igloo and a Snow Castle have rooms of snow, a Log Cabin rooms of logs and a Gingerbread House rooms of biscuit and icing
 * (Austin 2026-12-31: "slightly different artwork to better match their front design"; tools/snow-home/art.mjs).
 *
 * Each has its own roofs to walk on (SNOW_ROOFS), and three of them a chimney (snowChimney).
 *
 * What they are furnished with differs too, house by house (tools/model-home/snow-staging.json).
 *
 * The empty home an owner gets waits with the street (tools/waiting-streets.mjs). Four furnished ones are open to everyone, on
 * a street of their own (SNOW_MODEL_STREET, SNOW_SHOW_HOMES, in js/model-home.js MODEL_HOMES; Austin 2026-12-31: "Folks should
 * be able to see the model homes but not see anything else"). The Testers' Lab had a street and three homes of its own for a
 * day; its card now takes a tester to that street (Austin 2026-12-31: "just direct the Testers' Lab with a free transport to
 * the new public snowy street"), and a save left in one of them opens there too (RETIRED_SNOW_PLACES).
 */
import { LAID_ROOF_PREFIX } from './lot-houses.js?v=54249699';
export const SNOW_LAYOUT = 'snow-home';
export const SNOW_ART = 'assets/home-interiors/snow-home/';

/** The house (js/lot-houses.js SNOW_HOUSE_PICKS) that has rooms of its own, and the folder under SNOW_ART they are in. */
const LOOK_DIRS = Object.freeze({ cabin: 'cabin/', ginger: 'ginger/' });

/** PURE: a street file of the layout with the rooms of `house` in it; as it is for a house with the rooms of snow, or another layout. */
export function withSnowLook(file, house) {
  const dir = Object.hasOwn(LOOK_DIRS, String(house)) ? LOOK_DIRS[house] : '';
  if (!dir) return file;
  const dress = (d) => (d.src?.startsWith(SNOW_ART) ? { ...d, src: `${SNOW_ART}${dir}${d.src.slice(SNOW_ART.length)}` } : d);
  return {
    ...file,
    layers: file.layers.map((l) => (l.decos ? { ...l, decos: l.decos.map(dress) } : l)),
    ...(file.doors ? { doors: file.doors.map(dress) } : {}),
    ...(file.home ? { home: { ...file.home, doors: file.home.doors.map(dress) } } : {}),
  };
}

/**
 * The roofs you stand on (Austin 2026-12-31: "I would expect to be able to jump up on to the roof from here" and "to walk down
 * here"), each read off its house's own picture (tools/snow-home/art.mjs), in the layout's px: `low` from the end of the
 * balcony down over the way in, off its eave to the yard; `up` over the loft, a jump from the blocks of snow on the
 * balcony. The snowy ones' `up` runs on into the hill at the street's end. The two pitched ones end at an eave there: `bank` is
 * the snow under it, with a wall to the house's side and a ladder back up. Lines go by js/lot-houses.js LAID_ROOF_PREFIX, so
 * the two pitched roofs are slid down as on their street (js/roof-slide.js).
 */
const SNOWY = Object.freeze({
  low: [[1700, 1113], [1740, 1042], [1780, 1015], [1820, 1001], [1900, 989], [1940, 922], [1980, 884], [2020, 866]],
  up: [[2280, 661], [2330, 571], [2380, 525], [2420, 501], [2500, 469], [2580, 452], [2620, 448], [2780, 439], [2860, 438], [2940, 441], [3020, 447], [3100, 458], [3180, 478], [3260, 507], [3340, 540], [3420, 573], [3500, 601], [3600, 629]],
});
const BANK = Object.freeze([[3400, 1082], [3460, 1062], [3500, 1051], [3540, 1044], [3600, 1038]]);
export const SNOW_ROOFS = Object.freeze({
  igloo: SNOWY,
  castle: SNOWY,
  cabin: Object.freeze({
    low: [[1660, 1096], [1700, 1069], [1780, 1016], [1860, 964], [1940, 911], [2020, 866]],
    up: [[2180, 666], [2220, 625], [2300, 574], [2380, 527], [2460, 484], [2540, 444], [2620, 409], [2700, 379], [2780, 356], [2820, 348], [2860, 347], [2900, 354], [2980, 376], [3060, 405], [3140, 440], [3220, 479], [3300, 522], [3380, 569], [3460, 618], [3500, 644]],
    bank: BANK,
  }),
  ginger: Object.freeze({
    low: [[1660, 1092], [1700, 1066], [1780, 1013], [1860, 960], [1940, 908], [2020, 866]],
    up: [[2190, 685], [2230, 620], [2300, 581], [2380, 537], [2460, 495], [2540, 456], [2620, 419], [2700, 387], [2780, 359], [2820, 348], [2860, 346], [2900, 356], [2980, 383], [3060, 415], [3140, 452], [3220, 490], [3300, 532], [3380, 575], [3460, 621], [3500, 644]],
    bank: BANK,
  }),
});
/** By the eave at the far end of a pitched roof: what keeps the bank out of the house, and the way back up (ladder_interior_4steps, as inside). */
const FAR_SIDE = Object.freeze({
  wall: { x: 3399, y: 590, h: 500 },
  ladder: { x: 3450, b: 1066, w: 58, h: 454 },
  steps: [['ladder_interior_4steps', 1068, 158], ['ladder_interior_4steps', 912, 158], ['ladder_interior_4steps', 756, 158]],
});

const roofsOf = (house) => (Object.hasOwn(SNOW_ROOFS, String(house)) ? [house, SNOW_ROOFS[house]] : ['igloo', SNOW_ROOFS.igloo]);

/** PURE: a street file of the layout as the home of `house`: its roofs to stand on, and its rooms' art (withSnowLook). A file of another layout as it is. */
export function withSnowHome(file, house) {
  if (!isSnowFile(file)) return file;
  const { l, t } = file.bounds;
  const [name, roofs] = roofsOf(house);
  const lines = [roofs.low, roofs.up, roofs.bank || []].flatMap((pts) => pts.slice(1).map(([x2, y2], i) => [...pts[i], x2, y2]))
    .map(([x1, y1, x2, y2], i) => ({ id: `${SNOW_ROOF_PREFIX}${name}_${i}`, x1: x1 + l, y1: y1 + t, x2: x2 + l, y2: y2 + t, pc_perm: -1, item_perm: 0 }));
  const { wall, ladder, steps } = FAR_SIDE;
  const far = Boolean(roofs.bank);
  const platforms = [...file.platforms, ...lines];
  const barriers = far ? [...file.barriers, { id: 'wall_model_home_far_side', x: wall.x + l, y: wall.y + t, h: wall.h, pc_perm: null }] : file.barriers;
  const ladders = far ? [...file.ladders, { id: 'ladder_model_home_far_side', x: ladder.x + l, y: ladder.b + t, w: ladder.w, h: ladder.h }] : file.ladders;
  const layers = far ? file.layers.map((y) => (y.id !== 'middleground' ? y : { ...y, decos: [...y.decos, ...steps.map(([sprite, b, h], i) => ({ sprite, x: ladder.x + l, y: b + t, w: ladder.w, h, z: y.decos.length + i + 1, r: 0 }))] })) : file.layers;
  const stats = { ...file.stats, platformCount: platforms.length, barrierCount: barriers.length, ladderCount: ladders.length, decoCount: layers.reduce((n, y) => n + y.decos.length, 0) };
  return withSnowLook({ ...file, platforms, barriers, ladders, layers, stats }, house);
}
const isSnowFile = (file) => (file?.layers || []).some((y) => y.decos?.some((d) => d.src?.startsWith(SNOW_ART)));

/**
 * The chimney over a snow home's rooms, { x, y, wide } its opening in the layout's px, or null: Tiny Speck's stocking chimney
 * on three of them; the Gingerbread House has a candy cane there. It smokes as one on a street does (js/home-front.js).
 */
export const snowChimney = (house) => (house === 'ginger' ? null : house === 'cabin' ? { x: 2597, y: 304, wide: 26 } : { x: 2718, y: 328, wide: 26 });

/** What the four have in common: the yard you come in by, and the rooms their lamps light. */
const PLAN = Object.freeze({
  openAir: [[-750, -1600, 1700, 2300], [1700, -1600, 2262, 860]], // the yard, and the balcony over the way in
  night: {
    rooms: [
      [1712, 1318, 1708, 1108, 1760, 1090, 1900, 1072, 1890, 1135, 1930, 1020, 2080, 945, 3160, 945, 3310, 1020, 3354, 1135, 3350, 1318],
      [2360, 902, 2356, 718, 2400, 600, 2540, 538, 3150, 538, 3290, 600, 3334, 718, 3330, 902],
      [2300, 1674, 2296, 1526, 2340, 1430, 2430, 1396, 3210, 1396, 3300, 1430, 3344, 1526, 3340, 1674],
    ],
  },
  arrive: { x: 520, y: 1285 },
});

/** The street and three homes the Lab had to itself in v0.131.0, gone from the game: whoever's save says one is set down on SNOW_MODEL_STREET. */
const RETIRED = new Set(['M5NOWSTREET001', 'M5NOWHOME00001', 'M5NOWHOME00002', 'M5NOWHOME00003']);
export const isRetiredSnowPlace = (tsid) => RETIRED.has(String(tsid || '').slice(1));

/**
 * The hatch in a Snow Castle's loft (I1390; ours, inventions snow-castle-hatch), in the layout's px: `x` along the
 * ceiling, clear of the ladder and the bed, `y` the ceiling's lower edge there and `floor` the boards under it. It climbs out on
 * the castle's battlements, on its street. The other three have no flat roof, so none has a hatch (js/roof-hatch.js).
 */
export const SNOW_HATCH = Object.freeze({ house: 'castle', x: 2680, y: 556, floor: 870 });
/** The roofs of the houses on SNOW_MODEL_STREET, laid with it (tools/winter-block.mjs): `<prefix><house>_<n>`. */
export const SNOW_ROOF_PREFIX = LAID_ROOF_PREFIX;
export const hasSnowHatch = (house) => house === SNOW_HATCH.house;

/**
 * The street of model houses everyone may walk (Austin 2026-12-31: "When clicking on Snowfall quarter there should be one open for
 * Model Houses. That should take them to a street with 4 different models they can view and explore. Then later when launching
 * the new homes we'll just add blocks after that model street with purchasable houses"). It is behind the quarter's sign on
 * Snullin Ballin (js/quarter.js QUARTER_PARENT_SIGN_ID) as `arm`. js/winter-block.js `models` says what stands on it, and
 * tools/winter-block.mjs modelWinterStreet lays it: no lot, so nothing on it can be bought.
 */
export const SNOW_MODEL_STREET = Object.freeze({
  tsid: 'GM5NOWMODELST01',
  source: 'LM5NOWMODELST01',
  label: 'Snowfall Quarter, Model Houses',
  name: 'Snowfall Quarter',
  arm: 'Model Houses',
  hubId: '137',
  hubName: 'Nottis',
  /** Where you are set down beside its signpost, for whoever comes by no sign (the Testers' Lab's card): tools/model-home/build.mjs checks it. */
  arrive: Object.freeze({ x: 400, y: 1090 }),
  way: Object.freeze({ tsid: 'GHV7EKEL4MA3L56', label: 'Snullin Ballin', post: 'signpost_quarter' }),
  words: Object.freeze({ way: 'A snowy street with four model houses to walk through. Follow the Snowfall Quarter sign on Snullin Ballin.', here: 'You are here. Go in at any of the four doors.' }),
});
const show = (n, house, label, here) => {
  const { tsid, label: street, hubId, hubName, words } = SNOW_MODEL_STREET;
  return { tsid: `GM5NOWMODEL000${n}`, source: `LM5NOWMODEL000${n}`, label, layout: SNOW_LAYOUT, house, hubId, hubName, street: tsid, way: { tsid, label: street }, words: { way: words.way, here }, ...PLAN };
};
/** The four on it, in the order they stand: each is a house's door, and its own front door, and the signpost in its yard, lead back out in front of that house. */
export const SNOW_SHOW_HOMES = Object.freeze([
  show(1, 'igloo', 'Igloo Model Home', 'You are here. An Igloo looks like this inside.'),
  show(2, 'castle', 'Snow Castle Model Home', 'You are here. A Snow Castle looks like this inside.'),
  show(3, 'cabin', 'Log Cabin Model Home', 'You are here. A Log Cabin looks like this inside.'),
  show(4, 'ginger', 'Gingerbread Model Home', 'You are here. A Gingerbread House looks like this inside.'),
]);
