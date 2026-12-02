/**
 * Off the balcony (#854, Austin 2026-12-01; ours, inventions apartment-balcony-jump; rules in
 * js/balcony-jump.js): a secret to find, with nothing in the game pointing to it. In an apartment
 * (yours, or one you visit) jump up onto the top of the balcony's wall (APARTMENT.ledge, a plain
 * floor homes-feature adds), walk off its outer end, and you fall into the open air past the balcony,
 * the camera following you down. Once fallen far enough (fallenOffBalcony):
 * - the usual travel blocks first, as a door out (travelGate with via 'door'); held, you are back on
 *   the balcony's floor (BALCONY_SAFE) with the block's own words;
 * - else a whoosh (SIGNPOST_TRAVEL) and the tower's street, falling on from a short way above its lobby
 *   door's arrival point (held there while the loading card shows, so the rest of the fall is seen);
 *   on landing FOX_BAIT_LAND and a happy face, and the very first time one quiet Activity line;
 * - a visitor's fall ends the visit there (neighbours-mp-feature apartmentVisitLeave).
 * QA: canvas data balconyJump (falling-air | out | falling | dropping | landed | refused:<why>) and
 * balconyJumpTo ("<tsid>:<x>,<y>"); &balconyjumpdemo=1 inside an apartment (&homedemo=interior&homeapt=1)
 * stands you on the ledge's outer end and steps you off it.
 */
import { APARTMENT, apartmentLedgeY } from '../apartment.js?v=e6f7b9ad';
import {
  BALCONY_JUMP_FEATURE_ID,
  BALCONY_JUMP_TEXT,
  BALCONY_SAFE,
  fallenOffBalcony,
  jumpLanding,
  towerOfFloor,
  towerStreetExit,
} from '../balcony-jump.js?v=2984d2dd';
import { loadStreetData, STREET_INDEX } from '../street-loader.js?v=b8ea30df';

/** The hand-over under way (the lobby read, the gate asked): { at }. */
let pending = null;
/** After the trip: the street being fallen onto, { tsid, at, held, x, y }. */
let falling = null;
/** The landing found per tower (its lobby read once). */
const exits = new Map();
/** Towers whose lobby is being read ahead. */
const reading = new Set();
/** The first fall found (saved): the quiet line once. */
let found = false;
let demoDone = false;

const sameTsid = (a, b) => Boolean(a && b) && String(a).slice(1) === String(b).slice(1);

function streetLabel(tsid) {
  const s = STREET_INDEX.streets || {};
  const t = String(tsid || '');
  return (s[t] || s[`G${t.slice(1)}`] || s[`L${t.slice(1)}`])?.label || '';
}

/** The landing for the tower of `hall` ({ tsid, label, spawnX, spawnY, landY }), or null. */
async function landingFor(hall) {
  const tower = towerOfFloor(hall);
  if (!tower) return null;
  if (!exits.has(tower.id)) {
    let lobby = null;
    try {
      lobby = await loadStreetData(tower.lobby);
    } catch (err) {
      console.warn('[balcony-jump]', err?.message || err);
    }
    const exit = towerStreetExit(lobby, tower);
    if (!exit) return null;
    exits.set(tower.id, exit);
  }
  const exit = exits.get(tower.id);
  return jumpLanding({ ...exit, label: exit.label || streetLabel(exit.tsid) });
}

/** Back on the balcony's floor (a travel block, or no way down found): safe, as you were before the jump. */
function backOnBalcony(engine, why, line = '') {
  pending = null;
  const p = engine.player;
  if (p) Object.assign(p, { x: BALCONY_SAFE.x, y: BALCONY_SAFE.y, vx: 0, vy: 0, onGround: true });
  engine.snapCamera?.();
  engine.setData?.('balconyJump', `refused:${why}`);
  if (line) {
    engine.toast?.(line, 3200);
    engine.pushActivity?.(line);
  }
  return false;
}

/** Fallen far enough: the travel blocks, then the street (or back on the balcony). Resolves true once on the way. */
export async function handOff(engine, hall) {
  if (pending || falling) return false;
  pending = { at: Date.now() };
  const landing = await landingFor(hall);
  if (!landing) return backOnBalcony(engine, 'noway');
  // The usual blocks, as a door out (quest rooms, Hell, a game under way, a closed road).
  const gate = engine.travelGate?.(landing.tsid, { via: 'door' });
  if (gate && gate.ok === false) return backOnBalcony(engine, 'gate', gate.msg || 'You cannot go through right now.');
  pending = null;
  engine.playSound?.('SIGNPOST_TRAVEL', { volume: 0.7 });
  engine.setData?.('balconyJumpTo', `${landing.tsid}:${landing.spawnX},${landing.landY}`);
  // Held at the top of the street's drop while the loading card shows, so the fall is seen once the street is.
  falling = { tsid: landing.tsid, at: 0, held: true, x: landing.spawnX, y: landing.spawnY };
  engine.setData?.('balconyJump', 'out');
  const to = { tsid: landing.tsid, x: landing.spawnX, y: landing.spawnY };
  const visit = engine.query?.('apartmentVisitLeave', to, engine);
  let ok = visit;
  if (visit != null) ok = await visit;
  else ok = await engine.enter(landing.tsid, { spawnX: landing.spawnX, spawnY: landing.spawnY });
  if (ok === false) {
    falling = null;
    engine.setData?.('balconyJump', 'refused:trip');
    return false;
  }
  if (falling) {
    falling.held = false;
    if (falling.at) engine.setData?.('balconyJump', 'dropping');
  }
  return true;
}

export const balconyJumpFeature = {
  id: BALCONY_JUMP_FEATURE_ID,

  save() {
    return found ? { found: true } : undefined;
  },

  restore(saved) {
    found = saved?.found === true;
  },

  onStreetEnter(street, engine) {
    if (falling && sameTsid(street?.tsid, falling.tsid)) {
      falling.at = 1;
      engine.setData?.('balconyJump', 'falling');
    } else if (falling && falling.at) falling = null;
  },

  onTick(dtMs, now, engine) {
    const p = engine.player;
    // In an apartment (yours, or a visit): its tower's way out read ahead; a fall past the balcony hands over.
    const hall = !falling ? engine.query?.('apartmentHallHere', engine) : null;
    if (hall && p) {
      const tower = towerOfFloor(hall);
      if (tower && !exits.has(tower.id) && !reading.has(tower.id)) {
        reading.add(tower.id);
        landingFor(hall).finally(() => reading.delete(tower.id));
      }
      // QA: &balconyjumpdemo=1 stands you on the ledge's outer end and steps you off it.
      if (!demoDone && engine.param?.('balconyjumpdemo')) {
        demoDone = true;
        const x = APARTMENT.ledge[0][0] + 14;
        Object.assign(p, { x, y: apartmentLedgeY(x), vx: -3, vy: 0, onGround: true });
      }
      if (!pending && p.x < APARTMENT.ledge[0][0] && !p.onGround) engine.setData?.('balconyJump', 'falling-air');
      if (!pending && fallenOffBalcony(p)) handOff(engine, hall);
      return;
    }
    // On the street behind the loading card: hold at the top of the drop until it has gone.
    if (falling?.at && falling.held && p && sameTsid(engine.streetTsid, falling.tsid)) {
      Object.assign(p, { x: falling.x, y: falling.y, vx: 0, vy: 0, onGround: false });
      return;
    }
    // Down on the street: the landing, and the very first time one quiet line.
    if (falling?.at && !falling.held && p?.onGround && sameTsid(engine.streetTsid, falling.tsid)) {
      falling = null;
      engine.playSound?.('FOX_BAIT_LAND', { volume: 0.7 });
      engine.playEmotion?.('happy', 120);
      engine.setData?.('balconyJump', 'landed');
      if (!found) {
        found = true;
        engine.pushActivity?.(BALCONY_JUMP_TEXT.found);
        engine.save?.();
      }
    }
  },
};

/** For tests. */
export function _balconyJumpState() {
  return { pending, falling, found, exits: new Map(exits) };
}

export function _resetBalconyJump() {
  pending = null;
  falling = null;
  found = false;
  exits.clear();
  reading.clear();
  demoDone = false;
}
