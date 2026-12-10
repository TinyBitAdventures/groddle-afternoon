/**
 * #1086, the live clamps since v0.97.0 (2026-12-07/08, read-only from wp_groddle_ledger_log): a receipt's
 * stamping write went before the pack had changed (trade-feature ledgerReceipt -> confirmStamps -> persist
 * ran engine.save() at once). On a pickup the write listed the take with the stack still out of the pack:
 * the site's ledger fell back to the pack (a loss, free), and the next write showed the stack as a new
 * gain, paid from the day's cap (trophy and artifact pieces, Musicblocks, SWFs: 5 a day) or the budget,
 * and clamped past them. A drop did the same the other way. These replay two players' rows through the
 * real drops-mp-feature and trade-feature, with a site that reconciles each write as Ledger.php does
 * (receipts listed are counted, losses stand, gains pay from the cap or the budget, the rest is clamped),
 * and with the save racing: a write either lands or is overtaken by the next one.
 *
 * mr granberry (12-08 03:01-03:09 UTC): 17 piles of his own street-creator trophy pieces picked up in a
 * row, 10 to 36 each; cap 5 a day: about 309 pieces clamped.
 * Yen (12-07 15:04 UTC): 500 general_vapour, 250 more 17 s later, then dullite 50, 13, 70 and 15; the
 * phantom 500 drained the budget, so the 250 and the dullite were clamped.
 *
 * Both fail on the old ledgerReceipt (c40438e9a98 and before): the clamps and the cap used up are nonzero.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { addItem, countItem } from '../public/js/inventory.js?v=a765eb41';
import { tradeFeature } from '../public/js/features/trade-feature.js?v=49841bfd';

const TRADE_TABLE = { items: {}, untradeable: {} };
const CAP = 5;
const PIECES = [
  ['trophy_street_creator_rock_piece2', 16], ['trophy_street_creator_rock_piece3', 34], ['trophy_street_creator_earth_piece5', 18],
  ['trophy_street_creator_earth_piece4', 19], ['trophy_street_creator_earth_piece3', 15], ['trophy_street_creator_earth_piece1', 18],
  ['trophy_street_creator_dirt_piece1', 25], ['trophy_street_creator_dirt_piece2', 24], ['trophy_street_creator_earth_piece2', 28],
  ['trophy_street_creator_rock_piece1', 26], ['trophy_street_creator_wood_piece1', 36], ['trophy_street_creator_wood_piece2', 32],
  ['trophy_street_creator_dirt_piece3', 25], ['trophy_street_creator_wood_piece3', 27], ['trophy_street_creator_wood_piece4', 14],
  ['trophy_street_creator_dirt_piece5', 20], ['trophy_street_creator_dirt_piece4', 10],
];

/** A seeded random (mulberry32). */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fakeClient() {
  const handlers = {};
  return {
    state: 'online', street: 'LIF12PMQ5121D68', sent: [],
    on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; },
    send(kind, payload) { this.sent.push([kind, payload]); return true; },
    emit(ev, msg) { for (const fn of handlers[ev] || []) fn(msg); },
  };
}

let clock = 1_800_000_000_000;
const realNow = Date.now;
const tick = (ms = 2) => new Promise((r) => setTimeout(r, ms));

/**
 * The site's side (Ledger.php, LedgerMath::reconcile, much simplified): a write's newly listed receipts
 * move the ledger; then what the pack holds past the ledger is a gain, paid from the class's cap left
 * today (capped classes) or the budget (the rest, at `value` each), and clamped past them; what it holds
 * under the ledger is a loss, which stands.
 */
function siteLedger({ start, receipts, capped, budget, value = () => 1 }) {
  const ledger = { ...start };
  const capLeft = {};
  const stamped = new Set();
  const clamped = {};
  let left = budget;
  return {
    ledger, clamped, capLeft,
    get budget() { return left; },
    land(write) {
      for (const id of write.applied) {
        if (stamped.has(id) || !receipts.has(id)) continue;
        stamped.add(id);
        const { c, d } = receipts.get(id);
        ledger[c] = (ledger[c] || 0) + d;
      }
      for (const c of new Set([...Object.keys(ledger), ...Object.keys(write.inv)])) {
        const diff = (write.inv[c] || 0) - (ledger[c] || 0);
        if (diff < 0) ledger[c] = write.inv[c] || 0;
        if (diff <= 0) continue;
        let pay;
        if (capped(c)) {
          if (!(c in capLeft)) capLeft[c] = CAP;
          pay = Math.min(diff, capLeft[c]);
          capLeft[c] -= pay;
        } else {
          pay = Math.min(diff, Math.floor(left / value(c)));
          left -= pay * value(c);
        }
        ledger[c] = (ledger[c] || 0) + pay;
        if (diff > pay) clamped[c] = (clamped[c] || 0) + diff - pay;
      }
    },
  };
}

/**
 * The game's side: the real trade slice (ledgerReceipt, its stamping write) and the real drops-mp
 * feature. Each engine.save() is a write that either lands at once or (racing) is overtaken by the next.
 */
async function player({ inv, receipts, site, race, fresh }) {
  globalThis.document = { baseURI: 'https://groddle.localhost/' };
  globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
  globalThis.fetch = async (url) => {
    const body = String(url).includes('trade-items.json') ? TRADE_TABLE : { drops: [] };
    return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
  };
  Date.now = () => clock;
  const client = fakeClient();
  const { dropsMpFeature: drops } = await import(`../public/js/features/drops-mp-feature.js?fresh=${fresh}`);
  let waiting = null;
  const engine = {
    mode: 'multiplayer', started: true, streetTsid: client.street, dropTsid: client.street, inv, pc: { currants: 0 },
    player: { x: 900, y: 620 }, data: {},
    query(hook, ...args) {
      if (hook === 'realtimeClient') return client;
      if (hook === 'ledgerReceipt') return tradeFeature.ledgerReceipt(...args);
      return null;
    },
    setData(k, v) { this.data[k] = v; }, param: () => null, updateHud() {},
    dropWorldStack: () => ({ ok: true }), redrawDroppedStacks() {}, toast() {}, pushActivity() {}, playSound() {}, floatText() {},
    refreshPack() {},
    save() {
      const write = { inv: { ...inv }, applied: [...(tradeFeature.save()?.applied || [])] };
      if (race()) waiting = write; // a write is out: this copy goes once it lands, unless a newer one overtakes it
      else {
        waiting = null;
        site.land(write);
      }
    },
  };
  tradeFeature.restore(undefined, engine);
  drops.init(engine);
  drops.onTick(16, 0, engine);
  await tick();
  let n = 0;
  return {
    engine,
    /** The server's settled answer to a pickup of a whole pile (ground_taken; the op is the stack's id and -t). */
    async pickUp(c, count) {
      n += 1;
      const id = `drop-${n.toString(16).padStart(16, '0')}`;
      const op = `${id}-t`;
      receipts.set(op, { c, d: count });
      client.emit('msg:ground_taken', { id, op, status: 'settled', item: { c, n: count } });
      await tick();
    },
    /** Everything settles: the write that is out lands, then one more as the game makes on its next change. */
    async settle() {
      await tick(10);
      if (waiting) site.land(waiting);
      site.land({ inv: { ...inv }, applied: [...(tradeFeature.save()?.applied || [])] });
    },
    done() {
      delete globalThis.document;
      delete globalThis.GRODDLE_MP_BOOT;
      delete globalThis.fetch;
      Date.now = realNow;
    },
  };
}

describe('#1086 replay: mr granberry, his own trophy-piece piles picked up in a row with the save racing', () => {
  for (const seed of [1, 2, 3]) {
    describe(`seed ${seed}`, () => {
      let p;
      let site;
      const inv = {};
      before(async () => {
        const receipts = new Map();
        site = siteLedger({ start: {}, receipts, capped: (c) => c.startsWith('trophy_'), budget: 2000 });
        const r = rng(seed);
        p = await player({ inv, receipts, site, race: () => r() < 0.5, fresh: `granberry-${seed}` });
        for (const [c, count] of PIECES) {
          await p.pickUp(c, count);
          clock += 1_000 + Math.floor(r() * 25_000); // 17 piles in about 8 minutes
        }
        await p.settle();
      });
      after(() => p.done());

      it('every piece picked up is in the pack and in the ledger', () => {
        for (const [c, count] of PIECES) {
          assert.equal(countItem(inv, c), count, `${c} in the pack`);
          assert.equal(site.ledger[c], count, `${c} in the ledger`);
        }
      });

      it('nothing was clamped and no day cap was used: a pickup the server settled is no gain', () => {
        const total = Object.values(site.clamped).reduce((a, b) => a + b, 0);
        assert.deepEqual(site.clamped, {}, `${total} pieces clamped over the writes (live: about 309 lost)`);
        assert.deepEqual(site.capLeft, {}, 'no capped class paid for a pickup');
      });
    });
  }
});

describe('#1086 replay: Yen, 500 general_vapour, 250 more seconds later, then dullite', () => {
  let p;
  let site;
  const inv = {};
  const VALUE = { general_vapour: 1, dullite: 2, element_red: 1 };
  before(async () => {
    addItem(inv, 'general_vapour', 40);
    addItem(inv, 'dullite', 12);
    const receipts = new Map();
    site = siteLedger({ start: { ...inv }, receipts, capped: () => false, budget: 600, value: (c) => VALUE[c] || 1 });
    // The save was idle between them (seconds apart): every write lands at once.
    p = await player({ inv, receipts, site, race: () => false, fresh: 'yen' });
    await p.pickUp('general_vapour', 500);
    clock += 17_000;
    await p.pickUp('general_vapour', 250);
    for (const n of [50, 13, 70, 15]) {
      clock += 4_000;
      await p.pickUp('dullite', n);
    }
    // An honest gain after (an element harvest, no receipt): the budget pays for it.
    addItem(inv, 'element_red', 76);
    p.engine.save();
    await p.settle();
  });
  after(() => p.done());

  it('the pack and the ledger agree: 790 general_vapour, 160 dullite', () => {
    assert.equal(countItem(inv, 'general_vapour'), 790);
    assert.equal(site.ledger.general_vapour, 790);
    assert.equal(countItem(inv, 'dullite'), 160);
    assert.equal(site.ledger.dullite, 160);
  });

  it('nothing was clamped, and the budget paid only the honest gain', () => {
    assert.deepEqual(site.clamped, {}, 'live: general_vapour 149-399, dullite 55-118, element_red 76 clamped');
    assert.equal(site.ledger.element_red, 76);
    assert.equal(site.budget, 600 - 76, 'the pickups took nothing from the budget');
  });
});

/**
 * Bunny's game_box (12-07 16:57 UTC, a Butler gift): the Butler hooks took the receipt in their own async
 * turn (neighbours-mp-feature), and the pack changed in the Butler's .then a turn later; a parcel's credit
 * waited for the Thanks! click. The stamping write went between. The receipt now goes with the change.
 */
describe('#1086 the Butler takes its receipts in the turn the pack changes', () => {
  const src = (f) => readFileSync(new URL(`../public/js/features/${f}`, import.meta.url), 'utf8');
  const hooks = src('neighbours-mp-feature.js');
  const butler = src('butler-feature.js');
  const body = (text, start, end) => text.slice(text.indexOf(start), text.indexOf(end, text.indexOf(start)));

  it('the hooks answer with the op and the credit, and take no receipt themselves', () => {
    const take = body(hooks, 'async take(eng, id)', 'catch (err)');
    const give = body(hooks, 'async give(eng, { c, n, keep', '\n    },\n  });');
    assert.doesNotMatch(take, /ledgerReceipt/);
    assert.match(take, /return String\(a\.credit\);/);
    assert.doesNotMatch(give, /ledgerReceipt/);
    assert.match(give, /return \{ ok: true, op: a\.op, got: a\.got, gift: a\.gift \};/);
  });

  it('a give leaves the pack in the same turn as its receipt', () => {
    const fn = body(butler, 'function giveThroughSite(', 'function giftable(');
    assert.match(fn, /if \(engine\.query\?\.\('ledgerReceipt', a\.op, engine\) !== false\) \{\n[\s\S]*?removeItem\(engine\.inv, cls,/);
  });

  it('a parcel comes into the pack in the same turn as its credit\'s receipt', () => {
    const fn = body(butler, 'const giveStack = (float) =>', 'line(engine,');
    assert.match(fn, /taken\.then\(\(credit\) => \{\n\s*if \(credit === true \|\| \(typeof credit === 'string' && credit && engine\.query\?\.\('ledgerReceipt', credit, engine\) !== false\)\) hand\(float\);/);
  });
});
