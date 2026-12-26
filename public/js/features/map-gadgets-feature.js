/**
 * A map maker's gadgets in the game (js/map-gadgets.js): lava, mud and water that toss you back out,
 * steam that lifts you, and rafts and lifts that carry you.
 *
 * - On entering a street that carries `gadgets`, builds them into the street view and adds each raft's
 *   floor to the street's live lines (engine.platforms), so walking, jumping and landing on one are the
 *   game's own (js/avatar-step.js). On leaving, takes them out again.
 * - Every frame, after the avatar's step: moves them on, carries whoever stands on a raft, lifts whoever
 *   is in a blowing vent, and tosses feet that are under a pool's surface back to the last spot they
 *   stood on. During the toss this feature moves the avatar (`ownsAvatarMove`, as the Climb Lab does).
 * - One with a `when` (js/map-real.js) is there, floor and all, only while the visit says so; scenery with `runs` rolls
 *   only while it does (mapStreams on the canvas: id:speed of each).
 * - Nothing is taken, given or saved. Zone streets only (GZ tsids) and solo only, as the creatures.
 *
 * Canvas data: mapGadgets (all,ready), mapTossed (how many tosses), mapRiding (the raft's id), mapMovers (id:x:y of each).
 */
import { createMapGadgets, inPool, tossPath, TOSS_WORDS, ventLift } from '../map-gadgets.js?v=5ec231ea';
import { holdsNow, openVisit } from '../map-memory.js?v=7f66c4d5';
import { isZoneTsid } from '../zone-streets.js?v=b40010d5';
import { isSolo, resolveGameMode } from '../game-mode.js?v=3c344dd8';

export const MAP_GADGETS_FEATURE_ID = 'map-gadgets';
/** How far from a pool's edge a spot must be to be worth coming back to, px. */
const BANK = 26;
/** How much of a sideways speed steam leaves, a frame. */
const STEAM_HOLD = 0.92;

let live = null;
let lines = null;
let safe = null;
let toss = null;
let tossed = 0;
let riding = '';
let saidAt = 0;
let lifted = false;
let lastData = 0;

function drop() {
  if (lines && live) for (const g of live.gadgets) { const i = g.line ? lines.indexOf(g.line) : -1; if (i >= 0) lines.splice(i, 1); }
  live?.destroy();
  live = null;
  lines = null;
  safe = null;
  toss = null;
  riding = '';
}

/** Each raft's floor in the street's own list of lines (which a street that is drawn again makes new). */
function join(engine) {
  const now = engine.platforms;
  if (!Array.isArray(now)) return;
  lines = now;
  for (const g of live.gadgets) {
    if (!g.line) continue;
    const i = now.indexOf(g.line);
    if (g.here && i < 0) now.push(g.line);
    else if (!g.here && i >= 0) now.splice(i, 1);
  }
}

/** What is there now, as the visit has it. `atOnce`: the street is only opening. Answers whether any came or went. */
function comeAndGo(atOnce = false) {
  let changed = false;
  for (const g of live.gadgets) {
    // Scenery that rolls only while something is so: it eases, but a street that opens stands still or is under way.
    if (g.n.runs) { g.runs = holdsNow(g.n.runs); if (atOnce) g.v = g.runs ? g.n.speed : 0; }
    if (!g.n.when) continue;
    const on = holdsNow(g.n.when);
    if (on === g.here && !atOnce) continue;
    live.here(g, on, atOnce);
    changed = true;
  }
  return changed;
}

const owner = {
  input() {},
  physics(dt, engine) {
    const p = engine.player;
    if (!toss || !p) return;
    toss.k = Math.min(1, toss.k + dt / 60 / toss.path.secs);
    const at = toss.path.at(toss.k);
    p.x = at.x;
    p.y = at.y;
    p.vx = 0;
    p.vy = 0;
    p.onGround = false;
    if (toss.k >= 1) {
      p.onGround = true;
      toss = null;
    }
  },
};

export const mapGadgetsFeature = {
  id: MAP_GADGETS_FEATURE_ID,

  onStreetEnter(street, engine) {
    drop();
    if (!street?.gadgets?.length || !isZoneTsid(street.tsid) || !isSolo(resolveGameMode())) return;
    const view = engine.streetView;
    const PIXI = engine.PIXI || globalThis.PIXI;
    if (!view || !PIXI) return;
    live = createMapGadgets(street, PIXI, view, { available: engine.decoAvailable || null });
    if (live.gadgets.some((g) => g.n.when || g.n.runs)) openVisit();
    comeAndGo(true);
    live.update(0);
    join(engine);
  },

  onStreetClear() {
    drop();
  },

  ownsAvatarMove() {
    return toss ? owner : null;
  },

  onTick(dtMs, now, engine) {
    if (!live) return;
    if (comeAndGo() || engine.platforms !== lines) join(engine);
    const p = engine.player;
    // Who stands on a raft, before it moves.
    const on = p?.onGround && !toss ? live.gadgets.find((g) => g.n.kind === 'mover' && g.here && Math.abs(p.y - g.line.y1) < 3 && p.x >= g.line.x1 - 6 && p.x <= g.line.x2 + 6) : null;
    live.update(dtMs, engine.camera);
    riding = on?.n.id || '';
    if (p && !toss) {
      if (on) {
        p.x += on.dx;
        p.y += on.dy;
      }
      let inSteam = false;
      for (const g of live.gadgets) {
        if (g.n.kind !== 'vent' || !g.blow || !g.here) continue;
        const vy = ventLift(g.n, g.at, p, lines);
        if (vy === null) continue;
        if (p.onGround && !lifted) engine.playSound?.('TRIPLE_JUMP', { volume: 0.45 });
        inSteam = true;
        p.vy = vy;
        // It holds you in: a walk into it does not sail out of the other side, but a held key still steers out.
        p.vx = (p.vx || 0) * STEAM_HOLD ** (Math.min(100, dtMs) / (1000 / 60));
        p.onGround = false;
      }
      lifted = inSteam;
      const pools = live.gadgets.filter((g) => g.n.kind === 'pool' && g.here);
      // Nor a bridge that may be gone when you need it.
      const shaky = live.gadgets.some((g) => g.n.when && g.line && g.here && p.x >= g.line.x1 - 6 && p.x <= g.line.x2 + 6 && p.y > Math.min(g.line.y1, g.line.y2) - 6 && p.y < Math.max(g.line.y1, g.line.y2) + 6);
      if (p.onGround && !on && !shaky && !pools.some((g) => Math.abs(p.x - g.at.x) < g.n.w / 2 + BANK && Math.abs(p.y - g.at.y) < 90 && !lines.some((q) => q.y1 === q.y2 && Math.abs(q.y1 - p.y) < 3 && p.x > q.x1 + BANK && p.x < q.x2 - BANK))) safe = { x: p.x, y: p.y };
      const hit = pools.find((g) => inPool(g.n, g.at, p.x, p.y));
      if (hit) {
        const back = safe || nearest(p, lines);
        if (back) {
          toss = { k: 0, path: tossPath({ x: p.x, y: p.y }, back) };
          tossed += 1;
          const say = TOSS_WORDS[hit.n.look];
          if (now - saidAt > 2500) { saidAt = now; engine.toast?.(say[(tossed - 1) % say.length], 2600); }
          engine.playSound?.(hit.n.look === 'lava' ? 'FRYING_PAN' : 'WATER_SPLASH', { volume: 0.5 });
        }
      }
    }
    if (now - lastData > 250) {
      lastData = now;
      const s = live.stats();
      engine.setData?.('mapGadgets', `${s.gadgets},${s.ready}`);
      engine.setData?.('mapStreams', live.gadgets.filter((g) => g.n.kind === 'stream').map((g) => `${g.n.id}:${Math.round(g.v)}`).join(' '));
      engine.setData?.('mapTossed', String(tossed));
      engine.setData?.('mapRiding', riding);
      engine.setData?.('mapMovers', live.gadgets.filter((g) => g.n.kind === 'mover').map((g) => `${g.n.id}:${Math.round(g.at.x)}:${Math.round(g.at.y)}`).join(' '));
    }
  },

  /** QA / tests. */
  _state() {
    return { live, safe, toss, tossed, riding };
  },
};

/** PURE: the nearest floor's end to a point, for feet that went in before they ever stood. */
export function nearest(p, floors) {
  let best = null;
  let bestD = Infinity;
  for (const q of floors || []) {
    if (q.gadget || q.pcPerm === 1 || q.pcPerm === 0 || q.x1 === q.x2) continue;
    const x = Math.max(Math.min(q.x1, q.x2) + BANK, Math.min(Math.max(q.x1, q.x2) - BANK, p.x));
    const y = q.y1 + ((q.y2 - q.y1) * (x - q.x1)) / (q.x2 - q.x1);
    const d = Math.hypot(x - p.x, y - p.y);
    if (d < bestD) { bestD = d; best = { x, y }; }
  }
  return best;
}
