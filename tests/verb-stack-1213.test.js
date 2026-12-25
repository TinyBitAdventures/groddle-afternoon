/**
 * A pack verb uses the stack it was run on (Austin 2026-12-13, live v0.107.0): with two Gameshow
 * Ticket stacks in a Bigger Gray Bag (10 and 8), Use one on the 8 used one of the 10.
 *
 * Source (CC0): main.js doVerb 2985-2991 finds the stack the client named (msg.itemstack_tsid in the
 * pack's contents), 3229-3235 makes an is_single verb's count 1 and caps any count at that stack's
 * ("not enough items in stack for original request"), and 3237-3242 splits the count off that stack;
 * gameshow_ticket.js verbs.use (96-130) then works on `this`, the split, and apiDelete()s it. Nothing
 * falls back to another stack. Two partial stacks of one class in one bag are normal there: arrivals
 * top up partial stacks (bag.js addItemStack 191-206), but nothing merges stacks already held except a
 * drag onto one or the Stack Up card (pack_stack_up_bags).
 *
 * The remake's pack is one count per class; a verb's stack is marked (bags-feature packVerbOn) and the
 * next fall of its class comes off it. The mark used to be a 1.5 s take, and the ticket leaves only
 * when its wheel pays (or after 5 minutes unspun), so by then the take had lapsed and the first stack
 * in slot order gave.
 */
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { removeItem } from '../public/js/inventory.js?v=f2b875a0';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=922fe837';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const realNow = Date.now;
let clock = 0;
beforeEach(() => {
  clock = realNow();
  Date.now = () => clock;
});
afterEach(() => {
  Date.now = realNow;
});

const engineFor = (inv) => ({
  mode: 'solo', inv, started: true, data: {}, said: [],
  setData(k, v) { this.data[k] = v; }, pushActivity(t) { this.said.push(t); }, toast() {}, param: () => null, save() {}, updateHud() {}, refreshPack() {},
  query: () => null,
});

/** A Bigger Gray Bag (b1) holding two stacks of `cls` (a, b), first in the pack row, with 4 Cherries beside it. */
function start(cls, a, b) {
  const inv = { bag_bigger_gray: 1, [cls]: a + b, cherry: 4 };
  const prefs = {
    bags: [{ key: 'b1', cls: 'bag_bigger_gray' }],
    place: { pack: ['@b1', 'cherry'], b1: [cls, cls] },
    n: { pack: [0, 4], b1: [a, b] },
  };
  const e = engineFor(inv);
  bagsFeature.restore(JSON.parse(JSON.stringify({ v: 1, prefs, rock: {}, open: 'b1', migrated: true, starter: 'none', packing: 'fixed' })), e);
  bagsFeature.packLayout(e);
  return e;
}
const bag = (e) => bagsFeature.packLayout(e).bags.b1.slots.map((s) => (s.kind === 'empty' ? '' : `${s.cls}:${s.count}`));

describe('Use one on the second Gameshow Ticket stack (Austin 2026-12-13)', () => {
  it('the wheel pays minutes later and the ticket comes off the 8, not the 10', () => {
    const e = start('gameshow_ticket', 10, 8);
    bagsFeature.packFocus({ cls: 'gameshow_ticket', container: 'b1', index: 1 }, e);
    // game.js: the press on Use one marks the menu's stack (markVerbStack), then useGameshowTicket spawns the wheel.
    assert.equal(bagsFeature.packVerbOn({ cls: 'gameshow_ticket', container: 'b1', index: 1 }, e), true);
    // The HUD redraws while the wheel appears and spins (1.2 + 2.5 + 1.5 s), and the player may wait to spin.
    for (let s = 0; s < 180; s += 5) {
      clock += 5000;
      bagsFeature.packLayout(e);
    }
    // applySpinningWheelReward / spendSpinningWheelTicket: removeItem(inv, ticket, 1).
    removeItem(e.inv, 'gameshow_ticket', 1);
    assert.deepEqual(bag(e), ['gameshow_ticket:10', 'gameshow_ticket:7']);
  });

  it('the old mark (a 1.5 s take) had lapsed by then, so the first stack gave: the bug as reported', () => {
    const e = start('gameshow_ticket', 10, 8);
    bagsFeature.packFocus({ cls: 'gameshow_ticket', container: 'b1', index: 1 }, e);
    bagsFeature.packTakeFrom('gameshow_ticket', 1, e);
    clock += 8000;
    removeItem(e.inv, 'gameshow_ticket', 1);
    assert.deepEqual(bag(e), ['gameshow_ticket:9', 'gameshow_ticket:8']);
  });

  it('an unspun wheel (5 minutes) still spends the chosen stack\'s ticket', () => {
    const e = start('gameshow_ticket', 10, 8);
    bagsFeature.packVerbOn({ cls: 'gameshow_ticket', container: 'b1', index: 1 }, e);
    clock += 5 * 60000 + 600;
    removeItem(e.inv, 'gameshow_ticket', 1);
    assert.deepEqual(bag(e), ['gameshow_ticket:10', 'gameshow_ticket:7']);
  });
});

/**
 * The sweep: every pack verb that takes items, as each lands (now, after a timed action, when the
 * server answers, when the wheel pays). Each runs on the second of two stacks of its class in one bag;
 * the second gives, the first keeps all it had.
 */
const VERBS = [
  // verb, class, stack a, stack b, taken, when it lands (ms after the press)
  ['use (Gameshow Ticket: the wheel pays)', 'gameshow_ticket', 10, 8, 1, 3 * 60000],
  ['eat one', 'apple', 40, 12, 1, 0],
  ['eat several (the How many chooser)', 'apple', 40, 12, 5, 0],
  ['drink', 'orange_juice', 6, 3, 1, 0],
  ['drop (online: the server answers)', 'plank', 50, 20, 7, 4000],
  ['drop all of the stack', 'plank', 50, 20, 20, 0],
  ['give (online: the gift lands)', 'pumpkin_pie', 5, 2, 2, 30000],
  ['sell (the vendor takes it now)', 'dullite', 50, 12, 12, 0],
  ['shuck / transform (a timed action)', 'corn', 30, 9, 1, 2500],
  ['feed an animal (a timed action)', 'grain', 50, 6, 1, 3000],
  ['plant (a seed into a plot)', 'seed_spinach', 30, 5, 1, 2000],
  ['season a bean', 'bean_plain', 30, 4, 1, 1500],
  ['use a powder (No-No Powder)', 'no_no_powder', 10, 4, 1, 1200],
];

describe('every verb that takes items takes from its own stack', () => {
  for (const [verb, cls, a, b, n, at] of VERBS) {
    it(`${verb}: ${n} of ${cls} off the second stack (${b}), the first keeps ${a}`, () => {
      const e = start(cls, a, b);
      assert.equal(bagsFeature.packVerbOn({ cls, container: 'b1', index: 1 }, e), true);
      clock += Math.floor(at / 2);
      bagsFeature.packLayout(e);
      clock += at - Math.floor(at / 2);
      removeItem(e.inv, cls, n);
      // A stack that empties frees its slot, and the bag's trailing free slots are not listed (#786).
      assert.deepEqual(bag(e), [`${cls}:${a}`, ...(b - n > 0 ? [`${cls}:${b - n}`] : [])]);
    });
  }
});

describe('the mark is one verb\'s', () => {
  it('the first fall ends it: the next fall, by some other way, comes off the first stack again (bag.js removeItemStackClass)', () => {
    const e = start('apple', 40, 12);
    bagsFeature.packVerbOn({ cls: 'apple', container: 'b1', index: 1 }, e);
    removeItem(e.inv, 'apple', 1);
    assert.deepEqual(bag(e), ['apple:40', 'apple:11']);
    removeItem(e.inv, 'apple', 2);
    assert.deepEqual(bag(e), ['apple:38', 'apple:11']);
  });

  it('a newer verb on the other stack takes its place (a refused one leaves nothing behind it)', () => {
    const e = start('apple', 40, 12);
    bagsFeature.packVerbOn({ cls: 'apple', container: 'b1', index: 1 }, e);
    bagsFeature.packVerbOn({ cls: 'apple', container: 'b1', index: 0 }, e);
    removeItem(e.inv, 'apple', 1);
    assert.deepEqual(bag(e), ['apple:39', 'apple:12']);
  });

  it('more than the stack holds: all of it, then the rest in slot order', () => {
    const e = start('apple', 40, 12);
    bagsFeature.packVerbOn({ cls: 'apple', container: 'b1', index: 1 }, e);
    removeItem(e.inv, 'apple', 15);
    assert.deepEqual(bag(e), ['apple:37']);
  });

  it('lapses after 10 minutes', () => {
    const e = start('apple', 40, 12);
    bagsFeature.packVerbOn({ cls: 'apple', container: 'b1', index: 1 }, e);
    clock += 10 * 60000 + 1;
    removeItem(e.inv, 'apple', 1);
    assert.deepEqual(bag(e), ['apple:39', 'apple:12']);
  });

  it('a slot that does not hold the class, or a class whose copies differ (wear, words), is not marked', () => {
    const e = start('apple', 40, 12);
    assert.equal(bagsFeature.packVerbOn({ cls: 'cherry', container: 'b1', index: 1 }, e), false);
    // js/tools.js copies: a tool or a jar (and, with R63, a card or a joke) leaves by its copy (packTakeUnit).
    const t = start('pick', 1, 1);
    assert.equal(bagsFeature.packVerbOn({ cls: 'pick', container: 'b1', index: 1 }, t), false);
  });
});

describe('game.js: every route to a stack\'s verb marks that stack', () => {
  const game = readFileSync(join(ROOT, 'public/game.js'), 'utf8');

  it('one capture listener on the stack menu marks its stack for every press (rows, number keys, choosers, both skins)', () => {
    assert.match(game, /getElementById\('pack-popover'\)\?\.addEventListener\('click', \(e\) => \{\s*const press = e\.target\?\.closest\?\.\('button, \.vm-row'\);[\s\S]{0,320}markVerbStack\(packSelected, packSelectedPlace\);\s*\}, true\);/);
    assert.match(game, /function markVerbStack\(classTsid, place\) \{[\s\S]{0,260}features\.query\('packVerbOn'/);
  });

  it('Shift-click uses the stack clicked', () => {
    assert.match(game, /if \(event\.shiftKey && [^\n]*getPackUseInfo\(s\.classTsid\)\.usable\) \{\s*closePackPopover\(\);[\s\S]{0,120}markVerbStack\(s\.classTsid, packPlaceOf\(slot\)\);\s*usePackItem\(s\.classTsid\);/);
  });

  it('Use one, eat and the paradise ticket no longer set their own lapsing take', () => {
    const pop = game.slice(game.indexOf('function renderPackPopover('), game.indexOf('function renderPackRow('));
    assert.doesNotMatch(pop, /takeFromMenuStack\(classTsid, (1|n)\);/);
  });
});
