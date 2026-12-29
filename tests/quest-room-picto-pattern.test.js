/**
 * Picto-Pattern (public/js/quest-rooms/picto-pattern.js): source constants
 * from quests/picto_pattern.js, the three footage puzzles, and geometry the
 * avatar can reach and see.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

import {
  CLOUD_TOP,
  PICTO_FACTS,
  PUZZLES,
  EXIT_PROMPT_MS,
  TARGET,
  applyOps,
  chainPlatforms,
  checkAnswer,
  opLabel,
  pictoLayout,
  questionText,
  room,
  solutionsFor,
  tallyStrokes,
} from '../public/js/quest-rooms/picto-pattern.js?v=3745cdd5';

import { LAYOUT } from '../public/js/quest-rooms/picto-pattern-art.js?v=d9e53f57';
import { JUMP_SPEED, NORMAL_BUFF, WALK_MAX, avatarGround, stepAvatar, steerBody } from '../public/js/avatar-step.js?v=a8bbd053';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const GSJS = join(homedir(), 'Documents/glitch-audit/glitch-GameServerJS/quests/picto_pattern.js');
const { FLOOR, W, H, NAMED, BUTTON_SIGNS } = PICTO_FACTS;
/** Glitch's own jump (`clientJump`): 142 px up; a landing needs some of it to spare. */
const JUMP_RISE = 130;

describe('Picto-Pattern (picto_pattern) source', () => {
  it('keeps the exit delay as a prompt, the target and flags', () => {
    assert.equal(TARGET, 11);
    assert.equal(EXIT_PROMPT_MS, 300_000);
    assert.equal(room.id, 'picto_pattern');
    assert.equal(room.durationMs, 0);
    assert.equal(room.exitPromptMs, EXIT_PROMPT_MS);
    assert.equal(room.expireText, undefined);
    assert.deepEqual(room.onLeave(), { leaveFlag: 'leave' });
    if (!existsSync(GSJS)) return;
    const src = readFileSync(GSJS, 'utf8');
    assert.match(src, /questInstanceLocation\(pc, 'picto_pattern', 0, 0, 5\*60/);
    assert.match(src, /"name"\s*:\s*"solved_puzzle"/);
    assert.match(src, /this\.set_flag\(pc, 'leave'\)/);
    assert.match(src, /Add and subtract until you reach 11/);
  });

  it('ships its button art and reward icon', () => {
    for (const f of ['picto_pattern/wall_button_lockOut.webp', 'picto_pattern/wall_button_lockIn.webp', 'color_unblocking/wall_switch_lockUp.webp', 'color_unblocking/wall_switch_lockDown.webp']) {
      assert.ok(existsSync(join(root, 'public/assets/sprites/quest-rooms', f)), f);
    }
    assert.ok(existsSync(join(root, 'public', room.icon)));
  });
});

describe('Picto-Pattern puzzles', () => {
  it('asks the footage questions', () => {
    assert.deepEqual(PUZZLES.map(questionText), [
      'How does 14 become 11 in three steps?',
      'How does 8 become 11 in four steps?',
      'How does 1 become 11 in six steps?',
    ]);
    assert.deepEqual(PUZZLES.map((p) => p.ops.map(opLabel)), [['+I', '-II', '+III'], ['-I', '-II', '+III'], ['+IIII', '-II', '+III']]);
  });

  it('has one set of steps per puzzle, the one the designer played', () => {
    assert.deepEqual(PUZZLES.map(solutionsFor), [[[1, -2, -2]], [[3, 3, -1, -2]], [[4, 4, 3, 3, -2, -2]]]);
    // Played orders from the footage.
    assert.ok(checkAnswer(PUZZLES[0], [-2, -2, 1]));
    assert.ok(checkAnswer(PUZZLES[1], [3, 3, -1, -2]));
    assert.ok(checkAnswer(PUZZLES[2], [4, 3, 3, 4, -2, -2]));
    // The red attempt on the third chain, and short chains, do not count.
    assert.equal(checkAnswer(PUZZLES[2], [4, 4, 3, -2, -2, -2]), false);
    assert.equal(applyOps(1, [4, 4, 3, -2, -2, -2]), 6);
    assert.equal(checkAnswer(PUZZLES[0], [-2, 1]), false);
  });

  it('draws tallies in fives', () => {
    assert.deepEqual(tallyStrokes(14), { fives: 2, ones: 4 });
    assert.deepEqual(tallyStrokes(11), { fives: 2, ones: 1 });
    assert.deepEqual(tallyStrokes(1), { fives: 0, ones: 1 });
    assert.deepEqual(tallyStrokes(-3), { fives: 0, ones: 0 });
  });
});

describe('Picto-Pattern geometry (the pictures\' px)', () => {
  const layout = pictoLayout();

  it('is the pictures\' size, with Glitch\'s jump and its own light', () => {
    assert.deepEqual([W, H, layout.width], [8000, 600, 8000]);
    assert.equal(room.clientJump, true);
    assert.equal(room.ownLight, true);
    assert.ok(FLOOR > 516 && FLOOR < 540, 'on the pale band, under every hollow between the hills (516)');
  });

  it('lands a jump from the ground on the last cloud of every solved chain, and on the island', () => {
    for (const s of layout.sections) {
      const plats = chainPlatforms(s);
      for (const y of [plats[0].y1, plats.at(-1).y2]) assert.ok(y < FLOOR);
      assert.ok(FLOOR - plats.at(-1).y2 <= JUMP_RISE, `chain ${s.i} ends ${FLOOR - plats.at(-1).y2} px up`);
    }
    assert.ok(FLOOR - layout.island.surf <= JUMP_RISE);
  });

  it('joins a solved chain into one line along the clouds and tubes, no steeper than you can walk', () => {
    for (const s of layout.sections) {
      const plats = chainPlatforms(s);
      for (let k = 1; k < plats.length; k++) {
        assert.equal(plats[k].x1, plats[k - 1].x2, `section ${s.i} line ${k} starts where the last ends`);
        assert.equal(plats[k].y1, plats[k - 1].y2);
      }
      for (const p of plats) assert.ok(p.x2 > p.x1);
      // Over every cloud's middle it is on that cloud's top.
      for (const c of s.chain) {
        const p = plats.find((q) => q.x1 <= c.x && q.x2 >= c.x);
        const y = p.y1 + ((p.y2 - p.y1) * (c.x - p.x1)) / (p.x2 - p.x1);
        assert.ok(y >= c.top && y <= c.top + 12, `${s.i}/${c.k}: ${y} on ${c.top}`);
      }
    }
    assert.ok(CLOUD_TOP.every(([, y], k) => k === 0 || Math.abs(y - CLOUD_TOP[k - 1][1]) <= 1.1 * (CLOUD_TOP[k][0] - CLOUD_TOP[k - 1][0])));
  });

  it('walks every solved chain end to end both ways, and a running jump from the ground lands on it, with the game\'s own step', () => {
    // The walk lines' steps where a cloud's arm hangs over its tube were walked under and fallen through (2026-12-29).
    const plats = [{ x1: 0, y1: FLOOR, x2: W, y2: FLOOR }, ...layout.sections.flatMap((s) => chainPlatforms(s))];
    const ctx = { buff: NORMAL_BUFF, platforms: plats, worldW: W, worldH: H, ground: (x, y, vy) => avatarGround(plats, x, y, vy, { fallback: H }) };
    for (const s of layout.sections) {
      const line = chainPlatforms(s);
      const yAt = (x) => { const q = line.find((p) => x >= p.x1 && x <= p.x2); return q.y1 + ((q.y2 - q.y1) * (x - q.x1)) / (q.x2 - q.x1); };
      for (const dir of [-1, 1]) {
        const [from, to] = dir < 0 ? [s.chain.at(-1).x, s.chain[0].x] : [s.chain[0].x, s.chain.at(-1).x];
        const b = { x: from, y: yAt(from), vx: 0, vy: 0, onGround: true, accelPerc: 0.1, steerDir: dir };
        for (let f = 0; f < 3000 && (dir < 0 ? b.x > to : b.x < to); f++) {
          steerBody(b, dir, NORMAL_BUFF, 1);
          stepAvatar(b, ctx);
          assert.ok(b.y < FLOOR - 40, `section ${s.i} ${dir < 0 ? 'leftward' : 'rightward'}: fell at x ${Math.round(b.x)}`);
        }
      }
      // Running left off the ground at the chain's right end: some take-off lands on the last cloud.
      const last = s.chain.at(-1);
      let lands = 0;
      for (let x = last.x + 40; x <= last.x + 320; x += 8) {
        const b = { x, y: FLOOR, vx: -WALK_MAX, vy: JUMP_SPEED, onGround: false, accelPerc: 1, steerDir: -1 };
        for (let f = 0; f < 200 && !b.onGround; f++) { steerBody(b, -1, NORMAL_BUFF, 1); stepAvatar(b, ctx); }
        if (b.onGround && b.y < FLOOR - 40) lands += 1;
      }
      assert.ok(lands >= 3, `section ${s.i}: ${lands} take-offs land on the chain`);
    }
  });

  it('has its buttons under their small clouds, the switch left of them past the first station', () => {
    for (const s of layout.sections) {
      assert.equal(s.buttons.length, s.puzzle.ops.length);
      s.buttons.forEach((b, k) => assert.ok(Math.abs(b.x - BUTTON_SIGNS[s.i][k][0]) < 8 && b.y > BUTTON_SIGNS[s.i][k][1], `${s.i}/${k}`));
      assert.equal(s.reset.x > s.buttons[0].x, s.i === 0);
      const xs = [...s.buttons.map((b) => b.x), s.reset.x].sort((a, b) => a - b);
      for (let k = 1; k < xs.length; k++) assert.ok(xs[k] - xs[k - 1] >= 90, 'buttons stand apart');
    }
  });
});

describe('Picto Pattern is built of Tiny Speck\'s pieces, where the pictures have them', () => {
  const src = readFileSync(join(root, 'public/js/quest-rooms/picto-pattern.js'), 'utf8');

  it('draws the place from the measured layout, and by hand only the numbers\' strokes', () => {
    assert.match(src, /measuredView\(ctx\.engine, LAYOUT/);
    assert.doesNotMatch(src, /roundRect|ellipse|gradient\(|sceneRoot|\.stroke\(/);
    const kinds = new Set(LAYOUT.layers.flatMap((l) => l.decos.map((d) => d[0])));
    assert.deepEqual([...kinds].sort(), ['door_asset_striped_01a_newxpblack', 'fabric_cloud_1', 'floatingplatform_green_medium_01a_newxpblack', 'groddle_arrow_2', 'groddle_sign_blank_plank',
      'hover_platform', 'platform_with_xsection_1', 'puzzletube_off_tube_starter', 'puzzletube_on_tube_starter', 'sun_01a_newxp']);
  });

  it('has a piece for every state the puzzle can show', () => {
    PUZZLES.forEach((p, i) => {
      for (let k = 0; k < p.steps + 2; k++) {
        assert.ok(NAMED[`cloud${i}_${k}`], `cloud ${i}/${k}`);
        if (k) assert.ok(NAMED[`tube${i}_${k - 1}`] && NAMED[`lit${i}_${k - 1}`], `tube ${i}/${k - 1}`);
        if (k && k <= p.steps) {
          assert.ok(NAMED[`glow${i}_${k}`], `glow ${i}/${k}`);
          p.ops.forEach((_, b) => assert.ok(NAMED[`fill${i}_${k}_${b}`], `fill ${i}/${k}/${b}`));
        }
      }
      for (const id of [`bad${i}`, `badglow${i}`, `arrow${i}_0`, `arrow${i}_1`]) assert.ok(NAMED[id], id);
    });
  });

  it('keeps a wrong chain red until Reset, as the footage does', () => {
    const at = src.indexOf("st.status = 'wrong'");
    assert.ok(at > 0);
    assert.doesNotMatch(src, /st\.status === 'wrong' && now/);
    assert.match(src, /pb\.reset \? st\.status === 'checking' : st\.status !== 'open'/);
  });
});
