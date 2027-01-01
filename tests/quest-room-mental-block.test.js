/**
 * Mental Block (public/js/quest-rooms/mental-block.js): source constants
 * from quests/mental_block*.js, the block rules from the footage billboards,
 * the levels as the players' pictures show them (mackenzie's and cleops'), and
 * every station solvable (and not without blocks) for Glitch's jump.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

import {
  BLOCK_ART_W,
  BLOCK_DECOS,
  CELL,
  CRIMSON_WASH,
  END_DOOR,
  EVAL_CURRANTS,
  EXIT_PROMPT_MS,
  GRADES,
  LEVELS,
  MAX_STACK,
  MENTAL_BLOCK_FACTS,
  PROMPT_AGAIN_MS,
  REACH,
  STEP,
  STUCK_TEXT,
  canClimb,
  columnPlatforms,
  columnTop,
  columnsAfter,
  dropOnto,
  gradeFor,
  levelGeometry,
  levelLadders,
  lineYAt,
  movesBetween,
  room,
  solidRects,
  solvingPlans,
  staticPlatforms,
} from '../public/js/quest-rooms/mental-block.js?v=fb428abc';
import { LAYOUT as MB1_LAYOUT } from '../public/js/quest-rooms/mental-block-art.js?v=fe54a92d';
import { LAYOUT as MB2_LAYOUT } from '../public/js/quest-rooms/mental-block-2-art.js?v=3db30074';
import { NORMAL_BUFF, jumpApex } from '../public/js/avatar-step.js?v=69c3b8bb';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const GS = join(homedir(), 'Documents/glitch-audit/glitch-GameServerJS');
const read = (p) => readFileSync(join(GS, p), 'utf8');
// Glitch's own jump (the room's clientJump; the quest asks for High Jumper II): about 142 px.
const JUMP_PEAK = jumpApex(1, NORMAL_BUFF);

describe('Mental Block source', () => {
  it('keeps the exit-delay prompt, flags and stages', () => {
    assert.equal(EXIT_PROMPT_MS, 300_000);
    assert.equal(PROMPT_AGAIN_MS, 120_000);
    assert.equal(STUCK_TEXT, 'Are you stuck? Do you want to leave this place?');
    assert.equal(room.id, 'mental_block');
    assert.equal(room.durationMs, 0, 'the exit delay is a prompt, not a clock');
    assert.deepEqual(room.onLeave(), { leaveFlag: 'leave' });
    assert.equal(room.firstStage('mental_block'), 'mb1');
    assert.equal(room.firstStage('mental_block_rem'), 'mb1');
    assert.equal(room.firstStage('mental_block_2'), 'mb2');
    if (!existsSync(GS)) return;
    for (const q of ['mental_block', 'mental_block_2', 'mental_block_rem']) {
      const src = read(`quests/${q}.js`);
      assert.match(src, /5\*60/);
      assert.match(src, /"name"\s*:\s*"solved_puzzle"/);
      assert.match(src, /this\.set_flag\(pc, 'leave'\)/);
    }
    const inst = read('players/inc_instances.js');
    assert.match(inst, /Are you stuck\? Do you want to leave this place\?/);
    assert.match(inst, /instances_schedule_exit_prompt\(details\.instance_id, 2\*60\)/);
    // The reminisce rides the Play Cube, an hour after part 1.
    assert.match(read('items/play_cube.js'), /'mental_block_rem'/);
    assert.match(read('quests/mental_block_rem.js'), /time\(\) - part1\.ts_done < 60\*60/);
  });

  it('ships its button and teleporter art', () => {
    for (const f of ['wall_button_lockOut.webp', 'wall_button_lockIn.webp', 'Teleporter_Base.webp', 'Teleporter_Beam.webp']) {
      assert.ok(existsSync(join(root, 'public/assets/sprites/quest-rooms/mental_block', f)), f);
    }
    assert.ok(existsSync(join(root, 'public', room.icon)));
  });
});

describe('Mental Block block rules', () => {
  it('stacks blue on anything and red only on red, crushing the blue run', () => {
    assert.deepEqual(dropOnto([], 'b'), { stack: ['b'], crushed: 0 });
    assert.deepEqual(dropOnto(['r'], 'b'), { stack: ['r', 'b'], crushed: 0 });
    assert.deepEqual(dropOnto(['r'], 'r'), { stack: ['r', 'r'], crushed: 0 });
    // CAUTION board: red blocks destroy blue blocks below it.
    assert.deepEqual(dropOnto(['b', 'b'], 'r'), { stack: ['r'], crushed: 2 });
    assert.deepEqual(dropOnto(['r', 'b', 'b'], 'r'), { stack: ['r', 'r'], crushed: 2 });
    assert.deepEqual(dropOnto(['b', 'r', 'b'], 'r'), { stack: ['b', 'r', 'r'], crushed: 1 });
  });

  it('moves the tube one stop at a time, wrapping', () => {
    assert.equal(movesBetween(0, 3, 4), 3);
    assert.equal(movesBetween(3, 0, 4), 1);
    assert.equal(movesBetween(2, 2, 3), 0);
  });

  it('rates Mental Block 2 stations with the footage grades', () => {
    assert.equal(EVAL_CURRANTS, 4);
    assert.deepEqual(GRADES, ["You've got Brains", 'Normal', 'Adequate']);
    assert.equal(gradeFor(0), "You've got Brains");
    assert.equal(gradeFor(1), 'Normal');
    assert.equal(gradeFor(3), 'Adequate');
  });
});

describe('Mental Block stations (footage)', () => {
  it('keeps the designer runs: block orders and tube stops', () => {
    const q = (stage) => LEVELS[stage].sections.map((s) => s.queue);
    assert.deepEqual(q('mb1'), ['bbb', 'bbbr', 'bbbrbbr']);
    assert.deepEqual(q('mb2'), ['bbrbr', 'bbrbbrrbb', 'rbbbrbbr']);
    const stops = (stage) => LEVELS[stage].sections.map((s) => s.positions.length);
    assert.deepEqual(stops('mb1'), [2, 3, 4]);
    assert.deepEqual(stops('mb2'), [3, 4, 4]);
    const ledges = (stage) => levelGeometry(stage).sections.map((s) => s.cliff.h);
    assert.deepEqual(ledges('mb1'), [3, 4, 5]);
    assert.deepEqual(ledges('mb2'), [4, 4, 4]);
    // Mental Block 2's last station starts its tube at the first stop (cleops, Mental Block 2 3).
    assert.deepEqual(LEVELS.mb2.sections.map((s) => s.tubeStart), [0, 0, 0]);
  });

  it("two blocks are a hop and three are not, for Glitch's jump", () => {
    assert.ok(JUMP_PEAK > 2 * STEP + 20, `${JUMP_PEAK} clears two blocks`);
    assert.ok(JUMP_PEAK < 3 * STEP - 20, `${JUMP_PEAK} never clears three`);
    assert.ok(REACH.rise >= 2 * STEP && REACH.rise < 3 * STEP);
    assert.equal(room.clientJump, true);
  });

  for (const stage of ['mb1', 'mb2']) {
    const geo = levelGeometry(stage);
    for (const s of geo.sections) {
      it(`${stage} station ${s.i + 1}: the designer's plan climbs, bare shelves do not`, () => {
        assert.equal(s.plan.length, s.queue.length, 'the footage run uses every block');
        assert.ok(canClimb(s, columnsAfter(s, s.plan)), 'designer plan reaches the ledge');
        assert.equal(canClimb(s, s.positions.map(() => [])), false, 'no blocks, no way up');
        for (const stack of columnsAfter(s, s.plan)) assert.ok(stack.length <= MAX_STACK);
      });
    }
  }

  it('Mental Block 1 stations need blocks, and never the footage\'s failed tries', () => {
    const geo = levelGeometry('mb1');
    const min = geo.sections.map((s) => Math.min(...solvingPlans(s).map((p) => p.length)));
    assert.deepEqual(min, [2, 3, 3]);
    // The first try in the footage (two left, one right) does not reach.
    assert.equal(canClimb(geo.sections[0], columnsAfter(geo.sections[0], [0, 0, 1])), false);
    // Blues stacked by the ledge with the red on top are crushed back to one red.
    assert.equal(canClimb(geo.sections[1], columnsAfter(geo.sections[1], [2, 2, 2, 2])), false);
  });

  it('Mental Block 2 station 1 always needs three blues by the ledge', () => {
    const s = levelGeometry('mb2').sections[0];
    const ends = solvingPlans(s).map((p) => columnsAfter(s, p).map((c) => c.join('')).join('|'));
    assert.ok(ends.includes('r|r|bbb'), 'the solved picture\'s columns');
    for (const e of ends) assert.match(e, /\|bbb$/);
    // The footage's first try (reds left and right, blues between) climbs nowhere.
    assert.equal(canClimb(s, columnsAfter(s, [1, 1, 0, 1, 2])), false);
    const last = levelGeometry('mb2').sections[2];
    assert.equal(Math.min(...solvingPlans(last).map((p) => p.length)), 2);
  });
});

describe('Mental Block geometry (the pictures)', () => {
  for (const stage of ['mb1', 'mb2']) {
    const geo = levelGeometry(stage);
    it(`${stage}: stations sit in order inside the room, at the picture's size`, () => {
      const layout = stage === 'mb2' ? MB2_LAYOUT : MB1_LAYOUT;
      assert.deepEqual(layout.size, [geo.W, geo.H]);
      let prevEnd = 0;
      for (const s of geo.sections) {
        assert.ok(s.corridor.x1 > prevEnd, 'ground before the shaft');
        assert.ok(s.positions.every((x, k) => k === 0 || x - s.positions[k - 1] >= CELL + 40), 'columns never touch');
        assert.ok(s.positions[s.positions.length - 1] + CELL / 2 <= s.cliff.x, 'last column clears the ledge');
        for (const so of s.solids) {
          for (const x of s.positions) {
            const lip = so.ladder ? so.ladder.x + 22 : so.x2;
            assert.ok(x + CELL / 2 <= so.x1 || x - CELL / 2 >= lip || so.kind === 'pedestal', `column ${x} clear of ${so.kind}`);
          }
        }
        // Buttons in the corridor, between the ladder and the pillar; the Limit box past the pillar.
        for (const b of Object.values(s.buttons)) assert.ok(b.x > s.x0 + 20 && b.x < s.pillar[0] && b.y > s.ceilY && b.y < s.corrY, JSON.stringify(b));
        assert.ok(s.limit.box[0] - s.limit.box[2] / 2 >= s.pillar[0] - 10 && s.limit.box[0] + s.limit.box[2] / 2 <= s.cliff.x + 4);
        // The tube's mouth over every stop, a block clear of the tallest column the plan builds.
        const cols = columnsAfter(s, s.plan);
        cols.forEach((c, p) => assert.ok(columnTop(s, p, c) - STEP > s.mouthY, `stop ${p}`));
        prevEnd = s.cliff.end;
      }
      assert.ok(geo.W > (geo.end.padX || geo.end.x) + 40);
      const ladders = levelLadders(geo).filter((l) => l.kind === 'corridor');
      assert.equal(ladders.length, geo.sections.length);
      ladders.forEach((l, i) => assert.equal(l.yBot, geo.sections[i].corrY));
    });

    it(`${stage}: the corridor fits the avatar and its ceiling stops a jump short of the shelf`, () => {
      for (const s of geo.sections) {
        assert.ok(s.corrY - s.ceilY >= 90, 'the pictures\' corridors');
        assert.ok(s.corrY - JUMP_PEAK < s.shelfY + 140, 'a jump in the corridor meets the ceiling');
      }
    });

    it(`${stage}: walk lines and walls are well formed`, () => {
      const plats = staticPlatforms(geo);
      const tops0 = plats.filter((p) => /plateau|slab|solid|endledge/.test(p.id));
      for (const p of plats) assert.ok(p.x2 > p.x1 && Number.isFinite(p.y1 + p.y2), p.id);
      assert.equal(new Set(plats.map((p) => p.id)).size, plats.length);
      const cols = geo.sections.map((s) => columnsAfter(s, s.plan));
      const tops = columnPlatforms(geo, cols);
      const rects = solidRects(geo, cols).filter((r) => r.kind === 'column');
      assert.equal(tops.length, rects.length);
      for (const r of rects) {
        const s = geo.sections[r.section];
        assert.equal(r.yTop, columnTop(s, r.pos, cols[r.section][r.pos]));
      }
      // Feet on a ledge, a slab, a tower or a column top are never inside the level's solids (no push off a lip).
      const solids = solidRects(geo, cols);
      for (const p of [...tops0, ...tops]) {
        for (let x = p.x1; x <= p.x2; x += 4) {
          const y = p.y1 + ((p.y2 - p.y1) * (x - p.x1)) / (p.x2 - p.x1);
          const inside = solids.find((r) => r.kind !== 'column' && y > r.yTop + 2 && y - 70 < r.yBot && x > r.x1 - 14 && x < r.x2 + 14);
          assert.ok(!inside, `${p.id} at ${x},${Math.round(y)} in ${JSON.stringify(inside)}`);
        }
      }
    });
  }

  it('the teleporter ledge and the drop quoins sit where a walk off the edge passes', () => {
    const geo = levelGeometry('mb1');
    const { end } = geo;
    assert.ok(end.floorY - end.ledgeY > 1.5 * JUMP_PEAK, 'the door ledge is out of jumping reach');
    assert.equal(end.quoins.length, 3);
    for (const q of end.quoins) assert.ok(q.x > end.edge && q.x < geo.hanging[0][0] - 14 && q.y < end.floorY);
    // Every station's quoins float above its own shelf.
    for (const s of geo.sections) for (const q of s.quoins) assert.ok(q.y < s.shelfY);
  });

  it('the walk lines are the pictures\' lit tops', () => {
    // mackenzie's Mental Block: the first ledge's top 20 px past the cliff, the shelves, the corridor floor.
    const [s1] = levelGeometry('mb1').sections;
    assert.ok(Math.abs(lineYAt(s1.plateau, 1131) - 231) <= 2);
    assert.deepEqual([s1.shelfY, s1.corrY], [404, 547]);
    assert.deepEqual(levelGeometry('mb2').sections.map((s) => [s.shelfY, s.corrY]), [[592, 761], [592, 761], [592, 761]]);
  });
});

describe('Mental Block art (G962)', () => {
  const src = readFileSync(join(root, 'public/js/quest-rooms/mental-block.js'), 'utf8');
  const decos = join(root, 'public/assets/decos/groddle');

  it('draws the level from Tiny Speck decos where the pictures have them, not vectors', () => {
    assert.doesNotMatch(src, /function drawTube|function drawBlock|drawTube\(|drawBlock\(/, 'the code-drawn tube and blocks are gone');
    assert.doesNotMatch(src, /door_asset_gray/, 'the tinted grey door stand-in is gone');
    assert.doesNotMatch(src, /function terrain|function billboard|drawLadder|function drawArrow/, 'the drawn ground, boards, ladders and arrows are gone');
    for (const n of ['newxpblack_tube_metal_01a_front', 'newxpblack_tube_metal_01a_back', BLOCK_DECOS.b, BLOCK_DECOS.r, END_DOOR, 'groddle_arrow_2', 'groddle_light_pool']) {
      assert.ok(existsSync(join(decos, `${n}.webp`)), n);
    }
    // The layouts name what the room moves and hides: each tube, its arrows and floor light, each Limit box, the door.
    for (const [stage, layout] of [['mb1', MB1_LAYOUT], ['mb2', MB2_LAYOUT]]) {
      const ids = new Map(layout.layers.flatMap((l) => l.decos).filter((d) => d[7]).map((d) => [d[7], d[0]]));
      levelGeometry(stage).sections.forEach((s, i) => {
        assert.equal(ids.get(`tube${i}`), 'newxpblack_tube_metal_01a_front');
        assert.equal(ids.get(`tubeb${i}`), 'newxpblack_tube_metal_01a_back');
        assert.equal(ids.get(`pool${i}`), 'groddle_light_pool');
        assert.equal(ids.get(`box${i}`), 'frame_cutout');
        s.positions.forEach((_, p) => assert.equal(ids.get(`arrow${i}_${p}`), 'groddle_arrow_2', `arrow${i}_${p}`));
      });
      assert.equal(ids.get('door'), END_DOOR);
    }
    assert.equal(BLOCK_DECOS.b, 'block_lightblue');
    assert.equal(BLOCK_DECOS.r, 'block_red');
    assert.equal(END_DOOR, 'door_asset_striped_01a_newxpblack');
  });

  it('sizes the art to the snaps and washes block_red crimson', () => {
    // cleops' solved pictures: a block 72 px wide steps 55 px up a stack.
    assert.equal(BLOCK_ART_W, 72);
    assert.equal(STEP, 55);
    const wash = ([r, g, b]) => [0, 1, 2].map((row) => CRIMSON_WASH.slice(row * 5, row * 5 + 3).reduce((t, m, i) => t + m * [r, g, b][i], 0));
    const [r, g, b] = wash([224, 94, 0]);
    assert.ok(r > 170 && r < 210 && g > 50 && g < 80 && b > 55 && b < 85, `crimson, not orange: ${[r, g, b].map(Math.round)}`);
  });

  it('records the rendered door as a Tiny Speck CC0 deco with its SWF', () => {
    const rec = JSON.parse(readFileSync(join(root, 'tools/deco-pipeline/recovered.json'), 'utf8')).decos[END_DOOR];
    assert.ok(rec, 'door_asset_striped_01a_newxpblack is in recovered.json');
    assert.match(rec.swf, /newxp_cloud\.swf#door_asset_striped_01a_newxpblack/);
    assert.match(rec.scene, /Mental Block/);
    const manifest = JSON.parse(readFileSync(join(root, 'public/assets/decos/manifest.json'), 'utf8'));
    assert.ok(manifest.includes(END_DOOR));
  });
});

describe('Mental Block autoplay plays the puzzle (G971)', () => {
  /** Build, enter and play a level on the fake clock; the room ticks while the autoplay waits. */
  async function play(stage, mode, params = {}) {
    const { fakeClock, fakeRoomCtx } = await import('./room-autoplay-harness.js');
    const { playRoomAutoplay } = await import('../public/js/autoplay-log.js?v=55bb4823');
    const clock = fakeClock().install();
    try {
      const ctx = fakeRoomCtx(room, { clock, stage, params });
      ctx.engine.buildStreetScene = () => new ctx.PIXI.Container();
      const built = room.build(ctx, stage);
      ctx.place(built.spawn.x, built.spawn.y);
      room.enter(ctx);
      return { ctx, result: await playRoomAutoplay(room, ctx, mode) };
    } finally {
      clock.restore();
    }
  }

  for (const stage of ['mb1', 'mb2']) {
    it(`${stage}: drops every block of the plan from the corridor, climbs each ledge, then exits`, async () => {
      const { ctx, result } = await play(stage, 'solve');
      const geo = levelGeometry(stage);
      assert.equal(result.word, 'exited', result.summary);
      assert.deepEqual(result.missing, []);
      assert.deepEqual(result.refused, []);
      const drops = geo.sections.reduce((n, s) => n + s.plan.length, 0);
      assert.equal(result.done.filter((d) => d.startsWith('drop:')).length, drops);
      // The room's own state: every station's blocks used and laid as the plan lays them, every ledge cleared.
      geo.sections.forEach((s, i) => {
        const st = ctx.data.state[i];
        assert.equal(st.next, s.plan.length, `station ${i + 1} blocks dropped`);
        assert.deepEqual(st.cols, columnsAfter(s, s.plan), `station ${i + 1} columns`);
        assert.equal(st.cleared, true, `station ${i + 1} ledge`);
      });
      assert.ok(!/:far$/.test(ctx.log.data.mbLastPress || ''), 'no press refused as too far');
      assert.ok(!ctx.log.toasts.includes('Climb down to the buttons first.'));
      assert.deepEqual(ctx.log.progress, ['solved_puzzle']);
      assert.equal(ctx.data.phase, 'done');
    });
  }

  it('one: plays station 1 only; wrong: reverses its order and reports it, no ledge', async () => {
    const one = await play('mb1', 'one');
    assert.equal(one.result.word, 'one', one.result.summary);
    assert.deepEqual(one.ctx.data.state.map((s) => s.cleared), [true, false, false]);
    const wrong = await play('mb1', 'wrong');
    assert.equal(wrong.result.word, 'wrong', wrong.result.summary);
    assert.equal(wrong.ctx.data.state[0].cleared, false);
    assert.match(wrong.ctx.log.data.mbAutoplay, /^wrong-(climbable|stuck)$/);
  });

  it('&mbstation=3 starts at station 3 and declares only the stations left', async () => {
    const { ctx, result } = await play('mb2', 'solve', { mbstation: '3' });
    assert.equal(result.word, 'exited', result.summary);
    assert.ok(result.done.every((d) => !/^(drop|ledge):[01]$/.test(d)));
    assert.equal(ctx.data.state[2].next, levelGeometry('mb2').sections[2].plan.length);
  });

  it('a press refused as too far is not a drop: the run reports stuck, never exited', async () => {
    const { fakeClock, fakeRoomCtx } = await import('./room-autoplay-harness.js');
    const { playRoomAutoplay } = await import('../public/js/autoplay-log.js?v=55bb4823');
    const clock = fakeClock().install();
    try {
      const ctx = fakeRoomCtx(room, { clock, stage: 'mb1' });
      ctx.engine.buildStreetScene = () => new ctx.PIXI.Container();
      room.build(ctx, 'mb1');
      room.enter(ctx);
      ctx.near = () => false; // every button out of reach, as the shelf snap left it
      const result = await playRoomAutoplay(room, ctx, 'solve');
      assert.match(result.word, /^stuck/);
      assert.equal(ctx.data.state[0].next, 0);
    } finally {
      clock.restore();
    }
  });
});
