/**
 * #774 (Austin 2026-11-28, Groddle Calls 28 Nov): out of Decoration Mode a finger holds still on a machine
 * before it drags (home-machines-feature SLIDE_HOLD_MS, so a swipe never moves it), and that stays. What
 * teaches the slide says so: the v0.79.0 What's new line said only "Drag a machine you've set down", which
 * a phone player read as a swipe, and never said where it works (your own house or Tower: slidePlace).
 *
 * Run: node --test tests/r774-machine-drag-hold.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { slidePlace } from '../public/js/home-machines.js?v=aa461d69';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

describe('#774 a machine slide says hold, then drag', () => {
  for (const file of ['public/play/whats-new-all.json', 'public/play/whats-new.json']) {
    it(`${file}: the v0.79.0 machine line names the house or Tower and a phone's hold`, () => {
      const rel = JSON.parse(read(file)).releases.find((r) => r.version === 'v0.79.0');
      // whats-new.json keeps the newest 20 releases: v0.79.0 left it at v0.97.0, and the full list keeps it.
      if (!rel && file.endsWith('/whats-new.json')) return;
      const line = rel.lines.find((l) => /machine/i.test(l));
      assert.ok(line, 'the machine line is still there');
      assert.match(line, /house or Tower/);
      assert.match(line, /phone, hold, then drag/i);
      assert.doesNotMatch(line, /—/);
    });
  }

  it('where it says it works is where a machine slides (house and Tower floors, not the home street)', () => {
    assert.ok(slidePlace('house'));
    assert.ok(slidePlace('tower:0'));
    assert.ok(!slidePlace('street'));
  });

  it('behaviour stays: out of Decoration Mode a finger holds first, in it a press drags at once', () => {
    const src = read('public/js/features/home-machines-feature.js');
    assert.match(src, /const SLIDE_HOLD_MS = 350;/);
    assert.match(src, /held: !touch \|\| deco/);
    assert.match(src, /setTimeout\(\(\) => \{ mine\.held = true; \}, SLIDE_HOLD_MS\)/);
  });
});
