/**
 * Presents set down on a street are for whoever finds them (Austin 2026-12-25, from report #1828: a present hidden
 * for others that only its giver could see). Glitch's takeable_drop moved the bag_gift_box_wrapped itemstack with its
 * hiddenItems, and whoever picked it up had it, still wrapped (bag_gift_box_wrapped.js verbs.drop 174-193, verbs.pickup
 * 78-98). Ours: nobody is told who left it, and one set down at a home stays its owner's.
 *
 * - The game (features/drops-mp-feature.js with features/gifts-feature.js): sends the box and what is in it, keeps it
 *   from being given or unwrapped meanwhile, and applies each side once.
 * - The site (groddle-afternoon-site src/LedgerDrop.php settleBox, give): tests/fixtures/drops/ledger-drop-presents.php
 *   runs it on a throwaway MariaDB database.
 * - The realtime server: groddle-afternoon-server drops_presents_test.go.
 *
 * Run: node --test tests/street-presents.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { dropsMpFeature } from '../public/js/features/drops-mp-feature.js?fresh=presents';
import { giftsFeature } from '../public/js/features/gifts-feature.js?fresh=presents';
import { DROP_TEXT, normalizeGroundStack, shareReason } from '../public/js/drops-mp.js?v=76bde3af';
import { bindToolInventory, createToolConditionState } from '../public/js/tools.js?v=0ee68ad3';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { page } from './social-fake-dom.js';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const STREET = 'LA5101HF7F429V';
const WRAPPED = 'bag_gift_box_wrapped';
const TABLE = { items: { apple: { max: 100 }, cherry: { max: 100 }, bag_gift_box: { max: 1 } }, untradeable: { [WRAPPED]: 'no_trade' } };
const op = (n) => `drop-00000000000000${n}`;

describe('what goes down for everyone', () => {
  it('a present does on a public street, once the server carries what is inside; never at a home', () => {
    const at = (street, presents) => shareReason(WRAPPED, TABLE, { street, presents });
    assert.equal(at(STREET, true), '');
    assert.equal(at(STREET, false), 'present', 'a server from before keeps it the player\'s own');
    assert.equal(at('HOME_7', true), 'present');
    assert.equal(at('HOUSE_7', true), 'present');
  });
  it('says nothing of who left it', () => {
    const s = normalizeGroundStack({ id: op('a1'), c: WRAPPED, n: 1, x: 1, y: 2, at: 1 }, STREET, 9);
    assert.equal(s.subtitle, DROP_TEXT.present);
    assert.equal(s.by.id, 0);
    assert.doesNotMatch(DROP_TEXT.present, /[—–]|Glitch/);
  });
});

describe('the game sets one down and picks one up', () => {
  const handlers = {};
  const client = {
    state: 'online', street: STREET, me: { id: 7, name: 'Ada' }, players: [], sent: [],
    on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; },
    off() {},
    send(kind, payload) { this.sent.push([kind, payload]); return true; },
    emit(ev, msg) { for (const fn of handlers[ev] || []) fn(msg); },
  };
  const applied = new Set();
  const own = [];
  const toasts = [];
  let siteList = [];
  let host;
  const inv = { [WRAPPED]: 2 };
  const engine = {
    mode: 'multiplayer', started: true, streetTsid: STREET, dropTsid: STREET, inv,
    toolState: bindToolInventory(createToolConditionState(), inv),
    player: { x: 1000, y: 620 }, droppedItems: { version: 1, nextId: 1, streets: {} },
    query(hook, ...args) {
      if (hook === 'realtimeClient') return client;
      if (hook === 'ledgerReceipt') {
        if (applied.has(args[0])) return false;
        applied.add(args[0]);
        return true;
      }
      return host.query(hook, ...args);
    },
    collect: () => [], redrawDroppedStacks() {}, setData() {}, toast: (t) => toasts.push(t), pushActivity() {}, playSound() {}, floatText() {}, refreshPack() {}, save() {},
    dropWholePackStack: (c, x, y) => own.push([c, x, y]),
  };
  const settle = () => new Promise((r) => setTimeout(r, 30));
  const last = (kind) => client.sent.filter(([k]) => k === kind).at(-1)?.[1];
  const boxes = () => (giftsFeature.save()?.boxes || []).map((b) => b.id);
  const saved = {};

  before(async () => {
    for (const k of ['document', 'GRODDLE_MP_BOOT', 'fetch']) saved[k] = globalThis[k];
    const doc = page().doc;
    doc.baseURI = 'https://groddle.localhost/';
    globalThis.document = doc;
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.fetch = async (url) => {
      const body = String(url).includes('trade-items.json') ? TABLE : { drops: siteList, gifts: [] };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
    };
    host = createFeatureHost([giftsFeature, dropsMpFeature]);
    giftsFeature.init?.(engine);
    dropsMpFeature.init(engine);
    giftsFeature.restore({ boxes: [{ id: 'w1', items: [{ c: 'apple', n: 2 }], from: { id: 3, name: 'Cy' }, at: 1 }, { id: 'w2', items: [{ c: 'cherry', n: 3 }], at: 2 }], next: 3 }, engine);
    dropsMpFeature.onTick(16, 0, engine);
    await settle();
    client.emit('msg:ground_state', { street: STREET, stacks: [], notes: true, presents: true });
  });
  after(() => {
    for (const [k, v] of Object.entries(saved)) if (v === undefined) delete globalThis[k]; else globalThis[k] = v;
    delete globalThis.groddleDrops;
    delete globalThis.groddleGifts;
  });

  it('sends the box and what is in it; meanwhile it can\'t be given, unwrapped or dropped twice', async () => {
    assert.equal(host.query('sharedDrop', { classTsid: WRAPPED, count: 1, x: 1072, y: 600 }, engine), true);
    await settle();
    const d = last('ground_drop');
    assert.deepEqual([d.item, d.box, d.boxRef, d.x], [{ c: WRAPPED, n: 1 }, [{ c: 'cherry', n: 3 }], 'w2', 1072]);
    assert.equal(giftsFeature.packDropBlockReason(WRAPPED, engine), null, 'the other box may still go');
    assert.deepEqual(giftsFeature.giftBoxList(engine).map((b) => b.id), ['w1'], 'a Butler is not offered the one going down');
    assert.equal(giftsFeature.giftBoxToDrop(engine).id, 'w1');
    assert.equal(inv[WRAPPED], 2, 'the pack changes on the answer');
  });

  it('the answer takes that very box, once', () => {
    const ref = last('ground_drop').ref;
    const answer = { op: op('b1'), ref, status: 'settled', stack: { id: op('b1'), c: WRAPPED, n: 1, x: 1072, y: 600, at: 1 } };
    client.emit('msg:ground_dropped', answer);
    client.emit('msg:ground_dropped', answer);
    assert.equal(inv[WRAPPED], 1);
    assert.deepEqual(boxes(), ['w1']);
    assert.equal(toasts.some((t) => /Only you/.test(t)), false);
  });

  it('a street that will not have it: it goes down as the player\'s own, and stays in the pack until then', async () => {
    host.query('sharedDrop', { classTsid: WRAPPED, count: 1, x: 900, y: 600 }, engine);
    await settle();
    client.emit('msg:ground_dropped', { ref: last('ground_drop').ref, status: 'refused', why: 'type', stack: null });
    assert.deepEqual(own, [[WRAPPED, 900, 600]]);
    assert.deepEqual(boxes(), ['w1']);
  });

  it('a found one comes into the pack wrapped, with what is inside and nobody\'s name', () => {
    client.emit('msg:ground_added', { stack: { id: op('c1'), c: WRAPPED, n: 1, x: 1100, y: 600, at: 1 } });
    const target = { classId: 'dropped_item', state: { id: op('c1'), classTsid: WRAPPED, count: 1, shared: true } };
    assert.equal(host.query('sharedPickup', target, engine, 1), true);
    assert.deepEqual(last('ground_pickup'), { id: op('c1'), box: true }, 'the server hears this game takes a box whole');
    const got = { op: `${op('c1')}-t`, id: op('c1'), status: 'settled', item: { c: WRAPPED, n: 1 }, box: [{ c: 'apple', n: 5 }] };
    client.emit('msg:ground_taken', got);
    client.emit('msg:ground_taken', got);
    assert.equal(inv[WRAPPED], 2);
    const box = giftsFeature.save().boxes.at(-1);
    assert.deepEqual([box.items, box.from], [[{ c: 'apple', n: 5 }], undefined]);
  });

  it('an answer that never came is settled from the site\'s list, contents and all', async () => {
    siteList = [
      { op: op('d1'), side: 'dropped', id: op('d1'), item: { c: WRAPPED, n: 1, box: [{ c: 'apple', n: 2 }], ref: 'w1' } },
      { op: `${op('d2')}-t`, side: 'took', id: op('d2'), item: { c: WRAPPED, n: 1, box: [{ c: 'cherry', n: 9 }] }, why: 'pickup' },
    ];
    await globalThis.groddleDrops.sync();
    assert.equal(inv[WRAPPED], 2);
    assert.equal(boxes().includes('w1'), false);
    assert.deepEqual(giftsFeature.save().boxes.at(-1).items, [{ c: 'cherry', n: 9 }]);
  });

  it('game.js asks the street before it keeps a present the player\'s own', () => {
    const game = readFileSync(join(GAME_DIR, 'public/game.js'), 'utf8');
    const fn = game.slice(game.indexOf('function dropPackItem('), game.indexOf('function dropWholeStack('));
    assert.ok(fn.indexOf("features.query('packKeepsWhole', classTsid, engine)") > 0);
    assert.ok(fn.indexOf("features.query('packKeepsWhole', classTsid, engine)") < fn.indexOf('const whole = dropWholeStack('));
    assert.match(game, /dropWholePackStack\(classTsid, x, y\)/);
  });
});

function mysql() {
  if (process.env.GRODDLE_TEST_MYSQL) {
    const [host, user, pass] = process.env.GRODDLE_TEST_MYSQL.split(':');
    return { host, user, pass: pass || '' };
  }
  const file = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(file)) return null;
  const conf = readFileSync(file, 'utf8');
  const def = (k) => conf.match(new RegExp(`define\\(\\s*'${k}'\\s*,\\s*'([^']*)'`))?.[1];
  return def('DB_HOST') && def('DB_USER') ? { host: def('DB_HOST'), user: def('DB_USER'), pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!existsSync(join(SITE_DIR, 'src/LedgerDrop.php')) && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the site moves a present whole, once (LedgerDrop)', { skip: skipDb }, () => {
  let r;
  const INSIDE = [{ c: 'cherry', n: 3 }, { c: 'pick', n: 1, r: 40 }];
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/drops/ledger-drop-presents.php'), engineDir, SITE_DIR, 'run', db.host, db.user, db.pass], { timeout: 90000 }).toString());
    assert.equal(r.error, undefined, r.error);
  });

  it('the box and everything in it leave the dropper at once, and a retry moves nothing', () => {
    assert.deepEqual(r.start, { apple: 2, bag_gift_box: 2, cherry: 3, pick: 1, plank: 4 });
    assert.deepEqual([r.drop, r.dropAgain], [{ status: 'settled' }, { status: 'settled' }]);
    assert.deepEqual(r.afterDrop, { apple: 2, bag_gift_box: 1, plank: 4 });
    assert.deepEqual(r.afterDropAgain, r.afterDrop);
  });
  it('no list says what is inside', () => {
    assert.equal(r.list.length, 1);
    assert.doesNotMatch(JSON.stringify(r.list), /cherry|pick|box":/);
  });
  it('the first to find it has all of it, once; nobody else, and no part, and no "return" by another', () => {
    assert.deepEqual(r.take.box, INSIDE, 'a tool claimed fresher than the save says keeps its own wear');
    assert.deepEqual(r.takeAgain, r.take);
    assert.deepEqual([r.part.why, r.steal.why, r.late.why], ['stale', 'gone', 'gone']);
    assert.deepEqual(r.afterTake['9'], { bag_gift_box: 1, cherry: 3, pick: 1, plank: 1 });
    assert.deepEqual(r.afterTake['11'], { plank: 1 });
  });
  it('a save that missed either side catches up, once', () => {
    assert.deepEqual(r.isBoxDrop, [true, false]);
    assert.deepEqual(r.adaMissed[0].item, { c: WRAPPED, n: 1, box: INSIDE, ref: 'w2' });
    assert.deepEqual(r.adaCaught.systems.features.gifts.boxes.map((b) => b.id), ['w3']);
    assert.equal(r.adaCaught.inventory[WRAPPED], 1);
    assert.equal(r.adaCaughtTwice, true);
    assert.deepEqual(r.boMissed[0].item.box, INSIDE);
    assert.deepEqual(r.boCaught.systems.features.gifts.boxes[0].items, INSIDE);
    assert.deepEqual(r.boHoldings, { bag_gift_box: 1, cherry: 3, pick: 1, plank: 1 }, 'and the save holds just what the ledger gave');
  });
  it('one nobody finds comes back whole', () => {
    assert.deepEqual(r.back.box, [{ c: 'apple', n: 2 }]);
    assert.deepEqual(r.afterBack, { apple: 2, bag_gift_box: 1, plank: 4 });
  });
  it('refuses what the dropper does not have, a rare item, and what is no present', () => {
    assert.deepEqual([r.short.why, r.shortAgain.why, r.shortMovedNothing], ['short', 'short', true]);
    assert.equal(r.rare.why, 'type');
    assert.deepEqual(Object.entries(r.bad).filter(([, v]) => v !== true), []);
    assert.equal(r.dropped, true);
  });
});
