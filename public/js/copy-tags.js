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
 *    one phrase of `len`; imbued true or false. No tsid is no words.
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
 *    characters or angle brackets, line breaks only in the body, at most `title` and `body`
 *    characters; the server's gifts.go cleanNoteText, the site's LedgerGift::text) and through the
 *    word filter, as they go to another player (drops_notes.go); a blank note is no words. The
 *    server (trade.go, the giver's writer) or the site (LedgerMail, LedgerAuction: GroundNotes'
 *    writer) names who wrote it; the game that gets it keeps them as noteWords (noteArrivedWords).
 *  - book (lane hallbooks1203, ours): a Book bound from written notes (js/books.js) keeps its title and
 *    pages, each a note's words and writer, as the pack keeps a note's: { key?, title, pages: [{ title,
 *    body, by, name?, copiedBy?, copierName? }], boundAt?, cover? }, by 'player' (yours), 'player:<id>' (another's, with their name) or ''
 *    (nobody's), copiedBy as by on a page bound from a copied note or copied with its Book (its copier), key the site's when it has been on a Group Hall's Bookcase. A Book is no tradeable class,
 *    so its words never travel between players as a copy's: it moves only whole (the pack, the ground, a
 *    cabinet, a bag, a Moving Box) and through the Bookcase, where the site keeps its words
 *    (groddle-afternoon-site src/HallLibrary.php). So `book` is not in COPY_TAG_RULES (the server and the
 *    site never clean one); BOOK_RULES are its limits. cover (I428) is one of BOOK_COVERS, kept only
 *    when it is not blue.
 * Anything else, or an empty result, is no words (null): the copy arrives with none, as before.
 */
import { SYMBOLS, filterText } from './word-filter.js?v=9a7a7ebb';
import { decodeEntities } from './html-text.js?v=6bbf4d1f';

export const COPY_TAG_RULES = Object.freeze({
  name: Object.freeze({ max: 32, levelMax: 99, xpMax: 1000000000 }),
  phrases: Object.freeze({ max: 3, len: 150 }),
  giant: Object.freeze({ giants: Object.freeze(['alph', 'cosma', 'friendly', 'grendaline', 'humbaba', 'lem', 'mab', 'pot', 'spriggan', 'ti', 'zille']) }),
  still: Object.freeze({ hopper: 600, hooch: 50 }),
  script: Object.freeze({ id: 32, len: 80, coord: 1000000 }),
  // note.js 246-247 (js/street-furniture.js NOTE_LIMITS); name: the writer's name as it arrives.
  note: Object.freeze({ title: 150, body: 1000, name: 64 }),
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
export const BOOK_COVERS = Object.freeze(['blue', 'burgundy', 'forest', 'navy', 'ochre', 'plum', 'teal', 'cream', 'chestnut']);
export const BOOK_COVER_DEFAULT = BOOK_COVERS[0];

/** A cover colour as a Book keeps it: one of BOOK_COVERS, else the default (blue). */
export function cleanBookCover(value) {
  return typeof value === 'string' && BOOK_COVERS.includes(value) ? value : BOOK_COVER_DEFAULT;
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

const NAME_KEEP = new Set(`abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ${SYMBOLS}`);

function cleanNameText(value, rules) {
  if (typeof value !== 'string') return '';
  let s = '';
  for (const c of value) if (NAME_KEEP.has(c)) s += c;
  return trimSpaces(filterText(s.slice(0, rules.max)));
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
    case 'book': return cleanBook(value);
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
 * control characters or angle brackets, a line break kept only in the body, other spaces one space,
 * trimmed, at most n characters (code points), trimmed again.
 */
export function cleanNoteText(value, n, lines) {
  if (typeof value !== 'string') return '';
  let s = '';
  for (const c of value) {
    const code = c.codePointAt(0);
    if (code >= 0xd800 && code <= 0xdfff) continue;
    if (c === '\n' && lines) s += '\n';
    else if (c === '\r' || c === '\t' || code === 0x85 || /\s/u.test(c)) s += ' ';
    else if (code < 0x20 || (code >= 0x7f && code < 0xa0) || c === '<' || c === '>') continue;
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
function cleanBook(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.pages)) return null;
  const pages = value.pages.slice(0, BOOK_RULES.pages).map(cleanBookPage).filter(Boolean);
  if (!pages.length) return null;
  const out = { title: filterText(cleanNoteText(value.title, BOOK_RULES.title, false)) || pages[0].title.slice(0, BOOK_RULES.title), pages };
  if (typeof value.key === 'string' && BOOK_KEY.test(value.key)) out.key = value.key;
  if (typeof value.boundAt === 'number' && Number.isFinite(value.boundAt) && value.boundAt > 0) out.boundAt = Math.floor(value.boundAt);
  // I428: the cover colour, kept only when it is not the default blue (so older Books' words are unchanged).
  const cover = cleanBookCover(value.cover);
  if (cover !== BOOK_COVER_DEFAULT) out.cover = cover;
  return out;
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
