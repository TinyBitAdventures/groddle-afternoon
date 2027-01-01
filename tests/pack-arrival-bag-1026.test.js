/**
 * #1026 (player report 2026-12-05): she picked 8 Beads of Nyanite Necklace up from her house floor
 * and could not find them in her pack. All 16 pack slots held bags, so they went into a closed bag
 * (her Bigger Green Bag), where Glitch put them too (bag.js addItemStack 113-188; pack-slots.js
 * layoutPack phase 2b); nothing said where.
 *
 * Glitch showed it: the server's FLOOR_TO_PACK announcement flew the icon to its dest_path, and a
 * slot in a closed bag is drawn at the bag's own pack slot (glitch-client PackDisplayManager.as
 * translateSlotCenterToGlobal 1039-1065; AnnouncementController.as 1310-1331). Ours on top: the
 * line names the bag, and Modern lights the bag's slot briefly (Classic: the line only, as Glitch lit
 * no bag). Every path that adds to the pack goes through the bags feature's reconcile (the layout
 * before and after), so the pick-up, a trade, mail and a make all get it; nothing moves.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ITEM_CATALOG, addItem, ensureItem, isToolItem } from '../public/js/inventory.js?v=f2b875a0';
import { PACK_CAPACITY, layoutPack, normalizePrefs } from '../public/js/pack-slots.js?v=faee49b7';
import { ARRIVAL_NAME_MS, BAG_LIT_MS, arrivalNote, bagArrivals, noteArrivalLine } from '../public/js/pack-arrivals.js?v=1b996635';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=d3d169e7';
import { DROP_TEXT } from '../public/js/drops-mp.js?v=08f86f56';
import { completeLine } from '../public/js/trade.js?v=7c54884a';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const BEAD = 'artifact_necklace_amazonite_piece';
const NAMES = { [BEAD]: ['Bead of Nyanite Necklace', 'Beads of Nyanite Necklace'], cherry: ['Cherry', 'Cherries'] };
ensureItem(BEAD, { label: 'Bead of Nyanite Necklace', namePlural: 'Beads of Nyanite Necklace' });
ensureItem('bag_bigger_green', { label: 'Bigger Green Bag' });
ensureItem('bag_bigger_gray', { label: 'Bigger Gray Bag' });
const namesOf = (cls) => NAMES[cls] || [];
const OPTS = { capacity: PACK_CAPACITY, catalog: ITEM_CATALOG, isTool: isToolItem, order: Object.keys(ITEM_CATALOG), labels: { bag_bigger_green: 'Bigger Green Bag', bag_bigger_gray: 'Bigger Gray Bag' } };

/** Her pack's shape: all 16 slots hold bags, the Bigger Green Bag first with room (t1026 pack.json). */
const BAG_KEYS = Array.from({ length: 16 }, (_, i) => `b${i + 1}`);
const PREFS = {
  bags: BAG_KEYS.map((key, i) => ({ key, cls: i === 0 ? 'bag_bigger_green' : 'bag_bigger_gray' })),
  place: { pack: BAG_KEYS.map((k) => `@${k}`), b1: ['cherry'] },
  n: { b1: [3] },
};
const INV = { bag_bigger_green: 1, bag_bigger_gray: 15, cherry: 3 };

describe('#1026: a stack that lands in a closed bag says which bag', () => {
  it('the repro: 8 beads into a pack full of bags go into the Bigger Green Bag (unchanged), and the arrival names it', () => {
    const before = layoutPack(INV, PREFS, OPTS);
    const after = layoutPack({ ...INV, [BEAD]: 8 }, before.prefs, OPTS);
    assert.equal(after.pack.slots.filter((s) => s.kind === 'bag').length, 16);
    assert.ok(!after.pack.slots.some((s) => s.kind === 'stack'), 'no pack slot shows them');
    assert.deepEqual(after.bags.b1.slots.map((s) => `${s.cls}:${s.count}`), ['cherry:3', `${BEAD}:8`]);
    const came = bagArrivals(before, after);
    assert.deepEqual(came, [{ cls: BEAD, n: 8, bags: [{ key: 'b1', cls: 'bag_bigger_green', label: 'Bigger Green Bag', n: 8 }] }]);
    assert.equal(noteArrivalLine(DROP_TEXT.picked(8, 'Beads of Nyanite Necklace'), came, namesOf).text,
      'You picked up 8× Beads of Nyanite Necklace (in your Bigger Green Bag).');
    assert.equal(noteArrivalLine('You picked up 8× Bead of Nyanite Necklace.', came, namesOf).text,
      'You picked up 8× Bead of Nyanite Necklace (in your Bigger Green Bag).');
  });

  it('an open bag shows its stacks: no arrival; a move or the rock giving back is no arrival', () => {
    const before = layoutPack(INV, PREFS, OPTS);
    const after = layoutPack({ ...INV, [BEAD]: 8 }, before.prefs, OPTS);
    assert.deepEqual(bagArrivals(before, after, { open: 'b1' }), []);
    // Same totals, the beads now in another bag (a drag): nothing came.
    const moved = layoutPack({ ...INV, [BEAD]: 8 }, { ...after.prefs, place: { ...after.prefs.place, b1: ['cherry'], b2: [BEAD] }, n: { ...after.prefs.n, b1: [3], b2: [8] } }, OPTS);
    assert.equal(moved.bags.b2.slots[0]?.cls, BEAD);
    assert.deepEqual(bagArrivals(after, moved), []);
    // Rock-held before, slotted after (rewards_return): the rock says its own line.
    assert.deepEqual(bagArrivals({ ...before, rock: { [BEAD]: 8 } }, after), []);
  });

  it('split and named bags read plainly; a line that already says the bag is left alone', () => {
    const a = { cls: 'cherry', n: 5, bags: [{ key: 'b1', label: 'Bigger Green Bag', n: 3 }] };
    assert.equal(arrivalNote(a), ' (3 in your Bigger Green Bag)');
    assert.equal(arrivalNote({ ...a, bags: [...a.bags, { key: 'b2', label: 'Snacks', n: 2 }] }), ' (3 in your Bigger Green Bag and 2 in your Snacks)');
    const pouch = { cls: 'cherry', n: 2, bags: [{ key: 'b7', label: 'Elemental Pouch', n: 2 }] };
    assert.equal(noteArrivalLine('You picked up 2× Cherry into your Elemental Pouch.', [pouch], namesOf).text, 'You picked up 2× Cherry into your Elemental Pouch.');
    // A line about something else is left alone.
    assert.deepEqual(noteArrivalLine('You dropped 2× Apple.', [pouch], namesOf), { text: 'You dropped 2× Apple.', used: [] });
  });

  it('siblings: a trade names the bag after what came (its last mention), mail and a make too', () => {
    const came = [{ cls: BEAD, n: 8, bags: [{ key: 'b1', label: 'Bigger Green Bag', n: 8 }] }];
    const trade = completeLine('Ann', { items: [{ c: 'cherry', n: 3 }] }, { items: [{ c: BEAD, n: 8 }] }, null, (c, n) => (n === 1 ? namesOf(c)[0] : namesOf(c)[1]));
    assert.match(noteArrivalLine(trade, came, namesOf).text, /for 8 Beads of Nyanite Necklace \(in your Bigger Green Bag\)$/);
    assert.equal(noteArrivalLine('Ann sent you 8 Beads of Nyanite Necklace.', came, namesOf).text, 'Ann sent you 8 Beads of Nyanite Necklace (in your Bigger Green Bag).');
    assert.equal(noteArrivalLine('You made 8 Beads of Nyanite Necklace!', came, namesOf).text, 'You made 8 Beads of Nyanite Necklace (in your Bigger Green Bag)!');
  });
});

describe('#1026: through the shared add-to-pack point (bags-feature reconcile)', () => {
  const engineFor = () => {
    const data = {};
    const e = {
      mode: 'solo', started: true, inv: { ...INV }, data, lit: [],
      setData: (k, v) => { data[k] = v; }, param: () => null, pushActivity: () => {}, toast: () => {},
      updateHud: () => {}, refreshPack: () => {}, playSound: () => {}, save: () => {},
      packBagsArrived: (keys) => e.lit.push(...keys),
      itemLabelOf: (id) => ITEM_CATALOG[id]?.label || '',
    };
    bagsFeature.init(e);
    bagsFeature.restore({ v: 1, prefs: normalizePrefs(PREFS), rock: {}, open: '', migrated: true, starter: 'none' }, e);
    bagsFeature.packLayout(e);
    return e;
  };

  it('a pick-up: the line names the bag and the Green Bag is the one lit (fails before #1026)', () => {
    const e = engineFor();
    addItem(e.inv, BEAD, 8);
    const line = DROP_TEXT.picked(8, 'Bead of Nyanite Necklace');
    // toast and pushActivity both ask, before the pack is drawn again: the same words both times.
    assert.equal(bagsFeature.packArrivalNote(line, e), 'You picked up 8× Bead of Nyanite Necklace (in your Bigger Green Bag).');
    assert.equal(bagsFeature.packArrivalNote(line, e), 'You picked up 8× Bead of Nyanite Necklace (in your Bigger Green Bag).');
    // The line only looks: the pack takes the change in when it is drawn again, and lights the bag then.
    assert.deepEqual(e.lit, []);
    bagsFeature.packLayout(e);
    assert.deepEqual(e.lit, ['b1']);
    assert.equal(bagsFeature.packArrivalNote(line, e), 'You picked up 8× Bead of Nyanite Necklace (in your Bigger Green Bag).');
    assert.equal(e.data.packArrived, `${BEAD}:8:b1=8`);
    assert.equal(bagsFeature.packArrivalBag(BEAD), 'b1');
    // A later, different line about the beads is not told again.
    assert.equal(bagsFeature.packArrivalNote('You dropped 1× Bead of Nyanite Necklace.', e), 'You dropped 1× Bead of Nyanite Necklace.');
  });

  it('a later flight still finds the bag that holds the class, and a stack in the pack row or the open bag needs none (W530)', () => {
    const e = engineFor();
    const now = Date.now;
    try {
      addItem(e.inv, BEAD, 2);
      bagsFeature.packLayout(e);
      Date.now = () => now() + ARRIVAL_NAME_MS + 1000;
      assert.equal(bagsFeature.packArrivalBag(BEAD), 'b1');
      bagsFeature.packToggleBag('b1', e);
      bagsFeature.packLayout(e);
      assert.equal(bagsFeature.packArrivalBag(BEAD), '');
      assert.equal(bagsFeature.packArrivalBag('no_such_item'), '');
    } finally {
      Date.now = now;
    }
  });

  it('a gain (pushActivity { effects: { items } }) gets its bag once; the open bag gets nothing', () => {
    const e = engineFor();
    addItem(e.inv, BEAD, 2);
    const a = bagsFeature.packArrivalOf(BEAD, 'gain:You found some.', e);
    assert.equal(arrivalNote(a), ' (in your Bigger Green Bag)');
    assert.equal(bagsFeature.packArrivalOf(BEAD, 'gain:Something else.', e), null);
    const o = engineFor();
    bagsFeature.packToggleBag('b1', o);
    addItem(o.inv, BEAD, 2);
    assert.equal(bagsFeature.packArrivalNote('You picked up 2× Beads of Nyanite Necklace.', o), 'You picked up 2× Beads of Nyanite Necklace.');
    assert.deepEqual(o.lit, []);
  });

  it('asking never moves a stack: a class taken out and put back mid-verb, with a line between, keeps its slot', () => {
    const e = engineFor();
    const at = () => bagsFeature.packLayout(e).bags.b1.slots.map((s) => s.cls || '');
    addItem(e.inv, BEAD, 2);
    bagsFeature.packLayout(e);
    const before = at();
    e.inv.cherry = 0;
    bagsFeature.packArrivalNote('You used 3 Cherries.', e);
    e.inv.cherry = 3;
    assert.deepEqual(at(), before);
  });

  it('nothing is named once the moment has passed', () => {
    assert.ok(ARRIVAL_NAME_MS >= 1000 && ARRIVAL_NAME_MS <= 5000);
  });
});

describe('#1026: game.js and the stylesheet', () => {
  const game = read('public/game.js');
  const css = read('public/style.css');
  const classic = read('public/css/classic.css');

  it('toast and pushActivity name the bag the same way; the gain label too', () => {
    assert.match(game, /function toast\(msg, ms = 3000\) \{\n  const text = wholeStatAmounts\(bagNoted\(msg\)\);[\s\S]{0,140}notify\.notice\(text, html \? \{ ms: Math\.max\(ms, 7000\), html \} : \{ ms \}\);/);
    assert.match(game, /if \(typeof msg === 'string'\) msg = wholeStatAmounts\(bagNoted\(msg\)\);/);
    assert.match(game, /features\.query\('packArrivalOf', id, gainKey, engine\)/);
  });

  it('the light: Modern only, on the bag slot, kept through a redraw; flights land on the bag', () => {
    assert.match(game, /packBagsArrived: \(keys\) => lightArrivedBags\(keys\)/);
    assert.match(game, /function lightArrivedBags\(keys = \[\]\) \{\n  if \(!modernUi\(\)/);
    assert.match(game, /renderOpenBagRow\(packLayout, openKey\);\n  if \(arrivedBags\.size\) relightArrivedBags\(\);/);
    assert.match(game, /features\.query\('packArrivalBag', classTsid\)/);
    // W530: #pack-scroll is no box (display: contents) but where the pack scrolls.
    assert.match(css, /^\.pack-scroll \{ display: contents; \}/m);
    assert.match(game, /if \(slot && \(!view\?\.width \|\| /);
    const rule = css.match(/\[data-ui="modern"\] \.pack-slots \.pack-slot\.pack-bag-arrived,[\s\S]*?animation: pack-bag-arrived ([\d.]+)s /);
    assert.ok(rule, 'the Modern rule');
    assert.equal(Math.round(Number(rule[1]) * 1000), BAG_LIT_MS);
    assert.ok(!/pack-bag-arrived/.test(classic), 'Classic draws no light (Glitch had none)');
    assert.ok(!/^\.pack-slot[^{]*pack-bag-arrived/m.test(css), 'every rule is scoped to Modern');
  });
});
