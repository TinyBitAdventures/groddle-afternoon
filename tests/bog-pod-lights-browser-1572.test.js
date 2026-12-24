/**
 * #1572 in the game: Decorate's "Hide lights in this room" in a Fen (Bog) apartment hides the stock lantern of
 * the pod you stand in only; the other pod keeps its light and the wall switch; "Turn all lights in this room
 * off" (the room's switch) turns the shown lanterns off too. Loft layout (&homeapt=bog4), at night.
 *
 * Run: node --test tests/bog-pod-lights-browser-1572.test.js
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1572 hide one room\'s stock lights through Decorate', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'bog-pod-lights-1572', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(20000);
    h.errors = [];
    h.page.on('pageerror', (e) => h.errors.push(e.message));
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  it('the button hides the pod you stand in; the other lantern, the switch and the room switch still work', { timeout: 90_000 }, async () => {
    const { page } = h;
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&awardautoclose=1&timedemo=night&homedemo=decorate&homeapt=bog4`);
    await page.waitForFunction(() => document.querySelector('canvas')?.dataset.homePlace === 'apartment', null, { timeout: 40_000 });
    const data = () => page.evaluate(() => ({ ...document.querySelector('canvas')?.dataset }));
    // I581: the switch is in the Built-in things list.
    await page.locator('[data-bog-list]:visible').first().click();
    const btn = page.locator('[data-bog-fixture="room-lights"]:visible').first();
    await btn.waitFor({ state: 'attached', timeout: 20_000 });
    const pod = await btn.getAttribute('data-bog-pod');
    assert.equal(pod, 'right', 'you arrive in the right pod');
    assert.deepEqual([(await btn.textContent()).trim(), await btn.getAttribute('aria-checked')], ['Lights in this room', 'true']);
    assert.equal((await data()).homeBogLightsHidden, '');
    await btn.click();
    await page.waitForFunction(() => document.querySelector('canvas')?.dataset.homeBogLightsHidden === 'right', null, { timeout: 5000 });
    const after1 = await data();
    assert.equal(after1.homeAptBulb, 'on', 'the left pod\'s lantern still lights, its switch kept');
    assert.equal(await page.locator('[data-bog-fixture="room-lights"]:visible').first().getAttribute('aria-checked'), 'false');
    // The room's switch (Turn all lights in this room off) takes the shown lanterns too.
    await page.evaluate(() => globalThis.groddleHomePieces.roomLights(false));
    await page.waitForFunction(() => document.querySelector('canvas')?.dataset.homeAptBulb === 'off', null, { timeout: 5000 });
    await page.evaluate(() => globalThis.groddleHomePieces.roomLights(true));
    await page.waitForFunction(() => document.querySelector('canvas')?.dataset.homeAptBulb === 'on', null, { timeout: 5000 });
    // And back.
    await page.locator('[data-bog-fixture="room-lights"]:visible').first().click();
    await page.waitForFunction(() => document.querySelector('canvas')?.dataset.homeBogLightsHidden === '', null, { timeout: 5000 });
    assert.deepEqual(h.errors, []);
  });
});
