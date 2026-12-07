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
 * Off a roof (#1008 / #1009, Austin 2026-12-05: "Also want to allow jumping off the roof like the apartment
 * jump off"; ours, inventions rooftop-jump-off): walk or jump off a flat house roof or Tower top
 * (js/rooftop.js, the lines marked `roof`) and come down at least ROOF_JUMP.minDrop below it, and the landing
 * is this one (landedOff): FOX_BAIT_LAND, a happy face and, the first time, the same quiet Activity line.
 * The street is already under the roof, so there is no hand-over. Canvas data roofJump (on | off | landed).
 * Off the back of a treehouse (round 3, Austin 2026-12-05: "this should be like the apartment balcony
 * which allows player to walk/jump out of the tree"; ours, inventions treehouse-back-ledge): since lane
 * treeyard (Austin 2026-12-07) the ledge is the landing over the treehouse's own garden yard
 * (js/treehouse.js TREEHOUSE.yard), and a jump off it drops you into the yard: no hand-over, the landing
 * this one's (landedOff: a thump and a happy face, no damage); the front door is the only way back to the
 * street. TREEHOUSE.yard.jumpOff false walls the landing's end instead (Austin's switch).
 * QA: canvas data balconyJump (falling-air | out | falling | dropping | landed | refused:<why>) and
 * balconyJumpTo ("<tsid>:<x>,<y>"); &balconyjumpdemo=1 inside an apartment (&homedemo=interior&homeapt=1)
 * stands you on the ledge's outer end and steps you off it.
 */
import { APARTMENT, apartmentLedgeY } from '../apartment.js?v=3adcb3dc';
import {
  BALCONY_JUMP_FEATURE_ID,
  BALCONY_JUMP_TEXT,
  BALCONY_SAFE,
  fallenOffBalcony,
  jumpLanding,
  towerOfFloor,
  towerStreetExit,
} from '../balcony-jump.js?v=e21c4145';
import { loadStreetData, STREET_INDEX } from '../street-loader.js?v=9319d081';
import { roofJumpStep } from '../rooftop.js?v=b0bc8663';
import { TREEHOUSE, treehouseOutside } from '../treehouse.js?v=e95b6499';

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
/** The first jump off a roof (saved): its quiet line once. */
let roofFound = false;
/** Off a roof: the roof the feet last stood on ({ fromY }), js/rooftop.js roofJumpStep. */
let roofWatch = null;
let demoDone = false;
/** Lane treeyard: a drop off the treehouse's landing under way ({ fromY }), treehouseDropStep. */
let treeDrop = null;

/**
 * Lane treeyard: a drop off the treehouse's landing into its yard. `watch` the drop seen so far ({ fromY }:
 * the height it left the landing at) or null; `p` the avatar. Off the ground out past the round wall and above
 * the yard's floor, a drop starts; back on the ground in the yard at least TREE_DROP_MIN below where it
 * started, it has landed. A climb down the steps (onGround false all the way) lands too low to be a drop:
 * game.js climbs with `climbing` set, and a climber is never `!onGround` falling here (climb keeps vy at the
 * ladder speed, under TREE_DROP_VY). PURE. Returns { watch, state, landed }.
 */
export const TREE_DROP_MIN = 200;
const TREE_DROP_VY = 6;
export function treehouseDropStep(watch, p) {
  if (!p || !treehouseOutside(p)) return { watch: null, state: null, landed: false };
  if (!p.onGround) {
    if (watch) return { watch, state: null, landed: false };
    const falling = Number(p.vy) >= TREE_DROP_VY || Number(p.vy) < 0;
    return falling && p.y < TREEHOUSE.yard.floorY - TREE_DROP_MIN ? { watch: { fromY: p.y }, state: 'falling-yard', landed: false } : { watch: null, state: null, landed: false };
  }
  if (watch && p.y >= TREEHOUSE.yard.floorY - 4 && p.y - watch.fromY >= TREE_DROP_MIN) return { watch: null, state: 'landed-yard', landed: true };
  return { watch: null, state: null, landed: false };
}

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

/**
 * The landing after a jump off (the balcony's fall onto its tower's street, or a roof's onto the street
 * under it): a thump, a happy face and, the very first time for each, one quiet Activity line.
 */
export function landedOff(engine, kind = 'balcony') {
  engine.playSound?.('FOX_BAIT_LAND', { volume: 0.7 });
  engine.playEmotion?.('happy', 120);
  const first = kind === 'roof' ? !roofFound : !found;
  if (!first) return false;
  if (kind === 'roof') roofFound = true;
  else found = true;
  engine.pushActivity?.(BALCONY_JUMP_TEXT.found);
  engine.save?.();
  return true;
}

/** Back on the balcony's floor (a travel block, or no way down found): safe, as you were before the jump. */
function backOnBalcony(engine, why, line = '', safe = BALCONY_SAFE) {
  pending = null;
  const p = engine.player;
  if (p) Object.assign(p, { x: safe.x, y: safe.y, vx: 0, vy: 0, onGround: true });
  engine.snapCamera?.();
  engine.setData?.('balconyJump', `refused:${why}`);
  if (line) {
    engine.toast?.(line, 3200);
    engine.pushActivity?.(line);
  }
  return false;
}

/**
 * Fallen far enough: the travel blocks, then the street (or back on the balcony). Resolves true once on the
 * way. `landing` (round 3, the treehouse): the landing found another way than an apartment hall's tower;
 * `safe` where a refused fall puts you back.
 */
export async function handOff(engine, hall, { landing: find = null, safe = BALCONY_SAFE } = {}) {
  if (pending || falling) return false;
  pending = { at: Date.now() };
  const landing = find ? await find() : await landingFor(hall);
  if (!landing) return backOnBalcony(engine, 'noway', '', safe);
  // The usual blocks, as a door out (quest rooms, Hell, a game under way, a closed road).
  const gate = engine.travelGate?.(landing.tsid, { via: 'door' });
  if (gate && gate.ok === false) return backOnBalcony(engine, 'gate', gate.msg || 'You cannot go through right now.', safe);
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
    if (!found && !roofFound) return undefined;
    return { ...(found ? { found: true } : {}), ...(roofFound ? { roofFound: true } : {}) };
  },

  restore(saved) {
    found = saved?.found === true;
    roofFound = saved?.roofFound === true;
  },

  onStreetEnter(street, engine) {
    roofWatch = null;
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
    // Lane treeyard: in a treehouse (yours, or one you visit), a jump off the landing drops you into its own
    // yard (TREEHOUSE.yard): you stay home, no hand-over; the landing is this one's (landedOff), no damage.
    const inTree = !falling && p ? Boolean(engine.query?.('treehouseVisitHere', engine) || engine.query?.('treehouseHere', engine)) : false;
    if (inTree) {
      const step = treehouseDropStep(treeDrop, p);
      treeDrop = step.watch;
      if (step.state) engine.setData?.('balconyJump', step.state);
      if (step.landed) landedOff(engine, 'treehouse');
      return;
    }
    treeDrop = null;
    // On the street behind the loading card: hold at the top of the drop until it has gone.
    if (falling?.at && falling.held && p && sameTsid(engine.streetTsid, falling.tsid)) {
      Object.assign(p, { x: falling.x, y: falling.y, vx: 0, vy: 0, onGround: false });
      return;
    }
    // Down on the street: the landing, and the very first time one quiet line.
    if (falling?.at && !falling.held && p?.onGround && sameTsid(engine.streetTsid, falling.tsid)) {
      falling = null;
      engine.setData?.('balconyJump', 'landed');
      landedOff(engine, 'balcony');
      return;
    }
    // Off a roof (#1008 / #1009): the same landing, on the street under it.
    if (!falling && p) {
      const was = roofWatch;
      const step = roofJumpStep(roofWatch, p, engine.platforms);
      roofWatch = step.state;
      if (step.landed) {
        engine.setData?.('roofJump', 'landed');
        landedOff(engine, 'roof');
      } else if (roofWatch && !was) engine.setData?.('roofJump', 'on');
      else if (was && roofWatch && !p.onGround) engine.setData?.('roofJump', 'off');
    }
  },
};

/** For tests. */
export function _balconyJumpState() {
  return { pending, falling, found, roofFound, roofWatch, exits: new Map(exits) };
}

export function _resetBalconyJump() {
  pending = null;
  falling = null;
  found = false;
  roofFound = false;
  roofWatch = null;
  exits.clear();
  reading.clear();
  demoDone = false;
  treeDrop = null;
}
