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

import { HALL_STREET_JOBS, hallStreetJob } from './group-hall-street.js?v=f386afed';
import { HALL_ROOM_DOOR_ID, hallRoomJob as machineRoomJob } from './group-hall-room.js?v=055802d9';
import { OPEN_HALL_STREETS } from './group-hall-lot.js?v=25fd8b34';
import { HALL_FURNITURE_KIT } from './group-hall-furniture.js?v=79a83af8';
import { HALL_END_DOOR_SPEC, hallEndDoorAt, hallEndWalls } from './group-hall-style.js?v=d0fdbcb9';
import { INTERIOR, PLAT_DEPTH, createHomeDecorState, furnitureDrawsInFront, furnitureSize, interiorWidth, placeFurniture, renderOrder, restY, snapPlacement, pieceArt } from './home-decor.js?v=481c7713';
import { footOf } from './sprite-feet.js?v=d9848500';
import { NO_VENDOR_ITEMS } from './store-catalog.js?v=77427d57';
import { isTrophyDecor } from './home-trophies.js?v=956b9429';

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
  const out = { ...HALL_ROOM_SEED, storage: { ...HALL_ROOM_SEED.storage }, ...d, layout: 'house', starterKit: true, place: 'hall' };
  // hallux: a room nobody has decorated yet (no placed list, or the site's fresh: true, HallSocial.php
  // decorOf) stands its six pieces out, not in storage (the store keeps them all).
  // Lane hallobby: a piece placed before the room had its three doors stands beside them, for everyone
  // alike, in the room as it is drawn (normalized: a decor from before the 150 px wall segments is spread
  // onto today's floor first, home-decor.js fitPlacements, so the doors are measured where it will stand).
  const room = Array.isArray(d.placed) && !fresh ? createHomeDecorState(out) : hallRoomStarter(out);
  hallClearOfDoors(room);
  // Lane hallfixtures: where the vault and the cabinet were moved to (hallFixtureSpots); the homes' state keeps no such key.
  const fixtures = cleanHallFixtures(d.fixtures);
  if (Object.keys(fixtures).length) room.fixtures = fixtures;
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
 * #1148 / #1134: target point and snapped placement for dragging `item` in `decor` from `grab` ({ dx, dy })
 * to pointer `point` ({ x, y }), matching houses (homes-feature.js updateGhost) and Glitch
 * (HandOfDecorator.as 1121, 1280-1286).
 */
export function hallDragSnap(decor, item, point, grab = null) {
  if (!decor || !item || !point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const at = { x: point.x + (grab?.dx || 0), y: point.y + (grab?.dy || 0) };
  const snap = snapPlacement(decor, item.classTsid, at, item.id, item.upgradeId || '');
  if (!snap) return null;
  // Lane hallobby: the ghost shows where the piece will stand, off the room's doors (hallClearOfDoors).
  if (snap.slot !== 'rug' && snap.slot !== 'ceiling' && snap.on == null) {
    const x = hallDoorClearX(snap.x, Math.ceil((furnitureSize(item.classTsid, item.upgradeId).w || 0) / 2), interiorWidth(decor), 'near', decor);
    if (x !== snap.x) return { at: { ...at, x: at.x + x - snap.x }, snap: { ...snap, x } };
  }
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
export const hallCabinetY = (groundY) => Math.round(Number(groundY) - INTERIOR.floorY + restY(HALL_CABINET.cls, HALL_CABINET.set));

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
export const HALL_FIXTURE_IDS = Object.freeze(['vault', 'cabinet']);
export const HALL_BACK_WALL = Object.freeze({ hall: 105, house: 133 });
export const HALL_FIXTURE_GAP = Object.freeze({ wall: 36, apart: 20, keep: 12 });
/** The most a stored x may be: a room of twenty segments (home-decor.js MAX_WALL_SEGMENTS x SEGMENT_W). */
export const HALL_FIXTURE_X_MAX = 3000;

/** PURE: half a fixture's drawn width (whole px). */
export function hallFixtureHalf(id) {
  return Math.ceil((id === 'vault' ? HALL_VAULT.w : furnitureSize(HALL_CABINET.cls).w || 0) / 2);
}

/** PURE: the back wall's span in a Hall Room `width` px wide ({ l, r }, room px), by its end walls' look (`decor`). */
export function hallBackWall(width, decor = null) {
  const w = Number(width) || 1500;
  const ends = hallEndWalls(decor);
  const from = (side) => (hallEndDoorAt(side, w, ends[side]).hall ? HALL_BACK_WALL.hall : HALL_BACK_WALL.house);
  return { l: from('left'), r: w - from('right') };
}

/** PURE: a decor's stored fixture spots, cleaned: { vault?, cabinet? } whole px, 0 to HALL_FIXTURE_X_MAX. */
export function cleanHallFixtures(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const id of HALL_FIXTURE_IDS) {
    const x = raw[id];
    if (Number.isInteger(x) && x >= 0 && x <= HALL_FIXTURE_X_MAX) out[id] = x;
  }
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
  const v = hallFixtureHalf('vault');
  const c = hallFixtureHalf('cabinet');
  // Kept legal (off the doors, clear of each other) in a room too short for the gaps.
  const vault = hallFixtureClampX('vault', l + HALL_FIXTURE_GAP.wall + v, { width: w, decor, want: false });
  const cabinet = hallFixtureClampX('cabinet', vault + v + HALL_FIXTURE_GAP.apart + c, { width: w, decor, other: { id: 'vault', x: vault }, want: false });
  return { vault, cabinet };
}

/**
 * PURE: the legal spot for fixture `id` nearest `x` in a Hall Room `width` px wide: its box on the back wall
 * (hallBackWall), each door's frame and DOOR_KEEP_CLEAR clear of it (hallRoomDoors), and `other` ({ id, x },
 * the other fixture) HALL_FIXTURE_GAP.keep clear of it. A drag drops there; a stored spot that no longer
 * fits (a wallpaper changed the end walls) is read there.
 */
export function hallFixtureClampX(id, x, { width, decor = null, other = null, want: fallback = true } = {}) {
  const w = Number(width) || 1500;
  const half = hallFixtureHalf(id);
  const wall = hallBackWall(w, decor);
  const want = Number.isFinite(Number(x)) ? Number(x) : fallback ? hallFixtureDefaults(w, decor)[id] : wall.l + half;
  const blocks = hallRoomDoors(w, decor).map((d) => [d.x - d.w / 2 - DOOR_KEEP_CLEAR - half, d.x + d.w / 2 + DOOR_KEEP_CLEAR + half]);
  if (other && Number.isFinite(Number(other.x))) {
    const reach = hallFixtureHalf(other.id) + HALL_FIXTURE_GAP.keep + half;
    blocks.push([Number(other.x) - reach, Number(other.x) + reach]);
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
 * PURE: where the vault and the cabinet stand in hall `decor` (a Hall Room `width` px wide, else the decor's
 * own): each its stored spot (`decor.fixtures`) or its default, kept legal (hallFixtureClampX): the cabinet
 * first, then the vault clear of it. Every member and visitor reads the same decor, so sees the same spots.
 */
export function hallFixtureSpots(decor = null, width = null) {
  const w = Number(width) || (decor ? interiorWidth(decor) : 1500);
  const want = hallFixtureDefaults(w, decor);
  const stored = cleanHallFixtures(decor?.fixtures);
  const cabinet = hallFixtureClampX('cabinet', stored.cabinet ?? want.cabinet, { width: w, decor });
  const vault = hallFixtureClampX('vault', stored.vault ?? want.vault, { width: w, decor, other: { id: 'cabinet', x: cabinet } });
  return { vault, cabinet };
}

/** PURE: the vault's x in a Hall Room `width` px wide (`decor`: its end walls and stored spots): hallFixtureSpots. */
export const hallVaultX = (width, decor = null) => hallFixtureSpots(decor, width).vault;
/** PURE: the cabinet's x in a Hall Room `width` px wide (`decor`: its end walls and stored spots): hallFixtureSpots. */
export const hallCabinetX = (width, decor = null) => hallFixtureSpots(decor, width).cabinet;

/**
 * PURE: fixture `id`'s box in a Hall Room whose walk line is `groundY` ({ x, y, w, h }, room px, its art as
 * drawn), standing at `x`: what a Decorate drag picks it up by.
 */
export function hallFixtureBounds(id, x, groundY) {
  if (id === 'vault') return { x: x - HALL_VAULT.w / 2, y: hallVaultY(groundY) - HALL_VAULT.h, w: HALL_VAULT.w, h: HALL_VAULT.h };
  const { w, h } = furnitureSize(HALL_CABINET.cls);
  return { x: x - w / 2, y: hallCabinetY(groundY) - h, w, h };
}

/**
 * PURE, the Decorate drag's rule (homes' moveFurniture's shape: changes `decor`, answers { ok, msg }): fixture
 * `id` dropped at `x` stands at the legal spot nearest it (hallFixtureClampX, clear of the other where it
 * stands), stored in `decor.fixtures`. Not ok when nothing moves.
 */
export function moveHallFixture(decor, id, x) {
  if (!decor || !HALL_FIXTURE_IDS.includes(id) || !Number.isFinite(Number(x))) return { ok: false };
  const w = interiorWidth(decor);
  const spots = hallFixtureSpots(decor, w);
  const otherId = id === 'vault' ? 'cabinet' : 'vault';
  const at = hallFixtureClampX(id, x, { width: w, decor, other: { id: otherId, x: spots[otherId] } });
  if (at === spots[id]) return { ok: false };
  // Both stored: the other stays where it stands, even where it stood aside for this one before.
  decor.fixtures = { ...spots, [id]: at };
  return { ok: true, x: at };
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
 * 'right': always past it), or to the room's side of an end-wall door, so nothing covers or blocks a
 * way in or out.
 */
export function hallDoorClearX(x, half, width, prefer = 'near', decor = null) {
  const doors = hallRoomDoors(width, decor);
  let at = Number(x);
  if (!Number.isFinite(at)) return at;
  const h = Math.max(0, Number(half) || 0);
  for (let pass = 0; pass < doors.length; pass += 1) {
    const door = doors.find((d) => Math.abs(at - d.x) < d.w / 2 + DOOR_KEEP_CLEAR + h);
    if (!door) break;
    const reach = door.w / 2 + DOOR_KEEP_CLEAR + h;
    // Whole px, rounded away from the door.
    const left = Math.floor(door.x - reach);
    const right = Math.ceil(door.x + reach);
    at = door.id === 'lot' ? right : door.id === 'street' ? left : prefer !== 'right' && at < door.x ? left : right;
  }
  return Math.round(at);
}

/** Furniture that could cover a door: what stands on the floor or hangs on the wall, not a rug or a ceiling piece, nor what rides on another piece. */
const coversDoors = (item) => item && item.slot !== 'rug' && item.slot !== 'ceiling' && (item.on == null);

/**
 * PURE: the Hall Room's furniture kept off its doors (hallDoorClearX): each piece that stands on one is
 * moved beside it, what rides on it with it. Changes `decor.placed` in place (rows copied, not the
 * caller's own objects) and answers how many pieces moved.
 */
export function hallClearOfDoors(decor) {
  if (!decor || !Array.isArray(decor.placed)) return 0;
  const width = interiorWidth(decor);
  let moved = 0;
  decor.placed = decor.placed.map((row) => ({ ...row }));
  for (const row of decor.placed) {
    if (!coversDoors(row)) continue;
    const half = Math.ceil((furnitureSize(row.classTsid, row.upgradeId).w || 0) / 2);
    const x = hallDoorClearX(row.x, half, width, 'near', decor);
    if (!Number.isFinite(x) || x === row.x) continue;
    const dx = x - row.x;
    row.x = x;
    moved += 1;
    const ride = (id) => {
      for (const r of decor.placed) {
        if (r.on !== id || r === row) continue;
        r.x += dx;
        ride(r.id);
      }
    };
    ride(row.id);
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
  return { uid, cls, stock, price, selling: Boolean(cls && stock > 0 && price > 0), income: Math.max(0, Math.floor(Number(b?.income) || 0)), stocker, mine: b?.mine === true, pays: b?.pays === 'bank' ? 'bank' : 'stocker' };
}

/**
 * The verbs a shop box offers: Buy to anyone while it sells. A member who may stock (the decorators
 * the founder and officers choose) stocks an empty box; a box once stocked is its stocker's, who adds
 * more, prices, takes back and collects the currants of its sales (stage 1, Austin 2026-12-07).
 */
export function shopBoxVerbs(box, { decorate = false, online = true } = {}) {
  const b = normalizeBox(box);
  const verbs = [];
  const off = (v) => ({ ...v, enabled: online, reason: online ? '' : HALL_TEXT.offline });
  if (b.selling) verbs.push({ ...off({ id: 'hall_buy', label: HALL_TEXT.buy }), tooltip: HALL_TEXT.buyTip(b.price) });
  const free = !b.stocker && !b.cls;
  if (decorate && (free || b.mine)) verbs.push({ ...off({ id: 'hall_stock', label: HALL_TEXT.stock }), tooltip: b.cls ? HALL_TEXT.stockMoreTip : HALL_TEXT.stockTip });
  if (b.mine) {
    if (b.cls) verbs.push({ ...off({ id: 'hall_price', label: b.price ? HALL_TEXT.repriceVerb : HALL_TEXT.priceVerb }), tooltip: '' });
    if (b.cls && b.stock) verbs.push({ ...off({ id: 'hall_take', label: HALL_TEXT.takeOut }), tooltip: '' });
    if (b.income) verbs.push({ ...off({ id: 'hall_collect', label: HALL_TEXT.collect }), tooltip: HALL_TEXT.collectTip(b.income) });
  }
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
  return '';
}

/** The box's line under its name: what it sells and whose it is. */
export function shopBoxLine(box) {
  const b = normalizeBox(box);
  if (!b.cls) return HALL_TEXT.shopEmpty;
  return b.stocker ? HALL_TEXT.stockedBy(b.mine ? HALL_TEXT.you : b.stocker.name) : '';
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
  // Decorating (ours).
  decorate: 'Decorate',
  decorateTitle: 'Decorate the hall',
  decorateDragHint: 'Drag furniture in the room to move it, to the back, middle or front.',
  // Lane hallfixtures (Austin 2026-12-11: "How's decorate mode work? Can we do drag and drop to move these around?").
  decorateFixturesHint: (vault) => `Drag the ${vault ? 'vault and the cabinet' : 'cabinet'} along the back wall.`,
  decorateNot: 'The group\'s administrator and officers choose who decorates the hall.',
  decoratePlace: 'Place here',
  decoratePack: 'Furniture in your pack',
  // hallux: a player with no house has no Furniture tab, so the words name a way that works for everyone.
  decorateNone: "No furniture in your pack. Furniture comes from vendors and crafting, or out of your house's Furniture tab if you have a house. The hall's own pieces are below.",
  decorateStore: 'The hall\'s own furniture',
  decorateStoreNone: 'Nothing is put away.',
  staysTitle: 'This stays in the hall',
  staysBody: (label) => `The ${label} will belong to the hall, not to you: anyone who decorates can move it or put it away, and it stays here if you leave the group.`,
  staysOk: 'Place it',
  staysNo: 'Keep it',
  decorateRoom: 'In the room',
  decorateEmpty: 'Nothing is placed yet.',
  decorateWalls: 'Walls, floor and ceiling',
  moveHere: 'Move here',
  flip: 'Flip',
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
  ]),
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
  shopBox: 'Hall Shop',
  shopBoxSub: (group) => `${String(group || '').trim() || 'A group'}'s shop`,
  shopEmpty: 'Nothing for sale here yet.',
  // hallux: an empty box offers no Buy, only this (disabled) line.
  shopEmptyVerb: 'Nothing for sale yet',
  shopNoTrophy: "Trophies can't be sold, so they stay out of the shop.",
  shopNoSale: "That can't be sold, so it stays out of the shop.",
  shopNothing: 'Nothing in your pack can go in this box. Tools, furniture, trophies and things that can\'t be sold stay out.',
  // hallux: the sign by the shop boxes, tying them to the hall.
  shopSign: (group) => `${String(group || '').trim() || 'The group'}'s shop`,
  shopSignSub: 'Members stock these boxes; anyone may buy.',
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
