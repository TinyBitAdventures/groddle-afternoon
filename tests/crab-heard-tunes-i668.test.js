/**
 * #2219 (Austin 2026-12-31, reverting I668): the crab's "Pick a tune" list gives no "Heard" hint,
 * so every Musicblock in the pick list looks identical as in original Glitch.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../public/js/features/crabs-feature.js', import.meta.url), 'utf8');
const pick = src.slice(src.indexOf('function openPick('), src.indexOf('function answer('));

describe('#2219 the tune list gives no Heard hint (reverts I668)', () => {
  it('openPick does not read crab memory or attach a Heard label to tunes', () => {
    assert.doesNotMatch(pick, /blocksPlayed/);
    assert.doesNotMatch(pick, /\bnote\s*:/);
    assert.doesNotMatch(src, /CRAB_HEARD_LABEL/);
    assert.doesNotMatch(pick, /Heard/);
  });
  it('the list keeps its pack order, so all tunes look identical', () => {
    assert.match(pick, /const blocks = musicblocksInPack\(engine\.inv\);/);
    assert.doesNotMatch(pick, /sort\(/);
  });
});
