/**
 * Austin 2026-12-02 (lane home1202): with a house AND an apartment, X then H opens the Home window's
 * places picker from anywhere (public streets, Quarter lots, inside the house or the apartment), each
 * place card going there. With only a house (or only an apartment) X then H keeps #853's immediate
 * teleport out in the world. The window fits where it is opened from: away, no card says "You are
 * here", both offer Teleport, the title is "Your places", no "You are on your home street", no empty
 * actions box (its visits and unread line in the footer), and the home-only actions (mailbox,
 * Enter house, Return to Ur) stay where they work. Quick by keys: the first card you can go to has
 * focus (Enter), arrows move between cards, 1 and 2 pick one, Esc closes.
 * The trip from a card is the same as today's immediate one (game.js teleportHome; the apartment
 * shortcut, features/quarter-feature.js apartmentShortcutGo), cooldown and costs included.
 *
 * Browser part at 1280 x 800 (Modern), solo QA: a home out in the world (homedemo=owned) with an
 * apartment held (homeapt=1: 240 Gregarious Towers); then a house-only player. Holds the browser lock.
 * Run: node --test tests/home-places-picker-1202.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
import { hubHomeAction } from '../public/js/ui/imagination-hub.js?v=85d41288';
import { classicHomePick } from '../public/js/classic/classic-hub.js?v=438f9980';
import { homePlaceKey } from '../public/js/ui/home-places-keys.js?v=2291a1c1';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, 'public', p), 'utf8');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('X then H with a house and an apartment: the places picker', () => {
  it('Modern hub: two places open the window anywhere; one place out in the world still teleports', () => {
    assert.equal(hubHomeAction({ owned: true, atHome: false, places: 2 }), 'window', 'public street, house + apartment');
    assert.equal(hubHomeAction({ owned: true, atHome: true, places: 2 }), 'window', 'inside the house or apartment');
    assert.equal(hubHomeAction({ owned: true, atHome: false, places: 1 }), 'teleport', 'house only: home at once (#853)');
    assert.equal(hubHomeAction({ owned: true, atHome: false }), 'teleport', 'house only, no count given');
    assert.equal(hubHomeAction({ owned: false, atHome: false, places: 0 }), 'window', 'no home street: the ticket machine');
  });

  it('Classic Go home cloud: two places open the window out in the world; at home it still reads Back to world', () => {
    assert.equal(classicHomePick({ owned: true, atHome: false, wayOut: false, places: 2 }), 'window');
    assert.equal(classicHomePick({ owned: true, atHome: false, wayOut: false, places: 1 }), 'teleport');
    assert.equal(classicHomePick({ owned: true, atHome: true, wayOut: true, places: 2 }), 'way-out', 'ImgMenuHome at home: Back to world');
    assert.equal(classicHomePick({ owned: true, atHome: true, wayOut: true, places: 2, shift: true }), 'window');
  });

  it('keys in the picker: 1 and 2 pick a card, the arrows step, nothing else', () => {
    assert.deepEqual(homePlaceKey({ key: '1' }, 2), { pick: 0 });
    assert.deepEqual(homePlaceKey({ key: '2' }, 2), { pick: 1 });
    assert.equal(homePlaceKey({ key: '3' }, 2), null, 'no third place');
    assert.equal(homePlaceKey({ key: '0' }, 2), null);
    assert.equal(homePlaceKey({ key: '1', ctrlKey: true }, 2), null);
    assert.equal(homePlaceKey({ key: '1', shiftKey: true }, 2), null);
    assert.deepEqual(homePlaceKey({ key: 'ArrowRight' }, 2), { step: 1 });
    assert.deepEqual(homePlaceKey({ key: 'ArrowDown' }, 2), { step: 1 });
    assert.deepEqual(homePlaceKey({ key: 'ArrowLeft' }, 2), { step: -1 });
    assert.deepEqual(homePlaceKey({ key: 'ArrowUp' }, 2), { step: -1 });
    assert.equal(homePlaceKey({ key: 'Enter' }, 2), null, 'Enter is the focused card\'s own click');
    assert.equal(homePlaceKey({ key: '1' }, 0), null, 'no places: no picks');
  });

  it('game.js: the hub and the Classic cloud count your places; a card runs the same trips as before', () => {
    const game = read('game.js');
    const at = game.indexOf('imaginationHub = mountImaginationHub(document, {');
    const block = game.slice(at, game.indexOf('onOpenChange:', at));
    assert.match(block, /home: \(\) => \(hubHomeAction\(\{ owned: homeState\.owned === true, atHome: homeIsInstanced\(\), places: homePlaceCount\(\) \}\) === 'teleport' \? teleportHome\(\) : document\.getElementById\('home-btn'\)\?\.click\(\)\),/);
    assert.match(game, /homePlaceCount\(\) \{\s*return homePlaceCount\(\);/, 'engine.homePlaceCount for the Classic cloud');
    assert.match(read('js/classic/classic-hub.js'), /places: places\(\)/);
    assert.match(game, /if \(action === 'teleport'\) await teleportHome\(\);/);
    assert.match(game, /else if \(action === 'apartment'\) features\.query\('apartmentShortcutGo', engine\);/);
  });
});

describe('X then H in the browser (1280x800, Modern)', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'home-places-picker-1202', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(15000);
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  const boot = async (query) => {
    const page = h.page;
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&questoffer=off&hstip=0&awardautoclose=1&resetgame=1${query}`);
    await page.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
    await page.waitForFunction(() => window.groddleQA?.snapshot?.()?.street?.tsid, null, { timeout: 30_000 });
    await page.waitForTimeout(1500);
    await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click(); });
    await page.evaluate(() => document.activeElement?.blur?.());
  };
  // X opens the hub once the world is free (a notice or an arrival can hold it a moment).
  const xh = async () => {
    for (let i = 0; i < 10; i++) {
      await h.page.keyboard.press('x');
      const up = await h.page.waitForFunction(() => document.querySelector('[data-hub-tile="home"]')?.offsetParent, null, { timeout: 1000 }).then(() => true, () => false);
      if (up) break;
    }
    await h.page.keyboard.press('h');
  };
  const state = () => h.page.evaluate(() => ({
    street: window.groddleQA.snapshot().street?.tsid || '',
    place: document.querySelector('canvas').dataset.homePlace || '',
    open: !document.getElementById('home-panel')?.hidden,
    text: document.getElementById('home-body')?.innerText || '',
    actions: [...document.querySelectorAll('#home-body [data-home-action]')].map((b) => b.dataset.homeAction),
    places: [...document.querySelectorAll('#home-body [data-home-place]')].map((n) => ({ id: n.dataset.homePlace, here: n.classList.contains('is-here'), go: n.querySelector('.home-place-go')?.textContent || '' })),
    focus: document.activeElement?.dataset?.homePlace || '',
    title: document.getElementById('home-panel-title')?.textContent || '',
    box: Boolean(document.querySelector('#home-body .home-owned-actions')),
    meta: document.getElementById('home-meta')?.textContent || '',
  }));

  it('a house and an apartment: X H opens the picker on a public street, the first card focused, titled Your places, no empty box; Enter goes home', { timeout: 150_000 }, async () => {
    await boot('&streetdemo=GQRMM1100BLOCK1&homedemo=owned&homeapt=1');
    const start = await state();
    assert.equal(start.place, '', 'out in the world');
    await xh();
    await h.page.waitForTimeout(1200);
    const s = await state();
    assert.equal(s.open, true, 'the Home window, not a teleport');
    assert.equal(s.street, start.street, 'still on the same street');
    assert.equal(s.place, '');
    assert.deepEqual(s.places.map((p) => [p.id, p.here, p.go]), [['home', false, 'Teleport'], ['apartment', false, 'Teleport']]);
    assert.doesNotMatch(s.text, /You are here|home street|inside your house|You are home/);
    for (const a of ['mail', 'inside', 'outside', 'return']) assert.ok(!s.actions.includes(a), `no ${a} out in the world`);
    assert.equal(s.title, 'Your places', 'off your home: the window is your places');
    assert.equal(s.box, false, 'no empty actions box');
    assert.match(s.meta, /One thought away · \d+ visits? · \d+ unread/, 'its line in the footer');
    assert.equal(s.focus, 'home', 'the first card has focus');
    await h.page.keyboard.press('ArrowRight');
    assert.equal((await state()).focus, 'apartment');
    await h.page.keyboard.press('ArrowLeft');
    assert.equal((await state()).focus, 'home');
    await h.page.keyboard.press('Escape');
    await h.page.waitForTimeout(300);
    assert.equal((await state()).open, false, 'Esc closes');
    // X H Enter: home, by Teleport home's own trip.
    await xh();
    await h.page.waitForFunction(() => document.activeElement?.dataset?.homePlace === 'home', null, { timeout: 5000 });
    await h.page.keyboard.press('Enter');
    await h.page.waitForFunction(() => document.querySelector('canvas')?.dataset.homePlace === 'street', null, { timeout: 20_000 });
    // At home the same keys: the picker with the home card marked, 2 for the apartment's floor.
    await h.page.waitForTimeout(800);
    await xh();
    await h.page.waitForTimeout(1200);
    const home = await state();
    assert.equal(home.open, true);
    assert.deepEqual(home.places.map((p) => [p.id, p.here]), [['home', true], ['apartment', false]]);
    assert.ok(home.actions.includes('mail') && home.actions.includes('return'), 'the home actions where they work');
    assert.match(home.title, /^\w+ home$/, 'at home: "<Region> home"');
    assert.equal(home.box, true);
    assert.equal(home.focus, 'apartment', 'the first card you can go to');
    await h.page.keyboard.press('2');
    await h.page.waitForFunction(() => window.groddleQA.snapshot().street?.tsid === 'GDOBRNDMU2V2Q34', null, { timeout: 20_000 });
  });

  it('a house only: X H still teleports home at once', { timeout: 120_000 }, async () => {
    await boot('&streetdemo=GQRMM1100BLOCK1&homedemo=owned');
    assert.equal((await state()).place, '');
    await xh();
    await h.page.waitForFunction(() => document.querySelector('canvas')?.dataset.homePlace === 'street', null, { timeout: 20_000 });
    assert.equal((await state()).open, false, 'no window between');
  });
});
