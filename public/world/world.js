/**
 * The roads of Ur (/world/, ours, Austin 2026-12-18): every region of the remake as a floating
 * island over Tiny Speck's painted world map, painted with its own world-map picture and its
 * streets drawn where its region map draws them, the roads between regions as arcs, the subway as a
 * dotted ring under the ground. Find a street, find a route, or send a little Glitchen on a walk.
 * The secret ways (teleporters, random doors, the Stoot crawlspace; data `secret`) are drawn only
 * with the Secret ways switch on (#1567; Austin 2026-12-19, Explainer dec-19-afternoon-check call 3).
 *
 * Drawn with the 2D canvas, no library: a level plane seen from any turn and tilt is an affine
 * picture of itself, so each island's painting is one drawImage under setTransform and every line
 * is its ends projected. Data: data.json (tools/world-map/build.mjs). Rules: world-core.js.
 */
import { FLAG, findRoute, findStreets, plural, randomWalk, seeded, worldGraph } from './world-core.js?v=3de93652';

const ROOT = '../';
const HUB_W = 760;
const HUB_H = 460;
/** How high the islands float over the chart, and how deep the subway runs (chart units). */
const LIFT = 18;
const SUBWAY_Z = -26;
/** Islands a little bigger than their spots on the chart, so their streets read. */
const ISLAND = 1.12;
/** The default look: a little turned, tilted to about 55 degrees. */
const VIEW = { yaw: -0.16, pitch: 0.96 };
const TOP_DOWN = Math.PI / 2;
/** On a tall screen the world turns a quarter so its long side runs up the screen, east at the top. */
const homeYaw = () => (H > W * 1.25 ? -Math.PI / 2 + 0.12 : VIEW.yaw);
/** Glitch's own route colour on the Map (MapHub.as hub_map_path_color 0xf0f258). */
const PATH_YELLOW = '#f0f258';
/** Where the Secret ways switch is kept ('1' on), like the site's theme under groddle-theme. */
const SECRET_KEY = 'groddle-world-secret';
/** How each kind of secret way reads in a street's list. */
const SECRET_SAYS = Object.freeze({ teleporter: 'by a teleporter', random: 'by a random door', crawlspace: 'through the crawlspace' });

const canvas = document.getElementById('wr-canvas');
const ctx = canvas.getContext('2d');
const tip = document.getElementById('wr-tip');
const panel = document.getElementById('wr-panel');
const out = document.getElementById('wr-out');
const hint = document.getElementById('wr-hint');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const cam = { yaw: VIEW.yaw, pitch: VIEW.pitch, k: 1, tx: 380, ty: 230, tz: LIFT };
let W = 0; let H = 0; let dpr = 1;
let view = { left: 0, top: 0, right: 0, bottom: 0, cx: 0, cy: 0 };
let fitK = 1;
let data = null; let graph = null;
let regions = []; let streets = []; let arcs = []; let loop = [];
/** The secret ways as arcs: [i, j, kind, both] once a pair (both: it goes either way). */
let secretArcs = [];
let secretOn = false;
let chart = null; let chartHi = null;
let colours = {};
let focus = -1; let picked = -1; let hover = { street: -1, region: -1 };
let route = null; // { path, ride, kind: 'route'|'walk' }
let walk = null; // { path, at, t0, speed, regions }
let tween = null;
let lastInput = 0;
let need = true;

// ---------- Theme ----------
const isDark = () => getComputedStyle(document.documentElement).colorScheme.includes('dark');
function readColours() {
  const css = getComputedStyle(document.documentElement);
  const v = (n) => css.getPropertyValue(n).trim();
  const dark = isDark();
  document.documentElement.toggleAttribute('data-wr-dark', dark);
  colours = {
    dark, fg: v('--fg'), muted: v('--muted'), surface: v('--surface'), border: v('--border'), accent: v('--accent'), sky: v('--sky'), plum: v('--plum'), moss: v('--moss'),
    casing: dark ? 'rgba(18,25,19,0.88)' : 'rgba(252,250,240,0.95)',
    wash: dark ? 'rgba(22,30,23,0.34)' : 'rgba(251,250,242,0.22)',
    earth: dark ? ['#5a4632', '#4a3928', '#3b2e21', '#2e241a'] : ['#a8865c', '#957552', '#806446', '#6c543b'],
    shadow: dark ? 'rgba(0,0,0,0.42)' : 'rgba(40,60,36,0.24)',
    arc: dark ? 'rgba(238,160,92,0.55)' : 'rgba(205,110,40,0.5)',
    secret: v('--secret'),
  };
  for (const r of regions) r.ink = streetInk(r.rgb, dark);
  need = true;
}
const themeButton = document.querySelector('.wr-theme');
themeButton.addEventListener('click', () => {
  const next = isDark() ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem('groddle-theme', next); } catch { /* private mode */ }
  readColours();
  labelTheme();
});
function labelTheme() {
  const dark = isDark();
  themeButton.setAttribute('aria-label', `Colour theme: ${dark ? 'dark' : 'light'}. Switch to ${dark ? 'light' : 'dark'}`);
  themeButton.title = dark ? 'Light' : 'Dark';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { readColours(); labelTheme(); });

// ---------- Colour helpers ----------
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function rgbHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b); const min = Math.min(r, g, b);
  let h = 0; let s = 0; const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  return [h * 360, s, l];
}
const hsl = (h, s, l, a = 1) => `hsla(${h.toFixed(0)},${(s * 100).toFixed(0)}%,${(l * 100).toFixed(0)}%,${a})`;
/** A region's street colour, deep on paper and light at night. */
function streetInk(rgb, dark) {
  const [h, s] = rgbHsl(rgb || [90, 120, 70]);
  const sat = Math.min(0.85, Math.max(0.5, s));
  return { core: hsl(h, sat, dark ? 0.7 : 0.33), soft: hsl(h, sat, dark ? 0.7 : 0.33, 0.55), tint: hsl(h, sat, dark ? 0.6 : 0.45, 0.9) };
}

// ---------- Geometry ----------
let C = 1; let S = 0; let SP = 1; let CP = 0;
function trig() { C = Math.cos(cam.yaw); S = Math.sin(cam.yaw); SP = Math.sin(cam.pitch); CP = Math.cos(cam.pitch); }
/** World (x, y, z) to screen [x, y, depth]: nearer the viewer is a larger depth. */
function project(x, y, z) {
  const dx = x - cam.tx; const dy = y - cam.ty; const dz = z - cam.tz;
  const rx = dx * C - dy * S; const ry = dx * S + dy * C;
  return [view.cx + rx * cam.k, view.cy + (ry * SP - dz * CP) * cam.k, ry * CP + dz * SP];
}
/** A screen point back onto the level plane at height z. */
function unproject(sx, sy, z) {
  const u = (sx - view.cx) / cam.k;
  const v = (sy - view.cy + cam.k * CP * (z - cam.tz)) / (cam.k * SP);
  return [cam.tx + C * u + S * v, cam.ty - S * u + C * v];
}
/** The canvas transform that draws the level plane at height z in world units. */
function plane(z) {
  const a = cam.k * C; const b = cam.k * SP * S; const c = -cam.k * S; const d = cam.k * SP * C;
  const e = view.cx - a * cam.tx - c * cam.ty;
  const f = view.cy - b * cam.tx - d * cam.ty - cam.k * CP * (z - cam.tz);
  ctx.setTransform(dpr * a, dpr * b, dpr * c, dpr * d, dpr * e, dpr * f);
}
const screen = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

const now = () => performance.now();
const moving = () => !reduced.matches;
/** An island's height this moment: a slow bob, each its own. */
const zOf = (r, t = now()) => r.z + (moving() ? Math.sin(t * 0.00055 + r.phase) * 0.9 : 0);
/** A point on a region's map (760 x 460) in the world. */
function onIsland(r, hx, hy) { return [r.x + (hx / HUB_W - 0.5) * r.w, r.y + (hy / HUB_H - 0.5) * r.h]; }
/** A street's middle in the world, where routes and arcs meet it. */
function mid(i, t = now()) {
  const s = streets[i];
  const r = regions[s.region];
  if (s.platform) return [s.px, s.py, SUBWAY_Z];
  const [x, y] = onIsland(r, (s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2);
  return [x, y, zOf(r, t)];
}

// ---------- Data ----------
async function load() {
  const res = await fetch('data.json');
  if (!res.ok) throw new Error(`data.json ${res.status}`);
  const json = await res.json();
  data = null;
  graph = worldGraph(json);
  regions = json.regions.map((r, i) => ({
    ...r, i, x: r.at[0], y: r.at[1], z: r.at[2] + (r.where === 'under' ? 0 : LIFT), w: r.w * ISLAND, h: r.w * ISLAND * HUB_H / HUB_W,
    phase: (i * 2.399) % (Math.PI * 2), img: null, rgb: r.color ? hexRgb(r.color) : null, ink: null, streets: [],
  }));
  streets = json.streets.map((row, i) => {
    const [slug, name, region, x1, y1, x2, y2, flags] = row;
    const s = { i, slug, name, region, flags, a: x1 === null ? null : [x1, y1], b: x1 === null ? null : [x2, y2] };
    regions[region].streets.push(i);
    return s;
  });
  placeLooseStreets(json);
  // The subway: platforms under their stairs' street; the ring in the order the train runs.
  for (const st of json.subway.stations) {
    if (st.street === null || st.surface === null) continue;
    const up = streets[st.surface];
    const r = regions[up.region];
    const [x, y] = onIsland(r, (up.a[0] + up.b[0]) / 2, (up.a[1] + up.b[1]) / 2);
    Object.assign(streets[st.street], { platform: true, px: x, py: y, station: st.name, up: st.surface });
  }
  loop = json.subway.stations.filter((st) => st.street !== null).map((st) => st.street);
  // Arcs: each pair of streets in two regions a road joins (either way), once.
  const seen = new Set();
  for (const [i, list] of json.roads.entries()) for (const j of list) {
    if (streets[i].region === streets[j].region) continue;
    const key = i < j ? `${i}-${j}` : `${j}-${i}`;
    if (seen.has(key)) continue;
    seen.add(key);
    arcs.push([Math.min(i, j), Math.max(i, j)]);
  }
  // The secret ways: one arc a pair, whichever way round.
  const pairs = new Map();
  for (const [i, j, kind] of json.secret || []) {
    const key = i < j ? `${i}-${j}` : `${j}-${i}`;
    const was = pairs.get(key);
    if (was) was[3] = true;
    else pairs.set(key, [i, j, kind, false]);
  }
  secretArcs = [...pairs.values()];
  // Pictures: the chart and each region's painting; a region with no colour of its own takes its painting's.
  chart = await picture(ROOT + json.world.chart);
  // The chart's sharp copy waits until the view is close enough to want it (drawChart).
  await Promise.all(regions.map(async (r) => {
    if (!r.thumb) return;
    r.img = await picture(ROOT + r.thumb);
    if (!r.rgb && r.img) r.rgb = averageColour(r.img);
  }));
  data = json;
  readColours();
  const c = data.counts;
  document.getElementById('wr-lead').textContent = `All ${c.streets.toLocaleString('en-US')} streets of Ur in ${c.regions} regions, floating over Tiny Speck's own map, and the ${c.roads.toLocaleString('en-US')} signposts and doors between them.`;
}
function picture(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
function averageColour(img) {
  try {
    const c = document.createElement('canvas');
    c.width = 16; c.height = 10;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, 16, 10);
    const px = g.getImageData(0, 0, 16, 10).data;
    let r = 0; let gr = 0; let b = 0;
    for (let i = 0; i < px.length; i += 4) { r += px[i]; gr += px[i + 1]; b += px[i + 2]; }
    const n = px.length / 4;
    return [r / n, gr / n, b / n];
  } catch { return null; }
}
/**
 * A street its region's map never drew (a room, a stair, a hidden floor) goes beside the streets it
 * leads to on its own island, a little apart so they do not stack; with none, along the island's foot.
 */
function placeLooseStreets(data) {
  const into = streets.map(() => []);
  for (const [i, list] of data.roads.entries()) for (const j of list) into[j].push(i);
  for (let pass = 0; pass < 4; pass++) {
    for (const s of streets) {
      if (s.a) continue;
      const near = [...data.roads[s.i], ...into[s.i]].map((j) => streets[j]).filter((o) => o.a && o.region === s.region);
      if (!near.length) continue;
      const mx = near.reduce((n, o) => n + (o.a[0] + o.b[0]) / 2, 0) / near.length;
      const my = near.reduce((n, o) => n + (o.a[1] + o.b[1]) / 2, 0) / near.length;
      const ang = s.i * 2.399;
      const p = [Math.min(740, Math.max(20, mx + Math.cos(ang) * 26)), Math.min(440, Math.max(20, my + Math.sin(ang) * 26))];
      Object.assign(s, { a: p, b: p, loose: true });
    }
  }
  const foot = new Map();
  for (const s of streets) {
    if (s.a) continue;
    const n = foot.get(s.region) || 0;
    foot.set(s.region, n + 1);
    const p = [60 + (n % 12) * 56, 420 - Math.floor(n / 12) * 30];
    Object.assign(s, { a: p, b: p, loose: true });
  }
}

// ---------- Layout ----------
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  measure();
  need = true;
}
/** The part of the screen the panel leaves free, and its middle. */
function measure() {
  const p = panel.getBoundingClientRect();
  const phone = W <= 760;
  view = phone
    ? { left: 0, top: 56, right: W, bottom: Math.max(H * 0.35, p.top) }
    : { left: p.right + 8, top: 0, right: W - 60, bottom: H };
  view.cx = (view.left + view.right) / 2;
  view.cy = (view.top + view.bottom) / 2;
}
/** The camera that frames these world points in the free part of the screen, at this turn and tilt. */
function frame(points, { yaw = cam.yaw, pitch = cam.pitch, pad = 0.9, maxK = 60 } = {}) {
  const c = Math.cos(yaw); const s = Math.sin(yaw); const sp = Math.sin(pitch); const cp = Math.cos(pitch);
  let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
  for (const [x, y, z] of points) {
    const rx = x * c - y * s; const ry = (x * s + y * c) * sp - z * cp;
    x0 = Math.min(x0, rx); x1 = Math.max(x1, rx); y0 = Math.min(y0, ry); y1 = Math.max(y1, ry);
  }
  const k = Math.min(maxK, pad * Math.min((view.right - view.left) / Math.max(1, x1 - x0), (view.bottom - view.top) / Math.max(1, y1 - y0)));
  // The middle in rotated screen units, back to the world at the islands' height.
  const mx = (x0 + x1) / 2; const my = (y0 + y1) / 2;
  const v = (my + LIFT * cp) / sp;
  return { yaw, pitch, k, tx: c * mx + s * v, ty: -s * mx + c * v, tz: LIFT };
}
function worldPoints() {
  const pts = [[0, 0, 0], [HUB_W, 0, 0], [0, HUB_H, 0], [HUB_W, HUB_H, 0]];
  for (const r of regions) pts.push([r.x - r.w / 2, r.y - r.h / 2, r.z], [r.x + r.w / 2, r.y + r.h / 2, r.z]);
  return pts;
}
function islandPoints(r) { return [[r.x - r.w / 2, r.y - r.h / 2, r.z], [r.x + r.w / 2, r.y + r.h / 2, r.z], [r.x - r.w / 2, r.y + r.h / 2, r.z - 8]]; }

// ---------- Camera moves ----------
const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
function flyTo(goal, ms = 900) {
  if (reduced.matches) ms = 0;
  const from = { ...cam };
  // Turn the short way round.
  let dyaw = (goal.yaw ?? cam.yaw) - cam.yaw;
  dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
  tween = { from, goal: { ...cam, ...goal, yaw: cam.yaw + dyaw }, t0: now(), ms };
  need = true;
}
function stepTween(t) {
  if (!tween) return;
  const u = tween.ms ? Math.min(1, (t - tween.t0) / tween.ms) : 1;
  const e = ease(u);
  const { from, goal } = tween;
  // Zoom in log space so a long zoom feels even.
  cam.k = Math.exp(Math.log(from.k) + (Math.log(goal.k) - Math.log(from.k)) * e);
  for (const key of ['yaw', 'pitch', 'tx', 'ty', 'tz']) cam[key] = from[key] + (goal[key] - from[key]) * e;
  if (u >= 1) tween = null;
}
function home(ms = 900) {
  const goal = frame(worldPoints(), { yaw: homeYaw(), pitch: cam.pitch > 1.4 ? TOP_DOWN : VIEW.pitch, pad: 0.94 });
  fitK = goal.k;
  flyTo(goal, ms);
}

// ---------- Close-up paintings ----------
/**
 * A region's full map painting (data `bg`: 760 x 460, and 1520 x 920), the same frame its street
 * lines are drawn in, loaded only once its card is big on screen: the small one when the thumbnail
 * would be stretched past twice its size, the large one when the card fills a good part of the
 * screen. Each file is fetched once and its bytes kept; the decoded pictures are what take memory,
 * so a picture not wanted for a few seconds is let go (decoded again from the kept bytes if wanted
 * again), and only so many are held at once, fewer on a phone.
 */
const art = new Map(); // url -> { state, blob, pic, seen, ready, tier }
const SMALL_PHONE = () => W <= 760 || (navigator.deviceMemory || 8) <= 4;
const ART_CAP = () => (SMALL_PHONE() ? { 1: 6, 2: 2 } : { 1: 12, 2: 4 });
const ART_IDLE_MS = 3000;
let lastSweep = 0;
async function decodeArt(blob) {
  if (typeof createImageBitmap === 'function') return createImageBitmap(blob);
  const img = new Image();
  img.src = URL.createObjectURL(blob);
  await img.decode();
  return img;
}
function releaseArt(a) {
  if (!a.pic) return;
  if (typeof a.pic.close === 'function') a.pic.close();
  else if (a.pic.src?.startsWith('blob:')) URL.revokeObjectURL(a.pic.src);
  a.pic = null;
  a.state = 'idle';
}
async function loadArt(url, a) {
  a.state = 'loading';
  try {
    if (!a.blob) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${url} ${res.status}`);
      a.blob = await res.blob();
    }
    const pic = await decodeArt(a.blob);
    if (a.state !== 'loading') { if (pic.close) pic.close(); return; }
    Object.assign(a, { pic, state: 'ready', ready: now() });
    need = true;
  } catch { a.state = 'failed'; }
}
/** Ask for a painting this frame: the entry when its picture is ready, else null (and its load starts). */
function wantArt(url, tier, t) {
  let a = art.get(url);
  if (!a) { a = { state: 'idle', blob: null, pic: null, seen: t, ready: 0, tier }; art.set(url, a); }
  a.seen = t;
  if (a.state === 'idle') loadArt(url, a);
  return a.state === 'ready' ? a : null;
}
/** Let go of pictures not wanted lately, then the least lately wanted past the cap. */
function sweepArt(t) {
  if (t - lastSweep < 1000) return;
  lastSweep = t;
  const cap = ART_CAP();
  for (const tier of [1, 2]) {
    const held = [...art.values()].filter((a) => a.tier === tier && a.pic);
    for (const a of held) if (t - a.seen > ART_IDLE_MS) releaseArt(a);
    // A safety net: planArt already asks for no more than the cap (a large card's small one, while
    // the large one comes, is the only extra).
    held.filter((a) => a.pic).sort((a, b) => b.seen - a.seen).slice(tier === 1 ? cap[1] + cap[2] : cap[2]).forEach(releaseArt);
  }
}
/**
 * Which cards get a painting this frame, region -> 1 (small) or 2 (large): the cards on screen whose
 * thumbnail would be stretched past twice its size, biggest on screen first, at most ART_CAP of
 * each, so what is asked for never outgrows what is kept. A large one only for a card that fills a
 * good part of the screen. New loads start only once the view is still (not mid-flight or mid-drag).
 */
let artPlan = new Map();
let artStill = true;
function planArt(t) {
  artPlan = new Map();
  artStill = !tween && !dragging && !pinch;
  const cap = ART_CAP();
  const cards = [];
  for (const r of regions) {
    if (!r.bg || r.w * cam.k * dpr < 300) continue;
    const z = zOf(r, t);
    const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([dx, dy]) => project(r.x + dx * r.w / 2, r.y + dy * r.h / 2, z));
    const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
    const seen = Math.max(0, Math.min(W, Math.max(...xs)) - Math.max(0, Math.min(...xs))) * Math.max(0, Math.min(H, Math.max(...ys)) - Math.max(0, Math.min(...ys)));
    if (seen > 0) cards.push([seen, r]);
  }
  cards.sort((a, b) => b[0] - a[0]);
  let large = 0; let small = 0;
  for (const [seen, r] of cards) {
    const css = r.w * cam.k;
    if (large < cap[2] && css * dpr > 800 && seen > W * H * 0.1) { artPlan.set(r.i, 2); large++; }
    else if (small < cap[1]) { artPlan.set(r.i, 1); small++; }
  }
}
/** Ask for a painting: the entry when ready; a new load only while the view is still. */
function artFor(url, tier, t) {
  const a = art.get(url);
  if (!a && !artStill) return null;
  if (a && a.state === 'idle' && !artStill) { a.seen = t; return null; }
  return wantArt(url, tier, t);
}
/** The paintings to draw over a card this frame, [{ pic, fade }] small then large, or null for the thumbnail alone. */
function closeArt(r, z, t) {
  const tier = artPlan.get(r.i);
  if (!tier) return null;
  const hi = tier === 2 ? artFor(ROOT + r.bg[1], 2, t) : null;
  // The small one stays wanted while the large one comes, so the card never drops back to the thumbnail.
  const lo = !hi || hi.ready > t - 400 ? artFor(ROOT + r.bg[0], 1, t) : null;
  const fade = (x) => (reduced.matches ? 1 : Math.min(1, (t - x.ready) / 350));
  const layers = [lo, hi].filter(Boolean).map((x) => ({ pic: x.pic, fade: fade(x) }));
  if (layers.some((l) => l.fade < 1)) need = true;
  return layers.length ? layers : null;
}

// ---------- Drawing ----------
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
let shown = { streets: [], islands: [] }; // each drawn street's screen ends, for pointing at
function draw(t) {
  trig();
  screen();
  ctx.clearRect(0, 0, W, H);
  const dim = (r) => (focus >= 0 && r.i !== focus && !(route && route.regions.has(r.i)) ? 0.42 : 1);
  drawChart();
  drawShafts(t);
  drawSubway(t);
  // Islands, far ones first.
  const order = regions.map((r) => [project(r.x, r.y, zOf(r, t))[2], r]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  shown = { streets: [], islands: [] };
  planArt(t);
  for (const r of order) drawIsland(r, t, dim(r));
  drawArcs(t);
  if (secretOn) drawSecret(t);
  if (route) drawRoute(route, t);
  drawLabels(t, order);
  if (walk) drawTraveller(t);
  sweepArt(t);
}
function drawChart() {
  plane(0);
  if (cam.k * dpr > 1.4 && chartHi === null) { chartHi = false; picture(ROOT + data.world.chartHi).then((img) => { chartHi = img; need = true; }); }
  const img = chartHi && cam.k * dpr > 1.4 ? chartHi : chart;
  ctx.save();
  ctx.shadowColor = colours.shadow;
  ctx.shadowBlur = 28 * dpr;
  ctx.shadowOffsetY = 0;
  roundRect(-6, -6, HUB_W + 12, HUB_H + 12, 14);
  ctx.fillStyle = colours.dark ? '#2a3a2c' : '#efe6cf';
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(0, 0, HUB_W, HUB_H, 10);
  ctx.clip();
  if (img) ctx.drawImage(img, 0, 0, HUB_W, HUB_H);
  // The ground the islands float over: softened so the islands read first.
  ctx.fillStyle = colours.dark ? 'rgba(14,20,15,0.42)' : 'rgba(250,246,232,0.30)';
  ctx.fillRect(0, 0, HUB_W, HUB_H);
  ctx.restore();
  screen();
}
/** The faint posts between a region and the ones stacked under or over it. */
function drawShafts(t) {
  ctx.save();
  ctx.setLineDash([2, 4]);
  ctx.lineWidth = 1;
  for (const r of regions) {
    if (!r.over) continue;
    const base = regions.find((b) => b.id === r.over);
    ctx.strokeStyle = r.where === 'under' ? hsl(275, 0.35, colours.dark ? 0.7 : 0.45, 0.45) : hsl(25, 0.4, colours.dark ? 0.7 : 0.4, 0.4);
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const a = project(r.x + dx * r.w / 2 * 0.9, r.y + dy * r.h / 2 * 0.9, zOf(r, t));
      const b = project(base.x + dx * base.w / 2 * 0.9, base.y + dy * base.h / 2 * 0.9, zOf(base, t));
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
  }
  ctx.restore();
}
function drawSubway(t) {
  if (loop.length < 2) return;
  const pts = loop.map((i) => project(streets[i].px, streets[i].py, SUBWAY_Z));
  ctx.save();
  ctx.lineCap = 'round';
  // The ring, smoothed through the stations.
  ctx.beginPath();
  for (let k = 0; k <= pts.length; k++) {
    const p = pts[k % pts.length];
    const q = pts[(k + 1) % pts.length];
    const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    if (k === 0) ctx.moveTo(m[0], m[1]);
    else ctx.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  ctx.strokeStyle = colours.sky;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = Math.max(2, Math.min(4, cam.k * 0.9));
  ctx.setLineDash([0.1, Math.max(5, cam.k * 1.6)]);
  ctx.lineDashOffset = moving() ? -t * 0.012 : 0;
  ctx.stroke();
  // The stairs up to each station's street.
  ctx.setLineDash([1.5, 3]);
  ctx.lineDashOffset = 0;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.6;
  for (const i of loop) {
    const s = streets[i];
    const a = project(s.px, s.py, SUBWAY_Z);
    const up = mid(s.up, t);
    const b = project(...up);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  const rad = Math.max(3, Math.min(6, cam.k * 1.1));
  for (const p of pts) {
    ctx.beginPath(); ctx.arc(p[0], p[1], rad, 0, Math.PI * 2);
    ctx.fillStyle = colours.surface; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = colours.sky; ctx.stroke();
  }
  ctx.restore();
}
function drawIsland(r, t, alpha) {
  const z = zOf(r, t);
  const { x, y, w, h } = r;
  const under = r.where === 'under';
  ctx.save();
  ctx.globalAlpha = alpha * (under ? 0.92 : 1);
  // Its shadow on the ground.
  if (!under && z > 2) {
    plane(0);
    const g = ctx.createRadialGradient(x, y, 0, x, y, w * 0.62);
    g.addColorStop(0, colours.shadow);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, y + 2, w * 0.62, h * 0.62, 0, 0, Math.PI * 2); ctx.fill();
  }
  // The rock under it: a few layers narrowing downward.
  const rock = under ? ['#5b4470', '#4b385d', '#3d2e4c', '#30243c'] : colours.earth;
  for (let k = 4; k >= 1; k--) {
    plane(z - k * h * 0.1);
    const inset = k * w * 0.05;
    roundRect(x - w / 2 + inset, y - h / 2 + inset * 0.7, w - inset * 2, h - inset * 1.4, Math.max(2, w * 0.09 - k));
    ctx.fillStyle = rock[k - 1];
    ctx.fill();
  }
  // The top: the region's painting.
  plane(z);
  const rad = w * 0.09;
  roundRect(x - w / 2, y - h / 2, w, h, rad);
  ctx.save();
  ctx.clip();
  if (r.img) ctx.drawImage(r.img, x - w / 2, y - h / 2, w, h);
  else { ctx.fillStyle = r.ink?.tint || colours.moss; ctx.fillRect(x - w / 2, y - h / 2, w, h); }
  // Up close, the region map's full painting over the little one, fading in as it arrives.
  for (const big of closeArt(r, z, t) || []) {
    ctx.globalAlpha = alpha * (under ? 0.92 : 1) * big.fade;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(big.pic, x - w / 2, y - h / 2, w, h);
    ctx.globalAlpha = alpha * (under ? 0.92 : 1);
  }
  ctx.fillStyle = under ? (colours.dark ? 'rgba(40,24,56,0.42)' : 'rgba(70,40,95,0.28)') : colours.wash;
  ctx.fillRect(x - w / 2, y - h / 2, w, h);
  // Close up the little painting would blur: it fades toward paper so the streets carry the map.
  const fade = Math.min(0.5, Math.max(0, (w * cam.k - 260) / 900));
  if (fade > 0) {
    ctx.globalAlpha = alpha * fade;
    ctx.fillStyle = colours.surface;
    ctx.fillRect(x - w / 2, y - h / 2, w, h);
    ctx.globalAlpha = alpha * (under ? 0.92 : 1);
  }
  ctx.restore();
  ctx.lineWidth = 1.4 / cam.k;
  ctx.strokeStyle = r.i === focus || r.i === hover.region ? colours.accent : (colours.dark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.75)');
  if (r.i === focus || r.i === hover.region) ctx.lineWidth = 3 / cam.k;
  roundRect(x - w / 2, y - h / 2, w, h, rad);
  ctx.stroke();
  screen();
  // Corners on screen, for pointing at the island.
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([dx, dy]) => project(x + dx * w / 2, y + dy * h / 2, z));
  shown.islands.push({ r: r.i, corners });
  // Its streets.
  const lw = Math.max(1.1, Math.min(4.5, cam.k * 0.32));
  const ends = [];
  for (const i of r.streets) {
    const s = streets[i];
    if (s.platform) continue;
    const [ax, ay] = onIsland(r, s.a[0], s.a[1]);
    const [bx, by] = onIsland(r, s.b[0], s.b[1]);
    const a = project(ax, ay, z); const b = project(bx, by, z);
    ends.push([i, a, b]);
    shown.streets.push([i, a[0], a[1], b[0], b[1]]);
  }
  ctx.lineCap = 'round';
  // Casing, then the street itself; a street a new world still has to build is dashed.
  ctx.strokeStyle = colours.casing;
  ctx.lineWidth = lw + 2.2;
  ctx.beginPath();
  for (const [, a, b] of ends) { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  ctx.stroke();
  const ink = r.ink || streetInk(null, colours.dark);
  for (const closed of [false, true]) {
    ctx.beginPath();
    for (const [i, a, b] of ends) if (Boolean(streets[i].flags & FLAG.closed) === closed) { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
    ctx.strokeStyle = closed ? ink.soft : ink.core;
    ctx.lineWidth = lw;
    ctx.setLineDash(closed ? [Math.max(2, lw * 1.6), Math.max(2, lw * 1.4)] : []);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // A little dot on each street, once they are big enough to carry one.
  const dot = Math.max(1, lw * 0.75);
  ctx.fillStyle = colours.casing;
  const dotted = lw < 1.6 ? [] : ends;
  ctx.beginPath();
  for (const [, a, b] of dotted) { const mx = (a[0] + b[0]) / 2; const my = (a[1] + b[1]) / 2; ctx.moveTo(mx + dot + 0.9, my); ctx.arc(mx, my, dot + 0.9, 0, Math.PI * 2); }
  ctx.fill();
  ctx.fillStyle = ink.core;
  ctx.beginPath();
  for (const [, a, b] of dotted) { const mx = (a[0] + b[0]) / 2; const my = (a[1] + b[1]) / 2; ctx.moveTo(mx + dot, my); ctx.arc(mx, my, dot, 0, Math.PI * 2); }
  ctx.fill();
  // The street pointed at, or picked.
  for (const [i, a, b] of ends) {
    if (i !== hover.street && i !== picked) continue;
    ctx.strokeStyle = colours.accent;
    ctx.lineWidth = lw + 3;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }
  ctx.restore();
}
/** The arc of a road from one region into another: a curve lifted over the gap. */
function arcPoints(i, j, t) {
  const a = mid(i, t); const b = mid(j, t);
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.max(a[2], b[2]) + Math.min(90, 6 + d * 0.32)];
  return [project(...a), project(...c), project(...b)];
}
function drawArcs(t) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const [i, j] of arcs) {
    const ri = streets[i].region; const rj = streets[j].region;
    const lit = focus >= 0 && (ri === focus || rj === focus);
    const quiet = (focus >= 0 && !lit) || route;
    const [a, c, b] = arcPoints(i, j, t);
    ctx.globalAlpha = quiet ? 0.16 : lit ? 0.95 : 0.7;
    ctx.strokeStyle = lit ? colours.accent : colours.arc;
    ctx.lineWidth = lit ? 2.2 : 1.3;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(c[0], c[1], b[0], b[1]); ctx.stroke();
  }
  ctx.restore();
}
/**
 * The secret ways (only with the switch on): dashed arcs in their own colour, lifted a little higher
 * than the roads, with a ring where each way comes out (both ends when it goes either way).
 */
function drawSecret(t) {
  ctx.save();
  ctx.lineCap = 'round';
  const ring = (p) => { ctx.beginPath(); ctx.arc(p[0], p[1], 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); };
  for (const [i, j, kind, both] of secretArcs) {
    const ri = streets[i].region; const rj = streets[j].region;
    const lit = focus >= 0 && (ri === focus || rj === focus);
    const quiet = (focus >= 0 && !lit) || route;
    const a = mid(i, t); const b = mid(j, t);
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.max(a[2], b[2]) + Math.min(110, 12 + d * 0.4)];
    const [pa, pc, pb] = [project(...a), project(...c), project(...b)];
    // The random doors are many (five basements to seven puzzles and back): finer, so they read as a sheaf.
    const fine = kind === 'random';
    ctx.globalAlpha = quiet ? 0.18 : lit ? 1 : fine ? 0.55 : 0.9;
    ctx.setLineDash([]);
    if (!fine) {
      ctx.strokeStyle = colours.casing;
      ctx.lineWidth = (lit ? 2.6 : 1.8) + 2;
      ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.quadraticCurveTo(pc[0], pc[1], pb[0], pb[1]); ctx.stroke();
    }
    ctx.strokeStyle = colours.secret;
    ctx.lineWidth = fine ? (lit ? 1.8 : 1.2) : lit ? 2.6 : 1.8;
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.quadraticCurveTo(pc[0], pc[1], pb[0], pb[1]); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = colours.secret;
    ctx.strokeStyle = colours.casing;
    ctx.lineWidth = 1.5;
    ring(pb);
    if (both) ring(pa);
  }
  ctx.restore();
}
function setSecret(on, { keep = true } = {}) {
  secretOn = Boolean(on);
  secretBox.checked = secretOn;
  if (keep) { try { localStorage.setItem(SECRET_KEY, secretOn ? '1' : '0'); } catch { /* private mode */ } }
  if (picked >= 0 && !route) chooseStreet(picked, { fly: false });
  need = true;
}
const secretBox = document.getElementById('wr-secret');
secretBox.addEventListener('change', () => setSecret(secretBox.checked));
/** The way a route takes from one street to the next, as screen curves. */
function hopPath(i, j, ride, t) {
  if (ride) {
    // Down to the platform, round the ring the short way, up again.
    const a = mid(i, t); const b = mid(j, t);
    return [['line', project(...a), project(a[0], a[1], SUBWAY_Z)], ['line', project(a[0], a[1], SUBWAY_Z), project(b[0], b[1], SUBWAY_Z)], ['line', project(b[0], b[1], SUBWAY_Z), project(...b)]];
  }
  if (streets[i].region !== streets[j].region) {
    const [a, c, b] = arcPoints(i, j, t);
    return [['curve', a, c, b]];
  }
  return [['line', project(...mid(i, t)), project(...mid(j, t))]];
}
function tracePath(rt, t, upto = rt.path.length - 1) {
  ctx.beginPath();
  const first = project(...mid(rt.path[0], t));
  ctx.moveTo(first[0], first[1]);
  for (let k = 1; k <= upto; k++) {
    for (const seg of hopPath(rt.path[k - 1], rt.path[k], rt.ride[k], t)) {
      if (seg[0] === 'line') ctx.lineTo(seg[2][0], seg[2][1]);
      else ctx.quadraticCurveTo(seg[2][0], seg[2][1], seg[3][0], seg[3][1]);
    }
  }
}
function drawRoute(rt, t) {
  const upto = rt.kind === 'walk' && walk ? Math.min(rt.path.length - 1, Math.floor(walk.at)) : rt.path.length - 1;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  tracePath(rt, t, upto);
  ctx.strokeStyle = colours.dark ? 'rgba(240,242,88,0.25)' : 'rgba(48,70,44,0.55)';
  ctx.lineWidth = colours.dark ? 12 : 8;
  ctx.stroke();
  ctx.strokeStyle = PATH_YELLOW;
  ctx.lineWidth = 4.2;
  ctx.stroke();
  // Little bright dashes flowing along it.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([2, 12]);
  ctx.lineDashOffset = moving() ? -t * 0.03 : 0;
  ctx.stroke();
  ctx.setLineDash([]);
  // Stops along it, and its two ends.
  for (let k = 0; k <= upto; k++) {
    const p = project(...mid(rt.path[k], t));
    const end = k === 0 || k === rt.path.length - 1;
    ctx.beginPath(); ctx.arc(p[0], p[1], end ? 7 : 3, 0, Math.PI * 2);
    ctx.fillStyle = k === 0 ? colours.moss : end ? colours.accent : PATH_YELLOW;
    ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = colours.dark ? '#121a13' : '#fffdf3'; ctx.stroke();
  }
  ctx.restore();
}
/** Where the walker is: between two streets of its walk. */
function walkerAt(t) {
  const k = Math.min(walk.path.length - 1, Math.floor(walk.at));
  const u = walk.at - k;
  if (k >= walk.path.length - 1) return project(...mid(walk.path[k], t));
  const segs = hopPath(walk.path[k], walk.path[k + 1], false, t);
  const seg = segs[0];
  if (seg[0] === 'line') return [seg[1][0] + (seg[2][0] - seg[1][0]) * u, seg[1][1] + (seg[2][1] - seg[1][1]) * u];
  const [a, c, b] = seg.slice(1);
  const v = 1 - u;
  return [v * v * a[0] + 2 * v * u * c[0] + u * u * b[0], v * v * a[1] + 2 * v * u * c[1] + u * u * b[1]];
}
function drawTraveller(t) {
  const [x, y] = walkerAt(t);
  const hop = moving() ? Math.abs(Math.sin(t * 0.012)) * 3 : 0;
  ctx.save();
  ctx.beginPath(); ctx.ellipse(x, y + 1, 10, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
  // A round little body with two eyes and a sprout on top.
  const by = y - 14 - hop;
  ctx.lineWidth = 2.5; ctx.strokeStyle = '#3d6b2f';
  ctx.beginPath(); ctx.moveTo(x, by - 11); ctx.quadraticCurveTo(x + 1, by - 16, x + 5, by - 17); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, by, 12, 0, Math.PI * 2);
  ctx.fillStyle = colours.accent; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = colours.dark ? '#121a13' : '#30462c'; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x - 4, by - 2, 3.2, 0, Math.PI * 2); ctx.arc(x + 4, by - 2, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1f2a1d';
  ctx.beginPath(); ctx.arc(x - 3.4, by - 1.6, 1.6, 0, Math.PI * 2); ctx.arc(x + 4.6, by - 1.6, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function pill(text, x, y, { size = 12.5, weight = 800, bold = false, placed, fg = colours.fg, bg = colours.surface, line = colours.border } = {}) {
  ctx.font = `${weight} ${size}px Nunito, ui-rounded, system-ui, sans-serif`;
  const w = ctx.measureText(text).width + 14;
  const h = size + 9;
  const box = [x - w / 2, y - h, w, h];
  if (placed && placed.some((b) => box[0] < b[0] + b[2] && b[0] < box[0] + box[2] && box[1] < b[1] + b[3] && b[1] < box[1] + box[3])) return false;
  placed?.push(box);
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(box[0], box[1], w, h, h / 2) : ctx.rect(box[0], box[1], w, h);
  ctx.fillStyle = bg; ctx.globalAlpha = 0.93; ctx.fill(); ctx.globalAlpha = 1;
  ctx.lineWidth = bold ? 2 : 1; ctx.strokeStyle = bold ? colours.accent : line; ctx.stroke();
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - h / 2 + 0.5);
  return true;
}
function drawLabels(t, order) {
  const placed = [];
  ctx.save();
  // The focused region's and the route's ends first, then the bigger regions.
  const first = new Set([focus, hover.region].filter((i) => i >= 0));
  const odd = (r) => (r.where === 'sky' || r.where === 'under' || r.where === 'above' ? 1 : 0);
  const list = [...order].sort((a, b) => (first.has(b.i) - first.has(a.i)) || odd(b) - odd(a) || b.streets.length - a.streets.length);
  for (const r of list) {
    const z = zOf(r, t);
    const p = project(r.x, r.y - r.h / 2, z);
    if (p[0] < -100 || p[0] > W + 100 || p[1] < -50 || p[1] > H + 50) continue;
    const small = W <= 760 ? 1.5 : 0;
    pill(r.name, p[0], p[1] - 4, { placed, bold: first.has(r.i), size: (first.has(r.i) ? 14 : 12.5) - small });
  }
  // Up close, the streets' names.
  const zoomed = cam.k > fitK * 3.2;
  if (zoomed) {
    const near = shown.streets.filter(([i]) => focus < 0 || streets[i].region === focus || (route && route.path.includes(i)));
    for (const [i, ax, ay, bx, by] of near) {
      const x = (ax + bx) / 2; const y = (ay + by) / 2;
      if (x < view.left || x > view.right || y < view.top || y > view.bottom) continue;
      pill(streets[i].name, x, y - 5, { placed, size: 11, weight: 700, bg: colours.surface, fg: colours.fg });
    }
  }
  // The subway's stations, when close enough to read.
  if (cam.k > fitK * 1.8) {
    for (const i of loop) {
      const s = streets[i];
      const p = project(s.px, s.py, SUBWAY_Z);
      pill(s.station, p[0], p[1] + 22, { placed, size: 10.5, weight: 700, fg: colours.sky });
    }
  }
  ctx.restore();
}

// ---------- The loop ----------
let lastDraw = 0;
function frameLoop(t) {
  requestAnimationFrame(frameLoop);
  if (document.hidden || !data) return;
  stepTween(t);
  if (walk) stepWalk(t);
  // A move wants every frame; the bob, the drift and the flowing dashes a calm 30 a second.
  const busy = tween || walk || dragging || pinch;
  if (!need && !busy && (!moving() || t - lastDraw < 33)) return;
  if (moving() && !busy && !route && focus < 0 && t - lastInput > 9000) cam.yaw += 0.000025 * Math.min(100, t - lastDraw);
  need = false;
  lastDraw = t;
  draw(t);
}

// ---------- Pointing ----------
const pointers = new Map();
let dragging = false; let dragMode = 'pan'; let downAt = null; let pinch = null;
function inQuad(x, y, q) {
  let inside = false;
  for (let a = 0, b = q.length - 1; a < q.length; b = a++) {
    if ((q[a][1] > y) !== (q[b][1] > y) && x < ((q[b][0] - q[a][0]) * (y - q[a][1])) / (q[b][1] - q[a][1]) + q[a][0]) inside = !inside;
  }
  return inside;
}
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax; const dy = by - ay;
  const len = dx * dx + dy * dy;
  const u = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
  return Math.hypot(px - (ax + u * dx), py - (ay + u * dy));
}
function pick(x, y, touch = false) {
  const reach = touch ? 16 : 9;
  let region = -1;
  for (let k = shown.islands.length - 1; k >= 0; k--) if (inQuad(x, y, shown.islands[k].corners)) { region = shown.islands[k].r; break; }
  let best = -1; let bestD = reach;
  for (const [i, ax, ay, bx, by] of shown.streets) {
    if (region >= 0 && streets[i].region !== region) continue;
    const d = segDist(x, y, ax, ay, bx, by);
    if (d < bestD) { bestD = d; best = i; }
  }
  return { street: best, region: best >= 0 ? streets[best].region : region };
}
function showTip(x, y, h) {
  if (h.street < 0 && h.region < 0) { tip.hidden = true; return; }
  tip.replaceChildren();
  const b = document.createElement('b');
  const sub = document.createElement('span');
  if (h.street >= 0) {
    const s = streets[h.street];
    b.textContent = s.name;
    sub.textContent = regions[s.region].name;
    tip.append(b, sub);
    const notes = [];
    if (s.flags & FLAG.closed) notes.push('A new world builds this one with a street project.');
    if (s.flags & FLAG.starter) notes.push('Every new Glitchen starts here.');
    const st = data.subway.stations.find((x) => x.surface === s.i);
    if (st) notes.push(`Stairs down to the ${st.name} subway station.`);
    for (const n of notes) { const p = document.createElement('span'); p.className = 'wr-tip-note'; p.textContent = n; tip.append(p); }
  } else {
    const r = regions[h.region];
    b.textContent = r.name;
    sub.textContent = `${plural(r.streets.length, 'street')} · pick to visit`;
    tip.append(b, sub);
  }
  tip.hidden = false;
  const tw = tip.offsetWidth; const th = tip.offsetHeight;
  tip.style.left = `${Math.min(W - tw - 8, x + 14)}px`;
  tip.style.top = `${Math.max(8, y - th - 12)}px`;
}
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  lastInput = now();
  tween = null;
  if (pointers.size === 1) {
    downAt = [e.clientX, e.clientY, now(), e.pointerType];
    dragMode = e.button === 2 || e.shiftKey || e.ctrlKey ? 'turn' : 'pan';
  } else if (pointers.size === 2) {
    pinch = twoFingers();
    downAt = null;
  }
  hint.classList.add('is-gone');
});
function twoFingers() {
  const [a, b] = [...pointers.values()];
  return { d: Math.hypot(b[0] - a[0], b[1] - a[1]), ang: Math.atan2(b[1] - a[1], b[0] - a[0]), mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2 };
}
canvas.addEventListener('pointermove', (e) => {
  if (!data) return;
  if (!pointers.has(e.pointerId)) {
    if (e.pointerType === 'mouse') {
      trig();
      const h = pick(e.clientX, e.clientY);
      if (h.street !== hover.street || h.region !== hover.region) { hover = h; need = true; }
      canvas.classList.toggle('is-pointing', h.street >= 0 || h.region >= 0);
      showTip(e.clientX, e.clientY, h);
    }
    return;
  }
  const prev = pointers.get(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  lastInput = now();
  trig();
  if (pointers.size === 2 && pinch) {
    const p = twoFingers();
    // Pan with the middle, zoom with the spread, turn with the twist.
    const [ax, ay] = unproject(pinch.mx, pinch.my, cam.tz);
    const [bx, by] = unproject(p.mx, p.my, cam.tz);
    cam.tx += ax - bx; cam.ty += ay - by;
    zoomAt(p.mx, p.my, p.d / Math.max(1, pinch.d));
    cam.yaw += p.ang - pinch.ang;
    pinch = p;
    dragging = true;
    need = true;
    return;
  }
  if (downAt && !dragging && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 6) return;
  dragging = true;
  canvas.classList.add('is-dragging');
  tip.hidden = true;
  if (dragMode === 'turn') {
    cam.yaw += (e.clientX - prev[0]) * 0.008;
    cam.pitch = Math.max(0.42, Math.min(TOP_DOWN, cam.pitch - (e.clientY - prev[1]) * 0.006));
    syncTilt();
  } else {
    const [ax, ay] = unproject(prev[0], prev[1], cam.tz);
    const [bx, by] = unproject(e.clientX, e.clientY, cam.tz);
    cam.tx += ax - bx; cam.ty += ay - by;
  }
  need = true;
});
function endPointer(e) {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (pointers.size) return;
  const tap = !dragging && downAt && now() - downAt[2] < 600;
  dragging = false;
  canvas.classList.remove('is-dragging');
  if (tap) {
    trig();
    const h = pick(e.clientX, e.clientY, downAt[3] !== 'mouse');
    if (h.street >= 0) {
      // On a touch screen the first tap names the street; a second opens it.
      if (downAt[3] !== 'mouse' && picked !== h.street) { showTip(e.clientX, e.clientY, h); hover = h; }
      chooseStreet(h.street, { fly: focus !== streets[h.street].region });
    } else if (h.region >= 0) focusRegion(h.region);
    else { tip.hidden = true; }
  }
  downAt = null;
  need = true;
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !pointers.size) { hover = { street: -1, region: -1 }; tip.hidden = true; need = true; } });
function zoomAt(x, y, factor) {
  const z = cam.tz;
  const [ax, ay] = unproject(x, y, z);
  cam.k = Math.max(fitK * 0.55, Math.min(fitK * 40, cam.k * factor));
  trig();
  const [bx, by] = unproject(x, y, z);
  cam.tx += ax - bx; cam.ty += ay - by;
}
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  tween = null;
  lastInput = now();
  trig();
  zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0018)));
  hint.classList.add('is-gone');
  need = true;
}, { passive: false });
canvas.addEventListener('keydown', (e) => {
  const step = 60 / cam.k;
  const keys = {
    ArrowLeft: () => pan(-step, 0), ArrowRight: () => pan(step, 0), ArrowUp: () => pan(0, -step), ArrowDown: () => pan(0, step),
    '+': () => zoomBy(1.25), '=': () => zoomBy(1.25), '-': () => zoomBy(0.8), '[': () => turn(-0.3), ']': () => turn(0.3), Escape: () => clearAll(),
  };
  if (!keys[e.key]) return;
  e.preventDefault();
  lastInput = now();
  keys[e.key]();
});
function pan(dx, dy) {
  // A pan in the screen's directions, turned into the world's.
  flyTo({ tx: cam.tx + C * dx + S * dy, ty: cam.ty - S * dx + C * dy }, 200);
}
function zoomBy(f) { flyTo({ k: Math.max(fitK * 0.55, Math.min(fitK * 40, cam.k * f)) }, 250); }
function turn(a) { flyTo({ yaw: cam.yaw + a }, 500); }
function syncTilt() { document.querySelector('[data-act="tilt"]').setAttribute('aria-pressed', String(cam.pitch > 1.45)); }
document.querySelector('.wr-tools').addEventListener('click', (e) => {
  const act = e.target.closest('button')?.dataset.act;
  if (!act) return;
  lastInput = now();
  if (act === 'zoom-in') zoomBy(1.4);
  if (act === 'zoom-out') zoomBy(1 / 1.4);
  if (act === 'turn-left') turn(-Math.PI / 4);
  if (act === 'turn-right') turn(Math.PI / 4);
  if (act === 'home') { clearAll(); home(); }
  if (act === 'tilt') {
    const flat = cam.pitch < 1.45;
    flyTo({ pitch: flat ? TOP_DOWN : VIEW.pitch }, 700);
    e.target.closest('button').setAttribute('aria-pressed', String(flat));
  }
});

// ---------- Panel ----------
const pageOf = (s) => (s.flags & FLAG.page ? `${ROOT}encyclopedia/streets/${s.slug}/` : '');
function streetLink(i) {
  const s = streets[i];
  const href = pageOf(s);
  const el = document.createElement(href ? 'a' : 'span');
  if (href) el.href = href;
  el.textContent = s.name;
  return el;
}
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function showOut(title, ...children) {
  out.replaceChildren();
  const h = el('h2', null, title);
  const x = el('button', 'wr-x', '×');
  x.type = 'button';
  x.setAttribute('aria-label', 'Close');
  x.addEventListener('click', () => clearAll());
  h.append(x);
  out.append(h, ...children);
  out.hidden = false;
  panel.classList.add('has-out');
  openPanel();
  document.getElementById('wr-body').scrollTop = 0;
}
function clearAll() {
  stopWalk();
  route = null; focus = -1; picked = -1;
  out.hidden = true;
  panel.classList.remove('has-out');
  measure();
  setHash('');
  need = true;
}
function focusRegion(ri, { fly = true } = {}) {
  stopWalk();
  route = null;
  focus = ri; picked = -1;
  const r = regions[ri];
  const top = el('div', 'wr-region-top');
  if (r.thumb) { const img = el('img'); img.src = ROOT + r.thumb; img.alt = ''; img.width = 75; img.height = 46; top.append(img); }
  const closed = r.streets.filter((i) => streets[i].flags & FLAG.closed).length;
  const where = { under: `Deep under ${regions.find((b) => b.id === r.over)?.name}.`, above: `High over ${regions.find((b) => b.id === r.over)?.name}.`, sky: 'Floating over everything: doors from all over Ur lead in.', far: 'No road leads here: quests and parties take you.' }[r.where] || '';
  top.append(el('p', null, `${plural(r.streets.length, 'street')}${closed ? `, ${closed} of them built by players on a new world` : ''}. ${where}`.trim()));
  const ways = new Map();
  for (const i of r.streets) for (const j of data.roads[i]) if (streets[j].region !== ri) ways.set(streets[j].region, (ways.get(streets[j].region) || 0) + 1);
  const into = new Map();
  for (const [i, list] of data.roads.entries()) if (streets[i].region !== ri) for (const j of list) if (streets[j].region === ri) into.set(streets[i].region, (into.get(streets[i].region) || 0) + 1);
  const next = [...new Set([...ways.keys(), ...into.keys()])].sort((a, b) => regions[a].name.localeCompare(regions[b].name));
  const kids = [top];
  if (next.length) {
    kids.push(el('p', 'wr-small', `Roads lead to and from ${plural(next.length, 'region')}:`));
    const chips = el('ul', 'wr-chips');
    for (const n of next) {
      const b = el('button', null, regions[n].name);
      b.type = 'button';
      b.addEventListener('click', () => focusRegion(n));
      const li = el('li'); li.append(b); chips.append(li);
    }
    kids.push(chips);
  }
  const list = el('ul', 'wr-streets');
  for (const i of [...r.streets].filter((i) => !streets[i].platform).sort((a, b) => streets[a].name.localeCompare(streets[b].name))) {
    const li = el('li', streets[i].flags & FLAG.closed ? 'is-closed' : '');
    li.append(streetLink(i));
    li.addEventListener('mouseenter', () => { hover = { street: i, region: ri }; need = true; });
    li.addEventListener('mouseleave', () => { hover = { street: -1, region: -1 }; need = true; });
    list.append(li);
  }
  kids.push(list);
  showOut(r.name, ...kids);
  if (fly) flyTo(frame(islandPoints(r), { pad: 0.82 }));
  setHash(r.id);
  need = true;
}
function chooseStreet(i, { fly = true } = {}) {
  const s = streets[i];
  const ri = s.region;
  if (walk) stopWalk();
  route = null;
  focus = ri; picked = i;
  const kids = [];
  const p = el('p', 'wr-small');
  p.textContent = `A street in ${regions[ri].name}.`;
  if (s.flags & FLAG.closed) p.textContent += ' A new world builds it with a street project.';
  if (s.flags & FLAG.starter) p.textContent += ' Every new Glitchen starts here.';
  const st = data.subway.stations.find((x) => x.surface === i);
  if (st) p.textContent += ` Stairs here go down to the ${st.name} subway station.`;
  kids.push(p);
  const nexts = [...new Set(data.roads[i])].filter((j) => !streets[j].platform);
  if (nexts.length) {
    kids.push(el('p', 'wr-small', 'Its signposts and doors lead to:'));
    const list = el('ul', 'wr-streets');
    for (const j of nexts.sort((a, b) => streets[a].name.localeCompare(streets[b].name))) {
      const li = el('li');
      const b = el('a', null, streets[j].name);
      b.href = `#${streets[j].slug}`;
      b.addEventListener('click', (e) => { e.preventDefault(); chooseStreet(j); });
      li.append(b);
      if (streets[j].region !== ri) li.append(el('span', 'wr-in', ` in ${regions[streets[j].region].name}`));
      list.append(li);
    }
    kids.push(list);
  }
  const hidden = secretOn ? (data.secret || []).filter((w) => w[0] === i) : [];
  if (hidden.length) {
    kids.push(el('p', 'wr-small', 'Its secret ways lead to:'));
    const list = el('ul', 'wr-streets wr-secret-list');
    for (const [, j, kind, key] of hidden.sort((a, b) => streets[a[1]].name.localeCompare(streets[b[1]].name))) {
      const li = el('li');
      const b = el('a', null, streets[j].name);
      b.href = `#${streets[j].slug}`;
      b.addEventListener('click', (e) => { e.preventDefault(); chooseStreet(j); });
      li.append(b, el('span', 'wr-in', ` ${SECRET_SAYS[kind] || ''}${key ? ` (key ${key})` : ''}`));
      list.append(li);
    }
    kids.push(list);
  }
  const btns = el('div', 'wr-btns');
  const href = pageOf(s);
  if (href) { const a = el('a', 'wr-go', 'Open its page'); a.href = href; a.style.textDecoration = 'none'; btns.append(a); }
  const from = el('button', 'wr-quiet', 'Route from here'); from.type = 'button';
  from.addEventListener('click', () => { combos.from.set(i); combos.to.input.focus(); });
  const to = el('button', 'wr-quiet', 'Route to here'); to.type = 'button';
  to.addEventListener('click', () => { combos.to.set(i); if (combos.from.value >= 0) runRoute(); else combos.from.input.focus(); });
  btns.append(from, to);
  kids.push(btns);
  showOut(s.name, ...kids);
  if (fly) {
    const f = frame(islandPoints(regions[ri]), { pad: 0.82 });
    flyTo({ ...f, ...centreOn(mid(i), f) });
  }
  setHash(s.slug);
  need = true;
}
/** The camera target that puts world point m in the middle at camera f. */
function centreOn(m, f) {
  const cp = Math.cos(f.pitch); const sp = Math.sin(f.pitch);
  // Move along the screen's up so m at its height sits in the middle.
  const lift = (m[2] - f.tz) * cp / sp;
  return { tx: m[0] - Math.sin(f.yaw) * lift, ty: m[1] - Math.cos(f.yaw) * lift };
}

// ---------- Route ----------
function runRoute() {
  const a = combos.from.value; const b = combos.to.value;
  if (a < 0 || b < 0) {
    showOut('Find a route', el('p', 'wr-small', a < 0 ? 'Pick a street to start from.' : 'Pick a street to go to.'));
    return;
  }
  stopWalk();
  const subway = document.getElementById('wr-subway').checked;
  const found = findRoute(graph, a, b, { subway });
  if (!found) {
    route = null;
    showOut('No way there', el('p', 'wr-small', `No signpost or door leads from ${streets[a].name} to ${streets[b].name}.`));
    return;
  }
  showRoute(found, 'route');
  setHash(`${streets[a].slug}/${streets[b].slug}`);
}
function showRoute(found, kind) {
  route = { ...found, kind, regions: new Set(found.path.map((i) => streets[i].region)) };
  focus = -1; picked = -1;
  if (kind !== 'route') return;
  const sum = el('p', 'wr-sum');
  const bits = [];
  bits.push(`${plural(found.walked, 'street')} on foot`);
  if (found.stops) bits.push(`${plural(found.stops, 'stop')} on the subway`);
  const b = el('b', null, bits[0]);
  sum.append(b, document.createTextNode(`${bits[1] ? ` and ${bits[1]}` : ''}, through ${plural(route.regions.size, 'region')}.`));
  const kids = [sum];
  if (found.keys) kids.push(el('p', 'wr-small', `It goes through ${found.keys === 1 ? 'a door' : `${found.keys} doors`} that only opens with a key.`));
  const building = found.path.filter((i) => streets[i].flags & FLAG.closed).length;
  if (building) kids.push(el('p', 'wr-small', `${plural(building, 'street')} on the way ${building === 1 ? 'is' : 'are'} built by players on a new world.`));
  kids.push(stepsList(found.path, found.ride));
  showOut(`${streets[found.path[0]].name} to ${streets[found.path[found.path.length - 1]].name}`, ...kids);
  const pts = found.path.map((i) => mid(i));
  flyTo(frame(pts.concat(pts.map(([x, y, z]) => [x, y, z + 20])), { pad: 0.8, maxK: fitK * 14 }));
  need = true;
}
function stepsList(path, ride = []) {
  const ol = el('ol', 'wr-steps');
  let region = -1;
  for (const [k, i] of path.entries()) {
    if (streets[i].platform && ride[k + 1]) continue; // the platform you board at
    const li = el('li', ride[k] ? 'is-ride' : '');
    li.append(streetLink(i));
    if (ride[k]) li.append(el('span', 'wr-tag', ` by subway, ${plural(graph.stops(path[k - 1], i), 'stop')}`));
    if (streets[i].region !== region) li.append(el('span', 'wr-in', ` in ${regions[streets[i].region].name}`));
    region = streets[i].region;
    ol.append(li);
  }
  return ol;
}

// ---------- Random walk ----------
const walkBtn = document.getElementById('wr-walk');
const stopBtn = document.getElementById('wr-stop');
function startWalk() {
  stopWalk();
  // From a street with a few ways on, not a platform.
  const starts = streets.filter((s) => !s.platform && data.roads[s.i].length >= 2 && regions[s.region].where === 'chart');
  const rnd = seeded((Math.random() * 2 ** 32) >>> 0);
  const start = starts[Math.floor(rnd() * starts.length)].i;
  const path = randomWalk(graph, start, 26, { rnd, regionOf: (i) => streets[i].region });
  route = { path, ride: path.map(() => false), kind: 'walk', regions: new Set(path.map((i) => streets[i].region)) };
  focus = -1; picked = -1;
  walk = { path, at: 0, last: now(), shownUpTo: -1, list: stepsList(path) };
  for (const li of walk.list.children) li.hidden = true;
  const r = regions[streets[start].region];
  showOut('A random walk', el('p', 'wr-sum', `Setting off from ${streets[start].name} in ${r.name}.`), walk.list);
  const f = frame(islandPoints(r), { pad: 0.75, maxK: fitK * 7 });
  flyTo({ ...f, ...centreOn(mid(start), f) }, 1100);
  walkBtn.textContent = 'Another walk';
  stopBtn.hidden = false;
}
function stepWalk(t) {
  const dt = Math.min(100, t - walk.last);
  walk.last = t;
  if (tween) return;
  // About a street and a half a second; a jump between regions takes a little longer.
  const k = Math.floor(walk.at);
  const far = k < walk.path.length - 1 && streets[walk.path[k]].region !== streets[walk.path[k + 1]].region;
  walk.at = Math.min(walk.path.length - 1, walk.at + dt * (reduced.matches ? 0.004 : far ? 0.0008 : 0.0016));
  const cur = Math.floor(walk.at);
  if (cur !== walk.shownUpTo) {
    walk.shownUpTo = cur;
    [...walk.list.children].forEach((li, n) => { li.hidden = n > cur; li.classList.toggle('is-now', n === cur); });
    walk.list.children[cur]?.scrollIntoView({ block: 'nearest' });
  }
  // The camera keeps the walker in the middle.
  if (!dragging && !pinch) {
    const m = mid(walk.path[cur]);
    const n = mid(walk.path[Math.min(walk.path.length - 1, cur + 1)]);
    const u = walk.at - cur;
    const goal = centreOn([m[0] + (n[0] - m[0]) * u, m[1] + (n[1] - m[1]) * u, m[2] + (n[2] - m[2]) * u], cam);
    const e = 1 - Math.exp(-dt / 400);
    cam.tx += (goal.tx - cam.tx) * e; cam.ty += (goal.ty - cam.ty) * e;
  }
  need = true;
  if (walk.at >= walk.path.length - 1) {
    const regionsSeen = new Set(walk.path.map((i) => streets[i].region)).size;
    const sum = out.querySelector('.wr-sum');
    if (sum) sum.textContent = `Wandered ${plural(walk.path.length - 1, 'street')} through ${plural(regionsSeen, 'region')}, from ${streets[walk.path[0]].name} to ${streets[walk.path[walk.path.length - 1]].name}.`;
    walk = null;
    stopBtn.hidden = true;
  }
}
function stopWalk() {
  if (!walk) return;
  walk = null;
  stopBtn.hidden = true;
  if (route?.kind === 'walk') route = null;
  need = true;
}
walkBtn.addEventListener('click', () => { lastInput = now(); startWalk(); });
stopBtn.addEventListener('click', () => { stopWalk(); out.hidden = true; });

// ---------- Street boxes ----------
function combo(inputId, onPick) {
  const input = document.getElementById(inputId);
  const list = document.getElementById(`${inputId}-list`);
  const state = { input, value: -1, rows: [], at: -1 };
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const render = () => {
    list.replaceChildren();
    state.rows.forEach((i, n) => {
      const li = el('li');
      li.id = `${inputId}-o${n}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(n === state.at));
      li.append(document.createTextNode(streets[i].name), el('span', null, regions[streets[i].region].name));
      li.addEventListener('pointerdown', (e) => { e.preventDefault(); choose(n); });
      list.append(li);
    });
    if (state.at >= 0) input.setAttribute('aria-activedescendant', `${inputId}-o${state.at}`);
    list.hidden = !state.rows.length;
    input.setAttribute('aria-expanded', String(state.rows.length > 0));
  };
  const choose = (n) => {
    const i = state.rows[n];
    if (i === undefined) return;
    state.set(i);
    close();
    onPick?.(i);
  };
  state.set = (i) => { state.value = i; input.value = streets[i].name; };
  input.addEventListener('input', () => {
    state.value = -1;
    state.rows = data ? findStreets(data, input.value, 8).filter((i) => !streets[i].platform) : [];
    state.at = state.rows.length ? 0 : -1;
    render();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!state.rows.length) return;
      e.preventDefault();
      state.at = (state.at + (e.key === 'ArrowDown' ? 1 : -1) + state.rows.length) % state.rows.length;
      render();
    } else if (e.key === 'Enter') {
      if (!list.hidden && state.at >= 0) { e.preventDefault(); choose(state.at); } else if (state.value >= 0) onPick?.(state.value, true);
    } else if (e.key === 'Escape') close();
  });
  input.addEventListener('blur', () => setTimeout(close, 120));
  return state;
}
const combos = {
  q: combo('wr-q', (i) => chooseStreet(i)),
  from: combo('wr-from', () => document.getElementById('wr-to').focus()),
  to: combo('wr-to', () => runRoute()),
};
document.getElementById('wr-route').addEventListener('click', runRoute);
document.getElementById('wr-swap').addEventListener('click', () => {
  const a = combos.from.value; const b = combos.to.value;
  if (b >= 0) combos.from.set(b); else { combos.from.value = -1; combos.from.input.value = ''; }
  if (a >= 0) combos.to.set(a); else { combos.to.value = -1; combos.to.input.value = ''; }
  if (a >= 0 && b >= 0) runRoute();
});
document.getElementById('wr-pick').addEventListener('click', () => {
  // Two streets far apart, in different regions on the chart.
  const pool = streets.filter((s) => !s.platform && regions[s.region].where === 'chart');
  const a = pool[Math.floor(Math.random() * pool.length)];
  let b = a;
  for (let n = 0; n < 40 && (b.region === a.region || Math.hypot(regions[b.region].x - regions[a.region].x, regions[b.region].y - regions[a.region].y) < 180); n++) b = pool[Math.floor(Math.random() * pool.length)];
  combos.from.set(a.i); combos.to.set(b.i);
  runRoute();
});

// ---------- The panel on a phone ----------
const grab = document.getElementById('wr-grab');
function openPanel() { panel.classList.remove('is-folded'); grab.setAttribute('aria-expanded', 'true'); measure(); need = true; }
grab.addEventListener('click', () => {
  const folded = panel.classList.toggle('is-folded');
  grab.setAttribute('aria-expanded', String(!folded));
  requestAnimationFrame(() => { measure(); need = true; });
});
panel.querySelector('.wr-head').addEventListener('click', () => { if (W <= 760 && panel.classList.contains('is-folded')) openPanel(); });

// ---------- Deep links: #<street>, #<region>, #<street>/<street> ----------
function setHash(h) { history.replaceState(null, '', h ? `#${h}` : location.pathname + location.search); }
function readHash() {
  const raw = decodeURIComponent(location.hash.replace(/^#/, ''));
  if (!raw) return false;
  const bySlug = (x) => streets.findIndex((s) => s.slug === x);
  // A place from the website's chat: #place=<hub>:<street> in <region>; a street not on this map shows its region.
  const place = /^place=(\d{1,4}):(.*)$/.exec(raw);
  if (place) {
    const at = regions.findIndex((x) => String(x.hub) === place[1]);
    if (at < 0) return false;
    const said = place[2].toLowerCase();
    const i = streets.findIndex((s) => s.region === at && `${s.name} in ${regions[at].name}`.toLowerCase() === said);
    if (i >= 0) chooseStreet(i);
    else focusRegion(at);
    return true;
  }
  const [a, b] = raw.split('/');
  if (b !== undefined && bySlug(a) >= 0 && bySlug(b) >= 0) { combos.from.set(bySlug(a)); combos.to.set(bySlug(b)); runRoute(); return true; }
  const r = regions.findIndex((x) => x.id === a);
  if (r >= 0) { focusRegion(r); return true; }
  if (bySlug(a) >= 0) { chooseStreet(bySlug(a)); return true; }
  return false;
}

// ---------- Start ----------
async function start() {
  if (!ctx) { document.body.classList.add('no-canvas'); return; }
  if (W <= 760 || window.innerWidth <= 760) { panel.classList.add('is-folded'); grab.setAttribute('aria-expanded', 'false'); }
  resize();
  readColours();
  labelTheme();
  // The Secret ways switch, as it was left (off until switched on).
  try { setSecret(localStorage.getItem(SECRET_KEY) === '1', { keep: false }); } catch { setSecret(false, { keep: false }); }
  try { await load(); } catch (err) {
    showOut('The map would not load', el('p', 'wr-small', 'Try the page again in a moment.'));
    console.error(err);
    return;
  }
  trig();
  home(0);
  stepTween(now());
  if (!readHash() && moving()) {
    // A slow swing in from higher up.
    const goal = { ...cam };
    Object.assign(cam, { k: cam.k * 0.8, yaw: cam.yaw - 0.35, pitch: Math.min(TOP_DOWN, cam.pitch + 0.35) });
    flyTo(goal, 1600);
  }
  need = true;
}
window.addEventListener('resize', () => { const was = fitK; resize(); trig(); fitK = frame(worldPoints(), { yaw: homeYaw(), pad: 0.94 }).k; if (focus < 0 && !route && !walk) cam.k *= fitK / was; need = true; });
addEventListener('hashchange', () => readHash());
requestAnimationFrame(frameLoop);
start();
