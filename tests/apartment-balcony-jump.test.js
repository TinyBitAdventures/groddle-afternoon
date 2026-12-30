/**
 * #854 (Austin 2026-12-01, a player's idea, then his rework): off the balcony, a small secret. On an
 * apartment's balcony (js/apartment.js) the top of its stone wall, under the log railing, is a ledge a
 * plain jump reaches; walk off its outer end and you fall into the open air past the balcony (the room
 * reaches out and down there), the camera following, and partway down the tower's own street takes
 * over at its lobby door's arrival point, where you land. No verb, tip or help points to it ("I want
 * players to actually discover the jump off, kinda like a mini easter egg"). The usual travel blocks
 * hold (back on the balcony); a visitor may fall too (the visit ends). js/balcony-jump.js,
 * features/balcony-jump-feature.js, homes-feature's apartmentBackground and keepInsideWalls, game.js's
 * scene world left.
 *
 * Run: node --test tests/apartment-balcony-jump.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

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
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
const read = (p) => readFileSync(join(root, 'public', p), 'utf8');

const { APARTMENT, apartmentCameraLeft, apartmentFloorLines, apartmentLedgeLines, apartmentLedgeY, apartmentOutside } = await import('../public/js/apartment.js?v=163ae23a');
const { TOWERS } = await import('../public/js/tower-floors.js?v=8126f02d');
const { QUARTERS } = await import('../public/js/quarter.js?v=212c234b');
const { homesFeature, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=08d62192');
const { applyStreetIndex } = await import('../public/js/street-loader.js?v=d2ec8002');
const { JUMP_SPEED, NORMAL_BUFF, avatarGround, stepAvatar, steerBody } = await import('../public/js/avatar-step.js?v=a8bbd053');
const jump = await import('../public/js/balcony-jump.js?v=ff03b951');
const { balconyJumpFeature, _balconyJumpState, _resetBalconyJump } = await import('../public/js/features/balcony-jump-feature.js?v=837d2aa3');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2
const SD2 = 'GNV6ECKIS2V26JU'; // Sabudana Drama Towers, floor 2 (floor 1 is kept for a coffee shop and sells nothing, Austin 2026-12-12)
const OPEN = QUARTERS.filter((q) => q.style === 'apartment').map((q) => TOWERS.find((t) => t.id === q.tower) || jump.towerOfFloor(q.blocks[0].tsid));
const A = APARTMENT;
/** High Jumper I (x0.907, 116 px): the jump most players have from the tutorial; High Jumper II is x1. */
const HIGH_JUMPER_1 = 0.907;

// The street loader reads the built street files (no fetch in Node): serve them from public/.
const fetchBefore = globalThis.fetch;
globalThis.fetch = async (url) => {
  const path = String(url).replace(/^https?:\/\/[^/]+\//, '').replace(/^\//, '').split('?')[0];
  try {
    return new Response(readFileSync(join(root, 'public', path), 'utf8'), { status: 200, headers: { 'content-type': 'application/json' } });
  } catch {
    return new Response('{}', { status: 404 });
  }
};
after(() => { globalThis.fetch = fetchBefore; });
applyStreetIndex(JSON.parse(read('assets/streets/index.json')));

function homeEngine(player = { x: 0, y: 620 }) {
  const registered = [];
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() {},
    setData() {},
    toast() {},
    playSound() {},
    pushActivity() {},
    inv: {},
    player,
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    homeOwned: () => true,
    register(t) { registered.push(t); return t; },
    unregister() {},
    query: () => null,
    streetSlot: () => ({}),
    homeTravel: () => Promise.resolve({ ok: true }),
    registered,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

/** The faller: in an apartment of `hall` (the features' answer), travel logged, the travel gate answering `gate`. */
function fallEngine({ gate = null, visit = false, hall = GT2, param = () => null } = {}) {
  const log = { sounds: [], enters: [], data: {}, toasts: [], emotions: [], gates: [], visits: [], activity: [], saves: 0 };
  const engine = {
    log,
    mode: visit ? 'multiplayer' : 'solo',
    player: { x: 300, y: 650, vx: 0, vy: 0, onGround: true },
    streetTsid: 'RH_HOME_APT',
    inApartment: true,
    param,
    setData: (k, v) => { log.data[k] = v; },
    toast: (t) => log.toasts.push(t),
    pushActivity: (t) => log.activity.push(t),
    save: () => { log.saves += 1; },
    snapCamera() {},
    playSound: (k) => log.sounds.push(k),
    playEmotion: (e) => log.emotions.push(e),
    travelGate: (tsid, meta) => { log.gates.push([tsid, meta]); return gate; },
    enter: async (tsid, opts) => { log.enters.push([tsid, opts]); engine.streetTsid = tsid; engine.inApartment = false; return true; },
    query: (hook, ...args) => {
      if (hook === 'apartmentHallHere') return engine.inApartment ? hall : null;
      if (hook === 'apartmentVisitLeave' && visit) { log.visits.push(args[0]); engine.streetTsid = args[0].tsid; engine.inApartment = false; return Promise.resolve(true); }
      return null;
    },
  };
  return engine;
}

const waitFor = async (fn, ms = 2000) => {
  const end = Date.now() + ms;
  while (!fn()) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 10));
  }
};
const tick = (engine) => balconyJumpFeature.onTick(16, Date.now(), engine);

beforeEach(() => _resetBalconyJump());

describe('#854 where the fall lands: the tower\'s own street, at its lobby door\'s arrival point', () => {
  it('found from each open tower\'s lobby door out (Gregarious Grange 4513, 940; Sabudana Drama 4000, 866; Froughtful Fen 1222, 409; each later Bottletree at its own balcony)', () => {
    const want = {
      gregarious: { tsid: 'GLI32G3NUTD100I', label: 'Gregarious Grange', x: 4513, y: 940 },
      sabudana: { tsid: 'GHV2SQS7ENA25BL', label: 'Sabudana Drama', x: 4000, y: 866 },
      egret: { tsid: 'GA9I4JIPBE92B8M', label: 'Egret Taun', x: 4103, y: 948 },
      froughtful: { tsid: 'GTJ103U2KJK1BLG', label: 'Froughtful Fen', x: 1222, y: 409 },
      amerran: { tsid: 'GTJ11HQLJUV1R15', label: 'Amerran Huddles', x: 4495, y: 523 },
      oulanka: { tsid: 'GIF10O20NQU1B2P', label: 'Oulanka End', x: 1360, y: 837 },
      coci: { tsid: 'GA9QOQAL96A2L2K', label: 'Coci Muttah', x: 3805, y: 437 },
    };
    for (const t of OPEN) {
      const exit = jump.towerStreetExit(street(t.lobby), t);
      assert.deepEqual(exit, want[t.id], t.id);
      if (t.basement) assert.notEqual(exit.tsid.slice(1), t.basement.slice(1));
      for (const f of t.floors) assert.equal(jump.towerOfFloor(f.tsid)?.id, t.id);
    }
    assert.equal(jump.towerOfFloor('GQF0100000001')?.id, 'froughtful');
    assert.equal(jump.towerOfFloor('GLI32G3NUTD100I'), null, 'a street is no floor');
  });

  it('the street\'s half of the fall: a short drop onto its floor, no other floor in between (every open tower)', () => {
    for (const t of OPEN) {
      const exit = jump.towerStreetExit(street(t.lobby), t);
      const land = jump.jumpLanding(exit);
      assert.equal(land.spawnX, exit.x);
      assert.equal(land.spawnY, exit.y - jump.BALCONY_JUMP.drop);
      const s = street(exit.tsid);
      const wx = exit.x + s.bounds.l;
      const yAt = (p) => p.y1 + (p.y2 - p.y1) * ((wx - p.x1) / ((p.x2 - p.x1) || 1));
      const under = s.platforms.filter((p) => Math.min(p.x1, p.x2) <= wx && wx <= Math.max(p.x1, p.x2) && p.pc_perm !== 0).map((p) => yAt(p) - s.bounds.t);
      assert.ok(under.some((y) => Math.abs(y - exit.y) <= 2), `${t.id}: a floor at the arrival point`);
      assert.deepEqual(under.filter((y) => y > land.spawnY && y < exit.y - 2), [], `${t.id}: nothing to land on before the street`);
    }
  });
});

describe('#854 the ledge and the open air', () => {
  const plats = [...apartmentFloorLines(620), ...apartmentLedgeLines()];
  const worldH = A.height + A.air.depth;
  const ground = (x, y, vy) => avatarGround(plats, x, y, vy, { bottom: worldH });
  const step = (body, dir) => {
    steerBody(body, dir, NORMAL_BUFF);
    stepAvatar(body, { platforms: plats, worldW: A.width, worldL: A.air.left, worldH, ground });
  };

  it('a plain jump from the balcony (High Jumper I, 116 px) lands on the ledge; walking on, off its end and down into the open air', () => {
    const body = { x: A.walkLeft + 10, y: A.balcony.y, vx: 0, vy: 0, onGround: true };
    // Up, steering toward the outer end, as a player holds left and jumps.
    body.vy = JUMP_SPEED * HIGH_JUMPER_1;
    body.onGround = false;
    let frames = 0;
    do { step(body, -1); frames += 1; } while (!body.onGround && frames < 120);
    assert.ok(body.onGround, 'landed');
    assert.ok(Math.abs(body.y - apartmentLedgeY(body.x)) < 1, `on the ledge (${Math.round(body.x)}, ${Math.round(body.y)})`);
    assert.ok(body.y < A.balcony.y - 60, 'well over the balcony floor');
    assert.equal(apartmentOutside(body), true, 'out on the ledge');
    // Walking on to the outer end and off it.
    let off = 0;
    while (body.x >= A.ledge[0][0] && off < 400) { step(body, -1); off += 1; }
    assert.ok(body.x < A.ledge[0][0], 'past its outer end');
    // Down: nothing under the open air, so the fall goes on past the hand-over line, about a second.
    let fall = 0;
    while (!jump.fallenOffBalcony(body) && fall < 240) { step(body, -1); fall += 1; }
    assert.ok(jump.fallenOffBalcony(body), `fallen (${Math.round(body.x)}, ${Math.round(body.y)})`);
    assert.ok(fall > 30 && fall < 90, `about a second of falling (${fall} frames)`);
    assert.ok(body.x > A.air.left, 'inside the open air, not at its far edge');
  });

  it('the ledge is in reach of a plain jump everywhere the balcony lets you stand under it, and holds what is dropped there', () => {
    for (let x = A.walkLeft; x <= Math.min(A.balcony.stepFrom, A.ledge.at(-1)[0]); x += 10) {
      const rise = A.balcony.y - apartmentLedgeY(x);
      assert.ok(rise > 60, `x ${x}: a step up, not a floor (${rise})`);
    }
    assert.ok(A.balcony.y - apartmentLedgeY(A.walkLeft) <= 116 - 16, 'reachable at the bed\'s end with High Jumper I');
    for (const l of apartmentLedgeLines()) assert.deepEqual([l.pc_perm, l.item_perm], [-1, -1]);
    // The balcony floor starts at the bed, none under the ledge's outer end.
    assert.ok(apartmentFloorLines(620)[0].x1 > A.ledge[0][0] + 60);
  });

  it('the room reaches into the open air; the camera looks there only once you are out', () => {
    homesFeature.restore({ apartmentAt: { street: GT2, lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' }, apartment: { placed: [] } }, homeEngine());
    const scene = homesFeature.homeScene('interior', homeEngine());
    const bg = scene.background;
    assert.equal(bg.worldLeft, A.air.left);
    assert.equal(bg.worldH, A.height + A.air.depth);
    for (const l of apartmentLedgeLines()) assert.ok(bg.platformsScreen.some((p) => p.id === l.id), l.id);
    assert.equal(bg.cameraLeftFor({ x: 300, y: A.balcony.y }), 0, 'on the balcony: framed as before');
    assert.equal(bg.cameraLeftFor({ x: 120, y: apartmentLedgeY(120) }), A.air.left, 'on the ledge');
    assert.equal(bg.cameraLeftFor({ x: -40, y: 900 }), A.air.left, 'falling');
    assert.ok(bg.children.some((c) => c.children?.some?.((k) => k.label === 'apartment-tower-wall')), 'the tower wall drops away under the room');
    // A visitor's apartment is the same place.
    const v = visitorHomeScene(homeEngine(), { owner: { id: 7, name: 'Ada' }, homes: { apartment: { placed: [] } } }, 'apartment');
    assert.equal(v.background.worldLeft, A.air.left);
    assert.ok(v.platforms.some((p) => p.id === 'apartment-ledge-1'));
    assert.equal(apartmentCameraLeft({ x: 1000, y: 620 }), 0);
  });

  it('the balcony\'s walls hold you on its floor, not out on the ledge or in the air', () => {
    homesFeature.restore({ apartmentAt: { street: GT2, lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' }, apartment: { placed: [] } }, homeEngine());
    const run = (p) => {
      const eng = homeEngine(p);
      const scene = homesFeature.homeScene('interior', eng);
      scene.spawnTargets();
      homesFeature.onTick(16, Date.now(), eng);
      return p;
    };
    assert.equal(run({ x: 100, y: A.balcony.y, vx: -2, vy: 0, onGround: true }).x, A.walkLeft, 'on the floor: the bed\'s end');
    assert.equal(run({ x: 100, y: apartmentLedgeY(100), vx: -2, vy: 0, onGround: true }).x, 100, 'on the ledge: free');
    assert.equal(run({ x: -30, y: 800, vx: -2, vy: 3, onGround: false }).x, -30, 'falling in the open air: free');
  });

  it('nothing points to it: no railing target, no verb, no tip', () => {
    homesFeature.restore({ apartmentAt: { street: GT2, lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' }, apartment: { placed: [] } }, homeEngine());
    const eng = homeEngine();
    homesFeature.homeScene('interior', eng).spawnTargets();
    assert.deepEqual(eng.registered.map((t) => t.classId), ['apartment_door', 'apartment_switch']);
    assert.equal(balconyJumpFeature.verbsFor, undefined);
    assert.equal(balconyJumpFeature.runVerb, undefined);
    assert.deepEqual(Object.keys(jump.BALCONY_JUMP_TEXT), ['found']);
    for (const f of ['play/whats-new-all.json', 'play/whats-new.json']) assert.ok(!/(jump|fall|walk)[^."]*(off|from)[^."]*balcony|balcony ledge/i.test(read(f)), `${f} keeps the secret`);
  });

  it('game.js steps and frames the open air: the scene\'s world left, the camera\'s only while out', () => {
    const game = read('game.js');
    assert.match(game, /worldL: sceneWorldLeft\(\),/);
    assert.match(game, /const left = sceneCameraLeft\(\);/);
    const body = { x: -500, y: 600, vx: -4, vy: 0, onGround: false };
    stepAvatar(body, { platforms: [], worldW: 2000, worldL: -640, ground: () => 2000 });
    assert.ok(body.x < -500, 'free left of 0');
    const edge = stepAvatar({ x: 10, y: 600, vx: -4, vy: 0, onGround: true }, { platforms: [], worldW: 2000, ground: () => 600 });
    assert.equal(edge.x, 24, 'a street still ends at 24');
    // Left of 0 no street end's foot rule holds the feet up by the ledge's end: the scene's bottom is the floor.
    const room = { bounds: { l: 0, r: A.width, t: 0, b: A.height + A.air.depth } };
    const lines = [...apartmentFloorLines(620), ...apartmentLedgeLines()];
    assert.equal(avatarGround(lines, -60, 600, 3, { street: room, fallback: 620 }), A.height + A.air.depth);
    assert.ok(Math.abs(avatarGround(lines, 40, 560, 3, { street: room, fallback: 620 }) - apartmentLedgeY(40)) < 1, 'on the ledge it is the ledge');
  });
});

describe('#854 the fall hands over to the street', () => {
  it('the owner: fallen far enough, a whoosh and Gregarious Grange above the lobby door\'s spot; held under the card; a landing; one quiet line the first time', async () => {
    const engine = fallEngine();
    // Read the tower's way out ahead, as on any visit to the balcony.
    tick(engine);
    await waitFor(() => _balconyJumpState().exits.size === 1);
    Object.assign(engine.player, { x: -30, y: A.air.handoffY + 4, vx: -2, vy: 8, onGround: false });
    let arrive;
    engine.enter = (tsid, opts) => {
      engine.log.enters.push([tsid, opts]);
      engine.streetTsid = tsid;
      engine.inApartment = false;
      balconyJumpFeature.onStreetEnter({ tsid }, engine);
      return new Promise((r) => { arrive = r; });
    };
    tick(engine);
    await waitFor(() => engine.log.enters.length);
    assert.deepEqual(engine.log.gates, [['GLI32G3NUTD100I', { via: 'door' }]], 'the usual blocks, as a door out');
    assert.deepEqual(engine.log.enters, [['GLI32G3NUTD100I', { spawnX: 4513, spawnY: 940 - jump.BALCONY_JUMP.drop, useTransition: false }]]);
    assert.equal(engine.log.sounds[0], 'SIGNPOST_TRAVEL');
    // Under the loading card: held at the top of the street's drop.
    Object.assign(engine.player, { x: 1, y: 900, vy: 5, onGround: true });
    tick(engine);
    assert.deepEqual([engine.player.x, engine.player.y, engine.player.vy, engine.player.onGround], [4513, 940 - jump.BALCONY_JUMP.drop, 0, false]);
    arrive(true);
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(engine.log.data.balconyJump, 'dropping');
    engine.player.onGround = true;
    tick(engine);
    assert.equal(engine.log.data.balconyJump, 'landed');
    assert.equal(engine.log.sounds.at(-1), 'FOX_BAIT_LAND');
    assert.deepEqual(engine.log.emotions, ['happy']);
    assert.deepEqual(engine.log.activity, [jump.BALCONY_JUMP_TEXT.found], 'one quiet Activity line, no toast');
    assert.deepEqual(engine.log.toasts, []);
    assert.deepEqual(balconyJumpFeature.save(), { found: true });
    // The second time, no line.
    _resetBalconyJump();
    balconyJumpFeature.restore({ found: true });
    const again = fallEngine({ hall: SD2 });
    Object.assign(again.player, { x: -30, y: A.air.handoffY + 4, vy: 8, onGround: false });
    tick(again);
    await waitFor(() => again.log.enters.length);
    assert.deepEqual(again.log.enters, [['GHV2SQS7ENA25BL', { spawnX: 4000, spawnY: 866 - jump.BALCONY_JUMP.drop, useTransition: false }]]);
    balconyJumpFeature.onStreetEnter({ tsid: 'GHV2SQS7ENA25BL' }, again);
    again.player.onGround = true;
    tick(again);
    assert.equal(again.log.data.balconyJump, 'landed');
    assert.deepEqual(again.log.activity, []);
  });

  it('a travel block puts you back on the balcony\'s floor, with its own words', async () => {
    const engine = fallEngine({ gate: { ok: false, msg: "You can't leave in the middle of a game!" } });
    Object.assign(engine.player, { x: -30, y: A.air.handoffY + 4, vy: 8, onGround: false });
    tick(engine);
    await waitFor(() => String(engine.log.data.balconyJump || '').startsWith('refused'));
    assert.equal(engine.log.data.balconyJump, 'refused:gate');
    assert.deepEqual([engine.player.x, engine.player.y, engine.player.onGround], [jump.BALCONY_SAFE.x, A.balcony.y, true]);
    assert.equal(engine.log.toasts.at(-1), "You can't leave in the middle of a game!");
    assert.deepEqual(engine.log.enters, []);
  });

  it('only a fall past the balcony hands over: standing, on the ledge, or jumping on the balcony never does', async () => {
    const engine = fallEngine();
    for (const p of [{ x: 300, y: 650 }, { x: 100, y: apartmentLedgeY(100) }, { x: 250, y: 560 }, { x: -30, y: 700 }]) {
      Object.assign(engine.player, p, { onGround: false });
      tick(engine);
    }
    await new Promise((r) => setTimeout(r, 30));
    assert.deepEqual(engine.log.enters, []);
    assert.deepEqual(engine.log.gates, []);
  });

  it('a visitor falls too: the visit ends at the landing, not back in the hall', async () => {
    const engine = fallEngine({ visit: true });
    Object.assign(engine.player, { x: -30, y: A.air.handoffY + 4, vy: 8, onGround: false });
    tick(engine);
    await waitFor(() => engine.log.visits.length);
    assert.deepEqual(engine.log.visits, [{ tsid: 'GLI32G3NUTD100I', x: 4513, y: 940 - jump.BALCONY_JUMP.drop, useTransition: false }]);
    assert.deepEqual(engine.log.enters, [], 'the visit takes the trip (it ends the visit)');
  });

  it('#1344 skips the multi-second loading card hold and prefetches the landing street from the balcony', async () => {
    const fetched = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, ...rest) => {
      fetched.push(String(url));
      return origFetch(url, ...rest);
    };
    try {
      const froughtfulFloor = 'GQF0100000001';
      const engine = fallEngine({ hall: froughtfulFloor });
      tick(engine);
      await waitFor(() => _balconyJumpState().exits.has('froughtful'));
      await waitFor(() => fetched.some((u) => u.includes('GTJ103U2KJK1BLG')));
      Object.assign(engine.player, { x: -30, y: A.air.handoffY + 4, vy: 8, onGround: false });
      tick(engine);
      await waitFor(() => engine.log.enters.length);
      assert.equal(engine.log.enters[0][0], 'GTJ103U2KJK1BLG');
      assert.equal(engine.log.enters[0][1].useTransition, false, 'owner jump skips loading card');
      const neighbours = read('js/features/neighbours-mp-feature.js');
      assert.match(neighbours, /if \(to\?\.useTransition === false\) opts\.useTransition = false;/, 'visitor jump forwards useTransition: false');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('QA: &balconyjumpdemo=1 stands you on the ledge\'s outer end and steps you off it', () => {
    const engine = fallEngine({ param: (k) => (k === 'balconyjumpdemo' ? '1' : null) });
    tick(engine);
    assert.ok(engine.player.x < A.ledge[0][0] + 20 && engine.player.vx < 0);
    assert.ok(Math.abs(engine.player.y - apartmentLedgeY(engine.player.x)) < 1);
  });

  it('is registered as a feature, and its sounds are in the catalogue', () => {
    assert.match(read('js/features/index.js'), /FEATURES\.push\(balconyJumpFeature\)/);
    const keys = read('js/sound-keys.js');
    for (const k of ['SIGNPOST_TRAVEL', 'FOX_BAIT_LAND']) assert.ok(keys.includes(`"${k}"`), k);
  });
});
