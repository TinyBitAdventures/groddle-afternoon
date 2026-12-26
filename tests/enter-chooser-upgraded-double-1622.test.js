/**
 * Report #1622 (desktop, online, live v0.116.0, in their house): "When in your house and hitting enter
 * to interact with a group of items, furniture that has been upgraded is showing double, once with the
 * unupgraded form and again with the upgraded form." The Enter chooser ("Choose the thing you want to
 * interact with:") listed each of three Steel Metal Chairs twice: once with the steel art, once with the
 * plain wooden Chair's.
 *
 * The cause: online, features/home-street-mp-feature.js drawSales put an invisible "Yours" hit box
 * (furniture_base's sale verbs) over every sellable piece of your house, while features/seats-feature.js
 * gave each seat its own Sit target (and homes-feature its lamps, fireplace-feature its fireplace). Two
 * targets for one piece: Enter listed both (enter-chooser.js buildEnterChoices groups only garden
 * cells), and a click took the sale box in front (z 13 over the seat's 12), so Sit and a lamp's switch
 * were out of a click's reach online. The seat's tile named the base art (furnitureDef), never the
 * piece's style, so the upgraded chair's second tile was wooden. Only cabinets and boxes were spared
 * (Ticket 51: their sale verbs join the storage target and no sale box is drawn).
 *
 * Glitch had one itemstack per piece, Sit and the sale verbs in one menu (furniture_chair.js verbs,
 * furniture_base.js set_sale_price). Now a piece with a target of its own keeps that one: the sale box
 * stands aside (absent) and its verbs join that target, and the seat's tile shows the piece's style.
 *
 * Run: node --test tests/enter-chooser-upgraded-double-1622.test.js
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
// The site answers nothing for sale (the drawing below needs none of it).
globalThis.fetch = async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({}), text: async () => '' });

const { normalizePlayerSave } = await import('../public/js/player-save.js?v=18db190d');
const { HOME_INTERIOR_TSID } = await import('../public/js/homes.js?v=428eeafd');
const { createFeatureHost } = await import('../public/js/feature-host.js?v=b970334f');
const { buildEnterChoices } = await import('../public/js/enter-chooser.js?v=8c0305a1');
const { homesFeature } = await import('../public/js/features/homes-feature.js?v=7369d4e6');
const { homeStreetMpFeature } = await import('../public/js/features/home-street-mp-feature.js?v=4b646fa5');
const { homeStorageFeature } = await import('../public/js/features/home-storage-feature.js?v=2772b71d');
const { seatsFeature } = await import('../public/js/features/seats-feature.js?v=ae9b7a2d');
const { fireplaceFeature } = await import('../public/js/features/fireplace-feature.js?v=b92d9982');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
  if (fetchBefore === undefined) delete globalThis.fetch;
  else globalThis.fetch = fetchBefore;
});

const RAW = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures/apartment-holders/lived-in-save.json'), 'utf8'));
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const STEEL = '14';
const STEEL_ART = 'assets/sprites/furniture/upgrades/furniture_chair/14@3x.webp';
const CHAIRS = [1, 101, 102];
const FEATURES = [homesFeature, homeStreetMpFeature, homeStorageFeature, seatsFeature, fireplaceFeature];
const client = { me: { id: 956, name: 'Owner' }, state: 'online', street: '', on: () => () => {}, send: () => true };

function makeEngine(mode) {
  const targets = new Set();
  const base = {
    mode,
    started: true,
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    streetTsid: HOME_INTERIOR_TSID,
    targets,
    get interactables() { return [...targets]; },
    data: {},
    inv: {},
    pc: null,
    learnedSkills: [],
    player: { x: 1400, y: 620 },
    param: () => null,
    save() {},
    setData(k, v) { base.data[k] = v; },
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
      const t = { classId: 'garden_new', opts, sprite: new Display(), state: {} };
      targets.add(t);
      return t;
    },
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

/** The player's house: three Steel Metal Chairs side by side, as in the report. */
async function run(mode) {
  const save = normalizePlayerSave(JSON.parse(JSON.stringify(RAW)));
  const placed = save.systems.features.homes.decor.placed;
  const chair = placed.find((p) => p.id === 1);
  chair.upgradeId = STEEL;
  placed.push({ ...chair, id: 101, x: chair.x + 90 }, { ...chair, id: 102, x: chair.x + 180 });
  const eng = makeEngine(mode);
  eng.pc = save.player;
  homesFeature.restore(save.systems.features.homes, eng);
  homeStreetMpFeature.restore({ poles: [], nextPole: 1 }, eng);
  const scene = homesFeature.homeScene('interior', eng);
  scene.spawnTargets?.();
  scene.enter?.();
  for (let i = 0; i < 3; i += 1) {
    const now = Date.now() + i * 1000;
    // game.js asks every feature each frame (homes-feature draws on its own, in enter() above).
    for (const f of FEATURES) if (f !== homesFeature) f.onTick?.(16, now, eng);
    await wait(5);
  }
  const host = createFeatureHost(FEATURES, { onError: (where, err) => { throw err; } });
  // What Enter reaches: game.js interactReach skips an absent target.
  const live = [...eng.targets].filter((t) => !t.absent);
  return { eng, host, live, placed };
}

const pieceOf = (t) => {
  const st = t?.state || {};
  if (st.uid != null) return Number(st.uid);
  const m = /^h:(\d+)$/.exec(String(st.key || ''));
  return m ? Number(m[1]) : null;
};

for (const mode of ['multiplayer', 'solo']) {
  describe(`#1622 ${mode}: one Enter choice per piece of furniture`, () => {
    let r;
    before(async () => { r = await run(mode); });

    it('every placed piece is one thing to Enter, never two', () => {
      const byPiece = new Map();
      for (const t of r.live) {
        const id = pieceOf(t);
        if (id == null) continue;
        byPiece.set(id, [...(byPiece.get(id) || []), t.classId]);
      }
      for (const [id, kinds] of byPiece) assert.equal(kinds.length, 1, `piece ${id} is ${kinds.length} targets: ${kinds.join(', ')}`);
      for (const id of CHAIRS) assert.ok(byPiece.has(id), `chair ${id} is still there to Enter`);
    });

    it('the chooser lists the three Steel Metal Chairs three times, each with the steel art', () => {
      const choices = buildEnterChoices({ near: r.live.map((target) => ({ target, distance: 10 })) });
      const chairs = choices.filter((c) => c.label === 'Steel Metal Chair');
      assert.equal(chairs.length, 3, JSON.stringify(chairs.map((c) => c.target.classId)));
      for (const c of chairs) assert.equal(c.target.chooserIcon, STEEL_ART, 'the piece as it is styled, never the plain wooden Chair');
    });

    it('the chair\'s one menu has Sit and its style', () => {
      const seat = r.live.find((t) => t.classId === 'home_seat' && pieceOf(t) === 1);
      assert.ok(seat, 'the chair is a seat');
      const ids = (r.host.verbsFor(seat, r.eng) || []).map((v) => v.id);
      assert.ok(ids.includes('seat_sit'), ids.join(','));
      assert.ok(ids.includes('change_style'), `Change style on the chair: ${ids.join(',')}`);
      assert.equal(new Set(ids).size, ids.length, `no row twice: ${ids.join(',')}`);
    });

    if (mode === 'multiplayer') {
      it('the sale verbs join the piece\'s own target (a chair, a lamp, the fireplace), as a cabinet\'s do', () => {
        for (const id of [1, 12, 13]) {
          const own = r.live.find((t) => pieceOf(t) === id);
          assert.ok(own, `piece ${id} has a target`);
          assert.notEqual(own.classId, 'mp_furn_sale', `piece ${id} keeps its own target, not the sale box`);
          const ids = (r.host.verbsFor(own, r.eng) || []).map((v) => v.id);
          assert.ok(ids.includes('furn_set_price'), `Set price on ${own.classId}: ${ids.join(',')}`);
          assert.equal(new Set(ids).size, ids.length, `no row twice on ${own.classId}: ${ids.join(',')}`);
        }
      });

      it('Set price from the chair\'s own menu reaches the sale (runVerbOverride, as a cabinet\'s)', () => {
        const seat = r.live.find((t) => t.classId === 'home_seat' && pieceOf(t) === 1);
        assert.equal(r.host.query('runVerbOverride', seat, 'furn_set_price', r.eng), true);
        assert.equal(r.host.query('runVerbOverride', seat, 'seat_sit', r.eng), null, 'Sit stays the seat\'s own');
      });

      it('a piece with no target of its own keeps its sale box (a table)', () => {
        const table = r.live.find((t) => pieceOf(t) === 6);
        assert.equal(table?.classId, 'mp_furn_sale');
      });

      it('the sale box stays registered under a covered piece (its price tag and pick come back if the seat goes)', () => {
        const sale = [...r.eng.targets].find((t) => t.classId === 'mp_furn_sale' && pieceOf(t) === 1);
        assert.ok(sale, 'still drawn');
        assert.equal(sale.absent, true);
      });
    }
  });
}
