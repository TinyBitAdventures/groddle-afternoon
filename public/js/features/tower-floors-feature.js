/**
 * The abandoned towers' upper floors (register row G144; street data in
 * js/tower-floors.js, written by tools/build-tower-floors.mjs).
 *
 * - Ecology: no floor has location XML, so build-street-ecology.mjs has no
 *   row; each is an empty room indoors, like its lobby.
 * - The lift's plate shows the floor's number, as the panorama of Hauki Seeks
 *   Manor, floor 3 shows a 3 (the plate is signpost_asset_elevator's own,
 *   drawn blank in the art; the original wrote the floor on it).
 * - Live apartment hallways (Gregarious Towers, Sabudana Drama Towers): five
 *   hanging ceiling bulbs (default ON) with a physical UP/DOWN wall switch
 *   beside the elevator and indoor night lighting via home-night.js.
 * - QA data while on one: abandonedFloor (`<tower>:<floor>`, '' elsewhere),
 *   abandonedFloorLayout ('panorama' or 'default'), and hallLights ('on'|'off'|'').
 *
 * QA: ?autostart=1&questoffer=off&streetdemo=GHF9DOUO7K03OUA&streetx=1686&streety=535
 *   (Hauki Seeks Manor, floor 3, at the lift); a lobby's lift arms lead to each floor.
 */

import { TOWER_FLOOR_BOUNDS, TOWER_LIFT, TOWER_LIFT_PLATE, towerFloorEcology, towerFloorFor, towerFloorLayout, towerForLobby } from '../tower-floors.js?v=8126f02d';
import { QUARTERS } from '../quarter.js?v=16fc30c2';
import { SOUND_FILES } from '../sound-keys.js?v=c5e48df6';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { aptPieceUrl } from '../apartment-style.js?v=6ccc40d5';
import { markHomeLight } from '../home-night.js?v=eca63afa';
import { isLoaded, onLoaded, textureFromUrl } from '../textures.js?v=68c7cf1a';

export const TOWER_FLOORS_FEATURE_ID = 'tower-floors';

const HALLWAY_W = TOWER_FLOOR_BOUNDS.r - TOWER_FLOOR_BOUNDS.l;
const HALLWAY_H = TOWER_FLOOR_BOUNDS.b - TOWER_FLOOR_BOUNDS.t;

/** Warm bare ceiling bulb emitter shared by all five hallway bulbs. */
export const HALLWAY_BULB_LIGHT = Object.freeze({
  kind: 'lamp',
  frame: 'art',
  fx: 0.5,
  fy: 0.5,
  color: 0xffe098,
  radius: 420,
  strength: 0.92,
  halo: 0.48,
  flicker: false,
  turns: false,
  drop: 0.35,
});

/** Screen-space positions of the 5 hanging ceiling bulbs and the wall light switch by the elevator. */
export const HALLWAY_LIGHTS = Object.freeze({
  bulbXs: Object.freeze([413, 1021, 1555, 2082, 2697]),
  cordTopY: 88,
  cordW: 20,
  cordH: 104,
  bulbY: 180,
  switchX: 1880,
  switchY: 382,
  switchW: 28,
  switchH: 56,
  wireTopY: 116,
  nightInside: Object.freeze({
    hallway: true,
    area: Object.freeze({ l: 0, t: 36, r: HALLWAY_W, b: 628 }),
    bounds: Object.freeze({ l: 0, r: HALLWAY_W, t: 0, b: HALLWAY_H }),
  }),
});

export const HALLWAY_LIGHT_TEXT = Object.freeze({
  label: 'Light Switch',
  offVerb: 'Turn off',
  onVerb: 'Turn on',
  offTip: 'Switch the hallway lights off',
  onTip: 'Switch the hallway lights on',
});

let plate = null;
let hallLightGroup = null;
let hallBulbs = [];
let hallSwitchBox = null;
let hallSwitchTarget = null;
let hallSwitchOnSpr = null;
let hallSwitchOffSpr = null;
let hallLightsOn = true;

function clearPlate(engine) {
  if (plate && !plate.destroyed) {
    plate.parent?.removeChild(plate);
    plate.destroy();
  }
  plate = null;
  engine?.setData?.('abandonedFloor', '');
  engine?.setData?.('abandonedFloorLayout', '');
}

function clearHallLights(engine) {
  for (const b of hallBulbs) {
    if (b?.box) b.box.homeLight = null;
  }
  hallBulbs = [];
  if (hallSwitchTarget) {
    engine?.unregister?.(hallSwitchTarget);
    hallSwitchTarget = null;
  }
  if (hallSwitchBox && !hallSwitchBox.destroyed) {
    hallSwitchBox.parent?.removeChild(hallSwitchBox);
    hallSwitchBox.destroy({ children: true });
  }
  hallSwitchBox = null;
  if (hallLightGroup && !hallLightGroup.destroyed) {
    hallLightGroup.parent?.removeChild(hallLightGroup);
    hallLightGroup.destroy({ children: true });
  }
  hallLightGroup = null;
  hallSwitchOnSpr = null;
  hallSwitchOffSpr = null;
  hallLightsOn = true;
  engine?.setData?.('hallLights', '');
}

function syncHallLights(engine, on) {
  const PIXI = engine?.PIXI;
  const lit = on !== false;
  hallLightsOn = lit;
  for (const b of hallBulbs) {
    if (!b?.box || b.box.destroyed) continue;
    b.halo.visible = lit;
    b.offGlass.visible = !lit;
    b.box.homeLight = null;
    if (lit && PIXI) markHomeLight(PIXI, b.box, b.halo, 'apartment_hall_bulb', '', { level: 1, light: HALLWAY_BULB_LIGHT });
  }
  if (hallSwitchOnSpr && !hallSwitchOnSpr.destroyed) hallSwitchOnSpr.visible = lit;
  if (hallSwitchOffSpr && !hallSwitchOffSpr.destroyed) hallSwitchOffSpr.visible = !lit;
  if (hallSwitchTarget) {
    hallSwitchTarget.subtitle = lit ? HALLWAY_LIGHT_TEXT.offTip : HALLWAY_LIGHT_TEXT.onTip;
  }
  engine?.setData?.('hallLights', lit ? 'on' : 'off');
}

function mountHallLights(engine, floor) {
  const PIXI = engine?.PIXI;
  const layer = engine?.entityLayer;
  if (!PIXI || !layer) return;
  const L = HALLWAY_LIGHTS;
  const group = new PIXI.Container();
  group.label = 'apartment-hall-lights';
  group.zIndex = -18;
  group.eventMode = 'none';
  const bulbTex = textureFromUrl('assets/decos/groddle/hanging_lightbulb.webp');

  const bulbs = [];
  for (const bx of L.bulbXs) {
    const cord = new PIXI.Sprite(bulbTex);
    cord.label = 'apartment-hall-cord';
    cord.anchor?.set?.(0.5, 0);
    cord.x = bx;
    cord.y = L.cordTopY;
    const fitCord = () => {
      if (cord.destroyed) return;
      cord.width = L.cordW;
      cord.height = L.cordH;
    };
    fitCord();
    if (bulbTex?.source && !isLoaded(bulbTex.source)) onLoaded(bulbTex.source, fitCord);
    group.addChild(cord);

    const box = new PIXI.Container();
    box.label = 'apartment-hall-bulb';
    box.eventMode = 'none';
    box.x = bx;
    box.y = L.bulbY;
    const halo = new PIXI.Graphics();
    halo.circle(0, 0, 26).fill({ color: 0xffe49a, alpha: 0.28 });
    halo.circle(0, 0, 12).fill({ color: 0xfff5cf, alpha: 0.65 });
    halo.circle(0, 0, 6).fill({ color: 0xffffff, alpha: 0.92 });
    const offGlass = new PIXI.Graphics();
    offGlass.ellipse(0, 0, 8, 11).fill({ color: 0x323648, alpha: 0.62 });
    box.addChild(halo, offGlass);
    group.addChild(box);
    bulbs.push({ box, halo, offGlass });
  }

  // Vertical electrical wire feeding the hallway light switch from the top timber beam.
  const wire = new PIXI.Graphics();
  wire.rect(L.switchX - 1, L.wireTopY, 2.5, L.switchY - L.switchH / 2 - L.wireTopY + 4).fill({ color: 0x4a4437, alpha: 0.92 });
  group.addChild(wire);
  layer.addChild(group);

  // Interactive wall switch beside the elevator (physical UP/DOWN art).
  const hires = (typeof globalThis.devicePixelRatio === 'number' && globalThis.devicePixelRatio > 1.5);
  const swBox = new PIXI.Container();
  swBox.label = 'apartment-hall-switch';
  swBox.x = L.switchX;
  swBox.y = L.switchY;
  swBox.zIndex = -17;
  const hit = new PIXI.Graphics();
  hit.rect(-L.switchW / 2 - 4, -L.switchH / 2 - 4, L.switchW + 8, L.switchH + 8).fill({ color: 0xffffff, alpha: 0.001 });
  const makePlate = (piece, label) => {
    const spr = new PIXI.Sprite(textureFromUrl(aptPieceUrl(piece, hires)));
    spr.label = label;
    spr.anchor?.set?.(0.5, 0.5);
    const fit = () => {
      if (spr.destroyed) return;
      spr.width = L.switchW;
      spr.height = L.switchH;
    };
    fit();
    if (spr.texture?.source && !isLoaded(spr.texture.source)) onLoaded(spr.texture.source, fit);
    return spr;
  };
  const onSpr = makePlate('apt_switch_on', 'apartment-hall-switch-on');
  const offSpr = makePlate('apt_switch_off', 'apartment-hall-switch-off');
  swBox.addChild(hit, onSpr, offSpr);
  layer.addChild(swBox);

  hallLightGroup = group;
  hallBulbs = bulbs;
  hallSwitchBox = swBox;
  hallSwitchOnSpr = onSpr;
  hallSwitchOffSpr = offSpr;
  hallSwitchTarget = engine.register?.({
    classId: 'apartment_hall_switch',
    featureId: TOWER_FLOORS_FEATURE_ID,
    label: HALLWAY_LIGHT_TEXT.label,
    subtitle: HALLWAY_LIGHT_TEXT.offTip,
    sprite: swBox,
    state: { floor: floor.tsid },
  }) || null;
  // Apartment hallway lights default ON when entering a floor.
  syncHallLights(engine, true);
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

/** True when `tsid` is a reopened live apartment hallway floor (not an abandoned ruin floor or lobby). */
export function isLiveApartmentHallway(tsid) {
  const floor = towerFloorFor(tsid);
  return Boolean(floor && QUARTERS.some((q) => q.style === 'apartment' && q.tower === floor.tower.id));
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

  homeNightInside(street) {
    return isLiveApartmentHallway(street?.tsid) ? HALLWAY_LIGHTS.nightInside : null;
  },

  verbsFor(target) {
    if (target?.classId !== 'apartment_hall_switch') return null;
    return [{
      id: 'hall_light_toggle',
      label: hallLightsOn ? HALLWAY_LIGHT_TEXT.offVerb : HALLWAY_LIGHT_TEXT.onVerb,
      tooltip: hallLightsOn ? HALLWAY_LIGHT_TEXT.offTip : HALLWAY_LIGHT_TEXT.onTip,
      enabled: true,
      reason: '',
      primary: true,
      durationMs: 0,
    }];
  },

  runVerb(target, verbId, engine) {
    if (target?.classId !== 'apartment_hall_switch' || verbId !== 'hall_light_toggle') return false;
    syncHallLights(engine, !hallLightsOn);
    engine.playSound?.('CLICK_SUCCESS', { volume: 0.4 });
    return true;
  },

  onStreetEnter(street, engine) {
    clearPlate(engine);
    clearHallLights(engine);
    const floor = towerFloorFor(street?.tsid);
    if (floor) {
      drawPlate(engine, floor, street);
      if (isLiveApartmentHallway(street?.tsid)) mountHallLights(engine, floor);
    }
  },

  onStreetClear(engine) {
    clearPlate(engine);
    clearHallLights(engine);
  },
};
