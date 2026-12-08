/**
 * #1034 (R2): no two nodes stand on each other, and none in a Street Spirit's walk. Ajiboo Hood
 * (GHFKT1LK83D2BAF) has no rock spots in Glitch's data, so the planner set its Metal Rock and a Sparkly
 * Rock 85 px apart though 138 and 143 px wide, both in the 200 px the Hardware Vendor (a Groddle Street
 * Spirit, street-spirits.js paceRange) paces left of its spot. street-ecology.js planStreetPlacements
 * now moves a planned node off another node's box or a pacing vendor's walk (nodeMoved), and a vendor
 * whose walk crosses a node that never moves. Checked on the shared layout (the realtime server's
 * objects, tools/build-realtime-objects.mjs streetObjectLayout) of every street.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown } from '../public/js/street-loader.js?v=9319d081';
import { platformsScreen, streetWidth } from '../public/js/street-model.js?v=b305b14d';
import {
  FRONT_BOXES,
  NODE_OVERLAP_PX,
  PLACEMENT_FOOTPRINTS,
  PLACEMENT_HEIGHTS,
  ROCK_SHAPE_HEIGHTS,
  ROCK_SHAPE_WIDTHS,
  boxesOverlap,
  planStreetPlacements,
  populationForStreet,
  rockSpawnPlan,
  setStreetEcologyCatalog,
  streetReservedSpots,
  vendorPaceBlock,
} from '../public/js/street-ecology.js?v=a6cd06fe';
import { floorRun, paceRange, spiritVariantForHub } from '../public/js/street-spirits.js?v=bf97f044';
import { floorRun as featureFloorRun } from '../public/js/features/street-spirits-feature.js?v=5dd2bc0f';
import { resourceSpawnPlan } from '../public/js/features/resource-nodes-feature.js?v=d6c4dd5f';
import { creatureRequests, plannedStreet, setCreatureEcology, streetEcology, streetObjectLayout } from '../tools/build-realtime-objects.mjs';

const root = join(import.meta.dirname, '..');
const catalog = JSON.parse(readFileSync(join(root, 'public/assets/content/street-ecology.json'), 'utf8'));
const index = JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8'));
setStreetEcologyCatalog(catalog);
setCreatureEcology(catalog);
setZoneStreetsShown(false);
applyStreetIndex(index);

const AJIBOO_HOOD = 'GHFKT1LK83D2BAF';
const box = (key, x, y, w, h, fixed = false) => ({ key, fixed, l: x - w / 2, r: x + w / 2, t: y - h, b: y });
const MOVING = /npc_salmon|npc_firefly/;

/** One street's overlaps on the shared layout: node on node, node on the vendor's spot or its walk. */
async function overlaps(tsid) {
  const loaded = await loadStreetDataFromFs(tsid, join(root, 'public/assets/streets')).catch(() => null);
  if (!loaded?.platforms?.length) return { hits: [], kept: [], plan: null };
  const data = plannedStreet(loaded);
  const starter = tsid === index.default;
  const ecology = streetEcology(tsid);
  const pop = populationForStreet(tsid, ecology, { starter });
  const platforms = platformsScreen(data);
  const worldW = streetWidth(data);
  const plan = planStreetPlacements(platforms, creatureRequests(pop, data, catalog), { worldW, seed: tsid, reserved: streetReservedSpots(data) });
  const server = streetObjectLayout(data, { starter, ecology });
  const plannedRocks = new Map(rockSpawnPlan(pop, plan.groups.rocks || [], tsid).map((r) => [r.index, r]));
  const things = [];
  for (const [i, cls, x, y] of server.rocks) {
    const r = plannedRocks.get(i);
    things.push(box(`rock:${i}:${cls}`, x, y, ROCK_SHAPE_WIDTHS[cls][r.shape - 1], ROCK_SHAPE_HEIGHTS[cls][r.shape - 1], r.measured));
  }
  const walls = new Set(resourceSpawnPlan(pop, (k) => plan.groups[k] || [], data).filter((n) => n.wall).map((n) => n.key));
  for (const [key, cls, x, y] of server.nodes) {
    if (MOVING.test(cls)) continue;
    const [w, h] = FRONT_BOXES[`resource:${cls}`] || [60, 60];
    things.push(box(`node:${key}`, x, y - 2, w, h, walls.has(key)));
  }
  const hits = [];
  const kept = [];
  for (let a = 0; a < things.length; a += 1) {
    for (let b = a + 1; b < things.length; b += 1) {
      if (things[a].fixed && things[b].fixed) continue;
      if (boxesOverlap(things[a], things[b])) hits.push(`${data.label}: ${things[a].key} on ${things[b].key}`);
    }
  }
  const v = (plan.groups.vendor || [])[0];
  if (pop.vendor && v && Number.isFinite(v.x)) {
    const W = PLACEMENT_FOOTPRINTS.vendor;
    const H = PLACEMENT_HEIGHTS.vendor;
    // As street-spirits-feature makePacer paces a Groddle spirit, worked out here on its own.
    let range = null;
    if (spiritVariantForHub(data.hubId ?? index.streets?.[tsid]?.hubId) === 'groddle') {
      const run = featureFloorRun(platforms, v.x, v.y);
      range = paceRange({ x: v.x, floorLeft: run.left, floorRight: run.right, worldW });
    }
    const still = box('vendor', v.x, v.y, W, H);
    const walk = range ? { l: range.left - W / 2, r: range.right + W / 2, t: v.y - H - 20, b: v.y + 20 } : still;
    // A vendor with no spot left whose walk is clear and that is not behind the front art (nodeLeft)
    // keeps its own: only a node Glitch's pictures put there (fixed) may stand in its walk then.
    const stays = plan.nodeLeft.some((n) => n.key === 'vendor');
    for (const t of things) {
      if (boxesOverlap(still, t)) hits.push(`${data.label}: ${t.key} on the vendor`);
      else if (boxesOverlap(walk, t)) (stays && t.fixed ? kept : hits).push(`${data.label}: ${t.key} in the vendor's walk ${Math.round(walk.l)}-${Math.round(walk.r)}`);
    }
  }
  return { hits, kept, plan };
}

describe('#1034 nodes clear of each other and of a Street Spirit\'s walk', () => {
  it('the feature and the planner pace by one floorRun; vendorPaceBlock spans the walk', () => {
    assert.equal(featureFloorRun, floorRun);
    const flat = [{ x1: 0, y1: 500, x2: 2000, y2: 500, platform_item_perm: -1, platform_pc_perm: -1 }];
    const b = vendorPaceBlock(flat, { x: 1000, y: 500 }, { hubId: '56', worldW: 2000 });
    assert.deepEqual([b.pace.left, b.pace.right], [800, 1000]);
    assert.equal(b.l, 800 - PLACEMENT_FOOTPRINTS.vendor / 2);
    assert.ok(boxesOverlap(b, box('x', 850, 500, 100, 60)));
    assert.ok(!boxesOverlap(b, box('x', 1100, 500, 80, 60)));
    assert.ok(!boxesOverlap(box('a', 0, 100, 40, 40), box('b', 40 - NODE_OVERLAP_PX + 1, 100, 40, 40)));
  });

  it('Ajiboo Hood: its rocks off each other and off the Hardware Vendor\'s walk', async () => {
    const { hits, plan } = await overlaps(AJIBOO_HOOD);
    assert.deepEqual(hits, []);
    assert.ok(plan.nodeMoved.some((m) => m.key === 'rocks'), 'a rock moved');
  });

  it('every street: no node on another, on the vendor or in its walk', { timeout: 600000 }, async () => {
    const all = [];
    const left = [];
    const keptAll = [];
    for (const tsid of Object.keys(index.streets)) {
      const { hits, kept, plan } = await overlaps(tsid);
      all.push(...hits);
      keptAll.push(...kept);
      if (plan?.nodeLeft?.length) left.push(`${index.streets[tsid].label}: ${JSON.stringify(plan.nodeLeft)}`);
    }
    assert.deepEqual(all, []);
    // Hellinum Dum: its sliding foreground snow covers every floor but the Hardware Vendor's, and Glitch's
    // own pictures put Ice Nubbins along all of them, so its spirit keeps its spot and walks past two.
    assert.deepEqual(left, ['Hellinum Dum: [{"key":"vendor","index":0}]']);
    assert.deepEqual(keptAll, ["Hellinum Dum: node:ice_knob:3 in the vendor's walk 2285-2591", "Hellinum Dum: node:ice_knob:4 in the vendor's walk 2285-2591"]);
  });
});
