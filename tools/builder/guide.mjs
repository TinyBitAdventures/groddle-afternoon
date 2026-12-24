/**
 * LEVEL BUILDER (spec 8.6): what an agent needs to know, in one place. The builder worker serves it
 * at GET …/admin/builder/guide and the CLI prints it (`cli.mjs guide`). Every number comes from the
 * module the validator and the game use (avatar-step.js, reach-graph.js, validate.js, ops.js, the
 * style profiles), so the card cannot drift from what is checked.
 */
import { MAP_EVENTS, REAL_LIMITS } from '../../public/js/map-real.js?v=51b39fe5';
import { GADGET_DEFAULTS, GADGET_KINDS, GADGET_RANGES, GADGET_WORDS } from '../../public/js/map-gadgets.js?v=a677fece';
import { CREATURE_LIMITS, CREATURE_RANGES, MOVE_WORDS } from '../../public/js/map-creatures.js?v=82bfb9f4';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAME_DIR } from '../repos.mjs';
import { GRAVITY, JUMP_SPEED, WALK_MAX, FLOOR_ACCEL, AIR_ACCEL_ADD, FRICTION_THRESH, STREET_PHYSICS_TERMINAL_VY, AVATAR_BODY_H, GROUND_SNAP, NORMAL_BUFF } from '../../public/js/avatar-step.js?v=91deacc2';
import { FLOAT_REACH, FLOAT_OPEN, FLOOR_SKIRT } from '../../public/js/builder/ground.js?v=bd9d6727';
import { RULES, LIMITS, MIN_VIEW, PARALLAX_VIEW, LICENCES, plainApex, LEDGE_RISE } from '../../public/js/builder/validate.js?v=87a29722';
import { REACH_LIMITS, POST_REACH_X, POST_BELOW, DOOR_REACH_X, TIGHT_MARGIN, LANDING_TRIES, AIR_JUMP_TRIES, LANDING_SHARE, streetWorld, jumpArc } from '../../public/js/builder/reach-graph.js?v=8756d44f';
import { OP_NAMES } from '../../public/js/builder/ops.js?v=6b5665a4';
import { LAYER_ROLES } from '../../public/js/builder/layer-role.js?v=e585f610';
import { POPULATION_CLASSES } from '../../public/js/builder/zone.js?v=bb61c8d6';
import { SCOPES, RATES, RENDER } from './limits.mjs';
import { EFFECT_KINDS, EFFECT_WORDS, EFFECT_DEFAULTS, EFFECT_RANGES, EFFECT_LIMITS, RUMBLE_RANGES, RUMBLE_DEFAULTS, RUMBLE_SOUND } from '../../public/js/street-effects.js?v=5ba6d2af';

/** Spec 2.1: where each kind of thing is measured. */
export const SPACES = Object.freeze([
  { what: 'platforms, barriers, ladders, signposts', space: 'world', anchor: 'y up is negative (bounds.b about 0, bounds.t about -1000); line ends; a barrier\'s top y and h down; a ladder\'s bottom-centre and h up; a signpost\'s bottom-centre' },
  { what: 'middleground decos', space: 'world', anchor: 'bottom-centre; w and h are the drawn size; r in degrees; flip mirrors about the anchor' },
  { what: 'decos on every other layer', space: 'layer-local, 0..w by 0..h', anchor: 'bottom-centre, as middleground decos' },
  { what: 'effects (emitters)', space: 'as a deco on the same layer: world on the middleground, layer-local elsewhere', anchor: 'the vent\'s mouth: particles start there and rise (lava flies up and falls back)' },
  { what: 'doors, boxes, connect arrive, finding where (space "screen")', space: 'screen: x - bounds.l, y - bounds.t', anchor: 'bottom-centre' },
]);

/** The flat running jump, stepped with the validator's stepper (198 px measured in the game). */
export function runningJumpLength() {
  const street = { tsid: 'GZGUIDE', bounds: { l: 0, r: 3000, t: -1000, b: 0 }, platforms: [{ id: 'plat_1', x1: 0, y1: 0, x2: 3000, y2: 0, pc_perm: -1 }], layers: [{ id: 'middleground', name: 'middleground', z: 0, decos: [] }] };
  const arc = jumpArc(streetWorld(street), { x: 500, y: 1000 }, { dir: 1, run: true });
  return arc.landed ? Math.round(arc.landed.x - 500) : null;
}

let cached = null;

/** The guide (spec 8.6). */
export function builderGuide() {
  if (cached) return cached;
  const profiles = JSON.parse(readFileSync(join(GAME_DIR, 'public/assets/content/style-profiles.json'), 'utf8'));
  const world = profiles.profiles.default;
  const roles = Object.fromEntries(LAYER_ROLES.map((r) => {
    const b = world.roles[r] || {};
    return [r, { z: b.z, widthOfStreet: b.w, decoW: b.decoW, decoH: b.decoH, densityPer1000px: b.density, filters: Object.fromEntries(Object.entries(b.filters || {}).map(([k, v]) => [k, v.band])) }];
  }));
  cached = {
    format: 'groddle-builder-guide/1',
    read: 'Bands are [p10, median, p90] over the 1,460 shipped streets; a z band is [median, min, max]. Style bands are advice (info and warn), never a block.',
    spaces: SPACES,
    street: { size: world.size, minView: MIN_VIEW, parallaxView: PARALLAX_VIEW, max: { w: LIMITS.width, h: LIMITS.height }, tsid: 'GZ + 13 capitals or digits', hubIds: '900-999 for new hubs' },
    jump: {
      fps: 60,
      gravity: GRAVITY,
      jumpSpeed: JUMP_SPEED,
      walkMax: WALK_MAX,
      floorAccel: FLOOR_ACCEL,
      // #987: the client's air control: a held key builds a percentage by this much a second, each
      // frame adds walkMax x it; with no key, slower than airStop px a frame stops dead.
      airAccelPerSecond: AIR_ACCEL_ADD,
      airStop: Math.round(FRICTION_THRESH * 1000) / 1000,
      terminalFall: Math.round(STREET_PHYSICS_TERMINAL_VY * 100) / 100,
      bodyHeight: AVATAR_BODY_H,
      groundSnap: GROUND_SNAP,
      plainApex: Math.round(plainApex(NORMAL_BUFF) * 10) / 10,
      runningJump: runningJumpLength(),
      rule: `Keep a ledge you must jump to at most ${LEDGE_RISE} px over the floor you jump from (${TIGHT_MARGIN} px of margin under the ${Math.floor(plainApex(NORMAL_BUFF))} px apex), or add a ladder.`,
    },
    reach: {
      signpostX: POST_REACH_X, signpostBelow: POST_BELOW, doorX: DOOR_REACH_X, tightMargin: TIGHT_MARGIN, limits: REACH_LIMITS,
      keyboard: { takeoffs: LANDING_TRIES, airJumpFrames: AIR_JUMP_TRIES, tightUnder: LANDING_SHARE, words: 'A jump onto another floor is tried again from takeoffs up to 12 px early or late (an air jump 1 to 3 frames early or late); fewer than 60% landing is a tight jump (PHY-006). Leave a landing 15 px or more from a ledge\'s ends.' },
    },
    posts: {
      words: 'A signpost stands on the floor line under it (a fork\'s Tiny Speck posts may stand up to 48 px over theirs). Moving a line carries the posts on it (set --no-carry keeps them); PHY-009 names a post off its floor.',
      cli: ['arrivals --posts', 'set <street>/<plat> y1=-150 y2=-150', 'connect a b --a-at 900 --a-floor lowest'],
    },
    playtest: {
      words: 'Play a draft in the real game: /play/?practice=1&autostart=1&draft=<id>&street=<key> (an administrator\'s session; never a builder key). Quest offers never open in a draft play-test (add &questoffer=now to see them). The real save is never touched.',
      script: 'node tools/builder/playtest.mjs --draft <id> [--street k] [--json] [--game <checkout>/public] [--shots <dir>]: walks to every signpost and door the way the validator says a keyboard player can, with real key presses, and reports which it reached (exit 1 on a miss).',
      hooks: {
        'groddleQA.snapshot()': 'street {tsid, label}, player {x, y, vx, vy, onGround, climbing}, busy, signposts [{x, y, to, tsid}], interactables',
        'groddleQA.idleState()': 'the avatar\'s x, y, vx, vy, onGround and climbing, cheap enough to read every frame',
        'groddleQA.placeAvatar(x, y)': 'set the avatar down at a screen-space spot (the street\'s top-left is 0, 0; world x - bounds.l, world y - bounds.t)',
        'groddleQA.streetDeco(id)': 'a placed deco as drawn',
      },
      keys: 'window KeyboardEvents by e.key: ArrowLeft, ArrowRight, " " (jump), ArrowUp (jump, or climb at a ladder); press on one requestAnimationFrame, it acts on the next',
    },
    layerRoles: roles,
    flipped: world.flipped,
    rotated: world.rotated,
    ops: OP_NAMES,
    effects: {
      what: 'Zone ambient effects (spec 15 Q12): emitters placed like decos, and a street-wide earthquake rumble. Zone streets only, solo only; prefers-reduced-motion turns the shake off and calms the emitters.',
      kinds: Object.fromEntries(EFFECT_KINDS.map((k) => [k, { words: EFFECT_WORDS[k], defaults: EFFECT_DEFAULTS[k] }])),
      fields: { rate: 'particles a second while it puffs', size: 'a particle\'s size in px', height: 'how high the plume rises or the squirt flies, px', spread: 'degrees either side of straight up', period: '[min, max] seconds from one burst\'s start to the next; leave it out to never stop', burst: 'seconds a burst lasts (at most the shortest period)', sprite: 'optional particle art (library or gz_); the built-in soft shape otherwise', layer: 'which layer it draws with (just above that layer\'s decos)', 'w, sway, speed': 'fall only (leaves, petals, snow): how wide the line it falls from is (x, y its middle), px it swings, px a second; height is how far down it goes', frame: '[x, y, w, h], a crop of the sprite', when: 'conditions of the map\'s: it is there only while they hold' },
      ranges: EFFECT_RANGES,
      rumble: { ranges: RUMBLE_RANGES, defaults: RUMBLE_DEFAULTS, sound: RUMBLE_SOUND, fields: { every: '[min, max] seconds between rumbles', duration: 'seconds a rumble lasts', strength: 'the camera shake in px', sound: 'false for a silent rumble' } },
      limits: EFFECT_LIMITS,
      cli: ['effect --street k --kind steam --x 0 --y -60', 'effect --street k --kind fall --x 0 --y -700 --w 3000 --height 700 --rate 12', 'set <street>/fx_1 rate=4 period=[5,9]', 'rm <street>/fx_1', 'rumble --street k --every 14,30 --duration 1.6 --strength 6', 'effects --street k'],
      ops: 'emitter.add {street, emitter: {kind, layer, x, y, ...}}, emitter.set {street, id, set}, emitter.remove {street, id}; street.set {street, set: {rumble}}',
    },
    creatures: {
      what: 'A map maker\'s own animals and moving things (js/map-creatures.js): a sheet of frames placed among a layer\'s decos, that stands, strolls, swims or passes by, and answers a click with a clip and a line. Zone streets only, solo only. They never give or take anything.',
      moves: MOVE_WORDS,
      fields: { sprite: 'its picture (your upload, or a library deco)', 'x, y': 'its feet, as a deco\'s anchor', 'w, h': 'the size one whole frame is drawn at', z: 'its place among the layer\'s decos: a fence at a higher z stands in front', sheet: '{cols, rows} an even grid, or {w, h, rects: [[x, y, w, h, ox, oy]]} packed frames, in the sheet\'s px', clips: '{idle: {from, count, fps}, walk, hello, and its tricks}', move: '{kind, from, to, speed, rise}, or {kind: "path", points: [[x, y, wait]], speed, loop: "round" | "back"}: point to point, up a tree with its climb and cling clips', when: 'conditions: it is there only while they hold', flicker: 'a glow that wavers like a fire', rest: '[min, max] seconds between walks and habits', habits: 'clips it plays by itself', name: 'makes it someone to click', about: 'the line under the name', says: 'its answers to a hello, in turn', verbs: '[{label, clip, says}]', guide: 'false leaves it out of the map\'s field guide', glow: 'a light: comes up over the night as the sky darkens' },
      ranges: CREATURE_RANGES,
      limits: CREATURE_LIMITS,
      ops: 'creature.add {street, creature: {...}}, creature.set {street, id, set, unset}, creature.remove {street, id}; street.set {street, set: {ownLight: true}} keeps a place indoors its own light',
    },
    gadgets: {
      what: 'Lava, steam lifts and rafts (js/map-gadgets.js), the moving parts of a made street. Zone streets only, solo only. They only move the avatar: lava and mud toss it back where it last stood, unhurt; a floor is a plain still one, for a bridge that is there only `when` the map says so. The reach map knows them: a raft counts as a floor along its way, a lift or a vent as a ladder, a pool as nowhere to stand.',
      kinds: Object.fromEntries(GADGET_KINDS.map((k) => [k, { words: GADGET_WORDS[k], defaults: GADGET_DEFAULTS[k] }])),
      fields: { 'x, y': 'its middle: a pool\'s surface, a vent\'s mouth, where feet stand on a raft', w: 'its width', look: 'a pool: lava, mud or water', rise: 'a vent: how high it lifts, px', 'on, off': 'a vent: seconds it blows and rests (off 0: always)', 'x2, y2': 'a mover: the other end of its way; a floor that slopes: its other end (x, y is then one end)', when: 'conditions of the map\'s (map:, has:, quest:): it is there, floor and all, only while they hold', secs: 'a mover: seconds a way', wait: 'a mover: seconds at each end', z: 'its place among the middleground\'s decos', sprite: 'its picture (your upload, or a library deco); without one the game draws a plain one', pic: '{w, h, drop}: the size one picture is drawn at, and how far its foot is under y', 'sheet, fps': 'frames, as a creature\'s sheet, all looping' },
      ranges: GADGET_RANGES,
      ops: 'gadget.add {street, gadget: {...}}, gadget.set {street, id, set, unset}, gadget.remove {street, id}',
    },
    own: {
      what: 'A community map\'s own items, badges, stations, recipes, shops and quests (js/map-real.js), on the zone itself, in the game\'s own pack, badge window, Make window and quest log while the map plays. The visit is a copy: nothing in it is the player\'s, and it is kept in their browser. docs/maps/agents.md has a whole quest worked through.',
      fields: { journal: '{name}', items: '[{id, name, plural, about, pic, stack, cost, keep, eat}]', badges: '[{id, name, about, says, pic, rewards}]', stations: '[{id, name, pic}]', recipes: '[{id, at, name, takes, gives, secs, energy, img, secret}]', shops: '[{id, name, sells: [{id, price}], buys}]', 'street.shrine': '{giant, x, y}: one of the game\'s shrines', buffs: '[{id, name, about, pic, secs, bad, every, energy, mood, speed, jump}]', quests: '[{id, title, about, from, offer: [{says, answer}], start, repeat, steps: [{text, when, count}], rewards, done}]', 'a connect\'s when, why': 'an arm that opens once they hold, and what pressing it says until then' },
      limits: REAL_LIMITS, events: MAP_EVENTS,
      ops: 'item.set {item, at?}, item.remove {id}, and the same for badge, station, recipe, shop, buff and quest; journal.set {journal | null}',
    },
    ground: {
      what: "Standing a street on the ground (lane GROUNDED): the floor's art runs past the street's bottom edge, a low ledge (the surface below within `reach` px) stands on something, a high one sits against a wall or floats (the zone's choice). ART-001 warns about a low ledge whose art has more than `open` px of open space under it, unless the zone's ledges are floating.",
      reach: FLOAT_REACH, open: FLOAT_OPEN, floorSkirt: FLOOR_SKIRT,
      cli: ['ground --street k --support gz_y [--floor gz_x] [--wall gz_z] [--dry-run]', 'ground --ledges floating'],
      names: 'its decos are named ground:floor, ground:support, ground:wall; a second run replaces them',
    },
    population: POPULATION_CLASSES,
    rules: Object.entries(RULES).map(([id, [severity, title]]) => ({ id, severity, title })),
    severities: { fatal: 'blocks play-test, render and publish', error: 'blocks publish', warn: 'blocks publish until acknowledged or waived', info: 'blocks nothing' },
    licences: LICENCES,
    limits: { ...LIMITS, opsPerBatch: 500, render: RENDER, ratesPerMinute: RATES },
    auth: {
      header: 'X-Groddle-Builder: <key id>.<unix seconds>.<16 hex nonce>.<base64url HMAC-SHA256>',
      signs: '"groddle-builder/1\\n" METHOD "\\n" route "\\n" query "\\n" seconds "\\n" nonce "\\n" hex(sha256(body))',
      window: 60,
      nonce: 'each nonce once (kept 2 minutes)',
      scopes: SCOPES,
    },
  };
  return cached;
}
