#!/usr/bin/env node
/**
 * The Encyclopedia's small region pictures, sharp (W535, Austin 2027-01-01: "the thumbnails on pages like
 * /encyclopedia/places/nottis/ are really blurry. Can we remake them based on our larger images?").
 *
 * Tiny Speck's own are 150 x 91 JPEGs (assets/maps/art/thumbs), drawn at 144 px on a region's page. Each is made again
 * from the region's Map painting (assets/maps/art/bg/<name>@2x.webp, 1520 x 920, repainted from that same thumbnail:
 * tools/provenance/repainted-maps.json), and the eight regions with no thumbnail from the street strip their crop is cut
 * from (place-crops.mjs). Two files each, 150 x 91 and 450 x 273, in assets/maps/art/region-thumbs. Abbasid has no painting
 * and keeps Tiny Speck's. The originals stay as they are: the restoration pages compare with them.
 *
 *   node tools/encyclopedia/region-thumbs.mjs          write the missing or stale ones, and region-thumbs.json
 *   node tools/encyclopedia/region-thumbs.mjs --check  exit 1 if one is missing or its source changed
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { HUB_MAP_BACKGROUNDS } from '../../public/js/hub-map-backgrounds.js?v=43529795';
import { PLACE_CROPS, THUMB_H, THUMB_W, placeCropMaker } from './place-crops.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PUB = join(HERE, '..', '..', 'public');
const LIST = join(HERE, 'region-thumbs.json');
export const REGION_THUMBS_DIR = 'assets/maps/art/region-thumbs';
/** The painting's outermost px, cut off: a few paintings have a pale line along an edge. */
const EDGE = 8;
const SIZES = [['', 1], ['@3x', 3]];
const sha = (path) => createHash('sha256').update(readFileSync(join(PUB, path))).digest('hex').slice(0, 16);

/** Every region picture: [{ name, src, from }], `from` the thumbnail it stands for, or the place crop's row. */
export function regionThumbs() {
  const out = new Map();
  for (const bg of Object.values(HUB_MAP_BACKGROUNDS)) {
    if (bg.thumb) out.set(bg.thumb, { name: bg.thumb.replace(/^.*\/sm_|\.jpg$/g, ''), src: bg.x2, from: bg.thumb });
  }
  for (const row of Object.values(PLACE_CROPS.regions)) out.set(row.slug, { name: row.slug, src: null, row, from: row.slug });
  return [...out.values()];
}

/** The region picture (under public/) for a thumbnail's path or a place crop's slug, or '' when there is none. */
export function regionThumb(from) {
  const name = String(from || '').replace(/^.*\/sm_|\.jpg$/g, '');
  const file = `${REGION_THUMBS_DIR}/${name}.webp`;
  return name && existsSync(join(PUB, file)) ? file : '';
}

/** I1636: a region's whole Map painting, { x1, x2 } (760 and 1520 px wide), by its picture, or null when it has none. */
export function regionPainting(slug, icon) {
  const name = /region-thumbs\/([^/]+)\.webp$/.exec(icon?.src || '')?.[1] || slug;
  const bare = (x) => x.replace(/[^a-z0-9]/g, '');
  const bg = Object.values(HUB_MAP_BACKGROUNDS).find((b) => b.x2 && bare(/([^/]+)@2x\.webp$/.exec(b.x2)?.[1] || '') === bare(name));
  return bg && existsSync(join(PUB, bg.x2)) ? { x1: bg.x1, x2: bg.x2 } : null;
}

const files = (name) => SIZES.map(([at]) => `${REGION_THUMBS_DIR}/${name}${at}.webp`);
const readList = () => (existsSync(LIST) ? JSON.parse(readFileSync(LIST, 'utf8')) : {});

async function main() {
  const check = process.argv.includes('--check');
  const list = readList();
  const next = {};
  const crop = await placeCropMaker();
  const bad = [];
  let wrote = 0;
  mkdirSync(join(PUB, REGION_THUMBS_DIR), { recursive: true });
  for (const t of regionThumbs()) {
    const src = t.src || crop.source(t.row);
    next[t.name] = sha(src);
    if (list[t.name] === next[t.name] && files(t.name).every((f) => existsSync(join(PUB, f)))) continue;
    if (check) { bad.push(t.name); continue; }
    SIZES.forEach(([, k], i) => {
      const input = t.src ? [join(PUB, t.src), '-shave', `${EDGE}x${EDGE}`] : crop.args(t.row);
      execFileSync('magick', [...input, '-filter', 'Lanczos', '-resize', `${THUMB_W * k}x${THUMB_H * k}!`, '-strip', '-quality', '86', '-define', 'webp:method=6', join(PUB, files(t.name)[i])]);
    });
    wrote += 1;
  }
  if (check) {
    if (bad.length) { console.error(`region-thumbs: missing or stale: ${bad.join(', ')} (node tools/encyclopedia/region-thumbs.mjs)`); process.exit(1); }
    console.log(`region-thumbs: ${Object.keys(next).length} regions current`);
    return;
  }
  writeFileSync(LIST, `${JSON.stringify(next, null, 1)}\n`);
  console.log(`region-thumbs: ${wrote} of ${Object.keys(next).length} regions written`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();
