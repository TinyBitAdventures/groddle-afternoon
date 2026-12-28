/**
 * COMMUNITY MAPS: the visit being played (js/map-routines.js createVisit), one a page, and where it is kept.
 *
 * A map with quests, items, badges or recipes of its own (js/map-real.js REAL_KEYS) is remembered in this browser,
 * one record a map and version:
 *
 *   groddle-map:<map id>:<version, or draft>   { v: 2, visit: the visit's save(), real: what it gave you in the
 *                                              game's own systems (features/map-real-feature.js) }, under MEMORY_MAX
 *   groddle-map:index                          which maps are kept and since when; the oldest go past MAPS_KEPT
 *
 * A map play is a practice copy (js/practice-mode.js), whose storage is a fresh one a tab; that file lets these
 * keys, and only these, through to the browser's own. Nothing in them is the player's saved game, and what comes
 * back is checked against the map. A map with none of those keeps nothing, as before.
 */
import { communityMap, mapGuide, mapStory } from './community-map.js?v=d452f4a4';
import { createVisit, plainWorld } from './map-routines.js?v=10922ab7';

export const MEMORY_PREFIX = 'groddle-map:';
export const MEMORY_V = 2;
export const MEMORY_MAX = 64000;
export const MAPS_KEPT = 30;
/** ms: how often a visit that keeps changing is written down. */
const EVERY = 1000;

let visit = null;
let whose = '';
let store = null;
let written = '';
let writtenAt = 0;
let over = false;
let world = null;
let keeper = null;

/** PURE: the key a map's visit is kept under. */
export function memoryKey(id, version = null) {
  const word = (v) => String(v).replace(/[^A-Za-z0-9._-]/g, '').slice(0, 64);
  return `${MEMORY_PREFIX}${word(id)}:${word(version || 'draft')}`;
}

/** The game as a visit sees it, and what it gave that is to be remembered: { save(), load(data, now) }. */
export function setVisitWorld(next, keep = null) {
  world = next;
  keeper = keep;
}

const box = () => { try { return globalThis.localStorage || null; } catch { return null; } };

function read(s, key) {
  try {
    const raw = s?.getItem(key);
    return raw && raw.length <= MEMORY_MAX ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** The kept maps, oldest gone past the most there may be. */
function index(s, key, now) {
  try {
    const was = read(s, `${MEMORY_PREFIX}index`);
    const rows = Object.entries(was && typeof was === 'object' && !Array.isArray(was) ? was : {}).filter(([k, at]) => k.startsWith(MEMORY_PREFIX) && Number.isFinite(at) && k !== key);
    rows.sort((a, b) => b[1] - a[1]);
    for (const [k] of rows.splice(MAPS_KEPT - 1)) s.removeItem(k);
    s.setItem(`${MEMORY_PREFIX}index`, JSON.stringify(Object.fromEntries([[key, now], ...rows])));
  } catch { /* full or blocked: the visit itself is what matters */ }
}

const packed = () => JSON.stringify({ v: MEMORY_V, visit: visit.save(), real: keeper?.save() || {} });

/**
 * The visit to the map being played, opened once a map (and version) and taken up where it was left if this
 * browser has it. Every feature that needs it asks here, whichever comes first.
 */
export function openVisit({ storage = box(), now = Date.now() } = {}) {
  const map = communityMap();
  const story = mapStory();
  const plan = story?.plan || null;
  const id = `${map?.id || story?.id || mapGuide()?.title || ''}#${map?.version ?? ''}`;
  if (visit && whose === id) return visit;
  visit = createVisit({ world: world || plainWorld(), inline: new Set(plan?.things.keys()), things: plan?.things, streets: plan?.streets });
  whose = id;
  store = null;
  over = false;
  if (!plan?.keeps) return visit;
  for (const p of plan.people) { visit.know(p.key, p.n); visit.stood(p.key, p.x, p.y); }
  store = { s: storage, key: memoryKey(story.id, story.version) };
  const kept = read(storage, store.key);
  if (kept?.v === MEMORY_V) {
    visit.load(kept.visit, now);
    keeper?.load(kept.real && typeof kept.real === 'object' && !Array.isArray(kept.real) ? kept.real : {}, now);
  }
  written = packed();
  index(storage, store.key, now);
  return visit;
}

/** The visit going on, or null. */
export const visitNow = () => visit;

/** Whether all of `when` hold now (the map's own conditions: gadgets, effects, roads). */
export const holdsNow = (when) => !when?.length || Boolean(visit?.all('', when));

/** Write the visit down if it changed, at most once a second (`force`: now, the page is going). */
export function keepVisit(now = Date.now(), force = false) {
  if (!store || over || (!force && now - writtenAt < EVERY)) return false;
  writtenAt = now;
  try {
    const raw = packed();
    if (raw === written || raw.length > MEMORY_MAX) return false;
    written = raw;
    store.s?.setItem(store.key, raw);
    return true;
  } catch {
    return false;
  }
}

/** Whether this map is remembered at all. */
export const remembers = () => Boolean(store);

/** Forget this map: nothing more is written, so the page opened again starts it over. */
export function forgetVisit() {
  if (!store) return;
  over = true;
  try { store.s?.removeItem(store.key); } catch { /* blocked: then nothing was kept */ }
}

/** Tests. */
export function resetVisit() {
  visit = null;
  whose = '';
  store = null;
  over = false;
  written = '';
  writtenAt = 0;
}
