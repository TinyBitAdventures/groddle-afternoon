/**
 * Resource Finder (Groddle__Resource_Finder_design 2026-12-13; out of the Testers' Lab for everyone 2026-12-19):
 * Pure rules: fuzzy search across things/items/made-not-found,
 * single-pass routeDistances ranking into Open / Being built / No way from here,
 * per-region counts, and Item Info card "Where to find it" summary. No DOM, no Pixi.
 */

import { getGameDayKey } from './game-day.js?v=fbd5cf0d';
import { closedNow, routeDistances, streetGraph } from './street-graph.js?v=f8e1e050';
import { offMapStreet, unlistedStreet } from './map-graph.js?v=e08dc3f1';

export const FINDER_FEATURE_ID = 'resource-finder';
export const FINDER_HARVEST_KEY = 'groddle_finder_harvests_v1';
export const FINDER_DATA_URL = 'assets/content/finder.json';

export const FINDER_KIND_ORDER = Object.freeze([
  'Rocks',
  'Trees and plants',
  'Things to harvest',
  'Animals',
  'Gardens',
  'Shrines',
  'Vendors',
  'Mailboxes',
  'Subway',
]);

export const FINDER_HARVESTABLE_KINDS = Object.freeze([
  'Rocks',
  'Trees and plants',
  'Things to harvest',
  'Animals',
  'Gardens',
]);

export const FINDER_COMMON_IDS = Object.freeze([
  'rock_metal_1',
  'rock_beryl_1',
  'wood_tree',
  'peat_1',
  'npc_piggy',
  'npc_chicken',
]);

export const FINDER_TEXT = Object.freeze({
  placeholder: 'Search a place or a thing',
  thingsGroup: 'Things to find',
  placesGroup: 'Regions and streets',
  openSection: 'Open from here',
  buildingSection: 'Being built',
  unreachableSection: 'No way from here',
  openOnly: 'Open only',
  exitFind: 'Exit Find',
  here: 'Here',
  nearestTag: 'NEAREST',
  harvestedToday: 'Harvested today',
  footer: (startLabel) => `Nearest first, on foot from ${startLabel}. Counts are each street's total; online streets are shared.`,
  /** Trees online (js/finder-day.js): one count a game day, today's or, until it is in, the day before's. */
  footerDay: (startLabel, today = true) => `Nearest first, on foot from ${startLabel}. ${today
    ? 'Trees were counted at the start of today and are counted again each new day.'
    : 'Trees were counted at the start of the day before this one.'}`,
  setDest: 'Set as Destination',
  addStop: 'Add Stop',
  stopQueued: (n) => `Stop #${n}`,
  teleportHere: 'Teleport Here',
  getInfo: 'Get information',
  goToBoard: 'Go to the board',
  showMore: (n) => `Show ${n} more`,
  hops: (n) => (n === 0 ? 'Here' : `${n} ${n === 1 ? 'street' : 'streets'}`),
  onceBuilt: (n) => `${n} once built`,
  countWord: (thing, n) => `${n} ${n === 1 ? (thing.unit || 'spot') : (thing.units || 'spots')}`,
  summary: (streets, regions, open) => `On ${streets} ${streets === 1 ? 'street' : 'streets'} in ${regions} ${regions === 1 ? 'region' : 'regions'} · ${open} open from here`,
  routeNote: (thing, n) => `${thing.name} · ${n} here`,
  activitySet: (streetName, thingName) => `Destination set: ${streetName}, for ${thingName}.`,
  activityAddStop: (n, streetName, thingName) => (n > 1
    ? `Added stop ${n}: ${streetName}, for ${thingName}.`
    : `Destination set: ${streetName}, for ${thingName}.`),
  noMatch: (q, suggest) => suggest
    ? `Nothing on the streets is called "${q}". Did you mean ${suggest}?`
    : `Nothing on the streets is called "${q}".`,
  noneOpen: (thing, blocker) => blocker
    ? `No open road reaches ${thing.name} from here yet. The way runs through ${blocker}, which is still being built.`
    : `No open road reaches ${thing.name} from here yet.`,
  fromHomeNote: 'Return to the world to continue on your path.',
});

/* ------------------------------------------------------------------ */
/* Only streets the Map shows                                         */
/* ------------------------------------------------------------------ */

/**
 * Every street a region map draws for everyone, as G tsids: map-places.json `drawn` (hub id -> the
 * streets map-graph.js drawnStreetsOf keeps, so not invisible_to_outsiders: MapHub.as drawStreet 634-640).
 */
export function finderDrawnStreets(mapPlaces) {
  const out = new Set();
  for (const list of Object.values(mapPlaces?.drawn || {})) for (const t of list || []) out.add(String(t).replace(/^L/, 'G'));
  return out;
}

/**
 * Whether the Map shows a street, by the Map street search's rule (map-graph.js mapSearchStreets, #1153):
 * never one left out (unlistedStreet); else drawn on a region map, or a block off the maps (a Quarter or
 * treehouse block, offMapStreet) whose parent street is drawn. `drawn` is finderDrawnStreets' Set.
 */
export function finderMapShows(tsid, drawn, hubId = '') {
  const g = String(tsid || '').replace(/^L/, 'G');
  if (!g || unlistedStreet(g, hubId)) return false;
  if (drawn.has(g)) return true;
  const parent = offMapStreet(g);
  return Boolean(parent && !unlistedStreet(parent.tsid, parent.hubId) && drawn.has(String(parent.tsid).replace(/^L/, 'G')));
}

/**
 * #1837: apply completed community street-upgrade overrides (shrine Giant swaps like Grand Mile
 * Lem -> Pot, plus added mining rocks or animals) on top of the static finder catalog so Resource
 * Finder agrees with the Hub Map and Closest Shrine across all upgradeable streets.
 */
export function finderCatalogWithOverrides(catalog, overrides) {
  if (!catalog || !Array.isArray(overrides) || !overrides.length) return catalog;
  const shrineByStreet = new Map();
  const extraCounts = new Map();
  for (const o of overrides) {
    const tsid = G(o?.tsid);
    if (!tsid) continue;
    if (o.giantId) shrineByStreet.set(tsid, String(o.giantId));
    const counts = o.counts || {};
    const baseCounts = o.baseCounts || {};
    for (const [cls, raw] of Object.entries(counts)) {
      const n = Number(raw) || 0;
      const b = Number(baseCounts[cls]) || 0;
      if (n > b) {
        if (!extraCounts.has(cls)) extraCounts.set(cls, new Map());
        extraCounts.get(cls).set(tsid, n);
      }
    }
  }
  if (!shrineByStreet.size && !extraCounts.size) return catalog;

  let anyChanged = false;
  const things = (catalog.things || []).map((th) => {
    if (!th) return th;
    if (th.kind === 'Shrines' && typeof th.id === 'string' && th.id.startsWith('shrine_') && shrineByStreet.size) {
      const giant = th.id.slice('shrine_'.length);
      let changed = false;
      const next = [];
      const seen = new Set();
      for (const pair of th.streets || []) {
        const t = G(pair[0]);
        if (shrineByStreet.has(t) && shrineByStreet.get(t) !== giant) {
          changed = true;
          continue;
        }
        seen.add(t);
        next.push(pair);
      }
      for (const [tsid, targetGiant] of shrineByStreet.entries()) {
        if (targetGiant === giant && !seen.has(tsid)) {
          next.push([tsid, 1]);
          changed = true;
        }
      }
      if (changed) {
        anyChanged = true;
        return { ...th, streets: next };
      }
      return th;
    }
    const extras = extraCounts.get(th.id);
    if (extras && extras.size) {
      let changed = false;
      const next = [];
      const seen = new Set();
      for (const pair of th.streets || []) {
        const t = G(pair[0]);
        seen.add(t);
        if (extras.has(t) && extras.get(t) > pair[1]) {
          next.push([pair[0], extras.get(t)]);
          changed = true;
        } else {
          next.push(pair);
        }
      }
      for (const [tsid, n] of extras.entries()) {
        if (!seen.has(tsid)) {
          next.push([tsid, n]);
          changed = true;
        }
      }
      if (changed) {
        anyChanged = true;
        return { ...th, streets: next };
      }
    }
    return th;
  });

  return anyChanged ? { ...catalog, things } : catalog;
}

/**
 * #1834, #1857 (Austin 2026-12-25: counts "updated once per 'happy new day'"): the catalog with its trees
 * as the day's count has them (js/finder-day.js `streets`: tsid -> tree class -> how many stand, those
 * grown in the street's Patches included). A street the count covers for a tree takes its number, and one
 * where none stand is left out; a street with trees grown by players joins the list where `shows(tsid)`
 * says the Map draws it. A street or tree the count does not cover keeps the built number.
 */
export function finderCatalogWithDay(catalog, streets, shows = () => false) {
  if (!catalog || !streets) return catalog;
  const counted = new Map();
  for (const [tsid, row] of Object.entries(streets)) {
    for (const [cls, n] of Object.entries(row)) {
      if (!counted.has(cls)) counted.set(cls, new Map());
      counted.get(cls).set(G(tsid), n);
    }
  }
  const things = (catalog.things || []).map((th) => {
    const now = counted.get(th?.id);
    if (!now) return th;
    const next = [];
    const seen = new Set();
    for (const [raw, built] of th.streets || []) {
      const t = G(raw);
      seen.add(t);
      const n = now.has(t) ? now.get(t) : built;
      if (n > 0) next.push([raw, n]);
    }
    for (const [t, n] of now) if (n > 0 && !seen.has(t) && shows(t)) next.push([t, n]);
    return { ...th, streets: next, dayCount: true };
  });
  return { ...catalog, things };
}

/**
 * The catalog with only streets the Map shows (Egret Taun Towers Basement, a tower basement the Map
 * hides, is not a Community Garden to find): a thing left with none goes, and so do item sources and
 * made-not-found hints that pointed at it. `drawn` null (map-places.json did not load) keeps the catalog.
 */
export function finderCatalogForMap(catalog, drawn, streetIndex = null) {
  if (!catalog || !drawn) return catalog;
  const meta = streetIndex?.streets || streetIndex || {};
  const things = [];
  for (const th of catalog.things || []) {
    const streets = (th.streets || []).filter(([t]) => finderMapShows(t, drawn, String(meta[G(t)]?.hubId || '')));
    if (streets.length) things.push(streets.length === th.streets.length ? th : { ...th, streets });
  }
  const kept = new Set(things.map((t) => t.id));
  const items = {};
  for (const [cls, it] of Object.entries(catalog.items || {})) {
    const sources = (it.sources || []).filter((id) => kept.has(id));
    if (sources.length) items[cls] = sources.length === it.sources.length ? it : { ...it, sources };
  }
  const made = Object.fromEntries(Object.entries(catalog.made || {}).filter(([, m]) => !m.findId || kept.has(m.findId)));
  return { ...catalog, things, items, made };
}

/* ------------------------------------------------------------------ */
/* Search & Fuzzy Matching                                            */
/* ------------------------------------------------------------------ */

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** True when strings a and b are within Levenshtein distance 1 (handles single typos like "metl", "berly"). */
export function withinOneTypo(a, b) {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (la < 3 || lb < 3 || Math.abs(la - lb) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) { i += 1; j += 1; continue; }
    edits += 1;
    if (edits > 1) return false;
    if (la > lb) i += 1;
    else if (lb > la) j += 1;
    else { i += 1; j += 1; }
  }
  if (i < la || j < lb) edits += 1;
  return edits <= 1;
}

function tokenMatch(queryTokens, targetNorm) {
  const words = targetNorm.split(' ').filter(Boolean);
  for (const qt of queryTokens) {
    if (targetNorm.includes(qt)) continue;
    if (!words.some((w) => withinOneTypo(qt, w) || (qt.length >= 4 && withinOneTypo(qt, w.slice(0, qt.length))))) {
      return false;
    }
  }
  return true;
}

function kindRank(kind) {
  const i = FINDER_KIND_ORDER.indexOf(kind);
  return i >= 0 ? i : FINDER_KIND_ORDER.length;
}

/**
 * Search finder catalog for things, yielded items, and made-not-found recipes.
 * Empty query returns all indexed resources grouped by kind and sorted by name.
 * Typed queries deduplicate exact item+thing matches so each resource appears at most once.
 * Returns { hits: Array, didYouMean: Thing|null }.
 */
export function searchFinder(catalog, rawQuery, { limit } = {}) {
  if (!catalog || !Array.isArray(catalog.things)) return { hits: [], didYouMean: null };
  const q = norm(rawQuery);
  const byId = new Map(catalog.things.map((t) => [t.id, t]));

  if (!q) {
    const all = catalog.things
      .filter((t) => t && t.streets?.length > 0)
      .slice()
      .sort((a, b) => kindRank(a.kind) - kindRank(b.kind) || (a.name || '').localeCompare(b.name || ''))
      .map((t) => ({ type: 'thing', id: t.id, thing: t, score: 100 }));
    const cap = Number.isFinite(limit) && limit > 0 ? limit : all.length;
    return { hits: all.slice(0, cap), didYouMean: null };
  }

  const maxHits = Number.isFinite(limit) && limit > 0 ? limit : 60;
  const tokens = q.split(' ').filter(Boolean);
  const scored = [];
  const byThingIdx = new Map();

  // 1. Direct thing matches (exact name, prefix, substring, keyword)
  for (const t of catalog.things) {
    if (!t.streets?.length) continue;
    const nName = norm(t.name);
    const nPlural = norm(t.plural);
    const nWords = norm(`${t.name} ${t.plural} ${t.words || ''}`);
    let score = 0;
    if (nName === q || nPlural === q) score = 1000;
    else if (nName.startsWith(q) || nPlural.startsWith(q)) score = 850;
    else if (nName.includes(q) || nPlural.includes(q)) score = 700;
    else if (tokens.every((tk) => nWords.includes(tk))) score = 520;
    if (score > 0) {
      byThingIdx.set(t.id, scored.length);
      scored.push({ type: 'thing', id: t.id, thing: t, score });
    }
  }

  // 2. Yielded item matches ("Chunk of Metal Rock", "Plank", "Meat", "Pick")
  // Deduplicate against direct thing matches so exact item+thing pairs never appear twice.
  for (const [cls, info] of Object.entries(catalog.items || {})) {
    const nItem = norm(`${info.name} ${cls.split('_').join(' ')}`);
    const nItemName = norm(info.name);
    let score = 0;
    if (nItemName === q) score = 760;
    else if (nItemName.startsWith(q)) score = 640;
    else if (tokens.every((tk) => nItem.includes(tk))) score = 480;
    if (score <= 0) continue;
    const primaryId = (info.sources || []).find((sid) => byId.has(sid) && byId.get(sid).streets.length > 0);
    if (!primaryId) continue;
    const thing = byId.get(primaryId);
    const hit = {
      type: 'item',
      id: cls,
      itemName: info.name,
      icon: info.icon || thing.icon,
      thing,
      score,
    };
    if (byThingIdx.has(primaryId)) {
      const idx = byThingIdx.get(primaryId);
      const existing = scored[idx];
      const sameName = nItemName === norm(thing.name) || nItemName === norm(thing.plural);
      if (!sameName && score > existing.score) {
        scored[idx] = hit;
      }
      continue;
    }
    byThingIdx.set(primaryId, scored.length);
    scored.push(hit);
  }

  // 3. Made-not-found matches ("Plain Metal Ingot", "Tin", "Board", etc.)
  for (const [cls, m] of Object.entries(catalog.made || {})) {
    const nMade = norm(`${m.name} ${cls.split('_').join(' ')}`);
    let score = 0;
    if (norm(m.name) === q) score = 740;
    else if (norm(m.name).startsWith(q)) score = 600;
    else if (tokens.every((tk) => nMade.includes(tk))) score = 460;
    if (score <= 0) continue;
    const thing = byId.get(m.findId) || null;
    scored.push({
      type: 'made',
      id: cls,
      name: m.name,
      icon: m.icon,
      how: m.how,
      thing,
      score,
    });
  }

  scored.sort((a, b) => b.score - a.score || (a.thing?.name || '').localeCompare(b.thing?.name || ''));
  const hits = scored.slice(0, maxHits);

  // Fuzzy "Did you mean?" when exact/substring returned nothing
  let didYouMean = null;
  if (!hits.length) {
    for (const t of catalog.things) {
      if (!t.streets?.length) continue;
      if (tokenMatch(tokens, norm(`${t.name} ${t.plural} ${t.words || ''}`))) {
        didYouMean = t;
        break;
      }
    }
  }
  return { hits, didYouMean };
}

/* ------------------------------------------------------------------ */
/* I511: Per-Street Daily Harvest Status ("Harvested today / Ready")  */
/* ------------------------------------------------------------------ */

const ORE_TO_ROCK = Object.freeze({
  metal_rock: 'rock_metal_1',
  beryl: 'rock_beryl_1',
  dullite: 'rock_dullite_1',
  sparkly: 'rock_sparkly_1',
});

export function isHarvestableFinderThing(thing) {
  return Boolean(thing && FINDER_HARVESTABLE_KINDS.includes(thing.kind));
}

/**
 * Map a game achievement/verb event counter (feature-host onEvent) to a Resource Finder thingId,
 * or null if the counter is not a street resource harvest.
 */
export function finderThingFromEvent(counter) {
  const c = String(counter || '').trim();
  if (!c) return null;
  // Mining
  const mined = /^nodes_mined:([a-z0-9_]+)$/.exec(c);
  if (mined && ORE_TO_ROCK[mined[1]]) return ORE_TO_ROCK[mined[1]];
  const rockVerb = /^(rock_(?:metal|beryl|dullite|sparkly))_\d+:mine$/.exec(c);
  if (rockVerb) return `${rockVerb[1]}_1`;
  // Trants & trees
  const trant = /^trants_harvested:(trant_(?:fruit|bean|bubble|egg|gas|spice))$/.exec(c);
  if (trant) return trant[1];
  const trantVerb = /^(trant_(?:fruit|bean|bubble|egg|gas|spice)):harvest$/.exec(c);
  if (trantVerb) return trantVerb[1];
  if (c === 'completed_harvest:wood_tree' || c === 'wood_tree:harvest') return 'wood_tree';
  if (c === 'paper_tree:harvest') return 'paper_tree';
  // Resource nodes
  if (c === 'dirt_pile:dig') return 'dirt_pile';
  if (c === 'dust_trap:rummage') return 'dust_trap';
  if (c === 'peat_1:harvest' || c === 'peat_1:dig') return 'peat_1';
  if (c === 'mortar_barnacle:scrape') return 'mortar_barnacle';
  if (c === 'jellisac:scoop') return 'jellisac';
  if (c === 'ice_knob:scrape' || c === 'ice:ice_received') return 'ice_knob';
  // Animals
  if (c === 'npc_piggy:nibble') return 'npc_piggy';
  if (c === 'npc_chicken:squeeze' || c === 'chicken:squoze') return 'npc_chicken';
  if (c === 'npc_butterfly:milk') return 'npc_butterfly';
  if (c === 'npc_batterfly:feed' || c === 'guano:pickup') return 'npc_batterfly';
  if (c === 'npc_firefly:catch' || c === 'npc_firefly:whistle' || c === 'firefly:catch') return 'npc_firefly';
  if (c === 'npc_salmon:catch' || c === 'salmon:catch') return 'npc_salmon';
  if (c === 'npc_sloth:knock' || c === 'npc_sloth:feed' || c === 'snail:pickup') return 'npc_sloth';
  // Gardens: crop beds and herb beds (#1629)
  if (c.startsWith('herb_harvest:')) return 'herb_garden';
  if (c.startsWith('garden_harvest:') || c === 'garden_plot:harvest') return 'community_garden';
  return null;
}

export function loadFinderHarvests(now = Date.now(), storage = globalThis.localStorage) {
  const day = getGameDayKey(now);
  try {
    const raw = storage?.getItem?.(FINDER_HARVEST_KEY);
    if (!raw) return { day, streets: {} };
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.day !== day || typeof parsed.streets !== 'object' || !parsed.streets) {
      return { day, streets: {} };
    }
    return { day, streets: parsed.streets };
  } catch {
    return { day, streets: {} };
  }
}

export function recordFinderHarvest(tsid, thingId, { now = Date.now(), storage = globalThis.localStorage } = {}) {
  const street = G(tsid);
  const tid = String(thingId || '').trim();
  const state = loadFinderHarvests(now, storage);
  if (!street || !tid) return state;
  if (!state.streets[street] || typeof state.streets[street] !== 'object') {
    state.streets[street] = {};
  }
  state.streets[street][tid] = Number(now) || Date.now();
  try {
    storage?.setItem?.(FINDER_HARVEST_KEY, JSON.stringify(state));
  } catch { /* ignore storage errors */ }
  return state;
}

export function streetHarvestStatus(harvests, tsid, thingId, { now = Date.now() } = {}) {
  const street = G(tsid);
  const tid = String(thingId || '').trim();
  if (!street || !tid || !harvests) return 'ready';
  if (harvests.day !== getGameDayKey(now)) return 'ready';
  return Number(harvests.streets?.[street]?.[tid]) > 0 ? 'harvested' : 'ready';
}

/* ------------------------------------------------------------------ */
/* Single-Pass Distance Ranking (Open / Being Built / Unreachable)    */
/* ------------------------------------------------------------------ */

const G = (t) => String(t || '').replace(/^L/, 'G');

/**
 * Rank every street that has `thingId` into three sections from `fromTsid`:
 * - open: reachable on currently open roads (nearest first, ties -> more count, Here pinned first)
 * - building: unreachable on open roads, but reachable once closed street projects are built
 * - unreachable: no graph path from here (locked door / teleport-only / off-graph)
 */
export function rankFinderStreets(catalog, thingId, {
  graph = null,
  fromTsid = '',
  closedStreets = null,
  streetIndex = null,
  hubNames = null,
  boardForStreet = null,
  visitedFn = null,
  harvests = null,
  harvestedFn = null,
  now = Date.now(),
} = {}) {
  const thing = catalog?.things?.find((t) => t.id === thingId) || null;
  if (!thing) {
    return { thing: null, open: [], building: [], unreachable: [], byHub: {}, totalStreets: 0, totalRegions: 0, nearest: null };
  }
  const trackHarvest = isHarvestableFinderThing(thing);

  const from = G(fromTsid);
  const effectiveGraph = graph && closedStreets != null ? streetGraph(graph, { closed: closedStreets }) : graph;
  const closed = effectiveGraph ? closedNow(effectiveGraph) : new Set(closedStreets || []);
  const streetsMeta = streetIndex?.streets || streetIndex || {};

  // Two single-pass BFS walks: open-only and full-world ignoring closures
  const openDist = effectiveGraph && from ? routeDistances(effectiveGraph, from) : new Map();
  const allDist = effectiveGraph && from ? routeDistances(streetGraph(effectiveGraph, { closed: [] }), from) : new Map();

  const open = [];
  const building = [];
  const unreachable = [];
  const byHub = {};
  const regionSet = new Set();

  for (const [rawTsid, count] of thing.streets || []) {
    const tsid = G(rawTsid);
    const meta = streetsMeta[tsid] || {};
    const hubId = String(meta.hubId || '');
    const hubName = (hubNames && hubNames[hubId]) || meta.hubName || 'Ur';
    const label = meta.label || tsid;
    if (hubId) regionSet.add(hubId);
    if (!byHub[hubId]) byHub[hubId] = { hubId, hubName, total: 0, open: 0, building: 0 };
    byHub[hubId].total += 1;

    const visited = typeof visitedFn === 'function' ? Boolean(visitedFn(tsid)) : false;
    const harvestStatus = trackHarvest
      ? (typeof harvestedFn === 'function'
        ? (harvestedFn(tsid, thing.id) ? 'harvested' : 'ready')
        : (harvests ? streetHarvestStatus(harvests, tsid, thing.id, { now }) : 'ready'))
      : null;
    const isHere = Boolean(from && tsid === from);
    const dOpen = isHere ? 0 : (openDist.has(tsid) ? openDist.get(tsid) : null);
    const dAll = isHere ? 0 : (allDist.has(tsid) ? allDist.get(tsid) : null);

    if (dOpen !== null && !closed.has(tsid)) {
      byHub[hubId].open += 1;
      open.push({ tsid, label, hubId, hubName, count, hops: dOpen, here: isHere, visited, harvestStatus, status: 'open' });
    } else if (dAll !== null || closed.has(tsid)) {
      byHub[hubId].building += 1;
      const board = typeof boardForStreet === 'function' ? boardForStreet(tsid) : null;
      building.push({
        tsid,
        label,
        hubId,
        hubName,
        count,
        hops: dAll,
        here: false,
        visited,
        harvestStatus,
        status: 'building',
        boardTsid: board?.boardTsid || null,
        boardLabel: board?.boardLabel || '',
        blockerLabel: board?.blockerLabel || (closed.has(tsid) ? label : ''),
      });
    } else {
      unreachable.push({ tsid, label, hubId, hubName, count, hops: null, here: false, visited, harvestStatus, status: 'unreachable' });
    }
  }

  const sortOpen = (a, b) => (a.here ? -1 : b.here ? 1 : a.hops - b.hops || b.count - a.count || a.label.localeCompare(b.label));
  const sortBuild = (a, b) => ((a.hops ?? 9999) - (b.hops ?? 9999)) || b.count - a.count || a.label.localeCompare(b.label);
  const sortUnreach = (a, b) => b.count - a.count || a.label.localeCompare(b.label);

  open.sort(sortOpen);
  building.sort(sortBuild);
  unreachable.sort(sortUnreach);

  return {
    thing,
    open,
    building,
    unreachable,
    byHub,
    totalStreets: (thing.streets || []).length,
    totalRegions: regionSet.size,
    nearest: open[0] || null,
  };
}

/** Resolve a natural source + nearest street for an item class TSID (Item Info card "Where to find it"). */
export function finderForItem(catalog, classTsid, rankOpts = {}) {
  if (!catalog || !classTsid) return null;
  const cls = String(classTsid);
  const direct = catalog.things?.find((t) => t.id === cls && t.streets?.length > 0) || null;
  const itemRow = catalog.items?.[cls] || null;
  const sourceId = direct
    ? direct.id
    : (itemRow?.sources || []).find((sid) => catalog.things?.some((t) => t.id === sid && t.streets?.length > 0));
  if (!sourceId) return null;
  const ranked = rankFinderStreets(catalog, sourceId, rankOpts);
  if (!ranked.thing || !ranked.totalStreets) return null;
  return {
    thing: ranked.thing,
    nearest: ranked.nearest,
    openCount: ranked.open.length,
    totalStreets: ranked.totalStreets,
    buildingCount: ranked.building.length,
    ranked,
  };
}
