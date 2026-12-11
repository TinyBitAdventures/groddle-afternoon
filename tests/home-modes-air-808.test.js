/**
 * Report #808 (Austin 2026-12-11, ours): at home the Decorate / Cultivate / Change Style row hid half the crack
 * in the floor above (1440x727, Modern). It fades while the Glitch is in the air (jumping or falling; a ladder
 * is not the air) and comes back when it lands, in both skins and on phones (one rule on .homes-modes, which
 * Classic and the phone layout restyle in place). Reduced motion hides it with no fade.
 *
 * Run: node --test tests/home-modes-air-808.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const { MODES_AIR_FADE_MS, modesAirborne } = await import('../public/js/features/homes-feature.js?v=6ee58857');

const ROOT = join(import.meta.dirname, '..');
const src = readFileSync(join(ROOT, 'public/js/features/homes-feature.js'), 'utf8');

describe('#808 the home button row while in the air', () => {
  it('fades once the Glitch has been off the floor a moment', () => {
    const air = { onGround: false, climbing: false };
    assert.equal(modesAirborne(air, 1000, 1000 + MODES_AIR_FADE_MS), true);
    assert.equal(modesAirborne(air, 1000, 1000 + MODES_AIR_FADE_MS - 1), false, 'a step off an edge is not a jump');
    assert.ok(MODES_AIR_FADE_MS > 0 && MODES_AIR_FADE_MS <= 120);
  });

  it('is back when it lands, and stays on a ladder', () => {
    assert.equal(modesAirborne({ onGround: true }, 1000, 5000), false);
    assert.equal(modesAirborne({ onGround: false, climbing: true }, 1000, 5000), false);
    assert.equal(modesAirborne(null, 1000, 5000), false);
  });

  it('the row fades by opacity, out of reach of clicks, and only hides under reduced motion', () => {
    assert.match(src, /\.homes-modes\.is-airborne\{opacity:0;visibility:hidden;pointer-events:none;transition:opacity var\(--motion-med\)/);
    assert.match(src, /@media \(prefers-reduced-motion: reduce\)\{\.homes-modes,\.homes-modes\.is-airborne\{transition:none\}\}/);
  });

  it('every home tick syncs it', () => {
    const tick = src.slice(src.indexOf('  onTick(dtMs, now, engine) {'));
    assert.match(tick.slice(0, 1500), /if \(!scene\) return;\n\s+syncModesAir\(engine, now\);/);
    assert.match(src, /row\.classList\.toggle\('is-airborne', air\);/);
  });
});
