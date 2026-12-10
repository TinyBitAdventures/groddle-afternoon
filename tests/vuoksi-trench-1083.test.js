/**
 * Report #1083 (Vuoksi Vale, Chakra Phool): "on the right side you can fall off the main line into a
 * deep trench and only get out by walking all the way back to the left".
 *
 * Cause: the bottom path climbs a steep step at world x 934-946 (plat_1302038504326, 40 px up over
 * 12 px; Tiny Speck's own line). A walking avatar is put on a line only up to GROUND_SNAP (16 px)
 * above its feet (street-model.js resolveGround, snap from avatar-step.js avatarGround). At Walk
 * Speed III (x1.2095, 5.32 px a frame) one frame rises 17.7 px up that step, so the floor is not
 * found, the avatar goes airborne under the step, the next line (946..1149, y -354) is more than
 * UNDER_LINE_SLACK (24) over the feet and counts as a ledge overhead, and it falls to the street's
 * bottom (location.b, y 0, #714). Down there no line is in jump reach until the far left end
 * (x < -2040, 154-167 px up): only High Jumper II+ jumps out there. Glitch's foot circle met
 * lines at any angle; nobody fell through a floor.
 *
 * Uses the game's own frame (avatar-step.js stepAvatar, the call game.js physics() makes).
 * Walk Speed III and IV fell through on v0.98.0; avatar-step.js followWalkedFloor now carries a
 * walk faster than the normal frame along the floor it walks up. The last test documents the way out.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { streetWorld } from '../public/js/builder/reach-graph.js?v=9ee6ab7d';
import { stepAvatar, steerBody } from '../public/js/avatar-step.js?v=8e037b52';

const SPIKE = process.env.GRODDLE_SPIKE || join(import.meta.dirname, '..');
const street = JSON.parse(readFileSync(join(SPIKE, 'public/assets/streets/GTJ135JKNQU113D.json'), 'utf8'));
const w = streetWorld(street);
const L = street.bounds.l;
const T = street.bounds.t;
// js/imagination-data.js vx_max over the remake's Walk Speed II baseline 0.8268 (imagination.js remakeMovementMultipliers).
const WALK = { normal: 1, 'Walk Speed III': 1 / 0.8268, 'Walk Speed IV': 1.06 / 0.8268 };

/** Hold `dir` (and jump every `jumpEvery` frames) for `frames` 60 fps frames; returns the lowest world y reached and the end. */
function run(wx, wy, { dir, speed = 1, jump = 1, jumpEvery = 0, frames = 300, onGround = true }) {
  const buff = { ...w.buff, speed, jump };
  const b = { x: wx - L, y: wy - T, vx: 0, vy: 0, onGround };
  let lowest = -Infinity;
  for (let f = 0; f < frames; f += 1) {
    if (jumpEvery && f % jumpEvery === 0 && b.onGround) { b.vy = (-570 / 60) * jump; b.onGround = false; }
    steerBody(b, dir, buff, 1, { onGround: b.onGround });
    stepAvatar(b, { buff, platforms: w.col(b.x), barriers: w.barriers, worldW: w.W, worldH: w.H, bodyScale: w.scale, ground: w.ground, dt: 1 });
    lowest = Math.max(lowest, b.y + T);
    if (jumpEvery && b.onGround && b.y + T < -100) return { x: b.x + L, y: b.y + T, lowest, up: true };
  }
  return { x: b.x + L, y: b.y + T, lowest, up: false };
}

describe('#1083 Vuoksi Vale: walking right along the bottom path', () => {
  for (const [name, speed] of Object.entries(WALK)) {
    it(`${name}: walking right from x 405 never goes under the bottom path`, () => {
      const end = run(405, -272, { dir: 1, speed, frames: 240 });
      // The bottom path between x 405 and 1200 never dips below y -230; the street's bottom is y 0.
      assert.ok(end.lowest < -220, `fell to y ${Math.round(end.lowest)} (street bottom is 0), ended at x ${Math.round(end.x)}`);
    });
  }

  it('under the street, a jumper gets back up only at the far left end (as the player says)', () => {
    const right = run(1175, 0, { dir: 1, speed: WALK['Walk Speed III'], jump: 1, jumpEvery: 14, frames: 2400 });
    assert.equal(right.up, false, 'nothing to the right');
    const left = run(1175, 0, { dir: -1, speed: WALK['Walk Speed III'], jump: 1, jumpEvery: 14, frames: 2400 });
    assert.ok(left.up && left.x < -2040, `up at x ${Math.round(left.x)}`);
    const newcomer = run(1175, 0, { dir: -1, speed: WALK['Walk Speed III'], jump: 0.7105, jumpEvery: 14, frames: 2400 });
    assert.equal(newcomer.up, false, 'a 69 px jump never gets out');
  });
});
