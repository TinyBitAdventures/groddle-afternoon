/**
 * The Back Alley (LIF177DTS6T1KFG): the one set for its one TSID. Both
 * quests that send you there copy the same template (quests/
 * card_carrying_qualification.js and quests/fuelmaking_refuel_robot.js
 * onStarted: instances_create_delayed 'back_alley' at 715, -73), and the same
 * Shady Bureaucrat propositions you when you walk into its
 * back_alley_entered box (locations/location.js 1314-1321); only
 * pc.back_alley_business picks his speech (npc_bureaucrat.js 877).
 * We're Off to See the Lizard's room (back-alley.js) and Legalize It's route
 * (game.js spawnLegalizeBackAlley) both draw it from here.
 *
 * THE PLACE (research/hunts/room-pieces-2026-12-29/work/alley/notes.md) is 1700 x 700, every piece Tiny Speck's own
 * where a player's whole-room picture has it (back-alley-room-art.js): the back of the Bureaucratic Hall at the left,
 * a filing cabinet on its side under it, the great fir, a clearing in a dark wood. The Bureaucrat stands where the
 * picture has him. A player's Snap (fuelmaking_refuel_robot, Jul 2012) shows the same view px for px, and with it the
 * line you walk on (your feet between 640 and 646, into the edge of the bushes) and where he starts to talk (you at 693,
 * a recording of Legalize It the same). GSJS gives where you arrive: 715 right of the middle, 73 up.
 * Ours, for no source shows it: the bare tree by the right edge is another of Tiny Speck's (its own piece is not in the
 * art they gave away), the ground's left end, where the wood closes, and the wood past the right end, which the view
 * shows beside the drawer.
 */

import * as kit from './kit.js?v=3009de7a';
import { measuredStreet } from '../measured-room.js?v=7f9b2b6e';
import { buildStreetView } from '../street-render.js?v=f76bbc4e';
import { BACK_ALLEY } from './back-alley-room-art.js?v=e2640fa3';

export const BACK_ALLEY_TSID = 'LIF177DTS6T1KFG';

const [W, H] = BACK_ALLEY.size;

/** World pixels (the picture's), y down: the floor, where you arrive, the Bureaucrat and the edge of the entered box. */
export const ALLEY = Object.freeze({ W, H, FLOOR: 640, spawnX: W / 2 + 715, bureaucratX: 436, triggerX: 695 });

/** The Shady Bureaucrat (npc_bureaucrat arms_01 ... torso_01), before the cabinet, a little further back than you walk. */
export const SHADY = Object.freeze({ x: ALLEY.bureaucratX, y: 587, scale: 1 });

export function alleyPlatforms(k = kit) {
  return [k.plat(0, ALLEY.FLOOR, ALLEY.W, ALLEY.FLOOR, 'invisible', { id: 'ba_floor' })];
}

/** In the back_alley_entered box: from the hall's wall to the end of the fallen log. */
export const inEnteredBox = (x) => x <= ALLEY.triggerX;

/**
 * The place as one scene root (worldW, worldH, parallax, and the trees and bushes before you in frontView). With the
 * engine, as both quests give it, it is drawn with the game's own street options.
 */
export function drawAlley(PIXI, engine = null) {
  // ownEnds: the pieces past the right end are the view's there, so the renderer makes nothing up.
  const street = { ...measuredStreet(BACK_ALLEY, { tsid: BACK_ALLEY_TSID, label: 'The Back Alley' }), ownEnds: true };
  if (engine?.buildStreetScene) return engine.buildStreetScene(street, {});
  return buildStreetView(street, PIXI, { groundBelow: true, streetView: true, signWords: false });
}
