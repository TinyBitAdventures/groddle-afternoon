/**
 * #1117 (a 384x748 upright phone): after a Snap the polaroid card ran off the screen. The card was sized by
 * width only and the picture drawn full width, so an upright snap (560x958) made it taller than the screen;
 * the shade centres it and does not scroll, so Download / Save snap and Close sat below the bottom edge.
 * Now the card fits the screen's height (max-height in dvh less the safe areas, scrolling inside) and the
 * picture is capped (object-fit contain), so the buttons stay on screen.
 * Browser part: solo QA with every filter pack owned (the row under the picture), at three phone sizes;
 * each size holds the browser lock on its own. Run: node --test tests/snap-card-upright-1117.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const SRC = readFileSync(join(root, 'public/js/features/snaps-feature.js'), 'utf8');
const rule = (sel) => SRC.match(new RegExp(`\\n${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`))?.[1] || '';

describe('#1117 the Snap card fits the screen (styles)', () => {
  it('the card has a max-height in dvh less the safe areas and scrolls inside', () => {
    const card = rule('.snap-polaroid');
    assert.match(card, /max-height:[^;]*dvh/, card);
    assert.match(card, /max-height:[^;]*--safe-b/, card);
    assert.match(card, /overflow-y: auto/, card);
  });
  it('the picture is capped in dvh and keeps its shape', () => {
    const img = rule('.snap-polaroid > img');
    assert.match(img, /max-height:[^;]*dvh/, img);
    assert.match(img, /object-fit: contain/, img);
  });
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1117: the Snap card fits an upright phone (Chrome)', { skip: !chromium && 'no playwright' }, () => {
  let server = null;
  before(async () => {
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
  });
  after(async () => { await server?.stop?.(); });

  for (const [w, h] of [[384, 748], [390, 844], [360, 629]]) {
    it(`${w}x${h}: the card, Download and Close are on screen after a Snap`, { timeout: 30 * 60_000 }, async () => {
      const { openBrowser } = await import('../tools/qa/browser.mjs');
      const chrome = await openBrowser({ label: `#1117 snap card ${w}x${h}`, waitMs: 30 * 60_000 });
      let off;
      try {
        const ctx = await chrome.browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: 'reduce' });
        await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
        // A player with the filter packs (the row under the picture), patched into the save before the game reads it.
        await ctx.addInitScript(() => {
          if (location.search.includes('resetgame')) return;
          const packs = ['snapshotting', 'snapshottery_basic_filter_pack', 'snapshottery_filter_pack_1', 'snapshottery_filter_pack_2', 'snapshottery_filter_pack_3'];
          for (const k of Object.keys(localStorage)) {
            let v; try { v = JSON.parse(localStorage.getItem(k)); } catch { continue; }
            let hit = false;
            const walk = (o) => { if (!o || typeof o !== 'object') return; for (const [kk, vv] of Object.entries(o)) { if (kk === 'imaginationUpgrades' && Array.isArray(vv)) { for (const x of packs) if (!vv.includes(x)) vv.push(x); hit = true; } else walk(vv); } };
            walk(v);
            if (hit) localStorage.setItem(k, JSON.stringify(v));
          }
        });
        const tab = await ctx.newPage();
        const ready = () => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden') && document.documentElement.classList.contains('phone-layout');
        const url = `http://127.0.0.1:${server.address().port}/play/?autostart=1&questoffer=off&hstip=0&snapcard=1`;
        await tab.goto(`${url}&fresh=1&resetgame=1`);
        await tab.waitForFunction(ready, null, { timeout: 60_000 });
        await tab.waitForTimeout(1500);
        await tab.goto(url);
        await tab.waitForFunction(ready, null, { timeout: 60_000 });
        await tab.waitForTimeout(1500);
        await tab.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click(); });
        await tab.tap('#more-btn');
        await tab.tap('#menu-camera-btn');
        await tab.waitForFunction(() => document.querySelector('#game-root canvas')?.dataset.cameraMode === '1', null, { timeout: 10_000 });
        await tab.tap('.camera-mode-snap');
        await tab.waitForFunction(() => document.querySelector('.snap-polaroid img')?.complete, null, { timeout: 10_000 });
        await tab.waitForTimeout(300);
        if (process.env.SNAP1117_SHOT) await tab.screenshot({ path: `${process.env.SNAP1117_SHOT}-${w}x${h}.png` });
        off = await tab.evaluate(() => {
          const bad = [];
          if (!document.querySelector('.snap-filters')) bad.push('no filter row');
          for (const [name, sel] of [['card', '.snap-polaroid'], ['Download', '[data-snap-download]'], ['Close', '[data-snap-close]']]) {
            const r = document.querySelector(sel).getBoundingClientRect();
            if (r.top < 0 || r.bottom > innerHeight) bad.push(`${name} ${Math.round(r.top)}..${Math.round(r.bottom)} of ${innerHeight}`);
          }
          return bad;
        });
        await ctx.close();
      } finally {
        await chrome.close();
      }
      assert.deepEqual(off, []);
    });
  }
});
