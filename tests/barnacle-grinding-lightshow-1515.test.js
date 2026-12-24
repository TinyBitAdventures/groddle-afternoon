/**
 * #1515: Barnacle Grinding Lightshow — grinding 50x barnacles with a full pack used to call
 * dropGrinderRemainder() on every 60-100 ms craft tick, tearing down and rebuilding room sprites
 * and stencil masks at 10-17 Hz. Overflow is now buffered on activeCraftSession.pendingDropped and
 * flushed ONCE on finishMakeCraft() (covering completion, cancel, and mid-batch abort), and
 * dropWorldStack() passes pile: homeStackPlace() !== '' so overflow at home merges into one pile.
 * Run: node --test tests/barnacle-grinding-lightshow-1515.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  craftRecipe,
  ensureMakingItems,
  setRecipeCatalog,
} from '../public/js/making.js?v=eca8e5bf';
import { createInventory } from '../public/js/inventory.js?v=f2b875a0';
import { createDroppedItemState, dropInventoryStack, listDroppedStacks } from '../public/js/world-items.js?v=79bac825';

const pub = join(dirname(fileURLToPath(import.meta.url)), '../public');
const game = readFileSync(join(pub, 'game.js'), 'utf8');

before(() => {
  setRecipeCatalog(JSON.parse(readFileSync(join(pub, 'assets/content/recipes.json'), 'utf8')));
  ensureMakingItems();
});

describe('#1515 barnacle grinding overflow buffering and home pile merge', () => {
  it('updateMakeCraft buffers result.dropped per tick instead of calling dropGrinderRemainder', () => {
    const updateFn = game.slice(game.indexOf('function updateMakeCraft('), game.indexOf('function grinderPackRoom('));
    assert.match(updateFn, /bufferGrinderRemainder\(record, result\.dropped\);/);
    assert.doesNotMatch(updateFn, /dropGrinderRemainder\(/, 'must never drop on every tick');
  });

  it('finishMakeCraft flushes pendingDropped once, and cancelMakeCraft / mid-batch abort route through it', () => {
    const finishFn = game.slice(game.indexOf('function finishMakeCraft('), game.indexOf('function cancelMakeCraft('));
    const cancelFn = game.slice(game.indexOf('function cancelMakeCraft('), game.indexOf('function updateMakeCraft('));
    const updateFn = game.slice(game.indexOf('function updateMakeCraft('), game.indexOf('function grinderPackRoom('));
    const flushFn = game.slice(game.indexOf('function flushGrinderRemainder('), game.indexOf('function dropGrinderRemainder('));

    assert.match(finishFn, /flushGrinderRemainder\(record\);/);
    assert.match(cancelFn, /finishMakeCraft\(record, \{ close, quiet, cancelled: true \}\);/);
    assert.match(updateFn, /finishMakeCraft\(record, \{ cancelled: true, quiet: transmogFailed \}\);/);
    assert.match(flushFn, /record\.pendingDropped = null;/, 'clears buffer to prevent double-flush');
    assert.match(flushFn, /if \(Object\.keys\(pending\)\.length\) dropGrinderRemainder\(pending\);/);
    assert.match(game, /activeCraftSession = \{ timer, key, recipe, qty: n, made: 0, opts: sessionOpts, pendingDropped: \{\} \};/);
  });

  it('buffers a 50x barnacle grind into one single batch-end drop (and flushes partial count on cancel)', () => {
    // Extract and test the buffering + flush semantics over 50 units and a 17-unit cancel.
    const runBatch = (unitsToRun, { cancelAfter = null } = {}) => {
      const inv = createInventory({ grand_ol_grinder: 1, barnacle: unitsToRun });
      const pc = { energy: 500, mood: 100, xp: 0, imagination: 0, imaginationUpgrades: [] };
      const record = { pendingDropped: {}, made: 0 };
      const drops = [];
      const flush = () => {
        const pending = record.pendingDropped;
        if (!pending) return;
        record.pendingDropped = null;
        if (Object.keys(pending).length) drops.push({ ...pending });
      };
      for (let i = 1; i <= unitsToRun; i++) {
        const res = craftRecipe(inv, pc, 'crush_barnacle', {
          learned: [],
          upgrades: [],
          room: () => 0,
          unitIndex: i,
          batchQty: unitsToRun,
        });
        assert.equal(res.ok, true);
        for (const [cls, n] of Object.entries(res.dropped || {})) {
          if (n > 0) record.pendingDropped[cls] = (record.pendingDropped[cls] || 0) + n;
        }
        record.made += 1;
        if (cancelAfter === i) {
          flush();
          break;
        }
      }
      flush(); // second flush is a no-op if already cancelled
      return { made: record.made, drops };
    };

    const full = runBatch(50);
    assert.equal(full.made, 50);
    assert.deepEqual(full.drops, [{ barnacle_talc: 50 }], '50x overflow drops in one batch');

    const cancelled = runBatch(50, { cancelAfter: 17 });
    assert.equal(cancelled.made, 17);
    assert.deepEqual(cancelled.drops, [{ barnacle_talc: 17 }], 'cancelled grind flushes 17 overflow once');
  });

  it('dropWorldStack passes pile: homeStackPlace() !== "" so >20 overflow merges cleanly into one home pile', () => {
    const dropFn = game.slice(game.indexOf('dropWorldStack('), game.indexOf('placeWorldStack('));
    assert.match(dropFn, /pile: homeStackPlace\(\) !== ''/);

    // At home (pile: true): two batches of >20 talc merge into a single pile instead of stacking overlapping rows.
    const homeState = createDroppedItemState();
    const first = dropInventoryStack(homeState, { barnacle_talc: 30 }, 'HOME_INT', 'barnacle_talc', 30, { x: 400, y: 500 }, { now: 1, merge: true, pile: true });
    const second = dropInventoryStack(homeState, { barnacle_talc: 50 }, 'HOME_INT', 'barnacle_talc', 50, { x: 400, y: 500 }, { now: 2, merge: true, pile: true });
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    assert.equal(second.merged, true);
    assert.deepEqual(listDroppedStacks(homeState, 'HOME_INT').map((r) => r.count), [80]);

    // On a public street (pile: false): street stackmax still applies on merge.
    const streetState = createDroppedItemState();
    dropInventoryStack(streetState, { barnacle_talc: 20 }, 'GLI_PUBLIC', 'barnacle_talc', 20, { x: 400, y: 500 }, { now: 1, merge: true, pile: false });
    dropInventoryStack(streetState, { barnacle_talc: 15 }, 'GLI_PUBLIC', 'barnacle_talc', 15, { x: 400, y: 500 }, { now: 2, merge: true, pile: false });
    assert.deepEqual(listDroppedStacks(streetState, 'GLI_PUBLIC').map((r) => r.count), [20, 15]);
  });
});
