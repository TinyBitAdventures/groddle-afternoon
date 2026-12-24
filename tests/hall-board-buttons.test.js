/**
 * A hall's weekly request (features/hall-goals-feature.js openBoard): Bring, Post note and Start vote stood outside
 * a .note-actions row, so the browser drew its own plain button beside the card's Close. They wear the note card's
 * button now, with its off look, a focus ring and one row on a phone, in both skins.
 *
 * Run: node --test tests/hall-board-buttons.test.js (Chrome; GRODDLE_TEST_PURE=1 skips it)
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let chromium = null;
if (process.env.GRODDLE_TEST_PURE !== '1') {
  try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }
}

describe('the hall board\'s own buttons look like the card\'s Close', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'hall-board-buttons test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  const look = (tab, sel) => tab.evaluate((s) => {
    const n = document.querySelector(s);
    const c = getComputedStyle(n);
    const r = n.getBoundingClientRect();
    return { border: `${c.borderTopWidth} ${c.borderTopStyle}`, radius: c.borderRadius, font: `${c.fontFamily} ${c.fontSize}`, h: Math.round(n.offsetHeight), opacity: c.opacity, outline: `${c.outlineWidth} ${c.outlineStyle}`, top: r.top, right: r.right };
  }, sel);

  for (const [name, w, h, q] of [['Modern', 1280, 800, ''], ['Classic', 1280, 800, '&ui=classic'], ['a phone', 390, 844, '']]) {
    it(name, { timeout: 120_000 }, async () => {
      const ctx = await chrome.browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, ...(w < 600 ? { isMobile: true, hasTouch: true } : {}) });
      try {
        await ctx.addInitScript((classic) => {
          localStorage.setItem('groddle-play-device', 'qa-game');
          if (classic) localStorage.setItem('groddle_ui', 'classic');
        }, Boolean(q));
        const tab = await ctx.newPage();
        const open = async (cap) => {
          await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&halldemo=garden&hallstart=street&hallreq=half&hallreqid=tii_salt&hallcap=${cap}&hallgoalsopen=1${q}`);
          await tab.waitForSelector('.note-view [data-hall-goal-give]', { timeout: 40_000 });
        };
        await open('off');
        const close = await look(tab, '[data-note-close-row] button');
        const same = (got, what) => {
          for (const k of ['border', 'radius', 'font']) assert.equal(got[k], close[k], `${what}: ${k}`);
          assert.ok(Math.abs(got.h - close.h) <= 1, `${what}: ${got.h} px high, Close ${close.h}`);
        };
        const bring = await look(tab, '[data-hall-goal-give]');
        same(bring, 'Bring');
        assert.equal(bring.opacity, '1');
        same(await look(tab, '[data-hall-board-post]'), 'Post note');
        const row = await tab.evaluate(() => {
          const f = document.querySelector('.hall-goal-give');
          const [l, i, b] = [...f.children].map((n) => ({ y: n.offsetTop + n.offsetHeight / 2, h: n.offsetHeight }));
          return { spread: Math.max(Math.abs(l.y - b.y), Math.abs(i.y - b.y)), label: l.h, over: f.scrollWidth - f.clientWidth };
        });
        assert.ok(row.spread < 8 && row.label < 30 && row.over <= 0, `one row, its words on one line: ${JSON.stringify(row)}`);
        await tab.focus('#hall-goal-n');
        await tab.keyboard.press('Tab');
        assert.equal((await look(tab, '[data-hall-goal-give]')).outline, '2px solid', 'a focus ring by keyboard');
        await tab.click('[data-hall-board-tab="votes"]');
        same(await look(tab, '[data-hall-motion-submit]'), 'Start vote');
        await open('full');
        assert.equal((await look(tab, '[data-hall-goal-give]')).opacity, '0.5', 'off: it reads as off');
        assert.equal((await look(tab, '#hall-goal-n')).opacity, '0.5');
      } finally {
        await ctx.close();
      }
    });
  }
});
