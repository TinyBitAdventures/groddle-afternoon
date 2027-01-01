#!/usr/bin/env node
/**
 * #882: a picture for each Encyclopedia place Glitch drew no thumbnail for.
 *
 * Tiny Speck's world map gave most regions a small 150 x 91 thumbnail (public/assets/maps/art/thumbs,
 * the Places tiles and each region page's picture). Eight regions with streets have none: Naraka,
 * Ilmenskie Caverns, Ilmenskie Deeps, The Seams, Gentle Island, Moshi Moshi Oshilatis, Party Locations
 * and Underground Puzzles. Austin (2026-12-11): give each one cropped from its own street art, no new
 * drawing. So each is a window of one of its streets' loading strip (tools/loading-strips: the street's
 * own CC0 layers drawn by the game's renderer, sky left out) laid over that street's day sky
 * (loading-sky.js stripDaySkyStops, the picture the strip's encyclopedia street page shows), cut to
 * the thumbnails' shape and size and saved as they are (JPEG, quality 67). Glitch had no picture for
 * these regions: the pages say the picture is ours, cropped from the street named (data.mjs).
 *
 * The street and the window's left edge (x, in the strip's 1680 x 320 pixels) are picked by eye in
 * place-crops.json, one row a region, with the sha256 of the strip and of the picture made from it.
 *
 *   node tools/encyclopedia/place-crops.mjs          write the pictures and their hashes
 *   node tools/encyclopedia/place-crops.mjs --check  exit 1 if a region with streets and no thumbnail
 *                                                    has no row, or a strip or picture is not the one recorded
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUB = join(ROOT, 'public');
export const PLACE_CROPS_PATH = join(dirname(fileURLToPath(import.meta.url)), 'place-crops.json');
export const PLACE_CROPS_DIR = 'assets/maps/art/place-crops';
/** Tiny Speck's thumbnails' size and JPEG quality (public/assets/maps/art/thumbs). */
export const THUMB_W = 150;
export const THUMB_H = 91;
export const THUMB_QUALITY = 67;
/** The loading strip's size (tools/loading-strips/build.mjs: 840 x 160 at 2x). */
export const STRIP_H = 320;
export const STRIP_W = 1680;
/** The window cut from the strip: its full height, at the thumbnails' shape. */
export const CROP_W = Math.round((STRIP_H * THUMB_W) / THUMB_H);

export const PLACE_CROPS = JSON.parse(readFileSync(PLACE_CROPS_PATH, 'utf8'));
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
/** The picture's path under public/ for a region row. */
export const cropFile = (row) => `${PLACE_CROPS_DIR}/${row.slug}.jpg`;

const strips = () => JSON.parse(readFileSync(join(PUB, 'assets/content/loading-images.json'), 'utf8'));

/**
 * Hub id -> hub JSON, for every region with no Tiny Speck thumbnail and a street with a loading strip
 * (POLs' one street, "main street (do not use!)", has none, and no Places page).
 */
export function thumblessRegions() {
  const dir = join(PUB, 'assets/maps/hubs');
  const s = strips();
  const out = new Map();
  for (const f of readdirSync(dir).filter((x) => /^hub-\d+\.json$/.test(x))) {
    const hub = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    if (!hub.thumbLocal && (hub.streets || []).some((st) => s[`G${st.tsid.slice(1)}`]?.local)) out.set(String(hub.hubId), hub);
  }
  return out;
}

/** What region-thumbs.mjs cuts a region's sharp picture from: source(row) the strip under public/, args(row) the full-size window for magick. */
export async function placeCropMaker() {
  const { stripDaySkyStops } = await import(pathToFileURL(join(PUB, 'js/loading-sky.js')).href);
  const s = strips();
  return { source: (row) => s[row.street].local, args: (row) => windowArgs(row, s[row.street], stripDaySkyStops) };
}

function windowArgs(row, strip, stripDaySkyStops) {
  const stops = stripDaySkyStops(strip.day);
  // [[0, a], [1, b]] or [[0, top], [p, top], [1, bottom]]: a flat band, then the gradient.
  const flat = stops.length === 3 ? Math.round(stops[1][0] * STRIP_H) : 0;
  const sky = [
    ...(flat ? ['-size', `${CROP_W}x${flat}`, `xc:${stops[0][1]}`] : []),
    '-size', `${CROP_W}x${STRIP_H - flat}`, `gradient:${stops.at(-2)[1]}-${stops.at(-1)[1]}`,
    ...(flat ? ['-append'] : []),
  ];
  return [
    ...sky, '(', join(PUB, strip.local), '-crop', `${CROP_W}x${STRIP_H}+${row.x}+0`, '+repage', ')',
    '-compose', 'over', '-composite',
  ];
}

async function make(row, strip) {
  const { stripDaySkyStops } = await import(pathToFileURL(join(PUB, 'js/loading-sky.js')).href);
  const out = join(PUB, cropFile(row));
  mkdirSync(dirname(out), { recursive: true });
  execFileSync('magick', [
    ...windowArgs(row, strip, stripDaySkyStops), '-filter', 'Lanczos', '-resize', `${THUMB_W}x${THUMB_H}!`,
    '-strip', '-interlace', 'none', '-quality', String(THUMB_QUALITY), out,
  ]);
  return out;
}

/** The problems --check reports ([] when all is well). */
export function checkPlaceCrops() {
  const problems = [];
  const s = strips();
  const want = thumblessRegions();
  for (const [id, hub] of want) if (!PLACE_CROPS.regions[id]) problems.push(`${hub.hubName} (hub ${id}) has streets, no thumbnail and no crop row`);
  for (const [id, row] of Object.entries(PLACE_CROPS.regions)) {
    const hub = want.get(id);
    if (!hub) { problems.push(`hub ${id} (${row.region}) is not a region with streets and no thumbnail`); continue; }
    if (!(hub.streets || []).some((st) => `G${st.tsid.slice(1)}` === row.street)) problems.push(`${row.region}: ${row.street} is not one of its streets`);
    const strip = s[row.street];
    if (!strip?.local) { problems.push(`${row.region}: ${row.street} has no loading strip`); continue; }
    if (!(row.x >= 0 && row.x + CROP_W <= STRIP_W)) problems.push(`${row.region}: x ${row.x} puts the window off the strip`);
    if (sha256(join(PUB, strip.local)) !== row.stripSha256) problems.push(`${row.region}: ${strip.local} changed since its crop was made (rerun place-crops.mjs)`);
    const file = join(PUB, cropFile(row));
    if (!existsSync(file)) problems.push(`${row.region}: ${cropFile(row)} is missing`);
    else if (sha256(file) !== row.sha256) problems.push(`${row.region}: ${cropFile(row)} is not the picture recorded`);
  }
  return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--check')) {
    const problems = checkPlaceCrops();
    for (const p of problems) console.error(`place-crops: ${p}`);
    if (problems.length) process.exit(1);
    console.log(`place-crops: ${Object.keys(PLACE_CROPS.regions).length} region pictures current`);
  } else {
    const s = strips();
    for (const row of Object.values(PLACE_CROPS.regions)) {
      const strip = s[row.street];
      const out = await make(row, strip);
      row.stripSha256 = sha256(join(PUB, strip.local));
      row.sha256 = sha256(out);
      console.log(`${row.region}: ${cropFile(row)} from ${row.streetName} at x ${row.x}`);
    }
    writeFileSync(PLACE_CROPS_PATH, `${JSON.stringify(PLACE_CROPS, null, 2)}\n`);
  }
}
