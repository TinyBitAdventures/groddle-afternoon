/**
 * I1316 (Austin 2026-12-31): the quoin count in the top bar opens today's quoins: what is left, a row a kind
 * with its number and what it came to, the multiplier, the total and Quoin Focus.
 * Run: node --test tests/quoin-panel-i1316.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { collectQuoin, createQuoinState, normalizeQuoinState, resetQuoinDay } from '../public/js/quoins.js?v=73c94511';
import { PANEL_KINDS, QUOIN_PANEL_TEXT, amountWords, quoinPanelView } from '../public/js/ui/quoin-panel.js?v=94f6b087';

const pc = (over = {}) => ({ energy: 50, mood: 50, energyMax: 100, currants: 0, level: 5, ...over });

describe('what the day came to', () => {
  it('adds up what each kind really gave, a full meter as nothing', () => {
    const s = createQuoinState();
    const p = pc({ energy: 95 });
    collectQuoin(s, 'currants', p, { amount: 7 });
    collectQuoin(s, 'currants', p, { amount: 7 });
    collectQuoin(s, 'energy', p, { amount: 12 });
    assert.deepEqual(s.dailyByType, { currants: 2, energy: 1 });
    assert.deepEqual(s.dailyAmounts, { currants: 14, energy: 5 });
    collectQuoin(s, 'mood', pc({ mood: 100 }), { amount: 10 });
    assert.equal(s.dailyAmounts.mood, 0);
    assert.equal(normalizeQuoinState(JSON.parse(JSON.stringify(s))).dailyAmounts.mood, 0, 'kept in the save');
  });

  it('a mystery quoin adds to the kind it paid; a Qurazy and an uncounted quoin add nothing', () => {
    const s = createQuoinState();
    collectQuoin(s, 'qurazy', pc());
    collectQuoin(s, 'currants', pc(), { amount: 7, uncounted: true });
    assert.deepEqual(s.dailyAmounts, {});
    const r = collectQuoin(s, 'mystery', pc(), { amount: 7, rng: () => 0.1 });
    assert.deepEqual(Object.keys(s.dailyAmounts), [r.resolvedTypeId]);
    assert.ok(PANEL_KINDS.includes(r.resolvedTypeId));
  });

  it('starts over with the new day, and a save from before it opens', () => {
    const s = createQuoinState({ collectedToday: 3, dailyByType: { xp: 3 }, dailyAmounts: { xp: 90, nope: 4, mood: -2, energy: 'x' } });
    assert.deepEqual(s.dailyAmounts, { mood: 0, xp: 90 });
    resetQuoinDay(s);
    assert.deepEqual(s.dailyAmounts, {});
    assert.deepEqual(createQuoinState({ dailyByType: { xp: 3 } }).dailyAmounts, {});
  });
});

describe('the panel', () => {
  it('says it all', () => {
    const v = quoinPanelView(createQuoinState({ collectedToday: 41, dailyLimit: 100, totalCollected: 21486, multiplier: 73, dailyByType: { time: 1, xp: 14 }, dailyAmounts: { xp: 5110, time: 1080 } }));
    assert.deepEqual([v.got, v.left, v.share, v.multiplier, v.total, v.note], ['41 of 100 collected', '59 left', 0.41, '×73', '21,486 collected in all', '']);
    assert.deepEqual(v.rows.map((r) => [r.name, r.count, r.came]), [['iMG', '14', '+5,110 iMG'], ['Time', '1', '18 min of study']]);
  });

  it('is honest about a fresh day, the limit and what was never written down', () => {
    assert.equal(quoinPanelView(createQuoinState()).note, QUOIN_PANEL_TEXT.none);
    assert.equal(quoinPanelView(createQuoinState({ collectedToday: 100, dailyByType: { xp: 100 } })).note, QUOIN_PANEL_TEXT.limit);
    assert.equal(amountWords('xp', undefined), '');
    assert.equal(amountWords('energy', 0), '+0 energy');
    assert.equal(amountWords('time', 45), '45 sec of study');
  });

  it('keeps dashes out, and the game wires it with Quoin Focus only for its card', () => {
    for (const line of Object.values(QUOIN_PANEL_TEXT)) assert.doesNotMatch(line, /[–—]/);
    const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    assert.match(game, /quoins: \{ state: \(\) => quoinState, hasFocus: \(\) => \(pc\.imaginationUpgrades \|\| \[\]\)\.includes\('quoin_focus'\)/);
  });
});
