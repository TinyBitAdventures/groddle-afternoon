/**
 * Report #1855 (I839): a shrine's list of Giants marks each one with an Emblem waiting ("Emblem ready", the
 * words the top bar's favor list has), those first. And furniture given out of home storage asks first (ours):
 * js/shrines.js homeGiftAsk, game.js performShrineDonation; what the pack holds goes as quickly as ever. A
 * Group Hall's shrine is the same window.
 *
 * Browser part: solo, 1440x900, Classic and a phone at 402x812. Holds the browser lock. GRODDLE_SHOTS=<dir> for pictures.
 * Run: node --test tests/shrine-emblem-ready-1855.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EMBLEM_READY } from '../public/js/ui/topbar.js?v=385fa762';
import { createShrineState, donateToShrine, emblemCostFor, homeGiftAsk } from '../public/js/shrines.js?v=79ee825c';
import { storedGoods, takeStored } from '../public/js/home-decor.js?v=715632c8';
import { ensureFurnitureItems } from '../public/js/features/homes-feature.js?v=8e0cbb5e';


const root = join(import.meta.dirname, '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
const BENCH = 'furniture_bench';
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('the question before a gift from home storage', () => {
  before(() => { ensureFurnitureItems(); });
  it('is asked only for what leaves home storage, and names it', () => {
    assert.equal(homeGiftAsk({ [BENCH]: 2 }, BENCH, 2), null, 'the pack holds them all');
    assert.equal(homeGiftAsk({}, '', 1), null);
    const one = homeGiftAsk({}, BENCH, 1);
    assert.equal(one.fromHome, 1);
    assert.match(one.text, /^Give the [A-Z][^?]* from your home storage\?$/);
    assert.deepEqual([one.yes, one.no], ['Give', 'Keep it']);
    assert.match(homeGiftAsk({}, BENCH, 3).text, /^Give 3 [^?]* from your home storage\?$/);
    const both = homeGiftAsk({ [BENCH]: 1 }, BENCH, 3);
    assert.equal(both.fromHome, 2);
    assert.match(both.text, /^Give 2 [^?]* from your home storage, with the 1 from your pack\?$/);
  });

  it('nothing is given past what the player agreed to', () => {
    // The pack's own went elsewhere while the question was up: the gift would take more from home than agreed.
    const state = createShrineState();
    const decor = { storage: { [BENCH]: 3 }, styles: {} };
    const agreed = 1;
    const home = { goods: storedGoods(decor), take: (c, n) => n <= agreed && takeStored(decor, c, n) };
    assert.equal(donateToShrine(state, 'alph', {}, { mood: 0, xp: 0 }, BENCH, 2, { home }).ok, false);
    assert.deepEqual([decor.storage[BENCH], state.donations], [3, 0]);
    assert.match(game, /take: \(cls, n\) => n <= fromHome && features\.query\('homeTakeFurniture', cls, n, engine\) === true/);
    assert.match(game, /doShrineDonation\(target, classTsid, qty, ask\?\.fromHome \|\| 0\);/);
  });
});

describe('at a shrine', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'shrine-emblem-ready-1855', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  for (const [name, ui, opts] of [
    ['Modern', 'modern', { viewport: { width: 1440, height: 900 } }],
    ['Classic', 'classic', { viewport: { width: 1440, height: 900 } }],
    ['a phone', 'modern', { viewport: { width: 402, height: 812 }, hasTouch: true, isMobile: true }],
  ]) {
    it(`${name}: marks the Giants with an emblem waiting; a Bench from home asks, one in the pack does not`, { timeout: 150_000 }, async () => {
      const ctx = await h.chrome.browser.newContext({ deviceScaleFactor: 1, ...opts });
      await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
      const page = await ctx.newPage();
      page.setDefaultTimeout(15_000);
      // This test's own handle on the game's insides.
      await page.route(/\/play\/game\.js|\/game\.js(\?|$)/, async (route) => {
        const res = await route.fetch();
        await route.fulfill({ response: res, body: `${await res.text()}\nglobalThis.qaShrine = { engine, shrineState, inv, features, get interactables() { return interactables; }, openShrinePanel };` });
      });
      const shot = async (n) => { if (process.env.GRODDLE_SHOTS) await page.screenshot({ path: join(process.env.GRODDLE_SHOTS, `shrine-${name.replace(/\W+/g, '-')}-${n}.png`) }); };
      await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&ui=${ui}&homedemo=owned&streetdemo=GA51CGIGKK62NV8&shrinedemo=1&seasondate=2026-11-05`);
      await page.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden') && globalThis.qaShrine, null, { timeout: 60_000 });
      await page.waitForTimeout(1500);
      await page.waitForFunction(() => globalThis.qaShrine.interactables.some((t) => t.classId?.startsWith('npc_shrine_') && t.sprite), null, { timeout: 30_000 });
      await page.waitForTimeout(1200);
      const cost = emblemCostFor(createShrineState(), 'zille');
      await page.evaluate(({ cost, BENCH }) => {
        const q = globalThis.qaShrine;
        Object.assign(q.shrineState.favor, { alph: 120, zille: cost, cosma: cost, pot: cost - 1 });
        q.stored = () => q.features.query('homeStoredFurniture', q.engine)?.[BENCH]?.plain || 0;
        if (q.stored() < 3) q.features.query('homeStoreFurniture', { [BENCH]: 3 - q.stored() }, q.engine);
        q.shrine = q.interactables.find((t) => t.classId?.startsWith('npc_shrine_'));
        q.shrineState.donationsByGiant[q.shrine.state.giantId] = 1; // met before: no introduction over the window (I1663)
        q.openShrinePanel(q.shrine, { via: 'check_favor' });
      }, { cost, BENCH });
      await page.waitForTimeout(500);
      const chips = await page.evaluate(() => {
        const box = document.getElementById('shrine-all-favor').getBoundingClientRect();
        return [...document.querySelectorAll('.shrine-favor-chip')].map((c) => ({ text: c.innerText.replace(/\s+/g, ' ').trim(), seen: c.getBoundingClientRect().right <= box.right + 1 }));
      });
      await shot('1-check-favor');
      assert.equal(chips.length, 11);
      assert.deepEqual(chips.filter((c) => c.text.includes(EMBLEM_READY)).map((c) => c.text.split(' ')[0]), ['Cosma', 'Zille'], 'only those at the target');
      assert.deepEqual(chips.slice(0, 2).map((c) => c.seen), [true, true], 'and in sight without scrolling the row');

      const state = () => page.evaluate((BENCH) => ({
        home: globalThis.qaShrine.stored(),
        pack: globalThis.qaShrine.inv[BENCH] || 0,
        gifts: globalThis.qaShrine.shrineState.donations,
        panel: !document.getElementById('shrine-panel').hidden,
        ask: document.querySelector('#quest-dialogue:not([hidden]) .quest-dialogue-card')?.innerText || '',
      }), BENCH);
      const pick = async () => {
        await page.evaluate((BENCH) => globalThis.qaShrine.openShrinePanel(globalThis.qaShrine.shrine, { item: BENCH }), BENCH);
        const one = page.locator('[data-shrine-qty]');
        // One in the pack, storage folded away: there is no count to choose.
        if (await one.isVisible()) await one.fill('1');
        await page.click('[data-shrine-donate]');
        await page.waitForTimeout(400);
      };
      // Stored furniture folds away under one row until asked for (montuos, Bunny).
      await page.evaluate(() => globalThis.qaShrine.openShrinePanel(globalThis.qaShrine.shrine, {}));
      await page.waitForTimeout(300);
      const fold = () => page.evaluate(() => ({ text: document.querySelector('[data-shrine-more]')?.textContent, open: document.querySelector('[data-shrine-more]')?.getAttribute('aria-expanded'), tiles: document.querySelectorAll('.shrine-tile[data-from-home]').length }));
      const shut = await fold();
      assert.match(shut.text, /^Include unused home furniture \(\d+\)$/);
      assert.deepEqual([shut.open, shut.tiles], ['false', 0]);
      await shot('1b-folded');
      await page.click('[data-shrine-more]');
      const opened = await fold();
      assert.equal(opened.open, 'true');
      assert.equal(opened.tiles, Number(/\d+/.exec(opened.text)[0]), 'the number is what it shows');
      await shot('1c-open');
      const s0 = await state();
      await pick();
      const s1 = await state();
      await shot('2-ask');
      assert.match(s1.ask, /Give the [^?]* from your home storage\?/);
      assert.deepEqual([s1.home, s1.gifts], [s0.home, s0.gifts]);
      await page.locator('#quest-dialogue button', { hasText: 'Keep it' }).first().click();
      await page.waitForTimeout(400);
      const s2 = await state();
      assert.deepEqual([s2.home, s2.gifts, s2.panel], [s0.home, s0.gifts, true], 'kept, and back at the shrine');
      await page.click('[data-shrine-donate]');
      await page.waitForTimeout(400);
      await page.locator('#quest-dialogue button', { hasText: /^Give$/ }).first().click();
      await page.waitForTimeout(500);
      const s3 = await state();
      assert.deepEqual([s3.home, s3.gifts], [s0.home - 1, s0.gifts + 1]);
      // One in the pack: given at once, no question.
      await page.evaluate((BENCH) => { globalThis.qaShrine.inv[BENCH] = 1; globalThis.qaShrine.shrineState.dailyXp = 0; }, BENCH);
      await pick();
      const s4 = await state();
      await shot('3-pack');
      assert.doesNotMatch(s4.ask, /home storage/);
      assert.equal(s4.ask, '');
      assert.deepEqual([s4.home, s4.pack, s4.gifts], [s3.home, 0, s3.gifts + 1]);

      await ctx.close();
    });
  }
});
