#!/usr/bin/env node
/**
 * STREET EXTENSIONS builder (root R34; Austin's rulings 2026-12-02): for a street, the decos that
 * carry it on STREET_EXT_W (480) world px past its right end, composed from that street's own layers'
 * Tiny Speck decos, written once as data (public/assets/street-ext/<tsid>.json; format in
 * public/js/street-ext.js). Ours (inventions.json street-extensions): Glitch never drew past an end.
 *
 * What it places, per layer that ends at the street's end (the middleground, the layers the street's
 * size, the front layers; far layers narrower than the street slide over the reachable width instead,
 * street-render parallaxSlideWidth, and get nothing):
 * - The ground: the layer's wide, low pieces near the end (grass tops, earth, strata, cross-sections,
 *   cave walls) grouped into rows by their foot and height, each row carried on at its own spacing
 *   (a close-set row stays close-set, a scatter of patches stays a scatter) and at its own height, the
 *   pieces cycled through the row's own sprites with their flips varied. Nothing is mirrored.
 * - Never copied: trees, buildings, signs, ladders, lights, anything taller than wide (an object):
 *   nothing stands twice.
 * - A few small accents (tufts, flowers, rocks, bushes) chosen from the layer's own small decos on the
 *   end's ground level, never one of those within ACCENT_NEAR of the end, set down on the walk line.
 * - The far STREET_EXT_FADE px fade into the street's sky and ground colours (drawn by street-render).
 * Deterministic: the same street file gives the same bytes (--check).
 *
 *   node tools/street-ext/build.mjs --streets=<tsid,...>   build those (adds them to the index)
 *   node tools/street-ext/build.mjs                        rebuild every street in the index
 *   node tools/street-ext/build.mjs --check                exit 1 when a file or the index is stale
 *   node tools/street-ext/build.mjs --street=<tsid> --print  print one street's extension and flags
 *
 * A hand override, tools/street-ext/hand/<tsid>.json (same shape, made: 'hand'; the hand pass), wins
 * over the generated one and is copied as it is.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STREET_EXT_FORMAT, STREET_EXT_W, STREET_EXT_FADE, STREET_EXT_DIR, extLayerWidth } from '../../public/js/street-ext.js?v=86afb67d';
import { platformsScreen } from '../../public/js/street-model.js?v=a9a05f9d';
import { edgeMirrorGroundY, parallaxLayerReaches, layerIsDrawn, decoWhollyAboveTop } from '../../public/js/street-render.js?v=7eb6b14b';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STREETS = join(ROOT, 'public/assets/streets');
const OUT = join(ROOT, 'public', STREET_EXT_DIR);
const HAND = join(ROOT, 'tools/street-ext/hand');

/** The builder's own version: bump it when the placement rules change (every file rebuilds). */
export const BUILDER_VERSION = 1;

/** How far in from a layer's end its pieces are read (its own px). */
export const READ_WINDOW = 900;
/** Accents within this of the end are never chosen (the one beside the end would read as a double). */
export const ACCENT_NEAR = 600;
/** A layer's extension holds at most this many decos (the street's own art, in a strip 480 px wide). */
export const MAX_LAYER_DECOS = 90;

/** Names that are objects, never ground: what would stand twice if copied. */
export const OBJECT_NAME = /tree|trunk|house|door|sign|ladder|lantern|lamp|light|shaft|_ray|cloud|sky|star|moon|_sun|apartment|statue|shrine|hall_|rug_|bureau|pinecluster|branch|crystal|icicle|mushroom|shroom|fungus|organ|legs_|window|fence|_post|pole|bench|table|chair|machine|vendor|cart|barrel|crate|pipe|bridge|hanging|vine|rope|bubble|shadow|blur|gradient|blackcover|mask|test|portal|teleport|subway|train|tower|pillar|column|arch|gate|well|tent|hut|cabin|castle|boat|ship|wheel|flag|banner|bottletree|climbingtree|waterfall|fish|bird|owl|slug|snail|penaltybox|wallpaper|jethimadh|newxp|bag_|nailed|board/;
/** Names of small ground accents (set down fresh, under 340 x 220 px); OBJECT_NAME wins over these. */
export const ACCENT_NAME = /flower|plant|fern|clover|pampas|tuft|weed|grass_solid|groddle_grass|bush|rock_|pebble|gravel|moss|wildflower/;

const hex8 = (text) => createHash('sha256').update(text).digest('hex').slice(0, 8);

/** FNV-1a: a stable number from a key (placement choices). */
export function stableHash(key) {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** A deco's box in its layer's px (bottom-centre anchor, turned by r about it). */
export function decoBox(d, at) {
  const w = Math.abs(Number(d.w) || 0);
  const h = Math.abs(Number(d.h) || 0);
  const r = ((Number(d.r) || 0) * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const [px, py] of [[-w / 2, 0], [w / 2, 0], [-w / 2, -h], [w / 2, -h]]) {
    const x = at.x + px * c - py * s;
    const y = at.y + px * s + py * c;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  return { x0, x1, y0, y1, w, h };
}

/**
 * PURE: what a deco is to the builder: 'ground' (a wide, low piece or a wide wall of it: carried on in
 * rows), 'accent' (small: may be set down fresh), 'object' (never copied).
 */
export function decoKind(d) {
  const name = String(d.sprite || '');
  const w = Math.abs(Number(d.w) || 0);
  const h = Math.abs(Number(d.h) || 0);
  if (d.src || d.hidden || !(w > 0) || !(h > 0)) return 'object';
  if (OBJECT_NAME.test(name)) return 'object';
  if (ACCENT_NAME.test(name) && w < 340 && h < 220) return 'accent';
  if (w >= 160 && (h <= 0.62 * w || (w >= 600 && h <= 1.3 * w))) return 'ground';
  if (w < 240 && h < 200) return 'accent';
  return 'object';
}

/** PURE: the walk line's y under x nearest `nearY` (a platform segment spanning x), or null. */
export function walkYAt(plats, x, nearY) {
  let best = null;
  for (const p of plats || []) {
    if (!p || p.pcPerm === 1 || p.pcPerm === 0) continue;
    const a = Math.min(p.x1, p.x2);
    const b = Math.max(p.x1, p.x2);
    if (!(x >= a && x <= b) || b - a < 1) continue;
    const y = p.y1 + ((x - p.x1) / (p.x2 - p.x1 || 1)) * (p.y2 - p.y1);
    if (best === null || Math.abs(y - nearY) < Math.abs(best - nearY)) best = y;
  }
  return best;
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)] : NaN;
};

/** PURE: group ground pieces into rows: the same foot (within 24 px or a fifth of their height) and a like height. */
export function groundRows(pieces) {
  const rows = [];
  for (const p of [...pieces].sort((a, b) => a.box.y1 - b.box.y1 || a.box.x0 - b.box.x0)) {
    const row = rows.find((r) => Math.abs(r.y1 - p.box.y1) <= Math.max(24, 0.2 * p.box.h) && p.box.h >= r.h * 0.55 && p.box.h <= r.h * 1.8);
    if (row) row.pieces.push(p);
    else rows.push({ y1: p.box.y1, h: p.box.h, pieces: [p] });
  }
  for (const r of rows) r.pieces.sort((a, b) => a.at.x - b.at.x || a.index - b.index);
  return rows;
}

/** PURE: how much of a row's span its pieces cover (1: close-set, under ~0.85: a scatter). */
export function rowCover(pieces) {
  const spans = pieces.map((p) => [p.box.x0, p.box.x1]).sort((a, b) => a[0] - b[0]);
  let covered = 0;
  let end = -Infinity;
  for (const [a, b] of spans) {
    if (b <= end) continue;
    covered += b - Math.max(a, end);
    end = b;
  }
  const span = spans.length ? Math.max(...spans.map((s) => s[1])) - spans[0][0] : 0;
  return span > 0 ? covered / span : 0;
}

/**
 * PURE: one row carried on past `end` (the layer's end, its own px) to `to`: from the row's rightmost
 * piece, at the row's own step, each piece one of the row's own sprites (never the same sprite and
 * flip twice running where the row has another), its flip by a stable hash. Returns new decos.
 */
export function carryRow(row, end, to, key) {
  const pieces = row.pieces;
  const last = pieces.reduce((a, b) => (b.box.x1 > a.box.x1 ? b : a));
  if (last.box.x1 >= to + 24) return [];
  const xs = pieces.map((p) => p.at.x);
  const gaps = [];
  for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > 8) gaps.push(xs[i] - xs[i - 1]);
  const wAvg = pieces.reduce((s, p) => s + p.box.w, 0) / pieces.length;
  const close = pieces.length < 2 || rowCover(pieces) >= 0.85;
  let step = gaps.length ? median(gaps) : 0.8 * wAvg;
  step = close ? Math.min(Math.max(step, 0.45 * wAvg), 0.9 * wAvg) : Math.max(step, 0.6 * wAvg);
  // Only a row that runs to the end carries on: a ledge that stops short of it stops where it did.
  if (last.box.x1 < end - (close ? 60 : Math.max(60, step))) return [];
  // Pieces turned more than a few degrees make a sawtooth when repeated: the level ones lead.
  const level = pieces.filter((p) => Math.abs(Number(p.deco.r) || 0) <= 4);
  const sources = level.length ? level : pieces;
  const out = [];
  let x = last.at.x;
  let prev = `${last.deco.sprite}|${Boolean(last.deco.flip)}`;
  for (let i = 0; i < 40; i++) {
    const h = stableHash(`${key}:${i}`);
    const jitter = close ? 0 : ((h % 1000) / 1000 - 0.5) * 0.3 * step;
    x += step + jitter;
    let src = sources[h % sources.length];
    let flip = ((h >>> 11) & 1) === 1;
    if (sources.length > 1 && `${src.deco.sprite}|${flip}` === prev) src = sources[(h + 1) % sources.length];
    if (`${src.deco.sprite}|${flip}` === prev && new Set(sources.map((s) => s.deco.sprite)).size < 2) flip = !flip;
    const half = src.box.w / 2;
    if (x - half > to) break;
    const d = src.deco;
    // A piece mostly inside the street would draw over the street's own art: the chain moves on past it.
    if (x + half * 0.5 < end) continue;
    // The row stays at its own height: a close-set row at the end piece's foot, a scatter at each piece's own.
    const dy = close ? last.at.y - src.at.y : 0;
    out.push({ deco: d, x, y: src.at.y + dy, flip, r: Math.abs(Number(d.r) || 0) <= 4 ? Number(d.r) || 0 : 0 });
    prev = `${d.sprite}|${flip}`;
  }
  return out;
}

/**
 * PURE: a street's extension (the file's object, without its hash): every layer that ends at the
 * street's end gets its rows carried on, the middleground its accents too. `available`: the deco
 * names the game can draw (assets/decos/manifest.json); a piece whose art is missing is never used.
 */
export function buildExtension(street, { available = null, extW = STREET_EXT_W, fade = STREET_EXT_FADE } = {}) {
  const W = street.bounds.r - street.bounds.l;
  const H = street.bounds.b - street.bounds.t;
  const plats = platformsScreen(street);
  const gy = edgeMirrorGroundY(plats, 'right', H);
  const layers = street.layers || [];
  const mz = layers.findIndex((l) => l.id === 'middleground');
  const mlz = mz < 0 ? null : (layers[mz].z ?? mz);
  const flags = [];
  const out = {};
  let groundTop = Math.round(gy);
  layers.forEach((layer, li) => {
    if (!layerIsDrawn(layer)) return;
    const mg = layer.id === 'middleground';
    const parallax = !mg && layer.w > 0 && layer.h > 0;
    if (!mg && !parallax) return;
    const lw = mg ? W : layer.w;
    const lh = mg ? H : layer.h;
    const far = mlz !== null && (layer.z ?? li) < mlz;
    if (parallaxLayerReaches({ w: lw, far }, W, 0)) return;
    const reach = extLayerWidth(lw, W, extW);
    if (!(reach > 0)) return;
    // The end's walk line in this layer's px (a parallax layer's bottom meets the street's bottom).
    const lg = gy - (H - lh);
    const toLocal = (d) => (mg ? { x: d.x - street.bounds.l, y: d.y - street.bounds.t } : { x: d.x, y: d.y });
    const toLayer = (x, y) => (mg ? { x: Math.round(x + street.bounds.l), y: Math.round(y + street.bounds.t) } : { x: Math.round(x), y: Math.round(y) });
    const all = (layer.decos || []).map((deco, index) => ({ deco, index, at: toLocal(deco) }))
      .filter((p) => !(mg && street.bounds && decoWhollyAboveTop(p.deco, street.bounds.t)))
      .filter((p) => !available || available.has(p.deco.sprite));
    for (const p of all) {
      p.box = decoBox(p.deco, p.at);
      p.kind = decoKind(p.deco);
    }
    const near = all.filter((p) => p.box.x1 > lw - READ_WINDOW && p.box.x0 < lw + reach);
    const rows = groundRows(near.filter((p) => p.kind === 'ground'));
    // The fade's colours change from sky to ground at the top of the ground at the end (street y).
    if (mg) {
      const tops = near.filter((p) => p.kind === 'ground' && p.box.x1 > lw - 300 && p.box.x0 < lw).map((p) => p.box.y0);
      groundTop = Math.round(tops.length ? Math.min(...tops) : gy);
    }
    let decos = [];
    rows.forEach((row, ri) => {
      for (const c of carryRow(row, lw, lw + reach, `${street.tsid}:${layer.id}:${ri}`)) {
        decos.push({ c, row: ri });
      }
    });
    // Accents on the middleground's walk line: the layer's own small decos on that level, never the nearest.
    if (mg && rows.length) {
      const pool = all.filter((p) => p.kind === 'accent' && p.box.x1 < lw - ACCENT_NEAR && p.box.x0 > 0)
        .map((p) => ({ p, wy: walkYAt(plats, p.at.x, p.at.y) }))
        .filter((a) => a.wy !== null && Math.abs(a.p.at.y - a.wy) <= 24 && Math.abs(a.wy - lg) <= 160);
      const want = Math.min(pool.length, Math.max(0, Math.round(reach / 200)));
      const used = [];
      for (let i = 0; i < want * 4 && used.length < want; i++) {
        const h = stableHash(`${street.tsid}:accent:${i}`);
        const a = pool[h % pool.length];
        const x = lw + 50 + ((h >>> 8) % 1000) / 1000 * (reach * 0.72 - 50);
        if (used.some((u) => Math.abs(u.x - x) < 140 || u.a.p.deco.sprite === a.p.deco.sprite)) continue;
        used.push({ a, x });
        decos.push({ c: { deco: a.p.deco, x, y: lg + (a.p.at.y - a.wy), flip: ((h >>> 20) & 1) === 1, r: 0 }, accent: true });
      }
    }
    if (!decos.length) return;
    // Keep the strip within its budget: the nearest pieces first (the far end fades anyway).
    decos.sort((a, b) => a.c.x - b.c.x);
    if (decos.length > MAX_LAYER_DECOS) {
      flags.push(`trimmed:${layer.id}`);
      decos = decos.slice(0, MAX_LAYER_DECOS);
    }
    out[layer.id] = decos.map(({ c }) => {
      const d = c.deco;
      const at = toLayer(c.x, c.y);
      const e = { sprite: d.sprite, x: at.x, y: at.y, w: d.w, h: d.h, z: d.z || 0 };
      if (c.r) e.r = c.r;
      if (c.flip) e.flip = true;
      return e;
    });
  });
  // For the hand pass: an end with no ground carried on at its walk line on any layer (a building,
  // a cliff, a cave mouth), and one with nothing at all (it keeps its v0.90.0 edge: usableStreetExt).
  const atWalk = layers.some((layer) => (out[layer.id] || []).some((d) => {
    const mg = layer.id === 'middleground';
    const lh = mg ? H : layer.h;
    const b = decoBox(d, mg ? { x: d.x - street.bounds.l, y: d.y - street.bounds.t } : { x: d.x, y: d.y });
    const lg = gy - (H - lh);
    return b.y0 <= lg + 40 && b.y1 >= lg - 40;
  }));
  if (!Object.keys(out).length) flags.push('fade-only');
  else if (!atWalk) flags.push('no-walk-ground');
  return {
    v: STREET_EXT_FORMAT,
    tsid: street.tsid,
    made: 'generated',
    builder: BUILDER_VERSION,
    right: { w: extW, fade, groundTop, flags, layers: out },
  };
}

/** The deco names the game can draw. */
export function availableDecos() {
  return new Set(JSON.parse(readFileSync(join(ROOT, 'public/assets/decos/manifest.json'), 'utf8')));
}

/** The file for one street: its hand override, else the generated extension; with the street file's hash. */
export function extensionFile(tsid, available = availableDecos()) {
  const text = readFileSync(join(STREETS, `${tsid}.json`), 'utf8');
  const street = JSON.parse(text);
  const handPath = join(HAND, `${tsid}.json`);
  const ext = existsSync(handPath) ? { ...JSON.parse(readFileSync(handPath, 'utf8')), made: 'hand' } : buildExtension(street, { available });
  return `${JSON.stringify({ ...ext, street: hex8(text) })}\n`;
}

const indexPath = join(OUT, 'index.json');
const readIndex = () => (existsSync(indexPath) ? JSON.parse(readFileSync(indexPath, 'utf8')) : { v: STREET_EXT_FORMAT, streets: {} });
const indexText = (tsids) => `${JSON.stringify({ v: STREET_EXT_FORMAT, streets: Object.fromEntries([...tsids].sort().map((t) => [t, 1])) }, null, 1)}\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => {
    const m = a.match(/^--([^=]+)(?:=(.*))?$/);
    return m ? [m[1], m[2] ?? true] : [a, true];
  }));
  const available = availableDecos();
  if (args.print && args.street) {
    const ext = JSON.parse(extensionFile(String(args.street), available));
    const counts = Object.fromEntries(Object.entries(ext.right.layers).map(([k, v]) => [k, v.length]));
    console.log(JSON.stringify({ tsid: ext.tsid, made: ext.made, flags: ext.right.flags, decos: counts }));
    process.exit(0);
  }
  const index = readIndex();
  const listed = new Set(Object.keys(index.streets || {}));
  const hand = existsSync(HAND) ? readdirSync(HAND).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)) : [];
  for (const t of hand) listed.add(t);
  if (args.streets) for (const t of String(args.streets).split(',').filter(Boolean)) listed.add(t);
  const stale = [];
  if (!args.check) mkdirSync(OUT, { recursive: true });
  for (const tsid of [...listed].sort()) {
    const want = extensionFile(tsid, available);
    const path = join(OUT, `${tsid}.json`);
    const have = existsSync(path) ? readFileSync(path, 'utf8') : null;
    if (have === want) continue;
    if (args.check) stale.push(tsid);
    else {
      writeFileSync(path, want);
      const ext = JSON.parse(want);
      const n = Object.values(ext.right.layers).reduce((s, v) => s + v.length, 0);
      console.log(`${tsid} ${n} decos${ext.right.flags.length ? ` (${ext.right.flags.join(', ')})` : ''}`);
    }
  }
  // Files for streets no longer listed are stale too.
  const files = existsSync(OUT) ? readdirSync(OUT).filter((f) => f.endsWith('.json') && f !== 'index.json').map((f) => f.slice(0, -5)) : [];
  for (const t of files) if (!listed.has(t)) stale.push(`${t} (not listed)`);
  const idx = indexText(listed);
  if ((existsSync(indexPath) ? readFileSync(indexPath, 'utf8') : '') !== idx) {
    if (args.check) stale.push('index.json');
    else writeFileSync(indexPath, idx);
  }
  if (args.check) {
    if (stale.length) {
      console.error(`street-ext: stale: ${stale.join(', ')} (run node tools/street-ext/build.mjs)`);
      process.exit(1);
    }
    console.log(`street-ext: ${listed.size} current`);
  }
}
