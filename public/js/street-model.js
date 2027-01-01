/**
 * Load original Glitch street JSON (from locations-xml) and expose
 * world↔screen coords + platform collision helpers.
 *
 * Glitch location coords: x left→right, y up is more negative (b≈0 ground, t≈-1000 top).
 * Screen: origin at street top-left (bounds.l, bounds.t), y increases downward.
 */
import { laidRoofMarks } from './lot-houses.js?v=27435189';

/**
 * @typedef {{ x1:number,y1:number,x2:number,y2:number,id?:string }} Platform
 * @typedef {{
 *   id?: string,
 *   x: number,
 *   y: number,
 *   h: number,
 *   w?: number,
 *   pc_perm?: number|null,
 *   item_perm?: number|null,
 *   source?: string,
 * }} Wall
 * @typedef {{
 *   tsid: string, label: string, hubId?: string, hubName?: string,
 *   bounds: { l:number, r:number, t:number, b:number },
 *   platforms: Platform[],
 *   walls?: Wall[],
 *   ladders?: { id?:string, x:number, y:number, w?:number, h:number }[],
 *   barriers?: { id?:string, x:number, y:number, h:number, pc_perm:number|null }[],
 *   doors?: object[],
 *   layers: { id:string, name?:string, z?:number, decos: object[] }[],
 *   signposts: object[],
 *   stats?: object,
 * }} StreetData
 */

/**
 * @param {StreetData} street
 */
export function streetWidth(street) {
  return street.bounds.r - street.bounds.l;
}

/**
 * @param {StreetData} street
 */
export function streetHeight(street) {
  return street.bounds.b - street.bounds.t; // b is 0, t is -1000 → height 1000
}

/**
 * World (Glitch) → screen pixels for this street.
 * @param {StreetData} street
 * @param {number} wx
 * @param {number} wy
 */
export function worldToScreen(street, wx, wy) {
  const { l, t } = street.bounds;
  return {
    x: wx - l,
    y: wy - t, // t more negative → smaller y near top; wy=-60, t=-1000 → y=940
  };
}

/**
 * Screen → world
 * @param {StreetData} street
 * @param {number} sx
 * @param {number} sy
 */
export function screenToWorld(street, sx, sy) {
  const { l, t } = street.bounds;
  return { x: sx + l, y: sy + t };
}

/**
 * Convert all platforms to screen-space segments (y down).
 * @param {StreetData} street
 * @returns {{ x1:number,y1:number,x2:number,y2:number,id?:string }[]}
 */
export function platformsScreen(street) {
  return street.platforms.map((p) => {
    const a = worldToScreen(street, p.x1, p.y1);
    const b = worldToScreen(street, p.x2, p.y2);
    // The source line's permeability for the avatar (platform_pc_perm; isStandable,
    // isSolidFromBelow): -1 a floor you can jump up through, 1 an underside or ceiling
    // (solid only from below), 0 soft both ways (an item shelf the avatar walks and
    // falls through), null (the source's <null id="platform_pc_perm"/>) hard both
    // ways. A line with no pc_perm at all (built by hand) is a plain floor.
    const pcPerm = Number.isFinite(p.pc_perm) ? p.pc_perm : p.pc_perm === null ? null : undefined;
    // The same for items (platform_item_perm; isItemSolid): -1 items rest on it, 1 an
    // underside items fall through, 0 soft both ways, null hard both ways.
    const itemPerm = Number.isFinite(p.item_perm) ? p.item_perm : p.item_perm === null ? null : undefined;
    // A winter model house's roof, laid with its street (tools/winter-block.mjs): marked as js/lot-houses.js lotHouseRoofLines marks one.
    const marks = laidRoofMarks(p.id);
    // ensure left→right for queries
    if (a.x <= b.x) {
      return { id: p.id, x1: a.x, y1: a.y, x2: b.x, y2: b.y, pcPerm, itemPerm, ...marks };
    }
    return { id: p.id, x1: b.x, y1: b.y, x2: a.x, y2: a.y, pcPerm, itemPerm, ...marks };
  });
}

/**
 * Build climb walls from the street's source walls and ladders. trunk_ladder
 * decos are art only: the client climbs <ladder> elements (LadderView), and
 * every climbable trunk has one.
 *
 * Wall world coords (Glitch): top y (more negative), height h extends downward
 * so bottom = y + h. See Wall.as getClosestToXY.
 *
 * @param {StreetData} street
 * @returns {Wall[]}
 */
export function climbWallsWorld(street) {
  const out = [];
  for (const w of street.walls || []) {
    if (!w || !Number.isFinite(w.h) || w.h === 0) continue;
    out.push({ ...w, source: w.source || 'xml' });
  }
  // Source ladders (build-street-navigation.mjs): x centre, y bottom, h up
  // (PhysicsQuadtree.insertLadder). Skip any a feature already restored.
  for (const l of street.ladders || []) {
    if (!l || !Number.isFinite(l.h) || l.h <= 0) continue;
    const top = l.y - l.h;
    const covered = out.some((w) => Math.abs(w.x - l.x) < 40 && !(l.y < w.y || top > w.y + w.h));
    if (covered) continue;
    out.push({ id: l.id, x: l.x, y: top, h: l.h, w: l.w || 50, pc_perm: null, item_perm: null, source: 'ladder' });
  }
  return out;
}

/**
 * Climb walls in screen space (y down). Each wall: vertical segment x, yTop..yBot.
 * @param {StreetData} street
 * @returns {{ id?:string, x:number, yTop:number, yBot:number, source?:string }[]}
 */
export function wallsScreen(street) {
  return climbWallsWorld(street).map((w) => {
    const top = worldToScreen(street, w.x, w.y);
    const bot = worldToScreen(street, w.x, w.y + w.h);
    return {
      id: w.id,
      x: top.x,
      yTop: Math.min(top.y, bot.y),
      yBot: Math.max(top.y, bot.y),
      source: w.source,
    };
  });
}

/**
 * How far over the feet a ladder's bottom may hang and still be grabbed (#396). Glitch got on a
 * ladder when the avatar's hit box touched its LadderView (MiddleGroundRenderer.as glowRenderer
 * hitTestObject); the box is 123 tall and sits 10 under the feet (AbstractAvatarView.as 141-148,
 * hit_box_height 123, hit_box_offset_y 10), so it reaches 113 px above them.
 */
export const LADDER_GRAB_BELOW = 113;

/**
 * Find a climbable wall near player feet (screen coords).
 * @param {{ x:number, yTop:number, yBot:number, id?:string }[]} walls
 * @param {number} px
 * @param {number} py feet y
 * @param {number} [xTol=36]
 * @returns {{ wall: object, x:number, yTop:number, yBot:number }|null}
 */
export function findClimbWallNear(walls, px, py, xTol = 36) {
  let best = null;
  let bestD = xTol;
  for (const w of walls || []) {
    // Vertical slack: grab from slightly above the top, or with the feet up to
    // LADDER_GRAB_BELOW under the base (Glitch's hit box)
    if (py < w.yTop - 28 || py > w.yBot + LADDER_GRAB_BELOW) continue;
    const d = Math.abs(px - w.x);
    if (d <= bestD) {
      bestD = d;
      best = w;
    }
  }
  if (!best) return null;
  return { wall: best, x: best.x, yTop: best.yTop, yBot: best.yBot };
}

/** @type {WeakMap<object, { sig: string, list: object[] }>} */
const barrierCache = new WeakMap();

/**
 * The source <walls> (build-street-navigation.mjs `barriers`) as screen-space
 * vertical colliders: { x, yTop, yBot, fromLeft, fromRight } where fromLeft
 * means solid to an avatar walking right into it (Wall.as pc_solid_from_left:
 * pc_perm null or -1), fromRight the reverse (null or 1). pc_perm 0 is open.
 * @param {StreetData} street
 */
const EMPTY_BARRIERS = Object.freeze([]);

export function barriersScreen(street) {
  if (!street || typeof street !== 'object') return EMPTY_BARRIERS;
  const raw = street.barriers;
  if (!raw || raw.length === 0) return EMPTY_BARRIERS;
  // Location events, quest rooms, and placed furniture barriers (#1346) update walls at runtime.
  const cached = barrierCache.get(street);
  if (cached && cached.raw === raw && cached.snap.length === raw.length) {
    let same = true;
    for (let i = 0; i < raw.length; i += 1) {
      const w = raw[i];
      const s = cached.snap[i];
      if (!w || s.x !== w.x || s.y !== w.y || s.h !== w.h || s.pc_perm !== w.pc_perm) { same = false; break; }
    }
    if (same) return cached.list;
  }
  const snap = new Array(raw.length);
  const out = [];
  for (let i = 0; i < raw.length; i += 1) {
    const w = raw[i];
    snap[i] = w ? { x: w.x, y: w.y, h: w.h, pc_perm: w.pc_perm } : { x: NaN, y: NaN, h: NaN, pc_perm: undefined };
    if (!w || !Number.isFinite(w.h) || w.h === 0 || w.pc_perm === 0) continue;
    const top = worldToScreen(street, w.x, w.y);
    const bot = worldToScreen(street, w.x, w.y + w.h);
    out.push({
      id: w.id,
      x: top.x,
      yTop: Math.min(top.y, bot.y),
      yBot: Math.max(top.y, bot.y),
      fromLeft: w.pc_perm !== 1,
      fromRight: w.pc_perm !== -1,
    });
  }
  barrierCache.set(street, { raw, snap, list: out });
  return out;
}

/**
 * Horizontal move from prevX to nextX for an avatar whose body spans
 * feetY - bodyH .. feetY, stopped at the first solid barrier it would cross.
 * `streetTop`: the highest the feet can go (avatar-step.js streetTopBottom), when the caller holds them there.
 * @param {ReturnType<typeof barriersScreen>} barriers
 * @returns {number} the allowed x
 */
export function blockBarrierCrossing(barriers, prevX, nextX, feetY, bodyH = 80, prevFeetY = feetY, streetTop = -Infinity) {
  if (!barriers?.length || prevX === nextX) return nextX;
  let allowed = nextX;
  for (const w of barriers) {
    // The feet where the move passes the wall (`prevFeetY`, #1019: the feet at the end of a move
    // that rose past a wall's top while crossing it had cleared it, so a body rising up a tube's
    // wall went round its top corner into the rock under the line that carries on from it).
    const t = (w.x - prevX) / (nextX - prevX);
    const y = t > 0 && t < 1 ? prevFeetY + (feetY - prevFeetY) * t : feetY;
    // #1611: a wall whose top is within the 4 px step of the street's top (`streetTop`, the highest
    // the feet go) has no way over it: feet held at the street's top are no feet on its top.
    const yTop = w.yTop <= streetTop + 4 ? -Infinity : w.yTop;
    // Overlap of more than a few pixels: a wall ending at the floor line or
    // just above the head (an underside the head is pressed against) does not block.
    if (Math.min(y - 4, w.yBot) - Math.max(y - bodyH + 1, yTop) <= 0) continue;
    // #1611: a move that ends on the wall's line is held 1 px off it, as one past it is, so no walk
    // puts a body on the line. One already there (a placement) is held on it: which side it is on is
    // not known, and holding it 1 px off the side the move leaves sent it out of the lobby.
    if (nextX > prevX && w.fromLeft && prevX <= w.x && allowed >= w.x) allowed = prevX === w.x ? w.x : w.x - 1;
    else if (nextX < prevX && w.fromRight && prevX >= w.x && allowed <= w.x) allowed = prevX === w.x ? w.x : w.x + 1;
  }
  return allowed;
}

/** The tsid without its G/L prefix (the same street under either). */
const tsidBody = (tsid) => String(tsid || '').slice(1);

/**
 * Signposts as the client shows them (SignpostView.render): hidden connects
 * are dropped, and a post with no visible connect is not shown at all.
 *
 * With `hereTsid` (the street the posts stand on), an arm back to that street
 * goes too when the post has other arms. Only the tower lifts list their own
 * street among others (the lobby XML's lift, e.g. GA5134UPLRU29OH
 * signpost_1336673011493 `exit`, names the lobby; every floor's lift lists
 * every floor); the party spaces' one-arm posts keep theirs. The client
 * drew a lift as its deco, not arms, and its Vator Corp panel greyed out the
 * button for where you stand (LocationSelectorDialog.as showElevator,
 * bt_disabled); ordinary posts never point at their own street. Here the
 * lift's choices are arms, so the arm for here is left off (player report 35).
 * @param {object[]} signposts
 * @param {string} [hereTsid]
 */
export function navigableSignposts(signposts, hereTsid = '') {
  const out = [];
  const here = tsidBody(hereTsid);
  for (const sign of signposts || []) {
    let connects = (sign?.connects || []).filter((c) => c && !c.hidden);
    if (here) {
      const away = connects.filter((c) => tsidBody(c.tsid) !== here);
      if (away.length) connects = away;
    }
    if (!connects.length) continue;
    out.push(connects.length === (sign.connects || []).length ? sign : { ...sign, connects });
  }
  return out;
}

/**
 * /stuck's spot when nothing arrived this visit (a load, a return, a resurrection): the street's
 * own way in nearest `x` (screen space) that you can leave by. A signpost counts when the client
 * shows it (navigableSignposts) and one of its arms leads to a street whose road is open; a door
 * when it is shown, unlocked and its street open. `closed` holds the streets still being built
 * (street-jobs-feature closedRoads, either tsid prefix). With no such way, the nearest shown one.
 * Wintry Place (Austin 2026-11-07): from the slot right of its ice blocks the nearest post was
 * signpost_1, on the top ledge, whose only arm leads to Newcot Close, still being built; the way
 * out is signpost_2 on the floor. Signposts are world space, doors screen space
 * (build-street-navigation.mjs). A door with a `stand` spot (screen space) puts you there instead of
 * at its foot: a subway station's steps, whose foot is under the walking line that climbs them (#385).
 * @returns {{ x:number, y:number, open:boolean }|null}
 */
export function stuckWay(street, x, closed = []) {
  if (!street) return null;
  const shut = new Set((closed || []).map((t) => String(t || '').slice(1)));
  const isOpen = (tsid) => !shut.has(String(tsid || '').slice(1));
  const ways = [];
  for (const post of navigableSignposts(street.signposts || [], street.tsid)) {
    if (!Number.isFinite(Number(post?.x)) || !Number.isFinite(Number(post?.y))) continue;
    const at = worldToScreen(street, Number(post.x), Number(post.y));
    ways.push({ x: at.x, y: at.y, open: (post.connects || []).some((c) => isOpen(c?.tsid)) });
  }
  for (const door of street.doors || []) {
    if (!door || door.hidden || !Number.isFinite(Number(door.x)) || !Number.isFinite(Number(door.y))) continue;
    const stand = Number.isFinite(Number(door.stand?.x)) && Number.isFinite(Number(door.stand?.y)) ? door.stand : door;
    ways.push({ x: Number(stand.x), y: Number(stand.y), open: !door.is_locked && Boolean(door.connect?.tsid) && isOpen(door.connect.tsid) });
  }
  const nearest = (list) => list.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0] || null;
  return nearest(ways.filter((w) => w.open)) || nearest(ways);
}

/**
 * Platform y at world/screen x via linear interpolation, or null if off segment.
 * @param {{ x1:number,y1:number,x2:number,y2:number }} p  screen-space
 * @param {number} x
 * @param {number} [margin=4]
 */
export function platformYAt(p, x, margin = 4) {
  const minX = Math.min(p.x1, p.x2) - margin;
  const maxX = Math.max(p.x1, p.x2) + margin;
  if (x < minX || x > maxX) return null;
  const dx = p.x2 - p.x1;
  if (Math.abs(dx) < 1e-6) return (p.y1 + p.y2) / 2;
  const t = (x - p.x1) / dx;
  return p.y1 + t * (p.y2 - p.y1);
}

/**
 * A line's end cut off by a wall: `x` lies just past the end (within `reach`, the floor
 * resolve's slack beyond a line) and a wall stands from the end's x to x whose foot is the
 * end (its bottom within 2 px of the end's height, rising at least 40 px over it). The line is
 * the underside of the rock the wall faces, as at Organish Chute's divider tip (report #390:
 * plat_1352148177034 ends at x 2524 under wall_1352148176866, and the 4 px slack seated a
 * falling avatar on the tip beside the wall). The client had no slack (AvatarPhysicsHandler.as
 * floor test `x >= line.x1 && x <= line.x2`). `walls` are barriersScreen rows.
 */
export function lineEndWalled(p, x, walls, reach = 8) {
  if (!walls?.length) return false;
  const lo = Math.min(p.x1, p.x2);
  const hi = Math.max(p.x1, p.x2);
  if ((x >= lo && x <= hi) || x < lo - reach || x > hi + reach) return false;
  const left = x < lo;
  const ex = left ? lo : hi;
  const ey = (p.x1 <= p.x2) === left ? p.y1 : p.y2;
  for (const w of walls) {
    if (Math.abs(w.yBot - ey) > 2 || w.yTop > ey - 40) continue;
    if (left ? w.x <= ex + 0.5 && w.x > x : w.x >= ex - 0.5 && w.x < x) return true;
  }
  return false;
}

/**
 * Ground for a walking NPC: the nearest platform at or below its feet, allowing
 * only a gentle `maxRise` step up, so steep slopes and branches overhead are
 * never climbed. Falls back to the lowest platform at x, or null when none.
 * @param {{ x1:number,y1:number,x2:number,y2:number }[]} platforms  screen-space
 * @param {number} x
 * @param {number} feetY
 * @param {number} [maxRise=6]
 * @param {(p:object) => boolean} [solid=isStandable] the line rule: isStandable for
 *   the avatar and its stand-ins, isItemSolid for a creature that is an item
 * @returns {{ y:number, platform:object }|null}
 */
export function groundBeneath(platforms, x, feetY, maxRise = 6, solid = isStandable) {
  let below = null;
  let lowest = null;
  for (const p of platforms || []) {
    if (!solid(p)) continue;
    const y = platformYAt(p, x, 0);
    if (y == null) continue;
    if (y >= feetY - maxRise && (!below || y < below.y)) below = { y, platform: p };
    if (!lowest || y > lowest.y) lowest = { y, platform: p };
  }
  return below || lowest;
}

/**
 * A line the avatar can stand on: the client's pc_solid_from_top (PlatformLine.as
 * 341-343, `!(platform_pc_perm == 1 || platform_pc_perm == 0)`). The source's
 * platform_pc_perm (GSJS geo_modify_plat_pc_perms): -1 solid from the top only (a
 * floor you can jump up through), 1 solid from the bottom only (an underside or
 * ceiling: a rising head stops under it, a falling avatar drops through it), 0 soft
 * both ways, null hard both ways. A pc_perm 0 line is no collider for the avatar
 * at all (AvatarPhysicsHandler.as 955-957, "not a collider for pcs at all, pass
 * through"): mostly item shelves (platform_item_perm -1), where items rest and
 * players walk through. Items go by item_perm instead (isItemSolid). A location
 * event that switches
 * a line on sets its pcPerm (location-events-feature setPlatform), and then it
 * stands. `pcPerm` comes from platformsScreen (raw street lines carry pc_perm);
 * lines built by hand (scene floors) carry neither and stay standable.
 */
export function isStandable(p) {
  const perm = p?.pcPerm !== undefined ? p.pcPerm : p?.pc_perm;
  return perm !== 1 && perm !== 0;
}

/**
 * A line an item rests on: the client's item_solid_from_top (PlatformLine.as
 * 349-351, `!(platform_item_perm == 1 || platform_item_perm == 0)`), the filter of
 * getPlatsSolidFromTopForItems (PlatformLine.as 127), which the client uses for
 * where items sit. In the original every creature, rock, tree, quoin and dropped
 * thing on a street is an item. The source's platform_item_perm: -1 solid from the
 * top only (items rest on it), 1 solid from the bottom only (an underside or
 * ceiling, 2,047 lines, nearly all pc_perm 1 too), 0 soft both ways, null hard both
 * ways. Most lines agree with pc_perm; where they differ, a shelf (pc_perm 0,
 * item_perm -1) holds items the avatar walks through, and Odena Odes' cave line
 * (pc_perm 0, item_perm 1) holds neither. A location event can set it
 * (location-events-feature setPlatform, GSJS inc_events.js). `itemPerm` comes from
 * platformsScreen (raw street lines carry item_perm). Every archived line has one.
 * A line the remake drew by hand with a pc_perm but no item_perm (the rebuilt
 * streets, 38 of them) takes its pc_perm, as Tiny Speck's editor drew new lines
 * (LocoDecoSWFBridge.as 2732-2739: item perm set with the pc perm, -1 for a floor,
 * 1 for a roof); a line with neither (a scene floor) is solid, as an unset perm is
 * in the client.
 */
export function isItemSolid(p) {
  let perm = p?.itemPerm !== undefined ? p.itemPerm : p?.item_perm;
  if (perm === undefined) perm = p?.pcPerm !== undefined ? p.pcPerm : p?.pc_perm;
  return perm !== 1 && perm !== 0;
}

/**
 * A line for something placed where the avatar goes to use it (a tree, rock,
 * quoin, garden, shrine, vendor, street furniture): the original's editors set
 * those by hand (GSJS obey_physics false), on floors the player stands on, so the
 * remake's stand-in placements need a line that both holds items (isItemSolid)
 * and is a floor for the avatar (isStandable).
 */
export function isItemFloor(p) {
  return isStandable(p) && isItemSolid(p);
}

/**
 * A line that stops a rising head: the source's pc_perm 1, and null, hard both
 * ways (PlatformLine.as pc_solid_from_bottom 345-347: only -1 and 0 let a head
 * through). Tiny Speck drew null lines over tunnels and tubes, so a jump inside
 * Flipside's swiss pipe stops at its roof (Austin 2026-10-29). 82 lines on 21
 * streets; a hand-built line (no pc_perm) never does.
 */
export function isSolidFromBelow(p) {
  const perm = p?.pcPerm !== undefined ? p.pcPerm : p?.pc_perm;
  return perm === 1 || perm === null;
}

/**
 * The 2012 client's head collider at an avatar scale (the street's pc_scale).
 * AvatarPhysicsHandler keeps two 15 px circles (ColliderAvatar): the foot circle
 * sits on the feet (footCircle.y = pc.y - 15) and the head circle calcCircleGap
 * above it, avatarViewBounds.height - 40 x pc_scale - 30, with the view bounds
 * 150 x pc_scale tall (AbstractAvatarView.rescale): 80 px at scale 1. A head hits
 * a platform line (radius 1) when its circle comes within 16 px of it, so the
 * head reaches 110 x scale + 1 px over the feet (111 at scale 1), not the 80 px
 * circle gap. `centre` is the head circle's height over the feet: the client
 * tests a line against the head only while that centre is under it.
 * @param {number} [scale=1]
 * @returns {{ centre:number, reach:number }}
 */
export function avatarHeadReach(scale = 1) {
  const s = scale > 0 ? scale : 1;
  const gap = Math.max(0, 150 * s - 40 * s - 30);
  const centre = 15 + gap;
  return { centre, reach: centre + 15 + 1 };
}

/** Another line solid from below that ends where this one does (a roof drawn as joined lines). */
function joinedAt(platforms, p, ex, ey) {
  for (const q of platforms) {
    if (q === p || !isSolidFromBelow(q)) continue;
    if ((Math.abs(q.x1 - ex) <= 1 && Math.abs(q.y1 - ey) <= 1) || (Math.abs(q.x2 - ex) <= 1 && Math.abs(q.y2 - ey) <= 1)) return true;
  }
  return false;
}

/**
 * A wall at this line end that reaches up to it (a ceiling running into a room's end wall) or
 * passes it (#1611: the Hakusan Heaps Towers lobby's ceiling ends on a wall that carries on up to
 * the street's top, and a head pressed into that corner went up through the end).
 */
function wallTopAt(walls, ex, ey) {
  for (const w of walls || []) {
    if (Math.abs(w.x - ex) <= 1 && w.yTop <= ey + 2 && w.yBot >= ey - 2) return true;
  }
  return false;
}

/**
 * The avatar's head moving up from prevFeetY to feetY that crosses a line solid
 * from below stops under it (AvatarPhysicsHandler: the client tests the head
 * circle against pc_solid_from_bottom lines). `head` is avatarHeadReach(scale)
 * (a number is both reach and centre). Returns the clamped feet y (line +
 * reach, never lower than prevFeetY), or null when clear.
 * Lines whose ends are within `inset` px of x are skipped, so brushing an
 * underside's end does not catch the avatar beside it; an end joined to another
 * such line is no end (Flipside's pipe roof is two lines meeting at x 1401), nor
 * is an end on a wall (`walls`, barriersScreen rows): a ceiling meeting the
 * end wall of a room, at its top or partway up it (#1611). A wall holds the avatar 1 px off its face, inside the inset,
 * so a jump pressed into that corner went up past the ceiling and out over the
 * wall (report #296, the Jethimadh Tower's corridor ends); the client's 15 px head
 * circle met the line there (AvatarPhysicsHandler).
 * @param {{ x1:number,y1:number,x2:number,y2:number,pcPerm?:number|null }[]} platforms  screen-space
 * @param {number} prevX
 * @param {number} prevFeetY
 * @param {number} x
 * @param {number} feetY
 * @param {{ centre:number, reach:number }|number} [head]
 * @param {number} [inset=2]
 * @param {{ x:number, yTop:number }[]} [walls]
 */
export function headCeiling(platforms, prevX, prevFeetY, x, feetY, head = avatarHeadReach(1), inset = 2, walls = []) {
  if (!(feetY < prevFeetY)) return null;
  const { reach, centre } = typeof head === 'number' ? { reach: head, centre: head } : head;
  const top = feetY - reach;
  const prevCentre = prevFeetY - centre;
  const lines = platforms || [];
  let best = null;
  for (const p of lines) {
    if (!isSolidFromBelow(p)) continue;
    let y = platformYAt(p, x, -inset);
    if (y == null) {
      y = platformYAt(p, x, 0);
      if (y == null) continue;
      const [ex, ey] = Math.abs(x - p.x1) <= Math.abs(x - p.x2) ? [p.x1, p.y1] : [p.x2, p.y2];
      if (!joinedAt(lines, p, ex, ey) && !wallTopAt(walls, ex, ey)) continue;
    }
    const before = platformYAt(p, prevX, 0) ?? y;
    // Crossed it this frame: the head circle was under the line, now the head is over it.
    if (prevCentre >= before - 1 && top < y && (best == null || y > best)) best = y;
  }
  return best == null ? null : Math.min(best + reach, prevFeetY);
}

/**
 * #1019: a steep side, a platform line at least STEEP_SIDE_RISE times as tall as it is wide: every
 * such underside (pc_perm 1 or null), and a floor line (pc_perm -1) STEEP_SIDE_MIN_LEN long or more
 * (210 lines on 17 streets, 188 of them the gut tubes' and Shim Shiri's sides). Glitch had no slope
 * limit: its solver tests the foot and head circles against every line at any angle
 * (AvatarPhysicsHandler.as solver 897-1126) and takes the part of the move into a line away
 * (CONFIG::BOUNCE 1.0, velAP 0 at 1091), so a steep line stops the avatar from its solid side and
 * it only creeps along it. The remake reads lines as floor heights (resolveGround) and ceilings
 * (headCeiling), which hold a gentle slope but let a move across a steep one through. A shorter
 * steep floor line is a step in a floor (17 to 59 px tall, on about 100 streets) that the floor
 * reading walks up as before; a gut tube's zigzag wall has short undersides too (15), and a floor
 * never is one. A vertical line (dx 0) is no collider in Glitch (ColliderLine.recalc: isWall, with
 * no wall perms) and is left out.
 */
export const STEEP_SIDE_RISE = 2;
export const STEEP_SIDE_MIN_LEN = 60;

/**
 * Whether a line is a steep side (see STEEP_SIDE_RISE) the avatar collides with from at least one side.
 * `steps`: a short steep floor line is a side too (#1019, gravity turned over on a gut street: nothing
 * walks up a step upside down, and Glitch's foot circle met every pc_solid_from_top line at any length,
 * AvatarPhysicsHandler.as 957-959, so it is a side again, as in Glitch).
 */
export function isSteepSide(p, { steps = false } = {}) {
  const dx = Math.abs(p.x2 - p.x1);
  const dy = Math.abs(p.y2 - p.y1);
  if (!(dx > 0) || dy < STEEP_SIDE_RISE * dx) return false;
  return isSolidFromBelow(p) || (isStandable(p) && (steps || Math.hypot(dx, dy) >= STEEP_SIDE_MIN_LEN));
}

/** @type {WeakMap<object[], { n:number, list:object[] }>} */
const steepCache = new WeakMap();
/**
 * The lines among `platforms` steep enough to be sides, cached per array and its length (game.js
 * splices a street's lines in place); isSteepSide reads the perm each step (events change it).
 */
function steepSides(platforms) {
  const hit = steepCache.get(platforms);
  if (hit && hit.n === platforms.length) return hit.list;
  const list = platforms.filter((p) => {
    const dx = Math.abs(p.x2 - p.x1);
    return dx > 0 && Math.abs(p.y2 - p.y1) >= STEEP_SIDE_RISE * dx;
  });
  steepCache.set(platforms, { n: platforms.length, list });
  return list;
}

/** Signed distance of (x, y) from the line (screen space, x1 < x2): under 0 above it, over 0 below (Glitch's `side`). */
function lineSide(p, x, y) {
  const dx = p.x2 - p.x1;
  const dy = p.y2 - p.y1;
  return (dx * (y - p.y1) - dy * (x - p.x1)) / Math.hypot(dx, dy);
}

/** A point this close to a line's far side still counts as on it (rounding after a slide along it). */
const SIDE_TOL = 0.5;
/** A point within this of a line is on it (the floor reading and a slide leave rounding either side). */
const ON_LINE = 1e-6;

/**
 * One point's move from (x0, y0) to (x1, y1) against the steep sides: a line solid from the top
 * stops a point coming from above it, one solid from below a point coming from under it (pc_perm -1
 * and 1 stay one-way, null is solid both ways). The first side the move crosses within the line's
 * length stops it there, and the rest of the move goes on along that line (Glitch's response: the
 * part into the line is taken away, the part along it kept, AvatarPhysicsHandler.as 1078-1101),
 * checked again up to three times for a corner. Returns the point's end, the line it slid on and
 * whether it met that line from below (`under`), or null when nothing stood in the way.
 */
function slideOnSides(lines, x0, y0, x1, y1, steps = false, only = null, corners = null) {
  let hitLine = null;
  let under = false;
  for (let pass = 0; pass < 3; pass++) {
    let best = null;
    for (const p of lines) {
      if (p === hitLine || !(only ? only(p) : isSteepSide(p, { steps }))) continue;
      const a0 = lineSide(p, x0, y0);
      const a1 = lineSide(p, x1, y1);
      // From above (on it, or within SIDE_TOL under it) to under it, or from below to above; a
      // point that ends on the line (a floor put the feet there) has not crossed it.
      let sign = 0;
      if (isStandable(p) && a0 <= SIDE_TOL && a1 > ON_LINE && a1 > a0) sign = -1;
      else if (isSolidFromBelow(p) && a0 >= -SIDE_TOL && a1 < -ON_LINE && a1 < a0) sign = 1;
      if (!sign) continue;
      const s0 = a0 * sign;
      const s1 = a1 * sign;
      const t = Math.max(0, Math.min(1, s0 > 0 ? s0 / (s0 - s1) : 0));
      const ix = x0 + (x1 - x0) * t;
      const iy = y0 + (y1 - y0) * t;
      const lx = p.x2 - p.x1;
      const ly = p.y2 - p.y1;
      const u = ((ix - p.x1) * lx + (iy - p.y1) * ly) / (lx * lx + ly * ly);
      if (u < 0 || u > 1) continue; // past an end: the move goes round it, as the circle did
      if (!best || t < best.t) best = { p, t, ix, iy, lx, ly, under: sign > 0 };
    }
    if (!best) break;
    // Back onto the line where the move met it (a point SIDE_TOL past it is put back on it), then
    // the rest of the move along the line.
    const { p, ix, iy, lx, ly } = best;
    const len2 = lx * lx + ly * ly;
    const along = ((x1 - ix) * lx + (y1 - iy) * ly) / len2;
    const u0 = ((ix - p.x1) * lx + (iy - p.y1) * ly) / len2;
    x0 = p.x1 + u0 * lx;
    y0 = p.y1 + u0 * ly;
    // `corners` (every line, gravity turned over): a slide stops at an end another line joins, the
    // corner of a tube's zigzag wall, where it went on along the line past the corner into the rock
    // (Duodenal Browns' right bend); the next move meets the other line there.
    let u1 = u0 + along;
    if (corners && u1 > 1 && joinedEnd(corners, p, p.x2, p.y2)) u1 = 1;
    else if (corners && u1 < 0 && joinedEnd(corners, p, p.x1, p.y1)) u1 = 0;
    x1 = p.x1 + u1 * lx;
    y1 = p.y1 + u1 * ly;
    hitLine = p;
    under = under || best.under;
  }
  return hitLine ? { x: x1, y: y1, line: hitLine, under } : null;
}

/**
 * #1019: the avatar's move from (prevX, prevFeetY) to (x, feetY) against the steep sides
 * (isSteepSide), at the feet and at the head (its circle's centre, `head.centre` over the feet):
 * neither crosses a steep side from its solid side, and the move goes on along the line instead,
 * so walking into a tube's side creeps up it as in Glitch and coasting into it slides.
 * Glitch tested its foot circle against a line solid from the top and its head circle against one
 * solid from below (solver 931-955, 1013-1031): a floor's or a ceiling's own circle. On a steep
 * side that let the head through a -1 side and the feet through a 1 side, so a gut tube's zigzag
 * wall leaked at its notches and under flipped gravity (scratchpad port of the solver, #1019
 * trace); here both points meet every steep side, from the side its pc_perm makes solid.
 * `grounded`: the feet stood on a floor at the frame's start; their gravity is not a push into a
 * steep side they stand on (the client's floor sets vy -0.01, updateAvatarVelocities 415-418).
 * `steps`: short steep floor lines are sides too (isSteepSide; gravity turned over). `headSkip`:
 * lines the head does not meet as sides (a pinned head follows a steep ceiling instead).
 * Returns the allowed { x, y } feet and `ceiling` (a point met a side from below, the client's
 * hasHitCeiling, 1067-1071), or null when no steep side is in the way.
 * @param {{ x1:number,y1:number,x2:number,y2:number,pcPerm?:number|null }[]} platforms  screen-space
 * @param {{ centre:number }|number} [head]
 */
export function blockSteepSides(platforms, prevX, prevFeetY, x, feetY, head = avatarHeadReach(1), { grounded = false, steps = false, headSkip = null } = {}) {
  if (!platforms?.length || (prevX === x && prevFeetY === feetY)) return null;
  const lines = steepSides(platforms);
  if (!lines.length) return null;
  const centre = typeof head === 'number' ? head : head.centre;
  // Gravity turned over (`steps`), a slide stops at a corner (slideOnSides `corners`).
  const corners = steps ? platforms : null;
  let feet = slideOnSides(lines, prevX, prevFeetY, x, feetY, steps, null, corners);
  if (feet && !feet.under && grounded && feetY > prevFeetY) {
    // Standing on it: only the walk pushes (gravity's step down would slide the feet down the side).
    feet = slideOnSides(lines, prevX, prevFeetY, x, prevFeetY, steps, null, corners) ?? { x, y: prevFeetY, line: null, under: false };
  }
  const fx = feet ? feet.x : x;
  const fy = feet ? feet.y : feetY;
  const headHit = slideOnSides(lines, prevX, prevFeetY - centre, fx, fy - centre, steps, headOnly(steps, headSkip), corners);
  if (headHit) {
    // The head's slide moves the feet with it; a side the feet now cross stops them where they were.
    if (slideOnSides(lines, prevX, prevFeetY, headHit.x, headHit.y + centre, steps, null, corners)) return { x: prevX, y: prevFeetY, ceiling: true };
    return { x: headHit.x, y: headHit.y + centre, ceiling: headHit.under || Boolean(feet?.under) };
  }
  return feet ? { x: fx, y: fy, ceiling: feet.under } : null;
}

/** Whether another line that is solid some way (pc_perm not 0) has an end at (ex, ey): a corner. */
function joinedEnd(lines, p, ex, ey) {
  for (const q of lines) {
    if (q === p || q.pcPerm === 0) continue;
    if ((Math.abs(q.x1 - ex) <= 1.5 && Math.abs(q.y1 - ey) <= 1.5) || (Math.abs(q.x2 - ex) <= 1.5 && Math.abs(q.y2 - ey) <= 1.5)) return true;
  }
  return false;
}

/** A floor line the feet meet at any slope while gravity is turned over (blockFloorsReversed). */
const reversedFloor = (p) => isStandable(p) && p.x2 !== p.x1;

/**
 * #1019: gravity turned over on a gut street. Nothing stands on a floor upside down, so the floor
 * reading (resolveGround, for falling feet) never meets the feet, and a move that carried them
 * sideways into a sloped floor line went through it (Bilicious Blues' narrow bends: the head held
 * on the roof, the feet slid under the floor). Glitch's foot circle met every line solid from the
 * top at any angle (AvatarPhysicsHandler.as 957-959, 1013-1031): here the feet meet every floor
 * line from above and slide along it, as on the steep sides. Returns the allowed feet { x, y }, or
 * null when no floor is in the way.
 */
export function blockFloorsReversed(platforms, prevX, prevFeetY, x, feetY) {
  if (!platforms?.length || (prevX === x && prevFeetY === feetY)) return null;
  const hit = slideOnSides(platforms, prevX, prevFeetY, x, feetY, false, reversedFloor, platforms);
  return hit ? { x: hit.x, y: hit.y } : null;
}

/** Whether the move (feet (prevX, prevFeetY) to (x, feetY)) takes the feet or the head across a steep side (`steps` as isSteepSide). */
export function steepSideCrossed(platforms, prevX, prevFeetY, x, feetY, head = avatarHeadReach(1), { steps = false, headSkip = null } = {}) {
  if (!platforms?.length || (prevX === x && prevFeetY === feetY)) return false;
  const lines = steepSides(platforms);
  if (!lines.length) return false;
  const centre = typeof head === 'number' ? head : head.centre;
  return slideOnSides(lines, prevX, prevFeetY, x, feetY, steps) != null || slideOnSides(lines, prevX, prevFeetY - centre, x, feetY - centre, steps, headOnly(steps, headSkip)) != null;
}

/** The steep sides the head meets: all of them, less `headSkip` (a ceiling a pinned head follows down its slope). */
function headOnly(steps, headSkip) {
  return headSkip ? (p) => isSteepSide(p, { steps }) && !headSkip(p) : null;
}

/** game.js caps a frame's delta at 2.5 frames (slow or throttled frames). */
export const FRAME_DT_CAP = 2.5;

/**
 * Resolve ground under a feet position (screen coords).
 * Returns the highest platform top the player is standing on / falling onto.
 * A falling avatar moves vy * dt in one frame, up to vy * FRAME_DT_CAP on a slow
 * frame, so a platform it crossed that far above its feet (plus 8 px of slope)
 * still catches it (G97: at ~9 fps a hop on the Stairs' flight 2 fell 21-23 px
 * past the step, beyond the snap, and dropped to flight 1 below).
 * @param {{ x1:number,y1:number,x2:number,y2:number }[]} platforms  screen-space
 * @param {number} feetX
 * @param {number} feetY  current feet y
 * @param {number} [vy=0]
 * @param {number} [snap=12]
 */
export function resolveGroundY(platforms, feetX, feetY, vy = 0, snap = 12) {
  let found = false;
  let bestY = Infinity;
  // Plus a little for the surface's own slope between last frame's x and this one.
  const reach = vy > 0 ? Math.max(snap, vy * FRAME_DT_CAP + 8) : snap;
  for (let i = 0; i < platforms.length; i += 1) {
    const p = platforms[i];
    if (!isStandable(p)) continue;
    const y = platformYAt(p, feetX);
    if (y == null) continue;
    // Only consider platforms at or below feet when falling / standing
    if (vy >= 0 && feetY <= y + reach && feetY >= y - 40) {
      if (y < bestY) {
        bestY = y;
        found = true;
      }
    }
  }
  return found ? bestY : null;
}

export function resolveGround(platforms, feetX, feetY, vy = 0, snap = 12) {
  let best = null;
  let bestY = Infinity;
  // Plus a little for the surface's own slope between last frame's x and this one.
  const reach = vy > 0 ? Math.max(snap, vy * FRAME_DT_CAP + 8) : snap;
  for (let i = 0; i < platforms.length; i += 1) {
    const p = platforms[i];
    if (!isStandable(p)) continue;
    const y = platformYAt(p, feetX);
    if (y == null) continue;
    // Only consider platforms at or below feet when falling / standing
    if (vy >= 0 && feetY <= y + reach && feetY >= y - 40) {
      if (y < bestY) {
        bestY = y;
        best = p;
      }
    }
  }
  if (!best) return null;
  return { y: bestY, platform: best };
}

/**
 * The deck to step onto when a climber holds Up at a ladder's top. A
 * climbing avatar moves upward, so resolveGround would skip every platform;
 * this looks in a band around the feet instead (archived ladders mostly end
 * up to 48 px above their deck, rebuilt rooms at or just below it) and never
 * returns the floor the ladder stands on.
 * @returns {number|null} surface y
 */
export function ladderTopDeck(platforms, feetX, feetY, ladderBottomY) {
  if (!platforms?.length) return null;
  const hit = resolveGround(platforms, feetX, feetY + 56, 0, 104);
  if (!hit) return null;
  const dy = hit.y - feetY;
  if (dy <= -48 || dy >= 96 || hit.y >= ladderBottomY - 8) return null;
  return hit.y;
}

/**
 * Up and down, a signpost is in reach while the avatar's hit box overlaps the
 * post: the client glowed a signpost (and Enter and T took it) only when
 * `_avatarView.hit_target.hitTestObject(renderer.hit_target)`
 * (MiddleGroundRenderer.as glowSignPosts 1164-1180 via glowRenderer 1158-1167),
 * the hit box 123 tall with its bottom 10 px under the feet (AbstractAvatarView.as
 * 139-149) and the post its h tall over its foot (location XML signpost h).
 * POST_REACH_SLACK px more each way: the post's art is drawn wider than its box
 * and a post can stand up to 150 px over a floor on the source streets (Glutton
 * Greens), still in a jump's reach. Across, the remake keeps its looser radius.
 * Player report 33: a post 600 to 3,500 px over the avatar (Northwest Passage,
 * The Other Drop) took Enter and T off the street.
 */
export const POST_REACH_SLACK = 40;
export function signpostReachY(street, signpost, feetY, scale = 1) {
  return postReachY(worldToScreen(street, signpost.x, signpost.y).y, signpost.h, feetY, scale);
}

/** signpostReachY in screen space: the post's foot y and height (200 when unknown). */
export function postReachY(footY, h, feetY, scale = 1) {
  if (!Number.isFinite(feetY) || !Number.isFinite(footY)) return true;
  const s = scale > 0 ? scale : 1;
  const foot = footY;
  const top = foot - (Number(h) > 0 ? Number(h) : 200);
  const boxBottom = feetY + Math.round(10 * s);
  const boxTop = boxBottom - Math.round(123 * s);
  return boxTop < foot + POST_REACH_SLACK && boxBottom > top - POST_REACH_SLACK;
}

/**
 * @param {StreetData} street
 * @param {number} screenX
 * @param {number} [radius=60]
 * @param {number|null} [feetY]  the avatar's feet; when given, a post must also be in reach up
 *   and down (signpostReachY)
 */
export function signpostNear(street, screenX, radius = 120, feetY = null) {
  let best = null;
  let bestD = radius;
  for (const s of street.signposts || []) {
    if (isBuriedSignpost(street, s)) continue;
    if (feetY != null && !signpostReachY(street, s, feetY)) continue;
    const pos = worldToScreen(street, s.x, s.y);
    const d = Math.abs(pos.x - screenX);
    if (d <= bestD) {
      bestD = d;
      best = { signpost: s, screen: pos, distance: d };
    }
  }
  return best;
}

/**
 * Pick a navigable connection from a signpost to a street we have loaded.
 * Prefer connect whose tsid is in available set; map L/G prefix aliases from XML dumps.
 * @param {object} signpost
 * @param {Set<string>|string[]} availableTsids
 */
export function pickConnection(signpost, availableTsids) {
  // Delegate to shared travel module for consistent L/G aliasing
  // (inline mirror so street-model stays usable without circular imports in tests)
  const avail = availableTsids instanceof Set ? availableTsids : new Set(availableTsids);
  const aliases = (tsid) => {
    if (!tsid) return [];
    const out = new Set([tsid]);
    if (tsid.startsWith('L')) out.add('G' + tsid.slice(1));
    if (tsid.startsWith('G')) out.add('L' + tsid.slice(1));
    if (tsid.startsWith('LLI')) out.add('GLI' + tsid.slice(3));
    if (tsid.startsWith('GLI')) out.add('LLI' + tsid.slice(3));
    return [...out];
  };
  const connects = signpost.connects || [];
  for (const c of connects) {
    for (const a of aliases(c.tsid)) {
      if (avail.has(a)) {
        const out = { tsid: a, label: c.label || a, hub_id: c.hub_id };
        if (c.arrive) out.arrive = c.arrive;
        return out;
      }
    }
  }
  return null;
}

/**
 * Widen proximity for signposts (screen space).
 * @param {StreetData} street
 * @param {number} screenX
 * @param {number} [radius=120]
 */
/**
 * A signpost buried under the street's floor stands in for a
 * Collision-triggered Teleporter (items/teleporter.js onPlayerCollision; its
 * target lives in item instance data the location dump doesn't have). The
 * Great Hole to Ix keeps its link to Groddle Ladder at y 150, under the gap in
 * the floor you jump into. Nobody can walk up to one, so it never prompts.
 */
export function isBuriedSignpost(street, signpost) {
  return Number(signpost?.y) > (street?.bounds?.b ?? 0) - 20;
}

/** The hole's rim: the deepest floor beside a buried signpost (screen y), or null. */
export function buriedSignpostRim(street, signpost, reach = 110) {
  const pos = worldToScreen(street, signpost.x, signpost.y);
  let rim = null;
  for (const p of street?.platforms || []) {
    const a = worldToScreen(street, p.x1, p.y1);
    const b = worldToScreen(street, p.x2, p.y2);
    if (Math.max(a.x, b.x) < pos.x - reach - 40 || Math.min(a.x, b.x) > pos.x + reach + 40) continue;
    rim = Math.max(rim ?? -Infinity, a.y, b.y);
  }
  return rim;
}

/**
 * The buried signpost the player has dropped into: within `reach` of it and
 * `depth` below the hole's rim (or near the street's bottom when no floor is beside it).
 */
export function buriedSignpostUnder(street, screenX, screenY, { reach = 110, depth = 60 } = {}) {
  for (const s of street?.signposts || []) {
    if (!isBuriedSignpost(street, s)) continue;
    const pos = worldToScreen(street, s.x, s.y);
    if (Math.abs(pos.x - screenX) > reach) continue;
    const bottom = worldToScreen(street, s.x, street.bounds?.b ?? 0).y;
    const rim = buriedSignpostRim(street, s, reach);
    const trigger = rim == null ? bottom - 80 : Math.min(rim + depth, bottom - 80);
    if (screenY >= trigger) return { signpost: s, screen: pos, rim };
  }
  return null;
}

export function signpostNearWide(street, screenX, radius = 120, feetY = null) {
  return signpostNear(street, screenX, radius, feetY);
}

/**
 * Validate street identity + geometry presence.
 * @param {StreetData} street
 */
export function assertStreetGeometry(street) {
  if (!street?.tsid) throw new Error('street missing tsid');
  if (!street?.label) throw new Error('street missing label');
  if (!street.bounds) throw new Error('street missing bounds');
  if (!Array.isArray(street.platforms) || street.platforms.length < 1) {
    throw new Error(`street ${street.tsid} has no platforms`);
  }
  const decoCount = (street.layers || []).reduce((n, L) => n + (L.decos?.length || 0), 0);
  if (decoCount < 1) throw new Error(`street ${street.tsid} has no decos`);
  return {
    tsid: street.tsid,
    label: street.label,
    platforms: street.platforms.length,
    decos: decoCount,
    layers: (street.layers || []).length,
    signposts: (street.signposts || []).length,
  };
}
