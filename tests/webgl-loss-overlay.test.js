/**
 * WebGL context loss (v0.94 lane misc1205). Headless Chrome on Intel's Mesa driver (Vulkan and GL ANGLE)
 * lost the game's context about 2 s after a fresh street loaded at 1660 x 891, and never got it back: the
 * Qurazy banner's SVG frames drawn on a GPU 2D canvas took the GPU process down ("SharedContextState
 * context lost via Skia", a restart every 2 s; SwiftShader never lost it). Overlay frames now draw on a
 * CPU-backed canvas (js/overlay-art.js frameContext).
 * The browser part also forces a loss with WEBGL_lose_context and checks the restore (game.js watchGraphicsLoss
 * onRestored, js/graphics-loss.js: bakes dropped and drawn again) brings the world back.
 * Holds the browser lock. Run: node --test tests/webgl-loss-overlay.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let pw = null;
try { await import('../tools/qa/playwright-env.mjs'); pw = await import('playwright'); } catch { /* no Playwright */ }

describe('overlay frames draw on a CPU canvas', () => {
  it('every 2D context in overlay-art.js comes from frameContext (willReadFrequently)', () => {
    const src = readFileSync(join(root, 'public/js/overlay-art.js'), 'utf8');
    assert.match(src, /function frameContext\(canvas\) \{\n\s+return canvas\.getContext\('2d', \{ willReadFrequently: true \}\) \|\| canvas\.getContext\('2d'\);/);
    assert.equal((src.match(/getContext\(/g) || []).length, 2, 'only inside frameContext');
    assert.equal((src.match(/frameContext\(/g) || []).length, 5, 'the helper and its four callers');
  });
});

describe('the WebGL context survives the Qurazy banner and comes back after a loss', { skip: !pw && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { startServer } = await import(join(root, 'tools/qa/serve.mjs'));
    h.server = await startServer({ root: join(root, 'public') });
    h.openBrowser = (await import(join(root, 'tools/qa/browser.mjs'))).openBrowser;
  });
  after(async () => { await h.server?.stop(); });

  it('1660 x 891, a fresh street: not lost while the banner plays; a forced loss restores', { timeout: 300_000 }, async () => {
    const b = await h.openBrowser({ label: 'webgl loss overlay', waitMs: 30 * 60_000 });
    const hard = setTimeout(() => b.close(), 55_000);
    const out = {};
    try {
      const ctx = await b.browser.newContext({ viewport: { width: 1660, height: 891 } });
      const page = await ctx.newPage();
      page.setDefaultTimeout(20000);
      const url = `http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&timedemo=day&streetdemo=GLI32G3NUTD100I&streetx=350`;
      await page.goto(url);
      await page.waitForFunction(() => document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 30_000 });
      const gl = () => page.evaluate(() => {
        const c = document.querySelector('#game-root canvas[role="application"]');
        const g = c.getContext('webgl2') || c.getContext('webgl');
        return { lost: g.isContextLost(), restores: Number(c.dataset.contextRestores || 0), banner: Boolean(document.querySelector('canvas.qurazy-overlay')) };
      });
      // The banner plays for about 10 s; the loss came about 2 s in.
      await page.waitForTimeout(4500);
      out.banner = await gl();
      // Not white: the share of near-white pixels in the world (a lost context draws a white page).
      const white = async () => {
        const png = await page.screenshot({ clip: { x: 0, y: 120, width: 1300, height: 600 } });
        return page.evaluate(async (b64) => {
          const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
          const cv = new OffscreenCanvas(img.width, img.height);
          const g = cv.getContext('2d');
          g.drawImage(img, 0, 0);
          const d = g.getImageData(0, 0, img.width, img.height).data;
          let n = 0;
          let w = 0;
          for (let i = 0; i < d.length; i += 16) { n += 1; if (d[i] > 245 && d[i + 1] > 245 && d[i + 2] > 245) w += 1; }
          return w / n;
        }, png.toString('base64'));
      };
      if (!out.banner.lost) {
        await page.evaluate(() => {
          const c = document.querySelector('#game-root canvas[role="application"]');
          window.__lose = (c.getContext('webgl2') || c.getContext('webgl')).getExtension('WEBGL_lose_context');
          window.__lose.loseContext();
        });
        await page.waitForTimeout(800);
        out.forced = await gl();
        await page.evaluate(() => window.__lose.restoreContext());
        await page.waitForTimeout(2500);
        out.restored = { ...(await gl()), white: await white() };
      }
      await ctx.close();
    } finally { clearTimeout(hard); await b.close(); }
    assert.equal(out.banner?.lost, false, JSON.stringify(out));
    assert.equal(out.forced?.lost, true, JSON.stringify(out));
    assert.equal(out.restored?.lost, false, JSON.stringify(out));
    assert.equal(out.restored?.restores, 1, JSON.stringify(out));
    assert.ok(out.restored.white < 0.2, JSON.stringify(out));
  });
});
