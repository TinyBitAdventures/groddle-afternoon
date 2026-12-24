/**
 * #1292 (R94): avatar clothing and hair used to show thin light hairlines wherever two separately
 * anti-aliased colour pieces met (459+ articles over 0.2% interior gap: Leather_Skirt 14.5%,
 * ballet_shoes 13.1%, beanies_guy_hat 13.0%, tii_mask 14.5%, scottish_kilt 9.7%).
 *
 * Fix: js/avatar-compositor.js paintItems draws a 0.75 device-px own-colour hairline underlay
 * under each shape's opaque fills in reverse paint order (exact coverage blend, no fill growth
 * over neighbours, no double-alpha rings on translucent fills, covering solid, gradient and
 * bitmap fills inside and outside blend groups), and js/profiles.js avatarKeyOf bumps a1 -> a2 so
 * stored portraits on live redraw on the next visit.
 *
 * Run: node --test tests/avatar-clothing-seams-1292.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as compositor from '../public/js/avatar-compositor.js?v=ce07d837';
import { colorMatrixFor } from '../public/js/avatar-rig.js?v=e0a74256';
import { avatarKeyOf, shortHash, shouldUpload } from '../public/js/profiles.js?v=de7bfb6f';

const { SEAM_OPAQUE_ALPHA, SEAM_STROKE_PX, isOpaqueFill, linearGradientLine, paintItems } = compositor;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUB = join(ROOT, 'public');

describe('#1292 seam-seal helpers (js/avatar-compositor.js)', () => {
  it('uses the same 0.75 device-px hairline width as #624 and #1174, and classifies opaque vs translucent fills', () => {
    assert.equal(SEAM_STROKE_PX, 0.75);
    assert.equal(SEAM_OPAQUE_ALPHA, 0.95);
    assert.equal(isOpaqueFill([20, 40, 60, 1], null, 1), true);
    assert.equal(isOpaqueFill([20, 40, 60, 0.98], null, 1), true, '98% Flash solid fills (greek_fisher_hat)');
    assert.equal(isOpaqueFill([255, 255, 255, 0.2], null, 1), false, 'translucent gloss');
    assert.equal(isOpaqueFill([20, 40, 60, 1], null, 0.5), false, 'translucent item alpha');
    const halfCm = colorMatrixFor({ tintColor: '000000', tintAmount: 0, brightness: 0, saturation: 0, contrast: 0, alpha: 50 });
    assert.equal(isOpaqueFill([20, 40, 60, 1], halfCm, 1), false, 'translucent colour matrix');
    assert.equal(isOpaqueFill({ t: 'l', m: [1, 0, 0, 1, 0, 0], st: [[0, 10, 20, 30, 1], [1, 40, 50, 60, 1]] }, null, 1), true);
    assert.equal(isOpaqueFill({ t: 'l', m: [1, 0, 0, 1, 0, 0], st: [[0, 10, 20, 30, 1], [1, 40, 50, 60, 0]] }, null, 1), false, 'gradient with transparent stop');
    assert.equal(isOpaqueFill({ t: 'b', id: 1, m: [1, 0, 0, 1, 0, 0] }, null, 1), true);
    assert.equal(isOpaqueFill({ t: 'b', id: 1, m: [1, 0, 0, 1, 0, 0] }, halfCm, 1), false);
    assert.equal(isOpaqueFill(null, null, 1), false);
  });

  it('inverts affine linear gradient matrices to exact shape-space endpoints', () => {
    // Pure translation
    assert.deepEqual(linearGradientLine([1, 0, 0, 1, 10, 20]), [10 - 819.2, 20, 10 + 819.2, 20]);
    // 90-degree rotation (x = -v, y = u)
    const rot = linearGradientLine([0, 1, -1, 0, 0, 0]);
    assert.ok(Math.abs(rot[0]) < 1e-9 && Math.abs(rot[1] + 819.2) < 1e-9 && Math.abs(rot[2]) < 1e-9 && Math.abs(rot[3] - 819.2) < 1e-9);
    // Skew (x = u + 2v, y = v => u = x - 2y): check projected parameter at (u=819.2, v=0) and (u=0, v=1)
    const [x0, y0, x1, y1] = linearGradientLine([1, 0, 2, 1, 0, 0]);
    const dx = x1 - x0;
    const dy = y1 - y0;
    const d2 = dx * dx + dy * dy;
    const paramAt = (x, y) => ((x - x0) * dx + (y - y0) * dy) / d2;
    assert.ok(Math.abs(paramAt(2, 1) - 0.5) < 1e-9, 'u=0 maps to stop 0.5');
    assert.ok(Math.abs(paramAt(819.2, 0) - 1) < 1e-9, 'u=+819.2 maps to stop 1');
    assert.ok(Math.abs(paramAt(-819.2, 0) - 0) < 1e-9, 'u=-819.2 maps to stop 0');
    // Degenerate singular matrix
    assert.equal(linearGradientLine([0, 0, 0, 0, 5, 5]), null);
  });

  it('paintItems underlays opaque fills in reverse order before fills, skipping translucent and stroked paths', () => {
    const prevPath2D = globalThis.Path2D;
    globalThis.Path2D = class { constructor(d) { this.d = d; } };
    try {
      const ops = [];
      const ctx = {
        fillStyle: '', strokeStyle: '', lineWidth: 0, lineCap: '', lineJoin: '', globalAlpha: 1,
        setTransform() {},
        stroke(p) { ops.push({ op: 'stroke', d: p.d, style: this.strokeStyle, w: this.lineWidth, join: this.lineJoin }); },
        fill(p) { ops.push({ op: 'fill', d: p.d, style: this.fillStyle }); },
      };
      const sources = new Map([['test', {
        shapes: {
          1: {
            p: [
              { d: 'P0', f: [255, 0, 0, 1] },
              { d: 'P1', f: [0, 255, 0, 1] },
              { d: 'P2', f: [255, 255, 255, 0.2] }, // translucent: no underlay
              { d: 'P3', s: { c: [0, 0, 0, 1], w: 2, cap: 'round', join: 'round' } }, // stroked line: no underlay
            ],
          },
        },
        bitmaps: new Map(),
      }]]);
      paintItems(ctx, [{ src: 'test', s: 1, m: [1, 0, 0, 1, 0, 0] }], sources, [3, 0, 0, 3, 0, 0]);
      // Expect: underlay P1, underlay P0 (reverse order, so P0 sits on top of P1 at shared edges), then fills P0, P1, P2, then explicit stroke P3.
      assert.deepEqual(ops.map((o) => `${o.op}:${o.d}`), ['stroke:P1', 'stroke:P0', 'fill:P0', 'fill:P1', 'fill:P2', 'stroke:P3']);
      assert.equal(ops[0].w, SEAM_STROKE_PX / 3);
      assert.equal(ops[0].join, 'round');
      assert.equal(ops[1].style, 'rgba(255,0,0,1.0000)');
      assert.equal(ops[5].w, 2, 'explicit stroke keeps its own width');
    } finally {
      globalThis.Path2D = prevPath2D;
    }
  });
});

describe('#1292 avatar portrait key bump (js/profiles.js)', () => {
  it('bumps avatarKeyOf to a2 so stored a1 portraits redraw on live', () => {
    const lk = 'hair=eightiesBandana|shirt=classic_undershirt';
    const key = avatarKeyOf(lk);
    assert.match(key, /^a2-[0-9a-f]{8}-[0-9a-z]+$/);
    assert.match(key, /^[A-Za-z0-9:._-]{1,64}$/, 'accepted by site Profiles::key');
    const oldKey = `a1-${shortHash(lk)}-${lk.length.toString(36)}`;
    assert.equal(shouldUpload({ held: { key: oldKey }, key, now: 1_800_000_000_000 }), true, 'a1 portrait triggers redraw');
    assert.equal(shouldUpload({ held: { key }, key, now: 1_800_000_000_000 }), false, 'a2 portrait does not re-upload');
  });
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1292 in Chrome: clothing colour pieces have no interior hairlines', { skip: !chromium && 'no Playwright' }, () => {
  it('seals high-seam clothing, blend-group, gradient and near-opaque articles without turning translucent fills opaque', { timeout: 90_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: PUB });
    const chrome = await openBrowser({ label: 'avatar-clothing-seams-1292', waitMs: 30 * 60_000 });
    try {
      const page = await chrome.browser.newPage();
      await page.goto(`http://127.0.0.1:${server.address().port}/assets/avatar/README.md`);
      const res = await page.evaluate(async () => {
        const C = await import('/js/avatar-compositor.js');
        const L = await import('/js/avatar-looks.js');
        const R = await import('/js/avatar-rig.js');
        const catalog = await C.loadCatalog('/assets/avatar/');

        const keep = (items, name) => items.flatMap((it) => {
          if (it.items) { const sub = keep(it.items, name); return sub.length ? [{ ...it, items: sub }] : []; }
          return it.src === name ? [it] : [];
        });
        const paint = (prep, items, sc) => {
          const b = R.drawListBounds(items, prep.shapeOf);
          const pad = 4;
          const c = document.createElement('canvas');
          c.width = Math.ceil((b[2] - b[0]) * sc) + 2 * pad;
          c.height = Math.ceil((b[3] - b[1]) * sc) + 2 * pad;
          const ctx = c.getContext('2d', { willReadFrequently: true });
          C.paintItems(ctx, items, prep.sources, [sc, 0, 0, sc, pad - b[0] * sc, pad - b[1] * sc]);
          return c;
        };
        const seams = (c) => {
          const { width: w, height: h } = c;
          const d = c.getContext('2d').getImageData(0, 0, w, h).data;
          const a = new Uint8Array(w * h);
          for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3];
          const dil = new Uint8Array(w * h);
          for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
            let m = 0;
            for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) m = Math.max(m, a[(y + j) * w + x + i]);
            dil[y * w + x] = m;
          }
          let solid = 0;
          let gaps = 0;
          let bodySolid = 0;
          let bodyGaps = 0;
          let semiPx = 0;
          for (let i = 0; i < w * h; i++) if (a[i] > 20 && a[i] < 220) semiPx++;
          for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
            let m = 255;
            for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) m = Math.min(m, dil[(y + j) * w + x + i]);
            if (m >= 250) {
              solid++;
              const isGap = a[y * w + x] < 230;
              if (isGap) gaps++;
              if (y >= h * 0.45) { bodySolid++; if (isGap) bodyGaps++; }
            }
          }
          return { solid, gaps, pct: solid ? (100 * gaps) / solid : 0, bodyPct: bodySolid ? (100 * bodyGaps) / bodySolid : 0, semiPx };
        };

        const articles = [
          ['skirt', 'Leather_Skirt'],
          ['hat', 'beanies_guy_hat'],
          ['shoes', 'ballet_shoes'],
          ['skirt', 'scottish_kilt'],
          ['pants', 'checker_pants'],
          ['hat', 'tii_mask'],
          ['hat', 'greek_fisher_hat'],
          ['coat', 'Fisherman_vest'],
          ['skirt', 'Tutu'],
        ];
        const byArticle = {};
        for (const [type, name] of articles) {
          const look = L.resolveLook({ outfit: { [type]: name } }, catalog);
          const prep = await C.prepareLook(look, '/assets/avatar/');
          const items = keep(C.drawListFor(prep, 801), name);
          byArticle[`${type}/${name}`] = seams(paint(prep, items, 3));
        }

        // Full default look at 3x and 1x, plus a look wearing Leather_Skirt + ballet_shoes + beanie.
        const defLook = L.resolveLook({}, catalog);
        const defPrep = await C.prepareLook(defLook, '/assets/avatar/');
        const defItems = C.drawListFor(defPrep, 801);
        const comboLook = L.resolveLook({ outfit: { skirt: 'Leather_Skirt', shoes: 'ballet_shoes', hat: 'beanies_guy_hat' } }, catalog);
        const comboPrep = await C.prepareLook(comboLook, '/assets/avatar/');
        const comboItems = C.drawListFor(comboPrep, 801);
        return {
          byArticle,
          default3x: seams(paint(defPrep, defItems, 3)),
          default1x: seams(paint(defPrep, defItems, 1)),
          combo3x: seams(paint(comboPrep, comboItems, 3)),
        };
      });

      // Solid multi-piece articles drop from 3.6%-25.6% down to <= 0.2%.
      for (const k of [
        'skirt/Leather_Skirt', 'hat/beanies_guy_hat', 'skirt/scottish_kilt',
        'pants/checker_pants', 'hat/tii_mask', 'hat/greek_fisher_hat', 'coat/Fisherman_vest',
      ]) {
        const r = res.byArticle[k];
        assert.ok(r.solid > 500, `${k} rendered (${r.solid} solid px)`);
        assert.ok(r.pct <= 0.2, `${k}: ${r.pct.toFixed(2)}% > 0.2% (${r.gaps}/${r.solid})`);
      }
      // ballet_shoes drops from 13.06% to <= 1.0% isolated (its U-shaped ankle opening accounts for ~0.9%) and <= 0.2% on the avatar.
      assert.ok(res.byArticle['shoes/ballet_shoes'].pct <= 1.0, `ballet_shoes isolated: ${res.byArticle['shoes/ballet_shoes'].pct.toFixed(2)}%`);
      assert.ok(res.combo3x.pct <= 0.2, `Leather_Skirt + ballet_shoes + beanie full avatar 3x: ${res.combo3x.pct.toFixed(2)}%`);
      assert.ok(res.default3x.pct <= 0.4, `default look 3x: ${res.default3x.pct.toFixed(2)}%`);
      assert.ok(res.default3x.bodyPct <= 0.1, `default look 3x body/clothes: ${res.default3x.bodyPct.toFixed(2)}%`);
      assert.ok(res.default1x.pct <= 0.8, `default look 1x: ${res.default1x.pct.toFixed(2)}%`);
      assert.ok(res.default1x.bodyPct <= 0.2, `default look 1x body/clothes: ${res.default1x.bodyPct.toFixed(2)}%`);
      // Translucent tulle (Tutu) stays translucent and seam-free.
      assert.ok(res.byArticle['skirt/Tutu'].pct <= 0.2, `Tutu: ${res.byArticle['skirt/Tutu'].pct.toFixed(2)}%`);
      assert.ok(res.byArticle['skirt/Tutu'].semiPx > 1000, `Tutu keeps translucent tulle pixels (${res.byArticle['skirt/Tutu'].semiPx})`);
    } finally {
      await chrome.close();
      server.close();
    }
  });
});
