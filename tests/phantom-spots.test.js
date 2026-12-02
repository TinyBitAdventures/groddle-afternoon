/**
 * #801 Notice the Unnoticeable: where the half-forgotten Glitch stands (Austin 2026-11-29).
 *
 * Glitch showed each echo at the street's own quest_spawner, under the decos
 * (quests/phantom_glitch.js onEnterLocation 410-439, showPhantom 447-461 under_decos: true), so a
 * hunter peered into a dark place for it ("peer into dark places", the offer). The remake put it
 * 155 px from wherever the player walked in, over the decos. Now: Glitch's spot where the wiki's
 * picture shows it (tools/phantom-spots/glitch-spots.json), else a dark spot behind the scenery
 * chosen from the street's art (tools/phantom-spots/build.py), drawn just below the middleground
 * layer, under all its decos. The quest card names the regions of the cold spots, not the streets.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  OFFICIAL_PHANTOM_HAUNTS,
  choosePhantomHaunts,
  fallbackPhantomSpot,
  phantomRegionsLine,
  phantomSpotFor,
} from '../public/js/ghost-quest.js?v=98babb85';
import { PHANTOM_SPOTS } from '../public/js/phantom-spots-data.js?v=fa4fdb31';

const root = join(import.meta.dirname, '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
const index = JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8')).streets;
const glitch = JSON.parse(readFileSync(join(root, 'tools/phantom-spots/glitch-spots.json'), 'utf8')).spots;
const street = (g) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${g}.json`), 'utf8'));
const gOf = (l) => [l, `G${l.slice(1)}`, l.startsWith('LLI') ? `GLI${l.slice(3)}` : null].find((t) => t && index[t]);
const fn = (name) => {
  const start = game.indexOf(`function ${name}(`);
  assert.ok(start >= 0, name);
  return game.slice(start, game.indexOf('\n}\n', start));
};

describe('#801 the half-forgotten Glitch stands at the street\'s own spot', () => {
  it('has Glitch\'s spot, from the wiki picture, on the 40 haunts that have one', () => {
    assert.equal(glitch.length, 40);
    for (const row of glitch) {
      assert.ok(OFFICIAL_PHANTOM_HAUNTS.includes(row.tsid), row.label);
      const spot = phantomSpotFor(row.tsid);
      assert.deepEqual(spot, { x: row.cam[0] + row.at[0], y: row.cam[1] + row.at[1], glitch: true, overDecos: false }, row.label);
      // The picture is 900 x 600 at 1:1: the feet are in it, and the spot is on the street.
      assert.ok(row.at[0] >= 0 && row.at[0] <= 900 && row.at[1] >= 0 && row.at[1] <= 600, row.label);
      const b = street(gOf(row.tsid)).bounds;
      assert.ok(spot.x > b.l && spot.x < b.r && spot.y > b.t && spot.y <= b.b, row.label);
    }
    // Uko Grips (the report's street): on the rock past the west signpost, as the picture shows.
    assert.deepEqual(phantomSpotFor('GHV12AQNBB32CJ2'), { x: -2410, y: -438, glitch: true, overDecos: false });
  });

  it('has a spot on every street a hunt can pick, inside the street and away from its signposts', () => {
    const available = Object.keys(index);
    const info = (t) => index[t] || null;
    const picks = new Set();
    for (let seed = 0; seed < 40; seed++) {
      // A fresh world's reach: only stand-ins and a few haunts (choosePhantomHaunts' fallback).
      const reach = new Set(available.filter((t, i) => (i + seed) % 3 === 0));
      for (const t of choosePhantomHaunts(available, { seed: `s${seed}`, reachable: reach, info })) picks.add(t);
    }
    for (const t of OFFICIAL_PHANTOM_HAUNTS) if (gOf(t)) picks.add(gOf(t));
    for (const t of picks) {
      const spot = phantomSpotFor(t);
      assert.ok(spot, `${t} ${index[t]?.label}`);
      const s = street(t);
      assert.ok(spot.x >= s.bounds.l && spot.x <= s.bounds.r && spot.y >= s.bounds.t && spot.y <= s.bounds.b, t);
      if (!spot.glitch) {
        for (const sign of s.signposts || []) {
          assert.ok(Math.hypot(spot.x - sign.x, spot.y - sign.y) >= 150, `${index[t].label}: by a signpost`);
        }
      }
    }
    assert.equal(Object.values(PHANTOM_SPOTS).filter((r) => r[2] === 'glitch').length, 40);
  });

  it('finds the farthest floor on a street the builder never saw', () => {
    const floors = [{ x1: 0, y1: 500, x2: 200, y2: 500 }, { x1: 1600, y1: 420, x2: 2000, y2: 440 }];
    assert.deepEqual(fallbackPhantomSpot(floors, 150), { x: 1800, y: 430 });
    assert.deepEqual(fallbackPhantomSpot(floors, 1900), { x: 100, y: 500 });
    assert.equal(fallbackPhantomSpot([], 0), null);
  });

  it('draws an echo in the street\'s middleground under the decos, never beside the arriving player', () => {
    const spawn = fn('spawnPhantomQuestEncounter');
    assert.doesNotMatch(spawn, /155/);
    assert.doesNotMatch(spawn, /zIndex = 44/);
    assert.match(spawn, /const point = phantomSpotHere\(\);/);
    assert.match(spawn, /encounter\.kind === 'echo' \? streetUnderDecos\(point\.overDecos\) : null/);
    assert.match(spawn, /sprite\.zIndex = underDecos\.zIndex;\n\s+underDecos\.layer\.addChild\(sprite\);/);
    assert.match(spawn, /sprite\.zIndex = itemZ\('phantom_glitch'\);/);
    // Just below the middleground layer: under every one of its decos, over the layers behind.
    const under = fn('streetUnderDecos');
    assert.match(under, /c\.label === 'middleground'/);
    assert.match(under, /return \{ layer: bgLayer, zIndex: \(mg\.zIndex \|\| 0\) \+ \(over \? 0\.25 : -0\.25\) \};/);
    // #916: the Faded Heart's memory plays at a random one of the street's spots, in view when one is, over the
    // middleground's decos so it is seen (faded_heart.js 77-95 choose_one; tests/faded-heart-remember-spots-916.test.js).
    const remember = fn('rememberFadedHeartInWorld');
    assert.match(remember, /rememberSpots\(phantomSpotHere\(\)/);
    assert.match(remember, /const overDecos = streetUnderDecos\(true\);/);
    assert.match(remember, /layer: overDecos\?\.layer \|\| entityLayer/);
    assert.doesNotMatch(remember, /samplePlatformPoints/);
  });
});

describe('#801 the quest card names regions, not streets', () => {
  const info = (t) => index[t] || null;
  it('counts the cold spots left by region', () => {
    const line = phantomRegionsLine(['GHV12AQNBB32CJ2', 'LTJ7GRG1VCV1VJD', 'GTJ1F3AER9V139B', 'LHVH2BF13132CUF', 'GA5DVVGJQQ5237U'], info);
    assert.equal(line, '2 in Bortola · 2 in Chakra Phool · 1 in Andra');
    assert.doesNotMatch(line, /Uko Grips|Iljoki|Jamsan|Simpele|Firdaus/);
    assert.equal(phantomRegionsLine(['NOPE'], info), '1 in Ur');
  });

  it('is what the card shows', () => {
    assert.match(game, /: `Cold spots: \$\{phantomRegionsLine\(remaining, \(id\) => STREET_INDEX\.streets\[id\] \|\| null\)\}`;/);
    assert.doesNotMatch(game, /Cold spots: \$\{remaining\n\s+\.map\(\(id\) => STREET_INDEX\.streets\[id\]\?\.label/);
  });
});
