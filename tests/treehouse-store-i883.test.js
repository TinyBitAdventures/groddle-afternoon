/**
 * Idea I883 (Austin 2026-12-29: "a place to keep things under the Treehouse deck", an attic's rule):
 * js/treehouse-store.js, the shelf under the deck as a floor of the room, in a hanging treehouse and a Ground one.
 * Getting in (the hatch's ladder, a verb, a jump up from the yard), getting out again from everywhere, whose the
 * things on it are, and what older saves have lying about staying where it was.
 *
 * Run: node --test tests/treehouse-store-i883.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { TREEHOUSE, setTreehouseGround, treehouseFloorLines, treehouseYard, treehouseYardWalls } from '../public/js/treehouse.js?v=1df61030';
import { TREEHOUSE_STORE as S, TREEHOUSE_STORE_CLASS, TREEHOUSE_STORE_TEXT, inTreehouseStore, treehouseStoreDrop, treehouseStoreLadder, treehouseStoreStep, treehouseStoreVerbs } from '../public/js/treehouse-store.js?v=f6203f08';
import { landingY, underFloorRestY } from '../public/js/walk-surface.js?v=b3938bb1';
import { createFeatureHost } from '../public/js/feature-host.js?v=658580e9';
import { dropsMpFeature } from '../public/js/features/drops-mp-feature.js?fresh=store883';
import { homesFeature } from '../public/js/features/homes-feature.js?v=ffc9138c';
import { DROP_TEXT, atticPickupRule, isHouseAtticStack, isOwnerOnlyStack, isTreehouseStoreStack } from '../public/js/drops-mp.js?v=08f86f56';
import { jumpChain, strandedRuns, sweepJumps, walk } from './jump-sweep.js';

const DECK = 620;
const range = (a, b, step) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step);

function scene(ground) {
  const Y = treehouseYard(ground);
  return { platforms: treehouseFloorLines(DECK, ground), barriers: treehouseYardWalls(DECK, ground), bounds: { l: 0, t: 0, r: TREEHOUSE.width, b: Y.bottom }, worldL: Y.left };
}

for (const ground of [false, true]) {
  describe(`the store under a ${ground ? 'Ground' : 'hanging'} treehouse's deck`, () => {
    const Y = treehouseYard(ground);
    before(() => setTreehouseGround(ground));
    after(() => setTreehouseGround(false));

    it('nobody is left without a floor: jumps in the store, from the yard and on the deck all land on one', () => {
      const sc = scene(ground);
      const starts = [
        ...range(ground ? 430 : 390, 1170, 60).map((x) => ({ x, y: S.y })),
        ...range(-300, ground ? -50 : 385, 40).map((x) => ({ x, y: Y.floorY })),
        ...range(20, 1240, 120).map((x) => ({ x, y: DECK })),
      ];
      const runs = sweepJumps(sc, { starts, mults: [1, 1.42, 1.8] });
      assert.deepEqual(strandedRuns(sc, runs).slice(0, 3), []);
      const inside = runs.filter((r) => r.start.y === S.y);
      assert.ok(inside.length > 50, `${inside.length} runs in the store`);
      assert.deepEqual(inside.filter((r) => r.upThrough.includes('home-floor')).slice(0, 3), [], 'the deck holds from below');
      assert.deepEqual([...new Set(inside.map((r) => r.end.y))].filter((y) => ![S.y, Y.floorY].includes(y)), [], 'a jump ends on the shelf or in the yard');
    });

    it(ground ? 'walls of earth at both ends' : 'off its open end you step down into the yard; the log wall is at the other', () => {
      const sc = scene(ground);
      const left = walk(sc, { start: { x: 700, y: S.y }, dir: -1, frames: 200 });
      if (ground) assert.ok(left.y === S.y && left.x > S.plankX - 8 && left.x < S.plankX, `stopped by the earth (${left.x},${left.y})`);
      else assert.ok(left.y === Y.floorY && left.x < Y.right, `down in the yard (${left.x},${left.y})`);
      const right = walk(sc, { start: { x: 700, y: S.y }, dir: 1, frames: 200 });
      assert.ok(right.y === S.y && right.x > 1160 && right.x < S.x2, `stopped by the log wall (${right.x},${right.y})`);
      const over = walk(sc, { start: { x: 700, y: DECK }, dir: 1, frames: 240 });
      assert.ok(over.y === DECK && over.x > 1240, 'the deck over it still walks to the door, past the hatch');
      if (!ground) {
        const up = jumpChain(sc, { start: { x: 300, y: Y.floorY }, dir: 1, jumps: 1, buff: { speed: 1, jump: 1, gravity: 1 }, mult: 1 });
        assert.equal(up.end.y, S.y, 'one jump from the yard gets you back on it');
      }
    });

    it('letting go of the ladder at any height lands on a floor; nothing falls through the hatch', () => {
      const sc = scene(ground);
      const L = treehouseStoreLadder(DECK);
      assert.deepEqual([L.x, L.yTop, L.yBot], [S.hatchX, DECK, S.y], 'from the deck to the plank');
      for (const y of range(DECK + 2, S.y - 1, 12)) {
        for (const dir of [-1, 0, 1]) {
          const end = jumpChain(sc, { start: { x: S.hatchX, y }, dir, jumps: 0 }).end;
          assert.ok([DECK, S.y, Y.floorY].includes(end.y), `off at ${y}: ${end.x},${end.y}`);
        }
      }
      const lines = treehouseFloorLines(DECK, ground);
      assert.equal(landingY(lines, S.hatchX, DECK - 10), DECK, 'a thing let go on the deck over the hatch lies on the deck');
    });

    it('what an old save has under the room still comes up onto the deck, not onto the shelf', () => {
      const lines = treehouseFloorLines(DECK, ground);
      for (const x of [500, 800, 1100]) assert.equal(underFloorRestY(lines, x, 1260), DECK, `x ${x}`);
    });
  });
}

describe('its hatch, its ladder and the place a thing lands', () => {
  it('one verb each way: down onto the plank by the ladder, up onto the deck by the hatch', () => {
    const hatch = { classId: TREEHOUSE_STORE_CLASS.hatch };
    const ladder = { classId: TREEHOUSE_STORE_CLASS.ladder };
    assert.deepEqual(treehouseStoreVerbs(hatch).map((v) => v.label), ['Climb down']);
    assert.deepEqual(treehouseStoreVerbs(ladder).map((v) => v.label), ['Climb up']);
    assert.deepEqual(treehouseStoreStep(hatch, 'store_down'), { x: S.hatchX, y: S.y });
    assert.deepEqual(treehouseStoreStep(ladder, 'store_up'), { x: S.hatchX, y: DECK });
    assert.equal(treehouseStoreVerbs({ classId: 'mp_home_treehouse_exit' }), null);
    assert.equal(treehouseStoreStep(hatch, 'go_back'), null);
    // Clear of where you arrive and of the door out, whose Enter is Leave.
    assert.ok(TREEHOUSE.arriveX - S.hatchX >= 90);
  });

  it('at home both verbs are handled: features/homes-feature.js moves you and says so (else the game logs "No handler for")', () => {
    const player = { x: S.hatchX, y: 620 };
    const engine = { player };
    assert.equal(homesFeature.runVerb({ classId: TREEHOUSE_STORE_CLASS.hatch }, 'store_down', engine), true);
    assert.deepEqual([player.x, player.y, player.onGround], [S.hatchX, S.y, true]);
    assert.equal(homesFeature.runVerb({ classId: TREEHOUSE_STORE_CLASS.ladder }, 'store_up', engine), true);
    assert.deepEqual([player.x, player.y], [S.hatchX, 620]);
  });

  it('is out of the Enter key\'s reach where you arrive, so Enter there still means the door alone', () => {
    const view = readFileSync(join(import.meta.dirname, '../public/js/treehouse-store-view.js'), 'utf8');
    const w = Number(/treehouse-store-hatch', _worldHitW: (\d+)/.exec(view)[1]);
    assert.ok(TREEHOUSE.arriveX - (S.hatchX + w / 2) >= 100, `${TREEHOUSE.arriveX} to ${S.hatchX + w / 2}`);
  });

  it('mounts the hatch front rim and deck front lip above avatars (zIndex 85) so climbers pass through the hole, not outside it', async () => {
    const { TREEHOUSE_HATCH_FRONT_Z, treehouseStoreSprites } = await import('../public/js/treehouse-store-view.js?v=624114f2');
    assert.ok(TREEHOUSE_HATCH_FRONT_Z > 50 && TREEHOUSE_HATCH_FRONT_Z < 90, `zIndex ${TREEHOUSE_HATCH_FRONT_Z} between avatar (50) and front furniture (90)`);
    class MockNode {
      constructor() { this.children = []; }
      addChild(...kids) { this.children.push(...kids); return kids[0]; }
      poly() { return this; }
      rect(...args) { this._rect = args; return this; }
      fill() { return this; }
    }
    const entityLayer = new MockNode();
    const engine = { PIXI: { Container: MockNode, Graphics: MockNode }, entityLayer };
    const deco = (_PIXI, item, x, y) => Object.assign(new MockNode(), { sprite: item.s, x, y });
    const res = treehouseStoreSprites(engine, deco, DECK);
    assert.ok(res.front, 'returns foreground cover container');
    assert.equal(res.front.zIndex, TREEHOUSE_HATCH_FRONT_Z);
    assert.equal(res.front.eventMode, 'none');
    assert.ok(entityLayer.children.includes(res.front), 'mounted in entityLayer');
    assert.ok(res.front.children.some((c) => c.label === 'treehouse-store-hatch-frame' && c.sprite === 'hatch_hole_middleplus_frame'));
    assert.ok(res.front.children.some((c) => c.label === 'treehouse-store-deck-lip' && c.sprite === 'treehouse_interior_01' && c.mask?.label === 'treehouse-store-deck-lip-mask'));
    assert.ok(!res.hatch.children.some((c) => c.sprite === 'hatch_hole_middleplus_frame'), 'front frame no longer behind avatar on zIndex 9 hatch');
  });

  it('let go under the deck a stack lands on the plank, whole on it; over the deck and in the yard it does not', () => {
    assert.deepEqual(treehouseStoreDrop(800, 760), { x: 800, y: S.y, on: null, attic: true });
    assert.equal(treehouseStoreDrop(400, 760).x, S.dropX1);
    assert.equal(treehouseStoreDrop(1300, 760).x, S.dropX2);
    assert.equal(treehouseStoreDrop(800, 650), null, 'on the deck');
    assert.equal(treehouseStoreDrop(300, 760), null, 'in the yard');
  });

  it('nobody but the owner can keep things there: words plain, no long dashes', () => {
    for (const t of Object.values(TREEHOUSE_STORE_TEXT)) assert.doesNotMatch(t, /[\u2013\u2014]|glitch/i);
    const go = join(import.meta.dirname, '../../groddle-afternoon-server/drops.go');
    let src = '';
    try { src = readFileSync(go, 'utf8'); } catch { return; } // the server's checkout is not beside this one
    assert.ok(src.includes(`"${TREEHOUSE_STORE_TEXT.ownerOnly}"`), "the server's refusal says the same");
    for (const line of ['treehouseStoreLeft   = 390.0', 'treehouseStoreTop    = 660.0', 'treehouseStoreBottom = 840.0']) assert.ok(src.includes(line), `one band: ${line}`);
  });
});

describe('whose the things in it are', () => {
  it('the shelf of any of a player\'s treehouses, and nowhere else', () => {
    for (const st of ['TREE_7', 'TREE_7_1', 'TREE_7_12']) {
      assert.equal(isTreehouseStoreStack(st, 800, S.y), true, st);
      assert.equal(isOwnerOnlyStack(st, 800, S.y), true, st);
      assert.equal(atticPickupRule(st, 800, S.y, 9), DROP_TEXT.locked, `${st}: a visitor`);
      assert.equal(atticPickupRule(st, 800, S.y, 7), '', `${st}: the owner`);
      assert.equal(isHouseAtticStack(st, 800, S.y), false);
      for (const [label, x, y] of [['deck', 800, 620], ['deck front', 800, 640], ['yard', 380, 960], ['a jump in the yard', 380, 823], ['an old save\'s', 800, 1260]]) {
        assert.equal(atticPickupRule(st, x, y, 9), '', `${st} ${label}`);
      }
    }
    for (const st of ['HOUSE_7', 'HOUSE_7_1', 'HOME_7', 'TOWER_7_2', 'APT_7', 'MODEL_7', 'LLI32G3NUTD100I']) assert.equal(atticPickupRule(st, 800, S.y, 9), '', st);
    assert.equal(inTreehouseStore(NaN, S.y), false);
  });

  describe('in the game, online', () => {
    const handlers = {};
    const client = {
      state: 'online', street: 'TREE_7', me: { id: 9, name: 'Bo' }, sent: [],
      on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; },
      send(kind, payload) { this.sent.push([kind, payload]); return true; },
    };
    const toasts = [];
    let host;
    const engine = {
      mode: 'multiplayer', started: true, streetTsid: 'MPH_7_TREE', dropTsid: 'MPH_7_TREE', inv: { apple: 2 }, player: { x: 800, y: S.y },
      query(hook, ...args) { return hook === 'realtimeClient' ? client : host.query(hook, ...args); },
      collect: () => [], redrawDroppedStacks: () => {}, setData: () => {}, toast: (t) => toasts.push(t), pushActivity: () => {}, playSound: () => {}, floatText: () => {}, refreshPack: () => {}, save: () => {},
    };
    const LOW = 'drop-000000000000aa01';
    const DECKED = 'drop-000000000000bb01';
    const target = (id) => ({ classId: 'dropped_item', worldItemId: id, state: dropsMpFeature.sharedDroppedStacks(engine.streetTsid, engine).find((s) => s.id === id) });
    const verbs = [{ id: 'pickup', label: 'Pick up', enabled: true }];

    before(async () => {
      globalThis.document = { baseURI: 'https://groddle.localhost/' };
      globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
      globalThis.fetch = async (url) => {
        const body = String(url).includes('trade-items.json') ? { items: { apple: { max: 50 } }, untradeable: {} } : { drops: [] };
        return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
      };
      host = createFeatureHost([dropsMpFeature]);
      dropsMpFeature.init(engine);
      dropsMpFeature.onTick(16, 0, engine);
      await new Promise((r) => setTimeout(r, 30));
      for (const fn of handlers['msg:ground_state'] || []) {
        fn({ street: 'TREE_7', stacks: [
          { id: LOW, c: 'apple', n: 5, x: 700, y: S.y, by: { id: 7, name: 'Ada' }, at: 1 },
          { id: DECKED, c: 'apple', n: 5, x: 700, y: 620, by: { id: 7, name: 'Ada' }, at: 1 },
        ] });
      }
    });
    after(() => { for (const k of ['document', 'GRODDLE_MP_BOOT', 'fetch', 'groddleDrops']) delete globalThis[k]; });

    it("a visitor sees what lies there, with Pick up greyed and why; the deck's stacks are as they were", () => {
      const low = dropsMpFeature.decorateVerbs(target(LOW), verbs, engine);
      assert.equal(low[0].enabled, false);
      assert.equal(low[0].reason, DROP_TEXT.locked);
      assert.equal(dropsMpFeature.groundPickupRefused(target(LOW), engine), DROP_TEXT.locked);
      assert.equal(dropsMpFeature.decorateVerbs(target(DECKED), verbs, engine), null);
      assert.equal(dropsMpFeature.groundPickupRefused(target(DECKED), engine), null);
    });

    it('a visitor in the store keeps what they would drop, and is told why; on the deck they drop as ever', () => {
      assert.equal(dropsMpFeature.packDropBlockReason('apple', engine), TREEHOUSE_STORE_TEXT.ownerOnly);
      engine.player.y = 620;
      assert.notEqual(dropsMpFeature.packDropBlockReason('apple', engine), TREEHOUSE_STORE_TEXT.ownerOnly);
      engine.player.y = S.y;
    });

    it('the owner picks theirs up and drops there', () => {
      client.me = { id: 7, name: 'Ada' };
      engine.streetTsid = engine.dropTsid = 'RH_HOME_TREE';
      const t = target(LOW);
      assert.ok(t.state, 'on their own floor');
      assert.equal(t.state.atticLocked, true, 'marked as theirs alone');
      assert.equal(dropsMpFeature.groundPickupRefused(t, engine), null);
      assert.notEqual(dropsMpFeature.packDropBlockReason('apple', engine), TREEHOUSE_STORE_TEXT.ownerOnly);
    });
  });
});
