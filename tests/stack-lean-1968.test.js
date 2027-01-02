/**
 * #1968: "Clicking on Lean: Right makes it stand upright and the others are all off similarly." A pick's art lies down
 * unturned, so the words for upright art were wrong for it, and the button named how the pick stood, not what the click
 * did. The button now says what its click does, and art that lies flat has its own poses, leaning from standing.
 * Run: node --test tests/stack-lean-1968.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cleanStackRotation, liesFlat, nextStackRotation, stackRotationLabel, stackTurnVerb, STACK_ROTATION_PRESETS, WIDE_STACK_ROTATION_PRESETS } from '../public/js/world-items.js?v=e8a25446';
import { worldArtFor } from '../public/js/world-art.js?v=a1b0f089';

const wideOf = (cls) => { const a = worldArtFor(cls, 1, `assets/sprites/icons/${cls}.webp`); return liesFlat(a?.w, a?.h); };
/** What each click says, then how the item stands after it. */
const walk = (opts) => {
  const out = [];
  for (let rot = 0, i = 0; i < 5; i++) {
    const says = stackTurnVerb(rot, opts);
    rot = nextStackRotation(rot, opts);
    out.push([says, rot, stackRotationLabel(rot, opts)]);
  }
  return out;
};

describe('#1968: the lean button says what it does', () => {
  it('knows the tools whose art lies down', () => {
    for (const cls of ['pick', 'fancy_pick', 'shovel', 'ace_of_spades', 'hoe', 'high_class_hoe', 'hatchet', 'class_axe', 'scraper', 'super_scraper', 'plank']) assert.equal(wideOf(cls), true, cls);
    for (const cls of ['apple', 'watering_can', 'wine_of_the_dead', 'meat']) assert.equal(wideOf(cls), false, cls);
    assert.equal(liesFlat(undefined, undefined), false);
  });
  it('a pick', () => {
    assert.deepEqual(walk({ wide: true }), [
      ['Lean right', -72, 'Leaning right'],
      ['Lean left', 72, 'Leaning left'],
      ['Stand upright', -90, 'Upright'],
      ['Turn upside down', 90, 'Upside down'],
      ['Lay flat', 0, 'Flat'],
    ]);
  });
  it('a mirrored pick has its head up the other way', () => {
    assert.deepEqual(walk({ wide: true, flip: true }).map(([says]) => says), ['Lean right', 'Lean left', 'Turn upside down', 'Stand upright', 'Lay flat']);
  });
  it('a bottle', () => {
    assert.deepEqual(walk({}), [
      ['Lean left', -18, 'Leaning left'],
      ['Lean right', 18, 'Leaning right'],
      ['Lay flat left', -90, 'Flat, to the left'],
      ['Lay flat right', 90, 'Flat, to the right'],
      ['Stand upright', 0, 'Upright'],
    ]);
  });
  it('a pick left at an old angle keeps it and goes on from flat', () => {
    assert.equal(stackRotationLabel(-18, { wide: true }), 'Tilted');
    assert.equal(nextStackRotation(-18, { wide: true }), 0);
  });
  it('every angle is one the save and the site keep, and no words have dashes', () => {
    for (const [presets, wide] of [[STACK_ROTATION_PRESETS, false], [WIDE_STACK_ROTATION_PRESETS, true]]) {
      for (const rot of presets) {
        assert.equal(cleanStackRotation(rot), rot);
        assert.doesNotMatch(stackRotationLabel(rot, { wide }) + stackTurnVerb(rot, { wide }), /[—–-]|undefined/);
      }
    }
  });
});
