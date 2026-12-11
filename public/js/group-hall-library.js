/**
 * A Group Hall's Library (lane library408, idea I408; ours, inventions hall-library-art). Austin 2026-12-10:
 * an upgrade project of its own that any built hall can start, at any level (js/group-hall-upgrades.js
 * HALL_LIBRARY), run as the hall's other upgrades are. While it runs a timber build stage stands beside the
 * hall on its street where the Bookcase is (the Bookcase still in front of it, still in use); when it is
 * finished a Library Annex stands there instead (Forest or Meadow, by the hall's hub), and its door leads
 * into the Library's reading room, HALLLIB_<job>: a room as wide and tall as the Hall Room (1500 x 471,
 * ceiling 63, back wall 300, floor 108), its back wall three arched bookcase alcoves (bays) and two arched
 * windows onto the sky (#1150). Each bay holds sixty Books (180 in all); the administrator and officers name
 * the bays. Its floor is decorated as the hall's is; its walls and ceiling are the Library's own.
 *
 * The Bookcase's Books are the first bay's: the site keeps every shelved Book's bay (groddle-afternoon-site
 * HallLibrary.php, column bay, default 1), so nothing moves when the Library is built; the Bookcase's sixty
 * are bay 1's sixty, read and taken out from inside.
 *
 * The rules and the room's geometry, PURE (the art's anchors from tools/hall-library-art/built.json). The
 * drawing: features/hall-library-feature.js (the street and the bays) and group-hall-social-feature (the room).
 */

import { HALL_STREET_JOBS } from './group-hall-street.js?v=f386afed';
import { hallArt } from './group-hall-upgrades.js?v=d44ae95e';
import { LIBRARY_KIT } from './group-hall-furniture.js?v=79a83af8';
import { createHomeDecorState, furnitureSize, placeFurniture } from './home-decor.js?v=1936dfaa';
import { skyLook } from './sky-clock.js?v=98daf61b';

/** The reading room's street id (the realtime server's group_hall_library.go hallLibPrefix). */
export const LIBRARY_PREFIX = 'HALLLIB_';
export const libraryTsid = (job) => `${LIBRARY_PREFIX}${String(job || '')}`;

/** The hall job whose Library this is ('' for any other place). */
export function libraryJob(tsid) {
  const t = String(tsid || '');
  if (!t.startsWith(LIBRARY_PREFIX)) return '';
  const job = t.slice(LIBRARY_PREFIX.length);
  return HALL_STREET_JOBS[job] ? job : '';
}

/**
 * The limits (the site's HallLibrary::BAYS, CAPACITY and BAY_NAME). Austin's call (lane library408):
 * three bays of sixty, 180 Books.
 */
export const LIBRARY_BAYS = 3;
export const LIBRARY_BAY_CAPACITY = 60;
export const LIBRARY_CAPACITY = LIBRARY_BAYS * LIBRARY_BAY_CAPACITY;
export const LIBRARY_BAY_NAME_MAX = 24;

/** Where the art lives: the room's furniture, sign, door and shelf books at 1x (and @3x), the annexes @2x. */
const DIR = 'assets/sprites/made/group-hall';

/**
 * The reading room, in room px (x 0..1500, y the room's game y: ceiling 192-255, back wall 255-555, floor
 * 555-663), from tools/hall-library-art/built.json library_room_backdrop.
 * - bays: each alcove's arched frame (outer) and opening (inner) [x, y, w, h], and its rows: every surface a
 *   Book stands on, top board first, the sill last ({ y: the board's top, l, r: the clear span, clear: the
 *   height free over it }).
 * - windows: the see-through glass [x, y, w, h], its arch full width from archFull.
 * - doorBay: the plain bay between the left corner post and the first alcove, where the way out stands.
 */
const ROWS = (l, r, tl, tr) => Object.freeze([
  Object.freeze({ y: 329, l: tl, r: tr, clear: 54 }),
  Object.freeze({ y: 383, l, r, clear: 43 }),
  Object.freeze({ y: 437, l, r, clear: 43 }),
  Object.freeze({ y: 490, l, r, clear: 43 }),
  Object.freeze({ y: 537, l, r, clear: 36 }),
]);
export const LIBRARY_ROOM = Object.freeze({
  width: 1500,
  floorY: 555,
  doorBay: Object.freeze([106, 255, 190, 300]),
  bays: Object.freeze([
    Object.freeze({ bay: 1, outer: Object.freeze([296, 264, 221, 291]), inner: Object.freeze([310, 275, 194, 259]), rows: ROWS(310, 504, 335, 478) }),
    Object.freeze({ bay: 2, outer: Object.freeze([644, 264, 212, 291]), inner: Object.freeze([657, 276, 187, 258]), rows: ROWS(657, 843, 686, 813) }),
    Object.freeze({ bay: 3, outer: Object.freeze([983, 264, 219, 291]), inner: Object.freeze([996, 275, 192, 259]), rows: ROWS(997, 1188, 1022, 1162) }),
  ]),
  windows: Object.freeze([
    Object.freeze({ glass: Object.freeze([559, 292, 57, 116]), archFull: 316 }),
    Object.freeze({ glass: Object.freeze([896, 292, 57, 116]), archFull: 317 }),
  ]),
});

/**
 * The shelf books (the interior brief's D: eight cloths, and blue, the navy repainted in Tiny Speck's Book
 * icon blue): one 36 x 57 canvas each, the book's foot 8 px over the canvas's bottom (its ribbon hangs
 * below). A Book's cover colour (js/books.js BOOK_COVERS) picks its shelf book; the Book item itself keeps
 * the size Glitch drew it (#1134): these are only what a shelf shows.
 */
export const SHELF_BOOK = Object.freeze({ w: 36, h: 57, foot: 8, body: 45 });
export const SHELF_BOOK_COVERS = Object.freeze(['burgundy', 'forest', 'navy', 'ochre', 'plum', 'teal', 'cream', 'chestnut', 'blue']);
/** A Book's cover as its shelf book (an unknown or old cover: blue). */
export const shelfBookUrl = (cover) => `${DIR}/library_book_${SHELF_BOOK_COVERS.includes(cover) ? cover : 'blue'}@3x.webp`;
/**
 * How big a shelf book stands: a book's body fits under the sill's 36 px (the boards over the other rows
 * leave 43), with room for a finger over it.
 */
export const SHELF_BOOK_SCALE = 0.72;

/**
 * Sixty to a bay: the five rows' shares by their width (the top board is narrower under the arch), the
 * sill first and up, as a Bookcase fills bottom first (js/group-hall-books.js shelfSpots). The books stand
 * close, each over the last by a little, as a full shelf of covers would.
 */
export const LIBRARY_ROW_SHARES = Object.freeze([9, 13, 13, 13, 12]);

/**
 * PURE: where the first `count` Books of bay `bay` stand: [{ x, y, scale }] in room px, x the book's middle
 * and y its foot (the board's top), the sill first, left to right. At most LIBRARY_BAY_CAPACITY.
 */
export function libraryShelfSpots(bay, count) {
  const B = LIBRARY_ROOM.bays[Number(bay) - 1];
  if (!B) return [];
  const n = Math.max(0, Math.min(LIBRARY_BAY_CAPACITY, Math.floor(Number(count) || 0)));
  const w = SHELF_BOOK.w * SHELF_BOOK_SCALE;
  const out = [];
  const rows = [...B.rows].reverse();
  const shares = [...LIBRARY_ROW_SHARES].reverse();
  rows.forEach((row, i) => {
    const cap = shares[i];
    const step = Math.min(w + 1, (row.r - row.l - w - 4) / Math.max(1, cap - 1));
    for (let k = 0; k < cap && out.length < n; k += 1) out.push({ x: Math.round((row.l + 2 + w / 2 + k * step) * 10) / 10, y: row.y, scale: SHELF_BOOK_SCALE });
  });
  return out;
}

/**
 * The windows' sky (#1150): a day sky (top, bottom) that Ur's clock turns to dusk, night with its stars,
 * and dawn (js/sky-clock.js skyLook), as a street's sky follows the clock.
 */
export const LIBRARY_WINDOW_SKY = Object.freeze(['#6fb2e6', '#cfe8f6']);

/** PURE: the windows' sky at Ur's `hour` (0-24): { key, day, stops: [top, middle, bottom], stars 0-1 }. */
export function librarySkyAt(hour) {
  return skyLook(LIBRARY_WINDOW_SKY[0], LIBRARY_WINDOW_SKY[1], hour) || { key: 'day', day: true, stops: [...LIBRARY_WINDOW_SKY, LIBRARY_WINDOW_SKY[1]], stars: 0 };
}

/** PURE: the bay a room x is in front of (1-3), or 0. */
export function libraryBayAt(x) {
  const n = Number(x);
  const hit = LIBRARY_ROOM.bays.find((b) => n >= b.outer[0] && n <= b.outer[0] + b.outer[2]);
  return hit ? hit.bay : 0;
}

/**
 * The room's way out: the Library's arched door (the brief's C) in the door bay, its foot on the back wall's
 * base (as the Hall Room's machine door, js/group-hall-social.js hallMachineDoorY), and its sign over it (the
 * brief's C sign: an open book hung from an iron bracket). Sizes 1x.
 */
export const LIBRARY_EXIT = Object.freeze({
  x: 201,
  art: `${DIR}/library_exit_door@3x.webp`,
  w: 117,
  h: 165,
  z: 8,
  sink: 4,
  sign: Object.freeze({ art: `${DIR}/library_sign@3x.webp`, w: 88, h: 88, dx: 0, gap: 8 }),
});
/** Where you stand coming in (in front of the door, on the walk line), room x. */
export const LIBRARY_ARRIVE_X = LIBRARY_EXIT.x + 80;

/**
 * The Library Annex and its build stage (the buildings brief's A, B and C, fitted by height to about 386 x
 * 340 at 1x, @2x files): each stands where the hall's Bookcase stands (js/group-hall-books.js
 * HALL_BOOK_PLACES), its foot on the floor; `foot` is how far over the art's bottom its floor line is, and
 * `door` the leaf's middle from the art's middle (dx), its size, and its foot over the art's bottom (the top
 * step). Forest's and Meadow's halls each have their own; any other hall the Forest one.
 */
const annex = (key, w, h, foot, door) => Object.freeze({ key, url: `${DIR}/library_annex_${key}@2x.webp`, w, h, foot, door: Object.freeze(door) });
export const LIBRARY_ANNEX = Object.freeze({
  forest: annex('forest', 387, 340, 1, { dx: -67, w: 56, h: 112, foot: 24 }),
  meadow: annex('meadow', 385, 340, 0, { dx: -64, w: 55, h: 111, foot: 24 }),
  stage: annex('stage', 386, 340, 1, { dx: -68, w: 56, h: 110, foot: 25 }),
});

/**
 * PURE: what stands at hall `job`'s Bookcase spot for its Library's state ('built' | 'build' | null, the
 * project row: street-jobs-feature groupHallLibrary): the annex of the hall's hub, the build stage, or null.
 */
export function libraryAnnexFor(job, state) {
  if (state === 'build') return LIBRARY_ANNEX.stage;
  if (state !== 'built') return null;
  return hallArt(job) === 'meadow' ? LIBRARY_ANNEX.meadow : LIBRARY_ANNEX.forest;
}

/** PURE: whether the Bookcase still stands on the hall street (not once the Annex has replaced it). */
export const bookcaseStands = (state) => state !== 'built';

/**
 * PURE: the annex's middle x on its street (screen px), from the Bookcase's x there: centred on the
 * Bookcase's spot, so the stage stands behind the Bookcase while it is built.
 */
export const libraryAnnexX = (bookcaseX) => Math.round(Number(bookcaseX) || 0);

/** PURE: where you come out of the Library (screen px on the hall street): in front of the annex's door. */
export function libraryFrontSpot(bookcase, look = LIBRARY_ANNEX.forest) {
  if (!bookcase || !Number.isFinite(Number(bookcase.x))) return null;
  return { x: Math.round(Number(bookcase.x) + look.door.dx), y: Math.round(Number(bookcase.y) || 0) };
}

/** A bay's name as the site keeps it (HallLibrary::bayName, before its word filter): one short line. */
export function cleanBayName(s) {
  return Array.from(String(s ?? '').replace(/[<>]/g, '').replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim()).slice(0, LIBRARY_BAY_NAME_MAX).join('').trim();
}

/** PURE: the three bays from the site's answer (HallLibrary::library bays): [{ bay, name, label, count }]. */
export function libraryBays(data = {}) {
  const got = new Map((Array.isArray(data?.bays) ? data.bays : []).map((b) => [Number(b?.bay), b]));
  const books = Array.isArray(data?.books) ? data.books : [];
  return Array.from({ length: LIBRARY_BAYS }, (_, i) => {
    const bay = i + 1;
    const row = got.get(bay);
    const name = cleanBayName(row?.name);
    const count = row && Number.isFinite(Number(row.count)) ? Math.max(0, Math.floor(Number(row.count))) : books.filter((b) => bookBay(b) === bay).length;
    return { bay, name, label: name || LIBRARY_TEXT.bay(bay), count };
  });
}

/** PURE: a shelved Book's bay (the site's 1-3; none, or one outside them: the first, as the site counts it). */
export function bookBay(book) {
  const b = Math.floor(Number(book?.bay) || 1);
  return b >= 1 && b <= LIBRARY_BAYS ? b : 1;
}

/** PURE: may this member name the bays? The administrator and officers (the site's HallLibrary::nameBayRoute). */
export const mayNameBays = (data) => data?.officer === true;

/**
 * The reading room's decor before anyone decorates it: a house room of ten segments in the Library's own
 * look (place 'library': js/group-hall-style.js LIBRARY_STYLE), one of each library piece in its storage.
 */
export const LIBRARY_ROOM_SEED = Object.freeze({ layout: 'house', wallSegments: 10, starterKit: true, place: 'library', storage: LIBRARY_KIT });

/**
 * Where the kit stands in a new Library (room x and plat): the ladder and the card catalog against the plain
 * wall past the third bay, the globe under the first window, the reading table in the middle of the floor,
 * the armchair and its lamp by the second bay; none in front of the way out.
 */
export const LIBRARY_STARTER = Object.freeze([
  Object.freeze({ classTsid: 'library_furniture_ladder', x: 1240, plat: 'bookshelf' }),
  Object.freeze({ classTsid: 'library_furniture_card_catalog', x: 1333, plat: 'chair' }),
  Object.freeze({ classTsid: 'library_furniture_globe', x: 588, plat: 'chair' }),
  Object.freeze({ classTsid: 'library_furniture_table', x: 760, plat: 'front' }),
  Object.freeze({ classTsid: 'library_furniture_armchair', x: 1060, plat: 'front', facingRight: false }),
  Object.freeze({ classTsid: 'library_furniture_lamp', x: 1150, plat: 'front' }),
]);

/** PURE: the seed with its kit set out (LIBRARY_STARTER), each piece that is still in its storage. */
export function libraryRoomStarter(seed) {
  const s = createHomeDecorState(seed);
  for (const row of LIBRARY_STARTER) {
    if (!(s.storage[row.classTsid] > 0)) continue;
    placeFurniture(s, {}, row.classTsid, { x: row.x, plat: row.plat }, { facingRight: row.facingRight !== false });
  }
  return s;
}

/** PURE: the reading room as the site keeps it (HallSocial view library.decor), or the seed set out. */
export function libraryRoomDecor(raw) {
  const { fresh, ...d } = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const out = { ...LIBRARY_ROOM_SEED, storage: { ...LIBRARY_ROOM_SEED.storage }, ...d, layout: 'house', starterKit: true, place: 'library' };
  const room = Array.isArray(d.placed) && !fresh ? createHomeDecorState(out) : libraryRoomStarter(out);
  libraryClearOfDoor(room);
  return room;
}

/** How far furniture stays off the way out's frame (as the Hall Room's DOOR_KEEP_CLEAR). */
const KEEP_CLEAR = 12;

/**
 * PURE: the reading room's furniture kept off its way out: a floor piece standing on the door is moved past
 * it to the right, what rides on it with it. Changes `decor.placed` in place (rows copied) and answers how
 * many pieces moved.
 */
export function libraryClearOfDoor(decor) {
  if (!decor || !Array.isArray(decor.placed)) return 0;
  decor.placed = decor.placed.map((row) => ({ ...row }));
  const reach = LIBRARY_EXIT.w / 2 + KEEP_CLEAR;
  let moved = 0;
  for (const row of decor.placed) {
    if (row.slot === 'rug' || row.slot === 'ceiling' || row.on != null) continue;
    const half = Math.ceil((furnitureSize(row.classTsid, row.upgradeId).w || 0) / 2);
    if (row.x + half <= LIBRARY_EXIT.x - reach || row.x - half >= LIBRARY_EXIT.x + reach) continue;
    const x = Math.round(LIBRARY_EXIT.x + reach + half);
    const dx = x - row.x;
    row.x = x;
    moved += 1;
    for (const r of decor.placed) if (r.on === row.id) r.x += dx;
  }
  return moved;
}

export const LIBRARY_TEXT = Object.freeze({
  annex: 'Library Annex',
  annexSub: (group) => (group ? `${group}'s Library` : 'The hall\'s Library'),
  enter: 'Enter the Library',
  enterVerb: 'enter',
  enterTip: 'Go into the Library\'s reading room',
  stage: 'Library build stage',
  stageSub: 'The Library is being built. Its project is on the hall\'s board.',
  stageVerb: 'look',
  stageLook: 'Timber and scaffolding: the Library is being built. Until it is finished, the hall\'s books stay in the Bookcase.',
  roomName: (group) => (group ? `${group}'s Library` : 'The Library'),
  exit: 'Out to the hall street',
  exitVerb: 'leave',
  exitTip: 'Back out of the Library Annex',
  bay: (n) => `Bay ${n}`,
  baySub: (count) => `${count} of ${LIBRARY_BAY_CAPACITY} books`,
  browse: 'browse',
  browseTip: 'Read, take out and shelve this bay\'s books',
  nameBay: 'Name this bay',
  nameSave: 'Save',
  named: (label) => `This bay is ${label} now.`,
  unnamed: (n) => `This bay is Bay ${n} again.`,
  nameOfficers: "Only the group's administrator and officers can name the bays.",
  full: 'This bay is full. Shelve it in another bay, or take a book out first.',
  members: (group) => `Only members of ${group || 'the group'} can read in its Library.`,
  notBuilt: 'This hall has no Library yet.',
  failed: 'The Library can\'t be opened right now. Try again in a moment.',
  solo: 'Group Halls are in the online game.',
});
