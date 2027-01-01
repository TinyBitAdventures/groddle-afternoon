/**
 * Lane treeyard (Austin 2026-12-07: "give every treehouse home Glitch's garden yard"): the treehouse's yard
 * of GF_POL's 2011 render (js/treehouse.js TREEHOUSE.yard), its garden of 12 bare plots and three Patches
 * (home-cultivation.js TREE_YARD_BED), as the house garden and back yard work: solo (drawn, tended, saved,
 * given back with the treehouse) and online (a house key-holder tends it, the site's yard "tree").
 * The steps, the landing and the jump are tests/treehouse.test.js's.
 *
 * Run: node --test tests/treehouse-yard.test.js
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

const { TREEHOUSE, TREEHOUSE_BLOCKS, TREEHOUSE_TSID } = await import('../public/js/treehouse.js?v=8ade2f1d');
const {
  TREE_YARD,
  TREE_YARD_BED,
  addWear,
  createBackYardState,
  cultivate,
  cultivationChoices,
  createTreeYardState,
  maxWear,
  removeCultivation,
  homeStreetLayout,
  isTreeYard,
  normalizeCultivationState,
  placementCheck,
  quoteYardExpansion,
  treeYardGarden,
} = await import('../public/js/home-cultivation.js?v=3d46dfbf');
const { homesFeature, treehouseGiveBack, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=9007bde9');
const { resetTreehouseForTests } = await import('../public/js/features/treehouse-feature.js?v=001a20a9');
const { mayTendYard, normalizeTendActs, tendGardensFor } = await import('../public/js/neighbours-mp.js?v=666848e3');
const { visitGardenPlots, visitSceneKey } = await import('../public/js/home-live.js?v=40923b85');
const { createGarden } = await import('../public/js/garden.js?v=e14b05cc');
const { createPlot, growTree } = await import('../public/js/patches.js?v=f28c55c6');

const Y = TREEHOUSE.yard;
const AT = { street: TREEHOUSE_BLOCKS[0].tsid, x: -650, label: 'Doon Way Treehouses' };

/** The home scene's engine (homes-feature's own drawing on the fake Pixi), its gardens recorded. */
function homeEngine({ boxes = null } = {}) {
  const gardens = [];
  const data = {};
  const slots = {};
  const base = {
    mode: 'solo',
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() {},
    setData: (k, v) => { data[k] = v; },
    toast() {},
    playSound() {},
    pushActivity() {},
    inv: {},
    player: { x: -900, y: Y.floorY },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    homeOwned: () => true,
    register: (t) => t,
    unregister() {},
    query: (hook, arg) => (hook === 'movingBoxPack' && boxes ? boxes(arg) : null),
    streetSlot: (id, tsid) => (slots[`${id}:${tsid}`] ||= {}),
    homeTravel: () => Promise.resolve({ ok: true }),
    spawnGarden: (opts) => {
      const e = { classId: 'garden_new', sprite: { x: opts.x, y: opts.y }, state: { garden: opts.garden || createGarden({ cols: opts.cols, rows: opts.rows }) }, opts };
      gardens.push(e);
      return e;
    },
    gardens,
    data,
    slots,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

/** Into your treehouse and its scene shown (spawnTargets, enter), as game.js renderHomeScene does. */
async function enterYard(eng = homeEngine()) {
  assert.equal(await homesFeature.enterTreehouse(AT, eng), true);
  const scene = homesFeature.homeScene('interior', eng);
  scene.spawnTargets();
  scene.enter();
  return { eng, scene };
}

beforeEach(() => {
  resetTreehouseForTests();
  homesFeature.restore({}, homeEngine());
});

describe("the treehouse yard: a new one starts as GF_POL's (12 bare plots and three Patches), then it is the owner's", () => {
  it('a new yard: one garden (4 x 3, no bed) and three Patches at the render\'s places, on the yard floor', () => {
    const st = createTreeYardState();
    assert.equal(isTreeYard(st), true);
    assert.equal(st.yard, TREE_YARD);
    assert.deepEqual(st.items.map((r) => [r.id, r.protoClass, r.rx]), [
      [1, 'proto_crop_garden_medium', Y.garden.x],
      [2, 'proto_patch', Y.patches[0]],
      [3, 'proto_patch', Y.patches[1]],
      [4, 'proto_patch', Y.patches[2]],
    ]);
    assert.deepEqual(Y.patches, [-1517, -1207, -474], 'the render\'s three Patches (world x off the render, k 0.232)');
    assert.deepEqual([Y.garden.cols, Y.garden.rows, Y.garden.style], [4, 3, 'none'], 'the render\'s bare 4 x 3 plots');
    assert.deepEqual(treeYardGarden(st, st.items[0]), TREE_YARD_BED.garden);
    assert.equal(treeYardGarden(st, st.items[1]), null);
    for (const r of st.items) assert.ok(r.rx > Y.left + 100 && r.rx < Y.right - 100, `${r.protoClass} in the yard`);
    const L = homeStreetLayout(st);
    assert.deepEqual([L.houseX, L.lotLeft], [0, Y.left], 'rx is the world x');
    assert.ok(L.maxRx < 0, 'cultivations stand in the clearing, left of the room');
    assert.equal(st.nextId, 5);
  });

  it('a save keeps what the owner made of it: their own things, the starting garden\'s plots, an emptied yard empty', () => {
    const garden = createGarden({ cols: 4, rows: 3 });
    garden.plots['1-1'].state = 'seeds';
    const st = normalizeCultivationState({ yard: TREE_YARD, items: [{ id: 1, protoClass: 'proto_crop_garden_medium', rx: -800 }, { id: 9, protoClass: 'proto_beryl_rock', rx: -1300 }, { id: 10, protoClass: 'proto_tower', rx: -1600 }], nextId: 11, gardens: { 1: garden, 4: {} } });
    assert.equal(isTreeYard(st), true);
    assert.deepEqual(st.items.map((r) => r.protoClass), ['proto_crop_garden_medium', 'proto_beryl_rock'], 'no Tower in a treehouse yard');
    assert.deepEqual(Object.keys(st.gardens), ['1']);
    assert.equal(st.gardens[1].plots['1-1'].state, 'seeds');
    assert.equal(st.nextId, 11);
    const empty = createTreeYardState({ items: [], nextId: 5 });
    assert.deepEqual(empty.items, [], 'a yard its owner cleared stays clear');
  });

  it('Cultivate as the back yard: the same choices but the Tower, the same prices; place, Remove; no Expand', () => {
    const pc = { level: 60, imagination: 1e6 };
    const st = createTreeYardState();
    const back = createBackYardState({ items: st.items.map((r) => ({ ...r })) });
    const names = (rows) => rows.map((r) => [r.protoClass, r.cost]);
    assert.deepEqual(names(cultivationChoices(st, pc)), names(cultivationChoices(back, pc)), 'the back yard\'s choices and prices, counted in this yard');
    assert.ok(!cultivationChoices(st, pc).some((r) => r.protoClass === 'proto_tower'));
    // The render's layout fills the clearing: something new needs something gone first.
    assert.equal(cultivate(st, { ...pc }, 'proto_beryl_rock', -1360).reason, 'overlap');
    assert.equal(removeCultivation(st, 3).ok, true, 'a starting Patch can go');
    const before = pc.imagination;
    const placed = cultivate(st, pc, 'proto_beryl_rock', -1207, { rng: () => 0 });
    assert.equal(placed.ok, true, placed.msg);
    assert.equal(placed.item.id, 5);
    assert.ok(pc.imagination < before, 'it costs what the back yard\'s does');
    assert.equal(cultivate(st, pc, 'proto_patch', -1250).reason, 'overlap');
    assert.equal(placementCheck(st, 'proto_patch', Y.steps.x - 80).msg, 'Keep the foot of the steps clear.');
    assert.equal(placementCheck(st, 'proto_patch', 200).ok, false, 'not under the room');
    assert.equal(placementCheck(st, 'proto_patch', Y.left + 20).ok, false, 'not past the forest\'s edge');
    assert.equal(removeCultivation(st, 1).ok, true, 'the starting garden can go');
    assert.equal(st.gardens[1], undefined);
    assert.equal(placementCheck(st, 'proto_crop_garden_large', -800).ok, true, 'and something else in its place');
    const quote = quoteYardExpansion(st, pc, 'left');
    assert.deepEqual([quote.ok, quote.count], [false, 0], 'the render\'s clearing: no Expand');
  });

  it('its things wear out as the back yard\'s do; only the starting garden is 4 x 3 bare plots', () => {
    const st = createTreeYardState();
    const max = maxWear(st.items[1]);
    assert.ok(max > 0);
    let res = null;
    for (let i = 0; i < max; i += 1) res = addWear(st, 2, 1);
    assert.equal(res.depleted, true, 'a Patch wears out');
    const pc = { level: 60, imagination: 1e6 };
    removeCultivation(st, 1);
    const g = cultivate(st, pc, 'proto_crop_garden_medium', -800, { rng: () => 0 });
    assert.equal(g.ok, true, g.msg);
    assert.equal(treeYardGarden(st, g.item), null, 'a garden cultivated later is the crop garden\'s own size');
  });
});

describe('solo: the yard drawn with the treehouse, tended, saved, given back', () => {
  it('in your treehouse: the garden 4 x 3 bare on the yard floor; the Patches in the treehouse\'s place', async () => {
    const { eng } = await enterYard();
    assert.equal(eng.gardens.length, 1);
    const { opts } = eng.gardens[0];
    assert.deepEqual([opts.x, opts.y, opts.cols, opts.rows, opts.style], [Y.garden.x, Y.floorY + 2, 4, 3, 'none']);
    assert.equal(eng.data.homeTreeYard, `crop_garden_medium@${Y.garden.x},${Y.patches.map((x) => `patch@${x}`).join(',')}`);
    assert.equal(homesFeature._state().treeCult.yard, TREE_YARD);
  });

  it('what you sow stays with the treehouse: the save carries the yard and a reload gets it back', async () => {
    const { eng } = await enterYard();
    eng.gardens[0].state.garden.plots['2-3'].state = 'seeds';
    eng.gardens[0].state.garden.plots['2-3'].seed = 'seed_carrot';
    const saved = JSON.parse(JSON.stringify(homesFeature.save(eng)));
    assert.equal(saved.treehouse.yard.yard, TREE_YARD);
    assert.equal(saved.treehouse.yard.gardens[1].plots['2-3'].seed, 'seed_carrot');
    homesFeature.restore({}, homeEngine());
    assert.equal(homesFeature._state().treeCult, null);
    homesFeature.restore(saved, homeEngine());
    assert.equal(homesFeature._state().treeCult.gardens[1].plots['2-3'].seed, 'seed_carrot');
    assert.equal(homesFeature._state().treeDecor?.yard, undefined, 'the room\'s decor carries no yard');
    const again = await enterYard();
    assert.equal(again.eng.gardens[0].opts.garden.plots['2-3'].seed, 'seed_carrot', 'drawn as sown');
  });

  it('the yard is the treehouse\'s, never the house\'s: its scene is not the house (#1064 place marks)', async () => {
    await enterYard();
    const st = homesFeature._state();
    assert.equal(st.scene.treehouse, true);
    assert.notEqual(st.scene.place, 'house');
    assert.notEqual(st.treeCult, st.backCult);
    assert.notEqual(st.treeCult, st.cult);
  });

  it('given back with the treehouse: what grows comes home in the Moving Box, the yard starts bare', async () => {
    const packed = [];
    const eng = homeEngine({ boxes: (arg) => { if (!arg.dryRun) packed.push(...arg.stacks); return [{ items: arg.stacks }]; } });
    await enterYard(eng);
    const plots = eng.gardens[0].state.garden.plots;
    Object.assign(plots['1-1'], { state: 'seeds', seed: 'seed_carrot' });
    eng.streetSlot('patches', TREEHOUSE_TSID).p2 = { seed: 'x' };
    const res = treehouseGiveBack(eng);
    assert.equal(res.ok, true);
    assert.ok(packed.some((s) => s.classTsid === 'seed_carrot' && s.count === 1), 'the seed sown comes back');
    assert.equal(homesFeature._state().treeCult, null);
    assert.deepEqual(eng.slots[`patches:${TREEHOUSE_TSID}`], {}, 'its Patches start bare');
  });
});

describe('online: a house key-holder tends the yard (yard "tree", the site\'s HomeTending)', () => {
  const view = (plots) => ({ owner: { id: 7, name: 'Ada' }, home: { owned: true, style: 'meadow' }, homes: { treehouse: { placed: [], yard: { yard: TREE_YARD, gardens: { 1: { cols: 4, rows: 3, plots } } } } } });

  it('the visitor\'s scene draws the owner\'s garden 4 x 3 with their plots, and the three Patches', () => {
    const garden = createGarden({ cols: 4, rows: 3 });
    garden.plots['1-2'].state = 'shoots';
    const eng = homeEngine();
    const drawn = [];
    const built = visitorHomeScene(eng, view(garden.plots), 'treehouse', { drawn });
    assert.deepEqual(built.walls.map((w) => w.id || 'steps').length, 2, 'the steps, and the ladder to the store under the deck (I883)');
    const out = built.populate(eng);
    assert.equal(out.gardens.length, 1);
    const { opts } = out.gardens[0];
    assert.deepEqual([opts.x, opts.y, opts.cols, opts.rows, opts.style], [Y.garden.x, Y.floorY + 2, 4, 3, 'none']);
    assert.equal(opts.garden.plots['1-2'].state, 'shoots');
    assert.equal(drawn.filter((d) => d.part === 'patch').length, 3);
  });

  it('the house\'s key tends it, a let-in or an apartment key does not; the owner\'s game finds the garden', () => {
    assert.equal(mayTendYard('tree', true), true);
    assert.equal(mayTendYard('tree', false), false);
    assert.equal(mayTendYard('tree', false, true), false);
    const [a] = normalizeTendActs([{ id: 'tend-0123456789abcdef', yard: 'tree', garden: '1', plot: '1-1', act: 'water' }]);
    assert.equal(a.yard, 'tree');
    const treeCult = createTreeYardState({ gardens: { 1: createGarden({ cols: 4, rows: 3 }) } });
    assert.equal(tendGardensFor({ treeCult, cult: {}, backCult: {} }, 'tree'), treeCult);
    const plots = { '1-1': { state: 'crop' } };
    assert.deepEqual(visitGardenPlots(view(plots), 'tree', '1'), plots);
  });

  it('a visitor sees what grows in the Patches: the owner\'s plots (homesSlice treehouse.plots) drawn in them', () => {
    const tree = createPlot('patch', { now: 1000 });
    tree.stage = 'seedling';
    tree.seedling = { trantClass: 'trant_bean', beanClass: '', plantedAt: 1000, minAt: 1000, maxAt: 2000, upgradeGrowLevel: 0, petted: 3, petters: 1, growLevel: 4, thirdPetAt: 1000 };
    growTree(tree, 2000);
    const seen = view({});
    seen.homes.treehouse.plots = JSON.parse(JSON.stringify({ 'patch:1': tree, 'patch:9': { stage: 'nonsense' }, '../x': tree }));
    const eng = homeEngine();
    const drawn = [];
    visitorHomeScene(eng, seen, 'treehouse', { drawn }).populate(eng);
    const patches = drawn.filter((d) => d.part === 'patch');
    assert.equal(patches.length, 3, 'all three Patches');
    // The second Patch (id 3, plot key patch:1) carries the owner's Bean Tree (drawn as a tree: on its feet,
    // facing its way); the others are fresh Patches (soil); a bad plot or key is a fresh Patch too.
    const z = patches.map((d) => d.shown?.zIndex);
    assert.ok(z[1] > z[0] && z[0] === z[2], `the tree stands in front of the soil: ${z}`);
    assert.notEqual(visitSceneKey(seen), visitSceneKey(view({})), 'a tree grown in a Patch is a new look for the visitor');
    const later = JSON.parse(JSON.stringify(seen));
    later.homes.treehouse.plots['patch:1'].tree.lastCycleAt = 99999;
    assert.equal(visitSceneKey(later), visitSceneKey(seen), 'its timers ticking are not');
  });

  it('a crop changing in the yard is no new scene for a visitor (the garden is updated in place)', () => {
    assert.equal(visitSceneKey(view({ '1-1': { state: 'crop' } })), visitSceneKey(view({ '1-1': { state: 'seeds' } })));
  });
});

describe('the street map shows the whole place: the yard left of the room too', () => {
  it('a scene reaching left of 0 (mapLeft) is mapped from there: the yard\'s left end at the map\'s left edge', async () => {
    const { mapGeometry, mapToWorld, toMap } = await import('../public/js/ui/street-minimap.js?v=98065056');
    const street = { bounds: { l: 0, r: TREEHOUSE.width, t: 0, b: Y.bottom }, mapLeft: Y.left };
    const g = mapGeometry(street, { width: 200 });
    assert.equal(g.W, TREEHOUSE.width - Y.left);
    assert.equal(g.x0, Y.left);
    assert.equal(toMap(g, Y.left, 0).x, 0);
    assert.equal(toMap(g, TREEHOUSE.width, 0).x, 200);
    assert.equal(Math.round(mapToWorld(g, 0, 0).x), Y.left);
    // A street (no mapLeft) is as it was.
    const plain = mapGeometry({ bounds: { l: -300, r: 1700, t: 0, b: 800 } }, { width: 200 });
    assert.deepEqual([plain.W, plain.x0, toMap(plain, 0, 0).x], [2000, 0, 0]);
  });
});
