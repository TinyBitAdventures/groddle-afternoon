/**
 * Reach: a thing on another level, behind a floor, is not in reach.
 *
 * The original client (glitch-client, com/tinyspeck/engine) offered Enter and
 * Up only what the avatar touched:
 * - control/engine/PhysicsController.as 636-647: each frame the avatar's
 *   circle (AvatarPhysicsHandler.as 495-498, centred half the avatar's height
 *   over the feet) is tested against each itemstack's circle
 *   (LocationItemstackView.as 824-831 setPhysicsProps, at least 100 x 100);
 * - view/renderer/MiddleGroundRenderer.as 1091-1124 and 1158-1167: of those,
 *   only the ones whose hit_target overlaps the avatar's hit box
 *   (AbstractAvatarView.as 139-149: 66 x 123, 10 px under the feet) glow and
 *   go into _interaction_spV, the set Enter and the chooser use
 *   (LocationInputHandler.as 209-238).
 * The remake's Enter reach is looser (100 px from the feet to the thing's
 * box), so a plant in a cave under the floor you stand on came within reach
 * (bug report, Gentle Island Exit). A thing is out of reach when a platform
 * line lies between the avatar's body and the nearest part of the thing:
 * the floor under your feet when it is below you, the floor it stands on when
 * it is above you. Steps, slopes and ledges you could walk off are not
 * between, so a piggy just above or below a step stays in reach.
 * And a thing the avatar's own hit box touches is always in reach, floor or
 * not, because that touch is the client's whole rule (player report 33: a
 * Piggy sitting a little under the ground line on a hilly street, right
 * beside or under the avatar, said "Could not get close enough").
 *
 * Clicks: with dont_move_for_item_menu on (FlashVarModel.as 210) a click
 * opened the menu at once (LocationInputHandler.as 873-886), and the server
 * then refused a verb over 300 px away (main.js doVerb 2939-2967, "Get
 * closer"), the client walking the avatar over and retrying
 * (TSFrontController.as 435-452, 633 "Could not get close enough :(").
 * The remake has no walk-over, so a click on a thing behind a floor says the
 * client's line instead of opening the menu.
 *
 * Pure geometry, screen space (y down), like street-model.js platformsScreen.
 */

/** The client's line when the avatar could not get to a thing (TSFrontController.as 633). */
export const OUT_OF_REACH_LINE = 'Could not get close enough :(';

/**
 * The client avatar's hit box (AbstractAvatarView.as drawHitBox 139-149): 66 x 123,
 * its bottom 10 px under the feet, all times the avatar's scale.
 */
export const AVATAR_HIT_BOX = Object.freeze({ w: 66, h: 123, below: 10 });

/** The avatar's hit box at feet (x, feetY), screen space. */
export function avatarHitBox(x, feetY, scale = 1) {
  const s = scale > 0 ? scale : 1;
  const half = Math.round(AVATAR_HIT_BOX.w * s) / 2;
  const bottom = feetY + Math.round(AVATAR_HIT_BOX.below * s);
  return { left: x - half, right: x + half, top: bottom - Math.round(AVATAR_HIT_BOX.h * s), bottom };
}

/**
 * G1164: another player's click box is the same hit box (AbstractAvatarView.as drawHitBox: the
 * clickable rect it draws), set on the sprite or container game.js spriteWorldHitBox reads: 66 x 123,
 * its bottom 10 px under the feet, clicked as drawn (no pad). A crowd's old 64 x 172 boxes (to the
 * top of the name plate, padded 8 px) covered a dirt pile's whole top. Where a player and a thing
 * overlap the player still wins, as in Glitch (avatars drew over items; the Enter chooser lists
 * every touched thing, players last).
 */
export function playerClickBox(target, scale = 1) {
  const s = scale > 0 ? scale : 1;
  target._worldHitW = Math.round(AVATAR_HIT_BOX.w * s);
  target._worldHitH = Math.round(AVATAR_HIT_BOX.h * s);
  target._worldHitBelow = Math.round(AVATAR_HIT_BOX.below * s);
  target._worldHitExact = true;
  return target;
}

/** Two boxes overlap (Flash hitTestObject on bounds, MiddleGroundRenderer.as 1161). */
export function boxesTouch(a, b) {
  return Boolean(a && b) && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/**
 * How far up a thing's box the reach line ends: a thing stands on its floor
 * (trees sit 2 px into it, everything else on its measured feet), so the line aims just over that floor.
 */
export const STAND_LIFT = 8;

/**
 * The point of a thing's box nearest the avatar's body, kept STAND_LIFT over
 * the box's bottom (unless the thing is airborne: a flying butterfly stands on
 * nothing).
 * @param {{ left:number, top:number, right:number, bottom:number }} box
 * @param {number} bx  body x
 * @param {number} by  body y
 * @param {{ airborne?: boolean }} [opts]
 */
export function reachPoint(box, bx, by, { airborne = false } = {}) {
  const floorY = airborne ? box.bottom : Math.max(box.top, box.bottom - STAND_LIFT);
  return {
    x: Math.min(Math.max(bx, box.left), box.right),
    y: Math.min(Math.max(by, box.top), floorY),
  };
}

/** A platform line's y at x (no end margin), or null off its ends. */
function lineYAt(p, x) {
  const minX = Math.min(p.x1, p.x2);
  const maxX = Math.max(p.x1, p.x2);
  if (x < minX || x > maxX) return null;
  const dx = p.x2 - p.x1;
  if (Math.abs(dx) < 1e-6) return Math.min(p.y1, p.y2);
  return p.y1 + ((x - p.x1) / dx) * (p.y2 - p.y1);
}

/**
 * The first platform line strictly between (ax, ay) and (bx, by), or null.
 * Lines switched off (pc_perm 0) never separate, nor a line marked `reachOpen` (a house's ceiling
 * and attic floor, #762; a room's furniture and a house's porches and branches, #805). "Strictly": the sight line
 * has to pass from one side of the line to the other by more than `margin`
 * px, so a point on a floor is not behind it.
 * `skip(p)` leaves a line out (behindFloor: the lines through the avatar's own body).
 * @param {{ x1:number,y1:number,x2:number,y2:number,pcPerm?:number|null }[]} platforms
 */
export function floorBetween(platforms, ax, ay, bx, by, margin = 1, skip = null) {
  if (!Array.isArray(platforms) || !platforms.length) return null;
  const vertical = Math.abs(bx - ax) < 0.5;
  const segY = (x) => (vertical ? ay : ay + ((x - ax) / (bx - ax)) * (by - ay));
  for (const p of platforms) {
    if (!p || p.pcPerm === 0) continue;
    // #762: a house's ceiling and attic floor (homes-feature.js shellLines): Glitch's only test for
    // a verb on what lay in the attic was its 300 px reach (main.js doVerb 2939-2967).
    if (p.reachOpen === true) continue;
    if (skip && skip(p)) continue;
    if (vertical) {
      const y = lineYAt(p, ax);
      if (y == null) continue;
      if (y > Math.min(ay, by) + margin && y < Math.max(ay, by) - margin) return p;
      continue;
    }
    const lo = Math.max(Math.min(ax, bx), Math.min(p.x1, p.x2));
    const hi = Math.min(Math.max(ax, bx), Math.max(p.x1, p.x2));
    if (lo > hi) continue;
    const y0 = lineYAt(p, lo);
    const y1 = lineYAt(p, hi);
    if (y0 == null || y1 == null) continue;
    const d0 = segY(lo) - y0;
    const d1 = segY(hi) - y1;
    if ((d0 < -margin && d1 > margin) || (d0 > margin && d1 < -margin)) return p;
  }
  return null;
}

/**
 * Whether a floor separates the avatar from a thing.
 * @param {object[]} platforms  screen-space platform lines
 * @param {{ x:number, y:number }} body  the avatar's body point (feet less half its height)
 * @param {{ left:number, top:number, right:number, bottom:number }|null} box  the thing's box
 * @param {{ x:number, y:number }} [at]  the thing's foot point when it has no box
 * @param {{ airborne?: boolean, feetY?: number, hitBox?: object }} [opts]  feetY: a line
 *   crossing the avatar between its feet and its body point runs through the avatar itself
 *   (a shelf at chest height over a slope), so it is not between the avatar and anything.
 *   hitBox: the avatar's hit box (avatarHitBox); a thing it touches is never behind a floor
 */
export function behindFloor(platforms, body, box, at = null, opts = {}) {
  if (!body || !Array.isArray(platforms) || !platforms.length) return false;
  if (opts.hitBox && box && boxesTouch(opts.hitBox, box)) return false;
  let pt;
  if (box) pt = reachPoint(box, body.x, body.y, opts);
  else if (at) pt = { x: at.x, y: opts.airborne ? at.y : at.y - STAND_LIFT };
  else return false;
  const feetY = Number.isFinite(opts.feetY) ? opts.feetY : null;
  const skip = feetY == null ? null : (p) => {
    const y = lineYAt(p, body.x);
    return y != null && y > body.y && y < feetY - 2;
  };
  return Boolean(floorBetween(platforms, body.x, body.y, pt.x, pt.y, 1, skip));
}

/**
 * ENTERSHELF (Austin 2026-11-13, EZ Cookin'): Enter's reach to a thing at the avatar's height.
 * The client's Enter took what the avatar's hit box touched (MiddleGroundRenderer.as 1158-1167;
 * AbstractAvatarView.as 139-149: 66 x 123, so up to 113 over the feet). A Cheese resting on a
 * counter 100 over the floor sits at head height, and the remake's 100 px from the feet never
 * reached it, while a click took it. So a thing whose box comes down within the hit box's height
 * is as near as it is across (the same 100 px reach sideways); anything higher keeps the distance
 * from the feet, and the caller still drops a thing behind a floor (behindFloor), so a ledge over
 * your head stays out of reach. Infinity when the box is not at the avatar's height.
 * @param {{ left:number, top:number, right:number, bottom:number }} box  the thing's box
 * @param {number} x  the avatar's x
 * @param {number} feetY  the avatar's feet
 * @param {number} headY  the top of the avatar's hit box (avatarHitBox(...).top)
 */
export function bodyReachDistance(box, x, feetY, headY) {
  if (!box || box.bottom < Math.min(headY, feetY) || box.top > feetY) return Infinity;
  return x < box.left ? box.left - x : x > box.right ? x - box.right : 0;
}
