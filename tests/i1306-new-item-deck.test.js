/**
 * I1306 (report #2126, Austin 2026-12-30): new items that come together are one deck: "1 of 3 new items",
 * Next until the last card's OK, and the cross closes them all (js/item-discovery-deck.js; the window is
 * js/ui/item-info-window.js). One card per item still (#1198), in order, held behind the vendor by the
 * screen queue; the deck takes one turn there.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDiscoveryDeck, deckCountText } from '../public/js/item-discovery-deck.js?v=f204cb12';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

function harness() {
  const turns = [];
  const shown = [];
  let up = null;
  let redrawn = 0;
  const close = () => {
    const f = up?.onClose;
    up = null;
    f?.();
  };
  const deck = createDiscoveryDeck({
    queue: (show) => turns.push(show),
    open(row, opts) {
      up = opts;
      shown.push([row.cls, opts.deck.count()]);
    },
    refresh: () => { redrawn += 1; },
    close,
  });
  return {
    deck, turns, shown, close, up: () => up, redrawn: () => redrawn,
    // OK, Next and Enter: the window's onward().
    onward() { if (!up.deck.next()) close(); },
  };
}
const rows = (...classes) => classes.map((cls) => ({ cls, xp: 30 }));

describe('I1306: the new items deck', () => {
  it('three bought one after another wait as one turn, then go by with Next', async () => {
    const h = harness();
    for (const r of rows('a', 'b', 'c')) h.deck.add([r]);
    assert.equal(h.turns.length, 1);
    assert.deepEqual(h.shown, [], 'nothing over the vendor');
    const turn = h.turns.shift()();
    h.onward();
    h.onward();
    assert.deepEqual(h.shown, [['a', { at: 1, of: 3 }], ['b', { at: 2, of: 3 }], ['c', { at: 3, of: 3 }]]);
    assert.ok(h.up(), 'the last card waits for its own OK');
    h.onward();
    await turn;
    assert.equal(h.up(), null);
    assert.equal(h.turns.length, 0);
  });

  it('goes away whole when a race starts under it', async () => {
    const h = harness();
    for (const r of rows('a', 'b')) h.deck.add([r]);
    const turn = h.turns.shift()();
    assert.ok(h.up());
    h.deck.closeAll();
    await turn;
    assert.equal(h.up(), null);
    assert.deepEqual(h.shown.map(([c]) => c), ['a']);
    assert.match(read('public/js/features/races-feature.js'), /closeItemDiscovery/);
  });

  it('the cross closes every card, and what comes later starts a new count', async () => {
    const h = harness();
    h.deck.add(rows('a', 'b', 'c'));
    const turn = h.turns.shift()();
    h.up().deck.closeAll();
    await turn;
    assert.equal(h.shown.length, 1);
    assert.equal(h.turns.length, 0);
    h.deck.add(rows('d'));
    h.turns.shift()();
    assert.deepEqual(h.shown.at(-1), ['d', { at: 1, of: 1 }]);
  });

  it('an item found while a card is up joins the end', () => {
    const h = harness();
    h.deck.add(rows('a'));
    h.turns.shift()();
    h.deck.add(rows('b'));
    assert.equal(h.redrawn(), 1);
    assert.equal(h.turns.length, 0);
    assert.deepEqual(h.up().deck.count(), { at: 1, of: 2 });
    h.onward();
    assert.deepEqual(h.shown.at(-1), ['b', { at: 2, of: 2 }]);
  });

  it('a card closed for something else (a skill link, the QA timer) keeps the rest for a new turn', async () => {
    const h = harness();
    h.deck.add(rows('a', 'b'));
    const turn = h.turns.shift()();
    h.close();
    await turn;
    assert.equal(h.turns.length, 1);
    h.turns.shift()();
    assert.deepEqual(h.shown.at(-1), ['b', { at: 1, of: 1 }]);
  });

  it('the words', () => {
    assert.equal(deckCountText({ at: 1, of: 3 }), '1 of 3 new items');
    assert.equal(deckCountText({ at: 1, of: 1 }), '');
    assert.match(read('public/js/item-discovery.js'), /next: 'Next',/);
    const win = read('public/js/ui/item-info-window.js');
    assert.match(win, /if \(e\.target\.closest\?\.\('\[data-item-info-close\]'\)\) \{\s*closeAll\(\);/);
    assert.match(win, /if \(e\.target\.closest\?\.\('\[data-item-info-ok\]'\)\) \{\s*onward\(\);/);
  });
});
