/**
 * G691 (#270, #842): on an upright phone the Map's box is taller than a region's 760 x 460 frame, and the
 * map drew as a band across its middle (a 342 x 458 box drew it 340 x 206, empty green above and
 * below): js/map-zoom.js kept the viewBox the frame's shape. Austin held it (2026-11-13) for the
 * landscape round; that and the phone redesign (G1194, live v0.61.0) are done. Now a box taller than
 * the frame opens zoomed to fill its height, centred across on where you are, and pans sideways; the
 * Fit button (and 0) still shows the whole region, and zoom goes as far past the filled view as it
 * goes past fit on a computer. Glitch's map was a fixed 760 x 460 (HubMapDialog.as), so all of this is
 * the remake's own, like the zoom itself (G521).
 *
 * Run: node --test tests/map-portrait-fill-691.test.js
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as Z from '../public/js/map-zoom.js?v=6c01a35b';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FRAME = [0, 0, 760, 460];
/** The trace's box: 384 x 644 Modern, the map canvas 342 x 458. */
const TALL = 342 / 458;
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);

let chromium = null;
try { ({ chromium } = await import('playwright')); } catch { /* no playwright */ }

describe('G691: a box taller than the frame', () => {
  it('fills its height at the start: the zoom that does, the view the box\'s shape', () => {
    near(Z.mapFillZoom(FRAME, TALL), (760 / 460) / TALL);
    assert.ok(Z.mapFillZoom(FRAME, TALL) > 2.2);
    const start = Z.mapStartView(FRAME, TALL);
    near(start.zoom, Z.mapFillZoom(FRAME, TALL));
    const [, y, w, h] = Z.mapViewBox(FRAME, start, TALL);
    near(y, 0);
    near(h, 460);
    near(w / h, TALL);
  });

  it('starts centred across on where you are, as near as the frame allows', () => {
    const at = Z.mapStartView(FRAME, TALL, { x: 500, y: 100 });
    near(at.cy, 230);
    near(at.cx, 500);
    const edge = Z.mapStartView(FRAME, TALL, { x: 10, y: 100 });
    const [x] = Z.mapViewBox(FRAME, edge, TALL);
    near(x, 0);
    near(Z.mapStartView(FRAME, TALL).cx, 380, 1e-6);
  });

  it('pans sideways, never above or below the region', () => {
    const start = Z.mapStartView(FRAME, TALL);
    const moved = Z.panMapBy(FRAME, start, -100, -100, 342, 458, Z.mapZoomMax(FRAME, TALL), TALL);
    assert.ok(moved.cx > start.cx, 'a drag to the left shows more of the right');
    near(moved.cy, start.cy);
  });

  it('Fit is the whole region: the full width, centred, empty above and below', () => {
    const fit = Z.clampMapView(FRAME, Z.fitMapView(FRAME), Z.mapZoomMax(FRAME, TALL), TALL);
    const [x, y, w, h] = Z.mapViewBox(FRAME, fit, TALL);
    near(x, 0);
    near(w, 760);
    near(y + h / 2, 230);
    near(w / h, TALL);
    // Pushed up or down it stays centred (the box is taller than the region at fit).
    const pushed = Z.clampMapView(FRAME, { zoom: 1, cx: 380, cy: 0 }, Z.mapZoomMax(FRAME, TALL), TALL);
    near(pushed.cy, 230);
  });

  it('zooms as far past the filled view as a computer\'s goes past fit; the marks are as big at the start as at a computer\'s fit', () => {
    near(Z.mapZoomMax(FRAME, TALL), Z.MAP_ZOOM_MAX * Z.mapFillZoom(FRAME, TALL));
    near(Z.mapZoomMax(FRAME, 760 / 460), Z.MAP_ZOOM_MAX);
  });

  it('a box of the frame\'s shape, a hair narrower, or wider is as before', () => {
    for (const a of [760 / 460, (757 / 458), 2.2, undefined, NaN, 0]) {
      near(Z.mapFillZoom(FRAME, a), 1);
      assert.deepEqual(Z.mapStartView(FRAME, a), Z.fitMapView(FRAME));
      assert.deepEqual(Z.mapViewBox(FRAME, { zoom: 2, cx: 300, cy: 200 }, a), Z.mapViewBox(FRAME, { zoom: 2, cx: 300, cy: 200 }));
    }
  });
});

describe('G691: the wiring', () => {
  const game = readFileSync(join(root, 'public/game.js'), 'utf8');
  it('the Map panel\'s zoom fills a tall box and starts on the You star; the Subway sign\'s own map is as before', () => {
    const at = game.indexOf('function mapZoomFor(canvas)');
    const fn = game.slice(at, game.indexOf('\n}\n', at));
    assert.ok(/createMapZoom\(canvas, \{[\s\S]*fillTall: true,/.test(fn), 'fillTall');
    assert.ok(/startAt: \(\) => mapYouAt\(canvas\)/.test(fn), 'starts on you');
    const subway = readFileSync(join(root, 'public/js/features/subway-feature.js'), 'utf8');
    assert.ok(/createMapZoom\(mapZoomHost\);/.test(subway));
  });
});

describe('G691: an upright phone\'s map box in Chrome (342 x 458, Modern)', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'map portrait fill test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  it('opens filling the box, Fit shows the whole region, a drag pans sideways', { timeout: 120_000 }, async () => {
    const base = `http://127.0.0.1:${server.address().port}`;
    const ctx = await chrome.browser.newContext({ viewport: { width: 384, height: 644 } });
    const tab = await ctx.newPage();
    await tab.goto(`${base}/style.css`);
    await tab.setContent(`<!doctype html><html data-ui="modern"><head><link rel="stylesheet" href="/style.css">
<style>#game-root{position:relative;width:384px;height:644px}#map-canvas{position:relative;width:342px;height:458px}</style></head>
<body><div id="game-root"><div id="map-panel"><div class="map-card map-hub"><div id="map-canvas" class="map-canvas"></div></div></div></div></body></html>`, { waitUntil: 'load' });
    const r = await tab.evaluate(async () => {
      const { buildHubMapView, renderHubMapSvg } = await import('/js/map-graph.js');
      const { createMapZoom } = await import('/js/map-zoom.js');
      const hub = await (await fetch('/assets/maps/hub-56-groddle-forest.json')).json();
      const streets = (await (await fetch('/assets/streets/index.json')).json()).streets;
      const canvas = document.getElementById('map-canvas');
      canvas.innerHTML = renderHubMapSvg(buildHubMapView({ ...hub, hubId: '56' }, '', streets));
      const z = createMapZoom(canvas, { fillTall: true, startAt: () => ({ x: 450, y: 300 }) });
      window.__z = z;
      z.attach(canvas.querySelector('svg'), '56');
      z.placeControls();
      return canvas.querySelector('svg').getAttribute('viewBox').split(' ').map(Number);
    });
    const vb = () => tab.evaluate(() => document.querySelector('#map-canvas svg').getAttribute('viewBox').split(' ').map(Number));
    // The start: the region's full height in the box, the box's shape, centred across on x 450.
    near(r[1], 0, 0.01);
    near(r[3], 460, 0.01);
    near(r[2] / r[3], 342 / 458, 0.01);
    near(r[0] + r[2] / 2, 450, 0.01);
    // A drag to the right shows more of the left, at the same height.
    const box = await tab.locator('#map-canvas').boundingBox();
    await tab.mouse.move(box.x + 150, box.y + 200);
    await tab.mouse.down();
    for (let i = 1; i <= 6; i++) await tab.mouse.move(box.x + 150 + i * 15, box.y + 200 + i * 10);
    await tab.mouse.up();
    await tab.waitForTimeout(900);
    const after = await vb();
    assert.ok(after[0] < r[0] - 20, `panned left: ${r} -> ${after}`);
    near(after[1], 0, 0.01);
    // Fit: the whole width, and Fit then greys.
    await tab.click('#map-canvas [data-zoom="fit"]');
    await tab.waitForTimeout(600);
    const fit = await vb();
    near(fit[0], 0, 0.01);
    near(fit[2], 760, 0.01);
    assert.ok(await tab.isDisabled('#map-canvas [data-zoom="fit"]'));
    await ctx.close();
  });
});
