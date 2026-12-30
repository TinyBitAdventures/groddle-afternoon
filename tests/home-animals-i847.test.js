/**
 * I847: who lives on your home street and how many fit (js/home-animals.js), by the crowding's own numbers
 * (js/animal-crowding.js, as Glitch's animal_sadness.js getSadnessMax and onSadnessCheck).
 * Run: node --test tests/home-animals-i847.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { crowdChance, sadnessMax } from '../public/js/animal-crowding.js?v=e19b67ed';
import { CROWDED_SHARE, HOME_ANIMALS, HOME_ANIMALS_TEXT, homeAnimalsView } from '../public/js/home-animals.js?v=d221c924';
import { homeAnimalsFeature } from '../public/js/features/home-animals-feature.js?v=c95fee6f';

const PUB = new URL('../public/', import.meta.url);
const at = (n, max = 18, classId = 'npc_piggy') => homeAnimalsView([{ classId, count: n, max }]).rows[0];

describe('I847 the list', () => {
  it('amber exactly where the sulking starts, and says so where some leave', () => {
    const max = sadnessMax('npc_piggy', { width: 2400, pol: true });
    assert.equal(max, 18);
    for (let n = 0; n <= max + 2; n += 1) assert.equal(at(n, max).state !== '', crowdChance(n, max) > 0, `${n} of ${max}`);
    assert.equal(CROWDED_SHARE, 0.7);
    assert.deepEqual([at(12).state, at(13).state, at(16).state, at(17).state, at(30).share], ['', 'crowded', 'crowded', 'leaving', 1]);
  });

  it('the three with a limit always, the rest only when one is here, with no limit shown', () => {
    const v = homeAnimalsView([
      { classId: 'npc_piggy', count: 17, max: 18 }, { classId: 'npc_chicken', count: 1, max: 8 }, { classId: 'npc_butterfly', count: 0, max: 8 },
      { classId: 'npc_batterfly', count: 2, max: 9999 }, { classId: 'chick', count: 0, max: 9999 },
    ]);
    assert.equal(v.total, 20);
    assert.deepEqual(v.rows.map((r) => [r.name, r.count, r.max]), [['Piggies', 17, 18], ['Chicken', 1, 8], ['Butterflies', 0, 8], ['Batterflies', 2, null]]);
    assert.deepEqual(v.notes, [HOME_ANIMALS_TEXT.full('Piggies'), 'At most 18 Piggies, but some sulk.']);
  });

  it('one line for each worry, a kind word for none', () => {
    const say = (p, c) => homeAnimalsView([{ classId: 'npc_piggy', count: p, max: 18 }, { classId: 'npc_chicken', count: c, max: 6 }]).notes;
    assert.deepEqual(say(0, 0), [HOME_ANIMALS_TEXT.none]);
    assert.deepEqual(say(3, 0), [HOME_ANIMALS_TEXT.happy]);
    assert.deepEqual(say(13, 5), [HOME_ANIMALS_TEXT.crowded('Piggies and Chickens'), 'At most 18 Piggies and 6 Chickens, but some sulk.']);
    assert.deepEqual(say(18, 5), [HOME_ANIMALS_TEXT.full('Piggies'), HOME_ANIMALS_TEXT.crowded('Chickens'), 'At most 18 Piggies and 6 Chickens, but some sulk.']);
    assert.doesNotMatch(JSON.stringify([say(18, 5), say(0, 0), say(3, 0)]), /[–—]|Glitch/);
  });

  it('counts to the number that all have room, not to the most there can be (Austin 2026-12-29)', () => {
    for (let max = 2; max <= 60; max += 1) {
      const { fit } = at(1, max);
      assert.equal(at(fit, max).state, '', `${fit} of ${max}`);
      assert.ok(fit === 1 || at(fit + 1, max).state !== '', `${fit + 1} of ${max}`);
    }
    assert.equal(at(29, 42).fit, 29);
    assert.equal(at(29, 42).share, 1);
  });

  it('every picture is there', () => {
    for (const a of HOME_ANIMALS) assert.ok(existsSync(new URL(a.icon, PUB)), a.icon);
  });
});

describe('I847 where', () => {
  // #2069 (2026-12-29): inside your places too (tests/home-animals-indoor-2069.test.js); never on a visit.
  it('not on a visit or away from home', () => {
    for (const ctx of [{ inHome: false, room: 'street' }, { inHome: false, room: 'interior' }]) assert.equal(homeAnimalsFeature.homeModesExtra({ homeContext: () => ctx }), null);
  });

  it('stands in the row the home buttons stand in on the street', () => {
    const src = readFileSync(new URL('js/features/homes-feature.js', PUB), 'utf8');
    assert.match(src, /: \[\.\.\.yardButtons, \.\.\.\(engine\.query\?\.\('homeModesExtra', engine\) \|\| \[\]\)/);
  });

  it('I1229: the button is named Animals, with no number; a screen reader hears the count, and the open list shows it', () => {
    assert.equal(HOME_ANIMALS_TEXT.button, 'Animals');
    assert.equal(HOME_ANIMALS_TEXT.buttonLabel(24), 'Animals on your street: 24');
    const src = readFileSync(new URL('js/features/home-animals-feature.js', PUB), 'utf8');
    assert.match(src, /btn\.textContent = HOME_ANIMALS_TEXT\.button;/);
    assert.match(src, /'aria-label', HOME_ANIMALS_TEXT\.buttonLabel\(view\.total,/);
    assert.match(src, /data-state="crowded"\] \.ha-bar i,.*\{background:var\(--warn-fill\)\}/);
  });
});
