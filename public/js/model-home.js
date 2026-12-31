/**
 * The model homes (I441): the public show houses of the old home streets, rebuilt as places anybody may walk through.
 * One row of MODEL_HOMES per home, and nothing else in the game names one. Pure data and rules (no Pixi, no DOM).
 * tools/model-home/build.mjs writes each street from its layout (tools/model-home/layouts/<layout>.json); how to add a
 * home is in tools/model-home/readme.md. features/model-home-feature.js keeps them empty and puts their card on the Map.
 *
 * What Glitch had
 * - GSJS names two, in Alakol's list of streets (inc_data_maps_prod.js 16577-16578: LHV38BSD7G32CMQ "Large Alakol Model
 *   Home ", LHV3O6D3AG32NTH "Medium  Alakol Model Home"), and lets a player's location there show although no map draws
 *   them (locations/location.js is_hidden 2840, "Model homes"). Neither location file is in the public dump.
 * - Navran Dissent's file (LCR8F1FLBI12F2H.xml, geometry `sources`) lists the Large one, so it led to Navran Dissent. By
 *   the time that file was kept no arm on Navran named it.
 * - Ours: the way in is an arm on Torpan Cleft's east signpost, not Navran's. Navran Dissent, like nearly all of Alakol,
 *   is a street project's road, shut until players build it, and these are places for everyone: Torpan Cleft has the
 *   subway, so its road is open in every world (js/open-roads.js).
 *
 * Nobody owns one: nothing is bought, decorated, planted, harvested or picked up there (Glitch kept plots, trees and
 * animals in the Alakol ones; Austin's default for I441 is none). Their furniture is drawn with the street, as its trees
 * and walls are; the seats among it are sat on (js/deco-seats.js mapSeat).
 *
 * A row:
 *   tsid, source   the street's id here and Glitch's own (the same with an L); an id of ours says so in its layout's `why`
 *   label          what the sign, the Map card and the street name say
 *   hubId, hubName the region, whose Map shows the card
 *   layout         tools/model-home/layouts/<layout>.json
 *   way            the street its sign stands on: { tsid, label, post }. A road open to everyone, a post with an arm free
 *   words          the Map card's: `way` (how to get there) and `here` (while you stand in it)
 *   openAir        where Glitchmas snow falls, [x1, y1, x2, y2] in the picture's px (0, 0 the top left): never under a roof
 *   night          a home with lamps on: { rooms, bulbs? } in the picture's px. rooms: outlines [x, y, x, y, ..] the lamps'
 *                  light keeps inside at night (js/home-night.js), each ending where the room does, at a wall, a pillar or the
 *                  floor's drawn edge; bulbs: [x, y] of each lit bulb painted into the room's art
 *   row            only where several homes stand in a row (js/cottages.js): the row's name. The post has one arm for the row,
 *                  to its first home; each front door leads on to the next, the last one's back out; each yard has a sign to
 *                  the rest; and the row is one line of the Map card
 *   style          the shell's style, in a row (tools/model-home/cottage-styles.json)
 *   opens          what changes in the row on the day its region's homes go on sale (js/quarter.js QUARTER_ENDS_OPEN): its
 *                  `row`, its `way` and `words`, and `onward`, the street the last front door leads on to
 *   house          which winter house a snow home is, for its rooms' art (js/snow-homes.js withSnowLook)
 *   street         the street of model houses it stands on (js/snow-homes.js SNOW_MODEL_STREET): a house's door there leads in, its
 *                  own leads back out in front of it, no post has an arm for it, and the street is one line of the Map card
 *   lab            for the Testers' Lab only: such a home is in LAB_HOMES, never in MODEL_HOMES
 */
import { COTTAGES, LAB_COTTAGES } from './cottages.js?v=26835ce9';
import { QUARTER_ENDS_OPEN, QUARTER_PARENT_SIGN_ID } from './quarter.js?v=bad597fd';
import { SNOW_MODELS, SNOW_MODEL_STREET, SNOW_SHOW_HOMES } from './snow-homes.js?v=90c10ccc';

const home = (row) => Object.freeze({ ...row, way: Object.freeze(row.way), words: Object.freeze(row.words), openAir: Object.freeze(row.openAir), ...(row.night ? { night: Object.freeze(row.night) } : {}) });
const TORPAN = { tsid: 'GCR241CP4Q129I1', label: 'Torpan Cleft', post: 'signpost_1' };
/**
 * The two Alakol homes once homes like them are for sale (own-a-model-home): Model Houses, a row, off the Alakol Estates
 * sign on Torpan Cleft in place of an arm each; the last front door leads on to the street of large homes for sale.
 */
const FOR_SALE_ROW = {
  row: 'Model Houses',
  way: Object.freeze({ ...TORPAN, post: QUARTER_PARENT_SIGN_ID }),
  onward: Object.freeze({ tsid: 'GQRAM1100BLOCK1', label: 'Alakol Estates, 1100 block' }),
};
const PITIKA = { tsid: 'GHVE9CULH652BV2', label: 'Pitika Parse', post: 'signpost_2' };
const VAAKA = { tsid: 'GHVFUCU92TA26BJ', label: 'Vaaka Kala', post: 'signpost_4' };

/** The outlines of the rooms (`night`), off the drawn homes. The Large Alakol's and the Large Kajuu's house, the same to the px: the living room, then the top one, each from its back pillar and its dark floor's edge. */
const GLASS_HOUSE = {
  rooms: [
    [2461, 558, 4700, 558, 4700, 976, 2118, 976, 2400, 788, 2461, 788],
    [3350, 102, 4700, 102, 4700, 470, 3072, 470, 3300, 320, 3350, 320],
  ],
};
/** The room under Groddle Heights' garden and the Medium Aranna's yard, one piece of art with its bulb. */
const LADDER_ROOM = {
  rooms: [[305, 1050, 325, 1010, 355, 890, 365, 780, 415, 720, 435, 690, 490, 665, 680, 658, 810, 630, 890, 625, 1000, 602, 1130, 602, 1200, 618, 1400, 617, 1450, 625, 1700, 655, 1900, 655, 1900, 1160, 1700, 1155, 1050, 1165, 500, 1170, 400, 1150, 340, 1100]],
  bulbs: [[1100, 683]],
};
/** The cave of the Large Aranna; the Small Andra's is the same, 800 px to the left. */
const CAVE = [1987, 607, 2008, 550, 2031, 495, 2015, 450, 2065, 415, 2075, 390, 2125, 378, 2200, 390, 2250, 375, 2300, 330, 2350, 317, 2600, 322, 2700, 354, 2850, 330, 3000, 350, 3120, 375, 3400, 375, 3400, 836, 2860, 840, 2800, 882, 2400, 884, 2300, 870, 2150, 850, 2185, 770, 2140, 660, 2080, 640];
const caveFrom = (dx) => ({ rooms: [CAVE.map((v, i) => (i % 2 ? v : v + dx))] });

const HOMES = [
  home({
    tsid: 'GHV38BSD7G32CMQ',
    source: 'LHV38BSD7G32CMQ',
    label: 'Large Alakol Model Home',
    hubId: '76',
    hubName: 'Alakol',
    layout: 'large-alakol',
    night: GLASS_HOUSE,
    way: TORPAN,
    words: {
      way: 'A glass house over the sea, open to everyone. Follow the sign on Torpan Cleft.',
      here: 'You are here. Nobody lives in it, so walk right through.',
    },
    opens: { ...FOR_SALE_ROW, words: Object.freeze({ way: 'Two glass houses, open to everyone, and homes like them for sale. Follow the Alakol Estates sign on Torpan Cleft.', here: 'You are here. Homes just like it are for sale on the 1100 block.' }) },
    openAir: [
      [-750, -1600, 1865, 2000], // left of the house
      [1865, -1600, 3077, 495], // the roof garden, up to the top room
      [1865, 1043, 5250, 2000], // the yard and the front doors, under the main floor
    ],
  }),
  home({
    tsid: 'GHV3O6D3AG32NTH',
    source: 'LHV3O6D3AG32NTH',
    label: 'Medium Alakol Model Home',
    hubId: '76',
    hubName: 'Alakol',
    layout: 'medium-alakol',
    way: TORPAN,
    words: {
      way: 'One big room and a balcony over the trees. It is on the same sign.',
      here: 'You are here. Have a seat, nobody lives in it.',
    },
    opens: { ...FOR_SALE_ROW, words: Object.freeze({ way: 'One big room and a balcony over the trees. It is on the same sign.', here: 'You are here. Homes just like it are for sale on the 2100 block.' }) },
    openAir: [
      [-750, -1600, 1896, 2000], // left of the house, and the balcony's open end
      [1896, 596, 4750, 2000], // the yard, under the main floor
    ],
  }),
  // Kajuu, Groddle Heights, Andra and Aranna: Glitch's home templates (inc_data_maps_prod.js), each under the G of its own id.
  home({
    tsid: 'GIFCH1JF8K42GUU',
    source: 'LIFCH1JF8K42GUU',
    label: 'Large Kajuu Model Home',
    hubId: '85',
    hubName: 'Kajuu',
    layout: 'large-kajuu',
    night: GLASS_HOUSE,
    way: PITIKA,
    words: {
      way: 'Three floors of glass over the savanna, open to everyone. Follow the sign on Pitika Parse.',
      here: 'You are here. Go on up, nobody lives in it.',
    },
    openAir: [
      [-750, -1600, 1865, 2000], // left of the house
      [1865, -1600, 3077, 495], // the roof garden, up to the top room
      [1865, 1043, 5250, 2000], // the yard, under the main floor
    ],
  }),
  home({
    tsid: 'GIF1737DK0526F5',
    source: 'LIF1737DK0526F5',
    label: 'Medium Kajuu Model Home',
    hubId: '85',
    hubName: 'Kajuu',
    layout: 'medium-kajuu',
    way: PITIKA,
    words: {
      way: 'One big room and a balcony to watch the acacias from. It is on the same sign.',
      here: 'You are here. Have a seat, nobody lives in it.',
    },
    openAir: [
      [-750, -1600, 1896, 2000], // left of the house, and the balcony's open end
      [1896, 596, 4750, 2000], // the yard, under the main floor
    ],
  }),
  home({
    tsid: 'GCR16D52TSL1BSH',
    source: 'LCR16D52TSL1BSH',
    label: 'Groddle Heights Model Home',
    hubId: '64',
    hubName: 'Groddle Heights',
    layout: 'groddle-heights',
    night: LADDER_ROOM,
    way: { tsid: 'GCR103T98QJ1SC9', label: 'Tallish Crest', post: 'signpost_2' },
    words: {
      way: 'A snug room under a hill, with a garden up the ladder. Follow the sign on Tallish Crest.',
      here: 'You are here. Climb the ladder to see the garden.',
    },
    openAir: [[-750, -1600, 2450, 545]], // the garden: everything under its turf is indoors
  }),
  home({
    tsid: 'GHVCIQTACS62VLN',
    source: 'LHVCIQTACS62VLN',
    label: 'Small Andra Model Home',
    hubId: '89',
    hubName: 'Andra',
    layout: 'small-andra',
    night: caveFrom(-800),
    way: { tsid: 'GA51CGIGKK62NV8', label: 'Kongu Hop', post: 'signpost_2' },
    words: {
      way: 'A cave with a view of the mesas, open to everyone. Follow the sign on Kongu Hop.',
      here: 'You are here. Nobody lives in it, so make yourself at home.',
    },
    openAir: [[-750, -1600, 1150, 2000]], // the garden, up to the mouth of the cave
  }),
  home({
    tsid: 'GA5BHS0TKEB2L5R',
    source: 'LA5BHS0TKEB2L5R',
    label: 'Large Aranna Model Home',
    hubId: '101',
    hubName: 'Aranna',
    layout: 'large-aranna',
    night: caveFrom(0),
    way: VAAKA,
    words: {
      way: 'A cave with a garden and a pen, up in the snow. Follow the sign on Vaaka Kala.',
      here: 'You are here. Come in out of the snow.',
    },
    openAir: [[-750, -1600, 1950, 2000]], // the pen and the garden, up to the mouth of the cave
  }),
  home({
    tsid: 'GA5D0U360NB2LJB',
    source: 'LA5D0U360NB2LJB',
    label: 'Medium Aranna Model Home',
    hubId: '101',
    hubName: 'Aranna',
    layout: 'medium-aranna',
    night: LADDER_ROOM,
    way: VAAKA,
    words: {
      way: 'A warm room under the rocks, with a ladder up to the snow. It is on the same sign.',
      here: 'You are here. Climb the ladder to see the mountains.',
    },
    openAir: [[-750, -1600, 2450, 545]], // the yard and the terrace: everything under them is indoors
  }),
  ...COTTAGES.map(home), // the Groddle Meadow cottages (js/cottages.js)
  ...SNOW_SHOW_HOMES.map(home), // the winter ones in Nottis (js/snow-homes.js)
];
const rowsAs = (open) => Object.freeze(HOMES.map(({ opens, ...h }) => Object.freeze(open && opens ? { ...h, ...opens } : h)));
const ROWS = Object.freeze({ now: rowsAs(false), open: rowsAs(true) });
/** The rows as they are today, or (`open`) as they will be once the homes for sale are open. */
export const modelHomeRows = (open = QUARTER_ENDS_OPEN) => (open ? ROWS.open : ROWS.now);
export const MODEL_HOMES = modelHomeRows();

/**
 * The homes only the Testers' Lab leads to (Austin, 2026-12-25). Kept out of MODEL_HOMES so that nothing made from it can
 * name one; everything that lists streets asks isLabHome too (js/map-graph.js unlistedStreetWhy).
 */
export const ARCADE_COTTAGES = Object.freeze(LAB_COTTAGES.map(home));
export const SNOW_MODEL_HOMES = Object.freeze(SNOW_MODELS.map(home));
export const LAB_HOMES = Object.freeze([...ARCADE_COTTAGES, ...SNOW_MODEL_HOMES]);
/**
 * A street of the Lab's own, under the same rule as its homes: Snowfall Quarter under construction (js/winter-block.js),
 * nothing on it for sale. Each front door leads into the furnished home like it, and its signpost back to the Lab.
 */
export const LAB_STREET = Object.freeze({ tsid: 'GM5NOWSTREET001', label: 'Snowfall Quarter', arrive: Object.freeze({ x: 410, y: 1090 }) });

/** The street of model houses in the snow, open to everyone: as empty as they are, and no Completist counts it either. */
export const MODEL_STREET = SNOW_MODEL_STREET;

const BY_TSID = new Map([...MODEL_HOMES, ...LAB_HOMES].map((h) => [h.tsid, h]));
const g = (tsid) => String(tsid || '').replace(/^L/, 'G');
export const isLabStreet = (tsid) => g(tsid) === LAB_STREET.tsid;
export const isModelStreet = (tsid) => g(tsid) === MODEL_STREET.tsid;
/** The street whose sign leads to a model home or to the street of them, or ''. */
export const modelWay = (tsid) => (isModelStreet(tsid) ? MODEL_STREET : BY_TSID.get(g(tsid)))?.way.tsid || '';
/** One of the Lab's places: a home of LAB_HOMES or its street. */
export const isLabHome = (tsid) => Boolean(BY_TSID.get(g(tsid))?.lab) || isLabStreet(tsid);
/** What such a place is called and where the Teleporter sets you down in it. */
export const labPlace = (tsid) => (isLabStreet(tsid) ? LAB_STREET : isLabHome(tsid) ? BY_TSID.get(g(tsid)) : null);

/** The homes a home stands in a row with, itself included, in the order you walk them (`all`: the rows it is one of). */
export const homeRow = (home, all = MODEL_HOMES) => (home.row ? all.filter((h) => h.row === home.row) : [home]);
/** The one the row's arm on the post leads to. */
export const leadsRow = (home, all = MODEL_HOMES) => homeRow(home, all)[0] === home;
/** The next home its front door leads on to, or null: on to its `onward`, or back out to its `way`. */
export const nextHome = (home, all = MODEL_HOMES) => homeRow(home, all)[homeRow(home, all).indexOf(home) + 1] || null;

/** The home's row for a street id (either letter), or null. */
export const modelHome = (tsid) => BY_TSID.get(g(tsid)) || null;
export const isModelHome = (tsid) => BY_TSID.has(g(tsid));

/** Exactly nothing spawns: outdoors (so day, night and weather reach it), with no plots, trees or animals. */
export function modelHomeEcology(tsid) {
  const h = modelHome(tsid) || (isModelStreet(tsid) ? MODEL_STREET : null) || (isLabStreet(tsid) ? { label: LAB_STREET.label, source: `L${LAB_STREET.tsid.slice(1)}` } : null);
  return h && { label: h.label, sourceTsid: h.source, counts: {}, exact: true, companions: false, quoins: 0, reconstructed: true };
}

/**
 * PURE: a home's rooms at night as js/home-night.js homeNightScope takes a street's own ({ hallway, area, bounds, polys, airy },
 * in the street's px), or null for one with no lamp to light it. They stand open to their yard, so they keep the world's
 * night (airy) and their lamps lighten it: a home's own blue dark ended in a hard edge across the floor and a pillar.
 */
export function modelHomeNight(street) {
  const rooms = modelHome(street?.tsid)?.night?.rooms;
  if (!rooms || !street.bounds) return null;
  const { l, r, t, b } = street.bounds;
  const side = (i, pick) => pick(...rooms.flatMap((p) => p.filter((_, k) => k % 2 === i)));
  return {
    hallway: true,
    area: { l: side(0, Math.min), t: side(1, Math.min), r: side(0, Math.max), b: side(1, Math.max) },
    bounds: { l: 0, r: r - l, t: 0, b: b - t },
    polys: rooms,
    airy: true,
  };
}

/** Where Glitchmas snow falls in one (features/seasons-feature.js): { rects: [[x, y, w, h]] } in the street's px, or null. */
export function modelHomeSnow(street) {
  const h = modelHome(street?.tsid);
  return h && { rects: h.openAir.map(([x1, y1, x2, y2]) => [x1, y1, x2 - x1, y2 - y1]) };
}

/** The Map card's own words (ours: Glitch's map never named the places, or put homes in a row). */
export const MODEL_HOME_TEXT = Object.freeze({ several: 'Model Homes', go: 'Show the way' });

/**
 * PURE: the Map card for the region on show, or null where it has no model home: { title, homes: [{ tsid, name, text, go }] }.
 * One home is the card's title and has no `name`; several each have theirs, a row of them has one line, for its first, and
 * a street of them one line, for the street.
 * `go` is false while you stand in it.
 */
export function modelHomeCard({ hubId, streetTsid } = {}) {
  const hub = String(hubId ?? '');
  const at = g(streetTsid);
  if (hub === MODEL_STREET.hubId) {
    const inside = isModelStreet(at) ? MODEL_STREET : MODEL_HOMES.find((h) => h.street && h.tsid === at);
    return { title: MODEL_HOME_TEXT.several, homes: [{ tsid: MODEL_STREET.tsid, name: MODEL_STREET.name, text: (inside || MODEL_STREET).words[inside ? 'here' : 'way'], go: !inside }] };
  }
  const here = MODEL_HOMES.filter((h) => h.hubId === hub && leadsRow(h));
  if (!here.length) return null;
  const one = here.length === 1;
  return {
    title: one ? here[0].label : MODEL_HOME_TEXT.several,
    homes: here.map((h) => {
      const inside = homeRow(h).find((r) => r.tsid === at);
      return { tsid: h.tsid, name: one ? '' : h.row || h.label, text: inside ? inside.words.here : h.words.way, go: !inside };
    }),
  };
}
