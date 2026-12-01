/**
 * Make more after eating (Austin, 2026-12-01, live v0.87.0, desktop Modern): a big Crush Sparkly batch
 * took energy to 2, so the finished pane showed "Make more Crush Sparkly" greyed out and the footer
 * "Uses 3 energy · energy now 2". Eating from the top bar raised energy to 182, but the pane kept
 * "energy now 2" and Make more stayed off until the window was closed and opened again.
 *
 * Cause: refreshPackPanels (game.js), the one place open windows follow the pack, energy and tool wear
 * (packStamp), skipped the Make window whenever its finished pane was up, and nothing else redrew it.
 * Now the finished pane keeps its words and redraws only what can change: Make more (on or off, with
 * the reason) and the footer's energy line (refreshMakeResult).
 *
 * Glitch: MakingDialog.as listened to the player's stats (registerCBProp(onStatsChange, "pc", "stats"),
 * 185 and 707-718) and set every Make button again on a change, so eating turned Make back on with the
 * window open. (Its Make more, 105-113 and 355, was never greyed: it went back to the recipe.)
 * Siblings fixed the same way, through refreshPackPanels' packChanged: the Home Tower project panel's
 * Work and "you have", and the Map's Teleportation card's Teleport buttons.
 * Run: node --test tests/make-more-live.test.js
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canCraftAgain, craftRecipeBatch, ensureMakingItems, loadRecipeCatalogFromFile, recipeEnergyCost, RECIPE_CATALOG } from '../public/js/making.js?v=7137aa16';
import { addItem } from '../public/js/inventory.js?v=3be7988a';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
const fnSrc = (name) => {
  const at = game.indexOf(`function ${name}(`);
  return at < 0 ? '' : game.slice(at, game.indexOf('\n}\n', at) + 2);
};

describe('Make more follows the same energy rule as Make (inc_making.js: refused when energy_cost >= energy)', () => {
  it('energy equal to the cost is not enough, one more is', async () => {
    await loadRecipeCatalogFromFile(join(root, 'public/assets/content/recipes.json'));
    ensureMakingItems();
    const recipe = RECIPE_CATALOG.crush_sparkly;
    assert.ok(recipe, 'the recipe catalog is loaded');
    const learned = ['refining_1'];
    const cost = recipeEnergyCost(recipe, learned);
    const inv = {};
    addItem(inv, 'ore_grinder', 1);
    addItem(inv, 'sparkly', 5);
    addItem(inv, 'bag_elemental_pouch', 1);
    const opts = { learned, requireSkill: true, requireTool: true };
    assert.equal(canCraftAgain(inv, { energy: cost }, 'crush_sparkly', opts), false, 'Make would refuse this, so Make more is off');
    assert.equal(canCraftAgain(inv, { energy: cost + 1 }, 'crush_sparkly', opts), true);
    // The finished batch says the same.
    const pc = { energy: cost * 2 + 1, xp: 0, imagination: 0 };
    const batch = craftRecipeBatch(inv, pc, 'crush_sparkly', 1, opts);
    assert.equal(batch.ok, true, batch.msg);
    assert.equal(pc.energy, cost + 1);
    assert.equal(batch.result.canMakeMore, true);
    const low = { energy: cost * 2, xp: 0, imagination: 0 };
    const again = craftRecipeBatch(inv, low, 'crush_sparkly', 1, opts);
    assert.equal(low.energy, cost);
    assert.equal(again.result.canMakeMore, false);
  });
});

describe('the finished pane follows energy, the pack and tool wear (refreshPackPanels)', () => {
  it('a stamp change over the finished pane redraws Make more and the footer, never the result text', () => {
    const fn = fnSrc('refreshPackPanels');
    assert.match(fn, /refreshMakeResult\(stamp\)/);
    const live = fnSrc('refreshMakeResult');
    assert.match(live, /syncMakeMore\(resEl, key\)/);
    assert.match(live, /makeEnergyLine\(key\)/);
    assert.match(live, /packPanelStamps\.make = stamp/);
    const more = fnSrc('syncMakeMore');
    assert.match(more, /\[data-mr-more\]/);
    assert.match(more, /canCraftAgain\(inv, pc, key, opts\)/);
    assert.match(more, /makeBlockedLine\(/, 'off says why');
    // The pane is drawn with the same rule.
    assert.match(fnSrc('showMakeResult'), /syncMakeMore\(resEl, key\)/);
    // One footer line for the recipe and its finished pane.
    assert.match(fnSrc('renderMakePanel'), /makeEnergyLine\(makeSelected\)/);
  });
});

describe('siblings: other open windows that turn an action off on energy follow it too', () => {
  const read = (p) => readFileSync(join(root, 'public', p), 'utf8');
  it('the Home Tower project panel redraws on packChanged (not under a count being typed)', () => {
    const src = read('js/features/home-tower-feature.js');
    assert.match(src, /packChanged\(engine\) \{\s*if \(!panel \|\| panel\.hidden \|\| panelMode !== 'project'\) return;[\s\S]{0,200}renderPanel\(engine\);/);
  });
  it('the Map\'s Teleportation card sets its Teleport buttons again on packChanged', () => {
    const src = read('js/features/teleportation-feature.js');
    assert.match(src, /packChanged\(engine\) \{\s*syncMapCard\(engine\);/);
    assert.match(src, /function syncMapCard\(engine\) \{[\s\S]*?teleportBlock\(engine, targets\.get\(go\.dataset\.teleportPoint\), cost, cooling\)/);
    assert.match(src, /\(Number\(engine\.pc\.energy\) \|\| 0\) <= cost\) return "You don't have enough energy\."/);
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('in Chrome (1352x802 Modern): grind until energy runs low, eat from the top bar, Make more comes back', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let chrome = null;
  let server = null;
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'make-more-live test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  it('the footer shows the new energy and Make more turns on, with the window left open', { timeout: 150_000 }, async () => {
    const base = `http://127.0.0.1:${server.address().port}`;
    const ctx = await chrome.browser.newContext({ viewport: { width: 1352, height: 802 } });
    // The second load starts with low energy (the saved game, as after a long day of grinding).
    await ctx.addInitScript(() => {
      const low = sessionStorage.getItem('test-energy');
      const key = 'groddle_player_state_v1';
      if (!low || !localStorage.getItem(key)) return;
      const save = JSON.parse(localStorage.getItem(key));
      save.player.energy = Number(low);
      localStorage.setItem(key, JSON.stringify(save));
      sessionStorage.removeItem('test-energy');
    });
    const tab = await ctx.newPage();
    tab.setDefaultTimeout(8000);
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    const booted = () => tab.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden') && window.groddlePack?.grant, null, { timeout: 60_000 });
    await tab.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&resetgame=1`);
    await booted();
    await tab.evaluate(() => {
      window.groddlePack.grant('sparkly', 30);
      window.groddlePack.grant('bag_elemental_pouch', 1);
      window.groddlePack.grant('sammich', 3);
    });
    await tab.waitForFunction(() => /"sparkly"/.test(localStorage.getItem('groddle_player_state_v1') || '') && /"sammich"/.test(localStorage.getItem('groddle_player_state_v1') || ''), null, { timeout: 30_000 });
    await tab.evaluate(() => sessionStorage.setItem('test-energy', '14'));
    await tab.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0`);
    await booted();
    assert.equal(Math.floor(await tab.evaluate(() => window.groddleQA.snapshot().player.energy)), 14);
    await tab.evaluate(() => {
      for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click();
    });

    // Make: find Crush Sparkly, Max, Make.
    await tab.click('#make-btn');
    await tab.fill('#make-search', 'Crush Sparkly');
    await tab.click('#make-list [data-make-recipe="crush_sparkly"]');
    await tab.click('#make-panel [data-mq="max"]');
    await tab.click('#make-panel [data-make-go]');
    await tab.waitForSelector('#make-result:not([hidden]) [data-mr-more]', { timeout: 60_000 });
    const meta = () => tab.textContent('#make-meta');
    const before = await tab.evaluate(() => ({ energy: Math.floor(window.groddleQA.snapshot().player.energy), more: document.querySelector('[data-mr-more]').disabled, why: document.querySelector('[data-mr-more]').title }));
    assert.ok(before.energy <= 4, `energy ran low (${before.energy})`);
    assert.equal(before.more, true, 'Make more is off at low energy');
    assert.match(await meta(), new RegExp(`energy now ${before.energy}$`));

    // Eat from the top bar's energy, the Make window still open.
    await tab.click('header.top-bar .meta-pill.energy');
    await tab.click('#vitals-menu [data-vital-use="sammich"]');
    await tab.waitForFunction((e) => window.groddleQA.snapshot().player.energy > e + 10, before.energy);
    const after = await tab.evaluate(() => Math.floor(window.groddleQA.snapshot().player.energy));
    await tab.waitForFunction(() => document.querySelector('[data-mr-more]')?.disabled === false, null, { timeout: 5000 }).catch(() => {});
    assert.equal(await tab.evaluate(() => document.getElementById('make-result')?.hidden), false, 'the finished pane is still up');
    assert.equal(await tab.evaluate(() => document.querySelector('[data-mr-more]').disabled), false, 'Make more is on again');
    assert.match(await meta(), new RegExp(`energy now ${after}$`), 'the footer shows the energy after eating');
    // And it makes: back to the recipe at quantity 1.
    await tab.click('[data-mr-more]');
    await tab.waitForSelector('#make-panel [data-make-go]:not([disabled])');
    assert.deepEqual(errors, []);
    await ctx.close();
  });
});
