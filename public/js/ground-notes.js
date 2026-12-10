/**
 * Notes on the shared ground in multiplayer (#891, Austin 2026-12-02, "as Glitch, with the filter and
 * Report"): the pure rules and words. features/drops-mp-feature.js sends and draws them as any shared
 * stack; features/street-furniture-feature.js offers Read, Write on and Report on them. Solo never
 * reads this file: there a note on the ground stays in the player's own save (#891's first half).
 *
 * In Glitch a note dropped on a street or at someone's home lay there for everyone, with its title,
 * contents and last editor on the item (glitch-GameServerJS items/note.js onInputBoxResponse 228-260):
 * anyone there could Read it (verbs.read, ok_states in_location, 164-182; greyed "It is blank :(" on a
 * blank one, 179), its last editor could Write on it, and anyone on a note nobody has written on
 * (verbs.write_on 107-162: hidden for anyone else, 126), and the first to pick it up had it, words and
 * all, except off a greeting location's street (canPickup 200-207).
 *
 * The realtime server (groddle-afternoon-server drops_notes.go) carries the words as the stack's "t":
 *   a drop sends   { title, body, author, copied?, copier? }   author: the writer the note names (0: you,
 *                  or nobody); copied: it is a copy (I202), copier: who made it when that is not you
 *   a stack has    { title, body, author: { id, name } | null, copier?: { id, name }, remake? }
 * and filters them again as the note goes public (wordfilter.go, then the site's LedgerGift::text); the
 * site keeps them with the stack (groddle-afternoon-site src/GroundNotes.php) and finds the writer.
 *
 * Ours (inventions: ground-note-report): Report (a ticket for the administrators with the note's words and writer, never an IM; the
 * site's POST groddle/v1/drops/{id}/report) on a note somebody else wrote; and a page that has not heard
 * the server say "notes" keeps its notes its own, as before (a server from before carried no words).
 */

import { NOTE_LIMITS, noteContent, noteWords } from './street-furniture.js?v=24211293';

/** The class (note.js). */
export const NOTE_CLASS = 'note';

/** A carried note's writer when it is another player ("player:<id>", as boards and gifts carry it). */
const OTHER_EDITOR = /^player:(\d{1,15})$/;

export const GROUND_NOTE_TEXT = Object.freeze({
  report: 'Report',
  reportTitle: 'Report this note?',
  reportLabel: 'Why are you reporting it? (You can leave this empty.)',
  reportSend: 'Send report',
  reportHint: "It goes to the administrators with the note's words and who wrote it, and shows in your Reports.",
  reported: 'Thanks. The administrators will look at that note.',
  reportedAlready: 'You have already reported that note.',
  reportFailed: "That didn't send. Try again in a moment.",
  writing: 'Wait a moment, your words are on their way.', // a Write on waits on the server's answer
  writeFailed: "You can't write on that right now.", // drops.go writeTextOff
  kicker: 'Note · on the ground',
});

function text(v, max) {
  return String(v ?? '').slice(0, max);
}

function finiteId(v) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * A stack's note words as the server sends them, cut to note.js's limits: { title, body, author, remake? },
 * author { id, name } or null. Null when they are not a note's words.
 */
export function cleanGroundNote(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = { title: text(raw.title, NOTE_LIMITS.title), body: text(raw.body, NOTE_LIMITS.body), author: null };
  if (raw.remake === true) out.remake = true;
  else if (raw.author && typeof raw.author === 'object') {
    const id = finiteId(raw.author.id);
    if (id) out.author = { id, name: text(raw.author.name || 'Someone', 64) };
    // I202: a copy names who copied it, as the site found it (GroundNotes::settledTag).
    const cid = id && raw.copier && typeof raw.copier === 'object' ? finiteId(raw.copier.id) : 0;
    if (cid) out.copier = { id: cid, name: text(raw.copier.name || 'Someone', 64) };
  }
  return out;
}

/**
 * A stack's note words as a pack copy keeps them (js/street-furniture.js noteWords: the shape the
 * note views read): the remake's words as initial text, marked; yours with lastEditor "player";
 * another player's with "player:<id>" and their name; a note nobody wrote, no writer.
 * `me`: this character's id.
 */
export function noteCopyWords(t, me = 0) {
  const n = cleanGroundNote(t);
  if (!n) return noteWords({});
  if (n.remake) return noteWords({ initialTitle: n.title, initialText: n.body, remakeText: true });
  if (!n.author) return noteWords({ title: n.title, body: n.body });
  const mine = me > 0 && n.author.id === me;
  const copy = n.copier ? (me > 0 && n.copier.id === me ? { copiedBy: 'player' } : { copiedBy: `player:${n.copier.id}`, copierName: n.copier.name }) : {};
  return noteWords({ title: n.title, body: n.body, lastEditor: mine ? 'player' : `player:${n.author.id}`, ...(mine ? {} : { authorName: n.author.name }), ...copy });
}

/**
 * What a drop sends for a pack copy's words (its noteWords): the words as they read (initial text
 * wins, as noteContent reads them, but an untitled note stays untitled), and who wrote it when that is
 * another player (the site checks that claim: GroundNotes, LedgerBoard::reachedBy).
 */
export function noteDropWire(words) {
  const w = words && typeof words === 'object' ? words : {};
  const title = text(w.initialTitle || w.title || '', NOTE_LIMITS.title);
  const body = text(noteContent(w).body, NOTE_LIMITS.body);
  const m = OTHER_EDITOR.exec(String(w.lastEditor || ''));
  const out = { title, body, author: m ? Number(m[1]) : 0 };
  // I202: a copy says so, and names who made it when that was another player; the site checks both
  // against its own records (GroundNotes::settledTag, NoteTrail::published).
  if (out.author && w.copiedBy) {
    out.copied = true;
    const c = OTHER_EDITOR.exec(String(w.copiedBy));
    if (c) out.copier = Number(c[1]);
  }
  return out;
}

/** Whether Report is offered on a note: one somebody else wrote (not yours, not the remake's, not a blank one). */
export function groundNoteReportable(words) {
  return OTHER_EDITOR.test(String(words?.lastEditor || ''));
}
