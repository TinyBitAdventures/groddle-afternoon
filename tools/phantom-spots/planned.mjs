#!/usr/bin/env node
/**
 * #864: the big things a street plans in front of the half-forgotten Glitch, for
 * tools/phantom-spots/build.py. The Glitch is drawn under the middleground (game.js
 * streetUnderDecos), so a tree, the Street Spirit, a shrine or a rock planned on its spot covers it
 * (Vekke Vets: a spot clear of the front pillar stood behind the street's shrine).
 *
 * The plan is game.js enterStreet's (tools/build-realtime-objects.mjs placementRequests, the same
 * order and keep-clear spots); a group's spots depend only on the groups before it, so the groups
 * up to the rocks give these where every page draws them. Each thing is its art's box as drawn
 * (street-ecology.js PLACEMENT_FOOTPRINTS x PLACEMENT_HEIGHTS), bottom-centre on its spot, in street
 * (world) coordinates.
 *
 * Reads street ids from stdin (one per line), writes { tsid: [[x, y, w, h, kind], ...] } to stdout.
 *   printf 'GDO8HM0S8DD240C\n' | node tools/phantom-spots/planned.mjs
 */
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown, STREET_INDEX } from '../../public/js/street-loader.js?v=9319d081';
import { platformsScreen, streetWidth } from '../../public/js/street-model.js?v=b305b14d';
import {
  PLACEMENT_FOOTPRINTS,
  PLACEMENT_HEIGHTS,
  planStreetPlacements,
  populationForStreet,
  setStreetEcologyCatalog,
  streetReservedSpots,
} from '../../public/js/street-ecology.js?v=6beefec6';
import { placementRequests, plannedStreet, setCreatureEcology, streetEcology } from '../build-realtime-objects.mjs?v=9d65af5b';

const KINDS = ['trees', 'vendor', 'shrine', 'rocks'];
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const streetsDir = join(root, 'public/assets/streets');

/** One street's planned trees, Street Spirit, shrine and rocks: [x, y, w, h, kind], world coordinates. */
export function plannedCovers(data) {
  const street = plannedStreet(data);
  const ecology = streetEcology(street.tsid);
  const population = populationForStreet(street.tsid, ecology, { starter: street.tsid === STREET_INDEX.default });
  // Every group, as game.js enterStreet and the realtime builders plan them: a shrine or rock that
  // moves (#1029, #892 reach) keeps off the spots the groups after it would take, so a list cut at the
  // rocks planned Revdyo Rake's shrine down on its Piggies' ground, where the street never has it.
  const groups = placementRequests(population);
  const plan = planStreetPlacements(platformsScreen(street), groups, {
    worldW: streetWidth(street),
    seed: street.tsid,
    reserved: streetReservedSpots(street),
  });
  const { l, t } = street.bounds;
  const out = [];
  for (const kind of KINDS) {
    for (const p of plan.groups[kind] || []) {
      if (!Number.isFinite(p?.x) || !Number.isFinite(p?.y)) continue;
      out.push([Math.round(p.x + l), Math.round(p.y + t), PLACEMENT_FOOTPRINTS[kind], PLACEMENT_HEIGHTS[kind], kind]);
    }
  }
  return out;
}

async function main() {
  setZoneStreetsShown(false);
  applyStreetIndex(JSON.parse(await readFile(join(streetsDir, 'index.json'), 'utf8')));
  const ecology = JSON.parse(await readFile(join(root, 'public/assets/content/street-ecology.json'), 'utf8'));
  setStreetEcologyCatalog(ecology);
  setCreatureEcology(ecology);
  const ids = readFileSync(0, 'utf8').split(/\s+/).filter(Boolean);
  const out = {};
  for (const tsid of ids) out[tsid] = plannedCovers(await loadStreetDataFromFs(tsid, streetsDir));
  process.stdout.write(`${JSON.stringify(out)}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
