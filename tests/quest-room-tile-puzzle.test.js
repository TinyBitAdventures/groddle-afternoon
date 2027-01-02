/**
 * B.T.C Room #3 (quests/btc_room_3.js + _reminisce): public/js/quest-rooms/tile-puzzle.js.
 * Source constants, the maze as players' pictures show it (one shaft of three tiles, two states each: as you arrive
 * and solved), every press reachable, and the walk lines against Glitch's own 142 px jump (clientJump).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as mod from '../public/js/quest-rooms/tile-puzzle.js?v=1010ee9f';
import { buildReachGraph, runArc } from '../public/js/builder/reach-graph.js?v=506831c4';
import { JUMP_SPEED, NORMAL_BUFF, avatarGround, steerBody, stepAvatar } from '../public/js/avatar-step.js?v=69c3b8bb';
import { barriersScreen } from '../public/js/street-model.js?v=f049b36b';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const GS = join(root, '../glitch-GameServerJS/quests');
const gsjs = (name) => (existsSync(join(GS, name)) ? readFileSync(join(GS, name), 'utf8') : null);
const F = mod.TILE_PUZZLE_FACTS;
const solved = () => Object.fromEntries(mod.TILES.map((t) => [t.id, t.open]));
/** All 64 settings of the three tiles. */
const settings = () => Array.from({ length: mod.STATES ** 3 }, (_, m) => Object.fromEntries(mod.TILES.map((t, i) => [t.id, Math.floor(m / mod.STATES ** i) % mod.STATES])));

describe('B.T.C Room #3 source facts', () => {
  it('keeps the 5-minute exit prompt, the exit flag and the room id', () => {
    assert.equal(mod.room.id, 'tile_puzzle');
    assert.equal(mod.EXIT_PROMPT_MS, 5 * 60 * 1000);
    assert.equal(mod.room.durationMs, 0);
    assert.equal(mod.room.exitPromptMs, mod.EXIT_PROMPT_MS);
    assert.equal(mod.BUTTON_RESET_MS, 1000);
    assert.deepEqual(mod.room.onLeave(), { leaveFlag: 'instance_exit_via_door' });
    for (const file of ['btc_room_3.js', 'btc_room_3_reminisce.js']) {
      const src = gsjs(file);
      if (!src) continue;
      assert.match(src, /questInstanceLocation\(pc, 'tile_puzzle', 0, 0, 5\*60/);
      assert.match(src, /"name"\t\t: "instance_exit_via_door"/);
    }
  });

  it('G310: the voice reads the quest description; nothing is transcribed from the recording', () => {
    assert.equal(mod.INTRO.map((b) => b.text).join(' '), 'Solve the maze using the ladders and buttons. Piece of Cheesecake! Okay, I lied about the cake …');
    const quest = gsjs('btc_room_3.js');
    if (quest) assert.ok(quest.includes(`var desc = "${mod.INTRO.map((b) => b.text).join(' ')}";`));
    const all = JSON.stringify([mod.INTRO, mod.OUTRO]);
    for (const gone of ['Gasp!', 'cheese as compensation', 'We ran out', 'not cheese']) assert.ok(!all.includes(gone), gone);
  });

  it('plays at Glitch\'s own jump', () => {
    assert.equal(mod.room.clientJump, true);
    assert.equal(F.JUMP_RISE, 142);
  });
});

describe('B.T.C Room #3 maze', () => {
  it('is one shaft of three tiles, each going round the four layouts the recording shows', () => {
    assert.deepEqual(mod.TILES.map((t) => t.r), [0, 1, 2]);
    // Arriving: mackenzie's and cleops' first two; solved: cleops' last four and both Snaps.
    assert.deepEqual(mod.TILES.map((t) => t.states[0]), ['dash3', 'cT', 'cT']);
    // 8qWMCIV6bYE, the middle screen 2:08 to 2:23: cT, cEq, dash3, eqParen and round again; the others go the same way.
    assert.deepEqual([...mod.TILES[1].states], ['cT', 'cEq', 'dash3', 'eqParen']);
    for (const t of mod.TILES) t.states.forEach((q, i) => assert.equal(mod.CYCLE[(mod.CYCLE.indexOf(q) + 1) % 4], t.states[(i + 1) % 4]));
    assert.deepEqual(mod.TILES.map((t) => t.states[t.open]), ['cEq', 'eqParen', 'dash3']);
  });

  it('starts closed, needs six presses, and the listed answer (eight) opens it tile by tile', () => {
    const s = mod.startStates();
    assert.equal(mod.mazeSolved(s), false);
    assert.equal(mod.fewestPresses(), 6);
    assert.equal(mod.SOLUTION.length, 8);
    const r = { ...s };
    let reach = mod.reachable(r).size;
    for (const id of mod.SOLUTION) {
      // Every button stands on the lab's side of the shaft, which is always reachable.
      assert.ok(mod.reachable(r).has('L'), `button for ${id} reachable when pressed`);
      r[id] = (r[id] + 1) % mod.STATES;
      if (r[id] !== mod.tileById(id).open) continue;
      const now = mod.reachable(r).size;
      assert.ok(now > reach, `${id} opens the shaft further`);
      reach = now;
    }
    assert.ok(mod.mazeSolved(r));
  });

  it('of the four layouts on any tile, the pictures\' solved three open a way out, and one other three', () => {
    const names = Object.keys(mod.PATTERNS);
    const open = [];
    for (const a of names) for (const b of names) for (const c of names) if (mod.mazeSolved([a, b, c])) open.push([a, b, c].join(','));
    assert.deepEqual(open.sort(), ['cEq,eqParen,dash3', 'cT,cEq,eqParen']);
  });

  it('never strands the player: every node reached gets back to the start or out', () => {
    for (const s of settings()) {
      for (const n of mod.reachable(s)) {
        const back = mod.reachable(s, n);
        // Where a slab closes the only gap under you, a button is in reach from the shaft's left wall.
        const pocket = ['T1_0', 'T2_0', 'T3_0', 'T5_0'].some((q) => back.has(q));
        assert.ok(back.has('L') || back.has('E') || pocket, `${n} with ${JSON.stringify(s)}`);
      }
      // From the end ledge you can always walk back down into the shaft and out to the lab.
      if (mod.mazeSolved(s)) assert.ok(['L', 'T1_0', 'T2_0', 'T3_0'].some((q) => mod.reachable(s, 'E').has(q)));
    }
  });

  it('from every spot at every setting, presses through the shaft\'s wall too, the end box can still be reached', () => {
    // A button works from BUTTON_REACH (press, ctx.near), so the cells beside the shaft's left wall reach the ones next to them.
    const beside = [['T1_0', 't0'], ['T2_0', 't0'], ['T2_0', 't1'], ['T3_0', 't1'], ['T5_0', 't2']];
    for (const [n, id] of beside) {
      const b = mod.BUTTONS[id];
      assert.ok(Math.hypot(mod.SHAFT.left + 9 - b.x, mod.Y[Number(n[1]) + 1] - b.stand) < mod.BUTTON_REACH, `${id} from ${n}`);
    }
    const key = (n, s) => `${n}|${mod.TILES.map((t) => s[t.id]).join('')}`;
    const edges = new Map();
    const join1 = (a, b) => edges.set(a, (edges.get(a) || new Set()).add(b));
    // The bar under you can go: you drop to the first floor below.
    const settle = (n, s) => {
      if (n[0] !== 'T') return n;
      let [k, c] = n.slice(1).split('_').map(Number);
      const bars = mod.barPlatforms(s);
      const mid = (mod.X[c] + mod.X[c + 1]) / 2;
      const slab = (row) => mod.SLABS.some((q) => mid > q.x1 && mid < q.x2 && Math.abs(q.y - mod.Y[row + 1]) <= 4);
      while (k < mod.ROWS - 1 && !slab(k) && !bars.some((b) => b.y1 === mod.Y[k + 1] && b.x1 < mid && mid < b.x2)) k += 1;
      return `T${k}_${c}`;
    };
    for (const s of settings()) {
      for (const [a, b] of mod.mazeEdges(s)) join1(key(a, s), key(b, s));
      const press = (n, id) => {
        const then = { ...s, [id]: (s[id] + 1) % mod.STATES };
        join1(key(n, s), key(settle(n, then), then));
      };
      for (const t of mod.TILES) press('L', t.id);
      for (const [n, id] of beside) press(n, id);
    }
    const from = (start) => {
      const seen = new Set([start]);
      for (const n of seen) for (const b of edges.get(n) || []) seen.add(b);
      return seen;
    };
    const all = from(key('L', mod.startStates()));
    assert.ok(all.size > 60, `${all.size} states`);
    for (const n of all) assert.ok([...from(n)].some((q) => q.startsWith('E|')), n);
  });

  it('opens the way in and out with the bars: the foot\'s left wall and the top right\'s wall', () => {
    const s = mod.startStates();
    const bars = mod.syncBarriers(mod.makeBarriers(), s);
    const solid = (id) => bars.find((b) => b.id === id).pc_perm === null;
    assert.ok(solid('tp_t2_v0_5_6'), 'the bottom tile shuts the way in');
    assert.ok(solid('tp_t0_v3_0_2'), 'the top tile shuts the way out');
    const done = mod.syncBarriers(mod.makeBarriers(), solved());
    assert.ok(!done.some((b) => b.id === 'tp_t2_v0_5_6' && b.pc_perm === null));
    assert.ok(!done.some((b) => b.id === 'tp_t0_v3_0_2' && b.pc_perm === null));
    // The frames never open; the gate opens when the voice at the box is done.
    for (const id of ['tp_frame_left', 'tp_frame_right', 'tp_frame_right_out', 'tp_step']) assert.ok(done.find((b) => b.id === id).pc_perm === null, id);
    assert.equal(mod.syncBarriers(mod.makeBarriers(), solved(), false).find((b) => b.id === 'tp_gate').pc_perm, null);
    assert.equal(mod.syncBarriers(mod.makeBarriers(), solved(), true).find((b) => b.id === 'tp_gate').pc_perm, 0);
  });
});

describe('B.T.C Room #3: a run held at a party and kept by a reload', () => {
  it('from the room as it was (six turning tiles) it starts over, at the start', () => {
    const old = { rots: { t0_0: 0, t0_1: 2, t1_0: 1, t1_1: 1, t2_0: 0, t2_1: 2 }, trapOpen: true, phase: 'drop', presses: ['t0_1'] };
    assert.equal(mod.heldStates(old), null);
    assert.deepEqual(mod.room.heldSpot({ x: 2400, y: 900, data: old }), { ...mod.SPAWN });
    const d = mod.openState(old);
    assert.deepEqual(d.states, mod.startStates());
    assert.deepEqual([d.phase, d.gateOpen, d.presses, d.got], ['intro', false, [], []]);
    // Nor from data that is broken or missing.
    for (const bad of [undefined, null, {}, { states: { t0: 1 } }, { states: { t0: 1, t1: 4, t2: 0 } }]) {
      assert.deepEqual(mod.room.heldSpot({ x: 1400, y: 1253, data: bad }), { ...mod.SPAWN });
    }
  });

  it('from this room it carries on: the tiles, the quoins taken, the gate, the spot', () => {
    const now = { states: { t0: 0, t1: 3, t2: 2 }, phase: 'outro', gateOpen: false, presses: ['t2', 't1'], got: ['q_5'] };
    assert.deepEqual(mod.room.heldSpot({ x: 800, y: 934, data: now }), { x: 800, y: 934 });
    const d = mod.openState(now);
    assert.deepEqual(d.states, now.states);
    assert.deepEqual([d.phase, d.gateOpen, d.presses, d.got], ['maze', false, ['t2', 't1'], ['q_5']], 'the voice at the box starts over');
    const out = mod.openState({ states: solved(), phase: 'drop', gateOpen: true, presses: [], got: ['nc0'] });
    assert.deepEqual([out.phase, out.gateOpen, out.got], ['drop', true, ['nc0']]);
  });

  it('the room opens with it, and the feature asks the room where to stand', () => {
    assert.match(readFileSync(join(root, 'public/js/quest-rooms/tile-puzzle.js'), 'utf8'), /build\(ctx\) \{\s*const \{ kit \} = ctx;\s*Object\.assign\(ctx\.data, openState\(ctx\.data\)\);/);
    const src = readFileSync(join(root, 'public/js/features/quest-instances-feature.js'), 'utf8');
    const resume = src.slice(src.indexOf('async function resumeHeldSave('), src.indexOf('/* G886: standing in a quest room'));
    assert.match(resume, /const at = room\.heldSpot\?\.\(held\) \|\| held;\s*ctx\.place\(at\.x, at\.y\);/);
  });
});

describe('B.T.C Room #3 geometry (reach)', () => {
  it('rows of the shaft rise within one jump, with the head clear of the bar over that', () => {
    for (let k = 1; k < mod.Y.length; k++) {
      const rise = mod.Y[k] - mod.Y[k - 1];
      assert.ok(rise <= F.JUMP_RISE - 20, `row ${k} rise ${rise}`);
      // Two rows are never one jump.
      assert.ok(2 * rise > F.JUMP_RISE);
    }
    // A gap is a cell wide, room for the body.
    for (let c = 1; c < mod.X.length; c++) assert.ok(mod.X[c] - mod.X[c - 1] > 100);
    // The slabs sit on their rows' lines.
    assert.ok(Math.abs(mod.SLABS[0].y - mod.Y[3]) <= 4 && Math.abs(mod.SLABS[1].y - mod.Y[4]) <= 4);
    // The way in is a walk up the left floor onto the shaft's floor, under the left frame's end (#2158).
    assert.equal(mod.floorAt(mod.SHAFT.step), mod.Y[6]);
    assert.ok(mod.Y[6] - mod.SHAFT.wayIn >= F.BODY_H + 30);
    // The way out is level with the top row's floor.
    assert.equal(mod.END_LEDGE.y, mod.Y[1]);
  });

  /** Hold one arrow for `frames` at the game's own stepper: every x, y on the way. */
  const hold = (states, x, y, dir, { dt = 1, frames = 420 / dt, jumpAt = null, jump = 1 } = {}) => {
    const platforms = mod.allPlatforms(states);
    const barriers = barriersScreen({ bounds: { l: 0, r: mod.W, t: 0, b: mod.H }, barriers: mod.syncBarriers(mod.makeBarriers(), states, true) });
    const body = { x, y, vx: 0, vy: 0, onGround: true };
    const path = [];
    for (let i = 0; i < frames; i++) {
      if (jumpAt != null && body.onGround && dir * (body.x - jumpAt) >= 0) { body.vy = JUMP_SPEED * jump; body.onGround = false; jumpAt = null; }
      steerBody(body, dir, NORMAL_BUFF, dt);
      stepAvatar(body, { dt, buff: NORMAL_BUFF, platforms, barriers, worldW: mod.W, worldH: mod.H, ground: (gx, gy, vy) => avatarGround(platforms, gx, gy, vy, { bottom: mod.H }) });
      path.push([body.x, body.y]);
    }
    return path;
  };
  const everyState = settings;

  it('#2158: you walk in at the shaft\'s foot, and out again, with no jump at all', () => {
    // The recording's feet (sheets btc3-01, btc3-02): up the drawn floor to the frame.
    for (const [x, y] of [[103, 1332], [302, 1321], [499, 1306], [540, 1303], [571, 1299]]) assert.ok(Math.abs(mod.floorAt(x) - y) <= 3, `feet at ${x}`);
    for (const states of everyState()) {
      const shut = ['cT', 'cEq'].includes(mod.TILES[2].states[states.t2]); // these two have a cyan bar in the way in
      for (const dt of [0.5, 1]) { // 120 and 60 fps; a slower tick is stepped in ones (frameSteps)
        for (const x of [mod.SPAWN.x, mod.LADDER.x, mod.BUTTONS.t2.x, 585]) {
          const end = hold(states, x, mod.floorAt(x), 1, { dt }).at(-1);
          assert.equal(Math.round(end[1]), mod.Y[6], `${JSON.stringify(states)} from ${x} at dt ${dt}`);
          assert.ok(shut ? end[0] < mod.VX[0] : end[0] > 960, `${JSON.stringify(states)} from ${x} at dt ${dt} ends at ${end[0]}`);
        }
        if (shut) continue;
        const out = hold(states, 800, mod.Y[6], -1, { dt }).at(-1);
        assert.ok(out[0] < 40 && Math.abs(out[1] - mod.floorAt(out[0])) <= 3, `out to the lab at dt ${dt}: ${out}`);
        // A jump from anywhere near it still ends inside.
        // (Before, the feet caught the bar's end poking out of the frame over the door and hung there.) 1.05: Jump III.
        for (const jump of [0.7, 1, 1.05, 1.4]) {
          for (let j = 424; j <= 612; j += 4) {
            const path = hold(states, 420, mod.floorAt(420), 1, { dt, jumpAt: j, jump });
            assert.ok(path.at(-1)[0] > 960, `jump ${jump} at ${j}, dt ${dt} ends at ${path.at(-1)}`);
          }
        }
      }
    }
  });

  it('#2158: no other floor has a sill: every gap level with it is walked through, in every state', () => {
    for (const states of everyState()) {
      const bars = mod.barsOf(mod.patternsOf(states));
      for (let k = 1; k <= mod.ROWS; k++) {
        for (let c = 0; c < mod.COLS; c++) {
          for (const dir of [1, -1]) {
            const next = c + dir;
            const floor = (q) => k === mod.ROWS || bars.h.some((b) => b.yi === k && b.a <= q && q < b.b) || (q === 1 && (k === 3 || k === 4));
            if (next < 0 || next >= mod.COLS || !floor(c) || !floor(next)) continue;
            const line = dir > 0 ? c + 1 : c;
            if (bars.v.some((b) => b.line === line && b.k1 < k && k <= b.k2)) continue;
            const mid = (mod.X[c] + mod.X[c + 1]) / 2;
            const goal = (mod.X[next] + mod.X[next + 1]) / 2;
            const at = hold(states, mid, mod.Y[k], dir, { frames: 90 }).find(([x]) => (dir > 0 ? x >= goal : x <= goal));
            assert.ok(at && Math.abs(at[1] - mod.Y[k]) <= 4, `${JSON.stringify(states)} floor ${mod.Y[k]} cell ${c} to ${next}`);
          }
        }
      }
    }
    // Out at the top right onto the end ledge, and back in.
    assert.ok(hold(solved(), 800, mod.Y[1], 1, { frames: 90 }).some(([x, y]) => x > mod.END_BOX.x && Math.abs(y - mod.Y[1]) <= 1));
    assert.ok(hold(solved(), mod.END_BOX.x, mod.Y[1], -1, { frames: 90 }).some(([x, y]) => x < 900 && Math.abs(y - mod.Y[1]) <= 1));
  });

  it('climbs back from the room by the door to the end ledge, one jump at a time', () => {
    const steps = [mod.ROOM.floor, ...mod.ROOM.ledges, mod.END_LEDGE];
    for (let i = 1; i < steps.length; i++) {
      const lo = steps[i - 1];
      const hi = steps[i];
      assert.ok(lo.y - hi.y <= F.JUMP_RISE - 20, `${hi.id} rise ${lo.y - hi.y}`);
      const gap = Math.max(hi.x1 - lo.x2, lo.x1 - hi.x2, 0);
      assert.ok(gap <= 80, `${hi.id} gap ${gap}`);
    }
    // And the floor is no shortcut past the bottom ledge.
    assert.ok(mod.ROOM.floor.y - mod.ROOM.ledges[1].y > F.JUMP_RISE);
  });

  it('puts the ladder from the floor to the upper ledge, the buttons on their walk lines', () => {
    assert.ok(mod.LADDER.x > mod.LEDGES[0].x1 && mod.LADDER.x < mod.LEDGES[0].x2);
    assert.equal(mod.LADDER.top, mod.LEDGES[0].y);
    assert.equal(mod.LADDER.bottom, mod.floorAt(mod.LADDER.x));
    const lines = [mod.floorAt(mod.BUTTONS.t2.x), ...mod.LEDGES.map((l) => l.y)];
    for (const t of mod.TILES) {
      const b = mod.BUTTONS[t.id];
      assert.ok(lines.includes(b.stand), t.id);
      assert.ok(b.y < b.stand && b.stand - b.y < 90, `${t.id} button over its line`);
      assert.ok(b.x < mod.SHAFT.left, `${t.id} on the lab side`);
      assert.ok(Math.abs(b.x - mod.LADDER.x) > 60, `${t.id} clear of the ladder`);
    }
    // Upper button on the upper ledge, middle on the lower, bottom on the floor: as the screens.
    assert.deepEqual(mod.TILES.map((t) => mod.BUTTONS[t.id].stand), [mod.LEDGES[0].y, mod.LEDGES[1].y, mod.floorAt(mod.BUTTONS.t2.x)]);
  });

  it('keeps quoins over walkable lines (or in a gap you jump through)', () => {
    const plats = mod.allPlatforms(solved());
    for (const q of mod.mazeQuoins()) {
      const under = plats.filter((p) => q.x >= Math.min(p.x1, p.x2) && q.x <= Math.max(p.x1, p.x2) && p.y1 >= q.y && p.pc_perm !== 1);
      assert.ok(under.some((p) => p.y1 - q.y <= 170), `quoin ${q.id}`);
    }
    assert.equal(mod.mazeQuoins().length, 12);
  });

  it('makes the bars solid both ways and the shaft\'s top a ceiling', () => {
    for (const p of mod.barPlatforms(mod.startStates())) assert.equal(p.pc_perm, null);
    assert.equal(mod.fixedPlatforms().find((p) => p.id === 'tp_ceiling').pc_perm, 1);
    // Every bar line lies on one of the rows.
    for (const p of mod.barPlatforms(solved())) assert.ok(mod.Y.includes(p.y1));
  });

  it('walks as the maze says, at the game\'s own stepper (reach graph, plain jump)', () => {
    const sweep = (states, gate) => {
      const street = {
        tsid: 'ROOM', bounds: { l: 0, r: mod.W, t: 0, b: mod.H }, platforms: mod.allPlatforms(states), barriers: mod.syncBarriers(mod.makeBarriers(), states, gate),
        walls: [{ id: 'ladder', x: mod.LADDER.x, y: mod.LADDER.top - 24, h: mod.LADDER.bottom - mod.LADDER.top + 24 }], signposts: [], doors: [],
      };
      const { world, graph: g, landingNode } = buildReachGraph(street, { buff: NORMAL_BUFF, scale: 1, wallLandings: true, maxFrames: 400 });
      const r = runArc(world, { x: mod.SPAWN.x, y: mod.SPAWN.y - 2, vx: 0, vy: 0, onGround: false });
      const start = landingNode(r.landed.x, r.landed.y);
      const fwd = g.bfs([start]);
      const back = g.bfs([start], 'rev');
      const lines = new Set();
      const traps = [];
      const trapAt = [];
      for (let n = 0; n < g.x.length; n++) {
        if (!fwd[n] || g.kind[n] !== 's') continue;
        const line = world.graphLines[g.line[n]];
        lines.add(line.id);
        if (!back[n]) { traps.push(`${line.id} ${Math.round(g.x[n])}`); trapAt.push([g.x[n], g.y[n]]); }
      }
      return { lines, traps, trapAt };
    };
    // Every other setting, gate shut or open: nowhere you can get to keeps you.
    for (const s of settings()) {
      if (mod.mazeSolved(s)) continue;
      for (const gate of s.t0 ? [false] : [false, true]) {
        const r = sweep(s, gate);
        // Shut in over a slab, you can still press a button (the maze's own check above: from there every setting leads on).
        if (r.traps.length) assert.ok(r.trapAt.some(([x, y]) => Object.values(mod.BUTTONS).some((b) => Math.hypot(x - b.x, y - b.stand) < mod.BUTTON_REACH)), `${JSON.stringify(s)} ${r.traps.slice(0, 4)}`);
        assert.ok(!r.lines.has('tp_end'), `${JSON.stringify(s)} is no way out`);
      }
    }
    // As you arrive: the lab, its ledges, and the nook at the shaft's foot; no further.
    const start = sweep(mod.startStates(), false);
    assert.deepEqual(start.traps, []);
    assert.ok(![...start.lines].some((id) => id.startsWith('tp_slab') || id === 'tp_end' || id.startsWith('tp_room')), [...start.lines].join(' '));
    // Solved and the voice done: every line, the end ledge and the room by the door, and back from all of it.
    const done = sweep(solved(), true);
    assert.deepEqual(done.traps, []);
    for (const id of ['tp_slab_u', 'tp_slab_l', 'tp_end', 'tp_room_floor', 'tp_room_r1', 'tp_room_r2', 'tp_room_r3', 'tp_room_r4']) assert.ok(done.lines.has(id), id);
    // Before the voice is done, the room by the door waits.
    const shut = sweep(solved(), false);
    assert.ok(shut.lines.has('tp_end') && !shut.lines.has('tp_room_floor'));
  });

  it('never drops you to the rock under the floors: past every end there is a wall or a line below', () => {
    const states = solved();
    const plats = mod.allPlatforms(states).filter((q) => q.pc_perm !== 1);
    const walls = mod.syncBarriers(mod.makeBarriers(), states, true).filter((w) => w.pc_perm === null);
    const bad = [];
    for (const p of plats) {
      for (const [ex, dir] of [[Math.min(p.x1, p.x2), -1], [Math.max(p.x1, p.x2), 1]]) {
        if (plats.some((q) => q !== p && [q.x1, q.x2].includes(ex) && [q.y1, q.y2].includes(ex === p.x1 ? p.y1 : p.y2))) continue; // the next line carries on
        for (let k = 1; k <= 30; k++) {
          const x = ex + dir * k;
          if (x < 0 || x > mod.W) break;
          // A wall between the end and here, at the body's height, stops you first.
          const reach = x + dir * 4;
          if (walls.some((w) => Math.min(ex, reach) <= w.x && w.x <= Math.max(ex, reach) && w.y < p.y1 && w.y + w.h > p.y1 - F.BODY_H)) break;
          if (!plats.some((q) => q !== p && q.y1 >= p.y1 && x >= Math.min(q.x1, q.x2) && x <= Math.max(q.x1, q.x2))) {
            bad.push(`${p.id} ${dir < 0 ? 'left' : 'right'} end, at ${x}`);
            break;
          }
        }
      }
    }
    assert.deepEqual(bad, []);
  });

  it('ships its button art', () => {
    for (const f of ['wall_button_lockOut.webp', 'wall_button_lockIn.webp']) {
      assert.ok(existsSync(join(root, 'public/assets/sprites/quest-rooms/tile_puzzle', f)), f);
    }
    assert.ok(existsSync(join(root, 'public', mod.room.icon)));
  });
});
