/**
 * Austin 2026-12-01 (Groddle Calls): the Major Player badge counts hours played in Groddle Afternoon,
 * so its words say "Played for N hours", not Tiny Speck's "Played Glitch for N hours"; the rest of
 * Tiny Speck's wording stays. His rule on the word Glitch: keep it where the text is about Glitch
 * itself (the Great Reset badges, Glitchology), and where it names the creatures (Glitches); neutral
 * where it would describe playing our game (the time-played family: Major Player is its only badge).
 * tools/achievement-overrides.mjs ACHIEVEMENT_TEXT_OVERRIDES, so a content rebuild keeps it.
 *
 * Run: node --test tests/major-player-text.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { applyAchievementOverrides } from '../tools/achievement-overrides.mjs';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const catalog = JSON.parse(read('public/assets/content/achievements.json'));

describe('Major Player: "Played for N hours" (Austin 2026-12-01)', () => {
  it('the badge reads "Played for a sweetly life-affirming 11 hours", the rest as Tiny Speck wrote it', () => {
    assert.equal(catalog.major_player.desc, 'Played for a sweetly life-affirming 11 hours');
    assert.equal(catalog.major_player.statusText, "You're still here! It's our favorite thing about you. Honor your stick-to-it-iveness with the title Major Player.");
    assert.equal(catalog.major_player.conditions[0].group, 'time_played', 'it counts time played here');
  });

  it('a content rebuild from Tiny Speck\'s text keeps the change', () => {
    const fresh = { major_player: { ...catalog.major_player, desc: 'Played Glitch for a sweetly life-affirming 11 hours' } };
    assert.equal(applyAchievementOverrides(fresh).major_player.desc, 'Played for a sweetly life-affirming 11 hours');
  });

  it('no badge counting time played says "Played Glitch", nor its encyclopedia page', () => {
    const timed = Object.values(catalog).filter((a) => (a.conditions || []).some((c) => c.group === 'time_played'));
    assert.deepEqual(timed.map((a) => a.classTsid), ['major_player']);
    for (const a of Object.values(catalog)) assert.doesNotMatch(`${a.desc} ${a.statusText}`, /Played Glitch/, a.classTsid);
    assert.doesNotMatch(read('public/encyclopedia/achievements/major_player/index.html'), /Played Glitch/);
  });
});
