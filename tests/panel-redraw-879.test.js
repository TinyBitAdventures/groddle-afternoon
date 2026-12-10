/**
 * #879 (an iPhone, Safari, upright 402 x 812): with Achievements open the badge pictures blinked about once a
 * second. The HUD refresh (game.js updateHud, about every 0.67 s) redrew every open window; renderAchievePanel
 * emptied its list and built new lazy, async <img>s each time, and on an iPhone a new picture shows blank until
 * it decodes. The Buffs window did the same. R14: js/ui/panel-redraw.js makes "draw only what changed, keep the
 * picture elements" the rule; both windows use it.
 * - pure: panelRedraw() and pictureKeeper();
 * - WebKit as an iPhone 15 Pro (402 x 812): Achievements and Buffs stay open through several HUD updates and
 *   not one picture element is removed or replaced; the Buffs clock still counts down. Achievements opens
 *   as the game starts and is watched 8 s, past the first poll (about 6 s in): the currant badges' first look (their
 *   rows show the currants held) ran at that poll and moved three badges into the list while it sat
 *   open, so every card was drawn again (the test passed only when the poll fell outside its watch);
 *   that look now runs as the game starts.
 * Run: node --test tests/panel-redraw-879.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { panelRedraw, pictureKeeper } from '../public/js/ui/panel-redraw.js?v=d55e4f4f';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('R14: panel-redraw helpers (pure)', () => {
  it('changed() is true for a new key or an empty box, false for the same key again', () => {
    const r = panelRedraw();
    const box = { childNodes: [] };
    assert.equal(r.changed(box, 'a'), true);
    box.childNodes = [1];
    assert.equal(r.changed(box, 'a'), false);
    assert.equal(r.changed(box, 'b'), true);
    r.forget(box);
    assert.equal(r.changed(box, 'b'), true);
    box.childNodes = [];
    assert.equal(r.changed(box, 'b'), true, 'an emptied box draws again');
    assert.equal(r.changed(null, 'x'), false);
  });

  it('pictureKeeper() hands back the same element from one draw to the next, and remakes a failed one', () => {
    const k = pictureKeeper();
    let made = 0;
    const make = () => ({ n: ++made });
    const a1 = k.img('a.png', make);
    const b1 = k.img('b.png', make);
    const a2 = k.img('a.png', make);
    assert.notEqual(a1, a2, 'two uses in one draw get two elements');
    k.sweep();
    assert.equal(k.img('a.png', make), a1);
    assert.equal(k.img('b.png', make), b1);
    k.failed(b1);
    k.sweep();
    assert.notEqual(k.img('b.png', make), b1, 'a failed picture is made again');
    k.sweep();
    k.sweep();
    assert.equal(k.size, 0, 'pictures no draw used are let go');
  });
});

let playwright = null;
// R52: the WebKit build on a non-Ubuntu Linux needs its environment before Playwright loads.
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }
const LOCK_WAIT_MS = 30 * 60_000;
let server = null;
let webkit = null;

/** Watches `sel`'s pictures for `ms`: how many <img>s were added and removed, and whether the first one stayed the same node. */
const watchPictures = (tab, sel, ms) => tab.evaluate(({ sel, ms }) => new Promise((done) => {
  const box = document.querySelector(sel);
  const w = { added: 0, removed: 0, swapped: 0, imgs: 0 };
  const count = (n) => (n.nodeType === 1 ? (n.matches('img') ? 1 : n.querySelectorAll('img').length) : 0);
  const mo = new MutationObserver((list) => {
    for (const m of list) {
      for (const n of m.addedNodes) w.added += count(n);
      for (const n of m.removedNodes) w.removed += count(n);
    }
  });
  mo.observe(box, { childList: true, subtree: true });
  const first = box.querySelector('img');
  const t0 = performance.now();
  const step = () => {
    if (box.querySelector('img') !== first) w.swapped++;
    if (performance.now() - t0 < ms) requestAnimationFrame(step);
    else {
      mo.disconnect();
      w.imgs = box.querySelectorAll('img').length;
      done(w);
    }
  };
  requestAnimationFrame(step);
}), { sel, ms });

describe('#879 on Safari\'s engine (WebKit, iPhone 15 Pro, 402 x 812)', { skip: !playwright && 'no playwright' }, () => {
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    try {
      webkit = await openBrowser({ label: 'panel-redraw-879 test (WebKit)', engine: 'webkit', waitMs: LOCK_WAIT_MS });
    } catch (e) { console.error(`no WebKit: ${e.message}`); webkit = null; }
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await webkit?.close();
    await server?.stop();
  });

  it('Achievements and Buffs keep their picture elements through the HUD updates', { timeout: 120_000 }, async (t) => {
    if (!webkit) {
      t.skip('no WebKit (tools/qa/setup-webkit.sh)');
      return;
    }
    const viewport = { width: 402, height: 812 };
    const ctx = await webkit.browser.newContext({ ...playwright.devices['iPhone 15 Pro'], viewport, screen: viewport });
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
    const tab = await ctx.newPage();
    const errors = [];
    tab.on('pageerror', (e) => errors.push(String(e.message || e)));
    await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&seasonnotice=off&awardautoclose=1&buffdemo=rookswort&buffactivate=1`);
    await tab.waitForFunction(() => document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
    // Opened as the game starts and watched 8 s: past the game's first poll (300 frames, about 6 s in), where the
    // currant badges' first look used to land and reorder the list (it now runs in game.js beginGame).
    await tab.evaluate(() => document.getElementById('achieve-btn')?.click());
    await tab.waitForFunction(() => document.querySelectorAll('#achieve-body img.badge-art').length > 0, null, { timeout: 15_000 });
    const badges = await watchPictures(tab, '#achieve-body', 8000);
    await tab.evaluate(() => document.getElementById('buffs-btn')?.click());
    await tab.waitForFunction(() => { const p = document.getElementById('buffs-panel'); return p && !p.hidden && document.querySelector('#buffs-body img'); }, null, { timeout: 15_000 });
    // Start an effect from the pack (the demo's Rookswort, 300 s) if none runs yet, so the window has a clock.
    await tab.evaluate(() => { if (!document.querySelector('#buffs-body [data-buff-time]')) document.querySelector('#buffs-body [data-buff-item]:not(:disabled)')?.click(); });
    await tab.waitForFunction(() => document.querySelector('#buffs-body [data-buff-time]'), null, { timeout: 10_000 });
    await tab.waitForTimeout(800);
    const clock0 = await tab.evaluate(() => document.querySelector('#buffs-body [data-buff-time]')?.textContent || '');
    const buffs = await watchPictures(tab, '#buffs-body', 3000);
    const clock1 = await tab.evaluate(() => document.querySelector('#buffs-body [data-buff-time]')?.textContent || '');
    await ctx.close();
    const all = JSON.stringify({ badges, buffs, clock0, clock1 });
    assert.deepEqual(errors, []);
    assert.ok(badges.imgs > 0, all);
    assert.deepEqual([badges.added, badges.removed, badges.swapped], [0, 0, 0], `the badge pictures were replaced while Achievements sat open: ${all}`);
    assert.ok(buffs.imgs > 0, all);
    assert.deepEqual([buffs.added, buffs.removed, buffs.swapped], [0, 0, 0], `the Buffs pictures were replaced while the window sat open: ${all}`);
    assert.match(clock1, /^(Remaining|Begins) /, all);
    assert.notEqual(clock1, clock0, `the Buffs clock stopped: ${all}`);
  });
});
