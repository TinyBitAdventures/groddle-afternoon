/**
 * #1984 (flask, a Firebog apartment): In front did nothing for a wall lamp hung across an OK 3x6 Cabinet.
 * Every wall piece draws under all the floor furniture, so its z never came into it. In front now draws a
 * wall piece over the back pieces it hangs across (`over`); Behind puts it back on the wall.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  createHomeDecorState,
  furnitureDrawsInFront,
  furnitureHolderOf,
  moveFurniture,
  normalizeHomeDecorState,
  placeFurniture,
  renderOrder,
  restackFurniture,
} from '../public/js/home-decor.js?v=dde7b7b5';
import { FURNITURE_FIELDS, applySnapshot, snapshotRows } from '../public/js/home-arrange.js?v=ce69392f';
import { ARRANGE_ONLY_FIELDS, LAYOUT_FIELDS } from '../public/js/home-steward.js?v=e437889e';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';

const LAMP = 'furniture_walllamp';
const CABINET = 'bag_cabinet_ok_3_3';

function room() {
  const state = createHomeDecorState({ storage: { [LAMP]: 1, [CABINET]: 1, furniture_chair: 1 } });
  const cabinet = placeFurniture(state, {}, CABINET, { x: 900 }).item;
  const lamp = placeFurniture(state, {}, LAMP, { x: 860, y: cabinet.y - 100 }).item;
  return { state, cabinet, lamp };
}
const above = (state, a, b) => {
  const order = renderOrder(state).map((r) => r.id);
  return order.indexOf(a.id) > order.indexOf(b.id);
};

describe('#1984: a wall lamp comes in front of the cabinet it hangs across', () => {
  it('In front puts it over the cabinet and moves nothing; Behind puts it back', () => {
    const { state, cabinet, lamp } = room();
    const at = { x: lamp.x, y: lamp.y };
    assert.equal(above(state, lamp, cabinet), false);
    assert.equal(restackFurniture(state, lamp.id).ok, true);
    assert.equal(above(state, lamp, cabinet), true);
    assert.deepEqual({ x: lamp.x, y: lamp.y }, at);
    assert.equal(furnitureDrawsInFront(lamp), false, 'players still stand in front of it');
    restackFurniture(state, lamp.id, true);
    assert.equal(above(state, lamp, cabinet), false);
    assert.equal(furnitureHolderOf(lamp), 'wall');
  });

  it('the cabinet comes back over it with its own In front', () => {
    const { state, cabinet, lamp } = room();
    restackFurniture(state, lamp.id);
    restackFurniture(state, cabinet.id);
    assert.equal(above(state, lamp, cabinet), false);
  });

  it('on bare wall it stays a wall piece', () => {
    const { state, lamp } = room();
    moveFurniture(state, lamp.id, { x: 300, y: lamp.y });
    restackFurniture(state, lamp.id);
    assert.equal(lamp.over, undefined);
    assert.equal(furnitureHolderOf(lamp), 'wall');
  });

  it('is kept with the save, undone with the move, and only on wall pieces with a holder we know', () => {
    const { state, cabinet, lamp } = room();
    const before = snapshotRows(state.placed, FURNITURE_FIELDS);
    restackFurniture(state, lamp.id);
    const kept = normalizeHomeDecorState(JSON.parse(JSON.stringify(state)));
    assert.equal(kept.placed.find((r) => r.id === lamp.id).over, lamp.over);
    const odd = JSON.parse(JSON.stringify(state));
    odd.placed.find((r) => r.id === lamp.id).over = 'front';
    odd.placed.find((r) => r.id === cabinet.id).over = 'chair';
    for (const r of normalizeHomeDecorState(odd).placed) assert.equal(r.over, undefined);
    applySnapshot(state.placed, before, FURNITURE_FIELDS);
    assert.equal(above(state, lamp, cabinet), false);
  });

  it('a layout and a hall keep it, and the site lets a hall member change it', { skip: skipWithoutSite }, () => {
    assert.ok(LAYOUT_FIELDS.includes('over') && ARRANGE_ONLY_FIELDS.includes('over'));
    const php = readFileSync(sitePath('src/HallSocial.php'), 'utf8');
    const fields = /ARRANGE_FIELDS = \[([^\]]*)\]/.exec(php)[1].match(/'(\w+)'/g).map((s) => s.slice(1, -1));
    assert.deepEqual(fields, [...ARRANGE_ONLY_FIELDS]);
  });
});
