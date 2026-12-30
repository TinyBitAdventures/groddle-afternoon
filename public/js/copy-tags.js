/**
 * A copy's own words on the way between players (2026-11-04): a Cubimal's name, a Draught of Giant
 * Amicability's Giant, a Still's hopper and Hooch, a lit pumpkin's phrases, a Teleportation Script's
 * destination. js/tools.js keeps them
 * beside each copy (row.tags, classes with `tag` naming the kind); online they ride with the copy as
 * "t" wherever its wear rides as "r" (gifts, trades, auctions, mail, shared ground drops).
 *
 * What one may hold, by kind. The same rules run three times, and each must give the same answer:
 * here (the game that receives a copy checks it again), the realtime server's copytags.go and the
 * site's src/CopyTags.php, both reading them from the tables the game builds
 * (tools/build-realtime-trade.mjs "tags", tools/build-economy.mjs "tags"):
 *  - name: the characters a Cubimal name keeps (npc_cubimal_chick.js onInputBoxResponse 41 keeps
 *    letters, digits and spaces; the word filter's grawlix symbols are kept too), then at most
 *    `max` of them, then the word filter, trimmed. ASCII only, so every language cuts it alike.
 *    A figure that has won a battle (G40, js/cubimal-battle.js) keeps { name, level, xp } (its
 *    instance props level and xp, npc_cubimal_chick.js 30-31): the name as above ('' for none),
 *    level a whole number from 1 to `levelMax`, xp from 0 to `xpMax`; at level 1 with no xp it is
 *    just the name again.
 *  - phrases: a list of at most `max` (lit_pumpkin_base teach: three phrases); each one line, no
 *    control characters or angle brackets, at most `len` characters (code points), the word filter,
 *    trimmed; empty ones dropped.
 *  - giant: one of the Giants a Draught can favour (potion_favor.js config.giants).
 *  - still: { hopper, hooch, workingSince } whole numbers, hopper at most `hopper` (the Hoocher
 *    cards' ceiling), hooch at most `hooch` (still.js max), workingSince a time no later than now.
 *  - script: a Teleportation Script's { tsid, x, y, label, hubId, hubName, imbued }
 *    (teleportation_script.js 298-319 destination, is_imbued): tsid and hubId letters, digits, _ and
 *    -, at most `id`; x and y whole numbers within `coord` (null when not known); label and hubName as
 *    one phrase of `len`; imbued true or false; note (I803), the writer's words, one phrase of `note`
 *    characters, left out when there are none. No tsid is no words.
 *  - plop: a Piggy Plop's seeds { seed, n } (plop.js instanceProps seed_class, seed_count; npc_animal
 *    doPlop 1315-1350): seed one of the crop seed classes (`seeds`, js/animal-husbandry.js
 *    PIGGY_CROP_SEEDS), n a whole number from 1 to `max` (doPlop's randInt(2, 7)). G605: a shared
 *    Plop takes its seeds along (groddle-afternoon-server objects_pigs_plops.go). The Plop is not a
 *    tool: COPY_TAG_CLASSES names it.
 *  - note: a Note's words (note.js contents, title, last_editor; stackmax 1, R63). In the save, on the
 *    ground, in a cabinet and in a Moving Box a copy keeps them as js/street-furniture.js noteWords
 *    (#891). Handed to another player (a trade, a letter, an auction; a gift's note goes as its own
 *    "note", js/gifts.js) they travel as Glitch moved the item itself, words and all (note.js
 *    228-260), in two shapes, as on the shared ground (js/ground-notes.js):
 *      the giver sends  { title, body, author }   author: the writer the note names, 0 for the giver
 *      the other gets   { title, body, author: { id, name } | null, remake? }
 *    The first is what the shared vectors check: title and body cleaned as a note's (no control
 *    characters, line breaks only in the body, at most `title` and `body`
 *    characters; the server's gifts.go cleanNoteText, the site's LedgerGift::text) and through the
 *    word filter, as they go to another player (drops_notes.go); a blank note is no words. The
 *    server (trade.go, the giver's writer) or the site (LedgerMail, LedgerAuction: GroundNotes'
 *    writer) names who wrote it; the game that gets it keeps them as noteWords (noteArrivedWords).
 *  - book (lane hallbooks1203, ours): a Book bound from written notes (js/books.js) keeps its title and
 *    pages, each a note's words and writer, as the pack keeps a note's: { key?, from?, title, pages: [{ title,
 *    body, by, name?, copiedBy?, copierName? }], boundAt?, cover? }, by 'player' (yours), 'player:<id>' (another's,
 *    with their name) or '' (nobody's), copiedBy as by on a page bound from a copied note or copied with its
 *    Book (its copier), key the site's record of its words, from the record of the Book it was copied from.
 *    cleanBookStore cleans that whole shape where a copy is kept (BOOK_RULES its limits; cover, I428, one of
 *    BOOK_COVERS, kept only when it is not blue; pic, I428, the item pictured on it: cleanBookPic).
 *    Between players (Austin 2026-12-12: "expand books to work everywhere like normal items", reversing
 *    #1201 #1207) a Book travels as its key alone: { key, cover?, pic? } (cleanBookTravel), the one carried form
 *    on every path (a drop on shared ground, a house or Tower floor, a gift, a trade, a letter, an auction,
 *    a box sale, a visitor's view of a shelf). Its words wait at the site under that key
 *    (groddle-afternoon-site src/Books.php, the Bookcase's table), checked once, page writers and all,
 *    when the Book was published (js/book-travel.js); the game that gets it reads them from there
 *    (bookFromSite). The server and the site clean a Book's "t" to that form (copytags.go, CopyTags.php:
 *    a key and a cover colour, any pages dropped), so a path can never drop a page or a writer on the way
 *    (R63), and no player's game can hand another made-up words. Here a Book with a key leaves as that
 *    form too (8 KB is the most one realtime frame takes, groddle-afternoon-server main.go maxFrame, and a
 *    Book's words are up to 16 KB); a Book with none keeps its whole words (solo, where every Book has
 *    none: the Butler's stock or a Gift Box gives it back whole). Online a Book with no key never leaves:
 *    the paths say js/kept-with-you.js BOOK_WAIT until the site has kept it. key: 16 lowercase hex.
 *    No key is no words between players.
 *  - card (R63, 2026-12-13): a Glitchmas Card's words (glitchmas_card.js: which_poem 25-30 and onCreate
 *    272-285 pick one of four poems per card; Sign 157-193 makes the signer its last_editor, who alone may
 *    then change its title and body, onInputBoxResponse 287-306, at most 150 and 1000 characters; Read
 *    195-230 shows them through utils.filter_chat, "Signed by" the signer, readNote 340-366). A copy keeps
 *    { poem } unsigned, and signed { poem, title, body, by, name?, at?, key? } (by 'player' yours,
 *    'player:<id>' another's, with name; at the signing time in ms; js/glitchmas-cards.js). Between players
 *    it travels as { poem, key? } alone: a signed card's words wait at the site under its key
 *    (groddle-afternoon-site src/GlitchmasCards.php), kept with the signer the site saw sign it, so no
 *    path can drop the words or the signer and no player's game can sign for another (as a Book's key).
 *    poem a whole number below `poems`; key 16 lowercase hex. A signed card here keeps its whole words
 *    when it has no key (solo, or online the moment before the site keeps them).
 *  - line (R63, 2026-12-13): a Glitchmas Cracker joke's or fun fact's own words, { i } its place in the
 *    class's fixed list (glitchmas_cracker_joke.js and _factoid.js onCreate 212-226: choose_one, kept on
 *    the item), a whole number below `max` (the longer list); the game reads the words from its list.
 *  - pole (#1861): a Note Pole's look, { size, pole, sign, flip? } (note_pole.js instanceProps 25-38, kept on
 *    the item in the pack as on the ground, and the way it faces, flip 90-122): each one of its own list
 *    (instancePropsChoices), anything else its first, the look a new pole has; flip only when true. The look
 *    a new pole has is no words, so plain poles stay alike.
 * Anything else, or an empty result, is no words (null): the copy arrives with none, as before.
 */
import { SYMBOLS, filterText } from './word-filter.js?v=bbb92ee0';
import { decodeEntities } from './html-text.js?v=4835aba1';
import { OBJECT_NAME_ALLOWED, OBJECT_NAME_NEEDS } from './object-names.js?v=7bf96d88';
import { BOOK_PICTURES } from './book-pictures-data.js?v=00000000';

export const COPY_TAG_RULES = Object.freeze({
  name: Object.freeze({ max: 32, levelMax: 99, xpMax: 1000000000 }),
  phrases: Object.freeze({ max: 3, len: 150 }),
  giant: Object.freeze({ giants: Object.freeze(['alph', 'cosma', 'friendly', 'grendaline', 'humbaba', 'lem', 'mab', 'pot', 'spriggan', 'ti', 'zille']) }),
  still: Object.freeze({ hopper: 600, hooch: 50 }),
  // note: TeleportationScriptDialog.as 42 NOTE_MAX_CHARS.
  script: Object.freeze({ id: 32, len: 80, coord: 1000000, note: 180 }),
  // note.js 246-247 (js/street-furniture.js NOTE_LIMITS); name: the writer's name as it arrives.
  note: Object.freeze({ title: 150, body: 1000, name: 64 }),
  // A Book between players: its site key, cover colour and cover picture (see `book` above; BOOK_COVERS, cleanBookPic).
  book: Object.freeze({ covers: Object.freeze(['blue', 'burgundy', 'forest', 'navy', 'ochre', 'plum', 'teal', 'cream', 'chestnut']), pics: BOOK_PICTURES }),
  // glitchmas_card.js: four poems (include/glitchmas_2011.js getPoemChoices), a title and a body as a note's (300-301).
  card: Object.freeze({ poems: 4, title: 150, body: 1000, name: 64 }),
  // The longer of the two cracker lists (include/glitchmas_2011.js getJokes 14, getFactoids 30).
  line: Object.freeze({ max: 30 }),
  // note_pole.js instancePropsChoices 33-38, each list's first the look of a new pole (initInstanceProps 25-31).
  pole: Object.freeze({
    sizes: Object.freeze(['Tall', 'Medium', 'Short']),
    poles: Object.freeze(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']),
    signs: Object.freeze(['1', '2', '3', '4', '5', '6', '7', '8', '9']),
  }),
  plop: Object.freeze({
    seeds: Object.freeze([
      'herb_seed_gandlevery',
      'herb_seed_hairball_flower',
      'herb_seed_purple_flower',
      'herb_seed_rookswort',
      'herb_seed_rubeweed',
      'herb_seed_silvertongue',
      'herb_seed_yellow_crumb_flower',
      'seed_broccoli',
      'seed_cabbage',
      'seed_carrot',
      'seed_corn',
      'seed_cucumber',
      'seed_onion',
      'seed_parsnip',
      'seed_potato',
      'seed_pumpkin',
      'seed_rice',
      'seed_spinach',
      'seed_tomato',
      'seed_zucchini',
    ]),
    max: 7,
  }),
});

/** A Book's limits (js/books.js): its title, its pages, and each page as a note's (note.js 246-247). */
export const BOOK_RULES = Object.freeze({ title: 64, pages: 10, pageTitle: 150, body: 1000, name: 64 });

/**
 * A Book's cover colours (I428, #1182, Austin 2026-12-11): Tiny Speck's own blue book
 * (k04_book_01_blue) and eight more repainted from it at build time (tools/book-art/build.mjs), the
 * shelf books of the hall library's brief (art job 27, picture D). The first is the default: a Book
 * with no `cover` (every Book bound before covers) is blue, and a blue one keeps none.
 */
export const BOOK_COVERS = COPY_TAG_RULES.book.covers;
export const BOOK_COVER_DEFAULT = BOOK_COVERS[0];

/** A cover colour as a Book keeps it: one of BOOK_COVERS, else the default (blue). */
export function cleanBookCover(value) {
  return typeof value === 'string' && BOOK_COVERS.includes(value) ? value : BOOK_COVER_DEFAULT;
}

/**
 * I428: the picture on a Book's cover, an item's class id and nothing else: one the Encyclopedia shows
 * (js/book-pictures-data.js), so never a file or an address. '' for none, and for anything not on the list.
 */
export function cleanBookPic(value, pics = COPY_TAG_RULES.book.pics) {
  return typeof value === 'string' && pics.includes(value) ? value : '';
}

/**
 * The most JSON text one copy's words take where they are kept (the save, a stack on the ground, a
 * cabinet slot, a Moving Box row). A written note is the longest: a 150 character title and a 1000
 * character body, with the street's own words beside them on a note picked up from a street, each
 * maybe twice as long once escaped (js/street-furniture.js NOTE_LIMITS, noteWords). A Book holds up to
 * ten notes' words (BOOK_RULES), and js/books.js bindBook refuses one whose words would not fit here.
 * Every other kind is far smaller and its rules above cut it first.
 */
export const COPY_TAG_JSON_MAX = 16000;

/** Classes that keep words but are not tools (js/tools.js copyTagKind reads these after the tool catalog). */
export const COPY_TAG_CLASSES = Object.freeze({ plop: 'plop' });

/** Spaces off both ends (only the ASCII space: tabs and line breaks are spaces by then; other languages trim alike). */
const trimSpaces = (s) => s.replace(/^ +| +$/g, '');

const GRAWLIX_KEEP = new Set(SYMBOLS);

function cleanNameText(value, rules) {
  if (typeof value !== 'string') return '';
  const nfc = value.normalize('NFC').replace(/[\u2018\u2019]/g, "'");
  let s = '';
  let inSpace = true;
  for (const c of nfc) {
    if (/\s/u.test(c)) {
      if (!inSpace) {
        s += ' ';
        inSpace = true;
      }
      continue;
    }
    if (OBJECT_NAME_ALLOWED.test(c) || GRAWLIX_KEEP.has(c)) {
      s += c;
      inSpace = false;
    }
  }
  const collapsed = trimSpaces(s);
  const chars = [...collapsed];
  const capped = trimSpaces(chars.length > rules.max ? chars.slice(0, rules.max).join('') : collapsed);
  const out = trimSpaces(filterText(capped));
  return OBJECT_NAME_NEEDS.test(out) || out.includes('#') ? out : '';
}

function cleanName(value, rules) {
  if (typeof value === 'string') return cleanNameText(value, rules) || null;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const name = cleanNameText(value.name, rules);
  const level = Math.max(1, whole(value.level, rules.levelMax));
  const xp = whole(value.xp, rules.xpMax);
  if (level <= 1 && xp <= 0) return name || null;
  return { name, level, xp };
}

/** One phrase: one line, no control characters, angle brackets or U+FFFD, `len` code points at most. */
export function cleanPhrase(value, len) {
  if (typeof value !== 'string') return '';
  let s = '';
  for (const c of value) {
    const code = c.codePointAt(0);
    if (c === '<' || c === '>' || code === 0xfffd || (code >= 0xd800 && code <= 0xdfff)) continue;
    if (c === '\n' || c === '\r' || c === '\t') {
      s += ' ';
      continue;
    }
    if (code < 0x20 || (code >= 0x7f && code < 0xa0) || code === 0x2028 || code === 0x2029) continue;
    s += c;
  }
  return trimSpaces(filterText(Array.from(trimSpaces(s)).slice(0, len).join('')));
}

function cleanPhrases(value, rules) {
  if (!Array.isArray(value)) return null;
  const out = [];
  for (const p of value.slice(0, rules.max)) {
    const s = cleanPhrase(p, rules.len);
    if (s) out.push(s);
  }
  return out.length ? out : null;
}

/** A JSON number as a whole number from 0 to max (anything else, a numeric string too, is 0). */
const whole = (v, max) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(max, Math.floor(v)) : 0);

function cleanStill(value, rules, now) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const hopper = whole(value.hopper, rules.hopper);
  const hooch = whole(value.hooch, rules.hooch);
  const workingSince = whole(value.workingSince, Math.floor(now));
  if (!hopper && !hooch && !workingSince) return null;
  return { hopper, hooch, workingSince };
}

const SCRIPT_ID = /^[A-Za-z0-9_-]+$/;

/** A JSON number as a whole number within max, toward zero (anything else, a numeric string too, is null). */
function coord(v, max) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return Math.max(-max, Math.min(max, Math.trunc(v))) + 0;
}

function scriptId(v, max) {
  return typeof v === 'string' && v.length <= max && SCRIPT_ID.test(v) ? v : '';
}

function cleanScript(value, rules) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const tsid = scriptId(value.tsid, rules.id);
  if (!tsid) return null;
  return {
    tsid,
    x: coord(value.x, rules.coord),
    y: coord(value.y, rules.coord),
    label: cleanPhrase(value.label, rules.len),
    hubId: scriptId(value.hubId, rules.id),
    hubName: cleanPhrase(value.hubName, rules.len),
    imbued: value.imbued === true,
    // I803: what its writer put on it, one line of words like the others; none, no key.
    ...(cleanPhrase(value.note, rules.note) ? { note: cleanPhrase(value.note, rules.note) } : {}),
  };
}

function cleanPlop(value, rules) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (typeof value.seed !== 'string' || !rules.seeds.includes(value.seed)) return null;
  const n = whole(value.n, rules.max);
  return n >= 1 ? { seed: value.seed, n } : null;
}

/** A copy's words of `kind`, as they may travel (null: none). `now` in ms. */
export function cleanCopyTagOf(kind, value, { now = Date.now(), rules = COPY_TAG_RULES } = {}) {
  if (value == null) return null;
  switch (kind) {
    case 'name': return cleanName(value, rules.name);
    case 'phrases': return cleanPhrases(value, rules.phrases);
    case 'giant': return typeof value === 'string' && rules.giant.giants.includes(value) ? value : null;
    case 'still': return cleanStill(value, rules.still, now);
    case 'script': return cleanScript(value, rules.script);
    case 'plop': return cleanPlop(value, rules.plop);
    case 'note': return cleanNote(value, rules.note);
    case 'book': return cleanBookTravel(value, rules.book) || cleanBookStore(value);
    case 'card': return cleanCardTravel(value, rules.card) || cleanCardStore(value, rules.card);
    case 'line': return cleanLine(value, rules.line);
    case 'pole': return cleanPole(value, rules.pole);
    default: return null;
  }
}

// —— A note's words between players (R63, see `note` above) ——

/** A JSON number as a writer's id (a whole number above 0), else 0. */
const writerId = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1e15 && v === Math.trunc(v) ? v : 0);

/** A carried note's other writer ("player:<id>", as boards and gifts carry it). */
const OTHER_WRITER = /^player:(\d{1,15})$/;

/**
 * A note's title or body as the server's gifts.go cleanNoteText cleans it: no invalid characters,
 * control characters, < and > as written ("I <3 visitors": a note is drawn as text, never HTML), a
 * line break kept only in the body, other spaces one space, trimmed, at most n characters (code points), trimmed again.
 */
export function cleanNoteText(value, n, lines) {
  if (typeof value !== 'string') return '';
  let s = '';
  for (const c of value) {
    const code = c.codePointAt(0);
    if (code >= 0xd800 && code <= 0xdfff) continue;
    if (c === '\n' && lines) s += '\n';
    else if (c === '\r' || c === '\t' || code === 0x85 || /\s/u.test(c)) s += ' ';
    else if (code < 0x20 || (code >= 0x7f && code < 0xa0)) continue;
    else s += c;
  }
  const out = s.trim();
  const cps = Array.from(out);
  return cps.length > n ? cps.slice(0, n).join('').trim() : out;
}

/** A note's title and body as they go to another player: cleaned, then the word filter. */
function noteText(title, body, rules) {
  return { title: filterText(cleanNoteText(title, rules.title, false)), body: filterText(cleanNoteText(body, rules.body, true)) };
}

/** Words as a pack copy keeps them (js/street-furniture.js noteWords), not as they travel. */
function isPackWords(v) {
  return !Object.hasOwn(v, 'author') && ['lastEditor', 'initialTitle', 'initialText', 'remakeText', 'authorName', 'lastEdited', 'id'].some((k) => Object.hasOwn(v, k));
}

/** Words as the other player gets them (the server's or the site's): the writer named, or none. */
function isArrivedWords(v) {
  return v.remake === true || (Object.hasOwn(v, 'author') && (v.author === null || typeof v.author === 'object'));
}

function cleanNote(value, rules) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (isArrivedWords(value)) {
    const { title, body } = noteText(value.title, value.body, rules);
    if (!title && !body) return null;
    if (value.remake === true) return { title, body, author: null, remake: true };
    const id = writerId(value.author?.id);
    return { title, body, author: id ? { id, name: cleanNoteText(value.author.name, rules.name, false) || 'Someone' } : null };
  }
  let title = value.title;
  let body = value.body;
  let author = writerId(value.author);
  if (isPackWords(value)) {
    // As the note reads (js/street-furniture.js noteContent): a street note's own words win; an
    // untitled one stays untitled. The writer, when it is another player ("player" is the giver).
    title = value.initialTitle || value.title;
    body = typeof value.initialText === 'string' && value.initialText ? decodeEntities(value.initialText.replace(/\\n/g, '\n')) : value.body;
    const m = OTHER_WRITER.exec(String(value.lastEditor || ''));
    author = m ? writerId(Number(m[1])) : 0;
  }
  const words = noteText(title, body, rules);
  return words.title || words.body ? { ...words, author } : null;
}

// —— A Book's words (lane hallbooks1203, see `book` above) ——

const BOOK_BY = /^player(:\d{1,15})?$/;
const BOOK_KEY = /^[0-9a-f]{16}$/;

/** One page of a Book as its copy keeps it, or null when it has no words. */
function cleanBookPage(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const title = filterText(cleanNoteText(value.title, BOOK_RULES.pageTitle, false));
  const body = filterText(cleanNoteText(value.body, BOOK_RULES.body, true));
  if (!title && !body) return null;
  const by = typeof value.by === 'string' && BOOK_BY.test(value.by) ? value.by : '';
  const page = { title, body, by };
  if (by.startsWith('player:')) page.name = cleanNoteText(value.name, BOOK_RULES.name, false) || 'Someone';
  // A page bound from a copied note keeps its copied mark (callfixes, Austin 2026-12-11): who copied it,
  // as the note kept it (js/street-furniture.js copiedBy, copierName), so unbound it is still a copy.
  const copiedBy = typeof value.copiedBy === 'string' && BOOK_BY.test(value.copiedBy) ? value.copiedBy : '';
  if (copiedBy) {
    page.copiedBy = copiedBy;
    if (copiedBy.startsWith('player:')) page.copierName = cleanNoteText(value.copierName, BOOK_RULES.name, false) || 'Someone';
  }
  return page;
}

/** A Book's words as its copy keeps them (`book` above), or null when no page has words. */
export function cleanBookStore(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.pages)) return null;
  const pages = value.pages.slice(0, BOOK_RULES.pages).map(cleanBookPage).filter(Boolean);
  if (!pages.length) return null;
  const out = { title: filterText(cleanNoteText(value.title, BOOK_RULES.title, false)) || pages[0].title.slice(0, BOOK_RULES.title), pages };
  if (typeof value.key === 'string' && BOOK_KEY.test(value.key)) out.key = value.key;
  // The record of the Book this one was copied from (Copy, I429): the site checks a copy's writers against it.
  if (typeof value.from === 'string' && BOOK_KEY.test(value.from) && value.from !== out.key) out.from = value.from;
  if (typeof value.boundAt === 'number' && Number.isFinite(value.boundAt) && value.boundAt > 0) out.boundAt = Math.floor(value.boundAt);
  // I428: the cover colour, kept only when it is not the default blue (so older Books' words are unchanged).
  const cover = cleanBookCover(value.cover);
  if (cover !== BOOK_COVER_DEFAULT) out.cover = cover;
  const pic = cleanBookPic(value.pic);
  if (pic) out.pic = pic;
  return out;
}

/**
 * A Book as it travels between players (`book` above): { key, cover?, pic? }, from its whole words or from
 * the carried form itself; null without a key (a Book the site has not kept yet carries no words).
 */
export function cleanBookTravel(value, rules = COPY_TAG_RULES.book) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (typeof value.key !== 'string' || !BOOK_KEY.test(value.key)) return null;
  const out = { key: value.key };
  const covers = rules?.covers || BOOK_COVERS;
  if (typeof value.cover === 'string' && covers.includes(value.cover) && value.cover !== covers[0]) out.cover = value.cover;
  const pic = cleanBookPic(value.pic, rules?.pics || BOOK_PICTURES);
  if (pic) out.pic = pic;
  return out;
}

/** Whether a Book copy's words are only the carried form (a key, no pages yet): its words wait at the site. */
export function bookAwaitsWords(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value.pages) && typeof value.key === 'string' && BOOK_KEY.test(value.key));
}

// —— A Glitchmas Card's and a cracker line's words (R63, see `card` and `line` above) ——

const CARD_BY = /^player(:\d{1,15})?$/;

/** A JSON number as a whole number from 0 below n, else -1. */
const below = (v, n) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < n ? v : -1);

/** A card as it travels between players: { poem, key? }; null when it has no poem. */
export function cleanCardTravel(value, rules = COPY_TAG_RULES.card) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const poem = below(value.poem, rules.poems);
  if (poem < 0) return null;
  if (typeof value.key === 'string' && BOOK_KEY.test(value.key)) return { poem, key: value.key };
  // A signed card with no key yet has no carried form: its words are not ready to travel.
  return typeof value.by === 'string' && value.by ? null : { poem };
}

/** A signed card's words as its copy keeps them (no key yet: solo, or before the site keeps them), else null. */
export function cleanCardStore(value, rules = COPY_TAG_RULES.card) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const poem = below(value.poem, rules.poems);
  if (poem < 0 || typeof value.by !== 'string' || !CARD_BY.test(value.by)) return null;
  const out = {
    poem,
    title: filterText(cleanNoteText(value.title, rules.title, false)),
    body: filterText(cleanNoteText(value.body, rules.body, true)),
    by: value.by,
  };
  if (value.by.startsWith('player:')) out.name = cleanNoteText(value.name, rules.name, false) || 'Someone';
  if (typeof value.at === 'number' && Number.isFinite(value.at) && value.at > 0) out.at = Math.floor(value.at);
  if (typeof value.key === 'string' && BOOK_KEY.test(value.key)) out.key = value.key;
  return out;
}

/** Whether a card copy is only its carried form with a key (signed elsewhere): its words wait at the site. */
export function cardAwaitsWords(value) {
  return Boolean(value && typeof value === 'object' && typeof value.by !== 'string' && typeof value.key === 'string' && BOOK_KEY.test(value.key));
}

function cleanLine(value, rules) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const i = below(value.i, rules.max);
  return i < 0 ? null : { i };
}

/** A Note Pole's look (`pole` above), or null for the look a new one has. */
function cleanPole(value, rules) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const one = (list, v) => (typeof v === 'string' && list.includes(v) ? v : list[0]);
  const size = one(rules.sizes, value.size);
  const pole = one(rules.poles, value.pole);
  const sign = one(rules.signs, value.sign);
  const flip = value.flip === true;
  if (!flip && size === rules.sizes[0] && pole === rules.poles[0] && sign === rules.signs[0]) return null;
  return { size, pole, sign, ...(flip ? { flip } : {}) };
}

/** What tells a pole with a look apart (ours): only what is not a new pole's, "Short · Pole 3 · Flipped"; '' for none. */
export function poleLookText(value) {
  const t = cleanPole(value, COPY_TAG_RULES.pole);
  if (!t) return '';
  const { sizes, poles, signs } = COPY_TAG_RULES.pole;
  return [t.size !== sizes[0] && t.size, t.pole !== poles[0] && `Pole ${t.pole}`, t.sign !== signs[0] && `Sign ${t.sign}`, t.flip && 'Flipped'].filter(Boolean).join(' · ');
}

/** This character's id online (js/realtime-client.js on hello), so a note of yours that comes back is yours. */
let selfId = 0;

export function setCopyTagSelf(id) {
  selfId = writerId(Number(id));
}

/**
 * A note's words that arrived (a trade, a letter, an auction) as a pack copy keeps them (noteWords):
 * the writer another player ("player:<id>" and their name), you ("player"), nobody, or the remake's
 * street words. Null when they are no words.
 */
export function noteArrivedWords(value, me = selfId) {
  const t = cleanCopyTagOf('note', value);
  if (!t) return null;
  const pick = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v));
  if (t.remake) return pick({ initialTitle: t.title, initialText: t.body, remakeText: true });
  const id = writerId(t.author?.id);
  if (!id) return pick({ title: t.title, body: t.body });
  if (me > 0 && id === me) return pick({ title: t.title, body: t.body, lastEditor: 'player' });
  return pick({ title: t.title, body: t.body, lastEditor: `player:${id}`, authorName: t.author.name });
}

/** A copy's words as they arrive from another player, as the pack keeps them (a note's become noteWords). */
export function arrivedCopyTagOf(kind, value, opts = {}) {
  return kind === 'note' ? noteArrivedWords(value) : cleanCopyTagOf(kind, value, opts);
}

/** The title a note's words go by (note.js getLabel 209-218), in any of their shapes; '' for none. */
export function noteTitleOf(t) {
  if (!t || typeof t !== 'object' || Array.isArray(t)) return '';
  return String(t.initialTitle || t.title || '').trim();
}
