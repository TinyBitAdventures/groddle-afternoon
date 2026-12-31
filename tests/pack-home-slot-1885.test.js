/**
 * #1885 (R76): what leaves the pack for a moment and comes back by itself (the Funpickle, a Cubimal
 * racing or battling) comes back to the bag and slot it left, as Glitch's former_container and
 * former_slot (items/special_item_that_only_beta_testers_get.js 353-354, 589; npc_cubimal_chick.js
 * 146-147, 969; npc_combat_cubimal.js 1088). One mechanism: bags-feature packGoesOut and packComesBack,
 * pack-slots.js putBack. Places only: no count ever changes. The real features on the real feature host.
 * Run: node --test tests/pack-home-slot-1885.test.js
 */
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';

import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { addItem, countItem, createInventory, removeItem } from '../public/js/inventory.js?v=f2b875a0';
import { bindToolInventory, copyTags, createToolConditionState, setCopyTag } from '../public/js/tools.js?v=80a326a2';
import { ensureCubimalItems } from '../public/js/cubimals.js?v=82649e36';
import { putBack, unitPlaces } from '../public/js/pack-slots.js?v=7129d88f';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=0c660d15';
import { cubimalRaceFeature } from '../public/js/features/cubimal-race-feature.js?v=722da31b';
import { cubimalBattleFeature } from '../public/js/features/cubimal-battle-feature.js?v=14bdd31b';
import { funpickleFeature } from '../public/js/features/funpickle-feature.js?v=5d7d5a86';

ensureCubimalItems();
const PICKLE = 'special_item_that_only_beta_testers_get';
const CHICK = 'npc_cubimal_chick';
const CRAB = 'npc_cubimal_crab';
const CASE = 'bag_cubimal_case';

class Sprite {
  constructor() {
    Object.assign(this, { anchor: { set() {} }, scale: { x: 1, y: 1, set() {} }, x: 0, y: 0, destroyed: false });
  }
  gotoAndStop() {}
  gotoAndPlay() {}
  play() {}
  destroy() { this.destroyed = true; }
}

/** The realtime server's side of a battle, as far as the feature hears it. */
function fakeClient() {
  const on = new Map();
  return {
    state: 'online', me: { id: 7 }, sent: [],
    on(kind, fn) { on.set(kind, [...(on.get(kind) || []), fn]); return () => {}; },
    send(kind, msg) { this.sent.push({ kind, ...msg }); return true; },
    emit(kind, msg) { for (const fn of on.get(kind) || []) fn(msg); },
  };
}

/**
 * A pack laid out as `layout` ({ pack: [...], <bag key>: [...] }, '@b1' a bag in the row; `cls` its
 * class), on the real host. A chick named 'Bob' is written ['npc_cubimal_chick', 'Bob'].
 */
function game(layout, { packing = 'tight', cls = {}, mp = false } = {}) {
  const inv = createInventory({});
  for (const c of Object.keys(inv)) delete inv[c];
  const toolState = bindToolInventory(createToolConditionState(), inv);
  const prefs = { bags: [], place: {}, n: {} };
  const names = {};
  const addStack = (e) => {
    const [c, name] = Array.isArray(e) ? e : [e, null];
    if (!c) return '';
    addItem(inv, c, 1);
    (names[c] ||= []).push(name);
    return c;
  };
  prefs.place.pack = layout.pack.map((e) => {
    if (typeof e !== 'string' || !e.startsWith('@')) return addStack(e);
    const key = e.slice(1);
    prefs.bags.push({ key, cls: cls[key] || 'bag_bigger' });
    addItem(inv, cls[key] || 'bag_bigger', 1);
    prefs.place[key] = (layout[key] || []).map(addStack);
    return e;
  });
  for (const [k, list] of Object.entries(prefs.place)) prefs.n[k] = list.map((e) => (e && !e.startsWith('@') ? 1 : 0));
  for (const [c, list] of Object.entries(names)) list.forEach((name, i) => { if (name) setCopyTag(toolState, c, i, name); });
  const client = mp ? fakeClient() : null;
  let host = null;
  const said = [];
  const buffs = new Set();
  const engine = {
    PIXI: { AnimatedSprite: Sprite, Texture: { EMPTY: {} } },
    mode: mp ? 'multiplayer' : 'solo', started: true, inv, toolState,
    pc: { level: 40, mood: 100, moodMax: 200, energy: 100, imaginationUpgrades: [] },
    player: { x: 1000, y: 500, facing: 'right' }, streetTsid: 'GTEST', worldW: 3000,
    platforms: [{ x1: 0, y1: 500, x2: 3000, y2: 500 }], localCompanions: [],
    hasBuff: (b) => buffs.has(b), applyBuff: (b) => (buffs.add(b), { ok: true }), removeBuff: (b) => buffs.delete(b), buffRow: () => null,
    busy: () => false, register: (t) => t, unregister() {}, transientInstance: () => false, placement: () => [],
    pushActivity: (t) => said.push(t), toast: (t) => said.push(t), playSound() {}, playSoundLoop: () => null, say() {}, floatText() {}, achievement() {},
    dropWorldStack: () => ({ ok: true }), setData() {}, updateHud() { engine.refreshPack(); }, save() {},
    param: (k) => ({ funpicklepower: 'moonwalk' })[k] ?? null, whoIsHere: () => ['Ur'],
    refreshPack() { bagsFeature.packLayout(engine); },
    query: (hook, ...args) => (hook === 'realtimeClient' ? client : host.query(hook, ...args)),
  };
  const boot = (slices) => {
    host = createFeatureHost([bagsFeature, cubimalRaceFeature, funpickleFeature, cubimalBattleFeature]);
    bagsFeature.init(engine);
    engine.started = false;
    host.restore(slices, engine);
    engine.started = true;
    engine.refreshPack();
  };
  boot({ bags: { v: 1, prefs, migrated: true, starter: 'none', ...(packing === 'fixed' ? { packing } : {}) } });
  const g = {
    engine, inv, client, said,
    /** Everything in its slot, a named figure as 'npc_cubimal_chick=Bob'. */
    slots() {
      const l = bagsFeature.packLayout(engine);
      const seen = {};
      const tagAt = {};
      for (const c of new Set(Object.keys(inv))) if (/cubimal/.test(c)) unitPlaces(l, c).forEach((p, r) => { tagAt[`${p.container}:${p.index}`] = copyTags(toolState, c)[r]; });
      for (const [k, b] of [['pack', l.pack], ...Object.entries(l.bags)]) {
        seen[k] = b.slots.map((s, i) => (s.kind === 'bag' ? `@${s.key}` : s.kind === 'empty' ? '' : tagAt[`${k}:${i}`] ? `${s.cls}=${tagAt[`${k}:${i}`]}` : s.cls));
      }
      return seen;
    },
    rock: () => bagsFeature.packLayout(engine).rock,
    counts: () => Object.fromEntries(Object.entries(inv).filter(([, n]) => n > 0).sort()),
    tick(ms) {
      for (let left = ms; left > 0; left -= 100) {
        mock.timers.tick(Math.min(100, left));
        for (const f of [cubimalRaceFeature, funpickleFeature, cubimalBattleFeature]) f.onTick(100, 0, engine);
      }
    },
    pickle: () => funpickleFeature.runPackVerb(PICKLE, 'admire', engine),
    race: (c, copy = 0) => cubimalRaceFeature.runPackVerb(c, 'cubimal_race', engine, { copy }),
    battle: (c, copy = 0) => cubimalBattleFeature.runPackVerb(c, 'cubimal_battle_r', engine, { copy }) || cubimalBattleFeature.runPackVerb(c, cubimalBattleFeature.packVerbs(c, engine)[0].id, engine, { copy }),
    pickUpFighter: () => cubimalBattleFeature.runVerb({ classId: 'cubimal_fighter' }, 'cubimal_battle_pickup', engine),
    /** Save, and load it on a fresh page. `edit` changes the save on the way (what the site may do to it). */
    reload(edit = null) {
      const saved = JSON.parse(JSON.stringify({ features: host.save(), inv: { ...inv }, tools: toolState }));
      edit?.(saved);
      cubimalRaceFeature.onStreetClear({ ...engine, inv: createInventory({}), toolState: null, query: () => null });
      for (const c of Object.keys(inv)) delete inv[c];
      Object.assign(inv, saved.inv);
      for (const c of Object.keys(toolState)) delete toolState[c];
      Object.assign(toolState, createToolConditionState(saved.tools));
      boot(saved.features);
      return saved;
    },
  };
  return g;
}

/** Each of the three: how it leaves, and how it comes back by itself. */
const WAYS = [
  { name: 'the Funpickle', cls: PICKLE, out: (g) => g.pickle(), back: (g) => g.tick(6200) },
  { name: 'a Cubimal after a race', cls: CHICK, out: (g) => g.race(CHICK), back: (g) => g.tick(16_000) },
  { name: 'a Cubimal after a battle', cls: CHICK, out: (g) => g.battle(CHICK), back: (g) => g.pickUpFighter() },
];

beforeEach(() => mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_000_000 }));
afterEach(() => { mock.timers.reset(); mock.restoreAll(); });

for (const packing of ['tight', 'fixed']) {
  describe(`#1885: back in the slot it left (${packing})`, () => {
    for (const w of WAYS) {
      it(`${w.name}: a full row of bags, the tenth one's middle slot`, () => {
        const keys = Array.from({ length: 16 }, (_, i) => `b${i + 1}`);
        const g = game({ pack: keys.map((k) => `@${k}`), ...Object.fromEntries(keys.map((k) => [k, k === 'b10' ? ['apple', w.cls, 'cherry'] : ['meat']])) }, { packing });
        const before = g.slots();
        const counts = g.counts();
        w.out(g);
        assert.equal(countItem(g.inv, w.cls), 0, 'it is out');
        assert.ok(!JSON.stringify(g.slots()).includes(w.cls));
        w.back(g);
        assert.deepEqual(g.slots(), before);
        assert.deepEqual(g.counts(), counts);
      });

      it(`${w.name}: a slot in the pack row, with bags and room beside it`, () => {
        const g = game({ pack: ['apple', w.cls, '@b1', 'cherry'], b1: ['meat'] }, { packing });
        const before = g.slots();
        w.out(g);
        w.back(g);
        assert.deepEqual(g.slots(), before);
      });

      it(`${w.name}: a save and reload while it is out`, () => {
        const g = game({ pack: ['@b1', '@b2'], b1: ['meat'], b2: ['apple', w.cls, 'cherry'] }, { packing });
        const before = g.slots();
        const counts = g.counts();
        w.out(g);
        g.reload();
        g.tick(200);
        assert.deepEqual(g.slots(), before);
        assert.deepEqual(g.counts(), counts);
        assert.equal(bagsFeature.save().out, undefined, 'nothing is out any more');
        g.reload();
        g.tick(200);
        assert.deepEqual(g.slots(), before);
      });

      it(`${w.name}: its bag filled up meanwhile, so it goes where anything new does`, () => {
        const g = game({ pack: ['@b1', '@b2'], b1: ['meat'], b2: [w.cls, ...Array(15).fill('hoe')] }, { packing });
        w.out(g);
        addItem(g.inv, 'pick', 1);
        g.engine.refreshPack();
        assert.equal(bagsFeature.packMove({ container: 'pack', index: 2 }, { bag: 'b2' }, g.engine).ok, true);
        g.engine.refreshPack();
        const held = g.slots().b2;
        const counts = g.counts();
        w.back(g);
        assert.deepEqual(g.slots(), { pack: ['@b1', '@b2', w.cls], b1: ['meat'], b2: held }, 'nobody else moved');
        assert.deepEqual(g.counts(), { ...counts, [w.cls]: 1 });
      });

      it(`${w.name}: its bag left meanwhile, and a new bag took the bag's old key`, () => {
        const g = game({ pack: ['@b1', '@b2'], b1: ['meat'], b2: ['apple', w.cls, 'cherry'] }, { packing });
        w.out(g);
        assert.equal(bagsFeature.packTakeBag('b2', g.engine).ok, true);
        assert.equal(bagsFeature.packGiveBag('bag_bigger', [{ cls: 'plum', count: 1 }], g.engine).key, 'b2');
        w.back(g);
        assert.deepEqual(g.slots(), { pack: ['@b1', '@b2', w.cls], b1: ['meat'], b2: ['plum'] });
        assert.equal(countItem(g.inv, w.cls), 1);
      });

      it(`${w.name}: its bag is on its way out (a drop waiting for the server), so it is not put in it`, () => {
        const g = game({ pack: ['@b1', '@b2'], b1: ['meat'], b2: [w.cls] }, { packing });
        w.out(g);
        assert.equal(bagsFeature.packBagLeaves('b2', g.engine, { drop: true }), true);
        w.back(g);
        assert.deepEqual(g.slots(), { pack: ['@b1', '@b2', w.cls], b1: ['meat'], b2: [] });
        removeItem(g.inv, 'bag_bigger', 1);
        assert.equal(bagsFeature.packBagGoes('b2', g.engine), true, 'that bag is the one that leaves (R76)');
      });

      it(`${w.name}: a full pack, and the magic rock's thing took the room`, () => {
        const g = game({ pack: [w.cls, ...Array(15).fill('hoe')] }, { packing });
        addItem(g.inv, 'pick', 1);
        assert.deepEqual(g.rock(), { pick: 1 });
        w.out(g);
        assert.deepEqual(g.rock(), {});
        const held = g.slots();
        // A figure in a battle is refused its Pick up in a full pack; leaving the street brings it home.
        w.back(g);
        cubimalBattleFeature.onStreetClear(g.engine);
        assert.deepEqual(g.slots(), held);
        assert.deepEqual(g.rock(), { [w.cls]: 1 }, 'held by the rock, not lost');
        assert.equal(countItem(g.inv, w.cls), 1);
      });
    }
  });
}

describe('#1885: fixed slots, the slot taken meanwhile', () => {
  for (const w of WAYS) {
    it(`${w.name}: the same bag's first empty slot; what took its slot stays`, () => {
      const g = game({ pack: ['@b1', '@b2'], b1: ['meat'], b2: ['apple', w.cls, 'cherry'] }, { packing: 'fixed' });
      w.out(g);
      assert.equal(bagsFeature.packMove({ container: 'b1', index: 0 }, { container: 'b2', index: 1 }, g.engine).ok, true);
      w.back(g);
      assert.deepEqual(g.slots(), { pack: ['@b1', '@b2'], b1: [], b2: ['apple', 'meat', 'cherry', w.cls] });
    });
  }
});

describe('#1885: several out at once', () => {
  const four = { pack: ['@b1', '@b2'], b1: ['meat'], b2: [[CHICK, 'Ada'], [CRAB, 'Cy'], [CHICK, 'Bob'], 'plum', [CHICK, 'Dot']] };
  for (const packing of ['tight', 'fixed']) {
    it(`two of a kind and another race and battle: each back in its own slot with its own name (${packing})`, () => {
      const g = game(four, { packing });
      const before = g.slots();
      const counts = g.counts();
      assert.deepEqual(before.b2, [`${CHICK}=Ada`, `${CRAB}=Cy`, `${CHICK}=Bob`, 'plum', `${CHICK}=Dot`]);
      g.race(CHICK, 0);
      g.tick(300);
      g.battle(CHICK, 0);
      g.race(CRAB, 0);
      assert.deepEqual(g.slots().b2.filter(Boolean), ['plum', `${CHICK}=Dot`]);
      g.pickUpFighter();
      assert.deepEqual(g.slots().b2.filter(Boolean), [`${CHICK}=Bob`, 'plum', `${CHICK}=Dot`]);
      g.tick(16_000);
      assert.deepEqual(g.slots(), before);
      assert.deepEqual(g.counts(), counts);
    });

    it(`the same, through a reload (${packing})`, () => {
      const g = game(four, { packing });
      const before = g.slots();
      const counts = g.counts();
      g.race(CHICK, 1);
      g.race(CRAB, 0);
      g.battle(CHICK, 0);
      g.reload();
      assert.deepEqual(g.slots(), before);
      assert.deepEqual(g.counts(), counts);
    });
  }

  it('leaving the street brings them all home to their slots', () => {
    const g = game(four);
    const before = g.slots();
    g.race(CHICK, 0);
    g.race(CRAB, 0);
    g.battle(CHICK, 0);
    cubimalRaceFeature.onStreetClear(g.engine);
    cubimalBattleFeature.onStreetClear(g.engine);
    assert.deepEqual(g.slots(), before);
  });

  it('one of the class bought while it races does not take its place', () => {
    const g = game({ pack: ['@b1'], b1: ['apple', [CHICK, 'Ada'], 'cherry'] });
    g.race(CHICK);
    addItem(g.inv, CHICK, 1);
    g.engine.refreshPack();
    g.tick(16_000);
    assert.deepEqual(g.slots(), { pack: ['@b1', CHICK], b1: ['apple', `${CHICK}=Ada`, 'cherry'] });
    assert.equal(countItem(g.inv, CHICK), 2);
  });

  it('a Cubimal Case keeps its order', () => {
    const g = game({ pack: ['@b1'], b1: [[CHICK, 'Ada'], CRAB, 'npc_cubimal_piggy'] }, { cls: { b1: CASE } });
    const before = g.slots();
    g.race(CHICK);
    g.tick(16_000);
    assert.deepEqual(g.slots(), before);
  });
});

describe('#1885: online', () => {
  const layout = { pack: ['@b1', '@b2'], b1: ['meat'], b2: ['apple', [CHICK, 'Ada'], 'cherry'] };
  it('a battle the server sends home, refuses or never answers gives the figure back to its slot', () => {
    for (const end of [
      (g) => g.client.emit('msg:cubi_home', { id: 7, why: 'lost' }),
      (g) => g.client.emit('error', { code: 'cubi_battle', message: 'no' }),
      (g) => g.tick(5200),
    ]) {
      const g = game(layout, { mp: true });
      const before = g.slots();
      const counts = g.counts();
      g.battle(CHICK);
      assert.equal(countItem(g.inv, CHICK), 0);
      end(g);
      assert.deepEqual(g.slots(), before);
      assert.deepEqual(g.counts(), counts);
      g.client.emit('msg:cubi_home', { id: 7, why: 'lost' });
      assert.deepEqual(g.counts(), counts, 'a late answer gives nothing more');
    }
  });

  it('the site took the figure out of the save: the slot kept for it makes nothing', () => {
    for (const w of WAYS) {
      const g = game({ pack: ['@b1', '@b2'], b1: ['meat'], b2: ['apple', w.cls, 'cherry'] }, { mp: true });
      w.out(g);
      const counts = g.counts();
      const saved = g.reload((s) => {
        s.features['cubimal-race'].out = [];
        s.features['cubimal-battle'].out = null;
        s.features.funpickle.out = false;
      });
      assert.equal(saved.features.bags.out.length, 1);
      g.tick(200);
      assert.deepEqual(g.counts(), counts);
      assert.deepEqual(g.slots().b2.filter(Boolean), ['apple', 'cherry']);
      g.tick(5 * 60_000 + 200);
      g.engine.refreshPack();
      assert.equal(bagsFeature.save().out, undefined, 'and is forgotten');
    }
  });

  it('a correction that took it as it came back leaves nothing in its slot', () => {
    const g = game(layout, { mp: true });
    g.battle(CHICK);
    g.engine.refreshPack = () => {};
    g.client.emit('msg:cubi_home', { id: 7, why: 'lost' });
    removeItem(g.inv, CHICK, 1);
    assert.deepEqual(g.slots(), { pack: ['@b1', '@b2'], b1: ['meat'], b2: ['apple', 'cherry'] });
  });
});

describe('#1885: a Cubimal being set free', () => {
  const layout = { pack: ['@b1', '@b2'], b1: ['meat', [CHICK, 'Zed']], b2: ['apple', [CHICK, 'Ada'], 'cherry', [CHICK, 'Bob']] };
  /** Yes to the conversation; `done` is game.js's set free: what it answers when the figure flies off. */
  const free = (g, copy, done) => {
    g.engine.scriptedDialogue = ({ onComplete }) => onComplete();
    cubimalRaceFeature.confirmCubimalFree(CHICK, g.engine, done, copy);
  };
  for (const packing of ['tight', 'fixed']) {
    it(`refused: back in its slot with its name (${packing})`, () => {
      for (const leave of [(g) => g.tick(4000), (g) => cubimalRaceFeature.onStreetClear(g.engine)]) {
        const g = game(layout, { packing });
        const before = g.slots();
        const counts = g.counts();
        free(g, 1, () => ({ ok: false }));
        assert.equal(countItem(g.inv, CHICK), 2);
        leave(g);
        assert.deepEqual(g.slots(), before);
        assert.deepEqual(g.counts(), counts);
        assert.equal(bagsFeature.save().out, undefined);
      }
    });

    it(`set free: it is gone, the others keep their slots and names, nothing is kept for it (${packing})`, () => {
      const g = game(layout, { packing });
      const others = g.slots();
      free(g, 1, () => { removeItem(g.inv, CHICK, 1); return { ok: true }; });
      g.tick(4000);
      others.b2[1] = '';
      if (packing === 'tight') others.b2.splice(1, 1);
      assert.deepEqual(g.slots(), others);
      assert.equal(countItem(g.inv, CHICK), 2);
      assert.equal(bagsFeature.save().out, undefined);
    });

    it(`a reload while it says goodbye, another of its kind racing: both back in their own slots (${packing})`, () => {
      const g = game(layout, { packing });
      const before = g.slots();
      const counts = g.counts();
      free(g, 1, () => ({ ok: false }));
      g.race(CHICK, 1);
      g.reload();
      assert.deepEqual(g.slots(), before);
      assert.deepEqual(g.counts(), counts);
    });
  }
});

describe('#1885: a save edited by hand', () => {
  it('odd rows are dropped, and a place it could not have been is refused', () => {
    const g = game({ pack: ['@b1', '@b2'], b1: [], b2: [CHICK] }, { cls: { b1: 'bag_toolbox_red' } });
    g.race(CHICK);
    g.reload((s) => { s.features.bags.out = [null, 7, { by: 'cubimal-race', cls: CHICK, container: '<b>', slot: 1 }, { by: 'cubimal-race', cls: CHICK, container: 'b1', slot: 0 }]; });
    assert.deepEqual(g.slots(), { pack: ['@b1', '@b2', CHICK], b1: [], b2: [] });
    assert.equal(countItem(g.inv, CHICK), 1);
  });

  it('putBack refuses a bag gone, in the rock or full, and never writes over a slot', () => {
    const prefs = { bags: [{ key: 'b1', cls: 'bag_generic' }, { key: 'b2', cls: 'bag_generic' }], place: { pack: ['@b1'], b1: Array(10).fill('hoe') }, n: { pack: [0], b1: Array(10).fill(1) } };
    for (const container of ['b1', 'b2', 'b9', '']) assert.equal(putBack(prefs, CHICK, { container, index: 0 }), null, container);
    const res = putBack(prefs, CHICK, { container: 'pack', index: 0 });
    assert.deepEqual(res.prefs.place.pack, ['@b1', CHICK]);
  });
});

describe('#1885: any mix of it keeps every count, and nobody else moves', () => {
  /** A small seeded generator, so a failure can be run again. */
  const rng = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (const packing of ['tight', 'fixed']) {
    it(`80 random runs (${packing})`, () => {
      for (let seed = 1; seed <= 80; seed += 1) {
        const r = rng(seed);
        mock.method(Math, 'random', rng(seed + 1000));
        mock.method(Math, 'random', rng(seed + 1000));
        const int = (n) => Math.floor(r() * n);
        const g = game({ pack: ['@b1', 'apple', '@b2', PICKLE, '@b3'], b1: [[CHICK, 'Ada'], 'meat', [CRAB, 'Cy']], b2: ['plum', [CHICK, 'Bob'], 'cherry'], b3: [] }, { packing });
        const total = () => {
          const c = g.counts();
          const s = JSON.parse(JSON.stringify({ r: cubimalRaceFeature.save().out, b: cubimalBattleFeature.save().out?.c, f: funpickleFeature.save().out }));
          for (const x of [...s.r, s.b, s.f ? PICKLE : null]) if (x) c[x] = (c[x] || 0) + 1;
          return Object.fromEntries(Object.entries(c).sort());
        };
        const want = total();
        const change = (cls, n) => { want[cls] = (want[cls] || 0) + n; if (!want[cls]) delete want[cls]; };
        const log = [];
        for (let i = 0; i < 25; i += 1) {
          const op = int(9);
          log.push(op);
          const cls = [CHICK, CRAB][int(2)];
          if (op === 0 && countItem(g.inv, PICKLE)) g.pickle();
          else if (op === 1 && countItem(g.inv, cls)) g.race(cls, int(countItem(g.inv, cls)));
          else if (op === 2 && countItem(g.inv, cls)) g.battle(cls, int(countItem(g.inv, cls)));
          else if (op === 3) g.pickUpFighter();
          else if (op === 4) g.tick(int(9000));
          else if (op === 5) { addItem(g.inv, 'hoe', 1); change('hoe', 1); g.engine.refreshPack(); }
          else if (op === 6 && countItem(g.inv, 'hoe')) { removeItem(g.inv, 'hoe', 1); change('hoe', -1); g.engine.refreshPack(); }
          else if (op === 7) { g.reload(); g.tick(200); }
          else if (op === 8) {
            // Bags with no gap only: with Fixed slots one with a gap goes down without its things' names (not #1885).
            const key = ['b1', 'b2', 'b3'][int(3)];
            if (g.slots()[key]?.includes('')) continue;
            const res = bagsFeature.packTakeBag(key, g.engine);
            if (res.ok) assert.equal(bagsFeature.packGiveBag(res.cls, res.contents, g.engine).ok, true);
          }
          const l = bagsFeature.packLayout(g.engine);
          for (const [c, n] of Object.entries(g.counts())) assert.equal((l.slotted[c] || 0) + (l.rock[c] || 0), n, `seed ${seed} ${log}: ${c}`);
          assert.deepEqual(total(), Object.fromEntries(Object.entries(want).sort()), `seed ${seed} ${log}`);
        }
        g.pickUpFighter();
        g.tick(16_000);
        const names = [...copyTags(g.engine.toolState, CHICK), ...copyTags(g.engine.toolState, CRAB)].filter(Boolean).sort();
        assert.deepEqual(names, ['Ada', 'Bob', 'Cy'], `seed ${seed} ${log}`);
        assert.equal(bagsFeature.save().out, undefined, `seed ${seed} ${log}: nothing left out`);
      }
    });
  }
});

describe('I818: the open bag shuts for a race that starts in it, and opens again after', () => {
  const open = () => bagsFeature.packOpenBag();
  const inBag = (extra = {}, opts = {}) => {
    const g = game({ pack: ['@b1', '@b2', CRAB], b1: ['meat'], b2: ['apple', CHICK, 'cherry'], ...extra }, opts);
    g.open = (k) => bagsFeature.packToggleBag(k, g.engine);
    g.open('b2');
    return g;
  };
  for (const packing of ['tight', 'fixed']) {
    it(`shut during the race, open once the racer is back in its slot (${packing})`, () => {
      const g = inBag({}, { packing });
      const before = g.slots();
      g.race(CHICK);
      assert.equal(open(), '');
      g.tick(1500);
      assert.equal(open(), '', 'and stays shut while it is out');
      g.tick(16_000);
      assert.deepEqual(g.slots(), before);
      assert.equal(open(), 'b2');
    });
  }

  it('a racer from the pack row, or from another bag, leaves the open bag alone', () => {
    const g = inBag();
    g.race(CRAB);
    assert.equal(open(), 'b2');
    g.tick(16_000);
    assert.equal(open(), 'b2');
    g.open('b1');
    g.race(CHICK);
    assert.equal(open(), 'b1');
  });

  it('no bag was open: none opens after', () => {
    const g = inBag();
    g.open('b2');
    g.race(CHICK);
    g.tick(16_000);
    assert.equal(open(), '');
  });

  it('a bag the player opened meanwhile stays, and one opened and shut again is not opened', () => {
    const g = inBag();
    g.race(CHICK);
    g.tick(500);
    g.open('b1');
    g.tick(16_000);
    assert.equal(open(), 'b1');
    g.open('b2');
    g.race(CHICK);
    g.open('b2');
    g.tick(500);
    g.open('b2');
    g.tick(16_000);
    assert.equal(open(), '');
  });

  it('a menu or panel open when the racer comes back: the bag stays shut', () => {
    const g = inBag();
    g.race(CHICK);
    g.engine.busy = () => true;
    g.tick(16_000);
    assert.equal(countItem(g.inv, CHICK), 1);
    assert.equal(open(), '');
  });

  it('the racer lands elsewhere (its bag filled up or gone), or the street is left: the bag stays shut', () => {
    const g = inBag({ b2: [CHICK, ...Array(15).fill('hoe')] });
    g.race(CHICK);
    addItem(g.inv, 'pick', 1);
    g.engine.refreshPack();
    assert.equal(bagsFeature.packMove({ container: 'pack', index: 3 }, { bag: 'b2' }, g.engine).ok, true);
    g.tick(16_000);
    assert.equal(open(), '');
    const left = inBag();
    left.race(CHICK);
    cubimalRaceFeature.onStreetClear(left.engine);
    assert.equal(countItem(left.inv, CHICK), 1);
    assert.equal(open(), '');
  });

  it('it waits for a walk to end, and a bag that is gone by then opens nothing', () => {
    const g = inBag();
    g.engine.player.vx = 200;
    g.race(CHICK);
    g.tick(16_000);
    assert.equal(countItem(g.inv, CHICK), 1);
    assert.equal(open(), '');
    g.engine.player.vx = 0;
    g.tick(200);
    assert.equal(open(), 'b2');
    g.engine.player.vx = 200;
    g.race(CHICK);
    g.tick(16_000);
    assert.equal(bagsFeature.packTakeBag('b2', g.engine).ok, true);
    g.engine.refreshPack();
    g.engine.player.vx = 0;
    g.tick(200);
    assert.equal(open(), '');
  });

  it('two from one bag: it opens for the first one back', () => {
    const g = inBag({ b2: [CHICK, CRAB] });
    g.race(CHICK);
    g.race(CRAB);
    g.tick(20_000);
    assert.equal(open(), 'b2');
  });
});
