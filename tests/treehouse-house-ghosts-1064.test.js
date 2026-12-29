/**
 * Report #1064 (online): inside a treehouse the house's sale hit boxes, Note Poles and piles were drawn and
 * tappable, Set price / edit price / don't sell acted on the real house piece, and a Note Pole put down in
 * the treehouse was saved as a house pole.
 *
 * The cause (root R34): features/home-street-mp-feature.js where() took any interior scene of your own
 * home for the house unless it was a Tower floor, an upper floor or the apartment (#851's fix), and the
 * treehouse was not on that list. Now the house scene says it is the house (homes-feature place 'house')
 * and where() asks for that, so the apartment, the treehouse, a room with no mark (any home added later)
 * and the birthday party room are never the house.
 *
 * #851's apartment case through the treehouse's door (tests/apartment-house-ghosts.test.js), solo and online.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; this.scale.copyFrom = function copyFrom(o) { this.x = o.x; this.y = o.y; }; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
const fetchBefore = globalThis.fetch;
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
// The site answers nothing for sale, no piles, no neighbours (the drawing below needs none of it).
const siteCalls = [];
globalThis.fetch = async (url) => {
  siteCalls.push(String(url));
  return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({}), text: async () => '' };
};

const { normalizePlayerSave } = await import('../public/js/player-save.js?v=653da7d7');
const { HOME_INTERIOR_TSID } = await import('../public/js/homes.js?v=4c152b3c');
const { homesFeature, enterTreehouse } = await import('../public/js/features/homes-feature.js?v=f1eec282');
const { homeTowerFeature } = await import('../public/js/features/home-tower-feature.js?v=90d29f7a');
const { homeStreetMpFeature } = await import('../public/js/features/home-street-mp-feature.js?v=3896d6a5');
const { homeStorageFeature } = await import('../public/js/features/home-storage-feature.js?v=1a5b24a2');
const { trophyInfoFeature } = await import('../public/js/features/trophy-info-feature.js?v=72486ac2');
const { BDAY_TSID } = await import('../public/js/birthday-party.js?v=2505079e');
const { gnomePlaceFor } = await import('../public/js/garden-gnome.js?v=c145facc');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
  if (fetchBefore === undefined) delete globalThis.fetch;
  else globalThis.fetch = fetchBefore;
});

const root = join(import.meta.dirname, '..');
const RAW = JSON.parse(readFileSync(join(root, 'tests/fixtures/apartment-holders/lived-in-save.json'), 'utf8'));
const clone = (v) => JSON.parse(JSON.stringify(v));
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const TREE = { street: 'GDOBRNDMU2V2Q34', x: 400, label: 'Doon Way' };
const ME = 956;

/** The realtime client online (multiplayer), as realtime-feature hands it out. */
const client = { me: { id: ME, name: 'Owner' }, state: 'online', street: '', on: () => () => {}, send: () => true };

/** One engine for the home scenes and every feature asked to draw in them: each target it registers is kept. */
function makeEngine(mode) {
  const targets = new Set();
  const data = {};
  const base = {
    mode,
    started: true,
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    streetTsid: HOME_INTERIOR_TSID,
    targets,
    data,
    inv: {},
    pc: null,
    learnedSkills: [],
    player: { x: 1400, y: 620 },
    param: () => null,
    save() {},
    setData(k, v) { data[k] = v; },
    toast() {},
    notify() {},
    playSound() {},
    pushActivity() {},
    floatText() {},
    updateHud() {},
    refreshPack() {},
    refreshHomeScene() {},
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    homeOwned: () => true,
    grantAchievement: () => false,
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: (hook) => (hook === 'realtimeClient' && mode === 'multiplayer' ? client : null),
    streetWorld: () => null,
    streetSlot: () => ({}),
    spawnGarden(opts) {
      const target = { classId: 'garden_new', opts, sprite: new Display(), state: { garden: opts.garden || {} } };
      target.sprite.x = opts.x;
      targets.add(target);
      return target;
    },
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

/** A room as game.js renderHomeScene builds it: the old scene's targets gone, the scene, its targets, enter(). */
function show(room, eng, tsid) {
  homeStreetMpFeature.onStreetClear(eng);
  homeStorageFeature.onStreetClear?.(eng);
  trophyInfoFeature.onStreetClear?.(eng);
  for (const t of [...eng.targets]) eng.unregister(t);
  const scene = homesFeature.homeScene(room, eng);
  eng.streetTsid = tsid || scene.tsid || (room === 'interior' ? HOME_INTERIOR_TSID : 'RH_HOME_EXT');
  scene.spawnTargets?.();
  scene.enter?.();
  return scene;
}

/** Every feature that draws home things asked to draw, as game.js's frame loop asks them. */
async function tickAll(eng) {
  for (let i = 0; i < 3; i += 1) {
    const now = Date.now() + i * 1000;
    homeStreetMpFeature.onTick(16, now, eng);
    homeStorageFeature.onTick?.(16, now, eng);
    trophyInfoFeature.onTick?.(16, now, eng);
    await wait(5);
  }
}

/** What a tap could choose: every target in the scene (classId, label, featureId). */
const choices = (eng) => [...eng.targets].map((t) => ({ classId: t.classId, label: t.label, featureId: t.featureId || '' }));
const houseIds = RAW.systems.features.homes.decor.placed.map((p) => p.id);

/** The multiplayer run (its engine is the one the online session reads). */
let mpRun = null;

async function run(mode) {
  const save = normalizePlayerSave(clone(RAW));
  const eng = makeEngine(mode);
  eng.pc = save.player;
  homesFeature.restore(save.systems.features.homes, eng);
  homeTowerFeature.restore(save.systems.features['home-tower'], eng);
  // A Note Pole stands in the house (multiplayer's home-street slice).
  homeStreetMpFeature.restore({ poles: [{ id: 1, room: 'house', rx: 500, cfg: {}, note: null }], nextPole: 2 }, eng);
  const homesBefore = clone(homesFeature.save());

  // The house first: everything of its own is drawn there.
  show('interior', eng);
  await tickAll(eng);
  const inHouse = choices(eng);

  // Through the treehouse's door (enterTreehouse): the trip home lands in the treehouse.
  eng.homeTravel = async () => { show('interior', eng); return { ok: true }; };
  const entered = await enterTreehouse(eng, TREE);
  await tickAll(eng);
  const inApartment = choices(eng);
  const aptUids = [...eng.targets].map((t) => t.state?.uid).filter((u) => u != null);
  const scene = homesFeature._state().scene;

  // A Note Pole put down in the treehouse (online): not the house's.
  let poleSlice = null;
  if (mode === 'multiplayer') {
    eng.inv.note_pole = 1;
    globalThis.groddleHomeStreet?.placePole?.();
    poleSlice = clone(homeStreetMpFeature.save() || {});
  }

  // Back home: the house's own door.
  show('street', eng);
  show('interior', eng);
  await tickAll(eng);
  const backInHouse = choices(eng);
  const homesAfter = clone(homesFeature.save());
  const out = { entered, aptUids, scene, inHouse, inApartment, backInHouse, homesBefore, homesAfter, poleSlice, eng };
  if (mode === 'multiplayer') mpRun = out;
  return out;
}

for (const mode of ['solo', 'multiplayer']) {
  describe(`#1064 ${mode}: the treehouse shows none of the house's things`, () => {
    let r;
    before(async () => { r = await run(mode); });
    it('the door led into the treehouse', () => {
      assert.equal(r.entered, true);
      assert.equal(r.scene.treehouse, true);
    });
    it('nothing of the house is there to hover or tap in the treehouse', () => {
      const bad = r.inApartment.filter((c) => c.featureId === 'home-street-mp');
      assert.deepEqual(bad.map((c) => `${c.classId}:${c.label}`), [], JSON.stringify(r.inApartment.map((c) => c.classId)));
    });
    it('no piece of the house is a target in the treehouse (by its id)', () => {
      for (const u of r.aptUids) assert.ok(!houseIds.includes(Number(u)), `house piece ${u} in the treehouse`);
    });
    if (mode === 'multiplayer') {
      it('a Note Pole put down in the treehouse never joins the house\'s poles', () => {
        const poles = r.poleSlice?.poles || [];
        assert.deepEqual(poles.filter((p) => p.room === 'house').map((p) => p.id), [1]);
      });
    }
  });
}

/** The Note Pole's place verb online: enabled only where where() says 'street' or 'house'. */
function poleVerbOk(eng) {
  return homeStreetMpFeature.packVerbs('note_pole', eng)[0]?.enabled === true;
}

describe('#1064 R34: only the house scene is the house', () => {
  let eng;
  let stateBefore;
  before(async () => {
    // The online session keeps the first multiplayer engine it was given (home-street-mp ensure): the run above's.
    if (!mpRun) await run('multiplayer');
    eng = mpRun.eng;
    eng.inv.note_pole = 1;
    show('interior', eng);
    await tickAll(eng);
    stateBefore = homesFeature._state;
  });
  after(() => { homesFeature._state = stateBefore; });
  const as = (scene) => { const real = stateBefore(); homesFeature._state = () => ({ ...real, scene }); };

  it('the real house scene marks itself the house, and the pole verb works there', () => {
    assert.equal(stateBefore().scene.place, 'house');
    assert.equal(poleVerbOk(eng), true);
  });
  for (const [name, scene] of [
    ['the apartment', { room: 'interior', apartment: true }],
    ['the treehouse', { room: 'interior', treehouse: true }],
    ['an interior with no mark (a Party Space, any home added later)', { room: 'interior' }],
  ]) {
    it(`${name} is not the house`, () => {
      as(scene);
      try {
        assert.equal(poleVerbOk(eng), false);
        assert.ok(!['house', 'street'].includes(gnomePlaceFor(scene, { inHome: true })));
      } finally { homesFeature._state = stateBefore; }
    });
  }
  it('an upper floor of the house takes a pole (I880, Austin 2026-12-28), never the Gnome', () => {
    const scene = { room: 'interior', houseFloor: 1 };
    as(scene);
    try {
      assert.equal(poleVerbOk(eng), true);
      assert.ok(!['house', 'street'].includes(gnomePlaceFor(scene, { inHome: true })));
    } finally { homesFeature._state = stateBefore; }
  });
  it('a Tower floor is not the house, but a home of its own: a pole may stand there (Austin 2026-12-28)', () => {
    const scene = { room: 'interior', tower: 0 };
    as(scene);
    try {
      assert.equal(poleVerbOk(eng), true);
      assert.ok(!['house', 'street'].includes(gnomePlaceFor(scene, { inHome: true })));
      as({ ...scene, construction: true });
      assert.equal(poleVerbOk(eng), false, 'the floor being built');
    } finally { homesFeature._state = stateBefore; }
  });
  it('the birthday party room is not the house (not a home, even with the house scene left behind)', () => {
    const tsid = eng.streetTsid;
    const ctx = eng.homeContext;
    eng.streetTsid = BDAY_TSID;
    eng.homeContext = () => ({ inHome: false, owned: true, room: 'interior', style: 'meadow' });
    try {
      assert.equal(poleVerbOk(eng), false);
    } finally {
      eng.streetTsid = tsid;
      eng.homeContext = ctx;
    }
  });
  it('the gnome place: the house only for the house scene', () => {
    assert.equal(gnomePlaceFor({ room: 'interior', place: 'house' }, { inHome: true }), 'house');
    assert.equal(gnomePlaceFor({ room: 'interior', houseFloor: 2 }, { inHome: true }), 'house:2');
  });
});
