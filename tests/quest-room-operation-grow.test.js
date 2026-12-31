/**
 * Operation: Grow (quests/where_the_blue_grew.js): public/js/quest-rooms/operation-grow.js, measured from the players'
 * pictures (operation-grow-art.js). Run: node --test tests/quest-room-operation-grow.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as mod from '../public/js/quest-rooms/operation-grow.js?v=f0910797';
import * as scene from '../public/js/operation-grow-scene.js?v=30850986';
import { stageFor, VIEW_HOLD_H } from '../public/js/location-view.js?v=5a99fc17';
import { LAYOUT } from '../public/js/quest-rooms/operation-grow-art.js?v=35041766';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const GS = join(root, '../glitch-GameServerJS');
const src = (f) => readFileSync(join(root, 'public/js', f), 'utf8');
const pieces = (layout) => layout.layers.flatMap((l) => l.decos);

/** What the camera is told of the room: its shortest and narrowest layer (location-view.js sceneViewCap), never just its own size. */
const sized = LAYOUT.layers.map((l) => l.size).filter(Boolean);
const SCENE = { sceneWidth: Math.min(mod.W, ...sized.map((s) => s[0])), sceneHeight: Math.min(mod.H, ...sized.map((s) => s[1])) };

describe('Operation: Grow source facts', () => {
  it('keeps the 5-minute exit prompt and the leave flag', () => {
    assert.equal(mod.room.id, 'operation_grow');
    assert.equal(mod.EXIT_PROMPT_MS, 5 * 60 * 1000);
    assert.equal(mod.room.durationMs, 0);
    assert.equal(mod.room.exitPromptMs, mod.EXIT_PROMPT_MS);
    assert.deepEqual(mod.room.onLeave(), { leaveFlag: 'leave' });
    const file = join(GS, 'quests/where_the_blue_grew.js');
    if (existsSync(file)) {
      const quest = readFileSync(file, 'utf8');
      assert.match(quest, /questInstanceLocation\(pc, 'operation_grow', -957, -138, 5\*60/);
      assert.match(quest, /"name"\t\t: "solved_puzzle"/);
      assert.match(quest, /this\.set_flag\(pc, 'leave'\)/);
    }
  });

  it('starts you where the quest does: 957 left of the middle, in front of the carving, on the tunnel floor', () => {
    assert.equal(mod.SPAWN.x, mod.W / 2 - 957);
    assert.ok(Math.abs(mod.H - 138 - mod.SPAWN.y) < 12, 'the drop from 138 up to the floor');
    assert.equal(mod.floorAt(mod.SPAWN.x), mod.SPAWN.y);
  });
});

describe('Operation: Grow puzzle', () => {
  it('a knock adds a segment, and a stalk of five goes back to one', () => {
    assert.deepEqual(mod.startState(), [1, 3, 1]);
    assert.deepEqual(mod.knock([1, 3, 1], 0), [2, 3, 1]);
    assert.deepEqual(mod.knock([1, 5, 1], 1), [1, 1, 1]);
    let s = mod.startState();
    for (let k = 0; k < mod.HEIGHTS; k++) s = mod.knock(s, 2);
    assert.deepEqual(s, mod.startState(), 'no way to lock yourself out');
  });

  it('opens on the carving, 4, 2 and 2, with the green stalk grown to 3', () => {
    assert.deepEqual([...mod.TARGET_HEIGHTS], [4, 2, 2]);
    assert.equal(mod.solved(mod.startState()), false);
    assert.equal(mod.matched(mod.startState()), 0);
    let s = mod.startState();
    for (const i of mod.fewestKnocks()) {
      assert.equal(mod.solved(s), false);
      s = mod.knock(s, i);
    }
    assert.ok(mod.solved(s));
    assert.deepEqual(mod.GREEN, { start: 1, grown: 3 });
  });

  it('the carving on the wall is those stalks: as many plants2 as the answer has segments', () => {
    const carved = pieces(LAYOUT).filter(([n, x, y]) => n === scene.SEGMENT.sprite && x < 480 && y > 1080);
    assert.equal(carved.length, 4 + 2 + 2 + 3);
  });
});

describe('Operation: Grow geometry', () => {
  it('one walk line from wall to wall, with no gap and no step', () => {
    const p = mod.growPlatforms();
    assert.equal(p[0].x1, 0);
    assert.equal(p.at(-1).x2, mod.W);
    for (let i = 1; i < p.length; i++) assert.deepEqual([p[i].x1, p[i].y1], [p[i - 1].x2, p[i - 1].y2]);
    for (const { x1, y1, x2, y2 } of p) assert.ok(Math.abs(y2 - y1) / (x2 - x1) < 0.35, 'walkable');
  });

  it('a jump under a pot knocks it, walking under it or jumping beside it does not', () => {
    assert.equal(mod.room.clientJump, true, "Glitch's own jump, 142 px");
    mod.POTS.forEach((pot, i) => {
      const floor = mod.floorAt(pot.x);
      assert.equal(mod.potAt(pot.x, floor - 125), i);
      assert.equal(mod.potAt(pot.x, floor), -1);
      assert.equal(mod.potAt(pot.x - 120, floor - 142), -1);
      // The head of an avatar 112 px tall is in the pot when it counts.
      assert.ok(floor - mod.KNOCK_RISE - 112 <= pot.rim + 2);
      // Straight under its own stalk.
      assert.ok(Math.abs(pot.x - scene.STALKS[i].x) < 12);
    });
  });

  it('#2198: a computer stands back past the usual hold too, and only for a room that asks', () => {
    for (const [width, height] of [[1280, 720], [1390, 832], [1920, 1080]]) {
      const args = { width, height, packReserve: 112, ...SCENE, zoom: 0, fitViewH: mod.FIT_VIEW_H };
      const usual = stageFor(args);
      const whole = stageFor({ ...args, fitWhole: true });
      assert.ok(usual.viewH <= VIEW_HOLD_H);
      assert.ok(whole.viewH > VIEW_HOLD_H && whole.viewH <= mod.H, `${width}x${height}: ${whole.viewH}`);
      assert.ok(whole.scale < usual.scale);
      assert.deepEqual(stageFor({ ...args, fitWhole: false }), usual);
    }
    assert.match(readFileSync(join(root, 'public/game.js'), 'utf8'), /fitWhole: bgLayer\?\.fitWhole === true,/);
  });

  it('#2198: an upright phone stands back far enough to see the stalks you grow, and only this room asks', () => {
    // The tallest stalk of the answer, four segments, with the tip of its last.
    const top = Math.min(...mod.TARGET_HEIGHTS.map((n, i) => scene.segmentsOf(scene.STALKS[i])[n - 1][1])) - scene.SEGMENT.h * 0.7;
    for (const [width, height] of [[384, 741], [390, 844], [360, 640], [430, 932]]) {
      const args = { width, height, phone: true, ...SCENE };
      const stage = stageFor({ ...args, wholeViewH: mod.PHONE_VIEW_H });
      // The stick, Act, Jump and the pack take about 270 px under the feet, the top bar and the quest's pill about 85 over.
      assert.ok((height - 270 - 85) / stage.scale > mod.FLOOR - top, `${width} x ${height}: ${stage.scale}`);
      assert.ok(stage.cssHeight <= height + 1 && stage.viewW <= mod.W);
      assert.deepEqual(stageFor({ ...args, wholeViewH: undefined }), stageFor(args));
      assert.ok(stageFor(args).scale > stage.scale);
    }
    assert.match(readFileSync(join(root, 'public/game.js'), 'utf8'), /wholeViewH: bgLayer\?\.phoneWholeViewH,/);
  });

  it('on foot from the start to the way out once the trunk is gone, no jump asked', () => {
    assert.ok(mod.SPAWN.x < mod.TRUNK.x && mod.EXIT.x > mod.TRUNK.x);
    assert.equal(mod.floorAt(mod.EXIT.x), mod.EXIT.y);
    assert.deepEqual(mod.growBarriers(true), []);
    for (let x = 0; x < mod.W - 10; x += 10) assert.ok(Math.abs(mod.floorAt(x + 10) - mod.floorAt(x)) <= 4, `a step at ${x}`);
  });

  it('matching the carving takes the trunk out of the walls the avatar steps against (the street\'s)', () => {
    class Graphics { constructor() { this.position = { set() {} }; } rect() { return this; } fill() { return this; } }
    const walls = mod.growBarriers(false);
    const ctx = {
      PIXI: { Graphics }, kit: { label: () => ({}) }, register: () => ({}), data: {},
      engine: { street: { barriers: walls }, param: (k) => (k === 'growstate' ? '422' : null) },
    };
    mod.room.enter(ctx);
    assert.deepEqual(walls, []);
    assert.equal(ctx.data.phase, 'solved');
  });

  it('the trunk under the green stalk shuts the tunnel until the carving is matched', () => {
    const [wall] = mod.growBarriers(false);
    assert.equal(wall.id, 'og_trunk');
    assert.ok(wall.x > mod.POTS[2].x + 60 && wall.x < scene.STALKS[3].x && mod.EXIT.x > wall.x);
    assert.ok(wall.y < mod.FLOOR - 142 - 112 && wall.y + wall.h > mod.FAR_FLOOR);
    assert.deepEqual(mod.growBarriers(true), []);
  });
});

describe('Operation: Grow is built of Tiny Speck\'s own pieces', () => {
  it('every piece is shipped art, and nothing is drawn', () => {
    const all = pieces(scene.growLayout());
    assert.ok(all.length > 100, `${all.length} pieces`);
    for (const [name] of all) assert.ok(existsSync(join(root, 'public/assets/decos/groddle', `${name}.webp`)), name);
    assert.doesNotMatch(src('operation-grow-scene.js'), /new PIXI|Graphics|kit\./);
    assert.deepEqual(LAYOUT.size, [mod.W, mod.H]);
  });

  it('dark is one shade before everything but the stalks', () => {
    const { layers } = scene.growLayout();
    const dark = layers.findIndex((l) => l.decos.some((d) => String(d[7]).startsWith('dark')));
    assert.ok(dark > 0 && layers[dark].front);
    // BEFORE against AFTER: solid black over the field, then thinning to about a quarter at the room's foot.
    assert.deepEqual(layers[dark].decos.map((d) => [d[0], d[7]]), [['sky_square_black', 'dark_0'], ['top_gradient_et1', 'dark_1']]);
    assert.ok(layers[dark].decos.every((d) => d[1] === mod.W / 2 && d[3] >= mod.W));
    assert.equal(layers.length, dark + 3);
    for (const l of layers.slice(dark + 1)) for (const d of l.decos) assert.match(d[7], /^stalk_\d_\d$/);
  });

  it('each stalk is one piece stacked, foot on tip', () => {
    for (const s of scene.STALKS) {
      const seg = scene.segmentsOf(s);
      assert.equal(seg.length, mod.HEIGHTS);
      assert.deepEqual(seg[0].slice(0, 2), [s.x, s.y]);
      for (let i = 1; i < seg.length; i++) assert.ok(Math.abs(Math.hypot(seg[i][0] - seg[i - 1][0], seg[i][1] - seg[i - 1][1]) - scene.SEGMENT.step) < 0.01);
    }
  });

  it('the trunk is five pieces standing between the pots and the way out, behind the tunnel roof, in front of the floor and the lip', () => {
    const all = pieces(LAYOUT);
    const at = (id) => all.findIndex((d) => d[7] === id);
    const trunk = all.filter((d) => String(d[7]).startsWith('pillar'));
    assert.equal(trunk.length, 5);
    for (const d of trunk) assert.ok(d[1] > mod.POTS[2].x + 60 && d[1] < mod.EXIT.x, d[0]);
    // The roof's lumps and the roots are before and behind it as in the dark picture: its top is hidden.
    const roof = all.findIndex((d, i) => i > at('pillar_1') && d[2] > 1000 && d[2] < 1130 && d[1] > 1400 && d[1] < 1800);
    assert.ok(roof > at('pillar_1'), 'a roof piece in front of the trunk');
    assert.ok(all.findLastIndex((d) => d[0].startsWith('treetop_noflowers') && d[2] > 1300) < at('pillar_2'), 'roots behind the trunk');
    // The ceiling's lip hides the pots' tops and runs behind the trunk, whose foot is behind the rim of the ground in front.
    const lip = all.findIndex((d) => d[0] === 'midground' && d[5] === 180);
    assert.ok(all.findLastIndex((d) => String(d[7]).startsWith('pot_')) < lip && lip < at('pillar_0'), 'pots, lip, trunk');
    assert.ok(all.findIndex((d, i) => i > at('pillar_4') && d[0] === 'front_ground_3') > 0, 'the rim in front of its foot');
  });

  it('the sky and its clouds are far layers of their own size, behind everything, covering their layer', () => {
    const far = LAYOUT.layers.slice(0, 3);
    assert.deepEqual(far.map((l) => l.decos.map((d) => d[0]).join()), ['mask_white', 'object_floor_fade', 'clouds9,clouds3']);
    const [lw, lh] = far[0].size;
    assert.ok(far.every((l) => l.size[0] === lw && l.size[1] === lh) && lw < mod.W && lh < mod.H);
    // Past the sky only the far bottletrees, the hive and the far trees have a size: the picture stretched them across alone.
    const FAR = new Set(['background_bottletree_silhouette', 'backhill3_blue', 'bg2_tree1', 'bg2_tree2']);
    for (const l of LAYOUT.layers.slice(3).filter((q) => q.size)) {
      assert.ok(l.decos.every((d) => FAR.has(d[0])) && l.size[1] === mod.H && l.size[0] < mod.W && l.size[0] > 2400, String(l.size));
    }
    for (const d of [far[0].decos[0], far[1].decos[0]]) {
      assert.ok(d[1] - d[3] / 2 <= 0 && d[1] + d[3] / 2 >= lw, 'full width');
      assert.ok(d[2] >= lh, 'to the foot');
    }
    // The flat colour covers the layer; the glow over it starts where the 850 px layer began, 600 further down now.
    assert.ok(far[0].decos[0][2] - far[0].decos[0][4] <= 0, 'full height');
    assert.ok(lh >= mod.PHONE_VIEW_H && lh >= mod.FIT_VIEW_H, 'no far layer holds the camera closer than the room asks');
    // What hangs under the floor stays behind the mirrored ground (132 px under the view, 40 of padding, and the room's own more).
    assert.ok(far[1].decos[0][2] - lh < 132 + 40 + scene.GROUND_MORE, 'the glow never shows under the ground');
  });

  it('from the tunnel the upper cloud streak shows just above the far hills', () => {
    // The player never leaves the tunnel, so the camera stays at its lowest, where street-render puts a far layer's foot on the
    // room's (parallaxSlideToY): at 1280 x 800 only the band just above the far hills (the ridge's top near y 759) shows sky.
    const [, lh] = LAYOUT.layers[0].size;
    const streak = LAYOUT.layers[2].decos.find((d) => d[0] === 'clouds3');
    const foot = mod.H - lh + streak[2];
    assert.ok(foot > 725 && foot <= 759, `foot ${foot}`);
    assert.ok(foot - streak[4] < 700, 'its body above the hills');
  });

  it('each stalk stands in its planting patch, as in the pictures', () => {
    const patches = pieces(LAYOUT).filter((d) => d[0] === 'patch');
    assert.equal(patches.length, scene.STALKS.length);
    scene.STALKS.forEach((s) => assert.ok(patches.some((d) => Math.abs(d[1] - s.x) < 8 && d[2] > s.y && d[2] - d[4] < s.y), `patch under ${s.x}`));
  });

  it('names the pieces the room moves', () => {
    const ids = pieces(LAYOUT).map((d) => d[7]).filter(Boolean);
    for (const want of ['dark', 'pot_0', 'pot_1', 'pot_2', 'pillar']) assert.ok(ids.some((id) => id.startsWith(want)), want);
    assert.equal(new Set(ids).size, ids.length);
  });
});
