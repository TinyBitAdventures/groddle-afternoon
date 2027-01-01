/**
 * I1137: the Buy box says how many of the thing you already have (StoreBuyUI.as 214-223), from the pack and
 * its bags, and your currants are said once in the Modern window (its foot) instead of three times.
 * Run: node --test tests/vendor-have-i1137.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
const src = game.match(/function vendorHaveLine\(classTsid\) \{[\s\S]*?\n\}/)[0];
const line = (slotted, counted = 0) => new Function('features', 'engine', 'countItem', 'inv', `${src}; return vendorHaveLine('seed_carrot');`)(
  { query: (q, cls) => (q === 'packSlotted' && cls === 'seed_carrot' ? slotted : undefined) }, {}, () => counted, {});

describe('I1137: how many you already have', () => {
  it('counts what is in slots, and the plain count for a thing that takes none', () => {
    assert.equal(line(24, 99), 'You have 24 of these.');
    assert.equal(line(null, 1), 'You have 1 of these.');
    assert.equal(line(1234), 'You have 1,234 of these.');
  });
  it('says so when there are none', () => {
    assert.equal(line(0, 5), 'You have none of these.');
  });
  it('stands in every Buy box under the price, and never in the Sell box', () => {
    assert.match(game, /\}<\/p>\$\{isBuy \? `\n\s*<p class="vendor-have">\$\{vendorHaveLine\(vendorSelected\)\}<\/p>` : ''\}\$\{slotFit/);
  });
  it('Modern leaves your currants to the foot of the window; Classic keeps them in the box', () => {
    assert.match(game, /`Costs \$\{priceText\(unit\)\} each\.\$\{vendorPop \? '' : ` You have \$\{priceText\(pc\.currants\)\}\.`\}`/);
    assert.doesNotMatch(game, /to spend` : `\$\{have\} in your pack`/);
  });
});
