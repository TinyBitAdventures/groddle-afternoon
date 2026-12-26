/**
 * Regressions for #1432 (Group Hall Library Annex ground seating + pinned garden/rocks on hand-laid
 * halls 692 and 697) and #1434 (Mucid Memes GTJ11TPQUMO197U eastern bog-island platform gap bridges).
 *
 * Run: node --test tests/hall-street-and-mucid-memes-1432-1434.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { HALL_STREET_JOBS, hallStreetEcology, hallUpgradePins } from '../public/js/group-hall-street.js?v=22ed396c';
import { HALL_BOOK_PLACES } from '../public/js/group-hall-books.js?v=f91e741a';
import { HALL_SHRINE_DAIS_ART, HALL_SHRINE_SPOTS } from '../public/js/group-hall-shrine.js?v=67b64d35';
import { hallStreetAt, hallUpgradeCounts } from '../public/js/group-hall-upgrades.js?v=39c307d6';
import { floorYAt, setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import {
  LIBRARY_ANNEX,
  libraryAnnexBaseY,
  libraryAnnexFor,
  libraryAnnexRoofLines,
  libraryAnnexX,
  libraryFrontSpot,
} from '../public/js/group-hall-library.js?v=a3b83b51';
import { STREET_FIXES, applyStreetFixes, streetFixPlatforms } from '../public/js/street-fixes.js?v=b0d20c64';
import { barriersScreen, platformsScreen, streetWidth } from '../public/js/street-model.js?v=4ded635c';
import { NORMAL_BUFF, WALK_MAX, avatarGround, stepAvatar } from '../public/js/avatar-step.js?v=91deacc2';
import { planStreetPlacements, populationForStreet, setStreetEcologyCatalog, streetReservedSpots } from '../public/js/street-ecology.js?v=c5988860';
import { streetGardenBeds } from '../public/js/garden.js?v=35fb79f8';
import { creatureRequests, setCreatureEcology, streetObjectLayout } from '../tools/build-realtime-objects.mjs';
import { HAS_SERVER, serverPath } from '../tools/repos.mjs';

setHallFeatures(true);

const root = join(import.meta.dirname, '..');
const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const readStreet = (tsid) => readJson(`public/assets/streets/${tsid}.json`);
const ecologyCatalog = readJson('public/assets/content/street-ecology.json');
setStreetEcologyCatalog(ecologyCatalog);
setCreatureEcology(ecologyCatalog);

const ALL_JOBS = Object.keys(HALL_STREET_JOBS).sort();

describe('#1432: Group Hall Library Annex ground seating across all 10 halls', () => {
  it('libraryAnnexBaseY seats both the build stage and Annex at or below the lowest ground point across the footprint on all 10 halls', () => {
    assert.equal(ALL_JOBS.length, 10);
    const inset = 24;
    for (const job of ALL_JOBS) {
      const s = readStreet(HALL_STREET_JOBS[job].tsid);
      const plats = platformsScreen(s);
      const place = HALL_BOOK_PLACES[job].bookcase;
      const sx = libraryAnnexX(place.x - s.bounds.l);
      const sy = place.y - s.bounds.t;
      for (const state of ['build', 'built']) {
        const look = libraryAnnexFor(job, state);
        const baseY = libraryAnnexBaseY(plats, sx, sy, look.w, inset);
        const half = look.w / 2 - inset;
        const center = floorYAt(plats, sx, sy);
        const samples = [
          floorYAt(plats, sx - half, floorYAt(plats, sx - half * 0.5, center)),
          floorYAt(plats, sx - half * 0.5, center),
          center,
          floorYAt(plats, sx + half * 0.5, center),
          floorYAt(plats, sx + half, floorYAt(plats, sx + half * 0.5, center)),
        ];
        const maxFloor = Math.max(...samples);
        assert.ok(baseY >= maxFloor - 1e-6, `hall ${job} (${state}): baseY ${baseY} must be >= max footprint floorY ${maxFloor}`);
        // Re-computing baseY with roof lines already added must not snap onto the roof.
        const withRoofs = [...plats, ...libraryAnnexRoofLines(look, { x: sx, y: baseY })];
        assert.equal(libraryAnnexBaseY(withRoofs, sx, sy, look.w, inset), baseY, `hall ${job} (${state}): ignores own roof lines`);
      }
      // Front spot with platforms stays aligned with libraryAnnexBaseY.
      const built = libraryAnnexFor(job, 'built');
      const front = libraryFrontSpot({ x: sx, y: sy }, built, plats);
      assert.equal(front.x, Math.round(sx + built.door.dx), `hall ${job}: front x`);
      assert.equal(front.y, Math.round(libraryAnnexBaseY(plats, sx, sy, built.w)), `hall ${job}: front y aligned with baseY`);
    }
  });

  it('hall 692 (GA51318ODPB2UF7) Bookcase/Library Annex sits on a flat grassy terrace (off the old x=440 cliff rim)', () => {
    const place = HALL_BOOK_PLACES[692].bookcase;
    assert.notEqual(place.x, 440, 'relocated off the sloping cliff rim');
    const s = readStreet(HALL_STREET_JOBS[692].tsid);
    const plats = platformsScreen(s);
    const sx = place.x - s.bounds.l;
    const sy = place.y - s.bounds.t;
    const half = LIBRARY_ANNEX.meadow.w / 2 - 24;
    const ys = [-1, -0.5, 0, 0.5, 1].map((t) => floorYAt(plats, sx + t * half, sy));
    const spread = Math.max(...ys) - Math.min(...ys);
    assert.ok(spread <= 10, `hall 692 Library footprint must be flat (spread ${spread.toFixed(1)} px)`);
  });

  it('#1505: all 10 Group Hall streets have <= 12 px platform Y-spread across the Library Annex footprint', () => {
    assert.equal(ALL_JOBS.length, 10);
    for (const job of ALL_JOBS) {
      const row = HALL_STREET_JOBS[job];
      const s = readStreet(row.tsid);
      const plats = platformsScreen(s);
      const place = HALL_BOOK_PLACES[job].bookcase;
      const sx = libraryAnnexX(place.x - s.bounds.l);
      const sy = place.y - s.bounds.t;
      for (const state of ['build', 'built']) {
        const look = libraryAnnexFor(job, state);
        const half = look.w / 2;
        const fullYs = [];
        for (let dx = -half; dx <= half; dx += 1) fullYs.push(Math.round(floorYAt(plats, sx + dx, sy)));
        const fullSpread = Math.max(...fullYs) - Math.min(...fullYs);
        assert.ok(
          fullSpread <= 12,
          `hall ${job} (${row.tsid}, ${state}): full ${look.w}px footprint spread ${fullSpread} px exceeds 12 px`,
        );
        const insetHalf = half - 24;
        const insetYs = [];
        for (let dx = -insetHalf; dx <= insetHalf; dx += 1) insetYs.push(floorYAt(plats, sx + dx, sy));
        const insetSpread = Math.max(...insetYs) - Math.min(...insetYs);
        assert.ok(
          insetSpread <= 12,
          `hall ${job} (${row.tsid}, ${state}): foundation footprint spread ${insetSpread.toFixed(2)} px exceeds 12 px`,
        );
      }
    }
  });
});

describe('#1432: pinned garden and rocks on hand-laid halls 692 and 697 (client/server parity & shrine stability)', () => {
  const gardensJson = HAS_SERVER && existsSync(serverPath('data', 'gardens.json'))
    ? JSON.parse(readFileSync(serverPath('data', 'gardens.json'), 'utf8'))
    : null;
  const objectsJson = HAS_SERVER && existsSync(serverPath('data', 'objects.json'))
    ? JSON.parse(readFileSync(serverPath('data', 'objects.json'), 'utf8'))
    : null;

  it('hallUpgradePins returns pinned gardenBeds and rockSpots for all 10 Group Halls including 692 and 697', () => {
    for (const job of ALL_JOBS) {
      const pins = hallUpgradePins(job);
      assert.ok(pins, `hall ${job}: pins exist`);
      assert.equal(pins.gardenBeds.length, 1, `hall ${job}: 1 garden bed`);
      assert.deepEqual(
        [pins.gardenBeds[0].cols, pins.gardenBeds[0].rows, pins.gardenBeds[0].gardenType],
        [4, 2, 'default'],
        `hall ${job}: preserves 4x2 default bed`,
      );
      assert.equal(pins.rockSpots.length, 4, `hall ${job}: 4 mine rocks`);
    }
  });

  for (const job of ['692', '697']) {
    it(`hall ${job} (${HALL_STREET_JOBS[job].tsid}): identical garden and rock coordinates with shrine off vs on, zero overlaps, matches server data`, () => {
      const tsid = HALL_STREET_JOBS[job].tsid;
      const raw = readStreet(tsid);
      const streetL2 = hallStreetAt(structuredClone(raw), 2);
      const plats = platformsScreen(streetL2);
      const shrineSpot = HALL_SHRINE_SPOTS[job];
      const shrineObj = {
        giantId: 'cosma',
        shrineSpot: { x: shrineSpot.x - raw.bounds.l, y: floorYAt(plats, shrineSpot.x - raw.bounds.l, shrineSpot.nearY - raw.bounds.t) },
      };

      const planFor = (shrine) => {
        const eco = hallStreetEcology(tsid, hallUpgradeCounts(2), shrine);
        const pop = populationForStreet(tsid, eco, {});
        const plan = planStreetPlacements(plats, creatureRequests(pop, streetL2, ecologyCatalog), {
          worldW: streetWidth(streetL2),
          seed: tsid,
          reserved: streetReservedSpots(streetL2),
        });
        const beds = streetGardenBeds(tsid, plan.groups.gardens || [], pop);
        const obj = streetObjectLayout(streetL2, { ecology: eco });
        return { eco, beds, rocks: obj.rocks };
      };

      const withoutShrine = planFor(null);
      const withShrine = planFor(shrineObj);

      // Identical coordinates whether the Shrine is active or not.
      assert.deepEqual(withShrine.eco.gardenBeds, withoutShrine.eco.gardenBeds, `hall ${job}: gardenBeds invariant under Shrine`);
      assert.deepEqual(withShrine.eco.rockSpots, withoutShrine.eco.rockSpots, `hall ${job}: rockSpots invariant under Shrine`);
      assert.deepEqual(withShrine.beds, withoutShrine.beds, `hall ${job}: planned garden bed invariant under Shrine`);
      assert.deepEqual(withShrine.rocks, withoutShrine.rocks, `hall ${job}: planned rocks invariant under Shrine`);

      // Zero overlap between any rock and the vegetable garden (dx >= 180 px), between rocks (>= 160 px), and clear of Shrine dais.
      const bed = withoutShrine.beds[0];
      assert.equal(bed.bed, 'default', `hall ${job}: bed key stays "default" so planted crops persist`);
      assert.equal(withoutShrine.rocks.length, 4, `hall ${job}: 4 rocks`);
      const shrineScreenX = shrineSpot.x - raw.bounds.l;
      assert.ok(
        Math.abs(bed.x - shrineScreenX) >= HALL_SHRINE_DAIS_ART.w / 2 + 140 + 24,
        `hall ${job}: garden (${bed.x}) clear of shrine (${shrineScreenX})`,
      );
      for (let i = 0; i < withoutShrine.rocks.length; i += 1) {
        const [, cls, rx] = withoutShrine.rocks[i];
        assert.ok(Math.abs(rx - bed.x) >= 180, `hall ${job}: rock ${i} (${cls} @ ${rx}) clear of garden (${bed.x})`);
        assert.ok(
          Math.abs(rx - shrineScreenX) >= HALL_SHRINE_DAIS_ART.w / 2 + 100,
          `hall ${job}: rock ${i} (${cls} @ ${rx}) clear of shrine (${shrineScreenX})`,
        );
        for (let j = i + 1; j < withoutShrine.rocks.length; j += 1) {
          const [, , rx2] = withoutShrine.rocks[j];
          assert.ok(Math.abs(rx - rx2) >= 160, `hall ${job}: rock ${i} (${rx}) and rock ${j} (${rx2}) spaced >= 160 px`);
        }
      }

      // Server data/gardens.json and data/objects.json match client coordinates.
      if (gardensJson) {
        const srvBeds = gardensJson.streets[tsid];
        assert.ok(Array.isArray(srvBeds) && srvBeds.length === 1, `hall ${job}: server gardens.json has bed`);
        assert.deepEqual(
          srvBeds[0],
          [bed.bed, bed.cols, bed.rows, Math.round(bed.x * 10) / 10, Math.round(bed.y * 10) / 10],
          `hall ${job}: client garden matches server gardens.json`,
        );
      }
      if (objectsJson) {
        const srvRocks = objectsJson.streets[tsid]?.upgrades?.mining?.rocks;
        assert.deepEqual(srvRocks, withoutShrine.rocks, `hall ${job}: client rocks match server objects.json`);
      }
    });
  }
});

describe('#1434: Mucid Memes (GTJ11TPQUMO197U) bog-island platform gap bridges', () => {
  const TSID = 'GTJ11TPQUMO197U';

  function walkAcross(streetData, startX, targetX, dir) {
    const platforms = platformsScreen(streetData);
    const barriers = barriersScreen(streetData);
    const worldW = streetWidth(streetData);
    const worldH = streetData.bounds.b - streetData.bounds.t;
    const ground = (x, y, vy) => avatarGround(platforms, x, y, vy, { street: streetData, fallback: worldH });
    const startY = ground(startX, 850, 0);
    assert.ok(startY < 925, `start at x=${startX} stands on an island (y=${startY})`);
    const body = { x: startX, y: startY, vx: 0, vy: 0, onGround: true };
    let maxY = body.y;
    for (let frame = 0; frame < 400; frame += 1) {
      body.vx = dir * WALK_MAX;
      stepAvatar(body, { dt: 1, buff: NORMAL_BUFF, platforms, barriers, worldW, worldH, ground });
      if (body.y > maxY) maxY = body.y;
      if ((dir > 0 && body.x >= targetX) || (dir < 0 && body.x <= targetX)) break;
    }
    return { end: body, maxY };
  }

  it('keeps the source street JSON untouched and applies two idempotent bridge platforms connecting exact endpoints', () => {
    const raw = readStreet(TSID);
    assert.ok(!raw.platforms.some((p) => String(p.id || '').startsWith('fix_')), 'source JSON stays raw XML export');
    assert.ok(STREET_FIXES[TSID], 'Mucid Memes fix exists in STREET_FIXES');
    assert.equal(streetFixPlatforms(TSID).length, 2);

    const beforeCount = raw.platforms.length;
    assert.equal(applyStreetFixes(raw), 2, 'first call adds 2 bridge platforms');
    assert.equal(applyStreetFixes(raw), 0, 'second call is idempotent');
    assert.equal(raw.platforms.length, beforeCount + 2);

    const pLeft = raw.platforms.find((p) => p.id === '_pl1295473029366');
    const pMid = raw.platforms.find((p) => p.id === '_pl1295473034541');
    const pRight = raw.platforms.find((p) => p.id === '_pl1295473037891');
    const gap1 = raw.platforms.find((p) => p.id === 'fix_1434_gap_1');
    const gap2 = raw.platforms.find((p) => p.id === 'fix_1434_gap_2');
    assert.ok(pLeft && pMid && pRight && gap1 && gap2);
    assert.deepEqual([gap1.x1, gap1.y1, gap1.x2, gap1.y2], [pLeft.x2, pLeft.y2, pMid.x1, pMid.y1], 'gap 1 bridges exact endpoints');
    assert.deepEqual([gap2.x1, gap2.y1, gap2.x2, gap2.y2], [pMid.x2, pMid.y2, pRight.x1, pRight.y1], 'gap 2 bridges exact endpoints');
  });

  it('walking both left-to-right and right-to-left across x = 4960..5980 stays on the bog islands (y < 925) and never drops to y = 1000', () => {
    // Control: without the fix, walking across the unbridged gaps drops to y = 1000.
    const unfixed = readStreet(TSID);
    const dropRight = walkAcross(unfixed, 4960, 5980, 1);
    assert.ok(dropRight.maxY >= 995, `unfixed street drops into the bog gap (maxY=${dropRight.maxY})`);

    // With applyStreetFixes: both directions stay smoothly on the islands (y < 925).
    const fixed = readStreet(TSID);
    assert.equal(applyStreetFixes(fixed), 2);
    const ltr = walkAcross(fixed, 4960, 5980, 1);
    assert.ok(ltr.end.x >= 5975, `left-to-right reached x=${ltr.end.x}`);
    assert.ok(ltr.maxY < 925, `left-to-right stayed on islands (maxY=${ltr.maxY})`);
    assert.equal(ltr.end.onGround, true, 'left-to-right ends grounded');

    const rtl = walkAcross(fixed, 5980, 4960, -1);
    assert.ok(rtl.end.x <= 4965, `right-to-left reached x=${rtl.end.x}`);
    assert.ok(rtl.maxY < 925, `right-to-left stayed on islands (maxY=${rtl.maxY})`);
    assert.equal(rtl.end.onGround, true, 'right-to-left ends grounded');
  });
});
