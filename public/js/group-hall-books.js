/**
 * A Group Hall's Bookcase and charter wall (lane hallbooks1203, idea I270): where they stand on each
 * hall's street, their art, and the words and rows their windows show. Pure (no Pixi, no DOM);
 * features/hall-books-feature.js draws them and runs their verbs, and the site keeps what is in them
 * (groddle-afternoon-site src/HallLibrary.php).
 *
 * Players running clubs (a revived "university", a "historical society") asked for a hall where they
 * can publish little papers again, keep a reading room, give their members titles and keep a list of
 * their members' publications. All of it is ours (inventions: hall-books, hall-charter): Glitch's halls
 * held a Community Machine Room and nothing like this (GameServerJS quests/quest.js 188, 1831-1863).
 * What it borrows:
 * - The Bookcase is Tiny Speck's own Bookcase furniture (furniture_bookcase, glitch-items CC0, the
 *   shipped assets/sprites/furniture/furniture_bookcase), with Books shelved on it drawn from the Book's
 *   icon (js/books.js BOOK_ART).
 * - The charter wall is Tiny Speck's wide blank wooden sign (the sign_blank_wide_g1 deco, CC0
 *   tinyspeck/glitch-locations), with the group's name lettered on it.
 * - A member's title echoes a Glitch group's levels, each with the name its administrators gave it
 *   ("label_single", groups/group.js 46-58): here one short title a member, given by an administrator.
 *
 * Both stand on the hall's own street (js/group-hall-street.js HALL_STREET_JOBS), only on halls whose
 * street is open (js/group-hall-lot.js OPEN_HALL_STREETS), beside the hut, clear of its ladder.
 */

import { BOOK_ART, bookCover, bookPic } from './books.js?v=36d137e2';
import { HALL_STREET_JOBS, hallStreetJob } from './group-hall-street.js?v=22ed396c';
import { hallStreetOpen } from './group-hall-lot.js?v=69600f67';

export const BOOKCASE_CLASS = 'hall_bookcase';
export const CHARTER_CLASS = 'hall_charter_wall';

/** Tiny Speck's Bookcase (furniture_bookcase, 149 x 159 at 1x; the 3x file beside it). */
export const BOOKCASE_ART = Object.freeze({ url: 'assets/sprites/furniture/furniture_bookcase@3x.webp', w: 149, h: 159 });

/**
 * Its three shelves (the art's boards, px from its bottom middle), where shelved Books are drawn:
 * y the middle of the board's top face (the 1x art's rows 138, 92 and 46 of 159), l..r the space between its sides.
 */
export const BOOKCASE_SHELVES = Object.freeze([
  Object.freeze({ y: -22, l: -58, r: 58 }),
  Object.freeze({ y: -67, l: -58, r: 58 }),
  Object.freeze({ y: -112, l: -58, r: 58 }),
]);

/** A shelved Book as drawn on a shelf: the Book's icon stood on its board, this wide. */
export const SHELF_BOOK_W = 22;

/**
 * The charter (ours, inventions group-hall-interior-art: Grok Bot's hall interior pack, 2026-12-07,
 * CC0 1.0, made for Groddle; tools/hall-art/build.py): a parchment in a carved frame on two short
 * legs, its title plate empty for the group's name. Its foot's middle at the origin; `board` the
 * plate's flat part between its nails (tools/hall-art/built.json hall_charter text, 1x px). Before
 * it, Tiny Speck's wide blank sign stood in (sign_blank_wide_g1).
 */
export const CHARTER_ART = Object.freeze({ url: 'assets/sprites/made/group-hall/hall_charter@3x.webp', w: 193, h: 260, scale: 1, board: Object.freeze({ x: -60, y: -238, w: 121, h: 30 }) });

/** The charter plate's lettering for a group's name: one line while it fits, smaller and on two past that. */
export function charterPlateStyle(name) {
  const n = String(name || '').length;
  if (n <= 14) return { fontSize: 13, wrap: false };
  if (n <= 20) return { fontSize: 11, wrap: false };
  return { fontSize: 10, wrap: true };
}

/** A member's title: one short line (groddle-afternoon-site HallLibrary::MEMBER_TITLE). */
export const CHARTER_TITLE_MAX = 24;

/**
 * Where each hall's pieces stand (world px on its street, x the middle, y near its floor; the feature
 * puts each foot on the floor there). Archimedes Acres's hut spans x -678..-122 (its ladder at
 * -215) on the middle tier; Doon Way's spans 452..1008, with tree trunks rooted at 300 and 1018.
 */
export const HALL_BOOK_PLACES = Object.freeze({
  // The Bookcases (where the Library's stage and Annex, up to 429 px since art job 31, go up) 24 px clear of the
  // mansion: #1432 relocated Archimedes Acres's off the sloping brown dirt cliff rim (x 440) onto the wide flat
  // grassy lower-right terrace (x 2480, y -55; 6 px spread across the 421 px footprint, clear of the shrine at
  // 1300, mystery seed at 1900, deciduous tree at 1971, garden at 880 and rocks on the lower-left); Doon Way's
  // between the mansion and the shrine (it stood at 1200, 155 px over).
  692: Object.freeze({ charter: Object.freeze({ x: -900, y: -258 }), bookcase: Object.freeze({ x: 2480, y: -55 }) }),
  // Doon Way's charter 20 px toward the hall (it stood at 120), 24 px clear of the request board.
  697: Object.freeze({ charter: Object.freeze({ x: 140, y: -81 }), bookcase: Object.freeze({ x: 1380, y: -37 }) }),
  // The halls laid from a template (js/group-hall-template.js): the places their template keeps clear either side of the building.
  ...Object.fromEntries(Object.entries(HALL_STREET_JOBS)
    .filter(([, row]) => row.layout?.charter && row.layout?.bookcase)
    .map(([job, row]) => [job, Object.freeze({ charter: row.layout.charter, bookcase: row.layout.bookcase })])),
});

export const HALL_BOOKS_TEXT = Object.freeze({
  bookcase: 'Bookcase',
  bookcaseOf: (group) => `${group}'s Bookcase`,
  gone: 'Someone else took that book out.',
  bookcaseSub: 'The hall\'s books, to read and to take out',
  charter: 'Charter',
  charterSub: (group) => `${group}'s charter`,
  browse: 'browse',
  read: 'read',
  solo: 'Group Halls are in the online game.',
  loading: 'Opening the bookcase...',
  failed: 'The bookcase can\'t be opened right now. Try again in a moment.',
  charterFailed: 'The charter can\'t be read right now. Try again in a moment.',
  // hallux: where binding happens (a written note's menu in the pack: books.js bindVerb).
  empty: "No books on the shelves yet. To make one, open a written note's menu in your pack and pick Bind into a book, then shelve it here.",
  shelve: 'Shelve a book',
  shelveNone: "You have no books to shelve. Open a written note's menu in your pack and pick Bind into a book first.",
  shelved: (title) => `You put ${title} on the shelf.`,
  took: (title) => `You took ${title} out.`,
  takeOut: 'Take out',
  full: 'The bookcase is full. Take a book out first.',
  pages: (n) => (n === 1 ? '1 page' : `${n} pages`),
  logShelved: (who, title) => `${who} shelved ${title}`,
  logTook: (who, title) => `${who} took out ${title}`,
  logHead: 'Lately',
  founded: (name, date) => (name ? `Founded by ${name} on ${date}` : `Founded on ${date}`),
  built: (date) => `Hall built on ${date}`,
  notBuilt: 'Hall built recently',
  upgradesHead: 'Upgrades',
  noUpgrades: 'No upgrades finished yet.',
  upgrade: (label, date) => (date ? `${label}, finished on ${date}` : label),
  membersHead: 'Members',
  admin: 'Administrator',
  noTitle: 'No title',
  noBooks: 'No books yet',
  wrote: 'Wrote',
  giveTitle: 'Give a title',
  titleSave: 'Save',
  titleSaved: (name, title) => (title ? `${name} is now ${title}.` : `${name} has no title now.`),
});

/** The hall job whose Bookcase and charter wall stand on this street ('' for none: not a hall, or not open). */
export function hallBooksJob(tsid) {
  const job = hallStreetJob(tsid);
  return job && hallStreetOpen(job) && HALL_BOOK_PLACES[job] && HALL_STREET_JOBS[job] ? job : '';
}

const MONTHS = Object.freeze(['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']);

/** A site time ("2026-11-26T12:30:00Z") as "26 November 2026" (UTC), '' when there is none. */
export function charterDate(iso) {
  const t = Date.parse(String(iso || ''));
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

const person = (p) => (p && Number(p.id) > 0 ? { id: Number(p.id), name: String(p.name || 'Someone') } : null);

/** "A, B and C" ('' for none). */
export function andList(names = []) {
  const n = names.filter(Boolean);
  if (n.length <= 1) return n[0] || '';
  return `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}

/** The bookcase as the site answers it (HallLibrary::library), cleaned for the window. */
export function libraryRows(data = {}) {
  const books = (Array.isArray(data.books) ? data.books : []).filter((b) => b && /^[0-9a-f]{16}$/.test(String(b.key))).map((b) => ({
    key: String(b.key),
    title: String(b.title || ''),
    by: andList((Array.isArray(b.authors) ? b.authors : []).map((a) => person(a)?.name)),
    pages: Math.max(0, Math.floor(Number(b.pages) || 0)),
    // #1385: short first-line blurb for the Card Catalog ('' when omitted by older payloads).
    blurb: String(b.blurb || '').trim(),
    // #1422: full page headings & bodies when requested with ?catalog=1 for Card Catalog search.
    pageTexts: Array.isArray(b.pageTexts) ? b.pageTexts.map((p) => ({ title: String(p?.title || ''), body: String(p?.body || '') })) : [],
    shelvedBy: person(b.shelvedBy),
    // I428: its cover colour (the site keeps it; blue when none).
    cover: bookCover(b.cover),
    // I428: and the item pictured on it, '' for none.
    pic: bookPic(b.pic),
    // Lane library408: its bay in the Library (the Bookcase's are the first; 1 when the site says none).
    bay: Number(b.bay) >= 1 && Number(b.bay) <= 3 ? Math.floor(Number(b.bay)) : 1,
  }));
  const log = (Array.isArray(data.log) ? data.log : []).map((l) => {
    const who = person(l?.who)?.name || 'Someone';
    const title = String(l?.title || '');
    return l?.what === 'took' ? HALL_BOOKS_TEXT.logTook(who, title) : HALL_BOOKS_TEXT.logShelved(who, title);
  });
  return {
    group: { id: Number(data.group?.id) || 0, name: String(data.group?.name || '') },
    admin: data.admin === true,
    officer: data.officer === true,
    capacity: Math.max(0, Math.floor(Number(data.capacity) || 0)),
    books,
    log,
  };
}

/** The charter wall as the site answers it (HallLibrary::charter), as the window's lines and rows. */
export function charterRows(data = {}) {
  const group = data.group || {};
  const founded = charterDate(group.founded);
  const built = charterDate(data.builtAt);
  const members = (Array.isArray(data.members) ? data.members : []).filter((m) => Number(m?.id) > 0).map((m) => {
    // #1453: defense-in-depth case-insensitive deduplication of charter books per member.
    const seenBooks = new Set();
    const books = [];
    for (const b of Array.isArray(m.books) ? m.books : []) {
      const title = String(b?.title || '').trim();
      if (!title) continue;
      const norm = title.toLowerCase();
      if (seenBooks.has(norm)) continue;
      seenBooks.add(norm);
      books.push(title);
    }
    return {
      id: Number(m.id),
      name: String(m.name || 'Someone'),
      admin: m.role === 'admin',
      title: String(m.title || ''),
      books,
    };
  });
  return {
    name: String(group.name || ''),
    founded: founded ? HALL_BOOKS_TEXT.founded(person(group.founder)?.name || '', founded) : '',
    built: built ? HALL_BOOKS_TEXT.built(built) : HALL_BOOKS_TEXT.notBuilt,
    upgrades: (Array.isArray(data.upgrades) ? data.upgrades : []).filter((u) => u?.label).map((u) => HALL_BOOKS_TEXT.upgrade(String(u.label), charterDate(u.at))),
    members,
    admin: data.admin === true,
    // Lane hallgoals: the Giant's Requests fulfilled (the site's HallGoals; '' while they are off).
    requests: Number.isFinite(Number(data.requests)) && data.requests !== null && data.requests !== undefined ? `Giant's Requests fulfilled: ${Math.max(0, Math.floor(Number(data.requests)))}` : '',
  };
}

/** A member's title as the site keeps it (HallLibrary::memberTitle, before its word filter): one short line. */
export function cleanMemberTitle(s) {
  return Array.from(String(s ?? '').replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim()).slice(0, CHARTER_TITLE_MAX).join('').trim();
}

/** Where `count` Books stand on the shelves (bottom shelf first, left to right): [{ x, y }] from the art's bottom middle. */
export function shelfSpots(count) {
  const out = [];
  for (const shelf of BOOKCASE_SHELVES) {
    for (let x = shelf.l + SHELF_BOOK_W / 2; x + SHELF_BOOK_W / 2 <= shelf.r && out.length < count; x += SHELF_BOOK_W + 2) out.push({ x, y: shelf.y });
  }
  return out;
}

/** The Book art a shelf shows (its icon). */
export const SHELF_BOOK_ART = BOOK_ART;
