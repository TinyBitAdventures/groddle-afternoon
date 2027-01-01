/**
 * A model home bought, lived in and sold in the real page, on a street that waits to open (own-a-model-home, ours,
 * 2026-12-26): this checkout's public/ served, with the waiting streets put in by tools/waiting-streets.mjs routeWaiting
 * (nothing in the shipped game names them). Solo, one Chrome behind the browser lock.
 *
 * Run: GRODDLE_BROWSER_LOCK=<lock> node --test tests/model-home-door-browser.test.js   (GRODDLE_SHOTS=<dir> keeps pictures)
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { buildWaiting, routeWaiting } from '../tools/waiting-streets.mjs';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }
const STREET = 'GQRAM1100BLOCK1';
const shots = process.env.GRODDLE_SHOTS || '';

describe('a model home of your own, from its street (solo)', { skip: !chromium && 'no playwright' }, () => {
  it('buy it by its question, go in, come out where you went in, and sell it for half', { timeout: 1_800_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const waiting = buildWaiting();
    // Exercise open-for-sale estate buying/selling even while Alakol Estates ships Coming Soon (W184).
    const openEstate = JSON.parse(waiting.files[`${STREET}.json`] || (await import('node:fs')).readFileSync(join(root, `public/assets/streets/${STREET}.json`), 'utf8'));
    delete openEstate.quarter.soon;
    waiting.files[`${STREET}.json`] = `${JSON.stringify(openEstate)}\n`;
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    const errors = [];
    try {
      const chrome = await openBrowser({ label: 'model home door', waitMs: 1_500_000 });
      try {
        const ctx = await chrome.browser.newContext({ viewport: { width: 1440, height: 900 } });
        await routeWaiting(ctx, waiting);
        const tab = await ctx.newPage();
        tab.on('pageerror', (e) => errors.push(String(e)));
        const up = () => tab.waitForFunction(() => document.getElementById('overlay')?.classList.contains('hidden') && window.groddleQA?.snapshot?.()?.street?.tsid, null, { timeout: 60_000 });
        const at = () => tab.evaluate(() => window.groddleQA.snapshot().street?.tsid || '');
        const state = () => tab.evaluate(() => { const s = window.groddleQuarter.state; return { model: s.slice.model || null, last: s.last }; });
        const shot = (name) => (shots ? tab.screenshot({ path: join(shots, `${name}.png`) }) : null);
        const onScreen = (text) => tab.getByText(text, { exact: false }).filter({ visible: true }).first();
        const house = async () => { await tab.mouse.click(1000, 440); await tab.waitForTimeout(700); };

        // A home street of one's own first (a front leads to it), then the street of model homes with a purse to buy one.
        await tab.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&homedemo=interior`);
        await up();
        await tab.waitForTimeout(2500);
        await tab.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&streetdemo=${STREET}&quartercurrants=250000&quarterbonus=1`);
        await up();
        await tab.waitForFunction(() => window.groddleQuarter, null, { timeout: 20_000 });
        await tab.waitForTimeout(1200);
        assert.equal(await at(), STREET);

        await house();
        await onScreen('Buy this home').click();
        await onScreen('Sells back for half').waitFor({ timeout: 8000 });
        await shot('model-1-ask');
        assert.equal((await state()).model, null, 'nothing before yes');
        await tab.locator('.quest-dialogue button').filter({ hasText: /^Yes|^Buy/ }).filter({ visible: true }).first().click();
        await tab.waitForFunction(() => window.groddleQuarter.state.slice.model, null, { timeout: 8000 });
        assert.deepEqual((await state()).model, { street: STREET, lot: 1116, paid: 200000, room: 1 });
        // Homesteader's card, for a first home.
        await onScreen('OK, Good!').waitFor({ timeout: 20_000 });
        for (let i = 0; i < 10 && await onScreen('OK, Good!').count(); i += 1) {
          await onScreen('OK, Good!').click({ timeout: 2000 }).catch(() => {});
          await tab.waitForTimeout(600);
        }

        await house();
        await shot('model-2-yours');
        await onScreen('Enter your estate').click();
        await tab.waitForFunction(() => /^RH_HOME_MODEL/.test(window.groddleQA.snapshot().street?.tsid || ''), null, { timeout: 25_000 });
        // A click on the loading card goes nowhere: on a busy machine it is still fading after a fixed wait.
        await tab.waitForFunction(() => !(Number(document.documentElement.dataset.streetCards) > 0), null, { timeout: 25_000 });
        await tab.waitForTimeout(2500);
        await shot('model-3-inside');
        assert.equal(await at(), 'RH_HOME_MODEL_1');

        // Out by the front door you came in at (one click goes, as an apartment's).
        await tab.mouse.click(1030, 350);
        await tab.waitForFunction((t) => window.groddleQA.snapshot().street?.tsid === t, STREET, { timeout: 25_000 });
        await tab.waitForTimeout(1200);
        await shot('model-3-out');

        // And after a reload.
        await tab.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&streetdemo=${STREET}`);
        await up();
        await tab.waitForTimeout(1500);
        assert.equal((await state()).model?.lot, 1116, 'kept in the save');
        await house();
        await onScreen('Sell this home').click();
        await tab.locator('.quest-dialogue button').filter({ hasText: 'Sell for 100,000 currants' }).waitFor({ timeout: 8000 });
        await tab.waitForTimeout(1200); // the red button arms first
        await shot('model-4-sell');
        await tab.locator('.quest-dialogue button').filter({ hasText: 'Sell for 100,000 currants' }).click();
        await tab.waitForFunction(() => !window.groddleQuarter.state.slice.model?.lot, null, { timeout: 8000 });
        assert.match((await state()).last, /You sold 1116 Alakol Estates for 100,000 currants/);
        await tab.waitForTimeout(500);
        await shot('model-5-sold');
        assert.deepEqual(errors, []);
      } finally {
        await chrome.close();
      }
    } finally {
      server.close();
    }
  });
});
