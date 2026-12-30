/**
 * G99: places with their own authored light opt out of the world-only Dametime tint
 * (#daylight-overlay) through one flag, `ownLight`, on a street JSON or an enterScene
 * scene, instead of game.js hard-coding A Summer's Day. The original client had no
 * world tint at all (glitch-client TimeController only announces the clock), so the
 * tint stays a remake touch for Ur's streets and is off in the Giants' memories and
 * the white voids.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const game = read('public/game.js');
const qi = read('public/js/features/quest-instances-feature.js');

test('game.js reads the flag, not a hard-coded room', () => {
  const fn = game.slice(game.indexOf('function updateDametimeChrome('), game.indexOf('function toast('));
  assert.match(fn, /const preserveAuthoredLight = Boolean\(currentStreet\?\.ownLight\)/);
  assert.doesNotMatch(fn, /summersDayIsInstanced/);
  // G427: the tint is drawn in Pixi under the speech bubbles; the flag zeroes it there.
  // #749: the clock-following sky only scales it (skyShare <= 1), so ownLight still zeroes it.
  assert.match(fn, /setAtmosphere\(light\.color, worldTintOpacity\(light\.opacity, \{ on: nightTintOn\(\), ownLight: Boolean\(currentStreet\?\.ownLight\) \}\) \* skyShare\);/);
  // enterScene carries it onto the street record the overlay reads.
  // The whole method, to the engine's next one (a fixed length broke when enterScene grew).
  const at = game.indexOf('  enterScene(scene) {');
  const next = game.slice(at + 10).search(/\n  [a-zA-Z]\w*\([^)]*\) \{\n/);
  const enter = game.slice(at, next < 0 ? at + 6000 : at + 10 + next);
  assert.match(enter, /ownLight: Boolean\(scene\.ownLight\)/);
  // Quest rooms pass the scene's or the room's flag.
  assert.match(qi, /ownLight: Boolean\(scene\.ownLight \?\? room\.ownLight\)/);
});

test('the white voids and memory places opt out; ordinary rooms keep the tint', async () => {
  const flagged = ['top-of-tree', 'color-unblocking', 'an-autumn-day', 'clubhouse', 'juju-camp']; // the hideout keeps its own dusk
  for (const id of flagged) {
    const { room } = await import(`../public/js/quest-rooms/${id}.js`);
    assert.equal(room.ownLight, true, id);
  }
  // Gwendolyn's Task: only the Inner Mind stage (a white void) opts out.
  assert.match(read('public/js/quest-rooms/gwendolyn.js'), /if \(stage === 'inner_mind'\) return \{ \.\.\.buildInner\(ctx\), ownLight: true \};/);
  for (const id of ['rainbow-run', 'le-miserable']) {
    const { room } = await import(`../public/js/quest-rooms/${id}.js`);
    assert.ok(!room.ownLight, `${id} keeps the Dametime tint`);
  }
});
