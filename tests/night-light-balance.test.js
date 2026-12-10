/**
 * Night light balance (Austin 2026-12-10): a room with many lamps reached full daylight on the light map and
 * the halos stacked into a hazy white, so the room stopped reading as night. The map now bends toward a soft
 * ceiling at full night (js/home-night.js nightLightCeiling, softLight, balanceLight) and crowded halos share
 * their glow (haloShares).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NIGHT_LIGHT_CAP, NIGHT_LIGHT_KNEE, nightLightCeiling, softLight, balanceLight, haloShares } from '../public/js/home-night.js?v=7ed5c646';

test('at full night the brightest a room gets is the cap, not daylight', () => {
  const c = nightLightCeiling(1);
  assert.equal(c.cap, NIGHT_LIGHT_CAP);
  assert.ok(NIGHT_LIGHT_CAP < 230, 'well under the map white (daylight)');
  for (const v of [255, 400, 1000]) assert.ok(softLight(v, c) <= NIGHT_LIGHT_CAP + 1e-9);
});

test('the dark and dim light are left alone; the bend is smooth and keeps order', () => {
  const c = nightLightCeiling(1);
  for (const v of [0, 40, 90, NIGHT_LIGHT_KNEE]) assert.equal(softLight(v, c), v);
  let prev = -1;
  for (let v = 0; v <= 600; v += 5) {
    const o = softLight(v, c);
    assert.ok(o >= prev, `monotonic at ${v}`);
    prev = o;
  }
  // No kink at the knee: just past it the slope is still about 1.
  assert.ok(Math.abs(softLight(NIGHT_LIGHT_KNEE + 1, c) - (NIGHT_LIGHT_KNEE + 1)) < 0.05);
});

test('as night fades the ceiling eases back to white, so dusk has no step', () => {
  assert.deepEqual(nightLightCeiling(0), { cap: 255, knee: 255 });
  const half = nightLightCeiling(0.5);
  assert.ok(half.cap > NIGHT_LIGHT_CAP && half.cap < 255);
  assert.equal(softLight(255, nightLightCeiling(0)), 255);
});

test('balanceLight keeps a lamp\'s colour while it dims the overbright', () => {
  const px = new Uint8ClampedArray([255, 214, 160, 255, 60, 70, 110, 255]);
  balanceLight(px, nightLightCeiling(1));
  assert.ok(px[0] <= NIGHT_LIGHT_CAP && px[0] > NIGHT_LIGHT_KNEE);
  const ratio = (a, b) => a / b;
  assert.ok(Math.abs(ratio(px[1], px[0]) - 214 / 255) < 0.02, 'warm tint kept');
  assert.deepEqual([...px.slice(4)], [60, 70, 110, 255], 'the dark untouched');
});

test('a lamp alone keeps its full halo; a crowd of lamps shares one glow', () => {
  const L = { radius: 190 };
  const lamp = (x, y) => ({ src: { x, y }, L });
  assert.deepEqual(haloShares([lamp(100, 400)]), [1]);
  assert.deepEqual(haloShares([lamp(100, 400), lamp(900, 400)]), [1, 1], 'far apart: each its own');
  const crowd = haloShares([lamp(700, 300), lamp(760, 320), lamp(820, 300), lamp(1500, 300)]);
  assert.ok(crowd[0] < 0.6 && crowd[1] < 0.6, 'clustered halos share');
  assert.equal(crowd[3], 1, 'the lone lamp across the room keeps its own');
  // The cluster's total glow grows slower than the lamp count (it was 3x).
  assert.ok(crowd[0] + crowd[1] + crowd[2] < 2);
});
