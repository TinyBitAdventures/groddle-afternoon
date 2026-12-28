/**
 * Shared public gardens online (register G368): the street beds the realtime
 * server keeps (groddle-afternoon-server gardens.go), and the rule numbers it
 * grows them by.
 *
 * For each street of js/shared-gardens.js SHARED_GARDEN_STREETS it lays the
 * beds out exactly as game.js enterStreet does (placement('gardens') from the
 * same planner groups tools/build-realtime-objects.mjs uses; js/garden.js streetGardenBeds: since
 * G940 every Garden the location file names, the beds the snaps show where they show them, each its
 * own size and kind, keyed default, default2...; planned beds stand at y + 2; on the Herb Gardens
 * streets one bed in each planter box, street-ecology.js streetGardenBoxBeds, report #252),
 * so the server knows each bed and can check a
 * player stands near it. The rules come from js/garden.js: each seed's garden
 * type, its two stage times (seedDef: the source's hours at GARDEN_SPEEDUP times
 * Glitch's speed, Austin 2026-11-10: about 10; "pace" is that number), its crop
 * and produces_count, the watering (GARDEN_WATER_MS: 14 source hours at the
 * same speed, where Glitch had 12, #1904) and Guano's 80% (GARDEN_FERTILIZE_PERC); "legacy" is the clock
 * from before the speed changed (LEGACY_GARDEN, legacyGrowMs), which a plot
 * stored without a pace still finishes on; the planter's 60 seconds from
 * js/shared-gardens.js GARDEN_LOCK_MS; and each Master Gardener potion's bed-wide act and its
 * no-target line from js/master-garden.js GARDEN_POTIONS.
 *
 * Run from the game repo root:
 *   node tools/build-realtime-gardens.mjs
 *   node tools/build-realtime-gardens.mjs --check  (fail when stale, writes nothing)
 * Writes data/gardens.json in the realtime server repo (go:embed in gardens.go).
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireServer, serverPath } from './repos.mjs';

import { STREET_INDEX, applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown } from '../public/js/street-loader.js?v=d2ec8002';
import { platformsScreen, streetWidth } from '../public/js/street-model.js?v=4ded635c';
import { ecologyForStreet, planStreetPlacements, populationForStreet, setStreetEcologyCatalog, streetGardenBoxBeds, streetReservedSpots } from '../public/js/street-ecology.js?v=9843e357';
import { GARDEN_FERTILIZE_PERC, GARDEN_SPEEDUP, GARDEN_WATER_MS, LEGACY_GARDEN, SEED_CATALOG, legacyGrowMs, seedFitsGarden, streetGardenBeds, GARDEN_HOUR_MS } from '../public/js/garden.js?v=81fc8a27';
import { GARDEN_LOCK_MS, SHARED_GARDEN_STREETS } from '../public/js/shared-gardens.js?v=df1563ef';
import { GARDEN_POTIONS, POTION_USES } from '../public/js/master-garden.js?v=4e274f87';
import { placementRequests } from './build-realtime-objects.mjs';
import { HALL_GARDEN_STREETS } from '../public/js/shared-gardens.js?v=df1563ef';
import { hallStreetEcology } from '../public/js/group-hall-street.js?v=22ed396c';
import { hallStreetAt, hallUpgradeCounts } from '../public/js/group-hall-upgrades.js?v=39c307d6';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const streetsDir = join(root, 'public/assets/streets');
const outPath = serverPath('data', 'gardens.json');

const r1 = (n) => Math.round(n * 10) / 10;

/** One street's beds: [bed, cols, rows, x, y] as game.js spawnGarden places them. */
export function streetGardenLayout(data, ecology = ecologyForStreet(data.tsid)) {
  const population = populationForStreet(data.tsid, ecology, { starter: data.tsid === STREET_INDEX.default });
  const plan = planStreetPlacements(platformsScreen(data), placementRequests(population), {
    worldW: streetWidth(data),
    seed: data.tsid,
    reserved: streetReservedSpots(data),
  });
  // G940 (#469) + #1500: each bed its snap's size and kind where it shows it; planned beds are crop
  // beds (Hechey Track's single starter crop bed; herb beds exist only on the 3 Herb Gardens streets).
  const planned = streetGardenBeds(data.tsid, plan.groups.gardens || [], population).map((b) => [b.bed, b.cols, b.rows, r1(b.x), r1(b.y)]);
  // Report #252: a Herb Gardens street's beds are in its planter boxes (game.js enterStreet, style none).
  const boxed = streetGardenBoxBeds(data, population).map((b) => [b.bed, b.cols, b.rows, r1(b.x), r1(b.y)]);
  return [...planned, ...boxed];
}

export function gardenRules() {
  const seeds = {};
  const legacySeeds = {};
  for (const id of Object.keys(SEED_CATALOG).sort()) {
    const s = SEED_CATALOG[id];
    // A seed that fits both beds (Pumpkin Seeds, garden.js seedFitsGarden) is 'any' for the server.
    const both = seedFitsGarden(s, 'herb') && seedFitsGarden(s, 'default');
    seeds[id] = [both ? 'any' : s.gardenType === 'herb' ? 'herb' : 'default', s.grow1Ms, s.grow2Ms, s.cropId, s.produces];
    legacySeeds[id] = [legacyGrowMs(s.grow1H), legacyGrowMs(s.grow2H)];
  }
  // The five Master Gardener potions (js/master-garden.js, items/potion_garden_*.js): the bed-wide
  // act each runs (include/master_garden.js potionTendGarden) and its no-target line.
  const potions = {};
  for (const id of Object.keys(GARDEN_POTIONS).sort()) potions[id] = [GARDEN_POTIONS[id].action, GARDEN_POTIONS[id].noTarget];
  return { pace: GARDEN_SPEEDUP, waterMs: GARDEN_WATER_MS, rewaterMs: GARDEN_HOUR_MS, lockMs: GARDEN_LOCK_MS, fertilize: GARDEN_FERTILIZE_PERC, seeds, legacy: { waterMs: LEGACY_GARDEN.waterMs, seeds: legacySeeds }, potions, potionUses: POTION_USES };
}

async function main() {
  requireServer();
  setZoneStreetsShown(false);
  const index = JSON.parse(await readFile(join(streetsDir, 'index.json'), 'utf8'));
  applyStreetIndex(index);
  setStreetEcologyCatalog(JSON.parse(await readFile(join(root, 'public/assets/content/street-ecology.json'), 'utf8')));
  const streets = {};
  let beds = 0;
  let plots = 0;
  for (const tsid of [...SHARED_GARDEN_STREETS].sort()) {
    const data = await loadStreetDataFromFs(tsid, streetsDir);
    const row = streetGardenLayout(data);
    if (!row.length) throw new Error(`${tsid} has no garden bed`);
    streets[tsid] = row;
    beds += row.length;
    plots += row.reduce((n, b) => n + b[1] * b[2], 0);
  }
  // A built Group Hall's Community Garden (js/group-hall-upgrades.js, ours): its bed as the hall street
  // is planned once the garden is built (group-hall-street-feature ecologyOverride); gardens.go keeps it
  // shut until the hall's upgrade is (projects.go upgradeOn).
  const upgraded = [];
  for (const tsid of [...HALL_GARDEN_STREETS].sort()) {
    // As the game plans the street once the garden is built: the clubhouse in the hut's place (hallStreetAt).
    const data = hallStreetAt(await loadStreetDataFromFs(tsid, streetsDir), 1);
    const row = streetGardenLayout(data, hallStreetEcology(tsid, hallUpgradeCounts(1)));
    if (!row.length) throw new Error(`${tsid}: the hall's garden has no bed`);
    streets[tsid] = row;
    upgraded.push(tsid);
    beds += row.length;
    plots += row.reduce((n, b) => n + b[1] * b[2], 0);
  }
  const out = {
    about: 'Shared public gardens for gardens.go in groddle-afternoon-server. Generated by tools/build-realtime-gardens.mjs from js/shared-gardens.js, js/garden.js and the street placement planner; do not edit by hand.',
    format: 'streets[tsid] = [[bed, cols, rows, x, y]]; rules.pace = how many times faster than Glitch a garden runs; rules.seeds[seed] = [bed (default, herb or any), grow1Ms, grow2Ms, crop, produces] and rules.waterMs at that pace; rules.rewaterMs = how much of a watering must be gone before a wet plot takes water again (garden_water_threshold, one source hour); rules.legacy = the clock before it (waterMs, seeds[seed] = [grow1Ms, grow2Ms]) for plots stored without a pace; rules.potions[class] = [action, noTarget]; upgraded = streets whose beds open only once the street\'s upgrade is built (a Group Hall\'s Community Garden)',
    rules: gardenRules(),
    streets,
    upgraded,
  };
  const text = `${JSON.stringify(out)}\n`;
  if (process.argv.includes('--check')) {
    const now = await readFile(outPath, 'utf8').catch(() => '');
    if (now !== text) {
      console.error(`${outPath} is stale: run node tools/build-realtime-gardens.mjs`);
      process.exit(1);
    }
    console.log(`${outPath} is current (${Object.keys(streets).length} streets)`);
    return;
  }
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, text);
  console.log(`${Object.keys(streets).length} streets, ${beds} beds, ${plots} plots -> ${outPath}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
