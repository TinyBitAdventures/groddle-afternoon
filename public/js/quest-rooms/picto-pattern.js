/**
 * Picto-Pattern (quests/picto_pattern.js).
 *
 * Source: players/inc_stats.js offers the quest from the familiar once the
 * player passes 34,490 iMG; onStarted makes a private copy of the
 * `picto_pattern` template (prod LIFI3TJSFGD3MIS) with a 5 * 60 second exit
 * delay and preserve_links. Two flags finish it: `solved_puzzle` ("Solved
 * Puzzle") and `leave` ("Complete the Journey"), which onExitLocation sets on
 * any exit; leaving before the puzzle is solved fails the quest. Rewards 1100
 * currants, 110 mood, 110 energy, 110 Ti favor and 11 Cloud 11 Smoothies.
 * items/spinach.js, focusing_orb.js, potion_rainbow_juice.js and
 * potion_alphabet_sauce.js refuse to work in this instance ("I'd say, doing
 * that would give you an unfair advantage.").
 *
 * The template was never released, but players kept whole-street pictures of the room (Picto Pattern_mackenzie.png and
 * three of cleops', one of them solved; reference only), and every piece in them is Tiny Speck's own CC0 art, so the
 * room stands in the pictures' px, 8000 x 600, with each piece where they have it (picto-pattern-art.js, measured by
 * tools/room-pieces). How it plays is the level designer's own run-through (reference video UryaMaICZFg; the other
 * build, 9EgYwbh5g1s, is a different level, puzzle_lvl_pattern_sequence): three stations, each a question cloud, a
 * cloud with the start number in tally marks, a chain of empty clouds joined by dark tubes and a last cloud holding 11.
 * Three buttons, each under a small dyed cloud with its step, and a Reset switch stand along the ground. A press dyes
 * the next cloud and lights the tube that leads to it; the next empty cloud glows. A full chain that makes 11 turns
 * white and lights its last tube, puts an iMG quoin over every cloud, and two arrows come up; you can walk along it. A
 * wrong one lights the last tube, its cloud and the 11 red, and stays so until you press Reset, as in the footage.
 * Nothing holds you at a station: the pictures and the footage show no wall. Past the third, a door on a floating
 * island.
 *
 * Ours, for want of a picture: the walk lines (the ground's is level, where the visitors stand; the chain's runs along
 * the clouds' tops and the tubes), and that the clouds are no ground until their chain is solved.
 *
 * Player scale 0.79 (PC_SCALE; Austin 2026-12-29): Glitch drew the avatar smaller here, its location's pc_scale.
 * Measured from cleops' first picture (research/hunts/room-pieces-2026-12-29/work/avatar-size): she rides a pig, so
 * only her face measures, 30 px wide against 38 at full size, about 0.79 and less certain than Mental Block's. The hit
 * box, head and ladder reach shrink with it (quest-instances pcScale); the jump stays Glitch's 142 px.
 */

import { spawnQuoins, takeQuoins } from './puzzle-kit.js?v=b26827d8';
import { runOutcome } from '../autoplay-log.js?v=55bb4823';
import { measuredView } from '../measured-room.js?v=7f9b2b6e';
import { LAYOUT } from './picto-pattern-art.js?v=d9e53f57';

const ROOM_ID = 'picto_pattern';
export const [W, H] = LAYOUT.size;
/** Where the visitors' feet stand in cleops' three pictures (x 110, 437 and 7250): one level line through the hills. */
export const FLOOR = 528;
/** The location's pc_scale (see the header): cleops' face 30 px wide against 38 at full size. */
export const PC_SCALE = 0.79;

// source: quests/picto_pattern.js desc "Add and subtract until you reach 11."
export const TARGET = 11;
/**
 * source: quests/picto_pattern.js onStarted 96: questInstanceLocation(pc, 'picto_pattern', 0, 0, 5*60, ...). That exit delay is the "Are you stuck?" prompt
 * (players/inc_instances.js 317-357), not a clock: the room stays open until you leave.
 */
export const EXIT_PROMPT_MS = 5 * 60 * 1000;

/** The three stations, as played in the designer's footage. */
export const PUZZLES = Object.freeze([
  Object.freeze({ start: 14, steps: 3, ops: Object.freeze([1, -2, 3]) }),
  Object.freeze({ start: 8, steps: 4, ops: Object.freeze([-1, -2, 3]) }),
  Object.freeze({ start: 1, steps: 6, ops: Object.freeze([4, -2, 3]) }),
]);

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

const OP_NAMES = Object.freeze({ 1: 'Add One', '-1': 'Take One', '-2': 'Take Two', 3: 'Add Three', 4: 'Add Four' });

/** "How does 14 become 11 in three steps?" */
export function questionText(puzzle) {
  return `How does ${puzzle.start} become ${TARGET} in ${NUMBER_WORDS[puzzle.steps] || puzzle.steps} steps?`;
}

/** Where a sequence of steps lands. */
export function applyOps(start, seq) {
  return seq.reduce((n, op) => n + op, start);
}

/** A full chain that makes 11. */
export function checkAnswer(puzzle, seq) {
  return seq.length === puzzle.steps && applyOps(puzzle.start, seq) === TARGET;
}

/** Every distinct set of steps (sorted) that solves a puzzle. */
export function solutionsFor(puzzle) {
  const found = new Set();
  const walk = (seq) => {
    if (seq.length === puzzle.steps) {
      if (checkAnswer(puzzle, seq)) found.add([...seq].sort((a, b) => b - a).join(','));
      return;
    }
    for (const op of puzzle.ops) walk([...seq, op]);
  };
  walk([]);
  return [...found].map((s) => s.split(',').map(Number));
}

/** Tally marks for n: bundles of five (four strokes and a slash) and the rest. */
export function tallyStrokes(n) {
  const v = Math.max(0, Math.floor(n));
  return { fives: Math.floor(v / 5), ones: v % 5 };
}

/** "+III", "-II": the step's sign and strokes, as the clouds show it. */
export function opLabel(op) {
  return `${op < 0 ? '-' : '+'}${'I'.repeat(Math.abs(op))}`;
}

/* ------------------------------------------------------------------ */
/* Layout                                                              */
/* ------------------------------------------------------------------ */

/** id -> { x, foot, w, h } of the layout's named pieces. */
const NAMED = Object.freeze(Object.fromEntries(LAYOUT.layers.flatMap((l) => l.decos).filter((d) => d[7]).map(([, x, foot, w, h, r, , id]) => [id, { x, foot, w, h, r }])));

/**
 * What stands at each station, read off the pictures: where the question's middle line is centred, the numbers' left
 * ends (tally marks for 1, 8 and 14 are not centred on their clouds), and the middles of the buttons and the switch.
 */
const STATIONS = Object.freeze([
  { question: { x: 770.5, y: 377, lines: ['How does 14', 'become 11 in three', 'steps?'] }, tally: [-68, -84, -57, -85], buttons: [[1443.5, 474.5], [1577.5, 474.5], [1708.5, 472.5]], reset: { x: 1886.5, y: 479, text: 444.5 } },
  { question: { x: 2937.5, y: 393, lines: ['How does 8', 'become 11 in four', 'steps?'] }, tally: [-36, -89, -57, -85], buttons: [[3682.5, 475.5], [3818.5, 472.5], [3949.5, 471.5]], reset: { x: 3449.5, y: 463, text: 428.5 } },
  { question: { x: 5145, y: 377, lines: ['How does 1', 'become 11 in six', 'steps?'] }, tally: [2, -94, -51, -87], buttons: [[6010.5, 476.5], [6142.5, 473.5], [6275.5, 474.5]], reset: { x: 5816.5, y: 468, text: 431.5 } },
]);

/**
 * A chain cloud's walk line off its middle and its art's top: [across, down] (fabric_cloud_1 at 250 x 135). It runs along
 * the top edge and down the middle of the two arms, where a jump from the ground lands.
 */
export const CLOUD_TOP = Object.freeze([[-121, 86], [-98, 63], [-78, 56], [-54, 38], [-30, 18], [-6, 4], [16, 2], [36, 12], [60, 30], [84, 44], [120, 80]].map(Object.freeze));
/** A step's sign off its cloud, then its first stroke, the space between strokes and their top; on a cloud and over a button. */
const OP_MARKS = Object.freeze({
  cloud: Object.freeze({ '-1': [-17.5, 7.5], '-2': [-21.5, 1.5], 1: [-21.5, 0], 3: [-18, 6.5], 4: [-28, -4], step: 15, signY: -68, top: -90, w: 5, h: 41, size: 30 }),
  button: Object.freeze({ '-1': [-13, 7], '-2': [-14, 2], 1: [-9, 8], 3: [-18, -4], 4: [-25, -14], step: 9, signY: -30, top: -46, w: 4.5, h: 30, size: 23 }),
});
/** Glitch wrote on the clouds in this brown; the strokes are black. */
const WRITING = 0x40382f;

/** Every station's geometry, the exit island and the room's size. */
export function pictoLayout() {
  const sections = PUZZLES.map((puzzle, i) => {
    const at = STATIONS[i];
    const n = puzzle.steps + 2;
    const chain = [];
    for (let k = 0; k < n; k++) {
      const c = NAMED[`cloud${i}_${k}`];
      chain.push({ k, kind: k === 0 ? 'start' : k === n - 1 ? 'end' : 'slot', x: c.x, foot: c.foot, top: c.foot - c.h, surf: c.foot - c.h + 3 });
    }
    return {
      i,
      puzzle,
      question: at.question,
      tally: at.tally,
      chain,
      buttons: puzzle.ops.map((op, b) => ({ id: `s${i}_op${b}`, op, b, x: at.buttons[b][0], y: at.buttons[b][1] })),
      reset: { id: `s${i}_reset`, x: at.reset.x, y: at.reset.y, text: at.reset.text },
      right: chain[n - 1].x + 260,
    };
  });
  const door = { x: NAMED.door.x, surf: 408 };
  return { sections, door, island: { x1: 7636, x2: 7834, surf: door.surf }, spawn: { x: 110, y: FLOOR }, width: W, floor: FLOOR };
}

/** The top edge of a solved chain at x: the highest of its clouds and tubes (null where there is none). */
function chainTopAt(section, x) {
  let y = Infinity;
  for (const c of section.chain) {
    const d = x - c.x;
    for (let k = 1; k < CLOUD_TOP.length; k++) {
      const [a, ay] = CLOUD_TOP[k - 1];
      const [b, by] = CLOUD_TOP[k];
      if (d >= a && d <= b) y = Math.min(y, c.top + ay + ((by - ay) * (d - a)) / (b - a) + 3);
    }
  }
  for (let k = 0; k < section.chain.length - 1; k++) {
    const [a, b] = [section.chain[k], section.chain[k + 1]];
    if (x < a.x || x > b.x) continue;
    // The tube's upper rail: its foot is the middle of its lower edge, turned about it.
    const t = NAMED[`tube${section.i}_${k}`];
    const r = (t.r * Math.PI) / 180;
    y = Math.min(y, t.foot + Math.tan(r) * (x - t.x) - (t.h - 3) / Math.cos(r));
  }
  return Number.isFinite(y) ? y : null;
}

/** Walk lines over a solved chain, end to end: along the clouds' tops and the tubes between them. */
export function chainPlatforms(section) {
  const first = section.chain[0].x + CLOUD_TOP[0][0];
  const end = section.chain[section.chain.length - 1].x + CLOUD_TOP[CLOUD_TOP.length - 1][0];
  const all = [];
  for (let x = first; x <= end; x += 2) all.push([x, chainTopAt(section, x)]);
  // Where a cloud's arm hangs over the tube that leaves it, the edge drops straight down 16 to 28 px: a step the
  // feet walk under going up it and fall through. Bridge each such step at 45 degrees, above the art, never in it.
  for (let k = 1; k < all.length; k++) all[k][1] = Math.min(all[k][1], all[k - 1][1] + 2);
  for (let k = all.length - 2; k >= 0; k--) all[k][1] = Math.min(all[k][1], all[k + 1][1] + 2);
  // The fewest points that stay within 2 px of the edge.
  const keep = [all[0]];
  let from = 0;
  for (let k = 2; k < all.length; k++) {
    const [ax, ay] = all[from];
    const [bx, by] = all[k];
    const off = all.slice(from + 1, k).some(([x, y]) => Math.abs(ay + ((by - ay) * (x - ax)) / (bx - ax) - y) > 2);
    if (off) {
      from = k - 1;
      keep.push(all[from]);
    }
  }
  keep.push(all[all.length - 1]);
  return keep.slice(1).map(([x, y], k) => ({ id: `pp_s${section.i}_${k}`, x1: Math.round(keep[k][0]), y1: Math.round(keep[k][1]), x2: Math.round(x), y2: Math.round(y), style: 'invisible' }));
}

function basePlatforms(layout) {
  const { island } = layout;
  return [
    { id: 'pp_floor', x1: 0, y1: FLOOR, x2: W, y2: FLOOR, style: 'invisible' },
    { id: 'pp_island', x1: island.x1, y1: island.surf, x2: island.x2, y2: island.surf, style: 'invisible' },
  ];
}

/* ------------------------------------------------------------------ */
/* Drawing                                                             */
/* ------------------------------------------------------------------ */

/** Tally marks for n from their left end: bundles of four strokes and a slash, 55 apart, then the rest. */
function drawTally(g, n, x, y, color = 0x000000) {
  const { fives, ones } = tallyStrokes(n);
  for (let f = 0; f < fives; f++) {
    const at = x + f * 55;
    for (let s = 0; s < 4; s++) g.rect(at + 9 + s * 10, y, 5, 41);
    g.poly([at, y + 15, at + 50, y + 23.5, at + 49.5, y + 28, at - 0.5, y + 20]);
  }
  for (let s = 0; s < ones; s++) g.rect(x + fives * 55 + 4 + s * 10, y, 5, 41);
  g.fill(color);
}

/** "+III" as a sign and strokes, off a cloud's middle and foot (0, 0). */
function opMarks(ctx, op, m) {
  const { PIXI, kit } = ctx;
  const c = new PIXI.Container();
  const [sign, first] = m[op];
  c.addChild(kit.label(PIXI, op < 0 ? '-' : '+', sign, m.signY, { size: m.size, fill: WRITING }));
  const g = new PIXI.Graphics();
  const step = m === OP_MARKS.button && Math.abs(op) > 3 ? 10 : m.step;
  for (let s = 0; s < Math.abs(op); s++) g.rect(first + s * step, m.top, m.w, m.h);
  c.addChild(g.fill(0x000000));
  return c;
}

/** Writing in lines, their middle at (x, y). */
function writing(ctx, lines, x, y, size, pitch, opts = {}) {
  const c = new ctx.PIXI.Container();
  lines.forEach((t, k) => c.addChild(ctx.kit.label(ctx.PIXI, t, 0, (k - (lines.length - 1) / 2) * pitch, { size, fill: opts.fill ?? WRITING })));
  c.position.set(x, y);
  c.rotation = opts.rotation || 0;
  return c;
}

/* ------------------------------------------------------------------ */
/* Room                                                                */
/* ------------------------------------------------------------------ */

export const room = {
  id: ROOM_ID,
  title: 'Picto-Pattern',
  kicker: 'Add and subtract until you reach 11',
  icon: 'assets/sprites/icons/cloud_11_smoothie.webp',
  theme: 'lab',
  hubName: 'Picto Pattern',
  durationMs: 0,
  clientJump: true,
  pcScale: PC_SCALE,
  // The sky is the room's own dusk, as in every picture of it: no Dametime tint over it.
  ownLight: true,
  exitPromptMs: EXIT_PROMPT_MS, // "Are you stuck?" after 5 * 60 (runtime maybeAskStuck)
  leaveText: 'Leave before the puzzle is solved? You will have to start over.',
  travelText: 'Solve the clouds and find the exit, or use Leave.',

  build(ctx) {
    const { PIXI } = ctx;
    const layout = pictoLayout();
    ctx.data.layout = layout;
    ctx.data.solved = layout.sections.map(() => false);
    const view = measuredView(ctx.engine, LAYOUT, { tsid: ROOM_ID, label: 'Picto Pattern' });
    // A scene built without the street renderer (the trap sweep's test engine) has no named pieces.
    const ids = view.decoViews instanceof Map ? view.decoViews : new Map();
    const piece = (id) => ids.get(id) || new PIXI.Container();
    // The names on the two planks, tilted with them: the location's, inc_data_maps_prod.js 18092, and the way out's.
    view.addChild(writing(ctx, ['Picto Pattern'], 117, 383.5, 24, 0, { fill: 0xffffff, rotation: -0.115 }));
    view.addChild(writing(ctx, ['EXIT'], 7731.5, 237, 15, 0, { fill: 0xffffff, rotation: -0.12 }));
    ctx.data.view = {
      sections: layout.sections.map((s) => {
        view.addChild(writing(ctx, s.question.lines, s.question.x, s.question.y, 26, 34));
        const { i, chain } = s;
        const last = chain.length - 1;
        const start = new PIXI.Graphics();
        drawTally(start, s.puzzle.start, chain[0].x + s.tally[0], chain[0].foot + s.tally[1]);
        const end = new PIXI.Graphics();
        view.addChild(start, end);
        return {
          end,
          lit: chain.slice(1).map((_, k) => piece(`lit${i}_${k}`)),
          glow: chain.map((c) => (c.kind === 'slot' ? piece(`glow${i}_${c.k}`) : null)),
          // One dyed cloud and one set of marks a step, on every empty cloud: the press shows its own.
          fill: chain.map((c) => (c.kind === 'slot' ? s.puzzle.ops.map((_, b) => piece(`fill${i}_${c.k}_${b}`)) : null)),
          marks: chain.map((c) => (c.kind === 'slot' ? s.puzzle.ops.map((op) => {
            const m = opMarks(ctx, op, OP_MARKS.cloud);
            m.position.set(c.x, c.foot);
            m.visible = false;
            return view.addChild(m);
          }) : null)),
          bad: [piece(`bad${i}`), piece(`badglow${i}`)],
          arrows: [piece(`arrow${i}_0`), piece(`arrow${i}_1`)],
          endAt: [chain[last].x + s.tally[2], chain[last].foot + s.tally[3]],
        };
      }),
    };
    layout.sections.forEach((s) => s.puzzle.ops.forEach((op, b) => {
      const sign = BUTTON_SIGNS[s.i][b];
      const m = opMarks(ctx, op, OP_MARKS.button);
      m.position.set(sign[0], sign[1]);
      view.addChild(m);
    }));
    ctx.data.state = layout.sections.map(() => ({ filled: [], status: 'open', resolveAt: 0, result: null }));
    layout.sections.forEach((s) => redrawSection(ctx, s.i));
    return {
      label: 'Picto Pattern',
      width: W,
      height: H,
      background: view,
      platforms: basePlatforms(layout),
      spawn: layout.spawn,
    };
  },

  enter(ctx) {
    const { PIXI } = ctx;
    const layout = ctx.data.layout;
    ctx.data.state = layout.sections.map(() => ({ filled: [], status: 'open', resolveAt: 0, result: null }));
    ctx.data.quoins = [];
    ctx.data.wrong = 0;
    ctx.data.presses = 0;
    ctx.data.phase = 'play';
    ctx.data.buttons = [];
    for (const s of layout.sections) {
      for (const b of s.buttons) ctx.data.buttons.push(makeButton(ctx, { ...b, section: s.i }));
      ctx.data.buttons.push(makeButton(ctx, { ...s.reset, section: s.i, reset: true }));
    }
    const doorHit = new PIXI.Graphics();
    doorHit.rect(-50, -158, 100, 158).fill({ color: 0xffffff, alpha: 0.001 });
    doorHit.x = layout.door.x;
    doorHit.y = layout.door.surf;
    ctx.data.door = ctx.register({ classId: 'puzzle_exit_door', label: 'Exit', subtitle: 'The way out', sprite: doorHit });
    redrawAll(ctx);
  },

  tick(ctx) {
    const p = ctx.player;
    const layout = ctx.data.layout;
    if (!p || !layout || !ctx.data.state) return;
    const now = Date.now();
    ctx.data.state.forEach((st, i) => {
      if (st.status === 'checking' && now >= st.resolveAt) resolve(ctx, i);
    });
    // The next empty cloud's glow breathes.
    const breath = 0.8 + Math.sin(now / 250) * 0.2;
    ctx.data.view.sections.forEach((sv) => sv.glow.forEach((g) => {
      if (g?.visible) g.alpha = breath;
    }));
    takeQuoins(ctx, ctx.data.quoins);
  },

  verbs(ctx, target) {
    if (target.ppButton) {
      const label = target.ppButton.reset ? 'Reset' : 'Press';
      return [{ id: 'press', label, enabled: true, tooltip: target.ppButton.reset ? 'Empty the clouds' : `Fill the next cloud with ${opLabel(target.ppButton.op)}` }];
    }
    if (target === ctx.data.door) return [{ id: 'enter', label: 'Enter', enabled: true, tooltip: 'Leave through the door' }];
    return [];
  },

  runVerb(ctx, target, verbId) {
    if (target.ppButton && verbId === 'press') {
      press(ctx, target.ppButton);
      return true;
    }
    if (target === ctx.data.door && verbId === 'enter') {
      exit(ctx);
      return true;
    }
    return false;
  },

  objective(ctx) {
    const st = ctx.data.state || [];
    const i = st.findIndex((s) => s.status !== 'solved');
    const got = (ctx.data.quoins || []).filter((q) => q.taken).length;
    if (i < 0) {
      return {
        text: ctx.data.phase === 'done' ? 'Whew!' : 'Every cloud makes 11. Head right to the exit.',
        stats: [['puzzles', `${PUZZLES.length}/${PUZZLES.length}`], ['quoins', got]],
      };
    }
    const puzzle = PUZZLES[i];
    return {
      text: questionText(puzzle),
      stats: [['puzzle', `${i + 1}/${PUZZLES.length}`], ['steps', `${st[i].filled.length}/${puzzle.steps}`], ['quoins', got]],
    };
  },

  onLeave() {
    // source: onExitLocation sets `leave` on any exit; the runtime fails an unsolved run.
    return { leaveFlag: 'leave' };
  },

  publish(ctx) {
    const st = ctx.data.state || [];
    const i = st.findIndex((s) => s.status !== 'solved');
    ctx.setData('ppSection', String(i < 0 ? PUZZLES.length : i));
    ctx.setData('ppFilled', i < 0 ? '' : st[i].filled.join(','));
    ctx.setData('ppStatus', i < 0 ? 'solved' : st[i].status);
    ctx.setData('ppSolved', String(st.filter((s) => s.status === 'solved').length));
    ctx.setData('ppWrong', String(ctx.data.wrong || 0));
    ctx.setData('ppPresses', String(ctx.data.presses || 0));
    ctx.setData('ppQuoins', String((ctx.data.quoins || []).filter((q) => q.taken).length));
    ctx.setData('ppPhase', ctx.data.phase || '');
    ctx.setData('ppFlag', ctx.hasProgress('solved_puzzle') ? '1' : '0');
  },

  /** G971: every section solved (solve1: the first), the door reached, then out; wrong and reset check section 1. */
  autoplaySteps(ctx, mode) {
    if (mode === 'wrong') return ['wrong'];
    if (mode === 'reset') return ['filled', 'reset'];
    const solves = (ctx.data.layout?.sections || []).map((s) => `solve:${s.i}`);
    if (mode === 'solve1') return solves.slice(0, 1);
    return mode === 'door' ? [...solves, 'door'] : [...solves, 'door', 'exit'];
  },

  async autoplay(ctx, mode) {
    const run = ctx.run;
    const layout = ctx.data.layout;
    const go = async (x, y = FLOOR, ms = 350) => {
      ctx.place(x, y);
      await ctx.wait(ms);
    };
    const pressOp = async (s, op) => {
      const b = ctx.data.buttons.find((x) => x.def.section === s.i && (op === 'reset' ? x.def.reset : x.def.op === op && !x.def.reset));
      await go(b.def.x - 24, FLOOR, 250);
      room.runVerb(ctx, b.target, 'press');
      await ctx.wait(250);
    };
    const settle = async (i) => {
      for (let n = 0; n < 40 && ctx.data.state[i].status === 'checking'; n++) await ctx.wait(150);
    };
    await ctx.wait(600);
    for (const s of layout.sections) {
      if (mode === 'wrong' && s.i === 0) {
        const before = ctx.data.wrong;
        for (const op of [1, 1, 1]) await pressOp(s, op);
        await settle(0);
        const shown = ctx.data.state[0].status;
        // It stays wrong until the switch.
        await pressOp(s, 'reset');
        ctx.step('wrong', ctx.data.wrong === before + 1 && !ctx.data.solved[0] && ctx.data.state[0].status === 'open' && !ctx.data.state[0].filled.length);
        ctx.setData('ppAutoplay', `wrong:${shown}`);
        return 'wrong';
      }
      if (mode === 'reset' && s.i === 0) {
        await pressOp(s, -2);
        ctx.step('filled', ctx.data.state[0].filled.length === 1);
        await pressOp(s, 'reset');
        return ctx.step('reset', ctx.data.state[0].filled.length === 0) ? 'reset' : 'reset-failed';
      }
      const [answer] = solutionsFor(s.puzzle);
      for (const op of answer) await pressOp(s, op);
      await settle(s.i);
      if (!ctx.step(`solve:${s.i}`, ctx.data.solved[s.i] === true)) return `stuck:solve${s.i}`;
      // Walk the lit chain for its quoins.
      for (const c of s.chain) await go(c.x, c.surf, 260);
      await go(s.chain[s.chain.length - 1].x + 120);
      if (mode === 'solve1') return ctx.data.solved[0] ? 'solve1' : 'solve1-failed';
    }
    await go(layout.door.x - 10, layout.door.surf, 500);
    ctx.step('door', ctx.near(layout.door.x, layout.door.surf, 60));
    if (mode === 'door') return 'door';
    room.runVerb(ctx, ctx.data.door, 'enter');
    for (let i = 0; i < 60 && runOutcome(run) !== 'complete'; i++) await ctx.wait(200);
    return ctx.step('exit', ctx.data.phase === 'done' && runOutcome(run) === 'complete') ? 'exited' : 'stuck';
  },
};

/** The small clouds over the buttons: middle and foot, as the pictures have them. */
const BUTTON_SIGNS = Object.freeze([
  [[1441, 461], [1575, 461], [1706, 461]],
  [[3681, 461], [3815, 461], [3946, 461]],
  [[6006, 464], [6140, 461], [6270, 461]],
]);

/** A button (wall_button) or the Reset switch (wall_switch): each has a picture for both of its states. */
function makeButton(ctx, def) {
  const { PIXI, kit } = ctx;
  const c = new PIXI.Container();
  const y = def.y - FLOOR;
  const [rest, pressed] = def.reset
    ? [kit.roomArt(PIXI, 'color_unblocking', 'wall_switch_lockDown', 0, y, { ay: 0.5 }), kit.roomArt(PIXI, 'color_unblocking', 'wall_switch_lockUp', 0, y, { ay: 0.5 })]
    : [kit.roomArt(PIXI, ROOM_ID, 'wall_button_lockOut', 0, y, { ay: 0.5 }), kit.roomArt(PIXI, ROOM_ID, 'wall_button_lockIn', 0, y, { ay: 0.5 })];
  pressed.visible = false;
  c.addChild(rest, pressed);
  if (def.reset) c.addChild(kit.label(PIXI, 'Reset', 0, def.text - FLOOR, { size: 12.5, fill: 0xffffff }));
  c.x = def.x;
  c.y = FLOOR;
  const target = ctx.register({
    classId: 'picto_button',
    label: def.reset ? 'Reset' : `${opLabel(def.op)} (${OP_NAMES[def.op] || 'Step'})`,
    subtitle: def.reset ? 'Empty the clouds' : 'Press',
    sprite: c,
    ppButton: { id: def.id, section: def.section, op: def.op, reset: Boolean(def.reset) },
  });
  const show = (down) => {
    if (rest.destroyed) return;
    rest.visible = !down;
    pressed.visible = down;
  };
  return { def, target, container: c, show, flipped: false };
}

function press(ctx, pb) {
  const st = ctx.data.state?.[pb.section];
  const s = ctx.data.layout.sections[pb.section];
  if (!st || !s) return;
  const button = ctx.data.buttons.find((b) => b.def.id === pb.id);
  if (button) {
    // A button springs back; the switch stays where it was thrown.
    button.flipped = pb.reset ? !button.flipped : true;
    button.show(button.flipped);
    if (!pb.reset) setTimeout(() => button.show(false), 260);
  }
  ctx.data.presses += 1;
  if (st.status === 'solved') {
    ctx.sound('CLICK_FAILURE', { volume: 0.3 });
    return;
  }
  if (pb.reset ? st.status === 'checking' : st.status !== 'open') return;
  if (pb.reset) {
    st.filled = [];
    st.status = 'open';
    st.result = null;
    ctx.sound('CLICK_SUCCESS', { volume: 0.4 });
    redrawSection(ctx, pb.section);
    return;
  }
  st.filled.push(pb.op);
  ctx.sound('CLICK_SUCCESS', { volume: 0.5 });
  if (st.filled.length >= s.puzzle.steps) {
    st.status = 'checking';
    st.resolveAt = Date.now() + 600;
  }
  redrawSection(ctx, pb.section);
}

function resolve(ctx, i) {
  const st = ctx.data.state[i];
  const s = ctx.data.layout.sections[i];
  const end = s.chain[s.chain.length - 1];
  st.result = applyOps(s.puzzle.start, st.filled);
  if (checkAnswer(s.puzzle, st.filled)) {
    st.status = 'solved';
    ctx.data.solved[i] = true;
    // The lit chain becomes cloud you can walk along, with a quoin over every cloud.
    const list = ctx.engine.platforms;
    if (list) list.push(...chainPlatforms(s));
    ctx.data.quoins.push(...spawnQuoins(ctx, s.chain.map((c, k) => ({ id: `s${i}q${k}`, x: c.x + 5, y: c.top - 47, type: 'xp' }))));
    ctx.floatText(end.x, end.surf - 40, `${TARGET}!`, '#f2ffb0');
    if (ctx.data.solved.every(Boolean)) {
      ctx.progress('solved_puzzle');
      ctx.solve();
      ctx.sound('COMPLETE_QUEST_REQUIREMENT', { volume: 0.6 });
      ctx.toast('Solved! The exit is to the right.', 2600);
    } else {
      ctx.sound('ACHIEVEMENT_UNLOCKED', { volume: 0.45 });
    }
  } else {
    // Red until Reset, as the footage's third station is at 156 to 160 s.
    st.status = 'wrong';
    ctx.data.wrong += 1;
    ctx.floatText(end.x, end.surf - 40, `That makes ${st.result}.`, '#ffb3a8');
    ctx.sound('CLICK_FAILURE', { volume: 0.5 });
  }
  redrawSection(ctx, i);
}

function redrawAll(ctx) {
  ctx.data.layout.sections.forEach((s) => redrawSection(ctx, s.i));
}

/** Show the station as it stands: which tubes are lit, what each empty cloud holds, its glow, the arrows and the red. */
function redrawSection(ctx, i) {
  const st = ctx.data.state[i];
  const s = ctx.data.layout.sections[i];
  const sv = ctx.data.view.sections[i];
  const solved = st.status === 'solved';
  const wrong = st.status === 'wrong';
  const last = sv.lit.length - 1;
  sv.lit.forEach((t, k) => { t.visible = k === last ? solved : k < st.filled.length; });
  sv.glow.forEach((g, k) => { if (g) g.visible = st.status === 'open' && k === st.filled.length + 1; });
  s.chain.forEach((c) => {
    if (c.kind !== 'slot') return;
    s.puzzle.ops.forEach((op, b) => {
      const here = st.filled[c.k - 1] === op;
      // A solved chain's clouds are white again, their steps still on them.
      sv.fill[c.k][b].visible = here && !solved;
      sv.marks[c.k][b].visible = here;
    });
  });
  sv.bad.forEach((v) => { v.visible = wrong; });
  sv.arrows.forEach((v) => { v.visible = solved; });
  sv.end.clear();
  drawTally(sv.end, TARGET, sv.endAt[0], sv.endAt[1], wrong ? 0xe8201c : 0x000000);
}

async function exit(ctx) {
  if (ctx.data.phase === 'done') return;
  const { door } = ctx.data.layout;
  if (!ctx.data.solved.every(Boolean)) {
    ctx.toast('Make every chain of clouds add up to 11 first.', 2200);
    return;
  }
  if (!ctx.near(door.x, door.surf, 140)) {
    ctx.toast('Walk up to the door first.', 1800);
    return;
  }
  ctx.data.phase = 'done';
  ctx.sound('DOOR_OPEN', { volume: 0.6 });
  await ctx.wait(400);
  // #674: out by the exit door, a door move (main.js 1172-1182), not a teleport.
  ctx.leave({ transition: ctx.fx(), via: 'door' });
}

export const PICTO_FACTS = Object.freeze({ W, H, FLOOR, NAMED, STATIONS, BUTTON_SIGNS });
