/**
 * Glitch's Collision-triggered Physics Changer (items/physics.js; player report #992, register
 * R61). Pure rules and data: no Pixi, no DOM; features/physics-changers-feature.js runs them.
 *
 * What the source says (items/physics.js, the whole file):
 * - A hidden street item with a hit box (`width` x `height` instance props, onPropsChanged
 *   apiSetHitBox). Each instance carries percentages of the normal physics: gravity, vx_max,
 *   vy_max, vy_jump, the accelerations and frictions, pc_scale, jetpack (0/1), y_cam_offset, and
 *   `duration` (seconds; 0 lasts until you leave), `is_permanent`, `removes_ctpc_effects` (1 by
 *   default) and a state (0 switches it off).
 * - onPlayerCollision: pc.addCTPCPhysics(hash, this.tsid) (players/inc_physics.js 268-274 and
 *   addPhysics 226-245): a changer that removes CTPC effects clears every other changer's first;
 *   the record is keyed by the changer, ends after duration_ms, and is dropped when you leave the
 *   street unless permanent. makeStackedPhysics (306-370) averages each percentage over the
 *   records that set it to something other than 1; a 0 overrides them all.
 *
 * What was lost: the location files (streets/mnt/stos/location_data/L*.xml) list 20 changers on
 * 11 streets as bare objrefs, with no x, y or instance props, and no other archive holds them.
 * PHYSICS_CHANGER_CENSUS says, street by street, what each is in the remake; the changers that
 * can be put back from the street's own art and the footage are in PHYSICS_CHANGERS.
 */

import { sweptTouch } from './random-holes.js?v=e979c4ae';

export const KRISTEL_KAOS_TSID = 'GDOB5HTH1ID2MTL';
export const OPPIDAN_AVENUE_TSID = 'GDOHDJ84BST2UI2';

/** items/physics.js initInstanceProps: the 10 x 10 hit box and every percentage at 1. */
export const CHANGER_DEFAULTS = Object.freeze({ w: 10, h: 10, durationMs: 0, removesOthers: true });

/** The percentages a changer can set (PhysicsSettables.as, physics.js instancePropsDef). */
export const CHANGER_PERCENTAGES = Object.freeze(['gravity', 'vx_max', 'vy_max', 'vy_jump', 'pc_scale']);

const changer = (fields) => Object.freeze({ ...CHANGER_DEFAULTS, ...fields, set: Object.freeze({ ...fields.set }) });

/**
 * The changers put back. Screen space (street x - bounds.l, y - bounds.t), a box bottom-centre
 * x, y and w x h, as the street's other boxes.
 *
 * Kristel Kaos (The Seams; L file objref IDOCHLLM1ID23SA): the hot spring in the stump. Its pool
 * floor is plat_1317843356782 (x -181..-79, y -324) between the bowl's sides (781, 783), under
 * the three steam_stream decos (x -197, -122, -83); the box is that bowl, x -200..-60.
 * Footage (reference only): tZcmUpqHzfs 0:32.6, a player drops into the pool and is thrown out of
 * the top of the screen, still rising at 0:34.5, and lands on the log to the right at 0:35.5;
 * 2zU1cFB08wc 0:28-0:52, a crowd rides it again and again, players fall back into the pool and go
 * up again, and some stand on the floating islands (plats at y -1439..-1475 over the pool).
 * Props: not archived. OUR OWN reading of the footage, measured as follows: gravity x-2 (the value
 * Tiny Speck's own Random Hole throw uses, random_hole.js addCTPCPhysics) and the duration set so
 * every throw clears the islands' tops (1127 px over the pool floor), the fall back in included,
 * and peaks 2 to 2.5 s after the splash, as both videos show. Stepped with js/avatar-step.js on the
 * street's own lines (tests/physics-changers-992.test.js): 1.6 s stops 20-40 px under the islands
 * when you fall back in from a throw, 1.8 s clears them by about 100 px and peaks 2.4 s in.
 *
 * Oppidan Avenue (The Seams; IDOHE4B4BST27R3, IDOHDQB4BST27QL, IDOHDNB4BST27PA, IDOHDTB4BST27QG):
 * the city between the two caves is a model town. Footage QTq-0yyx_JU: in the left cave the
 * avatar is 92 px tall (1:06); through the beam, in the city, 32 px (1:40, standing on a roof),
 * and normal again in the right cave (2:18). Four changers for the four ways in and out (the four
 * alcove teleporters, js/seam-teleporters.js): each city half shrinks you to pc_scale 0.35 (the
 * measured 32 / 92; OUR OWN reading), each cave puts you back (1). Each box covers its whole
 * region, so arriving there any way (a teleporter, a login, /stuck) sets the size the region had.
 */
export const PHYSICS_CHANGERS = Object.freeze([
  changer({
    id: 'IDOCHLLM1ID23SA', tsid: KRISTEL_KAOS_TSID, label: 'Kristel Kaos hot spring',
    x: 870, y: 1676, w: 140, h: 60, durationMs: 1800, set: { gravity: -2 },
  }),
  changer({
    id: 'IDOHE4B4BST27R3', tsid: OPPIDAN_AVENUE_TSID, label: 'Oppidan Avenue left cave', region: true,
    x: 400, y: 1000, w: 800, h: 1000, set: { pc_scale: 1 },
  }),
  changer({
    id: 'IDOHDQB4BST27QL', tsid: OPPIDAN_AVENUE_TSID, label: 'Oppidan Avenue city, left half', region: true,
    x: 2268, y: 1000, w: 1463, h: 1000, set: { pc_scale: 0.35 },
  }),
  changer({
    id: 'IDOHDNB4BST27PA', tsid: OPPIDAN_AVENUE_TSID, label: 'Oppidan Avenue city, right half', region: true,
    x: 3728, y: 1000, w: 1455, h: 1000, set: { pc_scale: 0.35 },
  }),
  changer({
    id: 'IDOHDTB4BST27QG', tsid: OPPIDAN_AVENUE_TSID, label: 'Oppidan Avenue right cave', region: true,
    x: 5624, y: 1000, w: 753, h: 1000, set: { pc_scale: 1 },
  }),
]);

const row = (tsid, label, ids, status, how) => Object.freeze({ tsid, label, ids: Object.freeze(ids), status, how });

/**
 * Every changer the location files list (20 on 11 streets), and what it is in the remake:
 * - 'here': put back in PHYSICS_CHANGERS.
 * - 'wired': run by a module that rebuilt it.
 * - 'street': the street's own PhysicsSetting (street JSON `physics`, G*.xml) already gives the
 *   movement the street is known for; what the changer changed on top is not on record.
 * - 'inert': nothing on record says where it stood or what it did.
 */
export const PHYSICS_CHANGER_CENSUS = Object.freeze([
  row(KRISTEL_KAOS_TSID, 'Kristel Kaos', ['IDOCHLLM1ID23SA'], 'here', 'the hot spring throw (#992)'),
  row(OPPIDAN_AVENUE_TSID, 'Oppidan Avenue', ['IDOHE4B4BST27R3', 'IDOHDQB4BST27QL', 'IDOHDNB4BST27PA', 'IDOHDTB4BST27QG'], 'here', 'the model town shrinks you, the caves put you back'),
  row('GHVQMS17V813FN7', 'Fernucopia', ['INVRGD37V813SD1'], 'wired', 'puzzle-triggers.json whistle_stand: spring_01 (gravity x-2.2 for 1.3 s) and the jetpack up the shaft'),
  row('GA96OS42D6F3M9P', 'Piano Party', ['IA96QN82D6F3ANI', 'IA96QF82D6F3AM3', 'IA96S182D6F3ASC', 'IA96QJ82D6F3AM4'], 'street', 'the float over the keyboard is the street setting: jetpack, gravity 348, pc_scale 0.803'),
  row('GHFCS002GN63BRB', 'Starlit Night', ['IHFCS402GN63BSQ'], 'street', 'a Paradise course: js/paradise-flight.js flies it with the street setting (jetpack, pc_scale 0.702)'),
  row('GHFCVOD2GN631RJ', 'Starlit Night', ['IHFCVSD2GN631TM'], 'street', 'a Paradise course: js/paradise-flight.js flies it with the street setting (jetpack, pc_scale 0.702)'),
  row('GDOBUP8IR8E2IPH', 'Toxic Moon', ['IDOBVJAIR8E2ORE'], 'street', 'the moon\'s low gravity is the street setting (gravity 346, vy_jump -332), js/party-spaces.js'),
  row('GDOU1UON87E3K2T', 'uutiif', ['IDOU2AQN87E3RIR', 'IDOU2DQN87E3RI8'], 'street', 'the float between the rocks is the street setting: jetpack, gravity 319, pc_scale 0.457 (footage T895Gy9bQsI shows no other change)'),
  row('GHVP8TCLT40336S', 'Blooian', ['INVJ5KELT4039LT', 'INVJ6LELT4039OQ'], 'street', 'the colour level\'s small avatar is the street setting (pc_scale 0.41)'),
  row('GHVCKEPHO403BN5', 'Orangian', ['INV6LORHO403ES1', 'INV6LMRHO403ERH'], 'street', 'the colour level\'s small avatar is the street setting (pc_scale 0.41)'),
  row('GHVGSE15MQA2OGE', 'Boda Apta', ['IIFT2QJ1P843U7R'], 'inert', 'no footage, event or art on record; normal physics, no trap'),
]);

const sameTsid = (a, b) => String(a || '').slice(1) === String(b || '').slice(1);

/** The changers put back on a street (either TSID prefix). */
export function changersOn(tsid) {
  return PHYSICS_CHANGERS.filter((c) => sameTsid(tsid, c.tsid));
}

/** PURE: whether the feet's path from `from` to `to` touched the changer's box (random-holes sweptTouch). */
export function touchesChanger(c, from, to, bodyH = 80) {
  return sweptTouch(c, from, to, bodyH);
}

/**
 * PURE: the changers entered this frame (touching now, not touching last frame: a collision
 * fires once as you come into the box) and the set touching now.
 */
export function changerCheck(changers, from, to, inside = new Set(), bodyH = 80) {
  const now = new Set();
  const entered = [];
  for (const c of changers || []) {
    if (!touchesChanger(c, from, to, bodyH)) continue;
    now.add(c.id);
    if (!inside.has(c.id)) entered.push(c);
  }
  return { entered, inside: now };
}

/**
 * PURE: addCTPCPhysics. `effects` maps changer id -> { set, until }; a changer that removes CTPC
 * effects (the default) clears the others first. Returns the new map.
 */
export function addChanger(effects, c, now = Date.now()) {
  const next = c.removesOthers ? {} : { ...effects };
  next[c.id] = { set: c.set, until: c.durationMs > 0 ? now + c.durationMs : Infinity };
  return next;
}

/** PURE: the running effects (expired ones dropped). */
export function liveEffects(effects = {}, now = Date.now()) {
  return Object.fromEntries(Object.entries(effects).filter(([, e]) => e.until > now));
}

/**
 * PURE: makeStackedPhysics over the running effects: each percentage averaged over the records
 * that set it other than 1, a 0 overriding them all; 1 where none does.
 */
export function stackedChangers(effects = {}, now = Date.now()) {
  const out = {};
  for (const key of CHANGER_PERCENTAGES) {
    let t = 0;
    let c = 0;
    for (const e of Object.values(effects)) {
      if (!(e.until > now)) continue;
      const v = Number(e.set?.[key]);
      if (!Number.isFinite(v) || v === 1) continue;
      if (v === 0) {
        t = 0;
        c = 1;
        break;
      }
      t += v;
      c += 1;
    }
    out[key] = c ? t / c : 1;
  }
  return out;
}

/** The scale a region changer gives whoever stands in it (another player online), or null. */
export function regionScaleAt(changers, x, y) {
  for (const c of changers || []) {
    if (!c.region || !Number.isFinite(c.set.pc_scale)) continue;
    if (x >= c.x - c.w / 2 && x <= c.x + c.w / 2 && y <= c.y && y >= c.y - c.h) return c.set.pc_scale;
  }
  return null;
}
