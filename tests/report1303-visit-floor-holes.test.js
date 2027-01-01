/**
 * Report #1303: Manhole (furniture_rug style 353) and Shortcut to Urth (style 310)
 * on an upper floor of a visited house drop visitors through to the floor below at
 * the same room x, matching the owner's stepHoleFall in homes-feature.js.
 *
 * Run: node --test tests/report1303-visit-floor-holes.test.js
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
const body = new FakeEl('body');
globalThis.document = {
  baseURI: 'https://groddle.localhost/',
  createElement: (t) => new FakeEl(t),
  createTextNode: (t) => ({ text: t }),
  head: new FakeEl('head'),
  body,
  getElementById: () => null,
  querySelector: () => null,
};

const { visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=8339dc9d');
const { neighboursMpFeature } = await import('../public/js/features/neighbours-mp-feature.js?v=c5a45087');
const { FALL_ARRIVE_ABOVE } = await import('../public/js/home-floor-holes.js?v=8091c12f');
const { INTERIOR } = await import('../public/js/home-decor.js?v=4a327967');
const { NORMAL_BUFF, avatarGround, stepAvatar } = await import('../public/js/avatar-step.js?v=69c3b8bb');

const FLOOR = INTERIOR.floorY;

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

/** A visited 3-floor house with a Manhole on floor 2, a Shortcut to Urth on floor 1, and a Manhole on the ground floor. */
const VIEW = {
  owner: { id: 7, name: 'Ada' },
  home: { owned: true, style: 'meadow' },
  key: true,
  inside: true,
  pass: { token: 'pass.sig', expiresIn: 1800 },
  homes: {
    cult: { items: [] },
    backYard: { items: [] },
    decor: {
      wallSegments: 9,
      placed: [
        { id: 3, classTsid: 'furniture_door', slot: 'floor', x: 300, y: FLOOR, facingRight: true, z: 1, on: null },
        { id: 4, classTsid: 'furniture_rug', upgradeId: 353, slot: 'floor', x: 760, y: FLOOR, facingRight: true, z: 2, on: null },
      ],
    },
    floors: {
      upper: [
        {
          placed: [
            { id: 11, classTsid: 'furniture_door', slot: 'floor', x: 300, y: FLOOR, facingRight: true, z: 1, on: null },
            { id: 12, classTsid: 'furniture_door', slot: 'floor', x: 450, y: FLOOR, facingRight: true, z: 2, on: null },
            { id: 13, classTsid: 'furniture_rug', upgradeId: 310, slot: 'floor', x: 1050, y: FLOOR, facingRight: true, z: 3, on: null },
          ],
        },
        {
          placed: [
            { id: 21, classTsid: 'furniture_door', slot: 'floor', x: 450, y: FLOOR, facingRight: true, z: 1, on: null },
            { id: 22, classTsid: 'furniture_rug', upgradeId: 353, slot: 'floor', x: 760, y: FLOOR, facingRight: true, z: 2, on: null },
          ],
        },
      ],
      links: [
        { floor: 0, up: 3, down: 11, upX: 300, downX: 300 },
        { floor: 1, up: 12, down: 21, upX: 450, downX: 450 },
      ],
    },
  },
};

function sceneEngine() {
  const base = { PIXI: testPixi, entityLayer: new Display(), fxLayer: new Display(), spawnGarden: () => null };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' || String(k).startsWith('spawn') ? undefined : new Display()) });
}

describe('#1303 visited upper-floor holes (homes-feature visitorHomeScene)', () => {
  it('exposes floor holes on upper floors and none on the ground floor', () => {
    const eng = sceneEngine();
    const f2 = visitorHomeScene(eng, VIEW, 'interior', { floor: 2 });
    const f1 = visitorHomeScene(eng, VIEW, 'interior', { floor: 1 });
    const f0 = visitorHomeScene(eng, VIEW, 'interior', { floor: 0 });
    assert.equal(f2.holes.length, 1);
    assert.equal(f2.holes[0].upgradeId, 353);
    assert.equal(f1.holes.length, 1);
    assert.equal(f1.holes[0].upgradeId, 310);
    assert.deepEqual(f0.holes, []);
  });
});

describe('#1303 visitor falls through Manhole and Shortcut to Urth (neighbours-mp-feature)', () => {
  const before = { fetch: globalThis.fetch, boot: globalThis.GRODDLE_MP_BOOT, buddies: globalThis.groddleBuddies };
  const data = {};
  const scenes = [];
  const listeners = new Map();
  const client = {
    state: 'online',
    me: { id: 9, name: 'Bo' },
    on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
    send() { return true; },
  };
  let currentScene = null;
  const player = { x: 450, y: FLOOR, vx: 0, vy: 0, onGround: true };
  const engine = new Proxy({
    mode: 'multiplayer',
    get platforms() { return currentScene?.platforms || []; },
    started: true,
    streetTsid: 'GDOBRNDMU2V2Q34',
    player,
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    inv: {},
    query: (hook) => (hook === 'realtimeClient' ? client : null),
    homeContext: () => ({ inHome: false, room: 'street', owned: false, style: 'meadow' }),
    homeOwned: () => false,
    transientInstance: () => false,
    acting: () => false,
    setData(k, v) { data[k] = String(v); },
    toast() {},
    pushActivity() {},
    playSound() {},
    prompt() { return 'p1'; },
    removePrompt() {},
    enterScene(s) {
      currentScene = s;
      scenes.push(s);
      engine.streetTsid = s.tsid;
      player.x = s.spawn.x;
      player.y = s.spawn.y;
      player.vx = 0;
      player.vy = 0;
      player.onGround = true;
    },
    register: (t) => t,
    unregister() {},
    redrawDroppedStacks() {},
    param: () => null,
    save() {},
    streetSlot: () => ({}),
  }, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });

  globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
  globalThis.groddleBuddies = { list: { buddies: [] } };
  globalThis.fetch = async (url) => {
    const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '').split('?')[0];
    const ok = (out) => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => out });
    if (path === 'homes/7') return ok(VIEW);
    if (path === 'homes/visitors') return ok({ allow: false, can: { ok: true } });
    return ok({ given: [], received: [{ id: 7, name: 'Ada', at: '', place: 'house' }], hasHouse: true, hasApartment: false });
  };

  after(() => {
    globalThis.fetch = before.fetch;
    for (const [k, v] of [['GRODDLE_MP_BOOT', before.boot], ['groddleBuddies', before.buddies]]) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  /** Step one physics frame + neighboursMpFeature tick at wall time `now`. */
  let now = 1000;
  function stepFrame(vx = 0) {
    now += 1000 / 60;
    const plats = currentScene.platforms;
    const street = { bounds: { l: 0, r: currentScene.width, t: 0, b: currentScene.height } };
    player.vx = vx;
    stepAvatar(player, {
      dt: 1,
      buff: NORMAL_BUFF,
      platforms: plats,
      worldW: currentScene.width,
      worldH: currentScene.height,
      ground: (px, py, vy) => avatarGround(plats, px, py, vy, { street, fallback: FLOOR }),
    });
    neighboursMpFeature.onTick(1000 / 60, now, engine);
  }

  it('drops a visitor from floor 2 through a Manhole to floor 1, then through Shortcut to Urth to the ground floor, and never through the ground floor', async () => {
    neighboursMpFeature.onTick(16, now, engine);
    await new Promise((r) => setTimeout(r, 15));
    const session = globalThis.groddleNeighbours;
    const ok = await session.visitHome(7, { name: 'Ada', room: 'interior', floor: 2, summoned: true });
    assert.equal(ok, true);
    assert.equal(engine.streetTsid, 'MPH_7_IN2');
    assert.match(data.neighboursHoles, /^353:\d+-\d+$/);

    const [, x1Str, x2Str] = /^353:(\d+)-(\d+)$/.exec(data.neighboursHoles);
    const hole2 = { x1: Number(x1Str), x2: Number(x2Str) };

    // Standing still in the middle of the Manhole does not drop you.
    player.x = Math.round((hole2.x1 + hole2.x2) / 2);
    player.y = FLOOR;
    player.onGround = true;
    for (let i = 0; i < 10; i += 1) stepFrame(0);
    assert.equal(engine.streetTsid, 'MPH_7_IN2', 'standing still on a Manhole stays on floor 2');

    // Walking above the Manhole on a table (#772) does not drop you.
    player.x = hole2.x1 - 30;
    player.y = FLOOR - 50;
    player.onGround = true;
    neighboursMpFeature.onTick(16, (now += 16), engine);
    player.x = Math.round((hole2.x1 + hole2.x2) / 2);
    player.vx = 4;
    neighboursMpFeature.onTick(16, (now += 16), engine);
    assert.equal(engine.streetTsid, 'MPH_7_IN2', 'standing on furniture above the hole stays on floor 2');

    // Walk onto the Manhole from the left on the floor: cuts the line and drops to floor 1.
    player.x = hole2.x1 - 40;
    player.y = FLOOR;
    player.vx = 0;
    player.vy = 0;
    player.onGround = true;
    stepFrame(0);
    for (let i = 0; i < 120 && engine.streetTsid === 'MPH_7_IN2'; i += 1) {
      stepFrame(4.4);
      await Promise.resolve();
    }
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(engine.streetTsid, 'MPH_7_IN1', 'fell from floor 2 to floor 1');
    const fell2 = /^fell:2->1@(\d+)$/.exec(data.neighboursFallLast);
    assert.ok(fell2, `recorded fall (${data.neighboursFallLast})`);
    const land1 = Number(fell2[1]);
    assert.ok(land1 >= hole2.x1 - 10 && land1 <= hole2.x2 + 100, `landed near Manhole (${land1})`);
    // Arrived through floor 1's ceiling, still falling.
    assert.equal(player.y, FLOOR - FALL_ARRIVE_ABOVE);
    assert.ok(player.vy > 0 && player.onGround === false);
    assert.equal(player.x, land1);
    assert.match(data.neighboursHoles, /^310:\d+-\d+$/);

    // Let gravity land the visitor on floor 1.
    for (let i = 0; i < 120 && !player.onGround; i += 1) stepFrame(0);
    assert.equal(player.onGround, true);
    assert.equal(Math.round(player.y), FLOOR);

    // Now walk onto floor 1's Shortcut to Urth (310) and drop to the ground floor.
    const [, c1Str, c2Str] = /^310:(\d+)-(\d+)$/.exec(data.neighboursHoles);
    const hole1 = { x1: Number(c1Str), x2: Number(c2Str) };
    player.x = hole1.x1 - 40;
    player.y = FLOOR;
    player.onGround = true;
    stepFrame(0);
    for (let i = 0; i < 120 && engine.streetTsid === 'MPH_7_IN1'; i += 1) {
      stepFrame(4.4);
      await Promise.resolve();
    }
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(engine.streetTsid, 'MPH_7_IN', 'fell from floor 1 to ground floor');
    const fell1 = /^fell:1->0@(\d+)$/.exec(data.neighboursFallLast);
    assert.ok(fell1, `recorded ground fall (${data.neighboursFallLast})`);
    const land0 = Number(fell1[1]);
    // Ground floor adds the back yard's x0 (roomX) to room x.
    const roomX = session.visit.roomX;
    assert.ok(roomX > 0, `ground floor has a back yard offset (${roomX})`);
    assert.equal(player.x, roomX + land0, 'ground floor landing includes roomX');
    assert.equal(player.y, FLOOR - FALL_ARRIVE_ABOVE);
    assert.ok(player.vy > 0 && player.onGround === false);
    assert.equal(data.neighboursHoles, '', 'no floor holes on the ground floor');

    // Land on the ground floor and walk across its Manhole: never falls through the ground floor.
    for (let i = 0; i < 120 && !player.onGround; i += 1) stepFrame(0);
    assert.equal(player.onGround, true);
    player.x = roomX + 700;
    stepFrame(0);
    for (let i = 0; i < 40; i += 1) stepFrame(4.4);
    assert.equal(engine.streetTsid, 'MPH_7_IN');
    assert.equal(Math.round(player.y), FLOOR);
  });

  it('I745: up the hatch of the top floor, off the roof\'s left end and down into the back yard', async () => {
    const session = globalThis.groddleNeighbours;
    assert.equal(await session.visitHome(7, { name: 'Ada', room: 'interior', floor: 2, summoned: true }), true);
    const { roofY } = currentScene.background.room;
    assert.ok(Number.isFinite(roofY), 'the top floor stands its roof');
    neighboursMpFeature.runVerb({ classId: 'mp_home_house_hatch', featureId: 'neighbours-mp', sprite: { x: 525 } }, 'house_roof', engine);
    assert.deepEqual([engine.streetTsid, player.x, player.y], ['MPH_7_IN2', 525, roofY], 'on the roof, in the same room');
    const roofFrame = (vx) => {
      now += 1000 / 60;
      player.vx = vx;
      stepAvatar(player, { dt: 1, buff: NORMAL_BUFF, platforms: currentScene.platforms, worldW: currentScene.width, worldT: currentScene.background.worldTop, worldH: currentScene.height, ground: (px, py, vy) => avatarGround(currentScene.platforms, px, py, vy, { fallback: FLOOR }) });
      neighboursMpFeature.onTick(1000 / 60, now, engine);
    };
    for (let i = 0; i < 20; i += 1) roofFrame(0);
    assert.deepEqual([engine.streetTsid, player.y], ['MPH_7_IN2', roofY], 'standing there you stay');
    const seen = scenes.length;
    for (let i = 0; i < 300 && engine.streetTsid === 'MPH_7_IN2'; i += 1) {
      roofFrame(-4.4);
      await Promise.resolve();
    }
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(engine.streetTsid, 'MPH_7_IN', 'down on the ground floor');
    assert.equal(scenes.length, seen + 1, 'one trip');
    const { houseX, room } = currentScene.background;
    assert.ok(player.x < houseX - 20 && player.y < 200 && player.vy > 0 && !player.onGround, `falling into the yard (${player.x}, ${player.y})`);
    for (let i = 0; i < 200 && !player.onGround; i += 1) stepFrame(0);
    assert.equal(Math.round(player.y), room.groundY);
    assert.ok(player.x < houseX);
  });
});
