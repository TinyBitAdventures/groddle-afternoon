/**
 * Austin's pick (2026-11-28): on an upright phone the task windows (Quests, Make, a vendor's store) open
 * taller than the 60% half sheet, at TASK_SHARE of the room between the caption and the pack row, with
 * a strip of street still showing above them; Chat (the Social drawer) and the Menu keep HALF_SHARE.
 * The task windows are one list, js/ui/phone-layout.js TASK_SHEETS. Sideways the column is unchanged.
 * - pure: phoneRegions with `task` at 390x844, 360x629 and sideways;
 * - the real game on an upright phone, 360x629 and 390x844 in Chrome and in WebKit (as an iPhone 15 Pro):
 *   Quests, Make and the Furniture Store (the vendor panel) open tall, Social and the Menu half, and
 *   street shows above the tall sheet.
 * Run: node --test tests/phone-task-sheets.test.js (GRODDLE_TEST_PURE=1: the pure checks only).
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAP, HALF_SHARE, TASK_SHARE, TASK_SHEETS, phoneRegions } from '../public/js/ui/phone-layout.js?v=3082f64a';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

/** The room an upright half sheet shares out: from the caption's foot (plus a gap) to the pack row (less one). */
const room = (r) => r.pack.top - GAP - (r.caption.bottom + GAP);

describe('task windows open taller on an upright phone (pure)', () => {
  it('the list is Quests, Make and the vendor panel; the shares are 0.85 and 0.6', () => {
    assert.deepEqual([...TASK_SHEETS], ['quest-panel', 'make-panel', 'vendor-panel']);
    assert.equal(TASK_SHARE, 0.85);
    assert.equal(HALF_SHARE, 0.6);
  });
  for (const [width, height] of [[390, 844], [360, 629]]) {
    it(`${width}x${height}: a task sheet takes 85% of the room, a half sheet 60%, and street shows above both`, () => {
      const pack = { left: width / 2 - 165, right: width / 2 + 165, top: height - 72, bottom: height - 6 };
      const args = { width, height, sheet: 'half', pack, caption: { w: 200, h: 26 } };
      const half = phoneRegions(args);
      const task = phoneRegions({ ...args, task: true });
      const h = (r) => r.sheet.bottom - r.sheet.top;
      assert.ok(Math.abs(h(half) - room(half) * HALF_SHARE) <= 1, `half ${h(half)} of ${room(half)}`);
      assert.ok(Math.abs(h(task) - room(task) * TASK_SHARE) <= 1, `task ${h(task)} of ${room(task)}`);
      assert.equal(task.sheet.bottom, half.sheet.bottom);
      assert.ok(task.sheet.top - task.caption.bottom >= 40, `a strip of street above: ${task.sheet.top - task.caption.bottom} px`);
      assert.deepEqual(task.dock, { side: 'bottom', css: height - task.sheet.top, zoom: true, keep: true });
    });
  }
  it('sideways the column is the same for a task window', () => {
    const args = { width: 844, height: 390, sheet: 'half', caption: { w: 200, h: 26 } };
    assert.deepEqual(phoneRegions({ ...args, task: true }).sheet, phoneRegions(args).sheet);
  });
  it('the Map and an open bag ignore it', () => {
    for (const sheet of ['map', 'bag']) {
      const args = { width: 390, height: 844, sheet, bagTop: 600 };
      assert.deepEqual(phoneRegions({ ...args, task: true }).sheet, phoneRegions(args).sheet, sheet);
    }
  });
  it('game.js names the Quests sheet\'s panel, so the layout finds it in TASK_SHEETS', () => {
    assert.match(read('public/game.js'), /quests: \{ kind: 'half', panel: 'quest-panel',/);
  });
});

let playwright = null;
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }

const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 15; SM-S938U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

/** The open sheet: the phone layout's regions, its size flag and the sheet element's box. */
const look = (sel) => {
  const canvas = document.querySelector('#game-root canvas');
  const regions = JSON.parse(canvas?.dataset.phoneRegions || 'null');
  const el = sel ? document.querySelector(sel) : null;
  const b = el && !el.hidden ? el.getBoundingClientRect() : null;
  return {
    kind: document.documentElement.dataset.phoneSheet || '',
    size: document.documentElement.dataset.phoneSheetSize || '',
    regions,
    box: b && { top: b.top, bottom: b.bottom },
  };
};

async function sheetsOn(browser, base, ctxOpts) {
  const ctx = await browser.newContext(ctxOpts);
  await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
  const errors = [];
  const seen = {};
  let tab = null;
  // A fresh page for each start (WebKit's second load on one page never reached "load").
  const boot = async (query) => {
    await tab?.close();
    tab = await ctx.newPage();
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`${base}/play/?${query}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await tab.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden') && document.documentElement.classList.contains('phone-layout'), null, { timeout: 60_000 });
    await tab.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click(); });
    await tab.waitForTimeout(800);
  };
  const run = async (steps) => {
    for (const [name, open, sel, shut] of steps) {
      await tab.evaluate(`(${open})()`);
      await tab.waitForTimeout(900);
      seen[name] = await tab.evaluate(look, sel);
      await tab.evaluate(`(${shut})()`);
      await tab.waitForTimeout(600);
    }
  };
  try {
    // At home with Decoration Mode open: the Furniture Store is the vendor panel, a tap away.
    await boot('autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&homedemo=decorate');
    await tab.waitForSelector('[data-home-store]', { timeout: 30_000 });
    await run([['store', () => document.querySelector('[data-home-store]').click(), '#vendor-panel', () => document.querySelector('[data-home-store]').click()]]);
    // On the street for the rest.
    await boot('autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0');
    await run([
      ['quests', () => document.getElementById('menu-quest-btn').click(), '#quest-panel', () => document.getElementById('quest-close').click()],
      ['make', () => document.getElementById('make-btn').click(), '#make-panel', () => document.getElementById('make-btn').click()],
      ['social', () => document.getElementById('social-btn').click(), '#local-chat-dock', () => window.groddleSocial.close()],
      ['menu', () => document.getElementById('more-btn').click(), '#more-list', () => document.getElementById('more-btn').click()],
    ]);
    seen.street = await tab.evaluate(look, null);
    return { seen, errors };
  } finally {
    await ctx.close();
  }
}

function problems(seen) {
  const bad = [];
  const hRatio = (s) => (s.regions?.sheet ? (s.regions.sheet.bottom - s.regions.sheet.top) / room(s.regions) : NaN);
  for (const name of ['quests', 'make']) {
    const s = seen[name];
    if (!s?.box) { bad.push(`${name} did not open`); continue; }
    if (s.kind !== 'half' || s.size !== 'task') bad.push(`${name}: sheet ${s.kind} size "${s.size}", not a task sheet`);
    if (Math.abs(hRatio(s) - TASK_SHARE) > 0.01) bad.push(`${name}: the sheet takes ${hRatio(s).toFixed(3)} of the room, not ${TASK_SHARE}`);
    if (Math.abs(s.box.top - s.regions.sheet.top) > 2) bad.push(`${name}: the panel's top ${Math.round(s.box.top)} is not the sheet's ${s.regions.sheet.top}`);
    if (s.regions.sheet.top - s.regions.caption.bottom < 40) bad.push(`${name}: only ${s.regions.sheet.top - s.regions.caption.bottom} px of street above the sheet`);
  }
  // The Furniture Store in Decoration Mode: a task sheet, ending above the tray and starting under the banner (#743).
  const st = seen.store;
  if (!st?.box) bad.push('the Furniture Store did not open');
  else if (st.size !== 'task') bad.push(`the Furniture Store: size "${st.size}", not a task sheet`);
  for (const name of ['social', 'menu']) {
    const s = seen[name];
    if (!s?.box) { bad.push(`${name} did not open`); continue; }
    if (s.kind !== 'half' || s.size) bad.push(`${name}: sheet ${s.kind} size "${s.size}", not a half sheet`);
    if (Math.abs(hRatio(s) - HALF_SHARE) > 0.01) bad.push(`${name}: the sheet takes ${hRatio(s).toFixed(3)} of the room, not ${HALF_SHARE}`);
  }
  if (seen.street?.kind || seen.street?.size) bad.push(`with everything shut the sheet reads ${seen.street.kind} ${seen.street.size}`);
  return bad;
}

const LOCK_WAIT_MS = 30 * 60_000;
let server = null;
const ANDROID = (width, height) => ({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent: ANDROID_UA });
const IPHONE = (width, height) => ({ ...playwright.devices['iPhone 15 Pro'], viewport: { width, height } });
// Austin's two phones' sizes, each in both engines (the engine runs once, both sizes on it).
const RUNS = [
  ['chromium', 'Chrome', [['Android 360x629', () => ANDROID(360, 629)], ['iPhone 390x844', () => ANDROID(390, 844)]]],
  ['webkit', 'WebKit', [['iPhone 15 Pro 390x844', () => IPHONE(390, 844)], ['Android 360x629', () => IPHONE(360, 629)]]],
];
for (const [engine, label, sizes] of RUNS) {
  describe(`task windows on an upright phone in ${label}`, { skip: (!playwright && 'no playwright') || (process.env.GRODDLE_TEST_PURE === '1' && 'GRODDLE_TEST_PURE') }, () => {
    let br = null;
    before(async () => {
      const { openBrowser } = await import('../tools/qa/browser.mjs');
      if (!server) {
        const { startServer } = await import('../tools/qa/serve.mjs');
        server = await startServer({ root: join(root, 'public') });
      }
      try {
        br = await openBrowser({ label: `task sheets test (${engine})`, waitMs: LOCK_WAIT_MS, ...(engine === 'webkit' ? { engine } : {}) });
      } catch (e) { console.error(`no ${engine}: ${e.message}`); br = null; }
    }, { timeout: LOCK_WAIT_MS + 60_000 });
    after(async () => {
      await br?.close();
      if (engine === 'webkit') await server?.stop();
    });
    for (const [size, ctxOpts] of sizes) {
      it(`${size}: Quests, Make and the vendor open tall; Social and the Menu stay half`, { timeout: 150_000 }, async (t) => {
        if (!br) { t.skip(`no ${engine}`); return; }
        const { seen, errors } = await sheetsOn(br.browser, `http://127.0.0.1:${server.port}`, ctxOpts());
        console.log(engine, size, JSON.stringify(Object.fromEntries(Object.entries(seen).map(([k, s]) => [k, { kind: s.kind, size: s.size, sheet: s.regions?.sheet && [s.regions.sheet.top, s.regions.sheet.bottom], caption: s.regions?.caption?.bottom }]))));
        assert.deepEqual(problems(seen), []);
        assert.deepEqual(errors, []);
      });
    }
  });
}
