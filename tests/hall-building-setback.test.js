/**
 * A hall building stands behind the walk line (Austin 2026-12-08, the Addingfoot Trip party picture:
 * "the players are too high above the ground, which makes them look floating"). The finished hall's
 * building sank 6 px into the ground (foot + 6), so its wall's foot was under the players' feet and
 * they stood above it, over a band of path. Tiny Speck stood a building's drawn base behind the walk
 * line: the POL house doors on Pitchen Lilliputt 16 to 45 px, the house fronts on Oppidan Avenue 21 to
 * 23, the Community Machine Room hut on Otterlane, Canary Send and Middle Valley Clearing 20 to 34.
 *
 * Run: node --test tests/hall-building-setback.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { LOT_BUILDINGS, LOT_BUILDING_SETBACK, LOT_FIT_SCALES, lotBuilding, lotBuildingTop, lotLayout } from '../public/js/group-hall-lot.js?v=25fd8b34';
import { FOREST_HALL_BUILDINGS, HALL_BUILDINGS, HALL_SETBACK, MEADOW_HALL_BUILDINGS, hallBuildingFor, hallStreetAt } from '../public/js/group-hall-upgrades.js?v=d44ae95e';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=f386afed';
import { platformsScreen } from '../public/js/street-model.js?v=b305b14d';
import { nearestSurfaceY } from '../public/js/walk-surface.js?v=fa5ff992';

// Tiny Speck's range (px the drawn base stands behind the walk line).
const BEHIND = { min: 16, max: 45 };
const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${tsid}.json`), 'utf8'));

describe('a hall building stands behind the walk line', () => {
  it('the lot and the hall street stand back as far', () => {
    assert.equal(HALL_SETBACK, LOT_BUILDING_SETBACK);
  });

  const sets = { placeholder: LOT_BUILDINGS, forest: FOREST_HALL_BUILDINGS, meadow: MEADOW_HALL_BUILDINGS };
  const scales = [1, ...Object.values(LOT_FIT_SCALES).flatMap((s) => Object.values(s))];
  for (const [set, levels] of Object.entries(sets)) {
    for (const [level, art] of Object.entries(levels)) {
      it(`on the lot: the ${set} ${art.name}'s floor line is ${BEHIND.min} to ${BEHIND.max} px behind the players' feet`, () => {
        for (const k of scales) {
          const b = lotBuilding(Number(level), set === 'placeholder' ? null : art, k);
          const bottom = lotBuildingTop(b) + b.ph; // the art's bottom from the walk line (up negative)
          const base = bottom - b.foot * b.scale; // its own floor line, the wall's foot
          assert.ok(-base >= BEHIND.min - 1 && -base <= BEHIND.max, `${set} ${art.name} at ${k}: ${-base} px behind`);
          // lotFit keeps the art as drawn clear: the building's box reaches its top.
          assert.ok(lotLayout(b).building.h >= -lotBuildingTop(b), `${set} ${art.name} box`);
        }
      });
    }
  }

  for (const [job, hall] of Object.entries(HALL_STREET_JOBS)) {
    it(`on job ${job}'s hall street (${hall.lotName}) the clubhouse and the mansion stand back from the walk`, () => {
      const s0 = street(hall.tsid);
      const hut = s0.layers.find((l) => l.name === 'middleground').decos.find((d) => d.id === 'deco_group_hall_hut');
      const walk = nearestSurfaceY(platformsScreen(s0), hut.x - s0.bounds.l, hut.y - s0.bounds.t);
      for (const level of [1, 2]) {
        const s = hallStreetAt(structuredClone(s0), level);
        const b = hallBuildingFor(level, job);
        const door = s.doors.find((d) => d.id === 'door_group_hall_room');
        const behind = walk - (door.y - b.foot);
        assert.ok(behind >= BEHIND.min && behind <= BEHIND.max, `${b.name}: ${behind} px behind the walk`);
      }
    });
  }
  assert.ok(HALL_BUILDINGS[1] && HALL_BUILDINGS[2]);
});
