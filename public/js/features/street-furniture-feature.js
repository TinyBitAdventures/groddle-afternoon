/**
 * Street furniture and the social web of Ur, solo-friendly (see
 * js/feature-host.js). Rules live in js/street-furniture.js (mailboxes, notes,
 * notice boards, Visiting Stones) and js/neighbours.js (neighbour homes).
 *
 * - Street Mailboxes (265 archived) open the same mail as the home Mailbox
 *   through engine.openMailbox(), with the per-player npc_mailbox.js states:
 *   has_mail (73-frame wobble) while you have unread mail, interact while the
 *   mail is open, all_done for two seconds after, then idle. No home needed.
 * - Notes (135 archived; 63 sit on the curated-empty Stoot memorial and stay
 *   unspawned) can be read, written on (Penpersonship + a working Quill, one
 *   Quill use) and picked up. Paper becomes a Note through the pack ("Write
 *   on"); each note keeps its own words on its copy (#891), so they go with it
 *   wherever it goes, and it can be read and written on in the pack and on the
 *   ground.
 * - Notice Boards (7 archived) hold up to 10 notes: view, read, take, add.
 *   In multiplayer a board is everyone's on the street (features/boards-mp-feature.js
 *   answers sharedBoard and friends; the realtime server and the site keep the notes),
 *   with Report on a note; solo keeps each board in the player's own save.
 * - Visiting Stones (199 archived): flip, visit, get visitors, stop random
 *   visitors, and the first-sighting VOG. "Visit" sends you to a neighbour's
 *   home street (js/features/neighbour-scene.js) with a door note, one small
 *   job, a mailbox to post a note in, and a stone home.
 *
 * Art: recovered CC0 OGA npc_mailbox (mailboxLeft) 97×146 sheets,
 * visiting_stone 101×155, note 45×14 world / 55×40 iconic, bag_notice_board
 * m0..m10 212×147, bag_gift_box(_wrapped) 56×49 / 52×49
 * (assets/sprites/street-furniture/, extracted to
 * opengameart/extracted_street_furniture).
 *
 * QA: ?autostart=1&fresh=1&mailboxdemo=street (&mailboxautoplay=open|close)
 *     ?autostart=1&fresh=1&notedemo=1 (&noteautoplay=read|write|board|paper)
 *     ?autostart=1&fresh=1&stonedemo=1&stoneautoplay=1 (=home|back|flip, =optin with &homedemo=owned,
 *       &stoneneighbour=dorrit|pemberton|juniper|hadwin|tamsin|fenwick,
 *       &neighbourspawn=house|chore to land beside the house or the chore)
 * Canvas data: furnitureRow, furnitureMailboxes, furnitureStones,
 * furnitureNotes, furnitureBoards, mailboxClip, notesCarried, boardPins,
 * stoneDir, stoneSeen, visitAllow, neighbourId, neighbourVisits,
 * neighbourChore, neighbourLetters, furnitureLast.
 */

import { asWritten } from '../html-text.js?v=4835aba1';
import { packPickupRefused, packPickupVerb } from '../pickup-room.js?v=ad95c0da';
import { createMailboxSprite, mailboxLoader, showMailboxClip } from '../mailbox-art.js?v=4544b4ef';
import { nearestSurfaceY } from '../walk-surface.js?v=a5f17b4c';
import { loadWildlifeCatalog, wildlifeCatalog } from '../wildlife.js?v=0603349a';
import { ITEM_CATALOG, addItem, countItem, ensureItem, removeItem } from '../inventory.js?v=f2b875a0';
import { canUseTool, copyForVerb, copyTags, setCopyTag, takeToolCopy, useToolCondition } from '../tools.js?v=0ee68ad3';
import { noteArrivedWords } from '../copy-tags.js?v=4037894c';
import { getGameDayKey } from '../game-day.js?v=7985047b';
import { runStreetTransition } from '../screen-fx.js?v=914105e4';
import { STREET_VISITS_SLOT, loadingCardDetails, recordStreetEntry, streetLoadingVisit } from '../exploration.js?v=cf3bf47f';
import {
  BOARD_ART,
  BOARD_CAPACITY,
  BOARD_CLASS,
  BOARD_TEXT,
  FURNITURE_GROUPS,
  MAILBOX_CLASS,
  MAILBOX_SHEETS,
  NOTE_ART,
  NOTE_CLASS,
  NOTE_ITEM,
  NOTE_LIMITS,
  NOTE_TEXT,
  PAPER_CLASS,
  PENMANSHIP_SKILL,
  QUILL_CLASS,
  STONE_ART,
  STONE_BUTLER_STANDIN,
  STONE_CLASS,
  STONE_TEXT,
  boardAddVerb,
  boardArtState,
  boardPinSeeds,
  boardSpotRow,
  stoneSpotRow,
  canOptIn,
  closeMailboxView,
  copyByline,
  copyNote,
  createMailboxView,
  editNote,
  fixedFurniturePoints,
  streetFurnitureSpots,
  furniturePlacementGroups,
  furnitureFor,
  insideStoneHitbox,
  mailboxClip,
  mailboxSubtitle,
  normalizeNote,
  noteContent,
  noteCopyVerb,
  noteFromWords,
  notePositions,
  noteReadVerb,
  noteView,
  noteWriteVerb,
  noteWords,
  openMailboxView,
  paperWriteVerb,
  pinNote,
  REMAKE_NOTE_BYLINE,
  REMAKE_NOTE_MARKER,
  isRemakeNote,
  reconcileCarried,
  refreshBoardPins,
  stoneVerbs,
  stoneVog,
  streetNoteSeeds,
  takePinnedNote,
  writePaperNote,
} from '../street-furniture.js?v=dd98b77c';
import {
  CHORES,
  NEIGHBOURS,
  NEIGHBOUR_ITEMS,
  NEIGHBOUR_SCENE,
  choreVerb,
  doChore,
  homeStreetLabel,
  isNeighbourSceneTsid,
  neighbourById,
  neighbourLayout,
  neighbourSceneTsid,
  normalizeNeighbourState,
  pickNeighbour,
  postNoteReply,
  postNoteVerb,
  recordVisit,
  visitorLetter,
} from '../neighbours.js?v=13f35acd';
import { buildNeighbourBackground, neighbourLoadingColors, neighbourPlatforms } from './neighbour-scene.js?v=cf5b433f';
import { homeMusicFile } from '../homes.js?v=42f864ac';
import { closeNoteView, noteViewOpen, openBoardView, openNotePicker, openNoteView, openReportView } from '../note-view.js?v=309ed2ae';
import { BOARD_MP_TEXT, boardByline } from '../boards-mp.js?v=5562deb4';
import { GROUND_NOTE_TEXT, groundNoteReportable } from '../ground-notes.js?v=1393e1f7';
import { textureFromUrl } from '../textures.js?v=fd83a729';
import { butlerApi } from './butler-feature.js?v=a98290ab';
import { neighboursMpApi } from './neighbours-mp-feature.js?v=e3d0d997';
import { itemZ } from '../item-bands.js?v=ef8603a4';
import { ownGroundRows } from '../ground-stacks.js?v=22792362';
import { MAIL_POST_SENDER } from '../mailbox.js?v=4d3ac590';
import { standOnFeet, anchorBottomCentre } from '../sprite-feet.js?v=c6e48011';
import { markStreetEntity } from '../street-render.js?v=d3379cff';

export const FURNITURE_FEATURE_ID = 'street-furniture';
const PLAYER_ID = 'player';
const DIR = 'assets/sprites/street-furniture/';
const GIFT_ART = Object.freeze({ wrapped: `${DIR}gift-box-wrapped.webp`, open: `${DIR}gift-box-open.webp` });
const DECO = 'assets/decos/groddle/';
/** Hechey Track, the street index default, if a visit somehow lost its way home. */
const DEFAULT_RETURN_TSID = 'GLI2V0UN7RD1T2J';

/** The first time a street mailbox opens, the post office explains itself. */
export const STREET_MAIL_WELCOME = Object.freeze({
  sender: MAIL_POST_SENDER,
  subject: 'Mail on every street',
  text: 'Every mailbox in Ur opens the same mail: yours. Write to a friend from any street, and collect your deliveries wherever you happen to be.',
});
/** HOMES2: online, what other players send waits for a mailbox (js/player-mail.js). */
export const STREET_MAIL_WELCOME_ONLINE = Object.freeze({
  sender: MAIL_POST_SENDER,
  subject: 'Mail on every street',
  text: 'Every mailbox in Ur opens the same mail: yours. Read and write letters anywhere, and when someone sends you things, open any mailbox like this one to collect them.',
});

const DEMO_NOTE = Object.freeze({
  title: 'Hello, traveller',
  text: 'If you can read this, somebody left it for you. Pick it up, pin it to a board, or write on it with a Quill.',
});

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let loader = null;
let generation = 0;
let mailboxes = []; // { sprite, target, clip }
let stones = []; // { sprite, target, index, dir }
let notes = []; // { sprite, target, index }
let boards = []; // { sprite, target, index }
let neighbourTargets = null; // targets on a neighbour's home street
let mailView = createMailboxView();
let carried = [];
let nextNoteId = 1;
let seenStone = false;
let welcomed = false;
let lettersSent = 0;
let nb = normalizeNeighbourState({});
let currentRow = null;
let lastAction = '';
let publishAt = 0;
let reconcileAt = 0;
let demoUsed = { mailbox: false, note: false, stone: false };
let timers = [];
let vogTimers = [];
/** QA autoplay steps outlive street changes (a visit swaps the street mid-run). */
let demoTimers = [];

function later(fn, ms) {
  const id = setTimeout(fn, ms);
  timers.push(id);
  return id;
}

function demoLater(fn, ms) {
  demoTimers.push(setTimeout(fn, ms));
}

function dayKey() {
  return getGameDayKey();
}

function homeInfo(engine) {
  const ctx = engine.homeContext?.() || {};
  return { owned: engine.homeOwned ? engine.homeOwned() : ctx.owned === true, inHome: ctx.inHome === true };
}

/**
 * Butler hand-off (items/bag_butler.js, visiting_stone.js, inc_visiting.js):
 * the opt-in needs an unboxed Butler and its reply names it; the VOG picks by
 * has_butler; drop-by visitors leave their gift and line with it. Stone QA
 * routes (stonedemo) skip the Butler check so they run without one.
 */
function hasButler(engine) {
  return butlerApi.owned() || Boolean(engine.param?.('stonedemo'));
}

function learned(engine) {
  return engine.learnedSkills || [];
}

function quillWorking(engine) {
  return countItem(engine.inv, QUILL_CLASS) > 0 && canUseTool(engine.toolState, QUILL_CLASS, 1).ok;
}

function penCtx(engine, extra = {}) {
  return {
    learned: learned(engine),
    quillWorking: quillWorking(engine),
    playerId: PLAYER_ID,
    nowS: Math.floor(Date.now() / 1000),
    ...extra,
  };
}

function slot(engine) {
  const s = engine.streetSlot(FURNITURE_FEATURE_ID);
  s.notes ||= null;
  s.boards ||= {};
  s.stoneDir ||= {};
  return s;
}

function ensureItems() {
  ensureItem(NOTE_CLASS, { ...NOTE_ITEM });
  if (!ITEM_CATALOG[PAPER_CLASS]) ensureItem(PAPER_CLASS, { label: 'Paper', baseCost: 2, stackMax: 250 });
  for (const [classTsid, meta] of Object.entries(NEIGHBOUR_ITEMS)) {
    if (!ITEM_CATALOG[classTsid]) ensureItem(classTsid, { ...meta });
  }
}

// ---------------------------------------------------------------------------
// Carried notes (paper.js / note.js in the pack)
// ---------------------------------------------------------------------------

/*
 * #891 (R63): each note in the pack keeps its own words on its copy (js/tools.js row.tags, kind
 * `note`), as Glitch kept title, contents and last_editor on the item (note.js 228-260). So every
 * move that carries a copy's words (a drop and a pickup, a cabinet, a bag, a Moving Box) carries a
 * note's too. Before, the words were a list beside the pack count: a note dropped lost them, and the
 * one picked up again was a blank note nobody wrote ("This is not your note.").
 *
 * `carried` is the pack's notes in pack order, read from the copies (syncCarried). The save keeps it
 * as well (the slice's `carried`): the site edits that list in a stored save when a gift or a board
 * pin or take is settled while the game was away (groddle-afternoon-site LedgerGift::apply,
 * LedgerBoard::apply), so on load the slice's list is the pack's notes and the copies take its words.
 * A save from before #891 kept only that list, so it loads the same way.
 */
let restoredFromSave = false;
let engineRef = null;

/** The words every note copy in the pack keeps, or null when this engine keeps none (tests' engines). */
function heldNoteWords(engine) {
  if (!engine?.toolState) return null;
  // None held: no row is made for them.
  return countItem(engine.inv, NOTE_CLASS) > 0 ? copyTags(engine.toolState, NOTE_CLASS) : [];
}

/** Write `carried` onto the note copies, one each in pack order. */
function writeCarried(engine) {
  if (!engine?.toolState) return;
  const held = countItem(engine.inv, NOTE_CLASS);
  carried.slice(0, held).forEach((n, i) => setCopyTag(engine.toolState, NOTE_CLASS, i, noteWords(n)));
}

function syncCarried(engine) {
  if (engine) engineRef = engine;
  const words = heldNoteWords(engine);
  if (!words) {
    const out = reconcileCarried(carried, countItem(engine?.inv || {}, NOTE_CLASS), nextNoteId);
    carried = out.notes;
    nextNoteId = out.nextId;
    return;
  }
  if (restoredFromSave) {
    // The saved list is the pack's notes (see above): its words go onto the copies, in order.
    restoredFromSave = false;
    carried.slice(0, words.length).forEach((n, i) => {
      words[i] = noteWords(n);
      setCopyTag(engine.toolState, NOTE_CLASS, i, words[i]);
    });
  }
  carried = words.map((w, i) => {
    if (w?.id) return noteFromWords(w);
    // R63: words as another player's game sent them (a stored save the site put a copy into) read as the pack's own.
    if (w && typeof w === 'object' && Object.hasOwn(w, 'author')) w = noteArrivedWords(w) || {};
    // A note that came with no words (bought, made, from an older place): a blank one of its own.
    const note = noteFromWords(w, `n${nextNoteId}`);
    nextNoteId += 1;
    setCopyTag(engine.toolState, NOTE_CLASS, i, noteWords(note));
    return note;
  });
}

function addCarried(engine, note) {
  syncCarried(engine);
  addItem(engine.inv, NOTE_CLASS, 1);
  carried.push(normalizeNote({ ...note, id: `n${nextNoteId}` }));
  nextNoteId += 1;
  writeCarried(engine);
  engine.refreshPack();
}

function removeCarried(engine, id) {
  syncCarried(engine);
  const index = carried.findIndex((n) => n.id === id);
  if (index < 0) return null;
  // #1530: remove the chosen Note's physical pack slot alongside its copy tag so other Notes keep their bags/slots.
  engine.query?.('packTakeUnit', NOTE_CLASS, index, 1, engine);
  // That copy goes, with its words (js/tools.js takeToolCopy moves it last; the count going down takes it).
  if (engine.toolState) takeToolCopy(engine.toolState, NOTE_CLASS, { copy: index });
  const [note] = carried.splice(index, 1);
  removeItem(engine.inv, NOTE_CLASS, 1);
  writeCarried(engine);
  engine.refreshPack();
  return note;
}

/*
 * Ours (inventions: note-copy, I202, Austin 2026-12-10): Copy on any note that can be read, on a
 * street, on the ground (yours or the shared ground online, in a home too), on a Notice Board and in
 * the pack. One Paper and one Quill use make a new note in the pack with the same words and writer;
 * the note copied stays where it was, untouched. Online the words are the ones this page already
 * shows (the shared stack's, the board's), so nothing goes to the server: the Paper, the Quill and
 * the new note are the pack's, saved as writing on Paper is.
 */
function copyCtx(engine) {
  const paper = countItem(engine.inv, PAPER_CLASS);
  return penCtx(engine, { paper, packFull: copyPackFull(engine, paper) });
}

/**
 * paper.js 118-120 (isBagFull of a new note): no room for the copy once one Paper is used. A last
 * sheet frees its own slot; a stack of more needs a slot of its own for the note (bags-feature
 * packRoom, judged on the pack as it will be).
 */
function copyPackFull(engine, paper) {
  if (!(paper > 0) || typeof engine?.query !== 'function') return false;
  const inv = { ...engine.inv, [PAPER_CLASS]: paper - 1 };
  const room = engine.query('packRoom', NOTE_CLASS, 1, { inv });
  return room === 0;
}

function copyVerbFor(engine, note) {
  return noteCopyVerb(note, copyCtx(engine));
}

function copyToPack(engine, note) {
  const out = copyNote(note, copyCtx(engine));
  if (!out.ok) {
    if (out.error) engine.toast(out.error, 2200);
    return false;
  }
  removeItem(engine.inv, PAPER_CLASS, out.costs.paper);
  const wear = useToolCondition(engine.toolState, QUILL_CLASS, out.costs.quillWear);
  addCarried(engine, out.note);
  engine.pushActivity(NOTE_TEXT.copied(asWritten(noteTitle(out.note))));
  if (wear?.msg) engine.pushActivity(wear.msg);
  engine.playSound?.('CRAFT_DONE', { volume: 0.5 });
  lastAction = `note:copy:${noteTitle(out.note)}`;
  engine.updateHud?.();
  engine.save?.();
  publish(engine, true);
  return true;
}

/** A Copy button for a note's window (Notice Board notes), or none when Copy is not offered. */
function copyButton(engine, note) {
  const verb = copyVerbFor(engine, note);
  return verb ? [{ label: verb.label, onClick: () => copyToPack(engine, note) }] : [];
}

/** The pack note a verb is about: the copy picked in the pack, else the first. -1 when none is held. */
function carriedIndex(engine, copy = null) {
  if (!carried.length) return -1;
  const n = Number(copy);
  if (copy != null && Number.isInteger(n) && n >= 0 && n < carried.length) return n;
  return engine?.toolState ? Math.max(0, copyForVerb(engine.toolState, NOTE_CLASS, copy)) : 0;
}

/** A pack note's words changed (Write on): its copy keeps them. */
function saveCarried(engine, id, next) {
  syncCarried(engine);
  const i = carried.findIndex((n) => n.id === id);
  if (i < 0) return;
  carried[i] = normalizeNote({ ...next, id });
  writeCarried(engine);
}

/*
 * #891: a note on the ground keeps its words (the stack's tags, as a copy's in the pack) and offers
 * Read and Write on there as in the pack (note.js ok_states in_location, 109/166), beside Pick up.
 * Online, a note dropped on a shared street or at someone's home is everyone's there (Austin
 * 2026-12-02, "as Glitch"): its words come with the shared stack (features/drops-mp-feature.js,
 * js/ground-notes.js), anyone reads it, its writer (anyone, on a note nobody wrote) writes on it for
 * everyone, and Report sends one somebody else wrote to the administrators.
 */
const GROUND_READ = 'note_read';
const GROUND_WRITE = 'note_write_on';
const GROUND_REPORT = 'note_report';
const GROUND_COPY = 'note_copy';

/** A note lying here (a dropped_item target): { record, note } of your own, { shared, id, note } of the shared ground, or null. */
function groundNote(target, engine) {
  if (target?.classId !== 'dropped_item' || target.state?.classTsid !== NOTE_CLASS) return null;
  const id = target.state.id || target.worldItemId;
  if (target.state?.shared) {
    const words = engine?.query?.('sharedGroundNoteWords', id, engine);
    return words ? { shared: true, id, note: noteFromWords(words, `g${id}`) } : null;
  }
  const record = ownGroundRows(engine, engine?.dropTsid).find((r) => r.id === id && r.classTsid === NOTE_CLASS);
  if (!record) return null;
  return { record, note: noteFromWords(Array.isArray(record.tags) ? record.tags[0] : null, `n${nextNoteId}`) };
}

function groundNoteVerbs(target, verbs, engine) {
  const g = groundNote(target, engine);
  if (!g) return null;
  const out = [...verbs];
  // takeable pick up 50, note.js write_on 53, read 54.
  const write = noteWriteVerb(g.note, penCtx(engine));
  if (write) out.push({ ...write, id: GROUND_WRITE, label: 'write on', sort: 13, energy: 0, durationMs: 0 });
  const read = noteReadVerb(g.note);
  out.push({ ...read, id: GROUND_READ, label: 'read', sort: 14, energy: 0, durationMs: 0 });
  const copy = copyVerbFor(engine, g.note);
  if (copy) out.push({ ...copy, id: GROUND_COPY, label: 'copy', sort: 14.5, energy: 0, durationMs: 0 });
  // Ours (inventions: ground-note-report): a note somebody else wrote can go to the administrators.
  if (g.shared && groundNoteReportable(g.note)) out.push({ id: GROUND_REPORT, label: 'report', tooltip: GROUND_NOTE_TEXT.reportTitle, enabled: true, sort: 15, energy: 0, durationMs: 0 });
  return out;
}

/** #891: Report a note on the shared ground (a ticket with its words and writer, never an IM). */
function reportGroundNote(engine, g) {
  openReportView({
    kicker: `${GROUND_NOTE_TEXT.kicker} · ${noteTitle(g.note)}`,
    title: GROUND_NOTE_TEXT.reportTitle,
    label: GROUND_NOTE_TEXT.reportLabel,
    hint: GROUND_NOTE_TEXT.reportHint,
    send: GROUND_NOTE_TEXT.reportSend,
    onBack: () => showNote(engine, g.note, { kicker: GROUND_NOTE_TEXT.kicker }),
    onSend: async (why) => {
      const out = await (engine.query?.('sharedGroundNoteReport', g.id, why, engine) ?? { ok: false, text: GROUND_NOTE_TEXT.reportFailed });
      if (out?.ok) engine.toast?.(out.text, 2600);
      lastAction = out?.ok ? `ground:report:${g.id}` : 'ground:report:failed';
      publish(engine, true);
      return out;
    },
  });
  lastAction = 'ground:report';
  publish(engine, true);
}

function runGroundNoteVerb(target, verbId, engine) {
  if (verbId !== GROUND_READ && verbId !== GROUND_WRITE && verbId !== GROUND_REPORT && verbId !== GROUND_COPY) return null;
  const g = groundNote(target, engine);
  if (!g) return null;
  if (verbId === GROUND_COPY) {
    copyToPack(engine, g.note);
    return true;
  }
  if (g.shared) return runSharedGroundNoteVerb(g, verbId, engine);
  const save = (next) => {
    const tags = Array.isArray(g.record.tags) ? g.record.tags.slice() : [];
    tags[0] = noteWords({ ...next, id: g.note.id });
    if (g.note.id === `n${nextNoteId}`) nextNoteId += 1;
    g.record.tags = tags;
    engine.droppedItemsChanged?.();
  };
  if (verbId === GROUND_READ) {
    const read = noteReadVerb(g.note);
    if (!read.enabled) {
      engine.toast(read.reason, 2200);
      return true;
    }
    showNote(engine, g.note, { kicker: 'Note · on the ground', save });
    engine.pushActivity(`You read a note: ${asWritten(noteTitle(g.note))}`);
    return true;
  }
  const gate = noteWriteVerb(g.note, penCtx(engine));
  if (!gate?.enabled) {
    engine.toast(gate?.reason || NOTE_TEXT.notYours, 2200);
    return true;
  }
  showNote(engine, g.note, { kicker: 'Note · on the ground', startEdit: true, save });
  return true;
}

/** #891: Read, Write on and Report on a note lying on the shared ground. */
function runSharedGroundNoteVerb(g, verbId, engine) {
  const report = groundNoteReportable(g.note) ? [{ label: GROUND_NOTE_TEXT.report, onClick: () => reportGroundNote(engine, g) }] : [];
  // Its writer's new words go to the server, which filters them and shows them to everyone there.
  const save = (next) => engine.query?.('sharedGroundNoteWrite', g.id, next.title, next.body, engine);
  if (verbId === GROUND_REPORT) {
    if (!report.length) return true;
    reportGroundNote(engine, g);
    return true;
  }
  if (verbId === GROUND_READ) {
    const read = noteReadVerb(g.note);
    if (!read.enabled) {
      engine.toast(read.reason, 2200);
      return true;
    }
    showNote(engine, g.note, { kicker: GROUND_NOTE_TEXT.kicker, save: noteWriteVerb(g.note, penCtx(engine)) ? save : null, extra: report });
    engine.pushActivity(`You read a note: ${asWritten(noteTitle(g.note))}`);
    return true;
  }
  const gate = noteWriteVerb(g.note, penCtx(engine));
  if (!gate?.enabled) {
    engine.toast(gate?.reason || NOTE_TEXT.notYours, 2200);
    return true;
  }
  showNote(engine, g.note, { kicker: GROUND_NOTE_TEXT.kicker, startEdit: true, save });
  return true;
}

function noteTitle(note) {
  return noteContent(note).title;
}

/**
 * Written notes in the pack, for other features (fortune_cookie.js add_note
 * takes a note whose `contents` are set and keeps last_editor as the author).
 * Each keeps its writer as the pack copy has it (lastEditor and authorName, the
 * shape noteDropWire and the note views read), so a note handed on names the
 * one who wrote it, not the one handing it (note.js 228-260); `author` is the
 * same writer for the fortune cookie and the note pole.
 */
export function writtenCarriedNotes(engine) {
  syncCarried(engine);
  return carried
    .map((n) => normalizeNote(n))
    .filter((n) => n.body)
    .map((n) => ({
      id: n.id,
      title: noteTitle(n),
      body: n.body,
      author: n.lastEditor || PLAYER_ID,
      lastEditor: n.lastEditor || null,
      ...(n.authorName ? { authorName: n.authorName } : {}),
    }));
}

/**
 * #1861: why a note kept somewhere else (a Note Pole's) can't be written on by me now, '' when it can:
 * somebody else's words, no Penpersonship, no working Quill (noteWriteVerb).
 */
export function noteWriteWhy(engine, words) {
  const gate = noteWriteVerb(noteFromWords(words, 'read'), penCtx(engine));
  return gate ? gate.reason : NOTE_TEXT.notYours;
}

/**
 * notes2: read a note's words that lie somewhere else (a listing at the Auction House), as a note is
 * read anywhere: its title, words and who wrote it, no Write on; `extra` adds buttons (Report).
 * #1861: with `save(next)` the note there can be written on by its writer (a Note Pole's, by its owner),
 * at once with `startEdit`; `check(title, body)` answers why such words can't stay there, or ''.
 */
export function readNoteWords(engine, words, { kicker = 'Note', extra = [], save = null, startEdit = false, check = null } = {}) {
  showNote(engine, noteFromWords(words, 'read'), { kicker, extra, save, startEdit, check });
}

/** Add one carried note with its text (QA seeding for other features). */
export function giveCarriedNote(engine, note) {
  addCarried(engine, note);
}

/** Remove one carried note (and its pack stack) by id; returns it or null. */
export function takeCarriedNote(engine, id) {
  return removeCarried(engine, id);
}

/** Every carried note, written or not, as copies (boards-mp-feature finds the one a pin took). */
export function carriedNoteList(engine) {
  syncCarried(engine);
  return carried.map((n) => normalizeNote(n));
}

function bylineFor(note) {
  const n = normalizeNote(note);
  // note-copy: a copy names its first writer and who copied it.
  if (n.copiedBy) return copyByline(n, { me: PLAYER_ID, remakeByline: isRemakeNote(note) ? REMAKE_NOTE_BYLINE : '' });
  if (n.lastEditor === PLAYER_ID) {
    const when = n.lastEdited ? new Date(n.lastEdited * 1000).toLocaleDateString() : '';
    return `Written by you${when ? ` · ${when}` : ''}`;
  }
  // STREET_NOTES / BOARD_PINS are remake text, said so plainly (G175).
  if (isRemakeNote(note)) return REMAKE_NOTE_BYLINE;
  // Multiplayer: another player's note names them (bag_notice_board.js 203-210 listed the last editor).
  if (n.authorName) return boardByline(n);
  return n.initialText || n.initialTitle ? 'Left by someone who passed this way' : '';
}

/** Open a note in the note_view window. `save(next)` stores an edited note. */
function showNote(engine, note, { kicker = 'Note', startEdit = false, save = null, extra = [], check = null } = {}) {
  const view = noteView(note, penCtx(engine));
  const editable = Boolean(save) && (startEdit || view.canEdit);
  openNoteView({
    kicker,
    title: view.title,
    body: view.body,
    marker: isRemakeNote(note) ? REMAKE_NOTE_MARKER : '',
    byline: bylineFor(note),
    reason: startEdit || !save ? '' : view.readReason,
    editable,
    startEdit,
    maxTitle: NOTE_LIMITS.title,
    maxBody: NOTE_LIMITS.body,
    extra,
    onSave: (title, body) => {
      const why = check?.(title, body);
      if (why) return why;
      const out = editNote(note, { title, body }, penCtx(engine));
      if (!out.ok) return out.error || 'You cannot write on this.';
      if (!out.unchanged) {
        const wear = useToolCondition(engine.toolState, QUILL_CLASS, out.costs.quillWear);
        if (wear?.msg) engine.pushActivity(wear.msg);
        save?.(out.note);
        engine.pushActivity(`You wrote on a note: ${asWritten(noteTitle(out.note))}`);
        lastAction = `wrote:${noteTitle(out.note)}`;
        engine.updateHud();
        engine.save();
      }
      publish(engine, true);
      return true;
    },
  });
  lastAction = startEdit ? 'note:edit' : `note:read:${view.title}`;
  publish(engine, true);
}

/**
 * Read (note.js verbs.read, in_pack) or Write on (verbs.write_on): the note picked in the pack
 * (`copy`, its place among the notes), as Glitch's verbs named the itemstack; with none picked and
 * several held, the player chooses.
 */
function readCarried(engine, { copy = null, startEdit = false } = {}) {
  syncCarried(engine);
  if (!carried.length) return engine.toast('You have no notes.', 1800);
  const open = (id) => {
    const note = carried.find((n) => n.id === id);
    if (!note) return;
    if (startEdit) {
      const gate = noteWriteVerb(note, penCtx(engine));
      if (!gate?.enabled) return engine.toast(gate?.reason || NOTE_TEXT.notYours, 2200);
    }
    showNote(engine, note, { kicker: 'Note · in your pack', startEdit, save: (next) => saveCarried(engine, id, next) });
  };
  const picked = copy != null ? carriedIndex(engine, copy) : -1;
  if (picked >= 0) return open(carried[picked].id);
  if (carried.length === 1) return open(carried[0].id);
  openNotePicker({ title: 'Which note?', notes: carried.map((n) => ({ id: n.id, title: noteTitle(n) })), onPick: open });
}

/**
 * paper.js 158-162 (write_on, isBagFull of a new note): no room for the note once one Paper is used.
 * A last sheet frees its own slot; a stack of more needs a slot of its own for the note (bags-feature
 * packRoom, judged on the pack as it will be).
 */
function paperPackFull(engine, paper = countItem(engine?.inv, PAPER_CLASS)) {
  if (!(paper > 0) || typeof engine?.query !== 'function') return false;
  const inv = { ...engine.inv, [PAPER_CLASS]: paper - 1 };
  return engine.query('packRoom', NOTE_CLASS, 1, { inv }) === 0;
}

function paperCtx(engine, extra = {}) {
  const paper = countItem(engine.inv, PAPER_CLASS);
  return penCtx(engine, { paper, packFull: paperPackFull(engine, paper), ...extra });
}

/** note-copy in the pack: the note picked (`copy`), else the only one, else the player chooses (as Read). */
function copyCarried(engine, { copy = null } = {}) {
  syncCarried(engine);
  if (!carried.length) return engine.toast('You have no notes.', 1800);
  const go = (id) => {
    const note = carried.find((n) => n.id === id);
    if (note) copyToPack(engine, { ...note });
  };
  const picked = copy != null ? carriedIndex(engine, copy) : -1;
  if (picked >= 0) return go(carried[picked].id);
  if (carried.length === 1) return go(carried[0].id);
  openNotePicker({ kicker: 'Copy', title: 'Which note?', notes: carried.map((n) => ({ id: n.id, title: noteTitle(n) })), onPick: go });
}

function writeOnPaper(engine) {
  const verb = paperWriteVerb(paperCtx(engine));
  if (!verb.enabled) return engine.toast(verb.reason, 2200);
  openNoteView({
    kicker: 'Paper',
    title: '',
    body: '',
    editable: true,
    startEdit: true,
    maxTitle: NOTE_LIMITS.title,
    maxBody: NOTE_LIMITS.body,
    onSave: (title, body) => {
      syncCarried(engine);
      const out = writePaperNote(carried, { title, body }, paperCtx(engine, { nextId: nextNoteId }));
      if (out.empty) return true;
      if (!out.ok) return out.error;
      removeItem(engine.inv, PAPER_CLASS, out.costs.paper);
      const wear = useToolCondition(engine.toolState, QUILL_CLASS, out.costs.quillWear);
      addItem(engine.inv, NOTE_CLASS, 1);
      carried.push(out.note);
      nextNoteId += 1;
      writeCarried(engine);
      engine.pushActivity(`You turned a piece of Paper into a note: ${asWritten(noteTitle(out.note))}`);
      if (wear?.msg) engine.pushActivity(wear.msg);
      engine.playSound('CRAFT_DONE', { volume: 0.5 });
      lastAction = `paper:${noteTitle(out.note)}`;
      engine.updateHud();
      engine.save();
      publish(engine, true);
      return true;
    },
  });
}

// ---------------------------------------------------------------------------
// Mailboxes
// ---------------------------------------------------------------------------

function setMailboxClip(engine, entity, clip) {
  if (entity.clip === clip || !entity.sprite || entity.sprite.destroyed) return;
  // #1006: none while the sheet loads (lite mode): the clip it shows holds. #1276: js/mailbox-art.js, shared with home.
  if (showMailboxClip(entity.sprite, clip, loader)) entity.clip = clip;
}

function buildMailbox(engine, x, y, facing = 1) {
  // #1276: the one Mailbox sprite (js/mailbox-art.js); mailboxRight (npc_mailbox.js variant) is mailboxLeft's art mirrored.
  const spr = createMailboxSprite(engine.PIXI, { facing });
  spr.x = x;
  spr.y = y;
  spr.zIndex = itemZ(MAILBOX_CLASS, 4);
  spr._worldHitW = 70;
  spr._worldHitH = 140;
  engine.entityLayer.addChild(spr);
  const entity = { sprite: spr, clip: 'idle', target: null };
  entity.target = engine.register({
    classId: MAILBOX_CLASS,
    featureId: FURNITURE_FEATURE_ID,
    label: 'Mailbox',
    subtitle: mailboxSubtitle(engine.mailUnread?.() || 0),
    sprite: spr,
    furniture: 'mailbox',
  });
  mailboxes.push(entity);
  setMailboxClip(engine, entity, mailboxClip(mailView, engine.mailUnread?.() || 0));
  return entity;
}

function openStreetMailbox(engine) {
  if (!welcomed) {
    welcomed = true;
    engine.deliverMail?.({ ...(engine.mode === 'multiplayer' ? STREET_MAIL_WELCOME_ONLINE : STREET_MAIL_WELCOME), deliveryAt: Date.now() - 1000 });
  }
  openMailboxView(mailView);
  for (const box of mailboxes) setMailboxClip(engine, box, 'interact');
  engine.openMailbox?.({ atMailbox: true });
  engine.pushActivity('You opened the mailbox.');
  lastAction = 'mailbox:open';
  engine.save();
  publish(engine, true);
}

function tickMailboxes(engine, now) {
  if (mailView.open && !engine.mailboxOpen?.()) {
    closeMailboxView(mailView, now);
    lastAction = 'mailbox:all_done';
  }
  if (!mailboxes.length) return;
  const unread = engine.mailUnread?.() || 0;
  const clip = mailboxClip(mailView, unread, now);
  for (const box of mailboxes) {
    setMailboxClip(engine, box, clip);
    box.target.subtitle = mailboxSubtitle(unread);
  }
}

// ---------------------------------------------------------------------------
// Notes on the street
// ---------------------------------------------------------------------------

function streetNotes(engine, count) {
  const s = slot(engine);
  if (!Array.isArray(s.notes) || s.notes.length !== count) {
    const seeds = streetNoteSeeds(engine.streetTsid, count);
    s.notes = seeds.map((seed, i) => ({ ...seed, ...(Array.isArray(s.notes) ? s.notes[i] : null) }));
  }
  return s.notes;
}

function buildNote(engine, x, y, index, row) {
  const { PIXI } = engine;
  const spr = new PIXI.Sprite(textureFromUrl(NOTE_ART.path));
  standOnFeet(spr);
  spr.x = x;
  spr.y = y;
  spr.rotation = ((index * 37) % 11 - 5) * 0.02;
  spr.zIndex = itemZ(NOTE_CLASS, 3);
  spr._worldHitW = 60;
  spr._worldHitH = 36;
  engine.entityLayer.addChild(spr);
  const entity = { sprite: spr, index, target: null };
  entity.target = engine.register({
    classId: NOTE_CLASS,
    featureId: FURNITURE_FEATURE_ID,
    label: noteContent(row).title === NOTE_TEXT.defaultTitle ? 'Note' : noteContent(row).title,
    subtitle: noteReadVerb(row).enabled ? 'What does it say?' : NOTE_TEXT.blank,
    sprite: spr,
    furniture: 'note',
    noteIndex: index,
  });
  notes.push(entity);
  return entity;
}

function refreshNoteTarget(engine, entity) {
  const row = slot(engine).notes?.[entity.index];
  if (!row) return;
  const title = noteContent(row).title;
  entity.target.label = title === NOTE_TEXT.defaultTitle ? 'Note' : title;
  entity.target.subtitle = noteReadVerb(row).enabled ? 'What does it say?' : NOTE_TEXT.blank;
}

function noteVerbs(engine, entity) {
  const row = slot(engine).notes?.[entity.index];
  if (!row) return [];
  const out = [noteReadVerb(row)];
  const write = noteWriteVerb(row, penCtx(engine));
  if (write) out.push(write);
  const copy = copyVerbFor(engine, row);
  if (copy) out.push(copy);
  out.push(packPickupVerb(engine, NOTE_CLASS, { id: 'pickup', label: 'Pick up', tooltip: 'Put it in your pack', enabled: true, reason: '' }));
  return out;
}

function runNoteVerb(engine, entity, verbId) {
  const s = slot(engine);
  const row = s.notes?.[entity.index];
  if (!row) return;
  const save = (next) => {
    s.notes[entity.index] = { ...next, id: row.id };
    refreshNoteTarget(engine, entity);
  };
  if (verbId === 'read') {
    showNote(engine, row, { save });
    engine.pushActivity(`You read a note: ${asWritten(noteTitle(row))}`);
  } else if (verbId === 'write_on') {
    const gate = noteWriteVerb(row, penCtx(engine));
    if (!gate?.enabled) return engine.toast(gate?.reason || NOTE_TEXT.notYours, 2200);
    showNote(engine, row, { startEdit: true, save });
  } else if (verbId === 'copy') {
    copyToPack(engine, row);
  } else if (verbId === 'pickup') {
    if (packPickupRefused(engine, NOTE_CLASS)) return publish(engine, true);
    row.taken = true;
    addCarried(engine, row);
    engine.unregister(entity.target);
    notes = notes.filter((n) => n !== entity);
    engine.playSound('ITEM_PICKUP', { volume: 0.55 });
    engine.pushActivity(`You picked up a note: ${asWritten(noteTitle(row))}`);
    lastAction = `note:pickup:${noteTitle(row)}`;
    engine.save();
  }
  publish(engine, true);
}

// ---------------------------------------------------------------------------
// Notice boards
// ---------------------------------------------------------------------------

function boardPins(engine, index) {
  const s = slot(engine);
  if (!Array.isArray(s.boards[index])) s.boards[index] = index === 0 ? boardPinSeeds(engine.streetTsid) : [];
  else if (index === 0) s.boards[index] = refreshBoardPins(s.boards[index], engine.streetTsid);
  return s.boards[index];
}

function buildBoard(engine, x, y, index, opts = {}) {
  const { PIXI } = engine;
  const pins = opts.pins || boardPins(engine, index);
  const spr = new PIXI.Sprite(textureFromUrl(BOARD_ART.path(Math.min(BOARD_CAPACITY, pins.length))));
  standOnFeet(spr);
  spr.x = x;
  spr.y = y;
  spr.zIndex = itemZ(BOARD_CLASS, 0.5);
  markStreetEntity(spr, 'board');
  engine.entityLayer.addChild(spr);
  const entity = { sprite: spr, index, target: null, pins: opts.pins || null };
  entity.target = engine.register({
    classId: BOARD_CLASS,
    featureId: FURNITURE_FEATURE_ID,
    label: 'Notice Board',
    subtitle: `${pins.length} of ${BOARD_CAPACITY} notes pinned`,
    sprite: spr,
    furniture: 'board',
  });
  boards.push(entity);
  return entity;
}

/**
 * Multiplayer: the street's board is everyone's (boards-mp-feature sharedBoard: { ready, capacity,
 * notes }), or null when it is the player's own (solo, a demo board, a private place).
 */
function sharedBoardOf(engine, entity) {
  if (!entity || entity.pins || entity.index !== 0) return null;
  return engine.query?.('sharedBoard', engine.streetTsid, engine) ?? null;
}

function pinsFor(engine, entity) {
  const shared = sharedBoardOf(engine, entity);
  if (shared) return shared.notes;
  return entity.pins || boardPins(engine, entity.index);
}

function drawPins(entity, count) {
  if (!entity?.sprite || entity.sprite.destroyed) return;
  entity.sprite.texture = textureFromUrl(BOARD_ART.path(Math.min(BOARD_CAPACITY, count)));
  entity.target.subtitle = `${count} of ${BOARD_CAPACITY} notes pinned`;
}

function setPins(engine, entity, pins) {
  if (entity.pins) entity.pins = pins;
  else slot(engine).boards[entity.index] = pins;
  drawPins(entity, pins.length);
  lastAction = `board:${boardArtState(pins.length)}`;
}

/** The board window open now, to draw again when a shared board changes. */
let boardView = null;

/**
 * boards-mp-feature: a shared board changed (a pin, a take, the server's list). Each board's art
 * shows its count ("m" + count, bag_notice_board.js updateStatus), and an open board window is
 * drawn again.
 */
export function refreshSharedBoards(engine) {
  for (const entity of boards) {
    const shared = sharedBoardOf(engine, entity);
    if (!shared) continue;
    drawPins(entity, shared.notes.length);
    lastAction = `board:${boardArtState(shared.notes.length)}`;
    if (boardView === entity && noteViewOpen() && typeof document !== 'undefined' && document.querySelector('.note-view .board-card')) openBoard(engine, entity);
  }
  publish(engine, true);
}

function sharedReason(engine, shared) {
  if (!shared || shared.ready) return '';
  return engine.query?.('realtimeClient')?.state === 'online' ? BOARD_MP_TEXT.loading : BOARD_MP_TEXT.offline;
}

/** A shared note's window: Back to the board, and Report when somebody else wrote it. */
function showSharedNote(engine, entity, note) {
  const back = { label: 'Back to the board', onClick: () => openBoard(engine, entity) };
  const extra = [back, ...copyButton(engine, note)];
  if (normalizeNote(note).lastEditor !== PLAYER_ID) {
    extra.push({ label: BOARD_MP_TEXT.report, onClick: () => reportSharedNote(engine, entity, note) });
  }
  showNote(engine, note, { kicker: 'Notice Board', extra });
}

function reportSharedNote(engine, entity, note) {
  openReportView({
    kicker: `Notice Board · ${noteTitle(note)}`,
    title: BOARD_MP_TEXT.reportTitle,
    label: BOARD_MP_TEXT.reportLabel,
    hint: BOARD_MP_TEXT.reportHint,
    send: BOARD_MP_TEXT.reportSend,
    onBack: () => showSharedNote(engine, entity, note),
    onSend: async (why) => {
      const out = await (engine.query?.('sharedBoardReport', note.id, why, engine) ?? { ok: false, text: BOARD_MP_TEXT.reportFailed });
      lastAction = out?.ok ? `board:report:${note.id}` : 'board:report:failed';
      publish(engine, true);
      return out;
    },
  });
  lastAction = 'board:report';
  publish(engine, true);
}

function openBoard(engine, entity) {
  syncCarried(engine);
  const shared = sharedBoardOf(engine, entity);
  if (sharedReason(engine, shared)) {
    boardView = null;
    return engine.toast(sharedReason(engine, shared), 2600);
  }
  const pins = pinsFor(engine, entity);
  const add = boardAddVerb(pins, carried.length);
  openBoardView({
    title: 'Notice Board',
    count: pins.length,
    capacity: BOARD_CAPACITY,
    pins: pins.map((p) => ({ id: p.id, title: noteTitle(p), preview: noteContent(p).body.slice(0, 200), marker: isRemakeNote(p) ? REMAKE_NOTE_MARKER : '', by: shared && p.authorName ? `by ${p.authorName}` : '' })),
    addEnabled: add.enabled,
    addReason: add.reason,
    onRead: (id) => {
      if (shared) {
        const note = pinsFor(engine, entity).find((p) => p.id === id);
        if (note) showSharedNote(engine, entity, note);
        return;
      }
      const note = pinsFor(engine, entity).find((p) => p.id === id);
      if (note) showNote(engine, note, { kicker: 'Notice Board', extra: [{ label: 'Back to the board', onClick: () => openBoard(engine, entity) }, ...copyButton(engine, note)] });
    },
    onTake: (id) => {
      if (shared) {
        // The server's answer moves it into the pack (boards-mp-feature board_taken).
        if (engine.query?.('sharedBoardTake', id, engine)) lastAction = `board:take:${id}`;
        publish(engine, true);
        return;
      }
      syncCarried(engine);
      const out = takePinnedNote(pinsFor(engine, entity), carried, id);
      if (!out.ok) return;
      setPins(engine, entity, out.pins);
      addCarried(engine, out.note);
      engine.pushActivity(`You took a note from the notice board: ${asWritten(noteTitle(out.note))}`);
      engine.save();
      openBoard(engine, entity);
      publish(engine, true);
    },
    onAdd: () => addToBoard(engine, entity),
  });
  boardView = entity;
  publish(engine, true);
}

function addToBoard(engine, entity, { reopen = true } = {}) {
  syncCarried(engine);
  const shared = sharedBoardOf(engine, entity);
  if (sharedReason(engine, shared)) return engine.toast(sharedReason(engine, shared), 2600);
  const pins = pinsFor(engine, entity);
  const gate = boardAddVerb(pins, carried.length);
  if (!gate.enabled) return engine.toast(gate.reason, 2200);
  const pin = (id) => {
    if (shared) {
      // Online the server pins it for everyone; the pack changes on its answer (board_pinned).
      const note = carried.find((n) => n.id === id);
      if (note && engine.query?.('sharedBoardPin', note, engine)) lastAction = `board:pin:${noteTitle(note)}`;
      if (reopen) openBoard(engine, entity);
      publish(engine, true);
      return;
    }
    const out = pinNote(pinsFor(engine, entity), carried, id);
    if (!out.ok) return engine.toast(out.error, 2600);
    removeCarried(engine, id);
    const stamped = { ...out.note, id: `p${Date.now().toString(36)}${pins.length}` };
    setPins(engine, entity, [...pinsFor(engine, entity), stamped]);
    engine.pushActivity(`You pinned a note to the notice board: ${asWritten(noteTitle(stamped))}`);
    engine.save();
    if (reopen) openBoard(engine, entity);
    publish(engine, true);
  };
  if (carried.length === 1) return pin(carried[0].id);
  openNotePicker({ kicker: 'Add a note', title: 'Which note?', notes: carried.map((n) => ({ id: n.id, title: noteTitle(n) })), onPick: pin });
}

// ---------------------------------------------------------------------------
// Visiting Stones
// ---------------------------------------------------------------------------

function buildStone(engine, x, y, index, opts = {}) {
  const { PIXI } = engine;
  const spr = new PIXI.Sprite(textureFromUrl(STONE_ART.path));
  standOnFeet(spr);
  spr.x = x;
  spr.y = y;
  spr.zIndex = itemZ(STONE_CLASS, 2);
  engine.entityLayer.addChild(spr);
  const dir = opts.dir || (opts.home ? 'right' : slot(engine).stoneDir[index]) || 'right';
  spr.scale.x = dir === 'left' ? -1 : 1;
  const entity = { sprite: spr, index, dir, home: Boolean(opts.home), target: null };
  entity.target = engine.register({
    classId: STONE_CLASS,
    featureId: FURNITURE_FEATURE_ID,
    label: 'Visiting Stone',
    subtitle: opts.subtitle || 'Sends travellers to see each other',
    sprite: spr,
    furniture: 'stone',
  });
  stones.push(entity);
  return entity;
}

function visitBlock(engine) {
  if (engine.homeContext?.().inHome) return 'Visiting Stones only work out in the world.';
  if (engine.transientInstance?.() && !isNeighbourSceneTsid(engine.streetTsid)) return "You can't go visiting from here.";
  const gate = engine.travelGate?.(neighbourSceneTsid(NEIGHBOURS[0].id));
  if (gate && gate.ok === false && !isNeighbourSceneTsid(engine.streetTsid)) return gate.msg || "You can't go visiting right now.";
  return '';
}

function stoneVerbList(engine, entity) {
  const home = homeInfo(engine);
  const mp = neighboursMpApi.active(engine);
  const allowVisits = mp ? neighboursMpApi.allowVisits() ?? nb.allowVisits : nb.allowVisits;
  const verbs = stoneVerbs({ level: engine.pc.level, homeOwned: home.owned === true, hasButler: hasButler(engine), allowVisits, blocked: visitBlock(engine) });
  // G328: in multiplayer the stone sends you to a random real player's home (visiting_stone.js
  // verbs.visit tooltip), and opting in also wants 3 cultivated items (inc_visiting.js:17-25).
  if (mp) return multiplayerStoneVerbs(engine, verbs, home);
  if (!entity.home) return verbs;
  const back = nb.returnTo ? 'Back to where you came from' : 'Back into Ur';
  return [
    { id: 'go_back', label: 'Go back', tooltip: back, enabled: true, reason: '' },
    { ...verbs.find((v) => v.id === 'visit'), label: 'Visit another neighbour' },
    verbs.find((v) => v.id === 'flip'),
  ];
}

/** G328: visiting_can_opt_in's order: level, a home, 3 cultivations, a Butler (visiting_stone.js 136-138). */
function multiplayerStoneVerbs(engine, verbs, home) {
  return verbs.map((v) => {
    if (v.id === 'visit') return { ...v, tooltip: "Visit a random player's home" };
    if (v.id !== 'get_visitors') return v;
    const gate = canOptIn({ level: engine.pc.level, homeOwned: home.owned === true });
    if (!gate.ok) return { ...v, enabled: false, reason: gate.reason };
    if (neighboursMpApi.cultivations() < 3) return { ...v, enabled: false, reason: 'You need to cultivate 3 items.' };
    if (!butlerApi.owned()) return { ...v, enabled: false, reason: STONE_TEXT.noButler };
    return v;
  });
}

function flipStone(engine, entity) {
  entity.dir = entity.dir === 'left' ? 'right' : 'left';
  entity.sprite.scale.x = entity.dir === 'left' ? -1 : 1;
  if (!entity.home) slot(engine).stoneDir[entity.index] = entity.dir;
  engine.pushActivity('You flipped the Visiting Stone.');
  lastAction = `stone:flip:${entity.dir}`;
  engine.save();
}

/**
 * G277: the stone talks (visiting_stone.js 87, 110, 148 conversation_start): an NPC
 * conversation on the plain card, not a quest offer (no New Quest heading or quest
 * sound). One choice has no second button; `no` adds it.
 */
function stoneTalk(engine, { beats, yes, no = '', onYes, onNo }) {
  engine.scriptedDialogue({
    title: 'Visiting Stone',
    kicker: 'Visiting Stone',
    beats,
    cancelable: Boolean(no),
    primaryLabel: yes,
    cancelLabel: no,
    onComplete: onYes,
    onCancel: no ? onNo : undefined,
  });
}

function askVisit(engine, entity, opts = {}) {
  const block = visitBlock(engine);
  if (block) return engine.toast(block, 2400);
  stoneTalk(engine, {
    beats: [{ text: STONE_TEXT.visit, response: STONE_TEXT.visitYes }],
    yes: STONE_TEXT.visitYes,
    no: STONE_TEXT.visitNo,
    // G328: a random opted-in real player's home in multiplayer (visiting_visit_random).
    onYes: () => (neighboursMpApi.active(engine) ? neighboursMpApi.visitRandom(engine) : goVisit(engine, opts)),
    onNo: () => engine.say(entity.target, STONE_TEXT.visitLater, 3500),
  });
  lastAction = 'stone:ask';
}

function askOptIn(engine, entity) {
  const home = homeInfo(engine);
  const gate = canOptIn({ level: engine.pc.level, homeOwned: home.owned === true, hasButler: hasButler(engine) });
  if (!gate.ok) return engine.toast(gate.reason, 2400);
  stoneTalk(engine, {
    beats: [
      { text: STONE_TEXT.optIn, response: STONE_TEXT.optInSplit },
      { text: STONE_TEXT.optInAsk, response: STONE_TEXT.optInYes },
    ],
    yes: STONE_TEXT.optInYes,
    no: STONE_TEXT.optInNo,
    onYes: async () => {
      // G328: in multiplayer the site keeps the opt-in (pc.home_allow_visits) and checks it again.
      if (neighboursMpApi.active(engine) && !(await neighboursMpApi.optIn(engine))) return;
      nb.allowVisits = true;
      nb.lastVisitorDay = dayKey();
      engine.say(entity.target, STONE_TEXT.optInDone(butlerApi.label() || STONE_BUTLER_STANDIN), 6000);
      engine.pushActivity(STONE_TEXT.optedIn);
      lastAction = 'stone:opt_in';
      engine.save();
      publish(engine, true);
    },
    onNo: () => engine.say(entity.target, STONE_TEXT.optInLater, 4000),
  });
}

function askOptOut(engine) {
  stoneTalk(engine, {
    beats: [{ text: STONE_TEXT.optOut, response: 'OK' }],
    yes: 'OK',
    // G255: visiting_stone.js 84-87 gives the opt-out one choice, OK.
    onYes: async () => {
      if (neighboursMpApi.active(engine) && !(await neighboursMpApi.optOut(engine))) return;
      nb.allowVisits = false;
      engine.pushActivity(STONE_TEXT.optedOut);
      lastAction = 'stone:opt_out';
      engine.save();
      publish(engine, true);
    },
  });
}

function checkStoneVog(engine) {
  if (seenStone || !stones.length || !engine.player || engine.busy()) return;
  const stone = stones.find((s) => !s.home && insideStoneHitbox(s.sprite, engine.player));
  if (!stone) return;
  seenStone = true;
  const home = homeInfo(engine);
  const lines = stoneVog({ level: engine.pc.level, homeOwned: home.owned === true, hasButler: butlerApi.owned() });
  lines.forEach((line, i) => vogTimers.push(setTimeout(() => engine.toast(line, 3600), i * 3800)));
  lastAction = 'stone:vog';
  engine.save();
}

// ---------------------------------------------------------------------------
// Neighbour home streets
// ---------------------------------------------------------------------------

async function goVisit(engine, opts = {}) {
  const neighbour = neighbourById(opts.neighbourId) || pickNeighbour(Math.random(), nb.lastId);
  if (!isNeighbourSceneTsid(engine.streetTsid)) {
    nb.returnTo = { tsid: engine.streetTsid, x: Math.round(engine.player?.x || 0), y: Math.round(engine.player?.y || 0) };
  }
  const layout = neighbourLayout(neighbour);
  const scene = {
    tsid: neighbourSceneTsid(neighbour.id),
    label: homeStreetLabel(neighbour),
    // G318: home streets are copied into mote 15 "Homes" (inc_houses.js 1127), whose hub is
    // 117 "Homes" (inc_data_maps_prod.js 959-966, 1355).
    hubName: 'Homes',
    // #1188 (R6): a home street plays its style's music_file (#474, homes.js homeMusicFile), never the last place's.
    musicFile: homeMusicFile(neighbour.style),
    width: NEIGHBOUR_SCENE.width,
    height: NEIGHBOUR_SCENE.height,
    background: buildNeighbourBackground(engine.PIXI, neighbour),
    platforms: neighbourPlatforms(),
    walls: [],
    // QA: &neighbourspawn=house|chore lands beside the house or the chore instead of at the stone.
    spawn: { x: ({ house: layout.houseX - 60, chore: layout.choreX - 160 })[engine.param('neighbourspawn')] ?? layout.spawnX, y: layout.groundY },
    returnTo: nb.returnTo,
  };
  const setup = () => {
    engine.enterScene(scene);
    spawnNeighbourStreet(engine, neighbour, layout);
  };
  const fx = typeof document !== 'undefined' ? document.getElementById('screen-transition') : null;
  const [top, bottom] = neighbourLoadingColors(neighbour);
  const visit = neighbourVisit(engine, neighbour);
  if (opts.useTransition === false || !fx) setup();
  else {
    await runStreetTransition(fx, {
      fromLabel: engine.street?.label || '',
      fromHub: engine.street?.hubName || '',
      toLabel: homeStreetLabel(neighbour),
      toHub: 'Homes',
      topColor: top,
      bottomColor: bottom,
      // G270: a home street is a POL (location.js getLoadingInfo 3391-3410:
      // pol_type exterior, owner_info): the owner's card, "Entering /
      // <Name>’s / Home Street", with this neighbour's own last visit. The
      // neighbours have no avatar art, so no owner picture or Neighbors faces.
      pol: { type: 'exterior', ownerName: neighbour.name, visit },
      details: () => loadingCardDetails({ targets: engine.interactables || [], visit }),
      onMid: setup,
    });
  }
  const arrival = recordVisit(nb, neighbour);
  engine.achievement(arrival.counter, 1);
  if (arrival.xp) {
    engine.pc.xp = (engine.pc.xp || 0) + arrival.xp;
    if (engine.pc.imagination != null) engine.pc.imagination += arrival.xp;
    engine.pushActivity({ base: `You visited ${neighbour.name} for the first time`, effects: { xp: arrival.xp } });
  } else {
    engine.pushActivity(`You visited ${homeStreetLabel(neighbour)}. Visit ${arrival.visits}.`);
  }
  if (neighbourTargets?.doorNote) {
    later(() => neighbourTargets?.doorNote && engine.say(neighbourTargets.doorNote.target, `${neighbour.first} left a note on the door.`, 3800), 900);
  }
  lastAction = `visit:${neighbour.id}`;
  engine.updateHud();
  engine.save();
  publish(engine, true);
  return true;
}

/**
 * G270: the visit as the card reads it (location.js 3157-3159: pols_visited
 * before this entry counts), then counted, in the neighbour scene's own
 * street-visits slot. Saves from before the slot credit their visit count
 * (no time: "just moments ago", as the street card reads an unstamped slot).
 */
function neighbourVisit(engine, neighbour, now = Date.now()) {
  const slot = engine.streetSlot?.(STREET_VISITS_SLOT, neighbourSceneTsid(neighbour.id));
  const known = Math.max(0, Math.floor(Number(nb.visits?.[neighbour.id]) || 0));
  const visit = streetLoadingVisit(slot, { now, knownVisits: known });
  if (slot) recordStreetEntry(slot, now, known);
  return visit;
}

async function goBack(engine) {
  const back = nb.returnTo;
  nb.returnTo = null;
  closeNoteView({ silent: true });
  lastAction = 'visit:back';
  engine.save();
  if (back?.tsid) {
    await engine.enter(back.tsid, { spawnX: back.x, spawnY: back.y, quiet: true, bypassFeatureGates: true });
  } else {
    await engine.enter(DEFAULT_RETURN_TSID, { bypassFeatureGates: true });
  }
  engine.pushActivity('The Visiting Stone sends you home again.');
  publish(engine, true);
}

function sprite(engine, path, { x, y, w, h, z = 10, anchorY = 1 }) {
  const spr = new engine.PIXI.Sprite(textureFromUrl(path));
  spr.anchor.set(0.5, anchorY);
  if (w) spr.width = w;
  if (h) spr.height = h;
  spr.x = x;
  spr.y = y;
  spr.zIndex = z;
  engine.entityLayer.addChild(spr);
  return spr;
}

function choreArt(engine, neighbour, layout) {
  const { PIXI } = engine;
  const y = layout.groundY;
  const done = nb.chores[neighbour.id] === dayKey();
  if (neighbour.chore === 'garden') {
    const box = new PIXI.Container();
    box.x = layout.choreX;
    box.y = y + 6;
    box.zIndex = 10;
    const planter = new PIXI.Sprite(textureFromUrl(`${DECO}firebog_planter_box_2x3.png`));
    anchorBottomCentre(planter, 'deco');
    planter.width = 764 * 0.3;
    planter.height = 174 * 0.3;
    box.addChild(planter);
    const plants = new PIXI.Container();
    box.addChild(plants);
    box._plants = plants;
    box._worldHitW = 230;
    box._worldHitH = 90;
    engine.entityLayer.addChild(box);
    paintGarden(engine, box, neighbour, done);
    return box;
  }
  if (neighbour.chore === 'gift') {
    const spr = sprite(engine, done ? GIFT_ART.open : GIFT_ART.wrapped, { x: layout.doorX + 70, y: y + 14, z: 12 });
    spr._worldHitW = 60;
    spr._worldHitH = 56;
    return spr;
  }
  if (neighbour.chore === 'birdhouse') {
    const spr = sprite(engine, `${DECO}bling_birdhouse_1.png`, { x: layout.choreX, y: y + 16, w: 120 * 0.42, h: 438 * 0.42, z: 10 });
    spr._worldHitW = 60;
    spr._worldHitH = 190;
    return spr;
  }
  // lanterns: two posts with hanging lanterns either side of the door
  const box = new PIXI.Container();
  box.x = layout.choreX;
  box.y = y + 10;
  box.zIndex = 10;
  for (const dx of [-70, 70]) {
    const arm = dx < 0 ? 30 : -30;
    const post = new PIXI.Graphics();
    post.roundRect(dx - 4, -150, 8, 150, 3).fill(0x5a3e2a);
    post.rect(Math.min(dx, dx + arm), -150, Math.abs(arm), 6).fill(0x5a3e2a);
    box.addChild(post);
    const glow = new PIXI.Graphics();
    glow.circle(dx + arm * 0.75, -110, 34).fill({ color: 0xffd77a, alpha: 0.18 });
    glow.circle(dx + arm * 0.75, -110, 20).fill({ color: 0xffe6a0, alpha: 0.3 });
    glow.visible = done;
    box.addChild(glow);
    const lamp = new PIXI.Sprite(textureFromUrl(`${DECO}lantern.png`));
    lamp.anchor.set(0.5, 0);
    lamp.width = 54 * 0.6;
    lamp.height = 110 * 0.6;
    lamp.x = dx + arm * 0.75;
    lamp.y = -150;
    lamp.tint = done ? 0xffffff : 0x8a8a9a;
    box.addChild(lamp);
    (box._glows ||= []).push(glow);
    (box._lamps ||= []).push(lamp);
  }
  box._worldHitW = 170;
  box._worldHitH = 160;
  engine.entityLayer.addChild(box);
  return box;
}

function paintGarden(engine, box, neighbour, done) {
  const { PIXI } = engine;
  box._plants.removeChildren();
  const kinds = neighbour.style === 'firebog' ? ['mushrooms', 'underground_plant_1', 'mushrooms'] : ['groddle_flower_2', 'groddle_flower_2', 'groddle_flower_2'];
  const sizes = { mushrooms: [136, 232, 0.24], underground_plant_1: [78, 106, 0.5], groddle_flower_2: [78, 206, 0.3], grass_solid: [124, 106, 0.4] };
  [-62, 0, 62].forEach((dx, i) => {
    const name = done ? kinds[i] : 'grass_solid';
    const [w, h, s] = sizes[name];
    const p = new PIXI.Sprite(textureFromUrl(`${DECO}${name}.png`));
    anchorBottomCentre(p, 'deco');
    p.width = w * s;
    p.height = h * s * (done ? 1 : 0.8);
    p.x = dx;
    p.y = -28;
    if (!done) p.tint = 0xb8a070;
    box._plants.addChild(p);
  });
}

function refreshChoreArt(engine, neighbour) {
  const art = neighbourTargets?.chore?.sprite;
  if (!art || art.destroyed) return;
  const done = nb.chores[neighbour.id] === dayKey();
  if (neighbour.chore === 'garden') paintGarden(engine, art, neighbour, done);
  else if (neighbour.chore === 'gift') art.texture = textureFromUrl(done ? GIFT_ART.open : GIFT_ART.wrapped);
  else if (neighbour.chore === 'lanterns') {
    for (const glow of art._glows || []) glow.visible = done;
    for (const lamp of art._lamps || []) lamp.tint = done ? 0xffffff : 0x8a8a9a;
  }
}

function spawnNeighbourStreet(engine, neighbour, layout) {
  const y = layout.groundY;
  neighbourTargets = { neighbour, layout };
  const stone = buildStone(engine, layout.stoneX, y, 0, { home: true, subtitle: 'Your way home, and the way to other neighbours' });
  neighbourTargets.stone = stone;

  // The neighbour's own mailbox stands over the house's painted For Sale sign.
  const mailSpr = sprite(engine, MAILBOX_SHEETS.idle.path, { x: layout.mailboxX, y: y + 16, z: 13, anchorY: 0.99 });
  mailSpr.scale.x = -1;
  mailSpr._worldHitW = 70;
  mailSpr._worldHitH = 140;
  neighbourTargets.mailbox = {
    sprite: mailSpr,
    target: engine.register({
      classId: 'neighbour_mailbox',
      featureId: FURNITURE_FEATURE_ID,
      label: `${neighbour.first}'s Mailbox`,
      subtitle: 'Not yours, but it takes notes',
      sprite: mailSpr,
      furniture: 'neighbour-mailbox',
    }),
  };

  const h = neighbour.house;
  const noteY = y + 14 - h.h * h.scale * (h.noteY ?? 0.2);
  const noteSpr = sprite(engine, NOTE_ART.icon, { x: layout.doorX + 4, y: noteY, z: 12, anchorY: 0.5 });
  noteSpr.width = 55 * 0.62;
  noteSpr.height = 40 * 0.62;
  noteSpr.rotation = -0.08;
  noteSpr._worldHitW = 48;
  noteSpr._worldHitH = 40;
  noteSpr.anchor.set(0.5, 0.5);
  neighbourTargets.doorNote = {
    sprite: noteSpr,
    target: engine.register({
      classId: NOTE_CLASS,
      featureId: FURNITURE_FEATURE_ID,
      label: neighbour.doorNote.title,
      subtitle: `A note from ${neighbour.first}`,
      sprite: noteSpr,
      furniture: 'door-note',
    }),
  };

  const art = choreArt(engine, neighbour, layout);
  const chore = CHORES[neighbour.chore];
  neighbourTargets.chore = {
    sprite: art,
    target: engine.register({
      classId: `neighbour_${neighbour.chore}`,
      featureId: FURNITURE_FEATURE_ID,
      label: {
        garden: `${neighbour.first}'s Planter`,
        gift: 'A Porch Present',
        birdhouse: `${neighbour.first}'s Birdhouse`,
        lanterns: `${neighbour.first}'s Lanterns`,
      }[neighbour.chore],
      subtitle: chore.tooltip,
      sprite: art,
      furniture: 'chore',
    }),
  };
}

function neighbourVerbs(engine, target) {
  const t = neighbourTargets;
  if (!t) return [];
  const neighbour = t.neighbour;
  if (target === t.doorNote?.target) return [{ id: 'read', label: 'Read', tooltip: 'What does it say?', enabled: true, reason: '' }];
  if (target === t.mailbox?.target) {
    syncCarried(engine);
    return [postNoteVerb(nb, neighbour, { carried: carried.length, dayKey: dayKey() })];
  }
  if (target === t.chore?.target) {
    const verb = choreVerb(nb, neighbour, {
      dayKey: dayKey(),
      energy: engine.pc.energy,
      have: { grain: countItem(engine.inv, 'grain') },
    });
    return verb ? [verb] : [];
  }
  return [];
}

function runNeighbourVerb(engine, target, verbId) {
  const t = neighbourTargets;
  if (!t) return;
  const neighbour = t.neighbour;
  if (target === t.doorNote?.target) {
    const note = normalizeNote({ id: `door:${neighbour.id}`, initialTitle: neighbour.doorNote.title, initialText: neighbour.doorNote.text });
    showNote(engine, note, { kicker: `${neighbour.first}'s door` });
    engine.pushActivity(`You read ${neighbour.first}'s note.`);
    return;
  }
  if (target === t.mailbox?.target && verbId === 'post_note') {
    syncCarried(engine);
    const post = (id) => {
      const note = removeCarried(engine, id);
      if (!note) return;
      const letter = postNoteReply(nb, neighbour, { title: noteTitle(note) }, { dayKey: dayKey(), now: Date.now() });
      engine.deliverMail?.(letter);
      lettersSent += 1;
      engine.pushActivity(`You posted a note in ${neighbour.first}'s mailbox.`);
      engine.say(t.mailbox.target, 'Clunk.', 1600);
      lastAction = `post:${neighbour.id}`;
      engine.save();
      publish(engine, true);
    };
    if (carried.length === 1) return post(carried[0].id);
    openNotePicker({ kicker: `${neighbour.first}'s Mailbox`, title: 'Which note?', notes: carried.map((n) => ({ id: n.id, title: noteTitle(n) })), onPick: post });
    return;
  }
  if (target === t.chore?.target) {
    const out = doChore(nb, neighbour, engine.pc, {
      dayKey: dayKey(),
      now: Date.now(),
      energy: engine.pc.energy,
      have: { grain: countItem(engine.inv, 'grain') },
    });
    if (!out.ok) return engine.toast(out.msg, 2200);
    for (const row of out.take) removeItem(engine.inv, row.classTsid, row.count);
    for (const row of out.give) addItem(engine.inv, row.classTsid, row.count);
    const gift = out.give[0];
    const giftLabel = gift ? `${gift.count} ${(ITEM_CATALOG[gift.classTsid]?.[gift.count > 1 ? 'namePlural' : 'label']) || gift.classTsid}` : '';
    const base = {
      garden: `You tended ${neighbour.first}'s planter`,
      gift: `You opened the porch present: ${giftLabel}`,
      birdhouse: `You refilled ${neighbour.first}'s birdhouse`,
      lanterns: `You lit ${neighbour.first}'s lanterns`,
    }[neighbour.chore];
    engine.pushActivity({ base, effects: out.effects });
    const art = t.chore.sprite;
    engine.floatText(art.x, art.y - 90, `+${out.effects.mood} mood`, 0xffe5a8);
    engine.playSound(neighbour.chore === 'gift' ? 'ITEM_GIVE' : 'NEIGHBOUR_WAVE', { volume: 0.5 });
    if (out.letter) {
      engine.deliverMail?.(out.letter);
      lettersSent += 1;
      engine.pushActivity(`${neighbour.first} will want to say thank you.`);
    }
    refreshChoreArt(engine, neighbour);
    lastAction = `chore:${neighbour.chore}:${neighbour.id}`;
    engine.updateHud();
    engine.save();
    publish(engine, true);
  }
}

function deliverVisitor(engine) {
  // G328: in multiplayer the visitors are real players; solo's authored neighbours don't drop by.
  if (engine.mode === 'multiplayer') return;
  const home = homeInfo(engine);
  const letter = visitorLetter(nb, { dayKey: dayKey(), homeOwned: home.owned === true, now: Date.now() });
  if (!letter) return;
  // With a Butler the neighbour leaves the gift and the line with it (leave_package + message).
  if (!butlerApi.receiveVisitor(engine, letter)) engine.deliverMail?.(letter);
  lettersSent += 1;
  engine.pushActivity(`${letter.sender} stopped by your home street.`);
  engine.save();
}

// ---------------------------------------------------------------------------
// Spawning, demos, QA
// ---------------------------------------------------------------------------

function demoPoint(engine, dx) {
  const p = engine.player;
  const x = Math.max(80, Math.min(engine.worldW - 80, (p?.x || 0) + dx));
  const y = nearestSurfaceY(engine.platforms, x, p?.y || engine.groundY) ?? p?.y ?? engine.groundY;
  return { x, y };
}

/**
 * The street's furniture row: the archived catalog row, unless a feature's
 * furnitureRow(street, base, engine) hook answers (rebuilt rooms without
 * location XML, fixed wall spots; see fixedFurniturePoints), with a board
 * hung where a picture shows it (BOARD_SPOTS) and its Visiting Stone where the snaps show it
 * (stoneSpotRow, G853).
 */
function rowFor(engine, catalog, street) {
  const base = furnitureFor(catalog, street?.tsid);
  return stoneSpotRow(boardSpotRow((street && engine?.query?.('furnitureRow', street, base, engine)) || base, street), street);
}

function spawnStreet(engine, row) {
  currentRow = row;
  const at = (classTsid) => fixedFurniturePoints(row, classTsid) || engine.placement(FURNITURE_GROUPS[classTsid].key) || [];
  // Fixed spots stand where they were put; the snaps' mailboxes face their way; planned spots step
  // off the street's doors and trees (streetFurnitureSpots).
  const spots = streetFurnitureSpots(row, engine.street, {
    planned: (key) => engine.placement(key),
    trees: engine.placement('trees'),
    platforms: engine.platforms,
    worldW: Number(engine.worldW) || Infinity,
    tsid: engine.streetTsid,
  });
  spots.mailboxes.forEach((p) => buildMailbox(engine, p.x, p.y, p.facing === 2 ? -1 : 1));
  spots.stones.forEach((p, i) => buildStone(engine, p.x, p.y, i));
  spots.boards.forEach((p, i) => buildBoard(engine, p.x, p.y, i));
  const noteCount = Number(row?.note) || 0;
  if (noteCount) {
    const rows = streetNotes(engine, noteCount);
    notePositions(at('note'), noteCount).forEach((p, i) => {
      if (rows[i] && !rows[i].taken) buildNote(engine, p.x, p.y, i, rows[i]);
    });
  }
}

function setupDemos(engine) {
  const mailDemo = engine.param('mailboxdemo');
  if (mailDemo && !demoUsed.mailbox) {
    demoUsed.mailbox = true;
    const p = demoPoint(engine, 130);
    const box = buildMailbox(engine, p.x, p.y);
    if (!(engine.mailUnread?.() > 0) && !welcomed) {
      welcomed = true;
      engine.deliverMail?.({ ...STREET_MAIL_WELCOME, deliveryAt: Date.now() - 1000 });
    }
    const auto = engine.param('mailboxautoplay');
    if (auto) {
      demoLater(() => openStreetMailbox(engine), 2500);
      if (auto === 'close') demoLater(() => document.getElementById('mail-close')?.click(), 5000);
    }
  }
  const noteDemo = engine.param('notedemo');
  if (noteDemo && !demoUsed.note) {
    demoUsed.note = true;
    const p = demoPoint(engine, 90);
    const s = slot(engine);
    s.demoNote ||= normalizeNote({ id: 'demo', initialTitle: DEMO_NOTE.title, initialText: DEMO_NOTE.text });
    const demoRow = s.demoNote;
    s.notes = Array.isArray(s.notes) ? s.notes : [];
    const index = s.notes.length;
    s.notes.push(demoRow);
    const noteEntity = buildNote(engine, p.x, p.y, index, demoRow);
    const bp = demoPoint(engine, 330);
    const board = buildBoard(engine, bp.x, bp.y, 99, { pins: boardPinSeeds('GA5134UPLRU29OH') });
    const auto = engine.param('noteautoplay');
    if (auto) {
      demoLater(() => {
        if (auto === 'read') runNoteVerb(engine, noteEntity, 'read');
        else if (auto === 'board') openBoard(engine, board);
        else if (auto === 'write' || auto === 'paper') {
          if (!learned(engine).includes(PENMANSHIP_SKILL)) engine.grantSkill?.(PENMANSHIP_SKILL);
          if (countItem(engine.inv, QUILL_CLASS) < 1) addItem(engine.inv, QUILL_CLASS, 1);
          if (auto === 'paper') {
            addItem(engine.inv, PAPER_CLASS, 1);
            syncCarried(engine);
            const out = writePaperNote(carried, { title: 'Gone fishing', body: 'Back by dinner. Feed the Piggy if he looks at you like that.' }, penCtx(engine, { paper: countItem(engine.inv, PAPER_CLASS), nextId: nextNoteId }));
            if (out.ok) {
              removeItem(engine.inv, PAPER_CLASS, 1);
              useToolCondition(engine.toolState, QUILL_CLASS, 1);
              addItem(engine.inv, NOTE_CLASS, 1);
              carried.push(out.note);
              nextNoteId += 1;
              writeCarried(engine);
              lastAction = `paper:${noteTitle(out.note)}`;
            }
            addToBoard(engine, board);
          } else {
            const out = editNote(demoRow, { title: 'Hello back', body: 'Thank you for the note. I wrote on it with my brand new Quill.' }, penCtx(engine));
            if (out.ok) {
              useToolCondition(engine.toolState, QUILL_CLASS, 1);
              s.notes[index] = { ...out.note, id: demoRow.id };
              refreshNoteTarget(engine, noteEntity);
              runNoteVerb(engine, noteEntity, 'read');
            }
          }
          engine.updateHud();
        }
        publish(engine, true);
      }, 2500);
    }
  }
  const stoneDemo = engine.param('stonedemo');
  if (stoneDemo && !demoUsed.stone) {
    demoUsed.stone = true;
    const p = demoPoint(engine, 150);
    const stone = buildStone(engine, p.x, p.y, 99);
    const auto = engine.param('stoneautoplay');
    if (auto) {
      const neighbourId = engine.param('stoneneighbour') || '';
      if (auto === 'optin' || auto === 'flip') {
        demoLater(() => {
          if (auto === 'flip') return flipStone(engine, stone), publish(engine, true);
          askOptIn(engine, stone);
          demoLater(() => engine.acceptOpenOffer(), 600);
        }, 2500);
        return;
      }
      demoLater(() => {
        askVisit(engine, stone, { neighbourId });
        demoLater(() => engine.acceptOpenOffer(), 600);
      }, 2500);
      if (auto !== 'home') {
        let tries = 0;
        const choreStep = () => {
          const t = neighbourTargets;
          if (!t || !isNeighbourSceneTsid(engine.streetTsid)) {
            tries += 1;
            if (tries < 30) demoLater(choreStep, 1000);
            return;
          }
          if (t.neighbour.chore === 'birdhouse' && countItem(engine.inv, 'grain') < 1) addItem(engine.inv, 'grain', 1);
          runNeighbourVerb(engine, t.chore.target, CHORES[t.neighbour.chore].id);
          if (auto === 'back') demoLater(() => goBack(engine), 2500);
        };
        demoLater(choreStep, 6000);
      }
    }
  }
}

function publish(engine, force = false) {
  const now = Date.now();
  if (!force && now < publishAt) return;
  publishAt = now + 300;
  const row = currentRow || {};
  engine.setData('furnitureRow', ['npc_mailbox', 'visiting_stone', 'note', 'bag_notice_board'].map((k) => `${k}=${Number(row[k]) || 0}`).join(','));
  engine.setData('furnitureMailboxes', String(mailboxes.length));
  engine.setData('furnitureStones', String(stones.length));
  engine.setData('furnitureNotes', String(notes.length));
  engine.setData('furnitureBoards', String(boards.length));
  engine.setData('mailboxClip', mailboxes[0]?.clip || '');
  engine.setData('notesCarried', String(carried.length));
  engine.setData('noteViewOpen', noteViewOpen() ? '1' : '0');
  engine.setData('boardPins', boards[0] ? String(pinsFor(engine, boards[0]).length) : '');
  engine.setData('stoneDir', stones[0]?.dir || '');
  engine.setData('stoneSeen', seenStone ? '1' : '0');
  engine.setData('visitAllow', nb.allowVisits ? '1' : '0');
  engine.setData('neighbourId', neighbourTargets?.neighbour?.id && isNeighbourSceneTsid(engine.streetTsid) ? neighbourTargets.neighbour.id : '');
  engine.setData('neighbourVisits', String(Object.values(nb.visits).reduce((a, b) => a + b, 0)));
  engine.setData('neighbourChore', neighbourTargets?.neighbour ? (nb.chores[neighbourTargets.neighbour.id] === dayKey() ? 'done' : 'todo') : '');
  engine.setData('neighbourLetters', String(lettersSent));
  engine.setData('furnitureLast', lastAction);
}

// ---------------------------------------------------------------------------
// Feature
// ---------------------------------------------------------------------------

export const streetFurnitureFeature = {
  id: FURNITURE_FEATURE_ID,

  init(engine) {
    butlerApi.setVisitState(() => nb.allowVisits, () => canOptIn({ level: engine.pc.level, homeOwned: homeInfo(engine).owned === true, hasButler: butlerApi.owned() }).ok);
    loader = mailboxLoader(engine.PIXI);
    ensureItems();
    loadWildlifeCatalog();
    loader.loadAll(Object.values(MAILBOX_SHEETS));
    publish(engine, true);
  },

  placementGroups(population, street, engine) {
    const catalog = wildlifeCatalog();
    if (!catalog || !street?.tsid) return [];
    return furniturePlacementGroups(rowFor(engine, catalog, street), street.tsid, street);
  },

  onStreetEnter(street, engine) {
    generation += 1;
    const mine = generation;
    if (!isNeighbourSceneTsid(engine.streetTsid) && nb.returnTo) nb.returnTo = null;
    Promise.all([loadWildlifeCatalog(), loader.loadAll(Object.values(MAILBOX_SHEETS))]).then(([catalog]) => {
      if (mine !== generation) return;
      spawnStreet(engine, rowFor(engine, catalog, engine.street || street));
      setupDemos(engine);
      deliverVisitor(engine);
      publish(engine, true);
    });
  },

  onStreetClear() {
    generation += 1;
    for (const id of timers) clearTimeout(id);
    timers = [];
    for (const id of vogTimers) clearTimeout(id);
    vogTimers = [];
    closeNoteView({ silent: true });
    mailboxes = [];
    stones = [];
    notes = [];
    boards = [];
    boardView = null;
    neighbourTargets = null;
    currentRow = null;
  },

  onTick(dtMs, now, engine) {
    tickMailboxes(engine, now);
    checkStoneVog(engine);
    if (now >= reconcileAt) {
      reconcileAt = now + 1000;
      syncCarried(engine);
    }
    publish(engine);
  },

  onNewDay(now, engine) {
    deliverVisitor(engine);
    if (neighbourTargets?.neighbour) refreshChoreArt(engine, neighbourTargets.neighbour);
  },

  verbsFor(target, engine) {
    if (neighbourTargets && target.furniture && ['neighbour-mailbox', 'door-note', 'chore'].includes(target.furniture)) {
      return neighbourVerbs(engine, target);
    }
    if (target.furniture === 'mailbox') {
      return [{ id: 'view_inbox', label: 'Open mailbox', tooltip: 'Check your mail', enabled: true, reason: '' }];
    }
    if (target.furniture === 'stone') {
      const entity = stones.find((s) => s.target === target);
      return entity ? stoneVerbList(engine, entity) : [];
    }
    if (target.furniture === 'note') {
      const entity = notes.find((n) => n.target === target);
      return entity ? noteVerbs(engine, entity) : [];
    }
    if (target.furniture === 'board') {
      const entity = boards.find((b) => b.target === target);
      if (!entity) return [];
      syncCarried(engine);
      return [
        { id: 'view', label: 'View', tooltip: BOARD_TEXT.tooltipView, enabled: true, reason: '' },
        boardAddVerb(pinsFor(engine, entity), carried.length),
      ];
    }
    return [];
  },

  runVerb(target, verbId, engine) {
    if (neighbourTargets && ['neighbour-mailbox', 'door-note', 'chore'].includes(target.furniture)) {
      runNeighbourVerb(engine, target, verbId);
      return true;
    }
    if (target.furniture === 'mailbox') {
      if (verbId === 'view_inbox') openStreetMailbox(engine);
      return true;
    }
    if (target.furniture === 'stone') {
      const entity = stones.find((s) => s.target === target);
      if (!entity) return true;
      if (verbId === 'flip') flipStone(engine, entity);
      else if (verbId === 'visit') askVisit(engine, entity);
      else if (verbId === 'go_back') goBack(engine);
      else if (verbId === 'get_visitors') askOptIn(engine, entity);
      else if (verbId === 'stop_random_visitors') askOptOut(engine);
      publish(engine, true);
      return true;
    }
    if (target.furniture === 'note') {
      const entity = notes.find((n) => n.target === target);
      if (entity) runNoteVerb(engine, entity, verbId);
      return true;
    }
    if (target.furniture === 'board') {
      const entity = boards.find((b) => b.target === target);
      if (!entity) return true;
      if (verbId === 'view') openBoard(engine, entity);
      else if (verbId === 'add_note') addToBoard(engine, entity, { reopen: true });
      return true;
    }
    return false;
  },

  /** #891: Read and Write on for a note of one's own on the ground. */
  decorateVerbs(target, verbs, engine) {
    if (!Array.isArray(verbs)) return null;
    return groundNoteVerbs(target, verbs, engine);
  },

  runVerbOverride(target, verbId, engine) {
    return runGroundNoteVerb(target, verbId, engine);
  },

  /** note.js getLabel 209-218: a note goes by its title, in the pack and on the ground. */
  itemDisplayName(classTsid, copy = null, engine = null, tag = undefined) {
    if (classTsid !== NOTE_CLASS) return null;
    let note = null;
    if (tag !== undefined) note = tag ? noteFromWords(tag) : null;
    else {
      const eng = engine || engineRef;
      if (!eng?.toolState) return null;
      syncCarried(eng);
      const at = carriedIndex(eng, copy);
      note = at >= 0 ? carried[at] : null;
    }
    const title = note ? noteContent(note).title : '';
    return title && title !== NOTE_TEXT.defaultTitle ? { label: title, kind: 'Note', one: true, wrap: true } : null;
  },

  packVerbs(classTsid, engine, opts = {}) {
    if (classTsid === PAPER_CLASS) return [paperWriteVerb(paperCtx(engine))];
    if (classTsid === NOTE_CLASS) {
      syncCarried(engine);
      // note.js verbs.read and write_on (ok_states in_pack, 109/166): the note picked, its own words.
      // Read is greyed on a blank one ("It is blank :(", 179); Write on is only for its last writer (126).
      const at = carriedIndex(engine, opts.copy);
      const note = at >= 0 ? carried[at] : null;
      const read = note ? noteReadVerb(note) : { enabled: false, reason: NOTE_TEXT.blank };
      const verbs = [{ id: 'read_note', label: 'Read', tooltip: 'What does it say?', enabled: read.enabled, reason: read.reason, primary: read.enabled }];
      const write = note ? noteWriteVerb(note, penCtx(engine)) : null;
      if (write) verbs.push({ ...write, id: 'write_on_note', primary: !read.enabled && write.enabled });
      const copy = note ? copyVerbFor(engine, note) : null;
      if (copy) verbs.push({ ...copy, id: 'copy_note' });
      return verbs;
    }
    return [];
  },

  runPackVerb(classTsid, verbId, engine, opts = {}) {
    if (classTsid === PAPER_CLASS && verbId === 'write_note') {
      writeOnPaper(engine);
      return true;
    }
    if (classTsid === NOTE_CLASS && verbId === 'read_note') {
      readCarried(engine, { copy: opts.copy ?? null });
      return true;
    }
    if (classTsid === NOTE_CLASS && verbId === 'write_on_note') {
      readCarried(engine, { copy: opts.copy ?? null, startEdit: true });
      return true;
    }
    if (classTsid === NOTE_CLASS && verbId === 'copy_note') {
      copyCarried(engine, { copy: opts.copy ?? null });
      return true;
    }
    return false;
  },

  travelGate(tsid, engine) {
    if (engine && isNeighbourSceneTsid(engine.streetTsid) && !isNeighbourSceneTsid(tsid)) {
      return { ok: false, msg: 'Use the Visiting Stone to head back.' };
    }
    return null;
  },

  reloadLocation(saved) {
    if (isNeighbourSceneTsid(saved?.tsid)) {
      const back = nb.returnTo;
      return back ? { tsid: back.tsid, x: back.x, y: back.y } : null;
    }
    return null;
  },

  save() {
    // The pack's notes as they are now (the copies' words), unless a load is still to put them there.
    if (engineRef?.toolState && !restoredFromSave) syncCarried(engineRef);
    return {
      carried,
      nextNoteId,
      seenStone,
      welcomed,
      neighbours: nb,
    };
  },

  restore(slice, engine) {
    const s = slice || {};
    carried = (Array.isArray(s.carried) ? s.carried : []).slice(0, 200).map(normalizeNote);
    nextNoteId = Math.max(1, Math.floor(Number(s.nextNoteId)) || carried.length + 1);
    // The saved list goes onto the copies at the first sync (now, when the pack is here).
    restoredFromSave = true;
    if (engine?.toolState) syncCarried(engine);
    seenStone = s.seenStone === true;
    welcomed = s.welcomed === true;
    nb = normalizeNeighbourState(s.neighbours || {});
  },

  /** Tests: G270 the neighbour card's visit (read, then counted). */
  _neighbourVisit(engine, neighbourId, now = Date.now()) {
    const neighbour = neighbourById(neighbourId);
    return neighbour ? neighbourVisit(engine, neighbour, now) : null;
  },

  /** QA / tests. */
  _state() {
    return { carried: carried.length, mailboxes: mailboxes.length, stones: stones.length, notes: notes.length, boards: boards.length, lastAction, neighbours: nb };
  },
};
