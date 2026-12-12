/**
 * #1060 (Austin 2026-12-09, idea I395; ours, inventions treehouse-back-gate): the treehouse yard's Back Gate. Its
 * far end was a 13 s walk from the only way out (back along the yard, up the steps, across the deck to the front
 * door). A signpost at the yard's far end (js/treehouse.js TREEHOUSE.yard.gate, treehouseBackGate), its one arm Back
 * Gate, leaves as the front door does: onto the porch of your lot (homes-feature treehouseScene, Leave), and a
 * visitor's onto the porch they came from (tests/treehouse-visit-mp.test.js). It stands off the yard's left edge and
 * floor, so a yard at another height (a Ground treehouse's) has it on its own floor.
 *
 * Run: node --test tests/treehouse-back-gate-1060.test.js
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
const fetchBefore = globalThis.fetch;
globalThis.fetch = async (url) => {
  const path = String(url).split('?')[0].replace(/^.*?assets\//, 'assets/');
  try {
    const body = readFileSync(join(root, 'public', path), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body };
  } catch {
    return { ok: false, status: 404, json: async () => null, text: async () => '' };
  }
};
after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
  globalThis.fetch = fetchBefore;
});

const tree = await import('../public/js/treehouse.js?v=524d63b9');
const { TREEHOUSE, TREEHOUSE_BLOCKS, TREEHOUSE_TEXT, treehouseFloorLines, treehouseSteps } = tree;
const { homesFeature, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=6416b433');
const { resetTreehouseForTests } = await import('../public/js/features/treehouse-feature.js?v=2fb91fc0');
const { TREE_YARD_BED, createTreeYardState, placementCheck } = await import('../public/js/home-cultivation.js?v=cbb07cc1');

const manifest = new Set(JSON.parse(readFileSync(join(root, 'public/assets/decos/manifest.json'), 'utf8')));
const Y = TREEHOUSE.yard;
const BLOCK = TREEHOUSE_BLOCKS[0].tsid;
const AT = { street: BLOCK, x: -650, label: 'Doon Way Treehouses' };
/** A Ground treehouse's yard as lane treeq lays it out (TREEHOUSE_GROUND_YARD): the same x, its floor at the deck's 620. */
const GROUND_YARD = { ...Y, floorY: 620, bottom: Y.bottom - 340, right: 0, steps: null, floorLevel: true };

function homeEngine({ query = () => null } = {}) {
  const registered = [];
  const travels = [];
  const base = {
    mode: 'solo',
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
    query,
    streetSlot: () => ({}),
    homeTravel: (a, o) => { travels.push([a, o]); return Promise.resolve({ ok: true }); },
    registered,
    travels,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

beforeEach(() => {
  resetTreehouseForTests();
  homesFeature.restore({}, homeEngine());
});

describe('#1060 the Back Gate at the treehouse yard\'s far end', () => {
  it("stands at the yard's far end, on its floor, by its left edge (data-driven: any yard's left and floor)", () => {
    assert.equal(typeof tree.treehouseBackGate, 'function', 'treehouse.js lays out a Back Gate');
    const g = tree.treehouseBackGate();
    assert.equal(g.y, Y.floorY, "on the yard's walk line");
    assert.ok(g.x - Y.left >= 100 && g.x - Y.left <= 260, `by the far (left) end: ${g.x - Y.left} px in`);
    const floor = treehouseFloorLines(620).find((l) => l.id === 'treehouse-yard-floor');
    assert.ok(g.x > floor.x1 && g.x < floor.x2, 'on the floor you walk');
    assert.ok(Math.abs(g.x - Y.left) < Math.abs(g.x - treehouseSteps(620).wall.x) / 4, 'far from the steps (the long walk it saves)');
    // A Ground treehouse's yard (lane treeq): the same far end, its own floor.
    const ground = tree.treehouseBackGate(GROUND_YARD);
    assert.deepEqual([ground.x, ground.y], [g.x, 620]);
    assert.equal(ground.fence.y, 620);
  });

  it("Tiny Speck's pieces, no new art: the street signpost and The Next Step's fence, inside the yard", () => {
    const g = tree.treehouseBackGate();
    assert.equal(g.fence.s, 'fence_wood1');
    assert.ok(manifest.has(g.fence.s), 'a deco of the catalog');
    const placed = JSON.parse(readFileSync(join(root, 'public/assets/streets/GIF101PQNFD27KG.json'), 'utf8'));
    assert.ok(JSON.stringify(placed).includes('"fence_wood1"'), 'placed by Tiny Speck on The Next Step');
    assert.ok(g.fence.x - (g.fence.w * g.fence.scale) / 2 >= Y.left, "inside the forest's edge");
    assert.equal(TREEHOUSE_TEXT.gateLabel, 'Back Gate');
  });

  it("your treehouse: the gate is a target at the far end, and Enter on it is Leave, the front door's way to your lot's porch", async () => {
    assert.equal(await homesFeature.enterTreehouse(AT, homeEngine()), true);
    const hx = homeEngine();
    const scene = homesFeature.homeScene('interior', hx);
    const t = scene.spawnTargets();
    const gate = hx.registered.find((r) => r.classId === 'treehouse_back_gate');
    assert.ok(gate, 'a Back Gate target');
    assert.equal(t.gate, gate);
    const g = tree.treehouseBackGate();
    assert.ok(Math.abs(gate.sprite.x - g.x) < 2 && Math.abs(gate.sprite.y - g.y) <= 4, 'drawn where it stands');
    assert.ok(hx.entityLayer.children.includes(gate.sprite));
    assert.equal(gate.label, 'Back Gate');
    assert.equal(gate.subtitle, TREEHOUSE_TEXT.leaveTip(AT.label), "says where it leads: your lot's street");
    assert.equal(gate.sprite.signBoards?.length, 1, 'its one arm, a board (click or 1 takes it)');
    assert.equal(gate.sprite.signText, 'Back Gate');
    const door = hx.registered.find((r) => r.classId === 'treehouse_room_door');
    assert.deepEqual(homesFeature.verbsFor(gate, hx), homesFeature.verbsFor(door, hx).map((v) => ({ ...v, tooltip: gate.subtitle })), 'the same verb as the front door');
    assert.equal(homesFeature.runVerb(gate, 'treehouse_leave', hx), true);
    homesFeature.runVerb(door, 'treehouse_leave', hx);
    assert.deepEqual(hx.travels, [['return', undefined], ['return', undefined]], 'both: the home\'s way back, the porch of your lot');
  });

  it("a visitor's treehouse scene draws the same gate at the same spot", () => {
    const engine = new Proxy({ PIXI: testPixi, entityLayer: new Display(), fxLayer: new Display(), param: () => null, register: (t) => t }, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
    const built = visitorHomeScene(engine, { owner: { id: 7, name: 'Ada' }, home: { owned: true }, homes: { treehouse: { placed: [] } } }, 'treehouse');
    const spots = built.populate(engine);
    assert.ok(spots.gate, 'the gate, for neighbours-mp-feature to register');
    const g = tree.treehouseBackGate();
    assert.ok(Math.abs(spots.gate.x - g.x) < 2 && Math.abs(spots.gate.y - g.y) <= 4);
    assert.equal(spots.gate.signText, 'Back Gate');
  });

  // Lane treeq's Ground treehouses (gf07 .. gf09: the yard at the deck's floor, js/treehouse.js treehouseYard): runs
  // once that lane and this one are both on main, and checks the gate follows the yard's floor there with no edit.
  const groundLanded = typeof tree.setTreehouseGround === 'function' && typeof tree.treehouseYard === 'function';
  it("a Ground treehouse's yard: the gate at the same far end, on that yard's own floor (owner and visitor)", { skip: !groundLanded && 'Ground treehouses come with lane treeq' }, async () => {
    try {
      const ground = tree.treehouseYard(true);
      assert.notEqual(ground.floorY, Y.floorY, 'a yard at another height');
      assert.equal(await homesFeature.enterTreehouse(AT, homeEngine()), true);
      const hx = homeEngine({ query: (hook) => (hook === 'treehouseHeld' ? { street: BLOCK, lot: 1125, style: 'gf07' } : null) });
      homesFeature.homeScene('interior', hx).spawnTargets();
      const gate = hx.registered.find((r) => r.classId === 'treehouse_back_gate');
      assert.ok(Math.abs(gate.sprite.x - (ground.left + Y.gate.dx)) < 2, 'the same far end');
      assert.ok(Math.abs(gate.sprite.y - ground.floorY) <= 4, `on the Ground yard's floor (${gate.sprite.y} vs ${ground.floorY})`);
      const engine = new Proxy({ PIXI: testPixi, entityLayer: new Display(), fxLayer: new Display(), param: () => null, register: (t) => t }, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
      const lot = { street: BLOCK, lot: 1125, style: 'gf07' };
      const built = visitorHomeScene(engine, { owner: { id: 7, name: 'Ada' }, home: { owned: true }, treehouse: lot, homes: { treehouse: { placed: [] } } }, 'treehouse');
      const spots = built.populate(engine);
      assert.ok(Math.abs(spots.gate.y - ground.floorY) <= 4, "a visitor's too");
    } finally {
      tree.setTreehouseGround?.(false);
    }
  });

  it('Cultivate keeps the gate clear; the starting garden and Patches still stand', () => {
    const st = createTreeYardState({});
    const g = tree.treehouseBackGate();
    assert.equal(TREE_YARD_BED.gateX, g.x);
    const r = placementCheck(st, 'proto_patch', g.x + 40);
    assert.deepEqual([r.ok, r.msg], [false, 'Keep the Back Gate clear.']);
    for (const item of st.items) assert.equal(placementCheck(st, item.protoClass, item.rx, item.id).ok, true, `${item.protoClass} at ${item.rx}`);
  });
});
