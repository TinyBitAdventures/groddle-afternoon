/**
 * MAPWALK: a walk you start yourself, as the 2012 client walked one (pure: no Pixi, no DOM).
 * game.js steers the avatar with it (startUserWalk, avatarWalkSteer); the street map
 * (js/ui/street-minimap.js) starts it.
 *
 * Source (glitch-client, Tiny Speck, CC0):
 * - MiniMapView.as mouseUpHandler 430-460: a click on the map is a world point; a signpost,
 *   another player's dot or a tracked item is that thing. Nothing unless the main view has
 *   focus (focused_component is TSMainView).
 * - TSFrontController.as startUserInitiatedPath 1874-1880: nothing while a walk the server
 *   started is running (avatar_gs_path_pt).
 * - AvatarController.as beginPath 230-330: the goal is one x. A signpost (and a point) is its
 *   own x; a player (PCView) and an item (LocationItemstackView) stop short on your side by
 *   half the way there, at most 70 px (max_offset). It takes you off a ladder (getOffLadder).
 * - AvatarPhysicsHandler.as updateAvatarVelocities 320-360: the path only holds left or right
 *   at walk speed, as the arrow keys would. No jumps, no ladders, no route: a goal up on a
 *   ledge walks you to the x under it.
 * - What ends it: arriving within path_end_allowance (20 px, PhysicsModel.as 26;
 *   AvatarController.onGameLoop 494-520), any arrow or WASD key or Space (onRightOrLeftKey,
 *   onUpKey, onDownKey, onSpaceKey: endPath), a wall (APH 720-722 hasHitWall:
 *   cancelAllAvatarPaths), the street's ends (APH 474-476), a new street (NetController 1458).
 *   Ours: the remake's walls stop the feet without a hit flag, and a held key still flips x back
 *   and forth by a frame's push (0.58 px) against one. So a quarter of a second that goes nowhere
 *   stands in for hasHitWall.
 * - On arrival at another player you are beside, the client opened their menu
 *   (AvatarController.endPath 156-165: startInteractionWith the PCView).
 */

/** PhysicsModel.path_end_allowance (gs_path_end_allowance is 10). */
export const PATH_END_ALLOWANCE = 20;
/** beginPath's max_offset for a player or an item. */
export const PATH_MAX_OFFSET = 70;
/** This many 60 fps frames without headway count as walking into a wall (or the street's end). */
export const PATH_STALL_FRAMES = 15;
/**
 * Headway is this far (px of x) from where the count began, however many steps it takes. A walk at
 * a twentieth of the normal speed still makes it in time; a wall's flip never does.
 */
export const PATH_STALL_PX = 2;

/**
 * PURE: the x a walk heads for (beginPath 248-263). `goal` is { kind: 'sign'|'player'|'item'|
 * 'point', x }; `fromX` is where you stand.
 */
export function pathGoalX(goal, fromX) {
  const x = Number(goal?.x);
  if (!Number.isFinite(x)) return null;
  if (goal.kind !== 'player' && goal.kind !== 'item') return x;
  const from = Number(fromX) || 0;
  const offset = Math.min(Math.abs(from - x) * 0.5, PATH_MAX_OFFSET);
  return from < x ? x - offset : x + offset;
}

/**
 * A walk you start: { x, kind, id, y, tsid, lastX (where the last headway was), stall (60 fps
 * frames since) }. The goal stays on the scene, between
 * `worldL` (its left edge: below 0 where a scene reaches left of 0, the treehouse's yard, #1169)
 * and `worldW`.
 */
export function createUserPath(goal, { fromX, tsid = '', worldW = Infinity, worldL = 0 } = {}) {
  const gx = pathGoalX(goal, fromX);
  if (gx == null) return null;
  const left = Number.isFinite(Number(worldL)) ? Math.min(0, Number(worldL)) : 0;
  const clampedX = Math.max(left, Math.min(worldW, gx));
  const startX = Number(fromX) || 0;
  return {
    user: true,
    x: clampedX,
    kind: String(goal.kind || 'point'),
    id: goal.id == null ? '' : String(goal.id),
    y: Number.isFinite(Number(goal.y)) ? Number(goal.y) : null,
    tsid,
    lastX: startX,
    bestDist: Math.abs(clampedX - startX),
    stall: 0,
  };
}

/**
 * PURE (but for the path's own stall count): one frame of a walk you started. Returns
 * { dir: -1|0|1, end: null|'arrived'|'key'|'jump'|'wall'|'street' }.
 * @param {object} path createUserPath's
 * @param {{ x: number, moving?: boolean, jump?: boolean, tsid?: string, dt?: number }} now `dt`:
 *   how many 60 fps frames this step stands for (js/avatar-step.js frameSteps), so a wall ends the
 *   walk after the same time at any frame rate.
 */
export function stepUserPath(path, { x, moving = false, jump = false, tsid = '', dt = 1 } = {}) {
  if (!path) return { dir: 0, end: 'gone' };
  if (path.tsid !== tsid) return { dir: 0, end: 'street' };
  if (moving) return { dir: 0, end: 'key' };
  if (jump) return { dir: 0, end: 'jump' };
  const dx = path.x - x;
  const dist = Math.abs(dx);
  if (dist < PATH_END_ALLOWANCE) return { dir: 0, end: 'arrived' };
  // #1983: measure monotonic progress toward the goal so oscillating against a wall/clamp stalls cleanly.
  if (!Number.isFinite(path.bestDist)) path.bestDist = Math.abs(path.x - path.lastX);
  if (dist <= path.bestDist - PATH_STALL_PX) {
    path.stall = 0;
    path.lastX = x;
    path.bestDist = dist;
  } else path.stall += dt;
  if (path.stall >= PATH_STALL_FRAMES) return { dir: 0, end: 'wall' };
  return { dir: dx < 0 ? -1 : 1, end: null };
}

/** The keys that end a walk (AvatarController.as onLeftKey/onRightKey, onUpKey, onDownKey, onSpaceKey: endPath). */
export const WALK_STOP_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Spacebar', 'a', 'd', 'w', 's', 'A', 'D', 'W', 'S']);

/**
 * PURE: whether a press or a key of yours ends a walk you started (the street map's or the route
 * card's arrow). #398: only these do, so the walk keeps going while you open the Map, Quests,
 * Skills, the pack or chat, or type (TSMainView.as blur 538-553: those windows only took the keys;
 * the path kept steering, AvatarPhysicsHandler.as 328-335).
 * - A key: a movement key or Space, unless a text field has it (AvatarController.as 370-430
 *   shouldIgnoreKeyPress: an input TextField with focus).
 * - A press: one on the street itself (`canvas`), where the client started a new path instead
 *   (LocationInputHandler.as 263, 291); a press on the HUD never reached the world.
 * @param {{ type: string, key?: string, target?: any }} e
 * @param {{ canvas?: any }} [opts]
 */
export function walkInterrupts(e, { canvas = null } = {}) {
  if (!e) return false;
  if (e.type === 'pointerdown' || e.type === 'mousedown' || e.type === 'touchstart') {
    return Boolean(canvas) && e.target === canvas;
  }
  if (e.type !== 'keydown' || !WALK_STOP_KEYS.has(e.key)) return false;
  const t = e.target;
  if (t?.matches?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return false;
  if (t?.isContentEditable) return false;
  return true;
}
