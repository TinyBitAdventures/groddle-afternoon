/**
 * G944 (M1, M4, M33): what a home's owner changes at home reaches everyone
 * there, live. In Glitch a home street and house were ordinary shared
 * locations (GameServerJS locations/home.js, players/inc_houses.js): what the
 * owner mined, picked, planted, cultivated, decorated or put in a cabinet was
 * in the one location every player there saw (inc_homes.js 297, 1750, 1838,
 * 2070 apiGeometryUpdated to the whole location; inc_cultivation.js 113-141).
 *
 * The remake's visitors read the owner's home from the site, which reads the
 * owner's stored save (groddle-afternoon-site src/HomeYard.php,
 * src/Neighbours.php homesSlice, src/HomeStreet.php boxes). So one path
 * carries every change, whatever the object: each save the owner's game
 * writes is cut into the parts each of those views reads, and a part that
 * changed is written to the site at once and named to the realtime server
 * (home_refresh, homes_street.go), which tells everyone at that home to read
 * it again. Nothing here knows about rocks, trees or furniture one by one.
 *
 * Kinds (what visitors read again):
 * - yard: the home street's world slot as HomeYard reads it (rocks, resource
 *   nodes, Patches and their trees, animals, sticks, yard machines). An
 *   animal's x is left out: it walks every frame, the same seeded walk on
 *   every page (js/yard-wander.js). #1258: the animals the owner keeps in the
 *   back yard (the house's ground floor), the treehouse and the apartment
 *   too, which HomeYard shows whoever stands there. #1820: and the Patches
 *   and trees of each treehouse's yard, W148: and of each apartment's balcony
 *   or root cellar, which a visitor there may tend. A model home's too: every
 *   kind with rooms in js/home-kinds.js goes the same way.
 * - home: the house and street look as Neighbours reads it (systems.home
 *   style and house, G796, the homes feature's decor, upper house floors,
 *   apartment, treehouse, cultivations, back yard and styles, and the
 *   Tower's look and floors; R5 / #1314).
 *   Private counts (furniture storage), the floor the owner stands on
 *   (floors.at) and what a cabinet holds are left out; so are the owner's
 *   own tallies (houseVisits, rockImgDay, magicRock).
 * - boxes: what each placed cabinet holds (contents) across the house's
 *   floors, Tower floors, apartment and treehouse, for an open key-holder's
 *   window (M33, #1314).
 * - The owner's own stacks in the house (all floors) and on the Tower's
 *   floors (the save's droppedItems entry, which the site's
 *   Neighbours::stackRows reads; R50, G1224, #1314) count as "home": a stack
 *   the owner sets down or claims in Decoration Mode is seen, locked, by
 *   visitors there now.
 * - Where the owner's Giant Icons and Garden Gnomes stand in the home (#1074:
 *   moved in Decoration Mode or by a drag; Neighbours::iconRows and gnomeRows
 *   read them from the save) counts as "home" too. An Icon's count is not in
 *   it: that goes by home_icon_tell.
 *
 * Pure: no DOM, no engine. features/home-live-feature.js runs it.
 */

import { HOME_KINDS, ROOM_KINDS } from './home-kinds.js?v=c82a73fb';
import { homeRoomKey, homeRoomOfKey, placeName, readRoomYard } from './home-rooms.js?v=6bb87bd6';

export const HOME_LIVE_STREET = 'RH_HOME_EXT';
export const HOME_LIVE_KINDS = Object.freeze(['yard', 'home', 'boxes']);
/** The scenes of the first treehouse and apartment; every other home of a kind with rooms has a number (furtherRooms). */
const FIRST_ROOMS = Object.freeze(ROOM_KINDS.filter((kind) => HOME_KINDS[kind].firstRoom === 0).map((kind) => HOME_KINDS[kind].scene).reverse());
/** #1258: the other places whose animals visitors see (HomeYard PLACE_TSID): the house (its ground floor's), the treehouse, the apartment. */
export const HOME_LIVE_HERD_PLACES = Object.freeze([HOME_KINDS.house.scene, ...FIRST_ROOMS]);
/** Coalesce: a run of acts goes out as one refresh (the server allows 6, then one per 2 s: homes_street.go). */
export const HOME_LIVE_WAIT_MS = 2500;

const TOWER_LOOK = ['built', 'floors', 'expanding', 'style', 'config', 'facingRight', 'name', 'floorLabels'];

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);

/** A JSON print with object keys in order, so the same state always prints the same. */
export function stablePrint(value) {
  if (value === undefined) return 'null';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stablePrint).join(',')}]`;
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stablePrint(value[k])}`).join(',')}}`;
}

function decorLook(decor) {
  const d = obj(decor);
  if (!d) return null;
  const { storage, ...rest } = d;
  if (Array.isArray(d.placed)) rest.placed = d.placed.map((row) => {
    if (!obj(row)) return row;
    const { contents, ...look } = row;
    return look;
  });
  return rest;
}

/** R99: the keys of a save's world slots that are a further home's own: RH_HOME_APT_1, RH_HOME_MODEL_1, in order. */
function furtherRooms(streets) {
  return Object.keys(obj(streets) || {}).filter((k) => {
    const at = homeRoomOfKey(k);
    return at !== null && at.room > 0 && homeRoomKey(at.kind, at.room) === k;
  }).sort();
}

/** R99: the rooms of the owner's other apartments and treehouses and their model homes, each by `read`; {} with none. */
function otherRooms(homes, read) {
  const out = {};
  for (const key of ROOM_KINDS.map((kind) => HOME_KINDS[kind].savedRooms)) {
    const rooms = Object.entries(obj(homes[key]) || {});
    if (rooms.length) out[key] = Object.fromEntries(rooms.map(([n, row]) => [n, read(row)]));
  }
  return out;
}

function decorContents(decor) {
  const placed = Array.isArray(obj(decor)?.placed) ? decor.placed : [];
  return placed.filter((row) => Array.isArray(row?.contents)).map((row) => [row.id, row.contents]);
}

function floorsLook(floors) {
  const f = obj(floors);
  const upper = Array.isArray(f?.upper) ? f.upper.slice(0, 2) : [];
  if (!upper.length) return null;
  return {
    upper: upper.map(decorLook),
    links: Array.isArray(f.links) ? f.links.slice(0, 2) : [],
  };
}

/** The places whose own stacks visitors see (the site's Neighbours::stackRows: the house's floors, Tower floors 0-9). */
export const HOME_LIVE_STACK_PLACES = Object.freeze([
  'RH_HOME_INT',
  'RH_HOME_FLOOR_1',
  'RH_HOME_FLOOR_2',
  ...Array.from({ length: 10 }, (_, f) => `RH_HOME_TOWER_${f}`),
]);

/** The look of the owner's own stacks in those places (`places`: key -> rows, js/ground-stacks.js ownGroundRows). */
function stackLook(places) {
  const p = obj(places);
  if (!p) return null;
  const out = {};
  const lotKeys = Object.keys(p).filter((k) => {
    const at = homeRoomOfKey(k);
    return at?.kind === 'lot' && at.room > 0 && homeRoomKey('lot', at.room) === k;
  }).sort();
  for (const key of [...HOME_LIVE_STACK_PLACES, ...lotKeys]) {
    const rows = Array.isArray(p[key]) ? p[key] : [];
    if (rows.length) {
      out[key] = rows.filter(obj).map((r) => {
        const rot = Number(r.rot) || 0;
        const flip = Boolean(r.flip);
        const band = r.band || '';
        const float = Boolean(r.float);
        const base = [r.id, r.classTsid, r.count, Math.round(Number(r.x) || 0), Math.round(Number(r.y) || 0), r.on ?? null];
        const pose = rot || flip || band || float ? [...base, rot, flip, band] : base;
        return float ? [...pose, true] : pose;
      });
    }
  }
  return out;
}

/** #1074: where the owner's Giant Icons (their home places) and Garden Gnomes stand, as visitors read them. */
function placedThingsLook(features) {
  const icons = obj(obj(features['giant-icons'])?.placed) || {};
  const gnomes = Array.isArray(obj(features['garden-gnome'])?.placed) ? features['garden-gnome'].placed : [];
  const at = (r) => [Math.round(Number(r.x) || 0), Math.round(Number(r.y) || 0)];
  return {
    icons: Object.keys(icons).filter((k) => k.startsWith('home:') && Array.isArray(icons[k])).sort()
      .flatMap((k) => icons[k].filter(obj).map((r) => [k, r.id, ...at(r), ...(r.flip === true ? [true] : [])])),
    gnomes: gnomes.filter(obj).map((g) => [g.id, g.place, ...at(g), g.facingLeft !== false]),
  };
}

/**
 * The parts of a save visitors read, by kind (null: this save has no home to show). `stacks`: the
 * owner's own stacks by place (HOME_LIVE_STACK_PLACES), from the save's droppedItems entry.
 */
export function homeLiveParts(save, stacks = null) {
  const systems = obj(save?.systems);
  if (systems?.home?.owned !== true) return null;
  const features = obj(systems.features) || {};
  const homes = obj(features.homes) || {};
  const street = obj(save?.world?.streets?.[HOME_LIVE_STREET]) || {};
  const sf = obj(street.features) || {};
  const herd = obj(sf['animal-husbandry']) || {};
  const tower = obj(features['home-tower']) || {};
  const towerDecor = Array.isArray(homes.towerDecor) ? homes.towerDecor : [];
  const upperFloors = Array.isArray(obj(homes.floors)?.upper) ? homes.floors.upper.slice(0, 2) : [];
  const floors = floorsLook(homes.floors);
  /** A herd's animals as visitors read them: without where each stands now (it walks). */
  const herdLook = (rows) => (Array.isArray(rows) ? rows : []).map((row) => {
    if (!obj(row)) return row;
    const { x, y, ...rest } = row;
    return rest;
  });
  const places = {};
  // R99: and each other apartment's, treehouse's and model home's (js/home-rooms.js homeRoomKey).
  const more = furtherRooms(save?.world?.streets);
  for (const tsid of [...HOME_LIVE_HERD_PLACES, ...more]) {
    let rows = obj(obj(obj(save?.world?.streets?.[tsid])?.features)?.['animal-husbandry'])?.animals;
    // The house's upper floors are the owner's own (G153): its ground floor's herd only.
    if (tsid === 'RH_HOME_INT' && Array.isArray(rows)) rows = rows.filter((r) => !(Number(r?.floor) > 0));
    if (Array.isArray(rows) && rows.length) places[tsid] = herdLook(rows);
  }
  const trees = {};
  for (const tsid of [...FIRST_ROOMS, ...more]) {
    const plots = obj(obj(obj(obj(save?.world?.streets?.[tsid])?.features)?.patches)?.plots);
    if (plots && Object.keys(plots).length) trees[tsid] = plots;
  }
  return {
    yard: {
      rocks: street.rocks || [],
      nodes: obj(sf['resource-nodes'])?.nodes || {},
      plots: obj(sf.patches)?.plots || {},
      animals: herdLook(herd.animals),
      sticks: herd.sticks || [],
      machines: herd.machines || [],
      ...(Object.keys(places).length ? { places } : {}),
      ...(Object.keys(trees).length ? { trees } : {}),
    },
    home: {
      style: systems.home.style || '',
      // G796: the house and its parts (Customize), so visitors see each change.
      house: obj(systems.home.house) || null,
      // #2122: Quarter / Lab Tier 5 lotHouse exterior, so switching it broadcasts live to visitors.
      ...(obj(systems.home.lotHouse) ? { lotHouse: systems.home.lotHouse } : {}),
      decor: decorLook(homes.decor),
      cult: homes.cult || null,
      backYard: homes.backYard || null,
      streetStyle: homes.streetStyle || '',
      yardStyle: homes.yardStyle || '',
      towerDecor: towerDecor.map(decorLook),
      // Upper house floors (R5 / #1314: Neighbours.php homesSlice floors), without floors.at / pending.
      ...(floors ? { floors } : {}),
      // The apartment (js/apartment.js), so a visitor in it sees each change.
      ...(obj(homes.apartment) ? { apartment: decorLook(homes.apartment) } : {}),
      // The treehouse (js/treehouse.js, #1314), so a visitor in it sees each change.
      ...(obj(homes.treehouse) ? { treehouse: decorLook(homes.treehouse) } : {}),
      ...otherRooms(homes, decorLook),
      tower: tower.built === true ? Object.fromEntries(TOWER_LOOK.filter((k) => k in tower).map((k) => [k, tower[k]])) : null,
      ...(stacks ? { stacks: stackLook(stacks) } : {}),
      placed: placedThingsLook(features),
    },
    boxes: {
      decor: decorContents(homes.decor),
      upper: [0, 1].map((i) => decorContents(upperFloors[i])),
      tower: towerDecor.map(decorContents),
      apartment: decorContents(homes.apartment),
      treehouse: decorContents(homes.treehouse),
      ...otherRooms(homes, decorContents),
    },
  };
}

/** One print per kind ({} without a home). */
export function homeLivePrints(save, stacks = null) {
  const parts = homeLiveParts(save, stacks);
  if (!parts) return {};
  return Object.fromEntries(HOME_LIVE_KINDS.map((k) => [k, stablePrint(parts[k])]));
}

/** The kinds whose print differs (a kind never printed before counts as unchanged: nothing was shown from it yet). */
export function changedHomeKinds(before, after) {
  if (!before || !after) return [];
  return HOME_LIVE_KINDS.filter((k) => typeof before[k] === 'string' && typeof after[k] === 'string' && before[k] !== after[k]);
}

/**
 * What goes to the server for a set of changed kinds: "home" makes a visitor read the yard
 * too (features/neighbours-mp-feature.js), so it stands for both and one frame is spared.
 */
export function homeRefreshFrames(kinds) {
  const set = new Set(kinds);
  if (set.has('home')) set.delete('yard');
  return HOME_LIVE_KINDS.filter((k) => set.has(k));
}

/**
 * A visitor's home view (groddle/v1/homes/<id>) as the scene is built from it: without the
 * gardens' plots (updated in place, a garden is not rebuilt for a crop) or a cultivation's wear
 * (the site's count, never drawn). A different key means the scene is built again.
 */
/** A visit's plots by what shows (stage, tree, maturity, fruit): a tree growing redraws the scene, its timers ticking don't. #1820: not where the yard is live (yard-verbs-mp-feature draws them). */
function plotLooks(plots) {
  const p = obj(plots);
  if (!p) return null;
  const out = {};
  for (const [k, v] of Object.entries(p)) {
    const t = obj(obj(v)?.tree);
    const s = obj(t?.state);
    out[k] = [obj(v)?.stage, obj(v)?.deadClass, obj(obj(v)?.seedling)?.trantClass, t?.classId, s?.maturity, s?.fruitCount].join(':');
  }
  return out;
}

export function visitSceneKey(view) {
  const homes = obj(view?.homes) || {};
  const strip = (st) => {
    const s = obj(st);
    if (!s) return null;
    const { gardens, ...rest } = s;
    rest.items = (Array.isArray(s.items) ? s.items : []).map((it) => {
      if (!obj(it)) return it;
      const { wear, ...look } = it;
      return look;
    });
    return rest;
  };
  const stripApt = (a) => (obj(a) ? { ...a, balcony: strip(a.balcony), ...(obj(a.bogCellar) ? { bogCellar: strip(a.bogCellar) } : {}), ...(obj(a.plots) ? { plots: a.yardLive === true ? null : plotLooks(a.plots) } : {}) } : a);
  // A model home's garden and Patches are kept as a treehouse's are (`yard`, `plots`).
  const stripTree = (t) => (obj(t) ? { ...t, yard: strip(t.yard), plots: t.yardLive === true ? null : plotLooks(t.plots) } : t);
  const stripRooms = (rooms, fn) => {
    const r = obj(rooms);
    return r ? Object.fromEntries(Object.entries(r).map(([k, v]) => [k, fn(v)])) : undefined;
  };
  return stablePrint({
    home: view?.home || null,
    homes: {
      ...homes,
      cult: strip(homes.cult),
      backYard: strip(homes.backYard),
      ...(obj(homes.apartment) ? { apartment: stripApt(homes.apartment) } : {}),
      ...(obj(homes.apartmentRooms) ? { apartmentRooms: stripRooms(homes.apartmentRooms, stripApt) } : {}),
      ...(obj(homes.treehouse) ? { treehouse: stripTree(homes.treehouse) } : {}),
      ...(obj(homes.treehouseRooms) ? { treehouseRooms: stripRooms(homes.treehouseRooms, stripTree) } : {}),
      ...(obj(homes.model) ? { model: stripTree(homes.model) } : {}),
      ...(obj(homes.modelRooms) ? { modelRooms: stripRooms(homes.modelRooms, stripTree) } : {}),
      ...(obj(homes.lot) ? { lot: stripTree(homes.lot) } : {}),
      ...(obj(homes.lotRooms) ? { lotRooms: stripRooms(homes.lotRooms, stripTree) } : {}),
    },
    butler: view?.butler || null,
    gnomes: view?.gnomes || null,
    key: view?.key === true,
  });
}

/** Where a room's row keeps the garden of each yard: homes.apartment.balcony, .bogCellar, homes.treehouse.yard, modelRooms[n].yard, lotRooms[n].yard. */
const YARD_FIELD = Object.freeze({ balcony: 'balcony', bog_cellar: 'bogCellar', tree: 'yard', model: 'yard', lot: 'yard' });

/**
 * The plots of a garden in a home view, by its id: yard 'street' (cult), 'back' (backYard), 'balcony' / 'bog_cellar'
 * (apartment, or apartmentRooms[n]), 'tree' (treehouse, or treehouseRooms[n]), 'model:n' (modelRooms[n]) or 'lot:n'
 * (lotRooms[n]); null for a yard there is not.
 */
export function visitGardenPlots(view, yard, id) {
  const homes = obj(view?.homes) || {};
  const at = readRoomYard(yard);
  let st = null;
  if (at) {
    const { saved, savedRooms } = HOME_KINDS[at.kind];
    const shown = (at.kind === 'model' || at.kind === 'lot') && view?.at === placeName(at.kind, at.room) ? homes[at.kind] : null;
    st = obj(obj(at.room ? obj(homes[savedRooms])?.[at.room] ?? shown : homes[saved])?.[YARD_FIELD[at.yard]]);
  } else if (yard === 'back') {
    st = obj(homes.backYard);
  } else if (yard === 'street') {
    st = obj(homes.cult);
  }
  return obj(obj(st?.gardens)?.[id]?.plots);
}
