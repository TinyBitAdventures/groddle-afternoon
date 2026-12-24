/**
 * Explainer Round 4 (dec-15-morning-triage) Testers' Lab calls:
 * - Call 2 (#1346): Floor Hurdle (furniture_roomdeco:402) has a solid floor-to-bar barrier +
 *   clean flat one-way top bar (zero steep-slope lines), smooth L->R & R->L jumps, standable top,
 *   and live barrier cache updates on move/flip/upgrade/pickup.
 * - Call 3 (#1340 / I494): Pressing DO NOT PRESS (desk button or pocket depression_button in Lab)
 *   triggers 15 seconds of exact Toxic Moon low gravity inside The Testers' Lab, shared via
 *   msg:lab_button online, expiring cleanly after 15s or on leaving the Lab.
 * - Call 4 (Dr Flavius): ALL 46 Lab-unlocked hidden furniture styles (T1-T4) are free (0 currants)
 *   in listUpgrades, saveButtonText, and applyUpgrade, while visible catalog styles stay untouched.
 *
 * Run: node --test tests/tester-lab-round4.test.js
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Display, FakeEl, fakePixi } from './fake-scene.js';

globalThis.document ??= {
  baseURI: 'https://groddle.localhost/',
  createElement: (t) => new FakeEl(t),
  createTextNode: (t) => ({ text: t }),
  head: new FakeEl('head'),
  body: new FakeEl('body'),
  getElementById: () => null,
  querySelector: () => null,
};
class FakeTexture extends Display {
  constructor(opts = {}) {
    super();
    this.source = opts.source;
  }
}
FakeTexture.EMPTY = new Display();
FakeTexture.from = (src) => new FakeTexture({ source: src });
const pixi = new Proxy(
  { Container: Display, Graphics: Display, Sprite: Display, Text: Display, TilingSprite: Display, ImageSource: Display, Texture: FakeTexture },
  { get: (t, k) => (k in t ? t[k] : fakePixi[k]) },
);
globalThis.PIXI = pixi;
globalThis.Image ??= class { set src(_) {} };

const {
  INTERIOR,
  FURNITURE_BARRIERS,
  FURNITURE_PLAT_OVERRIDES,
  createHomeDecorState,
  flipFurniture,
  furnitureBarriers,
  furnitureDepthFront,
  furniturePlatforms,
  hasDynamicFurnitureDepth,
  isFurnitureBarrier,
  moveFurniture,
  pickUpFurniture,
  pieceBarrierRows,
  piecePlatRows,
  placeFurniture,
  platLineY,
} = await import('../public/js/home-decor.js?v=31af6a7f');
const {
  houseBarriers,
  housePlatforms,
  refreshFurnitureBarriers,
  refreshFurnitureLines,
  visitorHomeScene,
} = await import('../public/js/features/homes-feature.js?v=d588f952');
const { barriersScreen, isSteepSide } = await import('../public/js/street-model.js?v=4ded635c');
const { JUMP_SPEED, NORMAL_BUFF, WALK_MAX, avatarGround, stepAvatar, steerBody } = await import('../public/js/avatar-step.js?v=91deacc2');
const { physicsMultipliers } = await import('../public/js/location-events.js?v=dda5848f');
const {
  TESTER_LAB_LOW_GRAVITY_MS,
  TESTER_LAB_LOW_GRAVITY_PHYSICS,
  TESTER_LAB_LOW_GRAVITY_SETTING,
  TESTER_LAB_TEXT,
  TESTER_LAB_TSID,
} = await import('../public/js/tester-lab.js?v=24e6b2ea');
const { enterWeirdRoom, leaveTesterLab, testerLabFeature } = await import('../public/js/features/tester-lab-feature.js?v=9d725a87');
const { itemVerbsMoreFeature, runMoreVerb } = await import('../public/js/features/item-verbs-more-feature.js?v=9ab4649a');
const {
  FURNITURE_UPGRADES,
  UPGRADE_TEXT,
  applyUpgrade,
  listUpgrades,
  saveButtonText,
} = await import('../public/js/furniture-upgrades.js?v=1deb2b4f');

const root = join(import.meta.dirname, '..');
const FLOOR = INTERIOR.floorY;
const ROOM = { leftOpen: false };

function placeHurdle(plat = 'front', { x = 600, facingRight = true } = {}) {
  const st = createHomeDecorState({ storage: { furniture_roomdeco: 1 } });
  const res = placeFurniture(st, {}, 'furniture_roomdeco', { x, y: platLineY(plat) });
  assert.equal(res.ok, true);
  assert.equal(applyUpgrade(res.item, '402', { labTier: 1 }).ok, true);
  moveFurniture(st, res.item.id, { x: res.item.x, y: res.item.y, plat });
  if (!facingRight) flipFurniture(st, res.item.id);
  return { st, item: res.item };
}

function makeRoomStreet(lines, barriers) {
  return { bounds: { l: 0, r: 1500, t: 0, b: 800 }, platforms: lines, barriers };
}

function stepMany(body, { lines, street, buff = NORMAL_BUFF, frames = 90, dir = 0 }) {
  const ground = (x, y, vy) => avatarGround(lines, x, y, vy, { fallback: FLOOR });
  let stallFrames = 0;
  for (let i = 0; i < frames; i += 1) {
    steerBody(body, dir, buff);
    stepAvatar(body, { buff, platforms: lines, barriers: barriersScreen(street), worldW: 1500, ground });
    if (i < 40 && dir !== 0 && Math.sign(body.vx) !== dir && Math.abs(body.vx) <= 0.1) stallFrames += 1;
  }
  return { body, stallFrames };
}

describe('Call 2 (#1346): Floor Hurdle (furniture_roomdeco:402) jumpable barrier + flat top', () => {
  it('overrides 402 with a single flat one-way top platform (zero steep-slope lines) and a solid barrier', () => {
    assert.ok(FURNITURE_PLAT_OVERRIDES['furniture_roomdeco:402']);
    assert.ok(FURNITURE_BARRIERS['furniture_roomdeco:402']);
    const plats = piecePlatRows('furniture_roomdeco', '402');
    assert.equal(plats.length, 1);
    const [[x1, y1, x2, y2]] = plats;
    assert.equal(y1, y2, 'flat horizontal top bar');
    assert.ok(x2 > x1, 'positive top span');

    const walls = pieceBarrierRows('furniture_roomdeco', '402');
    assert.equal(walls.length, 2);
    assert.deepEqual(walls.map((w) => [w.x, w.pc_perm]), [[-30, -1], [64, 1]], 'two outward-facing outer barriers');

    const { st } = placeHurdle('front');
    const lines = furniturePlatforms(st, 0);
    assert.equal(lines.length, 1);
    assert.equal(lines[0].y1, lines[0].y2);
    assert.equal(lines[0].pc_perm, -1, 'one-way top platform');
    assert.equal(isSteepSide(lines[0]), false, 'zero steep-slope lines');

    const barriers = furnitureBarriers(st, 0);
    assert.equal(barriers.length, 2, 'two outward-facing outer barriers');
    assert.equal(isFurnitureBarrier(barriers[0]), true);
    assert.equal(isFurnitureBarrier(barriers[1]), true);
    assert.equal(barriers[0].x, 570, 'left outer barrier at pieceX - 30');
    assert.equal(barriers[0].pc_perm, -1, 'left barrier blocks walking right');
    assert.equal(barriers[1].x, 664, 'right outer barrier at pieceX + 64');
    assert.equal(barriers[1].pc_perm, 1, 'right barrier blocks walking left');
    assert.equal(barriers[0].y, lines[0].y1, 'barrier top aligns with flat top bar');
    assert.ok(barriers[0].y + barriers[0].h >= FLOOR, 'barrier reaches down to floor');
  });

  for (const plat of ['front', 'chair', 'bookshelf']) {
    for (const facingRight of [true, false]) {
      it(`blocks walking L->R & R->L, clears smoothly jumping L->R & R->L, and stands on top (${plat}, facingRight=${facingRight})`, () => {
        const { st } = placeHurdle(plat, { x: 600, facingRight });
        const lines = housePlatforms(ROOM, 0, 1500, st);
        const barriers = houseBarriers(ROOM, 0, st);
        const street = makeRoomStreet(lines, barriers);
        const walls = barriersScreen(street).slice().sort((a, b) => a.x - b.x);
        const [leftWall, rightWall] = walls;
        const [top] = furniturePlatforms(st, 0);
        assert.ok(leftWall && rightWall && top);
        assert.equal(leftWall.fromLeft, true);
        assert.equal(leftWall.fromRight, false);
        assert.equal(rightWall.fromRight, true);
        assert.equal(rightWall.fromLeft, false);

        // Walk L -> R stops cleanly outside left upright
        const wLR = { x: 400, y: FLOOR, vx: 0, vy: 0, onGround: true };
        stepMany(wLR, { lines, street, frames: 100, dir: 1 });
        assert.ok(wLR.x <= leftWall.x, `walk L->R blocked at ${wLR.x} <= ${leftWall.x}`);

        // Walk R -> L stops cleanly outside right upright
        const wRL = { x: 850, y: FLOOR, vx: 0, vy: 0, onGround: true };
        stepMany(wRL, { lines, street, frames: 100, dir: -1 });
        assert.ok(wRL.x >= rightWall.x, `walk R->L blocked at ${wRL.x} >= ${rightWall.x}`);

        // An avatar starting inside the hurdle can walk freely out in either direction (never trapped)
        const midInside = Math.round((leftWall.x + rightWall.x) / 2);
        const escR = { x: midInside, y: FLOOR, vx: 0, vy: 0, onGround: true };
        stepMany(escR, { lines, street, frames: 40, dir: 1 });
        assert.ok(escR.x > rightWall.x + 20, `can walk out right from inside (x=${escR.x})`);
        const escL = { x: midInside, y: FLOOR, vx: 0, vy: 0, onGround: true };
        stepMany(escL, { lines, street, frames: 40, dir: -1 });
        assert.ok(escL.x < leftWall.x - 20, `can walk out left from inside (x=${escL.x})`);

        // Running jump L -> R clears cleanly with zero hesitation
        const jLR = { x: leftWall.x - 110, y: FLOOR, vx: WALK_MAX, vy: JUMP_SPEED, onGround: false };
        const resLR = stepMany(jLR, { lines, street, frames: 90, dir: 1 });
        assert.ok(jLR.x > rightWall.x + 20, `jump L->R cleared hurdle (x=${jLR.x})`);
        assert.equal(resLR.stallFrames, 0, 'zero hesitation jumping L->R');

        // Running jump R -> L clears cleanly with zero hesitation
        const jRL = { x: rightWall.x + 110, y: FLOOR, vx: -WALK_MAX, vy: JUMP_SPEED, onGround: false };
        const resRL = stepMany(jRL, { lines, street, frames: 90, dir: -1 });
        assert.ok(jRL.x < leftWall.x - 20, `jump R->L cleared hurdle (x=${jRL.x})`);
        assert.equal(resRL.stallFrames, 0, 'zero hesitation jumping R->L');

        // Standing jump right against the outer left bar clears cleanly
        const sj = { x: leftWall.x - 1, y: FLOOR, vx: 0, vy: JUMP_SPEED, onGround: false };
        stepMany(sj, { lines, street, frames: 100, dir: 1 });
        assert.ok(sj.x > rightWall.x + 10, `standing jump cleared hurdle (x=${sj.x})`);

        // Jump straight onto the top bar and stand on it
        const midX = Math.round((top.x1 + top.x2) / 2);
        const onTop = { x: midX, y: FLOOR, vx: 0, vy: JUMP_SPEED, onGround: false };
        stepMany(onTop, { lines, street, frames: 120, dir: 0 });
        assert.equal(onTop.onGround, true);
        assert.equal(Math.round(onTop.y), top.y1, 'can stand cleanly on top of the bar');

        // Walking across the bar top passes freely over the barrier in both directions
        stepMany(onTop, { lines, street, frames: 40, dir: 1 });
        assert.ok(onTop.x > rightWall.x + 10 && onTop.y === FLOOR, 'walked smoothly off the right end of the bar');
      });
    }
  }

  it('front-band Floor Hurdle clears cleanly even with a level-0 jump (jump 0.7105)', () => {
    const { st } = placeHurdle('front', { x: 600 });
    const lines = housePlatforms(ROOM, 0, 1500, st);
    const barriers = houseBarriers(ROOM, 0, st);
    const street = makeRoomStreet(lines, barriers);
    const [leftWall, rightWall] = barriersScreen(street).slice().sort((a, b) => a.x - b.x);
    const lowBuff = { ...NORMAL_BUFF, jump: 0.7105 };

    const jLR = { x: leftWall.x - 95, y: FLOOR, vx: WALK_MAX, vy: JUMP_SPEED * 0.7105, onGround: false };
    const rLR = stepMany(jLR, { lines, street, buff: lowBuff, frames: 90, dir: 1 });
    assert.ok(jLR.x > rightWall.x + 10);
    assert.equal(rLR.stallFrames, 0);

    const jRL = { x: rightWall.x + 95, y: FLOOR, vx: -WALK_MAX, vy: JUMP_SPEED * 0.7105, onGround: false };
    const rRL = stepMany(jRL, { lines, street, buff: lowBuff, frames: 90, dir: -1 });
    assert.ok(jRL.x < leftWall.x - 10);
    assert.equal(rRL.stallFrames, 0);
  });

  it('refreshFurnitureBarriers updates barriers in place and invalidates barriersScreen cache on move/flip/pickup', () => {
    const { st, item } = placeHurdle('front', { x: 400 });
    const lines = housePlatforms(ROOM, 0, 1500, st);
    const barriers = houseBarriers(ROOM, 0, st);
    const street = makeRoomStreet(lines, barriers);

    assert.deepEqual(barriersScreen(street).map((w) => w.x), [370, 464]);

    // Move hurdle in place (same array length, same pc_perm) -> cache must reflect new x!
    moveFurniture(st, item.id, { x: 700, y: item.y, plat: 'front' });
    refreshFurnitureLines(lines, st, 0);
    refreshFurnitureBarriers(barriers, st, 0);
    assert.deepEqual(barriersScreen(street).map((w) => w.x), [670, 764]);

    // Flip hurdle -> barriers mirror about x=700 to [730 (fromRight), 636 (fromLeft)]
    flipFurniture(st, item.id);
    refreshFurnitureLines(lines, st, 0);
    refreshFurnitureBarriers(barriers, st, 0);
    const flipped = barriersScreen(street);
    assert.deepEqual(flipped.map((w) => w.x), [730, 636]);
    assert.equal(flipped[0].fromRight, true);
    assert.equal(flipped[0].fromLeft, false);
    assert.equal(flipped[1].fromLeft, true);
    assert.equal(flipped[1].fromRight, false);

    // Pick up -> barriers removed cleanly
    pickUpFurniture(st, item.id);
    refreshFurnitureLines(lines, st, 0);
    refreshFurnitureBarriers(barriers, st, 0);
    assert.equal(barriersScreen(street).length, 0);
  });

  it('Floor Hurdle dynamically flips depth across its bar: behind on left, in front on right or above, mirrored when flipped', () => {
    const { item } = placeHurdle('front', { x: 600, facingRight: true });
    assert.equal(hasDynamicFurnitureDepth(item), true);
    const barY = item.y - 72;
    // Facing right (splitX = 620): left/behind -> hurdle draws in front; right/camera-facing -> avatar draws in front
    assert.equal(furnitureDepthFront(item, 619, FLOOR, 0), true);
    assert.equal(furnitureDepthFront(item, 620, FLOOR, 0), true);
    assert.equal(furnitureDepthFront(item, 621, FLOOR, 0), false);
    // Standing on top or jumping over the bar -> avatar draws in front
    assert.equal(furnitureDepthFront(item, 600, barY, 0), false);
    assert.equal(furnitureDepthFront(item, 600, barY - 20, 0), false);
    // Flipped facing left (splitX = 580): right/behind -> front; left/camera-facing -> back
    const { item: flipped } = placeHurdle('front', { x: 600, facingRight: false });
    assert.equal(furnitureDepthFront(flipped, 581, FLOOR, 0), true);
    assert.equal(furnitureDepthFront(flipped, 579, FLOOR, 0), false);
    assert.equal(furnitureDepthFront(flipped, 600, barY, 0), false);
    // Plain piece without dynamic depth returns null
    const st2 = createHomeDecorState({ storage: { furniture_roomdeco: 1 } });
    const plain = placeFurniture(st2, {}, 'furniture_roomdeco', { x: 400 }).item;
    assert.equal(hasDynamicFurnitureDepth(plain), false);
    assert.equal(furnitureDepthFront(plain, 400, FLOOR, 0), null);
  });

  it('Floor Hurdle is an outdoor-ready yard item with working barrier, top bar, and 3D depth in house & treehouse yards', async () => {
    const { goesOutdoors, outdoorStyle, yardSpan } = await import('../public/js/home-campfire.js?v=b862b70d');
    assert.equal(outdoorStyle('furniture_roomdeco', '402'), true);
    assert.equal(goesOutdoors('furniture_roomdeco', '402'), true);
    // Hanging treehouse yard at y=960 (below INTERIOR.floorY=620), x0=1800
    const yard = yardSpan({ left: 0, right: 1700, y: 960 }, 1800);
    const st = createHomeDecorState({ storage: { furniture_roomdeco: 1 }, styles: { furniture_roomdeco: [{ upgradeId: '402' }] } });
    const placed = placeFurniture(st, {}, 'furniture_roomdeco', { x: -500, y: 960, yard }, { from: 'storage', upgradeId: '402' });
    assert.equal(placed.ok, true);
    assert.equal(placed.item.yard, true);
    const barriers = furnitureBarriers(st, 1800, FLOOR);
    assert.equal(barriers.length, 2);
    assert.equal(barriers[0].x, 1800 + placed.item.x - 30);
    assert.equal(barriers[1].x, 1800 + placed.item.x + 64);
    assert.ok(barriers[0].y + barriers[0].h >= 960, 'yard hurdle barrier reaches down to treehouse yard floor');
    const plats = furniturePlatforms(st, 1800);
    assert.equal(plats.length, 1);
    assert.equal(plats[0].y1, placed.item.y - 72);
    assert.equal(hasDynamicFurnitureDepth(placed.item), true);
    const splitX = 1800 + placed.item.x + 20;
    assert.equal(furnitureDepthFront(placed.item, splitX - 1, 960, 1800), true);
    assert.equal(furnitureDepthFront(placed.item, splitX + 1, 960, 1800), false);
    assert.equal(furnitureDepthFront(placed.item, splitX, placed.item.y - 72, 1800), false);
  });

  it('visitorHomeScene carries the owner\'s Floor Hurdle barrier and flat top platform', () => {
    const base = { PIXI: pixi, entityLayer: new Display(), fxLayer: new Display(), spawnGarden: () => null };
    const eng = new Proxy(base, {
      get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' || String(k).startsWith('spawn') ? undefined : new Display()),
    });
    const view = {
      owner: { id: 9, name: 'Hurdler' },
      home: { style: 'meadow' },
      homes: {
        cult: { items: [] },
        backYard: { items: [] },
        decor: {
          wallSegments: 9,
          placed: [{ id: 1, classTsid: 'furniture_roomdeco', slot: 'floor', x: 500, y: 654, facingRight: true, z: 1, plat: 'front', upgradeId: '402' }],
        },
      },
    };
    const scene = visitorHomeScene(eng, view, 'interior');
    const hurdleWalls = (scene.background?.barriers || []).filter(isFurnitureBarrier);
    assert.equal(hurdleWalls.length, 2);
    assert.deepEqual(hurdleWalls.map((w) => w.pc_perm), [-1, 1]);
  });
});

describe('Call 3 (#1340 / I494): DO NOT PRESS button triggers 15s Toxic Moon low gravity in The Testers Lab', () => {
  it('matches Toxic Moon (GDOBUP8IR8E2IPH.json) exact physics multipliers and has dash-free copy', () => {
    assert.equal(TESTER_LAB_LOW_GRAVITY_MS, 15_000);
    const moonStreet = JSON.parse(readFileSync(join(root, 'public/assets/streets/GDOBUP8IR8E2IPH.json'), 'utf8'));
    const expected = physicsMultipliers(moonStreet.physics.setting);
    assert.equal(TESTER_LAB_LOW_GRAVITY_SETTING.gravity, 346);
    assert.equal(TESTER_LAB_LOW_GRAVITY_SETTING.vy_jump, -332);
    assert.equal(TESTER_LAB_LOW_GRAVITY_SETTING.vx_max, 292);
    assert.equal(TESTER_LAB_LOW_GRAVITY_PHYSICS.gravity, expected.gravity);
    assert.equal(TESTER_LAB_LOW_GRAVITY_PHYSICS.jump, expected.jump);
    assert.equal(TESTER_LAB_LOW_GRAVITY_PHYSICS.speed, expected.speed);
    assert.equal(TESTER_LAB_LOW_GRAVITY_PHYSICS.airAccel, expected.airAccel);
    assert.equal(TESTER_LAB_LOW_GRAVITY_PHYSICS.airFriction, expected.airFriction);
    assert.equal(TESTER_LAB_LOW_GRAVITY_PHYSICS.jetpack, false);

    assert.doesNotMatch(TESTER_LAB_TEXT.lowGravityStarted, /[—–]/);
    assert.doesNotMatch(TESTER_LAB_TEXT.lowGravityEnded, /[—–]/);
  });

  it('pressing the Lab desk button activates 15s Toxic Moon low gravity, then expires cleanly after 15s', () => {
    testerLabFeature._reset();
    const toasts = [];
    const data = {};
    const engine = {
      mode: 'solo',
      streetTsid: TESTER_LAB_TSID,
      param: (k) => (k === 'qa' ? 'testerlab' : null),
      toast(msg) { toasts.push(msg); },
      pushActivity() {},
      playSound() {},
      floatText() {},
      setData(k, v) { data[k] = v; },
    };

    assert.equal(testerLabFeature.physics(engine), null, 'normal gravity before press');
    const before = Date.now();
    const handled = testerLabFeature.runVerb({ classId: 'tester_lab_button' }, 'press', engine);
    assert.equal(handled, true);

    const until = testerLabFeature._state().lowGravityUntil;
    assert.ok(until >= before + TESTER_LAB_LOW_GRAVITY_MS && until <= Date.now() + TESTER_LAB_LOW_GRAVITY_MS + 100);
    assert.equal(data.testerLabLowGravity, '1');
    assert.ok(toasts.some((t) => t.includes(TESTER_LAB_TEXT.lowGravityStarted) && !/[—–]/.test(t)));

    // Active before 15s elapse
    const activePhys = testerLabFeature.physics(engine, until - 1);
    assert.deepEqual(activePhys, TESTER_LAB_LOW_GRAVITY_PHYSICS);

    // Inactive once 15s have elapsed
    assert.equal(testerLabFeature.physics(engine, until), null);

    // Tick at expiry resets state & announces return to normal gravity
    testerLabFeature.onTick(16, until, engine);
    assert.equal(testerLabFeature._state().lowGravityUntil, 0);
    assert.equal(data.testerLabLowGravity, '');
    assert.ok(toasts.includes(TESTER_LAB_TEXT.lowGravityEnded));
  });

  it('clears low gravity immediately when leaving The Testers Lab (street enter, scene enter, street clear, Weird Door, leave)', async () => {
    const mkEngine = () => ({
      mode: 'solo',
      streetTsid: TESTER_LAB_TSID,
      param: (k) => (k === 'qa' ? 'testerlab' : null),
      toast() {},
      pushActivity() {},
      playSound() {},
      floatText() {},
      setData() {},
      save() {},
      async enter(tsid) {
        this.streetTsid = tsid;
        return true;
      },
    });

    // 1. Entering another street clears it
    testerLabFeature._reset();
    let e = mkEngine();
    testerLabFeature.runVerb({ classId: 'tester_lab_button' }, 'press', e);
    assert.ok(testerLabFeature.physics(e));
    e.streetTsid = 'GLI2V0UN7RD1T2J';
    assert.equal(testerLabFeature.physics(e), null, 'physics immediately null outside Lab');
    testerLabFeature.onStreetEnter({ tsid: 'GLI2V0UN7RD1T2J' }, e);
    assert.equal(testerLabFeature._state().lowGravityUntil, 0);

    // 2. onSceneEnter clears it
    testerLabFeature._reset();
    e = mkEngine();
    testerLabFeature.runVerb({ classId: 'tester_lab_button' }, 'press', e);
    testerLabFeature.onSceneEnter(e);
    assert.equal(testerLabFeature._state().lowGravityUntil, 0);

    // 3. onStreetClear clears it
    testerLabFeature._reset();
    e = mkEngine();
    testerLabFeature.runVerb({ classId: 'tester_lab_button' }, 'press', e);
    testerLabFeature.onStreetClear(e);
    assert.equal(testerLabFeature._state().lowGravityUntil, 0);

    // 4. Weird Door clears it
    testerLabFeature._reset();
    e = mkEngine();
    testerLabFeature.runVerb({ classId: 'tester_lab_button' }, 'press', e);
    assert.equal(await enterWeirdRoom(e, 'GNV1T7PCUM53T25'), true);
    assert.equal(testerLabFeature._state().lowGravityUntil, 0);

    // 5. leaveTesterLab clears it
    testerLabFeature._reset();
    e = mkEngine();
    testerLabFeature.runVerb({ classId: 'tester_lab_button' }, 'press', e);
    assert.equal(await leaveTesterLab(e), true);
    assert.equal(testerLabFeature._state().lowGravityUntil, 0);
  });

  it('online msg:lab_button broadcast triggers low gravity for everyone in LAB_TESTERS (handling server count field)', () => {
    testerLabFeature._reset();
    const listeners = {};
    const fakeClient = {
      me: { id: 1 },
      send() { return true; },
      on(ev, fn) { listeners[ev] = fn; return () => {}; },
    };
    const toasts = [];
    const engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: TESTER_LAB_TSID,
      query: (k) => (k === 'realtimeClient' ? fakeClient : null),
      toast(msg) { toasts.push(msg); },
      pushActivity() {},
      playSound() {},
      floatText() {},
      setData() {},
    };
    // Hook up realtime listeners via onTick
    testerLabFeature.onTick(16, Date.now(), engine);
    assert.equal(typeof listeners['msg:lab_button'], 'function');

    // Simulate server broadcast from another player in LAB_TESTERS
    listeners['msg:lab_button']({ by: 'Dr Flavius', count: 7, gag: 6 });
    assert.equal(testerLabFeature._state().buttonCount, 7);
    assert.deepEqual(testerLabFeature.physics(engine), TESTER_LAB_LOW_GRAVITY_PHYSICS);
    assert.ok(toasts.some((t) => t.includes('Dr Flavius') && t.includes('#7') && t.includes(TESTER_LAB_TEXT.lowGravityStarted)));
  });

  it('pocket depression_button keepsake triggers low gravity inside The Testers Lab and stays gag-only outside', () => {
    testerLabFeature._reset();
    itemVerbsMoreFeature._reset();
    const mkPackEngine = (streetTsid) => ({
      mode: 'solo',
      streetTsid,
      inv: { depression_button: 1 },
      pc: { xp: 100, mood: 80, energy: 80 },
      player: { x: 400, y: 500 },
      query(hook, eng) {
        if (hook === 'testerLabLowGravityStart') return testerLabFeature.testerLabLowGravityStart(eng);
        return null;
      },
      toast() {},
      pushActivity() {},
      playSound() {},
      floatText() {},
      updateHud() {},
      refreshPack() {},
      save() {},
      achievement() {},
      setData() {},
    });

    // Outside Lab: no low gravity
    const outside = mkPackEngine('GLI2V0UN7RD1T2J');
    const rOut = runMoreVerb(outside, 'depression_button', 'press', { rng: () => 0 });
    assert.equal(rOut.ok, true);
    assert.equal(rOut.message.includes(TESTER_LAB_TEXT.lowGravityStarted), false);
    assert.equal(testerLabFeature._state().lowGravityUntil, 0);

    // Inside Lab: activates 15s Toxic Moon low gravity
    const inside = mkPackEngine(TESTER_LAB_TSID);
    const rIn = runMoreVerb(inside, 'depression_button', 'press', { rng: () => 0 });
    assert.equal(rIn.ok, true);
    assert.equal(rIn.message.includes(TESTER_LAB_TEXT.lowGravityStarted), true);
    assert.deepEqual(testerLabFeature.physics(inside), TESTER_LAB_LOW_GRAVITY_PHYSICS);
  });
});

describe('Call 4 (Dr Flavius): ALL Lab-unlocked hidden furniture styles are free (0 currants)', () => {
  it('makes every one of the 46 Lab-unlocked hidden styles (T1-T4) cost 0 currants in listUpgrades, saveButtonText, and applyUpgrade', () => {
    let checked = 0;
    for (const [cls, def] of Object.entries(FURNITURE_UPGRADES)) {
      const piece = { id: 1, classTsid: cls, upgradeId: '', upgradeHistory: [] };
      const list = listUpgrades(piece, cls, { labTier: 5 });
      for (const [id, row] of Object.entries(def.upgrades)) {
        if (!row.art || row.visible) continue;
        checked += 1;
        const opt = list.find((o) => o.id === id);
        assert.ok(opt, `expected hidden Lab style ${cls}:${id} in T5 list`);
        assert.equal(opt.labOnly, true, `${cls}:${id} marked labOnly`);
        assert.ok(opt.labTier >= 1 && opt.labTier <= 4, `${cls}:${id} has labTier 1..4`);
        assert.equal(opt.credits, 0, `${cls}:${id} effective credits is 0`);
        assert.equal(opt.paid, false, `${cls}:${id} is not paid`);
        assert.equal(opt.currants, 0, `${cls}:${id} currants cost is 0`);
        assert.equal(opt.text, UPGRADE_TEXT.freeForEveryone, `${cls}:${id} label is Free for everyone`);

        const btn = saveButtonText(piece, opt, { currants: 0 });
        assert.deepEqual(btn, { text: UPGRADE_TEXT.changeFree, disabled: false }, `${cls}:${id} save button is free with 0 currants`);

        const fresh = { id: 2, classTsid: cls, upgradeId: '', upgradeHistory: [] };
        const applied = applyUpgrade(fresh, id, { baseLabel: cls, currants: 0, labTier: 5 });
        assert.equal(applied.ok, true, `${cls}:${id} applies with 0 currants`);
        assert.equal(applied.cost, 0, `${cls}:${id} charges 0 currants`);
        assert.equal(fresh.upgradeId, id);
      }
    }
    assert.equal(checked, 46, 'verified all 46 Lab-unlocked hidden styles (21 catalog + 25 extra CC0)');
  });

  it('spot-checks Tier 2 hidden styles that previously charged 15,000-25,000 currants (Cactus Chair, Ro0k Nest Bed, Rug of Spikes)', () => {
    for (const [cls, id] of [
      ['furniture_chair', '5'],
      ['furniture_chair', '110'],
      ['furniture_bed', '106'],
      ['furniture_coffeetable', '107'],
      ['furniture_rug', '412'],
      ['furniture_walllamp', '125'],
    ]) {
      const piece = { id: 1, classTsid: cls, upgradeId: '', upgradeHistory: [] };
      const res = applyUpgrade(piece, id, { baseLabel: cls, currants: 0, labTier: 2 });
      assert.equal(res.ok, true, `${cls}:${id} unlocked at T2 with 0 currants`);
      assert.equal(res.cost, 0);
    }
  });

  it('leaves normal visible catalog styles completely untouched', () => {
    const chair = { id: 1, classTsid: 'furniture_chair', upgradeId: '', upgradeHistory: [] };
    const list = listUpgrades(chair, 'Chair', { labTier: 5 });
    const crab = list.find((o) => o.id === '112');
    assert.equal(crab.paid, true);
    assert.equal(crab.currants, 25_000);
    assert.equal(crab.text, '25,000 currants');
    assert.equal(saveButtonText(chair, crab, { currants: 0 }).disabled, true);
    assert.equal(applyUpgrade(chair, '112', { baseLabel: 'Chair', currants: 0, labTier: 5 }).reason, 'currants');

    // Defensive check on saveButtonText for a direct labTier option
    const directBtn = saveButtonText(chair, { id: '5', paid: true, credits: 15, labTier: 2 }, { currants: 0 });
    assert.deepEqual(directBtn, { text: UPGRADE_TEXT.changeFree, disabled: false });
  });
});
