/**
 * #918 (desktop 1440x727): inside the house the Map's home card offered House, which does nothing
 * there (/house is silent inside: js/slash-commands.js slashPlan), and no way to the home street.
 * Glitch had /home for the home street and /house for inside (main.js 1873-1882). Now the card has a
 * Home button (/home, "Go to your home street", the command list's own words) and never offers the
 * place you are in, as the apartment button already did (#865): no House in the house, no Home on the
 * home street. Away and in your apartment the card's own button is Teleport home, which is /home
 * there, so Home shows only inside your home (the house, a Tower floor). Return to Ur stays first;
 * Tower and the apartment stay.
 *
 * Browser part: the house at 1440x727 (DPR 2.7, as the report): the card, then Home, then the card
 * on the home street. Holds the browser lock once.
 * Run: node --test tests/map-home-card-918.test.js
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';
import { join } from 'node:path';
import { COMMAND_HELP } from '../public/js/slash-commands.js?v=f6c7864b';
import { MAP_HOME_SHORTCUTS, mapHomeShortcuts, slashCommandsFeature } from '../public/js/features/slash-commands-feature.js?v=a14fa41b';
import { towerApi } from '../public/js/features/home-tower-feature.js?v=a7b4be0e';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const engineAt = (home) => ({
  setData: () => {},
  homeContext: () => home,
  whoIsHere: () => ['Ur'],
  acting: () => false,
  transientInstance: () => false,
});
const labels = (home) => mapHomeShortcuts(engineAt(home)).map((s) => s.label);

afterEach(() => {
  slashCommandsFeature._reset();
  towerApi.state().built = false;
  towerApi.clearFloor();
});

describe('#918 the home card never offers the place you are in', () => {
  it('Home is /home with the command list\'s words, before House and Tower', () => {
    assert.deepEqual(MAP_HOME_SHORTCUTS.map((s) => s.command), ['/home', '/house', '/tower']);
    const help = Object.fromEntries(COMMAND_HELP);
    const home = MAP_HOME_SHORTCUTS[0];
    assert.equal(home.label, 'Home');
    assert.equal(home.tip, 'Go to your home street');
    assert.equal(home.tip, help['/home']);
    assert.equal(MAP_HOME_SHORTCUTS[1].tip, help['/house']);
  });

  it('in the house: Home, no House; on the home street: House, no Home; Tower kept', () => {
    towerApi.state().built = true;
    assert.deepEqual(labels({ owned: true, inHome: true, room: 'interior', place: 'house' }), ['Home', 'Tower']);
    assert.deepEqual(labels({ owned: true, inHome: true, room: 'street', place: 'street' }), ['House', 'Tower']);
    // A Tower floor: both rooms of the house are elsewhere; Tower takes you to its door (/tower).
    assert.deepEqual(labels({ owned: true, inHome: true, room: 'interior', place: 'tower' }), ['Home', 'House', 'Tower']);
    // Away and in the apartment the card's own Teleport home is /home: no second button for it.
    assert.deepEqual(labels({ owned: true, inHome: false, room: 'street', place: null }), ['House', 'Tower']);
    assert.deepEqual(labels({ owned: true, inHome: true, room: 'interior', place: 'apartment' }), ['House', 'Tower']);
    towerApi.state().built = false;
    assert.deepEqual(labels({ owned: true, inHome: true, room: 'interior', place: 'house' }), ['Home']);
    assert.deepEqual(labels({ owned: false, inHome: false, room: 'street' }), []);
  });

  it('Home runs /home: from the house, out to the home street', async () => {
    const trips = [];
    const engine = { ...engineAt({ owned: true, inHome: true, room: 'interior', place: 'house' }), homeTravel: async (step) => { trips.push(step); return { ok: true }; }, pushActivity: () => {}, save: () => {} };
    assert.equal(slashCommandsFeature.mapHomeShortcut('/home', engine), true);
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(trips, ['outside']);
    assert.deepEqual(slashCommandsFeature._state().used, { house: false, tower: false });
  });
});

describe('#918 the Map\'s home card in the house (desktop 1440x727)', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  // The lock is waited for here, outside the case's own timeout.
  before(async () => {
    const { startServer } = await import('../tools/qa/serve.mjs');
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'map-home-card-918', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  it('Return to Ur, Home and no House inside; Home goes out; outside, House and no Home', { timeout: 150_000 }, async () => {
    {
      const ctx = await h.chrome.browser.newContext({ viewport: { width: 1440, height: 727 }, deviceScaleFactor: 2.7 });
      const page = await ctx.newPage();
      page.setDefaultTimeout(20000);
      const card = () => page.evaluate(() => [...document.querySelectorAll('.map-home-card .map-home-actions button')].map((b) => ({
        label: b.textContent.trim(), tip: b.title, shortcut: b.dataset.mapHomeShortcut || '',
      })));
      const dismiss = () => page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (/^(Got it|OK, Good!)$/.test(b.textContent.trim()) && b.offsetParent) b.click(); });
      const openMap = async () => {
        await page.evaluate(() => document.getElementById('map-btn')?.click());
        await page.waitForFunction(() => document.querySelector('.map-home-card .map-home-actions button'));
      };
      await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&homedemo=interior`);
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.homePlace === 'house', null, { timeout: 60_000 });
      await page.waitForTimeout(2500);
      await dismiss();
      await page.waitForTimeout(500);
      await dismiss();

      await openMap();
      const inside = await card();
      assert.equal(inside[0]?.label, 'Return to Ur', 'Return to Ur stays first');
      assert.ok(!inside.some((b) => b.shortcut === 'house'), 'no House in the house');
      const home = inside.find((b) => b.shortcut === 'home');
      assert.ok(home, 'a Home button');
      assert.equal(home.label, 'Home');
      assert.equal(home.tip, 'Go to your home street');

      await page.evaluate(() => document.querySelector('[data-map-home-shortcut="home"]').click());
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.homePlace === 'street', null, { timeout: 20_000 });
      await page.waitForTimeout(800);
      await dismiss();
      await openMap();
      const outside = await card();
      assert.equal(outside[0]?.label, 'Return to Ur');
      assert.ok(outside.some((b) => b.shortcut === 'house'), 'House on the home street');
      assert.ok(!outside.some((b) => b.shortcut === 'home'), 'no Home on the home street');
      await ctx.close();
    }
  });
});
