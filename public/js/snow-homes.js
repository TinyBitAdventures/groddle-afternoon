/**
 * The inside of a home on the snow (js/winter-block.js), which waits with its street (pure data and rules: no Pixi, no DOM).
 *
 * All of them are one layout, `snow-home` (tools/model-home/layouts/snow-home.json): the same floors, ladders, rooms and
 * garden spots, so an owner may change their house for another of the four and nothing in it moves. What differs is the art:
 * an Igloo and a Snow Castle have rooms of snow, a Log Cabin rooms of logs and a Gingerbread House rooms of biscuit and icing
 * (Austin 2026-12-31: "slightly different artwork to better match their front design"; tools/snow-home/art.mjs).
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

/** What the four have in common: the yard you come in by, and the rooms their lamps light. */
const PLAN = Object.freeze({
  openAir: [[-750, -1600, 1700, 2000], [1700, -1600, 2262, 560]], // the yard, and the balcony over the way in
  night: {
    rooms: [
      [1712, 1018, 1708, 808, 1760, 790, 1900, 772, 1890, 835, 1930, 720, 2080, 645, 3160, 645, 3310, 720, 3354, 835, 3350, 1018],
      [2360, 602, 2356, 418, 2400, 300, 2540, 238, 3150, 238, 3290, 300, 3334, 418, 3330, 602],
      [2300, 1374, 2296, 1226, 2340, 1130, 2430, 1096, 3210, 1096, 3300, 1130, 3344, 1226, 3340, 1374],
    ],
  },
  arrive: { x: 760, y: 985 },
});

/** The street and three homes the Lab had to itself in v0.131.0, gone from the game: whoever's save says one is set down on SNOW_MODEL_STREET. */
const RETIRED = new Set(['M5NOWSTREET001', 'M5NOWHOME00001', 'M5NOWHOME00002', 'M5NOWHOME00003']);
export const isRetiredSnowPlace = (tsid) => RETIRED.has(String(tsid || '').slice(1));

/**
 * The hatch in a Snow Castle's loft (I1390; ours, inventions snow-castle-hatch), in the layout's px: `x` along the
 * ceiling, clear of the ladder and the bed, `y` the ceiling's lower edge there and `floor` the boards under it. It climbs out on
 * the castle's battlements, on its street. The other three have no flat roof, so none has a hatch (js/roof-hatch.js).
 */
export const SNOW_HATCH = Object.freeze({ house: 'castle', x: 2680, y: 256, floor: 570 });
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
