/**
 * I1125 (Austin 2026-12-30): the home Magic Rock talks, reacts and rests from its reading.
 * Run: node --test tests/i1125-home-rock-moods.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { imageSize } from '../tools/image-size.mjs';
import { BREAK_MS, HOME_ROCK_SHEETS, READ_MS, clipMs, createRockMoods } from '../public/js/home-rock-moods.js?v=00000000';

const pub = join(import.meta.dirname, '../public');
/** Steps the rock every 50 ms for `ms` with `on`, and answers the states it went through. */
function walk(rock, from, ms, on = {}) {
  const seen = [];
  for (let t = from; t <= from + ms; t += 50) {
    const s = rock.step(t, typeof on === 'function' ? on(t) : on);
    if (seen.at(-1) !== s) seen.push(s);
  }
  return seen;
}

describe('I1125: the home Magic Rock', () => {
  it('reads 10 s, rests 5 s, reads on (onIdle 785-811)', () => {
    const rock = createRockMoods(0);
    assert.equal(rock.step(READ_MS - 50), 'read');
    assert.deepEqual(walk(rock, READ_MS, BREAK_MS + clipMs('readResume') + 500), ['readBreak', 'readResume', 'read']);
  });

  it('puts the book down to talk and takes it up again after', () => {
    const rock = createRockMoods(0);
    assert.deepEqual(walk(rock, 100, 5000, { talking: true }), ['readBreak', 'readTalk']);
    assert.deepEqual(walk(rock, 5200, 2000), ['readResume', 'read']);
  });

  it('reacts once from any state, talks while the card is open, then reads', () => {
    for (const before of [0, 400, 3000, READ_MS + 2000]) {
      const rock = createRockMoods(0);
      walk(rock, 0, before, { talking: before === 400 || before === 3000 });
      const t = before + 50;
      const seen = walk(rock, t, 8000, (now) => ({ talking: true, react: now === t }));
      assert.deepEqual(seen.slice(-3), ['readEnd', 'react', 'talk'], `from ${before}`);
      assert.equal(seen.filter((s) => s === 'react').length, 1);
      assert.deepEqual(walk(rock, t + 9000, 3000), ['readStart', 'read']);
    }
  });

  it('with reduced motion it only changes pose', () => {
    const rock = createRockMoods(0);
    assert.deepEqual(walk(rock, 0, 30000, { still: true }), ['read']);
    assert.deepEqual(walk(rock, 30100, 2000, { still: true, talking: true, react: true }), ['readTalk']);
    assert.deepEqual(walk(rock, 32200, 2000, { still: true }), ['read']);
  });

  it('every sheet ships at its size, with a sharp copy', () => {
    const hires = readFileSync(join(pub, 'js/sprite-hires.js'), 'utf8');
    for (const [state, def] of Object.entries(HOME_ROCK_SHEETS)) {
      const dims = imageSize(join(pub, def.path));
      assert.deepEqual([dims.w ?? dims.width, dims.h ?? dims.height], [def.cols * def.fw, Math.ceil(def.frames / def.cols) * def.fh], state);
      const sharp = def.path.replace('.webp', '@3x.webp');
      assert.ok(existsSync(join(pub, sharp)) && hires.includes(`["${def.path}", "${sharp}"]`), state);
    }
  });
});
