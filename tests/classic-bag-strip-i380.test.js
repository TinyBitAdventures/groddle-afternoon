/**
 * I380 (Austin 2026-12-07), restored from Glitch: in Classic an open bag's contents sit inside the pack
 * strip, as in the client, instead of floating over the game. The client drew the open bag's slots in the
 * strip's top slot row (y = margin_top 10, less its 4 px padding) and slid the 16 pack slots down to
 * y 72 (_h) in .3 s, inside the 132 px band under the view (PackDisplayManager.as 63, 87, 1131-1145,
 * closeContainer 1178; PackContainerView.as 35, 221). Windows (Make, the Map) end at the view's foot,
 * so they sit above the strip and the bag never covers them. A click outside still leaves it open (#287).
 * Modern keeps its tray over the row; a phone shows Modern (Classic is desktop only).
 * Run: node --test tests/classic-bag-strip-i380.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const classic = readFileSync(join(ROOT, 'public/css/classic.css'), 'utf8');
const BAR = ':root[data-ui="classic"]:not(.stage-pinned) #game-root #pack-bar:not([data-hb-dock])';

let chromium = null;
try { ({ chromium } = await import('playwright')); } catch { chromium = null; }

/** The body of the rule whose selector is exactly `selector`. */
function rule(css, selector) {
  const at = css.indexOf(`\n${selector} {`);
  assert.ok(at >= 0, `rule ${selector}`);
  const open = css.indexOf('{', at + selector.length);
  return css.slice(open + 1, css.indexOf('}', open));
}

describe('the open bag in the Classic strip (css/classic.css)', () => {
  it('the bag\'s row at the band\'s top (10 less its padding 4), the pack slots down at 72, in .3 s easeInCubic', () => {
    assert.match(rule(classic, `${BAR}:has(> .pack-bag-row:not([hidden]))`), /padding-top:\s*calc\(72 \* var\(--cu\)\)/);
    assert.match(rule(classic, BAR), /transition:\s*padding-top 0\.3s cubic-bezier\(0\.55, 0\.055, 0\.675, 0\.19\)/);
    const tray = rule(classic, `${BAR} > .pack-bag-row:not([hidden])`);
    assert.match(tray, /top:\s*calc\(6 \* var\(--cu\)\)/);
    assert.match(tray, /bottom:\s*auto/);
    assert.match(tray, /padding:\s*calc\(4 \* var\(--cu\)\)/);
    // One row of slots, as the client's PackContainerView.
    const slots = rule(classic, `${BAR} > .pack-bag-row .pack-slots.pack-bag-slots`);
    assert.match(slots, /grid-auto-flow:\s*column/);
    assert.match(slots, /grid-template-rows:\s*calc\(53 \* var\(--cu\)\)/);
  });

  it('the head is an 80 wide label box (PackDisplayManager.as 55) that gives way to the slots', () => {
    const head = rule(classic, `${BAR} > .pack-bag-row .pack-bag-head`);
    assert.match(head, /flex:\s*0 100 calc\(80 \* var\(--cu\)\)/);
    assert.match(head, /min-width:\s*calc\(48 \* var\(--cu\)\)/, 'room for Options and close');
  });

  it('Decoration Mode\'s docked pack keeps its tray over the tabs', () => {
    assert.match(classic, /:root\[data-ui="classic"\]\[data-home-tray="pack"\] #game-root \.pack-bag-row \{ bottom:/);
  });
});

describe('the open bag in the Classic strip (Chrome)', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const QUERY = '/play/?autostart=1&questoffer=off&hstip=0&discovery=off';
  let server = null;
  let chrome = null;
  let base = '';

  async function open({ width, height, ui = 'classic', phone = false }) {
    const ctx = await chrome.browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, ...(phone ? { isMobile: true, hasTouch: true, userAgent: UA } : {}) });
    await ctx.addInitScript((skin) => {
      localStorage.setItem('groddle-play-device', 'qa-game');
      if (skin === 'classic') localStorage.setItem('groddle_ui', 'classic');
    }, ui);
    const tab = await ctx.newPage();
    await tab.goto(`${base}${QUERY}${ui === 'classic' ? '&ui=classic' : ''}`);
    await tab.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
    await tab.waitForFunction(() => document.querySelectorAll('.pack-slot.pack-bag').length >= 2, null, { timeout: 30_000 });
    await tab.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click(); });
    return { ctx, tab };
  }
  /** Opens the bag whose label matches `name` and waits for its row to settle in place. */
  async function openBag(tab, name) {
    await tab.evaluate((n) => [...document.querySelectorAll('.pack-slot.pack-bag')].find((s) => new RegExp(n).test(s.getAttribute('aria-label') || '')).click(), name);
    await tab.waitForFunction(() => { const t = document.getElementById('pack-bag'); return t && !t.hidden && t.querySelector('.pack-slot'); }, null, { timeout: 5000 });
    // The .3 s slide, waited for by its own end: on a busy computer a fixed 400 ms read the slots half way down.
    await tab.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
    await tab.waitForFunction(() => document.getElementById('pack-bar').getAnimations({ subtree: true }).every((a) => !(a instanceof CSSTransition) || a.playState === 'finished'), null, { timeout: 15_000 });
  }
  const rects = (tab) => tab.evaluate(() => {
    const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
    const root = document.getElementById('game-root');
    const rr = r(root);
    const cvh = parseFloat(getComputedStyle(root).getPropertyValue('--cvh')) || 0;
    const tray = document.getElementById('pack-bag');
    const make = document.querySelector('#make-panel:not([hidden]) > .make-card');
    // Nothing covers the tray's slots and buttons: each one's middle hits itself.
    const hits = [...tray.querySelectorAll('.pack-slot, .pack-bag-options, .pack-bag-close')].filter((el) => {
      const b = el.getBoundingClientRect();
      if (b.right > tray.getBoundingClientRect().right) return true; // scrolled out of a narrow view: not this check's
      const at = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return el === at || el.contains(at);
    }).length;
    return {
      ui: document.documentElement.dataset.ui,
      bar: r(document.getElementById('pack-bar')),
      tray: r(tray),
      row: r(document.getElementById('pack-row') || document.querySelector('#pack-bar .pack-row')),
      openBag: r(document.querySelector('.pack-slot.pack-bag.is-open')),
      world: rr && { l: rr.l, t: rr.t, r: rr.r, b: rr.t + cvh },
      make: r(make),
      parts: tray.querySelectorAll('.pack-slot, .pack-bag-options, .pack-bag-close').length,
      hits,
      head: tray.querySelector('.pack-bag-head strong')?.textContent || '',
    };
  });
  const overlaps = (a, b) => Boolean(a && b) && a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
  const inside = (a, b) => a.l >= b.l - 0.5 && a.r <= b.r + 0.5 && a.t >= b.t - 0.5 && a.b <= b.b + 0.5;

  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'I380 Classic bag strip test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(ROOT, 'public') });
    base = `http://127.0.0.1:${server.address().port}`;
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop();
  });

  for (const [width, height] of [[1280, 720], [1440, 900], [1920, 1080]]) {
    it(`${width}x${height}: the open Red Toolbox sits in the strip, clear of the game and of Make`, { timeout: 90_000 }, async () => {
      const { ctx, tab } = await open({ width, height });
      try {
        await openBag(tab, 'Red Toolbox');
        const got = await rects(tab);
        assert.equal(got.ui, 'classic');
        assert.equal(got.head, 'Red Toolbox');
        assert.ok(inside(got.tray, got.bar), `the tray ${JSON.stringify(got.tray)} inside the strip ${JSON.stringify(got.bar)}`);
        assert.ok(got.tray.t >= got.world.b - 0.5, `the tray starts under the game area (${got.tray.t} >= ${got.world.b})`);
        assert.ok(!overlaps(got.tray, got.world), 'the game area is not covered');
        assert.ok(got.row.t >= got.tray.b - 0.5, 'the pack slots slid down under it');
        assert.ok(got.row.b <= got.bar.b + 0.5, 'and still fit in the strip');
        // Risen 6, it meets the row's 61 tall box at 67 (PackContainerView.as 221; PackSlot.as drawFullBox): no gap.
        assert.ok(got.openBag.t <= got.tray.b + 0.5 && got.openBag.t >= got.tray.b - 8, `the open bag's slot joins the row above it (${got.openBag.t} by ${got.tray.b})`);
        assert.equal(got.hits, got.parts, 'every slot, Options and close takes its own click');
        // #287: a click on the street leaves it open; Make opens above the strip, the bag under it uncovered.
        await tab.mouse.click(Math.round(got.world.l + (got.world.r - got.world.l) * 0.4), Math.round(got.world.t + (got.world.b - got.world.t) * 0.4));
        await tab.keyboard.press('n');
        await tab.waitForSelector('#make-panel:not([hidden]) > .make-card', { timeout: 5000 });
        await tab.waitForTimeout(300);
        const make = await rects(tab);
        assert.ok(make.tray && make.make, 'the bag stays open with Make open');
        assert.ok(make.make.b <= make.bar.t + 0.5, 'Make ends above the strip');
        assert.ok(!overlaps(make.tray, make.make), 'the bag does not cover Make');
        assert.equal(make.hits, make.parts);
      } finally {
        await ctx.close();
      }
    });
  }

  it('1440x900: close, Options, another bag, the keys, search and a drag in and out all still work', { timeout: 90_000 }, async () => {
    const { ctx, tab } = await open({ width: 1440, height: 900 });
    try {
      await openBag(tab, 'Red Toolbox');
      const shut = await rects(tab);
      // Close: the tray goes and the slots slide back up.
      await tab.click('#pack-bag .pack-bag-close');
      await tab.waitForFunction(() => document.getElementById('pack-bag').hidden, null, { timeout: 5000 });
      await tab.waitForTimeout(400);
      const closed = await tab.evaluate(() => document.querySelector('#pack-bar .pack-row').getBoundingClientRect().top);
      assert.ok(closed < shut.row.t - 20, `the row back up (${closed} < ${shut.row.t})`);
      // Another bag while one is open: the strip shows the new one.
      await openBag(tab, 'Red Toolbox');
      await openBag(tab, 'Bigger Bag');
      const other = await rects(tab);
      assert.match(other.head, /Bigger Bag/);
      assert.ok(inside(other.tray, other.bar));
      // Options opens the bag's menu.
      await tab.click('#pack-bag .pack-bag-options');
      await tab.waitForFunction(() => !document.getElementById('pack-popover')?.hidden, null, { timeout: 5000 });
      await tab.keyboard.press('Escape');
      // The keys: Up from the bag goes into its row, Down comes back.
      await openBag(tab, 'Red Toolbox');
      await tab.focus('.pack-slot.pack-bag.is-open');
      await tab.keyboard.press('ArrowUp');
      await tab.waitForFunction(() => document.activeElement?.closest?.('#pack-bag .pack-bag-slots'), null, { timeout: 3000 });
      await tab.keyboard.press('ArrowDown');
      assert.ok(await tab.evaluate(() => document.activeElement?.classList.contains('is-open')));
      // Search: the pick, in its bag, opens its menu with the bag in the strip.
      await tab.click('.pack-search-btn');
      await tab.waitForSelector('#pack-search input', { state: 'visible', timeout: 3000 });
      await tab.fill('#pack-search input', 'pick');
      await tab.keyboard.press('Enter');
      await tab.waitForFunction(() => !document.getElementById('pack-popover')?.hidden, null, { timeout: 5000 });
      const found = await rects(tab);
      assert.equal(found.head, 'Red Toolbox');
      assert.ok(inside(found.tray, found.bar));
      await tab.keyboard.press('Escape');
      await tab.mouse.click(5, 5);
      // A drag out of the bag to an empty pack slot, and back into the bag's empty slot.
      const drag = async (from, to) => {
        const a = await tab.locator(from).first().boundingBox();
        const b = await tab.locator(to).first().boundingBox();
        await tab.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
        await tab.mouse.down();
        await tab.mouse.move(b.x + b.width / 2 - 30, b.y + b.height / 2, { steps: 4 });
        await tab.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
        await tab.mouse.up();
        await tab.waitForTimeout(300);
        return tab.evaluate(() => document.querySelector('canvas')?.dataset.packDrop || '');
      };
      assert.equal(await drag('#pack-bag .pack-slot[data-tsid]', '#pack-items .pack-slot.pack-empty, .pack-row .pack-slot.pack-empty'), 'moved');
      await tab.waitForFunction(() => document.querySelector('#pack-bag .pack-slot.pack-empty'), null, { timeout: 3000 });
      assert.equal(await drag('.pack-row .pack-slot[data-tsid]:not(.pack-bag)', '#pack-bag .pack-slot.pack-empty'), 'moved');
      const back = await rects(tab);
      assert.ok(inside(back.tray, back.bar), 'still in the strip after the drags');
    } finally {
      await ctx.close();
    }
  });

  it('Modern keeps its tray over the row, and a phone shows Modern', { timeout: 90_000 }, async () => {
    for (const opts of [{ width: 1440, height: 900, ui: 'modern' }, { width: 402, height: 874, ui: 'classic', phone: true }]) {
      const { ctx, tab } = await open(opts);
      try {
        await openBag(tab, 'Red Toolbox');
        const got = await rects(tab);
        assert.equal(got.ui, 'modern');
        assert.ok(got.tray.b <= got.row.t, `${opts.width}: the tray above the row`);
      } finally {
        await ctx.close();
      }
    }
  });
});
