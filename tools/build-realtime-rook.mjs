/**
 * Multiplayer phase 4: what the realtime server needs to own group Rook
 * attacks (the realtime server's rook.go).
 *
 * - streets: every street the Rook can attack (locations/inc_rook.js
 *   isRookable 19-31: a street with a shrine, not hidden: no new-player
 *   island, practice street or game clone, js/rook-attack.js ROOK_HIDDEN_HUBS;
 *   instances, homes and party spaces never reach the shared server), with its hub (groups/rook_attack.js
 *   is one attack group per hub, newLocation 30-66 picks a street of that
 *   hub), the shrine's place as game.js spawnShrine puts it (placement
 *   'shrine' from the same planner as tools/build-realtime-objects.mjs, then
 *   clamped 90 px inside the street) and the shrine's Giant (js/shrines.js
 *   giantForStreet), whose emblem a primed shrine takes for 250 damage.
 * - values: what an offering is worth to a primed shrine, per item class
 *   (js/shrines.js donationValueFor over the game's item catalog: GSJS
 *   base_cost from making-items.json, else SHRINE_ITEM_BASE_COSTS, else 1).
 *   Classes the browser registers at run time (Musicblocks, imagination
 *   cards, ...) are not in this catalog, so they take the GSJS base_cost from
 *   store-catalog.js ITEM_BASE_COSTS: without it a Musicblock or a Reshuffle
 *   Card was worth 1 on the server and refused as too small (ticket 38).
 *   items/include/shrines.js launchAttack 1034-1046 turns 10% of it into
 *   damage. Classes worth 1 are left out (the server's fallback is 1, as the
 *   client's is); tools, no_donate items, machines and other emblems are
 *   listed under refused.
 *
 * Run from the game repo root:
 *   node tools/build-realtime-rook.mjs
 *   node tools/build-realtime-rook.mjs --check  (fail when stale, writes nothing)
 * Writes data/rook.json in the realtime server repo (go:embed in its rook.go;
 * found by tools/repos.mjs: GRODDLE_SERVER_DIR, else ../groddle-afternoon-server). Rerun after
 * street, placement or catalog changes, as for build-realtime-objects.mjs.
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireServer, serverPath } from './repos.mjs';

import { STREET_INDEX, applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown } from '../public/js/street-loader.js?v=b8ea30df';
import { platformsScreen, streetWidth } from '../public/js/street-model.js?v=a9a05f9d';
import { ecologyForStreet, planStreetPlacements, populationForStreet, setStreetEcologyCatalog, streetReservedSpots } from '../public/js/street-ecology.js?v=fcb2cbd3';
import { ITEM_CATALOG } from '../public/js/inventory.js?v=3be7988a';
import { loadRecipeCatalogFromFile } from '../public/js/making.js?v=74ca42fe';
import { SHRINE_ITEM_BASE_COSTS, donationValueFor, giantForStreet } from '../public/js/shrines.js?v=342ed6fd';
import { ITEM_BASE_COSTS } from '../public/js/store-catalog.js?v=77427d57';
import { TOOL_CONDITION_CATALOG } from '../public/js/tools.js?v=5a05a265';
import { placementRequests } from './build-realtime-objects.mjs';
import { streetIsRookable } from '../public/js/rook-attack.js?v=18ceb3b4';
import { rebuiltRoomEcology } from '../public/js/rebuilt-rooms.js?v=5ef5618f';
import { winterStreetEcology } from '../public/js/winter-walk-streets.js?v=c921bf92';
import { isZoneTsid } from '../public/js/zone-streets.js?v=b40010d5';
import { upgradeEcologyEntry } from '../public/js/street-jobs.js?v=f7d2dd8d';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const streetsDir = join(root, 'public/assets/streets');
const outPath = serverPath('data', 'rook.json');

const r1 = (n) => Math.round(n * 10) / 10;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** game.js enterStreet: GROUND_Y is the 75th-percentile platform midpoint. */
function groundY(platforms) {
  const ys = platforms.map((p) => (p.y1 + p.y2) / 2).sort((a, b) => a - b);
  return ys[Math.floor(ys.length * 0.75)] || platforms[0]?.y1 || 800;
}

/** One street's shrine as game.js lays it out, or null (no shrine: the Rook never comes). */
export function streetShrine(data, { starter = false, ecology = ecologyForStreet(data.tsid) } = {}) {
  const population = populationForStreet(data.tsid, ecology, { starter });
  if (!population.shrine) return null;
  const platforms = platformsScreen(data);
  const reserved = streetReservedSpots(data);
  const worldW = streetWidth(data);
  const plan = planStreetPlacements(platforms, placementRequests(population), { worldW, seed: data.tsid, reserved });
  const point = plan.groups.shrine?.[0] || { x: worldW * 0.72, y: groundY(platforms) };
  // game.js spawnShrine: x clamped 90 px inside the street, feet 2 px down.
  const x = clamp(point.x, 90, Math.max(90, worldW - 90));
  // #475: the Giant the street's shrine is, as game.js enterStreet names it (officialGiantId from the
  // population's row, the location file's "Shrine to X"); without it giantForStreet guessed by hub.
  const official = population.giantId ? { officialGiantId: population.giantId } : {};
  return { x: r1(x), y: r1((point.y ?? groundY(platforms)) + 2), giant: giantForStreet({ ...data, ...official }).id };
}

/**
 * A street's shrine once a street upgrade is built (G960 left: rook.go did not know built upgrades).
 * game.js enterStreet plans an upgraded street from js/street-jobs.js upgradeEcologyEntry (the
 * street-jobs feature's ecologyOverride), which can give a street a shrine or name another Giant's
 * (Sylvan Grove's Piggy & Patch Place: a Shrine to Tii), so its spot and Giant move: as
 * tools/build-realtime-objects.mjs upgradeLayouts, each option whose shrine differs from the
 * street's own is { [option id]: [hubId, x, y, giantId] }.
 */
export function upgradeShrines(data, hubId, options, { starter = false } = {}) {
  const own = streetShrine(data, { starter });
  const base = JSON.stringify(own ? [hubId, own.x, own.y, own.giant] : null);
  const out = {};
  for (const option of options || []) {
    if (!option?.id) continue;
    const s = streetShrine(data, { starter, ecology: upgradeEcologyEntry(ecologyForStreet(data.tsid), option) });
    if (!s) continue;
    const row = [hubId, s.x, s.y, s.giant];
    if (JSON.stringify(row) !== base) out[option.id] = row;
  }
  return out;
}

/** Offer values a primed shrine turns into damage (js/features/rook-attack-feature.js offerOptions). */
export function offerValues() {
  const values = {};
  const refused = [];
  const ids = new Set([...Object.keys(ITEM_CATALOG), ...Object.keys(SHRINE_ITEM_BASE_COSTS), ...Object.keys(ITEM_BASE_COSTS)]);
  for (const id of [...ids].sort()) {
    const meta = ITEM_CATALOG[id] || {};
    const tags = meta.tags || [];
    // shrines.js donate_to drop_ok_code 318-330: no bags, emblems (but the shrine's own), machines, no_donate.
    // A class only the base-cost table knows is a tool when it carries wear (tools.js); a known class says itself.
    // A Note keeps its words there (#891), not wear: it is given to a shrine as it always was.
    const tool = TOOL_CONDITION_CATALOG[id] && TOOL_CONDITION_CATALOG[id].tag !== 'note';
    if (meta.isTool || (!ITEM_CATALOG[id] && tool) || meta.donatable === false || tags.includes('emblem') || tags.includes('machine') || tags.includes('no_donate') || id.startsWith('emblem_') || id.startsWith('bag_')) {
      refused.push(id);
      continue;
    }
    // In this catalog (or the shrine table): as the browser prices it; else the GSJS base_cost, whole as donationValueFor's.
    const known = Number(meta.baseCost) > 0 || SHRINE_ITEM_BASE_COSTS[id] != null;
    const v = known ? donationValueFor(id) : Math.max(0, Math.floor(Number(ITEM_BASE_COSTS[id]) || 0));
    if (v > 1) values[id] = v;
  }
  return { values, refused };
}

async function main() {
  requireServer();
  // As a multiplayer page loads streets: no published zone, no arm into one (js/street-loader.js).
  setZoneStreetsShown(false);
  const index = JSON.parse(await readFile(join(streetsDir, 'index.json'), 'utf8'));
  applyStreetIndex(index);
  setStreetEcologyCatalog(JSON.parse(await readFile(join(root, 'public/assets/content/street-ecology.json'), 'utf8')));
  await loadRecipeCatalogFromFile(join(root, 'public/assets/content/recipes.json'));
  const jobs = JSON.parse(await readFile(join(root, 'public/assets/content/street-jobs.json'), 'utf8'));
  const streets = {};
  const upgrades = {};
  // A published zone's streets (GZ) are solo only (docs/level-builder/spec.md 15, Q6): never shared.
  for (const tsid of Object.keys(index.streets).filter((t) => !isZoneTsid(t)).sort()) {
    let data;
    try {
      data = await loadStreetDataFromFs(tsid, streetsDir);
    } catch (err) {
      console.warn(`skip ${tsid}: ${err.message}`);
      continue;
    }
    const meta = index.streets[tsid] || {};
    const hubId = String(data.hubId ?? meta.hubId ?? '');
    // The new-player island, the practice streets and the game clones are hidden in the source: no Rook (ROOK_HIDDEN_HUBS).
    if (!streetIsRookable({ hasShrine: true, hubId })) continue;
    // The rebuilt rooms and Winter Walk spawn what the game spawns there (rebuilt-rooms-feature ecologyOverride): no shrine.
    const override = rebuiltRoomEcology(tsid) || winterStreetEcology(tsid);
    const named = { ...data, hubId: data.hubId ?? meta.hubId, hubName: data.hubName ?? meta.hubName };
    const starter = data.tsid === STREET_INDEX.default;
    // A built street upgrade's shrine (upgradeShrines); the rebuilt rooms and Winter Walk have none.
    const ups = override ? {} : upgradeShrines(named, hubId, jobs.upgrades?.[tsid]?.options, { starter });
    if (Object.keys(ups).length) upgrades[tsid] = ups;
    const shrine = streetShrine(named, { starter, ...(override ? { ecology: override } : {}) });
    if (!shrine) continue;
    streets[tsid] = [hubId, shrine.x, shrine.y, shrine.giant];
  }
  const { values, refused } = offerValues();
  const out = {
    about: 'Rook attacks for rook.go in groddle-afternoon-server. Generated by tools/build-realtime-rook.mjs from public/assets/streets, street-ecology.json and the item catalog; do not edit by hand.',
    format: 'streets[tsid] = [hubId, shrineX, shrineY, giantId]; upgrades[tsid][option id] = the same row once that street upgrade is built (only where the shrine differs or is new); values[class] = shrine offer value (absent: 1); refused = classes a primed shrine will not take',
    streets,
    upgrades,
    values,
    refused,
  };
  const text = `${JSON.stringify(out)}\n`;
  if (process.argv.includes('--check')) {
    const now = await readFile(outPath, 'utf8').catch(() => '');
    if (now !== text) {
      console.error(`${outPath} is stale: run node tools/build-realtime-rook.mjs`);
      process.exit(1);
    }
    console.log(`${outPath} is current (${Object.keys(streets).length} streets)`);
    return;
  }
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, text);
  const hubs = new Set(Object.values(streets).map((s) => s[0]));
  console.log(`${Object.keys(streets).length} rookable streets in ${hubs.size} hubs, ${Object.keys(upgrades).length} with an upgrade's shrine, ${Object.keys(values).length} offer values, ${refused.length} refused -> ${outPath}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
