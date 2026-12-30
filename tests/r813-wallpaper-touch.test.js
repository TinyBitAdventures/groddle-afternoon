/**
 * #813: in Decorate a picked wallpaper stays picked, and on a phone a tap previews before it applies
 * (Austin 2026-11-29, calls: "keep" and "preview").
 *
 * (a) Glitch dropped the swatch after every stamp (HandOfDecorator.as 750-766 setWall -> stopStamping),
 *     and the remake did too, so a mixed room needed the tile picked again for every segment, and the
 *     tile's highlight went with it. Now it stays picked until another is picked, Esc or Decorate closes
 *     (inventions entry decorate-swatch-stays-picked).
 * (b) Glitch showed what a click would paper by the glow under the cursor (HandOfDecorator.as
 *     2144-2151: one section in its centre, else the whole wall; home-wallpaper.js wallTargetAt's 45 px
 *     rule). A finger has no hover, so the first tap lights and previews the target, a second tap on the
 *     same target applies it, a tap elsewhere moves the preview. The mouse still stamps on the click.
 *
 * At a phone's 384 x 748 with touch, as the report came in. Holds the browser lock (GRODDLE_BROWSER_LOCK).
 * Remake: features/homes-feature.js stampAt, tapStamp, sameStampTarget.
 * Run: node --test tests/r813-wallpaper-touch.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const CANVAS = 'canvas[aria-label="Groddle game world"]';
const PLAY = '/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&homedemo=decorate&awardautoclose=1&hstip=0';

describe('#813 wallpaper on a phone', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.base = `http://127.0.0.1:${h.server.address().port}`;
    h.chrome = await openBrowser({ label: 'r813-wallpaper-touch', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({
      viewport: { width: 384, height: 748 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
    });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(10000);
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  const data = () => h.page.evaluate((sel) => ({ ...document.querySelector(sel).dataset }), CANVAS);
  const pickTile = async (sw) => {
    await h.page.$eval(`[data-swatch="${sw}"]`, (n) => n.scrollIntoView({ inline: 'center' }));
    await h.page.tap(`[data-swatch="${sw}"]`);
    await h.page.waitForTimeout(200);
  };
  const tapAt = async (x, y) => {
    await h.page.touchscreen.tap(x, y);
    await h.page.waitForTimeout(300);
    return data();
  };
  const onTiles = () => h.page.$$eval('[data-swatch^="wall:"].on', (n) => n.map((x) => x.getAttribute('data-swatch')));

  it('keeps the swatch picked, and a tap previews before the second tap applies', async () => {
    const page = h.page;
    await page.goto(`${h.base}${PLAY}`);
    await page.waitForFunction((s) => document.querySelector(s)?.dataset.homeMode === 'decorate', CANVAS, { timeout: 40000 });
    await page.waitForTimeout(1500);
    await page.tap('#homes-tab-wall');
    await page.waitForTimeout(300);
    const tiles = await page.$$eval('[data-swatch^="wall:"]', (n) => n.map((x) => x.getAttribute('data-swatch')));
    const start = (await data()).homeDecorWall;
    const pick = tiles.filter((t) => t !== `wall:${start}`);
    const [A, C] = [pick[2], pick[8]];

    // Where one tap papers a segment (its centre) and where the whole room: the mouse's hover preview,
    // which is unchanged, mapped across the wall.
    await pickTile(A);
    const rows = await page.evaluate((sel) => {
      const cv = document.querySelector(sel);
      const out = [];
      for (let y = 150; y <= 560; y += 10) {
        let line = '';
        for (let x = 0; x < 384; x += 4) {
          cv.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: y, pointerType: 'mouse', isPrimary: true, movementX: 1 }));
          const p = cv.dataset.homeSwatchPreview || '';
          line += !p ? '.' : p.includes('@') ? 'c' : 'W';
        }
        out.push({ y, line });
      }
      cv.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 380, clientY: 745, pointerType: 'mouse' }));
      return out;
    }, CANVAS);
    const wallRows = rows.filter((r) => /c.*W|W.*c/.test(r.line));
    assert.ok(wallRows.length, 'found the wall');
    const { y, line } = wallRows[Math.floor(wallRows.length / 2)];
    const runs = [...line.matchAll(/c{4,}/g)].map((m) => (m.index + Math.floor(m[0].length / 2)) * 4);
    assert.ok(runs.length >= 2, `two segment centres on the row: ${line}`);
    const [c1, c2] = runs;
    const w = line.indexOf('WWW', line.indexOf('c')) * 4 + 4;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);

    // (b) one segment: the first tap previews, the second applies; (a) the swatch stays picked.
    await pickTile(C);
    const walls0 = (await data()).homeDecorWalls;
    let d = await tapAt(c1, y);
    assert.equal(d.homeStampTap, 'preview', 'the first tap previews');
    assert.match(d.homeSwatchPreview || '', new RegExp(`^${C}@\\d+$`), 'one segment is lit and previewed');
    assert.equal(d.homeDecorWalls, walls0, 'nothing is papered yet');
    d = await tapAt(c1, y);
    assert.equal(d.homeStampTap, 'applied', 'the second tap on the same segment applies');
    const walls1 = d.homeDecorWalls;
    assert.notEqual(walls1, walls0, 'one segment papered');
    assert.equal(walls1.split(',').filter((k) => `wall:${k}` === C).length, 1, 'just that one');
    assert.equal(d.homeStamping, C, 'the swatch is still picked');
    assert.deepEqual(await onTiles(), [C], 'its tile stays lit in a mixed room');
    // The next segment with no second pick of the tile.
    d = await tapAt(c2, y);
    assert.equal(d.homeStampTap, 'preview');
    assert.equal(d.homeDecorWalls, walls1, 'a tap on another segment moves the preview');
    d = await tapAt(c2, y);
    assert.equal(d.homeDecorWalls.split(',').filter((k) => `wall:${k}` === C).length, 2, 'a second segment papered');
    assert.equal(d.homeStamping, C);

    // (b) the whole wall: a tap off a centre previews the whole room, then applies on the second tap.
    await pickTile(A);
    const walls2 = (await data()).homeDecorWalls;
    d = await tapAt(w, y);
    assert.equal(d.homeSwatchPreview, A, 'the whole wall is lit and previewed');
    assert.equal(d.homeDecorWalls, walls2, 'nothing papered on the first tap');
    d = await tapAt(w, y);
    assert.ok(d.homeDecorWalls.split(',').every((k) => `wall:${k}` === A), `the whole room papered: ${d.homeDecorWalls}`);
    assert.equal(d.homeStamping, A);

    // The mouse is unchanged: one click stamps.
    await pickTile(C);
    await page.mouse.click(c1, y);
    await page.waitForTimeout(300);
    d = await data();
    assert.equal(d.homeDecorWalls.split(',').filter((k) => `wall:${k}` === C).length, 1, 'a click papers at once');
    assert.equal(d.homeStamping, C, 'and keeps the swatch picked');
    Object.assign(h, { A, C, c1, w, y });
  });

  it('I1282: Whole room and One section decide, not the spot; pressing the lit one again gives the spot back', async () => {
    const { page, A, C, c1, w, y } = h;
    const press = async (id) => { await page.tap(`[data-wall-paint="${id}"]`); await page.waitForTimeout(200); };
    const lit = () => page.$$eval('[data-wall-paint][aria-pressed="true"]', (n) => n.map((x) => x.dataset.wallPaint));
    const papered = (d, k) => d.homeDecorWalls.split(',').filter((x) => `wall:${x}` === k).length;
    assert.deepEqual(await lit(), [], 'neither is pressed at first');
    for (const id of ['room', 'section']) {
      const box = await page.locator(`[data-wall-paint="${id}"]`).boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= 384 && box.height >= 32, `${id} is on the phone's screen`);
    }
    await press('room');
    await pickTile(A);
    assert.match(await page.textContent('.hb-tray, .homes-bar'), /the whole room changes/);
    await tapAt(c1, y);
    let d = await tapAt(c1, y);
    assert.ok(d.homeDecorWalls.split(',').every((k) => `wall:${k}` === A), 'a section\'s middle papers the whole room');
    await press('section');
    assert.deepEqual(await lit(), ['section']);
    await pickTile(C);
    d = await tapAt(w, y);
    assert.match(d.homeSwatchPreview || '', /@\d+$/, 'an edge lights one section');
    d = await tapAt(w, y);
    assert.equal(papered(d, C), 1);
    await press('section');
    assert.deepEqual(await lit(), []);
    await tapAt(w, y);
    d = await tapAt(w, y);
    assert.ok(d.homeDecorWalls.split(',').every((k) => `wall:${k}` === C), 'the edge is the whole room again');
    await page.tap('#homes-tab-floor');
    await page.waitForTimeout(200);
    assert.equal(await page.locator('[data-wall-paint]').count(), 0, 'a floor has no sections');
  });
});
