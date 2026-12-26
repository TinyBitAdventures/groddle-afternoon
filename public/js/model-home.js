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
 *   row            only where several homes stand in a row (js/cottages.js): the row's name. The post has one arm for the row,
 *                  to its first home; each front door leads on to the next, the last one's back out; each yard has a sign to
 *                  the rest; and the row is one line of the Map card
 *   style          the shell's style, in a row (tools/model-home/cottage-styles.json)
 *   lab            for the Testers' Lab only: such a home is in LAB_HOMES, never in MODEL_HOMES
 */
import { COTTAGES, LAB_COTTAGES } from './cottages.js?v=26835ce9';

const home = (row) => Object.freeze({ ...row, way: Object.freeze(row.way), words: Object.freeze(row.words), openAir: Object.freeze(row.openAir) });
const TORPAN = { tsid: 'GCR241CP4Q129I1', label: 'Torpan Cleft', post: 'signpost_1' };
const PITIKA = { tsid: 'GHVE9CULH652BV2', label: 'Pitika Parse', post: 'signpost_2' };
const VAAKA = { tsid: 'GHVFUCU92TA26BJ', label: 'Vaaka Kala', post: 'signpost_4' };

export const MODEL_HOMES = Object.freeze([
  home({
    tsid: 'GHV38BSD7G32CMQ',
    source: 'LHV38BSD7G32CMQ',
    label: 'Large Alakol Model Home',
    hubId: '76',
    hubName: 'Alakol',
    layout: 'large-alakol',
    way: TORPAN,
    words: {
      way: 'A glass house over the sea, open to everyone. Follow the sign on Torpan Cleft.',
      here: 'You are here. Nobody lives in it, so walk right through.',
    },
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
    way: VAAKA,
    words: {
      way: 'A warm room under the rocks, with a ladder up to the snow. It is on the same sign.',
      here: 'You are here. Climb the ladder to see the mountains.',
    },
    openAir: [[-750, -1600, 2450, 545]], // the yard and the terrace: everything under them is indoors
  }),
  ...COTTAGES.map(home), // the Groddle Meadow cottages (js/cottages.js)
]);

/**
 * The homes only the Testers' Lab leads to (Austin, 2026-12-25). Kept out of MODEL_HOMES so that nothing made from it can
 * name one; everything that lists streets asks isLabHome too (js/map-graph.js unlistedStreetWhy).
 */
export const LAB_HOMES = Object.freeze(LAB_COTTAGES.map(home));

const BY_TSID = new Map([...MODEL_HOMES, ...LAB_HOMES].map((h) => [h.tsid, h]));
const g = (tsid) => String(tsid || '').replace(/^L/, 'G');
export const isLabHome = (tsid) => Boolean(BY_TSID.get(g(tsid))?.lab);

/** The homes a home stands in a row with, itself included, in the order you walk them. */
export const homeRow = (home) => (home.row ? MODEL_HOMES.filter((h) => h.row === home.row) : [home]);
/** The one the row's arm on the post leads to. */
export const leadsRow = (home) => homeRow(home)[0] === home;
/** The next home its front door leads on to, or null: back out to its `way`. */
export const nextHome = (home) => homeRow(home)[homeRow(home).indexOf(home) + 1] || null;

/** The home's row for a street id (either letter), or null. */
export const modelHome = (tsid) => BY_TSID.get(g(tsid)) || null;
export const isModelHome = (tsid) => BY_TSID.has(g(tsid));

/** Exactly nothing spawns: outdoors (so day, night and weather reach it), with no plots, trees or animals. */
export function modelHomeEcology(tsid) {
  const h = modelHome(tsid);
  return h && { label: h.label, sourceTsid: h.source, counts: {}, exact: true, companions: false, quoins: 0, reconstructed: true };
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
 * One home is the card's title and has no `name`; several each have theirs, and a row of them has one line, for its first.
 * `go` is false while you stand in it.
 */
export function modelHomeCard({ hubId, streetTsid } = {}) {
  const here = MODEL_HOMES.filter((h) => h.hubId === String(hubId ?? '') && leadsRow(h));
  if (!here.length) return null;
  const one = here.length === 1;
  return {
    title: one ? here[0].label : MODEL_HOME_TEXT.several,
    homes: here.map((h) => {
      const inside = homeRow(h).find((r) => r.tsid === g(streetTsid));
      return { tsid: h.tsid, name: one ? '' : h.row || h.label, text: inside ? inside.words.here : h.words.way, go: !inside };
    }),
  };
}
