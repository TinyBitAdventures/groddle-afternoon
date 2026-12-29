/**
 * R99 (#1746, #1747, Austin 2026-12-23: "Give every home its own room"): each apartment and treehouse you hold has
 * a room number, given by the site with the holding (solo by features/quarter-feature.js). 0 is the first bought,
 * kept in the save where the one room always was; the others beside it (features/homes-feature.js apartmentRooms,
 * treehouseRooms). The scene is RH_HOME_APT or RH_HOME_TREE whichever room is shown; what the save keeps by place
 * (stacks on the floor, animals, Patches, nodes) has the room in its key: RH_HOME_APT_1.
 *
 * Every name here comes from the kind's row in js/home-kinds.js. A model home's rooms start at 1 (RH_HOME_MODEL_1,
 * 'model:1'), and it has no bare name. A kind that has no row, or a room it does not have, gives '' or null: it is
 * never read as another home.
 */
import { HOME_KINDS, HOME_KIND_ROOM_MAX, ROOM_KINDS, homeKindRow, isRoomOf, placeOf, readPlace } from './home-kinds.js?v=c82a73fb';

export const HOME_ROOM_MAX = HOME_KIND_ROOM_MAX;
const roomShown = Object.fromEntries(ROOM_KINDS.map((kind) => [kind, HOME_KINDS[kind].firstRoom]));
// js/homes.js HOME_APARTMENT_TSID and HOME_TREEHOUSE_TSID (that file reads js/quarter.js, which reads this one).
const ROOM_KIND_BY_TSID = Object.freeze(Object.fromEntries(ROOM_KINDS.map((kind) => [HOME_KINDS[kind].scene, kind])));
const ROOM_KEY = new RegExp(`^(${Object.keys(ROOM_KIND_BY_TSID).join('|')})_(\\d{1,2})$`);

/** A room number: 0 to HOME_ROOM_MAX, 0 for anything else. PURE. */
export function cleanRoomNo(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= HOME_ROOM_MAX ? n : 0;
}

/** The room of `kind` (apartment | treehouse | model) shown now, or shown last. */
export function homeRoomNo(kind) {
  return Object.hasOwn(roomShown, kind) ? roomShown[kind] : 0;
}

/** features/homes-feature.js useHomeRoom: the room of `kind` now shown; a number the kind has not is its first. */
export function setHomeRoomNo(kind, n) {
  if (!Object.hasOwn(roomShown, kind)) return;
  const room = cleanRoomNo(n);
  roomShown[kind] = isRoomOf(kind, room) ? room : HOME_KINDS[kind].firstRoom;
}

/** The save's key for room `n` of `kind`: RH_HOME_APT for room 0, RH_HOME_APT_1 for the next; '' for a room the kind has not. PURE. */
export function homeRoomKey(kind, n) {
  const room = cleanRoomNo(n);
  if (!isRoomOf(kind, room)) return '';
  return room ? `${HOME_KINDS[kind].scene}_${room}` : HOME_KINDS[kind].scene;
}

/** The room a key names ({ kind, room }): RH_HOME_APT_1 its own, RH_HOME_APT_0 room 0, RH_HOME_APT the room shown; else null. */
export function homeRoomOfKey(key) {
  const k = String(key || '');
  if (Object.hasOwn(ROOM_KIND_BY_TSID, k)) return { kind: ROOM_KIND_BY_TSID[k], room: homeRoomNo(ROOM_KIND_BY_TSID[k]) };
  const m = ROOM_KEY.exec(k);
  const at = m ? { kind: ROOM_KIND_BY_TSID[m[1]], room: cleanRoomNo(m[2]) } : null;
  return at && isRoomOf(at.kind, at.room) ? at : null;
}

/** Where the save keeps what is at `tsid`: a home room's own key, any other street as it is. */
export function placeKey(tsid) {
  const at = homeRoomOfKey(tsid);
  return at ? homeRoomKey(at.kind, at.room) : String(tsid || '');
}

/** The smallest room number not in `rooms` (a new home's), from the first `kind` has: 0, a model home's 1; null for a kind with none. PURE. */
export function freeRoomNo(rooms, kind = '') {
  const named = typeof kind === 'string' && kind !== '';
  if (named && !homeKindRow(kind)?.rooms) return null;
  const used = new Set((Array.isArray(rooms) ? rooms : []).map(cleanRoomNo));
  let n = named ? HOME_KINDS[kind].firstRoom : 0;
  while (used.has(n)) n += 1;
  return n;
}

/** A home place's name for its door setting, let-in, knock and garden help: 'apartment', 'apartment:1' (room 0 has none); '' for no home. PURE. */
export function placeName(kind, n = 0) {
  return placeOf(kind, cleanRoomNo(n));
}

/** placeName read back: { kind, room }, or null for anything that is no apartment, treehouse or model home. PURE. */
export function readPlaceName(name) {
  const at = readPlace(name);
  return at && HOME_KINDS[at.kind].rooms ? at : null;
}

const YARD_KINDS = Object.freeze(Object.fromEntries(ROOM_KINDS.flatMap((kind) => Object.keys(HOME_KINDS[kind].yards).map((yard) => [yard, kind]))));

/** A garden's yard in a home with a room number ('balcony', 'tree:1', 'model:1': HomeTending.php yard): { yard, kind, room }, else null. PURE. */
export function readRoomYard(name) {
  const m = /^([a-z_]+)(?::([1-9]\d?))?$/.exec(String(name ?? ''));
  const kind = m && Object.hasOwn(YARD_KINDS, m[1]) ? YARD_KINDS[m[1]] : '';
  const room = cleanRoomNo(m?.[2]);
  return kind && isRoomOf(kind, room) ? { yard: m[1], kind, room } : null;
}

const ownerId = (value) => (/^[1-9]\d{0,18}$/.test(String(value ?? '')) ? String(value) : '');
const kindBy = (field) => Object.fromEntries(ROOM_KINDS.map((kind) => [HOME_KINDS[kind][field], kind]));
const KIND_BY_REALTIME = Object.freeze(kindBy('realtime'));
const KIND_BY_VISIT = Object.freeze(kindBy('visit'));
const REALTIME_ROOM = new RegExp(`^(${Object.keys(KIND_BY_REALTIME).join('|')})([1-9]\\d{0,18})(?:_([1-9]\\d?))?$`);
const VISIT_ROOM = new RegExp(`^MPH_([1-9]\\d{0,18})(${Object.keys(KIND_BY_VISIT).join('|')})([1-9]\\d?)?$`);

/** The realtime server's street of room `n` of an owner's (homes.go): APT_7, APT_7_1, MODEL_7_1; '' for none. PURE. */
export function roomStreet(owner, kind, n = 0) {
  const id = ownerId(owner);
  const room = cleanRoomNo(n);
  if (!id || !homeKindRow(kind)?.rooms || !isRoomOf(kind, room)) return '';
  return `${HOME_KINDS[kind].realtime}${id}${room ? `_${room}` : ''}`;
}

/** roomStreet read back: { owner, kind, room }, or null (a bare MODEL_7 too). PURE. */
export function readRoomStreet(street) {
  const m = REALTIME_ROOM.exec(String(street ?? ''));
  const at = m ? { owner: Number(m[2]), kind: KIND_BY_REALTIME[m[1]], room: cleanRoomNo(m[3]) } : null;
  return at && isRoomOf(at.kind, at.room) ? at : null;
}

/** The scene a visitor to that room stands in: MPH_7_APT, MPH_7_APT1, MPH_7_MODEL1; '' for none. PURE. */
export function roomVisitScene(owner, kind, n = 0) {
  const id = ownerId(owner);
  const room = cleanRoomNo(n);
  if (!id || !homeKindRow(kind)?.rooms || !isRoomOf(kind, room)) return '';
  return `MPH_${id}${HOME_KINDS[kind].visit}${room || ''}`;
}

/** roomVisitScene read back: { owner, kind, room }, or null. PURE. */
export function readRoomVisit(tsid) {
  const m = VISIT_ROOM.exec(String(tsid ?? ''));
  const at = m ? { owner: Number(m[1]), kind: KIND_BY_VISIT[m[2]], room: cleanRoomNo(m[3]) } : null;
  return at && isRoomOf(at.kind, at.room) ? at : null;
}
