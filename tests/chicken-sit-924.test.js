/**
 * #924 (G651, R5): a Chicken sitting on an egg sits and stays put until the hatch, as Glitch.
 *
 * Source: glitch-GameServerJS items/npc_chicken.js incubate 642-650 (apiStopMoving, state 'sit',
 * incubating 1), onLanding 1139-1148 and setMovementLimits 1711-1714 (the same), startMoving
 * 1723-1728 (returns while incubating). npc_chicken.swf sprite 183 'sit' is frames 460-479: 20
 * frames, not a looper, so it holds its sat-down frame; Tiny Speck's OGA npc_chicken__x1_sit is the
 * same 20 frames (740 x 440, 5 x 4 cells of 148 x 110).
 *
 * Before: a street Chicken walked on with an egg under it (game.js only held one a player was at,
 * and then stood it), one of yours walked its yard path, and online the server's hold stopped it
 * standing. Now every mover asks js/chicken-idles.js chickenStillPose first.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CHICKEN_EGG_STATE,
  CHICKEN_IDLE_FRAMES,
  CHICKEN_SIT_SHEET,
  chickenIdleFrame,
  chickenIdleSheet,
  chickenPoseState,
  chickenStillPose,
  chickenWaitPose,
} from '../public/js/chicken-idles.js?v=cdf5ab9c';
import { imageSize } from '../tools/image-size.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const GSJS = join(root, '..', 'glitch-GameServerJS', 'items', 'npc_chicken.js');

describe('the rule (#924)', () => {
  it('on an egg it sits, with or without a player at it', () => {
    assert.equal(CHICKEN_EGG_STATE, 'sit');
    assert.equal(chickenStillPose({ incubating: true }), 'sit', 'nobody at it: it still sits (startMoving returns)');
    assert.equal(chickenStillPose({ incubating: true, waitedOn: true }), 'sit');
    assert.equal(chickenWaitPose({ incubating: true }), 'sit');
  });

  it('otherwise the one rule is the look at a player, or nothing', () => {
    assert.equal(chickenStillPose({}), null, 'free: it walks its own way');
    assert.equal(chickenStillPose({ waitedOn: true }), 'verb');
    assert.equal(chickenStillPose({ waitedOn: true, rooked: true }), '');
    assert.equal(chickenStillPose({ waitedOn: true, sad: true }), '');
    assert.equal(chickenStillPose({ incubating: true, rooked: true }), null, "the Rook's clip and hold, not the sit");
    assert.equal(chickenStillPose({ incubating: true, flying: true }), null, 'in the air it sits on landing');
  });

  it('the sit plays its 20 frames once at 30 fps and holds the last', () => {
    assert.equal(CHICKEN_IDLE_FRAMES.sit, 20);
    assert.equal(chickenPoseState('sit'), 'sit');
    assert.equal(chickenIdleFrame('sit', 0), 0);
    assert.equal(chickenIdleFrame('sit', 60000), 19);
  });
});

describe('the sit sheet', () => {
  it("is Tiny Speck's OGA sit, whole: 740 x 440, 5 x 4 cells of 148 x 110, with its 3x twin", () => {
    const def = chickenIdleSheet('sit');
    assert.ok(def, 'no sit sheet');
    assert.equal(def, CHICKEN_SIT_SHEET);
    const file = join(root, 'public', def.path);
    assert.ok(existsSync(file), def.path);
    const { w, h } = imageSize(file);
    assert.deepEqual([w, h], [740, 440]);
    assert.equal(def.cols * def.fw, w);
    assert.equal(Math.ceil(def.frames / def.cols) * def.fh, h);
    assert.equal(def.plays, 20);
    assert.deepEqual([...def.cell], [148, 110]);
    assert.deepEqual([...def.at], [0, 0]);
    assert.equal(def.loop, false);
    assert.equal(def.seq, undefined, 'every frame its own cell');
    const twin = join(root, 'public', def.path.replace(/\.webp$/, '@3x.webp'));
    assert.ok(existsSync(twin));
    const t3 = imageSize(twin);
    assert.deepEqual([t3.w, t3.h], [w * 3, h * 3]);
    assert.ok(read('public/js/sprite-hires.js').includes(`["${def.path}", "${def.path.replace(/\.webp$/, '@3x.webp')}"]`));
  });
});

describe('every mover asks the one rule (R5)', () => {
  it('a street Chicken (game.js): on an egg, nobody at it, it sits and does not walk', () => {
    const game = read('public/game.js');
    const loop = game.slice(game.indexOf('for (const c of chickens) {'), game.indexOf('for (const q of quoins) {'));
    assert.match(loop, /const at = waitedOn \? \(menuTarget\?\.sprite === c \? menuTarget : currentAction\.target\) : c\._chickenTarget;/);
    assert.match(loop, /if \(waitedOn \|\| incubating\) \{\s+const pose = chickenStillPose\(/);
    // Before the shared path, the pauses and the walk.
    assert.ok(loop.indexOf('chickenStillPose(') < loop.indexOf('c._path?.(dt)'));
    assert.ok(loop.indexOf('chickenStillPose(') < loop.indexOf('c.x += c.vx * dt;'));
    assert.match(game, /spr\._chickenTarget = register\(\{\s+classId: 'npc_chicken',/);
  });

  it('one of yours, one in a yard you visit, one on the shared path: the same rule', () => {
    const own = read('public/js/features/animal-husbandry-feature.js');
    assert.match(own, /const held = acting \|\| oneShot \|\| Boolean\(spr\._butterflyCare\) \|\| still != null;/);
    assert.match(own, /yardChickenPose\(engine\.PIXI, engine\.textures, spr, at, still\)/);
    const visit = read('public/js/features/yard-verbs-mp-feature.js');
    assert.match(visit, /const held = acting \|\| oneShot \|\| still != null;/);
    assert.match(visit, /yardChickenPose\(engine\.PIXI, engine\.textures, spr, at, still\)/);
    const online = read('public/js/features/street-objects-feature.js');
    assert.match(online, /chickenStillPose\(\{ waitedOn: held, incubating: Boolean\(t\.state\?\.incubatingEgg\) \}\)/);
    for (const src of [read('public/game.js'), own, visit, online]) assert.doesNotMatch(src, /incubatingEgg \? 'stand'/);
  });
});

describe('the source', { skip: existsSync(GSJS) ? false : 'clone tinyspeck/glitch-GameServerJS beside the repo' }, () => {
  it("incubate stops it and sets 'sit'; startMoving refuses while it incubates", () => {
    const src = readFileSync(GSJS, 'utf8');
    assert.match(src, /if\(!this\['!is_flying'\]\) \{\s+this\.apiStopMoving\(\);\s+this\.state = 'sit';\s+this\.incubating = 1;/);
    assert.match(src, /function startMoving\(\)\{ \/\/ defined by npc_chicken\s+\/\/ Don't move if we're incubating\s+if\(this\.incubating\) \{/);
  });
});
