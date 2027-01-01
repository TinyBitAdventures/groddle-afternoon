/**
 * A group hall's social side (lane hallsocial1203, Austin 2026-12-02): pure rules and words, no DOM
 * and no Pixi. features/group-hall-social-feature.js draws and runs it; the site keeps everything
 * (groddle-afternoon-site src/HallSocial.php and the roles in src/Groups.php) and the realtime server
 * checks who stands where (groddle-afternoon-server group_hall_social.go).
 *
 * What Glitch left (GameServerJS, CC0):
 * - groups/group.js doCreate 24-88: a group's levels were 1 "Administrator" and 2 "Member" (its
 *   creator an Administrator, group.js:76-80), and admin_add_role 586-679 let administrators add
 *   roles of their own between them. The roles here are those two, and an Officer between (ours,
 *   as an administrator could have made one).
 * - Tiny Speck's blog (2011-06-01) planned halls as private locations a group builds; quest.js:188
 *   and inc_pols.js pols_canEnter 286-349 kept a hall to its members. inc_transit.js:561 has a TODO
 *   for a group hall ferry that was never written: "Go to my hall" is ours in its place, with
 *   Teleport home's rules (free, no cooldown, held where going home is held: game.js homeTripBlock).
 * - The storage is Glitch's own: a cabinet (bag_furniture_cabinet.js, 4 x 8 slots) and Storage
 *   Display Boxes (bag_furniture_sdb.js sellItem 1139-1278 and collect_currants 804-853), the words
 *   theirs where the source has them (js/home-storage.js STORAGE_TEXT).
 *
 * Ours (inventions group-hall-social): the hall's room (HALLCLUB_<job>), behind the hall building's
 * door on the hall street (I415, Austin 2026-12-11; stage 1 had it behind the Community Machine Room's
 * arched door, which players found a trap: #1129, #1179), and since lane hallobby (Austin 2026-12-11)
 * the hall's lobby: the lot building's Enter leads into it by its left door, its right door goes out to
 * the hall street, and its middle door to the machine room (hallRoomDoors). It is decorated with the homes' own
 * furniture, swatches and rules by the members the founder and officers choose. What is placed in it
 * belongs to the hall (Austin 2026-12-07): placing a piece from your pack asks first ("This stays in
 * the hall"), and a piece put away goes into the hall's own store (the decor's storage, as a house
 * keeps its own), never back to a pack. The shared group cabinet in it; the members' shop, four
 * display boxes in front of the hall's lot that anyone can buy from, each box its stocker's (the
 * currants of a sale go to the member who stocked it, Austin 2026-12-07); Go to my hall (the Home
 * window's places and /hall); the open house (an hour, announced in Global at most every three hours).
 * The founder (the group's administrator) and the officers decide: who decorates, the hall's
 * upgrades, who stocks the shop (the decorators) and the open house.
 */

import { HALL_STREET_JOBS, hallStreetJob } from './group-hall-street.js?v=22ed396c';
import { HALL_ROOM_DOOR_ID, hallRoomJob as machineRoomJob } from './group-hall-room.js?v=bd836a40';
import { OPEN_HALL_STREETS } from './group-hall-lot.js?v=69600f67';
import { HALL_FURNITURE_KIT, LIBRARY_KIT } from './group-hall-furniture.js?v=c772d853';
import { hallSavedStorage, libraryRowClearX } from './group-hall-library.js?v=5331aee6';
import { HALL_END_DOOR_SPEC, hallEndDoorAt, hallEndWalls } from './group-hall-style.js?v=d0fdbcb9';
import { INTERIOR, PLAT_DEPTH, createHomeDecorState, furnitureDef, furnitureDrawsInFront, furnitureSize, interiorWidth, moveFurniture, placeFurniture, placedItem, placementSpan, renderOrder, restY, snapPlacement, pieceArt } from './home-decor.js?v=dde7b7b5';
import { applyUpgrade, cleanHistory, cleanUpgradeId } from './furniture-upgrades.js?v=870f4ca0';
import { HOUSE_RADIO_ART } from './house-radio.js?v=38b3635f';
import { footOf } from './sprite-feet.js?v=71ae6b18';
import { NO_VENDOR_ITEMS } from './store-catalog.js?v=45414817';
import { TOOL_CONDITION_CATALOG, keepsOnlyLook, plainCopies, toolCopies } from './tools.js?v=4c56dd02';
import { freeOf, freeVerb } from './hall-free-box.js?v=9a795c32';
import { isTrophyDecor } from './home-trophies.js?v=32b2753f';
import { tradeRefusal } from './tradeable.js?v=74913b08';

/** The hall's room: its realtime street id and its job. */
export const HALL_ROOM_PREFIX = 'HALLCLUB_';
export const hallRoomTsid = (job) => `${HALL_ROOM_PREFIX}${String(job || '')}`;
export function hallRoomJob(tsid) {
  const t = String(tsid || '');
  if (!t.startsWith(HALL_ROOM_PREFIX)) return '';
  const job = t.slice(HALL_ROOM_PREFIX.length);
  return HALL_STREET_JOBS[job] ? job : '';
}

/** A hall job with its own street now (group-hall-lot.js OPEN_HALL_STREETS; the site's HallSocial::STREETS). */
export const hallSocialJob = (job) => (OPEN_HALL_STREETS.includes(String(job || '')) && HALL_STREET_JOBS[String(job)] ? String(job) : '');

/** The hall job whose street or room this is ('' for anywhere else). */
export const hallHere = (tsid) => hallSocialJob(hallStreetJob(tsid) || hallRoomJob(tsid));

/** The hall job whose lot street this is ('' for any other street). */
export function lotStreetJob(tsid) {
  const t = String(tsid || '').slice(1);
  if (!t) return '';
  for (const [job, row] of Object.entries(HALL_STREET_JOBS)) if (row.lot.slice(1) === t && hallSocialJob(job)) return job;
  return '';
}

/**
 * The room's decor before anyone decorates it: a house room of ten wall segments in the hall's own
 * look (place 'hall': js/group-hall-style.js, the starting wall, floor and ceiling, which
 * home-decor.js normalizeHomeDecorState fills in), and one of each of the hall's own pieces of
 * furniture in its storage (js/group-hall-furniture.js HALL_FURNITURE_KIT; the site's
 * HallSocial::HALL_KIT seeds the same). A hall decorated before keeps what it had.
 */
export const HALL_ROOM_SEED = Object.freeze({ layout: 'house', wallSegments: 10, starterKit: true, place: 'hall', storage: HALL_FURNITURE_KIT });

/**
 * The hall's room as the site keeps it, or the seed. Its storage (and an upgraded piece's styles) is
 * the hall's own store: what was put away stays the hall's (stage 1).
 */
export function hallRoomDecor(raw) {
  const { fresh, ...d } = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const saved = Array.isArray(d.placed) && !fresh;
  const out = { ...HALL_ROOM_SEED, storage: { ...HALL_ROOM_SEED.storage }, ...d, layout: 'house', starterKit: true, place: 'hall' };
  // #1559: a saved room keeps its own storage (even empty); the seed's kit is a never-saved room's only.
  if (saved) out.storage = hallSavedStorage(d, HALL_FURNITURE_KIT);
  // hallux: a room nobody has decorated yet (no placed list, or the site's fresh: true, HallSocial.php
  // decorOf) stands its six pieces out, not in storage (the store keeps them all).
  // Lane hallobby: a piece placed before the room had its three doors stands beside them, for everyone
  // alike, in the room as it is drawn (normalized: a decor from before the 150 px wall segments is spread
  // onto today's floor first, home-decor.js fitPlacements, so the doors are measured where it will stand).
  const room = saved ? createHomeDecorState(out) : hallRoomStarter(out);
  hallClearOfDoors(room);
  // Lane hallfixtures: where the vault and the cabinet were moved to (hallFixtureSpots); the homes' state keeps no such key.
  const fixtures = cleanHallFixtures(d.fixtures);
  if (Object.keys(fixtures).length) room.fixtures = fixtures;
  // #1335 (I491): the Group Hall Cabinet's chosen style and owned history (preserved across decor edits).
  const cabinetStyle = cleanHallCabinetStyle(d.cabinetStyle);
  if (cabinetStyle) room.cabinetStyle = cabinetStyle;
  const vaultStyle = cleanHallVaultStyle(d.vaultStyle);
  if (vaultStyle) room.vaultStyle = vaultStyle;
  const cabinetHistory = cleanHistory(d.cabinetHistory);
  if (cabinetHistory.length) room.cabinetHistory = cabinetHistory;
  return room;
}

/**
 * hallux: the seed with every kit piece in storage placed along the floor, past the cabinet. Lane hallobby:
 * clear of the room's doors, the narrow pieces between the cabinet and the middle door while they fit, the
 * rest between the middle door and the right one, spread evenly (overlapping evenly when they can't fit).
 */
export function hallRoomStarter(seed) {
  const s = createHomeDecorState(seed);
  const kit = Object.keys(HALL_FURNITURE_KIT).filter((c) => (s.storage[c] || 0) > 0);
  const w = interiorWidth(s);
  const [, mid, right] = hallRoomDoors(w, s);
  const reach = (d) => d.w / 2 + DOOR_KEEP_CLEAR;
  const widthOf = (c) => furnitureSize(c).w || 0;
  const spans = [
    { l: hallFixtureSpots(s, w).cabinet + hallFixtureHalf('cabinet') + DOOR_KEEP_CLEAR, r: mid.x - reach(mid), items: [] },
    { l: mid.x + reach(mid), r: right.x - reach(right), items: [] },
  ];
  let free = spans[0].r - spans[0].l;
  for (const c of [...kit].sort((a, b) => widthOf(a) - widthOf(b) || a.localeCompare(b))) {
    if (widthOf(c) <= free) {
      spans[0].items.push(c);
      free -= widthOf(c);
    } else spans[1].items.push(c);
  }
  for (const span of spans) {
    const n = span.items.length;
    const total = span.items.reduce((sum, c) => sum + widthOf(c), 0);
    const room = span.r - span.l;
    const gap = total <= room ? (room - total) / (n + 1) : -(total - room) / Math.max(1, n - 1);
    let at = span.l + Math.max(0, gap);
    for (const c of span.items) {
      placeFurniture(s, {}, c, { x: Math.round(at + widthOf(c) / 2) });
      at += widthOf(c) + gap;
    }
  }
  return s;
}

/**
 * PURE (#1559): the side ('left' or 'right') the hall's Decorate window stands on. `pref` is the side away
 * from what is worked on (the piece last pressed, or the room's middle: #1564); `wins` the window's screen
 * rect on each side ({ left, right }, each { left, top, right, bottom }); `keep` the screen rects to keep in
 * sight: `piece` (the one last pressed), `pieces` (the room's others) and `avatar` (the player's), any null
 * or empty when unknown. The pressed piece first, then the room's pieces (#1564: a press must reach them),
 * then the player (the window had covered a player standing under it: decorWinFit shortens it instead
 * when the other side would cover pieces); with a tie, `pref`.
 */
export function decorWinSide(pref, wins, { piece = null, pieces = [], avatar = null } = {}) {
  const cost = (side) => (rectsMeet(wins?.[side], piece) ? 4 : 0) + ((pieces || []).some((r) => rectsMeet(wins?.[side], r)) ? 2 : 0) + (rectsMeet(wins?.[side], avatar) ? 1 : 0);
  const want = pref === 'right' ? 'right' : 'left';
  const other = want === 'right' ? 'left' : 'right';
  return cost(other) < cost(want) ? other : want;
}

/**
 * PURE (#1559): the most the Decorate window at `win` may be tall (px) to end above the player's head
 * (`avatar`, 8 px clear), or null when it does not cover them or would be under `min` px tall (then it stays).
 */
export function decorWinFit(win, avatar, min = 160) {
  if (!rectsMeet(win, avatar)) return null;
  const h = Math.floor(avatar.top - 8 - win.top);
  return h >= min ? h : null;
}

const rectsMeet = (a, b) => Boolean(a && b) && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** What the room's decor sends the site: the whole room, its store with it (the site checks nothing leaves the hall). */
export function decorForSite(state) {
  return JSON.parse(JSON.stringify(state || {}));
}

/** The hall's own pieces not standing in the room: [{ cls, n }], by class. */
export function hallStore(decor) {
  return Object.entries(decor?.storage || {})
    .map(([cls, n]) => ({ cls, n: Math.max(0, Math.floor(Number(n) || 0)) }))
    .filter((r) => r.n > 0)
    .sort((a, b) => a.cls.localeCompare(b.cls));
}

/**
 * I660 (ours): the hall's other room as its Decorate window keeps it, from the site's answer for the hall:
 * { room: 'hall' | 'library', rev, decor }, or null when the site does not move pieces between them (one from
 * before it did, or a member who may not decorate). `lib`: you are in the Library, so the other is the Hall Room.
 */
export function hallOtherRoom(answer, lib) {
  if (answer?.share !== true || !answer.library) return null;
  return lib
    ? { room: 'hall', rev: Number(answer.rev) || 0, decor: answer.decor || {} }
    : { room: 'library', rev: Number(answer.library.rev) || 0, decor: answer.library.decor || {} };
}

/** PURE: what is put away in the other room (hallStore). A room nobody has decorated yet has its kit standing out, not put away. */
export function hallOtherStore(other) {
  const kit = other?.decor?.fresh ? { ...HALL_FURNITURE_KIT, ...LIBRARY_KIT } : {};
  return hallStore(other?.decor)
    .map(({ cls, n }) => ({ cls, n: n - (kit[cls] || 0) }))
    .filter((r) => r.n > 0);
}

/**
 * PURE (I660): one `cls` out of the other room's store and placed in `state` at `at`, in one change (the site takes
 * it out of the other room as it saves this one: HallSocial::taken, which picks the same one: a plain piece
 * first, then the first styled one). Answers as placeFurniture.
 */
export function placeFromOther(state, other, cls, at) {
  const n = hallOtherStore(other).find((r) => r.cls === cls)?.n || 0;
  if (!n) return { ok: false, reason: 'none', msg: HALL_TEXT.otherGone };
  const styles = Array.isArray(other.decor.styles?.[cls]) ? other.decor.styles[cls] : [];
  const style = styles.length >= n ? styles[0] : null;
  state.storage[cls] = (state.storage[cls] || 0) + 1;
  if (!style) return placeFurniture(state, {}, cls, at);
  const mine = [...(state.styles?.[cls] || []), JSON.parse(JSON.stringify(style))];
  state.styles = { ...state.styles, [cls]: mine };
  return placeFurniture(state, {}, cls, at, { style: mine.length - 1 });
}

/** PURE: a room's layout with one `cls` taken out of its store, or null when none is put away (the site's HallSocial::taken; the solo demo's site uses it). */
export function hallRoomWithout(decor, cls) {
  const n = hallOtherStore({ decor }).find((r) => r.cls === cls)?.n || 0;
  if (!n) return null;
  const out = JSON.parse(JSON.stringify(decor));
  if ((out.styles?.[cls]?.length || 0) >= n) out.styles[cls].shift();
  out.storage[cls] -= 1;
  if (out.storage[cls] <= 0) delete out.storage[cls];
  return out;
}

/**
 * #1148 / #1134: placed furniture bounds and hit-test for dragging in the Hall Room (room x = world x).
 * Front pieces (ceiling and front plat, furnitureDrawsInFront) win over back ones, top z first, matching
 * houses (homes-feature.js furnitureAt / furnitureBounds).
 */
export function hallPieceBounds(item) {
  if (!item) return null;
  const { w, h } = furnitureSize(item.classTsid, item.upgradeId);
  if (!w || !h) return null;
  const top = item.slot === 'ceiling' ? item.y : item.y - h;
  return { x: item.x - w / 2, y: top, w, h };
}

/** Placed pieces under `point` ({ x, y }, room px), front-most first. */
export function hallPiecesAt(decor, point) {
  if (!decor || !point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return [];
  const top = renderOrder(decor).reverse();
  const order = [...top.filter(furnitureDrawsInFront), ...top.filter((item) => !furnitureDrawsInFront(item))];
  return order.filter((item) => {
    const b = hallPieceBounds(item);
    return b && point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h;
  });
}

/**
 * #1148 / #1134 / #1386: target point and snapped placement for dragging `item` in `decor` from
 * `grab` ({ dx, dy }) to pointer `point` ({ x, y }), matching houses (homes-feature.js updateGhost)
 * and Glitch (HandOfDecorator.as 1121, 1280-1286).
 * Door clearance is gated by room kind: the Group Library clears only its exit door at x=201
 * (libraryDoorClearX), never the Hall Room's phantom middle machine-room door at x=750.
 * #1559: the ghost's spot is the drop's own (`at.x` is where it stands once off a door), inside the room
 * (hallRowClearX), so the drop and the next load put it where the ghost showed.
 */
export function hallDragSnap(decor, item, point, grab = null, { library = false } = {}) {
  if (!decor || !item || !point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const at = { x: point.x + (grab?.dx || 0), y: point.y + (grab?.dy || 0) };
  const snap = snapPlacement(decor, item.classTsid, at, item.id, item.upgradeId || '');
  if (!snap) return null;
  // Lane hallobby / #1386: the ghost shows where the piece will stand, clear of the room's real doors.
  const x = hallRowClearX(decor, { ...item, slot: snap.slot, on: snap.on, plat: snap.plat }, snap.x, 'near', { library });
  if (x !== snap.x) return { at: { ...at, x }, snap: { ...snap, x } };
  return { at, snap };
}

/** Normalize a placement spot ({ x, y?, plat? }) for placing furniture in the hall room. */
export function hallPlaceAt(fallbackX, at = null) {
  const x = Number.isFinite(Number(at?.x)) ? Number(at.x) : Number(fallbackX) || HALL_ROOM.arriveX;
  const out = { x };
  if (Number.isFinite(Number(at?.y))) out.y = Number(at.y);
  if (typeof at?.plat === 'string' && at.plat) out.plat = at.plat;
  return out;
}

/**
 * The room: where a piece goes when no one stands there (arriveX), and how far in front of a door you come
 * in. The cabinet's and the vault's spots: hallFixtureSpots (lane hallfixtures; the cabinet stood at a fixed
 * x 360 before).
 */
export const HALL_ROOM = Object.freeze({ arriveX: 210, inFront: 80 });

/**
 * Lane hallseats (Austin 2026-12-11: "Move cabinet back to the wall."): the group cabinet stands against
 * the back wall as a house's Cabinet does: on the bookshelf plat (its placement_set, bag_furniture_cabinet.js),
 * its art's foot where home-decor.js restY puts it (the plat line, 65 px behind the walk line, less the art's
 * foot), drawn at the back wall's depth with the room's doors (zIndex 8): behind the furniture holders (12,
 * 90) and the avatars (50). Its x is hallCabinetX (lane hallfixtures); you use it from the walk line in front.
 */
export const HALL_CABINET = Object.freeze({ cls: 'bag_furniture_cabinet', set: 'bookshelf', z: 8 });

/** PURE: the cabinet's foot (its art's bottom) in a Hall Room whose walk line is `groundY`: a house Cabinet's. */
export const hallCabinetY = (groundY, upgradeId = '') => Math.round(Number(groundY) - INTERIOR.floorY + restY(HALL_CABINET.cls, HALL_CABINET.set, upgradeId));

/** #1335 (I491): a Group Hall Cabinet's saved upgrade id ('' for plain, else one of bag_furniture_cabinet's styles). */
export function cleanHallCabinetStyle(raw) {
  return cleanUpgradeId(HALL_CABINET.cls, raw);
}

/** PURE: the Group Hall Cabinet's current upgrade id from `decor` ('' for plain). */
export function hallCabinetStyle(decor = null) {
  return cleanHallCabinetStyle(decor?.cabinetStyle);
}

/** PURE: a furniture-upgrades piece view of the Group Hall Cabinet for listUpgrades / openUpgradePicker / upgradeVerb. */
export function hallCabinetPiece(decor = null) {
  const upgradeId = hallCabinetStyle(decor);
  const upgradeHistory = cleanHistory(decor?.cabinetHistory);
  return { id: 'hall_cabinet', classTsid: HALL_CABINET.cls, ...(upgradeId ? { upgradeId } : {}), ...(upgradeHistory.length ? { upgradeHistory } : {}) };
}

/**
 * PURE (#1335 / I491): apply a bag_furniture_cabinet style to a Group Hall's `decor`, recording ownership on
 * `decor.cabinetHistory` so any paid style bought once stays free for the hall's decorators thereafter.
 */
export function setHallCabinetStyle(decor, upgradeId, { now = Date.now(), currants = 0, includeHidden = false, labTier = 0 } = {}) {
  if (!decor || typeof decor !== 'object') return { ok: false, reason: 'invalid' };
  const piece = hallCabinetPiece(decor);
  const baseLabel = furnitureDef(HALL_CABINET.cls)?.label || HALL_TEXT.cabinet;
  const res = applyUpgrade(piece, upgradeId, { now, baseLabel, currants, includeHidden, labTier });
  if (!res.ok) return res;
  if (piece.upgradeId) decor.cabinetStyle = piece.upgradeId;
  else delete decor.cabinetStyle;
  if (piece.upgradeHistory?.length) decor.cabinetHistory = piece.upgradeHistory;
  else delete decor.cabinetHistory;
  return { ...res, upgradeId: piece.upgradeId || '' };
}

/**
 * #1134 / #1168 (lane auditfix): the group's vault (features/hall-extras-feature.js) stands against the back
 * wall as the cabinet does, drawn at the back wall's depth with the cabinet and the doors (zIndex 8), behind
 * the furniture and the avatars, opened from the walk line in front of it. w and h are its art's size as
 * drawn; `art` and `open` its two states, shut and open (one canvas; features/hall-extras-feature.js VAULT_ART).
 */
export const HALL_VAULT = Object.freeze({
  cls: 'group_hall_vault',
  set: 'bookshelf',
  z: 8,
  w: 140,
  h: 150,
  art: 'assets/sprites/made/group-hall/hall_vault_closed@3x.webp',
  open: 'assets/sprites/made/group-hall/hall_vault_open@3x.webp',
});

/**
 * #1333 / #1335 (I491, Grok Bot Job 33): selectable Group Hall Vault styles (default riveted iron + 5 bespoke looks).
 * Each entry provides closed/open @3x art and 1x game size sharing a bottom-left aligned canvas.
 */
export const HALL_VAULT_STYLES = Object.freeze([
  Object.freeze({
    id: '',
    label: 'Riveted Iron Vault',
    art: HALL_VAULT.art,
    open: HALL_VAULT.open,
    w: HALL_VAULT.w,
    h: HALL_VAULT.h,
  }),
  Object.freeze({
    id: 'guild',
    label: 'Guild Iron-Bound Vault',
    art: 'assets/sprites/made/group-hall/hall_vault_guild_closed@3x.webp',
    open: 'assets/sprites/made/group-hall/hall_vault_guild_open@3x.webp',
    w: 126,
    h: 150,
  }),
  Object.freeze({
    id: 'timber',
    label: 'Cozy Timber & Brass Vault',
    art: 'assets/sprites/made/group-hall/hall_vault_timber_closed@3x.webp',
    open: 'assets/sprites/made/group-hall/hall_vault_timber_open@3x.webp',
    w: 130,
    h: 150,
  }),
  Object.freeze({
    id: 'copper',
    label: 'Steampunk Copper Vault',
    art: 'assets/sprites/made/group-hall/hall_vault_copper_closed@3x.webp',
    open: 'assets/sprites/made/group-hall/hall_vault_copper_open@3x.webp',
    w: 145,
    h: 150,
  }),
  Object.freeze({
    id: 'stone',
    label: 'Mossy Ancient Stone Vault',
    art: 'assets/sprites/made/group-hall/hall_vault_stone_closed@3x.webp',
    open: 'assets/sprites/made/group-hall/hall_vault_stone_open@3x.webp',
    w: 140,
    h: 150,
  }),
  Object.freeze({
    id: 'gilded',
    label: 'Ornate Gilded Treasury Vault',
    art: 'assets/sprites/made/group-hall/hall_vault_gilded_closed@3x.webp',
    open: 'assets/sprites/made/group-hall/hall_vault_gilded_open@3x.webp',
    w: 138,
    h: 150,
  }),
]);

const HALL_VAULT_STYLE_MAP = Object.freeze(Object.fromEntries(HALL_VAULT_STYLES.map((s) => [s.id, s])));

/** PURE: normalize a saved Group Hall Vault style id ('' for default Riveted Iron). */
export function cleanHallVaultStyle(raw) {
  const s = typeof raw === 'string' ? raw.trim() : '';
  return s && Object.hasOwn(HALL_VAULT_STYLE_MAP, s) ? s : '';
}

/** PURE: read the Group Hall Vault's style id from `decor` ('' for default). */
export function hallVaultStyle(decor = null) {
  return cleanHallVaultStyle(decor?.vaultStyle);
}

/** PURE: look up the closed/open art and size for a Group Hall Vault style id. */
export function hallVaultArt(styleId = '') {
  return HALL_VAULT_STYLE_MAP[cleanHallVaultStyle(styleId)] || HALL_VAULT_STYLES[0];
}

/** PURE: apply a Group Hall Vault style id onto a Group Hall's `decor` object. */
export function setHallVaultStyle(decor, styleId) {
  if (!decor || typeof decor !== 'object') return { ok: false, reason: 'invalid' };
  const id = cleanHallVaultStyle(styleId);
  const info = hallVaultArt(id);
  if (id) decor.vaultStyle = id;
  else delete decor.vaultStyle;
  return { ok: true, styleId: id, name: info.label };
}

/** PURE: how many px of an art's drawn box lie under its feet: blank rows, measured from its alpha (js/sprite-feet-data.js). */
const blankUnderFeet = (url, w, h) => Math.round(h - footOf(url, { width: w, height: h }).y * h);

/**
 * PURE: where the cabinet's feet meet the floor in a Hall Room whose walk line is `groundY`: its art's foot
 * (hallCabinetY) less the blank rows under the feet (the 1x art is 187 px tall, its feet on row 183:
 * tools/sprite-feet/measure.py, alpha >= 50%).
 */
export function hallCabinetFeetY(groundY) {
  const art = pieceArt(HALL_CABINET.cls);
  const { w, h } = furnitureSize(HALL_CABINET.cls);
  return hallCabinetY(groundY) - (art?.path ? blankUnderFeet(art.path, w, h) : 0);
}

/**
 * PURE: the vault's foot (its art's bottom, as drawn bottom-centre) in a Hall Room whose walk line is
 * `groundY`. Lane hallfixtures (Austin 2026-12-11 on live v0.104.0: "The bank vault looks like it's
 * floating."): it stood its art's bottom on the bookshelf plat itself (restY of a class with no measured
 * art, so no foot: the plat line, where the back wall meets the floor), 21 px over where the cabinet's feet
 * stand: a house piece's foot (the cabinet's art.foot, -25) puts its art 25 px under the plat, on the floor
 * in front of the wall, and the vault's art has no blank rows under its feet (measured: its front feet are
 * its bottom row). Now its feet stand on the cabinet's floor line (hallCabinetFeetY), less any blank rows
 * under its own feet, so the two stand on one line. Neither has a shadow drawn under it.
 */
export function hallVaultY(groundY) {
  return Math.round(hallCabinetFeetY(groundY) + blankUnderFeet(HALL_VAULT.art, HALL_VAULT.w, HALL_VAULT.h));
}

/**
 * Lane hallfixtures (Austin 2026-12-11 on live v0.104.0, the Hall Room: "How's decorate mode work? Can we do
 * drag and drop to move these around? Some of these are too close to the wall."): the room's two fixtures,
 * the vault and the group cabinet, stand on the back wall's line. Their x is the hall's: the decor's
 * `fixtures` ({ vault, cabinet }, room px, kept with the placed pieces by the site, src/HallSocial.php
 * cleanDecor), set by dragging them in Decorate (x only). A hall with none stored has the defaults
 * (hallFixtureDefaults). Ours: Glitch's halls had no vault or shared cabinet.
 * - HALL_BACK_WALL: where the back wall starts, px in from each end: on the hall look's walls behind its
 *   corner post (105, js/group-hall-style.js HALL_SIDE_WALL), on a house wallpaper's end piece where its
 *   side wall meets the back wall (133 of its 150 px).
 * - HALL_FIXTURE_GAP: the defaults' gaps, `wall` from the left end's back wall corner (past its door) and
 *   `apart` between the vault and the cabinet; `keep`, the least a drag leaves between the two.
 */
/** The book on its stand (tools/hall-art2/guestbook.py: the Hall Lectern without its gavel, under the Library sign's open book), px as drawn. */
export const GUEST_STAND = Object.freeze({ art: 'assets/sprites/made/group-hall/hall_guestbook@3x.webp', w: 80, h: 100, z: 8, front: 45 });

/** What Decorate moves of the room's own; #1989: the guestbook (I414) too; I948: and the Hall Radio. */
export const HALL_FIXTURE_IDS = Object.freeze(['vault', 'cabinet', 'guestbook', 'radio']);
/** I948: the Hall Radio (js/hall-radio.js): the House Radio's art and size (js/house-radio.js HOUSE_RADIO_ART), its depths by the wall as the guestbook's. */
export const HALL_RADIO = Object.freeze({ w: HOUSE_RADIO_ART.w, h: HOUSE_RADIO_ART.h, z: 8, front: 45 });
export const HALL_BACK_WALL = Object.freeze({ hall: 105, house: 133 });
export const HALL_FIXTURE_GAP = Object.freeze({ wall: 36, apart: 20, keep: 12 });
/** The most a stored x may be: a room of twenty segments (home-decor.js MAX_WALL_SEGMENTS x SEGMENT_W). */
export const HALL_FIXTURE_X_MAX = 3000;

/**
 * #1595 (The Catface: "be able to put them in different places in the room when decorating"; #1168, Faereluth,
 * before; Austin's call 14 A): the vault and the cabinet also stand at a floor piece's three depths, back to front
 * (home-decor.js PLAT_DEPTH): on the back wall's line (bookshelf, where they stood alone before), the middle
 * (chair) or the front (front). A depth is kept beside its x in the decor's `fixtures` as `vaultPlat` /
 * `cabinetPlat` (none: the back wall); the site checks the same (src/HallSocial.php cleanDecor). Their x stays
 * the back wall's span at every depth (off the doors, clear of each other), so they stay in the room. Ours.
 */
export const HALL_FIXTURE_PLATS = Object.freeze(['bookshelf', 'chair', 'front']);
/**
 * Their drawing order by depth: at the back as before (HALL_CABINET.z, HALL_VAULT.z, behind every piece); in the
 * middle over the back furniture holder (12) and under the avatars (50); at the front over the avatars and under
 * the front holder (90), as a front-plat piece draws.
 */
export const HALL_FIXTURE_Z = Object.freeze({ chair: 13, front: 89 });
const fixturePlatKey = (id) => `${id}Plat`;
/** #1989: the fixtures that turn the other way, kept as `guestbookFlip: true` (the other two's art faces the room). */
export const HALL_FIXTURE_FLIPS = Object.freeze(['guestbook']);
const fixtureFlipKey = (id) => `${id}Flip`;

/** PURE: is fixture `id` turned the other way in hall `decor`? */
export const hallFixtureFlip = (decor, id) => HALL_FIXTURE_FLIPS.includes(id) && decor?.fixtures?.[fixtureFlipKey(id)] === true;

/** PURE: the depth fixture `id` stands at in hall `decor` (HALL_FIXTURE_PLATS; the back wall when none is kept). */
export function hallFixturePlat(decor, id) {
  const plat = decor?.fixtures?.[fixturePlatKey(id)];
  return HALL_FIXTURE_PLATS.includes(plat) ? plat : 'bookshelf';
}

/** PURE: how far forward of the back wall's line depth `plat` stands a fixture's feet (px, 0 at the back). */
export const hallFixtureDy = (plat) => (PLAT_DEPTH[HALL_FIXTURE_PLATS.includes(plat) ? plat : 'bookshelf'] - PLAT_DEPTH.bookshelf);

/** PURE: fixture `id`'s zIndex at depth `plat` (HALL_FIXTURE_Z). */
export const hallFixtureZ = (id, plat) => (id === 'radio'
  ? (HALL_FIXTURE_Z[plat] ? HALL_FIXTURE_Z[plat] + 0.25 : HALL_RADIO.z)
  : id === 'guestbook'
  // Half a step over the other two, which it may stand before.
  ? (HALL_FIXTURE_Z[plat] ? HALL_FIXTURE_Z[plat] + 0.5 : GUEST_STAND.z)
  : HALL_FIXTURE_Z[plat] ?? (id === 'vault' ? HALL_VAULT.z : HALL_CABINET.z));

/** PURE: the depth nearest feet `dy` px forward of the back wall's line (a drag's drop; the back one on a tie). */
export function hallFixturePlatNear(dy) {
  const d = Number(dy) || 0;
  return HALL_FIXTURE_PLATS.reduce((best, p) => (Math.abs(hallFixtureDy(p) - d) < Math.abs(hallFixtureDy(best) - d) ? p : best));
}

/** PURE: the depth fixture `id` would step to, `step` -1 toward the wall or 1 toward the viewer; null at the last. */
export function hallFixtureDepthTarget(decor, id, step) {
  if (!HALL_FIXTURE_IDS.includes(id)) return null;
  const i = HALL_FIXTURE_PLATS.indexOf(hallFixturePlat(decor, id));
  return HALL_FIXTURE_PLATS[i + Math.sign(Number(step) || 0)] || null;
}

/** PURE: half a fixture's drawn width (whole px). */
export function hallFixtureHalf(id, decor = null) {
  if (id === 'guestbook') return GUEST_STAND.w / 2;
  if (id === 'radio') return HALL_RADIO.w / 2;
  return Math.ceil((id === 'vault' ? HALL_VAULT.w : furnitureSize(HALL_CABINET.cls, hallCabinetStyle(decor)).w || 0) / 2);
}

/** PURE: the back wall's span in a Hall Room `width` px wide ({ l, r }, room px), by its end walls' look (`decor`). */
export function hallBackWall(width, decor = null) {
  const w = Number(width) || 1500;
  const ends = hallEndWalls(decor);
  const from = (side) => (hallEndDoorAt(side, w, ends[side]).hall ? HALL_BACK_WALL.hall : HALL_BACK_WALL.house);
  return { l: from('left'), r: w - from('right') };
}

/**
 * PURE: a decor's stored fixture spots, cleaned: { vault?, cabinet?, guestbook? } whole px, 0 to HALL_FIXTURE_X_MAX,
 * #1595's { vaultPlat?, ... } ('chair' or 'front'; the back wall is kept as none), #1989's { guestbookFlip?: true } and
 * I948's { radioOff?: true } (the Hall Radio put away).
 */
export function cleanHallFixtures(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const id of HALL_FIXTURE_IDS) {
    const x = raw[id];
    if (Number.isInteger(x) && x >= 0 && x <= HALL_FIXTURE_X_MAX) out[id] = x;
    // #1595: its depth, when not the back wall's.
    const plat = raw[fixturePlatKey(id)];
    if (plat !== 'bookshelf' && HALL_FIXTURE_PLATS.includes(plat)) out[fixturePlatKey(id)] = plat;
    if (HALL_FIXTURE_FLIPS.includes(id) && raw[fixtureFlipKey(id)] === true) out[fixtureFlipKey(id)] = true;
  }
  if (raw.radioOff === true) out.radioOff = true;
  return out;
}

/**
 * PURE: the fixtures' spots before anyone moves them, in a Hall Room `width` px wide (`decor`: its end walls):
 * from the left, the vault HALL_FIXTURE_GAP.wall in from the back wall's corner, then the cabinet
 * HALL_FIXTURE_GAP.apart past it; the starter kit's pieces stand right of the cabinet (hallRoomStarter).
 */
export function hallFixtureDefaults(width, decor = null) {
  const w = Number(width) || 1500;
  const { l } = hallBackWall(w, decor);
  const v = hallFixtureHalf('vault', decor);
  const c = hallFixtureHalf('cabinet', decor);
  // Kept legal (off the doors, clear of each other) in a room too short for the gaps.
  const vault = hallFixtureClampX('vault', l + HALL_FIXTURE_GAP.wall + v, { width: w, decor, want: false });
  const cabinet = hallFixtureClampX('cabinet', vault + v + HALL_FIXTURE_GAP.apart + c, { width: w, decor, other: { id: 'vault', x: vault }, want: false });
  return { vault, cabinet };
}

/**
 * PURE: the legal spot for fixture `id` nearest `x` in a Hall Room `width` px wide: its box on the back wall
 * (hallBackWall), each door's frame and DOOR_KEEP_CLEAR clear of it (hallRoomDoors), and `other` ({ id, x },
 * another fixture, or a list of them) HALL_FIXTURE_GAP.keep clear of it. A drag drops there; a stored spot that no longer
 * fits (a wallpaper changed the end walls) is read there.
 */
export function hallFixtureClampX(id, x, { width, decor = null, other = null, want: fallback = true, plat = null } = {}) {
  const w = Number(width) || 1500;
  const half = hallFixtureHalf(id, decor);
  const wall = hallBackWall(w, decor);
  const want = Number.isFinite(Number(x)) ? Number(x) : fallback ? hallFixtureDefaults(w, decor)[id] : wall.l + half;
  // #2162: a Hall Radio stood forward of the back wall ('chair' or 'front') is clear of the back-wall door.
  const doors = hallRoomDoors(w, decor).filter((d) => !(id === 'radio' && plat && plat !== 'bookshelf' && d.id === 'machine'));
  const blocks = doors.map((d) => [d.x - d.w / 2 - DOOR_KEEP_CLEAR - half, d.x + d.w / 2 + DOOR_KEEP_CLEAR + half]);
  for (const o of [other].flat()) {
    if (!o || !Number.isFinite(Number(o.x))) continue;
    const reach = hallFixtureHalf(o.id, decor) + HALL_FIXTURE_GAP.keep + half;
    blocks.push([Number(o.x) - reach, Number(o.x) + reach]);
  }
  // The free stretches: the wall less each block (a block's own edge is free), in whole px.
  let free = [[Math.ceil(wall.l + half), Math.floor(wall.r - half)]];
  for (const [bl, br] of blocks) {
    free = free.flatMap(([l, r]) => {
      if (br <= l || bl >= r) return [[l, r]];
      const out = [];
      if (Math.floor(bl) >= l) out.push([l, Math.floor(bl)]);
      if (Math.ceil(br) <= r) out.push([Math.ceil(br), r]);
      return out;
    });
  }
  free = free.filter(([l, r]) => r >= l);
  if (!free.length) return Math.round(want);
  let best = null;
  for (const [l, r] of free) {
    const at = Math.max(l, Math.min(r, Math.round(want)));
    if (best == null || Math.abs(at - want) < Math.abs(best - want)) best = at;
  }
  return best;
}

/**
 * PURE: which fixtures `id` keeps clear of at depth `plat`, as hallFixtureClampX's `other`. The vault and the cabinet keep
 * clear of each other at every depth and never of the book or the radio; the book (#1989) of those at its own depth
 * only, and the radio (I948) of all three at its own.
 */
function fixturesInTheWay(decor, id, spots, plat) {
  const small = id === 'guestbook' || id === 'radio';
  return ['vault', 'cabinet', ...(id === 'radio' ? ['guestbook'] : [])].filter((o) => o !== id && (!small || hallFixturePlat(decor, o) === plat)).map((o) => ({ id: o, x: spots[o] }));
}

/**
 * PURE: where the vault, the cabinet, the guestbook and the radio stand in hall `decor` (a Hall Room `width` px wide, else the
 * decor's own): each its stored spot (`decor.fixtures`) or its default, kept legal (hallFixtureClampX): the cabinet
 * first, then the vault clear of it, then the book (its default is bookOwnSpot's), then the radio (radioOwnSpot's). Every member and visitor reads the same decor, so sees the same spots.
 */
export function hallFixtureSpots(decor = null, width = null) {
  const w = Number(width) || (decor ? interiorWidth(decor) : 1500);
  const want = hallFixtureDefaults(w, decor);
  const stored = cleanHallFixtures(decor?.fixtures);
  const cabinet = hallFixtureClampX('cabinet', stored.cabinet ?? want.cabinet, { width: w, decor });
  const vault = hallFixtureClampX('vault', stored.vault ?? want.vault, { width: w, decor, other: { id: 'cabinet', x: cabinet } });
  const guestbook = stored.guestbook == null
    ? bookOwnSpot(decor, w, { vault, cabinet }).x
    : hallFixtureClampX('guestbook', stored.guestbook, { width: w, decor, other: fixturesInTheWay(decor, 'guestbook', { vault, cabinet }, hallFixturePlat(decor, 'guestbook')) });
  const radioPlat = hallFixturePlat(decor, 'radio');
  const radio = stored.radio == null
    ? radioOwnSpot(decor, w, { vault, cabinet, guestbook }).x
    : hallFixtureClampX('radio', stored.radio, { width: w, decor, other: fixturesInTheWay(decor, 'radio', { vault, cabinet, guestbook }, radioPlat), plat: radioPlat });
  return { vault, cabinet, guestbook, radio };
}

/** What stands on the floor: not a rug, nothing hung on a wall or the ceiling, nothing riding on another piece. */
const onFloor = (p) => p && p.on == null && !['rug', 'ceiling', 'wall'].includes(p.slot);

/**
 * PURE: the stand's place in a room whose floor is free from `l` to `r`: { x, clear }, or null when `keep` ([x, half
 * width] of the doors and fixtures nothing may stand before) leaves none. It takes the first clear stretch of floor
 * from the left, or `fromRight`; `placed` are the room's pieces, `also` more things standing there ([x, half width]),
 * `half` half its own width.
 */
export function standSpot({ l, r, keep = [], placed = [], also = [], fromRight = false, half = GUEST_STAND.w / 2 }) {
  const pieces = [...(placed || []).filter(onFloor).map((p) => [Number(p.x), (furnitureSize(p.classTsid, p.upgradeId).w || 0) / 2]), ...also];
  const from = Math.ceil(l + half);
  const to = Math.floor(r - half);
  let best = null;
  for (let i = 0; i <= to - from; i += 1) {
    const x = fromRight ? to - i : from + i;
    if (keep.some(([at, reach]) => Math.abs(x - at) < reach + DOOR_KEEP_CLEAR + half)) continue;
    const over = pieces.reduce((sum, [at, reach]) => sum + Math.max(0, reach + half - Math.abs(x - at)), 0);
    if (!best || over < best.over) best = { x, over };
    if (!over) break;
  }
  return best && { x: best.x, clear: best.over === 0 };
}

/** PURE: where the book finds its own place, until someone moves something: the clear floor nearest the way in. */
function bookOwnSpot(decor, w, spots) {
  const wall = hallBackWall(w, decor);
  const keep = [
    ...hallRoomDoors(w, decor).map((d) => [d.x, d.w / 2]),
    ...['vault', 'cabinet'].map((id) => [spots[id], hallFixtureHalf(id, decor)]),
  ];
  return standSpot({ l: wall.l, r: wall.r, keep, placed: decor?.placed }) || { x: Math.round(w / 2), clear: false };
}

/** PURE (I948): where the radio finds its own place, until someone moves something: the clear floor nearest the far end. */
function radioOwnSpot(decor, w, spots) {
  const wall = hallBackWall(w, decor);
  const keep = [
    ...hallRoomDoors(w, decor).map((d) => [d.x, d.w / 2]),
    ...['vault', 'cabinet'].map((id) => [spots[id], hallFixtureHalf(id, decor)]),
  ];
  return standSpot({ l: wall.l, r: wall.r, keep, placed: decor?.placed, also: [[spots.guestbook, GUEST_STAND.w / 2]], fromRight: true, half: HALL_RADIO.w / 2 }) || { x: Math.round(w / 2), clear: false };
}

/** PURE (I948): has a decorator put the Hall Radio away in hall `decor`? */
export const hallRadioAway = (decor) => decor?.fixtures?.radioOff === true;

/**
 * PURE (I948): put the Hall Radio away (its spot kept), or out again at `x`. Only it: the vault, the cabinet and the
 * guestbook always stand in the room. It goes nowhere, so there is only ever the one.
 */
export function setHallRadioAway(decor, away, x = null) {
  if (!decor || hallRadioAway(decor) === Boolean(away)) return { ok: false };
  const w = interiorWidth(decor);
  const spots = hallFixtureSpots(decor, w);
  const fixtures = fixturesKept(decor, spots);
  if (away) fixtures.radioOff = true;
  else {
    delete fixtures.radioOff;
    if (x != null) {
      const radioPlat = hallFixturePlat(decor, 'radio');
      fixtures.radio = hallFixtureClampX('radio', x, { width: w, decor, other: fixturesInTheWay(decor, 'radio', spots, radioPlat), plat: radioPlat });
    }
  }
  decor.fixtures = fixtures;
  return { ok: true };
}

/** PURE (I948): where the Hall Radio stands in a Hall Room `width` px wide furnished as `decor`: { x, dy, z }, as hallBookSpot. */
export function hallRadioSpot(decor, width) {
  const w = Number(width) || 1500;
  const spots = hallFixtureSpots(decor, w);
  const { clear } = standSpot({ l: spots.radio - HALL_RADIO.w / 2, r: spots.radio + HALL_RADIO.w / 2, placed: decor?.placed, half: HALL_RADIO.w / 2 }) || { clear: false };
  const plat = hallFixturePlat(decor, 'radio');
  return { x: spots.radio, dy: hallFixtureDy(plat), z: plat === 'bookshelf' && !clear ? HALL_RADIO.front : hallFixtureZ('radio', plat) };
}

/**
 * PURE: where the guestbook stands in a Hall Room `width` px wide furnished as `decor`: { x, clear, dy, z, flip }. Until
 * a fixture is moved it finds its own spot: off the three doors, the vault and the cabinet, past whatever stands there, the
 * clear floor nearest the door visitors come in by (a room too full gets the spot that covers least). #1989: once
 * one is moved it has a place of its own (moveHallFixture), at
 * any of the three depths and turned either way. On the back wall's line it is drawn in front of what it overlaps
 * (`clear` false), as a Tower's is.
 */
export function hallBookSpot(decor, width) {
  const w = Number(width) || 1500;
  const x = hallFixtureSpots(decor, w).guestbook;
  const { clear } = standSpot({ l: x - GUEST_STAND.w / 2, r: x + GUEST_STAND.w / 2, placed: decor?.placed }) || { clear: false };
  const plat = hallFixturePlat(decor, 'guestbook');
  const z = plat === 'bookshelf' ? (clear ? GUEST_STAND.z : GUEST_STAND.front) : hallFixtureZ('guestbook', plat);
  return { x, clear, dy: hallFixtureDy(plat), z, flip: hallFixtureFlip(decor, 'guestbook') };
}

/** PURE: the vault's x in a Hall Room `width` px wide (`decor`: its end walls and stored spots): hallFixtureSpots. */
export const hallVaultX = (width, decor = null) => hallFixtureSpots(decor, width).vault;
/** PURE: the cabinet's x in a Hall Room `width` px wide (`decor`: its end walls and stored spots): hallFixtureSpots. */
export const hallCabinetX = (width, decor = null) => hallFixtureSpots(decor, width).cabinet;

/**
 * PURE: fixture `id`'s box in a Hall Room whose walk line is `groundY` ({ x, y, w, h }, room px, its art as
 * drawn), standing at `x`: what a Decorate drag picks it up by.
 */
export function hallFixtureBounds(id, x, groundY, decor = null) {
  // #1595: at its depth (hallFixturePlat), that much forward of the back wall's line.
  const dy = hallFixtureDy(hallFixturePlat(decor, id));
  if (id === 'guestbook') return { x: x - GUEST_STAND.w / 2, y: Math.round(hallCabinetFeetY(groundY)) + dy - GUEST_STAND.h, w: GUEST_STAND.w, h: GUEST_STAND.h };
  if (id === 'radio') return { x: x - HALL_RADIO.w / 2, y: Math.round(hallCabinetFeetY(groundY)) + dy - HALL_RADIO.h, w: HALL_RADIO.w, h: HALL_RADIO.h };
  if (id === 'vault') return { x: x - HALL_VAULT.w / 2, y: hallVaultY(groundY) + dy - HALL_VAULT.h, w: HALL_VAULT.w, h: HALL_VAULT.h };
  const style = hallCabinetStyle(decor);
  const { w, h } = furnitureSize(HALL_CABINET.cls, style);
  return { x: x - w / 2, y: hallCabinetY(groundY, style) + dy - h, w, h };
}

/**
 * PURE: what is stored once anything of `decor`'s fixtures changes: all of them where they stand (`spots`), so the
 * others stay put, even one that stood aside for this one before; each keeps its depth and the way it faces. A book
 * already stored keeps its own x, so it goes back there when what it stepped aside for is moved on.
 */
function fixturesKept(decor, spots) {
  return { ...spots, ...cleanHallFixtures(decor.fixtures), vault: spots.vault, cabinet: spots.cabinet };
}

/**
 * PURE, the Decorate drag's rule (homes' moveFurniture's shape: changes `decor`, answers { ok, msg }): fixture
 * `id` dropped at `x` stands at the legal spot nearest it (hallFixtureClampX, clear of the others where they
 * stand, fixturesInTheWay), stored in `decor.fixtures`; #1595: at depth `plat` (HALL_FIXTURE_PLATS; left out, where it stands
 * now). Not ok when nothing moves.
 */
export function moveHallFixture(decor, id, x, plat = null) {
  if (!decor || !HALL_FIXTURE_IDS.includes(id) || !Number.isFinite(Number(x))) return { ok: false };
  const was = hallFixturePlat(decor, id);
  const to = plat == null ? was : HALL_FIXTURE_PLATS.includes(plat) ? plat : null;
  if (!to) return { ok: false };
  const w = interiorWidth(decor);
  const spots = hallFixtureSpots(decor, w);
  const at = hallFixtureClampX(id, x, { width: w, decor, other: fixturesInTheWay(decor, id, spots, to), plat: to });
  if (at === spots[id] && to === was) return { ok: false };
  const fixtures = { ...fixturesKept(decor, spots), [id]: at };
  if (to === 'bookshelf') delete fixtures[fixturePlatKey(id)];
  else fixtures[fixturePlatKey(id)] = to;
  decor.fixtures = fixtures;
  return { ok: true, x: at, plat: to };
}

/** PURE (#1989): turn the guestbook the other way where it stands. Not ok for the vault and the cabinet. */
export function flipHallFixture(decor, id) {
  if (!decor || !HALL_FIXTURE_FLIPS.includes(id)) return { ok: false };
  const flip = !hallFixtureFlip(decor, id);
  const fixtures = fixturesKept(decor, hallFixtureSpots(decor));
  if (flip) fixtures[fixtureFlipKey(id)] = true;
  else delete fixtures[fixtureFlipKey(id)];
  decor.fixtures = fixtures;
  return { ok: true, flip };
}

/**
 * PURE (#1595): step fixture `id` one depth toward the wall (`step` -1) or toward the viewer (1), where it stands
 * along the room (moveHallFixture). Refused with { ok: false, reason: 'edge' } at the last depth that way.
 */
export function stepHallFixture(decor, id, step) {
  const plat = hallFixtureDepthTarget(decor, id, step);
  if (!plat) return { ok: false, reason: 'edge' };
  return moveHallFixture(decor, id, hallFixtureSpots(decor)[id], plat);
}

/**
 * The lobby (lane hallobby, Austin 2026-12-11: "you're entering a group hall so you should immediately go
 * into the hall building. Maybe we enter them from the left side of that building. Then they walk through
 * to exit the building which dumps them into their group street outside their hall building. ... The
 * machine room could be a separate exit from the middle of the hall."). The Hall Room has three doors:
 * - 'lot', on the left end wall: the way in from the lot building on the public street, and back out
 *   to it. Its art is the house door on the right end wall, mirrored (homes-feature hallRoomScene).
 * - 'machine', on the back wall in the middle of the room: the Community Machine Room (HALL_MACHINE_DOOR).
 * - 'street', on the right end wall: a house's own door (door_pos, inc_homes.js: 84 px in from the end,
 *   75 x 236), out to the hall street in front of the hall building, and the way in from that building.
 * Lane hallenddoors (Austin 2026-12-11: "The door exiting the hall needs set back on the wall."): the end
 * doors stand in their end walls' side walls. The hall look's side walls are narrower and steeper than a
 * house's (js/group-hall-style.js HALL_SIDE_WALL), so there each is the house's door narrowed to that wall,
 * 54 px in, 57 x 236, its foot on the side wall's floor line (HALL_END_DOOR_SPEC); an end papered with a
 * house wallpaper keeps the house's spot (hallEndDoorAt).
 * HALL_END_DOOR is the end-wall door on the hall's own walls; DOOR_KEEP_CLEAR is how far furniture stays
 * off a door's frame.
 */
export const HALL_END_DOOR = Object.freeze({ fromEnd: HALL_END_DOOR_SPEC.fromEnd, w: HALL_END_DOOR_SPEC.w, h: HALL_END_DOOR_SPEC.h });
export const DOOR_KEEP_CLEAR = 12;

/**
 * The Hall Room's door to the Community Machine Room, on the back wall in the middle of the room
 * (hallMachineDoorX; I415 had it at the left end, x 200). Its art is the machine room hut's own door
 * (door_asset_community_machine_room_ext, as group-hall-room.js HUT_DOOR draws it on the hall street),
 * with the room's sign over it, so the way reads at a glance. Lane halldoorsign (Austin 2026-12-11: "The
 * machine door should be up on the wall. Right now it's down in the walk path."): it is set into the back
 * wall, its foot on the wall's base (hallMachineDoorY, where a house's own Doors stand), drawn at the back
 * wall's depth: behind the room's furniture (homes-feature's furniture holders, zIndex 12 and up) and the
 * avatars (50), as a house's own Door is (zIndex 11). Furniture is kept off it (hallClearOfDoors).
 */
export const HALL_MACHINE_DOOR = Object.freeze({
  // The hut door's art at 1.2 times the hall street's (118 x 151 there): a room door an avatar fits.
  w: 142,
  h: 181,
  // Austin 2026-12-11: the door's art stops a few px above the floor's edge and the wall post showed under it;
  // it is drawn this far down, over the floor's edge, like a threshold (its sign stays where it was).
  sink: 8,
  z: 8,
  art: 'assets/decos/groddle/door_asset_community_machine_room_ext.webp',
  sign: Object.freeze({ art: 'assets/decos/groddle/sign_community_machine_room.webp', w: 160, h: 45, gap: 10 }),
});

/** PURE: the machine room door's x in a Hall Room `width` px wide: the middle. */
export const hallMachineDoorX = (width) => Math.round((Number(width) || 1500) / 2);

/**
 * PURE: the machine room door's foot in a Hall Room whose walk line is `groundY`: the back wall's base,
 * where the wall meets the floor (the floor band runs 65 px behind the walk line, inc_homes.js
 * homes_rebuild_floor). It is the bookshelf plat (home-decor.js PLAT_DEPTH), where a house's own Doors
 * stand (inc_homes.js 749-750) and the room's back-wall pieces rest. The door's art ends at its foot.
 */
export const hallMachineDoorY = (groundY) => Math.round(Number(groundY) + PLAT_DEPTH.bookshelf);

/**
 * PURE: the Hall Room's three doors in a room `width` px wide, left to right: [{ id, x, w }] (room x).
 * `decor` (the room's decor, optional): its end walls' paper, which sets where each end door stands
 * (hallEndDoorAt); without it, the hall's own walls.
 */
export function hallRoomDoors(width, decor = null) {
  const w = Number(width) || 1500;
  const ends = hallEndWalls(decor);
  const end = (side) => {
    const d = hallEndDoorAt(side, w, ends[side]);
    return { x: d.x, w: d.w };
  };
  return [
    { id: 'lot', ...end('left') },
    { id: 'machine', x: hallMachineDoorX(w), w: HALL_MACHINE_DOOR.w },
    { id: 'street', ...end('right') },
  ];
}

/**
 * PURE: where a piece `half` px wide either side, wanted at `x`, stands clear of the Hall Room's doors
 * (each door's frame and DOOR_KEEP_CLEAR beside it): moved off a door to its nearer side (`prefer`
 * 'right' or 'left': that side first, an arrow nudge's way), or to the room's side of an end-wall door,
 * so nothing covers or blocks a way in or out. #1559: a side counts only when the piece fits there inside
 * `span` ({ left, right }, the room px its plat reaches: home-decor.js placementSpan); with no side free it
 * stays where it is.
 */
export function hallDoorClearX(x, half, width, prefer = 'near', decor = null, span = null) {
  const doors = hallRoomDoors(width, decor);
  let at = Number(x);
  if (!Number.isFinite(at)) return at;
  const h = Math.max(0, Number(half) || 0);
  const lo = Number.isFinite(Number(span?.left)) ? Number(span.left) : -Infinity;
  const hi = Number.isFinite(Number(span?.right)) ? Number(span.right) : Infinity;
  const fits = (v) => v - h >= lo && v + h <= hi;
  for (let pass = 0; pass < doors.length; pass += 1) {
    const door = doors.find((d) => Math.abs(at - d.x) < d.w / 2 + DOOR_KEEP_CLEAR + h);
    if (!door) break;
    const reach = door.w / 2 + DOOR_KEEP_CLEAR + h;
    // Whole px, rounded away from the door.
    const left = Math.floor(door.x - reach);
    const right = Math.ceil(door.x + reach);
    const rightFirst = prefer === 'right' || (prefer !== 'left' && at >= door.x);
    const sides = door.id === 'lot' ? [right] : door.id === 'street' ? [left] : rightFirst ? [right, left] : [left, right];
    const side = sides.find(fits);
    if (side == null) break;
    at = side;
  }
  return Math.round(at);
}

/** Furniture that could cover a door: what stands on the floor or hangs on the wall, not a rug or a ceiling piece, nor what rides on another piece. */
const coversDoors = (item) => item && item.slot !== 'rug' && item.slot !== 'ceiling' && (item.on == null);

/**
 * PURE (#1559): the one door rule for a placed piece in a hall's rooms, the ghost, the drop, the arrows and
 * the load alike: where `row` (its class, style, slot, plat and host) wanted at `x` stands clear of the room's
 * doors (the Library's one: libraryRowClearX; the Hall Room's three: hallDoorClearX), inside its plat's span.
 */
export function hallRowClearX(decor, row, x = row?.x, prefer = 'near', { library = false } = {}) {
  if (!decor || !coversDoors(row)) return x;
  if (library || decor.place === 'library') return libraryRowClearX(decor, row, x, prefer);
  const half = Math.ceil((furnitureSize(row.classTsid, row.upgradeId).w || 0) / 2);
  return hallDoorClearX(x, half, interiorWidth(decor), prefer, decor, placementSpan(decor, row.classTsid, row.plat || null));
}

/** Move `row` and what rides on it (and on that) `dx` px along. */
function shiftWithRiders(decor, row, dx) {
  row.x += dx;
  const ride = (id) => {
    for (const r of decor.placed) {
      if (r.on !== id || r === row) continue;
      r.x += dx;
      ride(r.id);
    }
  };
  ride(row.id);
}

/**
 * PURE (#1559): placed piece `id` in a hall's room (decor.place 'hall' or 'library') stood clear of the doors
 * (hallRowClearX, `prefer` as there), what rides on it with it. Answers the px it moved.
 */
export function hallClearPiece(decor, id, prefer = 'near') {
  const row = placedItem(decor, id);
  if (!row) return 0;
  const x = hallRowClearX(decor, row, row.x, prefer);
  if (!Number.isFinite(x) || x === row.x) return 0;
  const dx = x - row.x;
  shiftWithRiders(decor, row, dx);
  return dx;
}

/** PURE (#1559): a hall room's move (a drop, Move here, a depth step): moveFurniture, then clear of the doors. */
export function hallMoveFurniture(decor, id, at = {}, prefer = 'near') {
  const res = moveFurniture(decor, id, at);
  if (res?.ok) hallClearPiece(decor, id, prefer);
  return res;
}

/**
 * PURE: the Hall Room's furniture kept off its doors (hallDoorClearX): each piece that stands on one is
 * moved beside it, what rides on it with it. Changes `decor.placed` in place (rows copied, not the
 * caller's own objects) and answers how many pieces moved.
 */
export function hallClearOfDoors(decor) {
  if (!decor || !Array.isArray(decor.placed)) return 0;
  let moved = 0;
  decor.placed = decor.placed.map((row) => ({ ...row }));
  for (const row of decor.placed) {
    const x = hallRowClearX(decor, row, row.x, 'near', { library: false });
    if (!Number.isFinite(x) || x === row.x) continue;
    shiftWithRiders(decor, row, x - row.x);
    moved += 1;
  }
  return moved;
}

/**
 * The machine room's arched door (js/group-hall-room.js HALL_ROOM_EXIT_ID, the Meadow room's one door).
 * Since I415 its Exit goes back into the Hall Room, the way you came; its street data still leads out to
 * the hall's street, the way taken when the Hall Room cannot be had. ARCH_RETURN: where you stand
 * coming into the machine room from the Hall Room (in front of it, the machine room's screen px).
 */
export const ARCH_DOOR_ID = 'door_group_hall_room_exit';
export const ARCH_RETURN = Object.freeze({ x: 1262, y: 560 });

/**
 * PURE (I415): the door `doorId` on street `tsid` leads into hall `job`'s Hall Room: the hall
 * building's door on the hall street (from 'street') or the machine room's arched door (from
 * 'machine'). Null for any other door, or a hall with no Hall Room (its door keeps its street route).
 */
export function hallRoomDoor(tsid, doorId) {
  const id = String(doorId || '');
  if (id === HALL_ROOM_DOOR_ID) {
    const job = hallSocialJob(hallStreetJob(tsid));
    return job ? { job, from: 'street' } : null;
  }
  if (id === ARCH_DOOR_ID) {
    const job = hallSocialJob(machineRoomJob(tsid));
    return job ? { job, from: 'machine' } : null;
  }
  return null;
}

/**
 * PURE: where you stand coming into the Hall Room, in front of the door you came through (`from`):
 * 'lot' by the left end wall's door (`leftDoorX`), 'machine' beside the middle door, 'street' by the
 * right end wall's door (`doorX`; both the room's own door specs, homes-feature hallRoomScene), on the
 * walk line just inside it.
 */
export function hallRoomSpawnX(from, { doorX, leftDoorX, width } = {}) {
  const w = Number(width) || 0;
  const right = Number.isFinite(Number(doorX)) ? Number(doorX) : (w || 1500) - HALL_END_DOOR.fromEnd;
  const left = Number.isFinite(Number(leftDoorX)) ? Number(leftDoorX) : (w || 1500) - right;
  const x = from === 'machine' ? hallMachineDoorX(w) + HALL_ROOM.inFront
    : from === 'lot' ? left + HALL_ROOM.inFront
      : right - HALL_ROOM.inFront;
  return w > 120 ? Math.max(60, Math.min(w - 60, x)) : x;
}

/**
 * PURE (I415): the spot in front of the hall building on its street, from hall `job`'s machine room
 * street (its arched door's way out, which tools/build-rebuilt-rooms.mjs stands on the floor beside the
 * hut's door): { tsid, x, y } in the hall street's screen px, or null.
 */
export function hallFrontSpot(machineRoom) {
  const door = (machineRoom?.doors || []).find((d) => d?.id === ARCH_DOOR_ID);
  const to = door?.connect;
  const x = Number(to?.arrive?.x);
  const y = Number(to?.arrive?.y);
  if (!to?.street || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { tsid: String(to.street), x, y };
}

/* ------------------------------------------------------------------ */
/* Roles                                                               */
/* ------------------------------------------------------------------ */

/** group.js:46-50 (Administrator, Member); Officer is ours. */
export const ROLE_TEXT = Object.freeze({ admin: 'Administrator', officer: 'Officer', member: 'Member' });
export const roleOf = (r) => (r === 'admin' || r === 'officer' ? r : 'member');

/** Who may decorate: administrators and officers always, a member when they let them. */
export const mayDecorate = (role, flag = false) => roleOf(role) !== 'member' || flag === true;
/** Who opens the hall to everyone, and chooses who decorates. */
export const mayLead = (role) => roleOf(role) !== 'member';
/** Who names officers: the administrators. */
export const mayNameOfficers = (role) => roleOf(role) === 'admin';

/**
 * The controls one member's chip offers `me` ({ role }) for `them` ({ id, role, decorate }): an
 * administrator makes a member an officer or an officer a member; administrators and officers let a
 * member decorate or stop them. Nothing for yourself or for an administrator.
 */
export function roleControls(me, them, myId) {
  const out = [];
  if (!me || !them || Number(them.id) === Number(myId)) return out;
  const theirs = roleOf(them.role);
  if (theirs === 'admin') return out;
  if (mayNameOfficers(me.role)) {
    out.push(theirs === 'officer' ? { id: 'demote', label: HALL_TEXT.makeMember, body: { role: 'member' } } : { id: 'promote', label: HALL_TEXT.makeOfficer, body: { role: 'officer' } });
  }
  if (mayLead(me.role) && theirs === 'member') {
    out.push(them.decorate ? { id: 'undecorate', label: HALL_TEXT.stopDecorate, body: { decorate: false } } : { id: 'decorate', label: HALL_TEXT.letDecorate, body: { decorate: true } });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* The open house                                                      */
/* ------------------------------------------------------------------ */

export const OPEN_HOUSE_MS = 60 * 60 * 1000;
export const ANNOUNCE_EVERY_MS = 3 * 60 * 60 * 1000;

/** Minutes left of an open house (0 when it is shut), from its end in ms. */
export const openMinutesLeft = (until, now = Date.now()) => (Number(until) > now ? Math.max(1, Math.ceil((Number(until) - now) / 60000)) : 0);

/** May `me` (role, member) go into a hall now: a member, or anyone while it is open. */
export const mayEnterHall = ({ member = false, openUntil = 0, now = Date.now() } = {}) => member === true || Number(openUntil) > now;

/* ------------------------------------------------------------------ */
/* Go to my hall                                                       */
/* ------------------------------------------------------------------ */

/**
 * The halls you can go to: your groups' (from the site's groups list: { id, name, hall: { job } })
 * with a street, then the halls open to everyone now ({ job, group, name, until }) that are not yours.
 * Each: { job, group, name, mine, open }.
 */
export function hallChoices(groups = [], open = [], now = Date.now()) {
  const out = [];
  const seen = new Set();
  for (const g of Array.isArray(groups) ? groups : []) {
    const job = hallSocialJob(g?.hall?.job);
    if (!job || seen.has(job)) continue;
    seen.add(job);
    out.push({ job, group: Number(g.id) || 0, name: String(g.name || ''), mine: true, open: false });
  }
  for (const o of Array.isArray(open) ? open : []) {
    const job = hallSocialJob(o?.job);
    if (!job || seen.has(job) || !(Number(o.until) > now)) continue;
    seen.add(job);
    out.push({ job, group: Number(o.group) || 0, name: String(o.name || ''), mine: false, open: true });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* The members' shop                                                   */
/* ------------------------------------------------------------------ */

/** Four Storage Display Boxes in front of the hall's lot (uids 1 to 4, as the site keeps them). */
export const SHOP_BOXES = 4;
export const SHOP_BOX_CLASS = 'bag_furniture_sdb';

/**
 * Where the shop's boxes stand: along the lot's rope from its sign (the lot spot is in front of the
 * sign, `side` the way the rope runs), 80 px apart, the first 130 px into the plot.
 */
export function shopBoxXs(spot, side = 1) {
  const s = side < 0 ? -1 : 1;
  const signX = Number(spot?.x) + s * 60;
  return Array.from({ length: SHOP_BOXES }, (_, i) => Math.round(signX + s * (130 + i * 80)));
}

/** A box as the site sends it, checked: `stocker` the member who stocked it ({ id, name } or null), `mine` theirs is you. */
export function normalizeBox(b) {
  const uid = Math.floor(Number(b?.uid) || 0);
  // The site's row says `class`; a box normalized here already says `cls` (normalizing it again keeps it).
  const raw = String(b?.class ?? b?.cls ?? '');
  const cls = /^[a-z0-9_]{1,64}$/.test(raw) ? raw : '';
  const stock = cls ? Math.max(0, Math.floor(Number(b?.stock) || 0)) : 0;
  const price = Math.max(0, Math.floor(Number(b?.price) || 0));
  const id = Math.floor(Number(b?.stocker?.id) || 0);
  const stocker = id > 0 ? { id, name: String(b?.stocker?.name || '').slice(0, 40) } : null;
  // Stage 3 (js/hall-extras.js): where the box's takings go, its stocker's choice.
  // #1957: giant-tagged potions (potion_favor) carry per-copy tags FIFO alongside stock.
  const tags = cls && stock > 0 && Array.isArray(b?.tags)
    ? b.tags.slice(0, stock).map((t) => (typeof t === 'string' && t ? t : null))
    : null;
  return { uid, cls, stock, price, selling: Boolean(cls && stock > 0 && price > 0), income: Math.max(0, Math.floor(Number(b?.income) || 0)), stocker, mine: b?.mine === true, pays: b?.pays === 'bank' ? 'bank' : 'stocker', ...(tags && tags.some(Boolean) ? { tags } : {}), ...(stock > 0 && price > 0 && typeof b?.slip === 'string' && b.slip ? { slip: b.slip.slice(0, 200) } : {}), ...freeOf({ cls, stock, price, free: b?.free, today: b?.today }) };
}

/**
 * The verbs a shop box offers: Buy to anyone while it sells (Take while it gives, I447). A member who may stock (the decorators
 * the founder and officers choose) stocks an empty box, and to any other member its Stock is locked
 * with who can (#1223); a box once stocked is its stocker's, who adds
 * more, prices, takes back and collects the currants of its sales (stage 1, Austin 2026-12-07).
 */
/** A box stocker's name for the hall's words, or "its stocker". */
const whoName = (name) => String(name || '').trim() || 'its stocker';

export function shopBoxVerbs(box, { decorate = false, member = false, online = true, lead = false } = {}) {
  const b = normalizeBox(box);
  const verbs = [];
  const off = (v) => ({ ...v, enabled: online, reason: online ? '' : HALL_TEXT.offline });
  const asNew = isShopBoxTool(b.cls) ? HALL_TEXT.shopNewTool : '';
  if (b.selling) verbs.push({ ...off({ id: 'hall_buy', label: HALL_TEXT.buy }), tooltip: asNew ? `${HALL_TEXT.buyTip(b.price)}. ${asNew}` : HALL_TEXT.buyTip(b.price) });
  // I447: a box that gives its things away (js/hall-free-box.js).
  const take = freeVerb(b, { online, offline: HALL_TEXT.offline });
  if (take) verbs.push(asNew && take.enabled ? { ...take, tooltip: `${take.tooltip} ${asNew}` } : take);
  const free = !b.stocker && !b.cls;
  if (decorate && (free || b.mine)) verbs.push({ ...off({ id: 'hall_stock', label: HALL_TEXT.stock }), tooltip: b.cls ? HALL_TEXT.stockMoreTip : HALL_TEXT.stockTip });
  // #1223: a member who may not decorate sees Stock locked on an empty box, and who can stock it.
  else if (member && free) verbs.push({ id: 'hall_stock', label: HALL_TEXT.stock, enabled: false, reason: HALL_TEXT.shopStockNot, tooltip: HALL_TEXT.shopStockNot, showReason: true });
  // #1256: emptied but its takings not collected, the box is still its stocker's (site HallSocial::boxOwner):
  // to any other member its Stock is locked with whose it is, not offered as a free box.
  else if ((decorate || member) && b.stocker && !b.mine && !b.cls) {
    const why = HALL_TEXT.shopTakingsLocked(b.stocker.name);
    verbs.push({ id: 'hall_stock', label: HALL_TEXT.stock, enabled: false, reason: why, tooltip: why, showReason: true });
  }
  if (b.mine) {
    if (b.cls) verbs.push({ ...off({ id: 'hall_price', label: b.price ? HALL_TEXT.repriceVerb : HALL_TEXT.priceVerb }), tooltip: '' });
    if (b.cls && b.stock) verbs.push({ ...off({ id: 'hall_take', label: HALL_TEXT.takeOut }), tooltip: '' });
    if (b.income) verbs.push({ ...off({ id: 'hall_collect', label: HALL_TEXT.collect }), tooltip: HALL_TEXT.collectTip(b.income) });
  }
  // #1256 (Austin 2026-12-13): the group's administrator and officers may release another member's box
  // (site HallSocial::boxRelease): its things and takings go back to them by mail. Asked first.
  if (lead && b.stocker && !b.mine) verbs.push({ ...off({ id: 'hall_release', label: HALL_TEXT.releaseVerb }), tooltip: HALL_TEXT.releaseTip(b.stocker.name) });
  return verbs;
}

/**
 * hallux: what a hall's shop box will not sell, by GSJS's rules: a trophy (bag_furniture_sdb.js:631
 * canContain refuses is_trophy) and a no_vendor class, the Giants' emblems and icons among them
 * (inc_stores.js:497 "You can't sell that kind of thing."). '' when it may go in, else the words why.
 */
export function shopRefuses(cls) {
  const c = String(cls || '');
  if (!c) return '';
  if (isTrophyDecor(c) || /^trophy_(?!.*_piece\d+$)/.test(c) || /_trophy$/.test(c)) return HALL_TEXT.shopNoTrophy;
  if (NO_VENDOR_ITEMS.has(c)) return HALL_TEXT.shopNoSale;
  // #1920: what may never go to another player (js/tradeable.js) is not offered, as the site refuses it (HallSocial.php stock).
  if (tradeRefusal(c)) return HALL_TEXT.shopNoSale;
  // Door Drink tracks charges in door-drink.bottleUses rather than economy.json points; keep out of shop boxes.
  if (c === 'potion_chris') return HALL_TEXT.shopNoSale;
  return '';
}

/**
 * #1864 / #1957 (Austin 2026-12-26, 2026-12-28): multi-use potions (Amorous Philtre, Rook Balm,
 * Garden potions, Draught of Giant Amicability / potion_favor, etc.) may be stocked in Group Hall
 * Shop Boxes when full-charge; `potion_favor` preserves its Giant tag per bottle FIFO. Powders and
 * regular tools stay out.
 */
export function isShopBoxPotion(cls) {
  const c = String(cls || '');
  if (!c.startsWith('potion_')) return false;
  const def = TOOL_CONDITION_CATALOG[c];
  return Boolean(def && def.charges && (!def.tags || def.tag === 'giant'));
}

/**
 * #2078: unused multi-use powders (Fertilidust, Fertilidust Lite, Shrine Powders, Sneezing Powder,
 * Sparkle Powder, Fecundity Powders, Bog Sac Powder) may be stocked in Group Hall Shop Boxes when
 * full-charge; partially used powders stay out.
 */
export function isShopBoxPowder(cls) {
  const c = String(cls || '');
  if (c.startsWith('potion_') || c === 'random_kindness') return false;
  const def = TOOL_CONDITION_CATALOG[c];
  return Boolean(def && def.charges && !def.tags);
}

/**
 * #2015 (Austin 2026-12-28 Option A): brand-new, full-condition wear tools (Class Axe, Hatchet,
 * Pick, Hoe, Tinkertool, etc.) may be stocked in Group Hall Shop Boxes; worn tools,
 * jars/contents items and tagged items stay out.
 */
export function isShopBoxTool(cls) {
  const c = String(cls || '');
  const def = TOOL_CONDITION_CATALOG[c];
  return Boolean(def && !def.charges && !def.contents && !def.tags);
}

/**
 * #1864 / #2015 / #2078: how many copies of `cls` may be stocked in a Group Hall Shop Box.
 * Normal stackable items (and 1-use potions/powders): full pack count.
 * Untagged or giant-tagged multi-use potions and multi-use powders: only untouched (full-charge) copies.
 * Wear tools (#2015): only brand-new, full-condition copies.
 * A Note Pole: only plain ones, the box keeps a count alone and a look would be lost (#1861, ours).
 * Jars/contents tools and other tagged items (Cubimals, Notes): 0.
 */
export function shopStockMax(cls, inv, toolState = null) {
  const n = Math.max(0, Math.floor(Number(inv?.[cls]) || 0));
  if (n <= 0 || cls === 'potion_chris') return 0;
  if (!TOOL_CONDITION_CATALOG[cls]) return n;
  if (keepsOnlyLook(cls)) return toolState ? Math.min(n, plainCopies(toolState, cls)) : n;
  if (!isShopBoxPotion(cls) && !isShopBoxPowder(cls) && !isShopBoxTool(cls)) return 0;
  if (!toolState) return n;
  return Math.min(n, toolCopies(toolState, cls).filter((c) => c.remaining >= c.capacity).length);
}

/**
 * I915: which copies of an unused tool may go in a box (their places in pack order): as good as new, and not
 * in a bag you are keeping. `keptWhy(cls, { copy })`: js/kept-items.js, '' when that copy may leave the pack.
 */
export function shopToolCopies(cls, toolState, why = () => '') {
  if (!toolState || !isShopBoxTool(cls)) return [];
  return toolCopies(toolState, cls).flatMap((c, i) => (c.remaining >= c.capacity && !why(cls, { copy: i }) ? [i] : []));
}

/**
 * The box's line under its name: what it sells and whose it is. #1256: a box emptied with its takings
 * not collected is still its stocker's: to them it says the currants waiting, to others whose box it
 * is; a stocked box with no price says it isn't priced yet.
 */
export function shopBoxLine(box) {
  const b = normalizeBox(box);
  if (!b.cls) {
    if (!b.stocker) return HALL_TEXT.shopEmpty;
    return b.mine ? HALL_TEXT.shopTakingsMine(b.income) : HALL_TEXT.shopTakingsWait(b.stocker.name);
  }
  if (!b.stocker) return '';
  const by = HALL_TEXT.stockedBy(b.mine ? HALL_TEXT.you : b.stocker.name);
  return b.stock > 0 && !b.price && !b.free ? `${by}, ${HALL_TEXT.shopNotPriced}` : by;
}

/** #1256: why a box offers nothing to do (the reason on its disabled "Nothing for sale yet"). */
export function shopBoxIdle(box) {
  const b = normalizeBox(box);
  if (b.cls && b.stocker && b.stock > 0 && !b.price && !b.free) return HALL_TEXT.shopNotPricedBy(b.mine ? '' : b.stocker.name);
  return b.stocker && !b.cls ? shopBoxLine(b) : HALL_TEXT.shopEmpty;
}

/** A price typed in the pricer: 0 to 9999999 whole currants (bag_furniture_sdb.js input_max_chars 7), else null. */
export function parseHallPrice(text) {
  const s = String(text ?? '').trim();
  if (!/^\d{1,7}$/.test(s)) return null;
  return Number(s);
}

/* ------------------------------------------------------------------ */
/* Words                                                               */
/* ------------------------------------------------------------------ */

export const HALL_TEXT = Object.freeze({
  // The room (ours).
  roomName: (group) => `${String(group || '').trim() || 'A Group'}'s Hall Room`,
  roomDoor: 'Hall Room',
  roomDoorTip: 'Into the Hall Room',
  // I415: the hall building's door on the hall street, and the machine room's way back.
  roomVerb: 'Enter the Hall',
  archTip: 'Back to the Hall Room',
  enter: 'enter',
  // Lane hallobby: the Hall Room's left door, back out to the lot on the public street (`lot` its name).
  leave: 'Leave',
  leaveTip: (lot) => `Back out to ${String(lot || '').trim() || 'the lot'}`,
  // Lane hallobby: its right door, out to the group's street in front of the hall building.
  streetDoor: 'The hall street',
  streetDoorSub: 'Out to the group\'s street',
  streetVerb: 'Out to the hall street',
  streetTip: 'Out to the group\'s street, in front of the hall building',
  // I415: the Hall Room's door to the machine room (lane hallobby: in the middle of the room).
  machineDoor: 'Community Machine Room',
  machineDoorSub: 'The group\'s machines',
  machineVerb: 'To the Machine Room',
  machineTip: 'Through to the Community Machine Room',
  mascot: 'The hall keeper',
  mascotSub: 'Minds the hall. Naps at night.',
  mascotWave: 'Wave',
  cabinet: 'Group Cabinet',
  cabinetSub: (group) => `${String(group || '').trim() || 'The group'}'s, for every member`,
  // hallux: how things go in (storage-windows.js drops a pack stack on a slot; a click takes one out).
  cabinetHow: 'Drag a stack from your pack onto a slot to put it in. Click a slot to take things out.',
  openCabinet: 'open',
  cabinetVisitor: 'The group cabinet is for the group\'s members.',
  cabinetStyleVerb: 'Change cabinet style',
  cabinetStyled: (name) => `The group cabinet is now a ${name}.`,
  cabinetStyledPaid: (cost, name) => `You paid ${cost} for the ${name}.`,
  vaultStyleVerb: 'Change vault style',
  vaultStyled: (name) => `The group vault is now a ${name}.`,
  // Decorating (ours).
  decorate: 'Decorate',
  // Nudgery III, Steward (ours, js/nudgery.js): a member who may not decorate arranges what is here.
  arrange: 'Arrange',
  arrangeTip: 'Nudgery III: move and flip what is in the hall (placing, picking up and the walls are for its decorators)',
  arrangeTitle: 'Arrange the hall',
  arrangeOnlyHint: 'As a Steward you may move and flip what is here. Placing, picking up and the walls are for the members the group lets decorate.',
  arrangeUnset: 'Nobody has set this room out yet. Its decorators place the first pieces.',
  arrangeOnly: 'Arranging only moves what is already in the hall. Placing, picking up and the walls are for the members the group lets decorate.',
  decorateTitle: 'Decorate the hall',
  decorateDragHint: 'Drag furniture in the room to move it, to the back, middle or front.',
  // Lane hallfixtures (Austin 2026-12-11: "How's decorate mode work? Can we do drag and drop to move these around?").
  // #1595: and to the back, middle or front, as the furniture (their rows below).
  decorateFixturesHint: (vault, book = false, radio = false) => {
    const names = [vault && 'the vault', 'the cabinet', book && 'the guestbook', radio && 'the radio'].filter(Boolean);
    const said = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)} move too: drag them` : `${names[0]} moves too: drag it`;
    return `${said[0].toUpperCase()}${said.slice(1)} along the room, to the back, middle or front.`;
  },
  fixtureVault: 'Group Vault',
  fixtureGuestbook: 'Guestbook',
  fixtureRadio: 'Hall Radio',
  radioAway: 'It plays nothing until it is out again.',
  decorateNot: 'The group\'s administrator and officers choose who decorates the hall.',
  decoratePlace: 'Place here',
  decoratePack: 'Furniture in your pack',
  // hallux: a player with no house has no Furniture tab, so the words name a way that works for everyone.
  decorateNone: "No furniture in your pack. Furniture comes from vendors and crafting, or out of your house's Furniture tab if you have a house. The pieces stored in this room are below.",
  decorateStore: 'Stored in this room',
  decorateStoreNone: 'Nothing is put away.',
  // I660: the other room's store, listed only when something is put away there.
  decorateStoreOther: (room) => (room === 'library' ? 'Stored in the Library' : 'Stored in the Hall Room'),
  otherGone: 'That is not put away in the other room any more. Have another look.',
  // I703: beside the Ceiling Lamp put away in the Hall Room.
  lampComes: 'One comes with every hall.',
  staysTitle: 'This stays in the hall',
  staysBody: (label) => `The ${label} will belong to the hall, not to you: anyone who decorates can move it or put it away, and it stays here if you leave the group.`,
  staysOk: 'Place it',
  staysNo: 'Keep it',
  decorateRoom: 'In the room',
  decorateEmpty: 'Nothing is placed yet.',
  decorateWalls: 'Walls, floor and ceiling',
  moveHere: 'Move here',
  flip: 'Flip',
  // #1564: these change only which piece is drawn over which; players read Forward / Back as moving on the floor.
  bringForward: 'In front',
  bringForwardTip: 'Draw it in front of the pieces it overlaps',
  sendBack: 'Behind',
  sendBackTip: 'Draw it behind the pieces it overlaps',
  // #1564: a step through the depths the piece may stand at (home-arrange.js furnitureDepthStep), as a drag does.
  towardWall: 'Toward the wall',
  towardWallTip: 'Stand it a step further back, toward the wall',
  towardYou: 'Toward you',
  towardYouTip: 'Stand it a step further forward, toward you',
  pickUp: 'Put away',
  apply: 'Use',
  placed: (label) => `You placed the ${label} in the hall.`,
  pickedUp: (label) => `The ${label} is in the hall's store.`,
  busy: 'Hold on, the last change is still going through.',
  stale: 'Someone else changed the hall. Have another look.',
  // Roles (group.js:46-50; Officer ours).
  makeOfficer: 'Make officer',
  makeMember: 'Make member',
  letDecorate: 'Let decorate',
  stopDecorate: 'Stop decorating',
  decorates: 'Decorates',
  // The open house (ours).
  openHouse: 'Open house',
  openHouseTip: 'Open the hall to everyone for an hour',
  // hallux: the open house asks first (it tells Global chat).
  openConfirm: 'Open the hall to everyone for an hour? Global chat will be told, and every player online gets a card to come visit.',
  openYes: 'Open it',
  openNo: 'Never mind',
  // hallux: a member who may not decorate is told why, in the bar, instead of finding no button.
  decorateNotShort: "Decorating: ask the group's administrator or an officer",
  // hallux: the machine room's sign, in words, once a visit.
  machineBonus: 'Machines in this room sometimes make a little extra: a Fuel Cell or an Urth Block made here can come with a bonus.',
  machineBonusShrine: 'Machines in this room sometimes make a little extra: your group shrine adds a second bonus roll on every finished job (2x bonus chance).',
  machineSignShrine: 'SHRINE 5K BONUS: +10% (2x ROLLS)',
  closeHouse: 'Close the hall',
  openNow: (min) => `Open house: ${min} ${min === 1 ? 'minute' : 'minutes'} left`,
  announce: (group) => `The ${String(group || '').trim() || 'group'} hall is open: come visit!`,
  opened: 'The hall is open to everyone for an hour. Global chat has been told.',
  openedQuiet: 'The hall is open to everyone for an hour. Global chat was told less than three hours ago, so not this time.',
  closed: 'The hall is for members again.',
  over: 'The open house is over.',
  goThere: 'Go there',
  notNow: 'Not now',
  // hallux #7: the card a group's members get when their hall is finished (ours).
  builtKicker: 'Your hall is built!',
  builtLine: (group, street) => `${String(group || '').trim() || 'Your group'}'s Group Hall${street ? ` on ${street}` : ''} is finished. Every member can go in from its lot.`,
  goIn: 'Go in now',
  later: 'Later',
  whatNext: 'What next:',
  next: Object.freeze([
    "Decorate the Hall Room: press Decorate in the hall's bar.",
    'Open house: let everyone in for an hour.',
    "Plant a Community Garden: start it from the hall street's project board.",
    "Build a Library: start it from the Hall project button in the hall's bar, or the project board by the Bookcase.",
  ]),
  // Lane libfind: the bar's button for the hall's project (features/street-jobs-feature.js hallNextProject).
  project: (title) => `Hall project: ${String(title || '').trim() || 'next'}`,
  projectTip: 'Start it, or see how it stands and what it needs.',
  // Go to my hall (ours; inc_transit.js:561's ferry was never written).
  goHall: 'Go to my hall',
  goHallTip: (name) => `Teleport to ${String(name || '').trim() || 'your group'}'s hall`,
  hallPlace: (name) => `${String(name || '').trim() || 'Your group'}'s Group Hall`,
  hallPlaceSub: 'Your group hall',
  pickHall: 'Which hall?',
  openSuffix: ' (open house)',
  noHall: 'None of your groups has a hall yet. Groups build one at a Group Location Marker.',
  solo: 'Group Halls are in the online game.',
  offline: 'The hall can\'t be reached right now. Try again in a moment.',
  // The shop (StoreBuyUI.as and bag_furniture_sdb.js words where they exist).
  shopEmpty: 'Nothing for sale here yet.',
  // hallux: an empty box offers no Buy, only this (disabled) line.
  shopEmptyVerb: 'Nothing for sale yet',
  shopNoTrophy: "Trophies can't be sold, so they stay out of the shop.",
  shopNoSale: "That can't be sold, so it stays out of the shop.",
  shopNothing: 'Nothing in your pack can go in this box. Worn tools, furniture, trophies and things that can\'t be sold stay out.',
  // #1861 (ours): the group cabinet and the shop boxes keep counts alone.
  lookStays: 'Only a plain Note Pole can go in there. This one would lose its look.',
  shopUsedPotion: "Only full, unused potions can go in a hall's shop boxes.",
  shopUsedPowder: "Only full, unused powders can go in a hall's shop boxes.",
  shopUsedTool: "Only unused tools can go in a hall's shop boxes.",
  /** I915: under the price (or Free) of a tool: a box takes only unused ones. */
  shopNewTool: 'Never used, so it has all its wear left.',
  // hallux: the sign by the shop boxes, tying them to the hall.
  shopSign: (group) => `${String(group || '').trim() || 'The group'}'s shop`,
  // #1223 (Austin 2026-12-12): who stocks them is who decorates.
  shopSignSub: 'Members chosen to decorate stock these boxes; anyone may buy.',
  // #1223: an empty box, to a member who may not decorate (the site's Groups::memberOf decorate).
  shopStockNot: "The group's founder or an officer can stock this box, or choose you to decorate so you can.",
  buy: 'Buy',
  buyTip: (price) => `${Number(price).toLocaleString()} currants each`,
  stock: 'Stock',
  stockTip: 'Put something from your pack in this box',
  stockMoreTip: 'Put more in this box',
  priceVerb: 'Set selling price',
  repriceVerb: 'Edit selling price',
  takeOut: 'Remove',
  collect: 'Collect currants',
  collectTip: (n) => `${Number(n).toLocaleString()} currants from sales`,
  stockedBy: (name) => `stocked by ${name}`,
  // #1256: an emptied box whose takings wait is still its stocker's.
  shopTakingsWait: (name) => `${String(name || '').trim() || 'A member'}'s box: takings waiting to be collected`,
  releaseVerb: 'Release box',
  releaseTip: (name) => `Send ${whoName(name)}'s things and takings back to them by mail, and free the box`,
  releaseConfirm: (name) => `Release ${whoName(name)}'s box? What is in it and the currants it took go back to them by mail, and the box is free for anyone who decorates.`,
  releaseYes: 'Release it',
  releaseNo: 'Keep it',
  released: (name) => `${whoName(name)}'s box is free. What was in it went back to them by mail.`,
  shopTakingsLocked: (name) => `This box stays ${String(name || '').trim() || 'its stocker'}'s until they collect its takings.`,
  shopTakingsMine: (n) => `${Number(n).toLocaleString()} ${Number(n) === 1 ? 'currant' : 'currants'} waiting`,
  shopNotPriced: 'not priced yet',
  shopNotPricedBy: (name) => `${String(name || '').trim() || 'Its stocker'} hasn't set a price yet, so it isn't for sale.`,
  you: 'you',
  pricePer: (label) => `Price per ${label}`,
  priceHelp: 'Anyone at the hall\'s front can buy from this box, and the currants are yours. 0 stops selling.',
  bought: (n, label, total) => `You bought ${n} ${label} for ${Number(total).toLocaleString()} currants.`,
  collected: (n) => `You collected ${Number(n).toLocaleString()} currants from the hall's shop.`,
});

/**
 * The grand opening (ours, Austin 2026-12-09): the halls finished before the finish moment went live
 * (game v0.100.0: the lot's party and the members' "Your hall is built!" card, hallux #7) never showed
 * it, so a member gets it once on the first visit to their hall's lot street. When v0.100.0 went live
 * (its release, 2026-12-09 02:06 EST): a hall finished since had the real moment.
 */
export const HALL_MOMENT_LIVE = Date.UTC(2026, 11, 9, 7, 6, 1);

/** How many hall ids a save keeps for the grand opening (a player is in a few groups). */
export const OPENINGS_KEEP = 40;

/** PURE: a save's seen grand openings, as hall job ids. */
export function cleanOpenings(list) {
  return [...new Set((Array.isArray(list) ? list : []).map((id) => String(id ?? '').trim()).filter((id) => /^[0-9a-z_-]{1,40}$/i.test(id)))].slice(-OPENINGS_KEEP);
}

/**
 * PURE: whether hall `job` (finished at `doneAt`, the owner `group`) owes this player its grand opening:
 * finished before the moment went live, the player in the owning group (`groups`, the site's list), and
 * not seen yet (`seen`, a Set or list of job ids).
 */
export function grandOpeningDue({ job, group, doneAt } = {}, groups = [], seen = [], cutoff = HALL_MOMENT_LIVE) {
  const id = String(job ?? '').trim();
  const at = Number(doneAt) || 0;
  if (!id || !(Number(group?.id) > 0) || at <= 0 || at >= cutoff) return false;
  if ((seen instanceof Set ? seen : new Set(seen || [])).has(id)) return false;
  return (groups || []).some((g) => Number(g?.id) === Number(group.id));
}

/**
 * PURE (#1298): after stocking a Group Hall shop box, open Set Price automatically when it started
 * empty and unpriced (`price === 0`) and is now stocked with `price === 0`.
 */
export function shouldPromptShopPrice(before, after) {
  if (!before || !after) return false;
  const wasEmpty = !(Number(before.stock) > 0);
  const wasUnpriced = !(Number(before.price) > 0);
  const nowStocked = Boolean(after.cls || after.class) && Number(after.stock) > 0;
  const stillUnpriced = !(Number(after.price) > 0);
  return wasEmpty && wasUnpriced && nowStocked && stillUnpriced;
}
