/**
 * notes2 (Austin 2026-12-02): a note keeps its real writer whoever hands it on. In Glitch a note was one
 * item whose last_editor went wherever it went (glitch-GameServerJS items/note.js 228-260), so a note Ada
 * wrote read "Ada" after Bo traded or gave it to anyone. R63 (shared1202) moved a note's words with every
 * hand, but the realtime server named the giver as the writer of a traded note (it can't check an earlier
 * writer), a give carried no writer at all, a Butler parcel's words went with none, and a note received by
 * trade, letter or auction and then dropped was credited to the dropper (the site's reachedBy knew only
 * pickups, boards and gifts). Now the site confirms the writer from its own records for every hand
 * (groddle-afternoon-site src/NoteTrail.php), never on the giving player's word.
 *
 * And Report on a note listed at the Auction House (anyone browsing sees its words and writer): the same
 * flow as a note on the ground, a ticket with the words, the writer and the listing, never an IM.
 *
 * The site's half runs on a throwaway database (tests/fixtures/notes2/note-writers.php); the game's half
 * drives js/gifts.js and the Auction House's listing rows. The server's half is
 * groddle-afternoon-server trade_notes_test.go. All fail on shared1202 (19cfabb9f09, site b21abcd).
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/note-writers-notes2.test.js
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { giftEffects, normalizeGift } from '../public/js/gifts.js?v=613c678d';
import { noteDropWire } from '../public/js/ground-notes.js?v=4e8d39b7';
import { auctionNoteReportable, auctionNoteWords } from '../public/js/auctions.js?v=714d27fe';
import { setCopyTagSelf } from '../public/js/copy-tags.js?v=93c2fa98';

const root = join(import.meta.dirname, '..');
const engine = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');

function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}

const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skip = skipWithoutSite
  || phpSkip('mysqli')
  || (!existsSync(join(engine, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

const ADA = { id: 7, name: 'Ada' };
const BO = { id: 9, name: 'Bo' };

describe('notes2: the site confirms a note\'s writer from its own records', { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/notes2/note-writers.php'), engine, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_notes2_[0-9a-f]{8}$/);
    assert.equal(r.droppedDb, true);
  });

  it('a traded note keeps its first writer through every trade, and a writer nobody handed on never sticks', () => {
    assert.deepEqual(r.adaToBo, ADA, 'Ada\'s own note, traded to Bo, is Ada\'s');
    assert.deepEqual(r.boToCy, ADA, 'Bo trades it on to Cy: still Ada\'s (shared1202: Bo\'s)');
    assert.deepEqual(r.boLies, BO, 'Bo names Di on words Di never handed him: Bo\'s');
    assert.deepEqual(r.boEdits, BO, 'changed words are not Ada\'s very words');
    assert.deepEqual(r.boToCyStored, { title: 'Map', body: 'Go left', author: 7, found: true }, 'the trade keeps the writer it found, for the next hand');
    assert.equal(r.oldClaimRow, false, 'a claim a site from before stored as it came is not the site\'s word');
  });

  it('a note received by trade, give or letter and then dropped stays its writer\'s (shared1202: the dropper\'s)', () => {
    assert.equal(r.cyDropsAdas, 7);
    assert.equal(r.diDropsAdas, 7);
  });

  it('a give keeps the writer the site finds, answers it named, lists it and applies it on a load', () => {
    assert.equal(r.give.status, 'settled', JSON.stringify(r.give));
    assert.deepEqual(r.give.note, { title: 'Map', body: 'Go left', author: ADA }, 'Cy gives Ada\'s note: Di reads Ada');
    assert.deepEqual(r.giveAgain.note, r.give.note, 'asking again answers the same');
    assert.deepEqual(r.giftRow, { from_id: 11, note_author: 7 });
    assert.deepEqual(r.diGifts.gifts?.[0]?.note, { title: 'Map', body: 'Go left', author: ADA });
    assert.equal(r.diCarried?.lastEditor, 'player:7');
    assert.equal(r.diCarried?.authorName, 'Ada');
    assert.deepEqual(r.giveLie.note?.author, { id: 11, name: 'Cy' }, 'a writer the giver names with no record behind it: the giver');
  });

  it('a Butler parcel keeps the writer the site finds, and hands it to the owner named', () => {
    assert.equal(r.parcel.status, 'settled', JSON.stringify(r.parcel));
    assert.equal(r.parcelStored?.author, 7, 'Bo got it from Ada through a trade: Ada\'s');
    assert.deepEqual(r.parcelListed, { title: 'Map', body: 'Go left', author: ADA });
    assert.deepEqual(r.parcelTaken, { title: 'Map', body: 'Go left', author: ADA });
  });

  it('a letter or an auction delivery counts once it is collected, and only for whoever it reached', () => {
    assert.equal(r.letterWaiting, false);
    assert.equal(r.letterCollected, true);
    assert.equal(r.auctionCollected, true);
    assert.equal(r.auctionOther, false);
  });

  it('Report on a note listed at the Auction House opens a ticket with its words, writer and listing, once', () => {
    assert.equal(r.report.http, 201, JSON.stringify(r.report));
    assert.equal(r.report.status, 'reported');
    assert.equal(r.reportAgain.status, 'already');
    assert.equal(r.reportCherries.code, 'groddle_auction_no_note');
    assert.equal(r.reportGone.code, 'groddle_auction_no_note');
    assert.equal(r.ticket.player_user_id, 9);
    assert.match(r.ticket.subject, /^Reporting a note listed at the Auction House/);
    assert.match(r.ticketMessage, /Title: Rude\nWritten by: Ada \(#7\)\nListed by: Cy \(#11\) for 25 currants\n\nMean words\n/);
    assert.match(r.ticketMessage, /Why: mean\nListing: b000000000000001\n/);
    assert.ok(!/[—–]/.test(r.ticketMessage));
    assert.deepEqual(r.reportRows, [{ note_id: 'auction-b000000000000001', reporter_id: 9 }]);
    const src = readFileSync(sitePath('src/LedgerAuction.php'), 'utf8');
    assert.ok(!/groddle_im_lines|ChatHistory/.test(src), 'no IM is read');
  });

  it('declares the give\'s writer additively, with the table version moved on', () => {
    const manifest = JSON.parse(readFileSync(sitePath('minn.json'), 'utf8'));
    assert.ok(manifest.tables.groddle_gifts.includes('note_author bigint(20) unsigned NULL DEFAULT NULL'));
  });
});

describe('notes2: the game sends a given note\'s writer and keeps the one the site names', () => {
  it('a give names the writer the pack copy knows (0 for your own)', () => {
    assert.deepEqual(noteDropWire({ title: 'Map', body: 'Go left', lastEditor: 'player:7', authorName: 'Ada' }), { title: 'Map', body: 'Go left', author: 7 });
    assert.deepEqual(noteDropWire({ title: 'Mine', body: 'Hi', lastEditor: 'player' }), { title: 'Mine', body: 'Hi', author: 0 });
  });

  it('a gift that arrives names its writer, not the giver (shared1202: always the giver)', () => {
    setCopyTagSelf(13);
    const g = normalizeGift({ op: 'gift-0000000000000001', from: { id: 11, name: 'Cy' }, item: { c: 'note', n: 1 }, note: { title: 'Map', body: 'Go left', author: ADA } }, 'got');
    const fx = giftEffects(g, { table: { items: {} }, label: (c) => c });
    assert.equal(fx.addNote.lastEditor, 'player:7');
    assert.equal(fx.addNote.authorName, 'Ada');
    assert.equal(fx.addNote.title, 'Map');
    // Your own note given back to you is yours; a note nobody wrote has no writer; an old server names none: the giver.
    const back = giftEffects(normalizeGift({ op: 'gift-0000000000000002', from: BO, item: { c: 'note', n: 1 }, note: { title: 'T', body: 'B', author: { id: 13, name: 'Di' } } }, 'got'), { table: { items: {} }, label: (c) => c });
    assert.equal(back.addNote.lastEditor, 'player');
    const nobody = giftEffects(normalizeGift({ op: 'gift-0000000000000003', from: BO, item: { c: 'note', n: 1 }, note: { title: 'T', body: 'B', author: null } }, 'got'), { table: { items: {} }, label: (c) => c });
    assert.equal(nobody.addNote.lastEditor, undefined);
    const old = giftEffects(normalizeGift({ op: 'gift-0000000000000004', from: BO, item: { c: 'note', n: 1 }, note: { title: 'T', body: 'B' } }, 'got'), { table: { items: {} }, label: (c) => c });
    assert.equal(old.addNote.lastEditor, 'player:9');
    setCopyTagSelf(0);
  });

  it('a listed note at the Auction House reads with its writer, and Report is offered on somebody else\'s', () => {
    setCopyTagSelf(13);
    const listing = { id: 'b000000000000001', c: 'note', n: 1, mine: false, status: 'active', t: { title: 'Rude', body: 'Mean words', author: ADA } };
    assert.deepEqual(auctionNoteWords(listing), { title: 'Rude', body: 'Mean words', lastEditor: 'player:7', authorName: 'Ada' });
    assert.equal(auctionNoteReportable(listing), true);
    assert.equal(auctionNoteReportable({ ...listing, mine: true }), false, 'not your own listing');
    assert.equal(auctionNoteReportable({ ...listing, t: { title: 'Mine', body: 'x', author: { id: 13, name: 'Di' } } }), false, 'not a note you wrote');
    assert.equal(auctionNoteReportable({ ...listing, t: { title: 'Notice', body: 'x', author: null, remake: true } }), false, 'not the remake\'s words');
    assert.equal(auctionNoteReportable({ ...listing, c: 'cherry', t: undefined }), false);
    assert.equal(auctionNoteWords({ ...listing, t: undefined }), null, 'a blank note has no words to read');
    setCopyTagSelf(0);
  });
});
