/**
 * A key to one home (I772, Austin 2026-12-24, ours) and what each home is called (#1797): its address, as the Your
 * places window names it (features/quarter-feature.js abodeHoldingsLabelled): "240 Gregarious Towers", "1215 Doon Way
 * Treehouses". The keyring window (features/neighbours-mp-feature.js), the Key Ring (features/key-ring-feature.js)
 * and every key card read the names here, so one home has one name everywhere.
 *
 * A home is { place, street, lot }: `place` its place name (js/home-rooms.js), the rest the site's (Neighbours.php
 * keysAnswer: your own under `homes`, a friend's with the key itself). The house has an address when it stands on a
 * Quarter lot, else it is "Your house". Where a friend hides their name at a home, its key comes with `hidden` and no
 * address. Pure: no DOM, no engine.
 */
import { lotName } from './quarter.js?v=16fc30c2';
import { treehouseLotName } from './treehouse.js?v=86d4ffbc';
import { cleanRoomNo, placeName, readPlaceName } from './home-rooms.js?v=ad14001e';

const KIND = Object.freeze({ house: 'House', apartment: 'Apartment', treehouse: 'Treehouse' });

export const HOME_KEYS_TEXT = Object.freeze({
  yourHouse: 'Your house',
  keyTo: (kind) => `A key to their ${kind}`,
  hidden: 'They keep its address private.',
});

/** What a place is: 'house', 'apartment' or 'treehouse', whichever room. PURE. */
export const homeKind = (place) => readPlaceName(place)?.kind || 'house';

/** A key's place as the site names it ('house', 'apartment:1'), 'house' for anything else. PURE. */
export function keyPlace(place) {
  const at = readPlaceName(place);
  return at ? placeName(at.kind, at.room) : 'house';
}

/** A home as the site sends it, checked: { place, street, lot, hidden }; no street or lot where it says none. PURE. */
export function cleanHome(row) {
  const lot = Number(row?.lot);
  const street = typeof row?.street === 'string' && /^G[A-Z0-9]{8,23}$/.test(row.street) ? row.street : '';
  const known = street && Number.isInteger(lot) && lot > 0;
  return { place: keyPlace(row?.place), street: known ? street : '', lot: known ? lot : 0, hidden: row?.hidden === true };
}

/** A home's address, '' with none known. PURE. */
export function homeAddress(home) {
  if (!home?.street || !home.lot) return '';
  return homeKind(home.place) === 'treehouse' ? treehouseLotName(home.lot, home.street) : lotName(home.lot, home.street);
}

const ORDER = ['house', 'apartment', 'treehouse'];
/** The house, then the apartments, then the treehouses, each by its room number. PURE. */
export function byHome(a, b) {
  const [x, y] = [a, b].map((p) => readPlaceName(p) || { kind: 'house', room: 0 });
  return ORDER.indexOf(x.kind) - ORDER.indexOf(y.kind) || cleanRoomNo(x.room) - cleanRoomNo(y.room);
}

/**
 * Your homes with keys of their own, in order: [{ place, kind, label, sub }]: the address with its kind under it, or
 * "Your house". `keys`: neighbours-mp.js normalizeKeys. A site from before each home had keys names no homes: then
 * the house and the apartment. PURE.
 */
export function keyHomes(keys) {
  if (!keys) return [];
  const homes = keys.exact
    ? keys.homes
    : [keys.hasHouse && { place: 'house' }, keys.hasApartment && { place: 'apartment' }].filter(Boolean);
  return [...homes].sort((a, b) => byHome(a.place, b.place)).map((h) => ({ place: h.place, kind: homeKind(h.place), ...homeName(keys, h.place) }));
}

/** One of your homes by its place: { label, sub }: its address and kind; with none known "Your house", "Apartment 2". PURE. */
export function homeName(keys, place) {
  const at = readPlaceName(place) || { kind: 'house', room: 0 };
  const address = homeAddress((keys?.homes || []).find((h) => h.place === keyPlace(place)));
  if (address) return { label: address, sub: KIND[at.kind] };
  if (at.kind === 'house') return { label: HOME_KEYS_TEXT.yourHouse, sub: '' };
  return { label: at.room ? `${KIND[at.kind]} ${at.room + 1}` : KIND[at.kind], sub: '' };
}

/** One of your homes inside a sentence: "your apartment at 240 Gregarious Towers", "your house". PURE. */
export function yourHome(keys, place) {
  const address = homeAddress((keys?.homes || []).find((h) => h.place === keyPlace(place)));
  return `your ${homeKind(place)}${address ? ` at ${address}` : ''}`;
}

/** The home the keyring shows: the one picked while you hold it, else your first, 'house' with none. PURE. */
export function homeShown(keys, picked) {
  const homes = keyHomes(keys);
  return (homes.find((h) => h.place === keyPlace(picked)) || homes[0])?.place || 'house';
}

/** Whether you hold that home, so can give a key to it. PURE. */
export const holdsHome = (keys, place) => keyHomes(keys).some((h) => h.place === keyPlace(place));

/** A key a friend gave you, on its card: { label, sub }: the address and what it is; hidden or on no lot, the kind alone. PURE. */
export function receivedName(key) {
  const kind = KIND[homeKind(key?.place)];
  const address = homeAddress(key);
  return address ? { label: address, sub: kind } : { label: kind, sub: key?.hidden ? HOME_KEYS_TEXT.hidden : '' };
}

/** The same in the keyring window's one line: "A key to their apartment, 240 Gregarious Towers." PURE. */
export function receivedWords(key) {
  const address = homeAddress(key);
  return `${HOME_KEYS_TEXT.keyTo(homeKind(key?.place))}${address ? `, ${address}` : ''}.${key?.hidden ? ` ${HOME_KEYS_TEXT.hidden}` : ''}`;
}
