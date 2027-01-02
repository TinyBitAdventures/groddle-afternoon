/**
 * #903 follow-up (iPhone 402x812): three quick Act presses fed a Piggy a whole stack of Allspice. Feed's
 * How many starts on All (js/ui/count-chooser.js COUNT_STARTS.feed), All was the whole stack, and the
 * phone's Act sends Enter, which confirmed the How many.
 *
 * Austin 2026-12-02: "Can we only allow feeding to a max amount, similar to how eating works for
 * players?", and on the decision card: "Act no longer confirms an amount".
 * - Glitch fed up to one stack (npc_piggy.js feed 628-629, "We will only feed one stack, so limit to
 *   stackmax"), but past the first only a crop did more (plops, 721-727: round(count / 3) seeds); any
 *   other food gave the same 2 XP once (671-674). A Batterfly's food counter went back to 0 at its top
 *   Guano (npc_batterfly.js 796-818), so food past it did nothing. Eating stops at full energy
 *   (include/food.js food_eat 105-116). Max is now what still does something (js/animal-husbandry.js
 *   piggyFeedMax, batterflyFeedMax; js/animals.js pickerMaxCount).
 * - In a How many, Act's press and drag leave the amount alone (game.js howManyOnScreen,
 *   howManyActMenu); a real tap on the button confirms.
 *
 * The browser part runs WebKit (Safari's engine, R52) in an iPhone 15 Pro context at 402 x 812, touch,
 * holding the browser lock (GRODDLE_BROWSER_LOCK). Fails on 673e055a6c3.
 * Run: node --test tests/feed-max-act-903.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
import { ensureItem } from '../public/js/inventory.js?v=f2b875a0';
import { PIGGY_FUSSY_LINES, piggyFussyLine, feedPiggyStack, guanoForFoodCounter } from '../public/js/animal-husbandry.js?v=5b1b40c5';
import { feedAnimal, pickerMaxCount } from '../public/js/animals.js?v=ff50a89d';

// What the game's item catalog says of Allspice (all_spice.js: stackmax 250, base_cost 3).
ensureItem('all_spice', { label: 'Allspice', namePlural: 'Allspices', baseCost: 3, stackMax: 250, tags: ['food'] });

describe('#903: a Feed takes no more than still does something', () => {
  it('a Piggy: one of anything but a crop, however many you hold', () => {
    assert.equal(pickerMaxCount('npc_piggy', 'all_spice', { all_spice: 250 }), 1, 'Allspice past the first did nothing in Glitch');
    assert.equal(pickerMaxCount('npc_piggy', 'cherry', { cherry: 40 }), 1);
    assert.equal(pickerMaxCount('npc_piggy', 'meat', { meat: 12 }), 1);
  });

  it('a Piggy: up to a stack of a crop, whose count feeds the plops', () => {
    assert.equal(pickerMaxCount('npc_piggy', 'potato', { potato: 200 }), 80);
    assert.equal(pickerMaxCount('npc_piggy', 'potato', { potato: 9 }), 9);
    assert.equal(pickerMaxCount('npc_piggy', 'pumpkin', { pumpkin: 40 }), 11);
  });

  it('the feed itself takes one Allspice even when asked for the stack', () => {
    const inv = { all_spice: 250 };
    const res = feedAnimal('npc_piggy', { hunger: 2 }, inv, 'all_spice', 250);
    assert.equal(res.ok, true);
    assert.equal(res.count, 1);
    assert.equal(inv.all_spice, 249);
    assert.equal(feedPiggyStack({ hunger: 0 }, 'all_spice', 250).count, 1);
    // Austin 2027-01-01 (#2305): it grumbles about food that is no crop, and never about a crop or a herb.
    assert.ok(PIGGY_FUSSY_LINES.includes(res.says));
    for (const cls of ['potato', 'pumpkin', 'rookswort']) assert.equal(piggyFussyLine(cls), '', cls);
    for (const r of [0, 0.5, 0.999999, 1]) assert.ok(piggyFussyLine('bean', () => r));
    // A crop still feeds the plops: 9 Potatoes is 3 seeds (round(9 / 3)).
    const crop = feedPiggyStack({ hunger: 0 }, 'potato', 9);
    assert.equal(crop.count, 9);
    assert.deepEqual(crop.plops, [{ type: 'seed_potato', num: 3 }]);
  });

  it('a Batterfly: up to its top Guano from where its counter is', () => {
    const inv = { all_spice: 250, meat: 30 };
    // 100 base cost gives the most (3 Guano); Allspice is 3 a unit: 34 reach it.
    assert.equal(pickerMaxCount('npc_batterfly', 'all_spice', inv, { state: { foodCounter: 0 } }), 34);
    assert.equal(guanoForFoodCounter(34 * 3).guano, 3);
    assert.equal(guanoForFoodCounter(33 * 3).guano, 2, 'one fewer falls short of the top');
    // Fed some already: only the rest.
    assert.equal(pickerMaxCount('npc_batterfly', 'meat', inv, { state: { foodCounter: 40 } }), 6);
    // The Guano cards move the top: 50 with batterfly_bonus_guano, 80 (5 Guano) with _2.
    assert.equal(pickerMaxCount('npc_batterfly', 'meat', inv, { state: { foodCounter: 0 }, upgrades: ['batterfly_bonus_guano'] }), 5);
    assert.equal(pickerMaxCount('npc_batterfly', 'meat', inv, { state: { foodCounter: 0 }, upgrades: ['batterfly_bonus_guano', 'batterfly_bonus_guano_2'] }), 8);
    // Never more than you hold.
    assert.equal(pickerMaxCount('npc_batterfly', 'all_spice', { all_spice: 5 }, { state: { foodCounter: 0 } }), 5);
  });
});

let devices = null;
try { await import('../tools/qa/playwright-env.mjs'); devices = (await import('playwright')).devices; } catch { /* no Playwright */ }

const root = join(import.meta.dirname, '..');
const CANVAS = 'canvas[aria-label="Groddle game world"]';
const PLAY = '/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&seasonnotice=off&awardautoclose=400&animaldemo=piggy&animalrank=2&animalreset=1&animalroll=0.5&foodonly=1';

describe('#903 on a phone: Act beside a Piggy', { skip: !devices && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.base = `http://127.0.0.1:${h.server.address().port}`;
    h.browser = await openBrowser({ engine: 'webkit', label: 'feed-max-act-903', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await h.browser?.close();
    await h.server?.stop?.();
  });

  const open = async (food, count) => {
    const viewport = { width: 402, height: 812 };
    const ctx = await h.browser.browser.newContext({ ...devices['iPhone 15 Pro'], viewport, screen: viewport, reducedMotion: 'reduce' });
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(`${h.base}${PLAY}&fooddemo=${food}&foodcount=${count}`);
    await page.waitForFunction(() => document.getElementById('overlay')?.classList.contains('hidden') && document.querySelector('[data-touch-act]'), null, { timeout: 60_000 });
    await page.waitForTimeout(1200);
    return { ctx, page };
  };
  const look = (page) => page.evaluate((s) => {
    const shown = (el) => Boolean(el) && el.getClientRects().length > 0;
    const c = document.querySelector(s);
    return {
      qty: shown(document.getElementById('feed-picker-qty')) ? document.getElementById('feed-picker-qty-input')?.value : null,
      act: document.querySelector('[data-touch-act]')?.textContent?.trim(),
      result: c?.dataset.feedPickerResult || '',
      fed: (document.body.textContent.match(/You fed the [^.]*\./g) || []),
    };
  }, CANVAS);
  /** A badge's award card (a fresh game earns some) closes on its own (awardautoclose); a tap waits for it. */
  const clear = (page) => page.waitForFunction(() => !document.querySelector('#award-screen.is-visible'), null, { timeout: 30_000 });
  /** Act opens the Piggy's menu; a tap on its Feed row asks Feed what? (the trace's steps). */
  const toFeedWhat = async (page) => {
    await clear(page);
    await page.tap('[data-touch-act]');
    await page.waitForTimeout(350);
    await clear(page);
    await page.locator('#verb-menu button', { hasText: /feed/i }).first().tap();
    await page.waitForTimeout(350);
  };

  it('six quick Act presses on Feed what? feed one Allspice, never the stack', async () => {
    const { ctx, page } = await open('all_spice', 250);
    try {
      await toFeedWhat(page);
      for (let i = 0; i < 6; i += 1) {
        await clear(page);
        await page.tap('[data-touch-act]');
        await page.waitForTimeout(350);
      }
      await page.waitForTimeout(3000);
      const s = await look(page);
      assert.ok(!s.fed.some((line) => /\d{2,} Allspices/.test(line)), `fed a stack: ${s.fed.join(' | ')}`);
      assert.ok(s.fed.length <= 1 && s.fed.every((line) => /1 Allspice\./.test(line)), `fed: ${s.fed.join(' | ')}`);
    } finally {
      await ctx.close();
    }
  });

  it('in a How many, Act changes and confirms nothing; a tap on the button feeds', async () => {
    const { ctx, page } = await open('potato', 80);
    try {
      await toFeedWhat(page);
      await page.tap('[data-touch-act]'); // chooses the lit Potato: How many opens on All
      await page.waitForTimeout(350);
      const asked = await look(page);
      assert.equal(asked.qty, '80', 'How many opens on the stack (Feed starts on All)');
      for (let i = 0; i < 3; i += 1) {
        await page.tap('[data-touch-act]');
        await page.waitForTimeout(350);
      }
      const held = await look(page);
      assert.equal(held.qty, '80', 'Act left the How many open and the amount alone');
      assert.deepEqual(held.fed, [], 'Act fed nothing');
      assert.equal(held.act, 'Locked', 'Act shows it does not choose here');
      await clear(page);
      await page.tap('#feed-picker-qty-one');
      await page.waitForTimeout(3000);
      const done = await look(page);
      assert.equal(done.qty, null);
      assert.ok(done.fed.some((line) => /fed the Piggy 1 Potato\./.test(line)), `fed: ${done.fed.join(' | ')}`);
    } finally {
      await ctx.close();
    }
  });
});
