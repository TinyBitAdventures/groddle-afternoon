/**
 * The avatar's movement step, shared by the game (game.js handleInput and physics()) and the
 * level builder's validator (js/builder/reach-graph.js, spec 7.4: "one stepper, shared with the
 * game"). Pure: no Pixi, no DOM. The game keeps its own state (climbing, Paradise courses, menus,
 * the walk animation) and calls these for the walking and airborne avatar; the validator calls
 * the same functions frame by frame to find where a jump lands.
 *
 * Units are px per frame at 60 fps (spec 2.3). A body is { x, y, vx, vy, onGround } with the feet
 * at x, y in screen space (the street's top-left origin, y down).
 */
import { avatarHeadReach, barriersScreen, blockBarrierCrossing, blockFloorsReversed, blockSteepSides, buriedSignpostUnder, steepSideCrossed, headCeiling, isSteepSide, isStandable, lineEndWalled, platformYAt, resolveGroundY, worldToScreen } from './street-model.js?v=baab7932';
import { stickToSlope } from './slope-walk.js?v=39947c78';
import { pinToCeiling } from './gut-gravity.js?v=a4f3939b';

/*
 * The client's normal PhysicsSetting (GSJS config_base.js physics_configs.normal 58-77: gravity
 * 1190, vy_jump -570, vy_max 670, friction_air -0.22, px/s) in the remake's px per frame at 60 fps.
 * The client stepped its physics in fixed 17 ms slices (StageBeacon.as onGameloopTimer 305-310,
 * lie_about_gl on; TSEngineConstants.TARGET_PHYSICS_FRAMERATE 60), so a second is 60 frames.
 */
/** Gravity per frame (x the street's gravity multiplier): 1190 px/s^2. */
export const GRAVITY = 1190 / 3600;
/** Jump launch speed (x the jump multiplier): vy_jump -570 px/s, High Jumper II (jump_2, vy_jump 1). */
export const JUMP_SPEED = -570 / 60;
/** Walk speed per frame (264 px/s; Walk Speed II is 0.8268 x vx_max 335 = 277 px/s). */
export const WALK_MAX = 4.4;
/** Floor acceleration per frame (the remake's walk: full speed in 8 frames). */
export const FLOOR_ACCEL = 0.58;
/**
 * #987, the client's air control (AvatarPhysicsHandler.as increaseVXAccel 312-316,
 * updateAvatarVelocities 350-366): while Left or Right is held, vx_accel_perc rises by
 * vx_accel_add_in_air 0.22 a second in the air (vx_accel_add_in_floor 0.3 on the floor), capped at
 * 1, and every 17 ms step adds vx_max x vx_accel_perc to vx. A 120 ms tap reaches about 30 px/s;
 * full speed takes 23 steps (0.38 s).
 */
export const AIR_ACCEL_ADD = 0.22;
export const FLOOR_ACCEL_ADD = 0.3;
/**
 * friction_thresh 80 px/s, per frame: with no key held, a vx slower than this is stopped dead
 * (AvatarPhysicsHandler.as 385-392), so a tap in the air stops on release. Not scaled by vx_max
 * (the walk-speed cards change vx_max only); a street's own friction_thresh scales it.
 */
export const FRICTION_THRESH = 80 / 60;
/** Off a ladder sideways: vx_off_ladder 300 of vx_max 335, with a tenth of a jump. */
export const OFF_LADDER_RATIO = 300 / 335;
/** vy_max 670 px/s per frame: the fall speed cap, and the rise cap (x2 while triple jumping). */
export const TERMINAL_VY = 670 / 60;
/** The same cap under its older name (tools/builder/guide.mjs). */
export const STREET_PHYSICS_TERMINAL_VY = TERMINAL_VY;
/**
 * friction_air -0.22: in the air vy gains 0.22 x vy per second (AvatarPhysicsHandler.as
 * updateAvatarVelocities 411-415, `vy += -vy * friction_air * secs`), so a jump rises a little
 * longer and a fall speeds up to the cap. A street's own friction_air replaces it.
 */
export const AIR_FRICTION = -0.22;
/**
 * The remake's own movement before 2026-11-03 (gravity 0.42, launch -9.6, no air friction: a
 * 105 px jump), as multipliers on the frame above. The rebuilt quest rooms were laid out in it
 * (Mental Block's one block never two, the colour rooms' 100 px rises), so their scenes keep it
 * (features/quest-instances-feature.js) until they are laid out again at the client's scale.
 */
export const REMAKE_ROOM_PHYSICS = Object.freeze({ gravity: 0.42 / GRAVITY, jump: 9.6 / -JUMP_SPEED, airFriction: 0 });
/**
 * The most 60 fps frames one game tick stands for: 6 is 10 fps, Pixi's ticker minFPS. Below that
 * the game slows down instead of catching up (a hidden tab or a long stall is dropped, never
 * replayed as a burst of steps that would slow the next tick further).
 */
export const MAX_TICK_FRAMES = 6;

/**
 * PURE: one tick of `frames` (Pixi ticker.deltaTime: 1 at 60 fps, 4 at 15 fps, 0.5 at 120) as
 * equal movement steps of at most one frame each, at most MAX_TICK_FRAMES in all. The avatar is
 * stepped as the client stepped it (17 ms slices, StageBeacon.as TARGET_PHYSICS_FRAMERATE 60)
 * at any frame rate, so a jump is in the air as long at 15 fps as at 120. Until 2026-11-04 the
 * tick was one step capped at 2.5 frames: below 24 fps the world ran in slow motion (a 0.98 s
 * jump took 1.2 s at 20 fps and 1.6 s at 15).
 */
export function frameSteps(frames, max = MAX_TICK_FRAMES) {
  const total = Math.min(Math.max(0, Number(frames) || 0), max);
  if (!(total > 0)) return [];
  const n = Math.max(1, Math.ceil(total - 1e-9));
  return Array.from({ length: n }, () => total / n);
}

/**
 * The avatar's 80 px box at scale 1, for trigger boxes (holes, physics changers). Walls and ceilings
 * meet the head circle (avatarHeadReach, #1090).
 */
export const AVATAR_BODY_H = 80;
/** The street ground resolve's snap (resolveGround's `snap`), as game.js calls it. */
export const GROUND_SNAP = 16;
/** The avatar never goes nearer the street's ends than this. */
export const EDGE_MARGIN = 24;
/**
 * #1219: a wall's end poking no more than this far (px) down into the head a puzzle's ceilings hold
 * is rounded, not met: the 4 px the feet already get (street-model.js blockBarrierCrossing), as
 * Glitch's head circle slid round a segment's end (AvatarPhysicsHandler.as 1033-1037). Tiny Speck's
 * walls end a px or two past the ceiling corner they hang from (Greyving Grays wall_1351638699102,
 * 2 px under plat_1351638699106's end).
 */
export const HOLD_WALL_GRACE = 3;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Neutral street physics (no per-street setting, no buffs). */
export const NORMAL_BUFF = Object.freeze({
  speed: 1, jump: 1, gravity: 1, vyMax: null, accel: 1, airAccel: 1, friction: 1, frictionThresh: 1, airDrag: 0, airFriction: null, jetpack: false, tripleJump: 1,
});

/**
 * Per-street physics (js/features/location-events-feature.js): the host's optional extras with
 * neutral defaults. Source: AvatarPhysicsHandler.as (vy capped at vy_max, x2 upward; friction_air
 * drag; jetpack; multiplier_3_jump).
 */
export function streetPhysicsExtras(extra) {
  return {
    vyMax: Number.isFinite(extra.vyMax) && extra.vyMax > 0 ? extra.vyMax : null,
    accel: extra.accel ?? 1,
    airAccel: extra.airAccel ?? 1,
    friction: extra.friction ?? 1,
    frictionThresh: extra.frictionThresh ?? 1,
    airDrag: extra.airDrag > 0 ? extra.airDrag : 0,
    airFriction: Number.isFinite(extra.airFriction) ? extra.airFriction : null,
    jetpack: extra.jetpack === true,
    tripleJump: extra.tripleJump ?? 1,
  };
}

/** Coasting decay per frame on the floor: the 0.78 rule, scaled by the street's floor friction. */
export function coastDecay(onGround, buff) {
  if (onGround && buff.friction !== 1) return 0.78 ** Math.max(0.05, buff.friction);
  return 0.78;
}

/** config_base.js physics_configs.normal friction_floor (buff.friction is a street's friction_floor over it). */
export const NORMAL_FRICTION_FLOOR = 4.3;
/**
 * #1038: AvatarController.as onRightOrLeftKey 371-385: "default location friction_floor is 4.3; we
 * assume if it is less than 3, then it is icy, so do not reset velocity". Under it a turn-around
 * keeps vx and only starts vx_accel_perc again (triggerResetVelocityXPerc); at or over it the
 * client stopped vx dead (triggerResetVelocityX), which the remake's walk leaves as it is.
 */
export const ICY_FRICTION_FLOOR = 3;

/** #1038: the effective floor friction is icy (Stafli Joli's lake: 4.3 x 0.2 = 0.86). */
export function isIcy(buff) {
  return NORMAL_FRICTION_FLOOR * (buff?.friction ?? 1) < ICY_FRICTION_FLOOR;
}

/** This frame's floor acceleration for a held key (the remake's walk). */
export function steerAccel(buff) {
  return FLOOR_ACCEL * (buff.accel ?? 1);
}

/** Glitch's floor test (AvatarPhysicsHandler.as 314, 395): on a floor with gravity pulling down. */
const onFloor = (onGround, buff) => onGround === true && (buff.gravity ?? 1) > 0;

/**
 * One movement step of Left/Right (`dir` -1, 0 or 1) on `body` ({ vx, onGround, accelPerc }, px per
 * 60 fps frame), `dt` frames long (the game's sub-step, js/avatar-step.js frameSteps). Mutates
 * body.vx and body.accelPerc (the client's vx_accel_perc). `onGround` overrides body.onGround (the
 * jump frame is steered on the floor before the jump leaves it).
 *
 * In the air it is the client's rule (#987; AvatarPhysicsHandler.as updateAvatarVelocities
 * 350-420, boundAvatarVelocities 423-430): a held key builds vx_accel_perc and adds vx_max x it
 * each step; no key puts it back to 0 and stops a vx under friction_thresh dead; friction_air
 * (normal -0.22: vx grows 22% a second; a street's positive friction_air is a drag) works on vx all
 * the time the avatar is airborne; vx is bounded at vx_max every step.
 *
 * On the floor the remake's walk is unchanged (0.58 a frame up to the walk speed, 0.78 a frame
 * coasting); only vx_accel_perc builds there at vx_accel_add_in_floor, so a run carries its
 * percentage into the air as the client's did (it reset only when no key was held).
 *
 * Every rate is per 60 fps frame times `dt` (#987: at 120 and 144 Hz the game steered once per
 * half-frame sub-step with a whole frame's change, twice as fast). The build-up is summed exactly as
 * the client's 17 ms steps sum it, so vx at each 60 fps frame is the same at any frame rate.
 */
export function steerBody(body, dir, buff = NORMAL_BUFF, dt = 1, { onGround = body.onGround } = {}) {
  const max = WALK_MAX * (buff.speed ?? 1);
  const floor = onFloor(onGround, buff);
  const vx = Number(body.vx) || 0;
  // A fresh press of Left or Right (the client's onRightOrLeftKey runs on the key, not each step).
  const pressed = Boolean(dir) && body.steerDir !== dir;
  body.steerDir = dir || 0;
  if (!dir) {
    body.accelPerc = 0;
    body.vx = coastX(vx, floor, buff, dt);
    return body;
  }
  // #1038: on ice a turn-around keeps its speed; the push the other way builds from nothing.
  const icyTurn = isIcy(buff) && vx * dir < 0;
  if (icyTurn && pressed) body.accelPerc = 0;
  const p0 = Math.min(1, Math.max(0, Number(body.accelPerc) || 0));
  if (floor && icyTurn) {
    // The client's floor push (updateAvatarVelocities 344-362): vx_accel_perc rises by
    // vx_accel_add_in_floor a second and each step adds vx_max x it; no floor friction while a key
    // is held. Summed as the air's below. Once vx turns, the remake's walk takes over.
    const rate = (FLOOR_ACCEL_ADD * (buff.accel ?? 1) ** 2) / 60;
    const p1 = Math.min(1, p0 + rate * dt);
    body.accelPerc = p1;
    body.vx = clamp(vx + dir * max * dt * Math.min(1, (p0 + p1 + rate) / 2), -max, max);
    return body;
  }
  if (floor) {
    // buff.accel is the square root of the street's add_in_floor ratio (location-events.js physicsMultipliers).
    body.accelPerc = Math.min(1, p0 + (FLOOR_ACCEL_ADD * (buff.accel ?? 1) ** 2 * dt) / 60);
    const a = steerAccel(buff) * dt;
    body.vx = dir < 0 ? Math.max(vx - a, -max) : Math.min(vx + a, max);
    return body;
  }
  const rate = (AIR_ACCEL_ADD * Math.max(0, buff.airAccel ?? 1)) / 60;
  const p1 = Math.min(1, p0 + rate * dt);
  body.accelPerc = p1;
  // The client's sum over whole steps: at step n vx has gained vx_max x (p_1 + ... + p_n). Over a
  // part step from p0 the same sum is dt x (p0 + p1 + rate) / 2 (exact at dt 1, and for any split).
  const gain = max * dt * Math.min(1, (p0 + p1 + rate) / 2);
  const next = airFrictionX(vx + dir * gain, buff, dt);
  body.vx = clamp(next, -max, max);
  return body;
}

/**
 * vx with no key held (`onGround` the client's floor test): on the floor it coasts down at 0.78 a
 * frame; in the air a vx under friction_thresh stops dead, else it keeps going under friction_air.
 */
export function coastX(vx, onGround, buff, dt = 1) {
  if (!onGround) {
    const thresh = FRICTION_THRESH * (buff.frictionThresh ?? 1);
    if (Math.abs(vx) < thresh) return 0;
    // friction_air -0.22 grows vx, bounded at vx_max every step (boundAvatarVelocities 423-430).
    const max = WALK_MAX * (buff.speed ?? 1);
    return clamp(airFrictionX(vx, buff, dt), -max, max);
  }
  if (isIcy(buff)) {
    // #1038: on ice the client's own floor friction (AvatarPhysicsHandler.as 385-401): under
    // friction_thresh vx stops dead, else `vx += -vx * friction_floor * secs` each 17 ms step
    // (dt frames of it here, so the slide is the same at any frame rate). Stafli Joli's 0.86 glides
    // about 1.9 s; the 0.78 rule below would stop it in under a second.
    const thresh = FRICTION_THRESH * (buff.frictionThresh ?? 1);
    if (Math.abs(vx) < thresh) return 0;
    const k = 1 - (NORMAL_FRICTION_FLOOR * (buff.friction ?? 1)) / 60;
    return k > 0 ? vx * k ** dt : 0;
  }
  const next = vx * coastDecay(onGround, buff) ** dt;
  return Math.abs(next) < 0.05 ? 0 : next;
}

/** friction_air on vx for `dt` frames (`vx += -vx * friction_air * secs`, AvatarPhysicsHandler.as 404-405). */
function airFrictionX(vx, buff, dt) {
  const k = 1 - airFriction(buff) / 60;
  return k > 0 ? vx * k ** dt : 0;
}

/** The air's vertical friction: the street's friction_air (a drag when over 0), else normal -0.22. */
export function airFriction(buff) {
  const drag = buff?.airDrag > 0 ? buff.airDrag : null;
  const own = Number.isFinite(buff?.airFriction) ? buff.airFriction : null;
  if (drag != null && own != null) return Math.max(drag, own);
  return drag ?? own ?? AIR_FRICTION;
}

/**
 * The client's vertical frame in its order (AvatarPhysicsHandler.as updateAvatarVelocities
 * 411-415, then boundAvatarVelocities 433-442): friction_air on vy while airborne, gravity, then
 * vy bounded at vy_max falling and rising, at twice vy_max while a triple jump rises
 * (`triple_jumping`, cleared once vy turns downward, 756-761, or on landing). A swim (jetpack)
 * also bounds vx to vx_max every frame. Mutates `body`.
 */
export function avatarFall(body, buff, dt) {
  if (!body.onGround) body.vy *= Math.max(0, 1 - (airFriction(buff) * dt) / 60);
  body.vy += GRAVITY * (buff.gravity ?? 1) * dt;
  streetPhysicsFreeFall(body, buff, dt);
}

/**
 * PURE: a jump from flat ground at `multiplier` times JUMP_SPEED with these physics (multipliers
 * as NORMAL_BUFF), stepped with avatarFall at whole 60 fps frames as the validator steps it;
 * `triple` lets it rise at twice vy_max. Returns { apex, frames }: how high the feet rise and the
 * frames until they are back at the take-off height. Normal: 142.5 px (the client: 143 at its
 * 17 ms steps) and 59 frames.
 */
export function flatJump(multiplier = 1, buff = NORMAL_BUFF, { triple = false } = {}) {
  const body = { vx: 0, vy: JUMP_SPEED * (buff.jump ?? 1) * multiplier, onGround: false, tripleJumping: triple };
  let y = 0;
  let top = 0;
  let frames = 0;
  for (; frames < 4000; frames += 1) {
    avatarFall(body, buff, 1);
    y += body.vy;
    top = Math.min(top, y);
    if (y >= 0 && body.vy >= 0) break;
  }
  return { apex: -top, frames: frames + 1 };
}

/** PURE: flatJump's apex alone. */
export function jumpApex(multiplier = 1, buff = NORMAL_BUFF, opts = {}) {
  return flatJump(multiplier, buff, opts).apex;
}

/** The jetpack's vx bound and the vy_max cap (the street's vy_max multiplier, else normal). */
export function streetPhysicsFreeFall(body, buff, dt) {
  // A swim (jetpack) bounds vx to vx_max every frame, as boundAvatarVelocities does: a
  // run-up into A Summer's Day's pool no longer carries you across it at walking speed.
  if (buff.jetpack) {
    const vxCap = WALK_MAX * buff.speed;
    body.vx = clamp(body.vx, -vxCap, vxCap);
  }
  const cap = TERMINAL_VY * (buff.vyMax > 0 ? buff.vyMax : 1);
  body.vy = clamp(body.vy, -(body.tripleJumping ? cap * 2 : cap), cap);
  if (body.vy > 0) body.tripleJumping = false;
}

/**
 * The floor under the feet (screen y): the street ground resolve, else the lowest standable line
 * near x (imported streets have seams, so a small gap is bridged), else the street's bottom.
 * The near line is read at x, not at its middle (ticket 98): a sloped flight's middle height made
 * a flat ledge in the air over its low half, and a fall stopped on it.
 * A gap over a buried signpost is a hole to jump into (the Great Hole to Ix): fall, and never get
 * pulled back up onto the rim from below. `fallback` is the floor of a street with no lines.
 */
/** How far under a line the feet may be and still be put on it (a seam or a slope's step). */
export const UNDER_LINE_SLACK = 24;

/**
 * #714: the client's foot circle (ColliderAvatar.as radius 15) still rests on a line's end this far
 * past it, and its feet never come nearer the street's ends than half the avatar's width
 * (AvatarPhysicsHandler.as setAndBoundPositionOnSelf: min_x location.l + round(63 / 2)). Where the
 * 8 px seam bridge finds no line, these decide whether the feet fall to the street's bottom.
 */
export const FOOT_RADIUS = 15;
export const STREET_END_FEET = 32;

/** The street's bottom (location.b) in screen y, or null for a street with no bounds. */
export function streetBottomY(street, px = 0) {
  const b = Number(street?.bounds?.b);
  if (!Number.isFinite(b) || !Number.isFinite(Number(street.bounds.t))) return null;
  return worldToScreen(street, px, b).y;
}

export function avatarGround(platforms, px, py, vy, { street = null, fallback = 0, bottom = null } = {}) {
  // A street that asks for it (puzzles-feature patchStreet, `lineEndsAtWalls`): no floor past a
  // line's end where a wall stands on that end (street-model.js lineEndWalled, report #390).
  if (street?.lineEndsAtWalls && platforms?.length) {
    const walls = barriersScreen(street);
    const kept = platforms.filter((p) => !lineEndWalled(p, px, walls));
    if (kept.length !== platforms.length) platforms = kept;
  }
  if (platforms?.length) {
    const hitY = resolveGroundY(platforms, px, py, vy ?? 0, GROUND_SNAP);
    if (hitY != null) return hitY;
    let best = null;
    let bestY = -Infinity;
    for (const p of platforms) {
      if (!isStandable(p)) continue; // an underside is never the floor (pc_perm 1)
      const minX = Math.min(p.x1, p.x2);
      const maxX = Math.max(p.x1, p.x2);
      if (px < minX - 8 || px > maxX + 8) continue;
      const y = platformYAt(p, Math.min(maxX, Math.max(minX, px)), 0);
      if (y != null && y > bestY) {
        bestY = y;
        best = y;
      }
    }
    const hole = street ? buriedSignpostUnder(street, px, Infinity) : null;
    // The near line is a floor only for feet at it or above it. Feet well under it are under a
    // ledge, not on one (lines are one-way from above, as the client's): ticket 189, walking off
    // the end of Greyving Grays' lower gut over its open shaft lifted the avatar 2,260 px up onto
    // the only line at that x, the gut's upper bend.
    if (best != null && py >= best - 80 && py <= best + UNDER_LINE_SLACK && !(hole && py > best + 24)) return best;
    if (hole) return worldToScreen(street, px, street.bounds?.b ?? 0).y;
    // #854: left of 0 (a scene's open air, stepAvatar worldL) is no street's end: nothing holds the feet there.
    if (best == null && px >= 0) {
      // A line the client's foot circle still touches (FOOT_RADIUS past its end, read where the
      // client's feet could be: never nearer the street's ends than STREET_END_FEET) holds the
      // feet before the bottom does, so a seam or a street's end Glitch walked over is no hole.
      const W = street?.bounds ? Number(street.bounds.r) - Number(street.bounds.l) : NaN;
      const fx = W > 2 * STREET_END_FEET ? Math.min(W - STREET_END_FEET, Math.max(STREET_END_FEET, px)) : px;
      let end = null;
      for (const p of platforms) {
        if (!isStandable(p)) continue;
        const minX = Math.min(p.x1, p.x2);
        const maxX = Math.max(p.x1, p.x2);
        if (fx < minX - FOOT_RADIUS || fx > maxX + FOOT_RADIUS) continue;
        const y = platformYAt(p, Math.min(maxX, Math.max(minX, fx)), 0);
        if (y != null && py >= y - 80 && py <= y + UNDER_LINE_SLACK && (end == null || y > end)) end = y;
      }
      if (end != null) return end;
    }
    // #714: with no line under the feet the street's bottom (location.b) is the floor, as the
    // client's: it bounded the avatar's y there and nowhere else (AvatarPhysicsHandler.as
    // setAndBoundPositionOnSelf 470-480), so open water or a shaft under a street's deepest line
    // is fallen through to the bottom. Before, the deepest line was a floor across every gap
    // (Hetuhila: an invisible floor at y 1362 over 1,000 px of water and 14 quoins).
    // `bottom` (screen y) overrides the street's own; with neither, the deepest line.
    const floor = bottom ?? streetBottomY(street, px);
    return floor ?? platforms.reduce((m, p) => Math.max(m, p.y1, p.y2), 0);
  }
  return fallback;
}

/**
 * One frame of the walking or airborne avatar (game.js physics(), the branch that is neither
 * climbing, a Paradise course nor held by a menu), in the game's order: air friction, gravity
 * and the vy_max cap (avatarFall), the move, the street's ends, a rising head against undersides,
 * steep sides (#1019, street-model.js blockSteepSides), walls, then the floor (with the
 * slope-walk stick). Mutates and returns `body`; `tripleJumping`
 * on it (set by the jump) lets a triple jump rise at twice vy_max.
 *
 * @param {{ x:number, y:number, vx:number, vy:number, onGround?:boolean }} body
 * @param {{ dt?:number, buff?:object, platforms:object[], barriers?:object[], worldW:number,
 *   worldL?:number, worldT?:number, worldH?:number, bodyScale?:number, ceilings?:boolean, ground:(x:number, y:number, vy:number) => number }} ctx
 *   `platforms` are screen-space lines (platformsScreen); `ground` is the floor resolve
 *   (avatarGround over the same lines); `ceilings` false when a feature owns the street's ceilings;
 *   `worldH` the street's height (bounds b - t): when given, the avatar stays between its top and
 *   bottom (streetTopBottom); `worldT` (#1081) a scene whose feet may stand over its top (a one-floor house's
 *   roof, y < 0): the feet stop there instead of at 0. `hold` (#1019): a gut street's head under its ceilings, which the
 *   street's feature owns (`ceilings` false): { ceilings, height, state } (puzzles-feature gutHold,
 *   the reach graph's flipArc), in either gravity.
 */
const _steepOpts = { grounded: false, steps: false, headSkip: null };

export function stepAvatar(body, ctx) {
  const { dt = 1, buff = NORMAL_BUFF, platforms, barriers = [], worldW, worldL = 0, worldT = 0, worldH = 0, bodyScale = 1, ceilings = true, ground, hold = null } = ctx;
  // On the floor before this frame's move (a jump in handleInput already left it).
  const wasGrounded = body.onGround === true;
  // #1019: gravity turned over on a gut street. The steep sides meet the top the ceilings hold
  // (the puzzle body's height, gut-gravity.js pinToCeiling) and the short steep floor lines too
  // (street-model.js isSteepSide `steps`): upside down nothing walks up a step, and Glitch's foot
  // circle met every one-way line from above at any length, so the feet sliding along a tube's
  // zigzag wall went through a short one into the rock and the next tube.
  const flip = hold && (buff.gravity ?? 1) < 0 ? hold : null;
  avatarFall(body, buff, dt);
  const prevX = body.x;
  const prevY = body.y;
  body.x += body.vx * dt;
  body.y += body.vy * dt;
  // `worldL`: a scene reaching left of 0 (#854, an apartment's open air past its balcony); 0 elsewhere.
  const minX = (Number(worldL) || 0) + EDGE_MARGIN;
  const maxX = worldW - EDGE_MARGIN;
  const rawX = body.x;
  body.x = clamp(rawX, minX, maxX);
  // #1983: stop horizontal momentum when clamped at a street edge so airborne coastX cannot keep pressing into it.
  if ((body.x === minX && rawX < minX && body.vx < 0) || (body.x === maxX && rawX > maxX && body.vx > 0)) body.vx = 0;
  // A rising head stops under an underside or ceiling (platform pc_perm 1 or null)
  // at the client's head circle, 111 px over the feet at scale 1 (avatarHeadReach).
  const head = avatarHeadReach(bodyScale);
  // #1090: walls meet the head circle too, not an 80 px box: the client tests the foot and the head
  // circles against walls (AvatarPhysicsHandler.as 1006-1016, the head at calcCircleGap 567), so at
  // Le Misérable's 0.866 only a shrunk avatar fits the 69 px crawl doorways.
  // #1219: where a puzzle owns the ceilings (`hold`) the walls meet the head the ceilings hold
  // (hold.height, the avatar's own height: puzzles-feature avatarHeight), as Glitch tested walls
  // with the same head circle that stops under a ceiling (AvatarPhysicsHandler.as 1000-1037). With
  // the fixed head circle (46.1 px at Purplysa's 0.41) a shorter avatar's body, held under the T
  // rock's overhang at its own height, poked into the wall hanging from the overhang's open corner
  // and the walk stopped at x 627 for good. A wall end within the grace is rounded (HOLD_WALL_GRACE).
  const bodyH = hold ? hold.height - HOLD_WALL_GRACE : head.reach;
  // #296: the head is tested where the walls let the avatar be this frame, not past a wall it is
  // pressed into (there the ceiling ran out and the head went up past it, then over the wall).
  const headX = barriers.length ? blockBarrierCrossing(barriers, prevX, body.x, body.y, bodyH) : body.x;
  const headY = platforms?.length && ceilings ? headCeiling(platforms, prevX, prevY, headX, body.y, head, 2, barriers) : null;
  if (headY != null) {
    body.y = headY;
    if (body.vy < 0) body.vy = 0;
  }
  // #1019: a steep side (street-model.js isSteepSide) stops the feet or head from its solid side
  // and the move goes on along it, as Glitch's circles against a line at any angle.
  // A gut street's head is the one its ceilings hold (hold.height), against the steep sides too:
  // the head circle's 95 px let the top of the avatar slide down a steep wall 15 px inside it, and
  // round the corner where the wall bends to a gentler ceiling into the rock.
  const sideHead = hold ? { centre: hold.height, reach: hold.height } : head;
  // A head pinned to the roof follows it down a steep ceiling (Organish Chute's first tube, to the
  // corner of report #390) rather than meeting it as a side.
  const headSkip = flip?.state.pinned ? (p) => flip.ceilings.has(p.id) && !isStandable(p) : null;
  const steps = Boolean(flip);
  const steepOpts = _steepOpts;
  steepOpts.grounded = wasGrounded && (buff.gravity ?? 1) > 0;
  steepOpts.steps = steps;
  steepOpts.headSkip = headSkip;
  const steep = blockSteepSides(platforms, prevX, prevY, body.x, body.y, sideHead, steepOpts);
  steepOpts.headSkip = null;
  if (steep) {
    body.x = steep.x;
    body.y = steep.y;
    // Met from below while rising: the client's ceiling hit takes the rise away (hasHitCeiling, vy x 0.1).
    if (steep.ceiling && body.vy < 0) body.vy = 0;
  }
  // #1019: upside down the feet meet every floor line from above, at any slope (street-model.js
  // blockFloorsReversed).
  const floorSlide = flip ? blockFloorsReversed(platforms, prevX, prevY, body.x, body.y) : null;
  if (floorSlide) {
    body.x = floorSlide.x;
    body.y = floorSlide.y;
  }
  // Source <walls>: vertical colliders with directional pc_perm. #1611: `feetTop`, the highest the feet
  // go (streetTopBottom), where a wall reaching the street's top still blocks feet held there.
  const feetTop = worldH > 0 ? streetFeetTop(buff.gravity ?? 1, head.reach, worldT) : -Infinity;
  const walledX = blockBarrierCrossing(barriers, prevX, body.x, body.y, bodyH, prevY, feetTop);
  if (walledX !== body.x) {
    body.x = walledX;
    body.vx = 0;
  }
  const preFloorY = body.y;
  // #1083: a walk faster than the normal walk's frame follows the floor it walks up, so it climbs
  // every step the normal walk climbs (followWalkedFloor).
  if (wasGrounded && !flip && !steep && body.vy >= 0 && (buff.gravity ?? 1) > 0 && Math.abs(body.x - prevX) > WALK_MAX) {
    const followed = followWalkedFloor(ground, prevX, prevY, body.x, body.vy, (x, y) => onSteepSide(platforms, x, y));
    if (followed?.side) {
      // At a steep side's foot: stopped there, as the normal walk is.
      body.x = followed.x;
      body.y = followed.y;
      body.vy = 0;
    } else if (followed && followed.y < body.y) body.y = followed.y;
  }
  const floor = ground(body.x, body.y, body.vy);
  if (body.y >= floor && body.vy >= 0) {
    body.y = floor;
    body.vy = 0;
    body.onGround = true;
    body.tripleJumping = false;
  } else if (stickToSlope({ wasGrounded, vy: body.vy, dx: body.x - prevX, feetY: body.y, groundY: floor })) {
    // Walking down a slope (js/slope-walk.js): the floor fell away faster than
    // gravity moved the feet; stay on it instead of hopping down in falls.
    body.y = floor;
    body.vy = 0;
    body.onGround = true;
  } else if (body.y < floor - 2) {
    body.onGround = false;
  }
  // #1019: a floor that lifts the feet must not lift the feet or head through a steep side (a tube's
  // notch: the feet walk up its short lower line into the corner); the move stops there instead.
  if (body.y < preFloorY && steepSideCrossed(platforms, prevX, prevY, body.x, body.y, sideHead, { steps })) {
    body.x = prevX;
    body.y = prevY;
    body.vy = 0;
    body.onGround = wasGrounded;
  }
  if (worldH > 0) streetTopBottom(body, { worldH, floor, gravity: buff.gravity ?? 1, headReach: head.reach, worldT });
  if (hold) holdHead(body, hold, platforms, prevX, prevY, sideHead, Boolean(flip), headSkip);
  if (hold && !hold.state.probe) freeWedged(body, ctx, Boolean(flip), dt);
  return body;
}

/** freeWedged: pushing against the same spot this many 60 fps frames asks whether the avatar is wedged. */
export const WEDGE_FRAMES = 45;
/** The spot: within this of where it was (px). */
const WEDGE_STILL_PX = 6;
/** Wedged: Left, Right and Left again, this many frames each, get no further than this (px). */
const WEDGE_TRY_FRAMES = 40;
const WEDGE_TRY_PX = 30;
/** The way in is kept every WEDGE_TRAIL_PX moved, the last WEDGE_TRAIL_MAX; the avatar goes back to one WEDGE_BACK_PX away or more. */
const WEDGE_TRAIL_PX = 24;
const WEDGE_TRAIL_MAX = 16;
const WEDGE_BACK_PX = 40;
/** A move longer than this in one frame is no walk (an arrival, I'm stuck): the way in starts again there. */
const WEDGE_JUMP_PX = 120;

/**
 * Stuck press 18 (2026-12-26, Organish Chute at 837.74, 1841.98) (ours): gravity turned over, the head
 * rose into a notch of the tube's zigzag wall (under plat_..004) while the feet went up through the
 * notch's short one-way line (plat_..006, solid from above only). Back out, the head follows its
 * ceiling down to the left and the feet meet that line from its solid side, so holdHead put every
 * frame back where it began, whichever way was held; the avatar is behind the wall's black edge there,
 * so nothing showed on the screen. Duodenal Browns has the same notch at 2194, 1908
 * (tests/stuck-18-gut-wedge.test.js finds both by playing at random). Tiny Speck's lines stay as they are,
 * and so does the rule that nothing passes one from its solid side (#1019): an avatar pushed against one spot for
 * WEDGE_FRAMES, whom neither Left nor Right gets out (tried on a copy), goes back the way it came in.
 */
function freeWedged(body, ctx, flipped, dt) {
  const { state } = ctx.hold;
  const trail = (state.trail ||= []);
  const last = trail.at(-1);
  const step = state.at ? Math.hypot(body.x - state.at.x, body.y - state.at.y) : 0;
  if (step > WEDGE_JUMP_PX) trail.length = 0;
  if (!last || !trail.length || Math.hypot(body.x - last.x, body.y - last.y) >= WEDGE_TRAIL_PX) {
    trail.push({ x: body.x, y: body.y });
    if (trail.length > WEDGE_TRAIL_MAX) trail.shift();
  }
  if (!flipped || !state.at || step > WEDGE_STILL_PX || !(body.steerDir || Math.abs(body.vx) > 0.5)) {
    state.at = { x: body.x, y: body.y };
    state.still = 0;
    return;
  }
  state.still = (state.still || 0) + dt;
  if (state.still < WEDGE_FRAMES) return;
  state.still = 0;
  if (!isWedged(body, ctx, state)) return;
  const loose = { vx: 0, vy: 0, onGround: false };
  const i = trail.findLastIndex((q) => Math.hypot(body.x - q.x, body.y - q.y) >= WEDGE_BACK_PX && !isWedged({ ...q, ...loose }, ctx));
  if (i < 0) return;
  Object.assign(body, trail[i], loose);
  state.pinned = false;
  state.prevX = null;
  state.prevY = null;
  state.freed = (state.freed || 0) + 1;
  trail.length = i;
  state.at = null;
}

/** Whether neither Left nor Right takes a copy of the avatar anywhere from here (freeWedged). */
function isWedged(body, ctx, { pinned = false, prevX = null, prevY = null } = {}) {
  const b = { x: body.x, y: body.y, vx: body.vx, vy: body.vy, onGround: body.onGround, accelPerc: body.accelPerc, steerDir: body.steerDir };
  const probe = { ...ctx, dt: 1, hold: { ...ctx.hold, state: { pinned, prevX, prevY, probe: true } } };
  for (const dir of [-1, 1, -1]) {
    for (let i = 0; i < WEDGE_TRY_FRAMES; i += 1) {
      steerBody(b, dir, ctx.buff ?? NORMAL_BUFF, 1);
      stepAvatar(b, probe);
      if (Math.abs(b.x - body.x) > WEDGE_TRY_PX || Math.abs(b.y - body.y) > WEDGE_TRY_PX * 2) return false;
    }
  }
  return true;
}

/**
 * #1083: the feet of a grounded walker carried along the floor from (x0, y0) to x1 in equal pieces
 * no longer than the normal walk's frame (WALK_MAX), each piece put on the floor GROUND_SNAP over
 * or under the feet as one normal frame is. Returns { x, y }, the feet at x1, or null when the
 * frame is no longer than a normal one (nothing to follow) or a piece loses the floor (a ledge's
 * end, a step too tall): the frame then resolves as before. A piece that would put the feet on a
 * steep side (`side(x, y)`, street-model.js isSteepSide) ends the walk at the piece before it
 * ({ x, y, side: true }): walls stay walls, and the normal walk stops at their foot too. Before,
 * the floor was looked up only at x1: at Walk Speed III (5.32 px a frame) Vuoksi Vale's short steep step (40 px up over 12, Tiny
 * Speck's own line) rose 17.7 px in one frame, past the 16 px snap, and the walker fell through
 * the bottom path to the street's bottom. Glitch's foot circle met lines at any speed.
 */
export function followWalkedFloor(ground, x0, y0, x1, vy, side = null) {
  const dx = x1 - x0;
  const n = Math.ceil(Math.abs(dx) / WALK_MAX - 1e-9);
  if (!(n >= 2)) return null;
  let x = x0;
  let y = y0;
  for (let i = 1; i <= n; i += 1) {
    const xi = x0 + (dx * i) / n;
    const f = ground(xi, y, vy);
    if (!(Math.abs(f - y) <= GROUND_SNAP)) return null;
    if (side?.(xi, f)) return { x, y, side: true };
    x = xi;
    y = f;
  }
  return { x, y };
}

/** Whether (x, y) lies on a steep side among `platforms` (isSteepSide: 60 px or longer, or solid from below). */
function onSteepSide(platforms, x, y) {
  for (const p of platforms || []) {
    if (!isSteepSide(p)) continue;
    const ly = platformYAt(p, x);
    if (ly != null && Math.abs(ly - y) < 0.5) return true;
  }
  return false;
}

/**
 * #1019: the head under a gut street's ceilings, in every movement sub-step (puzzles-feature held
 * it once a game tick, so at 30 fps two frames of rise went by before a head was looked at):
 * gut-gravity.js pinToCeiling from the frame's start, the pin along a ceiling while gravity is
 * turned over (`reversed`). Its move (onto a ceiling a head crossed, or along a sloped one) is no
 * collision move, so one that takes the feet or the head across a steep side is not made: the
 * frame ends where it began, as a floor that would lift the feet through one does. Without that the
 * feet rode a ceiling's slope down past the end of a tube's zigzag wall into the rock (Organish
 * Chute, the review of v0.97.0).
 */
function holdHead(body, hold, platforms, prevX, prevY, sideHead, reversed, headSkip) {
  const { state } = hold;
  const x0 = body.x;
  const y0 = body.y;
  state.prevX = prevX;
  state.prevY = prevY;
  pinToCeiling(state, body, hold.height, platforms, hold.ceilings, { reversed });
  if (body.x === x0 && body.y === y0) return;
  // Nor one that pushes the feet down through a floor (a tube narrower than the avatar: head on
  // its roof, feet on its floor).
  if (steepSideCrossed(platforms, x0, y0, body.x, body.y, sideHead, { steps: reversed, headSkip }) || floorCrossed(platforms, body.x, y0, body.y)) {
    body.x = prevX;
    body.y = prevY;
    body.vy = 0;
  }
}

/** Whether feet moved straight down at x from y0 to y1 go through a floor line (pc_perm -1 or null). */
function floorCrossed(platforms, x, y0, y1) {
  if (!(y1 > y0)) return false;
  for (const p of platforms || []) {
    if (!isStandable(p)) continue;
    const y = platformYAt(p, x, 0);
    if (y != null && y >= y0 - 0.5 && y < y1 - 0.5) return true;
  }
  return false;
}

/** The highest the feet go on a street (streetTopBottom): its top, or a head's reach under it upside down. */
function streetFeetTop(gravity, headReach, worldT) {
  const t = Number.isFinite(worldT) && worldT < 0 ? worldT : 0;
  return gravity < 0 ? Math.max(0, headReach) + t : t;
}

/**
 * The street's top and bottom. The client kept the avatar's feet between location.t and
 * location.b every frame (AvatarPhysicsHandler.as setAndBoundPositionOnSelf 470-480, called at
 * 813), so reversed gravity with nothing over you pressed you against the top of the street
 * instead of carrying you off it (report #194: Organish Chute's top-left drop has no line over
 * it, and the avatar rose forever). Feet stop at the top (screen y 0) as the client's did; while
 * gravity is reversed the head stops there instead, a ceiling the avatar stays in view under, so
 * Space can flip it back down. Feet never go below the bottom unless a line there holds them
 * lower (Tumble Rd 4's floor sits 34 px under its b). Mutates `body`.
 * @param {{ x:number, y:number, vy:number, onGround?:boolean }} body
 * `worldT` (#1081): a scene that stands feet over its top (a one-floor house's roof) stops them that far up (< 0).
 * @param {{ worldH:number, floor?:number, gravity?:number, headReach?:number, worldT?:number }} bounds
 */
export function streetTopBottom(body, { worldH, floor = -Infinity, gravity = 1, headReach = 0, worldT = 0 }) {
  const top = streetFeetTop(gravity, headReach, worldT);
  if (body.y < top) {
    body.y = top;
    if (body.vy < 0) body.vy = 0;
  }
  const bottom = Math.max(worldH, Number.isFinite(floor) ? floor : -Infinity);
  if (body.y > bottom) {
    body.y = bottom;
    if (body.vy > 0) body.vy = 0;
    body.onGround = gravity >= 0;
  }
  return body;
}
