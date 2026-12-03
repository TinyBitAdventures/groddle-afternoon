/**
 * #903 (iPhone 402x812): a Piggy Feeder's Deposit "how many?" offered Max = every food you hold
 * (436 Grain), though the feeder holds 80 and depositFeeder only takes the room. game.js pickMax
 * asks features.query('pickerMax') before animals.js pickerMaxCount (all you hold); the husbandry
 * feature had no pickerMax. Glitch: piggy_feeder.js verbs.deposit valid_items 125-131 says
 * "It's full!" before any picker, and the handler 188-216 puts back what does not fit. Same rule as
 * #884 (tool wear) and #675 (fuel): Max is what the thing can take.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { pickerMaxCount, pickerTakesCount } from '../public/js/animals.js?v=b0eb02ba';
import { depositFeeder, REMOTE_MACHINES } from '../public/js/animal-husbandry.js?v=e63d9992';
import { animalHusbandryFeature } from '../public/js/features/animal-husbandry-feature.js?v=4f4566f4';

// game.js pickMax: the feature's answer, else all you hold.
const pickMax = (target, cls, inv, engine) =>
  animalHusbandryFeature.pickerMax?.(target, 'deposit', cls, engine) ?? pickerMaxCount(target.classId, cls, inv);

describe('#903 Piggy Feeder: Max is the room it has', () => {
  it('Max on an empty feeder is its room (80), not the 436 in the pack', () => {
    const row = { classTsid: 'piggy_feeder', inside: 0, x: 100 };
    const inv = { grain: 436 };
    const target = { classId: 'piggy_feeder', husbandryPlaced: row };
    assert.equal(pickerTakesCount('piggy_feeder', 'deposit'), true);
    // The handler already takes only the room (piggy_feeder.js 188-216 put the rest back).
    const res = depositFeeder({ ...row }, { ...inv }, 'grain', 436, ['remoteherdkeeping_1']);
    assert.equal(res.count, REMOTE_MACHINES.piggy_feeder.capacity);
    assert.equal(pickMax(target, 'grain', inv, { inv }), 80, 'Max offered the whole pack');
  });

  it('Max on a half-full feeder (50/80) is 30', () => {
    const row = { classTsid: 'piggy_feeder', inside: 50, x: 100 };
    const inv = { grain: 436 };
    assert.equal(pickMax({ classId: 'piggy_feeder', husbandryPlaced: row }, 'grain', inv, { inv }), 30);
  });

  it('Max is what you hold when that is less than the room', () => {
    const row = { classTsid: 'piggy_feeder', inside: 10, x: 100 };
    assert.equal(pickMax({ classId: 'piggy_feeder', husbandryPlaced: row }, 'grain', { grain: 12 }, { inv: { grain: 12 } }), 12);
  });

  it('other targets and verbs keep their own Max', () => {
    assert.equal(animalHusbandryFeature.pickerMax({ classId: 'npc_piggy' }, 'feed', 'grain', { inv: { grain: 9 } }), null);
    assert.equal(animalHusbandryFeature.pickerMax({ classId: 'piggy_feeder' }, 'deposit', 'grain', { inv: { grain: 9 } }), null, 'no placed row: no answer');
  });

  it('a full feeder says "It\'s full!" before the picker (valid_items 125-131)', () => {
    const row = { classTsid: 'piggy_feeder', inside: 80, x: 100 };
    const target = { classId: 'piggy_feeder', husbandryPlaced: row };
    const engine = { inv: { grain: 5 } };
    assert.deepEqual(animalHusbandryFeature.pickerChoices(target, 'deposit', engine), [], 'no choices: the picker does not open');
    assert.equal(animalHusbandryFeature.pickerEmptyLine(target, 'deposit', engine), "It's full!");
    assert.equal(animalHusbandryFeature.pickerChoices({ ...target, husbandryPlaced: { ...row, inside: 3 } }, 'deposit', engine), null, 'room: the usual foods');
  });
});
