/**
 * #1215 (live v0.104.0, Scribe's Weald GLICFILAMTI11QV at 1912x914, DPR 1.7): a thin yellow line
 * at the bottom right of the street. The street ends at y 1000; under it the view is the ground
 * skirt (the street's bottom band mirrored) over a flat ground fill (street-render groundBelowSpan,
 * behind every layer). The fill started exactly on the bottom edge, where the art's last row and the
 * skirt's first row meet on a fractional device pixel and are both soft, so the sky's bottom colour
 * (Scribe's Weald: FEF40B) showed through along the seam. Now the fill starts GROUND_BELOW_LIFT px
 * above the bottom, behind the art: the seam shows ground.
 * Browser part: holds the browser lock (one Chrome). Set GRODDLE_SHOTS=<dir> for a screenshot.
 * Run: node --test tests/ground-seam-1215.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GROUND_BELOW_LIFT, groundBelowSpan } from '../public/js/street-render.js?v=cdbe8ea1';

const PUB = join(import.meta.dirname, '..', 'public');

describe('#1215 the ground fill starts under the street bottom seam', () => {
  it('groundBelowSpan(lift) starts lift px above the bottom, never above the view', () => {
    assert.ok(GROUND_BELOW_LIFT >= 2 && GROUND_BELOW_LIFT <= 8, `lift ${GROUND_BELOW_LIFT}`);
    assert.deepEqual(groundBelowSpan(1000, 400, 700, 4), { y: 996, h: 104 });
    assert.deepEqual(groundBelowSpan(1000, 998, 50, 4), { y: 998, h: 50 }, 'clipped to the view top');
    assert.equal(groundBelowSpan(1000, 200, 700, 4), null, 'a view ending above the seam band');
    assert.deepEqual(groundBelowSpan(1000, 400, 597, 4), { y: 996, h: 1 });
    // Without a lift: as before (g1167-sky-gradient-layer.test.js).
    assert.deepEqual(groundBelowSpan(1000, 400, 700), { y: 1000, h: 100 });
  });

  it('the game street view places its ground fill with the lift', () => {
    const src = readFileSync(join(PUB, 'js/street-render.js'), 'utf8');
    assert.match(src, /groundBelowSpan\(sourceH, camY, skyH, GROUND_BELOW_LIFT\)/);
  });
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1215 in the browser: no sky along the street bottom seam', { skip: !chromium && 'no Playwright' }, () => {
  it("Scribe's Weald's right end at 1912x914, DPR 1.7: the sky shows nowhere on the y 1000 seam", { timeout: 90_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: PUB });
    const chrome = await openBrowser({ label: 'ground-seam-1215', waitMs: 30 * 60_000 });
    const dpr = 1.7;
    try {
      const ctx = await chrome.browser.newContext({ viewport: { width: 1912, height: 914 }, deviceScaleFactor: dpr });
      await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
      // Reach the street view (bgLayer) to paint the sky magenta: any sky showing is then plain to see.
      await ctx.route(/\/game\.js(\?|$)/, async (route) => {
        const r = await route.fetch();
        const body = (await r.text()).replace('window.groddleQA = qaHandlesAllowed()', 'globalThis.__seamBg = () => bgLayer; window.groddleQA = qaHandlesAllowed()');
        await route.fulfill({ response: r, body });
      });
      const page = await ctx.newPage();
      await page.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&seasonnotice=off&timedemo=day&streetdemo=GLICFILAMTI11QV&streetx=2440&streety=960`);
      await page.waitForFunction(() => window.groddleQA?.snapshot?.()?.street && globalThis.__seamBg?.()?.placeSky, null, { timeout: 40_000 });
      await page.waitForTimeout(3500);
      const cam = await page.evaluate(() => {
        const c = window.groddleQA.cameraFrame();
        return { camY: c.camY, viewW: c.viewW };
      });
      const scale = 1912 / cam.viewW;
      const seamCss = (1000 - cam.camY) * scale;
      assert.ok(seamCss > 20 && seamCss < 900, `the seam is off screen (css y ${seamCss})`);
      if (process.env.GRODDLE_SHOTS) await page.screenshot({ path: join(process.env.GRODDLE_SHOTS, 'ground-seam-1215.png') });
      // The sky's base, cap and gradient in magenta (and kept so: no clock look repaints them).
      await page.evaluate(() => {
        const root = globalThis.__seamBg();
        root.setSkyLook = () => false;
        const sky = root.children.find((c) => c.label === 'street-sky');
        for (const k of sky.children) if (k.label !== 'ground-below') k.tint = 0xff00ff;
      });
      await page.waitForTimeout(500);
      // The band 6 css px either side of the seam, left of the pack's right end (the pack row sits
      // over the bottom middle; the line was at the bottom right).
      const clip = { x: 1100, y: Math.round(seamCss) - 6, width: 800, height: 12 };
      const png = await page.screenshot({ clip });
      const counts = await page.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let sky = 0;
        for (let i = 0; i < d.length; i += 4) {
          // The sky tinted magenta: its base magenta, its yellow gradient red. Either has red far
          // over green; the ground's greens and browns never do (at most 22 here).
          if (d[i] - d[i + 1] > 60) sky += 1;
        }
        return { sky, px: d.length / 4 };
      }, png.toString('base64'));
      if (process.env.GRODDLE_SHOTS) await page.screenshot({ path: join(process.env.GRODDLE_SHOTS, 'ground-seam-1215-magenta-band.png'), clip: { ...clip, y: clip.y - 30, height: 72 } });
      assert.equal(counts.sky, 0, `${counts.sky} of ${counts.px} device px along the seam show the sky`);
      await ctx.close();
    } finally {
      await chrome.close();
      await server.stop();
    }
  });
});
