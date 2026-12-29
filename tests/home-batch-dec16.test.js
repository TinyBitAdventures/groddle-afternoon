/**
 * Unit tests for Dec 16 Home / Apartment / Decor batch:
 * 1. #1375: Stacked Bog Apartment follow-up bugs (layout-specific cellarTopY, pod placement bounds,
 *           lantern.webp bulbY alignment + bog_cellar homeNightScope, aligned stacked ladder + sealed ceilings)
 * 2. #1342 (I495): Apartment Bare Dangling Lightbulb contractor upgrade (500c + free hide/show toggle)
 * 3. #1382: Test Greenhouse Ceiling translucent glass & time-of-day sky behind authentic wooden rafters
 * 4. #1380 (I507): Diagonal angling (Flat / Angled Left / Angled Right) for Room Divider Screens
 * 5. I510: Vertical / Portrait Snap Photo Frames for houses
 * 6. #1356 (I500): Plain Lamp Turn On/Off + Brightness outside Decorate mode + "Quiet finished decor" toggle
 *
 * Run: node --test tests/home-batch-dec16.test.js
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display {
  constructor(texture) {
    super();
    this.texture = texture;
    this.skew = { x: 0, y: 0 };
  }
}
const testPixi = new Proxy(
  {
    ImageSource: FakeSource,
    Texture: FakeTexture,
    Sprite: FakeTexSprite,
    Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } },
  },
  { get: (t, k) => (k in t ? t[k] : fakePixi[k]) },
);
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = {
  baseURI: 'https://groddle.localhost/',
  createElement: (t) => new FakeEl(t),
  createTextNode: (t) => ({ text: t }),
  head: new FakeEl('head'),
  body: new FakeEl('body'),
  getElementById: () => null,
  querySelector: () => null,
};

const {
  BOG_APARTMENT,
  BOG_APARTMENT_STYLES,
  bogAllPodBounds,
  bogApartmentCeilingLines,
  bogApartmentClimbWalls,
  bogApartmentInsidePolys,
  bogFurnitureBounds,
  bogNearestPod,
  bogStyleSpec,
  setActiveBogStyle,
} = await import('../public/js/bog-apartment.js?v=7f3a8f71');
const { FROUGHTFUL_VILLA_TSID } = await import('../public/js/bog-apartments.js?v=6451e660');
const { APARTMENT_TSID, setBogApartment } = await import('../public/js/apartment.js?v=4bdacb64');
const { homeNightScope, lightFor } = await import('../public/js/home-night.js?v=3d70d161');
const { LIGHT_TEXT, isLampFurniture, pieceLightLevel, togglePieceLight } = await import('../public/js/home-lights.js?v=54591cab');
const { overYard, yardSpan } = await import('../public/js/home-campfire.js?v=a66888d7');
const {
  SNAP_FRAME_CLASS,
  SNAP_FRAME_ORIENTATIONS,
  SNAP_FRAME_TEXT,
  cleanFrameOrientation,
  fitLayout,
  frameOrientation,
  snapFrameGeometry,
} = await import('../public/js/snap-frame.js?v=6b274150');
const {
  APT_ELECTRICAL_WORK_COST,
  ROOM_DIVIDER_SCREEN_UPGRADES,
  SCREEN_ANGLE_SCALE_X,
  SCREEN_ANGLE_SKEW_Y,
  angleFurniture,
  buyApartmentElectricalWork,
  cleanScreenAngle,
  flipFurniture,
  furnitureSize,
  isFunctionalDecor,
  isRoomDividerScreen,
  normalizeHomeDecorState,
  placeFurniture,
  placementRoom,
  placementSpan,
  screenAngleLabel,
  setQuietDecor,
  snapPlacement,
  toggleApartmentBareBulb,
  toggleSnapFrameOrientation,
} = await import('../public/js/home-decor.js?v=ba2d9a15');
const { findClimbWallNear } = await import('../public/js/street-model.js?v=4ded635c');
const {
  greenhouseSkyPalette,
  homesFeature,
  isGreenhouseCeiling,
  visitorHomeScene,
} = await import('../public/js/features/homes-feature.js?v=3d8a588b');

after(() => {
  setBogApartment(false);
  setActiveBogStyle('twin');
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

function collectLabels(node, out = []) {
  if (!node) return out;
  if (node.label) out.push(node.label);
  for (const c of node.children || []) collectLabels(c, out);
  return out;
}

function makeEngine({ currants = 2000, params = {} } = {}) {
  const registered = [];
  const unregistered = [];
  const data = {};
  const toasts = [];
  const activities = [];
  let saves = 0;
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: (k) => (k in params ? params[k] : null),
    save() { saves += 1; },
    refreshHomeScene() {},
    updateHud() {},
    setData: (k, v) => { data[k] = v; },
    toast: (m) => { toasts.push(String(m)); },
    playSound() {},
    pushActivity: (m) => { activities.push(String(m)); },
    inv: {},
    pc: { level: 60, imagination: 1_000_000, currants },
    player: { x: 500, y: 620 },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'groddle' }),
    homeOwned: () => true,
    register(t) { registered.push(t); return t; },
    unregister(t) {
      unregistered.push(t);
      const i = registered.indexOf(t);
      if (i >= 0) registered.splice(i, 1);
    },
    spawnGarden: () => ({ sprite: new Display(), state: { garden: {} } }),
    query: () => null,
    streetSlot: () => ({}),
    homeTravel: () => Promise.resolve({ ok: true }),
    registered,
    unregistered,
    data,
    toasts,
    activities,
    get saves() { return saves; },
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

describe('1. #1375 Stacked Bog Apartment follow-up fixes', () => {
  it('uses layout-specific cellarTopY so stacked lower pod (470..612) is indoors and snaps strictly inside pod bounds', () => {
    for (const style of BOG_APARTMENT_STYLES) {
      const spec = bogStyleSpec(style);
      const b = bogFurnitureBounds(style);
      const maxPodInnerBottom = Math.max(...spec.pods.map((p) => p.inner.y + p.inner.h));
      assert.ok(spec.cellarTopY > maxPodInnerBottom, `${style}: cellarTopY (${spec.cellarTopY}) sits below all pods (${maxPodInnerBottom})`);
      assert.ok(spec.cellarTopY < BOG_APARTMENT.cellar.floorY, `${style}: cellarTopY sits above cellar floor`);

      const yard = yardSpan(
        { left: BOG_APARTMENT.cellar.left, right: BOG_APARTMENT.cellar.right, y: BOG_APARTMENT.cellar.floorY - spec.y0, splitX: -1000, splitY: spec.cellarTopY - spec.y0 },
        spec.x0,
      );
      // Lower pod interior heights must NOT be flagged overYard!
      const podFloorRoomY = spec.floorY - spec.y0;
      const podMidRoomY = (spec.floorY - 110) - spec.y0;
      assert.equal(overYard(yard, (b.left + b.right) / 2, podFloorRoomY), false, `${style}: pod floor is indoors`);
      assert.equal(overYard(yard, (b.left + b.right) / 2, podMidRoomY), false, `${style}: mid pod is indoors`);
      // Cellar floor IS overYard.
      assert.equal(overYard(yard, 400, BOG_APARTMENT.cellar.floorY - spec.y0), true, `${style}: cellar floor is yard`);

      // snapPlacement clamps strictly inside pod bounds and never pushes into wormy earth.
      const state = normalizeHomeDecorState({ place: 'apartment', bogLayout: style, starterKit: true });
      const room = placementRoom(state);
      assert.equal(room.start, b.left);
      assert.equal(room.end, b.right);
      const rugSpan = placementSpan(state, 'furniture_rug', 'rug');
      assert.equal(rugSpan.left, b.left, `${style}: rug does not get negative inset into earth`);
      assert.equal(rugSpan.right, b.right);

      const farLeft = snapPlacement(state, 'furniture_chair', { x: -500, y: podFloorRoomY, yard });
      const farRight = snapPlacement(state, 'furniture_chair', { x: 900, y: podFloorRoomY, yard });
      const half = Math.ceil(furnitureSize('furniture_chair').w / 2);
      const leftPod = bogNearestPod(style, -500, podFloorRoomY);
      const rightPod = bogNearestPod(style, 900, podFloorRoomY);
      assert.equal(farLeft.yardRefused, undefined, `${style}: indoor chair is NOT refused as outdoor`);
      assert.ok(farLeft.x - half >= leftPod.left && farLeft.x + half <= leftPod.right, `${style}: far left chair stays inside pod ${leftPod.podId}`);
      assert.ok(farRight.x - half >= rightPod.left && farRight.x + half <= rightPod.right, `${style}: far right chair stays inside pod ${rightPod.podId}`);

      // Every pod in this layout snaps indoors, never refused as outdoor, and keeps glitchmas_tree inside pod bounds!
      for (const pod of bogAllPodBounds(style)) {
        const cx = Math.round((pod.left + pod.right) / 2);
        const snapChair = snapPlacement(state, 'furniture_chair', { x: cx, y: pod.floorY, yard });
        assert.equal(snapChair.yardRefused, undefined, `${style}/${pod.podId}: chair is indoors`);
        assert.ok(snapChair.x - half >= pod.left && snapChair.x + half <= pod.right, `${style}/${pod.podId}: chair stays inside pod`);
        const snapTree = snapPlacement(state, 'glitchmas_tree', { x: cx, y: pod.floorY - 40, yard });
        const treeHalf = Math.ceil(furnitureSize('glitchmas_tree').w / 2);
        assert.equal(snapTree.yardRefused, undefined, `${style}/${pod.podId}: glitchmas_tree is indoors`);
        assert.ok(snapTree.x - treeHalf >= pod.left && snapTree.x + treeHalf <= pod.right, `${style}/${pod.podId}: glitchmas_tree stays inside pod`);
      }

      const ceil = snapPlacement(state, 'furniture_ceilinglamp', { x: 500 });
      assert.equal(ceil.y, b.ceilingY, `${style}: ceiling lamp hangs at pod ceiling`);
    }
  });

  it('aligns lantern.webp bulbY with its glass globe across all 3 styles and includes bog_cellar in homeNightScope()', () => {
    for (const style of BOG_APARTMENT_STYLES) {
      const spec = bogStyleSpec(style);
      for (const l of spec.lanterns) {
        if (!l.sprite) continue;
        // lantern.webp (54x110) glass globe center sits at ~0.795 of sprite height from top.
        const globeCenterY = (l.y - l.h / 2) + 0.795 * l.h;
        assert.ok(Math.abs(l.bulbY - globeCenterY) <= 3, `${style}/${l.id}: bulbY=${l.bulbY} aligns with glass globe ${globeCenterY.toFixed(1)}`);
      }
      const scope = homeNightScope(
        { homePlace: 'bog_cellar' },
        { houseX: spec.x0, outsideX: 0, houseY: spec.y0, inside: { area: { l: 0, t: 0, b: BOG_APARTMENT.height }, polys: bogApartmentInsidePolys(style) } },
      );
      assert.ok(scope, `${style}: homeNightScope accepts bog_cellar`);
      assert.equal(scope.edge, -Infinity, `${style}: enclosed bog_cellar has no outdoor split edge`);
      assert.equal(scope.polys.length, spec.pods.length + 1);
    }
  });

  it('aligns stacked ladder cleanly at one x with no 30px split and seals ceiling gaps across all 3 layouts', () => {
    const stackedLadders = bogApartmentClimbWalls('stacked');
    assert.equal(stackedLadders.length, 1, 'stacked has one continuous straight ladder column');
    const lad = stackedLadders[0];
    assert.equal(lad.yTop, 294);
    assert.equal(lad.yBot, 855);
    assert.equal(bogStyleSpec('stacked').cellarLadderX, lad.x);
    // Grabbable from upper pod (294), lower pod (612), and cellar (855) at the same x!
    assert.equal(findClimbWallNear(stackedLadders, lad.x, 294)?.wall.id, lad.id);
    assert.equal(findClimbWallNear(stackedLadders, lad.x, 612)?.wall.id, lad.id);
    assert.equal(findClimbWallNear(stackedLadders, lad.x, 855)?.wall.id, lad.id);

    // Check ceiling coverage across all 3 layouts:
    const twinCeils = bogApartmentCeilingLines('twin');
    assert.ok(twinCeils.some((c) => c.x1 <= 538 && c.x2 >= 586), 'twin mid ceiling seals 538..586 gap');

    const stackedCeils = bogApartmentCeilingLines('stacked');
    assert.ok(stackedCeils.some((c) => c.id === 'bog-stacked-lower-ceil-l' && c.x1 <= 138 && c.x2 === lad.x - 50));
    assert.ok(stackedCeils.some((c) => c.id === 'bog-stacked-lower-ceil-r' && c.x1 === lad.x + 50 && c.x2 >= 742), 'stacked lower right ceiling seals beside ladder hole');

    const grandCeils = bogApartmentCeilingLines('grand');
    assert.ok(grandCeils.some((c) => c.x1 <= 615 && c.x2 >= 680), 'grand mid ceiling seals 615..680 gap');
  });
});

describe('2. #1342 (I495) Apartment Bare Dangling Lightbulb Contractor Electrical Upgrade', () => {
  it('charges 500 currants once, hides bulb immediately, unlocks free toggle, and persists in normalizeHomeDecorState', () => {
    assert.equal(APT_ELECTRICAL_WORK_COST, 500);
    const state = normalizeHomeDecorState({ place: 'apartment', starterKit: true });
    assert.equal(state.electricalWorkOwned, undefined);
    assert.equal(state.bareBulbHidden, undefined);

    // Toggle locked before purchase.
    assert.equal(toggleApartmentBareBulb(state).reason, 'locked');

    // Insufficient currants rejected.
    const poor = { currants: 499 };
    const fail = buyApartmentElectricalWork(state, poor);
    assert.equal(fail.ok, false);
    assert.equal(fail.reason, 'currants');
    assert.equal(poor.currants, 499);

    // Purchase succeeds for 500c.
    const rich = { currants: 1200 };
    const buy = buyApartmentElectricalWork(state, rich);
    assert.equal(buy.ok, true);
    assert.equal(buy.cost, 500);
    assert.equal(rich.currants, 700);
    assert.equal(state.electricalWorkOwned, true);
    assert.equal(state.bareBulbHidden, true);

    // Second purchase rejected cleanly (one-time).
    assert.equal(buyApartmentElectricalWork(state, rich).reason, 'owned');
    assert.equal(rich.currants, 700);

    // Free toggle works anytime.
    assert.equal(toggleApartmentBareBulb(state).bareBulbHidden, false);
    assert.equal(toggleApartmentBareBulb(state).bareBulbHidden, true);

    // Persists through normalizeHomeDecorState.
    const rt = normalizeHomeDecorState(JSON.parse(JSON.stringify(state)));
    assert.equal(rt.electricalWorkOwned, true);
    assert.equal(rt.bareBulbHidden, true);
  });

  it('omits dangling bulb & wire overlay in homes-feature when bareBulbHidden is true (owner & visitor)', () => {
    const eng = makeEngine({ currants: 900 });
    homesFeature.restore(
      { apartmentAt: { street: 'GDOBRNDMU2V2Q34', lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' } },
      eng,
    );
    const built = homesFeature.homeScene('interior', eng);
    assert.equal(built.tsid, APARTMENT_TSID);
    const targets = built.spawnTargets();
    built.enter();

    // Initially bare dangling bulb & wire are mounted.
    assert.ok(collectLabels(built.background.shell).includes('apartment-light-fixture'));
    assert.ok(collectLabels(built.background.shell).includes('apartment-bulb-light'));
    assert.deepEqual(homesFeature.verbsFor(targets.lightSwitch, eng).map((v) => v.id), ['apartment_light_toggle', 'home_light'], 'the flip, and Brightness (#1896)');

    // Buy contractor electrical work -> 500c deducted, fixture & bulb removed, switch disabled.
    const res = homesFeature.buyElectricalWork(eng);
    assert.equal(res.ok, true);
    assert.equal(eng.pc.currants, 400);
    assert.equal(collectLabels(built.background.shell).includes('apartment-light-fixture'), false, 'bare bulb/wire overlay NOT mounted');
    assert.equal(collectLabels(built.background.shell).includes('apartment-bulb-light'), false, 'bare bulb light NOT mounted');
    assert.equal(built.background.bulbBox, null);
    assert.equal(homesFeature.verbsFor(targets.lightSwitch, eng).length, 0);
    assert.equal(homesFeature.save().apartment.electricalWorkOwned, true);
    assert.equal(homesFeature.save().apartment.bareBulbHidden, true);

    // Visitor scene mirrors bareBulbHidden.
    const vBuilt = visitorHomeScene(
      eng,
      { owner: { id: 7, name: 'Pat' }, homes: { apartment: { place: 'apartment', electricalWorkOwned: true, bareBulbHidden: true, placed: [] } } },
      'apartment',
    );
    assert.equal(collectLabels(vBuilt.background.shell).includes('apartment-light-fixture'), false);

    // Free toggle back on restores fixture & bulb without charging currants.
    const show = homesFeature.toggleBareBulb(eng, false);
    assert.equal(show.ok, true);
    assert.equal(eng.pc.currants, 400);
    assert.ok(collectLabels(built.background.shell).includes('apartment-light-fixture'));
    assert.deepEqual(homesFeature.verbsFor(targets.lightSwitch, eng).map((v) => v.id), ['apartment_light_toggle', 'home_light'], 'the flip, and Brightness (#1896)');
  });
});

describe('3. #1382 Test Greenhouse Ceiling glass & sky upgrade', () => {
  it('identifies greenhouse ceiling pieces and returns distinct daytime, dusk, and starry night sky palettes', () => {
    assert.equal(isGreenhouseCeiling('test_greenhouse_ceiling'), true);
    assert.equal(isGreenhouseCeiling('test_greenhouse_ceiling_left'), true);
    assert.equal(isGreenhouseCeiling('test_greenhouse_ceiling_right'), true);
    assert.equal(isGreenhouseCeiling('wood'), false);

    const day = greenhouseSkyPalette(null);
    const dusk = greenhouseSkyPalette({ day: false, stars: 0.15, sky: ['#6376a8', '#c08796', '#f2b886'] });
    const night = greenhouseSkyPalette({ day: false, stars: 0.85, sky: ['#101936', '#1c2b52', '#2c4070'] });
    assert.equal(day.phase, 'day');
    assert.equal(day.stars, 0);
    assert.ok(day.clouds > 0);
    assert.equal(dusk.phase, 'dusk');
    assert.equal(night.phase, 'night');
    assert.ok(night.stars >= 0.8);
    assert.notEqual(day.top, night.top);
    assert.notEqual(day.bot, dusk.bot);
  });

  it('mounts greenhouse-ceiling-sky behind rafters in a house room and responds to setSkyLook', () => {
    const eng = makeEngine();
    homesFeature.restore(
      {
        decor: { ceiling: 'test_greenhouse_ceiling', wall: 'plain_beige', floor: 'wood', wallSegments: 7, placed: [] },
      },
      eng,
    );
    const built = homesFeature.homeScene('interior', eng);
    const labels = collectLabels(built.background);
    assert.ok(labels.includes('greenhouse-ceiling-sky'), 'mounts translucent glass & sky backdrop behind rafters');
    assert.ok(built.background.shell.greenhouseSky, 'exposes live greenhouseSky handle for day/night sky updates');
    // Calling setSkyLook updates sky cleanly without throwing.
    built.background.setSkyLook({ key: 'night:23', day: false, stars: 0.9, at: 0.5, art: 0.4, stops: [0x101936, 0x1c2b52, 0x2c4070] });
    assert.ok(built.background.shell.greenhouseSky.graphics);
  });
});

describe('4. #1380 (I507) Diagonal Room Divider Screens in Decoration Mode', () => {
  it('identifies all privacy/divider screens, cycles angle, foreshortens width, preserves Flip, and persists', () => {
    for (const id of ROOM_DIVIDER_SCREEN_UPGRADES) {
      assert.equal(isRoomDividerScreen('furniture_roomdeco', id), true, `roomdeco/${id} is a screen`);
    }
    assert.equal(isRoomDividerScreen('furniture_screen', ''), true);
    assert.equal(isRoomDividerScreen('furniture_roomdeco', '193'), false, 'Fish Tank is not a screen');
    assert.equal(isRoomDividerScreen('furniture_chair', ''), false);

    const state = normalizeHomeDecorState({ storage: { furniture_roomdeco: 1 } });
    const placed = placeFurniture(state, {}, 'furniture_roomdeco', { x: 500 }, { from: 'storage' }).item;
    placed.upgradeId = '175';
    const flatW = furnitureSize('furniture_roomdeco', '175', placed).w;

    assert.equal(cleanScreenAngle(placed.angle), 0);
    assert.equal(screenAngleLabel(placed.angle), 'Flat');

    // Cycle: Flat (0) -> Angled Left (-1) -> Angled Right (1) -> Flat (0)
    const r1 = angleFurniture(state, placed.id);
    assert.equal(r1.ok, true);
    assert.equal(placed.angle, -1);
    assert.equal(screenAngleLabel(placed.angle), 'Angled Left');
    const angledW = furnitureSize('furniture_roomdeco', '175', placed).w;
    assert.equal(angledW, Math.round(flatW * SCREEN_ANGLE_SCALE_X));
    assert.ok(angledW < flatW, 'angled screen width is foreshortened');

    // Flip preserved independently of angle!
    const wasRight = placed.facingRight;
    assert.equal(flipFurniture(state, placed.id).ok, true);
    assert.equal(placed.facingRight, !wasRight);
    assert.equal(placed.angle, -1);

    // Persist through normalizeHomeDecorState.
    const rt = normalizeHomeDecorState(JSON.parse(JSON.stringify(state)));
    assert.equal(rt.placed[0].angle, -1);
    assert.equal(rt.placed[0].facingRight, !wasRight);

    const r2 = angleFurniture(state, placed.id);
    assert.equal(r2.angle, 1);
    assert.equal(screenAngleLabel(placed.angle), 'Angled Right');

    const r3 = angleFurniture(state, placed.id);
    assert.equal(r3.angle, 0);
    assert.equal(placed.angle, undefined);
  });

  it('renders angled room divider screen with 2.5D foreshortening & skew.y in homes-feature', () => {
    const eng = makeEngine();
    homesFeature.restore(
      {
        decor: {
          placed: [
            { id: 1, classTsid: 'furniture_roomdeco', upgradeId: '175', slot: 'floor', x: 500, y: 620, facingRight: true, angle: -1, z: 1, on: null },
          ],
        },
      },
      eng,
    );
    const built = homesFeature.homeScene('interior', eng);
    built.spawnTargets();
    built.enter();
    const view = homesFeature._state().scene.furnitureViews.get(1);
    assert.ok(view);
    assert.equal(view.screenAngle, -1);
    assert.ok(Math.abs(Math.abs(view.art.scale.x) - SCREEN_ANGLE_SCALE_X) < 0.01);
    assert.ok(Math.abs(view.art.skew.y - (-SCREEN_ANGLE_SKEW_Y)) < 0.001);
  });
});

describe('5. I510 Vertical / Portrait Snap Photo Frames', () => {
  it('computes crisp portrait geometry, toggles & persists orientation, and center-crops photos cleanly', () => {
    assert.deepEqual(SNAP_FRAME_ORIENTATIONS, ['landscape', 'portrait', 'square']);
    assert.equal(cleanFrameOrientation('portrait'), 'portrait');
    assert.equal(cleanFrameOrientation('landscape'), 'landscape');
    assert.equal(cleanFrameOrientation('bogus'), 'landscape');

    for (const id of ['9201', '', '9202']) {
      const land = snapFrameGeometry(id, 'landscape');
      const port = snapFrameGeometry(id, 'portrait');
      assert.ok(land.snapW > land.snapH, `landscape ${id} is wider than tall`);
      assert.ok(port.snapH > port.snapW, `portrait ${id} is taller than wide`);
      assert.equal(port.artW, port.snapW + port.border * 2);
      assert.equal(port.artH, port.snapH + port.border * 2);
      assert.equal(port.orientation, 'portrait');
      // Center-cropping a 16:9 landscape Snap covers the portrait box cleanly with centered offsets.
      const fit = fitLayout(1280, 720, port);
      assert.ok(fit.w >= port.snapW - 0.5 && fit.h >= port.snapH - 0.5);
      assert.equal(fit.x, 0);
      assert.equal(fit.y, 0);
    }

    const state = normalizeHomeDecorState({ storage: { [SNAP_FRAME_CLASS]: 1 } });
    const frame = placeFurniture(state, {}, SNAP_FRAME_CLASS, { x: 450, y: 400 }, { from: 'storage' }).item;
    assert.equal(frameOrientation(frame), 'landscape');

    const res = toggleSnapFrameOrientation(state, frame.id);
    assert.equal(res.ok, true);
    assert.equal(res.orientation, 'portrait');
    assert.equal(frame.orientation, 'portrait');

    const sz = furnitureSize(SNAP_FRAME_CLASS, '', frame);
    assert.ok(sz.h > sz.w, 'portrait frame furnitureSize is vertical');

    const rt = normalizeHomeDecorState(JSON.parse(JSON.stringify(state)));
    assert.equal(rt.placed[0].orientation, 'portrait');

    // #1969: then square, kept in the save, as wide as it is tall at every size.
    assert.equal(toggleSnapFrameOrientation(state, frame.id).orientation, 'square');
    assert.equal(normalizeHomeDecorState(JSON.parse(JSON.stringify(state))).placed[0].orientation, 'square');
    for (const id of ['', '9201', '9202']) {
      const box = snapFrameGeometry(id, 'square');
      const size = furnitureSize(SNAP_FRAME_CLASS, id, frame);
      assert.equal(box.snapW, box.snapH);
      assert.deepEqual([size.w, size.h], [box.artW, box.artH]);
    }

    // Toggle back to landscape.
    const back = toggleSnapFrameOrientation(state, frame.id);
    assert.equal(back.orientation, 'landscape');
    assert.equal(frame.orientation, undefined);
  });

  it('renders crisp portrait frame graphic in homes-feature', () => {
    const eng = makeEngine();
    homesFeature.restore(
      {
        decor: {
          placed: [
            { id: 2, classTsid: SNAP_FRAME_CLASS, slot: 'wall', x: 450, y: 420, facingRight: true, orientation: 'portrait', z: 1, on: null },
          ],
        },
      },
      eng,
    );
    const built = homesFeature.homeScene('interior', eng);
    built.spawnTargets();
    built.enter();
    const view = homesFeature._state().scene.furnitureViews.get(2);
    assert.ok(view);
    assert.equal(view.frameOrientation, 'portrait');
    assert.equal(view.art.label, 'snap-frame-portrait');
  });
});

describe('6. #1356 (I500) Plain Lamp Dimmer Outside Decorate Mode + Quiet Finished Decor Toggle', () => {
  it('exposes Turn Off/On + Brightness on ALL lamp classes outside Decorate mode and registers interactive lamp targets', () => {
    const lampClasses = ['furniture_floorlamp', 'furniture_tablelamp', 'furniture_walllamp', 'furniture_ceilinglamp', 'furniture_lamp'];
    for (const cls of lampClasses) {
      assert.ok(lightFor(cls, ''), `${cls} has lightFor entry`);
      assert.equal(isLampFurniture({ classTsid: cls, upgradeId: '' }), true, `${cls} isLampFurniture`);
    }

    const row = { id: 10, classTsid: 'furniture_floorlamp', slot: 'floor', x: 350, y: 620, facingRight: true, z: 1, on: null };
    assert.equal(pieceLightLevel(row), 1);
    assert.equal(togglePieceLight(row), true);
    assert.equal(pieceLightLevel(row), 0);
    assert.equal(togglePieceLight(row), true);
    assert.equal(pieceLightLevel(row), 1);

    const eng = makeEngine();
    homesFeature.restore(
      {
        decor: {
          starterKit: true,
          placed: lampClasses.map((cls, i) => ({
            id: i + 1,
            classTsid: cls,
            slot: cls === 'furniture_ceilinglamp' || cls === 'furniture_lamp' ? 'ceiling' : cls === 'furniture_walllamp' ? 'wall' : 'floor',
            x: 250 + i * 120,
            y: cls === 'furniture_ceilinglamp' || cls === 'furniture_lamp' ? 207 : cls === 'furniture_walllamp' ? 420 : 620,
            facingRight: true,
            z: i + 1,
            on: null,
          })),
        },
      },
      eng,
    );
    const built = homesFeature.homeScene('interior', eng);
    built.spawnTargets();
    built.enter();

    const lampTargets = eng.registered.filter((t) => t.classId === 'home_lamp');
    assert.equal(lampTargets.length, lampClasses.length, 'every placed lamp gets an interactive target outside Decorate mode');

    // Verify Turn Off + Brightness verbs on the first lamp, and toggling it switches to Turn On.
    const t0 = lampTargets[0];
    const v1 = homesFeature.verbsFor(t0, eng);
    assert.ok(v1.some((v) => v.id === 'home_light_toggle' && v.label === LIGHT_TEXT.turnOff), 'exposes Turn Off');
    assert.ok(v1.some((v) => v.id === 'home_light' && v.label === LIGHT_TEXT.verb), 'exposes Brightness');

    assert.equal(homesFeature.runVerb(t0, 'home_light_toggle', eng), true);
    const v2 = homesFeature.verbsFor(t0, eng);
    assert.ok(v2.some((v) => v.id === 'home_light_toggle' && v.label === LIGHT_TEXT.turnOn), 'switches to Turn On once turned off');
  });

  it('distinguishes functional vs purely decorative pieces and persists quietDecor', () => {
    // Functional pieces stay interactive:
    for (const cls of [
      'bag_furniture_cabinet',
      'bag_furniture_sdb',
      'furniture_floorlamp',
      'furniture_walllamp',
      'furniture_chair',
      'furniture_bed',
      'furniture_bookcase',
      'furniture_snap_frame',
      'furniture_door',
      'furniture_rug',
      'furniture_fireplace',
    ]) {
      assert.equal(isFunctionalDecor({ classTsid: cls }), true, `${cls} is functional`);
    }
    // Purely decorative pieces go quiet:
    for (const cls of [
      'furniture_painting',
      'furniture_walldeco',
      'furniture_smallwindow',
      'furniture_roomdeco',
      'furniture_tabledeco',
      'furniture_ceilingdeco',
    ]) {
      assert.equal(isFunctionalDecor({ classTsid: cls }), false, `${cls} is purely decorative`);
    }
    // A shelf with an under-shelf light becomes functional!
    assert.equal(isFunctionalDecor({ classTsid: 'furniture_shelf' }), false);
    assert.equal(isFunctionalDecor({ classTsid: 'furniture_shelf', underLight: true }), true);

    const state = normalizeHomeDecorState({});
    assert.equal(state.quietDecor, undefined);
    assert.equal(setQuietDecor(state, true).quietDecor, true);
    assert.equal(state.quietDecor, true);
    const rt = normalizeHomeDecorState(JSON.parse(JSON.stringify(state)));
    assert.equal(rt.quietDecor, true);
    assert.equal(setQuietDecor(rt, false).quietDecor, false);
    assert.equal(rt.quietDecor, undefined);

    // Player-facing strings across all new features contain ZERO em-dashes or en-dashes!
    const copy = [
      LIGHT_TEXT.turnOn,
      LIGHT_TEXT.turnOff,
      LIGHT_TEXT.turnOnTip,
      LIGHT_TEXT.turnOffTip,
      SNAP_FRAME_TEXT.orientationLandscape,
      SNAP_FRAME_TEXT.orientationPortrait,
      SNAP_FRAME_TEXT.orientationToPortraitTip,
      SNAP_FRAME_TEXT.orientationToLandscapeTip,
      screenAngleLabel(-1),
      screenAngleLabel(0),
      screenAngleLabel(1),
    ];
    for (const line of copy) {
      assert.equal(/[—–]/.test(line), false, `dash found in copy: ${line}`);
    }
  });
});
