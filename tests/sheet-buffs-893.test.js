/**
 * #893 (an iPhone upright, 430 x 873, Modern): with a buff running, the buff chips stood on the × of a
 * full-width upright sheet (Make, Buffs, Quests, a vendor, Skills), so the player could not close Make to
 * get back to their bags. The chip column beside a sheet (style.css, the 560 px rule, G558) was written for
 * 320 px side sheets; the phone layout made upright sheets full width (G1194, FULL SHEETS), and panel-shell
 * measured --inset-l only on a resize (the sheet before it docked: 336 px; after an iPhone's bars slid, 438).
 * Austin's call (2026-12-02): while an upright sheet is open on a phone the chips stand IN the sheet's
 * header, left of the ×, visible and tappable, never over a button; the title shrinks to an ellipsis; with
 * several buffs, as many as fit and a "+N" chip that opens Buffs. Sideways phones and side sheets keep
 * the column (js/ui/sheet-buffs.js). Root R1.
 * - pure: the fit, the no-room rule, the header's ×, the CSS and the wiring;
 * - the reproduction (WebKit as an iPhone 15 Pro and Chrome touch at 430 x 873, one buff, Make open, a
 *   resize): Make's × takes the tap at its centre (failed on 68bbf87f026: a chip's time over it);
 * - no chip box meets any header button of Make, Buffs, Quests, Skills or the Furniture Store at 430 x 873,
 *   390 x 844 and 384 x 748 with 1, 3 and 6 buffs; the chips shown plus "+N" count every buff; a chip
 *   opens Buffs.
 * Run: node --test tests/sheet-buffs-893.test.js (GRODDLE_TEST_PURE=1: the pure checks only;
 * GRODDLE_GAME_PUBLIC=<a public/ folder> serves another checkout, e.g. the base, for the reproduction).
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COLUMN_ROOM, fitHeaderChips, headOf, sheetLeavesNoColumn } from '../public/js/ui/sheet-buffs.js?v=39d1ffad';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('#893 buff chips in a full sheet\'s header (pure)', () => {
  it('fits as many chips as the room takes, then "+N" for the rest; one slot at least', () => {
    assert.deepEqual(fitHeaderChips({ room: 200, chipW: 40, gap: 4, count: 1 }), { shown: 1, more: 0 });
    assert.deepEqual(fitHeaderChips({ room: 200, chipW: 40, gap: 4, count: 4 }), { shown: 4, more: 0 });
    // 200 px holds four 40 px chips 4 apart: five buffs show three and "+2".
    assert.deepEqual(fitHeaderChips({ room: 200, chipW: 40, gap: 4, count: 5 }), { shown: 3, more: 2 });
    assert.deepEqual(fitHeaderChips({ room: 10, chipW: 40, gap: 4, count: 3 }), { shown: 0, more: 3 });
    assert.deepEqual(fitHeaderChips({ room: 10, chipW: 40, gap: 4, count: 1 }), { shown: 1, more: 0 });
    // The strip draws six at most: eight buffs in a wide header still say "+2".
    assert.deepEqual(fitHeaderChips({ room: 900, chipW: 40, gap: 4, count: 8, avail: 6 }), { shown: 6, more: 2 });
    assert.deepEqual(fitHeaderChips({ room: 200, chipW: 40, gap: 4, count: 0 }), { shown: 0, more: 0 });
  });

  it('a sheet leaves no column when it ends within the column\'s room of the screen\'s edge', () => {
    assert.equal(COLUMN_ROOM, 50);
    assert.equal(sheetLeavesNoColumn(430, 430), true); // an upright phone's full sheet
    assert.equal(sheetLeavesNoColumn(360, 384), true); // a 360 px sheet in a 384 px window
    assert.equal(sheetLeavesNoColumn(328, 384), false); // a 320 px sheet leaves the column its 56 px
    assert.equal(sheetLeavesNoColumn(368, 873), false); // a sideways column
    assert.equal(sheetLeavesNoColumn(368, 1280), false);
    assert.equal(sheetLeavesNoColumn(0, 430), false);
  });

  it('the header\'s close is its last button (a vendor\'s Buy and Sell tabs stand before it)', () => {
    const btn = (id) => ({ tagName: 'BUTTON', id });
    const head = { children: [{ tagName: 'IMG' }, { tagName: 'H2' }, { tagName: 'DIV', id: 'tabs' }, btn('vendor-close')] };
    const sheet = { querySelector: (s) => (s.includes('.ui-sheet-head') ? head : null) };
    assert.equal(headOf(sheet).close.id, 'vendor-close');
    assert.equal(headOf({ querySelector: () => null }), null);
  });

  it('style.css: the chips in the header, sized with tokens; the strip steps aside; the column stays for side sheets', () => {
    const css = read('public/style.css');
    assert.match(css, /:root\[data-ui="modern"\]\[data-sheet-buffs\] #game-root #buff-strip \{ display: none !important; \}/);
    const at = css.indexOf('[data-ui="modern"] #game-root .sheet-buffs > .buff-chip {');
    assert.ok(at > 0);
    const chip = css.slice(at, css.indexOf('}', at));
    assert.match(chip, /height: 44px/);
    assert.match(chip, /border-radius: var\(--radius-xl\)/);
    assert.match(css, /:has\(> \.sheet-buffs\) > :is\(h2, \.feat-title-lockup\) \{[^}]*text-overflow: ellipsis/);
    // The 560 px column for a 320 px side sheet is still there.
    assert.match(css, /left: min\(var\(--inset-l, 0px\), calc\(100% - 50px\)\)/);
  });

  it('game.js copies the strip into the header on every strip draw and every phone layout frame; panel-shell measures again when a sheet docks', () => {
    const game = read('public/game.js');
    assert.match(game, /import \{ mountSheetBuffs \} from '\.\/js\/ui\/sheet-buffs\.js\?v=[0-9a-f]{8}';/);
    assert.match(game, /strip\.dataset\.count = String\(rows\.length\);/);
    assert.equal((game.match(/sheetBuffs\?\.sync\(\)/g) || []).length, 3);
    assert.match(game, /const buffDemoItems = \[\.\.\.new Set\(String\(bootParams\.get\('buffdemo'\)/);
    const shell = read('public/js/ui/panel-shell.js');
    assert.match(shell, /attributeFilter: \['data-phone-sheet', 'data-phone-sheet-full'\]/);
  });
});

let playwright = null;
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }
const PUBLIC = process.env.GRODDLE_GAME_PUBLIC || join(root, 'public');
const LOCK_WAIT_MS = 30 * 60_000;
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
// The longest first (Spinach lasts seconds): a one-buff run keeps its chip to the end.
const BUFFS = ['hairball_flower', 'rookswort', 'purple_flower', 'silvertongue', 'rubeweed', 'spinach'];
const SIZES = [[430, 873], [390, 844], [384, 748]];
const QUIET = 'autostart=1&fresh=1&resetgame=1&questoffer=off&awardautoclose=1&hstip=0&seasonnotice=off&buffactivate=1';
const REPRO = `/play/?${QUIET}&streetdemo=GA51BMHT2562Q3D&buffdemo=hairball_flower`;
const ROUTE = (n) => `/play/?${QUIET}&homedemo=decorate&buffdemo=${BUFFS.slice(0, n).join(',')}`;
const RUNS = [
  ['webkit', 'WebKit (iPhone 15 Pro)', (w, h) => ({ ...playwright.devices['iPhone 15 Pro'], viewport: { width: w, height: h }, reducedMotion: 'reduce' })],
  ['chromium', 'Chrome touch', (w, h) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: UA, reducedMotion: 'reduce' })],
];

/** Make's × and what takes a tap at its centre; the header chips. */
const closeLook = () => {
  const x = document.getElementById('make-close');
  const b = x.getBoundingClientRect();
  const hit = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2);
  return { hit: hit ? `${hit.tagName.toLowerCase()}#${hit.id}` : '', onX: Boolean(hit && (hit === x || x.contains(hit))), sheet: document.getElementById('game-root').dataset.sheet || '' };
};

/** The open sheet's header buttons and every chip in sight: their overlaps, the × hit test, the counts. */
const sheetLook = (sel) => {
  const sheet = document.querySelector(sel);
  if (!sheet || sheet.hidden || !sheet.getClientRects().length) return { open: false };
  const head = sheet.querySelector('.ui-sheet-head');
  const visible = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]');
  const chips = [...document.querySelectorAll('.buff-chip')].filter(visible);
  const controls = [...head.querySelectorAll('button, [role="tab"], input, select, a[href]')].filter((e) => visible(e) && !e.classList.contains('buff-chip'));
  const r = (e) => e.getBoundingClientRect();
  const meets = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
  const overlaps = [];
  for (const c of chips) for (const k of controls) if (meets(r(c), r(k))) overlaps.push(`${c.getAttribute('aria-label')} over ${k.id || k.textContent.trim() || k.className}`);
  const x = [...head.children].filter((e) => e.tagName === 'BUTTON' && !e.classList.contains('buff-chip')).pop();
  const xb = r(x);
  const hit = document.elementFromPoint((xb.left + xb.right) / 2, (xb.top + xb.bottom) / 2);
  const more = chips.find((c) => c.classList.contains('sheet-buffs-more'));
  const title = head.querySelector('h2');
  return {
    open: true,
    overlaps,
    xOnTop: Boolean(hit && (hit === x || x.contains(hit))),
    xHit: hit ? `${hit.tagName.toLowerCase()}#${hit.id}.${[...hit.classList].join('.')}` : '',
    inHead: chips.filter((c) => head.contains(c)).length,
    outside: chips.filter((c) => !head.contains(c)).length,
    shown: chips.filter((c) => head.contains(c) && !c.classList.contains('sheet-buffs-more')).length,
    more: more ? Number(more.textContent.replace('+', '')) : 0,
    count: Number(document.getElementById('buff-strip').dataset.count || 0),
    titleW: title ? title.getBoundingClientRect().width : 0,
    // The header's chips on the ×'s row (a vendor's tabs have a row of their own under it).
    offRow: chips.filter((c) => head.contains(c)).filter((c) => { const m = (r(c).top + r(c).bottom) / 2; return m < xb.top || m > xb.bottom; }).length,
  };
};

const SHEETS = [
  ['Make', '#make-panel', () => document.getElementById('make-btn').click(), () => document.getElementById('make-close').click()],
  ['Buffs', '#buffs-panel', () => document.getElementById('buffs-btn').click(), () => document.getElementById('buffs-close').click()],
  ['Quests', '#quest-panel', () => document.getElementById('menu-quest-btn').click(), () => document.getElementById('quest-close').click()],
  ['Skills', '#skills-panel', () => document.getElementById('skills-btn').click(), () => document.getElementById('skills-close').click()],
  ['the Furniture Store', '#vendor-panel', () => document.querySelector('[data-home-store]').click(), () => document.getElementById('vendor-close').click()],
];

async function boot(browser, opts, path) {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
  const tab = await ctx.newPage();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`http://127.0.0.1:${server.port}${path}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await tab.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden') && document.documentElement.classList.contains('phone-layout'), null, { timeout: 60_000 });
  await tab.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click(); });
  await tab.waitForTimeout(1200);
  return { ctx, tab, errors };
}

let server = null;
for (const [engine, label, ctxOf] of RUNS) {
  describe(`#893 buff chips and an upright sheet's × in ${label}`, { skip: (!playwright && 'no playwright') || (process.env.GRODDLE_TEST_PURE === '1' && 'GRODDLE_TEST_PURE') }, () => {
    let br = null;
    before(async () => {
      if (!server) {
        const { startServer } = await import('../tools/qa/serve.mjs');
        server = await startServer({ root: PUBLIC });
      }
    });
    after(async () => {
      if (engine === RUNS[RUNS.length - 1][0]) await server?.stop?.();
    });
    const withBrowser = async (t, what, fn) => {
      const { openBrowser } = await import('../tools/qa/browser.mjs');
      try {
        br = await openBrowser({ label: `#893 ${what} (${engine})`, waitMs: LOCK_WAIT_MS, ...(engine === 'webkit' ? { engine } : {}) });
      } catch (e) { t.skip(`no ${engine}: ${e.message}`); return; }
      try { await fn(br.browser); } finally { await br.close(); }
    };

    it('the reproduction: 430 x 873, one buff, Make open and a resize: Make\'s × takes the tap', { timeout: LOCK_WAIT_MS + 120_000 }, async (t) => {
      await withBrowser(t, 'repro', async (browser) => {
        const { ctx, tab, errors } = await boot(browser, ctxOf(430, 873), REPRO);
        try {
          await tab.evaluate(() => document.getElementById('make-btn').click());
          await tab.waitForTimeout(1000);
          const open = await tab.evaluate(closeLook);
          // An iPhone fires resize as Safari's bars slide: panel-shell measured --inset-l again from the full sheet.
          await tab.evaluate(() => window.dispatchEvent(new Event('resize')));
          await tab.waitForTimeout(700);
          const resized = await tab.evaluate(closeLook);
          assert.equal(open.sheet, 'make-panel');
          assert.ok(open.onX, `Make's × should take the tap, got ${open.hit}`);
          assert.ok(resized.onX, `after a resize Make's × should take the tap, got ${resized.hit}`);
          assert.deepEqual(errors, []);
        } finally {
          await ctx.close();
        }
      });
    });

    for (const n of [1, 3, 6]) {
      it(`${n} buff${n === 1 ? '' : 's'}: at ${SIZES.map((s) => s.join(' x ')).join(', ')} no chip meets a header button of Make, Buffs, Quests, Skills or the Furniture Store; every buff counted; a chip opens Buffs`, { timeout: LOCK_WAIT_MS + 180_000 }, async (t) => {
        await withBrowser(t, `${n} buffs`, async (browser) => {
          const [w0, h0] = SIZES[0];
          const { ctx, tab, errors } = await boot(browser, ctxOf(w0, h0), ROUTE(n));
          const bad = [];
          try {
            const count = await tab.evaluate(() => Number(document.getElementById('buff-strip').dataset.count || 0));
            assert.ok(count >= Math.min(n, 3), `${count} buffs running of ${n} asked`);
            for (const [w, h] of SIZES) {
              await tab.setViewportSize({ width: w, height: h });
              await tab.waitForTimeout(500);
              for (const [name, sel, open, shut] of SHEETS) {
                await tab.evaluate(`(${open})()`);
                await tab.waitForTimeout(600);
                const s = await tab.evaluate(sheetLook, sel);
                const at = `${w}x${h} ${name}`;
                if (!s.open) { bad.push(`${at}: did not open`); continue; }
                if (s.overlaps.length) bad.push(`${at}: ${s.overlaps.join('; ')}`);
                if (!s.xOnTop) bad.push(`${at}: the × does not take the tap (${s.xHit})`);
                if (s.outside) bad.push(`${at}: ${s.outside} chip(s) outside the header`);
                if (!s.inHead) bad.push(`${at}: no chip in the header`);
                if (s.shown + s.more !== s.count) bad.push(`${at}: ${s.shown} chips and +${s.more} for ${s.count} buffs`);
                if (s.offRow) bad.push(`${at}: ${s.offRow} chip(s) off the ×'s row`);
                if (s.titleW < 24) bad.push(`${at}: the title squeezed to ${Math.round(s.titleW)} px`);
                await tab.evaluate(`(${shut})()`);
                await tab.waitForTimeout(400);
              }
            }
            // A chip (or "+N") in Make's header opens Buffs.
            await tab.evaluate(() => document.getElementById('make-btn').click());
            await tab.waitForTimeout(600);
            await tab.locator('#make-panel .sheet-buffs > .buff-chip:not([hidden])').first().tap();
            await tab.waitForTimeout(600);
            const now = await tab.evaluate(() => document.getElementById('game-root').dataset.sheet || '');
            if (now !== 'buffs-panel') bad.push(`a header chip opened "${now}", not Buffs`);
            assert.deepEqual(bad, []);
            assert.deepEqual(errors, []);
          } finally {
            await ctx.close();
          }
        });
      });
    }
  });
}
