/**
 * Report #836: "I got a notification that the Rube is here to trade with me while in Hauki Seeks
 * Manor, but he never appeared." rube-feature.js spawnRube put him at a random x with the
 * player's own height as the fallback floor (x 84 in Hauki, inside the room's left wall), posted
 * the notice regardless, and his walk stopped at the first gap, where he waited for good.
 * Glitch (locations/inc_npcs.js 48-93): spawn_npc takes the closest floor below the point, else
 * above, then pc.apiPlayerCanReach; with no reachable spot he does not come and no notice goes
 * out. npc_rube.js pathToPlayer / onPathing (548-616) walk him to the player with apiFindPath and
 * path again when a walk ends out of offer range (300 px). Now: the walk graph Game of Crowns' stand-ins
 * run (js/nav-graph.js), walking, jumping and dropping; fading round only when no way exists.
 * Review: a click on his upper body before Hauki's lift opened the lift; the front-most thing wins.
 * Run: node --test tests/rube-spot-836.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { platformsScreen, streetWidth, wallsScreen } from '../public/js/street-model.js?v=4ded635c';
import { streetCanHostRube } from '../public/js/rube.js?v=a09bd964';
import { isInHell } from '../public/js/hell.js?v=7e2d25a8';
import { navStepPoint } from '../public/js/nav-graph.js?v=1b4ad0b8';
import * as crowns from '../public/js/game-of-crowns.js?v=44ed32e6';
import * as nav from '../public/js/nav-graph.js?v=1b4ad0b8';
import {
  RUBE_OFFER_RANGE_PX,
  rubeBeside,
  rubeNav,
  rubePath,
  rubeReaches,
  rubeSpawnSpot,
} from '../public/js/rube-path.js?v=160eab31';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(ROOT, 'public');
const index = JSON.parse(readFileSync(join(pub, 'assets/streets/index.json'), 'utf8')).streets;
const arrivals = JSON.parse(readFileSync(join(pub, 'assets/content/street-arrivals.json'), 'utf8'));
const load = (tsid) => JSON.parse(readFileSync(join(pub, index[tsid].file), 'utf8'));

/** rube-feature.js seeded(): &rubeseed's generator. */
function seeded(seed) {
  let s = (Number(seed) >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Walk him as the feature does: path after path (onPathing re-paths) until beside, within offer range, or no step nearer. */
function walkTo(graph, plats, from, p, legs = 6) {
  let at = { x: from.x, y: from.y };
  const modes = [];
  for (let leg = 0; leg < legs; leg += 1) {
    if (rubeBeside(plats, at, p)) return { at, modes, beside: true };
    const path = rubePath(graph, plats, at, p);
    if (!path.length) break;
    modes.push(...path.slice(1).map((q) => q.mode));
    at = path[path.length - 1];
  }
  return { at, modes, beside: rubeBeside(plats, at, p) || Math.hypot(p.x - at.x, p.y - at.y) <= RUBE_OFFER_RANGE_PX };
}

const streetOf = (tsid) => {
  const street = load(tsid);
  const plats = platformsScreen(street);
  return { street, plats, w: streetWidth(street), graph: rubeNav(plats, wallsScreen(street)) };
};

describe('#836 the walk graph is one module, shared with Game of Crowns', () => {
  it('game-of-crowns.js hands out js/nav-graph.js\'s graph, not a copy', () => {
    for (const fn of ['buildNavGraph', 'findNavPath', 'findNavPathToward', 'nearestNavNode']) assert.equal(crowns[fn], nav[fn], fn);
    const src = readFileSync(join(pub, 'js/game-of-crowns.js'), 'utf8');
    assert.doesNotMatch(src, /function jumpable\(/);
    const feature = readFileSync(join(pub, 'js/features/crowns-feature.js'), 'utf8');
    assert.match(feature, /const segDuration = \(a, b\) => navStepMs\(a, b, \{ walk: AI_SPEED \}\);/);
    assert.match(feature, /\(\{ x: a\.x, y: a\.y \} = navStepPoint\(A, B, u\)\);/);
  });
});

describe('#836 the Rube stands where a way leads to you, and takes it', () => {
  const hauki = streetOf('GA9H1V6OGRU2FSB');
  const player = { x: 803, y: 541 }; // the lift's arrival, as in the report

  it('Hauki Seeks Manor, &rubeseed=1979 (the old spot was x 84, in the wall): a spot he walks from to you', () => {
    const spot = rubeSpawnSpot(hauki.plats, hauki.w, player, seeded(1979), { graph: hauki.graph });
    assert.ok(spot, 'a spot is found');
    assert.equal(rubeReaches(hauki.plats, spot, player, { graph: hauki.graph }), true);
    assert.ok(walkTo(hauki.graph, hauki.plats, spot, player).beside, `from ${spot.x},${spot.y} he never reaches the player`);
    assert.equal(rubeReaches(hauki.plats, { x: 84, y: 541 }, player, { graph: hauki.graph }), false, 'x 84 at the player\'s height is in the wall');
  });

  it('Hauki Seeks Manor: every seed gives a spot he walks from to you', () => {
    const bad = [];
    for (let seed = 1; seed <= 200; seed += 1) {
      const spot = rubeSpawnSpot(hauki.plats, hauki.w, player, seeded(seed), { graph: hauki.graph });
      if (!spot || !walkTo(hauki.graph, hauki.plats, spot, player).beside) bad.push(seed);
    }
    assert.deepEqual(bad, []);
  });

  it('two floors and a gap: he jumps up to you, and drops back down when you go back', () => {
    const floors = [{ x1: 0, y1: 500, x2: 600, y2: 500 }, { x1: 660, y1: 420, x2: 1300, y2: 420 }];
    const graph = rubeNav(floors, []);
    const up = walkTo(graph, floors, { x: 100, y: 500 }, { x: 1100, y: 420 });
    assert.ok(up.beside, `ended at ${up.at.x},${up.at.y}`);
    assert.ok(up.modes.includes('jump'), up.modes.join(','));
    const down = walkTo(graph, floors, up.at, { x: 150, y: 500 });
    assert.ok(down.beside);
    assert.ok(down.modes.some((m) => m === 'drop' || m === 'jump'), down.modes.join(','));
    // A jump arcs above both ends (navStepPoint), as the Crowns stand-ins fly.
    assert.ok(navStepPoint({ x: 600, y: 500 }, { x: 680, y: 420, mode: 'jump' }, 0.5).y < 420);
    // No floor near the player: no spot (then no Rube and no notice).
    assert.equal(rubeSpawnSpot([], 2000, player, Math.random), null);
  });

  it('Justitia Coelum: you move from the floor he came to onto a floor above, and he jumps up after you', () => {
    const jc = streetOf('GA53SMVHGD13MA5');
    const start = { x: 1370, y: 742 };
    const spot = rubeSpawnSpot(jc.plats, jc.w, start, seeded(4), { graph: jc.graph });
    const first = walkTo(jc.graph, jc.plats, spot, start);
    assert.ok(first.beside);
    assert.ok(first.modes.includes('jump'), `jumps up to you: ${first.modes.join(',')}`);
    // Now the player goes back to where he spawned (another floor): he paths there.
    const second = walkTo(jc.graph, jc.plats, first.at, { x: spot.x, y: spot.y });
    assert.ok(second.beside, `ended at ${second.at.x},${second.at.y}`);
    assert.ok(second.modes.some((m) => m === 'drop' || m === 'jump'), second.modes.join(','));
  });

  it('census: every street he may visit, from every arrival point; a spot is given unless no floor is near you, and it always leads to you', () => {
    let spots = 0;
    const stranded = [];
    const noRoute = new Set();
    for (const [tsid, row] of Object.entries(index)) {
      if (!streetCanHostRube({ hubId: row.hubId, hell: isInHell(tsid, row.hubId) })) continue;
      let s;
      try { s = streetOf(tsid); } catch { continue; }
      if (!s.street.bounds || !s.street.platforms?.length) continue;
      for (const [x, y] of arrivals[tsid] || []) {
        for (const seed of [7, 1979]) {
          const p = { x, y };
          const spot = rubeSpawnSpot(s.plats, s.w, p, seeded(seed), { graph: s.graph });
          if (!spot) { noRoute.add(tsid); continue; }
          spots += 1;
          if (!walkTo(s.graph, s.plats, spot, p).beside) stranded.push(`${tsid} ${row.label} @${x},${y}`);
        }
      }
    }
    assert.ok(spots > 5000, `${spots} spots`);
    assert.deepEqual(stranded.slice(0, 10), []);
    // Arrival points with no item floor near them (the gut tubes, the deep sea, an x off the street): no Rube there.
    assert.ok(noRoute.size <= 8, [...noRoute].join(' '));
  });
});

describe('#836 rube-feature.js: notice only once he is placed; he paths to you over the graph', () => {
  const src = readFileSync(join(pub, 'js/features/rube-feature.js'), 'utf8');
  const spawn = src.slice(src.indexOf('function spawnRube('), src.indexOf('function removeRube('));

  it('spawnRube takes rubeSpawnSpot over the walk graph and bails before the notice when there is none', () => {
    assert.match(spawn, /const spot = rubeSpawnSpot\(engine\.platforms, engine\.worldW \|\| 2000, p, rng, \{ near, graph: navFor\(engine\) \}\);/);
    assert.match(spawn, /if \(!spot\) \{[^}]*return false;\s*\}/);
    assert.ok(spawn.indexOf('if (!spot)') < spawn.indexOf('pushActivity?.(RUBE_TEXT.arrived)'), 'the notice comes after the spot');
  });

  it('he walks the path (walk, jump, drop) and re-paths when it ends out of offer range (onPathing)', () => {
    const walk = src.slice(src.indexOf('function walkTick('), src.indexOf('function repath('));
    assert.match(walk, /const dur = navStepMs\(A, B, RUBE_PACE\);/);
    assert.match(walk, /const at = navStepPoint\(A, B, rube\.segT \/ dur\);/);
    assert.match(walk, /if \(Math\.hypot\(p\.x - spr\.x, p\.y - spr\.y\) <= RUBE_OFFER_RANGE_PX\) return arrive\(engine\);\s*if \(!planPath\(engine\)\) getStuck\(engine, now\);/);
    assert.match(src, /const path = rubePath\(navFor\(engine\), engine\.platforms \|\| \[\], \{ x: spr\.x, y: spr\.y \}, p\);/);
  });

  it('fading round is only the fallback, with no way to the player', () => {
    const re = src.slice(src.indexOf('function repath('), src.indexOf('function comeRound('));
    assert.ok(re.indexOf('if (planPath(engine))') < re.indexOf('comeRound(engine)'));
  });
});

describe('#836 (review) a click on the Rube in front of the lift is his', () => {
  const game = readFileSync(join(pub, 'game.js'), 'utf8');
  it('a thing drawn in front of a signpost arm, its art under the pointer, takes the click, hover and right-click', () => {
    assert.match(game, /function thingInFrontOfBoard\(signBoard, sx, sy\) \{/);
    assert.match(game, /u\.solid === true && u\.t\.sprite\?\.parent && drawOrderCompare\(drawPath\(u\.t\.sprite\), at\) > 0/);
    assert.match(game, /return board && thingInFrontOfBoard\(board, sx, sy\) \? null : board;/);
    assert.match(game, /signBoard = signBoardUnder\(sx, sy\);\n\s*best = signBoard \? null : pickInteractableAt\(sx, sy\);/);
    assert.match(game, /const signBoard = signBoardUnder\(wx, wy\);/);
    assert.match(game, /const signBoard = signBoardUnder\(sx, sy, hasTouchControls\(window\)/);
  });
});
