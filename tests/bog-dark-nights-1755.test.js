/**
 * #1755 (I756, Explainer dec-23-afternoon-calls A): a Bog apartment with its lights off is really dark at night (still
 * light enough to find your way), its lamps light the whole room a little, and each brightness step shows.
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import {
  DEEP_NIGHT, LIT_ROOM, deepenNight, dimmedLight, homeNightAmbient, homeNightLevel, homeNightScope, lightFor, litShare, nightLightCeiling, softLight,
} from '../public/js/home-night.js?v=eca63afa';
import { LIGHT_STEPS } from '../public/js/home-lights.js?v=1abf0d5d';

const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const night = homeNightAmbient(23.5);

it('lights off: under half the light of another home at night, never black; by day nothing changes', () => {
  assert.deepEqual(deepenNight(night, 1, 0), [...DEEP_NIGHT]);
  assert.ok(luma(DEEP_NIGHT) < luma(night) * 0.45);
  assert.ok(luma(DEEP_NIGHT) > 40);
  assert.deepEqual(deepenNight(homeNightAmbient(12), homeNightLevel(12), 0), [255, 255, 255]);
  assert.deepEqual(deepenNight(night, 1, 1), night, 'a lit room is as it was');
  let last = 256;
  for (let h = 12; h <= 23; h += 0.25) {
    const v = luma(deepenNight(homeNightAmbient(h), homeNightLevel(h), 0));
    assert.ok(v <= last + 0.5 && last - v < 45, `evenly darker at ${h}`);
    last = v;
  }
});

it('lamps light the room by their own level; a window does not count', () => {
  const lamp = (level) => ({ L: dimmedLight(lightFor('furniture_floorlamp'), level) });
  assert.equal(litShare([]), 0);
  assert.equal(litShare([{ L: { kind: 'window', strength: 1 } }]), 0);
  assert.equal(litShare(Array(LIT_ROOM).fill(lamp(1))), 1);
  assert.ok(litShare([lamp(0.25)]) < litShare([lamp(0.5)]) && litShare([lamp(0.5)]) < litShare([lamp(1)]));
});

it('under the lamp every step is clearly brighter than the one below it', () => {
  const at = LIGHT_STEPS.map(({ level }) => {
    const L = dimmedLight(lightFor('furniture_floorlamp'), level);
    const [r] = deepenNight(night, 1, L ? litShare([{ L }]) : 0);
    return softLight(r + (L ? 255 * L.strength : 0), nightLightCeiling(1));
  });
  for (let i = 1; i < at.length; i += 1) assert.ok(at[i - 1] - at[i] > 14, `${LIGHT_STEPS[i - 1].label} over ${LIGHT_STEPS[i].label}: ${at.map(Math.round)}`);
});

it('only an underground room asks for it', () => {
  const area = { l: 0, t: 0, b: 900 };
  assert.equal(homeNightScope({ homePlace: 'bog_cellar' }, { inside: { area, deep: true } }).deep, true);
  assert.equal(homeNightScope({ homePlace: 'balcony' }, { outsideX: 0, inside: { area } }).deep, undefined);
});
