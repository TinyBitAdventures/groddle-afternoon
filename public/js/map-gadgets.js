/**
 * COMMUNITY MAPS: gadgets, the moving parts of a made street (Austin 2026-12-22, Old Smoulder the volcano).
 * Zone content like the creatures (js/map-creatures.js), carried by the street JSON of builder streets
 * (`gadgets[]`); no shipped street has them. Five kinds, each anchored at its middle:
 *
 *   gadget { id: 'gadget_<n>', kind, x, y, w, z?, sprite?, pic?, sheet?, fps?, hidden?, ... }
 *     pool    lava, mud or water at y, w wide: feet that go under it are tossed back to where they last
 *             stood, unhurt. look: 'lava' | 'mud' | 'water' (the words, and the drawing without a sprite)
 *     vent    a column of steam or wind w wide, `rise` px up from y: it lifts whoever stands in it, who can
 *             steer out of it. A floor in the column stops it. on, off: seconds it blows and rests (always on
 *             without them)
 *     mover   a raft or a lift: a floor w wide at y whose middle goes from x, y to x2, y2 and back, `secs` a
 *             way with `wait` seconds at each end. It carries whoever stands on it
 *     floor   a plain floor that keeps still (a bridge somebody builds): w wide at y, or from x, y to x2, y2,
 *             its two ends, when it slopes (its picture is not turned: draw the slope)
 *     stream  scenery that rolls past, as the tunnel does behind the subway's windows (Austin 2026-12-23): its picture
 *             laid side by side over w, its foot at y, going by at `speed` px a second (below 0: to the left).
 *             runs: conditions; it rolls only while they hold, and pulls away and brakes gently. Nobody stands on it.
 *             Narrower than its street, it is cut off at the ends of its w (a belt between two hoods)
 *     when    conditions of the whole map's (js/map-routines.js MAP_CONDITION): it is there only while they
 *             hold, its floor too, and fades in and out
 *     sprite  its picture (the maker's own upload, or a library deco): a pool's is laid side by side across
 *             it, a vent's is one puff of its steam, a mover's is the thing you ride
 *     pic     { w, h, drop } the size one picture is drawn at, and how far its foot is under y (a pool's
 *             surface, a mover's or a floor's walking top)
 *     sheet   frames of the picture, as a creature's sheet, all looping at `fps`
 *
 * Nothing here gives, takes or hurts: a gadget only moves the avatar.
 *
 * The pure half (no Pixi, no DOM) is shared by the validator (its reach: gadgetReach), the CLI and the
 * guide; the view half (createMapGadgets) by the game (js/features/map-gadgets-feature.js) and the
 * editor. Under prefers-reduced-motion the pictures hold still; the rafts still go, because the way
 * across depends on them.
 */
import { anchorBottomCentre } from './sprite-feet.js?v=c6e48011';
import { COMES, frameBox, sheetFrames } from './map-creatures.js?v=9683fed2';
import { MAP_CONDITION, ROUTINE_LIMITS } from './map-routines.js?v=6804c889';
import { holdTexture, releaseTexture, frameTexture, isLoaded, onLoaded } from './textures.js?v=fd83a729';
import { prefersReducedMotion } from './street-effects.js?v=0a16680e';

export const GADGET_KINDS = Object.freeze(['pool', 'vent', 'mover', 'floor', 'stream']);
/** Plain words for each kind (inspector, CLI, guide). */
export const GADGET_WORDS = Object.freeze({ pool: 'Lava, mud or water', vent: 'Steam lift', mover: 'Raft or lift', floor: 'Floor or bridge', stream: 'Moving scenery' });
export const POOL_LOOKS = Object.freeze(['lava', 'mud', 'water']);
export const GADGET_DEFAULTS = Object.freeze({
  pool: Object.freeze({ w: 200, look: 'lava', z: 28 }),
  vent: Object.freeze({ w: 120, rise: 300, z: 46 }),
  mover: Object.freeze({ w: 160, secs: 6, wait: 1.5, z: 38 }),
  floor: Object.freeze({ w: 200, z: 28 }),
  stream: Object.freeze({ w: 1400, speed: -120, z: 4 }),
});
/** Each number's range (the schema's, $defs/gadget). */
export const GADGET_RANGES = Object.freeze({ w: [40, 3000], rise: [60, 1500], secs: [1, 60], wait: [0, 30], on: [0.5, 60], off: [0, 60], fps: [1, 30], size: [4, 2400], drop: [-600, 600], way: 3000, speed: [-900, 900] });
/** Seconds a stream takes to get most of the way to its speed, or to a stop. */
export const STREAM_EASE = 1.1;
/** What a toss says, in turn. */
export const TOSS_WORDS = Object.freeze({
  lava: Object.freeze(['Hot! Hot hot hot!', 'That was lava.', 'Slightly singed. Nobody saw.', 'The floor is, in fact, lava.']),
  mud: Object.freeze(['Blop.', 'The mud would like you to use the raft.', 'Schlorp. Out you come.']),
  water: Object.freeze(['Splash! Out you come.', 'Deeper than it looks.']),
});

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const num = (v, d) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d);
const within = (v, d, [lo, hi]) => clamp(num(v, d), lo, hi);

/** PURE: a gadget with every field filled in and kept in range. */
export function normaliseGadget(g) {
  const R = GADGET_RANGES;
  const kind = GADGET_KINDS.includes(g?.kind) ? g.kind : 'pool';
  const d = GADGET_DEFAULTS[kind];
  const x = num(g?.x, 0);
  const y = num(g?.y, 0);
  const w = within(g?.w, d.w, R.w);
  const out = { id: String(g?.id || ''), kind, x, y, w, z: num(g?.z, d.z), sprite: typeof g?.sprite === 'string' ? g.sprite : '', sheet: g?.sheet || null, frames: Math.min(240, sheetFrames(g?.sheet)), fps: within(g?.fps, 10, R.fps), hidden: g?.hidden === true };
  out.pic = g?.pic ? { w: within(g.pic.w, 100, R.size), h: within(g.pic.h, 100, R.size), drop: within(g.pic.drop, 0, R.drop) } : null;
  if (kind === 'pool') out.look = POOL_LOOKS.includes(g?.look) ? g.look : 'lava';
  if (kind === 'vent') {
    out.rise = within(g?.rise, d.rise, R.rise);
    out.off = within(g?.off, 0, R.off);
    out.on = within(g?.on, 4, R.on);
  }
  if (kind === 'mover') {
    out.x2 = clamp(num(g?.x2, x), x - R.way, x + R.way);
    out.y2 = clamp(num(g?.y2, y), y - R.way, y + R.way);
    out.secs = within(g?.secs, d.secs, R.secs);
    out.wait = within(g?.wait, d.wait, R.wait);
  }
  if (kind === 'stream') {
    out.speed = within(g?.speed, d.speed, R.speed);
    if (Array.isArray(g?.runs) && g.runs.length) out.runs = g.runs.map(String).filter((c) => MAP_CONDITION.test(c)).slice(0, ROUTINE_LIMITS.flags);
  }
  if (kind === 'floor' && num(g?.x2, null) !== null && num(g?.y2, null) !== null && Number(g.x2) !== x) {
    out.x2 = clamp(num(g.x2, x), x - R.way, x + R.way);
    out.y2 = clamp(num(g.y2, y), y - R.way, y + R.way);
    out.w = Math.abs(out.x2 - x);
  }
  if (Array.isArray(g?.when) && g.when.length) out.when = g.when.map(String).filter((c) => MAP_CONDITION.test(c)).slice(0, ROUTINE_LIMITS.flags);
  return out;
}

/** PURE: a floor gadget's line, left end first: { x1, y1, x2, y2 }. */
export function floorLine(n) {
  if (n.x2 === undefined) return { x1: n.x - n.w / 2, y1: n.y, x2: n.x + n.w / 2, y2: n.y };
  return n.x <= n.x2 ? { x1: n.x, y1: n.y, x2: n.x2, y2: n.y2 } : { x1: n.x2, y1: n.y2, x2: n.x, y2: n.y };
}

/** PURE: where a mover's middle is `t` seconds in: it waits at one end, eases across, waits, eases back. */
export function moverAt(n, t, out = { x: 0, y: 0 }) {
  const leg = n.secs + n.wait;
  const u = ((t % (2 * leg)) + 2 * leg) % (2 * leg);
  const back = u >= leg;
  const p = clamp(((back ? u - leg : u) - n.wait) / n.secs, 0, 1);
  const e = p * p * (3 - 2 * p);
  const k = back ? 1 - e : e;
  out.x = n.x + (n.x2 - n.x) * k;
  out.y = n.y + (n.y2 - n.y) * k;
  return out;
}

/** PURE: a stream's speed now, `dt` seconds on: eased toward its own while it runs, toward nothing while it does not. */
export function streamSpeed(n, now, runs, dt) {
  const want = runs ? n.speed : 0;
  const v = want + (now - want) * Math.exp(-dt / (STREAM_EASE / 3));
  return Math.abs(v - want) < 0.5 ? want : v;
}

/** PURE: the pictures a stream needs to cover its width whatever it has rolled, and where each one's middle is. */
export function streamTiles(w, tile, rolled = 0) {
  const count = Math.ceil(w / tile) + 1;
  const all = count * tile;
  return Array.from({ length: count }, (_, i) => ((((i * tile + rolled) % all) + all) % all) - w / 2 - tile / 2);
}

/** PURE: how strongly a vent blows `t` seconds in (0..1); `warn` in the half second before it starts. */
export function ventAt(n, t) {
  if (!(n.off > 0)) return { blow: 1, warn: false };
  const all = n.on + n.off;
  const u = ((t % all) + all) % all;
  return { blow: u < n.on ? 1 : 0, warn: u >= n.on && all - u < 0.6 };
}

/** The lift's top speed, px a frame, and how quickly it takes hold. */
export const VENT_SPEED = 8;
const VENT_PULL = 1;

/**
 * PURE: the avatar's vy in a blowing vent, or null out of it. `floors` are the street's lines: one across
 * the column under the feet stops the steam there, so you can stand on a ledge over a vent.
 */
export function ventLift(n, mouth, body, floors = []) {
  if (Math.abs(body.x - mouth.x) > n.w / 2 || body.y > mouth.y + 24) return null;
  const top = mouth.y - n.rise;
  if (body.y < top - 40) return null;
  for (const p of floors) {
    if (p.pcPerm === 0 || p.pcPerm === 1 || body.x < Math.min(p.x1, p.x2) || body.x > Math.max(p.x1, p.x2) || p.x1 === p.x2) continue;
    const y = p.y1 + ((p.y2 - p.y1) * (body.x - p.x1)) / (p.x2 - p.x1);
    if (y >= body.y - 1 && y < mouth.y - 30) return null;
  }
  // Hovers at the top, as a ball on a fountain does.
  const want = -clamp((body.y - top) / 14, -1.5, VENT_SPEED);
  return want < body.vy ? Math.max(want, body.vy - VENT_PULL - 0.4) : Math.min(want, body.vy + 0.4);
}

/** PURE: whether feet are in a pool (`at` its middle and surface). */
export function inPool(n, at, x, y) {
  return y > at.y + 3 && y < at.y + 260 && Math.abs(x - at.x) < n.w / 2;
}

/** PURE: a toss from a to b: how long (s), and where it is at k 0..1, up and over. */
export function tossPath(a, b) {
  const far = Math.abs(b.x - a.x);
  const secs = clamp(0.55 + far / 900, 0.6, 1.5);
  const up = Math.max(130, far * 0.35) + Math.max(0, a.y - b.y) * 0.25;
  return { secs, at: (k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k - up * 4 * k * (1 - k) }) };
}

/**
 * PURE: what a street's gadgets mean to the reach map (js/builder/reach-graph.js): the floors and ladders
 * they stand in for (a level raft is a floor along its whole way, a lift or a vent a ladder), and the pools
 * nobody stands in. World space, as the street's own. One with a `when` counts as there, unless `always`: then
 * only what is there from the start and stays.
 */
export function gadgetReach(street, { always = false } = {}) {
  const platforms = [];
  const ladders = [];
  const pools = [];
  const floor = (id, x, y, w) => ({ id, x1: x - w / 2, y1: y, x2: x + w / 2, y2: y, pc_perm: -1, item_perm: 0 });
  for (const raw of street?.gadgets || []) {
    const n = normaliseGadget(raw);
    if (n.hidden || n.kind === 'stream' || (always && n.when?.length)) continue;
    if (n.kind === 'floor') platforms.push({ id: `${n.id}:floor`, ...floorLine(n), pc_perm: -1, item_perm: 0 });
    // A pool that comes and goes may be gone: never in anyone's way for good.
    else if (n.kind === 'pool') { if (!n.when?.length) pools.push({ x1: n.x - n.w / 2, x2: n.x + n.w / 2, y: n.y }); } else if (n.kind === 'vent') {
      platforms.push(floor(`${n.id}:mouth`, n.x, n.y, n.w));
      ladders.push({ id: `${n.id}:up`, x: n.x, y: n.y, w: n.w, h: n.rise });
    } else if (Math.abs(n.y2 - n.y) > 130) {
      platforms.push(floor(`${n.id}:one`, n.x, n.y, n.w), floor(`${n.id}:two`, n.x2, n.y2, n.w));
      ladders.push({ id: `${n.id}:up`, x: (n.x + n.x2) / 2, y: Math.max(n.y, n.y2), w: n.w, h: Math.abs(n.y2 - n.y) });
    } else {
      const [a, b] = n.x <= n.x2 ? [{ x: n.x, y: n.y }, { x: n.x2, y: n.y2 }] : [{ x: n.x2, y: n.y2 }, { x: n.x, y: n.y }];
      platforms.push({ id: `${n.id}:way`, x1: a.x - n.w / 2, y1: a.y, x2: b.x + n.w / 2, y2: b.y, pc_perm: -1, item_perm: 0 });
    }
  }
  return { platforms, ladders, pools };
}

/** PURE: a new gadget of a kind at a world point (no id: the op gives the next). */
export function newGadget(kind, x, y) {
  const X = Math.round(x);
  const Y = Math.round(y);
  if (kind === 'vent') return { kind, x: X, y: Y, w: GADGET_DEFAULTS.vent.w, rise: GADGET_DEFAULTS.vent.rise };
  if (kind === 'mover') return { kind, x: X - 150, y: Y - 40, x2: X + 150, y2: Y - 40, w: GADGET_DEFAULTS.mover.w, secs: GADGET_DEFAULTS.mover.secs };
  if (kind === 'floor') return { kind, x: X, y: Y, w: GADGET_DEFAULTS.floor.w };
  if (kind === 'stream') return { kind, x: X, y: Y, w: GADGET_DEFAULTS.stream.w, speed: GADGET_DEFAULTS.stream.speed };
  return { kind: 'pool', look: 'lava', x: X, y: Y, w: GADGET_DEFAULTS.pool.w };
}

// —— The view (Pixi) ——

const LOOKS = Object.freeze({ lava: Object.freeze([0xb8431f, 0xf28b32, 0xffd978]), mud: Object.freeze([0x5a4030, 0x7d5b43, 0xa98566]), water: Object.freeze([0x2f7f94, 0x5fb3c1, 0xc8eef0]) });
const PUFFS = 9;
let puffTex = null;
/** The built-in puff of steam, drawn once a page. */
function builtInPuff(PIXI) {
  if (puffTex && !puffTex.destroyed) return puffTex;
  if (typeof document === 'undefined') return PIXI.Texture.WHITE;
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  grad.addColorStop(0, 'rgba(255,255,255,0.8)');
  grad.addColorStop(0.6, 'rgba(244,240,238,0.4)');
  grad.addColorStop(1, 'rgba(240,236,236,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 96, 96);
  puffTex = PIXI.Texture.from(c);
  return puffTex;
}

/** Without a picture: a plain drawing of the thing, so a map can use gadgets before its art is done. */
function plain(PIXI, n) {
  const g = new PIXI.Graphics();
  if (n.kind === 'pool') {
    const [body, top, hot] = LOOKS[n.look];
    g.rect(-n.w / 2, 0, n.w, 90).fill({ color: body }).rect(-n.w / 2, 0, n.w, 14).fill({ color: top }).rect(-n.w / 2, 0, n.w, 4).fill({ color: hot });
  } else if (n.kind === 'mover') g.roundRect(-n.w / 2, 0, n.w, 34, 12).fill({ color: 0x4a4250 }).roundRect(-n.w / 2, 0, n.w, 12, 6).fill({ color: 0x7d7285 });
  else if (n.kind === 'stream') for (let i = 0; i < n.w / 80; i += 1) g.rect(i * 80 - n.w / 2, -10, 46, 6).fill({ color: 0xffffff, alpha: 0.5 });
  else if (n.kind === 'floor') {
    // Its middle is the box's: a plank from end to end.
    const { x1, y1, x2, y2 } = floorLine(n);
    const [a, h] = [(x2 - x1) / 2, (y2 - y1) / 2];
    g.poly([-a, -h, a, h, a, h + 16, -a, -h + 16]).fill({ color: 0x8a6a48 }).poly([-a, -h, a, h, a, h + 4, -a, -h + 4]).fill({ color: 0xb58d62 });
  } else g.ellipse(0, 0, n.w / 2, 9).fill({ color: 0x3d3743 });
  return g;
}

/**
 * Builds a street's gadgets into a street view (street-render.js buildStreetView's root), on the
 * middleground among its decos. opts: { decoBase, available, reduced }. Each: { n, at: { x, y } (screen px,
 * now), dx, dy (moved this update), blow, line (a mover's or a floor's, for the street's platforms), here }.
 */
export function createMapGadgets(street, PIXI, view, opts = {}) {
  const calm = opts.reduced ?? prefersReducedMotion();
  const decoBase = opts.decoBase || 'assets/decos/groddle/';
  const lc = (view?.layerContainers || []).find((c) => c.label === 'middleground');
  const l = Number(street?.bounds?.l) || 0;
  const top = Number(street?.bounds?.t) || 0;
  const gadgets = [];
  let t = 0;
  let shown = true;
  for (const raw of street?.gadgets || []) {
    const n0 = normaliseGadget(raw);
    if (n0.hidden || !lc) continue;
    const n = { ...n0, x: n0.x - l, y: n0.y - top, ...(n0.x2 !== undefined ? { x2: n0.x2 - l, y2: n0.y2 - top } : {}) };
    const box = new PIXI.Container();
    box.eventMode = 'none';
    box.zIndex = n.z;
    box.ownCull = true;
    box.mapGadget = n.id;
    lc.addChild(box);
    const g = { n, box, at: { x: n.x, y: n.y }, dx: 0, dy: 0, blow: 0, warn: false, sprites: [], puffs: [], frames: null, whole: null, frame: -1, line: null, here: true, seen: 1, runs: true, v: n.kind === 'stream' ? n.speed : 0, rolled: 0 };
    if (n.kind === 'mover') g.line = { id: n.id, x1: n.x - n.w / 2, y1: n.y, x2: n.x + n.w / 2, y2: n.y, pcPerm: -1, itemPerm: 0, gadget: true };
    if (n.kind === 'floor') {
      const l1 = floorLine(n);
      g.line = { id: n.id, ...l1, pcPerm: -1, itemPerm: 0, gadget: true };
      g.at = { x: (l1.x1 + l1.x2) / 2, y: (l1.y1 + l1.y2) / 2 };
    }
    const has = n.sprite && !(opts.available && !opts.available.has(n.sprite));
    const pic = n.pic || { w: n.kind === 'pool' ? 200 : n.w, h: 100, drop: 0 };
    if (n.kind === 'vent') {
      for (let i = 0; i < PUFFS; i += 1) {
        const s = new PIXI.Sprite(has ? PIXI.Texture.EMPTY : builtInPuff(PIXI));
        s.anchor.set(0.5);
        s.alpha = 0;
        box.addChild(s);
        g.puffs.push(s);
      }
      g.puffW = n.pic?.w || n.w * 1.05;
    } else if (!has) box.addChild(plain(PIXI, n));
    else {
      const count = n.kind === 'pool' ? Math.max(1, Math.ceil(n.w / pic.w - 0.02)) : n.kind === 'stream' ? streamTiles(n.w, pic.w).length : 1;
      for (let i = 0; i < count; i += 1) {
        const s = new PIXI.Sprite(PIXI.Texture.EMPTY);
        anchorBottomCentre(s, 'deco');
        s.x = n.kind === 'pool' ? (i + 0.5) * (n.w / count) - n.w / 2 : 0;
        s.y = pic.drop;
        box.addChild(s);
        g.sprites.push(s);
      }
      // Its pictures come and go past its ends: one narrower than the street is cut off there, so it runs out of one
      // place and into another (a belt between two hoods) and no picture is seen to turn up.
      if (n.kind === 'stream' && n.w < (street?.bounds?.r ?? 0) - l) {
        const edge = new PIXI.Graphics();
        edge.rect(-n.w / 2, pic.drop - pic.h - 4, n.w, pic.h + 8).fill(0xffffff);
        box.addChild(edge);
        box.mask = edge;
      }
      // A hair wider than its place, so no seam shows between two.
      g.drawn = { w: n.kind === 'pool' ? n.w / count + 1 : n.kind === 'stream' ? pic.w + 1 : pic.w, h: pic.h };
    }
    if (has) {
      g.whole = holdTexture(`${decoBase}${n.sprite}.png`);
      const cut = () => {
        if (box.destroyed) return;
        const size = { w: g.whole.source.width || g.whole.width, h: g.whole.source.height || g.whole.height };
        const rect = (x, y, w, h) => new PIXI.Rectangle(x, y, w, h);
        g.frames = Array.from({ length: n.frames }, (_, i) => {
          const b = frameBox(n, i, size);
          return frameTexture(g.whole, rect(b.x, b.y, b.w, b.h), { orig: rect(0, 0, b.cw, b.ch), trim: rect(b.ox, b.oy, b.w, b.h) });
        });
        const one = frameBox(n, 0, size);
        for (const s of g.sprites) { s.texture = g.frames[0]; s.scale.set(g.drawn.w / one.cw, g.drawn.h / one.ch); }
        for (const s of g.puffs) s.texture = g.frames[0];
        g.frame = 0;
      };
      if (isLoaded(g.whole)) cut();
      else onLoaded(g.whole.source, cut);
    }
    gadgets.push(g);
  }

  const drawVent = (g) => {
    const { n } = g;
    const life = Math.max(0.9, n.rise / 330);
    g.puffs.forEach((s, i) => {
      const age = ((calm ? 0 : t / life) + i / PUFFS) % 1;
      // A puff born while the vent rests is not there; those already up go on rising.
      const born = calm ? g.blow || 0.3 : ventAt(n, t - age * life).blow;
      const small = !born && g.warn && age < 0.12;
      const k = (g.puffW / (s.texture.width || 96)) * (0.55 + age * 0.75);
      s.scale.set((i % 2 ? -1 : 1) * k, k);
      s.x = Math.sin((i * 2.4) + age * 4) * n.w * 0.12;
      s.y = -age * n.rise - 8;
      s.alpha = born || small ? Math.min(1, age * 8) * (1 - age) * 0.85 : 0;
    });
  };

  const place = (g, cam) => {
    const { n, box, at } = g;
    box.x = at.x;
    box.y = at.y;
    box.alpha = g.seen;
    let on = shown && g.seen > 0;
    if (on && cam) {
      const x = at.x + lc.x;
      const y = at.y + lc.y;
      const h = cam.viewH || cam.h;
      const tall = n.kind === 'stream' ? n.pic?.h || 0 : n.rise || 0;
      on = x + n.w / 2 + 80 > cam.x && x - n.w / 2 - 80 < cam.x + cam.w && y + 160 > cam.y && y - tall - 160 < cam.y + h;
    }
    box.visible = on;
    if (!on) return;
    if (n.kind === 'stream' && g.sprites.length) streamTiles(n.w, n.pic?.w || n.w, g.rolled).forEach((sx, i) => { g.sprites[i].x = sx; });
    if (n.kind === 'vent') drawVent(g);
    else if (g.frames && n.frames > 1 && !calm) {
      const f = Math.floor(t * n.fps) % n.frames;
      if (f !== g.frame) { g.frame = f; for (const s of g.sprites) s.texture = g.frames[f]; }
    }
  };

  return {
    gadgets,
    /** Whether one with a `when` is there now; its picture comes and goes with a short fade. */
    here(g, on, atOnce = false) {
      g.here = on;
      if (atOnce) g.seen = Number(on);
    },
    /** Move everything on by dtMs, each mover's floor with it. */
    update(dtMs, cam = null) {
      const dt = clamp((Number(dtMs) || 0) / 1000, 0, 0.1);
      t += dt;
      for (const g of gadgets) {
        if (g.seen !== Number(g.here)) g.seen = calm ? Number(g.here) : clamp(g.seen + (g.here ? dt : -dt) / COMES, 0, 1);
        if (g.n.kind === 'mover') {
          const { x, y } = g.at;
          moverAt(g.n, t, g.at);
          g.dx = g.at.x - x;
          g.dy = g.at.y - y;
          g.line.x1 = g.at.x - g.n.w / 2;
          g.line.x2 = g.at.x + g.n.w / 2;
          g.line.y1 = g.at.y;
          g.line.y2 = g.at.y;
        } else if (g.n.kind === 'vent') {
          const v = ventAt(g.n, t);
          g.blow = v.blow;
          g.warn = v.warn;
        } else if (g.n.kind === 'stream' && !calm) {
          g.v = streamSpeed(g.n, g.v, g.runs, dt);
          g.rolled += g.v * dt;
        }
        place(g, cam);
      }
    },
    setVisible(on) {
      shown = Boolean(on);
      for (const g of gadgets) if (!shown && !g.box.destroyed) g.box.visible = false;
    },
    /** QA and the first frame of an arrival: seconds since the street opened. */
    time(v) {
      if (Number.isFinite(v)) t = v;
      return t;
    },
    stats() {
      return { gadgets: gadgets.length, ready: gadgets.filter((g) => !g.whole || g.frames).length };
    },
    destroy() {
      for (const g of gadgets) {
        if (!g.box.destroyed) g.box.destroy({ children: true });
        for (const f of g.frames || []) if (!f.destroyed) f.destroy(false);
        if (g.whole) releaseTexture(g.whole);
      }
      gadgets.length = 0;
    },
  };
}
