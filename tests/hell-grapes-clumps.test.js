// Report #548 (reopened): Hell One showed an even row of single bunches. Glitch's spawners
// (items/spawner.js 230-249) dropped each bunch at a random x within spawn_radius of the spawner,
// so the grapes lay in clumps with bare ground between, as players' snaps of Hell One show.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  HELL_ONE_GRAPES,
  HELL_ONE_GRAPE_CENTRES,
  GRAPE_SPAWN_RADIUS,
  NARAKA_GRAPE_SPAWNERS,
  NARAKA_STREETS,
  planHellGrapes,
} from '../public/js/hell.js?v=e2ae83c7';

const publicRoot = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

test('#548 Hell One grapes clump: most neighbours overlap, with wide gaps between clumps', () => {
  const xs = HELL_ONE_GRAPES.map((g) => g.x).sort((a, b) => a - b);
  const gaps = xs.slice(1).map((x, i) => x - xs[i]);
  const overlapping = gaps.filter((d) => d < 39).length; // one-bunch frame at 0.8 is ~39 px
  assert.ok(overlapping >= gaps.length / 2, `only ${overlapping}/${gaps.length} neighbour pairs overlap; reads as a row`);
  const bare = gaps.filter((d) => d > 2 * GRAPE_SPAWN_RADIUS - 60).length;
  assert.ok(bare >= HELL_ONE_GRAPE_CENTRES.length - 1, `only ${bare} stretches of bare ground between clumps`);
});

test('#548 every Hell One bunch lies within spawn_radius of one of its five spawners', () => {
  assert.equal(HELL_ONE_GRAPE_CENTRES.length, NARAKA_GRAPE_SPAWNERS.GA5PPFP86NF2FOS);
  for (const g of HELL_ONE_GRAPES) {
    const near = HELL_ONE_GRAPE_CENTRES.some((c) => Math.abs(g.sourceX - c) <= GRAPE_SPAWN_RADIUS);
    assert.ok(near, `${g.id} at ${g.sourceX} is far from every spawner`);
  }
});

test('#548 the other Naraka streets keep their counts and clump by their archived spawners', () => {
  for (const row of NARAKA_STREETS) {
    const street = JSON.parse(readFileSync(join(publicRoot, `assets/streets/${row.tsid}.json`), 'utf8'));
    const grapes = planHellGrapes(street);
    assert.equal(grapes.length, row.grapes, row.label);
    assert.deepEqual(planHellGrapes(street), grapes, `${row.label} is deterministic`);
    const spawners = new Set(grapes.map((g) => g.spawner));
    assert.equal(spawners.size, NARAKA_GRAPE_SPAWNERS[row.tsid], `${row.label} uses each spawner`);
    const xs = grapes.map((g) => g.x).sort((a, b) => a - b);
    const gaps = xs.slice(1).map((x, i) => x - xs[i]);
    const close = gaps.filter((d) => d < 60).length;
    assert.ok(close >= gaps.length / 2, `${row.label}: ${close}/${gaps.length} neighbours close; reads as a row`);
  }
});
