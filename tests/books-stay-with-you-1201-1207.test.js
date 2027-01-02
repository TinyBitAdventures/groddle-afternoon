/**
 * #1201 and #1207, and Austin's call on 2026-12-12 ("I think we need to expand books to work everywhere
 * like normal items"), which reverses the v0.105.0 rule for Books:
 * - The Groddle Gazette is still refused up front by every way a stack could reach another player, with
 *   one line (js/kept-with-you.js keptLine): everyone picks up their own copy.
 * - A Book goes everywhere a normal item goes (a drop for everyone, a house floor or shelf, give, trade,
 *   mail, the Auction House), its words carried as its site key (js/copy-tags.js `book`, js/book-travel.js).
 *   Only the moment before the site keeps its words (online, a Book of the pack with no key yet) do those
 *   paths say BOOK_WAIT instead (setBookWait; features/hall-books-feature.js).
 * - #1201 stays: what mail's Attach offers is checked against what the site accepts (LedgerMail::mailable).
 * - #1207 stays: a Book dropped online is shared (drops-mp shareReason ''), never the private stack it was.
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOOK_WAIT, KEPT_TEXT, keptLine, setBookWait } from '../public/js/kept-with-you.js?v=62cbfd95';
import { OWN_WORDS_NOT_TRADED, tradeRefusal, keptLine as tradeableKept } from '../public/js/tradeable.js?v=74913b08';
import { mailAttachSlots, mailKeptLines } from '../public/js/mailbox.js?v=5629e4f6';
import { giveReason } from '../public/js/gifts.js?v=47a936a7';
import { untradeableReason } from '../public/js/trade.js?v=0cfeacbb';
import { auctionable } from '../public/js/auctions.js?v=e8f1f30e';
import { shareReason } from '../public/js/drops-mp.js?v=dc77280b';
import { ITEM_CATALOG } from '../public/js/inventory.js?v=f2b875a0';
import { skipWithoutSite, sitePath } from '../tools/repos.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const table = JSON.parse(read('public/assets/content/trade-items.json'));
const GAZETTE = 'groddle_gazette';
const waiting = () => setBookWait(() => BOOK_WAIT);

afterEach(() => setBookWait(null));

describe('#1201 #1207 and 2026-12-12: the Gazette stays with you; a Book travels like any item', () => {
  it('the Gazette keeps its line; a Book has none, except the moment it waits for its key', () => {
    assert.match(keptLine(GAZETTE), /^The Gazette stays with you; /);
    assert.deepEqual(Object.keys(KEPT_TEXT), [GAZETTE], 'only the Gazette is kept');
    assert.equal(keptLine('book'), '');
    assert.equal(keptLine('cherry'), '');
    assert.equal(keptLine(''), '');
    waiting();
    assert.equal(keptLine('book'), BOOK_WAIT);
    assert.equal(keptLine('cherry'), '');
    setBookWait(() => '');
    assert.equal(keptLine('book'), '');
    assert.deepEqual([...OWN_WORDS_NOT_TRADED], [GAZETTE]);
    assert.equal(tradeableKept, keptLine);
    assert.equal(tradeRefusal(GAZETTE), 'no_trade');
    assert.equal(tradeRefusal('book'), '', 'a Book is a tradeable class');
    assert.equal(table.items.book?.tag, 'book', 'the trade table carries its key as its words');
  });

  it('give, trade and the Auction House take a Book, and refuse the Gazette with its line', () => {
    assert.equal(giveReason(GAZETTE, table, []), keptLine(GAZETTE));
    assert.equal(untradeableReason(GAZETTE, table), keptLine(GAZETTE));
    assert.equal(auctionable(GAZETTE, table), false);
    assert.equal(giveReason('book', table, []), '');
    assert.equal(untradeableReason('book', table), '');
    assert.equal(auctionable('book', table), true);
    waiting();
    assert.equal(giveReason('book', table, []), BOOK_WAIT);
    assert.equal(untradeableReason('book', table), BOOK_WAIT);
    assert.equal(auctionable('book', table), false);
  });

  it('#1201: mail Attach offers a Book, leaves the Gazette out and says why, once a line', () => {
    const pack = [{ classTsid: 'book', count: 1 }, { classTsid: 'book', count: 1 }, { classTsid: GAZETTE, count: 1 }, { classTsid: 'note', count: 1 }, { classTsid: 'cherry', count: 4 }];
    assert.deepEqual(mailAttachSlots(pack).map((s) => s.classTsid), ['book', 'book', 'note', 'cherry']);
    assert.deepEqual(mailKeptLines(pack), [keptLine(GAZETTE)]);
    waiting();
    assert.deepEqual(mailAttachSlots(pack).map((s) => s.classTsid), ['note', 'cherry']);
    assert.deepEqual(mailKeptLines(pack), [BOOK_WAIT, keptLine(GAZETTE)]);
    const game = read('public/game.js');
    assert.equal((game.match(/const keptNote = mailKeptLinesHtml\(listPackSlots\(inv\)\);/g) || []).length, 2, 'both mail forms (solo and online)');
    assert.equal((game.match(/\n {6}\$\{keptNote\}\n/g) || []).length, 2);
  });

  it('#1201: every class Attach could offer is one the site takes by mail (LedgerMail::mailable), a Book too', { skip: skipWithoutSite }, () => {
    const site = JSON.parse(readFileSync(sitePath('data/mail.json'), 'utf8'));
    const economy = JSON.parse(readFileSync(sitePath('data/economy.json'), 'utf8'));
    const mailable = (c) => !site.refused[c] && (Boolean(economy.items[c]) || site.unpriced.includes(c));
    const classes = [...new Set([...Object.keys(table.items || {}), ...Object.keys(ITEM_CATALOG), 'book', GAZETTE])];
    const offered = mailAttachSlots(classes.map((classTsid) => ({ classTsid, count: 1 }))).map((s) => s.classTsid);
    assert.ok(offered.includes('book'));
    const refusedLater = offered.filter((c) => !mailable(c));
    assert.deepEqual(refusedLater, [], `Attach offers what the site refuses: ${refusedLater.join(', ')}`);
  });

  it('#1207: online a Book goes down for everyone (street and home), the Gazette never; solo either may', () => {
    for (const street of ['HOME_555', 'LA5101HF7F429V5']) {
      assert.equal(shareReason('book', table, { street, ownHome: street === 'HOME_555', notes: true }), '', `book on ${street}`);
      assert.equal(shareReason(GAZETTE, table, { street, ownHome: false, notes: true }), 'kept', `gazette on ${street}`);
    }
    waiting();
    assert.equal(shareReason('book', table, { street: 'LA5101HF7F429V5', notes: true }), 'kept', 'not before its key');
    const game = read('public/game.js');
    const block = game.slice(game.indexOf('function packDropBlockReason('), game.indexOf('function leavingToolPoints('));
    assert.match(block, /if \(engine\.mode === 'multiplayer' && keptLine\(classTsid\)\) return keptLine\(classTsid\);/);
    assert.ok(block.indexOf('keptLine(classTsid)') < block.indexOf("tags.includes('quest-item')"));
  });

  it('a stack dragged onto a player says the line instead of nothing', () => {
    const src = read('public/js/features/gifts-feature.js');
    assert.match(src, /if \(reason && reason !== GIFT_TEXT\.soulbound && !kept\) return false;/);
    assert.match(src, /showDragTip\(drag\.kept \|\|/);
    assert.match(src, /if \(p && kept\) engine\.toast\?\.\(kept, 3200\);\n\s+if \(!p \|\| soulbound \|\| kept\) return;/);
  });
});
