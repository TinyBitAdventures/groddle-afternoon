/**
 * Report #806: feeding a Piggy, apples never made a plop and the menu did not help. The rule matches
 * Glitch (three of one crop, counted across feeds: items/npc_piggy.js feed 685-693; fruit is no crop),
 * so this is about the places the remake guessed:
 * - Feed what? lists the pack's foods by name, as the client sorted a target-item verb's choices
 *   (InteractionMenuController.as 1119, sortArrayOfItems 729-731), not in a hand order.
 * - Feed's how many starts on the whole stack, as Pick up's does (getCountChoices 1757-1761: All first
 *   and focused; no GSJS verb sets default_to_one_for_target).
 * - The encyclopedia says what Glitch did: a Piggy plops after three of the same crop, fed one at a
 *   time or together, and three crops give 1 seed (npc_piggy.js 721-727, doPlop 1315-1339, plop.js
 *   226-229); the Piggy's page carries Tiny Speck's own line "Piggies produce Plop when fed Crops."
 * Run: node --test tests/piggy-feed-806.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const { listAnimalFeedOptions, feedAnimal, createAnimalState } = await import('../public/js/animals.js?v=681f094a');
const { takePlop, examinePlop } = await import('../public/js/animal-husbandry.js?v=72bbbbf0');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

describe('#806: feeding a Piggy, as Glitch', () => {
  it('Feed what? lists the foods by name, the familiar ones and the rest together', () => {
    const inv = { sammich: 1, carrot: 3, apple: 6, bun: 2, meat: 4, cherry: 1 };
    const names = listAnimalFeedOptions('npc_piggy', inv).map((f) => f.label);
    assert.deepEqual(names, [...names].sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1)));
    assert.deepEqual(listAnimalFeedOptions('npc_piggy', inv).map((f) => f.classTsid), ['apple', 'bun', 'carrot', 'cherry', 'meat', 'sammich']);
  });

  it('a Batterfly\'s and the Piggy Feeder\'s lists read by name too, not by class id', () => {
    for (const cls of ['npc_batterfly', 'piggy_feeder']) {
      const names = listAnimalFeedOptions(cls, { meat: 3, apple: 2, bun: 1 }).map((f) => f.label.toLowerCase());
      assert.deepEqual(names, [...names].sort(), cls);
    }
  });

  it('Feed\'s how many starts on the whole stack, as Pick up\'s does', () => {
    const game = read('public/game.js');
    const at = game.indexOf('function showFeedPickerQty(food)');
    const body = game.slice(at, game.indexOf('\n}\n', at));
    // #832: the start is the shared rule's (js/ui/count-chooser.js COUNT_STARTS feed: all).
    assert.match(body, /: countStart\('feed', max\);/);
    assert.match(body, /piggySnackFood\([^)]*\) \? countStart\('feedSnack', max\)/, 'but a snack food starts at one (Austin 2026-12-24)');
    assert.match(body, /input\.value = String\(start\);/);
    assert.match(body, /setFeedPickerQty\(start\);/);
    assert.doesNotMatch(body, /input\.value = '1'/);
  });

  it('control: three of one crop make one plop of 1 seed, fed together or one at a time', () => {
    for (const counts of [[3], [1, 1, 1], [2, 1]]) {
      const s = createAnimalState('npc_piggy');
      const inv = { carrot: 3 };
      const plops = counts.flatMap((n) => feedAnimal('npc_piggy', s, inv, 'carrot', n).plops);
      assert.equal(plops.length, 1, String(counts));
      const queue = plops.map((p) => ({ ...p }));
      const plop = takePlop(queue, () => 0.99);
      assert.equal(examinePlop(plop).seedCount, 1, String(counts));
    }
  });

  it('the plop page says three of the same crop and 1 seed, not "2 to 7 seeds"', () => {
    const page = read('public/encyclopedia/items/plop/index.html');
    assert.match(page, /A Piggy plops it after eating three of the same crop \(they can be fed one at a time or together\)\./);
    assert.match(page, /three crops give 1 seed/);
    assert.doesNotMatch(page, /2 to 7 seeds|three or more crops/);
  });

  it('the Piggy page carries Tiny Speck\'s own line about Plop', () => {
    const page = read('public/encyclopedia/animals/npc_piggy/index.html');
    assert.match(page, /<li>Piggies produce <a href="[^"]*\/items\/plop\/">Plop<\/a> when fed Crops\.<\/li>/);
  });
});
