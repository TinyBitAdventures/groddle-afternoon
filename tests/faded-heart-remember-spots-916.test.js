/**
 * #916 (Austin 2026-12-02): the Faded Heart's Remember drew the memory for 15 s at the street's one
 * dark spot behind the scenery (phantom-spots-data.js), so players rarely saw it. Glitch chose one of
 * the street's phantom_glitch spawners at random each press (faded_heart.js 77-95,
 * choose_one(spawners)), which is how groups saw several. Now each press picks one of the street's
 * spots (its own spot and points along its item floors), in view when one is, drawn over the
 * middleground's decos. The hunt's own ghost (#801/#864) keeps its one spot.
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REMEMBER_SPOT_STEP, chooseRememberSpot, rememberSpots } from '../public/js/ghost-quest.js?v=98babb85';

const root = join(import.meta.dirname, '..');
const gsjs = join(root, '..', 'glitch-GameServerJS', 'items', 'faded_heart.js');
const floors = [{ x1: 0, y1: 800, x2: 3000, y2: 800 }, { x1: 1000, y1: 500, x2: 1400, y2: 540 }];

it('Glitch picked a random spawner per press (GSJS)', { skip: !existsSync(gsjs) && 'no glitch-GameServerJS' }, () => {
  const src = readFileSync(gsjs, 'utf8');
  assert.match(src, /var spawners = pc\.location\.quests_get_spawners\('phantom_glitch'\);/);
  assert.match(src, /var spawn_point = choose_one\(spawners\);/);
});

it('#916: a street has many spots: its own and points along its item floors', () => {
  const spots = rememberSpots({ x: 2200, y: 800 }, floors);
  assert.deepEqual(spots[0], { x: 2200, y: 800, own: true });
  assert.ok(spots.length >= 8, `${spots.length} spots`);
  for (const p of spots.slice(1)) assert.ok(Math.abs(p.x - 2200) >= REMEMBER_SPOT_STEP / 2 || p.y !== 800, 'none crowds the own spot');
  const upper = spots.filter((p) => p.y < 600);
  assert.ok(upper.length >= 1 && upper.every((p) => p.y >= 500 && p.y <= 540), 'on the sloped ledge too');
  assert.deepEqual(rememberSpots(null, []), []);
});

it('#916: each press picks at random, from the spots in view when any is', () => {
  const spots = rememberSpots({ x: 2200, y: 800 }, floors);
  const view = { x0: 0, x1: 960 };
  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    const pick = chooseRememberSpot(spots, view, () => i / 40);
    assert.ok(pick.spot.x >= 40 && pick.spot.x <= 920, 'in view');
    assert.equal(pick.of, spots.length);
    seen.add(pick.spot.x);
  }
  assert.ok(seen.size >= 2, 'not one fixed spot');
  const far = chooseRememberSpot(spots, { x0: 9000, x1: 9960 }, () => 0);
  assert.equal(far.spot, spots[0], 'none in view: any of them');
  assert.equal(chooseRememberSpot([], view), null);
  // A spot whose ghost would stand above or below the view is not in sight.
  for (let i = 0; i < 20; i++) assert.ok(chooseRememberSpot(spots, { x0: 900, x1: 1500, y0: 300, y1: 700 }, () => i / 20).spot.y < 600, 'the ledge, not the floor below the view');
});

it('#916: Remember draws at the pick, over the decos; the hunt keeps phantomSpotHere', () => {
  const src = readFileSync(join(root, 'public/game.js'), 'utf8');
  const body = src.slice(src.indexOf('function rememberFadedHeartInWorld()'), src.indexOf('// faded_heart.js 95-102'));
  assert.match(body, /rememberSpots\(phantomSpotHere\(\), \(streetPlatforms \|\| \[\]\)\.filter\(isItemFloor\)\)/);
  assert.match(body, /const view = \{ x0: camX, x1: camX \+ horizontalLocationViewWidth\(\), y0: camY, y1: camY \+ LOCATION_VIEW_H \};/);
  assert.match(body, /chooseRememberSpot\(spots, view\)/);
  assert.match(body, /const overDecos = streetUnderDecos\(true\);/);
  const hunt = src.slice(src.indexOf('function spawnPhantomQuestEncounter()'), src.indexOf('function spawnPhantomQuestEncounter()') + 600);
  assert.match(hunt, /const point = phantomSpotHere\(\);/);
});
