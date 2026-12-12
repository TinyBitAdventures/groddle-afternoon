/**
 * #1165 (iPhone 393x641, touch, Hechey Track): after "Play a tune" the tune list does not show until
 * the player walks about a crab's length off, and goes again on any further step either way.
 * Cause: crabs-feature placeTalk hid the bubble (data-place "off") when placeCardBySpeaker found no
 * side of the crab with room for the tall list. Glitch kept the bubble over the crab, nudged on
 * screen (ChoicesDialog.as 869-874, ChatBubble.as 111-165 keep_in_viewport_within_reason).
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';

import { placeCardBySpeaker, placeCardOverSpeaker } from '../public/js/speaker-card.js?v=1b69fa6e';

const root = join(import.meta.dirname, '..');
let chromium = null;
if (process.env.GRODDLE_TEST_PURE !== '1') {
  try {
    await import('../tools/qa/playwright-env.mjs');
    chromium = (await import('playwright')).chromium;
  } catch {
    /* no Playwright */
  }
}

const BLOCKS = (process.env.BLOCKS || '3,6,10').split(',');
const IPHONE = {
  viewport: { width: 393, height: 641 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
};

describe('#1165 a bubble with no side free stays over its speaker (pure)', () => {
  // A phone's world view under its bar, the crab low on it, a tune list too tall for any side.
  const view = { x: 0, y: 60, w: 393, h: 520 };
  const speaker = { left: 150, right: 230, top: 430, bottom: 500 };
  const card = { w: 276, h: 400 };
  it('no side has room: placeCardBySpeaker has no spot', () => {
    assert.equal(placeCardBySpeaker({ view, card, speaker }), null);
  });
  it('over the crab, clamped into the view', () => {
    const spot = placeCardOverSpeaker({ view, card, speaker });
    assert.equal(spot.how, 'over');
    assert.ok(spot.x >= view.x + 8 && spot.x + card.w <= view.x + view.w - 8, `across in view (${spot.x})`);
    assert.ok(spot.y >= view.y + 8 && spot.y + card.h <= view.y + view.h - 8, `down in view (${spot.y})`);
    assert.ok(spot.x <= (speaker.left + speaker.right) / 2 && (speaker.left + speaker.right) / 2 <= spot.x + card.w, 'over the crab');
  });
  it('a card taller than the view keeps its top in it; a crab out of view still hides it', () => {
    assert.deepEqual(placeCardOverSpeaker({ view, card: { w: 276, h: 900 }, speaker }), { x: 52, y: 68, how: 'over' });
    assert.equal(placeCardOverSpeaker({ view, card, speaker: { left: 500, right: 560, top: 430, bottom: 500 } }), null);
  });
  it('the crab feature falls back to it rather than hiding the list', () => {
    const src = readFileSync(join(root, 'public/js/features/crabs-feature.js'), 'utf8');
    assert.match(src, /placeCardBySpeaker\(\{ view, card: talkSize, speaker \}\) \|\| placeCardOverSpeaker\(\{ view, card: talkSize, speaker \}\)/);
  });
});

describe('#1165 the crab tune list shows on a phone', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.base = `http://127.0.0.1:${h.server.address().port}`;
    h.chrome = await openBrowser({ label: 'crab-pick-1165', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  for (const n of BLOCKS) {
    it(`393x641 with ${n} Musicblocks: tap Play a tune beside the crab, the list is visible`, { timeout: 60_000 }, async () => {
      const ctx = await h.chrome.browser.newContext(IPHONE);
      await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* */ } });
      const page = await ctx.newPage();
      try {
        await page.goto(`${h.base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&streetdemo=GLI2V0UN7RD1T2J&crabdemo=1&crabblocks=${n}&crabautoplay=goto&crabwait=2500&ui=modern`);
        await page.waitForFunction(() => document.querySelector('canvas')?.dataset.crabTalk === 'offer', null, { timeout: 30_000 });
        await page.waitForTimeout(400);
        const offer = await page.evaluate(() => document.getElementById('crab-talk').dataset.place);
        await page.locator('#crab-talk [data-crab-choice="play-music-yes"]').tap();
        await page.waitForFunction(() => document.querySelector('canvas')?.dataset.crabTalk === 'pick');
        await page.waitForTimeout(400);
        const s = await page.evaluate(() => {
          const b = document.getElementById('crab-talk');
          const r = b.getBoundingClientRect();
          return { place: b.dataset.place, vis: getComputedStyle(b).visibility, h: Math.round(r.height), pos: document.querySelector('canvas').dataset.crabPos };
        });
        console.log(`n=${n} offer=${offer}`, JSON.stringify(s));
        assert.notEqual(s.place, 'off', `the tune list is placed (offer was ${offer}; list ${s.h}px tall, ${s.pos})`);
        assert.equal(s.vis, 'visible');
        // Nothing draws over the open list: a notice (the stack lies over the list on a phone) and the
        // cards round it step under it. Every element is made hit-testable so elementFromPoint reads
        // the drawing order at each point where another box overlaps the list.
        await page.evaluate(() => window.groddleQA.notify.notice('A notice that lands while the tune list is open, long enough for two lines.', 8000));
        await page.waitForTimeout(500);
        const cover = await page.evaluate(() => {
          const st = document.createElement('style');
          st.textContent = '* { pointer-events: auto !important; }';
          document.head.appendChild(st);
          const t = document.getElementById('crab-talk');
          const a = t.getBoundingClientRect();
          const boxes = [...document.querySelectorAll('.notify-notices .notify-card, .hs-tip, [class*="moment"]')]
            .filter((el) => !t.contains(el) && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
          const hits = [];
          let overlaps = 0;
          for (const el of boxes) {
            const b = el.getBoundingClientRect();
            // Inside the list's rounded corners (its radius), where the list itself is drawn.
            const inset = (parseFloat(getComputedStyle(t).borderTopLeftRadius) || 0) + 2;
            const l = Math.max(a.left + inset, b.left + 2);
            const r = Math.min(a.right - inset, b.right - 2);
            const tp = Math.max(a.top + inset, b.top + 2);
            const bt = Math.min(a.bottom - inset, b.bottom - 2);
            if (r <= l || bt <= tp) continue;
            overlaps += 1;
            for (const x of [l, (l + r) / 2, r]) for (const y of [tp, (tp + bt) / 2, bt]) {
              const top = document.elementFromPoint(x, y);
              if (top && !t.contains(top)) hits.push(`${Math.round(x)},${Math.round(y)}: ${top.className || top.tagName}`);
            }
          }
          st.remove();
          return { overlaps, hits: hits.slice(0, 6) };
        });
        assert.ok(cover.overlaps > 0, 'a notice lies over the list here (else the check proves nothing)');
        assert.deepEqual(cover.hits, [], 'the list is on top wherever a notice or card meets it');
      } finally {
        await ctx.close().catch(() => {});
      }
    });
  }
});
