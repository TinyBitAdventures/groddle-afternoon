/**
 * Radiant Glare (public/js/quest-rooms/radiant-glare.js): source constants,
 * colour mixing, lamp timing and that each floor is climbable with the
 * ordinary jump only under the intended lighting.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  EXIT_PROMPT_MS,
  FLOORS,
  HINT,
  LAMP_MS,
  RADIANT_FACTS,
  isLit,
  litByTier,
  mixColor,
  radiantLayout,
  rainbowY,
  reachable,
  room,
  tierAt,
  tierSurfaces,
  walkable,
  DARK_MS,
  JUMP,
  initialLight,
  jumpAcross,
  nextColor,
  pieceStates,
  solidRects,
  stepButton,
} from '../public/js/quest-rooms/radiant-glare.js?v=f94ee196';
import { QUEST_ROOMS, roomModulePath } from '../public/js/quest-rooms/catalog.js?v=c1d5dc9c';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const gsjs = (file) => readFileSync(join(root, '../glitch-GameServerJS/quests', file), 'utf8');
const { JUMP_RISE, BODY_H } = RADIANT_FACTS;

/** Lighting for one floor only. */
const lights = (light, colors) => ({ lamps: new Set(), low: new Set(), mixer: new Set(), totem: new Set(), glare: new Set(), [light]: new Set(colors) });
const COLORS = ['red', 'yellow', 'blue', 'orange', 'purple', 'green'];
const standsUnder = (surface, x) => surface.x1 <= x && x <= surface.x2;

describe('Radiant Glare (radiant_glare)', () => {
  it('is the catalog room for both quests and keeps the source rules', () => {
    assert.equal(QUEST_ROOMS.radiant_glare, 'radiant_glare');
    assert.equal(QUEST_ROOMS.radiant_glare_rem, 'radiant_glare');
    assert.equal(roomModulePath('radiant_glare'), './radiant-glare.js');
    assert.equal(room.id, 'radiant_glare');
    const main = gsjs('radiant_glare.js');
    const rem = gsjs('radiant_glare_rem.js');
    // Both copies: 5 * 60 exit delay, solved_puzzle + leave, Alph favor.
    for (const src of [main, rem]) {
      assert.match(src, /5\*60, \{preserve_links: true\}/);
      assert.match(src, /"name"\t\t: "solved_puzzle"/);
      assert.match(src, /"name"\t\t: "leave"/);
      assert.match(src, /stats_add_favor_points\("alph"/);
    }
    assert.match(main, /"prod_tsid"\t: "LIFFFRAHB4A3JHJ"/);
    assert.match(rem, /"prod_tsid"\t: "LIFQ6PP37QB3PDA"/);
    assert.match(main, /"currants"\t: 1500/);
    assert.match(rem, /"currants"\t: 350/);
    assert.equal(EXIT_PROMPT_MS, 5 * 60 * 1000);
    assert.equal(room.durationMs, 0);
    assert.equal(room.exitPromptMs, EXIT_PROMPT_MS);
    assert.equal(room.onLeave, undefined, 'leaving solved sets the default `leave` flag');
    assert.ok(HINT.startsWith("Can't reach a button?"));
  });

  it('mixes the three primaries like paint', () => {
    assert.equal(mixColor(null, null), null);
    assert.equal(mixColor('red', null), 'red');
    assert.equal(mixColor(null, 'blue'), 'blue');
    assert.equal(mixColor('yellow', 'yellow'), 'yellow');
    assert.equal(mixColor('red', 'yellow'), 'orange');
    assert.equal(mixColor('yellow', 'red'), 'orange');
    assert.equal(mixColor('red', 'blue'), 'purple');
    assert.equal(mixColor('blue', 'yellow'), 'green');
  });

  it('shows a colour its own dishes, and a mix both its colours\' (cleops\' pictures of each light)', () => {
    const layout = radiantLayout();
    const lit = (light, c) => layout.platforms.filter((p) => isLit(p, lights(light, [c]))).map((p) => p.id);
    for (const light of ['mixer', 'totem']) for (const [mix, a, b] of [['orange', 'red', 'yellow'], ['purple', 'red', 'blue'], ['green', 'yellow', 'blue']]) {
      assert.deepEqual(lit(light, mix).sort(), [...lit(light, a), ...lit(light, b)].sort(), `${light} ${mix}`);
    }
    // The counts in the pictures.
    assert.deepEqual(COLORS.map((c) => lit('mixer', c).length), [3, 2, 2, 5, 5, 4]);
    assert.deepEqual(COLORS.map((c) => lit('totem', c).length), [3, 3, 4, 6, 7, 7]);
    // A lamp only lights its own dishes.
    assert.ok(!layout.platforms.some((p) => p.light === 'mixer' && isLit(p, lights('totem', ['purple']))));
  });

  it('times the orb lamps, and steps a button red, yellow, blue, red with a dark moment that still holds you', () => {
    const now = 1_000_000;
    const state = initialLight();
    state.lampUntil.yellow = now + LAMP_MS;
    state.lampUntil.mixer = now + LAMP_MS;
    assert.deepEqual([...litByTier(state, now).lamps], ['yellow']);
    assert.deepEqual([...litByTier(state, now).low], ['blue'], 'the fourth orb is the mixer room\'s own lamp');
    assert.equal(litByTier(state, now + LAMP_MS).lamps.size, 0, 'the lamp is out after LAMP_MS');
    assert.equal(LAMP_MS, 10_000);
    assert.deepEqual([null, 'red', 'yellow', 'blue'].map(nextColor), ['red', 'yellow', 'blue', 'red']);
    stepButton(state, 'totem', 'a', now);
    assert.equal(litByTier(state, now + 1).totem.size, 0, 'nothing was lit before');
    const t = now + DARK_MS + 1;
    assert.deepEqual([...litByTier(state, t).totem], ['red']);
    stepButton(state, 'totem', 'a', t);
    assert.deepEqual([...litByTier(state, t + 1).totem], ['red'], 'red still holds you while it is dark');
    assert.equal(pieceStates(state, t + 1).get('cone_t_red'), false, 'but no light shows');
    assert.equal(pieceStates(state, t + 1).get('mix_t_off'), true);
    assert.deepEqual([...litByTier(state, t + DARK_MS).totem], ['yellow']);
    assert.equal(pieceStates(state, t + DARK_MS).get('cone_t_yellow'), true);
  });

  /** Ids reached from `start` on a floor under one light's colours, with Glitch's own jump. */
  const reach = (layout, tier, light, colors, start) => reachable(tierSurfaces(layout, tier, lights(light, colors)), start);
  /** An orb a player on the surface touches with one jump. */
  const touches = (surf, orb) => standsUnder({ x1: surf.x1 - 30, x2: surf.x2 + 30 }, orb.x) && surf.y - orb.y >= 0 && surf.y - orb.y <= JUMP_RISE + BODY_H - 10;

  it('floor 1: yellow reaches the blue orb, blue the red orb, red the ladder', () => {
    const layout = radiantLayout();
    const orb = (id) => layout.orbs.find((o) => o.id === id);
    const ladder = layout.ladders[0];
    const can = (colors, o) => {
      const ids = reach(layout, 'lamps', 'lamps', colors, 'rg_floor_lamps');
      return tierSurfaces(layout, 'lamps', lights('lamps', colors)).some((s) => ids.has(s.id) && touches(s, o));
    };
    assert.ok(can([], orb('yellow')), 'the yellow orb is on the floor walk');
    assert.ok(!can([], orb('blue')) && !can([], orb('red')));
    assert.ok(can(['yellow'], orb('blue')) && !can(['yellow'], orb('red')));
    assert.ok(can(['yellow', 'blue'], orb('red')));
    const top = layout.platforms.find((p) => p.light === 'lamps' && standsUnder(p, ladder.x) && p.y === ladder.yBot);
    assert.equal(top?.color, 'red', 'the ladder stands on the last red dish');
    assert.ok(!reach(layout, 'lamps', 'lamps', ['yellow', 'blue'], 'rg_floor_lamps').has(top.id));
    assert.ok(reach(layout, 'lamps', 'lamps', ['yellow', 'blue', 'red'], 'rg_floor_lamps').has(top.id));
    // Once on blue, yellow may go out.
    assert.ok(reach(layout, 'lamps', 'lamps', ['blue', 'red'], 'lamps_blue_2').has(top.id));
  });

  it('floor 2: the fourth orb lights the way to the console; only green reaches the ladder, only purple the bonus quoin', () => {
    const layout = radiantLayout();
    const floor = layout.solids.find((s) => s.id === 'rg_floor_mixer');
    assert.ok(touches(floor, layout.orbs.find((o) => o.id === 'mixer')));
    assert.ok(!reach(layout, 'mixer', 'low', [], 'rg_floor_mixer').has('rg_console'), 'the console is out of reach in the dark');
    assert.ok(reach(layout, 'mixer', 'low', ['blue'], 'rg_floor_mixer').has('rg_console'));
    const ladder = layout.ladders[1];
    const bonus = layout.quoins.find((q) => q.y === 1856);
    for (const color of COLORS) {
      const ids = reach(layout, 'mixer', 'mixer', [color], 'rg_console');
      const on = tierSurfaces(layout, 'mixer', lights('mixer', [color])).filter((s) => ids.has(s.id));
      // Its last dish is a jump under the rungs.
      assert.equal(on.some((s) => standsUnder(s, ladder.x) && s.y - ladder.yBot <= JUMP.rise - 20), color === 'green', `${color} and the ladder`);
      assert.equal(on.some((s) => touches(s, bonus)), color === 'purple', `${color} and the bonus quoin`);
    }
    assert.equal(mixColor(layout.solution.mixer.a, layout.solution.mixer.b), 'green');
    // Both buttons stand on the console, in reach of a player on it.
    const top = layout.solids.find((s) => s.id === 'rg_console');
    for (const b of layout.buttons.filter((x) => x.panel === 'mixer')) assert.ok(standsUnder(top, b.x) && top.y - b.y > 0 && top.y - b.y < BODY_H);
  });

  it('floor 3: purple climbs to the slab, blue from the slab to the ledge, purple from up there to the quoins on the right', () => {
    const layout = radiantLayout();
    const ladder = layout.ladders[2];
    const ledge = layout.solids.find((s) => s.id === 'rg_ledge');
    assert.ok(standsUnder(ledge, ladder.x) && ledge.y === ladder.yBot);
    const from = (color, start = 'rg_step_2') => reach(layout, 'totem', 'totem', [color], start);
    assert.deepEqual(layout.solution.totem.map((s) => mixColor(s.a, s.b)), ['purple', 'blue']);
    // From the floor only purple's dishes reach the slab, and only blue's (blue, green, purple) go on from it.
    for (const color of COLORS) assert.equal(from(color).has('rg_totem_slab'), color === 'purple', `${color}, floor to slab`);
    for (const color of COLORS) assert.equal(from(color, 'rg_totem_slab').has('rg_ledge'), ['blue', 'green', 'purple'].includes(color), `${color}, slab to ledge`);
    assert.ok(from('purple', 'totem_blue_2').has('totem_red_2'), 'the dish under the quoins on the right');
    assert.ok(!from('blue', 'totem_blue_2').has('totem_red_2'));
    // In purple the red pole stands between the two dishes on the way (reachable() knows no walls): blue is the way round.
    const pole = layout.poles.find((p) => p.color === 'red');
    const [low, high] = ['totem_blue_1', 'totem_blue_2'].map((id) => layout.platforms.find((p) => p.id === id));
    assert.ok(pole.x1 > high.x2 && pole.x2 < low.x1 + 20 && pole.yTop < high.y && pole.yBot > low.y - 10);
    // The lower button is over the floor; the upper one out of reach from it, which is what the hint is for.
    const step = layout.solids.find((s) => s.id === 'rg_step_2');
    const [a, b] = ['totem_a', 'totem_b'].map((id) => layout.buttons.find((x) => x.id === id));
    assert.ok(step.y - a.y < JUMP_RISE + BODY_H);
    assert.ok(step.y - b.y > JUMP_RISE + BODY_H);
  });

  it('a striped pole is a wall while its light shines, in its colour and its mixes', () => {
    const layout = radiantLayout();
    const up = (c) => solidRects(layout, lights('totem', [c])).map((r) => r.id).filter((id) => id.startsWith('pole_')).sort();
    assert.deepEqual(COLORS.map((c) => up(c).join()), ['pole_red', 'pole_yellow', 'pole_blue', 'pole_red,pole_yellow', 'pole_blue,pole_red', 'pole_blue,pole_yellow']);
    assert.deepEqual(solidRects(layout, litByTier({})).map((r) => r.id), ['riser_1', 'riser_2'], 'dark: only the steps');
  });

  it('keeps every ceiling out of jump reach, so the ladders are the only way up', () => {
    const layout = radiantLayout();
    const ceilings = { lamps: FLOORS.mixer, mixer: FLOORS.totem, totem: FLOORS.glare };
    for (const [tier, ceiling] of Object.entries(ceilings)) {
      const surfaces = [...layout.platforms.filter((p) => p.tier === tier), ...layout.solids.filter((s) => tierAt(s.y) === tier)];
      for (const s of surfaces) assert.ok(s.y - ceiling > JUMP_RISE + 40, `${s.id} is ${s.y - ceiling} px under its ceiling`);
    }
    for (const l of layout.ladders) assert.ok(Object.values(FLOORS).includes(l.yTop), `${l.id} tops out on a floor`);
    for (const p of layout.platforms) assert.ok(p.x1 >= 0 && p.x2 <= RADIANT_FACTS.W, p.id);
  });

  it('floor 4: the rainbow is a jump from the floor and holds three quoins over the EXIT', () => {
    const layout = radiantLayout();
    // A good 24 px of either end is in a jump's reach with 6 px to spare, not only the very tip (played by keyboard 2026-12-30).
    const inReach = [];
    for (let x = 0; x <= RADIANT_FACTS.W; x += 1) if (rainbowY(x) != null && FLOORS.glare - rainbowY(x) <= JUMP_RISE - 6) inReach.push(x);
    assert.ok(inReach.filter((x) => x < 500).length >= 24 && inReach.filter((x) => x > 500).length >= 24, inReach.join());
    assert.ok(FLOORS.glare - rainbowY(130) > 50, 'you walk past under its ends, never onto them');
    assert.ok(FLOORS.glare - rainbowY(502) > BODY_H + 60, 'room to walk under the crown');
    const arch = layout.quoins.slice(-3);
    for (const q of arch) assert.ok(rainbowY(q.x) - q.y < BODY_H && rainbowY(q.x) > q.y, 'touched walking the arch');
    assert.ok(layout.door.x > 200 && layout.door.x < 800);
    // walkable() always includes floors, console, slab, ledge and the arch.
    const lines = walkable(layout, litByTier({}));
    for (const id of ['rg_floor_lamps', 'rg_console', 'rg_totem_slab', 'rg_ledge', 'rg_rainbow_130']) assert.ok(lines.some((l) => l.id === id), id);
    assert.ok(!lines.some((l) => /^rg_(lamps|low|mixer|totem)_(red|yellow|blue)/.test(l.id)), 'no dish while dark');
  });

  it('jumps as Glitch did (GSJS config_base.js normal)', () => {
    assert.equal(room.clientJump, true);
    assert.equal(JUMP.rise, 142);
    assert.ok(Math.abs(JUMP.vy ** 2 / (2 * JUMP.g) - JUMP.rise) < 6);
    assert.ok(jumpAcross(0) > 300 && jumpAcross(JUMP.rise + 1) === 0);
  });
});

describe('Radiant Glare: built of the pictures\' pieces, nothing drawn', () => {
  const src = readFileSync(join(root, 'public/js/quest-rooms/radiant-glare.js'), 'utf8');

  it('draws the measured layout, Tiny Speck\'s own shipped pieces, and only words and the buttons over it', async () => {
    const { LAYOUT } = await import('../public/js/quest-rooms/radiant-glare-layout.js?v=a87e978f');
    assert.deepEqual(LAYOUT.size, [RADIANT_FACTS.W, RADIANT_FACTS.H]);
    assert.match(src, /measuredView\(ctx\.engine, LAYOUT,/);
    assert.doesNotMatch(src, /light-rig-art|kit\.deco\(|kit\.gradient|kit\.glow|drawLadder|bezierCurveTo|\.ellipse\(|\.roundRect\(|\.lineTo\(|\.stroke\(/);
    // The only shapes are the click boxes.
    for (const m of src.matchAll(/\.fill\(([^)]*)\)/g)) assert.match(m[1], /alpha: 0\.001/);
    for (const d of new Set(LAYOUT.layers.flatMap((l) => l.decos.map((q) => q[0])))) {
      assert.ok(!/^gz_/.test(d), `${d} is Tiny Speck's`);
      assert.ok(existsSync(join(root, `public/assets/decos/groddle/${d}.webp`)), `${d} ships`);
    }
    for (const b of ['lockOut', 'lockIn']) assert.ok(existsSync(join(root, `public/assets/sprites/quest-rooms/clubhouse/wall_button_${b}.webp`)));
  });

  it('shows and hides every lit piece, and every state has its pieces', async () => {
    const { LAYOUT } = await import('../public/js/quest-rooms/radiant-glare-layout.js?v=a87e978f');
    const inArt = new Set(LAYOUT.layers.flatMap((l) => l.decos.map((d) => d[7])).filter(Boolean).map((id) => id.replace(/_\d+$/, '')));
    const start = pieceStates(initialLight(), 0);
    assert.deepEqual([...start.keys()].sort(), [...inArt].sort());
    // At the start: the orbs out, both mixers' lamps out, nothing lit.
    assert.deepEqual([...start].filter(([, v]) => v).map(([k]) => k).sort(), ['mix_m_off', 'mix_t_off', 'orboff_blue', 'orboff_mixer', 'orboff_red', 'orboff_yellow']);
  });

  it('holds you where the dishes are drawn', async () => {
    const { LAYOUT } = await import('../public/js/quest-rooms/radiant-glare-layout.js?v=a87e978f');
    const drawn = LAYOUT.layers.flatMap((l) => l.decos).filter((d) => /^dish_/.test(d[7] || ''));
    const layout = radiantLayout();
    const k = { lamps: 'l', low: 'k', mixer: 'm', totem: 't' };
    for (const p of layout.platforms) for (const c of p.colors) {
      const near = drawn.filter((d) => d[7].startsWith(`dish_${k[p.light]}_${c}_`) && Math.abs(d[1] - p.cx) < 4 && Math.abs(d[2] - d[4] * 0.75 - p.y) < 5);
      assert.equal(near.length, 1, `${p.id} in ${c}`);
    }
  });
});
