/**
 * #854 (Austin 2026-12-01, a player's idea): jump off the balcony. On an apartment's balcony
 * (js/apartment.js) a verb on the railing, "Jump off the balcony", gives a hop, a whoosh and a short
 * fall onto the tower's own street, at the spot its lobby door lets you out (found from the lobby's
 * door, never a typed number), after the usual travel blocks (as leaving by a door). A visitor may
 * jump too: their visit ends there. js/balcony-jump.js, features/balcony-jump-feature.js, the railing
 * in homes-feature's apartment scene and neighbours-mp-feature's visit.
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

const { APARTMENT } = await import('../public/js/apartment.js?v=b2db6ba1');
const { TOWERS } = await import('../public/js/tower-floors.js?v=b557c9ec');
const { QUARTERS } = await import('../public/js/quarter.js?v=dca1de4c');
const { homesFeature, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=d4df0943');
const { applyStreetIndex } = await import('../public/js/street-loader.js?v=b8ea30df');
const jump = await import('../public/js/balcony-jump.js?v=8cef5cec');
const featureMod = await import('../public/js/features/balcony-jump-feature.js?v=97166b73');
const { balconyJumpFeature, _resetBalconyJump } = featureMod;

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2
const SD1 = 'GNV6EBBIS2V2JB8'; // Sabudana Drama Towers, floor 1
const OPEN = QUARTERS.filter((q) => q.style === 'apartment').map((q) => TOWERS.find((t) => t.id === q.tower));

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

function homeEngine() {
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
    player: { x: 0, y: 620 },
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

/** The jumper: an engine with a player, travel logged, the travel gate answering `gate`. */
function jumpEngine({ gate = null, visit = null } = {}) {
  const log = { sounds: [], enters: [], data: {}, toasts: [], emotions: [], gates: [], visits: [] };
  const engine = {
    log,
    mode: visit ? 'multiplayer' : 'solo',
    player: { x: 300, y: 650, vx: 0, vy: 0, onGround: true },
    streetTsid: 'RH_HOME_APT',
    interactables: [],
    param: () => null,
    setData: (k, v) => { log.data[k] = v; },
    toast: (t) => log.toasts.push(t),
    pushActivity() {},
    playSound: (k) => log.sounds.push(k),
    playEmotion: (e) => log.emotions.push(e),
    travelGate: (tsid, meta) => { log.gates.push([tsid, meta]); return gate; },
    enter: async (tsid, opts) => { log.enters.push([tsid, opts]); engine.streetTsid = tsid; return true; },
    query: (hook, ...args) => {
      if (hook === 'apartmentVisitLeave' && visit) { log.visits.push(args[0]); engine.streetTsid = args[0].tsid; return Promise.resolve(true); }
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

/** Run the feature's tick until the trip has gone. */
async function tickUntilOut(engine) {
  await waitFor(() => {
    balconyJumpFeature.onTick(16, Date.now(), engine);
    return engine.log.enters.length || engine.log.visits.length;
  });
}

beforeEach(() => _resetBalconyJump());

describe('#854 where the jump lands: the tower\'s own street, at its lobby door\'s arrival point', () => {
  it('found from each open tower\'s lobby door out (Gregarious Grange 4513, 940; Sabudana Drama 4000, 866)', () => {
    const want = { gregarious: { tsid: 'GLI32G3NUTD100I', label: 'Gregarious Grange', x: 4513, y: 940 }, sabudana: { tsid: 'GHV2SQS7ENA25BL', label: 'Sabudana Drama', x: 4000, y: 866 } };
    for (const t of OPEN) {
      const exit = jump.towerStreetExit(street(t.lobby), t);
      assert.deepEqual(exit, want[t.id], t.id);
      // Not the basement's door, not a floor: the door a player leaves the lobby by.
      assert.notEqual(exit.tsid.slice(1), t.basement.slice(1));
      // And the floor names its tower.
      for (const f of t.floors) assert.equal(jump.towerOfFloor(f.tsid)?.id, t.id);
    }
    assert.equal(jump.towerOfFloor('GLI32G3NUTD100I'), null, 'a street is no floor');
  });

  it('the fall: a short drop onto the street\'s floor, no other floor in between (every open tower)', () => {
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
      const between = under.filter((y) => y > land.spawnY && y < exit.y - 2);
      assert.deepEqual(between, [], `${t.id}: nothing to land on before the street`);
    }
  });
});

describe('#854 the railing on the balcony', () => {
  it('your apartment\'s railing is a target over the art\'s log railing, offering Jump off the balcony', () => {
    homesFeature.restore({ apartmentAt: { street: GT2, lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' }, apartment: { placed: [] } }, homeEngine());
    const eng = homeEngine();
    const scene = homesFeature.homeScene('interior', eng);
    scene.spawnTargets();
    const rail = eng.registered.find((t) => t.classId === jump.BALCONY_RAILING_CLASS);
    assert.ok(rail, 'a railing target');
    assert.equal(rail.featureId, jump.BALCONY_JUMP_FEATURE_ID);
    assert.equal(rail.state.hall, GT2);
    // Over the balcony (left of the room's door step), above the balcony's walk line.
    assert.ok(rail.sprite.x - rail.sprite._worldHitW / 2 >= 0 && rail.sprite.x + rail.sprite._worldHitW / 2 <= APARTMENT.balcony.stepFrom);
    assert.ok(rail.sprite.y <= APARTMENT.balcony.y);
    assert.equal(homesFeature.apartmentHallHere(), GT2);
    const verbs = balconyJumpFeature.verbsFor(rail, eng);
    assert.deepEqual(verbs.map((v) => [v.id, v.label, v.enabled]), [['balcony_jump', 'Jump off the balcony', true]]);
  });

  it('a visitor\'s apartment scene has the railing too', () => {
    const view = { owner: { id: 7, name: 'Ada' }, homes: { apartment: { placed: [] } } };
    const built = visitorHomeScene(homeEngine(), view, 'apartment');
    const spots = built.populate(homeEngine());
    assert.ok(spots.railing, 'the railing');
    assert.equal(spots.railing._worldHitW, APARTMENT.railing.w);
    // neighbours-mp-feature registers it for the visit, with the hall it came from.
    assert.match(readFileSync(join(root, 'public/js/features/neighbours-mp-feature.js'), 'utf8'), /registerApartmentRailing\(engine, spots\.railing, \{ owner: visit\.owner, hall: visit\.returnTo\?\.tsid/);
  });
});

describe('#854 the jump', () => {
  const railFor = (hall) => ({ classId: jump.BALCONY_RAILING_CLASS, featureId: jump.BALCONY_JUMP_FEATURE_ID, state: { hall }, sprite: { x: 258, y: 580 } });

  it('the owner: a hop and a whoosh, out to Gregarious Grange above the lobby door\'s spot, then a landing', async () => {
    const engine = jumpEngine();
    assert.equal(balconyJumpFeature.runVerb(railFor(GT2), 'balcony_jump', engine), true);
    await waitFor(() => engine.log.data.balconyJump === 'hop');
    assert.ok(engine.player.vy < 0, 'a hop');
    assert.equal(engine.player.onGround, false);
    assert.deepEqual(engine.log.gates, [['GLI32G3NUTD100I', { via: 'door' }]], 'the usual blocks, as a door out');
    await tickUntilOut(engine);
    assert.deepEqual(engine.log.sounds.slice(0, 2), ['JUMP', 'SIGNPOST_TRAVEL'], 'a hop, then the whoosh');
    assert.deepEqual(engine.log.enters, [['GLI32G3NUTD100I', { spawnX: 4513, spawnY: 940 - jump.BALCONY_JUMP.drop }]]);
    // On the street, falling, then landed.
    balconyJumpFeature.onStreetEnter({ tsid: 'GLI32G3NUTD100I' }, engine);
    assert.equal(engine.log.data.balconyJump, 'falling');
    engine.player.onGround = false;
    balconyJumpFeature.onTick(16, Date.now(), engine);
    assert.equal(engine.log.data.balconyJump, 'falling');
    engine.player.onGround = true;
    balconyJumpFeature.onTick(16, Date.now(), engine);
    assert.equal(engine.log.data.balconyJump, 'landed');
    assert.equal(engine.log.sounds.at(-1), 'FOX_BAIT_LAND');
    assert.deepEqual(engine.log.emotions, ['happy']);
    // Next time the verb's tip names the street below.
    assert.equal(balconyJumpFeature.verbsFor(railFor(GT2))[0].tooltip, 'A short drop to Gregarious Grange');
  });

  it('the fall waits for the loading card: held at the top of the drop until the trip is done, then seen', async () => {
    const engine = jumpEngine();
    let arrive;
    engine.enter = (tsid, opts) => {
      engine.log.enters.push([tsid, opts]);
      engine.streetTsid = tsid;
      // The street is entered under the card (features hear it), and the trip ends after the card fades.
      balconyJumpFeature.onStreetEnter({ tsid }, engine);
      return new Promise((r) => { arrive = r; });
    };
    balconyJumpFeature.runVerb(railFor(GT2), 'balcony_jump', engine);
    await tickUntilOut(engine);
    Object.assign(engine.player, { x: 1, y: 900, vy: 5, onGround: true });
    balconyJumpFeature.onTick(16, Date.now(), engine);
    assert.deepEqual([engine.player.x, engine.player.y, engine.player.vy, engine.player.onGround], [4513, 940 - jump.BALCONY_JUMP.drop, 0, false], 'held up there');
    assert.equal(engine.log.data.balconyJump, 'falling');
    arrive(true);
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(engine.log.data.balconyJump, 'dropping');
    engine.player.onGround = true;
    balconyJumpFeature.onTick(16, Date.now(), engine);
    assert.equal(engine.log.data.balconyJump, 'landed');
  });

  it('Sabudana Drama Towers lands on Sabudana Drama', async () => {
    const engine = jumpEngine();
    balconyJumpFeature.runVerb(railFor(SD1), 'balcony_jump', engine);
    await tickUntilOut(engine);
    assert.deepEqual(engine.log.enters, [['GHV2SQS7ENA25BL', { spawnX: 4000, spawnY: 866 - jump.BALCONY_JUMP.drop }]]);
  });

  it('a travel block holds you on the balcony, as it holds a door', async () => {
    const engine = jumpEngine({ gate: { ok: false, msg: "You can't leave in the middle of a game!" } });
    balconyJumpFeature.runVerb(railFor(GT2), 'balcony_jump', engine);
    await waitFor(() => String(engine.log.data.balconyJump || '').startsWith('refused'));
    assert.equal(engine.log.data.balconyJump, 'refused:gate');
    assert.equal(engine.log.toasts.at(-1), "You can't leave in the middle of a game!");
    for (let i = 0; i < 5; i += 1) balconyJumpFeature.onTick(200, Date.now(), engine);
    assert.deepEqual(engine.log.enters, []);
    assert.equal(engine.player.vy, 0, 'no hop');
  });

  it('a visitor jumps too: the visit ends at the landing, not back in the hall', async () => {
    const engine = jumpEngine({ visit: true });
    balconyJumpFeature.runVerb(railFor(GT2), 'balcony_jump', engine);
    await tickUntilOut(engine);
    assert.deepEqual(engine.log.visits, [{ tsid: 'GLI32G3NUTD100I', x: 4513, y: 940 - jump.BALCONY_JUMP.drop }]);
    assert.deepEqual(engine.log.enters, [], 'the visit takes the trip (it ends the visit)');
  });

  it('is registered as a feature, and its sounds are in the catalogue', () => {
    assert.match(read('js/features/index.js'), /FEATURES\.push\(balconyJumpFeature\)/);
    const keys = read('js/sound-keys.js');
    for (const k of ['JUMP', 'SIGNPOST_TRAVEL', 'FOX_BAIT_LAND']) assert.ok(keys.includes(`"${k}"`), k);
  });
});
