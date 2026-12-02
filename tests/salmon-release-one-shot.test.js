/**
 * #902: Heebo's Happy Accident counts each Salmon pocketed and each one released (npc_salmon.js:207,
 * salmon.js:92), and its text says so in Glitch's own words ("catch and release salmen").
 * Run: node --test tests/salmon-release-one-shot.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SOLO_FEATS, eventIncrements } from '../public/js/solo-feats.js?v=564d4d60';

describe('#902 Heebo\'s Happy Accident wording', () => {
  const feat = SOLO_FEATS.find((f) => f.id === 'animal_love');

  it('says a catch counts and a release counts, in Glitch\'s words', () => {
    assert.ok(feat, 'animal_love feat');
    assert.doesNotMatch(feat.what, /pocket and release a Salmon/);
    assert.match(feat.what, /catch and release salmen: a catch counts, and so does a release\./);
    assert.doesNotMatch(feat.what, /—/);
  });

  it('counts each pocket and each release one (npc_salmon.js:207, salmon.js:92)', () => {
    for (const counter of ['npc_salmon:pocket', 'salmon:release']) {
      assert.deepEqual(eventIncrements(counter).map((r) => `${r.featId}:${r.amount}`), ['animal_love:1']);
    }
  });
});
