/**
 * The light a door takes as you go through it (features/doors-feature.js enterDoor) goes when the move is over, whichever
 * way it ended: a door to the same street (a house's stairs) still stands there, and stayed yellow until you left the street.
 *
 * Run: node --test tests/door-tint-cleared.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { doorsFeature } from '../public/js/features/doors-feature.js?v=0127750a';

const HOME = 'GHV38BSD7G32CMQ';
const street = JSON.parse(readFileSync(join(import.meta.dirname, `../public/assets/streets/${HOME}.json`), 'utf8'));
const WHITE = 0xffffff;

/** Go through a door: its sprite as the move ends, what it was tinted on the way, and the engine. */
async function through(door, enter) {
  const engine = {
    started: true,
    streetTsid: HOME,
    street,
    player: { x: 0, y: 0 },
    pc: { level: 10 },
    inv: {},
    setData() {},
    say() {},
    toast() {},
    save() {},
    refreshPack() {},
    snapCamera() {},
    transientInstance: () => false,
    homeContext: () => ({ inHome: false }),
    travelGate: () => ({ ok: true }),
    query: () => null,
    enter,
  };
  const sprite = { tint: WHITE, destroyed: false };
  const target = { classId: 'street_door', featureId: 'doors', door, sprite };
  doorsFeature.restore({});
  assert.equal(doorsFeature.doorEnter(target, engine), true);
  const lit = sprite.tint;
  doorsFeature.onTick(16, Date.now() + 5000, engine);
  await new Promise((r) => { setTimeout(r, 0); });
  return { lit, sprite, engine };
}
const doorTo = (same) => street.doors.find((d) => (d.connect.street === HOME) === same);

describe('a door is itself again after you went through it', () => {
  it('to the same street: the stairs', async () => {
    const door = doorTo(true);
    const { lit, sprite, engine } = await through(door, () => assert.fail('no trip'));
    assert.notEqual(lit, WHITE, 'lit on the way');
    assert.equal(engine.player.x, door.connect.arrive.x, 'moved');
    assert.equal(sprite.tint, WHITE);
  });

  it('to another street', async () => {
    const { lit, sprite } = await through(doorTo(false), async () => true);
    assert.notEqual(lit, WHITE);
    assert.equal(sprite.tint, WHITE);
  });

  it('to one that never loaded: you still stand at it', async () => {
    assert.equal((await through(doorTo(false), async () => false)).sprite.tint, WHITE);
  });
});
