/**
 * The House Radio in a real page (report #782; rules in js/house-radio.js, tests/house-radio.test.js):
 * 1. the owner buys it from the Vine Radio's Choose music, goes home to decorate, places it from the
 *    tray, hears the street radio's music in the house, upstairs, and through the front door both
 *    ways with no restart (the same radio:<key> carries on, #474);
 * 2. a visitor let in hears it, and "Hear street music instead" gives them the house's own music.
 * Run: node --test tests/house-radio-page.test.js (it takes the one-browser lock itself).
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

let playwright = null;
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }

const LOCK_WAIT_MS = 30 * 60_000;
const BASE_Q = 'autostart=1&questoffer=off&hstip=0';

async function bootPage(tab, base, q) {
  await tab.goto(`${base}/play/?${q}`);
  await tab.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 90_000 });
  await tab.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click(); });
}

const canvasData = (tab) => tab.evaluate(() => ({ ...document.querySelector('canvas')?.dataset }));
const music = (tab) => tab.evaluate(() => window.groddleQA?.audio?.state?.() || {});
const waitData = (tab, key, value, timeout = 30_000) => tab.waitForFunction(([k, v]) => document.querySelector('canvas')?.dataset[k] === v, [key, value], { timeout });

/** Stands beside a target (classId) and clicks it, as a player does, until its verb menu opens. */
async function openMenu(tab, classId) {
  const find = () => tab.evaluate((c) => window.groddleQA.snapshot().interactables.find((x) => x.classId === c) || null, classId);
  const t = await find();
  assert.ok(t, `a ${classId} to click`);
  await tab.evaluate(([x, y]) => window.groddleQA.placeAvatar(x - 60, y - 10), [t.x, t.y]);
  await tab.waitForTimeout(500);
  const at = await find();
  await tab.mouse.click(at.page.x, at.page.y);
  await tab.waitForSelector('#verb-menu:not([hidden]) .vm-row', { timeout: 10_000 });
}
const chooseVerb = (tab, id) => tab.click(`#verb-menu .vm-row[data-verb="${id}"]`);

/**
 * The QA top-up from a fresh 1,250 to 5,000 currants is a gain past 2,022, so the next currant poll
 * (about 5 s on) wins Pennypincher (inc_stats.js stats_add_currants), and its award screen would take
 * the next click on the canvas. It once fell inside the badges' first look, which only notes the
 * balance; since #879 (landing d8954507e37) that look runs at the start. Take the award, as a player does.
 */
async function takePennypincher(tab) {
  await tab.waitForSelector('#award-screen:not([hidden]) [data-award-next]:not([hidden])', { timeout: 15_000 });
  assert.equal((await tab.textContent('#award-screen [data-award-title]')).trim(), 'Pennypincher');
  for (let i = 0; i < 4 && await tab.evaluate(() => !document.getElementById('award-screen')?.hidden); i += 1) {
    await tab.click('#award-screen [data-award-next]');
    await tab.waitForTimeout(800);
  }
  assert.equal(await tab.evaluate(() => document.getElementById('award-screen')?.hidden), true, 'the award screen is closed');
}

describe('#782 the House Radio in a real page', { skip: (!playwright && 'no playwright') || (process.env.GRODDLE_TEST_PURE === '1' && 'GRODDLE_TEST_PURE') }, () => {
  let br = null;
  let server = null;
  let base = '';
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public'), port: 0 });
    base = `http://127.0.0.1:${server.port}`;
    try {
      br = await openBrowser({ label: '#782 house radio test', waitMs: LOCK_WAIT_MS });
    } catch (e) { console.error(`no browser: ${e.message}`); br = null; }
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await br?.close();
    await server?.stop();
  });

  it('buy it, place it, hear it upstairs, and walk through the door with no restart', { timeout: 300_000 }, async (t) => {
    if (!br) { t.skip('no browser'); return; }
    const ctx = await br.browser.newContext({ viewport: { width: 1352, height: 802 } });
    const tab = await ctx.newPage();
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    try {
      // The Vine Radio stands on the home street playing Groddle Forest; the house has a second floor.
      await bootPage(tab, base, `${BASE_Q}&fresh=1&resetgame=1&homedemo=home&radiodemo=play:region:56`);
      await waitData(tab, 'radioPlaying', 'region:56');
      await bootPage(tab, base, `${BASE_Q}&homedemo=interior&homefloordemo=built&radiodemo=owned&sound=1`);
      await waitData(tab, 'homeFloors', '2');
      await tab.waitForTimeout(1500);
      assert.equal((await music(tab)).theme?.startsWith('radio:'), false, 'no House Radio yet: the house plays its own music');
      await tab.evaluate(() => window.groddleQA.hudStats({ currants: 5000 }));
      await takePennypincher(tab);

      // Out to the street, where the Vine Radio plays; its Choose music has the House Radio's row.
      await openMenu(tab, 'home_door');
      await chooseVerb(tab, 'leave_house');
      await waitData(tab, 'radio', 'own');
      await tab.waitForTimeout(1500); // the door's transition
      await openMenu(tab, 'vine_radio');
      await chooseVerb(tab, 'radio_choose');
      await tab.waitForSelector('#vine-radio-panel:not([hidden]) [data-vr-buy][data-state="offer"]', { timeout: 10_000 });
      assert.match(await tab.textContent('#vine-radio-panel [data-vr-buy]'), /House Radio.*2,000/s);
      await tab.click('#vine-radio-panel [data-vr-buy-go]');
      await tab.waitForSelector('#vine-radio-panel [data-vr-buy][data-state="another"]', { timeout: 10_000 });
      assert.equal((await tab.evaluate(() => window.groddleQA.hudStats({}))).currants, 3000);
      // #995: no cap, so the row offers another at once, and says where the first waits.
      assert.match(await tab.textContent('#vine-radio-panel [data-vr-buy]'), /Another House Radio.*2,000.*One waits in your furniture · place it in Decorate/s);

      // Go home and decorate: Decoration Mode on the radios, then place it from its tile.
      await tab.click('#vine-radio-panel [data-vr-buy-decorate]');
      await waitData(tab, 'homeMode', 'decorate');
      await waitData(tab, 'homeTray', 'furniture:radios');
      await tab.waitForTimeout(800);
      await tab.click('[data-furniture="furniture_house_radio"]');
      const c = await tab.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
      await tab.mouse.move(c.x + c.w * 0.55, c.y + c.h * 0.6);
      await tab.waitForTimeout(300);
      await tab.mouse.click(c.x + c.w * 0.55, c.y + c.h * 0.6);
      await tab.waitForTimeout(600);
      assert.ok(await tab.evaluate(() => window.groddleHomePiece('furniture_house_radio')), 'it stands in the room');
      assert.equal(await tab.evaluate(() => document.querySelector('[data-furniture="furniture_house_radio"]')), null, 'its tile is gone: one per house');
      await tab.click('#homes-bar .hb-close');
      await tab.waitForFunction(() => !document.querySelector('canvas')?.dataset.homeMode, null, { timeout: 10_000 });
      await tab.waitForTimeout(2000);

      // The house plays the street radio's music now.
      let d = await canvasData(tab);
      assert.equal(d.houseRadio, 'house');
      assert.equal(d.houseRadioState, 'on:street');
      assert.equal(d.radioPlaying, 'region:56');
      const m0 = await music(tab);
      assert.equal(m0.theme, 'radio:region:56');
      await openMenu(tab, 'furniture_house_radio');
      assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('#verb-menu .vm-row')].map((r) => r.dataset.verb)), ['radio_stop', 'radio_choose', 'radio_examine']);
      assert.match(await tab.textContent('#verb-menu-sub'), /Playing Groddle Forest, same as your street/);
      await tab.keyboard.press('Escape');

      // Upstairs: the same music carries on (no restart).
      await tab.evaluate(() => window.groddleHomeFloor(1, 500));
      await waitData(tab, 'homeFloor', '1');
      await tab.waitForTimeout(1500);
      const m1 = await music(tab);
      d = await canvasData(tab);
      assert.equal(d.houseRadio, 'house');
      assert.equal(m1.theme, 'radio:region:56');
      assert.equal(m1.track, m0.track);
      assert.ok(m1.trackTime > m0.trackTime, `upstairs the track carries on (${m0.trackTime} then ${m1.trackTime})`);

      // Down and out of the front door: the street plays on, from where it was.
      await tab.evaluate(() => window.groddleHomeFloor(0, 1200));
      await waitData(tab, 'homeFloor', '0');
      await tab.waitForTimeout(800);
      const m2 = await music(tab);
      await openMenu(tab, 'home_door');
      await chooseVerb(tab, 'leave_house');
      await waitData(tab, 'radio', 'own');
      await tab.waitForTimeout(800);
      const m3 = await music(tab);
      assert.equal(m3.theme, 'radio:region:56');
      assert.equal(m3.track, m2.track);
      assert.ok(m3.trackTime > m2.trackTime, `out of the door the track carries on (${m2.trackTime} then ${m3.trackTime})`);

      // And back in.
      await openMenu(tab, 'home_door');
      await chooseVerb(tab, 'enter_house');
      await waitData(tab, 'houseRadio', 'house');
      await tab.waitForTimeout(800);
      const m4 = await music(tab);
      assert.equal(m4.theme, 'radio:region:56');
      assert.ok(m4.trackTime > m3.trackTime, `in through the door the track carries on (${m3.trackTime} then ${m4.trackTime})`);
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  it('a visitor let in hears it; "Hear street music instead" gives them the house\'s own music', { timeout: 120_000 }, async (t) => {
    if (!br) { t.skip('no browser'); return; }
    const ctx = await br.browser.newContext({ viewport: { width: 1352, height: 802 } });
    const tab = await ctx.newPage();
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    try {
      await bootPage(tab, base, `${BASE_Q}&fresh=1&resetgame=1&radiodemo=housevisit&sound=1`);
      await waitData(tab, 'houseRadio', 'housevisit');
      await tab.waitForTimeout(2000);
      assert.equal((await canvasData(tab)).radioPlaying, 'region:76');
      assert.equal((await music(tab)).theme, 'radio:region:76');
      await openMenu(tab, 'furniture_house_radio');
      assert.equal(await tab.textContent('#verb-menu-title'), 'Pip\'s House Radio');
      assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('#verb-menu .vm-row')].map((r) => r.dataset.verb)), ['radio_optout', 'radio_examine']);
      await chooseVerb(tab, 'radio_optout');
      await waitData(tab, 'radioOptOut', '1');
      await tab.waitForTimeout(1200);
      assert.equal((await music(tab)).theme?.startsWith('radio:'), false, 'the house\'s own music for this visit');
      await openMenu(tab, 'furniture_house_radio');
      await chooseVerb(tab, 'radio_optin');
      await waitData(tab, 'radioOptOut', '0');
      await tab.waitForTimeout(1200);
      assert.equal((await music(tab)).theme, 'radio:region:76');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
});
