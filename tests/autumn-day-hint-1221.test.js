/**
 * #1221: in An Autumn Day the sentence row's hint ("Jump into the words to put the feeling back
 * together.") showed once as the pill's caption and faded after a few seconds, while the scrambled
 * sentence still waited. Austin (2026-12-12): keep the Leave button; keep the hint on screen while the
 * sentence is wrong, gone once it is right, in the game's caption style. The room's objective marks
 * the hint held, the quest card's step carries it (data-caption-hold), and the pill's caption keeps a
 * held step until the step changes.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import * as plate from '../public/js/quest-plate.js?v=aeb85bfc';
import * as autumn from '../public/js/quest-rooms/an-autumn-day.js?v=3b90f41d';

const src = (p) => readFileSync(join(import.meta.dirname, '../public', p), 'utf8');
const HINT = autumn.AUTUMN_SENTENCE_HINT;

/** The room's objective at the sentence row with `sentence` in its slots. */
function objectiveWith(sentence) {
  const remembered = Object.fromEntries(autumn.mainWords().map((w) => [w.id, true]));
  return autumn.room.objective({ stage: '', data: { sentence, sentenceShown: Date.now(), remembered, birdLeft: true } });
}

describe('#1221 the sentence hint stays while the sentence is wrong', () => {
  it('the scrambled sentence holds the hint', () => {
    const o = objectiveWith([...autumn.SCRAMBLE]);
    assert.equal(o.text, HINT);
    assert.equal(o.hold, true);
  });
  it('one word still wrong holds it too', () => {
    const o = objectiveWith(['Almost', 'forgot', 'this', 'of', 'of', 'wonder.']);
    assert.equal(o.text, HINT);
    assert.equal(o.hold, true);
  });
  it('the right sentence lets it go', () => {
    const o = objectiveWith(['Almost', 'forgot', 'this', 'feeling', 'of', 'wonder.']);
    assert.notEqual(o.text, HINT);
    assert.ok(!o.hold);
  });
  it('a held caption stays until its step changes; others fade as before', () => {
    assert.equal(plate.CAPTION_HOLD_ATTR, 'data-caption-hold');
    assert.equal(plate.captionUntil(1000, HINT, true), Infinity);
    assert.equal(plate.captionUntil(1000, HINT, false), 1000 + plate.captionMs(HINT));
  });
  it('the quest card carries the hold to the pill, and the pill keeps it', () => {
    const qi = src('js/features/quest-instances-feature.js');
    assert.match(qi, /if \(obj\.hold\) \{\s*if \(hud\.objective\.getAttribute\?\.\('data-caption-hold'\) !== '1'\) hud\.objective\.setAttribute\('data-caption-hold', '1'\);/);
    const qp = src('js/features/quest-plate-feature.js');
    assert.match(qp, /caption\.until = captionUntil\(now, caption\.text, caption\.hold\);/);
    assert.match(qp, /stepEl\?\.getAttribute\?\.\(CAPTION_HOLD_ATTR\) === '1'/);
    assert.match(qp, /else if \(caption\.hold && \(!hold \|\| read2\.step !== caption\.text\)\) hideCaption\(\);/);
  });
  it('the Leave button stays', () => {
    assert.ok(autumn.room.hud !== false);
    assert.match(src('js/features/quest-instances-feature.js'), /hud\.leave\.hidden = leave\.hidden;/);
  });
});
