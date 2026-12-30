/**
 * The House Radio (report #782, "hear the street music inside our house or get a second one for
 * inside"; Austin's rulings 2026-11-28). Ours: Glitch had no music item for homes, as it had no
 * radio a player could own (js/vine-radio.js). A cutting of the Vine Radio that took root indoors.
 *
 * - Getting it: bought for HOUSE_RADIO_PRICE currants, only by someone who owns the Vine Radio, from
 *   a row in the Vine Radio's Choose music sheet. Paid as a furniture style is (homes-feature
 *   saveFurnitureUpgrade): the purse goes down in the save, a loss the site's ledger always accepts
 *   (LedgerMath::reconcile), for a piece the player keeps. It goes into the house's furniture
 *   storage, never the pack.
 * - More of them (#995, Austin 2026-12-06: "let's allow eligible players be able to purchase an
 *   additional vine radio", then "Let's remove the radio cap. Players can buy more as needed."): an
 *   owner of the House Radio (the only way to have one is the first purchase above) may buy another,
 *   for HOUSE_RADIO_MORE_PRICE each, from the same row, with no limit. One stands in each place at
 *   most (houseRadioPlaceRefusal: the house, your apartment, any other home), so two never fight over
 *   one room's music; they are placed in Decorate, never on a Tower floor.
 * - Where it plays: where it stands. In the house, every house floor and the back yard (the ground
 *   floor's scene), not the Tower; in your apartment (#995, I374), its room and balcony (one scene).
 *   In storage it is quiet. The apartment shares the house's furniture storage, so a piece moves
 *   between them in Decorate. Each place keeps its own choice (on, pick), so each can play its own
 *   music.
 * - What it plays: by default 'street', the same as the Vine Radio, live; so the door between the
 *   home street and the house never restarts the music (game.js setAmbientForStreet carries on the
 *   same radio:<key>, #474). Or its own pick from the Vine Radio's unlocks (a region, a theme track,
 *   the musicblocks). Off, or 'street' while the Vine Radio is stopped, put away or on street style
 *   music, the house plays its own music (js/homes.js homeMusicFile).
 * - Visitors let in, or holding a key, hear it on every floor (or in the apartment, for those let
 *   into the apartment); their "Hear street music instead" (features/vine-radio-feature.js) covers
 *   the whole visit and gives them the house's own music.
 * - Never traded (Austin 2026-11-28, a hard rule): it cannot be sold to a vendor or in the house,
 *   auctioned, mailed, given, traded or dropped (houseRadioRefusal; every path asks it).
 *
 * Pure: no Pixi, no DOM. The house's state is kept with the house's decor (homes-feature,
 * decor.houseRadio on the ground floor: what is owned, `count`, and the house's choice), so a visitor
 * allowed inside reads it from the owner's save with the decor (site src/Neighbours.php forVisitor).
 * #995: the apartment's choice is kept with the apartment (homes.apartment.houseRadio), which the
 * site sends to a visitor let into the apartment.
 *
 * The ledger: the site's LedgerMath counts only tradeable classes (data/economy.json), and the House
 * Radio is none, so a purchase reads to it as a lower purse, a loss it always accepts.
 */

import { HOUSE_RADIO_CLASS, HOUSE_RADIO_NO_TRADE, houseRadioRefusal } from './house-radio-rule.js?v=94bae63a';
import { cleanPick, normalizeRadioState } from './vine-radio.js?v=73986513';

export { HOUSE_RADIO_CLASS, houseRadioRefusal };
export const HOUSE_RADIO_PRICE = 2000;
/**
 * #995: the price of each one after the first, with no limit on how many. Ours (Austin can change
 * it): the same piece at the same price as the first, which sits in the Furniture Store's band for a
 * large piece (Sofa 1,500, Bed 1,700, Door 2,500; homes-catalog.js FURNITURE_STORE) and above an
 * apartment itself (1,500, quarter.js APARTMENT_POL).
 */
export const HOUSE_RADIO_MORE_PRICE = 2000;
/** tools/house-radio-art/build.mjs: 84 x 128 world px, its feet on the art's bottom edge. */
export const HOUSE_RADIO_ART = Object.freeze({ path: 'assets/sprites/furniture/furniture_house_radio@3x.webp', w: 84, h: 128, foot: -18 });
export const HOUSE_RADIO_ICON = 'assets/sprites/icons/furniture_house_radio.webp';
/** The pick that follows the Vine Radio. */
export const SAME_AS_STREET = 'street';

/** Every word it shows (plain, short, no em dashes). */
export const HOUSE_RADIO_TEXT = Object.freeze({
  name: 'House Radio',
  examine: 'A cutting from your Vine Radio. It took root indoors.',
  visitorExamine: 'A cutting from a Vine Radio. It took root indoors.',
  desc: 'A cutting from your Vine Radio. It plays your music where it stands: every floor of your house and the back yard, your Tower, your apartment, your treehouse, or your estate.',
  rowNew: 'New',
  rowLead: 'Plays your music indoors too: every floor of your house and the back yard, your Tower, or any other home. One per place.',
  buy: 'Buy',
  youHave: 'You have',
  short: (price) => `You need ${price.toLocaleString('en-US')} currants`,
  goDecorate: 'Go home and decorate',
  decorate: 'Decorate',
  boughtLine: (price) => `You paid ${price.toLocaleString('en-US')} currants for a House Radio. It waits in your furniture: place it in Decorate.`,
  sheetLead: 'Plays in your house for you and the visitors you let in.',
  chips: Object.freeze(['Every house floor', 'Back yard', 'Not the Tower']),
  /** #1923: standing in your Tower. */
  sheetLeadTower: 'Plays in your Tower for you and the visitors you let in.',
  chipsTower: Object.freeze(['Every Tower floor', 'Visitors hear it', 'Not the house']),
  /** #995: standing in your apartment. */
  sheetLeadApartment: 'Plays in your apartment for you and the visitors you let in.',
  chipsApartment: Object.freeze(['Your apartment', 'Its balcony', 'Not the house']),
  /** Lane treehome1206: standing in your treehouse. */
  sheetLeadTreehouse: 'Plays in your treehouse for you and the visitors you let in.',
  chipsTreehouse: Object.freeze(['Your treehouse', 'Its back ledge', 'Not the house']),
  /** Standing in a model home of yours. */
  sheetLeadModel: 'Plays in this estate for you and the visitors you let in.',
  chipsModel: Object.freeze(['Every floor', 'Its yard', 'Not the house']),
  on: 'Radio on',
  offSub: 'Off: your house plays its own music',
  offSubTower: 'Off: your Tower plays its own music',
  offSubApartment: 'Off: your apartment plays its own music',
  offSubTreehouse: 'Off: your treehouse plays its own music',
  offSubModel: 'Off: your estate plays its own music',
  onSub: (label) => (label ? `Playing ${label}` : 'Your house plays its own music for now'),
  same: 'Same as my street radio',
  sameSub: (label) => (label ? `Now ${label} · follows your Vine Radio` : 'Your Vine Radio is quiet, so your house plays its own music'),
  own: 'Its own music',
  ownSub: 'Press any song your Vine Radio has unlocked',
  playInHouse: 'Play in my house',
  playInTower: 'Play in my Tower',
  playInApartment: 'Play in my apartment',
  playInTreehouse: 'Play in my treehouse',
  playInModel: 'Play in my estate',
  stopped: 'Stopped',
  playingSame: (label) => `Playing ${label}, same as your street`,
  playing: (label) => `Playing ${label}`,
  houseMusic: 'Your house plays its own music',
  towerMusic: 'Your Tower plays its own music',
  apartmentMusic: 'Your apartment plays its own music',
  treehouseMusic: 'Your treehouse plays its own music',
  modelMusic: 'Your estate plays its own music',
  stopLine: 'You stopped your House Radio. Your house plays its own music.',
  stopLineTower: 'You stopped your House Radio. Your Tower plays its own music.',
  stopLineApartment: 'You stopped your House Radio. Your apartment plays its own music.',
  stopLineTreehouse: 'You stopped your House Radio. Your treehouse plays its own music.',
  stopLineModel: 'You stopped your House Radio. Your estate plays its own music.',
  playLine: 'Your House Radio is on.',
  sameLine: 'Your House Radio plays the same as your street radio.',
  ownLine: (label) => `Your House Radio is playing ${label}.`,
  towerNo: 'The House Radio stays in your house, not the Tower.',
  oneHere: 'One House Radio stands here already.',
  anotherTitle: 'Another House Radio',
  anotherLead: 'One for each of your places, each playing its own music.',
  /** The Vine Radio's own verb (Global chat 2026-12-28: a player looked for another cutting in Cultivate and Decorate). */
  cutting: 'Take a cutting',
  cuttingTip: (price) => `It takes root as a House Radio, for one of your homes. ${price.toLocaleString('en-US')} currants.`,
  cuttingAsk: (price, waiting = 0) => `Take a cutting for ${price.toLocaleString('en-US')} currants? It takes root as a House Radio, which plays your music in one of your homes.${waiting > 0 ? (waiting > 1 ? ` ${waiting} already wait in your furniture.` : ' One already waits in your furniture.') : ''}`,
  cuttingYes: 'Take it',
  cuttingNo: 'Never mind',
  /** #995: shown in the row while some wait in furniture storage. */
  waiting: (n) => (n > 1 ? `${n} wait in your furniture · place them in Decorate` : 'One waits in your furniture · place it in Decorate'),
  anotherBoughtLine: (price) => `You paid ${price.toLocaleString('en-US')} currants for another House Radio. It waits in your furniture: place it in Decorate.`,
  needVine: 'You need a Vine Radio first.',
  noTrade: HOUSE_RADIO_NO_TRADE,
  visitorTitle: (owner) => `${owner} House Radio`,
  visitorLine: (owner, label) => `${owner} House Radio is playing ${label}.`,
  streetInsteadTip: 'Just for you, for this visit. The radio comes back next time.',
});

/**
 * The saved state (decor.houseRadio): `owned` (bought; #995 `count`, how many, kept from 2 up), `on` (the switch, on by
 * default), `pick` (SAME_AS_STREET, or a Vine Radio pick: 'region:<hub>', 'track:<id>', 'blocks'),
 * `blocks` (an own medley's tunes, kept so a visitor hears the same). Anything unknown is the default.
 */
export function normalizeHouseRadio(seed = {}) {
  const src = seed && typeof seed === 'object' ? seed : {};
  const raw = String(src.pick ?? SAME_AS_STREET);
  const own = raw === SAME_AS_STREET ? '' : cleanPick(raw);
  const out = { owned: src.owned === true, on: src.on !== false, pick: own || SAME_AS_STREET };
  // #995: more than one bought (kept only from 2 up: a save from before reads as one).
  const count = Math.floor(Number(src.count));
  if (out.owned && count >= 2) out.count = Math.min(count, Number.MAX_SAFE_INTEGER);
  if (own === 'blocks') {
    const blocks = normalizeRadioState({ on: true, pick: 'blocks', blocks: src.blocks }).blocks;
    if (blocks?.length) out.blocks = blocks;
  }
  return out;
}

/**
 * Where the House Radio plays (pure): any indoor home scene (`room === 'interior'`), including house floors,
 * the back yard, Tower floors (#1923), apartments (#995), treehouses and estates.
 */
export function houseRadioPlaysHere({ room = '' } = {}) {
  return room === 'interior';
}

/**
 * The Vine Radio pick the House Radio plays now, or '' for the house's own music (pure).
 * `house` the House Radio's state, `placed` whether it stands in the house, `street` the Vine
 * Radio's state (cult.radio) and `streetOut` whether the Vine Radio stands out on the street.
 * Returns { pick, blocks } (blocks for a medley) or null.
 *
 * Fallbacks, each to the house's own music: not owned or not placed; switched off; 'street' while
 * the Vine Radio is put away, stopped or on street style music; an own pick that is no longer good.
 */
export function houseRadioPick({ house, placed = false, street = null, streetOut = false } = {}) {
  const h = normalizeHouseRadio(house);
  if (!h.owned || !placed || !h.on) return null;
  if (h.pick === SAME_AS_STREET) {
    if (!streetOut) return null;
    const s = normalizeRadioState(street);
    if (!s.on || !s.pick) return null;
    return s.pick === 'blocks' ? { pick: 'blocks', blocks: s.blocks || [], same: true } : { pick: s.pick, same: true };
  }
  const own = cleanPick(h.pick);
  if (!own) return null;
  return own === 'blocks' ? { pick: 'blocks', blocks: h.blocks || [], same: false } : { pick: own, same: false };
}

/** How many House Radios a saved state owns (0 when none; pure). */
export function houseRadioCount(house) {
  const h = normalizeHouseRadio(house);
  return h.owned ? h.count || 1 : 0;
}

/**
 * May this player buy one now? { ok, reason, text, price, more } (pure). The first needs the Vine
 * Radio; #995 each one after it needs the first (owning the House Radio is what makes a player
 * eligible), with no limit.
 */
export function houseRadioBuyCheck({ vineOwned = false, owned = false, count = owned ? 1 : 0, currants = 0, price = null } = {}) {
  const have = owned ? Math.max(1, Math.floor(Number(count)) || 1) : 0;
  const more = have >= 1;
  const cost = price ?? (more ? HOUSE_RADIO_MORE_PRICE : HOUSE_RADIO_PRICE);
  if (!more && !vineOwned) return { ok: false, reason: 'vine', text: HOUSE_RADIO_TEXT.needVine, price: cost, more };
  if ((Number(currants) || 0) < cost) return { ok: false, reason: 'short', text: HOUSE_RADIO_TEXT.short(cost), price: cost, more };
  return { ok: true, reason: '', text: '', price: cost, more };
}

/**
 * The Buy row's state (pure): 'offer' (none owned: the first), 'another' (#995: one or more owned, so
 * another is for sale, even while one waits in furniture storage; the row says so).
 */
export function houseRadioRowState({ owned = false } = {}) {
  return owned ? 'another' : 'offer';
}

/** #995: how many wait in furniture storage, for the row (pure): `stored` when known, else one when none stands. */
export function houseRadioWaiting({ owned = false, placed = false, stored = null } = {}) {
  if (!owned) return 0;
  if (stored == null) return placed ? 0 : 1;
  return Math.max(0, Math.floor(Number(stored)) || 0);
}

/**
 * #995 / #1923: why a House Radio cannot be placed in this room, or '' (pure): one stands in each
 * place at most (`standingHere`: one stands in this place already, the house's floors counting as
 * one place and the Tower's floors counting as one place).
 */
export function houseRadioPlaceRefusal({ standingHere = false } = {}) {
  if (standingHere) return HOUSE_RADIO_TEXT.oneHere;
  return '';
}

/** The House Radio as a placeable piece (js/home-decor.js furnitureDef), like the trophies. */
export const HOUSE_RADIO_DECOR = Object.freeze({
  classTsid: HOUSE_RADIO_CLASS,
  label: HOUSE_RADIO_TEXT.name,
  desc: HOUSE_RADIO_TEXT.desc,
  baseCost: 0,
  placementSet: Object.freeze(['bookshelf', 'chair', 'front']),
  slot: 'floor',
  tabletop: false,
  canFlip: true,
  art: HOUSE_RADIO_ART,
  noTrade: true,
  source: 'ours (#782, Austin 2026-11-28): the Vine Radio cutting, tools/house-radio-art/build.mjs',
});

/**
 * A visited house's House Radio (neighbours-mp-feature, from the owner's save as the site sends it
 * to a visitor allowed inside): null unless it is owned and stands in the house, else what the
 * visit scene carries ({ owner, ownerId, house, street, streetOut }). `v` is homes-feature
 * visitorHomeState(view). #995: `room` 'apartment' asks for the owner's apartment instead: it stands
 * there, its state from the apartment's copy (all a visitor let into the apartment only is sent).
 */
export function visitHouseRadio(v, { owner = '', ownerId = '', room = 'interior' } = {}) {
  // #995 / #1923: each place keeps its own choice (house on v.decor, Tower on v.towerDecor[0], apartment/treehouse/model on its own room).
  // A street or unknown room has none, never the house's.
  if (!['interior', 'tower', 'apartment', 'treehouse', 'model', 'lot'].includes(room)) return null;
  const isTower = room === 'tower';
  const own = room === 'interior' || isTower ? null : v?.[room] || {};
  const house = normalizeHouseRadio(isTower ? v?.towerDecor?.[0]?.houseRadio : own ? own.houseRadio : v?.decor?.houseRadio);
  const placed = houseRadioPlaced(isTower ? (v?.towerDecor || []) : own ? [own] : [v?.decor, ...(v?.floors?.upper || [])]);
  if (!house.owned || !placed) return null;
  return {
    owner: String(owner || ''),
    ownerId: String(ownerId ?? ''),
    house: (({ count, ...rest }) => rest)(house),
    street: normalizeRadioState(v?.cult?.radio),
    streetOut: v?.cult?.radioOut === true,
  };
}

/** Whether a decor row list holds the House Radio standing (pure). */
export function houseRadioPlaced(decors = []) {
  return decors.some((d) => Array.isArray(d?.placed) && d.placed.some((row) => row?.classTsid === HOUSE_RADIO_CLASS));
}
