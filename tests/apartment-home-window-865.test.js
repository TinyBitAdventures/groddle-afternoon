/**
 * #865 (iPhone 402x812, in the apartment): the Home window said "You are home / You are inside your
 * house.", offered no way home (Teleport home refused: already_home), offered the home's mailbox, and
 * its "Go outside" went to the home street, leaving the apartment behind.
 *
 * Austin 2026-12-01: the apartment is its own place, like Glitch's (a second home, a travel home; your
 * home is the house on its street). In the apartment the Home window offers Teleport home, not the
 * mailbox; going home keeps the apartment as home's way back, and Back to Ur takes you back into it,
 * as Glitch's /home from an apartment and /leave did (players/inc_houses.js houses_record_leave
 * 1092-1097). The window lists your places as pictures (your house, the tower your apartment is in),
 * each a click to go there, the one you are in marked. Root R34: one answer to "which place am I in"
 * (game.js homePlaceHere, js/homes.js homePlaceOf), read by the window, the Map card, the Home
 * button's tip, the slash commands and the travel refusals; /apartment is new.
 *
 * Browser part at the player's 402 x 812 (touch, phone), solo QA: a home (homedemo=interior) and
 * inside an apartment (homeapt=1: 240 Gregarious Towers, hall floor 2, held). Holds the browser lock.
 * Run: node --test tests/apartment-home-window-865.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
import {
  HOME_APARTMENT_TSID,
  HOME_INTERIOR_TSID,
  HOME_STREET_TSID,
  apartmentReturn,
  backIntoApartment,
  createHomeState,
  homeFromApartment,
  homePlaceOf,
  normalizeHomeState,
} from '../public/js/homes.js?v=4984e897';
import { SLASH_TEXT, slashPlan } from '../public/js/slash-commands.js?v=7aa8f0ad';
import { towerLook } from '../public/js/apartment-tower-look.js?v=3f16e591';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const APT = { street: 'GDOBRNDMU2V2Q34', lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' };
const HALL = { tsid: 'GDOBRNDMU2V2Q34', label: 'Gregarious Towers, floor 2', hubName: 'Groddle Meadow', x: 900, y: -100 };

describe('#865 which place you are in (R34)', () => {
  const home = () => createHomeState({ owned: true, inHome: true, room: 'interior', returnLocation: HALL });
  it('the apartment is a place of its own, not the house', () => {
    const s = home();
    assert.equal(homePlaceOf(s, { tsid: HOME_APARTMENT_TSID }), 'apartment');
    assert.equal(homePlaceOf(s, { tsid: HOME_INTERIOR_TSID }), 'house');
    assert.equal(homePlaceOf(s, { tsid: HOME_INTERIOR_TSID, towerFloor: true }), 'tower');
    assert.equal(homePlaceOf({ ...s, room: 'street' }, { tsid: HOME_STREET_TSID }), 'street');
    assert.equal(homePlaceOf({ ...s, inHome: false }, { tsid: 'GLI32G3NUTD100I' }), null);
  });

  it('home from the apartment keeps it as the way back, and back in keeps its hall', () => {
    const s = home();
    const res = homeFromApartment(s, { room: 'street', at: APT, x: 640, y: -40 });
    assert.equal(res.ok, true);
    assert.equal(s.room, 'street');
    assert.equal(s.inHome, true);
    assert.equal(s.returnLocation.tsid, HOME_APARTMENT_TSID);
    assert.deepEqual(apartmentReturn(s).apartment, APT);
    // It survives a save and a load.
    const again = normalizeHomeState(JSON.parse(JSON.stringify(s)));
    assert.deepEqual(apartmentReturn(again).hall, apartmentReturn(s).hall);
    const back = backIntoApartment(s);
    assert.equal(back.ok, true);
    assert.equal(back.x, 640);
    assert.equal(s.room, 'interior');
    assert.equal(s.returnLocation.tsid, HALL.tsid, 'the apartment door leads to its hall again');
    assert.equal(apartmentReturn(s), null);
  });

  it('an apartment way back without its hall is dropped on load', () => {
    const s = normalizeHomeState({ owned: true, inHome: true, returnLocation: { tsid: HOME_APARTMENT_TSID, label: 'x' } });
    assert.equal(s.returnLocation, null);
  });

  it('slash commands read the place: /home and /house go home from the apartment; /apartment', () => {
    const ctx = (place, extra = {}) => ({ home: { owned: true, inHome: true, room: 'interior', place }, apartment: true, ...extra });
    assert.deepEqual(slashPlan('/home', ctx('apartment')).travel, ['teleport']);
    assert.deepEqual(slashPlan('/house', ctx('apartment')).travel, ['teleport-inside']);
    assert.deepEqual(slashPlan('/tower', ctx('apartment', { towerBuilt: true })).travel, ['teleport-tower']);
    assert.deepEqual(slashPlan('/house', ctx('house')).silent, true);
    assert.equal(slashPlan('/apartment', ctx('house')).apartment, true);
    assert.equal(slashPlan('/apartment', ctx('apartment')).silent, true);
    assert.equal(slashPlan('/apartment', { home: { owned: true } }).say, SLASH_TEXT.noApartment);
  });

  it('each apartment tower has a picture from its own street decos', () => {
    for (const id of ['gregarious', 'sabudana', 'egret']) {
      const look = towerLook(id);
      assert.ok(look.boxes.length >= 3 && look.bounds.h > look.bounds.w, id);
      for (const b of look.boxes) assert.ok(readFileSync(join(root, 'public/assets/decos/groddle', `${b.file}.webp`)).length > 0, b.file);
    }
  });
});

describe('#865 the Home window inside your apartment (phone 402x812)', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'apartment-home-window-865', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 402, height: 812 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(15000);
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  const data = () => h.page.evaluate(() => ({ ...document.querySelector('canvas').dataset }));
  const openPanel = async () => {
    await h.page.evaluate(() => document.getElementById('home-btn')?.click());
    await h.page.waitForFunction(() => !document.getElementById('home-panel')?.hidden);
    return h.page.evaluate(() => ({
      text: document.getElementById('home-body')?.innerText || '',
      actions: [...document.querySelectorAll('#home-body [data-home-action]')].map((b) => b.dataset.homeAction),
      places: [...document.querySelectorAll('#home-body [data-home-place]')].map((n) => ({
        id: n.dataset.homePlace, here: n.classList.contains('is-here'), button: n.tagName === 'BUTTON', pics: n.querySelectorAll('img').length,
      })),
      tip: document.getElementById('home-btn')?.title || '',
    }));
  };

  it('names the apartment, offers the way home and no mailbox; home and back again', { timeout: 120_000 }, async () => {
    const page = h.page;
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&questoffer=off&hstip=0&homedemo=interior&homeapt=1`);
    await page.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
    await page.waitForFunction(() => document.querySelector('canvas')?.dataset.homePlace === 'apartment', null, { timeout: 30_000 });
    await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click(); });

    const panel = await openPanel();
    assert.doesNotMatch(panel.text, /inside your house|You are home/);
    assert.match(panel.text, /240 Gregarious Towers\s+You are in your apartment\./);
    assert.ok(panel.actions.includes('teleport'), 'a way home');
    assert.ok(!panel.actions.includes('mail'), 'no mailbox in the apartment');
    assert.ok(!panel.actions.includes('outside'), 'no Go outside to the home street');
    assert.deepEqual(panel.places.map((p) => [p.id, p.here, p.button]), [['home', false, true], ['apartment', true, false]]);
    assert.ok(panel.places.every((p) => p.pics >= 3), 'each place is a picture');
    assert.doesNotMatch(panel.tip, /At home/);

    // The Map's home card reads the same answer: not "You are at home", Teleport home, no apartment trip.
    await page.evaluate(() => document.getElementById('home-close')?.click());
    await page.waitForTimeout(300);
    await page.evaluate(() => document.getElementById('map-btn')?.click());
    await page.waitForFunction(() => document.querySelector('.map-home-card'), null, { timeout: 15_000 });
    const card = await page.evaluate(() => ({
      text: document.querySelector('.map-home-card')?.textContent || '',
      apartment: Boolean(document.querySelector('.map-home-card [data-map-home-apartment]')),
    }));
    assert.match(card.text, /You are in your apartment/);
    assert.match(card.text, /Teleport home/);
    assert.equal(card.apartment, false);
    await page.evaluate(() => document.getElementById('map-close')?.click() ?? document.querySelector('#map-panel .verb-menu-x, #map-panel [aria-label^="Close"]')?.click());
    await page.waitForTimeout(400);

    // Teleport home: on the home street, the apartment its way back.
    await page.evaluate(() => document.querySelector('#home-body [data-home-action="teleport"]').click());
    await page.waitForFunction(() => document.querySelector('canvas')?.dataset.homePlace === 'street', null, { timeout: 20_000 });
    await page.waitForTimeout(800);
    const home = await openPanel();
    assert.match(home.text, /home street/);
    assert.ok(home.actions.includes('mail') && home.actions.includes('return'));
    assert.deepEqual(home.places.map((p) => [p.id, p.here]), [['home', true], ['apartment', false]]);
    assert.match(home.tip, /At home/);

    // Back to Ur: back into the apartment, not its hall.
    // The first home's badge card (Homesteader) may have come up over the window, and nothing goes anywhere under it: closed as a player does.
    for (let i = 0; i < 20; i += 1) {
      const up = await page.evaluate(() => {
        const card = document.getElementById('award-screen') || document.querySelector('.award-screen');
        if (!card || card.hidden || !card.getClientRects().length) return false;
        (card.querySelector('button:not([hidden])') || card).click();
        return true;
      });
      if (!up && i >= 6) break;
      await page.waitForTimeout(250);
    }
    await page.evaluate(() => document.querySelector('#home-body [data-home-action="return"]').click());
    await page.waitForFunction(() => document.querySelector('canvas')?.dataset.homePlace === 'apartment', null, { timeout: 20_000 });
    const d = await data();
    assert.equal(d.homeApartment, 'GDOBRNDMU2V2Q34:240');
  });
});
