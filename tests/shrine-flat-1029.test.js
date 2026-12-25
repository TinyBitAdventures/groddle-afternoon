/**
 * #1029 (R2, G727 left): every planned shrine stands on flat ground. The planner put Ounaas Means'
 * shrine on the curved top of a fallen trunk with one end over the air (Glitch had it on the ground
 * near x 4387); 21 planned shrines tilted on a sloped or bumpy line. street-ecology.js shrineFlatAt
 * and planStreetPlacements' shrine pass (shrineMoved) move such a shrine to the nearest flat ground.
 * Shrines pinned from Tiny Speck's pictures (fixed) stand where the pictures show them.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PLACEMENT_FOOTPRINTS,
  SHRINE_FLAT_PX,
  buildPlatformCandidates,
  ecologyForStreet,
  floorUnevenUnder,
  planStreetPlacements,
  plainUnreachedFloorsFor,
  populationForStreet,
  setStreetEcologyCatalog,
  shrineFlatAt,
  streetReservedSpots,
  unreachedFloorsFor,
} from '../public/js/street-ecology.js?v=c5988860';
import { platformsScreen, streetWidth } from '../public/js/street-model.js?v=4ded635c';
import { placementRequests } from '../tools/build-realtime-objects.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
setStreetEcologyCatalog(JSON.parse(read('public/assets/content/street-ecology.json')));
const index = JSON.parse(read('public/assets/streets/index.json')).streets;

/** Every street with a shrine, planned as game.js enterStreet and the realtime builders plan it. */
function shrinePlans(options = {}) {
  const out = [];
  for (const [tsid, meta] of Object.entries(index)) {
    const pop = populationForStreet(tsid, ecologyForStreet(tsid));
    if (!pop.shrine) continue;
    let data;
    try {
      data = JSON.parse(read(`public/${meta.file}`));
    } catch {
      continue;
    }
    const platforms = platformsScreen(data);
    const worldW = streetWidth(data);
    const plan = planStreetPlacements(platforms, placementRequests(pop), { worldW, seed: tsid, reserved: streetReservedSpots(data), ...options });
    const point = plan.groups.shrine?.[0];
    if (!point) continue;
    out.push({ tsid, label: meta.label, platforms, worldW, plan, point });
  }
  return out;
}

const OUNAAS_MEANS = 'GTJ168OVQRV1TQA';
const plans = shrinePlans();

describe('#1029 shrines stand on flat ground', () => {
  it('every planned shrine on every street stands flat (its footprint within SHRINE_FLAT_PX of its foot), as game.js spawnShrine sets it', () => {
    const tilted = [];
    let planned = 0;
    for (const { label, platforms, worldW, point } of plans) {
      if (point.fixed) continue;
      planned += 1;
      // game.js spawnShrine: x clamped 90 px inside the street.
      const x = Math.max(90, Math.min(Math.max(90, worldW - 90), point.x));
      const off = floorUnevenUnder(platforms, { x, y: point.y }, PLACEMENT_FOOTPRINTS.shrine / 2);
      if (off > SHRINE_FLAT_PX) tilted.push(`${label} ${Math.round(x)},${Math.round(point.y)} ${Math.round(off)} px`);
    }
    assert.ok(planned > 500, `${planned} planned shrines`);
    assert.deepEqual(tilted, []);
  });

  it('none stands on a trunk top or ledge (a floor under it) while flat ground is left', () => {
    const perched = [];
    const kept = [];
    for (const { tsid, label, platforms, worldW, plan, point } of plans) {
      if (point.fixed) continue;
      const cands = buildPlatformCandidates(platforms, { worldW, seed: tsid, unreached: unreachedFloorsFor(tsid), plainUnreached: plainUnreachedFloorsFor(tsid) });
      const at = cands.find((c) => c.id === point.id);
      if (!((at?.under || 0) > 0)) continue;
      if (plan.shrineMoved.some((m) => m.flatOnly)) continue;
      // Kept flat on its ledge or deck: its free ground is behind the art or walked by the groups after it.
      if (plan.shrineKept.length) {
        assert.ok(shrineFlatAt(platforms, point), label);
        kept.push(label);
        continue;
      }
      perched.push(label);
    }
    assert.deepEqual(perched, []);
    // 2026-12-06: Mutta Maart (its free ground under a tree's art), Revdyo Rake (its Piggies walk it all),
    // and five whose free ground is in a tree's room (Batre Yrarg's tree stood 18 px over its moved shrine;
    // #1318 moved Telanga Tops' tree 0 off its overhead ledge onto the flat ground).
    assert.deepEqual(kept.sort(), ['Batre Yrarg', 'Larceny Ladder', 'Luump Yasa', 'Mutta Maart', 'Revdyo Rake', 'Telanga Tops', 'The Landing']);
  });

  it('the planner moved the tilted and perched shrines and nothing else; with shrineGround off it plans them as before', () => {
    const moved = plans.filter((p) => p.plan.shrineMoved.length);
    assert.ok(moved.length >= 21 && moved.length <= 40, `${moved.length} moved`);
    for (const { label, platforms, point, plan } of moved) {
      assert.ok(!point.fixed, label);
      assert.ok(shrineFlatAt(platforms, point), label);
      const { from } = plan.shrineMoved[0];
      assert.ok(from.x !== point.x || from.y !== point.y, label);
    }
    const before = shrinePlans({ shrineGround: false });
    const tiltedBefore = before.filter(({ point, platforms }) => !point.fixed && !shrineFlatAt(platforms, point)).length;
    assert.ok(tiltedBefore >= 12, `${tiltedBefore} tilted before`);
    for (const b of before) {
      const a = plans.find((p) => p.tsid === b.tsid);
      if (!a.plan.shrineMoved.length) assert.deepEqual([a.point.x, a.point.y], [b.point.x, b.point.y], b.label);
    }
  });

  it("Ounaas Means' shrine leaves the trunk top for the ground near Glitch's x 4387", () => {
    const p = plans.find((q) => q.tsid === OUNAAS_MEANS);
    assert.ok(p, 'planned');
    assert.equal(Math.round(p.plan.shrineMoved[0].from.x), 1580);
    assert.ok(Math.abs(p.point.x - 4387) < 200, `x ${p.point.x}`);
    assert.ok(p.point.y > 500, `on the ground, y ${p.point.y}`);
    assert.ok(shrineFlatAt(p.platforms, p.point));
  });
});
