/**
 * #1055 (desktop 1440x727, own Tower floor, v0.96.0): "Would it be possible to put cubimals in an SDB?"
 *
 * Glitch: bag_furniture_sdb.js drop_ok_code 624-636 refused only what can't be picked up or dropped,
 * bags, trophies, furniture and no_bag; a Cubimal (npc_cubimal_chick.js tags 1229-1235: cubimal,
 * collectible, no_auction, npc) has none of those, so it went in, and the box held the item itself
 * (deposit 718-802), so its name and battle level stayed with it, and sellItem (1215-1219) gave that
 * item to the buyer. The remake refused every class whose copies keep words of their own (#922,
 * 5721fee9530: a box stored only class, count and each tool's wear). Root R63: a box copied only some
 * fields of a stack.
 *
 * Austin 2026-12-07: "Yes, as Glitch" and "Yes, sellable". A box keeps each copy's own words
 * (display.tags beside display.points, js/box-copies.js): a Cubimal's name and battle level, a note's
 * words, a Teleportation Script's destination, a lit pumpkin's phrases, a Still, a Draught's Giant, a
 * Book, a Gazette's day, a Plop's seeds. What a copy keeps outside that model (a fed baby animal, a
 * Fortune Cookie's note, a Fortune, a Hog-tied Piggy's timer) is refused with the reason.
 *
 * Run: node --test tests/display-box-words-1055.test.js
 * Site part: GRODDLE_SITE_DIR=<site checkout> on a throwaway MariaDB database (fixtures/home-storage/words-box.php).
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import '../public/js/features/index.js?v=4e744cc7'; // the item catalog
import { DISPLAY_LOSES, createHomeDecorState, displayDeposit, displayKeepsWords, displayRefusal, displayWithdraw, normalizeHomeDecorState } from '../public/js/home-decor.js?v=0b969a9a';
import { STORAGE_TEXT, applyOwnerOp, sdbSelling, sdbUntradeable, sdbVerbs, setSdbPrice, takeSoldCopies } from '../public/js/home-storage.js?v=e347572d';
import { canBeTraded } from '../public/js/tradeable.js?v=8d4b8b64';
import { arrivedCopies, leavingStack, ownCopiesBack, soldCopiesLeaveLast } from '../public/js/box-copies.js?v=ca49d795';
import { boxCopyWords } from '../public/js/features/home-storage-feature.js?v=a375f8eb';
import { sdbHoverLabel } from '../public/js/enter-chooser.js?v=8c0305a1';
import { TOOL_CONDITION_CATALOG, bindToolInventory, copyTags, createToolConditionState } from '../public/js/tools.js?v=0bf4588a';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const box = { classTsid: 'bag_furniture_sdb', display: null };
const CUBIMALS = Object.keys(TOOL_CONDITION_CATALOG).filter((c) => /^npc_cubimal_/.test(c));
// #1094: a wrapped Gift Box keeps its box's id on its copy, but it is a bag: no display box takes it (Glitch).
const WORDS = Object.keys(TOOL_CONDITION_CATALOG).filter((c) => TOOL_CONDITION_CATALOG[c].tags && c !== 'bag_gift_box_wrapped');
const RUFUS = 'Rufus';
const BO = { name: 'Bo', level: 3, xp: 9 };

function room() {
  const state = createHomeDecorState({});
  state.placed.length = 0;
  state.placed.push({ id: 8, classTsid: 'bag_furniture_sdb', slot: 'wall', x: 767, y: 524, facingRight: true, z: 8, on: null });
  return state;
}

/** A pack with tool state, as the game's engine keeps it, holding `list` copies of `cls` (their words). */
function pack(cls, list) {
  const inv = { [cls]: list.length };
  const toolState = bindToolInventory(createToolConditionState({ condition: { [cls]: { copies: list.map(() => null), tags: list } } }), inv);
  return { inv, toolState, query: () => null, save() {} };
}

describe('#1055: a Storage Display Box takes what Glitch\'s took (drop_ok_code 624-636)', () => {
  for (const cls of ['npc_cubimal_chick', 'npc_cubimal_piggy', 'npc_cubimal_rube']) {
    it(`an empty box takes ${cls}, as Glitch's did (the report's repro)`, () => {
      assert.equal(displayRefusal(box, cls), null);
    });
  }

  it('every class whose copies keep their own words goes in, and the box keeps them', () => {
    assert.ok(CUBIMALS.length >= 40, `${CUBIMALS.length} Cubimals`);
    for (const cls of WORDS) {
      assert.equal(displayRefusal(box, cls), null, cls);
      assert.equal(displayKeepsWords(cls), true, cls);
    }
    for (const cls of ['note', 'teleportation_script', 'still', 'potion_favor', 'pumpkin_lit_1', 'groddle_gazette', 'book', 'plop']) {
      assert.equal(displayRefusal(box, cls), null, cls);
      assert.equal(displayKeepsWords(cls), true, cls);
    }
    assert.equal(displayKeepsWords('apple'), false);
  });

  it('refuses what Glitch refused: bags, trophies, furniture, no_bag, and what may not leave the pack', () => {
    assert.equal(displayRefusal(box, 'grain', { bag: true }).reason, 'bad_item');
    assert.equal(displayRefusal(box, 'grain', { blocked: true }).reason, 'bad_item');
    assert.equal(displayRefusal(box, 'furniture_chair').reason, 'bad_item');
    assert.equal(displayRefusal(box, 'npc_crafty_bot').reason, 'bad_item', 'no_bag');
    assert.equal(displayRefusal(box, 'trophy_cubimal_series_1').reason, 'bad_item');
    assert.equal(displayRefusal(box, 'cherry'), null, 'a plain thing still goes in');
  });

  it('what a box cannot carry is refused with an honest reason (no raw class ids, no em-dashes)', () => {
    for (const [cls, what] of Object.entries(DISPLAY_LOSES)) {
      const r = displayRefusal(box, cls, { loses: what });
      assert.equal(r.reason, 'loses', cls);
      assert.equal(r.msg, `That cannot go in a display box: it would lose ${what}.`);
      assert.doesNotMatch(r.msg, /_|—/);
      assert.equal(displayRefusal(box, cls), null, `${cls} with nothing of its own goes in`);
    }
  });
});

describe('#1055: each copy keeps its own words through the box', () => {
  it('pack -> box -> pack keeps a Cubimal\'s name and battle level', () => {
    const engine = pack('npc_cubimal_chick', ['Zed', RUFUS, BO]);
    const state = room();
    const leaving = leavingStack(engine, 'npc_cubimal_chick', 2);
    assert.deepEqual(leaving.tags, [RUFUS, BO]);
    assert.equal(displayDeposit(state, engine.inv, 8, 'npc_cubimal_chick', 2, leaving).ok, true);
    assert.deepEqual(state.placed[0].display.tags, [RUFUS, BO]);
    assert.deepEqual(copyTags(engine.toolState, 'npc_cubimal_chick'), ['Zed']);
    const out = displayWithdraw(state, engine.inv, 8, 2);
    assert.deepEqual(out.tags, [RUFUS, BO]);
    ownCopiesBack(engine, 'npc_cubimal_chick', out.points, out.tags);
    assert.equal(engine.inv.npc_cubimal_chick, 3);
    assert.deepEqual(copyTags(engine.toolState, 'npc_cubimal_chick'), ['Zed', RUFUS, BO]);
  });

  it('a reload keeps the words, one per copy', () => {
    const decor = normalizeHomeDecorState({ placed: [
      { id: 8, classTsid: 'bag_furniture_sdb', x: 700, y: 500, display: { classTsid: 'npc_cubimal_chick', count: 3, tags: [RUFUS, BO, null] } },
      { id: 9, classTsid: 'bag_furniture_sdb', x: 800, y: 500, display: { classTsid: 'apple', count: 2, tags: ['x'] } },
    ] });
    const [a, b] = decor.placed.filter((p) => p.classTsid === 'bag_furniture_sdb');
    assert.deepEqual(a.display.tags, [RUFUS, BO, null]);
    assert.equal(a.display.count, 3);
    assert.equal(b.display.tags, undefined, 'a plain thing keeps no words');
  });

  it('box -> buyer: the copies bought arrive with their words', () => {
    const buyer = pack('npc_cubimal_chick', []);
    buyer.inv.npc_cubimal_chick = 2;
    arrivedCopies(buyer, 'npc_cubimal_chick', [null, null], [RUFUS, BO]);
    assert.deepEqual(copyTags(buyer.toolState, 'npc_cubimal_chick'), [RUFUS, BO]);
  });

  it('the owner\'s side of a sale takes the very copies sold, wherever they stand in the box', () => {
    const decor = { placed: [{ id: 4, classTsid: 'bag_furniture_sdb', display: { classTsid: 'npc_cubimal_chick', count: 3, tags: [null, BO, RUFUS] }, selling: true, price: 25 }] };
    assert.deepEqual(applyOwnerOp(decor, { kind: 'buy', uid: 4, classTsid: 'npc_cubimal_chick', n: 1, tags: [RUFUS] }), { take: 0, give: 0 });
    assert.deepEqual(decor.placed[0].display.tags, [null, BO]);
    assert.equal(decor.placed[0].display.count, 2);
    const d = { classTsid: 'npc_cubimal_chick', count: 2, tags: [BO, null] };
    assert.deepEqual(takeSoldCopies(d, [null], 1), { taken: 1, missing: [] });
    assert.deepEqual(d.tags, [BO], 'a copy sold without words is one without words');
  });

  it('a sale and a take-back at once: the copy taken back leaves the pack, not another (no copy is duplicated)', () => {
    const decor = { placed: [{ id: 4, classTsid: 'bag_furniture_sdb', display: { classTsid: 'npc_cubimal_chick', count: 1, tags: [BO] } }] };
    const res = applyOwnerOp(decor, { kind: 'buy', uid: 4, classTsid: 'npc_cubimal_chick', n: 1, tags: [RUFUS] });
    assert.deepEqual(res, { take: 1, give: 0, takeTags: [RUFUS] });
    assert.deepEqual(decor.placed[0].display.tags, [BO], 'the box keeps what was not sold');
    const engine = pack('npc_cubimal_chick', [RUFUS, 'Zed']);
    soldCopiesLeaveLast(engine, 'npc_cubimal_chick', res.takeTags);
    engine.inv.npc_cubimal_chick -= res.take;
    assert.deepEqual(copyTags(engine.toolState, 'npc_cubimal_chick'), ['Zed']);
  });

  it('a note keeps its words in the box and back', () => {
    const note = { id: 'n1', title: 'Garden plan', body: 'Beans by the gate.' };
    const engine = pack('note', [note]);
    const state = room();
    const leaving = leavingStack(engine, 'note', 1);
    displayDeposit(state, engine.inv, 8, 'note', 1, leaving);
    const out = displayWithdraw(state, engine.inv, 8, 1);
    ownCopiesBack(engine, 'note', out.points, out.tags);
    assert.equal(copyTags(engine.toolState, 'note')[0].title, 'Garden plan');
    assert.equal(copyTags(engine.toolState, 'note')[0].body, 'Beans by the gate.');
  });
});

describe('#1055: the box names each copy (hover, its list, the buy window)', () => {
  it('each copy is told apart by its own words', () => {
    assert.deepEqual(boxCopyWords('npc_cubimal_chick', null, [RUFUS, BO, null]), ['“Rufus”', '“Bo” · Level 3', 'No name']);
    assert.deepEqual(boxCopyWords('note', null, [{ title: 'Garden plan' }]), ['“Garden plan”']);
  });

  it('the hover names the first three, and the purchase notice the ones bought', () => {
    const words = ['“Rufus”', '“Bo” · Level 3'];
    assert.equal(sdbHoverLabel({ name: 'Storage Display Box', count: 2, label: 'Chick Cubimal', plural: 'Chick Cubimals', selling: true, price: '25 currants', words }),
      'Chick Cubimals selling for 25 currants (2 remaining): “Rufus”, “Bo” · Level 3');
    assert.equal(sdbHoverLabel({ name: 'Storage Display Box', count: 1, label: 'Apple' }), '1 Apple (in a Storage Display Box)');
    assert.equal(STORAGE_TEXT.bought(1, 'Chick Cubimals', 'Chick Cubimal', 25, 'Ada', ['“Rufus”']), 'You bought 1 Chick Cubimal (“Rufus”) from Ada for 25 currants.');
    assert.equal(STORAGE_TEXT.bought(2, 'Apples', 'Apple', 6, 'Ada'), 'You bought 2 Apples from Ada for 6 currants.');
  });
});

describe('#1055: the Groddle Gazette goes in to be shown, never sold (no price nobody can pay)', () => {
  // Not in the trade table (the server's trade.go and the site's Economy carry no Gazette): one Gazette a
  // player a day gates a treehouse purchase.
  it('groddle_gazette: goes in, keeps its words, and a price is refused in plain words', () => {
    const cls = 'groddle_gazette';
    assert.equal(canBeTraded(cls), false);
    assert.equal(displayRefusal(box, cls), null, 'the box still shows it');
    const b = { classTsid: 'bag_furniture_sdb', display: { classTsid: cls, count: 1, plural: 'Groddle Gazettes', tags: [12] } };
    assert.equal(sdbUntradeable(b), true);
    const r = setSdbPrice({ ...b }, 25);
    assert.deepEqual([r.ok, r.reason, r.msg], [false, 'untradeable', "Not for sale: Groddle Gazettes can't be traded."]);
    assert.equal(sdbSelling({ ...b, selling: true, price: 25 }), false, 'a price set before is not a sale');
    const visitor = sdbVerbs({ ...b, selling: true, price: 25 }, { owner: false })[0];
    assert.equal(visitor.enabled, false, 'a visitor cannot buy it');
    assert.doesNotMatch(r.msg, /_|\u2014/);
  });
});

describe('2026-12-12: a Book is sold from a box as any item, once its words can travel (its site key)', () => {
  const words = { title: 'Herbs', pages: [{ title: 'Mint', body: 'Mint grows.', by: 'player' }] };
  it('a Book with its key: priced, sold, a visitor may buy it', () => {
    assert.equal(canBeTraded('book'), true);
    const b = { classTsid: 'bag_furniture_sdb', display: { classTsid: 'book', count: 1, plural: 'Books', tags: [{ ...words, key: '0123456789abcdef' }] } };
    assert.equal(sdbUntradeable(b), false);
    const priced = { ...b };
    assert.equal(setSdbPrice(priced, 25).ok, true);
    assert.equal(sdbSelling(priced), true);
  });
  it('one bound before Books travelled (words, no key) is not for sale until it goes back through the pack', () => {
    const b = { classTsid: 'bag_furniture_sdb', display: { classTsid: 'book', count: 1, plural: 'Books', tags: [words] } };
    assert.equal(displayRefusal(box, 'book'), null, 'the box still shows it');
    assert.equal(sdbUntradeable(b), true);
    const r = setSdbPrice({ ...b }, 25);
    assert.deepEqual([r.ok, r.reason, r.msg], [false, 'untradeable', 'Not for sale yet: take that book out and put it back, so its pages can travel.']);
    assert.equal(sdbSelling({ ...b, selling: true, price: 25 }), false);
    assert.equal(sdbVerbs({ ...b, selling: true, price: 25 }, { owner: false })[0].enabled, false);
    const blank = { classTsid: 'bag_furniture_sdb', display: { classTsid: 'book', count: 1, plural: 'Books', tags: [null] } };
    assert.equal(sdbUntradeable(blank), false, 'a blank Book has no words to lose');
  });
});

// #1091 (Austin 2026-12-08): elements go in a box again (tests/sdb-elements-1091.test.js), so they left this list.
describe('#1055: a box that already holds a class now kept out (the Crafty Bot, a trophy) keeps it', () => {
  const OLD = ['npc_crafty_bot', 'trophy_cubimal_series_1'];
  it('a live save with one boxed loads unchanged, shows it, and gives it back; only a new put-in is refused', () => {
    for (const cls of OLD) {
      const decor = normalizeHomeDecorState({ placed: [{ id: 8, classTsid: 'bag_furniture_sdb', x: 700, y: 500, display: { classTsid: cls, count: 2 } }] });
      const row = decor.placed.find((p) => p.id === 8);
      assert.deepEqual(row.display, { classTsid: cls, count: 2 }, `${cls} stays as it was saved`);
      const verbs = sdbVerbs(row, { owner: true }).map((v) => `${v.id}${v.enabled === false ? '!' : ''}`);
      assert.ok(verbs.includes('sdb_remove'), `${cls}: Remove offered (${verbs})`);
      assert.equal(displayRefusal(row, cls, {}).reason, 'bad_item', `${cls}: no more go in`);
      const inv = {};
      const out = displayWithdraw(decor, inv, 8, 2);
      assert.equal(out.ok, true, cls);
      assert.equal(inv[cls], 2, `${cls} comes back out whole`);
      assert.equal(row.display, undefined, 'the box is empty after');
    }
  });

  it('one sold before the rule changed is still the owner\'s side of the sale (applyOwnerOp)', () => {
    const decor = { placed: [{ id: 4, classTsid: 'bag_furniture_sdb', display: { classTsid: 'npc_crafty_bot', count: 1 }, selling: true, price: 900 }] };
    assert.deepEqual(applyOwnerOp(decor, { kind: 'buy', uid: 4, classTsid: 'npc_crafty_bot', n: 1 }), { take: 0, give: 0 });
    assert.equal(decor.placed[0].display, undefined);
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
  || (!readFileSync(join(SITE_DIR, 'src/LedgerBoxes.php'), 'utf8').includes('function keys(') && 'the site predates #1055 (set GRODDLE_SITE_DIR)')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('#1055: the site sells a box of named copies, each the very copy shown (LedgerBoxes)', { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/home-storage/words-box.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('a visitor sees each copy\'s words, cleaned, and a key for each first n copies', () => {
    const chicks = r.shown.find((b) => b.uid === 4);
    assert.deepEqual(chicks.tags, [RUFUS, BO, null]);
    assert.equal(chicks.keys.length, 3);
    const note = r.shown.find((b) => b.uid === 6);
    assert.deepEqual(note.tags, [{ title: 'Garden plan' }], 'a note\'s title only: its words are the buyer\'s to read');
    assert.deepEqual(r.visitorDecor.placed[1].display.tags, [{ title: 'Garden plan' }], 'the house a visitor reads says no more');
  });

  it('a buy naming a key the box no longer starts with is refused, and nothing moves', () => {
    assert.deepEqual(r.staleKey, { status: 'refused', why: 'changed', text: 'Oops, what is in that box has changed. Please try your purchase again.' });
    assert.equal(r.opsAfterStale, 0);
  });

  it('the buyer gets exactly the copy shown, name and all, in the trade, the answer and the op', () => {
    assert.deepEqual(r.bought.tags, [RUFUS]);
    assert.equal(r.bought.stock, 2);
    assert.deepEqual(r.again.tags, [RUFUS], 'asked again, it answers as it settled');
    assert.deepEqual(r.buyerTrade, { items: [{ c: 'npc_cubimal_chick', n: 1, t: RUFUS }], currants: 0 });
    assert.deepEqual(r.opTags, { own: [RUFUS], got: [RUFUS] });
    assert.deepEqual(r.mine.map((o) => o.tags), [[RUFUS]], 'the owner\'s game hears which copy went');
  });

  it('a sale and a take-back at once: the sold copy is not for sale again, and leaves the owner\'s pack', () => {
    assert.deepEqual(r.shownRaced.tags, [BO, null], 'Rufus, taken back to the pack, is not shown');
    assert.deepEqual(r.racedOwner.box.tags, [BO, null], 'the box keeps Bo');
    assert.equal(r.racedOwner.n, 1);
    assert.deepEqual(r.racedOwner.tags, ['Zed'], 'Rufus left the pack, not Zed');
    assert.deepEqual(r.plainOwner.tags, [BO, null], 'without the race the box loses Rufus itself');
    assert.equal(r.plainOwner.count, 2);
  });

  it('the buyer\'s save that missed its side gets the named copy', () => {
    assert.deepEqual(r.buyerSave, { n: 1, tags: [RUFUS] });
  });

  it('Bo goes with his battle level; the note with its words and its writer named', () => {
    assert.deepEqual(r.boughtBo.tags, [BO]);
    assert.deepEqual(r.boughtNote.tags, [{ title: 'Garden plan', body: 'Beans by the gate, then peas.', author: { id: 7, name: 'Ada' } }]);
  });

  it('a buy naming no key (an older page) still settles, and a copy without words goes with none', () => {
    assert.equal(r.noKey.status, 'settled');
    assert.equal(r.noKey.tags, undefined);
  });

  it('the shared rules: a copy sold by its words, the keys, a pack note as its giver sends it', () => {
    assert.deepEqual(r.pure.withoutSold, [{ r: null, t: 'A' }]);
    assert.equal(r.pure.keysStable, true);
    assert.equal(r.pure.keysDiffer, true);
    assert.deepEqual(r.pure.packNote, { title: 'Street', body: 'a\nb & c', author: 12 });
  });
});
