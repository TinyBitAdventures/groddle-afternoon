/**
 * Report #1894: downstairs in the Bog apartment's Downstairs Den you stopped 139 px short of the wall, in the
 * middle of the wall shelf, and a jump met the same unseen wall. Call 182 had stopped each floor where the
 * shoes met the pod frame's rounded corner. The walk now goes on up the rim the frame draws (bogPodRim), so the
 * whole room is in reach and the avatar still never walks behind the frame.
 *
 * Run: node --test tests/bog-rim-walk-1894.test.js
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';

import {
  BOG_APARTMENT_STYLES,
  BOG_AVATAR_BOXES,
  bogAllPodBounds,
  bogApartmentFloorLines,
  bogApartmentWalls,
  bogPodFrameRow,
  bogPodRim,
  bogStyleSpec,
} from '../public/js/bog-apartment.js?v=ab03da93';
import { resolveGroundY } from '../public/js/street-model.js?v=d92cdb5d';

const SHOE_HIDDEN_MAX = 12; // px a shoe's outer edge may dip behind the rim

const rimsOf = (floors, e) => floors.filter((f) => f.id.startsWith(`${e.floorId}-rim-${e.side}-`));
const curved = (spec) => spec.walkEnds.filter((e) => e.top !== e.x);

describe('#1894: the walk goes on up a Bog pod\'s rounded corner', () => {
  it('Downstairs Den: the whole wall shelf downstairs is in reach', () => {
    const spec = bogStyleSpec('den');
    const shelf = spec.pods.find((p) => p.id === 'downstairs').decor.find((d) => d.label === 'bog-wall-shelf-den');
    const end = spec.walkEnds.find((e) => e.podId === 'downstairs' && e.side === 'left');
    assert.equal(end.x, 648, 'the level floor still ends at the opening (call 182)');
    assert.ok(end.top < shelf.x - shelf.w / 2, `you stand past the shelf's end (${end.top} < ${shelf.x - shelf.w / 2})`);
    assert.ok(bogApartmentWalls('den').find((w) => w.id === 'bog-den-left').x <= end.top, 'nothing unseen stops a jump before that');
  });

  for (const style of BOG_APARTMENT_STYLES) {
    it(`${style}: each rim is one walk from the floor, gentle, and keeps the avatar in sight`, () => {
      const spec = bogStyleSpec(style);
      const floors = bogApartmentFloorLines(style);
      assert.ok(curved(spec).length >= 1, `${style}: a curved end`);
      for (const e of curved(spec)) {
        const pod = spec.pods.find((p) => p.id === e.podId);
        const floor = floors.find((f) => f.id === e.floorId);
        const dir = e.side === 'left' ? -1 : 1;
        assert.ok(dir * (e.top - e.x) > 0 && dir * (e.from - e.top) > 0, `${style} ${e.podId}: past the level floor, short of the inner wall`);
        assert.equal(rimsOf(floors, e).every((f) => f.x1 < f.x2 && f.pc_perm === -1 && f.item_perm === -1), true, 'floors to stand on and to drop things on');
        let y = floor.y1;
        for (let x = e.x; dir * (e.top - x) >= 0; x += dir) {
          const at = resolveGroundY(floors, x, y);
          assert.ok(at != null && at <= y + 0.01 && y - at <= 4.5, `${style} ${e.podId} x ${x}: on from ${y} to ${at}`);
          y = at;
          // The feet's middle, the body and the head are inside the opening; a shoe dips a little at most.
          const inside = (px, py) => { const o = bogPodFrameRow(pod, py)?.opening; return Boolean(o) && px >= o[0] - 1 && px <= o[1] + 1; };
          assert.ok(inside(x, y - 1), `${style} ${e.podId} x ${x}: the feet show`);
          assert.ok(inside(x + dir * 18, y - SHOE_HIDDEN_MAX), `${style} ${e.podId} x ${x}: the shoe shows`);
          for (const b of BOG_AVATAR_BOXES.slice(1)) {
            for (let py = Math.ceil(y - b.top); py <= y + b.bottom; py += 4) assert.ok(inside(x + dir * b.left, py), `${style} ${e.podId} x ${x}: clear of the frame at ${py}`);
          }
        }
        // Furniture keeps the bounds it had, so nothing anyone placed moves.
        const bounds = bogAllPodBounds(style).find((b) => b.podId === e.podId);
        assert.equal(e.side === 'left' ? bounds.standLeft : bounds.standRight, Math.round(e.x - spec.x0));
      }
      for (const e of spec.walkEnds.filter((w) => w.top === w.x)) assert.deepEqual(rimsOf(floors, e), [], 'an end at a ladder, or with a corner too steep, stays as it was');
    });
  }

  it('gives nothing where the limit leaves no room', () => {
    const pod = bogStyleSpec('den').pods.find((p) => p.id === 'downstairs');
    assert.deepEqual(bogPodRim(pod, 616, 'left', 648, 640), []);
  });
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1894 in Chrome: Downstairs Den, walking and jumping left downstairs', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(import.meta.dirname, '..', 'public') });
    h.chrome = await openBrowser({ label: 'bog-rim-1894', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 1280, height: 800 } });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.errors = [];
    h.page.on('pageerror', (e) => h.errors.push(e.message));
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  it('you walk up to the end of the shelf, land there from a jump, and walk back down', { timeout: 120_000 }, async () => {
    const { page } = h;
    const end = bogStyleSpec('den').walkEnds.find((e) => e.podId === 'downstairs' && e.side === 'left');
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&awardautoclose=1&homedemo=interior&homeapt=bog5`);
    await page.waitForFunction(() => document.querySelector('canvas')?.dataset.homePlace === 'apartment', null, { timeout: 40_000 });
    const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 15_000 });
    // Held until the avatar moves: a page's first key can come before the room takes keys.
    await page.waitForTimeout(2500);
    // A fresh page's Homesteader card stands over the room for about 4 s and takes the keys: a key pressed under it never walks.
    await until(() => ![...document.querySelectorAll('.award-screen')].some((e) => e.getClientRects().length));
    await page.mouse.click(640, 600);
    await page.evaluate(() => globalThis.groddleQA.placeAvatar(760, 612));
    await page.waitForTimeout(400);
    const player = () => page.evaluate(() => { const p = globalThis.groddleQA.snapshot().player; return { x: p.x, y: p.y }; });
    const stand = async () => { await page.keyboard.up('ArrowLeft'); await page.keyboard.down('ArrowLeft'); };
    await stand();
    await page.waitForTimeout(500);
    await stand();
    await until((x) => globalThis.groddleQA.snapshot().player.x <= x + 2, end.top);
    await page.keyboard.press('Space', { delay: 100 });
    await page.waitForTimeout(1000);
    await page.keyboard.up('ArrowLeft');
    const top = await player();
    assert.ok(Math.abs(top.x - end.top) <= 3 && top.y < 590, `on the rim after a jump: ${JSON.stringify(top)}`);
    await page.keyboard.down('ArrowRight');
    await until((x) => globalThis.groddleQA.snapshot().player.x > x + 20, end.x);
    await page.keyboard.up('ArrowRight');
    assert.ok(Math.abs((await player()).y - 616) <= 1, 'back on the level floor');
    assert.deepEqual(h.errors, []);
  });
});
