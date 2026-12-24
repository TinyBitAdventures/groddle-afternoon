/**
 * LEVEL BUILDER walk mode (the LocoDeco video review, research/coverage/
 * locodeco-video-review-2026-11-29.md item 1: LocoDeco's "stop editing", t064). Walk (or P) drops
 * the avatar at the view centre and walks it over the street on screen, unsaved edits and all, in
 * the editor's own canvas, the camera following; P or Esc goes back to building at the camera you
 * left, and "Build here" goes back with the view where the avatar stands.
 *
 * Nothing here is a copy of the game's movement: the physics world is the validator's
 * (js/builder/reach-graph.js streetWorld: the street's lines in columns, its walls and ladders, its
 * own physics setting and the game's ground resolve), each frame is js/avatar-step.js stepAvatar
 * (the game's physics() frame) in the game's sub-steps (frameSteps), steering is steerBody, the jump
 * is js/movement.js's edge-triggered jump with its buffer and coyote time, and ladders use
 * street-model.js findClimbWallNear and ladderTopDeck with movement.js ladderMount. It is the plain
 * jump the reach map assumes (no triple jump, no upgrades). The avatar is drawn with the game's
 * frame lists (js/avatar-anims.js): first in the default look's own sheets
 * (js/avatar-vector-sheets.js), then, once painted, in the player's own look (#1551, pick A; ours:
 * js/builder/walk-look.js reads it through the site's read-only me/look, or this browser's solo look
 * when signed out, and paints base, jump and climb; ctx.look is the editor's api.look).
 *
 * Not here: items, animals and other players (none are colliders), street events and doors, the
 * camera's pack allowance. reach-graph.js loads on the first walk, as the editor loads it for the
 * reach map.
 *
 *   createWalkMode(ctx) -> { active, toggle(), start(), stop({ here }), key(e), dropAt(p), tick(frames), state() }
 */
import { frameSteps, stepAvatar, steerBody, JUMP_SPEED, WALK_MAX, OFF_LADDER_RATIO } from '../avatar-step.js?v=91deacc2';
import { createJumpState, queueJump, resolveQueuedJump, noteGrounded, ladderMount, dampingAlpha } from '../movement.js?v=e06f4800';
import { findClimbWallNear, ladderTopDeck, platformsScreen, isStandable, streetWidth, streetHeight } from '../street-model.js?v=4ded635c';
import { VECTOR_AVATAR } from '../avatar-vector-sheets.js?v=79e10294';
import { SHEET_FRAMES, ANIMS } from '../avatar-anims.js?v=88190182';
import { sourceFromUrl, frameTexture } from '../textures.js?v=70e1b100';
import { floorUnder } from './zone.js?v=bb61c8d6';

/** Where the feet sit in the view while walking: a little under the middle, as the game frames them. */
export const FEET_IN_VIEW = 0.66;
/** The camera's catch-up per 60 fps frame. */
export const FOLLOW_ALPHA = 0.18;
/** How far across a ladder can be and still be grabbed (the game's own). */
const LADDER_X = 28;

/** PURE: the camera that frames the feet (x, y in screen px) in a view of vw x vh world px, kept in the street. */
export function walkCamera(feet, vw, vh, W, H) {
  const want = { x: feet.x - vw / 2, y: feet.y - vh * FEET_IN_VIEW };
  const fit = (v, size, span) => (span <= size ? (span - size) / 2 : Math.max(0, Math.min(span - size, v)));
  return { x: fit(want.x, vw, W), y: fit(want.y, vh, H) };
}

/** PURE: the input this frame from the keys held: { dir: -1|0|1, up, down }. */
export function walkInput(keys) {
  const left = keys.has('ArrowLeft') || keys.has('a') || keys.has('A');
  const right = keys.has('ArrowRight') || keys.has('d') || keys.has('D');
  return {
    dir: left === right ? 0 : left ? -1 : 1,
    up: keys.has('ArrowUp'),
    down: keys.has('ArrowDown') || keys.has('s') || keys.has('S'),
  };
}

/** PURE: a fresh walker standing (or dropping) at x, y. */
export function newWalker(x, y, onGround = false) {
  return { body: { x, y, vx: 0, vy: 0, onGround, tripleJumping: false }, jump: createJumpState(0), climb: null, facing: 1, upAt: -Infinity, walked: 0, stoodOnLine: false, locked: false };
}

/**
 * PURE: one tick of the walker over a physics world (reach-graph.js streetWorld) at `now` ms,
 * `frames` 60 fps frames long. `input` is walkInput's; `jumpPressed` an edge press this tick;
 * `upPressed` an Up press this tick (a ladder grab). Mutates and returns the walker.
 */
export function walkStep(walker, world, { input, jumpPressed = false, upPressed = false, now = 0, frames = 1 }) {
  const w = walker;
  const b = w.body;
  const buff = world.buff;
  if (upPressed) w.upAt = now;
  if (jumpPressed) queueJump(w.jump, now);
  for (const dt of frameSteps(frames)) {
    if (w.climb) {
      // On a ladder: up and down at walking speed, sideways gets off, a jump goes straight up.
      const l = w.climb;
      if (input.dir) {
        w.climb = null;
        b.vx = input.dir * WALK_MAX * buff.speed * OFF_LADDER_RATIO;
        b.vy = (JUMP_SPEED * buff.jump) / 10;
        b.onGround = false;
        w.facing = input.dir;
      } else if (jumpPressed) {
        w.climb = null;
        b.vx = 0;
        b.vy = JUMP_SPEED * buff.jump;
        b.onGround = false;
        w.jump.queuedAt = null;
      } else {
        const v = (input.up ? -1 : input.down ? 1 : 0) * WALK_MAX * buff.speed * dt;
        b.x = l.x;
        b.y += v;
        b.vx = 0;
        b.vy = 0;
        if (b.y <= l.yTop) {
          const deck = ladderTopDeck(world.col(b.x), b.x, l.yTop, l.yBot);
          b.y = deck ?? l.yTop;
          w.climb = null;
          b.onGround = deck != null;
        } else if (b.y >= l.yBot && input.down) {
          b.y = Math.min(b.y, world.ground(b.x, l.yBot - 1, 0));
          w.climb = null;
          b.onGround = true;
        }
        if (w.climb) continue;
      }
    }
    // A ladder in reach takes Up (a fresh press) or Down, as the game's ladderMount.
    const near = findClimbWallNear(world.walls, b.x, b.y, LADDER_X);
    const mount = near ? ladderMount({
      up: input.up, down: input.down, near: true, locked: false, upPressedMs: now - w.upAt, onGround: b.onGround,
      onTopDeck: b.onGround && Math.abs(b.y - near.yTop) < 8, atBase: b.onGround && b.y >= near.yBot - 4,
    }) : '';
    if (mount) {
      w.climb = { x: near.x, yTop: near.yTop, yBot: near.yBot };
      b.x = near.x;
      b.vx = 0;
      b.vy = 0;
      b.onGround = false;
      if (mount === 'up') w.upAt = -Infinity;
      continue;
    }
    noteGrounded(w.jump, b.onGround, now);
    const j = resolveQueuedJump(w.jump, { now, grounded: b.onGround });
    if (j.ok) {
      b.vy = JUMP_SPEED * buff.jump * j.multiplier;
      b.onGround = false;
      w.upAt = -Infinity;
    }
    const before = b.x;
    steerBody(b, input.dir, buff, dt);
    if (input.dir) w.facing = input.dir;
    stepAvatar(b, { dt, buff, platforms: world.col(b.x), barriers: world.barriers, worldW: world.W, worldH: world.H, bodyScale: world.scale, ground: world.ground });
    w.walked += Math.abs(b.x - before);
    if (b.onGround && b.y < world.bottom - 1) w.stoodOnLine = true;
  }
  return w;
}

/** PURE: which sheet and cell draw the walker this tick: { sheet: 'base'|'jump'|'climb', cell }. */
export function walkFrame(walker, t) {
  const b = walker.body;
  const pick = (sheet, anim, fps) => {
    const list = ANIMS[anim];
    const frame = list[Math.floor((t / 1000) * fps) % list.length];
    return { sheet, cell: Math.max(0, SHEET_FRAMES[sheet].indexOf(frame)) };
  };
  if (walker.climb) {
    const moving = b.vy !== 0 || walker.climbMoving;
    return moving ? pick('climb', 'climb', 30) : { sheet: 'climb', cell: 0 };
  }
  if (!b.onGround) return b.vy < 0 ? pick('jump', 'jumpOver_lift', 30) : { sheet: 'jump', cell: SHEET_FRAMES.jump.indexOf(208) };
  if (Math.abs(b.vx) > 0.4) return pick('base', 'walk2x', 30);
  return { sheet: 'base', cell: SHEET_FRAMES.base.indexOf(ANIMS.idle0[0]) };
}

export function createWalkMode(ctx) {
  const { el, btn, PIXI } = ctx;
  const keys = new Set();
  let reach = null;
  let world = null;
  let worldFor = '';
  let walker = null;
  let saved = null;
  let started = 0;
  let edge = { jump: false, up: false };
  let tipSent = false;
  const sprite = new PIXI.Sprite();
  sprite.label = 'builder-walker';
  const textures = {};
  /** The player's own look once painted ({ from, textures, defs }, walk-look.js), else null: the default's sheets draw. */
  let own = null;
  /** Where the look came from: '' until read, then 'online', 'solo' or 'default'. */
  let lookFrom = '';
  let lookAsked = false;
  const sheetOf = (name) => own?.defs[name] || VECTOR_AVATAR.sheets[name];
  const cellsOf = (name) => own?.textures[name] || textures[name];
  /** Reads and paints the player's own look once (the first walk); the default draws meanwhile and on any failure. */
  async function ownLook() {
    if (lookAsked) return;
    lookAsked = true;
    try {
      const mod = await import('./walk-look.js?v=d9e64cda');
      const pick = await mod.readWalkLook({ look: typeof ctx.look === 'function' ? ctx.look : null });
      lookFrom = pick.from;
      own = await mod.bakeWalkLook(PIXI, pick);
    } catch {
      own = null;
      lookFrom ||= 'default';
    }
  }
  /** The default look's sheets, cut into cells on the first walk. */
  function loadSheets() {
    if (textures.base) return;
    for (const name of ['base', 'jump', 'climb']) {
      const sh = VECTOR_AVATAR.sheets[name];
      const source = sourceFromUrl(`${VECTOR_AVATAR.dir}${sh.file}`);
      textures[name] = Array.from({ length: sh.cells }, (_, i) => frameTexture(source, new PIXI.Rectangle((i % sh.cols) * sh.fw, Math.floor(i / sh.cols) * sh.fh, sh.fw, sh.fh)));
    }
  }

  // The banner over the canvas while walking, with buttons for touch (no keys there).
  const hold = (label, key) => {
    const b = btn(label, { class: 'builder-mini builder-walk-pad', 'data-walk-key': key });
    const down = (e) => { e.preventDefault(); keys.add(key); if (key === ' ') edge.jump = true; };
    const up = () => keys.delete(key);
    b.addEventListener('pointerdown', down);
    b.addEventListener('pointerup', up);
    b.addEventListener('pointerleave', up);
    b.addEventListener('pointercancel', up);
    return b;
  };
  const here = btn('Build here', { class: 'builder-mini', 'data-builder-walk-here': '', title: 'Back to building, with the view where you stand' });
  const back = btn('Back to building', { class: 'builder-mini builder-primary', 'data-builder-walk-back': '', 'aria-keyshortcuts': 'P Escape', title: 'Back to building where you were (P or Esc)' });
  const where = el('span', { class: 'builder-sub', 'data-builder-walk-where': '' });
  const banner = el('div', { class: 'builder-walk', role: 'region', 'aria-label': 'Walking', hidden: true, 'data-builder-walk': '' },
    el('p', { class: 'builder-walk-words', text: 'Walking. Arrows or A and D walk, Space or W jumps, Up and Down climb ladders. Click to drop in somewhere else.' }),
    el('div', { class: 'builder-row builder-wrap' }, hold('Left', 'ArrowLeft'), hold('Jump', ' '), hold('Right', 'ArrowRight'), hold('Up', 'ArrowUp'), hold('Down', 'ArrowDown'), where, here, back));
  here.addEventListener('click', () => stop({ here: true }));
  back.addEventListener('click', () => stop());

  async function physicsWorld() {
    const s = ctx.street();
    if (!s) return null;
    const key = `${ctx.streetId()}|${ctx.version()}`;
    if (world && worldFor === key) return world;
    if (!reach) reach = await import('./reach-graph.js?v=8756d44f');
    world = reach.streetWorld(s);
    worldFor = key;
    return world;
  }

  async function start() {
    if (walker) return;
    const s = ctx.street();
    if (!s) return ctx.say('Open a street first, then walk it.');
    let w;
    try { w = await physicsWorld(); } catch { return ctx.say('Walking did not start. Try again in a moment.', 'bad'); }
    if (!w) return;
    loadSheets();
    ownLook();
    const cam = ctx.cam();
    saved = { ...cam };
    const { w: vw, h: vh } = ctx.viewSize();
    const centre = { x: cam.x + vw / 2, y: cam.y + vh / 2 };
    const x = Math.max(24, Math.min(w.W - 24, centre.x));
    const spot = floorUnder(platformsScreen(s), x, Math.max(0, centre.y), isStandable);
    // Onto the line under the view centre; with none under it, drop from the centre.
    const onLine = spot && Math.abs(spot.x - x) < 2;
    walker = newWalker(x, onLine ? spot.y : Math.max(0, Math.min(w.H, centre.y)), Boolean(onLine));
    started = performance.now();
    tipSent = false;
    keys.clear();
    edge = { jump: false, up: false };
    cam.zoom = 1;
    ctx.zoomChanged();
    const view = ctx.viewSize();
    Object.assign(cam, walkCamera(walker.body, view.w, view.h, streetWidth(s), streetHeight(s)));
    banner.hidden = false;
    ctx.changed(true);
    ctx.canvas.focus();
  }

  function stop({ here: atAvatar = false } = {}) {
    if (!walker) return;
    const cam = ctx.cam();
    const feet = { ...walker.body };
    walker = null;
    keys.clear();
    sprite.parent?.removeChild(sprite);
    banner.hidden = true;
    if (saved) {
      cam.zoom = saved.zoom;
      if (atAvatar) {
        const { w: vw, h: vh } = ctx.viewSize();
        cam.x = feet.x - vw / 2;
        cam.y = feet.y - vh * FEET_IN_VIEW;
      } else {
        cam.x = saved.x;
        cam.y = saved.y;
      }
      ctx.zoomChanged();
    }
    saved = null;
    ctx.changed(false);
    ctx.canvas.focus();
  }

  /** The editor's keydown, first: true when walking took the key. */
  function key(e) {
    if (!walker) return false;
    const k = e.key;
    if (e.ctrlKey || e.metaKey) return false;
    if (k === 'p' || k === 'P' || k === 'Escape') { e.preventDefault(); stop(); return true; }
    if (k === ' ' || k === 'w' || k === 'W' || k === 'ArrowUp') {
      e.preventDefault();
      if (!e.repeat) { edge.jump = k !== 'ArrowUp' || !nearLadder(); if (k === 'ArrowUp') edge.up = true; }
      keys.add(k === 'w' || k === 'W' ? ' ' : k);
      return true;
    }
    if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'a', 'A', 'd', 'D', 's', 'S'].includes(k)) { e.preventDefault(); keys.add(k); return true; }
    // Every other key does nothing while walking (no edits behind the avatar's back).
    return true;
  }
  const nearLadder = () => Boolean(world && walker && findClimbWallNear(world.walls, walker.body.x, walker.body.y, LADDER_X));
  document.addEventListener('keyup', (e) => {
    keys.delete(e.key);
    if (e.key === 'w' || e.key === 'W') keys.delete(' ');
    if (e.key?.length === 1) { keys.delete(e.key.toLowerCase()); keys.delete(e.key.toUpperCase()); }
  });
  addEventListener('blur', () => keys.clear());

  /** A click while walking drops the avatar there (screen px). */
  function dropAt(p) {
    if (!walker || !world) return;
    walker.body.x = Math.max(24, Math.min(world.W - 24, p.x));
    walker.body.y = Math.max(0, Math.min(world.H, p.y));
    walker.body.vx = 0;
    walker.body.vy = 0;
    walker.body.onGround = false;
    walker.climb = null;
  }

  /** Every frame (the editor's ticker, before it places the world): step, draw, follow. */
  function tick(frames) {
    if (!walker) return;
    const s = ctx.street();
    if (!s || !ctx.view()) return stop();
    if (worldFor !== `${ctx.streetId()}|${ctx.version()}`) {
      // The street changed under the avatar (an edit, an agent's op): walk the new one.
      if (reach) { world = reach.streetWorld(s); worldFor = `${ctx.streetId()}|${ctx.version()}`; }
    }
    const now = performance.now() - started;
    walkStep(walker, world, { input: walkInput(keys), jumpPressed: edge.jump, upPressed: edge.up, now, frames });
    walker.climbMoving = Boolean(walker.climb) && (keys.has('ArrowUp') || keys.has('ArrowDown') || keys.has('s') || keys.has('S'));
    edge = { jump: false, up: false };
    if (!tipSent && walker.stoodOnLine && walker.walked > 64) { tipSent = true; ctx.walked?.(); }
    // The avatar between the street and its front layers, as the game's entity layer.
    const v = ctx.view();
    const host = ctx.world;
    if (sprite.parent !== host && v.frontView?.parent === host) host.addChildAt(sprite, host.getChildIndex(v.frontView));
    const f = walkFrame(walker, now);
    const sh = sheetOf(f.sheet);
    sprite.texture = cellsOf(f.sheet)[f.cell] || cellsOf('base')[14];
    sprite.anchor.set(sh.midX / sh.fw, sh.feetY / sh.fh);
    sprite.scale.set((walker.facing < 0 ? -1 : 1) * world.scale, world.scale);
    sprite.position.set(walker.body.x, walker.body.y);
    const cam = ctx.cam();
    const { w: vw, h: vh } = ctx.viewSize();
    const want = walkCamera(walker.body, vw, vh, world.W, world.H);
    const a = dampingAlpha(FOLLOW_ALPHA, frames);
    cam.x += (want.x - cam.x) * a;
    cam.y += (want.y - cam.y) * a;
    const at = ctx.worldPoint(walker.body);
    where.textContent = `x ${at.x}, y ${at.y}`;
  }

  return {
    get active() { return Boolean(walker); },
    banner,
    toggle: () => (walker ? stop() : start()),
    start,
    stop,
    key,
    dropAt,
    tick,
    state: () => (walker ? { active: true, x: Math.round(walker.body.x), y: Math.round(walker.body.y), onGround: walker.body.onGround, climbing: Boolean(walker.climb), walked: Math.round(walker.walked), look: lookFrom, ownLook: Boolean(own) } : { active: false }),
  };
}
