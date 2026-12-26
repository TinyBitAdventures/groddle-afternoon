/**
 * #1624 (desktop 1687x967, Gardening Tools Vendor): with a full pack the Buy card said "Buy: 1 for 12₡" with no
 * count and no reason ("Vendor offering only 1 pack of seed at a time ... Maybe the vendor could tell you
 * that?"). game.js renderVendorList keeps the count to what fits (vendorBuyMax, #1027) and at least one so Buy
 * can say why, so a full pack fell to a count of one, which hides the steps (data-count-single), and only
 * pressing Buy said "You can't buy that -- there's no more room in your inventory!".
 * Glitch: the Buy pane greyed Buy with "You don't have enough currants!" when not one was affordable
 * (StoreBuyUI.as 590-611) and its server refused a full pack with the line above, or sold what fit and said
 * "And N didn't fit in your inventory" (inc_stores.js 168-182). Now the card says it before Buy is pressed
 * (vendor.js vendorBuyLimit): the full-pack line, "Your inventory has room for only N more." when the pack
 * holds fewer than you could otherwise buy, and the currants line; the shelf tile's Buy 1 / Buy max are
 * greyed with the full-pack line too.
 * Run: node --test tests/vendor-full-pack-1624.test.js (GRODDLE_TEST_PURE=1: no browser;
 * GRODDLE_TEST_PUBLIC=<dir>: serve another copy of public/, to run the browser part against an older build)
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VENDOR_LIMIT_COPY, VENDOR_MAX_BUY, vendorBuyLimit, vendorBuyMax } from '../public/js/vendor.js?v=c05ad0b4';
import { PACK_COPY, roomFor, stackMaxOf } from '../public/js/pack-slots.js?v=6fbee0de';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
let playwright = null;
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }

/** 16 one-per-slot tools: the main pack bar full, no bags. */
const FULL_PACK = Object.fromEntries(['hoe', 'shovel', 'pick', 'fancy_pick', 'watering_can', 'knife_and_board', 'frying_pan', 'saucepan', 'blender', 'cocktail_shaker', 'awesome_pot', 'grinder', 'hatchet', 'bean_seasoner', 'scraper', 'tinkertool'].map((c) => [c, 1]));

describe('#1624: the Buy card says why its count stops short', () => {
  it('a full pack: Glitch\'s refusal, on the card, before Buy is pressed', () => {
    const room = roomFor(FULL_PACK, null, 'seed_spinach', VENDOR_MAX_BUY);
    assert.equal(room, 0, 'the pack in the report: 16/16, no spinach seed held');
    assert.equal(vendorBuyMax(12, 457067, room), 1, 'the count the card showed');
    assert.deepEqual(vendorBuyLimit(12, 457067, room), { kind: 'full', text: PACK_COPY.buyNone });
    assert.equal(PACK_COPY.buyNone, "You can't buy that -- there's no more room in your inventory!", 'inc_stores.js 170-173');
    assert.deepEqual(vendorBuyLimit(12, 457067, 0, { fullText: 'Gift Boxes say why.' }), { kind: 'full', text: 'Gift Boxes say why.' }, 'a main-pack-only item keeps packFullMessage\'s words');
  });

  it('room for fewer than you could buy: how many', () => {
    const per = stackMaxOf('seed_spinach');
    const inv = { ...FULL_PACK };
    delete inv.tinkertool;
    const room = roomFor(inv, null, 'seed_spinach', VENDOR_MAX_BUY);
    assert.equal(room, per, 'one free slot');
    assert.deepEqual(vendorBuyLimit(12, 457067, room), { kind: 'room', text: `Your inventory has room for only ${per} more.` });
    assert.equal(VENDOR_LIMIT_COPY.room(3), 'Your inventory has room for only 3 more.');
    assert.equal(VENDOR_LIMIT_COPY.room(1200), 'Your inventory has room for only 1,200 more.');
  });

  it('nothing said when room is not what holds it short', () => {
    assert.equal(vendorBuyLimit(12, 457067, VENDOR_MAX_BUY), null, 'the 999 cap holds it, not the pack');
    assert.equal(vendorBuyLimit(12, 120, 50), null, 'you can afford 10 and 50 fit');
    assert.equal(vendorBuyLimit(12, 120, 10), null, 'room equal to what you can afford');
    assert.equal(vendorBuyLimit(12, 457067, null), null, 'room not known');
    assert.equal(vendorBuyLimit(12, 457067, 5, { stockLeft: 3 }), null, 'a counted row with 3 left');
    assert.equal(vendorBuyLimit(12, 457067, 0, { stockLeft: 0 }), null, 'all out says its own line');
    assert.deepEqual(vendorBuyLimit(12, 457067, 5, { stockLeft: 9 }), { kind: 'room', text: VENDOR_LIMIT_COPY.room(5) });
  });

  it('too few currants for one: StoreBuyUI\'s tip, asked before room as the server did', () => {
    assert.deepEqual(vendorBuyLimit(12, 5, 0), { kind: 'afford', text: "You don't have enough currants!" });
    assert.deepEqual(vendorBuyLimit(0, 0, 50), { kind: 'room', text: VENDOR_LIMIT_COPY.room(50) }, 'free: only the pack holds it short');
  });

  it('player words: no em or en dashes', () => {
    for (const t of [VENDOR_LIMIT_COPY.afford, VENDOR_LIMIT_COPY.room(4), PACK_COPY.buyNone]) assert.doesNotMatch(t, /[–—]/);
  });

  it('game.js: the count card draws the line, escaped, and the shelf tile greys Buy 1 / Buy max on a full pack', () => {
    assert.match(game, /const buyLimit = isBuy\n\s*\? vendorBuyLimit\(unit, pc\.currants, buyRoom, \{/);
    assert.match(game, /fullText: buyRoom === 0 \? features\.query\('packFullMessage', vendorSelected, 'buy', engine\) : ''/);
    assert.match(game, /<p class="vendor-buy-limit" data-buy-limit="\$\{buyLimit\.kind\}">\$\{buyLimit\.kind === 'room' \? escapeHtml\(buyLimit\.text\) : `<b>\$\{escapeHtml\(buyLimit\.text\)\}<\/b>`\}<\/p>/);
    assert.match(game, /else if \(buyRoom === 0\) reason = features\.query\('packFullMessage', cls, 'buy', engine\) \|\| PACK_COPY\.buyNone;/);
  });
});

const LOCK_WAIT_MS = 30 * 60_000;
describe('#1624: a full pack at a vendor, the player\'s way (1687x967, Modern)', { skip: (!playwright && 'no playwright') || (process.env.GRODDLE_TEST_PURE === '1' && 'GRODDLE_TEST_PURE') }, () => {
  let br = null;
  let server = null;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: process.env.GRODDLE_TEST_PUBLIC || join(root, 'public') });
    try { br = await openBrowser({ label: 'vendor full pack 1624 test', waitMs: LOCK_WAIT_MS }); } catch (e) { console.error(`no chromium: ${e.message}`); }
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await br?.close();
    await server?.stop();
  });
  it('the Buy card says the pack is full before Buy is pressed', { timeout: 180_000 }, async (t) => {
    if (!br) { t.skip('no chromium'); return; }
    const ctx = await br.browser.newContext({ viewport: { width: 1687, height: 967 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const base = `http://127.0.0.1:${server.port ?? server.address().port}`;
    await page.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&awardautoclose=1&hstip=0&ui=modern`);
    await page.waitForFunction(() => window.groddleQA?.snapshot?.()?.interactables?.length && window.groddlePack?.grant, null, { timeout: 90_000 });
    await page.waitForTimeout(2500);
    const snap = () => page.evaluate(() => window.groddleQA.snapshot());
    let s = await snap();
    const v = s.interactables.find((i) => /street_spirit|vendor/.test(i.classId));
    assert.ok(v, 'the starter street has its vendor');
    for (let k = 0; k < 60; k++) {
      s = await snap();
      const dx = v.x - s.player.x;
      if (Math.abs(dx) < 40) break;
      const key = dx > 0 ? 'd' : 'a';
      await page.keyboard.down(key); await page.waitForTimeout(Math.min(400, Math.abs(dx) * 1.2)); await page.keyboard.up(key);
    }
    s = await snap();
    const live = s.interactables.find((i) => i.classId === v.classId);
    await page.mouse.click(live.page.x, live.page.y);
    await page.waitForTimeout(700);
    if (!(await page.evaluate(() => document.querySelectorAll('#verb-menu-list button').length))) {
      await page.keyboard.press('e');
      await page.waitForTimeout(700);
      await page.evaluate(() => { const box = document.getElementById('enter-chooser'); if (box && !box.hidden) [...box.querySelectorAll('.feed-picker-choice[data-kind]')].find((b) => /spirit|vendor|groc/i.test(b.textContent + b.dataset.classId))?.click(); });
      await page.waitForTimeout(500);
    }
    const m = await page.evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      [...document.querySelectorAll('#verb-menu-list button, #verb-menu button')].find((el) => /browse|buy|goods/i.test(el.textContent))?.click();
      await wait(800);
      const tile = document.querySelector('#vendor-list [data-vendor-item]');
      const cls = tile?.dataset.vendorItem;
      if (!cls) return null;
      // Fill the pack (and any bags) with one-per-slot tools until not one more of this item fits.
      const filler = ['hoe', 'shovel', 'watering_can'].find((c) => c !== cls);
      for (let k = 0; k < 200 && window.groddlePack.room(cls, 1) > 0; k++) window.groddlePack.grant(filler, 1);
      const room = window.groddlePack.room(cls, 1);
      await wait(300);
      document.querySelector(`#vendor-list [data-vendor-item="${CSS.escape(cls)}"]`)?.click();
      await wait(600);
      const d = document.getElementById('vendor-detail');
      const line = d?.querySelector('[data-buy-limit]');
      const go = d?.querySelector('[data-v-go]');
      return {
        cls,
        room,
        open: Boolean(d && !d.hidden),
        kind: line?.dataset.buyLimit || '',
        text: line?.textContent.trim() || '',
        shown: Boolean(line && line.getClientRects().length),
        go: go?.textContent.trim() || '',
      };
    });
    console.log(JSON.stringify(m));
    await ctx.close();
    assert.ok(m, 'the vendor opened with something to buy');
    assert.equal(m.room, 0, 'the pack is full for it');
    assert.ok(m.open, 'the Buy card opened');
    assert.match(m.go, /^Buy: 1 for /, 'the count falls to one, as in the report');
    assert.equal(m.kind, 'full', 'the card says why');
    assert.ok(m.shown, 'and the line is drawn');
    assert.match(m.text, /no more room in your inventory|main pack bar/);
    assert.deepEqual(errors, []);
  });
});
