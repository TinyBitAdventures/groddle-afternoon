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

import { HALL_STREET_JOBS } from './group-hall-street.js?v=22ed396c';
import { floorYAt } from './group-hall-lot.js?v=69600f67';
import { hallArt } from './group-hall-upgrades.js?v=39c307d6';
import { LIBRARY_KIT } from './group-hall-furniture.js?v=efc6c979';
import { createHomeDecorState, furnitureSize, interiorWidth, placeFurniture, placementSpan, frontSink, restY } from './home-decor.js?v=11e29278';
import { skyLook } from './sky-clock.js?v=1cff67cf';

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
 * The Library Annex and its build stage (the angled brief's A, B and C, art job 31: drawn at the hall buildings'
 * three-quarter angle, their front and a receding right side; fitted by height to about 421-429 x 340 at 1x,
 * @2x files, tools/hall-library-art/build.py): each stands where the hall's Bookcase stands (js/group-hall-books.js
 * HALL_BOOK_PLACES), its foot on the floor; `foot` is how far over the art's bottom its floor line is, and
 * `door` the leaf's middle from the art's middle (dx), its size, and its foot over the art's bottom (the top
 * step). Forest's and Meadow's halls each have their own; any other hall the Forest one.
 */
const annex = (key, w, h, foot, door) => Object.freeze({ key, url: `${DIR}/library_annex_${key}@2x.webp`, w, h, foot, door: Object.freeze(door) });
export const LIBRARY_ANNEX = Object.freeze({
  forest: annex('forest', 428, 340, 1, { dx: -89, w: 56, h: 111, foot: 26 }),
  meadow: annex('meadow', 421, 340, 0, { dx: -94, w: 54, h: 110, foot: 27 }),
  stage: annex('stage', 429, 340, 3, { dx: -89, w: 55, h: 111, foot: 28 }),
});

/** Deep-freezes a table of number rows. */
function deepFreeze(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

/**
 * The Annex's roof lines (lane annexroof, Austin 2026-12-11: the Annex's roof walkable, as I367 made the Quarter
 * house roofs; ours, inventions hall-library-annex-roof). Each look's lines follow its art, read off the @2x
 * file's alpha by tools/hall-library-art/roofs.py (its --check keeps this table in step) as
 * tools/lot-house-roofs/measure.py reads the Quarter houses: from the left eave's tip up the front gable's slope to
 * the ridge, behind the finial (the open book on its stand), back along the ridge behind the chimney, and down the
 * receding side's slope to its eave (job 31's angled art), a few px into the shingles, no segment steeper than 1.5 up for 1 across. The build stage's timber frame has a clear top: its
 * rafters stand the same line, and its scaffold's walkway plank is a second line, the way up to them. Each line
 * is a polyline of [x, y] points, shares of the art's width from its left and of its height from its top.
 */
export const LIBRARY_ANNEX_ROOFS = deepFreeze({
  forest: [[[0.001, 0.51], [0.057, 0.436], [0.179, 0.343], [0.236, 0.263], [0.424, 0.165], [0.631, 0.2], [0.813, 0.294], [0.999, 0.481]]],
  meadow: [[[0.001, 0.509], [0.214, 0.303], [0.416, 0.185], [0.629, 0.203], [0.798, 0.291], [0.999, 0.484]]],
  stage: [[[0.038, 0.488], [0.105, 0.479], [0.425, 0.176], [0.709, 0.209], [0.999, 0.491]], [[0, 0.704], [0.763, 0.704]]],
});

/** The ids the Annex's lines take in the street's lines (engine.platforms). */
export const LIBRARY_ROOF_PREFIX = 'hall-library-roof-';

/**
 * PURE: the roof lines of `look` (a LIBRARY_ANNEX row, or null: none) standing with its art's middle at x and its
 * floor line at y (screen px, as features/hall-library-feature.js draws it): [{ id, x1, y1, x2, y2, pc_perm: -1,
 * item_perm: 0, reachOpen: true, roof }], each segment left to right, a polyline's segments joined end to end. As
 * the Quarter houses' roofs (lot-houses.js lotHouseRoofLines) they are floors a jump lands on from below, walked
 * off either end to the street; players only (a stack let go up there drops to the street), and they never stand
 * between a player and what they reach for (the Annex's door, the Bookcase in front of the stage). `roof` is true
 * on a roof (js/rooftop.js: stargazing, the jump off), false on the stage's walkway plank.
 */
export function libraryAnnexRoofLines(look, { x = 0, y = 0 } = {}) {
  const rows = look ? LIBRARY_ANNEX_ROOFS[look.key] : null;
  if (!rows) return [];
  const fx = Number(x) || 0;
  const top = (Number(y) || 0) - look.h + look.foot;
  const px = (s) => Math.round(fx + (s - 0.5) * look.w);
  const py = (t) => Math.round(top + t * look.h);
  const out = [];
  rows.forEach((row, li) => {
    const pts = row.map(([s, t]) => [px(s), py(t)]);
    for (let i = 1; i < pts.length; i += 1) {
      out.push({ id: `${LIBRARY_ROOF_PREFIX}${look.key}-${li}-${i - 1}`, x1: pts[i - 1][0], y1: pts[i - 1][1], x2: pts[i][0], y2: pts[i][1], pc_perm: -1, item_perm: 0, reachOpen: true, roof: li === 0 });
    }
  });
  return out;
}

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

/**
 * PURE (#1432): the lowest (largest y) walk-line height across a Library Annex or build stage's
 * foundation footprint `[x - width / 2 + inset, ..., x + width / 2 - inset]` (5 samples), so no
 * corner levitates above sloped terrain. Ignores the Annex's own roof lines so re-seating never
 * snaps onto its roof, and falls back to `floorYAt(platforms, x, nearY)` when `width <= 0` or
 * `platforms` is empty.
 */
export function libraryAnnexBaseY(platforms, x, nearY, width = 0, inset = 24) {
  const cx = Number(x) || 0;
  const ny = Number(nearY) || 0;
  if (!Array.isArray(platforms) || !platforms.length) return ny;
  const ground = platforms.filter((p) => !String(p?.id || '').startsWith(LIBRARY_ROOF_PREFIX));
  const center = floorYAt(ground, cx, ny);
  const half = Math.max(0, (Number(width) || 0) / 2 - Math.max(0, Number(inset) || 0));
  if (!(half > 0)) return center;
  const l1 = floorYAt(ground, cx - half * 0.5, center);
  const l2 = floorYAt(ground, cx - half, l1);
  const r1 = floorYAt(ground, cx + half * 0.5, center);
  const r2 = floorYAt(ground, cx + half, r1);
  return Math.max(center, l1, l2, r1, r2);
}

/** PURE: where you come out of the Library (screen px on the hall street): in front of the annex's door. */
export function libraryFrontSpot(bookcase, look = LIBRARY_ANNEX.forest, platforms = null) {
  if (!bookcase || !Number.isFinite(Number(bookcase.x))) return null;
  const nearY = Number(bookcase.y) || 0;
  const y = Array.isArray(platforms) && platforms.length
    ? libraryAnnexBaseY(platforms, Number(bookcase.x), nearY, look.w)
    : nearY;
  return { x: Math.round(Number(bookcase.x) + look.door.dx), y: Math.round(y) };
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
    return { bay, name, label: name || LIBRARY_TEXT.bay(bay), count, sign: libraryBaySign(bay, name) };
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
 * Each bay's name, on the alcove's plinth under its sill (eye level: the camera never crops it): its middle `dy`
 * over the alcove frame's bottom, in the world's font at `fontSize` with a `stroke` px outline
 * (features/hall-library-feature.js draws it).
 */
export const LIBRARY_BAY_LABEL = Object.freeze({ dy: -8, fontSize: 11, stroke: 3 });

/**
 * PURE: the box a bay's name takes (room px { l, r, t, b }) for `text` (default the longest name a bay can have):
 * its middle on the plinth, about 0.62 em a letter, the outline round it.
 */
export function libraryBayLabelBox(bay, text = 'W'.repeat(LIBRARY_BAY_NAME_MAX)) {
  const B = LIBRARY_ROOM.bays[Number(bay) - 1];
  if (!B) return null;
  const { dy, fontSize, stroke } = LIBRARY_BAY_LABEL;
  const half = (Array.from(String(text)).length * fontSize * 0.62) / 2 + stroke;
  const x = B.outer[0] + B.outer[2] / 2;
  const y = B.outer[1] + B.outer[3] + dy;
  return { l: Math.floor(x - half), r: Math.ceil(x + half), t: Math.floor(y - fontSize * 0.6 - stroke), b: Math.ceil(y + fontSize * 0.6 + stroke) };
}

/**
 * #1597 (The Catface: "Bay 1" read like a label, not a sign; Austin's call 12 A): a bay nobody has named shows
 * only its number on its arch's keystone, on a small walnut plaque with a brass rim (`plaque`, room px, its middle
 * `dy` under the arch frame's top), the number in a light warm colour, so it reads at 1280x720 and still looks
 * painted on the room. Ours: Glitch had no Library.
 */
export const LIBRARY_BAY_NUMBER = Object.freeze({
  dy: 9,
  fontSize: 22,
  stroke: 3,
  fill: 0xffe6b0,
  outline: 0x2a170a,
  plaque: Object.freeze({ w: 30, h: 28, r: 8, rim: 2, fill: 0x4a2c14, rimColor: 0xd8b46a }),
});

/** PURE: the plaque under an unnamed bay's number (room px { x, y, w, h, r }: its top left), or null for no such bay. */
export function libraryBayPlaque(bay) {
  const B = LIBRARY_ROOM.bays[Number(bay) - 1];
  if (!B) return null;
  const { w, h, r } = LIBRARY_BAY_NUMBER.plaque;
  const cx = B.outer[0] + B.outer[2] / 2;
  const cy = B.outer[1] + LIBRARY_BAY_NUMBER.dy;
  return { x: cx - w / 2, y: cy - h / 2, w, h, r };
}

/**
 * PURE: what bay `bay` has painted on the back wall for `name` (its site name, cleaned): a named bay, its name on
 * the plinth (LIBRARY_BAY_LABEL); an unnamed one, its number on the arch's crown (LIBRARY_BAY_NUMBER).
 * { at: 'ledge' | 'arch', text, x, y, fontSize, stroke } (room px, the text's middle), or null for no such bay.
 */
export function libraryBaySign(bay, name = '') {
  const B = LIBRARY_ROOM.bays[Number(bay) - 1];
  if (!B) return null;
  const x = B.outer[0] + B.outer[2] / 2;
  const clean = cleanBayName(name);
  if (clean) {
    const { dy, fontSize, stroke } = LIBRARY_BAY_LABEL;
    return { at: 'ledge', text: clean, x, y: B.outer[1] + B.outer[3] + dy, fontSize, stroke };
  }
  const { dy, fontSize, stroke } = LIBRARY_BAY_NUMBER;
  return { at: 'arch', text: String(B.bay), x, y: B.outer[1] + dy, fontSize, stroke };
}

/**
 * Where the kit stands in a new Library (room x, plat and sink): the ladder and the card catalog against the plain
 * wall past the third bay, the globe under the first window, the reading table in front of the middle bay, the
 * armchair and its lamp under the second window, between the second and third bays; none in front of the way out,
 * and none over a bay's name (Austin 2026-12-11, lane annexroof: the table hid "Bay 2", the armchair "Bay 3"). The
 * table is lower than the front plat's line, at the floor's front edge (home-decor.js frontSink): on the line its
 * top stood over the middle bay's name.
 */
export const LIBRARY_STARTER = Object.freeze([
  Object.freeze({ classTsid: 'library_furniture_ladder', x: 1240, plat: 'bookshelf' }),
  Object.freeze({ classTsid: 'library_furniture_card_catalog', x: 1333, plat: 'chair' }),
  Object.freeze({ classTsid: 'library_furniture_globe', x: 588, plat: 'chair' }),
  Object.freeze({ classTsid: 'library_furniture_table', x: 735, plat: 'front', sink: 3 }),
  Object.freeze({ classTsid: 'library_furniture_armchair', x: 925, plat: 'front', facingRight: false }),
  Object.freeze({ classTsid: 'library_furniture_lamp', x: 965, plat: 'chair' }),
]);

/**
 * Where the library408 kit set those three out (the Library's first day, 2026-12-11): a room whose piece still
 * stands there (nobody has moved it) is given LIBRARY_STARTER's spot (libraryStarterMoved).
 */
export const LIBRARY_STARTER_BEFORE = Object.freeze([
  Object.freeze({ classTsid: 'library_furniture_table', x: 760, plat: 'front' }),
  Object.freeze({ classTsid: 'library_furniture_armchair', x: 1060, plat: 'front' }),
  Object.freeze({ classTsid: 'library_furniture_lamp', x: 1150, plat: 'front' }),
]);

/** PURE: the seed with its kit set out (LIBRARY_STARTER), each piece that is still in its storage. */
export function libraryRoomStarter(seed) {
  const s = createHomeDecorState(seed);
  for (const row of LIBRARY_STARTER) {
    if (!(s.storage[row.classTsid] > 0)) continue;
    const put = placeFurniture(s, {}, row.classTsid, { x: row.x, plat: row.plat }, { facingRight: row.facingRight !== false });
    if (put.ok && row.sink) {
      put.item.sink = row.sink;
      put.item.y += frontSink(put.item);
    }
  }
  return s;
}

/**
 * PURE: a room set out by the library408 kit, its table, armchair or lamp still where that kit put it
 * (LIBRARY_STARTER_BEFORE: its x and plat, standing on the floor), moved to LIBRARY_STARTER's spot, what rides on it
 * with it; a piece a player has placed anywhere else is left alone. Changes `decor.placed` in place and answers how
 * many pieces moved.
 */
export function libraryStarterMoved(decor) {
  if (!decor || !Array.isArray(decor.placed)) return 0;
  let moved = 0;
  for (const was of LIBRARY_STARTER_BEFORE) {
    const now = LIBRARY_STARTER.find((r) => r.classTsid === was.classTsid);
    const row = decor.placed.find((r) => r.classTsid === was.classTsid && r.x === was.x && r.plat === was.plat && r.on == null);
    if (!row || !now) continue;
    const y = restY(row.classTsid, now.plat, row.upgradeId) + frontSink({ sink: now.sink }, now.plat);
    const dx = now.x - row.x;
    const dy = y - row.y;
    row.x = now.x;
    row.y = y;
    row.plat = now.plat;
    if (now.sink) row.sink = now.sink;
    else delete row.sink;
    if (now.facingRight != null) row.facingRight = now.facingRight;
    for (const r of decor.placed) {
      if (r.on !== row.id) continue;
      r.x += dx;
      r.y += dy;
    }
    moved += 1;
  }
  return moved;
}

/**
 * PURE (#1559): a saved hall room's own storage (`d`: the decor as the site keeps it, `kit`: the room's
 * starting kit). The starting kit is a never-saved room's only: a saved storage, even an empty one (the
 * site sends {} or [] when every piece is out), is the room's. A room saved before rooms kept a storage
 * (no storage key) gets the kit pieces it does not have standing, never a second copy (the site's
 * HallSocial::kitOver allows the same).
 */
export function hallSavedStorage(d, kit) {
  const s = d?.storage;
  if (s && typeof s === 'object') return Array.isArray(s) ? {} : { ...s };
  const out = {};
  const placed = Array.isArray(d?.placed) ? d.placed : [];
  for (const [cls, n] of Object.entries(kit || {})) {
    const left = (Number(n) || 0) - placed.filter((r) => r?.classTsid === cls).length;
    if (left > 0) out[cls] = left;
  }
  return out;
}

/** PURE: the reading room as the site keeps it (HallSocial view library.decor), or the seed set out. */
export function libraryRoomDecor(raw) {
  const { fresh, ...d } = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const saved = Array.isArray(d.placed) && !fresh;
  const out = { ...LIBRARY_ROOM_SEED, storage: { ...LIBRARY_ROOM_SEED.storage }, ...d, layout: 'house', starterKit: true, place: 'library' };
  // #1559: a saved room keeps its own storage; the seed's kit is a never-saved room's only.
  if (saved) out.storage = hallSavedStorage(d, LIBRARY_KIT);
  const room = saved ? createHomeDecorState(out) : libraryRoomStarter(out);
  libraryStarterMoved(room);
  libraryClearOfDoor(room);
  return room;
}

/** How far furniture stays off the way out's frame (as the Hall Room's DOOR_KEEP_CLEAR). */
const KEEP_CLEAR = 12;

/**
 * PURE (#1386): where a piece `half` px wide either side, wanted at `x`, stands clear of the
 * Library's exit door (LIBRARY_EXIT at x=201, w=117, plus KEEP_CLEAR each side). Unlike the
 * Hall Room, the Library has no middle machine-room door at x=750 and no end-wall doors.
 * `prefer`: 'near' (the door's side `x` is on), 'left' or 'right' (that side first: an arrow
 * nudge's way). #1559: a side counts only when the piece fits there inside `span` ({ left, right },
 * the room px its plat reaches, home-decor.js placementSpan; default the room's width), so the
 * ghost, the drop, the nudge and the reload all agree. With no side free it stays where it is.
 */
export function libraryDoorClearX(x, half, width = LIBRARY_ROOM.width, prefer = 'near', span = null) {
  const at = Number(x);
  if (!Number.isFinite(at)) return at;
  const h = Math.max(0, Number(half) || 0);
  const reach = LIBRARY_EXIT.w / 2 + KEEP_CLEAR + h;
  if (Math.abs(at - LIBRARY_EXIT.x) >= reach) return Math.round(at);
  const w = Number(width) || LIBRARY_ROOM.width;
  const lo = Number.isFinite(Number(span?.left)) ? Number(span.left) : 0;
  const hi = Number.isFinite(Number(span?.right)) ? Number(span.right) : w;
  const left = Math.floor(LIBRARY_EXIT.x - reach);
  const right = Math.ceil(LIBRARY_EXIT.x + reach);
  const fits = (v) => v - h >= lo && v + h <= hi;
  const rightFirst = prefer === 'right' || (prefer !== 'left' && at >= LIBRARY_EXIT.x);
  const side = (rightFirst ? [right, left] : [left, right]).find(fits);
  return side ?? Math.round(at);
}

/** PURE (#1559): where placed `row` stands clear of the Library's door (libraryDoorClearX on its plat's span), wanted at `x`. */
export function libraryRowClearX(decor, row, x = row?.x, prefer = 'near') {
  if (!row || row.slot === 'rug' || row.slot === 'ceiling' || row.on != null) return x;
  const half = Math.ceil((furnitureSize(row.classTsid, row.upgradeId).w || 0) / 2);
  const span = placementSpan(decor, row.classTsid, row.plat || null);
  return libraryDoorClearX(x, half, interiorWidth(decor) || LIBRARY_ROOM.width, prefer, span);
}

/**
 * PURE: the reading room's furniture kept off its way out: a floor piece standing on the door is moved past
 * it (to the right while it fits there: libraryRowClearX), what rides on it with it. Changes `decor.placed`
 * in place (rows copied) and answers how many pieces moved.
 */
export function libraryClearOfDoor(decor) {
  if (!decor || !Array.isArray(decor.placed)) return 0;
  decor.placed = decor.placed.map((row) => ({ ...row }));
  let moved = 0;
  for (const row of decor.placed) {
    const x = libraryRowClearX(decor, row, row.x, 'right');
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
