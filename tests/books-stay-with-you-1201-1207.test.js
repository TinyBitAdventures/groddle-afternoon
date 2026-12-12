/**
 * #1201 and #1207 (Austin 2026-12-11): a Book (and the Groddle Gazette) is refused up front by every
 * way a stack could reach another player, with one line (js/kept-with-you.js keptLine):
 * - #1201: mail's Attach offered a Book, and the site refused it after you picked it (LedgerMail
 *   mailable: neither in the ledger nor unpriced). Now Attach leaves it out and says why, and what
 *   Attach offers is checked against what the site accepts (the test the trace found missing).
 * - #1207: a Book dropped online lay where only its dropper saw it (drops-mp shareReason 'type', then a
 *   private drop). Now the drop is refused online, everywhere, with the line; solo it stays allowed
 *   (nobody else is in the world, and it waits where it lies).
 * - Give (and the silent drag onto a player), trade and the Auction House say the same answer.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KEPT_TEXT, keptLine } from '../public/js/kept-with-you.js?v=64b417c5';
import { OWN_WORDS_NOT_TRADED, tradeRefusal, keptLine as tradeableKept } from '../public/js/tradeable.js?v=c37f3923';
import { mailAttachSlots, mailKeptLines } from '../public/js/mailbox.js?v=67b78432';
import { giveReason } from '../public/js/gifts.js?v=298c6114';
import { untradeableReason } from '../public/js/trade.js?v=3ad047b2';
import { auctionable } from '../public/js/auctions.js?v=0d20436a';
import { shareReason } from '../public/js/drops-mp.js?v=7255bd94';
import { ITEM_CATALOG } from '../public/js/inventory.js?v=a765eb41';
import { skipWithoutSite, sitePath } from '../tools/repos.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const table = JSON.parse(read('public/assets/content/trade-items.json'));
const BOOK = 'Books stay with you; shelve one in a Bookcase to share it.';
const KEPT = ['book', 'groddle_gazette'];

describe('#1201 #1207: one answer for a Book and the Gazette', () => {
  it('the line, and the classes tradeable.js already never trades', () => {
    assert.equal(keptLine('book'), BOOK);
    assert.match(keptLine('groddle_gazette'), /^The Gazette stays with you; /);
    assert.equal(keptLine('cherry'), '');
    assert.equal(keptLine(''), '');
    assert.deepEqual([...OWN_WORDS_NOT_TRADED].sort(), Object.keys(KEPT_TEXT).sort());
    assert.equal(tradeableKept, keptLine);
    for (const c of KEPT) assert.equal(tradeRefusal(c), 'no_trade');
  });

  it('give, trade and the Auction House answer with it', () => {
    for (const c of KEPT) {
      assert.equal(giveReason(c, table, []), keptLine(c), `give ${c}`);
      assert.equal(untradeableReason(c, table), keptLine(c), `trade ${c}`);
      assert.equal(auctionable(c, table), false, `auction ${c}`);
      assert.equal(auctionable(c, null), false, `auction ${c} before the table`);
    }
    assert.equal(giveReason('cherry', table, []), '');
    assert.equal(untradeableReason('cherry', table), '');
  });

  it('#1201: mail Attach leaves them out and says why, once a line', () => {
    const pack = [{ classTsid: 'book', count: 2 }, { classTsid: 'book', count: 1 }, { classTsid: 'groddle_gazette', count: 1 }, { classTsid: 'note', count: 1 }, { classTsid: 'cherry', count: 4 }];
    assert.deepEqual(mailAttachSlots(pack).map((s) => s.classTsid), ['note', 'cherry']);
    assert.deepEqual(mailKeptLines(pack), [BOOK, keptLine('groddle_gazette')]);
    assert.deepEqual(mailKeptLines([{ classTsid: 'cherry', count: 1 }]), []);
    const game = read('public/game.js');
    assert.equal((game.match(/const keptNote = mailKeptLinesHtml\(listPackSlots\(inv\)\);/g) || []).length, 2, 'both mail forms (solo and online)');
    assert.equal((game.match(/\n {6}\$\{keptNote\}\n/g) || []).length, 2);
  });

  it('#1201: every class Attach could offer is one the site takes by mail (LedgerMail::mailable)', { skip: skipWithoutSite }, () => {
    const site = JSON.parse(readFileSync(sitePath('data/mail.json'), 'utf8'));
    const economy = JSON.parse(readFileSync(sitePath('data/economy.json'), 'utf8'));
    const mailable = (c) => !site.refused[c] && (Boolean(economy.items[c]) || site.unpriced.includes(c));
    // Every class a player can carry: the trade table's, the catalog's, and the two kept ones.
    const classes = [...new Set([...Object.keys(table.items || {}), ...Object.keys(ITEM_CATALOG), ...KEPT])];
    const offered = mailAttachSlots(classes.map((classTsid) => ({ classTsid, count: 1 }))).map((s) => s.classTsid);
    const refusedLater = offered.filter((c) => !mailable(c));
    assert.deepEqual(refusedLater, [], `Attach offers what the site refuses: ${refusedLater.join(', ')}`);
  });

  it('#1207: online a drop is refused up front, anywhere; solo it is allowed', () => {
    for (const street of ['HOME_555', 'LA5101HF7F429V5']) {
      for (const c of KEPT) assert.equal(shareReason(c, table, { street, ownHome: false, notes: true }), 'kept', `${c} on ${street}`);
    }
    const game = read('public/game.js');
    const block = game.slice(game.indexOf('function packDropBlockReason('), game.indexOf('function leavingToolPoints('));
    assert.match(block, /if \(engine\.mode === 'multiplayer' && keptLine\(classTsid\)\) return keptLine\(classTsid\);/);
    // Before the quest-item and no_drop rules, after a feature's own and the element rule: one answer for Drop, a drag and Decoration Mode.
    assert.ok(block.indexOf('keptLine(classTsid)') < block.indexOf("tags.includes('quest-item')"));
  });

  it('a stack dragged onto a player says the line instead of nothing', () => {
    const src = read('public/js/features/gifts-feature.js');
    assert.match(src, /if \(reason && reason !== GIFT_TEXT\.soulbound && !kept\) return false;/);
    assert.match(src, /dragTip\(drag\.kept \|\|/);
    assert.match(src, /if \(p && kept\) engine\.toast\?\.\(kept, 3200\);\n\s+if \(!p \|\| soulbound \|\| kept\) return;/);
  });
});
