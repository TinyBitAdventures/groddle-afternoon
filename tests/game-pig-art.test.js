/**
 * The Game Pig's picture (GameServerJS items/test_game_starter.js; its CC0 SWF, glitch-items
 * misc/test_game_starter): the pig alone, with nothing drawn behind it, at a Piggy's size.
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = join(import.meta.dirname, '..');
const ART = 'assets/sprites/races/test_game_starter@3x.webp';
const feature = readFileSync(join(root, 'public/js/features/mayhem-feature.js'), 'utf8');

/** The picture measured by Pillow: its size, its four corners' alpha, how much of it is solid, and the feet row. */
const measured = JSON.parse(execFileSync('python3', ['-c', `
import json, sys
from PIL import Image
a = Image.open(sys.argv[1]).convert('RGBA').getchannel('A')
w, h = a.size
px = list(a.tobytes())
print(json.dumps({'w': w, 'h': h, 'corners': [px[0], px[w - 1], px[-w], px[-1]], 'solid': sum(v > 200 for v in px) / (w * h), 'feet': max(px[-3 * w:-2 * w])}))
`, join(root, 'public', ART)], { encoding: 'utf8' }));

it('has no box behind it and stands on its feet', () => {
  assert.ok(feature.includes(`const PIG_ART = '${ART}';`));
  assert.deepEqual(measured.corners, [0, 0, 0, 0]);
  assert.ok(measured.solid > 0.4 && measured.solid < 0.8, `the pig fills ${measured.solid}`);
  assert.ok(measured.feet > 200, 'its feet are at the bottom');
});

it("is drawn as big as a Piggy (npc_piggy.js and test_game_starter.js both place it 81 x 55)", { skip: !existsSync(join(root, '../glitch-GameServerJS/items')) && 'no GameServerJS checkout' }, () => {
  const box = (cls) => /'position': (\{[^}]*\})/.exec(readFileSync(join(root, `../glitch-GameServerJS/items/${cls}.js`), 'utf8'))[1];
  assert.equal(box('test_game_starter'), box('npc_piggy'));
  const { w: width, h: height } = measured;
  assert.ok(Math.abs(height / 3 - 55) <= 4 && Math.abs(width / 3 - 81) <= 8, `${width / 3} x ${height / 3}`);
  // Pixi reads @3x itself: any scale on top would shrink it again.
  const spawn = feature.slice(feature.indexOf('function spawnPig('), feature.indexOf('function pigSpot('));
  assert.doesNotMatch(spawn, /\.scale/);
});
