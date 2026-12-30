/**
 * I574: cook from your own Refrigerator on the floor you stand on (js/making-larder.js,
 * js/features/making-larder-feature.js, js/making.js setMakingLarder). The pack first, then the Refrigerator, the food
 * moved into the pack before anything is made, so none is ever counted twice. The site's take is
 * tests/craftybot-whole-house-i572.test.js.
 * Run: node --test tests/cook-from-refrigerator-i574.test.js
 */
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { canCraft, craftRecipe, listRecipes, loadRecipeCatalogFromFile, recipeInputHave } from '../public/js/making.js?v=e14f8a25';
import { REFRIGERATOR_CLASS } from '../public/js/refrigerator.js?v=80989f10';
import { larderCounts, larderLine, larderPlan, larderShort } from '../public/js/making-larder.js?v=ac4f1514';
import { LARDER_TEXT, larderPlace, makingLarderFeature as larder } from '../public/js/features/making-larder-feature.js?v=f081b3f8';
import { homesFeature } from '../public/js/features/homes-feature.js?v=123778ef';

const PUB = join(import.meta.dirname, '..', 'public');
const fridge = (id, contents) => ({ id, classTsid: REFRIGERATOR_CLASS, x: 300, y: 560, contents });
const s = (classTsid, count, more = {}) => ({ classTsid, count, ...more });
const RECIPE = { key: 'soup', inputs: [{ classTsid: 'onion', qty: 2 }, { classTsid: 'cheese', qty: 1 }] };
const wait = () => new Promise((r) => setTimeout(r, 15));

let st;
const real = homesFeature._state;

/** Stand in the house with these pieces on its floors; `at` picks the scene. */
function stand({ placed = [], upper = [], tower = [], at = { room: 'interior' } } = {}) {
  st = { houseDecor: { placed }, floors: { upper: upper.map((p) => ({ placed: p })) }, towerDecor: tower.map((p) => ({ placed: p })), scene: at };
  st.decor = at?.tower != null ? st.towerDecor[at.tower] : at?.houseFloor ? st.floors.upper[at.houseFloor - 1] : st.houseDecor;
  larder._reset();
}
function engineWith(inv, extra = {}) {
  const e = {
    mode: 'solo', inv, said: [], data: {}, saves: 0, homeContext: () => ({ inHome: true, owned: true }), query: () => null,
    toast(t) { e.said.push(t); }, pushActivity(t) { e.said.push(t); }, setData(k, v) { e.data[k] = v; }, save() { e.saves += 1; }, playSound() {}, refreshPack() {}, updateHud() {},
    ...extra,
  };
  larder.init(e);
  return e;
}
const total = (e, cls) => (e.inv[cls] || 0) + (larderCounts(st.houseDecor)[cls]?.fridge || 0);

before(async () => {
  await loadRecipeCatalogFromFile(join(PUB, 'assets/content/recipes.json'));
  homesFeature._state = () => st;
});
beforeEach(() => stand());
after(() => { homesFeature._state = real; larder._setSiteTake(null); });

describe('I574 rules', () => {
  it('counts plain stacks only, and no cabinet', () => {
    const decor = { placed: [
      fridge(1, [s('onion', 3), null, s('onion', 2), s('cheese', 1, { points: [4] }), s('pickle', 2, { contents: [s('onion', 9)] })]),
      { id: 2, classTsid: 'bag_furniture_cabinet', contents: [s('onion', 40)] },
    ] };
    assert.deepEqual(larderCounts(decor), { onion: { fridge: 5, boxes: 0 } });
  });

  it('takes only what the pack is short of, or nothing at all when it is not enough', () => {
    const decor = { placed: [fridge(1, [s('onion', 3), s('onion', 2), s('cheese', 4)])] };
    const pack = { onion: 1 };
    const short = larderShort(RECIPE, 2, (c) => pack[c] || 0);
    assert.deepEqual(short, { onion: 3, cheese: 2 });
    const plan = larderPlan(decor, short);
    assert.deepEqual(plan.map((p) => [p.slot, p.cls, p.n, p.count]), [[1, 'onion', 2, 2], [0, 'onion', 1, 3], [2, 'cheese', 2, 4]]);
    assert.equal(larderPlan(decor, { onion: 6 }), null);
    assert.deepEqual(larderShort({ inputs: [{ classTsid: 'firefly_jar', qty: 1, full: 7 }] }, 1, () => 0), {}, 'a jar that is kept is the pack\'s own');
  });

  it('says both places in the row', () => {
    assert.deepEqual(larderLine(1, { fridge: 5 }, 3), { here: 'You have 1 here, ', there: '5 in the Refrigerator', short: false });
    assert.deepEqual(larderLine(0, { fridge: 2 }, 3), { here: 'None here, ', there: '2 in the Refrigerator', short: true });
    assert.equal(larderLine(4, {}, 3), null);
  });
});

describe('I574 where', () => {
  it('the floor you stand on, in your own house or Tower, and nowhere else', () => {
    const at = (scene, extra = {}) => { stand({ placed: [fridge(1, [s('onion', 5)])], upper: [[fridge(1, [s('onion', 2)])]], tower: [[], [fridge(1, [s('onion', 9)])]], at: scene }); return larderPlace(engineWith({}, extra)); };
    assert.deepEqual(at({ room: 'interior' }), { place: 'house', floor: 0 });
    assert.deepEqual(at({ room: 'interior', houseFloor: 1 }), { place: 'house', floor: 1 });
    assert.deepEqual(at({ room: 'interior', tower: 1 }), { place: 'tower', floor: 1 });
    for (const scene of [null, { room: 'street' }, { room: 'interior', tower: 1, construction: true }, { room: 'interior', apartment: true }, { room: 'interior', treehouse: true }]) assert.equal(at(scene), null, JSON.stringify(scene));
    assert.equal(at({ room: 'interior' }, { homeContext: () => ({ inHome: false }) }), null, 'not on a visit');
    // Another floor's Refrigerator is not beside you.
    stand({ placed: [], upper: [[fridge(1, [s('onion', 2)])]] });
    assert.equal(larder.makingLarderLine('onion', 1, engineWith({})), null);
  });

  it('only the player\'s own pack is helped: a machine\'s hold counts what it holds', () => {
    stand({ placed: [fridge(1, [s('onion', 5)])] });
    const e = engineWith({ onion: 1 });
    assert.equal(recipeInputHave(e.inv, { classTsid: 'onion', qty: 1 }), 6);
    assert.equal(recipeInputHave({ onion: 1 }, { classTsid: 'onion', qty: 1 }), 1);
  });
});

describe('I574 making', () => {
  it('offers the recipe on both, moves the food over first, and makes from the pack', () => {
    const opts = { learned: { ezcooking_1: 1, ezcooking_2: 1 } };
    const recipe = listRecipes().find((r) => r.tool === 'knife_and_board' && r.inputs.length > 1 && canCraft({ knife_and_board: 1, ...Object.fromEntries(r.inputs.map((i) => [i.classTsid, i.qty])) }, r, opts).ok);
    assert.ok(recipe, 'a hand recipe to try');
    const pack = { [recipe.tool]: 1 };
    const stock = recipe.inputs.map((i) => s(i.classTsid, i.qty * 2));
    stand({ placed: [fridge(1, stock)] });
    const e = engineWith(pack);
    const loose = canCraft(e.inv, recipe, opts);
    const strict = canCraft(e.inv, recipe, { ...opts, packOnly: true });
    assert.equal(loose.ok, true, JSON.stringify(loose));
    assert.equal(strict.ok, false, 'the pack alone cannot');
    const made = craftRecipe(e.inv, { energy: 1e4, xp: 0 }, recipe.key, opts);
    assert.equal(made.ok, false, 'a make never eats out of the Refrigerator itself');
    assert.equal(larder.makingLarderPull(recipe, 2, () => assert.fail('solo goes straight on'), e), null);
    for (const i of recipe.inputs) assert.deepEqual([e.inv[i.classTsid], larderCounts(st.houseDecor)[i.classTsid]], [i.qty * 2, undefined]);
    assert.equal(e.saves, 1);
    assert.match(e.said[0], /^You took .* out of the Refrigerator\.$/);
  });

  it('moves nothing when it is not enough, or the pack has no room for it', () => {
    stand({ placed: [fridge(1, [s('onion', 3), s('cheese', 1)])] });
    let e = engineWith({});
    assert.equal(larder.makingLarderPull(RECIPE, 2, null, e), null, 'the make says what is missing');
    assert.deepEqual([total(e, 'onion'), e.inv.onion || 0], [3, 0]);
    const seen = [];
    e = engineWith({}, { query: (h, cls, n, o) => { if (h !== 'packRoom') return null; seen.push([cls, n, { ...o.inv }]); return cls === 'cheese' ? 0 : n; } });
    assert.equal(larder.makingLarderPull(RECIPE, 1, null, e), true);
    assert.deepEqual([e.said, e.inv.onion || 0], [[LARDER_TEXT.noRoom('the Refrigerator')], 0]);
    assert.deepEqual(seen, [['onion', 2, {}], ['cheese', 1, { onion: 2 }]], 'the second asked with the first in');
  });
});

describe('I574 online', () => {
  const online = (inv, extra) => engineWith(inv, { mode: 'multiplayer', ...extra });
  const settle = async () => { for (let i = 0; i < 6; i += 1) await wait(); };

  it('takes each stack through the site once, then makes; a second press while it waits does nothing', async () => {
    stand({ placed: [fridge(4, [s('onion', 5), s('cheese', 2)])] });
    const e = online({ onion: 1 });
    const asked = [];
    let again = 0;
    larder._setSiteTake(async (q) => { asked.push(q); await wait(); return { ok: true, taken: q.n }; });
    assert.equal(larder.makingLarderPull(RECIPE, 2, () => { again += 1; }, e), true);
    assert.equal(larder.makingLarderPull(RECIPE, 2, () => { again += 1; }, e), true);
    await settle();
    assert.deepEqual(asked.map((q) => [q.place, q.floor, q.pid, q.slot, q.cls, q.n, q.expectedCount]), [['house', 0, 4, 0, 'onion', 3, 5], ['house', 0, 4, 1, 'cheese', 2, 2]]);
    assert.equal(again, 1);
    assert.deepEqual([e.inv.onion, e.inv.cheese, total(e, 'onion'), total(e, 'cheese')], [4, 2, 6, 2]);
  });

  it('a key-holder got there first: nothing comes out, and it says so', async () => {
    stand({ placed: [fridge(4, [s('onion', 5), s('cheese', 2)])] });
    const e = online({});
    larder._setSiteTake(async () => ({ ok: false, why: 'stale' }));
    larder.makingLarderPull(RECIPE, 1, () => assert.fail('not made'), e);
    await settle();
    assert.deepEqual([total(e, 'onion'), e.inv.onion || 0, e.said.at(-1)], [5, 0, LARDER_TEXT.changed.fridge]);
  });

  it('no answer half way: what came out is in the pack, the rest where it was', async () => {
    stand({ placed: [fridge(4, [s('onion', 5), s('cheese', 2)])] });
    const e = online({});
    larder._setSiteTake(async (q) => (q.cls === 'onion' ? { ok: true, taken: q.n } : { ok: false, why: 'offline' }));
    larder.makingLarderPull(RECIPE, 1, () => assert.fail('not made'), e);
    await settle();
    assert.deepEqual([e.inv.onion, e.inv.cheese || 0, total(e, 'onion'), total(e, 'cheese'), e.said.at(-1)], [2, 0, 5, 2, LARDER_TEXT.offline]);
  });

  it('taken out by hand while the site was asked: it is not put in the pack a second time', async () => {
    stand({ placed: [fridge(4, [s('onion', 2), s('cheese', 1)])] });
    const e = online({});
    larder._setSiteTake(async (q) => {
      if (q.cls === 'onion') { st.houseDecor.placed[0].contents[0] = null; e.inv.onion = (e.inv.onion || 0) + 2; }
      return { ok: true, taken: q.n };
    });
    larder.makingLarderPull(RECIPE, 1, () => {}, e);
    await settle();
    assert.equal(total(e, 'onion'), 2);
  });

  it('a save that cannot be stored moves nothing', async () => {
    stand({ placed: [fridge(4, [s('onion', 2), s('cheese', 1)])] });
    const e = online({});
    larder._setSiteTake(async () => assert.fail('never asked'), async () => false);
    larder.makingLarderPull(RECIPE, 1, () => assert.fail('not made'), e);
    await settle();
    assert.deepEqual([e.said.at(-1), total(e, 'onion')], [LARDER_TEXT.offline, 2]);
    assert.equal(e.inv.onion || 0, 0);
  });
});
