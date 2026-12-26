/**
 * Multiplayer phase 4: the shared street quoins the realtime server owns
 * (the realtime server's quoins.go). For every street in public/assets/streets/index.json
 * it lays out the natural quoins exactly as game.js enterStreet does (the
 * street's source population, then planStreetPlacements over the street's
 * own platforms with the same group order and the same keep-clear spots,
 * street-ecology.js streetReservedSpots: signposts, doors, ladder feet) and
 * writes each spot's place, type and class, plus the class table from
 * js/quoins.js QUOIN_CLASSES (items/quoin.js onPropsChanged 318-662).
 *
 * What differs from a solo layout, on purpose: no feature ecology overrides (those streets are
 * private instances, rebuilt rooms or empty stations, never shared), but
 * one: a party street's own (party-spaces.js partyEcologyEntry, the
 * archived template's quoins), since a Party Space's party shares them
 * (G334, quoins.go spotsOf).
 *
 * Run from the game repo root:
 *   node tools/build-realtime-quoins.mjs           writes data/quoins.json in the server repo (go:embed in its quoins.go)
 *   node tools/build-realtime-quoins.mjs --check   exits 1 when the file is stale
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { plannedStreet } from './build-realtime-objects.mjs';
import { requireServer, serverPath } from './repos.mjs';

import { STREET_INDEX, applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown } from '../public/js/street-loader.js?v=d2ec8002';
import { platformsScreen, streetWidth } from '../public/js/street-model.js?v=4ded635c';
import {
  ecologyForStreet,
  planStreetPlacements,
  moreQuoinsRequest,
  plannedQuoinSpots,
  populationForStreet,
  quoinSlotCount,
  rockPlacementRequest,
  shrinePlacementRequest,
  treePlacementRequest,
  gardenPlacementRequest,
  setStreetEcologyCatalog,
  streetReservedSpots,
} from '../public/js/street-ecology.js?v=ae5a0d6d';
import {
  MYSTERY_QUOIN_KINDS,
  QUOIN_CLASSES,
  QUOIN_TYPES,
  REGION_MYSTERY_CLASSES,
  STREET_QUOIN_CLASSES,
  mysteryClassFor,
  partyQuoinType,
  regionQuoinType,
  planStreetQuoins,
  streetQuoinClass,
  streetQuoinPoints,
} from '../public/js/quoins.js?v=436447bc';
import { isPartyStreet, partyEcologyEntry, partySpaceForStreet } from '../public/js/party-spaces.js?v=0973232f';
import { isZoneTsid } from '../public/js/zone-streets.js?v=b40010d5';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const streetsDir = join(root, 'public/assets/streets');
const outPath = serverPath('data', 'quoins.json');

/**
 * game.js enterStreet's planner groups up to and including 'quoins', in its
 * order (features' placementGroups come after quoins, so they never move
 * one). tests/shared-quoins.test.js checks this list against game.js.
 */
export function placementRequests(population) {
  return [
    { key: 'player', count: 1, clearance: 190 },
    treePlacementRequest(population),
    gardenPlacementRequest(population),
    { key: 'vendor', count: population.vendor ? 1 : 0, clearance: 120 },
    // The shrine where its street's picture shows it (fixed), else planned.
    shrinePlacementRequest(population),
    rockPlacementRequest(population),
    // #1220: the record's animals; our estimated ones come aside after the core groups (game.js coreRequests).
    { key: 'piggies', count: population.piggySlots, clearance: 92 },
    { key: 'chickens', count: population.chickenSlots, clearance: 86 },
    { key: 'butterflies', count: population.butterflies, clearance: 62 },
    { key: 'flyingButterflies', count: population.flyingButterflySlots, clearance: 58 },
    { key: 'apples', count: population.apples, clearance: 30 },
    { key: 'musicblocks', count: population.musicblocks, clearance: 45 },
    { key: 'quoins', count: quoinSlotCount(population), clearance: 28 },
  ];
}

/** The ecology game.js lays a street out with here: a party street's is its template's (party-spaces-feature ecologyOverride). */
export function streetEcology(tsid) {
  const party = partySpaceForStreet(tsid);
  return party ? partyEcologyEntry(party.id) : ecologyForStreet(tsid);
}

/**
 * One street's natural quoins: [x, y, type, class] where x, y are the
 * quoin's centre before its bob (game.js spawnWorldQuoin: x = spot.x,
 * baseY = spot.y - 58 - (index % 3) * 34, or spot.y for a measured spot)
 * in the street's screen pixels.
 */
export function streetQuoinLayout(data, { starter = false, ecology = streetEcology(data.tsid) } = {}) {
  const population = populationForStreet(data.tsid, ecology, { starter });
  if (!population.quoins) return [];
  const reserved = streetReservedSpots(data);
  // Ruling (b) (#885): a street's quoins past the planner's slots come right after the core groups'
  // quoins (moreQuoinsRequest), in the same one plan game.js makes for them.
  const more = moreQuoinsRequest(population);
  const plan = planStreetPlacements(platformsScreen(data), [...placementRequests(population), ...(more ? [more] : [])], {
    worldW: streetWidth(data),
    seed: data.tsid,
    reserved,
  });
  // G271: a street players snapped in 2012 has its quoins where the snaps show them, of the kind they show
  // (game.js enterStreet streetQuoinPoints; a measured spot's y is the quoin's own, exactY).
  const points = streetQuoinPoints(data.tsid, plannedQuoinSpots(population, plan.groups), { count: population.quoins });
  const types = planStreetQuoins(data.tsid, points.length);
  // G869: a Party Space's quoins are the party classes (game.js naturalQuoinPlan does the same).
  const party = isPartyStreet(data.tsid);
  // Region quoins (2026-12-04): Baqala's and the quoin hubs' own classes (game.js naturalQuoinPlan, naturalQuoinClass).
  const hubId = data.hubId ?? STREET_INDEX.streets?.[data.tsid]?.hubId ?? '';
  const kinds = points.map((spot, i) => {
    const planned = QUOIN_TYPES[spot.type] ? spot.type : regionQuoinType(data.tsid, i, types[i] || 'xp', hubId);
    return party ? partyQuoinType(data.tsid, i, planned) : planned;
  });
  return points.map((spot, i) => {
    const type = kinds[i];
    const y = spot.exactY === true ? spot.y : spot.y - 58 - (i % 3) * 34;
    return [Math.round(spot.x * 10) / 10, Math.round(y * 10) / 10, type, streetQuoinClass(data.tsid, i, type, { party, hubId, types: kinds, points })];
  });
}

/**
 * The class table the server rolls and times from: respawn seconds and the
 * benefit (fixed) or floor..ceil (random), quoin.js 318-662. A spot whose
 * class is of another type gives its own type's base amount instead
 * (js/quoins.js collectQuoin): the server reads `types` for that. Mystery
 * spots (the iMG pair) pay by `mysteryTable` instead.
 */
export function classTable() {
  const out = {};
  for (const [name, row] of Object.entries(QUOIN_CLASSES)) {
    const entry = { type: row.type, respawn: row.respawnSec, line: row.line };
    if (Number.isFinite(row.benefit)) entry.benefit = row.benefit;
    else {
      entry.floor = row.floor;
      entry.ceil = row.ceil;
    }
    out[name] = entry;
  }
  return out;
}

/**
 * What a mystery quoin turns into (reimagined, js/quoins.js
 * MYSTERY_QUOIN_KINDS): the kinds the server picks from, each as likely, and
 * for every street-pair class the class each kind pays by (mysteryClassFor).
 */
export function mysteryTable() {
  const classes = {};
  for (const kind of MYSTERY_QUOIN_KINDS) {
    for (const name of STREET_QUOIN_CLASSES[kind]) {
      classes[name] = Object.fromEntries(MYSTERY_QUOIN_KINDS.map((k) => [k, mysteryClassFor(name, k)]));
    }
  }
  // A Baqala mystery spot carries its region's iMG class and pays by the kind's Baqala class.
  for (const name of REGION_MYSTERY_CLASSES) {
    classes[name] = Object.fromEntries(MYSTERY_QUOIN_KINDS.map((k) => [k, mysteryClassFor(name, k)]));
  }
  return { kinds: [...MYSTERY_QUOIN_KINDS], classes };
}

async function main() {
  requireServer();
  // As a multiplayer page loads streets: no published zone, no arm into one (js/street-loader.js).
  setZoneStreetsShown(false);
  const index = JSON.parse(await readFile(join(streetsDir, 'index.json'), 'utf8'));
  applyStreetIndex(index);
  setStreetEcologyCatalog(JSON.parse(await readFile(join(root, 'public/assets/content/street-ecology.json'), 'utf8')));
  const streets = {};
  let total = 0;
  // A published zone's streets (GZ) are solo only (docs/level-builder/spec.md 15, Q6): never shared.
  for (const tsid of Object.keys(index.streets).filter((t) => !isZoneTsid(t)).sort()) {
    let data;
    try {
      data = await loadStreetDataFromFs(tsid, streetsDir);
    } catch (err) {
      console.warn(`skip ${tsid}: ${err.message}`);
      continue;
    }
    // A Party Space as its party plans it: only its exit signpost (build-realtime-objects.mjs plannedStreet).
    const layout = streetQuoinLayout(plannedStreet(data), { starter: data.tsid === STREET_INDEX.default });
    if (!layout.length) continue;
    streets[data.tsid] = layout;
    total += layout.length;
  }
  const types = Object.fromEntries(Object.entries(QUOIN_TYPES).map(([id, def]) => [id, def.baseAmount]));
  const out = {
    about: 'Shared street quoins for quoins.go in groddle-afternoon-server. Generated by tools/build-realtime-quoins.mjs from public/assets/streets, street-ecology.json and js/quoins.js; do not edit by hand.',
    format: 'streets[tsid][i] = [x, y, type, class]',
    types,
    classes: classTable(),
    mystery: mysteryTable(),
    streets,
  };
  const text = `${JSON.stringify(out)}\n`;
  if (process.argv.includes('--check')) {
    const now = await readFile(outPath, 'utf8').catch(() => '');
    if (now !== text) {
      console.error(`${outPath} is stale: run node tools/build-realtime-quoins.mjs`);
      process.exit(1);
    }
    console.log(`${outPath} is current (${Object.keys(streets).length} streets, ${total} quoins)`);
    return;
  }
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, text);
  console.log(`${Object.keys(streets).length} streets, ${total} quoins -> ${outPath}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
