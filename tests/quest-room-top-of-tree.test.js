/**
 * The High Jumper's memory-place (G74): js/quest-rooms/top-of-tree.js is players' whole
 * picture of it (1400 x 3200, Tiny Speck's own pieces, measured) and takes its name from GSJS.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as mod from '../public/js/quest-rooms/top-of-tree.js?v=6392c69d';
import { LAYOUT } from '../public/js/quest-rooms/top-of-tree-art.js?v=72ebe229';
import { NORMAL_BUFF, flatJump } from '../public/js/avatar-step.js?v=69c3b8bb';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const gsjs = path.join(root, '..', 'glitch-GameServerJS');

test("the place carries its own name from the maps data", () => {
  assert.equal(mod.PLACE_NAME, 'The Gold Hatted, Bouncing, High Jumping Memory Place');
  const maps = path.join(gsjs, 'inc_data_maps_prod.js');
  if (fs.existsSync(maps)) {
    assert.ok(fs.readFileSync(maps, 'utf8').includes(`"LLI19Q27KMF175V"\t: "${mod.PLACE_NAME}"`));
    assert.match(fs.readFileSync(path.join(gsjs, 'quests/high_jump.js'), 'utf8'), /LLI19Q27KMF175V/);
  }
});

test('the tree is the picture\'s: 1400 x 3200, pure white, the trunk in the right third off the top edge', () => {
  assert.deepEqual(LAYOUT.size, [mod.TREE_W, mod.TREE_H]);
  assert.deepEqual([mod.TREE_W, mod.TREE_H], [1400, 3200]);
  assert.deepEqual(LAYOUT.sky, ['FFFFFF', 'FFFFFF']);
  const decos = LAYOUT.layers.flatMap((l) => l.decos);
  const of = (re) => decos.filter((d) => re.test(d[0]));
  const trunk = of(/^tree_stack_trunk$/);
  assert.equal(trunk.length, 4);
  assert.ok(trunk.every((d) => Math.abs(d[1] - mod.TRUNK_X) < 6));
  assert.ok(Math.min(...trunk.map((d) => d[2] - d[4])) < 0, 'it runs off the top edge');
  assert.equal(of(/^tree_stack_branch_/).length + of(/^platform_branch_a05$/).length, 5, 'five dead twigs');
  assert.equal(of(/^tree_stack_leafy_/).length, 4);
  for (const n of new Set(decos.map((d) => d[0]))) assert.ok(fs.existsSync(path.join(root, `public/assets/decos/groddle/${n}.webp`)), n);
  const src = fs.readFileSync(path.join(root, 'public/js/quest-rooms/top-of-tree.js'), 'utf8');
  assert.match(src, /measuredView\(ctx\.engine, TREE_ART/);
  assert.equal(mod.room.clientJump, true);
});

test('each bough you stand on is a needle bough of the picture, at its own height', () => {
  const pieces = LAYOUT.layers.flatMap((l) => l.decos).filter((d) => /^platform_branch_(4|a0[1-4])$/.test(d[0]));
  const boughs = mod.treeBranches();
  assert.equal(boughs.length, pieces.length);
  for (const b of boughs) {
    const mid = (b.x1 + b.x2) / 2;
    const p = pieces.find((d) => Math.abs(d[1] - mid) < 40 && b.y > d[2] - d[4] - 60 && b.y < d[2]);
    assert.ok(p, `${b.id} has its bough`);
  }
  assert.equal(boughs.map((b) => b.side).join(''), 'RLRLLLR');
});

test('Spinach clears every gap and an ordinary jump clears none on the way to the big left bough', () => {
  const plain = flatJump(1).apex;
  const spinach = flatJump(1, { ...NORMAL_BUFF, jump: 4.5, gravity: 0.35, speed: 1.7 }).apex;
  // A bough stood on: from its lowest line to the next one's, by way of any lower bough.
  const boughs = mod.treeBranches().slice(0, mod.CROWN_BRANCH + 1);
  const low = (b) => Math.max(...b.line.map((p) => p[1]));
  assert.ok(mod.GROUND - low(boughs[0]) > plain, 'not from the ground without Spinach');
  let from = mod.GROUND;
  for (const b of boughs) {
    assert.ok(from - b.y > plain && from - b.y < spinach, `${b.id}: ${from - b.y} (${plain} / ${spinach})`);
    from = b.y;
  }
});

test('the Spinach and the quoins are where the recording and the second picture have them', () => {
  assert.deepEqual(mod.spinachSpots().map((s) => [s.count, s.x]), [[3, 817], [1, 1185], [1, 937]]);
  const q = mod.crownQuoins();
  assert.equal(q.length, 9);
  assert.deepEqual(q.map((x) => x.type).sort(), ['currants', 'energy', 'favor', 'favor', 'favor', 'mood', 'time', 'time', 'xp']);
});

test('the climb has no clock: the 2*60 exit delay is "Are you stuck?", and time quoins are study acceleration', () => {
  // high_jump.js 74: instances_create_delayed ... exit_delay: 2*60 (players/inc_instances.js 317-357).
  if (fs.existsSync(path.join(gsjs, 'quests/high_jump.js'))) {
    assert.match(fs.readFileSync(path.join(gsjs, 'quests/high_jump.js'), 'utf8'), /instance_id: 'top_of_tree', x: -315, y: -53, exit_delay: 2\*60\}/);
    // items/quoin.js 202: a time quoin starts skill acceleration; it never touched the instance.
    assert.match(fs.readFileSync(path.join(gsjs, 'items/quoin.js'), 'utf8'), /if \(this\.instanceProps\.type == 'time'\) pc\.skills_start_acceleration\(amount\);/);
  }
  assert.equal(mod.room.durationMs, 0);
  assert.equal(mod.room.exitPromptMs, 120_000);
  assert.equal(mod.EXIT_PROMPT_MS, 120_000);
  assert.equal(mod.CLIMB_MS, undefined);
  const src = fs.readFileSync(path.join(root, 'public/js/quest-rooms/top-of-tree.js'), 'utf8');
  assert.doesNotMatch(src, /ctx\.extend\(|\+20 seconds/);
  // items/quoin.js 159, 236: not counted toward the day's limit, but it still stops there (the quoin stays).
  assert.match(src, /if \(!ctx\.collectQuoin\(q\.type, q\.x, q\.y, \{ uncounted: true \}\)\?\.ok\) continue;/);
});

test('G1148: on an upright phone the tree is in view and the camera stops 53 px under the ground', async () => {
  const { MIN_PACK_HEIGHT, phoneGroundWorldHeight, sceneGroundLine, stageFor } = await import('../public/js/location-view.js?v=8ceb4714');
  const { cameraTargetY, cameraWorldHeightForGround } = await import('../public/js/movement.js?v=701da055');
  // quests/high_jump.js 74: the player is set down at y -53, a floor 53 px over the location's bottom.
  if (fs.existsSync(path.join(gsjs, 'quests/high_jump.js'))) {
    assert.match(fs.readFileSync(path.join(gsjs, 'quests/high_jump.js'), 'utf8'), /instance_id: 'top_of_tree', x: -315, y: -53,/);
  }
  assert.equal(mod.GROUND_BELOW, 53);
  const src = fs.readFileSync(path.join(root, 'public/js/quest-rooms/top-of-tree.js'), 'utf8');
  assert.match(src, /view\.groundLine = GROUND \+ GROUND_BELOW;/);
  assert.match(src, /spawn: \{ x: spawnX\(ctx\.engine\?\.viewWidth\), y: GROUND \}/);
  // A computer's view: the source spawn, x -315.
  assert.equal(mod.spawnX(1280), 385);
  assert.equal(mod.spawnX(undefined), 385);
  const line = sceneGroundLine({ groundLine: mod.GROUND + mod.GROUND_BELOW, street: null });
  assert.equal(line, mod.GROUND + 53);
  // Upright 384 x 644, the pack row hidden: the canvas ends at the line (it ran 290 px under the feet).
  const stage = stageFor({ width: 384, height: 644, sceneWidth: mod.TREE_W, sceneHeight: mod.TREE_H, phone: true, groundLine: line });
  const world = phoneGroundWorldHeight({ worldHeight: cameraWorldHeightForGround(mod.TREE_H, mod.GROUND, stage.viewH), groundLine: line, floorY: mod.GROUND, scale: stage.scale });
  const camY = cameraTargetY(mod.GROUND, world, stage.viewH, 0.75);
  assert.equal(camY + stage.viewH + MIN_PACK_HEIGHT, line);
  // An upright phone's player arrives at the trunk's foot, clear of the ground Spinach: the trunk is in the view.
  const x = mod.spawnX(stage.viewW);
  assert.equal(x, mod.NARROW_SPAWN_X);
  assert.ok(Math.abs(x - mod.spinachSpots()[0].x) >= 60);
  const inView = (at) => {
    const camX = Math.min(mod.TREE_W - stage.viewW, Math.max(0, at - stage.viewW / 2));
    return mod.TRUNK_X - 44 > camX && mod.TRUNK_X + 44 < camX + stage.viewW;
  };
  assert.ok(inView(x), 'the trunk is in view');
  assert.ok(!inView(mod.SPAWN_X), 'from the source spawn it was not');
});
