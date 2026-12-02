// Build public/assets/content/map-route-ends.json (G1363, #890 follow-up): for every pair of linked streets
// drawn on one hub map whose drawn lines don't meet, where along each you leave and arrive, as Glitch's
// route segments carried them (MapHub.as drawSegmentPath 338-342 and 429-474: a segment's `from` and
// `to` percents, server data the remake doesn't have). They come from the street files instead:
// - `to`, where you leave street A for B: A's signpost with a visible arm to B (else its door to B),
//   as a share of A's width;
// - `from`, where you arrive on B: that arm's (or door's) arrival point, else B's own signpost back to A.
// A street the map draws about upright (within STREET_ROTATION_BUFFER of 90 degrees) whose level is
// taller than wide goes by height instead, top to bottom, as the You star does (map-graph.js youOnStreet).
// Percents are 0 (the drawn line's first point, the street's left or top) to 100.
//
// Usage: node tools/build-map-route-ends.mjs           write it
//        node tools/build-map-route-ends.mjs --check   exit 1 if the file is stale (tests/map-routes.test.js)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pointIntersection, ROUTE_LINE_BUFFER } from '../public/js/map-routes.js?v=ddb0a365';
import { STREET_ROTATION_BUFFER } from '../public/js/map-graph.js?v=bf926107';

const check = process.argv.includes('--check');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const index = JSON.parse(readFileSync(join(pub, 'assets/streets/index.json'), 'utf8'));
const keys = new Set(Object.keys(index.streets));
const resolve = (tsid) => {
  if (!tsid) return null;
  if (keys.has(tsid)) return tsid;
  const alt = tsid.startsWith('L') ? `G${tsid.slice(1)}` : tsid.startsWith('G') ? `L${tsid.slice(1)}` : null;
  return alt && keys.has(alt) ? alt : null;
};

const streetCache = new Map();
function street(key) {
  if (!streetCache.has(key)) streetCache.set(key, JSON.parse(readFileSync(join(pub, index.streets[key].file), 'utf8')));
  return streetCache.get(key);
}

/** The line reaching LINE_BUFFER past both ends (map-routes.js reachedEnds). */
function reached(s) {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const len = Math.hypot(dx, dy) || 1;
  const b = ROUTE_LINE_BUFFER;
  return [[s.x1 - (dx / len) * b, s.y1 - (dy / len) * b], [s.x2 + (dx / len) * b, s.y2 + (dy / len) * b]];
}

/** Goes by height on the map (youOnStreet): drawn about upright and taller than wide. */
function byHeight(seg, data) {
  const rot = (Math.atan2(seg.y2 - seg.y1, seg.x2 - seg.x1) * 180) / Math.PI;
  const b = data.bounds || {};
  const w = Number(b.r) - Number(b.l);
  const h = Number(b.b) - Number(b.t);
  return rot >= 90 - STREET_ROTATION_BUFFER && rot <= 90 + STREET_ROTATION_BUFFER && h > w;
}

/** A point's share of a street as a 0-100 percent. world: signpost x/y (world); else screen x/y (from the bounds' corner). */
function percent(data, seg, p, world) {
  const b = data.bounds || {};
  const tall = byHeight(seg, data);
  const lo = tall ? Number(b.t) : Number(b.l);
  const size = tall ? Number(b.b) - Number(b.t) : Number(b.r) - Number(b.l);
  const v = Number(tall ? p.y : p.x) - (world ? lo : 0);
  if (!(size > 0) || !Number.isFinite(v)) return null;
  return Math.round(Math.min(100, Math.max(0, (v / size) * 100)));
}

/** Where on street `fromKey` you leave for `toKey`: { at (world or screen point), world, arrive }. */
function wayOut(fromKey, toKey) {
  const data = street(fromKey);
  for (const sign of data.signposts || []) {
    if (!sign || sign.hidden) continue;
    for (const c of sign.connects || []) {
      if (!c || c.hidden || resolve(c.tsid) !== toKey) continue;
      return { at: { x: sign.x, y: sign.y }, world: true, arrive: c.arrive || null };
    }
  }
  for (const door of data.doors || []) {
    if (!door || door.hidden || door.destinations?.length) continue;
    if (resolve(door.connect?.street || door.connect?.tsid) !== toKey) continue;
    return { at: { x: door.x, y: door.y }, world: false, arrive: door.connect?.arrive || null };
  }
  return null;
}

const ends = {};
let pairs = 0;
let linked = 0;
const mapIndex = JSON.parse(readFileSync(join(pub, 'assets/maps/index.json'), 'utf8'));
for (const hub of Object.values(mapIndex.hubs || {})) {
  if (!hub?.file || !existsSync(join(pub, hub.file))) continue;
  const map = JSON.parse(readFileSync(join(pub, hub.file), 'utf8'));
  const drawn = new Map();
  for (const s of map.streets || []) {
    const k = resolve(s?.tsid);
    if (k && [s.x1, s.y1, s.x2, s.y2].every(Number.isFinite)) drawn.set(k, s);
  }
  for (const [a, segA] of drawn) {
    for (const [b, segB] of drawn) {
      if (a === b) continue;
      const out = wayOut(a, b);
      if (!out) continue;
      linked++;
      if (pointIntersection(...reached(segA), ...reached(segB))) continue;
      const to = percent(street(a), segA, out.at, out.world);
      let from = out.arrive ? percent(street(b), segB, out.arrive, false) : null;
      if (from === null) {
        const back = wayOut(b, a);
        if (back) from = percent(street(b), segB, back.at, back.world);
      }
      if (to === null || from === null) continue;
      ends[`${a}>${b}`] = [to, from];
      pairs++;
    }
  }
}

const sorted = Object.fromEntries(Object.entries(ends).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)));
const file = join(pub, 'assets/content/map-route-ends.json');
const text = `${JSON.stringify({
  source: 'tools/build-map-route-ends.mjs: "from>to": [to, from], where you leave the first street and arrive on the second, in percent along each drawn line (MapHub.as segment to/from), for linked streets whose hub map lines do not meet',
  ends: sorted,
})}\n`;
const summary = `${pairs} of ${linked} linked pairs drawn on one hub map don't meet`;
if (check) {
  const current = existsSync(file) ? readFileSync(file, 'utf8') : '';
  if (current !== text) {
    console.error(`stale: ${file} (rebuild with node tools/build-map-route-ends.mjs; would be ${summary})`);
    process.exit(1);
  }
  console.log(`map route ends current: ${summary}`);
} else {
  writeFileSync(file, text);
  console.log(`map route ends: ${summary} -> ${file}`);
}
