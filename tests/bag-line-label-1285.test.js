/**
 * #1285: a renamed Silver Toolbox was dropped on a street, and the line read "You dropped 1× <its name>.",
 * so the player never saw that the toolbox had gone down. A message about a bag leaving the pack or
 * coming back (Drop and a bag dragged onto the street, setting it down at home, picking it up) names a
 * renamed bag with its type: "You dropped Tools (Silver Toolbox).". A bag with no name of the player's
 * reads as before: "You dropped 1× Silver Toolbox.".
 * Run: node --test tests/bag-line-label-1285.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bagLineLabel } from '../public/js/pack-slots.js?v=38502498';

const root = join(import.meta.dirname, '..');

describe('#1285: a renamed bag in a drop or pick-up line', () => {
  it('names a renamed bag with its type', () => {
    assert.equal(bagLineLabel('bag_toolbox_chrome', { name: 'Tools' }, 'Silver Toolbox'), 'Tools (Silver Toolbox)');
    assert.equal(bagLineLabel('bag_generic_gray', { name: 'Rocks', sort: 'sort_mining' }, 'Gray Bag'), 'Rocks (Gray Bag)');
  });

  it('keeps the old line for a bag with no name of the player\'s', () => {
    assert.equal(bagLineLabel('bag_toolbox_chrome', {}, 'Silver Toolbox'), '1× Silver Toolbox');
    assert.equal(bagLineLabel('bag_toolbox_chrome', { name: '  ' }, 'Silver Toolbox'), '1× Silver Toolbox');
    // A sort's own name is the game's, not the player's: as before.
    assert.equal(bagLineLabel('bag_generic_blue', { sort: 'sort_crops', sortNamed: true }, 'Blue Bag'), '1× Crops, etc.');
    // Named its own type: said once.
    assert.equal(bagLineLabel('bag_toolbox_chrome', { name: 'silver toolbox' }, 'Silver Toolbox'), '1× silver toolbox');
    // A bag with no Rename keeps no name.
    assert.equal(bagLineLabel('bag_greeter_badge', { name: 'Mine' }, 'Greeter Badge'), '1× Greeter Badge');
  });

  it('game.js: Drop (and a bag dragged onto the street), setting down and picking up use it', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    const body = (name) => {
      const at = game.indexOf(`\nfunction ${name}(`);
      assert.ok(at > 0, name);
      return game.slice(at, game.indexOf('\n}\n', at));
    };
    assert.match(body('dropPackBag'), /const line = `You dropped \$\{bagLineLabel\(classTsid, res, classLabel\)\}\.\$\{privateDropNote\(\)\}`;/);
    assert.match(body('dropPackBagAt'), /pushActivity\(`You set down \$\{bagLineLabel\(classTsid, res, /);
    assert.match(body('pickupDroppedBag'), /const line = `You picked up \$\{bagLineLabel\(record\.classTsid, record, classLabel\)\}\.`;/);
    // The drag onto the street drops a bag through dropPackBag.
    assert.match(game, /dropDraggedAtFeet\(stack\) \{[\s\S]{0,300}?if \(stack\.bag\) \{\s*dropPackBag\(cls, stack\.bag\);/);
    for (const name of ['dropPackBag', 'pickupDroppedBag']) assert.doesNotMatch(body(name), /1× \$\{label\}/, name);
  });
});
