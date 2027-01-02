/**
 * Street-visit badge counters, as locations/location.js onPlayerEnter emits
 * them:
 *
 * - `locations_visited:<tsid>` on every visit (instances count as their
 *   template); OK Explorer, Rambler, Wanderer, Globetrotter and friends are
 *   group_count badges over it.
 * - `hubs_visited:<hub>` on every visit.
 * - `streets_visited_in_hub:number_<hub>` on the first visit to a street that
 *   countsTowardHubAchievement (the hub's own map lists it); every
 *   `<hub>_completist` badge is a counter on that label.
 * - `streets_visited_in_hub_<hub>:<tsid>` on every counting visit (Haraiva's
 *   Completist is a group_count over it).
 *
 * Remake rule: the public archive lost some streets of most hubs (Groddle
 * Forest keeps 43 of the 56 its map lists), so no Completist badge could
 * ever finish. When every street the archive kept for a hub has been visited,
 * the hub counter is topped up to the hub map's full street count.
 */

import { HUB_MAP_STREETS } from './hub-maps-data.js?v=ffe222f1';
import { giantDisplayName } from './giant-names.js?v=0e295891';
import { isModelHome, isModelStreet } from './model-home.js?v=1c3fabc7';
import { SUBWAY_LINE } from './subway-line.js?v=d74b3ee0';

// js/hell.js noteNarakaVisit already counts Naraka's streets (its index rows
// leave Hell One Clone's hub blank), so hub 40 is left to it.
const HUBS_COUNTED_ELSEWHERE = new Set(['40']);

const mappedSets = new Map();
function mappedSet(hubId) {
  const key = String(hubId);
  if (!mappedSets.has(key)) mappedSets.set(key, new Set(HUB_MAP_STREETS[key] || []));
  return mappedSets.get(key);
}

/**
 * config_prod.js:1332 machine_rooms, G-prefixed. location.js onPlayerEnter
 * (:183) counts a public machine room as a hidden location, not
 * locations_visited, and countsTowardHubAchievement (:2767) leaves it out of
 * its hub's Completist; hubs_visited still counts it.
 */
export const MACHINE_ROOMS = new Set(['GCR101Q98A12EHH', 'GIF16EM56A12FSB', 'GA9MU59GB792T80']);
export const isMachineRoom = (tsid) => MACHINE_ROOMS.has(String(tsid || '').replace(/^L/, 'G'));

/**
 * config_prod.js:916 greeting_locations, G-prefixed: the Start streets a new
 * player lands on (several copies per hub). countsTowardHubAchievement leaves
 * them out (location.js:2769 isGreetingLocation, :3837).
 */
export const GREETING_LOCATIONS = new Set([
  'GNVKFBM3PVC2GDD', 'GNVRJVDNB0D2GJ9', 'GNV57FNCD0D2059', 'GNV6FEDKD0D2J3O', // Alakol Start
  'GHVHDUF7PVC2D3E', 'GHVC6LAT70D23MG', 'GHVDQMOA80D245R', // Muufo Start
  'GA9U0VLRB0D2JES', 'GA9U90TVB0D2EAH', 'GA9TEC6GB0D2B2M', 'GA9S5T1LA0D27NG', // Bortola Start
  'GHF2R7NJE0D2JOC', 'GHF3UJS8F0D2CCC', 'GHF358MNE0D27A3', 'GHF1FNLTD0D28PT', // Salatu Start
]);

/** config_prod.js:662 transit_instances stations (the subway's twelve), left out by location.js:2759 transit_is_station. */
export const TRANSIT_STATIONS = new Set(SUBWAY_LINE.stations.map((s) => s.streetTsid));

/**
 * #1724 (Austin Option A, 2026-12-22, reconciling #441 and #1611): the three secret hidden floors
 * (js/hidden-floors.js HIDDEN_FLOOR_TSIDS) are left out of Completist hub counts so no player ever
 * misses a Completist badge for a secret AND visiting an ordinary off-map place (Afar Cleft,
 * Hakusan Heaps Towers, Symphonious Maximus) never lets a drawn map street stay unvisited.
 */
export const HIDDEN_FLOOR_STREETS = new Set([
  'GA9QUBPI49J2MOB', // The lost floor (Tamila, hub 92)
  'GDOOSA8V29J24I3', // The forgotten floor (Muufo, hub 97)
  'GUV1CSSE49J2P2C', // The missing floor (Uralia, hub 51)
]);

const G = (tsid) => String(tsid || '').replace(/^L/, 'G');

/**
 * location.js:2756-2770 countsTowardHubAchievement: never a transit station, a
 * machine room, a start (greeting) street, or a secret hidden floor (#1724). Every visit still
 * counts as a location (locations_visited, or hidden_locations_visited for a machine room).
 */
export const isNonCountingStreet = (tsid) => isMachineRoom(tsid) || GREETING_LOCATIONS.has(G(tsid)) || TRANSIT_STATIONS.has(G(tsid)) || HIDDEN_FLOOR_STREETS.has(G(tsid)) || isModelHome(tsid) || isModelStreet(tsid); // I441: a model home stood on no map, so no Completist counted it

/**
 * Streets nothing in the remake leads to (no signpost, door, teleporter, quest room entry, subway or
 * scene entry), so a Completist that counted them could never finish (lead's ruling 2026-12-01: a
 * Completist must never be impossible). They are left out of availableHubStreets, so the top-up
 * (every kept street seen gives the full count) still completes the badge; a visit to one still
 * counts toward its hub. tests/map-places-door-only.test.js walks every way in and checks that
 * every street availableHubStreets returns is reached and these are not.
 */
export const NO_WAY_IN = Object.freeze({
  // Ix: a street of Glitch's 2009 world (leavens1.swf, last edited 2011-09-19) that the final world
  // no longer reached: no signpost anywhere connects to it (GM4103L52ID23.xml has none of its own and
  // no other street's file names it), its two doors are hidden and lead to itself, and Ix's map
  // didn't draw it. Glitch's Ix Completist asked for 7 streets (achievements/ix_completist.js), not
  // the 10 inc_data_maps_prod.js lists for hub 27, so it never needed this one.
  GM4103L52ID23: 'Old Main Street (Ix): an early street nothing connects to in the final world',
  // Shimla Mirch POLs: an apartment template (inc_data_pols_prod.js sm_apartment_01); in Glitch a
  // player only ever stood in an owner's copy of it, never the template, and no hub 70 badge exists.
  GCR18H2DTFS17FB: 'SM Apartment 01: an apartment template, visited only as an owner\'s copy',
});
/**
 * Hub 28, Old Groddle Forest: the beta world's forest, cut off when the world was rebuilt (every
 * signpost connect on its streets is hidden and nothing arrives, js/collision-teleporters.js); Glitch
 * had no Completist for it (no achievement counts number_28).
 */
export const NO_WAY_IN_HUBS = Object.freeze(new Set(['28']));
export const hasNoWayIn = (tsid, hubId) => Boolean(NO_WAY_IN[G(tsid)]) || NO_WAY_IN_HUBS.has(String(hubId ?? ''));

/** True when the hub's own map lists the street (countsTowardHubAchievement). */
export function countsTowardHub(tsid, hubId) {
  return Boolean(tsid && hubId != null && mappedSet(hubId).has(tsid) && !isNonCountingStreet(tsid));
}

/**
 * Streets of a hub the remake can actually load that count toward its
 * Completist: listed on the hub map, present in the street index, filed under
 * that hub, and not a station, machine room or start street.
 * @param {string|number} hubId
 * @param {Record<string, { hubId?: string }>} indexStreets
 */
export function availableHubStreets(hubId, indexStreets = {}) {
  const key = String(hubId);
  return (HUB_MAP_STREETS[key] || []).filter((tsid) => String(indexStreets[tsid]?.hubId ?? '') === key && !isNonCountingStreet(tsid) && !hasNoWayIn(tsid, key));
}

/**
 * A region map's street count, the one number the line under the map and the region picker both say
 * (Austin 2026-12-01: it agrees with the Completist). `view` is map-graph.js buildHubMapView's.
 * - shown: the streets the map draws for everyone (not the ones left off for outsiders, the Start
 *   streets and towers, even while you stand on one);
 * - offMap: the streets the hub's Completist counts (availableHubStreets) that the map doesn't draw,
 *   a street behind a door, as Grimssea Hollow (the Map's Places names the ones with a door);
 * - total: shown + offMap; playable: the shown ones the remake loads, + offMap.
 */
export function hubStreetTotal(view, hubId, indexStreets = {}) {
  const shown = (view?.streets || []).filter((s) => !(s.invisible ?? s.hidden));
  const drawn = new Set(shown.flatMap((s) => [s.tsid, s.loadedTsid]).filter(Boolean).map((t) => String(t).replace(/^L/, 'G')));
  const offMap = availableHubStreets(hubId, indexStreets).filter((tsid) => !drawn.has(tsid));
  const playable = shown.filter((s) => s.loaded).length + offMap.length;
  return { shown: shown.length, offMap, total: shown.length + offMap.length, playable };
}

/** The counting streets a hub's map doesn't draw (hubStreetTotal offMap). */
export function countingStreetsOffMap(view, hubId, indexStreets = {}) {
  return hubStreetTotal(view, hubId, indexStreets).offMap;
}

/** Total streets the source hub map lists for a hub. */
export function hubMapStreetCount(hubId) {
  return (HUB_MAP_STREETS[String(hubId)] || []).length;
}

/**
 * The counters one street entry emits, in source order.
 * @param {object} args
 * @param {string} args.tsid           street (or instance template) tsid
 * @param {string|number} args.hubId
 * @param {string[]} [args.visitedInHub] counting streets of this hub already seen (before this visit)
 * @param {Record<string, object>} [args.indexStreets]
 * @returns {{ counter: string, amount: number }[]}
 */
export function streetVisitCounters({ tsid, hubId, visitedInHub = [], indexStreets = {} }) {
  if (!tsid) return [];
  const out = [{ counter: `${isMachineRoom(tsid) ? 'hidden_locations_visited' : 'locations_visited'}:${tsid}`, amount: 1 }];
  if (hubId == null || hubId === '') return out;
  const hub = String(hubId);
  out.push({ counter: `hubs_visited:${hub}`, amount: 1 });
  if (HUBS_COUNTED_ELSEWHERE.has(hub) || !countsTowardHub(tsid, hub)) return out;
  // #528: a street a save kept under an older rule (a subway station) is not one seen.
  const seen = new Set(visitedInHub.filter((id) => countsTowardHub(id, hub)));
  if (!seen.has(tsid)) {
    seen.add(tsid);
    const available = availableHubStreets(hub, indexStreets);
    const allKept = available.length > 0 && available.every((id) => seen.has(id));
    // Top up to the full hub count once every kept street has been seen.
    const amount = allKept ? Math.max(1, hubMapStreetCount(hub) - (seen.size - 1)) : 1;
    out.push({ counter: `streets_visited_in_hub:number_${hub}`, amount });
  }
  out.push({ counter: `streets_visited_in_hub_${hub}:${tsid}`, amount: 1 });
  return out;
}

/** The groups a street visit's first counter is kept under (the Places checklist reads them). */
export const VISIT_LABEL_GROUPS = Object.freeze(['locations_visited', 'hidden_locations_visited']);

/** Keep a `locations_visited:<tsid>` / `hidden_locations_visited:<tsid>` label in state.groups (no badge count changes). */
export function noteVisitLabel(state, counter) {
  const at = String(counter || '').indexOf(':');
  const group = at > 0 ? counter.slice(0, at) : '';
  const label = at > 0 ? counter.slice(at + 1) : '';
  if (!state || !VISIT_LABEL_GROUPS.includes(group) || !label) return;
  if (!state.groups || typeof state.groups !== 'object') state.groups = {};
  const list = state.groups[group] || (state.groups[group] = []);
  if (!list.includes(label)) list.push(label);
}

/**
 * Emit one street entry's counters through `apply(counter, amount)` and
 * remember the street under its hub (the hub list is what streetVisitCounters
 * checks next time, whether or not a badge counts that group).
 * @returns {any[]} everything `apply` returned, flattened
 */
export function applyStreetVisit({ state, tsid, hubId, indexStreets = {}, apply }) {
  const key = `streets_visited_in_hub_${hubId}`;
  const counters = streetVisitCounters({ tsid, hubId, visitedInHub: state.groups?.[key] || [], indexStreets });
  const results = [];
  for (const { counter, amount } of counters) results.push(...(apply(counter, amount) || []));
  // hunt1203 (Austin 2026-12-03): the Map's Places checklist reads where you have been from the
  // location label, so it is kept on every visit, after the last badge that counts it too, and a
  // machine room's hidden_locations_visited (which no badge counts) as well. Counters are unchanged.
  noteVisitLabel(state, counters[0]?.counter);
  if (counters.some((c) => c.counter === `${key}:${tsid}`)) {
    if (!state.groups || typeof state.groups !== 'object') state.groups = {};
    const list = state.groups[key] || (state.groups[key] = []);
    if (!list.includes(tsid)) list.push(tsid);
  }
  return results;
}

/**
 * #154, #528: hub Completist progress worked out again from the saved street lists,
 * on every load. Badge progress only moves on a street's first visit, so a badge
 * whose condition arrived later (Brillah Completist) never saw the streets a save had
 * already walked; and a street that counted under an older rule (before v0.47.0 a
 * hub's subway station did, location.js:2759 never counted it) stayed in the saved
 * count and the list, finishing the badge a street early.
 *
 * So each `state.groups.streets_visited_in_hub_<hub>` list first drops what today's
 * countsTowardHub leaves out, and every unearned Completist (a
 * `streets_visited_in_hub:number_<hub>` counter, or a group_count over
 * `streets_visited_in_hub_<hub>` like Haraiva's) is set to what the list implies,
 * by streetVisitCounters' rule (the counting streets seen; the hub map's full count
 * once every kept street is seen), raised or lowered, capped at the condition. An
 * earned badge stays (Austin 2026-11-17). A badge that now has every condition goes
 * through `unlock(id)` (the caller's normal award).
 * @param {object} args
 * @param {{ unlocked: string[], progress: object, groups?: object }} args.state
 * @param {Record<string, { conditions?: object[] }>} args.catalog
 * @param {Record<string, object>} [args.indexStreets]
 * @param {(id: string) => any} [args.unlock]
 * @returns {{ classTsid: string, unlocked: boolean, def: object, rewards?: any }[]}
 */
export function topUpCompletists({ state, catalog, indexStreets = {}, unlock = null }) {
  const out = [];
  for (const [key, list] of Object.entries(state.groups || {})) {
    const m = /^streets_visited_in_hub_(\d+)$/.exec(key);
    if (!m || HUBS_COUNTED_ELSEWHERE.has(m[1]) || !Array.isArray(list)) continue;
    const kept = list.filter((tsid) => countsTowardHub(tsid, m[1]));
    if (kept.length !== list.length) state.groups[key] = kept;
  }
  const implied = (hub) => {
    const seen = new Set(state.groups?.[`streets_visited_in_hub_${hub}`] || []);
    const available = availableHubStreets(hub, indexStreets);
    const allKept = available.length > 0 && available.every((id) => seen.has(id));
    return allKept ? Math.max(hubMapStreetCount(hub), seen.size) : seen.size;
  };
  const hubOf = (c) => {
    if (c.type !== 'group_count' && c.group === 'streets_visited_in_hub') {
      const m = /^number_(\d+)$/.exec(String(c.name || ''));
      return m ? m[1] : null;
    }
    if (c.type === 'group_count') {
      const m = /^streets_visited_in_hub_(\d+)$/.exec(String(c.group || ''));
      return m ? m[1] : null;
    }
    return null;
  };
  for (const [id, def] of Object.entries(catalog || {})) {
    if (state.unlocked?.includes(id)) continue;
    const conds = def.conditions || [];
    const hubConds = conds.filter((c) => {
      const hub = hubOf(c);
      return hub != null && !HUBS_COUNTED_ELSEWHERE.has(hub);
    });
    if (!hubConds.length) continue;
    let changed = false;
    for (const c of hubConds) {
      const value = Math.min(Number(c.num) || 0, implied(hubOf(c)));
      const prog = state.progress?.[id]?.progress || {};
      const cur = prog[c.name] || 0;
      if (value === cur) continue;
      if (!state.progress[id]) state.progress[id] = { progress: {} };
      state.progress[id].progress[c.name] = value;
      changed = true;
    }
    // #1611: a count that came down to what the save already has (Muufo's 35 back to Glitch's 32)
    // finishes the badge on load too, raised or not.
    const prog = state.progress?.[id]?.progress || {};
    const done = conds.every((c) => (prog[c.name] || 0) >= c.num);
    if (!changed && !done) continue;
    if (done && typeof unlock === 'function') {
      const r = unlock(id);
      out.push({ classTsid: id, unlocked: true, rewards: r?.rewards, def });
    } else {
      out.push({ classTsid: id, unlocked: false, def });
    }
  }
  return out;
}

/* ------------------------------------------------------------------ loading card */

/**
 * The loading card's per-street history (players/inc_stats.js street_history
 * plus the locations_visited label count), kept in a street feature slot:
 * `{ visits, lastAt }` (lastAt in ms).
 */
export const STREET_VISITS_SLOT = 'street-visits';

/**
 * location.js getLoadingInfo, before this entry is counted:
 * visit_count is the visits so far, first_visit when there are none, and
 * last_visit_mins = round((now - last entry) / 60 s), 0 when unknown.
 * `knownVisits` credits saves from before the history was kept (a street the
 * world save already holds counts as one visit with no time).
 * @param {{ visits?: number, lastAt?: number }|null} slot
 * @param {{ now?: number, knownVisits?: number, instance?: boolean }} [opts]
 */
export function streetLoadingVisit(slot, { now = Date.now(), knownVisits = 0, instance = false } = {}) {
  const visits = Math.max(Number(slot?.visits) || 0, Number(knownVisits) || 0);
  const lastAt = Number(slot?.lastAt) || 0;
  return {
    firstVisit: !instance && visits === 0,
    visitCount: visits,
    lastVisitMins: lastAt ? Math.max(0, Math.round((now - lastAt) / 60000)) : 0,
  };
}

/** onPlayerEnter: count the visit and stamp the time. */
export function recordStreetEntry(slot, now = Date.now(), knownVisits = 0) {
  if (!slot || typeof slot !== 'object') return slot;
  slot.visits = Math.max(Number(slot.visits) || 0, Number(knownVisits) || 0) + 1;
  slot.lastAt = now;
  return slot;
}

/**
 * An apartment's, a treehouse's or a model home's loading card: its visits before this one, then counted, in a slot of its
 * own (`own`). Until 2026-12-27 they shared the house's count, so the first of a kind you had already lived in starts from
 * that number (`shared`), once.
 */
export function countHomeVisit(slot, { now = Date.now(), shared = 0 } = {}) {
  const known = slot?.own === true ? 0 : Math.max(0, Number(shared) || 0);
  const visit = streetLoadingVisit(slot, { now, knownVisits: known });
  recordStreetEntry(slot, now, known);
  if (slot && typeof slot === 'object') slot.own = true;
  return visit;
}

/** StringUtil.formatNumberWithCommas. */
function withCommas(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * StringUtil.formatTime(sec, display_sec_txt = true, use_short_form = false,
 * max_to_show = 0): "270 days 15 hours 5 mins"; maxToShow trims the tail and
 * marks it "~".
 */
export function formatLoadingTime(sec, { displaySec = true, maxToShow = 0 } = {}) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  let secTxt = `${s % 60}${s % 60 === 1 ? ' sec' : ' secs'}`;
  const mins = Math.floor(s / 60) % 60;
  let minTxt = mins > 0 ? `${mins}${mins === 1 ? ' min' : ' mins'}` : '';
  const hours = Math.floor(s / 3600) % 24;
  let hourTxt = hours > 0 ? `${hours}${hours === 1 ? ' hour' : ' hours'}` : '';
  const days = Math.floor(s / 86400);
  let dayTxt = days > 0 ? `${withCommas(days)}${days === 1 ? ' day' : ' days'}` : '';
  if (s % 60 === 0 || !displaySec) secTxt = '';
  if (minTxt && secTxt) minTxt += ' ';
  if (hourTxt && (minTxt || secTxt)) hourTxt += ' ';
  if (dayTxt && (hourTxt || minTxt || secTxt)) dayTxt += ' ';
  if (maxToShow > 0) {
    const showing = [dayTxt, hourTxt, minTxt, secTxt].filter(Boolean);
    let approx = false;
    while (showing.length > maxToShow) {
      showing.pop();
      approx = true;
    }
    return `${approx ? '~' : ''}${showing.join('').replace(/ $/, '')}`;
  }
  if (hours > 8 && !displaySec) {
    minTxt = '';
    secTxt = '';
    hourTxt = hourTxt.replace(/ $/, '');
  }
  if (days > 1 && !displaySec) {
    hourTxt = '';
    minTxt = '';
    secTxt = '';
    dayTxt = dayTxt.replace(/ $/, '');
  }
  return dayTxt + hourTxt + minTxt + secTxt;
}

/** StringUtil.addSuffix: 1st, 2nd, 3rd, 4th, 11th, 21st. */
export function ordinal(num) {
  const n = Math.trunc(Number(num) || 0);
  const str = String(Math.abs(n));
  const lastTwo = parseInt(str.slice(-2), 10);
  const baseTen = Math.abs(n) % 10;
  return `${n}${(lastTwo < 11 || lastTwo > 19) && baseTen < 4 ? ['th', 'st', 'nd', 'rd'][baseTen] : 'th'}`;
}

/**
 * LoadingLocationView.showRegular: the line above the street picture, as the
 * client's HTML (<b> and the highlight span).
 * @param {{ firstVisit?: boolean, visitCount?: number, lastVisitMins?: number, qurazyHere?: boolean }} info
 */
export function loadingVisitLine(info = {}) {
  let txt = '';
  if (info.firstVisit) {
    txt = info.qurazyHere
      ? '<span class="st-hl">First time here!</span> <b>Find the Qurazy Quoin:</b>'
      : '<span class="st-hl">First time here!</span>';
  } else if (info.lastVisitMins) {
    txt = `Last here <b>${formatLoadingTime(info.lastVisitMins * 60)} ago</b>`;
    if (info.visitCount) txt += ' &#8212; ';
  }
  // visit_count is 0-based: first visit = 0, 2nd = 1.
  if (info.visitCount && !info.firstVisit) txt += `this is your ${ordinal(info.visitCount + 1)} visit`;
  return txt;
}

/** common.js pluralize / pretty_list. */
function pluralize(count, single, plural) {
  return count === 1 ? `1 ${single}` : `${count} ${plural}`;
}
function prettyList(list, joiner) {
  if (!list.length) return '';
  if (list.length === 1) return list[0];
  return `${list.slice(0, -1).join(', ')}${joiner}${list[list.length - 1]}`;
}

/** location.js plus_parts order and words. */
const PLUS_SPECIES = [
  ['npc_piggy', 'Piggy', 'Piggies'],
  ['npc_butterfly', 'Butterfly', 'Butterflies'],
  ['npc_batterfly', 'Batterfly', 'Batterflies'],
  ['npc_chicken', 'Chicken', 'Chickens'],
  ['npc_sloth', 'Sloth', 'Sloths'],
  ['chick', 'Chick', 'Chicks'],
  ['caterpillar', 'Caterpillar', 'Caterpillars'],
  ['piglet', 'Piglet', 'Piglets'],
  ['patch', 'Patch', 'Patches'],
  ['patch_dark', 'Dark Patch', 'Dark Patches'],
  ['npc_firefly', null, null],
  ['jellisac', 'Jellisac Growth', 'Jellisac Growths'],
  ['mortar_barnacle', 'Mortar Barnacle', 'Mortar Barnacles'],
  ['peat', 'Peat Bog', 'Peat Bogs'],
  ['dirt_pile', 'Dirt Pile', 'Dirt Piles'],
  ['dust_trap', 'Dust Trap', 'Dust Traps'],
  ['ice_knob', 'Ice Nubbin', 'Ice Nubbins'],
  ['npc_salmon', 'Salmon', 'Salmen'],
];

/** Tree and plant names (name_single / name_plural of each class). */
export const HOME_TO_TREES = Object.freeze({
  trant_fruit: ['Fruit Tree', 'Fruit Trees'],
  trant_bean: ['Bean Tree', 'Bean Trees'],
  trant_bubble: ['Bubble Tree', 'Bubble Trees'],
  trant_egg: ['Egg Plant', 'Egg Plants'],
  trant_gas: ['Gas Plant', 'Gas Plants'],
  trant_spice: ['Spice Plant', 'Spice Plants'],
  wood_tree: ['Wood Tree', 'Wood Trees'],
  paper_tree: ['Paper Tree', 'Paper Trees'],
});

const ROCK_WORDS = {
  beryl: ['Beryl Rock', 'Beryl Rocks'],
  dullite: ['Dullite Rock', 'Dullite Rocks'],
  metal_rock: ['Metal Rock', 'Metal Rocks'],
  sparkly: ['Sparkly Rock', 'Sparkly Rocks'],
};

/**
 * location.js getLoadingInfo street_details.features ("Home to:"), from what
 * is on the street: a vendor (store name with A/An), a shrine ("A shrine
 * dedicated to <b>Tii</b>."; the source's capitalize(get_giant()) printed Ti,
 * giant-names.js), then one "Plus ..."
 * line of animals, nodes, trees, rocks for mining and garden plots.
 * @param {{
 *   vendor?: string,
 *   shrineGiant?: string,
 *   counts?: Record<string, number>,
 *   trees?: Array<[string, number]>,
 *   rocks?: Array<[string, number]>,
 *   gardens?: { herb?: number, crop?: number },
 *   houses?: number,
 *   housesForSale?: number,
 * }} street
 * @returns {string[]} client HTML, one entry per bullet
 */
export function homeToFeatures(street = {}) {
  const features = [];
  if (street.vendor) {
    const article = /^[aeiou]/i.test(street.vendor) ? 'An' : 'A';
    features.push(`${article} <b>${street.vendor}</b>.`);
  }
  if (street.shrineGiant) features.push(`A shrine dedicated to <b>${giantDisplayName(street.shrineGiant)}</b>.`);
  const counts = street.counts || {};
  const plus = [];
  for (const [id, single, plural] of PLUS_SPECIES) {
    const n = Number(counts[id]) || 0;
    if (!n) continue;
    plus.push(id === 'npc_firefly' ? '<b>A Firefly Swarm</b>' : `<b>${pluralize(n, single, plural)}</b>`);
  }
  for (const [id, n] of street.trees || []) {
    const words = HOME_TO_TREES[id];
    if (words && n) plus.push(`<b>${pluralize(n, words[0], words[1])}</b>`);
  }
  for (const [type, n] of street.rocks || []) {
    const words = ROCK_WORDS[type];
    if (words && n) plus.push(`<b>${pluralize(n, words[0], words[1])} for mining</b>`);
  }
  const gardens = street.gardens || {};
  for (const type of Object.keys(gardens)) {
    const n = Number(gardens[type]) || 0;
    if (!n) continue;
    if (type === 'herb') plus.push(`<b>${pluralize(n, 'Herb Garden plot', 'Herb Garden plots')}</b>`);
    else if (type === 'crop') plus.push(`<b>${pluralize(n, 'Crop Garden plot', 'Crop Garden plots')}</b>`);
  }
  if (street.houses) {
    plus.push(street.housesForSale
      ? `<b>${pluralize(street.houses, 'House', 'Houses')} (${street.housesForSale} for sale)</b>`
      : `<b>${pluralize(street.houses, 'House', 'Houses')}</b>`);
  }
  if (plus.length) features.push(`${features.length ? 'Plus ' : ''}${prettyList(plus, ', and ')}.`);
  return features;
}

const ROCK_CLASS_TYPES = [
  [/^rock_beryl/, 'beryl'],
  [/^rock_dullite/, 'dullite'],
  [/^rock_metal/, 'metal_rock'],
  [/^rock_sparkly/, 'sparkly'],
];

/**
 * Counts what the street actually spawned (its interactable targets) into
 * the homeToFeatures input, in spawn order like location.js walks this.items.
 * @param {Array<{ classId?: string, state?: object }>} targets
 */
export function streetFeaturesFromTargets(targets = []) {
  const out = { vendor: '', shrineGiant: '', counts: {}, trees: [], rocks: [], gardens: {} };
  const trees = new Map();
  const rocks = new Map();
  const bump = (map, key) => map.set(key, (map.get(key) || 0) + 1);
  for (const t of targets) {
    const id = String(t?.classId || '');
    if (!id) continue;
    if (id.startsWith('street_spirit')) {
      if (!out.vendor) out.vendor = String(t.state?.vendorLabel || t.label || '');
    } else if (id.startsWith('npc_shrine_')) {
      // shrines.js get_giant: class minus npc_shrine_ / ix_ / uralia_ / firebog_, tii -> ti.
      if (!out.shrineGiant) {
        out.shrineGiant = String(t.state?.giantId || id.replace('npc_shrine_', ''))
          .replace(/^(ix_|uralia_|firebog_)/, '').replace('tii', 'ti');
      }
    } else if (/^peat(_\d+)?$/.test(id)) {
      out.counts.peat = (out.counts.peat || 0) + 1;
    } else if (HOME_TO_TREES[id]) {
      bump(trees, id);
    } else if (ROCK_CLASS_TYPES.some(([re]) => re.test(id))) {
      bump(rocks, ROCK_CLASS_TYPES.find(([re]) => re.test(id))[1]);
    } else if (id === 'garden_new' || id === 'garden') {
      const g = t.state?.garden || t.state || {};
      const type = g.gardenType === 'herb' ? 'herb' : 'crop';
      const plots = (Number(g.cols) || 0) * (Number(g.rows) || 0) || Object.keys(g.plots || {}).length;
      out.gardens[type] = (out.gardens[type] || 0) + plots;
    } else {
      out.counts[id] = (out.counts[id] || 0) + 1;
    }
  }
  out.trees = [...trees.entries()];
  out.rocks = [...rocks.entries()];
  return out;
}

/**
 * PURE (I1669): what a friend's home street holds, for its loading card, from the site's answer about their yard
 * (GET homes/<owner>/yard): on a visit none of it is built yet when the card has to say it. `animals`, `rocks`
 * ({ classId }), `nodes` ({ classTsid }), `patches` ({ kind, tree }: a grown one is its tree) and `gardens`
 * ({ gardenType, cols, rows }). The same lines as your own home's card (homeToFeatures).
 */
export function homeYardFeatures({ animals = [], rocks = [], nodes = [], patches = [], gardens = [] } = {}) {
  return homeToFeatures(streetFeaturesFromTargets([
    ...animals.map((a) => ({ classId: a.classId })),
    ...patches.map((p) => ({ classId: p.tree || (p.kind === 'patch_dark' ? 'patch_dark' : 'patch') })),
    ...rocks.map((r) => ({ classId: r.classId })),
    ...nodes.map((n) => ({ classId: n.classTsid })),
    ...gardens.map((garden) => ({ classId: 'garden_new', state: { garden } })),
  ]));
}

/**
 * #478 (G993): the homeToFeatures input before the street is built, from what enterStreet spawns
 * it from (street-ecology.js populationForStreet), in the same order streetFeaturesFromTargets
 * counts the built street: its animals, trees, vendor, shrine, garden beds, rocks, then its
 * resource nodes. Glitch's card had the list from the move start (NetController.as 1388-1395);
 * what a feature adds from the street's state on arrival (a tree that died) shows once it is built.
 * @param {{ piggies?: number, chickens?: number, butterflies?: number, flyingButterflies?: number,
 *   treeClasses?: string[], rockClasses?: string[], resourceNodeClasses?: string[] }} pop
 * @param {{ vendorLabel?: string, shrineGiant?: string,
 *   gardenBeds?: Array<{ gardenType?: string, cols?: number, rows?: number }>,
 *   extraTargets?: Array<{ classId?: string }> }} [extra] extraTargets: what features will spawn
 *   (their homeToTargets hook: Patches, Batterflies)
 */
export function homeToFromPopulation(pop = {}, { vendorLabel = '', shrineGiant = '', gardenBeds = [], extraTargets = [] } = {}) {
  const targets = [];
  const add = (classId, n = 1, state = undefined) => {
    for (let i = 0; i < n; i += 1) targets.push(state ? { classId, state } : { classId });
  };
  add('npc_piggy', Number(pop.piggies) || 0);
  add('npc_chicken', Number(pop.chickens) || 0);
  add('npc_butterfly', (Number(pop.butterflies) || 0) + (Number(pop.flyingButterflies) || 0));
  for (const id of pop.treeClasses || []) add(id);
  if (vendorLabel) add('street_spirit', 1, { vendorLabel });
  if (shrineGiant) add(`npc_shrine_${shrineGiant}`, 1, { giantId: shrineGiant });
  for (const bed of gardenBeds) {
    add('garden_new', 1, { garden: { gardenType: bed.gardenType === 'herb' ? 'herb' : 'crop', cols: bed.cols, rows: bed.rows } });
  }
  for (const id of pop.rockClasses || []) add(id);
  for (const id of pop.resourceNodeClasses || []) add(id);
  for (const row of extraTargets) if (row?.classId) targets.push(row);
  return streetFeaturesFromTargets(targets);
}

/** A leader's name for the card's innerHTML. */
const cardText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Everything the card learns once the street is built: Home to, the Qurazy
 * marker (first visits only, as getLoadingInfo checks), the upgrade badge
 * (upgraded since the last visit) and "Upgraded N ago. Led by:".
 * #1568: "Led by" lists only the leaders given (the upgrade's real top 3 and their shares,
 * location.js getLoadingInfo 3201-3229, LoadingLocationView.as 772-789), never the viewer by
 * default; without leaders the line is the time alone (Glitch showed nothing at all then).
 * @param {{
 *   targets?: Array<object>,
 *   quoinTypes?: string[],
 *   visit?: ReturnType<typeof streetLoadingVisit>,
 *   activeProject?: boolean,
 *   upgradedAt?: number,
 *   leaders?: Array<{ name: string, contributions: number }>,
 *   now?: number,
 * }} args
 */
export function loadingCardDetails({ targets = [], quoinTypes = [], visit = {}, activeProject = false, upgradedAt = 0, leaders = [], now = Date.now() } = {}) {
  const qurazyHere = Boolean(visit.firstVisit && quoinTypes.includes('qurazy'));
  const upgradeMins = upgradedAt ? Math.round((now - upgradedAt) / 60000) : 0;
  const upgradeBadge = Boolean(upgradeMins && visit.visitCount && visit.lastVisitMins > upgradeMins);
  let upgradeHtml = '';
  if (upgradedAt) {
    const rows = (Array.isArray(leaders) ? leaders : [])
      .filter((row) => row?.name && Number.isFinite(row.contributions))
      .slice(0, 3)
      .map((row) => `<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<b>${cardText(row.name)}</b>&nbsp;&nbsp;&nbsp;${row.contributions}%`);
    const ago = upgradeMins > 0 ? `<b>Upgraded ${formatLoadingTime(upgradeMins * 60, { displaySec: false, maxToShow: 2 })} ago.</b>` : '';
    if (rows.length) upgradeHtml = `${ago ? `${ago} Led by:` : '<b>Upgrade project led by:</b>'}${rows.join('')}`;
    else upgradeHtml = ago;
  }
  return {
    visitHtml: loadingVisitLine({ ...visit, qurazyHere }),
    qurazyHere,
    features: homeToFeatures(streetFeaturesFromTargets(targets)),
    activeProject: Boolean(activeProject),
    upgradeBadge,
    upgradeHtml,
  };
}
