/**
 * EDGE REACH (root R34, one view). Austin on Gregarious Grange (live v0.89.0, desktop Chrome about
 * 1000 x 650 CSS at DPR 2, Modern, the Social drawer open), at the street's right end: past the end,
 * beside and below the drawer, "a bare light-blue band and a flat grass/brown ground strip, with the
 * trees and forest backdrop cut off at the end". The camera keeps a street's end left of the drawer
 * (game.js syncCameraSafeArea), so the view shows past the end; each layer slid over W - vpW and
 * ended short of the view's edge, and the strip was filled by one column of each layer drawn across
 * (edge columns, 3951430e60f): a band of one colour per row. Now a far layer (behind the
 * middleground, narrower than the street) slides over the reachable width, W - vpW + the camera's
 * reserve (street-render parallaxSlideWidth), so its own art reaches the view's edge; the walking
 * layers end at the street's end, their art drawn on past it unclipped, their ground band lifted to
 * the ground running across its column (edgeBandLift) over an under-column with no holes.
 * Run: node --test tests/edge-reach.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EDGE_BAND_LIFT_MAX,
  EDGE_MIRROR_GROUND_FADE,
  edgeBandLift,
  edgeMirrorBandTop,
  edgeMirrorGroundY,
  edgeMirrorLayerStrip,
  edgeMirrorWidths,
  layerDrawsInFront,
  parallaxLayerOffset,
  parallaxSlideWidth,
  EDGE_REACH_EASE,
} from '../public/js/street-render.js?v=afaf778a';
import { platformsScreen } from '../public/js/street-model.js?v=a9a05f9d';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const STREETS = join(root, 'public', 'assets', 'streets');
const GRANGE = 'GLI32G3NUTD100I';
// Austin's screen: a 1000 px view, the open drawer's reserve.
const VIEW = 1000;
const RESERVE = 322;
const W = 6000;
const H = 1000;

const readStreet = (tsid) => JSON.parse(readFileSync(join(STREETS, `${tsid}.json`), 'utf8'));
/** A layer's right end on screen. */
const rightEnd = (layer, camX, reach) => parallaxLayerOffset(layer, camX, 0, VIEW, 408, W, H, NaN, reach).x - camX + layer.w;

describe('edge reach: the far layers slide over the reachable width', () => {
  const woods = { w: 5600, h: 1000, far: true };
  const camEnd = W - VIEW + RESERVE;

  it('meets the view\'s right edge at the furthest the camera goes, and stands where it did at the left end', () => {
    assert.ok(rightEnd(woods, camEnd, 0) < VIEW - 250, 'before: it ended well short of the view\'s edge');
    assert.ok(Math.abs(rightEnd(woods, camEnd, RESERVE) - VIEW) < 1e-9);
    assert.equal(parallaxLayerOffset(woods, 0, 0, VIEW, 408, W, H, NaN, RESERVE).x, 0, 'the left end is where it was');
    // The camera past the reserve (it eases as the drawer opens): never a gap.
    assert.ok(rightEnd(woods, camEnd + 40, RESERVE - 60) >= VIEW - 1e-9);
  });

  it('keeps Glitch\'s slide mid-street and slows only near the right end (#969), nothing without a reserve', () => {
    const ease = RESERVE * EDGE_REACH_EASE;
    for (const cam of [0, 1200, 2500, 4000, W - VIEW]) {
      const was = parallaxLayerOffset(woods, cam, 0, VIEW, 408, W, H).x;
      assert.equal(parallaxLayerOffset(woods, cam, 0, VIEW, 408, W, H, NaN, 0).x, was, 'Classic, a phone upright: the old slide');
      const now = parallaxLayerOffset(woods, cam, 0, VIEW, 408, W, H, NaN, RESERVE).x;
      if (cam <= camEnd - ease) assert.equal(now, was, `${cam}: Glitch's slide mid-street`);
      else assert.ok(Math.abs(now - was) <= RESERVE + 1e-9, `${cam}: ${now - was}`);
    }
    // The far woods pass on screen at 92% of the camera's pace mid-street (Glitch's), slower at the end.
    const pace = (cam, reach) => 1 - (parallaxLayerOffset(woods, cam + 1, 0, VIEW, 408, W, H, NaN, reach).x - parallaxLayerOffset(woods, cam, 0, VIEW, 408, W, H, NaN, reach).x);
    assert.ok(Math.abs(pace(1000, 0) - 0.92) < 0.005 && Math.abs(pace(1000, RESERVE) - 0.92) < 0.005, `${pace(1000, 0)} ${pace(1000, RESERVE)}`);
    assert.ok(pace(camEnd - 2, RESERVE) < 0.35, `${pace(camEnd - 2, RESERVE)}`);
  });

  it('keeps the walking layers, the street-size layers and narrow streets on the street\'s slide', () => {
    for (const layer of [{ w: 6000, h: 1000, far: true }, { w: 6500, h: 1000 }, { w: 6000, h: 1000 }, { w: 5600, h: 1000 }]) {
      assert.equal(parallaxSlideWidth(layer, 5322, VIEW, W, RESERVE), W - VIEW, JSON.stringify(layer));
    }
    // A street no wider than the view stays centred (parallaxRestX).
    assert.equal(parallaxLayerOffset({ w: 700, h: 600, far: true }, -100, 0, VIEW, 408, 800, 600, NaN, RESERVE).x, 50);
  });
});

describe('edge reach: the walking layers\' ground band', () => {
  it('climbs through the ground running across the column, never a tree, and only so far', () => {
    const cut = edgeMirrorBandTop(969, 1000, 1000);
    const grass = { x0: 5338, x1: 6566, y0: 833, y1: 900 };
    const grass2 = { x0: 4994, x1: 6114, y0: 816, y1: 873 };
    const fir = { x0: 5563, x1: 6031, y0: 135, y1: 910 };
    const lifted = edgeBandLift(cut, [grass, grass2, fir], 5654, 6000);
    assert.deepEqual(lifted, { top: 816 - EDGE_MIRROR_GROUND_FADE, solid: 816 });
    assert.deepEqual(edgeBandLift(cut, [fir], 5654, 6000), cut, 'a tree spanning the strip is not ground');
    assert.deepEqual(edgeBandLift(cut, [], 5654, 6000), cut);
    const cliff = Array.from({ length: 12 }, (_, i) => ({ x0: 5000, x1: 6100, y0: 900 - 100 * (i + 1), y1: 960 - 100 * i }));
    assert.equal(edgeBandLift(cut, cliff, 5654, 6000).solid, cut.solid - EDGE_BAND_LIFT_MAX, 'a cliff of ground lifts it at most EDGE_BAND_LIFT_MAX');
  });
});

/** Each drawn layer of a street as the renderer plans it. */
function streetLayers(street) {
  const SW = street.bounds.r - street.bounds.l;
  const SH = street.bounds.b - street.bounds.t;
  const mi = street.layers.findIndex((l) => l.id === 'middleground');
  const middleZ = mi < 0 ? null : (street.layers[mi].z ?? mi);
  return street.layers.map((layer, li) => {
    const middleground = layer.id === 'middleground';
    const parallax = !middleground && layer.w > 0 && layer.h > 0;
    const boxes = (layer.decos || []).map((d) => {
      const x = parallax ? d.x : d.x - street.bounds.l;
      const y = parallax ? d.y : d.y - street.bounds.t;
      const w = Math.abs(d.w || 0);
      const h = Math.abs(d.h || 0);
      return { x0: x - w / 2, x1: x + w / 2, y0: y - h, y1: y, sprite: d.sprite || '' };
    }).filter((b) => b.x1 > b.x0 && b.y1 > b.y0);
    const far = parallax && middleZ !== null && (layer.z ?? li) < middleZ;
    return { id: layer.id, middleground, inFront: layerDrawsInFront(layer, li, middleZ), parallax, far, lw: parallax ? layer.w : SW, lh: parallax ? layer.h : SH, boxes };
  });
}

describe('edge reach: Gregarious Grange\'s right end at 1000 px with the drawer open (planned)', () => {
  it('draws no strip for the sky, hills and woods, and lifts the ground band over the meadow\'s grass', () => {
    const street = readStreet(GRANGE);
    const plats = platformsScreen(street);
    const ground = { right: edgeMirrorGroundY(plats, 'right', H) };
    const by = {};
    for (const layer of streetLayers(street)) {
      const widths = edgeMirrorWidths({ layerW: layer.lw, parallax: layer.parallax, far: layer.far, streetW: W, vpW: VIEW, maxInset: VIEW * 0.42 });
      by[layer.id] = { widths, strip: edgeMirrorLayerStrip(layer, 'right', widths.right, { streetW: W, sourceH: H, bottom: layer.lh + 400, ground }) };
    }
    for (const id of ['sky', 'bg_1', 'bg_2']) assert.equal(by[id].widths.right, 0, `${id} carries on in its own art`);
    const mg = by.middleground.strip;
    assert.ok(mg.band && mg.band.solid <= 816, `the band rises over the grass: ${JSON.stringify(mg.band)}`);
    assert.ok(mg.under, 'an under-column fills the band\'s holes');
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('edge reach in the game (Gregarious Grange, 1000 x 650 at DPR 2, drawer open)', { skip: !chromium && 'no playwright' }, () => {
  it('past the end the upper half of the view is the street\'s own scenery, not rows of one colour', { timeout: 900_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    let seen;
    try {
      const chrome = await openBrowser({ label: 'edge reach', waitMs: 600_000 });
      try {
        const ctx = await chrome.browser.newContext({ viewport: { width: 1000, height: 650 }, deviceScaleFactor: 2 });
        await ctx.addInitScript(() => { try { localStorage.setItem('groddle-social-drawer', 'open'); } catch { /* private */ } });
        const tab = await ctx.newPage();
        await tab.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&timedemo=day&streetdemo=${GRANGE}&streetx=99999&streety=99999`);
        await tab.waitForFunction(() => {
          const s = window.groddleQA?.edgeMirrors?.();
          const f = window.groddleQA?.cameraFrame?.();
          return s && s.builds >= 1 && f?.rest?.x && f?.rest?.y && document.getElementById('overlay')?.classList.contains('hidden');
        }, null, { timeout: 60_000 });
        await tab.waitForTimeout(2500);
        // The page over the canvas hidden, so the strip under the drawer is read.
        await tab.evaluate(() => {
          const c = document.querySelector('canvas');
          for (const el of document.body.querySelectorAll('*')) {
            if (el === c || el.contains(c)) continue;
            if (el.parentElement && (el.parentElement === document.body || el.parentElement.contains(c))) el.style.opacity = '0';
          }
        });
        await tab.waitForTimeout(400);
        const png = (await tab.screenshot()).toString('base64');
        seen = await tab.evaluate(async (png) => {
          const f = window.groddleQA.cameraFrame();
          const rect = document.querySelector('canvas').getBoundingClientRect();
          const scale = rect.width / f.viewW;
          const dpr = window.devicePixelRatio;
          const toX = (x) => Math.round((rect.left + (x - f.camX) * scale) * dpr);
          const toY = (y) => Math.round((rect.top + (y - f.camY) * scale) * dpr);
          const img = new Image();
          img.src = `data:image/png;base64,${png}`;
          await img.decode();
          const cv = new OffscreenCanvas(img.width, img.height);
          const g = cv.getContext('2d');
          g.drawImage(img, 0, 0);
          const { data, width, height } = g.getImageData(0, 0, img.width, img.height);
          const end = 6000;
          const lum = (x, y) => { const i = (y * width + x) * 4; return (data[i] + data[i + 1] + data[i + 2]) / 3; };
          // Past the end (clear of the last px the old layers reached), the view's upper half.
          const x0 = toX(end + 100);
          const x1 = Math.min(width - 1, toX(end + 300));
          const y0 = Math.max(0, toY(f.camY));
          const y1 = Math.min(height, toY(f.camY + f.viewH / 2));
          let rows = 0;
          let flat = 0;
          for (let y = y0; y < y1; y += 2) {
            let lo = 255;
            let hi = 0;
            for (let x = x0; x < x1; x++) {
              const l = lum(x, y);
              lo = Math.min(lo, l);
              hi = Math.max(hi, l);
            }
            rows++;
            if (hi - lo <= 24) flat++;
          }
          return { x0, x1, y0, y1, rows, flat, camX: f.camX, strips: window.groddleQA.edgeMirrors().strips.filter((s) => s.side === 'right').map((s) => s.layer) };
        }, png);
        await ctx.close();
      } finally {
        await chrome.close();
      }
    } finally {
      await server.stop();
    }
    const info = JSON.stringify(seen);
    assert.ok(seen.rows > 100, info);
    // Before (one column per layer drawn across): every row past the end one colour, sky or woods.
    assert.ok(seen.flat <= seen.rows * 0.25, `rows of one colour past the end: ${info}`);
  });
});
