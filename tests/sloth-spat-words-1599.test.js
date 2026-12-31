/**
 * #1599: the Bathed in Sloth-Slobber counter said "Times Spat At by a Sloth" and left players guessing
 * what counts. Glitch counts a hiding Sloth spitting on a player who walks under it (npc_sloth.js
 * 590-599, onPlayerCollision while is_hiding), so the row says so, in plain words with no dashes.
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { ACHIEVEMENT_CONDITION_WORDS } from '../public/js/achievement-words.js?v=2b23bf01';

it('the sloth spit counter says it counts walking under a hiding Sloth', () => {
  const words = ACHIEVEMENT_CONDITION_WORDS['sloth:got_bonus_snails'];
  assert.equal(words, 'Spat on Walking Under a Hiding Sloth');
  assert.match(words, /Hiding Sloth/);
  assert.match(words, /Walking Under/);
  assert.doesNotMatch(words, /[-–—]/);
});
