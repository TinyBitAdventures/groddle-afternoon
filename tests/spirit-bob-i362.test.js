/**
 * I362 (#1012; Austin: "check Glitch's art, match it"). Glitch footage: the Groddle street spirit
 * bobs as one piece, about 3 game px up and down, a full cycle every 1.4 to 1.55 s, sine-eased (EwIsHFCAjiA
 * 2.0-7.9 s and 660-661.7 s; Mjo6k3dmrdI 4-17 s), not in its sheet frames: the client's item bob
 * (glitch-client LocationItemstackView.as startBob/doBob 189-199, easeInOutSine between +bob_amt and -bob_amt,
 * from a random start). The remake's spirit stood still. Now its container bobs 3 px, 0.75 s each half swing, its
 * own phase, idle and pacing, only while it floats (not the Uralia spirit: asleep it rests on the ground, and its
 * hover art bobs by itself), none under reduced motion.
 * Fails on main 233abe6ff46 (no bob). The browser part: scratchpad fix1205b/spirit-bob.mjs.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as spirits from '../public/js/street-spirits.js?v=b0464e31';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const feature = readFileSync(join(root, 'public/js/features/street-spirits-feature.js'), 'utf8');

describe('I362 the street spirit bobs as in Glitch', () => {
  it('3 px up and down, 0.75 s each half swing (1.5 s a cycle), sine-eased', () => {
    assert.deepEqual(spirits.SPIRIT_BOB, { amt: 3, halfMs: 750 });
    const y = (t, p = 0) => spirits.spiritBobY(t, p);
    assert.equal(y(0), 3);
    assert.ok(Math.abs(y(750) + 3) < 1e-9, 'the other end a half swing later');
    assert.ok(Math.abs(y(1500) - 3) < 1e-9, 'a full cycle');
    assert.ok(Math.abs(y(375)) < 1e-9, 'halfway at the middle of a swing');
    // easeInOutSine: slow at the ends, fastest in the middle.
    assert.ok(Math.abs(y(30) - y(0)) < Math.abs(y(390) - y(360)) / 5);
    for (let t = 0; t < 3000; t += 37) assert.ok(Math.abs(y(t, 123)) <= 3 + 1e-9);
    assert.ok(Math.abs(y(0, 750) + 3) < 1e-9, 'the phase moves the start');
  });

  it('only a floating spirit bobs: Groddle, Firebog and Ix in every clip, Uralia never (resting, or its art bobs)', () => {
    for (const v of ['groddle', 'firebog', 'ix']) for (const clip of ['idle', 'idle_move', 'talk', 'cry', '']) assert.equal(spirits.spiritBobs(v, clip), true, `${v} ${clip}`);
    assert.equal(spirits.spiritBobs('zutto', 'ground'), false, 'Uralia asleep on the ground: resting, no bob (lead 12-05)');
    for (const clip of ['raise', 'hover', 'talk', 'cry', 'lower']) assert.equal(spirits.spiritBobs('zutto', clip), false, `Uralia ${clip}: its hover art bobs`);
  });

  it('the feature puts it on the container over its ground, each frame, its own phase, none under reduced motion', () => {
    assert.match(feature, /bobPhase: Math\.random\(\) \* 2 \* SPIRIT_BOB\.halfMs/);
    const tick = feature.slice(feature.indexOf('function tickBob('), feature.indexOf('function face('));
    assert.match(tick, /spiritBobs\(s\.variant, s\.clip\) && !reducedMotion\(\)/);
    assert.match(tick, /g\.y = s\.baseY \+ s\.bobWeight \* spiritBobY\(now, s\.bobPhase\);/);
    assert.match(feature, /prefers-reduced-motion: reduce/);
    // The pace keeps the ground (baseY), so the bob never walks it up or down.
    assert.match(feature, /walkSurfaceY\(engine\.platforms, g\.x, s\.baseY, \{ up: 12, down: 12 \}\);\n\s*if \(y != null\) s\.baseY = y;/);
    const onTick = feature.slice(feature.indexOf('  onTick(dtMs, now, engine) {'), feature.indexOf('  runVerbOverride('));
    assert.match(onTick, /\n {4}tickBob\(spirit, now\);\n {4}tickLean\(spirit, now\);\n {4}publish\(engine\);/, 'after the clip is chosen, for every variant');
  });
});
