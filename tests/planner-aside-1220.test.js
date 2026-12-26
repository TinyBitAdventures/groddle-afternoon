/**
 * #1220 (Austin 2026-12-12, "Hold #1220, rework it"): the animals the research table gives the uncaptured
 * streets (tools/ecology/street-animals-research.json, 40 of its 48 rows add some) must move nothing else. The planner (street-ecology.js planStreetPlacements) plans its groups
 * in order, each from the spots the groups before it took (`occupied`, `used`), so one group's count
 * moves every group after it: with region estimates in the Piggies', Chickens' and Butterflies' counts, the
 * soil plots moved on 17 live streets (Old Main Street's among them, where players' plots stand:
 * the server's patches_keep_test.go), the resource nodes on 4, and the quoins, apples, Qurazy markers
 * and furniture with them.
 *
 * The cut: the planner's animal groups ask for the record's animals only (populationForStreet
 * `piggySlots`, `chickenSlots`, `flyingButterflySlots`), and the estimated ones are `aside` requests
 * (estimatedAnimalRequests) after the core groups (a cave's Batterflies are their feature's last group): planned into their groups after the record's, then
 * taken out of what the requests after them see. These tests fail if adding animals to a street moves
 * any other placement: on every estimated street, and for an aside of each kind on other streets with
 * a page's own groups after them.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown } from '../public/js/street-loader.js?v=d2ec8002';
import { isModelHome } from '../public/js/model-home.js?v=8d827f27';
import { platformsScreen, streetWidth } from '../public/js/street-model.js?v=4ded635c';
import { ESTIMATED_ANIMAL_GROUPS, estimatedAnimalRequests, planStreetPlacements, populationForStreet, setStreetEcologyCatalog, streetReservedSpots } from '../public/js/street-ecology.js?v=c5988860';
import { crabPlacementGroups } from '../public/js/crabs.js?v=7cdcd1df';
import { fireDragonPlacementGroups } from '../public/js/fire-dragon.js?v=b7f3d751';
import { BATTERFLY_GROUP } from '../public/js/features/animal-husbandry-feature.js?v=34f3e7e0';
import { creatureRequests, placementRequests, plannedStreet, setCreatureEcology, streetEcology } from '../tools/build-realtime-objects.mjs';
import { placementRequests as quoinRequests } from '../tools/build-realtime-quoins.mjs';

const root = join(import.meta.dirname, '..');
const streetsDir = join(root, 'public/assets/streets');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const catalog = JSON.parse(read('public/assets/content/street-ecology.json'));
const index = JSON.parse(read('public/assets/streets/index.json'));
setStreetEcologyCatalog(catalog);
setCreatureEcology(catalog);
setZoneStreetsShown(false);
applyStreetIndex(index);

const ANIMAL_KEYS = new Set(ESTIMATED_ANIMAL_GROUPS.map((g) => g.key));
// Groups a page plans after the shared ones (tests/g1276-one-shared-plan.test.js PAGE_ONLY).
const PAGE_ONLY = [
  { key: 'street-job-board', count: 1, clearance: 110 },
  { key: 'street-job-flora', count: 4, clearance: 70 },
  { key: 'season-decor', count: 6, clearance: 60 },
  { key: 'funpickle', count: 1, clearance: 40 },
];
const spots = (pts) => (pts || []).map((p) => (p ? [p.x, p.y, p.id] : null));

async function street(tsid) {
  const data = await loadStreetDataFromFs(tsid, streetsDir).catch(() => null);
  if (!data?.platforms?.length) return null;
  const planned = plannedStreet(data);
  const population = populationForStreet(tsid, streetEcology(tsid), { starter: tsid === index.default });
  const groups = [...creatureRequests(population, planned, catalog), ...crabPlacementGroups(tsid), ...fireDragonPlacementGroups(population)];
  const plan = (requests) => planStreetPlacements(platformsScreen(planned), requests, { worldW: streetWidth(planned), seed: tsid, reserved: streetReservedSpots(planned) });
  return { data: planned, population, groups, plan };
}

/** What differs between two plans, but for `grown` groups, where `a`'s spots must lead `b`'s. */
function moved(a, b, grown = new Set()) {
  const out = [];
  for (const key of new Set([...Object.keys(a.groups), ...Object.keys(b.groups)])) {
    const x = spots(a.groups[key]);
    const y = spots(b.groups[key]);
    if (grown.has(key) ? JSON.stringify(x) !== JSON.stringify(y.slice(0, x.length)) : JSON.stringify(x) !== JSON.stringify(y)) out.push(`${key}: ${JSON.stringify(x).slice(0, 90)} -> ${JSON.stringify(y).slice(0, 90)}`);
  }
  return out;
}

describe('#1220: the estimated animals move nothing else', () => {
  const estimated = Object.keys(catalog.streets).filter((t) => catalog.streets[t].animalEstimate).sort();
  const TABOON = 'GIFJVV332JC2M0S'; // Taboon Tribute: its loading card's 4 Piggies, 7 Butterflies, 7 Chickens

  it('the planner\'s groups ask for the record\'s animals, and the estimate comes aside after the core groups', () => {
    const game = read('public/game.js');
    const core = game.slice(game.indexOf('const coreRequests = ['), game.indexOf('currentStreetPlacement = planStreetPlacements('));
    assert.match(core, /\{ key: 'piggies', count: currentStreetPopulation\.piggySlots, clearance: 92 \}/);
    assert.match(core, /\{ key: 'chickens', count: currentStreetPopulation\.chickenSlots, clearance: 86 \}/);
    assert.match(core, /\{ key: 'flyingButterflies', count: currentStreetPopulation\.flyingButterflySlots, clearance: 58 \}/);
    assert.match(core, /\{ key: 'quoins', count: currentStreetPopulation\.quoinSlots, clearance: 28 \},\s*(\/\/[^\n]*\n\s*)*\.\.\.estimatedAnimalRequests\(currentStreetPopulation\),\s*\];/, 'the asides end the core groups');
    // The clearances the asides ask for are the groups' own.
    for (const { key, clearance } of ESTIMATED_ANIMAL_GROUPS) assert.match(core, new RegExp(`\\{ key: '${key}', count: [^,]+, clearance: ${clearance} \\}`), key);
    // The realtime builders plan the same: the objects' groups with the asides after the quoins, the quoins' up to theirs.
    const pop = { ...populationForStreet(TABOON, catalog.streets[TABOON]), treeClasses: [], rockClasses: [], resourceNodeClasses: [] };
    const keys = placementRequests(pop).map((r) => `${r.key}${r.aside ? '+' : ''}`);
    assert.deepEqual(keys.slice(keys.indexOf('quoins'), keys.indexOf('quoins') + 4), ['quoins', 'piggies+', 'chickens+', 'flyingButterflies+']);
    for (const requests of [placementRequests(pop), quoinRequests(pop)]) {
      for (const { key, slots } of ESTIMATED_ANIMAL_GROUPS) assert.equal(requests.find((r) => r.key === key && !r.aside).count, pop[slots], key);
    }
  });

  it('Taboon Tribute: the record\'s animals are planned as before and the table adds the rest', () => {
    const row = catalog.streets[TABOON];
    const pop = populationForStreet(TABOON, row);
    // Its file shows no Piggy, Chicken or Butterfly; its card's 4, 7 and 7 at the street caps are 3, 2 and 3.
    assert.deepEqual([pop.piggies, pop.chickens, pop.flyingButterflies], [3, 2, 3]);
    assert.deepEqual([pop.piggySlots, pop.chickenSlots, pop.flyingButterflySlots], [0, 0, 0]);
    assert.deepEqual(estimatedAnimalRequests(pop), [
      { key: 'piggies', count: 3, clearance: 92, aside: true },
      { key: 'chickens', count: 2, clearance: 86, aside: true },
      { key: 'flyingButterflies', count: 3, clearance: 58, aside: true },
    ]);
    // A street with no estimate has its slots at its counts and no aside.
    const other = Object.keys(catalog.streets).find((t) => !catalog.streets[t].animalEstimate && catalog.streets[t].counts?.npc_piggy > 0);
    const plain = populationForStreet(other, catalog.streets[other]);
    assert.deepEqual([plain.piggySlots, plain.chickenSlots, plain.flyingButterflySlots], [plain.piggies, plain.chickens, plain.flyingButterflies]);
    assert.deepEqual(estimatedAnimalRequests(plain), []);
  });

  it('a built street upgrade\'s animals count as the record\'s, as before the table', () => {
    // upgradeEcologyEntry adds to the counts (2 Piggies for `piggies`): the record's 0 + 2 are planned, the table's one more aside.
    const row = { ...catalog.streets[TABOON], counts: { ...catalog.streets[TABOON].counts, npc_piggy: 5 } };
    const pop = populationForStreet(TABOON, row);
    assert.deepEqual([pop.piggies, pop.piggySlots], [3, 2]);
    assert.equal(estimatedAnimalRequests(pop).find((r) => r.key === 'piggies').count, 1);
  });

  it(`every street the table adds to (${estimated.length}): every placement but the added animals is where the record alone puts it`, { timeout: 300000 }, async () => {
    assert.equal(estimated.length, 40);
    const hits = [];
    let added = 0;
    let asideBats = 0;
    for (const tsid of estimated) {
      const s = await street(tsid);
      if (!s) continue;
      const asides = s.groups.filter((r) => r.aside);
      assert.ok(asides.length, `${tsid}: its estimate is planned aside`);
      // With the page's own groups after them too: the asides are seen by none.
      // A cave's added Batterflies are an aside in their feature's group (batterflyPlacementGroups).
      const record = s.plan([...s.groups.filter((r) => !r.aside), ...PAGE_ONLY]);
      const withEstimate = s.plan([...s.groups, ...PAGE_ONLY]);
      const bad = moved(record, withEstimate, new Set([...ANIMAL_KEYS, BATTERFLY_GROUP]));
      if (bad.length) hits.push(`${tsid} ${s.data.label}: ${bad.slice(0, 3).join('; ')}`);
      for (const r of asides) {
        assert.equal(withEstimate.groups[r.key].length - (record.groups[r.key] || []).length, r.count, `${tsid} ${r.key}: all ${r.count} placed`);
        added += r.count;
        if (r.key === BATTERFLY_GROUP) asideBats += r.count;
      }
    }
    assert.deepEqual(hits, []);
    // 34 Piggies, 65 Chickens, 87 Butterflies and 6 Batterflies (the three caves).
    assert.equal(added, 192);
    assert.equal(asideBats, 6);
  });

  it('the root: an aside of any kind, on any street, moves nothing else, where the same in its group\'s count does', { timeout: 300000 }, async () => {
    // Streets with soil, nodes, rocks, trees and furniture: Old Main Street, Lonkari Line, Hechey Track (the starter), and every 50th street.
    // Without the model homes (I441: nothing lives there). With them the 50th streets shift onto Community Gardens, where an
    // aside does move the Piggies. No estimate adds to that street (the test above has every one that does).
    const all = Object.keys(index.streets).filter((t) => !/^GZ/.test(t) && !isModelHome(t)).sort();
    const sample = [...new Set(['GM4103L52ID23', 'GIF11LLL5KV1CUG', index.default, ...all.filter((_, i) => i % 50 === 0)])];
    const kinds = [
      { key: 'piggies', clearance: 92 },
      { key: 'chickens', clearance: 86 },
      { key: 'flyingButterflies', clearance: 58 },
      { key: 'rocks', clearance: 74 },
      { key: 'trees', clearance: 135 },
      { key: 'quoins', clearance: 28 },
    ];
    const hits = [];
    let coupled = 0;
    let planned = 0;
    for (const tsid of sample) {
      const s = await street(tsid);
      if (!s) continue;
      const base = s.groups.filter((r) => !r.aside);
      const at = base.findIndex((r) => r.key === 'quoins') + 1;
      const before = s.plan([...base, ...PAGE_ONLY]);
      for (const { key, clearance } of kinds) {
        const aside = { key, count: 2, clearance, aside: true };
        const after = s.plan([...base.slice(0, at), aside, ...base.slice(at), ...PAGE_ONLY]);
        const bad = moved(before, after, new Set([key]));
        if (bad.length) hits.push(`${tsid} aside ${key}: ${bad[0]}`);
        planned += (after.groups[key] || []).length - (before.groups[key] || []).length;
      }
      // The coupling the asides cut: two more Piggies in their group's own count move what comes after.
      const bumped = base.map((r) => (r.key === 'piggies' ? { ...r, count: r.count + 2 } : r));
      if (moved(before, s.plan([...bumped, ...PAGE_ONLY]), new Set(['piggies'])).length) coupled += 1;
    }
    assert.deepEqual(hits, []);
    assert.ok(planned > 0, 'the asides were planned');
    assert.ok(coupled > 0, 'a count change in a group moves the groups after it (the sample shows the coupling)');
  });
});
