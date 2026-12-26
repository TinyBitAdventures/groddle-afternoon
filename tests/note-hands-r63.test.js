/**
 * R63 (2026-12-02): a written note handed to another player keeps its words. note1202 put a note's
 * title, words and writer on its own pack copy (js/tools.js row.tags, kind `note`), but every way a
 * note changes hands (a trade's escrow, a letter, an auction) moves a copy's words through the copy
 * tag rules (js/copy-tags.js), which named none for a note: it arrived blank. Glitch moved the note
 * itself, with title, contents and last_editor on the item (note.js 228-260).
 *
 * Now a note's words travel as any copy's do ("t", one shared path: tools.js leavingCopyTag and
 * arrivedCopyTag, copy-picks copyWire, trade.js goodsWithHeldTags), filtered as they go to another
 * player, with the writer named by the server (a trade: the giver) or the site (a letter, an
 * auction: GroundNotes). The server's half is groddle-afternoon-server trade_notes_test.go.
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { addItem, createInventory } from '../public/js/inventory.js?v=f2b875a0';
import { arrivedCopyTag, bindToolInventory, cleanCopyTag, copyTags, createToolConditionState, leavingCopyTag, receiveToolCopies, receiveToolCopy, setCopyTag } from '../public/js/tools.js?v=0ee68ad3';
import { COPY_TAG_RULES, noteArrivedWords, setCopyTagSelf } from '../public/js/copy-tags.js?v=4037894c';
import { copyNote, copyPicks, copyWire } from '../public/js/copy-picks.js?v=af198feb';
import { goodsWithHeldTags, normalizeGoods } from '../public/js/trade.js?v=eccf9fc7';
import { NOTE_LIMITS, NOTE_TEXT, noteView } from '../public/js/street-furniture.js?v=dd98b77c';
import { carriedNoteList, streetFurnitureFeature as feature } from '../public/js/features/street-furniture-feature.js?v=a6fae2a5';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';

const MINE = { id: 'n1', title: 'Meet me', body: 'By the shit tree\nat noon', lastEditor: 'player', lastEdited: 1700000000 };
const BOS = { id: 'n2', title: 'From Bo', body: 'Hello there', lastEditor: 'player:9', authorName: 'Bo' };

function pack() {
  const inv = createInventory({});
  const toolState = bindToolInventory(createToolConditionState(), inv);
  addItem(inv, 'quill', 1);
  return { inv, toolState, learnedSkills: ['penmanship_1'], refreshPack: () => {}, toast: () => {}, pushActivity: () => {}, setData: () => {}, save: () => {}, updateHud: () => {}, param: () => null };
}

function withNotes(...words) {
  const p = pack();
  addItem(p.inv, 'note', words.length);
  words.forEach((w, i) => setCopyTag(p.toolState, 'note', i, w));
  return p;
}

afterEach(() => {
  setCopyTagSelf(0);
  feature.restore({});
});

describe('R63: a note handed to another player keeps its words', () => {
  it('leaves a trade, a letter and an auction with its title, its words through the filter, and who wrote it', () => {
    const p = withNotes(MINE, BOS);
    // The pack's own leaving copy (mail, auctions, gifts' stacks): yours, author 0; another's, their id.
    assert.deepEqual(leavingCopyTag(p.toolState, 'note', 1, 0), { title: 'Meet me', body: 'By the #!@$ tree\nat noon', author: 0 });
    assert.deepEqual(leavingCopyTag(p.toolState, 'note', 1, 1), { title: 'From Bo', body: 'Hello there', author: 9 });
    // The picker's copy (R18: every picker hands over the copy chosen), labelled by its title.
    const picks = copyPicks(p.toolState, 'note');
    assert.deepEqual(picks.map((x) => x.note), ['“Meet me”', '“From Bo”']);
    assert.deepEqual(copyWire('note', picks[1], 1).t, { title: 'From Bo', body: 'Hello there', author: 9 });
    // A trade: the escrow keeps the pack's words, the offer carries them (trade.js goodsWithHeldTags).
    const goods = goodsWithHeldTags({ items: [{ c: 'note', n: 1 }], currants: 0 }, { tags: { note: [MINE] } });
    assert.deepEqual(goods.items[0].t, { title: 'Meet me', body: 'By the #!@$ tree\nat noon', author: 0 });
    // A blank note carries nothing: it arrives a blank note.
    assert.equal(cleanCopyTag('note', { id: 'n3' }), null);
    assert.equal(COPY_TAG_RULES.note.title, NOTE_LIMITS.title);
    assert.equal(COPY_TAG_RULES.note.body, NOTE_LIMITS.body);
  });

  it('arrives with its words and its writer, and reads that way in the pack', () => {
    const p = pack();
    const t = { title: 'Meet me', body: 'By the #!@$ tree\nat noon', author: { id: 7, name: 'Ada' } };
    // A trade's other side, as the server sends it (trade_state theirs, trade_done got).
    const offer = normalizeGoods({ items: [{ c: 'note', n: 1, t }], currants: 0 });
    assert.deepEqual(offer.items[0].t, t);
    addItem(p.inv, 'note', 1);
    receiveToolCopies(p.toolState, 'note', [{ r: null, t: offer.items[0].t }]);
    // A letter or an auction delivery (receiveToolCopy, as player-mail-feature and auctions-feature apply it).
    addItem(p.inv, 'note', 1);
    receiveToolCopy(p.toolState, 'note', null, 1, { title: 'Sold', body: 'Words', author: { id: 9, name: 'Bo' } });
    assert.deepEqual(copyTags(p.toolState, 'note'), [
      { title: 'Meet me', body: 'By the #!@$ tree\nat noon', lastEditor: 'player:7', authorName: 'Ada' },
      { title: 'Sold', body: 'Words', lastEditor: 'player:9', authorName: 'Bo' },
    ]);
    // The pack reads them (street-furniture-feature's carried notes): Ada's note, not a blank one.
    const notes = carriedNoteList(p);
    assert.equal(notes.length, 2);
    const view = noteView(notes[0], { learned: ['penmanship_1'], quillWorking: true });
    assert.equal(view.title, 'Meet me');
    assert.equal(view.body, 'By the #!@$ tree\nat noon');
    assert.equal(notes[0].authorName, 'Ada');
    assert.equal(view.disabledReason, NOTE_TEXT.notYours, 'only its writer writes on it (note.js 126)');
  });

  it('a note of yours that comes back is yours; one with no writer is nobody\'s; the remake\'s stays the remake\'s', () => {
    setCopyTagSelf(7);
    assert.deepEqual(arrivedCopyTag('note', { title: 'Mine', body: 'Back again', author: { id: 7, name: 'Ada' } }), { title: 'Mine', body: 'Back again', lastEditor: 'player' });
    assert.deepEqual(noteArrivedWords({ title: 'T', body: 'B', author: null }), { title: 'T', body: 'B' });
    assert.deepEqual(noteArrivedWords({ title: 'T', body: 'B', author: 3 }), { title: 'T', body: 'B' }, 'a writer nobody checked is not taken');
    assert.deepEqual(noteArrivedWords({ title: 'Notice', body: 'Read me', author: null, remake: true }), { initialTitle: 'Notice', initialText: 'Read me', remakeText: true });
    assert.equal(noteArrivedWords({ title: ' ', body: '', author: null }), null);
    assert.equal(copyNote('note', 0, { title: '', body: 'x' }), 'Untitled');
    assert.equal(copyNote('note', 0, null), 'Blank');
  });
});

const skipSite = skipWithoutSite || !HAS_PHP;

/** One static call into the site's src (plain PHP, no engine). */
function php(classes, call, args) {
  const code = `
    foreach (${JSON.stringify(classes)} as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
    $a = json_decode(stream_get_contents(STDIN), true);
    echo json_encode(${call});`;
  return JSON.parse(String(execFileSync(PHP, ['-r', code], { input: JSON.stringify(args) })));
}

describe('R63: the site keeps a note\'s words in a letter and an auction, and hands them on with the writer', { skip: skipSite }, () => {
  const classes = ['WordFilter', 'Economy', 'CopyTags', 'LedgerGift', 'LedgerBoard', 'GroundNotes', 'LedgerMail'];

  it('a letter keeps a note\'s words, filtered (LedgerMail::call)', () => {
    const letter = php(classes, '\\Groddle\\Minn\\LedgerMail::call($a)', { id: '0123456789abcdef', to: 'Bo', text: 'hi', item: { c: 'note', n: 1, t: { title: '<b>Hi</b>', body: 'shit\nhappens', author: 0 } }, currants: 0 });
    assert.deepEqual(JSON.parse(letter.item.t), { title: '<b>Hi</b>', body: '#!@$\nhappens', author: 0 });
  });

  it('hands the stored words on with the writer\'s name, which the game keeps as the pack does', () => {
    const out = php(classes, '\\Groddle\\Minn\\GroundNotes::out(\\Groddle\\Minn\\GroundNotes::stored("T", "B", 7, false), [7 => "Ada"])', {});
    assert.deepEqual(noteArrivedWords(out), { title: 'T', body: 'B', lastEditor: 'player:7', authorName: 'Ada' });
  });

  it('a letter and an auction name the writer the site finds, and send it out as a note on the ground', () => {
    for (const f of ['LedgerMail.php', 'LedgerAuction.php']) {
      const src = readFileSync(join(SITE_DIR, 'src', f), 'utf8');
      assert.match(src, /CopyTags::NOTE[\s\S]{0,200}GroundNotes::settledTag\(/, `${f} finds the writer as it keeps the words`);
      assert.match(src, /CopyTags::NOTE \? GroundNotes::out\(\$tag, \$names\)/, `${f} sends the words out with the writer's name`);
    }
  });
});
