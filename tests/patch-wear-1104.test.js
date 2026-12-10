/**
 * #1104: a home Patch's lifespan never moved (2000/2000 however its trees were used). Glitch wore a home
 * Patch 5 a dig (patch.js 614, addWear(5)) and, with a tree grown on it, each harvest by the yield times
 * its base cost (include/trants.js 298 and 419, wood_tree.js 768); the wear rides the plot from Patch to
 * Seedling to tree and back (patch.js 750, patch_seedling.js 146, include/trants.js 748-773). Tend,
 * plant, pet and water wear nothing. The remake's yard wore only on rocks, gardens and resource nodes.
 *
 * Run: node --test tests/patch-wear-1104.test.js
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

const { TREEHOUSE, TREEHOUSE_BLOCKS } = await import('../public/js/treehouse.js?v=053d0ea1');
const { maxWear } = await import('../public/js/home-cultivation.js?v=90de311e');
const { homesFeature, patchItemForPlot, patchUseWear, PATCH_DIG_WEAR } = await import('../public/js/features/homes-feature.js?v=b9318da9');
const { resetTreehouseForTests } = await import('../public/js/features/treehouse-feature.js?v=8a0be8ce');
const { patchTreeYield } = await import('../public/js/patches.js?v=63ea81b3');
const { itemBaseCost } = await import('../public/js/vendor.js?v=39e37cbc');
const { createGarden } = await import('../public/js/garden.js?v=86743fbf');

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

async function enterYard(eng = homeEngine()) {
  assert.equal(await homesFeature.enterTreehouse(AT, eng), true);
  const scene = homesFeature.homeScene('interior', eng);
  scene.spawnTargets();
  scene.enter();
  return { eng };
}

const patches = () => homesFeature._state().treeCult.items.filter((r) => r.protoClass === 'proto_patch');

beforeEach(() => {
  resetTreehouseForTests();
  homesFeature.restore({}, homeEngine());
});

describe('#1104: what wears a home Patch (Glitch patch.js 614, include/trants.js 419, wood_tree.js 768)', () => {
  it('a dig is 5; a harvest is its yield times the base cost; tending, planting, petting, watering nothing', () => {
    assert.equal(PATCH_DIG_WEAR, 5);
    assert.equal(patchUseWear('patches:dug'), 5);
    assert.equal(patchUseWear('trant_fruit:harvest', { yield: { cherry: 6 } }), 6 * itemBaseCost('cherry'));
    assert.equal(patchUseWear('trant_egg:harvest', { yield: { egg_plain: 3 } }), 3 * itemBaseCost('egg_plain'));
    assert.equal(patchUseWear('wood_tree:harvest', { yield: { plank: 40 } }), 40 * itemBaseCost('plank'));
    assert.ok(itemBaseCost('plank') > 0 && itemBaseCost('cherry') > 0);
    for (const c of ['patch:tend', 'patch:plant', 'patch_seedling:pet', 'trant_fruit:pet', 'trant_fruit:water', 'trants_harvested:trant_fruit']) {
      assert.equal(patchUseWear(c, { yield: { cherry: 6 } }), 0, c);
    }
  });

  it('the harvest yield: a trant\'s fruit with its Super Harvest bonus, a Wood Tree\'s planks', () => {
    assert.deepEqual(patchTreeYield('trant_fruit', 'harvest', { ok: true, harvest: { fruitClass: 'cherry', amount: 12, baseAmount: 6 } }), { cherry: 12 });
    assert.deepEqual(patchTreeYield('wood_tree', 'harvest', { ok: true, woodHarvest: { plankYield: 40 } }), { plank: 40 });
    assert.deepEqual(patchTreeYield('trant_fruit', 'pet', { ok: true }), {});
    assert.deepEqual(patchTreeYield('trant_fruit', 'harvest', { ok: false }), {});
  });

  it('the plot key names the yard\'s own Patch, in livePatchSlots order', () => {
    const items = [{ id: 1, protoClass: 'proto_crop_garden_medium' }, { id: 2, protoClass: 'proto_patch', endClass: 'patch' }, { id: 3, protoClass: 'proto_patch', endClass: 'patch' }];
    assert.equal(patchItemForPlot(items, 'patch:1')?.id, 3);
    assert.equal(patchItemForPlot(items, 'tree:4'), null);
    assert.equal(patchItemForPlot(items, null), null);
  });
});

describe('#1104: in your yard, the Patch you dig or harvest from wears', () => {
  it('a dig wears that Patch 5; a tree harvest on the next one wears it by the yield', async () => {
    const { eng } = await enterYard();
    const [a, b, c] = patches();
    assert.deepEqual([a.wear || 0, b.wear || 0, c.wear || 0], [0, 0, 0]);
    homesFeature.onEvent('patches:dug', 1, eng, { plotKey: 'patch:0' });
    homesFeature.onEvent('patch:tend', 1, eng, { plotKey: 'patch:0' });
    homesFeature.onEvent('trant_fruit:harvest', 1, eng, { plotKey: 'patch:1', yield: { cherry: 8 } });
    homesFeature.onEvent('trants_harvested:trant_fruit', 1, eng, { plotKey: 'patch:1', yield: { cherry: 8 } });
    const [a2, b2, c2] = patches();
    assert.equal(a2.wear, 5, 'the dug Patch');
    assert.equal(b2.wear, 8 * itemBaseCost('cherry'), 'the harvested tree\'s Patch, once');
    assert.equal(c2.wear || 0, 0, 'the third untouched');
  });

  it('enough Wood Tree harvests wear a Patch out (2000 at 5 a plank: ten 40-plank harvests)', async () => {
    const { eng } = await enterYard();
    const max = maxWear(patches()[0]);
    assert.equal(max, 2000, 'patch.js cultivation_max_wear');
    for (let i = 0; i < 10; i += 1) homesFeature.onEvent('wood_tree:harvest', 1, eng, { plotKey: 'patch:0', yield: { plank: 40 } });
    const worn = homesFeature._state().treeCult.items.find((r) => r.id === 2);
    assert.equal(worn.depleted, true, 'worn out into its proto');
  });

  it('game.js and the patches feature send the plot with the dig and the harvest', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /target\.plotKey\s*\? \{ plotKey: target\.plotKey, yield: patchTreeYield\(target\.classId, verbId, result\) \}/);
    const feat = readFileSync(join(root, 'public/js/features/patches-feature.js'), 'utf8');
    assert.match(feat, /engine\.achievement\(row\.counter, row\.amount, \{ plotKey: entity\.key \}\)/);
    assert.match(feat, /grownFromBean: true,[\s\S]{0,160}plotKey: entity\.key,/);
  });
});
