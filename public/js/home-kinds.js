/**
 * The kinds of home a player can stand in, one row each: every name, prefix and number that keeps one home apart
 * from the next is read from here (Austin 2026-12-26: "Every house needs a unique key and spaces. Doing something in
 * one house shouldn't affect the other house."). tools/build-home-kinds.mjs writes the same rows for the site
 * (groddle-afternoon-site/data/home-kinds.json, src/HomeKinds.php) and the realtime server (data/home-kinds.json,
 * home_kinds.go), so a kind is added in one place. No imports: every module may read it.
 *
 * A row:
 *   rooms      further homes of the kind have a room number (js/home-rooms.js); the first one's is `firstRoom`
 *   slot       the abode slot it takes (js/quarter.js ABODE_BASE_SLOTS), '' for none
 *   scene      its scene here, and with `_<n>` the save's key for what lies at room n
 *   realtime   its room on the realtime server: <realtime><owner>, and `_<n>` past the first
 *   visit      its scene on a visit: MPH_<owner><visit>, and the number past the first
 *   saved      the homes slice that keeps the first one; savedRooms the one that keeps the rest by number
 *   yards      its gardens: the yard's name to the letters the site keeps it by (HomeTending.php yardKept)
 *   things     what names an animal, tree or node in it (HomeYard.php): "t:", "t1:"
 *   boxes      where its cabinets' numbers start (LedgerBoxes.php), 1,000,000 a room
 *   sellBack   the share of what was paid that giving it up returns, [top, bottom]
 *   noun       what the player's words call it
 *
 * The model home (own-a-model-home) has rooms from 1 and never a bare name: room 0 has rules of its own all over.
 */
const row = (r) => Object.freeze({ ...r, yards: Object.freeze({ ...r.yards }), sellBack: r.sellBack ? Object.freeze([...r.sellBack]) : null });

export const HOME_KINDS = Object.freeze({
  house: row({ rooms: false, firstRoom: 0, slot: '', scene: 'RH_HOME_INT', realtime: 'HOUSE_', visit: '_IN', saved: 'decor', savedRooms: '', yards: { back: 'back' }, things: 'b', boxes: 0, sellBack: null, noun: 'house' }),
  apartment: row({ rooms: true, firstRoom: 0, slot: 'apartment', scene: 'RH_HOME_APT', realtime: 'APT_', visit: '_APT', saved: 'apartment', savedRooms: 'apartmentRooms', yards: { balcony: 'p', bog_cellar: 'c' }, things: 'p', boxes: 100000000, sellBack: [4, 5], noun: 'apartment' }),
  treehouse: row({ rooms: true, firstRoom: 0, slot: 'treehouse', scene: 'RH_HOME_TREE', realtime: 'TREE_', visit: '_TREE', saved: 'treehouse', savedRooms: 'treehouseRooms', yards: { tree: 't' }, things: 't', boxes: 200000000, sellBack: [4, 5], noun: 'treehouse' }),
  model: row({ rooms: true, firstRoom: 1, slot: 'lot', scene: 'RH_HOME_MODEL', realtime: 'MODEL_', visit: '_MODEL', saved: '', savedRooms: 'modelRooms', yards: { model: 'm' }, things: 'm', boxes: 300000000, sellBack: [1, 2], noun: 'estate' }),
  // #2071: extra Quarter lots past the starter house (room 0 stays on `house`, rooms 1..99 get independent rooms).
  lot: row({ rooms: true, firstRoom: 1, slot: 'lot', scene: 'RH_HOME_LOT', realtime: 'LOT_', visit: '_LOT', saved: '', savedRooms: 'lotRooms', yards: { lot: 'l' }, things: 'l', boxes: 400000000, sellBack: [4, 5], noun: 'Quarter lot' }),
});

/** The highest room number (js/home-rooms.js HOME_ROOM_MAX), and how far one room's cabinets are from the next's. */
export const HOME_KIND_ROOM_MAX = 99;
export const HOME_KIND_ROOM_BOXES = 1000000;

export const HOME_KIND_NAMES = Object.freeze(Object.keys(HOME_KINDS));
/** The kinds with room numbers: apartment, treehouse, model. */
export const ROOM_KINDS = Object.freeze(HOME_KIND_NAMES.filter((k) => HOME_KINDS[k].rooms));

/** A kind's row, or null: an unknown kind is never read as another. PURE. */
export const homeKindRow = (kind) => (Object.hasOwn(HOME_KINDS, String(kind)) ? HOME_KINDS[kind] : null);

/** Whether `n` is a room number of `kind`: a whole number from its first room to the last. PURE. */
export function isRoomOf(kind, n) {
  const r = homeKindRow(kind);
  return Boolean(r) && Number.isInteger(n) && (r.rooms ? n >= r.firstRoom && n <= HOME_KIND_ROOM_MAX : n === 0);
}

/** A home's place name: 'house', 'apartment', 'apartment:1', 'model:1'; '' for none (a bare 'model', an unknown kind). PURE. */
export function placeOf(kind, n = 0) {
  if (!isRoomOf(kind, n)) return '';
  return n ? `${kind}:${n}` : kind;
}

/** placeOf read back: { kind, room }, or null. PURE. */
export function readPlace(name) {
  const m = /^([a-z]+)(?::([1-9]\d?))?$/.exec(String(name ?? ''));
  if (!m) return null;
  const room = m[2] ? Number(m[2]) : 0;
  return isRoomOf(m[1], room) ? { kind: m[1], room } : null;
}
