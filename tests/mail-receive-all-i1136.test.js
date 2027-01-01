/**
 * I1136: Receive all (js/mail-sweep-all.js; MailDialog.as 257-262, GSJS main.js doMailReceive 6742-6772):
 * every letter of the folder one after another, a parcel that does not fit whole stays whole, and only what
 * really came into the pack is said. The site part runs the real player mail feature against a fake site.
 * Run: node --test tests/mail-receive-all-i1136.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { page as fakePage } from './social-fake-dom.js';
import { RECEIVE_ALL_MISSES, RECEIVE_ALL_TEXT, receiveAllLine, receiveAllMail, waitingInLetters } from '../public/js/mail-sweep-all.js?v=48ecd4f4';
import { createMailboxState, deliverMail, listMailboxMessages, receiveMailAttachments } from '../public/js/mailbox.js?v=5629e4f6';

const words = { name: (c) => c[0].toUpperCase() + c.slice(1), price: (n) => `${n.toLocaleString('en-US')}c` };

/** A solo game: a mailbox, a pack that holds `slots` units of anything, a purse. */
function solo(letters, slots = 100) {
  const mail = createMailboxState();
  letters.forEach((m, i) => deliverMail(mail, { id: `m${i}`, sender: 'Amp', text: 'x', sentAt: 1000 - i, deliveryAt: 1000 - i, ...m }));
  const inv = {};
  const pc = { currants: 0 };
  const used = (extra = {}) => Object.values(inv).reduce((a, b) => a + b, 0) + Object.values(extra).reduce((a, b) => a + b, 0);
  const g = {
    mail, inv, pc, at: true, calls: 0,
    rows: () => listMailboxMessages(mail, { now: 2000 }),
    room: (c, n, added) => Math.min(n, Math.max(0, slots - used(added))),
    host: (more = {}) => ({
      rows: g.rows,
      here: () => g.at,
      room: g.room,
      has: (m) => ({ item: m.attachment ? inv[m.attachment.classTsid] || 0 : 0, currants: pc.currants }),
      receive: (m) => { g.calls += 1; receiveMailAttachments(mail, inv, pc, m.id, 2000); },
      ...more,
    }),
    ids: () => g.rows().map((m) => m.id),
  };
  return g;
}
const item = (classTsid, count, more = {}) => ({ attachment: { classTsid, count }, ...more });

describe('I1136: what waits', () => {
  it('lists the letters that hold something, in order, and which will not fit once the ones before are in', () => {
    const g = solo([item('sammich', 4), {}, { currants: 1200 }, item('plank', 40), item('seed', 12)], 20);
    const w = waitingInLetters(g.rows(), g.room);
    assert.deepEqual(w.map((x) => [x.id, x.fits]), [['m0', true], ['m2', true], ['m3', false], ['m4', true]]);
    assert.equal(RECEIVE_ALL_TEXT.title(1), 'Waiting in 1 letter');
  });
  it('two parcels that fit alone but not together: the second says so', () => {
    const g = solo([item('plank', 15), item('cherry', 15)], 20);
    assert.deepEqual(waitingInLetters(g.rows(), g.room).map((x) => x.fits), [true, false]);
  });
  it('an auction letter goes by its subject, any other by its sender; a taken or sent one is not listed', () => {
    const rows = [
      { id: 'a', sender: 'Auctions', subject: 'Your auction purchase', auction: 'purchased', attachment: { classTsid: 'cherry', count: 1 } },
      { id: 'b', sender: 'Fern', subject: 'Hi', currants: 5 },
      { id: 'c', sender: 'Fern', currants: 5, attachmentsClaimed: true },
      { id: 'd', sender: 'You', currants: 5, outgoing: true },
    ];
    assert.deepEqual(waitingInLetters(rows).map((w) => w.from), ['Your auction purchase', 'Fern']);
  });
});

describe('I1136: collecting', () => {
  it('takes what fits, leaves a parcel that does not fit whole, and tries the ones after it', async () => {
    const g = solo([item('sammich', 4), { currants: 1200 }, item('plank', 40, { currants: 7 }), item('seed', 12)], 20);
    const r = await receiveAllMail(g.ids(), g.host());
    assert.deepEqual(g.inv, { sammich: 4, seed: 12 });
    assert.equal(g.pc.currants, 1200, 'the currants beside a parcel that stays, stay with it');
    assert.deepEqual([r.got.length, r.noRoom, r.failed, r.left], [3, 1, 0, 0]);
    assert.deepEqual(waitingInLetters(g.rows(), g.room).map((w) => w.item.count), [40]);
    assert.equal(receiveAllLine(r, words), 'Received 4× Sammich, 12× Seed and 1,200c. 1 letter keeps its parcel: there is no room in your pack.');
  });
  it('a second run, or two at once, gives nothing twice', async () => {
    const g = solo([item('sammich', 4), { currants: 50 }]);
    const ids = g.ids();
    await Promise.all([receiveAllMail([...ids, ...ids], g.host()), receiveAllMail(ids, g.host())]);
    const again = await receiveAllMail(ids, g.host());
    assert.deepEqual([g.inv.sammich, g.pc.currants, again.got.length], [4, 50, 0]);
    assert.equal(receiveAllLine(again, words), 'Nothing was received.');
  });
  it('walking off (or shutting the window) stops it, and it says how many still wait', async () => {
    const g = solo([item('sammich', 1), item('sammich', 2), item('sammich', 3)]);
    const r = await receiveAllMail(g.ids(), g.host({ each: () => { g.at = false; } }));
    assert.deepEqual([g.inv.sammich, r.got.length, r.left], [1, 1, 2]);
    assert.equal(receiveAllLine(r, words), 'Received 1× Sammich. 2 letters still wait at the mailbox.');
  });
  it('an answer that brought nothing is not reported, and a dead connection is asked only so often', async () => {
    const g = solo(Array.from({ length: 9 }, () => item('sammich', 1)));
    let asked = 0;
    const r = await receiveAllMail(g.ids(), g.host({ receive: async () => { asked += 1; if (asked % 2) throw new Error('offline'); return true; } }));
    assert.equal(asked, RECEIVE_ALL_MISSES);
    assert.deepEqual([r.got.length, r.failed, r.left], [0, 3, 6]);
    assert.match(receiveAllLine(r, words), /^Nothing was received\. 3 letters could not be collected\. Try again in a moment\. 6 letters still wait/);
  });
  it('the connection drops half way: the message has only what came', async () => {
    const g = solo([item('sammich', 2), item('cherry', 3), item('plank', 1)]);
    const real = g.host().receive;
    const r = await receiveAllMail(g.ids(), g.host({ receive: async (m) => { if (m.id === 'm0') real(m); else throw new Error('offline'); } }));
    assert.equal(receiveAllLine(r, words), 'Received 2× Sammich. 2 letters could not be collected. Try again in a moment.');
  });
  it('a long haul names five kinds and counts the rest; the same thing from many letters is one part', () => {
    const got = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'a'].map((c) => ({ item: { classTsid: c, count: 2 }, currants: 1 }));
    assert.equal(receiveAllLine({ got, noRoom: 0, failed: 0, left: 0 }, words), 'Received 4× A, 2× B, 2× C, 2× D, 2× E, 2 other kinds of thing and 8c.');
  });
  it('no dashes in what a player reads', () => {
    const all = [...Object.values(RECEIVE_ALL_TEXT).filter((t) => typeof t === 'string'), receiveAllLine({ got: [], noRoom: 2, failed: 1, left: 1 }, words)];
    for (const t of all) assert.doesNotMatch(t, /[\u2013\u2014]/);
  });
});

describe("I1136: a player's letters, through the site", () => {
  const hex = (n) => n.toString(16).padStart(16, '0');
  it('each settled once however often it is asked, even when the answer was lost', async () => {
    const calls = [];
    const mail = createMailboxState();
    const collected = new Set();
    const applied = new Set();
    const receipt = (id) => ({ op: `mail-${id}-c`, got: { items: [{ c: 'apple', n: 3 }], currants: 5 } });
    let lose = '';
    const saved = { document: globalThis.document, fetch: globalThis.fetch, boot: globalThis.GRODDLE_MP_BOOT, mail: globalThis.groddlePlayerMail };
    globalThis.document = fakePage().doc;
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.fetch = async (url) => {
      calls.push(String(url));
      const id = String(url).match(/mail\/([0-9a-f]{16})\/collect/)?.[1];
      if (id) {
        collected.add(id);
        if (lose === id) { lose = ''; throw new TypeError('Failed to fetch'); }
        return new Response(JSON.stringify({ status: 'collected', letter: { id, item: { c: 'apple', n: 3 }, currants: 5 }, receipt: receipt(id) }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return new Response(JSON.stringify({ letters: [], sent: [], receipts: [...collected].map(receipt), now: Date.now() }), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    try {
      const inv = {};
      const pc = { currants: 0 };
      const engine = {
        mode: 'multiplayer', started: true, inv, pc, mailMessages: () => mail.messages, atMailbox: () => true,
        deliverMail: (row) => deliverMail(mail, row), recordSentMail: (row) => row, mailMarksChanged() {}, save() {}, setData() {}, toast() {}, pushActivity() {}, playSound() {}, updateHud() {}, refreshPack() {},
        query: (q, a) => {
          if (q === 'ledgerReceipt') { if (applied.has(a)) return false; applied.add(a); return true; }
          return q === 'packRoom' ? 99 : null;
        },
      };
      const { playerMailFeature } = await import('../public/js/features/player-mail-feature.js?fresh=i1136');
      playerMailFeature.init(engine);
      playerMailFeature.onTick(16, 0, engine);
      for (const n of [1, 2, 3]) deliverMail(mail, { id: `pm-${n}`, sender: 'Ada', text: 'x', sentAt: n, deliveryAt: n, playerMail: hex(n), ledger: `mail-${hex(n)}-c`, attachment: { classTsid: 'apple', count: 3 }, currants: 5, express: false });
      const host = {
        rows: () => listMailboxMessages(mail, { now: 10 }), here: () => true, room: () => 99,
        has: () => ({ item: inv.apple || 0, currants: pc.currants }),
        receive: (m) => playerMailFeature.mailReceive(m, engine, { quiet: true }),
      };
      lose = hex(2);
      const ids = host.rows().map((m) => m.id);
      const r = await receiveAllMail(ids, host);
      assert.deepEqual([r.got.length, r.failed], [2, 1], `asked ${calls.length} times`);
      assert.deepEqual([inv.apple, pc.currants], [6, 10]);
      await receiveAllMail(ids, host);
      await globalThis.groddlePlayerMail.sync();
      await receiveAllMail(ids, host);
      assert.deepEqual([inv.apple, pc.currants], [9, 15], 'the lost one came once, and nothing came twice');
      assert.equal(host.rows().filter((m) => !m.attachmentsClaimed).length, 0);
    } finally {
      globalThis.document = saved.document;
      globalThis.fetch = saved.fetch;
      globalThis.GRODDLE_MP_BOOT = saved.boot;
      globalThis.groddlePlayerMail = saved.mail;
    }
  });
});

describe('I1136: the mail window', () => {
  const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
  it('one press at a time, only at a mailbox, and each letter by the way Receive takes', () => {
    assert.match(game, /async function receiveAllLetters\(\) \{\n\s*if \(mailReceivingAll \|\| !mailboxAt \|\| !isMailboxOpen\(\)\) return;/);
    assert.match(game, /if \(message\.ledger\) await features\.query\('mailReceive', message, engine, \{ quiet: true \}\);\n\s*else receiveMailAttachments\(mailboxState, inv, pc, message\.id, Date\.now\(\)\);/);
    assert.match(game, /\$\{mailboxAt \? `<div class="mail-waiting-foot">/);
  });
});
