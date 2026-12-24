/**
 * STREET END GAP (Austin 2026-12-18, live, screenshot): on Sabudana Drama (GHV2SQS7ENA25BL, Aranna),
 * at the street's right end by the Visiting Stone, 1000 x 650 with the Social drawer open, a yellow
 * patch at bush height just left of the drawer: the street's sky gradient (bottom FFE44A) bare.
 * Cause: EDGE REACH (street-render parallaxSlideWidth) slides the far layers slower near the right
 * end so they meet the view's edge past the street's end; there the middleground's last bushes are
 * low, and the far woods that Glitch's slide had standing behind them had moved on. The edge reach
 * caps (js/edge-reach-caps.js) were measured at 1920 px and wider only (the reserve is a third of a
 * 1000 px view) and never counted sky over the walk line's horizon. Fix (REACH BACKING): each far
 * layer the reach moves is drawn again, behind every layer, where Glitch's slide puts it, in the
 * walk's band, so the sky shows only where Glitch's slide showed it. #1601: ground pieces only (the
 * bushes here), never a tree, rock or cloud (tests/reach-backing-doubles-1601.test.js).
 * Run: node --test tests/street-end-gap-sabudana.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as R from '../public/js/street-render.js?v=d7359767';
import { platformsScreen } from '../public/js/street-model.js?v=4ded635c';

let chromium = null;
try {
  ({ chromium } = await import('playwright'));
} catch { /* no playwright */ }

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const STREETS = join(root, 'public', 'assets', 'streets');
const SABUDANA = 'GHV2SQS7ENA25BL';
const readStreet = (tsid) => JSON.parse(readFileSync(join(STREETS, `${tsid}.json`), 'utf8'));
const geo = (street) => {
  const W = street.bounds.r - street.bounds.l;
  const H = street.bounds.b - street.bounds.t;
  return { W, H, ground: R.edgeMirrorGroundY(platformsScreen(street), 'right', H) };
};
/** A layer's decos as the backing reads them (street-render layerPieces, unrotated here). */
const pieces = (l) => (l.decos || []).map((d) => ({ x0: d.x - d.w / 2, x1: d.x + d.w / 2, y0: d.y - d.h, y1: d.y, sprite: d.sprite, w: d.w, h: d.h }));
/** Austin's screen: a 1000 px view, the open drawer's reserve (game.js syncCameraSafeArea). */
const VIEW = 1000;
const RESERVE = 322;
const SHARE = 0.42;

describe('street end gap: the reach backing (pure)', () => {
  const street = readStreet(SABUDANA);
  const { W, H, ground } = geo(street);
  const far = street.layers.filter((l) => l.id !== 'middleground' && l.z < 0);

  it('backs the far layers Sabudana Drama\'s reach moves, their ground over the band where the patch showed', () => {
    assert.equal(typeof R.reachBackingRegion, 'function', 'no reach backing (before the fix)');
    assert.equal(far.length, 4);
    const camX = W - VIEW + RESERVE;
    // The far woods (z -1): the bushes Glitch's slide showed behind the middleground's last ones.
    const woods = R.reachBackingRegion({ layerW: far[0].w, layerH: far[0].h, far: true, streetW: W, sourceH: H, vpW: VIEW, maxInset: VIEW * SHARE, groundY: ground, boxes: pieces(far[0]) });
    const at0 = (x) => x - camX + (camX / (W - VIEW)) * (far[0].w - VIEW);
    const line0 = ground + far[0].h - H;
    assert.ok(woods.items.some((b) => /bush/.test(b.sprite) && b.x0 <= at0(5882) && b.x1 >= at0(5998) && b.y0 <= line0 - 120 && b.y1 >= line0 - 90), JSON.stringify(woods.items.map((b) => b.sprite)));
    for (const l of far) {
      const g = R.reachBackingRegion({ layerW: l.w, layerH: l.h, far: true, streetW: W, sourceH: H, vpW: VIEW, maxInset: VIEW * SHARE, groundY: ground, boxes: pieces(l) });
      // The back hills (z -3) hold no ground piece there: no backing.
      if (l.id === 'T_1309388549234') {
        assert.equal(g, null);
        continue;
      }
      assert.ok(g, l.id);
      // The patch: street x 5882 to 5998, 90 to 120 px over the walk line, at the furthest camera.
      // Glitch's slide shows the layer's columns there from x0 on, and the band reaches that high.
      const at = (x) => x - camX + (camX / (W - VIEW)) * (l.w - VIEW);
      assert.ok(g.x0 <= at(5882) && g.x1 >= Math.min(l.w, at(5998)), `${l.id} ${JSON.stringify(g)}`);
      assert.equal(g.x1, l.w);
      assert.ok(g.items.length && g.items.every((b) => R.reachBackingGround(b, ground + l.h - H)), l.id);
      // The shift: Glitch's place less the reached one, 0 where they agree.
      const layer = { w: l.w, h: l.h, far: true };
      const shift = R.reachBackingShift(layer, camX, VIEW, W, RESERVE);
      const glitch = R.parallaxLayerOffset(layer, camX, 0, VIEW, 408, W, H, NaN, 0).x;
      const reached = R.parallaxLayerOffset(layer, camX, 0, VIEW, 408, W, H, NaN, RESERVE).x;
      assert.ok(Math.abs(shift - (glitch - reached)) < 1e-6);
      assert.ok(shift < -100, `${l.id}: the reach moved it ${shift}`);
      assert.equal(R.reachBackingShift(layer, 2500, VIEW, W, RESERVE), 0, 'mid-street both slides agree');
      assert.equal(R.reachBackingShift(layer, camX, VIEW, W, 0), 0, 'no reserve, no reach');
    }
  });

  it('backs nothing the reach never moves: the walking layers, a capped layer, no reserve, a narrow street', () => {
    const mg = street.layers.find((l) => l.id === 'middleground');
    const args = (l, more = {}) => ({ layerW: l.w, layerH: l.h, far: true, streetW: W, sourceH: H, vpW: VIEW, maxInset: VIEW * SHARE, groundY: ground, boxes: pieces(l), ...more });
    assert.equal(R.reachBackingRegion(args(mg)), null, 'the street\'s width');
    assert.equal(R.reachBackingRegion(args(far[0], { far: false })), null, 'in front of the middleground');
    assert.equal(R.reachBackingRegion(args(far[0], { reachCap: 0 })), null, 'capped to Glitch\'s slide');
    assert.equal(R.reachBackingRegion(args(far[0], { maxInset: 0 })), null, 'Classic: no reserve');
    assert.equal(R.reachBackingRegion(args(far[0], { streetW: 900 })), null, 'narrower than the view');
    assert.equal(R.reachBackingRegion(args(far[0], { boxes: [] })), null, 'no art');
    // The sky high up stays the layer's own: each piece whole under the band's top, none cut.
    const g = R.reachBackingRegion(args(far[0]));
    assert.ok(g.y0 >= ground + far[0].h - H - R.REACH_BACKING_UP, JSON.stringify(g.y0));
    assert.equal(g.y0, Math.floor(Math.min(...g.items.map((b) => b.y0))));
  });

  it('fits every street\'s right end at 1000 and 1920 px: within the budget, no texture side over 4096', () => {
    let streets = 0;
    let backed = 0;
    for (const file of Object.keys(JSON.parse(readFileSync(join(STREETS, 'index.json'), 'utf8')).streets)) {
      if (!existsSync(join(STREETS, `${file}.json`))) continue;
      const s = readStreet(file);
      const G = geo(s);
      streets++;
      for (const view of [VIEW, 1920]) {
        const regions = (s.layers || [])
          .filter((l) => l.id !== 'middleground' && Number(l.z) < 0)
          .map((l) => R.reachBackingRegion({ layerW: l.w, layerH: l.h, far: true, streetW: G.W, sourceH: G.H, vpW: view, maxInset: view * SHARE, groundY: G.ground, boxes: pieces(l) }))
          .filter(Boolean);
        if (!regions.length) continue;
        backed++;
        const res = R.reachBackingResolution(regions, 2);
        const bytes = regions.reduce((n, g) => n + R.wholeTexels(g.x1 - g.x0, res) * R.wholeTexels(g.y1 - g.y0, res) * 4, 0);
        assert.ok(res >= 0.25, `${file} at ${view}: resolution ${res}`);
        assert.ok(res <= 0.26 || bytes <= R.REACH_BACKING_BYTES * 1.01, `${file} at ${view}: ${bytes} bytes`);
        for (const g of regions) assert.ok((g.x1 - g.x0) * res <= 4096 && (g.y1 - g.y0) * res <= 4096, `${file}: ${JSON.stringify(g)} at ${res}`);
      }
    }
    assert.ok(streets > 1000 && backed > 500, `${streets} streets, ${backed} backed`);
  });
});

describe('street end gap in the game (Sabudana Drama, 1000 x 650 at DPR 2, drawer open)', { skip: !chromium && 'no playwright' }, () => {
  it('shows no sky gradient at bush height by the right end', { timeout: 900_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    const { W, ground } = geo(readStreet(SABUDANA));
    let seen;
    try {
      const chrome = await openBrowser({ label: 'street end gap', waitMs: 600_000 });
      try {
        const ctx = await chrome.browser.newContext({ viewport: { width: 1000, height: 650 }, deviceScaleFactor: 2 });
        await ctx.addInitScript(() => {
          try { localStorage.setItem('groddle-social-drawer', 'open'); } catch { /* private */ }
          // The Pixi app, so the sky can be drawn alone (as tools/edge-sweep/holes.mjs does).
          const grab = () => {
            const P = window.PIXI;
            if (!P?.Application || P.gapGrab) return Boolean(P?.gapGrab);
            P.gapGrab = true;
            const i0 = P.Application.prototype.init;
            P.Application.prototype.init = async function gapInit(...a) {
              window.gapApp = this;
              return i0.apply(this, a);
            };
            return true;
          };
          if (!grab()) {
            const t = setInterval(() => { if (grab()) clearInterval(t); }, 5);
          }
        });
        const tab = await ctx.newPage();
        await tab.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&timedemo=day&streetdemo=${SABUDANA}&streetx=5750&streety=${Math.round(ground - 20)}`);
        await tab.waitForFunction((W) => {
          const s = window.groddleQA?.edgeMirrors?.();
          const f = window.groddleQA?.cameraFrame?.();
          return s && s.builds >= 1 && f?.rest?.x && f?.rest?.y && f.camX > W - f.viewW + 100 && document.getElementById('overlay')?.classList.contains('hidden');
        }, W, { timeout: 60_000 });
        await tab.waitForTimeout(2500);
        // The page over the canvas hidden (it changes no layout), so the view under it is read too.
        await tab.evaluate(() => {
          const c = document.querySelector('canvas');
          for (const el of document.body.querySelectorAll('*')) {
            if (el === c || el.contains(c)) continue;
            if (el.parentElement && (el.parentElement === document.body || el.parentElement.contains(c))) el.style.opacity = '0';
          }
        });
        await tab.waitForTimeout(300);
        const drawn = (await tab.screenshot()).toString('base64');
        // The sky alone: every other piece of the stage not rendered.
        await tab.evaluate(() => {
          const keep = new Set();
          const walk = (c, fn) => { for (const k of c.children || []) if (fn(k) !== false) walk(k, fn); };
          walk(window.gapApp.stage, (c) => { if (c.label === 'street-sky') for (let p = c; p; p = p.parent) keep.add(p); });
          walk(window.gapApp.stage, (k) => {
            if (k.label === 'street-sky') return false;
            if (keep.has(k)) return true;
            k.renderable = false;
            return false;
          });
        });
        await tab.waitForTimeout(300);
        const sky = (await tab.screenshot()).toString('base64');
        seen = await tab.evaluate(async ({ drawn, sky, W, ground }) => {
          const load = async (s) => {
            const im = new Image();
            im.src = `data:image/png;base64,${s}`;
            await im.decode();
            const cv = new OffscreenCanvas(im.width, im.height);
            const g = cv.getContext('2d');
            g.drawImage(im, 0, 0);
            return g.getImageData(0, 0, im.width, im.height);
          };
          const a = await load(drawn);
          const b = await load(sky);
          const f = window.groddleQA.cameraFrame();
          const rect = document.querySelector('canvas').getBoundingClientRect();
          const scale = rect.width / f.viewW;
          const dpr = window.devicePixelRatio;
          const toX = (x) => Math.round((rect.left + (x - f.camX) * scale) * dpr);
          const toY = (y) => Math.round((rect.top + (y - f.camY) * scale) * dpr);
          // The last 400 px of the street and as far past its end, from 200 px over the walk line to it.
          const x0 = Math.max(0, toX(W - 400));
          const x1 = Math.min(a.width - 1, toX(W + 400));
          const y0 = Math.max(0, toY(ground - 200));
          const y1 = Math.min(a.height - 1, toY(ground));
          let n = 0;
          let bare = 0;
          for (let y = y0; y < y1; y += 2) {
            for (let x = x0; x < x1; x += 2) {
              const i = (y * a.width + x) * 4;
              n++;
              if (Math.abs(a.data[i] - b.data[i]) <= 6 && Math.abs(a.data[i + 1] - b.data[i + 1]) <= 6 && Math.abs(a.data[i + 2] - b.data[i + 2]) <= 6) bare++;
            }
          }
          // World px squared: each sample stands for 2 x 2 device px.
          return { camX: f.camX, n, bare, area: Math.round((bare * 4) / (scale * scale * dpr * dpr)), backing: window.groddleQA.edgeMirrors().backing };
        }, { drawn, sky, W, ground });
        await ctx.close();
      } finally {
        await chrome.close();
      }
    } finally {
      await server.stop();
    }
    const info = JSON.stringify(seen);
    assert.ok(seen.n > 10000, info);
    // Before: about 2400 world px squared of the yellow sky bottom showed over the last bushes.
    assert.ok(seen.area < 200, `sky bare at bush height by the end: ${info}`);
  });
});
