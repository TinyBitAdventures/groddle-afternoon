/**
 * The pack menu's one order (#1263, js/pack-verb-order.js): rows sort by their source verb's GSJS
 * sort_on, then label, as the 2012 client sorted an itemstack's menu (InteractionMenuController.as
 * 1716). The sweep builds every item's pack rows (tests/pack-rows-harness.js) and fails when a row
 * has no source verb and is not one of the remake's own verbs listed below (give it `sortVerb` with
 * the GSJS name, or a `sortOn`, or add it here with why), or when the order is not sort_on order.
 * I1617 (Austin 2027-01-01, in place of his December order with Drop at the foot): the thing's own verbs,
 * then Give and Drop, then Put in and Keep this, then looking things up, and Sell last.
 * Run: node --test tests/pack-verb-order.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=3a86ad8f';
import { FEATURES } from '../public/js/features/index.js?v=59fceb26';
import { createFeatureHost } from '../public/js/feature-host.js?v=658580e9';
import { SORT_GROUPS, packRowSortOn, sortPackRows, verbSortName, verbSortOn } from '../public/js/pack-verb-order.js?v=b11e6731';
import { TOOL_CONDITION_CATALOG } from '../public/js/tools.js?v=b7d8e78e';
import { verbRowKeys } from '../public/js/ui/verb-menu.js?v=97431108';
import { VERB_SORT_BY_NAME } from '../public/js/verb-sort-data.js?v=c2adc1a3';
import { packEngine, packRows, packRowsUnsorted } from './pack-rows-harness.js';

const ROOT = join(import.meta.dirname, '..');
const GSJS = join(ROOT, '..', 'glitch-GameServerJS');

/** Pack verbs with no GSJS item verb of that name: they follow the sorted rows, in their order. */
const REMAKE_VERBS = new Set([
  'Donate to Archaeological Museum', // artifacts: the museum's donation, not an item verb in GSJS
  'Place in house', // homes: furniture from the pack into the home
  'Place here', // animal-husbandry: a Milker, Feeder or Meat Collector set down
  'Copy', // street-furniture: copy a note
  'Bind into a book', // hall-books
]);
const remakeVerb = (label) => REMAKE_VERBS.has(label);

describe('the pack menu sorts by the source verb (#1263)', () => {
  it('the table is the build\'s (tools/build-verb-sort.mjs --check)', { skip: !existsSync(join(GSJS, 'items')) && 'needs glitch-GameServerJS beside the repo' }, () => {
    execFileSync(process.execPath, [join(ROOT, 'tools/build-verb-sort.mjs'), GSJS, '--check'], { stdio: 'pipe' });
    assert.equal(VERB_SORT_BY_NAME.shuck, 54);
    assert.equal(VERB_SORT_BY_NAME.munch, 55);
  });

  it('reads a label as its GSJS name', () => {
    assert.equal(verbSortName('Munch one'), 'munch');
    assert.equal(verbSortName('Quaff (5/5)'), 'quaff');
    assert.equal(verbSortName('Tithe 1,441₡'), 'tithe');
    assert.equal(verbSortName('Eat more'), 'eat');
    assert.equal(verbSortOn('npc_cubimal_bunny', 'Panache (battle)') ?? verbSortOn('x', 'Panache (battle)'), VERB_SORT_BY_NAME['panache (battle)']);
    // A class's own number wins over the common one: Butterfly Milk's Drink is 55, most drinks 53.
    assert.equal(verbSortOn('milk_butterfly', 'Drink'), 55);
    assert.equal(packRowSortOn('x', { label: 'Anything', sortOn: 7 }), 7);
    assert.equal(verbSortOn('x', 'Find Sellers'), null);
  });

  it('first rows lead, then sort_on and label, a sortAfter row stays behind its row, unsourced rows follow, then the parts under them, the tail closes', () => {
    const rows = [
      { label: 'Munch one', sortVerb: 'Munch' },
      { label: 'Munch more', sortAfter: true },
      { label: 'Keep this', sortGroup: 'keep' },
      { label: 'Find Sellers', sortGroup: 'look' },
      { label: 'Sell', sortTail: true },
      { label: 'Shuck', disabled: true },
      { label: 'Place in house' },
      { label: 'Place', first: true },
      { label: 'Put in…', sortGroup: 'put' },
      { label: 'Give to…', sortGroup: 'letgo' },
      { label: 'Drop', sortGroup: 'letgo' },
      { label: 'Show recipes', sortGroup: 'look' },
    ];
    assert.deepEqual(sortPackRows('hairball_flower', rows).map((r) => r.label), ['Place', 'Shuck', 'Munch one', 'Munch more', 'Place in house', 'Give to…', 'Drop', 'Put in…', 'Keep this', 'Find Sellers', 'Show recipes', 'Sell']);
    // Same number: by label, as the client's CASEINSENSITIVE label key.
    assert.deepEqual(sortPackRows('x', [{ label: 'b', sortOn: 53 }, { label: 'A', sortOn: 53 }]).map((r) => r.label), ['A', 'b']);
  });

  it('#2109, #2110: a tool\'s Make leads its menu, right under Repair when it is worn', () => {
    const rows = [
      { label: 'Repair', first: true },
      { label: 'Repair all tools', sortAfter: true },
      { label: 'Give to…', sortGroup: 'letgo' },
      { label: 'Find Sellers', sortGroup: 'look' },
      { label: 'Make with Cocktail Shaker', first: true },
      { label: 'Drop', sortGroup: 'letgo' },
    ];
    assert.deepEqual(sortPackRows('cocktail_shaker', rows).map((r) => r.label), ['Repair', 'Repair all tools', 'Make with Cocktail Shaker', 'Give to…', 'Drop', 'Find Sellers']);
    assert.deepEqual(sortPackRows('spice_mill', rows.slice(2)).map((r) => r.label)[0], 'Make with Cocktail Shaker');
    const game = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
    assert.match(game, /label: makeLabel, \.\.\.\(slot\.isTool \? \{ first: true \} : \{ sortGroup: 'look' \}\)/, 'an ingredient keeps Show recipes at the foot');
  });

  it('I1617: Crack leads a Petrified Rock with one pick or two; game.js gives Drop, Show recipes and Sell their places', () => {
    const host = createFeatureHost(FEATURES, { onError: () => {} });
    for (const inv of [{ petrified_rock_medium: 2, pick: 1 }, { petrified_rock_medium: 2, pick: 1, fancy_pick: 1 }]) {
      const cracks = host.packVerbs('petrified_rock_medium', { ...packEngine('petrified_rock_medium'), inv, toolState: {} }, {}).filter((v) => v.id.startsWith('crack'));
      assert.equal(cracks.length, Object.keys(inv).length - 1);
      const rows = sortPackRows('petrified_rock_medium', [{ label: 'Keep this', sortGroup: 'keep' }, { label: 'Put in…', sortGroup: 'put' }, ...cracks, { label: 'Drop', sortGroup: 'letgo' }]);
      assert.deepEqual(rows.map((r) => r.label), [...(cracks.length > 1 ? ['Crack with Fancy Pick', 'Crack with Pick'] : ['Crack']), 'Drop', 'Put in…', 'Keep this']);
    }
    const game = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
    assert.ok(/verb\.sortGroup \? \{ sortGroup: verb\.sortGroup \}/.test(game), 'a feature verb keeps its part');
    assert.ok(/attrs: 'data-pack-sell'[^\n]*sortTail: true/.test(game), 'Sell closes the card');
    assert.ok(/attrs: 'data-pack-float-drop',\s*label: NUDGERY_FLOAT_TEXT\.verb,\s*sortGroup: 'letgo'/.test(game));
  });

  describe('every item (sweep)', () => {
    let host;
    const unsourced = new Map();
    const unordered = [];
    let items = 0;
    let rowsSeen = 0;
    before(async () => {
      await loadContentCatalogsFromDir(join(ROOT, 'public/assets/content'));
      host = createFeatureHost(FEATURES, { onError: () => {} });
      const classes = Object.keys(JSON.parse(readFileSync(join(ROOT, 'public/assets/content/item-info.json'), 'utf8')).items);
      for (const cls of classes) {
        const rows = packRowsUnsorted(host, cls);
        if (rows.length > 1) items += 1;
        for (const row of rows) {
          if (row.sortTail || row.first || row.sortAfter) continue;
          rowsSeen += 1;
          if (row.sortGroup) continue;
          if (packRowSortOn(cls, row) == null && !remakeVerb(row.label)) {
            const key = `${row.source}: ${row.label}`;
            unsourced.set(key, [...(unsourced.get(key) || []), cls]);
          }
        }
        const sorted = sortPackRows(cls, rows);
        const nums = sorted.filter((r) => !r.sortGroup && !r.sortTail && !r.first && !r.sortAfter).map((r) => packRowSortOn(cls, r) ?? Infinity);
        if (nums.some((n, i) => i && n < nums[i - 1])) unordered.push(`${cls}: ${sorted.map((r) => r.label).join(', ')}`);
        // I1617: every own verb above Drop, then the parts in order.
        const parts = sorted.map((r) => (r.sortTail ? SORT_GROUPS.length : SORT_GROUPS.indexOf(r.sortGroup)));
        if (parts.some((p, i) => i && p < parts[i - 1])) unordered.push(`${cls}: ${sorted.map((r) => r.label).join(', ')}`);
      }
    });

    it('sweeps the items', () => {
      assert.ok(items > 600, `${items} items with pack verbs`);
      assert.ok(rowsSeen > 1000, `${rowsSeen} rows`);
    });

    it('every pack row has a source verb or is a remake verb listed here', () => {
      const lines = [...unsourced].map(([k, v]) => `${k} (${v.length}: ${v.slice(0, 3).join(', ')})`);
      assert.deepEqual(lines, [], `rows with no GSJS verb (give them sortVerb or sortOn):\n${lines.join('\n')}`);
    });

    it('every item\'s rows come out in sort_on order, then Drop, Put in, Keep this and the looking-up rows', () => {
      assert.deepEqual(unordered, []);
    });

    it('every worn repairable tool pins Repair to rows[0] (key 1)', () => {
      const repairable = Object.entries(TOOL_CONDITION_CATALOG)
        .filter(([, def]) => !def.contents && !def.charges && def.repairable !== false)
        .map(([cls]) => cls);
      assert.ok(repairable.length >= 20, `${repairable.length} repairable tools`);
      const wrong = [];
      for (const cls of repairable) {
        const rows = packRows(host, cls, { worn: true });
        const keys = verbRowKeys(rows);
        if (rows[0]?.label !== 'Repair' || keys[0] !== '1') {
          wrong.push(`${cls}: ${rows.map((r, i) => `${keys[i]} ${r.label}`).join(', ')}`);
        }
      }
      assert.deepEqual(wrong, []);
    });
  });
});
