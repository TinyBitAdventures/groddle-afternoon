/**
 * Lane neonfix: 59b21cd cached the canvas's page rect (game.js getCanvasRect: speech bubbles, the
 * plot card, hover picking), cleared on a window resize, a scroll or the canvas resizing. A portrait
 * phone's held view keeps its height (--stage-h) while #game-root grows or shrinks round it, and
 * --stage-gap and a dock's margin move it: the canvas moved without resizing and the cached rect
 * pointed bubbles, the plot card and the pointer at the old place. Now the rect is measured again
 * when the root resizes and whenever syncLocationViewHeight lays the stage out.
 *
 * Run: node --test tests/canvas-rect-move.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');

/** One top-level function out of game.js by name. */
function fnSource(name) {
  const at = game.indexOf(`function ${name}(`);
  assert.ok(at >= 0, `${name} in game.js`);
  let depth = 0;
  // The body's brace (past a destructured parameter's).
  for (let i = game.indexOf(') {', at) + 2; i < game.length; i++) {
    if (game[i] === '{') depth++;
    else if (game[i] === '}' && --depth === 0) return game.slice(at, i + 1);
  }
  throw new Error(`unclosed ${name}`);
}

describe('neonfix: the canvas rect follows a canvas that moves without resizing', () => {
  it('#game-root resizing round a held canvas measures it again', () => {
    const observers = [];
    class ResizeObserver {
      constructor(fn) {
        this.fn = fn;
        this.els = [];
        observers.push(this);
      }
      observe(el) { this.els.push(el); }
      disconnect() { this.els = []; }
    }
    const root = { id: 'game-root' };
    let top = 120;
    const canvas = { parentElement: root, getBoundingClientRect: () => ({ left: 0, top, width: 390, height: 500 }) };
    const body = `
      let cachedCanvasEl = null, cachedCanvasRect = null, cachedCanvasRo = null;
      ${fnSource('getCanvasRect')}
      return getCanvasRect;`;
    const getCanvasRect = new Function('app', 'ResizeObserver', body)({ canvas }, ResizeObserver);
    assert.equal(getCanvasRect().top, 120);
    // The top bar grew: the root shrank and the held canvas moved down 40 px, its size unchanged.
    top = 160;
    for (const ro of observers) if (ro.els.includes(root)) ro.fn([{ target: root }]);
    assert.equal(getCanvasRect().top, 160, 'the bubbles and the pointer use where the canvas is now');
  });

  it('syncLocationViewHeight forgets the rect when it lays the stage out (--stage-gap, a dock\'s margin)', () => {
    const src = fnSource('syncLocationViewHeight');
    assert.match(src, /pinStageCanvasSize\(\);\n(?:\s*\/\/.*\n)*\s*invalidateLayoutRects\(\);/);
  });
});
