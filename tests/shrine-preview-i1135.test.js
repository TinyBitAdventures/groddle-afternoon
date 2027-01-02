/**
 * I1135: the shrine's favor bar shows where the chosen gift would land (js/shrine-preview.js;
 * FavorProgressBar.as setDonationChange 100-131): green, gold when it fills the emblem, and never past
 * the day's limit.
 * Run: node --test tests/shrine-preview-i1135.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { favorPreview } from '../public/js/shrine-preview.js?v=47b071a8';
import { createShrineState, emblemCostFor, quoteShrineDonation } from '../public/js/shrines.js?v=79ee825c';

const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');

describe('I1135: the preview', () => {
  it('430 and a gift worth 131 reaches 561 of 1,000', () => {
    assert.deepEqual(favorPreview({ favor: 430, cost: 1000, gain: 131 }), { fill: 43, next: 56.1, show: true, full: false });
  });
  it('is gold only when the gift fills the bar, and never longer than it', () => {
    assert.deepEqual(favorPreview({ favor: 940, cost: 1000, gain: 60 }), { fill: 94, next: 100, show: true, full: true });
    assert.equal(favorPreview({ favor: 940, cost: 1000, gain: 59 }).full, false);
    assert.equal(favorPreview({ favor: 940, cost: 1000, gain: 500 }).next, 100);
  });
  it('shows nothing for a gift worth no favor, a full bar, or no numbers', () => {
    for (const n of [{ favor: 430, cost: 1000, gain: 0 }, { favor: 1000, cost: 1000, gain: 9 }, {}, { favor: 1, cost: 0, gain: 5 }]) {
      const p = favorPreview(n);
      assert.equal(p.show, false);
      assert.equal(p.full, false);
      assert.equal(p.next, p.fill);
    }
  });
  it("the quote it is drawn from stops at the day's limit and at the emblem", () => {
    const state = createShrineState();
    state.favor.alph = 430;
    const cost = emblemCostFor(state, 'alph');
    state.dailyFavor.alph = cost - 50;
    const q = quoteShrineDonation(state, 'alph', { sammich: 60 }, 'sammich', 45);
    assert.ok(q.ok && q.rawFavor > 50);
    assert.equal(q.favor, 50);
    assert.equal(favorPreview({ favor: 430, cost, gain: q.favor }).next, 48);
  });
});

describe('I1135: the window', () => {
  it('draws it with each redraw and while a count is typed, never while an emblem is waiting for room', () => {
    assert.equal(game.match(/drawFavorPreview\(favorFill, \{ favor, cost, gain: held \? 0 : quote\.favor \}\)/g)?.length, 1);
    assert.equal(game.match(/drawFavorPreview\(favorFill, \{ favor, cost, gain: held \? 0 : q\.favor \}\)/g)?.length, 1);
  });
  it('a second Donate while the bar fills in gives nothing', () => {
    const at = game.indexOf('function performShrineDonation()');
    assert.match(game.slice(at, at + 400), /\|\| shrineFillTimer\) return;/);
    const shut = game.slice(game.indexOf('function closeShrinePanel()'), game.indexOf('function closeShrinePanel()') + 400);
    assert.match(shut, /clearTimeout\(shrineFillTimer\);\n\s*shrineFillTimer = 0;/);
  });
});
