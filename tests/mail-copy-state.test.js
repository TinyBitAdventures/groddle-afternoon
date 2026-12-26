/**
 * An item out of a letter or an auction delivery arrives with the wear and words it was sent with, whichever
 * way it is taken: Receive in the game, Receive on the website while the game is open or closed (a receipt the
 * next sync or load applies), a kept copy of the save, a parcel back from the Post, an unsold listing. The
 * site's receipt says them ("r", "t": src/LedgerMail.php withCopy, copyOf, catchUp); before, it had the class and
 * the count alone, so a worn tool taken on the website came as new and a Note Pole or a Cubimal lost its look
 * or name. The site runs on a throwaway database (tests/fixtures/mail-inbox/mail-inbox.php), made-up names.
 *
 * Run: node --test tests/mail-copy-state.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { page as fakePage } from './social-fake-dom.js';
import { runMailFixture, skipDb } from './fixtures/mail-inbox/run.mjs';
import { mailReceiptEffects, normalizeMailReceipt, receiptCopy } from '../public/js/player-mail.js?v=8b152ad6';
import { normalizeReceipt, receiptEffects } from '../public/js/auctions.js?v=25c2ab78';

const features = join(import.meta.dirname, '../public/js/features');
const source = readFileSync(join(features, 'player-mail-feature.js'), 'utf8');
/** A module as the features load it, so the pack and its tools are the same ones. */
const shared = (name) => import(join(features, new RegExp(`'(\\.\\./${name}\\.js[^']*)'`).exec(source)[1]));
const { addItem, createInventory } = await shared('inventory');
const { bindToolInventory, copyTags, createToolConditionState, normalizeToolConditionState, setCopyTag, setToolRemaining, toolCopies } = await shared('tools');

const POLE = { size: 'Short', pole: '3', sign: '5', flip: true };
const pick = (r) => ({ op: `mail-${'a'.repeat(16)}-c`, gave: { items: [], currants: 0 }, got: { items: [{ c: 'pick', n: 1, ...(r == null ? {} : { r }) }], currants: 5 } });

describe('a receipt\'s copy (pure)', () => {
  it('is read beside the counts, which stay what an older game reads', () => {
    assert.deepEqual(receiptCopy(pick(7)), { c: 'pick', r: 7, t: null });
    assert.deepEqual(receiptCopy({ got: { items: [{ c: 'note_pole', n: 1, t: POLE }] } }), { c: 'note_pole', r: null, t: POLE });
    for (const none of [pick(null), null, {}, { got: { items: 'x' } }]) assert.equal(receiptCopy(none), null);
    // v0.125.0 has no receiptCopy: the same counts and currants, so the item comes as it always did.
    assert.deepEqual(mailReceiptEffects(normalizeMailReceipt(pick(7))), mailReceiptEffects(normalizeMailReceipt(pick(null))));
    const auc = (more) => ({ op: `auc-${'a'.repeat(16)}-d`, gave: {}, got: { items: [{ c: 'note_pole', n: 1, ...more }] } });
    assert.deepEqual(receiptEffects(normalizeReceipt(auc({ t: POLE }))), { pack: { note_pole: 1 }, currants: 0 });
  });
});

describe('each way in', { skip: skipDb }, () => {
  const saved = {};
  let c;
  let n = 0;
  before(() => {
    const r = runMailFixture();
    assert.equal(r.error, undefined, r.error);
    c = r.copies;
    Object.assign(saved, { document: globalThis.document, fetch: globalThis.fetch, boot: globalThis.GRODDLE_MP_BOOT, mail: globalThis.groddlePlayerMail, auctions: globalThis.groddleAuctions });
    globalThis.document = fakePage().doc;
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
  });
  after(() => {
    globalThis.document = saved.document;
    globalThis.fetch = saved.fetch;
    globalThis.GRODDLE_MP_BOOT = saved.boot;
    globalThis.groddlePlayerMail = saved.mail;
    globalThis.groddleAuctions = saved.auctions;
  });

  /** A game with a Pick at 55 and a Cubimal called Old in the pack, the site answering `answers`. */
  async function game(answers) {
    n += 1;
    globalThis.fetch = async (url) => {
      const path = String(url).replace(/^.*\/groddle\/v1\//, '').replace(/\?.*$/, '');
      const empty = { letters: [], sent: [], receipts: [], deleted: [], active: [], ended: [], deliveries: [], listable: {}, rules: {}, now: Date.now() };
      return new Response(JSON.stringify(answers[path] ? { ...empty, ...answers[path] } : empty), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    const { playerMailFeature } = await import(`${features}/player-mail-feature.js?fresh=copy${n}`);
    const { auctionsFeature } = await import(`${features}/auctions-feature.js?fresh=copy${n}`);
    const inv = createInventory();
    for (const k of Object.keys(inv)) delete inv[k];
    addItem(inv, 'pick', 1);
    addItem(inv, 'npc_cubimal_chick', 1);
    const toolState = bindToolInventory(createToolConditionState(), inv);
    setToolRemaining(toolState, 'pick', 55, { copy: 0 });
    setCopyTag(toolState, 'npc_cubimal_chick', 0, 'Old');
    const applied = new Set();
    const engine = {
      mode: 'multiplayer', started: true, inv, toolState, pc: { currants: 100 }, mailMessages: () => [], deliverMail: (m) => m, recordSentMail: (m) => m, atMailbox: () => true,
      query: (hook, op) => (hook === 'ledgerReceipt' ? !applied.has(op) && Boolean(applied.add(op)) : null),
      mailMarksChanged() {}, save() {}, setData() {}, toast() {}, pushActivity() {}, playSound() {}, updateHud() {}, refreshPack() {},
    };
    for (const f of [playerMailFeature, auctionsFeature]) {
      f.init(engine);
      f.onTick(16, 0, engine);
    }
    const g = { mail: globalThis.groddlePlayerMail, auctions: globalThis.groddleAuctions, inv, toolState, engine };
    await g.mail.sync();
    await g.auctions.sync();
    return g;
  }

  const sees = (g) => ({ picks: toolCopies(g.toolState, 'pick').map((x) => x.remaining ?? x), chicks: copyTags(g.toolState, 'npc_cubimal_chick'), poles: copyTags(g.toolState, 'note_pole') });
  const FULL = 100;
  /** What was held keeps its own; what came has what was sent: a Pick at 7, the old letter's as new. */
  const WANT = { picks: [55, 7, FULL], chicks: ['Old', 'Biscuit'], poles: [POLE] };

  it('the receipt says the wear and words, cleaned, and nothing for a letter with none', () => {
    const items = [{ c: 'pick', n: 1, r: 7 }, { c: 'note_pole', n: 1, t: POLE }, { c: 'npc_cubimal_chick', n: 1, t: 'Biscuit' }, { c: 'note', n: 1, t: { title: 'Hello', body: 'From the hall', author: { id: 911, name: 'Bea' } } }, { c: 'pick', n: 1 }];
    assert.deepEqual(c.collect.map((x) => x.receipt.got.items[0]), items);
    assert.deepEqual(c.collectAuction.map((x) => x.receipt.got.items[0]), items);
    assert.deepEqual(c.receipts.map((x) => x.got.items[0]).slice(0, 5).sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : 1), [...items].sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
    assert.deepEqual(c.returned.receipt.got.items, [{ c: 'pick', n: 2, r: 9 }], 'back from the Post');
    assert.deepEqual(c.unsold.receipt.got.items, [{ c: 'npc_cubimal_chick', n: 1, t: 'Crumb' }], 'back from the Auction House');
  });

  it('taken on the website with the game open: the next sync', async () => {
    const receipts = c.collect.map((x) => x.receipt);
    const g = await game({ mail: { receipts } });
    assert.deepEqual(sees(g), WANT);
    assert.equal(g.engine.pc.currants, 125);
    assert.equal(copyTags(g.toolState, 'note')[0].lastEditor, 'player:911', 'a note keeps its writer');
    await g.mail.sync();
    assert.deepEqual(sees(g), WANT, 'listed again, applied once');
  });

  it('auction deliveries the same', async () => {
    const g = await game({ 'auctions/mine': { receipts: c.collectAuction.map((x) => x.receipt) } });
    assert.deepEqual(sees(g), WANT);
    await g.auctions.sync();
    assert.deepEqual(sees(g), WANT);
  });

  it('Receive in the game, an answer from an older site too (the letter\'s own words)', async () => {
    for (const older of [false, true]) {
      const answers = {};
      for (const [i, x] of c.collect.entries()) {
        const id = `c0${i.toString(16).padStart(14, '0')}`;
        const plain = { ...x.receipt, got: { ...x.receipt.got, items: x.receipt.got.items.map(({ c: cls, n: count }) => ({ c: cls, n: count })) } };
        answers[`mail/${id}/collect`] = { ...x, status: 'collected', receipt: older ? plain : x.receipt };
      }
      const g = await game(answers);
      for (const [i, x] of c.collect.entries()) {
        const id = `c0${i.toString(16).padStart(14, '0')}`;
        const m = { ledger: `mail-${id}-c`, attachment: { classTsid: x.letter.item.c, count: 1 }, currants: 5 };
        assert.equal(await g.mail.receive(m), true);
        assert.equal(await g.mail.receive(m), false);
      }
      assert.deepEqual(sees(g), WANT, older ? 'older site' : 'this site');
    }
  });

  it('a load, however late, and a kept copy of the save: once each', () => {
    for (const k of ['mail', 'auctions']) {
      const l = c.load[k];
      const back = k === 'mail';
      assert.deepEqual(l.second, l.first, 'a second load moves nothing');
      assert.deepEqual(l.keptTwice, l.first, 'nor a kept copy that has it');
      assert.deepEqual(l.kept, l.first, 'a kept copy without it takes the same');
      assert.equal(l.first.currants, back ? 125 : 100);
      assert.deepEqual(l.first.pack, { pick: back ? 5 : 3, npc_cubimal_chick: back ? 3 : 2, note_pole: 1, note: 1 });
      const picks = [...l.first.tools.pick.copies];
      assert.equal(picks[0], 55, 'the one held keeps its own');
      // The old letter's is new: null, or no value yet when it came last (js/tools.js fills it in).
      assert.deepEqual(picks.slice(1).filter((r) => r != null).sort(), back ? [7, 9, 9] : [7]);
      assert.deepEqual(l.first.tools.npc_cubimal_chick.tags.slice(1).sort(), back ? ['Biscuit', 'Crumb'] : ['Biscuit']);
      assert.equal(l.first.tools.npc_cubimal_chick.tags[0], 'Old');
      assert.deepEqual(l.first.tools.note_pole.tags, [POLE]);
      assert.equal(l.first.tools.note.tags[0].author.name, 'Bea');
    }
    // The game reads that save as its own.
    const s = JSON.parse(c.stored);
    const toolState = bindToolInventory(normalizeToolConditionState(s.systems.tools), { ...s.inventory });
    assert.deepEqual(copyTags(toolState, 'note_pole'), [POLE]);
    assert.deepEqual(copyTags(toolState, 'npc_cubimal_chick'), ['Old', 'Biscuit']);
    assert.deepEqual(toolCopies(toolState, 'pick').map((x) => x.remaining), [55, 7, FULL]);
  });
});
