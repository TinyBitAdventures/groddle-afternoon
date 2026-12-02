/**
 * #911: Glitch's one-time warning before Mada Tamaha. location.js 1329-1346: entering Ratna
 * Vitteha's hell_01 box, a player not yet warned (pc.hasBeenWarned) gets a locking vp_overlay of
 * three click-to-advance pages, and is marked warned as it is sent. The remake had the words
 * (js/hell.js HELL_GORE_WARNING) but nothing showed them.
 * Run: node --test tests/hell-gore-warning-911.test.js
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HELL_GORE_WARNING, createHellState, goreWarningDue, markGoreWarned, normalizeHellState } from '../public/js/hell.js?v=bfa8504f';

const pub = join(import.meta.dirname, '..', 'public');
const street = JSON.parse(readFileSync(join(pub, 'assets', 'streets', `${HELL_GORE_WARNING.triggerStreetTsid}.json`), 'utf8'));
const box = street.boxes.find((b) => b.id === 'hell_01');
// The avatar's feet on the ground under the box (world y about -305 there, screen y = world y - bounds.t).
const feet = { x: box.x, y: -305 - street.bounds.t };

it('Ratna Vitteha keeps the hell_01 box, before the signpost to Mada Tamaha', () => {
  assert.equal(street.label, 'Ratna Vitteha');
  assert.ok(box, 'hell_01 box');
  const post = street.signposts.find((s) => s.connects?.some((c) => /Mada Tamaha/.test(c.label || '')));
  assert.ok(post && box.x + street.bounds.l < post.x, 'the box (screen space) is just before the signpost (world space)');
  assert.ok(feet.y >= box.y - box.h && feet.y <= box.y, 'the ground runs through the box');
});

it('shows once per character, on entering the box', () => {
  const s = createHellState();
  const at = { tsid: street.tsid, boxes: street.boxes, ...feet };
  assert.equal(goreWarningDue(s, at), true);
  assert.equal(goreWarningDue(s, { ...at, x: box.x - box.w }), false, 'not before the box');
  assert.equal(goreWarningDue(s, { ...at, tsid: 'GA5PPFP86NF2FOS' }), false, 'only on Ratna Vitteha');
  assert.equal(goreWarningDue(s, { ...at, tsid: HELL_GORE_WARNING.triggerStreetSourceTsid }), true, 'the L and G ids are one street');
  const warned = markGoreWarned(s);
  assert.equal(goreWarningDue(warned, at), false);
  // Kept in the save, dead or alive.
  assert.equal(normalizeHellState(JSON.parse(JSON.stringify(warned))).hellWarningShown, true);
  assert.equal(goreWarningDue(normalizeHellState({ ...warned, isDead: true }), at), false);
});

it('has the three pages of the source, naming Mada Tamaha', () => {
  assert.deepEqual(HELL_GORE_WARNING.pages, [
    'Warning: Mada Tamaha may not be suitable for those with a sensitive disposition. Explorer discretion is advised.',
    'Really: we mean it. If seeing gore makes you unhappy, do not go in.',
    "This is your final warning. You're on your own from here.",
  ]);
});

it('the hell feature shows it as locking click-to-advance pages', () => {
  const src = readFileSync(join(pub, 'js', 'features', 'hell-feature.js'), 'utf8');
  assert.match(src, /checkGoreWarning\(engine, now\);/);
  assert.match(src, /HELL_GORE_WARNING\.pages\.map\(\(text\) => \(\{ lines: \[text\], clickToAdvance: true/);
  assert.match(src, /if \(goreLocked\) return \{ speed: 0, jump: 0 \};/);
});
