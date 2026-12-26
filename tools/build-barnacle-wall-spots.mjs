#!/usr/bin/env node
/**
 * G916 (#446): a spot for every Mortar Barnacle on the streets no full-street snap covers.
 * For each street whose location file names barnacles (street-ecology.json counts.mortar_barnacle)
 * and that has no row in barnacle-spots.json (tools/snap-placements/barnacles.py), it takes the
 * spots measured on other pictures of the street (assets/content/barnacle-picture-spots.json: video
 * frames and photos registered on the street, each row citing its pictures) and places the rest on
 * the street's own walls by js/barnacle-walls.js. Writes public/js/barnacle-wall-spots-data.js,
 * which street-ecology.js MEASURED_NODE_SPOTS reads beside BARNACLE_SPOTS, so every barnacle the
 * file names is drawn wall-mounted, keyed mortar_barnacle:<i> left to right.
 *
 *
 * G998 (#489): a street the snaps cover but whose file names more barnacles than they showed (5
 * streets, one each) had the rest planned on a floor. Those leftovers go on its walls by the same
 * rule now (after any spot read on a picture of it), written as BARNACLE_LEFTOVER_SPOTS: the
 * measured spots keep mortar_barnacle:0..n-1 and the leftovers follow, left to right.
 *
 * G936: the rule reads the art's masks (tools/barnacle-wall-masks.json: each wall and ground deco these
 * streets draw, its alpha on a grid of at most MASK_MAX cells a side, measured from
 * public/assets/decos/groddle/<art>.webp with ImageMagick by --measure), so a spot sits on a wall's
 * drawn art under no ground art; a row's fifth field is 1 when the barnacle is drawn mirrored.
 *
 * #1062: every rule spot sits whole on its wall and faces its side of it (js/barnacle-walls.js); a
 * street's rows stay in the order G936 placed them (a moved spot where it was), so keys hold.
 *
 *   node tools/build-barnacle-wall-spots.mjs            write
 *   node tools/build-barnacle-wall-spots.mjs --check    exit 1 if stale, a street is short or a mask is missing
 *   node tools/build-barnacle-wall-spots.mjs --measure  measure the masks again (needs ImageMagick), then write
 *   node tools/build-barnacle-wall-spots.mjs --measure-new  measure only the decos with no mask yet, then write
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BARNACLE_VARIANT_FACES, RULE_VARIANTS, barnacleMaskSprites, barnacleWallSpots } from '../public/js/barnacle-walls.js?v=b7294c4c';
import { DECO_TWINS } from '../public/js/street-render.js?v=7b983d51';
import { nudgedBarnacleSpots } from '../public/js/barnacle-nudges.js?v=159f11bf';
import { platformsScreen, streetWidth } from '../public/js/street-model.js?v=4ded635c';
import { applyStreetFixes } from '../public/js/street-fixes.js?v=b0d20c64';
import { resourcePlacementGroups } from '../public/js/features/resource-nodes-feature.js?v=5220c06d';
import {
  MEASURED_NODE_COVERS,
  ecologyForStreet,
  estimatedAnimalRequests,
  gardenPlacementRequest,
  planStreetPlacements,
  populationForStreet,
  quoinSlotCount,
  rockPlacementRequest,
  setStreetEcologyCatalog,
  shrinePlacementRequest,
  streetReservedSpots,
  treePlacementRequest,
} from '../public/js/street-ecology.js?v=c5988860';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = 'public/js/barnacle-wall-spots-data.js';
const MASKS = 'tools/barnacle-wall-masks.json';
/** A mask's cells a side at most; else one cell per MASK_CELL px of the art. */
export const MASK_MAX = 64;
const MASK_CELL = 3;
const read = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));

/** The streets this file places barnacles on: [tsid, street row, wanted count]. */
function builderStreets(ecology, snapped, index) {
  return Object.entries(ecology)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([tsid, row]) => [tsid, Number(row?.counts?.mortar_barnacle) || 0])
    .filter(([tsid, want]) => want && !snapped[tsid]?.length && index[tsid]);
}

/** G998: the snapped streets whose file names more barnacles than the snaps showed: [tsid, wanted count]. */
function leftoverStreets(ecology, snapped, index) {
  return Object.entries(ecology)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([tsid, row]) => [tsid, Number(row?.counts?.mortar_barnacle) || 0])
    .filter(([tsid, want]) => snapped[tsid]?.length && want > snapped[tsid].length && index[tsid]);
}

/**
 * G936: measure the alpha mask of every wall and ground deco the builder's streets draw (the art
 * street-render.js draws for the name: DECO_TWINS when the manifest lacks it; null when there is no art).
 * { [sprite]: { w, h, d } }: w x h cells, d base64 bits row-major, 1 where the cell is mostly drawn.
 */
export function measureMasks({ keep = null } = {}) {
  const ecology = read('public/assets/content/street-ecology.json').streets;
  const snapped = read('public/assets/content/barnacle-spots.json').streets;
  const index = read('public/assets/streets/index.json').streets;
  const available = new Set(read('public/assets/decos/manifest.json'));
  const names = new Set();
  for (const [tsid] of [...builderStreets(ecology, snapped, index), ...leftoverStreets(ecology, snapped, index)]) {
    for (const n of barnacleMaskSprites(read(`public/${index[tsid].file}`))) names.add(n);
  }
  const out = {};
  for (const name of [...names].sort()) {
    // #1062: --measure-new keeps every mask already measured (ImageMagick builds differ a cell here and there).
    if (keep && Object.prototype.hasOwnProperty.call(keep, name)) {
      out[name] = keep[name];
      continue;
    }
    const art = available.has(name) ? name : DECO_TWINS[name];
    const file = art && join(root, 'public/assets/decos/groddle', `${art}.webp`);
    if (!file || !existsSync(file)) {
      out[name] = null;
      continue;
    }
    const [iw, ih] = execFileSync('magick', ['identify', '-format', '%w %h', file], { encoding: 'utf8' }).trim().split(' ').map(Number);
    const w = Math.max(1, Math.min(MASK_MAX, Math.ceil(iw / MASK_CELL)));
    const h = Math.max(1, Math.min(MASK_MAX, Math.ceil(ih / MASK_CELL)));
    const raw = execFileSync('magick', [file, '-alpha', 'extract', '-filter', 'box', '-resize', `${w}x${h}!`, '-depth', '8', 'gray:-']);
    const bytes = Buffer.alloc(Math.ceil((w * h) / 8));
    for (let i = 0; i < w * h; i += 1) if (raw[i] >= 128) bytes[i >> 3] |= 1 << (7 - (i & 7));
    out[name] = { w, h, d: bytes.toString('base64') };
  }
  return out;
}

/**
 * PURE: the things the planner seats where a picture shows them (trees, the shrine, rocks: the
 * `fixed` points of their requests, which planStreetPlacements seats before anything else), as
 * keep-clear boxes, so a barnacle the rule places never lands on one (the picture's spot wins).
 */
export function fixedPictureBoxes(population) {
  const out = [];
  for (const req of [treePlacementRequest(population), shrinePlacementRequest(population), rockPlacementRequest(population)]) {
    for (const f of req?.fixed || []) {
      if (!Number.isFinite(f?.x) || !Number.isFinite(f?.y)) continue;
      const w = Number(f.w) || 100;
      const h = Number(f.h) || 120;
      out.push({ x: f.x, y: f.y, key: `fixed:${req.key}`, block: { l: f.x - w / 2, r: f.x + w / 2, t: f.y - h, b: f.y } });
    }
  }
  return out;
}

/**
 * #1502: real drawn canopy dimensions [width, height] (px) of each tree class at spawnTrees'
 * trantDisplayScale (210 px tall for trants, street-ecology.js; 88 x 138 1:1 for Wood Trees).
 * `trant_spice` is 267 px wide (half-width 133.5 px), wider than TREE_FOOTPRINT (180 px).
 */
export const TREE_CANOPY_BY_CLASS = Object.freeze({
  trant_bean: Object.freeze([154, 210]),
  trant_bubble: Object.freeze([127, 210]),
  trant_egg: Object.freeze([224, 210]),
  trant_fruit: Object.freeze([229, 210]),
  trant_gas: Object.freeze([225, 210]),
  trant_spice: Object.freeze([267, 210]),
  wood_tree: Object.freeze([88, 138]),
});

/**
 * PURE (#1502): planned and fixed tree canopy boxes for a street, computed with the street's
 * current candidate barnacle rows (never reading stale barnacle-wall-spots-data.js from disk).
 */
export function plannedTreeCanopyBoxes(street, tsid, population, barnacleRows, hubId = null) {
  if (!population?.treeClasses?.length || !street?.platforms?.length) return [];
  const fixedStreet = structuredClone(street);
  applyStreetFixes(fixedStreet);
  const plats = platformsScreen(fixedStreet);
  const worldW = streetWidth(fixedStreet);
  const rule = MEASURED_NODE_COVERS.mortar_barnacle;
  const barnacleCovers = barnacleRows.map(([x, y, v], index) => {
    const [w, h] = rule.cells[`blister${v}`] || [39, 44];
    return { x, y, key: `node:mortar_barnacle:${index}`, clearance: rule.clearance, block: { l: x - w / 2, r: x + w / 2, t: y - h, b: y }, scenery: true };
  });
  const reserved = [
    ...streetReservedSpots(fixedStreet).filter((r) => !String(r.key || '').startsWith('node:mortar_barnacle:')),
    ...barnacleCovers,
  ];
  const requests = [
    { key: 'player', count: 1, clearance: 190 },
    treePlacementRequest(population),
    gardenPlacementRequest(population),
    { key: 'vendor', count: population.vendor ? 1 : 0, clearance: 120 },
    shrinePlacementRequest(population),
    rockPlacementRequest(population),
    { key: 'piggies', count: population.piggySlots, clearance: 92 },
    { key: 'chickens', count: population.chickenSlots, clearance: 86 },
    { key: 'butterflies', count: population.butterflies, clearance: 62 },
    { key: 'flyingButterflies', count: population.flyingButterflySlots, clearance: 58 },
    { key: 'apples', count: population.apples, clearance: 30 },
    { key: 'musicblocks', count: population.musicblocks, clearance: 45 },
    { key: 'quoins', count: quoinSlotCount(population), clearance: 28 },
    ...estimatedAnimalRequests(population),
    ...resourcePlacementGroups(population),
  ];
  const plan = planStreetPlacements(plats, requests, { worldW, seed: tsid, reserved, tsid, hubId });
  return (plan.groups.trees || []).map((t, i) => {
    const [w, h] = TREE_CANOPY_BY_CLASS[population.treeClasses[i]] || [180, 210];
    return { l: t.x - w / 2, r: t.x + w / 2, t: t.y - h, b: t.y };
  });
}

/** #1502: whether a barnacle row's drawn frame box overlaps any tree canopy box. */
function rowHitsCanopy(row, canopies) {
  if (!canopies.length) return false;
  const [x, y, v] = row;
  const [w, h] = MEASURED_NODE_COVERS.mortar_barnacle.cells[`blister${v}`] || [39, 44];
  const l = x - w / 2;
  const r = x + w / 2;
  const t = y - h;
  const b = y;
  return canopies.some((c) => r > c.l && l < c.r && b > c.t && t < c.b);
}

/** A rule spot's blister variant (js/barnacle-walls.js RULE_VARIANTS: the i-th rule spot of a street, left to right). */
export { RULE_VARIANTS };

export function buildBarnacleWallSpots({ masks = read(MASKS).masks } = {}) {
  const catalog = read('public/assets/content/street-ecology.json');
  const ecology = catalog.streets;
  const snapped = read('public/assets/content/barnacle-spots.json').streets;
  const pictures = read('public/assets/content/barnacle-picture-spots.json').streets;
  const index = read('public/assets/streets/index.json').streets;
  setStreetEcologyCatalog(catalog);
  const spots = {};
  const short = [];
  const unmeasured = new Set();
  const tally = { picture: 0, rule: 0, streets: 0, pictured: 0, tiers: {}, mirrored: 0, moved: 0, dropped: 0 };
  const measuredSpots = nudgedBarnacleSpots(snapped);
  const leftovers = {};
  /** The rows for `want` barnacles on a street past the `measured` ones its snaps show. */
  const place = (tsid, want, measured = []) => {
    const street = read(`public/${index[tsid].file}`);
    for (const n of barnacleMaskSprites(street)) if (!Object.prototype.hasOwnProperty.call(masks, n)) unmeasured.add(n);
    const seen = (pictures[tsid]?.spots || []).slice(0, want - measured.length).map(([x, y, v]) => [x, y, v, 0]);
    const pop = populationForStreet(tsid, ecologyForStreet(tsid));
    // The street's keep-clear spots, less the barnacles' own covers (which this file feeds).
    const reserved = [
      // Pen and fence art (penArtCovers, #575) only ranks garden beds.
      ...streetReservedSpots(street).filter((r) => !r.pen && !String(r.key || '').startsWith('node:mortar_barnacle:')),
      ...fixedPictureBoxes(pop),
    ];
    const keep = [...measured, ...seen].map(([x, y]) => ({ x, y }));
    const toRows = (ruleSpots) => {
      // A spot that should face one way is mirrored when its variant's art faces the other (G936, #1062).
      // #1062: rows go in the order of where G936 had them (`from` for a moved one), so a moved barnacle keeps its key.
      const ruleRows = ruleSpots.map((s) => {
        const mirror = Boolean(s.face) && s.face !== BARNACLE_VARIANT_FACES[s.variant];
        return { at: s.from || s, row: [s.x, s.y, s.variant, s.tier, ...(mirror ? [1] : [])] };
      });
      const rows = [...seen.map((row) => ({ at: { x: row[0], y: row[1] }, row })), ...ruleRows]
        .sort((a, b) => a.at.x - b.at.x || a.at.y - b.at.y)
        .map((r) => r.row);
      return { ruleRows, rows };
    };
    const need = want - measured.length - seen.length;
    const avoid = [];
    let rule = barnacleWallSpots(street, need, { reserved, keep, masks, variants: RULE_VARIANTS });
    let { ruleRows, rows } = toRows(rule);
    // #1502: reseat any wall-rule barnacle that overlaps a planned tree's drawn canopy box
    // (preserving #1062 key order and leaving every non-colliding barnacle untouched).
    for (let pass = 0; pass < 3 && rule.length; pass += 1) {
      const canopies = plannedTreeCanopyBoxes(street, tsid, pop, [...measured, ...rows], index[tsid].hubId ?? null);
      if (!ruleRows.some((r) => rowHitsCanopy(r.row, canopies))) break;
      avoid.push(...canopies);
      rule = barnacleWallSpots(street, need, { reserved, keep, masks, variants: RULE_VARIANTS, avoid });
      ({ ruleRows, rows } = toRows(rule));
    }
    tally.moved += rule.filter((s) => s.from).length;
    tally.dropped += want - measured.length - seen.length - rule.length;
    if (measured.length + rows.length < want) short.push(`${index[tsid].label} (${tsid}): ${measured.length + rows.length} of ${want}`);
    tally.streets += 1;
    if (seen.length) tally.pictured += 1;
    tally.picture += seen.length;
    tally.rule += rule.length;
    for (const s of rule) tally.tiers[s.tier] = (tally.tiers[s.tier] || 0) + 1;
    tally.mirrored += ruleRows.filter((r) => r.row[4] === 1).length;
    return rows;
  };
  for (const [tsid, want] of builderStreets(ecology, snapped, index)) spots[tsid] = place(tsid, want);
  // G998: a snapped street's leftovers on its walls too, after the spots its snaps measured.
  for (const [tsid, want] of leftoverStreets(ecology, snapped, index)) leftovers[tsid] = place(tsid, want, measuredSpots[tsid]);
  const row = ([tsid, list]) => `  ${tsid}: Object.freeze([${list.map((r) => `[${r.join(', ')}]`).join(', ')}]),`;
  const lines = Object.entries(spots).map(row);
  const leftoverLines = Object.entries(leftovers).map(row);
  const text = `// Generated by tools/build-barnacle-wall-spots.mjs: never edit by hand.
/**
 * G916 (#446): Mortar Barnacle spots for the streets no full-street snap covers, left to right
 * (mortar_barnacle:<i> is the i-th): [x, y, blister, tier] in street px (0, 0 = the street's top
 * left; x, y the art's bottom centre, as barnacle-spots.json). tier 0 measured on a picture
 * (assets/content/barnacle-picture-spots.json cites it), 1 a wall of the kinds the measured streets
 * use, 2 another big deco, 3 a ledge's underside, 4 the floor (js/barnacle-walls.js). G936: a fifth
 * field 1 draws the barnacle mirrored (#1062: it faces its own side of its wall). #1062: rows are in
 * key order (where G936 placed them, left to right), so a spot moved to sit whole keeps its key.
 * street-ecology.js MEASURED_NODE_SPOTS reads them beside BARNACLE_SPOTS.
 */
export const BARNACLE_WALL_SPOTS = Object.freeze({
${lines.join('\n')}
});

/**
 * G998 (#489): the barnacles a snapped street's file names past those its snaps show (barnacle-spots.json),
 * on its walls by the same rule (or tier 0, read on a picture of it: barnacle-picture-spots.json cites it).
 * street-ecology.js MEASURED_NODE_SPOTS puts them after the measured spots, so those keep their keys.
 */
export const BARNACLE_LEFTOVER_SPOTS = Object.freeze({
${leftoverLines.join('\n')}
});
`;
  return { text, spots, leftovers, short, tally, unmeasured: [...unmeasured].sort() };
}

function main() {
  const check = process.argv.includes('--check');
  if (process.argv.includes('--measure') || process.argv.includes('--measure-new')) {
    const masks = measureMasks({ keep: process.argv.includes('--measure-new') ? read(MASKS).masks : null });
    const about = 'G936: alpha masks of the wall and ground decos the barnacle wall rule reads (js/barnacle-walls.js). Generated by node tools/build-barnacle-wall-spots.mjs --measure from public/assets/decos/groddle; do not edit by hand. { [sprite]: { w, h, d } }: w x h cells, d base64 bits row-major (1 = drawn); null = no art.';
    const rows = Object.entries(masks).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`);
    const text = `{"about":${JSON.stringify(about)},\n"masks":{\n${rows.join(',\n')}\n}}\n`;
    writeFileSync(join(root, MASKS), text);
    console.log(`${MASKS}: ${Object.keys(masks).length} decos`);
  }
  const { text, short, tally, unmeasured } = buildBarnacleWallSpots();
  const out = join(root, OUT);
  let before = '';
  try { before = readFileSync(out, 'utf8'); } catch { /* new */ }
  if (short.length) console.error(`streets short of their count: ${short.join('; ')}`);
  if (unmeasured.length) console.error(`decos with no mask (run node tools/build-barnacle-wall-spots.mjs --measure): ${unmeasured.join(', ')}`);
  const summary = `${tally.streets} streets, ${tally.picture} barnacles measured on pictures (${tally.pictured} streets), ${tally.rule} by the wall rule (tiers ${JSON.stringify(tally.tiers)}, ${tally.mirrored} mirrored, ${tally.moved} moved to sit whole, ${tally.dropped} with no seat)`;
  if (check) {
    if (before !== text || short.length || unmeasured.length) {
      console.error(`${OUT} is stale: run node tools/build-barnacle-wall-spots.mjs`);
      process.exit(1);
    }
    console.log(`barnacle wall spots are current: ${summary}`);
    return;
  }
  if (before !== text) writeFileSync(out, text);
  console.log(`${OUT}: ${summary}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
