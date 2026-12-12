/**
 * Lane neonfix: 59b21cd gave game.js setCanvasData a cache of its own and compared against it, not
 * the canvas's dataset. Many keys are also written straight to app.canvas.dataset (contextMenu,
 * packLast, promptTimeout, mapZoom, locationViewportHeight, features' own), so after such a write
 * the cache disagreed with the page and the next setCanvasData of the cached value was skipped: the
 * QA data said what an older path last wrote. Now it compares with the dataset itself.
 *
 * Run: node --test tests/canvas-data-honest.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');

/** game.js setCanvasData and clearCanvasData (with whatever state sits above them), on a fake canvas. */
function makeCanvasData() {
  const cacheAt = game.indexOf('const canvasDataCache');
  const setAt = game.indexOf('const setCanvasData = (');
  assert.ok(setAt > 0, 'setCanvasData in game.js');
  const start = cacheAt >= 0 && cacheAt < setAt ? cacheAt : setAt;
  const clearAt = game.indexOf('const clearCanvasData = (', setAt);
  const end = clearAt >= 0 ? game.indexOf('\n};', clearAt) + 3 : game.indexOf('\n};', setAt) + 3;
  const src = game.slice(start, end);
  const app = { canvas: { dataset: {} } };
  const api = new Function('app', `${src}\nreturn { setCanvasData, clearCanvasData: typeof clearCanvasData === 'function' ? clearCanvasData : null };`)(app);
  return { app, ...api };
}

describe('neonfix: setCanvasData tells the truth', () => {
  it('a world menu opened again after another path cleared contextMenu says it is open', () => {
    const { app, setCanvasData } = makeCanvasData();
    setCanvasData('contextMenu', 'world:trant_fruit');
    assert.equal(app.canvas.dataset.contextMenu, 'world:trant_fruit');
    // game.js closeVerbMenu writes the dataset directly.
    app.canvas.dataset.contextMenu = '';
    setCanvasData('contextMenu', 'world:trant_fruit');
    assert.equal(app.canvas.dataset.contextMenu, 'world:trant_fruit');
  });

  it('a key deleted straight from the dataset is written again; numbers compare as strings', () => {
    const { app, setCanvasData } = makeCanvasData();
    setCanvasData('locationViewportHeight', 600);
    delete app.canvas.dataset.locationViewportHeight;
    setCanvasData('locationViewportHeight', 600);
    assert.equal(app.canvas.dataset.locationViewportHeight, '600');
  });

  it('an unchanged value is not written again', () => {
    const { app, setCanvasData } = makeCanvasData();
    let writes = 0;
    const store = {};
    app.canvas.dataset = new Proxy(store, { set(t, k, v) { writes += 1; t[k] = v; return true; } });
    setCanvasData('cameraY', '12.00');
    setCanvasData('cameraY', '12.00');
    setCanvasData('cameraHold', 1);
    setCanvasData('cameraHold', 1);
    assert.equal(writes, 2);
  });
});
