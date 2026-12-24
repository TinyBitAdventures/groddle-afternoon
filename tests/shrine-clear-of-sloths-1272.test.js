/**
 * Player report #1272: Moti Peral's planned shrine stood on its third Sloth's Knocker (sloth-spots-data.js,
 * knocker 4776,603; shrine planned at 4784,679), and Lapix Lora's touched its first Knocker by 3 px: the
 * planner kept clear of the measured nodes (MEASURED_NODE_COVERS) but not of a Sloth. Glitch set both by
 * hand (npc_sloth.js, npc_shrine_*.js obey_physics false), so they never met.
 *
 * Now each Sloth keeps two boxes clear (MEASURED_NODE_COVERS npc_sloth, blockOnly): what it hangs in, from
 * the leaves down to the floor (sloth-geometry.js slothGeometry box), and its Knocker on the trunk; and
 * Moti Peral's shrine stands where the 2012 snap shows it, on the central mesa
 * (research/eleven-snaps/Folivoria/cleops/Moti Peral_cleops.png, tools/snap-placements/shrine-pictures.json `snaps`).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown } from '../public/js/street-loader.js?v=d488b374';
import { platformsScreen, streetWidth } from '../public/js/street-model.js?v=4ded635c';
import * as E from '../public/js/street-ecology.js?v=78355c55';
import { SHRINE_SPOTS } from '../public/js/shrine-spots-data.js?v=95895eac';
import { slothGeometry } from '../public/js/sloth-geometry.js?v=c1b4e6f3';
import { slothGeometry as drawnGeometry } from '../public/js/features/resource-nodes-feature.js?v=1d503539';
import { creatureRequests, setCreatureEcology } from '../tools/build-realtime-objects.mjs';
import { isZoneTsid } from '../public/js/zone-streets.js?v=b40010d5';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'public/assets/streets');
setZoneStreetsShown(false);
const index = JSON.parse(await readFile(join(dir, 'index.json'), 'utf8'));
applyStreetIndex(index);
const eco = JSON.parse(await readFile(join(root, 'public/assets/content/street-ecology.json'), 'utf8'));
E.setStreetEcologyCatalog(eco);
setCreatureEcology(eco);

const overlaps = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
/** A Sloth's two keep-clear boxes as the street draws it: the hanging box and the Knocker (34 x 51 from its foot). */
const slothBoxes = (spot) => {
  const g = slothGeometry(spot);
  return [
    { part: 'hanging', l: g.box.left, r: g.box.right, t: g.box.top, b: g.box.bottom },
    { part: 'knocker', l: g.knocker.x - 17, r: g.knocker.x + 17, t: g.knocker.y - 51, b: g.knocker.y },
  ];
};

/** Every street with a Sloth, planned as the realtime builders and game.js plan it. */
const sloths = [];
for (const tsid of Object.keys(index.streets).filter((t) => !isZoneTsid(t)).sort()) {
  const spots = E.measuredNodeSpots(tsid)?.npc_sloth;
  if (!spots?.length) continue;
  const data = await loadStreetDataFromFs(tsid, dir);
  const pop = E.populationForStreet(tsid, E.ecologyForStreet(tsid), {});
  const plan = E.planStreetPlacements(platformsScreen(data), creatureRequests(pop, data, eco), {
    worldW: streetWidth(data), seed: tsid, reserved: E.streetReservedSpots(data),
  });
  sloths.push({ tsid, label: data.label, spots, pop, plan, data });
}

describe('#1272: planned things keep clear of the Sloths', () => {
  it('the 37 Sloth streets are all here', () => {
    assert.equal(sloths.length, 37);
  });

  it('the Sloth geometry the planner reads is the one the street draws', () => {
    assert.equal(drawnGeometry, slothGeometry);
  });

  it('each Sloth adds its hanging box and its Knocker to the keep-clear spots, crowding nothing', () => {
    const moti = sloths.find((s) => s.label === 'Moti Peral');
    const covers = E.measuredNodeCovers(moti.tsid).filter((c) => c.key.startsWith('node:npc_sloth:'));
    assert.deepEqual(covers.map((c) => c.key), [
      'node:npc_sloth:0', 'node:npc_sloth:0:knocker',
      'node:npc_sloth:1', 'node:npc_sloth:1:knocker',
      'node:npc_sloth:2', 'node:npc_sloth:2:knocker',
    ]);
    const knocker = covers.find((c) => c.key === 'node:npc_sloth:2:knocker');
    assert.deepEqual(knocker.block, { l: 4759, r: 4793, t: 552, b: 603 });
    for (const c of covers) {
      assert.equal(c.blockOnly, true, c.key);
      assert.equal(c.scenery, false, `${c.key}: walking animals still walk under a Sloth`);
    }
  });

  it('no planned shrine stands over a Sloth or its Knocker (the report, and Lapix Lora by 3 px)', () => {
    const bad = [];
    for (const { tsid, label, spots, pop, plan } of sloths) {
      if (!pop.shrine) continue;
      const s = plan.groups.shrine?.[0];
      if (!s) continue;
      const box = { l: s.x - E.PLACEMENT_FOOTPRINTS.shrine / 2, r: s.x + E.PLACEMENT_FOOTPRINTS.shrine / 2, t: s.y - E.PLACEMENT_HEIGHTS.shrine, b: s.y };
      spots.forEach((spot, i) => {
        for (const b of slothBoxes(spot)) if (overlaps(box, b)) bad.push(`${label} (${tsid}) shrine ${s.x},${s.y} on sloth ${i}'s ${b.part}`);
      });
    }
    assert.deepEqual(bad, []);
  });

  it('sweep: no planned shrine or tree stands in the keep-clear of any Sloth on the 37 streets', () => {
    const bad = [];
    for (const { tsid, label, spots, plan } of sloths) {
      for (const key of ['shrine', 'trees']) {
        for (const p of plan.groups[key] || []) {
          const half = E.PLACEMENT_FOOTPRINTS[key] / 2;
          const box = { l: p.x - half, r: p.x + half, t: p.y - E.PLACEMENT_HEIGHTS[key], b: p.y };
          spots.forEach((spot, i) => {
            for (const b of slothBoxes(spot)) if (overlaps(box, b)) bad.push(`${label} (${tsid}) ${key} ${Math.round(p.x)},${Math.round(p.y)} on sloth ${i}'s ${b.part}`);
          });
        }
      }
    }
    assert.deepEqual(bad, []);
  });

  it("Moti Peral's shrine stands on the central mesa, where the 2012 snap shows it", () => {
    const moti = sloths.find((s) => s.label === 'Moti Peral');
    assert.deepEqual(SHRINE_SPOTS[moti.tsid], [2935, 499]);
    assert.deepEqual(moti.pop.shrineSpot, { x: 2935, y: 499 });
    const s = moti.plan.groups.shrine[0];
    assert.deepEqual([s.x, s.y], [2935, 499]);
    // On the mesa's top line (plat_1332349881900, 2892..3028 at 498..500), not down by the Knocker.
    const line = platformsScreen(moti.data).find((p) => p.id === 'plat_1332349881900' || (p.x1 === 2892 && p.x2 === 3028));
    assert.ok(line, 'the mesa top line');
  });
});
