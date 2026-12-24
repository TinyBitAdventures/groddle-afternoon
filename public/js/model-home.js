/**
 * The Large Alakol Model Home (I441), rebuilt as a public place on Alakol: a glass house on a cliff
 * over the sea, with a yard and an empty animal pen below it. Pure data and rules (no Pixi, no DOM).
 * tools/model-home/build.mjs writes its street JSON from tools/model-home/layout.json; what features/
 * model-home-feature.js does with this is keep it empty and put a card on Alakol's Map.
 *
 * What Glitch had
 * - GSJS names it in Alakol's list of streets (inc_data_maps_prod.js 16577, LHV38BSD7G32CMQ "Large
 *   Alakol Model Home ") and lets a player's location there show although no map draws it (locations/
 *   location.js is_hidden 2840, "Model homes"). Its location file is not in the public dump.
 * - Navran Dissent's file (LCR8F1FLBI12F2H.xml, geometry `sources`) lists it, so it led to Navran
 *   Dissent. By the time that file was kept no arm on Navran named it.
 * - Ours: the way in is an arm on Torpan Cleft's east signpost, not Navran's. Navran Dissent, like
 *   nearly all of Alakol, is a street project's road, shut until players build it, and this is a place
 *   for everyone: Torpan Cleft has the subway, so its road is open in every world (js/open-roads.js).
 * - Eight whole-street Snaps, all 4500 x 1400 (reference only), show the place; every house piece in
 *   them is in tinyspeck/glitch-locations source/homes_alakol (CC0), and 21 players' Snaps show where
 *   feet stood on each floor. tools/model-home/layout.json says how each was measured.
 *
 * Nobody owns it: nothing is bought, decorated, planted or harvested there. The two garden beds are
 * scenery, with no plots (Glitch kept 28 plots, trees and animals there; Austin's default for I441).
 */

export const MODEL_HOME_TSID = 'GHV38BSD7G32CMQ';
export const MODEL_HOME_SOURCE_TSID = 'LHV38BSD7G32CMQ';
export const MODEL_HOME_LABEL = 'Large Alakol Model Home';
export const MODEL_HOME_HUB = Object.freeze({ hubId: '76', hubName: 'Alakol' });
/** The street its signpost arm stands on, and where its front doors let you out. */
export const WAY_TSID = 'GCR241CP4Q129I1';
export const WAY_LABEL = 'Torpan Cleft';

/** The card on Alakol's Map (ours: Glitch's map never named the place). */
export const MODEL_HOME_TEXT = Object.freeze({
  title: MODEL_HOME_LABEL,
  way: `A glass house over the sea, open to everyone. Follow the sign on ${WAY_LABEL}.`,
  here: 'You are here. Nobody lives in it, so walk right through.',
  go: 'Show the way',
});

const g = (tsid) => String(tsid || '').replace(/^L/, 'G');
export const isModelHome = (tsid) => g(tsid) === MODEL_HOME_TSID;

/** Exactly nothing spawns: outdoors (so day, night and weather reach it), with no plots, trees or animals. */
export function modelHomeEcology(tsid) {
  if (!isModelHome(tsid)) return null;
  return { label: MODEL_HOME_LABEL, sourceTsid: MODEL_HOME_SOURCE_TSID, counts: {}, exact: true, companions: false, quoins: 0, reconstructed: true };
}

/**
 * Where Glitchmas snow falls here (features/seasons-feature.js): the yard, the front of the house below the
 * balcony, and the open roof garden, never under a roof. Street px; world px are these less the street's l and t.
 */
const OPEN_AIR = Object.freeze([
  [-3000, -3000, -385, 600], // left of the house
  [-385, -3000, 827, -905], // the roof garden, up to the top room
  [-385, -357, 3000, 600], // the yard and the front doors, under the main floor
]);
export function modelHomeSnow(street) {
  if (!isModelHome(street?.tsid)) return null;
  return { rects: OPEN_AIR.map(([x1, y1, x2, y2]) => [x1 + 2250, y1 + 1400, x2 - x1, y2 - y1]) };
}

/** PURE: the Map card for the region on show, or null: { text, go } (`go` false while you stand in it). */
export function modelHomeCard({ hubId, streetTsid } = {}) {
  if (String(hubId ?? '') !== MODEL_HOME_HUB.hubId) return null;
  const here = isModelHome(streetTsid);
  return { title: MODEL_HOME_TEXT.title, text: here ? MODEL_HOME_TEXT.here : MODEL_HOME_TEXT.way, go: !here };
}
