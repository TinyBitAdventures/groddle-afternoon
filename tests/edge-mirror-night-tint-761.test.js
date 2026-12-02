/**
 * #761: at night the edge mirror past a street's right end was tinted twice. renderEdgeStrip
 * (street-render.js) rendered the layer into the strip's texture with the layer's sky-clock tint
 * on it (Pixi 8 containers pass their tint to their children), then the mirror's view took the same
 * tint (setSkyLook tints every `edgeOf` view): the far layers' reflections came out about tint^2,
 * darker boxes at the far right of Nila Nila, one per layer. The bake is now untinted and the view
 * alone carries the tint, following the clock with its layer.
 * EDGE REACH (root R34, 2026-12-02): the far layers now slide over the reachable width
 * (street-render parallaxSlideWidth) and carry on past the end in their own art, so Nila Nila's
 * far layers draw no strip there at all: nothing past the end is tinted but once. The bake staying
 * untinted is held by tests/edge-mirror.test.js (#761, a strip of a layer that still has one).
 * Player's screen: desktop 1446x719 at 1.3. Serves this checkout's public/ (tools/qa/serve.mjs).
 * Run: node --test tests/edge-mirror-night-tint-761.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }
const NILA_NILA = 'GHFL2SL1R0J2655';

async function rightEndSeams(browser, BASE, time) {
  const ctx = await browser.newContext({ viewport: { width: 1446, height: 719 }, deviceScaleFactor: 1.3 });
  try {
    const tab = await ctx.newPage();
    await tab.goto(`${BASE}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&timedemo=${time}&streetdemo=${NILA_NILA}&streetx=99999`);
    await tab.waitForFunction(() => {
      const s = window.groddleQA?.edgeMirrors?.();
      return s && s.builds >= 1 && document.getElementById('overlay')?.classList.contains('hidden');
    }, null, { timeout: 40_000 });
    await tab.waitForTimeout(2500);
    // Only the canvas: hide the drawer, toasts and HUD over it.
    await tab.evaluate(() => {
      const c = document.querySelector('canvas');
      for (const el of document.body.querySelectorAll('*')) {
        if (el === c || el.contains(c)) continue;
        if (el.parentElement && (el.parentElement === document.body || el.parentElement.contains(c))) el.style.visibility = 'hidden';
      }
    });
    await tab.waitForTimeout(300);
    // What is past the right end: the layers drawing a strip there, and the camera.
    return await tab.evaluate(() => {
      const f = window.groddleQA.cameraFrame();
      return { strips: window.groddleQA.edgeMirrors().strips.filter((st) => st.side === 'right').map((st) => st.layer), camX: f.camX, viewW: f.viewW };
    });
  } finally {
    await ctx.close();
  }
}

describe('#761: the edge mirror carries the sky-clock tint once', { skip: !chromium && 'no playwright' }, () => {
  it('Nila Nila\'s far layers carry on past its right end in their own art, no strip to tint twice, at night and by day', { timeout: 700_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    let seen;
    try {
      const chrome = await openBrowser({ label: '#761 edge mirror tint', waitMs: 600_000 });
      try {
        seen = { night: await rightEndSeams(chrome.browser, base, 'night'), day: await rightEndSeams(chrome.browser, base, 'day') };
      } finally {
        await chrome.close();
      }
    } finally {
      await server.stop();
    }
    const street = JSON.parse(readFileSync(join(root, 'public', 'assets', 'streets', `${NILA_NILA}.json`), 'utf8'));
    const W = street.bounds.r - street.bounds.l;
    const mi = street.layers.findIndex((l) => l.id === 'middleground');
    const middleZ = street.layers[mi].z ?? mi;
    const far = street.layers.filter((l, i) => l.id !== 'middleground' && (l.z ?? i) < middleZ && l.w > 0 && l.w < W).map((l) => l.id);
    assert.ok(far.length >= 2, `Nila Nila's far layers: ${far}`);
    for (const [time, at] of Object.entries(seen)) {
      assert.ok(at.camX > W - at.viewW, `${time}: the camera at the right end, past the end (${JSON.stringify(at)})`);
      for (const id of far) assert.ok(!at.strips.includes(id), `${time}: ${id} draws a strip past the end (${JSON.stringify(seen)})`);
    }
  });
});
