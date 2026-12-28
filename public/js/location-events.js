/**
 * Per-street physics and location event scripts (pure: no DOM, no Pixi).
 *
 * Sources (CC0):
 * - tinyspeck/glitch-locations G*.xml `<object id="physics">`: the location's
 *   full PhysicsSetting (103 streets). The client used it in place of the
 *   `normal` preset (NetController.as; PhysicsController.setUpPCPhysicsForLocation)
 *   and multiplied any player adjustments into it (setPcPhysics).
 * - GSJS config_base.js physics_configs.normal: the defaults below.
 * - glitch-client AvatarPhysicsHandler.as: vy is capped at +/-vy_max (x2 up
 *   while triple jumping), friction_air drags vx and vy in the air, jetpack
 *   lets every airborne jump press push again (half force while rising),
 *   multiplier_3_jump scales the triple-jump boost, pc_scale the avatar.
 * - L*.xml `dynamic.events`: named events, each an ordered `actions` hash
 *   run by locations/inc_events.js events_broadcast (deco_show/hide, plat and
 *   wall perms, chained/delayed events, flags with early exit, physics via
 *   players/inc_physics.js physics_event_run, sounds, VOG text, code).
 * - Event triggers: location.js fires instance_created, first_player_enter
 *   and player_enter on arrival. Everything else is fired by items (the
 *   Collision-triggered Event Box `cteb.js` onEnter/onExit, quoins, light
 *   beams, buttons) whose positions and instanceProps were not archived.
 *
 * The remake's movement runs in px per 60 fps frame (js/avatar-step.js: the
 * normal preset's gravity, vy_jump, vy_max and friction_air converted, walk
 * 4.4), so source settings become multipliers against the normal preset
 * rather than raw px/s values.
 */
import { decodeEntities } from './html-text.js?v=4835aba1';

/** config_base.js physics_configs.normal. */
export const NORMAL_PHYSICS = Object.freeze({
  vx_max: 335,
  vy_max: 670,
  gravity: 1190,
  vy_jump: -570,
  vx_accel_add_in_floor: 0.3,
  vx_accel_add_in_air: 0.22,
  friction_floor: 4.3,
  friction_air: -0.22,
  friction_thresh: 80,
  vx_off_ladder: 300,
  pc_scale: 1,
  item_scale: 1,
  jetpack: 0,
  y_cam_offset: 150,
  can_3_jump: 0,
  multiplier_3_jump: 1,
  can_wall_jump: 0,
});

/** config_base.js physics_settables. */
export const PHYSICS_PERCENTAGES = Object.freeze([
  'vx_max', 'vy_max', 'gravity', 'vy_jump', 'vx_accel_add_in_floor', 'vx_accel_add_in_air',
  'friction_floor', 'friction_air', 'friction_thresh', 'vx_off_ladder', 'pc_scale', 'item_scale',
  'y_cam_offset', 'multiplier_3_jump',
]);
export const PHYSICS_BOOLEANS = Object.freeze(['jetpack', 'can_3_jump', 'can_wall_jump']);

/** Events location.js fires on arrival, in order (instance first). */
export const ARRIVAL_EVENTS = Object.freeze(['instance_created', 'first_player_enter', 'player_enter']);
/** Arrival events that carry the arriving player (target_pc). */
const TARGETED_ARRIVALS = new Set(['player_enter']);

/** Chained events stop here (a looping script cannot hang the frame). */
export const MAX_EVENT_DEPTH = 24;

/**
 * Streets whose events and physics another system already runs: the party
 * spaces lane (eight templates), Paradise courses, A Summer's Day, The Greedy
 * Street Spirit, and Winter Walk. Transient instances and feature scenes are
 * skipped at runtime as well.
 */
export const OWNED_STREETS = Object.freeze({
  GDOBUP8IR8E2IPH: 'party', GDOE67MFL6E2FBR: 'party', GDOGBH4BG1E2BM0: 'party',
  GDOGNQICG1E2PNI: 'party', GDOK0A8OG1E2C7O: 'party', GUVNGTHAGP93U34: 'party',
  GUVU11R1HP9341R: 'party', GDOOS17UPNJ2HT7: 'party',
  GHFQOLEIHN63P27: 'paradise', GHFCVOD2GN631RJ: 'paradise', GHFCS002GN63BRB: 'paradise',
  GNVV9IM8PL4301V: 'summers-day',
  GNVD57N9ERF3TNH: 'greedy-street-spirit',
  GIFH2AKJ5I735SV: 'winter-walk', GIFNNTRK1073PQ6: 'winter-walk',
  GIFTESTERSLAB01: 'tester-lab',
  GIEVENTHALL0001: 'host-event', GIEVENTSTAFF001: 'host-event',
});

export function streetOwner(tsid) {
  if (!tsid) return null;
  const key = String(tsid).replace(/^L/, 'G');
  return OWNED_STREETS[key] || null;
}

/* ------------------------------------------------------------------ */
/* XML helpers (the archive's flat <object id> / scalar format)        */
/* ------------------------------------------------------------------ */


/** Body of the first `<object id="id">` at or after `from`, matching nesting. */
export function objectBodyById(xml, id, from = 0) {
  const at = xml.indexOf(`<object id="${id}">`, from);
  if (at < 0) return null;
  const tag = /<object id="[^"]*">|<\/object>/g;
  tag.lastIndex = at;
  let depth = 0;
  let start = -1;
  let m;
  while ((m = tag.exec(xml))) {
    if (m[0].startsWith('<object')) {
      if (depth === 0) start = m.index + m[0].length;
      depth += 1;
    } else {
      depth -= 1;
      if (depth === 0) return xml.slice(start, m.index);
    }
  }
  return null;
}

/** Direct child objects of a body, in document order: [{ id, body }]. */
export function childObjects(body) {
  const out = [];
  const tag = /<object id="([^"]*)">|<\/object>/g;
  let depth = 0;
  let current = null;
  let start = 0;
  let m;
  while ((m = tag.exec(body))) {
    if (m[0].startsWith('<object')) {
      if (depth === 0) {
        current = m[1];
        start = m.index + m[0].length;
      }
      depth += 1;
    } else {
      depth -= 1;
      if (depth === 0 && current != null) {
        out.push({ id: current, body: body.slice(start, m.index) });
        current = null;
      }
    }
  }
  return out;
}

/** Typed scalars that are direct children of a body (nested objects skipped). */
export function directScalars(body) {
  let flat = body;
  for (const child of childObjects(body)) flat = flat.replace(child.body, '');
  const out = {};
  for (const m of flat.matchAll(/<(int|dbl|str|bool) id="([^"]+)">([^<]*)<\/\1>|<null id="([^"]+)"\/>/g)) {
    if (m[4]) {
      out[m[4]] = null;
      continue;
    }
    const [, type, key, raw] = m;
    if (type === 'str') out[key] = decodeEntities(raw);
    else if (type === 'bool') out[key] = raw === 'true';
    else out[key] = Number(raw);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Street physics                                                      */
/* ------------------------------------------------------------------ */

/**
 * The G*.xml location physics block, normalized to the settable names
 * (pc_and_item_scale is the old pc_scale name, PhysicsSetting.updateFromAnonymous).
 * Missing fields take the normal value (NetController.as fills them in).
 * @returns {object|null}
 */
export function parseStreetPhysics(xml) {
  const body = objectBodyById(String(xml || ''), 'physics');
  if (body == null) return null;
  const raw = directScalars(body);
  const out = { ...NORMAL_PHYSICS };
  if ('pc_and_item_scale' in raw && Number.isFinite(Number(raw.pc_and_item_scale))) {
    out.pc_scale = Number(raw.pc_and_item_scale);
  }
  for (const key of Object.keys(NORMAL_PHYSICS)) {
    if (!(key in raw) || raw[key] == null) continue;
    const value = raw[key];
    out[key] = PHYSICS_BOOLEANS.includes(key) ? (value === true || Number(value) === 1 ? 1 : 0) : Number(value);
  }
  return out;
}

/** Only the fields that differ from normal (what a street actually changes). */
export function physicsDelta(setting) {
  const out = {};
  for (const [key, normal] of Object.entries(NORMAL_PHYSICS)) {
    if (setting && key in setting && Number(setting[key]) !== Number(normal)) out[key] = setting[key];
  }
  return out;
}

/**
 * Multiply player adjustments into a location setting (PhysicsController.setPcPhysics):
 * percentages multiply, booleans only ever switch on.
 */
export function applyPhysicsAdjustments(setting, adjustments = {}) {
  const out = { ...NORMAL_PHYSICS, ...(setting || {}) };
  for (const [key, value] of Object.entries(adjustments || {})) {
    if (PHYSICS_BOOLEANS.includes(key)) {
      if (value === true || Number(value) === 1) out[key] = 1;
    } else if (PHYSICS_PERCENTAGES.includes(key) && Number.isFinite(Number(value))) {
      out[key] = out[key] * Number(value);
    }
  }
  return out;
}

/**
 * Movement multipliers for the remake (feature host physics()) from an
 * effective PhysicsSetting. Jump is the full vy_jump: the shared stepper bounds
 * vy at vy_max after the launch frame's gravity, as AvatarPhysicsHandler
 * boundAvatarVelocities 433-442 does (so a triple jump on a low-cap street
 * still gets its x2 room). airFriction is the signed friction_air.
 */
export function physicsMultipliers(setting) {
  const s = { ...NORMAL_PHYSICS, ...(setting || {}) };
  const n = NORMAL_PHYSICS;
  const ratio = (a, b) => (Number.isFinite(a) && b ? a / b : 1);
  const accel = (a, base) => (a > 0 ? Math.sqrt(a / base) : 0.05);
  return {
    speed: ratio(s.vx_max, n.vx_max),
    jump: ratio(Math.abs(s.vy_jump), Math.abs(n.vy_jump)),
    gravity: ratio(s.gravity, n.gravity),
    vyMax: ratio(Math.abs(s.vy_max), n.vy_max),
    accel: accel(s.vx_accel_add_in_floor, n.vx_accel_add_in_floor),
    // #987: the air is the client's own rule (js/avatar-step.js steerBody), so add_in_air is a plain ratio.
    airAccel: Math.max(0, ratio(s.vx_accel_add_in_air, n.vx_accel_add_in_air)),
    friction: Math.max(0, ratio(s.friction_floor, n.friction_floor)),
    frictionThresh: Math.max(0, ratio(s.friction_thresh, n.friction_thresh)),
    airDrag: s.friction_air > 0 ? s.friction_air : 0,
    airFriction: Number.isFinite(s.friction_air) ? s.friction_air : n.friction_air,
    jetpack: Number(s.jetpack) === 1 || s.jetpack === true,
    tripleJump: Number.isFinite(s.multiplier_3_jump) ? Math.max(0, s.multiplier_3_jump) : 1,
    scale: s.pc_scale > 0 ? s.pc_scale : 1,
  };
}

/* ------------------------------------------------------------------ */
/* Location events                                                     */
/* ------------------------------------------------------------------ */

/**
 * Action keys run in document order. GSJS events_broadcast walks
 * `for (var i in ev.actions)` (insertion order), and the archived XML was
 * written from that same object. Key names do not carry the order: 201 of
 * 1,108 multi-step events list keys out of string order, e.g. Le Misérable's
 * p1_red_1_on runs a3 (win gate), a2 (previous-colour gate), a1 (light), a4,
 * and LHFRK14DDU53RQQ's a1 ... a13 would put a10 before a2 if sorted.
 */
export function orderedActionKeys(keys) {
  return [...keys];
}

const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

/**
 * GSJS code actions the remake can run, recognised statement by statement.
 * Anything else (stateful puzzles, item spawns, god-only debugging
 * teleports, inverted gravity) comes back unsupported with a reason.
 */
export function parseEventCode(code) {
  const src = String(code || '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .trim();
  if (!src) return { type: 'noop' };
  if (/^if\s*\(\s*pc\.is_god\s*\)/.test(src)) return { type: 'code', supported: false, reason: 'god-only' };
  const steps = [];
  const statements = src.split(/;\s*|\n+/).map((s) => s.trim()).filter(Boolean);
  for (const stmt of statements) {
    let m;
    if (/^delete pc\.\w+$/.test(stmt)) continue;
    if ((m = stmt.match(/^pc\.teleportToLocation\(\s*['"]([A-Z0-9]+)['"]\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*\)$/))) {
      steps.push({ type: 'teleport', tsid: m[1], x: Number(m[2]), y: Number(m[3]) });
      continue;
    }
    // A quote escaped inside the string does not end it ('<font color=\'#000000\'>Regular ...').
    if ((m = stmt.match(/^pc\.sendActivity\(\s*(['"])((?:\\.|(?!\1)[^\\])*)\1/))) {
      steps.push({ type: 'activity', text: m[2].replace(/\\(.)/g, '$1').replace(/<[^>]+>/g, '') });
      continue;
    }
    if ((m = stmt.match(/^pc\.quests_set_flag\(\s*['"]([\w:]+)['"]\s*\)$/))) {
      steps.push({ type: 'quest_flag', flag: m[1] });
      continue;
    }
    if ((m = stmt.match(/^pc\.announce_music_stop\(\s*['"](\w+)['"]/))) {
      steps.push({ type: 'stop_sound', name: m[1] });
      continue;
    }
    // A quoin set down by the script (Radial Heights' hide_cover and spawn_reward events): where,
    // and the instance props it sets (items/quoin.js onPropsChanged applies a class_name's preset).
    if ((m = stmt.match(/^var\s+(\w+)\s*=\s*loc\.createItemStack\(\s*['"]quoin['"]\s*,\s*1\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*\)$/))) {
      steps.push({ type: 'quoin', x: Number(m[2]), y: Number(m[3]), props: {}, _var: m[1] });
      continue;
    }
    if ((m = stmt.match(/^(\w+)\.setInstanceProp\(\s*['"](\w+)['"]\s*,\s*(?:['"]([^'"]*)['"]|(-?\d+(?:\.\d+)?))\s*\)$/))) {
      const quoin = steps[steps.length - 1];
      if (quoin?.type === 'quoin' && quoin._var === m[1]) {
        quoin.props[m[2]] = m[3] !== undefined ? m[3] : Number(m[4]);
        continue;
      }
    }
    return { type: 'code', supported: false, reason: codeReason(src) };
  }
  for (const step of steps) delete step._var;
  if (!steps.length) return { type: 'noop' };
  return steps.length === 1 ? steps[0] : { type: 'steps', steps };
}

function codeReason(src) {
  if (/addCTPCPhysics\(\s*\{\s*gravity\s*:\s*-1/.test(src)) return 'inverted-gravity';
  if (/teleportToLocation/.test(src)) return 'conditional-teleport';
  if (/createItemStack|createItemFromOffset/.test(src)) return 'item-spawn';
  if (/viewport_scale|announce_vp_overlay|open_img_menu|ui_callout/.test(src)) return 'client-ui';
  if (/\bloc\.\w+\s*=|call_event|events_broadcast/.test(src)) return 'stateful-script';
  return 'other';
}

/** One raw action hash → normalized action (fields per inc_events.js). */
export function normalizeEventAction(raw) {
  const type = String(raw?.type || '');
  const all = raw?.all_players === true;
  switch (type) {
    case 'deco_hide':
    case 'deco_show':
      return { type, deco: String(raw.deco_id || ''), fade: num(raw.fade, 0) };
    case 'event':
      return { type, event: String(raw.event || ''), delay: Math.max(0, num(raw.delay, 0)) };
    case 'flag_set':
    case 'flag_clear':
    case 'flag_has_exit':
    case 'flag_not_exit':
      return { type, flag: String(raw.flag || '') };
    case 'physics':
      return {
        type,
        param: String(raw.param || ''),
        value: num(raw.value, 1),
        duration: Math.max(0, num(raw.duration, 0)),
        all,
      };
    case 'physics_reset':
      return { type, param: String(raw.param || 'all'), all };
    case 'play_sound':
      return { type, name: String(raw.name || ''), loops: Math.max(1, num(raw.loops, 1)), all };
    case 'stop_sound':
      return { type, name: String(raw.name || ''), all };
    // item_perm only when the action names it: GSJS (locations/inc_events.js 243-255)
    // changes a line's or wall's item perm only `if (utils.has_key('item_perm', act))`.
    case 'plat':
      return { type, plat: String(raw.plat_id || ''), pc_perm: raw.pc_perm ?? null, ...itemPermOf(raw) };
    case 'wall':
      return { type, wall: String(raw.wall_id || ''), pc_perm: raw.pc_perm ?? null, ...itemPermOf(raw) };
    case 'pc_vog':
      return {
        type,
        lines: String(raw.text || '').split('//').map((s) => s.trim()).filter(Boolean),
        next: raw.next_event ? String(raw.next_event) : '',
      };
    case 'stop_timers':
      return { type };
    case 'code_player':
    case 'code_location': {
      const parsed = parseEventCode(raw.code);
      return { type, all, code: parsed };
    }
    default:
      return { type, supported: false };
  }
}

/**
 * L*.xml `events` → { [eventName]: action[] } in run order.
 * @returns {Record<string, object[]>}
 */
function itemPermOf(raw) {
  return 'item_perm' in raw ? { item_perm: Number.isFinite(raw.item_perm) ? raw.item_perm : null } : {};
}

export function parseLocationEvents(xml) {
  const body = objectBodyById(String(xml || ''), 'events');
  if (body == null) return {};
  const out = {};
  for (const ev of childObjects(body)) {
    const actionsBody = childObjects(ev.body).find((c) => c.id === 'actions');
    const raw = new Map();
    for (const act of actionsBody ? childObjects(actionsBody.body) : []) raw.set(act.id, directScalars(act.body));
    out[ev.id] = orderedActionKeys(raw.keys()).map((key) => normalizeEventAction(raw.get(key)));
  }
  return out;
}

/**
 * #927 (R18): the decos a location keeps hidden (L*.xml dynamic.hidden_decos, deco id -> when hidden).
 * inc_events.js 199-204 hid each one again for every player_enter and player_reconnect, before the
 * street's own player_enter script ran, so an arriving player saw them hidden until an event showed
 * them (deco_show takes one off the list, deco_hide puts one on, 300-311). An instance's snapshot
 * (is_instance) holds one player's leftover run, not what a new instance started with, so it gives none.
 */
export function parseHiddenDecos(xml) {
  const text = String(xml || '');
  if (/<bool id="is_instance">true<\/bool>/.test(text)) return [];
  const body = objectBodyById(text, 'hidden_decos');
  if (body == null) return [];
  return [...body.matchAll(/<(?:int|dbl|str) id="([^"]+)">/g)].map((m) => m[1]);
}

/**
 * #927: mark the location's hidden decos hidden before the street is drawn (the arrival re-hide,
 * inc_events.js 199-204). Mutates the street; answers how many decos it marked.
 */
export function applyHiddenDecos(street) {
  const ids = new Set(Array.isArray(street?.hiddenDecos) ? street.hiddenDecos : []);
  if (!ids.size) return 0;
  let n = 0;
  for (const layer of street.layers || []) {
    for (const deco of layer.decos || []) {
      if (!deco?.id || !ids.has(deco.id)) continue;
      if (!deco.hidden) n += 1;
      deco.hidden = true;
    }
  }
  return n;
}

/** Every event reachable from `roots` through `event` actions and VOG next_event. */
export function reachableEvents(events, roots) {
  const seen = new Set();
  const queue = [...roots].filter((name) => events?.[name]);
  while (queue.length) {
    const name = queue.shift();
    if (seen.has(name)) continue;
    seen.add(name);
    for (const act of events[name] || []) {
      const next = act.type === 'event' ? act.event : act.type === 'pc_vog' ? act.next : '';
      if (next && events[next] && !seen.has(next)) queue.push(next);
    }
  }
  return seen;
}

/**
 * Walkable fallback for lost triggers: the platforms and walls that events
 * reachable from arrival switch back on (platforms) or open (walls). The
 * feature only disables a platform or closes a wall when the recovered chain
 * can undo it, so a puzzle street whose reset only collision boxes reverse
 * stays walkable instead of stranding the avatar.
 */
export function recoverableToggles(events) {
  const platOn = new Set();
  const wallOpen = new Set();
  for (const name of reachableEvents(events, ARRIVAL_EVENTS)) {
    for (const act of events[name] || []) {
      if (act.type === 'plat' && act.plat && Number(act.pc_perm) !== 0) platOn.add(act.plat);
      if (act.type === 'wall' && act.wall && act.pc_perm != null && Number(act.pc_perm) === 0) wallOpen.add(act.wall);
    }
  }
  return { platOn, wallOpen };
}

/** Platform ids any event toggles (strict streets start them in source state). */
export function eventPlatformIds(events) {
  const ids = new Set();
  for (const actions of Object.values(events || {})) {
    for (const act of actions) if (act.type === 'plat' && act.plat) ids.add(act.plat);
  }
  return ids;
}

/** Deco ids an event set shows or hides. */
export function eventDecoIds(events) {
  const ids = new Set();
  for (const actions of Object.values(events || {})) {
    for (const act of actions) if ((act.type === 'deco_show' || act.type === 'deco_hide') && act.deco) ids.add(act.deco);
  }
  return ids;
}

/**
 * Collision boxes the archive lost, recovered where the street proves them.
 * Fungal bounce streets: every street with a `bounce` event has exactly as
 * many Collision-triggered Event Boxes as `tree_int_wall_sroom_1` wall-shroom
 * decos (43 of 43), so each shroom carries one box that fires `bounce`.
 * Boxes are screen space like `street.boxes`: bottom-centre x, y, w, h.
 *
 * #572 (G1078): the boxes' own sizes were not archived, and a box as big as the whole picture
 * (246 x 185, most of it the art's empty top and the stem under the cap) caught a fall past the
 * cap's side, so Pholiota Squarros' only way down threw nearly every fall back up. The bounce is
 * the cap's (the art: a flat red cap on a wall, nothing to land on but its top), and every one of
 * the 345 shrooms has its cap drawn as a floor run (SHROOM_CAP_BAND: 0.49 to 0.72 of the picture's
 * height over its foot, ends 0.29 to 0.58 of its width out). So the box is that run: as wide as it
 * (never past the picture's sides), from its lowest point (feet on the cap) up SHROOM_CAP_BOX_UP
 * of the picture's height. A shroom with no run under its middle keeps the art's cap (SHROOM_CAP_ART).
 * @param {object} street street JSON (layers, bounds, platforms)
 * @param {Record<string, object[]>} events
 * @param {number} ctebCount Collision-triggered Event Box objrefs in the L*.xml
 */
export function inferEventBoxes(street, events, ctebCount = 0) {
  if (!events?.bounce || !ctebCount) return [];
  const mg = (street.layers || []).find((l) => l.id === 'middleground');
  const shrooms = [];
  for (const layer of street.layers || []) {
    const isMg = layer.id === 'middleground';
    const rx = !isMg && mg?.w && layer.w ? mg.w / layer.w : 1;
    const ry = !isMg && mg?.h && layer.h ? mg.h / layer.h : 1;
    for (const deco of layer.decos || []) {
      if (deco.sprite !== 'tree_int_wall_sroom_1') continue;
      const x = isMg ? deco.x - street.bounds.l : deco.x * rx;
      const y = isMg ? deco.y - street.bounds.t : deco.y * ry;
      shrooms.push({ x: Math.round(x), y: Math.round(y), w: Math.round(deco.w * rx), h: Math.round(deco.h * ry) });
    }
  }
  if (shrooms.length !== ctebCount) return [];
  const floors = floorLines(street);
  return shrooms.map((rect, i) => ({
    id: `bounce_${i + 1}`,
    ...shroomCapBox(rect, floors),
    onEnter: ['bounce'],
    // reset_phys exists too, but which box fired it was not archived; running
    // it on exit would cut the 300-400 ms bounce short, so the duration ends it.
    onExit: [],
    source: 'wall-shroom',
  }));
}

/** #572: where under a wall shroom its cap's floor run is looked for (shares of the picture's height over its foot). */
export const SHROOM_CAP_BAND = Object.freeze({ low: 0.3, high: 0.9 });
/** #572: how far over the cap's lowest point its box reaches (a share of the picture's height): the cap and a jump's feet. */
export const SHROOM_CAP_BOX_UP = 0.25;
/** #1977: max contact height (px) above a wall-shroom cap floor that triggers a bounce when descending (no 46 px invisible mid-air cushion). */
export const SHROOM_TOUCH_H = 18;

/** PURE (#1977): whether a player at (x, y, vy) is touching a wall-shroom cap while descending/standing (skipped when holding Down). */
export function inWallShroomContact(box, x, y, vy = 0, { holdingDown = false } = {}) {
  if (!box || holdingDown || Number(vy) < 0) return false;
  const h = Math.min(Number(box.h) || 0, SHROOM_TOUCH_H);
  return inEventBox({ ...box, h }, x, y);
}
/**
 * #572: the art's cap for a shroom with no floor run (tree_int_wall_sroom_1, 374 x 282: the red top
 * from row 64 to row 170, at most 1 to 373 wide), as shares of the picture: half its width each
 * way, and its foot over the picture's.
 */
export const SHROOM_CAP_ART = Object.freeze({ half: 0.46, foot: 0.6 });

/** A street's standable lines in screen space, left to right. */
function floorLines(street) {
  const l = street?.bounds?.l || 0;
  const t = street?.bounds?.t || 0;
  const out = [];
  for (const p of street?.platforms || []) {
    if (p.pc_perm === 1 || p.pc_perm === 0) continue;
    const a = { x: p.x1 - l, y: p.y1 - t };
    const b = { x: p.x2 - l, y: p.y2 - t };
    out.push(a.x <= b.x ? { x1: a.x, y1: a.y, x2: b.x, y2: b.y } : { x1: b.x, y1: b.y, x2: a.x, y2: a.y });
  }
  return out;
}

/** PURE (#572): a wall shroom's bounce box ({ x, y, w, h }, bottom-centre): its cap's floor run, else the art's cap. */
export function shroomCapBox(rect, floors) {
  const yAt = (p, x) => (p.x2 === p.x1 ? Math.max(p.y1, p.y2) : p.y1 + ((p.y2 - p.y1) * (x - p.x1)) / (p.x2 - p.x1));
  const lo = rect.y - rect.h * SHROOM_CAP_BAND.high;
  const hi = rect.y - rect.h * SHROOM_CAP_BAND.low;
  const under = (floors || []).filter((p) => p.x1 <= rect.x && p.x2 >= rect.x && yAt(p, rect.x) >= lo && yAt(p, rect.x) <= hi);
  const up = Math.round(rect.h * SHROOM_CAP_BOX_UP);
  if (!under.length) {
    const foot = Math.round(rect.y - rect.h * SHROOM_CAP_ART.foot);
    return { x: rect.x, y: foot, w: Math.round(rect.w * SHROOM_CAP_ART.half * 2), h: up };
  }
  // The cap's run: the top line under its middle, and the lines joined end to end with it.
  const run = [under.reduce((a, b) => (yAt(b, rect.x) < yAt(a, rect.x) ? b : a))];
  let left = run[0];
  let right = run[0];
  for (let grew = true; grew;) {
    grew = false;
    for (const p of floors) {
      if (run.includes(p)) continue;
      if (Math.abs(p.x2 - left.x1) <= 3 && Math.abs(p.y2 - left.y1) <= 6) { run.push(p); left = p; grew = true; }
      else if (Math.abs(p.x1 - right.x2) <= 3 && Math.abs(p.y1 - right.y2) <= 6) { run.push(p); right = p; grew = true; }
    }
  }
  // A run that goes on past the cap (joined to a ledge beside it) stops at the picture's sides.
  const x1 = Math.max(left.x1, rect.x - rect.w / 2);
  const x2 = Math.min(right.x2, rect.x + rect.w / 2);
  const bottom = Math.max(...run.flatMap((p) => [p.y1, p.y2]));
  const top = Math.min(...run.flatMap((p) => [p.y1, p.y2]));
  return { x: Math.round((x1 + x2) / 2), y: Math.round(bottom), w: Math.round(x2 - x1), h: Math.round(bottom - top) + up };
}

/**
 * #1038: the frozen lakes. Two streets carry ice scripts: Stafli Joli (LHV894HP4MA3ME7.xml
 * `slippery`: friction_floor x0.2, vx_max x1.5; `normal`: physics_reset) and Sliding Skimmers
 * (LHF6E6PK0UC34J5.xml `slippery_physics`: x0.3, x1.7; `normal_physics`: reset all). Collision
 * boxes fired them, and none of their positions were archived: Sliding Skimmers lists three
 * Collision-triggered Event Box objrefs, Stafli Joli's 2013 snapshot none. Inferred placement
 * (Austin 2026-12-06, inventions entry ice-boxes-inferred): one box over the stretch of the walk
 * line where the street's art under the feet is the frozen lake (FullStreetTemplates, the lake's
 * blue along the platform line, gaps under 150 px joined; a player's 2013 snap of Stafli Joli
 * "don't step on the ice!" shows players standing out on it). Entering fires the street's ice
 * event, leaving it the reset, so the snowy banks stay normal ground. The box reaches
 * ICE_BOX_UP over the floor so a hop on the ice stays on the ice.
 * x1/x2: world x along the walk line.
 */
export const ICE_STREETS = Object.freeze({
  GHV894HP4MA3ME7: Object.freeze({ x1: -2240, x2: -1460, onEnter: 'slippery', onExit: 'normal', ctebObjrefs: 0 }),
  GHF6E6PK0UC34J5: Object.freeze({ x1: -2190, x2: 860, onEnter: 'slippery_physics', onExit: 'normal_physics', ctebObjrefs: 3 }),
});
/** #1038: how far an ice box reaches over the highest floor under it (a normal jump rises 143 px). */
export const ICE_BOX_UP = 180;

/**
 * PURE (#1038): a street's inferred ice boxes ({ id, x, y, w, h, onEnter, onExit, source,
 * inferred }, screen space, bottom-centre), or [] when it is not an ice street or lacks the events.
 */
export function inferIceBoxes(street, events) {
  const row = ICE_STREETS[street?.tsid];
  if (!row || !events?.[row.onEnter] || !events?.[row.onExit]) return [];
  const l = street.bounds?.l || 0;
  const x1 = row.x1 - l;
  const x2 = row.x2 - l;
  const yAt = (p, x) => (p.x2 === p.x1 ? Math.max(p.y1, p.y2) : p.y1 + ((p.y2 - p.y1) * (x - p.x1)) / (p.x2 - p.x1));
  const ys = [];
  for (const p of floorLines(street)) {
    if (p.x2 < x1 || p.x1 > x2) continue;
    ys.push(yAt(p, Math.max(p.x1, x1)), yAt(p, Math.min(p.x2, x2)));
  }
  if (!ys.length) return [];
  const bottom = Math.round(Math.max(...ys));
  const top = Math.round(Math.min(...ys));
  return [{
    id: 'ice_1',
    x: Math.round((x1 + x2) / 2),
    y: bottom,
    w: x2 - x1,
    h: bottom - top + ICE_BOX_UP,
    onEnter: [row.onEnter],
    onExit: [row.onExit],
    source: 'ice',
    inferred: true,
  }];
}

/**
 * #1204 / owe#155 (G1377): inferred Collision-triggered Event Boxes for archived physics events
 * whose box coordinates were never archived, placed per street from the street geometry, art and
 * surviving footage. Each entry lists world-space boxes (x1..x2 horizontal span, y bottom in world
 * coordinates, h height upward, onEnter/onExit event names, source tag).
 *
 * Volcano Villa (GA9QNMSIV4F3143 / LA9QNMSIV4F3143.xml): one Collision-triggered Event Box
 * (`IA9DGKB6G6F3IP6`) and one event `bounce` (gravity x-7 for 300 ms, all_players false). The lava
 * pit is the street's only gap in the lower walk line (world x 632..944), framed below both banks
 * by directional walls `wall_1318613199625` (world x 549, pc_perm 1) and `wall_1318613199626`
 * (world x 988, pc_perm -1) down to `bounds.b` (0). One box spanning wall to wall along the pit
 * floor (`h: 60`, top at the foreground orange lava lip, 84 px below the left bank and 130 px
 * below the right bank) fires `bounce` on enter (inventions entry volcano-villa-lava-box),
 * throwing a player who drops into the lava cleanly back over both rims as in 2012 Glitch snaps.
 *
 * Distant End (GHVECS766MC3LHP / LHVECS766MC3LHP.xml), the only way into uutiif: six box objrefs and
 * six events that nothing else fires (small, big, spawnq, fly, tp, fade_music), places never archived.
 * Read off a 2012 film of the whole walk (lyplj2QqWQg 0:44 to 1:18, the light spot and the shelter as
 * the ruler): the near shore's shelter leads to the far shore, where you are tiny; at the far end of
 * the hill (world x 325, 0:59) the light comes on over it (spawnq); a jump under the light (x 80, feet
 * 49 px up at most, 1:07) carries you up slowly (fly, only once the light has been on), and at the top
 * of the sky (1:19) you leave for uutiif (tp). fade_music only stops the street's piano; where its box
 * stood can't be seen, so it is not placed. small and big cover their whole shore, so nobody is left
 * the wrong size. The light's Qurazy (spawnq's code_location) is set down by features/qurazy-feature.js eventQuoin.
 */
export const INFERRED_EVENT_BOXES = Object.freeze({
  GA9QNMSIV4F3143: Object.freeze([
    Object.freeze({
      id: 'bounce_1',
      x1: 549,
      x2: 988,
      y: 0,
      h: 60,
      onEnter: Object.freeze(['bounce']),
      onExit: Object.freeze([]),
      source: 'lava-pit',
    }),
  ]),
  GHVECS766MC3LHP: Object.freeze([
    // The near shore (floor y -41 to -25) and the far one (y -274 to -226).
    Object.freeze({ id: 'big_1', x1: -500, x2: 500, y: 0, h: 200, onEnter: Object.freeze(['big']), onExit: Object.freeze([]), source: 'near-shore' }),
    Object.freeze({ id: 'small_1', x1: -500, x2: 500, y: -222, h: 478, onEnter: Object.freeze(['small']), onExit: Object.freeze([]), source: 'far-shore' }),
    Object.freeze({ id: 'spawnq_1', x1: 290, x2: 360, y: -250, h: 80, onEnter: Object.freeze(['spawnq']), onExit: Object.freeze([]), source: 'hill-end' }),
    Object.freeze({ id: 'fly_1', x1: 9, x2: 109, y: -290, h: 210, onEnter: Object.freeze(['fly']), onExit: Object.freeze([]), source: 'light' }),
    Object.freeze({ id: 'tp_1', x1: -500, x2: 500, y: -600, h: 100, onEnter: Object.freeze(['tp']), onExit: Object.freeze([]), source: 'sky-top' }),
  ]),
});

/**
 * PURE (G1377): a street's inferred world-space event boxes from INFERRED_EVENT_BOXES, converted
 * to screen-space bottom-centre boxes ({ id, x, y, w, h, onEnter, onExit, source, inferred }).
 * Skips any box whose named events are absent from `events`.
 */
export function inferStreetEventBoxes(street, events) {
  const rows = INFERRED_EVENT_BOXES[street?.tsid];
  if (!rows?.length || !events) return [];
  const l = Number(street.bounds?.l) || 0;
  const t = Number(street.bounds?.t) || 0;
  const out = [];
  for (const row of rows) {
    const enter = (row.onEnter || []).filter((n) => events[n]);
    const exit = (row.onExit || []).filter((n) => events[n]);
    if (enter.length !== (row.onEnter || []).length || exit.length !== (row.onExit || []).length) continue;
    if (!enter.length && !exit.length) continue;
    const x1 = row.x1 - l;
    const x2 = row.x2 - l;
    out.push({
      id: row.id,
      x: Math.round((x1 + x2) / 2),
      y: Math.round(row.y - t),
      w: Math.round(x2 - x1),
      h: Math.round(row.h),
      onEnter: enter,
      onExit: exit,
      source: row.source,
      inferred: true,
    });
  }
  return out;
}

/** Point (screen feet) inside a bottom-centre box. */
export function inEventBox(box, x, y) {
  return Math.abs(x - box.x) <= box.w / 2 && y <= box.y + 4 && y >= box.y - box.h;
}

/* ------------------------------------------------------------------ */
/* Runtime                                                             */
/* ------------------------------------------------------------------ */

export function createEventRuntime() {
  return {
    flags: new Set(),
    physics: {}, // param -> { value, until }
    timers: [], // { at, event, target }
    stoppedAt: 0,
    fired: 0,
    log: [],
  };
}

/**
 * Run one event (events_broadcast). Mutates the runtime (flags, physics,
 * timers) and returns the world effects for the caller to apply:
 * { type: 'deco', id, visible, fade } | { type: 'plat'|'wall', id, pc_perm, item_perm? }
 * | { type: 'sound', name, loops, stop } | { type: 'vog', lines }
 * | { type: 'activity', text } | { type: 'teleport', tsid, x, y }
 * | { type: 'quest_flag', flag } | { type: 'unsupported', action }
 * @param {object} runtime createEventRuntime()
 * @param {Record<string, object[]>} events
 * @param {string} name
 *
 * ctx.echo ({ light: Set of deco ids }, from echoLight): another player's run heard here (#715).
 * Only what Glitch sent every player there comes out: play_sound with all_players and the
 * decos in `light`; flags are neither read nor set (the sender's run already passed them), and
 * nothing else (platforms, physics, quest flags, code) runs. Delayed chained events keep the echo.
 * @param {{ now?: number, target?: boolean, depth?: number, firedAt?: number, echo?: { light: Set<string> } }} ctx
 */
export function runLocationEvent(runtime, events, name, ctx = {}) {
  const echo = ctx.echo || null;
  if (echo) return runEcho(runtime, events, name, ctx, echo);
  const effects = [];
  const now = num(ctx.now, 0);
  const depth = num(ctx.depth, 0);
  const target = ctx.target === true;
  if (ctx.firedAt != null && runtime.stoppedAt && ctx.firedAt < runtime.stoppedAt) return effects;
  const actions = events?.[name];
  if (!actions || depth > MAX_EVENT_DEPTH) return effects;
  runtime.fired += 1;
  runtime.log.push(name);
  if (runtime.log.length > 40) runtime.log.shift();
  for (const act of actions) {
    switch (act.type) {
      case 'deco_hide':
      case 'deco_show':
        if (act.deco) effects.push({ type: 'deco', id: act.deco, visible: act.type === 'deco_show', fade: act.fade });
        break;
      case 'plat':
        if (act.plat) effects.push({ type: 'plat', id: act.plat, pc_perm: act.pc_perm, ...('item_perm' in act ? { item_perm: act.item_perm } : {}) });
        break;
      case 'wall':
        if (act.wall) effects.push({ type: 'wall', id: act.wall, pc_perm: act.pc_perm, ...('item_perm' in act ? { item_perm: act.item_perm } : {}) });
        break;
      case 'event':
        if (!act.event) break;
        if (act.delay > 0) runtime.timers.push({ at: now + act.delay, event: act.event, target, firedAt: now });
        else effects.push(...runLocationEvent(runtime, events, act.event, { now, target, depth: depth + 1 }));
        break;
      case 'flag_set':
        runtime.flags.add(act.flag);
        break;
      case 'flag_clear':
        runtime.flags.delete(act.flag);
        break;
      case 'flag_has_exit':
        if (runtime.flags.has(act.flag)) return effects;
        break;
      case 'flag_not_exit':
        if (!runtime.flags.has(act.flag)) return effects;
        break;
      case 'physics':
        if (!(act.all || target) || !act.param) break;
        // #1921: Glitch inc_physics.js:207 clamped expiring physics timers with Math.max(101, ...),
        // so positive durations never expire on the very next frame (e.g. Purplysa's 4 ms duration).
        runtime.physics[act.param] = { value: act.value, until: act.duration > 0 ? now + Math.max(101, act.duration) : Infinity };
        effects.push({ type: 'physics', param: act.param, value: act.value, duration: act.duration });
        break;
      case 'physics_reset':
        if (!(act.all || target)) break;
        if (act.param === 'all') runtime.physics = {};
        else delete runtime.physics[act.param];
        effects.push({ type: 'physics_reset', param: act.param });
        break;
      case 'play_sound':
      case 'stop_sound':
        if (!(act.all || target) || !act.name) break;
        effects.push({ type: 'sound', name: act.name, loops: act.loops || 1, stop: act.type === 'stop_sound' });
        break;
      case 'pc_vog':
        if (act.lines.length) effects.push({ type: 'vog', lines: act.lines, next: act.next });
        break;
      case 'stop_timers':
        runtime.stoppedAt = now;
        runtime.timers = [];
        break;
      case 'code_player':
      case 'code_location': {
        if (act.type === 'code_player' && !(act.all || target)) break;
        const steps = act.code?.type === 'steps' ? act.code.steps : [act.code];
        for (const step of steps) {
          if (!step || step.type === 'noop') continue;
          if (step.type === 'code') effects.push({ type: 'unsupported', reason: step.reason });
          else if (step.type === 'stop_sound') effects.push({ type: 'sound', name: step.name, loops: 1, stop: true });
          else effects.push({ ...step });
        }
        break;
      }
      default:
        effects.push({ type: 'unsupported', reason: act.type || 'unknown' });
    }
  }
  return effects;
}

/** An echo's run (runLocationEvent ctx.echo): all-player sounds and the light decos, chains followed. */
function runEcho(runtime, events, name, ctx, echo) {
  const effects = [];
  const now = num(ctx.now, 0);
  const depth = num(ctx.depth, 0);
  const actions = events?.[name];
  if (!actions || depth > MAX_EVENT_DEPTH) return effects;
  for (const act of actions) {
    if ((act.type === 'deco_show' || act.type === 'deco_hide') && act.deco && echo.light?.has(act.deco)) {
      effects.push({ type: 'deco', id: act.deco, visible: act.type === 'deco_show', fade: act.fade });
    } else if (act.type === 'play_sound' && act.all && act.name) {
      effects.push({ type: 'sound', name: act.name, loops: act.loops || 1, stop: false });
    } else if (act.type === 'event' && act.event) {
      if (act.delay > 0) runtime.timers.push({ at: now + act.delay, event: act.event, target: false, firedAt: now, echo });
      else effects.push(...runEcho(runtime, events, act.event, { now, depth: depth + 1 }, echo));
    }
  }
  return effects;
}

/** The events one event runs at once (itself and its undelayed chained events, depth-capped). */
function immediateEvents(events, name, seen = new Set(), depth = 0) {
  if (!events?.[name] || seen.has(name) || depth > MAX_EVENT_DEPTH) return seen;
  seen.add(name);
  for (const act of events[name]) {
    if (act.type === 'event' && act.event && !(act.delay > 0)) immediateEvents(events, act.event, seen, depth + 1);
  }
  return seen;
}

/**
 * #715: the events a player's run shares with everyone on the street: those that play a sound for
 * all players at once (play_sound all_players, in the event or an undelayed chained one). Glitch
 * sent such a sound to every active player there (locations/inc_events.js 399-404, 531-538), fired
 * by whoever bumped the box (items/cteb.js onEvent, broadcastLocationEvents). Arrival events are
 * each player's own and left out. Sorted.
 */
export function sharedSoundEvents(events) {
  const out = [];
  for (const name of Object.keys(events || {})) {
    if (ARRIVAL_EVENTS.includes(name)) continue;
    const plays = [...immediateEvents(events, name)].some((n) => events[n].some((a) => a.type === 'play_sound' && a.all && a.name));
    if (plays) out.push(name);
  }
  return out.sort();
}

/**
 * #715: the light an echo of `name` shows: each deco its chain (delays included) both shows and
 * hides again, as a piano key's light spot flashes and goes out. A deco left shown or hidden for
 * good is the street's puzzle state on the sender's side and stays theirs.
 */
export function echoLight(events, name) {
  const shown = new Set();
  const hidden = new Set();
  for (const n of reachableEvents(events, [name])) {
    for (const act of events[n] || []) {
      if (act.type === 'deco_show' && act.deco) shown.add(act.deco);
      if (act.type === 'deco_hide' && act.deco) hidden.add(act.deco);
    }
  }
  return new Set([...shown].filter((id) => hidden.has(id)));
}

/** Arrival events in source order, with whether each carries the player. */
export function arrivalEvents(events) {
  return ARRIVAL_EVENTS.filter((name) => events?.[name]).map((name) => ({ name, target: TARGETED_ARRIVALS.has(name) }));
}

/**
 * Pop timers due at `now` (the runtime keeps the rest).
 * @returns {{ event: string, target: boolean, firedAt: number }[]}
 */
export function dueEventTimers(runtime, now) {
  const due = [];
  const keep = [];
  for (const timer of runtime.timers) (timer.at <= now ? due : keep).push(timer);
  runtime.timers = keep;
  return due.sort((a, b) => a.at - b.at);
}

/**
 * Active event physics as adjustments (players/inc_physics.js
 * physics_event_run keys each param once; expired entries are dropped).
 */
export function eventPhysicsAdjustments(runtime, now) {
  const out = {};
  for (const [param, entry] of Object.entries(runtime.physics || {})) {
    if (entry.until <= now) {
      delete runtime.physics[param];
      continue;
    }
    // A 1 does not factor in (makeStackedPhysics), so it acts as a reset.
    if (Number(entry.value) === 1 && !PHYSICS_BOOLEANS.includes(param)) continue;
    out[param] = entry.value;
  }
  return out;
}

/**
 * Street JSON fields from parsed XML: `physics` (the delta from normal plus
 * the full setting), `events`, and recovered `eventBoxes`. Teleports gain
 * `street` (imported key) and `arrive` (target screen) via `resolveArrival`.
 */
export function buildStreetEvents({ setting = null, events = {}, ctebCount = 0, street, resolveArrival }) {
  const out = {};
  if (setting) {
    const delta = physicsDelta(setting);
    out.physics = { delta, setting };
  }
  const names = Object.keys(events || {});
  if (names.length) {
    for (const actions of Object.values(events)) {
      for (const act of actions) {
        const steps = act.code?.type === 'steps' ? act.code.steps : act.code ? [act.code] : [];
        for (const step of steps) {
          if (step.type !== 'teleport' || !resolveArrival) continue;
          const found = resolveArrival(step.tsid, step.x, step.y);
          step.street = found?.street || null;
          if (found?.arrive) step.arrive = found.arrive;
        }
      }
    }
    out.events = events;
    const boxes = street
      ? [
        ...inferEventBoxes(street, events, ctebCount),
        ...inferIceBoxes(street, events),
        ...inferStreetEventBoxes(street, events),
      ]
      : [];
    if (boxes.length) out.eventBoxes = boxes;
  }
  return out;
}

/** Counts for the build log and tests. */
export function eventStats(events) {
  const stats = { events: 0, actions: 0, types: {}, arrival: 0, arrivalReachable: 0 };
  const reach = reachableEvents(events, ARRIVAL_EVENTS);
  for (const [name, actions] of Object.entries(events || {})) {
    stats.events += 1;
    if (ARRIVAL_EVENTS.includes(name)) stats.arrival += 1;
    if (reach.has(name)) stats.arrivalReachable += 1;
    for (const act of actions) {
      stats.actions += 1;
      const key = act.code ? `${act.type}:${act.code.type === 'code' ? `unsupported-${act.code.reason}` : act.code.type}` : act.type;
      stats.types[key] = (stats.types[key] || 0) + 1;
    }
  }
  return stats;
}
