/**
 * Rainbow Run (public/js/quest-rooms/rainbow-run.js + rainbow-run-scene.js + rainbow-run-layout.js, register row G108):
 * the source's 30 coins in 30 seconds and its "You did it!!!"; the room at the 8000 x 2000 of the players' whole-room
 * pictures, built of Tiny Speck's pieces with nothing drawn in code; the quoins where the Snaps and the recordings show
 * them; and every line within Glitch's own jump. Run: node --test tests/quest-room-rainbow-run.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as kit from '../public/js/quest-rooms/kit.js?v=81079b39';
import { COINS_NEEDED, RUN_MS, WIN_CARD_MS, rainbowCoins, rainbowPlatforms, room } from '../public/js/quest-rooms/rainbow-run.js?v=aaab6a92';
import { COIN_UP, H, LADDERS, LINES, SOURCE_COINS, SPAWN, W, lineY, rainbowLadders } from '../public/js/quest-rooms/rainbow-run-scene.js?v=74251c80';
import { LAYOUT } from '../public/js/quest-rooms/rainbow-run-layout.js?v=750848bd';

const SPIKE = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(SPIKE, rel), 'utf8');
const src = read('public/js/quest-rooms/rainbow-run.js');

/** Glitch's own jump (room.clientJump; GSJS config_base.js `normal`): px/s up, gravity, run. A little is kept back. */
const JUMP = { up: 560, g: 1190, run: 320 };
/** How far across a jump carries when it lands `rise` px higher (null: too high). */
function carry(rise) {
  const d = JUMP.up ** 2 - 2 * JUMP.g * rise;
  return d < 0 ? null : (JUMP.run * (JUMP.up + Math.sqrt(d))) / JUMP.g;
}
const points = (name) => {
  const pts = LINES[name];
  const out = [];
  for (let x = pts[0][0]; x <= pts.at(-1)[0]; x += 8) out.push([x, lineY(name, x)]);
  out.push(pts.at(-1));
  return out;
};
const P = Object.fromEntries(Object.keys(LINES).map((n) => [n, points(n)]));
/** Can a player get from line a to line b: a jump, a drop, a step across, or a ladder. */
function goes(a, b) {
  if (LADDERS.some((l) => Math.abs((lineY(a, l.x) ?? 1e9) - l.foot) < 20 && Math.abs((lineY(b, l.x) ?? 1e9) - l.top) < 20)) return true;
  return P[a].some(([x1, y1]) => P[b].some(([x2, y2]) => {
    const c = carry(y1 - y2);
    return c != null && Math.abs(x1 - x2) <= c;
  }));
}

describe('Rainbow Run rules (numismatic_hustle, players/inc_quests.js)', () => {
  it('keeps the 30-second clock, the 30-coin goal and the ready card', () => {
    assert.equal(RUN_MS, 30_000);
    assert.equal(COINS_NEEDED, 30);
    assert.match(src, /Get ready to grab those coins!/);
    assert.match(src, /\(CLICK WHEN READY\)/);
    assert.match(src, /You got them coins but good\./);
    assert.match(src, /How embarrassing\./);
    assert.match(src, /FUTURE_SWING_30/);
    assert.equal(room.clientJump, true);
    assert.ok(!room.ownLight, 'the night meadow keeps the Dametime tint');
  });

  it('ends a won run under "You did it!!!", the card 2500 ms later (inc_quests.js 1282-1294)', () => {
    assert.match(src, /const WIN_RAINBOW = 'rainbow_youdidit'/);
    assert.match(src, /showRainbow\(ctx\.PIXI, WIN_RAINBOW/);
    assert.equal(WIN_CARD_MS, 2500);
    assert.doesNotMatch(src, /goodjob/);
    assert.ok(existsSync(join(SPIKE, 'public/assets/sprites/overlays/rainbow_youdidit@1.25x.webp')));
    const gsjs = join(SPIKE, '../glitch-GameServerJS/players/inc_quests.js');
    if (!existsSync(gsjs)) return;
    assert.match(readFileSync(gsjs, 'utf8'), /show_rainbow\('rainbow_youdidit'\)/);
  });

  it('starts on the column by the big head, as numismatic_hustle.js has it', () => {
    assert.deepEqual(SPAWN, { x: 3653, y: 1816 });
    assert.equal(lineY('column4', SPAWN.x), SPAWN.y);
    const gsjs = join(SPIKE, '../glitch-GameServerJS/quests/numismatic_hustle.js');
    if (!existsSync(gsjs)) return;
    const quest = readFileSync(gsjs, 'utf8');
    assert.match(quest, new RegExp(`x: ?${SPAWN.x - W / 2}, ?y: ?${SPAWN.y - H}|${SPAWN.x - W / 2}[^\\n]*${SPAWN.y - H}`));
  });
});

describe('Rainbow Run is built of Tiny Speck\'s pieces, where the pictures have them', () => {
  const kinds = new Map();
  for (const l of LAYOUT.layers) for (const [n] of l.decos) kinds.set(n, (kinds.get(n) || 0) + 1);

  it('is the pictures\' 8000 x 2000, its far lands in layers of their own size', () => {
    assert.deepEqual(LAYOUT.size, [W, H]);
    assert.deepEqual([W, H], [8000, 2000]);
    assert.deepEqual(LAYOUT.layers.map((l) => l.size?.[0] ?? W), [4000, 5000, 6000, 7000, 8000, 8000]);
  });

  it('draws nothing by hand', () => {
    const all = src + read('public/js/quest-rooms/rainbow-run-scene.js');
    assert.match(src, /measuredView\(ctx\.engine, LAYOUT/);
    assert.doesNotMatch(all, /Graphics|\.stroke\(|\.fill\(|gradient|quest-rooms\/rainbow_run\/(?!coin)/);
  });

  it('has the two planets, both stripes of checks, three flights of stairs, the slide and the statues', () => {
    assert.equal(kinds.get('planet_1_back'), 2);
    assert.equal(kinds.get('planet_1_front'), 2);
    assert.equal(kinds.get('ramp_2'), 2);
    assert.equal(kinds.get('ramp_1'), 1);
    assert.equal(kinds.get('step1_four'), 14);
    for (const n of ['statue_head_1', 'statue_head_2', 'statue_foot_2', 'statue_handpeace', 'arbito_flower_3', 'flower_8']) assert.ok(kinds.get(n), n);
    assert.ok([...kinds].filter(([n]) => n.startsWith('arbito_ladder')).reduce((a, [, c]) => a + c, 0) >= 17);
  });
});

describe('Rainbow Run\'s lines and quoins', () => {
  const coins = rainbowCoins();

  it('reaches every line from the start and comes back to it, with the ordinary jump', () => {
    const names = Object.keys(LINES);
    const from = (start, dir) => {
      const seen = new Set([start]);
      const queue = [start];
      while (queue.length) {
        const a = queue.shift();
        for (const b of names) if (!seen.has(b) && (dir ? goes(a, b) : goes(b, a))) { seen.add(b); queue.push(b); }
      }
      return seen;
    };
    assert.deepEqual(names.filter((n) => !from('column4', true).has(n)), []);
    assert.deepEqual(names.filter((n) => !from('column4', false).has(n)), []);
  });

  it('has every line whole, inside the room, its platforms the points\' own', () => {
    for (const [n, pts] of Object.entries(LINES)) {
      for (let i = 0; i < pts.length; i++) {
        assert.ok(pts[i][0] >= 0 && pts[i][0] <= W && pts[i][1] > 0 && pts[i][1] < H, n);
        if (i) assert.ok(pts[i][0] > pts[i - 1][0], `${n} runs left to right`);
      }
    }
    assert.equal(LINES.ground[0][0], 0);
    assert.equal(LINES.ground.at(-1)[0], W);
    assert.equal(rainbowPlatforms(kit).length, Object.values(LINES).reduce((a, p) => a + p.length - 1, 0));
    assert.deepEqual(rainbowLadders().map((l) => [l.x, l.yTop, l.yBot]), LADDERS.map((l) => [l.x, l.top - 24, l.foot]));
  });

  it('puts the sources\' 72 quoins first, each a quoin\'s height over a line but the arc\'s, the drop\'s and the ladder\'s', () => {
    assert.equal(SOURCE_COINS.length, 72);
    assert.deepEqual(coins.slice(0, 72).map((c) => [c.x, c.y]), SOURCE_COINS.map((c) => [...c]));
    const under = ([x, y]) => Object.keys(LINES).map((n) => lineY(n, x)).filter((v) => v != null).some((v) => Math.abs(v - y - COIN_UP) <= 14);
    const air = SOURCE_COINS.filter((c) => !under(c));
    // The jump off the tree's top (5), the fall off the ribbon (9), up the ladder (4), over the column (2).
    assert.ok(air.every(([x, y]) => (x > 1290 && x < 1650) || (x > 2920 && x < 2960) || (x > 1960 && x < 1972 && y > 1500) || (x > 4550 && x < 4560)), JSON.stringify(air));
  });

  it('has more than enough of them for a run either way', () => {
    assert.ok(coins.length >= 100, `${coins.length}`);
    assert.ok(coins.filter((c) => c.x < SPAWN.x).length >= COINS_NEEDED + 15);
    assert.ok(coins.filter((c) => c.x > SPAWN.x).length >= COINS_NEEDED + 15);
    assert.equal(new Set(coins.map((c) => c.id)).size, coins.length);
  });
});
