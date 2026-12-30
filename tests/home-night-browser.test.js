/**
 * Homes at night in the game (ours, behind the homenight flag): the lamp-lit demo room (homedemo=decorate
 * with the animated and lit lamp demos) measured in pixels.
 *
 * - Flag on by default since v0.101.0. Off (?homenight=0): no layer, canvas data homeNight never set. NIGHT TINT
 *   off (the device setting): on, but no dark.
 * - Flag on: at night the room is darker than the same room by day (lamps lit, and much darker with them
 *   left out), and beside a lamp it is brighter than the room's darkest unlit spot; the dark draws once
 *   (a handful of paints, not one a frame).
 * - On the house's roof at night the sky over the house is as light as the sky over the yard (no seam), the
 *   room under the roof is darker, the roof top itself looks as with homes at night off (Austin 2026-12-09:
 *   "I'd like the roofs to also stay light as the outdoors"), and the avatar on the roof has no lift.
 * Run: node --test tests/home-night-browser.test.js (holds the browser lock under 55 s).
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs?v=00000000'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('homes at night in the game: the lamp-lit room', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs?v=00000000');
    const { startServer } = await import('../tools/qa/serve.mjs?v=00000000');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'home-night-browser', waitMs: 30 * 60_000 });
    h.kill = setTimeout(() => h.chrome.close(), 54_000);
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(20000);
    h.url = (q) => `http://127.0.0.1:${h.server.address().port}/play/?resetgame=1&fresh=1&autostart=1&questoffer=off&hstip=0&prompt=off&homedemo=decorate&homeanimdemo=1&homelampdemo=1&${q}`;
  });
  after(async () => {
    clearTimeout(h.kill);
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  /** Mean luma of page boxes, read from a screenshot (the canvas as the screen shows it). */
  const lumas = async (boxes) => {
    const png = await h.page.screenshot();
    return h.page.evaluate(async ({ b64, boxes }) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = new OffscreenCanvas(img.width, img.height);
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      return boxes.map((b) => {
        const x = Math.max(0, Math.min(img.width - b.w, Math.round(b.x)));
        const y = Math.max(0, Math.min(img.height - b.h, Math.round(b.y)));
        const px = g.getImageData(x, y, b.w, b.h).data;
        let sum = 0;
        for (let i = 0; i < px.length; i += 4) sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
        return sum / (px.length / 4);
      });
    }, { b64: png.toString('base64'), boxes });
  };
  const open = async (q, wantOn) => {
    await h.page.goto(h.url(q));
    await h.page.waitForFunction(() => document.querySelector('canvas')?.dataset.homePlace, null, { timeout: 25_000 });
    if (wantOn) await h.page.waitForFunction(() => /^on /.test(document.querySelector('canvas')?.dataset.homeNight || ''), null, { timeout: 10_000 });
    await h.page.waitForTimeout(2500);
    return h.page.evaluate(() => ({ hn: globalThis.groddleHomeNight?.(), data: document.querySelector('canvas').dataset.homeNight ?? null, rect: document.querySelector('canvas').getBoundingClientRect().toJSON() }));
  };

  it('on by default; off, no layer; NIGHT TINT off, no dark; on, the room is darker at night than by day and a lamp lights its neighbourhood', { timeout: 60_000 }, async () => {
    const off = await open('timedemo=night&homenight=0', false);
    assert.equal(off.hn.flag, false);
    assert.equal(off.data, null, 'no layer and no canvas data with the flag off');

    await h.page.evaluate(() => localStorage.setItem('groddle.nightTint', 'off'));
    const untinted = await open('timedemo=night', false);
    await h.page.evaluate(() => localStorage.removeItem('groddle.nightTint'));
    assert.equal(untinted.hn.flag, true, 'on by default');
    assert.equal(untinted.hn.active, false, 'NIGHT TINT off turns it off');
    assert.equal(untinted.data, 'off');

    const day = await open('timedemo=day&homenight=1', false);
    assert.equal(day.hn.flag, true);
    assert.equal(day.hn.active, false, 'by day the room keeps its light');
    const r = day.rect;
    const whole = { x: r.left + 10, y: r.top + 10, w: Math.round(r.width - 20), h: Math.round(r.height - 20) };
    const [dayLuma] = await lumas([whole]);

    const night = await open('timedemo=night', true);
    assert.equal(night.hn.flag, true, 'on by default');
    assert.equal(night.hn.active, true);
    assert.ok(night.hn.level > 0.95, `night level ${night.hn.level}`);
    assert.ok(night.hn.lights >= 6, `the demo room's lights ${night.hn.lights}`);
    assert.equal(night.hn.lifts, 0, 'no blurry lift blob around avatars');
    const [nightLuma] = await lumas([whole]);

    // Beside a lamp (just under its light's source) against the darkest spot of a grid over the room.
    const lamps = night.hn.points.filter((p) => p.kind === 'lamp' && p.px > r.left + 40 && p.px < r.right - 40 && p.py > r.top + 40 && p.py < r.bottom - 60);
    assert.ok(lamps.length > 0, 'a lamp on screen');
    const near = lamps.map((p) => ({ x: p.px - 8, y: p.py + 20, w: 16, h: 16 }));
    const grid = [];
    for (let gx = r.left + 30; gx < r.right - 30; gx += 60) for (let gy = r.top + 30; gy < r.bottom - 120; gy += 60) grid.push({ x: gx, y: gy, w: 16, h: 16 });
    const got = await lumas([...near, ...grid]);
    const nearBest = Math.max(...got.slice(0, near.length));
    const darkest = Math.min(...got.slice(near.length));
    assert.ok(nearBest > darkest + 40, `beside a lamp ${nearBest.toFixed(1)}, the darkest unlit spot ${darkest.toFixed(1)}`);
    const st = await h.page.evaluate(() => globalThis.groddleHomeNight());
    assert.ok(st.paints < 40, `painted on change, not per frame (${st.paints})`);

    // The same room with no light but the night's: darker than by day and much darker than with its lamps.
    const dark = await open('timedemo=night&homenight=1&homenightlights=0', true);
    assert.equal(dark.hn.lights, 0);
    const [darkLuma] = await lumas([whole]);
    assert.ok(darkLuma < dayLuma - 15 && darkLuma < nightLuma - 20, `unlit night ${darkLuma.toFixed(1)}, lit night ${nightLuma.toFixed(1)}, day ${dayLuma.toFixed(1)}`);
  });

  it('on the roof at night the sky over the house is the yard\'s sky (no seam), the room under it dark, and no lift', { timeout: 30_000 }, async () => {
    // Austin 2026-12-09: the dark was a half-plane from the house's wall on, over the open sky too.
    await open('timedemo=night&homenight=1&homenightlights=0', true);
    await h.page.keyboard.press('Escape');
    await h.page.waitForTimeout(300);
    await h.page.evaluate(() => window.groddleQA.placeAvatar(Number(document.querySelector('canvas').dataset.homeHouseX) + 420, -140));
    await h.page.waitForTimeout(2500);
    const hn = await h.page.evaluate(() => globalThis.groddleHomeNight());
    const p = await h.page.evaluate(() => window.groddleQA.snapshot().player);
    assert.ok(p.onGround && p.y < 0, `standing on the roof (${p.x}, ${p.y})`);
    assert.equal(hn.lifts, 0, 'no lift on the roof');
    const a = hn.areaPage;
    assert.ok(a, 'the room\'s corner on the page');
    const up = Math.round(a.t - 150 * a.k);
    const overHouse = { x: Math.round(a.l + 80 * a.k), y: up, w: 80, h: 50 };
    const room = { x: Math.round(a.l + 80 * a.k), y: Math.round(a.t + 140 * a.k), w: 80, h: 50 };
    const [skyHouse, inside] = await lumas([overHouse, room]);
    // Austin 2026-12-09: "I'd like the roofs to also stay light as the outdoors": the roof top over the room
    // (its beam under the roof line, where the avatar stands) looks as it does with homes at night off,
    // while the room under the roof is clearly darker than with homes at night off.
    const roofArt = { x: Math.round(a.l + 150 * a.k), y: Math.round(a.t + (p.y + 28 - hn.area.t) * a.k), w: 80, h: 16 };
    const [roofOn] = await lumas([roofArt]);
    await open('timedemo=night&homenight=0', false);
    await h.page.keyboard.press('Escape');
    await h.page.waitForTimeout(300);
    await h.page.evaluate(() => window.groddleQA.placeAvatar(Number(document.querySelector('canvas').dataset.homeHouseX) + 420, -140));
    await h.page.waitForTimeout(2500);
    const [roofOff, insideOff, skyOff] = await lumas([roofArt, room, overHouse]);
    // #2089: hills stand behind the roof now, so the yard's patch is no measure of this one: it is compared with itself.
    assert.ok(Math.abs(skyHouse - skyOff) < 4, `the view over the house ${skyHouse.toFixed(1)} as with homes at night off ${skyOff.toFixed(1)}: no dark on it`);
    assert.ok(Math.abs(roofOn - roofOff) < 4, `the roof ${roofOn.toFixed(1)} as with homes at night off ${roofOff.toFixed(1)}`);
    assert.ok(inside < insideOff - 10, `the room under the roof ${inside.toFixed(1)} is darker than with homes at night off ${insideOff.toFixed(1)}`);
  });

  it('a Ground treehouse (lane treeq) at night: the forest floor in front of the room\'s underside is the yard\'s, the room dark, no lift in the yard', { timeout: 20_000 }, async () => {
    // integ1210: the dark took the hanging treehouse's outline down to the art's foot, over the ground in front of
    // a Ground treehouse's underside: a dark slab with a hard left edge under its floor.
    await h.page.goto(h.url('timedemo=night&homenight=1').replace('homedemo=decorate&homeanimdemo=1&homelampdemo=1&', 'qa=treehouse-ground-inside&'));
    await h.page.waitForFunction(() => /^on /.test(document.querySelector('canvas')?.dataset.homeNight || ''), null, { timeout: 15_000 });
    await h.page.keyboard.press('Escape');
    await h.page.evaluate(() => window.groddleQA.placeAvatar(-120, 560));
    await h.page.waitForTimeout(2500);
    const hn = await h.page.evaluate(() => globalThis.groddleHomeNight());
    assert.equal(hn.lifts, 0, 'no lift in the yard');
    const a = hn.areaPage;
    const at = (x, y) => ({ x: Math.round(a.l + (x - hn.area.l) * a.k), y: Math.round(a.t + (y - hn.area.t) * a.k), w: 30, h: 16 });
    // 50 px under the room's floor (620): the forest floor, in front of the room (x 200) and in the yard (x -150).
    const under = at(200, 670);
    const yard = at(-150, 670);
    const room = at(300, 400);
    // Left of the deck's rounded end at its own height (x 2 to 22, y 628): the yard in front of it, open air too.
    const deckEnd = { ...at(2, 628), w: 20, h: 10 };
    const yardThere = { ...at(-150, 628), w: 20, h: 10 };
    for (const b of [under, yard, room, deckEnd, yardThere]) assert.ok(b.x > 0 && b.y > 0 && b.x + b.w < 1280 && b.y + b.h < 720, `on the page: ${JSON.stringify(b)}`);
    const [lUnder, lYard, lRoom, lEnd, lYardThere] = await lumas([under, yard, room, deckEnd, yardThere]);
    assert.ok(Math.abs(lEnd - lYardThere) < 6, `the yard by the deck's end ${lEnd.toFixed(1)} is the yard's ${lYardThere.toFixed(1)}`);
    assert.ok(Math.abs(lUnder - lYard) < 6, `the ground in front of the room ${lUnder.toFixed(1)} is the yard's ${lYard.toFixed(1)}`);
    assert.ok(lRoom < lYard - 8 || lRoom < 48, `the room ${lRoom.toFixed(1)} is dark`);
  });
});
