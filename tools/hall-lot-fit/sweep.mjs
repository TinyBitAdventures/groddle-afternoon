#!/usr/bin/env node
/**
 * The hall lot sweep (hallfit, Austin 2026-12-08: on Archimedes Acres the Forest shack stood over a
 * Bean Tree). Every street with a Group Hall lot (js/group-hall-lot.js HALL_STREETS), every building
 * level (shack, clubhouse, mansion), in both arts (Tiny Speck's Meadow placeholders and the Forest
 * buildings, job 13: a Forest hall has its own, and ?hallart=forest puts them on any lot), at its
 * placed size: where lotFit stands the finished lot, does any piece of it (building, name sign, shop
 * boxes) overlap a thing a player clicks (js/group-hall-lot-blocks.js lotBlocks), or another piece?
 *
 * The lot's point is the page's: online the plan's (game.js enterStreet's core groups, then the
 * features' groups up to street-jobs' lot: tools/build-realtime-objects.mjs creatureRequests without
 * the Batterflies, which come after it), and on the solo hall demo's street the demo's (360 px right
 * of where it puts you, street-jobs-feature besidePlayer).
 *
 *   node tools/hall-lot-fit/sweep.mjs          one line a case, then the failures (exit 1 on any)
 *   node tools/hall-lot-fit/sweep.mjs --json   the cases as JSON
 *
 * tests/group-hall-lot-fit.test.js runs it.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown } from '../../public/js/street-loader.js?v=9319d081';
import { platformsScreen, streetWidth } from '../../public/js/street-model.js?v=b305b14d';
import { ecologyForStreet, planStreetPlacements, populationForStreet, setStreetEcologyCatalog, streetReservedSpots, vendorPaceBlock } from '../../public/js/street-ecology.js?v=a6cd06fe';
import { HALL_STREETS, LOT_ART, LOT_PLACEMENT, floorYAt, lotBuilding, lotFit, lotFitPieces, lotFitScale, lotHits, lotLayout, lotRun } from '../../public/js/group-hall-lot.js?v=2b09fa25';
import { LOT_BLOCK_KEYS, lotBlocks } from '../../public/js/group-hall-lot-blocks.js?v=6d86d887';
import { FOREST_HALL_BUILDINGS } from '../../public/js/group-hall-upgrades.js?v=a02c4274';
import { HALL_DEMO_JOB, HALL_DEMO_SPOTS } from '../../public/js/hall-demo.js?v=2cbf8d75';
import { BATTERFLY_GROUP } from '../../public/js/features/animal-husbandry-feature.js?v=49e2b06f';
import { floorRun } from '../../public/js/street-spirits.js?v=bf97f044';
import { creatureRequests, setCreatureEcology } from '../build-realtime-objects.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const streetsDir = join(root, 'public/assets/streets');
const LEVELS = [0, 1, 2];
const ARTS = ['meadow', 'forest'];

let ready = false;
function setup() {
  if (ready) return;
  const catalog = JSON.parse(readFileSync(join(root, 'public/assets/content/street-ecology.json'), 'utf8'));
  setStreetEcologyCatalog(catalog);
  setCreatureEcology(catalog);
  setZoneStreetsShown(false);
  applyStreetIndex(JSON.parse(readFileSync(join(streetsDir, 'index.json'), 'utf8')));
  ready = catalog;
}

/** One hall street as the page has it when the lot goes in: { tsid, name, hubName, platforms, planned, blocks, points }. */
export async function hallLotStreet(job) {
  setup();
  const { tsid, name } = HALL_STREETS[job];
  const data = await loadStreetDataFromFs(tsid, streetsDir);
  const platforms = platformsScreen(data);
  const worldW = streetWidth(data);
  const population = populationForStreet(tsid, ecologyForStreet(tsid), {});
  const requests = [...creatureRequests(population, data, ready).filter((g) => g.key !== BATTERFLY_GROUP), { ...LOT_PLACEMENT }];
  const reserved = streetReservedSpots(data);
  const plan = planStreetPlacements(platforms, requests, { worldW, seed: tsid, reserved });
  const planned = Object.fromEntries(LOT_BLOCK_KEYS.map((k) => [k, plan.groups[k] || []]));
  const walks = (plan.groups.vendor || []).map((v) => vendorPaceBlock(platforms, v, { hubId: data.hubId || null, worldW })).filter(Boolean);
  const points = [];
  const at = plan.groups[LOT_PLACEMENT.key]?.[0];
  if (at) points.push({ via: 'plan', x: at.x, y: at.y, room: at.room });
  // The solo hall demo (?halldemo=): its lot stands 360 px right of where it puts you.
  const demo = HALL_DEMO_SPOTS.lot;
  if (String(job) === HALL_DEMO_JOB && demo.tsid === tsid) {
    const x = demo.x + 360;
    const y = floorYAt(platforms, x, demo.y);
    // street-jobs-feature besidePlayer: the floor's free room both ways (floorRun, the rope's width + 700).
    const run = floorRun(platforms, x, y, LOT_ART.plot.w + 700);
    points.push({ via: 'demo', x, y, room: 2 * Math.max(0, Math.min(x - run.left, run.right - x)) });
  }
  return { job: String(job), tsid, name, hubName: data.hubName, platforms, planned, walks, reserved, blocks: lotBlocks(planned, reserved, walks, { treeClasses: population.treeClasses }), points };
}

/** Do two pieces overlap (boxes)? */
const overlap = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0 && a.t < b.b && a.b > b.t;

/**
 * Every case: { job, name, via, level, art, building, scale (the lot's own, LOT_FIT_SCALES), x, side, clear, hits }. `fit` is lotFit
 * by default; the sweep of an older placement passes its own (point, street, layout) => { x, side }.
 */
export async function sweepHallLots({ fit = null } = {}) {
  const out = [];
  for (const job of Object.keys(HALL_STREETS)) {
    const street = await hallLotStreet(job);
    for (const point of street.points) {
      const run = lotRun(street.platforms, point.x, point.y);
      for (const art of ARTS) {
        for (const level of LEVELS) {
          const building = lotBuilding(level, art === 'forest' ? FOREST_HALL_BUILDINGS[level] : null, lotFitScale(job, level));
          const layout = lotLayout(building);
          const got = fit ? fit(point, street, layout) : lotFit({ ...point, run }, street.planned, [], layout, { blocks: street.blocks });
          // An older placement (no `pieces`): the row on the floor at its x, as its page drew it.
          const y = Number.isFinite(got.y) ? got.y : got.x === point.x ? point.y : floorYAt(street.platforms, got.x, point.y);
          const pieces = lotFitPieces(got, y, layout);
          const hits = lotHits(pieces, street.blocks);
          for (let i = 0; i < pieces.length; i++) {
            for (let j = i + 1; j < pieces.length; j++) if (overlap(pieces[i], pieces[j])) hits.push({ piece: pieces[i].piece, key: `lot:${pieces[j].piece}`, px: 1 });
          }
          out.push({ job, name: street.name, hub: street.hubName, via: point.via, level, art, building: building.name, scale: lotFitScale(job, level), x: Math.round(got.x), side: got.side, split: Boolean(got.split), sign: got.sign, boxes: got.boxes, moved: Math.round(got.x - point.x), clear: !hits.length, hits, run: { left: run.left, right: run.right } });
        }
      }
    }
  }
  return out;
}

/**
 * What would make a case clear (for a lot with no room): the one thing on the street whose moving
 * clears it (`move`: its key, and whether the lot then stands in one row), and the largest building
 * scale (0.95 down to 0.5) at which it clears (`scale`, null for none).
 */
export async function proposeFor(c) {
  const street = await hallLotStreet(c.job);
  const point = street.points.find((p) => p.via === c.via);
  const run = lotRun(street.platforms, point.x, point.y);
  const building = lotBuilding(c.level, c.art === 'forest' ? FOREST_HALL_BUILDINGS[c.level] : null, lotFitScale(c.job, c.level));
  const clearWith = (layout, blocks) => {
    const got = lotFit({ ...point, run }, street.planned, [], layout, { blocks });
    return got.clear ? got : null;
  };
  const near = street.blocks.filter((b) => b.r > run.left - 400 && b.l < run.right + 400 && !b.key.startsWith('walk:'));
  const move = [];
  for (const b of near) {
    // A Street Spirit's walk goes with it.
    const vendor = /^vendor:(\d+)/.exec(b.key);
    const without = street.blocks.filter((o) => o !== b && !(vendor && o.key === `walk:${vendor[1]}`));
    const got = clearWith(lotLayout(building), without);
    if (got) move.push({ key: b.key, at: Math.round((b.l + b.r) / 2), row: !got.split });
  }
  let scale = null;
  for (let k = 0.95; k >= 0.5 - 1e-9; k -= 0.05) {
    const small = { ...building, pw: Math.round(building.pw * k), ph: Math.round(building.ph * k) };
    const got = clearWith(lotLayout(small), street.blocks);
    if (got) {
      scale = { k: Math.round(k * 100) / 100, row: !got.split };
      break;
    }
  }
  return { move, scale };
}

/** One line for a case. */
export function caseLine(c) {
  const where = `${c.name} (${c.job}, ${c.via})`.padEnd(34);
  const what = `${c.art} ${c.building}`.padEnd(17);
  const at = `x ${c.x} ${c.side < 0 ? 'mirrored' : 'as drawn'}${c.moved ? `, moved ${c.moved > 0 ? '+' : ''}${c.moved}` : ''}${c.split ? `, split: sign at ${c.sign}, boxes ${c.boxes?.[0] ?? '-'}..${c.boxes?.[3] ?? '-'}` : ''}`;
  return `${c.clear ? 'clear  ' : 'OVERLAP'} ${where} ${what} ${at}${c.clear ? '' : `: ${c.hits.map((h) => `${h.piece} over ${h.key} (${h.px} px)`).join(', ')}`}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cases = await sweepHallLots();
  if (process.argv.includes('--json')) console.log(JSON.stringify(cases, null, 1));
  else {
    for (const c of cases) console.log(caseLine(c));
    const bad = cases.filter((c) => !c.clear);
    console.log(`\n${cases.length - bad.length} of ${cases.length} clear (${cases.filter((c) => c.clear && c.split).length} with the sign or boxes apart from the building)`);
    // A split lot: the one thing whose moving would stand it in one row.
    const rows = new Map();
    for (const c of cases.filter((k) => k.clear && k.split)) {
      const p = await proposeFor(c);
      const keys = p.move.filter((m) => m.row).map((m) => `${m.key} at ${m.at}`);
      const k = `${c.name} (${c.via})`;
      rows.set(k, [...(rows.get(k) || []), `${c.art} ${c.building}: ${keys.join(' or ') || 'no one thing'}`]);
    }
    if (rows.size) console.log('\nSplit lots, and what would stand them in one row:');
    for (const [k, v] of rows) console.log(`  ${k}: ${v.join('; ')}`);
    if (bad.length) console.log('\nNo room, and what would make it:');
    for (const c of bad) {
      const p = await proposeFor(c);
      const move = p.move.length ? p.move.map((m) => `${m.key} at ${m.at}${m.row ? ' (in one row)' : ''}`).join(' or ') : 'no one thing';
      console.log(`  ${c.name} ${c.art} ${c.building} (${c.via}): move ${move}; scale ${p.scale ? `${p.scale.k}${p.scale.row ? ' (in one row)' : ''}` : 'none to 0.5'}`);
    }
  }
  process.exitCode = cases.some((c) => !c.clear) ? 1 : 0;
}
