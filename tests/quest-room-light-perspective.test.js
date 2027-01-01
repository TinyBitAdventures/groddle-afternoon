/**
 * Walk Toward the Light (public/js/quest-rooms/light-perspective.js): source
 * constants, the light rules (orbs, timers, mixing lamps) and a reachability
 * walk of the intended route against Glitch's own jump (142 px up, jumpAcross
 * for how far), plus the shortcuts that must stay closed, in the pictures' place
 * (light-perspective-art.js, 8000 x 800).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  EXIT_PROMPT_MS,
  LIGHT_ROOM_FACTS,
  LOW,
  ORB_MS,
  SOLUTION,
  bulbInReach,
  bulbXs,
  expireLights,
  initialLightState,
  jumpAcross,
  lightColor,
  lightLayout,
  litClouds,
  mixColor,
  pieceStates,
  pressBulb,
  reachSlab,
  solidRects,
  spanGap,
  standingWalls,
  touchOrb,
  room,
} from '../public/js/quest-rooms/light-perspective.js?v=7b7817e8';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { JUMP_RISE, BODY_H } = LIGHT_ROOM_FACTS;

/**
 * Surfaces standing now: slabs and lit clouds, each cut where a standing wall crosses it (a wall you cannot walk
 * past splits a ledge in two). `key` names a piece, `id` its surface.
 */
function standable(layout, state, now) {
  const walls = solidRects(layout, state, now).filter((r) => r.id.startsWith('wall_'));
  const out = [];
  for (const s of [...layout.slabs, ...litClouds(layout, state, now)]) {
    let x1 = s.x1;
    const cuts = walls.filter((w) => w.yTop < s.y && w.yBot > s.y - BODY_H && w.x2 > s.x1 && w.x1 < s.x2).sort((a, b) => a.x1 - b.x1);
    for (const w of cuts) {
      if (w.x1 > x1) out.push({ id: s.id, key: `${s.id}@${x1}`, x1, x2: w.x1, y: s.y });
      x1 = Math.max(x1, w.x2);
    }
    if (x1 < s.x2) out.push({ id: s.id, key: `${s.id}@${x1}`, x1, x2: s.x2, y: s.y });
  }
  return out;
}

/**
 * One jump from a to b, not through a standing wall. `margin` is the share of Glitch's full reach a player is asked
 * for (the route asks 0.85 of it; the closed shortcuts are closed at all of it).
 */
function hop(a, b, walls = [], margin = 1) {
  const gap = spanGap(a, b);
  const rise = a.y - b.y;
  if (rise > JUMP_RISE || gap > jumpAcross(rise) * margin) return false;
  const lo = Math.min(a.x2, b.x2);
  const hi = Math.max(a.x1, b.x1);
  const top = Math.min(a.y, b.y) - JUMP_RISE;
  return !walls.some((w) => w.x1 < hi && w.x2 > lo && w.yTop < Math.max(a.y, b.y) && w.yBot > top);
}

/** Surface ids reachable from surface `start` by jumps (no ladders, no falls). */
function reach(layout, state, start, now = 0) {
  const all = standable(layout, state, now);
  const walls = solidRects(layout, state, now).filter((r) => r.id.startsWith('wall_'));
  const first = all.filter((s) => s.id === start);
  const seen = new Set(first.map((s) => s.key));
  const queue = [...first];
  while (queue.length) {
    const a = queue.shift();
    for (const b of all) {
      if (!seen.has(b.key) && hop(a, b, walls)) {
        seen.add(b.key);
        queue.push(b);
      }
    }
  }
  return new Set(all.filter((s) => seen.has(s.key)).map((s) => s.id));
}

describe('Walk Toward the Light (light_perspective)', () => {
  it('keeps the source quest facts', () => {
    assert.equal(EXIT_PROMPT_MS, 5 * 60 * 1000);
    assert.equal(room.id, 'light_perspective');
    // The 5 * 60 exit delay is the "Are you stuck?" prompt, not a clock.
    assert.equal(room.durationMs, 0);
    assert.equal(room.exitPromptMs, EXIT_PROMPT_MS);
    const catalog = readFileSync(join(root, 'public/js/quest-rooms/catalog.js'), 'utf8');
    assert.match(catalog, /puzzle_level_light_perspective: 'light_perspective'/);
    assert.match(catalog, /puzzle_level_light_perspective_rem: 'light_perspective'/);
    const quests = JSON.parse(readFileSync(join(root, 'public/assets/content/quests.json'), 'utf8'));
    const all = quests.quests || quests;
    const main = all.puzzle_level_light_perspective;
    const rem = all.puzzle_level_light_perspective_rem;
    assert.deepEqual(main.requirements.map((r) => r.name), ['solved_puzzle']);
    assert.deepEqual(rem.requirements.map((r) => r.name).sort(), ['leave', 'solved_puzzle']);
    assert.equal(main.rewards.currants, 1500);
    assert.equal(main.rewards.favor[0].giant, 'cosma');
    assert.equal(rem.rewards.currants, 350);
    // The reminisce's leave flag rides the runtime default.
    assert.deepEqual(room.onLeave(), {});
  });

  it('puts you where the quest does: -3445, -159 of an 8000 wide street is on the start ledge', () => {
    const layout = lightLayout();
    assert.equal(LIGHT_ROOM_FACTS.W, 8000);
    assert.deepEqual(layout.spawn, { x: 8000 / 2 - 3445, y: 800 - 159 });
    const a = layout.slabs.find((s) => s.id === 'a');
    assert.ok(layout.spawn.x >= a.x1 && layout.spawn.x <= a.x2 && layout.spawn.y === a.y);
    // Glitch's own jump: the pictures' ledges and clouds are spaced for it.
    assert.equal(room.clientJump, true);
    assert.equal(JUMP_RISE, 142);
    assert.ok(Math.abs(jumpAcross(0) - 324) < 1, 'about 320 across, RACES-NOTES');
  });

  it('mixes lamp colours like the footage', () => {
    assert.equal(mixColor([]), null);
    assert.equal(mixColor(['red', null]), 'red');
    assert.equal(mixColor(['red', 'yellow']), 'orange');
    assert.equal(mixColor(['yellow', 'blue']), 'green');
    assert.equal(mixColor(['blue', 'red']), 'purple');
    assert.equal(mixColor(['blue', 'blue']), 'blue');
  });

  it('times orb lights, keeps the floor red on and puts walls out for a while', () => {
    const layout = lightLayout();
    const s = initialLightState(layout);
    assert.equal(lightColor(layout, s, 'l1', 0), null);
    touchOrb(layout, s, 'o1', 1000);
    assert.equal(lightColor(layout, s, 'l1', 1000 + ORB_MS.short - 1), 'yellow');
    assert.equal(lightColor(layout, s, 'l1', 1000 + ORB_MS.short), null);
    assert.ok(expireLights(s, 1000 + ORB_MS.short));
    // Walls stand until their red orb is touched.
    assert.ok(standingWalls(layout, s, 0).some((w) => w.id === 'w1'));
    touchOrb(layout, s, 'o3', 0);
    assert.ok(!standingWalls(layout, s, 100).some((w) => w.id === 'w1'));
    assert.ok(standingWalls(layout, s, ORB_MS.wall + 1).some((w) => w.id === 'w1'));
    // The red bulb on the floor stays on for good, and so does the last wall's dark.
    touchOrb(layout, s, 'o7', 0);
    assert.equal(lightColor(layout, s, 'l4r', 10 * 60 * 1000), 'red');
    touchOrb(layout, s, 'o12', 0);
    assert.ok(!standingWalls(layout, s, 10 * 60 * 1000).some((w) => w.id === 'w5'));
    // Panels: one pick each, pressing again puts it out.
    pressBulb(layout, s, 'pa', 'red');
    pressBulb(layout, s, 'pb', 'blue');
    assert.equal(lightColor(layout, s, 'm1', 0), 'purple');
    pressBulb(layout, s, 'pa', 'yellow');
    assert.equal(lightColor(layout, s, 'm1', 0), 'green');
    pressBulb(layout, s, 'pa', 'yellow');
    assert.equal(lightColor(layout, s, 'm1', 0), 'blue');
    assert.equal(pressBulb(layout, s, 'pb', 'red'), false);
  });

  it('walks the intended route one jump at a time, each within 0.85 of Glitch\'s reach', () => {
    const layout = lightLayout();
    const s = initialLightState(layout);
    let now = 0;
    let at = standable(layout, s, now).find((x) => x.id === 'a');
    let hops = 0;
    for (const step of SOLUTION) {
      now += 400;
      if (step.orb) {
        const o = layout.orbs.find((it) => it.id === step.orb);
        // Each orb floats over where the player stands, within a jump and a head.
        assert.ok(o.x >= at.x1 - 30 && o.x <= at.x2 + 30, `${o.id} over ${at.id}`);
        const up = at.y - o.y;
        assert.ok(up >= 0 && up <= JUMP_RISE + BODY_H, `${o.id} is ${up} px up`);
        touchOrb(layout, s, o.id, now);
      } else if (step.bulb) {
        const [panel, color] = step.bulb;
        const def = layout.panels.find((p) => p.id === panel);
        const bx = bulbXs(def)[def.colors.indexOf(color)];
        const stand = Math.min(Math.max(bx, at.x1), at.x2);
        assert.ok(bulbInReach(def, stand, at.y, bx), `${panel} ${color} reachable from ${at.id}`);
        assert.ok(bulbInReach(def, def.stand.x, def.stand.y, bx) && def.stand.y === at.y, `${panel} pressed from where it says`);
        pressBulb(layout, s, panel, color);
      } else if (step.fall) {
        at = { id: 'low', x1: 0, x2: LIGHT_ROOM_FACTS.W, y: LOW };
      } else if (step.ladder) {
        const l = layout.ladders.find((it) => it.id === step.ladder);
        const top = standable(layout, s, now).find((x) => x.y === l.top && l.x >= x.x1 && l.x <= x.x2);
        assert.ok(top, `ladder ${l.id} reaches a ledge`);
        at = top;
      } else if (step.to) {
        const next = standable(layout, s, now).find((x) => x.id === step.to && step.x >= x.x1 && step.x <= x.x2);
        assert.ok(next, `${step.to} is lit (and open) where it is needed`);
        const walls = solidRects(layout, s, now).filter((r) => r.id.startsWith('wall_'));
        assert.ok(hop(at, next, walls, 0.85), `hop ${at.id} -> ${next.id}`);
        at = next;
        if (layout.slabs.some((x) => x.id === next.id)) reachSlab(s, next.id);
        hops += 1;
      }
    }
    assert.equal(at.id, 'g');
    assert.ok(hops >= 25);
    // The exit door is on the floor under the high ledge, past the last wall, which its orb has put out.
    const g = layout.slabs.find((x) => x.id === 'g');
    const w5 = layout.walls.find((w) => w.id === 'w5');
    assert.ok(layout.door.x > w5.x2 && layout.door.x > g.x1 && layout.door.y === LOW);
    assert.ok(!standingWalls(layout, s, now + 60_000).some((w) => w.id === 'w5'));
  });

  it('keeps every section closed without its lights', () => {
    const layout = lightLayout();
    const dark = initialLightState(layout);
    // Nothing lit: the start ledge leads nowhere.
    assert.deepEqual([...reach(layout, dark, 'a')], ['a']);
    // The blue cloud is behind a wall until the red orb is touched.
    const s = initialLightState(layout);
    touchOrb(layout, s, 'o2', 0);
    assert.ok(!reach(layout, s, 'b', 1).has('c1'));
    touchOrb(layout, s, 'o3', 0);
    assert.ok(reach(layout, s, 'b', 1).has('c1'));
    // The second wall stands on the step: past it only once its orb is touched.
    const w = initialLightState(layout);
    assert.ok(!standable(layout, w, 0).some((x) => x.id === 'c2' && x.x1 <= 2690 && x.x2 >= 2690 && x.x1 <= 2400));
    touchOrb(layout, w, 'o4', 0);
    assert.ok(standable(layout, w, 1).some((x) => x.id === 'c2' && x.x1 === 2400 && x.x2 === 2846));
    // Yellow and blue alone cannot cross the "fall" gap.
    const f = initialLightState(layout);
    touchOrb(layout, f, 'o4', 0);
    touchOrb(layout, f, 'o5', 0);
    touchOrb(layout, f, 'o6', 0);
    assert.ok(!reach(layout, f, 'c2', 1).has('d'));
    touchOrb(layout, f, 'o7', 0);
    assert.ok(reach(layout, f, 'c2', 1).has('d'));
    // Mixing lamp 1: only purple (red + blue) reaches the next ledge.
    for (const [pa, pb, ok] of [['red', null, false], ['yellow', null, false], ['yellow', 'blue', false], [null, 'blue', false], ['red', 'blue', true]]) {
      const m = initialLightState(layout);
      if (pa) pressBulb(layout, m, 'pa', pa);
      if (pb) pressBulb(layout, m, 'pb', pb);
      assert.equal(reach(layout, m, 'd').has('e'), ok, `${pa}+${pb}`);
    }
    // The blue switch hangs where only the yellow (or green) clouds reach.
    const pb = layout.panels.find((p) => p.id === 'pb');
    const [pbx] = bulbXs(pb);
    assert.ok(!bulbInReach(pb, pbx, LOW));
    assert.ok(!bulbInReach(pb, pbx, layout.slabs.find((x) => x.id === 'd').y));
    const m1y2 = layout.clouds.find((c) => c.id === 'm1y2');
    assert.ok(bulbInReach(pb, m1y2.x1, m1y2.y, pbx));
    const y = initialLightState(layout);
    pressBulb(layout, y, 'pa', 'yellow');
    assert.ok(reach(layout, y, 'd').has('m1y2'));
    // Green brings you back up to the red/yellow switch.
    pressBulb(layout, y, 'pb', 'blue');
    assert.ok(reach(layout, y, 'm1g1').has('d'));
    // Mixing lamp 2: of all nine pairs only red + yellow (orange) crosses, once the third wall is out.
    const colors = ['red', 'yellow', 'blue'];
    for (const a of colors) {
      for (const b of colors) {
        const m = initialLightState(layout);
        pressBulb(layout, m, 'pc', a);
        pressBulb(layout, m, 'pd', b);
        touchOrb(layout, m, 'o8', 0);
        assert.equal(reach(layout, m, 'e', 1).has('f1'), mixColor([a, b]) === 'orange', `${a}+${b}`);
      }
    }
    const o = initialLightState(layout);
    pressBulb(layout, o, 'pc', 'red');
    pressBulb(layout, o, 'pd', 'yellow');
    assert.ok(!reach(layout, o, 'e').has('f1'), 'the third wall stands between the orange clouds and the spotlights');
    // The switches on two floors: the upper from the ledge, the lower from the shelf under it (the ladder joins them).
    const e = layout.slabs.find((x) => x.id === 'e');
    const e2 = layout.slabs.find((x) => x.id === 'e2');
    for (const [id, from, not] of [['pd', e, e2], ['pc', e2, e]]) {
      const p = layout.panels.find((it) => it.id === id);
      for (const bx of bulbXs(p)) {
        assert.ok(bulbInReach(p, bx, from.y, bx), `${id} from ${from.id}`);
        assert.ok(!bulbInReach(p, bx, not.y, bx), `${id} not from ${not.id}`);
      }
    }
    const le = layout.ladders.find((l) => l.id === 'e');
    assert.ok(le.x >= e2.x1 && le.x <= e2.x2 && le.top === e.y);
    // The spotlight run: walls and the dark blue spots hold you back.
    const z = initialLightState(layout);
    assert.ok(!reach(layout, z, 'f1').has('f2'));
    touchOrb(layout, z, 'o11', 0);
    assert.ok(reach(layout, z, 'f1', 1).has('f2'));
    assert.ok(!reach(layout, z, 'f1', 1).has('g'));
    touchOrb(layout, z, 'o9', 0);
    assert.ok(!reach(layout, z, 'f1', 1).has('g'));
    touchOrb(layout, z, 'o10', 0);
    assert.ok(reach(layout, z, 'f1', 1).has('g'));
  });

  it('partitions the floor so a fall returns to its own section', () => {
    const layout = lightLayout();
    const pillars = layout.slabs.filter((s) => s.pillar);
    const bounds = [0, ...pillars.map((s) => s.pillar.x1), LIGHT_ROOM_FACTS.W];
    // Every floor stretch has a way up: a ladder to its ledge, or a ledge a jump up (the start; the shelf under e).
    for (let i = 0; i < bounds.length - 1; i++) {
      const inside = layout.ladders.filter((l) => l.x > bounds[i] + 100 && l.x < bounds[i + 1]);
      const low = layout.slabs.filter((s) => s.x1 < bounds[i + 1] && s.x2 > bounds[i] && LOW - s.y <= JUMP_RISE);
      assert.ok(inside.length + low.length >= 1, `floor ${bounds[i]}-${bounds[i + 1]}`);
      assert.ok(inside.length <= 1, `one ladder in ${bounds[i]}-${bounds[i + 1]}`);
    }
    // The pillars stand until their ledge is reached.
    const s = initialLightState(layout);
    assert.equal(solidRects(layout, s).filter((r) => r.id.startsWith('pillar_')).length, pillars.length);
    reachSlab(s, 'b');
    assert.ok(!solidRects(layout, s).some((r) => r.id === 'pillar_b'));
    // Walls stop above the floor, so nobody is trapped below them; the last stands on it under the high ledge, and
    // both its orbs are past it: you put it out from the ledge, and drop to the door.
    for (const w of layout.walls.filter((it) => it.id !== 'w5')) assert.ok(w.yBot < LOW - 100, w.id);
    const w5 = layout.walls.find((w) => w.id === 'w5');
    const g = layout.slabs.find((x) => x.id === 'g');
    assert.ok(w5.yTop > g.y && w5.yBot === LOW && w5.x1 >= g.x1);
    for (const o of layout.orbs.filter((it) => it.light === 'w5')) assert.ok(o.x > w5.x2, o.id);
    // Orbs and panel bulbs sit where the camera shows them (a jump and a head up).
    for (const o of layout.orbs) {
      const below = layout.slabs.concat(layout.clouds).filter((x) => o.x >= x.x1 - 40 && o.x <= x.x2 + 40 && x.y >= o.y).map((x) => x.y);
      const floor = Math.min(LOW, ...below);
      assert.ok(floor - o.y <= JUMP_RISE + BODY_H, `${o.id}`);
    }
    for (const p of layout.panels) assert.ok(p.stand.y - p.bulbY <= 150);
  });

  it('every lit piece the code shows is in the art, and the start shows what mackenzie\'s picture shows', async () => {
    const { LAYOUT } = await import('../public/js/quest-rooms/light-perspective-art.js?v=3e20e947');
    const ids = new Set(LAYOUT.layers.flatMap((l) => l.decos.map((d) => d[7]).filter(Boolean)));
    const layout = lightLayout();
    const start = pieceStates(layout, initialLightState(layout), 0);
    const missing = [...start.keys()].filter((id) => !ids.has(id) && !/^cone_m1_orange$/.test(id));
    assert.deepEqual(missing, []);
    // At the start: the red poles and their cones, the always-on yellow spot and its cloud, no other cloud.
    for (const id of ['pole_w1', 'polecone_w1', 'pole_w5', 'cone_d1', 'cloud_f1', 'orb_o3', 'dull_o1', 'pillar_b']) assert.equal(start.get(id), true, id);
    for (const id of ['cloud_y1', 'cone_l1', 'cone_d2', 'orb_o1', 'lanton_pa_r', 'cone_m1_purple']) assert.equal(start.get(id), false, id);
  });
  it('#2194: the last pole stands behind the ledge it stands under, with the other four', async () => {
    const { LAYOUT } = await import('../public/js/quest-rooms/light-perspective-art.js?v=3e20e947');
    const layerOf = (fits) => LAYOUT.layers.findIndex((l) => l.decos.some(fits));
    const poles = layerOf((d) => d[7] === 'pole_w5');
    assert.equal(poles, layerOf((d) => d[7] === 'pole_w1'));
    assert.ok(poles < layerOf((d) => d[0] === 'ground_rail_1' && d[1] === 7832), 'the ledge is in front');
  });
});

describe('Walk Toward the Light: built of the pictures\' pieces, nothing drawn', () => {
  it('draws the measured layout and only words over it', async () => {
    const { existsSync } = await import('node:fs');
    const src = readFileSync(join(root, 'public/js/quest-rooms/light-perspective.js'), 'utf8');
    const { LAYOUT } = await import('../public/js/quest-rooms/light-perspective-art.js?v=3e20e947');
    assert.deepEqual(LAYOUT.size, [8000, 800]);
    assert.match(src, /measuredView\(ctx\.engine, LAYOUT,/);
    // No made art, no vector cones, poles, pipes, dishes or floor.
    assert.doesNotMatch(src, /light-rig-art|ledgeStrip|poleSprite|shadeSprite|dishSprite|knobSprite|bezierCurveTo|\.ellipse\(|\.roundRect\(|\.lineTo\(/);
    assert.doesNotMatch(src, /kit\.deco\(/);
    const names = new Set(LAYOUT.layers.flatMap((l) => l.decos.map((d) => d[0])));
    for (const d of names) {
      assert.ok(!/^gz_/.test(d), `${d} is Tiny Speck's`);
    }
    for (const d of ['ground_rail_1', 'ground_rail_filler', 'ladder_tilt_wood_1', 'hanging_lightbulb', 'bling_mushroom_tree_2', 'rookhall_spotlight',
      'arbito_finishline_bar_close', 'treehouselight_round_on_limbo1', 'light_spot', 'treehouselight_lantern_off_limbo1', 'treehouselight_lantern_on_limbo1',
      'puzzletube_off_tube_starter', 'puzzletube_off_elbow_starter', 'floatingplatform_blue_small_01a_newxpblack', 'door_asset_striped_01a_newxpblack', 'firebog_sign_blank_plank']) {
      assert.ok(names.has(d), d);
    }
    for (const d of ['firebog_sign_blank_plank', 'hanging_lightbulb', 'door_asset_striped_01a_newxpblack', 'floatingplatform_blue_small_01a_newxpblack', 'ground_rail_1', 'rookhall_spotlight']) {
      assert.ok(existsSync(join(root, 'public/assets/decos/groddle', `${d}.webp`)), d);
    }
    // The plank's word is the game's lettering, as Radiant Glare's.
    assert.ok(src.includes("kit.label(PIXI, 'EXIT', EXIT_WORD.x, EXIT_WORD.y, { size: 15, fill: 0xf4f1ea, stroke: { color: 0x1d1b22, width: 2 }, weight: '800' })"));
  });

  it('keeps Austin\'s calls of 2026-12-19: the dish, the stone floor, the grey striped door', async () => {
    const { LAYOUT } = await import('../public/js/quest-rooms/light-perspective-art.js?v=3e20e947');
    const src = readFileSync(join(root, 'public/js/quest-rooms/light-perspective.js'), 'utf8');
    const decos = LAYOUT.layers.flatMap((l) => l.decos.map((d) => ({ n: d[0], x: d[1], b: d[2], w: d[3], h: d[4], id: d[7], filters: l.filters })));
    // call 3: every cloud is the blue dish, coloured by its light.
    const clouds = decos.filter((d) => d.id?.startsWith('cloud_'));
    assert.equal(clouds.length, lightLayout().clouds.length);
    for (const c of clouds) {
      assert.equal(c.n, 'floatingplatform_blue_small_01a_newxpblack', c.id);
      assert.ok(c.filters.tintAmount > 0, c.id);
    }
    // #1576: the floor is the ledges' stone with its pale top, the room's whole width.
    const floor = decos.filter((d) => d.n === 'ground_rail_1' && Math.abs(d.b - d.h - 720) < 4);
    assert.ok(Math.min(...floor.map((d) => d.x - d.w / 2)) <= 0 && Math.max(...floor.map((d) => d.x + d.w / 2)) >= 8000);
    // call 5: the striped door, greyed, its click box unchanged.
    const door = decos.find((d) => d.n === 'door_asset_striped_01a_newxpblack');
    assert.equal(door.filters.saturation, -100);
    assert.ok(Math.abs(door.x - lightLayout().door.x) < 1 && Math.abs(door.b - LOW) < 6);
    assert.match(src, /doorHit\.rect\(-55, -150, 110, 150\)/);
    assert.match(src, /Austin's calls[\s\S]*call 3[\s\S]*#1576[\s\S]*call 5/);
  });
});
