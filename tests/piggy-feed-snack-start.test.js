/**
 * Austin 2026-12-24: a Piggy's Feed starts at one for a food too plain to fill it (base cost under 5,
 * npc_piggy.js 671-674), and at all it can use for the rest (I271, #806, #832).
 * Run: node --test tests/piggy-feed-snack-start.test.js
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { pickerMaxCount, piggySnackFood } from '../public/js/animals.js?v=1ac8f4c4';
import { countStart } from '../public/js/ui/count-chooser.js?v=64423b0e';

const start = (cls, food, have) => countStart(piggySnackFood(cls, food) ? 'feedSnack' : 'feed', pickerMaxCount(cls, food, { [food]: have }));
it('snack foods open on one', () => {
  for (const f of ['cherry', 'grain', 'spinach', 'rice', 'onion', 'cucumber', 'plum']) assert.equal(start('npc_piggy', f, 40), 1, f);
});
it('filling crops open on all of them, any other filling food on the one it can use', () => {
  assert.equal(start('npc_piggy', 'corn', 40), 40);
  assert.equal(start('npc_piggy', 'carrot', 12), 12);
  assert.equal(start('npc_piggy', 'meat', 9), 1);
});
it('other animals keep their start', () => assert.equal(piggySnackFood('npc_batterfly', 'cherry'), false));
