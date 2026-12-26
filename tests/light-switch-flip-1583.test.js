/**
 * #1583 (Austin 2026-12-19, Explainer dec-19-evening-check call 10 A): Flip was on while the Light Switch wore the
 * apartment's angled plate (apartment_room.swf, CC0), "and queue front-facing art". That art came (art queue job 36,
 * #1662): the plate faces the room, so Flip is off again, as the brief said it could be.
 *
 * Run: node --test tests/light-switch-flip-1583.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { LIGHT_SWITCH_CLASS, LIGHT_SWITCH_DECOR, setSwitchPlate } from '../public/js/home-light-switch.js?v=466cf8ec';
import { canFlipPiece, flipFurniture, furnitureDef, normalizeHomeDecorState, placeFurniture } from '../public/js/home-decor.js?v=c29cbabd';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('#1583 Light Switch Flip', () => {
  it('the front plate has nothing to flip', () => {
    assert.equal(LIGHT_SWITCH_DECOR.canFlip, false);
    assert.equal(furnitureDef(LIGHT_SWITCH_CLASS).canFlip, false);
    const decor = normalizeHomeDecorState({ layout: 'house' });
    const placed = placeFurniture(decor, {}, LIGHT_SWITCH_CLASS, { x: 400, y: 420 });
    assert.equal(placed.ok, true, placed.msg);
    assert.equal(placed.item.facingRight, true, 'placed as drawn');
    const res = flipFurniture(decor, placed.item.id);
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'cannot_flip');
  });

  it("the apartment's plate leans, so it flips; another plate faces as drawn again (#1755)", () => {
    const decor = normalizeHomeDecorState({ layout: 'house' });
    const { item } = placeFurniture(decor, {}, LIGHT_SWITCH_CLASS, { x: 400, y: 420 });
    setSwitchPlate(item, 'apartment');
    assert.equal(canFlipPiece(item), true);
    assert.equal(flipFurniture(decor, item.id).ok, true);
    assert.equal(item.facingRight, false);
    setSwitchPlate(item, 'fen');
    assert.equal(item.facingRight, true);
    assert.equal(flipFurniture(decor, item.id).reason, 'cannot_flip');
    assert.equal(canFlipPiece({ classTsid: 'furniture_chair' }), furnitureDef('furniture_chair').canFlip === true);
  });

  it('no stale "drawn straight on" note', () => {
    assert.doesNotMatch(readFileSync(join(root, 'public/js/home-light-switch.js'), 'utf8'), /drawn straight on/);
  });
});
