// #1552: a donation while an emblem waits (favor at target, pack full) earns no favor; the emblem
// then takes the whole target, so the meter reads 0. GSJS does the same (favor_points apiInc capped
// at stats_get_max_favor, inc_stats.js 975-976; give_emblem 101 removes the max), but Glitch's
// client warned first: ShrineDonateDialog.as 330-353 ("This will spend N favor more than needed")
// and 366-415 (confirm "This will use N more favor points than what is needed for this emblem ...
// (You won't get those points back!)" when the overflow passes HIGH_OVERFLOW 30). The remake had
// neither; js/shrines.js donationOverflow now gives both (game.js renderShrinePanel, performShrineDonation).
// Run: node --test tests/shrine-favor-overflow-1552.test.js
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import * as S from '../public/js/shrines.js?v=865d7350';

const pc = { xp: 500000, imagination: 0, mood: 100, maxMood: 1000 };

/** Zille with 5 emblems (target 1,500): `favor` toward the next, `daily` given today. */
function zille(favor, daily = 0) {
  const state = S.createShrineState({ favor: { zille: favor }, emblems: { zille: 5 }, dailyFavor: { zille: daily } });
  return { state, inv: { sparkly: 1000 } };
}
const quote = (state, inv, n) => S.quoteShrineDonation(state, 'zille', inv, 'sparkly', n, { xp: pc.xp });

describe('#1552 donation into a waiting emblem', () => {
  it('as built (and in GSJS): 1,000 Sparkly give 0 favor, use 800 of the day, and the emblem leaves 0 / 1,600', () => {
    const { state, inv } = zille(1500);
    const r = S.donateToShrine(state, 'zille', inv, { ...pc }, 'sparkly', 1000, { rng: () => 0.5, ticketRoll: 1 });
    assert.equal(r.ok, true);
    assert.equal(r.rawFavor, 800);
    assert.equal(r.favor, 0);
    assert.equal(state.dailyFavor.zille, 800);
    const c = S.claimShrineEmblem(state, 'zille', inv, { ...pc }, { fits: true });
    assert.equal(c.ok, true);
    assert.equal(state.favor.zille, 0);
    assert.equal(S.emblemCostFor(state, 'zille'), 1600);
  });

  it('warns first, in Glitch\'s words: the note and the confirm (overflow 800 > 30)', () => {
    const { state, inv } = zille(1500);
    const over = S.donationOverflow(state, quote(state, inv, 1000));
    assert.equal(over.overflow, 800);
    assert.equal(over.high, true);
    assert.equal(over.note, 'This will spend 800 favor more than needed.');
    assert.equal(over.confirm, 'This will use 800 more favor points than what is needed for this emblem. Are you sure you want to make this donation? (You won\'t get those points back!)');
    assert.equal(S.DONATION_OVERFLOW_TITLE, 'Are you sure?');
    assert.equal(S.DONATION_OVERFLOW_YES, 'Yes, please donate!');
    assert.equal(S.DONATION_OVERFLOW_NO, 'Nevermind');
  });

  it('a gift past the target: the part past it', () => {
    const { state, inv } = zille(1400);
    const over = S.donationOverflow(state, quote(state, inv, 200));
    assert.equal(over.overflow, 60);
    assert.equal(over.note, 'This will spend 60 favor more than needed.');
    assert.match(over.confirm, /^This will use 60 more favor points than what is needed for this emblem\./);
  });

  it('30 favor or less over: the note only, no question (HIGH_OVERFLOW)', () => {
    const { state, inv } = zille(1480);
    const over = S.donationOverflow(state, quote(state, inv, 30));
    assert.equal(over.overflow, 4);
    assert.equal(over.high, false);
    assert.equal(over.note, 'This will spend 4 favor more than needed.');
    assert.equal(over.confirm, null);
    // Exactly to the target: nothing lost.
    assert.equal(S.donationOverflow(state, quote(state, inv, 25)), null);
  });

  it('a gift that fits: nothing', () => {
    const { state, inv } = zille(0);
    assert.equal(S.donationOverflow(state, quote(state, inv, 10)), null);
  });

  it('past today\'s limit for the Giant: Glitch\'s daily line', () => {
    const { state, inv } = zille(0, 1450);
    const small = S.donationOverflow(state, quote(state, inv, 100));
    assert.equal(small.overDaily, 30);
    assert.equal(small.note, 'This is 30 favor over your daily limit.');
    assert.equal(small.confirm, null);
    const big = S.donationOverflow(state, quote(state, inv, 200));
    assert.equal(big.overDaily, 110);
    assert.equal(big.confirm, 'This is 110 favor points over your daily limit. Are you sure you want to make this donation? (You won\'t get those points back!)');
  });

  it('player words carry no em or en dashes', () => {
    const { state, inv } = zille(1500, 1450);
    const over = S.donationOverflow(state, quote(state, inv, 1000));
    for (const text of [over.note, over.confirm, S.DONATION_OVERFLOW_TITLE, S.DONATION_OVERFLOW_YES, S.DONATION_OVERFLOW_NO]) {
      assert.doesNotMatch(text, /[–—]/);
    }
  });

  it('game.js: the window shows the note and Donate asks first', () => {
    const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    assert.match(game, /<p class="shrine-cap-note" data-shrine-over hidden><\/p>/);
    assert.match(game, /const over = quote\.ok \? donationOverflow\(shrineState, quote\) : null;\s*if \(!over\?\.confirm\) \{\s*limits\(\);/);
    assert.match(game, /primaryLabel: DONATION_OVERFLOW_YES,\s*cancelLabel: DONATION_OVERFLOW_NO,/);
  });
});
