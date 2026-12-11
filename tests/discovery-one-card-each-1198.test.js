/**
 * #1198: several first-time items bought at a vendor showed one card. game.js showItemDiscovery
 * put the first card in the screen queue while the vendor panel was open (screen-queue.js
 * REMAKE_SCREEN_GATES 'panel'), every later item joined it (openItem push:true), and one OK closed
 * the window with its whole history. Austin 2026-12-11, as Glitch did: one card per new item, each
 * with its own OK, still waiting while the vendor is open. The block is run here with stubs: a
 * queue that shows its screens one after another, as game.js queueScreen does.
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'public/game.js'), 'utf8');
const start = src.indexOf('function showItemDiscovery(');
const end = src.indexOf('/** #861: what the player holds now');
assert.ok(start > 0 && end > start, 'showItemDiscovery found');
// Whatever state the block keeps before the function (the old one card) comes along.
const from = Math.max(src.lastIndexOf('let discoveryCard', start), -1);
const block = src.slice(from > 0 && start - from < 200 ? from : start, end);

function harness({ autoClose = null } = {}) {
  const queued = [];
  const onTop = [];
  let history = [];
  let open = false;
  let sessionClose = null;
  const timers = [];
  const itemInfoWindow = {
    openItem(cls, { push = false, onClose } = {}) {
      if (!push || !open) history = [];
      if (onClose) sessionClose = onClose;
      history.push(cls);
      open = true;
      onTop.push(cls);
    },
    close() {
      if (!open) return;
      open = false;
      history = [];
      const f = sessionClose;
      sessionClose = null;
      f?.();
    },
    isOpen: () => open,
  };
  const queueScreen = (fn) => { queued.push(fn); return Promise.resolve(); };
  const fn = new Function('itemInfoWindow', 'queueScreen', 'playSound', 'app', 'DISCOVERY_SOUND', 'awardAutoCloseMs', 'setTimeout',
    `${block}; return showItemDiscovery;`);
  const show = fn(itemInfoWindow, queueScreen, () => {}, null, 'X', () => autoClose, (f) => timers.push(f));
  return { show, queued, onTop, itemInfoWindow, history: () => history, timers };
}

const PARTS = ['machine_stand', 'blockmaker_chassis', 'blockmaker_plates', 'blockmaker_engine', 'metalmaker_mechanism'];

it('#1198: five machine parts bought at a vendor: five cards, one OK each, in order', async () => {
  const h = harness();
  // The vendor is open: nothing shows yet, each part waits as its own screen.
  for (const cls of PARTS) h.show([{ cls, xp: 30 }]);
  assert.equal(h.queued.length, PARTS.length, 'one queued card per new item');
  assert.deepEqual(h.onTop, [], 'nothing over the vendor');
  // The vendor closes; the queue shows them one at a time, each closed by its own OK.
  for (const cls of PARTS) {
    const shown = h.queued.shift()();
    assert.equal(h.onTop.at(-1), cls);
    assert.deepEqual(h.history(), [cls], 'no card behind Back');
    h.itemInfoWindow.close();
    await shown;
  }
  assert.deepEqual(h.onTop, PARTS);
});

it('several in one go are several cards too', () => {
  const h = harness();
  h.show([{ cls: 'a', xp: 3 }, { cls: 'b', xp: 3 }, { cls: '' }]);
  assert.equal(h.queued.length, 2);
});

it('an award-style close closes its own card only, never the next', async () => {
  const h = harness({ autoClose: 10 });
  h.show([{ cls: 'a' }, { cls: 'b' }]);
  const first = h.queued.shift()();
  h.itemInfoWindow.close(); // the player's OK, before the timer
  await first;
  h.queued.shift()();
  assert.equal(h.onTop.at(-1), 'b');
  h.timers[0](); // the first card's timer fires late
  assert.equal(h.itemInfoWindow.isOpen(), true, 'b stays open');
  h.timers[1]();
  assert.equal(h.itemInfoWindow.isOpen(), false);
});
