/**
 * The inside of a home on the snow (js/winter-block.js), which waits with its street (pure data and rules: no Pixi, no DOM).
 *
 * All of them are one layout, `snow-home` (tools/model-home/layouts/snow-home.json): the same floors, ladders, rooms and
 * garden spots, so an owner may change their house for another of the four and nothing in it moves. What differs is the art:
 * an Igloo and a Snow Castle have rooms of snow, a Log Cabin rooms of logs and a Gingerbread House rooms of biscuit and icing
 * (Austin 2026-12-31: "slightly different artwork to better match their front design"; tools/snow-home/art.mjs).
 *
 * Their art and room file are on a development site only (tools/waiting-streets.mjs), and so are the three model homes the
 * Testers' Lab leads to: nothing made for the live game names one while the street waits (js/model-home.js SNOW_MODEL_HOMES).
 */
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

const LAB = Object.freeze({ tsid: 'GIFTESTERSLAB01', label: "The Testers' Lab" });
const model = (n, house, label, here) => ({
  tsid: `GM5NOWHOME0000${n}`,
  source: `LM5NOWHOME0000${n}`,
  label,
  hubId: '101',
  hubName: 'Aranna',
  layout: SNOW_LAYOUT,
  house,
  lab: true,
  way: LAB,
  words: { way: "The Testers' Lab's Prototype Teleporter leads to it.", here },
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
/** The three furnished ones, a row of js/model-home.js each. */
export const SNOW_MODELS = Object.freeze([
  model(1, 'igloo', 'Snow Model Home', 'You are here. An Igloo and a Snow Castle look like this inside.'),
  model(2, 'cabin', 'Log Cabin Model Home', 'You are here. A Log Cabin looks like this inside.'),
  model(3, 'ginger', 'Gingerbread Model Home', 'You are here. A Gingerbread House looks like this inside.'),
]);
