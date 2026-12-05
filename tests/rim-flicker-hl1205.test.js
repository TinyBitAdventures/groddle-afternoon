/**
 * hl1205 (Austin, live v0.94.0, desktop Chrome, a Quarter house): "when moving any character and
 * mouse at the same time the blue highlight flickers." The hover rim and the in-reach rim were two
 * owners on different clocks: a mouse-over deleted the reach glow's rim and drew its own, walking
 * (forgetInteractionFocus, every frame Left or Right is held) deleted the hover's, and the reach glow
 * drew its rim again only on its 150 ms re-read. Each mouse move during a walk left the house rimless
 * for up to 150 ms (27 of 94 frames at 1440x900 on v0.94.0). Glitch had one owner: the renderer
 * glowed what the avatar touched and swept the rest each step (MiddleGroundRenderer.as
 * _findInteractionSprites 1092-1131), TSSprite.glow set it once (TSSprite.as 59-64), and a mouse-over
 * only set has_mouse (LocationItemstackView.as 665-668). Now the hover takes the reach glow's rim
 * and hands it back (game.js takeReachGlow, handBackHoverRims).
 *
 * In Chrome at 1440x900, Modern and Classic, on GQRMM1200BLOCK1 the avatar stands by the nearest
 * Quarter lot; after Pixi draws each frame the test counts the shown rims over the house. Walking
 * alone (the pointer resting on the house), then walking while the mouse moves over it: the house
 * never loses its rim, and never has more rims than one per art part.
 * Run: node --test tests/rim-flicker-hl1205.test.js
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const TSID = 'GQRMM1200BLOCK1';
const QUERY = `autostart=1&fresh=1&resetgame=1&questoffer=off&streetdemo=${TSID}`;

/** Before the game boots: a per-frame count, after Pixi's render, of the shown rims over a point. */
function countRims() {
  let real;
  Object.defineProperty(window, 'PIXI', {
    configurable: true,
    get: () => real,
    set(v) {
      real = v;
      const init = v.Application.prototype.init;
      v.Application.prototype.init = async function (...a) {
        const r = await init.apply(this, a);
        window.__app = this;
        window.__frames = [];
        const app = this;
        const count = () => {
          const parts = window.__lotParts;
          if (!parts) return 0;
          let n = 0;
          const walk = (node) => {
            if (!node || node.destroyed || node.visible === false) return;
            if (node.label === 'hover-outline') {
              if (parts.has(node._outlineSource)) n++;
              return;
            }
            for (const c of node.children || []) walk(c);
          };
          walk(app.stage);
          return n;
        };
        app.ticker.add(() => {
          if (window.__rec) window.__frames.push({ rims: count(), hover: app.canvas.dataset.hoverTarget || '' });
        }, null, -100);
        return r;
      };
    },
  });
}

describe('hl1205: a house in reach keeps its rim while the avatar walks and the mouse moves (Chrome)', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  let page = null;
  const errors = [];
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'hl1205 rim flicker test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
    page = await chrome.browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', (e) => errors.push(String(e?.message || e)));
    await page.addInitScript(countRims);
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  for (const ui of ['modern', 'classic']) {
    it(`${ui}: no rimless frame over the house, walking with and without the mouse`, { timeout: 25_000 }, async () => {
      errors.length = 0;
      const base = `http://127.0.0.1:${server.address().port}`;
      await page.goto(`${base}/play/?${QUERY}&ui=${ui}`, { waitUntil: 'load' });
      await page.waitForFunction((tsid) => window.groddleQA?.snapshot && window.groddleQA.placeAvatar
        && !document.body.classList.contains('is-booting') && window.groddleQA.snapshot().street?.tsid === tsid, TSID, { timeout: 15_000 });
      await page.waitForTimeout(600);
      const lots = (await page.evaluate(() => window.groddleQA.snapshot().interactables)).filter((t) => t.classId === 'quarter_lot');
      assert.ok(lots.length, 'the street has Quarter lots');
      const lot = lots.sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0];
      await page.evaluate(([x, y]) => window.groddleQA.placeAvatar(x, y), [lot.x + 90, lot.y - 30]);
      await page.waitForTimeout(900);
      // The house's art parts: the sources of the reach glow's rims, the mouse away, when the
      // house is the one thing glowing.
      await page.mouse.move(5, 5);
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.reachGlow === 'quarter_lot', null, { timeout: 8000 });
      await page.waitForTimeout(200);
      const it0 = (await page.evaluate(() => window.groddleQA.snapshot().interactables)).find((t) => t.classId === 'quarter_lot' && t.x === lot.x);
      const parts = await page.evaluate(() => {
        const set = new Set();
        const walk = (n) => {
          if (!n || n.destroyed) return;
          if (n.label === 'hover-outline' && n._outlineSource) { set.add(n._outlineSource); return; }
          for (const c of n.children || []) walk(c);
        };
        walk(window.__app.stage);
        window.__lotParts = set;
        return set.size;
      });
      assert.ok(parts >= 1, 'the house glows in reach');
      // A point on the house's art, 90 px above its foot, a little left of centre.
      const px = it0.page.x - 20;
      const py = it0.page.y - 90;
      await page.mouse.move(px, py);
      await page.waitForTimeout(400);
      assert.equal(await page.evaluate(() => document.querySelector('canvas')?.dataset.hoverTarget), 'quarter_lot', 'the mouse is over the house');

      const record = async (fn) => {
        await page.evaluate(() => {
          window.__frames = [];
          window.__rec = true;
          // Whether the mouse took the house at all (walking lets go of it between frames).
          const c = document.querySelector('canvas');
          window.__hovered = 0;
          window.__hoverWatch = new MutationObserver(() => { if (c.dataset.hoverTarget === 'quarter_lot') window.__hovered++; });
          window.__hoverWatch.observe(c, { attributes: true, attributeFilter: ['data-hover-target'] });
        });
        await fn();
        const out = await page.evaluate(() => {
          window.__rec = false;
          window.__hoverWatch.disconnect();
          return { frames: window.__frames, hovered: window.__hovered };
        });
        return Object.assign(out.frames, { hovered: out.hovered });
      };
      const jiggle = async (ms) => {
        const end = Date.now() + ms;
        for (let k = 1; Date.now() < end; k++) {
          await page.mouse.move(px + (k % 2 ? 6 : -6), py + (k % 3) * 3);
          await page.waitForTimeout(16);
        }
      };
      // Left and Right in turn, each toward where the avatar was set down, so it stays in reach.
      const home = lot.x + 90;
      const walk = async (ms) => {
        const end = Date.now() + ms;
        while (Date.now() < end) {
          const x = await page.evaluate(() => window.groddleQA.snapshot().player.x);
          const side = x > home ? 'ArrowLeft' : 'ArrowRight';
          await page.keyboard.down(side);
          await page.waitForTimeout(140);
          await page.keyboard.up(side);
        }
      };
      const strip = (frames) => frames.map((f) => (f.rims ? (f.hover ? 'H' : 'r') : '.')).join('');

      const walkOnly = await record(() => walk(1200));
      await page.waitForTimeout(300);
      const both = await record(() => Promise.all([walk(1500), jiggle(1500)]));
      const player = await page.evaluate(() => window.groddleQA.snapshot().player.x);

      assert.ok(walkOnly.length > 20 && both.length > 20, `frames drawn: ${walkOnly.length}, ${both.length}`);
      assert.ok(Math.abs(player - home) < 60, `the avatar stayed by the house (${Math.round(player)} vs ${home})`);
      const off = (frames) => frames.filter((f) => !f.rims).length;
      assert.deepEqual([off(walkOnly), off(both)], [0, 0], `rimless frames walking alone ${off(walkOnly)} of ${walkOnly.length}, `
        + `walking and moving the mouse ${off(both)} of ${both.length}:\n${strip(walkOnly)}\n${strip(both)}`);
      assert.ok(both.hovered > 0, 'the mouse took the house during the walk');
      assert.ok(both.every((f) => f.rims <= parts), `one rim per art part (${parts}): ${both.map((f) => f.rims).join('')}`);
      assert.deepEqual(errors, [], 'no page error');
    });
  }
});
