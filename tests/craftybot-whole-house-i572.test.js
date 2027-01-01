/**
 * I572 (W6, G1338, Austin Option A): Crafty Bot reaches the whole house online.
 *
 * Verifies:
 *  1. PHP syntax & route wiring (CraftyStorage.php + HomeStreet.php).
 *  2. Server-side owner-only auth, house-only scope (no other player's house,
 *     Tower, Apartment, Treehouse or Group Hall), atomic deduction, idempotency
 *     replay, concurrent stale-count refusal, and SDB visitor-sale race safety.
 *  3. Client-side craftybot-feature.js online whole-house storage sync, crafting
 *     from cabinets and shared floor drops on OTHER floors, selling-SDB atomic
 *     take, stale-refusal reconciliation, mid-flight cancel safety, and solo/offline
 *     fallback.
 *
 * Run: node --test tests/craftybot-whole-house-i572.test.js
 */
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as C from '../public/js/craftybot.js?v=b6c0ba8b';
import { craftybotFeature } from '../public/js/features/craftybot-feature.js?v=16720014';
import { homesFeature } from '../public/js/features/homes-feature.js?v=ffc9138c';
import { HAS_SITE, sitePath } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { runPhpHarness } from './crafty-storage-harness.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG = join(ROOT, 'public/assets/content/craftybot-specs.json');

before(() => {
  C.setCraftybotSpecs(JSON.parse(readFileSync(CATALOG, 'utf8')).specs);
});

/* ------------------------------------------------------------------ */
/* 1. PHP syntax & route wiring                                        */
/* ------------------------------------------------------------------ */

describe('I572 server: PHP syntax and authenticated owner-only routes', () => {
  it('CraftyStorage.php and HomeStreet.php pass php -l', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    for (const file of ['src/CraftyStorage.php', 'src/HomeStreet.php']) {
      const r = spawnSync(PHP, ['-l', sitePath(file)], { encoding: 'utf8' });
      assert.equal(r.status, 0, `${file} failed php -l: ${r.stderr || r.stdout}`);
    }
  });

  it('HomeStreet.php registers signed-in owner-only routes with Logins::guard on mutations', (t) => {
    if (!HAS_SITE) return t.skip('no site checkout');
    const src = readFileSync(sitePath('src/HomeStreet.php'), 'utf8');
    assert.match(src, /#\[Route\(Method::Get,\s*CraftyStorage::ROUTE_LIST,\s*policy:\s*new Policy\(Access::SignedIn\)\)\]/);
    assert.match(src, /#\[Route\(Method::Post,\s*CraftyStorage::ROUTE_TAKE,\s*policy:\s*new Policy\(Access::SignedIn\)\)\]/);
    assert.match(src, /#\[Route\(Method::Post,\s*CraftyStorage::ROUTE_WEAR,\s*policy:\s*new Policy\(Access::SignedIn\)\)\]/);
    assert.match(src, /function craftyTake[\s\S]*?Logins::guard\(\$request,\s*\$me\)/);
    assert.match(src, /function craftyWear[\s\S]*?Logins::guard\(\$request,\s*\$me\)/);
    assert.match(src, /function craftyStorage[\s\S]*?groddle_crafty_forbidden/);
  });
});

/* ------------------------------------------------------------------ */
/* 2. PHP server-side CraftyStorage logic (auth, scope, atomicity)     */
/* ------------------------------------------------------------------ */

describe('I572 server: CraftyStorage auth, whole-house listing, and atomic anti-dupe transactions', () => {
  it('enforces owner-only house scope and rejects other players, Towers, Halls and public streets', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    const r = runPhpHarness('pure');
    assert.deepEqual(r.streets, ['HOUSE-7', 'HOUSE-7-1', 'HOUSE-7-2']);
    assert.equal(r.own0, 0);
    assert.equal(r.own1, 1);
    assert.equal(r.own2, 2);
    assert.equal(r.otherHouse, null, 'never another player house');
    assert.equal(r.tower, null, 'never a Tower');
    assert.equal(r.hall, null, 'never a Group Hall');
    assert.equal(r.public, null, 'never a public street');
    assert.deepEqual(r.badOwnerTake, { error: 'forbidden' });
    assert.equal(r.towerUidTake, null, 'Tower/Apartment/Treehouse UIDs rejected');
    assert.deepEqual(r.badOwnerWear, { error: 'forbidden' });
  });

  it('lists all floors of the owner house only, excludes listed furniture & foreign drops, and reconciles pending SDB sales', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    const r = runPhpHarness('list');
    assert.equal(r.owner, 7);
    assert.equal(r.floors, 3);
    const byId = Object.fromEntries(r.items.map((it) => [it.id, it]));
    // Floor 0 SDB 20 had 5, visitor bought 3 pending -> only 2 available!
    assert.equal(byId['sdb:20'].count, 2);
    assert.equal(byId['sdb:20'].selling, true);
    // Floor 0 cabinet 21
    assert.equal(byId['cab:21:0'].cls, 'plank');
    assert.equal(byId['cab:21:0'].count, 10);
    // Furniture-listed SDB 22 is excluded
    assert.equal(byId['sdb:22'], undefined, 'listed furniture excluded');
    // Floor 1 cabinet 14 & SDB 15 & shared floor drop
    assert.equal(byId['cab:14:0@1'].cls, 'cherry');
    assert.equal(byId['cab:14:0@1'].count, 6);
    assert.equal(byId['cab:14:1@1'].cls, 'ore_grinder');
    assert.deepEqual(byId['cab:14:1@1'].points, [25]);
    assert.equal(byId['sdb:15@1'].cls, 'grain');
    assert.equal(byId['sdb:15@1'].count, 8);
    assert.equal(byId['drop-00000000000000f1'].floor, 1);
    assert.equal(byId['drop-00000000000000f1'].count, 4);
    // Foreign house, Tower and Group Hall drops NEVER appear
    assert.equal(byId['drop-00000000000000b9'], undefined, 'other player house excluded');
    assert.equal(byId['drop-00000000000000e0'], undefined, 'Tower excluded');
    assert.equal(byId['drop-00000000000000e5'], undefined, 'Group Hall excluded');
  });

  it('deducts cabinet atomically with FOR UPDATE, enforces idempotency and refuses concurrent stale takes', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    const r = runPhpHarness('take_cabinet_and_concurrency');
    assert.equal(r.r1.status, 'settled');
    assert.equal(r.r1.taken, 3);
    assert.equal(r.r1.remaining, 3);
    assert.equal(r.r1Again.status, 'settled');
    assert.equal(r.r1Again.again, true, 'replay returns idempotent result without double deduction');
    assert.equal(r.rStale.status, 'refused');
    assert.equal(r.rStale.why, 'stale', 'concurrent second take with stale expectedCount refused');
    assert.equal(r.rStale.available, 3);
    assert.equal(r.r2.status, 'settled');
    assert.equal(r.r2.taken, 3);
    assert.equal(r.r2.remaining, 0);
    assert.equal(r.rEmpty.status, 'refused');
    assert.equal(r.rEmpty.why, 'gone');
    assert.equal(r.savedSlot, null, 'emptied cabinet slot cleared in stored save');
    assert.equal(r.savedInvCherry, 6, 'holdings conserved in stored save (no loss on client crash)');
    assert.ok(r.forUpdateLocks >= 4, 'FOR UPDATE row locks acquired');
  });

  it('serializes against concurrent visitor SDB purchases and prevents dupes', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    const r = runPhpHarness('sdb_visitor_race');
    assert.equal(r.rStale.status, 'refused');
    assert.equal(r.rStale.why, 'stale');
    assert.equal(r.rStale.available, 2, 'visitor pending purchase deducted before Crafty Bot take');
    assert.equal(r.rOk.status, 'settled');
    assert.equal(r.rOk.taken, 2);
    assert.equal(r.rOk.remaining, 0);
    assert.equal(r.rawDisplayCount, 3, 'raw save keeps 3 for visitor catchUp so total is exact (3 + 2 = 5)');
    assert.equal(r.boxSelling, 0, 'empty selling SDB stops selling immediately');
    assert.equal(r.rListed.status, 'refused');
    assert.equal(r.rListed.why, 'for_sale');
    assert.ok(r.lockedBoxRow >= 2, 'groddle_home_boxes row locked FOR UPDATE');
  });

  it('takes and wears own upper-floor shared drops and refuses foreign/Tower/Hall drops', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    const r = runPhpHarness('drop_and_auth');
    assert.equal(r.rOwn.status, 'settled');
    assert.equal(r.rOwn.taken, 3);
    assert.equal(r.rOwn.remaining, 1);
    assert.equal(r.rOwn.op, 'drop-00000000000000f1-t4');
    assert.equal(r.dropRemaining, 1);
    assert.equal(r.ledgerCherry, 14, 'owner ledger credited for 3 taken off shared floor');
    assert.equal(r.rOther.status, 'refused');
    assert.equal(r.rOther.why, 'place');
    assert.equal(r.rTower.status, 'refused');
    assert.equal(r.rTower.why, 'place');
    assert.equal(r.rHall.status, 'refused');
    assert.equal(r.rHall.why, 'place');
    assert.equal(r.wCab.status, 'settled');
    assert.equal(r.wCab.r, 15);
    assert.equal(r.wCab.broke, false);
    assert.equal(r.wDrop.status, 'settled');
    assert.equal(r.wDrop.r, 0);
    assert.equal(r.wDrop.broke, true);
    assert.equal(r.dropToolPoints, 0);
    assert.equal(r.wForeign.status, 'refused');
    assert.equal(r.wForeign.why, 'place');
  });

  it('I755: the Tower by the same tests: built and finished floors only, sales, listings, stale counts, one settle an op', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    const r = runPhpHarness('tower');
    assert.deepEqual([r.unbuilt[0].floors, r.unbuilt[0].items, r.unbuilt[1].why], [0, [], 'place'], 'no Tower, nothing to take');
    assert.equal(r.list.place, 'tower');
    assert.equal(r.list.floors, 2, 'the floor going up is not one of them');
    const byId = Object.fromEntries(r.list.items.map((it) => [it.id, it]));
    assert.deepEqual(Object.keys(byId).sort(), ['cab:1:0@t0', 'cab:1:0@t1', 'cab:1:1@t0', 'drop-00000000000000e0', 'sdb:2@t0'], 'no house rows, no unfinished floor, no listed box');
    assert.deepEqual([byId['sdb:2@t0'].count, byId['sdb:2@t0'].selling], [2, true], 'less what a visitor bought');
    assert.equal(r.house.place, 'house');
    assert.ok(r.house.items.every((it) => !it.id.includes('@t') && it.id !== 'drop-00000000000000e0'), 'and the house never lists the Tower');
    assert.deepEqual([r.badPlace, r.wrongTag, r.houseWithTowerTag], [null, null, null], 'a request names one building and means it');
    assert.deepEqual([r.cab.status, r.cab.taken, r.cab.remaining], ['settled', 4, 2]);
    assert.equal(r.cabAgain.again, true);
    assert.deepEqual([r.cabStale.why, r.cabStale.available], ['stale', 2]);
    assert.deepEqual([r.boxStale.why, r.boxStale.available], ['stale', 2]);
    assert.deepEqual([r.box.status, r.box.taken, r.box.remaining], ['settled', 2, 0]);
    assert.equal(r.selling, 0, 'sold out: it stops selling');
    assert.equal(r.listed.why, 'for_sale');
    assert.equal(r.unfinished.why, 'place');
    assert.deepEqual([r.drop.status, r.drop.taken, r.drop.remaining], ['settled', 2, 5]);
    assert.equal(r.houseDrop.why, 'place', 'a house floor is not the Tower');
    assert.deepEqual([r.wear.status, r.wear.r], ['settled', 15]);
    // Nothing made, nothing lost: what left the boxes is in the stored pack, and only once.
    assert.deepEqual([r.pack.cherry, r.pack.lemon, r.pack.grain, r.pack.plank], [4, 2, undefined, undefined]);
    assert.deepEqual(r.floor0.map((p) => p.display?.count ?? p.contents[0].count), [2, 3, 4], 'the visitor\'s 3 Lemons wait for the catch-up');
    assert.equal(r.ground.count, 9);
  });

  it('red-team v0.118.0: refuses pending key-holder cabinet put clamp-to-zero dupes and preserves worn tool points on take', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    const r = runPhpHarness('redteam_v01180_anti_exploit');
    assert.equal(r.rKeyholder.status, 'refused');
    assert.equal(r.rKeyholder.why, 'stale', 'pending key-holder deposit refuses as stale instead of clamping to zero');
    assert.equal(r.rWorn.status, 'settled');
    assert.deepEqual(r.rWorn.points, [25], 'response returns exact taken tool wear');
    assert.equal(r.packGrinderCount, 1);
    assert.deepEqual(r.packGrinderCopies, [25], 'stored save preserves exact 25 wear so reload never repairs tool');
  });
});

/* ------------------------------------------------------------------ */
/* 3. Client-side craftybot-feature.js online whole-house integration  */
/* ------------------------------------------------------------------ */

const flushAsync = () => new Promise((r) => setTimeout(r, 15));

function makeOnlineEngine({ mode = 'multiplayer', applied = new Set() } = {}) {
  const counts = { saves: 0 };
  return {
    mode,
    started: true,
    streetTsid: 'RH_HOME_INT',
    dropTsid: 'RH_HOME_INT',
    inv: {},
    pc: { xp: 0, imagination: 0 },
    toolState: {},
    groundY: 620,
    droppedItems: { version: 1, nextId: 10, streets: {} },
    learnedSkills: [],
    questState: { completed: [] },
    unlockedAchievements: [],
    player: { x: 700, y: 620 },
    param: () => null,
    homeContext: () => ({ inHome: true, owned: true }),
    query(hook, ...args) {
      if (hook === 'ledgerReceipt') {
        if (applied.has(args[0])) return false;
        applied.add(args[0]);
        return true;
      }
      return null;
    },
    collect: () => [],
    save() { counts.saves += 1; },
    refreshPack() {},
    refreshHomeScene() {},
    droppedItemsChanged() {},
    redrawDroppedStacks() {},
    setData() {},
    toast() {},
    pushActivity() {},
    playSound() {},
    floatText() {},
    say() {},
    prompt() {},
    achievement() {},
    _counts: counts,
  };
}

function advanceUntil(botFn, worldFn, from, until, { stepMs = 200, maxMs = 120_000 } = {}) {
  for (let t = from; t <= from + maxMs; t += stepMs) {
    const w = worldFn();
    C.advanceCraftybot(botFn(), t, w);
    w.flush();
    if (until(t)) return t;
  }
  return null;
}

describe('I572 client: online Crafty Bot reaches other rooms atomically', () => {
  const prevDoc = globalThis.document;
  const prevBoot = globalThis.GRODDLE_MP_BOOT;
  const prevFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.document = { baseURI: 'https://groddle.localhost/', hidden: true };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    homesFeature.restore({ decor: { starterKit: true, placed: [] } });
    craftybotFeature._resetRemoteHouse();
  });

  after(() => {
    homesFeature.restore({});
    craftybotFeature._resetRemoteHouse();
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevBoot === undefined) delete globalThis.GRODDLE_MP_BOOT;
    else globalThis.GRODDLE_MP_BOOT = prevBoot;
    if (prevFetch === undefined) delete globalThis.fetch;
    else globalThis.fetch = prevFetch;
  });

  it('crafts an Apple online using Cherries stored in a cabinet on Floor 1 while standing on Floor 0', async () => {
    const serverCab = { count: 6 };
    const calls = [];
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      const body = opts.body ? JSON.parse(opts.body) : null;
      calls.push({ url: u, method: opts.method || 'GET', body });
      if (u.endsWith('/homes/crafty/storage')) {
        return {
          ok: true, status: 200, headers: { get: () => null },
          json: async () => ({
            owner: 7, floors: 2, version: 5,
            items: serverCab.count > 0 ? [{ kind: 'cab', id: 'cab:14:0@1', floor: 1, pid: 14, slot: 0, cls: 'cherry', count: serverCab.count, x: 500 }] : [],
          }),
        };
      }
      if (u.endsWith('/homes/crafty/take')) {
        assert.equal(body.kind, 'cab');
        assert.equal(body.floor, 1);
        assert.equal(body.pid, 14);
        assert.equal(body.slot, 0);
        assert.equal(body.expectedCount, serverCab.count);
        assert.match(body.op, /^cb-[0-9a-f]{16}$/);
        const taken = Math.min(body.n, serverCab.count);
        serverCab.count -= taken;
        return {
          ok: true, status: 200, headers: { get: () => null },
          json: async () => ({ status: 'settled', kind: 'cab', id: body.id, cls: body.cls, taken, remaining: serverCab.count }),
        };
      }
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({}) };
    };

    const engine = makeOnlineEngine();
    // Floor 0 has ONLY the Fruit Changing Machine; ZERO Cherries on Floor 0 or in pack!
    engine.droppedItems.streets.RH_HOME_INT = [{ id: 'world-item-3', streetTsid: 'RH_HOME_INT', classTsid: 'fruit_changing_machine', count: 1, x: 740, y: 620 }];
    craftybotFeature.restore({ owned: true, where: 'interior', floor: 0, x: 700, clock: 1000 });
    const bot = () => craftybotFeature._state().bot;
    const world = () => craftybotFeature._world(engine);

    // Before sync: 0 Cherries visible locally.
    assert.equal(world().count('cherry'), 0);
    // Sync whole-house storage online.
    assert.equal(await craftybotFeature._syncHouseStorage(engine, { force: true }), true);
    assert.equal(world().count('cherry'), 6, 'sees Cherries in Floor 1 cabinet');
    assert.equal(world().find('cherry').id, 'cab:14:0@1');

    // Queue 1 Apple -> bot walks to Floor 1 cabinet's x and posts atomic take!
    C.advanceCraftybot(bot(), 2500, world());
    C.setJobTotal(bot(), world(), 'apple', 1);
    const tAsked = advanceUntil(bot, world, 2500, () => Boolean(bot().awaiting), { maxMs: 30_000 });
    assert.ok(tAsked, 'bot walked and issued async atomic server take');
    assert.equal(bot().awaiting.id, 'cab:14:0@1');
    await flushAsync();

    // Server settled 3 Cherries -> held by bot, 3 left in Floor 1 cabinet, 0 leaked to pack.
    assert.equal(serverCab.count, 3);
    assert.equal(bot().queue[0].holder.general.cherry.count, 3);
    assert.equal(engine.inv.cherry, undefined);
    assert.equal(world().count('cherry'), 3);

    // Finish crafting the Apple!
    const tDone = advanceUntil(bot, world, tAsked, () => bot().queue[0].crafted === 1);
    assert.ok(tDone, 'Apple crafted from Floor 1 cabinet Cherries');
    assert.equal(calls.filter((c) => c.url.endsWith('/homes/crafty/take')).length, 1);
  });

  it('fetches a shared floor drop on Floor 2 while owner stands on Floor 0 and records ledgerReceipt', async () => {
    const applied = new Set();
    const DROP_ID = 'drop-00000000000000d2';
    let dropLeft = 3;
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      const body = opts.body ? JSON.parse(opts.body) : null;
      if (u.endsWith('/homes/crafty/storage')) {
        return {
          ok: true, status: 200, headers: { get: () => null },
          json: async () => ({
            owner: 7, floors: 3, version: 8,
            items: dropLeft > 0 ? [{ kind: 'drop', id: DROP_ID, floor: 2, street: 'HOUSE-7-2', cls: 'cherry', count: dropLeft, x: 700, y: 620, wear: null }] : [],
          }),
        };
      }
      if (u.endsWith('/homes/crafty/take')) {
        const taken = Math.min(body.n, dropLeft);
        dropLeft -= taken;
        return {
          ok: true, status: 200, headers: { get: () => null },
          json: async () => ({ status: 'settled', kind: 'drop', op: `${DROP_ID}-t`, id: DROP_ID, cls: 'cherry', taken, remaining: dropLeft }),
        };
      }
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({}) };
    };

    const engine = makeOnlineEngine({ applied });
    engine.droppedItems.streets.RH_HOME_INT = [{ id: 'world-item-3', streetTsid: 'RH_HOME_INT', classTsid: 'fruit_changing_machine', count: 1, x: 740, y: 620 }];
    craftybotFeature.restore({ owned: true, where: 'interior', floor: 0, x: 700, clock: 1000 });
    const bot = () => craftybotFeature._state().bot;
    const world = () => craftybotFeature._world(engine);

    await craftybotFeature._syncHouseStorage(engine, { force: true });
    assert.equal(world().count('cherry'), 3);
    C.advanceCraftybot(bot(), 2500, world());
    C.setJobTotal(bot(), world(), 'apple', 1);
    const tAsked = advanceUntil(bot, world, 2500, () => Boolean(bot().awaiting), { maxMs: 30_000 });
    assert.ok(tAsked);
    await flushAsync();

    assert.ok(applied.has(`${DROP_ID}-t`), 'drop trade receipt recorded once');
    assert.equal(dropLeft, 0);
    assert.ok(advanceUntil(bot, world, tAsked, () => bot().queue[0].crafted === 1));
    assert.equal(engine.inv.cherry, undefined, 'never duplicated into pack');
  });

  it('refuses cleanly on 409 stale when a visitor buys from a selling SDB concurrently (zero dupes)', async () => {
    let takeAttempts = 0;
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.endsWith('/homes/crafty/storage')) {
        return {
          ok: true, status: 200, headers: { get: () => null },
          json: async () => ({
            owner: 7, floors: 1, version: 5,
            items: [{ kind: 'sdb', id: 'sdb:20', floor: 0, pid: 20, cls: 'cherry', count: takeAttempts === 0 ? 5 : 2, x: 700, sdb: true, selling: true }],
          }),
        };
      }
      if (u.endsWith('/homes/crafty/take')) {
        takeAttempts += 1;
        // Visitor just bought 3 of 5 -> server refuses stale with available: 2!
        return {
          ok: false, status: 409, headers: { get: () => null },
          json: async () => ({ status: 'refused', why: 'stale', available: 2 }),
        };
      }
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({}) };
    };

    homesFeature.restore({
      decor: {
        starterKit: true,
        placed: [{ id: 20, classTsid: 'bag_furniture_sdb', x: 700, y: 560, display: { classTsid: 'cherry', count: 5 } }],
      },
    });
    const engine = makeOnlineEngine();
    engine.droppedItems.streets.RH_HOME_INT = [{ id: 'world-item-3', streetTsid: 'RH_HOME_INT', classTsid: 'fruit_changing_machine', count: 1, x: 740, y: 620 }];
    craftybotFeature.restore({ owned: true, where: 'interior', floor: 0, x: 700, clock: 1000 });
    const bot = () => craftybotFeature._state().bot;
    const world = () => craftybotFeature._world(engine);

    await craftybotFeature._syncHouseStorage(engine, { force: true });
    assert.equal(world().count('cherry'), 5);
    C.advanceCraftybot(bot(), 2500, world());
    C.setJobTotal(bot(), world(), 'apple', 1);
    const tAsked = advanceUntil(bot, world, 2500, () => Boolean(bot().awaiting), { maxMs: 30_000 });
    assert.ok(tAsked, 'selling SDB routed through atomic server endpoint even on current floor');
    await flushAsync();

    assert.equal(takeAttempts, 1);
    assert.equal(bot().queue[0].holder.general?.cherry, undefined, 'no phantom cherries held on 409 stale');
    assert.equal(engine.inv.cherry, undefined, 'nothing added to pack');
    assert.equal(craftybotFeature._remoteHouse().items[0].count, 2, 'cached SDB count reconciled to 2');
  });

  it('recovers items into pack if job is removed while atomic server take is in flight (zero loss)', async () => {
    let resolveTake;
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.endsWith('/homes/crafty/storage')) {
        return {
          ok: true, status: 200, headers: { get: () => null },
          json: async () => ({
            owner: 7, floors: 2, version: 5,
            items: [{ kind: 'cab', id: 'cab:14:0@1', floor: 1, pid: 14, slot: 0, cls: 'cherry', count: 6, x: 700 }],
          }),
        };
      }
      if (u.endsWith('/homes/crafty/take')) {
        return new Promise((resolve) => {
          resolveTake = () => resolve({
            ok: true, status: 200, headers: { get: () => null },
            json: async () => ({ status: 'settled', kind: 'cab', id: 'cab:14:0@1', cls: 'cherry', taken: 3, remaining: 3 }),
          });
        });
      }
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({}) };
    };

    const engine = makeOnlineEngine();
    engine.droppedItems.streets.RH_HOME_INT = [{ id: 'world-item-3', streetTsid: 'RH_HOME_INT', classTsid: 'fruit_changing_machine', count: 1, x: 740, y: 620 }];
    craftybotFeature.restore({ owned: true, where: 'interior', floor: 0, x: 700, clock: 1000 });
    const bot = () => craftybotFeature._state().bot;
    const world = () => craftybotFeature._world(engine);

    await craftybotFeature._syncHouseStorage(engine, { force: true });
    C.advanceCraftybot(bot(), 2500, world());
    C.setJobTotal(bot(), world(), 'apple', 1);
    advanceUntil(bot, world, 2500, () => Boolean(bot().awaiting), { maxMs: 30_000 });
    assert.ok(resolveTake, 'server take in flight');

    // Player cancels the job before server responds!
    C.setJobTotal(bot(), world(), 'apple', 0);
    assert.equal(bot().queue.length, 0);
    resolveTake();
    await flushAsync();

    assert.equal(engine.inv.cherry, 3, 'settled items land safely in pack instead of disappearing');
  });

  it('falls back cleanly to local storage in solo mode and when server is unreachable online', async () => {
    let fetchCalls = 0;
    globalThis.fetch = async () => {
      fetchCalls += 1;
      throw new Error('offline');
    };
    homesFeature.restore({
      decor: {
        starterKit: true,
        placed: [{ id: 9, classTsid: 'bag_furniture_cabinet', x: 700, y: 560, contents: [{ classTsid: 'cherry', count: 4 }] }],
      },
    });
    // Solo: zero network calls, local cabinet works.
    const soloEngine = makeOnlineEngine({ mode: 'solo' });
    craftybotFeature.restore({ owned: true, where: 'interior', floor: 0, x: 700, clock: 1000 });
    assert.equal(await craftybotFeature._syncHouseStorage(soloEngine, { force: true }), false);
    assert.equal(fetchCalls, 0);
    assert.equal(craftybotFeature._world(soloEngine).count('cherry'), 4);

    // Online but server unreachable: falls back cleanly to local cabinet + pack.
    const mpEngine = makeOnlineEngine({ mode: 'multiplayer' });
    mpEngine.inv.cherry = 2;
    assert.equal(await craftybotFeature._syncHouseStorage(mpEngine, { force: true }), false);
    assert.ok(fetchCalls >= 1);
    assert.equal(craftybotFeature._world(mpEngine).count('cherry'), 6, 'local cabinet (4) + pack (2)');
  });
});
