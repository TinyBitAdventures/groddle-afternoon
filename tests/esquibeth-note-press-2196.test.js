// #2196 (Blastkat, on a phone): a tap on a note of the Giant's glyph played it and opened the stone's
// menu over the notes. A press on a note plays it, and nothing opens.
// Run: node --test tests/esquibeth-note-press-2196.test.js
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const mod = await import('../public/js/quest-rooms/esquibeth.js?v=8df7a650');
let playwright = true;
try { await import('../tools/qa/playwright-env.mjs'); await import('playwright'); } catch { playwright = false; }

describe('#2196 which note a press means', () => {
  const { sockets } = mod.glyphPlacement('waterfall_03');
  it('each note answers at its own middle, by mouse and by finger', () => {
    for (const [n, at] of Object.entries(sockets)) {
      for (const touch of [false, true]) assert.equal(mod.noteAt(sockets, [1, 2, 3, 4, 5], { ...at, touch }), Number(n));
    }
  });
  it('a finger may land a little beside it; the nearest note wins; a note not found never answers', () => {
    const { x, y } = sockets[1];
    assert.equal(mod.noteAt(sockets, [1, 2, 3, 4, 5], { x: x - 30, y, touch: true }), 1);
    assert.equal(mod.noteAt(sockets, [1, 2, 3, 4, 5], { x: x - 30, y }), 0);
    assert.equal(mod.noteAt(sockets, [2, 3], { x, y }), 0);
    assert.equal(mod.noteAt(sockets, [1, 2, 3, 4, 5], { x: x - 90, y, touch: true }), 0, 'the rest of the stone still has its menu');
  });
});

describe('#2196 on a phone (384 x 741)', { skip: !playwright && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'esquibeth-note-press-2196', waitMs: 30 * 60_000 });
  }, { timeout: 31 * 60_000 });
  after(async () => { await h.chrome?.close(); await h.server?.stop?.(); });

  it('a tap on a note plays it, once, and opens no menu', { timeout: 120_000 }, async () => {
    const ctx = await h.chrome.browser.newContext({ viewport: { width: 384, height: 741 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => localStorage.setItem('groddle-play-device', 'qa-game'));
    const p = await ctx.newPage();
    try {
      await p.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&ui=modern&seasonnotice=off&awardautoclose=1&questfx=0&questdemo=last_pilgrimage_of_esquibeth&questautoplay=ghost`);
      const read = () => p.evaluate(() => {
        const cv = document.querySelector('canvas[aria-label="Groddle game world"]');
        const r = cv.getBoundingClientRect();
        const k = r.width / Number(cv.dataset.viewWidth || r.width);
        const at = Object.fromEntries((cv.dataset.esqSockets || '').split(' ').filter(Boolean).map((t) => { const [n, x, y] = t.split(/[:,]/).map(Number); return [n, [r.x + x * k, r.y + y * k]]; }));
        return { at, k, phase: cv.dataset.esqPhase, ghost: cv.dataset.esqGhost, entered: cv.dataset.esqEntered, misses: cv.dataset.esqMisses, tip: document.getElementById('world-tip')?.getBoundingClientRect().toJSON() };
      });
      await p.waitForFunction(() => { const s = document.querySelector('canvas[aria-label="Groddle game world"]')?.dataset; return s?.esqPhase === 'song' && s.esqMelody && s.esqGhost === '0'; }, null, { timeout: 80_000, polling: 250 });
      await p.waitForTimeout(1500);
      for (const n of [1, 1, 2, 3]) {
        const s = await read();
        if (process.env.SHOT) console.log(JSON.stringify(s));
        await p.touchscreen.tap(...s.at[n]);
        await p.waitForTimeout(500);
      }
      if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/esq-notes.png` });
      const s = await read();
      assert.deepEqual([s.entered, s.misses], ['1,1,2,3', '0'], 'each tap played its note once');
      assert.equal(await p.evaluate(() => { const m = document.getElementById('verb-menu'); return !m || m.hidden; }), true, 'no menu');
    } finally { await ctx.close().catch(() => {}); }
  });
});
