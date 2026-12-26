/**
 * The Groddle Meadow cottages (I441): Glitch's fifteen meadow home templates, three sizes of five styles, as rows for
 * js/model-home.js. Pure data. A size is one shell (tools/model-home/layouts/cottage-<size>.json: the yard, the sky and
 * the floor) and a style is one row (tools/model-home/cottage-styles.json: which house deco, its windows and its seats).
 *
 * What Glitch had: the templates LLI1219QFT7184O and on, 3,500 to 15,000 currants, each house and its furniture one deco
 * of corey3.swf. Glitch never had them as model homes; the ids are its own templates' with a G.
 *
 * Ours: how you go round them. Each size is a row of cottages: Gregarious Grange's sign has one arm for each size, which
 * sets you down in the first one's yard; the door in the far wall leads on to the next yard, the last one's back out to
 * Gregarious Grange; and the sign in every yard goes to any other cottage of the row, or straight back out.
 *
 * Two are for the Testers' Lab only (Austin, 2026-12-25): their walls are other companies' arcade characters. They are
 * LAB_COTTAGES, never in MODEL_HOMES, so no sign, door, Map card, list or page made from that names them. The Lab's
 * Prototype Teleporter is the way in and their doors lead back to the Lab (features/tester-lab-feature.js); the realtime
 * server lets only testers join them (tools/build-realtime-streets.mjs, class lab_home). The others are numbered without
 * a gap, so nothing asks where the missing one is.
 */

/** The street every row's sign stands on: next to the start, with a subway station, so its road is open in every world. */
const GRANGE = Object.freeze({ tsid: 'GLI32G3NUTD100I', label: 'Gregarious Grange', post: 'signpost_2' });
/** The Testers' Lab (js/tester-lab.js TESTER_LAB_TSID and TESTER_LAB_LABEL; the tests hold them the same). */
const LAB = Object.freeze({ tsid: 'GIFTESTERSLAB01', label: "The Testers' Lab" });

/** Where the Teleporter sets you down in one: the left end of its yard, in the street's px (the layouts' `arrive`). */
const LAB_ARRIVE = Object.freeze({ x: 300, y: 607 });

/** The template ids without their first letter, by style, and what a player is told while in it. */
const SIZES = Object.freeze({
  small: {
    name: 'Small',
    way: 'Five of them, each two snug rooms and a yard. Follow the sign on Gregarious Grange.',
    openAir: [[-750, -1600, 1203, 2000]], // the yard, up to the front wall
    styles: [
      ['LI1219QFT7184O', 'A marble hall, and a table for two.'],
      ['LI1221RFT71H7G', 'Built out of cardboard boxes. Please handle with care.'],
      ['LI123VRFT714DD', 'Snow on the floor, and it never melts.'],
      ['LI124LSFT71NI9', 'Somebody here is very fond of rooks.'],
      ['LI125HTFT71C3R', 'Everything in it was once a vegetable.'],
    ],
  },
  medium: {
    name: 'Medium',
    way: 'A diner, a beach, a haunted house and more. They are on the same sign.',
    openAir: [[-750, -1600, 1490, 2000]],
    styles: [
      ['LI10LH3CT71MLR', 'The jukebox still works, if you hum.'],
      ['LI10MC4CT712I1', 'Round chairs and round lamps.'],
      ['LI10NU4CT71617', 'Insert coin to continue.', 'Medium Arcade Cottage'],
      ['LI10OJ5CT71TGA', 'There is sand in the kitchen, on purpose.'],
      ['LI10P29CT71GV6', 'Nobody lives in it. Nobody at all.'],
    ],
  },
  large: {
    name: 'Large',
    way: 'The big ones, from an art gallery to a garden. They are on the same sign.',
    openAir: [[-750, -1600, 1999, 2000]],
    styles: [
      ['LI11ATJDT71DR9', 'A gallery in front, and a painter at the back.'],
      ['LI11BIKDT71LGG', 'Green in the front, and red in the back.'],
      ['LI11C5LDT71NA1', 'It could not possibly be more pink.'],
      ['LI11DPLDT71MD4', 'Mind the ghosts.', 'Large Arcade Cottage'],
      ['LI11E9ODT71B11', 'All of the garden, and none of the mud.'],
    ],
  },
});

const all = Object.entries(SIZES).flatMap(([size, s]) => {
  let n = 0;
  return s.styles.map(([id, here, labLabel], i) => ({
    tsid: `G${id}`,
    source: `L${id}`,
    label: labLabel || `${s.name} Cottage Model Home ${(n += 1)}`,
    layout: `cottage-${size}`,
    style: `${size}-${i + 1}`,
    openAir: s.openAir,
    words: { way: s.way, here: `You are here. ${here}` },
    ...(labLabel
      ? { lab: true, hubId: '67', hubName: '', way: LAB, arrive: LAB_ARRIVE }
      : { hubId: '58', hubName: 'Groddle Meadow', way: GRANGE, row: `${s.name} Cottage Model Homes` }),
  }));
});

/** The thirteen anybody may visit. `row` is the name of the row a cottage stands in: its sign's and its Map line's. */
export const COTTAGES = Object.freeze(all.filter((h) => !h.lab));
/** The two for the Testers' Lab only. */
export const LAB_COTTAGES = Object.freeze(all.filter((h) => h.lab));
/** Their house decos, which the map maker's art picker leaves out (js/builder/deco-search.js). */
export const LAB_ART = Object.freeze(['house_medium_04', 'house_large_05']);
