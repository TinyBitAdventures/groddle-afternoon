/**
 * FULL SHEETS and the full-screen street (Austin's iPhone 2026-12-01, upright in Safari, about 430 x 932:
 * "I'm wondering if vertical play on iPhone can be increased a bit. Seems to be dead space for the
 * controls"; a player in Bug Testing, Nov 28: "the window to do stuff in (eg Make or Quests) is now
 * painfully small (half the screen)"). Upright on the phone layout:
 * - playing, the street stood in #654's band between the top bar and the controls, a dark strip about a
 *   third of the screen tall under it holding the stick, Act, Jump, the pinned quest and the pack row. The
 *   street now runs the whole screen and the controls stand over it, as the top bar does; the camera
 *   keeps the feet over the controls (js/ui/phone-layout.js streetFloorOf, game.js cameraFloorCoverCss),
 *   and Act and the pack row take taps;
 * - Make and Quests (85% of the room above the pack row), Social and the Menu (60%) started a third of the
 *   way down, a strip of street over them, and ended above the pack row, the controls' band left empty
 *   while they were open; the Menu's last row of tiles (Camera Mode) was cut off. Every upright sheet now
 *   runs from just under the top bar (clear of the caption's taps) to the home bar's safe area, the pack
 *   row stepping aside while it is open and coming back when it closes; nothing docks (no street shows);
 * - typing in the Social drawer, the drawer fits the room above the keyboard (the phone layout's sheet
 *   rule had overridden CHAT ABOVE THE KEYBOARD, #5, so the chat box sat under it).
 * Sideways phones and computers are unchanged. Supersedes #654 (the street band, Austin 2026-11-25),
 * #740's fit of Whole street to that band, and the task windows' share of 2026-11-28.
 * - pure: phoneRegions at 390x844 and 430x932 with an iPhone's insets, 375x667 without, sideways, and
 *   Decoration Mode's tray (#743);
 * - WebKit as an iPhone 15 Pro at 390x844 and 430x932 (insets forced: Playwright has no env() inset) and
 *   Chrome touch at 390x844: Social, Make, Quests and the Menu reach the home bar and start under the top
 *   bar, the Menu shows every tile, the pack row steps aside and comes back; on Kala Close the street fills
 *   the screen with the feet over the controls on arrival, at the closest pinch level and after walking.
 * Run: node --test tests/phone-full-sheets.test.js (GRODDLE_TEST_PURE=1: the pure checks only).
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COLUMN_W, GAP, STREET_MIN_W, TAP_H, TASK_SHEETS, phoneRegions } from '../public/js/ui/phone-layout.js?v=f245d279';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

/** An iPhone's insets as the game keeps them upright in a Safari tab: the 59 px status bar plus its 14 px fade, the 34 px home bar. */
const SAFE = { t: 73, b: 34 };
/** How far above the home bar's safe area a sheet may end (Austin's brief: within about 40 px). */
const FOOT_SLACK = 40;
/** How far under the caption a sheet may start: the caption's 44 px taps reach 9 px under it, then a gap. */
const HEAD_SLACK = (TAP_H - 26) / 2 + GAP + 4;

describe('FULL SHEETS: an upright sheet takes the whole height (pure)', () => {
  for (const [width, height] of [[390, 844], [430, 932]]) {
    it(`${width}x${height}: from under the top bar to the home bar, over the controls and the pack row, nothing docked`, () => {
      const pack = { left: width / 2 - 165, right: width / 2 + 165, top: height - SAFE.b - 64, bottom: height - SAFE.b - 8 };
      for (const task of [false, true]) {
        const r = phoneRegions({ width, height, safe: SAFE, sheet: 'half', task, pack, caption: { w: 220, h: 26 } });
        assert.equal(r.sheet.bottom, height - SAFE.b, `${task ? 'task' : 'half'}: it ends at the home bar's safe area`);
        assert.ok(r.sheet.bottom >= height - SAFE.b - FOOT_SLACK);
        assert.ok(r.sheet.top > r.caption.bottom && r.sheet.top - r.caption.bottom <= HEAD_SLACK, `starts just under the caption (${r.sheet.top - r.caption.bottom} px)`);
        assert.ok(r.sheet.top >= Math.ceil((r.caption.top + r.caption.bottom) / 2 + TAP_H / 2), 'clear of the caption\'s taps');
        assert.deepEqual([r.sheet.left, r.sheet.right], [0, width]);
        for (const k of ['pack', 'stick', 'act', 'jump', 'pin', 'dock']) assert.equal(r[k], null, `${k} under the sheet`);
        assert.ok(r.notices.bottom <= r.sheet.top, 'the notices wait above it');
      }
    });
  }
  it('375x667 with no insets: down to a gap over the screen\'s foot', () => {
    const r = phoneRegions({ width: 375, height: 667, sheet: 'half', caption: { w: 220, h: 26 } });
    assert.equal(r.sheet.bottom, 667 - GAP);
  });
  it('#743: in Decoration Mode it ends above the tray and starts under the banner', () => {
    const tray = { left: 0, right: 390, top: 640, bottom: 800 };
    const r = phoneRegions({ width: 390, height: 844, safe: SAFE, sheet: 'half', caption: { w: 220, h: 26 }, homes: { w: 300, h: 40 }, tray });
    assert.equal(r.sheet.bottom, tray.top - GAP);
    assert.equal(r.sheet.top, r.homes.bottom + GAP);
  });
  it('sideways the column, its dock and the pack row are as before; the Map and an open bag too', () => {
    const W = 874;
    const H = 402;
    const safe = { l: 62, r: 62, b: 21 };
    const pack = { left: 300, right: 574, top: 320, bottom: 376 };
    const r = phoneRegions({ width: W, height: H, safe, sheet: 'half', pack, captionUnder: false });
    assert.deepEqual(r.sheet, { left: 62, top: r.strip.bottom + GAP, right: 62 + Math.min(COLUMN_W, W - 62 - STREET_MIN_W), bottom: pack.top - GAP });
    assert.deepEqual(r.dock, { side: 'left', css: r.sheet.right, zoom: true, keep: true });
    assert.deepEqual(r.pack, pack);
    const up = phoneRegions({ width: 390, height: 844, safe: SAFE, sheet: 'map' });
    assert.deepEqual([up.sheet.top, up.sheet.bottom], [up.strip.bottom + GAP, 844]);
    const bag = phoneRegions({ width: 390, height: 844, safe: SAFE, sheet: 'bag', bagTop: 600, pack: { left: 30, right: 360, top: 746, bottom: 802 } });
    assert.deepEqual(bag.sheet, { left: 0, top: 600, right: 390, bottom: 746 });
  });
  it('wiring: the pack row steps aside under a full sheet, the drawer fits the keyboard, the street has no band', () => {
    const css = read('public/style.css');
    const layout = read('public/js/ui/phone-layout.js');
    const game = read('public/game.js');
    assert.deepEqual([...TASK_SHEETS], ['quest-panel', 'make-panel', 'vendor-panel']);
    assert.match(layout, /if \(s\.kind === 'half' && regions\.upright\) html\.dataset\.phoneSheetFull = '';/);
    assert.match(css, /:root\.phone-layout\[data-ui="modern"\]\[data-phone-sheet-full\] #pack-bar \{ visibility: hidden; \}/);
    assert.match(css, /:root\.phone-layout\.kbd-up\[data-ui="modern"\]\[data-phone-sheet-full\] #game-root #local-chat-dock\.is-open:focus-within \{\n\s+top: var\(--kbd-top, var\(--pr-sheet-t\)\) !important; height: var\(--kbd-h, var\(--pr-sheet-h\)\) !important;/);
    assert.doesNotMatch(layout, /setStageFrame/);
    assert.doesNotMatch(game, /setStageFrame|activeStageFrame|stageRoomInBand/);
  });
});

let playwright = null;
// R52: the WebKit build on a non-Ubuntu Linux needs its environment before Playwright loads.
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }
const KALA = 'GIFGR4QG5IV1QPI';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const LOCK_WAIT_MS = 30 * 60_000;

/** One sheet open: its panel's box, the caption's foot, the pack row's and the controls' visibility. */
const sheetLook = (sel) => {
  const el = document.querySelector(sel);
  const b = el && !el.hidden && el.getClientRects().length ? el.getBoundingClientRect() : null;
  const cap = document.getElementById('street-nameplate').getBoundingClientRect();
  const vis = (s) => getComputedStyle(document.querySelector(s)).visibility;
  let tiles = null;
  if (sel === '#more-list' && b) {
    // Every tile shows whole inside the sheet (Austin's iPhone: Camera Mode was cut off at the foot).
    const t = [...el.querySelectorAll('[data-menu-group="m-tiles"] > :is(button, a[href])')].filter((x) => x.getClientRects().length && getComputedStyle(x).display !== 'none');
    tiles = { count: t.length, cut: t.filter((x) => x.getBoundingClientRect().bottom > b.bottom + 0.5).map((x) => x.textContent.trim()) };
  }
  return {
    box: b && { top: b.top, bottom: b.bottom },
    capBottom: cap.bottom,
    kind: document.documentElement.dataset.phoneSheet || '',
    full: 'phoneSheetFull' in document.documentElement.dataset,
    pack: vis('#pack-bar'),
    controls: vis('#game-root .touch-controls'),
    tiles,
    H: innerHeight,
  };
};

/** The canvas, the top bar, the controls and the feet, in page px; and whether Act and the pack row take a tap at their centres. */
const streetLook = () => {
  const rect = (el) => (el && el.getClientRects().length ? el.getBoundingClientRect() : null);
  const c = document.querySelector('#game-root canvas');
  const r = c.getBoundingClientRect();
  const tops = ['#wrap > header.top-bar', '#street-nameplate'].map((s) => rect(document.querySelector(s))).filter(Boolean);
  const lows = ['#game-root .touch-stick', '#game-root .touch-act', '#game-root .touch-jump', '#pack-row'].map((s) => rect(document.querySelector(s))).filter(Boolean);
  const hit = (sel) => {
    const b = rect(document.querySelector(sel));
    if (!b) return false;
    const el = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2);
    return Boolean(el?.closest(sel));
  };
  return {
    canvas: { top: r.top, bottom: r.bottom },
    H: innerHeight,
    barBottom: Math.max(...tops.map((b) => b.bottom)),
    controlsTop: Math.min(...lows.map((b) => b.top)),
    feet: r.top + Number(c.dataset.playerScreenY) * Number(c.dataset.stageScale),
    act: hit('#game-root .touch-act'),
    pack: hit('#pack-row'),
  };
};

function streetProblems(m, when) {
  const out = [];
  if (m.canvas.top > m.barBottom - 20) out.push(`${when}: the street starts at ${Math.round(m.canvas.top)}, under the top bar's foot ${Math.round(m.barBottom)} (it should run under the bar)`);
  if (m.canvas.bottom < m.H - 1) out.push(`${when}: the street ends at ${Math.round(m.canvas.bottom)} of ${m.H} (a band under it)`);
  if (!(m.feet < m.controlsTop) || !(m.feet > m.barBottom)) out.push(`${when}: the feet at ${Math.round(m.feet)}, the top bar to ${Math.round(m.barBottom)}, the controls from ${Math.round(m.controlsTop)}`);
  if (!m.act) out.push(`${when}: Act takes no tap`);
  if (!m.pack) out.push(`${when}: the pack row takes no tap`);
  return out;
}

const STEPS = [
  ['social', () => document.getElementById('social-btn').click(), '#local-chat-dock', () => window.groddleSocial.close()],
  ['make', () => document.getElementById('make-btn').click(), '#make-panel', () => document.getElementById('make-btn').click()],
  ['quests', () => document.getElementById('menu-quest-btn').click(), '#quest-panel', () => document.getElementById('quest-close').click()],
  ['menu', () => document.getElementById('more-btn').click(), '#more-list', () => document.getElementById('more-btn').click()],
];

async function onPhone(browser, ctxOpts, safe) {
  const ctx = await browser.newContext(ctxOpts);
  await ctx.addInitScript((s) => {
    try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ }
    // Playwright cannot emulate env(safe-area-inset-*): the iPhone's insets as the game's own variables.
    document.addEventListener('DOMContentLoaded', () => { for (const [k, v] of Object.entries(s)) document.documentElement.style.setProperty(`--safe-${k}`, `${v}px`); });
  }, safe);
  const tab = await ctx.newPage();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`http://127.0.0.1:${server.port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await tab.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden') && document.documentElement.classList.contains('phone-layout'), null, { timeout: 60_000 });
  await tab.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click(); });
  await tab.waitForTimeout(1000);
  return { ctx, tab, errors };
}

/** Each sheet open, then shut; the keyboard over the drawer; then the street on Kala Close. */
async function walkThrough(tab, sb) {
  const bad = [];
  for (const [name, open, sel, shut] of STEPS) {
    await tab.evaluate(`(${open})()`);
    await tab.waitForTimeout(900);
    const s = await tab.evaluate(sheetLook, sel);
    if (!s.box) { bad.push(`${name} did not open`); continue; }
    if (s.kind !== 'half' || !s.full) bad.push(`${name}: sheet "${s.kind}" full ${s.full}`);
    if (s.box.bottom < s.H - sb - FOOT_SLACK || s.box.bottom > s.H - sb + 1) bad.push(`${name}: ends at ${Math.round(s.box.bottom)}, the home bar's safe area at ${s.H - sb}`);
    if (s.box.top - s.capBottom > HEAD_SLACK || s.box.top < s.capBottom) bad.push(`${name}: starts at ${Math.round(s.box.top)}, the caption ends at ${Math.round(s.capBottom)}`);
    if (s.pack !== 'hidden') bad.push(`${name}: the pack row shows under the sheet`);
    if (s.controls !== 'hidden') bad.push(`${name}: the controls show under the sheet`);
    if (s.tiles && (!s.tiles.count || s.tiles.cut.length)) bad.push(`${name}: ${s.tiles.count} tiles, cut off: ${s.tiles.cut.join(', ')}`);
    if (name === 'social') {
      // The keyboard up (js/touch-controls.js watchPhoneKeyboard sets these from the visual viewport): the drawer fits the room above it.
      const k = await tab.evaluate(() => {
        const dock = document.getElementById('local-chat-dock');
        const input = dock.querySelector('input[type="text"], input:not([type]), textarea');
        input.focus();
        const html = document.documentElement;
        html.classList.add('kbd-up');
        html.style.setProperty('--kbd-top', '120px');
        html.style.setProperty('--kbd-h', '300px');
        const d = dock.getBoundingClientRect();
        const i = input.getBoundingClientRect();
        html.classList.remove('kbd-up');
        html.style.removeProperty('--kbd-top');
        html.style.removeProperty('--kbd-h');
        input.blur();
        return { top: d.top, bottom: d.bottom, input: i.bottom };
      });
      if (Math.abs(k.top - 120) > 1 || Math.abs(k.bottom - 420) > 1 || k.input > 421) bad.push(`social with the keyboard up: the drawer ${Math.round(k.top)} to ${Math.round(k.bottom)}, its box to ${Math.round(k.input)}, not inside 120 to 420`);
    }
    await tab.evaluate(`(${shut})()`);
    await tab.waitForTimeout(700);
    const after = await tab.evaluate(sheetLook, sel);
    if (after.kind || after.full || after.pack !== 'visible' || after.controls !== 'visible') bad.push(`${name} shut: sheet "${after.kind}", pack ${after.pack}, controls ${after.controls}`);
  }
  await tab.evaluate((tsid) => window.groddleQA.audio.travel(tsid), KALA);
  await tab.waitForTimeout(2500);
  bad.push(...streetProblems(await tab.evaluate(streetLook), 'Kala Close on arrival'));
  for (const level of [100, 0]) {
    await tab.evaluate((v) => {
      const input = document.getElementById('menu-zoom');
      input.value = String(v);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, level);
    await tab.waitForTimeout(1200);
    bad.push(...streetProblems(await tab.evaluate(streetLook), `zoom ${level}`));
  }
  await tab.keyboard.down('ArrowRight');
  await tab.waitForTimeout(1500);
  await tab.keyboard.up('ArrowRight');
  await tab.waitForTimeout(1200);
  bad.push(...streetProblems(await tab.evaluate(streetLook), 'after walking'));
  return bad;
}

let server = null;
const IPHONE = (width, height) => ({ ...playwright.devices['iPhone 15 Pro'], viewport: { width, height } });
const RUNS = [
  ['webkit', 'WebKit (iPhone 15 Pro)', [[390, 844], [430, 932]], (w, h) => IPHONE(w, h)],
  ['chromium', 'Chrome touch', [[390, 844]], (w, h) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: UA })],
];
for (const [engine, label, sizes, ctxOf] of RUNS) {
  describe(`FULL SHEETS and the full-screen street upright in ${label}`, { skip: (!playwright && 'no playwright') || (process.env.GRODDLE_TEST_PURE === '1' && 'GRODDLE_TEST_PURE') }, () => {
    let br = null;
    before(async () => {
      const { openBrowser } = await import('../tools/qa/browser.mjs');
      if (!server) {
        const { startServer } = await import('../tools/qa/serve.mjs');
        server = await startServer({ root: join(root, 'public') });
      }
      try {
        br = await openBrowser({ label: `phone-full-sheets test (${engine})`, waitMs: LOCK_WAIT_MS, ...(engine === 'webkit' ? { engine } : {}) });
      } catch (e) { console.error(`no ${engine}: ${e.message}`); br = null; }
    }, { timeout: LOCK_WAIT_MS + 60_000 });
    after(async () => {
      await br?.close();
      if (engine === 'chromium') await server?.stop();
    });
    for (const [w, h] of sizes) {
      it(`${w}x${h}: Social, Make, Quests and the Menu run from the top bar to the home bar; the street fills the screen, the feet over the controls`, { timeout: 180_000 }, async (t) => {
        if (!br) { t.skip(`no ${engine}`); return; }
        const { ctx, tab, errors } = await onPhone(br.browser, ctxOf(w, h), SAFE);
        try {
          assert.deepEqual(await walkThrough(tab, SAFE.b), []);
          assert.deepEqual(errors, []);
        } finally {
          await ctx.close();
        }
      });
    }
  });
}
