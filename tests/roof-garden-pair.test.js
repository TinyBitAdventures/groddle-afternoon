/** I1323: the large Alakol house's roof beds hold one garden of three rows, or two of two rows, one behind the other. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import * as C from '../public/js/home-cultivation.js?v=731b0d05';
import { swapCultivations } from '../public/js/home-arrange.js?v=b0aed348';
import { keepModelHome } from '../public/js/model-home-rooms.js?v=417b734e';

const file = JSON.parse(readFileSync(new URL('../public/assets/home-interiors/alakol-large.json', import.meta.url), 'utf8'));
keepModelHome('alakol-large', file);
const [MEDIUM, LARGE, SMALL] = ['proto_crop_garden_medium', 'proto_crop_garden_large', 'proto_crop_garden_small'];
const spot = (id) => file.home.gardens.find((g) => g.id === id);
const yard = (...rows) => C.createModelYardState({ items: rows.map(([protoClass, id], i) => ({ id: i + 1, protoClass, rx: spot(id).x })), nextId: rows.length + 1 }, { layout: 'alakol-large', room: 1 });
const at = (st, proto, id, except = null) => C.placementCheck(st, proto, spot(id).x, except, { y: spot(id).y });
const free = (st, proto) => C.freeModelSpots(st, null, proto).map((s) => s.id);

describe('two gardens in one roof bed (I1323)', () => {
  it('every home file that names a place behind names a real front spot, at another x, further back', () => {
    for (const g of file.home.gardens.filter((s) => s.behind)) {
      const front = spot(g.behind);
      assert.ok(front && !front.behind);
      assert.notEqual(front.x, g.x);
      assert.ok(g.y < front.y);
      assert.ok(g.plots[1] < front.plots[1]);
    }
    assert.equal(file.home.gardens.filter((s) => s.behind).length, 2);
  });
  it('the place behind opens over a garden of two rows, and not over an empty front, a large garden or a tree', () => {
    assert.ok(!free(yard(), MEDIUM).includes('roof_1_back'));
    for (const front of [MEDIUM, SMALL]) {
      const st = yard([front, 'roof_1']);
      assert.ok(free(st, MEDIUM).includes('roof_1_back'), front);
      assert.equal(at(st, MEDIUM, 'roof_1_back').spotX, spot('roof_1_back').x);
      assert.equal(at(st, MEDIUM, 'roof_1_back').spotY, spot('roof_1_back').y);
      assert.ok(!free(st, MEDIUM).includes('roof_2_back'), 'the other bed is its own');
    }
    for (const front of [LARGE, 'proto_patch']) {
      const st = yard([front, 'roof_1']);
      assert.ok(!free(st, MEDIUM).includes('roof_1_back'), front);
      assert.equal(at(st, MEDIUM, 'roof_1_back').ok, false);
    }
  });
  it('nothing large, and no tree, goes in front of a garden behind; nor a large one or a tree behind', () => {
    const st = yard([MEDIUM, 'roof_1'], [MEDIUM, 'roof_1_back']);
    st.items.shift();
    assert.equal(at(st, LARGE, 'roof_1').msg, C.MODEL_YARD_TEXT.roomBehind);
    assert.equal(at(st, 'proto_patch', 'roof_1').msg, C.MODEL_YARD_TEXT.roomBehind);
    assert.equal(at(st, MEDIUM, 'roof_1').ok, true);
    assert.ok(!free(st, LARGE).includes('roof_1'));
    const one = yard([MEDIUM, 'roof_1']);
    assert.equal(at(one, LARGE, 'roof_1_back').ok, false);
    assert.equal(at(one, 'proto_patch', 'roof_1_back').ok, false);
  });
  it('a garden cannot move behind itself, and each of the pair swaps with the other', () => {
    const st = yard([MEDIUM, 'roof_1']);
    assert.equal(at(st, MEDIUM, 'roof_1_back', 1).ok, false);
    const two = yard([MEDIUM, 'roof_1'], [SMALL, 'roof_1_back']);
    assert.equal(swapCultivations(two, 1, 2, ['nudgery_1', 'nudgery_2']).ok, true);
    assert.deepEqual(two.items.map((r) => r.rx), [spot('roof_1_back').x, spot('roof_1').x]);
    const large = yard([MEDIUM, 'roof_1'], [MEDIUM, 'roof_1_back'], [LARGE, 'roof_2']);
    assert.equal(swapCultivations(large, 1, 3, ['nudgery_1', 'nudgery_2']).ok, false);
    assert.deepEqual(large.items.map((r) => r.rx), [spot('roof_1').x, spot('roof_1_back').x, spot('roof_2').x]);
  });
  it('the pointer\'s height says which row is meant, and an empty shut place is never in the way', () => {
    const two = yard([MEDIUM, 'roof_1'], [MEDIUM, 'roof_1_back']);
    const x = (spot('roof_1').x + spot('roof_1_back').x) / 2;
    assert.equal(C.modelSpotAt(two, x, spot('roof_1').y - 4).id, 'roof_1');
    assert.equal(C.modelSpotAt(two, x, spot('roof_1_back').y - 4).id, 'roof_1_back');
    assert.equal(C.modelSpotAt(yard([LARGE, 'roof_1']), x, spot('roof_1_back').y).id, 'roof_1');
    assert.equal(C.modelSpotAt(two, 2400, spot('yard_3').y).id, 'yard_3', 'the yard under the roof is still the yard');
  });
  it('both are kept by the save, and the pair is known as one bed', () => {
    const two = yard([MEDIUM, 'roof_1'], [MEDIUM, 'roof_1_back'], [MEDIUM, 'roof_2']);
    const back = C.normalizeCultivationState(JSON.parse(JSON.stringify(two)));
    assert.deepEqual(back.items.map((r) => r.rx), two.items.map((r) => r.rx));
    const pair = C.modelPairOf(back, back.items[0]);
    assert.deepEqual([pair.front.id, pair.back.id], [1, 2]);
    assert.equal(C.modelPairOf(back, back.items[1]).back.id, 2);
    assert.equal(C.modelPairOf(back, back.items[2]), null);
  });
});
