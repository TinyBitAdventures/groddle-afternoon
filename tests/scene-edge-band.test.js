/**
 * SCENE EDGE (root R34, one view; the room follow-up to the street ground band): past a feature
 * scene's right end, around the floating Social drawer, #875 had a flipped copy of the room's end
 * drawn (game.js buildSceneEdgeMirror), so Bureaucratic Hall's filing cabinets stood twice, side by
 * side. Glitch never showed past a location's end (TSMainView.as loc_vp_w). Now one column of the
 * room's own picture just inside its end is drawn on across the strip, with the room's objects at
 * that column left out (street-render sceneEdgeObjects): the wall and floor carry on, nothing stands
 * twice, and nothing is left for the clear colour (#875's light blue) to show through.
 * Screens: #875's 1440 x 727 and 1000 x 650 at DPR 2, the drawer open, in the three halls.
 * Run: node --test tests/scene-edge-band.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sceneEdgeObjects } from '../public/js/street-render.js?v=6602d02a';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('scene edge: the objects left out of the band', () => {
  it('leaves out what crosses the column without running across the room\'s end, keeps the wall and floor', () => {
    const wall = { x0: 0, x1: 2212 };
    const counter = { x0: 300, x1: 2380 };
    const cabinet = { x0: 2150, x1: 2240 };
    const lamp = { x0: 1800, x1: 1900 };
    assert.deepEqual(sceneEdgeObjects([wall, counter, cabinet, lamp], 2209, 1784, 2212), [cabinet]);
    assert.deepEqual(sceneEdgeObjects([], 2209, 1784, 2212), []);
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const HALLS = ['LIF101O8CDQ1AMU', 'LDOCV86VHCD245F', 'LIF2E3LVGK82J7Q'];
const SCREENS = [
  { label: '1440x727', viewport: { width: 1440, height: 727 }, deviceScaleFactor: 1 },
  { label: '1000x650@2', viewport: { width: 1000, height: 650 }, deviceScaleFactor: 2 },
];

/** At a hall's right end with the drawer open: how much the picture past the end changes along each row. */
async function pastTheEnd(browser, base, hall, screen) {
  const ctx = await browser.newContext({ viewport: screen.viewport, deviceScaleFactor: screen.deviceScaleFactor });
  try {
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-social-drawer', 'open'); } catch { /* private */ } });
    const tab = await ctx.newPage();
    await tab.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&halldemo=${hall}`);
    await tab.waitForFunction(() => /band|@/.test(document.querySelector('canvas')?.dataset.sceneEdgeMirror || '') || document.querySelector('canvas')?.dataset.hallScene, null, { timeout: 60_000 });
    await tab.waitForTimeout(1500);
    await tab.keyboard.down('d');
    await tab.waitForFunction(() => {
      const f = window.groddleQA?.cameraFrame?.();
      return Boolean(document.querySelector('canvas')?.dataset.sceneEdgeMirror) && f && f.camX > 1000 && f.rest?.x;
    }, null, { timeout: 30_000 }).catch(() => {});
    await tab.waitForTimeout(4000);
    await tab.keyboard.up('d');
    await tab.waitForTimeout(1500);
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
    return await tab.evaluate(async (png) => {
      const f = window.groddleQA.cameraFrame();
      const canvas = document.querySelector('canvas');
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio;
      const scale = rect.width / f.viewW;
      const end = 2212;
      const img = new Image();
      img.src = `data:image/png;base64,${png}`;
      await img.decode();
      const cv = new OffscreenCanvas(img.width, img.height);
      const g = cv.getContext('2d');
      g.drawImage(img, 0, 0);
      const { data, width, height } = g.getImageData(0, 0, img.width, img.height);
      // Past the counter's own overhang (its deco runs 170 px on): the strip the band alone fills.
      const x0 = Math.round((rect.left + (end + 175 - f.camX) * scale) * dpr);
      const x1 = Math.min(width - 2, Math.round((rect.left + (end + 235 - f.camX) * scale) * dpr));
      const y0 = Math.round(rect.top * dpr);
      const y1 = Math.min(height, Math.round(rect.bottom * dpr));
      // Rows whose colour changes along them (a cabinet's edge, a drawer, a handle): a band has none.
      // W260: but the office's grey partitions carry on there (bureaucratic-hall.js HALL_OFFICE.pastEnd): their rows are
      // counted apart, one light edge every 57 px and no cabinet's drawers.
      const wallTop = Math.round((rect.top + (f.worldY + 330) * scale) * dpr);
      const wallFoot = Math.round((rect.top + (f.worldY + 545) * scale) * dpr);
      let rows = 0;
      let busy = 0;
      let grey = 0;
      let wall = 0;
      for (let y = y0; y < y1; y++) {
        if (y >= wallTop && y < wallFoot) {
          for (let x = x0; x < x1; x++) {
            const i = (y * width + x) * 4;
            wall++;
            // The partitions are a cool grey; the cabinets and the back wall are brown (more red than blue).
            if (data[i + 2] >= data[i] - 4) grey++;
          }
          continue;
        }
        let sum = 0;
        for (let x = x0; x < x1; x++) {
          const i = (y * width + x) * 4;
          const j = i + 4;
          sum += Math.abs(data[i] - data[j]) + Math.abs(data[i + 1] - data[j + 1]) + Math.abs(data[i + 2] - data[j + 2]);
        }
        rows++;
        if (sum / Math.max(1, x1 - x0) > 6) busy++;
      }
      return { mirror: canvas.dataset.sceneEdgeMirror || '', camX: f.camX, x0, x1, rows, busy, grey: grey / Math.max(1, wall) };
    }, png);
  } finally {
    await ctx.close();
  }
}

describe('scene edge in the game: the three Bureaucratic Halls, drawer open', { skip: !chromium && 'no playwright' }, () => {
  it('past the hall\'s end the wall and floor carry on, no cabinet stands twice', { timeout: 900_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    const seen = [];
    try {
      for (const screen of SCREENS) {
        for (const hall of screen.label === '1440x727' ? HALLS : HALLS.slice(0, 1)) {
          // One hall at a time, so the shared browser lock is held under a minute.
          const chrome = await openBrowser({ label: 'scene edge band', waitMs: 600_000 });
          try {
            seen.push({ hall, screen: screen.label, ...(await pastTheEnd(chrome.browser, base, hall, screen)) });
          } finally {
            await chrome.close();
          }
        }
      }
    } finally {
      await server.stop();
    }
    for (const s of seen) {
      assert.ok(s.x1 - s.x0 > 20, `the strip past the end is on screen: ${JSON.stringify(s)}`);
      // A band changes nothing along a row; a flipped copy of the end has cabinets, drawers and handles.
      assert.ok(s.rows > 100 && s.busy <= s.rows * 0.01, `past the end: ${JSON.stringify(seen)}`);
      assert.ok(s.grey > 0.5, `the partitions carry on, not cabinets: ${JSON.stringify(seen)}`);
    }
  });
});
