/**
 * I1300 (Austin 2026-12-31): a bag with a red dot says why, in its hover tip and at the bottom of its open
 * tray, with Repair all beside it. Run: node --test tests/bag-broken-line-i1300.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { brokenBagWords } from '../public/js/tool-repairs.js?v=7f4c3fa7';
import { packSlotTip } from '../public/js/ui/pack-row.js?v=7ce7477c';

const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
const row = readFileSync(new URL('../public/js/ui/pack-row.js', import.meta.url), 'utf8');

describe('I1300: why a bag has a red dot', () => {
  it('says how many are broken and which', () => {
    assert.equal(brokenBagWords([]), null);
    assert.equal(brokenBagWords(null), null);
    assert.deepEqual(brokenBagWords(['Pick']), { note: 'A tool in here is broken', line: 'A tool in here is broken: Pick' });
    assert.equal(brokenBagWords(['Pick', 'Hoe']).line, '2 tools in here are broken: Pick and Hoe');
    assert.equal(brokenBagWords(['Pick', 'Pick']).line, '2 tools in here are broken: Pick');
    assert.equal(brokenBagWords(['Pick', 'Hoe', 'Scraper', 'Pick', 'Shovel']).line, '5 tools in here are broken: Pick, Hoe and 2 more');
  });

  it('the bag\'s tip says so only while something is broken', () => {
    const bag = { label: 'Bag', used: 4, capacity: 10, open: false };
    assert.equal(packSlotTip({ bag: { ...bag, warn: 'A tool in here is broken' } }).warn, 'A tool in here is broken');
    assert.equal('warn' in packSlotTip({ bag: { ...bag, warn: '' } }), false);
  });

  it('the dot, the tip and the line count the same tools, and Repair all opens the Repair window', () => {
    assert.equal(game.split('brokenToolsInBag(layout, ').length - 1, 4, 'one reader for all three');
    assert.match(row, /mend\.dataset\.repairOpen = '';/);
    assert.match(row, /words\.textContent = bag\.broken;/);
    assert.match(game, /closest\?\.\('\[data-repair-open\]'\)\) openRepairWindow\(\{ keep: true \}\)/);
  });
});
