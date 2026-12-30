/**
 * Regression tests for the 6 /groddle-check fixes:
 * - #1411: Bog Apartment furniture stays in its pod across save/restore (persisted bogLayout, cleared on give-back)
 * - #1513 & #1516: Ceiling lamps / Ceiling Spotlights hang their hitbox downward (_worldHitBelow = h) and set reachAnywhere: true in Homes and Group Halls
 * - #1518: Spaceship Wall Cabinets (and all storage/trophy cases) are skipped by syncLampTargets & syncHallLampTargets
 * - #1519: Tower floor/ceiling/wall picker renders Apartment, Group Hall, and Library cross-place cut pieces instead of Bacon fallback
 * - #1517: Tower Customize panel docks on the right (ht-dock-right) with flipped camera pan when the Tower sits on the left half of Your Home Street
 * - #1521: Adobe Tower sign text readability (strong dark outline, dropShadow, bold weight, hi-DPI resolution, preserved in Snaps)
 *
 * Run: node --test tests/homes-tower-lamps-batch-1411-1513-1521.test.js
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
class FakeContainer extends Display { constructor() { super(); delete this.anchor; } }
class FakeText extends Display {
  constructor(opts = {}) {
    super();
    this.text = opts.text ?? '';
    this.style = opts.style ?? {};
    this.resolution = opts.resolution ?? 1;
  }
}

const testPixi = new Proxy(
  {
    Container: FakeContainer,
    Text: FakeText,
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
const winBefore = globalThis.window;
const elementsById = new Map();
const fakeHead = new FakeEl('head');
const fakeBody = new FakeEl('body');
const origAppend = FakeEl.prototype.appendChild;
FakeEl.prototype.appendChild = function patchedAppend(child) {
  const res = origAppend.call(this, child);
  if (child?.id) elementsById.set(child.id, child);
  return res;
};
const origCreateEl = (t) => {
  const el = new FakeEl(t);
  const classes = new Set();
  el.classList = {
    add(...cs) { for (const c of cs) if (c) classes.add(c); },
    remove(...cs) { for (const c of cs) classes.delete(c); },
    toggle(c, force) {
      if (force === undefined) {
        if (classes.has(c)) { classes.delete(c); return false; }
        classes.add(c); return true;
      }
      if (force) classes.add(c);
      else classes.delete(c);
      return Boolean(force);
    },
    contains: (c) => classes.has(c),
  };
  el.style.setProperty = (k, v) => { el.style[k] = v; };
  return el;
};
globalThis.document = {
  baseURI: 'https://groddle.localhost/',
  createElement: origCreateEl,
  createTextNode: (t) => ({ text: t }),
  head: fakeHead,
  body: fakeBody,
  getElementById: (id) => elementsById.get(id) || null,
  querySelector: () => null,
};
globalThis.window ??= {
  addEventListener() {},
  removeEventListener() {},
  location: { search: '', href: 'https://groddle.localhost/play/' },
};

const { FROUGHTFUL_VILLA_TSID } = await import('../public/js/bog-apartments.js?v=1f5b2a60');
const { setBogApartment } = await import('../public/js/apartment.js?v=28440ad5');
const { BOG_APARTMENT, bogStyleSpec, setActiveBogStyle } = await import('../public/js/bog-apartment.js?v=99110670');
const { furnitureSize, placeFurniture, normalizeHomeDecorState } = await import('../public/js/home-decor.js?v=0ae65f1b');
const { isLampFurniture } = await import('../public/js/home-lights.js?v=54591cab');
const { isStorageClass } = await import('../public/js/home-storage.js?v=2c12bcef');
const { isTrophyCaseClass } = await import('../public/js/old-house-storage.js?v=6520b224');
const { spriteWorldHitBox } = await import('../public/js/pick.js?v=61202858');
const { pieceUrl, roomPieces } = await import('../public/js/home-wallpaper.js?v=91b61c3d');
const { TOWER_CHASSIS } = await import('../public/js/home-tower.js?v=05a12416');
const { homesFeature, apartmentGiveBack } = await import('../public/js/features/homes-feature.js?v=5c156711');
const { homeTowerFeature, towerApi, visitorTowerView } = await import('../public/js/features/home-tower-feature.js?v=dcdbf5b1');
const { OPEN_HALL_STREETS, setHallFeatures } = await import('../public/js/group-hall-lot.js?v=69600f67');
const { groupHallSocialFeature, resetHallSocial } = await import('../public/js/features/group-hall-social-feature.js?v=b3a72bf2');
const { WORLD_LABEL_FLAG } = await import('../public/js/world-text.js?v=965e337a');

const ROOT = join(import.meta.dirname, '..');
const PUB = join(ROOT, 'public');

after(() => {
  FakeEl.prototype.appendChild = origAppend;
  setBogApartment(false);
  setActiveBogStyle('twin');
  resetHallSocial();
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
  if (winBefore === undefined) delete globalThis.window;
  else globalThis.window = winBefore;
});

function collectNodes(node, out = []) {
  if (!node) return out;
  out.push(node);
  for (const c of node.children || []) collectNodes(c, out);
  return out;
}

function makeHomeEngine({ params = {}, streetBounds = { l: 0, r: 2400, t: 0, b: 972 } } = {}) {
  const registered = [];
  const data = {};
  const cameraLook = { x: 0, y: 0 };
  const lookCalls = [];
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: (k) => (k in params ? params[k] : null),
    save() {},
    refreshHomeScene() {},
    setData: (k, v) => { data[k] = v; },
    toast() {},
    playSound() {},
    pushActivity() {},
    inv: {},
    pc: { level: 60, imagination: 1_000_000, currants: 10_000 },
    player: { x: 500, y: 620 },
    camera: { w: 960, h: 408 },
    street: { bounds: streetBounds },
    get cameraLook() { return { ...cameraLook }; },
    setCameraLook(dx = 0, dy = 0) {
      cameraLook.x = Number(dx) || 0;
      cameraLook.y = Number(dy) || 0;
      lookCalls.push({ x: cameraLook.x, y: cameraLook.y });
      return { ...cameraLook };
    },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'firebog' }),
    homeOwned: () => true,
    register(t) { registered.push(t); return t; },
    unregister(t) {
      const idx = registered.indexOf(t);
      if (idx >= 0) registered.splice(idx, 1);
    },
    spawnGarden(opts) { return { sprite: new Display(), state: { garden: opts.garden || {} } }; },
    query: (name) => (name === 'movingBoxPack' ? [] : null),
    streetSlot: () => ({}),
    homeTravel: () => Promise.resolve({ ok: true }),
    registered,
    data,
    lookCalls,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

describe('#1411: Bog Apartment persists bogLayout across save/restore and clears it on give-back', () => {
  it('persists resolved Bog layout on aptDecor so furniture stays in its pod even after leaving (aptAt = null)', () => {
    const eng = makeHomeEngine();
    // Floor 2 lot 203 resolves deterministically to 'stacked' (upper pod floor differs from twin/standard apartment).
    const spec = bogStyleSpec('stacked');
    const upperPod = spec.pods.find((p) => p.id === 'upper');
    const targetX = Math.round(upperPod.inner.x + upperPod.inner.w / 2) - spec.x0;
    const targetY = upperPod.floorY - spec.y0;

    homesFeature.restore(
      {
        apartmentAt: { street: FROUGHTFUL_VILLA_TSID, lot: 203, label: '203 Froughtful Villa Apartments', hall: 'Froughtful Villa Apartments' },
        apartment: {
          place: 'apartment',
          geo: 2,
          wallSegments: 7,
          starterKit: true,
          placed: [
            { id: 101, classTsid: 'furniture_chair', slot: 'floor', x: targetX, y: targetY, facingRight: true, z: 1, on: null },
          ],
        },
      },
      eng,
    );

    const built = homesFeature.homeScene('interior', eng);
    built.spawnTargets();
    built.enter();

    const saved = homesFeature.save();
    assert.equal(saved.apartment?.bogLayout, 'stacked', 'resolved bogLayout is persisted on aptDecor');
    const savedChair = saved.apartment.placed.find((r) => r.id === 101);
    assert.equal(savedChair.x, targetX, 'chair x sits in stacked upper pod');
    assert.ok(savedChair.y <= targetY && savedChair.y >= targetY - 25, `chair y (${savedChair.y}) sits on stacked upper pod floor (~${targetY})`);

    // Simulate leaving the apartment (apartmentAt: null on home street) and reloading from save.
    const leftSlice = { ...saved, apartmentAt: null };
    homesFeature.restore(leftSlice, eng);
    const afterReload = homesFeature.save();
    assert.equal(afterReload.apartment?.bogLayout, 'stacked', 'bogLayout survives save/restore with apartmentAt: null');
    const reloadedChair = afterReload.apartment.placed.find((r) => r.id === 101);
    assert.equal(reloadedChair.x, savedChair.x, 'chair x did not jump pods across save/restore');
    assert.equal(reloadedChair.y, savedChair.y, 'chair y did not jump pods across save/restore');
  });

  it('does not persist bogOverride (&bogstyle= demo preview) onto aptDecor', () => {
    const eng = makeHomeEngine({ params: { bogstyle: 'loft' } });
    homesFeature.restore(
      {
        apartmentAt: { street: FROUGHTFUL_VILLA_TSID, lot: 203, label: '203 Froughtful Villa Apartments', hall: 'Froughtful Villa Apartments' },
        apartment: { place: 'apartment', starterKit: true },
      },
      eng,
    );
    const built = homesFeature.homeScene('interior', eng);
    built.spawnTargets();
    built.enter();

    const saved = homesFeature.save();
    assert.equal(saved.apartment?.bogLayout, undefined, 'demo &bogstyle= preview does not pollute saved bogLayout');
  });

  it('clears aptDecor.bogLayout on apartmentGiveBack so a future apartment starts fresh', () => {
    const eng = makeHomeEngine();
    homesFeature.restore(
      {
        apartmentAt: { street: FROUGHTFUL_VILLA_TSID, lot: 203, label: '203 Froughtful Villa Apartments', hall: 'Froughtful Villa Apartments' },
        apartment: { place: 'apartment', bogLayout: 'stacked', starterKit: true },
      },
      eng,
    );
    const res = apartmentGiveBack(eng, { where: '203 Froughtful Villa Apartments' });
    assert.equal(res.ok, true);
    const saved = homesFeature.save();
    assert.equal(saved.apartment?.bogLayout, undefined, 'bogLayout deleted on apartmentGiveBack');
  });
});

describe('#1513, #1516, #1518: Ceiling lamp hitbox, reachAnywhere, and storage/trophy-case skip in Homes & Group Halls', () => {
  it('homes syncLampTargets sets _worldHitBelow = h on ceiling lamps, reachAnywhere: true on all lamps, and skips storage & trophy cases', () => {
    // Confirm Spaceship Wall Cabinet triggers isLampFurniture (glowing screen) AND isStorageClass.
    const spaceshipWallCab = { id: 3, classTsid: 'bag_furniture_wallcabinet', upgradeId: '309', slot: 'wall', x: 500, y: 400, facingRight: true, z: 1, on: null };
    assert.equal(isLampFurniture(spaceshipWallCab), true, 'Spaceship Wall Cabinet has glowing screen');
    assert.equal(isStorageClass(spaceshipWallCab.classTsid), true, 'Spaceship Wall Cabinet is a storage class');
    assert.equal(isTrophyCaseClass('bag_trophycase_bottletree'), true);

    const eng = makeHomeEngine();
    homesFeature.restore(
      {
        decor: {
          starterKit: true,
          placed: [
            { id: 1, classTsid: 'furniture_ceilinglamp', slot: 'ceiling', x: 400, y: 207, facingRight: true, z: 1, on: null },
            { id: 2, classTsid: 'furniture_floorlamp', slot: 'floor', x: 300, y: 620, facingRight: true, z: 2, on: null },
            spaceshipWallCab,
            { id: 4, classTsid: 'bag_furniture_cabinet', upgradeId: '307', slot: 'floor', x: 600, y: 620, facingRight: true, z: 3, on: null },
            { id: 5, classTsid: 'bag_furniture_smallcabinet', upgradeId: '308', slot: 'floor', x: 700, y: 620, facingRight: true, z: 4, on: null },
            { id: 6, classTsid: 'bag_furniture_sdb', slot: 'floor', x: 800, y: 620, facingRight: true, z: 5, on: null },
            { id: 7, classTsid: 'bag_trophycase_bottletree', slot: 'floor', x: 900, y: 620, facingRight: true, z: 6, on: null },
          ],
        },
      },
      eng,
    );

    const built = homesFeature.homeScene('interior', eng);
    built.spawnTargets();
    built.enter();

    const lampTargets = eng.registered.filter((t) => t.classId === 'home_lamp');
    assert.deepEqual(lampTargets.map((t) => t.state.uid).sort((a, b) => a - b), [1, 2], 'only real lamps registered as home_lamp (all cabinets/SDB/trophy cases skipped)');

    const ceilTarget = lampTargets.find((t) => t.state.uid === 1);
    const floorTarget = lampTargets.find((t) => t.state.uid === 2);

    assert.equal(ceilTarget.reachAnywhere, true, 'ceiling lamp sets reachAnywhere: true');
    assert.equal(floorTarget.reachAnywhere, true, 'floor lamp sets reachAnywhere: true');

    const { h: ceilH } = furnitureSize('furniture_ceilinglamp', undefined, { slot: 'ceiling' });
    assert.equal(ceilTarget.sprite._worldHitBelow, ceilH, 'ceiling lamp sets _worldHitBelow = h');
    const ceilBox = spriteWorldHitBox(ceilTarget.sprite, 0);
    assert.equal(ceilBox.top, ceilTarget.sprite.y, 'ceiling lamp hitbox top starts at ceiling y');
    assert.equal(ceilBox.bottom, ceilTarget.sprite.y + ceilH, 'ceiling lamp hitbox hangs DOWN below ceiling');

    assert.equal(Object.hasOwn(floorTarget.sprite, '_worldHitBelow'), false, 'floor lamp keeps upward hitbox');
    const { h: floorH } = furnitureSize('furniture_floorlamp');
    const floorBox = spriteWorldHitBox(floorTarget.sprite, 0);
    assert.equal(floorBox.top, floorTarget.sprite.y - floorH);
    assert.equal(floorBox.bottom, floorTarget.sprite.y);
  });

  it('group hall syncHallLampTargets sets _worldHitBelow = h on ceiling lamps, reachAnywhere: true on all lamps, and skips storage & trophy cases', async () => {
    setHallFeatures(true);
    resetHallSocial();
    const job = OPEN_HALL_STREETS[0];
    const registered = [];
    const client = { state: 'online', on() {}, send() {} };
    const fetchBefore = globalThis.fetch;
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        member: true,
        decorate: true,
        arrange: true,
        role: 'admin',
        rev: 1,
        group: { id: 1, name: 'Test Hall' },
        decor: {
          placed: [
            { id: 11, classTsid: 'furniture_ceilinglamp', slot: 'ceiling', x: 450, y: 207, facingRight: true, z: 1, on: null },
            { id: 12, classTsid: 'furniture_floorlamp', slot: 'floor', x: 350, y: 620, facingRight: true, z: 2, on: null },
            { id: 13, classTsid: 'bag_furniture_wallcabinet', upgradeId: '309', slot: 'wall', x: 550, y: 400, facingRight: true, z: 3, on: null },
            { id: 14, classTsid: 'bag_furniture_cabinet', upgradeId: '307', slot: 'floor', x: 650, y: 620, facingRight: true, z: 4, on: null },
            { id: 15, classTsid: 'bag_trophycase_bottletree', slot: 'floor', x: 750, y: 620, facingRight: true, z: 5, on: null },
          ],
        },
        cabinet: [],
      }),
    });

    try {
      const eng = {
        mode: 'multiplayer',
        PIXI: testPixi,
        entityLayer: new Display(),
        fxLayer: new Display(),
        streetTsid: 'GLI32N0F1UD114O',
        inv: {},
        pc: { currants: 100 },
        camera: { w: 960, h: 408 },
        param: () => null,
        setData() {},
        toast() {},
        playSound() {},
        pushActivity() {},
        refreshPack() {},
        updateHud() {},
        save() {},
        enterScene() {},
        register(t) { registered.push(t); return t; },
        unregister(t) {
          const idx = registered.indexOf(t);
          if (idx >= 0) registered.splice(idx, 1);
        },
        query(name) {
          if (name === 'realtimeClient') return client;
          if (name === 'groupHallOwner') return { group: { id: 1, name: 'Test Hall' } };
          return undefined;
        },
      };

      const entered = groupHallSocialFeature.hallRoomEnter(job, eng);
      assert.equal(entered, true, 'entered group hall room');
      await new Promise((r) => setTimeout(r, 25));

      const hallLamps = registered.filter((t) => t.classId === 'hall_lamp');
      assert.deepEqual(hallLamps.map((t) => t.state.uid).sort((a, b) => a - b), [11, 12], 'hall_lamp skips Spaceship Wall Cabinet, Spaceship Cabinet, and trophy cases');

      const ceilTarget = hallLamps.find((t) => t.state.uid === 11);
      const floorTarget = hallLamps.find((t) => t.state.uid === 12);

      assert.equal(ceilTarget.reachAnywhere, true, 'hall ceiling lamp sets reachAnywhere: true');
      assert.equal(floorTarget.reachAnywhere, true, 'hall floor lamp sets reachAnywhere: true');

      const { h: ceilH } = furnitureSize('furniture_ceilinglamp', undefined, { slot: 'ceiling' });
      assert.equal(ceilTarget.sprite._worldHitBelow, ceilH, 'hall ceiling lamp sets _worldHitBelow = h');
      const ceilBox = spriteWorldHitBox(ceilTarget.sprite, 0);
      assert.equal(ceilBox.top, ceilTarget.sprite.y);
      assert.equal(ceilBox.bottom, ceilTarget.sprite.y + ceilH);
      assert.equal(Object.hasOwn(floorTarget.sprite, '_worldHitBelow'), false);
    } finally {
      globalThis.fetch = fetchBefore;
      resetHallSocial();
    }
  });
});

describe('#1519: Tower floors render Apartment, Group Hall, and Library cross-place swatches cleanly', () => {
  const cases = [
    {
      name: 'Apartment (apt_suite)',
      floor: 'apt_suite_floor',
      ceiling: 'apt_suite_ceiling',
      wall: 'apt_suite',
      prefix: 'apt_suite',
      rightWallIdx: 6,
      maxMidWallIdx: 5,
    },
    {
      name: 'Group Hall (hall_room)',
      floor: 'hall_room_floor',
      ceiling: 'hall_room_ceiling',
      wall: 'hall_room',
      prefix: 'hall_room',
      rightWallIdx: 9,
      maxMidWallIdx: 8,
    },
    {
      name: 'Library (library_room)',
      floor: 'library_room_floor',
      ceiling: 'library_room_ceiling',
      wall: 'library_room',
      prefix: 'library_room',
      rightWallIdx: 9,
      maxMidWallIdx: 8,
    },
  ];

  for (const c of cases) {
    it(`renders ${c.name} floor, ceiling, and walls on a Tower floor without Bacon/8bit fallback or default shadows`, () => {
      const t = roomPieces({
        layout: 'tower',
        floor: c.floor,
        ceiling: c.ceiling,
        walls: Array(7).fill(c.wall),
      });

      const floors = t.pieces.filter((p) => p.target === 'floor');
      const ceilings = t.pieces.filter((p) => p.target === 'ceiling');
      const walls = t.pieces.filter((p) => p.layer === 'wall');
      const shadows = t.pieces.filter((p) => p.layer === 'shadow' || p.piece === 'ceiling_shadow_left' || p.piece === 'floor_shadow_right');

      assert.equal(floors.length, 8);
      assert.equal(ceilings.length, 8);
      assert.equal(walls.length, 7);
      assert.equal(shadows.length, 0, `${c.name}: suppresses default floor, ceiling, and wall shadows`);

      for (const p of floors) {
        assert.match(p.piece, new RegExp(`^${c.prefix}_floor_\\d+$`), `floor uses ${c.prefix}, not bacon_floor (got ${p.piece})`);
        assert.ok(existsSync(join(PUB, pieceUrl(p.piece))), `file ships: ${pieceUrl(p.piece)}`);
      }
      for (const p of ceilings) {
        assert.match(p.piece, new RegExp(`^${c.prefix}_ceiling_\\d+$`), `ceiling uses ${c.prefix}, not bacon_ceiling (got ${p.piece})`);
        assert.ok(existsSync(join(PUB, pieceUrl(p.piece))), `file ships: ${pieceUrl(p.piece)}`);
      }
      for (const p of walls) {
        const m = p.piece.match(new RegExp(`^${c.prefix}_wall_(\\d+)$`));
        assert.ok(m, `wall seg ${p.segment} uses ${c.prefix}, not 8bit (got ${p.piece})`);
        const idx = Number(m[1]);
        if (p.segment === 6) {
          assert.equal(idx, c.rightWallIdx, `right end wall uses right-end cut _wall_${c.rightWallIdx}`);
          // #2005: Apartment Plaster's is cut from a taller room, so it stands taller to meet the back wall's corners.
          assert.equal(p.h, c.prefix === 'apt_suite' ? 480 : 458);
        } else {
          assert.ok(idx >= 1 && idx <= c.maxMidWallIdx, `back wall seg ${p.segment} uses middle back-wall cut 1..${c.maxMidWallIdx} (never left end 0), got ${idx}`);
          assert.equal(p.h, 300);
        }
        assert.ok(existsSync(join(PUB, pieceUrl(p.piece))), `file ships: ${pieceUrl(p.piece)}`);
      }
    });
  }
});

describe('#1517 & #1521: Tower Customize right-docking for left-side towers and Adobe sign contrast', () => {
  it('docks Customize on the right (ht-dock-right) with +CONFIG_UI_W/2 pan when Tower is on the left half, and left with -CONFIG_UI_W/2 when on the right half', () => {
    const towerBridge = {
      towerItem: () => ({ id: 1, endClass: TOWER_CHASSIS }),
      rock: () => null,
      towerWorldX: () => 320,
      towerFloorCount: () => 2,
      towerFloorDecor: () => null,
      refreshHomeScene() {},
    };
    towerApi.connect(towerBridge);

    // 1. Tower on the LEFT half of a 2400px street (x = 320 < 1200).
    const leftEng = makeHomeEngine({ streetBounds: { l: 0, r: 2400, t: 0, b: 972 } });
    leftEng.player.x = 320;
    homeTowerFeature.restore({ built: true, floors: 2, style: 'adobe', name: 'Casa Casa', facingRight: true }, leftEng);
    towerApi.spawnStreet(leftEng, { item: { id: 1, endClass: TOWER_CHASSIS }, x: 320, groundY: 870 });
    const leftTarget = leftEng.registered.find((t) => t.classId === TOWER_CHASSIS);
    assert.ok(leftTarget, 'left-side tower target registered');

    homeTowerFeature.runVerb(leftTarget, 'customize', leftEng);
    const panel = elementsById.get('home-tower-panel');
    assert.ok(panel, 'home-tower-panel created');
    assert.equal(panel.hidden, false);
    assert.equal(panel.classList.contains('ht-docked'), true, 'panel is docked');
    assert.equal(panel.classList.contains('ht-dock-right'), true, 'left-side tower docks Customize on the right');
    assert.equal(leftEng.cameraLook.x, Math.round(320 - 320 + 380 / 2), 'camera pans right (+190) when right-docked');

    // Verify CSS includes .home-tower-panel.ht-docked.ht-dock-right using design tokens.
    const css = elementsById.get('ht-css')?.textContent || '';
    assert.match(css, /\.home-tower-panel\.ht-docked\.ht-dock-right\{justify-content:flex-end;padding-right:calc\(var\(--sp-4\) \+ var\(--inset-r, 0px\)\)\}/);

    // 2. Tower on the RIGHT half of a 2400px street (x = 1850 >= 1200).
    const rightEng = makeHomeEngine({ streetBounds: { l: 0, r: 2400, t: 0, b: 972 } });
    rightEng.player.x = 1850;
    homeTowerFeature.restore({ built: true, floors: 2, style: 'adobe', name: 'Casa Casa', facingRight: true }, rightEng);
    towerApi.spawnStreet(rightEng, { item: { id: 1, endClass: TOWER_CHASSIS }, x: 1850, groundY: 870 });
    const rightTarget = rightEng.registered.find((t) => t.classId === TOWER_CHASSIS);

    homeTowerFeature.runVerb(rightTarget, 'customize', rightEng);
    assert.equal(panel.classList.contains('ht-docked'), true);
    assert.equal(panel.classList.contains('ht-dock-right'), false, 'right-side tower keeps Customize docked on the left');
    assert.equal(rightEng.cameraLook.x, Math.round(1850 - 1850 - 380 / 2), 'camera pans left (-190) when left-docked');
  });

  it('renders high-contrast, crisp hi-DPI Tower sign text for Adobe (and all styles) while keeping it visible in Snaps', () => {
    const view = visitorTowerView(
      { PIXI: testPixi, entityLayer: new Display() },
      { built: true, floors: 2, style: 'adobe', name: 'Casa Casa', facingRight: true },
      { x: 600, groundY: 870, built: true },
    );
    const texts = collectNodes(view).filter((n) => n instanceof FakeText);
    assert.equal(texts.length, 1);
    const signText = texts[0];
    assert.equal(signText.text, 'CASA CASA');
    assert.equal(signText.style.fontWeight, '800');
    assert.ok(signText.style.fontSize >= 16, `fontSize ${signText.style.fontSize} >= 16`);
    assert.equal(signText.style.stroke.color, 0x1e1610);
    assert.ok(signText.style.stroke.width >= 3, `stroke width ${signText.style.stroke.width} >= 3`);
    assert.equal(signText.style.stroke.join, 'round');
    assert.equal(signText.style.dropShadow.color, 0x1a120c);
    assert.ok(signText.style.dropShadow.alpha >= 0.8);
    assert.ok(signText.resolution >= 2, `hi-DPI text resolution ${signText.resolution} >= 2`);
    assert.equal(Object.hasOwn(signText, WORLD_LABEL_FLAG), false, 'painted tower sign stays visible in Snaps');
  });
});
