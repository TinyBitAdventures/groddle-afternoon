/**
 * I779: buying back what was just sold to a vendor (js/vendor-buyback.js), in the game and on the site's
 * ledger (groddle-afternoon-site src/LedgerMath.php BUYBACK). A sale and its return leave nothing behind:
 * no currants, items, wear, quest counts, budget or daily cap, and no price is the page's to name.
 *
 * Run: node --test tests/vendor-buyback-i779.test.js
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { BUYBACK_KEEP, buyBack, buybackList, buybackOffered, closeBuyback, vendorBuybackFeature, watchSale } from '../public/js/vendor-buyback.js?v=eb779c32';
import { addItem, countItem, createInventory } from '../public/js/inventory.js?v=f2b875a0';
import { bindToolInventory, copyTags, createToolConditionState, setCopyTag, setToolRemaining, takeToolCopy, toolCopies, toolWornBaseCost } from '../public/js/tools.js?v=db30273a';
import { vendorSell } from '../public/js/vendor.js?v=1bf7f08a';
import { bindCurrants, currantsRows, restoreCurrantsLedger, syncCurrants } from '../public/js/currants-ledger.js?v=e2f78e52';
import { noteCurrants } from '../public/js/currants-note.js?v=413baa0a';
import { questOffersFeature } from '../public/js/features/quest-offers-feature.js?v=98f665bd';
import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

/** The best vendor card: a tenth more for what you sell (js/imagination-effects.js). */
const CARD = 'vendors_higher_buy_price_4';

/** A shop visit without the page: the pack, the purse, and what game.js hands vendor-buyback. */
function visit(seed, currants = 0) {
  const inv = createInventory(seed);
  const pc = { currants, imaginationUpgrades: [] };
  const toolState = createToolConditionState();
  bindToolInventory(toolState, inv);
  const engine = { inv, pc, toolState };
  const counted = [];
  const answers = {};
  const moved = [];
  const ctx = {
    inv, pc, toolState, engine,
    query: (hook, ...args) => {
      if (hook === 'packSaleMoved') moved.push([args[0].c, args[0].n * args[1]]);
      return answers[hook]?.(...args) ?? null;
    },
    count: (cls, n) => counted.push([cls, n]),
    vendor: 'Groceries Vendor',
  };
  const sell = (cls, n = 1, { copy = null, buyMultiplier = 0.66 } = {}) => {
    const watch = watchSale(cls, n, ctx);
    const worn = copy == null ? null : toolWornBaseCost(toolState, cls, { copy });
    const r = vendorSell(pc, inv, [], cls, n, {
      buyMultiplier,
      ...(copy == null ? {} : { toolBaseCost: () => worn }),
      beforeRemove: () => { if (copy != null) takeToolCopy(toolState, cls, { copy }); watch.leaving(); },
    });
    assert.ok(r.ok, r.msgs[0]);
    r.canBuyBack = watch.sold(r);
    return r;
  };
  return { inv, pc, toolState, engine, ctx, counted, moved, answers, sell, back: (id = buybackList()[0]?.id) => buyBack(id, ctx) };
}

beforeEach(() => { vendorBuybackFeature.restore(undefined); });

describe('I779: a sale can be bought back for what was paid', () => {
  it('gives the same things and takes the same currants, however often', () => {
    const v = visit({ cherry: 30 }, 100);
    for (let k = 0; k < 20; k += 1) {
      const r = v.sell('cherry', 7);
      assert.equal(r.canBuyBack, true);
      assert.deepEqual(buybackList().map(({ classTsid, qty, price }) => [classTsid, qty, price]), [['cherry', 7, r.gain]]);
      const b = v.back();
      assert.equal(b.ok, true);
      assert.match(b.msgs[0], /^You bought back 7 Cherries for \d+ currants\.$/);
    }
    assert.equal(countItem(v.inv, 'cherry'), 30);
    assert.equal(v.pc.currants, 100);
    closeBuyback(v.ctx.count);
    assert.deepEqual(v.counted, [], 'no sale counted for a quest, a map or a badge');
    assert.equal(v.moved.reduce((sum, [, n]) => sum + n, 0), 0, 'the pack look sees no gain');
  });

  it('a price paid with the vendor cards is the price back', () => {
    const v = visit({ cherry: 100 });
    v.pc.imaginationUpgrades = [CARD];
    const r = v.sell('cherry', 100);
    assert.equal(r.gain, 110, 'the card paid a tenth more');
    v.pc.imaginationUpgrades = [];
    assert.equal(v.back().cost, r.gain);
    assert.equal(v.pc.currants, 0);
  });

  it('a second press finds nothing to buy, and a closed shop has nothing left', () => {
    const v = visit({ cherry: 5 }, 1000);
    v.sell('cherry', 5);
    const { id } = buybackList()[0];
    assert.equal(v.back(id).ok, true);
    assert.deepEqual(v.back(id), { ok: false, reason: 'gone', msgs: [] });
    assert.equal(countItem(v.inv, 'cherry'), 5);
    assert.equal(v.pc.currants, 1000);
    v.sell('cherry', 5);
    const late = buybackList()[0].id;
    closeBuyback(v.ctx.count);
    assert.equal(v.back(late).ok, false);
    assert.equal(countItem(v.inv, 'cherry'), 0);
  });

  it('a full pack and an empty purse refuse with the shop\'s words and take nothing', () => {
    const v = visit({ cherry: 5 });
    const r = v.sell('cherry', 5);
    v.pc.currants = r.gain - 1;
    assert.deepEqual([v.back().reason, v.back().msgs[0]], ['broke', "Sorry, you can't afford that."]);
    v.pc.currants = r.gain;
    v.answers.packRoom = () => 4;
    assert.deepEqual([v.back().reason, v.back().msgs[0]], ['pack_full', "You can't buy that -- there's no more room in your inventory!"]);
    assert.equal(v.pc.currants, r.gain);
    assert.equal(countItem(v.inv, 'cherry'), 0);
    v.answers.packRoom = () => 5;
    assert.equal(v.back().ok, true);
  });

  it(`keeps the last ${BUYBACK_KEEP}, newest first, and a sale pushed out counts`, () => {
    const v = visit({ cherry: 100 });
    for (let n = 1; n <= BUYBACK_KEEP + 2; n += 1) v.sell('cherry', n);
    assert.deepEqual(buybackList().map((s) => s.qty), [7, 6, 5, 4, 3]);
    assert.deepEqual(v.counted.map((c) => c[1]), [1, 2]);
    v.back(buybackList()[2].id);
    closeBuyback(v.ctx.count);
    assert.deepEqual(v.counted.map((c) => c[1]), [1, 2, 3, 4, 6, 7], 'each sale once, the one bought back never');
  });

  it('things the ledger does not carry are not offered', () => {
    assert.equal(buybackOffered('butterfly_net'), false);
    assert.equal(buybackOffered('cherry'), true);
    assert.equal(buybackOffered('gzi_treat'), false, "a community map's own item");
    const v = visit({ cherry: 1 });
    const watch = watchSale('conch', 1, v.ctx);
    watch.leaving();
    assert.equal(watch.sold({ ok: true, qty: 1, gain: 9 }), false);
    assert.deepEqual(buybackList(), []);
  });
});

describe('I779: what comes back is what was sold', () => {
  it('a tool keeps its wear, a broken one is still broken, and the others keep theirs', () => {
    const v = visit({ pick: 3 });
    setToolRemaining(v.toolState, 'pick', 80, { copy: 0 });
    setToolRemaining(v.toolState, 'pick', 0, { copy: 1 });
    setToolRemaining(v.toolState, 'pick', 33, { copy: 2 });
    v.sell('pick', 1, { copy: 1 });
    assert.deepEqual(toolCopies(v.toolState, 'pick').map((c) => c.remaining), [80, 33]);
    addItem(v.inv, 'pick', 1); // a new one bought meanwhile
    assert.ok(v.back().ok);
    assert.deepEqual(toolCopies(v.toolState, 'pick').map((c) => c.remaining), [80, 33, 100, 0]);
  });

  it('a potion keeps its uses and a jar its Fireflies', () => {
    const v = visit({ potion_garden_water: 3, firefly_jar: 1 });
    setToolRemaining(v.toolState, 'potion_garden_water', 2, { copy: 2 });
    v.sell('potion_garden_water', 2);
    v.back();
    assert.deepEqual(toolCopies(v.toolState, 'potion_garden_water').map((c) => c.remaining), [5, 5, 2]);
    setToolRemaining(v.toolState, 'firefly_jar', 6, { copy: 0 });
    v.sell('firefly_jar', 1, { copy: 0 });
    v.back();
    assert.deepEqual(toolCopies(v.toolState, 'firefly_jar').map((c) => c.remaining), [6]);
  });

  it('a note keeps its own words, exactly', () => {
    const v = visit({ note: 1 });
    const words = { title: 'Mine', body: 'two\nlines', by: 'player', extra: { kept: true } };
    setCopyTag(v.toolState, 'note', 0, words);
    v.sell('note', 1);
    assert.equal(countItem(v.inv, 'note'), 0);
    v.back();
    assert.deepEqual(copyTags(v.toolState, 'note'), [words]);
  });

  it('an empty bag keeps its name and its sort', () => {
    const v = visit({ bag_bigger: 1 });
    const seen = [];
    v.answers.packLayout = () => ({ bags: v.inv.bag_bigger ? { b1: { cls: 'bag_bigger', name: 'Tools', sort: 'mining', sortNamed: false } } : {} });
    v.answers.packGiveBag = (cls, contents, engine, name, keep) => { seen.push([cls, contents, name, keep.sort]); addItem(v.inv, cls, 1); return { ok: true }; };
    v.sell('bag_bigger', 1);
    assert.ok(v.back().ok);
    assert.deepEqual(seen, [['bag_bigger', [], 'Tools', 'mining']]);
    assert.equal(countItem(v.inv, 'bag_bigger'), 1);
  });
});

describe('I779: nothing is counted twice', () => {
  it('a page shut with the shop open counts its sales once, on the next load', () => {
    const v = visit({ cherry: 9 });
    v.sell('cherry', 4);
    v.sell('cherry', 5);
    v.back();
    const slice = JSON.parse(JSON.stringify(vendorBuybackFeature.save()));
    assert.deepEqual(slice.open.map(({ c, n, p }) => [c, n, p]), [['cherry', 4, v.pc.currants]]);
    assert.equal(slice.back.length, 1);
    vendorBuybackFeature.restore(slice);
    assert.deepEqual(buybackList(), [], 'a load is a closed shop');
    const again = JSON.parse(JSON.stringify(vendorBuybackFeature.save()));
    vendorBuybackFeature.restore(again); // saved and loaded once more before it was counted
    const counted = [];
    const engine = { started: false, achievement: (c, n) => counted.push([c, n]) };
    vendorBuybackFeature.onTick(16, 0, engine);
    assert.deepEqual(counted, []);
    engine.started = true;
    vendorBuybackFeature.onTick(16, 0, engine);
    vendorBuybackFeature.onTick(16, 0, engine);
    assert.deepEqual(counted, [['vendor_sold:cherry', 4]]);
    assert.deepEqual(vendorBuybackFeature.save().due, []);
  });

  it('the quests\' look at the pack is told what left and what came back', () => {
    assert.equal(questOffersFeature.packSaleMoved({ c: 'cherry', n: 4, broken: 0 }, 1), null);
    const src = readFileSync(new URL('../public/js/features/quest-offers-feature.js', import.meta.url), 'utf8');
    assert.match(src, /lastPack\[c\] = \(Number\(lastPack\[c\]\) \|\| 0\) \+ way \* n/);
  });

  it('the currants ledger names it and adds up', () => {
    const v = visit({ cherry: 10 }, 50);
    restoreCurrantsLedger(undefined);
    bindCurrants(v.pc);
    syncCurrants();
    const r = v.sell('cherry', 10);
    noteCurrants(v.pc, r.gain, 'vendor', { c: 'cherry', n: 10 });
    v.back();
    syncCurrants();
    const rows = currantsRows();
    assert.deepEqual(rows.map((x) => [x.k, x.a, x.l]).sort((a, b) => a[1] - b[1]), [['vendor', -r.gain, 'Bought back 10 Cherries'], ['vendor', r.gain, '']]);
    bindCurrants(null);
  });

  it('game.js counts a sale only when it is final, and never a buy back as a purchase', () => {
    const src = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    assert.equal(src.match(/`vendor_sold:/g).length, 1);
    assert.match(src, /else if \(!r\.canBuyBack\) countVendorSale\(vendorSelected, r\.qty\)/);
    const close = src.slice(src.indexOf('\nfunction closeVendor() {'), src.indexOf('\nfunction closeVendor() {') + 700);
    assert.match(close, /closeBuyback\(countVendorSale\)/);
    const strip = src.slice(src.indexOf('function renderVendorBuyback('), src.indexOf('function vendorGoLabel('));
    assert.doesNotMatch(strip, /vendor_bought|purchaseAchievementUpdates/);
  });
});

const skip = skipWithoutSite || (!HAS_PHP && 'needs the php CLI');

/** Runs save writes through the site's own LedgerMath::check, one after another; returns each write's outcome. */
function site({ ledger = { items: {}, currants: 0 }, budget = 0, writes }) {
  const code = `
    foreach (['Economy', 'LedgerMath'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
    use Groddle\\Minn\\{Economy, LedgerMath};
    $in = json_decode(stream_get_contents(STDIN), true);
    $e = Economy::shared();
    $ledger = $in['ledger']; $budget = (float) $in['budget']; $cr = []; $out = []; $now = 1798000000;
    foreach ([LedgerMath::baseline([], $e), LedgerMath::markBaseline([], 0)] as $rows) foreach ($rows as [$k, $r, $n]) $cr[$k][$r] = $n;
    foreach ($in['writes'] as $w) {
      $now += 60;
      $c = LedgerMath::check($ledger, $cr, [], $w, $budget, 50000.0, $e, null, null, $now);
      foreach ($c['rows'] as [$k, $r, $n]) { if ($n === 0 && in_array($k, [LedgerMath::POOL, LedgerMath::BUYBACK], true)) unset($cr[$k][$r]); else $cr[$k][$r] = $n; }
      $ledger = $c['after']; $budget = $c['reconciled']['budget'];
      $out[] = ['ledger' => ['items' => (object) array_filter($ledger['items']), 'currants' => $ledger['currants']], 'budget' => $budget, 'clamped' => ['items' => (object) $c['reconciled']['clamped']['items'], 'currants' => $c['reconciled']['clamped']['currants']],
        'banked' => array_keys($cr[LedgerMath::BUYBACK] ?? []), 'pool' => array_sum($cr[LedgerMath::POOL] ?? []), 'cap' => (object) ($cr['cap'] ?? [])];
    }
    echo json_encode($out);`;
  const input = JSON.stringify({ ledger, budget, writes });
  return JSON.parse(String(execFileSync(PHP, ['-r', code], { input })));
}

/** A save holding these, its shop slice as js/vendor-buyback.js writes it. */
const save = (inventory, currants, open = [], back = []) => ({
  playerState: JSON.stringify({ version: 7, inventory, player: { currants, level: 1, xp: 0, energy: 50, mood: 50 }, systems: { quests: { completed: [] }, achievements: { unlocked: [] }, features: { 'vendor-buyback': { v: 1, open, back, due: [] } } }, world: {} }),
});
const none = { items: {}, currants: 0 };
/** Never stands as a plain gain (Economy::creditOnly), 2063 at most from a vendor: what a cheat would want back cheaply. */
const BLOCK = 'fuelmaker_engine';
/** One a day may stand on its budget. */
const CAPPED = 'musicblock_b_brown_01';
const ID = 'aaaaaaaa01';

describe('I779: the site takes a sale back once, at the price it banked', { skip }, () => {
  const economy = skip ? {} : JSON.parse(readFileSync(sitePath('data', 'economy.json'), 'utf8')).items;
  const sold = [{ i: ID, c: BLOCK, n: 1, p: 1650 }];
  const start = { items: { [BLOCK]: 1 }, currants: 10 };

  it('across two saves, with no budget at all and the day\'s cap untouched', () => {
    const [a, b, c] = site({ ledger: start, writes: [save({}, 1660, sold), save({ [BLOCK]: 1 }, 10, [], [ID]), save({ [BLOCK]: 1 }, 10, [], [ID])] });
    assert.deepEqual([a.ledger, a.clamped], [{ items: {}, currants: 1660 }, none]);
    assert.deepEqual(a.banked, [`${ID}|${BLOCK}|1650`]);
    for (const w of [b, c]) assert.deepEqual([w.ledger, w.clamped, w.banked, w.cap, w.budget], [start, none, [], {}, 0]);
  });

  it('a capped thing goes and comes back all day, outside its cap', () => {
    const writes = [];
    for (let k = 0; k < 20; k += 1) {
      const i = `aaaaaaaa${10 + k}`;
      writes.push(save({}, 264, [{ i, c: CAPPED, n: 1, p: 264 }]), save({ [CAPPED]: 1 }, 0, [], [i]));
    }
    const w = site({ ledger: { items: { [CAPPED]: 1 }, currants: 0 }, writes });
    assert.ok(w.every((x) => x.clamped.currants === 0 && !Object.keys(x.clamped.items).length && !Object.keys(x.cap).length));
    assert.deepEqual(w.at(-1).ledger, { items: { [CAPPED]: 1 }, currants: 0 });
  });

  it('the same return with no sale banked is refused (the block goes, as any made-up one)', () => {
    const [w] = site({ ledger: { items: {}, currants: 1660 }, writes: [save({ [BLOCK]: 1 }, 10, [], [ID])] });
    assert.deepEqual(w.ledger.items, {});
    assert.equal(w.clamped.items[BLOCK], 1);
  });

  it('a made-up low price buys nothing: the save must have been paid that price', () => {
    // Sold for 1650, listed as sold for 1: the ledger takes the block for 1, so the other 1649 are unearned.
    const cheap = [{ i: ID, c: BLOCK, n: 1, p: 1 }];
    const [a, b] = site({ ledger: start, writes: [save({}, 1660, cheap), save({ [BLOCK]: 1 }, 10, [], [ID])] });
    assert.deepEqual([a.ledger.currants, a.clamped.currants], [11, 1649]);
    assert.deepEqual(b.ledger, start, 'and all that comes back is what was there');
    // The price changed after the sale was banked: the banked one is charged.
    const [, c] = site({ ledger: start, writes: [save({}, 1660, sold), save({ [BLOCK]: 1 }, 1659, [{ ...sold[0], p: 1 }], [ID])] });
    assert.equal(c.ledger.currants, 10);
    assert.equal(c.clamped.currants, 1649);
  });

  it('a sale claimed while the thing stays in the pack is not banked, so it cannot be doubled', () => {
    const [a, b] = site({ ledger: start, writes: [save({ [BLOCK]: 1 }, 1660, sold), save({ [BLOCK]: 2 }, 10, [], [ID])] });
    assert.deepEqual([a.ledger, a.banked], [start, []]);
    assert.equal(b.ledger.items[BLOCK], 1);
    assert.equal(b.clamped.items[BLOCK], 1);
  });

  it('one id comes back once, however many times it is named', () => {
    const w = site({ ledger: start, writes: [save({}, 1660, sold), save({ [BLOCK]: 1 }, 10, [], [ID, ID]), save({ [BLOCK]: 2 }, 0, [], [ID]), save({ [BLOCK]: 2 }, 0, sold, [ID])] });
    assert.equal(w.at(-1).ledger.items[BLOCK], 1);
  });

  it('a sale the shop let go cannot come back later', () => {
    const w = site({ ledger: start, writes: [save({}, 1660, sold), save({}, 1660), save({ [BLOCK]: 1 }, 10, [], [ID])] });
    assert.deepEqual(w[1].banked, []);
    assert.deepEqual(w[2].ledger.items, {});
  });

  it('the currants must still be there: spent ones give nothing back', () => {
    const w = site({ ledger: start, writes: [save({}, 1660, sold), save({}, 100, sold), save({ [BLOCK]: 1 }, 0, [], [ID])] });
    assert.deepEqual(w[2].ledger.items, {});
    assert.ok(w[2].ledger.currants >= 0);
  });

  it('a sale worth more than the thing is no sale', () => {
    const [w] = site({ ledger: { items: { cherry: 10 }, currants: 0 }, writes: [save({}, 5000, [{ i: ID, c: 'cherry', n: 10, p: 5000 }])] });
    assert.ok(w.ledger.currants <= 10 * economy.cherry.sv);
    assert.deepEqual(w.banked, []);
  });

  it('no class makes currants by the round, and every real sale of a hundred is banked', () => {
    // A class gained costs its value (v); the most a listed sale may be paid is checked against it.
    const most = (r, n) => Math.floor(Math.min(n * r.v, n * (r.sv + 0.5)));
    const open = (c, p) => save({}, p, [{ i: ID, c, n: 100, p }]);
    for (const c of ['cherry', 'seed_corn', 'bean_plain', 'pick', 'apple']) {
      const p = most(economy[c], 100);
      const at = (price) => site({ ledger: { items: { [c]: 100 }, currants: 0 }, writes: [open(c, price)] })[0];
      assert.equal(at(p).banked.length, 1, c);
      assert.equal(at(p + 1).banked.length, 0, c);
      assert.ok(p <= 100 * economy[c].v, c);
    }
    const base = { items: {}, currants: 100 };
    const loop = [];
    for (let k = 0; k < 6; k += 1) loop.push(save({ cherry: 100 }, 0), save({}, 150, [{ i: `aaaaaaaa${20 + k}`, c: 'cherry', n: 100, p: 100 }]));
    assert.ok(site({ ledger: base, writes: loop }).every((w) => w.ledger.currants <= 100));
  });

  it('seeds sold and bought back grow nothing meanwhile (the timed pool), and pay for nothing else', () => {
    const seeds = [{ i: ID, c: 'seed_corn', n: 50, p: 50 }];
    const [a, b] = site({ ledger: { items: { seed_corn: 50 }, currants: 0 }, writes: [save({ cherry: 3 }, 50, seeds), save({ seed_corn: 50 }, 0, [], [ID])] });
    assert.equal(a.pool, 0);
    assert.equal(a.clamped.items.cherry, 3);
    assert.deepEqual(b.ledger, { items: { seed_corn: 50 }, currants: 0 });
  });

  it('two sales of a class in one save, one taken back; and a sale and return inside one save', () => {
    const two = [{ i: 'bbbbbbbb02', c: 'cherry', n: 3, p: 3 }, { i: ID, c: 'cherry', n: 5, p: 5 }];
    const [a, b, c] = site({ ledger: { items: { cherry: 10 }, currants: 0 }, writes: [save({ cherry: 2 }, 8, two), save({ cherry: 7 }, 3, two.slice(0, 1), [ID]), save({ cherry: 7 }, 3, two.slice(0, 1), [ID, 'cccccccc03'])] });
    assert.deepEqual(a.ledger, { items: { cherry: 2 }, currants: 8 });
    assert.equal(a.banked.length, 2);
    for (const w of [b, c]) assert.deepEqual([w.ledger, w.banked.length], [{ items: { cherry: 7 }, currants: 3 }, 1]);
  });

  it('a card\'s price above the thing\'s value: the ordinary accounting gives it back whole', () => {
    const w = site({ ledger: { items: { cherry: 100 }, currants: 0 }, budget: 10, writes: [save({}, 110, [{ i: ID, c: 'cherry', n: 100, p: 110 }]), save({ cherry: 100 }, 0, [], [ID])] });
    assert.deepEqual([w[1].ledger, w[1].clamped], [{ items: { cherry: 100 }, currants: 0 }, none]);
  });

  it('a misshapen slice is passed over', () => {
    for (const slice of [null, 7, { open: 'x', back: { a: 1 } }, { open: [null, 5, { i: '../', c: 'cherry', n: 1, p: 1 }, { i: ID, c: ['x'], n: 1, p: 1 }], back: [null, {}, 'A'] }]) {
      const entries = save({ cherry: 1 }, 0);
      const s = JSON.parse(entries.playerState);
      s.systems.features['vendor-buyback'] = slice;
      const [w] = site({ ledger: { items: { cherry: 1 }, currants: 0 }, writes: [{ playerState: JSON.stringify(s) }] });
      assert.deepEqual([w.ledger, w.banked], [{ items: { cherry: 1 }, currants: 0 }, []]);
    }
  });

  it('the game and the site keep the same number of sales, and every class offered is one the ledger carries', async () => {
    const src = readFileSync(join(SITE_DIR, 'src/LedgerMath.php'), 'utf8');
    assert.equal(Number(/BUYBACK_KEEP = (\d+);/.exec(src)[1]), BUYBACK_KEEP);
    assert.match(src, new RegExp(`BUYBACK_SLICE = '${vendorBuybackFeature.id}'`));
    assert.match(readFileSync(join(SITE_DIR, 'src/Ledger.php'), 'utf8'), /kind IN \(\?, \?\) AND n = 0', \[\$user, LedgerMath::POOL, LedgerMath::BUYBACK\]/);
    const { ITEM_BASE_COSTS } = await import('../public/js/store-catalog.js?v=0f856000');
    const { storeHides, vendorSellValue } = await import('../public/js/vendor.js?v=1bf7f08a');
    const missing = Object.keys(ITEM_BASE_COSTS).filter((c) => !storeHides(c) && vendorSellValue(c, 1, { buyMultiplier: 0.75 }).unit > 0 && buybackOffered(c) && !economy[c]);
    assert.deepEqual(missing, []);
    // A real sale is banked at any vendor and with any card; where it is not (a few currants' worth, the
    // card's tenth above its value), the currants handed back pay for an ordinary gain of the things.
    for (const [c, r] of Object.entries(economy)) {
      if (storeHides(c) || !buybackOffered(c)) continue;
      for (const buyMultiplier of [0.66, 0.75]) for (const upgrades of [[], [CARD]]) for (const n of [1, 2, 3, 100]) {
        const p = vendorSellValue(c, n, { buyMultiplier, upgrades }).total;
        if (p <= Math.min(n * r.v, n * (r.sv + 0.5))) continue;
        assert.ok(p >= n * r.v && !r.g, `${n} ${c} for ${p}`);
      }
    }
  });
});
