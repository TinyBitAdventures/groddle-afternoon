/**
 * W3 client-side half (Hoe repair / tracked tool Give stale saveStore flush):
 * - Completing (or stopping, #1955) a tool repair in `game.js` (`finishRepair`) now immediately persists
 *   (`savePlayerState()`) and flushes `saveStore` (`saveStore.flush?.()`) instead of waiting
 *   for the 5 s debounce.
 * - Sending a `gift_give` for a tracked-wear tool (or bag/box containing one) in
 *   `gifts-feature.js` flushes `saveStore` via a bounded `savedThrough` before emitting
 *   `gift_give`, so `LedgerGift::heldWear` reads the up-to-date repaired wear (and never
 *   hangs when offline or if flush fails).
 *
 * Run: node --test tests/tool-repair-gift-flush-w3.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
const giftsSrc = readFileSync(join(root, 'public/js/features/gifts-feature.js'), 'utf8');
const TABLE = JSON.parse(readFileSync(join(root, 'public/assets/content/trade-items.json'), 'utf8'));

const { page } = await import('./social-fake-dom.js');
globalThis.document = page().doc;
globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
globalThis.fetch = async (url) => {
  const body = String(url).includes('trade-items.json') ? TABLE : { gifts: [] };
  return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
};
globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);

const { giftsFeature } = await import('../public/js/features/gifts-feature.js?v=796b7f7b');

describe('W3: tool repair and tracked-tool gift_give flush saveStore', () => {
  it('game.js finishRepair calls savePlayerState() and saveStore.flush?.() upon repair completion', () => {
    const start = game.indexOf('function finishRepair(');
    assert.ok(start >= 0);
    const fn = game.slice(start, game.indexOf('function leavingMenuBag(', start));
    const repairIdx = fn.indexOf('result.plan.ticks');
    assert.match(game, /ended: \(result, run, \{ stopped \}\) => finishRepair\(run\.classTsid, result, stopped\)/);
    const saveIdx = fn.indexOf('savePlayerState();', repairIdx);
    const flushIdx = fn.indexOf('saveStore.flush?.()', saveIdx);
    assert.ok(repairIdx >= 0 && saveIdx > repairIdx && flushIdx > saveIdx, 'saves and flushes once the repair is over');
  });

  it('gifts-feature.js flushes saveStore before sending gift_give for tracked tools without hanging offline', async () => {
    assert.match(giftsSrc, /import \{ saveStore, savedThrough \} from '\.\.\/save-store\.js(?:\?v=[0-9a-f]+)?';/);
    assert.match(giftsSrc, /const hasTrackedTool = \(it\) => Boolean\(it && \(it\.r != null \|\| TOOL_CONDITION_CATALOG\[it\.c\]\)\);/);
    assert.match(giftsSrc, /if \(needsSaveFlush && typeof store\?\.flush === 'function'\)/);
    assert.match(giftsSrc, /savedThrough\(store, \{ limitMs: 5000 \}\)/);

    const NEWBIE = { id: 2, name: 'Receiver' };
    const order = [];
    const sent = [];
    const handlers = {};
    let resolveFlush;
    const store = {
      state: 'pending',
      written: 0,
      mark() { return 1; },
      flush() {
        order.push('flush_start');
        return new Promise((res) => {
          resolveFlush = () => {
            store.written = 1;
            store.state = 'saved';
            order.push('flush_done');
            res('saved');
          };
        });
      },
    };
    const client = {
      state: 'online',
      street: 'G1',
      players: [NEWBIE],
      on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; },
      off() {},
      send(type, frame) {
        if (type === 'gift_holds') return true; // said once online (I699), no give
        order.push(`send:${type}`);
        sent.push({ type, frame });
        return true;
      },
    };
    const engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: 'G1',
      inv: { hoe: 1, apple: 1 },
      pc: { currants: 0 },
      toolState: { hoe: { copies: [50] } },
      saveStore: store,
      save() { order.push('engine.save'); },
      query(name) {
        if (name === 'realtimeClient') return client;
        return null;
      },
      setData() {},
      param: () => null,
      updateHud() {},
      toast() {},
      pushActivity() {},
      playSound() {},
      achievement() {},
      refreshPack() {},
    };

    giftsFeature.init(engine);
    giftsFeature.restore(null, engine);
    giftsFeature.onTick(16, 0, engine);
    const session = globalThis.groddleGifts;
    await session.sync();
    await new Promise((r) => setTimeout(r, 5));

    // Give a freshly repaired Hoe -> must save & flush BEFORE sending gift_give!
    session.open({ to: NEWBIE, classTsid: 'hoe' });
    document.querySelector('[data-gift-go]').click();
    assert.deepEqual(order, ['engine.save', 'flush_start'], 'flush starts before gift_give is sent');
    assert.equal(sent.length, 0, 'gift_give waits until saveStore flush lands');

    // A second click while flushing does not double-send:
    document.querySelector('[data-gift-go]').click();
    assert.equal(order.filter((x) => x === 'flush_start').length, 1);

    resolveFlush();
    await new Promise((r) => setTimeout(r, 10));
    assert.deepEqual(order, ['engine.save', 'flush_start', 'flush_done', 'send:gift_give']);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].frame.item.c, 'hoe');
    assert.equal(sent[0].frame.item.r, 50);
    session.close();

    // Non-tool item (apple) sends synchronously without waiting on saveStore.flush:
    order.length = 0;
    sent.length = 0;
    session.open({ to: NEWBIE, classTsid: 'apple' });
    document.querySelector('[data-gift-go]').click();
    assert.deepEqual(order, ['send:gift_give']);
    assert.equal(sent.length, 1);
    session.close();

    // Offline / failing flush must never hang: still settles and sends.
    order.length = 0;
    sent.length = 0;
    engine.saveStore = {
      state: 'offline',
      written: 0,
      mark() { return 1; },
      async flush() {
        order.push('offline_flush');
        throw new Error('network down');
      },
    };
    session.open({ to: NEWBIE, classTsid: 'hoe' });
    document.querySelector('[data-gift-go]').click();
    await new Promise((r) => setTimeout(r, 10));
    assert.deepEqual(order, ['engine.save', 'offline_flush', 'send:gift_give']);
    assert.equal(sent.length, 1);
    session.close();
  });
});
