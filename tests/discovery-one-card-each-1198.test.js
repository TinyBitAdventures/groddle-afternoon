/**
 * #1198: several first-time items bought at a vendor showed one card. game.js showItemDiscovery
 * put the first card in the screen queue while the vendor panel was open (screen-queue.js
 * REMAKE_SCREEN_GATES 'panel'), every later item joined it (openItem push:true), and one OK closed
 * the window with its whole history. Austin 2026-12-11, as Glitch did: one card per new item, each
 * with its own button, still waiting while the vendor is open. Since I1306 (Austin 2026-12-30) the
 * cards waiting are one deck with Next (js/item-discovery-deck.js; tests/i1306-new-item-deck.test.js).
 * The game.js block is run here with stubs.
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDiscoveryDeck } from '../public/js/item-discovery-deck.js?v=f204cb12';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'public/game.js'), 'utf8');
const start = src.indexOf('const discoveryDeck = createDiscoveryDeck(');
const end = src.indexOf('/** #861: what the player holds now');
assert.ok(start > 0 && end > start, 'the deck and showItemDiscovery found');
const block = src.slice(start, end);

function harness({ autoClose = null } = {}) {
  const queued = [];
  const onTop = [];
  const timers = [];
  let up = null;
  const itemInfoWindow = {
    openItem(cls, { push = false, deck = null, onClose } = {}) {
      assert.equal(push, false, 'no card behind Back');
      up = { deck, onClose };
      onTop.push(cls);
    },
    refreshDeck() {},
    close() {
      const was = up;
      up = null;
      was?.onClose?.();
    },
  };
  const fn = new Function('createDiscoveryDeck', 'itemInfoWindow', 'queueScreen', 'playSound', 'app', 'DISCOVERY_SOUND', 'awardAutoCloseMs', 'setTimeout',
    `${block}; return showItemDiscovery;`);
  const show = fn(createDiscoveryDeck, itemInfoWindow, (f) => queued.push(f), () => {}, null, 'X', () => autoClose, (f) => timers.push(f));
  return { show, queued, onTop, itemInfoWindow, timers, up: () => up, ok: () => { if (!up.deck.next()) itemInfoWindow.close(); } };
}

const PARTS = ['machine_stand', 'blockmaker_chassis', 'blockmaker_plates', 'blockmaker_engine', 'metalmaker_mechanism'];

it('#1198: five machine parts bought at a vendor: five cards, one press each, in order', async () => {
  const h = harness();
  // The vendor is open: nothing shows yet.
  for (const cls of PARTS) h.show([{ cls, xp: 30 }]);
  assert.deepEqual(h.onTop, [], 'nothing over the vendor');
  const shown = h.queued.shift()();
  for (const cls of PARTS) {
    assert.equal(h.onTop.at(-1), cls);
    h.ok();
  }
  await shown;
  assert.deepEqual(h.onTop, PARTS);
  assert.equal(h.up(), null);
});

it('a row without a class is no card', () => {
  const h = harness();
  h.show([{ cls: 'a', xp: 3 }, { cls: 'b', xp: 3 }, { cls: '' }]);
  h.queued.shift()();
  assert.deepEqual(h.up().deck.count(), { at: 1, of: 2 });
});

it('an award-style close closes its own card only, never the next', async () => {
  const h = harness({ autoClose: 10 });
  h.show([{ cls: 'a' }, { cls: 'b' }]);
  h.queued.shift()();
  h.ok(); // the player's Next, before the timer
  assert.equal(h.onTop.at(-1), 'b');
  h.timers[0](); // the first card's timer fires late
  assert.ok(h.up(), 'b stays open');
  h.timers[1]();
  assert.equal(h.up(), null);
});
