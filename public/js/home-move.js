/**
 * Moving house (ours; Austin 2026-12-21): "a way for them to safely move their house and keep everything
 * intact, assuming the new place matches the old place."
 *
 * Glitch had no move: a home was sold and another bought (GameServerJS locations/inc_pols.js pols_sellHouse
 * 126-290, pols_buyHouse 65-95), its trophies and collectibles handed back. The remake's sale does the same
 * (js/home-sale.js): the furniture goes to the Furniture tab, the cabinets into a Moving Box, the balcony or
 * yard back to bare ground. A move is that sale and purchase in one step, so there is no moment without a
 * home and nothing is packed:
 *
 * - What a home holds is the player's, not the address's: the home street, house and yard; the one apartment
 *   room and its balcony or cellar; the one treehouse room and its yard (features/homes-feature.js). A move
 *   changes only the address (online the row in src/Quarter.php, its `move`; solo the slice).
 * - Only between homes of one kind and one shape (homeShape), where every piece stands as it stood: a tower's
 *   apartment to any tower's, a Bottletree building's to any other, a hanging treehouse to a hanging one, a
 *   Ground one to a Ground one, a Quarter lot to any Quarter lot. Never a model home (canMove).
 * - It costs the new price, less what selling the old one brings back (js/quarter.js sellBack: 80%), and MOVING_FEE for the move itself (Austin 2026-12-22:
 *   "increase the price to also cover moving costs", then 1,000): a little more than selling and buying, which packs everything up.
 *
 * PURE: no Pixi, no DOM. The site judges the same (Quarter::shapeOf, Quarter::move).
 */
import { homeKind, isSoonFloor, lotHouseOf, sellBack } from './quarter.js?v=72591866';
import { isGroundTreehouse, isTreehouseBlock, treehouseLot } from './treehouse.js?v=9d4f4d35';
import { isBogApartmentStreet } from './bog-apartments.js?v=6451e660';

/** The kind of the home behind a block street: 'lot' | 'apartment' | 'treehouse' | 'model'. */
export function moveKind(street) {
  return isTreehouseBlock(street) ? 'treehouse' : homeKind(street);
}

/** The rooms behind a lot (Quarter::shapeOf's words): homes of one shape hold the same furniture in the same places. '' unknown. */
export function homeShape(street, lot) {
  const kind = moveKind(street);
  if (kind === 'treehouse') {
    const style = treehouseLot(street, lot)?.style;
    return style ? (isGroundTreehouse(style) ? 'treehouse-ground' : 'treehouse-hanging') : '';
  }
  if (kind === 'model') return ''; // never moved into or out of (canMove), and no Look inside: its model stands open to walk through
  if (kind === 'apartment') return isBogApartmentStreet(street) ? 'apartment-bog' : 'apartment-tower';
  return 'lot';
}

/** Whether a home of `kind` can be moved from or to. Not a model home: it is sold, and another bought (own-a-model-home; Quarter.php refuses it too). */
export const canMove = (kind) => ['lot', 'apartment', 'treehouse'].includes(kind);

/** What the move itself costs, whatever the homes (ours, Austin 2026-12-22; Quarter.php MOVING_FEE is the same). */
export const MOVING_FEE = 1000;

/** What a move costs: the new home's price and MOVING_FEE, less what the old one sells for (a kind that moves sells for a lot's share). Below 0: currants come back. */
export function moveCost(price, paid) {
  return Math.max(0, Math.floor(Number(price) || 0)) + MOVING_FEE - sellBack(Math.max(0, Math.floor(Number(paid) || 0)));
}

/** Why `from` ({ street, lot, paid }) can't move to the free lot `to` ({ street, lot, price }), or null: 'model' | 'closed' | 'shape' | 'currants'. */
export function moveWhy({ from, to, currants = 0 }) {
  if (!canMove(moveKind(to.street)) || !canMove(moveKind(from.street))) return 'model';
  if (isSoonFloor(to.street)) return 'closed';
  const shape = homeShape(to.street, to.lot);
  if (!shape || shape !== homeShape(from.street, from.lot)) return 'shape';
  return moveCost(to.price, from.paid) > currants ? 'currants' : null;
}

const n = (v) => Math.abs(Math.floor(Number(v) || 0)).toLocaleString('en-US');
/** A home's name can carry the player's own words: no markup reaches the card (js/home-sale.js does the same). */
const plain = (s) => String(s || '').replace(/[<>]/g, '');

export const MOVE_TEXT = Object.freeze({
  /** One home of the kind: "Move here"; several: each named. */
  verb: (from = '') => (from ? `Move here from ${from}` : 'Move here'),
  tip: (from, cost) => `Move from ${from} with everything kept in place${cost > 0 ? ` (${n(cost)} currants)` : ''}`,
  yes: 'Move here',
  no: 'Stay where I am',
  shape: "The rooms there are a different shape, so your things couldn't stay where they are.", // Quarter.php TEXT_SHAPE
  model: "You can't move into or out of a model home. Sell the one you have and buy the other.",
  currants: (cost) => `Moving here costs ${n(cost)} currants (more than you have right now!)`,
  done: (from, to, cost) => `You moved from ${from} to ${to}. Everything is just as you left it.${cost > 0 ? ` It cost ${n(cost)} currants.` : cost < 0 ? ` You got ${n(cost)} currants back.` : ''}`,
});

/** What stays as it is, by kind. */
const KEPT = Object.freeze({
  lot: 'Your home street, your house, your yard and everything in them stay exactly as they are. So does the name on your sign. Only the address changes.',
  apartment: 'Your furniture, cabinets, walls and everything growing stay exactly where they are. Your keys and name plaque come with you. Only the door changes.',
  treehouse: 'Your furniture, cabinets, walls, yard and treehouse style stay exactly as they are. Only the address changes.',
});

/** The question's text (js/quest-text.js markup: <br> only). `newHouse`: your house is the old lot's own, and the new lot's looks different. */
export function moveText({ kind, from, to, price = 0, paid = 0, newHouse = false }) {
  const back = sellBack(paid);
  const cost = moveCost(price, paid);
  const money = cost > 0
    ? `This costs ${n(cost)} currants: ${n(price)} for the new place and ${n(MOVING_FEE)} for the move${back > 0 ? `, less ${n(back)} back for the old one` : ''}.`
    : cost < 0
      ? `You get ${n(cost)} currants back: ${n(back)} for the old place, less ${n(price)} for the new one and ${n(MOVING_FEE)} for the move.`
      : 'It costs nothing: the old place pays for the new one and the move.';
  return [
    `Move from ${plain(from)} to ${plain(to)}?`,
    KEPT[kind] || KEPT.lot,
    ...(newHouse ? ["Your house shows your lot's own house, so it will change to the new lot's. You can pick another in Customize your house."] : []),
    money,
    `${plain(from)} goes back on sale.`,
  ].join('<br><br>');
}

/** Does moving a Quarter lot change the house you see? Only when your house is the lot's own (`homeHouse`) and the two lots' differ. */
export function moveChangesHouse(from, to, homeHouse) {
  return homeHouse === true && lotHouseOf(from.street, from.lot) !== lotHouseOf(to.street, to.lot);
}

/** The treehouse style to keep after a move, so it looks as it did: '' when the new lot's own is already that. */
export function movedTreeStyle(from, to, picked = '') {
  const shown = picked || treehouseLot(from.street, from.lot)?.style || '';
  return shown === treehouseLot(to.street, to.lot)?.style ? '' : shown;
}
