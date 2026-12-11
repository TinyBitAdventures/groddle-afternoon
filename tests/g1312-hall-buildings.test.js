/**
 * The Group Hall building grows with its group (Austin 2026-12-02, ours: js/group-hall-upgrades.js
 * HALL_BUILDINGS). The hall street kept the Community Machine Room hut however much its group built.
 * Now the hut gives way to Tiny Speck's group hall placeholders (CC0, coU-decos apartment_exterior
 * group_hall_*_placeholder_bea1, drawn for the halls that never came): the clubhouse once the
 * Community Garden is built, the mansion once the Mining Area is. Each is the door into the group's
 * machine room, as a POL house's art is its door.
 *
 * Run: node --test tests/g1312-hall-buildings.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { FOREST_HALL_BUILDINGS, HALL_BUILDINGS, HALL_ENTRY_DX, HALL_SETBACK, hallBuildingFor, hallStreetAt, isForestHall, MEADOW_HALL_BUILDINGS, isMeadowHall } from '../public/js/group-hall-upgrades.js?v=6b9ddd76';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=7f9e97a5';
import { hallRoomTsid } from '../public/js/group-hall-room.js?v=eec41a69';
import { groupHallStreetFeature as F, resetGroupHallStreet } from '../public/js/features/group-hall-street-feature.js?v=78807cdf';
import { doorDestination } from '../public/js/doors.js?v=051fa645';
import { platformsScreen } from '../public/js/street-model.js?v=b305b14d';
import { nearestSurfaceY } from '../public/js/walk-surface.js?v=fa5ff992';
import { setHallFeatures } from '../public/js/group-hall-lot.js?v=bf0ae0dc';

// The group hall work is held back for players (js/group-hall-lot.js HALL_FEATURES, Austin 2026-12-02); these tests turn it on.
setHallFeatures(true);

const root = join(import.meta.dirname, '..');
const json = (rel) => JSON.parse(readFileSync(join(root, 'public', rel), 'utf8'));
const street = (tsid) => json(`assets/streets/${tsid}.json`);
const manifest = new Set(json('assets/decos/manifest.json'));

describe("the hall building at each level", () => {
  it("is Tiny Speck's art: the clubhouse and the mansion decos ship, at half their 2x PNG", () => {
    assert.deepEqual(Object.keys(HALL_BUILDINGS), ['1', '2']);
    for (const b of Object.values(HALL_BUILDINGS)) {
      assert.ok(manifest.has(b.sprite), b.sprite);
      assert.ok(existsSync(join(root, 'public/assets/decos/groddle', `${b.sprite}.webp`)), b.sprite);
    }
    assert.deepEqual([HALL_BUILDINGS[1].name, HALL_BUILDINGS[2].name], ['clubhouse', 'mansion']);
  });

  for (const [job, hall] of Object.entries(HALL_STREET_JOBS)) {
    it(`job ${job} (${hall.lotName}): level 0 keeps the hut; then the clubhouse, then the mansion, each the machine room's door`, () => {
      const s0 = street(hall.tsid);
      assert.equal(hallStreetAt(structuredClone(s0), 0).hallBuilding, undefined);
      assert.deepEqual(hallStreetAt(structuredClone(s0), 0), s0, 'level 0 is the street as laid');
      const hut = s0.layers.find((l) => l.name === 'middleground').decos.find((d) => d.id === 'deco_group_hall_hut');
      const floor = nearestSurfaceY(platformsScreen(s0), hut.x - s0.bounds.l, hut.y - s0.bounds.t);
      const s = structuredClone(s0);
      for (const level of [1, 2]) {
        hallStreetAt(s, level);
        // The region's own building (the Forest's job 13, lane hallart; the Meadow's job 17, lane hallart2), its door on the entry spot.
        const b = hallBuildingFor(level, job);
        assert.equal(b, isForestHall(job) ? FOREST_HALL_BUILDINGS[level] : isMeadowHall(job) ? MEADOW_HALL_BUILDINGS[level] : HALL_BUILDINGS[level]);
        const mg = s.layers.find((l) => l.name === 'middleground');
        assert.equal(mg.decos.some((d) => d.id === 'deco_group_hall_hut' || String(d.id || '').startsWith('deco_group_hall_ladder_')), false, 'the hut and its ladder go');
        assert.equal(s.platforms.some((p) => p.id === 'plat_group_hall_roof'), false, 'and its roof');
        // A template hall keeps its template's own ladders (js/group-hall-template.js); the hut's goes.
        assert.equal(s.ladders.some((l) => l.id === 'ladder_group_hall_roof'), false);
        assert.equal(s.ladders.length, s0.ladders.length - 1);
        assert.equal(s.doors.length, 1);
        const [door] = s.doors;
        const x = b.src ? hut.x + HALL_ENTRY_DX - b.door : hut.x;
        assert.deepEqual([door.src || door.sprite, door.w, door.h, door.x], [b.src || b.sprite, b.w, b.h, x - s0.bounds.l]);
        assert.equal(s.hallBuildingArt, b.art || 'placeholder');
        // Its floor line (the porch step, the hedge bed) HALL_SETBACK behind the walk.
        assert.ok(Math.abs(door.y - b.foot + HALL_SETBACK - floor) <= 12, `${b.name} at ${door.y}, the walk at ${floor}`);
        assert.equal(doorDestination(door, { current: hall.tsid, siblings: s.doors }).street, hallRoomTsid(job));
        assert.equal(s.hallBuilding, b.name);
      }
    });
  }

  it('the feature builds the street at its level (QA &hallleveldemo, or the group\'s projects)', () => {
    resetGroupHallStreet();
    const hall = HALL_STREET_JOBS[692];
    const at = (level) => {
      const s = street(hall.tsid);
      F.prepareStreet(s, { param: (n) => (n === 'hallleveldemo' ? String(level) : null), query: () => null });
      return s;
    };
    assert.equal(at(0).doors[0].sprite, 'door_asset_community_machine_room_ext');
    // Archimedes Acres is a Meadow hall: the Meadow's own clubhouse and mansion (job 17).
    assert.equal(at(1).doors[0].src, MEADOW_HALL_BUILDINGS[1].src);
    assert.equal(at(2).doors[0].src, MEADOW_HALL_BUILDINGS[2].src);
    const s = street(hall.tsid);
    F.prepareStreet(s, { param: () => null, query: (hook) => (hook === 'groupHallLevel' ? 1 : null) });
    assert.equal(s.hallBuilding, 'clubhouse');
  });
});
