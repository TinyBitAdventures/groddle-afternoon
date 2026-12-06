/**
 * GROUND BAND (Grimssea Hollow, 2026-12-01; root R34, one view): "the edge of a tree shows another
 * tree beside it. I think that should be grass/sky over there." Desktop Chrome, about 1000 x 650 CSS
 * px at DPR 2, the Social drawer open, standing at Grimssea Hollow's right end. The camera stops
 * with the street's end at the drawer's left edge (G582, as Glitch's view left out its right
 * column, TSMainView.as 1231), and the drawer floats, so the world past the end shows below it.
 * The edge mirror (street-render attachEdgeMirrors) reflected every layer's last few hundred px
 * there, so whatever stood near the end stood twice: the hollow's trunk wall and roots, a fungus
 * shelf, on 1,198 of 1,483 streets an acacia, a cliff, a rock face. Glitch never drew past the
 * end. Now the layers the avatar walks among (the middleground, the layers in front of it, the
 * street-size layers behind it) are reflected only in their ground band at that end
 * (edgeMirrorLayerMode); the far layers and a full-height backdrop (a hollow's bark) still are
 * whole. And the #380 fade ramps erase as they were meant to: Pixi 8 left out the blend mode of
 * the container handed to render, so they had painted the reflection black.
 * Run: node --test tests/edge-mirror-ground-band.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EDGE_BAND_LIFT_MAX,
  EDGE_MIRROR_GROUND_FADE,
  EDGE_MIRROR_GROUND_KEEP,
  EDGE_MIRROR_USABLE,
  edgeMirrorBandTop,
  edgeMirrorGroundY,
  edgeMirrorLayerMode,
  edgeMirrorLayerStrip,
  edgeMirrorObjects,
  EDGE_MIRROR_OBJECT_H,
  edgeMirrorWidths,
  layerDrawsInFront,
  layerIsDrawn,
} from '../public/js/street-render.js?v=79571c03';
import { platformsScreen } from '../public/js/street-model.js?v=c2032552';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const STREETS = join(root, 'public', 'assets', 'streets');
const GRIMSSEA = 'GDODG1KQLOS2GNO';
// Austin's screen: a 1000 px view, the open drawer's reserve (300 px drawer, its gaps, 6 px clearance).
const VIEW = 1000;
const RESERVE = 322;
const BAND = EDGE_MIRROR_GROUND_KEEP + EDGE_MIRROR_GROUND_FADE;
const LARGE = 120;

const readStreet = (tsid) => JSON.parse(readFileSync(join(STREETS, `${tsid}.json`), 'utf8'));

/** Each drawn layer of a street as the renderer sees it: its size, place and art boxes in its own coordinates. */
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
    }).filter((b) => b.x1 > b.x0 && b.y1 > b.y0 && !EDGE_MIRROR_USABLE.test(b.sprite));
    return { id: layer.id, middleground, inFront: layerDrawsInFront(layer, li, middleZ), parallax, lw: parallax ? layer.w : W, lh: parallax ? layer.h : H, boxes };
  }).filter(Boolean);
}

/** The strips past each end at Austin's screen, with the walk line at each end (or none: every layer whole, as before). */
function planEnds(street, withBand = true) {
  const W = street.bounds.r - street.bounds.l;
  const H = street.bounds.b - street.bounds.t;
  const plats = platformsScreen(street);
  const ground = { left: edgeMirrorGroundY(plats, 'left', H), right: edgeMirrorGroundY(plats, 'right', H) };
  const out = [];
  for (const layer of streetLayers(street)) {
    const widths = edgeMirrorWidths({ layerW: layer.lw, parallax: layer.parallax, streetW: W, vpW: VIEW, maxInset: RESERVE });
    for (const side of ['left', 'right']) {
      const s = edgeMirrorLayerStrip(layer, side, widths[side], { streetW: W, sourceH: H, bottom: layer.lh + 400, ground: withBand ? ground : null });
      if (s) out.push({ layer, side, width: widths[side], strip: s, line: ground[side] + (layer.lh - H) });
    }
  }
  return { W, H, ground, strips: out };
}

/** Large art (LARGE px tall, rising LARGE px over the end's walk line) of a walking layer drawn again in a strip. */
function doubledObjects(street, withBand) {
  const { W, strips } = planEnds(street, withBand);
  const hits = [];
  for (const { layer, side, width, strip, line } of strips) {
    if (!(layer.middleground || layer.inFront || layer.lw >= W - 1)) continue;
    const c0 = side === 'right' ? layer.lw - width : 0;
    for (const b of layer.boxes) {
      // Off the columns drawn across the strip, or left out of them (edgeColumnHides), it is not drawn again.
      if (b.x1 < Math.min(...strip.columns) || b.x0 > Math.max(...strip.columns) + 1) continue;
      if (b.x1 <= c0 || b.x0 >= c0 + width || strip.leaveOut.includes(b) || strip.hide.includes(b)) continue;
      const seenTop = Math.max(b.y0, strip.y0);
      if (b.y1 - b.y0 >= LARGE && line - seenTop >= LARGE && seenTop < strip.y0 + strip.h) hits.push({ layer, side, sprite: b.sprite, band: strip.band, spans: b.x0 <= c0 + 1 && b.x1 >= c0 + width - 1, rise: line - b.y0, foot: b.y1 - line, backdrop: edgeMirrorLayerMode({ ...layer, streetW: W, c0, c1: c0 + width }) === 'whole' });
    }
  }
  return hits;
}

describe('ground band: the walk line at a street end', () => {
  it('takes the floor reaching furthest to that end, the lower where two reach as far, never a ceiling', () => {
    const plats = [
      { x1: 0, y1: 900, x2: 5990, y2: 910 },
      { x1: 5000, y1: 500, x2: 5995, y2: 500 },
      { x1: 5500, y1: 300, x2: 6000, y2: 300, pcPerm: 1 },
      { x1: 20, y1: 700, x2: 900, y2: 700, pcPerm: 0 },
      { x1: 10, y1: 950, x2: 800, y2: 960 },
    ];
    assert.equal(edgeMirrorGroundY(plats, 'right', 1000), 910, 'the ground, not the ledge over it or the ceiling');
    assert.equal(edgeMirrorGroundY(plats, 'left', 1000), 900);
    assert.equal(edgeMirrorGroundY([], 'right', 1000), 1000, 'no floor: the street bottom');
    // Grimssea Hollow's floor (world y -53 on a 2250 px street).
    const street = readStreet(GRIMSSEA);
    assert.equal(edgeMirrorGroundY(platformsScreen(street), 'right', 2250), 2197);
  });

  it('keeps the far layers and a full-height backdrop whole, cuts the walking layers to their ground band', () => {
    const tall = [{ x0: 0, y0: 0, x1: 1200, y1: 520 }, { x0: 0, y0: 500, x1: 1200, y1: 1000 }];
    assert.equal(edgeMirrorLayerMode({ middleground: true, lw: 6000, streetW: 6000, boxes: tall, c0: 5600, c1: 6000, lh: 1000 }), 'band');
    assert.equal(edgeMirrorLayerMode({ inFront: true, lw: 6300, streetW: 6000, boxes: [], c0: 5900, c1: 6300, lh: 1000 }), 'band');
    assert.equal(edgeMirrorLayerMode({ lw: 5400, streetW: 6000, boxes: [], c0: 5000, c1: 5400, lh: 1000 }), 'whole', 'a far layer');
    assert.equal(edgeMirrorLayerMode({ lw: 1200, streetW: 1200, boxes: tall, c0: 800, c1: 1200, lh: 1000 }), 'whole', 'a backdrop');
    assert.equal(edgeMirrorLayerMode({ lw: 1200, streetW: 1200, boxes: [{ x0: 900, y0: 100, x1: 1150, y1: 900 }], c0: 800, c1: 1200, lh: 1000 }), 'objects', 'a street-size layer behind');
    // Such a layer leaves out its trees and rocks, and keeps the hills running right across the column.
    const tree = { x0: 900, y0: 300, x1: 1150, y1: 900 };
    const hill = { x0: 0, y0: 500, x1: 1200, y1: 1000 };
    const tuft = { x0: 1000, y0: 840, x1: 1060, y1: 900 };
    assert.deepEqual(edgeMirrorObjects([tree, hill, tuft], 800, 1200, 812), [tree]);
    // A layer as tall as the street shares its walk line; a taller one sits on the street's bottom.
    assert.deepEqual(edgeMirrorBandTop(900, 1000, 1000), { top: 900 - BAND, solid: 900 - EDGE_MIRROR_GROUND_KEEP });
    assert.equal(edgeMirrorBandTop(900, 1200, 1000).solid, 1100 - EDGE_MIRROR_GROUND_KEEP);
  });
});

describe('ground band: Grimssea Hollow\'s right end at 1000 px with the drawer open', () => {
  it('reflects the bark whole and only the floor\'s ground band: no trunk wall, no fungus shelf past the end', () => {
    const { strips, ground } = planEnds(readStreet(GRIMSSEA));
    const right = strips.filter((s) => s.side === 'right');
    const by = Object.fromEntries(right.map((s) => [s.layer.id, s.strip]));
    assert.ok(by.T_ench_bark && !by.T_ench_bark.band, 'the bark carries on past the end');
    const shelves = right.find((s) => s.layer.id === 'T_ench_shelves');
    assert.ok(!shelves || shelves.layer.boxes.filter((b) => b.x1 > 1125 - shelves.width && b.y1 - b.y0 >= EDGE_MIRROR_OBJECT_H).every((b) => shelves.strip.leaveOut.includes(b)), 'no shelf past the end');
    assert.ok(by.middleground?.band, 'the floor keeps its ground band');
    assert.ok(by.middleground.y0 >= ground.right - BAND, `the floor's reflection starts at ${by.middleground.y0}, its walk line ${ground.right}`);
    // Before: the whole floor deco, its trunk wall rising 256 px over the walk line.
    const before = planEnds(readStreet(GRIMSSEA), false).strips.find((s) => s.side === 'right' && s.layer.id === 'middleground');
    assert.ok(before.strip.y0 < ground.right - 200);
  });
});

describe('ground band: every street end (the class)', () => {
  it('draws no large walking-layer object again past an end: only hills, cliffs and walls running across the strip, behind', () => {
    const files = readdirSync(STREETS).filter((f) => /^G\w+\.json$/.test(f));
    let before = 0;
    for (const f of files) {
      const street = JSON.parse(readFileSync(join(STREETS, f), 'utf8'));
      if (!street.bounds || !Array.isArray(street.layers)) continue;
      if (doubledObjects(street, false).length) before += 1;
      const hits = doubledObjects(street, true);
      for (const h of hits) {
        // EDGE REACH: a band lifted over its ground (edgeBandLift) holds the ground running across
        // its column, or a piece of ground set in it (its foot in the ground, rising no further
        // than a band lifts); a tree is left out.
        if (h.band) {
          assert.ok(h.spans || (h.foot >= 16 && h.rise <= EDGE_BAND_LIFT_MAX), `${f} ${street.label}: ${h.layer.id}/${h.sprite} in a band strip ${JSON.stringify({ ...h, layer: h.layer.id })}`);
          continue;
        }
        // What is left is on a layer behind: a hill, cliff or wall running right across the strip's
        // column (scenery that carries on), or a backdrop (a hollow's bark, a room's back wall).
        assert.ok(!h.layer.middleground && !h.layer.inFront, `${f} ${street.label}: ${h.layer.id}/${h.sprite}`);
        assert.ok(h.spans || h.backdrop, `${f} ${street.label}: ${h.layer.id}/${h.sprite} stands in the strip`);
      }
    }
    assert.ok(before > 500, `streets whose ends would draw a large object across their columns without the band: ${before}`);
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('ground band in the game (Grimssea Hollow, 1000 x 650 at DPR 2, drawer open)', { skip: !chromium && 'no playwright' }, () => {
  it('stops the street\'s end at the drawer, and past it shows bark and ground, not the trunk again', { timeout: 900_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    let seen;
    try {
      const chrome = await openBrowser({ label: 'edge mirror ground band', waitMs: 600_000 });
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
        // Everything over the canvas goes see-through (still laid out, so the camera keeps its reserve).
        await tab.evaluate(() => {
          const c = document.querySelector('canvas');
          for (const el of document.body.querySelectorAll('*')) {
            if (el === c || el.contains(c)) continue;
            if (el.parentElement && (el.parentElement === document.body || el.parentElement.contains(c))) el.style.opacity = '0';
          }
        });
        await tab.waitForTimeout(400);
        const png = (await tab.screenshot()).toString('base64');
        seen = await tab.evaluate(async ({ png, street }) => {
          const f = window.groddleQA.cameraFrame();
          const rect = document.querySelector('canvas').getBoundingClientRect();
          const drawer = document.getElementById('local-chat-dock')?.getBoundingClientRect();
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
          const { data, width } = g.getImageData(0, 0, img.width, img.height);
          const lum = (x0, x1, y0, y1) => {
            let s = 0;
            let n = 0;
            for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * width + x) * 4; s += (data[i] + data[i + 1] + data[i + 2]) / 3; n++; }
            return s / n;
          };
          const floor = 2197;
          const end = street.w;
          // Past the end, well clear of the seam: the bark's reflection alone high up, and lower down
          // (between the trunk wall's top and the ground band) what the floor's reflection laid over it.
          const x0 = toX(end + 200);
          const x1 = toX(end + 300);
          return {
            endCss: rect.left + (end - f.camX) * scale,
            drawerLeft: drawer ? drawer.left : null,
            strips: window.groddleQA.edgeMirrors().strips,
            barkHigh: lum(x0, x1, toY(floor - 400), toY(floor - 340)),
            overWall: lum(x0, x1, toY(floor - 200), toY(floor - 140)),
          };
        }, { png, street: { w: 1125 } });
        await ctx.close();
      } finally {
        await chrome.close();
      }
    } finally {
      await server.stop();
    }
    const info = JSON.stringify(seen);
    // The camera: the street's end meets the drawer's left edge (its gap and the 6 px clearance, G582).
    const gap = seen.drawerLeft - seen.endCss;
    assert.ok(gap >= 0 && gap <= 16, `end ${seen.endCss} vs drawer ${seen.drawerLeft}`);
    // The reflection: the walking layers start no higher than the ground band (the floor at 2197).
    const mid = seen.strips.find((x) => x.side === 'right' && x.layer === 'middleground');
    assert.ok(mid && mid.mode === 'band' && mid.y >= 2197 - BAND, `the floor reflected from y ${mid?.y}: ${info}`);
    // The shelves layer leaves its shelves out (two slivers of fungus stay, far over the view).
    const shelves = seen.strips.find((x) => x.side === 'right' && x.layer === 'T_ench_shelves');
    assert.ok(!shelves || shelves.leftOut >= 1, info);
    assert.ok(seen.strips.some((s) => s.layer === 'T_ench_bark' && s.side === 'right'), info);
    // And the space over the wall shows the bark carrying on, as higher up, not the floor's layer
    // painted black over it (the old #380 ramp).
    assert.ok(seen.overWall >= seen.barkHigh - 8, `over the wall ${seen.overWall}, bark ${seen.barkHigh}: ${info}`);
  });
});
