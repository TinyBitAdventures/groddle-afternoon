/**
 * #1060: the catalog's cards under the Animated filter (items/?anim=1) lay out cleanly in Chrome,
 * desktop and phone: a card with both a Not in Groddle tag and the Moves badge, and a card with a
 * 40-character name, keep every part (tags, picture, name, status) in its own box, none overlapping
 * another or leaving the card, the name clamped to its lines with an ellipsis; and the filter's chips
 * sit clear of the sticky site nav when the page scrolls them to the top.
 * Run: node --test tests/encyclo-anim-cards-1060.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let chromium = null;
try {
  ({ chromium } = await import('playwright'));
} catch {
  chromium = null;
}

const LONG = 'Draught of Exceedingly Long Amicability!';
const VIEWS = {
  desktop: { viewport: { width: 1280, height: 900 } },
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
};

/** Every card's parts and their boxes, measured in the page. */
function measure() {
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, r: r.right, b: r.bottom };
  };
  return [...document.querySelectorAll('.cat-card')].map((card) => {
    const parts = [
      ...[...card.querySelectorAll('.cat-card-tag, .cat-card-moves')].map((el) => ['tag', el]),
      ['icon', card.querySelector('.cat-ic')],
      ['name', card.querySelector('.cat-name')],
      ['status', card.querySelector('.cat-st')],
    ].filter(([, el]) => el && el.getClientRects().length);
    const name = card.querySelector('.cat-name');
    const cs = getComputedStyle(name);
    // The name's laid-out lines (a clamp hides the ones past it, with an ellipsis): the distinct tops of its text.
    const range = document.createRange();
    range.selectNodeContents(name.firstChild);
    const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
    const clamp = Number(cs.webkitLineClamp) || 0;
    return {
      title: card.title,
      card: box(card),
      parts: parts.map(([k, el]) => ({ k, text: el.textContent.trim(), ...box(el) })),
      shown: clamp ? Math.min(lines, clamp) : lines,
      lines,
      clamp,
      room: name.getBoundingClientRect().height / parseFloat(cs.lineHeight),
      hidden: cs.overflow === 'hidden' || cs.overflowY === 'hidden',
    };
  });
}

const overlaps = (a, b) => Math.min(a.r, b.r) - Math.max(a.x, b.x) > 0.5 && Math.min(a.b, b.b) - Math.max(a.y, b.y) > 0.5;

describe('the Animated filter\'s cards in Chrome (#1060)', { skip: !chromium && 'no playwright' }, () => {
  let server = null;
  let chrome = null;
  let base = '';
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    base = `http://127.0.0.1:${server.address().port}`;
    chrome = await openBrowser({ label: 'anim cards test', waitMs: 30 * 60_000 });
  }, { timeout: 31 * 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop?.();
  });

  for (const [view, opts] of Object.entries(VIEWS)) {
    it(`${view}: no part of any card overlaps another or leaves the card, with both badges and a 40-character name`, async () => {
      assert.equal(LONG.length, 40);
      const ctx = await chrome.browser.newContext(opts);
      try {
        const page = await ctx.newPage();
        // One more card: retired (so Not in Groddle) and animated, with a 40-character name.
        await page.route(/\/encyclopedia\/items\/data\.json/, async (route) => {
          const res = await route.fetch();
          const data = await res.json();
          const like = data.items.find((i) => i.id === 'potion_alphabet_sauce');
          data.items.unshift({ ...like, id: 'zz_long_name_1060', name: LONG });
          await route.fulfill({ response: res, json: data });
        });
        await page.goto(`${base}/encyclopedia/items/?anim=1`, { waitUntil: 'load' });
        await page.waitForSelector('.cat-card');
        const cards = await page.evaluate(measure);
        const both = cards.filter((c) => c.parts.filter((p) => p.k === 'tag').length > 1);
        assert.ok(both.length >= 3, 'cards with Not in Groddle and Moves');
        const long = cards.find((c) => c.title === LONG);
        assert.ok(long, 'the long name is shown');
        assert.ok(long.lines > long.shown, 'the long name is clamped');
        const bad = [];
        for (const c of cards) {
          for (const p of c.parts) {
            if (p.x < c.card.x - 0.5 || p.r > c.card.r + 0.5 || p.y < c.card.y - 0.5 || p.b > c.card.b + 0.5) bad.push(`${c.title}: ${p.k} leaves the card`);
          }
          for (let i = 0; i < c.parts.length; i += 1) {
            for (let j = i + 1; j < c.parts.length; j += 1) {
              if (overlaps(c.parts[i], c.parts[j])) bad.push(`${c.title}: ${c.parts[i].k} "${c.parts[i].text}" overlaps ${c.parts[j].k} "${c.parts[j].text}"`);
            }
          }
          // The lines it shows fit its box; any more are clamped away inside it.
          if (c.shown > c.room + 0.05) bad.push(`${c.title}: shows ${c.shown} lines in room for ${c.room.toFixed(2)}`);
          if (c.lines > c.shown && !c.hidden) bad.push(`${c.title}: ${c.lines} lines, clamped to ${c.shown}, not hidden`);
          // A clamped name's box is just its shown lines: a taller box shows the top of the next line under the ellipsis.
          if (c.lines > c.shown && c.room > c.shown + 0.05) bad.push(`${c.title}: clamped to ${c.shown} lines in a box of ${c.room.toFixed(2)}`);
        }
        assert.deepEqual(bad, []);
        // The chips scrolled to the top of the page sit below the sticky nav.
        const clear = await page.evaluate(() => {
          const chip = document.querySelector('[data-anim="1"]');
          const nav = document.querySelector('.site-nav, header');
          chip.scrollIntoView({ block: 'start', behavior: 'instant' }); // the page's scroll-padding-top (site-nav.css)
          return { chip: chip.getBoundingClientRect().top, nav: nav ? nav.getBoundingClientRect().bottom : 0 };
        });
        assert.ok(clear.chip >= clear.nav, `the Animated chip (${clear.chip}) is under the nav (${clear.nav})`);
      } finally {
        await ctx.close();
      }
    });
  }
});
