/**
 * Report #836: "I got a notification that the Rube is here to trade with me while in Hauki Seeks
 * Manor, but he never appeared." rube-feature.js spawnRube put him at a random x with the
 * player's own height as the fallback floor (x 84 in Hauki, inside the room's left wall), posted
 * the notice regardless, and his walk stopped at the first gap, where he waited for good.
 * Glitch (locations/inc_npcs.js 48-93): spawn_npc takes the closest floor below the point, else
 * above, then pc.apiPlayerCanReach; with no reachable spot he does not come and no notice goes
 * out. npc_rube.js onPathing / pathToPlayer (548-616) walk him to the player again when a walk ends
 * out of offer range.
 * Run: node --test tests/rube-spot-836.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { platformsScreen, streetWidth } from '../public/js/street-model.js?v=a9a05f9d';
import { streetCanHostRube } from '../public/js/rube.js?v=0b98cc11';
import { isInHell } from '../public/js/hell.js?v=9d42ca2d';
import {
  RUBE_SAME_FLOOR_PX,
  playerFloorY,
  rubeReaches,
  rubeSpawnSpot,
  rubeStep,
  rubeWalkTo,
} from '../public/js/rube-path.js?v=64b4f00f';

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

function walksToPlayer(plats, spot, p) {
  const end = rubeWalkTo(plats, spot, p.x);
  return end.reached && Math.abs(end.y - playerFloorY(plats, p)) <= RUBE_SAME_FLOOR_PX;
}

describe('#836 the Rube stands on a floor the player can reach', () => {
  const hauki = load('GA9H1V6OGRU2FSB');
  const plats = platformsScreen(hauki);
  const w = streetWidth(hauki);
  const player = { x: 803, y: 541 }; // the lift's arrival, as in the report

  it('Hauki Seeks Manor, &rubeseed=1979 (the old spot was x 84, in the wall): a spot he walks from to you', () => {
    const spot = rubeSpawnSpot(plats, w, player, seeded(1979));
    assert.ok(spot, 'a spot is found');
    assert.ok(walksToPlayer(plats, spot, player), `from ${Math.round(spot.x)},${Math.round(spot.y)} he never reaches the player`);
  });

  it('Hauki Seeks Manor: every seed gives a spot he walks from to you', () => {
    const bad = [];
    for (let seed = 1; seed <= 300; seed += 1) {
      const spot = rubeSpawnSpot(plats, w, player, seeded(seed));
      if (!spot || !walksToPlayer(plats, spot, player)) bad.push(seed);
    }
    assert.deepEqual(bad, []);
  });

  it('no floor near the player: no spot (then no Rube and no notice)', () => {
    assert.equal(rubeSpawnSpot([], 2000, player, Math.random), null);
    assert.equal(rubeReaches(plats, { x: 84, y: 541 }, player), false, 'x 84 at the player\'s height is in the wall');
  });

  it('his walk stops at a gap even on a long frame (no stepping over it)', () => {
    const floor = [{ x1: 0, y1: 500, x2: 300, y2: 500 }, { x1: 340, y1: 500, x2: 900, y2: 500 }];
    const out = rubeStep(floor, 290, 500, 1, 120);
    assert.equal(out.blocked, true);
    assert.ok(out.x <= 304 && out.x >= 300, `stopped at ${out.x}`);
    assert.equal(rubeReaches(floor, { x: 100, y: 500 }, { x: 700, y: 500 }), false);
    assert.equal(rubeReaches(floor, { x: 400, y: 500 }, { x: 800, y: 500 }), true);
  });

  it('every street he may visit, from every arrival point: a given spot always walks to the player', () => {
    let spots = 0;
    const stranded = [];
    for (const [tsid, row] of Object.entries(index)) {
      if (!streetCanHostRube({ hubId: row.hubId, hell: isInHell(tsid, row.hubId) })) continue;
      let street;
      try { street = load(tsid); } catch { continue; }
      if (!street.bounds || !street.platforms?.length) continue;
      const sp = platformsScreen(street);
      const sw = streetWidth(street);
      for (const [x, y] of arrivals[tsid] || []) {
        for (const seed of [7, 1979]) {
          const p = { x, y };
          const spot = rubeSpawnSpot(sp, sw, p, seeded(seed));
          if (!spot) continue;
          spots += 1;
          if (!walksToPlayer(sp, spot, p)) stranded.push(`${tsid} ${row.label} @${x},${y}`);
        }
      }
    }
    assert.ok(spots > 5000, `${spots} spots`);
    assert.deepEqual(stranded.slice(0, 10), []);
  });
});

describe('#836 rube-feature.js: notice only once he is placed; he walks to you again', () => {
  const src = readFileSync(join(pub, 'js/features/rube-feature.js'), 'utf8');
  const spawn = src.slice(src.indexOf('function spawnRube('), src.indexOf('function removeRube('));

  it('spawnRube takes rubeSpawnSpot and bails before the notice when there is none', () => {
    assert.match(spawn, /const spot = rubeSpawnSpot\(/);
    assert.match(spawn, /if \(!spot\) \{[^}]*return false;\s*\}/);
    assert.ok(spawn.indexOf('if (!spot)') < spawn.indexOf('pushActivity?.(RUBE_TEXT.arrived)'), 'the notice comes after the spot');
    assert.doesNotMatch(spawn, /\?\? p\.y;/, 'no floor at the player\'s height as a fallback');
  });

  it('a stopped Rube looks again (onPathing) and comes round a gap he cannot cross', () => {
    assert.match(src, /function repath\(engine, now\)/);
    assert.match(src, /rubeReaches\(engine\.platforms, \{ x: spr\.x, y: spr\.y \}, p\)/);
    assert.match(src, /function comeRound\(engine\)/);
    assert.match(src, /\(rube\.phase === 'waiting' \|\| rube\.phase === 'stuck'\) && p && now >= rube\.repathAt/);
  });
});
