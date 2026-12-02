/**
 * #848: Groddle street spirits only blinked. Glitch paced them: an npc_walkable with walk_type
 * 'pace' gliding in idle_move 200 px each way, stopping in idle_hold, playing turn and moving off
 * 10 s later (street_spirit_groddle.js 24, 646-649, 662-681, 790-797, 1289-1291). A player's menu,
 * store or talk stops it (onInteractionStarting -> onWaitStart -> stopMoving), and it moves off
 * 1.5 s after (onWaitEnd). Fails on 2d36e4cc578 (the art table had only idle_hold and talk).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  GRODDLE_PACE,
  SPIRIT_TURN_MS,
  STREET_SPIRIT_ART,
  createPacer,
  stopClip,
  paceLegMs,
  spiritAnchor,
  spiritAxis,
  paceClock,
  paceDeparture,
  paceRange,
  paceSpeed,
  spiritSheet,
  spiritStateBox,
  stepPacer,
} from '../public/js/street-spirits.js?v=49f1b706';
import { floorRun } from '../public/js/features/street-spirits-feature.js?v=67912667';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GSJS = join(ROOT, '../glitch-GameServerJS/items/street_spirit_groddle.js');
const feature = readFileSync(join(ROOT, 'public/js/features/street-spirits-feature.js'), 'utf8');

test('the Groddle spirit has turn and idle_move clips, for every look', () => {
  const states = STREET_SPIRIT_ART.groddle.states;
  const ogas = Object.values(states).map((s) => s.oga);
  assert.ok(ogas.includes('turn'), `states: ${ogas}`);
  assert.ok(ogas.includes('idle_move'), `states: ${ogas}`);
  assert.equal(states.turn.once, true, 'the turn plays once');
  assert.equal(states.turn.frames, 37);
  assert.equal(states.move.frames, 119);
  for (const look of Object.keys(STREET_SPIRIT_ART.groddle.looks)) {
    for (const state of ['move', 'turn']) {
      const def = spiritSheet('groddle', look, state);
      assert.ok(def, `${look} ${state}`);
      assert.ok(existsSync(join(ROOT, 'public', def.path)), def.path);
      // Anchored on the look's ground line and cell centre, as idle_hold is.
      const box = spiritStateBox('groddle', look, state);
      const idle = spiritStateBox('groddle', look, 'idle');
      const ground = idle.crop.y + idle.crop.h;
      assert.ok(Math.abs(box.crop.y + def.anchor.y * box.crop.h - ground) < 1e-9, `${look} ${state} ground`);
      assert.ok(Math.abs(box.crop.x + def.anchor.x * box.crop.w - spiritAxis('groddle', look)) < 1e-9, `${look} ${state} axis`);
    }
  }
  // Firebog spirits never walk and have no turn; open and close are never used.
  assert.equal(STREET_SPIRIT_ART.firebog.states.turn, undefined);
  assert.ok(!ogas.includes('open') && !ogas.includes('close'));
});

test('the feature paces a Groddle spirit and plays turn at each end', () => {
  assert.match(feature, /'turn'|stepPacer/);
  assert.match(feature, /tickPace\(engine, now\)/);
});

test('the source: pace, 200 px, randInt(50, 55), turn, 10 s, 1.5 s', { skip: !existsSync(GSJS) && 'no glitch-GameServerJS beside the repo' }, () => {
  const src = readFileSync(GSJS, 'utf8');
  assert.match(src, /"walk_type"\s*: "pace"/);
  assert.match(src, /this\.walk_left_state = this\.walk_right_state = 'idle_move';\s*this\.idle_state = 'idle_hold';/);
  assert.match(src, /this\.npc_walk_speed = this\.npc_climb_speed = randInt\(50,55\);/);
  assert.match(src, /function turnAround\(\)\{ \/\/ defined by street_spirit\s*this\.setAndBroadcastState\('turn'\);/);
  assert.match(src, /this\.stopMoving\(\);\s*this\.turnAround\(\);\s*this\.apiSetTimer\('startMoving', 10000\);/);
  assert.match(src, /else\{ distance = -200; \}/);
  assert.match(src, /function onWaitEnd\(\)\{ \/\/ defined by npc_walkable\s*this\.apiSetTimer\('startMoving', 1500\);/);
  assert.equal(GRODDLE_PACE.distance, 200);
  assert.equal(GRODDLE_PACE.waitMs, 10000);
  assert.equal(GRODDLE_PACE.resumeMs, 1500);
});

test('paceRange: 200 px left or to the floor\'s end, then 200 px back or to the other end', () => {
  assert.deepEqual(paceRange({ x: 1000, worldW: 3000 }), { left: 800, right: 1000 });
  // A floor ending 100 px to its left (30 px inset): it paces right, as onStuck turned it.
  assert.deepEqual(paceRange({ x: 1000, floorLeft: 900, floorRight: 2000, worldW: 3000 }), { left: 930, right: 1130 });
  // The street's left end, 100 px in.
  assert.deepEqual(paceRange({ x: 250, worldW: 3000 }), { left: 100, right: 300 });
  // Short both sides: the longer one.
  assert.deepEqual(paceRange({ x: 1000, floorLeft: 880, floorRight: 1100, worldW: 3000 }), { left: 910, right: 1070 });
  assert.equal(paceRange({ x: 1000, floorLeft: 960, floorRight: 1050, worldW: 3000 }), null);
});

test('paceSpeed: 50 to 55 px/s, one per street, G and L agree', () => {
  for (const t of ['GCR10157DMK1L0G', 'GA5101HF7F429V5', 'GLI32G3NUTD100I']) {
    const v = paceSpeed(t);
    assert.ok(v >= 50 && v <= 55 && Number.isInteger(v), `${t} ${v}`);
    assert.equal(paceSpeed(`L${t.slice(1)}`), v);
  }
});

const RANGE = { left: 800, right: 1000 };
const SPEED = 50; // 4 s a leg
const MOVE = 4000;
const PERIOD = 2 * (MOVE + 10000);

test('paceClock: left 200 px, turn, 10 s, right 200 px, turn, 10 s', () => {
  let c = paceClock(0, RANGE, SPEED);
  assert.deepEqual([c.moving, c.x, c.dir], [true, 1000, 'left']);
  c = paceClock(2000, RANGE, SPEED);
  assert.deepEqual([c.moving, c.x, c.dir], [true, 900, 'left']);
  c = paceClock(MOVE + 100, RANGE, SPEED);
  assert.deepEqual([c.moving, c.x, c.dir, c.end, c.stopMs], [false, 800, 'left', 'left', 100], 'turning, still the way it came');
  c = paceClock(MOVE + SPIRIT_TURN_MS + 10, RANGE, SPEED);
  assert.deepEqual([c.moving, c.dir], [false, 'left'], 'the turn rests on its last frame, not flipped until it moves');
  c = paceClock(MOVE + 10000 + 2000, RANGE, SPEED);
  assert.deepEqual([c.moving, c.x, c.dir], [true, 900, 'right']);
  c = paceClock(2 * MOVE + 10000 + 500, RANGE, SPEED);
  assert.deepEqual([c.moving, c.x, c.end], [false, 1000, 'right']);
  assert.deepEqual(paceClock(PERIOD + 2000, RANGE, SPEED), paceClock(2000, RANGE, SPEED));
  assert.equal(paceDeparture(MOVE + 10, 'left', RANGE, SPEED), MOVE + 10000);
  assert.equal(paceDeparture(1, 'right', RANGE, SPEED), PERIOD);
});

test('two players on one clock see the spirit in one place', () => {
  const a = createPacer({ range: RANGE, speed: SPEED, phase: 1234 });
  const b = createPacer({ range: RANGE, speed: SPEED, phase: 1234 });
  for (let t = 50000; t < 50000 + PERIOD; t += 333) {
    const sa = stepPacer(a, t);
    const sb = stepPacer(b, t);
    assert.deepEqual(sa, sb);
  }
});

test('a trade stops it in idle_hold; let go, it moves off 1.5 s later and is back in step at its next end', () => {
  const p = createPacer({ range: RANGE, speed: SPEED });
  let s = stepPacer(p, 1000);
  assert.deepEqual([s.clip, s.x], ['move', 950]);
  // The store open for 5 s: it stands still.
  for (let t = 1000; t <= 6000; t += 100) {
    s = stepPacer(p, t, { held: true });
    assert.deepEqual([s.clip, s.x, s.dir], ['idle', 950, 'left']);
  }
  // Let go: 1.5 s still, then it glides on to the left end.
  s = stepPacer(p, 6100);
  assert.deepEqual([s.clip, s.x], ['idle', 950]);
  s = stepPacer(p, 7500);
  assert.equal(s.clip, 'idle');
  let t = 7600;
  for (; t < 20000; t += 50) {
    s = stepPacer(p, t);
    if (s.clip !== 'move') break;
    assert.equal(s.dir, 'left');
  }
  assert.equal(s.clip, 'idle', 'at the end it stands in idle_hold');
  assert.equal(s.x, 800);
  const arrived = t;
  const hold = GRODDLE_PACE.holdBeforeTurnMs;
  s = stepPacer(p, arrived + hold + 100);
  assert.deepEqual([s.clip, s.dir], ['turn', 'left'], 'then turns');
  // It waits for the clock's next departure from the left end, then follows the clock exactly.
  const leave = paceDeparture(arrived + hold + SPIRIT_TURN_MS, 'left', RANGE, SPEED);
  assert.ok(leave - arrived >= hold + SPIRIT_TURN_MS);
  s = stepPacer(p, arrived + hold + SPIRIT_TURN_MS + 50);
  assert.deepEqual([s.clip, s.dir], ['turn', 'left'], 'held on the last frame of the turn until it moves off');
  s = stepPacer(p, leave - 10);
  assert.equal(s.x, 800);
  for (let u = leave + 10; u < leave + PERIOD; u += 250) {
    const c = paceClock(u, RANGE, SPEED);
    s = stepPacer(p, u);
    assert.ok(Math.abs(s.x - c.x) < 1e-9, `in step at ${u}`);
  }
});

test('floorRun: its floor ends either side, walked along slopes', () => {
  const flat = [{ x1: 0, y1: 500, x2: 600, y2: 500, platform_item_perm: -1, platform_pc_perm: -1 }];
  const run = floorRun(flat, 300, 500);
  assert.equal(run.left, 300 - 250);
  assert.equal(run.right, 300 + 250);
  const short = floorRun([{ x1: 250, y1: 500, x2: 400, y2: 500, platform_item_perm: -1, platform_pc_perm: -1 }], 300, 500);
  assert.equal(short.left, 250);
  assert.equal(short.right, 400);
});

/** The SWF's labels (sprite 377 of street_spirit_groddle.swf, FFDec): the strips play every frame. */
const SWF_LABELS = { idle_move: 119, talk: 73, turn: 37, idle_hold: 85 };

test('Austin\'s report: every Groddle clip keeps every frame of its SWF label (no thinning, nothing cut off)', () => {
  for (const [state, sheet] of Object.entries(STREET_SPIRIT_ART.groddle.states)) {
    assert.equal(sheet.frames, SWF_LABELS[sheet.oga], `${state} (${sheet.oga})`);
    assert.equal(sheet.step || 1, 1, `${state} keeps every frame`);
    for (const look of Object.keys(STREET_SPIRIT_ART.groddle.looks)) {
      const def = spiritSheet('groddle', look, state);
      assert.equal(def.frames, SWF_LABELS[sheet.oga], `${look} ${state}`);
      assert.equal(def.fps, 30, `${look} ${state}`);
    }
  }
  const results = JSON.parse(readFileSync(join(ROOT, 'tools/vector-sprites/results.json'), 'utf8'));
  for (const look of Object.keys(STREET_SPIRIT_ART.groddle.looks)) {
    for (const state of ['move', 'turn']) {
      const r = results[spiritSheet('groddle', look, state).path];
      assert.equal(r?.status, 'ok', `${look} ${state} 3x`);
      assert.equal(r.cells, r.swfLabelFrames, `${look} ${state}: the 3x strip holds the whole label`);
    }
  }
});

test('Austin\'s report: it flips about the SWF registration, so the turn ends where the next glide starts', () => {
  for (const look of Object.keys(STREET_SPIRIT_ART.groddle.looks)) {
    const axis = spiritAxis('groddle', look);
    assert.notEqual(axis, spiritCellCentre(look), `${look}: not the cell centre`);
    for (const state of ['idle', 'talk', 'move', 'turn']) {
      const box = spiritStateBox('groddle', look, state);
      const a = spiritSheet('groddle', look, state).anchor || spiritAnchor('groddle', look);
      assert.ok(Math.abs(box.crop.x + a.x * box.crop.w - axis) < 1e-9, `${look} ${state} stands on the axis`);
    }
  }
});

function spiritCellCentre(look) {
  return spiritStateBox('groddle', look, 'idle').cell.w / 2;
}

test('the stop is the turn played once and held, then the flip comes with the next glide', () => {
  const p = createPacer({ range: RANGE, speed: SPEED });
  const seen = [];
  for (let t = MOVE - 500; t < MOVE + 10000 + 500; t += 100) {
    const s = stepPacer(p, t);
    seen.push(`${s.clip}:${s.dir}`);
  }
  const runs = seen.filter((v, i) => i === 0 || v !== seen[i - 1]);
  assert.deepEqual(runs, ['move:left', 'idle:left', 'turn:left', 'move:right']);
});

/** The clip and facing over a stretch of the clock, collapsed to its runs. */
function runsOf(p, from, to, opts = {}) {
  const seen = [];
  for (let t = from; t < to; t += 50) {
    const s = stepPacer(p, t, { held: Boolean(opts.held?.(t)) });
    seen.push(`${s.clip}:${s.dir}`);
  }
  return seen.filter((v, i) => i === 0 || v !== seen[i - 1]);
}

test('arriving at the left end: the turn starts facing the glide that arrives, one flip, with the glide off', () => {
  assert.deepEqual(runsOf(createPacer({ range: RANGE, speed: SPEED }), MOVE - 500, MOVE + 10000 + 500), ['move:left', 'idle:left', 'turn:left', 'move:right']);
});

test('arriving at the right end (mirrored): the same, mirrored', () => {
  assert.deepEqual(runsOf(createPacer({ range: RANGE, speed: SPEED }), 2 * MOVE + 10000 - 500, PERIOD + 500), ['move:right', 'idle:right', 'turn:right', 'move:left']);
});

test('after a trade, both directions still arrive into a turn facing the way they came', () => {
  for (const [from, dir] of [[1000, 'left'], [MOVE + 10000 + 1000, 'right']]) {
    const p = createPacer({ range: RANGE, speed: SPEED });
    const runs = runsOf(p, from, from + 30000, { held: (t) => t < from + 1000 });
    const back = dir === 'left' ? 'right' : 'left';
    assert.deepEqual(runs.slice(0, 5), [`idle:${dir}`, `move:${dir}`, `idle:${dir}`, `turn:${dir}`, `move:${back}`], runs.join(' '));
  }
});

test('the glide runs at the source speed, and the stop is idle_hold 1.5 s, the turn, its last frame held', () => {
  for (let speed = 50; speed <= 55; speed++) {
    for (const span of [200, 150, 110]) assert.equal(paceLegMs({ left: 1000 - span, right: 1000 }, speed), Math.round((span / speed) * 1000));
  }
  assert.deepEqual(stopClip(0), { clip: 'idle', clipMs: 0 });
  assert.deepEqual(stopClip(1499), { clip: 'idle', clipMs: 1499 });
  assert.deepEqual(stopClip(1500), { clip: 'turn', clipMs: 0 });
  assert.deepEqual(stopClip(9000), { clip: 'turn', clipMs: 7500 });
  // The glide clip runs from the leg's start.
  const s = stepPacer(createPacer({ range: RANGE, speed: SPEED }), 1234);
  assert.deepEqual([s.clip, s.clipMs], ['move', 1234]);
});

test('hovering it does not stop it (the client sent mouse-over only for npc classes)', () => {
  assert.doesNotMatch(feature, /hoverInfo\?\.\(\)/);
});

test('the pace\'s clip changes crossfade (no two of its clips meet on one pose in the art)', () => {
  assert.match(feature, /if \(change && s\.paced\) crossfade\(engine, s, now\)/);
  assert.match(feature, /SPIRIT_CROSSFADE_MS = \d+/);
});
