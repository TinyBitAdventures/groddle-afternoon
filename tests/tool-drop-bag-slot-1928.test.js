/**
 * #1928 (Yen 2026-12-27): dragging a tool (e.g. a Watering Can) out of a specific bag slot
 * onto the shared floor online dropped the copy from a different bag/slot because
 * drops-mp-feature.js moved the copy's wear in toolState without marking its slot via
 * packTakeUnit (while markDragged intentionally skipped TOOL_CONDITION_CATALOG items).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInventory, addItem, countItem } from '../public/js/inventory.js?v=f2b875a0';
import { createToolConditionState, syncToolCopies, toolCopies } from '../public/js/tools.js?v=b7d8e78e';
import { layoutHeld, unitPlaces } from '../public/js/pack-slots.js?v=0b3145e8';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=afa230ae';
import { dropsMpFeature } from '../public/js/features/drops-mp-feature.js?v=d332d8f0';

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

describe('#1928: dropping a tool from a specific bag slot online empties that exact slot', () => {
  it('optimistic hide and settled ground_dropped both remove the watering can from the dragged bag, not another bag', async () => {
    const client = makeClient();
    const inv = createInventory({ bag_bigger: 2, watering_can: 2 });
    const toolState = createToolConditionState({ condition: { watering_can: { copies: [80, 35] } } });
    toolState.inv = inv;

    // Place watering can copy 0 in bag b0 slot 0, and copy 1 in bag b1 slot 0.
    const savedBagsSlice = {
      open: 'b0',
      prefs: {
        bags: [
          { key: 'b0', cls: 'bag_bigger' },
          { key: 'b1', cls: 'bag_bigger' },
        ],
        place: {
          pack: ['@b0', '@b1'],
          b0: ['watering_can'],
          b1: ['watering_can'],
        },
        n: {
          pack: [1, 1],
          b0: [1],
          b1: [1],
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
        items: { watering_can: { name: 'Watering Can', stackmax: 1, tradeable: true } },
        applied: [],
        drops: [],
      }),
    });

    const engine = {
      mode: 'multiplayer',
      started: true,
      inv,
      toolState,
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
        syncToolCopies(toolState);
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
        unitPlaces(before, 'watering_can').map((p) => `${p.container}:${p.index}`),
        ['b0:0', 'b1:0'],
      );

      dropsMpFeature.init(engine);
      dropsMpFeature.onTick(16, Date.now(), engine);
      // Let trade-items.json table fetch settle.
      await new Promise((r) => setTimeout(r, 10));
      client.emit('msg:ground_state', { street: 'HOUSE_681', stacks: [] });

      // Drag watering can copy 0 (from bag b0, slot 0) onto the shared home floor.
      const sentOk = dropsMpFeature.sharedDrop(
        { classTsid: 'watering_can', count: 1, x: 420, y: 620, copy: 0, merge: false },
        engine,
      );
      assert.equal(sentOk, true);

      // Optimistic packHeld view must hide b0:0 (dragged slot), NOT b1:0!
      const held = dropsMpFeature.packHeld(engine);
      const marks = bagsFeature.packTakes();
      const optimistic = layoutHeld(bagsFeature.packLayout(engine), held, marks);
      assert.equal(optimistic.bags.b0.slots[0].held, true, 'b0:0 should be optimistically hidden');
      assert.notEqual(optimistic.bags.b1.slots[0].held, true, 'b1:0 must remain visible');

      // Server answers ground_dropped for that exact ref.
      await new Promise((r) => setTimeout(r, 10));
      const dropReq = client.sent.find((m) => m.t === 'ground_drop');
      assert.ok(dropReq, 'ground_drop frame sent');
      assert.equal(dropReq.item.r, 80, 'dragged copy 0 wear (80) went on the wire');

      client.emit('msg:ground_dropped', {
        status: 'settled',
        ref: dropReq.ref,
        op: 'drop-0123456789abcdef',
        street: 'HOUSE_681',
        item: { c: 'watering_can', n: 1, r: 80 },
        stack: { id: 'drop-0123456789abcdef', c: 'watering_can', n: 1, x: 420, y: 620, by: 681, r: 80 },
      });

      assert.equal(countItem(inv, 'watering_can'), 1);
      const after = bagsFeature.packLayout(engine);
      assert.deepEqual(
        unitPlaces(after, 'watering_can').map((p) => `${p.container}:${p.index}`),
        ['b1:0'],
        'settled drop must empty b0:0 and leave b1:0 in place',
      );
      assert.deepEqual(
        toolCopies(toolState, 'watering_can').map((c) => c.remaining),
        [35],
        'remaining watering can in b1:0 must keep its own wear (35)',
      );
    } finally {
      globalThis.fetch = origFetch;
      if (origDocument === undefined) delete globalThis.document;
      else globalThis.document = origDocument;
    }
  });
});
