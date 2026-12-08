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
 *   every page (js/yard-wander.js).
 * - home: the house and street look as Neighbours reads it (systems.home
 *   style and house, G796, the homes feature's decor, cultivations, back yard and styles, the
 *   Tower's look and floors; upper house floors are the owner's own, G153).
 *   Private counts (furniture storage) and what a
 *   cabinet holds are left out; so are the owner's own tallies (houseVisits,
 *   rockImgDay, magicRock).
 * - boxes: what each placed cabinet holds (contents), for an open
 *   key-holder's window (M33).
 * - The owner's own stacks in the house and on the Tower's floors (the save's
 *   droppedItems entry, which the site's Neighbours::stackRows reads; R50,
 *   G1224) count as "home": a stack the owner sets down or claims in
 *   Decoration Mode is seen, locked, by visitors there now.
 * - Where the owner's Giant Icons and Garden Gnomes stand in the home (#1074:
 *   moved in Decoration Mode or by a drag; Neighbours::iconRows and gnomeRows
 *   read them from the save) counts as "home" too. An Icon's count is not in
 *   it: that goes by home_icon_tell.
 *
 * Pure: no DOM, no engine. features/home-live-feature.js runs it.
 */

export const HOME_LIVE_STREET = 'RH_HOME_EXT';
export const HOME_LIVE_KINDS = Object.freeze(['yard', 'home', 'boxes']);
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

function decorContents(decor) {
  const placed = Array.isArray(obj(decor)?.placed) ? decor.placed : [];
  return placed.filter((row) => Array.isArray(row?.contents)).map((row) => [row.id, row.contents]);
}

/** The places whose own stacks visitors see (the site's Neighbours::stackRows: the house, Tower floors 0-9). */
export const HOME_LIVE_STACK_PLACES = Object.freeze(['RH_HOME_INT', ...Array.from({ length: 10 }, (_, f) => `RH_HOME_TOWER_${f}`)]);

/** The look of the owner's own stacks in those places (`places`: key -> rows, js/ground-stacks.js ownGroundRows). */
function stackLook(places) {
  const p = obj(places);
  if (!p) return null;
  const out = {};
  for (const key of HOME_LIVE_STACK_PLACES) {
    const rows = Array.isArray(p[key]) ? p[key] : [];
    if (rows.length) out[key] = rows.filter(obj).map((r) => [r.id, r.classTsid, r.count, Math.round(Number(r.x) || 0), Math.round(Number(r.y) || 0), r.on ?? null]);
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
      .flatMap((k) => icons[k].filter(obj).map((r) => [k, r.id, ...at(r)])),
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
  return {
    yard: {
      rocks: street.rocks || [],
      nodes: obj(sf['resource-nodes'])?.nodes || {},
      plots: obj(sf.patches)?.plots || {},
      animals: (Array.isArray(herd.animals) ? herd.animals : []).map((row) => {
        if (!obj(row)) return row;
        const { x, y, ...rest } = row;
        return rest;
      }),
      sticks: herd.sticks || [],
      machines: herd.machines || [],
    },
    home: {
      style: systems.home.style || '',
      // G796: the house and its parts (Customize), so visitors see each change.
      house: obj(systems.home.house) || null,
      decor: decorLook(homes.decor),
      cult: homes.cult || null,
      backYard: homes.backYard || null,
      streetStyle: homes.streetStyle || '',
      yardStyle: homes.yardStyle || '',
      towerDecor: towerDecor.map(decorLook),
      // The apartment (js/apartment.js), so a visitor in it sees each change.
      ...(obj(homes.apartment) ? { apartment: decorLook(homes.apartment) } : {}),
      tower: tower.built === true ? Object.fromEntries(TOWER_LOOK.filter((k) => k in tower).map((k) => [k, tower[k]])) : null,
      ...(stacks ? { stacks: stackLook(stacks) } : {}),
      placed: placedThingsLook(features),
    },
    boxes: [decorContents(homes.decor), ...towerDecor.map(decorContents)],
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
/** A visit's plots by what shows (stage, tree, maturity, fruit): a tree growing redraws the scene, its timers ticking don't. */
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
  return stablePrint({
    home: view?.home || null,
    homes: { ...homes, cult: strip(homes.cult), backYard: strip(homes.backYard), ...(obj(homes.apartment) ? { apartment: { ...homes.apartment, balcony: strip(homes.apartment.balcony) } } : {}), ...(obj(homes.treehouse) ? { treehouse: { ...homes.treehouse, yard: strip(homes.treehouse.yard), plots: plotLooks(homes.treehouse.plots) } } : {}) },
    butler: view?.butler || null,
    gnomes: view?.gnomes || null,
    key: view?.key === true,
  });
}

/** The plots of a garden in a home view: yard 'street' (cult), 'back' (backYard), 'balcony' (apartment.balcony) or 'tree' (treehouse.yard), by its id. */
export function visitGardenPlots(view, yard, id) {
  const homes = obj(view?.homes) || {};
  const st = yard === 'balcony' ? obj(obj(homes.apartment)?.balcony) : yard === 'tree' ? obj(obj(homes.treehouse)?.yard) : yard === 'back' ? obj(homes.backYard) : obj(homes.cult);
  return obj(obj(st?.gardens)?.[id]?.plots);
}
