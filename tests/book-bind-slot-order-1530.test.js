/**
 * #1530 (Amythien): binding and unbinding a working Book while carrying another
 * Book in a bag on the far right must never move the other Book into a bag on
 * the left (nor swap their titles/contents), in both fixed-slot and Pack Tightly modes.
 *
 * Run: node --test tests/book-bind-slot-order-1530.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BOOK_CLASS, bindBook } from '../public/js/books.js?v=86e602b5';
import { addItem, countItem } from '../public/js/inventory.js?v=f2b875a0';
import { unitPlaces } from '../public/js/pack-slots.js?v=e6d9c845';
import { bindToolInventory, createToolConditionState } from '../public/js/tools.js?v=485be1b4';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=79443cc0';
import { giveBook, hallBooksFeature, packBooks, unbindHeldBook } from '../public/js/features/hall-books-feature.js?v=20dba2b2';
import { carriedNoteList, giveCarriedNote, streetFurnitureFeature, takeCarriedNote } from '../public/js/features/street-furniture-feature.js?v=a40942f8';
import { fakePixi } from './fake-scene.js';

globalThis.PIXI = fakePixi;

function makeEngine({ tight = false } = {}) {
  const inv = {};
  const toolState = createToolConditionState();
  bindToolInventory(toolState, inv);
  // Three Bigger Bags across the pack (left, middle, far right), plus enough filler
  // in the main pack so new notes/books route into the bags (just like a full player pack).
  addItem(inv, 'bag_bigger', 3);
  for (let i = 0; i < 13; i += 1) addItem(inv, `apple`, 1);
  // Use 13 distinct filler classes so all 13 non-bag main pack slots are occupied.
  delete inv.apple;
  const fillers = [
    'apple', 'banana', 'cherry', 'orange', 'lemon', 'plum', 'pear',
    'allspice', 'bean', 'egg', 'meat', 'milk_butterfly', 'grain',
  ];
  for (const f of fillers) addItem(inv, f, 1);

  const engine = {
    started: true,
    mode: 'solo',
    inv,
    toolState,
    pc: { name: 'Amythien', imaginationUpgrades: [] },
    learnedSkills: ['penmanship_1'],
    refreshPack() {
      bagsFeature.packLayout(engine);
    },
    updateHud() {},
    save() {},
    toast() {},
    pushActivity() {},
    playSound() {},
    setData() {},
    query(name, ...args) {
      if (typeof bagsFeature[name] === 'function') return bagsFeature[name](...args);
      return null;
    },
  };

  bagsFeature._reset?.();
  streetFurnitureFeature._reset?.();
  hallBooksFeature._reset?.();
  bagsFeature.init?.(engine);
  hallBooksFeature.init?.(engine);
  if (tight) bagsFeature.setPackTightly?.(true, engine);
  else bagsFeature.setPackTightly?.(false, engine);

  const layout0 = bagsFeature.packLayout(engine);
  const bagKeys = Object.keys(layout0.bags);
  assert.equal(bagKeys.length, 3, 'three bags laid out');
  return { engine, bagKeys, leftBag: bagKeys[0], midBag: bagKeys[1], rightBag: bagKeys[2] };
}

function bookLocations(engine) {
  const layout = bagsFeature.packLayout(engine);
  const places = unitPlaces(layout, BOOK_CLASS);
  const titles = packBooks(engine).map((b) => b?.title || null);
  return places.map((p, i) => ({ container: p.container, index: p.index, title: titles[i] }));
}

describe('#1530: binding and unbinding a working Book keeps another Book in its bag', () => {
  for (const tight of [false, true]) {
    it(`preserves the far-right Book across repeated bind/unbind cycles (Pack Tightly: ${tight})`, () => {
      const { engine, leftBag, rightBag } = makeEngine({ tight });

      // Put an already-bound "Keepsake Book" into the far-right bag.
      const keepsake = bindBook([{ title: 'Old Page', body: 'Keep me on the right.', lastEditor: 'Amythien' }], 'Keepsake Book').book;
      assert.equal(giveBook(engine, keepsake), true);
      let locs = bookLocations(engine);
      assert.equal(locs.length, 1);
      // Move the Keepsake Book into the far-right bag (like Amythien's setup).
      const moved = bagsFeature.packMove(
        { container: locs[0].container, index: locs[0].index },
        { container: rightBag, index: 0 },
        engine,
      );
      assert.equal(moved.ok, true, 'moved Keepsake Book to far-right bag');
      locs = bookLocations(engine);
      assert.deepEqual(locs, [{ container: rightBag, index: 0, title: 'Keepsake Book' }]);

      // Add three unbound draft notes (they land in the leftmost bag).
      giveCarriedNote(engine, { title: 'Draft 1', body: 'Chapter one' });
      giveCarriedNote(engine, { title: 'Draft 2', body: 'Chapter two' });
      giveCarriedNote(engine, { title: 'Draft 3', body: 'Chapter three' });

      // Repeat bind -> unbind three times, checking Keepsake Book NEVER leaves rightBag.
      for (let round = 1; round <= 3; round += 1) {
        const notes = carriedNoteList(engine);
        assert.equal(notes.length, 3, `round ${round}: 3 notes before bind`);
        const built = bindBook(notes, `Working Draft ${round}`);
        assert.equal(built.ok, true);
        for (const n of notes) takeCarriedNote(engine, n.id);
        assert.equal(giveBook(engine, built.book), true);

        locs = bookLocations(engine);
        assert.equal(locs.length, 2, `round ${round}: 2 books after bind`);
        const keptAfterBind = locs.find((x) => x.title === 'Keepsake Book');
        const workingAfterBind = locs.find((x) => x.title === `Working Draft ${round}`);
        assert.equal(keptAfterBind?.container, rightBag, `round ${round}: Keepsake Book stayed in far-right bag after bind`);
        assert.equal(workingAfterBind?.container, leftBag, `round ${round}: Working Draft landed in left bag after bind`);

        // Unbind the working book (copy index of Working Draft, which is 0 in leftBag).
        const workIdx = locs.findIndex((x) => x.title === `Working Draft ${round}`);
        assert.equal(workIdx, 0, `round ${round}: Working Draft is copy 0`);
        assert.equal(unbindHeldBook(engine, workIdx), true, `round ${round}: unbound Working Draft`);

        locs = bookLocations(engine);
        assert.deepEqual(
          locs.map((x) => ({ container: x.container, title: x.title })),
          [{ container: rightBag, title: 'Keepsake Book' }],
          `round ${round}: Keepsake Book stayed in far-right bag after unbind (never teleported left)`,
        );
        assert.equal(countItem(engine.inv, BOOK_CLASS), 1);
      }
    });
  }
});
