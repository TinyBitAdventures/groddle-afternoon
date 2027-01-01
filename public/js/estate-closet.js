/**
 * An estate's built-in storage closet (Austin 2026-12-28: "Maybe we should turn it into a built-in storage closet?").
 * Rules only: no Pixi, no DOM.
 *
 * What Glitch had: the double doors in the yard of the Alakol houses are their cabinet, the Elegant 4x8 Cabinet
 * (items/bag_cabinet_alakol_4_4.js: 32 slots), the piece the houses' own art calls `placeholder_storage`; players' Snaps
 * of the model homes show it there. A house template's cabinet was `nodelete` (locations/inc_upgrades.js 397 and 645): it
 * came with the house, stayed, and was opened by its owner and whoever held the key (bag_cabinet_base isOwner).
 *
 * Ours (inventions: estate-closet): it is a class of its own rather than that cabinet, so it can never be an item: it is
 * in no store, no Furniture tab, no pack and no Moving Box. An owned model home (home-decor.js, `place: 'model'`) always
 * has exactly one, at the spot its layout file names (home.closet, tools/model-home/interior.mjs). It is a placed row
 * like any cabinet, so its slots, its key holders, the Finder and the Craftybot find it as they find those. It holds
 * nothing on top (its top is the wall's), and nothing moves it, turns it or picks it up. Giving the home up packs what
 * was in it with the rest and the closet is simply gone.
 */
import { OLD_CABINETS } from './old-house-storage-data.js?v=fa3e6097';

const DOORS = OLD_CABINETS.bag_cabinet_alakol_4_4;

export const ESTATE_CLOSET_CLASS = 'bag_cabinet_estate';

export const ESTATE_CLOSET_TEXT = Object.freeze({
  label: 'Storage Closet',
  desc: 'It came with the house, and it stays with the house.',
  fixed: 'The storage closet is built in. It stays where it is.',
  slots: (n) => `This closet has ${n} slots.`,
  look: 'look',
  lookTip: 'See what is behind the doors',
  show: `A built-in closet with ${DOORS.cols * DOORS.rows} slots. Every home like this one comes with its own.`,
  /** Austin 2027-01-01 (#2298, Osprey): the cabinets that only furnish a show home say so. */
  cabinet: 'Cabinet',
  display: 'This cabinet is only for show, so it stays shut. The cabinets in a home of your own open.',
});

/** Its slots, as Glitch's cabinet (js/home-storage.js CABINETS). */
export const ESTATE_CLOSET_SLOTS = Object.freeze({ cols: DOORS.cols, rows: DOORS.rows, rowsDisplay: DOORS.rowsDisplay });

/** Its row in the furniture's shape (js/home-decor.js furnitureDef). No `surface`: nothing stands on it. */
export const ESTATE_CLOSET_DECOR = Object.freeze({
  classTsid: ESTATE_CLOSET_CLASS,
  label: ESTATE_CLOSET_TEXT.label,
  desc: ESTATE_CLOSET_TEXT.desc,
  baseCost: 0,
  placementSet: Object.freeze(['bookshelf']),
  slot: 'floor',
  tabletop: false,
  canFlip: false,
  art: Object.freeze({ ...DOORS.art }),
  noTrade: true,
  builtIn: true,
  source: 'items/bag_cabinet_alakol_4_4.js (built in: inventions estate-closet)',
});

export function isEstateCloset(row) {
  return (typeof row === 'string' ? row : row?.classTsid) === ESTATE_CLOSET_CLASS;
}

/**
 * Exactly one closet in `state.placed`, at `spot` ({ x, y } the foot of its doors). The one there keeps its id (its
 * number at the site) and what it holds. With no spot nothing changes. Mutates `state`; true when anything changed.
 */
export function keepEstateCloset(state, spot) {
  if (!spot) return false;
  const all = state.placed.filter(isEstateCloset);
  const row = all.find((r) => r.contents?.some(Boolean)) || all[0];
  const at = { x: spot.x, y: spot.y, slot: 'floor', on: null, facingRight: true };
  if (!row) {
    const z = Math.min(0, ...state.placed.map((r) => Number(r.z) || 0)) - 1;
    state.placed.push({ id: state.nextId, classTsid: ESTATE_CLOSET_CLASS, ...at, z });
    state.nextId += 1;
    return true;
  }
  const same = all.length === 1 && Object.entries(at).every(([k, v]) => row[k] === v) && row.plat === undefined;
  Object.assign(row, at);
  delete row.plat;
  if (all.length > 1) state.placed = state.placed.filter((r) => r === row || !isEstateCloset(r));
  return !same;
}
