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
import { lotName } from './quarter.js?v=9277bcdc';
import { treehouseLotName } from './treehouse.js?v=51237b2f';
import { placeName, readPlaceName } from './home-rooms.js?v=6bb87bd6';
import { HOME_KINDS, HOME_KIND_NAMES, homeKindRow } from './home-kinds.js?v=c82a73fb';
import { homeNameOf } from './home-names.js?v=71835cad';

/** What a home of each kind is called, as a label: 'House', 'Apartment', 'Treehouse', 'Model home'. */
const KIND = Object.freeze(Object.fromEntries(HOME_KIND_NAMES.map((k) => [k, HOME_KINDS[k].noun[0].toUpperCase() + HOME_KINDS[k].noun.slice(1)])));

export const HOME_KEYS_TEXT = Object.freeze({
  yourHouse: 'Your house',
  keyTo: (kind) => `A key to their ${kind}`,
  hidden: 'They keep its address private.',
});

/** A place's home: { kind, room }; the house where none is named (a site from before keys had places), null for no home there is. PURE. */
const homeAt = (place) => (place == null || place === '' || place === 'house' ? { kind: 'house', room: 0 } : readPlaceName(place));

/** What a place is: 'house', 'apartment', 'treehouse' or 'model', whichever room; '' for no home. PURE. */
export const homeKind = (place) => homeAt(place)?.kind || '';

/** The same in a sentence, of a place or of a kind: 'house', 'apartment', 'model home'; 'home' for none we know. PURE. */
export const homeNoun = (place) => homeKindRow(homeKind(place) || place)?.noun || 'home';

/** A key's place as the site names it ('house', 'apartment:1'), 'house' where none is named, '' for no home: it opens none. PURE. */
export function keyPlace(place) {
  const at = homeAt(place);
  return at ? placeName(at.kind, at.room) : '';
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

/** The house, then the apartments, the treehouses and the model homes, each by its room number. PURE. */
export function byHome(a, b) {
  const [x, y] = [a, b].map((p) => homeAt(p) || { kind: '', room: 0 });
  const nth = (kind) => (kind ? HOME_KIND_NAMES.indexOf(kind) : HOME_KIND_NAMES.length);
  return nth(x.kind) - nth(y.kind) || x.room - y.room;
}

/**
 * Your homes with keys of their own, in order: [{ place, kind, label, sub }]: the address with its kind under it, or
 * "Your house"; your own name for one (I893, `names`: js/home-names.js) with the address under it. `keys`: neighbours-mp.js normalizeKeys. A site from before each home had keys names no homes: then
 * the house and the apartment. PURE.
 */
export function keyHomes(keys, names = null) {
  if (!keys) return [];
  const homes = keys.exact
    ? keys.homes
    : [keys.hasHouse && { place: 'house' }, keys.hasApartment && { place: 'apartment' }].filter(Boolean);
  return homes.filter((h) => homeKind(h.place)).sort((a, b) => byHome(a.place, b.place)).map((h) => ({ place: h.place, kind: homeKind(h.place), ...homeName(keys, h.place, names) }));
}

/** One of your homes by its place as your names are kept: { kind, street, lot }; null for one whose address is not known. PURE. */
export function namedHome(keys, place) {
  const kind = homeKind(place);
  if (kind === 'house') return { kind };
  const h = kind ? (keys?.homes || []).find((x) => x.place === keyPlace(place)) : null;
  return h?.street && h.lot ? { kind, street: h.street, lot: h.lot } : null;
}

/**
 * One of your homes by its place: { label, sub }: its address and kind; with none known "Your house", "Apartment 2"; '' for
 * no home. With a name of your own (`names`), that, and what it would have been called under it. PURE.
 */
export function homeName(keys, place, names = null) {
  const own = names ? homeNameOf(names, namedHome(keys, place)) : '';
  const called = addressName(keys, place);
  return own ? { label: own, sub: called.label } : called;
}

function addressName(keys, place) {
  const at = homeAt(place);
  if (!at) return { label: '', sub: '' };
  const address = homeAddress((keys?.homes || []).find((h) => h.place === keyPlace(place)));
  if (address) return { label: address, sub: KIND[at.kind] };
  if (at.kind === 'house') return { label: HOME_KEYS_TEXT.yourHouse, sub: '' };
  // Numbered as you hold them, not by the room the site keeps them in: your only apartment is no "Apartment 2" (flask, 2026-12-27).
  const held = (keys?.homes || []).map((h) => homeAt(h.place)).filter((h) => h?.kind === at.kind).map((h) => h.room).sort((a, b) => a - b);
  const nth = held.includes(at.room) ? held.indexOf(at.room) : at.room - HOME_KINDS[at.kind].firstRoom;
  return { label: nth || held.length > 1 ? `${KIND[at.kind]} ${nth + 1}` : KIND[at.kind], sub: '' };
}

/** One of your homes inside a sentence: "your apartment at 240 Gregarious Towers", "your house". PURE. */
export function yourHome(keys, place) {
  const address = homeAddress((keys?.homes || []).find((h) => h.place === keyPlace(place)));
  return `your ${homeNoun(place)}${address ? ` at ${address}` : ''}`;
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
  const kind = KIND[homeKind(key?.place)] || '';
  const address = homeAddress(key);
  return address ? { label: address, sub: kind } : { label: kind, sub: key?.hidden ? HOME_KEYS_TEXT.hidden : '' };
}

/** The same in the keyring window's one line: "A key to their apartment, 240 Gregarious Towers." PURE. */
export function receivedWords(key) {
  const address = homeAddress(key);
  return `${HOME_KEYS_TEXT.keyTo(homeNoun(key?.place))}${address ? `, ${address}` : ''}.${key?.hidden ? ` ${HOME_KEYS_TEXT.hidden}` : ''}`;
}
