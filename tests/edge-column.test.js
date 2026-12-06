/**
 * EDGE COLUMN (root R34, one view). Austin on Grimssea Hollow (desktop about 1000 x 650 CSS at DPR 2,
 * the Activity drawer open, on the ladder near the right end), after the ground band: "It's better.
 * I still see what looks like an inside of the tree being double on the outside of the tree." The
 * hollow's bark is a full-height backdrop, mirrored whole past the end, and a reflection repeats
 * whatever lies within its width of the end: the lit slit of the crack light by the end stood again
 * past it, a dark band between. Glitch never drew past a location's end (TSMainView.as loc_vp_w).
 * Now no layer is flipped: each draws one column just inside its end on across the strip (the
 * average of the last few columns, so rock grain does not stripe; street-render renderEdgeStrip), with what would streak along it left out (edgeColumnHides): a
 * crack of light, a cloud, a far tree, a tuft. Tiles, hills and ground running right across the
 * strip carry on. Nothing past an end can stand twice.
 * Run: node --test tests/edge-column.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EDGE_BAND_LIFT_MAX,
  EDGE_COLUMN_IN,
  EDGE_MIRROR_GROUND_FADE,
  EDGE_MIRROR_GROUND_KEEP,
  EDGE_MIRROR_USABLE,
  edgeColumnHides,
  edgeColumnX,
  edgeMirrorGroundY,
  edgeMirrorLayerStrip,
  edgeMirrorWidths,
  layerDrawsInFront,
  layerIsDrawn,
} from '../public/js/street-render.js?v=a75e5728';
import { platformsScreen } from '../public/js/street-model.js?v=c2032552';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const STREETS = join(root, 'public', 'assets', 'streets');
const GRIMSSEA = 'GDODG1KQLOS2GNO';
// Austin's screen: a 1000 px view, the open drawer's reserve.
const VIEW = 1000;
const RESERVE = 322;

const readStreet = (tsid) => JSON.parse(readFileSync(join(STREETS, `${tsid}.json`), 'utf8'));

/** Each drawn layer as the renderer sees it: size, place and art boxes in its own coordinates. */
function streetLayers(street) {
  const W = street.bounds.r - street.bounds.l;
  const H = street.bounds.b - street.bounds.t;
  const mi = street.layers.findIndex((l) => l.id === 'middleground');
  const middleZ = mi < 0 ? null : (street.layers[mi].z ?? mi);
  return street.layers.map((layer, li) => {
    if (!layerIsDrawn(layer)) return null;
    const middleground = layer.id === 'middleground';
    const parallax = !middleground && layer.w > 0 && layer.h > 0;
    const local = parallax || /^T_/.test(String(layer.id || ''));
    const boxes = (layer.decos || []).map((d) => {
      const x = local ? d.x : d.x - street.bounds.l;
      const y = local ? d.y : d.y - street.bounds.t;
      const w = Math.abs(d.w || 0);
      const h = Math.abs(d.h || 0);
      return { x0: x - w / 2, x1: x + w / 2, y0: y - h, y1: y, sprite: d.sprite || '' };
    }).filter((b) => b.x1 > b.x0 && b.y1 > b.y0);
    // EDGE REACH: a far layer (behind the middleground) slides over the reachable width.
    const far = parallax && middleZ !== null && (layer.z ?? li) < middleZ;
    return { id: layer.id, middleground, inFront: layerDrawsInFront(layer, li, middleZ), parallax, far, lw: parallax ? layer.w : W, lh: parallax ? layer.h : H, boxes };
  }).filter(Boolean);
}

/** Every layer end's strip at Austin's screen, as the renderer plans it. */
function stripsOf(street) {
  const W = street.bounds.r - street.bounds.l;
  const H = street.bounds.b - street.bounds.t;
  const plats = platformsScreen(street);
  const ground = { left: edgeMirrorGroundY(plats, 'left', H), right: edgeMirrorGroundY(plats, 'right', H) };
  const out = [];
  for (const layer of streetLayers(street)) {
    const widths = edgeMirrorWidths({ layerW: layer.lw, parallax: layer.parallax, far: layer.far, streetW: W, vpW: VIEW, maxInset: RESERVE });
    for (const side of ['left', 'right']) {
      const strip = edgeMirrorLayerStrip(layer, side, widths[side], { streetW: W, sourceH: H, bottom: layer.lh + 400, ground });
      if (strip) out.push({ layer, side, width: widths[side], W, strip, line: ground[side] + (layer.lh - H) });
    }
  }
  return out;
}

/** The art drawn into a strip's column: what crosses it, less what is left out. */
function drawnInColumn({ strip }, boxes) {
  const x = Math.min(...strip.columns);
  const xTo = Math.max(...strip.columns);
  return boxes.filter((b) => b.x0 <= xTo + 1 && b.x1 >= x
    && !strip.hide.includes(b) && !strip.leaveOut.includes(b) && !EDGE_MIRROR_USABLE.test(b.sprite)
    && b.y1 > strip.y0 && b.y0 < strip.y0 + strip.h);
}

describe('edge column: the art left out of the column', () => {
  it('keeps tiles, hills and ground running right across the strip, leaves out what would streak', () => {
    const tile = { x0: 0, x1: 1125, y0: 0, y1: 500 };
    const crack = { x0: 972, x1: 1297, y0: 1557, y1: 1885 };
    const groundPiece = { x0: 980, x1: 1200, y0: 2150, y1: 2290 };
    const tuft = { x0: 1100, x1: 1140, y0: 2170, y1: 2200 };
    assert.deepEqual(edgeColumnHides([tile, crack, groundPiece, tuft], 1122, 681, 1125), [crack, groundPiece, tuft], 'a whole layer keeps only what spans');
    assert.deepEqual(edgeColumnHides([tile, crack, groundPiece, tuft], 1122, 681, 1125, 2197), [crack, tuft], 'a band layer keeps its ground');
    assert.equal(edgeColumnX({ side: 'right', end: 1125 }), 1125 - EDGE_COLUMN_IN);
    // A crack crossing only an inner one of the averaged columns is left out too.
    assert.deepEqual(edgeColumnHides([tile, { x0: 1060, x1: 1090, y0: 0, y1: 300 }], 1080, 681, 1125, Infinity, 1122).length, 1);
  });
});

describe('edge column: Grimssea Hollow\'s right end, drawer open', () => {
  it('leaves the crack light\'s slit out of the bark\'s column, so it never stands again past the end', () => {
    const strips = stripsOf(readStreet(GRIMSSEA)).filter((s) => s.side === 'right');
    const bark = strips.find((s) => s.layer.id === 'T_ench_bark');
    assert.ok(bark, 'the bark carries on past the end');
    const slit = bark.layer.boxes.find((b) => b.sprite === 'tree_cracklight_01a_et1' && b.x1 > 1125);
    assert.ok(slit && bark.strip.hide.includes(slit), 'the crack light by the end is left out of the column');
    // What the bark's column draws is only its tiles running right across the strip.
    for (const b of drawnInColumn(bark, bark.layer.boxes)) assert.ok(b.x0 <= 1125 - bark.width + 1 && b.x1 >= 1124, b.sprite);
  });
});

describe('edge column: every street end (the class)', () => {
  it('draws past every end one column of each layer, holding only art that runs across the strip (or the ground)', () => {
    const files = readdirSync(STREETS).filter((f) => /^G\w+\.json$/.test(f));
    let strips = 0;
    let hidden = 0;
    let farStrips = 0;
    for (const f of files) {
      const street = JSON.parse(readFileSync(join(STREETS, f), 'utf8'));
      if (!street.bounds || !Array.isArray(street.layers)) continue;
      for (const s of stripsOf(street)) {
        strips += 1;
        // EDGE REACH: a far layer narrower than a street wider than the view (and no narrower than the view) carries on in its own art.
        if (s.side === 'right' && s.layer.far && s.layer.lw < s.W && s.layer.lw >= VIEW && s.W > VIEW) farStrips += 1;
        // A column, never a flipped copy: nothing within the strip's width of the end is drawn again.
        assert.equal(typeof s.strip.column, 'number', `${f} ${s.layer.id} ${s.side}`);
        assert.ok(Math.abs(s.strip.column - edgeColumnX(s.strip)) < 1e-9);
        hidden += s.strip.hide.length;
        const c0 = s.side === 'right' ? s.layer.lw - s.width : 0;
        for (const b of drawnInColumn(s, s.layer.boxes)) {
          const spans = b.x0 <= c0 + 1 && b.x1 >= c0 + s.width - 1;
          const ground = s.strip.band && b.y1 >= s.line + 16;
          assert.ok(spans || ground, `${f} ${street.label} ${s.layer.id} ${s.side}: ${b.sprite} would streak along the column`);
        }
        // EDGE REACH: under a band, the under-column holds nothing standing clear of the ground (a
        // log over the band) or rising further than a band lifts (a tree): only the ground's pieces.
        if (s.strip.under) {
          const under = drawnInColumn({ strip: { ...s.strip, hide: s.strip.under } }, s.layer.boxes);
          for (const b of under) {
            const spans = b.x0 <= c0 + 1 && b.x1 >= c0 + s.width - 1;
            if (spans) continue;
            assert.ok(s.line - b.y0 <= EDGE_BAND_LIFT_MAX, `${f} ${street.label} ${s.layer.id} ${s.side}: ${b.sprite} rises across the band`);
            assert.ok(b.y1 >= s.line - EDGE_MIRROR_GROUND_KEEP - EDGE_MIRROR_GROUND_FADE, `${f} ${street.label} ${s.layer.id} ${s.side}: ${b.sprite} stands over the band`);
          }
        }
      }
    }
    assert.equal(farStrips, 0, 'far layers need no strip at the right end: their own art reaches the view\'s edge');
    assert.ok(strips > 2000, `strips: ${strips}`);
    assert.ok(hidden > 1000, `art left out of columns: ${hidden}`);
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('edge column in the game (Grimssea Hollow, 1000 x 650 at DPR 2, drawer open)', { skip: !chromium && 'no playwright' }, () => {
  it('past the end the bark carries on dark: no lit slit, no edge feature, stands again', { timeout: 900_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    let seen;
    try {
      const chrome = await openBrowser({ label: 'edge column', waitMs: 600_000 });
      try {
        const ctx = await chrome.browser.newContext({ viewport: { width: 1000, height: 650 }, deviceScaleFactor: 2 });
        await ctx.addInitScript(() => { try { localStorage.setItem('groddle-social-drawer', 'open'); } catch { /* private */ } });
        const tab = await ctx.newPage();
        await tab.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&timedemo=day&streetext=off&streetdemo=${GRIMSSEA}&streetx=99999&streety=99999`);
        await tab.waitForFunction(() => {
          const s = window.groddleQA?.edgeMirrors?.();
          const f = window.groddleQA?.cameraFrame?.();
          return s && s.builds >= 1 && f?.rest?.x && f?.rest?.y && document.getElementById('overlay')?.classList.contains('hidden');
        }, null, { timeout: 60_000 });
        await tab.waitForTimeout(2500);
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
          const end = 1125;
          const lum = (x, y) => { const i = (y * width + x) * 4; return (data[i] + data[i + 1] + data[i + 2]) / 3; };
          // Past the end, from the top of the view down to the trunk wall's top (over the floor's band):
          // the column of bark carries on, so each row is one colour; a slit or a lit edge is not.
          const x0 = toX(end + 6);
          const x1 = Math.min(width - 1, toX(end + 300));
          const y0 = Math.max(0, toY(f.camY));
          const y1 = Math.min(height, toY(2197 - 120));
          let rows = 0;
          let busy = 0;
          let bright = 0;
          for (let y = y0; y < y1; y++) {
            let lo = 255;
            let hi = 0;
            for (let x = x0; x < x1; x++) {
              const l = lum(x, y);
              lo = Math.min(lo, l);
              hi = Math.max(hi, l);
              if (l > 110) bright++;
            }
            rows++;
            if (hi - lo > 24) busy++;
          }
          return { x0, x1, y0, y1, rows, busy, bright, strips: window.groddleQA.edgeMirrors().strips };
        }, png);
        await ctx.close();
      } finally {
        await chrome.close();
      }
    } finally {
      await server.stop();
    }
    const info = JSON.stringify(seen);
    assert.ok(seen.rows > 200, info);
    assert.equal(seen.bright, 0, `a lit slit past the end: ${info}`);
    assert.ok(seen.busy <= seen.rows * 0.02, `rows past the end with an edge or a slit in them: ${info}`);
  });
});
