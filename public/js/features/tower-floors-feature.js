/**
 * The abandoned towers' upper floors (register row G144; street data in
 * js/tower-floors.js, written by tools/build-tower-floors.mjs).
 *
 * - Ecology: no floor has location XML, so build-street-ecology.mjs has no
 *   row; each is an empty room indoors, like its lobby.
 * - The lift's plate shows the floor's number, as the panorama of Hauki Seeks
 *   Manor, floor 3 shows a 3 (the plate is signpost_asset_elevator's own,
 *   drawn blank in the art; the original wrote the floor on it).
 * - QA data while on one: abandonedFloor (`<tower>:<floor>`, '' elsewhere) and
 *   abandonedFloorLayout ('panorama' or 'default').
 *
 * QA: ?autostart=1&questoffer=off&streetdemo=GHF9DOUO7K03OUA&streetx=1686&streety=535
 *   (Hauki Seeks Manor, floor 3, at the lift); a lobby's lift arms lead to each floor.
 */

import { TOWER_FLOOR_BOUNDS, TOWER_LIFT, TOWER_LIFT_PLATE, towerFloorEcology, towerFloorFor, towerFloorLayout, towerForLobby } from '../tower-floors.js?v=b557c9ec';
import { QUARTERS } from '../quarter.js?v=dca1de4c';
import { SOUND_FILES } from '../sound-keys.js?v=8bbe5a04';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=6b49f88c';

export const TOWER_FLOORS_FEATURE_ID = 'tower-floors';

let plate = null;

function clearPlate(engine) {
  if (plate && !plate.destroyed) {
    plate.parent?.removeChild(plate);
    plate.destroy();
  }
  plate = null;
  engine?.setData?.('abandonedFloor', '');
  engine?.setData?.('abandonedFloorLayout', '');
}

function drawPlate(engine, floor, street) {
  const PIXI = engine.PIXI;
  const layer = engine.entityLayer;
  if (!PIXI || !layer) return;
  const t = new PIXI.Text({
    text: String(floor.n),
    style: {
      fontFamily: WORLD_FONT_FAMILY,
      // The size the lobby's L is drawn at (street-render.js buildSignDecoView, G1153).
      fontSize: 40,
      fontWeight: '900',
      fill: 0xe9cf86,
    },
  });
  t.resolution = 3;
  t.anchor.set(0.5, 0.5);
  t.x = TOWER_LIFT.x + TOWER_LIFT_PLATE.dx - TOWER_FLOOR_BOUNDS.l;
  t.y = floor.arrive.y - TOWER_LIFT.art - TOWER_LIFT_PLATE.dy - TOWER_FLOOR_BOUNDS.t;
  // On the wall art, behind the avatar and the signpost's arms.
  t.zIndex = -20;
  t.eventMode = 'none';
  t.label = 'tower-lift-plate';
  layer.addChild(t);
  plate = t;
  engine.setData('abandonedFloor', `${floor.tower.id}:${floor.n}`);
  engine.setData('abandonedFloorLayout', towerFloorLayout(floor)?.status || '');
}

/** The tower a lobby or floor is in (either tsid prefix), when it is reopened as apartments (js/quarter.js), else null. */
function apartmentTowerOf(tsid) {
  const tower = towerFloorFor(tsid)?.tower || towerForLobby(tsid);
  return tower && QUARTERS.some((q) => q.style === 'apartment' && q.tower === tower.id) ? tower : null;
}

/**
 * The lift's music: a move between the lobby and the floors of an apartment tower (or floor to
 * floor) plays ELEVATOR_MUSIC over the loading card, as Glitch's apartment quarters did
 * (groups/quarter.js getConnectionData 765, getExitConnectionData 777: loading_music only for style
 * 'apartment'); the abandoned towers' lifts play none. A file, or null.
 */
export function towerLoadingMusic(fromTsid, toTsid) {
  const tower = apartmentTowerOf(fromTsid);
  if (!tower || apartmentTowerOf(toTsid) !== tower || String(fromTsid).slice(1) === String(toTsid).slice(1)) return null;
  return SOUND_FILES.ELEVATOR_MUSIC || null;
}

export const towerFloorsFeature = {
  id: TOWER_FLOORS_FEATURE_ID,

  loadingMusic(fromTsid, toTsid) {
    return towerLoadingMusic(fromTsid, toTsid);
  },

  ecologyOverride(street) {
    return towerFloorEcology(street?.tsid);
  },

  onStreetEnter(street, engine) {
    clearPlate(engine);
    const floor = towerFloorFor(street?.tsid);
    if (floor) drawPlate(engine, floor, street);
  },

  onStreetClear(engine) {
    clearPlate(engine);
  },
};
