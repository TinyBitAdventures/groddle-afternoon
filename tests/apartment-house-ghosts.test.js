/**
 * Report #851 (iPhone 402x812, online, live v0.86.0): "Apartments have furniture that cannot be seen
 * showing that they can be interacted with. I think it's the same furniture from my house. I have not
 * placed anything in the apartment. I just purchased it." A tap in the new, empty apartment opened
 * "Choose the thing you want to interact with:" with Steel Metal Chair, Fire and Grounded Uralia
 * Creatures: pieces standing in the player's house.
 *
 * The cause: features/home-street-mp-feature.js where() took any interior scene of your own home that
 * was not a Tower floor or an upper house floor for the house, and v0.86.0's apartment is an interior
 * scene too (homes-feature apartmentScene, scene.apartment). So in the apartment it drew the house's
 * things at the house's coordinates: an invisible "Yours" hit box (furniture_base sale verbs) over every
 * placed piece of the house, the house's Note Poles and Piles of Currants, and a Note Pole put down in
 * the apartment was saved as a house pole. Glitch's apartment was a place of its own (inc_data_pols_prod.js
 * apt01, template LCR13BOJ0PK1E46): nothing of the house was in it.
 *
 * The player's case: tests/fixtures/apartment-holders/lived-in-save.json (24 pieces placed in the house),
 * through the apartment's door into the new apartment, every feature that draws home things asked to draw.
 * Solo and online: the apartment holds only its own door and its balcony's garden; the house still draws
 * all of its own; a pole put down in the apartment is not the house's.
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

const { normalizePlayerSave } = await import('../public/js/player-save.js?v=74641678');
const { APARTMENT_TSID } = await import('../public/js/apartment.js?v=268b79cf');
const { HOME_INTERIOR_TSID } = await import('../public/js/homes.js?v=0c8200a4');
const { homesFeature } = await import('../public/js/features/homes-feature.js?v=717f3de7');
const { homeTowerFeature } = await import('../public/js/features/home-tower-feature.js?v=09b4a2c5');
const { homeStreetMpFeature } = await import('../public/js/features/home-street-mp-feature.js?v=62d3ca50');
const { homeStorageFeature } = await import('../public/js/features/home-storage-feature.js?v=b5f30d9d');
const { trophyInfoFeature } = await import('../public/js/features/trophy-info-feature.js?v=c13b0680');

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
const APT = { street: 'GDOBRNDMU2V2Q34', lot: 180, label: '180 Gregarious Towers', hall: 'Gregarious Towers, floor 1' };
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

  // Through the apartment's door (quarter-feature enterApartment): the trip home lands in the apartment.
  eng.homeTravel = async () => { show('interior', eng); return { ok: true }; };
  const entered = await homesFeature.enterApartment(APT, eng);
  await tickAll(eng);
  const inApartment = choices(eng);
  const aptUids = [...eng.targets].map((t) => t.state?.uid).filter((u) => u != null);
  const scene = homesFeature._state().scene;

  // A Note Pole put down in the apartment (online): not the house's.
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
  return { entered, aptUids, scene, inHouse, inApartment, backInHouse, homesBefore, homesAfter, poleSlice, eng };
}

for (const mode of ['solo', 'multiplayer']) {
  describe(`#851 ${mode}: the apartment shows only its own things, the house all of its own`, () => {
    let r;
    before(async () => { r = await run(mode); });

    it('the door led into the apartment', () => {
      assert.equal(r.entered, true);
      assert.equal(r.scene.apartment, true);
    });

    it('nothing of the house is there to tap in the new apartment: only its door, its balcony\'s railing (#854) and garden', () => {
      const kinds = r.inApartment.map((c) => c.classId).sort();
      assert.deepEqual(kinds, ['apartment_door', 'apartment_railing', 'garden_new'], JSON.stringify(r.inApartment));
      for (const c of r.inApartment) assert.notEqual(c.featureId, 'home-street-mp', `a house thing in the apartment: ${c.label}`);
    });

    it('the house still has every piece of its own, nothing moved and nothing lost', () => {
      assert.deepEqual(r.homesAfter.decor.placed, r.homesBefore.decor.placed);
      assert.deepEqual(r.homesAfter.decor.storage, r.homesBefore.decor.storage);
      assert.deepEqual(r.homesAfter.apartment?.placed || [], [], 'the apartment holds nothing');
      assert.deepEqual(r.inHouse.map((c) => c.classId).sort(), r.backInHouse.map((c) => c.classId).sort(), 'the house draws the same things after the visit');
      assert.ok(r.inHouse.some((c) => c.classId === 'home_door'), 'the house has its own door');
      assert.ok(r.inHouse.some((c) => c.classId === 'home_storage'), 'the house\'s cabinet and box still open');
    });

    if (mode === 'multiplayer') {
      it('the house itself keeps its sale hit boxes and Note Pole (the fix leaves the house alone)', () => {
        const sales = r.inHouse.filter((c) => c.classId === 'mp_furn_sale');
        assert.ok(sales.length >= 10, `the house's pieces take their sale verbs (${sales.length})`);
        assert.ok(r.inHouse.some((c) => c.classId === 'mp_note_pole'), 'the house\'s Note Pole');
      });

      it('a Note Pole put down in the apartment never joins the house\'s poles', () => {
        const poles = r.poleSlice?.poles || [];
        assert.deepEqual(poles.filter((p) => p.room === 'house').map((p) => p.id), [1], 'only the house\'s own pole is a house pole');
        assert.equal(r.eng.inv.note_pole, 1, 'the pole stays in the pack');
      });
    }

    it('no piece of the house is a target in the apartment (by its id)', () => {
      for (const u of r.aptUids) assert.ok(!houseIds.includes(Number(u)), `house piece ${u} in the apartment`);
    });
  });
}
