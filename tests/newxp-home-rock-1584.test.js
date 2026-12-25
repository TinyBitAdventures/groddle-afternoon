/**
 * #1584/#1585: a new player at the tutorial's house stage said "Give me a minute", walked into the
 * house and back out, and the Magic Rock was gone: runHouse made it once, the street change dropped
 * it (onStreetClear) and nothing made it again, while the tutorial hold kept them home. The island's
 * home wrap-up rock (and its On to the Big Time offer) had the same shape. Glitch made the rock
 * again on entering the street (newxp_house_exterior.js playerEnterCallback 9-18, createRock 43-50).
 * Now run.data.homeRock keeps the rock's step and homeRockTick makes it again back on the home street.
 * Run: node --test tests/newxp-home-rock-1584.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const gsjs = join(root, '..', 'glitch-GameServerJS');
const { homeRockSpot } = await import('../public/js/features/newxp-feature.js?v=34e8d719');
const feature = readFileSync(join(root, 'public/js/features/newxp-feature.js'), 'utf8');

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1584 the home rock is kept in the run, not made once', () => {
  it('a street change keeps the home rock\'s step and drops only its sprite', () => {
    const clear = feature.slice(feature.indexOf('  onStreetClear(engine) {'), feature.indexOf('  ecologyOverride('));
    assert.match(clear, /run\.data\.homeRock\.npc = null;/);
    assert.doesNotMatch(clear, /run\.data\.homeRock = null/);
  });
  it('runHouse and homeWrapUp talk through homeRockTalk (waits for the rock again)', () => {
    for (const name of ['async function runHouse(', 'async function homeWrapUp(']) {
      const start = feature.indexOf(name);
      const body = feature.slice(start, feature.indexOf('\n}\n', start));
      assert.match(body, /homeRockTalk\(t, LINES\./, name);
      assert.doesNotMatch(body, /await talk\(t, rock,/, name);
    }
  });
  it('a rock made again stands clear of the street\'s other things (a delivery box, the mailbox)', () => {
    const at = (x, extra = {}) => ({ sprite: { x }, ...extra });
    const engine = (things) => ({ street: { bounds: { l: 0, r: 2000 } }, interactables: things });
    assert.equal(homeRockSpot(engine([]), 700), 700);
    assert.equal(homeRockSpot(engine([at(710)]), 700), 820);
    assert.equal(homeRockSpot(engine([at(710), at(830)]), 700), 580);
    // Its own (a tutorial thing) does not count; the street's ends hold it.
    assert.equal(homeRockSpot(engine([at(700, { featureId: 'newxp' })]), 700), 700);
    assert.equal(homeRockSpot(engine([]), 5000), 1920);
  });
  it('cites newxp_house_exterior.js', { skip: !existsSync(gsjs) && 'no GSJS checkout' }, () => {
    const loc = readFileSync(join(gsjs, 'locations/newxp_house_exterior.js'), 'utf8').split('\n');
    assert.match(loc[9], /var rock = this\.findFirst\('magic_rock'\)/);
    assert.match(loc[11], /this\.apiSetTimerX\('createRock', 2\*1000, pc\)/);
  });
});

/** In the page: the snapshot bits this test reads. */
const look = () => {
  const snap = window.groddleQA.snapshot();
  const c = document.querySelector('canvas')?.dataset || {};
  const rock = snap.interactables.find((i) => i.classId === 'newxp_rock');
  const door = snap.interactables.find((i) => i.classId === 'home_door');
  const bubble = document.querySelector('#newxp-bubble:not([hidden])');
  return { tsid: snap.street?.tsid, homeRock: c.newxpHomeRock || '', island: c.newxpIsland, rock: rock ? rock.page : null, door: door ? door.page : null, bubble: bubble ? bubble.textContent : '' };
};

/** Click a thing; the avatar walks over first, then a verb menu may open (pick `verb` from it). */
async function clickAt(page, at, verb, above = 40) {
  await page.mouse.click(at.x, at.y - above);
  for (let i = 0; i < 12; i += 1) {
    await page.waitForTimeout(300);
    const menu = await page.$$eval('#verb-menu button', (bs) => bs.filter((b) => b.offsetParent).map((b) => b.textContent.trim())).catch(() => []);
    const pick = verb && menu.find((m) => verb.test(m));
    if (pick) {
      await page.click(`#verb-menu button:has-text("${pick}")`);
      return;
    }
  }
}

async function throughDoor(page, to) {
  const s = await page.evaluate(look);
  await clickAt(page, s.door, /enter|leave|exit|outside|go/i);
  await page.waitForFunction((t) => window.groddleQA.snapshot().street?.tsid === t, to, { timeout: 20_000 });
}

describe('#1584/#1585 into the house and back out, the rock is there (Chrome)', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'newxp-home-rock-1584', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });
  async function withPage(label, fn) {
    const ctx = await h.chrome.browser.newContext({ viewport: { width: 1528, height: 900 } });
    try {
      const page = await ctx.newPage();
      page.setDefaultTimeout(30_000);
      page.on('dialog', (d) => d.accept());
      await fn(page, `http://127.0.0.1:${h.server.address().port}/play/`);
    } finally {
      await ctx.close();
    }
  }

  it('#1584 house stage: Give me a minute, into the house, out: the rock is back and asks again, and the talk goes on', { timeout: 90_000 }, async () => {
    await withPage('newxp-home-rock-1584', async (page, base) => {
      await page.goto(`${base}?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&newxp=house`);
      await page.waitForFunction(() => document.querySelector('#newxp-bubble:not([hidden]) button'), null, { timeout: 90_000 });
      for (let i = 0; i < 12; i += 1) {
        const choices = await page.$$eval('#newxp-bubble:not([hidden]) button', (bs) => bs.map((b) => b.dataset.nxChoice));
        if (choices.includes('give-me-a-minute')) {
          await page.click('#newxp-bubble button[data-nx-choice="give-me-a-minute"]');
          await page.waitForSelector('#newxp-bubble:not([hidden]) button');
          await page.click('#newxp-bubble:not([hidden]) button');
          break;
        }
        if (choices.length) await page.click('#newxp-bubble:not([hidden]) button');
        await page.waitForTimeout(400);
      }
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.newxpHomeRock === 'house:give_minute:1', null, { timeout: 10_000 });
      let s = await page.evaluate(look);
      assert.equal(s.tsid, 'RH_HOME_EXT');
      assert.ok(s.rock, 'the rock is on the street');

      await throughDoor(page, 'RH_HOME_INT');
      await page.waitForTimeout(1500);
      s = await page.evaluate(look);
      assert.equal(s.rock, null, 'no rock in the house');

      await throughDoor(page, 'RH_HOME_EXT');
      // createRock 2 s after entering: made again, at the step the player was on.
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.newxpHomeRock === 'house:give_minute:2', null, { timeout: 15_000 });
      s = await page.evaluate(look);
      assert.ok(s.rock, 'the rock is back on the street');
      // callToNewxpPlayer: it calls the player with the choose-skill question again (magic_rock.js 469-475).
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.newxpHomeRock === 'house:choose_skill:2', null, { timeout: 10_000 });
      await page.waitForFunction(() => /so much more you can do/.test(document.querySelector('#newxp-bubble:not([hidden])')?.textContent || ''), null, { timeout: 10_000 });
      for (let i = 0; i < 6; i += 1) {
        const choices = await page.$$eval('#newxp-bubble:not([hidden]) button', (bs) => bs.map((b) => b.dataset.nxChoice));
        if (choices.includes('learn-skill')) {
          assert.deepEqual(choices, ['learn-skill', 'give-me-a-minute']);
          await page.click('#newxp-bubble button[data-nx-choice="learn-skill"]');
          break;
        }
        if (choices.length) await page.click('#newxp-bubble:not([hidden]) button');
        await page.waitForTimeout(300);
      }
      await page.waitForFunction(() => /Take your pick/.test(document.querySelector('#newxp-bubble:not([hidden])')?.textContent || ''), null, { timeout: 10_000 });
      s = await page.evaluate(look);
      assert.match(s.homeRock, /^house:take_pick:2$/);
    });
  });

  it('#1585 island home_done: the rock with On to the Big Time is there after a trip into the house', { timeout: 90_000 }, async () => {
    await withPage('newxp-home-rock-1585', async (page, base) => {
      await page.goto(`${base}?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&newxp=island`);
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.newxpStage === 'island' && /^G/.test(window.groddleQA.snapshot().street?.tsid || ''), null, { timeout: 60_000 });
      // Through the island rock's bag-quest talk (its bubbles, VOGs and award screen).
      let quiet = 0;
      for (let i = 0; i < 200 && quiet < 8; i += 1) {
        const did = await page.evaluate(() => {
          const b = document.querySelector('#newxp-bubble:not([hidden]) button');
          if (b) { b.click(); return 'b'; }
          const v = document.querySelector('.nx-vog:not([hidden])');
          if (v) { v.click(); return 'v'; }
          const a = document.querySelector('#award-screen [data-award-next]');
          if (a && !a.closest('[hidden]')) { a.click(); return 'a'; }
          return document.querySelector('canvas')?.dataset.newxpIsland === 'quest_given' ? '' : 'w';
        });
        quiet = did ? 0 : quiet + 1;
        await page.waitForTimeout(250);
      }
      // The page's own module (index.js's URL, so the same instance): the wrap-up done, the offer to make.
      await page.evaluate(async () => {
        const idx = await (await fetch('/js/features/index.js')).text();
        const mod = await import(`/js/features/${idx.match(/newxp-feature\.js(\?v=[0-9a-f]+)?/)[0]}`);
        mod.__newxpTest.save = { ...mod.__newxpTest.save, island: 'home_done' };
      });
      await page.waitForTimeout(1000);
      // The Home panel's Teleport home (the Menu's Home row).
      await page.evaluate(() => document.getElementById('home-btn').click());
      await page.waitForSelector('#home-panel [data-home-action="teleport"]');
      await page.evaluate(() => document.querySelector('#home-panel [data-home-action="teleport"]').click());
      await page.waitForFunction(() => window.groddleQA.snapshot().street?.tsid === 'RH_HOME_EXT', null, { timeout: 20_000 });
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.newxpHomeRock === 'wrap:offer:1', null, { timeout: 15_000 });
      await page.waitForTimeout(1200);

      await throughDoor(page, 'RH_HOME_INT');
      await page.waitForTimeout(1000);
      await throughDoor(page, 'RH_HOME_EXT');
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.newxpHomeRock === 'wrap:offer:2', null, { timeout: 15_000 });
      await page.waitForTimeout(1200);
      const s = await page.evaluate(look);
      assert.ok(s.rock, 'the rock is back');
      await clickAt(page, s.rock, /talk/i, 20);
      // home.js giveQuests: On to the Big Time is offered again.
      await page.waitForFunction(() => {
        const d = document.getElementById('quest-dialogue');
        return d && !d.hidden && /Big Time/i.test(d.textContent);
      }, null, { timeout: 10_000 });
    });
  });
});
