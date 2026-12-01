/**
 * Jump off the balcony (#854, Austin 2026-12-01; ours, inventions apartment-balcony-jump; rules and
 * words in js/balcony-jump.js). The railing on an apartment's balcony (homes-feature's apartment
 * scene for the owner, neighbours-mp-feature's visit for a visitor) offers "Jump off the balcony":
 * - where to: the apartment's hall floor names its tower (js/tower-floors.js), whose lobby's door out
 *   (towerStreetExit) gives the street and its arrival point;
 * - the usual travel blocks first, as leaving by a door (doors-feature asks travelGate with via 'door');
 * - then a hop (JUMP), a whoosh (SIGNPOST_TRAVEL) near its top, and the street: you start a short way
 *   above the lobby door's arrival point and fall onto the street (FOX_BAIT_LAND, a happy face);
 * - a visitor's jump ends the visit (neighbours-mp-feature apartmentVisitLeave), as its door would.
 * QA: canvas data balconyJump (hop | out | falling | dropping | landed | refused:<why>) and balconyJumpTo
 * ("<tsid>:<x>,<y>"); &balconyjumpdemo=1 inside an apartment (&homedemo=interior&homeapt=1) stands
 * you on the balcony and jumps.
 */
import {
  BALCONY_JUMP,
  BALCONY_JUMP_FEATURE_ID,
  BALCONY_JUMP_TEXT,
  BALCONY_JUMP_VERB,
  BALCONY_RAILING_CLASS,
  jumpLanding,
  railingVerbs,
  towerOfFloor,
  towerStreetExit,
} from '../balcony-jump.js?v=8cef5cec';
import { loadStreetData, STREET_INDEX } from '../street-loader.js?v=b8ea30df';

/** The jump under way: { phase: 'asking' | 'hop', at, landing, whooshed }. */
let pending = null;
/** After the trip: the street being fallen onto, { tsid, at }. */
let falling = null;
/** The landing found per tower (its lobby read once). */
const exits = new Map();
/** Towers whose lobby is being read ahead. */
const reading = new Set();
let demoDone = false;

const sameTsid = (a, b) => Boolean(a && b) && String(a).slice(1) === String(b).slice(1);

function streetLabel(tsid) {
  const s = STREET_INDEX.streets || {};
  const t = String(tsid || '');
  return (s[t] || s[`G${t.slice(1)}`] || s[`L${t.slice(1)}`])?.label || '';
}

/** The hall floor of the apartment you stand in: the railing's own note, else the features' answer. */
function hallOf(target, engine) {
  return target?.state?.hall || engine.query?.('apartmentHallHere', engine) || '';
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

function refuse(engine, why, line) {
  pending = null;
  engine.setData?.('balconyJump', `refused:${why}`);
  if (line) {
    engine.toast?.(line, 3200);
    engine.pushActivity?.(line);
  }
  return false;
}

/** The verb: where to, the travel blocks, then the hop. Resolves true once the hop has started. */
export async function jumpOffBalcony(engine, target) {
  if (pending || falling) return refuse(engine, 'busy', BALCONY_JUMP_TEXT.busy);
  pending = { phase: 'asking' };
  const landing = await landingFor(hallOf(target, engine));
  if (!landing) return refuse(engine, 'noway', BALCONY_JUMP_TEXT.noWay);
  // The usual blocks, as a door out (quest rooms, Hell, a game under way, a closed road).
  const gate = engine.travelGate?.(landing.tsid, { via: 'door' });
  if (gate && gate.ok === false) return refuse(engine, 'gate', gate.msg || 'You cannot go through right now.');
  pending = { phase: 'hop', at: Date.now(), landing, whooshed: false };
  const p = engine.player;
  if (p) {
    p.vy = BALCONY_JUMP.hopVy;
    p.onGround = false;
  }
  engine.playSound?.('JUMP', { volume: 0.6 });
  engine.setData?.('balconyJump', 'hop');
  engine.setData?.('balconyJumpTo', `${landing.tsid}:${landing.spawnX},${landing.landY}`);
  return true;
}

/** Out of the apartment: a visitor's visit ends there; the owner's stay at home ends with the trip. */
async function leave(engine) {
  const { landing } = pending;
  pending = null;
  // Held at the top of the drop while the loading card shows, so the fall is seen once the street is.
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
  } else if (falling) {
    falling.held = false;
    if (falling.at) engine.setData?.('balconyJump', 'dropping');
  }
}

export const balconyJumpFeature = {
  id: BALCONY_JUMP_FEATURE_ID,

  verbsFor(target) {
    if (target?.classId !== BALCONY_RAILING_CLASS) return [];
    const tower = towerOfFloor(target.state?.hall);
    const exit = tower ? exits.get(tower.id) : null;
    return railingVerbs(exit ? exit.label || streetLabel(exit.tsid) : '', { enabled: !pending });
  },

  runVerb(target, verbId, engine) {
    if (target?.classId !== BALCONY_RAILING_CLASS || verbId !== BALCONY_JUMP_VERB) return false;
    jumpOffBalcony(engine, target);
    return true;
  },

  onStreetEnter(street, engine) {
    if (falling && sameTsid(street?.tsid, falling.tsid)) {
      falling.at = 1;
      engine.setData?.('balconyJump', 'falling');
    } else if (falling && falling.at) falling = null;
  },

  onTick(dtMs, now, engine) {
    // On a balcony (the apartment's railing is a target here): its tower's way out read ahead, for the
    // verb's tip; and the QA route, &balconyjumpdemo=1, stands you on the balcony and jumps.
    const rail = !pending && !falling ? (engine.interactables || []).find((t) => t.classId === BALCONY_RAILING_CLASS) : null;
    if (rail) {
      const tower = towerOfFloor(hallOf(rail, engine));
      if (tower && !exits.has(tower.id) && !reading.has(tower.id)) {
        reading.add(tower.id);
        landingFor(tower.floors[0].tsid).finally(() => reading.delete(tower.id));
      }
      if (!demoDone && engine.param?.('balconyjumpdemo') && engine.player) {
        demoDone = true;
        engine.player.x = rail.sprite.x + 60;
        setTimeout(() => jumpOffBalcony(engine, rail), 1500);
      }
    }
    if (pending?.phase === 'hop') {
      const t = Date.now() - pending.at;
      if (!pending.whooshed && t >= BALCONY_JUMP.whooshMs) {
        pending.whooshed = true;
        engine.playSound?.('SIGNPOST_TRAVEL', { volume: 0.7 });
      }
      if (t >= BALCONY_JUMP.leaveMs) leave(engine);
      return;
    }
    // On the street behind the loading card: hold at the top of the drop until it has gone.
    if (falling?.at && falling.held && engine.player && sameTsid(engine.streetTsid, falling.tsid)) {
      engine.player.x = falling.x;
      engine.player.y = falling.y;
      engine.player.vx = 0;
      engine.player.vy = 0;
      engine.player.onGround = false;
      return;
    }
    // Down on the street: the landing.
    if (falling?.at && !falling.held && engine.player?.onGround && sameTsid(engine.streetTsid, falling.tsid)) {
      falling = null;
      engine.playSound?.('FOX_BAIT_LAND', { volume: 0.7 });
      engine.playEmotion?.('happy', 120);
      engine.setData?.('balconyJump', 'landed');
    }
  },
};

/** For tests. */
export function _balconyJumpState() {
  return { pending, falling, exits: new Map(exits) };
}

export function _resetBalconyJump() {
  pending = null;
  falling = null;
  exits.clear();
  reading.clear();
  demoDone = false;
}
