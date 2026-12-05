/**
 * Up on the roof (#1008 / #1009; ours, inventions roof-hatch, roof-scene; the rules in js/roof-scene.js).
 * Austin 2026-12-05: "they go inside the house, go to the top floor of the house, and then above the top floor
 * they can go onto the roof, kind of like an attic hatch"; "the roof would be a separate scene, almost like a
 * zone that you transport to, sort of like the apartment. You would just see a lot of sky and the real top part
 * of the building that you can walk very tightly on ... kind of like an island point of view, but a good spot
 * to do stargazing, and then also a good place where you can jump off and then get teleported down to your
 * house."
 *
 *  - The hatch: on the top floor of your house when its style has a flat roof (an Alakol or small meadow
 *    house), or of your Tower with a flat top: Tiny Speck's interior ladder up through a ceiling hole
 *    (homes-feature afterEnter asks roofHatchHere). Go up to the roof.
 *  - The roof: its own small scene (engine.enterScene, tsid RH_HOME_ROOF), sky all round (the home street's
 *    sky and its clock: stars, the night's meteors, stargazing in features/rooftop-feature.js), the
 *    building's real top drawn from its art (turned as it stands), its roof lines to walk on, the far hills
 *    and treetops of the street far below, the whole of it framed in the view. A hatch in the roof (Glitch's
 *    door_asset_hole) is the way back down, to the top floor at the hatch.
 *  - Off the edge: the fall takes you down to your home street beside the house (or the Tower), still
 *    falling, and you land as off the apartment's balcony (balcony-jump-feature landedOff: a thump, a happy
 *    face, the first time "Wheee! That was one way down.").
 *  - Your own home only (a visitor's way up is owed: js/roof-scene.js mayUseRoofHatch). The roof is a scene
 *    (engine.inScene), so online nobody shares it: each player stands on their own roof alone.
 * QA: canvas data roofHatch (the hatch's world x on this floor, '' for none), roofScene (on | off),
 * roofLast (up | down | jumped | landed); window.groddleRoof { up(), down(), tower(floor), state() } on a local page.
 */
import { HOME_INTERIOR_TSID, HOME_STREET_TSID } from '../homes.js?v=d6a506a0';
import { ROOF_HATCH_ART, ROOF_SCENE, ROOF_TEXT, ROOF_TSID, fellOffRoof, mayUseRoofHatch, roofHatchX, roofLanding, roofOf, roofSceneLayout } from '../roof-scene.js?v=2f717696';
import { textureFromUrl, isLoaded, onLoaded } from '../textures.js?v=612c749b';
import { anchorBottomCentre } from '../sprite-feet.js?v=4ee12389';
import { streetLook } from '../home-styles.js?v=ec5d2f69';
import { exposeQA } from '../qa-gate.js?v=f4e2cd82';
import { drawLandscape, houseContainer } from './homes-feature.js?v=9dc51d72';
import { chassisContainer, towerApi } from './home-tower-feature.js?v=79f4f980';
import { clearRoofWatch, landedOff } from './balcony-jump-feature.js?v=9ed1796b';

export const ROOF_SCENE_FEATURE_ID = 'roof-scene';
const DECO_BASE = 'assets/decos/groddle/';
const HATCH_CLASS = 'roof_hatch';
const HATCH_DOWN_CLASS = 'roof_hatch_down';

/** The hatch on the floor you stand on: { kind, floor, x (room px), roof } or null. */
let here = null;
/** On the roof: { kind, floor, hatchX (room px), roof, layout } or null. */
let up = null;
/** Down from a jump off, still falling onto the home street. */
let falling = false;
let busy = false;
let last = '';
let qaExposed = false;

function decoSprite(PIXI, art) {
  const tex = textureFromUrl(`${DECO_BASE}${art.sprite}.png`);
  const spr = new PIXI.Sprite(tex);
  anchorBottomCentre(spr, 'deco');
  const fit = () => {
    if (spr.destroyed) return;
    spr.width = art.w;
    spr.height = art.h;
  };
  fit();
  if (!isLoaded(tex.source)) onLoaded(tex.source, fit);
  spr.roundPixels = true;
  return spr;
}

function setData(engine) {
  engine.setData?.('roofHatch', here ? String(Math.round(here.worldX)) : '');
  engine.setData?.('roofScene', up ? 'on' : 'off');
  engine.setData?.('roofLast', last);
}

/**
 * The hatch on this floor (homes-feature afterEnter: `info` { kind, house | tower, floor, floors,
 * construction, width, x0, groundY, doorsX }): Tiny Speck's interior ladder from the floor up through a
 * ceiling hole, a target to go up by.
 */
function drawHatch(engine, info) {
  here = null;
  const roof = roofOf(info);
  const x = roofHatchX({ ...info, roof });
  if (x == null || !mayUseRoofHatch({ inside: true, own: info.own === true })) {
    setData(engine);
    return false;
  }
  const { PIXI } = engine;
  const wx = (Number(info.x0) || 0) + x;
  const floorY = Number(info.groundY) || 620;
  const box = new PIXI.Container();
  box.label = 'roof-hatch';
  box.zIndex = 1;
  const A = ROOF_HATCH_ART;
  // The hole in the ceiling (the room's ceiling tiles run y 192 to 255): its dark back, then its frame.
  const back = decoSprite(PIXI, A.back);
  back.x = wx;
  back.y = floorY - 372;
  const hole = decoSprite(PIXI, A.hole);
  hole.x = wx;
  hole.y = floorY - 352;
  const ladder = decoSprite(PIXI, A.ladder);
  ladder.x = wx;
  ladder.y = floorY + 4;
  box.addChild(back, hole, ladder);
  engine.entityLayer.addChild(box);
  here = { kind: roof.kind, floor: info.floor, x, worldX: wx, roof };
  engine.register({
    classId: HATCH_CLASS,
    featureId: ROOF_SCENE_FEATURE_ID,
    label: ROOF_TEXT.hatch,
    subtitle: ROOF_TEXT.upTip,
    sprite: ladder,
    state: { floor: info.floor },
  });
  setData(engine);
  return true;
}

/** The roof scene's backdrop: the home street's sky and far landscape, and the building's top. */
function roofBackground(engine, roof, layout) {
  const { PIXI } = engine;
  const spots = engine.query?.('roofHomeSpots', engine) || {};
  const style = streetLook(spots.streetStyle);
  const root = new PIXI.Container();
  root.sortableChildren = true;
  // The street far below: drawn as the home street is, ROOF_SCENE.streetBelow under the roof, so only its
  // far hills and treetops reach up into the bottom of the view.
  const streetY = ROOF_SCENE.roofY + ROOF_SCENE.streetBelow;
  const land = drawLandscape(engine, root, style, style.seed || spots.streetStyle || 'roof', {
    width: layout.width,
    groundY: streetY,
    lift: streetY - 620,
    skipNear: () => true,
  });
  const building = roof.kind === 'tower'
    ? chassisContainer(PIXI, roof.style, roof.extra, roof.config, roof.facingRight)
    : houseContainer(PIXI, roof.house);
  building.x = layout.foot.x;
  building.y = layout.foot.y;
  building.zIndex = -10;
  root.addChild(building);
  root.worldH = layout.height;
  // At least 900 world px in view, the roof and its sky (as a home street fits its house: location-view.js fitViewH).
  root.fitViewH = 900;
  root.homePlace = 'street';
  root.skyGradient = land.skyGradient;
  root.setSkyLook = land.setSkyLook;
  root.skyLookNow = land.skyLookNow;
  root.meteorLayer = land.meteorLayer;
  root.updateParallax = (camX, camY, vpW, vpH, skyH = vpH) => land.update(camX, camY, vpW, skyH);
  return root;
}

/** Up the hatch: the roof scene, standing on the roof's hatch. */
async function goUp(engine) {
  if (!here || busy) return false;
  const layout = roofSceneLayout(here.roof);
  if (!layout) return false;
  busy = true;
  try {
    const from = here;
    engine.playSound?.('DOOR_OPEN', { volume: 0.5 });
    const background = roofBackground(engine, from.roof, layout);
    engine.enterScene({
      tsid: ROOF_TSID,
      label: from.kind === 'tower' ? ROOF_TEXT.towerLabel : ROOF_TEXT.label,
      hubName: 'Homes',
      width: layout.width,
      height: layout.height,
      groundY: layout.groundY,
      background,
      platforms: layout.lines.map((l) => ({ ...l })),
      walls: [],
      spawn: { ...layout.spawn },
      // Your home is the way back (a reload finds you in the house).
      returnTo: { tsid: HOME_INTERIOR_TSID },
    });
    here = null;
    up = { kind: from.kind, floor: from.floor, hatchX: from.x, roof: from.roof, layout };
    clearRoofWatch();
    drawRoofHatch(engine, layout);
    last = 'up';
    setData(engine);
    return true;
  } finally {
    busy = false;
  }
}

/** The hatch in the roof (Glitch's hole-in-the-ground door), the way back down. */
function drawRoofHatch(engine, layout) {
  const { PIXI } = engine;
  const spr = decoSprite(PIXI, ROOF_HATCH_ART.roof);
  spr.x = layout.hatch.x;
  spr.y = layout.hatch.y + 6;
  spr.zIndex = 2;
  engine.entityLayer.addChild(spr);
  engine.register({
    classId: HATCH_DOWN_CLASS,
    featureId: ROOF_SCENE_FEATURE_ID,
    label: ROOF_TEXT.hatch,
    subtitle: up?.kind === 'tower' ? ROOF_TEXT.downTower : ROOF_TEXT.downTip,
    sprite: spr,
    state: {},
  });
}

/** Down the hatch: the top floor, standing at the hatch. */
async function goDown(engine) {
  if (!up || busy) return false;
  busy = true;
  const from = up;
  try {
    let ok;
    if (from.kind === 'tower') {
      ok = await towerApi.goToFloor(engine, from.floor);
      const p = engine.player;
      if (ok && p) p.x = from.hatchX;
    } else {
      ok = await engine.query?.('roofBackDown', engine, { floor: from.floor, x: from.hatchX });
    }
    if (ok !== false) {
      up = null;
      last = 'down';
    }
    setData(engine);
    return ok !== false;
  } finally {
    busy = false;
  }
}

/** Over the edge: down to the home street beside the building, still falling, to land there. */
async function jumpOff(engine) {
  if (!up || busy) return false;
  busy = true;
  const from = up;
  const p = engine.player;
  const side = p && p.x < from.layout.width / 2 ? -1 : 1;
  try {
    last = 'jumped';
    setData(engine);
    engine.playSound?.('SIGNPOST_TRAVEL', { volume: 0.6 });
    const ok = await engine.enter(HOME_STREET_TSID, {});
    up = null;
    if (!ok) return false;
    const spots = engine.query?.('roofHomeSpots', engine) || {};
    const at = roofLanding(from.kind, { ...spots, side });
    const me = engine.player;
    if (me) Object.assign(me, { x: at.x, y: at.y, vx: 0, vy: 0, onGround: false });
    engine.snapCamera?.();
    clearRoofWatch();
    falling = true;
    setData(engine);
    return true;
  } finally {
    busy = false;
  }
}

export const roofSceneFeature = {
  id: ROOF_SCENE_FEATURE_ID,

  /** homes-feature afterEnter: the floor you came onto, and whether it has a hatch up. */
  roofHatchHere(engine, info) {
    return drawHatch(engine, info || {});
  },

  onStreetClear(engine) {
    here = null;
    setData(engine);
  },

  verbsFor(target) {
    if (target?.classId === HATCH_CLASS) return [{ id: 'roof_up', label: ROOF_TEXT.up, sort: 10, enabled: true, reason: '', energy: 0, durationMs: 0, tooltip: ROOF_TEXT.upTip }];
    if (target?.classId === HATCH_DOWN_CLASS) return [{ id: 'roof_down', label: ROOF_TEXT.down, sort: 10, enabled: true, reason: '', energy: 0, durationMs: 0, tooltip: up?.kind === 'tower' ? ROOF_TEXT.downTower : ROOF_TEXT.downTip }];
    return null;
  },

  runVerb(target, verbId, engine) {
    if (verbId === 'roof_up') {
      goUp(engine);
      return true;
    }
    if (verbId === 'roof_down') {
      goDown(engine);
      return true;
    }
    return false;
  },

  onTick(dtMs, now, engine) {
    const p = engine.player;
    if (!p) return;
    if (up && engine.streetTsid !== ROOF_TSID && !busy) {
      // Left the roof another way (Teleport home, a map trip): nothing to come back to.
      up = null;
      setData(engine);
    }
    if (up && !busy && fellOffRoof(up.layout, p)) jumpOff(engine);
    if (falling && p.onGround && engine.streetTsid === HOME_STREET_TSID) {
      falling = false;
      last = 'landed';
      landedOff(engine, 'roof');
      setData(engine);
    }
    if (!qaExposed && typeof window !== 'undefined') {
      qaExposed = true;
      exposeQA('groddleRoof', {
        up: () => goUp(engine),
        down: () => goDown(engine),
        /** To your Tower's floor `floor` by its elevator (the top floor has the hatch under a flat top). */
        tower: (floor) => towerApi.goToFloor(engine, floor),
        state: () => ({ here: here && { ...here, roof: here.roof?.kind }, up: up && { kind: up.kind, floor: up.floor, hatchX: up.hatchX }, falling, last }),
      });
    }
  },
};

/** Tests: the module state, and back to a fresh page. */
export const roofSceneRun = () => ({ here, up, falling, last });
export function resetRoofScene() {
  here = null;
  up = null;
  falling = false;
  busy = false;
  last = '';
}
