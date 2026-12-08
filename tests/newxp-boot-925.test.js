/**
 * #925 (new player experience), Austin's picks of 2026-12-03:
 *  (1) No Hechey Track before the clouds: a new character goes straight into the Cloud Level (Glitch:
 *      players/player.js onCreate 1239, goToNewNewStartingLevel 1542-1570). Root R6: the scene was built
 *      a frame after the start card went, behind a 380 ms fade, so the street loaded under the card
 *      showed (and named itself) first.
 *  (2) The stone GLITCH letters only about a tenth hidden by the clouds (K2q5GXruLvE 0:33-0:43).
 *  (3) Tutorial windows: Settings (the Menu) and the bug report always there; every other window's key
 *      locked until the tutorial shows its button, through one gate (root R39: a hidden button kept a
 *      live key, so M opened Groddle Forest's map with you on Hechey Track from the clouds).
 *  (4) The sloth tree's branch art on the line the feet stand on (platform lines unchanged).
 *  (5) The training teleporter's base resting on its island.
 *
 * Browser part: desktop 1280x710 and phone 390x844 (Chrome), a brand-new tutorial start; holds the
 * browser lock. Run: node --test tests/newxp-boot-925.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { CLOUD_LETTERS, training1Layout, tutorialWindowLocked } from '../public/js/newxp.js?v=28a822e8';
import { ALWAYS_OPEN_WINDOWS, WINDOW_BUTTONS, buttonsForWindow, windowForButton, windowForKey } from '../public/js/window-gate.js?v=8a3ab784';
import { TELEPORTER_DROP, __newxpTest, newxpFeature } from '../public/js/features/newxp-feature.js?v=5eac812a';

const root = join(import.meta.dirname, '..');
const feature = readFileSync(join(root, 'public/js/features/newxp-feature.js'), 'utf8');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#925 (2) the stone GLITCH letters stand above the clouds', () => {
  // Measured off the shipped decos (2x webp, drawn at 0.5; alpha >= 128): each dark letter's height, and
  // the median top of cloudFloor's bank row on the first cloud across that letter's width, above the
  // walking line (clouds_bg_middleplus_01a/middle_01a/middleplus_01b at 300 px steps, ay 1 at +70/+86).
  const LETTER_H = { g: 447, l: 463, i: 306, t: 402, c: 222, h: 419 };
  const BANK_TOP = { g: 88, l: 66, i: 54, t: 78, c: 82, h: 72 };
  it('the banks hide about a tenth of each letter (5-20%), not a third to three quarters', () => {
    for (const [c, , base] of CLOUD_LETTERS) {
      const hidden = (base + BANK_TOP[c]) / LETTER_H[c];
      assert.ok(hidden >= 0.05 && hidden <= 0.2, `${c}: ${Math.round(hidden * 100)}% behind the clouds`);
    }
  });
});

describe('#925 (4) the sloth tree branches carry the avatar on the limb', () => {
  it('the top of the branch limb is within 8 px of the line the feet stand on', () => {
    const m = feature.match(/'tree_plane_branch_01a_g1', \(p\.x1 \+ p\.x2\) \/ 2, p\.y1 - (\d+), \{ ay: 0, [^}]*sy: ([\d.]+) \}/);
    assert.ok(m, 'branch draw line found');
    // tree_plane_branch_01a_g1 (172 x 94 at 2x): the limb's solid band starts at row 56 (rows 0-50 are only
    // the curled tip, 2-14 px wide); stageDeco draws 2x decos at half.
    const limbTop = -Number(m[1]) + 56 * Number(m[2]) * 0.5;
    assert.ok(Math.abs(limbTop) <= 8, `the limb top is ${limbTop.toFixed(1)} px from the walking line`);
  });
  it('the branch platforms themselves are where they were', () => {
    const tree = training1Layout().platforms.filter((p) => p.tree).map((p) => [p.id, p.x1, p.y1, p.x2, p.y2]);
    assert.deepEqual(tree, [['tree_d', 2180, 1210, 2340, 1210], ['tree_e', 2380, 1140, 2520, 1140]]);
  });
});

describe('#925 (5) the training teleporter base rests on its island', () => {
  it('the base\'s foot reaches the front lip of the green top face', () => {
    assert.match(feature, /'Teleporter_Base', L\.tube\.x, L\.tube\.y \+ TELEPORTER_DROP, \{ ay: 1 \}/);
    const L = training1Layout();
    // Teleporter_Base (550 x 1058 at 2x): its last solid row is 1024, 17 stage px above the art's bottom edge.
    const foot = L.tube.y + TELEPORTER_DROP - 17;
    const top = L.platforms.find((p) => p.id === 'top');
    // floatingplatform_green_medium_01a_newxpblack (397 x 105 at stage, drawn at sy 1.5): art top at
    // y - 105 * 0.14 * sy; the top face is full width (its front lip) at art row 26.
    const sy = Math.min(((top.x2 - top.x1) * 1.12) / 397, 1.5);
    const lip = top.y1 - 105 * 0.14 * sy + 26 * sy;
    assert.ok(foot >= lip - 4 && foot <= lip + 4, `the base's foot ${foot} is ${(lip - foot).toFixed(1)} px from the lip ${lip.toFixed(1)}`);
  });
});

describe('#925 (3) one gate for a window\'s key and its button (R39)', () => {
  it('the window keys are known: M and G the map, K skills, Q quests, U, X, C, B ...; moving keys are none', () => {
    const k = (key, extra = {}) => windowForKey({ key, ...extra });
    assert.equal(k('m'), 'map');
    assert.equal(k('G'), 'map');
    assert.equal(k('k'), 'skills');
    assert.equal(k('S', { shiftKey: true }), 'skills');
    assert.equal(k('q'), 'quests');
    assert.equal(k('u'), 'upgrades');
    assert.equal(k('x'), 'imagination');
    assert.equal(k('c'), 'camera');
    assert.equal(k('b'), 'badges');
    assert.equal(k(','), 'settings');
    assert.equal(k('r'), 'report');
    for (const key of ['a', 'd', 'w', 's', ' ', 'Enter', 'e', 'ArrowLeft', '1', 'Escape']) assert.equal(k(key), null, key);
    assert.equal(k('m', { ctrlKey: true }), null);
  });
  it('every button on the bar and row in the Menu belongs to a window, and the bug report and Settings are always open', () => {
    assert.equal(windowForButton({ closest: () => ({ id: 'map-btn' }) }), 'map');
    assert.equal(windowForButton({ closest: () => ({ id: 'not-a-window' }) }), null);
    for (const id of ['settings', 'report', 'menu']) assert.ok(ALWAYS_OPEN_WINDOWS.includes(id), id);
    assert.deepEqual(buttonsForWindow('map').sort(), ['map-btn', 'menu-map-btn']);
    for (const id of ['quest-btn', 'make-btn', 'map-btn', 'imagination-btn', 'mail-btn', 'bug-btn', 'more-btn', 'settings-btn', 'skills-btn']) {
      assert.ok(WINDOW_BUTTONS[id], id);
    }
  });
  it('the scenes lock every window but the always-open ones; Gentle Island only the map until Mappery', () => {
    const scene = { meta: true, energy: true, mood: true, pack: true, actions: true, chat: true };
    for (const id of ['map', 'skills', 'quests', 'upgrades', 'imagination', 'badges', 'make', 'camera', 'eat', 'street-map']) {
      assert.equal(tutorialWindowLocked(id, scene, ALWAYS_OPEN_WINDOWS), true, id);
    }
    for (const id of ALWAYS_OPEN_WINDOWS) assert.equal(tutorialWindowLocked(id, scene, ALWAYS_OPEN_WINDOWS), false, id);
    // Training Level Two shows the pack for its food: F eats.
    assert.equal(tutorialWindowLocked('eat', { ...scene, pack: false }, ALWAYS_OPEN_WINDOWS), false);
    const island = { map: true, search: true };
    assert.equal(tutorialWindowLocked('map', island, ALWAYS_OPEN_WINDOWS), true);
    assert.equal(tutorialWindowLocked('pack-search', island, ALWAYS_OPEN_WINDOWS), true);
    assert.equal(tutorialWindowLocked('skills', island, ALWAYS_OPEN_WINDOWS), false);
    assert.equal(tutorialWindowLocked('map', {}, ALWAYS_OPEN_WINDOWS), false);
  });
  it('the feature answers from what its stage hides, and not at all once the tutorial is over', () => {
    const was = __newxpTest.save;
    try {
      __newxpTest.save = { ...was, status: 'active', stage: 'clouds' };
      __newxpTest.hud({ meta: true, energy: true, mood: true, pack: true, actions: true, chat: true });
      assert.equal(newxpFeature.windowLocked('map'), true);
      assert.equal(newxpFeature.windowLocked('skills'), true);
      assert.equal(newxpFeature.windowLocked('settings'), null);
      assert.equal(newxpFeature.windowLocked('report'), null);
      __newxpTest.save = { ...was, status: 'done', stage: 'done' };
      assert.equal(newxpFeature.windowLocked('map'), null);
    } finally {
      __newxpTest.hud({});
      __newxpTest.save = was;
    }
  });
  it('game.js asks the gate first for every key and button, and the Map asks it too', () => {
    assert.match(game, /window\.addEventListener\('keydown', \(e\) => \{\n[^\n]*\n\s+const win = windowForKey\(e\);\n\s+if \(!win \|\| !windowLocked\(win\)\) return;/);
    assert.match(game, /document\.addEventListener\('click', \(e\) => \{\n\s+const win = windowForButton\(e\.target\);/);
    assert.match(game, /async function openMap\([^\n]*\n(?:\s*\/\/[^\n]*\n)*\s+if \(windowLocked\('map'\)\) return;/);
    assert.doesNotMatch(game, /classList\.contains\('nx-hide-map'\)/, 'the map asks the gate, not the tutorial\'s CSS class');
  });
});

describe('#925 (1) and (3) a new character in the browser (Chrome)', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'newxp-boot-925', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  const watchNames = () => {
    window.__names = [];
    const t0 = performance.now();
    const watch = () => {
      const name = document.getElementById('street-name');
      const overlay = document.getElementById('overlay');
      if (!name || !overlay) return requestAnimationFrame(watch);
      const note = () => window.__names.push({ ms: Math.round(performance.now() - t0), name: name.textContent.trim(), overlayHidden: overlay.classList.contains('hidden') });
      note();
      new MutationObserver(note).observe(name, { childList: true, characterData: true, subtree: true });
      new MutationObserver(note).observe(overlay, { attributes: true, attributeFilter: ['class'] });
    };
    watch();
  };
  const shown = (page, id) => page.evaluate((pid) => {
    const p = document.getElementById(pid);
    return Boolean(p && !p.hidden && p.getClientRects().length && getComputedStyle(p).display !== 'none' && getComputedStyle(p).visibility !== 'hidden');
  }, id);

  for (const [label, view] of [['desktop 1280x710', { viewport: { width: 1280, height: 710 } }], ['phone 390x844', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
    it(`${label}: straight into the clouds; M, K, Q, U, X and B shut; the Menu holds Settings; the bug report is there`, { timeout: 150_000 }, async () => {
      const ctx = await h.chrome.browser.newContext(view);
      try {
        // A phone opens the game itself, not the phone page (as tests/act-locked-verb-1202.test.js).
        await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
        await ctx.addInitScript(watchNames);
        const page = await ctx.newPage();
        page.setDefaultTimeout(30_000);
        await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&newxp=1`);
        await page.waitForFunction(() => document.querySelector('canvas')?.dataset.newxpStage === 'clouds' && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
        await page.waitForTimeout(1200);
        const names = await page.evaluate(() => window.__names);
        const seen = names.filter((r) => r.overlayHidden && !/Cloud Level/.test(r.name));
        assert.deepEqual(seen, [], `with the card gone the street name read ${JSON.stringify(seen[0])}`);
        for (const [key, panel] of [['m', 'map-panel'], ['g', 'map-panel'], ['k', 'skills-panel'], ['q', 'quest-panel'], ['b', 'achieve-panel']]) {
          await page.keyboard.press(key);
          await page.waitForTimeout(350);
          assert.equal(await shown(page, panel), false, `${key.toUpperCase()} opened #${panel} in the clouds`);
          await page.keyboard.press('Escape');
        }
        for (const key of ['u', 'x']) {
          await page.keyboard.press(key);
          await page.waitForTimeout(350);
          const any = await page.evaluate(() => [...document.querySelectorAll('.glitch-modal, .side-panel, #imagination-panel, .img-hub')]
            .some((n) => !n.hidden && n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden'));
          assert.equal(any, false, `${key.toUpperCase()} opened a window in the clouds`);
          await page.keyboard.press('Escape');
        }
        assert.equal(await shown(page, 'bug-btn'), true, 'the bug report button is on the bar');
        assert.equal(await shown(page, 'more-btn'), true, 'the Menu is on the bar');
        await page.click('#more-btn');
        await page.waitForTimeout(300);
        const rows = await page.evaluate(() => [...document.querySelectorAll('#more-list :is(button, a[href])')]
          .filter((n) => n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden').map((n) => n.id));
        assert.ok(rows.includes('settings-btn'), `the Menu's rows: ${rows.join(', ')}`);
        for (const id of ['skills-btn', 'menu-map-btn', 'achieve-btn', 'menu-quest-btn', 'img-btn']) assert.ok(!rows.includes(id), `${id} in the Menu`);
        // A script's click on a locked row (or a row a skin still shows) does nothing either.
        await page.evaluate(() => document.getElementById('menu-map-btn')?.click());
        await page.waitForTimeout(350);
        assert.equal(await shown(page, 'map-panel'), false, 'the Map row opened the map');
        await page.click('#settings-btn');
        await page.waitForTimeout(400);
        const settings = await page.evaluate(() => [...document.querySelectorAll('[role="dialog"], .glitch-modal')].some((n) => /Settings/.test(n.textContent || '') && n.getClientRects().length && !n.hidden));
        assert.equal(settings, true, 'Settings opened');
      } finally {
        await ctx.close();
      }
    });
  }
});
