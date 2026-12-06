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
 * - One per house: once owned it cannot be bought again; it stands on a house floor or in your
 *   apartment (#995), placed in Decorate, never on a Tower floor.
 * - Where it plays: where it stands. In the house, every house floor and the back yard (the ground
 *   floor's scene), not the Tower; in your apartment (#995, I374), its room and balcony (one scene).
 *   In storage it is quiet. The apartment shares the house's furniture storage, so the one piece moves
 *   between them in Decorate.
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
 * Pure: no Pixi, no DOM. Its state is kept with the house's decor (homes-feature, decor.houseRadio
 * on the ground floor), so a visitor allowed inside reads it from the owner's save with the decor
 * (site src/Neighbours.php forVisitor). #995: the save writes a copy with the apartment
 * (homes.apartment.houseRadio), which the site sends to a visitor let into the apartment and not the
 * house; the house's copy is the one the owner's game reads.
 */

import { HOUSE_RADIO_CLASS, HOUSE_RADIO_NO_TRADE, houseRadioRefusal } from './house-radio-rule.js?v=49e87784';
import { cleanPick, normalizeRadioState } from './vine-radio.js?v=858eca19';

export { HOUSE_RADIO_CLASS, houseRadioRefusal };
export const HOUSE_RADIO_PRICE = 2000;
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
  desc: 'A cutting from your Vine Radio. It plays your music where it stands: every floor of your house and the back yard, or your apartment.',
  rowNew: 'New',
  rowLead: 'Plays your music in your house too: every floor and the back yard, or in your apartment. One per house.',
  buy: 'Buy',
  youHave: 'You have',
  short: (price) => `You need ${price.toLocaleString('en-US')} currants`,
  bought: 'In your furniture · place it in Decorate',
  owned: 'Owned · in your house',
  ownedApartment: 'Owned · in your apartment',
  goDecorate: 'Go home and decorate',
  decorate: 'Decorate',
  boughtLine: (price) => `You paid ${price.toLocaleString('en-US')} currants for a House Radio. It waits in your furniture: place it in Decorate.`,
  sheetLead: 'Plays in your house for you and the visitors you let in.',
  chips: Object.freeze(['Every house floor', 'Back yard', 'Not the Tower']),
  /** #995: standing in your apartment. */
  sheetLeadApartment: 'Plays in your apartment for you and the visitors you let in.',
  chipsApartment: Object.freeze(['Your apartment', 'Its balcony', 'Not the house']),
  on: 'Radio on',
  offSub: 'Off: your house plays its own music',
  offSubApartment: 'Off: your apartment plays its own music',
  onSub: (label) => (label ? `Playing ${label}` : 'Your house plays its own music for now'),
  same: 'Same as my street radio',
  sameSub: (label) => (label ? `Now ${label} · follows your Vine Radio` : 'Your Vine Radio is quiet, so your house plays its own music'),
  own: 'Its own music',
  ownSub: 'Pick from what your Vine Radio has unlocked',
  playInHouse: 'Play in my house',
  stopped: 'Stopped',
  playingSame: (label) => `Playing ${label}, same as your street`,
  playing: (label) => `Playing ${label}`,
  houseMusic: 'Your house plays its own music',
  apartmentMusic: 'Your apartment plays its own music',
  stopLine: 'You stopped your House Radio. Your house plays its own music.',
  stopLineApartment: 'You stopped your House Radio. Your apartment plays its own music.',
  playLine: 'Your House Radio is on.',
  sameLine: 'Your House Radio plays the same as your street radio.',
  ownLine: (label) => `Your House Radio is playing ${label}.`,
  towerNo: 'The House Radio stays in your house, not the Tower.',
  oneOnly: 'One House Radio per house.',
  needVine: 'You need a Vine Radio first.',
  noTrade: HOUSE_RADIO_NO_TRADE,
  visitorTitle: (owner) => `${owner} House Radio`,
  visitorLine: (owner, label) => `${owner} House Radio is playing ${label}.`,
  streetInsteadTip: 'Just for you, for this visit. The radio comes back next time.',
});

/**
 * The saved state (decor.houseRadio): `owned` (bought: one per house), `on` (the switch, on by
 * default), `pick` (SAME_AS_STREET, or a Vine Radio pick: 'region:<hub>', 'track:<id>', 'blocks'),
 * `blocks` (an own medley's tunes, kept so a visitor hears the same). Anything unknown is the default.
 */
export function normalizeHouseRadio(seed = {}) {
  const src = seed && typeof seed === 'object' ? seed : {};
  const raw = String(src.pick ?? SAME_AS_STREET);
  const own = raw === SAME_AS_STREET ? '' : cleanPick(raw);
  const out = { owned: src.owned === true, on: src.on !== false, pick: own || SAME_AS_STREET };
  if (own === 'blocks') {
    const blocks = normalizeRadioState({ on: true, pick: 'blocks', blocks: src.blocks }).blocks;
    if (blocks?.length) out.blocks = blocks;
  }
  return out;
}

/**
 * Where the House Radio plays (pure): a scene of the house. `room` 'interior' (any house floor, the
 * back yard is the ground floor's scene, and your apartment: #995), `tower` true on a Tower floor.
 */
export function houseRadioPlaysHere({ room = '', tower = false } = {}) {
  return room === 'interior' && !tower;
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

/** May this player buy one now? { ok, reason } (pure). */
export function houseRadioBuyCheck({ vineOwned = false, owned = false, currants = 0, price = HOUSE_RADIO_PRICE } = {}) {
  if (!vineOwned) return { ok: false, reason: 'vine', text: HOUSE_RADIO_TEXT.needVine };
  if (owned) return { ok: false, reason: 'owned', text: HOUSE_RADIO_TEXT.oneOnly };
  if ((Number(currants) || 0) < price) return { ok: false, reason: 'short', text: HOUSE_RADIO_TEXT.short(price) };
  return { ok: true, reason: '', text: '' };
}

/** The Buy row's state (pure): 'offer' (not bought), 'bought' (in storage), 'owned' (standing in the house). */
export function houseRadioRowState({ owned = false, placed = false } = {}) {
  if (!owned) return 'offer';
  return placed ? 'owned' : 'bought';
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
  const apartment = room === 'apartment';
  const house = normalizeHouseRadio(apartment ? v?.apartment?.houseRadio || v?.decor?.houseRadio : v?.decor?.houseRadio);
  const placed = houseRadioPlaced(apartment ? [v?.apartment] : [v?.decor, ...(v?.floors?.upper || [])]);
  if (!house.owned || !placed) return null;
  return {
    owner: String(owner || ''),
    ownerId: String(ownerId ?? ''),
    house,
    street: normalizeRadioState(v?.cult?.radio),
    streetOut: v?.cult?.radioOut === true,
  };
}

/** Whether a decor row list holds the House Radio standing (pure). */
export function houseRadioPlaced(decors = []) {
  return decors.some((d) => Array.isArray(d?.placed) && d.placed.some((row) => row?.classTsid === HOUSE_RADIO_CLASS));
}
