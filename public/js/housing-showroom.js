/**
 * Housing Style Showroom (#1536): pure rules, place normalization, style lists,
 * and sandbox seeding for the disposable practice-mode housing sandbox.
 * No Pixi, no DOM.
 *
 * Open: /play/?showroom=house|street|apartment|bog|treehouse[&as=online]
 */

import { FURNITURE_CATALOG } from './homes-catalog.js?v=4c14cf75';
import { SNAPSHOTTERY } from './snaps.js?v=6b6ed85c';
import { homeShape } from './home-move.js?v=f9257f04';
import { isSoonFloor, lotName } from './quarter.js?v=b53308d9';
import { treehouseLot, treehouseLotName } from './treehouse.js?v=16600f17';
import { BOG_APARTMENT_STYLES, defaultBogStyleForLot } from './bog-apartment.js?v=0ed0ace6';

export const SHOWROOM_FEATURE_ID = 'housing-showroom';
export const SHOWROOM_STOCK_QTY = 20;

export const SHOWROOM_PLACES = Object.freeze(['street', 'house', 'apartment', 'bog', 'treehouse']);

export const SHOWROOM_PLACE_TABS = Object.freeze([
  Object.freeze({ id: 'street', label: 'House Street' }),
  Object.freeze({ id: 'house', label: 'House Interior' }),
  Object.freeze({ id: 'apartment', label: 'Tower Apt' }),
  Object.freeze({ id: 'bog', label: 'Bog Apt' }),
  Object.freeze({ id: 'treehouse', label: 'Treehouse' }),
]);

export const SHOWROOM_FLOORS = Object.freeze([
  Object.freeze({ index: 0, label: '1F' }),
  Object.freeze({ index: 1, label: '2F' }),
  Object.freeze({ index: 2, label: '3F' }),
]);

export const SHOWROOM_FRAME_STYLES = Object.freeze([
  Object.freeze({ id: 'groddle', label: 'Groddle' }),
  Object.freeze({ id: 'andra', label: 'Andra' }),
  Object.freeze({ id: 'firebog', label: 'Firebog' }),
]);

export const SHOWROOM_BOG_STYLES = Object.freeze([
  Object.freeze({ id: 'twin', label: 'Twin-Pod' }),
  Object.freeze({ id: 'stacked', label: 'Stacked Cavern' }),
  Object.freeze({ id: 'grand', label: 'Grand 3-Pod' }),
  Object.freeze({ id: 'loft', label: 'Open Loft' }),
  // #1572 (Austin 2026-12-19, Explainer dec-19-afternoon-check call 9): the fifth layout, a roomy room downstairs.
  Object.freeze({ id: 'den', label: 'Downstairs Den' }),
]);

export const SHOWROOM_TREE_LAYOUTS = Object.freeze([
  Object.freeze({ id: 'hanging', label: 'Hanging', style: 'gf02' }),
  Object.freeze({ id: 'ground', label: 'Ground', style: 'gf07' }),
]);

export const SHOWROOM_NUDGERY_SKILLS = Object.freeze(['nudgery_1', 'nudgery_2', 'nudgery_3']);

export const SHOWROOM_EXTRA_FURNITURE_CLASSES = Object.freeze([
  'bag_trophycase_made',
  'bag_furniture_refrigerator',
  'glitchmas_tree',
  'furniture_house_radio',
  'bag_trophycase_ok',
  'bag_trophycase_nice',
  'bag_trophycase_fancy',
  'bag_trophycase_bottletree',
  'bag_trophycase_treehouse',
  'bag_cabinet_bottletree_3_3',
  'bag_cabinet_treehouse_3_3',
  'bag_cabinet_barrel',
]);

export const SHOWROOM_TEXT = Object.freeze({
  banner: 'Housing Showroom',
  // Austin's pick A for #1536 (2026-12-18): say plainly that nothing here is saved, in the Testers'
  // Lab's words (js/tester-lab.js, the housing-showroom prototype: "Nothing saves to your character or bags").
  notice: "Just for trying styles out: nothing you do here is saved, and nothing saves to your character or bags.",
  badge: 'Housing Showroom · your character and bags are untouched',
  collapse: 'Hide',
  expand: 'Show Showroom',
  close: 'Close',
  closeFallback: 'Close this browser tab anytime to return to your normal game.',
  customizeHouse: 'Customize House',
  streetStyle: 'Street Style',
  yardStyle: 'Yard Style',
  decorate: 'Decorate',
  doneDecorating: 'Done Decorating',
  resetRoom: 'Reset Room',
  resetDone: 'Room cleared and furniture storage restocked.',
  towerHint: 'Open Decorate for Apartment Walls, Floors, Ceilings, and Furniture.',
});

/**
 * Look inside (I733, #1734, #1737; ours, inventions: home-look-inside; Austin 2026-12-22: "Look Inside on the sign, opening the Showroom"):
 * a For Sale sign opens the Showroom on that one home, empty as it is sold, in a practice copy anyone may
 * walk about. No style tabs, no Test Lab styles and no stocked furniture there: those stay the testers'.
 */
export const LOOK_INSIDE_TEXT = Object.freeze({
  verb: 'Look inside',
  tip: 'Walk around a model of this home before you buy it',
  ask: (label) => `Look around a model of ${label}? It opens in a new tab, and nothing you do there is saved.`,
  askHere: (label) => `Look around a model of ${label}? Nothing you do there is saved.`,
  yes: 'Look inside',
  no: 'Not now',
  blocked: 'Your browser blocked the new tab. Allow pop-ups for this site, then try again.',
  title: (label) => `Model of ${label}`,
  notice: 'This is how it looks when you buy it. Nothing you do here is saved.',
  // What the model can't show, by the home's shape (js/home-move.js homeShape).
  more: Object.freeze({
    lot: 'If you already have a house, you keep it as it is.',
    'apartment-bog': 'Once it is yours, you can change its layout while decorating.',
  }),
});

/** The model of the home for sale at a lot ({ street, lot, label, shape, place, bogStyle, treeStyle }), or null: no such home. PURE. */
export function lookInsideHome(street, lot) {
  const tsid = String(street || '').toUpperCase();
  const n = Math.floor(Number(lot));
  if (!/^[A-Z0-9]{8,24}$/.test(tsid) || !(n > 0 && n <= 99999) || isSoonFloor(tsid)) return null;
  const shape = homeShape(tsid, n);
  if (!shape) return null;
  const tree = shape.startsWith('treehouse');
  return {
    street: tsid,
    lot: n,
    label: tree ? treehouseLotName(n, tsid) : lotName(n, tsid),
    shape,
    place: tree ? 'treehouse' : shape === 'apartment-bog' ? 'bog' : shape === 'apartment-tower' ? 'apartment' : 'house',
    bogStyle: shape === 'apartment-bog' ? defaultBogStyleForLot(n) : 'twin',
    treeStyle: tree ? treehouseLot(tsid, n).style : '',
  };
}

/** The link that opens it: a character online comes along as it is (js/map-visit.js). PURE. */
export function lookInsideHref(home, { online = false } = {}) {
  return `/play/?showroom=${home.place}&look=${home.street}&lot=${home.lot}${online ? '&as=online' : ''}`;
}

/** Unique list of furniture classes stocked into Showroom storage. PURE. */
export function showroomFurnitureClasses() {
  return [...new Set([...Object.keys(FURNITURE_CATALOG), ...SHOWROOM_EXTRA_FURNITURE_CLASSES])];
}

/** Normalize a requested Showroom place to one of the 5 supported places (default 'house'). PURE. */
export function normalizeShowroomPlace(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'street' || s === 'exterior') return 'street';
  if (s === 'apartment' || s === 'tower' || s === 'apt') return 'apartment';
  if (s === 'bog' || s === 'bogapt' || s === 'froughtful') return 'bog';
  if (s === 'treehouse' || s === 'tree') return 'treehouse';
  return 'house';
}

/** Normalize a Bog Apartment layout id (default 'twin'). PURE. */
export function normalizeShowroomBogStyle(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (BOG_APARTMENT_STYLES.includes(s)) return s;
  if (s === '2' || s === 'bog2') return 'stacked';
  if (s === '3' || s === 'bog3') return 'grand';
  if (s === '4' || s === 'bog4') return 'loft';
  if (s === '5' || s === 'bog5') return 'den';
  return 'twin';
}

/** Normalize a House Interior cross-section frame id (default 'groddle'). PURE. */
export function normalizeShowroomFrameStyle(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'andra' || s === 'firebog') return s;
  return 'groddle';
}

/** Normalize a Treehouse layout ('hanging' | 'ground', default 'hanging'). PURE. */
export function normalizeShowroomTreeLayout(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'ground' || s === 'gf07' || s === 'gf08' || s === 'gf09') return 'ground';
  return 'hanging';
}

/** Normalize a House Interior floor index (0..2, default 0). PURE. */
export function normalizeShowroomFloor(raw) {
  const n = Math.floor(Number(raw));
  if (n === 1 || n === 2) return n;
  if (String(raw || '').trim().toLowerCase() === '2f') return 1;
  if (String(raw || '').trim().toLowerCase() === '3f') return 2;
  return 0;
}

/** Treehouse style id ('gf02' for hanging, 'gf07' for ground). PURE. */
export function showroomTreeStyleFor(layout) {
  return normalizeShowroomTreeLayout(layout) === 'ground' ? 'gf07' : 'gf02';
}

/**
 * Parse Showroom URL parameters. Inert outside solo practice mode or when another
 * special mode (?draft, ?mapdraft, ?map, ?climblab) owns the page. PURE.
 */
export function showroomParams(search, { practice = false, multiplayer = false } = {}) {
  if (multiplayer === true || practice !== true) return null;
  let p;
  try {
    p = search instanceof URLSearchParams ? search : new URLSearchParams(String(search || ''));
  } catch {
    return null;
  }
  if (!p.has('showroom') || p.has('draft') || p.has('mapdraft') || p.has('map') || p.has('climblab')) {
    return null;
  }
  // Look inside: one home's model; a link to no home for sale opens the Showroom as ever.
  const look = p.has('look') ? lookInsideHome(p.get('look'), p.get('lot')) : null;
  if (look) {
    return { place: look.place, bogStyle: look.bogStyle, frameStyle: 'groddle', floor: 0, treeLayout: look.shape === 'treehouse-ground' ? 'ground' : 'hanging', look };
  }
  return {
    place: normalizeShowroomPlace(p.get('showroom')),
    bogStyle: normalizeShowroomBogStyle(p.get('bogstyle')),
    frameStyle: normalizeShowroomFrameStyle(p.get('framestyle')),
    floor: normalizeShowroomFloor(p.get('floor')),
    treeLayout: normalizeShowroomTreeLayout(p.get('treestyle')),
  };
}

/** Concise state descriptor for bug report context (e.g. 'bog/loft', 'house/1F/andra'). PURE. */
export function showroomDetail(state) {
  if (!state) return '';
  const place = normalizeShowroomPlace(state.place);
  if (place === 'bog') return normalizeShowroomBogStyle(state.bogStyle);
  if (place === 'house') {
    const floor = `${normalizeShowroomFloor(state.floor) + 1}F`;
    const frame = normalizeShowroomFrameStyle(state.frameStyle);
    return `${floor}/${frame}`;
  }
  if (place === 'treehouse') return normalizeShowroomTreeLayout(state.treeLayout);
  return '';
}

/**
 * Seed the disposable Showroom practice copy with full housing access, stocked furniture,
 * Lab Tier 5 styles, Nudgery I-III, Snapshottery, and 3 house floors.
 * Never call outside practice mode.
 */
export function seedShowroomSandbox(engine, { stockQty = SHOWROOM_STOCK_QTY, look = null } = {}) {
  if (!engine || engine.mode === 'multiplayer') return { ok: false, reason: 'not-sandbox' };
  if (typeof engine.grantHome === 'function') {
    engine.grantHome('meadow');
  } else if (engine.homeState && typeof engine.homeState === 'object') {
    engine.homeState.owned = true;
  }

  // Look inside: the empty home, one floor, and nothing of the testers' or of the character's own rooms.
  if (look) {
    const fresh = engine.query?.('showroomFresh', engine) || null;
    return { ok: true, look: true, floors: fresh?.floors ?? 1 };
  }

  if (engine.pc && typeof engine.pc === 'object') {
    engine.pc.currants = 999_999_999;
    engine.pc.imagination = 999_999_999;
    engine.pc.level = Math.max(Math.floor(Number(engine.pc.level) || 1), 60);
    const upgrades = Array.isArray(engine.pc.imaginationUpgrades) ? engine.pc.imaginationUpgrades : [];
    if (!upgrades.includes(SNAPSHOTTERY)) {
      engine.pc.imaginationUpgrades = [...upgrades, SNAPSHOTTERY];
    }
  }

  if (engine.inv && typeof engine.inv === 'object') {
    engine.inv.wall_segment = Math.max(50, Math.floor(Number(engine.inv.wall_segment) || 0));
    engine.inv.construction_tool = Math.max(1, Math.floor(Number(engine.inv.construction_tool) || 0));
  }

  const labUnlock = {
    unlockedTier: 5,
    stylesUnlocked: true,
    keepsakes: [],
    wallJumpLab: false,
  };
  if (engine.testerLabState && typeof engine.testerLabState === 'object') {
    for (const k of Object.keys(engine.testerLabState)) delete engine.testerLabState[k];
    Object.assign(engine.testerLabState, labUnlock);
  } else {
    engine.testerLabState = labUnlock;
  }

  for (const skillId of SHOWROOM_NUDGERY_SKILLS) {
    const learned = Array.isArray(engine.learnedSkills) && engine.learnedSkills.includes(skillId);
    if (!learned) {
      if (typeof engine.grantSkill === 'function') engine.grantSkill(skillId);
      else if (Array.isArray(engine.learnedSkills)) engine.learnedSkills.push(skillId);
    }
  }

  const classes = showroomFurnitureClasses();
  const seededHomes = engine.query?.('showroomSeed', { classes, count: stockQty }, engine) || null;

  engine.updateHud?.();
  engine.refreshPack?.();
  return {
    ok: true,
    classesCount: classes.length,
    stockQty,
    unlockedTier: 5,
    floors: seededHomes?.floors ?? 3,
  };
}
