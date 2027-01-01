/**
 * Regression suite for four gameplay fixes:
 *  - #2165 (Yen): drag-dropping an Emblem (stackmax 1) from a specific bag drops that bag's
 *    slots, not another bag's, even across 2 rapid drops or when the bag tray closes mid-drag.
 *  - #2180: belt-and-suspenders fxLayer sweep in clearWorldEntities so no street FX leaks across
 *    street transitions.
 *  - #2185 (mr granberry): Level-Up / Project-Complete modals wait while inside Paradise
 *    (e.g. Radial Heights) or an active Hog Haul run, then flush via pokeScreenQueue() on exit.
 *  - #2187 part 2: gardenTag sits on entityLayer at WORLD_LABEL_Z so plots, trants, and animals
 *    never obscure "Garden", stays synced with root, and is destroyed on cleanup.
 *
 * Run: node --test tests/gameplay-batch-2165-2185-2187.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInventory, countItem } from '../public/js/inventory.js?v=f2b875a0';
import { layoutHeld, unitPlaces } from '../public/js/pack-slots.js?v=faee49b7';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=d3d169e7';
import { dropsMpFeature } from '../public/js/features/drops-mp-feature.js?v=723bfbd9';
import { pokeScreenQueue, screenQueueHold, waitForScreenGates } from '../public/js/screen-queue.js?v=14576d36';
import { BAND_Z, SUMMONED_Z, WORLD_LABEL_Z, itemZ } from '../public/js/item-bands.js?v=ef8603a4';
import { gardenPartZ } from '../public/js/garden-view.js?v=3b210982';

const ROOT = join(import.meta.dirname, '..');
const GAME_SRC = readFileSync(join(ROOT, 'public/game.js'), 'utf8');

function makeClient() {
  const listeners = new Map();
  const sent = [];
  return {
    state: 'online',
    street: 'HOUSE_681',
    me: { id: 681, name: 'Yen' },
    sent,
    on(ev, fn) {
      const list = listeners.get(ev) || [];
      list.push(fn);
      listeners.set(ev, list);
      return () => {
        const cur = listeners.get(ev) || [];
        const i = cur.indexOf(fn);
        if (i >= 0) cur.splice(i, 1);
      };
    },
    emit(ev, msg) {
      for (const fn of [...(listeners.get(ev) || [])]) fn(msg);
    },
    send(t, payload) {
      sent.push({ t, ...payload });
      return true;
    },
  };
}

describe('#2165: rapid emblem drops from Bag 2 leave Bag 1 untouched', () => {
  it('two rapid emblem_alph drops from Bag 2 keep Bag 1 intact across optimistic hide and server settlement', async () => {
    const client = makeClient();
    const inv = createInventory({ bag_bigger: 2, emblem_alph: 3 });

    // Bag 1 (b0) holds 1 emblem_alph; Bag 2 (b1) holds 2 emblem_alph at slots 0 and 1.
    const savedBagsSlice = {
      open: 'b1',
      prefs: {
        bags: [
          { key: 'b0', cls: 'bag_bigger' },
          { key: 'b1', cls: 'bag_bigger' },
        ],
        place: {
          pack: ['@b0', '@b1'],
          b0: ['emblem_alph'],
          b1: ['emblem_alph', 'emblem_alph'],
        },
        n: {
          pack: [1, 1],
          b0: [1],
          b1: [1, 1],
        },
      },
      rock: {},
    };

    const origFetch = globalThis.fetch;
    const origDocument = globalThis.document;
    globalThis.document = { baseURI: 'https://groddle.localhost/', getElementById: () => null };
    globalThis.fetch = async () => ({
      ok: true,
      json: async () => ({
        items: { emblem_alph: { name: 'Emblem of Alph', stackmax: 1, tradeable: true } },
        applied: [],
        drops: [],
      }),
    });

    const engine = {
      mode: 'multiplayer',
      started: true,
      inv,
      pc: { imaginationUpgrades: [] },
      streetTsid: 'RH_HOME_INT',
      player: { x: 400, y: 620 },
      setData() {},
      toast() {},
      say() {},
      playSound() {},
      pushActivity() {},
      save() {},
      refreshPack() {
        bagsFeature.packLayout(engine);
      },
      droppedItemsChanged() {},
      query(name, ...args) {
        if (name === 'realtimeClient') return client;
        if (name === 'realtimeMe') return { id: 681, name: 'Yen' };
        if (name === 'homeDropOrigin') return { owner: 681, room: 'interior', floor: 0, houseX: 0, own: true };
        if (name === 'homeScene') return { inHome: true, owned: true, room: 'interior', floor: 0, ox: 0 };
        if (name === 'ledgerReceipt') return true;
        if (name === 'tradeApplied') return false;
        if (name === 'tradeMarkApplied') return true;
        if (typeof bagsFeature[name] === 'function') return bagsFeature[name](...args);
        if (typeof dropsMpFeature[name] === 'function') return dropsMpFeature[name](...args);
        return null;
      },
    };

    try {
      bagsFeature.init(engine);
      bagsFeature.restore(savedBagsSlice, engine);
      const before = bagsFeature.packLayout(engine);
      assert.deepEqual(
        unitPlaces(before, 'emblem_alph').map((p) => `${p.container}:${p.index}`),
        ['b0:0', 'b1:0', 'b1:1'],
      );

      dropsMpFeature.init(engine);
      dropsMpFeature.onTick(16, Date.now(), engine);
      await new Promise((r) => setTimeout(r, 10));
      client.emit('msg:ground_state', { street: 'HOUSE_681', stacks: [] });

      // Drop #1 from Bag 2 slot 0: packVerbOn marks `once: true`, then packTakeFrom promotes it
      // to an explicit reservation (clearing `once`) BEFORE sharedDrop triggers optimistic redraw.
      assert.equal(bagsFeature.packVerbOn({ cls: 'emblem_alph', container: 'b1', index: 0 }, engine), true);
      assert.equal(
        bagsFeature.packTakeFrom('emblem_alph', 1, engine, {
          place: { cls: 'emblem_alph', container: 'b1', index: 0 },
          wait: 60000,
        }),
        true,
      );
      assert.equal(
        dropsMpFeature.sharedDrop({ classTsid: 'emblem_alph', count: 1, x: 420, y: 620, merge: false }, engine),
        true,
      );

      // Drop #2 rapidly from Bag 2 slot 1 BEFORE drop #1 settles:
      // packVerbOn on b1:1 must NOT wipe b1:0's explicit reservation!
      assert.equal(bagsFeature.packVerbOn({ cls: 'emblem_alph', container: 'b1', index: 1 }, engine), true);
      assert.equal(
        bagsFeature.packTakeFrom('emblem_alph', 1, engine, {
          place: { cls: 'emblem_alph', container: 'b1', index: 1 },
          wait: 60000,
        }),
        true,
      );
      assert.equal(
        dropsMpFeature.sharedDrop({ classTsid: 'emblem_alph', count: 1, x: 440, y: 620, merge: false }, engine),
        true,
      );

      // Optimistic view: both b1:0 and b1:1 are hidden, while Bag 1 (b0:0) stays visible!
      const optimistic = layoutHeld(
        bagsFeature.packLayout(engine),
        dropsMpFeature.packHeld(engine),
        bagsFeature.packTakes(),
      );
      assert.notEqual(optimistic.bags.b0.slots[0].held, true, 'Bag 1 b0:0 must stay visible');
      assert.equal(optimistic.bags.b1.slots[0].held, true, 'Bag 2 b1:0 should be optimistically hidden');
      assert.equal(optimistic.bags.b1.slots[1].held, true, 'Bag 2 b1:1 should be optimistically hidden');

      // Settle Drop #1: b1:0 empties, b0:0 and b1:1 remain in inv (with b1:1 still reserved).
      await new Promise((r) => setTimeout(r, 10));
      const drop1 = client.sent.find((m) => m.t === 'ground_drop');
      assert.ok(drop1, 'first ground_drop sent');
      client.emit('msg:ground_dropped', {
        status: 'settled',
        ref: drop1.ref,
        op: 'drop-1111111111111111',
        street: 'HOUSE_681',
        item: { c: 'emblem_alph', n: 1 },
        stack: { id: 'drop-1111111111111111', c: 'emblem_alph', n: 1, x: 420, y: 620, by: 681 },
      });
      assert.equal(countItem(inv, 'emblem_alph'), 2);
      assert.deepEqual(
        unitPlaces(bagsFeature.packLayout(engine), 'emblem_alph').map((p) => `${p.container}:${p.index}`),
        ['b0:0', 'b1:1'],
        'after drop #1 settles, Bag 1 b0:0 is untouched and Bag 2 loses b1:0',
      );

      // Settle Drop #2: b1:1 empties, Bag 1 b0:0 STILL untouched!
      await new Promise((r) => setTimeout(r, 250));
      const drop2 = client.sent.filter((m) => m.t === 'ground_drop')[1];
      assert.ok(drop2, 'second ground_drop sent');
      client.emit('msg:ground_dropped', {
        status: 'settled',
        ref: drop2.ref,
        op: 'drop-2222222222222222',
        street: 'HOUSE_681',
        item: { c: 'emblem_alph', n: 1 },
        stack: { id: 'drop-2222222222222222', c: 'emblem_alph', n: 1, x: 440, y: 620, by: 681 },
      });
      assert.equal(countItem(inv, 'emblem_alph'), 1);
      assert.deepEqual(
        unitPlaces(bagsFeature.packLayout(engine), 'emblem_alph').map((p) => `${p.container}:${p.index}`),
        ['b0:0'],
        'after both rapid drops settle, Bag 1 b0:0 is untouched and Bag 2 lost both emblems',
      );
    } finally {
      globalThis.fetch = origFetch;
      if (origDocument === undefined) delete globalThis.document;
      else globalThis.document = origDocument;
    }
  });

  it('packTakeSnapshot and packTakeRestore cleanly revert an unused beforeShare mark', () => {
    const snap = bagsFeature.packTakeSnapshot();
    const inv = createInventory({ emblem_alph: 2 });
    const engine = { started: true, inv, pc: { imaginationUpgrades: [] }, query: () => null, setData() {}, save() {} };
    bagsFeature.packTakeFrom('emblem_alph', 1, engine, { place: { cls: 'emblem_alph', container: 'b1', index: 0 }, wait: 60000 });
    assert.ok(bagsFeature.packTakes().some((t) => t.cls === 'emblem_alph' && t.container === 'b1' && t.index === 0));
    bagsFeature.packTakeRestore(snap);
    assert.equal(bagsFeature.packTakes().length, snap.length);
  });

  it('game.js wires beforeShare before packToSharedFloor (with revert) and preserves place in dropDraggedAtFeet', () => {
    const dropAt = GAME_SRC.slice(
      GAME_SRC.indexOf('  dropPackStackAt(classTsid, count, x, y,'),
      GAME_SRC.indexOf('  setDroppedStackTags('),
    );
    const beforeSharePos = dropAt.indexOf('beforeShare?.(n)');
    const sharePos = dropAt.indexOf('packToSharedFloor(features, engine, { classTsid, count: n, x, y, floor, into, merge, copy })');
    const revertPos = dropAt.indexOf('packTakeRestore');
    assert.ok(beforeSharePos > 0 && sharePos > 0 && beforeSharePos < sharePos, 'beforeShare runs before packToSharedFloor');
    assert.ok(revertPos > sharePos, 'takes are reverted if packToSharedFloor returns false');

    const feet = GAME_SRC.slice(
      GAME_SRC.indexOf('  dropDraggedAtFeet(stack) {'),
      GAME_SRC.indexOf('  pickUpDroppedStack('),
    );
    assert.match(feet, /features\.query\('packFocus', \{ cls, \.\.\.place \}, engine\)/, 'focuses dragged place even without DOM anchor');
    assert.match(feet, /features\.query\('packTakeFrom', cls, 1, engine, \{ place: \{ cls, \.\.\.place \}, wait: 60000 \}\)/, 'registers packTakeFrom directly for single-item drops when focus unavailable');
  });
});

describe('#2180: clearWorldEntities sweeps leftover non-persistent children in fxLayer', () => {
  it('clears and destroys leftover fxLayer children after features.streetClear when !keepWindows', () => {
    const clearFn = GAME_SRC.slice(
      GAME_SRC.indexOf('function clearWorldEntities('),
      GAME_SRC.indexOf('  lastInteractionTarget = null;'),
    );
    const streetClearIdx = clearFn.indexOf('features.streetClear(engine,');
    const sweepIdx = clearFn.indexOf('if (!keepWindows && fxLayer)');
    assert.ok(streetClearIdx > 0 && sweepIdx > streetClearIdx, 'fxLayer sweep runs after features.streetClear');
    assert.match(clearFn, /if \(child === prompt\) continue;/, 'preserves persistent prompt if present');
    assert.match(clearFn, /fxLayer\.removeChild\(child\);/);
    assert.match(clearFn, /child\.destroy\(\{ children: true \}\)/);

    // Behavioral check of the sweep loop with mock Pixi nodes.
    const destroyed = [];
    const makeChild = (name, throwOnDestroy = false) => ({
      name,
      destroyed: false,
      destroy(opts) {
        if (throwOnDestroy) throw new Error('already torn down');
        this.destroyed = true;
        destroyed.push({ name, opts });
      },
    });
    const prompt = makeChild('prompt');
    const fxA = makeChild('leaked_glow');
    const fxB = makeChild('leaked_bubble', true);
    const fxC = makeChild('leaked_particles');
    const fxLayer = {
      children: [prompt, fxA, fxB, fxC],
      removeChild(c) {
        const i = this.children.indexOf(c);
        if (i >= 0) this.children.splice(i, 1);
      },
    };
    const sweep = (keepWindows) => {
      if (!keepWindows && fxLayer) {
        for (const child of [...fxLayer.children]) {
          if (child === prompt) continue;
          fxLayer.removeChild(child);
          if (!child.destroyed && typeof child.destroy === 'function') {
            try { child.destroy({ children: true }); } catch {}
          }
        }
      }
    };
    // keepWindows: true (in-place rebuild) leaves fxLayer intact.
    sweep(true);
    assert.equal(fxLayer.children.length, 4);
    // keepWindows: false (street transition) sweeps everything except prompt.
    sweep(false);
    assert.deepEqual(fxLayer.children, [prompt]);
    assert.equal(prompt.destroyed, false);
    assert.equal(fxA.destroyed, true);
    assert.equal(fxC.destroyed, true);
    assert.deepEqual(destroyed.map((d) => d.name), ['leaked_glow', 'leaked_particles']);
  });
});

describe('#2185: screenGateState holds queued modals during Paradise & active Hog Haul runs', () => {
  it('waitForScreenGates holds during Paradise / active Hog Haul and resumes immediately on pokeScreenQueue', async () => {
    let inParadise = true;
    let hogHaulStatus = null;
    const probe = () => ({
      race: Boolean(inParadise || (hogHaulStatus && ['staging', 'countdown', 'running'].includes(hogHaulStatus))),
    });

    assert.equal(screenQueueHold(probe()), 'in a race');

    let shown = false;
    const timers = [];
    const wait = waitForScreenGates(probe, {
      setTimer: (fn) => { timers.push(fn); return timers.length; },
      clearTimer: () => {},
    }).then(() => { shown = true; });

    await Promise.resolve();
    assert.equal(shown, false, 'held while inside Paradise');

    // Exiting Paradise clears the gate and pokes the screen queue immediately (without waiting for 1s timer).
    inParadise = false;
    pokeScreenQueue();
    await wait;
    assert.equal(shown, true, 'queued modal released immediately on Paradise exit');

    // Active Hog Haul statuses hold; terminal statuses ('won', 'lost') or exit release.
    for (const status of ['staging', 'countdown', 'running']) {
      hogHaulStatus = status;
      assert.equal(screenQueueHold(probe()), 'in a race', `Hog Haul ${status} holds screens`);
    }
    hogHaulStatus = 'running';
    let shown2 = false;
    const wait2 = waitForScreenGates(probe, {
      setTimer: (fn) => { timers.push(fn); return timers.length; },
      clearTimer: () => {},
    }).then(() => { shown2 = true; });
    await Promise.resolve();
    assert.equal(shown2, false, 'held during Hog Haul run');
    hogHaulStatus = null;
    pokeScreenQueue();
    await wait2;
    assert.equal(shown2, true, 'queued modal released immediately on Hog Haul exit');
  });

  it('game.js gates screenGateState().race on Paradise & active Hog Haul (not questInstanceHere) and pokes on exit', () => {
    const start = GAME_SRC.indexOf('function screenGateState(');
    const gateBody = GAME_SRC.slice(start, GAME_SRC.indexOf('\n}\n', start));
    assert.match(gateBody, /paradiseIsInstanced\(\)/);
    assert.match(gateBody, /hogHaulIsInstanced\(\)\s*&&\s*\['staging', 'countdown', 'running'\]\.includes\(hogHaulState\?\.status\)/);
    assert.doesNotMatch(gateBody, /questInstanceHere/, 'must not blindly gate quest rooms where turnIn awaits awards');

    const retParadise = GAME_SRC.slice(
      GAME_SRC.indexOf('async function returnFromParadise('),
      GAME_SRC.indexOf('function leaveParadiseAtExit('),
    );
    assert.match(retParadise, /pokeScreenQueue\(\);/, 'returnFromParadise pokes screen queue');

    const leaveHog = GAME_SRC.slice(
      GAME_SRC.indexOf('async function leaveHogHaulRace('),
      GAME_SRC.indexOf('function updateHogHaul('),
    );
    assert.match(leaveHog, /pokeScreenQueue\(\);/, 'leaveHogHaulRace pokes screen queue');

    const forfeitHog = GAME_SRC.slice(
      GAME_SRC.indexOf('forfeitHogHaul()'),
      GAME_SRC.indexOf('scriptedDialogue:'),
    );
    assert.match(forfeitHog, /pokeScreenQueue\(\);/, 'forfeitHogHaul pokes screen queue');
  });
});

describe('#2187 part 2: gardenTag draws on entityLayer at WORLD_LABEL_Z above plots, trants, and animals', () => {
  it('WORLD_LABEL_Z ranks above every garden part, trant, item, and animal, below summoned things and avatars', () => {
    const gardenParts = [
      gardenPartZ('bed'),
      gardenPartZ('foot'),
      gardenPartZ('plot', { r: 1 }),
      gardenPartZ('plot', { r: 4 }),
      gardenPartZ('bed', { depth: { rank: 1, of: 2 } }),
      gardenPartZ('plot', { r: 4, depth: { rank: 1, of: 2 } }),
    ];
    for (const z of gardenParts) {
      assert.ok(WORLD_LABEL_Z > z, `WORLD_LABEL_Z (${WORLD_LABEL_Z}) > garden part z (${z})`);
    }
    for (const cls of ['trant_bean', 'npc_piggy', 'npc_chicken', 'npc_butterfly', 'blockmaker']) {
      assert.ok(WORLD_LABEL_Z > itemZ(cls), `WORLD_LABEL_Z (${WORLD_LABEL_Z}) > ${cls} (${itemZ(cls)})`);
    }
    assert.ok(WORLD_LABEL_Z > BAND_Z.foreground);
    assert.ok(WORLD_LABEL_Z < SUMMONED_Z);
    assert.ok(WORLD_LABEL_Z < 49);
  });

  it('game.js mounts gardenTag on entityLayer at WORLD_LABEL_Z, syncs position/visibility, and cleans up on destroy', () => {
    assert.match(GAME_SRC, /import \{[^}]*\bWORLD_LABEL_Z\b[^}]*\} from '\.\/js\/item-bands\.js\?v=/);

    const spawn = GAME_SRC.slice(
      GAME_SRC.indexOf('function spawnGarden('),
      GAME_SRC.indexOf('function applyGardenStatesQa('),
    );
    assert.match(spawn, /tag\.x = hits\.label\.x;\s+tag\.y = hits\.label\.y;\s+tag\.zIndex = WORLD_LABEL_Z;/);
    assert.match(spawn, /root\.gardenTag = tag;/);
    assert.match(spawn, /entityLayer\.addChild\(tag\);/);
    assert.doesNotMatch(spawn, /root\.addChild\(tag\);/, 'tag must not be parented under root');
    assert.match(spawn, /root\.once\('destroyed'/);
    assert.match(spawn, /bedFoot\._labelHit = \(\) => \(tag\.destroyed \|\| !tag\.visible \|\| !root\.visible \|\| root\.destroyed \? null\s+: \{ x: tag\.x, y: tag\.y, w: tag\.width, h: tag\.height \}\);/);

    const draw = GAME_SRC.slice(
      GAME_SRC.indexOf('function drawGardenPlots('),
      GAME_SRC.indexOf('function shareGardenName('),
    );
    assert.match(draw, /named\.gardenTag\.x = named\.x \+ named\.gardenTagOffset\.x;/);
    assert.match(draw, /named\.gardenTag\.y = named\.y \+ named\.gardenTagOffset\.y;/);
    assert.match(draw, /if \(!named\.visible\) named\.gardenTag\.visible = false;/);

    const clearStart = GAME_SRC.indexOf('for (const g of gardens)');
    const clear = GAME_SRC.slice(clearStart, GAME_SRC.indexOf('gardens = [];', clearStart));
    assert.match(clear, /const tag = g\._gardenRoot\?\.gardenTag;/);
    assert.match(clear, /tag\.destroy\(\);/);
  });
});
