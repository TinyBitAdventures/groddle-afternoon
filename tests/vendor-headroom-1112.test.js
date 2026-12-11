/**
 * #1112: Cebarkul's Tool Vendor walked through the hollow log with his head through its roof.
 * The log's floor runs inside it under its top lines (pl1266768709868, pl1271422983134, pc_perm
 * null) with 129-173 px of room; the Tool Vendor's art is 228 px tall. walkerSpan read floor
 * lines only, so his run was the whole street (101-5899). It now takes the walker's height and
 * ends the run where the room over the floor (walk-surface.js headroomAt) at its leading side (half
 * its art's width ahead) is less, so his run starts clear of the log (2469-5899) and no other
 * vendor's walk changes.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isItemSolid, platformYAt, platformsScreen, streetWidth } from '../public/js/street-model.js?v=b305b14d';
import { ecologyForStreet, planStreetPlacements, populationForStreet, setStreetEcologyCatalog, streetReservedSpots } from '../public/js/street-ecology.js?v=f78f54be';
import { chickenSeed, walkerSpan } from '../public/js/street-creatures.js?v=1a28b8ba';
import { VENDOR_NPC_ART, VENDOR_PLACEMENT_KEY, vendorNpcList, vendorNpcPlacementGroups, vendorNpcsFor } from '../public/js/vendor-npcs.js?v=90b0c123';
import { measuredGardenVendor } from '../public/js/garden-beds.js?v=8b7b6b5b';
import { VENDOR_REACH, VENDOR_WALK, vendorPlan } from '../public/js/vendor-walk.js?v=fe12aef2';
import { headroomAt } from '../public/js/walk-surface.js?v=fa5ff992';
import { placementRequests } from '../tools/build-realtime-objects.mjs';
import { applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown } from '../public/js/street-loader.js?v=9319d081';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const streetsDir = join(root, 'public/assets/streets');
const index = JSON.parse(read('public/assets/streets/index.json'));
const ecology = JSON.parse(read('public/assets/content/street-ecology.json'));
setStreetEcologyCatalog(ecology);
setZoneStreetsShown(false);
applyStreetIndex(index);

const CEBARKUL = 'GIF12PMQ5121D68';
const tallOf = (cls) => VENDOR_NPC_ART[cls].states.idle.crop.h;
const wideOf = (cls) => VENDOR_NPC_ART[cls].states.idle.crop.w;

/** Each vendor on a street: its class, spot and the platforms, as the feature plans them. */
async function vendorsOn(tsid) {
  const data = await loadStreetDataFromFs(tsid, streetsDir);
  const platforms = platformsScreen(data);
  const worldW = streetWidth(data);
  const row = vendorNpcsFor(ecology, tsid);
  const pop = populationForStreet(tsid, ecologyForStreet(tsid), { starter: tsid === index.default });
  const requests = [...placementRequests(pop), ...vendorNpcPlacementGroups(row, { npc_gardening_vendor: measuredGardenVendor(tsid) })];
  const plan = planStreetPlacements(platforms, requests, { worldW, seed: tsid, reserved: streetReservedSpots(data) });
  const pts = plan.groups[VENDOR_PLACEMENT_KEY] || [];
  return vendorNpcList(row).map((cls, i) => ({ cls, point: pts[i], platforms, worldW }));
}

/** The floor nearest the vendor's feet at x (its walk's floor). */
function floorAt(platforms, x, y) {
  let floor = null;
  for (const p of platforms) {
    if (!isItemSolid(p)) continue;
    const py = platformYAt(p, x, 0);
    if (py != null && (floor == null || Math.abs(py - y) < Math.abs(floor - y))) floor = py;
  }
  return floor;
}

describe('#1112 a vendor never walks under a roof lower than its art', () => {
  it('headroomAt is the room up to the lowest line that stops a head', () => {
    const line = (id, y, pcPerm) => ({ id, x1: 0, y1: y, x2: 100, y2: y, pcPerm });
    const floor = line('floor', 500, null);
    assert.equal(headroomAt([floor], 50, 500), Infinity);
    assert.equal(headroomAt([floor, line('roof', 380, null)], 50, 500), 120);
    assert.equal(headroomAt([floor, line('under', 400, 1), line('roof', 300, null)], 50, 500), 100);
    // A floor the avatar jumps up through (-1) or a soft line (0) is no roof.
    assert.equal(headroomAt([floor, line('shelf', 400, -1), line('soft', 420, 0)], 50, 500), Infinity);
    // A line within `step` of the floor is a step up, not a roof.
    assert.equal(headroomAt([floor, line('step', 470, null)], 50, 500, 40), Infinity);
    assert.equal(headroomAt([floor, line('step', 470, null)], 50, 500), 30);
    // Off the line's ends it is open sky.
    assert.equal(headroomAt([floor, line('roof', 380, null)], 150, 500), Infinity);
  });

  it('walkerSpan with a height stops at a low roof, without one it does not', () => {
    const platforms = [
      { id: 'floor', x1: 0, y1: 500, x2: 2000, y2: 500, pcPerm: null },
      { id: 'roof', x1: 600, y1: 380, x2: 900, y2: 380, pcPerm: null },
    ];
    assert.deepEqual(walkerSpan(platforms, 1500, 500, { worldW: 2000, edge: 100 }), { l: 100, r: 1900 });
    assert.deepEqual(walkerSpan(platforms, 1500, 500, { worldW: 2000, edge: 100, height: 150 }), { l: 902, r: 1900 });
    assert.deepEqual(walkerSpan(platforms, 1500, 500, { worldW: 2000, edge: 100, height: 120 }), { l: 100, r: 1900 });
    // With a width it stops half its width short of the roof's end.
    assert.deepEqual(walkerSpan(platforms, 1500, 500, { worldW: 2000, edge: 100, height: 150, width: 100 }), { l: 952, r: 1900 });
  });

  it('the feature passes the vendor art height and width to walkerSpan', () => {
    const src = read('public/js/features/vendor-npcs-feature.js');
    assert.match(src, /walkerSpan\(engine\.platforms, point\.x, point\.y, \{[^}]*\.\.\.VENDOR_REACH, height: crop\.h, width: crop\.w \}\)/);
  });

  it("Cebarkul's Tool Vendor turns back before the hollow log", async () => {
    const [{ cls, point, platforms, worldW }] = await vendorsOn(CEBARKUL);
    assert.equal(cls, 'npc_tool_vendor');
    const tall = tallOf(cls);
    assert.equal(tall, 228);
    const span = walkerSpan(platforms, point.x, point.y, { worldW, ...VENDOR_REACH, height: tall, width: wideOf(cls) });
    assert.deepEqual(span, { l: 2469, r: 5899 });
    const walk = vendorPlan(cls, { l: span.l, r: span.r, x0: point.x }, chickenSeed(0, point.x), {});
    for (const s of walk.segs) {
      for (const x of [s.x, s.to].filter(Number.isFinite)) assert.ok(x >= span.l && x <= span.r, `walk leaves its run at ${x}`);
    }
    const low = [];
    // Its whole body: from half its width behind its run's left end.
    for (let x = Math.ceil(span.l - wideOf(cls) / 2); x <= span.r; x += 4) {
      const floor = floorAt(platforms, x, point.y);
      if (floor == null) continue;
      const room = headroomAt(platforms, x, floor);
      if (room < tall) low.push([x, Math.round(room)]);
    }
    assert.deepEqual(low, [], `the Tool Vendor (${tall} px) walks under a roof with less room`);
  });

  it('only Cebarkul changes: every other vendor street keeps its run', async () => {
    const changed = [];
    let walkers = 0;
    for (const tsid of Object.keys(ecology.vendors)) {
      for (const { cls, point, platforms, worldW } of await vendorsOn(tsid)) {
        if (!point || !VENDOR_WALK[cls]) continue;
        walkers++;
        const before = walkerSpan(platforms, point.x, point.y, { worldW, ...VENDOR_REACH });
        const after = walkerSpan(platforms, point.x, point.y, { worldW, ...VENDOR_REACH, height: tallOf(cls), width: wideOf(cls) });
        if (before.l !== after.l || before.r !== after.r) changed.push(`${tsid} ${cls} ${before.l}-${before.r} -> ${after.l}-${after.r}`);
      }
    }
    assert.ok(walkers >= 6, `walking vendors found: ${walkers}`);
    assert.deepEqual(changed, ['GIF12PMQ5121D68 npc_tool_vendor 101-5899 -> 2469-5899']);
  });
});
