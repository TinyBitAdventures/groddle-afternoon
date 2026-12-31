/**
 * Original-style avatar movement helpers.
 *
 * Jump-chain behavior is ported from:
 * - glitch-client PhysicsModel.triple_jump_allowance_ms
 * - glitch-client AvatarPhysicsHandler.calcTripleJumpMultiplier
 * - GameServerJS inc_data_imagination jump_triple_1/2/3 rewards
 *
 * The small input buffer and coyote allowance are local control-feel comforts. Glitch had no timed
 * grace: a jump was refused while `jumping`, and walking off a ledge left one jump for the air
 * (hasJumpedSinceFloor) that only the floor re-armed (AvatarPhysicsHandler.as 204-214, 281-287,
 * 731-746). The coyote window is the same one jump, so a jump never re-arms it (fly1205).
 */

export const TRIPLE_JUMP_WINDOW_MS = 500;
export const JUMP_BUFFER_MS = 140;
export const COYOTE_TIME_MS = 90;

export const TRIPLE_JUMP_UPGRADES = Object.freeze([
  Object.freeze({ id: 'jump_triple_1', label: 'Baby Triple Jump', multiplier: 0.7 }),
  Object.freeze({ id: 'jump_triple_2', label: 'Medium Triple Jump', multiplier: 0.82 }),
  Object.freeze({ id: 'jump_triple_3', label: "Big 'Un Triple Jump", multiplier: 1 }),
]);

const finite = (value, fallback = 0) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function tripleJumpProfile(upgrades = []) {
  const owned = new Set(Array.isArray(upgrades) ? upgrades : []);
  for (let index = TRIPLE_JUMP_UPGRADES.length - 1; index >= 0; index -= 1) {
    const profile = TRIPLE_JUMP_UPGRADES[index];
    if (owned.has(profile.id)) return profile;
  }
  return null;
}

export function createJumpState(now = 0) {
  const at = Math.max(0, finite(now));
  return {
    queuedAt: null,
    grounded: true,
    lastGroundedAt: at,
    landedAt: at,
    chainCount: 0,
    chainDeadline: 0,
    jumps: 0,
    tripleJumps: 0,
    // AvatarPhysicsHandler hasJumpedSinceFloor: one jump is allowed in the
    // air after leaving the floor without jumping (walking off a ledge).
    jumpedSinceFloor: false,
  };
}

/** A jump that used up the airborne allowance (e.g. Space off a ladder). */
export function noteJumped(state) {
  if (state && typeof state === 'object') state.jumpedSinceFloor = true;
}

/** Queue one edge-triggered jump. Held-key repeats should not call this. */
export function queueJump(state, now) {
  if (!state || typeof state !== 'object') return false;
  state.queuedAt = Math.max(0, finite(now));
  return true;
}

export function clearJumpQueue(state) {
  if (state && typeof state === 'object') state.queuedAt = null;
}

export function hasQueuedJump(state, now, bufferMs = JUMP_BUFFER_MS) {
  if (!state || state.queuedAt == null) return false;
  const age = Math.max(0, finite(now) - finite(state.queuedAt));
  if (age > Math.max(0, finite(bufferMs, JUMP_BUFFER_MS))) {
    state.queuedAt = null;
    return false;
  }
  return true;
}

/** Track floor transitions so every landing opens the official 500 ms chain window. */
export function noteGrounded(state, grounded, now) {
  if (!state || typeof state !== 'object') return state;
  const at = Math.max(0, finite(now));
  const next = grounded === true;
  if (next) {
    state.lastGroundedAt = at;
    state.jumpedSinceFloor = false;
    if (!state.grounded) {
      state.landedAt = at;
      state.chainDeadline = state.chainCount > 0 ? at + TRIPLE_JUMP_WINDOW_MS : 0;
    }
  } else if (state.grounded) {
    state.lastGroundedAt = at;
  }
  state.grounded = next;
  if (state.chainDeadline && at > state.chainDeadline) {
    state.chainCount = 0;
    state.chainDeadline = 0;
  }
  return state;
}

/** Exact AvatarPhysicsHandler timing/speed curve before upgrade scaling. */
export function rawTripleJumpMultiplier(msSinceLanding, velocityPercent = 0) {
  const ms = Math.max(0, finite(msSinceLanding));
  const speed = clamp(finite(velocityPercent), 0, 1);
  if (ms < 30) return 1.5 + 0.3 * speed;
  if (ms < 100) return 1.4 + 0.2 * speed;
  if (ms < 200) return 1.3 + 0.1 * speed;
  return 1.2;
}

export function scaledTripleJumpMultiplier(rawMultiplier, upgradeMultiplier) {
  const raw = Math.max(1, finite(rawMultiplier, 1));
  const upgrade = clamp(finite(upgradeMultiplier, 0), 0, 1);
  return 1 + (raw - 1) * upgrade;
}

/**
 * Ticket 71: a follower's jump (js/features/follow-mp-feature.js) takes the
 * leader's step in a triple-jump chain: the leader's triple jump is the
 * follower's third (when the follower has a Triple Jump upgrade), and a plain
 * jump never turns into the follower's third. Mutates the jump state before
 * the queued jump resolves.
 */
export function matchLeaderJumpStep(state, { triple = false, upgrades = [], now = 0 } = {}) {
  if (!state) return state;
  if (triple && tripleJumpProfile(upgrades)) {
    state.chainCount = Math.max(2, Number(state.chainCount) || 0);
    state.chainDeadline = Math.max(Number(state.chainDeadline) || 0, now + TRIPLE_JUMP_WINDOW_MS);
  } else if ((Number(state.chainCount) || 0) >= 2) {
    state.chainCount = 0;
    state.chainDeadline = 0;
  }
  return state;
}

/**
 * Consume a buffered request when a floor, coyote or first-air jump is
 * possible. The official boost is a third quick jump from the floor, not an
 * air jump.
 */
export function resolveQueuedJump(state, {
  now = 0,
  grounded = state?.grounded === true,
  upgrades = [],
  velocityX = 0,
  maxVelocityX = 1,
  bufferMs = JUMP_BUFFER_MS,
  coyoteMs = COYOTE_TIME_MS,
} = {}) {
  if (!state || !hasQueuedJump(state, now, bufferMs)) {
    return { ok: false, reason: 'not_queued' };
  }
  const at = Math.max(0, finite(now));
  noteGrounded(state, grounded, at);
  const floorJump = state.grounded === true;
  // fly1205: the coyote jump is the one jump leaving the ground gives (hasJumpedSinceFloor); a jump
  // spends it and only the ground gives it back, so quick presses no longer chain into flight.
  const coyoteJump = !floorJump && state.jumpedSinceFloor === false
    && at - finite(state.lastGroundedAt) <= Math.max(0, finite(coyoteMs));
  const airJump = !floorJump && !coyoteJump && state.jumpedSinceFloor === false;
  if (!floorJump && !coyoteJump && !airJump) return { ok: false, reason: 'airborne_buffered' };

  state.queuedAt = null;
  const profile = tripleJumpProfile(upgrades);
  let jumpNumber = 1;
  let multiplier = 1;
  let triple = false;

  if (profile && floorJump) {
    const chainOpen = state.chainCount > 0 && state.chainDeadline > 0 && at <= state.chainDeadline;
    jumpNumber = chainOpen ? state.chainCount + 1 : 1;
    if (jumpNumber >= 3) {
      const velocityPercent = clamp(
        Math.abs(finite(velocityX)) / Math.max(0.0001, Math.abs(finite(maxVelocityX, 1))),
        0,
        1
      );
      const rawMultiplier = rawTripleJumpMultiplier(at - finite(state.landedAt), velocityPercent);
      multiplier = scaledTripleJumpMultiplier(rawMultiplier, profile.multiplier);
      triple = true;
      state.chainCount = 0;
      state.chainDeadline = 0;
      state.tripleJumps = Math.max(0, Math.floor(finite(state.tripleJumps))) + 1;
    } else {
      state.chainCount = jumpNumber;
      // A new deadline begins on the next landing, as in the official client.
      state.chainDeadline = 0;
    }
  } else {
    state.chainCount = 0;
    state.chainDeadline = 0;
  }

  state.jumps = Math.max(0, Math.floor(finite(state.jumps))) + 1;
  state.grounded = false;
  state.jumpedSinceFloor = true;
  return {
    ok: true,
    reason: triple ? 'triple_jump' : coyoteJump ? 'coyote_jump' : airJump ? 'air_jump' : 'jump',
    jumpNumber,
    triple,
    multiplier,
    profile,
  };
}

/** Frame-rate-independent equivalent of a per-60fps lerp alpha. */
export function dampingAlpha(perFrameAlpha, deltaFrames = 1) {
  const alpha = clamp(finite(perFrameAlpha), 0, 1);
  const frames = Math.max(0, finite(deltaFrames, 1));
  return 1 - Math.pow(1 - alpha, frames);
}

/** Width available to world content after persistent horizontal chrome. */
export function cameraLocationViewWidth(viewWidth, rightInset = 0) {
  const view = Math.max(1, finite(viewWidth, 1));
  const inset = clamp(finite(rightInset), 0, view * 0.48);
  return Math.max(1, view - inset);
}

/**
 * Clamp an overlay center so its full width remains inside the usable
 * location viewport. Coordinates are screen-local and may be Pixi or CSS
 * pixels as long as all arguments use the same unit.
 */
export function cameraOverlayCenterX(
  screenX,
  overlayWidth,
  viewWidth,
  rightInset = 0,
  padding = 12
) {
  const safeWidth = cameraLocationViewWidth(viewWidth, rightInset);
  const half = Math.max(0, finite(overlayWidth)) / 2;
  const gap = Math.max(0, finite(padding));
  const left = gap + half;
  const right = safeWidth - gap - half;
  if (right < left) return safeWidth / 2;
  return clamp(finite(screenX), left, right);
}

/**
 * Center the avatar (CameraMan has no look-ahead: cam_vx_x_adj is 0 unless a
 * debug command sets it; velocityX and maxVelocityX are kept for callers).
 * `rightInset` reserves the part of the location viewport occupied by the
 * persistent quest/activity rail, matching the original client's loc_vp_w.
 */
export function cameraTargetX(
  playerX,
  velocityX,
  worldWidth,
  viewWidth,
  maxVelocityX = 4.4,
  rightInset = 0
) {
  const view = Math.max(1, finite(viewWidth, 1));
  const locationView = cameraLocationViewWidth(view, rightInset);
  const world = Math.max(locationView, finite(worldWidth, locationView));
  return clamp(
    finite(playerX) - locationView * 0.5,
    0,
    Math.max(0, world - locationView)
  );
}

/**
 * Where the avatar sits in the location viewport for a street's y_cam_offset
 * (CameraMan: pc.y - y_cam_offset, scaled from max_vp_h 600). The default 150
 * gives 0.75; streets set their own in their G*.xml physics. The share holds
 * at every view height (the offset scales with loc_vp_h), but the negative
 * offsets (-96, -179) would put the feet too near the top chrome in a short
 * view, so the feet stay at least 0.4 of a 408 px view (163 px) down: 0.4 at
 * 408, 0.27 at 600 (js/location-view.js grows the view with the window).
 */
export function yCamOffsetAnchor(yCamOffset = 150, viewHeight = 408) {
  const view = Math.max(1, finite(viewHeight, 408));
  return clamp(0.5 + finite(yCamOffset, 150) / 600, Math.min(0.4, (0.4 * 408) / view), 0.95);
}

/** CameraMan.as 127-136: HOME_TYPE_INTERIOR adds +70 to y_cam_offset inside the house (pc.x > 0). */
export const HOME_INTERIOR_Y_CAM_OFFSET_BONUS = 70;

/**
 * Effective y_cam_offset for the current scene and avatar position (CameraMan.as 121-138).
 * Inside a house interior (`homeInterior` and `playerX >= houseX`, matching Glitch's `pc.x > 0`
 * past the back yard), adds HOME_INTERIOR_Y_CAM_OFFSET_BONUS (70). Streets, back yards and Tower
 * floors (which already set y_cam_offset 220 in physics, tower.js 487) keep `baseOffset`. PURE.
 */
export function effectiveYCamOffset(baseOffset = 150, { homeInterior = false, playerX = NaN, houseX = 0 } = {}) {
  const base = finite(baseOffset, 150);
  if (homeInterior && Number.isFinite(Number(playerX)) && Number(playerX) >= finite(houseX)) {
    return base + HOME_INTERIOR_Y_CAM_OFFSET_BONUS;
  }
  return base;
}

/**
 * PURE (#990): the camera's world height while Camera Mode looks down (`lookY` world px, > 0 down): the
 * usual `worldHeight` (the canvas's bottom, the pack's reserve under the location view included, stops
 * at the scene's bottom: G1157) let down by as much as the look has gone, until the location view itself
 * (the part a Snap keeps) reaches `sceneBottom`, as Glitch's CameraMan bounded its view at the location's
 * bottom (setCameraCenterLimits 446-462: limit_b = loc.b - loc_vp_h / 2). No look, or no bottom under the
 * usual height: `worldHeight` as given.
 */
export function cameraLookWorldHeight(worldHeight, sceneBottom, lookY) {
  const world = finite(worldHeight);
  const bottom = finite(sceneBottom);
  const look = finite(lookY);
  if (!(look > 0) || !(bottom > world)) return world;
  return world + Math.min(look, bottom - world);
}

/**
 * Keep the avatar inside the actual location viewport, excluding persistent
 * chrome such as the pack. The original client calculated loc_vp_h after
 * reserving its pack height, then placed the avatar at 75% of that viewport:
 * viewport center plus the default 150px y_cam_offset scaled from max_vp_h 600.
 * `topSlack` (G928, #459): how far above the street's top the camera may rise,
 * in world px (an upright phone's top HUD over the canvas: game.js cameraTopSlack);
 * 0 stops it at the top, as CameraMan did under a HUD that sat outside the view.
 */
export function cameraTargetY(playerY, worldHeight, locationViewHeight, anchorRatio = 0.75, topSlack = 0) {
  const view = Math.max(1, finite(locationViewHeight, 1));
  const world = Math.max(view, finite(worldHeight, view));
  const anchor = clamp(finite(anchorRatio, 0.75), 0, 1);
  const slack = finite(topSlack);
  return clamp(finite(playerY) - view * anchor, slack > 0 ? -slack : 0, Math.max(0, world - view));
}

/**
 * #946 (R22; Austin 2026-12-03, as Glitch): true when the view already shows the street's whole height
 * (`streetHeight` the street's own, `viewHeight` the location view, both world px; 2 px of rounding
 * allowed). Glitch's CameraMan bounded the camera to the location, so on a street no taller than its view
 * it never moved up or down; the remake's phone camera may still rise over the top (the top bar's slack,
 * G928) and sink under the bottom (the feet over the controls, G1229), so a jump on an upright phone
 * carried the whole street and its backdrop with it (58 px on Ilmenskie's Level 1 West).
 * #1178 (Austin 2026-12-11): also a street only a little taller than the view (`margin`, CAMERA_HOLD_MARGIN):
 * a real iPhone upright shows 873-898 world px of a 1000 px street (Safari's bars), and the camera followed
 * every jump about 60 px there, below the street's bottom. PURE.
 */
export function cameraHoldsStillY(streetHeight, viewHeight, margin = CAMERA_HOLD_MARGIN) {
  const street = finite(streetHeight);
  const view = finite(viewHeight);
  return street > 0 && view > 0 && view >= street - Math.max(2, finite(margin));
}

/**
 * #1178: how much taller than the view (world px) a street may be and still hold the camera still
 * (cameraHoldsStillY). An upright iPhone's view falls 102-127 px short of the common 1000 px street
 * (873-898 px); 150 keeps that with room for a smaller phone's taller bars, while a computer (493 px)
 * and a sideways phone (well under 600) stay 200 px or more short of every street of 700 px and over,
 * so those still follow, as do the tall streets (towers, trees, climbs: 1150 px and over).
 */
export const CAMERA_HOLD_MARGIN = 150;

/**
 * #946: the feet height the vertical camera frames on a street that holds still (cameraHoldsStillY): the
 * floor last stood on, so a jump, a fall or a climb moves nothing until the feet land on another floor.
 * `prev` is the height kept so far (NaN for none); a new street starts from the feet where they are. PURE.
 */
export function cameraHoldFeetY(prev, { playerY, onGround = true, climbing = false } = {}) {
  const y = finite(playerY);
  if (!Number.isFinite(Number(prev))) return y;
  return onGround && !climbing ? y : Number(prev);
}

/**
 * #1060 (Austin 2026-12-07, a sideways phone): the vertical camera that keeps a world height (`keepY`, a treehouse's
 * name plank under the porch you stand on) over what covers the screen's bottom, the head kept clear of the top bar.
 * `target` the camera the street asked for; `viewBottom` the lowest screen y (world px from the view's top) that
 * shows; `headY` the head's world y, `topCover` world px of the view's top under the top bar; `maxY` the street's
 * lowest camera. The camera only ever goes down (the view shows lower), never past the head's room or the street,
 * so a computer (no cover) and a lot without a plank keep theirs. PURE.
 */
export function cameraKeepOverY(target, { keepY, viewBottom, headY, topCover = 0, maxY = Infinity } = {}) {
  const t = finite(target);
  if (!Number.isFinite(Number(keepY)) || !(finite(viewBottom) > 0)) return t;
  const need = Number(keepY) - finite(viewBottom);
  if (need <= t) return t;
  const cap = Math.min(Number.isFinite(Number(headY)) ? Number(headY) - finite(topCover) : Infinity, Number.isFinite(Number(maxY)) ? Number(maxY) : Infinity);
  return Math.max(t, Math.min(need, cap));
}

/** #2237: vertical rise (world px) above the deepest floor that marks a separate upper storey on a pinned street. */
export const CAMERA_UPPER_STOREY_RISE = 350;

/**
 * #946 (Austin's pick 2026-12-04, "pin"): the camera's height on a street that holds still
 * (cameraHoldsStillY). Glitch pinned it: CameraMan.as 449-452 bound the camera's centre to the
 * location and LocationRenderer.as 1146-1150 clamped the view to the street when the street was no
 * taller than the view, so walking over a rise or a dip moved nothing up or down. The remake's phone
 * shows less than its view (the top bar over the canvas's top, G928; the stick, Act, Jump and the pack
 * row over its bottom, G1229), so the pin is the highest camera (the view's top at the street's top,
 * over it by `topSlack`) that keeps the feet on the street's deepest floor (`pinFeetY`) over the
 * controls: one height for the whole street. The camera follows the floor stood on (`feetY`,
 * cameraHoldFeetY) only where the feet would otherwise go under the controls, or the head
 * (`headroom` over the feet) under the top bar. `feetMax`: the lowest the feet may stand on screen
 * (world px from the view's top; 0 or none: no such floor). Never past the camera's own bottom
 * (`worldHeight` less the view).
 * #1178 (Austin 2026-12-11): on a street a little taller than the view (`streetHeight` over the view, held by
 * cameraHoldsStillY's margin) the pin never shows below the street's bottom; only the floor stood on takes
 * it lower, as far as its feet need to clear the controls (G1229), as the following camera framed it at rest.
 * #2237: when `anchor` is supplied and the held floor sits on a separate upper storey (`pinFeetY - feetY >
 * CAMERA_UPPER_STOREY_RISE`, e.g. 1100 px two-storey Medium Alakol/Kajuu homes on a 999 px portrait phone),
 * lift the pinned camera target to `Math.min(y, cameraTargetY(feetY, worldHeight, viewHeight, anchor, topSlack))`
 * so the upper storey's ceiling clears the top HUD and the floor frames naturally while jumps remain bob-free.
 * PURE.
 */
export function cameraPinnedY({ feetY, pinFeetY, worldHeight, viewHeight, topSlack = 0, feetMax = 0, headroom = 0, streetHeight = 0, anchor = NaN } = {}) {
  const view = Math.max(1, finite(viewHeight, 1));
  const world = Math.max(view, finite(worldHeight, view));
  const slack = Math.max(0, finite(topSlack));
  const top = slack > 0 ? -slack : 0;
  const bottom = Math.max(top, world - view);
  const limit = finite(feetMax);
  const feet = finite(feetY);
  let y = limit > 0 && Number.isFinite(Number(pinFeetY)) ? Math.max(top, Number(pinFeetY) - limit) : top;
  const street = finite(streetHeight);
  if (street > view + 2) y = Math.min(y, Math.max(top, street - view));
  const a = Number(anchor);
  if (Number.isFinite(a) && a > 0 && Number.isFinite(Number(pinFeetY)) && Number(pinFeetY) - feet > CAMERA_UPPER_STOREY_RISE) {
    y = Math.min(y, cameraTargetY(feet, world, view, a, slack));
  }
  // The head under the top bar (or, #1178, over the view's top on a street a little taller than the view):
  // up as far as it needs.
  y = Math.min(y, feet - slack - Math.max(0, finite(headroom)));
  // The feet under the controls win: down as far as they need (G1229).
  if (limit > 0) y = Math.max(y, feet - limit);
  return clamp(y, top, bottom);
}

/** #1811: a thing this near the top of a street hangs behind an upright phone's top bar while the camera is pinned. */
export const CEILING_THING_Y = 120;
/** #1811: world px over a floor a thing on the ceiling counts as in reach of it (a triple jump's height). */
export const CEILING_REACH = 300;
/** #1811: world px kept clear over a ceiling thing's own spot, for its art. */
export const CEILING_THING_ART = 60;

/**
 * #1811 (Jellisacs on Fjarcke; Austin 2026-12-24, Explainer dec-24-evening-calls, A): the headroom a pinned
 * camera keeps over the floor stood on (cameraPinnedY `headroom`). `ceilingY`: the highest thing to use hanging
 * near the street's top, or NaN. On a floor it is in reach of, the view rises until it shows under the top bar;
 * on every other floor, and on a street with no such thing, the camera stays as it was. PURE.
 */
export function cameraCeilingHeadroom({ feetY, ceilingY, headroom = 0 } = {}) {
  const base = Math.max(0, finite(headroom));
  if (!Number.isFinite(ceilingY) || !Number.isFinite(feetY) || ceilingY >= CEILING_THING_Y) return base;
  const over = feetY - ceilingY;
  return over > 0 && over <= CEILING_REACH ? Math.max(base, over + CEILING_THING_ART) : base;
}

/** Glitch's default location viewport ceiling (LayoutModel max_vp_h 600; CameraMan.as 138). */
export const GLITCH_VIEW_H = 600;

/** Least ground the camera keeps between the avatar's feet and the pack. */
export const MIN_GROUND_CLEARANCE = 40;

/**
 * Extra world space the camera may show below the lowest walkable point.
 * CameraMan bounds the camera to the location, so the avatar drops towards
 * the bottom near a street's lower edge; the remake's pack overlays the
 * canvas, so streets whose ground sits closer than MIN_GROUND_CLEARANCE to
 * that edge (or below it) get just enough room to keep the feet in view.
 */
export function cameraBottomSlack(locationViewHeight, anchorRatio = 0.75) {
  const view = Math.max(1, finite(locationViewHeight, 1));
  const anchor = clamp(finite(anchorRatio, 0.75), 0, 1);
  return Math.min(MIN_GROUND_CLEARANCE, view * (1 - anchor));
}

/**
 * Return a camera-only world height that keeps the deepest walkable ground
 * MIN_GROUND_CLEARANCE above the pack. Authored scenes and imported streets may report
 * a visual height that ends above, exactly on, or far below their collision
 * ground; camera framing must not inherit that inconsistency.
 */
export function cameraWorldHeightForGround(
  worldHeight,
  deepestGroundY,
  locationViewHeight,
  anchorRatio = 0.75
) {
  const view = Math.max(1, finite(locationViewHeight, 1));
  const base = Math.max(view, finite(worldHeight, view));
  const ground = Math.max(0, finite(deepestGroundY));
  return Math.max(base, ground + cameraBottomSlack(view, anchorRatio));
}

/** #382: how long after the Up key goes down it still counts as a press that gets on a ladder (the jump's own buffer). */
export const LADDER_UP_PRESS_MS = JUMP_BUFFER_MS;

/**
 * PURE (#382, #424): which way a ladder in reach is mounted this frame, 'up', 'down' or '' (none).
 * Glitch got on a ladder on the Up or Down key press (AvatarController.as onUpKey 445, _beginInteractionAfterUpKey
 * 453-468; onDownKey 419, _beginInteractionAfterDownKey 433-443), never on a key held from before, and on the
 * ground or in the air alike (no ground check there). Up:
 * - only a fresh press (`upPressedMs` ago, LADDER_UP_PRESS_MS at most), so Up held through a jump
 *   or a walk does not catch a ladder you pass. The press that started a jump is spent by it
 *   (spendLadderUp), so Up/W held through a jump never grabs, while a new press in mid-air does;
 * - not from the deck at a ladder's top (`onTopDeck`): there it would only lift you onto the floor
 *   you stand on, so Up jumps instead (the switches in Walk Toward the Light stand beside them).
 * Down is as before: held is enough, but not at the very bottom (`atBase`), where it walks on.
 * `near`: the avatar is within 28 px of the ladder. `locked`: just got off, keys not yet released.
 */
export function ladderMount({ up = false, down = false, near = false, locked = false, upPressedMs = Infinity, onGround = false, onTopDeck = false, atBase = false } = {}) {
  if (!near || locked || up === down) return '';
  if (down) return atBase ? '' : 'down';
  if (!(upPressedMs >= 0 && upPressedMs <= LADDER_UP_PRESS_MS)) return '';
  if (onGround && onTopDeck) return '';
  return 'up';
}

/**
 * PURE (#424): the touch stick held Up as the avatar came within reach of a ladder counts as a fresh
 * press. A stick has no key edge while it walks (a diagonal holds Left or Right and Up together) and
 * its Up never jumps (Jump is its own button), so it would otherwise never grab. Not in the air after
 * a jump, so the stick held up through a jump does not catch a ladder you fly past (#382). The keys
 * keep Glitch's key press (AvatarController.as onUpKey): their Up/W also jumps, and a W held since a
 * jump must not pull you onto a ladder you walk into.
 * `reach`: the ladder in reach this frame ('' for none); `wasReach`: last frame's (undefined on the
 * first frame of a street, which is not an arrival).
 */
export function ladderArrivalPress({ stickUp = false, reach = '', wasReach, jumpedSinceFloor = false } = {}) {
  if (!stickUp || !reach || wasReach === undefined || wasReach === reach) return false;
  return !jumpedSinceFloor;
}

/**
 * PURE (#424): which way Left/Right get off a ladder (-1, 1, or 0 to stay on). Keys: either side alone, as
 * before (AvatarPhysicsHandler triggerGetOffLadder). The touch stick holds a side and Up or Down together on
 * a diagonal (touch-controls.js stickKeys), so while the stick climbs (`stickUpDown`) its side does not get
 * you off; the stick pushed sideways alone does.
 */
export function stickLadderSide({ left = false, right = false, up = false, down = false, stickUpDown = false } = {}) {
  const side = left && !right ? -1 : right && !left ? 1 : 0;
  if (side && stickUpDown && (up || down)) return 0;
  return side;
}

/** #424: a jump spends the Up press that started it (game.js ladderUp), so only a new press grabs in the air. */
export function spendLadderUp(press) {
  if (press && typeof press === 'object') press.pressAt = -Infinity;
  return press;
}
