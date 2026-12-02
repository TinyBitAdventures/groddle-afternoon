/**
 * Report #846: online, the Tower's public cutaway (/players/<name>/tower/, profiles-feature drawTower ->
 * home-shot-render renderHomeLocation -> homes-feature floorShotContainer) draws each floor the owner
 * is not standing on from what the home keeps, and asks home-machines-feature drawHomeShotMachines
 * for its machines. That read the session's slice.machines, the SOLO store; online the machines are
 * the site's (HomeMachines.php) and the session held only the current place's, so every machine on a
 * floor that is not live was missing from the picture (shelves and drops showed, the three machines
 * did not). Glitch drew everything in the location (TSFrontController.as saveHomeImg getSnapshot).
 * Now the picture first reads the owner's machines on every floor from the site (homeShotPrepare).
 * Run: node --test tests/r846-tower-picture-machines.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { homeMachinesFeature } from '../public/js/features/home-machines-feature.js?v=2ecbaf5e';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const OWNER = 576;
const machine = (id, cls, place, rx) => ({ id: `hm-${String(id).padStart(16, '0')}`, class: cls, place, rx, fuel: 10 });
// The reporter's ground floor: three machines (their screenshot), and one more upstairs.
const SITE_ROWS = [
  machine('a1', 'metalmaker', 'tower:0', 300),
  machine('b2', 'blockmaker', 'tower:0', 600),
  machine('c3', 'fuelmaker', 'tower:0', 900),
  machine('d4', 'woodworker', 'tower:1', 500),
];

describe('#846 the online Tower picture draws the machines on every floor', () => {
  const saved = {};
  const asked = [];
  let engine;
  before(() => {
    for (const k of ['document', 'fetch', 'GRODDLE_MP_BOOT', 'groddleHomeMachines', 'PIXI']) saved[k] = globalThis[k];
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), body: new FakeEl('body'), head: new FakeEl('head'), getElementById: () => null, querySelector: () => null };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = (url) => {
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
      asked.push(path);
      const body = path.startsWith(`homes/${OWNER}/machines`) ? { now: Date.now(), name: 'Owner', machines: SITE_ROWS, mayTake: true } : { placed: SITE_ROWS.map((m) => ({ id: m.id, class: m.class })), taken: [] };
      return Promise.resolve({ status: 200, ok: true, headers: { get: () => null }, json: async () => body });
    };
    const client = { state: 'online', me: { id: OWNER, name: 'Owner' }, on() { return () => {}; }, send() { return true; } };
    engine = {
      mode: 'multiplayer', started: true,
      PIXI: { Sprite: Display, Graphics: Display, Container: Display, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, width: w, height: h }); } } },
      entityLayer: new Display(),
      // The owner is on their home street (the picture is drawn there or on any floor); no Tower floor is live.
      streetTsid: 'LA5TESTSTREET00',
      platforms: [], inv: {},
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      param: () => null, transientInstance: () => false, homeContext: () => ({ inHome: false }),
      setData() {}, toast() {}, register(t) { return t; }, unregister() {},
    };
    homeMachinesFeature._reset();
  });
  after(() => {
    homeMachinesFeature._reset();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('every floor\'s machines from the site, read before the picture is drawn', async () => {
    homeMachinesFeature.onTick(16, Date.now(), engine);
    const pending = homeMachinesFeature.homeShotPrepare(engine);
    assert.equal(pending.length, 1, 'online, the picture waits for the site\'s list');
    await Promise.all(pending);
    assert.ok(asked.some((p) => p.startsWith(`homes/${OWNER}/machines`)), 'the owner\'s own machines route, every place');
    const layer0 = new Display();
    const layer1 = new Display();
    const n0 = homeMachinesFeature.drawHomeShotMachines('tower:0', layer0, 0, engine);
    const n1 = homeMachinesFeature.drawHomeShotMachines('tower:1', layer1, 0, engine);
    assert.equal(n0, 3, 'the ground floor\'s three machines belong in the picture');
    assert.equal(n1, 1, 'floor 1\'s machine belongs in the picture');
    assert.deepEqual(layer0.children.map((s) => s.x), [300, 600, 900]);
    assert.equal(homeMachinesFeature.drawHomeShotMachines('tower:2', new Display(), 0, engine), 0);
  });
});
