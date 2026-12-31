/**
 * Map routes (register row G177): the destination the map draws a path to,
 * the "To: / Next:" GPS line, and who sets and clears a route.
 * Pure rules: no DOM, no Pixi, no storage.
 *
 * What the source does (tinyspeck/glitch-GameServerJS and glitch-client, CC0):
 * - players/player.js buildPath() 2439-2562: a route runs from the street you
 *   are on (an instance counts as its template) to one destination, or to the
 *   closest of several (apiFindShortestGlobalPath). From a home it fails with
 *   "Return to the world to continue on your path" (2481); to the street you are on,
 *   "You're already there! (or really, really close)". setPath() 2564 keeps it
 *   on the player (map_path) and getPathRsp() 2581 sends the street list.
 * - main.js 137-138 get_path_to_location / clear_location_path, doMapGetPath()
 *   6455 and doMapClearPath() 6471: the player sets or clears a route from the Map.
 * - Who sets a route for you:
 *   quests/hell_quest.js onAccepted() 95-121 (Beelzebooze: Panka Surazu,
 *   LA5RPAFK9OE28GN, "your map has been updated with the route to the Hell Bar");
 *   players/inc_announcements.js 446-453 and 488-495 (Warm and Smuggly: the
 *   Contraband's destination, then the map opens on it); items/contraband.js
 *   check_address 62-78 (the same, or "Hmm. You seem to be off the path right
 *   now..."); items/npc_bureaucrat.js 763-794 (The Back Alley: Fuelmaking's
 *   closest Subway Station, or Legalize It's closest Bureaucratic Hall, built
 *   from the street you came from); players/inc_world_events.js 133-142 (a
 *   lonely Street Spirit, if you say Yes).
 * - Who clears it: items/contraband.js drop 102, items/npc_deimaginator.js
 *   finishCatch 258 and items/npc_smuggler.js 525, 884-885, 1195, 1306, 1417
 *   (the run ends); players/player.js croak() 1293 keeps the route as
 *   previous_map_path and resurrect() 1386-1398 puts that one back, so "If a
 *   player sets a path in hell or has one set by the hell quest, it shouldn't
 *   persist after they leave"; resets (player.js 1764, inc_newxp.js 29).
 * - locations/location.js 310-313: entering the destination counts
 *   map_dest_reached (A Little Tutorial Reinforcement's "Reach a map destination").
 * - Client (glitch-client com/tinyspeck/engine): TSFrontController.startLocationPath
 *   1759-1847 finds where you are on the path and the signpost (or door) that
 *   leads to the next street; off the path it walks the list from the end for
 *   any street a signpost here links to. view/ui/map/GpsUI.as draws the GPS:
 *   "To: <destination>", "Next: <street>", "You Have Arrived!" at the
 *   destination, "Return to world for directions" off the path, a close button
 *   (endLocationPath), an arrow that points at the next signpost; moveMoveEnded
 *   307-363 asks for a new route when you leave the path, moveMoveStarted
 *   366-369 clears the route when you leave the street you arrived on.
 *   view/gameoverlay/maps/MapHub.as 70-72 draws the path in hub_map_path_color,
 *   default 0xf0f258.
 *
 * Remake: routes run over public/assets/content/signpost-graph.json
 * (tools/build-signpost-graph.mjs): visible signposts under `streets`, and
 * since G192 the doors under `doors` (fixed-destination, visible doors; key
 * locked ones listed in `doorKeys`). js/street-graph.js joins them, closed roads out, so a route can
 * end inside a door-only room (the Hell Bar behind Panka Surazu, Vicar's
 * Peak). On a street the client looks for a signpost to the next street first
 * and a door second (TSFrontController.startLocationPath 1791-1799,
 * loc_path_door; Location.getDoorThatLinksToLocTsid), and so do
 * signpostToward() / doorToward() here. A locked door is taken only when no
 * other way exists, the subway included (a route to Hazy Gate 3 once went
 * through Level 2 West's Yellow-Teal Square Key door: Austin, 2026-11-03), and a
 * door whose key nothing gives (the signpost-graph's `sealed` list, empty since
 * Dust Traps drop Door Keys 7-10 and 12) is no way at all. Unlike player.js, resurrecting forgets the stored route
 * once it is restored (the source kept previous_map_path for ever and could
 * restore a stale one after a later croak).
 */

import { closedOnTheWay, doorRooms, findRoute, graphKey, hasRoad, isClosed, lockedOnTheWay, noWayThere, roadsInto, roadsOut, routeGraph, sameStreet, tsidAliases } from './street-graph.js?v=f8e1e050';
import { DOOR_KEYS, DOOR_TEXT } from './doors.js?v=c68aff30';
import { normalizeGoal } from './map-errand.js?v=cc62870c';
import { GAME_LINK_WRAP, gameLinkSegments } from './chat-game-links.js?v=da4855c4';

/**
 * R11 (G969): the graph and its walks live in js/street-graph.js, closed roads included; these
 * names stay here for the modules and tests that import them from the Map's rules.
 */
export { doorRooms, findRoute, graphKey, routeGraph, sameStreet, tsidAliases };

/** Player-facing copy, verbatim from the source. */
export const ROUTE_TEXT = Object.freeze({
  /** GpsUI.as setDestinationText 201. */
  to: 'To: ',
  /** GpsUI.as getNextText 265. */
  next: 'Next: ',
  /** GpsUI.as updateArrow 179. */
  arrived: 'You Have Arrived!',
  /** GpsUI.as getNextText 274-277. */
  offPath: 'Return to world for directions',
  /** player.js buildPath 2502 / 2514 / 2536. */
  alreadyThere: "You're already there! (or really, really close)",
  /** player.js buildPath 2481. */
  fromHome: 'Return to the world to continue on your path',
  /** player.js buildPath 2546. */
  notFound: 'Path not found',
  /**
   * InteractionMenuController.as 440 (the hub map, when apiFindGlobalPathX found no way): #1018, a
   * street no road reaches (Axis Denyde, Teleportation IV only) from a street on the map.
   */
  cantGetThere: "Hmm. For some reason, I can't tell you how to get there from here.",
  /** The remake's own (Austin 2026-11-15): the destination is still under construction, or only closed roads lead there. */
  noRoad: 'No road there yet',
  /** The remake's own (check 2026-11-25, regionWayIn): the Map card's way into a region whose map shows unbuilt roads. */
  wayIn: 'The way in: ',
  noRoadInto: 'No open road leads into ',
  /** The remake's own (Austin 2026-11-25): the way in needs Your Papers or a key you do not have yet. */
  wayInGated: 'Show the way says what you need for it.',
  /** GpsUI.as moveMoveEnded 347-352 growl. */
  rerouteFailed: 'Creating path failed: Path not found',
  /** items/contraband.js check_address 71. */
  contrabandOffPath: 'Hmm. You seem to be off the path right now. Your contraband is temporarily confused about where it needs to go.',
  /**
   * The remake's own (R24): only the subway gets there, and the gate would turn you back
   * (js/subway.js gateRefusal). The feature adds where Your Papers come from (subway.js papersHint).
   */
  subwayPapers: 'The only way there is the subway, and the gate needs your papers.',
  subwayDubious: 'The only way there is the subway, and the gate turns away journeys of dubious purpose.',
  /**
   * Austin 2026-11-25: only a locked door you hold no key for gets there. Glitch's own refusal at
   * the door (locations/inc_locked_doors.js 49, js/doors.js DOOR_TEXT.needKey), led by where the
   * door is and followed by the key that opens it (items/door_key_N.js name_single).
   */
  lockedDoor: (doors, keys, many = false) => `The only way there is through ${doors}. ${many ? 'You need the correct keys to unlock them' : DOOR_TEXT.needKey.replace(/\.$/, '')}: ${keys}.`,
  /** The remake's own (Austin 2026-11-25): the subway or a locked door, and you may take neither. */
  subwayOrDoor: (gate, doors, keys) => `The only ways there are the subway, whose gate ${gate}, and ${doors}, which needs ${keys}.`,
  /** The remake's own (Austin 2026-11-25): the only way rides the subway and goes through a locked door. */
  subwayAndDoor: (gate, doors, keys) => `The only way there rides the subway, whose gate ${gate}, and goes through ${doors}, which needs ${keys}.`,
  /**
   * #1190 (ours, Austin 2026-12-11): Routes is Streets only, and no way on foot gets there (an island,
   * a street only the subway or a Moshi Moshi door reaches), so the route card says the route is the shortest.
   */
  /** I737: the Map's Streets only button, after the choice's own hint. */
  streetsOnlyTip: 'The same choice as Routes in Settings.',
  notOnFoot: "There's no way there on streets alone, so this is the shortest route.",
  /** items/npc_bureaucrat.js 897 (Legalize It proposition, last beat). */
  bureaucratHall: "You can go back to wherever you were now: I'll set the closest Bureaucratic Hall as the destination on your map.",
  /** Multi-stop routing & saved/shareable routes (#1459 / #1392). */
  queueFull: 'Your route already has 8 stops. Remove a stop or clear the route to add another.',
  alreadyQueued: 'That street is already the last stop on your route.',
  savedFull: 'You already have 20 saved routes. Delete one to save another.',
  savedEmpty: 'No saved routes yet. Add stops and save your favorite runs.',
  saveNeedRoute: 'Set a destination or add stops before saving a route.',
  shared: 'Route link copied. Paste it in chat.',
  shareTip: 'Copy a link to this route for chat',
  kept: (name) => `Saved for later: ${name}. Find it in Routes on the Map.`,
  importTooLong: 'That route code is too long to import.',
  importInvalid: 'That does not look like a valid route code or link.',
  importNoValidStops: 'No valid streets were found in that route code.',
  stopBadge: (i, n) => `Stop ${i + 1} of ${n}`,
  stopArrivedNext: (here, next, i, n) => `Arrived at ${here}. Next stop (${i + 1} of ${n}): ${next}.`,
  routeComplete: (here) => `Arrived at final stop: ${here}. Route complete.`,
});

/** Maximum ordered street stops in a single route queue (#1459). */
export const ROUTE_MAX_STOPS = 8;
/** Maximum saved routes a character keeps (in the character save since 2026-12-19). */
export const SAVED_ROUTES_MAX = 20;
/**
 * localStorage key for saved routes from v0.115.0, when they were kept per browser. Read only when a
 * character save has no saved-route list yet, so it takes this browser's list (mapRoutesFeature.restore).
 */
export const SAVED_ROUTES_KEY = 'groddle_saved_routes_v1';
/** Compact share code prefix and version. */
export const ROUTE_SHARE_PREFIX = 'groddle-route:';
export const ROUTE_SHARE_VERSION = 'v1';
/** Maximum allowed share string length on import. */
export const ROUTE_SHARE_MAX_LEN = 512;
/** Maximum saved/shared route title length. */
export const ROUTE_NAME_MAX_LEN = 48;

/** The most boards a post draws (street-render.js SIGN_MAX_ARMS; this module stays free of Pixi). */
export const SIGN_ARMS = 9;

/** MapHub.as 72: CSSManager hub_map_path_color, default 0xf0f258. */
export const ROUTE_COLOR = 0xf0f258;
export const ROUTE_COLOR_CSS = '#f0f258';

/** The destinations the source routes to (GSJS line refs above). */
export const ROUTE_TARGETS = Object.freeze({
  /** quests/hell_quest.js 114-115: buildPath('LA5RPAFK9OE28GN', pc.location.tsid). */
  hellBar: 'LA5RPAFK9OE28GN',
  /** items/npc_bureaucrat.js 782 (prod): Gregarious Grange, Baeli Bray, Chego Chase. */
  bureaucraticHalls: Object.freeze(['LLI32G3NUTD100I', 'LA91JUQT2G82GUL', 'LA5I10NJDL52TKD']),
});

/**
 * Every GSJS caller that sets a route, and whether the remake plays it.
 * `wired` names the remake module that calls setRoute.
 */
export const ROUTE_SOURCES = Object.freeze([
  Object.freeze({ id: 'hell_quest', title: 'Beelzebooze', gsjs: 'quests/hell_quest.js:95-121', target: 'Panka Surazu (LA5RPAFK9OE28GN)', playable: true, wired: 'js/features/hell-tickets-feature.js' }),
  Object.freeze({ id: 'smuggling_basic', title: 'Warm and Smuggly', gsjs: 'players/inc_announcements.js:446-453, 488-495; items/contraband.js:62-78', target: "the Contraband's destination", playable: true, wired: 'js/features/smuggling-feature.js' }),
  Object.freeze({ id: 'fuelmaking_refuel_robot', title: "We're Off to See the Lizard", gsjs: 'items/npc_bureaucrat.js:768-780, 785-792', target: 'the closest Subway Station street', playable: true, wired: 'js/quest-rooms/back-alley.js' }),
  Object.freeze({ id: 'card_carrying_qualification', title: 'Legalize It', gsjs: 'items/npc_bureaucrat.js:781-792', target: 'the closest Bureaucratic Hall', playable: false, why: 'the remake runs Legalize It as one scripted instance (game.js legalizeRun) with its own route stages, so there is no street to route from' }),
  Object.freeze({ id: 'loneliness', title: 'A lonely Street Spirit', gsjs: 'players/inc_world_events.js:120-142', target: "the Street Spirit's street", playable: true, wired: 'js/features/spirit-loneliness-feature.js' }),
  Object.freeze({ id: 'vendor_quest', title: 'Meet the Merchants', gsjs: 'quests/vendor_ping_pong_part1.js offer ("Click on your map over there in the top right corner to locate him")', target: 'the nearest street where the quest\'s vendor stands', playable: true, remake: true, wired: 'js/features/vendor-npcs-feature.js' }),
  Object.freeze({ id: 'player', title: 'Your own destination (Map)', gsjs: 'main.js:137-138, 6455-6475', target: 'any street', playable: true, wired: 'js/features/map-routes-feature.js (Map: Set a destination)' }),
  Object.freeze({ id: 'tutorial_reinforcement', title: 'A Little Tutorial Reinforcement', gsjs: 'quests/tutorial_reinforcement.js:36-41 (map_dest_reached)', target: 'any destination you set', playable: false, why: 'the catalog marks the quest removed_feature (never offered); the remake still counts map_dest_reached' }),
]);

/**
 * One-way roads (player report 82): public/assets/content/one-way-roads.json
 * (tools/routes/build-one-way.mjs) lists, per street, the signposts a player cannot reach from
 * where another signpost drops them, from the street's floors, ladders and jump height. The Other
 * Drop (GLI1D5DO1671QPA) only goes down: from Level 4 East or Arjun Plunge you land on its floor,
 * 1,100 px under the next ledge, and Eastern Approach's signpost is at the top. findRoute follows
 * a street's `cut[from]` for the street it entered from, and `startCut` (startCut below) on the
 * street the route starts on. A street the file does not list, an arrival it does not know (a
 * door, a ride, a teleport) and a start with no position are two-way.
 * @param {{ streets?: Record<string, { cut?: Record<string, string[]>, reach?: Record<string, string[]> }> }} json
 * @returns {Record<string, { cut: Record<string, string[]>, reach: Record<string, string[]> }>}
 */
export function oneWayRoads(json = {}) {
  const out = {};
  for (const [k, v] of Object.entries(json?.streets || {})) {
    if (!v || typeof v !== 'object') continue;
    out[k] = { cut: { ...(v.cut || {}) }, reach: { ...(v.reach || {}) } };
  }
  return out;
}

/** A floor the avatar stands on (street-model.js isStandable: platform_pc_perm not 1 or 0). */
const standable = (p) => p && p.pc_perm !== 1 && p.pc_perm !== 0;
const floorY = (p, x) => {
  const [x1, y1, x2, y2] = p.x1 <= p.x2 ? [p.x1, p.y1, p.x2, p.y2] : [p.x2, p.y2, p.x1, p.y1];
  const at = Math.max(x1, Math.min(x2, x));
  return x2 === x1 ? (y1 + y2) / 2 : y1 + ((y2 - y1) * (at - x1)) / (x2 - x1);
};

/**
 * The floor under a point in street (world) coordinates, as tools/routes/build-one-way.mjs finds
 * the floor an arrival lands on: the highest floor at or below the feet there, else the lowest one
 * at that x, else the nearest floor end. Returns the platform's id, or ''.
 * @param {{ id: string, x1: number, y1: number, x2: number, y2: number, pc_perm?: number|null }[]} platforms
 */
export function floorBeneath(platforms, x, y) {
  let best = null;
  let bestY = 0;
  let lowest = null;
  let lowY = 0;
  let near = null;
  let nearD = Infinity;
  for (const p of platforms || []) {
    if (!standable(p)) continue;
    const lo = Math.min(p.x1, p.x2);
    const hi = Math.max(p.x1, p.x2);
    if (x >= lo - 4 && x <= hi + 4) {
      const fy = floorY(p, x);
      if (fy >= y - 10 && (!best || fy < bestY)) [best, bestY] = [p, fy];
      if (!lowest || fy > lowY) [lowest, lowY] = [p, fy];
    } else {
      for (const [px, py] of [[p.x1, p.y1], [p.x2, p.y2]]) {
        const d = Math.hypot(px - x, py - y);
        if (d < nearD) [near, nearD] = [p, d];
      }
    }
  }
  return String((best || lowest || near)?.id || '');
}

/**
 * The roads out of reach from where you stand on a one-way street (oneWayRoads `reach`: the
 * floors each listed signpost is reached from). `x`, `y` are street coordinates (street-model.js
 * screenToWorld). Returns street keys, [] when everything is in reach or nothing is known.
 * @param {{ reach?: Record<string, string[]> }|null|undefined} entry  oneWayRoads()[street]
 * @param {object[]} platforms  the street JSON's platforms
 */
export function startCut(entry, platforms, x, y) {
  if (!entry?.reach || !Number.isFinite(x) || !Number.isFinite(y)) return [];
  const floor = floorBeneath(platforms, x, y);
  if (!floor) return [];
  return Object.entries(entry.reach).filter(([, ids]) => !(ids || []).includes(floor)).map(([to]) => to).sort();
}

/**
 * The subway as route links (Austin, 2026-11-03): between every two of its surface streets, a
 * ride (js/subway.js: in at the street's subway entrance, a Red Line or Blue Line ticket, off at
 * the other stop, up its stairs). findRoute prices a ride at SUBWAY_BOARD_STREETS plus one street a
 * stop (street-graph.js, #785) and takes it when that beats the walk.
 * `streets` are in Red Line order round the loop (js/open-roads.js SUBWAY_STREETS follows the
 * stations' next_stop: Somewhat Sump's next stop is Groddle Forest Junction again), so the
 * returned links carry `stops(a, b)` (not enumerable): the stops on the line that gets there in
 * fewer, forwards (Red) or backwards (Blue), the count rideLine gives and the line it names.
 * @param {string[]} streets  the stations' surface street keys (js/street-jobs.js SUBWAY_STREETS)
 * @returns {Record<string, string[]> & { stops: (a: string, b: string) => number }}
 */
export function subwayRides(streets = []) {
  const list = [...new Set(streets.filter(Boolean))];
  const out = {};
  for (const a of list) out[a] = list.filter((b) => b !== a);
  const at = new Map(list.map((t, i) => [t, i]));
  const stops = (a, b) => {
    const d = (at.get(b) - at.get(a) + list.length) % list.length;
    return Number.isFinite(d) ? Math.min(d, list.length - d) : Infinity;
  };
  Object.defineProperty(out, 'stops', { value: stops });
  return out;
}

/** Whether the hop from `a` to `b` is a subway ride and no road (subwayRides). */
export function isRide(graph, rides, a, b) {
  if (!rides || !a || !b) return false;
  const ka = graphKey(graph, a) || a;
  const kb = graphKey(graph, b) || b;
  return Boolean(rides[ka]?.includes(kb)) && !hasRoad(graph, ka, kb);
}

/**
 * #480: the route sources that never ride the subway. Warm and Smuggly's run (source 'smuggling')
 * carries the package, and the gate refuses anyone carrying it (subway_gate.js 72-76, js/subway.js
 * gateRefusal 'dubious'), so its route keeps to the roads.
 */
export const NO_RIDE_SOURCES = Object.freeze(['smuggling']);

/**
 * The rides (subwayRides) a route from this source may take: none for NO_RIDE_SOURCES, and none
 * when the gate would refuse this player (R24: `refusal` is js/subway.js gateFor, the gate's own
 * answer: no Your Papers badge, or the dont_get_caught buff).
 */
export function routeRides(rides, source, refusal = null) {
  if (refusal) return null;
  return NO_RIDE_SOURCES.includes(String(source || '')) ? null : rides;
}

/**
 * #1190 (Osprey's idea I442; ours, Austin 2026-12-11): Routes in Settings, Shortest (the subway when
 * a ride beats the walk, #785, and the doors into Moshi Moshi) or Streets only, for a stroll: no
 * subway and no Moshi Moshi doors. Glitch offered no choice (NetOutgoingGetPathToLocationVO.as sends
 * only loc_tsid) and its routes never rode the subway (player.js buildPath 2539-2540).
 * Moshi Moshi Oshilatis (hub 142) is inside the Giant: six doors lead in from streets in six
 * regions, and its signposts lead back out, so a route through it is a shortcut no street makes.
 */
export const STREETS_ONLY_SKIP_HUBS = Object.freeze(['142']);

/**
 * #1190: the roads a Streets only route never takes ("from>to" graph keys): every road into the
 * regions STREETS_ONLY_SKIP_HUBS names from outside them (the Moshi Moshi doors). Their way out
 * stays, so a route that starts inside walks out.
 * @param {object} graph
 * @param {(tsid: string) => string} hubOf  a street's region id
 */
export function streetsOnlyAvoid(graph, hubOf, hubs = STREETS_ONLY_SKIP_HUBS) {
  const skip = new Set((hubs || []).map(String));
  return roadsInto(graph, (key) => skip.has(String(hubOf(key) || '')));
}

/**
 * #1190: the route findRoute finds, kept to the streets when `onFoot` is given ({ avoid }: no rides,
 * none of those roads); when no way on foot gets there, the shortest route with `ways` as given.
 */
export function routeOnFoot(graph, from, to, ways = {}, onFoot = null) {
  if (onFoot) {
    const path = findRoute(graph, from, to, { ...ways, rides: null, avoid: onFoot.avoid || null });
    if (path) return path;
  }
  return findRoute(graph, from, to, ways);
}

/**
 * #1190: whether a path leaves the streets: a subway ride (isRide over `rides`) or a road `avoid`
 * lists. A Streets only route that does was the shortest one (ROUTE_TEXT.notOnFoot).
 */
export function offTheStreets(path, { graph = {}, rides = null, avoid = null } = {}) {
  const list = Array.isArray(path) ? path : [];
  for (let i = 1; i < list.length; i++) {
    const a = list[i - 1];
    const b = list[i];
    if (isRide(graph, rides, a, b)) return true;
    if (avoid?.has(`${graphKey(graph, a) || a}>${graphKey(graph, b) || b}`)) return true;
  }
  return false;
}

export function createRouteState() {
  return { route: null, previous: null, reached: 0, lastCleared: '' };
}

export function cleanRouteName(name) {
  return String(name ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[—–]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, ROUTE_NAME_MAX_LEN);
}

function normalizeStopNotes(raw, len) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    const idx = Number(k);
    const note = String(v ?? '').trim();
    if (Number.isInteger(idx) && idx >= 0 && idx < len && note) {
      out[idx] = note;
      count += 1;
    }
  }
  return count ? out : null;
}

function normalizeRoute(route) {
  if (!route || typeof route !== 'object') return null;
  const rawStops = Array.isArray(route.stops)
    ? route.stops.map((s) => String(s || '').trim()).filter(Boolean).slice(0, ROUTE_MAX_STOPS)
    : [];
  const multi = rawStops.length > 1;
  const stopIndex = multi
    ? Math.max(0, Math.min(rawStops.length - 1, Math.floor(Number(route.stopIndex) || 0)))
    : 0;
  const destination = multi ? rawStops[stopIndex] : String(route.destination || rawStops[0] || '');
  if (!destination) return null;
  const path = Array.isArray(route.path) ? route.path.map(String).filter(Boolean) : null;
  const prefer = route.prefer === 'shortest' || route.prefer === 'streets' ? route.prefer : '';
  const findNote = String(route.findNote || '').trim();
  const routeName = cleanRouteName(route.routeName);
  const stopNotes = multi ? normalizeStopNotes(route.stopNotes, rawStops.length) : null;
  // I355: the vendor or Shrine the route was set for (map-errand.js), kept while its street is a stop.
  const goal = normalizeGoal(route.goal, multi ? rawStops : [destination]);
  return {
    destination,
    path: path && path.length ? path : null,
    source: String(route.source || 'player'),
    quest: route.quest ? String(route.quest) : '',
    setAt: Number(route.setAt) || 0,
    arrivedAt: Number(route.arrivedAt) || 0,
    ...(prefer ? { prefer } : {}),
    ...(findNote ? { findNote } : {}),
    ...(routeName ? { routeName } : {}),
    ...(multi ? { stops: rawStops, stopIndex } : {}),
    ...(stopNotes ? { stopNotes } : {}),
    ...(goal ? { goal } : {}),
  };
}

/** Ordered street TSIDs in a route (0, 1, or 2..ROUTE_MAX_STOPS). */
export function routeStops(route) {
  const r = normalizeRoute(route);
  if (!r) return [];
  return r.stops?.length ? [...r.stops] : [r.destination];
}

/** Active 0-based stop index in `routeStops(route)`. */
export function routeStopIndex(route) {
  const r = normalizeRoute(route);
  if (!r) return 0;
  return r.stops?.length ? r.stopIndex : 0;
}

/** The feature's saved slice. */
export function normalizeRouteState(seed = {}) {
  const s = seed && typeof seed === 'object' ? seed : {};
  return {
    route: normalizeRoute(s.route),
    previous: normalizeRoute(s.previous),
    reached: Math.max(0, Math.floor(Number(s.reached) || 0)),
    lastCleared: String(s.lastCleared || ''),
  };
}

/** The gate's refusal in a few words, for the sentences that name a door too (ROUTE_TEXT.subwayOrDoor). */
const GATE_WORDS = Object.freeze({ papers: 'needs your papers', dubious: 'turns away journeys of dubious purpose' });

const andList = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

/**
 * Austin 2026-11-25: what stands in the way when no route you may take gets there: the subway gate
 * (`refused`, R24: { rides, text, gate, hint }, the rides it turns you back from) or locked doors
 * whose key you do not hold (street-graph.js lockedOnTheWay), or both. Names what each needs, in
 * Glitch's words where it had them. { subway, doors: [{ from, to, key }], text } or null when
 * neither would get you there (the roads are still being built, or nothing leads there).
 * @param {object} graph  a street graph (its keys are the traveller's)
 * @param {string} from
 * @param {string[]} list  the destinations
 * @param {object} ways  findRoute's options (rides, oneWay, startCut, locked)
 * @param {{ rides?: object, text?: string, gate?: string, hint?: string }|null} refused
 * @param {(tsid: string) => string} label  a street's name
 */
export function routeNeeds(graph, from, list, ways = {}, refused = null, label = (t) => t) {
  if (!from || !list?.length) return null;
  const byRide = refused?.rides ? findRoute(graph, from, list, { ...ways, rides: refused.rides }) : null;
  const byKey = lockedOnTheWay(graph, from, list, ways);
  const both = !byRide && !byKey && refused?.rides ? lockedOnTheWay(graph, from, list, { ...ways, rides: refused.rides }) : null;
  if (!byRide && !byKey && !both) return null;
  const subwayText = String(refused?.text || ROUTE_TEXT.subwayPapers);
  if (byRide && !byKey) return { subway: true, doors: [], text: subwayText };
  const doors = (byKey || both).doors;
  const where = [...new Set(doors.map((d) => label(d.from)))];
  const doorWords = `${where.length > 1 || doors.length > 1 ? 'locked doors' : 'a locked door'} on ${andList(where)}`;
  const keyIds = [...new Set(doors.map((d) => d.key))];
  const keyWords = andList(keyIds.map((id) => `a ${DOOR_KEYS[id]?.label || 'door key'}`));
  if (!byRide && !both) return { subway: false, doors, text: ROUTE_TEXT.lockedDoor(doorWords, keyWords, doors.length > 1) };
  const gate = GATE_WORDS[refused?.gate] || GATE_WORDS.papers;
  const hint = refused?.hint ? ` ${refused.hint}` : '';
  const text = byRide ? ROUTE_TEXT.subwayOrDoor(gate, doorWords, keyWords) : ROUTE_TEXT.subwayAndDoor(gate, doorWords, keyWords);
  return { subway: true, doors, text: `${text}${hint}` };
}

/**
 * buildPath + setPath. `from` is where the route starts (default: the street
 * you are on; the Back Alley passes the street you came from). `to` may list
 * several destinations: the closest one wins. With no route you may take, the subway gate you
 * would be refused at (`refused`, R24) or the locked doors you hold no key for (the graph's keys)
 * are named instead (routeNeeds: `gated`, `subway`, `doors`); `label` names the streets.
 * @returns {{ ok: boolean, state: object, route?: object, error?: string, gated?: boolean, subway?: boolean, doors?: object[] }}
 */
export function planRoute(state, graph, { from, to, source = 'player', quest = '', inHome = false, locked = undefined, rides = null, refused = null, oneWay = null, startCut = null, onFoot = null, prefer = '', label = (t) => t, now = Date.now(), ...rest } = {}) {
  const s = normalizeRouteState(state);
  if (inHome) return { ok: false, state: s, error: ROUTE_TEXT.fromHome };
  const list = (Array.isArray(to) ? to : [to]).filter(Boolean);
  if (!list.length) return { ok: false, state: s, error: ROUTE_TEXT.notFound };
  if (from && list.some((t) => sameStreet(t, from))) return { ok: false, state: s, error: ROUTE_TEXT.alreadyThere };
  const ways = { ...rest, locked, rides, oneWay, startCut };
  // #1190: Streets only (`onFoot`) keeps to the streets when a way on foot gets there.
  const path = from ? routeOnFoot(graph, from, list, ways, onFoot) : null;
  // R24 and Austin 2026-11-25: no way you may take, and the only ones ride the subway this
  // player's gate refuses (`refused`: { rides, text }) or go through a locked door whose key you do
  // not hold: say what each needs instead of a route the gate or the door turns back.
  const need = !path && from ? routeNeeds(graph, from, list, ways, refused, label) : null;
  if (need) return { ok: false, state: s, error: need.text, gated: true, subway: need.subway, doors: need.doors };
  // No route, but the roads would get there once built (street projects): say so (not_a_destination).
  const why = !path && from ? closedOnTheWay(graph, from, list, ways) : null;
  // Every destination still under construction: no route through its crossed arm.
  if (why?.closed) return { ok: false, state: s, error: ROUTE_TEXT.noRoad, closed: graphKey(graph, list[0]) || String(list[0]), through: [] };
  // Only closed roads in the way: no route, and which streets are still being built.
  if (why?.through) return { ok: false, state: s, error: ROUTE_TEXT.noRoad, through: why.through };
  // #1018: from a street on the map, no way at all (a sealed street: Axis Denyde and the other
  // teleport-only streets) is Glitch's refusal (buildPath "Path not found", player.js 2545-2547; the
  // hub map's line, InteractionMenuController.as 440), with no route set.
  // #1088 (ours, Austin 2026-12-08; Glitch refused here too): but a START no road leaves at all
  // (Axis Denyde, Umbra, a puzzle street: left by teleport) is as off the map: the destination is
  // kept and the next street routes it once you leave.
  if (!path && from && graphKey(graph, from) && !sealedStart(graph, from, rides)) return { ok: false, state: s, error: ROUTE_TEXT.cantGetThere };
  // A route from somewhere off the graph (an instance, Hell One) still keeps its
  // destination: the GPS says "Return to world for directions" until a street on
  // the graph finds the way (GpsUI moveMoveEnded asks again on every arrival).
  const destination = path ? path[path.length - 1] : graphKey(graph, list[0]) || String(list[0]);
  const route = normalizeRoute({ destination, path: path && path.length > 1 ? path : null, source, quest, setAt: now, prefer });
  return { ok: true, state: { ...s, route, lastCleared: '' }, route };
}

/** #1088: a street with no signpost, door or ride out at all, built or not (you leave it by teleport). */
export function sealedStart(graph, tsid, rides = null) {
  const key = graphKey(graph, tsid);
  if (!key || rides?.[key]?.length) return false;
  return roadsOut(graph, key) === 0;
}

/** endLocationPath / clear_location_path. `source` limits it to that owner's route. */
export function clearRoute(state, { source = '', reason = 'cleared' } = {}) {
  const s = normalizeRouteState(state);
  if (!s.route) return { cleared: false, state: s };
  if (source && s.route.source !== source) return { cleared: false, state: s };
  return { cleared: true, state: { ...s, route: null, lastCleared: reason } };
}

/**
 * TSFrontController.startLocationPath: where you are on the route and which
 * street comes next.
 * @returns {{ status: 'none'|'arrived'|'on'|'off', index: number, next: string, remaining: string[] }}
 */
export function routeStep(route, graph, currentTsid) {
  const r = normalizeRoute(route);
  if (!r) return { status: 'none', index: -1, next: '', remaining: [] };
  if (sameStreet(currentTsid, r.destination)) return { status: 'arrived', index: r.path ? r.path.length - 1 : 0, next: '', remaining: [r.destination] };
  const path = r.path || [];
  const here = graphKey(graph, currentTsid);
  const index = here ? path.indexOf(here) : -1;
  if (index > -1 && index < path.length - 1) {
    return { status: 'on', index, next: path[index + 1], remaining: path.slice(index) };
  }
  // Off the path: any later street a signpost here links to (walked from the end).
  for (let i = path.length - 1; i >= 0; i--) {
    if (here && hasRoad(graph, here, path[i])) return { status: 'on', index: -1, next: path[i], remaining: [here, ...path.slice(i)] };
  }
  return { status: 'off', index: -1, next: '', remaining: path };
}

/**
 * R34 (#538): the stations a route's subway legs use, read off the subway line (js/subway-line.js
 * stations: id, name, label, surfaceStreetTsid / connects_to, next_stop, previous_stop).
 */
function stationOnStreet(stations, graph, tsid) {
  if (!tsid) return null;
  return (stations || []).find((s) => sameStreet(s.surfaceStreetTsid, tsid) || sameStreet(s.connects_to, tsid)
    || (graph && graphKey(graph, s.surfaceStreetTsid || s.connects_to) === graphKey(graph, tsid))) || null;
}

/**
 * PURE (#538): the line that reaches `to` from `from` in fewer stops (the Red Line runs next_stop,
 * the Blue Line previous_stop: inc_transit.js transit_get_next_stop / transit_get_previous_stop).
 * A tie takes the Red Line. Returns { direction: 'forwards'|'backwards', stops } or null.
 */
export function rideLine(stations, from, to) {
  if (!from || !to || from.id === to.id) return null;
  const byId = new Map((stations || []).map((s) => [Number(s.id), s]));
  const count = (key) => {
    let at = from;
    for (let n = 1; n <= byId.size; n++) {
      at = byId.get(Number(at?.[key]));
      if (!at) return Infinity;
      if (at.id === to.id) return n;
    }
    return Infinity;
  };
  const fwd = count('next_stop');
  const back = count('previous_stop');
  if (!Number.isFinite(fwd) && !Number.isFinite(back)) return null;
  return back < fwd ? { direction: 'backwards', stops: back } : { direction: 'forwards', stops: fwd };
}

/**
 * R34 (#538): the route step wherever a subway leg takes you, one model for every view. Routes ride
 * the subway (a remake addition, subwayRides): the path holds the two surface streets and the ride
 * between them, while the player passes the surface street's entrance, the station, the train and the
 * far station. Glitch's GPS knew streets only (GpsUI.as getNextText), so each view says where the
 * thing that glows leads, in the GPS's own "Next: " line:
 * - `{ street }` on a surface street whose next hop is a ride: the station its entrance goes down to
 *   ("Next: Jutuan Central Subway Station").
 * - `{ station }` on a platform: the line to board when the ride starts here ("Next: Subway Blue
 *   Line", whichever line reaches the stop sooner, rideLine); the street up the stairs otherwise,
 *   the far station's own street included ("Next: Groddle Forest Junction"). Off the route (a stop
 *   the route does not use), 'off', for the caller to plan again from the station's street.
 * - `{ car: true, stop }` in the train (`stop` the station it last stood at): the stop to get off at
 *   ("Next: Groddle Forest Junction"), with no arrow (the train has nothing to walk to; its stop
 *   prompt asks).
 * Each step carries `say` (the words after "Next: ") and `via` ('entrance'|'board'|'stairs'|'ride')
 * on top of routeStep's fields; a step with no subway leg in it is routeStep's own.
 */
/** #839 (ours): a station's place with its region after it ("Mallos Means in Bortola"); the pill cuts it short as before. */
const inRegion = (name, st) => (name && st?.hubName ? `${name} in ${st.hubName}` : name);

export function legStep(route, graph, where = {}, { rides = null, stations = [], lines = {}, label = (t) => t } = {}) {
  const r = normalizeRoute(route);
  if (!r) return { status: 'none', index: -1, next: '', remaining: [] };
  const path = r.path || [];
  const surface = (st) => (st ? graphKey(graph, st.surfaceStreetTsid || st.connects_to) || st.surfaceStreetTsid || st.connects_to : '');
  const ride = (a, b) => isRide(graph, rides, a, b);
  if (where.car) {
    const at = where.stop ? path.indexOf(surface(where.stop)) : -1;
    let i = -1;
    for (let k = Math.max(0, at); k < path.length - 1 && i < 0; k++) if (ride(path[k], path[k + 1])) i = k;
    for (let k = 0; k < path.length - 1 && i < 0; k++) if (ride(path[k], path[k + 1])) i = k;
    let next = i > -1 ? path[i + 1] : '';
    // No ride on the route (planned again on foot): off at the last station the route passes.
    if (!next) {
      for (let k = path.length - 1; k >= 0 && !next; k--) if (stationOnStreet(stations, graph, path[k])) [i, next] = [k - 1, path[k]];
      if (!next && stationOnStreet(stations, graph, r.destination)) next = r.destination;
    }
    const to = stationOnStreet(stations, graph, next);
    if (!to) return { status: 'off', index: -1, next: '', remaining: path };
    return { status: 'on', index: i, next, remaining: i > -1 ? path.slice(i) : [next], say: to.name ? inRegion(to.name, to) : label(next), via: 'ride' };
  }
  if (where.station) {
    const here = surface(where.station);
    if (sameStreet(here, r.destination)) return { status: 'on', index: path.length - 1, next: here, remaining: [here], say: inRegion(label(here), where.station), via: 'stairs' };
    const step = routeStep(r, graph, here);
    if (step.status !== 'on') return step;
    if (ride(here, step.next)) {
      const line = rideLine(stations, where.station, stationOnStreet(stations, graph, step.next));
      const name = line ? lines[line.direction] : '';
      if (name) return { ...step, say: `Subway ${name}`, via: 'board', line: line.direction };
      return { ...step, via: 'board' };
    }
    return { ...step, say: inRegion(label(here), where.station), via: 'stairs' };
  }
  const step = routeStep(r, graph, where.street);
  if (step.status === 'on' && ride(where.street, step.next)) {
    const st = stationOnStreet(stations, graph, where.street);
    if (st) return { ...step, say: st.label || label(step.next), via: 'entrance' };
  }
  return step;
}

/**
 * A street finished loading. Leaving the street you arrived on clears the
 * route (GpsUI moveMoveStarted); reaching the destination counts
 * map_dest_reached (location.js 310); off the path, a new route is asked for
 * from here (GpsUI moveMoveEnded), unless you are somewhere the graph does not
 * know (homes, instances, Hell One).
 * @returns {{ state: object, events: string[] }}
 */
export function enterStreet(state, graph, currentTsid, { now = Date.now(), offWorld = false, locked = undefined, rides = null, allRides = undefined, oneWay = null, startCut = null, onFoot = null, ...rest } = {}) {
  let s = normalizeRouteState(state);
  const events = [];
  const r = s.route;
  if (!r) return { state: s, events };
  if (r.arrivedAt && !sameStreet(currentTsid, r.destination)) {
    s = { ...s, route: null, lastCleared: 'left-destination' };
    events.push('cleared');
    return { state: s, events };
  }
  if (sameStreet(currentTsid, r.destination)) {
    if (r.stops && r.stops.length > 1 && r.stopIndex < r.stops.length - 1) {
      // Multi-stop auto-advance (#1459): advance to the next distinct queued stop.
      let nextIdx = r.stopIndex + 1;
      while (nextIdx < r.stops.length && sameStreet(currentTsid, r.stops[nextIdx])) nextIdx += 1;
      if (nextIdx < r.stops.length) {
        const nextDest = r.stops[nextIdx];
        const canRoute = !offWorld && graphKey(graph, currentTsid) && !sealedStart(graph, currentTsid, allRides === undefined ? rides : allRides);
        const nextPath = canRoute
          ? routeOnFoot(graph, currentTsid, nextDest, { ...rest, locked, rides, oneWay, startCut }, onFoot)
          : null;
        const nextNote = r.stopNotes?.[nextIdx] || '';
        const nextRoute = {
          ...r,
          destination: nextDest,
          path: nextPath && nextPath.length > 1 ? nextPath : null,
          stopIndex: nextIdx,
          arrivedAt: 0,
        };
        if (nextNote) nextRoute.findNote = nextNote;
        else delete nextRoute.findNote;
        s = { ...s, route: normalizeRoute(nextRoute), reached: s.reached + 1 };
        events.push('stop-advanced');
        return {
          state: s,
          events,
          arrivedStop: r.destination,
          nextStop: nextDest,
          stopIndex: nextIdx,
          stopCount: r.stops.length,
        };
      }
    }
    if (!r.arrivedAt) {
      s = { ...s, route: { ...r, arrivedAt: now }, reached: s.reached + 1 };
      events.push('arrived');
      if (r.stops && r.stops.length > 1) events.push('route-complete');
    }
    return { state: s, events };
  }
  const step = routeStep(r, graph, currentTsid);
  // On the path, but its next road is out of reach from where you came in (a one-way street, or a
  // route saved before one-way roads were known): a new route from here, as off the path.
  const cutOff = step.status === 'on' && Boolean(startCut?.length) && startCut.includes(graphKey(graph, step.next) || step.next);
  if ((step.status === 'off' || cutOff) && !offWorld && graphKey(graph, currentTsid) && !sealedStart(graph, currentTsid, allRides === undefined ? rides : allRides)) {
    const path = routeOnFoot(graph, currentTsid, r.destination, { ...rest, locked, rides, oneWay, startCut }, onFoot);
    if (path && path.length > 1) {
      s = { ...s, route: { ...r, path } };
      events.push('rerouted');
    } else if (noWayThere(graph, currentTsid, r.destination, { ...rest, locked, rides: allRides === undefined ? rides : allRides, oneWay })) {
      // #1018: a route kept from before the fix (or set off the map) to a street no road reaches: on a
      // street on the map it goes, and the GPS says Glitch's line once (ROUTE_TEXT.cantGetThere), as
      // planRoute refuses one now. `allRides`: every ride, so a gate that turns you back is no seal.
      s = { ...s, route: null, lastCleared: 'unreachable' };
      events.push('unreachable');
    } else {
      events.push('reroute-failed');
    }
  }
  return { state: s, events };
}

/** player.js croak() 1293: the route you had is kept for after Naraka. */
export function croakRoute(state) {
  const s = normalizeRouteState(state);
  return s.route ? { ...s, previous: s.route } : s;
}

/** player.js resurrect() 1386-1398: back to the route you had before you croaked, or none. */
export function resurrectRoute(state) {
  const s = normalizeRouteState(state);
  if (s.previous) return { ...s, route: { ...s.previous, arrivedAt: 0 }, previous: null };
  return { ...s, route: null, previous: null, lastCleared: s.route ? 'resurrected' : s.lastCleared };
}

/** #104: how many of the next stops the Map's route line names before it counts the rest. */
export const ROUTE_STOPS_SHOWN = 3;

/**
 * PURE (#104, a remake addition: GpsUI.as showed only To and Next): the Map's route line for a long
 * route, the next few stops, a count of the rest, then the destination, so a route of dozens of
 * stops stays one short line: "A → B → C → … 40 more stops … → Z". Short routes are listed whole.
 * @param {string[]} stops  the stops' words in order (the destination last)
 * @returns {{ text: string, hidden: number }}
 */
export function routeStopsLine(stops, shown = ROUTE_STOPS_SHOWN) {
  const list = (stops || []).filter(Boolean);
  const keep = Math.max(1, Math.floor(Number(shown)) || ROUTE_STOPS_SHOWN);
  // Cutting saves room only when at least two stops would be counted.
  if (list.length <= keep + 2) return { text: list.join(' → '), hidden: 0 };
  const hidden = list.length - keep - 1;
  return { text: `${list.slice(0, keep).join(' → ')} → … ${hidden} more stops … → ${list[list.length - 1]}`, hidden };
}

/**
 * PURE (the remake's own, Austin 2026-12-11; GpsUI.as showed only To and Next): the hops left on a
 * route, from legStep's `remaining` (the street you are on first). A hop is one move: walking onto the
 * next street, or one subway ride however many stops it passes (`ride(a, b)`, map-routes.js isRide).
 * Recomputed from each step, so it goes down on arrival and follows a route planned again.
 * @param {string[]} remaining
 * @param {(a: string, b: string) => boolean} ride
 * @returns {{ streets: number, rides: number, total: number }}
 */
export function routeHops(remaining, ride = () => false) {
  const list = (remaining || []).filter(Boolean);
  let rides = 0;
  for (let i = 0; i < list.length - 1; i++) if (ride(list[i], list[i + 1])) rides++;
  const total = Math.max(0, list.length - 1);
  return { streets: total - rides, rides, total };
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The route card's words for routeHops: "5 streets", "2 rides" ('' with none), the total and its label. */
export function hopsText({ streets = 0, rides = 0, total = streets + rides } = {}) {
  return {
    streets: plural(streets, 'street'),
    rides: rides ? plural(rides, 'ride') : '',
    total: String(total),
    unit: total === 1 ? 'hop' : 'hops',
    /** One plain sentence for screen readers (the chips and the total read as one). */
    sentence: `${plural(total, 'hop')} left: ${plural(streets, 'street')} on foot${rides ? `, ${plural(rides, 'subway ride')}` : ''}`,
  };
}

/** How many street names a walking leg lists whole before it says only the first and the last. */
export const LEG_STREETS_SHOWN = 3;

/**
 * PURE (Austin 2026-12-11): the legs left on a route, for the route card's list: runs of walking hops
 * and each subway ride. `remaining` is legStep's (the street you are on first); the first leg is where
 * you are. A walking leg names the streets it walks onto; a ride names its line and its two stations as
 * the subway's own directions do (rideLine: the line with fewer stops, lines[direction]; station names).
 * @param {string[]} remaining
 * @param {{ ride?: (a: string, b: string) => boolean, graph?: object, stations?: object[], lines?: Record<string, string>, label?: (tsid: string) => string }} opts
 * @returns {{ kind: 'walk'|'ride', hops: number, streets: string[], from: string, to: string, stops?: number, line?: string, fromStation?: string, toStation?: string, last: boolean }[]}
 */
export function routeLegs(remaining, { ride = () => false, graph = null, stations = [], lines = {}, label = (t) => t } = {}) {
  const list = (remaining || []).filter(Boolean);
  const legs = [];
  for (let i = 0; i < list.length - 1; i++) {
    const [a, b] = [list[i], list[i + 1]];
    if (ride(a, b)) {
      const from = stationOnStreet(stations, graph, a);
      const to = stationOnStreet(stations, graph, b);
      const line = from && to ? rideLine(stations, from, to) : null;
      legs.push({
        kind: 'ride', hops: 1, streets: [b], from: a, to: b,
        ...(line ? { stops: line.stops, line: lines[line.direction] || '' } : {}),
        fromStation: from?.name || label(a), toStation: to?.name || label(b), last: false,
      });
      continue;
    }
    const prev = legs[legs.length - 1];
    if (prev?.kind === 'walk') {
      prev.hops += 1;
      prev.streets.push(b);
      prev.to = b;
    } else {
      legs.push({ kind: 'walk', hops: 1, streets: [b], from: a, to: b, last: false });
    }
  }
  if (legs.length) legs[legs.length - 1].last = true;
  return legs;
}

/**
 * The words of one leg (routeLegs): a bold `title` and a smaller `detail` line.
 * "Walk 2 streets" / "Otterlane → Eglesgown Wanks"; "Subway, 2 stops" / "Blue Line, Gregarious Grange to
 * Kongu Hop"; the last walk names where it ends: "Walk 3 streets to Louise Pasture" / "Via A → B". A run
 * of more than LEG_STREETS_SHOWN streets names the first and the last.
 */
export function legText(leg, label = (t) => t) {
  if (!leg) return { title: '', detail: '' };
  if (leg.kind === 'ride') {
    const title = Number.isFinite(leg.stops) ? `Subway, ${plural(leg.stops, 'stop')}` : 'Subway';
    const between = `${leg.fromStation} to ${leg.toStation}`;
    return { title, detail: leg.line ? `${leg.line}, ${between}` : between };
  }
  const names = leg.streets.map(label);
  const walk = `Walk ${plural(leg.hops, 'street')}`;
  if (leg.last) {
    const title = `${walk} to ${names[names.length - 1]}`;
    const before = names.slice(0, -1);
    return { title, detail: before.length ? `Via ${streetRun(before)}` : '' };
  }
  return { title: walk, detail: streetRun(names) };
}

/** A few street names in order, or the first and the last of many. */
const streetRun = (names) => (names.length <= LEG_STREETS_SHOWN ? names.join(' → ') : `${names[0]} → … → ${names[names.length - 1]}`);

/**
 * The GPS lines (GpsUI.as setDestinationText / getNextText).
 * @param {(tsid: string) => string} label
 */
export function gpsText(route, step, label = (t) => t) {
  const r = normalizeRoute(route);
  if (!r) return null;
  const multi = r.stops && r.stops.length > 1
    ? { stopIndex: r.stopIndex, stopCount: r.stops.length, stopBadge: ROUTE_TEXT.stopBadge(r.stopIndex, r.stops.length) }
    : null;
  const to = `${ROUTE_TEXT.to}${label(r.destination)}`;
  if (step?.status === 'arrived') return { to: ROUTE_TEXT.arrived, next: '', arrived: true, ...(multi || {}) };
  // legStep's `say` (#538): what a subway leg's glowing door, gate or stop leads to.
  if (step?.status === 'on' && step.next) return { to, next: `${ROUTE_TEXT.next}${step.say || label(step.next)}`, arrived: false, ...(step.via === 'ride' ? { noArrow: true } : {}), ...(multi || {}) };
  return { to, next: ROUTE_TEXT.offPath, arrived: false, offPath: true, ...(multi || {}) };
}

/**
 * Which signpost board on this street leads to `nextTsid`
 * (Location.getSignpostThatLinksToLocTsid). signposts: street JSON signposts
 * ({ connects: [{ tsid }] }). Returns { sign, board } indexes or null.
 * A post draws up to SIGN_ARMS boards (street-render.js SIGN_MAX_ARMS, one per number key:
 * the Sabudana Drama Towers posts have five), so the fifth is a road the GPS can light too.
 */
export function signpostToward(signposts, nextTsid) {
  if (!nextTsid) return null;
  for (let sign = 0; sign < (signposts || []).length; sign++) {
    const s = signposts[sign];
    if (!s || s.hidden) continue;
    const shown = (s.connects || []).filter((c) => c && (c.label || c.tsid)).slice(0, SIGN_ARMS);
    for (let board = 0; board < shown.length; board++) {
      const c = shown[board];
      if (!c.hidden && sameStreet(c.tsid, nextTsid)) return { sign, board };
    }
  }
  return null;
}

/**
 * Which door on this street leads to `nextTsid` (Location.getDoorThatLinksToLocTsid,
 * the loc_path_door branch of TSFrontController.startLocationPath). doors:
 * street JSON doors. Hidden doors are not drawn (client DoorView) and doors
 * with random destinations lead nowhere fixed. Returns the door index or -1.
 */
export function doorToward(doors, nextTsid) {
  if (!nextTsid) return -1;
  const list = doors || [];
  // Two doors to one room (build-signpost-graph keeps the unlocked one): an unlocked door first.
  let found = -1;
  for (let i = 0; i < list.length; i++) {
    const d = list[i];
    if (!d || d.hidden || d.destinations?.length) continue;
    const to = d.connect?.street || d.connect?.tsid;
    if (!sameStreet(to, nextTsid)) continue;
    if (!Number(d.key_id)) return i;
    if (found < 0) found = i;
  }
  return found;
}

/** How far past each end a street reaches when the route looks for where two streets meet (MapHub.as drawSegmentPath LINE_BUFFER). */
export const ROUTE_LINE_BUFFER = 20;

/**
 * A to/from share this close to 50 says nothing about which end you leave or arrive by (a door or
 * arrival point midway along): there the end nearest the other street stands in.
 */
export const ROUTE_SHARE_MIDDLE = 15;

/** How straight back a leg must turn (cosine) to count as doubling back over the one before (about 155 degrees). */
export const ROUTE_TURN_BACK = 0.9;

/**
 * Where segment p1-p2 crosses segment p3-p4, or null (DrawUtil.as pointIntersection: parallel lines,
 * or a crossing outside either segment, give null). A hair of slack on the bounds keeps an upright
 * or level street from missing by a rounding error.
 */
export function pointIntersection(p1, p2, p3, p4) {
  const [x1, y1] = p1;
  const [x2, y2] = p2;
  const [x3, y3] = p3;
  const [x4, y4] = p4;
  const z1 = x1 - x2;
  const z2 = x3 - x4;
  const z3 = y1 - y2;
  const z4 = y3 - y4;
  const d = z1 * z4 - z3 * z2;
  if (Math.abs(d) < 1e-9) return null;
  const pre = x1 * y2 - y1 * x2;
  const post = x3 * y4 - y3 * x4;
  const x = (pre * z2 - z1 * post) / d;
  const y = (pre * z4 - z3 * post) / d;
  const e = 1e-6;
  const within = (v, a, b) => v >= Math.min(a, b) - e && v <= Math.max(a, b) + e;
  if (!within(x, x1, x2) || !within(x, x3, x4) || !within(y, y1, y2) || !within(y, y3, y4)) return null;
  return { x, y };
}

/** A street's two ends pushed `buf` px further out along its line (the street's -w/2 and +w/2 plus LINE_BUFFER). */
function reachedEnds(seg, buf) {
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const len = Math.hypot(dx, dy);
  const ux = len ? dx / len : 0;
  const uy = len ? dy / len : 0;
  return [[seg.x1 - ux * buf, seg.y1 - uy * buf], [seg.x2 + ux * buf, seg.y2 + uy * buf]];
}

/**
 * The path lines for one hub map (MapHub.as updateLocPath and drawSegmentPath 269-477, #890): one
 * line through the remaining route streets drawn on this hub, as the original drew it. It starts where
 * you stand on your street (`opts.you`, the "you" star: { tsid, x, y }), or, coming from another
 * region, at the end of the street by that region's GO button (`opts.goAt(hubId)` gives its centre).
 * From there it runs to where each street meets the next (each reaching LINE_BUFFER past its ends),
 * so a street you only cross part of is drawn only that far, and it ends at the destination street's
 * middle, under the pin. Where two streets don't meet, it runs to where you leave the street and joins
 * across to where you arrive on the next: the original used the route's to/from percents there (server
 * data the remake doesn't have); `opts.ends(from, to)` gives them from the street files' signposts and
 * doors (tools/build-map-route-ends.mjs, G1363), and as there each picks the end (past halfway, the
 * street's end; else its start); a share midway (a door partway along) or no data, the ends nearest each
 * other stand in. Two such ends within LINE_BUFFER of each other meet in
 * the middle, with no jump, and the line never turns straight back over the stretch it just drew
 * (#890: the nearest ends of touching streets made a little spur back at the junction). Leaving the
 * hub, it runs to the end by the next region's GO button.
 * @param {string[]} remaining  route street keys from here on
 * @param {{ key: string, x1: number, y1: number, x2: number, y2: number }[]} segments  this hub's drawn streets
 * @param {(tsid: string) => string} hubOf  street key -> hub id
 * @param {string} hubId  the hub on screen
 * @param {{ you?: { tsid: string, x: number, y: number }|null, goAt?: (hubId: string) => ({ x: number, y: number }|null), ends?: (from: string, to: string) => (number[]|null) }} [opts]
 * @returns {{ lines: object[], joins: object[], exitHub: string, pin: object|null, pinVia: string }}
 *   lines: the part of each street the route walks ({ key, x1, y1, x2, y2 }); joins: the jumps between
 *   streets that don't meet.
 */
export function hubRouteDrawing(remaining, segments, hubOf, hubId, { you = null, goAt = null, ends: routeEnds = null } = {}) {
  const byKey = new Map();
  for (const seg of segments || []) for (const a of tsidAliases(seg.key)) byKey.set(a, seg);
  const mid = (seg) => ({ x: (seg.x1 + seg.x2) / 2, y: (seg.y1 + seg.y2) / 2 });
  const ends = (seg) => [{ x: seg.x1, y: seg.y1 }, { x: seg.x2, y: seg.y2 }];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const nearerEnd = (seg, p) => ends(seg).sort((a, b) => dist(a, p) - dist(b, p))[0];
  const ring = (h) => {
    const at = h && typeof goAt === 'function' ? goAt(String(h)) : null;
    return at && Number.isFinite(at.x) && Number.isFinite(at.y) ? at : null;
  };
  const youHere = (tsid) => Boolean(you && Number.isFinite(you.x) && Number.isFinite(you.y) && sameStreet(you.tsid, tsid));
  // The drawn legs in order. A leg that would turn straight back over the one before it (an end just
  // past where the next street was met) runs on from that leg's start instead, so the line never doubles back.
  const legs = [];
  const leg = (kind, key, from, to) => {
    if (Math.hypot(to.x - from.x, to.y - from.y) < 0.5) return;
    const last = legs[legs.length - 1];
    if (last && Math.abs(last.x2 - from.x) < 1e-6 && Math.abs(last.y2 - from.y) < 1e-6) {
      const ax = last.x2 - last.x1;
      const ay = last.y2 - last.y1;
      const bx = to.x - from.x;
      const by = to.y - from.y;
      const la = Math.hypot(ax, ay);
      const lb = Math.hypot(bx, by);
      if (la > 0 && (ax * bx + ay * by) / (la * lb) < -ROUTE_TURN_BACK) {
        last.x2 = to.x;
        last.y2 = to.y;
        if (Math.hypot(last.x2 - last.x1, last.y2 - last.y1) < 0.5) legs.pop();
        return;
      }
    }
    legs.push({ kind, key, x1: from.x, y1: from.y, x2: to.x, y2: to.y });
  };
  // The end a 0-100 share points at (MapHub.as: to > 50 the street's end, else its start), or null midway.
  const endBy = (seg, pct) => (Math.abs(pct - 50) < ROUTE_SHARE_MIDDLE ? null : ends(seg)[pct > 50 ? 1 : 0]);
  const shares = (a, b) => {
    const v = typeof routeEnds === 'function' ? routeEnds(a, b) : null;
    return Array.isArray(v) && v.length === 2 && v.every((n) => Number.isFinite(Number(n))) ? v.map(Number) : null;
  };
  let current = null;
  let exitHub = '';
  const list = remaining || [];
  for (let i = 0; i < list.length; i++) {
    const seg = byKey.get(list[i]);
    if (!seg) {
      const h = hubOf(list[i]);
      if (current && h && String(h) !== String(hubId) && !exitHub) exitHub = String(h);
      current = null;
      continue;
    }
    if (!current) {
      if (youHere(list[i])) {
        // Where we are standing.
        current = { x: you.x, y: you.y };
      } else if (i > 0) {
        // Coming in from another region: the end by its GO button (else the street's start).
        const go = ring(hubOf(list[i - 1]));
        current = go ? nearerEnd(seg, go) : ends(seg)[0];
      } else {
        // The first street with no star on it: its middle.
        current = mid(seg);
      }
    }
    const nextKey = i < list.length - 1 ? list[i + 1] : '';
    const next = nextKey ? byKey.get(nextKey) : null;
    const turn = next ? pointIntersection(...reachedEnds(seg, ROUTE_LINE_BUFFER), ...reachedEnds(next, ROUTE_LINE_BUFFER)) : null;
    let to;
    if (turn) {
      to = turn;
    } else if (i === list.length - 1) {
      // The destination: on to the street's middle, where the pin stands.
      to = mid(seg);
    } else if (next) {
      // Streets that don't meet: to where you leave this one, then across to where you arrive on the next
      // (the route's to/from percents, else the ends nearest each other).
      const pct = shares(list[i], nextKey) || [50, 50];
      let a = endBy(seg, pct[0]);
      let b = endBy(next, pct[1]);
      if (!a && !b) {
        for (const p of ends(seg)) for (const q of ends(next)) if (!a || dist(p, q) < dist(a, b)) [a, b] = [p, q];
      } else if (!a) a = nearerEnd(seg, b);
      else if (!b) b = nearerEnd(next, a);
      const best = { a, b };
      if (dist(best.a, best.b) <= ROUTE_LINE_BUFFER) {
        // Ends that nearly touch: the streets meet in the middle of the gap.
        const at = { x: (best.a.x + best.b.x) / 2, y: (best.a.y + best.b.y) / 2 };
        leg('line', list[i], current, at);
        current = at;
        continue;
      }
      leg('line', list[i], current, best.a);
      leg('join', '', best.a, best.b);
      current = best.b;
      continue;
    } else {
      const h = hubOf(nextKey);
      if (h && String(h) === String(hubId)) {
        // A door-only room in this hub (the Hell Bar, G192): its door's street, to the middle.
        to = mid(seg);
      } else {
        // Leaving the region: the end by its GO button, else the far end.
        const go = ring(h);
        to = go ? nearerEnd(seg, go) : ends(seg).sort((a, b) => dist(b, current) - dist(a, current))[0];
      }
    }
    leg('line', list[i], current, to);
    current = { x: to.x, y: to.y };
  }
  const lines = legs.filter((l) => l.kind === 'line').map(({ key, x1, y1, x2, y2 }) => ({ key, x1, y1, x2, y2 }));
  const joins = legs.filter((l) => l.kind === 'join').map(({ x1, y1, x2, y2 }) => ({ x1, y1, x2, y2 }));
  const last = list.length ? byKey.get(list[list.length - 1]) : null;
  let pin = last ? mid(last) : null;
  let pinVia = '';
  // A door-only room in this hub (the Hell Bar, G192) is not drawn: pin the street its door is on.
  if (!pin && list.length > 1 && hubId && String(hubOf(list[list.length - 1]) || '') === String(hubId)) {
    for (let i = list.length - 2; i >= 0; i--) {
      const seg = byKey.get(list[i]);
      if (seg) {
        pin = mid(seg);
        pinVia = 'door';
        break;
      }
    }
  }
  return { lines, joins, exitHub, pin, pinVia };
}

/**
 * The way into a region whose map shows unbuilt roads (check 2026-11-25, R11, a sibling of G801).
 * A player could not find a way into Xalanga for "To Xalanga, And Beyond": its map shows 38 of its
 * 40 streets under construction, and the two open ones (Hazy Gate 3, Languid Line S) are reached
 * from Yellow Yawning in Moshi Moshi Oshilatis, which nothing on that map named. From `from` over
 * the open roads (and `opts.rides`, as a route would go): the region's nearest open street
 * (`entry`), the street before it on the way (`before`, '' when you start there) and the route.
 * Null when you are in the region already, when none of its streets is under construction (its map
 * shows every way in), or with no street to start from; { noRoad: true } when no open road gets
 * there but built roads would (the Projects sheet's Roads to a region, G801). Only a locked door
 * you hold no key for gets in (Austin 2026-11-25): the way in through it, with `doors` (the locked
 * doors on it, street-graph.js lockedOnTheWay), so Show the way says which key it needs. Glitch's
 * world was fully open, so it never needed this.
 * @param {object} graph  a street graph (js/street-graph.js), closed roads in it
 * @param {{ from: string, hubId: string, streets: string[], hubOf: (tsid: string) => string, rides?: object, oneWay?: object, startCut?: Iterable<string> }} o
 */
export function regionWayIn(graph, { from = '', hubId = '', streets = [], hubOf = () => '', ...opts } = {}) {
  const hub = String(hubId || '');
  const list = (streets || []).filter((t) => graphKey(graph, t));
  if (!from || !hub || !list.length || !graphKey(graph, from)) return null;
  if (String(hubOf(from) || '') === hub) return null;
  if (!list.some((t) => isClosed(graph, t))) return null;
  let path = findRoute(graph, from, list, opts);
  let doors = null;
  if (!path) {
    const locked = lockedOnTheWay(graph, from, list, opts);
    if (!locked) return closedOnTheWay(graph, from, list, opts) ? { noRoad: true } : null;
    ({ path, doors } = locked);
  }
  const at = path.findIndex((t) => String(hubOf(t) || '') === hub);
  if (at < 0) return null;
  return { entry: path[at], before: at > 0 ? path[at - 1] : '', path, ...(doors ? { doors } : {}) };
}

/* ------------------------------------------------------------ multi-stop queue (#1459 / #1392) */

/** Collapse consecutive duplicate street TSIDs while keeping order. */
function dedupeAdjacentStops(list, max = ROUTE_MAX_STOPS) {
  const out = [];
  for (const raw of list || []) {
    const t = String(raw || '').trim();
    if (!t) continue;
    if (out.length && sameStreet(out[out.length - 1], t)) continue;
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * PURE (I584): where a stop asked for at `at` can go: never before the stop you are on your way to (the ones
 * behind it are done), and at the end when there is no `at` or the whole route is walked.
 */
function insertAt(r, stops, at) {
  if (!Number.isInteger(at) || r.arrivedAt) return stops.length;
  return Math.max(routeStopIndex(r), Math.min(stops.length, at));
}

/** I584 (ours): addRouteStop between two stops, or before the one you are on your way to (then it is the next). */
function insertRouteStop(s, r, stops, graph, { at, prevStop, ...opts }) {
  const fail = (error, extra = {}) => ({ ok: false, state: s, error, stopCount: stops.length, ...extra });
  // The leg to it, from the stop before it (from where you stand when it is the very next).
  const legFrom = at > routeStopIndex(r) && graphKey(graph, prevStop) ? prevStop : opts.from || '';
  const leg = planRoute(createRouteState(), graph, {
    ...opts, from: legFrom, source: 'player', quest: '', inHome: false, startCut: null,
  });
  if (!leg.ok) {
    if (leg.error !== ROUTE_TEXT.alreadyThere) return { ...leg, state: s, stopCount: stops.length };
    return at > routeStopIndex(r) ? fail(ROUTE_TEXT.alreadyQueued, { code: 'duplicate-last' }) : fail(leg.error);
  }
  const target = leg.route.destination;
  if (sameStreet(stops[at], target) || (at > 0 && sameStreet(stops[at - 1], target))) {
    return fail(ROUTE_TEXT.alreadyQueued, { code: 'duplicate-last' });
  }
  const curIdx = routeStopIndex(r);
  const notes = stops.map((_, idx) => (r.stopNotes?.[idx] || (idx === curIdx ? r.findNote || '' : '')));
  const nextStops = [...stops];
  nextStops.splice(at, 0, target);
  notes.splice(at, 0, String(opts.findNote || '').trim());
  const { route } = routeWithStops(r, nextStops, notes, graph, opts);
  return { ok: true, state: { ...s, route, lastCleared: '' }, route, added: target, addedAt: at, stopCount: nextStops.length };
}

/** A route's stops put in a new order or number, its current slot kept: the leg to it planned again when it is another street. */
function routeWithStops(r, nextStops, notesArr, graph, opts = {}) {
  const curIdx = routeStopIndex(r);
  const nextNotes = {};
  notesArr.forEach((n, idx) => { if (n) nextNotes[idx] = n; });
  const nextDest = nextStops[curIdx];
  const destChanged = !sameStreet(nextDest, r.destination);
  let path = r.path;
  let arrivedAt = r.arrivedAt || 0;
  const now = Number(opts.now) || Date.now();

  if (destChanged) {
    arrivedAt = 0;
    if (opts.from && sameStreet(opts.from, nextDest)) {
      path = null;
      arrivedAt = now;
    } else if (opts.from && !opts.offWorld && graphKey(graph, opts.from)) {
      const ways = { locked: opts.locked, rides: opts.rides || null, oneWay: opts.oneWay || null, startCut: opts.startCut || null };
      const p = routeOnFoot(graph, opts.from, nextDest, ways, opts.onFoot || null);
      path = p && p.length > 1 ? p : null;
    } else {
      path = null;
    }
  }

  const route = normalizeRoute({
    ...r,
    destination: nextDest,
    path,
    arrivedAt,
    stops: nextStops,
    stopIndex: curIdx,
    stopNotes: nextNotes,
    findNote: nextNotes[curIdx] || '',
  });
  return { route, destChanged };
}

/**
 * Append a street stop to the active route queue (up to ROUTE_MAX_STOPS = 8), or put it at `opts.at` (I584).
 * If no player route is active (or a 1-stop route already arrived), starts a fresh 1-stop route.
 */
export function addRouteStop(state, graph, opts = {}) {
  const s = normalizeRouteState(state);
  const r = s.route;
  const startFresh = !r || (r.source && r.source !== 'player') || (Boolean(r.arrivedAt) && !(r.stops && r.stops.length > 1));
  if (startFresh) {
    const res = planRoute(s, graph, { ...opts, source: opts.source || 'player', quest: '' });
    if (!res.ok) return { ...res, stopCount: 0 };
    const route = opts.findNote
      ? normalizeRoute({ ...res.route, findNote: String(opts.findNote) })
      : res.route;
    return {
      ...res,
      state: { ...res.state, route },
      route,
      added: route.destination,
      stopCount: 1,
    };
  }
  const stops = routeStops(r);
  if (stops.length >= ROUTE_MAX_STOPS) {
    return { ok: false, state: s, error: ROUTE_TEXT.queueFull, code: 'queue-full', stopCount: stops.length };
  }
  const at = insertAt(r, stops, opts.at);
  const prevStop = at < stops.length ? (at > 0 ? stops[at - 1] : opts.from || '') : stops[stops.length - 1];
  const rawList = (Array.isArray(opts.to) ? opts.to : [opts.to]).filter(Boolean);
  if (!rawList.length) return { ok: false, state: s, error: ROUTE_TEXT.notFound, stopCount: stops.length };
  if (at < stops.length) return insertRouteStop(s, r, stops, graph, { ...opts, to: rawList, at, prevStop });
  if (rawList.length === 1 && sameStreet(prevStop, rawList[0])) {
    return { ok: false, state: s, error: ROUTE_TEXT.alreadyQueued, code: 'duplicate-last', stopCount: stops.length };
  }
  const checkFrom = graphKey(graph, prevStop) ? prevStop : (opts.from || '');
  const legCheck = planRoute(createRouteState(), graph, {
    ...opts,
    from: checkFrom,
    to: rawList,
    source: 'player',
    quest: '',
    inHome: false,
    startCut: null,
  });
  if (!legCheck.ok) {
    if (legCheck.error === ROUTE_TEXT.alreadyThere) {
      return { ok: false, state: s, error: ROUTE_TEXT.alreadyQueued, code: 'duplicate-last', stopCount: stops.length };
    }
    return { ...legCheck, state: s, stopCount: stops.length };
  }
  const target = legCheck.route.destination;
  if (sameStreet(prevStop, target)) {
    return { ok: false, state: s, error: ROUTE_TEXT.alreadyQueued, code: 'duplicate-last', stopCount: stops.length };
  }
  const nextStops = [...stops, target];
  const nextNotes = { ...(r.stopNotes || {}) };
  if (stops.length === 1 && r.findNote && !nextNotes[0]) nextNotes[0] = r.findNote;
  if (opts.findNote) nextNotes[nextStops.length - 1] = String(opts.findNote).trim();

  let stopIndex = routeStopIndex(r);
  let destination = r.destination;
  let path = r.path;
  let arrivedAt = r.arrivedAt || 0;
  let findNote = r.findNote || '';

  if (r.arrivedAt) {
    // Completed multi-stop route gets a new stop appended: immediately advance to it.
    stopIndex = nextStops.length - 1;
    destination = target;
    arrivedAt = 0;
    const fromHere = opts.from || prevStop;
    const ways = { locked: opts.locked, rides: opts.rides || null, oneWay: opts.oneWay || null, startCut: opts.startCut || null };
    const nextPath = fromHere && !opts.inHome && graphKey(graph, fromHere)
      ? routeOnFoot(graph, fromHere, target, ways, opts.onFoot || null)
      : legCheck.route.path;
    path = nextPath && nextPath.length > 1 ? nextPath : null;
    findNote = nextNotes[stopIndex] || '';
  }

  const nextRoute = normalizeRoute({
    ...r,
    destination,
    path,
    arrivedAt,
    stops: nextStops,
    stopIndex,
    stopNotes: nextNotes,
    findNote,
  });
  return {
    ok: true,
    state: { ...s, route: nextRoute, lastCleared: '' },
    route: nextRoute,
    added: target,
    stopCount: nextStops.length,
  };
}

/**
 * Load an ordered list of 1..ROUTE_MAX_STOPS street TSIDs as the active player route.
 * If the player is already standing on the first stop(s), advances `stopIndex` to the first
 * stop away from `from` while keeping the full list in `stops`.
 */
export function setRouteStops(state, graph, stopsList, opts = {}) {
  const s = normalizeRouteState(state);
  const canonical = (Array.isArray(stopsList) ? stopsList : [stopsList])
    .map((t) => {
      const str = String(t || '').trim();
      return str ? (graphKey(graph, str) || str) : '';
    })
    .filter(Boolean);
  const stops = dedupeAdjacentStops(canonical, ROUTE_MAX_STOPS);
  if (!stops.length) return { ok: false, state: s, error: ROUTE_TEXT.notFound };

  let startIndex = 0;
  if (opts.from) {
    while (startIndex < stops.length && sameStreet(stops[startIndex], opts.from)) {
      startIndex += 1;
    }
    if (startIndex >= stops.length) {
      return { ok: false, state: s, error: ROUTE_TEXT.alreadyThere };
    }
  }

  const first = planRoute(s, graph, {
    ...opts,
    to: stops[startIndex],
    source: opts.source || 'player',
    quest: opts.quest || '',
  });
  if (!first.ok) return { ...first, state: s };

  const finalStops = [...stops];
  finalStops[startIndex] = first.route.destination;
  const routeName = cleanRouteName(opts.name ?? opts.routeName ?? '');
  const stopNotes = opts.stopNotes && finalStops.length > 1 ? normalizeStopNotes(opts.stopNotes, finalStops.length) : null;
  const findNote = (stopNotes?.[startIndex] || opts.findNote || '').trim();

  const route = normalizeRoute({
    ...first.route,
    ...(finalStops.length > 1 ? { stops: finalStops, stopIndex: startIndex } : {}),
    ...(stopNotes ? { stopNotes } : {}),
    ...(findNote ? { findNote } : {}),
    ...(routeName ? { routeName } : {}),
  });
  return {
    ok: true,
    state: { ...first.state, route, lastCleared: '' },
    route,
    stopCount: finalStops.length,
    skippedCurrent: startIndex,
  };
}

/**
 * Remove one stop at `index` from the active route. Removing the only stop clears the route;
 * removing the current stop advances to the next stop and replans from `opts.from`.
 */
export function removeRouteStop(state, graph, index, opts = {}) {
  const s = normalizeRouteState(state);
  const r = s.route;
  if (!r) return { ok: false, cleared: false, state: s, route: null };
  const stops = routeStops(r);
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i >= stops.length) {
    return { ok: false, cleared: false, state: s, route: r };
  }
  if (stops.length <= 1) {
    return { ok: true, cleared: true, state: { ...s, route: null, lastCleared: 'closed' }, route: null, stopCount: 0 };
  }

  const notesArr = stops.map((_, idx) => (r.stopNotes?.[idx] || (idx === routeStopIndex(r) ? r.findNote || '' : '')));
  const nextStops = stops.filter((_, idx) => idx !== i);
  const nextNotesArr = notesArr.filter((_, idx) => idx !== i);
  const curIdx = routeStopIndex(r);

  let nextIdx = curIdx;
  if (i < curIdx) nextIdx = curIdx - 1;
  else if (i === curIdx) nextIdx = Math.min(curIdx, nextStops.length - 1);

  const nextNotes = {};
  nextNotesArr.forEach((n, idx) => { if (n) nextNotes[idx] = n; });

  const destChanged = i === curIdx;
  const nextDest = nextStops[nextIdx];
  let path = r.path;
  let arrivedAt = r.arrivedAt || 0;
  const now = Number(opts.now) || Date.now();

  if (destChanged) {
    arrivedAt = 0;
    if (opts.from && sameStreet(opts.from, nextDest)) {
      path = null;
      arrivedAt = now;
    } else if (opts.from && !opts.offWorld && graphKey(graph, opts.from)) {
      const ways = { locked: opts.locked, rides: opts.rides || null, oneWay: opts.oneWay || null, startCut: opts.startCut || null };
      const p = routeOnFoot(graph, opts.from, nextDest, ways, opts.onFoot || null);
      path = p && p.length > 1 ? p : null;
    } else {
      path = null;
    }
  }

  const nextRoute = normalizeRoute({
    ...r,
    destination: nextDest,
    path,
    arrivedAt,
    stops: nextStops.length > 1 ? nextStops : undefined,
    stopIndex: nextStops.length > 1 ? nextIdx : 0,
    stopNotes: nextStops.length > 1 ? nextNotes : undefined,
    findNote: nextNotes[nextIdx] || '',
  });
  return {
    ok: true,
    cleared: false,
    state: { ...s, route: nextRoute },
    route: nextRoute,
    stopCount: nextStops.length,
  };
}

/**
 * Reorder a stop in the active multi-stop route from `fromIndex` to `toIndex`.
 * Keeps `stopIndex` at the current slot and replans the active leg if its target changed.
 */
export function moveRouteStop(state, graph, fromIndex, toIndex, opts = {}) {
  const s = normalizeRouteState(state);
  const r = s.route;
  if (!r) return { ok: false, state: s, route: null };
  const stops = routeStops(r);
  const fromIdx = Number(fromIndex);
  const toIdx = Number(toIndex);
  if (!Number.isInteger(fromIdx) || !Number.isInteger(toIdx) || fromIdx < 0 || fromIdx >= stops.length || toIdx < 0 || toIdx >= stops.length) {
    return { ok: false, state: s, route: r };
  }
  if (fromIdx === toIdx) return { ok: true, state: s, route: r, unchanged: true, replanned: false };

  const curIdx = routeStopIndex(r);
  const notesArr = stops.map((_, idx) => (r.stopNotes?.[idx] || (idx === curIdx ? r.findNote || '' : '')));
  const nextStops = [...stops];
  const [movedStop] = nextStops.splice(fromIdx, 1);
  nextStops.splice(toIdx, 0, movedStop);
  const [movedNote] = notesArr.splice(fromIdx, 1);
  notesArr.splice(toIdx, 0, movedNote);

  const { route: nextRoute, destChanged } = routeWithStops(r, nextStops, notesArr, graph, opts);
  return {
    ok: true,
    state: { ...s, route: nextRoute },
    route: nextRoute,
    replanned: destChanged,
  };
}

/* ------------------------------------------------------------ saved routes CRUD */

const SAFE_TSID_RE = /^[GL][A-Z0-9]{1,24}$/i;

function resolveValidStreet(raw, validStreet) {
  const token = String(raw || '').trim().toUpperCase();
  if (!SAFE_TSID_RE.test(token)) return '';
  if (typeof validStreet !== 'function') return token;
  const res = validStreet(token);
  if (res === true) return token;
  if (typeof res === 'string' && SAFE_TSID_RE.test(res.trim())) return res.trim().toUpperCase();
  return '';
}

export function normalizeSavedRoute(entry, { validStreet = null } = {}) {
  if (!entry || typeof entry !== 'object') return null;
  const rawStops = Array.isArray(entry.stops) ? entry.stops : [];
  const valid = [];
  for (const s of rawStops) {
    const resolved = resolveValidStreet(s, validStreet);
    if (resolved) valid.push(resolved);
  }
  const stops = dedupeAdjacentStops(valid, ROUTE_MAX_STOPS);
  if (!stops.length) return null;
  const name = cleanRouteName(entry.name) || `Route (${stops.length} ${stops.length === 1 ? 'stop' : 'stops'})`;
  const id = String(entry.id || '').trim() || `rt_${stops.join('_').slice(0, 24)}`;
  const createdAt = Number(entry.createdAt) || 0;
  const updatedAt = Number(entry.updatedAt) || createdAt;
  return { id, name, stops, createdAt, updatedAt };
}

/** A clean saved-route list: normalized rows, unique ids, at most SAVED_ROUTES_MAX. */
export function cleanSavedRoutes(list, { validStreet = null } = {}) {
  const out = [];
  const seen = new Set();
  for (const row of Array.isArray(list) ? list : []) {
    const norm = normalizeSavedRoute(row, { validStreet });
    if (!norm || seen.has(norm.id)) continue;
    seen.add(norm.id);
    out.push(norm);
    if (out.length >= SAVED_ROUTES_MAX) break;
  }
  return out;
}

export function loadSavedRoutes({ storage = globalThis.localStorage, validStreet = null } = {}) {
  try {
    const raw = storage?.getItem?.(SAVED_ROUTES_KEY);
    if (!raw) return [];
    return cleanSavedRoutes(JSON.parse(raw), { validStreet });
  } catch {
    return [];
  }
}

export function saveSavedRoutes(list, { storage = globalThis.localStorage } = {}) {
  const clean = [];
  const seen = new Set();
  for (const row of list || []) {
    const norm = normalizeSavedRoute(row);
    if (!norm || seen.has(norm.id)) continue;
    seen.add(norm.id);
    clean.push(norm);
    if (clean.length >= SAVED_ROUTES_MAX) break;
  }
  try {
    storage?.setItem?.(SAVED_ROUTES_KEY, JSON.stringify(clean));
  } catch { /* ignore quota/storage errors */ }
  return clean;
}

export function upsertSavedRoute(list, { id = '', name = '', stops = [], now = Date.now() } = {}, { validStreet = null } = {}) {
  const current = Array.isArray(list) ? list.map((r) => normalizeSavedRoute(r)).filter(Boolean) : [];
  const valid = [];
  for (const s of stops || []) {
    const resolved = resolveValidStreet(s, validStreet);
    if (resolved) valid.push(resolved);
  }
  const cleanStops = dedupeAdjacentStops(valid, ROUTE_MAX_STOPS);
  if (!cleanStops.length) {
    return { ok: false, error: ROUTE_TEXT.saveNeedRoute, routes: current };
  }
  const cleanName = cleanRouteName(name) || `Route (${cleanStops.length} ${cleanStops.length === 1 ? 'stop' : 'stops'})`;
  const targetId = String(id || '').trim();
  const existingIdx = targetId
    ? current.findIndex((r) => r.id === targetId)
    : current.findIndex((r) => r.name.toLowerCase() === cleanName.toLowerCase());

  if (existingIdx >= 0) {
    const prev = current[existingIdx];
    const updated = { id: prev.id, name: cleanName, stops: cleanStops, createdAt: prev.createdAt || now, updatedAt: now };
    const next = [...current];
    next[existingIdx] = updated;
    return { ok: true, route: updated, routes: next, updated: true };
  }
  if (current.length >= SAVED_ROUTES_MAX) {
    return { ok: false, error: ROUTE_TEXT.savedFull, code: 'saved-full', routes: current };
  }
  let newId = targetId || `rt_${now.toString(36)}_${(current.length + 1).toString(36)}`;
  while (current.some((r) => r.id === newId)) newId += 'x';
  const created = { id: newId, name: cleanName, stops: cleanStops, createdAt: now, updatedAt: now };
  return { ok: true, route: created, routes: [created, ...current], updated: false };
}

export function deleteSavedRoute(list, id) {
  const current = Array.isArray(list) ? list : [];
  const key = String(id || '').trim();
  if (!key) return { deleted: false, routes: current };
  const next = current.filter((r) => r?.id !== key);
  return { deleted: next.length !== current.length, routes: next };
}

/* ------------------------------------------------------------ share / import codec */

/**
 * Encode a route (1..8 stops + optional title) into a compact share code or URL.
 * Code format: `groddle-route:v1:TSID1,TSID2|Encoded%20Title`
 * URL format (when `baseUrl` given): `<baseUrl>?route=TSID1,TSID2&routename=Encoded%20Title`
 */
export function encodeRouteShare({ stops = [], name = '' } = {}, { baseUrl = '', validStreet = null } = {}) {
  const valid = [];
  for (const s of stops || []) {
    const resolved = resolveValidStreet(s, validStreet);
    if (resolved) valid.push(resolved);
  }
  const cleanStops = dedupeAdjacentStops(valid, ROUTE_MAX_STOPS);
  if (!cleanStops.length) return '';
  const cleanName = cleanRouteName(name);
  if (baseUrl) {
    const base = String(baseUrl).split('#')[0];
    const sep = base.includes('?') ? '&' : '?';
    const qs = `route=${cleanStops.join(',')}${cleanName ? `&routename=${encodeURIComponent(cleanName)}` : ''}`;
    return `${base}${sep}${qs}`;
  }
  return `${ROUTE_SHARE_PREFIX}${ROUTE_SHARE_VERSION}:${cleanStops.join(',')}${cleanName ? `|${encodeURIComponent(cleanName)}` : ''}`;
}

/**
 * Decode and strictly validate a shared route code or URL (`groddle-route:v1:...` or `?route=...` / `#route=...`).
 * Every TSID is checked against the safe TSID format and (when provided) `validStreet(tsid)`.
 * Rejects oversized inputs and non-route strings; filters invalid TSIDs and caps stops at ROUTE_MAX_STOPS (8).
 */
export function decodeRouteShare(raw, { validStreet = null, maxLength = ROUTE_SHARE_MAX_LEN } = {}) {
  if (typeof raw !== 'string') return { ok: false, error: ROUTE_TEXT.importInvalid, code: 'invalid' };
  const text = raw.trim();
  if (!text) return { ok: false, error: ROUTE_TEXT.importInvalid, code: 'empty' };
  if (text.length > maxLength) {
    return { ok: false, error: ROUTE_TEXT.importTooLong, code: 'too-long' };
  }

  let rawStopPart = '';
  let rawNamePart = '';

  // I1371: the link Share copies, pasted in the box; its name is plain words already.
  const chat = text.startsWith(GAME_LINK_WRAP) ? gameLinkSegments(text)[0] : null;
  if (chat?.link?.kind === 'route') {
    rawStopPart = chat.link.id;
    rawNamePart = encodeURIComponent(chat.name);
  } else if (text.toLowerCase().startsWith(ROUTE_SHARE_PREFIX)) {
    let body = text.slice(ROUTE_SHARE_PREFIX.length);
    if (/^v1:/i.test(body)) body = body.slice(3);
    const pipe = body.indexOf('|');
    if (pipe >= 0) {
      rawStopPart = body.slice(0, pipe);
      rawNamePart = body.slice(pipe + 1);
    } else {
      rawStopPart = body;
    }
  } else {
    // Support full URLs, query strings (?route=...), or hash fragments (#route=...).
    let params = null;
    try {
      if (/^https?:\/\//i.test(text)) {
        const u = new URL(text);
        const searchParams = u.searchParams;
        const hashParams = u.hash && u.hash.includes('=') ? new URLSearchParams(u.hash.replace(/^#/, '')) : null;
        if (searchParams.has('route')) params = searchParams;
        else if (hashParams?.has('route')) params = hashParams;
      } else if (/^[?#]/.test(text) || /(?:^|&)route=/i.test(text)) {
        const cleaned = text.replace(/^[?#]/, '');
        const p = new URLSearchParams(cleaned);
        if (p.has('route')) params = p;
      }
    } catch {
      params = null;
    }
    if (!params) {
      return { ok: false, error: ROUTE_TEXT.importInvalid, code: 'invalid' };
    }
    rawStopPart = params.get('route') || '';
    rawNamePart = params.get('routename') || '';
  }

  const tokens = rawStopPart.split(',').map((t) => t.trim()).filter(Boolean);
  if (!tokens.length || tokens.length > 32) {
    return { ok: false, error: tokens.length > 32 ? ROUTE_TEXT.importTooLong : ROUTE_TEXT.importNoValidStops, code: tokens.length > 32 ? 'too-long' : 'no-valid-stops' };
  }

  const valid = [];
  let invalidCount = 0;
  for (const tok of tokens) {
    const resolved = resolveValidStreet(tok, validStreet);
    if (resolved) valid.push(resolved);
    else invalidCount += 1;
  }

  const deduped = dedupeAdjacentStops(valid, 32);
  if (!deduped.length) {
    return { ok: false, error: ROUTE_TEXT.importNoValidStops, code: 'no-valid-stops', invalidCount };
  }

  const trimmedCount = Math.max(0, deduped.length - ROUTE_MAX_STOPS);
  const stops = deduped.slice(0, ROUTE_MAX_STOPS);
  let decodedName = rawNamePart;
  try {
    decodedName = decodeURIComponent(rawNamePart);
  } catch { /* keep raw if malformed percent-encoding */ }
  const name = cleanRouteName(decodedName);

  return {
    ok: true,
    stops,
    name,
    invalidCount,
    trimmedCount,
  };
}
