/**
 * REACH BACKING DOUBLES (#1601, Austin 2026-12-19, Explainer dec-19-evening-check call 5 A): with the
 * Social drawer open, on Parsin's Trail E (GA514TDJOC42JUA, Baqala) and other open country near the
 * right end, whole trees showed twice: an acacia beside a faded copy of itself, a second small tree
 * on the horizon, a ghost trunk and cloud. Cause: the reach backing (street-render
 * reachBackingRegion, a8277a9) drew every far layer's art in the walk's band where Glitch's slide
 * puts it, while the reach had the same art standing a little to the right. Fix: the backing draws
 * ground pieces only (reachBackingGround: grass, bushes, dirt), never a tree, rock or cloud, so
 * Sabudana Drama's gap stays filled (tests/street-end-gap-sabudana.test.js) with nothing doubled.
 * Run: node --test tests/reach-backing-doubles-1601.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
const PARSIN = 'GA514TDJOC42JUA';
const SABUDANA = 'GHV2SQS7ENA25BL';
const readStreet = (tsid) => JSON.parse(readFileSync(join(STREETS, `${tsid}.json`), 'utf8'));
const geo = (street) => {
  const W = street.bounds.r - street.bounds.l;
  const H = street.bounds.b - street.bounds.t;
  return { W, H, ground: R.edgeMirrorGroundY(platformsScreen(street), 'right', H) };
};
const pieces = (l) => (l.decos || []).map((d) => ({ x0: d.x - d.w / 2, x1: d.x + d.w / 2, y0: d.y - d.h, y1: d.y, sprite: d.sprite, w: d.w, h: d.h }));
const VIEW = 1000;
const SHARE = 0.42;
const regions = (tsid) => {
  const street = readStreet(tsid);
  const { W, H, ground } = geo(street);
  return street.layers
    .filter((l) => l.id !== 'middleground' && l.z < 0)
    .map((l) => ({ l, g: R.reachBackingRegion({ layerW: l.w, layerH: l.h, far: true, streetW: W, sourceH: H, vpW: VIEW, maxInset: VIEW * SHARE, groundY: ground, boxes: pieces(l) }) }));
};

describe('reach backing doubles (pure)', () => {
  it('takes ground pieces, never a tree, rock, cloud or tall clump, and only whole under the band', () => {
    assert.equal(typeof R.reachBackingGround, 'function', 'no ground test (before the fix)');
    const line = 900;
    const at = (sprite, w, h, y0 = line - 100) => R.reachBackingGround({ sprite, w, h, y0 }, line);
    for (const s of ['lens_grass_2', 'bush_3', 'groddle_bush1', 'heights_bush_4', 'dirt_platform_long', 'alakol_grass_top_2', 'groddle_cover_clover1', 'pampas_1', 'wildflowers_bg', 'bush_greenExplody']) assert.equal(at(s, 200, 60), true, s);
    for (const s of ['tree_acacia_1', 'tree_acacia_2', 'tree_coniferous_fg_2', 'alakol_water_rock_2', 'cloud_fluffy_2', 'mountain_trees_darker_1', 'pinehills_1', 'cliff_cover_1', 'stone_moss_group', 'background_horizon_bottletrees', 'heights_mound_1', '']) assert.equal(at(s, 200, 60), false, s || 'no name');
    assert.equal(at('groddle_bush7', 760, 145), true, 'a wide bank of bushes');
    assert.equal(at('groddle_plant_3', 100, 300), false, 'a tall clump');
    assert.equal(at('lens_grass_2', 1763, 178, line - R.REACH_BACKING_UP - 1), false, 'rising over the band');
    assert.equal(at('lens_grass_2', 1763, 178, line - R.REACH_BACKING_UP), true);
  });

  it('backs no acacia or cloud on Parsin\'s Trail E, and Sabudana Drama\'s far woods still by their bushes', () => {
    const parsin = regions(PARSIN);
    const backed = parsin.flatMap(({ g }) => (g ? g.items.map((b) => b.sprite) : []));
    assert.ok(backed.length > 20, backed.join(' '));
    assert.deepEqual(backed.filter((s) => R.REACH_BACKING_OBJECT.test(s)), [], 'a tree, rock or cloud backed');
    // The cloud layer (z -5) holds no ground: no backing at all.
    assert.equal(parsin.find(({ l }) => l.id === 'T_1307725023669').g, null);
    const woods = regions(SABUDANA).find(({ l }) => l.id === 'T_1309388549233').g;
    assert.ok(woods.items.some((b) => b.sprite === 'bush_3'));
    assert.ok(!woods.items.some((b) => /tree/.test(b.sprite)));
  });
});

describe('reach backing doubles in the game (Parsin\'s Trail E, 1000 x 650, drawer open)', { skip: !chromium && 'no playwright' }, () => {
  it('draws no second acacia where Glitch\'s slide puts it', { timeout: 900_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    const { W, ground } = geo(readStreet(PARSIN));
    // tree_acacia_2 (T_1307725023667, x 5343, y 756, 399 x 224): its crown, over the far ground.
    const crown = { layer: 'T_1307725023667', x0: 5144, x1: 5542, y0: 532, y1: 690 };
    let seen;
    try {
      const chrome = await openBrowser({ label: 'reach backing doubles 1601', waitMs: 600_000 });
      try {
        const ctx = await chrome.browser.newContext({ viewport: { width: VIEW, height: 650 }, deviceScaleFactor: 1 });
        await ctx.addInitScript(() => {
          try { localStorage.setItem('groddle-social-drawer', 'open'); } catch { /* private */ }
          const grab = () => {
            const P = window.PIXI;
            if (!P?.Application || P.dblGrab) return Boolean(P?.dblGrab);
            P.dblGrab = true;
            const i0 = P.Application.prototype.init;
            P.Application.prototype.init = async function dblInit(...a) {
              window.dblApp = this;
              return i0.apply(this, a);
            };
            return true;
          };
          if (!grab()) {
            const t = setInterval(() => { if (grab()) clearInterval(t); }, 5);
          }
        });
        const tab = await ctx.newPage();
        await tab.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&timedemo=day&streetdemo=${PARSIN}&streetx=${W - 30}&streety=${Math.round(ground - 20)}`);
        await tab.waitForFunction((W) => {
          const s = window.groddleQA?.edgeMirrors?.();
          const f = window.groddleQA?.cameraFrame?.();
          return s && s.builds >= 1 && f?.rest?.x && f?.rest?.y && f.camX > W - f.viewW + 100 && document.getElementById('overlay')?.classList.contains('hidden');
        }, W, { timeout: 60_000 });
        await tab.waitForTimeout(2500);
        // The page over the canvas hidden (it changes no layout), and the backing views found.
        const info = await tab.evaluate(() => {
          const c = document.querySelector('canvas');
          for (const el of document.body.querySelectorAll('*')) {
            if (el === c || el.contains(c)) continue;
            if (el.parentElement && (el.parentElement === document.body || el.parentElement.contains(c))) el.style.opacity = '0';
          }
          window.dblViews = [];
          const walk = (n) => {
            for (const k of n.children || []) {
              if (String(k.label).startsWith('reach-backing-')) window.dblViews.push(k);
              else walk(k);
            }
          };
          walk(window.dblApp.stage);
          return window.groddleQA.edgeMirrors().backing;
        });
        const toggle = (on) => tab.evaluate((on) => { for (const v of window.dblViews) v.renderable = on; }, on);
        await tab.waitForTimeout(300);
        await toggle(false);
        await tab.waitForTimeout(200);
        const off = (await tab.screenshot()).toString('base64');
        await toggle(true);
        await tab.waitForTimeout(200);
        const on = (await tab.screenshot()).toString('base64');
        seen = await tab.evaluate(async ({ on, off, crown }) => {
          const load = async (s) => {
            const im = new Image();
            im.src = `data:image/png;base64,${s}`;
            await im.decode();
            const cv = new OffscreenCanvas(im.width, im.height);
            const g = cv.getContext('2d');
            g.drawImage(im, 0, 0);
            return g.getImageData(0, 0, im.width, im.height);
          };
          const a = await load(on);
          const b = await load(off);
          const view = window.dblViews.find((v) => v.label === `reach-backing-${crown.layer}`);
          if (!view) return { view: false, changed: 0 };
          const P = window.PIXI;
          const r = window.dblApp.renderer;
          const G = view.getGlobalTransform(new P.Matrix(), false);
          const rect = r.canvas.getBoundingClientRect();
          const k = rect.width / r.screen.width;
          const p0 = G.apply(new P.Point(crown.x0, crown.y0));
          const p1 = G.apply(new P.Point(crown.x1, crown.y1));
          const d = document.querySelector('.social-drawer');
          const drawer = d && d.offsetParent !== null ? d.getBoundingClientRect() : null;
          const x0 = Math.max(0, Math.round(rect.left + p0.x * k));
          const x1 = Math.min(a.width, Math.round(rect.left + p1.x * k), drawer ? Math.floor(drawer.left) : Infinity);
          const y0 = Math.max(0, Math.round(rect.top + p0.y * k));
          const y1 = Math.min(a.height, Math.round(rect.top + p1.y * k));
          let changed = 0;
          let n = 0;
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const i = (y * a.width + x) * 4;
              n++;
              if (Math.abs(a.data[i] - b.data[i]) > 8 || Math.abs(a.data[i + 1] - b.data[i + 1]) > 8 || Math.abs(a.data[i + 2] - b.data[i + 2]) > 8) changed++;
            }
          }
          return { view: true, shown: view.visible, n, changed, box: [x0, y0, x1, y1] };
        }, { on, off, crown });
        seen.backing = info.layers.map((l) => `${l.layer}:${(l.items || []).map((i) => i.sprite).join(',') || 'all'}`);
        await ctx.close();
      } finally {
        await chrome.close();
      }
    } finally {
      await server.stop();
    }
    const msg = JSON.stringify(seen);
    // The backing for the acacias' layer is there (its grass), on screen over the crown's place.
    assert.ok(seen.view && seen.shown && seen.n > 20000, msg);
    // Before: about 18000 px of the backing's acacia showed there, beside the acacia itself.
    assert.ok(seen.changed < 200, `the backing draws the acacia again: ${msg}`);
    assert.ok(!seen.backing.some((s) => /tree|cloud|rock|:all$/.test(s)), msg);
  });
});
