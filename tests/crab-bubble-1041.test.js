/**
 * #1041 (desktop 1530x832, Modern, reduced motion): the crab's music request box was a 420 px card
 * pinned at the bottom of the screen, where the camera keeps the player, so it followed them.
 * Glitch drew it as a talk bubble over the crab (npc_crab.js 737 conversation_start with
 * dont_take_focus; ChoicesDialog.as 859-880 chat_bubble at getPtForLIV, ChatBubble MAX_WIDTH 276).
 * Now: a bubble about 276 px wide over the crab, its pointer at it, moved with the crab and the
 * camera; it closes when the player walks out of reach (Austin 2026-12-06), the 30 s timeout stays,
 * and a keyboard still answers it. Both skins; on a phone it stays on screen (G1347).
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
import { inCrabTalkReach, inCrabHitBox, CRAB_HITBOX } from '../public/js/crabs.js?v=c455b355';
import { isZoneDialog } from '../public/js/notify-view.js?v=7898bf4c';
import { readFileSync } from 'node:fs';

const root = join(import.meta.dirname, '..');
let chromium = null;
try {
  await import('../tools/qa/playwright-env.mjs');
  chromium = (await import('playwright')).chromium;
} catch {
  /* no Playwright */
}

const Q = '/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&streetdemo=GLI2V0UN7RD1T2J&crabdemo=1&crabblocks=3&crabautoplay=goto&crabwait=2500';
const PHONE = {
  viewport: { width: 360, height: 629 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Mobile Safari/537.36',
};

describe('#1041 the crab talks within reach', () => {
  it('reach is the collision box across, and twice its height up and down', () => {
    const crab = { x: 1000, y: 0 };
    assert.equal(inCrabTalkReach(crab, { x: 1000 + CRAB_HITBOX.w / 2, y: 0 }), true);
    assert.equal(inCrabTalkReach(crab, { x: 1001 + CRAB_HITBOX.w / 2, y: 0 }), false);
    assert.equal(inCrabTalkReach(crab, { x: 1000, y: -CRAB_HITBOX.h * 1.5 }), true, 'a jump over it is not walking away');
    assert.equal(inCrabHitBox(crab, { x: 1000, y: -CRAB_HITBOX.h * 1.5 }), false);
    assert.equal(inCrabTalkReach(crab, { x: 1000, y: -CRAB_HITBOX.h * 2 - 1 }), false);
  });
});

describe('#1041 the crab call-out is a bubble over the crab', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.url = `http://127.0.0.1:${h.server.address().port}${Q}`;
    h.chrome = await openBrowser({ label: 'crab-bubble-1041', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  async function open(ui, ctxOpts) {
    const ctx = await h.chrome.browser.newContext(ctxOpts);
    await ctx.addInitScript(() => {
      try {
        localStorage.setItem('groddle-play-device', 'qa-game');
      } catch {
        /* */
      }
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(`${h.url}&ui=${ui}`);
    await page.waitForFunction(() => document.querySelector('canvas')?.dataset.crabTalk === 'offer', null, { timeout: 30_000 });
    await page.waitForTimeout(400);
    return { ctx, page };
  }

  /** The bubble's box and the crab's spot on the page (snapshot: the crab's feet less 20). */
  const read = (page) =>
    page.evaluate(() => {
      const d = document.querySelector('canvas').dataset;
      const b = document.getElementById('crab-talk');
      const r = b && !b.hidden ? b.getBoundingClientRect() : null;
      const crab = window.groddleQA?.snapshot?.().interactables.find((i) => i.classId === 'npc_crab');
      return {
        talk: d.crabTalk || '',
        last: d.crabLast || '',
        place: b?.dataset.place || '',
        box: r && { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom },
        crab: crab?.page || null,
        view: { w: innerWidth, h: innerHeight },
      };
    });

  for (const ui of ['modern', 'classic']) {
    it(`${ui} 1530x832: over the crab, stays behind when you walk away, then closes`, { timeout: 50_000 }, async () => {
      const { ctx, page } = await open(ui, { viewport: { width: 1530, height: 832 }, deviceScaleFactor: 1.25, reducedMotion: 'reduce' });
      try {
        const a = await read(page);
        assert.ok(a.box, 'the bubble shows');
        assert.ok(a.box.w <= 282, `about 276 px wide (${a.box.w})`);
        assert.equal(a.place, 'above', 'over the crab');
        assert.ok(a.crab, 'the crab is on the page');
        assert.ok(a.box.x <= a.crab.x && a.crab.x <= a.box.right, `over the crab across (${a.box.x}-${a.box.right} vs ${a.crab.x})`);
        assert.ok(a.box.bottom <= a.crab.y, `above it (${a.box.bottom} vs ${a.crab.y})`);
        // A few steps: still in reach, the bubble stays with the crab as the camera follows the player.
        await page.keyboard.down('ArrowRight');
        await page.waitForTimeout(450);
        await page.keyboard.up('ArrowRight');
        await page.waitForTimeout(500);
        const b = await read(page);
        if (b.box) {
          assert.ok(b.box.x <= b.crab.x && b.crab.x <= b.box.right, `still over the crab (${b.box.x}-${b.box.right} vs ${b.crab.x})`);
          assert.ok(Math.abs(b.box.x + b.box.w / 2 - b.crab.x) <= Math.abs(a.box.x + a.box.w / 2 - a.crab.x) + 40, 'moved with the crab, not the player');
        }
        // Out of reach: it closes, and the offer is quiet for the day (as the timeout).
        await page.keyboard.down('ArrowRight');
        await page.waitForTimeout(2600);
        await page.keyboard.up('ArrowRight');
        await page.waitForFunction(() => document.querySelector('canvas')?.dataset.crabLast === 'walked-away', null, { timeout: 3000 }).catch(() => {});
        const c = await read(page);
        assert.equal(c.box, null, 'closed once you walked away');
        assert.equal(c.talk, '');
        assert.equal(c.last, 'walked-away');
      } finally {
        await ctx.close().catch(() => {});
      }
    });
  }

  it('modern: a keyboard answers it (Enter on Play a tune, Escape is Never mind)', { timeout: 50_000 }, async () => {
    const { ctx, page } = await open('modern', { viewport: { width: 1530, height: 832 } });
    try {
      await page.locator('#crab-talk [data-crab-choice="play-music-yes"]').focus();
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.crabTalk === 'pick');
      const pick = await read(page);
      assert.equal(pick.place, 'above', 'the tune list is over the crab too');
      await page.locator('#crab-talk [data-crab-choice]').first().focus();
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.crabTalk === '');
      // crabLast is published on the next tick.
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.crabLast === 'nevermind', null, { timeout: 3000 }).catch(() => {});
      assert.equal((await read(page)).last, 'nevermind');
    } finally {
      await ctx.close().catch(() => {});
    }
  });

  it('modern phone 360x629: on screen, clear of the top bar and the pack (G1347)', { timeout: 50_000 }, async () => {
    const { ctx, page } = await open('modern', PHONE);
    try {
      const a = await read(page);
      assert.ok(a.box, 'the bubble shows');
      assert.ok(a.box.x >= 0 && a.box.right <= a.view.w && a.box.y >= 0 && a.box.bottom <= a.view.h, `on screen ${JSON.stringify(a.box)}`);
      const clear = await page.evaluate(() => {
        const b = document.getElementById('crab-talk').getBoundingClientRect();
        const hit = (sel) => {
          const e = document.querySelector(sel);
          if (!e || e.offsetParent === null) return false;
          const r = e.getBoundingClientRect();
          return r.width > 0 && !(r.right <= b.left || r.left >= b.right || r.bottom <= b.top || r.top >= b.bottom);
        };
        return { topbar: hit('header.top-bar'), pack: hit('#pack-bar'), drawer: hit('.social-drawer:not([hidden])') };
      });
      assert.deepEqual(clear, { topbar: false, pack: false, drawer: false });
    } finally {
      await ctx.close().catch(() => {});
    }
  });
});

describe('#1165 the tune list at its tallest stays on screen on a phone', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.base = `http://127.0.0.1:${h.server.address().port}`;
    h.chrome = await openBrowser({ label: 'crab-bubble-1041 tallest', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  for (const ui of ['modern', 'classic']) {
    it(`${ui} phone 360x629, every Musicblock: the tune list shows, on screen, over the crab`, { timeout: 60_000 }, async () => {
      const ctx = await h.chrome.browser.newContext(PHONE);
      await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* */ } });
      const page = await ctx.newPage();
      try {
        await page.goto(`${h.base}${Q.replace('crabblocks=3', 'crabblocks=all')}&ui=${ui}`);
        await page.waitForFunction(() => document.querySelector('canvas')?.dataset.crabTalk === 'offer', null, { timeout: 30_000 });
        await page.waitForTimeout(400);
        await page.locator('#crab-talk [data-crab-choice="play-music-yes"]').tap();
        await page.waitForFunction(() => document.querySelector('canvas')?.dataset.crabTalk === 'pick');
        await page.waitForTimeout(400);
        const s = await page.evaluate(() => {
          const b = document.getElementById('crab-talk');
          const r = b.getBoundingClientRect();
          const crab = window.groddleQA?.snapshot?.().interactables.find((i) => i.classId === 'npc_crab');
          return { place: b.dataset.place, vis: getComputedStyle(b).visibility, tunes: b.querySelectorAll('[data-crab-choice]').length, box: { x: r.x, y: r.y, right: r.right, bottom: r.bottom }, crab: crab?.page || null, view: { w: innerWidth, h: innerHeight } };
        });
        assert.ok(s.tunes >= 8, `the list holds every tune (${s.tunes})`);
        assert.notEqual(s.place, 'off', 'the list is placed');
        assert.equal(s.vis, 'visible');
        assert.ok(s.box.x >= 0 && s.box.right <= s.view.w && s.box.y >= 0 && s.box.bottom <= s.view.h, `on screen ${JSON.stringify(s.box)}`);
        assert.ok(s.crab && s.box.x <= s.crab.x && s.crab.x <= s.box.right, `over the crab across (${s.box.x}-${s.box.right} vs ${s.crab?.x})`);
      } finally {
        await ctx.close().catch(() => {});
      }
    });
  }
});

describe('#1041: the bubble is speech in the world, not a window', () => {
  const el = (id) => ({ id, classList: { contains: () => false }, closest: () => null });
  it('the notices and the interaction menus keep their places over it (notify-view isZoneDialog), and fade where they meet it', () => {
    assert.equal(isZoneDialog(el('crab-talk')), false);
    assert.equal(isZoneDialog(el('some-window')), true, 'a window still moves them');
    const game = readFileSync(join(import.meta.dirname, '..', 'public/game.js'), 'utf8');
    assert.match(game, /notifyView\?\.setUnderSpeech\([^\n]*\|\| crabTalkOverNotices\(\)\);/);
  });
});
