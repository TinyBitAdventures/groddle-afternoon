/**
 * Report #1173 in Chrome (ours, js/home-fireplace.js): a Fireplace in your own room starts out, a click on it
 * offers Light the fire, and lit it draws its fire: Tiny Speck's own lit fire on the plain Fireplace (its
 * firebox turns from dark to fire-yellow on screen), the Tabletop Fire with the pit's front stones over it
 * on the Camp Fire Pit, both playing their loop, and each gives the night's light only once lit.
 *
 * Run: GRODDLE_BROWSER_LOCK=$HOME/.cache/groddle/locks/browser systemd-run --user --scope -q -p MemoryMax=6G
 *   -p MemorySwapMax=1G -- node --test tests/fireplace-light-1173-browser.test.js (holds the browser lock under 55 s).
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs?v=00000000'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1173 light a Fireplace in the game', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs?v=00000000');
    const { startServer } = await import('../tools/qa/serve.mjs?v=00000000');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'fireplace-light-1173', waitMs: 30 * 60_000 });
    h.kill = setTimeout(() => h.chrome.close(), 54_000);
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 1352, height: 802 }, deviceScaleFactor: 1 });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(20000);
  });
  after(async () => {
    clearTimeout(h.kill);
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  /** Mean warmth (R + G - 2B) and luma of a page box, read from a screenshot. */
  const look = async (b) => {
    const png = await h.page.screenshot();
    return h.page.evaluate(async ({ b64, b }) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = new OffscreenCanvas(img.width, img.height);
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      const px = g.getImageData(Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h)).data;
      let warm = 0;
      let luma = 0;
      for (let i = 0; i < px.length; i += 4) {
        warm += px[i] + px[i + 1] - 2 * px[i + 2];
        luma += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
      }
      const n = px.length / 4;
      return { warm: warm / n, luma: luma / n };
    }, { b64: png.toString('base64'), b });
  };
  const state = () => h.page.evaluate(() => ({ f: globalThis.groddleFireplaces(), data: document.querySelector('canvas').dataset.fireplaces || '' }));

  it('out by default; a click offers Light the fire; lit, the fire draws and plays, and gives light', { timeout: 50_000 }, async () => {
    await h.page.goto(`http://127.0.0.1:${h.server.address().port}/play/?resetgame=1&fresh=1&autostart=1&questoffer=off&hstip=0&prompt=off&homedemo=decorate&homesegments=8&homefiredemo=plain,720&homefirelit=0&timedemo=day`);
    await h.page.waitForFunction(() => document.querySelector('canvas')?.dataset.homePlace && globalThis.groddleFireplaces?.().length === 2, null, { timeout: 25_000 });
    await h.page.waitForTimeout(800);
    await h.page.keyboard.press('Escape');
    await h.page.waitForFunction(() => /^\d+:0;\d+:0$/.test(document.querySelector('canvas')?.dataset.fireplaces || ''), null, { timeout: 10_000 });
    await h.page.waitForTimeout(800);
    const out = await state();
    const [plain, pit] = out.f;
    assert.equal(plain.upgradeId, '');
    assert.equal(pit.upgradeId, '720');
    for (const f of out.f) {
      assert.equal(f.lit, false, `${f.upgradeId}: out by default`);
      assert.equal(f.fire, null, `${f.upgradeId}: no fire drawn`);
      assert.equal(f.light, 0, `${f.upgradeId}: no light while out`);
    }
    // The plain Fireplace's firebox (the art's 1x px 74..120 across, 78..116 down of 193 x 133).
    const a = plain.art;
    const box = { x: a.x + (78 / 193) * a.w, y: a.y + (80 / 133) * a.h, w: (40 / 193) * a.w, h: (32 / 133) * a.h };
    const before = await look(box);

    // A click on it: its menu's first verb is Light the fire.
    await h.page.mouse.click(a.x + a.w / 2, a.y + a.h * 0.6);
    const light = h.page.getByText('Light the fire', { exact: true });
    await light.first().waitFor({ state: 'visible', timeout: 8000 });
    await light.first().click();
    await h.page.waitForFunction(() => /^\d+:1;\d+:0$/.test(document.querySelector('canvas')?.dataset.fireplaces || ''), null, { timeout: 8000 });
    await h.page.waitForTimeout(1500);
    const lit = await state();
    assert.equal(lit.f[0].lit, true);
    assert.equal(lit.f[0].fire, 'ts', 'Tiny Speck\'s own lit fire on the plain Fireplace');
    assert.equal(lit.f[0].playing, true, 'its loop plays');
    assert.ok(lit.f[0].light > 0, 'and it gives light');
    assert.ok(lit.f[0].fireRect && lit.f[0].fireRect.w > 20, 'the fire is drawn on the piece');
    const after = await look(box);
    assert.ok(after.warm > before.warm + 25 && after.luma > before.luma + 15, `the firebox burns: warmth ${before.warm.toFixed(1)} -> ${after.warm.toFixed(1)}, luma ${before.luma.toFixed(1)} -> ${after.luma.toFixed(1)}`);

    // The owner's switch on the Camp Fire Pit: the Tabletop Fire with the front stones over it.
    const res = await h.page.evaluate((id) => globalThis.groddleHomePieces.fire(id, true), pit.id);
    assert.equal(res.ok, true);
    await h.page.waitForTimeout(1200);
    const both = await state();
    assert.equal(both.data.endsWith(':1'), true);
    assert.equal(both.f[1].fire, '708');
    assert.equal(both.f[1].front, true, 'the pit\'s front stones drawn over the fire');
    assert.equal(both.f[1].playing, true);

    // Put out again: the fire goes.
    await h.page.evaluate((id) => globalThis.groddleHomePieces.fire(id, false), plain.id);
    await h.page.waitForTimeout(800);
    const again = await state();
    assert.equal(again.f[0].lit, false);
    assert.equal(again.f[0].fire, null);
    assert.equal(again.f[0].light, 0);
  });
});
