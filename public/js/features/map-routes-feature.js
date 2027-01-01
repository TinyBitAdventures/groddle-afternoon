/**
 * Map routes as a feature module (register row G177; rules and source notes
 * in js/map-routes.js).
 *
 * - A quest step (or you, from the Map) sets a destination; the route runs
 *   over visible signposts from the street you are on.
 * - The GPS (glitch-client GpsUI.as), top right of the street: an arrow that
 *   points at the next signpost, "To: <destination>" and "Next: <street>",
 *   "You Have Arrived!" on the destination, "Return to world for directions"
 *   off the graph, and a close button (clear_location_path).
 * - The remake's own (Austin 2026-12-11; GpsUI.as had only To and Next): under them the hops left from
 *   where you are, a green "N streets" chip, a purple "N rides" chip (one subway ride is one hop, however
 *   many stops) and the total; recounted on each arrival and when the route is planned again. The card's
 *   body is a button that opens the legs left (Walk 2 streets, Subway, 3 stops, ...), the one you are on
 *   marked; again, Escape or Fold up folds them. With no legs (arrived, off the route) it opens the Map.
 * - On the street you are on, the signpost board that leads to the next
 *   street glows in the map path colour (0xf0f258, MapHub.as 72), or, when
 *   no signpost leads there, the door that does (loc_path_door, G192).
 * - Clicking the GPS arrow walks you to that signpost or door and takes it
 *   (GpsUI.as onArrowClick 96-112: startUserInitiatedPath, and the signpost
 *   board it set as interaction_sign goes on arrival, SignpostView.tryFocus
 *   404-412). At the destination it closes the route, as the close button does.
 * - The Map draws the rest of the route over the hub, pins the destination
 *   and lights the GO exit when the route leaves the hub (MapHub.updateLocPath).
 *   Its card names the destination and the route, clears it, and switches
 *   the next street click to "set as destination" (main.js
 *   get_path_to_location 137, doMapGetPath 6455).
 * - Leaving the street you arrived on clears the route; croaking keeps the
 *   route for later and resurrecting puts it back (player.js 1293, 1386-1398).
 *   A quest's route also goes when that quest leaves the log (done or
 *   abandoned), and the owner can clear it (Warm and Smuggly).
 * - #1190 (ours, Austin 2026-12-11; Glitch offered no choice): Routes in Settings (js/route-pref.js),
 *   Shortest or Streets only. Every route here is planned the player's way (onFootFor): Streets only
 *   keeps off the subway and the Moshi Moshi doors when a way on foot gets there, else takes the
 *   shortest, and the card says so in one line (ROUTE_TEXT.notOnFoot). A change plans an open route
 *   again; the choice is saved in this feature's slice (`prefer`).
 *
 * - I407 (ours; map-errand.js): the card says what the route is for ("Buy 5 Oats, Groceries Vendor"), from
 *   whoever set it (`findNote`) or its quest's name; its pencil lets you write your own (Add a note in the
 *   opened card when there is none). Saved with the route, gone with it.
 * - I355 (ours): a route set for a vendor or a Shrine (`goalAt`) goes on to it on the last street: the card
 *   names it, the arrow points at it, it glows, and a click walks you there. You Have Arrived! waits until
 *   you stand beside it, or shows at once when it is not on the street.
 *
 * Other modules set and clear routes through the feature host, so they need
 * no import:
 *   engine.query('mapRoute', 'set', { to, from, source, quest }, engine)  -> { ok, error, route, gated, subway, doors }
 *     (R24: a route rides the subway only when the gate would let you through, js/subway.js gateFor;
 *     Austin 2026-11-25: and goes through a locked door only with its key in your pack, the street
 *     graph's keys. gated: true when only those get there, error says what each needs; subway: true
 *     when the subway is one of them; doors: the locked doors, map-routes.js routeNeeds)
 *     findNote: the errand line; goalAt: (destination) => ({ findNote, goal: { kind: 'vendor'|'shrine', keys, label, item } })
 *     for a route with several possible ends (I355, map-errand.js).
 *   engine.query('mapRoute', 'here', { goalAt }, engine)                   -> { ok } the same goal on the street you are on,
 *     only while no other route is under way
 *   engine.query('mapRoute', 'clear', { source, reason }, engine)          -> { cleared }
 *   engine.query('mapRoute', 'get', null, engine)                         -> route | null
 *   engine.query('mapRoute', 'next', null, engine)                        -> the GPS's next street, or '' (#1010)
 *   engine.query('mapRoute', 'find', { to }, engine)                      -> { destination, hops } | { unknown } | null
 *     (G774, the vendor finder: the route set would take, from where you stand, without setting it;
 *     { unknown: true } at home, off the map or while the roads load; null when no way gets there)
 *   engine.query('mapRoute', 'wayIn', { hubId }, engine)                  -> { entry, before, path, doors?, gated? } | { noRoad } | null
 *     (check 2026-11-25: the way into a region whose map shows unbuilt roads, map-routes.js regionWayIn;
 *     its Map card names it and offers Show the way, and a location link opens the Map on its entry)
 *
 * QA (see tests/map-routes.test.js):
 *   &routedemo=<tsid>        set a player route from the street you load on (with &subwaypapers=1
 *                            a route only the subway reaches waits for the papers)
 *   &routeautoplay=1         walk the route: stand at each highlighted signpost
 *                            or door (&routestepms=N, default 2500), then travel on
 *   &routeautoplay=arrow     walk the route by clicking the GPS arrow on each street
 * Canvas data: routeActive, routeTo, routeDest, routeNext, routeStatus,
 * routePath, routeSource, routeQuest, routeSign, routeSigns (the glowing arms on each
 * glowing post, e.g. 1+1, report 96), routeDoor, routeVia,
 * routeWalk, routeReached, routeCleared, routeMapLines, routeMapExit,
 * routeMapPin, routeMode, routeRooms (the rooms behind doors listed for the
 * Map's hub while "Set a destination" is on, G198), routeDoorGlow
 * (edge|outline:<w>x<h>, G198), routeGlowLayer (untinted|with-door: where
 * the door glow sits, G200), routeGate (<papers|dubious|open>:replanned|subway-only|kept,
 * R24: the route planned again when the gate's answer changed), routeHops (streets+rides=total left,
 * '' with none), routeLegs (walk:<streets>|ride:<stops>, comma-separated), routeLegsOpen (1 while the
 * card's legs show), routePref (shortest|streets), routeNotOnFoot (1 while a Streets only route is the
 * shortest), routePrefReplan (replanned|kept, after Routes changed), routeErrand (the card's errand line),
 * routeNearer (<tsid>:<streets away> while the card offers a nearer vendor or Shrine, #1911),
 * routeGoal (<label>@<x> while the arrow leads to it on this street, <label>:met once beside it).
 */

import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { isTouchDevice } from '../touch-controls.js?v=c7f6f301';
import { STREET_INDEX } from '../street-loader.js?v=40f3b4b8';
import { SUBWAY_STREETS } from '../street-jobs.js?v=a45bfb57';
import { CARD_BADGE, STATIONS, SUBWAY_LINE, TEXT as SUBWAY_TEXT, gateFor, isCarTsid, papersHint, stationByTsid, surfaceStation } from '../subway.js?v=0e5cd8a5';
import { countItem, itemIcon } from '../inventory.js?v=f2b875a0';
import { hellFeature } from './hell-feature.js?v=791fedba';
import { postReachY } from '../street-model.js?v=df7f514c';
import { communityMap, travelAllowed } from '../community-map.js?v=d452f4a4';
import { offMapStreet } from '../map-graph.js?v=e08dc3f1';
import { routeChatLink } from '../chat-game-links.js?v=458cf8ed';
import { setRouteStreetNames } from '../chat-links.js?v=f75aaa2a';
import { namedPlace } from '../named-place.js?v=22a95d5b';
import { ROUTE_CARD_TEXT, openRouteCard } from '../ui/route-card.js?v=17630c46';
import {
  ROUTE_COLOR,
  ROUTE_COLOR_CSS,
  ROUTE_MAX_STOPS,
  NO_RIDE_SOURCES,
  ROUTE_TEXT,
  SAVED_ROUTES_MAX,
  addRouteStop,
  clearRoute,
  createRouteState,
  croakRoute,
  decodeRouteShare,
  deleteSavedRoute,
  doorToward,
  encodeRouteShare,
  enterStreet,
  gpsText,
  graphKey,
  hopsText,
  legText,
  cleanRouteName,
  cleanSavedRoutes,
  loadSavedRoutes,
  hubRouteDrawing,
  isRide,
  legStep,
  moveRouteStop,
  normalizeRouteState,
  offTheStreets,
  oneWayRoads,
  planRoute,
  regionWayIn,
  removeRouteStop,
  resurrectRoute,
  routeHops,
  routeLegs,
  routeOnFoot,
  routeRides,
  routeStopIndex,
  routeStops,
  routeStopsLine,
  sameStreet,
  setRouteStops,
  startCut,
  streetsOnlyAvoid,
  subwayRides,
  tsidAliases,
  upsertSavedRoute,
} from '../map-routes.js?v=980e90b2';
import { ERRAND_MAX, ERRAND_TEXT, GOAL_NEAR_Y, besideGoal, errandOf, findGoal, goalElsewhere, goalOf, normalizeGoal, withErrand } from '../map-errand.js?v=8262edbc';
import { getQuestCatalog } from '../content-catalogs.js?v=3a47804e';
import { ROUTE_PREF_CHOICES, ROUTE_PREF_SHORTEST, ROUTE_PREF_STREETS, parseRoutePref, routePref } from '../route-pref.js?v=3db01881';
import { _useStreetGraph, isClosed, loadStreetGraph, roadsFor, streetGraphLoaded, worldRoads } from '../street-graph.js?v=f8e1e050';

export const MAP_ROUTES_FEATURE_ID = 'map-routes';
/** One-way roads (player report 82, tools/routes/build-one-way.mjs); js/data-urls.js keys the URL. */
const ONE_WAY_URL = 'assets/content/one-way-roads.json';
/** G1363: where you leave and arrive on linked streets whose map lines don't meet (tools/build-map-route-ends.mjs). */
const ROUTE_ENDS_URL = 'assets/content/map-route-ends.json';

let state = createRouteState();
/** The character's saved routes (#1459): they ride in this feature's save slice, so they follow the character online. */
let savedRoutes = [];
/**
 * R11 (G969): the street graph with this engine's closed roads (js/street-graph.js), null until it
 * loads: every route here goes round streets under construction without being told, and takes a
 * locked door only when it must (G192).
 */
const roads = (engine) => roadsFor(engine);
/** The subway between its surface streets (map-routes.js subwayRides): a route rides it when the ride, at street-graph.js SUBWAY_BOARD_STREETS plus a street a stop, beats the walk (#785). */
const rides = subwayRides(SUBWAY_STREETS);
/**
 * R24: the rides a route from `source` may take: only when the gate would let this player through
 * (js/subway.js gateFor, the gate's own answer: Your Papers, no dubious buff), never on a smuggling
 * run (#480, map-routes.js routeRides).
 */
const ridesFor = (engine, source) => routeRides(rides, source, gateFor(engine));
/** The rides the route in force may take (ridesFor). */
const ridesNow = (engine) => ridesFor(engine, state.route?.source);
/**
 * R24: the rides the gate refuses this player, and what the Map says when only they get there
 * (map-routes.js planRoute `refused`), or null when the gate lets you through.
 */
function refusedRides(engine, source) {
  const refusal = gateFor(engine);
  if (!refusal || NO_RIDE_SOURCES.includes(String(source || ''))) return null;
  if (refusal.code !== 'papers') return { rides, text: ROUTE_TEXT.subwayDubious, gate: 'dubious', hint: '' };
  const has = (id) => (engine.unlockedAchievements || []).includes(id);
  const holds = (id) => Boolean(engine.inv) && countItem(engine.inv, id) > 0;
  const hint = papersHint({ hasCardBadge: has(CARD_BADGE), hasPapersItem: holds('your_papers'), hasCardItem: holds(CARD_BADGE) }) || SUBWAY_TEXT.papersAtHall;
  return { rides, text: `${ROUTE_TEXT.subwayPapers} ${hint}`, gate: 'papers', hint };
}
/** #1190: the Moshi Moshi doors (map-routes.js streetsOnlyAvoid), worked out once per street graph. */
const avoidByGraph = new WeakMap();
function avoidFor(graph) {
  if (!graph || typeof graph !== 'object') return new Set();
  let avoid = avoidByGraph.get(graph);
  if (!avoid) {
    avoid = streetsOnlyAvoid(graph, hubOf);
    avoidByGraph.set(graph, avoid);
  }
  return avoid;
}
/**
 * #1249 (I477, Austin 2026-12-14): the routing method for the active route: its own per-route
 * override when toggled in the expanded route preview, else the player's Settings default.
 */
function effectiveRoutePref(route = state.route) {
  const own = route?.prefer;
  return own === ROUTE_PREF_SHORTEST || own === ROUTE_PREF_STREETS ? own : routePref.get();
}
/**
 * #1190 (ours, Austin 2026-12-11): Routes in Settings (js/route-pref.js). Streets only: every route
 * here (set, planned again on a new street, the vendor finder's find, the way into a region) keeps to
 * the streets when a way on foot gets there ({ avoid }: map-routes.js routeOnFoot), else is the
 * shortest; Shortest: null. Pass `pref` to honour a per-route override (#1249).
 */
function onFootFor(engine, pref = routePref.get()) {
  return pref === ROUTE_PREF_STREETS ? { avoid: avoidFor(roads(engine)) } : null;
}
/**
 * #1190: Streets only, and the route left from `step` still rides or goes through a Moshi Moshi door
 * (no way on foot got there): the route card's one line says so (ROUTE_TEXT.notOnFoot).
 */
function notOnFoot(engine, step) {
  if (!state.route || effectiveRoutePref(state.route) !== ROUTE_PREF_STREETS || step?.status !== 'on') return false;
  const graph = roads(engine) || {};
  return offTheStreets(step.remaining || [], { graph, rides, avoid: avoidFor(graph) });
}
/**
 * #1249 (Austin 2026-12-14): whether Shortest and Streets only produce different routes from where
 * you are now. When both yield the same path (already streets-only, or no streets-only path exists),
 * hide the per-route toggle in the expanded route preview.
 */
function hasAlternateRoute(engine, step) {
  const r = state.route;
  if (!r || step?.status !== 'on' || (step.remaining || []).length < 2 || offWorld(engine)) return false;
  const graph = roads(engine);
  if (!graph) return false;
  const current = step.remaining;
  const from = current[0];
  const avoid = avoidFor(graph);
  const rideNow = ridesNow(engine);
  const leavesStreets = offTheStreets(current, { graph, rides: rideNow, avoid });
  const active = effectiveRoutePref(r);
  if (active === ROUTE_PREF_SHORTEST) {
    // Already streets-only: Streets only picks the exact same path (no second search needed).
    if (!leavesStreets) return false;
    const ways = { rides: rideNow, oneWay, startCut: sameStreet(from, engine.streetTsid) ? cutHere(engine) : null };
    const alt = routeOnFoot(graph, from, r.destination, ways, { avoid });
    return Boolean(alt && alt.length > 1 && (alt.length !== current.length || alt.some((t, i) => t !== current[i])));
  }
  // On Streets only and still leaving the streets: no streets-only route exists, so both modes match.
  if (leavesStreets) return false;
  const ways = { rides: rideNow, oneWay, startCut: sameStreet(from, engine.streetTsid) ? cutHere(engine) : null };
  const alt = routeOnFoot(graph, from, r.destination, ways, null);
  return Boolean(alt && alt.length > 1 && (alt.length !== current.length || alt.some((t, i) => t !== current[i])));
}
/** The rebuilt stations' street keys (js/subway.js): a surface street's subway entrance is its door to one. */
const STATION_STREETS = new Set(STATIONS.map((st) => st.streetTsid));
let graphPromise = null;
/** The signposts a one-way street does not lead to from where you came in (map-routes.js oneWayRoads). */
let oneWay = null;
/** The street JSON you are on (its platforms and bounds, for where you stand on a one-way street). */
let streetHere = null;
/** This street's key in oneWay, looked up once per street ({ tsid, ways, key }). */
let oneWayAt = { tsid: '', ways: null, key: null };
/** In the air on a one-way street since the last landing (checkLanding). */
let airborne = false;
/**
 * What leads on from this street: a signpost board or a door, glowing.
 * { kind: 'sign'|'door', view, glow, key, board?, target?, x, y }
 */
let highlight = null;
/** The GPS arrow's walk (onArrowClick): { x, kind, key, startedAt, lastX, lastMoveAt, dir }. */
let walk = null;
let gps = null;
let lastDead = null;
/** '' when off, 'set' for "Set a destination", 'add' for "Add stop to route" (#1459). */
let pickMode = '';
/** I584: where the stop being picked goes in the list (its Add here line), or null for the end. */
let pickAt = null;
/** G801: the street last picked on the Map that no open road reaches yet: its card offers the roads to build. */
let noRoadPick = '';
/** The Map row's route line opened out (a click on it; MAPFRAME). */
let routeLineOpen = false;
/** #104: the route's whole list of stops shown in its own box under the line. */
let routeStopsOpen = false;
/** #1459: floating multi-stop queue, saved routes, and share/import popover on the Map card. */
let routePlannerOpen = false;
/** One-shot URL ?route= / #route= shared link loader. */
let urlRouteDone = false;
let lastPublish = 0;
let lastLook = 0;
let lastHudKey = '';
/**
 * #955 (Austin 2026-12-03): on an upright phone the route card is a small arrow chip until tapped (it
 * covered the street there); a tap opens the whole card, which stays open on this street. The chip is
 * the stylesheet's (ensureStyle, upright phone layout only), so a computer never sees it.
 */
let gpsOpen = false;
let gpsRouteKey = '';
/** I407: the errand line's own field is open on the card. */
let errandEditing = false;
/** Austin 2026-12-11 (option D): the card's list of legs, opened by a press on its body (until pressed again or a new route). */
let legsOpen = false;
let escapeBound = false;
/** #1911: a nearer vendor or Shrine than the route's, worked out as each street is entered ({ from, was, street, hops }), or null. */
let nearer = null;
let auto = { at: 0, key: '' };
let demoDone = false;
/** &routedemo with &subwaypapers=1: when to try the gated demo route again (demoSetup), and how often it has. */
let demoRetryAt = 0;
let demoTries = 0;
let canvasBound = false;
/** G1363: map-route-ends.json's `ends` once loaded, and its fetch. */
let routeEnds = null;
let routeEndsPromise = null;
/** R24: the gate's answer last seen for this player ('' when it lets you through, else its code), null before the roads load. */
let lastGate = null;
/** The engine init() was given, for the Routes setting's listener (#1190). */
let engineRef = null;

/* ------------------------------------------------------------ helpers */

function loadGraph() {
  if (streetGraphLoaded() && oneWay) return Promise.resolve(true);
  // Without the one-way file every road is two-way, as before it.
  graphPromise ||= Promise.all([
    loadStreetGraph(),
    fetchRetry(ONE_WAY_URL).then((r) => r.json()).then((json) => oneWayRoads(json)).catch(() => ({})),
  ]).then(([ok, ways]) => {
    oneWay = ways;
    if (!ok) graphPromise = null;
    return ok;
  });
  return graphPromise;
}

/** map-route-ends.json (G1363), fetched once; redraws an open Map when it lands. */
function loadRouteEnds(engine) {
  if (routeEnds || typeof fetch !== 'function') return Promise.resolve(Boolean(routeEnds));
  routeEndsPromise ||= fetchRetry(ROUTE_ENDS_URL)
    .then((r) => r.json())
    .then((json) => {
      routeEnds = json?.ends && typeof json.ends === 'object' ? json.ends : {};
      if (engine) redrawOpenMap(engine);
      return true;
    })
    .catch(() => {
      routeEndsPromise = null;
      return false;
    });
  return routeEndsPromise;
}

/** The to/from percents for leaving street `a` for `b` (MapHub.as segment to/from), or null. */
function routeEndsFor(a, b) {
  if (!routeEnds) return null;
  for (const x of tsidAliases(a)) for (const y of tsidAliases(b)) if (routeEnds[`${x}>${y}`]) return routeEnds[`${x}>${y}`];
  return null;
}

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function indexMeta(tsid) {
  const streets = STREET_INDEX.streets || {};
  for (const a of tsidAliases(tsid)) if (streets[a]) return streets[a];
  return null;
}
const label = (tsid) => indexMeta(tsid)?.label || tsid || '';
const hubOf = (tsid) => String(indexMeta(tsid)?.hubId || '');
const hubName = (tsid) => indexMeta(tsid)?.hubName || '';

function offWorld(engine) {
  return Boolean(engine.homeContext?.().inHome || engine.transientInstance?.());
}

function currentStep(engine) {
  if (!state.route) return { status: 'none', index: -1, next: '', remaining: [] };
  if (offWorld(engine)) return { status: 'off', index: -1, next: '', remaining: state.route.path || [] };
  return legStep(state.route, roads(engine) || {}, legWhere(engine), { rides: ridesNow(engine), stations: STATIONS, lines: SUBWAY_LINES, label });
}

/** The Red and Blue Lines' names (subway-line.js forwards_name / backwards_name). */
const SUBWAY_LINES = Object.freeze({ forwards: SUBWAY_LINE.forwards_name, backwards: SUBWAY_LINE.backwards_name });

/**
 * R34 (#538): which view of a subway leg you are in, for map-routes.js legStep: a station's
 * platform, the train (with the stop it last stood at, subway-feature mapStreet), or a street.
 */
function legWhere(engine) {
  const t = engine.streetTsid;
  if (isCarTsid(t)) return { car: true, stop: surfaceStation(engine.query?.('mapStreet', engine)?.tsid || '') };
  const station = stationByTsid(t);
  if (station) return { station };
  return { street: t };
}

/**
 * #538: where enterStreet looks from. On a platform the route goes on from the station's street, so
 * a stop the route does not use plans the route again from there (the subway included) instead of
 * saying "Return to world for directions". The train stays off the graph (its stop prompt decides).
 */
function enterFrom(engine) {
  const t = engine.streetTsid;
  const station = stationByTsid(t);
  if (station && state.route) {
    const surface = station.surfaceStreetTsid || station.connects_to;
    // The destination's own station: nothing to plan, and arriving waits for its street.
    if (sameStreet(surface, state.route.destination)) return null;
    return { tsid: surface, offWorld: false };
  }
  return { tsid: t, offWorld: offWorld(engine) || underground(engine) };
}

/** Underground (a station or the train) the route goes on from the station's surface street (subway-feature mapStreet). */
function underground(engine) {
  const t = engine.streetTsid;
  return Boolean(t && (stationByTsid(t) || isCarTsid(t)));
}
function routeStreet(engine) {
  if (underground(engine)) return engine.query?.('mapStreet', engine)?.tsid || engine.streetTsid;
  return roadParent(engine, engine.streetTsid);
}

/**
 * #1594: a room on no road (a group hall's Hall Room or Library, a tower floor, a block) routes from its
 * parent street (map-graph.js offMapStreet, the Map's own lookup), as Glitch started a path from the
 * room's instance_of or mapLocation (players/player.js 2449-2470). Any street on the roads is itself.
 */
function roadParent(engine, tsid) {
  const graph = roads(engine);
  if (!tsid || !graph || graphKey(graph, tsid)) return tsid;
  const parent = offMapStreet(tsid)?.tsid;
  return parent && graphKey(graph, parent) ? parent : tsid;
}

/**
 * The roads out of reach from where you stand, on a one-way street (map-routes.js startCut):
 * null anywhere else. engine.player is in screen pixels; the street file in street coordinates
 * (street-model.js screenToWorld).
 */
function oneWayKey(engine) {
  const t = engine.streetTsid || '';
  if (oneWayAt.tsid !== t || oneWayAt.ways !== oneWay) {
    oneWayAt = { tsid: t, ways: oneWay, key: oneWay && t ? tsidAliases(t).find((k) => oneWay[k]) || null : null };
  }
  return oneWayAt.key;
}

function cutHere(engine) {
  const key = oneWayKey(engine);
  if (!key || !streetHere || !sameStreet(streetHere.tsid, engine.streetTsid) || !engine.player || offWorld(engine) || underground(engine)) return null;
  const b = streetHere.bounds || {};
  return startCut(oneWay[key], streetHere.platforms, Number(engine.player.x) + (Number(b.l) || 0), Number(engine.player.y) + (Number(b.t) || 0));
}

/**
 * A fall on a one-way street (report 82): you start on The Other Drop's top ledge with Next:
 * Eastern Approach and drop to the floor, 1,100 px under it. Landing on a floor from which the
 * route's next road is out of reach plans the route again from where you stand, as entering the
 * street there would (enterStreet's startCut). Only on the streets one-way-roads.json lists, and
 * only on the frame you land (game.js counts airFrames; a few frames off the floor is a jump or a
 * fall, fewer is a slope).
 */
function checkLanding(engine) {
  const p = engine.player;
  if (!state.route || !p || !oneWayKey(engine) || !streetHere) {
    airborne = false;
    return;
  }
  if (p.onGround !== true) {
    if ((Number(p.airFrames) || 0) > 3) airborne = true;
    return;
  }
  if (!airborne) return;
  airborne = false;
  const step = currentStep(engine);
  if (step.status !== 'on' || !step.next) return;
  const cut = cutHere(engine);
  if (!cut?.length || !cut.includes(graphKey(roads(engine) || {}, step.next) || step.next)) return;
  const res = enterStreet(state, roads(engine) || {}, engine.streetTsid, { offWorld: offWorld(engine) || underground(engine), rides: ridesNow(engine), oneWay, startCut: cut, onFoot: onFootFor(engine, effectiveRoutePref(state.route)) });
  state = res.state;
  engine.setData?.('routeLast', `landed:${res.events.join(',')}`);
  if (res.events.length) engine.save?.();
  refresh(engine);
}

function questActive(engine, quest) {
  return Boolean(engine.questState?.active?.[quest]);
}

/* ------------------------------------------------------------ set / clear */

function validKnownStreet(engine, tsid) {
  const graph = roads(engine);
  if (graph) {
    const k = graphKey(graph, tsid);
    if (k) return k;
  }
  const streets = STREET_INDEX.streets || {};
  for (const a of tsidAliases(tsid)) if (streets[a]) return a;
  return '';
}

function planOptionsFor(engine, opts = {}) {
  // #584: at home the route starts where the way out leads (the street you came from), as the Back
  // Alley's route starts from the street you came from (npc_bureaucrat.js 786). Glitch refused any
  // route from a house ("Return to the world to continue on your path", player.js 2481).
  const door = opts.from ? '' : homeDoorStreet(engine);
  // #538: underground the route starts from the station's street (the train's last stop's), as legStep reads it.
  const from = opts.from || door || (offWorld(engine) ? '' : routeStreet(engine));
  const ownPrefer = opts.prefer === ROUTE_PREF_SHORTEST || opts.prefer === ROUTE_PREF_STREETS ? opts.prefer : '';
  const pref = ownPrefer || routePref.get();
  return {
    from,
    to: opts.to,
    source: opts.source || 'player',
    quest: opts.quest || '',
    inHome: !opts.from && !door && Boolean(engine.homeContext?.().inHome),
    rides: ridesFor(engine, opts.source || 'player'),
    refused: refusedRides(engine, opts.source || 'player'),
    // Austin 2026-11-25: the locked doors a refusal names (the graph's keys are your pack's).
    label,
    oneWay,
    // From where you stand, when the route starts on the street you are on.
    startCut: opts.from && !sameStreet(opts.from, engine.streetTsid) ? null : cutHere(engine),
    // #1190: Routes, Streets only (js/route-pref.js); #1249: or this route's per-route toggle.
    onFoot: onFootFor(engine, pref),
    prefer: ownPrefer,
    findNote: opts.findNote || '',
    name: opts.name || opts.routeName || '',
  };
}

function setRoute(engine, opts = {}) {
  const planOpts = planOptionsFor(engine, opts);
  const res = planRoute(state, roads(engine) || {}, planOpts);
  engine.setData?.('routeLast', res.ok ? `set:${res.route.source}` : res.error);
  if (!res.ok) return res;
  state = res.state;
  if (state.route && opts._preserveMulti) {
    const m = opts._preserveMulti;
    if (Array.isArray(m.stops) && m.stops.length > 1) {
      state.route.stops = [...m.stops];
      state.route.stopIndex = m.stopIndex;
      if (m.stopNotes) state.route.stopNotes = { ...m.stopNotes };
    }
    if (m.routeName) state.route.routeName = m.routeName;
  }
  if (state.route && opts.findNote) state.route.findNote = String(opts.findNote);
  if (state.route) applyGoal(state.route, opts);
  engine.save?.();
  refresh(engine);
  redrawOpenMap(engine);
  return res;
}

/** I355: what the route ends at (`goalAt`, asked once the route has its end; or the goal it already had). */
function applyGoal(route, opts = {}) {
  const at = typeof opts.goalAt === 'function' ? opts.goalAt(route.destination) || {} : null;
  if (at?.findNote) route.findNote = String(at.findNote);
  const goal = opts.goal || (at?.goal ? normalizeGoal({ ...at.goal, street: route.destination }) : null);
  if (goal) route.goal = goal;
}

/**
 * I355: the vendor or Shrine is on the street you are on already: the card leads to it all the same. Another
 * route under way is left alone.
 */
function goalHere(engine, opts = {}) {
  const here = engine.streetTsid || '';
  if (!here || offWorld(engine) || (state.route && !state.route.arrivedAt)) return { ok: false };
  const now = Date.now();
  const route = { destination: here, path: null, source: 'player', quest: '', setAt: now, arrivedAt: now };
  applyGoal(route, opts);
  if (!findGoal(route.goal, engine.interactables)) return { ok: false };
  state = { ...state, route, lastCleared: '' };
  engine.setData?.('routeLast', 'set:here');
  engine.save?.();
  refresh(engine);
  return { ok: true, route };
}

/** #1911: what would do for a goal: the kinds of vendor (vendor-finder-feature), or the Giant's Shrines (game.js). */
function goalKinds(engine, goal) {
  if (goal.kind === 'shrine') return [{ key: goal.keys[0], label: goal.label, streets: engine.shrineStreets?.(goal.keys[0]) || [] }];
  return engine.query?.('routeGoalKinds', goal, engine) || [];
}

/**
 * #1911 (ours, Austin 2026-12-27: "offers to update to shortest new route"): a route to the nearest vendor or
 * Shrine keeps its street when you teleport; when another one is now fewer streets away than what is left,
 * the card offers it. Never for a route of several stops, or once you are there.
 */
function findNearer(engine) {
  const r = state.route;
  const goal = goalOf(r);
  const graph = roads(engine);
  if (!goal || goal.met || r.arrivedAt || !graph || routeStops(r).length > 1 || offWorld(engine) || underground(engine)) return null;
  const from = engine.streetTsid || '';
  const streets = [...new Set(goalKinds(engine, goal).flatMap((k) => k.streets))].sort();
  const offer = (street, hops) => ({ from, was: r.destination, street, hops });
  if (streets.some((t) => sameStreet(t, from))) return offer(from, 0);
  if (!streets.length) return null;
  const path = routeOnFoot(graph, routeStreet(engine), streets, { rides: ridesFor(engine, r.source), oneWay, startCut: cutHere(engine) }, onFootFor(engine, effectiveRoutePref(r)));
  if (!path) return null;
  const step = currentStep(engine);
  const left = step.status === 'on' ? step.remaining.length - 1 : Infinity;
  return path.length - 1 < left ? offer(path[path.length - 1], path.length - 1) : null;
}

/** The offer while it still holds: the same street and the same route it was worked out for. */
const nearerNow = (engine) => (nearer && state.route && !state.route.arrivedAt && nearer.was === state.route.destination && nearer.from === engine.streetTsid && routeStops(state.route).length < 2 ? nearer : null);

/** The card's Go there instead. */
function takeNearer(engine) {
  const o = nearerNow(engine);
  const r = state.route;
  const next = o ? goalElsewhere(goalOf(r), r.findNote, goalKinds(engine, goalOf(r)), o.street) : null;
  if (!next) return { ok: false };
  const goalAt = () => next;
  if (o.hops) return setRoute(engine, { to: o.street, source: r.source, prefer: r.prefer, goalAt });
  const was = state;
  state = { ...state, route: null };
  const res = goalHere(engine, { goalAt });
  if (!res.ok) state = was;
  return res;
}

function replanCurrentLeg(engine, extraOpts = {}) {
  const r = state.route;
  if (!r) return { ok: false };
  const stops = routeStops(r);
  return setRoute(engine, {
    to: r.destination,
    source: r.source,
    quest: r.quest,
    prefer: 'prefer' in extraOpts ? extraOpts.prefer : r.prefer,
    findNote: r.findNote,
    goal: r.goal,
    _preserveMulti: stops.length > 1
      ? { stops, stopIndex: routeStopIndex(r), stopNotes: r.stopNotes, routeName: r.routeName }
      : (r.routeName ? { routeName: r.routeName } : null),
  });
}

function addStop(engine, opts = {}) {
  const planOpts = planOptionsFor(engine, opts);
  const res = addRouteStop(state, roads(engine) || {}, Number.isInteger(opts.at) ? { ...planOpts, at: opts.at, offWorld: offWorld(engine) || underground(engine) } : planOpts);
  engine.setData?.('routeLast', res.ok ? `add-stop:${res.stopCount}` : res.error);
  if (!res.ok) return res;
  state = res.state;
  engine.save?.();
  refresh(engine);
  redrawOpenMap(engine);
  return res;
}

function setStops(engine, stopsList, opts = {}) {
  const planOpts = planOptionsFor(engine, opts);
  const res = setRouteStops(state, roads(engine) || {}, stopsList, planOpts);
  engine.setData?.('routeLast', res.ok ? `set-stops:${res.stopCount}` : res.error);
  if (!res.ok) return res;
  state = res.state;
  engine.save?.();
  refresh(engine);
  redrawOpenMap(engine);
  return res;
}

function removeStop(engine, index) {
  const planOpts = planOptionsFor(engine, { prefer: state.route?.prefer });
  const res = removeRouteStop(state, roads(engine) || {}, index, {
    ...planOpts,
    offWorld: offWorld(engine) || underground(engine),
  });
  if (!res.ok) return res;
  state = res.state;
  engine.save?.();
  refresh(engine);
  redrawOpenMap(engine);
  return res;
}

function moveStop(engine, fromIndex, toIndex) {
  const planOpts = planOptionsFor(engine, { prefer: state.route?.prefer });
  const res = moveRouteStop(state, roads(engine) || {}, fromIndex, toIndex, {
    ...planOpts,
    offWorld: offWorld(engine) || underground(engine),
  });
  if (!res.ok) return res;
  state = res.state;
  engine.save?.();
  refresh(engine);
  redrawOpenMap(engine);
  return res;
}

function getSavedRoutes(engine) {
  return cleanSavedRoutes(savedRoutes, { validStreet: (t) => validKnownStreet(engine, t) });
}

/** Keep a new saved-route list in the character save. */
function storeSavedRoutes(engine, list) {
  savedRoutes = cleanSavedRoutes(list);
  engine.save?.();
  return savedRoutes.map((r) => ({ ...r, stops: [...r.stops] }));
}

function saveCurrentOrGivenRoute(engine, opts = {}) {
  const stops = Array.isArray(opts.stops) && opts.stops.length ? opts.stops : routeStops(state.route);
  const list = getSavedRoutes(engine);
  const res = upsertSavedRoute(
    list,
    { id: opts.id, name: opts.name ?? state.route?.routeName ?? '', stops },
    { validStreet: (t) => validKnownStreet(engine, t) },
  );
  if (!res.ok) return res;
  const saved = storeSavedRoutes(engine, res.routes);
  if (state.route && !opts.stops && res.route?.name) {
    state = { ...state, route: { ...state.route, routeName: res.route.name } };
    engine.save?.();
    refresh(engine);
  }
  redrawOpenMap(engine);
  return { ...res, routes: saved };
}

function loadSavedById(engine, id) {
  const found = getSavedRoutes(engine).find((r) => r.id === id);
  if (!found) return { ok: false, error: ROUTE_TEXT.notFound };
  return setStops(engine, found.stops, { name: found.name, source: 'player' });
}

function deleteSavedById(engine, id) {
  const list = getSavedRoutes(engine);
  const res = deleteSavedRoute(list, id);
  if (!res.deleted) return res;
  const saved = storeSavedRoutes(engine, res.routes);
  redrawOpenMap(engine);
  return { ...res, routes: saved };
}

function shareRouteData(engine, opts = {}) {
  let stops = [];
  let name = '';
  if (opts?.id) {
    const found = getSavedRoutes(engine).find((r) => r.id === opts.id);
    if (!found) return { ok: false, error: ROUTE_TEXT.notFound };
    stops = found.stops;
    name = found.name;
  } else {
    stops = routeStops(state.route);
    name = state.route?.routeName || '';
  }
  if (!stops.length) return { ok: false, error: ROUTE_TEXT.saveNeedRoute };
  const code = encodeRouteShare({ stops, name }, { validStreet: (t) => validKnownStreet(engine, t) });
  if (!code) return { ok: false, error: ROUTE_TEXT.saveNeedRoute };
  let url = '';
  try {
    if (globalThis.location?.origin && globalThis.location?.pathname) {
      url = encodeRouteShare({ stops, name }, {
        baseUrl: `${globalThis.location.origin}${globalThis.location.pathname}`,
        validStreet: (t) => validKnownStreet(engine, t),
      });
    }
  } catch { /* ignore */ }
  // I1371: what Share copies: a link for chat, its name in plain words (js/chat-game-links.js).
  const known = stops.filter((t) => namedPlace(t, engine));
  const link = routeChatLink(known, name || endsName(known, engine))?.markup || '';
  return { ok: true, code, url, link, stops, name };
}

/** "Estevan Hummock to Gregarious Grange": a route with no name of its own. */
function endsName(stops, engine) {
  const ends = [stops[0], stops.at(-1)].map((t) => namedPlace(t, engine)?.label || '');
  return ends[0] ? ROUTE_CARD_TEXT.between(...ends) : '';
}

/** Share: the route's link on the clipboard, or its words in the toast where the clipboard is shut. */
function shareRoute(engine, opts = {}) {
  const shared = shareRouteData(engine, opts);
  if (!shared.ok) {
    engine.toast?.(shared.error || 'Could not share route.', 2600);
    return;
  }
  const words = shared.link || shared.code;
  copyShareText(words).then((copied) => {
    engine.toast?.(copied ? ROUTE_TEXT.shared : `Share code: ${words}`, 3400);
  });
}

/** Who said the line a link stands in, as the line names them ('You' for your own), or ''. */
function sharerOf(link) {
  const who = link?.closest?.('.social-msg, li')?.firstElementChild;
  return who && !who.contains(link) && /^(?:B|STRONG)$/.test(who.tagName) ? String(who.textContent || '').replace(/:\s*$/, '').trim().slice(0, 40) : '';
}

/**
 * I1371: the card of a route another player shared: only streets everybody finds on the Map, by the game's names. Your own
 * route stays until Start route. True when it opened.
 */
function openSharedRoute(engine, { stops = [], name = '', link = null, keys = false } = {}) {
  const known = stops.map((t) => namedPlace(t, engine)).filter(Boolean);
  if (!known.length) {
    engine.toast?.(ROUTE_TEXT.importNoValidStops, 3200);
    return false;
  }
  const tsids = known.map((p) => p.tsid);
  const say = (words) => {
    engine.toast?.(words, 3400);
    engine.pushActivity?.(words);
  };
  const title = cleanRouteName(name);
  openRouteCard({
    name: title,
    by: sharerOf(link),
    stops: known,
    replaces: Boolean(state.route && !state.route.arrivedAt),
    link,
    keys,
    onStart: () => {
      loadGraph().then(() => {
        const res = setStops(engine, tsids, { name: title || endsName(tsids, engine), source: 'player' });
        if (!res.ok) engine.toast?.(res.error || ROUTE_TEXT.importInvalid, res.gated ? 6000 : 3200);
        else say(`Route started: ${res.route?.routeName || title} (${res.stopCount} ${res.stopCount === 1 ? 'stop' : 'stops'}).`);
      });
    },
    onSave: () => {
      const res = saveCurrentOrGivenRoute(engine, { name: title || endsName(tsids, engine), stops: tsids });
      if (res.ok) say(ROUTE_TEXT.kept(res.route.name));
      else engine.toast?.(res.error || ROUTE_TEXT.importInvalid, 3400);
      return Boolean(res.ok);
    },
  });
  return true;
}

async function copyShareText(text) {
  try {
    if (globalThis.navigator?.clipboard?.writeText) {
      await globalThis.navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fallback below */ }
  try {
    if (typeof document !== 'undefined') {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand?.('copy');
      ta.remove();
      return Boolean(ok);
    }
  } catch { /* ignore */ }
  return false;
}

function importRouteFromText(engine, opts = {}) {
  const decoded = decodeRouteShare(opts.input || '', { validStreet: (t) => validKnownStreet(engine, t) });
  if (!decoded.ok) return decoded;
  const routeName = String(opts.name || decoded.name || '').trim();
  const res = setStops(engine, decoded.stops, { name: routeName, source: 'player' });
  if (!res.ok) return { ...res, decoded };
  let savedRoute = null;
  if (opts.save) {
    const saved = saveCurrentOrGivenRoute(engine, { name: routeName || `Imported (${decoded.stops.length} stops)`, stops: decoded.stops });
    if (saved.ok) savedRoute = saved.route;
  }
  return {
    ...res,
    decoded,
    savedRoute,
    invalidCount: decoded.invalidCount,
    trimmedCount: decoded.trimmedCount,
  };
}

/** #584: at home, the street the way out leads to (homeContext wayOut), or '' anywhere else. */
function homeDoorStreet(engine) {
  const home = engine.homeContext?.();
  if (!home?.inHome) return '';
  const tsid = String(home.wayOut?.tsid || home.returnLocation?.tsid || '');
  return tsid && graphKey(roads(engine) || {}, tsid) ? tsid : '';
}

/** The streets the street index puts in a region. */
function hubStreets(hubId) {
  const id = String(hubId || '');
  if (!id) return [];
  return Object.entries(STREET_INDEX.streets || {}).filter(([, m]) => String(m?.hubId || '') === id).map(([t]) => t);
}

/**
 * Check 2026-11-25 (R11, Xalanga): the way into region `hubId` from where a route would start
 * (map-routes.js regionWayIn), or null (you are there, its map shows every way in, off the map,
 * or the roads are still loading).
 */
function wayInto(engine, hubId) {
  const graph = roads(engine);
  if (!graph) {
    loadGraph();
    return null;
  }
  const door = homeDoorStreet(engine);
  if (!door && offWorld(engine)) return null;
  const from = door || routeStreet(engine);
  const ask = (by, avoid = null) => regionWayIn(graph, { from, hubId, streets: hubStreets(hubId), hubOf, rides: by, oneWay, startCut: door ? null : cutHere(engine), avoid });
  // #1190: Streets only names the way in on foot when there is one, as a route there would go.
  const foot = onFootFor(engine);
  const walked = foot ? ask(null, foot.avoid) : null;
  const way = walked?.entry && !walked.doors ? walked : ask(ridesFor(engine, 'player'));
  // R24: when only the subway gets in and the gate would turn you back, the way in is still the
  // subway (Groddle Heights from Groddle Forest Junction): Show the way then says what the gate needs.
  // Austin 2026-11-25: the same when only a locked door you hold no key for gets in (way.doors):
  // the subway's way is named first, and Show the way says what either needs.
  if ((way?.noRoad || way?.doors) && refusedRides(engine, 'player')) {
    const byTrain = ask(rides);
    if (byTrain?.entry && !byTrain.doors) return { ...byTrain, gated: true };
  }
  return way?.doors ? { ...way, gated: true } : way;
}

/** The Map card's words for a way in: "The way in: Hazy Gate 3, from Yellow Yawning (Moshi Moshi Oshilatis)." */
function wayInLine(engine, way) {
  if (!way?.before) return `${ROUTE_TEXT.wayIn}${label(way?.entry)}.`;
  const ride = isRide(roads(engine), rides, way.before, way.entry);
  const where = `${label(way.before)}${hubName(way.before) ? ` (${hubName(way.before)})` : ''}`;
  const line = `${ROUTE_TEXT.wayIn}${label(way.entry)}, ${ride ? 'by subway from' : 'from'} ${where}.`;
  // Austin 2026-11-25: a way in you may not take yet (the gate or a locked door) says so.
  return way.gated ? `${line} ${ROUTE_TEXT.wayInGated}` : line;
}

/** G774: where a route to the nearest of `opts.to` would end and how many streets away, without setting it. */
function findNearest(engine, opts = {}) {
  const graph = roads(engine);
  if (!graph) {
    loadGraph();
    return { unknown: true };
  }
  if (offWorld(engine) || engine.homeContext?.().inHome) return { unknown: true };
  const path = routeOnFoot(graph, routeStreet(engine), opts.to, { rides: ridesFor(engine, 'player'), oneWay, startCut: cutHere(engine) }, onFootFor(engine));
  return path ? { destination: path[path.length - 1], hops: path.length - 1 } : null;
}

/** #2207: online, street-jobs knows the real closed roads only after the first msg:project_world. */
const roadsReady = (engine) => engine?.query?.('roadsKnown', engine) !== false;

/**
 * R24: plan the route again when the gate's answer changes: Your Papers came (or the dubious buff
 * went), so it may ride now; or the gate shut, so a route that rides plans again on foot, and when
 * only the subway gets there the Map says so and the route goes. A route saved before this rule
 * that rides without papers is planned again on load.
 */
function checkGate(engine) {
  if (!streetGraphLoaded() || !roadsReady(engine)) return;
  const gate = gateFor(engine)?.code || '';
  if (gate === lastGate) return;
  const was = lastGate;
  lastGate = gate;
  const r = state.route;
  if (!r || r.arrivedAt || NO_RIDE_SOURCES.includes(r.source)) return;
  const path = r.path || [];
  const graph = roads(engine) || {};
  const again = gate ? path.some((t, i) => i > 0 && isRide(graph, rides, path[i - 1], t)) : was !== null;
  if (!again) return;
  const res = replanCurrentLeg(engine);
  engine.setData?.('routeGate', `${gate || 'open'}:${res.ok ? 'replanned' : res.subway ? 'subway-only' : 'kept'}`);
  if (res.ok || !res.subway) return;
  engine.toast?.(res.error, 6000);
  dropRoute(engine, { reason: 'subway-refused' });
}

/**
 * #1190: Routes changed in Settings (js/route-pref.js): a route under way is planned again from where
 * you are the new way (its destination, owner and quest kept), and the choice is saved.
 */
function replanForPref(engine) {
  if (!engine.started) return;
  const r = state.route;
  if (r && !r.arrivedAt && streetGraphLoaded()) {
    const res = replanCurrentLeg(engine, { prefer: '' });
    engine.setData?.('routePrefReplan', res.ok ? 'replanned' : 'kept');
    if (res.ok) return;
  }
  engine.save?.();
  refresh(engine);
}
/**
 * #1249 (I477, Austin 2026-12-14): switch the routing method for this individual route only,
 * leaving the player's Settings default (routePref) unchanged.
 */
function setActiveRoutePref(engine, next) {
  const r = state.route;
  if (!r || r.arrivedAt) return { ok: false };
  const pref = parseRoutePref(next);
  if (effectiveRoutePref(r) === pref) return { ok: true, unchanged: true };
  const own = pref === routePref.get() ? '' : pref;
  if (streetGraphLoaded()) {
    const res = replanCurrentLeg(engine, { prefer: own });
    if (res.ok) return res;
  }
  const updated = { ...r };
  if (own) updated.prefer = own;
  else delete updated.prefer;
  state = { ...state, route: updated };
  engine.save?.();
  refresh(engine);
  redrawOpenMap(engine);
  return { ok: true, route: updated };
}
routePref.onChange((_pref, why) => {
  if (why === 'set' && engineRef) replanForPref(engineRef);
});

/** A route set or cleared while the Map is open: draw it again. */
function redrawOpenMap(engine) {
  if (typeof document === 'undefined') return;
  const panel = document.getElementById('map-panel');
  if (panel && !panel.hidden) engine.openMap?.();
}

function dropRoute(engine, opts = {}) {
  const res = clearRoute(state, opts);
  if (!res.cleared) return res;
  state = res.state;
  engine.save?.();
  refresh(engine);
  redrawOpenMap(engine);
  return res;
}

/* ------------------------------------------------------------ signpost glow */

function clearHighlight() {
  if (highlight?.rims) highlight.dropRims?.(highlight.rims);
  for (const glow of highlight?.glows || (highlight?.glow ? [highlight.glow] : [])) {
    if (!glow || glow.destroyed) continue;
    glow.parent?.removeChild(glow);
    glow.destroy({ children: true });
  }
  if (highlight?.bakedTex && !highlight.bakedTex.destroyed) highlight.bakedTex.destroy(true);
  if (highlight?.bakedTextures) {
    for (const tex of highlight.bakedTextures) if (tex && !tex.destroyed) tex.destroy(true);
  }
  highlight = null;
}

/** I355: the vendor or Shrine this route was set for, on the street it ends on and not stood beside yet, or null. */
function goalTarget(engine, step) {
  const goal = step?.status === 'arrived' && !offWorld(engine) ? goalOf(state.route) : null;
  return goal && !goal.met ? findGoal(goal, engine.interactables, engine.player) : null;
}

/** The goal's glow: the hover rim's own shape (game.js thingRims) in the route's colour, thicker and soft. */
const GOAL_RIM = Object.freeze({ color: ROUTE_COLOR, thickness: 5, blur: 3 });

function placeGoal(engine, target) {
  const sprite = target.sprite;
  if (highlight?.kind === 'goal' && highlight.view === sprite && !sprite.destroyed) return;
  clearHighlight();
  highlight = {
    kind: 'goal', view: sprite, glow: null, key: `goal:${engine.streetTsid}:${target.classId}`, target,
    rims: engine.thingRims?.make?.(target, GOAL_RIM) || [], dropRims: engine.thingRims?.drop, x: sprite.x, y: sprite.y - 60,
  };
}

/** Each frame: the glow and the arrow follow the vendor, and standing beside it is the arrival. */
function followGoal(engine) {
  if (highlight?.kind !== 'goal') return;
  const { view, target } = highlight;
  const gone = view.destroyed || target.sprite !== view || !(engine.interactables || []).includes(target);
  if (gone) {
    clearHighlight();
    refresh(engine);
    return;
  }
  highlight.x = view.x;
  highlight.y = view.y - 60;
  if (engine.thingRims?.stale?.(highlight.rims, target)) {
    engine.thingRims.drop(highlight.rims);
    highlight.rims = engine.thingRims.make(target, GOAL_RIM) || [];
  }
  for (const rim of highlight.rims) if (!rim.destroyed) rim.syncOutlineTexture?.();
  if (!besideGoal(view, engine.player)) return;
  if (state.route?.goal) state = { ...state, route: { ...state.route, goal: { ...state.route.goal, met: true } } };
  if (walk?.kind === 'goal') stopWalk(engine, 'arrived');
  engine.save?.();
  refresh(engine);
}

/** The door targets on this street (features/doors-feature.js registers them as street_door). */
function doorTargets(engine) {
  return (engine.interactables || []).filter((t) => t?.classId === 'street_door' && t.door && t.sprite && !t.sprite.destroyed);
}

/**
 * Glow what leads to `next`: a signpost board first, a door second
 * (TSFrontController.startLocationPath 1789-1799: loc_path_signpost, else loc_path_door).
 */
function placeHighlight(engine, next) {
  const key = next ? `${engine.streetTsid}>${next}` : '';
  if (highlight && highlight.key === key && (highlight.glow ? !highlight.glow.destroyed : highlight.view && !highlight.view.destroyed)) return;
  clearHighlight();
  if (!next) return;
  // A way on that is neither post nor door (Shim Shiri's Light Beams: the posts there hang from the ceiling).
  if (placeTransportGlow(engine, next, key)) return;
  if (underground(engine)) {
    placeSubwayGlow(engine, next, key);
    return;
  }
  if (isRide(roads(engine), ridesNow(engine), routeStreet(engine), next) && placeSubwayGlow(engine, next, key)) return;
  if (placeSignGlow(engine, next, key)) return;
  placeDoorGlow(engine, next, key);
}

/**
 * Things a feature registers with `routeTo` (the street label or tsid they take you to) and
 * `routeVerb` (the verb that does it): Shim Shiri's six Light Beams (puzzles-feature, items/light_beam.js
 * beam_up "Travel to " + dest). The GPS lights the beam and the arrow walks there and beams up.
 */
function transportTargets(engine) {
  return (engine.interactables || []).filter((t) => t?.routeTo && t.sprite && !t.sprite.destroyed);
}
function placeTransportGlow(engine, next, key) {
  const target = transportTargets(engine).find((t) => sameStreet(t.routeTo, next) || t.routeTo === label(next));
  return target ? glowTarget(engine, key, target, 'transport', target.routeVerb || '') : false;
}
/**
 * A subway hop: on the surface street its entrance (the door into the station), in the station A Red
 * Button (subway-feature's gate: a ticket on either line), in the train nothing (the stop prompt says
 * "This stop is X. Get off train?"). Off at the route's stop, the station's stairs up to its street.
 */
function placeSubwayGlow(engine, next, key) {
  if (isCarTsid(engine.streetTsid)) return false;
  if (stationByTsid(engine.streetTsid)) {
    if (!isRide(roads(engine), ridesNow(engine), routeStreet(engine), next)) {
      const stairs = doorTargets(engine).find((t) => sameStreet(t.door?.connect?.street, routeStreet(engine)));
      return stairs ? glowTarget(engine, key, stairs, 'door', 'enter') : false;
    }
    const gate = (engine.interactables || []).find((t) => t?.classId === 'subway_gate' && t.sprite && !t.sprite.destroyed);
    return gate ? glowTarget(engine, key, gate, 'transport', 'push') : false;
  }
  const entrance = doorTargets(engine).find((t) => STATION_STREETS.has(t.door?.connect?.street));
  return entrance ? glowTarget(engine, key, entrance, 'door', 'enter') : false;
}
function glowTarget(engine, key, target, kind, verb) {
  const { PIXI } = engine;
  const sprite = target.sprite;
  const door = target.door || null;
  const w = Math.max(24, Number(door?.w) || Math.abs(Number(sprite.width)) || 60);
  const h = Math.max(40, Number(door?.h) || Math.abs(Number(sprite.height)) || 110);
  // #509: a target mounted on another thing (A Red Button at the edge of the subway's gate box) is
  // still where the GPS arrow walks you, with no halo: the halo spilled off the box onto the floor.
  if (target.glowNone) {
    highlight = { kind, view: sprite, glow: null, key, target, door, verb, x: sprite.x, y: sprite.y - h / 2, w, h };
    engine.setData?.('routeGlowNone', String(target.classId || ''));
    return true;
  }
  const glow = doorEdgeGlow(PIXI, sprite, w, h);
  glow.x = sprite.x;
  glow.y = sprite.y;
  glow.zIndex = (Number(sprite.zIndex) || 3) - 0.5;
  const layer = sprite.parent === engine.entityLayer ? routeGlowLayer(engine) : null;
  (layer || sprite.parent || engine.entityLayer).addChild(glow);
  highlight = { kind, view: sprite, glow, key, target, door, verb, x: sprite.x, y: sprite.y - h / 2, w, h, bakedTex: null, bakedKey: null };
  if (kind === 'door') syncDoorGlow(highlight, engine);
  return true;
}

/** The unfiltered container the door glow sits in (G200, routeGlowLayer). */
let glowLayer = null;

/**
 * G200: entityLayer carries the street's middleground colour matrix (game.js
 * enterStreet sets bgLayer.middlegroundMatrix on it, street-render.js
 * glitchLayerMatrix), so a glow drawn there took the street's colour: on
 * Naraka's red the 0xf0f258 halo round the Hell Bar door read orange. The
 * glow goes in its own unfiltered container in the world instead, directly
 * under entityLayer: above every street layer, below the door art and the
 * rest of the entity plane, so the art still covers its middle and only the
 * halo shows. Signpost glows need nothing: signposts sit in the street root,
 * outside the tinted layers. Null when entityLayer has no parent (tests):
 * the glow then goes beside the door art, as before.
 */
function routeGlowLayer(engine) {
  const ents = engine.entityLayer;
  const world = ents?.parent;
  const { PIXI } = engine;
  if (!world || !PIXI?.Container || typeof world.getChildIndex !== 'function') return null;
  if (!glowLayer || glowLayer.destroyed) {
    glowLayer = new PIXI.Container();
    glowLayer.label = 'route-glow-layer';
    glowLayer.eventMode = 'none';
  }
  if (glowLayer.parent !== world || world.getChildIndex(glowLayer) !== world.getChildIndex(ents) - 1) {
    glowLayer.parent?.removeChild(glowLayer);
    world.addChildAt(glowLayer, world.getChildIndex(ents));
  }
  // Same space as the door art: entityLayer sits at the world origin, but follow it if it moves.
  glowLayer.x = Number(ents.x) || 0;
  glowLayer.y = Number(ents.y) || 0;
  return glowLayer;
}

/** The door glow's reach past the art's edge, in world px (G198). */
const DOOR_GLOW_PAD = 7;
const DOOR_GLOW_BLUR = 6;
/**
 * G200: alpha gain after the blur. Out of the tint, the blurred halo's own
 * alpha (about 0.3 a few px out) over Naraka's dark red read olive, not the
 * route colour; the street tint had been brightening it. Colour unchanged.
 */
const DOOR_GLOW_GAIN = 1.75;

const SIGN_GLOW_BLUR = 8;

function canBakeGlow(PIXI, renderer) {
  if (!PIXI || !renderer || typeof renderer.generateTexture !== 'function' || typeof PIXI.Container !== 'function' || !PIXI.Rectangle || !PIXI.Sprite) return false;
  if (PIXI.RendererType?.CANVAS != null && renderer.type === PIXI.RendererType.CANVAS) return false;
  return true;
}

function buildDoorGlowFilters(PIXI) {
  const flat = new PIXI.ColorMatrixFilter();
  const c = [(ROUTE_COLOR >> 16) & 255, (ROUTE_COLOR >> 8) & 255, ROUTE_COLOR & 255].map((v) => v / 255);
  // Every pixel the route colour, alpha kept (Pixi's offsets are 0-1, street-render.js 401).
  flat.matrix = [0, 0, 0, 0, c[0], 0, 0, 0, 0, c[1], 0, 0, 0, 0, c[2], 0, 0, 0, 1, 0];
  const gain = new PIXI.ColorMatrixFilter();
  gain.matrix = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, DOOR_GLOW_GAIN, 0];
  return [flat, new PIXI.BlurFilter({ strength: DOOR_GLOW_BLUR, quality: 3 }), gain];
}

/**
 * Bake the 3-filter static door glow (flat colour + blur + alpha gain) once into a single
 * RenderTexture so rendering the pulsing door halo uses 1 batched sprite draw and 0 live FBO passes.
 * Returns { texture, anchorX, anchorY, fx, fy, fw, fh } or null if the sprite texture is not ready.
 */
export function bakeDoorGlowTexture(PIXI, renderer, view, gsx, gsy) {
  if (!canBakeGlow(PIXI, renderer) || !PIXI.ColorMatrixFilter || !PIXI.BlurFilter || !view?.texture) return null;
  const tex = view.texture;
  const tw = Number(tex.width) || 0;
  const th = Number(tex.height) || 0;
  if (!(tw > 1 && th > 1)) return null;
  if (tex.source && 'pixelWidth' in tex.source && !(Number(tex.source.pixelWidth) > 1)) return null;
  const ax = view.anchor?.x ?? 0.5;
  const ay = view.anchor?.y ?? 1;
  const bw = tw * Math.abs(gsx);
  const bh = th * Math.abs(gsy);
  if (!(bw > 0 && bh > 0)) return null;
  const left = gsx >= 0 ? -ax * bw : -(1 - ax) * bw;
  const right = left + bw;
  const top = gsy >= 0 ? -ay * bh : -(1 - ay) * bh;
  const bottom = top + bh;
  const pad = Math.ceil(DOOR_GLOW_BLUR * 4);
  const fx = Math.floor(left - pad);
  const fy = Math.floor(top - pad);
  const fw = Math.ceil(right + pad) - fx;
  const fh = Math.ceil(bottom + pad) - fy;
  const holder = new PIXI.Sprite(tex);
  holder.anchor?.set?.(ax, ay);
  holder.scale?.set?.(gsx, gsy);
  let stage = null;
  try {
    holder.filters = buildDoorGlowFilters(PIXI);
    // Pixi 8's generateTexture passes transform: translate(-frame.x, -frame.y) to the root target,
    // overriding the root's localTransform (ignoring scale/flip). Wrap holder in an unscaled Container
    // so holder.scale (e.g. 0.5 for 2x decos, -0.5 when flipped) and filters apply (#1477, #1478).
    const root = new PIXI.Container();
    root.addChild(holder);
    stage = root;
    const resolution = Math.min(2, Number(renderer.resolution) > 0 ? Number(renderer.resolution) : 1);
    const texture = renderer.generateTexture({
      target: stage,
      frame: new PIXI.Rectangle(fx, fy, fw, fh),
      resolution,
    });
    if (!texture) return null;
    return { texture, anchorX: -fx / fw, anchorY: -fy / fh, fx, fy, fw, fh };
  } catch {
    return null;
  } finally {
    holder.filters = null;
    if (stage) stage.destroy?.({ children: true });
    else holder.destroy?.();
  }
}

/**
 * Bake one static signpost arm glow (blurred rounded rect) once into a RenderTexture so glowing
 * signposts draw with 0 live BlurFilter FBO passes per frame.
 */
export function bakeSignArmGlowTexture(PIXI, renderer, hit, scale = 1) {
  if (!canBakeGlow(PIXI, renderer) || !PIXI.Graphics || !PIXI.BlurFilter) return null;
  const rx = hit.x - 7;
  const ry = hit.y - 6;
  const rw = hit.width + 14;
  const rh = hit.height + 12;
  if (!(rw > 0 && rh > 0)) return null;
  const pad = Math.ceil(SIGN_GLOW_BLUR * 4);
  const fx = Math.floor(rx - pad);
  const fy = Math.floor(ry - pad);
  const fw = Math.ceil(rx + rw + pad) - fx;
  const fh = Math.ceil(ry + rh + pad) - fy;
  const arm = new PIXI.Graphics();
  arm.roundRect(rx, ry, rw, rh, 8).fill({ color: ROUTE_COLOR, alpha: 1 });
  arm.filters = [new PIXI.BlurFilter({ strength: SIGN_GLOW_BLUR, quality: 3 })];
  try {
    const baseRes = Number(renderer.resolution) > 0 ? Number(renderer.resolution) : 1;
    const resolution = Math.min(2, baseRes * Math.max(1, Number(scale) || 1));
    const texture = renderer.generateTexture({
      target: arm,
      frame: new PIXI.Rectangle(fx, fy, fw, fh),
      resolution,
    });
    if (!texture) return null;
    return { texture, anchorX: -fx / fw, anchorY: -fy / fh, fx, fy, fw, fh };
  } catch {
    return null;
  } finally {
    arm.filters = null;
    arm.destroy?.();
  }
}

/**
 * G198: the door glows along its own edges. Before, a filled 0xf0f258 box the
 * size of the door rect sat behind it, and the Hell Bar's storefront door
 * (door_asset_hell_bar_entrance_01a, 350x298) turned into a yellow block.
 * Now a copy of the door art, flat 0xf0f258 (ColorMatrixFilter) and blurred,
 * sits just behind it a few px larger, so only a halo round the art shows.
 * Without a texture (a fake in tests) it is a thin outline the size of the art.
 */
function doorEdgeGlow(PIXI, sprite, w, h) {
  if (PIXI.Sprite && PIXI.ColorMatrixFilter && sprite.texture) {
    const glow = new PIXI.Sprite(sprite.texture);
    glow.label = 'route-door-glow';
    glow.anchor?.set?.(sprite.anchor?.x ?? 0.5, sprite.anchor?.y ?? 1);
    glow.filters = buildDoorGlowFilters(PIXI);
    return glow;
  }
  const glow = new PIXI.Graphics();
  glow.label = 'route-door-glow';
  glow.roundRect(-w / 2 - 3, -h - 3, w + 6, h + 6, 8).stroke({ color: ROUTE_COLOR, width: 4, alpha: 0.9 });
  return glow;
}

/** Keep the art-shaped glow on the door: doors-feature sizes the art once its texture loads (applyRect). */
function syncDoorGlow(hl, engine = null) {
  const { glow, view } = hl || {};
  if (!glow || glow.destroyed || !view || view.destroyed || !glow.texture) return;
  const w = Math.abs(Number(view.width)) || 1;
  const h = Math.abs(Number(view.height)) || 1;
  const sx = Number(view.scale?.x) || 1;
  const sy = Number(view.scale?.y) || 1;
  const gsx = sx * (1 + (2 * DOOR_GLOW_PAD) / w);
  const gsy = sy * (1 + DOOR_GLOW_PAD / h);
  glow.rotation = view.rotation || 0;
  glow.x = view.x;
  glow.y = view.y + DOOR_GLOW_PAD * 0.25;
  const renderer = engine?.renderer;
  const PIXI = engine?.PIXI;
  if (canBakeGlow(PIXI, renderer) && view.texture) {
    const tex = view.texture;
    const tw = Number(tex.width) || 0;
    const th = Number(tex.height) || 0;
    const uid = tex.source?.uid ?? '';
    const key = `${uid}:${Math.round(tw)}x${Math.round(th)}:${gsx.toFixed(4)}:${gsy.toFixed(4)}:${view.anchor?.x ?? 0.5}:${view.anchor?.y ?? 1}`;
    if (hl.bakedKey !== key) {
      const baked = bakeDoorGlowTexture(PIXI, renderer, view, gsx, gsy);
      if (baked) {
        const prev = hl.bakedTex;
        hl.bakedTex = baked.texture;
        hl.bakedKey = key;
        glow.texture = baked.texture;
        glow.filters = null;
        glow.anchor?.set?.(baked.anchorX, baked.anchorY);
        glow.scale?.set?.(1, 1);
        if (prev && prev !== baked.texture && !prev.destroyed) prev.destroy(true);
        return;
      }
    } else if (hl.bakedTex) {
      glow.scale?.set?.(1, 1);
      return;
    }
  }
  glow.scale?.set?.(gsx, gsy);
}

function placeDoorGlow(engine, next, key) {
  const targets = doorTargets(engine);
  const at = doorToward(targets.map((t) => t.door), next);
  if (at < 0) return false;
  const target = targets[at];
  const { PIXI } = engine;
  const sprite = target.sprite;
  const door = target.door;
  // The door's art as drawn (doors-feature applyRect: door.w x door.h).
  const w = Math.max(24, Number(door.w) || Math.abs(Number(sprite.width)) || 60);
  const h = Math.max(40, Number(door.h) || Math.abs(Number(sprite.height)) || 110);
  const glow = doorEdgeGlow(PIXI, sprite, w, h);
  glow.x = sprite.x;
  glow.y = sprite.y;
  // Just behind the door art (doors-feature DOOR_Z 3): under the whole entity plane, untinted (G200),
  // or beside the art when there is no world to hold the layer.
  glow.zIndex = (Number(sprite.zIndex) || 3) - 0.5;
  const layer = sprite.parent === engine.entityLayer ? routeGlowLayer(engine) : null;
  (layer || sprite.parent || engine.entityLayer).addChild(glow);
  engine.setData?.('routeGlowLayer', layer ? 'untinted' : 'with-door');
  highlight = { kind: 'door', view: sprite, glow, key, target, door, x: sprite.x, y: sprite.y - h / 2, w, h, bakedTex: null, bakedKey: null };
  syncDoorGlow(highlight, engine);
  engine.setData?.('routeDoorGlow', `${glow.texture ? 'edge' : 'outline'}:${Math.round(w)}x${Math.round(h)}`);
  return true;
}

/**
 * Every signpost arm on the street that leads to `next` glows (report 96: Larceny Ladder has two
 * posts with an arm to Alpine Vista, and only the lower one lit). 15 streets have two posts to the
 * same neighbour (Groddle Heights and Northwest Passage); none is a one-way street
 * (one-way-roads.json), and the router decides by street, so every such arm is one the route can
 * use. The client's loc_path_signpost walked to the first post in the street's list that links
 * there (MiddleGroundLayer.as 191-201 getSignpostThatLinksToLocTsid, TSFrontController.as
 * 1790-1792), whatever floor you were on. #516: on those 15 streets the posts stand one above the
 * other (24 pairs), and the walk only goes left or right, so the first post was often a floor away
 * and the walk ended under it. The GPS arrow and its walk go to the post on your floor
 * (pickSignHop), aimed again while you are not walking. The client drew no arm glow, so the glow
 * is the remake's.
 */
function placeSignGlow(engine, next, key) {
  const views = engine.signViews || [];
  const { PIXI } = engine;
  const glows = [];
  const options = [];
  const bakedTextures = [];
  for (const view of views) {
    if (!view || view.destroyed || view.visible === false) continue;
    const boards = (view.signBoards || []).filter((b) => sameStreet(b.connection?.tsid, next));
    if (!boards.length) continue;
    const scale = Number(view.signScale) || 1;
    const glow = new PIXI.Container();
    glow.label = 'route-sign-glow';
    glow.scale.set(scale);
    for (const board of boards) {
      const hit = board.hitArea || { x: 0, y: -15, width: 120, height: 30 };
      const baked = bakeSignArmGlowTexture(PIXI, engine.renderer, hit, scale);
      if (baked) {
        const arm = new PIXI.Sprite(baked.texture);
        arm.anchor?.set?.(baked.anchorX, baked.anchorY);
        arm.x = board.x;
        arm.y = board.y;
        arm.rotation = board.rotation || 0;
        bakedTextures.push(baked.texture);
        glow.addChild(arm);
      } else {
        const arm = new PIXI.Graphics();
        arm.roundRect(hit.x - 7, hit.y - 6, hit.width + 14, hit.height + 12, 8).fill({ color: ROUTE_COLOR, alpha: 1 });
        arm.x = board.x;
        arm.y = board.y;
        arm.rotation = board.rotation || 0;
        arm.filters = [new PIXI.BlurFilter({ strength: SIGN_GLOW_BLUR, quality: 3 })];
        glow.addChild(arm);
      }
    }
    // Behind the post and arms: the post's own art stays on top.
    view.addChildAt(glow, 0);
    glows.push(glow);
    options.push({ view, glow, board: boards[0] });
  }
  if (!options.length) return false;
  highlight = { kind: 'sign', glows, options, key, bakedTextures };
  aimSign(engine, true);
  return true;
}

/**
 * PURE (#516): which of the posts leading to the next street the GPS walks to, for the avatar's
 * feet at `at` ({ x, y }, screen). `posts`: [{ x, y (the post's foot), h }]. A post the avatar
 * can use from where it stands (postReachY, the floor it is on) first; else the nearest post
 * below the feet (you can drop to it), else the nearest above; then the nearest across.
 * Returns the index, or -1 for none.
 */
export function pickSignHop(posts, at) {
  if (!posts?.length) return -1;
  const x = Number(at?.x);
  const y = Number(at?.y);
  if (posts.length === 1 || !Number.isFinite(x) || !Number.isFinite(y)) return 0;
  const rank = (p) => {
    const dy = Number(p.y) - y;
    if (postReachY(Number(p.y), p.h, y)) return [0, 0, Math.abs(Number(p.x) - x)];
    return [dy >= 0 ? 1 : 2, Math.abs(dy), Math.abs(Number(p.x) - x)];
  };
  let best = 0;
  let bestRank = rank(posts[0]);
  for (let i = 1; i < posts.length; i++) {
    const r = rank(posts[i]);
    const k = r.findIndex((v, j) => v !== bestRank[j]);
    if (k >= 0 && r[k] < bestRank[k]) {
      best = i;
      bestRank = r;
    }
  }
  return best;
}

/**
 * Point the sign highlight at the post pickSignHop gives for where the avatar is now. Not during
 * the arrow's walk (it keeps the post it set out for), nor mid-jump unless `force`.
 */
function aimSign(engine, force = false) {
  if (highlight?.kind !== 'sign' || !highlight.options?.length) return;
  if (walk && !force) return;
  const p = engine?.player;
  if (!force && (!p || p.onGround === false)) return;
  const live = highlight.options.filter((o) => o.view && !o.view.destroyed);
  if (!live.length) return;
  const i = Math.max(0, pickSignHop(live.map((o) => ({ x: o.view.x, y: o.view.y, h: o.view.signpost?.h })), p && { x: p.x, y: p.y }));
  const { view, glow, board } = live[i];
  if (highlight.view === view && highlight.board === board.index) return;
  if (highlight.glow && !highlight.glow.destroyed) highlight.glow.alpha = 1;
  Object.assign(highlight, { view, glow, board: board.index, connection: board.connection, x: view.x, y: view.y - 60 });
  if (!force) publish(engine);
}

/* ------------------------------------------------------------ GPS */

function ensureStyle() {
  if (typeof document === 'undefined' || document.getElementById('map-routes-style')) return;
  const style = document.createElement('style');
  style.id = 'map-routes-style';
  style.textContent = `
.route-gps{position:absolute;top:10px;right:10px;z-index:var(--z-hud);display:grid;grid-template-columns:30px 1fr auto auto;gap:0 var(--sp-3);align-items:center;
  max-width:min(300px,42%);padding:5px var(--sp-3) 5px var(--sp-4);border:1px solid var(--border-strong);border-radius:var(--radius-xl) var(--radius-xl) var(--radius-xl) var(--radius-xs);background:color-mix(in srgb, var(--surface-card) 94%, transparent);
  box-shadow:var(--shadow-2);color:var(--c-green-43);font:700 var(--fs-md)/var(--lh-snug) var(--font-ui);pointer-events:auto}
.route-gps[hidden]{display:none}
.route-gps.no-arrow{grid-template-columns:1fr auto auto}
.route-gps.no-arrow .route-gps-arrow{display:none}
.route-gps-arrow{grid-row:1/4}
.route-gps-text{grid-column:2/4;grid-row:1/4}
.route-gps.no-arrow .route-gps-text{grid-column:1/3}
.route-gps-x{grid-column:-2;grid-row:1/4}
.route-gps-head,.route-gps-rest{display:block;min-width:0}
.route-gps-errand,.route-gps-errand-form{grid-column:1/-1;grid-row:4;min-width:0;margin:var(--sp-2) 0}
.route-gps-errand{display:flex;align-items:center;gap:var(--sp-3);padding:var(--sp-2) var(--sp-3);border:1px solid var(--border);border-radius:var(--radius-md);background:var(--surface-bright);color:var(--text);font:var(--fw-bold) var(--fs-sm)/var(--lh-snug) var(--font-ui);text-align:left;cursor:pointer}
.route-gps-errand[hidden],.route-gps-errand-form[hidden],.route-gps-errand img[hidden],.route-gps-goal[hidden]{display:none}
.route-gps-errand img{flex:none;width:24px;height:24px;object-fit:contain}
.route-gps-errand-words{flex:1;min-width:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}
.route-gps-errand svg{flex:none;width:14px;height:14px;color:var(--accent-ink,var(--text-muted))}
.route-gps-errand:hover{border-color:var(--border-strong)}
.route-gps-errand:focus-visible{outline:2px solid var(--focus);outline-offset:1px}
.route-gps-errand-form{display:flex;gap:var(--sp-2);align-items:center}
.route-gps-errand-form input{flex:1;min-width:0;padding:var(--sp-2) var(--sp-3);border:1px solid var(--border-strong);border-radius:var(--radius-md);background:var(--surface-bright);color:var(--text);font:600 var(--fs-sm)/var(--lh-snug) var(--font-ui)}
html.touch-phone .route-gps-errand-form input{font-size:var(--fs-lg)}
.route-gps-errand-form button{flex:none;padding:var(--sp-2) var(--sp-4);border:1px solid var(--border-strong);border-radius:var(--radius-md);background:var(--surface-bright);color:var(--c-green-43);font:var(--fw-bold) var(--fs-sm)/var(--lh-snug) var(--font-ui);cursor:pointer}
.route-gps-goal{display:inline-flex;margin-top:var(--sp-2);padding:1px var(--sp-4);border-radius:var(--radius-pill);background:var(--route-walk-bg);color:var(--route-walk-ink);font:var(--fw-bold) var(--fs-sm)/var(--lh-snug) var(--font-ui)}
@supports (grid-template-rows:subgrid){
  .route-gps .route-gps-text{grid-template-columns:subgrid;grid-template-rows:subgrid;padding-block:0}
  .route-gps .route-gps-words{grid-row:1/-1;display:grid;grid-template-rows:subgrid;align-self:stretch}
  .route-gps-head{grid-row:1}
  .route-gps-rest{grid-row:3}
  .route-gps .route-gps-total{grid-row:1/-1}
  .route-gps-errand,.route-gps-errand-form{grid-column:2;grid-row:2;z-index:var(--z-raised);margin:var(--sp-1) 0 var(--sp-1) var(--sp-2)}
  .route-gps-errand-form{grid-column:2/4}
  .route-gps:has(.route-gps-errand-form:not([hidden])) .route-gps-total{visibility:hidden}
  .route-gps.no-arrow .route-gps-errand{grid-column:1}
  .route-gps.no-arrow .route-gps-errand-form{grid-column:1/3}
}
@media (max-width:700px){.route-gps{top:46px;max-width:calc(100% - 20px)}}
@media (orientation:portrait){:root.phone-layout .route-gps.is-chip{grid-template-columns:30px;gap:0;padding:3px;border-radius:var(--radius-round)}
  :root.phone-layout .route-gps.is-chip :is(.route-gps-text,.route-gps-x,.route-gps-errand,.route-gps-errand-form,.route-gps-nearer){display:none}
  :root.phone-layout .route-gps.is-chip.no-arrow .route-gps-arrow{display:grid}}
.route-gps-arrow{width:28px;height:28px;display:grid;place-items:center;padding:0;border:0;border-radius:var(--radius-round);background:${ROUTE_COLOR_CSS};box-shadow:inset 0 0 0 2px var(--c-gold-58);cursor:pointer}
.route-gps-arrow:hover,.route-gps-arrow:focus-visible{box-shadow:inset 0 0 0 2px var(--c-gold-58),0 0 0 3px color-mix(in srgb, var(--c-yellow-93) 55%, transparent);outline:none}
.route-gps-arrow.walking{box-shadow:inset 0 0 0 2px var(--c-green-43),0 0 0 3px color-mix(in srgb, var(--c-green-43) 35%, transparent)}
.route-gps-arrow svg{transition:transform .15s linear}
@media (prefers-reduced-motion: reduce){.route-gps-arrow svg{transition:none}}
.route-gps-arrow.arrived{background:var(--c-lime-90);box-shadow:inset 0 0 0 2px var(--c-lime-60)}
.route-gps-text{min-width:0;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 var(--sp-4);align-items:center;margin:0;padding:var(--sp-1) var(--sp-2);border:0;border-radius:var(--radius-md);background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.route-gps-text:hover .route-gps-to{text-decoration:underline}
.route-gps-text:focus-visible{outline:2px solid var(--focus);outline-offset:1px}
.route-gps-words{min-width:0;display:block}
.route-gps-to{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--c-green-43)}
.route-gps-stop{display:inline-block;margin-bottom:1px;padding:0 var(--sp-3);border-radius:var(--radius-pill);background:var(--c-yellow-91);color:var(--c-umber-36);font:800 var(--fs-2xs)/1.4 var(--font-ui);letter-spacing:.02em}
.route-gps-stop[hidden]{display:none}
.route-gps-next{display:block;font-weight:400;font-size:var(--fs-sm);color:var(--c-sand-44);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.route-gps-next.off{font-style:italic}
.route-gps-hops{display:flex;flex-wrap:wrap;gap:var(--sp-2) var(--sp-3);margin-top:var(--sp-3)}
.route-gps-hops[hidden],.route-gps-total[hidden],.route-gps-chip[hidden],.route-gps-note[hidden]{display:none}
.route-gps-note{display:block;margin-top:var(--sp-2);font:400 var(--fs-sm)/var(--lh-snug) var(--font-ui);color:var(--text-muted);white-space:normal}
.route-gps-chip{display:inline-flex;align-items:center;gap:var(--sp-2);padding:1px var(--sp-4);border-radius:var(--radius-pill);font:var(--fw-bold) var(--fs-sm)/var(--lh-snug) var(--font-ui);white-space:nowrap}
.route-gps-chip svg{flex:none;width:14px;height:14px}
.route-gps-chip.is-walk{background:var(--route-walk-bg);color:var(--route-walk-ink)}
.route-gps-chip.is-ride{background:var(--route-ride-bg);color:var(--route-ride-ink)}
.route-gps-total{display:flex;flex-direction:column;align-items:center;min-width:2.2em;color:var(--text)}
.route-gps-total b{font:var(--fw-heavy) var(--fs-3xl)/var(--lh-none) var(--font-ui)}
.route-gps-total small{font:var(--fw-bold) var(--fs-2xs)/var(--lh-snug) var(--font-ui);color:var(--text-muted);text-transform:uppercase;letter-spacing:.06em}
.route-gps.has-legs{max-width:min(340px,48%)}
.route-gps-nearer{grid-column:1/-1;grid-row:5;display:flex;align-items:center;gap:var(--sp-3);margin:var(--sp-2) 0 var(--sp-1);padding:var(--sp-2) var(--sp-3);border:1px solid var(--border);border-radius:var(--radius-md);background:var(--surface-bright);color:var(--text);font:400 var(--fs-sm)/var(--lh-snug) var(--font-ui);text-align:left;cursor:pointer}
.route-gps-nearer[hidden]{display:none}
.route-gps-nearer span{flex:1;min-width:0;overflow-wrap:anywhere}
.route-gps-nearer b{flex:none;max-width:45%;padding:var(--sp-1) var(--sp-4);border-radius:var(--radius-pill);background:var(--route-walk-bg);color:var(--route-walk-ink);font-weight:var(--fw-bold)}
.route-gps-nearer:hover{border-color:var(--border-strong)}
.route-gps-nearer:focus-visible{outline:2px solid var(--focus);outline-offset:1px}
.route-gps-legs{grid-column:1/-1;grid-row:6;min-width:0;margin:var(--sp-2) 0 0;padding:var(--sp-2) 0 0;border-top:1px solid var(--border);font:400 var(--fs-md)/var(--lh-snug) var(--font-ui);color:var(--text)}
.route-gps-legs[hidden]{display:none}
.route-gps-mode{display:grid;grid-template-columns:1fr 1fr;gap:2px;margin:0 0 var(--sp-2);padding:2px;border:1px solid var(--border);border-radius:var(--radius-md);background:var(--surface-sunken)}
.route-gps-mode[hidden]{display:none}
.route-gps-mode button{min-width:0;white-space:nowrap;padding:var(--sp-1) var(--sp-3);border:0;border-radius:calc(var(--radius-md) - 2px);background:transparent;color:var(--text-muted);font:var(--fw-bold) var(--fs-sm)/var(--lh-snug) var(--font-ui);cursor:pointer}
.route-gps-mode button:hover{color:var(--c-green-43)}
.route-gps-mode button[aria-pressed="true"]{background:var(--surface-bright);color:var(--c-green-43);box-shadow:0 1px 2px color-mix(in srgb, var(--c-black) 12%, transparent)}
.route-gps-mode button:focus-visible{outline:2px solid var(--focus);outline-offset:1px}
.route-gps-legs ol{margin:0;padding:0;list-style:none;max-height:min(16rem,45vh);overflow-y:auto;overscroll-behavior:contain}
.route-gps-leg{display:grid;grid-template-columns:22px minmax(0,1fr);gap:var(--sp-4);align-items:start;padding:var(--sp-3) 0;border-top:1px solid var(--border)}
.route-gps-leg:first-child{border-top:0}
.route-gps-leg-n{width:22px;height:22px;display:grid;place-items:center;border-radius:var(--radius-round);font:var(--fw-heavy) var(--fs-sm)/var(--lh-none) var(--font-ui)}
.route-gps-leg.is-walk .route-gps-leg-n{background:var(--route-walk-bg);color:var(--route-walk-ink);box-shadow:inset 0 0 0 1px var(--route-walk-ink)}
.route-gps-leg.is-ride .route-gps-leg-n{background:var(--route-ride-bg);color:var(--route-ride-ink);box-shadow:inset 0 0 0 1px var(--route-ride-ink)}
.route-gps-leg.is-walk.is-here .route-gps-leg-n{background:var(--route-walk-ink);color:var(--text-inverse)}
.route-gps-leg.is-ride.is-here .route-gps-leg-n{background:var(--route-ride-ink);color:var(--text-inverse)}
.route-gps-leg-title{display:block;font-weight:var(--fw-heavy)}
.route-gps-leg.is-walk .route-gps-leg-title{color:var(--route-walk-ink)}
.route-gps-leg.is-ride .route-gps-leg-title{color:var(--route-ride-ink)}
.route-gps-leg-detail{display:block;font-size:var(--fs-sm);color:var(--text-muted);overflow-wrap:anywhere}
.route-gps-leg-here{display:inline-block;margin-top:var(--sp-1);padding:0 var(--sp-3);border-radius:var(--radius-pill);background:var(--surface-sunken);color:var(--text);font:var(--fw-bold) var(--fs-xs)/var(--lh-snug) var(--font-ui)}
.route-gps-legs-foot{display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:var(--sp-2) var(--sp-3);padding-top:var(--sp-3);border-top:1px solid var(--border)}
.route-gps-legs-foot button{flex:none;white-space:nowrap;font:var(--fw-bold) var(--fs-sm)/var(--lh-snug) var(--font-ui);padding:var(--sp-2) var(--sp-4);border-radius:var(--radius-md);border:1px solid var(--border-strong);background:var(--surface-bright);color:var(--c-green-43);cursor:pointer}
.route-gps-legs-foot button:focus-visible{outline:2px solid var(--focus);outline-offset:1px}
.route-gps-queue{margin:0 0 var(--sp-3);padding:0 0 var(--sp-3);border-bottom:1px solid var(--border)}
.route-gps-queue[hidden]{display:none}
.route-gps-queue-head{display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2);margin-bottom:var(--sp-2);font:800 var(--fs-xs)/1.2 var(--font-ui);color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em}
.route-gps-queue-head button{font:700 var(--fs-xs)/1.2 var(--font-ui);padding:1px var(--sp-3);border-radius:var(--radius-md);border:1px solid var(--border-strong);background:var(--surface-bright);color:var(--c-green-43);cursor:pointer;text-transform:none;letter-spacing:0}
.route-gps-queue ul{margin:0;padding:0;list-style:none;display:grid;gap:2px;max-height:9rem;overflow-y:auto}
.route-gps-qrow{display:flex;align-items:center;gap:var(--sp-2);padding:2px var(--sp-2);border-radius:var(--radius-sm);font:600 var(--fs-sm)/1.25 var(--font-ui)}
.route-gps-qrow.is-current{background:color-mix(in srgb, ${ROUTE_COLOR_CSS} 38%, transparent);font-weight:800}
.route-gps-qrow.is-done{opacity:.6;text-decoration:line-through}
.route-gps-qnum{flex:none;width:18px;height:18px;display:grid;place-items:center;border-radius:var(--radius-round);background:var(--surface-sunken);font:800 var(--fs-2xs)/1 var(--font-ui);color:var(--text)}
.route-gps-qrow.is-current .route-gps-qnum{background:${MAP_ROUTE_CSS};color:var(--c-white)}
.route-gps-qname{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.route-gps-qbtns{flex:none;display:inline-flex;gap:2px}
.route-gps-qbtns button{border:1px solid var(--border);border-radius:var(--radius-xs);background:var(--surface-bright);color:var(--text);font:700 var(--fs-xs)/1 var(--font-ui);padding:2px 4px;cursor:pointer}
.route-gps-qbtns button:disabled{opacity:.35;cursor:default}
@media (max-width:440px){.route-gps-chip svg{display:none}.route-gps-chip{padding:1px var(--sp-3)}}
@media (orientation:portrait){:root.phone-layout .route-gps.is-chip .route-gps-legs{display:none}}
.route-gps-x{border:0;background:none;color:var(--c-sand-60);font:700 var(--fs-lg)/var(--lh-none) var(--font-ui);cursor:pointer;padding:var(--sp-1) var(--sp-2);align-self:start;opacity:.6}
.route-gps-x:hover{opacity:1}
.map-route-card{padding:var(--sp-3) var(--sp-5);border-radius:var(--radius-lg);background:var(--c-cream-99b);box-shadow:0 2px 8px color-mix(in srgb, var(--c-black) 12%, transparent);margin:0 0 var(--sp-4);display:flex;gap:var(--sp-5);align-items:center;flex-wrap:wrap;font-size:var(--fs-md)}
.map-route-card strong{font-size:var(--fs-base)}
.map-route-card .map-route-icon{width:30px;height:30px;object-fit:contain;flex:none}
.map-route-card .map-route-swatch{width:22px;height:8px;border-radius:var(--radius-xs);background:${MAP_ROUTE_CSS};box-shadow:0 0 0 1.5px var(--c-brown-31);flex:none}
.map-route-card .map-route-body{flex:1 1 220px;min-width:0}
.map-route-card button{font:700 var(--fs-sm) var(--font-ui);padding:3px var(--sp-4);border-radius:var(--radius-md);border:1px solid var(--c-gold-74);background:var(--surface-bright);color:var(--c-green-43);cursor:pointer}
.map-route-card button[aria-pressed="true"]{background:${ROUTE_COLOR_CSS};border-color:var(--c-gold-58)}
.map-route-stops{position:absolute;top:calc(100% + var(--sp-2));right:0;z-index:var(--z-raised);width:min(22rem,100%);max-height:min(16rem,45vh);overflow-y:auto;overscroll-behavior:contain;
  margin:0;padding:var(--sp-3) var(--sp-4) var(--sp-3) calc(var(--sp-4) + 2.2em);border:1px solid var(--border-strong);border-radius:var(--radius-lg);background:var(--surface-card);box-shadow:var(--shadow-2);
  color:var(--text);font:400 var(--fs-md)/var(--lh-snug) var(--font-ui);white-space:normal}
.map-route-stops[hidden]{display:none}
.map-route-stops li{padding:1px 0}
.map-route-stops li::marker{color:var(--text-muted);font-size:var(--fs-sm)}
.map-route-stops li.is-destination{font-weight:700}
.map-route-planner{position:absolute;top:calc(100% + var(--sp-2));right:0;z-index:calc(var(--z-raised) + 4);width:min(24rem,calc(100vw - 24px));max-height:min(26rem,62vh);overflow-y:auto;overscroll-behavior:contain;
  padding:var(--sp-4);border:1px solid var(--border-strong);border-radius:var(--radius-lg);background:var(--surface-card);box-shadow:var(--shadow-2);
  color:var(--text);font:500 var(--fs-sm)/var(--lh-snug) var(--font-ui);white-space:normal;display:grid;gap:var(--sp-4)}
.map-route-planner[hidden]{display:none}
.map-rp-sec{display:grid;gap:var(--sp-2)}
.map-rp-sec + .map-rp-sec{padding-top:var(--sp-3);border-top:1px solid var(--border)}
.map-rp-head{display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2);font:800 var(--fs-xs)/1.2 var(--font-ui);color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em}
.map-rp-head-acts{display:inline-flex;gap:var(--sp-2);flex-wrap:wrap;text-transform:none;letter-spacing:0}
.map-rp-list{margin:0;padding:0;list-style:none;display:grid;gap:3px}
.map-rp-row{display:flex;align-items:center;gap:var(--sp-2);padding:4px 6px;border-radius:var(--radius-md);background:var(--surface-bright);border:1px solid var(--border)}
.map-rp-row.is-current{border-color:${MAP_ROUTE_CSS};background:color-mix(in srgb, ${ROUTE_COLOR_CSS} 28%, var(--surface-bright))}
.map-rp-row.is-done{opacity:.65}
.map-rp-gap{display:flex;align-items:center;margin:-1px 0}
.map-rp-gap::before,.map-rp-gap::after{content:"";flex:1;border-top:1px dashed var(--border-strong)}
.map-rp-gap button{flex:none;padding:0 var(--sp-4);border:0;border-radius:var(--radius-pill);background:none;color:var(--text-muted);font:700 var(--fs-xs)/18px var(--font-ui);cursor:pointer}
.map-rp-gap button:hover,.map-rp-gap button:focus-visible{background:var(--surface-sunken);color:var(--text)}
html.touch-phone .map-rp-gap button{line-height:32px}
.map-rp-badge{flex:none;width:20px;height:20px;display:grid;place-items:center;border-radius:var(--radius-round);background:var(--surface-sunken);font:800 var(--fs-xs)/1 var(--font-ui);color:var(--text)}
.map-rp-row.is-current .map-rp-badge{background:${MAP_ROUTE_CSS};color:var(--c-white)}
.map-rp-info{flex:1;min-width:0}
.map-rp-title{display:block;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.map-rp-sub{display:block;font-size:var(--fs-xs);color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.map-rp-acts{flex:none;display:inline-flex;gap:3px}
.map-rp-acts button{padding:2px 6px;font-size:var(--fs-xs)}
.map-rp-form{display:flex;gap:var(--sp-2);align-items:center}
.map-rp-form input{flex:1;min-width:0;padding:4px 8px;border:1px solid var(--border-strong);border-radius:var(--radius-md);background:var(--surface-bright);color:var(--text);font:600 var(--fs-sm)/1.2 var(--font-ui)}
.map-rp-empty{margin:0;color:var(--text-muted);font-size:var(--fs-xs)}
.map-route-wp-circle{fill:var(--c-cream-99);stroke:${MAP_ROUTE_CSS};stroke-width:2.5;pointer-events:none}
.map-route-wp-circle.is-done{fill:var(--c-sage-93);stroke:var(--c-sage-58)}
.map-route-wp-text{fill:var(--c-brown-31);font:800 var(--fs-xs)/1 var(--font-ui, sans-serif);text-anchor:middle;dominant-baseline:central;pointer-events:none}
.map-route-rooms{flex:1 1 100%;display:flex;flex-wrap:wrap;gap:var(--sp-2) var(--sp-3);align-items:center;padding-top:var(--sp-2);border-top:1px dashed var(--c-gold-84)}
.map-route-rooms-head{font-weight:700;color:var(--c-sand-44);margin-right:var(--sp-1)}
.map-route-rooms button{font-weight:400}
.map-route-rooms button.locked::after{content:" (key)";color:var(--c-sand-60)}
.map-route-line{fill:none;stroke:${MAP_ROUTE_CSS};stroke-width:8;stroke-linecap:round;pointer-events:none}
.map-route-under{fill:none;stroke:var(--c-brown-31);stroke-width:13;stroke-linecap:round;stroke-opacity:.7;pointer-events:none}
.map-route-ants{fill:none;stroke:var(--text-on-dark);stroke-width:2;stroke-dasharray:6 9;stroke-linecap:round;pointer-events:none;animation:mapRouteAnts 1.1s linear infinite}
@keyframes mapRouteAnts{to{stroke-dashoffset:-30}}
@media (prefers-reduced-motion: reduce){.map-route-ants{animation:none}}
.map-route-pin{fill:${MAP_ROUTE_CSS};stroke:var(--c-brown-31);stroke-width:2.5;pointer-events:none}
.map-route-exit{fill:none;stroke:${MAP_ROUTE_CSS};stroke-width:6;pointer-events:none}
.hub-map-svg.route-picking .map-street{cursor:crosshair}
`;
  document.head.appendChild(style);
}

/**
 * The remake's Map already draws every street you can travel to in the source
 * path yellow (style.css .map-seg.travelable #f0e86a), so the route on the Map
 * is orange with a dark edge. The GPS and the signpost glow keep 0xf0f258.
 */
const MAP_ROUTE_CSS = '#ff9326';

const ARROW_SVG = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 7.2h8.5V3.5L17 9l-6.5 5.5v-3.7H2z" fill="#4a3d10"/></svg>';
/** The hop chips' stroke icons (the mockup Austin picked, 2026-12-11): walking feet, and a train. */
const WALK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3c1.7 0 2.5 1.6 2.5 3.5S9.6 11 8.3 11 6 9.3 6 7.2 6.4 3 8 3zM7 13.5h3l-.4 3.5H7.4zM16 7c1.6 0 2.4 1.5 2.4 3.3S17.5 14.5 16.3 14.5 14 13 14 11s.4-4 2-4zM15 17h3l-.4 3.5h-2.2z"/></svg>';
const RIDE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="13" rx="3"/><path d="M5 10h14M8.5 13h.01M15.5 13h.01M8 20l1.5-4M16 20l-1.5-4"/></svg>';
const PENCIL_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4.5L16.5 4a1.8 1.8 0 0 1 2.6 0l.9.9a1.8 1.8 0 0 1 0 2.6L8.5 19z"/></svg>';
const TICK_SVG = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 9.5l4 4L15.5 5" fill="none" stroke="#3d6a22" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function ensureGps(engine) {
  if (typeof document === 'undefined') return null;
  if (gps?.el?.isConnected) return gps;
  const host = document.getElementById('street-nameplate')?.parentElement;
  if (!host) return null;
  ensureStyle();
  const el = document.createElement('div');
  el.className = 'route-gps';
  el.id = 'route-gps';
  el.hidden = true;
  el.setAttribute('role', 'status');
  el.setAttribute('aria-label', 'Map route');
  // Austin 2026-12-11: the card's body is one button that opens the legs left (the remake's own); the
  // arrow and the × stay buttons of their own. The hops left are in words (chips and the total).
  const modeButtons = ROUTE_PREF_CHOICES.map((c) => `<button type="button" data-route-mode="${esc(c.value)}" aria-pressed="false" title="${esc(`${c.hint} Changes this route only.`)}">${esc(c.label)}</button>`).join('');
  el.innerHTML = `<button type="button" class="route-gps-arrow" aria-label="Walk to the next signpost" title="Walk to the next signpost">${ARROW_SVG}</button>
    <button type="button" class="route-gps-text" aria-expanded="false" aria-controls="route-gps-legs" data-route-legs-toggle="">
      <span class="route-gps-words"><span class="route-gps-head"><span class="route-gps-stop" data-route-stop-badge="" hidden></span><span class="route-gps-to"></span></span><span class="route-gps-rest"><span class="route-gps-next"></span>
        <span class="route-gps-hops" hidden><span class="route-gps-chip is-walk" data-route-hops="streets">${WALK_SVG}<span></span></span><span class="route-gps-chip is-ride" data-route-hops="rides">${RIDE_SVG}<span></span></span></span>
        <span class="route-gps-goal" data-route-goal="" hidden></span><span class="route-gps-note" data-route-note="" hidden></span></span></span>
      <span class="route-gps-total" data-route-hops="total" hidden><b></b><small></small></span>
    </button>
    <button type="button" class="route-gps-errand" data-route-errand="" title="${ERRAND_TEXT.edit}" hidden><img alt="" hidden><span class="route-gps-errand-words"></span>${PENCIL_SVG}</button>
    <form class="route-gps-errand-form" data-route-errand-form="" hidden><input type="text" maxlength="${ERRAND_MAX}" autocomplete="off" enterkeyhint="done" aria-label="${ERRAND_TEXT.field}" placeholder="${ERRAND_TEXT.placeholder}"><button type="submit">${ERRAND_TEXT.save}</button></form>
    <button type="button" class="route-gps-x" aria-label="Clear this route" title="Clear this route">×</button>
    <button type="button" class="route-gps-nearer" data-route-nearer="" hidden><span></span><b>${ERRAND_TEXT.nearerGo}</b></button>
    <div class="route-gps-legs" id="route-gps-legs" aria-live="off" hidden>
      <div class="route-gps-queue" data-route-gps-queue="" hidden>
        <div class="route-gps-queue-head"><span data-route-gps-queue-title=""></span><button type="button" data-route-gps-share="">Share</button></div>
        <ul></ul>
      </div>
      <div class="route-gps-mode" role="group" aria-label="Routing method for this route" data-route-mode-toggle="">${modeButtons}</div>
      <ol aria-label="The route's legs"></ol>
      <div class="route-gps-legs-foot"><button type="button" class="route-gps-add-note" data-route-errand-add="">${ERRAND_TEXT.add}</button><button type="button" class="route-gps-map">Open the Map</button><button type="button" class="route-gps-fold" aria-label="Fold up the route's legs" title="Fold up">Fold up</button></div></div>`;
  host.appendChild(el);
  el.querySelector('.route-gps-x').addEventListener('click', () => {
    dropRoute(engine, { reason: 'closed' });
  });
  const body = el.querySelector('.route-gps-text');
  body.addEventListener('click', () => {
    if (!state.route) return;
    // I355: on the last street the card's words walk you to the vendor or Shrine, as its arrow does.
    if (highlight?.kind === 'goal') {
      arrowClick(engine);
      return;
    }
    // No legs to list (arrived, off the route): the body opens the Map, as the destination's link did.
    if (!gps.hasLegs) {
      engine.openMap?.(hubOf(state.route.destination) || undefined);
      return;
    }
    setLegsOpen(engine, !legsOpen);
  });
  // A body focused by a press keeps Space for the avatar's jump; a body reached by Tab takes Enter and
  // Space as a button does, and never also the street's keys. Escape folds the legs.
  body.addEventListener('pointerdown', () => { gps.pressed = true; });
  body.addEventListener('focus', () => { if (!gps.pressed) gps.keyed = true; });
  body.addEventListener('blur', () => { gps.pressed = false; gps.keyed = false; });
  body.addEventListener('keydown', (e) => {
    if (e.key === ' ' && !gps.keyed) {
      body.blur();
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
  });
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !legsOpen) return;
    e.preventDefault();
    e.stopPropagation();
    setLegsOpen(engine, false);
    body.focus();
  });
  // Escape anywhere folds the legs too (a press on the card leaves the focus where the game puts it), unless
  // the game's own Escape chain had work (it prevents the default: a menu, a window, a verb), or a field has it.
  if (!escapeBound && typeof window !== 'undefined') {
    escapeBound = true;
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !legsOpen || e.defaultPrevented || !gps?.el?.isConnected) return;
      if (e.target?.matches?.('input, textarea, select, [contenteditable="true"]')) return;
      setLegsOpen(engine, false);
    });
  }
  const modeBtns = [...el.querySelectorAll('.route-gps-mode button[data-route-mode]')];
  for (const btn of modeBtns) {
    let pointerDown = false;
    btn.addEventListener('pointerdown', () => { pointerDown = true; });
    btn.addEventListener('blur', () => { pointerDown = false; });
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
    });
    btn.addEventListener('click', () => {
      setActiveRoutePref(engine, btn.dataset.routeMode);
      if (pointerDown) btn.blur();
    });
  }
  el.querySelector('[data-route-gps-share]').addEventListener('click', () => {
    shareRoute(engine);
  });
  el.querySelector('.route-gps-fold').addEventListener('click', () => {
    setLegsOpen(engine, false);
    body.focus();
  });
  bindErrand(engine, el);
  const nearerBtn = el.querySelector('.route-gps-nearer');
  nearerBtn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
  });
  nearerBtn.addEventListener('click', () => {
    // It goes with the press: the avatar's keys come back to the game.
    nearerBtn.blur();
    takeNearer(engine);
  });
  el.querySelector('.route-gps-map').addEventListener('click', () => {
    if (state.route) engine.openMap?.(hubOf(state.route.destination) || undefined);
  });
  el.querySelector('.route-gps-arrow').addEventListener('click', () => {
    // #955: the chip's tap opens the card; the card's arrow walks, as before.
    if (gpsIsChip()) openGpsCard(engine);
    else arrowClick(engine);
  });
  gps = {
    el,
    arrow: el.querySelector('.route-gps-arrow'),
    body,
    stopBadge: el.querySelector('.route-gps-stop'),
    nearer: nearerBtn,
    to: el.querySelector('.route-gps-to'),
    next: el.querySelector('.route-gps-next'),
    hops: el.querySelector('.route-gps-hops'),
    walkChip: el.querySelector('.route-gps-chip.is-walk'),
    rideChip: el.querySelector('.route-gps-chip.is-ride'),
    total: el.querySelector('.route-gps-total'),
    note: el.querySelector('.route-gps-note'),
    goal: el.querySelector('.route-gps-goal'),
    errand: el.querySelector('.route-gps-errand'),
    errandWords: el.querySelector('.route-gps-errand-words'),
    errandIcon: el.querySelector('.route-gps-errand img'),
    errandForm: el.querySelector('.route-gps-errand-form'),
    errandAdd: el.querySelector('.route-gps-add-note'),
    legs: el.querySelector('.route-gps-legs'),
    queueBox: el.querySelector('.route-gps-queue'),
    queueTitle: el.querySelector('[data-route-gps-queue-title]'),
    queueList: el.querySelector('.route-gps-queue ul'),
    modeToggle: el.querySelector('.route-gps-mode'),
    modeBtns,
    legList: el.querySelector('.route-gps-legs ol'),
    hasLegs: false,
    angle: null,
  };
  return gps;
}

/** I407: the errand line now: the route's note, else its quest's name. */
const errandNow = () => errandOf(state.route, (id) => getQuestCatalog()[id]?.title || '');

/** I407: the pencil's field. Enter or Save keeps it, Escape leaves it; its keys are its own, never the street's. */
function bindErrand(engine, el) {
  const form = el.querySelector('.route-gps-errand-form');
  const input = form.querySelector('input');
  const close = (focus) => {
    setErrandEditing(engine, false);
    const line = el.querySelector('.route-gps-errand');
    if (focus && !line.hidden) line.focus();
  };
  el.querySelector('.route-gps-errand').addEventListener('click', () => setErrandEditing(engine, true));
  el.querySelector('.route-gps-add-note').addEventListener('click', () => setErrandEditing(engine, true));
  for (const b of el.querySelectorAll('.route-gps-errand, .route-gps-add-note, .route-gps-errand-form button')) {
    b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); });
  }
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key !== 'Escape') return;
    e.preventDefault();
    close(true);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (state.route) {
      setErrand(engine, input.value);
      close(false);
      input.blur();
    }
  });
}

function setErrandEditing(engine, on) {
  errandEditing = Boolean(on && state.route);
  lastHudKey = '';
  renderGps(engine, currentStep(engine));
  if (!errandEditing || !gps) return;
  const input = gps.errandForm.querySelector('input');
  input.value = [...errandNow()].slice(0, ERRAND_MAX).join('');
  input.focus({ preventScroll: true });
  input.select();
}

/** I407: the player's own words for this route; blank goes back to its quest's name, or to nothing. */
function setErrand(engine, text) {
  if (!state.route) return { ok: false };
  if (String(text ?? '').trim() !== errandNow()) state = { ...state, route: withErrand(state.route, text) };
  engine.save?.();
  refresh(engine);
  return { ok: true, errand: errandNow() };
}

function renderErrand(g, line, item) {
  g.errand.hidden = errandEditing || !line;
  g.errandForm.hidden = !errandEditing;
  g.errandAdd.hidden = Boolean(line) || errandEditing;
  g.errandWords.textContent = line;
  g.errand.setAttribute('aria-label', line ? `${line}. ${ERRAND_TEXT.edit}` : ERRAND_TEXT.add);
  const icon = item ? itemIcon(item) : '';
  g.errandIcon.hidden = !icon;
  if (icon && g.errandIcon.getAttribute('src') !== icon) g.errandIcon.src = icon;
}

/** Austin 2026-12-11 (option D): open or fold the card's list of legs. */
function setLegsOpen(engine, open) {
  legsOpen = Boolean(open);
  if (!gps) return;
  const shown = legsOpen && gps.hasLegs;
  gps.legs.hidden = !shown;
  // With no legs to list (arrived, off the route) the body opens the Map instead: no expanded state then.
  if (gps.hasLegs) {
    gps.body.setAttribute('aria-expanded', String(shown));
    gps.body.setAttribute('aria-controls', 'route-gps-legs');
    gps.body.title = shown ? 'Fold up the legs' : 'Show the legs';
  } else {
    gps.body.removeAttribute('aria-expanded');
    gps.body.removeAttribute('aria-controls');
    gps.body.title = 'Open the Map';
  }
  gps.el.classList.toggle('has-legs', shown);
  engine?.setData?.('routeLegsOpen', shown ? '1' : '0');
}

/**
 * Austin 2026-12-11 (option B): the hops left from where you are, walking and riding broken out, and
 * the legs they make (map-routes.js routeHops, routeLegs). Off the route, or there, none.
 */
function hopsNow(engine, step) {
  const r = state.route;
  if (!r || step?.status !== 'on' || (step.remaining || []).length < 2) return null;
  const graph = roads(engine) || {};
  const rideNow = ridesNow(engine);
  const ride = (a, b) => isRide(graph, rideNow, a, b);
  const hops = routeHops(step.remaining, ride);
  const legs = routeLegs(step.remaining, { ride, graph, stations: STATIONS, lines: SUBWAY_LINES, label });
  return { hops, legs };
}

function renderHops(engine, g, step) {
  const now = hopsNow(engine, step);
  g.hasLegs = Boolean(now?.legs.length);
  g.hops.hidden = !now;
  g.total.hidden = !now;
  if (!now) {
    g.legList.replaceChildren();
    setLegsOpen(engine, legsOpen);
    return;
  }
  const words = hopsText(now.hops);
  g.walkChip.lastElementChild.textContent = words.streets;
  g.rideChip.lastElementChild.textContent = words.rides;
  g.rideChip.hidden = !now.hops.rides;
  g.total.querySelector('b').textContent = words.total;
  g.total.querySelector('small').textContent = words.unit;
  g.legList.replaceChildren(...now.legs.map((leg, i) => {
    const li = document.createElement('li');
    li.className = `route-gps-leg is-${leg.kind}${i === 0 ? ' is-here' : ''}`;
    li.dataset.routeLeg = leg.kind;
    const text = legText(leg, label);
    const n = document.createElement('span');
    n.className = 'route-gps-leg-n';
    n.textContent = String(i + 1);
    n.setAttribute('aria-hidden', 'true');
    const words = document.createElement('span');
    const title = document.createElement('span');
    title.className = 'route-gps-leg-title';
    title.textContent = text.title;
    words.append(title);
    if (text.detail) {
      const detail = document.createElement('span');
      detail.className = 'route-gps-leg-detail';
      detail.textContent = text.detail;
      words.append(detail);
    }
    if (i === 0) {
      const here = document.createElement('span');
      here.className = 'route-gps-leg-here';
      here.textContent = 'you are here';
      words.append(here);
    }
    li.append(n, words);
    return li;
  }));
  setLegsOpen(engine, legsOpen);
}

/** #955: whether the card shows as its chip now (the stylesheet hides the words only on an upright phone). */
function gpsIsChip() {
  const words = gps?.el?.querySelector('.route-gps-text');
  if (!words || gps.el.hidden || typeof getComputedStyle !== 'function') return false;
  return gps.el.classList.contains('is-chip') && getComputedStyle(words).display === 'none';
}

/**
 * #955: the arrow's words and the canvas data follow whether the chip shows (it can change after the
 * card is drawn: the phone layout settles at boot, the phone turns). Runs with each draw and in onTick.
 */
let lastChip = null;
function syncGpsChip(engine, force = false) {
  if (!gps?.el?.isConnected || gps.el.hidden) return;
  const chip = gpsIsChip();
  if (!force && chip === lastChip) return;
  lastChip = chip;
  const tips = gps.tips || { tip: gps.arrow.title, chipTip: gps.arrow.title };
  gps.arrow.title = chip ? tips.chipTip : tips.tip;
  gps.arrow.setAttribute('aria-label', chip ? tips.chipTip : tips.tip);
  gps.el.dataset.chip = chip ? 'on' : '';
  engine?.setData?.('routeGpsChip', chip ? '1' : '0');
}

/** #955: the chip's tap: the whole card, until the next street or route. */
function openGpsCard(engine) {
  gpsOpen = true;
  lastHudKey = '';
  renderGps(engine, currentStep(engine));
  publish(engine);
}

function renderGpsQueue(engine, g) {
  if (!g.queueBox || !g.queueList) return;
  const stops = routeStops(state.route);
  const multi = stops.length > 1;
  g.queueBox.hidden = !multi;
  if (!multi) {
    g.queueList.replaceChildren();
    return;
  }
  const curIdx = routeStopIndex(state.route);
  const arrived = Boolean(state.route?.arrivedAt);
  g.queueTitle.textContent = state.route?.routeName
    ? `${state.route.routeName} (${stops.length}/${ROUTE_MAX_STOPS})`
    : `Stops (${stops.length}/${ROUTE_MAX_STOPS})`;
  g.queueList.replaceChildren(...stops.map((tsid, i) => {
    const li = document.createElement('li');
    const isDone = i < curIdx || (arrived && i === curIdx);
    const isCurrent = !arrived && i === curIdx;
    li.className = `route-gps-qrow${isCurrent ? ' is-current' : ''}${isDone ? ' is-done' : ''}`;
    li.dataset.routeStopRow = String(i);
    const num = document.createElement('span');
    num.className = 'route-gps-qnum';
    num.textContent = isDone ? '✓' : String(i + 1);
    const name = document.createElement('span');
    name.className = 'route-gps-qname';
    name.textContent = label(tsid);
    name.title = `${label(tsid)}${hubName(tsid) ? ` (${hubName(tsid)})` : ''}`;
    const btns = document.createElement('span');
    btns.className = 'route-gps-qbtns';
    const up = document.createElement('button');
    up.type = 'button';
    up.textContent = '↑';
    up.title = 'Move stop up';
    up.setAttribute('aria-label', `Move ${label(tsid)} up`);
    up.disabled = i === 0;
    up.addEventListener('click', () => moveStop(engine, i, i - 1));
    const down = document.createElement('button');
    down.type = 'button';
    down.textContent = '↓';
    down.title = 'Move stop down';
    down.setAttribute('aria-label', `Move ${label(tsid)} down`);
    down.disabled = i === stops.length - 1;
    down.addEventListener('click', () => moveStop(engine, i, i + 1));
    const rm = document.createElement('button');
    rm.type = 'button';
    rm.textContent = '×';
    rm.title = 'Remove stop';
    rm.setAttribute('aria-label', `Remove ${label(tsid)}`);
    rm.addEventListener('click', () => removeStop(engine, i));
    btns.append(up, down, rm);
    li.append(num, name, btns);
    return li;
  }));
}

function renderGps(engine, step) {
  const g = ensureGps(engine);
  if (!g) return;
  let text = gpsText(state.route, step, label);
  if (!text) {
    g.el.hidden = true;
    lastHudKey = '';
    legsOpen = false;
    errandEditing = false;
    return;
  }
  // A new route starts as the chip again, with its legs folded.
  const routeKey = String(state.route?.destination || '');
  if (routeKey !== gpsRouteKey) {
    gpsRouteKey = routeKey;
    gpsOpen = false;
    legsOpen = false;
    errandEditing = false;
  }
  // I355: on the last street, the vendor or Shrine itself until you stand beside it.
  const goalOn = highlight?.kind === 'goal' ? goalOf(state.route) : null;
  const goalName = goalOn ? goalOn.label || highlight.target.label || '' : '';
  if (goalOn) text = { ...text, to: `${ROUTE_TEXT.to}${goalName}`, next: ERRAND_TEXT.onStreet, arrived: false };
  if (g.el.classList.contains('is-chip') === gpsOpen) {
    g.el.classList.toggle('is-chip', !gpsOpen);
    lastHudKey = '';
  }
  // Austin 2026-12-11: the hops left change with the path (a route planned again), not only the words.
  // #1190: Streets only, and no way on foot gets there: one line says this is the shortest route.
  const note = notOnFoot(engine, step);
  const activePref = effectiveRoutePref(state.route);
  const canToggle = hasAlternateRoute(engine, step);
  // The errand says nothing new when it is only the vendor's name and the card is naming it (I355).
  const errand = errandNow();
  const errandLine = goalOn && errand === goalName ? '' : errand;
  const noteText = note ? ROUTE_TEXT.notOnFoot : '';
  const offer = nearerNow(engine);
  const offerText = offer ? ERRAND_TEXT.nearer(label(offer.street), offer.hops) : '';
  const stops = routeStops(state.route);
  const stopSig = stops.length > 1 ? `${routeStopIndex(state.route)}:${stops.join(',')}:${state.route?.routeName || ''}` : '';
  const key = `${text.to}|${text.next}|${text.arrived}|${Boolean(text.noArrow)}|${step?.status}|${(step?.remaining || []).join('>')}|${noteText}|${activePref}|${canToggle}|${stopSig}|${errandLine}|${state.route?.goal?.item || ''}|${errandEditing}|${Boolean(goalOn)}|${offerText}`;
  g.el.hidden = false;
  if (key === lastHudKey) return;
  lastHudKey = key;
  if (g.stopBadge) {
    const badgeText = text.stopBadge || '';
    g.stopBadge.textContent = badgeText;
    g.stopBadge.hidden = !badgeText;
  }
  renderGpsQueue(engine, g);
  if (g.modeToggle) g.modeToggle.hidden = !canToggle;
  for (const btn of g.modeBtns || []) btn.setAttribute('aria-pressed', String(btn.dataset.routeMode === activePref));
  renderHops(engine, g, step);
  if (stops.length > 1 && !g.hasLegs) {
    g.hasLegs = true;
    setLegsOpen(engine, legsOpen);
  }
  renderErrand(g, errandLine, state.route?.goal?.item);
  g.goal.textContent = goalOn ? (isTouchDevice() ? ERRAND_TEXT.walkTap : ERRAND_TEXT.walk) : '';
  g.goal.hidden = !goalOn;
  if (goalOn) g.body.title = ERRAND_TEXT.walkTip(goalName);
  g.nearer.firstElementChild.textContent = offerText;
  g.nearer.hidden = !offerText;
  g.note.textContent = noteText;
  g.note.hidden = !noteText;
  g.to.textContent = text.to;
  g.next.textContent = text.next;
  g.next.classList.toggle('off', Boolean(text.offPath));
  g.next.hidden = !text.next;
  g.arrow.classList.toggle('arrived', text.arrived);
  g.arrow.innerHTML = text.arrived ? TICK_SVG : ARROW_SVG;
  // #538: in the train nothing glows to walk to (its stop prompt asks), so no arrow. #839: the pill drops
  // the arrow's column too (no-arrow), so the words start at the left edge.
  g.el.classList.toggle('no-arrow', Boolean(text.offPath || text.noArrow));
  const tip = text.arrived ? 'Close the route' : goalOn ? ERRAND_TEXT.walkTip(goalName) : 'Walk to the next signpost';
  // #955: the chip's arrow names the card it opens (the words are there for a computer's chip-less card).
  const chipTip = text.arrived ? 'You have arrived. Show the route' : `Show the route ${String(text.to).replace(/^To:\s*/, 'to ')}`;
  g.tips = { tip, chipTip };
  syncGpsChip(engine, true);
  g.angle = null;
}

/** GpsUI.updateArrow: rotate toward the next signpost (or door). */
function pointArrow(engine) {
  if (!gps || gps.el.hidden || !highlight?.view || highlight.view.destroyed || !engine.player) return;
  const svg = gps.arrow.querySelector('svg');
  if (!svg) return;
  const p = engine.player;
  const deg = (Math.atan2(highlight.y - (p.y - 40), highlight.x - p.x) * 180) / Math.PI;
  const rounded = Math.round(deg / 3) * 3;
  if (rounded === gps.angle) return;
  gps.angle = rounded;
  // #1115: atan2 jumps from 180 to -180 straight left, and the svg's transition would spin the long way;
  // keep one continuous angle, each step the short way round (GpsUI.as 160 set rotation directly).
  const prev = Number.isFinite(gps.turn) ? gps.turn : rounded;
  gps.turn = prev + (((((rounded - prev) % 360) + 540) % 360) - 180);
  svg.style.transform = `rotate(${gps.turn}deg)`;
}

/* ------------------------------------------------------------ the GPS arrow walk */

/**
 * GpsUI.as onArrowClick 96-112: with a next street, walk to the signpost (or
 * door) that leads there and take it (startUserInitiatedPath; on arrival
 * SignpostView.tryFocus 404-412 goes through the board set as
 * interaction_sign, and a door path ends by entering the door). At the
 * destination the arrow closes the route (onCloseClick).
 *
 * #398: the walk is the street map's own (engine.walkTo, game.js startUserWalk,
 * js/user-path.js), as the client's arrow started the same user path the
 * minimap did (GpsUI.as 104, 106: startUserInitiatedPath). So it keeps going
 * through the Map, chat, Quests, Skills and the pack, and ends where that walk
 * ends: a movement key or Space outside a text field, a press on the street, a
 * verb or the verb menu, quest dialogue or a scene, a wall, a new street
 * (user-path.js walkInterrupts, game.js walkStoppedByWindow).
 */
/** Close enough to use the post or the door (world px). */
const WALK_REACH = 26;
/** No headway for this long (a wall, a ledge): stop and leave you there. */
const WALK_STALL_MS = 1500;
const WALK_MAX_MS = 45000;

/** PURE: whether the street walk heading for `x` is still this route walk's (not ended, not replaced). */
export function walkStillOurs(goal, x) {
  return Boolean(goal) && Math.abs(Number(goal.x) - x) < 1;
}

function stopWalk(engine, reason = '') {
  if (!walk) return;
  const ours = walkStillOurs(engine?.userWalkGoal, walk.goalX);
  walk = null;
  // The street walk ends with it, unless it already did or a new one took over.
  if (ours) engine?.endWalk?.(reason || 'route');
  gps?.arrow?.classList.remove('walking');
  if (reason) engine?.setData?.('routeWalkEnd', reason);
}

function startWalk(engine, now) {
  stopWalk(engine);
  if (!highlight || !engine.player) return false;
  aimSign(engine, true);
  const x = highlight.kind === 'sign' ? highlight.view.x : highlight.x;
  // The post's (or door's) foot, so the street map's goal ring stands on it and stays there (Austin
  // 2026-11-25: with only an x the ring followed your height as you walked).
  const y = Number(highlight.view?.y);
  if (!engine.walkTo?.(Number.isFinite(y) ? { kind: 'point', x, y } : { kind: 'point', x })) return false;
  // goalX: the street walk's own x (clamped to the street), to know it is still ours.
  const goalX = Number(engine.userWalkGoal?.x ?? x);
  walk = { engine, kind: highlight.kind, key: highlight.key, x, goalX, startedAt: now, lastX: engine.player.x, lastMoveAt: now, dir: 0 };
  gps?.arrow?.classList.add('walking');
  engine.setData?.('routeWalkEnd', '');
  return true;
}

/** Take the highlighted signpost board or door (the end of the walk, or QA autoplay). */
function takeHop(engine) {
  if (!highlight || !state.route || highlight.kind === 'goal') return;
  const step = currentStep(engine);
  if (highlight.kind === 'transport') {
    engine.setData?.('routeHop', `${highlight.verb}:${step.next}`);
    const verbs = engine.targetVerbs?.(highlight.target) || [];
    const verb = verbs.find((v) => v.id === highlight.verb);
    if (verb && verb.enabled !== false) engine.beginVerb?.(highlight.target, verb);
    else if (verb?.reason) engine.toast?.(verb.reason, 2400);
    return;
  }
  if (highlight.kind === 'door') {
    engine.setData?.('routeHop', `door:${step.next}`);
    // The door's own Enter verb, as a menu click would run it (doors-feature: key, level and gate checks).
    const verbs = engine.targetVerbs?.(highlight.target) || [];
    const enter = verbs.find((v) => v.id === 'enter') || { id: 'enter', label: 'Enter', durationMs: 0 };
    if (enter.enabled === false) {
      if (enter.reason) engine.toast?.(enter.reason, 2400);
      return;
    }
    engine.beginVerb?.(highlight.target, enter);
    return;
  }
  if (!step.next) return;
  engine.setData?.('routeHop', `sign:${step.next}`);
  const c = highlight.connection || {};
  if (engine.travel) engine.travel(step.next, { label: c.label || label(step.next), arrive: c.arrive });
  else engine.enter(step.next);
}

/** AvatarController.as 196: a door is entered from within 300 px up or down. */
export const DOOR_REACH_Y = 300;

/**
 * PURE: whether the avatar, its feet at `feetY` (screen), can use the hop where the walk
 * ends. #442: a signpost only while the avatar's box overlaps the post up and down
 * (AvatarController.as 156-165 endPath: a signpost path ends in an interaction only when
 * the post is among the sprites the avatar touches, `_interaction_spV`; street-model.js
 * postReachY is that test); a door within DOOR_REACH_Y (AvatarController.as 195-199).
 * @param {{ kind: string, view?: { y?: number, signpost?: { h?: number } }, footY?: number }} hop
 */
export function hopInReach(hop, feetY) {
  if (!hop || !Number.isFinite(feetY)) return true;
  const footY = Number(hop.footY ?? hop.view?.y);
  if (!Number.isFinite(footY)) return true;
  if (hop.kind === 'sign') return postReachY(footY, hop.view?.signpost?.h, feetY);
  if (hop.kind === 'door') return Math.abs(feetY - footY) < DOOR_REACH_Y;
  if (hop.kind === 'goal') return Math.abs(feetY - footY) <= GOAL_NEAR_Y;
  return true;
}

function stepWalk(engine, now) {
  if (!walk) return;
  const p = engine.player;
  // #398: not any open panel (the Map, chat, Quests): only what ends the street walk ends this one.
  if (!p || !highlight || highlight.key !== walk.key || offWorld(engine) || engine.acting?.()) {
    stopWalk(engine, 'lost');
    return;
  }
  // I355: a vendor that wandered off is walked after.
  if (walk.kind === 'goal' && Math.abs(highlight.x - walk.x) > WALK_REACH && walkStillOurs(engine.userWalkGoal, walk.goalX)) {
    const { startedAt } = walk;
    if (!startWalk(engine, now)) return;
    walk.startedAt = startedAt;
  }
  const dx = walk.x - p.x;
  if (Math.abs(dx) <= WALK_REACH) {
    // #442: under the post on a lower floor, the walk stops there; you climb or jump the rest
    // (the client's path ended without an interaction, AvatarController.as 202-208).
    if (!hopInReach(highlight, p.y)) {
      stopWalk(engine, 'below');
      return;
    }
    stopWalk(engine, 'arrived');
    takeHop(engine);
    return;
  }
  // A key, a press on the street, a held window, a wall or a new walk ended the street walk.
  if (!walkStillOurs(engine.userWalkGoal, walk.goalX)) {
    stopWalk(engine, 'ended');
    return;
  }
  walk.dir = dx > 0 ? 1 : -1;
  if (Math.abs(p.x - walk.lastX) > 2) {
    walk.lastX = p.x;
    walk.lastMoveAt = now;
  } else if (now - walk.lastMoveAt > WALK_STALL_MS) {
    stopWalk(engine, 'stalled');
    return;
  }
  if (now - walk.startedAt > WALK_MAX_MS) stopWalk(engine, 'timeout');
}

/** GpsUI.onArrowClick. */
function arrowClick(engine) {
  if (!state.route) return;
  const step = currentStep(engine);
  const toGoal = highlight?.kind === 'goal';
  if (step.status === 'arrived' && !toGoal) {
    dropRoute(engine, { reason: 'closed' });
    return;
  }
  if (walk) {
    stopWalk(engine, 'again');
    return;
  }
  if ((step.status !== 'on' && !toGoal) || !highlight || offWorld(engine)) return;
  if (engine.busy?.() || engine.acting?.()) return;
  // onTick's clock (game.js features.tick passes Date.now()).
  startWalk(engine, Date.now());
  publish(engine);
}

/* ------------------------------------------------------------ refresh + data */

function publish(engine, step = currentStep(engine)) {
  if (!engine?.setData) return;
  const r = state.route;
  engine.setData('routeActive', r ? '1' : '0');
  engine.setData('routeDest', r ? r.destination : '');
  engine.setData('routeTo', r ? label(r.destination) : '');
  // #955: 1 while the card shows as its chip (an upright phone, not yet tapped open; syncGpsChip keeps it).
  if (!r) engine.setData('routeGpsChip', '0');
  engine.setData('routeNext', step.next ? step.say || label(step.next) : '');
  engine.setData('routeStatus', step.status);
  engine.setData('routePath', r?.path ? r.path.map(label).join('>') : '');
  engine.setData('routeSource', r ? r.source : '');
  engine.setData('routeQuest', r ? r.quest : '');
  engine.setData('routeSign', highlight?.kind === 'sign' ? `${Math.round(highlight.view.x)}:${highlight.board}` : '');
  engine.setData('routeSigns', highlight?.kind === 'sign' ? highlight.glows.map((g) => g.children.length).join('+') : '');
  engine.setData('routeDoor', highlight?.kind === 'door' ? `${Math.round(highlight.x)}:${label(highlight.door?.connect?.street || highlight.door?.connect?.tsid)}` : '');
  engine.setData('routeTransport', highlight?.kind === 'transport' || (highlight?.kind === 'door' && highlight.verb) ? `${Math.round(highlight.x)}:${highlight.verb}` : '');
  engine.setData('routeVia', highlight?.kind || '');
  engine.setData('routeWalk', walk ? `${walk.kind}:${Math.round(walk.x)}` : '');
  engine.setData('routeReached', String(state.reached));
  engine.setData('routeCleared', state.lastCleared || '');
  engine.setData('routeMode', pickMode ? 'pick' : '');
  const queued = routeStops(r);
  engine.setData('routeStopCount', String(queued.length));
  engine.setData('routeStopIndex', r ? String(routeStopIndex(r)) : '');
  // Austin 2026-12-11: the hops left and the legs, as the card counts them.
  const now = hopsNow(engine, step);
  engine.setData('routeHops', now ? `${now.hops.streets}+${now.hops.rides}=${now.hops.total}` : '');
  engine.setData('routeLegs', now ? now.legs.map((l) => `${l.kind}:${l.kind === 'ride' ? l.stops ?? '' : l.hops}`).join(',') : '');
  // #1190: Routes (shortest|streets), and 1 while a Streets only route is the shortest (no way on foot).
  // #1249: routeActivePref is the active route's own method (its per-route toggle, or the Settings default).
  engine.setData('routePref', routePref.get());
  engine.setData('routeActivePref', r ? effectiveRoutePref(r) : '');
  engine.setData('routeAltMode', hasAlternateRoute(engine, step) ? '1' : '0');
  engine.setData('routeNotOnFoot', notOnFoot(engine, step) ? '1' : '0');
  engine.setData('routeErrand', errandNow());
  const offer = nearerNow(engine);
  engine.setData('routeNearer', offer ? `${offer.street}:${offer.hops}` : '');
  const goal = goalOf(r);
  engine.setData('routeGoal', !goal ? '' : highlight?.kind === 'goal' ? `${goal.label}@${Math.round(highlight.x)}` : `${goal.label}${goal.met ? ':met' : ''}`);
}

function refresh(engine) {
  const step = currentStep(engine);
  const goal = goalTarget(engine, step);
  if (goal) placeGoal(engine, goal);
  else placeHighlight(engine, step.status === 'on' && !offWorld(engine) ? step.next : '');
  renderGps(engine, step);
  publish(engine, step);
  return step;
}

/* ------------------------------------------------------------ Map */

/** The "you" star on the hub map: its street and centre (map-graph.js renderHubMapSvg, hubYouPoints), or null. */
function mapYou(svg) {
  const street = svg.querySelector('g.map-street.current');
  const star = svg.querySelector('polygon.map-you');
  if (!street || !star) return null;
  // game.js followMapYou keeps the moved star's centre in data-you-at; else the star's top point is 14 above it.
  const moved = String(star.dataset?.youAt || '').split(',').map(Number);
  let at = moved.length === 2 && moved.every(Number.isFinite) ? { x: moved[0], y: moved[1] } : null;
  if (!at) {
    const top = String(star.getAttribute('points') || '').trim().split(/\s+/)[0]?.split(',').map(Number) || [];
    if (top.length === 2 && top.every(Number.isFinite)) at = { x: top[0], y: top[1] + 14 };
  }
  return at ? { tsid: street.getAttribute('data-tsid') || '', ...at } : null;
}

/** A neighbouring region's GO button centre on the hub map, or null. */
function mapGo(svg, hubId) {
  const go = [...svg.querySelectorAll('g.map-hub-go')].find((g) => g.getAttribute('data-hub') === String(hubId));
  const ring = go?.querySelector('circle.map-go-ring');
  const x = Number(ring?.getAttribute('cx'));
  const y = Number(ring?.getAttribute('cy'));
  return Number.isFinite(x) && Number.isFinite(y) && ring ? { x, y } : null;
}

/** Draw the route over the hub map that openMap just rendered. */
function decorateMap(engine) {
  if (typeof document === 'undefined') return;
  const svg = document.querySelector('#map-canvas svg.hub-map-svg');
  if (!svg) return;
  svg.classList.toggle('route-picking', pickMode);
  svg.querySelectorAll('.map-route').forEach((el) => el.remove());
  engine.setData?.('routeMapLines', '0');
  engine.setData?.('routeMapExit', '');
  engine.setData?.('routeMapPin', '');
  if (!state.route) return;
  const step = currentStep(engine);
  const remaining = step.status === 'arrived' ? [state.route.destination] : step.remaining.length ? step.remaining : state.route.path || [state.route.destination];
  const segments = [];
  let hubId = '';
  svg.querySelectorAll('g.map-street').forEach((g) => {
    const line = g.querySelector('line.map-seg');
    if (!line) return;
    const key = g.getAttribute('data-tsid') || '';
    hubId ||= hubOf(key);
    segments.push({ key, x1: Number(line.getAttribute('x1')), y1: Number(line.getAttribute('y1')), x2: Number(line.getAttribute('x2')), y2: Number(line.getAttribute('y2')) });
  });
  // #890: the route starts at the "you" star on your street and leaves by the GO buttons (MapHub.as drawSegmentPath).
  // G1363: streets whose lines don't meet join where you really leave and arrive (the street files' signposts and doors).
  if (!routeEnds) loadRouteEnds(engine);
  const draw = hubRouteDrawing(remaining, segments, hubOf, hubId, { you: mapYou(svg), goAt: (h) => mapGo(svg, h), ends: routeEndsFor });
  const ns = 'http://www.w3.org/2000/svg';
  const group = document.createElementNS(ns, 'g');
  group.setAttribute('class', 'map-route');
  const add = (tag, attrs) => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    group.appendChild(el);
    return el;
  };
  const all = [...draw.lines, ...draw.joins];
  for (const cls of ['map-route-under', 'map-route-line', 'map-route-ants']) {
    for (const l of all) add('line', { class: cls, x1: l.x1, y1: l.y1, x2: l.x2, y2: l.y2 });
  }
  const pinGroup = document.createElementNS(ns, 'g');
  pinGroup.setAttribute('class', 'map-route map-route-pins');
  if (draw.pin && sameStreet(remaining[remaining.length - 1], state.route.destination)) {
    const { x, y } = draw.pin;
    const pin = add('path', { class: 'map-route-pin', d: `M${x},${y} c-7,-9 -12,-14 -12,-21 a12,12 0 1 1 24,0 c0,7 -5,12 -12,21z` });
    const dot = add('circle', { cx: x, cy: y - 21, r: 4.5, fill: '#4a2408', 'pointer-events': 'none' });
    pinGroup.append(pin, dot);
  }
  // #1459: numbered waypoint badges for all queued stops visible on this hub map.
  const queuedStops = routeStops(state.route);
  if (queuedStops.length > 1) {
    const curIdx = routeStopIndex(state.route);
    const segByKey = new Map();
    for (const seg of segments) for (const a of tsidAliases(seg.key)) segByKey.set(a, seg);
    queuedStops.forEach((st, idx) => {
      if (idx === curIdx) return;
      const seg = segByKey.get(st);
      if (!seg) return;
      const mx = (seg.x1 + seg.x2) / 2;
      const my = (seg.y1 + seg.y2) / 2;
      const isDone = idx < curIdx || Boolean(state.route?.arrivedAt);
      const circle = document.createElementNS(ns, 'circle');
      circle.setAttribute('class', `map-route-wp-circle${isDone ? ' is-done' : ''}`);
      circle.setAttribute('cx', String(mx));
      circle.setAttribute('cy', String(my - 14));
      circle.setAttribute('r', '9.5');
      const txt = document.createElementNS(ns, 'text');
      txt.setAttribute('class', 'map-route-wp-text');
      txt.setAttribute('x', String(mx));
      txt.setAttribute('y', String(my - 14));
      txt.textContent = String(idx + 1);
      pinGroup.append(circle, txt);
    });
  }
  if (draw.exitHub) {
    const go = [...svg.querySelectorAll('g.map-hub-go')].find((g) => g.getAttribute('data-hub') === draw.exitHub);
    const ring = go?.querySelector('circle.map-go-ring');
    if (ring) add('circle', { class: 'map-route-exit', cx: ring.getAttribute('cx'), cy: ring.getAttribute('cy'), r: 27 });
  }
  // Under the labels, the "you" star and the GO rings, over the streets.
  const before = svg.querySelector('text.map-label') || svg.querySelector('.map-you') || null;
  svg.insertBefore(group, before);
  // The destination pin sits over the labels, under the GO rings and the "you" star (#1706).
  if (pinGroup.childNodes.length) svg.insertBefore(pinGroup, svg.querySelector('g.map-hub-go'));
  engine.setData?.('routeMapLines', String(draw.lines.length));
  engine.setData?.('routeMapExit', draw.exitHub);
  engine.setData?.('routeMapPin', draw.pin ? draw.pinVia || 'street' : '');
}

/** Clicks on the Map while "Set a destination" is on: route instead of travel. */
function bindMapCanvas(engine) {
  if (canvasBound || typeof document === 'undefined') return;
  const canvas = document.getElementById('map-canvas');
  if (!canvas) return;
  canvasBound = true;
  canvas.addEventListener('click', (e) => {
    if (!pickMode) return;
    const g = e.target?.closest?.('g.map-street');
    if (!g) return;
    e.stopPropagation();
    e.preventDefault();
    const tsid = g.getAttribute('data-tsid');
    const mode = pickMode;
    loadGraph().then(() => {
      pickMode = '';
      const res = mode === 'add'
        ? addStop(engine, { to: tsid, source: 'player', at: pickAt })
        : setRoute(engine, { to: tsid, source: 'player' });
      // G801: only closed roads in the way (or the street itself still being built): the card offers which to build.
      noRoadPick = !res.ok && res.error === ROUTE_TEXT.noRoad ? tsid : '';
      engine.setData?.('routeNoRoad', noRoadPick);
      if (!res.ok) {
        engine.toast?.(res.error, res.gated ? 6000 : 2600);
        redrawOpenMap(engine);
        return;
      }
      if (mode === 'add' && res.stopCount > 1) {
        const msg = addedLine(res, tsid);
        engine.toast?.(msg, 2600);
        engine.pushActivity?.(msg);
      } else {
        engine.pushActivity?.(`Destination set: ${label(res.route.destination)}.`);
      }
    });
  }, true);
}

/** "+ Add stop" (the end) or an Add here line (I584: `at` in the list): the next street picked on the Map goes there. */
function pickStop(engine, at) {
  pickMode = 'add';
  pickAt = at;
  routePlannerOpen = false;
  noRoadPick = '';
  engine.setData?.('routeMode', 'pick');
  loadGraph();
  engine.openMap?.();
}

/** "Added stop 3: Gregarious Grange." */
function addedLine(res, tsid) {
  return `Added stop ${(res.addedAt ?? res.stopCount - 1) + 1}: ${label(res.added || tsid)}.`;
}

/** PURE: the Map card's words while a stop is being picked. */
export function pickStopLine(stops, at, name, phone = false) {
  const press = phone ? 'Tap' : 'Click';
  const n = stops.length;
  if (!Number.isInteger(at) || at >= n) return `${press} a street to add it as stop ${n + 1} of ${ROUTE_MAX_STOPS}.`;
  if (at <= 0) return `${press} a street to stop at before ${name(stops[0])}.`;
  return `${press} a street to add it between ${name(stops[at - 1])} and ${name(stops[at])}.`;
}

/** I584 (ours): the thin line between two stops that puts a new one there. */
function addHereRow(engine, stops, at) {
  const li = document.createElement('li');
  li.className = 'map-rp-gap';
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.routeAddAt = String(at);
  b.textContent = '+ Add here';
  b.setAttribute('aria-label', at > 0 ? `Add a stop between ${label(stops[at - 1])} and ${label(stops[at])}` : `Add a stop before ${label(stops[at])}`);
  b.addEventListener('click', () => pickStop(engine, at));
  li.appendChild(b);
  return li;
}

function buildRoutePlanner(engine) {
  const panel = document.createElement('div');
  panel.className = 'map-route-planner';
  panel.id = 'map-route-planner';
  panel.dataset.routePlanner = '';
  panel.hidden = !routePlannerOpen;

  const r = state.route;
  const stops = routeStops(r);
  const curIdx = routeStopIndex(r);
  const arrived = Boolean(r?.arrivedAt);

  // Section 1: Active Route Queue
  const qSec = document.createElement('div');
  qSec.className = 'map-rp-sec';
  const qHead = document.createElement('div');
  qHead.className = 'map-rp-head';
  const qLabel = document.createElement('span');
  qLabel.textContent = stops.length
    ? (r?.routeName ? `${r.routeName} (${stops.length}/${ROUTE_MAX_STOPS})` : `Route stops (${stops.length}/${ROUTE_MAX_STOPS})`)
    : `Multi-stop route (0/${ROUTE_MAX_STOPS})`;
  const qActs = document.createElement('span');
  qActs.className = 'map-rp-head-acts';

  if (stops.length < ROUTE_MAX_STOPS) {
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.dataset.routeAddStop = '';
    addBtn.textContent = '+ Add stop';
    addBtn.title = 'Click a street on the map to add it to your route';
    addBtn.addEventListener('click', () => pickStop(engine, null));
    qActs.appendChild(addBtn);
  }
  if (stops.length) {
    const shareBtn = document.createElement('button');
    shareBtn.type = 'button';
    shareBtn.dataset.routeShareActive = '';
    shareBtn.textContent = 'Share';
    shareBtn.title = ROUTE_TEXT.shareTip;
    shareBtn.addEventListener('click', () => {
      shareRoute(engine);
    });
    qActs.appendChild(shareBtn);
  }
  qHead.append(qLabel, qActs);
  qSec.appendChild(qHead);

  if (stops.length) {
    const ol = document.createElement('ol');
    ol.className = 'map-rp-list';
    ol.setAttribute('aria-label', 'Active route stops');
    stops.forEach((tsid, i) => {
      if (!arrived && i >= curIdx && stops.length < ROUTE_MAX_STOPS) ol.appendChild(addHereRow(engine, stops, i));
      const li = document.createElement('li');
      const isDone = i < curIdx || (arrived && i === curIdx);
      const isCurrent = !arrived && i === curIdx;
      li.className = `map-rp-row${isCurrent ? ' is-current' : ''}${isDone ? ' is-done' : ''}`;
      li.dataset.routePlannerStop = String(i);
      const badge = document.createElement('span');
      badge.className = 'map-rp-badge';
      badge.textContent = isDone ? '✓' : String(i + 1);
      const info = document.createElement('span');
      info.className = 'map-rp-info';
      const title = document.createElement('span');
      title.className = 'map-rp-title';
      title.textContent = label(tsid);
      const sub = document.createElement('span');
      sub.className = 'map-rp-sub';
      const statusWord = isDone ? 'Done' : isCurrent ? 'Current leg' : 'Upcoming';
      const region = hubName(tsid);
      sub.textContent = region ? `${region} · ${statusWord}` : statusWord;
      info.append(title, sub);
      const acts = document.createElement('span');
      acts.className = 'map-rp-acts';
      if (stops.length > 1) {
        const up = document.createElement('button');
        up.type = 'button';
        up.textContent = '↑';
        up.title = 'Move stop up';
        up.setAttribute('aria-label', `Move ${label(tsid)} up`);
        up.disabled = i === 0;
        up.addEventListener('click', () => moveStop(engine, i, i - 1));
        const down = document.createElement('button');
        down.type = 'button';
        down.textContent = '↓';
        down.title = 'Move stop down';
        down.setAttribute('aria-label', `Move ${label(tsid)} down`);
        down.disabled = i === stops.length - 1;
        down.addEventListener('click', () => moveStop(engine, i, i + 1));
        acts.append(up, down);
      }
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.textContent = '×';
      rm.title = 'Remove stop';
      rm.setAttribute('aria-label', `Remove ${label(tsid)}`);
      rm.addEventListener('click', () => removeStop(engine, i));
      acts.appendChild(rm);
      li.append(badge, info, acts);
      ol.appendChild(li);
    });
    qSec.appendChild(ol);

    // Save current route form
    const saveForm = document.createElement('form');
    saveForm.className = 'map-rp-form';
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.maxLength = 48;
    nameInput.placeholder = 'Name this route';
    nameInput.value = r?.routeName || '';
    nameInput.setAttribute('aria-label', 'Route name');
    nameInput.dataset.routeSaveName = '';
    const saveBtn = document.createElement('button');
    saveBtn.type = 'submit';
    saveBtn.dataset.routeSaveSubmit = '';
    saveBtn.textContent = 'Save';
    saveForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const res = saveCurrentOrGivenRoute(engine, { name: nameInput.value });
      if (!res.ok) {
        engine.toast?.(res.error || 'Could not save route.', 2600);
        return;
      }
      engine.toast?.(`Saved route: ${res.route.name}.`, 2600);
    });
    saveForm.append(nameInput, saveBtn);
    qSec.appendChild(saveForm);
  } else {
    const empty = document.createElement('p');
    empty.className = 'map-rp-empty';
    empty.textContent = 'Pick up to 8 streets from the map or Resource Finder to build a multi-stop run.';
    qSec.appendChild(empty);
  }
  panel.appendChild(qSec);

  // Section 2: Saved Routes
  const saved = getSavedRoutes(engine);
  const sSec = document.createElement('div');
  sSec.className = 'map-rp-sec';
  const sHead = document.createElement('div');
  sHead.className = 'map-rp-head';
  sHead.innerHTML = `<span>Saved routes (${saved.length}/${SAVED_ROUTES_MAX})</span>`;
  sSec.appendChild(sHead);
  if (saved.length) {
    const ul = document.createElement('ul');
    ul.className = 'map-rp-list';
    ul.setAttribute('aria-label', 'Saved routes');
    for (const item of saved) {
      const li = document.createElement('li');
      li.className = 'map-rp-row';
      li.dataset.savedRouteId = item.id;
      const info = document.createElement('span');
      info.className = 'map-rp-info';
      const title = document.createElement('span');
      title.className = 'map-rp-title';
      title.textContent = item.name;
      const sub = document.createElement('span');
      sub.className = 'map-rp-sub';
      sub.textContent = `${item.stops.length} ${item.stops.length === 1 ? 'stop' : 'stops'}: ${item.stops.map(label).slice(0, 3).join(' -> ')}${item.stops.length > 3 ? ' ...' : ''}`;
      info.append(title, sub);
      const acts = document.createElement('span');
      acts.className = 'map-rp-acts';
      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.textContent = 'Load';
      loadBtn.dataset.savedRouteLoad = item.id;
      loadBtn.addEventListener('click', () => {
        loadGraph().then(() => {
          const res = loadSavedById(engine, item.id);
          if (!res.ok) {
            engine.toast?.(res.error || 'Could not load saved route.', res.gated ? 6000 : 2600);
            return;
          }
          routePlannerOpen = false;
          engine.toast?.(`Loaded route: ${item.name}.`, 2600);
          engine.pushActivity?.(`Loaded route: ${item.name} (${item.stops.length} ${item.stops.length === 1 ? 'stop' : 'stops'}).`);
          redrawOpenMap(engine);
        });
      });
      const shareBtn = document.createElement('button');
      shareBtn.type = 'button';
      shareBtn.textContent = 'Share';
      shareBtn.dataset.savedRouteShare = item.id;
      shareBtn.addEventListener('click', () => {
        shareRoute(engine, { id: item.id });
      });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.textContent = '×';
      delBtn.title = `Delete ${item.name}`;
      delBtn.setAttribute('aria-label', `Delete ${item.name}`);
      delBtn.dataset.savedRouteDelete = item.id;
      delBtn.addEventListener('click', () => {
        deleteSavedById(engine, item.id);
        engine.toast?.(`Deleted saved route: ${item.name}.`, 2400);
      });
      acts.append(loadBtn, shareBtn, delBtn);
      li.append(info, acts);
      ul.appendChild(li);
    }
    sSec.appendChild(ul);
  } else {
    const empty = document.createElement('p');
    empty.className = 'map-rp-empty';
    empty.textContent = ROUTE_TEXT.savedEmpty;
    sSec.appendChild(empty);
  }
  panel.appendChild(sSec);

  // I870: the favorite streets (map-hearts-feature.js): one click shows the street on its region's map.
  const hearts = engine.query?.('mapHearts', 'section', { onGo: () => { routePlannerOpen = false; } }, engine);
  if (hearts) panel.appendChild(hearts);

  // Section 3: Import Route
  const iSec = document.createElement('div');
  iSec.className = 'map-rp-sec';
  const iHead = document.createElement('div');
  iHead.className = 'map-rp-head';
  iHead.innerHTML = '<span>Import shared route</span>';
  iSec.appendChild(iHead);
  const impForm = document.createElement('form');
  impForm.className = 'map-rp-form';
  const impInput = document.createElement('input');
  impInput.type = 'text';
  impInput.placeholder = 'Paste route code or link';
  impInput.setAttribute('aria-label', 'Paste shared route code or link');
  impInput.dataset.routeImportInput = '';
  const impBtn = document.createElement('button');
  impBtn.type = 'submit';
  impBtn.dataset.routeImportSubmit = '';
  impBtn.textContent = 'Import';
  impForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = impInput.value;
    loadGraph().then(() => {
      const res = importRouteFromText(engine, { input: raw });
      if (!res.ok) {
        engine.toast?.(res.error || ROUTE_TEXT.importInvalid, 3200);
        return;
      }
      impInput.value = '';
      routePlannerOpen = false;
      const skipped = res.invalidCount ? ` (skipped ${res.invalidCount} unknown)` : '';
      const msg = `Imported ${res.stopCount} ${res.stopCount === 1 ? 'stop' : 'stops'}${res.route?.routeName ? `: ${res.route.routeName}` : ''}${skipped}.`;
      engine.toast?.(msg, 3400);
      engine.pushActivity?.(msg);
      redrawOpenMap(engine);
    });
  });
  impForm.append(impInput, impBtn);
  iSec.appendChild(impForm);
  panel.appendChild(iSec);

  return panel;
}

function mapCard(engine) {
  if (typeof document === 'undefined') return null;
  ensureStyle();
  bindMapCanvas(engine);
  const card = document.createElement('div');
  card.className = 'map-route-card';
  card.dataset.mapRoute = '';
  if (pickMode === 'add') card.dataset.mapRoutePick = '';
  const r = state.route;
  const step = currentStep(engine);
  const queuedStops = routeStops(r);
  // A quest run that shares this route (Warm and Smuggly's Contraband, G192: its Map card merged in here).
  const quest = engine.query?.('mapRouteCard', engine) || null;
  const shared = Boolean(quest && r && r.source === quest.source);
  const lead = quest?.icon
    ? `<img class="map-route-icon" src="${esc(quest.icon)}" alt="" aria-hidden="true">`
    : '<span class="map-route-swatch" aria-hidden="true"></span>';
  const lines = [];
  let head = '';
  /** #104: every stop's words, when the line had to count some of them. */
  let allStops = null;
  if (r) {
    const dest = `${label(r.destination)}${hubName(r.destination) ? ` (${hubName(r.destination)})` : ''}`;
    const text = gpsText(r, step, label);
    const rest = step.status === 'on' ? step.remaining.slice(1) : [];
    const stopTag = queuedStops.length > 1 ? ` (${ROUTE_TEXT.stopBadge(routeStopIndex(r), queuedStops.length)})` : '';
    head = shared ? quest.title : `${ROUTE_TEXT.to}${dest}${stopTag}`;
    // A subway hop reads "by subway" (map-routes.js isRide).
    const from = step.remaining[0];
    const hop = (t, i) => (isRide(roads(engine), ridesNow(engine), i ? rest[i - 1] : from, t) ? `${label(t)} (by subway)` : label(t));
    // #104: a long route names the next few stops, counts the rest, then the destination.
    const stops = rest.map(hop);
    const cut = routeStopsLine(stops);
    if (cut.hidden) allStops = stops;
    lines.push(rest.length > 1 ? `Route: ${cut.text}` : text.arrived ? ROUTE_TEXT.arrived : text.next);
    if (pickMode === 'add') {
      // I584: while you pick, the row is what to do and Cancel, so neither is cut off.
      head = '';
      lines[lines.length - 1] = pickStopLine(queuedStops, pickAt, label, isTouchDevice());
    }
    if (quest && !shared) lines.push(`${quest.title}. ${quest.text}`);
  } else if (quest) {
    head = quest.title;
    lines.push(quest.text);
  } else {
    lines.push(pickMode === 'add'
      ? `${isTouchDevice() ? 'Tap' : 'Click'} a street to add it as stop 1 of ${ROUTE_MAX_STOPS}.`
      : pickMode ? `${isTouchDevice() ? 'Tap' : 'Click'} a street to set it as your destination.` : 'No destination set.');
  }
  if (noRoadPick && !pickMode) lines.push(`No open road leads to ${label(noRoadPick)} yet.`);
  const nowhere = !r && !quest && !pickMode && !noRoadPick;
  // Check 2026-11-25 (R11): a region whose map shows unbuilt roads names its way in from where you are
  // (Xalanga's two open streets are reached from Yellow Yawning, in another region).
  const shownHub = hubOf(document.querySelector('#map-canvas g.map-street[data-tsid]')?.getAttribute('data-tsid') || '');
  const way = !pickMode && !noRoadPick && shownHub && !(r && hubOf(r.destination) === shownHub) ? wayInto(engine, shownHub) : null;
  const wayText = way?.entry ? wayInLine(engine, way) : way?.noRoad ? `${ROUTE_TEXT.noRoadInto}${hubName(hubStreets(shownHub)[0])} yet.` : '';
  // In the Map's one-line row it leads, in place of "No destination set.", so it is not cut off.
  if (wayText && !r && !quest) lines.splice(0, lines.length, wayText);
  else if (wayText) lines.push(wayText);
  if (nowhere && !wayText) card.dataset.mapRouteNone = ''; // style.css: a phone leaves "No destination set." out
  card.dataset.mapWayIn = way?.entry || (way?.noRoad ? 'none' : '');
  engine.setData?.('mapWayIn', way?.entry ? `${shownHub}:${way.entry}` : way?.noRoad ? `${shownHub}:none` : '');
  card.dataset.mapRouteQuest = quest ? quest.source : '';
  const body = `${lead}<div class="map-route-body">${head ? `<strong>${esc(head)}</strong><br>` : ''}${lines.map((l) => `<span>${esc(l)}</span>`).join('<br>')}</div>`;
  card.innerHTML = `${body}<span class="map-route-actions"></span>`;
  // MAPFRAME (Austin 2026-11-04): in the Map's row the route is one line cut short (style.css .map-bar):
  // its tip has the whole of it, and a click (or Enter) opens it out and back.
  const bodyEl = card.querySelector('.map-route-body');
  bodyEl.title = [head, ...lines].filter(Boolean).join('\n');
  bodyEl.tabIndex = 0;
  bodyEl.setAttribute('role', 'button');
  const showOpen = () => {
    bodyEl.toggleAttribute('data-open', routeLineOpen);
    bodyEl.setAttribute('aria-expanded', String(routeLineOpen));
  };
  showOpen();
  const flip = () => {
    routeLineOpen = !routeLineOpen;
    showOpen();
  };
  bodyEl.addEventListener('click', flip);
  bodyEl.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    flip();
  });
  const actions = card.querySelector('.map-route-actions');
  const button = (text, fn, pressed) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    if (pressed != null) b.setAttribute('aria-pressed', String(pressed));
    b.addEventListener('click', fn);
    actions.appendChild(b);
    return b;
  };
  // Another hub's destination: a button to its map (a door-only room in this hub is pinned on its street, G192).
  if (r && hubOf(r.destination) && document.querySelector('#map-canvas svg') && hubOf(r.destination) !== shownHub) {
    // MAPZOOM: its region opens zoomed in on it (game.js focusMapOn).
    button('Show destination', () => engine.openMap?.(hubOf(r.destination), { focus: r.destination }));
  }
  if (pickMode !== 'add') button('Set a destination', () => {
    pickMode = pickMode === 'set' ? '' : 'set';
    routePlannerOpen = false;
    noRoadPick = '';
    engine.setData?.('routeMode', pickMode ? 'pick' : '');
    loadGraph();
    engine.openMap?.();
  }, pickMode === 'set');
  if (pickMode === 'add') {
    button('Cancel', () => {
      pickMode = '';
      routePlannerOpen = queuedStops.length > 0;
      engine.setData?.('routeMode', '');
      engine.openMap?.();
    });
  }
  // I737 (Austin 2026-12-22: "surface it visibly"): Settings' Streets only, on the Map where it was looked for.
  // It shows how the route on it is planned, and a press changes the choice for this route and the next ones.
  const onStreets = (r && !r.arrivedAt ? effectiveRoutePref(r) : routePref.get()) === ROUTE_PREF_STREETS;
  const streetsChoice = ROUTE_PREF_CHOICES.find((c) => c.value === ROUTE_PREF_STREETS);
  const streetsBtn = button(streetsChoice.label, () => {
    const next = streetsBtn.getAttribute('aria-pressed') === 'true' ? ROUTE_PREF_SHORTEST : ROUTE_PREF_STREETS;
    routePref.set(next);
    setActiveRoutePref(engine, next);
    redrawOpenMap(engine);
    document.querySelector('#map-panel [data-route-streets-only]')?.focus?.({ preventScroll: true });
  }, onStreets);
  streetsBtn.hidden = pickMode === 'add';
  streetsBtn.dataset.routeStreetsOnly = '';
  streetsBtn.title = `${streetsChoice.hint} ${ROUTE_TEXT.streetsOnlyTip}`;
  // #1459 / #1392: floating planner popover for multi-stop queue, saved routes, and share/import.
  const planner = buildRoutePlanner(engine);
  card.appendChild(planner);
  const plannerBtn = button(
    queuedStops.length > 1 ? `Stops (${queuedStops.length}/${ROUTE_MAX_STOPS})` : 'Routes',
    () => {
      routePlannerOpen = !routePlannerOpen;
      if (routePlannerOpen) routeStopsOpen = false;
      planner.hidden = !routePlannerOpen;
      plannerBtn.setAttribute('aria-expanded', String(routePlannerOpen));
      const stopsEl = card.querySelector('#map-route-stops');
      if (stopsEl && routePlannerOpen) stopsEl.hidden = true;
    },
    routePlannerOpen,
  );
  plannerBtn.dataset.routePlannerToggle = '';
  plannerBtn.setAttribute('aria-expanded', String(routePlannerOpen));
  plannerBtn.setAttribute('aria-controls', planner.id);
  if (allStops) {
    // #104: the whole list in a box of its own that scrolls (style: .map-route-stops), over the map.
    const list = document.createElement('ol');
    list.className = 'map-route-stops';
    list.id = 'map-route-stops';
    list.setAttribute('aria-label', `All ${allStops.length} stops`);
    list.innerHTML = allStops.map((t, i) => `<li${i === allStops.length - 1 ? ' class="is-destination"' : ''}>${esc(t)}</li>`).join('');
    list.hidden = !routeStopsOpen;
    card.appendChild(list);
    const toggle = button(routeStopsOpen ? 'Hide stops' : `All ${allStops.length} stops`, () => {
      routeStopsOpen = !routeStopsOpen;
      if (routeStopsOpen) {
        routePlannerOpen = false;
        planner.hidden = true;
        plannerBtn.setAttribute('aria-expanded', 'false');
      }
      list.hidden = !routeStopsOpen;
      toggle.textContent = routeStopsOpen ? 'Hide stops' : `All ${allStops.length} stops`;
      toggle.setAttribute('aria-expanded', String(routeStopsOpen));
      engine.setData?.('routeStops', routeStopsOpen ? String(allStops.length) : '');
    });
    toggle.dataset.routeStopsToggle = '';
    toggle.setAttribute('aria-expanded', String(routeStopsOpen));
    toggle.setAttribute('aria-controls', list.id);
    actions.prepend(toggle);
  } else {
    routeStopsOpen = false;
  }
  if (r && pickMode !== 'add') {
    button('Clear route', () => dropRoute(engine, { reason: 'closed' }));
  }
  // G801: the street projects that open the way, in the Projects sheet's Roads to a region.
  if (noRoadPick && !pickMode) {
    const to = noRoadPick;
    button('Roads to build', () => {
      noRoadPick = '';
      engine.query?.('projectsPanel', 'ahead', engine, to);
    }).dataset.routeAhead = to;
  }
  // Check 2026-11-25: the way in as a route (drawn on every map it crosses, and the GPS), or the roads to build.
  if (way?.entry) {
    const to = way.entry;
    button('Show the way', () => {
      const res = setRoute(engine, { to, source: 'player' });
      if (!res.ok) engine.toast?.(res.error, res.gated ? 6000 : 2600);
      else engine.pushActivity?.(`Destination set: ${label(res.route.destination)}.`);
    }).dataset.routeWayIn = to;
  } else if (way?.noRoad) {
    const hub = shownHub;
    button('Roads to build', () => engine.query?.('projectsPanel', 'ahead', engine, `h:${hub}`)).dataset.routeAhead = `h:${hub}`;
  }
  if (pickMode) roomPicker(engine, card, shownHub);
  // openMap renders the SVG before it asks for cards, so the route can go on now.
  decorateMap(engine);
  return card;
}

/**
 * G198: "Set a destination" can only pick a street the hub map draws, so the
 * rooms behind doors on this hub's streets (the Hell Bar, Vicar's Peak, the
 * subway stations, Jethimadh Tower's rooms) are listed under the route card
 * to pick from. The client had no such list (map-routes.js doorRooms): this
 * is the remake's way in to rooms the hub maps leave out.
 */
function roomsInHub(hubId) {
  if (!hubId) return [];
  return (worldRoads()?.rooms || [])
    .filter((row) => hubOf(row.street) === String(hubId))
    .map((row) => ({ ...row, label: label(row.room), streetLabel: label(row.street), viaLabel: label(row.via) }))
    .sort((a, b) => a.streetLabel.localeCompare(b.streetLabel) || a.label.localeCompare(b.label));
}

function roomPicker(engine, card, hubId) {
  const list = roomsInHub(hubId);
  engine.setData?.('routeRooms', list.map((row) => row.label).join('|'));
  if (!list.length) return;
  const wrap = document.createElement('div');
  wrap.className = 'map-route-rooms';
  wrap.dataset.mapRouteRooms = String(list.length);
  const head = document.createElement('span');
  head.className = 'map-route-rooms-head';
  head.textContent = 'Behind doors:';
  wrap.appendChild(head);
  for (const row of list) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.room = row.room;
    b.textContent = row.label;
    const through = row.via === row.street ? `a door on ${row.streetLabel}` : `${row.viaLabel}, off ${row.streetLabel}`;
    b.title = `Through ${through}${row.locked ? ' (it needs a key)' : ''}`;
    b.setAttribute('aria-label', `Set ${row.label} as your destination, through ${through}`);
    if (row.locked) b.classList.add('locked');
    b.addEventListener('click', () => loadGraph().then(() => pickRoom(engine, row.room)));
    wrap.appendChild(b);
  }
  card.appendChild(wrap);
}

/** A room from the list: a player route to it, as a street click in pick mode sets one. */
function pickRoom(engine, room) {
  const mode = pickMode;
  pickMode = '';
  const res = mode === 'add'
    ? addStop(engine, { to: room, source: 'player', at: pickAt })
    : setRoute(engine, { to: room, source: 'player' });
  if (!res.ok) {
    engine.toast?.(res.error, res.gated ? 6000 : 2600);
    redrawOpenMap(engine);
    return res;
  }
  if (mode === 'add' && res.stopCount > 1) {
    const msg = addedLine(res, room);
    engine.toast?.(msg, 2600);
    engine.pushActivity?.(msg);
  } else {
    engine.pushActivity?.(`Destination set: ${label(res.route.destination)}.`);
  }
  return res;
}

/* ------------------------------------------------------------ QA + shared URL */

function urlRouteSetup(engine) {
  if (urlRouteDone) return;
  let candidate = '';
  try {
    const search = String(globalThis.location?.search || '');
    const hash = String(globalThis.location?.hash || '');
    if (/(?:^|[?&])route=/i.test(search)) candidate = search;
    else if (/(?:^|[#&])route=/i.test(hash)) candidate = hash;
  } catch { /* ignore */ }
  if (!candidate) return;
  urlRouteDone = true;
  // A link from the web chat (/play/online/#route=<streets>): read once, so a reload does not ask again.
  if (candidate.startsWith('#')) {
    try { history.replaceState(history.state, '', location.pathname + location.search); } catch { /* the hash stays */ }
  }
  // I1371: it shows its card, and your own route stays until you say so. Its name is not shown: no word filter has read an address.
  loadGraph().then(() => engine.afterStreetCard?.()).then(() => {
    const decoded = decodeRouteShare(candidate, { validStreet: (t) => validKnownStreet(engine, t) });
    if (decoded.ok) openSharedRoute(engine, { stops: decoded.stops });
    else engine.toast?.(decoded.error, 3600);
  });
}

function demoSetup(engine) {
  if (demoDone) return;
  const to = engine.param?.('routedemo');
  if (!to) return;
  demoDone = true;
  loadGraph().then(() => {
    const res = setRoute(engine, { to, source: 'player' });
    // &subwaypapers=1 (subway-feature) grants Your Papers a moment after boot: a route only the subway
    // gets to waits for it (a few tries, onTick), so a preview can start with a subway route planned.
    if (!res?.ok && res?.gated && engine.param?.('subwaypapers') === '1' && demoTries < 20) {
      demoTries += 1;
      demoRetryAt = Date.now() + 1000;
    }
  });
}

/**
 * &routeautoplay=1: stand at each highlighted signpost or door, then travel on.
 * &routeautoplay=arrow: click the GPS arrow on each street and let it walk you.
 */
function autoplay(engine, now) {
  const mode = engine.param?.('routeautoplay');
  if ((mode !== '1' && mode !== 'arrow') || !state.route) return;
  if (engine.busy?.() || engine.questDialogueOpen?.()) return;
  // Quest-room conversations and award cards are not part of busy(): hold for them too.
  if (typeof document !== 'undefined' && document.querySelector('#qi-dialogue:not([hidden]), #award-screen:not([hidden])')) {
    if (auto.at) auto.at = now;
    return;
  }
  const step = currentStep(engine);
  if (step.status !== 'on' || !highlight?.view) return;
  const key = `${engine.streetTsid}>${step.next}`;
  const stepMs = Number(engine.param('routestepms')) || 2500;
  if (mode === 'arrow') {
    // One click per street, after a beat to see the GPS.
    if (auto.key !== key) {
      auto = { key, at: now };
      return;
    }
    if (auto.at && !walk && now - auto.at > Math.min(stepMs, 1200)) {
      auto.at = 0;
      // #955: on an upright phone the first tap only opens the chip into the card.
      if (gpsIsChip()) openGpsCard(engine);
      if (typeof document !== 'undefined') document.querySelector('#route-gps .route-gps-arrow')?.click();
      else arrowClick(engine);
    }
    return;
  }
  if (auto.key !== key) {
    auto = { key, at: now };
    engine.player.x = highlight.x - (highlight.kind === 'sign' ? 40 : 0);
    engine.player.vx = 0;
    engine.snapCamera?.();
    return;
  }
  if (auto.at && now - auto.at > stepMs) {
    auto.at = 0;
    takeHop(engine);
  }
}

/* ------------------------------------------------------------ feature */

function applyStreetEnter(engine) {
  const from = state.route ? enterFrom(engine) : null;
  if (from) {
    const res = enterStreet(state, roads(engine) || {}, from.tsid, { offWorld: from.offWorld, rides: ridesNow(engine), allRides: rides, oneWay, startCut: cutHere(engine), onFoot: onFootFor(engine, effectiveRoutePref(state.route)) });
    // #2207: before project_world arrives online, never discard a route as unreachable on unknown roads.
    if (!roadsReady(engine) && res.events.includes('unreachable')) {
      nearer = null;
      refresh(engine);
      return;
    }
    state = res.state;
    // #1018: a saved route to a street no road reaches (a player's Axis Denyde) went on load or here: Glitch's line, once.
    if (res.events.includes('unreachable')) engine.toast?.(ROUTE_TEXT.cantGetThere, 6000);
    if (res.events.includes('stop-advanced')) {
      engine.achievement?.('map_destination_reached', 1);
      engine.playSound?.('COMPLETE_QUEST_REQUIREMENT', { volume: 0.35 });
      const msg = ROUTE_TEXT.stopArrivedNext(label(res.arrivedStop), label(res.nextStop), res.stopIndex, res.stopCount);
      engine.toast?.(msg, 4000);
      engine.pushActivity?.(msg);
    }
    if (res.events.includes('arrived')) {
      // locations/location.js 310-313: pc.quests_inc_counter('map_dest_reached', 1).
      engine.achievement?.('map_destination_reached', 1);
      engine.playSound?.('COMPLETE_QUEST_REQUIREMENT', { volume: 0.35 });
      if (res.events.includes('route-complete')) {
        const msg = ROUTE_TEXT.routeComplete(label(state.route?.destination || from.tsid));
        engine.toast?.(msg, 4000);
        engine.pushActivity?.(msg);
      }
    }
    if (res.events.length) engine.save?.();
  }
  nearer = findNearer(engine);
  refresh(engine);
}

/**
 * #2207: called by street-jobs-feature when msg:project_world arrives (or street closures change).
 * Recovers an active route that was off-path / reroute-failed before the world's roads were known,
 * or replans around any street on the remaining path that turned out to be under construction,
 * refreshing the GPS arrow, signpost glow, and open Map.
 */
function handleWorldReady(engine) {
  const e = engine || engineRef;
  if (!e) return false;
  const run = () => {
    const r = state.route;
    if (r && !r.arrivedAt && e.streetTsid) {
      const graph = roads(e) || {};
      const step = currentStep(e);
      const pathBlocked = step.status === 'on' && (step.remaining || []).slice(1).some((t) => isClosed(graph, t));
      if (step.status === 'off' || !r.path?.length) {
        clearHighlight();
        applyStreetEnter(e);
      } else if (pathBlocked) {
        clearHighlight();
        const res = replanCurrentLeg(e);
        if (!res.ok) refresh(e);
      } else {
        nearer = findNearer(e);
        refresh(e);
      }
      checkGate(e);
      aimSign(e);
      pointArrow(e);
    } else if (r) {
      refresh(e);
    }
    redrawOpenMap(e);
    return true;
  };
  if (streetGraphLoaded()) return run();
  loadGraph().then(run);
  return true;
}

export const mapRoutesFeature = {
  id: MAP_ROUTES_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    lastDead = null;
    lastGate = null;
    pickMode = '';
    routePlannerOpen = false;
    urlRouteDone = false;
    demoDone = false;
    demoRetryAt = 0;
    demoTries = 0;
    canvasBound = false;
    auto = { at: 0, key: '' };
    setRouteStreetNames((t) => namedPlace(t, engine)?.label || '');
    loadGraph().then(() => refresh(engine));
  },

  /** I1371, a route's link clicked in chat (chat-game-links-feature): its card. */
  openSharedRoute(what, engine) {
    return openSharedRoute(engine, what);
  },

  save() {
    // #1190: Routes goes with the route (js/route-pref.js), written only when it is Streets only.
    const base = routePref.get() === ROUTE_PREF_STREETS ? { ...state, prefer: ROUTE_PREF_STREETS } : state;
    return { ...base, saved: savedRoutes.map((r) => ({ ...r, stops: [...r.stops] })) };
  },

  restore(slice) {
    routePref.load(parseRoutePref(slice?.prefer));
    state = normalizeRouteState(slice || {});
    // A save from before routes were saved with the character takes the list this browser kept (v0.115.0).
    savedRoutes = Array.isArray(slice?.saved) ? cleanSavedRoutes(slice.saved) : loadSavedRoutes();
  },

  /**
   * The host API for other modules: engine.query('mapRoute', action, opts, engine).
   * 'set' needs the graph; before it loads, the route waits for it.
   */
  /** snaprims (Austin 2026-12-12): the route glow is a guide, not the street: a Snap leaves it out (game.js withoutHighlights). */
  snapHighlights() {
    return (highlight?.glows || highlight?.rims || (highlight?.glow ? [highlight.glow] : [])).filter((g) => g && !g.destroyed);
  },

  mapRoute(action, opts, engine) {
    if (action === 'get') return state.route;
    // #1010: the street the GPS points to next (its loading picture is fetched ahead), or ''.
    if (action === 'next') return state.route ? currentStep(engine).next || '' : '';
    if (action === 'stops') {
      const stops = routeStops(state.route);
      return { stops, stopIndex: routeStopIndex(state.route), routeName: state.route?.routeName || '' };
    }
    if (action === 'here') return goalHere(engine, opts || {});
    if (action === 'errand') return setErrand(engine, opts?.text);
    if (action === 'find') return findNearest(engine, opts || {});
    if (action === 'wayIn') return wayInto(engine, opts?.hubId);
    if (action === 'setPref') return setActiveRoutePref(engine, opts?.prefer);
    if (action === 'clear') return dropRoute(engine, opts || {});
    if (action === 'set') {
      if (streetGraphLoaded()) return setRoute(engine, opts || {});
      loadGraph().then(() => setRoute(engine, opts || {}));
      return { ok: true, pending: true };
    }
    if (action === 'addStop') {
      if (streetGraphLoaded()) return addStop(engine, opts || {});
      loadGraph().then(() => addStop(engine, opts || {}));
      return { ok: true, pending: true };
    }
    if (action === 'setStops') {
      const list = Array.isArray(opts) ? opts : opts?.stops || [];
      const extra = Array.isArray(opts) ? {} : (opts || {});
      if (streetGraphLoaded()) return setStops(engine, list, extra);
      loadGraph().then(() => setStops(engine, list, extra));
      return { ok: true, pending: true };
    }
    if (action === 'removeStop') return removeStop(engine, opts?.index);
    if (action === 'moveStop') return moveStop(engine, opts?.fromIndex, opts?.toIndex);
    if (action === 'savedList') return getSavedRoutes(engine);
    if (action === 'saveRoute') return saveCurrentOrGivenRoute(engine, opts || {});
    if (action === 'loadSaved') {
      if (streetGraphLoaded()) return loadSavedById(engine, opts?.id);
      loadGraph().then(() => loadSavedById(engine, opts?.id));
      return { ok: true, pending: true };
    }
    if (action === 'deleteSaved') return deleteSavedById(engine, opts?.id);
    if (action === 'shareRoute') return shareRouteData(engine, opts || {});
    if (action === 'importRoute') {
      if (streetGraphLoaded()) return importRouteFromText(engine, opts || {});
      loadGraph().then(() => importRouteFromText(engine, opts || {}));
      return { ok: true, pending: true };
    }
    return null;
  },

  /** #2207: street-jobs calls this once msg:project_world arrives (or street closures change). */
  mapRoutesWorldReady(engine) {
    return handleWorldReady(engine);
  },

  onStreetEnter(street, engine) {
    streetHere = street || null;
    airborne = false;
    // #955: each street starts with the chip on an upright phone.
    gpsOpen = false;
    // On a community map a route your character brought along leads nowhere ("Return to world for directions").
    if (state.route && communityMap() && !travelAllowed(communityMap(), state.route.destination)) state = clearRoute(state, { reason: 'community-map' }).state || { ...state, route: null };
    lastHudKey = '';
    stopWalk(engine);
    // The glow layer outlives the street (G200): a glow left there goes now.
    clearHighlight();
    auto = { at: 0, key: '' };
    demoSetup(engine);
    urlRouteSetup(engine);
    const apply = () => applyStreetEnter(engine);
    if (streetGraphLoaded()) apply();
    else loadGraph().then(apply);
  },

  onStreetClear(engine) {
    stopWalk(engine);
    // The glow layer outlives the street (G200): take the glow out of it.
    clearHighlight();
  },

  onTick(_dtMs, now, engine) {
    if (!engine.started) return;
    const dead = Boolean(hellFeature.isDead?.());
    if (lastDead !== null && dead !== lastDead) {
      state = dead ? croakRoute(state) : resurrectRoute(state);
      engine.save?.();
      refresh(engine);
    }
    lastDead = dead;
    if (state.route?.quest && engine.questState && !questActive(engine, state.route.quest)) {
      dropRoute(engine, { reason: 'quest-done' });
    }
    if (highlight?.glow && !highlight.glow.destroyed) {
      highlight.glow.alpha = 0.8 + 0.2 * Math.sin(now / 260);
      if (highlight.kind === 'door') syncDoorGlow(highlight, engine);
    }
    checkLanding(engine);
    followGoal(engine);
    stepWalk(engine, now);
    if (now - lastPublish > 120) {
      lastPublish = now;
      // Doors (doors-feature) and signposts can register after the street is entered: look again.
      if (state.route && !highlight && streetGraphLoaded() && engine.streetTsid && now - lastLook > 400) {
        lastLook = now;
        refresh(engine);
      }
      checkGate(engine);
      if (demoRetryAt && now >= demoRetryAt && !state.route) {
        demoRetryAt = 0;
        demoDone = false;
        demoSetup(engine);
      }
      aimSign(engine);
      pointArrow(engine);
      syncGpsChip(engine);
      // #1911: an upright phone shows the route as a chip, so the offer is said there, once a street.
      const offer = nearerNow(engine);
      if (offer && !offer.said && gpsIsChip()) {
        offer.said = true;
        engine.toast?.(`${ERRAND_TEXT.nearer(label(offer.street), offer.hops)}. Tap the route to change it.`, 5000);
      }
    }
    autoplay(engine, now);
  },

  /** #1216: after a GPU context restore, re-bake static GPS route glow RenderTextures cleanly. */
  onContextRestored(engine) {
    if (!highlight) return;
    if (highlight.kind === 'door' && highlight.bakedTex) {
      highlight.bakedKey = null;
      syncDoorGlow(highlight, engine);
    } else if (highlight.kind === 'sign' && highlight.bakedTextures?.length) {
      clearHighlight();
      refresh(engine);
    }
  },

  mapCards(engine) {
    const card = mapCard(engine);
    return card ? [card] : [];
  },

  /** QA / tests. */
  _state() {
    return state;
  },
  _takeNearer: (engine) => takeNearer(engine),
  _reset() {
    state = createRouteState();
    nearer = null;
    savedRoutes = [];
    walk = null;
    clearHighlight();
    gps = null;
    errandEditing = false;
    lastDead = null;
    pickMode = '';
    routePlannerOpen = false;
    urlRouteDone = false;
    demoDone = false;
    demoRetryAt = 0;
    demoTries = 0;
    lastHudKey = '';
    legsOpen = false;
    airborne = false;
    oneWayAt = { tsid: '', ways: null, key: null };
    lastGate = null;
    routePref.load(parseRoutePref(''));
  },
  /** Tests: a plain adjacency map, or signpost-graph.json as fetched ({ streets, doors, doorKeys }): the game's street graph (js/street-graph.js). */
  _setGraph(g) {
    _useStreetGraph(g);
  },
  /** Tests (report 82): one-way-roads.json as fetched, or null for none. */
  _setOneWay(json) {
    oneWay = json ? oneWayRoads(json) : null;
  },
  /** Tests (G198): the rooms behind doors listed for a hub, and picking one. */
  _roomsInHub(hubId) {
    return roomsInHub(hubId);
  },
  _pickRoom(engine, room) {
    return pickRoom(engine, room);
  },
  _setPickMode(on) {
    pickMode = on === 'add' ? 'add' : on ? 'set' : '';
    pickAt = null;
  },
  /** QA / tests: the GPS arrow click, and one walk step. */
  _arrowClick(engine) {
    arrowClick(engine);
  },
  _stepWalk(engine, now) {
    stepWalk(engine, now);
  },
  _highlight() {
    return highlight;
  },
  _glowLayer() {
    return glowLayer;
  },
  _walk() {
    return walk;
  },
};

