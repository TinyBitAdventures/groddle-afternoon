/**
 * I345 (Austin 2026-12-16; asked for by players, #945): one search over everything you keep, from
 * anywhere: the pack and its bags, and every cabinet, refrigerator, display box and furniture store in
 * your house, Tower, apartment, treehouse and model home. One row an item, its total, and each place that holds some.
 *
 * Glitch's Inventory Search (InventorySearch.as, js/ui/pack-row.js) knew only the pack and its bags, and
 * drew one row a stack. Ours answers "where did I put it?" and "how many have I got?" together. It only
 * ever looks: nothing is taken, moved or counted differently by a search.
 *
 * Rules only here (no DOM, no engine): the ranking, the totals, the order of the places and the words.
 * The window is js/ui/finder-window.js, the game side js/features/item-finder-feature.js.
 *
 * A place: { key, zone, floor, floorLabel, label, alias, here, kind, icon, order, used, capacity, holds }
 * (`holds`: a display box's contents in words, where a cabinet has slots)
 * A stack: { cls, label, count, icon, place (a place's key), slot, inBag }
 * A home thing (#1529): { cls, label, alias, icon, count, kind ('piece' furniture standing in a room, 'stack'
 *   a thing set down on a shelf, a table or the floor), zone, floor, floorLabel, here, id (the piece's uid or
 *   the stack's id in the save), x (where in the room) }
 */

import { HOME_KINDS, ROOM_KINDS } from './home-kinds.js?v=42b72604';

/** The search's letters before it answers (the client's: SuperSearch.as 972-979, WorldModel.as 470). */
export const FINDER_MIN_CHARS = 2;
/** Most item rows drawn (a two-letter search over a full house). */
export const FINDER_MAX_ROWS = 60;

/** The skill that looks through walls: "seeing around corners, up ladders and through walls" (inc_data_skills.js 1155). */
export const FINDER_LOOK_SKILL = 'eyeballery_1';

/** Where a place can be, nearest to you first. */
export const FINDER_ZONES = Object.freeze([
  Object.freeze({ id: 'you', label: 'On you' }),
  Object.freeze({ id: 'house', label: 'House' }),
  Object.freeze({ id: 'tower', label: 'Tower' }),
  // Each kind of home with rooms (js/home-kinds.js); which one of them it is, is the place's `floor`.
  ...ROOM_KINDS.map((id) => Object.freeze({ id, label: HOME_KINDS[id].noun[0].toUpperCase() + HOME_KINDS[id].noun.slice(1) })),
]);
const ZONE_LABEL = Object.fromEntries(FINDER_ZONES.map((z) => [z.id, z.label]));
const ZONE_ORDER = Object.fromEntries(FINDER_ZONES.map((z, i) => [z.id, i]));

export const FINDER_TEXT = Object.freeze({
  title: 'Find your things',
  placeholder: 'What are you looking for?',
  close: 'Close search',
  all: 'All',
  storage: 'Storage',
  everywhere: 'Everywhere you keep things',
  oneMore: 'Type one more letter.',
  start: 'Type what you are looking for.',
  nothing: (q) => `You don't have anything called “${q}”.`,
  nothingStored: (q) => `Nothing called “${q}” in storage.`,
  home: (n) => `In your home (${n.toLocaleString('en-US')})`,
  nothingHere: (q, zone) => `Nothing called “${q}” in ${zone}. Try All.`,
  places: (n) => `${n} places`,
  slots: (used, capacity) => `${used} of ${capacity} slots`,
  inRoom: 'in this room',
  /** #1529: a thing in the room you stand in, pointed at as a display box is (home-storage-feature finderShow). */
  pointAt: (label, dx) => `${label}: ${!Number.isFinite(dx) ? 'in this room' : Math.abs(dx) < 80 ? 'right here' : dx < 0 ? 'to your left' : 'to your right'}.`,
  yourPack: 'Your pack',
  rock: 'Magic Rock',
  furnitureStore: 'Furniture storage',
  furnitureUse: 'Open Decorate at home to put it in a room.',
  furnitureHere: 'It is in furniture storage. Open Decorate to put it in a room.',
  look: 'Look inside',
  lookNote: "Just a look. You can take things out when you're there.",
  lookSkill: 'With the Eyeballery skill you can look inside from anywhere.',
  noWay: 'There is no way there from here right now.',
  go: Object.freeze({ house: 'Go to your house', houseUp: (floor) => `Go to the ${floor}`, tower: 'Go to your Tower', ...Object.fromEntries(ROOM_KINDS.map((id) => [id, `Go to your ${HOME_KINDS[id].noun}`])) }),
  shut: 'Close',
});

const words = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

/** PURE: how well a name answers a query: 0 starts with it, 1 a later word does, 2 holds it, -1 not at all. */
export function finderRank(name, query) {
  const n = words(name);
  const q = words(query);
  if (!q || !n.includes(q)) return -1;
  if (n.startsWith(q)) return 0;
  return n.includes(` ${q}`) ? 1 : 2;
}

/** PURE: where a place is, in words: "On you", "House, second floor", "Tower, Workshop", "Apartment". */
export function finderWhere(place) {
  const zone = ZONE_LABEL[place?.zone] || '';
  // I893: your own name for your house (`homeName`), whose floors have the labels; another home's comes with its address.
  return place?.zone !== 'you' ? [zone, place?.homeName, place?.floorLabel].filter(Boolean).join(', ') : zone;
}

/** PURE: nearest first: on you, the room you stand in, then house, Tower, apartment, treehouse, model home, floor by floor. */
export function finderNear(a, b) {
  const step = (p) => (p.zone === 'you' ? 0 : p.here ? 1 : 2);
  return step(a) - step(b) || ZONE_ORDER[a.zone] - ZONE_ORDER[b.zone] || (a.floor || 0) - (b.floor || 0) || (a.order || 0) - (b.order || 0);
}

/** PURE: the zones that have any place, in order, for the filter chips. */
export function finderZones(places) {
  const has = new Set((places || []).map((p) => p.zone));
  return FINDER_ZONES.filter((z) => has.has(z.id));
}

/**
 * PURE: the item rows for a query: one an item (a class under one name, so a named Cubimal or a script to
 * one street is its own row), best match first, then by name. Each has its total and its places nearest
 * first, a place's stacks of the item counted together (its `slot` the first of them).
 * @returns {{ key: string, cls: string, label: string, icon: string, total: number,
 *   hits: { place: object, count: number, slot: number, inBag: string }[] }[]}
 */
export function finderItems(stacks, places, query, { zone = '' } = {}) {
  if (words(query).length < FINDER_MIN_CHARS) return [];
  const byKey = new Map((places || []).map((p) => [p.key, p]));
  const rows = new Map();
  for (const s of stacks || []) {
    const place = byKey.get(s.place);
    const count = Math.max(0, Math.floor(Number(s.count) || 0));
    if (!place || !count || (zone && place.zone !== zone)) continue;
    const rank = finderRank(s.label, query);
    if (rank < 0) continue;
    const key = `${s.cls}|${words(s.label)}`;
    let row = rows.get(key);
    if (!row) rows.set(key, row = { key, cls: s.cls, label: s.label, icon: s.icon || '', rank, total: 0, hits: [] });
    row.total += count;
    const inBag = s.inBag || '';
    const hit = row.hits.find((h) => h.place === place && h.inBag === inBag);
    if (hit) hit.count += count;
    else row.hits.push({ place, count, slot: Number.isInteger(s.slot) ? s.slot : -1, inBag });
  }
  const out = [...rows.values()];
  for (const row of out) row.hits.sort((a, b) => finderNear(a.place, b.place));
  return out.sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label)).slice(0, FINDER_MAX_ROWS);
}

/**
 * PURE: the places themselves for a query, by their name or where they are ("fridge", "tower"), nearest
 * first; with no query, all of them. The pack is no row: it is on screen.
 */
export function finderPlaces(places, query, { zone = '' } = {}) {
  const q = words(query);
  return (places || [])
    .filter((p) => p.kind !== 'pack' && p.kind !== 'rock' && p.kind !== 'store' && (!zone || p.zone === zone))
    .filter((p) => {
      if (!q) return true;
      const rank = finderRank([p.label, p.alias, ZONE_LABEL[p.zone], p.homeName, p.floorLabel].filter(Boolean).join(' '), q);
      return rank === 0 || rank === 1;
    })
    .sort(finderNear);
}

/** PURE: a place's name for one hit: "Refrigerator", or "Bigger Bag in the Cabinet" for a stack in a stored bag. */
export function finderHitName(hit) {
  const label = hit?.place?.label || '';
  return hit?.inBag ? `${hit.inBag} in the ${label}` : label;
}

/**
 * #1529 (Austin 2026-12-18, pick A, "maybe turned off by default with an option to expand"; I345): the
 * furniture standing in your rooms and the things set down on shelves, tables and floors that answer a query,
 * for the window's folded "In your home" group under the storage results. One row a thing a room (a room's
 * three chairs are one row of 3), best match first, then by name, then nearest. A piece answers to its own
 * name or its base name (`alias`). Read only, as the rest: nothing here moves anything. `ids`: the pieces or
 * stacks the row stands for; `place.x`: where the first of them is in its room (the trip's arrival).
 * @returns {{ key: string, cls: string, label: string, icon: string, count: number, kind: string, ids: Array<number|string>, place: object }[]}
 */
export function finderHomeItems(things, query, { zone = '' } = {}) {
  if (words(query).length < FINDER_MIN_CHARS) return [];
  const rows = new Map();
  for (const t of things || []) {
    const count = Math.max(0, Math.floor(Number(t?.count) || 0));
    if (!count || !ZONE_LABEL[t.zone] || t.zone === 'you' || (zone && t.zone !== zone)) continue;
    const ranks = [finderRank(t.label, query), t.alias ? finderRank(t.alias, query) : -1].filter((r) => r >= 0);
    if (!ranks.length) continue;
    const key = `${t.zone}:${t.floor || 0}|${t.kind || ''}|${t.cls}|${words(t.label)}`;
    const row = rows.get(key);
    const id = t.id ?? null;
    if (row) {
      row.count += count;
      if (id != null) row.ids.push(id);
    } else rows.set(key, { key, cls: t.cls, label: t.label, icon: t.icon || '', count, kind: t.kind || '', ids: id != null ? [id] : [], rank: Math.min(...ranks), place: { zone: t.zone, floor: t.floor || 0, floorLabel: t.floorLabel || '', ...(t.homeName ? { homeName: t.homeName } : {}), here: Boolean(t.here), x: Number(t.x) || 0 } });
  }
  return [...rows.values()]
    .sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label) || finderNear(a.place, b.place))
    .slice(0, FINDER_MAX_ROWS);
}

/** PURE: an item row's line: its one place and where that is, or how many places. */
export function finderSub(row) {
  if (row.hits.length > 1) return FINDER_TEXT.places(row.hits.length);
  const [hit] = row.hits;
  return hit ? `${finderHitName(hit)} · ${finderWhere(hit.place)}` : '';
}

/** PURE: what the button that takes you to a place says. */
export function finderGoLabel(place, { inHouse = false } = {}) {
  const go = FINDER_TEXT.go;
  if (place?.zone === 'house') return inHouse && place.floorLabel ? go.houseUp(place.floorLabel) : go.house;
  return go[place?.zone] || '';
}

/** PURE: may this player look inside a place they are not at? */
export function finderCanLook(learned) {
  return Array.isArray(learned) && learned.includes(FINDER_LOOK_SKILL);
}

/**
 * PURE: the stack to light in a container as it is now: the slot the search saw if it still holds the
 * class, else the first one that does (things move between a search and an arrival), else -1.
 */
export function finderSlotNow(slots, cls, slot) {
  const list = Array.isArray(slots) ? slots : [];
  const holds = (s) => Boolean(s) && (s.classTsid === cls || (Array.isArray(s.contents) && s.contents.some((h) => h?.classTsid === cls)));
  if (!cls) return -1;
  return holds(list[slot]) ? slot : list.findIndex(holds);
}
