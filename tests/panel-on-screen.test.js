/**
 * engine.busy() counts a panel only when it is drawn (game.js panelOnScreen).
 * The Account panel sits inside a hidden shade with no hidden attribute of its
 * own, and counting it kept the game busy for good on the Groddle site, where
 * every game has one (found by the G338 lane, 2026-10-26).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const src = readFileSync(join(ROOT, 'game.js'), 'utf8');
// 12fc5b18bdc keeps the panel list between calls (panelNodes*, dropped on a DOM change): take it with the function.
const body = src.match(/let panelNodesDoc = null;[\s\S]*?function panelOnScreen\(\) \{[\s\S]*?\n\}/)[0];

function load(nodes, { body: docBody = null, MutationObserver = undefined } = {}) {
  const document = { body: docBody, querySelectorAll: () => [...nodes] };
  // The side sheets (js/ui/panel-shell.js SIDE_SHEET_IDS) sit beside the world and never count.
  return new Function('document', 'SIDE_SHEET_IDS', 'MutationObserver', `${body}; return panelOnScreen;`)(document, ['quest-panel', 'make-panel'], MutationObserver);
}

/** A MutationObserver whose records the test hands it (takeRecords, as a change in the same frame). */
function fakeObserver() {
  const queue = [];
  class FakeObserver {
    constructor(cb) { this.cb = cb; }
    observe() {}
    disconnect() {}
    takeRecords() { return queue.splice(0); }
  }
  return { FakeObserver, push: (r) => queue.push(r) };
}
const drawn = { getClientRects: () => [{}] };
const notDrawn = { getClientRects: () => [] };

describe('panelOnScreen', () => {
  it('a panel inside a hidden shade does not count', () => {
    assert.equal(load([notDrawn])(), false);
  });
  it('a panel on screen counts', () => {
    assert.equal(load([notDrawn, drawn])(), true);
  });
  it('a side sheet on screen does not count (Quests, Make: the avatar walks beside them)', () => {
    assert.equal(load([{ id: 'make-panel', ...drawn }])(), false);
    assert.equal(load([{ id: 'make-panel', ...drawn }, { id: 'map-panel', ...drawn }])(), true);
  });
  it('a panel opened, hidden or closed after the first ask is seen on the next (the cached list follows the DOM)', () => {
    const nodes = [];
    const mo = fakeObserver();
    const onScreen = load(nodes, { body: {}, MutationObserver: mo.FakeObserver });
    assert.equal(onScreen(), false);
    const map = { id: 'map-panel', ...drawn };
    nodes.push(map);
    mo.push({ type: 'childList', target: {} });
    assert.equal(onScreen(), true, 'a panel put in the page counts at once');
    map.hidden = true;
    assert.equal(onScreen(), false, 'hidden is read on every ask');
    map.hidden = false;
    nodes.length = 0;
    mo.push({ type: 'childList', target: {} });
    assert.equal(onScreen(), false, 'a panel taken out no longer counts');
    const modal = { id: '', classList: { contains: (c) => c === 'glitch-modal' }, ...drawn };
    nodes.push(modal);
    mo.push({ type: 'attributes', attributeName: 'class', target: modal });
    assert.equal(onScreen(), true, 'an element that becomes a .glitch-modal counts');
  });
  it('busy() asks it instead of the bare selector', () => {
    assert.match(src, /\(!ignoreHome && homeIsInstanced\(\)\) \|\|\n\s+\/\/ Any open panel[^\n]*\n\s+panelMakesBusy\(\)/);
    assert.match(src, /function panelMakesBusy\(\) \{\n\s+return !packCardVerbRunning && panelOnScreen\(\);/);
  });
});
