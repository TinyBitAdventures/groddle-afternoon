/**
 * Shucking (Austin: match Glitch). herb_base onExtractSeedsComplete rolls each of the 2 seeds per
 * herb at 1 - seed_failure (purple_flower.js 338-350), and Purple Flower, Silvertongue and Yellow
 * Crumb Flower all set seed_failure 0.34 (purple_flower.js 32, silvertongue.js 32,
 * yellow_crumb_flower.js 32); the other herbs keep herb_base's 0. Then bonus_chance (Super Seedy
 * Powers: 1) doubles what is left (352-354). The remake had 0 for Silvertongue and Purple Flower.
 * Fails on main 233abe6ff46 (a Silvertongue or Purple Flower never loses a seed).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInventory, countItem } from '../public/js/inventory.js?v=3be7988a';
import { HERB_SEEDS, runTransform } from '../public/js/item-transforms.js?v=e4440b91';

/** A fixed list of rolls: the success roll first, then one per seed, then the bonus roll. */
const rolls = (...list) => {
  let i = 0;
  return () => list[i++] ?? 0.5;
};
const pc = () => ({ energy: 1000, mood: 100 });

describe('shucking loses seeds as Glitch did', () => {
  it('seed_failure: 0.34 for Purple Flower, Silvertongue and Yellow Crumb Flower, 0 for the rest', () => {
    for (const herb of ['purple_flower', 'silvertongue', 'yellow_crumb_flower']) assert.equal(HERB_SEEDS[herb].failure, 0.34, herb);
    for (const herb of ['rubeweed', 'rookswort', 'hairball_flower', 'gandlevery']) assert.equal(HERB_SEEDS[herb].failure, 0, herb);
  });

  for (const herb of ['silvertongue', 'purple_flower']) {
    it(`a ${herb} whose two seed rolls both fail is destroyed for nothing`, () => {
      const inv = createInventory({ [herb]: 1 });
      // success 0.1 < 0.75; both seed rolls 0.2 < 0.34 fail.
      const res = runTransform(herb, 'shuck', 1, inv, pc(), ['herbalism_1'], rolls(0.1, 0.2, 0.2));
      assert.equal(res.got, 0);
      assert.equal(res.msg, 'But you failed, destroying it!');
      assert.equal(countItem(inv, herb), 0);
      assert.equal(countItem(inv, HERB_SEEDS[herb].seed), 0);
    });

    it(`${herb}: one seed of two, and Super Seedy Powers still doubles what is left`, () => {
      const inv = createInventory({ [herb]: 1 });
      const one = runTransform(herb, 'shuck', 1, inv, pc(), ['herbalism_1'], rolls(0.1, 0.2, 0.5));
      assert.equal(one.got, 1);
      const inv2 = createInventory({ [herb]: 1 });
      const p = { ...pc(), imaginationUpgrades: ['herbalism_shucking_1', 'herbalism_shucking_2'] };
      const two = runTransform(herb, 'shuck', 1, inv2, p, ['herbalism_1'], rolls(0.1, 0.2, 0.5, 0.99));
      assert.equal(two.got, 2, 'bonus_chance 1 x bonus_multiplier 2 on the one seed kept');
      const inv3 = createInventory({ [herb]: 1 });
      const four = runTransform(herb, 'shuck', 1, inv3, p, ['herbalism_1'], rolls(0.1, 0.5, 0.5, 0.99));
      assert.equal(four.got, 4, 'both seeds kept and doubled');
    });
  }

  it('Max Luck multiplies by bonus_multiplier whatever the bonus roll (purple_flower.js 352-354)', () => {
    // herbalism_1: success 100, bonus_multiplier 2, bonus_chance 0.2 (catalog_skill_packages.js 1258-1263).
    const inv = createInventory({ rookswort: 1 });
    const off = runTransform('rookswort', 'shuck', 1, inv, pc(), ['herbalism_1'], rolls(0.1, 0.99));
    assert.equal(off.got, 2, 'the bonus roll missed: two seeds');
    const inv2 = createInventory({ rookswort: 1 });
    const on = runTransform('rookswort', 'shuck', 1, inv2, pc(), ['herbalism_1'], rolls(0.1, 0.99), { maxLuck: true });
    assert.equal(on.got, 4, 'Max Luck: doubled anyway');
    const inv3 = createInventory({ silvertongue: 1 });
    const lost = runTransform('silvertongue', 'shuck', 1, inv3, pc(), ['herbalism_1'], rolls(0.1, 0.2, 0.2, 0.99), { maxLuck: true });
    assert.equal(lost.got, 0, 'nothing kept doubles to nothing: destroyed');
    // No skill: bonus_multiplier 1 (1252-1256), so Max Luck adds nothing.
    const inv4 = createInventory({ rookswort: 1 });
    assert.equal(runTransform('rookswort', 'shuck', 1, inv4, pc(), [], rolls(0.1), { maxLuck: true }).got, 2);
  });

  it('the pack verb passes the Max Luck buff (supply-feature.js)', () => {
    const feature = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'public/js/features/supply-feature.js'), 'utf8');
    assert.match(feature, /const maxLuck = \(engine\.activeBuffIds\?\.\(\) \|\| \[\]\)\.includes\('max_luck'\);\n\s*const res = runTransform\([^\n]*Math\.random, \{ maxLuck \}\);/);
  });
});
