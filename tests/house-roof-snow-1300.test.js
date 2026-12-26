/**
 * #1300 (R5): Snow, meteors, stargazing, and outdoor tint on styled house roofs.
 *
 * `homePlaceAt` (js/sky-clock.js) checked only `x < edge` and ignored `y`, whereas `homeNightInside`
 * (js/home-night.js) checks `(x, y)` against the room's top. Standing on a one-floor house's roof in
 * `RH_HOME_INT` (`x >= houseX, y <= room.roofY`) therefore returned `'room'`, causing `engine.indoorReason()`
 * to report `"a home's room"` and shutting off Glitchmas snow, meteors, stargazing, weather preview,
 * and the outdoor tint share.
 *
 * Run: node --test tests/house-roof-snow-1300.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

import { homePlaceAt } from '../public/js/sky-clock.js?v=1cff67cf';
import { indoorReason } from '../public/js/indoors.js?v=30edfd7e';
import { snowFalls } from '../public/js/features/seasons-feature.js?v=a7a4b89b';
import { roomPieces } from '../public/js/home-wallpaper.js?v=060cf920';
import { INTERIOR } from '../public/js/home-decor.js?v=0b969a9a';
import { TREEHOUSE } from '../public/js/treehouse.js?v=86d4ffbc';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const HOUSE = { walls: Array(7).fill('creamy_stripes'), floor: 'woodpanel', ceiling: 'whitewood_ceiling' };
const YARD_W = 750;
const HOME_STREET = { tsid: 'RH_HOME_INT', hubId: 'home', homePlace: 'yard', label: 'Your House' };

const engineFor = (place) => ({
  street: HOME_STREET,
  streetTsid: HOME_STREET.tsid,
  indoorReason: () => indoorReason({ street: HOME_STREET, interior: false, place }),
});

describe('#1300: homePlaceAt treats a one-floor house roof as outdoors', () => {
  for (const roof of ['cottage', 'frog', 'hominid', 'firebog', 'bone', null]) {
    it(`one-floor house (${roof || 'plain beam'}): roof and jump over roof are yard; room and attic are room`, () => {
      const room = roomPieces(HOUSE, { floorY: INTERIOR.floorY, leftOpen: true, above: null, roof });
      const midX = YARD_W + Math.round(room.width / 2);
      assert.ok(Number.isFinite(room.roofY), 'one-floor house has roofY');

      const onRoof = homePlaceAt('yard', { houseX: YARD_W, roofY: room.roofY, x: midX, y: room.roofY });
      const overRoof = homePlaceAt('yard', { houseX: YARD_W, roofY: room.roofY, x: midX, y: room.roofY - 80 });
      const underRoof = homePlaceAt('yard', { houseX: YARD_W, roofY: room.roofY, x: midX, y: room.roofY + 1 });
      const inAttic = homePlaceAt('yard', { houseX: YARD_W, roofY: room.roofY, x: midX, y: room.atticFloorY });
      const inRoom = homePlaceAt('yard', { houseX: YARD_W, roofY: room.roofY, x: midX, y: INTERIOR.floorY });
      const inYard = homePlaceAt('yard', { houseX: YARD_W, roofY: room.roofY, x: YARD_W - 200, y: INTERIOR.floorY });

      assert.equal(onRoof, 'yard', 'standing on roof');
      assert.equal(overRoof, 'yard', 'jumping on roof');
      assert.equal(underRoof, 'room', 'just under roof line');
      assert.equal(inAttic, 'room', 'inside attic');
      assert.equal(inRoom, 'room', 'inside room');
      assert.equal(inYard, 'yard', 'in back yard');

      assert.equal(indoorReason({ street: HOME_STREET, interior: false, place: onRoof }), null);
      assert.equal(snowFalls(engineFor(onRoof)), true, 'snow falls on roof');
      assert.equal(snowFalls(engineFor(inRoom)), false, 'snow stays out of room');
      assert.equal(snowFalls(engineFor(inYard)), true, 'snow falls in back yard');
    });
  }

  it('multi-floor houses, upper floors, Towers, and treehouse keep their indoor boundaries', () => {
    const upper = { walls: Array(7).fill('creamy_stripes'), floor: 'woodpanel', ceiling: 'whitewood_ceiling' };
    const twoFloor = roomPieces(HOUSE, { floorY: INTERIOR.floorY, leftOpen: true, above: upper });
    assert.equal(twoFloor.roofY, undefined, 'two-floor ground floor has no roofY');
    assert.equal(homePlaceAt('yard', { houseX: YARD_W, roofY: twoFloor.roofY, x: YARD_W + 200, y: -66 }), 'room');

    assert.equal(homePlaceAt('room', { houseX: 0, roofY: -66, x: 400, y: -66 }), 'room', 'upper floor or Tower stays room');
    assert.equal(homePlaceAt('yard', { houseX: undefined, roofY: -66, x: 10, y: -66 }), 'room', 'no house edge known stays indoors');
    assert.equal(homePlaceAt('yard', { houseX: YARD_W, x: YARD_W + 200 }), 'room', 'omitting y/roofY stays indoors');

    assert.equal(homePlaceAt('balcony', { houseX: TREEHOUSE.x0, outsideX: TREEHOUSE.back.wallX, x: TREEHOUSE.back.wallX - 20, y: INTERIOR.floorY }), 'balcony');
    assert.equal(homePlaceAt('balcony', { houseX: TREEHOUSE.x0, outsideX: TREEHOUSE.back.wallX, x: TREEHOUSE.back.wallX + 20, y: INTERIOR.floorY }), 'room');
  });
});

describe('#1300: Glitchmas snow and stargazing on a styled house roof in Chrome', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'house-roof-snow-1300', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(25000);
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  const data = () => h.page.evaluate(() => ({ ...document.querySelector('canvas').dataset }));

  it('snow is clipped outdoors while in the room (#1311), falls on the styled cottage roof (with stargazing), and falls in the back yard', async () => {
    const url = `http://127.0.0.1:${h.server.port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&homedemo=interior&homehouse=cottage&season=glitchmas&snow=on&timedemo=night`;
    await h.page.goto(url, { waitUntil: 'domcontentloaded' });
    await h.page.waitForFunction(() => document.querySelector('canvas')?.dataset.homeScene === 'interior' && window.groddleQA?.placeAvatar && window.groddleQA?.snapshot, { timeout: 30000 });

    // Inside the split house room: #1311 keeps snow 'on' with outdoorSnowClip so flakes remain visible outdoors
    // in the back yard and above the roof, while indoor status keeps stargazing off.
    await h.page.waitForTimeout(1200);
    const roomSnap = await h.page.evaluate(() => window.groddleQA.snapshot());
    const roomData = await data();
    assert.equal(roomData.seasonSnow, 'on', `snow stays active with outdoor clip in a split house room (player ${roomSnap.player.x}, ${roomSnap.player.y})`);
    assert.ok(!['settling', 'on'].includes(roomData.stargaze), `stargazing stays off inside the room (${roomData.stargaze})`);

    // Climb onto the styled roof (above the room, x >= houseX, y <= roofY).
    const roofX = Math.round(roomSnap.player.x);
    await h.page.evaluate(([x, y]) => window.groddleQA.placeAvatar(x, y), [roofX, -110]);
    await h.page.waitForFunction(() => {
      const s = window.groddleQA?.snapshot?.();
      return s && s.player.onGround && s.player.y <= -50;
    }, { timeout: 10000 });

    // Wait for syncSnow (500 ms) and updateDametimeChrome (1 s) + stargaze settle.
    await h.page.waitForFunction(() => document.querySelector('canvas')?.dataset.seasonSnow === 'on', { timeout: 6000 });
    await h.page.waitForFunction(() => {
      const sg = document.querySelector('canvas')?.dataset.stargaze;
      return sg === 'settling' || sg === 'on';
    }, { timeout: 6000 });

    const roofSnap = await h.page.evaluate(() => window.groddleQA.snapshot());
    const roofData = await data();
    assert.equal(roofData.seasonSnow, 'on', 'snow falls on the styled house roof');
    assert.ok(Number(roofData.seasonSnowLevel) > 0, `snow level positive on roof (${roofData.seasonSnowLevel})`);
    assert.ok(['settling', 'on'].includes(roofData.stargaze), `stargazing active on roof at night (${roofData.stargaze})`);
    assert.ok(roofSnap.player.y <= -60, `standing on styled roof (y=${roofSnap.player.y})`);

    if (process.env.ROOF_SNOW_SHOT) {
      await h.page.waitForTimeout(1500);
      await h.page.screenshot({ path: process.env.ROOF_SNOW_SHOT });
    }

    // Back inside the room: stargazing turns off again while split-scene snow stays on (clipped outdoors).
    await h.page.evaluate(([x, y]) => window.groddleQA.placeAvatar(x, y), [roofX, 600]);
    await h.page.waitForFunction(() => !['settling', 'on'].includes(document.querySelector('canvas')?.dataset.stargaze), { timeout: 6000 });
    assert.equal((await data()).seasonSnow, 'on', 'split-scene snow stays on with outdoor clip back inside the room');

    // Out in the back yard: snow is on (and stargazing stays off since you are on the yard ground, not the roof).
    await h.page.evaluate(([x, y]) => window.groddleQA.placeAvatar(x, y), [250, 600]);
    await h.page.waitForFunction(() => document.querySelector('canvas')?.dataset.seasonSnow === 'on', { timeout: 6000 });
  });
});
