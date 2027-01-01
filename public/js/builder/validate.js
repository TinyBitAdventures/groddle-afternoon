/**
 * LEVEL BUILDER (spec 7): the validator. One pure module (no DOM, no Pixi) with three callers:
 * the editor (a Web Worker, js/builder/validate-worker.js, 400 ms after the last edit), the CLI
 * and calibration (Node: tools/builder/validator-context.mjs loads the data), and later the
 * builder worker behind the API.
 *
 *   validateZone(zone, ctx) -> { ok, counts, findings, reach: { <streetKey>: reachStreet(...) }, limits, ms }
 *   validateShippedStreet(street, arrivals, ctx) -> the reach rules (PHY-*) for a shipped street (calibration)
 *
 * Finding (spec 7.2): { rule, severity, street, at, message, where: {x, y, space}, data, fix,
 * fingerprint, waived? }. Severities: fatal blocks play-test, render and publish; error blocks
 * publish; warn blocks publish until acknowledged; info blocks nothing. A waiver (zone.waivers)
 * accepts one rule at one place with the same geometry fingerprint; fatal findings and AST-004 are
 * never waived.
 *
 * ctx (every field optional; a rule whose data is missing is skipped, never guessed):
 *   schema       zone.schema.json, for SCH-001
 *   index        { tsid: { label, hubId, hubName } } (the street index's rows)
 *   library      Set of library sprite names (assets/decos/manifest.json)
 *   catalog      Map name -> deco-catalog row (size2, hires, sharp)
 *   twins        { name: art } (street-render.js DECO_TWINS)
 *   animated     Set of sprites with a frame strip (deco-anim-list.js)
 *   sharp        Set of sprites with a sharp copy (deco-sharp-list.js)
 *   streetFor    (tsid) -> shipped street JSON or null (for NAV-002 on shipped targets)
 *   assetFiles   Map name -> { sha256 } of stored new art (AST-003)
 *   publish      true for the publish gate (NAV-004)
 *   rules        a list of rule ids or prefixes ("PHY-") to run; default all
 *   profiles     assets/content/style-profiles.json, for the STY rules (P5's js/builder/style-rules.js)
 *   profile      'community' for a player's map (community maps plan 2.5); default the admin builder
 *   ownLabels    Set of the street names on the player's other maps, lower case (TXT-002, community)
 *   owner        the map's owner's user id (community): its own art is named gz_u<owner>_<words>
 *   artUsage     the site's count of the map's own art, { pieces, bytes } (community, PRF-001)
 *   basedOn      the draft's basedOn {tsid, name, street} (community): that street keeps forkDecos
 *
 * The community profile (a player's map, solo only, never part of the world):
 *   - NAV-004 is off: a player's map is reached from its own page, not from Ur.
 *   - NAV-007 (error): an arm, a door or an edit that leads out of the map.
 *   - AST-008 (error): new art (any provenance row other than the CC0 deco library's or the map's
 *     own art), or a sprite not in the library and not the map's own art. The map's own art (phase
 *     A+, js/builder/player-art.js) is a row of origin `player`, named gz_u<owner id>_<words>,
 *     licence CC0-1.0 with its author and kept file; ctx.owner (the map's owner's user id) holds it
 *     to the owner's own uploads. Its pieces and kept MB use the player limits (PRF-001).
 *   - TXT-003: words the word filter catches (js/word-filter.js, the twin of the site's WordFilter.php):
 *     an error on the map's title, street and hub names and arm labels, a warning on a sign's words.
 *   - PHY-005 is a warning: the banner always offers the way back to the map maker.
 *   - PRF-001 and the population use the player limits (js/builder/limits.js); past a limit is an
 *     error there (the site refuses it too), near one stays a warning.
 */
import { compileSchema } from './schema-check.js?v=cc9d1af4';
import { reachStreet, REACH_LIMITS, TIGHT_MARGIN, LANDING_TRIES, AIR_JUMP_TRIES, LANDING_SHARE, streetBuff } from './reach-graph.js?v=fcabb8d6';
import { platformsScreen, barriersScreen, isStandable, isSolidFromBelow, isItemFloor, assertStreetGeometry, avatarHeadReach, platformYAt, worldToScreen, streetWidth, streetHeight } from '../street-model.js?v=df7f514c';
import { gardenPlacementRequest, planStreetPlacements, populationForStreet, rockPlacementRequest, shrinePlacementRequest, streetReservedSpots, treePlacementRequest } from '../street-ecology.js?v=0e5e2c11';
import { jumpApex } from '../avatar-step.js?v=256ba8e8';
import { PLAY_JUMP } from './play-jump.js?v=a55134ee';
import { STY_RULES, styleFindings } from './style-rules.js?v=34ed7ed4';
import { normaliseGadget } from '../map-gadgets.js?v=f4dcf541';
import { REAL_KEYS, mapCan, realProblems, realSprites } from '../map-real.js?v=f078cb05';
import { longPictures } from '../map-long.js?v=dbdf1f02';
import { aftersOf, creatureSprites, routineProblems, thingsOf } from '../map-routines.js?v=10922ab7';
import { normaliseCreature } from '../map-creatures.js?v=0e87a7cb';
import { EFFECT_LIMITS, effectsCost, normaliseEmitter, rumbleShare, emitterAnchor } from '../street-effects.js?v=8cfec446';
import { LICENCE_POLICY, provenanceProblems } from './new-art.js?v=3e6eb835';
import { originalOf } from '../street-changes.js?v=13cfb06f';
import { rideInsides, rideProblems } from '../map-rides.js?v=8b6caac6';
import { postOffFloor, offFloorWords } from './posts.js?v=99b8fa98';
import { floatingLines, FLOAT_REACH, FLOAT_OPEN } from './ground.js?v=699165e9';
import { PLAYER_LIMITS } from './limits.js?v=05ead113';
import { PLAYER_ART_ORIGIN, isPlayerArt, playerArtProblems, mapArtUsage, artQuota, artQuotaWords } from './player-art.js?v=51affbe7';
import { hasBadWord } from '../word-filter.js?v=bbb92ee0';

export const RULES = Object.freeze({
  'SCH-001': ['fatal', 'Zone does not fit the schema'],
  'STR-001': ['fatal', 'Duplicate id'],
  'STR-002': ['fatal', 'No middleground layer'],
  'STR-003': ['fatal', 'No floor'],
  'STR-004': ['error', 'Street smaller than the view'],
  'STR-005': ['warn', 'Parallax layer smaller than the view'],
  'STR-006': ['info', 'Healed geometry'],
  'STR-007': ['warn', 'Line steeper than 60 degrees'],
  'PHY-001': ['error', 'Arrival not on a floor'],
  'PHY-002': ['error', 'Arrival inside a wall or under a low ceiling'],
  'PHY-003': ['error', 'Signpost unreachable'],
  'PHY-004': ['error', 'Door unreachable'],
  'PHY-005': ['error', 'Trap: no way out'],
  'PHY-006': ['warn', 'Tight jump'],
  'PHY-007': ['info', 'Unreachable area'],
  'PHY-008': ['warn', 'Ladder with no deck'],
  'PHY-009': ['warn', 'Signpost off its floor'],
  'POP-001': ['warn', 'Population does not fit'],
  'POP-002': ['error', 'Nowhere to place things'],
  'NAV-001': ['fatal', 'Unknown destination'],
  'NAV-002': ['error', 'Arrival off the target\'s floor'],
  'NAV-003': ['warn', 'One-way road'],
  'NAV-004': ['error', 'Zone unreachable from the world'],
  'NAV-005': ['info', 'Arm label differs from street name'],
  'NAV-006': ['error', 'Hub map and streets disagree'],
  'NAV-008': ['error', 'A ride does not add up'],
  // Community maps (plan 2.5): the community profile only.
  'NAV-007': ['error', 'Leads out of the map'],
  'AST-001': ['fatal', 'Missing art'],
  'AST-002': ['error', 'No provenance'],
  'AST-003': ['error', 'Wrong provenance'],
  'AST-004': ['error', 'Licence or provenance not allowed'],
  'AST-005': ['warn', 'Drawn too large'],
  'AST-006': ['warn', 'Not animated'],
  // Renders only (tools/builder/render.mjs renderInput, lane GROUNDED): never from validateZone.
  'AST-007': ['warn', 'Art left out of the render'],
  'AST-008': ['error', 'New art is not allowed in community maps'],
  'TXT-001': ['error', 'Words not allowed'],
  'TXT-002': ['error', 'Name taken'],
  'TXT-003': ['error', 'Words the filter catches'],
  'PRF-001': ['warn', 'Too heavy'],
  // Zone ambient effects (js/street-effects.js, spec 15 Q12).
  'FX-001': ['error', 'Effect on a missing layer'],
  'FX-002': ['warn', 'Effect off its layer'],
  'FX-003': ['warn', 'Rumble too often or too strong'],
  'FX-004': ['info', 'Burst trimmed to its period'],
  // A map maker's creatures (js/map-creatures.js).
  'CRT-001': ['error', 'Creature on a missing layer'],
  'CRT-002': ['warn', 'Creature off its layer'],
  'CRT-003': ['warn', 'Creature asks for a clip it has not'],
  // Its routine (js/map-routines.js): warnings, since a maker saves halfway through.
  'CRT-004': ['warn', 'Asks for a thing nothing gives'],
  'CRT-005': ['warn', 'Waits for a flag nothing sets'],
  'CRT-006': ['warn', 'A verb nobody can ever do'],
  // A map's quests and what comes and goes with them (js/map-real.js): warnings too.
  'QST-001': ['warn', 'Quest nobody can do'],
  'QST-002': ['warn', 'Never there, or never opens'],
  'QST-003': ['warn', 'Names something the map does not have'],
  'QST-004': ['warn', 'Two of an id'],
  'QST-005': ['info', 'Only way out has to be opened'],
  'QST-006': ['info', 'Made and never used'],
  'QST-007': ['warn', 'Comes from nowhere, or goes nowhere'],
  'QST-008': ['warn', 'A price that makes no sense'],
  // Lava, steam lifts and rafts (js/map-gadgets.js).
  'GDG-001': ['warn', 'Gadget off the street'],
  'GDG-002': ['warn', 'Raft goes nowhere'],
  // Art that stands on the ground (js/builder/ground.js, lane GROUNDED).
  'ART-001': ['warn', 'Floats'],
  // P5's style rules (js/builder/style-rules.js), run here with the rest.
  ...Object.fromEntries(STY_RULES.map((r) => [r.id, [r.severity, r.title]])),
});

/** Spec 12. */
export const LIMITS = Object.freeze({
  streets: 40, width: 8000, height: 6000, layers: 24, decos: 1500, platforms: 600,
  connects: 8, connectsWarn: 5, zoneBytes: 4 * 1024 * 1024, textureWarn: 150 * 1024 * 1024, textureError: 192 * 1024 * 1024,
  emitters: EFFECT_LIMITS.emitters, particles: EFFECT_LIMITS.particles, overdraw: EFFECT_LIMITS.overdraw,
  creatures: 60,
  gadgets: 32,
});
/** The 2012 view (world-zoom.js), the smallest a builder street may be. */
export const MIN_VIEW = Object.freeze({ w: 1000, h: 600 });
/** Rules only the community profile runs. */
export const COMMUNITY_RULES = Object.freeze(['NAV-007', 'AST-008', 'TXT-003']);
/** The validator's limits for a player's map (js/builder/limits.js): past one is an error, never a warning. */
export const COMMUNITY_LIMITS = Object.freeze({
  ...LIMITS,
  streets: PLAYER_LIMITS.streets, width: PLAYER_LIMITS.boundsW, height: PLAYER_LIMITS.boundsH,
  layers: PLAYER_LIMITS.layers, decos: PLAYER_LIMITS.decos, platforms: PLAYER_LIMITS.platforms,
  connects: PLAYER_LIMITS.connects, connectsWarn: PLAYER_LIMITS.connects, zoneBytes: PLAYER_LIMITS.zoneBytes,
  textureWarn: PLAYER_LIMITS.textureMB * 1024 * 1024, textureError: PLAYER_LIMITS.textureMB * 1024 * 1024,
  emitters: PLAYER_LIMITS.emitters, particles: PLAYER_LIMITS.particles, creatures: PLAYER_LIMITS.creatures, gadgets: PLAYER_LIMITS.gadgets,
});
/** The game's wide view: a parallax layer narrower than this shows its edges. */
export const PARALLAX_VIEW = Object.freeze({ w: 960, h: 600 });
export const LICENCES = Object.freeze(Object.keys(LICENCE_POLICY.licences));
const UNWAIVABLE = new Set(['AST-004']);
const SEVERITY_ORDER = { fatal: 0, error: 1, warn: 2, info: 3 };

// —— Fingerprints ——

/** PURE: 64-bit FNV-1a of a string as 16 hex (two 32-bit lanes; sync, so the worker and Node agree). */
export function hash16(text) {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ ((c * 31) & 0xffff), 0x01000193) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/** PURE: the geometry a street's physics findings are computed from. */
export function geometrySignature(street) {
  return JSON.stringify([street.bounds, street.platforms, street.barriers || [], street.ladders || [], street.signposts || [], street.doors || [], street.physics || null]);
}

// —— Small helpers ——

const lc = (s) => String(s ?? '').toLowerCase();
const round = (n) => Math.round(Number(n) || 0);
const pt = (x, y, space = 'screen') => ({ x: round(x), y: round(y), space });

function aliases(tsid) {
  const out = [tsid];
  if (/^L/.test(tsid)) out.push(`G${tsid.slice(1)}`);
  if (/^G/.test(tsid)) out.push(`L${tsid.slice(1)}`);
  return out;
}

/** PURE: the index key a tsid names, after L/G aliasing, or null. */
export function resolveTsid(index, tsid) {
  if (!index || !tsid) return null;
  for (const a of aliases(String(tsid))) if (Object.prototype.hasOwnProperty.call(index, a)) return a;
  return null;
}

/** PURE: the placement requests game.js makes for a street's population (startStreet). */
export function placementRequests(pop) {
  return [
    { key: 'player', count: 1, clearance: 190 },
    treePlacementRequest(pop),
    gardenPlacementRequest(pop),
    { key: 'vendor', count: pop.vendor ? 1 : 0, clearance: 120 },
    // The shrine where its street's picture shows it (fixed), else planned.
    shrinePlacementRequest(pop),
    rockPlacementRequest(pop),
    { key: 'piggies', count: pop.piggies, clearance: 92 },
    { key: 'chickens', count: pop.chickens, clearance: 86 },
    { key: 'butterflies', count: pop.butterflies, clearance: 62 },
    { key: 'flyingButterflies', count: pop.flyingButterflies, clearance: 58 },
    { key: 'apples', count: pop.apples, clearance: 30 },
    { key: 'musicblocks', count: pop.musicblocks, clearance: 45 },
    { key: 'quoins', count: pop.quoins, clearance: 28 },
  ];
}

/** PURE: the words a text breaks (TXT-001): "glitch" in any case, or an em dash. */
export function badWords(text) {
  const out = [];
  if (/glitch/i.test(String(text || ''))) out.push('glitch');
  if (/\u2014/.test(String(text || ''))) out.push('em dash');
  return out;
}

/**
 * PURE: the ops that heal a street's lines (STR-006, LocationPhysicsHealer): every line left to
 * right, its ends inside the bounds. The editor applies them; the validator only reports.
 */
export function healOps(key, street) {
  const ops = [];
  const { l, r, t, b } = street.bounds;
  for (const p of street.platforms || []) {
    let { x1, y1, x2, y2 } = p;
    if (x1 > x2) [x1, y1, x2, y2] = [x2, y2, x1, y1];
    const clip = (x, y, ox, oy) => {
      const nx = Math.max(l, Math.min(r, x));
      const ny = nx === x || ox === x ? y : oy + ((y - oy) * (nx - ox)) / (x - ox);
      return [nx, Math.max(t, Math.min(b, ny))];
    };
    [x1, y1] = clip(x1, y1, x2, y2);
    [x2, y2] = clip(x2, y2, x1, y1);
    const set = {};
    for (const [k, v] of Object.entries({ x1: round(x1), y1: round(y1), x2: round(x2), y2: round(y2) })) if (p[k] !== v) set[k] = v;
    if (Object.keys(set).length) ops.push({ op: 'platform.set', street: key, id: p.id, set });
  }
  return ops;
}

/**
 * PURE: the community maps' fixed jump's apex with these multipliers, stepped as the game steps it
 * (142.5 px at normal): every map and draft is played with it, whoever plays (js/builder/play-jump.js).
 */
export function plainApex(buff = {}) {
  return jumpApex(PLAY_JUMP, buff);
}

/** The highest ledge to ask for over a floor: the plain jump less the tight-jump margin (134 px). */
export const LEDGE_RISE = Math.floor(plainApex()) - TIGHT_MARGIN;

// —— Arrivals ——

/**
 * PURE: every arrival on each zone street (screen space of that street): connects from the zone's
 * other streets and from edits[], plus editor.spawn. Returns Map key -> [{x, y, from}].
 */
export function zoneArrivals(zone) {
  const byTsid = new Map((zone.streets || []).map((s) => [s.street?.tsid, s.key]));
  const rowOf = new Map((zone.streets || []).map((s) => [s.key, s.street]));
  const out = new Map((zone.streets || []).map((s) => [s.key, []]));
  // The post on the target street where an arm lands: at the arrival's x, leading back (arriveFor).
  const postAt = (key, x, fromTsid) => {
    const t = rowOf.get(key);
    if (!t?.bounds) return null;
    return (t.signposts || []).find((p) => Math.abs(p.x - t.bounds.l - x) <= 2 && (p.connects || []).some((c) => c.tsid === fromTsid))?.id || null;
  };
  for (const s of zone.streets || []) {
    for (const post of s.street?.signposts || []) {
      for (const c of post.connects || []) {
        const key = byTsid.get(c.tsid);
        if (key && c.arrive && !c.hidden) out.get(key).push({ x: c.arrive.x, y: c.arrive.y, from: `${s.key}/${post.id}`, post: postAt(key, c.arrive.x, s.street.tsid) });
      }
    }
    const sp = s.editor?.spawn;
    if (sp && Number.isFinite(sp.x) && Number.isFinite(sp.y)) out.get(s.key).push({ x: sp.x, y: sp.y, from: 'spawn' });
  }
  for (const e of zone.edits || []) {
    const c = e.connect || e.newSignpost?.connects?.[0];
    const key = c && byTsid.get(c.tsid);
    if (key && c.arrive) out.get(key).push({ x: c.arrive.x, y: c.arrive.y, from: `world:${e.tsid}`, post: postAt(key, c.arrive.x, e.tsid) });
  }
  return out;
}

/** PURE: stand-in arrivals for a street nothing leads to yet: the floor at each signpost. */
function fallbackArrivals(street) {
  const lines = platformsScreen(street);
  const out = [];
  for (const s of street.signposts || []) {
    const p = worldToScreen(street, s.x, s.y);
    let best = null;
    for (const q of lines) {
      if (!isStandable(q)) continue;
      const y = platformYAt(q, p.x, 4);
      if (y == null || y < p.y - 40) continue;
      if (!best || y < best) best = y;
    }
    if (best != null) out.push({ x: p.x, y: best, from: `post:${s.id}`, fallback: true });
  }
  return out;
}

// —— The reach rules for one street ——

/**
 * PURE: the PHY rules for one street from its arrivals. `key` names the street in `at`; `buff`
 * defaults to the street's own physics. Returns { findings, reach }.
 */
export function reachFindings(key, street, arrivals, { want = () => true, reach = null, buff = null, zoneStreet = false } = {}) {
  const findings = [];
  const sig = geometrySignature(street);
  const add = (rule, at, message, where, data, fix) => {
    if (!want(rule)) return;
    findings.push({ rule, severity: RULES[rule][0], street: key, at: `${key}/${at}`, message, where, data, fix, fingerprint: hash16(`${rule}|${key}/${at}|${sig}`) });
  };
  const lines = platformsScreen(street);
  const barriers = barriersScreen(street);
  const head = avatarHeadReach(streetBuff(street).scale);
  const named = new Set();
  // PHY-001, PHY-002: each arrival stands on a floor, clear of walls and low ceilings.
  arrivals.forEach((a, i) => {
    if (a.fallback) return;
    const at = a.from === 'spawn' ? 'spawn' : `arrival:${i + 1}`;
    const floorBelow = lines.some((p) => {
      if (!isStandable(p)) return false;
      const y = platformYAt(p, a.x, 4);
      return y != null && y - a.y >= -2 && y - a.y <= 12;
    });
    if (!floorBelow) {
      // P7: the arm lands at a post here; when the post is the problem, the finding names it.
      const post = a.post ? (street.signposts || []).find((p) => p.id === a.post) : null;
      const off = post ? postOffFloor(street, post) : null;
      if (post && off) {
        named.add(post.id);
        add('PHY-001', post.id, `${offFloorWords(post, off)} The arm from ${a.from} lands there, at ${round(a.x)}, ${round(a.y)}, with no floor within 12 px under it.`, pt(a.x, a.y), { from: a.from, post: post.id, gap: off.gap, floor: off.floor?.line ?? null }, 'Stand the post on its floor and work the arrivals out again: cli.mjs arrivals --posts, or "Stand it on the floor" in the inspector.');
      } else if (post) {
        add('PHY-001', at, `The arm from ${a.from} still lands at ${round(a.x)}, ${round(a.y)}, where signpost ${post.id} stood; there is no floor within 12 px under it now.`, pt(a.x, a.y), { from: a.from, post: post.id }, 'Work the arrivals out again: cli.mjs arrivals, or "Work it out" on the arm.');
      } else {
        add('PHY-001', at, `The arrival at ${round(a.x)}, ${round(a.y)} (from ${a.from}) has no floor within 12 px under it.`, pt(a.x, a.y), { from: a.from }, 'Move the arrival onto a floor line, or draw a floor under it.');
      }
    }
    const wall = barriers.find((w) => Math.abs(w.x - a.x) <= 2 && Math.min(a.y, w.yBot) - Math.max(a.y - 80, w.yTop) > 0);
    const ceiling = lines.find((p) => {
      if (!isSolidFromBelow(p)) return false;
      const y = platformYAt(p, a.x, 0);
      return y != null && y < a.y && a.y - y < head.reach;
    });
    if (wall || ceiling) {
      add('PHY-002', at, wall
        ? `The arrival at ${round(a.x)}, ${round(a.y)} is inside wall ${wall.id}.`
        : `The arrival at ${round(a.x)}, ${round(a.y)} is under a ceiling ${round(a.y - platformYAt(ceiling, a.x, 0))} px over the feet (the head needs ${head.reach}).`,
      pt(a.x, a.y), { from: a.from, wall: wall?.id, ceiling: ceiling?.id }, 'Move the arrival clear of the wall or ceiling.');
    }
  });
  // G555: a ladder a jump lifts you to is a way out, as in the game (Up jumps and takes it). The shipped
  // placement data stays built without it (build-unreached-floors.mjs): that's street ecology's, not this report's.
  const r = reach || reachStreet(street, arrivals, { jumpGrab: true, ...(buff ? { buff } : {}) });
  const real = arrivals.filter((a) => !a.fallback);
  const fromWords = (t) => {
    const i = t.reachedFrom.findIndex((x) => !x);
    const a = r.arrivals[i];
    return a ? `${round(a.x)}, ${round(a.y)}` : 'the arrival';
  };
  // PHY-003, PHY-004: every exit from every arrival.
  for (const t of r.targets) {
    const missed = t.reachedFrom.some((x) => !x);
    const rule = t.kind === 'door' ? 'PHY-004' : 'PHY-003';
    if (missed && r.arrivals.length) {
      const what = t.kind === 'door' ? `Door ${t.id}` : `Signpost ${t.id}`;
      const closest = t.closest ? { ...t.closest, jump: Math.round(plainApex(streetBuff(street).buff)) } : null;
      add(rule, t.id, `${what}${t.label ? ` (to ${t.label})` : ''} cannot be reached from the arrival at ${fromWords(t)}.`, pt(t.x, t.y), {
        from: r.arrivals.filter((a, i) => !t.reachedFrom[i]).map((a) => a.from),
        closest,
        fallback: real.length === 0,
      }, closest && closest.rise > 0
        ? `The nearest place you can stand is ${closest.rise} px under it. Lower its ledge to ${LEDGE_RISE} px or less over a floor you can reach, or add a ladder.`
        : 'Add a floor, a ledge within a jump, or a ladder up to it.');
    } else if (t.reached && t.margin >= 0 && t.margin < 1) {
      // The route's tightest jump: too little height to spare, or (P7) a landing so near a ledge's
      // end that a keyboard player's takeoff, a few px early or late, misses it.
      const j = t.tight || {};
      const what = t.kind === 'door' ? `Door ${t.id}` : `Signpost ${t.id}`;
      const rise = Number.isFinite(j.rise) ? Math.round(j.rise * 10) / 10 : null;
      const share = Number.isFinite(j.share) ? j.share : null;
      const byHeight = rise != null && rise / TIGHT_MARGIN <= (share == null ? Infinity : share / LANDING_SHARE);
      const from = Number.isFinite(j.x) ? ` (the ${j.air ? 'walk-off and air jump' : `${j.run ? 'running ' : ''}jump`} from ${round(j.x)}, ${round(j.y)} to ${round(j.lx)}, ${round(j.ly)})` : '';
      const tries = j.air ? `of air jumps pressed up to 3 frames early or late, ${Math.round((share ?? 0) * AIR_JUMP_TRIES.length)} in ${AIR_JUMP_TRIES.length}` : `of takeoffs up to 12 px early or late, ${Math.round((share ?? 0) * LANDING_TRIES.length)} in ${LANDING_TRIES.length}`;
      add('PHY-006', t.id, byHeight
        ? `${what} needs a jump with only ${Math.round(rise)} px to spare${from}.`
        : `${what} needs a landing a keyboard player often misses${from}: ${tries} land on ${j.line || 'that ledge'}.`,
      pt(t.x, t.y), { margin: rise, landing: share == null ? null : Math.round(share * 100) / 100, kind: byHeight ? 'height' : 'landing', line: j.line ?? null, air: Boolean(j.air), from: Number.isFinite(j.x) ? { x: round(j.x), y: round(j.y) } : null, to: Number.isFinite(j.lx) ? { x: round(j.lx), y: round(j.ly) } : null, run: Boolean(j.run), dir: j.dir ?? 0 },
      byHeight ? 'Lower the ledge or close the gap by at least 8 px.' : 'Widen the ledge it lands on, or move it so the jump lands 15 px or more from its ends.');
    }
  }
  // PHY-005: places you can get to and never leave.
  for (const trap of r.traps) {
    add('PHY-005', trap.line, `Line ${trap.line} can be reached but no exit can be reached from it.`, pt(trap.x, trap.y), { points: trap.points }, 'Add a way back up (a ledge within a jump or a ladder), or a signpost there.');
  }
  // PHY-007: standable lines no arrival reaches (scenery is fine; listed).
  for (const u of r.unreached) {
    if (String(u.line).startsWith('gadget_')) continue;
    add('PHY-007', u.line, `Line ${u.line} cannot be reached from any arrival.`, pt((u.x1 + u.x2) / 2, (u.y1 + u.y2) / 2), {}, 'Fine for scenery. Otherwise give it a way up.');
  }
  // PHY-008: ladders with no floor at the foot or no deck at the top.
  for (const d of r.deckless) {
    if (String(d.id).startsWith('gadget_')) continue;
    add('PHY-008', d.id, `Ladder ${d.id} has ${!d.foot ? 'no floor at its foot' : 'no deck to step onto at its top'}.`, pt(d.x, d.foot ? d.yTop : d.yBot), { foot: d.foot, deck: d.deck }, d.foot ? 'Put a floor line within 48 px of the ladder\'s top.' : 'Stand the ladder on a floor line.');
  }
  // PHY-009 (P7): a signpost floating over its floor or sunk into it, as after its floor moved.
  // Zone streets only (shipped streets keep Tiny Speck's posts as they are).
  if (zoneStreet) {
    for (const post of street.signposts || []) {
      if (named.has(post.id)) continue;
      const off = postOffFloor(street, post);
      if (!off) continue;
      const foot = worldToScreen(street, post.x, post.y);
      add('PHY-009', post.id, offFloorWords(post, off), pt(foot.x, foot.y), { gap: off.gap, floor: off.floor?.line ?? null, why: off.why }, off.why === 'none' ? 'Move the post over a floor, or draw a floor under it.' : 'Stand it on the floor: cli.mjs arrivals --posts, or "Stand it on the floor" in the inspector (the arms landing there follow).');
    }
  }
  return { findings, reach: r };
}

/**
 * PURE: words for a street a visitor can only leave once something on the map has changed (a bridge that is
 * built, an arm that opens: js/map-real.js), or '' when there is always a way.
 */
function shutIn(street, arrivals, now) {
  const arms = (street.signposts || []).flatMap((p) => (p.connects || []).filter((c) => !c.hidden).map((c) => ({ id: p.id, shut: Boolean(c.when?.some((w) => !/^!?(?:round|time):/.test(w))) })));
  const comes = (street.gadgets || []).some((g) => g?.when?.length);
  if ((!comes && !arms.some((a) => a.shut)) || !now.targets.some((t) => t.reached)) return '';
  const r = comes ? reachStreet(street, arrivals, { jumpGrab: true, always: true }) : now;
  const open = r.targets.some((t) => t.reached && (t.kind === 'door' || arms.some((a) => a.id === t.id && !a.shut)));
  return open ? '' : 'Whoever comes here can only leave by a way that has to be opened first.';
}

// —— The whole zone ——

/** PURE: validate a zone. See the header for ctx. */
export function validateZone(zone, ctx = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const want = (rule) => !ctx.rules || ctx.rules.some((r) => rule === r || rule.startsWith(r));
  const findings = [];
  const reach = {};
  const add = (rule, streetKey, at, message, where = null, data = {}, fix = '', sig = '') => {
    if (!want(rule)) return;
    const full = streetKey ? `${streetKey}/${at}` : at;
    findings.push({ rule, severity: RULES[rule][0], street: streetKey || null, at: full, message, where, data, fix, fingerprint: hash16(`${rule}|${full}|${sig}`) });
  };
  const streets = Array.isArray(zone?.streets) ? zone.streets : [];
  const community = ctx.profile === 'community';
  const L = community ? COMMUNITY_LIMITS : LIMITS;
  const forkTsid = (ctx.basedOn || zone?.basedOn)?.street || null;

  // SCH-001.
  if (ctx.schema && want('SCH-001')) {
    const check = ctx.schemaCheck || compileSchema(ctx.schema);
    for (const e of check(zone).slice(0, 50)) {
      const key = /^\/streets\/(\d+)/.exec(e.path);
      add('SCH-001', key ? streets[Number(key[1])]?.key : null, e.path || '/', `${e.path || 'The zone'}: ${e.message}`, null, { path: e.path, keyword: e.keyword }, 'Fix the field the path names.');
    }
  }

  // PRF-001: the document and the zone.
  const bytes = JSON.stringify(zone).length;
  if (bytes > L.zoneBytes * 0.8) add('PRF-001', null, 'zone', `The zone is ${Math.round(bytes / 1024)} KB (the limit is ${L.zoneBytes / 1024} KB).`, null, bytes > L.zoneBytes ? { bytes } : { bytes, warn: true }, 'Split it into two zones.');
  if (streets.length > L.streets) add('PRF-001', null, 'zone', `The zone has ${streets.length} streets (at most ${L.streets}).`, null, { streets: streets.length });

  const zoneTsids = new Map(streets.map((s) => [s.street?.tsid, s]));
  // TXT-001, TXT-003 on a player's map's title (its public name, and its hub's).
  if (community) {
    const bad = badWords(zone?.title);
    if (bad.length) add('TXT-001', null, 'title', `The map's title "${zone.title}" uses ${bad.join(' and ')}.`, null, { words: bad }, 'Reword it.');
    if (hasBadWord(zone?.proposal)) add('TXT-003', null, 'proposal', 'The note on bringing it to Ur has a word the filter catches.', null, {}, 'Reword it.');
    if (hasBadWord(zone?.title)) add('TXT-003', null, 'title', `The map's title "${zone.title}" has a word the filter catches.`, null, {}, 'Pick a different title.');
  }
  const arrivals = zoneArrivals(zone);
  const labelOf = (tsid) => zoneTsids.get(tsid)?.street?.label ?? ctx.index?.[resolveTsid(ctx.index, tsid)]?.label ?? null;
  // A published zone's own index rows (spec 11) are not "shipped" names it could clash with.
  const shippedLabels = ctx.shippedLabels || (ctx.index ? new Set(Object.entries(ctx.index).filter(([t, r]) => !zoneTsids.has(t) && !(zone?.id && r?.zone === zone.id)).map(([, r]) => lc(r.label))) : null);
  /** Whether a shipped street leads back to a zone street: its own arms, or a zone edit on it. */
  const leadsBack = (shipped, zoneTsid) => {
    const own = aliases(shipped);
    if ((zone.edits || []).some((e) => own.includes(e.tsid) && [e.connect, ...(e.newSignpost?.connects || [])].some((c) => c && c.tsid === zoneTsid && !c.hidden))) return true;
    const target = ctx.streetFor ? ctx.streetFor(shipped) : null;
    // Without the shipped street to look at, give it the benefit of the doubt.
    if (!ctx.streetFor) return true;
    return (target?.signposts || []).some((p) => (p.connects || []).some((c) => c.tsid === zoneTsid && !c.hidden));
  };

  for (const row of streets) {
    const key = row.key;
    const s = row.street;
    if (!s || typeof s !== 'object') continue;
    const sig = s.bounds && s.platforms ? geometrySignature(s) : '';
    const f = (rule, at, message, where, data, fix) => add(rule, key, at, message, where, data, fix, sig);

    // STR-001: ids unique per kind; layer ids unique; deco ids unique across the street.
    const dup = (kind, list) => {
      const seen = new Set();
      for (const item of list || []) {
        if (item?.id == null) continue;
        if (seen.has(item.id)) f('STR-001', item.id, `Two ${kind} share the id ${item.id}.`, null, { kind, id: item.id }, 'Give one of them a new id.');
        seen.add(item.id);
      }
    };
    dup('platforms', s.platforms);
    dup('walls', s.barriers);
    dup('ladders', s.ladders);
    dup('signposts', s.signposts);
    dup('effects', s.emitters);
    dup('creatures', s.creatures);
    dup('gadgets', s.gadgets);
    dup('doors', s.doors);
    dup('layers', s.layers);
    dup('decos', (s.layers || []).flatMap((l) => l.decos || []));
    // STR-002.
    const mids = (s.layers || []).filter((l) => l.id === 'middleground').length;
    if (mids !== 1) f('STR-002', 'layers', mids ? `The street has ${mids} middleground layers; it needs exactly one.` : 'The street has no middleground layer.', null, { count: mids }, 'Keep exactly one layer with the id middleground.');
    // STR-003.
    let geometryOk = true;
    try {
      assertStreetGeometry(s);
    } catch (err) {
      geometryOk = false;
      f('STR-003', 'platforms', `The street will not load: ${err.message}.`, null, {}, 'Add a floor line and at least one deco.');
    }
    if (geometryOk && !(s.platforms || []).some(isStandable)) {
      geometryOk = false;
      f('STR-003', 'platforms', 'The street has no line to stand on.', null, {}, 'Draw a floor line (Q).');
    }
    if (!s.bounds) continue;
    const W = streetWidth(s);
    const H = streetHeight(s);
    // STR-004, PRF-001 size.
    if (W < MIN_VIEW.w || H < MIN_VIEW.h) f('STR-004', 'bounds', `The street is ${W} by ${H}; the view is ${MIN_VIEW.w} by ${MIN_VIEW.h}.`, null, { w: W, h: H }, 'Make it at least 1000 wide and 600 tall.');
    // A copy of one of the game's streets may be as big as that street is.
    const [maxW, maxH] = community && originalOf(s) ? [PLAYER_LIMITS.forkW, PLAYER_LIMITS.forkH] : [L.width, L.height];
    if (W > maxW || H > maxH) f('PRF-001', 'bounds', `The street is ${W} by ${H} (at most ${maxW} by ${maxH}).`, null, { w: W, h: H });
    // STR-005.
    for (const l of s.layers || []) {
      if (l.id === 'middleground' || !(l.w > 0 && l.h > 0)) continue;
      if (l.w < PARALLAX_VIEW.w || l.h < PARALLAX_VIEW.h) f('STR-005', l.id, `Layer ${l.name || l.id} is ${l.w} by ${l.h}; its edges show in a ${PARALLAX_VIEW.w} by ${PARALLAX_VIEW.h} view.`, null, { w: l.w, h: l.h }, 'Make the layer at least 960 wide and 600 tall.');
    }
    // STR-006, STR-007.
    const heal = healOps(key, s);
    if (heal.length) f('STR-006', 'platforms', `${heal.length} line${heal.length === 1 ? '' : 's'} ran right to left or past the street's edge; the editor heals them.`, null, { ops: heal }, '');
    for (const p of s.platforms || []) {
      const dx = Math.abs(p.x2 - p.x1);
      const dy = Math.abs(p.y2 - p.y1);
      if (dy > 1.73 * dx) {
        const a = worldToScreen(s, (p.x1 + p.x2) / 2, (p.y1 + p.y2) / 2);
        f('STR-007', p.id, `Line ${p.id} is steeper than 60 degrees; the avatar walks it badly.`, pt(a.x, a.y), { dx, dy }, 'Use a wall for a vertical edge.');
      }
    }
    // PRF-001 counts.
    const decoCount = (s.layers || []).reduce((n, l) => n + (l.decos || []).length, 0);
    // A copy of a shipped street may keep Tiny Speck's own deco count.
    const decoMax = community && (originalOf(s) || (forkTsid && s.tsid === forkTsid)) ? Math.max(L.decos, PLAYER_LIMITS.forkDecos) : L.decos;
    const own = community && originalOf(s) ? { layers: PLAYER_LIMITS.forkLayers, platforms: PLAYER_LIMITS.forkPlatforms } : L;
    const counts = [['layers', (s.layers || []).length, own.layers], ['decos', decoCount, decoMax], ['platforms', (s.platforms || []).length, own.platforms]];
    for (const [what, n, max] of counts) {
      if (n > max) f('PRF-001', what, `${n} ${what} (at most ${max}).`, null, { n, max });
      else if (n > max * 0.8) add('PRF-001', key, what, `${n} ${what}, near the limit of ${max}.`, null, { n, max, warn: true }, '', sig);
    }
    // PRF-001 texture memory: each distinct sprite's 2x file, 4 bytes a pixel.
    if (ctx.catalog) {
      let tex = 0;
      const seen = new Set();
      for (const d of [...(s.layers || []).flatMap((l) => l.decos || []), ...(s.creatures || []), ...(s.creatures || []).flatMap(longPictures), ...(s.gadgets || []).filter((g) => g?.sprite)]) {
        if (seen.has(d.sprite)) continue;
        seen.add(d.sprite);
        // A zone's own art (new art, a player's art) counts by its kept file's size.
        const row = zone.assets?.[d.sprite];
        const size = ctx.catalog.get(d.sprite)?.size2 || (row && row.origin !== 'tinyspeck-cc0' && row.w && row.h ? [row.w, row.h] : null);
        if (size) tex += size[0] * size[1] * 4;
      }
      if (tex > L.textureError) f('PRF-001', 'textures', `Its art needs about ${Math.round(tex / 1048576)} MB of texture memory (at most ${L.textureError / 1048576}).`, null, { bytes: tex });
      else if (tex > L.textureWarn) f('PRF-001', 'textures', `Its art needs about ${Math.round(tex / 1048576)} MB of texture memory (warn at ${L.textureWarn / 1048576}).`, null, { bytes: tex, warn: true });
    }
    // Connects per signpost.
    for (const p of s.signposts || []) {
      const n = (p.connects || []).length;
      if (n > L.connects) f('PRF-001', p.id, `Signpost ${p.id} has ${n} arms (at most ${L.connects}).`, null, { n });
      else if (n > L.connectsWarn) f('PRF-001', p.id, `Signpost ${p.id} has ${n} arms (more than ${L.connectsWarn} crowd the post).`, null, { n, warn: true });
    }

    // Zone ambient effects: FX-001..004, PRF-001 (emitters, live particles, overdraw).
    if (Array.isArray(s.emitters) && s.emitters.length) {
      const cost = effectsCost(s);
      for (const [what, n, max, words] of [['emitters', cost.emitters, L.emitters, 'effects'], ['particles', cost.particles, L.particles, 'particles alive at once'], ['overdraw', cost.overdraw, L.overdraw, 'screens of particle overdraw']]) {
        if (n > max) f('PRF-001', `effects/${what}`, `The street's effects make ${n} ${words} (at most ${max}).`, null, { n, max, cost }, 'Lower the rate or size of the busiest effects, or remove some.');
        else if (n > max * 0.8) f('PRF-001', `effects/${what}`, `The street's effects make ${n} ${words}, near the limit of ${max}.`, null, { n, max, cost, warn: true }, 'Lower the rate or size of the busiest effects.');
      }
      for (const e of s.emitters) {
        if (!e || typeof e !== 'object') continue;
        const n = normaliseEmitter(e);
        const layer = (s.layers || []).find((l) => l.id === n.layer);
        if (!layer) {
          f('FX-001', e.id, `Effect ${e.id} is on layer "${n.layer}", which this street does not have.`, null, { layer: n.layer }, `Put it on one of the street's layers: ${(s.layers || []).map((l) => l.id).join(', ')}.`);
          continue;
        }
        const a = emitterAnchor(s, n);
        const lw = n.layer === 'middleground' ? W : Number(layer.w) || W;
        const lh = n.layer === 'middleground' ? H : Number(layer.h) || H;
        // What falls may begin over the top of the street: it is seen on the way down.
        const off = n.kind === 'fall' ? a.x + n.w / 2 < 0 || a.x - n.w / 2 > lw || a.y > lh || a.y + n.height < 0 : a.x < 0 || a.x > lw || a.y < 0 || a.y > lh;
        if (off) f('FX-002', e.id, `Effect ${e.id} sits at ${n.x}, ${n.y}, outside its layer (${n.layer}, ${lw} by ${lh}), so nobody will see it.`, n.layer === 'middleground' ? pt(a.x, a.y) : null, { x: n.x, y: n.y }, 'Move it onto the layer.');
        if (Array.isArray(e.period) && Number(e.burst) > Math.min(...e.period.map(Number))) f('FX-004', e.id, `Effect ${e.id} bursts for ${e.burst} s but restarts every ${e.period.join(' to ')} s; the burst is trimmed to ${n.burst} s.`, null, { burst: e.burst, period: e.period }, 'Shorten the burst, or leave out the period to keep it going.');
      }
    }
    // A map maker's creatures: CRT-001..003, PRF-001 (how many), TXT-001 and TXT-003 (what they say).
    if (Array.isArray(s.creatures) && s.creatures.length) {
      if (s.creatures.length > L.creatures) f('PRF-001', 'creatures', `The street has ${s.creatures.length} creatures (at most ${L.creatures}).`, null, { n: s.creatures.length, max: L.creatures });
      for (const c of s.creatures) {
        if (!c || typeof c !== 'object') continue;
        const n = normaliseCreature(c);
        const who = n.name ? `${n.name} (${c.id})` : `Creature ${c.id}`;
        const layer = (s.layers || []).find((l) => l.id === n.layer);
        if (!layer) {
          f('CRT-001', c.id, `${who} is on layer "${n.layer}", which this street does not have.`, null, { layer: n.layer }, `Put it on one of the street's layers: ${(s.layers || []).map((l) => l.id).join(', ')}.`);
          continue;
        }
        const mid = n.layer === 'middleground';
        const at = mid ? { x: n.x - s.bounds.l, y: n.y - s.bounds.t } : { x: n.x, y: n.y };
        const lw = mid ? W : Number(layer.w) || W;
        const lh = mid ? H : Number(layer.h) || H;
        if (n.move?.kind !== 'pass' && n.move?.kind !== 'path' && (at.x < 0 || at.x > lw || at.y < 0 || at.y > lh + 200)) f('CRT-002', c.id, `${who} stands at ${n.x}, ${n.y}, outside its layer (${n.layer}, ${lw} by ${lh}), so nobody will see it.`, mid ? pt(at.x, at.y) : null, { x: n.x, y: n.y }, 'Move it onto the layer.');
        const asked = [...(Array.isArray(c.habits) ? c.habits : []), ...(Array.isArray(c.verbs) ? c.verbs.flatMap((v) => [v?.clip, v?.refuse?.clip, ...aftersOf(v).map((a) => a.clip)]) : []), ...(Array.isArray(c.moods) ? c.moods.flatMap((m) => [m?.idle, m?.walk, m?.hello, m?.refuse]) : []), c.near?.clip, c.shy?.hide, c.swoop?.clip].filter(Boolean);
        if (Array.isArray(c.move?.clips)) asked.push(...c.move.clips.flatMap((k) => [k?.wait, k?.walk]).filter(Boolean));
        const missing = asked.filter((k) => !c.clips?.[k]);
        if (missing.length) f('CRT-003', c.id, `${who} plays ${missing.join(' and ')}, which is not one of its clips.`, null, { missing }, 'Name a clip it has, or add the clip.');
        const lost = [...(Array.isArray(c.verbs) ? c.verbs : []), c.near].find((v) => v?.goes && !(s.signposts || []).some((p) => p?.id === v.goes && p.connects?.length));
        if (lost) f('CRT-003', c.id, `${who} goes by ${lost.goes}, which is not a signpost with an arm on this street.`, null, { goes: lost.goes }, 'Name one of this street\'s signposts.');
        // A long body goes only where its maker drew a way, in a skin it has, and is ridden only where it has a seat.
        const named = (Array.isArray(c.moods) ? c.moods : []).flatMap((m) => [m?.way && !n.long?.ways[m.way] ? `the way ${m.way}` : '', m?.skin && !n.long?.skins.some((k) => k.name === m.skin) ? `the skin ${m.skin}` : '']).filter(Boolean);
        if (c.long && !n.long) f('CRT-003', c.id, `${who} has a long body with no strip or no way to lie along.`, null, {}, 'Give it a skin and a way of two points or more.');
        else if (named.length) f('CRT-003', c.id, `${who} has a mood with ${named.join(' and ')}, which its long body does not have.`, null, { missing: named }, 'Name one it has, or draw it.');
        if ((Array.isArray(c.verbs) ? c.verbs : []).some((v) => v?.pose === 'ride') && !n.long?.seat) f('CRT-003', c.id, `${who} can be ridden, but has no seat.`, null, {}, 'Give its long body a seat.');
        // Whom it swoops at has to be there, and has to know how to take it.
        const them = c.swoop?.at ? (s.creatures || []).find((o) => o?.id === c.swoop.at) : null;
        if (c.swoop?.at && (!them || them === c)) f('CRT-003', c.id, `${who} swoops at ${c.swoop.at}, which is ${them ? 'itself' : 'not on this street'}.`, null, { at: c.swoop.at }, 'Name another creature of this street.');
        else if (them && c.swoop.hit && !them.clips?.[c.swoop.hit]) f('CRT-003', c.id, `${who} makes ${them.name || them.id} play ${c.swoop.hit}, which is not one of its clips.`, null, { missing: [c.swoop.hit] }, 'Name a clip it has, or add the clip.');
        if (c.swoop?.foiled?.lasts && !(c.swoop.foiled.when || []).some((w) => /^wearing:/.test(w))) f('CRT-003', c.id, `${who} wears something out (foiled lasts), but its when names nothing worn.`, null, {}, 'Put wearing:<outfit> in its when, or take lasts away.');
        const said = [...(c.swoop?.says || []), ...(c.swoop?.foiled?.says || []), ...(c.swoop?.foiled?.breaks?.says || []), c.name, c.about, ...(c.says || []), ...(c.verbs || []).flatMap((v) => [v?.label, v?.says, v?.tip, v?.why, v?.refuse?.says, ...aftersOf(v).map((a) => a.says)]), ...thingsOf(c).flatMap((t) => [t.thing.name, t.thing.about]), ...(Array.isArray(c.moods) ? c.moods.flatMap((m) => [m?.about, ...(m?.says || [])]) : []), ...(c.near?.says || []), ...(Array.isArray(c.hearts?.at) ? c.hearts.at.map((h) => h?.says) : [])].filter((t) => typeof t === 'string');
        for (const t of said) {
          const bad = badWords(t);
          if (bad.length) f('TXT-001', c.id, `${who} says "${t}", which uses ${bad.join(' and ')}.`, null, { words: bad }, 'Reword it.');
          else if (community && hasBadWord(t)) f('TXT-003', c.id, `${who} says "${t}", which has a word the filter catches.`, null, {}, 'Pick different words.');
        }
      }
    }
    // Gadgets: GDG-001, GDG-002, PRF-001 (how many).
    if (Array.isArray(s.gadgets) && s.gadgets.length) {
      if (s.gadgets.length > L.gadgets) f('PRF-001', 'gadgets', `The street has ${s.gadgets.length} gadgets (at most ${L.gadgets}).`, null, { n: s.gadgets.length, max: L.gadgets });
      for (const raw of s.gadgets) {
        if (!raw || typeof raw !== 'object') continue;
        const n = normaliseGadget(raw);
        const off = (x, y) => x < s.bounds.l || x > s.bounds.r || y < s.bounds.t || y > s.bounds.b + 40;
        if (off(n.x, n.y) || (n.x2 !== undefined && off(n.x2, n.y2))) f('GDG-001', raw.id, `Gadget ${raw.id} is at ${n.x}, ${n.y}, off the street.`, pt(n.x - s.bounds.l, n.y - s.bounds.t), { x: n.x, y: n.y }, 'Move it onto the street.');
        if (n.kind === 'mover' && n.x === n.x2 && n.y === n.y2) f('GDG-002', raw.id, `Gadget ${raw.id} is a raft with nowhere to go.`, pt(n.x - s.bounds.l, n.y - s.bounds.t), {}, 'Give it x2, y2: the other end of its way.');
      }
    }
    if (s.rumble && typeof s.rumble === 'object') {
      const share = rumbleShare(s.rumble);
      if (share > EFFECT_LIMITS.rumbleShare) f('FX-003', 'rumble', `The rumble shakes ${Math.round(share * 100)}% of the time (${s.rumble.duration} s every ${(s.rumble.every || []).join(' to ')} s); more than a third wears players out.`, null, { share }, 'Space the rumbles further apart, or make them shorter.');
      if (community && Number(s.rumble.strength) > PLAYER_LIMITS.rumble) f('PRF-001', 'rumble', `The rumble shakes ${s.rumble.strength} px (at most ${PLAYER_LIMITS.rumble} in a community map).`, null, { strength: s.rumble.strength, max: PLAYER_LIMITS.rumble }, `Keep it at ${PLAYER_LIMITS.rumble} px or less.`);
      if (Number(s.rumble.strength) > EFFECT_LIMITS.rumbleStrong) f('FX-003', 'rumble', `The rumble shakes ${s.rumble.strength} px; over ${EFFECT_LIMITS.rumbleStrong} px is hard on some players.`, null, { strength: s.rumble.strength }, `Keep it at ${EFFECT_LIMITS.rumbleStrong} px or less.`);
    }

    // PHY-*.
    if (geometryOk && Object.keys(RULES).some((r) => r.startsWith('PHY-') && want(r))) {
      let arr = arrivals.get(key) || [];
      if (!arr.length) arr = fallbackArrivals(s);
      const r = reachFindings(key, s, arr, { want, zoneStreet: true });
      reach[key] = r.reach;
      const shut = want('QST-005') ? shutIn(s, arr, r.reach) : null;
      if (shut) f('QST-005', 'ways', shut, null, {}, 'Fine when that is the idea. Make sure what opens it is on this side.');
      findings.push(...r.findings);
    }

    // PRF-001: a player's population (12 a class, 40 in all, 30 quoins).
    if (community && row.population) {
      const counts = Object.entries(row.population.counts || {}).map(([c, v]) => [c, Number(v) || 0]);
      const all = counts.reduce((n, [, v]) => n + v, 0);
      for (const [c, v] of counts) if (v > PLAYER_LIMITS.populationPerClass) f('PRF-001', `population/${c}`, `The street asks for ${v} ${c} (at most ${PLAYER_LIMITS.populationPerClass} of each).`, null, { n: v, max: PLAYER_LIMITS.populationPerClass }, 'Ask for fewer.');
      if (all > PLAYER_LIMITS.population) f('PRF-001', 'population', `The street asks for ${all} animals, trees and other things (at most ${PLAYER_LIMITS.population} in all).`, null, { n: all, max: PLAYER_LIMITS.population }, 'Ask for fewer.');
      if ((Number(row.population.quoins) || 0) > PLAYER_LIMITS.quoins) f('PRF-001', 'population/quoins', `The street asks for ${row.population.quoins} quoins (at most ${PLAYER_LIMITS.quoins}).`, null, { n: row.population.quoins, max: PLAYER_LIMITS.quoins }, 'Ask for fewer.');
    }
    // POP-001, POP-002.
    if (row.population && geometryOk) {
      const total = Object.values(row.population.counts || {}).reduce((n, v) => n + (Number(v) || 0), 0) + (row.population.quoins || 0);
      const lines = platformsScreen(s);
      if (total > 0 && !lines.some(isItemFloor)) {
        f('POP-002', 'population', 'The street has a population but no floor that holds items.', null, {}, 'Give a floor line item_perm -1 (Floor).');
      } else if (total > 0) {
        const pop = populationForStreet(s.tsid, { ...row.population, counts: row.population.counts || {} });
        const plan = planStreetPlacements(lines, placementRequests(pop), { worldW: W, seed: s.tsid, reserved: streetReservedSpots(s) });
        const short = placementRequests(pop).filter((q) => (plan.groups[q.key] || []).length < q.count).map((q) => ({ key: q.key, wanted: q.count, placed: (plan.groups[q.key] || []).length }));
        if (short.length) f('POP-001', 'population', `The planner could not place everything: ${short.map((x) => `${x.placed} of ${x.wanted} ${x.key}`).join(', ')}.`, null, { short }, 'Lengthen the floors, or ask for fewer.');
      }
    }

    // NAV-001, NAV-002, NAV-003, NAV-005; TXT-001 on arms.
    for (const post of s.signposts || []) {
      (post.connects || []).forEach((c, i) => {
        const at = `${post.id}/${i}`;
        const inZone = zoneTsids.get(c.tsid);
        const shipped = ctx.index ? resolveTsid(ctx.index, c.tsid) : null;
        if (community && !inZone) {
          f('NAV-007', at, `Signpost ${post.id} leads to ${labelOf(c.tsid) || c.label || c.tsid}, which is not one of this map's streets.`, null, { tsid: c.tsid }, 'Lead it to one of the map\'s own streets, or remove the arm.');
        }
        if (!inZone && ctx.index && !shipped) {
          f('NAV-001', at, `Signpost ${post.id} leads to ${c.tsid}, which is neither a shipped street nor one of this zone's.`, null, { tsid: c.tsid }, 'Pick the destination from the street list.');
          return;
        }
        if (c.hidden) return;
        if (!c.arrive) {
          f('NAV-002', at, `Signpost ${post.id}'s arm to ${c.label} has no arrival point.`, null, { tsid: c.tsid }, 'Set where the arm lands on the target street.');
        } else if (!inZone && ctx.streetFor) {
          const target = ctx.streetFor(shipped);
          if (target && !platformsScreen(target).some((p) => {
            if (!isStandable(p)) return false;
            const y = platformYAt(p, c.arrive.x, 4);
            return y != null && y - c.arrive.y >= -2 && y - c.arrive.y <= 12;
          })) {
            f('NAV-002', at, `The arm to ${c.label} lands at ${c.arrive.x}, ${c.arrive.y}, off that street's floor.`, null, { tsid: c.tsid, arrive: c.arrive }, 'Move the arrival onto a floor of the target street.');
          }
        }
        if (inZone && !(inZone.street.signposts || []).some((p) => (p.connects || []).some((x) => x.tsid === s.tsid && !x.hidden))) {
          f('NAV-003', at, `${s.label} leads to ${inZone.street.label}, but no signpost there leads back.`, null, { to: inZone.key }, 'Add an arm back on the other street.');
        }
        // P3: a road out to a shipped street needs a way back in: the shipped street's own arm
        // (a fork's) or an edits[] connect from it (spec 4, 11).
        if (!community && !inZone && shipped && !leadsBack(shipped, s.tsid)) {
          f('NAV-003', at, `${s.label} leads to ${labelOf(c.tsid) || c.tsid}, but nothing there leads back.`, null, { to: shipped }, `Open ${labelOf(c.tsid) || 'that street'}, pick a signpost and add a way into this draft.`);
        }
        const target = labelOf(c.tsid);
        if (target != null && c.label !== target) f('NAV-005', at, `The arm reads "${c.label}"; the street is called "${target}".`, null, { label: c.label, street: target }, '');
        const bad = badWords(c.label);
        if (bad.length) f('TXT-001', at, `The arm "${c.label}" uses ${bad.join(' and ')}.`, null, { words: bad }, 'Reword it.');
        if (community && hasBadWord(c.label)) f('TXT-003', at, `The arm "${c.label}" has a word the filter catches.`, null, {}, 'Reword it.');
      });
    }
    // NAV-007 on doors: a door out of a player's map.
    if (community) {
      for (const d of s.doors || []) {
        const to = d?.connect?.tsid;
        if (to && !zoneTsids.has(to)) f('NAV-007', d.id, `Door ${d.id} leads to ${labelOf(to) || d.connect.label || to}, which is not one of this map's streets.`, null, { tsid: to }, 'Lead it to one of the map\'s own streets, or remove the door.');
      }
    }

    // TXT-001, TXT-002 on the street's own words.
    for (const [what, text] of [['label', s.label], ['hubName', s.hubName]]) {
      const bad = badWords(text);
      if (bad.length) f('TXT-001', what, `The street's ${what === 'label' ? 'name' : 'hub name'} "${text}" uses ${bad.join(' and ')}.`, null, { words: bad }, 'Reword it.');
      if (community && hasBadWord(text)) f('TXT-003', what, `The street's ${what === 'label' ? 'name' : 'hub name'} "${text}" has a word the filter catches.`, null, {}, 'Pick a different name.');
    }
    for (const l of s.layers || []) for (const d of l.decos || []) {
      const bad = badWords(d.signText);
      if (bad.length) f('TXT-001', d.id, `Sign ${d.id} says "${d.signText}", which uses ${bad.join(' and ')}.`, null, { words: bad }, 'Reword it.');
      // A sign's words are shown grawlixed (the site filters them on publish), so only a warning.
      if (community && hasBadWord(d.seat?.label)) f('TXT-003', d.id, `Seat ${d.id} is called "${d.seat.label}"; the filter will hide a word of it.`, null, { sign: true }, 'Reword it.');
      if (community && hasBadWord(d.signText)) f('TXT-003', d.id, `Sign ${d.id} says "${d.signText}"; the filter will hide a word of it.`, null, { sign: true }, 'Reword it.');
    }
    if (community && ctx.ownLabels?.has?.(lc(s.label))) f('TXT-002', 'label', `Another of your maps already has a street called "${s.label}".`, null, { label: s.label, own: true }, 'Pick another name.');
    // A copy of one of the game's streets keeps its name: the map shows that street as it would be (js/street-changes.js).
    const copied = community && originalOf(s);
    if (shippedLabels && shippedLabels.has(lc(s.label)) && !(copied && lc(labelOf(copied)) === lc(s.label))) f('TXT-002', 'label', `A shipped street is already called "${s.label}".`, null, { label: s.label }, 'Pick another name, so /tp and the map stay clear.');

    // AST-001, AST-005, AST-006.
    for (const l of s.layers || []) for (const d of l.decos || []) {
      const art = ctx.twins?.[d.sprite] || d.sprite;
      const inLibrary = ctx.library ? ctx.library.has(d.sprite) || ctx.library.has(art) : true;
      if (ctx.library && !inLibrary && !zone.assets?.[d.sprite]) {
        f('AST-001', d.id, `Deco ${d.id} uses ${d.sprite}, which is neither in the library nor in this zone's art.`, null, { sprite: d.sprite }, 'Pick a library deco, or add the art through intake.');
      }
      const row = ctx.catalog?.get(art);
      if (row?.size2 && !(ctx.sharp?.has(art) || row.sharp)) {
        const k = row.hires ? 1.5 : 1;
        const over = Math.max((Number(d.w) || 0) / (row.size2[0] * k), (Number(d.h) || 0) / (row.size2[1] * k));
        if (over > 1.05) f('AST-005', d.id, `Deco ${d.id} (${d.sprite}) is drawn at ${round(d.w)} by ${round(d.h)}, larger than its art (${Math.round(row.size2[0] * k)} by ${Math.round(row.size2[1] * k)}); it will look soft.`, null, { scale: Math.round(over * 100) / 100 }, 'Draw it smaller, or use a larger deco.');
      }
      if (d.animated && ctx.animated && !ctx.animated.has(art)) f('AST-006', d.id, `Deco ${d.id} is marked animated, but ${d.sprite} has no frames.`, null, { sprite: d.sprite }, 'Clear its animated box.');
    }
    for (const c of s.creatures || []) {
      for (const sprite of new Set(creatureSprites(c))) if (ctx.library && !ctx.library.has(sprite) && !ctx.library.has(ctx.twins?.[sprite]) && !zone.assets?.[sprite]) f('AST-001', c.id, `Creature ${c.id} uses ${sprite}, which is neither in the library nor in this zone's art.`, null, { sprite }, 'Upload its picture first, then name it here.');
    }
    for (const e of [...(s.emitters || []), ...(s.gadgets || [])]) {
      if (typeof e?.sprite !== 'string' || !e.sprite || !ctx.library) continue;
      const art = ctx.twins?.[e.sprite] || e.sprite;
      if (!ctx.library.has(e.sprite) && !ctx.library.has(art) && !zone.assets?.[e.sprite]) {
        f('AST-001', e.id, `${e.id.startsWith('gadget_') ? 'Gadget' : 'Effect'} ${e.id} uses ${e.sprite}, which is neither in the library nor in this zone's art.`, null, { sprite: e.sprite }, 'Pick a library deco, add the art through intake, or leave the sprite out for the built-in shape.');
      }
    }
  }

  // Assets: AST-002, AST-003, AST-004 (decos' sprites, creatures' sheets and effects' particle sprites).
  const used = new Set();
  for (const row of streets) for (const l of row.street?.layers || []) for (const d of l.decos || []) used.add(d.sprite);
  for (const row of streets) for (const e of row.street?.emitters || []) if (typeof e?.sprite === 'string' && e.sprite) used.add(e.sprite);
  for (const row of streets) for (const c of [...(row.street?.creatures || []), ...(row.street?.gadgets || [])]) if (typeof c?.sprite === 'string' && c.sprite) used.add(c.sprite);
  for (const row of streets) for (const c of row.street?.creatures || []) for (const name of creatureSprites(c)) used.add(name);
  for (const name of realSprites(zone)) {
    used.add(name);
    if (ctx.library && !ctx.library.has(name) && !ctx.library.has(ctx.twins?.[name]) && !zone.assets?.[name]) add('AST-001', null, 'items', `An item, a badge or a station uses ${name}, which is neither in the library nor in this zone's art.`, null, { sprite: name }, 'Pick a library deco, or add the art.');
  }
  // Every word a visitor reads in the map's own things, and on its arms.
  const wordsIn = (v) => (Array.isArray(v) ? v.flatMap(wordsIn) : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => (typeof x === 'string' ? (['name', 'plural', 'about', 'says', 'title', 'from', 'answer', 'text'].includes(k) ? [x] : []) : wordsIn(x))) : []);
  const said = [...REAL_KEYS.flatMap((k) => wordsIn(zone?.[k])), ...streets.flatMap((row) => (row.street?.signposts || []).flatMap((p) => (p.connects || []).map((c) => c?.why)))].filter((t) => typeof t === 'string' && t);
  for (const t of new Set(said)) {
    const bad = badWords(t);
    if (bad.length) add('TXT-001', null, 'quests', `The map's own things or a road say "${t}", which uses ${bad.join(' and ')}.`, null, { words: bad }, 'Reword it.', t);
    else if (community && hasBadWord(t)) add('TXT-003', null, 'quests', `The map's own things or a road say "${t}", which has a word the filter catches.`, null, {}, 'Pick different words.', t);
  }
  for (const p of realProblems(zone)) add(p.code, p.street, p.id, p.words, null, {}, p.fix, p.words);
  // What a creature's routine asks for that the map never gives (js/map-routines.js).
  for (const p of routineProblems(streets.map((row) => ({ key: row.key, creatures: row.street?.creatures })), normaliseCreature, mapCan(zone))) add(p.code, p.street, p.id, p.words, null, {}, p.fix, p.words);
  for (const name of used) {
    const a = zone.assets?.[name];
    if (!a) {
      add('AST-002', null, `asset:${name}`, `${name} is used but has no provenance row.`, null, { sprite: name }, 'Fork or paste it again so the row is filled, or add it through intake.');
      continue;
    }
    if (a.origin === 'tinyspeck-cc0' && ctx.library && !ctx.library.has(name) && !ctx.library.has(ctx.twins?.[name])) {
      add('AST-003', null, `asset:${name}`, `${name} is marked as library art but is not in the library.`, null, { sprite: name });
    }
    if (a.origin === 'new' && ctx.assetFiles) {
      const file = ctx.assetFiles.get(name);
      // No file at hand is not a mismatch: say so (publish without --art gave every piece as "does not match").
      if (!file) add('AST-003', null, `asset:${name}`, `${name}'s file is not at hand, so its bytes cannot be checked against its provenance.`, null, { sprite: name, missing: true }, 'Give publish --art <folder> with the files intake kept (/builder-art/<sha256>).');
      else if (file.sha256 !== a.sha256) add('AST-003', null, `asset:${name}`, `${name}'s stored file does not match its provenance (sha256).`, null, { sprite: name });
    }
  }
  for (const [name, a] of Object.entries(zone.assets || {})) {
    // A player's own art (community maps, phase A+): CC0 1.0, its author, its kept file, the owner's.
    if (community && a?.origin === PLAYER_ART_ORIGIN) {
      const why = playerArtProblems(name, a, { owner: ctx.owner || 0 });
      if (why.length) add('AST-004', null, `asset:${name}`, `${why.join('; ')}.`, null, { why }, 'Upload the art again through the Upload art panel.');
      continue;
    }
    // The licence policy (js/builder/new-art.js, tools/builder/licence-policy.json): CC0 1.0 only,
    // provenance complete, inputs CC0 or Austin's own.
    const why = provenanceProblems(name, a, { library: ctx.library || null }).map((p) => p.message.replace(/\.$/, ''));
    if (why.length) add('AST-004', null, `asset:${name}`, `${name}: ${why.join('; ')}.`, null, { why }, 'Complete the provenance (section 10 of the spec).');
  }

  // AST-008: a player's map uses Tiny Speck's library and its own uploaded art only (no admin intake, no AI pipeline art).
  if (community) {
    const own = (name, a) => isPlayerArt(name, a) && !playerArtProblems(name, a, { owner: ctx.owner || 0 }).length;
    for (const [name, a] of Object.entries(zone.assets || {})) {
      if (a?.origin === PLAYER_ART_ORIGIN) continue; // AST-004 above checks the map's own art
      if (a?.origin !== 'tinyspeck-cc0') add('AST-008', null, `asset:${name}`, `${name} is new art from outside this map; a community map uses the library's art and its own uploads only.`, null, { sprite: name, origin: a?.origin ?? null }, 'Pick a deco from the library, or upload your own art in the Upload art panel.');
    }
    if (ctx.library) {
      for (const name of used) {
        const a = zone.assets?.[name];
        if (a && own(name, a)) continue;
        // Another player's upload, or a library row naming a sprite the library lacks.
        if ((a?.origin === PLAYER_ART_ORIGIN) || (!(a && a.origin !== 'tinyspeck-cc0') && !ctx.library.has(name) && !ctx.library.has(ctx.twins?.[name]))) {
          add('AST-008', null, `sprite:${name}`, `${name} is not in the library or this map's own art.`, null, { sprite: name }, 'Pick a deco from the library, or upload your own art in the Upload art panel.');
        }
      }
    }
    // PRF-001: the map's own art, pieces and kept MB (js/builder/limits.js artPieces, artMB).
    const q = artQuota(mapArtUsage(zone, ctx.artUsage || null));
    const words = artQuotaWords(q);
    if (q.pieces > q.maxPieces) add('PRF-001', null, 'art/pieces', `The map has ${words.pieces} of its own art (at most ${q.maxPieces}).`, null, { n: q.pieces, max: q.maxPieces }, 'Remove pieces it does not use.');
    if (q.mb > q.maxMB) add('PRF-001', null, 'art/bytes', `The map's own art is ${words.mb} (at most ${q.maxMB} MB).`, null, { mb: q.mb, max: q.maxMB }, 'Remove pieces, or upload smaller files.');
    // NAV-007: an edit joins a shipped street to the map; a player's map is never part of the world.
    (Array.isArray(zone.edits) ? zone.edits : []).forEach((e, i) => {
      add('NAV-007', null, `edit/${i}`, `Edit ${i} adds a way in from ${labelOf(e?.tsid) || e?.tsid}; a community map is not joined to the world.`, null, { tsid: e?.tsid ?? null }, 'Remove the way in.');
    });
  }

  // NAV-004 (publish only, never a community map), NAV-006, TXT-001 on the hub.
  if (ctx.publish && !community && streets.length) {
    const tsids = new Set(streets.map((s) => s.street?.tsid));
    const linked = (zone.edits || []).some((e) => tsids.has(e.connect?.tsid) || (e.newSignpost?.connects || []).some((c) => tsids.has(c.tsid)));
    if (!linked) add('NAV-004', null, 'zone', 'Nothing in the shipped world leads into this zone.', null, {}, 'Link a shipped street to one of the zone\'s streets (edits).');
  }
  // P3: the zone's edits (spec 4, 11), the ways in from shipped streets: each names a shipped
  // street (and an existing signpost on it), leads to one of this zone's streets, and lands on a
  // floor there. NAV-001, NAV-002, NAV-003, NAV-005 and TXT-001, as for the zone's own arms.
  (Array.isArray(zone.edits) ? zone.edits : []).forEach((e, i) => {
    const at = `edit/${i}`;
    const shipped = ctx.index ? resolveTsid(ctx.index, e?.tsid) : e?.tsid;
    const from = labelOf(e?.tsid) || e?.tsid;
    if (ctx.index && !shipped) {
      add('NAV-001', null, at, `Edit ${i} adds a way in from ${e?.tsid}, which is not a shipped street.`, null, { tsid: e?.tsid }, 'Pick the street from the list.');
      return;
    }
    const target = shipped && ctx.streetFor ? ctx.streetFor(shipped) : null;
    if (e?.op === 'add-connect' && target && !(target.signposts || []).some((p) => p.id === e.signpost)) {
      add('NAV-001', null, at, `Edit ${i} adds an arm to signpost ${e.signpost} on ${from}, which has no such signpost.`, null, { tsid: e.tsid, signpost: e.signpost }, 'Pick one of that street\'s signposts.');
    }
    const conns = e?.op === 'add-connect' ? [e.connect] : (e?.newSignpost?.connects || []);
    for (const c of conns) {
      if (!c) continue;
      const into = zoneTsids.get(c.tsid);
      if (!into) {
        add('NAV-001', null, at, `Edit ${i} on ${from} leads to ${c.tsid}, which is not one of this zone's streets.`, null, { tsid: c.tsid }, 'Lead it to one of the zone\'s streets.');
        continue;
      }
      if (c.hidden) continue;
      if (!c.arrive) {
        add('NAV-002', null, at, `The way in from ${from} to ${into.street.label} has no arrival point.`, null, { tsid: c.tsid }, 'Work out the arrival: a signpost on the zone street that leads back, standing on a floor.');
      } else if (into.street.bounds && !platformsScreen(into.street).some((q) => {
        if (!isStandable(q)) return false;
        const y = platformYAt(q, c.arrive.x, 4);
        return y != null && y - c.arrive.y >= -2 && y - c.arrive.y <= 12;
      })) {
        add('NAV-002', null, at, `The way in from ${from} lands at ${c.arrive.x}, ${c.arrive.y} on ${into.street.label}, off its floor.`, null, { tsid: c.tsid, arrive: c.arrive }, 'Move the arrival onto a floor.');
      }
      if (shipped && !(into.street.signposts || []).some((p) => (p.connects || []).some((x) => aliases(shipped).includes(x.tsid) && !x.hidden))) {
        add('NAV-003', null, at, `${from} leads to ${into.street.label}, but no signpost there leads back.`, null, { to: into.key, from: shipped }, `Add an arm to ${from} on ${into.street.label}.`);
      }
      if (c.label !== into.street.label) add('NAV-005', null, at, `The arm on ${from} reads "${c.label}"; the street is called "${into.street.label}".`, null, { label: c.label, street: into.street.label }, '');
      const bad = badWords(c.label);
      if (bad.length) add('TXT-001', null, at, `The arm "${c.label}" on ${from} uses ${bad.join(' and ')}.`, null, { words: bad }, 'Reword it.');
    }
  });
  if (zone.hub?.isNew && zone.hub.map) {
    const mapped = new Set((zone.hub.map.streets || []).map((x) => x.tsid));
    const have = new Set(streets.map((s) => s.street?.tsid));
    const rode = rideInsides(zone.hub.map);
    const missing = [...have].filter((t) => !mapped.has(t) && !rode.has(t));
    const extra = [...mapped].filter((t) => !have.has(t));
    if (missing.length || extra.length) add('NAV-006', null, 'hub', `The hub map ${missing.length ? `is missing ${missing.map(labelOf).join(', ')}` : ''}${missing.length && extra.length ? ' and ' : ''}${extra.length ? `lists streets not in the zone (${extra.join(', ')})` : ''}.`, null, { missing, extra }, 'Draw each of the zone\'s streets on the hub map, and only those.');
  }
  // NAV-008, TXT-001, TXT-003 on the rides the Map draws (js/map-rides.js).
  for (const why of rideProblems(zone.hub?.map?.rides, streets.map((s) => s.street?.tsid))) add('NAV-008', null, 'hub/rides', why, null, {}, 'Mend it in the region map (Rides).');
  for (const text of (Array.isArray(zone.hub?.map?.rides) ? zone.hub.map.rides : []).flatMap((r) => [r?.name, ...(Array.isArray(r?.stops) ? r.stops : []).map((s) => s?.name)])) {
    const bad = badWords(text);
    if (bad.length) add('TXT-001', null, 'hub/rides', `The ride's words "${text}" use ${bad.join(' and ')}.`, null, { words: bad }, 'Reword it.');
    if (community && hasBadWord(text)) add('TXT-003', null, 'hub/rides', `The ride's words "${text}" have a word the filter catches.`, null, {}, 'Reword it.');
  }
  if (zone.hub) {
    const bad = badWords(zone.hub.name);
    if (bad.length) add('TXT-001', null, 'hub', `The hub name "${zone.hub.name}" uses ${bad.join(' and ')}.`, null, { words: bad }, 'Reword it.');
    if (community && hasBadWord(zone.hub.name)) add('TXT-003', null, 'hub', `The hub name "${zone.hub.name}" has a word the filter catches.`, null, {}, 'Pick a different name.');
  }

  // ART-001: a walkable line whose art has open space under it, down to the surface below
  // (js/builder/ground.js floatingLines), in a zone that has not chosen floating ledges.
  if (want('ART-001') && zone.ledges !== 'floating') {
    for (const row of streets) {
      const st = row?.street;
      if (!st?.bounds || !Array.isArray(st.platforms) || !Array.isArray(st.layers)) continue;
      for (const f of floatingLines(st)) {
        const where = { ...worldToScreen(st, f.x, f.y), space: 'screen' };
        const data = { gap: f.gap, open: f.open, share: f.share, floor: f.floor, surface: f.surface, reach: FLOAT_REACH, allowed: FLOAT_OPEN };
        if (f.floor && f.surface === st.bounds.b) {
          add('ART-001', row.key, f.id, `The floor's art on ${f.id} stops ${f.open} px above the street's bottom edge: what is behind shows under it, so the street looks like it floats.`, where, data, `Run: node tools/builder/cli.mjs ground --street ${row.key} (it runs the floor's art past the bottom edge; --floor <sprite> lays a ground piece instead).`, `${f.gap}|${f.open}`);
        } else {
          add('ART-001', row.key, f.id, `Ledge ${f.id} floats: ${f.open} px of open space under its art, ${f.gap} px above the surface below, with nothing standing under it.`, where, data, `Stand it on something: node tools/builder/cli.mjs ground --street ${row.key} --support <sprite>. If this place floats on purpose, set the zone's ledges to floating (cli.mjs ground --ledges floating).`, `${f.gap}|${f.open}`);
        }
      }
    }
  }

  // STY-001..005 (spec 7.3, 9.2): P5's style rules, one draft street at a time.
  if (Object.keys(RULES).some((r) => r.startsWith('STY-') && want(r))) {
    for (const row of streets) {
      if (!row?.street || typeof row.street !== 'object') continue;
      for (const x of styleFindings(row, { profiles: ctx.profiles || null, catalog: ctx.catalog || null })) if (want(x.rule)) findings.push(x);
    }
  }

  if (community) for (const x of findings) x.severity = communitySeverity(x);
  return report(findings, zone.waivers || [], { reach, ms: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0 });
}

/**
 * PURE: a finding's severity in the community profile: PHY-005 warns (the banner is always a way
 * out), a sign's TXT-003 warns, and a PRF-001 past a player limit is an error.
 */
export function communitySeverity(x) {
  if (x.rule === 'PHY-005') return 'warn';
  if (x.rule === 'TXT-003' && x.data?.sign) return 'warn';
  if (x.rule === 'PRF-001' && !x.data?.warn) return 'error';
  return x.severity;
}

/** PURE: waivers, counts and order. */
export function report(findings, waivers = [], extra = {}) {
  for (const x of findings) {
    if (x.severity === 'fatal' || UNWAIVABLE.has(x.rule)) continue;
    const w = waivers.find((v) => v.rule === x.rule && v.at === x.at && v.fingerprint === x.fingerprint);
    if (w) x.waived = { by: w.by, reason: w.reason };
  }
  findings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.rule.localeCompare(b.rule) || String(a.at).localeCompare(String(b.at)));
  const counts = { fatal: 0, error: 0, warn: 0, info: 0 };
  for (const x of findings) if (!x.waived) counts[x.severity] += 1;
  return { ok: counts.fatal === 0 && counts.error === 0, counts, findings, limits: REACH_LIMITS, ...extra };
}

/**
 * PURE: the reach rules on a shipped street (calibration, spec 7.4), with the street's own
 * physics. `arrivals` are the shipped connects' arrive points on it. Returns { findings, reach }.
 */
export function validateShippedStreet(street, arrivals, { rules = null, buff = null } = {}) {
  const want = (rule) => !rules || rules.some((r) => rule === r || rule.startsWith(r));
  return reachFindings(street.tsid, street, arrivals, { want, buff });
}
