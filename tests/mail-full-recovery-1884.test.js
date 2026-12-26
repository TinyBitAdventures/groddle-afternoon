/**
 * A full mailbox's lost letters come back (#1884). A save kept its first 250 letters ever and dropped each
 * new one as it came, with its goods still waiting at the site. This is one such save as it stands: 250 rows
 * (177 deleted, 73 kept, two of them sent, four holding something), 33 letters up to four days old waiting at
 * the site, from players and from nobody (goods sent back), and three auction deliveries. Made-up names.
 *
 * - The game (features/player-mail-feature.js take): on the first start every one comes in, though the save's
 *   seen list names them (the old game had "taken them in"); a save and a reload keep them; each is taken once.
 * - The site (src/LedgerMail.php, src/LedgerAuction.php) on a throwaway database: no cursor and no age hides a
 *   letter with something in it, over a hundred newer ones do not push it off the list, and goods taken on the
 *   website reach the pack however late the player comes back (Ledger::PENDING_FOR counted them applied).
 *
 * Run: node --test tests/mail-full-recovery-1884.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { page as fakePage } from './social-fake-dom.js';
import { runMailFixture, skipDb } from './fixtures/mail-inbox/run.mjs';
import { MAILBOX_KEEP, createMailboxState, deliverMail, listMailboxMessages, mailHolds, recordSentMail, unreadMailCount } from '../public/js/mailbox.js?v=4d3ac590';
import { createPlayerSave, restorePlayerSave, serializePlayerSave } from '../public/js/player-save.js?v=a654a7d8';
import { letterWaits } from '../public/js/player-mail.js?v=7bd91ab6';
import { takenMailIds } from '../public/js/phone/companion-data.js?v=32c98171';

const HOUR = 3_600_000;
const now = Date.now();
const NEWEST = now - 4.5 * 24 * HOUR;

/** The save's mailbox as the old game left it. */
function fullBox() {
  const messages = Array.from({ length: 250 }, (_, i) => {
    const at = NEWEST - (249 - i) * HOUR;
    const kept = i % 250 >= 177;
    return {
      id: `m${i}`, sender: 'Amp', text: `Old ${i}`, sentAt: at, deliveryAt: at, read: true,
      ...(kept ? {} : { deleted: true }),
      ...(i === 180 || i === 190 ? { outgoing: true, recipient: 'Bea' } : {}),
      ...(i >= 200 && i < 204 ? { currants: 5 } : {}),
    };
  });
  return createMailboxState({ messages, nextId: 400, totalReceived: 400 });
}

/** The same shape as the fixture's, for a machine with no database. */
function madeUp() {
  const letters = Array.from({ length: 33 }, (_, i) => {
    const kind = i % 3;
    const at = now - 96 * HOUR + i * 2.5 * HOUR;
    return {
      id: `ca${i.toString(16).padStart(14, '0')}`, box: 'in', from: kind === 0 ? { id: 0, name: 'Groddle Afternoon' } : { id: 911, name: 'Bea' }, to: { id: 920, name: 'Cal' },
      text: `Words ${i}`, item: kind === 2 ? null : { c: ['cherry', 'apple'][i % 2], n: 1 + i }, currants: kind === 1 ? 10 + i : 0, at, sent: at, collected: false, reply: null, read: false,
    };
  });
  const receipt = (op, x) => ({ op, gave: { items: [], currants: 0 }, got: { items: x.item ? [x.item] : [], currants: x.currants || 0 } });
  const deliveries = [0, 1, 2].map((i) => ({ id: `ab${i.toString(16).padStart(14, '0')}`, op: `auc-ab${i.toString(16).padStart(14, '0')}-d`, kind: ['purchased', 'cancelled', 'expired'][i], item: { c: 'cherry', n: 40 + i }, at: now - 90 * HOUR, collected: false }));
  return {
    get: { letters, sent: [], next: null, deleted: [], receipts: [], rules: {}, now },
    auctions: { active: [], ended: [], deliveries, receipts: [], listable: {}, rules: {}, now },
    collect: Object.fromEntries(letters.filter((x) => x.item || x.currants).map((x) => [x.id, { status: 'collected', receipt: receipt(`mail-${x.id}-c`, x), letter: { ...x, collected: true } }])),
    collectAuction: Object.fromEntries(deliveries.map((d) => [d.id, { status: 'collected', receipt: receipt(d.op, d), delivery: { ...d, collected: true } }])),
  };
}

/** The site, answering as `data` was recorded; it remembers what was taken. */
function fakeSite(data) {
  const taken = new Set();
  const calls = [];
  const fetch = async (url, init = {}) => {
    const path = String(url).replace(/^.*\/groddle\/v1\//, '').replace(/\?.*$/, '');
    const method = init.method || 'GET';
    calls.push(`${method} ${path}`);
    let out = {};
    const at = /^(mail|auctions)\/([0-9a-f]{16})\/collect$/.exec(path);
    if (at) {
      const rows = at[1] === 'mail' ? data.collect : data.collectAuction;
      const answer = rows[at[2]];
      out = taken.has(at[2]) ? { ...answer, status: 'done' } : answer;
      taken.add(at[2]);
    } else if (path === 'mail') {
      out = { ...data.get, receipts: [], letters: data.get.letters.map((x) => (taken.has(x.id) ? { ...x, collected: true } : x)) };
    } else if (path === 'auctions/mine') {
      out = { ...data.auctions, deliveries: data.auctions.deliveries.filter((d) => !taken.has(d.id)) };
    } else if (path === 'mail/read') out = { status: 'read', read: JSON.parse(init.body).ids, unread: 0 };
    return new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return { taken, calls, fetch };
}

let boots = 0;
/** One start of the game over a stored save: the real features, save shape and mailbox, wired as game.js wires them. */
async function boot(stored) {
  boots += 1;
  const { playerMailFeature } = await import(`../public/js/features/player-mail-feature.js?fresh=back${boots}`);
  const { auctionsFeature } = await import(`../public/js/features/auctions-feature.js?fresh=back${boots}`);
  const { tradeFeature } = await import(`../public/js/features/trade-feature.js?fresh=back${boots}`);
  const inv = {};
  const pc = { currants: 0 };
  const mailbox = createMailboxState();
  const slices = {};
  restorePlayerSave(JSON.parse(stored), inv, pc, { mailbox, features: slices });
  const notices = [];
  const engine = {
    mode: 'multiplayer', started: true, inv, pc,
    mailMessages: () => mailbox.messages,
    deliverMail: (m) => deliverMail(mailbox, { sentAt: now, ...m }),
    recordSentMail: (m) => recordSentMail(mailbox, m),
    atMailbox: () => true,
    query: (hook, ...args) => (hook === 'ledgerReceipt' ? tradeFeature.ledgerReceipt(...args) : null),
    toast: (t) => notices.push(t), mailMarksChanged() {}, save() {}, setData() {}, pushActivity() {}, playSound() {}, updateHud() {}, refreshPack() {},
  };
  playerMailFeature.init(engine);
  auctionsFeature.init(engine);
  playerMailFeature.restore(slices['player-mail'], engine);
  auctionsFeature.restore?.(slices.auctions, engine);
  tradeFeature.restore(slices.trade, engine);
  playerMailFeature.onTick(16, 0, engine);
  auctionsFeature.onTick(16, 0, engine);
  const sessions = { mail: globalThis.groddlePlayerMail, auctions: globalThis.groddleAuctions };
  await sessions.mail.sync();
  await sessions.auctions.sync();
  return {
    inv, pc, mailbox, notices, ...sessions,
    receive: (m) => (/^auc-/.test(m.ledger) ? auctionsFeature.mailReceive(m, engine) : playerMailFeature.mailReceive(m, engine)),
    store: () => serializePlayerSave(createPlayerSave({
      inventory: inv, player: pc,
      systems: { mailbox, features: { 'player-mail': playerMailFeature.save(engine), auctions: auctionsFeature.save?.(engine), trade: tradeFeature.save(engine) } },
    })),
  };
}

const inbox = (g) => listMailboxMessages(g.mailbox, { now: now + HOUR });
const back = (g) => inbox(g).filter((m) => m.playerMail || /^auc-/.test(m.ledger || ''));

async function recovers(data, { seen }) {
  const site = fakeSite(data);
  globalThis.fetch = site.fetch;
  const ids = data.get.letters.map((x) => x.id);
  assert.equal(ids.length, 33);
  const box = fullBox();
  assert.deepEqual([box.messages.length, box.messages.filter((m) => m.deleted).length, box.messages.filter((m) => m.outgoing).length, box.messages.filter(mailHolds).length], [250, 177, 2, 4]);
  let stored = serializePlayerSave(createPlayerSave({ inventory: {}, player: { currants: 0 }, systems: { mailbox: box, features: { 'player-mail': { seen: seen ? ids.map((id) => `pm-${id}`) : [], toldAt: now } } } }));

  const first = await boot(stored);
  assert.equal(back(first).filter((m) => m.playerMail).length, 33, 'every waiting letter');
  assert.equal(back(first).filter((m) => m.auction).length, 3, 'and every auction delivery');
  assert.equal(new Set(back(first).map((m) => m.id)).size, 36);
  assert.equal(inbox(first).filter((m) => /^Old/.test(m.text)).length, 71, 'nothing the player kept went');
  assert.equal(first.mailbox.messages.filter(mailHolds).length, 4 + 3 + data.get.letters.filter((x) => x.item || x.currants).length);
  assert.ok(back(first).every((m) => !m.read), 'none read');
  assert.ok(back(first).every((m) => m.attachmentsClaimed === (!m.attachment && !m.currants)), 'none marked taken');
  assert.deepEqual([Object.values(first.inv).reduce((a, b) => a + b, 0), first.pc.currants], [0, 0], 'nothing given yet');
  assert.equal(first.notices.filter((t) => /new messages/.test(t)).length, 1, 'told once, not 33 times');
  await first.mail.sync();
  await first.auctions.sync();
  assert.equal(back(first).length, 36, 'a second look adds none');

  stored = first.store();
  assert.equal(JSON.parse(stored).systems.mailbox.messages.length, MAILBOX_KEEP);
  const second = await boot(stored);
  assert.deepEqual(back(second).map((m) => m.id).sort(), back(first).map((m) => m.id).sort(), 'all still there after a save and a reload');
  assert.equal(unreadMailCount(second.mailbox, now + HOUR), 36);

  const want = { currants: 0 };
  const add = (x) => { if (x.item) want[x.item.c] = (want[x.item.c] || 0) + x.item.n; want.currants += x.currants || 0; };
  data.get.letters.forEach(add);
  data.auctions.deliveries.forEach(add);
  const goods = back(second).filter(mailHolds);
  for (const m of goods.slice(0, 10)) assert.equal(await second.receive(m), true);
  // The game closes with ten taken; the rest are taken after the next start.
  const third = await boot(second.store());
  assert.equal(back(third).length, 36);
  assert.equal(back(third).filter(mailHolds).length, goods.length - 10);
  for (const m of back(third).filter(mailHolds)) assert.equal(await third.receive(m), true);
  const has = (g) => ({ currants: g.pc.currants, cherry: g.inv.cherry, apple: g.inv.apple });
  assert.deepEqual(has(third), { currants: want.currants, cherry: want.cherry, apple: want.apple }, 'each letter\'s things once');
  assert.equal(site.taken.size, goods.length);
  for (const m of back(third).filter((x) => x.attachment)) await third.receive(m);
  assert.deepEqual(has(third), { currants: want.currants, cherry: want.cherry, apple: want.apple }, 'asked again, nothing more');
  const last = await boot(third.store());
  assert.deepEqual(has(last), has(third));
  assert.deepEqual([back(last).length, back(last).filter(mailHolds).length], [36, 0]);
}

describe('#1884 a full save gets its waiting letters back', () => {
  const saved = {};
  before(() => {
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

  it('though the save says it took them in', () => recovers(madeUp(), { seen: true }));
  it('and when it does not', () => recovers(madeUp(), { seen: false }));

  it('a letter the player read and lost, or deleted, does not come back', async () => {
    const data = madeUp();
    const [read, gone] = data.get.letters.filter((x) => !x.item && !x.currants);
    read.read = true;
    data.get.deleted = [gone.id];
    data.get.letters = data.get.letters.filter((x) => x !== gone);
    globalThis.fetch = fakeSite(data).fetch;
    const g = await boot(serializePlayerSave(createPlayerSave({ inventory: {}, player: {}, systems: { mailbox: fullBox(), features: { 'player-mail': { seen: [read, gone].map((x) => `pm-${x.id}`) } } } })));
    assert.equal(back(g).filter((m) => m.playerMail).length, 31);
    assert.ok(!back(g).some((m) => [read.id, gone.id].includes(m.playerMail)));
  });

  it('the phone shows them too, before the game has been started', () => {
    const { get } = madeUp();
    const save = { data: { entries: { playerState: JSON.stringify({ systems: { mailbox: { messages: [{ id: `pm-${get.letters[1].id}`, text: 'x', deleted: true }] }, features: { 'player-mail': { seen: get.letters.map((x) => `pm-${x.id}`) } } } }) } } };
    assert.ok(get.letters.every(letterWaits));
    assert.deepEqual([...takenMailIds(save, get)], [`pm-${get.letters[1].id}`], 'all but the one the save has as deleted');
  });

  describe('with the site\'s own answers', { skip: skipDb }, () => {
    let r;
    before(() => { r = runMailFixture(); });

    it('recovers all 33 and the auction deliveries, and the ledger holds them once', async () => {
      assert.equal(r.error, undefined, r.error);
      const s = r.stranded;
      assert.equal(s.auctions.deliveries.length, 3, 'days old, no cursor');
      assert.ok(Object.values(s.collect).every((x) => x.status === 'collected'));
      assert.ok(Object.values(s.again).every((x) => x === 'done'), 'taken once each');
      await recovers(s, { seen: true });
      const sum = (c) => [...s.get.letters, ...s.auctions.deliveries].reduce((n, x) => n + (x.item?.c === c ? x.item.n : 0), 0);
      assert.deepEqual([s.ledger.items.cherry, s.ledger.items.apple], [sum('cherry'), sum('apple')]);
    });

    it('lists what holds something before a hundred newer letters', () => {
      assert.deepEqual(r.page, { n: 100, old: 5, sorted: true });
    });

    it('gives the pack what was taken on the website, three days later, once', () => {
      assert.deepEqual(r.late.receipts, ['mail-fa00000000000001-c', 'auc-fb00000000000001-d']);
      assert.deepEqual(r.late.first, [1 + 3 + 4, 125]);
      assert.deepEqual(r.late.second, r.late.first);
    });
  });
});
