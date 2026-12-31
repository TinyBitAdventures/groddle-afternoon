/**
 * Regression tests for Batch 2 fixes:
 * - #1961 + Chat #4: MP follow cancels on touch/walk/jump/sit, stands sitting player on follow_started
 * - Chat #15: same-street doors stand seated players up before teleporting
 * - #1963: summon allowed when target is at home (inHome)
 * - #1964: Mazza'la Gala closet key respawns on shelf; No-No crash resurrects into live Party Space
 * - Chat #2: play_musicblocks countOnce skips failed quest / non-series / already-done blocks
 * - Chat #21: Clearer Mind + Double Max Relax triggers 2x on whole-second max roll (37000 vs 37500 ms)
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PARTY_KEY_SPAWNER_INTERVAL_MS,
  partyStackGroups,
  stackAvailable,
} from '../public/js/party-spaces.js?v=d3bbc51d';
import {
  bestFocusGain,
  finishMeditation,
  startMeditation,
} from '../public/js/meditation.js?v=161f415a';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

describe('Batch 2: Clearer Mind + Double Max Relax (Chat #21)', () => {
  it('triggers Double Max Relax on whole-second max roll even when Clearer Mind makes durationMaxMs fractional (37500 ms)', () => {
    const learned = ['meditativearts_1', 'meditativearts_2', 'meditativearts_3', 'focused_meditation_1'];
    const upgrades = ['meditative_arts_focus_1', 'meditative_arts_focus_2', 'meditative_arts_max_relax'];
    const baseState = { dayKey: '2026-12-27', totalEnergyToday: 0, orbUsesToday: 0 };
    // rng returning 0.999999 rolls the maximum integer second (37s = 37000 ms) against durationMaxMs = 37500 ms.
    const started = startMeditation(baseState, 'focus_energy', {
      learned,
      upgrades,
      energy: 100,
      energyMax: 500,
      mood: 100,
      moodMax: 500,
      now: 1_000_000,
      rng: () => 0.999999,
    });
    assert.equal(started.ok, true);
    assert.equal(started.session.durationMaxMs, 37500);
    assert.equal(started.session.durationMs, 37000);

    const noDouble = finishMeditation(baseState, started.session, {
      now: 1_000_000 + 37000,
      learned,
      upgrades: ['meditative_arts_focus_1', 'meditative_arts_focus_2'],
      tank: 500,
      dayKey: '2026-12-27',
      rng: () => 0.5,
    });
    const withDouble = finishMeditation(baseState, started.session, {
      now: 1_000_000 + 37000,
      learned,
      upgrades,
      tank: 500,
      dayKey: '2026-12-27',
      rng: () => 0.5,
    });
    assert.equal(withDouble.maxRelax, true, '37000 ms matches 37500 ms whole-second floor');
    assert.ok(withDouble.energy >= noDouble.energy * 1.9, `expected 2x energy: ${withDouble.energy} vs ${noDouble.energy}`);
    // A shorter roll (36s) must NOT trigger maxRelax.
    const shorter = finishMeditation(baseState, { ...started.session, durationMs: 36000 }, {
      now: 1_000_000 + 36000,
      learned,
      upgrades,
      tank: 500,
      dayKey: '2026-12-27',
      rng: () => 0.5,
    });
    assert.equal(shorter.maxRelax, false);

    // bestFocusGain reflects Double Max Relax with Clearer Mind too.
    const bestNoDouble = bestFocusGain({ learned, upgrades: ['meditative_arts_focus_1', 'meditative_arts_focus_2'], tank: 500 });
    const bestWithDouble = bestFocusGain({ learned, upgrades, tank: 500 });
    assert.ok(bestWithDouble >= bestNoDouble * 1.9, `bestFocusGain should reflect 2x: ${bestWithDouble} vs ${bestNoDouble}`);
  });
});

describe('Batch 2: #1964 Mazza\'la Gala key respawn & Party Space resurrection', () => {
  it('door_key_11 respawns after PARTY_KEY_SPAWNER_INTERVAL_MS and spawns on the closet shelf', () => {
    const groups = partyStackGroups('mazzala');
    const key = groups.find((g) => g.classTsid === 'door_key_11');
    assert.ok(key);
    assert.equal(key.respawns, true);
    assert.equal(key.intervalMs, PARTY_KEY_SPAWNER_INTERVAL_MS);
    const now = 500_000;
    assert.equal(stackAvailable(key, [now - 10_000], now), 0);
    assert.equal(stackAvailable(key, [now - PARTY_KEY_SPAWNER_INTERVAL_MS - 1], now), 1);

    const feat = read('public/js/features/party-spaces-feature.js');
    assert.match(feat, /p\.template === 'mazzala' && group\.classTsid === 'door_key_11' \? \{ x: 4186, y: 362 \}/);
    assert.match(feat, /partyResurrectContext\(engine\)/);
    assert.match(feat, /reenterLiveParty\(engine\)/);
    const hellFeat = read('public/js/features/hell-feature.js');
    assert.match(hellFeat, /engine\.query\?\.\('reenterLiveParty', engine\) === true/);
  });
});

describe('Batch 2: #1961 Follow, #1963 Summon from home, Chat #15 same-street doors, Chat #2 musicblocks', () => {
  it('wires follow cancellation on non-keydown input, stand-up on follow & same-street doors, summon from home, and musicblock countOnce guards', () => {
    const follow = read('public/js/features/follow-mp-feature.js');
    assert.match(follow, /engine\.standPlayer\?\.\('walk'\)/);
    assert.match(follow, /stopMpFollow\(engine\)/);

    const game = read('public/game.js');
    assert.match(game, /if \(left \|\| right \|\| up \|\| down \|\| jumpRequested \|\| avatarWalk\?\.user\) \{\s*features\.query\('stopMpFollow', engine\);/);
    assert.match(game, /else if \(left \|\| right \|\| up \|\| down \|\| avatarWalk \|\| features\.query\('followActive', engine\) === true\) standFromSeat\('walk'\);/);

    const doors = read('public/js/features/doors-feature.js');
    assert.match(doors, /if \(dest\.street === engine\.streetTsid\) \{\s*engine\.standPlayer\?\.\('travel'\);/);

    const summon = read('public/js/features/summon-mp-feature.js');
    assert.doesNotMatch(summon, /homeContext\?\.\(\)\.inHome/);

    const pv = read('public/js/features/player-verbs-mp-feature.js');
    assert.match(pv, /if \(offers\.failed\?\.\[quest\]\) return \{ ok: false, why: 'failed' \};/);
    assert.match(pv, /const reqs = getQuestCatalog\(\)\?\.\[quest\]\?\.requirements \|\| \[\];/);
  });
});
