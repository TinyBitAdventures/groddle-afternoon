/**
 * #869: in Decorate on a phone, once a wall, floor or ceiling swatch was picked (it stays picked after
 * a stamp since #813 "keep"), a finger dragged across the room no longer moved the camera: every touch
 * went to the stamp before the #277 drag-to-pan branch (homes-feature.js pointerdown).
 *
 * Austin 2026-12-01: keep the swatch picked; a drag pans, a still tap paints. On touch the press is a
 * pan, and only a lift that never moved past a small slop taps the stamp (preview, then apply), so a
 * drag that starts on the previewed spot pans and paints nothing. The mouse still stamps on the click.
 *
 * WebKit (Safari's engine, R52) in an iPhone 15 Pro context at 402 x 812, touch, as the report came in.
 * Holds the browser lock (GRODDLE_BROWSER_LOCK).
 * Remake: features/homes-feature.js pointerdown (stamping), onPressMove, onPressUp, tapStamp.
 * Run: node --test tests/decorate-pan-swatch-869.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let devices = null;
try { await import('../tools/qa/playwright-env.mjs'); devices = (await import('playwright')).devices; } catch { /* no Playwright */ }

const CANVAS = 'canvas[aria-label="Groddle game world"]';
const PLAY = '/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&homedemo=decorate&awardautoclose=1&hstip=0&seasonnotice=off';

describe('#869 decorate camera on a phone with a swatch picked', { skip: !devices && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.base = `http://127.0.0.1:${h.server.address().port}`;
    h.chrome = await openBrowser({ engine: 'webkit', label: 'decorate-pan-swatch-869', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ ...devices['iPhone 15 Pro'], viewport: { width: 402, height: 812 }, reducedMotion: 'reduce' });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(10000);
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop?.();
  });

  const data = () => h.page.evaluate((s) => ({ ...document.querySelector(s).dataset }), CANVAS);
  const cam = async () => { const d = await data(); return `${d.homeCameraX}|${d.homeCameraLook}`; };
  // A one-finger drag as touch pointer events (Playwright's touchscreen only taps).
  const drag = async (x0, y0, dx, dy) => {
    await h.page.evaluate(({ s, x0, y0, dx, dy }) => {
      const cv = document.querySelector(s);
      const ev = (type, x, y, t) => t.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 7, pointerType: 'touch', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1 }));
      ev('pointerdown', x0, y0, cv);
      for (let i = 1; i <= 10; i++) ev('pointermove', x0 + (dx * i) / 10, y0 + (dy * i) / 10, window);
      ev('pointerup', x0 + dx, y0 + dy, window);
    }, { s: CANVAS, x0, y0, dx, dy });
    await h.page.waitForTimeout(500);
  };
  const tapAt = async (x, y) => { await h.page.touchscreen.tap(x, y); await h.page.waitForTimeout(300); return data(); };
  const pickFloor = async (not) => {
    const tiles = await h.page.$$eval('[data-swatch^="floor:"]', (n) => n.map((x) => x.getAttribute('data-swatch')));
    const pick = tiles.find((t) => !not.includes(t));
    await h.page.$eval(`[data-swatch="${pick}"]`, (n) => n.scrollIntoView({ inline: 'center' }));
    await h.page.tap(`[data-swatch="${pick}"]`);
    await h.page.waitForTimeout(200);
    return pick;
  };
  // The first y (bottom up) where a pen-less hover previews the floor; then the hover moves off it.
  const floorY = () => h.page.evaluate((s) => {
    const cv = document.querySelector(s);
    const move = (y, x = 200) => cv.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: y, pointerType: 'mouse', isPrimary: true }));
    for (let y = 600; y > 150; y -= 8) {
      move(y);
      if ((cv.dataset.homeSwatchPreview || '').startsWith('floor')) {
        move(160, 380);
        return y;
      }
    }
    return null;
  }, CANVAS);

  it('a drag pans and a still tap paints, with the swatch kept picked', { timeout: 120_000 }, async () => {
    const page = h.page;
    await page.goto(`${h.base}${PLAY}`);
    await page.waitForFunction((s) => document.querySelector(s)?.dataset.homeMode === 'decorate', CANVAS, { timeout: 40000 });
    await page.waitForTimeout(1500);
    await page.tap('#homes-tab-floor');
    await page.waitForTimeout(300);

    // Baseline (#277): a drag on the bare room moves the camera.
    let c0 = await cam();
    await drag(200, 330, -160, 120);
    assert.notEqual(await cam(), c0, 'baseline drag pans');
    await drag(40, 450, 160, -120);

    const start = (await data()).homeDecorFloor;
    const first = await pickFloor([`floor:${start}`]);
    const fy = await floorY();
    assert.ok(fy, 'found the floor');
    // Two still taps: preview, then apply.
    let d = await tapAt(200, fy);
    assert.equal(d.homeStampTap, 'preview', 'the first tap previews');
    assert.equal(d.homeDecorFloor, start, 'a preview paints nothing');
    d = await tapAt(200, fy);
    assert.equal(d.homeStampTap, 'applied', 'the second still tap applies');
    assert.equal(`floor:${d.homeDecorFloor}`, first);
    assert.equal(d.homeStamping, first, 'the swatch stays picked (#813)');

    // #869: with the swatch still picked, the same drag pans the room.
    c0 = await cam();
    await drag(200, 330, -160, 120);
    assert.notEqual(await cam(), c0, '#869: a drag pans after a stamp');
    assert.equal((await data()).homeStampTap, 'applied', 'the drag tapped no stamp');

    // A drag that starts on the previewed spot pans and paints nothing.
    const second = await pickFloor([first, `floor:${start}`]);
    const fy2 = await floorY();
    d = await tapAt(200, fy2);
    assert.equal(d.homeStampTap, 'preview');
    const before = d.homeDecorFloor;
    c0 = await cam();
    await drag(200, fy2, 120, -60);
    d = await data();
    assert.notEqual(await cam(), c0, 'the drag from the previewed spot pans');
    assert.equal(d.homeDecorFloor, before, 'a drag from the previewed spot paints nothing');
    assert.notEqual(`floor:${d.homeDecorFloor}`, second);

    // The mouse is unchanged: its press stamps where it lands.
    await drag(320, 450, -160, 60);
    const fy3 = await floorY();
    await page.evaluate(({ s, y }) => {
      const cv = document.querySelector(s);
      cv.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 200, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, clientX: 200, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 0 }));
    }, { s: CANVAS, y: fy3 });
    await page.waitForTimeout(300);
    assert.equal(`floor:${(await data()).homeDecorFloor}`, second, 'a mouse click stamps on the press');
  });
});
