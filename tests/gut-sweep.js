/**
 * #1019 sweep harness: the five gut streets played in node through the real puzzles and
 * location-events features, the avatar stepped by js/avatar-step.js stepAvatar with the options
 * game.js physics() passes (combinedPhysics, every street line, the walls, the street's height,
 * ownsCeilings), the keys as game.js handleInput reads them (Space and Up jump on the floor and
 * flip gravity, gravityFlipKey) and the features' tick once per game tick after its movement
 * sub-steps (game.js ticker: frameSteps, then features.tick), at `framesPerTick` frames a tick.
 *
 * Each frame it records where the feet and the top of the avatar went (the top: the head's reach
 * the right way up, the puzzle body height turned over, what holds each), so a test can ask which
 * street lines they crossed, and which end box sent the avatar off the street (engine.left).
 * Not a test file (no .test.js): tests/gut-sweep-1019.test.js uses it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { platformsScreen, barriersScreen, avatarHeadReach } from '../public/js/street-model.js?v=b305b14d';
import { JUMP_SPEED, NORMAL_BUFF, avatarGround, steerBody, stepAvatar, streetPhysicsExtras } from '../public/js/avatar-step.js?v=85ce767e';
import { gutBodyHeight } from '../public/js/gut-gravity.js?v=a4f3939b';

const ROOT = join(import.meta.dirname, '..');
const PUB = join(ROOT, 'public');

export const GUTS = Object.freeze(['GA931BPTNLD3E35', 'GA9TCL1H7LD37DC', 'GA9TKSRJ7LD3SGK', 'GA9U27HN7LD3FVE', 'GA9UCEFP7LD3523']);
export const SHIM = 'GA9BT2I0ILD340S';
export const RAW = JSON.parse(readFileSync(join(PUB, 'assets/content/puzzle-triggers.json'), 'utf8'));
export const loadStreet = (tsid) => JSON.parse(readFileSync(join(PUB, 'assets/streets', `${tsid}.json`), 'utf8'));
const g = (t) => (String(t).startsWith('L') ? `G${String(t).slice(1)}` : String(t));

let loaded = null;
let simMs = 0;

/** The real features, once (the 997 test's fakes: a Pixi stand-in, fetch from public/). */
export async function gutFeatures() {
  if (loaded) return loaded;
  class Display {
    constructor() { this.anchor = { set() {} }; this.scale = { set() {} }; this.children = []; this.x = 0; this.y = 0; }
    addChild(c) { this.children.push(c); return c; }
    removeChild() {}
    destroy() {}
  }
  class Texture { constructor(o) { Object.assign(this, o); } }
  class ImageSource { constructor(o) { Object.assign(this, o, { width: 1, height: 1 }); } on() { return this; } }
  class Sprite extends Display { constructor(t) { super(); this.texture = t; } }
  globalThis.PIXI ||= { Sprite, Container: Display, Graphics: Display, Text: Display, Texture, ImageSource, Rectangle: class {} };
  globalThis.Image ||= class { set src(v) { this._s = v; } decode() { return Promise.resolve(); } };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const path = String(url).split('?')[0];
    if (path.includes('puzzle-triggers')) return { ok: true, json: async () => RAW };
    try {
      return { ok: true, json: async () => JSON.parse(readFileSync(join(PUB, path), 'utf8')) };
    } catch {
      return realFetch ? realFetch(url) : { ok: false, json: async () => null };
    }
  };
  if (typeof globalThis.window === 'undefined') globalThis.window = new EventTarget();
  // flipGravity's 300 ms gap reads performance.now(): the sweep's own clock.
  Object.defineProperty(globalThis.performance, 'now', { value: () => simMs, configurable: true, writable: true });
  const { puzzlesFeature: puzzles } = await import('../public/js/features/puzzles-feature.js?v=7429d427');
  const { locationEventsFeature: events, locationEventsApi: api } = await import('../public/js/features/location-events-feature.js?v=f2727916');
  const { applyStreetIndex } = await import('../public/js/street-loader.js?v=7ce163c8');
  applyStreetIndex(JSON.parse(readFileSync(join(PUB, 'assets/streets/index.json'), 'utf8')));
  loaded = { puzzles, events, api };
  return loaded;
}

/** Every way a traveller is set down on a gut street: Shim Shiri's beams and posts, and doors into it (duodenal-exits-997.test.js). */
export function gutArrivals(tsid) {
  const out = [];
  const shim = loadStreet(SHIM);
  for (const acts of Object.values(shim.events || {})) {
    for (const a of acts) if (a.code?.type === 'teleport' && g(a.code.street) === tsid) out.push({ via: 'beam', x: a.code.arrive.x, y: a.code.arrive.y });
  }
  for (const s of shim.signposts) for (const c of s.connects) if (g(c.tsid) === tsid) out.push({ via: 'Shim Shiri post', x: c.arrive.x, y: c.arrive.y });
  for (const s of loadStreet(tsid).signposts) {
    for (const c of s.connects) {
      if (g(c.tsid) === SHIM) continue;
      let there;
      try { there = loadStreet(g(c.tsid)); } catch { continue; }
      for (const d of there.doors || []) if (g(d.connect?.tsid) === tsid) out.push({ via: `door from ${c.label}`, x: d.connect.arrive.x, y: d.connect.arrive.y });
    }
  }
  return out;
}

/**
 * The avatar set down on a gut street at (x, y), as an arrival or a reload puts it there.
 * Returns { engine, street, lines, run(plan), clear() }: `run` steps a plan of
 * { frames, dir (-1, 0, 1), jump (Space or Up pressed on its first frame), flip (Space alone: the
 * feature's flip without a jump), jumpMul } and returns the frames it stepped ({ x, y, top, prevX,
 * prevY, prevTop, gravity }) until the plan ends or an end box sends the avatar off (engine.left).
 */
export async function enterGut(tsid, x, y, { framesPerTick = 1, saved = null, jumpMul = 1 } = {}) {
  const { puzzles, events, api } = await gutFeatures();
  const street = loadStreet(tsid);
  const engine = {
    PIXI: globalThis.PIXI, started: true, street, streetTsid: tsid,
    player: { x, y, vx: 0, vy: 0, onGround: false, height: 147, accelPerc: 0 },
    platforms: null, decoViews: new Map(), entityLayer: new globalThis.PIXI.Container(),
    transientInstance: () => false, heldInstance: () => null, homeContext: () => ({ inHome: false }), busy: () => false,
    register: (t) => t, setData() {}, param: () => null, toast() {}, playSound() {}, pushActivity() {}, floatText() {},
    snapCamera() {}, updateHud() {}, save() {}, quoinState: {}, pc: { xp: 0, energy: 100, mood: 100, currants: 0, imagination: 0 },
    travelGate: () => ({ ok: true }), enter(t) { if (!this.left) this.left = t; },
  };
  puzzles.init(engine);
  puzzles.restore(saved || {});
  await new Promise((r) => setTimeout(r, 0));
  puzzles.prepareStreet(street);
  engine.platforms = platformsScreen(street);
  events.onStreetEnter(street, engine);
  puzzles.onStreetEnter(street, engine);
  await new Promise((r) => setTimeout(r, 0));
  const lines = engine.platforms;
  const barriers = barriersScreen(street);
  const worldW = street.bounds.r - street.bounds.l;
  const worldH = street.bounds.b - street.bounds.t;
  const bodyScale = 1;
  const head = avatarHeadReach(bodyScale);
  const flipHeight = gutBodyHeight(engine.player.height, 34);
  const ground = (px, py) => avatarGround(lines, px, py, engine.player.vy ?? 0, { street, fallback: worldH });
  const tick = (frames) => {
    const ms = (1000 / 60) * frames;
    events.onTick(ms, Date.now(), engine);
    puzzles.onTick(ms, Date.now(), engine);
  };
  const buff = () => {
    const extra = { speed: 1, jump: 1, gravity: 1 };
    for (const f of [events, puzzles]) {
      const p = f.physics(engine) || {};
      for (const k of ['speed', 'jump', 'gravity']) if (Number.isFinite(p[k])) extra[k] *= p[k];
      for (const k of ['vyMax', 'accel', 'airAccel', 'friction', 'frictionThresh', 'airDrag', 'airFriction']) if (Number.isFinite(p[k])) extra[k] = p[k];
    }
    return { ...NORMAL_BUFF, ...streetPhysicsExtras(extra), speed: extra.speed, jump: extra.jump, gravity: extra.gravity };
  };
  const topOf = (p, gravity) => p.y - (gravity < 0 ? flipHeight : head.reach - 1);
  const pressSpace = () => {
    const e = new Event('keydown');
    Object.defineProperty(e, 'code', { value: 'Space' });
    globalThis.window.dispatchEvent(e);
  };
  tick(1);
  let frame = 0;
  const run = (plan) => {
    const out = [];
    for (const step of plan) {
      for (let i = 0; i < step.frames && !engine.left; i += 1) {
        const p = engine.player;
        const b = buff();
        if (i === 0 && step.jump && p.onGround) {
          p.vy = JUMP_SPEED * b.jump * (step.jumpMul ?? jumpMul);
          p.onGround = false;
        }
        if (i === 0 && (step.jump || step.flip)) pressSpace();
        const gravity = Math.sign(api.gravity()) || 1;
        const prev = { x: p.x, y: p.y, top: topOf(p, gravity) };
        const bb = buff();
        steerBody(p, step.dir || 0, bb, 1);
        stepAvatar(p, {
          dt: 1, buff: bb, platforms: lines, barriers, worldW, worldH, bodyScale,
          ceilings: puzzles.ownsCeilings(engine) !== true,
          hold: typeof puzzles.gutHold === 'function' ? puzzles.gutHold(engine) : null,
          ground,
        });
        frame += 1;
        simMs += 1000 / 60;
        if (frame % framesPerTick === 0) tick(framesPerTick);
        out.push({ x: p.x, y: p.y, top: topOf(p, gravity), prevX: prev.x, prevY: prev.y, prevTop: prev.top, gravity });
      }
    }
    return out;
  };
  const clear = () => { puzzles.onStreetClear(engine); events.onStreetClear(engine); };
  return { engine, street, lines, barriers, run, clear, api };
}

/** Which side of a line (x1 < x2 order not assumed) a point is: below 0 above it, over 0 below it (screen y down). */
function side(L, x, y) {
  const [ax, ay, bx, by] = L.x1 <= L.x2 ? [L.x1, L.y1, L.x2, L.y2] : [L.x2, L.y2, L.x1, L.y1];
  return ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / Math.hypot(bx - ax, by - ay);
}

/** A crossing this near a line's end is a step from one line onto the next, not through it. */
const END_PX = 3;

/**
 * The street lines a point's move from (x0, y0) to (x1, y1) crossed: each { line, from }, `from`
 * 'above' or 'below' the line (screen space), within the line's length (an end the move went
 * round, or met within END_PX of an end, is no crossing). A point that ends on a line (within 0.5 px)
 * has not crossed it.
 */
export function crossings(lines, x0, y0, x1, y1, walls = []) {
  const out = [];
  if (x0 === x1 && y0 === y1) return out;
  for (const L of lines) {
    if (Math.max(x0, x1) < Math.min(L.x1, L.x2) - 1 || Math.min(x0, x1) > Math.max(L.x1, L.x2) + 1) continue;
    const s0 = side(L, x0, y0);
    const s1 = side(L, x1, y1);
    if (!((s0 < -0.5 && s1 > 0.5) || (s0 > 0.5 && s1 < -0.5))) continue;
    const t = s0 / (s0 - s1);
    const ix = x0 + (x1 - x0) * t;
    const iy = y0 + (y1 - y0) * t;
    const lx = L.x2 - L.x1;
    const ly = L.y2 - L.y1;
    const len = Math.hypot(lx, ly);
    const u = ((ix - L.x1) * lx + (iy - L.y1) * ly) / (len * len);
    // Within its length, not at an end (a walk off one line's end onto the next meets it there),
    // unless a wall stands from that end and the move went through the wall too: round the corner
    // of a tube's side.
    const atStart = u * len < END_PX;
    const atEnd = (1 - u) * len < END_PX;
    if ((atStart || atEnd) && !walls.some((w) => wallAt(w, atStart ? L.x1 : L.x2, atStart ? L.y1 : L.y2) && throughWall(w, x0, y0, x1, y1))) continue;
    out.push({ line: L, from: s0 < 0 ? 'above' : 'below', x: ix, y: iy });
  }
  return out;
}

/** Whether a wall (barriersScreen) has an end at (x, y). */
const wallAt = (w, x, y) => Math.abs(w.x - x) <= 2 && (Math.abs(w.yTop - y) <= 2 || Math.abs(w.yBot - y) <= 2);

/** Whether a move from (x0, y0) to (x1, y1) passes a wall's x within its height. */
function throughWall(w, x0, y0, x1, y1) {
  if ((x0 - w.x) * (x1 - w.x) >= 0) return false;
  const y = y0 + ((y1 - y0) * (w.x - x0)) / (x1 - x0);
  return y > w.yTop && y < w.yBot;
}

/** Glitch's avatar is two 15 px circles: one meets a sloped line before its own top or bottom point does, so a point this far past a line only grazed it. */
export const GRAZE_PX = 16;

/** How far a point is past a line on the side away from `from` (screen space), and whether it is over the line's length. */
function past(L, from, x, y) {
  const s = side(L, x, y);
  const lx = L.x2 - L.x1;
  const ly = L.y2 - L.y1;
  const u = ((x - L.x1) * lx + (y - L.y1) * ly) / (lx * lx + ly * ly);
  return { depth: from === 'above' ? s : -s, over: u >= 0 && u <= 1 };
}

/**
 * The lines a run's avatar passed through from their solid side: the feet down through a line solid
 * from the top (pc_perm -1 or null, Glitch's foot circle), the top up through one solid from below
 * (pc_perm 1 or null, and `roof` lines while gravity is turned over: gut-gravity.js GUT_ROOF_LINES),
 * as Glitch's head circle. A point that goes no more than GRAZE_PX past the line before it comes
 * back (or leaves the line's length) grazed it. Returns [{ line, point, from, gravity, depth, x, y }].
 */
export function passesThrough(frames, lines, { roof = new Set(), walls = [] } = {}) {
  const found = [];
  const open = [];
  frames.forEach((f) => {
    for (const [point, x0, y0, x1, y1] of [['feet', f.prevX, f.prevY, f.x, f.y], ['top', f.prevX, f.prevTop, f.x, f.top]]) {
      for (const c of crossings(lines, x0, y0, x1, y1, walls)) {
        const perm = c.line.pcPerm;
        const solidTop = perm !== 1 && perm !== 0;
        const solidBelow = perm === 1 || perm === null || (f.gravity < 0 && roof.has(c.line.id));
        if (!(point === 'feet' && c.from === 'above' && solidTop) && !(point === 'top' && c.from === 'below' && solidBelow)) continue;
        open.push({ line: c.line, point, from: c.from, gravity: f.gravity, depth: 0, x: c.x, y: c.y });
      }
    }
    for (let i = open.length - 1; i >= 0; i -= 1) {
      const o = open[i];
      const p = past(o.line, o.from, f.x, o.point === 'feet' ? f.y : f.top);
      if (p.over && p.depth > 0.5) o.depth = Math.max(o.depth, p.depth);
      else {
        open.splice(i, 1);
        if (o.depth > GRAZE_PX) found.push(o);
      }
    }
  });
  for (const o of open) if (o.depth > GRAZE_PX) found.push(o);
  return found;
}
