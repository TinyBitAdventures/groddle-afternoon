/**
 * Glitch's Collision-triggered Physics Changers (items/physics.js; rules, data and the census of
 * all 20 in js/physics-changers.js; player report #992). Walk into a changer's box and its physics
 * are yours (addCTPCPhysics): the Kristel Kaos hot spring throws you up to the floating islands
 * (gravity x-2 for 1.8 s), Oppidan Avenue's model town shrinks you and its caves put you back.
 * Everything a changer gave ends when you leave the street (is_permanent 0).
 *
 * Online, the client told the street a player's pc_scale (inc_physics.js sendPhysicsAdjustments,
 * pc_physics_changes); here another player standing in a region changer's box is drawn at its
 * scale (realtime-feature asks remoteAvatarScale with where they stand), so the model town shows
 * everyone small with no server change.
 *
 * QA: ?autostart=1&questoffer=off&streetdemo=GDOB5HTH1ID2MTL&streetx=870&streety=1670 (into the
 *   spring); streetdemo=GDOHDJ84BST2UI2&streetx=2268&streety=780 (the town). Canvas data:
 *   physicsChangers (ids on the street), physicsChangerLast (the last one touched),
 *   physicsChangerScale, physicsChangerGravity.
 */

import {
  addChanger,
  changerCheck,
  changersOn,
  liveEffects,
  regionScaleAt,
  stackedChangers,
} from '../physics-changers.js?v=3e5ce031';
import { AVATAR_BODY_H } from '../avatar-step.js?v=be005f55';

export const PHYSICS_CHANGERS_FEATURE_ID = 'physics-changers';

const DATA_MS = 250;

let changers = [];
let effects = {};
let inside = new Set();
let prev = null;
let last = '';
let lastData = 0;
let scale = { player: null, base: 1, applied: 1 };

function stepScale(engine, want) {
  const p = engine.player;
  if (!p) return;
  if (scale.player !== p) scale = { player: p, base: p.baseScale, applied: 1 };
  if (want === scale.applied) return;
  // Something else re-based the avatar (the character builder): adopt its base.
  if (Math.abs(p.baseScale - scale.base * scale.applied) > 1e-6) scale.base = p.baseScale / scale.applied;
  p.baseScale = scale.base * want;
  scale.applied = want;
}

function restoreScale() {
  const p = scale.player;
  if (p && !p.destroyed && scale.applied !== 1) p.baseScale = scale.base;
  scale = { player: null, base: 1, applied: 1 };
}

function clear() {
  restoreScale();
  changers = [];
  effects = {};
  inside = new Set();
  prev = null;
}

function publish(engine, now = Date.now(), force = false) {
  if (!force && now - lastData < DATA_MS) return;
  lastData = now;
  const s = stackedChangers(effects, now);
  engine.setData?.('physicsChangers', changers.map((c) => c.id).join(','));
  engine.setData?.('physicsChangerLast', last);
  engine.setData?.('physicsChangerScale', s.pc_scale);
  engine.setData?.('physicsChangerGravity', s.gravity);
}

const noChangers = (street, engine) => !street || engine?.transientInstance?.() || engine?.homeContext?.().inHome;

export const physicsChangersFeature = {
  id: PHYSICS_CHANGERS_FEATURE_ID,

  onStreetEnter(street, engine) {
    clear();
    if (!noChangers(street, engine)) changers = changersOn(street.tsid);
    publish(engine, Date.now(), true);
  },

  onStreetClear() {
    clear();
  },

  onTick(_dtMs, _now, engine) {
    if (!changers.length || !engine.started || !engine.player) return;
    const t = Date.now();
    const p = engine.player;
    const cur = { x: p.x, y: p.y };
    const check = changerCheck(changers, prev, cur, inside, AVATAR_BODY_H * scale.applied);
    inside = check.inside;
    for (const c of check.entered) {
      effects = addChanger(effects, c, t);
      last = c.id;
    }
    effects = liveEffects(effects, t);
    prev = cur;
    stepScale(engine, stackedChangers(effects, t).pc_scale);
    publish(engine, t, check.entered.length > 0);
  },

  physics() {
    if (!changers.length) return null;
    const s = stackedChangers(effects, Date.now());
    if (s.gravity === 1 && s.vx_max === 1 && s.vy_jump === 1 && s.vy_max === 1) return null;
    return { speed: s.vx_max, jump: s.vy_jump, gravity: s.gravity, ...(s.vy_max !== 1 ? { vyMax: s.vy_max } : {}) };
  },

  /** The avatar's collision height against normal while a changer shrinks it (game.js physics). */
  avatarBodyScale() {
    return scale.player && scale.applied !== 1 ? scale.applied : null;
  },

  /** Another player's scale where they stand (realtime-feature), from a region changer; null elsewhere. */
  remoteAvatarScale(_id, at) {
    if (!at || !changers.length) return null;
    const k = regionScaleAt(changers, at.x, at.y);
    return k != null && k !== 1 ? k : null;
  },

  /** QA / tests. */
  _state() {
    return { changers: changers.map((c) => c.id), effects: { ...effects }, last, scale: scale.applied };
  },
};
