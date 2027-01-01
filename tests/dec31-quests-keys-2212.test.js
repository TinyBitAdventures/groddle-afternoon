/**
 * Report #2212a (good_neighbor tending on neighbor trees/patches/animals/rocks),
 * Report #2212b (play_musicblocks "Blocks That Rock" integration & clear feedback),
 * and Riscy chat hardening (door-keys-feature handling key_back/key_taken before msg:keys).
 *
 * Run: node --test tests/dec31-quests-keys-2212.test.js
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';
import { join } from 'node:path';

import { GAME_DIR } from '../tools/repos.mjs';
import { loadContentCatalogsFromDir, resetContentCatalogs } from '../public/js/content-catalogs.js?v=f5e9184c';
import { createQuestState } from '../public/js/quests.js?v=a410113b';
import { acceptOffer, putOffOffer, tickQuestTimers } from '../public/js/quest-offers.js?v=7e2f968d';
import { questOffersFeature } from '../public/js/features/quest-offers-feature.js?v=652cfa77';
import { playerVerbsMpFeature } from '../public/js/features/player-verbs-mp-feature.js?v=bc6d91e2';
import { doorKeysFeature, resetDoorKeysForTest, sharedKeyStacks } from '../public/js/features/door-keys-feature.js?v=ca9ce872';
import { keySpawnsOn, keySpotId } from '../public/js/door-key-spawns.js?v=8e6b40bb';
import { GAME_DAY_MS } from '../public/js/game-day.js?v=fbd5cf0d';
import { NEIGHBOUR_COUNTERS } from '../public/js/neighbours-mp.js?v=07b1f029';

const PUB = join(GAME_DIR, 'public');

before(async () => {
  resetContentCatalogs();
  await loadContentCatalogsFromDir(join(PUB, 'assets/content'));
});

function fakePixi() {
  class Base {
    constructor() {
      this.destroyed = false;
      this.scale = { set() {} };
      this.anchor = { set() {} };
      this.children = [];
    }
    destroy() { this.destroyed = true; }
    on() { return this; }
    once() { return this; }
    off() { return this; }
    emit() { return true; }
    addChild(c) { this.children.push(c); return c; }
  }
  class Texture extends Base {
    constructor(o = {}) { super(); this.source = o.source; this.height = 210; }
  }
  Texture.EMPTY = new Texture();
  class ImageSource extends Base { resize() { return true; } update() {} }
  class Sprite extends Base { constructor(tex) { super(); this.texture = tex; this.x = 0; this.y = 0; } }
  class AnimatedSprite extends Sprite { play() {} gotoAndPlay() {} gotoAndStop() {} }
  class Rectangle { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } }
  return { Texture, ImageSource, Sprite, AnimatedSprite, Container: Base, Rectangle };
}

describe('#2212a: neighbor yard resource tending counts toward good_neighbor', () => {
  const saved = { fetch: globalThis.fetch, document: globalThis.document, random: Math.random, PIXI: globalThis.PIXI, Image: globalThis.Image };
  after(() => {
    globalThis.fetch = saved.fetch;
    if (saved.document === undefined) delete globalThis.document;
    else globalThis.document = saved.document;
    if (saved.PIXI === undefined) delete globalThis.PIXI;
    else globalThis.PIXI = saved.PIXI;
    if (saved.Image === undefined) delete globalThis.Image;
    else globalThis.Image = saved.Image;
    Math.random = saved.random;
    delete globalThis.groddleYard;
  });

  it('emits neighbors_resources_tended on settled neighbor tree/patch/animal/rock/plant, never on refused/failed/own-home', async () => {
    globalThis.PIXI = fakePixi();
    globalThis.Image = class { set src(v) { this._src = v; } };
    globalThis.document = { baseURI: 'http://groddle.test/', createElement: () => ({ getContext() {} }) };

    const t = Date.now();
    const spice = {
      stage: 'tree',
      since: t,
      dueAt: 0,
      tree: {
        classId: 'trant_spice',
        grownAt: t - GAME_DAY_MS,
        resetAt: t,
        state: { classTsid: 'trant_spice', maturity: 10, health: 7, fruitCount: 9, harvestsToday: 0, petted: false, watered: false },
      },
    };
    const dirtyPatch = { classTsid: 'patch', kind: 'patch', stage: 'dirty', since: t - 3600_000, dueAt: 0 };
    const cleanPatch = { classTsid: 'patch', kind: 'patch', stage: 'clean', since: t - 3600_000, dueAt: 0 };
    const piggy = { id: 'a1', classId: 'npc_piggy', x: 500, state: { petUsesToday: 0, nibbleUsesToday: 0 } };
    const rock = { id: 'rock:0', classId: 'rock_beryl_1', rx: 700, rock: { chunksRemaining: 10, depleted: false } };
    const yard7 = {
      owner: 7,
      name: 'Kit',
      patches: [
        { key: 'patch:0', rx: 100, plot: spice },
        { key: 'patch:1', rx: 300, plot: dirtyPatch },
        { key: 'patch:2', rx: 400, plot: cleanPatch },
      ],
      animals: [piggy],
      rocks: [rock],
      mine: {},
    };
    const ownYard9 = {
      owner: 9,
      name: 'Me',
      patches: [{ key: 'patch:0', rx: 100, plot: spice }],
      animals: [],
      rocks: [],
      mine: {},
    };

    globalThis.fetch = async (url) => {
      const s = String(url);
      const body = /homes\/7\/yard/.test(s) ? yard7 : /homes\/9\/yard/.test(s) ? ownYard9 : /homes\/yard/.test(s) ? { acts: [] } : {};
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => JSON.parse(JSON.stringify(body)), text: async () => '' };
    };

    const sent = [];
    const handlers = {};
    const client = {
      state: 'online',
      me: { id: 9 },
      on: (ev, fn) => { handlers[ev] = fn; },
      send: (type, m) => sent.push({ t: type, ...m }),
    };

    const qs = createQuestState();
    assert.ok(acceptOffer(qs, 'good_neighbor', { inv: {}, managedOnly: true }).ok);

    const achieved = [];
    const engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: 'MPH_7',
      street: { hubId: 'home', hubName: 'Home', label: 'Kit Home' },
      PIXI: globalThis.PIXI,
      entityLayer: { addChild() {} },
      register: (target) => target,
      unregister() {},
      query: (k) => (k === 'realtimeClient' ? client : null),
      setData() {},
      toast() {},
      pushActivity() {},
      floatText() {},
      playSound() {},
      refreshPack() {},
      refreshRock() {},
      refreshVerbMenu() {},
      updateHud() {},
      award() {},
      save() {},
      activeBuffIds: () => [],
      visitedStreets: () => [],
      homeOwned: () => true,
      homeContext: () => ({ inHome: false }),
      shrineState: { emblems: {} },
      unlockedAchievements: [],
      learnedSkills: ['mining_1'],
      inv: { hoe: 1, pick: 1, bean_plain: 2 },
      pc: { level: 20, xp: 0, energy: 500, mood: 50, maxEnergy: 500, maxMood: 500 },
      toolState: null,
      questState: qs,
      worldW: 3000,
      achievement(counter, n = 1) {
        achieved.push([counter, n]);
        questOffersFeature.onEvent(counter, n, engine);
      },
      executeVerb(target, verbId) {
        if (yardVerbsMpFeature.runVerbOverride(target, verbId, engine) === true) return;
        if (target.yardVisit?.kind === 'tree') target.state[verbId === 'pet' ? 'petted' : 'watered'] = true;
      },
    };

    const { yardVerbsMpFeature } = await import('../public/js/features/yard-verbs-mp-feature.js?v=013ce125');
    yardVerbsMpFeature.onTick(16, 1, engine);
    for (let i = 0; i < 40 && !globalThis.groddleYard?.visit; i += 1) await new Promise((r) => setTimeout(r, 5));
    const visit = globalThis.groddleYard.visit;
    assert.ok(visit, 'neighbor visit loaded');

    const asks = () => sent.filter((m) => m.t === 'home_yard');
    const tendedCount = () => achieved.filter(([c]) => c === NEIGHBOUR_COUNTERS.tended).length;

    // 1. Refused tree pet -> must NOT emit neighbors_resources_tended.
    Math.random = () => 0.1;
    const tree = visit.trees.get('patch:0');
    assert.equal(yardVerbsMpFeature.runVerbOverride(tree.target, 'pet', engine), true);
    handlers['msg:home_yard_done']({ req: asks().at(-1).req, owner: 7, status: 'refused', why: 'tended', text: 'Already petted' });
    await new Promise((r2) => setTimeout(r2, 5));
    assert.equal(tendedCount(), 0);

    // 2. Failed local roll (no ask sent) -> must NOT emit neighbors_resources_tended.
    Math.random = () => 0.99;
    assert.equal(yardVerbsMpFeature.runVerbOverride(tree.target, 'pet', engine), null);
    assert.equal(tendedCount(), 0);
    await Promise.resolve();

    // 3. Settled tree pet -> emits neighbors_resources_tended and advances good_neighbor!
    Math.random = () => 0.1;
    assert.equal(yardVerbsMpFeature.runVerbOverride(tree.target, 'pet', engine), true);
    handlers['msg:home_yard_done']({ req: asks().at(-1).req, owner: 7, status: 'settled', act: { kind: 'tree', target: 'patch:0', verb: 'pet', took: 0 }, added: 3 });
    assert.equal(tendedCount(), 1);
    assert.equal(qs.active.good_neighbor.progress.neighbors_resources_tended, 1);

    // 4. Settled patch tend -> emits neighbors_resources_tended!
    const plot = visit.plots.get('patch:1');
    assert.equal(yardVerbsMpFeature.runVerb(plot.target, 'tend'), true);
    handlers['msg:home_yard_done']({ req: asks().at(-1).req, owner: 7, status: 'settled', act: { kind: 'plot', target: 'patch:1', verb: 'tend', took: 0 }, added: 3 });
    assert.equal(tendedCount(), 2);

    // 5. Settled animal pet -> emits neighbors_resources_tended!
    const animal = visit.animals.get('a1');
    assert.equal(yardVerbsMpFeature.runVerbOverride(animal.target, 'pet', engine), true);
    handlers['msg:home_yard_done']({ req: asks().at(-1).req, owner: 7, status: 'settled', act: { kind: 'animal', target: 'a1', verb: 'pet', took: 0 }, added: 3 });
    assert.equal(tendedCount(), 3);

    // 6. Settled rock mine -> emits neighbors_resources_tended!
    const r = visit.rocks.get('rock:0');
    assert.equal(yardVerbsMpFeature.runVerbOverride(r.target, 'mine', engine), true);
    handlers['msg:home_yard_done']({ req: asks().at(-1).req, owner: 7, status: 'settled', act: { kind: 'rock', target: 'rock:0', verb: 'mine', took: 2, left: 8 }, added: 3 });
    assert.equal(tendedCount(), 4);

    // 7. Settled bean planting in neighbor patch -> emits neighbors_resources_tended!
    const clean = visit.plots.get('patch:2');
    assert.equal(yardVerbsMpFeature.runVerb(clean.target, 'plant:bean_plain'), true);
    for (let i = 0; i < 20 && asks().at(-1)?.verb !== 'plant'; i += 1) await new Promise((r2) => setTimeout(r2, 2));
    assert.equal(asks().at(-1).verb, 'plant');
    handlers['msg:home_yard_done']({ req: asks().at(-1).req, owner: 7, status: 'settled', act: { kind: 'plot', target: 'patch:2', verb: 'plant' } });
    assert.equal(tendedCount(), 5);
    assert.equal(qs.active.good_neighbor.progress.neighbors_resources_tended, 5);

    // 8. Own home (owner === me()) must NEVER emit neighbors_resources_tended even if settled.
    yardVerbsMpFeature.onStreetClear();
    engine.streetTsid = 'MPH_9';
    yardVerbsMpFeature.onTick(16, 100, engine);
    for (let i = 0; i < 40 && globalThis.groddleYard?.visit?.owner !== 9; i += 1) await new Promise((r2) => setTimeout(r2, 5));
    const ownTree = globalThis.groddleYard.visit.trees.get('patch:0');
    assert.ok(ownTree, 'own yard loaded for negative check');
    assert.equal(yardVerbsMpFeature.runVerbOverride(ownTree.target, 'pet', engine), true);
    handlers['msg:home_yard_done']({ req: asks().at(-1).req, owner: 9, status: 'settled', act: { kind: 'tree', target: 'patch:0', verb: 'pet', took: 0 }, added: 0 });
    assert.equal(tendedCount(), 5, 'own home never counts as neighbor resource tending');
    yardVerbsMpFeature.onStreetClear();
  });
});

describe('#2212b: Blocks That Rock (play_musicblocks) integration & failure feedback', () => {
  it('advances play_musicblocks through questOffersFeature.onEvent and reports clear feedback when blocked, silent when unheld', () => {
    const handlers = {};
    const client = {
      state: 'online',
      me: { id: 10 },
      players: [{ id: 21, name: 'Flask' }, { id: 22, name: 'Mogen' }],
      on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; },
      send() { return true; },
    };

    const toasts = [];
    const activity = [];
    const qs = createQuestState();
    const engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: 'HALLCLUB_697',
      street: { hubId: 'groddle', hubName: 'Groddle', label: 'Clubhouse' },
      pc: { name: 'CS', energy: 500, mood: 500, maxEnergy: 500, maxMood: 500, level: 30, xp: 0, currants: 1000, imagination: 0 },
      inv: {},
      learnedSkills: [],
      unlockedAchievements: [],
      shrineState: { emblems: {} },
      questState: qs,
      activeBuffIds: () => [],
      visitedStreets: () => [],
      homeOwned: () => false,
      homeContext: () => ({ inHome: false }),
      setData() {},
      toast(msg) { toasts.push(msg); },
      pushActivity(msg) { activity.push(msg); },
      playSound() {},
      updateHud() {},
      award() {},
      save() {},
      refreshPack() {},
      achievement(counter, amt = 1) {
        questOffersFeature.onEvent(counter, amt, engine);
      },
      query(hook) {
        if (hook === 'realtimeClient') return client;
        return null;
      },
    };

    playerVerbsMpFeature.init(engine);
    playerVerbsMpFeature.onTick(16, Date.now(), engine);

    const playDone = (to, block, ref) => {
      for (const fn of handlers['msg:verb_done'] || []) {
        fn({ status: 'ok', verb: 'play_for', to, block, ref });
      }
    };

    // 1. Quest NOT held at all -> completely quiet (only the normal play line, no quest note).
    toasts.length = 0;
    playDone({ id: 21, name: 'Flask' }, 'musicblock_b_brown_01', 'r-none');
    assert.equal(toasts.length, 1);
    assert.doesNotMatch(toasts[0], /Blocks That Rock|already played|already checked/i);

    // 2. Quest put off ("Not right now" -> offers.declined) -> clear unstarted notice.
    putOffOffer(qs, 'play_musicblocks', 1000);
    toasts.length = 0;
    playDone({ id: 21, name: 'Flask' }, 'musicblock_b_brown_01', 'r-declined');
    assert.ok(toasts.some((m) => /Blocks That Rock has not started yet\. Open Quests and click Try it first\./.test(m)), `got: ${JSON.stringify(toasts)}`);

    // 3. Accept & start quest -> BB-1 for Flask advances real progress via questOffersFeature.onEvent -> routeQuestEvent!
    const startedAt = 10_000;
    assert.ok(acceptOffer(qs, 'play_musicblocks', { inv: engine.inv, pc: engine.pc, managedOnly: true, now: startedAt }).ok);
    toasts.length = 0;
    playDone({ id: 21, name: 'Flask' }, 'musicblock_b_brown_01', 'r-bb1');
    assert.equal(qs.active.play_musicblocks.progress.musicblock_b_brown_01_played, 1);
    assert.equal(toasts.length, 1, 'no warning toast when play advances quest');

    // 4. Repeat listener (Flask again with a fresh block BB-2) -> clear repeat-listener notice and no advance.
    toasts.length = 0;
    playDone({ id: 21, name: 'Flask' }, 'musicblock_b_brown_02', 'r-repeat');
    assert.equal(qs.active.play_musicblocks.progress.musicblock_b_brown_02_played || 0, 0);
    assert.ok(toasts.some((m) => m === 'You already played a Musicblock for Flask during this quest.'), `got: ${JSON.stringify(toasts)}`);

    // 5. Already-checked block (BB-1 for fresh listener Mogen) -> clear already-checked notice and Mogen is NOT burned.
    toasts.length = 0;
    playDone({ id: 22, name: 'Mogen' }, 'musicblock_b_brown_01', 'r-checked');
    assert.ok(toasts.some((m) => m === 'You already checked off Musicblock BB-1 for Blocks That Rock.'), `got: ${JSON.stringify(toasts)}`);
    assert.ok(!qs.offers.distinct.play_musicblocks.played_for.includes('22'), 'fresh listener not burned');

    // 6. Expired 4-hour timer (tickQuestTimers sets offers.failed.play_musicblocks) -> clear timed-out notice.
    const failed = tickQuestTimers(qs, startedAt + 14400_000 + 1000);
    assert.deepEqual(failed, ['play_musicblocks']);
    assert.ok(qs.offers.failed.play_musicblocks > 0);
    toasts.length = 0;
    playDone({ id: 22, name: 'Mogen' }, 'musicblock_b_brown_02', 'r-expired');
    assert.equal(qs.active.play_musicblocks.progress.musicblock_b_brown_02_played || 0, 0);
    assert.ok(toasts.some((m) => m === 'Blocks That Rock timed out. Open Quests and click Try again to restart it.'), `got: ${JSON.stringify(toasts)}`);
  });
});

describe('Riscy chat hardening: door-keys-feature handles key_back/key_taken before msg:keys', () => {
  afterEach(() => {
    resetDoorKeysForTest();
  });

  it('initializes the street book entry when key_back or key_taken arrives before msg:keys', () => {
    const street = 'GCR11SBEGQL13D9';
    const [spot] = keySpawnsOn(street);
    const handlers = {};
    const client = {
      state: 'online',
      sent: [],
      on(kind, fn) { (handlers[kind] ||= []).push(fn); return () => {}; },
      send(kind, payload) { this.sent.push([kind, payload]); return true; },
      emit(kind, msg) { for (const fn of handlers[kind] || []) fn(msg); },
    };
    const data = {};
    const engine = {
      mode: 'multiplayer',
      started: true,
      player: { x: 400, y: 1263 },
      streetTsid: street,
      inv: {},
      redraws: 0,
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      redrawDroppedStacks() { this.redraws += 1; },
      toast() {},
      pushActivity() {},
      floatText() {},
      playSound() {},
      refreshPack() {},
      save() {},
      setData(k, v) { data[k] = v; },
      param: () => null,
      transientInstance: () => false,
      homeContext: () => ({ inHome: false }),
    };

    doorKeysFeature.onStreetEnter({ tsid: street }, engine);
    // Do NOT emit msg:keys yet: book has no entry for `street`.
    assert.equal(sharedKeyStacks(street).length, 0);

    // key_back arrives before msg:keys -> must initialize book and draw the key!
    client.emit('msg:key_back', { street, i: spot.i });
    const stacks = sharedKeyStacks(street);
    assert.equal(stacks.length, 1);
    assert.equal(stacks[0].id, keySpotId(spot.i));
    assert.equal(data.keyMode, 'shared');
    assert.equal(data.keySpots, '1/1');
    assert.equal(data.keyLast, `back:${spot.i}`);
    assert.ok(engine.redraws >= 1);

    // Fresh street/session: key_taken before msg:keys also initializes book without dropping.
    resetDoorKeysForTest();
    doorKeysFeature.onStreetEnter({ tsid: street }, engine);
    client.emit('msg:key_taken', { street, i: spot.i });
    assert.equal(sharedKeyStacks(street).length, 0);
    assert.equal(data.keyMode, 'shared');
    assert.equal(data.keySpots, '0/1');
    assert.equal(data.keyLast, `gone:${spot.i}`);
  });
});
