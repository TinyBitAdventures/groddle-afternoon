/**
 * #922 (desktop 1440x727, own house, online, v0.90.0): "Random Kindness can not go into SDBs currently".
 *
 * Cause: online, random_kindness is a charge tool (js/tools.js, since f6ac6a88f9a, Bestow), and
 * js/home-decor.js displayRefusal refused every tool ("That cannot go in a display box."; the remake's
 * own rule from fdc410b7245). Glitch: items/random_kindness.js tags tool, no_auction, toys, no
 * no_trade; bag_furniture_sdb.js deposit drop_ok_code 624-636 and canContain 874-876 refuse only
 * bags, trophies, furniture and no_bag, so a Storage Display Box took it, and every tool.
 *
 * Austin 2026-12-02: let every tool in. Each keeps its own wear, uses or charges in the box
 * (display.points), a sale takes the oldest first (sellItem's remove took the bag's stacks in order)
 * and the buyer gets exactly the tools the store showed (the site refuses a buy whose tools changed).
 * Untradeable things stay out (v0.89.0, #868); a copy with words of its own (a named Cubimal) too
 * (until #1055: it goes in with its words, tests/display-box-words-1055.test.js).
 *
 * Run: node --test tests/display-box-tools-922.test.js
 * Site part: GRODDLE_SITE_DIR=<site checkout> on a throwaway MariaDB database (fixtures/home-storage/tool-box.php).
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createHomeDecorState, displayDeposit, displayKeepsCopies, displayRefusal, displayWithdraw, normalizeHomeDecorState } from '../public/js/home-decor.js?v=204f5fe2';
import { applyOwnerOp, displayCopies, takeDisplayCopies } from '../public/js/home-storage.js?v=a4a269bf';
import { canBeTraded } from '../public/js/tradeable.js?v=74913b08';
import { boxCopyNote } from '../public/js/features/home-storage-feature.js?v=c5cd3065';
import { bindToolInventory, createToolConditionState, lastCopyPoints, receiveToolCopies, toolCopies } from '../public/js/tools.js?v=b7d8e78e';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const box = { id: 1, classTsid: 'bag_furniture_sdb' };

function room() {
  const state = createHomeDecorState({});
  state.placed.length = 0;
  state.placed.push({ id: 8, classTsid: 'bag_furniture_sdb', slot: 'wall', x: 767, y: 524, facingRight: true, z: 8, on: null });
  return state;
}

describe('#922: a Storage Display Box takes tools, as Glitch did', () => {
  it('Random Kindness may go to another player (no soulbound, no no_trade)', () => {
    assert.equal(canBeTraded('random_kindness'), true);
  });

  it('a Storage Display Box takes Random Kindness online, where it is a charge tool (Glitch drop_ok_code)', () => {
    // home-storage-feature.js passes tool: isTool(cls), true online (TOOL_CONDITION_CATALOG.random_kindness).
    assert.equal(displayRefusal(box, 'random_kindness', { tool: true, bag: false, blocked: false }), null);
  });

  it('every tool goes in: a Pick, a Hatchet, a potion with uses, a powder with charges, a jar of Fireflies', () => {
    for (const cls of ['pick', 'hatchet', 'watering_can', 'potion_tree_poison', 'sneezing_powder', 'firefly_jar', 'butterfly_lotion']) {
      assert.equal(displayRefusal(box, cls, { tool: true }), null, cls);
      assert.equal(displayKeepsCopies(cls), true, cls);
    }
    assert.equal(displayKeepsCopies('apple'), false, 'a plain thing keeps a count only');
  });

  it('still keeps out bags, furniture and quest things (#996: the untradeable go in, display only)', () => {
    for (const meta of [{ bag: true }, { blocked: true }]) assert.equal(displayRefusal(box, 'grain', meta).reason, 'bad_item');
    assert.equal(displayRefusal(box, 'furniture_chair').reason, 'bad_item');
    assert.equal(displayRefusal(box, 'greeter_twig'), null, '#996: the untradeable go in for display only');
    // #1055 (Austin 2026-12-07): a named Cubimal goes in too, its name with it (display-box-words-1055.test.js).
    assert.equal(displayRefusal(box, 'npc_cubimal_chick', { tool: true }), null, 'a named Cubimal: the box carries its words too');
  });
});

describe('#922: each tool keeps its own wear in the box', () => {
  it('a deposit keeps the copies in the order they went in; Take out gives the newest back', () => {
    const state = room();
    const inv = { pick: 3 };
    assert.equal(displayDeposit(state, inv, 8, 'pick', 2, { points: [40, null] }).ok, true);
    assert.equal(displayDeposit(state, inv, 8, 'pick', 1, { points: [7] }).ok, true);
    assert.deepEqual(state.placed[0].display, { classTsid: 'pick', count: 3, points: [40, null, 7] });
    assert.equal(inv.pick, 0);
    const out = displayWithdraw(state, inv, 8, 1);
    assert.deepEqual([out.qty, out.points, state.placed[0].display.points], [1, [7], [40, null]]);
    assert.equal(inv.pick, 1);
  });

  it('a box of plain things keeps a count only, as before', () => {
    const state = room();
    const inv = { apple: 4 };
    displayDeposit(state, inv, 8, 'apple', 4, { points: [1, 2] });
    assert.deepEqual(state.placed[0].display, { classTsid: 'apple', count: 4 });
    assert.equal(displayWithdraw(state, inv, 8, 2).points, undefined);
  });

  it('the copies survive a save and load, as many as the box holds', () => {
    const decor = normalizeHomeDecorState({ placed: [
      { id: 8, classTsid: 'bag_furniture_sdb', x: 700, y: 500, display: { classTsid: 'hatchet', count: 3, points: [12, 'x'] } },
      { id: 9, classTsid: 'bag_furniture_sdb', x: 800, y: 500, display: { classTsid: 'apple', count: 2, points: [5] } },
    ] });
    const [a, b] = decor.placed.filter((p) => p.classTsid === 'bag_furniture_sdb');
    assert.deepEqual(a.display, { classTsid: 'hatchet', count: 3, points: [12, null, null] });
    assert.deepEqual(b.display, { classTsid: 'apple', count: 2 });
  });

  it('a sale takes the oldest first (the owner\'s side of a purchase, applyOwnerOp)', () => {
    const decor = { placed: [{ id: 4, classTsid: 'bag_furniture_sdb', display: { classTsid: 'pick', count: 3, points: [40, null, 7] }, selling: true, price: 25 }] };
    assert.deepEqual(applyOwnerOp(decor, { kind: 'buy', uid: 4, classTsid: 'pick', n: 2 }), { take: 0, give: 0 });
    assert.deepEqual(decor.placed[0].display, { classTsid: 'pick', count: 1, points: [7] });
    assert.deepEqual(displayCopies({ count: 2, points: [3] }), [3, null]);
    const d = { count: 2, points: [3, 9] };
    assert.deepEqual(takeDisplayCopies(d, 1, { front: true }), [3]);
  });

  it('the pack gives the wear of the tools that leave and takes back the wear of the ones that come', () => {
    const inv = { pick: 3 };
    const tools = bindToolInventory(createToolConditionState({ condition: { pick: { copies: [100, 55, 30] } } }), inv);
    assert.deepEqual(lastCopyPoints(tools, 'pick', 2), [55, 30]);
    inv.pick = 1;
    inv.pick = 3;
    receiveToolCopies(tools, 'pick', [{ r: 55 }, { r: null }]);
    assert.deepEqual(toolCopies(tools, 'pick').map((c) => c.remaining), [100, 55, 100]);
  });

  it('the store names each tool as its pack card does', () => {
    assert.equal(boxCopyNote('pick', 40), 'Condition 40/100');
    assert.equal(boxCopyNote('pick', null), 'Condition 100/100');
    assert.equal(boxCopyNote('pick', 0), 'Broken 0/100');
    assert.equal(boxCopyNote('potion_tree_poison', 3), 'Uses 3/5');
    assert.equal(boxCopyNote('sneezing_powder', 4), 'Charges 4/5');
    assert.equal(boxCopyNote('firefly_jar', null), 'Fireflies 0/7');
    assert.equal(boxCopyNote('apple', 3), '');
  });
});

function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skip = (!existsSync(join(SITE_DIR, 'src/LedgerBoxes.php')) && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('#922: the site sells a box of tools, each with its own wear (LedgerBoxes)', { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/home-storage/tool-box.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
    assert.equal(r.ownerPicks, 3, 'the ledger counts the Picks in the box');
  });

  it('a visitor sees each tool, oldest first; a box of plain things shows a count only', () => {
    const pick = r.shown.find((b) => b.class === 'pick');
    const apple = r.shown.find((b) => b.class === 'apple');
    // #1055: and a key for each first n tools, which a buy names (LedgerBoxes::keys).
    assert.deepEqual({ ...pick, keys: undefined }, { uid: 4, class: 'pick', price: 25, stock: 3, points: [40, null, 7], keys: undefined });
    assert.equal(pick.keys.length, 3);
    assert.ok(pick.keys.every((k) => /^[0-9a-f]{16}$/.test(k)));
    assert.deepEqual(apple, { uid: 6, class: 'apple', price: 3, stock: 2 });
  });

  it('a buy naming other tools than the box starts with is refused, and nothing moves', () => {
    assert.deepEqual(r.changed, { status: 'refused', why: 'changed', text: 'Oops, the tools in that box have changed. Please try your purchase again.' });
    assert.equal(r.opsAfterChanged, 0);
  });

  it('the buyer gets exactly the tools shown, each with its wear, and the op keeps them', () => {
    assert.deepEqual(r.bought, { status: 'settled', class: 'pick', uid: 4, n: 2, price: 25, total: 50, stock: 1, points: [40, null] });
    assert.deepEqual(r.again.points, [40, null], 'asked again, it answers as it settled');
    assert.equal(r.again.again, true);
    assert.deepEqual(r.opPoints, [40, null]);
    assert.deepEqual(r.buyerTrade, { items: [{ c: 'pick', n: 1, r: 40 }, { c: 'pick', n: 1 }], currants: 0 });
    assert.deepEqual(r.ownerTrade, r.buyerTrade);
    assert.deepEqual(r.goods, { items: { pick: 2 }, currants: 0 }, 'the ledger still counts them');
    assert.deepEqual(r.shownAfter.find((b) => b.class === 'pick').points, [7], 'the box now starts with the third');
  });

  it('a save that missed its side catches up: the buyer\'s Picks keep their wear, the owner\'s box loses the front two', () => {
    assert.deepEqual(r.buyerSave, { picks: 2, copies: [40, null], currants: 450, applied: true });
    assert.deepEqual(r.ownerBox, { classTsid: 'pick', count: 1, points: [7] });
    assert.deepEqual(r.isSides, [true, false, true]);
  });

  it('a buy naming none (an older page) gets the next tool in the box, and the answer names it', () => {
    assert.equal(r.plainClient.status, 'settled');
    assert.deepEqual(r.plainClient.points, [7]);
    assert.deepEqual(r.ledger, { buyerPicks: 3, buyerCurrants: 500 - 75 - 3 });
  });

  it('a box of plain things sells as before', () => {
    assert.equal(r.apple.status, 'settled');
    assert.equal(r.apple.points, undefined);
    assert.deepEqual(r.appleTrade, { items: [{ c: 'apple', n: 1 }], currants: 0 });
    // I1217: the box stays in the answer for its faint picture, with nothing in it to buy.
    assert.deepEqual(r.shownEnd.find((b) => b.class === 'pick'), { uid: 4, class: 'pick', price: 25, stock: 0, soldOut: true }, 'the Picks are all sold');
  });
});
