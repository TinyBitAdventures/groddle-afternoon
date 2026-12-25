/**
 * #1565 (live, 1895 x 837, Social drawer open): "edge of this street weird?" at Hell Bar
 * (GA5FPUNAI7P2NVF, Naraka). The camera keeps a street's right end left of the drawer, so the world
 * past the end shows beside it. The bar's room is drawn by features/hell-bar-feature.js from
 * js/hell-bar.js hellBarArt (not as street layers, so the edge mirrors never see it): its wall rocks
 * ran on 200 px past the end with the right end's shadow stopping 40 px past it (a dark band, then
 * lit rock), and past that only the street's own sky gradient showed. The right end is lost in the
 * dark (video shQ_KY3Pwxo, the Snaps), so the dark wall, its shadow, the ceiling and the floor now
 * run on HELL_BAR_DARK_RUN (800) px past the end.
 * Run: node --test tests/hell-bar-right-end-1565.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLOOR_Y, HELL_BAR_BOUNDS, HELL_BAR_TSID, hellBarArt } from '../public/js/hell-bar.js?v=0c8175db';

let chromium = null;
try {
  ({ chromium } = await import('playwright'));
} catch { /* no playwright */ }

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { r: R, t: T, b: B } = HELL_BAR_BOUNDS;
/** How far past the right end the dark must run (the widest drawer reserve, 0.42 of a 1920 px view, with room). */
const RUN = 800;

describe('Hell Bar #1565: the right end runs on into the dark (pure)', () => {
  const art = hellBarArt();
  const fills = art.filter((a) => a.fill != null);

  it('the wall\'s mortar, the right end\'s shadow and the ceiling run 800 px past the end, top to bottom', () => {
    const solid = fills.filter((a) => (a.alpha ?? 1) >= 0.9 && a.x1 <= R && a.x2 >= R + RUN && a.y1 <= T && a.y2 >= B);
    assert.ok(solid.some((a) => a.z === -100), `the mortar: ${JSON.stringify(fills.filter((a) => a.z === -100))}`);
    // The shadow over the rocks there, at the end's darkest.
    assert.ok(solid.some((a) => a.z === -62), `the right end's shadow: ${JSON.stringify(fills.filter((a) => a.z === -62 && a.x2 > R))}`);
    const ceiling = fills.find((a) => a.z === -61);
    assert.ok(ceiling.x2 >= R + RUN, JSON.stringify(ceiling));
  });

  it('no wall rock past the end stands outside the shadow', () => {
    const shadowEnd = Math.max(...fills.filter((a) => a.z === -62 && (a.alpha ?? 1) >= 0.9).map((a) => a.x2));
    const rocks = art.filter((a) => /^wall_rock/.test(a.name));
    for (const rock of rocks) assert.ok(rock.x + rock.w / 2 <= shadowEnd, `${rock.name} at ${rock.x}`);
  });

  it('the floor runs on with the wall, so its edge is never a hard line beside the drawer', () => {
    const floors = fills.filter((a) => a.z === -57.5 || a.z === -56);
    assert.equal(floors.length, 2);
    for (const f of floors) assert.ok(f.x2 >= R + RUN && f.y1 <= FLOOR_Y + 70, JSON.stringify(f));
    const planks = art.filter((a) => a.name === 'room_background3a_floor');
    assert.ok(planks.some((a) => a.x + a.w / 2 >= R + RUN), JSON.stringify(planks));
    // And dark over it past the end (the wall's own shadow is behind the floor).
    const shade = fills.filter((a) => a.z > -57 && a.z < -52 && a.fill === 0x020000);
    assert.ok(shade.some((a) => a.x1 <= R + 120 && a.x2 >= R + RUN && (a.alpha ?? 1) >= 0.9), JSON.stringify(shade));
  });
});

describe('Hell Bar #1565 in the game (1895 x 837, drawer open, at the right end)', { skip: !chromium && 'no playwright' }, () => {
  it('shows none of the street\'s sky gradient past the room\'s right end', { timeout: 900_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    let seen;
    try {
      const chrome = await openBrowser({ label: 'hell bar right end 1565', waitMs: 600_000 });
      try {
        const ctx = await chrome.browser.newContext({ viewport: { width: 1895, height: 837 }, deviceScaleFactor: 1 });
        await ctx.addInitScript(() => {
          try { localStorage.setItem('groddle-social-drawer', 'open'); } catch { /* private */ }
          // The Pixi app, so the sky can be drawn alone (as tools/edge-sweep/holes.mjs does).
          const grab = () => {
            const P = window.PIXI;
            if (!P?.Application || P.hbGrab) return Boolean(P?.hbGrab);
            P.hbGrab = true;
            const i0 = P.Application.prototype.init;
            P.Application.prototype.init = async function hbInit(...a) {
              window.hbApp = this;
              return i0.apply(this, a);
            };
            return true;
          };
          if (!grab()) {
            const t = setInterval(() => { if (grab()) clearInterval(t); }, 5);
          }
        });
        const tab = await ctx.newPage();
        await tab.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&timedemo=day&streetdemo=${HELL_BAR_TSID}&streetx=${R - 30}`);
        await tab.waitForFunction((R) => {
          const f = window.groddleQA?.cameraFrame?.();
          return f?.rest?.x && f?.rest?.y && f.camX + f.viewW > R + 100 && document.getElementById('overlay')?.classList.contains('hidden');
        }, R, { timeout: 60_000 });
        await tab.waitForTimeout(2500);
        // The page over the canvas hidden (no layout change); the drawer's rect left out of the count.
        const box = await tab.evaluate(() => {
          const d = document.querySelector('.social-drawer');
          const r = d && d.offsetParent !== null ? d.getBoundingClientRect() : null;
          const c = document.querySelector('canvas');
          for (const el of document.body.querySelectorAll('*')) {
            if (el === c || el.contains(c)) continue;
            if (el.parentElement && (el.parentElement === document.body || el.parentElement.contains(c))) {
              el.style.transition = 'none';
              el.style.opacity = '0';
            }
          }
          return r && r.width > 0 ? { x0: r.left, x1: r.right, y0: r.top, y1: r.bottom } : null;
        });
        // The sky gradient not rendered and the canvas cleared to magenta, so the street's own gradient
        // (near black here, as dark as the room's shadow) is told from the art: magenta is bare.
        await tab.evaluate(() => {
          const walk = (c, fn) => { for (const k of c.children || []) if (fn(k) !== false) walk(k, fn); };
          walk(window.hbApp.stage, (k) => {
            if (k.label === 'street-sky') {
              k.renderable = false;
              return false;
            }
            return true;
          });
          window.hbApp.renderer.background.color = 0xff00ff;
        });
        await tab.waitForTimeout(400);
        const drawn = (await tab.screenshot()).toString('base64');
        seen = await tab.evaluate(async ({ drawn, R, box }) => {
          const im = new Image();
          im.src = `data:image/png;base64,${drawn}`;
          await im.decode();
          const cv = new OffscreenCanvas(im.width, im.height);
          const g = cv.getContext('2d');
          g.drawImage(im, 0, 0);
          const a = g.getImageData(0, 0, im.width, im.height);
          const f = window.groddleQA.cameraFrame();
          const rect = document.querySelector('canvas').getBoundingClientRect();
          const scale = rect.width / f.viewW;
          // Past the room's right end, the whole canvas height, less the drawer.
          const x0 = Math.max(0, Math.round(rect.left + (R - f.camX) * scale));
          const x1 = Math.min(a.width, Math.round(rect.right));
          const y0 = Math.max(0, Math.round(rect.top));
          const y1 = Math.min(a.height, Math.round(rect.bottom));
          let n = 0;
          let bare = 0;
          for (let y = y0; y < y1; y += 2) {
            for (let x = x0; x < x1; x += 2) {
              if (box && x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1) continue;
              const i = (y * a.width + x) * 4;
              n++;
              if (a.data[i] - a.data[i + 1] > 40 && a.data[i + 2] - a.data[i + 1] > 40) bare++;
            }
          }
          return { camX: f.camX, viewW: f.viewW, n, bare, area: Math.round((bare * 4) / (scale * scale)) };
        }, { drawn, R, box });
        await ctx.close();
      } finally {
        await chrome.close();
      }
    } finally {
      await server.stop();
    }
    const info = JSON.stringify(seen);
    assert.ok(seen.n > 2000, info);
    // Before: about 25,000 world px squared of the street's gradient bare past the end (#1565).
    assert.ok(seen.area < 400, `bare gradient past the right end: ${info}`);
  });
});
