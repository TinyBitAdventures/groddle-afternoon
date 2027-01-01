/**
 * I1403: a chick, piglet or caterpillar grows up in a puff of smoke (items/chick.js 227, piglet.js 241,
 * caterpillar.js 177 -> locations/location.js 2054-2070 createItemStackWithPoof: proto_puff and
 * PROTO_PUFF), fed from the pack, on your own ground, or on the shared ground; the others there see it too.
 * Run: node --test tests/i1403-grown-puff.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const saved = { document: globalThis.document, raf: globalThis.requestAnimationFrame, fetch: globalThis.fetch, mm: globalThis.matchMedia };
globalThis.document = {
  baseURI: 'https://groddle.localhost/',
  createElement: (t) => new FakeEl(t),
  createTextNode: (t) => ({ text: t }),
  head: new FakeEl('head'),
  body: new FakeEl('body'),
  getElementById: () => null,
  querySelector: () => null,
};
fakePixi.AnimatedSprite = Display;
globalThis.PIXI ??= fakePixi;
globalThis.Image ??= class { set src(_) {} };

const { poofInSprite } = await import('../public/js/overlay-art.js?v=41a46319');
const { BABY_ANIMALS } = await import('../public/js/animal-husbandry.js?v=fc7b7017');
const { animalHusbandryFeature: feature } = await import('../public/js/features/animal-husbandry-feature.js?v=38dafb2b');

after(() => {
  for (const [k, g] of [['document', 'document'], ['raf', 'requestAnimationFrame'], ['fetch', 'fetch'], ['mm', 'matchMedia']]) {
    if (saved[k] === undefined) delete globalThis[g];
    else globalThis[g] = saved[k];
  }
});

function makeEngine(over = {}) {
  const out = { slots: {}, sounds: [], lines: [], toasts: [], targets: [] };
  const engine = {
    PIXI: fakePixi,
    mode: 'solo',
    started: true,
    streetTsid: 'LTEST',
    street: { tsid: 'LTEST', platforms: [] },
    platforms: [{ id: 'p', start: { x: 0, y: 0 }, end: { x: 3000, y: 0 }, platform_item_perm: -1, platform_pc_perm: -1 }],
    worldW: 3000,
    worldLeft: 0,
    textures: {},
    player: { x: 500, y: 0 },
    pc: { imaginationUpgrades: [], energy: 100, mood: 100, xp: 0 },
    inv: {},
    learnedSkills: [],
    interactables: out.targets,
    entityLayer: new fakePixi.Container(),
    fxLayer: new fakePixi.Container(),
    param: () => null,
    query: () => null,
    transientInstance: () => false,
    streetSlot: (id, tsid = 'here') => (out.slots[`${id}:${tsid}`] ||= {}),
    register: (t) => { out.targets.push(t); return t; },
    unregister: (t) => { const i = out.targets.indexOf(t); if (i >= 0) out.targets.splice(i, 1); },
    playSound: (k) => out.sounds.push(k),
    pushActivity: (m) => out.lines.push(m),
    toast: (m) => out.toasts.push(m),
    say() {}, floatText() {}, updateHud() {}, save() {}, setData() {}, emit() {}, achievement() {}, questEvent() {},
    takeDroppedStack: (id) => { out.taken = id; },
    ...over,
  };
  return { engine, out };
}

describe('poofInSprite', () => {
  it('hides the grown animal, fades it in over the puff and leaves it whole; a destroyed one stops', () => {
    let t = 0;
    const frames = [];
    const raf = (fn) => frames.push(fn);
    const spr = { x: 10, y: 20, height: 75, alpha: 1, destroyed: false };
    poofInSprite(null, { layer: null, sprite: spr, clock: () => t, raf, reduced: false });
    assert.equal(spr.alpha, 0);
    t = 700; frames.shift()();
    assert.equal(spr.alpha, 0.5);
    t = 1300; frames.shift()();
    assert.equal(spr.alpha, 1);
    assert.equal(frames.length, 0, 'no frame left running');
    const gone = { ...spr, alpha: 1 };
    poofInSprite(null, { layer: null, sprite: gone, clock: () => t, raf, reduced: false });
    gone.destroyed = true;
    frames.shift()();
    assert.equal(frames.length, 0);
  });

  it('with reduced motion the animal is simply there', () => {
    const spr = { x: 1, y: 1, height: 50, alpha: 1 };
    assert.equal(poofInSprite(null, { sprite: spr, raf: () => assert.fail('no frames'), reduced: true }), null);
    assert.equal(spr.alpha, 1);
  });
});

describe('growing up', () => {
  before(() => {
    globalThis.requestAnimationFrame = () => 0;
    globalThis.fetch = async () => { throw new Error('offline'); };
  });

  for (const [baby, food] of [['piglet', 'potato'], ['chick', 'grain'], ['caterpillar', 'plain_bubble']]) {
    it(`a ${baby} fed from the pack: one puff sound, on the last feed only`, () => {
      const need = BABY_ANIMALS[baby].feedsToGrow;
      const { engine, out } = makeEngine({ inv: { [baby]: 1, [food]: need } });
      for (let i = 1; i <= need; i += 1) {
        feature.runVerb({ classId: baby, packBaby: true, featureId: feature.id, label: baby }, `feed:${food}`, engine);
        assert.equal(out.sounds.filter((s) => s === 'PROTO_PUFF').length, i === need ? 1 : 0);
      }
      const grown = out.targets.find((x) => x.classId === BABY_ANIMALS[baby].growsInto);
      assert.ok(grown, 'the grown animal is on the street');
      assert.equal(grown.sprite.alpha, 0, 'and fades in under the puff');
      assert.equal(engine.inv[baby] || 0, 0);
      // I1419: one Activity line, its gain with it.
      const said = out.lines.filter((l) => /It grew into a/.test(l.base || l));
      assert.equal(said.length, 1);
      assert.match(said[0].base, /^You fed a (Piglet|Chick|Caterpillar)\. It grew into a (Piggy|Chicken|Butterfly)!$/);
      assert.equal(out.toasts.at(-1), said[0].base);
      feature.onStreetClear(engine);
    });
  }

  it('on the shared ground: the feeder gets the animal and the puff, another player the puff alone', () => {
    const { engine, out } = makeEngine({ inv: { potato: 1 } });
    feature.groundBabyFed({ classTsid: 'piglet', food: 'potato', fed: 3, need: 3, grew: true, x: 900, y: 0 }, engine);
    assert.deepEqual(out.sounds.filter((s) => s === 'PROTO_PUFF'), ['PROTO_PUFF']);
    assert.equal(out.targets.filter((x) => x.classId === 'npc_piggy').length, 1);
    feature.onStreetClear(engine);

    const other = makeEngine();
    assert.equal(feature.groundBabyGrewUp({ classTsid: 'piglet', x: 900, y: 0 }, other.engine), true);
    assert.deepEqual(other.out.sounds, ['PROTO_PUFF']);
    assert.equal(other.out.targets.length, 0, 'no animal of theirs here');
    assert.equal(other.out.lines.length, 0);
    assert.equal(feature.groundBabyGrewUp({ classTsid: 'apple', x: 900, y: 0 }, other.engine), null);
  });
});

describe('the server telling the others (ground_gone, why "grew")', () => {
  it('asks for the puff once, where it lay, for another player\'s feed only', async () => {
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.fetch = async (url) => {
      const body = String(url).includes('trade-items.json') ? { items: { piglet: { max: 1 } }, untradeable: {} } : { drops: [] };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
    };
    const { dropsMpFeature } = await import('../public/js/features/drops-mp-feature.js?fresh=i1403');
    const handlers = {};
    const client = { state: 'online', street: 'HOUSE_7', me: { id: 7, name: 'Ada' }, on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; }, send: () => true };
    const emit = (ev, msg) => { for (const fn of handlers[ev] || []) fn(msg); };
    const asked = [];
    const engine = {
      mode: 'multiplayer', started: true, streetTsid: 'RH_HOME_INT', dropTsid: 'RH_HOME_INT', inv: {}, player: { x: 1000, y: 620 },
      query(hook, arg) {
        if (hook === 'realtimeClient') return client;
        if (hook === 'homeDropOrigin') return { owner: 7, room: 'interior', floor: 0, houseX: 750, own: true };
        if (hook === 'groundBabyGrewUp') asked.push(arg);
        return null;
      },
      redrawDroppedStacks() {}, setData() {}, toast() {}, pushActivity() {}, playSound() {}, floatText() {}, refreshPack() {}, save() {},
    };
    dropsMpFeature.init(engine);
    dropsMpFeature.onTick(16, 0, engine);
    await new Promise((r) => setTimeout(r, 30));
    const row = (n) => ({ id: `drop-${String(n).padStart(16, '0')}`, c: 'piglet', n: 1, x: 100 * n, y: 620, by: { id: 9, name: 'Bo' }, at: 1 });
    emit('msg:ground_state', { street: 'HOUSE_7', stacks: [row(1), row(2), row(3)] });
    emit('msg:ground_gone', { id: row(1).id, by: { id: 9, name: 'Bo' }, why: 'picked' });
    emit('msg:ground_gone', { id: row(2).id, by: { id: 7, name: 'Ada' }, why: 'grew' });
    emit('msg:ground_gone', { id: row(3).id, by: { id: 9, name: 'Bo' }, why: 'grew' });
    emit('msg:ground_gone', { id: row(3).id, by: { id: 9, name: 'Bo' }, why: 'grew' });
    assert.deepEqual(asked.map((a) => [a.classTsid, a.x, a.y]), [['piglet', 300 + 750, 620]]);
    delete globalThis.GRODDLE_MP_BOOT;
    delete globalThis.groddleDrops;
  });
});
