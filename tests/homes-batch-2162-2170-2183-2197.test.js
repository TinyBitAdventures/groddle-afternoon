/**
 * Non-UI homes batch fixes:
 *   - #2170 & #2171: visitor seats in Alakol Estates (MODEL1), extra Quarter lots (LOT1),
 *     2nd+ Apartments (APT1), and 2nd+ Treehouses (TREE1) match `roomNo` in seats-feature.js.
 *   - #2197: "Holey Alakol!" elevator crevice sealed by extended `main_cliff`, `top_cliff`,
 *     and `main_right_ceiling` slab in both large-alakol and large-kajuu layouts.
 *   - #2183: Small Powder Blue Shelf (`furniture_shelf:9701`) has measured top face in
 *     table-tops-data.js (holds Fire Egg `furniture_roomdeco:9324`) and walkable/item plat
 *     in home-decor.js.
 *   - #2162: Group Hall Vine Radio (`radio`) drag passes target `plat` to `fixtureDropX` and
 *     `hallFixtureClampX` lets `'radio'` on `'chair'`/`'front'` pass in front of the back-wall
 *     machine room door without snapping back.
 *
 * Run: node --test tests/homes-batch-2162-2170-2183-2197.test.js
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';
import { NORMAL_BUFF, avatarGround, stepAvatar } from '../public/js/avatar-step.js?v=69c3b8bb';
import { barriersScreen, platformsScreen } from '../public/js/street-model.js?v=f049b36b';
import { decoBase, standOn, topFaces } from '../public/js/table-tops.js?v=3c2031f4';
import {
  createHomeDecorState,
  furniturePlatforms,
  moveFurniture,
  pieceArt,
  piecePlatRows,
  placeFurniture,
  surfaceHeight,
} from '../public/js/home-decor.js?v=715632c8';
import { applyUpgrade } from '../public/js/furniture-upgrades.js?v=534a2de3';
import { readVisitScene } from '../public/js/neighbours-mp.js?v=ac7c9f16';
import { seatsFeature } from '../public/js/features/seats-feature.js?v=1d70e629';
import {
  DOOR_KEEP_CLEAR,
  HALL_FIXTURE_PLATS,
  HALL_RADIO,
  hallCabinetFeetY,
  hallFixtureBounds,
  hallFixtureClampX,
  hallFixtureDy,
  hallFixtureHalf,
  hallFixturePlat,
  hallFixtureSpots,
  hallRadioSpot,
  hallRoomDecor,
  hallRoomDoors,
  moveHallFixture,
  setHallRadioAway,
} from '../public/js/group-hall-social.js?v=28f20fa4';
import { hallGatedFeature, setHallFeatures } from '../public/js/group-hall-lot.js?v=12bd1d08';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=e3313d1f';
import { setHallDemo } from '../public/js/hall-demo.js?v=4f334ead';
import { setHallExtras } from '../public/js/hall-extras.js?v=ad9f28db';
import { groupHallSocialFeature as F, hallSocialApi, hallSocialState, resetHallSocial } from '../public/js/features/group-hall-social-feature.js?v=6b354973';
import { enterHall, groupHallStreetFeature as S, resetGroupHallStreet } from '../public/js/features/group-hall-street-feature.js?v=7c284026';
import { hallExtrasFeature as X } from '../public/js/features/hall-extras-feature.js?v=946ad9c4';

/* ------------------------------------------------------------------ */
/* 1. #2170 & #2171: Multi-room visitor sitting                       */
/* ------------------------------------------------------------------ */
describe('#2170 & #2171: visitor seats work in MODEL1, LOT1, APT1, TREE1 and towers', () => {
  const chair = (id = 7, x = 500, y = 620) => ({
    item: { id, classTsid: 'furniture_chair', upgradeId: '', slot: 'floor', x, y, facingRight: true, z: 1, on: null },
  });

  function makeSeatEngine(streetTsid) {
    const targets = [];
    const data = {};
    const e = {
      mode: 'multiplayer',
      started: true,
      streetTsid,
      street: { tsid: streetTsid, label: 'Visit' },
      PIXI: fakePixi,
      entityLayer: new Display(),
      player: { x: 500, y: 620, vx: 0, vy: 0, onGround: true },
      targets,
      data,
      homeContext: () => ({ inHome: false }),
      playerSeat: () => null,
      seatBody: () => ({ acting: false }),
      setData(k, v) { data[k] = v; },
      register(t) { targets.push(t); return t; },
      unregister(t) { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); },
      query() { return null; },
    };
    return e;
  }

  after(() => {
    seatsFeature.onStreetClear(makeSeatEngine(''), {});
    seatsFeature.homeStorageVisit(null, { mode: 'solo' });
  });

  const cases = [
    { label: 'Alakol Estates MODEL1', tsid: 'MPH_12_MODEL1', room: 'model', floor: 0, roomNo: 1 },
    { label: 'Extra Quarter lot LOT1', tsid: 'MPH_12_LOT1', room: 'lot', floor: 0, roomNo: 1 },
    { label: '2nd Apartment APT1', tsid: 'MPH_12_APT1', room: 'apartment', floor: 0, roomNo: 1 },
    { label: '2nd Treehouse TREE1', tsid: 'MPH_12_TREE1', room: 'treehouse', floor: 0, roomNo: 1 },
    { label: '1st Apartment APT (room 0)', tsid: 'MPH_12_APT', room: 'apartment', floor: 0, roomNo: 0 },
    { label: 'Tower floor 2 (no roomNo)', tsid: 'MPH_12_T2', room: 'tower', floor: 2 },
  ];

  for (const c of cases) {
    it(`registers sit targets and verbs in ${c.label}`, () => {
      const vs = readVisitScene(c.tsid);
      assert.ok(vs, `readVisitScene parses ${c.tsid}`);
      assert.equal(vs.owner, 12);
      assert.equal(vs.room, c.room);

      const e = makeSeatEngine(c.tsid);
      seatsFeature.onStreetClear(e, {});
      seatsFeature.homeStorageVisit({
        owner: 12,
        name: 'Di',
        room: c.room,
        floor: c.floor,
        ...(c.roomNo !== undefined ? { roomNo: c.roomNo } : {}),
        spots: { roomX: 100, roomY: 0, pieces: [chair(7, 400, 620)] },
      }, e);
      seatsFeature.onTick(16, 1000, e);

      const seatTargets = e.targets.filter((t) => t.classId === 'home_seat');
      assert.equal(seatTargets.length, 1, `expected 1 seat target in ${c.label}`);
      assert.equal(seatTargets[0].subtitle, "Di's");
      const verbs = seatsFeature.verbsFor(seatTargets[0], e);
      assert.ok(Array.isArray(verbs) && verbs.some((v) => v.id === 'seat_sit'), `Sit verb offered in ${c.label}`);
    });
  }

  it('does not leak seats into a different roomNo of the same owner', () => {
    const e = makeSeatEngine('MPH_12_MODEL2');
    seatsFeature.onStreetClear(e, {});
    seatsFeature.homeStorageVisit({
      owner: 12,
      name: 'Di',
      room: 'model',
      floor: 0,
      roomNo: 1,
      spots: { roomX: 0, roomY: 0, pieces: [chair(9, 400, 620)] },
    }, e);
    seatsFeature.onTick(16, 1000, e);
    assert.equal(e.targets.filter((t) => t.classId === 'home_seat').length, 0);
  });
});

/* ------------------------------------------------------------------ */
/* 2. #2197: "Holey Alakol!" elevator crevice                         */
/* ------------------------------------------------------------------ */
describe('#2197: Large Alakol and Large Kajuu elevator crevice is sealed', () => {
  const loadJson = (rel) => JSON.parse(readFileSync(new URL(`../public/${rel}`, import.meta.url), 'utf8'));

  function simCtx(street) {
    const platforms = platformsScreen(street);
    const barriers = barriersScreen(street);
    const worldW = street.bounds.r - street.bounds.l;
    const worldH = street.bounds.b - street.bounds.t;
    return {
      platforms,
      barriers,
      worldW,
      worldH,
      buff: NORMAL_BUFF,
      ground: (x, y, vy) => avatarGround(platforms, x, y, vy, { street, bottom: worldH }),
    };
  }

  for (const rel of [
    'assets/home-interiors/alakol-large.json',
    'assets/streets/GHV38BSD7G32CMQ.json',
    'assets/streets/GIFCH1JF8K42GUU.json',
  ]) {
    it(`${rel}: seals main_cliff (0..912), top_cliff (0..558), and main_right_ceiling (4280..4500 @ 558)`, () => {
      const street = loadJson(rel);
      const bars = barriersScreen(street);
      const plats = platformsScreen(street);
      const mainCliff = bars.find((b) => b.id === 'wall_model_home_main_cliff');
      const topCliff = bars.find((b) => b.id === 'wall_model_home_top_cliff');
      const ceiling = plats.find((p) => p.id === 'plat_model_home_under_main_right_ceiling');
      assert.ok(mainCliff, 'main_cliff present');
      assert.deepEqual([mainCliff.x, mainCliff.yTop, mainCliff.yBot], [4460, 0, 912]);
      assert.ok(topCliff, 'top_cliff present');
      assert.deepEqual([topCliff.x, topCliff.yTop, topCliff.yBot], [4280, 0, 558]);
      assert.ok(ceiling, 'main_right_ceiling present');
      assert.deepEqual([ceiling.x1, ceiling.x2, ceiling.y1, ceiling.y2, ceiling.pcPerm], [4280, 4500, 558, 558, 1]);
    });
  }

  it('alakol-large.json: stepAvatar never crosses x=4460 on main floor or x=4280 on top floor, while yard stays walkable', () => {
    const street = loadJson('assets/home-interiors/alakol-large.json');
    const ctx = simCtx(street);

    // A) Main floor: run right & triple-jump repeatedly into the right cliff and ceiling crevice.
    const main = { x: 4340, y: 912, vx: 6, vy: 0, onGround: true };
    for (let f = 0; f < 180; f += 1) {
      if (f % 30 === 0) {
        main.vy = -18;
        main.tripleJumping = true;
        main.onGround = false;
      }
      main.vx = 6;
      stepAvatar(main, ctx);
      assert.ok(main.x <= 4460, `main floor frame ${f}: crossed main_cliff at x=${main.x}, y=${main.y}`);
      if (main.x > 4280) {
        assert.ok(main.y >= 558, `main floor frame ${f}: penetrated ceiling crevice at x=${main.x}, y=${main.y}`);
      }
    }

    // B) Top floor: walk/jump right into top_cliff (including trying to drop into the old y=407..558 crevice).
    const top = { x: 4180, y: 407, vx: 6, vy: 0, onGround: true };
    for (let f = 0; f < 150; f += 1) {
      if (f % 25 === 0) {
        top.vy = -12;
        top.onGround = false;
      }
      top.vx = 6;
      stepAvatar(top, ctx);
      assert.ok(top.x <= 4280, `top floor frame ${f}: crossed top_cliff at x=${top.x}, y=${top.y}`);
    }

    // C) Try dropping/pushing right at y=480 (directly inside the old 407..558 gap below top_cliff).
    const midGap = { x: 4260, y: 480, vx: 8, vy: 0, onGround: false };
    for (let f = 0; f < 20; f += 1) {
      midGap.vx = 8;
      midGap.vy = 0;
      stepAvatar(midGap, ctx);
      assert.ok(midGap.x <= 4280, `gap probe frame ${f}: crossed x=4280 at y=${midGap.y}`);
    }

    // D) Yard below remains fully walkable past x=4280 and x=4460.
    const yard = { x: 4200, y: 1345, vx: 5, vy: 0, onGround: true };
    for (let f = 0; f < 80; f += 1) {
      yard.vx = 5;
      stepAvatar(yard, ctx);
    }
    assert.ok(yard.x > 4460, `yard should stay walkable past x=4460 (got x=${yard.x})`);
    assert.equal(yard.y, 1345);
  });
});

/* ------------------------------------------------------------------ */
/* 3. #2183: Small Powder Blue Shelf (9701) holds Fire Egg & plat     */
/* ------------------------------------------------------------------ */
describe('#2183: Small Powder Blue Shelf (9701) holds Fire Egg and has walkable plat', () => {
  const SHELF = ['furniture_shelf', '9701'];
  const FIRE_EGG = ['furniture_roomdeco', '9324'];

  it('has a measured top face in table-tops-data.js that holds lab_deco_fire_egg via standOn', () => {
    const shelfArt = pieceArt(...SHELF);
    const eggArt = pieceArt(...FIRE_EGG);
    assert.match(shelfArt.path, /furniture_shelf\/9701@3x\.webp$/);
    assert.match(eggArt.path, /lab_deco_fire_egg@3x\.webp$/);

    const faces = topFaces(shelfArt);
    assert.equal(faces.length, 1, 'Small Powder Blue Shelf has 1 top face');
    const [face] = faces;
    assert.ok(face.back > face.front, `face back (${face.back}) > front (${face.front})`);
    assert.deepEqual([face.x1, face.x2], [-61, 60]);

    const base = decoBase(eggArt);
    assert.ok(base, 'Fire Egg has a measured deco base');
    const fit = standOn(face, base);
    assert.ok(fit, 'Fire Egg stands on Small Powder Blue Shelf');
    assert.ok(fit.x1 <= fit.x2, `fit span valid: ${fit.x1}..${fit.x2}`);
  });

  it('provides a walkable, item-holding plat line matching 489 height and 9701 width', () => {
    const rows9701 = piecePlatRows(...SHELF);
    const rows489 = piecePlatRows('furniture_shelf', '489');
    assert.equal(rows9701.length, 1);
    assert.deepEqual([...rows9701[0]], [-61, -27, 60, -27, -1]);
    assert.equal(rows9701[0][1], rows489[0][1], 'matches Powder Blue Shelf (489) -27 height');

    const state = createHomeDecorState({ wallSegments: 7 });
    const placedShelf = placeFurniture(state, { furniture_shelf: 1 }, 'furniture_shelf', { x: 500, y: 420 });
    assert.equal(placedShelf.ok, true);
    assert.equal(applyUpgrade(placedShelf.item, '9701', { currants: 0 }).ok, true);

    const plats = furniturePlatforms(state, 0);
    assert.equal(plats.length, 1);
    assert.deepEqual([plats[0].x1, plats[0].y1, plats[0].x2, plats[0].y2, plats[0].pc_perm, plats[0].item_perm], [439, 393, 560, 393, -1, -1]);
  });

  it('placed Small Powder Blue Shelf accepts Fire Egg riding on top of it and carries it when moved', () => {
    const state = createHomeDecorState({ wallSegments: 7 });
    const shelfRes = placeFurniture(state, { furniture_shelf: 1 }, 'furniture_shelf', { x: 500, y: 420 });
    assert.equal(shelfRes.ok, true);
    assert.equal(applyUpgrade(shelfRes.item, '9701', { currants: 0 }).ok, true);

    const eggRes = placeFurniture(state, { furniture_roomdeco: 1 }, 'furniture_roomdeco', {
      x: 500,
      y: 420 - surfaceHeight('furniture_shelf', '9701'),
    });
    assert.equal(eggRes.ok, true);
    eggRes.item.upgradeId = '9324';
    const seatEgg = moveFurniture(state, eggRes.item.id, { x: 500, y: 420 - surfaceHeight('furniture_shelf', '9701') });
    assert.equal(seatEgg.ok, true);
    assert.equal(eggRes.item.on, shelfRes.item.id, 'Fire Egg rests on Small Powder Blue Shelf');

    const moved = moveFurniture(state, shelfRes.item.id, { x: 620, y: 400 });
    assert.equal(moved.ok, true);
    assert.equal(eggRes.item.on, shelfRes.item.id);
    assert.equal(eggRes.item.x, 620, 'Fire Egg rides along with shelf');
  });
});

/* ------------------------------------------------------------------ */
/* 4. #2162: Group Hall Vine Radio depth-aware drag & door clearance  */
/* ------------------------------------------------------------------ */
describe('#2162: Group Hall Vine Radio moves smoothly across the room on chair/front', () => {
  const W = 1500;
  const fresh = () => hallRoomDecor({ placed: [] });

  it('hallFixtureClampX keeps default back-wall door block when plat omitted or bookshelf, and clears machine door for radio on chair/front', () => {
    const d = fresh();
    const mid = hallRoomDoors(W, d).find((door) => door.id === 'machine');
    assert.ok(mid, 'machine door exists');

    // Omitted plat -> existing behavior (blocked by back-wall door).
    const clampedDefault = hallFixtureClampX('radio', mid.x, { width: W, decor: d });
    assert.ok(Math.abs(clampedDefault - mid.x) >= mid.w / 2 + DOOR_KEEP_CLEAR + hallFixtureHalf('radio') - 1);

    // Explicit bookshelf -> blocked by back-wall door.
    const clampedBack = hallFixtureClampX('radio', mid.x, { width: W, decor: d, plat: 'bookshelf' });
    assert.equal(clampedBack, clampedDefault);

    // Chair and front -> NOT blocked by back-wall machine door!
    assert.equal(hallFixtureClampX('radio', mid.x, { width: W, decor: d, plat: 'chair' }), mid.x);
    assert.equal(hallFixtureClampX('radio', mid.x, { width: W, decor: d, plat: 'front' }), mid.x);

    // Vault & cabinet remain blocked by machine door at every depth (#1595 preserved).
    for (const fx of ['vault', 'cabinet']) {
      for (const plat of HALL_FIXTURE_PLATS) {
        const at = hallFixtureClampX(fx, mid.x, { width: W, decor: d, plat });
        assert.ok(Math.abs(at - mid.x) >= mid.w / 2 + DOOR_KEEP_CLEAR + hallFixtureHalf(fx) - 1, `${fx} at ${plat} stays clear of door`);
      }
    }
  });

  it('moveHallFixture + hallFixtureSpots + setHallRadioAway keep radio in front of machine door on chair/front without snapping back', () => {
    const d = fresh();
    const mid = hallRoomDoors(W, d).find((door) => door.id === 'machine');

    // Sweep smoothly across the entire machine door span on 'chair' and 'front'.
    for (const plat of ['chair', 'front']) {
      for (let x = mid.x - 100; x <= mid.x + 100; x += 25) {
        const res = moveHallFixture(d, 'radio', x, plat);
        assert.equal(res.ok, true, `move radio to ${x} on ${plat}`);
        assert.equal(res.x, x);
        assert.equal(res.plat, plat);
        assert.equal(hallFixtureSpots(d, W).radio, x, `hallFixtureSpots preserves radio at ${x} on ${plat}`);
        assert.equal(hallRadioSpot(d, W).x, x, `hallRadioSpot preserves radio at ${x} on ${plat}`);
      }
    }

    // Putting away and bringing back out at mid.x on front keeps mid.x.
    assert.equal(setHallRadioAway(d, true).ok, true);
    assert.equal(setHallRadioAway(d, false, mid.x).ok, true);
    assert.equal(d.fixtures.radio, mid.x);
    assert.equal(hallFixtureSpots(d, W).radio, mid.x);
  });
});

describe('#2162: dragging Hall Radio in group-hall-social-feature uses target plat during preview and commit', () => {
  class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
  class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
  FakeTexture.EMPTY = new FakeTexture();
  FakeTexture.from = () => new FakeTexture();
  class FakeTexSprite extends Display {
    constructor(texture) {
      super();
      this.texture = texture;
      this.anchor.copyFrom = function copyFrom(o) { this.x = o.x; this.y = o.y; return this; };
    }
  }
  class FakePoint { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }
  const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Point: FakePoint }, {
    get: (t, k) => (k in t ? t[k] : fakePixi[k]),
  });

  const wait = (ms = 35) => new Promise((r) => setTimeout(r, ms));
  const JOB = '692';
  const HALL = HALL_STREET_JOBS[JOB];
  const GROUND_Y = 620;
  const page = { root: null, canvas: null, win: {} };
  const saved = {};

  before(() => {
    for (const k of ['document', 'fetch', 'Image', 'PIXI', 'window']) saved[k] = globalThis[k];
    globalThis.PIXI = testPixi;
    globalThis.Image = class { set src(_u) {} addEventListener() {} };
    page.root = Object.assign(new FakeEl('div'), {
      removeEventListener(t, fn) { this.listeners[t] = (this.listeners[t] || []).filter((f) => f !== fn); },
    });
    page.canvas = Object.assign(new FakeEl('canvas'), { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1500, height: 700 }) });
    globalThis.window = {
      addEventListener(t, fn) { (page.win[t] ||= []).push(fn); },
      removeEventListener(t, fn) { page.win[t] = (page.win[t] || []).filter((f) => f !== fn); },
    };
    globalThis.document = {
      baseURI: 'https://groddle.localhost/play/',
      createElement: (tag) => new FakeEl(tag),
      getElementById: (id) => (id === 'game-root' ? page.root : null),
      querySelector: (sel) => (/canvas/.test(sel) ? page.canvas : null),
      querySelectorAll: () => [],
      head: chain,
      body: chain,
    };
    globalThis.fetch = async (url) => {
      const path = String(url).replace(/^https?:\/\/[^/]+\/play\//, '').replace(/\?.*$/, '');
      const file = new URL(`../public/${path}`, import.meta.url);
      if (!existsSync(file)) return { ok: false, status: 404, headers: { get: () => null }, json: async () => null };
      const body = readFileSync(file, 'utf8');
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => JSON.parse(body), text: async () => body };
    };
    setHallFeatures(true);
  });

  after(() => {
    setHallDemo(null);
    setHallExtras(false);
    resetHallSocial();
    resetGroupHallStreet();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  function pointer(type, x, y, id = 1) {
    const ev = {
      type, pointerType: 'mouse', pointerId: id, isPrimary: true, button: 0,
      clientX: x, clientY: y, target: page.canvas,
      stopPropagation() { ev.stopped = true; },
      preventDefault() {},
      stopImmediatePropagation() {},
    };
    const list = type === 'pointerdown' ? page.root.listeners[type] : page.win[type];
    for (const fn of [...(list || [])]) fn(ev);
    return ev;
  }

  it('dragging the Hall Radio from the back wall forward in front of the machine door previews and commits at mid.x without snapping back', async () => {
    resetHallSocial();
    resetGroupHallStreet();
    page.root.listeners = {};
    page.win = {};
    setHallDemo('?halldemo=bank');
    setHallExtras(true);

    let lastDecor = null;
    const radioSprite = new FakeTexSprite(new FakeTexture());
    radioSprite.anchor.x = 0.5;
    radioSprite.anchor.y = 1;
    const syncRadioSprite = () => {
      const state = hallSocialState().room;
      const x = state?.fixtures?.radio ?? 1300;
      const plat = lastDecor ? hallFixturePlat(lastDecor, 'radio') : 'bookshelf';
      radioSprite.x = x;
      radioSprite.y = Math.round(hallCabinetFeetY(GROUND_Y)) + hallFixtureDy(plat);
    };

    const feats = [hallGatedFeature(F), hallGatedFeature(S), hallGatedFeature(X)];
    const e = {
      mode: 'solo',
      streetTsid: HALL.lot,
      PIXI: testPixi,
      entityLayer: new Display(),
      camera: { w: 1500 },
      inv: {},
      pc: { currants: 0 },
      player: { x: 0, y: 0 },
      scenes: [],
      targets: [],
      toasts: [],
      data: {},
      setData(k, v) { e.data[k] = v; },
      toast(t) { e.toasts.push(t); },
      pushActivity() {},
      playSound() {},
      snapCamera() {},
      query(hook, ...args) {
        if (hook === 'groupHallOwner') return args[0] === JOB ? { owned: true, group: { id: 1, name: 'Zebra Club' } } : null;
        if (hook === 'groupHallLotSpot') return args[0] === JOB ? { x: 3250, y: 914 } : null;
        if (hook === 'hallRoomShown') lastDecor = args[0]?.decor || lastDecor;
        if (hook === 'hallRadioView') {
          syncRadioSprite();
          return radioSprite;
        }
        for (const f of feats) {
          if (typeof f[hook] !== 'function') continue;
          const v = f[hook](...args);
          if (v != null) return v;
        }
        return null;
      },
      enterScene(scene) {
        e.scenes.push(scene);
        e.streetTsid = scene.tsid;
        e.targets = [];
        e.player.x = scene.spawn.x;
        e.player.y = scene.spawn.y;
      },
      register(t) { e.targets.push(t); return t; },
      async enter(tsid) { e.streetTsid = tsid; return true; },
      travel() { return true; },
    };
    e.entityLayer.toLocal = (p) => ({ x: p.x, y: p.y });
    e.entityLayer.toGlobal = (p) => ({ x: p.x, y: p.y });

    assert.equal(enterHall(e, JOB), true);
    await wait();
    assert.equal(e.scenes.length, 1);
    assert.equal(hallSocialApi(e).decorate(), true);

    const before = hallSocialState().room;
    const startX = before.fixtures.radio;
    const mid = hallRoomDoors(1500).find((d) => d.id === 'machine');
    const box = hallFixtureBounds('radio', startX, GROUND_Y, null);
    const grabX = Math.round(box.x + box.w / 2);
    const grabY = Math.round(box.y + box.h / 2);
    const frontY = grabY + hallFixtureDy('front');

    // Grab the radio on the back wall and drag forward to front depth directly in front of the machine door.
    pointer('pointerdown', grabX, grabY);
    pointer('pointermove', mid.x, frontY);
    assert.equal(e.data.hallDrag, `fx:radio:${mid.x}:front`, 'drag preview tracks mid.x at front depth (not snapped around door)');

    // Release: commits at mid.x on front depth.
    pointer('pointerup', mid.x, frontY);
    await wait(60);

    const afterDrag = hallSocialState().room;
    assert.equal(afterDrag.fixtures.radio, mid.x, 'radio committed directly in front of machine door');
    assert.equal(hallFixturePlat(lastDecor, 'radio'), 'front', 'radio committed at front depth');
    assert.equal(lastDecor.fixtures.radio, mid.x, 'stored decor keeps radio at mid.x');
  });
});
