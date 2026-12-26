/**
 * Regression tests for Dec 22 evening Neon fixes:
 * - #1738 (R34): quarter-feature.js reads engine.questState.completed (not nonexistent pc.quests)
 *   so Buy deed shows in Your places -> Abode slots once real_estate_deed_1/2 is completed.
 * - #1725 (I732): 'play a tune' verb in Crab interaction menu works even after AFK timeout/walk-away.
 * - #1730 (R22): Mino Kree (GNV19KE3NSH2JG3) cliff sky gaps sealed in street-fixes.js.
 * - #1739 (I735): Group Hall Giant's Request share cap lowered to 15% for 8+ active members.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { quarterFeature } from '../public/js/features/quarter-feature.js?v=d1849de4';
import { crabCanPlayTune, crabVerbs, ignoreToday, playToday } from '../public/js/crabs.js?v=7cdcd1df';
import { applyStreetFixes, streetFixFor } from '../public/js/street-fixes.js?v=b0d20c64';
import { requestCapMax, requestCapPercent } from '../public/js/hall-goals.js?v=839dbf8e';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

describe('#1738 Abode slots reads engine.questState.completed', () => {
  it('abodeSlotCards unlocks A Second Key Buy deed when real_estate_deed_1 is in engine.questState.completed (no pc.quests)', () => {
    const engine = {
      pc: { level: 37, currants: 350000 }, // real game.js shape: no pc.quests!
      questState: { completed: ['real_estate_deed_1', 'real_estate_deed_2'] },
      homeContext: () => ({ owned: true }),
      query: () => null,
    };
    const model = quarterFeature.abodeSlotCards(engine);
    assert.ok(model, 'expected abode slot model');
    const tier1 = model.cards.find((c) => c.tier === 1);
    assert.equal(tier1.state, 'ready', 'A Second Key deed must be ready to buy');
    assert.equal(model.open, true, 'Abode slots section auto-opens when a deed is ready');
  });
});

describe('#1725 Crab Play a tune menu verb', () => {
  const day = '2026-12-22';
  const inv = { musicblock_d_blue_01: 1 };

  it('offers enabled play a tune verb after AFK timeout / ignoreToday, and disables after playToday', () => {
    const mem = {};
    ignoreToday(mem, day);
    assert.equal(crabCanPlayTune(mem, { inv, dayKey: day }).ok, true);
    const verbs = crabVerbs(mem, day, { inv });
    const play = verbs.find((v) => v.id === 'crab_play_tune');
    assert.ok(play, 'expected crab_play_tune verb when carrying a Musicblock');
    assert.equal(play.enabled, true);

    playToday(mem, day);
    const verbsAfter = crabVerbs(mem, day, { inv });
    const playAfter = verbsAfter.find((v) => v.id === 'crab_play_tune');
    assert.equal(playAfter.enabled, false);
    assert.match(playAfter.reason, /already heard a tune today/i);
  });

  it('omits play a tune when carrying no Musicblocks (preserving default 4-verb menu)', () => {
    const verbs = crabVerbs({}, day, { inv: {} });
    assert.equal(verbs.length, 4);
    assert.equal(verbs.some((v) => v.id === 'crab_play_tune'), false);
  });
});

describe('#1730 Mino Kree cliff sky gaps', () => {
  it('applies both Mino Kree backing decos cleanly and idempotently', () => {
    assert.ok(streetFixFor('GNV19KE3NSH2JG3'));
    const street = JSON.parse(read('public/assets/streets/GNV19KE3NSH2JG3.json'));
    const mg = street.layers.find((l) => l.id === 'middleground');
    const before = mg.decos.length;
    assert.equal(applyStreetFixes(street), 2);
    assert.equal(mg.decos.length, before + 2);
    assert.equal(applyStreetFixes(street), 0);
  });
});

describe('#1739 Group Hall Giant request 15% cap for 8+ active members', () => {
  it('caps 8+ active members at 15% while keeping smaller tiers unchanged', () => {
    assert.equal(requestCapPercent(7), 30);
    assert.equal(requestCapPercent(8), 15);
    assert.equal(requestCapPercent(12), 15);
    assert.equal(requestCapMax(100, 8), 15);
    assert.equal(requestCapMax(70, 8), 11);
  });
});
