/**
 * #913 (desktop 1440x727): in a home or apartment the corner street map kept the old wallpaper,
 * floor and ceiling until you left and came back. The map snaps a live scene again only when its
 * change key moves (features/street-minimap-feature.js liveKey: the street, its size and where each
 * kept thing stands), and a swatch redraws the room in place (homes-feature applySwatch), a flip or
 * a new furniture style moves nothing, and leaving Decoration Mode never asked for a snap.
 * Glitch re-snapped after every wall, ceiling and floor change and when Decoration Mode ended
 * (HandOfDecorator.as 792/808/827 -> onHomeDecoChangeMsgSuccess 885-887 -> maybeResnapMiniMap
 * 915-931 -> TSFrontController.resnapMiniMap; end() 951). Now homes-feature asks the same way (the
 * resnapMiniMap hook): after a pattern has drawn, a flip, a new style, and when the mode ends.
 *
 * Browser part: the house and the apartment (homeapt=1) at 1440x727, DPR 2.7 as the report; a new
 * wallpaper in Decoration Mode, then out of it: the map snaps again and its picture changes.
 * Holds the browser lock once per case.
 * Run: node --test tests/minimap-decor-913.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const part = (src, from, to) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }
const { roomRedraw } = await import('../public/js/features/homes-feature.js?v=76ca9285');

describe('#913 the corner map follows what Decoration Mode changes', () => {
  it('roomRedraw tells when the pattern has really drawn: at once, or when its pieces land', async () => {
    const drawn = [];
    const said = [];
    const tex = [{ loaded: true }];
    const now = roomRedraw(() => tex, (p) => drawn.push(p ?? 'room'), { loaded: (t) => t.loaded, wait: () => Promise.resolve() });
    now(null, { drawn: () => said.push('now') });
    assert.deepEqual([drawn, said], [['room'], ['now']]);
    let land;
    const slow = [{ loaded: false }];
    const later = roomRedraw(() => slow, (p) => drawn.push(p ?? 'late'), { loaded: (t) => t.loaded, wait: () => new Promise((r) => { land = r; }) });
    assert.equal(later(null, { drawn: () => said.push('late') }), false);
    assert.deepEqual(said, ['now'], 'not before the pieces land');
    land();
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(said, ['now', 'late']);
    // A newer redraw replaces one still waiting: only the newer one says it drew.
    const gates = [];
    const twice = roomRedraw(() => slow, () => {}, { loaded: (t) => t.loaded, wait: () => new Promise((r) => gates.push(r)) });
    twice(null, { drawn: () => said.push('old') });
    twice(null, { drawn: () => said.push('new') });
    gates.forEach((r) => r());
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(said.slice(2), ['new']);
  });

  it('homes-feature asks for a snap after a pattern, a flip, a new style and when the mode ends', () => {
    const src = read('public/js/features/homes-feature.js');
    assert.match(part(src, 'function applySwatch(', '\n}\n'), /redraw\?\.\(null, \{ drawn: \(\) => resnapMiniMap\(engine, `swatch:\$\{kind\}`\) \}\)/);
    assert.match(part(src, 'function setMode(', '\n}\n'), /if \(endsEditing\) resnapMiniMap\(engine, endsEditing\);/);
    assert.match(part(src, 'function runFurnitureAction(', '\n}\n'), /flipFurniture\(decor, id\);\s+[^\n]*\n\s+if \(result\?\.ok\) resnapMiniMap\(engine, 'flip'\);/);
    assert.match(part(src, 'function saveFurnitureUpgrade(', '\n}\n'), /resnapMiniMap\(engine, 'upgrade'\);/);
    assert.match(src, /function resnapMiniMap\(engine, why\) \{\s+engine\?\.query\?\.\('resnapMiniMap', why, engine\);/);
    const map = read('public/js/features/street-minimap-feature.js');
    assert.match(part(map, '  resnapMiniMap(why, engine) {', '\n  },\n'), /requestResnap\(engine\);/);
    // A resnap waits for art still loading under the view (a new style's picture).
    assert.match(part(map, 'function requestResnap(', '\n}\n'), /snapWhenDrawn\(engine\);/);
  });
});

for (const [name, extra, place] of [['house', '', 'house'], ['apartment', '&homeapt=1', 'apartment']]) {
  describe(`#913 a new wallpaper reaches the corner map: ${name} (desktop 1440x727)`, { skip: !chromium && 'no Playwright' }, () => {
    const h = {};
    // One browser lock per place, waited for here, outside the case's own timeout.
    before(async () => {
      const { startServer } = await import('../tools/qa/serve.mjs');
      const { openBrowser } = await import('../tools/qa/browser.mjs');
      h.server = await startServer({ root: join(root, 'public') });
      h.chrome = await openBrowser({ label: `minimap-decor-913-${name}`, waitMs: 30 * 60_000 });
    });
    after(async () => {
      await h.chrome?.close();
      await h.server?.stop();
    });

    it('the map snaps again with the new wallpaper once Decoration Mode closes', { timeout: 120_000 }, async () => {
      const ctx = await h.chrome.browser.newContext({ viewport: { width: 1440, height: 727 }, deviceScaleFactor: 2.7 });
      const page = await ctx.newPage();
      page.setDefaultTimeout(20000);
      const d = () => page.evaluate(() => ({ ...document.querySelector('canvas').dataset }));
      const pic = () => page.evaluate(() => document.querySelector('.street-minimap .smm-pic')?.src || '');
      await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&homedemo=interior${extra}`);
      await page.waitForFunction((p) => document.querySelector('canvas')?.dataset.homePlace === p, place, { timeout: 60_000 });
      // The first-home badge card hides the map (a full-screen moment): close it and the tips.
      await page.waitForFunction(() => {
        for (const b of document.querySelectorAll('button')) if (/^(Got it|OK, Good!)$/.test(b.textContent.trim()) && b.offsetParent) b.click();
        return document.querySelector('canvas').dataset.streetMap === 'shown';
      }, null, { timeout: 30_000, polling: 500 });
      await page.waitForFunction(() => {
        const c = document.querySelector('canvas').dataset;
        return c.streetMapReady === '1' && c.streetMapArt === 'loaded' && c.streetMap === 'shown';
      }, null, { timeout: 30_000 });
      await page.waitForTimeout(2500);
      const before = await d();
      const picBefore = await pic();
      await page.click('#homes-decorate-btn');
      await page.waitForFunction(() => document.querySelector('canvas').dataset.homeMode === 'decorate');
      await page.getByRole('tab', { name: 'Walls' }).click();
      const key = await page.evaluate((cur) => [...document.querySelectorAll('[data-swatch^="wall:"]')].map((n) => n.dataset.swatch.slice(5)).find((k) => k !== cur), before.homeDecorWall);
      assert.ok(key, 'another wallpaper to choose');
      await page.click(`[data-swatch="wall:${key}"]`);
      await page.mouse.click(500, 160); // the wall
      await page.waitForFunction((k) => {
        const c = document.querySelector('canvas').dataset;
        return (c.homeDecorWalls || '').includes(k) || c.homeDecorWall === k;
      }, key, { timeout: 10_000 });
      await page.keyboard.press('Escape'); // stop stamping
      await page.waitForTimeout(200);
      await page.click('#homes-decorate-btn').catch(() => {});
      if ((await d()).homeMode === 'decorate') await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.querySelector('canvas').dataset.homeMode !== 'decorate');
      await page.waitForFunction(() => document.querySelector('canvas').dataset.streetMap === 'shown');
      await page.waitForTimeout(2500);
      const afterD = await d();
      const picAfter = await pic();
      await ctx.close();
      assert.notEqual(afterD.streetMapSnaps, before.streetMapSnaps, 'the map snapped again after the swatch');
      assert.notEqual(picAfter, picBefore, 'the map picture changed');
      assert.match(afterD.streetMapResnapWhy || '', /^(swatch:wall|decorate)$/);
    });
  });
}
